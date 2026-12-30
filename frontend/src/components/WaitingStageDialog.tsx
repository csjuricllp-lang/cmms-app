import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const QUICK_REASONS = ['Spares awaited', 'Machine not released', 'Vendor / specialist awaited'];

const toLocalInput = (value?: string | null) => {
    if (!value) return '';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/**
 * Asked when a request is moved to Partly Resolved: why the job is waiting, and
 * (optionally) the new expected finish date. The job card is paused meanwhile.
 */
export const WaitingStageDialog: React.FC<{
    open: boolean;
    currentDueDate?: string | null;
    busy?: boolean;
    onCancel: () => void;
    onConfirm: (reason: string, expectedDate?: string) => void;
}> = ({ open, currentDueDate, busy, onCancel, onConfirm }) => {
    const [reason, setReason] = useState('');
    const [expected, setExpected] = useState('');

    useEffect(() => {
        if (open) {
            setReason('');
            setExpected(toLocalInput(currentDueDate));
        }
    }, [open, currentDueDate]);

    if (!open || typeof document === 'undefined') return null;

    const original = toLocalInput(currentDueDate);
    const dateChanged = expected && expected !== original;
    const inPast = expected && new Date(expected).getTime() < Date.now() - 60_000;

    return createPortal(
        <div className="fixed inset-0 z-[100000] bg-black/50 flex items-center justify-center p-4" onClick={onCancel}>
            <div
                role="dialog"
                aria-label="Why is the job waiting?"
                className="bg-card w-full max-w-md rounded-2xl shadow-2xl border border-border"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between px-5 h-14 border-b border-border">
                    <h2 className="text-[15px] font-semibold text-foreground">Why is the job waiting?</h2>
                    <button type="button" onClick={onCancel} aria-label="Close" className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted">
                        <X className="w-4 h-4" />
                    </button>
                </div>
                <div className="p-5 space-y-4">
                    <p className="text-[13px] text-muted-foreground">
                        The job card will be paused, so it won't be flagged as overdue while it waits.
                    </p>
                    <div className="space-y-1.5">
                        <label className="text-[12px] font-semibold text-foreground">Reason *</label>
                        <div className="flex flex-wrap gap-1.5">
                            {QUICK_REASONS.map((r) => (
                                <button
                                    key={r}
                                    type="button"
                                    onClick={() => setReason(r)}
                                    className={`px-2.5 py-1 rounded-lg text-[12px] font-medium border ${reason === r ? 'bg-primary/10 border-primary/40 text-primary' : 'border-border text-muted-foreground hover:bg-muted'}`}
                                >
                                    {r}
                                </button>
                            ))}
                        </div>
                        <input
                            type="text"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            maxLength={500}
                            placeholder="Or type the reason"
                            aria-label="Reason"
                            className="w-full h-10 px-3 border border-border rounded-lg text-[13px] bg-card outline-none focus:border-primary"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[12px] font-semibold text-foreground">New expected finish date</label>
                        <input
                            type="datetime-local"
                            value={expected}
                            onChange={(e) => setExpected(e.target.value)}
                            aria-label="New expected finish date"
                            className="w-full h-10 px-3 border border-border rounded-lg text-[13px] bg-card outline-none focus:border-primary"
                        />
                        <p className="text-[11px] text-muted-foreground">
                            {inPast ? 'This date is in the past.' : 'Leave as it is if the date does not change. The first date is always kept.'}
                        </p>
                    </div>
                </div>
                <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-border">
                    <button type="button" onClick={onCancel} className="px-4 py-2 text-[13px] font-medium text-muted-foreground hover:text-foreground">
                        Cancel
                    </button>
                    <button
                        type="button"
                        disabled={busy || !reason.trim() || Boolean(inPast)}
                        onClick={() => onConfirm(reason.trim(), dateChanged ? new Date(expected).toISOString() : undefined)}
                        className="px-5 py-2 bg-primary hover:bg-primary/90 text-white text-[13px] font-semibold rounded-lg disabled:opacity-50"
                    >
                        {busy ? 'Saving...' : 'Pause job'}
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
};
