import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
    Search, Plus, MoreHorizontal, ChevronRight, 
    Filter, Users, ChevronDown, List, Map as MapIcon,
    Columns, ArrowUpDown, Settings2, Upload, Download, Trash2,
    RotateCcw, Bookmark, GitBranch, Building2, Layers, Box, CornerDownRight
} from 'lucide-react';
import { usePaginatedLocations, useLocations, useDeleteLocation, useUpdateLocation, useSavedViews, useBulkDeleteLocation } from '../hooks/useData';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { CreateLocationModal } from '../components/CreateLocationModal';
import { AdvancedFiltersModal } from '../components/AdvancedFiltersModal';
import { AssignedToFilterModal } from '../components/AssignedToFilterModal';
import { SortPopover } from '../components/SortPopover';
import { ColumnPickerPopover } from '../components/ColumnPickerPopover';
import { RowActionsPopover } from '../components/RowActionsPopover';
import { SaveViewModal } from '../components/SaveViewModal';
import { HeaderActionsPopover } from '../components/HeaderActionsPopover';
import { LocationsMapView } from '../components/LocationsMapView';
import { LocationsConfigView } from '../components/LocationsConfigView';
import { LocationQRCodeModal } from '../components/LocationQRCodeModal';
import { format } from 'date-fns';
import { TableEmptyState } from '../components/EmptyState';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { MobileLocations } from './MobileLocations';
import { DebouncedSearchInput } from '../components/DebouncedSearchInput';

const ALL_COLUMNS = [
    { id: 'Name', label: 'Name', isMandatory: true },
    { id: 'Hierarchy', label: 'Hierarchy' },
    { id: 'Address', label: 'Address' },
    { id: 'No. of Children', label: 'No. of Children' },
    { id: 'Workers', label: 'Workers' },
    { id: 'Teams', label: 'Teams' },
    { id: 'Customers', label: 'Customers' },
    { id: 'Vendors', label: 'Vendors' },
    { id: 'Date Created', label: 'Date Created' }
];

const formatDateSafe = (dateVal: any, formatStr = 'MM/dd/yy') => {
    if (!dateVal) return '—';
    try {
        const d = new Date(dateVal);
        return isNaN(d.getTime()) ? '—' : format(d, formatStr);
    } catch {
        return '—';
    }
};

import { useUserRole } from '../hooks/useUserRole';

