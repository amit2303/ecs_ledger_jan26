import { prisma } from './prisma'

export type ReorderEntity =
  | 'company'
  | 'package'
  | 'charge'
  | 'monthlyCharge'
  | 'payment'
  | 'employee'
  | 'salaryEntry'
  | 'salaryPayment'

/**
 * Computes the sortOrder for a newly created item in a scoped list.
 * If no items in the scope have a custom sortOrder (all 0), returns 0 so
 * default date/createdAt sorting continues to apply naturally.
 * Once a list has been custom-reordered, new items are placed at the start or end.
 */
export async function getNextSortOrder(
  entity: ReorderEntity,
  where: Record<string, unknown>,
  position: 'start' | 'end' = 'end'
): Promise<number> {
  const delegate = getModelDelegate(entity)
  const agg = await delegate.aggregate({
    where,
    _min: { sortOrder: true },
    _max: { sortOrder: true },
  })

  const minVal: number | null = agg?._min?.sortOrder ?? null
  const maxVal: number | null = agg?._max?.sortOrder ?? null

  if (minVal === null || maxVal === null) return 0
  if (minVal === 0 && maxVal === 0) return 0

  return position === 'start' ? minVal - 1 : maxVal + 1
}

export function getModelDelegate(entity: ReorderEntity): any {
  switch (entity) {
    case 'company':
      return prisma.company
    case 'package':
      return prisma.package
    case 'charge':
      return prisma.charge
    case 'monthlyCharge':
      return prisma.monthlyCharge
    case 'payment':
      return prisma.payment
    case 'employee':
      return prisma.employee
    case 'salaryEntry':
      return prisma.salaryEntry
    case 'salaryPayment':
      return prisma.salaryPayment
  }
}
