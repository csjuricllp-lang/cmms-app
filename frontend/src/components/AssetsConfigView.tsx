import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
    Search, Plus, ChevronRight, CornerDownRight,
    Move, Check, X, Loader2, ArrowRight, Link2, Unlink,
    Building2, Layers, Box, Cpu, AlertCircle, RefreshCw, 
    Wrench, ShieldCheck, MapPin, Tag, Sliders, ChevronDown, 
    FolderTree, Network, Columns, ArrowUpDown, Filter, Edit2, Pencil, Upload,
    CheckCircle2, Lock, Globe, ZoomIn, ZoomOut, Maximize2, Minimize2
} from 'lucide-react';
import { useAssets, useLocations, useAssetMutations, useCategories } from '../hooks/useData';
import type { Asset, Location } from '../types';
import { cn } from '../lib/utils';
import { toast } from 'react-hot-toast';
import { AssetStatusDropdown } from './AssetStatusDropdown';

interface AssetsConfigViewProps {
    onOpenCreateModal?: () => void;
    onOpenImportModal?: () => void;
    onSelectAsset?: (asset: Asset) => void;
}

type StudioMode = 'hierarchy' | 'facility' | 'criticality';
type ViewMode = 'cascade' | 'tree';

interface TierTheme {
    id: string;
    levelName: string;
    topStripe: string;
    columnBorder: string;
    columnBg: string;
    headerBg: string;
    headerBorder: string;
    headerIconPill: string;
    headerLevelPill: string;
    cardBorder: string;
    cardBorderHover: string;
    cardBg: string;
    cardAccentBar: string;
    cardSelected: string;
    cardBadge: string;
    cardPullConnect: string;
    cardSelectedChevron: string;
    treeNodeBorder: string;
    treeNodeBadge: string;
    breadcrumbActive: string;
    cardInsideText?: string;
    cardInsideIcon?: string;
}

const ASSET_TIER_THEMES: TierTheme[] = [
    // Level 1: Main Parent Equipment (Brand Crimson / Rose)
    {
        id: 'crimson',
        levelName: 'Tier 1 • Main Machines',
        topStripe: 'bg-rose-600',
        columnBorder: 'border-rose-200/90 dark:border-rose-900/50',
        columnBg: 'bg-rose-50/15 dark:bg-rose-950/10',
        headerBg: 'bg-rose-50/80 dark:bg-rose-950/40',
        headerBorder: 'border-rose-200/80 dark:border-rose-900/50',
        headerIconPill: 'bg-rose-600 text-white shadow-xs',
        headerLevelPill: 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300 border border-rose-200',
        cardBorder: 'border-rose-200/90 dark:border-rose-900/60',
        cardBorderHover: 'hover:border-rose-400 dark:hover:border-rose-500',
        cardBg: 'bg-rose-50/25 dark:bg-rose-950/20 hover:bg-rose-50/50',
        cardAccentBar: 'border-l-[3.5px] border-l-rose-600',
        cardSelected: 'border-2 border-rose-600 bg-rose-50/80 dark:bg-rose-950/60 ring-2 ring-rose-500/25 shadow-xs',
        cardBadge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300 border border-rose-200/80',
        cardPullConnect: 'text-rose-600 hover:text-rose-800 font-bold',
        cardSelectedChevron: 'text-rose-600 dark:text-rose-400',
        treeNodeBorder: 'border-rose-300 dark:border-rose-800 bg-rose-50/30',
        treeNodeBadge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 border border-rose-200',
        breadcrumbActive: 'text-rose-700 bg-rose-50 border-rose-300',
        cardInsideText: 'text-rose-600 dark:text-rose-400',
        cardInsideIcon: 'text-rose-500'
    },
    // Level 2: Sub-Assemblies (Deep Violet / Purple)
    {
        id: 'violet',
        levelName: 'Tier 2 • Sub-Assemblies',
        topStripe: 'bg-violet-600',
        columnBorder: 'border-violet-200/90 dark:border-violet-900/50',
        columnBg: 'bg-violet-50/15 dark:bg-violet-950/10',
        headerBg: 'bg-violet-50/80 dark:bg-violet-950/40',
        headerBorder: 'border-violet-200/80 dark:border-violet-900/50',
        headerIconPill: 'bg-violet-600 text-white shadow-xs',
        headerLevelPill: 'bg-violet-100 text-violet-700 dark:bg-violet-900/60 dark:text-violet-300 border border-violet-200',
        cardBorder: 'border-violet-200/90 dark:border-violet-900/60',
        cardBorderHover: 'hover:border-violet-400 dark:hover:border-violet-500',
        cardBg: 'bg-violet-50/25 dark:bg-violet-950/20 hover:bg-violet-50/50',
        cardAccentBar: 'border-l-[3.5px] border-l-violet-600',
        cardSelected: 'border-2 border-violet-600 bg-violet-50/80 dark:bg-violet-950/60 ring-2 ring-violet-500/25 shadow-xs',
        cardBadge: 'bg-violet-100 text-violet-700 dark:bg-violet-900/60 dark:text-violet-300 border border-violet-200/80',
        cardPullConnect: 'text-violet-600 hover:text-violet-800 font-bold',
        cardSelectedChevron: 'text-violet-600 dark:text-violet-400',
        treeNodeBorder: 'border-violet-300 dark:border-violet-800 bg-violet-50/30',
        treeNodeBadge: 'bg-violet-100 text-violet-700 dark:bg-violet-900/60 border border-violet-200',
        breadcrumbActive: 'text-violet-700 bg-violet-50 border-violet-300',
        cardInsideText: 'text-violet-600 dark:text-violet-400',
        cardInsideIcon: 'text-violet-500'
    },
    // Level 3: Modules & Components (Warm Amber)
    {
        id: 'amber',
        levelName: 'Tier 3 • Components',
        topStripe: 'bg-amber-600',
        columnBorder: 'border-amber-200/90 dark:border-amber-900/50',
        columnBg: 'bg-amber-50/15 dark:bg-amber-950/10',
        headerBg: 'bg-amber-50/80 dark:bg-amber-950/40',
        headerBorder: 'border-amber-200/80 dark:border-amber-900/50',
        headerIconPill: 'bg-amber-600 text-white shadow-xs',
        headerLevelPill: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300 border border-amber-200',
        cardBorder: 'border-amber-200/90 dark:border-amber-900/60',
        cardBorderHover: 'hover:border-amber-400 dark:hover:border-amber-500',
        cardBg: 'bg-amber-50/25 dark:bg-amber-950/20 hover:bg-amber-50/50',
        cardAccentBar: 'border-l-[3.5px] border-l-amber-600',
        cardSelected: 'border-2 border-amber-500 bg-amber-50/80 dark:bg-amber-950/60 ring-2 ring-amber-500/25 shadow-xs',
        cardBadge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300 border border-amber-200/80',
        cardPullConnect: 'text-amber-700 hover:text-amber-900 font-bold',
        cardSelectedChevron: 'text-amber-600 dark:text-amber-400',
        treeNodeBorder: 'border-amber-300 dark:border-amber-800 bg-amber-50/30',
        treeNodeBadge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 border border-amber-200',
        breadcrumbActive: 'text-amber-800 bg-amber-50 border-amber-300'
    },
    // Level 4: Sub-Parts & Instruments (Emerald Green)
    {
        id: 'emerald',
        levelName: 'Tier 4 • Sub-Parts & Sensors',
        topStripe: 'bg-emerald-600',
        columnBorder: 'border-emerald-200/90 dark:border-emerald-900/50',
        columnBg: 'bg-emerald-50/15 dark:bg-emerald-950/10',
        headerBg: 'bg-emerald-50/80 dark:bg-emerald-950/40',
        headerBorder: 'border-emerald-200/80 dark:border-emerald-900/50',
        headerIconPill: 'bg-emerald-600 text-white shadow-xs',
        headerLevelPill: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 border border-emerald-200',
        cardBorder: 'border-emerald-200/90 dark:border-emerald-900/60',
        cardBorderHover: 'hover:border-emerald-400 dark:hover:border-emerald-500',
        cardBg: 'bg-emerald-50/25 dark:bg-emerald-950/20 hover:bg-emerald-50/50',
        cardAccentBar: 'border-l-[3.5px] border-l-emerald-600',
        cardSelected: 'border-2 border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/60 ring-2 ring-emerald-500/25 shadow-xs',
        cardBadge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 border border-emerald-200/80',
        cardPullConnect: 'text-emerald-700 hover:text-emerald-900 font-bold',
        cardSelectedChevron: 'text-emerald-600 dark:text-emerald-400',
        treeNodeBorder: 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/30',
        treeNodeBadge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 border border-emerald-200',
        breadcrumbActive: 'text-emerald-800 bg-emerald-50 border-emerald-300',
        cardInsideText: 'text-emerald-600 dark:text-emerald-400',
        cardInsideIcon: 'text-emerald-500'
    }
];

