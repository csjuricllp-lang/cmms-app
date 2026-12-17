import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    GitFork, Plus, Search, ZoomIn, ZoomOut, RotateCcw,
    Maximize2, Minimize2, Layers, Box, MapPin,
    CheckCircle2, Move, ArrowRight, ExternalLink,
    ChevronUp, Wrench, RefreshCw, X, HardDrive
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAssetTree, useAssetMutations } from '../hooks/useData';
import { CreateAssetModal } from './CreateAssetModal';
import { Badge, StatusBadge, DetailRow, NotSet } from './DetailPage';
import { humanize, outlineButton, primaryButton } from '../lib/detailPage';
import { getAssetImageUrl } from '../lib/media';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';

interface AssetHierarchyTreeProps {
    initialRootAssetId?: string;
    onSelectAsset?: (assetId: string) => void;
    compact?: boolean;
}

interface TreeNode {
    id: string;
    name: string;
    description?: string;
    status: string;
    criticality: string;
    brand?: string;
    model?: string;
    serialNumber?: string;
    category?: string;
    imageUrl?: string;
    parentAssetId?: string | null;
    location?: { id: string; name: string } | null;
    custodian?: { id: string; name: string; avatarUrl?: string } | null;
    openWorkOrdersCount: number;
    directChildrenCount: number;
    metersCount: number;
    attachmentsCount: number;
    children: TreeNode[];
    depth: number;
    levelName: string;
    totalDescendants: number;
    isDirectMatch?: boolean;
    hasMatchingDescendant?: boolean;
}

