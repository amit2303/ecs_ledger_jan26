import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { parseTransactionMessage, isParseError, findBestCompanyMatch, stripPersonMention, extractMiscDescription, stripCompanyName, isPartOfCompanyName, stripEmployeeName, isPartOfEmployeeName } from '@/lib/transactionParser'
import { getNextSortOrder } from '@/lib/reorder'

export const dynamic = 'force-dynamic'

/**
 * GET /api/transactions/chat
 * Returns all transaction messages, newest first
 */
export async function GET(request: Request) {
    try {
        const url = new URL(request.url)
        const includeArchived = url.searchParams.get('includeArchived') === 'true'
        
        const where = includeArchived ? {} : { NOT: { status: 'ARCHIVED' } }

        const messages = await prisma.transactionMessage.findMany({
            where,
            orderBy: { createdAt: 'asc' }
        })
        return NextResponse.json(messages)
    } catch (error) {
        console.error('Chat GET Error:', error)
        return NextResponse.json({ error: 'Failed to fetch messages' }, { status: 500 })
    }
}

/**
 * POST /api/transactions/chat
 * Body: { text: "+ 50000 BOOSTER Bis fee @ Amit" }
 * 
 * Parses the message, matches the company, creates payment/charge,
 * and saves the chat message record.
 */
