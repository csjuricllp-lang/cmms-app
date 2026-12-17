import { useState, useRef } from 'react';
import {
    X,
    Package,
    MapPin,
    Box,
    Info,
    Search,
    Wrench,
    FileText,
    Files,
    Trash2,
    MoreHorizontal,
    ChevronDown,
    ArrowUpRight,
    ArrowDownLeft,
    History,
    Plus,
    ExternalLink,
    Loader2,
    IndianRupee,
    Layers,
    Barcode,
    Printer,
    SlidersHorizontal,
    AlertTriangle,
    CheckCircle2
} from 'lucide-react';
import { useQueryClient, useQuery, useMutation } from '@tanstack/react-query';
import { format } from 'date-fns';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { useCurrency } from '../lib/currency';
import { api } from '../lib/api';
import { QRCodeSVG } from 'qrcode.react';
import { SavedFilesPickerModal, type SavedDocument } from './SavedFilesPickerModal';
import { EditPartModal } from './EditPartModal';
import { useDeletePart } from '../hooks/useParts';
import toast from 'react-hot-toast';
import { useAssetSettings } from '../hooks/useAssetSettings';
import { getAssetImageUrl } from '../lib/media';
import { ImageViewerModal } from './ImageViewerModal';

interface PartInspectorProps {
    part: any;
    onClose: () => void;
    onIssuePO?: (part: any) => void;
}

type TabType = 'inventory' | 'details' | 'purchase-history' | 'work-orders' | 'assets' | 'files' | 'adjustments';