// One accent colour per tree level (root, sub-assembly, component, deeper),
// used for the thin top border of each card and the level icon.
const TIER_STYLES: Record<number, { border: string; icon: string; chip: string }> = {
    0: { border: 'border-t-rose-500', icon: 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300', chip: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800' },
    1: { border: 'border-t-indigo-500', icon: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300', chip: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800' },
    2: { border: 'border-t-emerald-500', icon: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800' },
    3: { border: 'border-t-amber-500', icon: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300', chip: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800' },
};

const getTierStyle = (depth: number) => TIER_STYLES[Math.min(depth, 3)];

const LevelIcon = ({ depth, className }: { depth: number; className?: string }) =>
    depth === 0 ? <Box className={className} /> : depth === 1 ? <Layers className={className} /> : <HardDrive className={className} />;

const iconButton = 'p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors';
const selectClass = 'h-8 px-2 text-[13px] bg-card border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-primary';

export const AssetHierarchyTree: React.FC<AssetHierarchyTreeProps> = ({
    initialRootAssetId,
    onSelectAsset,
}) => {
    const navigate = useNavigate();
    const containerRef = useRef<HTMLDivElement>(null);

    // Filter & canvas state
    const [selectedRootId, setSelectedRootId] = useState<string>(initialRootAssetId || 'ALL');
    const [searchTerm, setSearchTerm] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [zoom, setZoom] = useState<number>(1);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [collapsedNodeIds, setCollapsedNodeIds] = useState<Set<string>>(new Set());

    // Debounce search input to prevent rapid server calls
    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(searchTerm), 250);
        return () => clearTimeout(timer);
    }, [searchTerm]);

    // Modals & drawer state
    const [inspectAsset, setInspectAsset] = useState<TreeNode | null>(null);
    const [reparentAsset, setReparentAsset] = useState<TreeNode | null>(null);
    const [createChildForParent, setCreateChildForParent] = useState<{ id: string; name: string } | null>(null);
    const [isCreateRootModalOpen, setIsCreateRootModalOpen] = useState(false);

    // Data hooks with server-side filtering
    const { data: treeData, isLoading, refetch, isFetching } = useAssetTree({
        rootAssetId: selectedRootId === 'ALL' ? undefined : selectedRootId,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        search: debouncedSearch.trim() || undefined,
    });
    const { updateAssetParent } = useAssetMutations();

    const trees: TreeNode[] = useMemo(() => treeData?.trees || [], [treeData]);
    const allRoots = useMemo(() => treeData?.allRoots || [], [treeData?.allRoots]);
    const stats = treeData?.stats;
    const isFilterActive = statusFilter !== 'ALL' || Boolean(searchTerm.trim()) || selectedRootId !== 'ALL';

    // Flatten all nodes for quick lookup
    const allNodesMap = useMemo(() => {
        const map = new Map<string, TreeNode>();
        function traverse(node: TreeNode) {
            map.set(node.id, node);
            node.children?.forEach(traverse);
        }
        trees.forEach(traverse);
        return map;
    }, [trees]);

    // Search matches and their ancestors
    const highlightedNodeIds = useMemo(() => {
        if (!searchTerm.trim()) return new Set<string>();
        const term = searchTerm.toLowerCase();
        const matchingIds = new Set<string>();

        function searchNode(node: TreeNode, ancestors: string[]): boolean {
            const matches =
                node.name.toLowerCase().includes(term) ||
                node.model?.toLowerCase().includes(term) ||
                node.serialNumber?.toLowerCase().includes(term) ||
                node.location?.name?.toLowerCase().includes(term);

            let anyChildMatches = false;
            for (const child of node.children || []) {
                if (searchNode(child, [...ancestors, node.id])) anyChildMatches = true;
            }

            if (matches || anyChildMatches) {
                matchingIds.add(node.id);
                ancestors.forEach((aId) => matchingIds.add(aId));
                return true;
            }
            return false;
        }

        trees.forEach((root) => searchNode(root, []));
        return matchingIds;
    }, [trees, searchTerm]);

    const toggleCollapse = (nodeId: string, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        setCollapsedNodeIds((prev) => {
            const next = new Set(prev);
            if (next.has(nodeId)) next.delete(nodeId);
            else next.add(nodeId);
            return next;
        });
    };

    const expandAll = () => setCollapsedNodeIds(new Set());
    const collapseAll = () => {
        const allIdsWithChildren = new Set<string>();
        function collect(node: TreeNode) {
            if (node.children && node.children.length > 0) {
                allIdsWithChildren.add(node.id);
                node.children.forEach(collect);
            }
        }
        trees.forEach(collect);
        setCollapsedNodeIds(allIdsWithChildren);
    };

    // Zoom
    const handleZoomIn = () => setZoom((prev) => Math.min(prev + 0.15, 2.0));
    const handleZoomOut = () => setZoom((prev) => Math.max(prev - 0.15, 0.4));
    const handleResetZoom = () => setZoom(1);

    const handleFitToScreen = () => {
        if (!canvasRef.current || !contentRef.current) return;
        const canvasWidth = canvasRef.current.clientWidth - 80;
        const contentWidth = contentRef.current.scrollWidth;
        if (contentWidth > 0 && canvasWidth > 0) {
            const optimalZoom = Math.min(Math.max(canvasWidth / contentWidth, 0.35), 1.05);
            setZoom(Number(optimalZoom.toFixed(2)));
        }
    };

    // Click-and-drag panning for large trees
    const canvasRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const [isDragging, setIsDragging] = useState(false);
    const dragStart = useRef({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });

    const handleMouseDown = (e: React.MouseEvent) => {
        if ((e.target as HTMLElement).closest('button, select, input, a, .group\\/node')) return;
        setIsDragging(true);
        dragStart.current = {
            x: e.clientX,
            y: e.clientY,
            scrollLeft: canvasRef.current?.scrollLeft || 0,
            scrollTop: canvasRef.current?.scrollTop || 0,
        };
    };

    const handleMouseMove = (e: React.MouseEvent) => {
        if (!isDragging || !canvasRef.current) return;
        const dx = e.clientX - dragStart.current.x;
        const dy = e.clientY - dragStart.current.y;
        canvasRef.current.scrollLeft = dragStart.current.scrollLeft - dx;
        canvasRef.current.scrollTop = dragStart.current.scrollTop - dy;
    };

    const handleMouseUp = () => setIsDragging(false);

    // On first load of a large tree (> 25 assets), collapse level 2+ so it stays readable
    const hasAutoCollapsedRef = useRef(false);
    useEffect(() => {
        if (trees.length > 0 && !hasAutoCollapsedRef.current) {
            if (allNodesMap.size > 25) {
                const deepIds = new Set<string>();
                allNodesMap.forEach((node) => {
                    if (node.depth >= 1 && node.children && node.children.length > 0) deepIds.add(node.id);
                });
                setCollapsedNodeIds(deepIds);
            }
            hasAutoCollapsedRef.current = true;
        }
    }, [trees, allNodesMap]);

    const toggleFullscreen = () => {
        if (!containerRef.current) return;
        if (!document.fullscreenElement) {
            containerRef.current.requestFullscreen?.().catch(() => {});
            setIsFullscreen(true);
        } else {
            document.exitFullscreen?.().catch(() => {});
            setIsFullscreen(false);
        }
    };

    const handleSaveReparent = async (targetParentId: string | null) => {
        if (!reparentAsset) return;
        const toastId = toast.loading(`Moving ${reparentAsset.name}...`);
        try {
            await updateAssetParent.mutateAsync({
                id: reparentAsset.id,
                parentAssetId: targetParentId,
            });
            toast.success('Asset moved', { id: toastId });
            setReparentAsset(null);
            refetch();
        } catch (err) {
            console.error('Failed to update parent:', err);
            const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
            toast.error(message || 'Failed to move asset', { id: toastId });
        }
    };

    const operationalPct = useMemo(() => {
        if (!stats?.totalAssets) return null;
        const operational = stats.statusBreakdown?.OPERATIONAL || 0;
        return Math.round((operational / stats.totalAssets) * 100);
    }, [stats]);

    const openAsset = (id: string) => {
        if (onSelectAsset) onSelectAsset(id);
        else navigate(`/assets/${id}`);
    };

    const resetFilters = () => {
        setStatusFilter('ALL');
        setSearchTerm('');
        setSelectedRootId('ALL');
    };

    return (
        <div
            ref={containerRef}
            className={cn(
                'flex flex-col bg-muted/20 rounded-xl border border-border overflow-hidden select-none relative',
                isFullscreen ? 'fixed inset-0 z-50 rounded-none w-screen h-screen bg-background' : 'w-full h-full min-h-0'
            )}
        >
            {/* Toolbar */}
            <div className="bg-card border-b border-border px-4 py-3 flex flex-col gap-3 shrink-0 z-20">
                <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-baseline gap-3 flex-wrap min-w-0">
                        <h2 className="text-[14px] font-semibold text-foreground">Asset hierarchy</h2>
                        {stats && (
                            <p className="text-[12px] text-muted-foreground">
                                {stats.rootCount} top-level · {stats.subAssembliesCount} sub-assemblies · {stats.componentsCount} components
                                {operationalPct !== null && <> · {operationalPct}% operational</>}
                            </p>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => refetch()}
                            disabled={isFetching}
                            className={cn(iconButton, 'border border-border bg-card')}
                            title="Refresh"
                        >
                            <RefreshCw className={cn('w-3.5 h-3.5', isFetching && 'animate-spin text-primary')} />
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsCreateRootModalOpen(true)}
                            className={cn(primaryButton, 'flex items-center gap-1.5')}
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Add top-level asset
                        </button>
                    </div>
                </div>

                <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
                        <div className="relative w-[200px] shrink-0">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <input
                                type="text"
                                placeholder="Search name, model, serial..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full h-8 pl-8 pr-7 text-[13px] bg-card border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-primary text-foreground"
                            />
                            {searchTerm && (
                                <button
                                    onClick={() => setSearchTerm('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                    title="Clear search"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        <select
                            value={selectedRootId}
                            onChange={(e) => setSelectedRootId(e.target.value)}
                            className={cn(selectClass, 'max-w-[220px] truncate')}
                            title="Show one top-level asset"
                        >
                            <option value="ALL">All top-level assets ({allRoots.length || stats?.rootCount || trees.length})</option>
                            {(allRoots.length > 0 ? allRoots : trees).map((r) => (
                                <option key={r.id} value={r.id}>
                                    {r.name} ({r.totalDescendants} sub-assets)
                                </option>
                            ))}
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className={selectClass}
                            title="Filter by status"
                        >
                            <option value="ALL">All statuses</option>
                            <option value="OPERATIONAL">Operational</option>
                            <option value="DOWN">Down</option>
                            <option value="MAINTENANCE">Maintenance</option>
                            <option value="STANDBY">Standby</option>
                        </select>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center rounded-md border border-border bg-card">
                            <button type="button" onClick={expandAll} className="px-2.5 h-8 text-[12px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-l-md">
                                Expand all
                            </button>
                            <span className="w-px h-4 bg-border" />
                            <button type="button" onClick={collapseAll} className="px-2.5 h-8 text-[12px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-r-md">
                                Collapse all
                            </button>
                        </div>

                        <div className="flex items-center h-8 rounded-md border border-border bg-card px-0.5">
                            <button type="button" onClick={handleZoomOut} className={iconButton} title="Zoom out">
                                <ZoomOut className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-[12px] text-muted-foreground w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
                            <button type="button" onClick={handleZoomIn} className={iconButton} title="Zoom in">
                                <ZoomIn className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={handleResetZoom} className={iconButton} title="Reset zoom to 100%">
                                <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={handleFitToScreen} className="px-2 py-1 text-[12px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-md" title="Fit the tree to the width">
                                Fit
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={toggleFullscreen}
                            className={cn(iconButton, 'h-8 w-8 flex items-center justify-center border border-border bg-card')}
                            title={isFullscreen ? 'Exit full screen' : 'Full screen'}
                        >
                            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                        </button>
                    </div>
                </div>
            </div>

            {/* Canvas */}
            <div
                ref={canvasRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                className={cn(
                    'flex-1 overflow-auto p-5 relative flex justify-center items-start custom-scrollbar',
                    isDragging ? 'cursor-grabbing select-none' : 'cursor-grab'
                )}
            >
                {isLoading ? (
                    <div className="flex flex-col items-center justify-center h-full min-h-[400px] gap-2 text-muted-foreground">
                        <RefreshCw className="w-5 h-5 animate-spin text-primary" />
                        <span className="text-[13px]">Loading hierarchy...</span>
                    </div>
                ) : trees.length === 0 ? (
                    <div className="mt-16 max-w-sm mx-auto text-center px-6 py-8 bg-card border border-border rounded-xl cursor-default">
                        <GitFork className="w-6 h-6 rotate-180 text-muted-foreground mx-auto mb-3" />
                        {isFilterActive ? (
                            <>
                                <h3 className="text-[14px] font-semibold text-foreground">No assets match these filters</h3>
                                <p className="text-[13px] text-muted-foreground mt-1 mb-4">
                                    {searchTerm.trim()
                                        ? `Nothing matches "${searchTerm}".`
                                        : statusFilter !== 'ALL'
                                            ? `No assets have the status ${humanize(statusFilter)}.`
                                            : 'No assets found under the selected top-level asset.'}
                                </p>
                                <button type="button" onClick={resetFilters} className={outlineButton}>
                                    Clear filters
                                </button>
                            </>
                        ) : (
                            <>
                                <h3 className="text-[14px] font-semibold text-foreground">No assets yet</h3>
                                <p className="text-[13px] text-muted-foreground mt-1 mb-4">
                                    Add a top-level asset, then add its sub-assets and components under it.
                                </p>
                                <button type="button" onClick={() => setIsCreateRootModalOpen(true)} className={cn(primaryButton, 'inline-flex items-center gap-1.5')}>
                                    <Plus className="w-3.5 h-3.5" />
                                    Add top-level asset
                                </button>
                            </>
                        )}
                    </div>
                ) : (
                    <div
                        ref={contentRef}
                        style={{
                            transform: `scale(${zoom})`,
                            transformOrigin: 'top center',
                            transition: isDragging ? 'none' : 'transform 0.15s ease-out',
                        }}
                        className="flex flex-col items-center gap-6 pb-8 w-full"
                    >
                        <div className="flex flex-wrap gap-6 justify-center items-start w-full">
                            {trees.map((rootNode) => (
                                <TreeBranch
                                    key={rootNode.id}
                                    node={rootNode}
                                    collapsedNodeIds={collapsedNodeIds}
                                    toggleCollapse={toggleCollapse}
                                    highlightedNodeIds={highlightedNodeIds}
                                    statusFilter={statusFilter}
                                    onInspect={(node) => setInspectAsset(node)}
                                    onReparent={(node) => setReparentAsset(node)}
                                    onCreateChild={(node) => setCreateChildForParent({ id: node.id, name: node.name })}
                                    onNavigate={openAsset}
                                />
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Quick view drawer */}
            <AnimatePresence>
                {inspectAsset && (
                    <AssetInspectorDrawer
                        asset={inspectAsset}
                        onClose={() => setInspectAsset(null)}
                        onNavigate={(id) => {
                            setInspectAsset(null);
                            openAsset(id);
                        }}
                        onReparent={(node) => {
                            setInspectAsset(null);
                            setReparentAsset(node);
                        }}
                        onCreateChild={(node) => {
                            setInspectAsset(null);
                            setCreateChildForParent({ id: node.id, name: node.name });
                        }}
                    />
                )}
            </AnimatePresence>

            {reparentAsset && (
                <ChangeParentModal
                    asset={reparentAsset}
                    allNodesMap={allNodesMap}
                    onClose={() => setReparentAsset(null)}
                    onSave={handleSaveReparent}
                    isSaving={updateAssetParent.isPending}
                />
            )}

            {createChildForParent && (
                <CreateAssetModal
                    isOpen={Boolean(createChildForParent)}
                    onClose={() => setCreateChildForParent(null)}
                    initialParentAssetId={createChildForParent.id}
                    initialParentAssetName={createChildForParent.name}
                />
            )}

            {isCreateRootModalOpen && (
                <CreateAssetModal
                    isOpen={isCreateRootModalOpen}
                    onClose={() => setIsCreateRootModalOpen(false)}
                    initialParentAssetId={null}
                />
            )}
        </div>
    );
};

// ==========================================
// RECURSIVE TREE BRANCH WITH CONNECTORS
// ==========================================
interface TreeBranchProps {
    node: TreeNode;
    collapsedNodeIds: Set<string>;
    toggleCollapse: (id: string, e?: React.MouseEvent) => void;
    highlightedNodeIds: Set<string>;
    statusFilter: string;
    onInspect: (node: TreeNode) => void;
    onReparent: (node: TreeNode) => void;
    onCreateChild: (node: TreeNode) => void;
    onNavigate: (id: string) => void;
}

const LINE = 'bg-border';

const TreeBranch: React.FC<TreeBranchProps> = (props) => {
    const { node, collapsedNodeIds, toggleCollapse, highlightedNodeIds, statusFilter, onInspect, onReparent, onCreateChild, onNavigate } = props;
    const isCollapsed = collapsedNodeIds.has(node.id);
    const children = node.children || [];
    const hasChildren = children.length > 0;
    const isMatch = highlightedNodeIds.size > 0 && highlightedNodeIds.has(node.id);

    return (
        <div className="flex flex-col items-center">
            <AssetNodeCard
                node={node}
                isCollapsed={isCollapsed}
                hasChildren={hasChildren}
                onToggleCollapse={(e) => toggleCollapse(node.id, e)}
                isHighlighted={isMatch}
                currentFilterStatus={statusFilter}
                onInspect={() => onInspect(node)}
                onReparent={() => onReparent(node)}
                onCreateChild={() => onCreateChild(node)}
                onNavigate={() => onNavigate(node.id)}
            />

            {hasChildren && !isCollapsed && (
                <div className="flex flex-col items-center w-full">
                    <div className={cn('w-px h-5', LINE)} />
                    {children.length === 1 ? (
                        <div className="flex flex-col items-center">
                            <div className={cn('w-px h-5', LINE)} />
                            <TreeBranch {...props} node={children[0]} />
                        </div>
                    ) : (
                        <div className="flex flex-row justify-center items-start">
                            {children.map((child, index) => {
                                const isFirst = index === 0;
                                const isLast = index === children.length - 1;
                                return (
                                    <div key={child.id} className="flex flex-col items-center px-3 relative">
                                        <div className="w-full flex h-5 relative">
                                            <div className={cn('w-1/2 h-px', isFirst ? 'bg-transparent' : LINE)} />
                                            <div className={cn('absolute left-1/2 -translate-x-1/2 top-0 w-px h-5', LINE)} />
                                            <div className={cn('w-1/2 h-px', isLast ? 'bg-transparent' : LINE)} />
                                        </div>
                                        <TreeBranch {...props} node={child} />
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

// ==========================================
// ASSET CARD
// ==========================================
interface AssetNodeCardProps {
    node: TreeNode;
    isCollapsed: boolean;
    hasChildren: boolean;
    onToggleCollapse: (e: React.MouseEvent) => void;
    isHighlighted?: boolean;
    currentFilterStatus?: string;
    onInspect: () => void;
    onReparent: () => void;
    onCreateChild: () => void;
    onNavigate: () => void;
}

const AssetNodeCard: React.FC<AssetNodeCardProps> = ({
    node,
    isCollapsed,
    hasChildren,
    onToggleCollapse,
    isHighlighted,
    currentFilterStatus,
    onInspect,
    onReparent,
    onCreateChild,
    onNavigate,
}) => {
    const tier = getTierStyle(node.depth);
    const filtering = Boolean(currentFilterStatus && currentFilterStatus !== 'ALL');
    const subtitle = [node.model, node.serialNumber && `SN ${node.serialNumber}`].filter(Boolean).join(' · ') || node.category;

    return (
        <div className="relative group/node flex flex-col items-center">
            <motion.div
                layout="position"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.15 }}
                className={cn(
                    'w-[240px] bg-card rounded-lg border border-border border-t-2 hover:border-primary/40 hover:shadow-sm transition-all relative overflow-hidden flex flex-col text-left cursor-pointer',
                    tier.border,
                    isHighlighted && 'ring-2 ring-primary',
                    filtering && node.isDirectMatch && 'ring-2 ring-primary/60'
                )}
                onClick={onInspect}
            >
                <div className="px-3 pt-3 pb-2.5 flex flex-col gap-2">
                    <div className="flex items-start gap-2.5">
                        <div className={cn('w-9 h-9 rounded-md flex items-center justify-center shrink-0 overflow-hidden', node.imageUrl ? 'border border-border' : tier.icon)}>
                            {node.imageUrl ? (
                                <img
                                    src={getAssetImageUrl(node.imageUrl) || undefined}
                                    alt={node.name}
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                        (e.target as HTMLElement).style.display = 'none';
                                    }}
                                />
                            ) : (
                                <LevelIcon depth={node.depth} className="w-4 h-4" />
                            )}
                        </div>
                        <div className="flex-1 min-w-0">
                            <h4 className="text-[13px] font-semibold text-foreground leading-snug line-clamp-2 group-hover/node:text-primary transition-colors" title={node.name}>
                                {node.name}
                            </h4>
                            {subtitle && <p className="text-[12px] text-muted-foreground truncate" title={subtitle}>{subtitle}</p>}
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                        <StatusBadge status={node.status} />
                        <Badge className={tier.chip}>{node.levelName}</Badge>
                        {filtering && !node.isDirectMatch && node.hasMatchingDescendant && (
                            <span className="text-[11px] text-muted-foreground">(parent of a match)</span>
                        )}
                    </div>

                    {node.location && (
                        <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground min-w-0">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span className="truncate">{node.location.name}</span>
                        </div>
                    )}
                </div>

                <div className="flex items-center justify-between px-3 py-2 border-t border-border text-[12px] text-muted-foreground" onClick={(e) => e.stopPropagation()}>
                    <span className={cn('flex items-center gap-1', node.openWorkOrdersCount > 0 && 'text-amber-700 dark:text-amber-400 font-medium')}>
                        <Wrench className="w-3 h-3" />
                        {node.openWorkOrdersCount} open job card{node.openWorkOrdersCount !== 1 ? 's' : ''}
                    </span>
                    <div className="flex items-center gap-0.5 opacity-60 group-hover/node:opacity-100 transition-opacity">
                        <button type="button" onClick={onNavigate} className="p-1 rounded hover:bg-muted hover:text-primary" title="Open asset">
                            <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={onReparent} className="p-1 rounded hover:bg-muted hover:text-foreground" title="Move under another asset">
                            <Move className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={onCreateChild} className="p-1 rounded hover:bg-muted hover:text-primary" title="Add sub-asset">
                            <Plus className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>
            </motion.div>

            {hasChildren && (
                <button
                    type="button"
                    onClick={onToggleCollapse}
                    className={cn(
                        'z-10 mt-1.5 -mb-1 h-5 px-2 rounded-full text-[11px] font-medium border flex items-center gap-1 transition-colors',
                        isCollapsed
                            ? 'bg-primary text-white border-primary hover:bg-primary/95'
                            : 'bg-card text-muted-foreground border-border hover:bg-muted hover:text-foreground'
                    )}
                    title={isCollapsed ? `Show ${node.directChildrenCount} sub-assets` : 'Hide sub-assets'}
                >
                    {isCollapsed ? (
                        <>
                            <Plus className="w-3 h-3" />
                            {node.directChildrenCount}
                        </>
                    ) : (
                        <ChevronUp className="w-3 h-3" />
                    )}
                </button>
            )}
        </div>
    );
};

// ==========================================
// QUICK VIEW DRAWER
// ==========================================
interface AssetInspectorDrawerProps {
    asset: TreeNode;
    onClose: () => void;
    onNavigate: (id: string) => void;
    onReparent: (node: TreeNode) => void;
    onCreateChild: (node: TreeNode) => void;
}

const AssetInspectorDrawer: React.FC<AssetInspectorDrawerProps> = ({
    asset,
    onClose,
    onNavigate,
    onReparent,
    onCreateChild,
}) => {
    const tier = getTierStyle(asset.depth);

    return (
        <>
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.4 }}
                exit={{ opacity: 0 }}
                onClick={onClose}
                className="fixed inset-0 bg-black z-[140]"
            />
            <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 240 }}
                className="fixed top-0 right-0 h-full w-full max-w-md bg-card border-l border-border shadow-xl z-[150] flex flex-col overflow-hidden cursor-default select-text"
            >
                <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h3 className="text-[16px] font-semibold text-foreground break-words">{asset.name}</h3>
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                            <StatusBadge status={asset.status} />
                            <Badge className={tier.chip}>{asset.levelName}</Badge>
                        </div>
                    </div>
                    <button onClick={onClose} className={iconButton} title="Close">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 custom-scrollbar">
                    {asset.imageUrl && (
                        <div className="w-full h-40 rounded-lg overflow-hidden border border-border bg-muted/40">
                            <img src={getAssetImageUrl(asset.imageUrl) || undefined} alt={asset.name} className="w-full h-full object-cover" />
                        </div>
                    )}

                    {asset.openWorkOrdersCount > 0 && (
                        <div className="px-3 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[13px] text-amber-800 dark:text-amber-200 flex items-center gap-2">
                            <Wrench className="w-4 h-4 shrink-0" />
                            {asset.openWorkOrdersCount} open job card{asset.openWorkOrdersCount !== 1 ? 's' : ''} on this asset
                        </div>
                    )}

                    <section>
                        <h4 className="text-[12px] font-semibold text-muted-foreground mb-1">Details</h4>
                        <dl className="divide-y divide-border">
                            <DetailRow label="Criticality">{asset.criticality ? humanize(asset.criticality) : <NotSet />}</DetailRow>
                            <DetailRow label="Make">{asset.brand || <NotSet />}</DetailRow>
                            <DetailRow label="Model">{asset.model || <NotSet />}</DetailRow>
                            <DetailRow label="Serial number">{asset.serialNumber || <NotSet />}</DetailRow>
                            <DetailRow label="Location">{asset.location?.name || <NotSet />}</DetailRow>
                            <DetailRow label="Custodian">{asset.custodian?.name || <NotSet />}</DetailRow>
                        </dl>
                    </section>

                    <section>
                        <h4 className="text-[12px] font-semibold text-muted-foreground mb-1">Hierarchy</h4>
                        <dl className="divide-y divide-border">
                            <DetailRow label="Level">{asset.levelName}</DetailRow>
                            <DetailRow label="Direct sub-assets">{asset.directChildrenCount}</DetailRow>
                            <DetailRow label="All assets below">{asset.totalDescendants}</DetailRow>
                        </dl>
                    </section>
                </div>

                <div className="px-5 py-3 border-t border-border flex items-center gap-2">
                    <button type="button" onClick={() => onNavigate(asset.id)} className={cn(primaryButton, 'flex-1 flex items-center justify-center gap-1.5')}>
                        Open asset
                        <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => onReparent(asset)} className={cn(outlineButton, 'flex items-center gap-1.5')} title="Move under another asset">
                        <Move className="w-3.5 h-3.5" />
                        Move
                    </button>
                    <button type="button" onClick={() => onCreateChild(asset)} className={cn(outlineButton, 'flex items-center gap-1.5')}>
                        <Plus className="w-3.5 h-3.5" />
                        Sub-asset
                    </button>
                </div>
            </motion.div>
        </>
    );
};

// ==========================================
// MOVE (CHANGE PARENT) MODAL
// ==========================================
interface ChangeParentModalProps {
    asset: TreeNode;
    allNodesMap: Map<string, TreeNode>;
    onClose: () => void;
    onSave: (targetParentId: string | null) => Promise<void>;
    isSaving: boolean;
}

const ChangeParentModal: React.FC<ChangeParentModalProps> = ({
    asset,
    allNodesMap,
    onClose,
    onSave,
    isSaving,
}) => {
    const [selectedParentId, setSelectedParentId] = useState<string | null>(asset.parentAssetId || null);
    const [filterSearch, setFilterSearch] = useState('');

    // An asset can't be moved under itself or any of its own descendants (that would create a loop)
    const invalidParentIds = useMemo(() => {
        const set = new Set<string>([asset.id]);
        function collectDescendants(id: string) {
            const node = allNodesMap.get(id);
            if (!node?.children) return;
            for (const child of node.children) {
                set.add(child.id);
                collectDescendants(child.id);
            }
        }
        collectDescendants(asset.id);
        return set;
    }, [asset.id, allNodesMap]);

    const candidateNodes = useMemo(() => {
        const list: TreeNode[] = [];
        allNodesMap.forEach((node) => {
            if (!invalidParentIds.has(node.id)) {
                if (!filterSearch.trim() || node.name.toLowerCase().includes(filterSearch.toLowerCase())) {
                    list.push(node);
                }
            }
        });
        return list;
    }, [allNodesMap, invalidParentIds, filterSearch]);

    const optionClass = (selected: boolean) => cn(
        'w-full px-3 py-2.5 rounded-lg border transition-colors flex items-center justify-between gap-2 text-left',
        selected ? 'bg-primary/5 border-primary' : 'bg-card border-border hover:bg-muted/50'
    );

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-[150] cursor-default select-text">
            <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-card border border-border rounded-xl max-w-lg w-full shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
            >
                <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h3 className="text-[16px] font-semibold text-foreground">Move asset</h3>
                        <p className="text-[13px] text-muted-foreground mt-0.5 truncate">
                            Choose where <span className="font-medium text-foreground">{asset.name}</span> sits in the hierarchy
                        </p>
                    </div>
                    <button onClick={onClose} className={iconButton} title="Close">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="px-5 py-4 space-y-4 flex-1 overflow-y-auto custom-scrollbar">
                    <button type="button" onClick={() => setSelectedParentId(null)} className={optionClass(selectedParentId === null)}>
                        <div className="min-w-0">
                            <span className="text-[13px] font-medium text-foreground block">Make it a top-level asset</span>
                            <span className="text-[12px] text-muted-foreground">It will have no parent asset</span>
                        </div>
                        {selectedParentId === null && <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
                    </button>

                    <div className="space-y-2">
                        <label className="text-[12px] font-semibold text-muted-foreground block">Or put it under</label>
                        <div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <input
                                type="text"
                                placeholder="Search assets..."
                                value={filterSearch}
                                onChange={(e) => setFilterSearch(e.target.value)}
                                className="w-full h-8 pl-8 pr-3 text-[13px] bg-card border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-primary text-foreground"
                            />
                        </div>

                        <div className="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                            {candidateNodes.length === 0 ? (
                                <p className="text-[13px] text-muted-foreground text-center py-4">No assets found.</p>
                            ) : (
                                candidateNodes.map((candidate) => {
                                    const isSelected = selectedParentId === candidate.id;
                                    const tier = getTierStyle(candidate.depth);
                                    return (
                                        <button key={candidate.id} type="button" onClick={() => setSelectedParentId(candidate.id)} className={optionClass(isSelected)}>
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className={cn('w-7 h-7 rounded-md flex items-center justify-center shrink-0', tier.icon)}>
                                                    <LevelIcon depth={candidate.depth} className="w-3.5 h-3.5" />
                                                </div>
                                                <div className="min-w-0">
                                                    <span className="text-[13px] font-medium text-foreground truncate block">{candidate.name}</span>
                                                    <span className="text-[12px] text-muted-foreground truncate block">
                                                        {candidate.levelName}{candidate.location?.name ? ` · ${candidate.location.name}` : ''}
                                                    </span>
                                                </div>
                                            </div>
                                            {isSelected && <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>

                <div className="px-5 py-3 border-t border-border flex items-center justify-end gap-2">
                    <button type="button" onClick={onClose} disabled={isSaving} className={outlineButton}>
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={() => onSave(selectedParentId)}
                        disabled={isSaving || selectedParentId === (asset.parentAssetId || null)}
                        className={cn(primaryButton, 'disabled:opacity-50')}
                    >
                        {isSaving ? 'Moving...' : 'Move asset'}
                    </button>
                </div>
            </motion.div>
        </div>
    );
};
