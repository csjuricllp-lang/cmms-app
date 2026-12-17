import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Activity, Calendar, Clock, User, ClipboardList } from 'lucide-react';
import { cn } from '../lib/utils';
import { formatRequestCode } from '../lib/requestNumber';
import { PriorityBadge } from './PriorityBadge';
import { findProgressOptionMeta, getProgressBadgeClass, isProgressVisibleForStage } from '../lib/requestProgress';
import { getRequestConditionMeta } from '../lib/requestCondition';
import { ConditionBadge } from './ConditionBadge';
import {
    REQUEST_STATUS_META,
    STAGE_META,
    normalizeStageKey,
    type StageStatusMeta,
} from '../lib/requestStage';
import { StageSelect } from './StageSelect';

export { REQUEST_STATUS_META, STAGE_META };

const formatDateTime = (value?: string | null): string => {
    if (!value) return '—';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(d);
};

export interface RequestStatusModalProps {
    isOpen: boolean;
    request: any | null;
    onClose: () => void;
    onStageChange?: (newStage: string) => void;
}

/**
 * Read-only modal displaying individual status details for a maintenance request.
 */
export const RequestStatusModal: React.FC<RequestStatusModalProps> = ({
    isOpen,
    request,
    onClose,
    onStageChange,
}) => {
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    const normalizedStatus = normalizeStageKey(request?.status);
    const statusMeta = REQUEST_STATUS_META[normalizedStatus] || {
        label: normalizedStatus,
        description: 'Current stage of this maintenance request.',
        badgeClass: 'bg-muted text-foreground border-border',
        dotClass: 'bg-slate-400',
    };

    const reqCode = formatRequestCode(request);
    const woCode = request?.workOrder?.id
        ? `WO-${String(request.workOrder.id).split('-')[0].toUpperCase()}`
        : null;
    const submitter = request?.guestName || request?.requester?.user?.name || '—';
    const showProgress = isProgressVisibleForStage(normalizedStatus);

    const stageTimeline = (() => {
        if (Array.isArray(request?.stageHistory) && request.stageHistory.length > 0) {
            return request.stageHistory.map((item: any) => ({
                id: item.id,
                toStage: String(item.toStage || '').toUpperCase(),
                fromStage: item.fromStage ? String(item.fromStage).toUpperCase() : null,
                changedAt: item.changedAt,
                changedByName: item.changedByName || 'System',
                reason: item.reason || null,
            }));
        }
        const fallback: Array<{
            id: string;
            toStage: string;
            fromStage: string | null;
            changedAt: string;
            changedByName: string;
            reason: string | null;
        }> = [];
        if (request?.createdAt) {
            fallback.push({
                id: 'fallback-created',
                toStage: 'TO_ACKNOWLEDGE',
                fromStage: null,
                changedAt: request.createdAt,
                changedByName: submitter !== '—' ? submitter : 'System',
                reason: null,
            });
        }
        if (request?.acknowledgedAt) {
            fallback.push({
                id: 'fallback-ack',
                toStage: 'TO_ALLOCATE',
                fromStage: 'TO_ACKNOWLEDGE',
                changedAt: request.acknowledgedAt,
                changedByName: 'System',
                reason: null,
            });
        }
        if (request?.allocatedAt) {
            fallback.push({
                id: 'fallback-alloc',
                toStage: 'ALLOCATED',
                fromStage: 'TO_ALLOCATE',
                changedAt: request.allocatedAt,
                changedByName: 'System',
                reason: null,
            });
        }
        if (request?.underObservationAt) {
            fallback.push({
                id: 'fallback-obs',
                toStage: 'UNDER_OBSERVATION',
                fromStage: 'ALLOCATED',
                changedAt: request.underObservationAt,
                changedByName: 'System',
                reason: null,
            });
        }
        if (request?.partiallyClosedAt) {
            fallback.push({
                id: 'fallback-partial',
                toStage: 'PARTIALLY_CLOSED',
                fromStage: null,
                changedAt: request.partiallyClosedAt,
                changedByName: 'System',
                reason: null,
            });
        }
        if (request?.resolvedAt) {
            fallback.push({
                id: 'fallback-resolved',
                toStage: 'RESOLVED',
                fromStage: null,
                changedAt: request.resolvedAt,
                changedByName: 'Admin',
                reason: null,
            });
        }
        if (request?.closedAt) {
            fallback.push({
                id: 'fallback-closed',
                toStage: 'CLOSED',
                fromStage: null,
                changedAt: request.closedAt,
                changedByName: 'System',
                reason: null,
            });
        }
        if (request?.cancelledAt) {
            fallback.push({
                id: 'fallback-cancelled',
                toStage: 'CANCELLED',
                fromStage: null,
                changedAt: request.cancelledAt,
                changedByName: 'System',
                reason: request.cancellationReason || null,
            });
        }
        return fallback.sort(
            (a, b) => new Date(a.changedAt).getTime() - new Date(b.changedAt).getTime(),
        );
    })();

    const isAutoClosed = Boolean(
        stageTimeline.some(
            (item) => item.toStage === 'CLOSED' && (item.reason?.includes('Auto-closed') || item.changedByName?.includes('Auto-closed')),
        ),
    );

    return (
        <AnimatePresence>
            {isOpen && request && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="request-status-modal-title"
                    className="fixed inset-0 z-[220] flex items-center justify-center p-4 sm:p-6"
                >
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
                    />
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: 12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96, y: 12 }}
                        className="relative w-full max-w-md max-h-[90vh] flex flex-col bg-card border border-border rounded-2xl shadow-2xl overflow-hidden z-10"
                    >
                        {/* Header */}
                        <div className="px-6 py-4 border-b border-border flex items-start justify-between gap-4 bg-muted/20 shrink-0">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="px-2 py-0.5 rounded bg-primary/10 text-primary text-[11px] font-black uppercase tracking-wider">
                                        {reqCode}
                                    </span>
                                    <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                                        Read-Only Stage
                                    </span>
                                </div>
                                <h3
                                    id="request-status-modal-title"
                                    className="text-base font-bold text-foreground truncate"
                                >
                                    {request.title || 'Request Stage Details'}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={onClose}
                                aria-label="Close stage details"
                                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="p-6 space-y-5 overflow-y-auto flex-1">
                            {/* Current Stage Banner */}
                            <div className="p-4 rounded-xl bg-muted/30 border border-border space-y-2.5">
                                <div className="flex items-center justify-between gap-3">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                        <Activity className="w-3.5 h-3.5 text-primary" />
                                        Current Stage
                                    </span>
                                    {onStageChange ? (
                                        <StageSelect
                                            value={request.status}
                                            allowClosedOption={false}
                                            onChange={onStageChange}
                                        />
                                    ) : (
                                        <span
                                            className={cn(
                                                'w-[155px] h-7 inline-flex items-center justify-center px-2.5 rounded-md text-[11px] font-bold uppercase tracking-wider whitespace-nowrap',
                                                statusMeta.badgeClass
                                            )}
                                        >
                                            {statusMeta.label}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-muted-foreground leading-relaxed">
                                    {statusMeta.description}
                                </p>
                                {statusMeta.movedBy && (
                                    <div className="pt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                                        <span className="font-bold uppercase tracking-wider text-[10px]">Moved here by:</span>
                                        <span className="font-semibold text-foreground">{statusMeta.movedBy}</span>
                                    </div>
                                )}
                                {request?.cancellationReason && (
                                    <div className="mt-2 p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
                                        <span className="font-bold uppercase tracking-wider text-[10px] block mb-0.5">Cancellation Reason</span>
                                        {request.cancellationReason}
                                    </div>
                                )}
                                {isAutoClosed && (
                                    <div className="mt-2 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
                                        <span className="font-bold uppercase tracking-wider text-[10px]">Auto-closed</span>
                                        <span className="text-[11px] font-medium">Closed automatically after requester response period</span>
                                    </div>
                                )}
                            </div>

                            {/* Metadata Grid */}
                            <div className="grid grid-cols-2 gap-3 text-xs">
                                <div className="p-3 rounded-xl bg-muted/20 border border-border/80 space-y-1">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                                        Priority
                                    </span>
                                    <PriorityBadge priority={request.priority || 'NONE'} className="w-[110px]" />
                                </div>
                                <div className="p-3 rounded-xl bg-muted/20 border border-border/80 space-y-1">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                                        Condition
                                    </span>
                                    {(() => {
                                        const condMeta = getRequestConditionMeta(request?.condition);
                                        if (!condMeta) {
                                            return <span className="text-xs text-muted-foreground italic">—</span>;
                                        }
                                        return (
                                            <div className="space-y-1">
                                                <ConditionBadge condition={request?.condition} size="sm" className="w-[145px]" />
                                                <p className="text-[11px] text-muted-foreground leading-snug">
                                                    {condMeta.meaning}
                                                </p>
                                                {request?.conditionRemark && (
                                                    <div className="mt-1 pt-1 border-t border-border/50 text-[11px]">
                                                        <span className="font-bold text-amber-700 dark:text-amber-400 block text-[10px] uppercase tracking-wider">
                                                            Admin Correction:
                                                        </span>
                                                        <span className="italic text-foreground/80">
                                                            "{request.conditionRemark}"
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })()}
                                </div>
                                <div className="p-3 rounded-xl bg-muted/20 border border-border/80 space-y-1">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                                        <User className="w-3 h-3" />
                                        Raised By
                                    </span>
                                    <span className="font-semibold text-foreground block truncate" title={submitter}>
                                        {submitter}
                                    </span>
                                </div>
                                <div className="p-3 rounded-xl bg-muted/20 border border-border/80 space-y-1">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                                        <Calendar className="w-3 h-3" />
                                        Submitted On
                                    </span>
                                    <span className="font-semibold text-foreground block">
                                        {formatDateTime(request.createdAt)}
                                    </span>
                                </div>
                                <div className="p-3 rounded-xl bg-muted/20 border border-border/80 space-y-1">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                                        <Clock className="w-3 h-3" />
                                        Last Updated
                                    </span>
                                    <span className="font-semibold text-foreground block">
                                        {formatDateTime(request.updatedAt)}
                                    </span>
                                </div>
                            </div>

                            {/* Linked Work Order Progress */}
                            <div className="p-4 rounded-xl bg-muted/20 border border-border/80 space-y-2">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                    <ClipboardList className="w-3.5 h-3.5 text-primary" />
                                    Work Order Progress
                                </span>
                                {request.workOrder ? (
                                    (() => {
                                        const progressLabel = request.workOrder.progress || 'Yet to Attend';
                                        const progressMeta = findProgressOptionMeta(progressLabel);
                                        return (
                                            <div className="space-y-1.5">
                                                <div className="flex items-center justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-bold text-foreground truncate">
                                                            {woCode}
                                                            {request.workOrder.title ? ` • ${request.workOrder.title}` : ''}
                                                        </p>
                                                        {(request.workOrder.assignedTo?.user?.name || request.workOrder.assignedTeam?.name) && (
                                                            <p className="text-xs text-muted-foreground truncate mt-0.5">
                                                                Assigned: {request.workOrder.assignedTo?.user?.name || request.workOrder.assignedTeam?.name}
                                                            </p>
                                                        )}
                                                    </div>
                                                    {showProgress ? (
                                                        <span className="text-xs font-bold uppercase tracking-wider text-foreground/90 shrink-0 whitespace-nowrap">
                                                            {progressLabel}
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs font-bold text-muted-foreground shrink-0">
                                                            —
                                                        </span>
                                                    )}
                                                </div>
                                                {showProgress && progressMeta?.description && (
                                                    <p className="text-xs text-muted-foreground">
                                                        {progressMeta.description}
                                                    </p>
                                                )}
                                                {!showProgress && (
                                                    <p className="text-xs text-muted-foreground">
                                                        Progress applies only while Stage is Allocated or Partially Closed.
                                                    </p>
                                                )}
                                            </div>
                                        );
                                    })()
                                ) : (
                                    <div className="flex items-center justify-between gap-3">
                                        <p className="text-xs text-muted-foreground italic">
                                            No work order has been created for this request yet.
                                        </p>
                                        <span className="text-xs font-bold text-muted-foreground shrink-0">
                                            —
                                        </span>
                                    </div>
                                )}
                            </div>

                            {/* Stage Movement History */}
                            <div className="p-4 rounded-xl bg-muted/20 border border-border/80 space-y-3">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                    <Clock className="w-3.5 h-3.5 text-primary" />
                                    Stage Movement History
                                </span>
                                {stageTimeline.length > 0 ? (
                                    <div className="space-y-2.5">
                                        {stageTimeline.map((entry: any) => {
                                            const meta = REQUEST_STATUS_META[entry.toStage];
                                            return (
                                                <div
                                                    key={entry.id}
                                                    className="flex items-start justify-between gap-3 text-xs border-l-2 border-border pl-3 py-0.5"
                                                >
                                                    <div className="min-w-0 space-y-0.5">
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <span
                                                                className={cn(
                                                                    'w-2 h-2 rounded-full shrink-0',
                                                                    meta?.dotClass || 'bg-slate-400',
                                                                )}
                                                            />
                                                            <span className="font-bold text-foreground">
                                                                {meta?.label || entry.toStage}
                                                            </span>
                                                        </div>
                                                        <p className="text-[11px] text-muted-foreground">
                                                            By <span className="font-semibold text-foreground/85">{entry.changedByName}</span>
                                                        </p>
                                                        {entry.reason && (
                                                            <p className="text-[11px] text-muted-foreground italic">
                                                                Reason: {entry.reason}
                                                            </p>
                                                        )}
                                                    </div>
                                                    <span className="text-[11px] font-medium text-muted-foreground shrink-0 whitespace-nowrap">
                                                        {formatDateTime(entry.changedAt)}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <p className="text-xs text-muted-foreground italic">
                                        No stage movements recorded yet.
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* Footer */}
                        <div className="px-6 py-3.5 border-t border-border bg-muted/20 flex justify-end shrink-0">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 rounded-lg border border-border bg-card hover:bg-muted text-xs font-bold text-foreground transition-colors cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};
