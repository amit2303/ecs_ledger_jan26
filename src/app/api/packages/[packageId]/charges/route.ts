
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getNextSortOrder } from '@/lib/reorder'

export async function POST(request: Request, props: { params: Promise<{ packageId: string }> }) {
    try {
        const params = await props.params
        const packageId = parseInt(params.packageId)
        if (isNaN(packageId)) return NextResponse.json({ error: 'Invalid Package ID' }, { status: 400 })

        const body = await request.json()
        const { description, amount, date } = body

        if (amount === undefined || amount === null || isNaN(Number(amount))) {
            return NextResponse.json({ error: 'Valid amount is required' }, { status: 400 })
        }

        const sortOrder = await getNextSortOrder('charge', { packageId }, 'end')

        const charge = await prisma.charge.create({
            data: {
                packageId,
                description: description || 'Charge',
                amount: Number(amount),
                date: date ? new Date(date) : new Date(),
                hasUpdates: true,
                sortOrder
            }
        })

        // Get companyId from package
        const pkg = await prisma.package.findUnique({
            where: { id: packageId },
            select: { companyId: true }
        })

        if (pkg) {
            // Update Package hasUpdates
            await prisma.package.update({
                where: { id: packageId },
                data: { hasUpdates: true }
            })

            // Update Company hasUpdates
            await prisma.company.update({
                where: { id: pkg.companyId },
                data: { hasUpdates: true }
            })
        }

        return NextResponse.json(charge)
    } catch (error) {
        console.error('Charge Create Error:', error)
        return NextResponse.json({ error: 'Failed to create charge' }, { status: 500 })
    }
}

export async function GET(request: Request, props: { params: Promise<{ packageId: string }> }) {
    try {
        const params = await props.params
        const packageId = parseInt(params.packageId)
        if (isNaN(packageId)) return NextResponse.json({ error: 'Invalid Package ID' }, { status: 400 })

        const charges = await prisma.charge.findMany({
            where: { packageId },
            orderBy: [{ sortOrder: 'asc' }, { date: 'asc' }, { id: 'asc' }]
        })

        return NextResponse.json(charges)
    } catch (error) {
        console.error('Charge Fetch Error:', error)
        return NextResponse.json({ error: 'Failed to fetch charges' }, { status: 500 })
    }
}
