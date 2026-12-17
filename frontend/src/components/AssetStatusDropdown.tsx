import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Loader2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { toast } from 'react-hot-toast';

export interface AssetStatusDropdownProps {
    assetId: string;
    assetName?: string;
    currentStatus?: string;
    size?: 'sm' | 'md';
    className?: string;
    onStatusChange?: (newStatus: string) => void;
}

export const STATUS_DEFINITIONS = [
    {
        value: 'OPERATIONAL',
        label: 'Operational',
        dotColor: 'bg-emerald-500',
        badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
        description: 'Machine is healthy and in active production'
    },
    {
        value: 'DOWN',
        label: 'Down',
        dotColor: 'bg-rose-500',
        badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border-rose-300 dark:border-rose-800',
        description: 'Unplanned breakdown or failure (Downtime active)'
    },
    {
        value: 'MAINTENANCE',
        label: 'Maintenance',
        dotColor: 'bg-amber-500',
        badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-300 dark:border-amber-800',
        description: 'Under service, inspection, or PM overhaul'
    },
    {
        value: 'STANDBY',
        label: 'Standby',
        dotColor: 'bg-blue-500',
        badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300 border-blue-300 dark:border-blue-800',
        description: 'Healthy and working, but on idle reserve'
    },
];