export const LocationsPage = () => {
    const navigate = useNavigate();
    const { canManageData } = useUserRole();
    const queryClient = useQueryClient();
    const [searchQuery, setSearchQuery] = useState('');
    
    const [activeFilters, setActiveFilters] = useState({
        name: '',
        selectedAssignees: [] as string[],
        selectedTeams: [] as string[],
        customerId: '',
        vendorIds: [] as string[],
    });

    const [sortBy, setSortBy] = useState('Date Created');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [isSortOpen, setIsSortOpen] = useState(false);
    const [sortAnchorRect, setSortAnchorRect] = useState<DOMRect | undefined>();

    const [isColumnPickerOpen, setIsColumnPickerOpen] = useState(false);
    const [columnAnchorRect, setColumnAnchorRect] = useState<DOMRect | undefined>();
    const [visibleColumnIds, setVisibleColumnIds] = useState<string[]>(ALL_COLUMNS.map(c => c.id));

    const [isRowActionsOpen, setIsRowActionsOpen] = useState(false);
    const [rowAnchorRect, setRowAnchorRect] = useState<DOMRect | undefined>();
    const [currentRowId, setCurrentRowId] = useState<string | null>(null);
    const [createInitialParentId, setCreateInitialParentId] = useState<string | undefined>();
    const [editingLocation, setEditingLocation] = useState<any>(null);
    const [selectedLocationForQR, setSelectedLocationForQR] = useState<any | null>(null);
    const deleteLocation = useDeleteLocation();
    const updateLocation = useUpdateLocation();
    const bulkDeleteLocation = useBulkDeleteLocation();
    const { createView } = useSavedViews('location');

    const handleUnassignLocation = async (loc: any) => {
        if (!loc) return;
        const parentName = loc.parent?.name || 'parent';
        if (confirm(`Are you sure you want to unassign "${loc.name}" from "${parentName}"? It will become a top-level location.`)) {
            try {
                await updateLocation.mutateAsync({
                    id: loc.id,
                    data: { parentId: null }
                });
                toast.success(`Unassigned "${loc.name}" from parent location!`);
                queryClient.invalidateQueries({ queryKey: ['locations'] });
            } catch (err: any) {
                toast.error(err?.response?.data?.message || 'Failed to unassign location');
            }
        }
    };

    const [isSaveViewModalOpen, setIsSaveViewModalOpen] = useState(false);
    const { views: savedViews } = useSavedViews('location');
    const [isSavedViewsOpen, setIsSavedViewsOpen] = useState(false);

    const [isHeaderActionsOpen, setIsHeaderActionsOpen] = useState(false);
    const [headerActionsAnchorRect, setHeaderActionsAnchorRect] = useState<DOMRect | undefined>();

    const [page, setPage] = useState(1);
    const [activeTab, setActiveTab] = useState<'List' | 'Map' | 'Configuration'>('List');
    const limit = 20;

    const { data, isLoading } = usePaginatedLocations({ 
        search: searchQuery || activeFilters.name, 
        sortBy,
        sortOrder,
        workerIds: activeFilters.selectedAssignees,
        teamIds: activeFilters.selectedTeams,
        customerId: activeFilters.customerId,
        vendorIds: activeFilters.vendorIds,
        page,
        limit,
    });

    const locations = data?.items;
    const meta = data?.meta;

    // Back to page 1 (and drop the selection) whenever the result set changes;
    // otherwise a filter could leave you on an empty page 3.
    const filterKey = JSON.stringify([searchQuery, activeFilters, sortBy, sortOrder]);
    useEffect(() => {
        setPage(1);
        setSelectedRows([]);
    }, [filterKey]);

    // The map shows every location, not only the 20 on the current list page.
    const { data: allLocationsForMap } = useLocations();

    const handleExport = async () => {
        try {
            const response = await import('../lib/api').then(m => m.api.get('/locations/export', { responseType: 'blob' }));
            const url = URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `locations_export_${format(new Date(), 'yyyyMMdd')}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        } catch {
            toast.error('Export failed');
        }
    };

    const importInputRef = useRef<HTMLInputElement>(null);
    const [isImporting, setIsImporting] = useState(false);

    const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
        if (!['.csv', '.xlsx', '.xls'].includes(ext)) {
            toast.error('Only .csv, .xlsx, or .xls files are supported for import.');
            e.target.value = '';
            return;
        }
        if (file.size > 10 * 1024 * 1024) {
            toast.error('File size exceeds the 10MB limit.');
            e.target.value = '';
            return;
        }

        setIsImporting(true);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const { api } = await import('../lib/api');
            const res = await api.post('/locations/import', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
            const failed: { row: number; reason: string }[] = res.data?.errors || [];
            if (failed.length > 0) {
                // Nothing is saved when any row has a problem: list the rows to fix.
                const shown = failed.slice(0, 5).map(e => `Row ${e.row}: ${e.reason}`).join('\n');
                const more = failed.length > 5 ? `\n…and ${failed.length - 5} more` : '';
                toast.error(`Nothing was imported. Fix these rows and try again:\n${shown}${more}`, { duration: 12000 });
            } else {
                toast.success(res.data?.message || 'Import successful!');
                queryClient.invalidateQueries({ queryKey: ['locations'] });
            }
        } catch (err: any) {
            toast.error(err?.response?.data?.message || 'Import failed');
        } finally {
            setIsImporting(false);
            e.target.value = '';
        }
    };



    const [isImportMenuOpen, setIsImportMenuOpen] = useState(false);


    const handleDeleteSelected = async () => {
        if (selectedRows.length === 0) return;
        if (!window.confirm(`Are you sure you want to permanently delete these ${selectedRows.length} locations?`)) return;
        
        try {
            await bulkDeleteLocation.mutateAsync(selectedRows);
            setSelectedRows([]);
        } catch (error) {
            console.error(error);
        }
    };

    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isFiltersModalOpen, setIsFiltersModalOpen] = useState(false);
    const [isAssignedToModalOpen, setIsAssignedToModalOpen] = useState(false);
    const [selectedRows, setSelectedRows] = useState<string[]>([]);

    const filteredLocations = locations;

    const toggleRow = (id: string) => {
        setSelectedRows(prev => 
            prev.includes(id) ? prev.filter(rowId => rowId !== id) : [...prev, id]
        );
    };

    const toggleAll = () => {
        if (selectedRows.length === (filteredLocations?.length || 0)) {
            setSelectedRows([]);
        } else {
            setSelectedRows(filteredLocations?.map(l => l.id) || []);
        }
    };

    const handleResetFilters = () => {
        setSearchQuery('');
        setActiveFilters({
            name: '',
            selectedAssignees: [],
            selectedTeams: [],
            customerId: '',
            vendorIds: [],
        });
    };

    const isMobile = useMediaQuery('(max-width: 768px)');

    return (
        <>
            {isMobile ? (
                <MobileLocations 
                    locations={locations || []}
                    isLoading={isLoading}
                    onSelectLocation={(id) => navigate(`/locations/${id}`)}
                    onOpenCreateModal={() => {
                        setEditingLocation(null);
                        setCreateInitialParentId(undefined);
                        setIsCreateModalOpen(true);
                    }}
                    onExport={handleExport}
                    activeFilters={activeFilters}
                    setActiveFilters={setActiveFilters}
                    sortBy={sortBy}
                    setSortBy={setSortBy}
                    sortOrder={sortOrder}
                    setSortOrder={setSortOrder}
                    activeTab={activeTab}
                    setActiveTab={setActiveTab}
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    savedViews={savedViews || []}
                    visibleColumnIds={visibleColumnIds}
                    setVisibleColumnIds={setVisibleColumnIds}
                    onEditLocation={(loc) => {
                        setEditingLocation(loc);
                        setIsCreateModalOpen(true);
                    }}
                    onDeleteLocation={(id) => {
                        const targetLoc = locations?.find(l => l.id === id);
                        const assetCount = targetLoc?._count?.assets ?? 0;
                        let msg = 'Are you sure you want to delete this location?';
                        if (assetCount > 0) {
                            msg += `\n\n⚠️ SAFEGUARD: This room currently houses ${assetCount} active machine(s). Deleting it will affect these assets.`;
                        }
                        if (confirm(msg)) {
                            deleteLocation.mutate(id);
                        }
                    }}
                    onAddSubLocation={(id) => {
                        setCreateInitialParentId(id);
                        setIsCreateModalOpen(true);
                    }}
                    onPrintQR={(loc) => setSelectedLocationForQR(loc)}
                    onSaveView={() => setIsSaveViewModalOpen(true)}
                />
            ) : (
                <div className="flex flex-col h-full bg-transparent overflow-hidden font-sans">
            {/* Main Header */}
            <header className="h-10 border-b border-slate-100 flex items-center justify-between px-4 shrink-0 bg-card gap-3">
                <div className="flex items-center gap-3 h-full min-w-0">
                    <h1 className="text-[18px] font-semibold text-primary tracking-tight whitespace-nowrap shrink-0">Locations</h1>
                    <div className="relative shrink-0">
                        <button 
                            onClick={() => {
                                setIsSavedViewsOpen(!isSavedViewsOpen);
                            }}
                            className="flex items-center gap-1.5 px-2.5 py-1 bg-teal-50/80 hover:bg-teal-100/90 text-teal-900 border border-teal-200/90 rounded-lg text-xs font-bold transition-all shadow-2xs active:scale-95 whitespace-nowrap"
                        >
                            <Settings2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                            <span>Default View</span>
                            <ChevronDown className={cn("w-3.5 h-3.5 text-teal-600 transition-transform opacity-80 shrink-0", isSavedViewsOpen && "rotate-180")} />
                        </button>
                        
                        <AnimatePresence>
                            {isSavedViewsOpen && (
                                <>
                                    <div className="fixed inset-0 z-[110]" onClick={() => setIsSavedViewsOpen(false)} />
                                    <motion.div 
                                        initial={{ opacity: 0, y: 8, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 8, scale: 0.95 }}
                                        className="absolute top-full left-0 mt-2 w-56 bg-card rounded-xl shadow-2xl ring-1 ring-black/5 z-[120] overflow-hidden"
                                    >
                                        <div className="p-1">
                                            <div className="px-3 py-2 text-[11px] font-black text-slate-400 uppercase tracking-widest">Your Saved Views</div>
                                            <button 
                                                onClick={() => { setIsSavedViewsOpen(false); handleResetFilters(); }}
                                                className="w-full text-left px-3 py-2.5 rounded-lg text-[13px] font-semibold text-primary bg-primary/5 hover:bg-primary/10 transition-colors flex items-center justify-between"
                                            >
                                                Default View
                                                <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                                            </button>
                                            {savedViews?.map((view: any) => (
                                                <button 
                                                    key={view.id}
                                                    onClick={() => {
                                                        const config = view.config;
                                                        if (config.filters) setActiveFilters(config.filters);
                                                        if (config.search !== undefined) setSearchQuery(config.search);
                                                        if (config.visibleColumns) setVisibleColumnIds(config.visibleColumns);
                                                        if (config.sortBy) setSortBy(config.sortBy);
                                                        if (config.sortOrder) setSortOrder(config.sortOrder);
                                                        setIsSavedViewsOpen(false);
                                                    }}
                                                    className="w-full text-left px-3 py-2.5 rounded-lg text-[13px] font-semibold text-slate-600 hover:bg-transparent transition-colors"
                                                >
                                                    {view.name}
                                                </button>
                                            ))}
                                            {savedViews?.length === 0 && (
                                                <div className="px-3 py-4 text-center">
                                                    <p className="text-[11px] text-slate-400 font-bold italic">No custom views saved yet.</p>
                                                </div>
                                            )}
                                        </div>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>
                    
                    <nav className="flex items-center h-full gap-4 shrink-0">
                        {['List', 'Map', 'Configuration'].map((tab) => (
                            <button
                                key={tab}
                                onClick={() => setActiveTab(tab as any)}
                                className={cn(
                                    "relative h-full px-1 text-[13px] font-medium transition-colors flex items-center whitespace-nowrap",
                                    activeTab === tab ? "text-primary" : "text-muted-foreground hover:text-slate-800"
                                )}
                            >
                                {tab === 'List' && <List className="w-3.5 h-3.5 mr-1.5 shrink-0" />}
                                {tab === 'Map' && <MapIcon className="w-3.5 h-3.5 mr-1.5 shrink-0" />}
                                {tab === 'Configuration' && <Settings2 className="w-3.5 h-3.5 mr-1.5 shrink-0" />}
                                {tab}
                                {activeTab === tab && (
                                    <motion.div 
                                        layoutId="tab-underline"
                                        className="absolute bottom-0 left-0 right-0 h-[2px] bg-primary"
                                    />
                                )}
                            </button>
                        ))}
                    </nav>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    {canManageData && (
                        <div className="flex items-center gap-1.5">
                            {/* Hidden import input */}
                            <input
                                ref={importInputRef}
                                type="file"
                                accept=".csv,.xlsx,.xls"
                                className="hidden"
                                onChange={handleImport}
                            />
                            <button
                                onClick={() => importInputRef.current?.click()}
                                disabled={isImporting}
                                className="bg-emerald-50/90 hover:bg-emerald-100 text-emerald-900 border border-emerald-300/80 h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-bold transition-all shadow-2xs active:scale-95 disabled:opacity-50 whitespace-nowrap"
                            >
                                <Upload className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>{isImporting ? 'Importing...' : 'Import'}</span>
                            </button>
                            <button 
                                onClick={handleExport}
                                className="bg-sky-50/90 hover:bg-sky-100 text-sky-900 border border-sky-300/80 h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-bold transition-all shadow-2xs active:scale-95 whitespace-nowrap"
                            >
                                <Download className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                <span>Export</span>
                            </button>
                            <button
                                onClick={() => setActiveTab('Configuration')}
                                className={cn(
                                    "h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-bold transition-all shadow-2xs active:scale-95 border whitespace-nowrap",
                                    activeTab === 'Configuration'
                                        ? "bg-indigo-600 text-white border-indigo-700 shadow-indigo-200"
                                        : "bg-indigo-50/90 hover:bg-indigo-100 text-indigo-900 border-indigo-300/80"
                                )}
                            >
                                <GitBranch className={cn("w-3.5 h-3.5 shrink-0", activeTab === 'Configuration' ? "text-white" : "text-indigo-600")} />
                                <span>Configure Location</span>
                            </button>
                            <button 
                                onClick={() => {
                                    setEditingLocation(null);
                                    setIsCreateModalOpen(true);
                                }}
                                className="bg-primary hover:bg-primary/90 text-white px-3 h-8 rounded-lg flex items-center gap-1.5 text-xs font-semibold transition-all shadow-sm active:scale-95 whitespace-nowrap"
                            >
                                <Plus className="w-3.5 h-3.5 shrink-0" />
                                <span>Create Location</span>
                            </button>
                            <button 
                                onClick={(e) => {
                                    setHeaderActionsAnchorRect(e.currentTarget.getBoundingClientRect());
                                    setIsHeaderActionsOpen(true);
                                }}
                                className="bg-card border border-border h-8 w-8 rounded-lg flex items-center justify-center hover:bg-muted/50 transition-colors shadow-sm shrink-0"
                            >
                                <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
                            </button>
                        </div>
                    )}
                </div>
            </header>

            {/* Sub-Header / Action Bar */}
            {activeTab !== 'Configuration' && (
                <>
                <div className="h-9 border-b border-slate-100 flex items-center justify-between px-4 shrink-0 bg-card">
                <div className="flex items-center gap-3">
                    <div className="text-xs font-medium text-muted-foreground">
                        <span className="text-foreground font-bold">{meta?.totalItems ?? filteredLocations?.length ?? 0}</span> {(meta?.totalItems ?? filteredLocations?.length ?? 0) === 1 ? 'result' : 'results'}
                    </div>
                    {selectedRows.length > 0 && canManageData && (
                        <button 
                            onClick={handleDeleteSelected}
                            className="flex items-center gap-1.5 bg-red-50 text-red-600 px-3 py-1 rounded-lg text-xs font-bold hover:bg-red-100 transition-all border border-red-100 shadow-sm"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete ({selectedRows.length})
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-4">
                    <button 
                        onClick={(e) => {
                            setSortAnchorRect(e.currentTarget.getBoundingClientRect());
                            setIsSortOpen(true);
                        }}
                        className="flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-foreground transition-colors whitespace-nowrap"
                    >
                        <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                        Sort: {sortBy}
                    </button>
                    <button 
                        onClick={(e) => {
                            setColumnAnchorRect(e.currentTarget.getBoundingClientRect());
                            setIsColumnPickerOpen(true);
                        }}
                        className="flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-foreground transition-colors whitespace-nowrap"
                    >
                        <Columns className="w-3.5 h-3.5 text-slate-400" />
                        Columns
                    </button>
                    <DebouncedSearchInput
                        value={searchQuery}
                        onChange={setSearchQuery}
                        placeholder="Search name, address, description..."
                        className="w-[230px]"
                    />
                </div>
            </div>

            {/* Filter Bar */}
            <div className="h-9 border-b border-slate-100 flex items-center justify-between px-4 shrink-0 bg-card">
                <div className="flex items-center gap-2 flex-wrap">
                    <button 
                        onClick={() => setIsFiltersModalOpen(true)}
                        className={cn(
                            "h-7 px-3 rounded-lg flex items-center gap-1.5 text-xs font-bold border transition-all shadow-xs active:scale-95",
                            (activeFilters.name || activeFilters.customerId || activeFilters.vendorIds?.length)
                                ? "bg-amber-500 hover:bg-amber-600 text-white border-amber-600 shadow-amber-200/50" 
                                : "bg-amber-50/90 hover:bg-amber-100/90 text-amber-900 border-amber-300/80 shadow-amber-100/40"
                        )}
                    >
                        <Filter className={cn("w-3 h-3", (activeFilters.name || activeFilters.customerId || activeFilters.vendorIds?.length) ? "text-white" : "text-amber-600")} />
                        <span>Filters</span>
                        {(Boolean(activeFilters.name) || Boolean(activeFilters.customerId) || (activeFilters.vendorIds?.length || 0) > 0) && (
                            <span className="px-1.5 py-0.2 bg-white text-amber-900 rounded-full text-[10px] font-black leading-none shadow-xs">
                                {(activeFilters.name ? 1 : 0) + (activeFilters.customerId ? 1 : 0) + (activeFilters.vendorIds?.length || 0)}
                            </span>
                        )}
                    </button>
                    <button 
                        onClick={() => setIsAssignedToModalOpen(true)}
                        className={cn(
                            "h-7 px-3 rounded-lg flex items-center gap-1.5 text-xs font-bold border transition-all shadow-xs active:scale-95",
                            ((activeFilters.selectedAssignees?.length || 0) + (activeFilters.selectedTeams?.length || 0)) > 0 
                                ? "bg-pink-600 hover:bg-pink-700 text-white border-pink-700 shadow-pink-200/50" 
                                : "bg-pink-50/90 hover:bg-pink-100/90 text-pink-900 border-pink-200/90 shadow-pink-100/40"
                        )}
                    >
                        <Users className={cn("w-3 h-3", ((activeFilters.selectedAssignees?.length || 0) + (activeFilters.selectedTeams?.length || 0)) > 0 ? "text-white" : "text-pink-600")} />
                        <span>Assigned To</span>
                        {((activeFilters.selectedAssignees?.length || 0) + (activeFilters.selectedTeams?.length || 0)) > 0 && (
                            <span className="px-1.5 py-0.2 bg-white text-pink-900 rounded-full text-[10px] font-black leading-none shadow-xs">
                                {(activeFilters.selectedAssignees?.length || 0) + (activeFilters.selectedTeams?.length || 0)}
                            </span>
                        )}
                        <ChevronDown className={cn("w-3 h-3 transition-transform opacity-80", ((activeFilters.selectedAssignees?.length || 0) + (activeFilters.selectedTeams?.length || 0)) > 0 ? "text-pink-200" : "text-pink-600")} />
                    </button>
                    <button 
                        onClick={handleResetFilters}
                        className="group h-7 flex items-center gap-1.5 px-2.5 bg-orange-50 hover:bg-orange-100 text-orange-800 hover:text-orange-950 border border-orange-300/80 rounded-lg text-xs font-bold transition-all shadow-xs active:scale-95"
                        title="Reset all filters"
                    >
                        <RotateCcw className="w-3 h-3 text-orange-600 group-hover:text-orange-800 transition-transform group-hover:-rotate-45" />
                        <span>Reset Filters</span>
                    </button>
                </div>

                <button 
                    onClick={() => setIsSaveViewModalOpen(true)}
                    className="h-7 flex items-center gap-1.5 px-3 bg-sky-50 hover:bg-sky-100 border border-sky-300/80 text-sky-800 hover:text-sky-950 rounded-lg text-xs font-bold transition-all shadow-xs active:scale-95"
                >
                    <Bookmark className="w-3 h-3 text-sky-600" />
                    <span>Save View</span>
                </button>
            </div>
            </>
            )}

            {/* Content Area */}
            <main className={cn(
                "flex-1 bg-transparent/30",
                activeTab === 'List' ? "overflow-auto" : "flex flex-col h-full min-h-[600px] overflow-hidden"
            )}>
                {activeTab === 'List' ? (
                    <div className="min-w-full">
                        <table className="w-full border-collapse text-left">
                            <thead className="sticky top-0 bg-primary shadow-sm z-10">
                                <tr>
                                    <th className="w-10 px-3 py-2.5">
                                        <input 
                                            type="checkbox" 
                                            checked={locations?.length ? selectedRows.length === locations.length : false}
                                            onChange={toggleAll}
                                            className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary" 
                                        />
                                    </th>
                                    {visibleColumnIds.includes('Name') && <th className="px-2.5 py-2.5 text-[11px] font-black text-white/90 uppercase tracking-wider whitespace-nowrap">Name</th>}
                                    {visibleColumnIds.includes('Hierarchy') && <th className="px-2.5 py-2.5 text-[11px] font-black text-white/90 uppercase tracking-wider whitespace-nowrap">Hierarchy</th>}
                                    {visibleColumnIds.includes('Address') && <th className="px-2.5 py-2.5 text-[11px] font-black text-white/90 uppercase tracking-wider whitespace-nowrap">Address</th>}
                                    {visibleColumnIds.includes('No. of Children') && <th className="px-2.5 py-2.5 text-[11px] font-black text-white/90 uppercase tracking-wider whitespace-nowrap">No. of Children</th>}
                                    {visibleColumnIds.includes('Workers') && <th className="px-2.5 py-2.5 text-[11px] font-black text-white/90 uppercase tracking-wider whitespace-nowrap text-center">Workers</th>}
                                    {visibleColumnIds.includes('Teams') && <th className="px-2.5 py-2.5 text-[11px] font-black text-white/90 uppercase tracking-wider whitespace-nowrap text-center">Teams</th>}
                                    {visibleColumnIds.includes('Customers') && <th className="px-2.5 py-2.5 text-[11px] font-black text-white/90 uppercase tracking-wider whitespace-nowrap text-center">Customers</th>}
                                    {visibleColumnIds.includes('Vendors') && <th className="px-2.5 py-2.5 text-[11px] font-black text-white/90 uppercase tracking-wider whitespace-nowrap text-center">Vendors</th>}
                                    {visibleColumnIds.includes('Date Created') && <th className="px-2.5 py-2.5 text-[11px] font-black text-white/90 uppercase tracking-wider whitespace-nowrap">Date Created</th>}
                                    <th className="w-10 px-2.5 py-2.5"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-card">
                                <AnimatePresence mode="popLayout">
                                    {isLoading ? (
                                        [1, 2, 3, 4, 5].map(i => (
                                            <tr key={i} className="animate-pulse">
                                                <td colSpan={10} className="px-6 py-4">
                                                    <div className="h-6 bg-muted rounded w-full" />
                                                </td>
                                            </tr>
                                        ))
                                    ) : filteredLocations?.length === 0 ? (
                                        <TableEmptyState
                                            variant="location"
                                            colSpan={10}
                                            title="No locations found"
                                            description="Try adjusting your search or filters."
                                        />
                                    ) : (
                                        filteredLocations?.map((location) => (
                                            <motion.tr 
                                                key={location.id}
                                                layout
                                                initial={{ opacity: 0 }}
                                                animate={{ opacity: 1 }}
                                                exit={{ opacity: 0 }}
                                                className={cn(
                                                    "group hover:bg-transparent/80 transition-colors cursor-pointer",
                                                    selectedRows.includes(location.id) && "bg-blue-50/50"
                                                )}
                                                onClick={() => navigate(`/locations/${location.id}`)}
                                            >
                                                <td className="px-3 py-2.5">
                                                    <div className="flex items-center gap-2">
                                                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-muted-foreground transition-colors" />
                                                    <input 
                                                        type="checkbox" 
                                                        checked={selectedRows.includes(location.id)}
                                                        onChange={() => toggleRow(location.id)}
                                                        className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary"
                                                        onClick={(e) => e.stopPropagation()}
                                                    />
                                                    </div>
                                                </td>
                                                {visibleColumnIds.includes('Name') && (
                                                    <td className="px-2.5 py-2.5">
                                                        <span 
                                                            data-hover-tooltip={`Location: ${location.name}${location.description ? ` • ${location.description}` : ''}${location.hierarchyPath ? ` • Path: ${location.hierarchyPath}` : ''}`}
                                                            className="text-[13px] font-semibold text-foreground/90 group-hover:text-primary transition-colors truncate max-w-[160px] inline-block cursor-pointer"
                                                        >
                                                            {location.name}
                                                        </span>
                                                    </td>
                                                )}
                                                {visibleColumnIds.includes('Hierarchy') && (
                                                    <td className="px-2.5 py-2.5">
                                                        {!location.parentId || !location.parent ? (
                                                            <div className="flex items-center gap-1.5">
                                                                <span 
                                                                    data-hover-tooltip="Level 1: Main Parent / Root Facility (Top of hierarchy)"
                                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800 shadow-2xs cursor-pointer"
                                                                >
                                                                    <Building2 className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                                                    Level 1 • Main Parent
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <div className="flex flex-col gap-0.5 max-w-[240px]">
                                                                {location.ancestors && location.ancestors.length > 1 && (
                                                                    <div
                                                                        title={`Full path: ${location.hierarchyPath} > ${location.name}`}
                                                                        className="text-[11px] text-muted-foreground truncate"
                                                                    >
                                                                        {location.ancestors.slice(0, -1).map((a: any) => a.name).join(' › ')} ›
                                                                    </div>
                                                                )}
                                                                <div className="flex items-center gap-1.5 min-w-0">
                                                                    <span 
                                                                        data-hover-tooltip={`Nested Level ${location.level || 'Child'} within ${location.parent?.name || 'facility'}`}
                                                                        className={cn(
                                                                            "text-[10px] font-extrabold px-1.5 py-0.2 rounded border shrink-0 tracking-wider uppercase cursor-pointer",
                                                                            location.level === 2 ? "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800" :
                                                                            location.level === 3 ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800" :
                                                                            "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                                                                        )}
                                                                    >
                                                                        {location.level ? `Level ${location.level}` : 'Child'}
                                                                    </span>
                                                                    <span 
                                                                        title={`Parent: ${location.parent?.name}`}
                                                                        className="text-[13px] font-medium text-slate-700 dark:text-slate-200 truncate min-w-0"
                                                                    >
                                                                        {location.parent?.name}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </td>
                                                )}
                                                {visibleColumnIds.includes('Address') && (
                                                    <td className="px-2.5 py-2.5">
                                                        <span 
                                                            data-hover-tooltip={location.address ? `Address: ${location.address}` : undefined}
                                                            className="text-[13px] text-slate-600 truncate max-w-[160px] block cursor-pointer"
                                                        >
                                                            {location.address || '—'}
                                                        </span>
                                                    </td>
                                                )}
                                                {visibleColumnIds.includes('No. of Children') && (
                                                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                                                        {(() => {
                                                            const direct = location.directChildrenCount ?? location._count?.children ?? 0;
                                                            const total = location.totalChildrenCount ?? direct;
                                                            if (direct === 0) {
                                                                return (
                                                                    <span 
                                                                        data-hover-tooltip="No child locations nested under this location"
                                                                        className="text-[13px] text-muted-foreground/50 font-medium cursor-pointer"
                                                                    >
                                                                        0 units
                                                                    </span>
                                                                );
                                                            }
                                                            return (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setActiveTab('Configuration');
                                                                    }}
                                                                    data-hover-tooltip={`Hierarchy Breakdown: ${direct} direct child location${direct === 1 ? '' : 's'} (${total} total nested units across all sub-levels)`}
                                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-bold bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 transition-all cursor-pointer shadow-2xs group-hover:scale-102"
                                                                >
                                                                    <span>{direct} {direct === 1 ? 'unit' : 'units'}</span>
                                                                    {total > direct && (
                                                                        <span className="text-[10px] text-muted-foreground font-semibold">
                                                                            ({total} total)
                                                                        </span>
                                                                    )}
                                                                </button>
                                                            );
                                                        })()}
                                                    </td>
                                                )}
                                                {visibleColumnIds.includes('Workers') && (
                                                    <td className="px-2.5 py-2.5 text-center">
                                                        <span 
                                                            data-hover-tooltip={`${location._count?.workers || 0} assigned worker${(location._count?.workers || 0) === 1 ? '' : 's'} stationed at ${location.name}`}
                                                            className="text-[13px] text-slate-600 cursor-pointer inline-block"
                                                        >
                                                            {location._count?.workers || 0}
                                                        </span>
                                                    </td>
                                                )}
                                                {visibleColumnIds.includes('Teams') && (
                                                    <td className="px-2.5 py-2.5 text-center">
                                                        <span 
                                                            data-hover-tooltip={`${location._count?.teams || 0} maintenance team${(location._count?.teams || 0) === 1 ? '' : 's'} allocated to ${location.name}`}
                                                            className="text-[13px] text-slate-600 cursor-pointer inline-block"
                                                        >
                                                            {location._count?.teams || 0}
                                                        </span>
                                                    </td>
                                                )}
                                                {visibleColumnIds.includes('Customers') && (
                                                    <td className="px-2.5 py-2.5 text-center">
                                                        <span 
                                                            data-hover-tooltip={`${location._count?.customers || 0} linked customer${(location._count?.customers || 0) === 1 ? '' : 's'} associated with ${location.name}`}
                                                            className="text-[13px] text-slate-600 cursor-pointer inline-block"
                                                        >
                                                            {location._count?.customers || 0}
                                                        </span>
                                                    </td>
                                                )}
                                                {visibleColumnIds.includes('Vendors') && (
                                                    <td className="px-2.5 py-2.5 text-center">
                                                        <span 
                                                            data-hover-tooltip={`${location._count?.vendors || 0} approved external vendor${(location._count?.vendors || 0) === 1 ? '' : 's'} servicing ${location.name}`}
                                                            className="text-[13px] text-slate-600 cursor-pointer inline-block"
                                                        >
                                                            {location._count?.vendors || 0}
                                                        </span>
                                                    </td>
                                                )}
                                                {visibleColumnIds.includes('Date Created') && (
                                                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                                                        <div 
                                                            data-hover-tooltip={`Created on ${formatDateSafe(location.createdAt, 'PPP') || 'N/A'}`}
                                                            className="flex items-center gap-1.5 cursor-pointer"
                                                        >
                                                            <span className="text-[13px] text-slate-600">
                                                                {formatDateSafe(location.createdAt, 'dd MMM yyyy')}
                                                            </span>
                                                        </div>
                                                    </td>
                                                )}
                                                <td className="px-2.5 py-2.5 text-right">
                                                    <button 
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setRowAnchorRect(e.currentTarget.getBoundingClientRect());
                                                            setCurrentRowId(location.id);
                                                            setIsRowActionsOpen(true);
                                                        }}
                                                        className="w-8 h-8 flex items-center justify-center hover:bg-card rounded-lg transition-all text-slate-400 hover:text-slate-600 opacity-0 group-hover:opacity-100"
                                                    >
                                                        <MoreHorizontal className="w-5 h-5" />
                                                    </button>
                                                </td>
                                            </motion.tr>
                                        ))
                                    )}
                                </AnimatePresence>
                            </tbody>
                        </table>
                        
                        {meta && meta.totalPages > 1 && (
                            <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-card">
                                <div className="text-[13px] text-slate-500">
                                    Showing {((meta.currentPage - 1) * meta.itemsPerPage) + 1} to {Math.min(meta.currentPage * meta.itemsPerPage, meta.totalItems)} of {meta.totalItems} entries
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => setPage(p => Math.max(1, p - 1))}
                                        disabled={meta.currentPage === 1}
                                        className="px-3 py-1.5 border border-border rounded-md text-[13px] font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted transition-colors"
                                    >
                                        Previous
                                    </button>
                                    <div className="text-[13px] font-medium px-2">
                                        Page {meta.currentPage} of {meta.totalPages}
                                    </div>
                                    <button
                                        onClick={() => setPage(p => Math.min(meta.totalPages, p + 1))}
                                        disabled={meta.currentPage === meta.totalPages}
                                        className="px-3 py-1.5 border border-border rounded-md text-[13px] font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted transition-colors"
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                ) : activeTab === 'Map' ? (
                    <LocationsMapView locations={(allLocationsForMap as any[]) || locations || []} isLoading={isLoading} />
                ) : (
                    <LocationsConfigView 
                        onOpenCreateModal={(parentId) => {
                            setEditingLocation(null);
                            setCreateInitialParentId(parentId);
                            setIsCreateModalOpen(true);
                        }}
                        onEditLocation={(loc) => {
                            setEditingLocation(loc);
                            setIsCreateModalOpen(true);
                        }}
                    />
                )}
            </main>
        </div>
    )}

            <CreateLocationModal 
                isOpen={isCreateModalOpen} 
                onClose={() => {
                    setIsCreateModalOpen(false);
                    setCreateInitialParentId(undefined);
                    setEditingLocation(null);
                }} 
                initialParentId={createInitialParentId}
                location={editingLocation}
            />

            <AdvancedFiltersModal 
                isOpen={isFiltersModalOpen}
                onClose={() => setIsFiltersModalOpen(false)}
                onApply={(filters) => {
                    setActiveFilters(filters);
                    console.log('Applying filters:', filters);
                }}
                activeFilters={activeFilters}
            />

            <AssignedToFilterModal 
                isOpen={isAssignedToModalOpen}
                onClose={() => setIsAssignedToModalOpen(false)}
                onSave={(ids) => {
                    setActiveFilters(prev => ({ ...prev, selectedAssignees: ids }));
                    console.log('Assigned to ids:', ids);
                }}
                initialSelectedIds={activeFilters.selectedAssignees}
            />

            <SortPopover 
                isOpen={isSortOpen}
                onClose={() => setIsSortOpen(false)}
                sortBy={sortBy}
                sortOrder={sortOrder}
                onSortChange={setSortBy}
                onOrderChange={setSortOrder}
                anchorRect={sortAnchorRect}
            />

            <ColumnPickerPopover 
                isOpen={isColumnPickerOpen}
                onClose={() => setIsColumnPickerOpen(false)}
                columns={ALL_COLUMNS}
                visibleColumnIds={visibleColumnIds}
                onToggle={(id) => {
                    setVisibleColumnIds(prev => 
                        prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
                    );
                }}
                anchorRect={columnAnchorRect}
            />

            <RowActionsPopover 
                isOpen={isRowActionsOpen}
                onClose={() => setIsRowActionsOpen(false)}
                onAddSubLocation={() => {
                    setCreateInitialParentId(currentRowId || undefined);
                    setIsCreateModalOpen(true);
                }}
                onEdit={() => {
                    const loc = filteredLocations?.find(l => l.id === currentRowId);
                    if (loc) {
                        setEditingLocation(loc);
                        setIsCreateModalOpen(true);
                    }
                }}
                onUnassign={(() => {
                    const loc = filteredLocations?.find(l => l.id === currentRowId);
                    return loc?.parentId ? () => handleUnassignLocation(loc) : undefined;
                })()}
                onPrintQR={() => {
                    const loc = filteredLocations?.find(l => l.id === currentRowId);
                    if (loc) {
                        setSelectedLocationForQR(loc);
                    }
                }}
                onDelete={() => {
                    const loc = filteredLocations?.find(l => l.id === currentRowId);
                    const assetCount = loc?._count?.assets ?? 0;
                    const childCount = loc?.totalChildrenCount ?? loc?._count?.children ?? 0;
                    let confirmMsg = `Are you sure you want to delete "${loc?.name || 'this location'}"?`;
                    if (assetCount > 0 || childCount > 0) {
                        confirmMsg += `\n\n⚠️ SAFEGUARD WARNING: This location houses ${assetCount} active machine(s) and ${childCount} sub-area(s). Deleting it will affect these assets and related work orders.`;
                    }
                    if (currentRowId && confirm(confirmMsg)) {
                        deleteLocation.mutate(currentRowId);
                    }
                }}
                anchorRect={rowAnchorRect}
            />

            <LocationQRCodeModal
                isOpen={!!selectedLocationForQR}
                onClose={() => setSelectedLocationForQR(null)}
                location={selectedLocationForQR}
            />

            <SaveViewModal 
                isOpen={isSaveViewModalOpen}
                onClose={() => setIsSaveViewModalOpen(false)}
                onSave={(name) => {
                    createView.mutate({
                        name,
                        entityType: 'location',
                        config: {
                            filters: activeFilters,
                            search: searchQuery,
                            visibleColumns: visibleColumnIds,
                            sortBy,
                            sortOrder
                        }
                    });
                    setIsSaveViewModalOpen(false);
                }}
            />

            <HeaderActionsPopover 
                isOpen={isHeaderActionsOpen}
                onClose={() => setIsHeaderActionsOpen(false)}
                onImport={() => importInputRef.current?.click()}
                onExport={handleExport}
                anchorRect={headerActionsAnchorRect}
            />
        </>
    );
};
