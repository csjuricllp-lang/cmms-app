import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    ClipboardCheck, X, AlertTriangle, CheckCircle2, 
    ArrowRight, MapPin, Hash, Plus, Minus, Layers
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';

interface CycleCountModalProps {
    isOpen: boolean;
    onClose: () => void;
    part: any;
    onSuccess?: () => void;
}

export const CycleCountModal: React.FC<CycleCountModalProps> = ({
    isOpen,
    onClose,
    part,
    onSuccess,
}) => {
    const [physicalQty, setPhysicalQty] = useState<number>(0);
    const [auditNotes, setAuditNotes] = useState<string>('Routine cycle count audit verified by technician');
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

    useEffect(() => {
        if (part) {
            setPhysicalQty(Number(part.quantity) || 0);
            setAuditNotes('Routine cycle count audit verified by technician');
        }
    }, [part]);

    if (!isOpen || !part) return null;

    const expectedQty = Number(part.quantity) || 0;
    const variance = physicalQty - expectedQty;
    const isZeroVariance = variance === 0;
    const isShortage = variance < 0;
    const isSurplus = variance > 0;

    const handleConfirmAudit = async () => {
        setIsSubmitting(true);
        try {
            // Send audit adjustment to the backend
            const noteText = auditNotes || 'Cycle count physical audit verification';
            await api.post(`/parts/${part.id}/adjust`, {
                quantity: variance,
                delta: variance,
                type: 'AUDIT',
                notes: noteText,
                reason: noteText,
            });

            if (isZeroVariance) {
                toast.success(`Cycle count verified: ${part.name} matches system records (${expectedQty} units).`);
            } else if (isShortage) {
                toast.success(`Cycle count updated: Recorded shortage of ${Math.abs(variance)} units for ${part.name}.`);
            } else {
                toast.success(`Cycle count updated: Recorded surplus of +${variance} units for ${part.name}.`);
            }

            if (onSuccess) onSuccess();
            onClose();
        } catch (err: any) {
            console.error('Cycle count audit failed:', err);
            toast.error(err?.response?.data?.message || 'Failed to record cycle count adjustment');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[10005] flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={onClose}
                className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />

            <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="relative w-full max-w-[520px] bg-card border border-border rounded-3xl shadow-2xl overflow-hidden z-10 flex flex-col font-outfit"
            >
                {/* Modal Header */}
                <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-muted/40 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 shrink-0 shadow-inner">
                            <ClipboardCheck className="w-6 h-6" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-foreground">
                                Inventory Cycle Count Audit
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                Verify physical shelf quantity against system inventory records.
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-muted rounded-full text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Modal Body */}
                <div className="p-6 space-y-5 text-sm">
                    {/* Part Details Card */}
                    <div className="p-4 rounded-2xl bg-muted/30 border border-border space-y-2">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h3 className="font-extrabold text-[15px] text-foreground leading-snug">
                                    {part.name}
                                </h3>
                                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mt-1">
                                    {part.partNumber && (
                                        <span className="flex items-center gap-1 font-mono">
                                            <Hash className="w-3.5 h-3.5 text-primary" />
                                            SKU: {part.partNumber}
                                        </span>
                                    )}
                                    {part.location?.name && (
                                        <span className="flex items-center gap-1">
                                            <MapPin className="w-3.5 h-3.5 text-primary" />
                                            {part.location.name}
                                        </span>
                                    )}
                                    {(part.area || part.binLocation) && (
                                        <span className="flex items-center gap-1 bg-muted px-2 py-0.5 rounded font-medium">
                                            <Layers className="w-3 h-3 text-slate-500" />
                                            Bin: {part.area || part.binLocation}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <span className={cn(
                                "text-[10px] font-black uppercase px-2.5 py-1 rounded-full border shrink-0",
                                (part.criticality === 'HIGH' || part.criticality === 'CRITICAL') 
                                    ? "bg-red-50 text-red-700 border-red-200" 
                                    : "bg-slate-100 text-slate-700 border-slate-200"
                            )}>
                                {part.criticality || 'MEDIUM'} Criticality
                            </span>
                        </div>
                    </div>

                    {/* Count Comparison Grid */}
                    <div className="grid grid-cols-2 gap-4">
                        {/* Expected Count */}
                        <div className="p-4 rounded-2xl border border-border bg-card flex flex-col items-center justify-center text-center">
                            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                                Expected System Count
                            </span>
                            <span className="text-3xl font-black text-foreground mt-1">
                                {expectedQty}
                            </span>
                            <span className="text-[11px] text-muted-foreground mt-0.5">
                                Current software record
                            </span>
                        </div>

                        {/* Physical Shelf Count Input */}
                        <div className="p-4 rounded-2xl border-2 border-primary/40 bg-primary/5 flex flex-col items-center justify-center text-center relative">
                            <span className="text-xs font-bold text-primary uppercase tracking-wider">
                                Actual Shelf Count
                            </span>
                            <div className="flex items-center gap-2 mt-1">
                                <button
                                    type="button"
                                    onClick={() => setPhysicalQty(prev => Math.max(0, prev - 1))}
                                    className="w-8 h-8 rounded-lg bg-card border border-border flex items-center justify-center hover:bg-muted font-bold text-muted-foreground transition-colors shadow-xs"
                                >
                                    <Minus className="w-3.5 h-3.5" />
                                </button>
                                <input
                                    type="number"
                                    min="0"
                                    value={physicalQty}
                                    onChange={(e) => setPhysicalQty(Math.max(0, parseInt(e.target.value) || 0))}
                                    className="w-20 text-center text-3xl font-black bg-card border border-primary/40 rounded-xl py-1 text-foreground focus:outline-none focus:ring-2 focus:ring-primary font-mono shadow-inner"
                                    autoFocus
                                />
                                <button
                                    type="button"
                                    onClick={() => setPhysicalQty(prev => prev + 1)}
                                    className="w-8 h-8 rounded-lg bg-card border border-border flex items-center justify-center hover:bg-muted font-bold text-muted-foreground transition-colors shadow-xs"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                </button>
                            </div>
                            <span className="text-[11px] text-primary/80 font-medium mt-0.5">
                                Physical count counted today
                            </span>
                        </div>
                    </div>

                    {/* Variance Feedback Banner */}
                    <div className={cn(
                        "p-4 rounded-2xl border flex items-center justify-between transition-all",
                        isZeroVariance && "bg-emerald-50/80 border-emerald-200 text-emerald-900",
                        isShortage && "bg-rose-50/80 border-rose-200 text-rose-900",
                        isSurplus && "bg-amber-50/80 border-amber-200 text-amber-900"
                    )}>
                        <div className="flex items-center gap-3">
                            {isZeroVariance ? (
                                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                            ) : (
                                <AlertTriangle className={cn("w-5 h-5 shrink-0", isShortage ? "text-rose-600" : "text-amber-600")} />
                            )}
                            <div>
                                <span className="font-bold text-sm block">
                                    {isZeroVariance ? 'Perfect Count Match' : isShortage ? 'Inventory Shortage' : 'Inventory Surplus'}
                                </span>
                                <span className="text-xs opacity-80">
                                    {isZeroVariance 
                                        ? 'Physical count exactly matches system records. No reconciliation adjustment required.'
                                        : isShortage
                                        ? `Physical shelf is short by ${Math.abs(variance)} unit(s). System count will decrement to ${physicalQty}.`
                                        : `Physical shelf has +${variance} extra unit(s). System count will increment to ${physicalQty}.`}
                                </span>
                            </div>
                        </div>

                        <div className="text-right pl-3 shrink-0">
                            <span className="text-[11px] uppercase font-bold text-muted-foreground block">Variance</span>
                            <span className={cn(
                                "text-lg font-black font-mono",
                                isZeroVariance && "text-emerald-700",
                                isShortage && "text-rose-700",
                                isSurplus && "text-amber-700"
                            )}>
                                {variance > 0 ? `+${variance}` : variance}
                            </span>
                        </div>
                    </div>

                    {/* Audit Notes */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-foreground">
                            Audit Notes / Reason for Count
                        </label>
                        <input
                            type="text"
                            value={auditNotes}
                            onChange={(e) => setAuditNotes(e.target.value)}
                            placeholder="e.g. Weekly Bin A-12 cycle count, technician verified"
                            className="w-full h-10 px-3 bg-card border border-border rounded-xl text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary shadow-xs"
                        />
                    </div>
                </div>

                {/* Footer Actions */}
                <div className="px-6 py-4 border-t border-border bg-muted/40 flex items-center justify-between gap-3 shrink-0">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                        className="px-4 py-2 border border-border hover:bg-muted text-foreground rounded-xl text-xs font-bold transition-colors"
                    >
                        Cancel
                    </button>

                    <button
                        type="button"
                        onClick={handleConfirmAudit}
                        disabled={isSubmitting}
                        className={cn(
                            "px-5 py-2.5 rounded-xl text-xs font-bold text-white shadow-md flex items-center gap-2 transition-all",
                            isSubmitting ? "opacity-50 cursor-not-allowed bg-primary" : "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-900/20"
                        )}
                    >
                        {isSubmitting ? 'Recording Audit...' : 'Confirm & Log Audit'}
                        <ArrowRight className="w-4 h-4" />
                    </button>
                </div>
            </motion.div>
        </div>
    );
};

