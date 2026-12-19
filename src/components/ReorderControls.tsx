'use client'

import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react'
import { ArrowUpDown, Check, GripVertical } from 'lucide-react'

interface ReorderToggleButtonProps {
  isReordering: boolean
  onToggle: () => void
  itemCount: number
}

export function ReorderToggleButton({
  isReordering,
  onToggle,
  itemCount,
}: ReorderToggleButtonProps) {
  if (itemCount < 2 && !isReordering) return null

  return (
    <button
      type="button"
      onClick={onToggle}
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all active:scale-95 select-none ${
        isReordering
          ? 'bg-ios-blue text-white shadow-xs'
          : 'bg-blue-500/10 text-ios-blue hover:bg-blue-500/15'
      }`}
    >
      {isReordering ? (
        <>
          <Check className="w-3 h-3" strokeWidth={2.5} />
          <span>Done</span>
        </>
      ) : (
        <>
          <ArrowUpDown className="w-3 h-3" strokeWidth={2.2} />
          <span>Reorder</span>
        </>
      )}
    </button>
  )
}

export function ReorderGrip() {
  return (
    <div
      className="shrink-0 text-ios-blue/70 pr-2 flex items-center select-none pointer-events-none"
      aria-hidden="true"
    >
      <GripVertical className="w-4 h-4" />
    </div>
  )
}

function findScrollParent(el: HTMLElement | null): HTMLElement | null {
  let curr = el?.parentElement || null
  while (curr) {
    const style = window.getComputedStyle(curr)
    if (/(auto|scroll)/.test(style.overflowY)) {
      return curr
    }
    curr = curr.parentElement
  }
  return null
}

interface ReorderableListProps<T extends { id: number }> {
  items: T[]
  isReordering: boolean
  onMove: (fromIndex: number, toIndex: number) => void
  className?: string
  renderItem: (item: T, index: number, isDragging: boolean) => React.ReactNode
}

export function ReorderableList<T extends { id: number }>({
  items,
  isReordering,
  onMove,
  className = 'flex flex-col gap-1.5',
  renderItem,
}: ReorderableListProps<T>) {
  const listRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Map<number, HTMLDivElement>>(new Map())

  const [activeDragId, setActiveDragId] = useState<number | null>(null)

  const itemsRef = useRef(items)
  const onMoveRef = useRef(onMove)
  useLayoutEffect(() => {
    itemsRef.current = items
    onMoveRef.current = onMove
  }, [items, onMove])

  const dragRef = useRef<{
    id: number
    startClientY: number
    lastClientY: number
    startOffsetTop: number
    startScrollTop: number
    height: number
    scrollParent: HTMLElement | null
    currentIndex: number
  } | null>(null)

  const applyTransformAndCheckSwap = useCallback(() => {
    const drag = dragRef.current
    const listEl = listRef.current
    if (!drag || !listEl) return

    const el = itemRefs.current.get(drag.id)
    if (!el) return

    const scrollDelta = drag.scrollParent
      ? drag.scrollParent.scrollTop - drag.startScrollTop
      : 0
    const deltaY = drag.lastClientY - drag.startClientY + scrollDelta
    const visualOffsetTop = drag.startOffsetTop + deltaY
    const ty = visualOffsetTop - el.offsetTop

    el.style.transform = `translate3d(0, ${ty}px, 0) scale(1.015)`

    // Compute current visual top & bottom in viewport coordinates for neighbor hit-testing
    const elRect = el.getBoundingClientRect()
    const visualCenterTop = elRect.top
    const visualCenterBottom = elRect.bottom

    const currentItems = itemsRef.current
    const idx = drag.currentIndex

    // Check swap downward
    if (idx < currentItems.length - 1) {
      const nextItem = currentItems[idx + 1]
      const nextEl = itemRefs.current.get(nextItem.id)
      if (nextEl) {
        const nextRect = nextEl.getBoundingClientRect()
        if (visualCenterBottom > nextRect.top + nextRect.height * 0.5) {
          drag.currentIndex = idx + 1
          onMoveRef.current(idx, idx + 1)
          return
        }
      }
    }

    // Check swap upward
    if (idx > 0) {
      const prevItem = currentItems[idx - 1]
      const prevEl = itemRefs.current.get(prevItem.id)
      if (prevEl) {
        const prevRect = prevEl.getBoundingClientRect()
        if (visualCenterTop < prevRect.top + prevRect.height * 0.5) {
          drag.currentIndex = idx - 1
          onMoveRef.current(idx, idx - 1)
          return
        }
      }
    }
  }, [])

  // Keep dragged card locked to pointer immediately after React swaps DOM order
  useLayoutEffect(() => {
    if (activeDragId === null) return
    const drag = dragRef.current
    if (!drag) return
    const el = itemRefs.current.get(drag.id)
    if (!el) return

    const scrollDelta = drag.scrollParent
      ? drag.scrollParent.scrollTop - drag.startScrollTop
      : 0
    const deltaY = drag.lastClientY - drag.startClientY + scrollDelta
    const ty = drag.startOffsetTop + deltaY - el.offsetTop
    el.style.transform = `translate3d(0, ${ty}px, 0) scale(1.015)`
  }, [items, activeDragId])

  useEffect(() => {
    if (activeDragId === null) return

    let rafId: number | null = null

    const autoScrollTick = () => {
      const drag = dragRef.current
      if (!drag) return

      if (drag.scrollParent) {
        const rect = drag.scrollParent.getBoundingClientRect()
        const topEdge = Math.max(rect.top, 0) + 64
        const bottomEdge = Math.min(rect.bottom, window.innerHeight) - 96

        let scrollStep = 0
        if (drag.lastClientY < topEdge) {
          const ratio = Math.min(1, (topEdge - drag.lastClientY) / 64)
          scrollStep = -Math.ceil(4 + ratio * 10)
        } else if (drag.lastClientY > bottomEdge) {
          const ratio = Math.min(1, (drag.lastClientY - bottomEdge) / 64)
          scrollStep = Math.ceil(4 + ratio * 10)
        }

        if (scrollStep !== 0) {
          drag.scrollParent.scrollTop += scrollStep
          applyTransformAndCheckSwap()
        }
      }

      rafId = requestAnimationFrame(autoScrollTick)
    }

    rafId = requestAnimationFrame(autoScrollTick)

    const onPointerMove = (e: PointerEvent) => {
      const drag = dragRef.current
      if (!drag) return
      drag.lastClientY = e.clientY
      applyTransformAndCheckSwap()
    }

    const endDrag = () => {
      const drag = dragRef.current
      if (drag) {
        const el = itemRefs.current.get(drag.id)
        if (el) {
          el.style.transform = ''
        }
      }
      dragRef.current = null
      setActiveDragId(null)
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerup', endDrag)
    window.addEventListener('pointercancel', endDrag)

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
    }
  }, [activeDragId, applyTransformAndCheckSwap])

  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    item: T,
    index: number
  ) => {
    if (!isReordering) return
    if (e.button !== 0 && e.pointerType === 'mouse') return

    const el = itemRefs.current.get(item.id)
    if (!el) return

    e.preventDefault()
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(15)
    }

    const scrollParent = findScrollParent(listRef.current)
    dragRef.current = {
      id: item.id,
      startClientY: e.clientY,
      lastClientY: e.clientY,
      startOffsetTop: el.offsetTop,
      startScrollTop: scrollParent ? scrollParent.scrollTop : 0,
      height: el.getBoundingClientRect().height,
      scrollParent,
      currentIndex: index,
    }

    setActiveDragId(item.id)
  }

  return (
    <div ref={listRef} className={className}>
      {items.map((item, idx) => {
        const isDragging = activeDragId === item.id
        return (
          <div
            key={item.id}
            ref={(node) => {
              if (node) {
                itemRefs.current.set(item.id, node)
              } else {
                itemRefs.current.delete(item.id)
              }
            }}
            onPointerDown={(e) => handlePointerDown(e, item, idx)}
            className={`rounded-xl select-none ${
              isReordering
                ? isDragging
                  ? 'relative z-40 shadow-[0_10px_28px_rgba(0,0,0,0.16)] ring-2 ring-ios-blue/60 cursor-grabbing'
                  : 'cursor-grab transition-transform duration-150'
                : ''
            }`}
            style={{
              touchAction: isReordering ? 'none' : 'auto',
            }}
          >
            {renderItem(item, idx, isDragging)}
          </div>
        )
      })}
    </div>
  )
}