export async function POST(request: Request) {
    try {
        const body = await request.json()
        const { text } = body

        if (!text || typeof text !== 'string') {
            return NextResponse.json({ error: 'Missing text field' }, { status: 400 })
        }

        // 1. Parse the message
        const parsed = parseTransactionMessage(text)
        const person = body.person || (!isParseError(parsed) ? parsed.person : null) || null
        
        // Mandatory person tag (@Amit, @Sumit, @SSM, or @Pankaj) for all transactions
        if (!person) {
            return NextResponse.json({ 
                error: 'Please tag a person (@Amit, @Sumit, @SSM, or @Pankaj)' 
            }, { status: 400 })
        }

        const targetDate = body.customDate 
            ? (body.customDate.includes('T') ? new Date(body.customDate) : new Date(`${body.customDate}T12:00:00Z`)) 
            : new Date()

        const isExplicitMisc = body.isMisc || body.companyId === -1 || body.companyName === 'ECS MISC' || text.toUpperCase().includes('ECS MISC') || text.toUpperCase().includes('ECS MSC')
        if (isExplicitMisc) {
            const cleanDesc = extractMiscDescription(text)
            if (!cleanDesc) {
                return NextResponse.json({ error: 'Description is mandatory for ECS MISC entries' }, { status: 400 })
            }
        }

        if (isParseError(parsed)) {
            // Save as failed message
            const msg = await prisma.transactionMessage.create({
                data: {
                    rawText: text,
                    type: 'UNKNOWN',
                    amount: 0,
                    companyName: '',
                    status: 'FAILED',
                    errorMsg: parsed.error
                }
            })
            return NextResponse.json(msg)
        }

        // 2. Check if message is for ECS MISC head (General Income / Hisab Kitab)
        const isMiscPayment = parsed.type === 'PAYMENT' && (
            body.isMisc || 
            body.companyId === -1 || 
            body.companyName === 'ECS MISC' ||
            parsed.companyQuery.toUpperCase().includes('MISC') || 
            parsed.companyQuery.toUpperCase().includes('MSC') ||
            parsed.companyQuery.toUpperCase() === 'ECS'
        )

        if (isMiscPayment) {
            const cleanDesc = extractMiscDescription(text)
            if (!cleanDesc) {
                return NextResponse.json({ error: 'Description is mandatory for ECS MISC entries' }, { status: 400 })
            }
            const msg = await prisma.transactionMessage.create({
                data: {
                    rawText: text,
                    type: 'PAYMENT',
                    amount: parsed.amount,
                    companyName: 'ECS MISC',
                    companyId: null,
                    packageId: null,
                    description: cleanDesc,
                    status: 'SUCCESS',
                    paymentId: null,
                    chargeId: null,
                    person: person || null,
                    isEdited: !!body.isEdited,
                    createdAt: targetDate
                }
            })
            return NextResponse.json(msg)
        }

        // 3. If it's an expense (CHARGE), record in Hisab Kitab (either under ECS MISC head or Employee/General)
        if (parsed.type === 'CHARGE' && (!body.companyId || body.isExpense)) {
            const isMiscExpense = body.isMisc || body.companyName === 'ECS MISC' || text.toUpperCase().includes('ECS MISC') || text.toUpperCase().includes('ECS MSC')
            
            let cleanDesc = ''
            if (isMiscExpense) {
                cleanDesc = extractMiscDescription(text)
                if (!cleanDesc) {
                    return NextResponse.json({ error: 'Description is mandatory for ECS MISC entries' }, { status: 400 })
                }
            } else {
                cleanDesc = stripPersonMention(parsed.description || '')
            }
            
            // Check if an employee is specified (only if NOT an explicit ECS MISC head entry)
            let matchedEmployeeId: number | null = null
            let matchedEmployeeName: string | null = null
            if (!isMiscExpense) {
                if (body.employeeId && typeof body.employeeId === 'number') {
                    const emp = await prisma.employee.findUnique({ where: { id: body.employeeId } })
                    if (emp) {
                        matchedEmployeeId = emp.id
                        matchedEmployeeName = emp.name
                    }
                }

                if (!matchedEmployeeId && cleanDesc) {
                    // Check if any employee name is mentioned at start or inside cleanDesc
                    const allEmployees = await prisma.employee.findMany()
                    const descUpper = cleanDesc.toUpperCase()
                    for (const emp of allEmployees) {
                        const empNameUpper = emp.name.toUpperCase().trim()
                        if (descUpper.startsWith(empNameUpper) || descUpper.includes(empNameUpper)) {
                            matchedEmployeeId = emp.id
                            matchedEmployeeName = emp.name
                            break
                        }
                    }
                }
            }

            // Strip employee name from description so only custom description is saved to payment card!
            if (matchedEmployeeName) {
                cleanDesc = stripEmployeeName(cleanDesc, matchedEmployeeName).trim()
            }

            let salaryPaymentId: number | null = null
            if (matchedEmployeeId) {
                const sortOrder = await getNextSortOrder('salaryPayment', { employeeId: matchedEmployeeId }, 'end')
                const salaryPayment = await prisma.salaryPayment.create({
                    data: {
                        employeeId: matchedEmployeeId,
                        amount: parsed.amount,
                        description: cleanDesc || 'Salary Payment',
                        date: targetDate,
                        sortOrder
                    }
                })
                salaryPaymentId = salaryPayment.id
            }

            const msg = await prisma.transactionMessage.create({
                data: {
                    rawText: text,
                    type: 'CHARGE',
                    amount: parsed.amount,
                    companyName: isMiscExpense ? 'ECS MISC' : '',
                    companyId: null,
                    packageId: null,
                    description: cleanDesc || null,
                    status: 'SUCCESS',
                    paymentId: null,
                    chargeId: null,
                    salaryPaymentId,
                    employeeId: matchedEmployeeId,
                    person: person || null,
                    isEdited: !!body.isEdited,
                    createdAt: targetDate
                }
            })
            return NextResponse.json(msg)
        }

        // 3. Find the company (for Payments / Company Charges)
        let matchedCompany: { id: number; name: string } | null = null
        
        if (body.companyId && typeof body.companyId === 'number') {
            const company = await prisma.company.findUnique({
                where: { id: body.companyId },
                select: { id: true, name: true }
            })
            if (company) matchedCompany = company
        }

        if (!matchedCompany) {
            const allCompanies = await prisma.company.findMany({
                select: { id: true, name: true }
            })
            matchedCompany = findBestCompanyMatch(parsed.companyQuery, allCompanies)
        }

        if (!matchedCompany) {
            // Save as failed — no company found
            const msg = await prisma.transactionMessage.create({
                data: {
                    rawText: text,
                    type: parsed.type,
                    amount: parsed.amount,
                    companyName: parsed.companyQuery,
                    status: 'FAILED',
                    description: parsed.description || null,
                    errorMsg: `Company "${parsed.companyQuery}" not found`
                }
            })
            return NextResponse.json(msg)
        }

        // 3. Find target package or "Quick Entry" package for this company
        let targetPackage: { id: number; description: string } | null = null

        // Extract custom description by stripping the company name and person tag from text
        // NEVER include company name or any part of it as the description!
        const afterSignAndAmount = text.replace(/^[+-]\s*\d*\.?\d+\s*/, '').trim()
        const textWithoutPerson = stripPersonMention(afterSignAndAmount).trim()
        let candidateDesc = stripCompanyName(textWithoutPerson, matchedCompany.name).trim()

        if (parsed.targetPackageQuery) {
            candidateDesc = candidateDesc.replace(/@\s*[A-Za-z0-9_ -]+$/, '').trim()
        }

        if (isPartOfCompanyName(candidateDesc, matchedCompany.name)) {
            candidateDesc = ''
        }

        let finalDescription = candidateDesc

        // Fetch all packages for this company
        const companyPackages = await prisma.package.findMany({
            where: { companyId: matchedCompany.id }
        })

        // Check if explicit package ID was passed in body
        if (body.packageId && typeof body.packageId === 'number') {
            const pkg = companyPackages.find(p => p.id === body.packageId)
            if (pkg) targetPackage = pkg
        }

        // Check if explicit package query was provided via @ symbol
        if (!targetPackage && parsed.targetPackageQuery) {
            const pkgQuery = parsed.targetPackageQuery.toLowerCase()
            const matchedPkg = companyPackages.find(p => p.description.toLowerCase().includes(pkgQuery))
            if (matchedPkg) {
                targetPackage = matchedPkg
            } else {
                // Create new package with this requested description
                const pkgSortOrder = await getNextSortOrder('package', { companyId: matchedCompany.id }, 'start')
                targetPackage = await prisma.package.create({
                    data: {
                        companyId: matchedCompany.id,
                        description: parsed.targetPackageQuery,
                        date: new Date(),
                        hasUpdates: true,
                        sortOrder: pkgSortOrder
                    }
                })
            }
        }

        // Check if any package title matches the beginning of description
        // (e.g. "+ 15000 BOOSTER BIS Inclusion sample payment" -> matches package "BIS Inclusion")
        if (!targetPackage && finalDescription && companyPackages.length > 0) {
            const descLower = finalDescription.toLowerCase().trim()
            // Sort packages by longest description length first to match most specific package
            const sortedPackages = [...companyPackages].sort((a, b) => b.description.length - a.description.length)
            
            for (const pkg of sortedPackages) {
                const pkgTitleLower = pkg.description.toLowerCase().trim()
                if (pkgTitleLower === 'quick entry') continue // skip default holding package in name matching unless exact match

                if (descLower.startsWith(pkgTitleLower)) {
                    targetPackage = pkg
                    // Extract remaining text as description if any exists
                    const remainder = finalDescription.substring(pkg.description.length).trim()
                    if (remainder) {
                        finalDescription = remainder
                    }
                    break
                } else if (descLower === pkgTitleLower) {
                    targetPackage = pkg
                    // Keep typed description as is
                    break
                }
            }
        }

        // Default to "Quick Entry" package if no specific package was matched
        if (!targetPackage) {
            let quickPackage = companyPackages.find(p => p.description === 'Quick Entry')

            if (!quickPackage) {
                const pkgSortOrder = await getNextSortOrder('package', { companyId: matchedCompany.id }, 'start')
                quickPackage = await prisma.package.create({
                    data: {
                        companyId: matchedCompany.id,
                        description: 'Quick Entry',
                        date: new Date(),
                        hasUpdates: true,
                        sortOrder: pkgSortOrder
                    }
                })
            }
            targetPackage = quickPackage
        }

        // 4. Create the payment or charge
        // Only the custom description has to show in the added entry. NEVER company name or @person!
        let cleanEntryDescription = stripPersonMention(finalDescription).trim()
        if (isPartOfCompanyName(cleanEntryDescription, matchedCompany.name)) {
            cleanEntryDescription = ''
        }
        
        // Always preserve custom typed description (e.g. 'fee').
        // Only fallback to 'Payment' or 'Charge' if no description was typed at all.
        const defaultFallbackDesc = parsed.type === 'PAYMENT' ? 'Payment' : 'Charge'
        const entryDescToSave = cleanEntryDescription || defaultFallbackDesc

        let paymentId: number | null = null
        let chargeId: number | null = null

        if (parsed.type === 'PAYMENT') {
            const sortOrder = await getNextSortOrder('payment', { packageId: targetPackage.id }, 'end')
            const payment = await prisma.payment.create({
                data: {
                    packageId: targetPackage.id,
                    date: targetDate,
                    description: entryDescToSave,
                    amount: parsed.amount,
                    hasUpdates: true,
                    sortOrder
                }
            })
            paymentId = payment.id
        } else {
            const sortOrder = await getNextSortOrder('charge', { packageId: targetPackage.id }, 'end')
            const charge = await prisma.charge.create({
                data: {
                    packageId: targetPackage.id,
                    date: targetDate,
                    description: entryDescToSave,
                    amount: parsed.amount,
                    hasUpdates: true,
                    sortOrder
                }
            })
            chargeId = charge.id
        }

        // 5. Mark package and company as having updates
        await prisma.package.update({
            where: { id: targetPackage.id },
            data: { hasUpdates: true }
        })
        await prisma.company.update({
            where: { id: matchedCompany.id },
            data: { hasUpdates: true }
        })

        // 6. Save the chat message
        const msg = await prisma.transactionMessage.create({
            data: {
                rawText: text,
                type: parsed.type,
                amount: parsed.amount,
                companyName: matchedCompany.name,
                companyId: matchedCompany.id,
                packageId: targetPackage.id,
                description: cleanEntryDescription || null,
                status: 'SUCCESS',
                paymentId,
                chargeId,
                person: person || null,
                isEdited: !!body.isEdited,
                createdAt: targetDate
            }
        })

        return NextResponse.json(msg)
    } catch (error) {
        console.error('Chat POST Error:', error)
        return NextResponse.json({ error: 'Failed to process message' }, { status: 500 })
    }
}
