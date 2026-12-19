import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getModelDelegate, ReorderEntity } from '@/lib/reorder'

const VALID_ENTITIES = new Set<ReorderEntity>([
  'company',
  'package',
  'charge',
  'monthlyCharge',
  'payment',
  'employee',
  'salaryEntry',
  'salaryPayment',
])

/**
 * POST /api/reorder
 * Body: { entity: ReorderEntity, orderedIds: number[] }
 *
 * Updates `sortOrder` sequentially (0..N-1) for the provided IDs in a single transaction.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { entity, orderedIds } = body as {
      entity?: ReorderEntity
      orderedIds?: unknown
    }

    if (!entity || !VALID_ENTITIES.has(entity)) {
      return NextResponse.json({ error: 'Invalid entity type' }, { status: 400 })
    }

    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return NextResponse.json(
        { error: 'orderedIds must be a non-empty array of numeric IDs' },
        { status: 400 }
      )
    }

    const ids = orderedIds.map((id) => Number(id))
    if (ids.some((id) => !Number.isInteger(id) || id <= 0)) {
      return NextResponse.json({ error: 'All IDs must be valid integers' }, { status: 400 })
    }

    const delegate = getModelDelegate(entity)

    await prisma.$transaction(
      ids.map((id, index) =>
        delegate.update({
          where: { id },
          data: { sortOrder: index },
        })
      )
    )

    return NextResponse.json({ success: true, count: ids.length })
  } catch (error: any) {
    console.error('Reorder Error:', error)
    return NextResponse.json(
      { error: 'Failed to save order', details: error?.message },
      { status: 500 }
    )
  }
}