export const PartInspector = ({ part, onClose, onIssuePO }: PartInspectorProps) => {
    const queryClient = useQueryClient();
    const [activeTab, setActiveTab] = useState<TabType>('inventory');
    
    const { settings, fields: customFieldsQuery } = useAssetSettings('PART');
    const customFields = customFieldsQuery?.data || [];
    const isPurchaseHistoryEnabled = (settings.data || []).find((s: any) => s.key === 'parts.purchaseHistory')?.value === 'true';

    const { data: purchaseHistoryData } = useQuery({
        queryKey: ['parts', part.id, 'purchase-history'],
        queryFn: async () => {
            const response = await api.get(`/parts/${part.id}/purchase-history`);
            return response.data;
        },
        enabled: isPurchaseHistoryEnabled
    });
    const [isWoLineSelectorOpen, setIsWoLineSelectorOpen] = useState(false);
    const [woLineSearchQuery, setWoLineSearchQuery] = useState('');
    const [selectedWoLineId, setSelectedWoLineId] = useState<string | null>(null);
    const [showSavedFilesModal, setShowSavedFilesModal] = useState(false);
    const [isDraggingFilesTab, setIsDraggingFilesTab] = useState(false);
    const [isQrMenuOpen, setIsQrMenuOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [showAdjustModal, setShowAdjustModal] = useState(false);
    const [adjustFormData, setAdjustFormData] = useState({
        quantity: 1,
        type: 'RESTOCK',
        direction: 'add',
        notes: ''
    });

    const deletePartMutation = useDeletePart();

    const userStr = localStorage.getItem('user');
    const user = userStr ? JSON.parse(userStr) : null;
    
    const getTenantCompany = () => {
        try {
            const orgStr = localStorage.getItem('organization');
            if (orgStr) {
                const org = JSON.parse(orgStr);
                if (org && org.name) return org.name;
            }
            if (user && user.organizations && user.organizations.length > 0) {
                return user.organizations[0].name;
            }
        } catch (e) {
            console.error("Error reading tenant organization", e);
        }
        return 'Juric';
    };
    const companyName = getTenantCompany();
    const { symbol, formatCurrency } = useCurrency();

    const handleDelete = () => {
        if (window.confirm('Are you sure you want to delete this part? This action cannot be undone.')) {
            deletePartMutation.mutate(displayPart.id, {
                onSuccess: () => {
                    toast.success('Part deleted successfully');
                    onClose();
                },
                onError: (error: any) => {
                    toast.error(error?.response?.data?.message || 'Failed to delete part');
                }
            });
        }
    };

    // Deep Fetch for Detail Integrity
    const { data: freshPart, isLoading: isFreshLoading } = useQuery({
        queryKey: ['parts', part.id],
        queryFn: async () => {
            const response = await api.get(`/parts/${part.id}`);
            return response.data;
        }
    });

    // Use fresh data if available
    const displayPart = freshPart || part;

    const [showAddLine, setShowAddLine] = useState(false);
    const [lineFormData, setLineFormData] = useState({
        locationId: '',
        area: '',
        availableQty: 0,
        minQty: '' as string | number,
        maxQty: '' as string | number,
        barcode: '',
        cost: 0
    });


    const { data: locations } = useQuery({
        queryKey: ['locations'],
        queryFn: async () => {
            const response = await api.get('/locations');
            return response.data;
        }
    });

    const { data: transactions, isLoading: isTxLoading } = useQuery({
        queryKey: ['parts', displayPart.id, 'transactions'],
        queryFn: async () => {
            const response = await api.get(`/parts/${displayPart.id}/transactions`);
            return response.data;
        },
        enabled: activeTab === 'adjustments'
    });

    const adjustStockMutation = useMutation({
        mutationFn: async (data: any) => {
            const finalQuantity = data.direction === 'remove' ? -Math.abs(data.quantity) : Math.abs(data.quantity);
            return api.post(`/parts/${displayPart.id}/adjust`, {
                quantity: finalQuantity,
                type: data.type,
                notes: data.notes
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            queryClient.invalidateQueries({ queryKey: ['parts', displayPart.id] });
            queryClient.invalidateQueries({ queryKey: ['parts', displayPart.id, 'transactions'] });
            toast.success('Stock adjusted successfully');
            setShowAdjustModal(false);
        },
        onError: (error: any) => {
            toast.error(error?.response?.data?.message || 'Failed to adjust stock');
        }
    });

    const addLineMutation = useMutation({
        mutationFn: async (data: any) => {
            const payload = {
                locationId: data.locationId,
                area: data.area || undefined,
                availableQty: Number(data.availableQty) || 0,
                minQty: data.minQty !== '' ? Number(data.minQty) : undefined,
                maxQty: data.maxQty !== '' ? Number(data.maxQty) : undefined,
                barcode: data.barcode || undefined,
                cost: Number(data.cost) || 0
            };
            return api.post(`/parts/${displayPart.id}/inventory-lines`, payload);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['parts', displayPart.id] });
            setShowAddLine(false);
            setLineFormData({
                locationId: '',
                area: '',
                availableQty: 0,
                minQty: '',
                maxQty: '',
                barcode: '',
                cost: 0
            });
        }
    });

    const fileInputRef = useRef<HTMLInputElement>(null);

    const uploadFileMutation = useMutation({
        mutationFn: async (file: File) => {
            const formData = new FormData();
            formData.append('file', file);
            return api.post(`/parts/${displayPart.id}/files`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['parts', displayPart.id] });
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            toast.success('File uploaded successfully');
        },
        onError: (err: any) => {
            toast.error(err?.response?.data?.message || 'Failed to upload file');
        }
    });

    const removeFileMutation = useMutation({
        mutationFn: async (fileId: string) => {
            return api.delete(`/parts/files/${fileId}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['parts', displayPart.id] });
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            toast.success('File removed successfully');
        },
        onError: (err: any) => {
            toast.error(err?.response?.data?.message || 'Failed to remove file');
        }
    });

    const [viewerImage, setViewerImage] = useState<{ url: string; title: string; subtitle?: string } | null>(null);

    const handleSelectSavedFiles = async (selectedDocs: SavedDocument[]) => {
        const toastId = toast.loading(`Attaching ${selectedDocs.length} file(s)...`);
        try {
            await api.patch(`/parts/${displayPart.id}`, {
                attachments: selectedDocs.map(doc => ({
                    filename: doc.filename,
                    url: doc.url,
                    mimeType: doc.mimeType,
                    size: doc.size
                }))
            });
            queryClient.invalidateQueries({ queryKey: ['parts', displayPart.id] });
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            toast.success(`Attached ${selectedDocs.length} file(s)`, { id: toastId });
            setShowSavedFilesModal(false);
        } catch (err: any) {
            toast.error(err.response?.data?.message || 'Failed to attach files', { id: toastId });
        }
    };

    const tabs = [
        { id: 'inventory' as const, label: 'Inventory', icon: Box },
        { id: 'details' as const, label: 'Details', icon: Info },
        ...(isPurchaseHistoryEnabled ? [{ id: 'purchase-history' as const, label: 'Purchase History', icon: History }] : []),
        { id: 'work-orders' as const, label: 'Work Orders', icon: Wrench },
        { id: 'assets' as const, label: 'Assets', icon: Package },
        { id: 'files' as const, label: 'Files', icon: Files },
        { id: 'adjustments' as const, label: 'Adjustments', icon: MapPin },
    ];

    const inventoryLines = displayPart.inventoryLines?.length > 0 
        ? displayPart.inventoryLines.map((line: any) => ({
            ...line,
            location: line.location || displayPart.location,
            area: line.area || displayPart.binLocation
        }))
        : [{
            id: 'legacy',
            location: displayPart.location,
            area: displayPart.binLocation,
            availableQty: displayPart.quantity,
            allocatedQty: displayPart.allocatedQuantity || 0,
            onhandQty: displayPart.quantity,
            minQty: displayPart.minQuantity,
            maxQty: displayPart.maxQuantity,
            barcode: displayPart.barcode,
            cost: displayPart.cost
        }];

    const totalAvailable = inventoryLines.reduce((acc: number, line: any) => acc + Number(line.availableQty ?? displayPart.quantity ?? 0), 0);
    const totalAllocated = inventoryLines.reduce((acc: number, line: any) => acc + Number(line.allocatedQty ?? displayPart.allocatedQuantity ?? 0), 0);
    const totalOnHand = totalAvailable + totalAllocated;
    const unitCost = Number(displayPart.cost || 0);
    const totalValuation = totalOnHand * unitCost;

    const minStock = displayPart.minQuantity !== undefined && displayPart.minQuantity !== null && displayPart.minQuantity !== '' 
        ? Number(displayPart.minQuantity) 
        : null;
    const maxStock = displayPart.maxQuantity !== undefined && displayPart.maxQuantity !== null && displayPart.maxQuantity !== ''
        ? Number(displayPart.maxQuantity)
        : null;

    const getStockHealth = (avail: number, min: number | null) => {
        if (avail <= 0) {
            return {
                label: 'Out of stock',
                variant: 'danger',
                badgeClass: 'bg-rose-50 text-rose-700 border-rose-200/80',
                dotClass: 'bg-rose-500'
            };
        }
        if (min !== null && !isNaN(min) && avail <= min) {
            return {
                label: 'Low stock',
                variant: 'warning',
                badgeClass: 'bg-amber-50 text-amber-700 border-amber-200/80',
                dotClass: 'bg-amber-500'
            };
        }
        return {
            label: 'In stock',
            variant: 'success',
            badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
            dotClass: 'bg-emerald-500'
        };
    };

    const overallStockHealth = getStockHealth(totalAvailable, minStock);

    return (
        <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[1000] flex items-center justify-center p-8"
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="w-full max-w-[1240px] h-full max-h-[900px] bg-[#F8F9FA] rounded-[2.5rem] shadow-[0_32px_120px_-15px_rgba(0,0,0,0.3)] overflow-hidden flex flex-col border border-white/20"
            >
                {/* Immersive Header Hub */}
                <div className="bg-card px-8 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                            {/* Sidebar Split-Pane toggle button icon */}
                            <button className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-muted/50 transition-colors">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/></svg>
                            </button>
                            {/* Back arrow */}
                            <button 
                                onClick={onClose}
                                className="p-2 text-slate-400 hover:text-foreground transition-colors"
                            >
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                            </button>
                        </div>
                        <h2 className="text-[18px] font-bold text-foreground tracking-tight">{displayPart.name}</h2>
                    </div>

                    <div className="flex items-center gap-2 relative">
                        <button 
                            onClick={() => setIsEditModalOpen(true)}
                            className="px-5 py-2 bg-card border border-border rounded-lg hover:bg-muted/50 transition-all font-bold text-[13px] text-foreground/90 shadow-sm"
                        >
                            Edit
                        </button>
                        <button 
                            onClick={() => setIsMenuOpen(!isMenuOpen)}
                            className="p-2 hover:bg-muted/50 border border-border rounded-lg text-muted-foreground hover:text-foreground/90 transition-colors"
                        >
                            <MoreHorizontal className="w-5 h-5" />
                        </button>
                        
                        <AnimatePresence>
                            {isMenuOpen && (
                                <motion.div
                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 5, scale: 1 }}
                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                    className="absolute right-0 top-full mt-2 w-48 bg-card border border-slate-100 rounded-xl shadow-xl py-2 z-50 animate-in fade-in slide-in-from-top-1 duration-100"
                                >
                                    <button
                                        onClick={() => {
                                            setIsMenuOpen(false);
                                            handleDelete();
                                        }}
                                        className="w-full text-left px-4 py-2.5 text-[13px] font-bold text-red-600 hover:bg-red-50 transition-colors flex items-center gap-2"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                        Delete Part
                                    </button>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                </div>

                <div className="flex flex-1 overflow-hidden">
                    {/* Left Main Column */}
                    <div className="flex-1 flex flex-col border-r border-slate-100 overflow-hidden bg-[#F8F9FA]">
                        {/* Tactical Navigation Sub-Header */}
                        <div className="bg-card px-8 flex items-center justify-between shrink-0 border-b border-slate-100">
                            <div className="flex items-center gap-6 h-full">
                                {tabs.map((tab) => (
                                    <button
                                        key={tab.id}
                                        onClick={() => setActiveTab(tab.id as any)}
                                        className={cn(
                                            "py-4 text-[13px] font-bold transition-all relative flex items-center",
                                            activeTab === tab.id 
                                                ? "text-primary" 
                                                : "text-slate-400 hover:text-slate-600"
                                        )}
                                    >
                                        {tab.label}
                                        {activeTab === tab.id && (
                                            <motion.div 
                                                layoutId="activeTab"
                                                className="absolute bottom-0 left-0 right-0 h-[2px] bg-primary"
                                            />
                                        )}
                                    </button>
                                ))}
                            </div>

                            <div className="relative">
                                <button 
                                    onClick={() => setIsQrMenuOpen(!isQrMenuOpen)}
                                    className={cn(
                                        "flex items-center gap-2 px-3 py-2 rounded-lg transition-colors group",
                                        isQrMenuOpen ? "bg-[#E2E8F0] text-foreground" : "text-foreground/90 hover:text-foreground hover:bg-muted"
                                    )}
                                >
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={cn(
                                        isQrMenuOpen ? "text-foreground" : "text-slate-400 group-hover:text-foreground/90"
                                    )}><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
                                    <span className="text-[13px] font-black">QR Code</span>
                                </button>

                                <AnimatePresence>
                                    {isQrMenuOpen && (
                                        <motion.div
                                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                            animate={{ opacity: 1, y: 5, scale: 1 }}
                                            exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                            className="absolute top-full right-0 mt-2 bg-card rounded-2xl shadow-[0_12px_44px_-10px_rgba(0,0,0,0.15)] border border-slate-100 p-8 z-50 flex flex-col items-center w-[260px]"
                                        >
                                            <div className="mb-6 bg-card p-1">
                                                 <QRCodeSVG value={displayPart.barcode || displayPart.id || 'N/A'} size={140} level="H" />
                                            </div>
                                            <p className="text-[14px] font-medium text-muted-foreground text-center leading-relaxed">
                                                Scan this QR code with the {companyName} app.
                                            </p>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        </div>

                        {/* View Engine Content Area */}
                        <div className="flex-1 overflow-y-auto custom-scrollbar p-6">
                            <AnimatePresence mode="wait">
                                {activeTab === 'inventory' && (
                                    <motion.div 
                                        key="inventory"
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -10 }}
                                        className="space-y-6"
                                    >
                                        {/* Top KPI Metrics Overview */}
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                                            {/* 1. Available Stock */}
                                            <div className="bg-card p-4 rounded-2xl border border-border/80 shadow-xs flex flex-col justify-between">
                                                <div className="flex items-center justify-between text-muted-foreground">
                                                    <span className="text-[11px] font-black uppercase tracking-wider">Available Stock</span>
                                                    <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                                                        <Box className="w-4 h-4" />
                                                    </div>
                                                </div>
                                                <div className="mt-3 flex items-baseline gap-1.5">
                                                    <span className="text-2xl font-black text-foreground tracking-tight">
                                                        {totalAvailable.toFixed(2)}
                                                    </span>
                                                    <span className="text-[11px] font-bold text-muted-foreground">units</span>
                                                </div>
                                                <div className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                                                    <span className={cn("w-1.5 h-1.5 rounded-full", overallStockHealth.dotClass)} />
                                                    <span className={cn("font-bold", overallStockHealth.label === 'Out of stock' ? "text-rose-600" : overallStockHealth.label === 'Low stock' ? "text-amber-600" : "text-emerald-600")}>
                                                        {overallStockHealth.label}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* 2. Allocated / Reserved */}
                                            <div className="bg-card p-4 rounded-2xl border border-border/80 shadow-xs flex flex-col justify-between">
                                                <div className="flex items-center justify-between text-muted-foreground">
                                                    <span className="text-[11px] font-black uppercase tracking-wider">Allocated Qty</span>
                                                    <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center">
                                                        <Layers className="w-4 h-4" />
                                                    </div>
                                                </div>
                                                <div className="mt-3 flex items-baseline gap-1.5">
                                                    <span className="text-2xl font-black text-foreground tracking-tight">
                                                        {totalAllocated.toFixed(2)}
                                                    </span>
                                                    <span className="text-[11px] font-bold text-muted-foreground">units</span>
                                                </div>
                                                <span className="mt-1 text-[11px] font-medium text-muted-foreground">
                                                    Reserved for active WOs
                                                </span>
                                            </div>

                                            {/* 3. Physical On Hand */}
                                            <div className="bg-card p-4 rounded-2xl border border-border/80 shadow-xs flex flex-col justify-between">
                                                <div className="flex items-center justify-between text-muted-foreground">
                                                    <span className="text-[11px] font-black uppercase tracking-wider">Total On Hand</span>
                                                    <div className="w-7 h-7 rounded-lg bg-slate-500/10 text-slate-700 flex items-center justify-center">
                                                        <Package className="w-4 h-4" />
                                                    </div>
                                                </div>
                                                <div className="mt-3 flex items-baseline gap-1.5">
                                                    <span className="text-2xl font-black text-foreground tracking-tight">
                                                        {totalOnHand.toFixed(2)}
                                                    </span>
                                                    <span className="text-[11px] font-bold text-muted-foreground">units</span>
                                                </div>
                                                <span className="mt-1 text-[11px] font-medium text-muted-foreground">
                                                    Physical storeroom count
                                                </span>
                                            </div>

                                            {/* 4. Total Valuation */}
                                            <div className="bg-card p-4 rounded-2xl border border-border/80 shadow-xs flex flex-col justify-between">
                                                <div className="flex items-center justify-between text-muted-foreground">
                                                    <span className="text-[11px] font-black uppercase tracking-wider">Total Valuation</span>
                                                    <div className="w-7 h-7 rounded-lg bg-violet-500/10 text-violet-600 flex items-center justify-center">
                                                        <IndianRupee className="w-4 h-4" />
                                                    </div>
                                                </div>
                                                <div className="mt-3 flex items-baseline gap-1.5">
                                                    <span className="text-2xl font-black text-foreground tracking-tight">
                                                        {formatCurrency(totalValuation)}
                                                    </span>
                                                </div>
                                                <span className="mt-1 text-[11px] font-medium text-muted-foreground">
                                                    @ {formatCurrency(unitCost)} / unit
                                                </span>
                                            </div>
                                        </div>

                                        {/* Stock Level Alert Banner */}
                                        {totalAvailable <= 0 ? (
                                            <div className="bg-rose-50/80 border border-rose-200 rounded-2xl p-4 flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                                                        <AlertTriangle className="w-5 h-5" />
                                                    </div>
                                                    <div>
                                                        <h4 className="text-[13px] font-bold text-rose-950">Out of Stock Alert</h4>
                                                        <p className="text-[12px] font-medium text-rose-700">
                                                            This item is depleted (0.00 available). Minimum threshold is {minStock !== null ? `${minStock} units` : 'not set'}.
                                                        </p>
                                                    </div>
                                                </div>
                                                <button
                                                    onClick={() => setShowAdjustModal(true)}
                                                    className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[12px] font-bold transition-all shadow-xs shrink-0"
                                                >
                                                    Replenish Stock
                                                </button>
                                            </div>
                                        ) : minStock !== null && totalAvailable <= minStock ? (
                                            <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                                                        <AlertTriangle className="w-5 h-5" />
                                                    </div>
                                                    <div>
                                                        <h4 className="text-[13px] font-bold text-amber-950">Low Stock Notice</h4>
                                                        <p className="text-[12px] font-medium text-amber-700">
                                                            Available count ({totalAvailable.toFixed(2)}) is at or below the reorder threshold ({minStock} units).
                                                        </p>
                                                    </div>
                                                </div>
                                                <button
                                                    onClick={() => setShowAdjustModal(true)}
                                                    className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-[12px] font-bold transition-all shadow-xs shrink-0"
                                                >
                                                    Adjust / Restock
                                                </button>
                                            </div>
                                        ) : null}

                                        {/* Table Controls & Section Header */}
                                        <div className="flex items-center justify-between pt-1">
                                            <div className="flex items-center gap-3">
                                                <h3 className="text-[15px] font-bold text-foreground">Storeroom Inventory Lines</h3>
                                                <span className="px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground text-[11px] font-black uppercase tracking-wider">
                                                    {inventoryLines.length} {inventoryLines.length === 1 ? 'Location' : 'Locations'}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button 
                                                    onClick={() => setShowAddLine(true)}
                                                    className="px-4 py-2 bg-card border border-border rounded-xl text-[12px] font-bold text-foreground hover:bg-muted/50 transition-all shadow-xs flex items-center gap-1.5"
                                                >
                                                    <Plus className="w-4 h-4 text-primary" />
                                                    Add Inventory Line
                                                </button>
                                                <button 
                                                    onClick={() => setShowAdjustModal(true)}
                                                    className="px-4 py-2 bg-primary text-primary-foreground rounded-xl text-[12px] font-bold hover:bg-primary/90 transition-all shadow-xs flex items-center gap-1.5"
                                                >
                                                    <SlidersHorizontal className="w-4 h-4" />
                                                    Adjust Stock
                                                </button>
                                            </div>
                                        </div>

                                        {/* Inventory Lines Table */}
                                        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
                                            <div className="overflow-x-auto custom-scrollbar">
                                                <table className="w-full text-left border-collapse min-w-[860px]">
                                                    <thead>
                                                        <tr className="bg-muted/40 border-b border-border/70 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                                                            <th className="py-3 px-5 text-left">Location / Storeroom</th>
                                                            <th className="py-3 px-4 text-left">Bin / Shelf</th>
                                                            <th className="py-3 px-4 text-left">Stock Status</th>
                                                            <th className="py-3 px-4 text-right">Available</th>
                                                            <th className="py-3 px-4 text-right">Allocated</th>
                                                            <th className="py-3 px-4 text-right">On Hand</th>
                                                            <th className="py-3 px-4 text-center">Min / Max</th>
                                                            <th className="py-3 px-4 text-center">Barcode</th>
                                                            <th className="py-3 px-5 text-right">Unit Cost</th>
                                                            <th className="py-3 px-4 text-center w-16">Actions</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-border/60 bg-card text-[13px]">
                                                        {inventoryLines.map((line: any, lIdx: number) => {
                                                            const available = Number(line.availableQty ?? displayPart.quantity ?? 0);
                                                            const allocated = Number(line.allocatedQty ?? displayPart.allocatedQuantity ?? 0);
                                                            const onHand = available + allocated;
                                                            const rowMin = line.minQty !== undefined && line.minQty !== null && line.minQty !== '' ? Number(line.minQty) : minStock;
                                                            const rowMax = line.maxQty !== undefined && line.maxQty !== null && line.maxQty !== '' ? Number(line.maxQty) : maxStock;
                                                            const cost = Number(line.cost || displayPart.cost || 0);
                                                            const barcode = line.barcode || displayPart.barcode || '—';
                                                            const rowHealth = getStockHealth(available, rowMin);

                                                            return (
                                                                <tr key={line.id || `line-${lIdx}`} className="hover:bg-muted/30 transition-colors group">
                                                                    {/* Location */}
                                                                    <td className="py-3.5 px-5 font-bold text-foreground">
                                                                        <div className="flex items-center gap-2">
                                                                            <MapPin className="w-4 h-4 text-muted-foreground shrink-0" />
                                                                            <span className="truncate max-w-[180px]">
                                                                                {line.location?.name || displayPart.location?.name || 'Unassigned'}
                                                                            </span>
                                                                        </div>
                                                                    </td>

                                                                    {/* Area / Bin */}
                                                                    <td className="py-3.5 px-4 font-mono text-[12px] text-muted-foreground font-semibold">
                                                                        <span className="px-2 py-0.5 rounded bg-muted/60 border border-border/60">
                                                                            {line.area || displayPart.binLocation || '—'}
                                                                        </span>
                                                                    </td>

                                                                    {/* Stock Health Status */}
                                                                    <td className="py-3.5 px-4">
                                                                        <span className={cn(
                                                                            "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border",
                                                                            rowHealth.badgeClass
                                                                        )}>
                                                                            <span className={cn("w-1.5 h-1.5 rounded-full", rowHealth.dotClass)} />
                                                                            {rowHealth.label}
                                                                        </span>
                                                                    </td>

                                                                    {/* Available Qty */}
                                                                    <td className="py-3.5 px-4 text-right font-black text-foreground">
                                                                        {available.toFixed(2)}
                                                                    </td>

                                                                    {/* Allocated Qty */}
                                                                    <td className="py-3.5 px-4 text-right font-medium text-muted-foreground">
                                                                        {allocated.toFixed(2)}
                                                                    </td>

                                                                    {/* On Hand Qty */}
                                                                    <td className="py-3.5 px-4 text-right font-black text-foreground">
                                                                        {onHand.toFixed(2)}
                                                                    </td>

                                                                    {/* Min / Max */}
                                                                    <td className="py-3.5 px-4 text-center font-medium text-muted-foreground">
                                                                        <span className={cn(rowMin !== null && available <= rowMin ? "text-amber-600 font-bold" : "")}>
                                                                            {rowMin !== null ? rowMin : '—'}
                                                                        </span>
                                                                        <span className="text-border mx-1">/</span>
                                                                        <span>{rowMax !== null ? rowMax : '—'}</span>
                                                                    </td>

                                                                    {/* Barcode */}
                                                                    <td className="py-3.5 px-4 text-center font-mono text-[12px] text-muted-foreground">
                                                                        {barcode !== '—' ? (
                                                                            <span 
                                                                                className="inline-flex items-center gap-1 hover:text-primary transition-colors cursor-pointer"
                                                                                onClick={() => setIsQrMenuOpen(true)}
                                                                                title="View Barcode / QR"
                                                                            >
                                                                                <Barcode className="w-3.5 h-3.5 text-slate-400" />
                                                                                {barcode}
                                                                            </span>
                                                                        ) : '—'}
                                                                    </td>

                                                                    {/* Cost */}
                                                                    <td className="py-3.5 px-5 text-right font-bold text-foreground">
                                                                        {formatCurrency(cost)}
                                                                    </td>

                                                                    {/* Actions */}
                                                                    <td className="py-3.5 px-4 text-center">
                                                                        <div className="flex items-center justify-center gap-1">
                                                                            <button 
                                                                                onClick={() => setShowAdjustModal(true)}
                                                                                title="Adjust Stock"
                                                                                className="p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                                                                            >
                                                                                <SlidersHorizontal className="w-4 h-4" />
                                                                            </button>
                                                                        </div>
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    </motion.div>
                                )}

                        {activeTab === 'details' && (
                            <motion.div 
                                key="details"
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                className="space-y-6 pt-2"
                            >
                                {/* Group 1: Details */}
                                <div className="bg-card rounded-2xl border border-slate-100 shadow-sm p-8">
                                    <h3 className="text-[15px] font-black text-foreground mb-6">Details</h3>
                                    <div className="space-y-0">
                                        {[
                                            { label: 'Name', value: displayPart.name },
                                            { label: 'Part Number', value: displayPart.partNumber || '—' },
                                            { label: 'Storeroom / Location', value: displayPart.location?.name || '—' },
                                            { label: 'Bin / Shelf Coordinate', value: displayPart.binLocation || '—' },
                                            { label: 'Description', value: displayPart.description || 'None' },
                                            { label: 'Category', value: displayPart.categoryRef?.name || displayPart.category || 'None' },
                                            { label: 'Cost', value: displayPart.cost ? `$${Number(displayPart.cost).toFixed(2)}` : 'None' },
                                            ...(isPurchaseHistoryEnabled && purchaseHistoryData?.averageCost ? [
                                                { label: 'Average Purchase Cost', value: `$${Number(purchaseHistoryData.averageCost).toFixed(2)}` }
                                            ] : []),
                                            { label: 'Barcode', value: displayPart.barcode || 'None' },
                                        ].map((item, i) => (
                                            <div key={i} className="py-4 border-t border-slate-100 flex items-center">
                                                <span className="w-48 text-[13px] font-medium text-slate-400 shrink-0">{item.label}</span>
                                                <span className="text-[13px] font-medium text-foreground/90 leading-relaxed">{item.value}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Group 2: More Information */}
                                <div className="bg-card rounded-2xl border border-slate-100 shadow-sm p-8">
                                    <h3 className="text-[15px] font-black text-foreground mb-6">More Information</h3>
                                    <div className="space-y-0">
                                        {[
                                            { label: 'Vendors', value: displayPart.vendor?.name || 'None' },
                                            { label: 'Customers', value: displayPart.customer?.name || 'None' },
                                            { label: 'Additional Info', value: displayPart.additionalInfo || 'None' },
                                        ].map((item, i) => (
                                            <div key={i} className="py-4 border-t border-slate-100 flex items-center">
                                                <span className="w-48 text-[13px] font-medium text-slate-400 shrink-0">{item.label}</span>
                                                <span className="text-[13px] font-medium text-foreground/90 leading-relaxed">{item.value}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Group 3: Custom Fields */}
                                {customFields.length > 0 && (
                                    <div className="bg-card rounded-2xl border border-slate-100 shadow-sm p-8">
                                        <h3 className="text-[15px] font-black text-foreground mb-6">Custom Fields</h3>
                                        <div className="space-y-0">
                                            {customFields.map((field: any, i: number) => {
                                                const val = (displayPart.customFields as any)?.[field.label];
                                                const hasVal = val !== undefined && val !== null && val !== '';
                                                return (
                                                    <div key={field.id || i} className="py-4 border-t border-slate-100 flex items-center">
                                                        <span className="w-48 text-[13px] font-medium text-slate-400 shrink-0">{field.label}</span>
                                                        <span className={cn("text-[13px] font-medium leading-relaxed", hasVal ? "text-foreground/90 font-semibold" : "text-slate-400 italic")}>
                                                            {hasVal ? String(val) : '—'}
                                                        </span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </motion.div>
                        )}

                        {activeTab === 'purchase-history' && (
                            <motion.div 
                                key="purchase-history"
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                className="space-y-6 pt-2"
                            >
                                {/* KPI Cards */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="bg-card p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
                                        <span className="text-[13px] font-bold text-slate-400 uppercase tracking-wider">Average Purchase Cost</span>
                                        <span className="text-[28px] font-black text-slate-800 mt-2">
                                            {purchaseHistoryData?.averageCost 
                                                ? `$${Number(purchaseHistoryData.averageCost).toFixed(2)}` 
                                                : 'N/A'}
                                        </span>
                                        <p className="text-[12px] text-slate-400 mt-2 leading-relaxed">
                                            Calculated dynamically based on historical received purchase orders.
                                        </p>
                                    </div>
                                    <div className="bg-card p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between">
                                        <span className="text-[13px] font-bold text-slate-400 uppercase tracking-wider">Total Purchases</span>
                                        <span className="text-[28px] font-black text-slate-800 mt-2">
                                            {purchaseHistoryData?.history?.length || 0} Orders
                                        </span>
                                        <p className="text-[12px] text-slate-400 mt-2 leading-relaxed">
                                            Total volume of orders processed.
                                        </p>
                                    </div>
                                </div>

                                {/* Purchase History Table */}
                                <div className="bg-card border border-border rounded-[2rem] overflow-hidden shadow-sm">
                                    <div className="overflow-x-auto custom-scrollbar">
                                        <table className="w-full text-left border-separate" style={{ borderSpacing: 0 }}>
                                            <thead>
                                                <tr className="bg-slate-50/40 border-b border-slate-100">
                                                    <th className="py-5 px-8 text-[14px] font-extrabold text-foreground/90 border-b border-slate-100">PO Number</th>
                                                    <th className="py-5 px-4 text-[14px] font-extrabold text-foreground/90 border-b border-slate-100">Date Received</th>
                                                    <th className="py-5 px-4 text-[14px] font-extrabold text-foreground/90 border-b border-slate-100">Vendor</th>
                                                    <th className="py-5 px-4 text-[14px] font-extrabold text-foreground/90 text-center border-b border-slate-100">Quantity</th>
                                                    <th className="py-5 px-4 text-[14px] font-extrabold text-foreground/90 text-right border-b border-slate-100">Unit Cost</th>
                                                    <th className="py-5 px-8 text-[14px] font-extrabold text-foreground/90 text-right border-b border-slate-100">Total Cost</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {purchaseHistoryData?.history && purchaseHistoryData.history.length > 0 ? (
                                                    purchaseHistoryData.history.map((record: any) => (
                                                        <tr key={record.id} className="hover:bg-slate-50/40 transition-colors">
                                                            <td className="py-4 px-8 text-[13px] font-bold text-foreground border-b border-slate-100">
                                                                #{record.poNumber}
                                                            </td>
                                                            <td className="py-4 px-4 text-[13px] font-medium text-muted-foreground border-b border-slate-100">
                                                                {format(new Date(record.date), 'MMM dd, yyyy')}
                                                            </td>
                                                            <td className="py-4 px-4 text-[13px] font-bold text-foreground/90 border-b border-slate-100">
                                                                {record.vendorName}
                                                            </td>
                                                            <td className="py-4 px-4 text-[13px] font-black text-slate-800 text-center border-b border-slate-100">
                                                                {record.quantity}
                                                            </td>
                                                            <td className="py-4 px-4 text-[13px] font-bold text-foreground/90 text-right border-b border-slate-100">
                                                                {formatCurrency(record.unitCost)}
                                                            </td>
                                                            <td className="py-4 px-8 text-[13px] font-black text-slate-800 text-right border-b border-slate-100">
                                                                {formatCurrency(record.total)}
                                                            </td>
                                                        </tr>
                                                    ))
                                                ) : (
                                                    <tr>
                                                        <td colSpan={6} className="py-12 text-center text-[14px] font-medium text-slate-400">
                                                            No purchase history records found.
                                                        </td>
                                                    </tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </motion.div>
                        )}

                        {activeTab === 'work-orders' && (
                            <motion.div 
                                key="work-orders"
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                className="h-full flex flex-col relative"
                            >
                                <div className="p-2">
                                    <div className="relative inline-block">
                                        <button 
                                            onClick={() => setIsWoLineSelectorOpen(!isWoLineSelectorOpen)}
                                            className="h-9 px-4 flex items-center gap-4 bg-card border border-border rounded-lg text-[13px] font-bold text-foreground/90 hover:border-slate-300 transition-all shadow-sm"
                                        >
                                            <span className="text-foreground font-bold">Location / Line:</span> 
                                            <span className="font-medium text-muted-foreground w-24 text-left truncate">
                                                {selectedWoLineId 
                                                    ? (inventoryLines.find((l:any) => l.id === selectedWoLineId)?.location?.name || inventoryLines.find((l:any) => l.id === selectedWoLineId)?.area || 'Selected')
                                                    : 'All Locations'}
                                            </span>
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-slate-400 ml-2"><path d="m6 9 6 6 6-6"/></svg>
                                        </button>
                                        
                                        <AnimatePresence>
                                            {isWoLineSelectorOpen && (
                                                <motion.div
                                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                                    animate={{ opacity: 1, y: 5, scale: 1 }}
                                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                                    className="absolute top-full left-0 w-[240px] bg-card rounded-xl shadow-[0_12px_44px_-10px_rgba(0,0,0,0.15)] border border-slate-100 z-50 p-2 mt-1"
                                                >
                                                    <div className="relative mb-2">
                                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                                        <input 
                                                            type="text"
                                                            placeholder="Search"
                                                            value={woLineSearchQuery}
                                                            onChange={(e) => setWoLineSearchQuery(e.target.value)}
                                                            className="w-full h-9 pl-9 pr-3 bg-muted/40 border border-border rounded-lg text-[13px] font-medium text-foreground focus:outline-none focus:border-primary/80 transition-all placeholder:text-slate-400"
                                                        />
                                                    </div>
                                                    <div className="space-y-1 max-h-48 overflow-y-auto custom-scrollbar">
                                                        {[
                                                            { id: null, name: 'All Locations' },
                                                            ...inventoryLines
                                                                .filter((l: any) => l.location?.name || l.area)
                                                                .map((l: any) => ({ id: l.id, name: [l.location?.name, l.area].filter(Boolean).join(' - ') }))
                                                        ]
                                                            .filter(opt => !woLineSearchQuery || opt.name.toLowerCase().includes(woLineSearchQuery.toLowerCase()))
                                                            .map((opt, optIdx) => (
                                                            <button
                                                                key={opt.id || `loc-opt-${optIdx}`}
                                                                onClick={() => {
                                                                    setSelectedWoLineId(opt.id);
                                                                    setIsWoLineSelectorOpen(false);
                                                                }}
                                                                className="w-full flex items-center justify-between px-3 py-2 hover:bg-muted/50 rounded-lg text-left group cursor-pointer"
                                                            >
                                                                <span className="text-[13px] font-bold text-foreground/90">{opt.name}</span>
                                                                {(selectedWoLineId === opt.id || (!selectedWoLineId && !opt.id)) && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-primary"><path d="M20 6 9 17l-5-5"/></svg>}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                </div>

                                {displayPart.workOrderParts && displayPart.workOrderParts.length > 0 ? (
                                    <div className="p-4 space-y-3">
                                        {displayPart.workOrderParts
                                            .filter((wop: any) => !selectedWoLineId || wop.inventoryLineId === selectedWoLineId)
                                            .map((wop: any) => (
                                                <div key={wop.id} className="bg-card border border-border rounded-xl p-4 flex items-center justify-between shadow-2xs">
                                                    <div>
                                                        <div className="text-[13px] font-bold text-foreground">
                                                            {wop.workOrder?.title || `Work Order #${wop.workOrder?.id?.slice(0, 8) || ''}`}
                                                        </div>
                                                        <div className="text-[11px] text-muted-foreground">
                                                            Status: {wop.workOrder?.status || 'OPEN'} • Qty Used: {wop.quantity || 1}
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                    </div>
                                ) : (
                                    <div className="flex-1 flex flex-col items-center justify-center -mt-20">
                                        <p className="text-[13px] font-bold text-foreground/90">No work orders with this part yet</p>
                                    </div>
                                )}
                            </motion.div>
                        )}

                        {activeTab === 'assets' && (
                            <motion.div 
                                key="assets"
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                className="h-full flex flex-col pt-2"
                            >
                                {displayPart.assetParts?.length > 0 ? (
                                    <div className="space-y-4 px-2">
                                        <div className="flex items-center justify-between">
                                            <h3 className="text-[14px] font-black text-foreground">Linked Assets</h3>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            {displayPart.assetParts.map((ap: any) => (
                                                <div key={ap.id || ap.asset.id} className="bg-card border border-border rounded-2xl p-6 flex items-start gap-4 hover:border-slate-300 transition-colors shadow-[0_4px_24px_-8px_rgba(0,0,0,0.05)]">
                                                    <div className="w-12 h-12 rounded-xl bg-muted/50 border border-slate-100 flex flex-col items-center justify-center shrink-0">
                                                        <Package className="w-5 h-5 text-slate-400" />
                                                    </div>
                                                    <div className="flex-1 space-y-1">
                                                        <h4 className="text-[14px] font-black text-foreground line-clamp-1">{ap.asset.name}</h4>
                                                        {ap.asset.location && (
                                                            <div className="flex items-center gap-1.5 text-muted-foreground">
                                                                <MapPin className="w-3.5 h-3.5" />
                                                                <span className="text-[12px] font-bold truncate">{ap.asset.location.name}</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                    <button className="p-2 border border-border rounded-lg text-slate-400 hover:text-foreground hover:bg-muted/50 transition-colors mt-0.5">
                                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
                                        <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center mb-6">
                                            <Package className="w-8 h-8 text-slate-400" />
                                        </div>
                                        <h3 className="text-[15px] font-black text-foreground mb-2">No Assets Linked</h3>
                                        <p className="text-[13px] font-medium text-muted-foreground max-w-[250px]">
                                            This part is not linked to any asset yet. Edit the part to map it to equipment.
                                        </p>
                                    </div>
                                )}
                            </motion.div>
                        )}

                        {activeTab === 'files' && (
                            <motion.div 
                                key="files"
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                className="h-full flex flex-col space-y-6 pt-2"
                            >
                                <div className="flex items-center justify-between pb-6 border-b border-slate-100 px-2">
                                    <span className="text-[13px] font-bold text-foreground/90">{displayPart.attachments?.length || 0} Files</span>
                                    <button 
                                        onClick={() => setShowSavedFilesModal(true)}
                                        className="px-4 py-2 bg-card border border-border rounded-lg text-[13px] font-bold text-foreground/90 hover:bg-muted/50 transition-all shadow-sm"
                                    >
                                        Add from Saved Files
                                    </button>
                                </div>

                                <div className="mx-2">
                                    <div 
                                        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingFilesTab(true); }}
                                        onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingFilesTab(false); }}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setIsDraggingFilesTab(false);
                                            if (e.dataTransfer.files?.[0]) {
                                                uploadFileMutation.mutate(e.dataTransfer.files[0]);
                                            }
                                        }}
                                        className={cn(
                                            "border border-dashed rounded-[12px] py-5 flex items-center justify-center transition-all",
                                            isDraggingFilesTab ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "border-slate-300 bg-card"
                                        )}
                                    >
                                        <div className="flex items-center gap-3">
                                            <button 
                                                onClick={() => fileInputRef.current?.click()}
                                                disabled={uploadFileMutation.isPending}
                                                className="px-6 py-2 bg-card shadow-sm border border-border text-foreground/90 font-bold text-[13px] hover:bg-muted/50 transition-colors rounded-lg flex items-center gap-2"
                                            >
                                                {uploadFileMutation.isPending && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
                                                Upload
                                            </button>
                                            <span className="text-[13px] text-slate-400 font-medium">or Drop Files</span>
                                        </div>
                                    </div>
                                    <p className="text-[12px] text-slate-400 mt-2 font-bold">Max: 200MB · Videos up to 150MB</p>
                                </div>
                                <input 
                                    type="file" 
                                    ref={fileInputRef} 
                                    onChange={(e) => {
                                        if (e.target.files?.[0]) uploadFileMutation.mutate(e.target.files[0]);
                                    }} 
                                    className="hidden" 
                                />

                                {displayPart.attachments?.length > 0 ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 px-2">
                                        {displayPart.attachments.map((file: any) => {
                                            const isImg = file.mimeType?.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(file.url || file.filename);
                                            const displayName = file.filename || file.name || 'Document';
                                            return (
                                                <div key={file.id} className="bg-card border border-border rounded-xl p-4 flex items-center justify-between shadow-sm">
                                                    <div className="flex items-center gap-3 overflow-hidden">
                                                        {isImg ? (
                                                            <div 
                                                                onClick={() => setViewerImage({ url: getAssetImageUrl(file.url)!, title: displayName })}
                                                                className="w-10 h-10 rounded-lg border border-slate-200 overflow-hidden shrink-0 cursor-pointer hover:ring-2 hover:ring-primary/40 transition-all bg-slate-100 flex items-center justify-center relative group/img"
                                                                title="Click to view full image"
                                                            >
                                                                <img 
                                                                    src={getAssetImageUrl(file.url)!} 
                                                                    alt={displayName} 
                                                                    className="w-full h-full object-cover group-hover/img:scale-110 transition-transform"
                                                                />
                                                            </div>
                                                        ) : (
                                                            <div className="w-10 h-10 rounded-lg bg-blue-50 text-primary flex items-center justify-center shrink-0">
                                                                <FileText className="w-5 h-5" />
                                                            </div>
                                                        )}
                                                        <div className="flex flex-col min-w-0">
                                                            <span className="text-[13px] font-bold text-foreground truncate max-w-[180px]">{displayName}</span>
                                                            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">{file.size ? (file.size / 1024 / 1024).toFixed(2) : '0.00'} MB</span>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                        <a 
                                                            href={getAssetImageUrl(file.url)!} 
                                                            target="_blank" 
                                                            rel="noreferrer"
                                                            className="p-1.5 text-slate-500 hover:text-primary hover:bg-slate-50 rounded-lg transition-colors"
                                                            title="Open file"
                                                        >
                                                            <ExternalLink className="w-4 h-4" />
                                                        </a>
                                                        <button 
                                                            onClick={() => removeFileMutation.mutate(file.id)}
                                                            className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                                            title="Delete file"
                                                        >
                                                            <X className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="flex-1 flex flex-col items-center justify-center py-20 -mt-8">
                                        <p className="text-[13px] font-bold text-foreground/90">No files added yet</p>
                                    </div>
                                )}
                            </motion.div>
                        )}
                        {activeTab === 'adjustments' && (
                            <motion.div 
                                key="adjustments"
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                className="h-full flex flex-col relative pt-2"
                            >
                                <div className="p-2 flex items-center justify-between pb-6 border-b border-slate-100">
                                    <div className="flex items-center gap-4">
                                        <History className="w-5 h-5 text-slate-400" />
                                        <span className="text-[14px] font-bold text-foreground">
                                            {transactions?.length || 0} Adjustments Logged
                                        </span>
                                    </div>
                                    <button 
                                        onClick={() => {
                                            setAdjustFormData({
                                                quantity: 1,
                                                type: 'RESTOCK',
                                                direction: 'add',
                                                notes: ''
                                            });
                                            setShowAdjustModal(true);
                                        }}
                                        className="px-6 py-2.5 bg-primary hover:bg-primary text-white rounded-xl text-[12px] font-bold transition-all shadow-md shadow-primary/20 flex items-center gap-2"
                                    >
                                        <Plus className="w-4 h-4" />
                                        Adjust Stock
                                    </button>
                                </div>

                                <div className="flex-1 overflow-y-auto custom-scrollbar pt-4">
                                    {isTxLoading ? (
                                        <div className="flex flex-col items-center justify-center py-20 gap-4">
                                            <div className="w-8 h-8 border-4 border-border border-t-blue-500 rounded-full animate-spin" />
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Loading Adjustments...</p>
                                        </div>
                                    ) : !transactions || transactions.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center py-20 text-center">
                                            <div className="w-16 h-16 rounded-full bg-muted/50 border border-slate-100 flex items-center justify-center mb-4 text-slate-400">
                                                <History className="w-6 h-6" />
                                            </div>
                                            <p className="text-[14px] font-black text-slate-950 mb-1">No manual adjustments yet</p>
                                            <p className="text-[12px] text-slate-400 max-w-[280px] mx-auto leading-relaxed">
                                                Perform a stock adjustment to track increases, consumption, audits, or shrinkage.
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
                                            <div className="overflow-x-auto custom-scrollbar">
                                                <table className="w-full text-left border-separate" style={{ borderSpacing: 0 }}>
                                                    <thead>
                                                        <tr className="bg-slate-50/40 border-b border-slate-100">
                                                            <th className="py-4 px-6 text-[13px] font-extrabold text-foreground/90 border-b border-slate-100">Date</th>
                                                            <th className="py-4 px-6 text-[13px] font-extrabold text-foreground/90 border-b border-slate-100">Type</th>
                                                            <th className="py-4 px-6 text-[13px] font-extrabold text-foreground/90 text-center border-b border-slate-100">Adjustment</th>
                                                            <th className="py-4 px-6 text-[13px] font-extrabold text-foreground/90 border-b border-slate-100">Adjusted By</th>
                                                            <th className="py-4 px-6 text-[13px] font-extrabold text-foreground/90 border-b border-slate-100">Notes</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100 bg-card">
                                                        {transactions.map((tx: any) => {
                                                            const isPositive = tx.quantity > 0;
                                                            const qtyFormatted = `${isPositive ? '+' : ''}${tx.quantity}`;
                                                            const typeStyles: Record<string, string> = {
                                                                RESTOCK: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
                                                                CONSUME: 'bg-amber-50 text-amber-700 border border-amber-100',
                                                                RETURN: 'bg-blue-50 text-primary/90 border border-blue-100',
                                                                AUDIT: 'bg-muted/50 text-foreground/90 border border-slate-100',
                                                                SHRINKAGE: 'bg-rose-50 text-rose-700 border border-rose-100',
                                                            };
                                                            const userDisplayName = tx.user?.user 
                                                                ? `${tx.user.user.firstName || ''} ${tx.user.user.lastName || ''}`.trim() || tx.user.user.name || tx.user.user.email
                                                                : 'System';

                                                            return (
                                                                <tr key={tx.id} className="hover:bg-slate-50/30 transition-colors">
                                                                    <td className="py-4 px-6 text-[13px] text-muted-foreground font-semibold">
                                                                        {format(new Date(tx.createdAt), 'MMM d, yyyy h:mm a')}
                                                                    </td>
                                                                    <td className="py-4 px-6">
                                                                        <span className={cn(
                                                                            "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider",
                                                                            typeStyles[tx.type] || 'bg-muted text-foreground/90 border border-border'
                                                                        )}>
                                                                            {tx.type}
                                                                        </span>
                                                                    </td>
                                                                    <td className={cn(
                                                                        "py-4 px-6 text-center text-[13px] font-black",
                                                                        isPositive ? 'text-emerald-600' : 'text-rose-600'
                                                                    )}>
                                                                        {qtyFormatted}
                                                                    </td>
                                                                    <td className="py-4 px-6 text-[13px] text-foreground/90 font-bold">
                                                                        {userDisplayName}
                                                                    </td>
                                                                    <td className="py-4 px-6 text-[13px] text-muted-foreground font-medium max-w-[240px] truncate" title={tx.notes || ''}>
                                                                        {tx.notes || '—'}
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        )}

                        {/* Standby View for other tabs */}
                        {!['inventory', 'details', 'purchase-history', 'work-orders', 'assets', 'files', 'adjustments'].includes(activeTab) && (
                            <motion.div 
                                key="standby"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="h-full flex flex-col items-center justify-center p-20 text-center opacity-40"
                            >
                                <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center mb-4">
                                    <Box className="w-8 h-8 text-slate-400" />
                                </div>
                                <h3 className="text-[12px] font-bold text-foreground mb-1">{activeTab.toUpperCase()}</h3>
                                <p className="text-xs text-muted-foreground">No additional information available for this tab.</p>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            {/* Right Side Column */}
            {!['adjustments'].includes(activeTab) && (
                <div className="w-[300px] bg-card flex flex-col shrink-0 overflow-y-auto custom-scrollbar border-l border-slate-100">
                    <div className="p-6 space-y-6">
                        {/* Quick Actions Panel */}
                        <div>
                            <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground mb-3">Quick Actions</h3>
                            <div className="space-y-2">
                                <button
                                    onClick={() => setShowAdjustModal(true)}
                                    className="w-full flex items-center justify-between px-3.5 py-2.5 bg-primary text-primary-foreground rounded-xl font-bold text-[13px] hover:bg-primary/95 transition-all shadow-xs group"
                                >
                                    <span className="flex items-center gap-2">
                                        <SlidersHorizontal className="w-4 h-4" />
                                        Adjust Stock
                                    </span>
                                    <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded font-mono font-semibold">+/-</span>
                                </button>
                                {onIssuePO ? (
                                    <button
                                        onClick={() => onIssuePO(displayPart)}
                                        className="w-full flex items-center gap-2 px-3.5 py-2.5 bg-muted/50 hover:bg-muted text-foreground border border-border/70 rounded-xl font-bold text-[13px] transition-all"
                                    >
                                        <Package className="w-4 h-4 text-muted-foreground" />
                                        Create PO / Restock
                                    </button>
                                ) : (
                                    <button
                                        onClick={() => {
                                            setAdjustFormData({ ...adjustFormData, direction: 'add', type: 'RESTOCK' });
                                            setShowAdjustModal(true);
                                        }}
                                        className="w-full flex items-center gap-2 px-3.5 py-2.5 bg-muted/50 hover:bg-muted text-foreground border border-border/70 rounded-xl font-bold text-[13px] transition-all"
                                    >
                                        <ArrowUpRight className="w-4 h-4 text-emerald-600" />
                                        Receive Restock
                                    </button>
                                )}
                                <button
                                    onClick={() => setIsQrMenuOpen(true)}
                                    className="w-full flex items-center gap-2 px-3.5 py-2.5 bg-muted/50 hover:bg-muted text-foreground border border-border/70 rounded-xl font-bold text-[13px] transition-all"
                                >
                                    <Barcode className="w-4 h-4 text-muted-foreground" />
                                    Barcode & QR Tag
                                </button>
                            </div>
                        </div>

                        {/* Stock Health & Threshold Gauge */}
                        <div>
                            <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground mb-3">Stock Level & Thresholds</h3>
                            <div className="bg-muted/30 p-3.5 rounded-xl border border-border/60 space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-[12px] font-medium text-muted-foreground">Status</span>
                                    <span className={cn(
                                        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border",
                                        overallStockHealth.badgeClass
                                    )}>
                                        <span className={cn("w-1.5 h-1.5 rounded-full", overallStockHealth.dotClass)} />
                                        {overallStockHealth.label}
                                    </span>
                                </div>

                                {/* Progress Bar Gauge */}
                                {maxStock !== null && maxStock > 0 ? (
                                    <div>
                                        <div className="flex justify-between text-[11px] font-semibold text-muted-foreground mb-1">
                                            <span>Current: {totalOnHand.toFixed(2)}</span>
                                            <span>Max: {maxStock}</span>
                                        </div>
                                        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                                            <div
                                                className={cn(
                                                    "h-full transition-all duration-300 rounded-full",
                                                    totalOnHand <= 0 ? "w-0" :
                                                    (minStock !== null && totalOnHand <= minStock) ? "bg-amber-500" :
                                                    "bg-emerald-500"
                                                )}
                                                style={{ width: `${Math.min(100, Math.max(0, Math.round((totalOnHand / maxStock) * 100)))}%` }}
                                            />
                                        </div>
                                    </div>
                                ) : null}

                                <div className="pt-1.5 border-t border-border/50 space-y-1.5 text-[12px]">
                                    <div className="flex items-center justify-between">
                                        <span className="text-muted-foreground">Min (Reorder Point)</span>
                                        <span className="font-bold text-foreground">{minStock !== null ? `${minStock} units` : '—'}</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="text-muted-foreground">Max Capacity</span>
                                        <span className="font-bold text-foreground">{maxStock !== null ? `${maxStock} units` : '—'}</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="text-muted-foreground">Total Valuation</span>
                                        <span className="font-bold text-foreground">{formatCurrency(totalValuation)}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Storeroom & Bin */}
                        <div>
                            <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground mb-3">Storeroom & Bin</h3>
                            <div className="space-y-2.5 bg-muted/30 p-3.5 rounded-xl border border-border/60">
                                <div className="flex items-center justify-between text-[13px]">
                                    <span className="text-muted-foreground">Storeroom</span>
                                    <span className="font-bold text-foreground truncate max-w-[150px]">{displayPart.location?.name || 'Unassigned'}</span>
                                </div>
                                <div className="flex items-center justify-between text-[13px]">
                                    <span className="text-muted-foreground">Bin / Shelf</span>
                                    <span className="font-bold text-foreground font-mono">{displayPart.binLocation || '—'}</span>
                                </div>
                                <div className="flex items-center justify-between text-[13px]">
                                    <span className="text-muted-foreground">In Stock</span>
                                    <span className="font-black text-foreground">
                                        {Number(displayPart.quantity ?? 0).toFixed(2)}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Assigned To */}
                        <div>
                            <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground mb-3">Assigned To</h3>
                            {displayPart.assignedTo && displayPart.assignedTo.user ? (
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-full bg-emerald-700 text-white flex items-center justify-center text-[12px] font-bold">
                                        {(displayPart.assignedTo?.user?.firstName || displayPart.assignedTo?.user?.name || 'U')[0].toUpperCase()}
                                    </div>
                                    <span className="text-[13px] font-semibold text-foreground">
                                        {displayPart.assignedTo?.user?.firstName} {displayPart.assignedTo?.user?.lastName}
                                    </span>
                                </div>
                            ) : (
                                <div className="flex items-center gap-2.5 text-muted-foreground">
                                    <div className="w-8 h-8 rounded-full bg-muted border border-border flex items-center justify-center text-[12px] font-medium text-muted-foreground">
                                        —
                                    </div>
                                    <span className="text-[13px] font-medium text-muted-foreground">Unassigned</span>
                                </div>
                            )}
                        </div>

                        {displayPart.categoryRef?.name && (
                            <div>
                                <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground mb-2">Category</h3>
                                <span className="inline-block px-2.5 py-1 bg-muted rounded-lg text-[12px] font-bold text-foreground">
                                    {displayPart.categoryRef.name}
                                </span>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>

        {/* Loading Overlay */}
                {isFreshLoading && !freshPart && (
                    <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-[10001] flex items-center justify-center">
                        <div className="flex flex-col items-center gap-4">
                            <div className="w-12 h-12 border-4 border-border border-t-blue-500 rounded-full animate-spin" />
                            <p className="text-[11px] font-bold text-slate-400 tracking-wider animate-pulse">Loading Part Details...</p>
                        </div>
                    </div>
                )}
            </motion.div>

            <AnimatePresence>
                {isEditModalOpen && (
                    <EditPartModal 
                        key="edit-part-modal"
                        isOpen={isEditModalOpen}
                        onClose={() => setIsEditModalOpen(false)}
                        part={displayPart}
                    />
                )}
                <SavedFilesPickerModal 
                    key="saved-files-modal"
                    isOpen={showSavedFilesModal} 
                    onClose={() => setShowSavedFilesModal(false)}
                    onSelect={handleSelectSavedFiles}
                    title="Select Repository Documents & Blueprints"
                />

                <ImageViewerModal 
                    key="image-viewer-modal"
                    isOpen={!!viewerImage}
                    onClose={() => setViewerImage(null)}
                    imageUrl={viewerImage?.url || ''}
                    title={viewerImage?.title || 'Part Image'}
                    subtitle={viewerImage?.subtitle}
                />
                {showAdjustModal && (
                    <div key="adjust-modal-backdrop" className="fixed inset-0 z-[10002] flex items-center justify-center p-6 bg-slate-900/40 backdrop-blur-sm">
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="w-full max-w-lg bg-card rounded-[2rem] shadow-2xl overflow-hidden"
                        >
                            <div className="p-8 border-b border-slate-100 flex items-center justify-between">
                                <h3 className="text-[18px] font-black text-foreground">Adjust Stock</h3>
                                <button onClick={() => setShowAdjustModal(false)} className="p-2 hover:bg-muted/50 rounded-xl">
                                    <X className="w-6 h-6 text-slate-300" />
                                </button>
                            </div>
                            <div className="p-10 space-y-6">
                                <div className="space-y-4">
                                    {/* Direction Selection */}
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Adjustment Direction</label>
                                        <div className="flex gap-4">
                                            <button
                                                type="button"
                                                onClick={() => setAdjustFormData({ ...adjustFormData, direction: 'add' })}
                                                className={cn(
                                                    "flex-1 py-3 border rounded-xl font-bold text-[13px] flex items-center justify-center gap-2 transition-all",
                                                    adjustFormData.direction === 'add'
                                                        ? "border-emerald-500 bg-emerald-50/50 text-emerald-700"
                                                        : "border-border bg-card text-slate-600 hover:bg-muted/50"
                                                )}
                                            >
                                                <ArrowUpRight className="w-4 h-4 text-emerald-600" />
                                                Add to Stock
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setAdjustFormData({ ...adjustFormData, direction: 'remove' })}
                                                className={cn(
                                                    "flex-1 py-3 border rounded-xl font-bold text-[13px] flex items-center justify-center gap-2 transition-all",
                                                    adjustFormData.direction === 'remove'
                                                        ? "border-rose-500 bg-rose-50/50 text-rose-700"
                                                        : "border-border bg-card text-slate-600 hover:bg-muted/50"
                                                )}
                                            >
                                                <ArrowDownLeft className="w-4 h-4 text-rose-600" />
                                                Remove from Stock
                                            </button>
                                        </div>
                                    </div>

                                    {/* Quantity */}
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Quantity</label>
                                        <input 
                                            type="number"
                                            min="1"
                                            className="w-full bg-muted/50 border border-slate-100 rounded-xl p-4 text-[14px] font-bold outline-none focus:border-border focus:bg-card transition-all"
                                            value={adjustFormData.quantity}
                                            onChange={(e) => setAdjustFormData({ ...adjustFormData, quantity: Math.max(1, Number(e.target.value)) })}
                                        />
                                    </div>

                                    {/* Adjustment Type */}
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Adjustment Type</label>
                                        <select 
                                            className="w-full bg-muted/50 border border-slate-100 rounded-xl p-4 text-[14px] font-bold outline-none focus:border-border focus:bg-card transition-all"
                                            value={adjustFormData.type}
                                            onChange={(e) => setAdjustFormData({ ...adjustFormData, type: e.target.value })}
                                        >
                                            <option value="RESTOCK">Restock (Replenishment)</option>
                                            <option value="CONSUME">Consume (Used in WO/Job)</option>
                                            <option value="RETURN">Return (Unused parts)</option>
                                            <option value="AUDIT">Audit (Inventory count correction)</option>
                                            <option value="SHRINKAGE">Shrinkage (Loss or damage)</option>
                                        </select>
                                    </div>

                                    {/* Notes */}
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Notes / Comments</label>
                                        <textarea
                                            placeholder="Reason for adjustment, purchase order reference, or work order ID..."
                                            className="w-full bg-muted/50 border border-slate-100 rounded-xl p-4 text-[13px] font-medium outline-none focus:border-border focus:bg-card transition-all h-24 resize-none"
                                            value={adjustFormData.notes}
                                            onChange={(e) => setAdjustFormData({ ...adjustFormData, notes: e.target.value })}
                                        />
                                    </div>
                                </div>
                                <div className="flex gap-4 pt-4">
                                    <button 
                                        type="button"
                                        onClick={() => setShowAdjustModal(false)}
                                        className="flex-1 py-4 text-[11px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-600 transition-colors"
                                    >
                                        Cancel
                                    </button>
                                    <button 
                                        type="button"
                                        disabled={adjustStockMutation.isPending}
                                        onClick={() => adjustStockMutation.mutate(adjustFormData)}
                                        className={cn(
                                            "flex-1 py-4 text-white rounded-xl font-black text-[11px] uppercase tracking-widest transition-all shadow-xl",
                                            adjustStockMutation.isPending 
                                                ? "bg-slate-400 shadow-none cursor-not-allowed" 
                                                : adjustFormData.direction === 'add'
                                                    ? "bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/20"
                                                    : "bg-rose-500 hover:bg-rose-600 shadow-rose-500/20"
                                        )}
                                    >
                                        {adjustStockMutation.isPending ? 'Adjusting...' : 'Adjust Stock'}
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
                {showAddLine && (
                    <div key="add-line-modal-backdrop" className="fixed inset-0 z-[10002] flex items-center justify-center p-6 bg-slate-900/40 backdrop-blur-sm">
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="w-full max-w-lg bg-card rounded-2xl shadow-2xl overflow-hidden text-slate-800 font-sans"
                        >
                            {/* Header */}
                            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
                                <h3 className="text-xl font-bold text-slate-800">Add Inventory Line</h3>
                                <button onClick={() => setShowAddLine(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                                    <X className="w-6 h-6" />
                                </button>
                            </div>

                            {/* Content */}
                            <div className="p-6 space-y-5">
                                {/* Section 1: Location & Area */}
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <label className="text-[13px] font-semibold text-slate-600">Location</label>
                                        <div className="relative">
                                            <select 
                                                className="w-full bg-card border border-border rounded-lg px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-primary/80 focus:ring-1 focus:ring-primary appearance-none cursor-pointer pr-10"
                                                value={lineFormData.locationId}
                                                onChange={(e) => setLineFormData({...lineFormData, locationId: e.target.value})}
                                            >
                                                <option key="empty-loc" value=""></option>
                                                {locations?.map((l: any, idx: number) => <option key={l.id || `loc-${idx}`} value={l.id}>{l.name}</option>)}
                                            </select>
                                            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[13px] font-semibold text-slate-600">Area</label>
                                        <input 
                                            type="text"
                                            className="w-full bg-card border border-border rounded-lg px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-primary/80 focus:ring-1 focus:ring-primary"
                                            value={lineFormData.area}
                                            onChange={(e) => setLineFormData({...lineFormData, area: e.target.value})}
                                        />
                                    </div>
                                </div>

                                <hr className="border-slate-100" />

                                {/* Section 2: Quantities */}
                                <div className="grid grid-cols-3 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-[13px] font-semibold text-slate-600">Available Qty</label>
                                        <input 
                                            type="number"
                                            className="w-full bg-card border border-border rounded-lg px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-primary/80 focus:ring-1 focus:ring-primary"
                                            value={lineFormData.availableQty}
                                            onChange={(e) => setLineFormData({...lineFormData, availableQty: Number(e.target.value)})}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[13px] font-semibold text-slate-600">Minimum Qty</label>
                                        <input 
                                            type="number"
                                            className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-primary/80 focus:ring-1 focus:ring-primary"
                                            value={lineFormData.minQty}
                                            onChange={(e) => setLineFormData({...lineFormData, minQty: e.target.value})}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[13px] font-semibold text-slate-600">Maximum Qty</label>
                                        <input 
                                            type="number"
                                            className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-primary/80 focus:ring-1 focus:ring-primary"
                                            value={lineFormData.maxQty}
                                            onChange={(e) => setLineFormData({...lineFormData, maxQty: e.target.value})}
                                        />
                                    </div>
                                </div>

                                <hr className="border-slate-100" />

                                {/* Section 3: Barcode */}
                                <div className="space-y-2">
                                    <label className="text-[13px] font-semibold text-slate-600">Barcode</label>
                                    <input 
                                        type="text"
                                        className="w-full bg-card border border-border rounded-lg px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-primary/80 focus:ring-1 focus:ring-primary"
                                        value={lineFormData.barcode}
                                        onChange={(e) => setLineFormData({...lineFormData, barcode: e.target.value})}
                                    />
                                </div>

                                <hr className="border-slate-100" />

                                {/* Section 4: Cost */}
                                <div className="space-y-2">
                                    <label className="text-[13px] font-semibold text-slate-600">Cost</label>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-medium">{symbol}</span>
                                        <input 
                                            type="number"
                                            className="w-full bg-card border border-border rounded-lg pl-8 pr-3 py-2.5 text-sm text-slate-800 outline-none focus:border-primary/80 focus:ring-1 focus:ring-primary text-right"
                                            value={lineFormData.cost}
                                            onChange={(e) => setLineFormData({...lineFormData, cost: Number(e.target.value)})}
                                        />
                                    </div>
                                </div>

                                <hr className="border-slate-100" />

                                {/* Footer buttons */}
                                <div className="flex justify-end gap-3 pt-2">
                                    <button 
                                        type="button"
                                        onClick={() => setShowAddLine(false)}
                                        className="px-5 py-2.5 border border-slate-300 rounded-lg text-sm font-medium text-foreground/90 hover:bg-muted/50 transition-colors bg-card"
                                    >
                                        Cancel
                                    </button>
                                    <button 
                                        type="button"
                                        onClick={() => addLineMutation.mutate(lineFormData)}
                                        className="px-5 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-lg text-sm font-semibold transition-colors shadow-sm"
                                    >
                                        Add Inventory Line
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};
