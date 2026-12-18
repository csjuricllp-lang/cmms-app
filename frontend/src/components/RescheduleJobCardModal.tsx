import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, CalendarClock, AlertCircle, Clock, ShieldCheck, History } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { api } from '../lib/api';
import { getRescheduleAudits, saveRescheduleAudit } from '../utils/rescheduleAuditUtils';

interface RescheduleJobCardModalProps {
    isOpen: boolean;
    onClose: () => void;
    workOrder: any;
    onSuccess?: (updatedWo: any) => void;
}

const RESCHEDULE_REASONS = [
    'Spares Awaited',
    'Machine Not Released by Production',
    'Technician on Emergency Breakdown',
    'Specialist Tool / Vendor Required',
    'Production Schedule Clash',
    'Customer / Requester Requested Delay',
    'Other (Specify Reason Below)'
];

export const RescheduleJobCardModal: React.FC<RescheduleJobCardModalProps> = ({
    isOpen,
    onClose,
    workOrder,
    onSuccess
}) => {
    const [newDueDate, setNewDueDate] = useState('');
    const [selectedReason, setSelectedReason] = useState(RESCHEDULE_REASONS[0]);
    const [customReasonText, setCustomReasonText] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen && workOrder) {
            setErrorMessage(null);
            setSelectedReason(RESCHEDULE_REASONS[0]);
            setCustomReasonText('');

            const initialTarget = workOrder.initialNewDueDate || workOrder.dueDate;
            if (initialTarget) {
                const date = new Date(initialTarget);
                if (!isNaN(date.getTime())) {
                    const localIso = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
                        .toISOString()
                        .slice(0, 16);
                    setNewDueDate(localIso);
                } else {
                    setNewDueDate('');
                }
            } else {
                // Default to tomorrow 18:00
                const tomorrow = new Date();
                tomorrow.setDate(tomorrow.getDate() + 1);
                tomorrow.setHours(18, 0, 0, 0);
                const localIso = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60000)
                    .toISOString()
                    .slice(0, 16);
                setNewDueDate(localIso);
            }
        }
    }, [isOpen, workOrder]);

    const cleanId = String(workOrder?.id || '').split('__')[0];
    // Hooks must run on every render, so this sits above the early return below
    const historyEntries = useMemo(() => {
        if (!isOpen || !workOrder) return [];
        return getRescheduleAudits(cleanId, workOrder);
    }, [cleanId, workOrder, isOpen]);

    if (!isOpen || !workOrder) return null;

    const originalDueDate = workOrder.customFields?.originalDueDate || workOrder.dueDate;

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);

        if (!newDueDate) {
            setErrorMessage('Please select a valid new Due By date & time.');
            return;
        }

        const chosenDate = new Date(newDueDate);
        if (isNaN(chosenDate.getTime())) {
            setErrorMessage('Invalid date & time format.');
            return;
        }

        const isOther = selectedReason.startsWith('Other');
        if (isOther && !customReasonText.trim()) {
            setErrorMessage('Please describe the reason when selecting "Other".');
            return;
        }

        const fullReason = isOther
            ? customReasonText.trim()
            : customReasonText.trim()
                ? `${selectedReason}: ${customReasonText.trim()}`
                : selectedReason;

        if (!fullReason) {
            setErrorMessage('A reason is mandatory for changing the Due By date (Section D.4 compliance).');
            return;
        }

        const cleanId = String(workOrder.id || '').split('__')[0];
        if (!cleanId) {
            setErrorMessage('Target ID not found.');
            return;
        }

        // Build audit record
        const auditRecord = {
            id: cleanId,
            calendarItemId: workOrder.calendarItemId,
            workOrderNo: workOrder.workOrderNo || workOrder.title,
            title: workOrder.title,
            previousDueDate: workOrder.dueDate ? new Date(workOrder.dueDate).toISOString() : undefined,
            newDueDate: chosenDate.toISOString(),
            changedAt: new Date().toISOString(),
            changedBy: 'Jose Plakkeel (Admin)',
            reason: selectedReason,
            notes: customReasonText.trim() || undefined
        };

        // Demo / Spec scenarios simulation
        if (cleanId.startsWith('demo-') || cleanId.startsWith('spec-')) {
            saveRescheduleAudit(auditRecord);
            setIsSubmitting(true);
            setTimeout(() => {
                setIsSubmitting(false);
                toast.success('Due By date updated with audit reason');
                if (onSuccess) {
                    onSuccess({ newDueDate: chosenDate.toISOString(), id: cleanId, ...auditRecord });
                }
                onClose();
            }, 300);
            return;
        }

        try {
            setIsSubmitting(true);
            let resData: any = null;

            const isExplicitPm = Boolean(workOrder.isPMSchedule || workOrder.pmScheduleId);

            if (isExplicitPm) {
                try {
                    const pmRes = await api.patch(`/preventive-maintenance/${cleanId}`, {
                        nextDueDate: chosenDate.toISOString(),
                        dueDateChangeReason: fullReason
                    });
                    resData = pmRes.data;
                } catch (pmErr: any) {
                    const woRes = await api.patch(`/work-orders/${cleanId}`, {
                        dueDate: chosenDate.toISOString(),
                        dueDateChangeReason: fullReason
                    });
                    resData = woRes.data;
                }
            } else {
                try {
                    const woRes = await api.patch(`/work-orders/${cleanId}`, {
                        dueDate: chosenDate.toISOString(),
                        dueDateChangeReason: fullReason
                    });
                    resData = woRes.data;
                } catch (woErr: any) {
                    if (woErr?.response?.status === 404 || woErr?.message?.includes('not found') || woErr?.response?.data?.message?.includes('not found')) {
                        const pmRes = await api.patch(`/preventive-maintenance/${cleanId}`, {
                            nextDueDate: chosenDate.toISOString(),
                            dueDateChangeReason: fullReason
                        });
                        resData = pmRes.data;
                    } else {
                        throw woErr;
                    }
                }
            }

            saveRescheduleAudit(auditRecord);
            toast.success('Due By date updated with audit reason');
            if (onSuccess) {
                onSuccess({ ...(resData || {}), newDueDate: chosenDate.toISOString(), ...auditRecord });
            }
            onClose();
        } catch (err: any) {
            console.error('Failed to reschedule Due By:', err);
            const msg = err.response?.data?.message || err.message || 'Failed to update Due By date';
            setErrorMessage(msg);
            toast.error(msg);
        } finally {
            setIsSubmitting(false);
        }
    };

    return createPortal(
        <AnimatePresence>
            <div className="fixed inset-0 z-[1000005] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 10 }}
                    transition={{ duration: 0.15 }}
                    className="relative w-full max-w-lg bg-card border border-border shadow-2xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh]"
                >
                    {/* Header */}
                    <div className="px-6 py-5 border-b border-border bg-muted/30 flex items-start justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shadow-xs">
                                <CalendarClock className="w-5 h-5" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h3 className="text-lg font-semibold tracking-tight text-foreground">
                                        Reschedule Due By
                                    </h3>
                                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                                        Admin Only
                                    </span>
                                </div>
                                <p className="text-xs text-muted-foreground font-semibold mt-0.5">
                                    Job #{workOrder.workOrderNo || workOrder.id?.slice(0, 8)} • {workOrder.title}
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Form Body */}
                    <form onSubmit={handleSave} className="p-6 space-y-5 overflow-y-auto">
                        {errorMessage && (
                            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 text-xs font-semibold">
                                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>{errorMessage}</span>
                            </div>
                        )}

                        {/* Baseline / Promised Date Information */}
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-muted/40 border border-border space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                                <span className="flex items-center gap-1.5">
                                    <Clock className="w-3.5 h-3.5" />
                                    Current Due By:
                                </span>
                                <span className="text-foreground font-semibold">
                                    {workOrder.dueDate
                                        ? new Date(workOrder.dueDate).toLocaleString('en-US', {
                                              month: 'short',
                                              day: 'numeric',
                                              year: 'numeric',
                                              hour: '2-digit',
                                              minute: '2-digit'
                                          })
                                        : 'Not established'}
                                </span>
                            </div>

                            {originalDueDate && (
                                <div className="flex items-center justify-between text-xs font-bold text-muted-foreground pt-1 border-t border-border/60">
                                    <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                        Original Promised Target:
                                    </span>
                                    <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                        {new Date(originalDueDate).toLocaleString('en-US', {
                                            month: 'short',
                                            day: 'numeric',
                                            year: 'numeric',
                                            hour: '2-digit',
                                            minute: '2-digit'
                                        })}
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* New Due Date & Time Picker */}
                        <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-muted-foreground">
                                New Target Due Date & Time <span className="text-rose-500">*</span>
                            </label>
                            <input
                                type="datetime-local"
                                required
                                value={newDueDate}
                                onChange={(e) => setNewDueDate(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm font-semibold text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary outline-hidden transition-all shadow-xs"
                            />
                            <p className="text-[11px] text-muted-foreground font-medium">
                                Technician will work to this revised deadline.
                            </p>
                        </div>

                        {/* Mandatory Audit Reason */}
                        <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-muted-foreground">
                                Reason for Change (Mandatory) <span className="text-rose-500">*</span>
                            </label>
                            <select
                                value={selectedReason}
                                onChange={(e) => setSelectedReason(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm font-semibold text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary outline-hidden transition-all shadow-xs"
                            >
                                {RESCHEDULE_REASONS.map((r) => (
                                    <option key={r} value={r}>
                                        {r}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Additional Custom Details / Reason Notes */}
                        <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-muted-foreground">
                                {selectedReason.startsWith('Other')
                                    ? 'Detailed Reason (Required) *'
                                    : 'Audit Notes / Context (Optional)'}
                            </label>
                            <textarea
                                rows={2}
                                value={customReasonText}
                                onChange={(e) => setCustomReasonText(e.target.value)}
                                placeholder={
                                    selectedReason.startsWith('Other')
                                        ? 'Provide specific operational reason for rescheduling...'
                                        : 'Optional context, e.g. PO #1234 awaited, awaiting vendor slot...'
                                }
                                className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-xs font-medium text-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary outline-hidden transition-all shadow-xs resize-none"
                            />
                        </div>

                        {/* Revision History If Present */}
                        {historyEntries.length > 0 && (
                            <div className="space-y-2 pt-2 border-t border-border">
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                                    <History className="w-3.5 h-3.5 text-primary" />
                                    Previous Rescheduling Audits ({historyEntries.length})
                                </div>
                                <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                                    {historyEntries.slice().reverse().map((entry: any, i: number) => (
                                        <div
                                            key={i}
                                            className="p-2 rounded-lg bg-muted/40 border border-border/70 text-[11px] space-y-0.5"
                                        >
                                            <div className="flex items-center justify-between font-bold text-foreground">
                                                <span>Reason: {entry.reason || 'Rescheduled'}</span>
                                                <span className="text-muted-foreground font-semibold text-[11px]">
                                                    {entry.changedAt ? new Date(entry.changedAt).toLocaleDateString() : ''}
                                                </span>
                                            </div>
                                            <div className="text-muted-foreground text-[11px]">
                                                Changed to: {entry.newDueDate ? new Date(entry.newDueDate).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '—'}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Section D.4 Compliance Callout */}
                        <div className="p-3 rounded-xl bg-primary/5 border border-primary/15 text-[11px] text-muted-foreground space-y-1">
                            <div className="font-bold text-foreground flex items-center gap-1.5">
                                <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                                D.4 SLA & Audit Integrity
                            </div>
                            <p className="leading-relaxed">
                                The original promised date is preserved so management reports can compare promised vs. actual completion. Rescheduling is audited with mandatory reasons.
                            </p>
                        </div>

                        {/* Footer Buttons */}
                        <div className="pt-2 flex items-center justify-end gap-3 border-t border-border">
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={isSubmitting}
                                className="px-4 py-2 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted border border-border transition-colors disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="px-5 py-2 rounded-xl text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground transition-all shadow-md active:scale-95 disabled:opacity-50 flex items-center gap-2"
                            >
                                {isSubmitting ? (
                                    <>
                                        <Clock className="w-3.5 h-3.5 animate-spin" />
                                        Saving...
                                    </>
                                ) : (
                                    <>Save & Reschedule</>
                                )}
                            </button>
                        </div>
                    </form>
                </motion.div>
            </div>
        </AnimatePresence>,
        document.body
    );
};

