import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
    Plus, Search, X, ChevronDown, ChevronRight, 
    Filter, Settings2, MoreHorizontal,
    Box, MapPin, Barcode, RotateCcw, Bookmark, QrCode,
    Wrench, Paperclip, ShieldCheck, List, Archive, Phone,
    GitBranch, Layers, CornerDownRight, Check
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useInfiniteAssets, useAssetMutations } from '../hooks/useData';
import { CreateAssetModal } from '../components/CreateAssetModal';
import { LocationFilterModal } from '../components/LocationFilterModal';
import { ImportAssetsModal } from '../components/ImportAssetsModal';
import { AssetHeaderActionsPopover } from '../components/AssetHeaderActionsPopover';
import { TableEmptyState } from '../components/EmptyState';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { Download, Trash2, Loader2, Upload } from 'lucide-react';
import { cn } from '../lib/utils';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { MobileAssets } from './MobileAssets';
import { ColumnPickerPopover } from '../components/ColumnPickerPopover';
import { DebouncedSearchInput } from '../components/DebouncedSearchInput';
import { QRScannerModal } from '../components/QRScannerModal';
import { api } from '../lib/api';
import { getAssetImageUrl } from '../lib/media';
import { ImageViewerModal } from '../components/ImageViewerModal';
import { AssetsConfigView } from '../components/AssetsConfigView';
import { AssetHierarchyTree } from '../components/AssetHierarchyTree';
import { GitFork } from 'lucide-react';
import { ASSET_SEGMENTS, getAssetSegmentMeta } from '../constants/assetSegments';
import { useAssetSegments } from '../hooks/useAssetSegments';


const ALL_COLUMNS = [
    { id: 'Name', label: 'Name', isMandatory: true },
    { id: 'Hierarchy', label: 'Hierarchy Level' },
    { id: 'Image', label: 'Image' },
    { id: 'Location', label: 'Location' },
    { id: 'Barcode', label: 'Barcode' },
    { id: 'Serial Number', label: 'Serial Number' },
    { id: 'Description', label: 'Description' },
    { id: 'Category', label: 'Category' },
    { id: 'Parts', label: 'Parts (BOM)' },
    { id: 'Files', label: 'Files' },
    { id: 'Warranty', label: 'Warranty' },
    { id: 'Contact', label: 'Contact Person' },
    { id: 'Status', label: 'Status' },
];

import { useUserRole } from '../hooks/useUserRole';

