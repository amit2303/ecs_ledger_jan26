'use client'

import { useEffect, useState, useRef } from 'react'
import { Plus, ChevronRight, Pencil, Trash2, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { SwipeableRow, SwipeAction } from '@/components/SwipeableRow'
import { ActionSheet } from '@/components/ActionSheet'
import { ProtectedSection } from '@/components/ProtectedSection'
import { swapListItems, useReorderPersistence } from '@/hooks/useReorder'
import {
    ReorderToggleButton,
    ReorderRowActions,
    ReorderGrip,
    ReorderableWrapper,
    useDragReorder,
} from '@/components/ReorderControls'

interface EmployeeSummary {
    id: number
    name: string
    salary: number
    designation: string | null
    address: string | null
    totalSalary: number
    totalPaid: number
    balance: number
}

export default function EmployeePaymentsPage() {
    const router = useRouter()
    const [employees, setEmployees] = useState<EmployeeSummary[]>([])
    const [loading, setLoading] = useState(true)

    // Add Employee Modal
    const [showAddModal, setShowAddModal] = useState(false)
    const [addForm, setAddForm] = useState({ name: '', salary: '', designation: '', address: '' })
    const [saving, setSaving] = useState(false)
    const nameInputRef = useRef<HTMLInputElement>(null)

    // Edit Employee Modal
    const [editingEmployee, setEditingEmployee] = useState<EmployeeSummary | null>(null)
    const [showEditModal, setShowEditModal] = useState(false)
    const [editForm, setEditForm] = useState({ name: '', salary: '', designation: '', address: '' })

    // Action Sheet
    const [selectedEmployee, setSelectedEmployee] = useState<EmployeeSummary | null>(null)
    const [isSheetOpen, setIsSheetOpen] = useState(false)

    // Reorder Employees State
    const [isReordering, setIsReordering] = useState(false)
    const { schedulePersist: persistEmployeeOrder, flush: flushEmployeeOrder } = useReorderPersistence('employee')

    const handleMoveEmployees = (fromIndex: number, toIndex: number) => {
        const updated = swapListItems(employees, fromIndex, toIndex)
        if (updated === employees) return
        setEmployees(updated)
        persistEmployeeOrder(updated.map((e) => e.id))
    }

    const employeeDrag = useDragReorder(handleMoveEmployees)

    useEffect(() => {
        fetchEmployees()
    }, [])

    useEffect(() => {
        if (showAddModal) {
            setTimeout(() => nameInputRef.current?.focus(), 50)
        }
    }, [showAddModal])

    const fetchEmployees = async () => {
        try {
            const res = await fetch('/api/employees')
            if (!res.ok) throw new Error('Failed to fetch employees')
            const data = await res.json()
            setEmployees(data)
        } catch (err) {
            console.error(err)
        } finally {
            setLoading(false)
        }
    }

    const handleAddEmployee = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!addForm.name.trim() || !addForm.salary) return
        setSaving(true)
        try {
            const res = await fetch('/api/employees', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: addForm.name,
                    salary: addForm.salary,
                    designation: addForm.designation || null,
                    address: addForm.address || null,
                }),
            })
            if (!res.ok) throw new Error('Failed to add employee')
            await fetchEmployees()
            setAddForm({ name: '', salary: '', designation: '', address: '' })
            setShowAddModal(false)
        } catch (err) {
            console.error(err)
            alert('Failed to add employee')
        } finally {
            setSaving(false)
        }
    }

    const handleEditEmployee = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!editingEmployee || !editForm.name.trim() || !editForm.salary) return
        setSaving(true)
        try {
            const res = await fetch(`/api/employees/${editingEmployee.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: editForm.name,
                    salary: editForm.salary,
                    designation: editForm.designation || null,
                    address: editForm.address || null,
                }),
            })
            if (!res.ok) throw new Error('Failed to update employee')
            await fetchEmployees()
            setShowEditModal(false)
            setEditingEmployee(null)
        } catch (err) {
            console.error(err)
            alert('Failed to update employee')
        } finally {
            setSaving(false)
        }
    }

    const handleDeleteEmployee = async (emp?: EmployeeSummary) => {
        const target = emp || selectedEmployee
        if (!target) return
        if (!confirm(`Delete ${target.name}? This will remove all salary entries and payments.`)) return
        try {
            const res = await fetch(`/api/employees/${target.id}`, { method: 'DELETE' })
            if (!res.ok) throw new Error('Failed to delete employee')
            await fetchEmployees()
        } catch (err) {
            console.error(err)
            alert('Failed to delete employee')
        }
    }

    const handleLongPress = (emp: EmployeeSummary) => {
        if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(50)
        setSelectedEmployee(emp)
        setIsSheetOpen(true)
    }

    const openEditModal = (emp?: EmployeeSummary) => {
        const target = emp || selectedEmployee
        if (!target) return
        setEditingEmployee(target)
        setEditForm({
            name: target.name,
            salary: String(target.salary),
            designation: target.designation || '',
            address: target.address || '',
        })
        setShowEditModal(true)
    }

    return (
        <ProtectedSection sectionName="Employee Payments" sectionSubtitle="Employee Salaries & Balances are protected">
            {loading ? (
                <div className="flex h-screen items-center justify-center text-ios-gray text-[17px]">Loading...</div>
            ) : (
                <div className="flex flex-col h-full relative overflow-hidden" style={{ backgroundColor: '#F2F2F7' }}>
            {/* Header */}
            <header className="shrink-0 z-10" style={{ backgroundColor: '#F2F2F7' }}>
                <div className="flex items-center justify-center px-4 py-3">
                    <h1 className="text-[17px] font-semibold text-gray-900">Employees</h1>
                </div>
            </header>

            {/* Content — Employee List */}
            <div className="flex-1 flex flex-col min-h-0 mt-1">
                {/* List Header */}
                <div className="px-4 pb-1">
                    <div className="flex justify-between items-center px-3.5 text-[11px] font-semibold text-ios-gray uppercase tracking-wider select-none">
                        <div className="flex items-center gap-2">
                            <span>NAME</span>
                            <ReorderToggleButton
                                isReordering={isReordering}
                                itemCount={employees.length}
                                onToggle={async () => {
                                    if (isReordering) await flushEmployeeOrder()
                                    setIsReordering(!isReordering)
                                }}
                            />
                        </div>
                        <span className="pr-5">BALANCE</span>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto ios-scroll px-4 pb-44">
                    {employees.length === 0 ? (
                        <div className="ios-card p-6 text-center text-ios-gray text-[14px] rounded-xl">
                            No employees added yet.
                        </div>
                    ) : (
                        <div className="flex flex-col gap-1.5">
                            {employees.map((emp, idx) => (
                                <ReorderableWrapper
                                    key={emp.id}
                                    isReordering={isReordering}
                                    index={idx}
                                    dragIndex={employeeDrag.dragIndex}
                                    dragOverIndex={employeeDrag.dragOverIndex}
                                    onDragStart={employeeDrag.handleDragStart}
                                    onDragOver={employeeDrag.handleDragOver}
                                    onDrop={employeeDrag.handleDrop}
                                    onDragEnd={employeeDrag.handleDragEnd}
                                >
                                    <EmployeeCard
                                        employee={emp}
                                        isReordering={isReordering}
                                        isFirst={idx === 0}
                                        isLast={idx === employees.length - 1}
                                        onMoveUp={() => handleMoveEmployees(idx, idx - 1)}
                                        onMoveDown={() => handleMoveEmployees(idx, idx + 1)}
                                        onEdit={() => openEditModal(emp)}
                                        onDelete={() => handleDeleteEmployee(emp)}
                                        onClick={() => router.push(`/employee-payments/${emp.id}`)}
                                    />
                                </ReorderableWrapper>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* FAB */}
            <div className="fixed bottom-0 left-0 w-full flex justify-center pointer-events-none z-40">
                <div className="w-full max-w-md lg:max-w-lg xl:max-w-xl relative h-0">
                    <button
                        onClick={() => setShowAddModal(true)}
                        className="absolute right-5 w-14 h-14 bg-ios-blue text-white rounded-full flex items-center justify-center ios-press pointer-events-auto shadow-[0_6px_20px_rgba(0,122,255,0.4)]"
                        style={{ bottom: 'calc(56px + max(8px, env(safe-area-inset-bottom, 8px)) + 12px)' }}
                    >
                        <Plus className="w-7 h-7" strokeWidth={2.5} />
                    </button>
                </div>
            </div>

            {/* Action Sheet */}
            <ActionSheet
                isOpen={isSheetOpen}
                onClose={() => setIsSheetOpen(false)}
                title={selectedEmployee?.name}
                actions={[
                    {
                        label: 'Edit Employee',
                        icon: <Pencil className="w-5 h-5" />,
                        onClick: openEditModal,
                    },
                    {
                        label: 'Delete Employee',
                        icon: <Trash2 className="w-5 h-5" />,
                        variant: 'danger',
                        onClick: handleDeleteEmployee,
                    },
                ]}
            />

            {/* Add Employee Modal */}
            {showAddModal && (
                <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 ios-fade-in">
                    <div className="bg-white w-full max-w-md rounded-t-2xl overflow-hidden ios-slide-up">
                        <div className="ios-handle" />
                        <div className="px-4 pt-2 pb-3 flex justify-between items-center">
                            <button onClick={() => setShowAddModal(false)} className="text-ios-blue text-[17px]">Cancel</button>
                            <h3 className="font-semibold text-[17px] text-gray-900">Add Employee</h3>
                            <button
                                onClick={handleAddEmployee}
                                disabled={saving || !addForm.name.trim() || !addForm.salary}
                                className="text-ios-blue text-[17px] font-semibold disabled:opacity-40"
                            >
                                {saving ? '...' : 'Add'}
                            </button>
                        </div>
                        <form onSubmit={handleAddEmployee} className="px-4 pb-8 space-y-3">
                            <input
                                ref={nameInputRef}
                                className="ios-input"
                                placeholder="Name *"
                                value={addForm.name}
                                onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                                required
                            />
                            <input
                                type="number"
                                className="ios-input"
                                placeholder="Monthly Salary *"
                                value={addForm.salary}
                                onChange={(e) => setAddForm({ ...addForm, salary: e.target.value })}
                                required
                                min="0"
                            />
                            <input
                                className="ios-input"
                                placeholder="Designation (optional)"
                                value={addForm.designation}
                                onChange={(e) => setAddForm({ ...addForm, designation: e.target.value })}
                            />
                            <input
                                className="ios-input"
                                placeholder="Address (optional)"
                                value={addForm.address}
                                onChange={(e) => setAddForm({ ...addForm, address: e.target.value })}
                            />
                        </form>
                    </div>
                </div>
            )}

            {/* Edit Employee Modal */}
            {showEditModal && (
                <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 ios-fade-in">
                    <div className="bg-white w-full max-w-md rounded-t-2xl overflow-hidden ios-slide-up">
                        <div className="ios-handle" />
                        <div className="px-4 pt-2 pb-3 flex justify-between items-center">
                            <button onClick={() => { setShowEditModal(false); setEditingEmployee(null) }} className="text-ios-blue text-[17px]">Cancel</button>
                            <h3 className="font-semibold text-[17px] text-gray-900">Edit Employee</h3>
                            <button
                                onClick={handleEditEmployee}
                                disabled={saving || !editForm.name.trim() || !editForm.salary}
                                className="text-ios-blue text-[17px] font-semibold disabled:opacity-40"
                            >
                                {saving ? '...' : 'Save'}
                            </button>
                        </div>
                        <form onSubmit={handleEditEmployee} className="px-4 pb-8 space-y-3">
                            <input
                                className="ios-input"
                                placeholder="Name *"
                                value={editForm.name}
                                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                required
                                autoFocus
                            />
                            <input
                                type="number"
                                className="ios-input"
                                placeholder="Monthly Salary *"
                                value={editForm.salary}
                                onChange={(e) => setEditForm({ ...editForm, salary: e.target.value })}
                                required
                                min="0"
                            />
                            <input
                                className="ios-input"
                                placeholder="Designation (optional)"
                                value={editForm.designation}
                                onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                            />
                            <input
                                className="ios-input"
                                placeholder="Address (optional)"
                                value={editForm.address}
                                onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                            />
                        </form>
                    </div>
                </div>
            )}
                </div>
            )}
        </ProtectedSection>
    )
}

function EmployeeCard({
    employee,
    isReordering,
    isFirst,
    isLast,
    onMoveUp,
    onMoveDown,
    onEdit,
    onDelete,
    onClick,
}: {
    employee: EmployeeSummary
    isReordering: boolean
    isFirst: boolean
    isLast: boolean
    onMoveUp: () => void
    onMoveDown: () => void
    onEdit: () => void
    onDelete: () => void
    onClick: () => void
}) {
    // Right slide (reveals left actions): Edit
    const leftActions: SwipeAction[] = [
        {
            key: 'edit',
            label: 'Edit',
            icon: <Pencil className="w-5 h-5 text-white" />,
            color: '#007AFF',
            onClick: onEdit,
        },
    ]

    // Left slide (reveals right actions): Delete
    const rightActions: SwipeAction[] = [
        {
            key: 'delete',
            label: 'Delete',
            icon: <Trash2 className="w-5 h-5 text-white" />,
            color: '#FF3B30',
            onClick: onDelete,
        },
    ]

    return (
        <SwipeableRow
            id={`employee-${employee.id}`}
            leftActions={leftActions}
            rightActions={rightActions}
            disabled={isReordering}
            onClick={isReordering ? undefined : onClick}
            style={{
                boxShadow: '0 1px 3px rgba(0,0,0,0.04), 0 0 0 0.5px rgba(0,0,0,0.04)',
            }}
        >
            <div className={`flex items-center justify-between px-3.5 py-2.5 select-none ${isReordering ? '' : 'cursor-pointer'}`}>
                {isReordering && <ReorderGrip />}
                <div className="flex-1 pr-2.5 min-w-0">
                    <h3 className="text-[15.5px] font-semibold text-gray-900 leading-tight truncate">
                        {employee.name}
                    </h3>
                    <p className="text-[12px] text-ios-gray mt-0.5 leading-tight">
                        {employee.designation || 'No designation'} · ₹{employee.salary.toLocaleString('en-IN')}/mo
                    </p>
                </div>
                {isReordering ? (
                    <ReorderRowActions
                        isFirst={isFirst}
                        isLast={isLast}
                        onMoveUp={onMoveUp}
                        onMoveDown={onMoveDown}
                    />
                ) : (
                    <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                            <span className="text-[11.5px] text-ios-gray block leading-tight">
                                ₹{employee.totalSalary.toLocaleString('en-IN')}
                            </span>
                            <span
                                className={`text-[15.5px] font-semibold tabular-nums block leading-tight ${
                                    employee.balance > 0
                                        ? 'text-ios-red'
                                        : employee.balance < 0
                                        ? 'text-ios-green'
                                        : 'text-ios-blue'
                                }`}
                            >
                                {employee.balance < 0
                                    ? `- ₹${Math.abs(employee.balance).toLocaleString('en-IN')}`
                                    : `₹${employee.balance.toLocaleString('en-IN')}`}
                            </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-ios-gray3" />
                    </div>
                )}
            </div>
        </SwipeableRow>
    )
}