export const AssetStatusDropdown: React.FC<AssetStatusDropdownProps> = ({
    assetId,
    assetName = 'Asset',
    currentStatus = 'OPERATIONAL',
    size = 'sm',
    className,
    onStatusChange
}) => {
    const queryClient = useQueryClient();
    const [isOpen, setIsOpen] = useState(false);
    const [isUpdating, setIsUpdating] = useState(false);
    const [pendingDeferralStatus, setPendingDeferralStatus] = useState<string | null>(null);
    const [deferralMode, setDeferralMode] = useState<'FIXED' | 'INDEFINITE'>('FIXED');
    const [deferralValue, setDeferralValue] = useState<number>(2);
    const [deferralUnit, setDeferralUnit] = useState<'WEEKS' | 'MONTHS' | 'DAYS'>('WEEKS');
    const [deferralReason, setDeferralReason] = useState('');
    const containerRef = useRef<HTMLDivElement>(null);

    const normStatus = (currentStatus || 'OPERATIONAL').toUpperCase();
    const activeDef = STATUS_DEFINITIONS.find(s => s.value === normStatus) || {
        value: normStatus,
        label: normStatus,
        dotColor: 'bg-slate-400',
        badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-900 border-slate-300',
        description: 'Current status'
    };

    // Close on outside click
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen]);

    const submitStatusChange = async (
        newStatus: string,
        extraPayload?: Record<string, any>
    ) => {
        setIsUpdating(true);
        try {
            await api.patch(`/assets/${assetId}`, {
                status: newStatus,
                statusChangeReason:
                    extraPayload?.statusChangeReason ||
                    `Status updated via Asset Console to ${newStatus}`,
                ...extraPayload,
            });
            queryClient.invalidateQueries({ queryKey: ['assets'] });
            queryClient.invalidateQueries({ queryKey: ['asset', assetId] });
            queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
            queryClient.invalidateQueries({ queryKey: ['metrics'] });

            if (newStatus === 'OPERATIONAL' && normStatus !== 'OPERATIONAL') {
                toast.success(`"${assetName}" is back Operational! PM department notified to review paused PMs.`);
            } else {
                toast.success(`Updated "${assetName}" status to ${newStatus}`);
            }
            onStatusChange?.(newStatus);
            setPendingDeferralStatus(null);
            setDeferralReason('');
            setIsOpen(false);
        } catch (err: any) {
            toast.error(err?.response?.data?.message || 'Failed to update asset status');
        } finally {
            setIsUpdating(false);
        }
    };

    const handleSelectStatus = async (newStatus: string, e: React.MouseEvent) => {
        e.stopPropagation();
        e.preventDefault();
        if (newStatus === normStatus) {
            setIsOpen(false);
            return;
        }

        if (['DOWN', 'MAINTENANCE', 'STANDBY'].includes(newStatus)) {
            setPendingDeferralStatus(newStatus);
            return;
        }

        await submitStatusChange(newStatus);
    };

    return (
        <div ref={containerRef} className={cn("relative inline-block text-left", className)}>
            <button
                type="button"
                disabled={isUpdating}
                onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    setIsOpen(!isOpen);
                }}
                className={cn(
                    "font-bold transition-all flex items-center justify-between gap-1 active:scale-95 cursor-pointer shadow-2xs group select-none",
                    size === 'sm' 
                        ? "text-[10px] px-2 py-0.5 rounded-full border" 
                        : "text-[12px] px-3 py-1.5 rounded-xl border shadow-xs",
                    activeDef.badgeClass,
                    isUpdating && "opacity-70 cursor-wait"
                )}
                title={`Change status of ${assetName} (Current: ${activeDef.label})`}
            >
                <div className="flex items-center gap-1.5">
                    {isUpdating ? (
                        <Loader2 className={cn("animate-spin", size === 'sm' ? "w-2.5 h-2.5" : "w-3 h-3")} />
                    ) : (
                        <span className={cn("rounded-full shrink-0", activeDef.dotColor, size === 'sm' ? "w-1.5 h-1.5" : "w-2 h-2")} />
                    )}
                    <span>{activeDef.label}</span>
                </div>
                <ChevronDown className={cn("opacity-60 transition-transform group-hover:opacity-100", size === 'sm' ? "w-2.5 h-2.5" : "w-3.5 h-3.5", isOpen && "rotate-180")} />
            </button>

            {/* Dropdown Menu */}
            {isOpen && (
                <div 
                    onClick={(e) => e.stopPropagation()}
                    className={cn(
                        "absolute right-0 mt-1.5 rounded-xl bg-card border border-border shadow-2xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150 space-y-1.5",
                        pendingDeferralStatus ? "w-72" : "w-60"
                    )}
                >
                    {pendingDeferralStatus ? (
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between border-b border-border pb-1.5">
                                <span className="text-[11px] font-black uppercase tracking-wider text-foreground">
                                    Defer Machine ({pendingDeferralStatus})
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setPendingDeferralStatus(null)}
                                    className="text-[11px] font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                    Back
                                </button>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                                    Expected Deferral Duration
                                </label>
                                <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => setDeferralMode('FIXED')}
                                        className={cn(
                                            "px-2 py-1.5 rounded-lg text-[11px] font-bold border text-center cursor-pointer transition-all",
                                            deferralMode === 'FIXED'
                                                ? "bg-primary/10 text-primary border-primary"
                                                : "bg-muted/40 text-muted-foreground border-border"
                                        )}
                                    >
                                        Weeks / Months
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDeferralMode('INDEFINITE')}
                                        className={cn(
                                            "px-2 py-1.5 rounded-lg text-[11px] font-bold border text-center cursor-pointer transition-all",
                                            deferralMode === 'INDEFINITE'
                                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500"
                                                : "bg-muted/40 text-muted-foreground border-border"
                                        )}
                                    >
                                        Until Active
                                    </button>
                                </div>
                            </div>

                            {deferralMode === 'FIXED' ? (
                                <div className="flex items-center gap-1.5">
                                    <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        value={deferralValue}
                                        onChange={(e) => setDeferralValue(Math.max(1, parseInt(e.target.value || '1', 10)))}
                                        className="w-16 px-2 py-1 text-xs font-bold rounded-lg border border-border bg-background text-foreground outline-none focus:border-primary"
                                    />
                                    <select
                                        value={deferralUnit}
                                        onChange={(e) => setDeferralUnit(e.target.value as any)}
                                        className="flex-1 px-2 py-1 text-xs font-bold rounded-lg border border-border bg-background text-foreground outline-none cursor-pointer"
                                    >
                                        <option value="WEEKS">Week(s)</option>
                                        <option value="MONTHS">Month(s)</option>
                                        <option value="DAYS">Day(s)</option>
                                    </select>
                                </div>
                            ) : (
                                <p className="text-[11px] text-muted-foreground bg-muted/40 p-2 rounded-lg border border-border/60">
                                    Unpredictable return: PMs will pause and notify the PM department automatically when the machine becomes Operational again.
                                </p>
                            )}

                            <input
                                type="text"
                                value={deferralReason}
                                onChange={(e) => setDeferralReason(e.target.value)}
                                placeholder="Reason (optional)..."
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-border bg-background text-foreground outline-none focus:border-primary"
                            />

                            <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() =>
                                    submitStatusChange(pendingDeferralStatus, {
                                        deferralMode,
                                        ...(deferralMode === 'FIXED' ? { deferralValue, deferralUnit } : {}),
                                        ...(deferralReason.trim() ? { statusChangeReason: deferralReason.trim() } : {}),
                                    })
                                }
                                className="w-full py-1.5 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-all cursor-pointer disabled:opacity-50"
                            >
                                {isUpdating ? 'Updating...' : `Set ${pendingDeferralStatus} & Pause PMs`}
                            </button>
                        </div>
                    ) : (
                        <>
                            <div className="px-2 py-1 border-b border-border text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
                                Change Machine Status
                            </div>
                            {STATUS_DEFINITIONS.map((status) => {
                                const isCurrent = status.value === normStatus;
                                return (
                                    <button
                                        key={status.value}
                                        type="button"
                                        onClick={(e) => handleSelectStatus(status.value, e)}
                                        className={cn(
                                            "w-full flex items-start gap-2.5 p-2 rounded-lg text-left transition-all cursor-pointer group",
                                            isCurrent 
                                                ? "bg-muted/80 text-foreground font-black" 
                                                : "hover:bg-muted/50 text-foreground/80 hover:text-foreground font-medium"
                                        )}
                                    >
                                        <span className={cn("w-2 h-2 rounded-full mt-1 shrink-0", status.dotColor)} />
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between">
                                                <p className="text-[12px] font-bold text-foreground leading-tight">
                                                    {status.label}
                                                </p>
                                                {isCurrent && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                                            </div>
                                            <p className="text-[10px] text-muted-foreground leading-snug mt-0.5 truncate">
                                                {status.description}
                                            </p>
                                        </div>
                                    </button>
                                );
                            })}
                        </>
                    )}
                </div>
            )}
        </div>
    );
};
