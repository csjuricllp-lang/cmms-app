import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertTriangle, ShieldAlert, FileSignature } from 'lucide-react';
import { cn } from '../lib/utils';

interface UnlockWorkOrderModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (reason: string) => void;
    workOrderNo?: number | string;
    isPending?: boolean;
}

const PRESET_REASONS = [
    'Clerical / Documentation Correction',
    'Additional Parts / Materials Used',
    'Additional Labor / Time Log Required',
    'Incomplete Tasks / Re-inspection Needed',
    'Customer / Requester Requested Revisions',
    'Other Justification'
];

export const UnlockWorkOrderModal: React.FC<UnlockWorkOrderModalProps> = ({
    isOpen,
    onClose,
    onSubmit,
    workOrderNo,
    isPending = false
}) => {
    const [selectedCategory, setSelectedCategory] = useState(PRESET_REASONS[0]);
    const [explanation, setExplanation] = useState('');

    useEffect(() => {
        if (isOpen) {
            setSelectedCategory(PRESET_REASONS[0]);
            setExplanation('');
        }
    }, [isOpen]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && isOpen && !isPending) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, isPending, onClose]);

    if (!isOpen) return null;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedExplanation = explanation.trim();
        if (!trimmedExplanation) return;

        const combinedReason = selectedCategory === 'Other Justification' 
            ? trimmedExplanation 
            : `[${selectedCategory}] ${trimmedExplanation}`;

        onSubmit(combinedReason);
    };

    const isValid = explanation.trim().length >= 5;

    return (
        <AnimatePresence>
            <div className="fixed inset-0 z-[600] flex items-center justify-center p-4">
                {/* Backdrop */}
                <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => !isPending && onClose()}
                    className="absolute inset-0 bg-background/60 backdrop-blur-sm"
                />

                {/* Modal Container */}
                <motion.div 
                    initial={{ opacity: 0, scale: 0.95, y: 16 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 16 }}
                    transition={{ type: 'spring', duration: 0.3 }}
                    className="relative w-full max-w-[520px] bg-card rounded-[28px] shadow-[0_32px_128px_rgba(0,0,0,0.28)] overflow-hidden border border-border"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between px-8 py-6 border-b border-border/50 bg-gradient-to-b from-amber-500/10 to-transparent">
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shadow-sm">
                                <AlertTriangle className="w-5 h-5 stroke-[2.5]" />
                            </div>
                            <div>
                                <h2 className="text-[17px] font-black uppercase tracking-tight text-foreground">
                                    Unlock Work Order {workOrderNo ? `#${workOrderNo}` : ''}
                                </h2>
                                <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                                    Reopen Closed & Signed Record
                                </p>
                            </div>
                        </div>
                        <button 
                            type="button"
                            onClick={onClose} 
                            disabled={isPending}
                            className="p-2 hover:bg-muted rounded-full transition-colors disabled:opacity-50 cursor-pointer"
                        >
                            <X className="w-5 h-5 text-muted-foreground" />
                        </button>
                    </div>

                    {/* Form */}
                    <form onSubmit={handleSubmit} className="p-8 space-y-5">
                        {/* Compliance Warning Box */}
                        <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200">
                            <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                            <div className="text-[12px] leading-relaxed font-bold">
                                <span className="font-black uppercase tracking-wider text-[11px] block mb-0.5 text-amber-600 dark:text-amber-400">
                                    Compliance & Audit Trail Notice
                                </span>
                                This record is signed and sealed. Unlocking will clear the current digital signature and log an immutable <strong className="font-black">REOPEN</strong> audit event with your user ID and justification.
                            </div>
                        </div>

                        {/* Category Dropdown */}
                        <div className="space-y-2">
                            <label className="text-[11px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                                Reason Category
                            </label>
                            <select
                                value={selectedCategory}
                                onChange={(e) => setSelectedCategory(e.target.value)}
                                disabled={isPending}
                                className="w-full bg-background border border-border rounded-xl px-4 py-3 text-[13px] font-bold text-foreground outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 transition-all cursor-pointer"
                            >
                                {PRESET_REASONS.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {cat}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Detailed Explanation Textarea */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between ml-1">
                                <label className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">
                                    Explanation / Justification <span className="text-rose-500">*</span>
                                </label>
                                <span className={cn(
                                    "text-[10px] font-bold uppercase tracking-wider",
                                    isValid ? "text-emerald-500" : "text-muted-foreground"
                                )}>
                                    Min 5 characters
                                </span>
                            </div>
                            <textarea
                                autoFocus
                                value={explanation}
                                onChange={(e) => setExplanation(e.target.value)}
                                disabled={isPending}
                                placeholder="Describe why this completed work order must be unlocked and edited..."
                                rows={3}
                                className="w-full bg-background border border-border rounded-2xl px-4 py-3 text-[13px] font-bold text-foreground placeholder:text-muted-foreground outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 transition-all resize-none"
                            />
                        </div>

                        {/* Footer Buttons */}
                        <div className="flex items-center justify-end gap-3 pt-3 border-t border-border/50">
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={isPending}
                                className="px-5 py-2.5 rounded-xl text-[12px] font-black uppercase tracking-widest text-muted-foreground hover:bg-muted transition-all border border-border bg-card cursor-pointer disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={!isValid || isPending}
                                className="flex items-center gap-2 px-6 py-2.5 bg-amber-500 hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-[12px] font-black uppercase tracking-widest shadow-lg shadow-amber-500/25 transition-all active:scale-95 cursor-pointer"
                            >
                                <FileSignature className="w-4 h-4 stroke-[2.5]" />
                                {isPending ? 'Unlocking...' : 'Unlock & Reopen'}
                            </button>
                        </div>
                    </form>
                </motion.div>
            </div>
        </AnimatePresence>
    );
};

