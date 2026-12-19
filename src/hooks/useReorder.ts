'use client'

import { useRef, useCallback, useEffect } from 'react'
import type { ReorderEntity } from '@/lib/reorder'

export function swapListItems<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return list
  }
  const copy = [...list]
  const [moved] = copy.splice(fromIndex, 1)
  copy.splice(toIndex, 0, moved)
  return copy
}

/**
 * Provides debounced/serialized persistence for list reordering so rapid Up/Down
 * taps update the UI instantaneously while sending the latest order cleanly.
 */
export function useReorderPersistence(entity: ReorderEntity) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingIdsRef = useRef<number[] | null>(null)
  const inFlightRef = useRef<Promise<void> | null>(null)

  const sendOrder = useCallback(
    async (orderedIds: number[]) => {
      try {
        const res = await fetch('/api/reorder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entity, orderedIds }),
        })
        if (!res.ok) {
          console.error('Failed to persist reorder:', await res.text())
        }
      } catch (err) {
        console.error('Failed to persist reorder:', err)
      }
    },
    [entity]
  )

  const flush = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    const ids = pendingIdsRef.current
    if (!ids) return
    pendingIdsRef.current = null

    if (inFlightRef.current) {
      await inFlightRef.current
    }
    const promise = sendOrder(ids)
    inFlightRef.current = promise
    await promise
    if (inFlightRef.current === promise) {
      inFlightRef.current = null
    }
  }, [sendOrder])

  const schedulePersist = useCallback(
    (orderedIds: number[]) => {
      pendingIdsRef.current = orderedIds
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
      timerRef.current = setTimeout(() => {
        flush()
      }, 220)
    },
    [flush]
  )

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
      if (pendingIdsRef.current) {
        sendOrder(pendingIdsRef.current)
        pendingIdsRef.current = null
      }
    }
  }, [sendOrder])

  return { schedulePersist, flush }
}
