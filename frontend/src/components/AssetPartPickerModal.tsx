import React, { useState, useMemo } from 'react';
import { X, Search, Package, Check, Plus, Minus } from 'lucide-react';
import { useParts } from '../hooks/useData';
import { cn } from '../lib/utils';

export interface SelectedPartItem {
    partId: string;
    name: string;
    partNumber?: string;
    category?: string;
    inStock?: number;
    quantityNeeded: number;
}

interface AssetPartPickerModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (parts: SelectedPartItem[]) => void;
    alreadySelectedPartIds?: string[];
}

export const AssetPartPickerModal: React.FC<AssetPartPickerModalProps> = ({
    isOpen,
    onClose,
    onConfirm,
    alreadySelectedPartIds = []
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState<string>('all');
    // Map of partId -> quantityNeeded
    const [selectedMap, setSelectedMap] = useState<Record<string, number>>({});

    const { data: partsRes, isLoading } = useParts();
    const allParts = useMemo(() => {
        return Array.isArray(partsRes) ? partsRes : (partsRes as any)?.items || [];
    }, [partsRes]);

    const categories = useMemo(() => {
        const catSet = new Set<string>();
        allParts.forEach((p: any) => {
            if (p.category) catSet.add(p.category);
        });
        return Array.from(catSet);
    }, [allParts]);

    const filteredParts = useMemo(() => {
        return allParts.filter((part: any) => {
            const q = searchTerm.toLowerCase().trim();
            const matchesSearch = !q || 
                part.name.toLowerCase().includes(q) ||
                (part.partNumber && part.partNumber.toLowerCase().includes(q)) ||
                (part.category && part.category.toLowerCase().includes(q));
            const matchesCategory = selectedCategory === 'all' || part.category === selectedCategory;
            return matchesSearch && matchesCategory;
        });
    }, [allParts, searchTerm, selectedCategory]);

    const toggleSelect = (partId: string) => {
        setSelectedMap(prev => {
            const next = { ...prev };
            if (next[partId] !== undefined) {
                delete next[partId];
            } else {
                next[partId] = 1;
            }
            return next;
        });
    };

    const updateQuantity = (partId: string, delta: number) => {
        setSelectedMap(prev => {
            const current = prev[partId] || 1;
            const updated = Math.max(1, current + delta);
            return { ...prev, [partId]: updated };
        });
    };

    const handleConfirm = () => {
        const results: SelectedPartItem[] = Object.entries(selectedMap).map(([partId, qty]) => {
            const p = allParts.find((item: any) => item.id === partId);
            return {
                partId,
                name: p?.name || 'Unknown Part',
                partNumber: p?.partNumber || '',
                category: p?.category || 'General',
                inStock: p?.quantity ?? 0,
                quantityNeeded: qty
            };
        });
        onConfirm(results);
        setSelectedMap({});
        onClose();
    };

    if (!isOpen) return null;

    const selectedCount = Object.keys(selectedMap).length;

    return (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="bg-card w-full max-w-2xl rounded-2xl border border-border shadow-2xl flex flex-col max-h-[85vh] overflow-hidden">
                {/* Header */}
                <div className="px-6 py-4 border-b border-border flex items-center justify-between">
                    <div>
                        <h3 className="text-[17px] font-bold text-slate-800 tracking-tight">Add Parts (Bill of Materials)</h3>
                        <p className="text-[12px] text-slate-500 font-normal">Link spare parts and inventory consumed or required for this asset.</p>
                    </div>
                    <button 
                        onClick={onClose}
                        className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Search & Filter */}
                <div className="p-4 border-b border-border bg-slate-50/50 space-y-3">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Search parts by name, SKU/part #, or category..."
                            className="w-full pl-9 pr-4 py-2 bg-card border border-border rounded-xl text-[13px] font-medium outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary shadow-2xs"
                        />
                    </div>
                    {categories.length > 0 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[12px]">
                            <button
                                type="button"
                                onClick={() => setSelectedCategory('all')}
                                className={cn(
                                    "px-3 py-1 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap",
                                    selectedCategory === 'all' 
                                        ? "bg-primary text-white" 
                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                )}
                            >
                                All Parts ({allParts.length})
                            </button>
                            {categories.map(cat => (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => setSelectedCategory(cat)}
                                    className={cn(
                                        "px-3 py-1 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap",
                                        selectedCategory === cat 
                                            ? "bg-primary text-white" 
                                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                    )}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Parts List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                    {isLoading ? (
                        <div className="py-12 text-center text-slate-400 text-sm font-medium">Loading inventory parts...</div>
                    ) : filteredParts.length === 0 ? (
                        <div className="py-12 text-center space-y-2">
                            <Package className="w-10 h-10 text-slate-300 mx-auto" />
                            <p className="text-[14px] font-bold text-slate-700">No parts found</p>
                            <p className="text-[12px] text-slate-400 max-w-sm mx-auto">Create parts in the Inventory section first to associate them with assets.</p>
                        </div>
                    ) : (
                        filteredParts.map((part: any) => {
                            const isAlready = alreadySelectedPartIds.includes(part.id);
                            const isSelected = selectedMap[part.id] !== undefined || isAlready;
                            const qty = selectedMap[part.id] || 1;
                            const inStock = part.quantity ?? 0;

                            return (
                                <div 
                                    key={part.id}
                                    className={cn(
                                        "flex items-center justify-between p-3.5 rounded-xl border transition-all",
                                        isAlready
                                            ? "bg-slate-50 border-slate-200 opacity-60"
                                            : isSelected
                                                ? "bg-primary/5 border-primary ring-1 ring-primary/30"
                                                : "bg-card border-border hover:border-slate-300 hover:bg-slate-50/70 shadow-2xs"
                                    )}
                                >
                                    <div 
                                        onClick={() => !isAlready && toggleSelect(part.id)}
                                        className={cn("flex items-center gap-3 min-w-0 flex-1 pr-3", !isAlready && "cursor-pointer")}
                                    >
                                        <div className={cn(
                                            "w-9 h-9 rounded-lg flex items-center justify-center shrink-0",
                                            isSelected ? "bg-primary/10 text-primary" : "bg-slate-100 text-slate-500"
                                        )}>
                                            <Package className="w-5 h-5" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[13px] font-semibold text-slate-800 truncate">{part.name}</p>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                <span className="text-[11px] font-medium text-slate-400">
                                                    Part #{part.partNumber || '-'}
                                                </span>
                                                <span className={cn(
                                                    "text-[10px] font-bold px-1.5 py-0.2 rounded",
                                                    inStock > 0 ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200"
                                                )}>
                                                    {inStock > 0 ? `${inStock} in stock` : 'Out of stock'}
                                                </span>
                                                {part.category && (
                                                    <span className="text-[10px] font-medium px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded">
                                                        {part.category}
                                                    </span>
                                                )}
                                                {isAlready && (
                                                    <span className="text-[11px] font-semibold text-emerald-600 ml-auto">Already Linked</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Action & Quantity Counter */}
                                    <div className="flex items-center gap-3 shrink-0">
                                        {!isAlready && isSelected && (
                                            <div className="flex items-center bg-card border border-border rounded-lg shadow-2xs">
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); updateQuantity(part.id, -1); }}
                                                    className="w-7 h-7 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-l-lg transition-colors cursor-pointer"
                                                >
                                                    <Minus className="w-3 h-3" />
                                                </button>
                                                <span className="w-8 text-center text-[12px] font-bold text-slate-800">
                                                    {qty}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); updateQuantity(part.id, 1); }}
                                                    className="w-7 h-7 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-r-lg transition-colors cursor-pointer"
                                                >
                                                    <Plus className="w-3 h-3" />
                                                </button>
                                            </div>
                                        )}

                                        <div 
                                            onClick={() => !isAlready && toggleSelect(part.id)}
                                            className={cn("cursor-pointer", isAlready && "pointer-events-none")}
                                        >
                                            <div className={cn(
                                                "w-5 h-5 rounded-md border flex items-center justify-center transition-all",
                                                isSelected 
                                                    ? "bg-primary border-primary text-white" 
                                                    : "border-slate-300 bg-white"
                                            )}>
                                                {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-3.5 border-t border-border bg-slate-50 flex items-center justify-between">
                    <span className="text-[12px] font-medium text-slate-500">
                        {selectedCount} part{selectedCount !== 1 ? 's' : ''} selected
                    </span>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 text-[12px] font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleConfirm}
                            disabled={selectedCount === 0}
                            className="px-5 py-2 bg-primary text-white text-[12px] font-bold rounded-xl shadow-xs hover:bg-primary/90 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5"
                        >
                            <Plus className="w-4 h-4" />
                            Add Selected Parts
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
