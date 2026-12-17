import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X, Plus, Minus, ArrowRight, Package, Hash, MapPin } from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';

interface QuickStockAdjustModalProps {
    isOpen: boolean;
    onClose: () => void;
    part: any;
    onSuccess?: () => void;
}

export const QuickStockAdjustModal: React.FC<QuickStockAdjustModalProps> = ({
    isOpen,
    onClose,
    part,
    onSuccess,
}) => {
    const [direction, setDirection] = useState<'add' | 'remove'>('add');
    const [quantity, setQuantity] = useState<number>(1);
    const [reason, setReason] = useState<string>('Restock delivery received');
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

    if (!isOpen || !part) return null;

    const currentQty = Number(part.quantity) || 0;
    const finalQty = direction === 'add' ? currentQty + quantity : Math.max(0, currentQty - quantity);

    const handleApply = async () => {
        if (quantity <= 0) {
            toast.error('Adjustment quantity must be greater than zero');
            return;
        }

        if (direction === 'remove' && quantity > currentQty) {
            toast.error(`Cannot remove ${quantity} units. Only ${currentQty} units currently in stock.`);
            return;
        }

        setIsSubmitting(true);
        try {
            const delta = direction === 'add' ? quantity : -quantity;
            const type = direction === 'add' ? 'RESTOCK' : 'CONSUME';
            const noteText = reason || (direction === 'add' ? 'Manual stock addition' : 'Manual stock deduction');

            await api.post(`/parts/${part.id}/adjust`, {
                quantity: delta,
                delta,
                type,
                notes: noteText,
                reason: noteText,
            });

            toast.success(`Stock adjusted successfully! New on-hand: ${finalQty} units.`);
            if (onSuccess) onSuccess();
            onClose();
        } catch (err: any) {
            console.error('Failed to adjust stock:', err);
            toast.error(err?.response?.data?.message || 'Failed to adjust stock quantity');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[10005] flex items-center justify-center p-4">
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
                className="relative w-full max-w-[480px] bg-card border border-border rounded-3xl shadow-2xl overflow-hidden z-10 flex flex-col font-outfit"
            >
                {/* Header */}
                <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-muted/40 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                            <Package className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-foreground">
                                Quick Stock Adjustment
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                Receive new stock or record manual consumption.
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

                {/* Body */}
                <div className="p-6 space-y-4 text-sm">
                    {/* Part Brief */}
                    <div className="p-3.5 rounded-2xl bg-muted/30 border border-border flex items-center justify-between">
                        <div className="min-w-0 pr-3">
                            <h3 className="font-bold text-foreground text-sm truncate">{part.name}</h3>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                                {part.partNumber && <span className="font-mono">#{part.partNumber}</span>}
                                {part.location?.name && <span>• {part.location.name}</span>}
                            </div>
                        </div>
                        <div className="text-right shrink-0">
                            <span className="text-[10px] uppercase font-bold text-muted-foreground block">On Hand</span>
                            <span className="text-lg font-black text-foreground font-mono">{currentQty}</span>
                        </div>
                    </div>

                    {/* Direction Switch */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-foreground uppercase tracking-wider">
                            Adjustment Type
                        </label>
                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={() => {
                                    setDirection('add');
                                    setReason('Restock delivery received');
                                }}
                                className={cn(
                                    "p-3 rounded-2xl border text-center font-bold text-xs flex items-center justify-center gap-2 transition-all",
                                    direction === 'add'
                                        ? "bg-emerald-500/10 border-emerald-500 text-emerald-700 shadow-xs"
                                        : "border-border bg-card text-muted-foreground hover:bg-muted/40"
                                )}
                            >
                                <Plus className="w-4 h-4 text-emerald-600" />
                                Add Stock (+ Receive)
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setDirection('remove');
                                    setReason('Manual maintenance consumption');
                                }}
                                className={cn(
                                    "p-3 rounded-2xl border text-center font-bold text-xs flex items-center justify-center gap-2 transition-all",
                                    direction === 'remove'
                                        ? "bg-rose-500/10 border-rose-500 text-rose-700 shadow-xs"
                                        : "border-border bg-card text-muted-foreground hover:bg-muted/40"
                                )}
                            >
                                <Minus className="w-4 h-4 text-rose-600" />
                                Remove Stock (- Consume)
                            </button>
                        </div>
                    </div>

                    {/* Quantity Selector */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-foreground uppercase tracking-wider">
                                Quantity to {direction === 'add' ? 'Add' : 'Remove'}
                            </label>
                            <span className="text-xs text-muted-foreground">
                                Resulting Stock: <strong className="text-foreground">{finalQty} units</strong>
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setQuantity(prev => Math.max(1, prev - 1))}
                                className="w-10 h-10 rounded-xl bg-card border border-border flex items-center justify-center hover:bg-muted font-bold text-muted-foreground transition-colors"
                            >
                                <Minus className="w-4 h-4" />
                            </button>
                            <input
                                type="number"
                                min="1"
                                value={quantity}
                                onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                                className="flex-1 h-10 text-center text-lg font-black bg-card border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-primary font-mono shadow-inner"
                            />
                            <button
                                type="button"
                                onClick={() => setQuantity(prev => prev + 1)}
                                className="w-10 h-10 rounded-xl bg-card border border-border flex items-center justify-center hover:bg-muted font-bold text-muted-foreground transition-colors"
                            >
                                <Plus className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* Reason */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-foreground">
                            Reason / Memo
                        </label>
                        <input
                            type="text"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="e.g. Delivered by vendor, shop floor usage..."
                            className="w-full h-10 px-3 bg-card border border-border rounded-xl text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                    </div>
                </div>

                {/* Footer */}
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
                        onClick={handleApply}
                        disabled={isSubmitting}
                        className={cn(
                            "px-5 py-2.5 rounded-xl text-xs font-bold text-white shadow-md flex items-center gap-2 transition-all",
                            direction === 'add' 
                                ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-900/20" 
                                : "bg-rose-600 hover:bg-rose-700 shadow-rose-900/20"
                        )}
                    >
                        {isSubmitting ? 'Updating...' : direction === 'add' ? 'Confirm Restock' : 'Confirm Deduction'}
                        <ArrowRight className="w-4 h-4" />
                    </button>
                </div>
            </motion.div>
        </div>
    );
};

