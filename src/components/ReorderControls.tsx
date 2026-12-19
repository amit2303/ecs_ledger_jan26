'use client'

import React, { useState } from 'react'
import { ArrowUpDown, ArrowUp, ArrowDown, Check, GripVertical } from 'lucide-react'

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

interface ReorderRowActionsProps {
  isFirst: boolean
  isLast: boolean
  onMoveUp: () => void
  onMoveDown: () => void
}

export function ReorderRowActions({
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
}: ReorderRowActionsProps) {
  return (
    <div
      className="flex items-center gap-1 shrink-0"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        disabled={isFirst}
        onClick={(e) => {
          e.stopPropagation()
          onMoveUp()
        }}
        className="w-8 h-8 rounded-lg flex items-center justify-center bg-gray-100 text-gray-700 hover:bg-blue-50 hover:text-ios-blue active:scale-90 transition-all disabled:opacity-30 disabled:pointer-events-none"
        title="Move Up"
        aria-label="Move Up"
      >
        <ArrowUp className="w-4 h-4" strokeWidth={2.2} />
      </button>
      <button
        type="button"
        disabled={isLast}
        onClick={(e) => {
          e.stopPropagation()
          onMoveDown()
        }}
        className="w-8 h-8 rounded-lg flex items-center justify-center bg-gray-100 text-gray-700 hover:bg-blue-50 hover:text-ios-blue active:scale-90 transition-all disabled:opacity-30 disabled:pointer-events-none"
        title="Move Down"
        aria-label="Move Down"
      >
        <ArrowDown className="w-4 h-4" strokeWidth={2.2} />
      </button>
    </div>
  )
}

export function ReorderGrip() {
  return (
    <div
      className="shrink-0 text-ios-gray3 pr-2 cursor-grab active:cursor-grabbing flex items-center"
      title="Drag to reorder"
    >
      <GripVertical className="w-4 h-4" />
    </div>
  )
}

interface ReorderableWrapperProps {
  isReordering: boolean
  index: number
  dragIndex: number | null
  dragOverIndex: number | null
  onDragStart: (index: number) => void
  onDragOver: (index: number) => void
  onDrop: (index: number) => void
  onDragEnd: () => void
  children: React.ReactNode
}

export function ReorderableWrapper({
  isReordering,
  index,
  dragIndex,
  dragOverIndex,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  children,
}: ReorderableWrapperProps) {
  const isDragged = dragIndex === index
  const isOver = dragOverIndex === index && dragIndex !== null && dragIndex !== index

  return (
    <div
      draggable={isReordering}
      onDragStart={(e) => {
        if (!isReordering) return
        e.dataTransfer.effectAllowed = 'move'
        onDragStart(index)
      }}
      onDragOver={(e) => {
        if (!isReordering) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        onDragOver(index)
      }}
      onDrop={(e) => {
        if (!isReordering) return
        e.preventDefault()
        onDrop(index)
      }}
      onDragEnd={onDragEnd}
      className={`transition-all rounded-xl ${
        isDragged ? 'opacity-50 scale-[0.98]' : ''
      } ${isOver ? 'ring-2 ring-ios-blue' : ''}`}
    >
      {children}
    </div>
  )
}

export function useDragReorder(onReorder: (fromIndex: number, toIndex: number) => void) {
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  const handleDragStart = (index: number) => setDragIndex(index)
  const handleDragOver = (index: number) => {
    if (dragOverIndex !== index) setDragOverIndex(index)
  }
  const handleDrop = (toIndex: number) => {
    if (dragIndex !== null && dragIndex !== toIndex) {
      onReorder(dragIndex, toIndex)
    }
    setDragIndex(null)
    setDragOverIndex(null)
  }
  const handleDragEnd = () => {
    setDragIndex(null)
    setDragOverIndex(null)
  }

  return {
    dragIndex,
    dragOverIndex,
    handleDragStart,
    handleDragOver,
    handleDrop,
    handleDragEnd,
  }
}
