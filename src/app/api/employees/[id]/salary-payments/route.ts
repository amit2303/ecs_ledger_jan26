import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getNextSortOrder } from '@/lib/reorder'

export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params
    const empId = parseInt(id, 10)
    if (isNaN(empId)) {
        return NextResponse.json({ error: 'Invalid Employee ID' }, { status: 400 })
    }

    try {
        const body = await request.json()
        const { amount, description, date } = body

        if (amount === undefined || isNaN(Number(amount))) {
            return NextResponse.json(
                { error: 'Valid amount is required' },
                { status: 400 }
            )
        }

        const sortOrder = await getNextSortOrder('salaryPayment', { employeeId: empId }, 'end')

        const payment = await prisma.salaryPayment.create({
            data: {
                employeeId: empId,
                amount: Number(amount),
                description: description?.trim() || null,
                date: date ? new Date(date) : new Date(),
                sortOrder,
            },
        })

        return NextResponse.json(payment)
    } catch (error: any) {
        console.error('SalaryPayment POST Error:', error)
        return NextResponse.json(
            { error: 'Failed to add payment', details: error.message },
            { status: 500 }
        )
    }
}
