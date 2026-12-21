import { isModuleEnabled } from '../lib/modules';
import React, { useState, useMemo } from 'react';
import {
    Package, AlertTriangle, CheckCircle2, TrendingDown, Layers,
    MapPin, Cpu, Search, Plus, Filter, ArrowRight, ShoppingCart,
    Wrench, ArrowUpDown, RefreshCw, X, ShieldAlert, Sparkles,
    SlidersHorizontal, Check, Edit2, Link2, Unlink, Box, Archive,
    AlertCircle, DollarSign, BarChart3, ChevronRight, Eye, Trash2
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useLocations, useAssets, useCategories } from '../hooks/useData';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';

interface InventoryConfigViewProps {
    parts: any[];
    onSelectPart: (part: any) => void;
    onCreatePO: (part: any) => void;
    onOpenPlanningHub: () => void;
    onOpenCreatePart?: () => void;
}

type ConfigStudioMode = 'stock-health' | 'storerooms' | 'machine-bom';

export const InventoryConfigView: React.FC<InventoryConfigViewProps> = ({
    parts = [],
    onSelectPart,
    onCreatePO,
    onOpenPlanningHub,
    onOpenCreatePart,
}) => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [studioMode, setStudioMode] = useState<ConfigStudioMode>('stock-health');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

    // Quick Stock Adjustment Modal State
    const [adjustingPart, setAdjustingPart] = useState<any | null>(null);
    const [adjustQty, setAdjustQty] = useState<number>(1);
    const [adjustType, setAdjustType] = useState<'RESTOCK' | 'USED' | 'AUDIT'>('RESTOCK');
    const [adjustNotes, setAdjustNotes] = useState<string>('');

    // Storeroom & Bin Allocation State
    const { data: locationsData } = useLocations();
    const locations = Array.isArray(locationsData) ? locationsData : (locationsData as any)?.items || [];
    const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null);
    const [editingBinPart, setEditingBinPart] = useState<any | null>(null);
    const [newBinValue, setNewBinValue] = useState<string>('');

    // Assign Parts to Storeroom & Custom Bins State
    const [isAssignPartsModalOpen, setIsAssignPartsModalOpen] = useState(false);
    const [assignPartSearch, setAssignPartSearch] = useState('');
    const [selectedPartIdsToAssign, setSelectedPartIdsToAssign] = useState<string[]>([]);
    const [assignTargetBin, setAssignTargetBin] = useState('Shelf A-1');
    const [isCreateBinModalOpen, setIsCreateBinModalOpen] = useState(false);
    const [newCustomBinName, setNewCustomBinName] = useState('');
    const [customBins, setCustomBins] = useState<Record<string, string[]>>({}); // locationId -> binNames

    // Machine BOM State
    const { data: assetsData } = useAssets();
    const assets = Array.isArray(assetsData) ? assetsData : (assetsData as any)?.items || [];
    const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
    const [isLinkPartModalOpen, setIsLinkPartModalOpen] = useState(false);
    const [partSearchForBOM, setPartSearchForBOM] = useState('');
    const [linkQuantity, setLinkQuantity] = useState<Record<string, number>>({});

    // Default select first location and asset once data loads
    React.useEffect(() => {
        if (!selectedLocationId && locations.length > 0) {
            setSelectedLocationId(locations[0].id);
        }
    }, [locations, selectedLocationId]);

    React.useEffect(() => {
        if (!selectedAssetId && assets.length > 0) {
            setSelectedAssetId(assets[0].id);
        }
    }, [assets, selectedAssetId]);

    const { data: dbCategories = [] } = useCategories('PART');

    // Categories list for filtering
    const categories = useMemo(() => {
        const set = new Set<string>();
        dbCategories.forEach((c: any) => {
            if (c.name) set.add(c.name);
        });
        parts.forEach(p => {
            const cat = p.categoryRef?.name || p.category;
            if (cat) set.add(cat);
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [parts, dbCategories]);

    // Filtered parts based on search and category
    const filteredParts = useMemo(() => {
        return parts.filter(p => {
            const matchesSearch = !searchQuery ||
                p.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                p.partNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                p.barcode?.toLowerCase().includes(searchQuery.toLowerCase());
            const cat = p.categoryRef?.name || p.category;
            const matchesCat = selectedCategory === 'ALL' || cat === selectedCategory || p.categoryId === selectedCategory;
            return matchesSearch && matchesCat;
        });
    }, [parts, searchQuery, selectedCategory]);

    // Aggregate Metrics
    const metrics = useMemo(() => {
        let totalValue = 0;
        let outOfStockCount = 0;
        let lowStockCount = 0;
        let replenishmentCost = 0;

        parts.forEach(p => {
            const qty = Number(p.quantity) || 0;
            const min = Number(p.minQuantity) || 0;
            const max = Number(p.maxQuantity) || (min * 2 || 10);
            const cost = Number(p.cost) || 0;

            totalValue += qty * cost;

            if (qty <= 0) {
                outOfStockCount++;
                replenishmentCost += Math.max(0, max - qty) * cost;
            } else if (min > 0 && qty <= min) {
                lowStockCount++;
                replenishmentCost += Math.max(0, max - qty) * cost;
            }
        });

        return {
            totalItems: parts.length,
            totalValue,
            outOfStockCount,
            lowStockCount,
            replenishmentCost,
        };
    }, [parts]);

    // Stock Health Columns Grouping
    const stockColumns = useMemo(() => {
        const outOfStock: any[] = [];
        const lowStock: any[] = [];
        const optimalStock: any[] = [];
        const overStock: any[] = [];

        filteredParts.forEach(p => {
            const qty = Number(p.quantity) || 0;
            const min = Number(p.minQuantity) || 0;
            const lineMax = p.inventoryLines?.reduce((sum: number, l: any) => sum + (Number(l.maxQty) || 0), 0);
            const max = p.maxQuantity ? Number(p.maxQuantity) : (lineMax && lineMax > 0 ? lineMax : null);

            if (qty <= 0) {
                outOfStock.push(p);
            } else if (min > 0 && qty <= min) {
                lowStock.push(p);
            } else if (max !== null && qty > max) {
                overStock.push(p);
            } else {
                optimalStock.push(p);
            }
        });

        return { outOfStock, lowStock, optimalStock, overStock };
    }, [filteredParts]);

    // Adjust Stock Mutation
    const adjustStockMutation = useMutation({
        mutationFn: async ({ partId, quantity, type, notes }: { partId: string; quantity: number; type: string; notes?: string }) => {
            return api.post(`/parts/${partId}/adjust`, { quantity, type, notes });
        },
        onSuccess: () => {
            toast.success('Inventory balance updated');
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            setAdjustingPart(null);
            setAdjustNotes('');
        },
        onError: (err: any) => {
            toast.error(err?.response?.data?.message || 'Failed to adjust stock');
        }
    });

    const handleConfirmAdjust = () => {
        if (!adjustingPart) return;
        const sign = adjustType === 'RESTOCK' ? 1 : -1;
        const finalQty = sign * Math.abs(adjustQty);
        adjustStockMutation.mutate({
            partId: adjustingPart.id,
            quantity: finalQty,
            type: adjustType === 'RESTOCK' ? 'RESTOCK' : adjustType === 'USED' ? 'USED' : 'AUDIT_CORRECTION',
            notes: adjustNotes || 'Adjusted from Stock Health Board'
        });
    };

    // Assign parts to storeroom mutation
    const assignPartsMutation = useMutation({
        mutationFn: async ({ partIds, locationId, binLocation }: { partIds: string[]; locationId: string; binLocation: string }) => {
            return Promise.all(
                partIds.map(id => api.patch(`/parts/${id}`, { locationId, binLocation }))
            );
        },
        onSuccess: () => {
            toast.success('Parts successfully assigned to storeroom');
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            setIsAssignPartsModalOpen(false);
            setSelectedPartIdsToAssign([]);
            setAssignTargetBin('Shelf A-1');
        },
        onError: (err: any) => {
            toast.error(err?.response?.data?.message || 'Failed to assign parts to storeroom');
        }
    });

    // Unassign part from storeroom mutation
    const unassignPartMutation = useMutation({
        mutationFn: async (partId: string) => {
            return api.patch(`/parts/${partId}`, { locationId: null, binLocation: null });
        },
        onSuccess: () => {
            toast.success('Part unassigned from storeroom');
            queryClient.invalidateQueries({ queryKey: ['parts'] });
        },
        onError: (err: any) => {
            toast.error('Failed to unassign part');
        }
    });

    // Update Bin Location Mutation
    const updateBinMutation = useMutation({
        mutationFn: async ({ partId, binLocation, locationId }: { partId: string; binLocation: string; locationId?: string | null }) => {
            return api.patch(`/parts/${partId}`, {
                binLocation,
                ...(locationId ? { locationId } : {})
            });
        },
        onSuccess: () => {
            toast.success('Storage bin updated');
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            setEditingBinPart(null);
        },
        onError: (err: any) => {
            toast.error(err?.response?.data?.message || 'Failed to update bin location');
        }
    });

    // Link Part to Asset (BOM) Mutation
    const linkPartMutation = useMutation({
        mutationFn: async ({ partId, assetId, quantityNeeded }: { partId: string; assetId: string; quantityNeeded?: number }) => {
            return api.post(`/parts/${partId}/assets`, { assetId, quantityNeeded: quantityNeeded || 1 });
        },
        onSuccess: () => {
            toast.success('Spare part linked to machine BOM');
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            queryClient.invalidateQueries({ queryKey: ['assets'] });
            queryClient.invalidateQueries({ queryKey: ['asset-detail', selectedAssetId] });
            setIsLinkPartModalOpen(false);
            setLinkQuantity({});
        },
        onError: (err: any) => {
            toast.error(err?.response?.data?.message || 'Failed to link part to asset');
        }
    });

    // Update Part BOM Requirement Quantity Mutation
    const updateLinkMutation = useMutation({
        mutationFn: async ({ linkId, quantityNeeded }: { linkId: string; quantityNeeded: number }) => {
            return api.patch(`/parts/assets/${linkId}`, { quantityNeeded });
        },
        onSuccess: () => {
            toast.success('BOM requirement quantity updated');
            queryClient.invalidateQueries({ queryKey: ['assets'] });
            queryClient.invalidateQueries({ queryKey: ['asset-detail', selectedAssetId] });
            queryClient.invalidateQueries({ queryKey: ['parts'] });
        },
        onError: (err: any) => {
            toast.error(err?.response?.data?.message || 'Failed to update requirement quantity');
        }
    });

    // Unlink Part from Asset Mutation
    const unlinkPartMutation = useMutation({
        mutationFn: async (linkId: string) => {
            return api.delete(`/parts/assets/${linkId}`);
        },
        onSuccess: () => {
            toast.success('Spare part removed from machine BOM');
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            queryClient.invalidateQueries({ queryKey: ['assets'] });
            queryClient.invalidateQueries({ queryKey: ['asset-detail', selectedAssetId] });
        },
        onError: (err: any) => {
            toast.error(err?.response?.data?.message || 'Failed to unlink part');
        }
    });

    // Selected Asset for BOM View
    const selectedAsset = useMemo(() => {
        return assets.find((a: any) => a.id === selectedAssetId);
    }, [assets, selectedAssetId]);

    // Fetch deep asset details for spareParts
    const { data: deepAssetData } = useQuery({
        queryKey: ['asset-detail', selectedAssetId],
        queryFn: async () => {
            if (!selectedAssetId) return null;
            const res = await api.get(`/assets/${selectedAssetId}`);
            return res.data;
        },
        enabled: !!selectedAssetId && studioMode === 'machine-bom'
    });

    const activeAsset = deepAssetData || selectedAsset;

    // Available parts to link to the active asset
    const availablePartsToLink = useMemo(() => {
        const existingPartIds = new Set((activeAsset?.spareParts || []).map((sp: any) => sp.partId || sp.part?.id));
        return parts.filter(p => !existingPartIds.has(p.id) && (
            !partSearchForBOM ||
            p.name?.toLowerCase().includes(partSearchForBOM.toLowerCase()) ||
            p.partNumber?.toLowerCase().includes(partSearchForBOM.toLowerCase())
        ));
    }, [parts, activeAsset, partSearchForBOM]);

    return (
        <div className="h-full flex flex-col bg-background overflow-hidden">
            {/* Top Command Toolbar */}
            <div className="px-8 py-3.5 bg-card border-b border-border flex flex-wrap items-center justify-between gap-4 shrink-0 shadow-2xs">
                {/* Studio Mode Selector Pills */}
                <div className="flex items-center gap-1.5 p-1 bg-muted/60 rounded-xl border border-border">
                    <button
                        type="button"
                        onClick={() => setStudioMode('stock-health')}
                        className={cn(
                            "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-[13px] font-bold transition-all cursor-pointer",
                            studioMode === 'stock-health'
                                ? "bg-card text-foreground shadow-xs border border-border"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <BarChart3 className="w-4 h-4 text-primary" />
                        <span>Stock Health Board</span>
                        {(metrics.outOfStockCount > 0 || metrics.lowStockCount > 0) && (
                            <span className="px-1.5 py-0.2 bg-rose-500 text-white rounded-full text-[11px] font-semibold leading-none">
                                {metrics.outOfStockCount + metrics.lowStockCount}
                            </span>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={() => setStudioMode('storerooms')}
                        className={cn(
                            "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-[13px] font-bold transition-all cursor-pointer",
                            studioMode === 'storerooms'
                                ? "bg-card text-foreground shadow-xs border border-border"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <MapPin className="w-4 h-4 text-blue-500" />
                        <span>Storeroom & Bins</span>
                        <span className="px-1.5 py-0.2 bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 rounded-full text-[11px] font-semibold leading-none">
                            {locations.length}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setStudioMode('machine-bom')}
                        className={cn(
                            "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-[13px] font-bold transition-all cursor-pointer",
                            studioMode === 'machine-bom'
                                ? "bg-card text-foreground shadow-xs border border-border"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <Cpu className="w-4 h-4 text-emerald-500" />
                        <span>Machine Spare Parts (BOM)</span>
                        <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 rounded-full text-[11px] font-semibold leading-none">
                            {assets.length}
                        </span>
                    </button>
                </div>

                {/* KPI Metrics Chips */}
                <div className="flex items-center gap-4 flex-wrap">
                    <div className="flex items-center gap-2 px-3 py-1 bg-muted/40 rounded-lg border border-border text-[12px]">
                        <span className="text-muted-foreground font-semibold">Total Stock Value:</span>
                        <span className="font-semibold text-foreground">${metrics.totalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    </div>

                    <div className="flex items-center gap-2 px-3 py-1 bg-rose-50 dark:bg-rose-950/40 rounded-lg border border-rose-200 dark:border-rose-900 text-[12px] text-rose-700 dark:text-rose-300">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                        <span className="font-semibold">Stockouts:</span>
                        <span className="font-semibold">{metrics.outOfStockCount}</span>
                    </div>

                    <div className="flex items-center gap-2 px-3 py-1 bg-amber-50 dark:bg-amber-950/40 rounded-lg border border-amber-200 dark:border-amber-900 text-[12px] text-amber-800 dark:text-amber-300">
                        <TrendingDown className="w-3.5 h-3.5 text-amber-600" />
                        <span className="font-semibold">Low Stock:</span>
                        <span className="font-semibold">{metrics.lowStockCount}</span>
                    </div>

                    {isModuleEnabled('procurement') && (
                    <button
                        type="button"
                        onClick={onOpenPlanningHub}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 bg-primary text-white rounded-lg text-[12px] font-bold shadow-xs hover:bg-primary/95 active:scale-95 transition-all cursor-pointer"
                    >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Auto-Replenish Hub</span>
                    </button>
                    )}
                </div>
            </div>

            {/* Sub-Filter Bar (Search & Category Selector) */}
            <div className="px-8 py-2.5 bg-card/60 border-b border-border flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-3">
                    <div className="relative w-72">
                        <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            placeholder="Search by part name, SKU, or barcode..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-8.5 pl-9 pr-3 bg-muted/60 border border-border rounded-lg text-[13px] font-medium text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                        />
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                        <button
                            type="button"
                            onClick={() => setSelectedCategory('ALL')}
                            className={cn(
                                "px-2.5 py-1 rounded-md text-[11px] font-bold transition-all whitespace-nowrap cursor-pointer",
                                selectedCategory === 'ALL'
                                    ? "bg-primary text-white shadow-xs"
                                    : "bg-muted text-muted-foreground hover:text-foreground"
                            )}
                        >
                            All Categories ({parts.length})
                        </button>
                        {categories.map(cat => {
                            const count = parts.filter(p => (p.categoryRef?.name || p.category) === cat).length;
                            return (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => setSelectedCategory(cat)}
                                    className={cn(
                                        "px-2.5 py-1 rounded-md text-[11px] font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5",
                                        selectedCategory === cat
                                            ? "bg-primary text-white shadow-xs"
                                            : "bg-muted text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    <span>{cat}</span>
                                    {count > 0 && (
                                        <span className={cn(
                                            "text-[11px] px-1 rounded-full",
                                            selectedCategory === cat ? "bg-white/20 text-white" : "bg-black/5 text-muted-foreground"
                                        )}>
                                            {count}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <span className="text-[12px] font-semibold text-muted-foreground">
                        Showing {filteredParts.length} of {parts.length} parts
                    </span>
                </div>
            </div>

            {/* Main Content Area Based on Studio Mode */}
            <div className="flex-1 overflow-hidden p-6">
                {/* MODE 1: STOCK HEALTH KANBAN BOARD */}
                {studioMode === 'stock-health' && (
                    <div className="h-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 overflow-hidden">
                        {/* 1. Critical Stockout (0) */}
                        <div className="flex flex-col h-full bg-rose-50/20 dark:bg-rose-950/10 border border-rose-200/90 dark:border-rose-900/50 rounded-2xl overflow-hidden shadow-2xs">
                            <div className="p-3.5 bg-rose-100/70 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-900 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-ping" />
                                    <span className="font-semibold text-rose-900 dark:text-rose-200 text-[13px]">
                                        Stockout (0 Qty)
                                    </span>
                                </div>
                                <span className="px-2 py-0.5 bg-rose-600 text-white rounded-full text-[11px] font-semibold">
                                    {stockColumns.outOfStock.length}
                                </span>
                            </div>
                            <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
                                {stockColumns.outOfStock.length === 0 ? (
                                    <div className="h-40 flex flex-col items-center justify-center text-center p-4 text-muted-foreground">
                                        <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2 opacity-60" />
                                        <p className="text-[12px] font-semibold">No critical stockouts!</p>
                                        <p className="text-[11px] text-muted-foreground">All items have positive balance.</p>
                                    </div>
                                ) : (
                                    stockColumns.outOfStock.map(p => (
                                        <PartHealthCard
                                            key={p.id}
                                            part={p}
                                            variant="outOfStock"
                                            onInspect={() => onSelectPart(p)}
                                            onOrder={() => onCreatePO(p)}
                                            onQuickAdjust={() => {
                                                setAdjustingPart(p);
                                                setAdjustQty(p.minQuantity || 5);
                                                setAdjustType('RESTOCK');
                                            }}
                                        />
                                    ))
                                )}
                            </div>
                        </div>

                        {/* 2. Low Stock (< Min) */}
                        <div className="flex flex-col h-full bg-amber-50/20 dark:bg-amber-950/10 border border-amber-200/90 dark:border-amber-900/50 rounded-2xl overflow-hidden shadow-2xs">
                            <div className="p-3.5 bg-amber-100/70 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-900 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                                    <span className="font-semibold text-amber-900 dark:text-amber-200 text-[13px]">
                                        Low Stock (&le; Min)
                                    </span>
                                </div>
                                <span className="px-2 py-0.5 bg-amber-600 text-white rounded-full text-[11px] font-semibold">
                                    {stockColumns.lowStock.length}
                                </span>
                            </div>
                            <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
                                {stockColumns.lowStock.length === 0 ? (
                                    <div className="h-40 flex flex-col items-center justify-center text-center p-4 text-muted-foreground">
                                        <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2 opacity-60" />
                                        <p className="text-[12px] font-semibold">Healthy inventory levels</p>
                                        <p className="text-[11px] text-muted-foreground">No parts below min thresholds.</p>
                                    </div>
                                ) : (
                                    stockColumns.lowStock.map(p => (
                                        <PartHealthCard
                                            key={p.id}
                                            part={p}
                                            variant="lowStock"
                                            onInspect={() => onSelectPart(p)}
                                            onOrder={() => onCreatePO(p)}
                                            onQuickAdjust={() => {
                                                setAdjustingPart(p);
                                                setAdjustQty(Math.max(1, (p.maxQuantity || p.minQuantity * 2) - p.quantity));
                                                setAdjustType('RESTOCK');
                                            }}
                                        />
                                    ))
                                )}
                            </div>
                        </div>

                        {/* 3. Optimal Range */}
                        <div className="flex flex-col h-full bg-emerald-50/15 dark:bg-emerald-950/10 border border-emerald-200/90 dark:border-emerald-900/50 rounded-2xl overflow-hidden shadow-2xs">
                            <div className="p-3.5 bg-emerald-100/70 dark:bg-emerald-950/60 border-b border-emerald-200 dark:border-emerald-900 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                    <span className="font-semibold text-emerald-900 dark:text-emerald-200 text-[13px]">
                                        Optimal Range
                                    </span>
                                </div>
                                <span className="px-2 py-0.5 bg-emerald-600 text-white rounded-full text-[11px] font-semibold">
                                    {stockColumns.optimalStock.length}
                                </span>
                            </div>
                            <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
                                {stockColumns.optimalStock.length === 0 ? (
                                    <div className="h-40 flex flex-col items-center justify-center text-center p-4 text-muted-foreground">
                                        <Package className="w-8 h-8 text-muted-foreground mb-2 opacity-60" />
                                        <p className="text-[12px] font-semibold">No parts in this bucket</p>
                                    </div>
                                ) : (
                                    stockColumns.optimalStock.map(p => (
                                        <PartHealthCard
                                            key={p.id}
                                            part={p}
                                            variant="optimal"
                                            onInspect={() => onSelectPart(p)}
                                            onOrder={() => onCreatePO(p)}
                                            onQuickAdjust={() => {
                                                setAdjustingPart(p);
                                                setAdjustQty(1);
                                                setAdjustType('USED');
                                            }}
                                        />
                                    ))
                                )}
                            </div>
                        </div>

                        {/* 4. Excess / Overstocked */}
                        <div className="flex flex-col h-full bg-blue-50/15 dark:bg-blue-950/10 border border-blue-200/90 dark:border-blue-900/50 rounded-2xl overflow-hidden shadow-2xs">
                            <div className="p-3.5 bg-blue-100/70 dark:bg-blue-950/60 border-b border-blue-200 dark:border-blue-900 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Archive className="w-4 h-4 text-blue-600" />
                                    <span className="font-semibold text-blue-900 dark:text-blue-200 text-[13px]">
                                        Excess (&gt; Max)
                                    </span>
                                </div>
                                <span className="px-2 py-0.5 bg-blue-600 text-white rounded-full text-[11px] font-semibold">
                                    {stockColumns.overStock.length}
                                </span>
                            </div>
                            <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
                                {stockColumns.overStock.length === 0 ? (
                                    <div className="h-40 flex flex-col items-center justify-center text-center p-4 text-muted-foreground">
                                        <CheckCircle2 className="w-8 h-8 text-blue-500 mb-2 opacity-60" />
                                        <p className="text-[12px] font-semibold">No overstocked parts</p>
                                        <p className="text-[11px] text-muted-foreground">Capital is efficiently allocated.</p>
                                    </div>
                                ) : (
                                    stockColumns.overStock.map(p => (
                                        <PartHealthCard
                                            key={p.id}
                                            part={p}
                                            variant="overStock"
                                            onInspect={() => onSelectPart(p)}
                                            onOrder={() => onCreatePO(p)}
                                            onQuickAdjust={() => {
                                                setAdjustingPart(p);
                                                setAdjustQty(1);
                                                setAdjustType('USED');
                                            }}
                                        />
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* MODE 2: STOREROOM & BIN ALLOCATION MATRIX */}
                {studioMode === 'storerooms' && (
                    <div className="h-full flex gap-6 overflow-hidden">
                        {/* Storerooms List Sidebar */}
                        <div className="w-80 h-full bg-card border border-border rounded-2xl flex flex-col overflow-hidden shrink-0 shadow-xs">
                            <div className="p-4 bg-muted/40 border-b border-border flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <MapPin className="w-4 h-4 text-primary" />
                                    <h3 className="text-[14px] font-semibold text-foreground">Storerooms & Cribs</h3>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-bold text-muted-foreground">
                                        {locations.length} Locations
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => navigate('/locations')}
                                        className="text-[11px] font-bold text-primary hover:underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                        <Plus className="w-3 h-3" />
                                        Add
                                    </button>
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto p-2 space-y-1.5 custom-scrollbar">
                                {locations.length === 0 ? (
                                    <div className="h-56 flex flex-col items-center justify-center p-4 text-center">
                                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-2.5">
                                            <MapPin className="w-5 h-5" />
                                        </div>
                                        <p className="text-[13px] font-bold text-foreground">0 Storerooms Found</p>
                                        <p className="text-[11px] text-muted-foreground mt-1 max-w-[210px] leading-relaxed">
                                            No locations have been created yet. Add a storeroom in Locations to map your bins and parts.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => navigate('/locations')}
                                            className="mt-3.5 px-3 py-1.5 bg-primary hover:bg-primary/90 text-white font-bold text-[11px] rounded-lg shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                            Create in Locations
                                        </button>
                                    </div>
                                ) : (
                                    locations.map((loc: any) => {
                                        const count = parts.filter(p => p.locationId === loc.id || p.location?.id === loc.id).length;
                                        const isSelected = selectedLocationId === loc.id;
                                        return (
                                            <div
                                                key={loc.id}
                                                onClick={() => setSelectedLocationId(loc.id)}
                                                className={cn(
                                                    "p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between",
                                                    isSelected
                                                        ? "bg-primary/10 border-primary text-foreground shadow-xs"
                                                        : "bg-card hover:bg-muted/50 border-border text-foreground/80"
                                                )}
                                            >
                                                <div className="min-w-0">
                                                    <div className="text-[13px] font-bold truncate">{loc.name}</div>
                                                    <div className="text-[11px] text-muted-foreground truncate">{loc.address || 'Facility Storeroom'}</div>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className={cn(
                                                        "px-2 py-0.5 rounded-full text-[11px] font-semibold",
                                                        count > 0 ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"
                                                    )}>
                                                        {count} parts
                                                    </span>
                                                    <ChevronRight className={cn("w-4 h-4 transition-transform", isSelected ? "text-primary" : "text-muted-foreground")} />
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        {/* Storeroom Bins & Parts Content */}
                        <div className="flex-1 h-full bg-card border border-border rounded-2xl flex flex-col overflow-hidden shadow-xs">
                            <div className="p-4 bg-muted/40 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    <h3 className="text-[15px] font-semibold text-foreground">
                                        {locations.find((l: any) => l.id === selectedLocationId)?.name || 'Storeroom Inventory'}
                                    </h3>
                                    <p className="text-[12px] text-muted-foreground">
                                        Organize physical bins, shelves, and storage area coordinates for fast technician picking.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => setIsCreateBinModalOpen(true)}
                                        className="px-3.5 py-1.5 bg-muted hover:bg-muted/80 text-foreground font-bold text-[12px] rounded-lg transition-all cursor-pointer flex items-center gap-1.5"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                        Add Bin
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedPartIdsToAssign([]);
                                            setIsAssignPartsModalOpen(true);
                                        }}
                                        className="px-3.5 py-1.5 bg-primary hover:bg-primary/90 text-white font-bold text-[12px] rounded-lg shadow-xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                        Assign Parts
                                    </button>
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
                                {(() => {
                                    const storeroomParts = filteredParts.filter(p =>
                                        p.locationId === selectedLocationId || p.location?.id === selectedLocationId
                                    );

                                    const activeCustomBins = (selectedLocationId && customBins[selectedLocationId]) ? customBins[selectedLocationId] : [];

                                    if (storeroomParts.length === 0 && activeCustomBins.length === 0) {
                                        return (
                                            <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
                                                <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-3">
                                                    <Box className="w-7 h-7" />
                                                </div>
                                                <h4 className="text-[15px] font-semibold text-foreground">No parts assigned to this storeroom</h4>
                                                <p className="text-[12px] text-muted-foreground max-w-sm mt-1 mb-4 leading-relaxed">
                                                    Assign unassigned spare parts to this facility and organize them into shelves and bins.
                                                </p>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedPartIdsToAssign([]);
                                                            setIsAssignPartsModalOpen(true);
                                                        }}
                                                        className="px-4 py-2 bg-primary hover:bg-primary/90 text-white font-bold text-[13px] rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                                                    >
                                                        <Plus className="w-4 h-4" />
                                                        Assign Parts Now
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsCreateBinModalOpen(true)}
                                                        className="px-4 py-2 bg-muted hover:bg-muted/80 text-foreground font-bold text-[13px] rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
                                                    >
                                                        <Plus className="w-4 h-4" />
                                                        Create Empty Bin
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    }

                                    // Group parts by bin/area
                                    const binGroups: Record<string, any[]> = {};
                                    // Add any custom empty bins first
                                    activeCustomBins.forEach(b => {
                                        if (!binGroups[b]) binGroups[b] = [];
                                    });
                                    storeroomParts.forEach(p => {
                                        const bin = (p.binLocation || p.area || 'Unassigned Bin').trim();
                                        if (!binGroups[bin]) binGroups[bin] = [];
                                        binGroups[bin].push(p);
                                    });

                                    return (
                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                            {Object.entries(binGroups).map(([binName, items]) => (
                                                <div key={binName} className="bg-muted/30 border border-border rounded-xl p-4 flex flex-col shadow-2xs">
                                                    <div className="flex items-center justify-between pb-3 mb-3 border-b border-border/80">
                                                        <div className="flex items-center gap-2">
                                                            <Layers className="w-4 h-4 text-primary" />
                                                            <span className="text-[13px] font-semibold text-foreground">{binName}</span>
                                                        </div>
                                                        <span className="px-2 py-0.5 bg-primary/10 text-primary rounded-full text-[11px] font-semibold">
                                                            {items.length} SKUs
                                                        </span>
                                                    </div>

                                                    <div className="space-y-2 flex-1">
                                                        {items.length === 0 ? (
                                                            <div className="py-6 text-center text-[12px] text-muted-foreground border border-dashed border-border/70 rounded-lg">
                                                                <p className="font-semibold">Empty Bin</p>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setAssignTargetBin(binName);
                                                                        setSelectedPartIdsToAssign([]);
                                                                        setIsAssignPartsModalOpen(true);
                                                                    }}
                                                                    className="mt-1 text-[11px] font-bold text-primary hover:underline cursor-pointer"
                                                                >
                                                                    + Assign parts here
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            items.map(part => (
                                                                <div
                                                                    key={part.id}
                                                                    className="p-2.5 bg-card border border-border/80 rounded-lg hover:border-primary/50 transition-colors flex items-center justify-between group"
                                                                >
                                                                    <div className="min-w-0 pr-2">
                                                                        <div className="text-[12px] font-bold text-foreground truncate">{part.name}</div>
                                                                        <div className="text-[11px] text-muted-foreground font-mono">
                                                                            SKU: {part.partNumber || part.id.slice(0, 8)} • Qty: {part.quantity}
                                                                        </div>
                                                                    </div>

                                                                    <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100">
                                                                        <button
                                                                            type="button"
                                                                            title="Change Bin Location"
                                                                            onClick={() => {
                                                                                setEditingBinPart(part);
                                                                                setNewBinValue(part.binLocation || part.area || '');
                                                                            }}
                                                                            className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground cursor-pointer"
                                                                        >
                                                                            <Edit2 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            title="Remove from storeroom"
                                                                            onClick={() => unassignPartMutation.mutate(part.id)}
                                                                            className="p-1 hover:bg-rose-50 text-muted-foreground hover:text-rose-600 rounded cursor-pointer transition-colors"
                                                                        >
                                                                            <Unlink className="w-3.5 h-3.5" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            title="View Details"
                                                                            onClick={() => onSelectPart(part)}
                                                                            className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-primary cursor-pointer"
                                                                        >
                                                                            <Eye className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            ))
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    );
                                })()}
                            </div>
                        </div>
                    </div>
                )}

                {/* MODE 3: MACHINE SPARE PARTS (ASSET BILL OF MATERIALS - BOM) */}
                {studioMode === 'machine-bom' && (
                    <div className="h-full flex gap-6 overflow-hidden">
                        {/* Machine List Sidebar */}
                        <div className="w-80 h-full bg-card border border-border rounded-2xl flex flex-col overflow-hidden shrink-0 shadow-xs">
                            <div className="p-4 bg-muted/40 border-b border-border flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Cpu className="w-4 h-4 text-emerald-600" />
                                    <h3 className="text-[14px] font-semibold text-foreground">Equipment Registry</h3>
                                </div>
                                <span className="text-[11px] font-bold text-muted-foreground">
                                    {assets.length} Machines
                                </span>
                            </div>

                            <div className="flex-1 overflow-y-auto p-2 space-y-1.5 custom-scrollbar">
                                {assets.map((ast: any) => {
                                    const isSelected = selectedAssetId === ast.id;
                                    return (
                                        <div
                                            key={ast.id}
                                            onClick={() => setSelectedAssetId(ast.id)}
                                            className={cn(
                                                "p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between",
                                                isSelected
                                                    ? "bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-500 text-foreground shadow-xs"
                                                    : "bg-card hover:bg-muted/50 border-border text-foreground/80"
                                            )}
                                        >
                                            <div className="min-w-0">
                                                <div className="text-[13px] font-bold truncate">{ast.name}</div>
                                                <div className="text-[11px] text-muted-foreground truncate">
                                                    {ast.location?.name || 'Unassigned Room'} • {ast.model || ast.category || 'Asset'}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <span className={cn(
                                                    "px-2 py-0.5 rounded-full text-[11px] font-semibold tracking-tight",
                                                    ast.criticality === 'CRITICAL' ? "bg-rose-100 text-rose-700" :
                                                        ast.criticality === 'HIGH' ? "bg-amber-100 text-amber-700" :
                                                            "bg-slate-100 text-slate-700"
                                                )}>
                                                    {ast.criticality || 'MED'}
                                                </span>
                                                <ChevronRight className={cn("w-4 h-4 transition-transform", isSelected ? "text-emerald-600" : "text-muted-foreground")} />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Machine BOM Content */}
                        <div className="flex-1 h-full bg-card border border-border rounded-2xl flex flex-col overflow-hidden shadow-xs">
                            <div className="p-4 bg-muted/40 border-b border-border flex items-center justify-between">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-[15px] font-semibold text-foreground">{activeAsset?.name || 'Machine BOM'}</h3>
                                        <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 rounded-md text-[11px] font-bold">
                                            {activeAsset?.status || 'OPERATIONAL'}
                                        </span>
                                    </div>
                                    <p className="text-[12px] text-muted-foreground mt-0.5">
                                        Configured spare parts for emergency repairs, preventative maintenance, and overhaul kits.
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => {
                                        setPartSearchForBOM('');
                                        setIsLinkPartModalOpen(true);
                                    }}
                                    className="flex items-center gap-1.5 px-3.5 py-1.5 bg-primary text-white rounded-lg text-[12px] font-bold shadow-xs hover:bg-primary/95 active:scale-95 transition-all cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Link Spare Part</span>
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
                                {(!activeAsset?.spareParts || activeAsset.spareParts.length === 0) ? (
                                    <div className="h-64 flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
                                        <Wrench className="w-12 h-12 text-muted-foreground mb-3 opacity-40" />
                                        <h4 className="text-[14px] font-bold text-foreground">No spare parts linked to this machine</h4>
                                        <p className="text-[12px] text-muted-foreground max-w-sm mt-1">
                                            Link filters, belts, seals, and motors so technicians can immediately find correct replacement parts during a breakdown.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => setIsLinkPartModalOpen(true)}
                                            className="mt-4 px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-[12px] font-bold transition-all cursor-pointer"
                                        >
                                            + Link First Spare Part
                                        </button>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {activeAsset.spareParts.map((sp: any) => {
                                            const part = sp.part || parts.find(p => p.id === sp.partId);
                                            const inStock = (part?.quantity || 0) > 0;
                                            const binText = part?.binLocation || part?.location?.name || part?.area || 'Unassigned';
                                            const costText = Number(part?.cost) > 0 ? `$${Number(part.cost).toFixed(2)} / unit` : '$0.00 / unit';
                                            const requirementQty = sp.quantityNeeded || 1;

                                            return (
                                                <div
                                                    key={sp.id}
                                                    className="bg-card border border-border rounded-2xl p-4 flex flex-col justify-between shadow-xs hover:border-emerald-500/50 hover:shadow-sm transition-all group"
                                                >
                                                    <div className="space-y-3">
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div className="min-w-0">
                                                                <h4
                                                                    onClick={() => part && onSelectPart(part)}
                                                                    className="text-[14px] font-semibold text-foreground hover:text-primary transition-colors cursor-pointer truncate"
                                                                    title={part?.name}
                                                                >
                                                                    {part?.name || 'Spare Part'}
                                                                </h4>
                                                                <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                                                                    SKU: {part?.partNumber || part?.id?.slice(0, 8) || '-'}
                                                                </div>
                                                            </div>
                                                            <span className={cn(
                                                                "px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 tracking-tight",
                                                                inStock ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800" : "bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                                                            )}>
                                                                {inStock ? `${part?.quantity} In Stock` : 'Out of Stock'}
                                                            </span>
                                                        </div>

                                                        {/* Location & Unit Price info */}
                                                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                                                            <div className="bg-muted/40 rounded-xl p-2.5 border border-border/60">
                                                                <span className="text-[11px] font-semibold text-muted-foreground block">Bin Location</span>
                                                                <span className="font-bold text-foreground truncate block mt-0.5" title={binText}>
                                                                    📍 {binText}
                                                                </span>
                                                            </div>
                                                            <div className="bg-muted/40 rounded-xl p-2.5 border border-border/60">
                                                                <span className="text-[11px] font-semibold text-muted-foreground block">Unit Cost</span>
                                                                <span className="font-semibold text-foreground block mt-0.5">
                                                                    {costText}
                                                                </span>
                                                            </div>
                                                        </div>

                                                        {/* Configurable Quantity Needed per Machine */}
                                                        <div className="p-2.5 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/60 rounded-xl flex items-center justify-between">
                                                            <div>
                                                                <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 block">
                                                                    BOM Requirement
                                                                </span>
                                                                <span className="text-[11px] text-muted-foreground font-medium">
                                                                    Quantity for this machine
                                                                </span>
                                                            </div>
                                                            <div className="flex items-center gap-1.5 bg-card border border-border rounded-lg p-1 shadow-2xs">
                                                                <button
                                                                    type="button"
                                                                    title="Decrease requirement"
                                                                    onClick={() => {
                                                                        if (requirementQty > 1) {
                                                                            updateLinkMutation.mutate({ linkId: sp.id, quantityNeeded: requirementQty - 1 });
                                                                        }
                                                                    }}
                                                                    disabled={updateLinkMutation.isPending || requirementQty <= 1}
                                                                    className="w-6 h-6 flex items-center justify-center rounded-md bg-muted/60 hover:bg-muted text-foreground font-semibold text-sm disabled:opacity-30 cursor-pointer transition-colors"
                                                                >
                                                                    -
                                                                </button>
                                                                <span className="font-semibold text-foreground text-xs min-w-[22px] text-center">
                                                                    {requirementQty}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    title="Increase requirement"
                                                                    onClick={() => {
                                                                        updateLinkMutation.mutate({ linkId: sp.id, quantityNeeded: requirementQty + 1 });
                                                                    }}
                                                                    disabled={updateLinkMutation.isPending}
                                                                    className="w-6 h-6 flex items-center justify-center rounded-md bg-muted/60 hover:bg-muted text-foreground font-semibold text-sm cursor-pointer transition-colors"
                                                                >
                                                                    +
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Action Footer */}
                                                    <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-[12px]">
                                                        <button
                                                            type="button"
                                                            title="Inspect Part Details"
                                                            onClick={() => part && onSelectPart(part)}
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-primary hover:bg-primary/10 rounded-lg font-bold text-[11px] transition-colors cursor-pointer"
                                                        >
                                                            <Eye className="w-3.5 h-3.5" />
                                                            Inspect Part
                                                        </button>

                                                        <button
                                                            type="button"
                                                            title={`Unlink ${part?.name || 'this part'} from ${activeAsset.name}`}
                                                            onClick={() => {
                                                                if (window.confirm(`Are you sure you want to unlink "${part?.name || 'this spare part'}" from ${activeAsset.name}?\n\nThis machine's Bill of Materials will no longer reference this part.`)) {
                                                                    unlinkPartMutation.mutate(sp.id);
                                                                }
                                                            }}
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-rose-600 hover:text-rose-700 bg-rose-50/80 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/60 border border-rose-200 dark:border-rose-900 rounded-lg font-bold text-[11px] transition-all cursor-pointer"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                            Remove Link
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* MODAL 1: Quick Stock Adjustment Modal */}
            {adjustingPart && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
                    <div className="bg-card w-full max-w-md rounded-2xl border border-border shadow-2xl overflow-hidden flex flex-col">
                        <div className="p-5 border-b border-border flex items-center justify-between bg-muted/30">
                            <div>
                                <h3 className="text-[15px] font-semibold text-foreground">Quick Stock Adjustment</h3>
                                <p className="text-[12px] text-muted-foreground truncate max-w-xs">{adjustingPart.name}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAdjustingPart(null)}
                                className="p-1 text-muted-foreground hover:text-foreground rounded-lg cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-5 space-y-4">
                            <div>
                                <label className="text-[12px] font-bold text-foreground block mb-1.5">Adjustment Action</label>
                                <div className="grid grid-cols-3 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setAdjustType('RESTOCK')}
                                        className={cn(
                                            "py-2 px-3 rounded-lg text-[12px] font-bold border transition-all cursor-pointer flex flex-col items-center gap-1",
                                            adjustType === 'RESTOCK'
                                                ? "bg-emerald-500 text-white border-emerald-600 shadow-xs"
                                                : "bg-muted/40 text-muted-foreground border-border hover:text-foreground"
                                        )}
                                    >
                                        <Plus className="w-4 h-4" />
                                        <span>Restock (+)</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setAdjustType('USED')}
                                        className={cn(
                                            "py-2 px-3 rounded-lg text-[12px] font-bold border transition-all cursor-pointer flex flex-col items-center gap-1",
                                            adjustType === 'USED'
                                                ? "bg-amber-500 text-white border-amber-600 shadow-xs"
                                                : "bg-muted/40 text-muted-foreground border-border hover:text-foreground"
                                        )}
                                    >
                                        <Wrench className="w-4 h-4" />
                                        <span>Consume (-)</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setAdjustType('AUDIT')}
                                        className={cn(
                                            "py-2 px-3 rounded-lg text-[12px] font-bold border transition-all cursor-pointer flex flex-col items-center gap-1",
                                            adjustType === 'AUDIT'
                                                ? "bg-blue-500 text-white border-blue-600 shadow-xs"
                                                : "bg-muted/40 text-muted-foreground border-border hover:text-foreground"
                                        )}
                                    >
                                        <SlidersHorizontal className="w-4 h-4" />
                                        <span>Cycle Count</span>
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className="text-[12px] font-bold text-foreground block mb-1.5">
                                    Units {adjustType === 'RESTOCK' ? 'to Add' : 'to Deduct'}
                                </label>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setAdjustQty(prev => Math.max(1, prev - 1))}
                                        className="w-10 h-10 bg-muted border border-border rounded-xl font-semibold text-lg text-foreground hover:bg-muted/80 cursor-pointer"
                                    >
                                        -
                                    </button>
                                    <input
                                        type="number"
                                        min="1"
                                        value={adjustQty}
                                        onChange={(e) => setAdjustQty(Math.max(1, parseInt(e.target.value) || 1))}
                                        className="flex-1 h-10 text-center font-semibold text-lg bg-card border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setAdjustQty(prev => prev + 1)}
                                        className="w-10 h-10 bg-muted border border-border rounded-xl font-semibold text-lg text-foreground hover:bg-muted/80 cursor-pointer"
                                    >
                                        +
                                    </button>
                                </div>
                                <div className="mt-1.5 text-[11px] text-muted-foreground flex justify-between">
                                    <span>Current stock: {adjustingPart.quantity}</span>
                                    <span className="font-bold text-foreground">
                                        Result: {adjustType === 'RESTOCK' ? (adjustingPart.quantity + adjustQty) : Math.max(0, adjustingPart.quantity - adjustQty)}
                                    </span>
                                </div>
                            </div>

                            <div>
                                <label className="text-[12px] font-bold text-foreground block mb-1.5">Audit Reason / Note</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Received shipment, consumed on Line 1, inventory count"
                                    value={adjustNotes}
                                    onChange={(e) => setAdjustNotes(e.target.value)}
                                    className="w-full h-9 px-3 bg-muted/40 border border-border rounded-lg text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                                />
                            </div>
                        </div>

                        <div className="p-4 bg-muted/30 border-t border-border flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setAdjustingPart(null)}
                                className="px-4 py-2 text-[13px] font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmAdjust}
                                disabled={adjustStockMutation.isPending}
                                className="px-5 py-2 bg-primary text-white rounded-xl text-[13px] font-bold shadow-xs hover:bg-primary/95 disabled:opacity-50 cursor-pointer flex items-center gap-2"
                            >
                                {adjustStockMutation.isPending ? 'Saving...' : 'Apply Adjustment'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 2: Edit Bin Location Modal */}
            {editingBinPart && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
                    <div className="bg-card w-full max-w-sm rounded-2xl border border-border shadow-2xl overflow-hidden flex flex-col">
                        <div className="p-5 border-b border-border flex items-center justify-between bg-muted/30">
                            <div>
                                <h3 className="text-[15px] font-semibold text-foreground">Update Storage Bin</h3>
                                <p className="text-[12px] text-muted-foreground truncate max-w-[240px]">{editingBinPart.name}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditingBinPart(null)}
                                className="p-1 text-muted-foreground hover:text-foreground rounded-lg cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-5 space-y-3">
                            <div>
                                <label className="text-[12px] font-bold text-foreground block mb-1.5">Bin / Shelf Coordinate</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Aisle 2 - Shelf B - Bin 04"
                                    value={newBinValue}
                                    onChange={(e) => setNewBinValue(e.target.value)}
                                    className="w-full h-10 px-3 bg-muted/40 border border-border rounded-xl text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                                />
                            </div>
                        </div>

                        <div className="p-4 bg-muted/30 border-t border-border flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setEditingBinPart(null)}
                                className="px-4 py-2 text-[13px] font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => updateBinMutation.mutate({
                                    partId: editingBinPart.id,
                                    binLocation: newBinValue,
                                    locationId: selectedLocationId
                                })}
                                disabled={updateBinMutation.isPending}
                                className="px-5 py-2 bg-primary text-white rounded-xl text-[13px] font-bold shadow-xs hover:bg-primary/95 disabled:opacity-50 cursor-pointer"
                            >
                                {updateBinMutation.isPending ? 'Saving...' : 'Save Bin'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 4: Assign Parts to Storeroom Modal */}
            {isAssignPartsModalOpen && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
                    <div className="bg-card w-full max-w-lg rounded-2xl border border-border shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
                        <div className="p-5 border-b border-border flex items-center justify-between bg-muted/30">
                            <div>
                                <h3 className="text-[16px] font-semibold text-foreground">
                                    Assign Parts to {locations.find((l: any) => l.id === selectedLocationId)?.name || 'Storeroom'}
                                </h3>
                                <p className="text-[12px] text-muted-foreground mt-0.5">
                                    Select spare parts to allocate into this facility and choose their storage bin.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsAssignPartsModalOpen(false)}
                                className="p-1 text-muted-foreground hover:text-foreground rounded-lg cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-5 space-y-4 flex-1 overflow-hidden flex flex-col">
                            {/* Shelf / Bin Target Input */}
                            <div className="p-3 bg-muted/40 rounded-xl border border-border space-y-1.5">
                                <label className="text-[12px] font-bold text-foreground block">
                                    Target Storage Shelf / Bin
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. Shelf A-1, Bin 04, Rack 2"
                                    value={assignTargetBin}
                                    onChange={(e) => setAssignTargetBin(e.target.value)}
                                    className="w-full h-9 px-3 bg-card border border-border rounded-lg text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                                />
                            </div>

                            {/* Search and Select Header */}
                            <div className="flex items-center justify-between gap-3 pt-1">
                                <div className="relative flex-1">
                                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                    <input
                                        type="text"
                                        placeholder="Search spare parts..."
                                        value={assignPartSearch}
                                        onChange={(e) => setAssignPartSearch(e.target.value)}
                                        className="w-full h-8.5 pl-8 pr-3 bg-muted/30 border border-border rounded-lg text-[12px] text-foreground focus:outline-none"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const unassignedIds = parts
                                            .filter(p => !p.locationId && !p.location?.id)
                                            .map(p => p.id);
                                        if (selectedPartIdsToAssign.length === unassignedIds.length) {
                                            setSelectedPartIdsToAssign([]);
                                        } else {
                                            setSelectedPartIdsToAssign(unassignedIds);
                                        }
                                    }}
                                    className="text-[11px] font-bold text-primary hover:underline whitespace-nowrap cursor-pointer"
                                >
                                    Select All Unassigned
                                </button>
                            </div>

                            {/* Parts List Checkboxes */}
                            <div className="flex-1 overflow-y-auto space-y-1.5 border border-border rounded-xl p-2 bg-muted/10 divide-y divide-border/40 max-h-[36vh] custom-scrollbar">
                                {parts
                                    .filter(p => !assignPartSearch ||
                                        p.name?.toLowerCase().includes(assignPartSearch.toLowerCase()) ||
                                        p.partNumber?.toLowerCase().includes(assignPartSearch.toLowerCase())
                                    )
                                    .map(p => {
                                        const isChecked = selectedPartIdsToAssign.includes(p.id);
                                        const isAlreadyInStoreroom = p.locationId === selectedLocationId || p.location?.id === selectedLocationId;
                                        return (
                                            <label
                                                key={p.id}
                                                className={cn(
                                                    "p-2.5 rounded-lg flex items-center justify-between cursor-pointer transition-colors text-[13px]",
                                                    isChecked ? "bg-primary/10" : "hover:bg-muted/40"
                                                )}
                                            >
                                                <div className="flex items-center gap-3 min-w-0 pr-2">
                                                    <input
                                                        type="checkbox"
                                                        checked={isChecked}
                                                        onChange={(e) => {
                                                            if (e.target.checked) {
                                                                setSelectedPartIdsToAssign(prev => [...prev, p.id]);
                                                            } else {
                                                                setSelectedPartIdsToAssign(prev => prev.filter(id => id !== p.id));
                                                            }
                                                        }}
                                                        className="w-4 h-4 rounded text-primary focus:ring-primary/20"
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="font-bold text-foreground truncate">{p.name}</div>
                                                        <div className="text-[11px] text-muted-foreground font-mono">
                                                            {p.partNumber || p.id.slice(0, 8)} • Qty: {p.quantity}
                                                            {isAlreadyInStoreroom ? (
                                                                <span className="text-emerald-600 font-semibold ml-2">In this storeroom</span>
                                                            ) : p.location?.name ? (
                                                                <span className="text-amber-600 font-semibold ml-2">In {p.location.name}</span>
                                                            ) : (
                                                                <span className="text-slate-400 font-semibold ml-2">Unassigned</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </label>
                                        );
                                    })}
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="p-4 bg-muted/30 border-t border-border flex items-center justify-between">
                            <span className="text-[12px] font-bold text-muted-foreground">
                                {selectedPartIdsToAssign.length} part{selectedPartIdsToAssign.length === 1 ? '' : 's'} selected
                            </span>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setIsAssignPartsModalOpen(false)}
                                    className="px-4 py-2 text-[13px] font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    disabled={selectedPartIdsToAssign.length === 0 || assignPartsMutation.isPending}
                                    onClick={() => {
                                        if (selectedLocationId) {
                                            assignPartsMutation.mutate({
                                                partIds: selectedPartIdsToAssign,
                                                locationId: selectedLocationId,
                                                binLocation: assignTargetBin.trim() || 'Shelf A-1'
                                            });
                                        }
                                    }}
                                    className="px-5 py-2 bg-primary text-white rounded-xl text-[13px] font-bold shadow-xs hover:bg-primary/95 disabled:opacity-50 cursor-pointer"
                                >
                                    {assignPartsMutation.isPending ? 'Assigning...' : `Assign to ${assignTargetBin || 'Bin'}`}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 5: Create New Bin Modal */}
            {isCreateBinModalOpen && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
                    <div className="bg-card w-full max-w-sm rounded-2xl border border-border shadow-2xl overflow-hidden flex flex-col">
                        <div className="p-5 border-b border-border flex items-center justify-between bg-muted/30">
                            <div>
                                <h3 className="text-[15px] font-semibold text-foreground">Add Storage Bin</h3>
                                <p className="text-[12px] text-muted-foreground">{locations.find((l: any) => l.id === selectedLocationId)?.name}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsCreateBinModalOpen(false)}
                                className="p-1 text-muted-foreground hover:text-foreground rounded-lg cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-5 space-y-3">
                            <div>
                                <label className="text-[12px] font-bold text-foreground block mb-1.5">
                                    Bin / Shelf Coordinate Name
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. Shelf C-3, Rack 1, Bin 10"
                                    value={newCustomBinName}
                                    onChange={(e) => setNewCustomBinName(e.target.value)}
                                    className="w-full h-10 px-3 bg-muted/40 border border-border rounded-xl text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                                />
                            </div>
                        </div>

                        <div className="p-4 bg-muted/30 border-t border-border flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setIsCreateBinModalOpen(false)}
                                className="px-4 py-2 text-[13px] font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={!newCustomBinName.trim()}
                                onClick={() => {
                                    if (selectedLocationId && newCustomBinName.trim()) {
                                        setCustomBins(prev => ({
                                            ...prev,
                                            [selectedLocationId]: [...(prev[selectedLocationId] || []), newCustomBinName.trim()]
                                        }));
                                        toast.success(`Bin "${newCustomBinName.trim()}" created`);
                                        setNewCustomBinName('');
                                        setIsCreateBinModalOpen(false);
                                    }
                                }}
                                className="px-5 py-2 bg-primary text-white rounded-xl text-[13px] font-bold shadow-xs hover:bg-primary/95 disabled:opacity-50 cursor-pointer"
                            >
                                Create Bin
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 3: Link Spare Part to Machine Modal */}
            {isLinkPartModalOpen && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
                    <div className="bg-card w-full max-w-lg rounded-2xl border border-border shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
                        <div className="p-5 border-b border-border flex items-center justify-between bg-muted/30">
                            <div>
                                <h3 className="text-[15px] font-semibold text-foreground">Link Spare Part to {activeAsset?.name}</h3>
                                <p className="text-[12px] text-muted-foreground">Select a part from inventory to attach to this machine's BOM.</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsLinkPartModalOpen(false)}
                                className="p-1 text-muted-foreground hover:text-foreground rounded-lg cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-4 border-b border-border bg-card">
                            <div className="relative">
                                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    placeholder="Search spare parts by name or SKU..."
                                    value={partSearchForBOM}
                                    onChange={(e) => setPartSearchForBOM(e.target.value)}
                                    className="w-full h-9 pl-9 pr-3 bg-muted/40 border border-border rounded-xl text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                                />
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
                            {availablePartsToLink.length === 0 ? (
                                <div className="text-center py-8 text-muted-foreground text-[13px]">
                                    No matching spare parts found.
                                </div>
                            ) : (
                                availablePartsToLink.map(p => {
                                    const qtyNeeded = linkQuantity[p.id] || 1;
                                    const binLoc = p.binLocation || p.location?.name || p.area || 'Unassigned';
                                    const costVal = Number(p.cost) > 0 ? `$${Number(p.cost).toFixed(2)}` : '$0.00';

                                    return (
                                        <div
                                            key={p.id}
                                            className="p-3.5 bg-muted/20 border border-border rounded-xl hover:border-primary/50 transition-colors flex items-center justify-between gap-3"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="text-[13px] font-bold text-foreground truncate">{p.name}</div>
                                                <div className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-2 mt-0.5">
                                                    <span>SKU: {p.partNumber || p.id.slice(0, 8)}</span>
                                                    <span>•</span>
                                                    <span className={p.quantity > 0 ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>
                                                        {p.quantity} In Stock
                                                    </span>
                                                    <span>•</span>
                                                    <span>{costVal}</span>
                                                    <span>•</span>
                                                    <span className="truncate">📍 {binLoc}</span>
                                                </div>
                                            </div>

                                            {/* Quantity Needed Stepper & Link Button */}
                                            <div className="flex items-center gap-2 shrink-0">
                                                <div className="flex items-center gap-1 bg-card border border-border rounded-lg p-0.5 shadow-2xs">
                                                    <button
                                                        type="button"
                                                        onClick={() => setLinkQuantity(prev => ({
                                                            ...prev,
                                                            [p.id]: Math.max(1, (prev[p.id] || 1) - 1)
                                                        }))}
                                                        disabled={qtyNeeded <= 1}
                                                        className="w-5 h-5 flex items-center justify-center rounded bg-muted/60 hover:bg-muted text-foreground font-semibold text-xs disabled:opacity-30 cursor-pointer"
                                                    >
                                                        -
                                                    </button>
                                                    <span className="font-semibold text-foreground text-xs min-w-[20px] text-center">
                                                        {qtyNeeded}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => setLinkQuantity(prev => ({
                                                            ...prev,
                                                            [p.id]: (prev[p.id] || 1) + 1
                                                        }))}
                                                        className="w-5 h-5 flex items-center justify-center rounded bg-muted/60 hover:bg-muted text-foreground font-semibold text-xs cursor-pointer"
                                                    >
                                                        +
                                                    </button>
                                                </div>

                                                <button
                                                    type="button"
                                                    disabled={linkPartMutation.isPending}
                                                    onClick={() => linkPartMutation.mutate({
                                                        partId: p.id,
                                                        assetId: selectedAssetId!,
                                                        quantityNeeded: qtyNeeded
                                                    })}
                                                    className="px-3 py-1.5 bg-primary text-white text-[12px] font-bold rounded-lg hover:bg-primary/95 active:scale-95 transition-all shadow-xs cursor-pointer whitespace-nowrap"
                                                >
                                                    + Link ({qtyNeeded})
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

// Sub-component: Part Health Card for Kanban Board
interface PartHealthCardProps {
    part: any;
    variant: 'outOfStock' | 'lowStock' | 'optimal' | 'overStock';
    onInspect: () => void;
    onOrder: () => void;
    onQuickAdjust: () => void;
}

const PartHealthCard: React.FC<PartHealthCardProps> = ({
    part,
    variant,
    onInspect,
    onOrder,
    onQuickAdjust,
}) => {
    const qty = Number(part.quantity) || 0;
    const min = Number(part.minQuantity) || 0;
    const max = Number(part.maxQuantity) || (min * 2 || 10);
    const cost = Number(part.cost) || 0;
    const pct = Math.min(100, Math.round((qty / (max || 1)) * 100));

    return (
        <div className="bg-card border border-border rounded-xl p-3.5 shadow-2xs hover:shadow-md hover:border-primary/50 transition-all flex flex-col justify-between group">
            <div>
                {/* Header: Title and Criticality */}
                <div className="flex items-start justify-between gap-2">
                    <h4
                        onClick={onInspect}
                        className="text-[13px] font-semibold text-foreground group-hover:text-primary transition-colors cursor-pointer truncate"
                    >
                        {part.name}
                    </h4>
                    {part.criticality && part.criticality !== 'LOW' && (
                        <span className={cn(
                            "px-1.5 py-0.2 rounded text-[11px] font-semibold tracking-tight shrink-0",
                            part.criticality === 'CRITICAL' ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300" :
                                "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                        )}>
                            {part.criticality}
                        </span>
                    )}
                </div>

                {/* SKU and Location */}
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-1">
                    <span className="font-mono">{part.partNumber || part.id.slice(0, 8)}</span>
                    <span>•</span>
                    <span className="truncate">{part.location?.name || 'Storeroom'} {part.area ? `(${part.area})` : ''}</span>
                </div>

                {/* Stock Level Progress Bar */}
                <div className="mt-3">
                    <div className="flex justify-between text-[11px] mb-1">
                        <span className="font-bold text-foreground">
                            {qty} <span className="font-normal text-muted-foreground">/ Min: {min}{part.maxQuantity ? ` · Max: ${part.maxQuantity}` : ''}</span>
                        </span>
                        {variant === 'outOfStock' ? (
                            <span className="text-rose-600 font-bold text-[11px]">Depleted</span>
                        ) : variant === 'lowStock' ? (
                            <span className="text-amber-600 font-bold text-[11px]">Reorder Point</span>
                        ) : variant === 'overStock' ? (
                            <span className="text-blue-600 font-bold text-[11px]">Excess (&gt; {part.maxQuantity || max})</span>
                        ) : (
                            <span className="text-emerald-600 font-bold text-[11px]">Optimal</span>
                        )}
                    </div>
                    <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                        <div
                            className={cn(
                                "h-full rounded-full transition-all duration-300",
                                variant === 'outOfStock' ? "w-1 bg-rose-600" :
                                    variant === 'lowStock' ? "bg-amber-500" :
                                        variant === 'overStock' ? "bg-blue-500" :
                                            "bg-emerald-500"
                            )}
                            style={{ width: `${Math.max(4, pct)}%` }}
                        />
                    </div>
                </div>
            </div>

            {/* Bottom Actions Bar */}
            <div className="mt-4 pt-2.5 border-t border-border flex items-center justify-between text-[11px]">
                <span className="font-bold text-foreground">
                    ${cost.toFixed(2)}
                </span>

                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={onQuickAdjust}
                        className="px-2 py-1 bg-muted hover:bg-muted/80 text-foreground font-semibold rounded-md text-[11px] transition-colors cursor-pointer"
                    >
                        Adjust
                    </button>

                    {(variant === 'outOfStock' || variant === 'lowStock') && (
                        <button
                            type="button"
                            onClick={onOrder}
                            className="px-2.5 py-1 bg-primary text-white hover:bg-primary/90 font-bold rounded-md text-[11px] shadow-2xs transition-all active:scale-95 cursor-pointer flex items-center gap-1"
                        >
                            <ShoppingCart className="w-3 h-3" />
                            <span>Order</span>
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};