export const AssetsPage = () => {
    const isMobile = useMediaQuery('(max-width: 767px)');
    
    const { canManageData: canManageAssets } = useUserRole();

    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState<'List' | 'Hierarchy' | 'Configuration'>('List');
    const [searchTerm, setSearchTerm] = useState('');
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [isHeaderActionsOpen, setIsHeaderActionsOpen] = useState(false);
    const [headerAnchorRect, setHeaderAnchorRect] = useState<DOMRect | undefined>();
    const [isFiltersModalOpen, setIsFiltersModalOpen] = useState(false);
    const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
    const [locationAnchorRect, setLocationAnchorRect] = useState<DOMRect | undefined>();
    const [isAddFilterMenuOpen, setIsAddFilterMenuOpen] = useState(false);
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [viewerImage, setViewerImage] = useState<{ url: string; title: string; subtitle?: string } | null>(null);

    const [isColumnsMenuOpen, setIsColumnsMenuOpen] = useState(false);
    const [columnAnchorRect, setColumnAnchorRect] = useState<DOMRect | undefined>();
    const [visibleColumnIds, setVisibleColumnIds] = useState<string[]>(ALL_COLUMNS.map(c => c.id));

    const handleScan = async (scannedCode: string) => {
        const cleanCode = scannedCode.trim();
        if (!cleanCode) return;
        
        const toastId = toast.loading(`Resolving code: ${cleanCode}...`);
        try {
            const res = await api.get(`/assets/scan/${encodeURIComponent(cleanCode)}`);
            if (res.data?.id) {
                toast.success(`Asset identified: ${res.data.name}`, { id: toastId });
                navigate(`/assets/${res.data.id}`);
                return;
            }
        } catch {
            // If direct scan lookup fails, set as search term to filter registry
        }
        setSearchTerm(cleanCode);
        toast.success(`Filtering assets by code: ${cleanCode}`, { id: toastId });
    };

    // Filters State
    const [activeFilters, setActiveFilters] = useState<{type: string, value: string}[]>([{ type: 'Status', value: 'Hide Archived' }]);
    const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>([]);
    const [includeSubLocations, setIncludeSubLocations] = useState(true);
    
    // Bulk Selection State
    const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);

    const filtersForApi = {
        search: searchTerm,
        status: activeFilters.find(f => f.type === 'Status')?.value,
        locationId: selectedLocationIds.length > 0 ? selectedLocationIds[0] : undefined, // simplified for now
        categoryId: activeFilters.find(f => f.type === 'Category')?.value
    };

    const { 
        data: assetsData, 
        isLoading, 
        fetchNextPage, 
        hasNextPage, 
        isFetchingNextPage,
        refetch: refetchAssets 
    } = useInfiniteAssets(filtersForApi);

    const { bulkDelete, deleteAsset, archiveAsset, bulkArchive, restoreAsset, bulkRestore } = useAssetMutations();

    const [isRootOnly, setIsRootOnly] = useState(false);

    const rawAssets = assetsData?.pages.flatMap(page => page.items || page) || [];

    // Organize assets into depth-first tree so children naturally follow their parent in the table
    const structuredAssets = useMemo(() => {
        if (!rawAssets || rawAssets.length === 0) return [];

        const assetMap = new Map<string, any>();
        const childrenMap = new Map<string, string[]>();
        const rootIds: string[] = [];

        rawAssets.forEach((a: any) => {
            assetMap.set(a.id, { ...a });
            if (a.parentAssetId) {
                const list = childrenMap.get(a.parentAssetId) || [];
                list.push(a.id);
                childrenMap.set(a.parentAssetId, list);
            }
        });

        rawAssets.forEach((a: any) => {
            if (!a.parentAssetId || !assetMap.has(a.parentAssetId)) {
                rootIds.push(a.id);
            }
        });

        const orderedList: any[] = [];
        const visited = new Set<string>();

        function traverse(id: string) {
            if (visited.has(id)) return;
            visited.add(id);
            const node = assetMap.get(id);
            if (!node) return;

            const childIds = childrenMap.get(id) || [];
            node.hasChildren = childIds.length > 0 || (node._count?.children > 0);
            node.directChildrenCount = Math.max(childIds.length, node._count?.children || 0);
            orderedList.push(node);

            childIds.forEach(cId => traverse(cId));
        }

        rootIds.forEach(rId => traverse(rId));

        rawAssets.forEach((a: any) => {
            if (!visited.has(a.id)) traverse(a.id);
        });

        return orderedList;
    }, [rawAssets]);

    const { segments: assetSegmentsList, getSegmentMeta } = useAssetSegments();
    const [selectedSegment, setSelectedSegment] = useState<string | null>(null);
    const [isSegmentMenuOpen, setIsSegmentMenuOpen] = useState(false);

    const segmentFilteredAssets = useMemo(() => {
        let result = structuredAssets;
        if (selectedSegment) {
            result = result.filter((a: any) => {
                const seg = getSegmentMeta(a.category || a.specifications?.segment || a.specifications?.segmentClassification) || getAssetSegmentMeta(a.category || a.specifications?.segment || a.specifications?.segmentClassification);
                return seg?.code === selectedSegment;
            });
        }
        const segFilter = activeFilters.find(f => f.type === 'Segment')?.value;
        if (segFilter) {
            result = result.filter((a: any) => {
                const seg = getSegmentMeta(a.category || a.specifications?.segment || a.specifications?.segmentClassification) || getAssetSegmentMeta(a.category || a.specifications?.segment || a.specifications?.segmentClassification);
                return seg?.code === segFilter || seg?.fullName.toLowerCase().includes(segFilter.toLowerCase());
            });
        }
        return result;
    }, [structuredAssets, selectedSegment, activeFilters, getSegmentMeta]);

    const visibleAssetsInTable = isRootOnly 
        ? segmentFilteredAssets.filter((a: any) => !a.parentAssetId) 
        : segmentFilteredAssets;
    const displayedAssets = visibleAssetsInTable;
    const assets = rawAssets;

    const isViewingArchived = activeFilters.some(f => f.type === 'Status' && f.value === 'ARCHIVED');

    const handleArchiveSingle = async (asset: any) => {
        if (!window.confirm(`Are you sure you want to archive "${asset.name}"? You can restore it anytime from Archived Assets.`)) {
            return;
        }
        const toastId = toast.loading(`Archiving "${asset.name}"...`);
        try {
            await archiveAsset.mutateAsync(asset.id);
            toast.success(`Asset "${asset.name}" moved to archive`, { id: toastId });
            setSelectedAssetIds(prev => prev.filter(id => id !== asset.id));
            refetchAssets();
        } catch (err: any) {
            console.error('Failed to archive asset:', err);
            toast.error(err.response?.data?.message || 'Failed to archive asset', { id: toastId });
        }
    };

    const handleDeleteSingle = async (asset: any) => {
        if (!window.confirm(`⚠️ PERMANENT DELETION WARNING:\n\nAre you sure you want to PERMANENTLY delete "${asset.name}"?\n\nThis will completely purge the equipment and all its associated records from the database. This action CANNOT be undone.`)) {
            return;
        }
        const toastId = toast.loading(`Permanently deleting "${asset.name}"...`);
        try {
            await deleteAsset.mutateAsync(asset.id);
            toast.success(`Asset "${asset.name}" permanently deleted`, { id: toastId });
            setSelectedAssetIds(prev => prev.filter(id => id !== asset.id));
            refetchAssets();
        } catch (err: any) {
            console.error('Failed to delete asset:', err);
            toast.error(err.response?.data?.message || 'Failed to permanently delete asset', { id: toastId });
        }
    };

    const handleRestoreSingle = async (asset: any) => {
        const toastId = toast.loading(`Restoring "${asset.name}"...`);
        try {
            const res = await restoreAsset.mutateAsync(asset.id);
            toast.success(res?.message || `Asset "${asset.name}" restored successfully!`, { id: toastId });
            setSelectedAssetIds(prev => prev.filter(id => id !== asset.id));
            refetchAssets();
        } catch (err: any) {
            console.error('Failed to restore asset:', err);
            toast.error(err.response?.data?.message || 'Failed to restore asset', { id: toastId });
        }
    };

    const handleBulkArchive = async () => {
        if (!selectedAssetIds.length) return;
        if (!window.confirm(`Are you sure you want to archive ${selectedAssetIds.length} selected assets? You can restore them anytime from Archived Assets.`)) {
            return;
        }
        const toastId = toast.loading(`Archiving ${selectedAssetIds.length} assets...`);
        try {
            const res = await bulkArchive.mutateAsync(selectedAssetIds);
            toast.success(res?.message || `Successfully archived ${selectedAssetIds.length} assets!`, { id: toastId });
            setSelectedAssetIds([]);
            refetchAssets();
        } catch (err: any) {
            console.error('Failed to archive selected assets:', err);
            toast.error(err.response?.data?.message || 'Failed to archive assets', { id: toastId });
        }
    };

    const handleBulkRestore = async () => {
        if (!selectedAssetIds.length) return;
        const toastId = toast.loading(`Restoring ${selectedAssetIds.length} assets...`);
        try {
            const res = await bulkRestore.mutateAsync({ ids: selectedAssetIds });
            toast.success(res?.message || `Successfully restored ${selectedAssetIds.length} assets!`, { id: toastId });
            setSelectedAssetIds([]);
            refetchAssets();
        } catch (err: any) {
            console.error('Failed to restore selected assets:', err);
            toast.error(err.response?.data?.message || 'Failed to restore assets', { id: toastId });
        }
    };

    const handleBulkDelete = async () => {
        if (!selectedAssetIds.length) return;
        
        if (window.confirm(`⚠️ PERMANENT DELETION WARNING:\n\nAre you sure you want to PERMANENTLY delete ${selectedAssetIds.length} assets?\n\nThis will completely purge them from the database. This action CANNOT be undone.`)) {
            const loadingToast = toast.loading(`Permanently deleting ${selectedAssetIds.length} assets...`);
            try {
                await bulkDelete.mutateAsync(selectedAssetIds);
                toast.success(`Successfully permanently deleted ${selectedAssetIds.length} assets`, { id: loadingToast });
                setSelectedAssetIds([]);
                refetchAssets();
            } catch (error: any) {
                console.error(error);
                toast.error(error.response?.data?.message || 'Failed to delete assets', { id: loadingToast });
            }
        }
    };


    const handleRestoreAllArchived = async () => {
        if (!window.confirm('Do you want to restore all archived assets back into your active asset registry?')) {
            return;
        }
        const toastId = toast.loading('Restoring archived assets...');
        try {
            const res = await bulkRestore.mutateAsync({ restoreAll: true });
            toast.success(res?.message || 'Archived assets restored successfully!', { id: toastId });
            refetchAssets();
        } catch (err: any) {
            console.error('Failed to restore archived assets:', err);
            toast.error(err.response?.data?.message || 'Failed to restore archived assets', { id: toastId });
        }
    };

    const sanitizeCellForExport = (val: any) => {
        if (val === null || val === undefined) return '-';
        const str = String(val);
        const trimmed = str.trim();
        if (/^[=+\-@\t\r]/.test(trimmed)) {
            return `'${str}`;
        }
        return str;
    };

    const handleExportCsv = () => {
        if (!assets || assets.length === 0) {
            toast.error('No assets to export');
            return;
        }

        const headers = ALL_COLUMNS.map(c => c.id).join(',');
        const rows = assets.map((asset: any) => {
            return ALL_COLUMNS.map((col: any) => {
                const colId = col.id;
                let val = '-';
                if (colId === 'Name') val = asset.name;
                else if (colId === 'Location') val = asset.location?.name || asset.locationName || '-';
                else if (colId === 'Category') val = asset.category || '-';
                else if (colId === 'Status') val = asset.status || '-';
                else if (colId === 'Barcode') val = asset.barCode || asset.barcode || '-';
                else if (colId === 'Serial Number') val = asset.serialNumber || '-';
                else if (colId === 'Description') val = asset.description || '-';
                else val = asset[colId.charAt(0).toLowerCase() + colId.slice(1).replace(' ', '')] || '-';
                
                const sanitized = sanitizeCellForExport(val);
                return `"${sanitized.replace(/"/g, '""')}"`;
            }).join(',');
        });

        const csvContent = [headers, ...rows].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `Asset_Registry_${format(new Date(), 'yyyy-MM-dd_HH-mm')}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast.success('Asset registry exported successfully');
    };

    const handleResetFilters = () => {
        setSearchTerm('');
        setActiveFilters([{ type: 'Status', value: 'Hide Archived' }]);
        setSelectedLocationIds([]);
        setSelectedSegment(null);
        setIsRootOnly(false);
        setSelectedAssetIds([]);
        refetchAssets();
    };

    const getStatusStyle = (status: string) => {
        switch (status?.toUpperCase()) {
            case 'OPERATIONAL': return 'bg-emerald-50 text-emerald-700 border-emerald-100';
            case 'DOWN': return 'bg-red-50 text-red-700 border-red-100';
            case 'MAINTENANCE': return 'bg-orange-50 text-orange-700 border-orange-100';
            case 'STANDBY': return 'bg-blue-50 text-primary/90 border-blue-100';
            default: return 'bg-muted/50 text-foreground/90 border-gray-100';
        }
    };

    const getFilterPillStyle = (type: string) => {
        switch (type?.toLowerCase()) {
            case 'status':
                return {
                    container: 'bg-pink-50/90 hover:bg-pink-100/90 border-pink-200 text-pink-800 shadow-xs shadow-pink-100/50',
                    dot: 'bg-pink-500',
                    label: 'text-pink-600 font-medium',
                    val: 'text-pink-950 font-bold',
                    removeBtn: 'hover:text-pink-950 hover:bg-pink-200/60'
                };
            case 'category':
                return {
                    container: 'bg-amber-50/90 hover:bg-amber-100/90 border-amber-200 text-amber-800 shadow-amber-100/50',
                    dot: 'bg-amber-500',
                    label: 'text-amber-600',
                    val: 'text-amber-950 font-bold',
                    removeBtn: 'hover:text-amber-950 hover:bg-amber-200/60'
                };
            case 'segment':
                return {
                    container: 'bg-indigo-50/90 hover:bg-indigo-100/90 border-indigo-200 text-indigo-800 shadow-indigo-100/50',
                    dot: 'bg-indigo-500',
                    label: 'text-indigo-600',
                    val: 'text-indigo-950 font-bold',
                    removeBtn: 'hover:text-indigo-950 hover:bg-indigo-200/60'
                };
            case 'worker':
            case 'assignee':
                return {
                    container: 'bg-sky-50/90 hover:bg-sky-100/90 border-sky-200 text-sky-800 shadow-sky-100/50',
                    dot: 'bg-sky-500',
                    label: 'text-sky-600',
                    val: 'text-sky-950 font-bold',
                    removeBtn: 'hover:text-sky-950 hover:bg-sky-200/60'
                };
            case 'priority':
                return {
                    container: 'bg-rose-50/90 hover:bg-rose-100/90 border-rose-200 text-rose-800 shadow-rose-100/50',
                    dot: 'bg-rose-500',
                    label: 'text-rose-600',
                    val: 'text-rose-950 font-bold',
                    removeBtn: 'hover:text-rose-950 hover:bg-rose-200/60'
                };
            case 'location':
                return {
                    container: 'bg-teal-50/90 hover:bg-teal-100/90 border-teal-200 text-teal-800 shadow-teal-100/50',
                    dot: 'bg-teal-500',
                    label: 'text-teal-600',
                    val: 'text-teal-950 font-bold',
                    removeBtn: 'hover:text-teal-950 hover:bg-teal-200/60'
                };
            default:
                return {
                    container: 'bg-sky-50/90 hover:bg-sky-100/90 border-sky-200 text-sky-800 shadow-sky-100/50',
                    dot: 'bg-sky-500',
                    label: 'text-sky-600',
                    val: 'text-sky-950 font-bold',
                    removeBtn: 'hover:text-sky-950 hover:bg-sky-200/60'
                };
        }
    };

    const renderLocationItem = (loc: any, depth = 0) => {
        const isSelected = selectedLocationIds.includes(loc.id);
        const hasChildren = loc.children && loc.children.length > 0;

        return (
            <div key={loc.id}>
                <div 
                    className={`flex items-center gap-2 py-2 px-3 rounded-md hover:bg-muted/50 cursor-pointer transition-colors ${isSelected ? 'bg-blue-50' : ''}`}
                    style={{ paddingLeft: `${depth * 20 + 12}px` }}
                    onClick={() => {
                        setSelectedLocationIds((prev: string[]) => 
                            prev.includes(loc.id) ? prev.filter((id: string) => id !== loc.id) : [...prev, loc.id]
                        );
                    }}
                >
                    <input 
                        type="checkbox" 
                        checked={isSelected}
                        onChange={() => {}} 
                        className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <MapPin className={`w-4 h-4 ${isSelected ? 'text-primary' : 'text-gray-400'}`} />
                    <span className={`text-sm ${isSelected ? 'font-semibold text-primary/90' : 'text-foreground/90'}`}>{loc.name}</span>
                </div>
                {hasChildren && loc.children.map((child: any) => renderLocationItem(child, depth + 1))}
            </div>
        );
    };

    const exportToExcel = () => {
        if (!assets || assets.length === 0) {
            toast.error('No assets to export');
            return;
        }
        
        const data = assets.map((asset: any) => ({
            ID: asset.id,
            Name: sanitizeCellForExport(asset.name),
            Category: sanitizeCellForExport(asset.category),
            Location: sanitizeCellForExport(asset.location?.name || asset.locationName || asset.locationId),
            Area: sanitizeCellForExport(asset.area),
            Model: sanitizeCellForExport(asset.model),
            Barcode: sanitizeCellForExport(asset.barCode || asset.barcode),
            SerialNumber: sanitizeCellForExport(asset.serialNumber),
            Status: sanitizeCellForExport(asset.status),
            DateCreated: asset.createdAt ? new Date(asset.createdAt).toLocaleDateString() : ''
        }));

        const worksheet = XLSX.utils.json_to_sheet(data);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Assets');
        XLSX.writeFile(workbook, `CMMS_Assets_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
        toast.success('Assets exported successfully');
    };

    return (
        <>
            {isMobile ? (
                <MobileAssets 
                    assets={assets}
                    isLoading={isLoading}
                    refetchAssets={refetchAssets}
                    searchTerm={searchTerm}
                    setSearchTerm={setSearchTerm}
                    activeFilters={activeFilters}
                    setActiveFilters={setActiveFilters}
                    selectedLocationIds={selectedLocationIds}
                    includeSubLocations={includeSubLocations}
                    visibleColumnIds={visibleColumnIds}
                    setVisibleColumnIds={setVisibleColumnIds}
                    onOpenCreateModal={() => setIsCreateModalOpen(true)}
                    onOpenLocationFilter={(rect) => {
                        setLocationAnchorRect(rect);
                        setIsLocationModalOpen(true);
                    }}
                    onExportCsv={handleExportCsv}
                    onExportExcel={exportToExcel}
                    onResetFilters={handleResetFilters}
                    onImport={() => setIsImportModalOpen(true)}
                    onGenerateQR={() => toast.success('Generating QR codes for unnamed assets...')}
                    onDownloadLabels={() => toast.success('Downloading QR labels (1" x 2-5/8")...')}
                    onOpenFiltersModal={() => setIsFiltersModalOpen(true)}
                    onOpenScanner={() => setIsScannerOpen(true)}
                />
            ) : (
                <div className="flex flex-col h-full bg-transparent relative">
            {/* Header Area */}
            <div className="flex items-center justify-between px-4 xl:px-5 h-14 border-b border-border bg-card z-20 shrink-0 gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <h1 className="text-base font-semibold text-foreground whitespace-nowrap shrink-0">Assets</h1>
                    <div className="flex items-center h-9 bg-muted/60 p-0.5 rounded-lg border border-border shrink-0">
                        <button
                            type="button"
                            onClick={() => setActiveTab('List')}
                            className={cn(
                                "h-full flex items-center gap-1.5 px-3 rounded-md text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap",
                                activeTab === 'List'
                                    ? "bg-card text-foreground shadow-xs border border-border"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <List className="w-3.5 h-3.5 shrink-0" />
                            <span>List</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('Hierarchy')}
                            className={cn(
                                "h-full flex items-center gap-1.5 px-3 rounded-md text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap",
                                activeTab === 'Hierarchy'
                                    ? "bg-card text-foreground shadow-xs border border-border"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <GitFork className="w-3.5 h-3.5 rotate-180 text-primary shrink-0" />
                            <span>Hierarchy</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('Configuration')}
                            className={cn(
                                "h-full flex items-center gap-1.5 px-3 rounded-md text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap",
                                activeTab === 'Configuration'
                                    ? "bg-card text-foreground shadow-xs border border-border"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <Settings2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Configure</span>
                        </button>
                    </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {canManageAssets && (
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setIsImportModalOpen(true)}
                                className="bg-emerald-50/90 hover:bg-emerald-100 text-emerald-900 border border-emerald-300/80 h-9 px-3 rounded-lg flex items-center gap-1.5 text-[13px] font-semibold transition-all shadow-2xs active:scale-95 cursor-pointer whitespace-nowrap"
                                title="Import equipment registry via Excel or CSV"
                            >
                                <Upload className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Import</span>
                            </button>
                            <button 
                                type="button"
                                onClick={handleExportCsv}
                                className="bg-sky-50/90 hover:bg-sky-100 text-sky-900 border border-sky-300/80 h-9 px-3 rounded-lg flex items-center gap-1.5 text-[13px] font-semibold transition-all shadow-2xs active:scale-95 cursor-pointer whitespace-nowrap"
                                title="Export equipment registry to CSV"
                            >
                                <Download className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                <span>Export</span>
                            </button>
                            <button 
                                type="button"
                                onClick={handleRestoreAllArchived}
                                className="bg-amber-50/90 hover:bg-amber-100 text-amber-900 border border-amber-300/80 h-9 px-3 rounded-lg flex items-center gap-1.5 text-[13px] font-semibold transition-all shadow-2xs active:scale-95 cursor-pointer whitespace-nowrap"
                                title="Restore all archived assets back into active registry"
                            >
                                <RotateCcw className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>Restore Archived</span>
                            </button>
                            <button 
                                type="button"
                                onClick={() => setIsCreateModalOpen(true)}
                                className="flex items-center gap-1.5 h-9 px-3.5 bg-primary hover:bg-primary/90 text-white rounded-lg text-[13px] font-semibold transition-all shadow-sm active:scale-95 cursor-pointer whitespace-nowrap"
                            >
                                <Plus className="w-3.5 h-3.5 shrink-0" />
                                <span>Create Asset</span>
                            </button>
                            <button 
                                type="button"
                                onClick={(e) => {
                                    setHeaderAnchorRect(e.currentTarget.getBoundingClientRect());
                                    setIsHeaderActionsOpen(true);
                                }}
                                className="bg-card border border-border h-9 w-9 rounded-lg flex items-center justify-center hover:bg-muted/50 transition-colors shadow-sm cursor-pointer shrink-0"
                                title="More Actions"
                            >
                                <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {activeTab === 'Configuration' ? (
                <div className="flex-1 overflow-hidden min-h-0 bg-transparent">
                    <AssetsConfigView 
                        onOpenCreateModal={() => setIsCreateModalOpen(true)}
                        onOpenImportModal={() => setIsImportModalOpen(true)}
                        onSelectAsset={(ast) => navigate(`/assets/${ast.id}`)}
                    />
                </div>
            ) : activeTab === 'Hierarchy' ? (
                <div className="flex-1 overflow-hidden min-h-0 p-2 bg-slate-50/50 dark:bg-slate-950/40">
                    <AssetHierarchyTree onSelectAsset={(id) => navigate(`/assets/${id}`)} />
                </div>
            ) : (
                <>
            {/* Sub-Header Toolbar */}
            <div className="flex items-center justify-between px-4 xl:px-5 h-12 bg-card border-b border-border z-10 shrink-0 gap-3">
                <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[13px] text-muted-foreground whitespace-nowrap">
                        <span className="font-semibold text-foreground mr-1">{displayedAssets?.length || 0}</span>
                        {(displayedAssets?.length || 0) === 1 ? 'asset' : 'assets'}
                    </span>
                    {selectedAssetIds.length > 0 && (
                        <div className="flex items-center gap-1.5 pl-3 ml-1 border-l border-border">
                            <span className="text-[13px] font-semibold text-foreground whitespace-nowrap">{selectedAssetIds.length} selected</span>
                            {isViewingArchived ? (
                                <button
                                    type="button"
                                    onClick={handleBulkRestore}
                                    className="flex items-center gap-1.5 h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[12px] font-semibold transition-all shadow-xs cursor-pointer whitespace-nowrap"
                                    title="Restore selected assets back to active registry"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    Restore
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={handleBulkArchive}
                                    className="flex items-center gap-1.5 h-8 px-3 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[12px] font-semibold transition-all shadow-xs cursor-pointer whitespace-nowrap"
                                    title="Archive selected assets"
                                >
                                    <Archive className="w-3.5 h-3.5" />
                                    Archive
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handleBulkDelete}
                                className="flex items-center gap-1.5 h-8 px-3 bg-card hover:bg-red-50 text-red-600 rounded-lg text-[12px] font-semibold transition-all border border-red-200 shadow-xs cursor-pointer whitespace-nowrap"
                                title="Delete selected assets permanently"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedAssetIds([])}
                                className="h-8 px-2 text-[12px] font-medium text-muted-foreground hover:text-foreground cursor-pointer whitespace-nowrap"
                            >
                                Clear
                            </button>
                        </div>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <button 
                        onClick={(e) => {
                            setColumnAnchorRect(e.currentTarget.getBoundingClientRect());
                            setIsColumnsMenuOpen(true);
                        }}
                        className="flex items-center gap-1.5 h-8 px-3 text-[13px] font-semibold text-foreground/90 hover:bg-muted rounded-lg transition-colors border border-border whitespace-nowrap"
                    >
                        <Settings2 className="w-3.5 h-3.5" />
                        <span>Columns</span>
                    </button>
                    <DebouncedSearchInput
                        value={searchTerm}
                        onChange={setSearchTerm}
                        placeholder="Search assets..."
                        className="w-64"
                        onScanClick={() => setIsScannerOpen(true)}
                    />
                    <button
                        type="button"
                        onClick={() => setIsScannerOpen(true)}
                        className="flex items-center gap-1.5 h-8 px-3 bg-card border border-border text-foreground hover:bg-muted rounded-lg text-[13px] font-semibold transition-all shadow-2xs active:scale-95 cursor-pointer whitespace-nowrap"
                        title="Scan Asset QR / Barcode"
                    >
                        <Barcode className="w-3.5 h-3.5 text-primary" />
                        <span>Scan</span>
                    </button>
                </div>
            </div>

            {/* Filter Bar */}
            <div className="flex items-center flex-wrap gap-2 px-4 xl:px-5 py-2 bg-card border-b border-border z-10 shrink-0">
                <button 
                    onClick={() => setIsFiltersModalOpen(true)}
                    className={cn(
                        "flex items-center gap-1.5 h-8 px-3 rounded-lg text-[12px] font-semibold transition-all shadow-2xs active:scale-95 shrink-0 border whitespace-nowrap",
                        activeFilters.length > 0 
                            ? "bg-amber-50 hover:bg-amber-100/90 text-amber-900 border-amber-300 shadow-amber-100/50" 
                            : "bg-card hover:bg-amber-50/50 text-slate-700 border-slate-200 hover:text-amber-800 hover:border-amber-300"
                    )}
                >
                    <Filter className="w-3 h-3 text-amber-600" />
                    <span>Filters</span>
                    {activeFilters.length > 0 && (
                        <span className="min-w-4 h-4 px-1 inline-flex items-center justify-center bg-amber-500 text-white rounded-full text-[10px] font-semibold leading-none">
                            {activeFilters.length}
                        </span>
                    )}
                </button>

                {/* Active / Archived Segmented Switcher */}
                <div className="flex items-center h-8 bg-muted/60 p-0.5 rounded-lg border border-border/80 shrink-0">
                    <button
                        type="button"
                        onClick={() => {
                            setActiveFilters(prev => prev.filter(f => f.type !== 'Status').concat({ type: 'Status', value: 'Hide Archived' }));
                            setSelectedAssetIds([]);
                        }}
                        className={cn(
                            "h-full px-2.5 rounded-md text-[12px] font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap",
                            !isViewingArchived 
                                ? "bg-card text-foreground shadow-xs border border-border/60" 
                                : "text-muted-foreground hover:text-foreground"
                        )}
                        title="Show active equipment"
                    >
                        <Box className="w-3 h-3 text-primary" />
                        <span>Active</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setActiveFilters(prev => prev.filter(f => f.type !== 'Status').concat({ type: 'Status', value: 'ARCHIVED' }));
                            setSelectedAssetIds([]);
                        }}
                        className={cn(
                            "h-full px-2.5 rounded-md text-[12px] font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap",
                            isViewingArchived 
                                ? "bg-amber-500 text-white shadow-xs" 
                                : "text-muted-foreground hover:text-foreground"
                        )}
                        title="Show archived equipment"
                    >
                        <Archive className="w-3 h-3" />
                        <span>Archived</span>
                    </button>
                </div>

                {/* All Tiers vs Root Machines Only */}
                <div className="flex items-center h-8 bg-muted/60 p-0.5 rounded-lg border border-border/80 shrink-0">
                    <button
                        type="button"
                        onClick={() => setIsRootOnly(false)}
                        className={cn(
                            "h-full px-2.5 rounded-md text-[12px] font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap",
                            !isRootOnly
                                ? "bg-card text-foreground shadow-xs border border-border/60"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                        title="Show all equipment tiers and sub-units"
                    >
                        <GitBranch className="w-3 h-3 text-primary" />
                        <span>All Tiers</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsRootOnly(true)}
                        className={cn(
                            "h-full px-2.5 rounded-md text-[12px] font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap",
                            isRootOnly
                                ? "bg-rose-600 text-white shadow-xs"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                        title="Show only top-level root equipment"
                    >
                        <Box className="w-3 h-3" />
                        <span>Root Only</span>
                    </button>
                </div>

                {/* Machine Segment Dropdown (S1–S6) */}
                <div className="relative shrink-0">
                    {(() => {
                        const activeSeg = selectedSegment
                            ? assetSegmentsList.find(s => s.code === selectedSegment)
                            : null;
                        return (
                            <>
                                <button
                                    type="button"
                                    onClick={() => setIsSegmentMenuOpen(prev => !prev)}
                                    className={cn(
                                        "flex items-center gap-1.5 h-8 px-3 rounded-lg text-[12px] font-semibold transition-all shadow-2xs active:scale-95 border whitespace-nowrap cursor-pointer",
                                        activeSeg
                                            ? `${activeSeg.badgeColor} ring-1 ring-primary/30`
                                            : "bg-card hover:bg-muted/60 text-slate-700 border-slate-200"
                                    )}
                                    title={activeSeg ? `${activeSeg.code}: ${activeSeg.fullName}` : "Filter by equipment segment"}
                                >
                                    <Layers className={cn("w-3 h-3 shrink-0", activeSeg ? "text-current" : "text-primary")} />
                                    <span>{activeSeg ? `${activeSeg.code} • ${activeSeg.name}` : 'All Segments'}</span>
                                    <ChevronDown className={cn("w-3 h-3 transition-transform opacity-70", isSegmentMenuOpen && "rotate-180")} />
                                </button>

                                {isSegmentMenuOpen && (
                                    <>
                                        <div className="fixed inset-0 z-40" onClick={() => setIsSegmentMenuOpen(false)} />
                                        <div className="absolute left-0 top-full mt-1.5 w-64 bg-card border border-border rounded-xl shadow-xl z-50 p-1.5 space-y-0.5">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedSegment(null);
                                                    setIsSegmentMenuOpen(false);
                                                }}
                                                className={cn(
                                                    "w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
                                                    !selectedSegment
                                                        ? "bg-primary/10 text-primary font-bold"
                                                        : "text-foreground/80 hover:bg-muted"
                                                )}
                                            >
                                                <span>All Segments</span>
                                                {!selectedSegment && <Check className="w-3.5 h-3.5 text-primary" />}
                                            </button>
                                            <div className="h-px bg-border/60 my-1" />
                                            {assetSegmentsList.map(seg => {
                                                const isSelected = selectedSegment === seg.code;
                                                return (
                                                    <button
                                                        key={seg.code}
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedSegment(isSelected ? null : seg.code);
                                                            setIsSegmentMenuOpen(false);
                                                        }}
                                                        title={seg.description}
                                                        className={cn(
                                                            "w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer text-left",
                                                            isSelected
                                                                ? "bg-primary/10 text-primary font-bold"
                                                                : "text-foreground/80 hover:bg-muted font-medium"
                                                        )}
                                                    >
                                                        <span className="flex items-center gap-2 min-w-0">
                                                            <span className={cn("px-1.5 py-0.5 rounded text-[10px] font-black border shrink-0", seg.badgeColor)}>
                                                                {seg.code}
                                                            </span>
                                                            <span className="truncate">{seg.name}</span>
                                                        </span>
                                                        {isSelected && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </>
                                )}
                            </>
                        );
                    })()}
                </div>

                <div className="relative shrink-0">
                    <button 
                        onClick={(e) => {
                            setLocationAnchorRect(e.currentTarget.getBoundingClientRect());
                            setIsLocationModalOpen(true);
                        }}
                        className={cn(
                            "flex items-center gap-1.5 h-8 px-3 rounded-lg text-[12px] font-semibold transition-all shadow-2xs active:scale-95 border whitespace-nowrap",
                            selectedLocationIds.length > 0 
                                ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-emerald-200/50" 
                                : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200 shadow-emerald-100/40"
                        )}
                    >
                        <MapPin className={cn("w-3.5 h-3.5", selectedLocationIds.length > 0 ? "text-white" : "text-emerald-600")} />
                        <span>Location</span>
                        {selectedLocationIds.length > 0 && (
                            <span className="min-w-4 h-4 px-1 inline-flex items-center justify-center bg-white text-emerald-800 rounded-full text-[10px] font-semibold leading-none">
                                {selectedLocationIds.length}
                            </span>
                        )}
                        <ChevronDown className={cn("w-3.5 h-3.5 transition-transform opacity-80", selectedLocationIds.length > 0 ? "text-emerald-200" : "text-emerald-600")} />
                    </button>
                    <LocationFilterModal 
                        isOpen={isLocationModalOpen}
                        onClose={() => setIsLocationModalOpen(false)}
                        onSave={(ids, includeSubs) => {
                            setSelectedLocationIds(ids);
                            setIncludeSubLocations(includeSubs);
                            setIsLocationModalOpen(false);
                        }}
                        initialSelectedIds={selectedLocationIds}
                        initialIncludeSublocations={includeSubLocations}
                        anchorRect={locationAnchorRect}
                    />
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                    {activeFilters.filter(f => f.type !== 'Status').map((filter, idx: number) => {
                        const pill = getFilterPillStyle(filter.type);
                        return (
                            <div key={idx} className={cn(
                                "flex items-center gap-1.5 h-8 px-3 rounded-full text-[12px] border shadow-2xs transition-all",
                                pill.container
                            )}>
                                <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", pill.dot)} />
                                <span className={pill.label}>{filter.type}:</span>
                                <span className={pill.val}>{filter.value}</span>
                                <button 
                                    onClick={() => setActiveFilters((prev: any[]) => prev.filter((f: any) => !(f.type === filter.type && f.value === filter.value)))}
                                    className={cn("p-0.5 rounded-full transition-colors ml-0.5", pill.removeBtn)}
                                    title="Remove filter"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            </div>
                        );
                    })}
                    {selectedLocationIds.length > 0 && (
                        <div className="flex items-center gap-1.5 h-8 px-3 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-full text-xs text-teal-800 font-bold shadow-2xs transition-all">
                            <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                            <span>{selectedLocationIds.length} Location{selectedLocationIds.length > 1 ? 's' : ''}</span>
                            <button 
                                onClick={() => setSelectedLocationIds([])}
                                className="p-0.5 rounded-full hover:bg-teal-200/60 hover:text-teal-950 transition-colors ml-0.5"
                                title="Clear location filter"
                            >
                                <X className="w-3 h-3" />
                            </button>
                        </div>
                    )}
                    <button 
                        onClick={handleResetFilters}
                        className="group flex items-center gap-1.5 h-8 px-3 bg-orange-50 hover:bg-orange-100 text-orange-800 hover:text-orange-950 border border-orange-300/80 rounded-lg text-[12px] font-semibold transition-all shadow-2xs active:scale-95 whitespace-nowrap"
                        title="Reset all active filters"
                    >
                        <RotateCcw className="w-3 h-3 text-orange-600 group-hover:text-orange-800 transition-transform group-hover:-rotate-45" />
                        <span className="text-orange-800 group-hover:text-orange-950">Reset</span>
                    </button>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                    <button 
                        onClick={() => toast.success('View saved successfully')}
                        className="flex items-center gap-1.5 h-8 px-3 bg-sky-50 hover:bg-sky-100 border border-sky-300/80 text-sky-800 hover:text-sky-950 rounded-lg text-[12px] font-semibold transition-all shadow-2xs active:scale-95 whitespace-nowrap"
                    >
                        <Bookmark className="w-3 h-3 text-sky-600" />
                        <span>Save View</span>
                    </button>
                </div>
            </div>

            {/* Table Area with option to scroll */}
            <div className="flex-1 min-h-0 flex flex-col bg-background px-4 xl:px-5 py-3">
            <div className="flex-1 min-h-0 overflow-auto custom-scrollbar rounded-xl">
                <div className="bg-card border border-border rounded-xl shadow-sm overflow-clip w-max min-w-full">
                    <table className="w-full text-left border-collapse">
                        <thead className="sticky top-0 z-20 bg-primary shadow-sm">
                            <tr className="border-b border-primary/20 bg-primary text-white">
                                <th className="px-3 py-2.5 w-10 text-center sticky left-0 z-20 bg-primary">
                                    <input 
                                        type="checkbox" 
                                        className="w-4 h-4 rounded border-white/40 bg-white/10 text-primary focus:ring-white/20 cursor-pointer accent-white"
                                        checked={visibleAssetsInTable.length > 0 && visibleAssetsInTable.every((a: any) => selectedAssetIds.includes(a.id))}
                                        onChange={() => {
                                            // Only the rows currently shown: hidden (filtered-out) assets
                                            // must never be bulk archived or deleted by accident.
                                            if (visibleAssetsInTable.length > 0 && visibleAssetsInTable.every((a: any) => selectedAssetIds.includes(a.id))) {
                                                setSelectedAssetIds([]);
                                            } else {
                                                setSelectedAssetIds(visibleAssetsInTable.map((a: any) => a.id));
                                            }
                                        }}
                                    />
                                </th>
                                {ALL_COLUMNS.filter((col: any) => visibleColumnIds.includes(col.id)).map((col: any) => (
                                    <th 
                                        key={col.id} 
                                        className="px-3 py-2.5 text-[11px] font-semibold text-white uppercase tracking-wide whitespace-nowrap"
                                    >
                                        {col.label}
                                    </th>
                                ))}
                                <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-white uppercase tracking-wide sticky right-0 z-20 bg-primary w-[88px]">
                                    Actions
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {isLoading ? (
                                Array(8).fill(0).map((_, i: number) => (
                                    <tr key={i} className="animate-pulse">
                                        <td className="p-5"><div className="h-4 w-4 bg-muted rounded" /></td>
                                        <td className="p-5" colSpan={visibleColumnIds.length + 2}><div className="h-4 bg-muted/50 rounded w-full" /></td>
                                    </tr>
                                ))
                            ) : visibleAssetsInTable.length === 0 ? (
                                <TableEmptyState
                                    variant="asset"
                                    colSpan={visibleColumnIds.length + 2}
                                    title={isViewingArchived ? "No archived assets found" : "No active assets found"}
                                    description={isViewingArchived ? "All your equipment is currently active and operational." : "Your assets may currently be archived or hidden by filters."}
                                    action={
                                        isViewingArchived ? (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setActiveFilters([{ type: 'Status', value: 'Hide Archived' }]);
                                                }}
                                                className="inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary/90 text-white text-sm font-semibold rounded-lg shadow-sm transition-all active:scale-95 cursor-pointer"
                                            >
                                                <Box className="w-4 h-4" />
                                                View Active Assets
                                            </button>
                                        ) : (
                                            <div className="flex items-center gap-3 flex-wrap justify-center">
                                                <button
                                                    type="button"
                                                    onClick={handleRestoreAllArchived}
                                                    className="inline-flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold rounded-lg shadow-sm transition-all active:scale-95 cursor-pointer"
                                                >
                                                    <RotateCcw className="w-4 h-4" />
                                                    Restore All Archived Assets
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setActiveFilters([{ type: 'Status', value: 'ARCHIVED' }]);
                                                    }}
                                                    className="inline-flex items-center gap-2 px-4 py-2 bg-card border border-border hover:bg-muted/50 text-foreground text-sm font-semibold rounded-lg shadow-sm transition-all active:scale-95 cursor-pointer"
                                                >
                                                    <Archive className="w-4 h-4 text-amber-500" />
                                                    View Archived Assets
                                                </button>
                                            </div>
                                        )
                                    }
                                />
                            ) : visibleAssetsInTable.map((asset: any) => {
                            const isSelected = selectedAssetIds.includes(asset.id);
                            return (
                                <tr 
                                    key={asset.id} 
                                    className={`transition-colors group cursor-pointer ${isSelected ? 'bg-primary/5' : 'hover:bg-muted/50'}`}
                                    onClick={() => navigate(`/assets/${asset.id}`)}
                                >
                                    <td className={`px-3 py-2 text-center sticky left-0 z-10 transition-colors ${isSelected ? "bg-[color-mix(in_srgb,var(--color-primary)_5%,var(--color-card))]" : "bg-card group-hover:bg-[color-mix(in_srgb,var(--color-muted)_50%,var(--color-card))]"}`}>
                                        <input 
                                            type="checkbox" 
                                            checked={isSelected}
                                            onChange={(e) => {
                                                e.stopPropagation();
                                                setSelectedAssetIds(prev => 
                                                    prev.includes(asset.id) 
                                                        ? prev.filter(id => id !== asset.id)
                                                        : [...prev, asset.id]
                                                );
                                            }}
                                            onClick={(e) => e.stopPropagation()}
                                            data-hover-tooltip={isSelected ? `Deselect ${asset.name}` : `Select ${asset.name}`}
                                            className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer" 
                                        />
                                    </td>
                                    {ALL_COLUMNS.filter((col: any) => visibleColumnIds.includes(col.id)).map((col: any) => (
                                        <td key={col.id} className="px-3 py-2 align-middle">
                                            {col.id === 'Name' && (
                                                <div className="flex items-center gap-2.5 min-w-[200px] max-w-[260px]">

                                                    <div 
                                                        data-hover-tooltip={(asset.hierarchyDepth || 0) === 0 ? "Root Asset: Top-level primary machine / system" : `Hierarchy Depth: Level ${asset.hierarchyDepth || 1} component`}
                                                        className={cn(
                                                            "w-8 h-8 rounded-lg border flex items-center justify-center transition-colors shrink-0 cursor-pointer",
                                                            (asset.hierarchyDepth || 0) === 0 
                                                                ? "bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-950/30 dark:border-rose-800" 
                                                                : (asset.hierarchyDepth || 0) === 1
                                                                ? "bg-violet-50 border-violet-200 text-violet-600 dark:bg-violet-950/30 dark:border-violet-800"
                                                                : (asset.hierarchyDepth || 0) === 2
                                                                ? "bg-amber-50 border-amber-200 text-amber-600 dark:bg-amber-950/30 dark:border-amber-800"
                                                                : "bg-emerald-50 border-emerald-200 text-emerald-600 dark:bg-emerald-950/30 dark:border-emerald-800"
                                                        )}
                                                    >
                                                        <Box className="w-4 h-4" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <span 
                                                                data-hover-tooltip={`Asset: ${asset.name}${asset.model ? ` • Model: ${asset.model}` : ''}${asset.brand ? ` • Brand: ${asset.brand}` : ''}${asset.description ? ` • ${asset.description}` : ''}${asset.hierarchyPath ? ` • Path: ${asset.hierarchyPath}` : ''}`}
                                                                className="text-[13px] font-semibold text-foreground group-hover:text-primary transition-colors cursor-pointer truncate"
                                                            >
                                                                {asset.name}
                                                            </span>
                                                            {asset.hasChildren ? (
                                                                <span 
                                                                    data-hover-tooltip={`Sub-assets: Contains ${asset.directChildrenCount} direct child unit${asset.directChildrenCount === 1 ? '' : 's'}`}
                                                                    className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-200 border border-violet-200 flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                                                                >
                                                                    <Layers className="w-3 h-3 text-violet-600" />
                                                                    {asset.directChildrenCount} {asset.directChildrenCount === 1 ? 'sub-asset' : 'sub-assets'}
                                                                </span>
                                                            ) : null}
                                                            {(asset.hierarchyDepth || 0) > 0 && (
                                                                <span 
                                                                    data-hover-tooltip={`Hierarchy Level: ${asset.hierarchyLevelName || 'Sub-tier'} (Depth: Level ${asset.hierarchyDepth})`}
                                                                    className={cn(
                                                                        "px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 cursor-pointer whitespace-nowrap",
                                                                        (asset.hierarchyDepth || 0) === 1 ? "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300" :
                                                                        (asset.hierarchyDepth || 0) === 2 ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300" :
                                                                        "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                                                                    )}
                                                                >
                                                                    {asset.hierarchyLevelName || 'Sub-tier'}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {asset.ancestors && asset.ancestors.length > 0 && (
                                                            <div 
                                                                data-hover-tooltip={`Parent Asset: ${asset.ancestors[asset.ancestors.length - 1].name}${asset.hierarchyPath ? ` • Full Hierarchy: ${asset.hierarchyPath}` : ''}`}
                                                                className="flex items-center gap-1 text-[11px] text-muted-foreground truncate mt-0.5 max-w-[220px] cursor-pointer"
                                                            >
                                                                <CornerDownRight className="w-3 h-3 text-violet-500 shrink-0" />
                                                                <span className="truncate">In <strong className="font-medium text-foreground">{asset.ancestors[asset.ancestors.length - 1].name}</strong></span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                            {col.id === 'Hierarchy' && (
                                                <div className="flex flex-col gap-0.5 min-w-[120px] max-w-[190px]">
                                                    <span 
                                                        data-hover-tooltip={asset.hierarchyDepth === 0 || !asset.parentAssetId 
                                                            ? "Root Asset: Top-level primary machine / system" 
                                                            : `Hierarchy Level: ${asset.hierarchyLevelName || 'Sub-tier'} (Depth: Level ${asset.hierarchyDepth})`}
                                                        className={cn(
                                                            "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold w-fit cursor-pointer whitespace-nowrap",
                                                            asset.hierarchyDepth === 0 ? "bg-rose-50 text-rose-700 border border-rose-200" :
                                                            asset.hierarchyDepth === 1 ? "bg-violet-50 text-violet-700 border border-violet-200" :
                                                            asset.hierarchyDepth === 2 ? "bg-amber-50 text-amber-800 border border-amber-200" :
                                                            "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                                        )}
                                                    >
                                                        {asset.hierarchyLevelName || (asset.parentAssetId ? 'Sub-tier' : 'Root Equipment')}
                                                    </span>
                                                    {asset.ancestors && asset.ancestors.length > 0 ? (
                                                        <span 
                                                            data-hover-tooltip={`Full Hierarchy Path: ${asset.hierarchyPath || asset.ancestors.map((a: any) => a.name).join(' › ')}`}
                                                            className="text-[11px] text-muted-foreground truncate cursor-pointer" 
                                                            title={asset.hierarchyPath}
                                                        >
                                                            {asset.ancestors.map((a: any) => a.name).join(' › ')}
                                                        </span>
                                                    ) : asset._count?.children ? (
                                                        <span 
                                                            data-hover-tooltip={`Parent Equipment: Directly encompasses ${asset._count.children} child unit${asset._count.children === 1 ? '' : 's'}`}
                                                            className="text-[11px] text-muted-foreground cursor-pointer"
                                                        >
                                                            Parent of {asset._count.children} unit{asset._count.children === 1 ? '' : 's'}
                                                        </span>
                                                    ) : (
                                                        <span 
                                                            data-hover-tooltip="Standalone Equipment Node (No sub-components linked)"
                                                            className="text-[11px] text-muted-foreground cursor-pointer"
                                                        >
                                                            No sub-assets
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                            {col.id === 'Image' && (
                                                <div 
                                                    className={cn(
                                                        "w-8 h-8 rounded-md bg-muted/50 border border-border flex items-center justify-center overflow-hidden shrink-0 relative group/img cursor-pointer",
                                                        asset.imageUrl ? "hover:ring-2 hover:ring-primary/40 transition-all" : ""
                                                    )}
                                                    onClick={(e) => {
                                                        if (asset.imageUrl) {
                                                            e.stopPropagation();
                                                            setViewerImage({
                                                                url: getAssetImageUrl(asset.imageUrl)!,
                                                                title: asset.name,
                                                                subtitle: asset.category || asset.location?.name
                                                            });
                                                        }
                                                    }}
                                                    data-hover-tooltip={asset.imageUrl ? `Asset Photo: ${asset.name} (Click to open full-size view)` : "No asset photo uploaded"}
                                                    title={asset.imageUrl ? "Click to view full image" : undefined}
                                                >
                                                    {asset.imageUrl ? (
                                                        <>
                                                            <img 
                                                                src={getAssetImageUrl(asset.imageUrl) || ''} 
                                                                alt={asset.name}
                                                                className="w-full h-full object-cover group-hover/img:scale-110 transition-transform" 
                                                                onError={(e) => {
                                                                    e.currentTarget.style.display = 'none';
                                                                    const fallback = e.currentTarget.parentElement?.querySelector('.fallback-box');
                                                                    if (fallback) fallback.classList.remove('hidden');
                                                                }}
                                                            />
                                                            <div className="absolute inset-0 bg-black/25 opacity-0 group-hover/img:opacity-100 flex items-center justify-center transition-opacity">
                                                                <span className="text-[8px] font-bold text-white bg-black/60 px-1 py-0.5 rounded leading-none">View</span>
                                                            </div>
                                                        </>
                                                    ) : null}
                                                    <Box className={cn("w-4 h-4 text-gray-400 fallback-box", asset.imageUrl ? "hidden" : "")} />
                                                </div>
                                            )}
                                            {col.id === 'Location' && (
                                                <div className="flex flex-col gap-0.5 min-w-[140px] max-w-[200px]">
                                                    {asset.location ? (
                                                        <div 
                                                            className="group/loc inline-flex flex-col text-left cursor-pointer"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                navigate(`/locations/${asset.location!.id}`);
                                                            }}
                                                            data-hover-tooltip={`Installed at: ${asset.location.name}${asset.location.hierarchyPath ? ` • Path: ${asset.location.hierarchyPath}` : ''}${asset.location.address ? ` • Address: ${asset.location.address}` : ''}`}
                                                            title={asset.location.hierarchyPath || asset.location.name}
                                                        >
                                                            <div className="flex items-center gap-1.5 text-[13px] font-medium text-foreground group-hover/loc:text-primary transition-colors min-w-0">
                                                                <MapPin className="w-3.5 h-3.5 text-primary shrink-0 transition-transform group-hover/loc:scale-110" />
                                                                <span className="truncate group-hover/loc:underline">{asset.location.name}</span>
                                                            </div>
                                                            {asset.location.ancestors && asset.location.ancestors.length > 0 ? (
                                                                <div className="flex items-center gap-1 text-[11px] text-muted-foreground pl-5 min-w-0">
                                                                    <span className="shrink-0 truncate max-w-[90px]">
                                                                        {asset.location.siteName || asset.location.ancestors[0]?.name}
                                                                    </span>
                                                                    {asset.location.ancestors.length > 1 && (
                                                                        <span className="truncate">
                                                                            › {asset.location.ancestors.slice(1).map((a: any) => a.name).join(' › ')}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <span className="text-[11px] text-muted-foreground pl-5">Top level</span>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <span 
                                                            data-hover-tooltip="No physical location assigned"
                                                            className="text-[13px] text-muted-foreground/60 cursor-default"
                                                        >
                                                            —
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                            {col.id === 'Barcode' && (
                                                <div 
                                                    data-hover-tooltip={asset.barCode ? `Barcode: ${asset.barCode}` : "No barcode assigned"}
                                                    className="flex items-center gap-1.5 text-[13px] text-foreground/80 tabular-nums cursor-pointer whitespace-nowrap"
                                                >
                                                    <Barcode className="w-3.5 h-3.5 opacity-50 shrink-0" />
                                                    <span className={asset.barCode ? '' : 'text-muted-foreground/60'}>{asset.barCode || '—'}</span>
                                                </div>
                                            )}
                                            {col.id === 'Contact' && (
                                                <div className="flex flex-col gap-0.5 min-w-[120px] max-w-[200px]">
                                                    {(asset.contact?.name || asset.custodian?.user?.name) ? (
                                                        <div 
                                                            data-hover-tooltip={`Assigned Custodian: ${asset.contact?.name || asset.custodian?.user?.name}${asset.contact?.phone || asset.custodian?.user?.phone ? ` • Phone: ${asset.contact?.phone || asset.custodian?.user?.phone}` : ''}${asset.contact?.email || asset.custodian?.user?.email ? ` • Email: ${asset.contact?.email || asset.custodian?.user?.email}` : ''}`}
                                                            className="flex items-center gap-2 cursor-pointer"
                                                        >
                                                            <div className="w-6 h-6 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-[10px] font-bold text-primary shrink-0">
                                                                {((asset.contact?.name || asset.custodian?.user?.name || '?')[0]).toUpperCase()}
                                                            </div>
                                                            <div className="min-w-0 flex-1 truncate">
                                                                <p className="text-[13px] font-medium text-foreground truncate">
                                                                    {asset.contact?.name || asset.custodian?.user?.name}
                                                                </p>
                                                                {(asset.contact?.phone || asset.custodian?.user?.phone) && (
                                                                    <a 
                                                                        href={`tel:${asset.contact?.phone || asset.custodian?.user?.phone}`}
                                                                        onClick={(e) => e.stopPropagation()}
                                                                        className="text-[11px] text-emerald-600 hover:underline flex items-center gap-1 font-medium truncate"
                                                                    >
                                                                        <Phone className="w-2.5 h-2.5 shrink-0" />
                                                                        <span className="truncate">{asset.contact?.phone || asset.custodian?.user?.phone}</span>
                                                                    </a>
                                                                )}
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span 
                                                            data-hover-tooltip="No custodian or contact person assigned"
                                                            className="text-[13px] text-muted-foreground/60 cursor-default"
                                                        >
                                                            —
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                            {col.id === 'Status' && (
                                                <span 
                                                    data-hover-tooltip={`Status: ${asset.status || 'OPERATIONAL'} • ${
                                                        asset.status === 'OPERATIONAL' ? 'Equipment is online and fully functioning' :
                                                        asset.status === 'DOWN' ? 'Out of service / critical breakdown - urgent action required' :
                                                        asset.status === 'UNDER_MAINTENANCE' ? 'Currently undergoing active maintenance or servicing' :
                                                        asset.status === 'STANDBY' ? 'Idle and available as secondary or backup machine' :
                                                        asset.status === 'DEGRADED' ? 'Running with limited performance or reduced output' :
                                                        asset.status === 'ARCHIVED' ? 'Decommissioned or archived asset' :
                                                        'Current operational state'
                                                    }`}
                                                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap cursor-pointer ${getStatusStyle(asset.status)}`}
                                                >
                                                    <div className={`w-1.5 h-1.5 rounded-full ${asset.status === 'OPERATIONAL' ? 'bg-emerald-500' : 'bg-current'}`} />
                                                    {asset.status || 'ACTIVE'}
                                                </span>
                                            )}
                                            {col.id === 'Parts' && (
                                                <div className="flex items-center gap-1.5">
                                                    {asset._count?.spareParts ? (
                                                        <span 
                                                            data-hover-tooltip={`Bill of Materials (BOM): ${asset._count.spareParts} linked spare part${asset._count.spareParts === 1 ? '' : 's'} associated with this asset`}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 border border-amber-200/80 text-amber-800 rounded-full text-[11px] font-semibold cursor-pointer"
                                                        >
                                                            <Wrench className="w-3 h-3 text-amber-600" />
                                                            {asset._count.spareParts} {asset._count.spareParts === 1 ? 'part' : 'parts'}
                                                        </span>
                                                    ) : (
                                                        <span 
                                                            data-hover-tooltip="No spare parts currently linked in Bill of Materials (BOM)"
                                                            className="text-muted-foreground/60 text-[13px] cursor-default"
                                                        >
                                                            —
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                            {col.id === 'Files' && (
                                                <div className="flex items-center gap-1.5">
                                                    {asset._count?.attachments ? (
                                                        <span 
                                                            data-hover-tooltip={`Documents & Manuals: ${asset._count.attachments} attached file${asset._count.attachments === 1 ? '' : 's'} (manuals, schematics, specs)`}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-50 border border-purple-200/80 text-purple-800 rounded-full text-[11px] font-semibold cursor-pointer"
                                                        >
                                                            <Paperclip className="w-3 h-3 text-purple-600" />
                                                            {asset._count.attachments} {asset._count.attachments === 1 ? 'file' : 'files'}
                                                        </span>
                                                    ) : (
                                                        <span 
                                                            data-hover-tooltip="No files, manuals, or document attachments uploaded"
                                                            className="text-muted-foreground/60 text-[13px] cursor-default"
                                                        >
                                                            —
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                            {col.id === 'Warranty' && (
                                                <div className="flex items-center gap-1.5">
                                                    {asset.warrantyDocUrl ? (
                                                        <a 
                                                            href={asset.warrantyDocUrl} 
                                                            target="_blank" 
                                                            rel="noreferrer"
                                                            onClick={(e) => e.stopPropagation()}
                                                            data-hover-tooltip="Warranty Certificate: Click to open document in new tab"
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 border border-emerald-200/80 text-emerald-800 hover:bg-emerald-100 rounded-full text-[11px] font-semibold transition-colors cursor-pointer"
                                                            title="View warranty certificate"
                                                        >
                                                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                                            Doc Linked
                                                        </a>
                                                    ) : asset.warrantyExpiry ? (
                                                        <span 
                                                            data-hover-tooltip={`Warranty Expiration Date: ${new Date(asset.warrantyExpiry).toLocaleDateString(undefined, { dateStyle: 'long' })}`}
                                                            className="text-xs text-gray-600 font-medium cursor-pointer"
                                                        >
                                                            Exp: {new Date(asset.warrantyExpiry).toLocaleDateString()}
                                                        </span>
                                                    ) : (
                                                        <span 
                                                            data-hover-tooltip="No warranty details or expiration date recorded"
                                                            className="text-muted-foreground/60 text-[13px] cursor-default"
                                                        >
                                                            —
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                            {['Serial Number', 'Description'].includes(col.id) && (() => {
                                                const val = asset[col.id.charAt(0).toLowerCase() + col.id.slice(1).replace(' ', '')];
                                                return (
                                                    <span 
                                                        data-hover-tooltip={val ? `${col.label || col.id}: ${val}` : `No ${col.label || col.id} recorded`}
                                                        className="text-[13px] text-foreground/80 truncate max-w-[200px] block cursor-pointer whitespace-nowrap"
                                                    >
                                                        {val || <span className="text-muted-foreground/60">—</span>}
                                                    </span>
                                                );
                                            })()}
                                            {col.id === 'Category' && (() => {
                                                const catVal = asset.category || asset.specifications?.segmentClassification || '';
                                                const segCode = asset.specifications?.segment || '';
                                                const segMeta = getSegmentMeta(segCode || catVal) || getAssetSegmentMeta(segCode || catVal);
                                                if (segMeta) {
                                                    return (
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <span 
                                                                data-hover-tooltip={`Segment ${segMeta.code}: ${segMeta.fullName}\n${segMeta.description}`}
                                                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-semibold border ${segMeta.badgeColor}`}
                                                            >
                                                                <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
                                                                {segMeta.code}
                                                            </span>
                                                            <span 
                                                                data-hover-tooltip={segMeta.fullName}
                                                                className="text-[13px] text-foreground/80 truncate max-w-[170px]"
                                                            >
                                                                {segMeta.name}
                                                            </span>
                                                        </div>
                                                    );
                                                }
                                                return (
                                                    <span 
                                                        data-hover-tooltip={catVal ? `Category: ${catVal}` : `No Category recorded`}
                                                        className="text-[13px] text-foreground/80 truncate max-w-[200px] block cursor-pointer whitespace-nowrap"
                                                    >
                                                        {catVal || <span className="text-muted-foreground/60">—</span>}
                                                    </span>
                                                );
                                            })()}
                                        </td>
                                    ))}
                                    <td className={`px-3 py-2 text-right sticky right-0 z-10 transition-colors whitespace-nowrap ${isSelected ? "bg-[color-mix(in_srgb,var(--color-primary)_5%,var(--color-card))]" : "bg-card group-hover:bg-[color-mix(in_srgb,var(--color-muted)_50%,var(--color-card))]"}`} onClick={(e) => e.stopPropagation()}>
                                        <div className="flex items-center justify-end gap-1">
                                            {isViewingArchived || asset.deletedAt ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleRestoreSingle(asset);
                                                        }}
                                                        data-hover-tooltip={`Restore "${asset.name}" to active registry`}
                                                        className="inline-flex items-center justify-center w-8 h-8 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300/80 rounded-lg transition-all active:scale-95 cursor-pointer"
                                                        title={`Restore "${asset.name}" to active registry`}
                                                    >
                                                        <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                                                        <span className="sr-only">Restore</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleDeleteSingle(asset);
                                                        }}
                                                        data-hover-tooltip={`Permanently delete "${asset.name}" from database`}
                                                        className="inline-flex items-center justify-center w-8 h-8 text-red-700 bg-red-50 hover:bg-red-100 border border-red-200/80 rounded-lg transition-all active:scale-95 cursor-pointer"
                                                        title={`Permanently delete "${asset.name}" from database`}
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5 text-red-600" />
                                                        <span className="sr-only">Delete</span>
                                                    </button>
                                                </>
                                            ) : (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleArchiveSingle(asset);
                                                        }}
                                                        data-hover-tooltip={`Archive "${asset.name}" (soft delete)`}
                                                        className="inline-flex items-center justify-center w-8 h-8 text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300/80 rounded-lg transition-all active:scale-95 cursor-pointer"
                                                        title={`Archive "${asset.name}" (soft delete)`}
                                                    >
                                                        <Archive className="w-3.5 h-3.5 text-amber-600" />
                                                        <span className="sr-only">Archive</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleDeleteSingle(asset);
                                                        }}
                                                        data-hover-tooltip={`Permanently delete "${asset.name}" from database`}
                                                        className="inline-flex items-center justify-center w-8 h-8 text-red-700 bg-red-50 hover:bg-red-100 border border-red-200/80 rounded-lg transition-all active:scale-95 cursor-pointer"
                                                        title={`Permanently delete "${asset.name}" from database`}
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5 text-red-600" />
                                                        <span className="sr-only">Delete</span>
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            )})}
                        </tbody>
                    </table>
                </div>

                {/* Load More Button */}
                {hasNextPage && (
                    <div className="py-4 flex justify-center">
                        <button
                            onClick={() => fetchNextPage()}
                            disabled={isFetchingNextPage}
                            className="h-9 px-4 bg-card border border-border rounded-lg text-[13px] font-semibold text-foreground/80 hover:border-primary/80 hover:text-primary transition-all disabled:opacity-50 shadow-sm flex items-center gap-2"
                        >
                            {isFetchingNextPage ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Loading more...
                                </>
                            ) : (
                                'Load More Assets'
                            )}
                        </button>
                    </div>
                )}
            </div>
            </div>
            </>
            )}
        </div>
    )}



            {/* Filters Modal */}
            <AnimatePresence>
                {isFiltersModalOpen && (
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm shadow-[0_0_100px_rgba(0,0,0,0.2)]" onClick={() => setIsFiltersModalOpen(false)} />
                        <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 10 }} className="relative w-full max-w-[600px] bg-card rounded-xl shadow-[0_40px_120px_-20px_rgba(0,0,0,0.3)] flex flex-col overflow-visible" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
                                <h2 className="text-[22px] font-black text-[#1F2937] tracking-tight">Filters</h2>
                                <button onClick={() => setIsFiltersModalOpen(false)} className="text-gray-400 hover:text-foreground transition-colors"><X className="w-5 h-5" /></button>
                            </div>
                            <div className="flex-1 p-6 min-h-[160px] flex flex-col">
                                {activeFilters.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center flex-1 py-12 text-center text-muted-foreground">
                                        <div className="w-16 h-16 bg-muted/50 rounded-full flex items-center justify-center mb-4">
                                            <Filter className="w-8 h-8 text-gray-200" />
                                        </div>
                                        <h3 className="text-base font-bold text-foreground mb-1">No active filters.</h3>
                                        <p className="text-[15px] font-medium opacity-60">Add a filter to refine your view.</p>
                                    </div>
                                ) : (
                                    <div className="flex flex-col gap-4">
                                        {activeFilters.map((filter: any, index: number) => (
                                            <div key={index} className="space-y-2 group animate-in slide-in-from-top-2">
                                                <div className="flex items-center justify-between">
                                                    <label className="text-[13px] font-black text-gray-400 uppercase tracking-widest">{filter.type}</label>
                                                    <button 
                                                        onClick={() => setActiveFilters((prev: any[]) => prev.filter((_: any, i: number) => i !== index))}
                                                        className="text-[11px] font-bold text-gray-400 hover:text-red-500 uppercase tracking-widest flex items-center gap-1.5 transition-colors"
                                                    >
                                                        <X className="w-3 h-3" />
                                                        Remove
                                                    </button>
                                                </div>
                                                <div className="relative">
                                                    <div className="w-full h-11 bg-muted/50 border border-border rounded-lg flex items-center px-4">
                                                        {filter.type === 'Segment' ? (
                                                            <select 
                                                                value={filter.value} 
                                                                onChange={(e) => {
                                                                    const newFilters = [...activeFilters];
                                                                    newFilters[index].value = e.target.value;
                                                                    setActiveFilters(newFilters);
                                                                }}
                                                                className="w-full bg-transparent border-none focus:ring-0 text-sm font-bold text-foreground/90 cursor-pointer"
                                                            >
                                                                <option value="">All Segments</option>
                                                                {assetSegmentsList.map(s => (
                                                                    <option key={s.code} value={s.code}>{s.code}: {s.name}</option>
                                                                ))}
                                                            </select>
                                                        ) : filter.type === 'Status' ? (
                                                            <div className="flex items-center gap-2 bg-card px-3 py-1 border border-blue-200 rounded-md text-primary/90 text-sm font-bold shadow-sm">
                                                                {filter.value}
                                                                <X className="w-3.5 h-3.5 cursor-pointer opacity-50 hover:opacity-100" onClick={() => setActiveFilters((prev: any[]) => prev.map((f: any, i: number) => i === index ? { ...f, value: 'All' } : f))} />
                                                            </div>
                                                        ) : (
                                                            <input 
                                                                type="text" 
                                                                value={filter.value} 
                                                                onChange={(e) => {
                                                                    const newFilters = [...activeFilters];
                                                                    newFilters[index].value = e.target.value;
                                                                    setActiveFilters(newFilters);
                                                                }}
                                                                placeholder={`Enter ${filter.type.toLowerCase()}...`}
                                                                className="w-full bg-transparent border-none focus:ring-0 text-sm font-bold text-foreground/90 placeholder-gray-300"
                                                            />
                                                        )}
                                                        <ChevronDown className="w-4 h-4 text-gray-300 ml-auto" />
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="flex items-center justify-between px-6 py-5 border-t border-gray-100 bg-background rounded-b-xl">
                                <div className="relative">
                                    <button 
                                        onClick={() => setIsAddFilterMenuOpen(!isAddFilterMenuOpen)}
                                        className="h-10 px-4 flex items-center gap-2 bg-card border border-border hover:border-primary/80 rounded-lg text-sm font-bold text-primary transition-all shadow-sm active:scale-95"
                                    >
                                        <Plus className="w-4 h-4" />
                                        Add Filter
                                        <ChevronDown className={cn("w-4 h-4 opacity-50 ml-1 transition-transform duration-200", isAddFilterMenuOpen && "rotate-180")} />
                                    </button>
                                    <AnimatePresence>
                                        {isAddFilterMenuOpen && (
                                            <>
                                                <div className="fixed inset-0 z-[90]" onClick={() => setIsAddFilterMenuOpen(false)} />
                                                <motion.div 
                                                    initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}
                                                    className="absolute left-0 bottom-full mb-2 w-[240px] bg-card rounded-xl shadow-2xl border border-gray-100 z-[100] py-2 overflow-y-auto max-h-[350px] custom-scrollbar"
                                                >
                                                    {[
                                                        'Name', 'Location', 'Area', 'Segment', 'Category', 'Model', 'Barcode', 
                                                        'Serial Number', 'Status', 'Worker', 
                                                        'Additional Workers', 'Assigned Teams', 'Assigned Vendors', 
                                                        'Assigned Customers', 'Manufacturer', 'Created By', 
                                                        'Date Created', 'Purchase Date', 'Service Date', 'Warranty Expiration'
                                                    ].map((opt: string) => (
                                                        <button 
                                                            key={opt} 
                                                            onClick={() => {
                                                                if (!activeFilters.find((f: any) => f.type === opt)) {
                                                                    setActiveFilters([...activeFilters, { type: opt, value: '' }]);
                                                                }
                                                                setIsAddFilterMenuOpen(false);
                                                            }}
                                                            className="w-full text-left px-5 py-3 hover:bg-muted/50 text-[14px] font-bold text-foreground/90 transition-all flex items-center justify-between group"
                                                        >
                                                            {opt}
                                                            <ChevronRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-40 -translate-x-2 group-hover:translate-x-0 transition-all" />
                                                        </button>
                                                    ))}
                                                </motion.div>
                                            </>
                                        )}
                                    </AnimatePresence>
                                </div>
                                <div className="flex items-center gap-3">
                                    <button onClick={() => setIsFiltersModalOpen(false)} className="h-10 px-6 bg-card border border-gray-300 rounded-lg text-sm font-black text-muted-foreground hover:text-foreground/90 transition-colors uppercase tracking-widest">Cancel</button>
                                    <button onClick={() => setIsFiltersModalOpen(false)} className="h-10 px-8 bg-primary hover:bg-primary text-white rounded-lg text-sm font-black transition-all shadow-xl shadow-primary/20 active:scale-95 uppercase tracking-[2px]">Apply</button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>


            {/* Outside Modals */}
            <CreateAssetModal
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
            />
            <AssetHeaderActionsPopover 
                isOpen={isHeaderActionsOpen}
                onClose={() => setIsHeaderActionsOpen(false)}
                anchorRect={headerAnchorRect}
                onImport={() => setIsImportModalOpen(true)}
                onExport={handleExportCsv}
                onExportExcel={exportToExcel}
                onGenerateQR={() => toast.success('Generating QR codes for unnamed assets...')}
                onDownloadLabels={() => toast.success('Downloading QR labels (1" x 2-5/8")...')}
            />
            <ImportAssetsModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                onSuccess={refetchAssets}
            />
            <ColumnPickerPopover 
                isOpen={isColumnsMenuOpen}
                onClose={() => setIsColumnsMenuOpen(false)}
                columns={ALL_COLUMNS}
                visibleColumnIds={visibleColumnIds}
                onToggle={(id: string) => {
                    setVisibleColumnIds((prev: string[]) => 
                        prev.includes(id) ? prev.filter((c: string) => c !== id) : [...prev, id]
                    );
                }}
                anchorRect={columnAnchorRect}
            />
            <QRScannerModal
                isOpen={isScannerOpen}
                onClose={() => setIsScannerOpen(false)}
                onScan={handleScan}
            />
            <ImageViewerModal
                isOpen={!!viewerImage}
                onClose={() => setViewerImage(null)}
                imageUrl={viewerImage?.url || null}
                title={viewerImage?.title || 'Asset Image'}
                subtitle={viewerImage?.subtitle}
            />
        </>
    );
};
