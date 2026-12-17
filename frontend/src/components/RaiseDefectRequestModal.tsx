import React, { useState, useEffect } from 'react';
import { X, AlertTriangle, Send } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '../lib/api';

interface RaiseDefectRequestModalProps {
    isOpen: boolean;
    onClose: () => void;
    workOrder: any;
    initialDefectSummary?: string;
}

export const RaiseDefectRequestModal: React.FC<RaiseDefectRequestModalProps> = ({
    isOpen,
    onClose,
    workOrder,
    initialDefectSummary,
}) => {
    const queryClient = useQueryClient();
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('HIGH');
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen || !workOrder) return;
        const assetName = workOrder.asset?.name || workOrder.assetName || 'Machine';
        const defaultTitle = initialDefectSummary
            ? `Defect on ${assetName}: ${initialDefectSummary}`
            : `Defect found during ${workOrder.title || 'PM Check'}`;

        setTitle(defaultTitle.slice(0, 240));
        setDescription(
            [
                `Reported from Work Order #${workOrder.workOrderNo || workOrder.id?.slice(-6) || ''}: ${workOrder.title || ''}`,
                initialDefectSummary ? `Failed Check / Defect: ${initialDefectSummary}` : '',
                workOrder.resolutionNotes ? `Technician Notes: ${workOrder.resolutionNotes}` : '',
            ]
                .filter(Boolean)
                .join('\n')
        );
        setPriority('HIGH');
    }, [isOpen, workOrder, initialDefectSummary]);

    if (!isOpen || !workOrder) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) {
            toast.error('Please enter a defect title.');
            return;
        }
        if (!workOrder.assetId) {
            toast.error('This Work Order does not have an asset linked.');
            return;
        }

        setIsSubmitting(true);
        try {
            await api.post('/requests', {
                title: title.trim(),
                description: description.trim() || undefined,
                assetId: workOrder.assetId,
                locationId: workOrder.locationId || undefined,
                priority,
            });
            queryClient.invalidateQueries({ queryKey: ['requests'] });
            toast.success('Maintenance Request raised! Sent to Request Board (To Acknowledge).');
            onClose();
        } catch (err: any) {
            toast.error(err?.response?.data?.message || 'Failed to raise maintenance request');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[350] flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={onClose} />
            <form
                onSubmit={handleSubmit}
                className="relative w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden z-10 animate-in zoom-in-95 duration-150"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-5 py-4 border-b border-border bg-amber-50/70 dark:bg-amber-950/25 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                            <AlertTriangle className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-black text-foreground">
                                Raise Maintenance Request
                            </h3>
                            <p className="text-[11px] text-muted-foreground font-medium">
                                Sends directly to Request Board (To Acknowledge)
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-5 space-y-3.5">
                    <div className="text-xs bg-muted/40 border border-border/70 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-muted-foreground font-semibold">Machine:</span>
                        <span className="font-bold text-foreground truncate">
                            {workOrder.asset?.name || workOrder.assetName || 'Assigned Asset'}
                        </span>
                    </div>

                    <div className="space-y-1">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                            Defect / Issue Title *
                        </label>
                        <input
                            type="text"
                            required
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="e.g. Belt cracked on main conveyor"
                            className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-border bg-background text-foreground outline-none focus:border-primary"
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                            Priority
                        </label>
                        <select
                            value={priority}
                            onChange={(e) => setPriority(e.target.value as any)}
                            className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-border bg-background text-foreground outline-none cursor-pointer"
                        >
                            <option value="LOW">Low</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="HIGH">High</option>
                            <option value="CRITICAL">Critical</option>
                        </select>
                    </div>

                    <div className="space-y-1">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                            Observation Details
                        </label>
                        <textarea
                            rows={3}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Describe what was found during the check..."
                            className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground outline-none focus:border-primary resize-none"
                        />
                    </div>
                </div>

                <div className="px-5 py-3.5 border-t border-border bg-muted/20 flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-bold text-foreground cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={isSubmitting || !title.trim()}
                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
                    >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isSubmitting ? 'Sending...' : 'Submit Request'}</span>
                    </button>
                </div>
            </form>
        </div>
    );
};
