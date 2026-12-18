import { useState } from 'react';
import { 
    Activity, Search, 
    Gauge, Zap, 
    Settings2,
    BarChart3, Thermometer, Timer, GripVertical, Check, X, Plus as PlusIcon, ChevronDown, ChevronRight, MoreHorizontal, Upload, Archive, Trash2,
    Filter, MapPin, Box, RotateCcw, Bookmark
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocations, useAssets, useUsers, useCategories, useMeters, useBulkDeleteMeter } from '../hooks/useData';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { MeterInspector } from '../components/MeterInspector';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { MobileMeters } from './MobileMeters';
import { useUserRole } from '../hooks/useUserRole';
import { cn } from '../lib/utils';

export const MetersPage = () => {
    const { canManageData } = useUserRole();
    const bulkDeleteMeter = useBulkDeleteMeter();
    const [searchTerm, setSearchTerm] = useState('');
    const [isColumnsMenuOpen, setIsColumnsMenuOpen] = useState(false);
    const [isFiltersModalOpen, setIsFiltersModalOpen] = useState(false);
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isAddFilterMenuOpen, setIsAddFilterMenuOpen] = useState(false);
    const [activeFilters, setActiveFilters] = useState<{type: string, value: string}[]>([]);
    const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
    const [sortBy, setSortBy] = useState('createdAt');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
    const [selectedMeter, setSelectedMeter] = useState<any>(null);
    const [showArchived, setShowArchived] = useState(false);
    
    const [selectedRows, setSelectedRows] = useState<string[]>([]);

    const toggleRow = (id: string) => {
        setSelectedRows(prev => 
            prev.includes(id) ? prev.filter(rowId => rowId !== id) : [...prev, id]
        );
    };

    const handleDeleteSelected = async () => {
        if (selectedRows.length === 0) return;
        if (!window.confirm(`Are you sure you want to permanently delete these ${selectedRows.length} meters?`)) return;
        
        try {
            await bulkDeleteMeter.mutateAsync(selectedRows);
            setSelectedRows([]);
        } catch (error) {
            console.error(error);
        }
    };

    // Quick Filters
    const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
    const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>([]);
    const [locationSearchTerm, setLocationSearchTerm] = useState('');
    const [includeSubLocations, setIncludeSubLocations] = useState(true);
    const [filterAsset, setFilterAsset] = useState('Asset'); // This will store Asset ID or 'Asset'
    
    // NEW METER FORM STATE
    const [newMeter, setNewMeter] = useState({
        name: '',
        unit: '',
        frequency: 1,
        assignedToId: '',
        locationId: '',
        assetId: '',
        categoryId: '',
        imageUrl: ''
    });

    const { data: locationsRes } = useLocations();
    const { data: assetsRes } = useAssets();
    const { data: usersRes } = useUsers();
    const { data: categoriesRes } = useCategories();

    const locations = Array.isArray(locationsRes) ? locationsRes : (locationsRes?.items || []);
    const assets = Array.isArray(assetsRes) ? assetsRes : (assetsRes?.items || []);
    const users = Array.isArray(usersRes) ? usersRes : (usersRes?.items || []);
    const categories = Array.isArray(categoriesRes) ? categoriesRes : (categoriesRes?.items || []);
    
    const [visibleColumns, setVisibleColumns] = useState({
        nextReading: true,
        unit: true,
        lastReading: true,
        frequency: true,
        category: true,
        location: true,
        asset: true,
        automated: true,
        dateCreated: true
    });

    const toggleColumn = (key: keyof typeof visibleColumns) => {
        setVisibleColumns(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const { data: metersData, isLoading, refetch: refetchMeters } = useMeters({
        sortBy,
        sortOrder,
        search: searchTerm,
        archived: showArchived
    });
    const meters = Array.isArray(metersData) ? metersData : (metersData as any)?.items || [];

    const filteredMeters = meters?.filter((m: any) => {
        const matchesSearch = (m?.name || '').toLowerCase().includes(searchTerm.toLowerCase());
        
        const matchesActiveFilters = activeFilters.every(filter => {
            if (filter.type === 'Meter Name') return (m?.name || '').toLowerCase().includes(filter.value.toLowerCase());
            if (filter.type === 'Location') {
                const locName = m?.location?.name || m?.asset?.location?.name || '';
                return locName.toLowerCase().includes(filter.value.toLowerCase());
            }
            if (filter.type === 'Asset') return (m?.asset?.name || '').toLowerCase().includes(filter.value.toLowerCase());
            if (filter.type === 'Date Created') {
                const dateStr = m?.createdAt ? new Date(m.createdAt).toLocaleDateString() : '';
                return dateStr.includes(filter.value);
            }
            return true;
        });

        const matchesQuickLocation = selectedLocationIds.length === 0 || 
            (m?.asset?.locationId && selectedLocationIds.includes(m.asset.locationId)) || 
            (m?.locationId && selectedLocationIds.includes(m.locationId)) ||
            (includeSubLocations && m?.asset?.location?.parentId && selectedLocationIds.includes(m.asset.location.parentId));
            
        const matchesQuickAsset = filterAsset === 'Asset' || m?.assetId === filterAsset;

        return matchesSearch && matchesActiveFilters && matchesQuickLocation && matchesQuickAsset;
    });

    const handleResetFilters = () => {
        setSearchTerm('');
        setActiveFilters([]);
        setSelectedLocationIds([]);
        setFilterAsset('Asset');
        refetchMeters();
    };

    const toggleAll = () => {
        if (selectedRows.length === (filteredMeters?.length || 0)) {
            setSelectedRows([]);
        } else {
            setSelectedRows(filteredMeters?.map((m: any) => m.id) || []);
        }
    };

    const getMeterIcon = (unit?: string) => {
        if (!unit) return <Activity className="w-5 h-5" />;
        switch (unit.toLowerCase()) {
            case 'c': case 'f': case 'temp': return <Thermometer className="w-5 h-5" />;
            case 'psi': case 'bar': return <Gauge className="w-5 h-5" />;
            case 'v': case 'a': case 'e': return <Zap className="w-5 h-5" />;
            case 'h': case 'hours': return <Timer className="w-5 h-5" />;
            default: return <Activity className="w-5 h-5" />;
        }
    };

    const handleCreateMeter = async () => {
        if (!newMeter.name || !newMeter.unit || !newMeter.assetId) {
            toast.error('Please fill in all required fields');
            return;
        }

        try {
            const payload = { ...newMeter };
            if (!payload.assignedToId) delete payload.assignedToId;
            if (!payload.locationId) delete payload.locationId;
            if (!payload.categoryId) delete payload.categoryId;
            if (!payload.imageUrl) delete payload.imageUrl;
            
            await api.post('/meters', payload);
            toast.success('Meter created successfully');
            setIsCreateModalOpen(false);
            setNewMeter({
                name: '',
                unit: '',
                frequency: 1,
                assignedToId: '',
                locationId: '',
                assetId: '',
                categoryId: '',
                imageUrl: ''
            });
            refetchMeters();
        } catch (error: any) {
            const msg = error?.response?.data?.message;
            toast.error(Array.isArray(msg) ? msg.join(', ') : (msg || 'Failed to create meter'));
            console.error(error);
        }
    };

    const formatDate = (dateString: string) => {
        if (!dateString) return '-';
        return new Date(dateString).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
    };

    const treeifyLocations = (locs: any[]) => {
        const tree: any[] = [];
        const map = new Map();
        locs.forEach(loc => map.set(loc.id, { ...loc, children: [] }));
        locs.forEach(loc => {
            if (loc.parentId && map.has(loc.parentId)) {
                map.get(loc.parentId).children.push(map.get(loc.id));
            } else {
                tree.push(map.get(loc.id));
            }
        });
        return tree;
    };


    const renderLocationItem = (loc: any, depth = 0) => {
        const hasChildren = loc.children && loc.children.length > 0;
        const isSelected = selectedLocationIds.includes(loc.id);
        const matchesSearch = loc.name.toLowerCase().includes(locationSearchTerm.toLowerCase());

        if (locationSearchTerm && !matchesSearch && !loc.children.some((c: any) => c.name.toLowerCase().includes(locationSearchTerm.toLowerCase()))) {
            return null;
        }

        return (
            <div key={loc.id}>
                <div 
                    className="flex items-center gap-2 py-2 px-4 hover:bg-muted/50 transition-colors group cursor-pointer"
                    style={{ paddingLeft: `${depth * 24 + 16}px` }}
                    onClick={() => {
                        if (isSelected) {
                            setSelectedLocationIds(prev => prev.filter(id => id !== loc.id));
                        } else {
                            setSelectedLocationIds(prev => [...prev, loc.id]);
                        }
                    }}
                >
                    <div className="w-5 h-5 flex items-center justify-center">
                        {hasChildren && <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-gray-600" />}
                    </div>
                    <div className="relative flex items-center select-none">
                        <input 
                            type="checkbox" 
                            checked={isSelected}
                            readOnly
                            className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                        />
                    </div>
                    <span className="text-[15px] text-foreground/90 font-medium flex-1">{loc.name}</span>
                    {loc._count?.children > 0 && (
                        <span className="text-[13px] text-gray-400">{loc._count.children} sub-location{loc._count.children > 1 ? 's' : ''}</span>
                    )}
                </div>
                {hasChildren && loc.children.map((child: any) => renderLocationItem(child, depth + 1))}
            </div>
        );
    };

    const renderCreateMeterModal = () => (
        <AnimatePresence>
            {isCreateModalOpen && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-gray-900/40 backdrop-blur-sm p-4">
                    <motion.div 
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        className="bg-card rounded-xl shadow-2xl w-full max-w-[800px] max-h-[90vh] flex flex-col overflow-hidden"
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-card">
                            <div className="flex items-center gap-4">
                                <button onClick={() => setIsCreateModalOpen(false)} className="p-1 hover:bg-muted rounded-md transition-colors">
                                    <X className="w-5 h-5 text-muted-foreground" />
                                </button>
                                <h2 className="text-xl font-bold text-foreground">Create Meter</h2>
                            </div>
                            <div className="flex items-center gap-3">
                                <button 
                                    onClick={() => setIsCreateModalOpen(false)}
                                    className="px-6 py-2 bg-card border border-gray-300 rounded-lg text-[15px] font-medium text-foreground/90 hover:bg-muted/50 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button 
                                    onClick={handleCreateMeter}
                                    className="px-6 py-2 bg-primary text-white rounded-lg text-[15px] font-medium hover:bg-primary/90 transition-colors shadow-sm"
                                >
                                    Create Meter
                                </button>
                            </div>
                        </div>

                        {/* Form Body */}
                        <div className="flex-1 overflow-auto p-8">
                            <div className="max-w-[500px] mx-auto space-y-8">
                                <div>
                                    <h3 className="text-xl font-semibold text-foreground mb-6">Details</h3>
                                    
                                    <div className="space-y-5">
                                        {/* Name */}
                                        <div className="space-y-1.5">
                                            <label className="text-[14px] font-medium text-foreground/90">Name <span className="text-red-500">*</span></label>
                                            <input 
                                                type="text" 
                                                placeholder="e.g. Operating Hours, Pressure Gauge, Odometer"
                                                value={newMeter.name}
                                                onChange={e => setNewMeter({...newMeter, name: e.target.value})}
                                                className="w-full h-11 px-4 bg-card border border-gray-300 rounded-md text-[15px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                                            />
                                        </div>

                                        {/* Unit */}
                                        <div className="space-y-1.5">
                                            <label className="text-[14px] font-medium text-foreground/90">Unit of Measurement <span className="text-red-500">*</span></label>
                                            <input 
                                                type="text" 
                                                value={newMeter.unit}
                                                onChange={e => setNewMeter({...newMeter, unit: e.target.value})}
                                                className="w-full h-11 px-4 bg-card border border-gray-300 rounded-md text-[15px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all"
                                            />
                                        </div>

                                        {/* Frequency */}
                                        <div className="space-y-1.5">
                                            <label className="text-[14px] font-medium text-foreground/90">Reading frequency (days) <span className="text-red-500">*</span></label>
                                            <div className="relative">
                                                <input 
                                                    type="number" 
                                                    value={newMeter.frequency}
                                                    onChange={e => setNewMeter({...newMeter, frequency: parseInt(e.target.value) || 0})}
                                                    className="w-full h-11 px-4 bg-card border border-gray-300 rounded-md text-[15px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none"
                                                />
                                                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex flex-col gap-0.5">
                                                    <button 
                                                        type="button"
                                                        onClick={() => setNewMeter(prev => ({...prev, frequency: prev.frequency + 1}))}
                                                        className="p-0.5 hover:bg-muted rounded text-gray-400"
                                                    >
                                                        <ChevronDown className="w-3 h-3 rotate-180" />
                                                    </button>
                                                    <button 
                                                        type="button"
                                                        onClick={() => setNewMeter(prev => ({...prev, frequency: Math.max(0, prev.frequency - 1)}))}
                                                        className="p-0.5 hover:bg-muted rounded text-gray-400"
                                                    >
                                                        <ChevronDown className="w-3 h-3" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Image Upload */}
                                        <div className="space-y-1.5">
                                            <label className="text-[14px] font-medium text-foreground/90">Image</label>
                                            <input 
                                                type="file" 
                                                id="meter-image-upload" 
                                                className="hidden" 
                                                onChange={(e) => {
                                                    const file = e.target.files?.[0];
                                                    if (file) toast.success(`Selected: ${file.name}`);
                                                }}
                                            />
                                            <label 
                                                htmlFor="meter-image-upload"
                                                className="border-2 border-dashed border-border rounded-lg p-6 flex flex-col items-center justify-center gap-3 hover:border-primary/80 hover:bg-blue-50/30 transition-all cursor-pointer group"
                                            >
                                                <div className="h-10 px-4 bg-card border border-gray-300 rounded-md flex items-center justify-center text-sm font-medium text-foreground/90 group-hover:border-blue-300 transition-colors shadow-sm">
                                                    Upload
                                                </div>
                                                <span className="text-[14px] text-gray-400">or Drop Image</span>
                                            </label>
                                        </div>

                                        {/* Worker */}
                                        <div className="space-y-1.5 pt-4">
                                            <label className="text-[14px] font-medium text-foreground/90">Worker</label>
                                            <div className="relative">
                                                <select 
                                                    value={newMeter.assignedToId}
                                                    onChange={e => setNewMeter({...newMeter, assignedToId: e.target.value})}
                                                    className="w-full h-11 pl-4 pr-10 bg-card border border-gray-300 rounded-md text-[15px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none"
                                                >
                                                    <option value="" key="default-worker">Select Worker</option>
                                                    {users?.map((u, idx) => (
                                                        <option key={(u as any).userOrgId || u.id || `worker-${idx}`} value={(u as any).userOrgId || u.id}>{u.name || 'Unknown'}</option>
                                                    ))}
                                                </select>
                                                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                                            </div>
                                        </div>

                                        {/* Location */}
                                        <div className="space-y-1.5">
                                            <label className="text-[14px] font-medium text-foreground/90">Location</label>
                                            <div className="relative">
                                                <select 
                                                    value={newMeter.locationId}
                                                    onChange={e => setNewMeter({...newMeter, locationId: e.target.value})}
                                                    className="w-full h-11 pl-4 pr-10 bg-card border border-gray-300 rounded-md text-[15px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none"
                                                >
                                                    <option value="" key="default-location">Select Location</option>
                                                    {locations?.map((l, idx) => (
                                                        <option key={l.id || `loc-opt-${idx}`} value={l.id}>{l?.name || 'Unnamed'}</option>
                                                    ))}
                                                </select>
                                                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                                            </div>
                                        </div>

                                        {/* Asset */}
                                        <div className="space-y-1.5">
                                            <label className="text-[14px] font-medium text-foreground/90">Asset <span className="text-red-500">*</span></label>
                                            <div className="relative">
                                                <select 
                                                    value={newMeter.assetId}
                                                    onChange={e => {
                                                        const assetId = e.target.value;
                                                        const selectedAsset = assets?.find((a: any) => a.id === assetId);
                                                        setNewMeter(prev => ({
                                                            ...prev,
                                                            assetId,
                                                            locationId: selectedAsset?.locationId || prev.locationId
                                                        }));
                                                    }}
                                                    className="w-full h-11 pl-4 pr-10 bg-card border border-gray-300 rounded-md text-[15px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none"
                                                >
                                                    <option value="" key="default-asset">Select Asset</option>
                                                    {assets?.map((a, idx) => (
                                                        <option key={a.id || `asset-opt-${idx}`} value={a.id}>{a?.name || 'Unnamed'}</option>
                                                    ))}
                                                </select>
                                                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                                            </div>
                                        </div>

                                        {/* Category */}
                                        <div className="space-y-1.5">
                                            <label className="text-[14px] font-medium text-foreground/90">Category</label>
                                            <div className="relative">
                                                <select 
                                                    value={newMeter.categoryId}
                                                    onChange={e => setNewMeter({...newMeter, categoryId: e.target.value})}
                                                    className="w-full h-11 pl-4 pr-10 bg-card border border-gray-300 rounded-md text-[15px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-all appearance-none"
                                                >
                                                    <option value="" key="default-category">Select Category</option>
                                                    {categories?.map((c, idx) => (
                                                        <option key={c.id || `cat-opt-${idx}`} value={c.id}>{c?.name || 'Uncategorized'}</option>
                                                    ))}
                                                </select>
                                                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );

    const isMobile = useMediaQuery('(max-width: 768px)');

    if (isMobile) {
        return (
            <>
                <MobileMeters 
                    meters={meters}
                    isLoading={isLoading}
                    onSelectMeter={setSelectedMeter}
                    onOpenCreateModal={() => setIsCreateModalOpen(true)}
                />
                
                <AnimatePresence>
                    {selectedMeter && (
                        <MeterInspector 
                            meter={selectedMeter}
                            onClose={() => setSelectedMeter(null)}
                        />
                    )}
                </AnimatePresence>

                {renderCreateMeterModal()}
            </>
        );
    }

    return (
        <div className="flex flex-col h-full bg-background animate-in fade-in duration-700 font-sans">
            {/* Header */}
            <div className="flex items-center justify-between px-4 md:px-6 h-12 bg-card border-b border-border shrink-0 relative z-40">
                <div className="flex items-center gap-3">
                    <div className="p-1.5 bg-muted rounded-md">
                        <Gauge className="w-4 h-4 text-primary" />
                    </div>
                    <h1 className="text-[18px] font-semibold text-primary tracking-tight">Meters</h1>
                </div>

                <div className="flex items-center gap-2 text-sm">
                    <button 
                        onClick={() => setIsCreateModalOpen(true)}
                        className="h-8 px-3 bg-primary text-white rounded-lg text-xs font-bold hover:bg-primary/90 transition-colors whitespace-nowrap"
                    >
                        Create Meter
                    </button>
                    <div className="relative">
                        <button 
                            onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
                            className="h-8 w-8 flex items-center justify-center text-gray-600 hover:bg-muted rounded-lg transition-colors"
                        >
                            <MoreHorizontal className="w-4 h-4" />
                        </button>

                        <AnimatePresence>
                            {isMoreMenuOpen && (
                                <>
                                    <div className="fixed inset-0 z-40" onClick={() => setIsMoreMenuOpen(false)} />
                                    <motion.div 
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 5, scale: 0.95 }}
                                        className="absolute right-0 top-full mt-2 w-72 bg-card rounded-xl shadow-xl border border-gray-100 z-50 p-2 flex flex-col gap-1 origin-top-right text-left"
                                    >
                                        <button className="flex items-center gap-4 px-4 py-3 hover:bg-muted/50 rounded-lg transition-colors group">
                                            <Upload className="w-6 h-6 text-gray-400 group-hover:text-gray-600 transition-colors" />
                                            <span className="text-[17px] font-medium text-foreground/90">Import/Export</span>
                                        </button>
                                        <button className="flex items-center gap-4 px-4 py-3 hover:bg-muted/50 rounded-lg transition-colors group leading-tight">
                                            <Upload className="w-5 h-5 text-gray-400 group-hover:text-gray-600 transition-colors ml-0.5" />
                                            <span className="text-[17px] font-medium text-foreground/90">Import/Export<br />Meter Triggers</span>
                                        </button>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>
                </div>
            </div>

            {/* Secondary Toolbar */}
            <div className="flex items-center justify-between px-4 md:px-6 py-2 bg-muted/50 border-b border-border shrink-0 relative z-30">
                <div className="flex items-center gap-3">
                    <button
                        onClick={() => setShowArchived(!showArchived)}
                        className={cn(
                            "flex items-center gap-1.5 h-7 px-3 rounded-lg border text-xs font-bold transition-all shadow-2xs active:scale-95",
                            showArchived 
                                ? "bg-amber-500 hover:bg-amber-600 border-amber-600 text-white shadow-amber-200/50" 
                                : "bg-slate-100 hover:bg-slate-200 border-slate-300/80 text-slate-700 hover:text-slate-900"
                        )}
                    >
                        <Archive className={cn("w-3.5 h-3.5", showArchived ? "text-white" : "text-slate-500")} />
                        <span>{showArchived ? 'Viewing Archived' : 'Show Archived'}</span>
                    </button>
                    {selectedRows.length > 0 && canManageData && (
                        <button 
                            onClick={handleDeleteSelected}
                            className="flex items-center gap-2 bg-red-50 text-red-600 px-4 py-1.5 rounded-xl text-[13px] font-semibold hover:bg-red-100 transition-all border border-red-100 shadow-sm"
                        >
                            <Trash2 className="w-4 h-4" />
                            Delete ({selectedRows.length})
                        </button>
                    )}
                </div>
                <div className="flex items-center gap-4">
                    <div className="relative">
                        <button 
                            onClick={() => setIsSortMenuOpen(!isSortMenuOpen)}
                            className="flex items-center gap-2 text-sm text-foreground/90 font-medium hover:text-foreground transition-colors"
                        >
                            <GripVertical className="w-4 h-4 transform rotate-90" />
                            Sort: {sortBy === 'name' ? 'Meter Name' : 'Date Created'}
                        </button>

                        <AnimatePresence>
                            {isSortMenuOpen && (
                                <>
                                    <div className="fixed inset-0 z-40" onClick={() => setIsSortMenuOpen(false)} />
                                    <motion.div 
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 5, scale: 0.95 }}
                                        className="absolute right-0 top-full mt-2 w-56 bg-card rounded-xl shadow-xl border border-gray-100 z-50 overflow-hidden origin-top-right"
                                    >
                                        <div className="p-4 border-b border-gray-50 bg-background/50">
                                            <h3 className="text-xs font-bold text-foreground">Sort By</h3>
                                        </div>
                                        <div className="p-1.5">
                                            <button 
                                                onClick={() => { setSortBy('name'); setIsSortMenuOpen(false); }}
                                                className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-muted/50 rounded-lg transition-colors group"
                                            >
                                                <span className={`text-[15px] ${sortBy === 'name' ? 'text-primary font-semibold' : 'text-foreground/90 font-medium'}`}>Meter Name</span>
                                                {sortBy === 'name' && <Check className="w-4 h-4 text-primary" />}
                                            </button>
                                            <button 
                                                onClick={() => { setSortBy('createdAt'); setIsSortMenuOpen(false); }}
                                                className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-muted/50 rounded-lg transition-colors group"
                                            >
                                                <span className={`text-[15px] ${sortBy === 'createdAt' ? 'text-primary font-semibold' : 'text-foreground/90 font-medium'}`}>Date Created</span>
                                                {sortBy === 'createdAt' && <Check className="w-4 h-4 text-primary" />}
                                            </button>
                                        </div>

                                        <div className="p-4 border-t border-b border-gray-50 bg-background/50">
                                            <h3 className="text-xs font-bold text-foreground">Order</h3>
                                        </div>
                                        <div className="p-1.5">
                                            <button 
                                                onClick={() => { setSortOrder('desc'); setIsSortMenuOpen(false); }}
                                                className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-muted/50 rounded-lg transition-colors group"
                                            >
                                                <span className={`text-[15px] ${sortOrder === 'desc' ? 'text-primary font-semibold' : 'text-foreground/90 font-medium'}`}>Descending</span>
                                                {sortOrder === 'desc' && <Check className="w-4 h-4 text-primary" />}
                                            </button>
                                            <button 
                                                onClick={() => { setSortOrder('asc'); setIsSortMenuOpen(false); }}
                                                className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-muted/50 rounded-lg transition-colors group"
                                            >
                                                <span className={`text-[15px] ${sortOrder === 'asc' ? 'text-primary font-semibold' : 'text-foreground/90 font-medium'}`}>Ascending</span>
                                                {sortOrder === 'asc' && <Check className="w-4 h-4 text-primary" />}
                                            </button>
                                        </div>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>
                    <div className="h-4 w-px bg-gray-300" />
                    <div className="relative">
                        <button 
                            onClick={() => setIsColumnsMenuOpen(!isColumnsMenuOpen)}
                            className={`flex items-center gap-2 text-sm font-medium transition-colors ${isColumnsMenuOpen ? 'text-primary' : 'text-foreground/90 hover:text-foreground'}`}
                        >
                            <BarChart3 className="w-4 h-4 transform rotate-90" />
                            Columns
                        </button>

                        <AnimatePresence>
                            {isColumnsMenuOpen && (
                                <>
                                    <div className="fixed inset-0 z-40" onClick={() => setIsColumnsMenuOpen(false)} />
                                    <motion.div 
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 5, scale: 0.95 }}
                                        className="absolute right-0 top-full mt-2 w-64 bg-card rounded-xl shadow-xl border border-gray-100 z-50 p-3 flex flex-col gap-1 origin-top-right"
                                    >
                                        <label className="flex items-center gap-3 px-3 py-2 rounded-lg cursor-not-allowed opacity-50">
                                            <GripVertical className="w-4 h-4 text-gray-400" />
                                            <input type="checkbox" checked disabled className="w-4 h-4 rounded text-primary border-gray-300 pointer-events-none" />
                                            <span className="text-sm font-medium text-gray-400">Meter Name</span>
                                        </label>
                                        
                                        {[
                                            { key: 'nextReading', label: 'Next Reading' },
                                            { key: 'unit', label: 'Unit of Measurement' },
                                            { key: 'lastReading', label: 'Last Reading' },
                                            { key: 'frequency', label: 'Frequency' },
                                            { key: 'category', label: 'Category' },
                                            { key: 'location', label: 'Location' },
                                            { key: 'asset', label: 'Asset' },
                                            { key: 'automated', label: 'Automated' },
                                            { key: 'dateCreated', label: 'Date Created' }
                                        ].map(({ key, label }) => (
                                            <label key={key} className="flex items-center gap-3 px-3 py-2 hover:bg-muted/50 rounded-lg cursor-pointer transition-colors group">
                                                <GripVertical className="w-4 h-4 text-gray-300 group-hover:text-gray-400" />
                                                <div className="relative flex items-center">
                                                    <input 
                                                        type="checkbox" 
                                                        checked={visibleColumns[key as keyof typeof visibleColumns]}
                                                        onChange={() => toggleColumn(key as keyof typeof visibleColumns)}
                                                        className="peer sr-only" 
                                                    />
                                                    <div className="w-4 h-4 border-2 border-gray-300 rounded peer-checked:bg-primary peer-checked:border-primary transition-all flex items-center justify-center">
                                                        <Check className={`w-3 h-3 text-white transition-transform duration-200 ${visibleColumns[key as keyof typeof visibleColumns] ? 'scale-100' : 'scale-0'}`} />
                                                    </div>
                                                </div>
                                                <span className="text-sm text-foreground/90 font-medium select-none">{label}</span>
                                            </label>
                                        ))}
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>
                    <div className="relative w-64 ml-2">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input 
                            type="text"
                            placeholder="Search"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full h-8 pl-9 pr-3 bg-card border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 transition-colors placeholder:text-gray-400"
                        />
                    </div>
                </div>
            </div>

            {/* Filters Toolbar */}
            <div className="flex items-center justify-between px-6 py-3 bg-muted/50 border-b border-border shrink-0 relative overflow-x-auto no-scrollbar py-2">
                <div className="flex flex-wrap items-center gap-3">
                    <button 
                        onClick={() => setIsFiltersModalOpen(true)}
                        className={cn(
                            "h-9 px-4 rounded-lg flex items-center gap-2 text-[13px] font-bold border transition-all shadow-xs active:scale-95",
                            activeFilters.length > 0 
                                ? "bg-amber-500 hover:bg-amber-600 text-white border-amber-600 shadow-amber-200/50" 
                                : "bg-amber-50/90 hover:bg-amber-100/90 text-amber-900 border-amber-300/80 shadow-amber-100/40"
                        )}
                    >
                        <Filter className={cn("w-3.5 h-3.5", activeFilters.length > 0 ? "text-white" : "text-amber-600")} />
                        <span>Filters</span>
                        {activeFilters.length > 0 && (
                            <span className="px-1.5 py-0.2 bg-white text-amber-900 rounded-full text-[11px] font-semibold leading-none shadow-xs">
                                {activeFilters.length}
                            </span>
                        )}
                    </button>
                    
                    <div className="w-px h-6 bg-gray-300" />
                    
                    <div className="relative">
                        <button 
                            onClick={() => setIsLocationModalOpen(true)}
                            className={cn(
                                "h-9 px-4 rounded-lg flex items-center gap-2 text-[13px] font-bold border transition-all shadow-xs active:scale-95",
                                selectedLocationIds.length > 0 
                                    ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-emerald-200/50" 
                                    : "bg-emerald-50/90 hover:bg-emerald-100/90 text-emerald-900 border-emerald-300/80 shadow-emerald-100/40"
                            )}
                        >
                            <MapPin className={cn("w-3.5 h-3.5", selectedLocationIds.length > 0 ? "text-white" : "text-emerald-600")} />
                            <span>Location</span>
                            {selectedLocationIds.length > 0 && (
                                <span className="px-1.5 py-0.2 bg-white text-emerald-900 rounded-full text-[11px] font-semibold leading-none shadow-xs">
                                    {selectedLocationIds.length}
                                </span>
                            )}
                            <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", selectedLocationIds.length > 0 ? "text-emerald-200" : "text-emerald-600")} />
                        </button>
                    </div>

                    <div className="relative">
                        <select 
                            value={filterAsset}
                            onChange={(e) => setFilterAsset(e.target.value)}
                            className={cn(
                                "appearance-none h-8 max-w-[180px] pl-7 pr-7 border rounded-lg text-xs font-bold cursor-pointer transition-all shadow-xs focus:outline-none focus:ring-2 focus:ring-sky-500/20 truncate",
                                filterAsset !== 'Asset' 
                                    ? "bg-sky-600 hover:bg-sky-700 text-white border-sky-700 shadow-sky-200/50" 
                                    : "bg-sky-50/90 hover:bg-sky-100/90 text-sky-900 border-sky-300/80 shadow-sky-100/40"
                            )}
                        >
                            <option value="Asset" key="filter-asset-default" className="text-slate-800 bg-white">Asset</option>
                            {assets?.map((asset: any, idx: number) => (
                                <option key={asset.id || `filter-asset-${idx}`} value={asset.id} className="text-slate-800 bg-white">{asset.name}</option>
                            ))}
                        </select>
                        <Box className={cn("absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none transition-colors", filterAsset !== 'Asset' ? "text-white" : "text-sky-600")} />
                        <ChevronDown className={cn("absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none transition-colors", filterAsset !== 'Asset' ? "text-sky-200" : "text-sky-600")} />
                    </div>

                    {/* Active Filters Display */}
                    {activeFilters.map((filter, idx) => (
                        <div key={idx} className="flex items-center gap-2 px-3 py-1 bg-amber-50 border border-amber-200/80 rounded-lg text-xs text-amber-900 font-bold shadow-2xs">
                            <span className="text-amber-700 font-medium">{filter.type}:</span>
                            <span>{filter.value}</span>
                            <button 
                                onClick={() => setActiveFilters(prev => prev.filter((_, i) => i !== idx))}
                                className="ml-1 p-0.5 hover:bg-amber-200/60 rounded-full transition-colors"
                            >
                                <X className="w-3 h-3 text-amber-700" />
                            </button>
                        </div>
                    ))}

                    <button 
                        onClick={handleResetFilters}
                        className="group flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-800 hover:text-orange-950 border border-orange-300/80 rounded-lg text-[12px] font-bold transition-all shadow-xs active:scale-95 ml-1"
                        title="Reset all filters"
                    >
                        <RotateCcw className="w-3.5 h-3.5 text-orange-600 group-hover:text-orange-800 transition-transform group-hover:-rotate-45" />
                        <span>Reset Filters</span>
                    </button>
                </div>
                <button 
                    onClick={() => toast.success('View saved successfully')}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 bg-cyan-50 hover:bg-cyan-100 border border-cyan-300/80 text-cyan-800 hover:text-cyan-950 rounded-lg text-[12px] font-bold transition-all shadow-xs active:scale-95"
                >
                    <Bookmark className="w-3.5 h-3.5 text-cyan-600" />
                    <span>Save View</span>
                </button>
            </div>

            {/* Filters Modal */}
            <AnimatePresence>
                {isFiltersModalOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm" onClick={() => setIsFiltersModalOpen(false)} />
                        <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 10 }} className="relative w-full max-w-[600px] bg-card rounded-xl shadow-2xl flex flex-col overflow-visible" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-between px-6 py-5 border-b border-border">
                                <h2 className="text-[22px] font-semibold text-foreground">Filters</h2>
                                <button onClick={() => setIsFiltersModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
                            </div>
                            <div className="flex-1 p-6 min-h-[160px] flex flex-col">
                                {activeFilters.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center flex-1 py-8 text-center text-muted-foreground">
                                        <h3 className="text-base font-semibold text-foreground mb-1">No filters added yet.</h3>
                                        <p className="text-[15px]">When you add filters, they'll appear here.</p>
                                    </div>
                                ) : (
                                    <div className="flex flex-col gap-3">
                                        {activeFilters.map((filter, index) => (
                                            <div key={index} className="flex items-center gap-3">
                                                <div className="flex-1 flex gap-2">
                                                    <div className="h-10 px-3 bg-muted/50 border border-border rounded-md flex items-center text-sm font-medium text-foreground/90 min-w-[140px]">{filter.type}</div>
                                                    <input type="text" value={filter.value} onChange={(e) => {
                                                        const newFilters = [...activeFilters];
                                                        newFilters[index].value = e.target.value;
                                                        setActiveFilters(newFilters);
                                                    }} placeholder="Enter filter value..." className="flex-1 h-10 px-3 bg-card border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
                                                </div>
                                                <button onClick={() => setActiveFilters(prev => prev.filter((_, i) => i !== index))} className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors"><X className="w-4 h-4" /></button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-card rounded-b-xl">
                                <div className="relative">
                                    <button onClick={() => setIsAddFilterMenuOpen(!isAddFilterMenuOpen)} className="h-[40px] px-4 flex items-center gap-2 bg-muted hover:bg-gray-200 rounded-md text-[15px] font-medium transition-colors">
                                        <PlusIcon className="w-[18px] h-[18px] text-primary" />
                                        <span className="text-primary">Add Filter</span>
                                        <ChevronDown className="w-4 h-4 text-primary ml-1 opacity-80" />
                                    </button>
                                    <AnimatePresence>
                                        {isAddFilterMenuOpen && (
                                            <>
                                                <div className="fixed inset-0 z-40" onClick={() => setIsAddFilterMenuOpen(false)} />
                                                <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="absolute left-0 top-full mt-2 w-[220px] bg-card rounded-lg shadow-xl shadow-black/10 border border-gray-100 z-50 py-1.5 overflow-hidden font-sans">
                                                    {['Meter Name', 'Location', 'Asset', 'Date Created'].map(opt => (
                                                        <button key={opt} onClick={() => { setActiveFilters([...activeFilters, { type: opt, value: '' }]); setIsAddFilterMenuOpen(false); }} className="w-full text-left px-5 py-2.5 hover:bg-muted/50 text-[15px] text-foreground/90 transition-colors">{opt}</button>
                                                    ))}
                                                </motion.div>
                                            </>
                                        )}
                                    </AnimatePresence>
                                </div>
                                <div className="flex items-center gap-3">
                                    <button onClick={() => setIsFiltersModalOpen(false)} className="h-[40px] px-5 bg-card border border-gray-300 rounded-md text-[15px] font-medium text-foreground/90 hover:bg-muted/50 transition-colors">Cancel</button>
                                    <button onClick={() => setIsFiltersModalOpen(false)} className="h-[40px] px-6 bg-primary hover:bg-primary text-white rounded-md text-[15px] font-medium transition-colors">Apply</button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Location Modal */}
            <AnimatePresence>
                {isLocationModalOpen && (
                    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm" onClick={() => setIsLocationModalOpen(false)} />
                        <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 10 }} className="relative w-full max-w-[500px] bg-card rounded-xl shadow-2xl flex flex-col">
                            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
                                <h2 className="text-xl font-bold text-foreground">Location</h2>
                                <button onClick={() => setIsLocationModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
                            </div>
                            <div className="p-6 flex flex-col gap-4">
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                    <input type="text" placeholder="Search" value={locationSearchTerm} onChange={(e) => setLocationSearchTerm(e.target.value)} className="w-full h-11 pl-10 pr-4 bg-card border border-primary rounded-md text-[15px] focus:outline-none ring-4 ring-primary/10" />
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-[15px] font-medium text-foreground/90">Include sub-locations in selection</span>
                                    <button onClick={() => setIncludeSubLocations(!includeSubLocations)} className={`relative w-11 h-6 rounded-full transition-colors duration-200 ${includeSubLocations ? 'bg-primary' : 'bg-gray-200'}`}>
                                        <div className={`absolute top-1 left-1 w-4 h-4 bg-card rounded-full shadow-sm transform transition-transform duration-200 ${includeSubLocations ? 'translate-x-5' : 'translate-x-0'}`} />
                                    </button>
                                </div>
                            </div>
                            <div className="flex-1 overflow-auto max-h-[400px] border-t border-gray-100">
                                {locations && treeifyLocations(locations).map(loc => renderLocationItem(loc))}
                            </div>
                            <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100">
                                <span className="text-[15px] text-muted-foreground font-medium">{selectedLocationIds.length} selected</span>
                                <div className="flex gap-3">
                                    <button onClick={() => { setSelectedLocationIds([]); setIsLocationModalOpen(false); }} className="h-10 px-5 bg-card border border-gray-300 rounded-md text-[15px] font-medium text-foreground/90 hover:bg-muted/50 transition-colors">Cancel</button>
                                    <button onClick={() => setIsLocationModalOpen(false)} className="h-10 px-6 bg-primary text-white rounded-md text-[15px] font-medium hover:bg-primary/90 transition-colors">Save</button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Create Meter Modal */}
            {renderCreateMeterModal()}

            <div className="flex-1 overflow-auto bg-background p-4">
                <div className="bg-card border border-border rounded-lg shadow-sm overflow-hidden min-w-full">
                    <table className="w-full text-left border-collapse">
                        <thead className="sticky top-0 z-20 bg-primary text-white shadow-sm">
                            <tr className="border-b border-primary/20 bg-primary text-white">
                                <th className="px-3 py-2.5 w-10 text-center">
                                    <input 
                                        type="checkbox" 
                                        checked={filteredMeters?.length ? selectedRows.length === filteredMeters.length : false}
                                        onChange={toggleAll}
                                        data-hover-tooltip={selectedRows.length === (filteredMeters?.length || 0) && filteredMeters?.length > 0 ? "Deselect all meters" : "Select all meters"}
                                        className="w-4 h-4 rounded border-white/40 bg-white/10 text-white focus:ring-white/20 accent-primary cursor-pointer" 
                                    />
                                </th>
                                <th className="px-3 py-2.5 text-[11px] font-semibold text-white uppercase tracking-wide whitespace-nowrap">Meter Name</th>
                                {visibleColumns.nextReading && <th className="px-3 py-2.5 text-[11px] font-semibold text-white uppercase tracking-wide whitespace-nowrap">Next Reading</th>}
                                {visibleColumns.unit && <th className="px-3 py-2.5 text-[11px] font-semibold text-white uppercase tracking-wide whitespace-nowrap" title="Unit of Measurement">Unit</th>}
                                {visibleColumns.lastReading && <th className="px-3 py-2.5 text-[11px] font-semibold text-white uppercase tracking-wide whitespace-nowrap">Last Reading</th>}
                                {visibleColumns.frequency && <th className="px-3 py-2.5 text-[11px] font-semibold text-white uppercase tracking-wide whitespace-nowrap">Frequency</th>}
                                {visibleColumns.category && <th className="px-3 py-2.5 text-[11px] font-semibold text-white uppercase tracking-wide whitespace-nowrap">Category</th>}
                                {visibleColumns.location && <th className="px-3 py-2.5 text-[11px] font-semibold text-white uppercase tracking-wide whitespace-nowrap">Location</th>}
                                {visibleColumns.asset && <th className="px-3 py-2.5 text-[11px] font-semibold text-white uppercase tracking-wide whitespace-nowrap">Asset</th>}
                                {visibleColumns.automated && <th className="px-3 py-2.5 text-[11px] font-semibold text-white uppercase tracking-wide whitespace-nowrap text-center">Automated</th>}
                                {visibleColumns.dateCreated && <th className="px-3 py-2.5 text-[11px] font-semibold text-white uppercase tracking-wide whitespace-nowrap">Date Created</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={11} className="px-4 py-8 text-center text-sm text-muted-foreground">Loading meters...</td>
                                </tr>
                            ) : filteredMeters?.length === 0 ? (
                                <tr>
                                    <td colSpan={11} className="px-4 py-8 text-center text-sm text-muted-foreground bg-gray-50/50">No metrics found matching your criteria.</td>
                                </tr>
                            ) : (
                                filteredMeters?.map((meter: any) => (
                                    <tr 
                                        key={meter.id} 
                                        onClick={() => setSelectedMeter(meter)}
                                        className={`hover:bg-gray-50/80 transition-colors group cursor-pointer ${selectedRows.includes(meter.id) ? 'bg-blue-50/50' : ''}`}
                                    >
                                        <td className="px-3 py-2.5 w-10 text-center" onClick={e => e.stopPropagation()}>
                                            <input 
                                                type="checkbox" 
                                                checked={selectedRows.includes(meter.id)}
                                                onChange={() => toggleRow(meter.id)}
                                                data-hover-tooltip={selectedRows.includes(meter.id) ? `Deselect meter "${meter.name}"` : `Select meter "${meter.name}"`}
                                                className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer" 
                                            />
                                        </td>
                                        <td className="px-3 py-2.5">
                                            <div className="flex items-center gap-2.5 min-w-0 max-w-[210px]">
                                                <div 
                                                    data-hover-tooltip={`Sensor Type: ${meter.unit || 'Standard Gauge'}`}
                                                    className="w-8 h-8 rounded-lg bg-muted/50 border border-gray-100 flex items-center justify-center text-muted-foreground shrink-0 cursor-pointer"
                                                >
                                                    {getMeterIcon(meter.unit)}
                                                </div>
                                                <span 
                                                    data-hover-tooltip={`Meter: ${meter.name}${meter.unit ? ` • Unit: ${meter.unit}` : ''}${meter.asset?.name ? ` • Asset: ${meter.asset.name}` : ''}${meter.location?.name || meter.asset?.location?.name ? ` • Location: ${meter.location?.name || meter.asset?.location?.name}` : ''}`}
                                                    className="text-[13px] font-semibold text-foreground group-hover:text-primary transition-colors cursor-pointer line-clamp-2"
                                                >
                                                    {meter.name}
                                                </span>
                                            </div>
                                        </td>
                                        {visibleColumns.nextReading && (
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                {meter.threshold != null && Number(meter.currentValue ?? 0) > Number(meter.threshold) ? (
                                                    <span 
                                                        data-hover-tooltip={`Next Reading: Past Due! Current (${meter.currentValue} ${meter.unit || ''}) exceeds threshold (${meter.threshold} ${meter.unit || ''})`}
                                                        className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-red-50 text-red-700 cursor-pointer"
                                                    >
                                                        Past Due
                                                    </span>
                                                ) : (
                                                    <span 
                                                        data-hover-tooltip={meter.nextReadingDate ? `Scheduled Next Reading: ${new Date(meter.nextReadingDate).toLocaleDateString()}` : "No scheduled reading due"}
                                                        className="text-sm text-gray-600 cursor-default"
                                                    >
                                                        -
                                                    </span>
                                                )}
                                            </td>
                                        )}
                                        {visibleColumns.unit && (
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                <span 
                                                    data-hover-tooltip={meter.unit ? `Unit of Measurement: ${meter.unit}` : "No unit of measurement specified"}
                                                    className="text-[13px] text-gray-600 truncate max-w-[100px] block cursor-pointer" 
                                                    title={meter.unit}
                                                >
                                                    {meter.unit || '—'}
                                                </span>
                                            </td>
                                        )}
                                        {visibleColumns.lastReading && (
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                <span 
                                                    data-hover-tooltip={meter.currentValue !== undefined && meter.currentValue !== null ? `Last Reading: ${meter.currentValue} ${meter.unit || ''}${meter.lastReadingDate ? ` (Recorded: ${new Date(meter.lastReadingDate).toLocaleDateString()})` : ''}` : "No readings recorded yet"}
                                                    className="text-[13px] text-gray-600 cursor-pointer"
                                                >
                                                    {meter.currentValue !== undefined && meter.currentValue !== null ? `${meter.currentValue} ${meter.unit || ''}` : '—'}
                                                </span>
                                            </td>
                                        )}
                                        {visibleColumns.frequency && (
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                <span 
                                                    data-hover-tooltip={meter.frequency ? `Reading Frequency: Every ${meter.frequency} day${Number(meter.frequency) === 1 ? '' : 's'}` : "Frequency not defined"}
                                                    className="text-[13px] text-gray-600 cursor-pointer"
                                                >
                                                    {meter.frequency ? `Every ${meter.frequency} day${Number(meter.frequency) === 1 ? '' : 's'}` : '-'}
                                                </span>
                                            </td>
                                        )}
                                        {visibleColumns.category && (
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                <span 
                                                    data-hover-tooltip={`Category: ${meter.category?.name || 'Uncategorized'}`}
                                                    className="text-[13px] text-gray-600 truncate max-w-[150px] block cursor-pointer"
                                                >
                                                    {meter.category?.name || 'Uncategorized'}
                                                </span>
                                            </td>
                                        )}
                                        {visibleColumns.location && (() => {
                                            const locName = meter.location?.name || meter.asset?.location?.name;
                                            return (
                                                <td className="px-3 py-2.5 whitespace-nowrap">
                                                    <span 
                                                        data-hover-tooltip={locName ? `Location: ${locName}${meter.location?.hierarchyPath ? ` • Path: ${meter.location.hierarchyPath}` : ''}` : "No physical location assigned"}
                                                        className="text-[13px] text-gray-600 truncate max-w-[140px] block cursor-pointer"
                                                    >
                                                        {locName || '-'}
                                                    </span>
                                                </td>
                                            );
                                        })()}
                                        {visibleColumns.asset && (
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                <span 
                                                    data-hover-tooltip={meter.asset?.name ? `Linked Equipment: ${meter.asset.name}${meter.asset.model ? ` • Model: ${meter.asset.model}` : ''}` : "No linked equipment asset"}
                                                    className="text-[13px] text-gray-600 truncate max-w-[160px] block cursor-pointer"
                                                >
                                                    {meter.asset?.name || '-'}
                                                </span>
                                            </td>
                                        )}
                                        {visibleColumns.automated && (
                                            <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                                <span 
                                                    data-hover-tooltip={meter.automated ? "Automated telemetry: Data ingested automatically via IoT / API sensor" : "Manual meter: Readings are inspected and entered manually"}
                                                    className="text-[13px] text-gray-600 cursor-pointer"
                                                >
                                                    {meter.automated ? 'Yes' : 'No'}
                                                </span>
                                            </td>
                                        )}
                                        {visibleColumns.dateCreated && (
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                <span 
                                                    data-hover-tooltip={meter.createdAt ? `Created On: ${new Date(meter.createdAt).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })}` : "Creation date not recorded"}
                                                    className="text-[13px] text-gray-600 cursor-pointer"
                                                >
                                                    {formatDate(meter.createdAt)}
                                                </span>
                                            </td>
                                        )}
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <AnimatePresence>
                {selectedMeter && (
                    <MeterInspector 
                        meter={selectedMeter}
                        onClose={() => setSelectedMeter(null)}
                    />
                )}
            </AnimatePresence>
        </div>
    );
};
