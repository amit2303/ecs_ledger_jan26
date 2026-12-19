import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getNextSortOrder } from '@/lib/reorder'

export async function POST(request: Request) {
    try {
        const body = await request.json()
        const { companyId, date, description } = body

        const compId = parseInt(companyId, 10)
        if (isNaN(compId) || !date) {
            return NextResponse.json({ error: 'Valid companyId and date are required' }, { status: 400 })
        }

        const sortOrder = await getNextSortOrder('package', { companyId: Number(companyId) }, 'start')

        const pkg = await prisma.package.create({
            data: {
                companyId: Number(companyId),
                date: new Date(date),
                description: description || '',
                hasUpdates: true,
                sortOrder
            },
        })

        await prisma.company.update({
            where: { id: Number(companyId) },
            data: { hasUpdates: true }
        })

        return NextResponse.json(pkg)
    } catch (error) {
        console.error('Package Create Error:', error)
        return NextResponse.json({ error: 'Failed to create package' }, { status: 500 })
    }
}