export const AssetsConfigView: React.FC<AssetsConfigViewProps> = ({
    onOpenCreateModal,
    onOpenImportModal,
    onSelectAsset
}) => {
    const { data: rawAssets = [], isLoading, refetch } = useAssets();
    const { data: locations = [] } = useLocations();
    const { updateAsset } = useAssetMutations();

    const [studioMode, setStudioMode] = useState<StudioMode>('hierarchy');
    const [viewMode, setViewMode] = useState<ViewMode>('cascade');
    const [searchQuery, setSearchQuery] = useState('');
    const [collapsedTreeIds, setCollapsedTreeIds] = useState<Set<string>>(new Set());
    const [treeZoom, setTreeZoom] = useState<number>(1);
    const [isBirdsEye, setIsBirdsEye] = useState<boolean>(false);
    const treeScrollRef = useRef<HTMLDivElement | null>(null);
    const dragPointerRef = useRef<{ x: number; y: number } | null>(null);

    // Hierarchy Cascade Navigation Selection State: Array of selected asset IDs per column
    const [selectedPath, setSelectedPath] = useState<string[]>([]);

    // Facility Location Placement State
    const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null);
    const [facilityAssetFilter, setFacilityAssetFilter] = useState<'all' | 'stationed' | 'unassigned' | 'other'>('all');
    const [facilitySearch, setFacilitySearch] = useState('');
    const [locationSearch, setLocationSearch] = useState('');
    const [isDroppingInCurrentRoom, setIsDroppingInCurrentRoom] = useState(false);
    const [isDroppingInUnassigned, setIsDroppingInUnassigned] = useState(false);
    const [expandedLocIds, setExpandedLocIds] = useState<Set<string>>(new Set());
    const [cascadeModalData, setCascadeModalData] = useState<{
        assetId: string;
        targetLocationId: string | null;
        childIds: string[];
    } | null>(null);
    const [isCascading, setIsCascading] = useState(false);

    // Expand parent locations on initial load
    useEffect(() => {
        if (locations.length > 0) {
            const parents = new Set<string>();
            locations.forEach(loc => {
                if (loc.parentId) parents.add(loc.parentId);
            });
            setExpandedLocIds(prev => prev.size === 0 ? parents : prev);
        }
    }, [locations]);

    const toggleLocExpanded = (id: string) => {
        setExpandedLocIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    useEffect(() => {
        if (studioMode === 'facility' && !selectedLocationId && locations.length > 0) {
            setSelectedLocationId(locations[0].id);
        }
    }, [studioMode, selectedLocationId, locations]);

    // Pull & Connect Re-parenting Mode
    const [linkingSourceId, setLinkingSourceId] = useState<string | null>(null);
    const [draggedAssetId, setDraggedAssetId] = useState<string | null>(null);
    const [dragOverTargetId, setDragOverTargetId] = useState<string | null>(null);

    // Auto-scroll tree container smoothly when dragging near top/bottom/left/right edges
    useEffect(() => {
        if (!draggedAssetId) {
            dragPointerRef.current = null;
            return;
        }

        const handleGlobalDragOver = (e: DragEvent) => {
            dragPointerRef.current = { x: e.clientX, y: e.clientY };
        };
        const handleGlobalDragEnd = () => {
            dragPointerRef.current = null;
        };

        window.addEventListener('dragover', handleGlobalDragOver, true);
        window.addEventListener('dragend', handleGlobalDragEnd, true);
        window.addEventListener('drop', handleGlobalDragEnd, true);

        let rafId = 0;
        const step = () => {
            const container = treeScrollRef.current;
            const pos = dragPointerRef.current;
            if (container && pos) {
                const rect = container.getBoundingClientRect();
                const threshold = 90;
                const maxSpeed = 16;

                if (pos.y < rect.top + threshold) {
                    const ratio = Math.min(1, (rect.top + threshold - pos.y) / threshold);
                    container.scrollTop -= Math.ceil(maxSpeed * ratio);
                } else if (pos.y > rect.bottom - threshold) {
                    const ratio = Math.min(1, (pos.y - (rect.bottom - threshold)) / threshold);
                    container.scrollTop += Math.ceil(maxSpeed * ratio);
                }

                if (pos.x < rect.left + threshold) {
                    const ratio = Math.min(1, (rect.left + threshold - pos.x) / threshold);
                    container.scrollLeft -= Math.ceil(maxSpeed * ratio);
                } else if (pos.x > rect.right - threshold) {
                    const ratio = Math.min(1, (pos.x - (rect.right - threshold)) / threshold);
                    container.scrollLeft += Math.ceil(maxSpeed * ratio);
                }
            }
            rafId = requestAnimationFrame(step);
        };

        rafId = requestAnimationFrame(step);

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener('dragover', handleGlobalDragOver, true);
            window.removeEventListener('dragend', handleGlobalDragEnd, true);
            window.removeEventListener('drop', handleGlobalDragEnd, true);
        };
    }, [draggedAssetId]);

    // Inline Rename State
    const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
    const [editingAssetName, setEditingAssetName] = useState('');
    const [isSavingName, setIsSavingName] = useState(false);

    // Map Assets by ID
    const assetMap = useMemo(() => {
        const map = new Map<string, Asset>();
        rawAssets.forEach(a => map.set(a.id, a));
        return map;
    }, [rawAssets]);

    // Map Locations by ID
    const locationMap = useMemo(() => {
        const map = new Map<string, Location>();
        locations.forEach(l => map.set(l.id, l));
        return map;
    }, [locations]);

    // Parent to Children map for Asset Hierarchy
    const childrenMap = useMemo(() => {
        const map = new Map<string | null, Asset[]>();
        rawAssets.forEach(asset => {
            const pid = asset.parentId || (asset as any).parentAssetId || null;
            if (!map.has(pid)) {
                map.set(pid, []);
            }
            map.get(pid)!.push(asset);
        });
        return map;
    }, [rawAssets]);

    // Top-Level Machines (no parent asset)
    const topLevelMachines = useMemo(() => {
        const list = childrenMap.get(null) || [];
        if (!searchQuery.trim()) return list;
        const q = searchQuery.toLowerCase();
        return list.filter(a => a.name.toLowerCase().includes(q) || a.barCode?.toLowerCase().includes(q));
    }, [childrenMap, searchQuery]);

    // Filtered Locations for Facility Placement Left Column
    const filteredLocations = useMemo(() => {
        if (!locationSearch.trim()) return locations;
        const q = locationSearch.toLowerCase().trim();
        return locations.filter(l => l.name.toLowerCase().includes(q));
    }, [locations, locationSearch]);

    // Filtered Assets for Facility Placement Right Column
    const filteredFacilityAssets = useMemo(() => {
        let list = rawAssets;
        if (facilitySearch.trim()) {
            const q = facilitySearch.toLowerCase().trim();
            list = list.filter(a => 
                a.name.toLowerCase().includes(q) ||
                a.category?.toLowerCase().includes(q) ||
                a.barCode?.toLowerCase().includes(q) ||
                a.serialNumber?.toLowerCase().includes(q) ||
                (a as any).brand?.toLowerCase().includes(q) ||
                (a as any).model?.toLowerCase().includes(q)
            );
        }
        return list;
    }, [rawAssets, facilitySearch]);

    // Partition into Stationed Here vs Unassigned vs Other Rooms
    const { stationedAssets, unassignedAssets, otherRoomAssets } = useMemo(() => {
        const stationed: Asset[] = [];
        const unassigned: Asset[] = [];
        const otherRoom: Asset[] = [];

        filteredFacilityAssets.forEach(a => {
            const hasValidLoc = a.locationId && a.locationId.trim() !== '' && locationMap.has(a.locationId);
            if (!hasValidLoc) {
                unassigned.push(a);
            } else if (selectedLocationId && a.locationId === selectedLocationId) {
                stationed.push(a);
            } else {
                otherRoom.push(a);
            }
        });

        return { 
            stationedAssets: stationed, 
            unassignedAssets: unassigned, 
            otherRoomAssets: otherRoom 
        };
    }, [filteredFacilityAssets, selectedLocationId, locationMap]);

    // Helper to get descendant IDs (prevent circular parent references)
    const getDescendantIds = (rootId: string): Set<string> => {
        const descendants = new Set<string>();
        const queue = [...(childrenMap.get(rootId) || []).map(c => c.id)];
        while (queue.length > 0) {
            const current = queue.shift()!;
            descendants.add(current);
            const children = childrenMap.get(current) || [];
            children.forEach(c => {
                if (!descendants.has(c.id)) {
                    queue.push(c.id);
                }
            });
        }
        return descendants;
    };

    // Execute Re-parenting Connection
    const executeConnect = async (childId: string, targetParentId: string | null) => {
        if (childId === targetParentId) {
            toast.error("An asset cannot be its own parent");
            return;
        }

        if (targetParentId) {
            const descendants = getDescendantIds(childId);
            if (descendants.has(targetParentId)) {
                toast.error("Circular hierarchy rejected: cannot connect a parent machine into its own sub-component");
                return;
            }
        }

        const childName = assetMap.get(childId)?.name || 'Asset';
        const parent = targetParentId ? assetMap.get(targetParentId) : null;
        const parentName = parent ? parent.name : 'Top-Level Machine';

        try {
            await updateAsset.mutateAsync({
                id: childId,
                data: { 
                    parentAssetId: targetParentId || null,
                    ...(targetParentId ? {
                        lockLocationToParent: true,
                        ...(parent?.locationId ? { locationId: parent.locationId } : {})
                    } : {})
                }
            });
            toast.success(
                targetParentId
                    ? `Connected "${childName}" under "${parentName}" (Co-located in same room)!`
                    : `Detached "${childName}" to Top-Level Machine!`
            );
            setLinkingSourceId(null);
            setDraggedAssetId(null);
            setDragOverTargetId(null);
            refetch();
        } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to update asset hierarchy");
        }
    };

    // Location Ancestor Path generator (L1 Site -> L2 Building -> L3 Floor -> L4 Room)
    const getLocationPath = (locId: string | null | undefined): Location[] => {
        if (!locId) return [];
        const path: Location[] = [];
        const visited = new Set<string>();
        let curr = locationMap.get(locId);
        while (curr && !visited.has(curr.id)) {
            visited.add(curr.id);
            path.unshift(curr);
            curr = curr.parentId ? locationMap.get(curr.parentId) : undefined;
        }
        return path;
    };

    const getLocationLevelLabel = (level: number): string => {
        switch (level) {
            case 1: return 'Level 1 • Site';
            case 2: return 'Level 2 • Building';
            case 3: return 'Level 3 • Floor/Dept';
            case 4: return 'Level 4 • Room/Zone';
            default: return `Level ${level}`;
        }
    };

    // Location Children Map for nested hierarchy
    const locationChildrenMap = useMemo(() => {
        const map = new Map<string | null, Location[]>();
        locations.forEach(loc => {
            const pid = loc.parentId && locationMap.has(loc.parentId) ? loc.parentId : null;
            if (!map.has(pid)) {
                map.set(pid, []);
            }
            map.get(pid)!.push(loc);
        });
        return map;
    }, [locations, locationMap]);

    // Check if location or any descendant matches locationSearch
    const matchesLocationSearch = (locId: string): boolean => {
        if (!locationSearch.trim()) return true;
        const q = locationSearch.toLowerCase().trim();
        const loc = locationMap.get(locId);
        if (loc?.name.toLowerCase().includes(q)) return true;
        const children = locationChildrenMap.get(locId) || [];
        return children.some(c => matchesLocationSearch(c.id));
    };

    // Asset Tier & Hierarchy Info (Tier 1: Main Machine, Tier 2: Sub-Assembly, Tier 3: Component)
    const getAssetTierInfo = (assetId: string) => {
        const asset = assetMap.get(assetId);
        const pid = asset?.parentId || (asset as any)?.parentAssetId;
        const parent = pid ? assetMap.get(pid) : undefined;
        const children = childrenMap.get(assetId) || [];

        if (!parent) {
            return {
                tier: 1,
                label: 'Tier 1 • Main Machine',
                pillClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200 border-rose-300 dark:border-rose-800',
                parentAsset: undefined,
                childCount: children.length
            };
        }

        const grandparentPid = parent.parentId || (parent as any)?.parentAssetId;
        if (!grandparentPid) {
            return {
                tier: 2,
                label: 'Tier 2 • Sub-Assembly',
                pillClass: 'bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-200 border-violet-300 dark:border-violet-800',
                parentAsset: parent,
                childCount: children.length
            };
        }

        return {
            tier: 3,
            label: 'Tier 3 • Component',
            pillClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200 border-amber-300 dark:border-amber-800',
            parentAsset: parent,
            childCount: children.length
        };
    };

    // Execute Location Placement Connection with Contradiction Protection
    const executeLocationChange = async (assetId: string, newLocationId: string | null) => {
        const asset = assetMap.get(assetId);
        const pid = asset?.parentId || (asset as any)?.parentAssetId;
        const parent = pid ? assetMap.get(pid) : undefined;

        // Check if child asset has location locked to its parent machine
        const isLockedToParent = (asset?.specifications as any)?.lockLocationToParent !== false;

        if (parent && isLockedToParent) {
            const parentLocId = parent.locationId || null;
            if (newLocationId !== parentLocId) {
                const parentName = parent.name || 'Parent Machine';
                const parentLocName = parentLocId && locationMap.has(parentLocId) 
                    ? locationMap.get(parentLocId)!.name 
                    : 'Unassigned';
                toast.error(
                    `Cannot move "${asset?.name}". It is physically locked to parent machine "${parentName}" in "${parentLocName}". Unlock location or move the parent machine instead.`,
                    { duration: 5500 }
                );
                return;
            }
        }

        const descendantIds = Array.from(getDescendantIds(assetId));
        
        // If asset has sub-assemblies/components, prompt user for cascade move/unassign
        if (descendantIds.length > 0) {
            setCascadeModalData({
                assetId,
                targetLocationId: newLocationId,
                childIds: descendantIds
            });
            return;
        }

        await performMove(assetId, newLocationId, false);
    };

    // Quick toggle for locking location to parent
    const handleToggleLocationLock = async (asset: Asset, e: React.MouseEvent) => {
        e.stopPropagation();
        const currentLocked = (asset.specifications as any)?.lockLocationToParent !== false;
        const newLocked = !currentLocked;
        try {
            await updateAsset.mutateAsync({
                id: asset.id,
                data: {
                    lockLocationToParent: newLocked
                }
            });
            toast.success(
                newLocked 
                    ? `Locked "${asset.name}" location to parent machine (Same Room)` 
                    : `Unlocked "${asset.name}" location. It can now be situated in any room independently!`
            );
            refetch();
        } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to toggle location lock");
        }
    };

    const performMove = async (assetId: string, newLocationId: string | null, cascadeChildren: boolean) => {
        const assetName = assetMap.get(assetId)?.name || 'Asset';
        const locationName = newLocationId ? (locationMap.get(newLocationId)?.name || 'Location') : 'Unassigned (No Location)';
        const descendantIds = cascadeChildren ? Array.from(getDescendantIds(assetId)) : [];
        const allIds = [assetId, ...descendantIds];

        setIsCascading(true);
        try {
            await Promise.all(
                allIds.map(id => updateAsset.mutateAsync({ id, data: { locationId: newLocationId } }))
            );
            if (!newLocationId) {
                if (descendantIds.length > 0) {
                    toast.success(`Unassigned "${assetName}" and ${descendantIds.length} sub-assemblies from facility!`);
                } else {
                    toast.success(`Unassigned "${assetName}" from room!`);
                }
            } else {
                if (descendantIds.length > 0) {
                    toast.success(`Relocated "${assetName}" and ${descendantIds.length} sub-assemblies to "${locationName}"!`);
                } else {
                    toast.success(`Relocated "${assetName}" to "${locationName}"!`);
                }
            }
            refetch();
        } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to update asset location");
        } finally {
            setIsCascading(false);
            setCascadeModalData(null);
        }
    };

    // Execute Criticality Change
    const executeCriticalityChange = async (assetId: string, newCriticality: string) => {
        const assetName = assetMap.get(assetId)?.name || 'Asset';
        try {
            await updateAsset.mutateAsync({
                id: assetId,
                data: { criticality: newCriticality }
            });
            toast.success(`Updated "${assetName}" criticality to ${newCriticality}!`);
            refetch();
        } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to update criticality");
        }
    };

    // Inline Rename Handlers
    const handleStartRename = (asset: Asset, e: React.MouseEvent) => {
        e.stopPropagation();
        setEditingAssetId(asset.id);
        setEditingAssetName(asset.name);
    };

    const handleSaveRename = async (assetId: string, e?: React.FormEvent) => {
        if (e) e.preventDefault();
        const trimmed = editingAssetName.trim();
        if (!trimmed) {
            toast.error("Asset name cannot be empty");
            return;
        }

        setIsSavingName(true);
        try {
            await updateAsset.mutateAsync({
                id: assetId,
                data: { name: trimmed }
            });
            toast.success(`Renamed to "${trimmed}"`);
            setEditingAssetId(null);
            refetch();
        } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to rename asset");
        } finally {
            setIsSavingName(false);
        }
    };

    // Status styling badge with interactive 1-click dropdown
    const renderStatusBadge = (assetOrStatus?: Asset | string, assetIdFallback?: string) => {
        if (typeof assetOrStatus === 'object' && assetOrStatus?.id) {
            return (
                <AssetStatusDropdown 
                    assetId={assetOrStatus.id} 
                    assetName={assetOrStatus.name} 
                    currentStatus={assetOrStatus.status} 
                    size="sm" 
                />
            );
        }
        if (typeof assetOrStatus === 'string' && assetIdFallback) {
            const assetObj = assetMap.get(assetIdFallback);
            return (
                <AssetStatusDropdown 
                    assetId={assetIdFallback} 
                    assetName={assetObj?.name || 'Asset'} 
                    currentStatus={assetOrStatus} 
                    size="sm" 
                />
            );
        }
        const status = typeof assetOrStatus === 'string' ? assetOrStatus : '';
        switch (status?.toUpperCase()) {
            case 'OPERATIONAL':
                return <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 border border-emerald-200">Operational</span>;
            case 'DOWN':
                return <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-red-100 text-red-800 dark:bg-red-950/60 border border-red-200">Down</span>;
            case 'MAINTENANCE':
                return <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-orange-100 text-orange-800 dark:bg-orange-950/60 border border-orange-200">Maintenance</span>;
            case 'STANDBY':
                return <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950/60 border border-blue-200">Standby</span>;
            default:
                return <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-700 border border-slate-200">Active</span>;
        }
    };

    // Render an asset card inside a cascade column
    const renderAssetCard = (asset: Asset, depth: number) => {
        const theme = ASSET_TIER_THEMES[Math.min(depth, ASSET_TIER_THEMES.length - 1)];
        const isSelected = selectedPath[depth] === asset.id;
        const subCount = (childrenMap.get(asset.id) || []).length;
        const isLinkingSource = linkingSourceId === asset.id;
        const isDragTarget = dragOverTargetId === asset.id;
        const loc = asset.locationId ? locationMap.get(asset.locationId) : undefined;
        const isEditingThis = editingAssetId === asset.id;
        const pid = asset.parentId || (asset as any).parentAssetId;
        const parentAsset = pid ? assetMap.get(pid) : null;

        return (
            <div
                key={asset.id}
                draggable={!isEditingThis}
                onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', asset.id);
                    e.dataTransfer.effectAllowed = 'move';
                    setDraggedAssetId(asset.id);
                }}
                onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (draggedAssetId && draggedAssetId !== asset.id) {
                        setDragOverTargetId(asset.id);
                    }
                }}
                onDragLeave={() => setDragOverTargetId(null)}
                onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const droppedId = e.dataTransfer.getData('text/plain') || draggedAssetId;
                    if (droppedId && droppedId !== asset.id) {
                        executeConnect(droppedId, asset.id);
                    }
                }}
                onClick={() => {
                    if (linkingSourceId && linkingSourceId !== asset.id) {
                        executeConnect(linkingSourceId, asset.id);
                    } else {
                        const newPath = [...selectedPath.slice(0, depth), asset.id];
                        setSelectedPath(newPath);
                    }
                }}
                className={cn(
                    "p-3 rounded-xl transition-all cursor-pointer relative group text-left",
                    theme.cardAccentBar,
                    isSelected 
                        ? theme.cardSelected
                        : cn(theme.cardBorder, theme.cardBg, theme.cardBorderHover, "border shadow-2xs"),
                    isDragTarget && "border-2 border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/20 scale-102",
                    isLinkingSource && "ring-2 ring-rose-600 animate-pulse bg-rose-50/60"
                )}
            >
                <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                        <Move className="w-3.5 h-3.5 text-muted-foreground/40 group-hover:text-primary transition-colors cursor-grab shrink-0" />
                        
                        {isEditingThis ? (
                            <div className="flex items-center gap-1.5 flex-1" onClick={e => e.stopPropagation()}>
                                <input
                                    type="text"
                                    value={editingAssetName}
                                    onChange={e => setEditingAssetName(e.target.value)}
                                    onKeyDown={e => {
                                        if (e.key === 'Enter') handleSaveRename(asset.id, e);
                                        if (e.key === 'Escape') setEditingAssetId(null);
                                    }}
                                    className="h-7 px-2 bg-card border border-primary rounded text-[12px] font-bold focus:outline-none w-full"
                                    autoFocus
                                />
                                <button
                                    disabled={isSavingName}
                                    onClick={e => handleSaveRename(asset.id, e)}
                                    className="p-1 hover:bg-emerald-500/10 text-emerald-600 rounded shrink-0"
                                >
                                    {isSavingName ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                    onClick={e => { e.stopPropagation(); setEditingAssetId(null); }}
                                    className="p-1 hover:bg-muted text-muted-foreground rounded shrink-0"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ) : (
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <span className="text-[13px] font-bold text-foreground truncate" title={asset.name}>
                                    {asset.name}
                                </span>
                                <button
                                    type="button"
                                    onClick={e => handleStartRename(asset, e)}
                                    className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-muted text-muted-foreground hover:text-primary rounded transition-all shrink-0"
                                    title="Rename asset inline"
                                >
                                    <Pencil className="w-3 h-3" />
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Sub-assets pill or selected chevron */}
                    <div className="flex items-center gap-1.5 shrink-0">
                        {renderStatusBadge(asset)}
                        {subCount > 0 ? (
                            <span 
                                className={cn("text-[10px] font-bold px-2 py-0.5 rounded-md shadow-2xs flex items-center gap-1 border", theme.cardBadge)}
                                title={`${subCount} sub-asset(s) inside "${asset.name}"`}
                            >
                                <Layers className="w-3 h-3 shrink-0" />
                                <span>{subCount} {subCount === 1 ? 'sub-asset' : 'sub-assets'}</span>
                                <ChevronRight className="w-3 h-3 shrink-0 font-bold" />
                            </span>
                        ) : (
                            isSelected && <ChevronRight className={cn("w-3.5 h-3.5 shrink-0 font-bold", theme.cardSelectedChevron)} />
                        )}
                    </div>
                </div>

                {/* Inside Parent Machine indicator (matching Location cards) */}
                {parentAsset && (
                    <div className={cn("text-[10px] flex items-center gap-1 mt-1 pl-5 font-semibold truncate", theme.cardInsideText || 'text-violet-600 dark:text-violet-400')}>
                        <CornerDownRight className={cn("w-3 h-3 shrink-0", theme.cardInsideIcon || 'text-violet-500')} />
                        <span>Inside: <strong className="text-foreground">{parentAsset.name}</strong></span>
                    </div>
                )}

                {/* Sub-info: Location badge & Serial */}
                <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground gap-2 pt-1 border-t border-border/40">
                    <span className="flex items-center gap-1 truncate" title={loc?.name || 'No location'}>
                        <MapPin className="w-3 h-3 shrink-0 text-muted-foreground/70" />
                        <span className="truncate">{loc?.name || 'Unassigned'}</span>
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                        {depth > 0 && (() => {
                            const isLocked = (asset.specifications as any)?.lockLocationToParent !== false;
                            return (
                                <button
                                    type="button"
                                    onClick={(e) => handleToggleLocationLock(asset, e)}
                                    className={cn(
                                        "text-[9.5px] font-bold px-1.5 py-0.2 rounded border flex items-center gap-1 transition-colors cursor-pointer",
                                        isLocked 
                                            ? "bg-primary/10 hover:bg-primary/20 text-primary border-primary/20" 
                                            : "bg-sky-100 hover:bg-sky-200 text-sky-800 dark:bg-sky-950 dark:text-sky-200 border-sky-300"
                                    )}
                                    title={isLocked ? "Same room as parent (Locked). Click to allow independent room." : "Independent room. Click to lock to parent room."}
                                >
                                    {isLocked ? <Lock className="w-2.5 h-2.5" /> : <Globe className="w-2.5 h-2.5" />}
                                    <span>{isLocked ? 'Same Room' : 'Independent'}</span>
                                </button>
                            );
                        })()}

                        {asset.barCode && (
                            <span className="text-[10px] font-mono text-muted-foreground/60 shrink-0">
                                #{asset.barCode}
                            </span>
                        )}
                    </div>
                </div>

                {/* Card Action Drawer (Connect / Unassign / Inspect) */}
                <div className="mt-2.5 pt-2 border-t border-border/50 flex items-center justify-between text-[11px]">
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            setLinkingSourceId(isLinkingSource ? null : asset.id);
                        }}
                        className={cn("hover:underline flex items-center gap-1 font-bold transition-colors", theme.cardPullConnect)}
                    >
                        <Link2 className="w-3 h-3" />
                        {isLinkingSource ? 'Cancel' : 'Pull & Connect'}
                    </button>

                    <div className="flex items-center gap-1.5">
                        {depth > 0 && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    executeConnect(asset.id, null);
                                }}
                                className="text-amber-600 dark:text-amber-400 hover:text-amber-700 hover:bg-amber-500/10 px-1.5 py-0.5 rounded font-bold flex items-center gap-1 transition-colors text-[11px]"
                                title={`Unassign "${asset.name}" from parent machine`}
                            >
                                <Unlink className="w-3 h-3 text-amber-500" />
                                Unassign
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onSelectAsset?.(asset);
                            }}
                            className="text-muted-foreground hover:text-foreground font-semibold px-1 py-0.5 rounded transition-colors text-[11px]"
                        >
                            Inspect
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    // Render top-down Org Chart node in Tree View Mode
    const renderOrgNode = (assetId: string, depth = 0): React.ReactNode => {
        const asset = assetMap.get(assetId);
        if (!asset) return null;
        const children = childrenMap.get(assetId) || [];
        const theme = ASSET_TIER_THEMES[Math.min(depth, ASSET_TIER_THEMES.length - 1)];
        const isCollapsed = collapsedTreeIds.has(asset.id);
        const isLinkingSource = linkingSourceId === asset.id;
        const isDragTarget = dragOverTargetId === asset.id;
        const isEditingThis = editingAssetId === asset.id;
        const loc = asset.locationId ? locationMap.get(asset.locationId) : undefined;

        return (
            <div key={asset.id} className="flex flex-col items-center">
                {/* Node Card */}
                <div
                    draggable={!isEditingThis}
                    onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', asset.id);
                        setDraggedAssetId(asset.id);
                    }}
                    onDragEnd={() => {
                        setDraggedAssetId(null);
                        setDragOverTargetId(null);
                        dragPointerRef.current = null;
                    }}
                    onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (draggedAssetId && draggedAssetId !== asset.id) {
                            setDragOverTargetId(asset.id);
                        }
                    }}
                    onDragLeave={() => setDragOverTargetId(null)}
                    onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const droppedId = e.dataTransfer.getData('text/plain') || draggedAssetId;
                        if (droppedId && droppedId !== asset.id) {
                            executeConnect(droppedId, asset.id);
                        }
                        setDragOverTargetId(null);
                    }}
                    onClick={() => {
                        if (linkingSourceId && linkingSourceId !== asset.id) {
                            executeConnect(linkingSourceId, asset.id);
                        }
                    }}
                    className={cn(
                        "w-[230px] rounded-xl border bg-card p-2.5 shadow-xs transition-all group relative cursor-grab active:cursor-grabbing",
                        theme.treeNodeBorder,
                        theme.cardAccentBar,
                        isDragTarget && "border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/30 scale-[1.03]",
                        isLinkingSource && "ring-2 ring-rose-600 animate-pulse bg-rose-50/60",
                        linkingSourceId && linkingSourceId !== asset.id && "hover:border-emerald-500 hover:bg-emerald-50/40 cursor-pointer"
                    )}
                >
                    {/* Top row: Tier badge + Status + Collapse toggle */}
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                        <span className={cn("text-[9.5px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0", theme.treeNodeBadge)}>
                            {depth === 0 ? 'Tier 1 · Main' : `Tier ${depth + 1}`}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                            {renderStatusBadge(asset)}
                            {children.length > 0 && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setCollapsedTreeIds(prev => {
                                            const next = new Set(prev);
                                            if (next.has(asset.id)) next.delete(asset.id);
                                            else next.add(asset.id);
                                            return next;
                                        });
                                    }}
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-muted hover:bg-muted/80 text-[10px] font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                    title={isCollapsed ? `Expand ${children.length} sub-assets` : `Collapse ${children.length} sub-assets`}
                                >
                                    <span>{children.length}</span>
                                    <ChevronDown className={cn("w-3 h-3 transition-transform", isCollapsed && "-rotate-90")} />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Name + Icon / Inline Rename */}
                    {isEditingThis ? (
                        <div className="flex items-center gap-1 my-1" onClick={e => e.stopPropagation()}>
                            <input
                                type="text"
                                value={editingAssetName}
                                onChange={e => setEditingAssetName(e.target.value)}
                                onKeyDown={e => {
                                    if (e.key === 'Enter') handleSaveRename(asset.id, e);
                                    if (e.key === 'Escape') setEditingAssetId(null);
                                }}
                                className="h-6 px-1.5 bg-card border border-primary rounded text-xs font-bold w-full focus:outline-none"
                                autoFocus
                            />
                            <button
                                disabled={isSavingName}
                                onClick={e => handleSaveRename(asset.id, e)}
                                className="p-0.5 hover:bg-emerald-500/10 text-emerald-600 rounded shrink-0"
                            >
                                {isSavingName ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                            </button>
                            <button
                                onClick={e => { e.stopPropagation(); setEditingAssetId(null); }}
                                className="p-0.5 hover:bg-muted text-muted-foreground rounded shrink-0"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ) : (
                        <div className="flex items-start gap-2 min-w-0">
                            {depth === 0 ? (
                                <Building2 className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            ) : depth === 1 ? (
                                <Layers className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                            ) : depth === 2 ? (
                                <Box className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            ) : (
                                <CornerDownRight className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1">
                                    <span className="text-[12.5px] font-bold text-foreground truncate" title={asset.name}>
                                        {asset.name}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={e => handleStartRename(asset, e)}
                                        className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-muted text-muted-foreground hover:text-primary rounded transition-all shrink-0"
                                        title="Rename inline"
                                    >
                                        <Pencil className="w-3 h-3" />
                                    </button>
                                </div>
                                {loc && (
                                    <p className="text-[10.5px] text-muted-foreground truncate mt-0.5" title={loc.name}>
                                        {loc.name}
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Action Strip */}
                    <div className="mt-2 pt-1.5 border-t border-border/50 flex items-center justify-between gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setLinkingSourceId(isLinkingSource ? null : asset.id);
                            }}
                            className={cn("inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-semibold hover:bg-primary/10 transition-colors cursor-pointer", theme.cardPullConnect)}
                            title="Connect to a parent machine"
                        >
                            <Link2 className="w-3 h-3" />
                            <span>{isLinkingSource ? 'Cancel' : 'Connect'}</span>
                        </button>
                        <div className="flex items-center gap-1">
                            {depth > 0 && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        executeConnect(asset.id, null);
                                    }}
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10.5px] font-semibold text-amber-600 hover:bg-amber-500/10 transition-colors cursor-pointer"
                                    title="Detach from parent (move to Tier 1)"
                                >
                                    <Unlink className="w-3 h-3" />
                                    <span>Detach</span>
                                </button>
                            )}
                            {onSelectAsset && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onSelectAsset(asset);
                                    }}
                                    className="px-1.5 py-0.5 rounded bg-muted/70 hover:bg-muted text-[10.5px] font-semibold text-foreground transition-colors cursor-pointer"
                                >
                                    Edit
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {/* Branching Connector Lines & Children */}
                {children.length > 0 && !isCollapsed && (
                    <div className="flex flex-col items-center">
                        <div className="w-0.5 h-5 bg-slate-300 dark:bg-slate-700" />
                        <div className="flex items-start justify-center">
                            {children.map((child, idx) => (
                                <div key={child.id} className="relative flex flex-col items-center px-2.5">
                                    {children.length > 1 && idx > 0 && (
                                        <div className="absolute top-0 left-0 w-1/2 h-0.5 bg-slate-300 dark:bg-slate-700" />
                                    )}
                                    {children.length > 1 && idx < children.length - 1 && (
                                        <div className="absolute top-0 right-0 w-1/2 h-0.5 bg-slate-300 dark:bg-slate-700" />
                                    )}
                                    <div className="w-0.5 h-5 bg-slate-300 dark:bg-slate-700" />
                                    {renderOrgNode(child.id, depth + 1)}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="flex flex-col h-full bg-transparent overflow-hidden font-sans">
            {/* Top Toolbar */}
            <div className="p-4 border-b border-border bg-card/60 backdrop-blur-md flex flex-wrap items-center justify-between gap-4 shrink-0 z-20">
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-primary/10 text-primary border border-primary/20 shadow-xs">
                        <Cpu className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-base font-extrabold text-foreground flex items-center gap-2">
                            Asset Architecture & Hierarchy Studio
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-primary text-white uppercase tracking-wider">
                                Pro
                            </span>
                        </h2>
                        <p className="text-[12px] text-muted-foreground">
                            Configure machine sub-assemblies, equipment trees, and facility room placement
                        </p>
                    </div>
                </div>

                {/* Studio Mode Selector */}
                <div className="flex items-center gap-2 bg-muted/60 p-1 rounded-xl border border-border">
                    <button
                        type="button"
                        onClick={() => setStudioMode('hierarchy')}
                        className={cn(
                            "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-bold transition-all",
                            studioMode === 'hierarchy'
                                ? "bg-card text-foreground shadow-xs border border-border"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <Layers className="w-3.5 h-3.5" />
                        Machine Hierarchy
                    </button>
                    <button
                        type="button"
                        onClick={() => setStudioMode('facility')}
                        className={cn(
                            "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-bold transition-all",
                            studioMode === 'facility'
                                ? "bg-card text-foreground shadow-xs border border-border"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <MapPin className="w-3.5 h-3.5" />
                        Facility Placement
                    </button>
                    <button
                        type="button"
                        onClick={() => setStudioMode('criticality')}
                        className={cn(
                            "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-bold transition-all",
                            studioMode === 'criticality'
                                ? "bg-card text-foreground shadow-xs border border-border"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Criticality Board
                    </button>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2">
                    {studioMode === 'hierarchy' && (
                        <div className="flex items-center bg-muted/60 p-0.5 rounded-lg border border-border">
                            <button
                                type="button"
                                onClick={() => setViewMode('cascade')}
                                className={cn(
                                    "p-1.5 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all",
                                    viewMode === 'cascade' ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                                )}
                                title="Cascade Columns View"
                            >
                                <Columns className="w-3.5 h-3.5" />
                                Columns
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('tree')}
                                className={cn(
                                    "p-1.5 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all",
                                    viewMode === 'tree' ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                                )}
                                title="Visual Equipment Tree"
                            >
                                <FolderTree className="w-3.5 h-3.5" />
                                Tree View
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Linking Banner when in Pull & Connect Mode */}
            {linkingSourceId && (
                <div className="bg-rose-500/10 border-b border-rose-500/20 px-6 py-2.5 flex items-center justify-between gap-4 animate-in fade-in shrink-0">
                    <div className="flex items-center gap-2 text-[12px] font-bold text-rose-700 dark:text-rose-300">
                        <Link2 className="w-4 h-4 animate-spin text-rose-600" />
                        <span>
                            Connecting component <span className="underline font-black">{assetMap.get(linkingSourceId)?.name}</span>. Click on any target parent machine below to link, or drag it directly.
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => executeConnect(linkingSourceId, null)}
                            className="px-2.5 py-1 rounded bg-rose-600 text-white font-bold text-[11px] hover:bg-rose-700 transition-all shadow-xs"
                        >
                            Make Top-Level
                        </button>
                        <button
                            type="button"
                            onClick={() => setLinkingSourceId(null)}
                            className="p-1 hover:bg-rose-200/50 rounded text-rose-800 transition-all"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}

            {/* Top Unparent Drag Target (Cascade / Hierarchy Mode) */}
            {studioMode === 'hierarchy' && viewMode === 'cascade' && (
                <div
                    onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverTargetId('__ROOT__');
                    }}
                    onDragLeave={() => setDragOverTargetId(null)}
                    onDrop={(e) => {
                        e.preventDefault();
                        const droppedId = e.dataTransfer.getData('text/plain') || draggedAssetId;
                        if (droppedId) {
                            executeConnect(droppedId, null);
                        }
                    }}
                    className={cn(
                        "mx-6 mt-4 p-3 rounded-xl border border-dashed text-center transition-all flex items-center justify-center gap-2 text-[12px] font-bold shrink-0",
                        dragOverTargetId === '__ROOT__'
                            ? "border-rose-500 bg-rose-50/70 text-rose-700 ring-2 ring-rose-500/20 scale-101"
                            : "border-border/80 bg-muted/20 text-muted-foreground hover:bg-muted/40"
                    )}
                >
                    <Unlink className="w-4 h-4 text-rose-600" />
                    <span>Drop here to make Standalone / Top-Level Machine</span>
                </div>
            )}

            {/* Main Studio Body */}
            <div className="flex-1 overflow-auto p-6 min-h-0">
                {/* 1. MACHINE HIERARCHY CASCADE MODE */}
                {studioMode === 'hierarchy' && viewMode === 'cascade' && (
                    <div className="flex items-start gap-5 h-full overflow-x-auto pb-4">
                        {/* Column 1: Top-Level Machines */}
                        <div className={cn(
                            "w-[340px] shrink-0 flex flex-col max-h-full rounded-2xl border shadow-sm transition-all overflow-hidden bg-card",
                            ASSET_TIER_THEMES[0].columnBorder,
                            ASSET_TIER_THEMES[0].columnBg
                        )}>
                            <div className={cn("h-1.5 w-full shrink-0", ASSET_TIER_THEMES[0].topStripe)} />
                            <div className={cn("p-3.5 border-b flex items-center justify-between gap-2 shrink-0", ASSET_TIER_THEMES[0].headerBg, ASSET_TIER_THEMES[0].headerBorder)}>
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className={cn("p-2 rounded-xl text-white shadow-xs shrink-0", ASSET_TIER_THEMES[0].headerIconPill)}>
                                        <Building2 className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <h3 className="font-bold text-[13px] text-foreground truncate">Main Machines</h3>
                                            <span className={cn("text-[9px] font-extrabold px-1.5 py-0.2 rounded uppercase tracking-wider", ASSET_TIER_THEMES[0].headerLevelPill)}>
                                                Tier 1
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-muted-foreground truncate">
                                            {topLevelMachines.length} top-level {topLevelMachines.length === 1 ? 'unit' : 'units'}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Column Search */}
                            <div className="p-2 border-b border-border/50 bg-background/50">
                                <div className="relative">
                                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground/60" />
                                    <input
                                        type="text"
                                        placeholder="Filter machines..."
                                        value={searchQuery}
                                        onChange={e => setSearchQuery(e.target.value)}
                                        className="w-full h-8 pl-8 pr-2.5 bg-card border border-border rounded-lg text-[12px] font-medium focus:outline-none focus:ring-1 focus:ring-primary"
                                    />
                                </div>
                            </div>

                            {/* Card List */}
                            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                                {topLevelMachines.map(m => renderAssetCard(m, 0))}
                                {topLevelMachines.length === 0 && (
                                    <div className="text-center py-12 text-muted-foreground text-[12px]">
                                        No top-level machines found.
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Subsequent Cascade Columns (Tier 2, Tier 3, etc.) */}
                        {selectedPath.map((parentAssetId, colIndex) => {
                            const parentAsset = assetMap.get(parentAssetId);
                            if (!parentAsset) return null;
                            const childAssets = childrenMap.get(parentAssetId) || [];
                            const depth = colIndex + 1;
                            const theme = ASSET_TIER_THEMES[Math.min(depth, ASSET_TIER_THEMES.length - 1)];

                            return (
                                <div
                                    key={parentAssetId}
                                    className={cn(
                                        "w-[340px] shrink-0 flex flex-col max-h-full rounded-2xl border shadow-sm transition-all overflow-hidden bg-card animate-in fade-in slide-in-from-left-4",
                                        theme.columnBorder,
                                        theme.columnBg
                                    )}
                                >
                                    <div className={cn("h-1.5 w-full shrink-0", theme.topStripe)} />
                                    <div className={cn("p-3.5 border-b flex items-center justify-between gap-2 shrink-0", theme.headerBg, theme.headerBorder)}>
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className={cn("p-2 rounded-xl text-white shadow-xs shrink-0", theme.headerIconPill)}>
                                                <Layers className="w-4 h-4" />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <h3 className="font-bold text-[13px] text-foreground truncate">
                                                        {theme.levelName}
                                                    </h3>
                                                    <span className={cn("text-[9px] font-extrabold px-1.5 py-0.2 rounded uppercase tracking-wider", theme.headerLevelPill)}>
                                                        Tier {depth + 1}
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-muted-foreground truncate" title={`Inside ${parentAsset.name}`}>
                                                    in <span className="font-semibold text-foreground/80">{parentAsset.name}</span> • {childAssets.length} {childAssets.length === 1 ? 'part' : 'parts'}
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Card List */}
                                    <div 
                                        onDragOver={(e) => {
                                            e.preventDefault();
                                            setDragOverTargetId(parentAssetId);
                                        }}
                                        onDragLeave={() => setDragOverTargetId(null)}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            const droppedId = e.dataTransfer.getData('text/plain') || draggedAssetId;
                                            if (droppedId) {
                                                executeConnect(droppedId, parentAssetId);
                                            }
                                        }}
                                        className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-[160px]"
                                    >
                                        {childAssets.map(child => renderAssetCard(child, depth))}
                                        {childAssets.length === 0 && (
                                            <div className="text-center py-12 px-4 border border-dashed rounded-xl border-border/80 text-muted-foreground text-[12px]">
                                                <p className="font-semibold">No sub-components yet</p>
                                                <p className="text-[11px] text-muted-foreground/70 mt-1">
                                                    Drag any asset here or use "Pull & Connect" to link under {parentAsset.name}
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* 2. VISUAL ORG CHART TREE VIEW MODE */}
                {studioMode === 'hierarchy' && viewMode === 'tree' && (
                    <div
                        ref={treeScrollRef}
                        onDragOver={(e) => {
                            if (!draggedAssetId) return;
                            e.preventDefault();
                            dragPointerRef.current = { x: e.clientX, y: e.clientY };
                        }}
                        onDrop={() => {
                            dragPointerRef.current = null;
                        }}
                        className="flex-1 overflow-auto p-4 custom-scrollbar"
                    >
                        <div className="max-w-7xl mx-auto space-y-4">
                            {/* Tree View Header + Zoom & Bird's-Eye Controls */}
                            <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 bg-card/95 backdrop-blur-md border border-border rounded-xl px-4 py-2.5 shadow-xs">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-1.5 bg-indigo-500/10 text-indigo-600 rounded-lg">
                                        <Network className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <h3 className="text-xs font-bold text-foreground">Interactive Equipment Org Chart</h3>
                                        <p className="text-[11px] text-muted-foreground">
                                            Drag any machine card onto another to reparent. Drag near top/bottom edges to auto-scroll.
                                        </p>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {/* Bird's-Eye / Helicopter View Toggle */}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsBirdsEye(prev => {
                                                const next = !prev;
                                                setTreeZoom(next ? 0.65 : 1);
                                                return next;
                                            });
                                        }}
                                        className={cn(
                                            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer",
                                            isBirdsEye
                                                ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                                                : "bg-muted/40 hover:bg-muted text-foreground border-border"
                                        )}
                                        title="Toggle Bird's-Eye overview to see all machines side-by-side for easy drag & drop"
                                    >
                                        {isBirdsEye ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                                        <span>{isBirdsEye ? "Normal View" : "Bird's-Eye View"}</span>
                                    </button>

                                    {/* Zoom Controls */}
                                    <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 overflow-hidden">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsBirdsEye(false);
                                                setTreeZoom(z => Math.max(0.4, Number((z - 0.15).toFixed(2))));
                                            }}
                                            className="p-1.5 hover:bg-muted text-foreground transition-colors cursor-pointer"
                                            title="Zoom out"
                                        >
                                            <ZoomOut className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsBirdsEye(false);
                                                setTreeZoom(1);
                                            }}
                                            className="px-2 py-1 text-[11px] font-bold text-foreground hover:bg-muted border-x border-border min-w-[46px] text-center cursor-pointer"
                                            title="Reset zoom to 100%"
                                        >
                                            {Math.round(treeZoom * 100)}%
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsBirdsEye(false);
                                                setTreeZoom(z => Math.min(1.3, Number((z + 0.15).toFixed(2))));
                                            }}
                                            className="p-1.5 hover:bg-muted text-foreground transition-colors cursor-pointer"
                                            title="Zoom in"
                                        >
                                            <ZoomIn className="w-3.5 h-3.5" />
                                        </button>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setCollapsedTreeIds(new Set())}
                                        className="px-2.5 py-1 rounded-lg border border-border bg-muted/40 hover:bg-muted text-[11px] font-semibold text-foreground transition-colors cursor-pointer"
                                    >
                                        Expand All
                                    </button>
                                    <span className="text-[11px] font-bold px-2.5 py-1 bg-muted rounded-full text-foreground">
                                        {rawAssets.length} Machines
                                    </span>
                                </div>
                            </div>

                            {topLevelMachines.length === 0 ? (
                                <div className="bg-card/60 border border-border rounded-2xl p-10 text-center text-muted-foreground text-xs">
                                    No machines match the current filter.
                                </div>
                            ) : (
                                <div
                                    style={{ zoom: treeZoom }}
                                    className={cn(
                                        isBirdsEye || treeZoom < 0.85
                                            ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start"
                                            : "space-y-5"
                                    )}
                                >
                                    {topLevelMachines.map(m => (
                                        <div key={m.id} className="bg-card/60 border border-border rounded-2xl p-5 shadow-xs flex justify-center overflow-x-auto custom-scrollbar">
                                            {renderOrgNode(m.id, 0)}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* 3. FACILITY LOCATION PLACEMENT MODE */}
                {studioMode === 'facility' && (() => {
                    const renderPlacementAssetCard = (asset: Asset, variant: 'stationed' | 'unassigned' | 'other') => {
                        const tierInfo = getAssetTierInfo(asset.id);
                        const curLoc = locationMap.get(asset.locationId);
                        const parentLoc = tierInfo.parentAsset?.locationId ? locationMap.get(tierInfo.parentAsset.locationId) : undefined;
                        const isLockedToParent = (asset?.specifications as any)?.lockLocationToParent !== false;
                        const isDetachedFromParent = Boolean(
                            tierInfo.parentAsset && 
                            tierInfo.parentAsset.locationId && 
                            asset.locationId && 
                            tierInfo.parentAsset.locationId !== asset.locationId
                        );

                        return (
                            <div
                                key={asset.id}
                                draggable
                                onDragStart={(e) => {
                                    e.dataTransfer.setData('text/plain', asset.id);
                                    setDraggedAssetId(asset.id);
                                }}
                                className={cn(
                                    "p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-2.5 group cursor-grab shadow-2xs hover:shadow-sm",
                                    variant === 'stationed' 
                                        ? "border-2 border-emerald-500/60 bg-card hover:shadow-md"
                                        : variant === 'unassigned'
                                            ? "border-amber-300 dark:border-amber-800/60 bg-card hover:border-amber-500"
                                            : "border-border bg-card hover:border-primary/50"
                                )}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                        <Move className="w-3.5 h-3.5 text-muted-foreground/40 group-hover:text-primary transition-colors shrink-0 mt-0.5" />
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <p className="font-extrabold text-[13px] text-foreground truncate" title={asset.name}>
                                                    {asset.name}
                                                </p>
                                                <span className={cn("text-[9px] font-extrabold px-1.5 py-0.2 rounded border", tierInfo.pillClass)}>
                                                    {tierInfo.label}
                                                </span>
                                                {tierInfo.childCount > 0 && (
                                                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200 border border-violet-300 flex items-center gap-1 shadow-2xs">
                                                        <Layers className="w-3 h-3 text-violet-600" />
                                                        {tierInfo.childCount} {tierInfo.childCount === 1 ? 'sub-asset' : 'sub-assets'} inside
                                                    </span>
                                                )}
                                            </div>

                                            {/* Parent Machine reference & Room Placement Mode */}
                                            {tierInfo.parentAsset && (
                                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                                    <p className="text-[11px] text-muted-foreground flex items-center gap-1 truncate">
                                                        <CornerDownRight className="w-3 h-3 text-muted-foreground/60 shrink-0" />
                                                        <span>Part of: <strong className="text-foreground/80">{tierInfo.parentAsset.name}</strong></span>
                                                    </p>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => handleToggleLocationLock(asset, e)}
                                                        className={cn(
                                                            "text-[9.5px] font-bold px-1.5 py-0.2 rounded border flex items-center gap-1 transition-colors cursor-pointer",
                                                            isLockedToParent 
                                                                ? "bg-primary/10 hover:bg-primary/20 text-primary border-primary/20" 
                                                                : "bg-sky-100 hover:bg-sky-200 text-sky-800 dark:bg-sky-950 dark:text-sky-200 border-sky-300"
                                                        )}
                                                        title={isLockedToParent 
                                                            ? "Co-located: Physically locked to parent machine's room. Click to unlock independent placement." 
                                                            : "Distributed: Sitting in independent room. Click to lock to parent machine room."}
                                                    >
                                                        {isLockedToParent ? <Lock className="w-2.5 h-2.5" /> : <Globe className="w-2.5 h-2.5" />}
                                                        <span>{isLockedToParent ? 'Same Room as Parent' : 'Independent Room'}</span>
                                                    </button>
                                                </div>
                                            )}

                                            <div className="flex items-center gap-1.5 mt-1 text-[11px] text-muted-foreground flex-wrap">
                                                {variant === 'unassigned' && (
                                                    <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200 font-bold text-[10px] border border-amber-200">
                                                        No Location
                                                    </span>
                                                )}
                                                {variant === 'other' && (
                                                    <span className="flex items-center gap-1 truncate">
                                                        <MapPin className="w-3 h-3 text-muted-foreground/60 shrink-0" />
                                                        <span>Currently in: <strong className="text-foreground/80">{curLoc?.name || 'Other Room'}</strong></span>
                                                    </span>
                                                )}
                                                {asset.category && (
                                                    <span className="px-1.5 py-0.2 rounded bg-muted font-medium truncate max-w-[100px]">
                                                        {asset.category}
                                                    </span>
                                                )}
                                                {asset.barCode && (
                                                    <span className="truncate">{asset.barCode}</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                        {renderStatusBadge(asset)}
                                        {variant === 'stationed' && (
                                            <div className="flex items-center gap-1.5">
                                                <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200 text-[10px] font-extrabold flex items-center gap-1 border border-emerald-300">
                                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                                    Stationed Here
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        executeLocationChange(asset.id, null);
                                                    }}
                                                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-600 dark:hover:text-white border border-rose-200 dark:border-rose-900 active:scale-95 cursor-pointer shadow-2xs"
                                                    title={isLockedToParent && tierInfo.parentAsset 
                                                        ? `Cannot unassign independently while locked to parent machine "${tierInfo.parentAsset.name}"` 
                                                        : `Remove "${asset.name}" from ${curLoc?.name || 'this room'} (Move to Unassigned tab)`}
                                                >
                                                    <Unlink className="w-3 h-3" />
                                                    <span>Unassign</span>
                                                </button>
                                            </div>
                                        )}
                                        {variant !== 'stationed' && selectedLocationId && (
                                            isLockedToParent && tierInfo.parentAsset && tierInfo.parentAsset.locationId !== selectedLocationId ? (
                                                <button
                                                    type="button"
                                                    disabled
                                                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-muted text-muted-foreground border border-border flex items-center gap-1 cursor-not-allowed opacity-60"
                                                    title={`Cannot move: Physically locked to parent machine "${tierInfo.parentAsset.name}" in "${parentLoc?.name || 'parent room'}". Unlock location first to place independently.`}
                                                >
                                                    <Lock className="w-3 h-3 text-muted-foreground" />
                                                    <span>Locked to Parent</span>
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => executeLocationChange(asset.id, selectedLocationId)}
                                                    className={cn(
                                                        "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 active:scale-95 cursor-pointer shadow-2xs",
                                                        variant === 'unassigned'
                                                            ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                                            : "bg-primary/10 hover:bg-primary text-primary hover:text-white"
                                                    )}
                                                    title={`Move ${asset.name} to ${locationMap.get(selectedLocationId)?.name || 'this room'}`}
                                                >
                                                    <ArrowRight className="w-3 h-3" />
                                                    <span>Move Here</span>
                                                </button>
                                            )
                                        )}
                                    </div>
                                </div>

                                {/* Contradiction / Detached Sub-Assembly Alert */}
                                {isDetachedFromParent && (
                                    <div className="flex items-center justify-between gap-2 pt-1.5 mt-0.5 border-t border-amber-200/70 dark:border-amber-900/50">
                                        <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1 truncate">
                                            {isLockedToParent ? (
                                                <>
                                                    <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" />
                                                    <span>Locked to parent machine (in <strong>{parentLoc?.name || 'Other Facility'}</strong>)</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Globe className="w-3 h-3 text-sky-600 shrink-0" />
                                                    <span>Distributed equipment (Parent is in <strong>{parentLoc?.name || 'Other Facility'}</strong>)</span>
                                                </>
                                            )}
                                        </span>
                                        {isLockedToParent && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (tierInfo.parentAsset?.locationId) {
                                                        executeLocationChange(asset.id, tierInfo.parentAsset.locationId);
                                                    }
                                                }}
                                                className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500 text-amber-900 hover:text-white dark:text-amber-200 dark:hover:text-black border border-amber-300 transition-all flex items-center gap-1 cursor-pointer shrink-0"
                                            >
                                                <RefreshCw className="w-2.5 h-2.5" />
                                                <span>Sync with Parent</span>
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    };

                    return (
                        <div className="grid grid-cols-12 gap-6 h-full min-h-0">
                            {/* Left Column: Location Tree & Hierarchy Rooms */}
                            <div className="col-span-4 bg-card rounded-2xl border border-border p-4 flex flex-col h-full shadow-xs min-h-0">
                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-border">
                                    <h3 className="font-bold text-[13px] text-foreground flex items-center gap-2">
                                        <MapPin className="w-4 h-4 text-primary" />
                                        <span>Facility Hierarchy Rooms</span>
                                    </h3>
                                    <span className="text-[11px] font-bold text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                                        {locations.length} rooms
                                    </span>
                                </div>

                                {/* Search rooms filter */}
                                <div className="relative mb-3">
                                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground/60" />
                                    <input
                                        type="text"
                                        placeholder="Filter rooms & buildings..."
                                        value={locationSearch}
                                        onChange={e => setLocationSearch(e.target.value)}
                                        className="w-full h-8 pl-8 pr-2 bg-muted/30 border border-border rounded-lg text-[12px] font-medium focus:outline-none focus:ring-1 focus:ring-primary"
                                    />
                                </div>

                                <div className="flex-1 overflow-y-auto space-y-1 pr-1 min-h-0">
                                    {(() => {
                                        const rootLocs = (locationChildrenMap.get(null) || []).filter(l => matchesLocationSearch(l.id));
                                        
                                        if (rootLocs.length === 0) {
                                            return (
                                                <div className="text-center py-8 text-xs text-muted-foreground">
                                                    No locations matched "{locationSearch}"
                                                </div>
                                            );
                                        }

                                        const renderLocItem = (loc: Location, depth = 0): React.ReactNode => {
                                            const children = (locationChildrenMap.get(loc.id) || []).filter(c => matchesLocationSearch(c.id));
                                            const hasChildren = children.length > 0;
                                            const isExpanded = expandedLocIds.has(loc.id);
                                            const isSelected = selectedLocationId === loc.id;
                                            const assetCount = rawAssets.filter(a => a.locationId === loc.id).length;
                                            const level = depth + 1;

                                            return (
                                                <div key={loc.id} className="space-y-1">
                                                    <div
                                                        style={{ paddingLeft: `${Math.min(depth * 14 + 8, 48)}px` }}
                                                        onClick={() => setSelectedLocationId(loc.id)}
                                                        onDragOver={(e) => e.preventDefault()}
                                                        onDrop={(e) => {
                                                            e.preventDefault();
                                                            const droppedId = e.dataTransfer.getData('text/plain') || draggedAssetId;
                                                            if (droppedId) {
                                                                executeLocationChange(droppedId, loc.id);
                                                            }
                                                        }}
                                                        className={cn(
                                                            "w-full text-left py-2 pr-2.5 rounded-xl border text-[12px] transition-all flex items-center justify-between gap-1.5 cursor-pointer group",
                                                            isSelected 
                                                                ? "border-rose-500 bg-rose-50/80 text-rose-950 font-bold dark:bg-rose-950/40 dark:text-rose-100 shadow-xs ring-1 ring-rose-500/30" 
                                                                : "border-border/60 hover:bg-muted/50 text-foreground"
                                                        )}
                                                    >
                                                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                            {hasChildren ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        toggleLocExpanded(loc.id);
                                                                    }}
                                                                    className="w-4 h-4 flex items-center justify-center text-muted-foreground hover:text-foreground shrink-0 rounded transition-transform"
                                                                >
                                                                    {isExpanded ? (
                                                                        <ChevronDown className="w-3.5 h-3.5" />
                                                                    ) : (
                                                                        <ChevronRight className="w-3.5 h-3.5" />
                                                                    )}
                                                                </button>
                                                            ) : (
                                                                <span className="w-4 shrink-0 flex items-center justify-center">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/30" />
                                                                </span>
                                                            )}
                                                            <span className="truncate flex-1 font-medium">{loc.name}</span>
                                                        </div>

                                                        <div className="flex items-center gap-1 shrink-0">
                                                            <span className={cn(
                                                                "text-[9px] font-extrabold px-1.5 py-0.2 rounded border shrink-0",
                                                                level === 1 ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800" :
                                                                level === 2 ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800" :
                                                                level === 3 ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800" :
                                                                "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300"
                                                            )}>
                                                                L{level}
                                                            </span>
                                                            <span className={cn(
                                                                "text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0",
                                                                isSelected 
                                                                    ? "bg-rose-200 text-rose-900 dark:bg-rose-900 dark:text-rose-100" 
                                                                    : assetCount > 0 
                                                                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" 
                                                                        : "bg-muted text-muted-foreground"
                                                            )}>
                                                                {assetCount}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    {hasChildren && isExpanded && (
                                                        <div className="space-y-1">
                                                            {children.map(child => renderLocItem(child, depth + 1))}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        };

                                        return rootLocs.map(root => renderLocItem(root, 0));
                                    })()}
                                </div>
                            </div>

                            {/* Right Column: Assets Placement & Management */}
                            <div className="col-span-8 bg-card rounded-2xl border border-border p-5 flex flex-col h-full shadow-xs min-h-0">
                                {/* Selected Location Header */}
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-border">
                                    <div>
                                        {/* Breadcrumb Trail */}
                                        {selectedLocationId && (() => {
                                            const path = getLocationPath(selectedLocationId);
                                            return (
                                                <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-muted-foreground mb-1">
                                                    {path.map((item, idx) => {
                                                        const isLast = idx === path.length - 1;
                                                        return (
                                                            <React.Fragment key={item.id}>
                                                                {idx > 0 && <ChevronRight className="w-3 h-3 text-muted-foreground/40 shrink-0" />}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setSelectedLocationId(item.id)}
                                                                    className={cn(
                                                                        "transition-colors",
                                                                        isLast 
                                                                            ? "font-extrabold text-foreground" 
                                                                            : "hover:text-primary hover:underline underline-offset-2"
                                                                    )}
                                                                >
                                                                    {item.name}
                                                                </button>
                                                            </React.Fragment>
                                                        );
                                                    })}
                                                    <span className="text-[10px] font-extrabold px-1.5 py-0.2 rounded bg-primary/10 text-primary border border-primary/20 ml-1">
                                                        {getLocationLevelLabel(path.length)}
                                                    </span>
                                                </div>
                                            );
                                        })()}

                                        <div className="flex items-center gap-2">
                                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                                            <h3 className="font-extrabold text-[15px] text-foreground">
                                                {selectedLocationId 
                                                    ? `Assets in: ${locationMap.get(selectedLocationId)?.name || 'Selected Room'}`
                                                    : 'Facility Asset Placement'}
                                            </h3>
                                        </div>
                                        <p className="text-[11px] text-muted-foreground mt-0.5">
                                            {selectedLocationId ? (
                                                <>
                                                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                                        {stationedAssets.length} stationed in this room
                                                    </span>
                                                    {' • '}
                                                    <span className={cn(
                                                        "font-bold",
                                                        unassignedAssets.length > 0 
                                                            ? "text-amber-600 dark:text-amber-400" 
                                                            : "text-muted-foreground"
                                                    )}>
                                                        {unassignedAssets.length} unassigned
                                                    </span>
                                                    {' • '}
                                                    <span>{otherRoomAssets.length} in other rooms</span>
                                                </>
                                            ) : (
                                                'Select a location on the left to inspect, place, or reassign assets'
                                            )}
                                        </p>
                                    </div>

                                    {/* Segmented Filter Controls */}
                                    <div className="flex items-center bg-muted/60 p-1 rounded-xl border border-border self-start sm:self-center shrink-0 flex-wrap gap-1">
                                        <button
                                            type="button"
                                            onClick={() => setFacilityAssetFilter('all')}
                                            className={cn(
                                                "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer",
                                                facilityAssetFilter === 'all'
                                                    ? "bg-card text-foreground shadow-2xs border border-border"
                                                    : "text-muted-foreground hover:text-foreground"
                                            )}
                                        >
                                            All Equipment ({filteredFacilityAssets.length})
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setFacilityAssetFilter('stationed')}
                                            className={cn(
                                                "flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer",
                                                facilityAssetFilter === 'stationed'
                                                    ? "bg-emerald-600 text-white shadow-2xs"
                                                    : "text-muted-foreground hover:text-foreground"
                                            )}
                                        >
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                            Stationed Here ({stationedAssets.length})
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setFacilityAssetFilter('unassigned')}
                                            className={cn(
                                                "flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer",
                                                facilityAssetFilter === 'unassigned'
                                                    ? "bg-amber-600 text-white shadow-2xs"
                                                    : "text-muted-foreground hover:text-foreground"
                                            )}
                                        >
                                            <span className="w-1.5 h-1.5 rounded-full bg-amber-300" />
                                            Unassigned ({unassignedAssets.length})
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setFacilityAssetFilter('other')}
                                            className={cn(
                                                "flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer",
                                                facilityAssetFilter === 'other'
                                                    ? "bg-primary text-white shadow-2xs"
                                                    : "text-muted-foreground hover:text-foreground"
                                            )}
                                        >
                                            In Other Rooms ({otherRoomAssets.length})
                                        </button>
                                    </div>
                                </div>

                                {/* Equipment Search Filter Input */}
                                <div className="pt-3 pb-2">
                                    <div className="relative">
                                        <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-muted-foreground/60" />
                                        <input
                                            type="text"
                                            placeholder="Search equipment by name, category, brand, serial..."
                                            value={facilitySearch}
                                            onChange={e => setFacilitySearch(e.target.value)}
                                            className="w-full h-8 pl-8 pr-3 bg-muted/30 border border-border rounded-lg text-[12px] font-medium focus:outline-none focus:ring-1 focus:ring-primary"
                                        />
                                    </div>
                                </div>

                                {/* Main Scrollable Content Area */}
                                <div className="flex-1 overflow-y-auto space-y-5 pr-1 min-h-0 pt-2">
                                    {/* SECTION 1: STATIONED IN THIS ROOM */}
                                    {(facilityAssetFilter === 'all' || facilityAssetFilter === 'stationed') && (
                                        <div 
                                            onDragOver={(e) => {
                                                e.preventDefault();
                                                setIsDroppingInCurrentRoom(true);
                                            }}
                                            onDragLeave={() => setIsDroppingInCurrentRoom(false)}
                                            onDrop={(e) => {
                                                e.preventDefault();
                                                setIsDroppingInCurrentRoom(false);
                                                const droppedId = e.dataTransfer.getData('text/plain') || draggedAssetId;
                                                if (droppedId && selectedLocationId) {
                                                    executeLocationChange(droppedId, selectedLocationId);
                                                }
                                            }}
                                            className={cn(
                                                "p-4 rounded-2xl border transition-all space-y-3",
                                                isDroppingInCurrentRoom 
                                                    ? "border-2 border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/40 ring-4 ring-emerald-500/20" 
                                                    : "border-emerald-500/30 bg-emerald-50/20 dark:bg-emerald-950/10"
                                            )}
                                        >
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                                    </div>
                                                    <span className="text-[13px] font-extrabold text-foreground">
                                                        Stationed in this Location
                                                    </span>
                                                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200 border border-emerald-200">
                                                        {stationedAssets.length} {stationedAssets.length === 1 ? 'unit' : 'units'}
                                                    </span>
                                                </div>
                                                <span className="text-[11px] text-muted-foreground hidden sm:inline">
                                                    Drop equipment here to assign
                                                </span>
                                            </div>

                                            {stationedAssets.length === 0 ? (
                                                <div className="border border-dashed border-emerald-300 dark:border-emerald-800/60 rounded-xl p-6 text-center text-xs text-muted-foreground bg-card/60">
                                                    <p className="font-bold text-foreground">No equipment currently assigned to this room</p>
                                                    <p className="text-[11px] mt-0.5">Click <span className="font-bold text-primary">"Move Here"</span> on any equipment below, or drag & drop equipment directly into this box.</p>
                                                </div>
                                            ) : (
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                    {stationedAssets.map(asset => renderPlacementAssetCard(asset, 'stationed'))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* SECTION 2: UNASSIGNED EQUIPMENT (NOT IN ANY LOCATION) */}
                                    {(facilityAssetFilter === 'all' || facilityAssetFilter === 'unassigned') && (
                                        (facilityAssetFilter === 'unassigned' || unassignedAssets.length > 0) && (
                                            <div 
                                                onDragOver={(e) => {
                                                    e.preventDefault();
                                                    setIsDroppingInUnassigned(true);
                                                }}
                                                onDragLeave={() => setIsDroppingInUnassigned(false)}
                                                onDrop={(e) => {
                                                    e.preventDefault();
                                                    setIsDroppingInUnassigned(false);
                                                    const droppedId = e.dataTransfer.getData('text/plain') || draggedAssetId;
                                                    if (droppedId) {
                                                        executeLocationChange(droppedId, null);
                                                    }
                                                }}
                                                className={cn(
                                                    "space-y-3 p-4 rounded-2xl border transition-all",
                                                    isDroppingInUnassigned
                                                        ? "border-2 border-amber-500 bg-amber-50/70 dark:bg-amber-950/40 ring-4 ring-amber-500/20"
                                                        : "border-amber-300 dark:border-amber-800/60 bg-amber-50/25 dark:bg-amber-950/10"
                                                )}
                                            >
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                                                            <AlertCircle className="w-3.5 h-3.5" />
                                                        </div>
                                                        <span className="text-[13px] font-extrabold text-foreground">
                                                            Unassigned Equipment (No Location Assigned)
                                                        </span>
                                                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200 border border-amber-300">
                                                            {unassignedAssets.length} {unassignedAssets.length === 1 ? 'unit' : 'units'}
                                                        </span>
                                                    </div>
                                                    <span className="text-[11px] text-muted-foreground hidden sm:inline">
                                                        Drop equipment here or click "Unassign" on cards
                                                    </span>
                                                </div>

                                                {unassignedAssets.length === 0 ? (
                                                    <div className="p-6 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl bg-card/60">
                                                        <CheckCircle2 className="w-5 h-5 mx-auto mb-1.5 text-emerald-500" />
                                                        <p className="font-bold text-foreground">All equipment is assigned to a facility location</p>
                                                        <p className="text-[11px] text-muted-foreground mt-0.5">There are zero unassigned machines in your registry.</p>
                                                    </div>
                                                ) : (
                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                        {unassignedAssets.map(asset => renderPlacementAssetCard(asset, 'unassigned'))}
                                                    </div>
                                                )}
                                            </div>
                                        )
                                    )}

                                    {/* SECTION 3: OTHER ASSETS IN OTHER FACILITIES */}
                                    {(facilityAssetFilter === 'all' || facilityAssetFilter === 'other') && (
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <Layers className="w-4 h-4 text-primary shrink-0" />
                                                    <span className="text-[13px] font-extrabold text-foreground">
                                                        Equipment in Other Facilities
                                                    </span>
                                                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                                                        {otherRoomAssets.length} {otherRoomAssets.length === 1 ? 'unit' : 'units'}
                                                    </span>
                                                </div>
                                                <span className="text-[11px] text-muted-foreground hidden sm:inline">
                                                    Click "Move Here" to reassign instantly
                                                </span>
                                            </div>

                                            {otherRoomAssets.length === 0 ? (
                                                <div className="p-8 text-center text-xs text-muted-foreground border border-border rounded-xl bg-muted/10">
                                                    No equipment stationed in other facility rooms.
                                                </div>
                                            ) : (
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                    {otherRoomAssets.map(asset => renderPlacementAssetCard(asset, 'other'))}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Cascade Relocation / Unassign Modal (Contradiction-Free Moving) */}
                            {cascadeModalData && (() => {
                                const isUnassigning = !cascadeModalData.targetLocationId;
                                const targetLocName = cascadeModalData.targetLocationId
                                    ? (locationMap.get(cascadeModalData.targetLocationId)?.name || 'Target Room')
                                    : 'Unassigned Inventory (No Location)';

                                return (
                                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-200">
                                    <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-200">
                                        <div className="flex items-center gap-3">
                                            <div className={cn(
                                                "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                                                isUnassigning ? "bg-rose-500/10 text-rose-600" : "bg-primary/10 text-primary"
                                            )}>
                                                {isUnassigning ? <Unlink className="w-5 h-5" /> : <Layers className="w-5 h-5" />}
                                            </div>
                                            <div>
                                                <h3 className="font-extrabold text-[16px] text-foreground">
                                                    {isUnassigning ? 'Cascade Unassign' : 'Cascade Relocation'}
                                                </h3>
                                                <p className="text-xs text-muted-foreground">
                                                    {isUnassigning ? 'Remove parent and sub-assemblies from facility rooms' : 'Keep parent and sub-assemblies in the same room'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="bg-muted/40 p-3.5 rounded-xl border border-border text-xs space-y-1.5">
                                            <p className="text-foreground">
                                                <strong className="text-primary">{assetMap.get(cascadeModalData.assetId)?.name}</strong> has{' '}
                                                <strong className="font-bold">{cascadeModalData.childIds.length}</strong> child sub-assemblies & components.
                                            </p>
                                            <p className="text-muted-foreground">
                                                Target: <strong className="text-foreground">{targetLocName}</strong>
                                            </p>
                                        </div>

                                        <p className="text-xs text-muted-foreground">
                                            {isUnassigning
                                                ? 'Would you like to unassign all child sub-assemblies together into unassigned inventory?'
                                                : 'Would you like to move all child sub-assemblies together to prevent location contradictions?'}
                                        </p>

                                        <div className="flex flex-col gap-2 pt-2">
                                            <button
                                                type="button"
                                                disabled={isCascading}
                                                onClick={() => performMove(cascadeModalData.assetId, cascadeModalData.targetLocationId, true)}
                                                className={cn(
                                                    "w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs",
                                                    isUnassigning ? "bg-rose-600 hover:bg-rose-700 text-white" : "bg-primary hover:bg-primary/90 text-primary-foreground"
                                                )}
                                            >
                                                {isCascading ? <Loader2 className="w-4 h-4 animate-spin" /> : isUnassigning ? <Unlink className="w-4 h-4" /> : <Layers className="w-4 h-4" />}
                                                <span>{isUnassigning ? `Unassign All ${cascadeModalData.childIds.length + 1} Machines Together (Recommended)` : `Move All ${cascadeModalData.childIds.length + 1} Machines Together (Recommended)`}</span>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={isCascading}
                                                onClick={() => performMove(cascadeModalData.assetId, cascadeModalData.targetLocationId, false)}
                                                className="w-full py-2 px-4 rounded-xl border border-border bg-card hover:bg-muted font-bold text-xs text-foreground transition-all cursor-pointer"
                                            >
                                                {isUnassigning ? 'Unassign Only This Unit (Keep Children in Room)' : 'Move Only This Unit (Keep Children in Old Room)'}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={isCascading}
                                                onClick={() => setCascadeModalData(null)}
                                                className="w-full py-1.5 text-xs text-muted-foreground hover:text-foreground font-medium transition-colors cursor-pointer"
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                    </div>
                                </div>
                                );
                            })()}
                        </div>
                    );
                })()}

                {/* 4. CRITICALITY & PRIORITY MATRIX */}
                {studioMode === 'criticality' && (
                    <div className="grid grid-cols-3 gap-5 h-full">
                        {['HIGH', 'MEDIUM', 'LOW'].map(crit => {
                            const isHigh = crit === 'HIGH';
                            const isMed = crit === 'MEDIUM';
                            const critAssets = rawAssets.filter(a => (a.criticality || 'MEDIUM').toUpperCase() === crit);

                            return (
                                <div
                                    key={crit}
                                    onDragOver={(e) => e.preventDefault()}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        const droppedId = e.dataTransfer.getData('text/plain') || draggedAssetId;
                                        if (droppedId) {
                                            executeCriticalityChange(droppedId, crit);
                                        }
                                    }}
                                    className="bg-card rounded-2xl border border-border flex flex-col h-full shadow-xs overflow-hidden"
                                >
                                    <div className={cn(
                                        "h-1.5 w-full",
                                        isHigh ? "bg-red-600" : isMed ? "bg-amber-500" : "bg-emerald-600"
                                    )} />
                                    <div className="p-3.5 border-b border-border flex items-center justify-between">
                                        <h3 className="font-bold text-[13px] text-foreground flex items-center gap-2">
                                            <span className={cn(
                                                "w-2.5 h-2.5 rounded-full",
                                                isHigh ? "bg-red-600" : isMed ? "bg-amber-500" : "bg-emerald-600"
                                            )} />
                                            {isHigh ? 'High Criticality' : isMed ? 'Medium Criticality' : 'Low Criticality'}
                                        </h3>
                                        <span className="text-[11px] font-bold text-muted-foreground">
                                            {critAssets.length} machines
                                        </span>
                                    </div>

                                    <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                                        {critAssets.map(asset => (
                                            <div
                                                key={asset.id}
                                                draggable
                                                onDragStart={(e) => {
                                                    e.dataTransfer.setData('text/plain', asset.id);
                                                    setDraggedAssetId(asset.id);
                                                }}
                                                className="p-3 rounded-xl border border-border bg-card hover:border-primary/50 shadow-2xs transition-all flex items-center justify-between gap-2 cursor-grab"
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <p className="font-bold text-[13px] text-foreground truncate">{asset.name}</p>
                                                    <p className="text-[11px] text-muted-foreground truncate">{locationMap.get(asset.locationId)?.name || 'Unassigned'}</p>
                                                </div>
                                                {renderStatusBadge(asset)}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};
