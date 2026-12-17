import React, { useState, useEffect } from 'react';
import { X, Sparkles, Check, Tag } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { SEGMENT_COLOR_PRESETS, type AssetSegment } from '../constants/assetSegments';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';

interface CreateCustomSegmentModalProps {
    isOpen: boolean;
    onClose: () => void;
    segmentToEdit?: AssetSegment | null;
    onSave: (seg: { id?: string; code: string; name: string; description?: string; badgeColor: string }) => Promise<void>;
}

export const CreateCustomSegmentModal: React.FC<CreateCustomSegmentModalProps> = ({
    isOpen,
    onClose,
    segmentToEdit,
    onSave
}) => {
    const [code, setCode] = useState('');
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [selectedColor, setSelectedColor] = useState(SEGMENT_COLOR_PRESETS[0].badgeColor);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (isOpen) {
            if (segmentToEdit) {
                setCode(segmentToEdit.code || '');
                setName(segmentToEdit.name || '');
                setDescription(segmentToEdit.description || '');
                setSelectedColor(segmentToEdit.badgeColor || SEGMENT_COLOR_PRESETS[0].badgeColor);
            } else {
                setCode('');
                setName('');
                setDescription('');
                setSelectedColor(SEGMENT_COLOR_PRESETS[0].badgeColor);
            }
        }
    }, [isOpen, segmentToEdit]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const cleanCode = code.trim().toUpperCase();
        const cleanName = name.trim();

        if (!cleanCode) {
            toast.error('Segment code is required (e.g. S7)');
            return;
        }
        if (!cleanName) {
            toast.error('Classification name is required');
            return;
        }

        setIsSubmitting(true);
        try {
            await onSave({
                id: segmentToEdit?.id,
                code: cleanCode,
                name: cleanName,
                description: description.trim(),
                badgeColor: selectedColor
            });
            onClose();
        } catch (err: any) {
            toast.error(err.message || 'Failed to save custom segment');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <motion.div 
                initial={{ opacity: 0 }} 
                animate={{ opacity: 1 }} 
                exit={{ opacity: 0 }} 
                className="fixed inset-0 bg-gray-900/40 backdrop-blur-xs" 
                onClick={onClose} 
            />

            <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 10 }} 
                animate={{ opacity: 1, scale: 1, y: 0 }} 
                exit={{ opacity: 0, scale: 0.95, y: 10 }} 
                className="relative w-full max-w-[540px] bg-card rounded-2xl shadow-2xl border border-border overflow-hidden z-10"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4.5 border-b border-border bg-muted/30">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                            <Tag className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-[16px] font-bold text-foreground">
                                {segmentToEdit ? 'Edit Custom Segment' : 'Add Custom Segment'}
                            </h2>
                            <p className="text-[12px] text-muted-foreground">
                                Define a specialized machine category for asset registration & PM planning.
                            </p>
                        </div>
                    </div>
                    <button 
                        type="button" 
                        onClick={onClose} 
                        className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded-lg"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-5">
                    {/* Segment Code & Classification Name */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                            <label className="block text-[12.5px] font-bold text-foreground mb-1.5">
                                Segment Code <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="text"
                                value={code}
                                onChange={e => setCode(e.target.value.toUpperCase())}
                                placeholder="e.g. S7"
                                className="w-full h-10 px-3 bg-card border border-border rounded-xl text-[14px] font-black uppercase text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary shadow-2xs"
                                maxLength={8}
                                autoFocus
                                required
                            />
                            <p className="text-[10.5px] text-muted-foreground mt-1">Short identifier</p>
                        </div>

                        <div className="md:col-span-2">
                            <label className="block text-[12.5px] font-bold text-foreground mb-1.5">
                                Classification Name <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="text"
                                value={name}
                                onChange={e => setName(e.target.value)}
                                placeholder="e.g. Heat Treatment & Furnaces"
                                className="w-full h-10 px-3.5 bg-card border border-border rounded-xl text-[14px] font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary shadow-2xs"
                                required
                            />
                            <p className="text-[10.5px] text-muted-foreground mt-1">Full descriptive classification title</p>
                        </div>
                    </div>

                    {/* Description */}
                    <div>
                        <label className="block text-[12.5px] font-bold text-foreground mb-1.5">
                            Equipment Examples / Description
                        </label>
                        <textarea
                            value={description}
                            onChange={e => setDescription(e.target.value)}
                            placeholder="e.g. Atmosphere furnaces, induction heaters, quenching units, salt bath tanks..."
                            className="w-full min-h-[75px] p-3 bg-card border border-border rounded-xl text-[13px] font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none shadow-2xs placeholder:text-muted-foreground/60"
                        />
                        <p className="text-[10.5px] text-muted-foreground mt-1">Shown in the segment dropdown description</p>
                    </div>

                    {/* Color Preset Selector */}
                    <div>
                        <label className="block text-[12.5px] font-bold text-foreground mb-2">
                            Badge Color Style
                        </label>
                        <div className="grid grid-cols-4 gap-2">
                            {SEGMENT_COLOR_PRESETS.map(preset => {
                                const isSelected = selectedColor === preset.badgeColor;
                                return (
                                    <button
                                        key={preset.id}
                                        type="button"
                                        onClick={() => setSelectedColor(preset.badgeColor)}
                                        className={cn(
                                            "flex items-center gap-2 p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer",
                                            isSelected 
                                                ? `${preset.badgeColor} ring-2 ring-primary/40 font-black shadow-xs` 
                                                : "border-border/80 hover:bg-muted text-foreground/80"
                                        )}
                                    >
                                        <span className={cn("w-2.5 h-2.5 rounded-full shrink-0", preset.dotColor)} />
                                        <span className="truncate">{preset.label}</span>
                                        {isSelected && <Check className="w-3.5 h-3.5 ml-auto text-current shrink-0" />}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Live Preview Card */}
                    <div className="p-3.5 bg-muted/40 rounded-xl border border-border/80 space-y-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                            Dropdown Preview
                        </span>
                        <div className="flex items-start gap-2.5 bg-card p-2.5 rounded-lg border border-border shadow-2xs">
                            <span className={cn("px-2 py-0.5 rounded text-[11px] font-black uppercase tracking-wider border shrink-0 mt-0.5", selectedColor)}>
                                {code.trim() ? code.trim().toUpperCase() : 'CODE'}
                            </span>
                            <div className="flex flex-col min-w-0">
                                <span className="text-[13px] font-bold text-foreground truncate">
                                    {code.trim() && name.trim() ? `${code.trim().toUpperCase()}: ${name.trim()}` : (name.trim() || 'Classification Name')}
                                </span>
                                <span className="text-[11px] text-muted-foreground truncate">
                                    {description.trim() || 'Equipment examples & machine category notes'}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Modal Footer Actions */}
                    <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 border border-border hover:bg-muted text-foreground rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting || !code.trim() || !name.trim()}
                            className="px-6 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 shadow-sm cursor-pointer"
                        >
                            {isSubmitting ? 'Saving...' : (segmentToEdit ? 'Update Segment' : 'Create Segment')}
                        </button>
                    </div>
                </form>
            </motion.div>
        </div>
    );
};

