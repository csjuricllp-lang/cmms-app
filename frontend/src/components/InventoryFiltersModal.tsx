import React, { useState, useEffect } from 'react';
import { X, Plus, ChevronDown, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { useCategories } from '../hooks/useData';

interface InventoryFiltersModalProps {
    isOpen: boolean;
    onClose: () => void;
    activeFilters?: Record<string, string>;
    onApply?: (filters: Record<string, string>) => void;
}

export const InventoryFiltersModal: React.FC<InventoryFiltersModalProps> = ({
    isOpen,
    onClose,
    activeFilters = {},
    onApply
}) => {
    const [isAddFilterOpen, setIsAddFilterOpen] = useState(false);
    const [filters, setFilters] = useState<Record<string, string>>({});
    const { data: categories } = useCategories('PART');

    useEffect(() => {
        if (isOpen) {
            setFilters({ ...activeFilters });
        }
    }, [isOpen, activeFilters]);

    const filterOptions = [
        { id: 'categoryId', label: 'Category' },
        { id: 'criticality', label: 'Criticality' },
        { id: 'area', label: 'Area' },
        { id: 'partNumber', label: 'Part Number' },
        { id: 'description', label: 'Description' }
    ];

    const addFilter = (fieldId: string) => {
        setFilters(prev => ({
            ...prev,
            [fieldId]: prev[fieldId] || ''
        }));
        setIsAddFilterOpen(false);
    };

    const removeFilter = (fieldId: string) => {
        setFilters(prev => {
            const next = { ...prev };
            delete next[fieldId];
            return next;
        });
    };

    const updateFilterValue = (fieldId: string, val: string) => {
        setFilters(prev => ({
            ...prev,
            [fieldId]: val
        }));
    };

    const handleApply = () => {
        if (onApply) {
            onApply(filters);
        }
        onClose();
    };

    if (!isOpen) return null;

    const activeFilterEntries = Object.entries(filters);

    return (
        <AnimatePresence>
            <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 10 }}
                    className="bg-card w-full max-w-[520px] rounded-[1.25rem] shadow-2xl flex flex-col relative border border-slate-200"
                >
                    {/* Header */}
                    <div className="px-6 py-5 flex items-center justify-between border-b border-slate-100">
                        <div className="flex items-center gap-2">
                            <h2 className="text-[18px] font-black text-foreground tracking-tight">Advanced Filters</h2>
                            {activeFilterEntries.length > 0 && (
                                <span className="text-[12px] font-bold bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                                    {activeFilterEntries.length} active
                                </span>
                            )}
                        </div>
                        <button 
                            onClick={onClose}
                            className="p-1 text-slate-400 hover:text-slate-600 transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Content */}
                    <div className="flex-1 px-6 py-6 max-h-[360px] overflow-y-auto custom-scrollbar">
                        {activeFilterEntries.length === 0 ? (
                            <div className="py-12 flex flex-col items-center justify-center text-center">
                                <h3 className="text-[15px] font-bold text-foreground mb-1">No custom filters added yet</h3>
                                <p className="text-[13px] text-slate-400 font-medium leading-relaxed max-w-[280px]">
                                    Click "Add Filter" below to filter inventory by Category, Criticality, Area, or Part Number.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {activeFilterEntries.map(([fieldId, val]) => {
                                    const opt = filterOptions.find(o => o.id === fieldId);
                                    const label = opt ? opt.label : fieldId;

                                    return (
                                        <div key={fieldId} className="flex items-center gap-3 bg-muted/40 p-3 rounded-xl border border-slate-100">
                                            <span className="text-[13px] font-bold text-slate-700 w-28 shrink-0">{label}</span>

                                            <div className="flex-1">
                                                {fieldId === 'categoryId' ? (
                                                    <select
                                                        value={val}
                                                        onChange={(e) => updateFilterValue(fieldId, e.target.value)}
                                                        className="w-full h-9 px-3 text-[13px] font-medium bg-card border border-border rounded-lg focus:outline-none focus:border-primary"
                                                    >
                                                        <option value="">All Categories</option>
                                                        {(categories || []).map((cat: any) => (
                                                            <option key={cat.id} value={cat.id}>{cat.name}</option>
                                                        ))}
                                                    </select>
                                                ) : fieldId === 'criticality' ? (
                                                    <select
                                                        value={val}
                                                        onChange={(e) => updateFilterValue(fieldId, e.target.value)}
                                                        className="w-full h-9 px-3 text-[13px] font-medium bg-card border border-border rounded-lg focus:outline-none focus:border-primary"
                                                    >
                                                        <option value="">Any Criticality</option>
                                                        <option value="LOW">Low</option>
                                                        <option value="MEDIUM">Medium</option>
                                                        <option value="HIGH">High</option>
                                                    </select>
                                                ) : (
                                                    <input
                                                        type="text"
                                                        value={val}
                                                        onChange={(e) => updateFilterValue(fieldId, e.target.value)}
                                                        placeholder={`Filter by ${label.toLowerCase()}...`}
                                                        className="w-full h-9 px-3 text-[13px] font-medium bg-card border border-border rounded-lg focus:outline-none focus:border-primary"
                                                    />
                                                )}
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => removeFilter(fieldId)}
                                                className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"
                                                title="Remove filter"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="px-6 py-4 bg-transparent border-t border-slate-100 flex items-center justify-between rounded-b-[1.25rem] relative overflow-visible">
                        <div className="relative">
                            <button 
                                type="button"
                                onClick={() => setIsAddFilterOpen(!isAddFilterOpen)}
                                className="flex items-center gap-2 text-primary hover:text-primary/90 font-bold transition-all px-3 py-2 rounded-xl hover:bg-blue-50/50"
                            >
                                <Plus className="w-4 h-4" />
                                <span className="text-[13px]">Add Filter</span>
                                <ChevronDown className={cn("w-4 h-4 opacity-50 transition-transform", isAddFilterOpen && "rotate-180")} />
                            </button>
                            
                            <AnimatePresence>
                                {isAddFilterOpen && (
                                    <>
                                        <div className="fixed inset-0 z-[110]" onClick={() => setIsAddFilterOpen(false)} />
                                        <motion.div
                                            initial={{ opacity: 0, y: -10, scale: 0.95 }}
                                            animate={{ opacity: 1, y: -8, scale: 1 }}
                                            exit={{ opacity: 0, y: -10, scale: 0.95 }}
                                            className="absolute bottom-full left-0 mb-2 w-[220px] bg-card rounded-xl shadow-2xl border border-slate-200 z-[120] py-2 overflow-hidden ring-1 ring-black/5"
                                        >
                                            <div className="px-3 py-1.5 text-[11px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-50 mb-1">Select Field</div>
                                            {filterOptions.filter(opt => !filters[opt.id]).map((option) => (
                                                <button
                                                    key={option.id}
                                                    type="button"
                                                    className="w-full text-left px-3.5 py-2 text-[13px] font-medium text-slate-700 hover:bg-muted/70 hover:text-primary transition-all flex items-center justify-between group"
                                                    onClick={() => addFilter(option.id)}
                                                >
                                                    {option.label}
                                                    <Plus className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-primary" />
                                                </button>
                                            ))}
                                        </motion.div>
                                    </>
                                )}
                            </AnimatePresence>
                        </div>

                        <div className="flex items-center gap-2">
                            {activeFilterEntries.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setFilters({})}
                                    className="px-3 py-2 text-[13px] font-bold text-slate-400 hover:text-slate-600 transition-colors mr-2"
                                >
                                    Clear All
                                </button>
                            )}
                            <button 
                                type="button"
                                onClick={onClose}
                                className="h-9 px-4 text-[13px] font-bold text-slate-600 bg-card border border-border rounded-lg hover:bg-muted/50 active:scale-95 transition-all shadow-sm"
                            >
                                Cancel
                            </button>
                            <button 
                                type="button"
                                onClick={handleApply}
                                className="h-9 px-5 text-[13px] font-bold text-white bg-primary rounded-lg hover:bg-primary/90 active:scale-95 transition-all shadow-sm"
                            >
                                Apply
                            </button>
                        </div>
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>
    );
};
