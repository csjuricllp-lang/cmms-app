import { useState, useMemo, useEffect } from 'react';
import { isModuleEnabled } from '../lib/modules';
import { useSearchParams } from 'react-router-dom';
import {
    X, ChevronDown, Search, Plus, Filter,
    Columns, MoreHorizontal, Table as TableIcon,
    ArrowUpDown, Image as ImageIcon, Check, GripVertical,
    Scan, AlertTriangle, Upload, Download, LayoutGrid, Sparkles, Box, Layers, Tag,
    Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useParts, useLocations, useCategories, useSavedViews, useBulkDeletePart } from '../hooks/useData';
import { cn } from '../lib/utils';
import { PartInspector } from '../components/PartInspector';
import { CreatePurchaseOrderModal } from '../components/CreatePurchaseOrderModal';
import { InventoryPlanningHub } from '../components/InventoryPlanningHub';
import { CreatePartModal } from '../components/CreatePartModal';
import { InventoryFiltersModal } from '../components/InventoryFiltersModal';
import { ImportDataModal } from '../components/ImportDataModal';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { TableEmptyState } from '../components/EmptyState';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { QRScannerModal } from '../components/QRScannerModal';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { MobileInventory } from './MobileInventory';
import { useUserRole } from '../hooks/useUserRole';

const getPartStockStatus = (p: any): string => {
    if (p.isNonStock || p.nonStock) return 'Non-stock';
    const sLower = String(p.status || '').toLowerCase();
    if (sLower === 'in stock' || sLower === 'in_stock') return 'In stock';
    if (sLower === 'low stock' || sLower === 'low_stock') return 'Low stock';
    if (sLower === 'out of stock' || sLower === 'out_of_stock') return 'Out of stock';
    if (sLower === 'non-stock' || sLower === 'non_stock') return 'Non-stock';

    const qty = Number(p.quantity ?? p.onHandQty ?? 0);
    const min = Number(p.minQuantity ?? 5);
    if (qty <= 0) return 'Out of stock';
    if (qty <= min) return 'Low stock';
    return 'In stock';
};

export const InventoryPage = () => {
    const { canManageData } = useUserRole();
    const [searchQuery, setSearchQuery] = useState('');
    // ?id=<part id> opens that part (used by links from provider pages)
    const [searchParams] = useSearchParams();
    const [selectedPartId, setSelectedPartId] = useState<string | null>(() => searchParams.get('id'));
    const [isCreatePOModalOpen, setIsCreatePOModalOpen] = useState(false);
    const [isPlanningHubOpen, setIsPlanningHubOpen] = useState(false);
    const [isCreatePartModalOpen, setIsCreatePartModalOpen] = useState(false);
    const [isFiltersModalOpen, setIsFiltersModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isStatusPopoverOpen, setIsStatusPopoverOpen] = useState(false);
    const [isIncomingQtyPopoverOpen, setIsIncomingQtyPopoverOpen] = useState(false);
    const [isLocationPopoverOpen, setIsLocationPopoverOpen] = useState(false);
    const [isTagsPopoverOpen, setIsTagsPopoverOpen] = useState(false);
    const [isCategoryPopoverOpen, setIsCategoryPopoverOpen] = useState(false);
    const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
    const [categorySearchQuery, setCategorySearchQuery] = useState('');
    const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
    const [isColumnsMenuOpen, setIsColumnsMenuOpen] = useState(false);
    const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
    const [isSaveViewPopoverOpen, setIsSaveViewPopoverOpen] = useState(false);
    const [newViewName, setNewViewName] = useState('');
    const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
    const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
    const [selectedTags, setSelectedTags] = useState<string[]>([]);
    const [visibleColumns, setVisibleColumns] = useState<string[]>([
        'Name', 'Image', 'Status', 'Available Qty', 'Allocated Qty',
        'On Hand Qty', 'Incoming Qty', 'Location', 'Barcode', 'Tags'
    ]);
    const [sortBy, setSortBy] = useState('Date Created');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [locationSearchQuery, setLocationSearchQuery] = useState('');
    const [tagsSearchQuery, setTagsSearchQuery] = useState('');
    const [includeSubLocations, setIncludeSubLocations] = useState(true);
    const [excludeIncoming, setExcludeIncoming] = useState(false);
    const [initialPartForPO, setInitialPartForPO] = useState<any>(null);
    const [activeTab, setActiveTab] = useState<'Inventory' | 'Parts' | 'Sets' | 'Cycle Counts'>('Inventory');
    const [viewMode, setViewMode] = useState<'Table' | 'Gallery'>('Table');
    const [isViewDropdownOpen, setIsViewDropdownOpen] = useState(false);
    const [selectedRows, setSelectedRows] = useState<string[]>([]);
    const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
    const [isScannerOpen, setIsScannerOpen] = useState(false);

    const bulkDeleteMutation = useBulkDeletePart();

    const { data: locations } = useLocations();
    const { data: dbCategories = [] } = useCategories('PART');
    const { data: savedViews = [], views = [], createView } = useSavedViews('INVENTORY');
    const savedViewsList = views?.length > 0 ? views : (Array.isArray(savedViews) ? savedViews : []);

    const closeAllPopovers = () => {
        setIsStatusPopoverOpen(false);
        setIsIncomingQtyPopoverOpen(false);
        setIsLocationPopoverOpen(false);
        setIsTagsPopoverOpen(false);
        setIsCategoryPopoverOpen(false);
        setIsSaveViewPopoverOpen(false);
        setIsSortMenuOpen(false);
        setIsColumnsMenuOpen(false);
        setIsViewDropdownOpen(false);
        setIsMoreMenuOpen(false);
    };

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                closeAllPopovers();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    const handleScan = (scannedText: string) => {
        const code = scannedText.trim();
        if (!code) return;

        // Try to match in current parts
        const matchedPart = parts.find((p: any) =>
            p.barcode?.toLowerCase() === code.toLowerCase() ||
            p.partNumber?.toLowerCase() === code.toLowerCase() ||
            p.id === code
        );

        if (matchedPart) {
            setSelectedPartId(matchedPart.id);
            toast.success(`Found part: ${matchedPart.name}`);
        } else {
            setSearchQuery(code);
            toast.error(`Part with code "${code}" not found. Filtered search.`);
        }
    };

    const { data: partsData, isLoading } = useParts({
        search: searchQuery,
        status: selectedStatuses.length > 0 ? selectedStatuses.join(',') : undefined,
        locationId: selectedLocations.length > 0 ? selectedLocations.join(',') : undefined,
        categoryId: selectedCategories.length > 0 ? selectedCategories.join(',') : undefined,
        tags: selectedTags.length > 0 ? selectedTags.join(',') : undefined,
        excludeIncoming: excludeIncoming ? 'true' : undefined,
        sortBy: sortBy.toLowerCase().replace(' ', '_'),
        sortOrder: sortOrder,
        limit: 100
    });
    const parts = Array.isArray(partsData) ? partsData : (partsData as any)?.items || [];
    const selectedPart = parts?.find((p: any) => p.id === selectedPartId);

    const availableCategories = useMemo(() => {
        const catMap = new Map<string, { id?: string; name: string }>();
        (dbCategories || []).forEach((c: any) => {
            if (c.name) catMap.set(c.name.toLowerCase(), { id: c.id, name: c.name });
        });
        (parts || []).forEach((p: any) => {
            const name = p.categoryRef?.name || p.category;
            if (name && !catMap.has(name.toLowerCase())) {
                catMap.set(name.toLowerCase(), { id: p.categoryId, name });
            }
        });
        return Array.from(catMap.values()).sort((a, b) => a.name.localeCompare(b.name));
    }, [dbCategories, parts]);

    const filteredParts = useMemo(() => {
        return (parts || []).filter((p: any) => {
            const matchesSearch = !searchQuery ||
                p.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                p.partNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                p.barcode?.toLowerCase().includes(searchQuery.toLowerCase());

            const derivedStatus = getPartStockStatus(p);
            const matchesStatus = selectedStatuses.length === 0 ||
                selectedStatuses.includes(derivedStatus) ||
                (p.status && selectedStatuses.includes(p.status));

            const partLocationId = p.locationId || p.location?.id;
            const matchesLocation = selectedLocations.length === 0 ||
                (partLocationId && selectedLocations.includes(partLocationId)) ||
                (p.inventoryLines && p.inventoryLines.some((l: any) => selectedLocations.includes(l.locationId)));

            const catName = (p.categoryRef?.name || p.category || '').toLowerCase();
            const matchesCategory = selectedCategories.length === 0 ||
                selectedCategories.some((c: string) =>
                    (p.categoryId && p.categoryId === c) ||
                    (catName && catName === c.toLowerCase())
                );

            const partTags: string[] = Array.isArray(p.tags)
                ? p.tags
                : (typeof p.tags === 'string' && p.tags ? p.tags.split(',').map((t: string) => t.trim()) : []);
            const matchesTags = selectedTags.length === 0 ||
                selectedTags.some((t: string) => partTags.includes(t));

            const matchesIncoming = !excludeIncoming || Number(p.incomingQty || 0) === 0;

            // Tab specific filter
            if (activeTab === 'Sets') {
                if (!p.isSet && p.type !== 'SET') return false;
            }

            return matchesSearch && matchesStatus && matchesLocation && matchesCategory && matchesTags && matchesIncoming;
        });
    }, [parts, searchQuery, selectedStatuses, selectedLocations, selectedCategories, selectedTags, excludeIncoming, activeTab]);

    const handleTabChange = (tab: 'Inventory' | 'Parts' | 'Sets' | 'Cycle Counts') => {
        setActiveTab(tab);
        setSelectedRows([]);
        if (tab === 'Parts') {
            setVisibleColumns([
                'Name', 'Image', 'Status', 'Category', 'Part Number',
                'Cost', 'Location', 'Minimum Qty', 'Date Created'
            ]);
        } else if (tab === 'Inventory') {
            setVisibleColumns([
                'Name', 'Image', 'Status', 'Available Qty', 'Allocated Qty',
                'On Hand Qty', 'Incoming Qty', 'Location', 'Barcode', 'Tags'
            ]);
        } else if (tab === 'Sets') {
            setVisibleColumns([
                'Name', 'Category', 'Part Number', 'On Hand Qty', 'Cost', 'Location'
            ]);
        }
    };

    const toggleRow = (id: string) => {
        setSelectedRows((prev: string[]) => prev.includes(id) ? prev.filter((r: string) => r !== id) : [...prev, id]);
    };

    const toggleAllRows = () => {
        if (selectedRows.length === (filteredParts?.length || 0) && filteredParts?.length > 0) {
            setSelectedRows([]);
        } else {
            setSelectedRows(filteredParts?.map((p: any) => p.id) || []);
        }
    };

    const handleBulkDelete = async () => {
        if (selectedRows.length === 0) return;
        try {
            await bulkDeleteMutation.mutateAsync(selectedRows);
            setSelectedRows([]);
            setIsBulkDeleteModalOpen(false);
        } catch (error) {
            console.error('Failed to bulk delete parts:', error);
        }
    };

    const resetFilters = () => {
        setSearchQuery('');
        setSelectedStatuses([]);
        setSelectedLocations([]);
        setSelectedTags([]);
        setSelectedCategories([]);
        setExcludeIncoming(false);
        setSelectedRows([]);
    };

    const handleSaveView = () => {
        if (!newViewName.trim()) return;
        createView.mutate({
            name: newViewName.trim(),
            entityType: 'INVENTORY',
            config: {
                visibleColumns,
                sortBy,
                sortOrder,
                selectedStatuses,
                selectedLocations,
                selectedCategories,
                selectedTags
            }
        });
        toast.success(`Saved view "${newViewName}"`);
        setNewViewName('');
        setIsSaveViewPopoverOpen(false);
    };

    const handleApplySavedView = (view: any) => {
        try {
            const config = typeof view.config === 'string' ? JSON.parse(view.config) : view.config;
            if (config.visibleColumns) setVisibleColumns(config.visibleColumns);
            if (config.sortBy) setSortBy(config.sortBy);
            if (config.sortOrder) setSortOrder(config.sortOrder);
            if (config.selectedStatuses) setSelectedStatuses(config.selectedStatuses);
            if (config.selectedLocations) setSelectedLocations(config.selectedLocations);
            if (config.selectedCategories) setSelectedCategories(config.selectedCategories);
            if (config.selectedTags) setSelectedTags(config.selectedTags);
            toast.success(`Applied view "${view.name}"`);
        } catch (_) { }
        setIsSaveViewPopoverOpen(false);
    };

    const exportToExcel = () => {
        if (!filteredParts || filteredParts.length === 0) {
            toast.error('No parts to export');
            return;
        }

        const data = filteredParts.map((part: any) => ({
            ID: part.id,
            Name: part.name,
            Description: part.description,
            Category: part.category,
            Status: getPartStockStatus(part),
            AvailableQty: part.availableQty || part.quantity,
            AllocatedQty: part.allocatedQty || 0,
            OnHandQty: part.onHandQty || part.quantity,
            IncomingQty: part.incomingQty || 0,
            MinimumQty: part.minQuantity,
            MaximumQty: part.maxQuantity,
            UnitCost: part.cost || part.unitCost,
            Location: part.location?.name || part.locationName || part.area,
            Area: part.area,
            Barcode: part.barcode,
            PartNumber: part.partNumber,
            DateCreated: new Date(part.createdAt).toLocaleDateString()
        }));

        const worksheet = XLSX.utils.json_to_sheet(data);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Inventory');
        XLSX.writeFile(workbook, `CMMS_Inventory_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
        toast.success('Inventory exported successfully');
    };

    const COLUMN_CONFIG: Record<string, {
        header: string;
        align?: 'left' | 'center' | 'right';
        render: (part: any) => React.ReactNode;
    }> = {
        'Name': {
            header: 'Name',
            render: (part) => (
                <span
                    data-hover-tooltip={`Part: ${part.name}${part.partNumber ? ` • PN: ${part.partNumber}` : ''}${part.description ? ` • ${part.description}` : ''}${part.categoryRef?.name || part.category ? ` • Category: ${part.categoryRef?.name || part.category}` : ''}`}
                    className="text-[13px] font-semibold text-primary hover:underline cursor-pointer truncate max-w-[190px] inline-block align-middle"
                >
                    {part.name}
                </span>
            )
        },
        'Image': {
            header: 'Image',
            align: 'center',
            render: (part) => (
                <div
                    data-hover-tooltip={part.imageUrl ? `Part Image: ${part.name}` : "No part photo uploaded"}
                    className="w-8 h-8 bg-muted/40 rounded-lg border border-border flex items-center justify-center mx-auto cursor-pointer"
                >
                    {part.imageUrl ? (
                        <img src={part.imageUrl} className="w-full h-full object-cover rounded-lg" alt={part.name} />
                    ) : (
                        <ImageIcon className="w-4 h-4 text-slate-300" />
                    )}
                </div>
            )
        },
        'Status': {
            header: 'Status',
            render: (part) => {
                const st = getPartStockStatus(part);
                const qty = Number(part.quantity ?? part.onHandQty ?? 0);
                const min = Number(part.minQuantity ?? 5);
                return (
                    <div
                        data-hover-tooltip={`Stock Status: ${st} • ${st === 'In stock' ? `Healthy inventory level (${qty.toFixed(2)} units available)` :
                            st === 'Low stock' ? `Low stock alert! At or below threshold (${qty.toFixed(2)} / min ${min.toFixed(2)})` :
                                st === 'Out of stock' ? 'Completely out of stock (0 units on hand)' :
                                    'Non-stock consumable / ordered on demand'
                            }`}
                        className={cn(
                            "inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold cursor-pointer whitespace-nowrap",
                            st === 'In stock' ? "bg-emerald-50 text-emerald-700 border border-emerald-200" :
                                st === 'Low stock' ? "bg-amber-50 text-amber-700 border border-amber-200" :
                                    st === 'Out of stock' ? "bg-rose-50 text-rose-700 border border-rose-200" :
                                        "bg-muted text-slate-600"
                        )}
                    >
                        {st}
                    </div>
                );
            }
        },
        'Available Qty': {
            header: 'Available Qty',
            render: (part) => {
                const qty = Number(part.availableQty ?? part.quantity ?? 0);
                const isLow = qty <= Number(part.minQuantity ?? 5);
                const allocated = Number(part.allocatedQty ?? 0);
                return (
                    <div
                        data-hover-tooltip={`Available Quantity: ${qty.toFixed(2)} units ready for work orders${allocated > 0 ? ` (${allocated.toFixed(2)} allocated)` : ''}`}
                        className="flex items-center gap-2 cursor-pointer"
                    >
                        <span className={cn("text-[13px] font-semibold", isLow ? "text-red-600" : "text-foreground")}>
                            {qty.toFixed(2)}
                        </span>
                        {isLow && (
                            <div className="flex items-center gap-1 bg-red-50 text-red-600 px-1.5 py-0.5 rounded border border-red-100">
                                <AlertTriangle className="w-3 h-3" />
                                <span className="text-[11px] font-semibold tracking-tight">Low</span>
                            </div>
                        )}
                    </div>
                );
            }
        },
        'Allocated Qty': {
            header: 'Allocated Qty',
            render: (part) => {
                const alloc = Number(part.allocatedQty ?? 0);
                return (
                    <span
                        data-hover-tooltip={`Allocated Quantity: ${alloc.toFixed(2)} units reserved for scheduled work orders`}
                        className="text-[13px] font-medium text-slate-400 cursor-pointer"
                    >
                        {alloc.toFixed(2)}
                    </span>
                );
            }
        },
        'On Hand Qty': {
            header: 'On Hand Qty',
            render: (part) => {
                const qty = Number(part.onHandQty ?? part.quantity ?? 0);
                const min = Number(part.minQuantity ?? 5);
                const isLow = qty <= min;
                return (
                    <div
                        data-hover-tooltip={`On Hand Physical Stock: ${qty.toFixed(2)} units currently in storeroom (Min threshold: ${min.toFixed(2)})`}
                        className="flex items-center gap-2 cursor-pointer"
                    >
                        <span className={cn("text-[13px] font-semibold", isLow ? "text-red-600" : "text-foreground")}>
                            {qty.toFixed(2)}
                        </span>
                        {isLow && (
                            <div className="flex items-center gap-1 bg-red-50 text-red-600 px-1.5 py-0.5 rounded border border-red-100">
                                <AlertTriangle className="w-3 h-3" />
                                <span className="text-[11px] font-semibold tracking-tight">Low</span>
                            </div>
                        )}
                    </div>
                );
            }
        },
        'Incoming Qty': {
            header: 'Incoming Qty',
            render: (part) => {
                const incoming = Number(part.incomingQty ?? part.onOrderQuantity ?? 0);
                return (
                    <span
                        data-hover-tooltip={`Incoming Quantity: ${incoming.toFixed(2)} units ordered across open purchase orders`}
                        className="text-[13px] font-medium text-slate-400 cursor-pointer"
                    >
                        {incoming.toFixed(2)}
                    </span>
                );
            }
        },
        'Location': {
            header: 'Location',
            render: (part) => {
                const locName = part.location?.name || part.locationName || part.area;
                const subInfo = part.location?.hierarchyPath ? ` • Path: ${part.location.hierarchyPath}` : '';
                const linesInfo = part.inventoryLines?.length > 1 ? ` • Stored across ${part.inventoryLines.length} storeroom lines` : '';
                return (
                    <span
                        data-hover-tooltip={locName ? `Storage Location: ${locName}${subInfo}${linesInfo}` : "No specific storage location assigned"}
                        className="text-[13px] font-bold text-foreground/90 cursor-pointer"
                    >
                        {locName || '—'}
                    </span>
                );
            }
        },
        'Barcode': {
            header: 'Barcode',
            render: (part) => (
                <span
                    data-hover-tooltip={part.barcode ? `Barcode: ${part.barcode}` : "No barcode assigned"}
                    className="text-[13px] font-medium text-slate-400 tabular-nums cursor-pointer"
                >
                    {part.barcode ? (part.barcode.length > 14 ? `${part.barcode.substring(0, 10)}...` : part.barcode) : '—'}
                </span>
            )
        },
        'Tags': {
            header: 'Tags',
            render: (part) => {
                const tags: string[] = Array.isArray(part.tags)
                    ? part.tags
                    : (typeof part.tags === 'string' && part.tags ? part.tags.split(',').map((t: string) => t.trim()) : []);
                if (tags.length === 0) return (
                    <span
                        data-hover-tooltip="No tags attached to this inventory part"
                        className="text-[13px] font-medium text-slate-300 italic cursor-default"
                    >
                        —
                    </span>
                );
                return (
                    <div
                        data-hover-tooltip={`Tags: ${tags.join(', ')}`}
                        className="flex flex-wrap gap-1 cursor-pointer"
                    >
                        {tags.map((t, i) => (
                            <span key={i} className="px-2 py-0.5 rounded text-[11px] font-bold bg-primary/10 text-primary">
                                {t}
                            </span>
                        ))}
                    </div>
                );
            }
        },
        'Cost': {
            header: 'Cost',
            render: (part) => {
                const costVal = part.cost ?? part.unitCost;
                return (
                    <span
                        data-hover-tooltip={costVal !== undefined && costVal !== null ? `Unit Cost: $${Number(costVal).toFixed(2)}` : "No unit cost specified"}
                        className="text-[13px] font-bold text-primary cursor-pointer"
                    >
                        {costVal !== undefined && costVal !== null ? `$${Number(costVal).toFixed(2)}` : '—'}
                    </span>
                );
            }
        },
        'Category': {
            header: 'Category',
            render: (part) => {
                const cat = part.categoryRef?.name || part.category;
                return (
                    <span
                        data-hover-tooltip={cat ? `Inventory Category: ${cat}` : "No category classified"}
                        className="text-[13px] font-bold text-foreground/90 cursor-pointer"
                    >
                        {cat || '—'}
                    </span>
                );
            }
        },
        'Description': {
            header: 'Description',
            render: (part) => (
                <span
                    data-hover-tooltip={part.description ? `Description: ${part.description}` : "No description provided"}
                    className="text-[13px] font-medium text-muted-foreground truncate max-w-[200px] block cursor-pointer"
                >
                    {part.description || '—'}
                </span>
            )
        },
        'Part Number': {
            header: 'Part Number',
            render: (part) => (
                <span
                    data-hover-tooltip={part.partNumber ? `Part Number (SKU): ${part.partNumber}` : "No part number assigned"}
                    className="text-[13px] font-mono font-bold text-foreground cursor-pointer"
                >
                    {part.partNumber || '—'}
                </span>
            )
        },
        'Area': {
            header: 'Area',
            render: (part) => (
                <span
                    data-hover-tooltip={part.area ? `Facility Storage Area: ${part.area}` : "No specific area assigned"}
                    className="text-[13px] font-medium text-foreground/90 cursor-pointer"
                >
                    {part.area || '—'}
                </span>
            )
        },
        'Critical': {
            header: 'Critical',
            render: (part) => {
                const isCrit = Boolean(part.critical || part.criticality);
                return (
                    <span
                        data-hover-tooltip={isCrit ? "Critical Spare: High priority part vital for facility uptime" : "Standard Spare: Non-critical inventory part"}
                        className={cn(
                            "px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer",
                            isCrit ? "bg-red-50 text-red-700 border border-red-200" : "text-muted-foreground"
                        )}
                    >
                        {isCrit ? 'Yes' : 'No'}
                    </span>
                );
            }
        },
        'Minimum Qty': {
            header: 'Minimum Qty',
            render: (part) => (
                <span
                    data-hover-tooltip={`Minimum Stock Threshold: ${Number(part.minQuantity ?? 0).toFixed(2)} units (triggers Low Stock alert)`}
                    className="text-[13px] font-medium text-foreground cursor-pointer"
                >
                    {Number(part.minQuantity ?? 0).toFixed(2)}
                </span>
            )
        },
        'Maximum Qty': {
            header: 'Maximum Qty',
            render: (part) => (
                <span
                    data-hover-tooltip={part.maxQuantity !== undefined ? `Maximum Capacity: ${Number(part.maxQuantity).toFixed(2)} units` : "No maximum capacity defined"}
                    className="text-[13px] font-medium text-foreground cursor-pointer"
                >
                    {part.maxQuantity !== undefined ? Number(part.maxQuantity).toFixed(2) : '—'}
                </span>
            )
        },
        'Date Created': {
            header: 'Date Created',
            render: (part) => (
                <span
                    data-hover-tooltip={part.createdAt ? `Created On: ${new Date(part.createdAt).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })}` : "Creation date unavailable"}
                    className="text-[13px] font-medium text-muted-foreground cursor-pointer"
                >
                    {part.createdAt ? new Date(part.createdAt).toLocaleDateString() : '—'}
                </span>
            )
        },
        'ID': {
            header: 'ID',
            render: (part) => (
                <span
                    data-hover-tooltip={`Unique Part ID: ${part.id}`}
                    className="text-[12px] font-mono text-muted-foreground cursor-pointer"
                >
                    {part.id?.substring(0, 8)}...
                </span>
            )
        }
    };

    const isMobile = useMediaQuery('(max-width: 768px)');

    if (isMobile) {
        return (
            <>
                <MobileInventory
                    parts={parts}
                    isLoading={isLoading}
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    activeTab={activeTab}
                    setActiveTab={setActiveTab}
                    selectedStatuses={selectedStatuses}
                    setSelectedStatuses={setSelectedStatuses}
                    selectedLocations={selectedLocations}
                    setSelectedLocations={setSelectedLocations}
                    selectedTags={selectedTags}
                    setSelectedTags={setSelectedTags}
                    visibleColumns={visibleColumns}
                    setVisibleColumns={setVisibleColumns}
                    sortBy={sortBy}
                    setSortBy={setSortBy}
                    sortOrder={sortOrder}
                    setSortOrder={setSortOrder}
                    excludeIncoming={excludeIncoming}
                    setExcludeIncoming={setExcludeIncoming}
                    onSelectPart={setSelectedPartId}
                    onOpenCreateModal={() => setIsCreatePartModalOpen(true)}
                    onOpenScanner={() => setIsScannerOpen(true)}
                    onExportExcel={exportToExcel}
                    onResetFilters={resetFilters}
                    onOpenFiltersModal={() => setIsFiltersModalOpen(true)}
                />

                {selectedPart && (
                    <PartInspector
                        part={selectedPart}
                        onClose={() => setSelectedPartId(null)}
                        onIssuePO={!isModuleEnabled('procurement') ? undefined : (part) => {
                            setInitialPartForPO(part);
                            setIsCreatePOModalOpen(true);
                        }}
                    />
                )}

                <CreatePurchaseOrderModal
                    isOpen={isCreatePOModalOpen}
                    onClose={() => {
                        setIsCreatePOModalOpen(false);
                        setInitialPartForPO(null);
                    }}
                    initialPartId={initialPartForPO?.id}
                />

                <CreatePartModal
                    isOpen={isCreatePartModalOpen}
                    onClose={() => setIsCreatePartModalOpen(false)}
                />

                <QRScannerModal
                    isOpen={isScannerOpen}
                    onClose={() => setIsScannerOpen(false)}
                    onScan={handleScan}
                />
            </>
        );
    }

    return (
        <div className="h-full flex flex-col bg-card overflow-hidden">
            {/* Top Command Bar */}
            <header className="h-12 flex items-center justify-between px-4 md:px-6 border-b border-border/60 shrink-0 relative z-40 bg-card gap-3">
                <div className="flex items-center gap-4 h-full min-w-0">
                    <h1 className="text-[18px] font-semibold text-primary tracking-tight whitespace-nowrap shrink-0">Inventory</h1>

                    <nav className="flex items-center gap-4 h-full ml-1 shrink-0">
                        {['Inventory', 'Parts', 'Sets', 'Cycle Counts'].map((tab) => (
                            <button
                                key={tab}
                                onClick={() => handleTabChange(tab as any)}
                                className={cn(
                                    "px-1 h-full flex items-center text-[13px] font-bold transition-all relative border-b-2 whitespace-nowrap",
                                    activeTab === tab ? "border-primary text-primary" : "border-transparent text-slate-400 hover:text-slate-600"
                                )}
                            >
                                {tab}
                            </button>
                        ))}
                    </nav>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <div className="relative">
                        <div
                            data-testid="view-mode-trigger"
                            onClick={() => {
                                const willOpen = !isViewDropdownOpen;
                                closeAllPopovers();
                                setIsViewDropdownOpen(willOpen);
                            }}
                            className="flex items-center gap-1.5 h-8 px-2.5 bg-transparent border border-border rounded-lg cursor-pointer hover:bg-muted transition-all whitespace-nowrap"
                        >
                            <TableIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                            <span className="text-xs font-bold text-slate-600">{viewMode}</span>
                            <ChevronDown className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                        </div>

                        <AnimatePresence>
                            {isViewDropdownOpen && (
                                <>
                                    <div className="fixed inset-0 z-[45]" onClick={() => setIsViewDropdownOpen(false)} />
                                    <motion.div
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 5 }}
                                        exit={{ opacity: 0, y: 10 }}
                                        className="absolute top-full right-0 w-32 bg-card rounded-xl shadow-xl border border-border z-50 py-2"
                                    >
                                        {[
                                            { id: 'Table', icon: TableIcon },
                                            { id: 'Gallery', icon: LayoutGrid }
                                        ].map(mode => (
                                            <button
                                                key={mode.id}
                                                onClick={() => { setViewMode(mode.id as any); setIsViewDropdownOpen(false); }}
                                                className="w-full px-4 py-2 flex items-center gap-2 hover:bg-muted cursor-pointer text-[13px] font-medium text-slate-600 text-left"
                                            >
                                                <mode.icon className="w-4 h-4" />
                                                {mode.id}
                                            </button>
                                        ))}
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>

                    <button
                        onClick={() => setIsImportModalOpen(true)}
                        className="bg-card border border-border text-foreground/90 h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-bold hover:bg-muted active:scale-95 transition-all shadow-2xs whitespace-nowrap"
                    >
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span>Import</span>
                    </button>

                    <button
                        onClick={exportToExcel}
                        className="bg-card border border-border text-foreground/90 h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-bold hover:bg-muted active:scale-95 transition-all shadow-2xs whitespace-nowrap"
                    >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span>Export</span>
                    </button>

                    <button
                        onClick={() => setIsScannerOpen(true)}
                        className="bg-slate-900 text-white h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-bold hover:bg-black active:scale-95 transition-all shadow-2xs whitespace-nowrap"
                    >
                        <Scan className="w-3.5 h-3.5 shrink-0" />
                        <span>Scan Part</span>
                    </button>

                    {canManageData && (
                        <>
                            <button
                                onClick={() => setIsCreatePartModalOpen(true)}
                                className="bg-primary text-white h-8 px-3 rounded-lg flex items-center gap-1.5 text-xs font-bold hover:bg-primary/90 active:scale-95 transition-all shadow-2xs whitespace-nowrap"
                            >
                                <Plus className="w-3.5 h-3.5 shrink-0" />
                                <span>Create Part</span>
                            </button>

                            <div className="relative">
                                <button
                                    data-testid="inventory-more-menu-trigger"
                                    onClick={() => {
                                        const willOpen = !isMoreMenuOpen;
                                        closeAllPopovers();
                                        setIsMoreMenuOpen(willOpen);
                                    }}
                                    className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-muted rounded-lg transition-all"
                                >
                                    <MoreHorizontal className="w-4 h-4" />
                                </button>
                                <AnimatePresence>
                                    {isMoreMenuOpen && (
                                        <>
                                            <div className="fixed inset-0 z-[45]" onClick={() => setIsMoreMenuOpen(false)} />
                                            <motion.div
                                                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                                animate={{ opacity: 1, y: 5, scale: 1 }}
                                                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                                className="absolute top-full right-0 w-[240px] bg-card rounded-xl shadow-2xl border border-border z-50 py-2 mt-1"
                                            >
                                                {isModuleEnabled('procurement') && (
                                                <button
                                                    onClick={() => { setIsPlanningHubOpen(true); setIsMoreMenuOpen(false); }}
                                                    className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-foreground hover:bg-muted transition-colors flex items-center gap-2"
                                                >
                                                    <Sparkles className="w-4 h-4 text-amber-500" />
                                                    Inventory Planning Hub
                                                </button>
                                                )}
                                                <button
                                                    onClick={() => { setIsImportModalOpen(true); setIsMoreMenuOpen(false); }}
                                                    className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-foreground hover:bg-muted transition-colors flex items-center gap-2"
                                                >
                                                    <Upload className="w-4 h-4 text-primary" />
                                                    Import Inventory (CSV/Excel)
                                                </button>
                                                <button
                                                    onClick={() => { setIsScannerOpen(true); setIsMoreMenuOpen(false); }}
                                                    className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-foreground hover:bg-muted transition-colors flex items-center gap-2"
                                                >
                                                    <Scan className="w-4 h-4 text-slate-500" />
                                                    Quick Scan Part
                                                </button>
                                                <button
                                                    onClick={() => { exportToExcel(); setIsMoreMenuOpen(false); }}
                                                    className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-foreground hover:bg-muted transition-colors flex items-center gap-2 border-t border-border/50"
                                                >
                                                    <Download className="w-4 h-4 text-slate-500" />
                                                    Export
                                                </button>
                                            </motion.div>
                                        </>
                                    )}
                                </AnimatePresence>
                            </div>
                        </>
                    )}
                </div>
            </header>

            {/* Sub-Header: Controls & Metrics */}
            <div className="px-4 md:px-6 py-2 flex items-center justify-between shrink-0 bg-card relative z-30 border-b border-border/40">
                <div className="flex items-center gap-3">
                    <div className="text-[13px] font-bold text-foreground">{filteredParts.length} Results Returned</div>

                    {filteredParts.length > 0 && (
                        <button
                            type="button"
                            data-testid="toggle-all-button"
                            onClick={toggleAllRows}
                            className="text-[12px] font-bold text-primary hover:underline cursor-pointer"
                        >
                            {selectedRows.length === filteredParts.length ? "Deselect All" : "Select All"}
                        </button>
                    )}

                    {selectedRows.length > 0 && (
                        <div className="flex items-center gap-2 pl-3 border-l border-border">
                            <span className="text-[13px] font-bold text-primary">
                                {selectedRows.length} selected
                            </span>
                            <button
                                type="button"
                                onClick={() => setSelectedRows([])}
                                className="text-[12px] text-muted-foreground hover:text-foreground underline cursor-pointer"
                            >
                                Clear
                            </button>
                            <button
                                type="button"
                                data-testid="bulk-delete-btn"
                                onClick={() => setIsBulkDeleteModalOpen(true)}
                                className="flex items-center gap-1.5 px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[12px] font-bold transition-all shadow-xs cursor-pointer ml-1 active:scale-95"
                                title="Delete selected parts"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete Selected ({selectedRows.length})
                            </button>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-6">
                    {/* Sort Menu Hub */}
                    <div className="relative">
                        <button
                            onClick={() => {
                                const willOpen = !isSortMenuOpen;
                                closeAllPopovers();
                                setIsSortMenuOpen(willOpen);
                            }}
                            className="flex items-center gap-2 text-[13px] font-bold text-slate-600 hover:text-foreground transition-colors group"
                        >
                            <ArrowUpDown className="w-4 h-4 text-slate-400 group-hover:text-slate-600" />
                            Sort: <span className="text-foreground">{sortBy}</span>
                        </button>

                        <AnimatePresence>
                            {isSortMenuOpen && (
                                <>
                                    <div className="fixed inset-0 z-[35]" onClick={() => setIsSortMenuOpen(false)} />
                                    <motion.div
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 5, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute top-full left-0 w-[240px] bg-card rounded-xl shadow-2xl border border-border z-[1001] py-2 overflow-hidden mt-1"
                                    >
                                        <div className="px-4 py-2 text-[11px] font-semibold text-muted-foreground">Sort By</div>
                                        <div className="max-h-[240px] overflow-y-auto custom-scrollbar">
                                            {['Name', 'Allocated Qty', 'Incoming Qty', 'Barcode', 'Area', 'Category', 'Date Created', 'Critical'].map(field => (
                                                <button
                                                    key={field}
                                                    onClick={() => { setSortBy(field); setIsSortMenuOpen(false); }}
                                                    className="w-full text-left px-4 py-2.5 text-[14px] font-medium text-foreground hover:bg-muted transition-colors flex items-center justify-between"
                                                >
                                                    {field}
                                                    {sortBy === field && <Check className="w-4 h-4 text-primary" />}
                                                </button>
                                            ))}
                                        </div>
                                        <div className="mt-2 pt-2 border-t border-border/50">
                                            <div className="px-4 py-2 text-[11px] font-semibold text-muted-foreground">Order</div>
                                            {[
                                                { label: 'Descending', value: 'desc' },
                                                { label: 'Ascending', value: 'asc' }
                                            ].map(order => (
                                                <button
                                                    key={order.value}
                                                    onClick={() => { setSortOrder(order.value as 'asc' | 'desc'); setIsSortMenuOpen(false); }}
                                                    className="w-full text-left px-4 py-2.5 text-[14px] font-medium text-foreground hover:bg-muted transition-colors flex items-center justify-between"
                                                >
                                                    {order.label}
                                                    {sortOrder === order.value && <Check className="w-4 h-4 text-primary" />}
                                                </button>
                                            ))}
                                        </div>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>

                    <div className="relative">
                        <button
                            onClick={() => {
                                const willOpen = !isColumnsMenuOpen;
                                closeAllPopovers();
                                setIsColumnsMenuOpen(willOpen);
                            }}
                            className="flex items-center gap-2 text-[13px] font-bold text-slate-600 hover:text-foreground transition-colors group"
                        >
                            <Columns className="w-4 h-4 text-slate-400 group-hover:text-slate-600" />
                            Columns
                        </button>

                        <AnimatePresence>
                            {isColumnsMenuOpen && (
                                <>
                                    <div className="fixed inset-0 z-[35]" onClick={() => setIsColumnsMenuOpen(false)} />
                                    <motion.div
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 5, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute top-full right-0 w-[260px] bg-card rounded-xl shadow-2xl border border-border z-[1001] py-2 mt-1"
                                    >
                                        <div className="max-h-[460px] overflow-y-auto custom-scrollbar px-1">
                                            {[
                                                'Name', 'Image', 'Status', 'Available Qty', 'Allocated Qty',
                                                'On Hand Qty', 'Incoming Qty', 'Location', 'Barcode', 'Tags',
                                                'Area', 'Cost', 'Category', 'Description', 'Workers', 'Vendors',
                                                'Date Created', 'ID', 'Part Number', 'Customers', 'Additional Details',
                                                'Team', 'Minimum Qty', 'Maximum Qty', 'Critical'
                                            ].map(col => (
                                                <div
                                                    key={col}
                                                    className="flex items-center gap-2 px-3 py-1.5 hover:bg-muted transition-colors group cursor-pointer"
                                                    onClick={() => {
                                                        if (col === 'Name') return;
                                                        setVisibleColumns(prev =>
                                                            prev.includes(col) ? prev.filter(c => c !== col) : [...prev, col]
                                                        );
                                                    }}
                                                >
                                                    <GripVertical className="w-4 h-4 text-slate-300 group-hover:text-slate-400" />
                                                    <div className={cn(
                                                        "w-4.5 h-4.5 border-2 rounded transition-all flex items-center justify-center",
                                                        visibleColumns.includes(col) ? "bg-primary border-primary" : "border-border",
                                                        col === 'Name' && "bg-muted border-border opacity-50 cursor-not-allowed"
                                                    )}>
                                                        {visibleColumns.includes(col) && <Check className="w-3 h-3 text-white stroke-[3px]" />}
                                                    </div>
                                                    <span className={cn(
                                                        "text-[14px] font-medium transition-colors",
                                                        visibleColumns.includes(col) ? "text-foreground" : "text-slate-400",
                                                        col === 'Name' && "text-slate-300 font-bold"
                                                    )}>{col}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>

                    <div className="relative w-[300px] group">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <input
                            type="text"
                            placeholder="Search inventory..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-8 pl-9 pr-3 bg-muted border border-border rounded-lg text-xs font-medium text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all"
                        />
                    </div>
                </div>
            </div>

            {/* Filter Bar */}
            <div className="px-4 md:px-6 py-2 flex items-center justify-between bg-card border-b border-border/60 shrink-0 relative z-20">
                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        onClick={() => setIsFiltersModalOpen(true)}
                        className="h-8 px-3 flex items-center gap-1.5 border border-border rounded-lg text-xs font-bold text-slate-600 hover:bg-muted transition-all shadow-2xs whitespace-nowrap"
                    >
                        <Filter className="w-3.5 h-3.5 text-slate-400" />
                        Filters
                    </button>
                    <div className="relative">
                        <div
                            data-testid="status-filter-trigger"
                            onClick={() => {
                                const willOpen = !isStatusPopoverOpen;
                                closeAllPopovers();
                                setIsStatusPopoverOpen(willOpen);
                            }}
                            className={cn(
                                "h-8 px-3 flex items-center gap-1.5 border rounded-lg text-xs font-bold cursor-pointer transition-all whitespace-nowrap",
                                isStatusPopoverOpen || selectedStatuses.length > 0
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border text-slate-600 hover:border-slate-300"
                            )}
                        >
                            Status
                            {selectedStatuses.length > 0 && (
                                <span className="px-1.5 py-0.2 bg-primary text-white rounded-full text-[11px] font-semibold">
                                    {selectedStatuses.length}
                                </span>
                            )}
                            <ChevronDown className="w-4 h-4 text-slate-300" />
                        </div>

                        <AnimatePresence>
                            {isStatusPopoverOpen && (
                                <>
                                    <div className="fixed inset-0 z-[25]" onClick={() => setIsStatusPopoverOpen(false)} />
                                    <motion.div
                                        data-testid="status-popover"
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute top-full left-0 mt-2 w-[280px] bg-card rounded-xl shadow-2xl border border-border z-[1001] overflow-hidden"
                                    >
                                        <div className="p-5 flex items-center justify-between border-b border-border/50">
                                            <span className="font-semibold text-foreground text-[15px]">Status</span>
                                            <X
                                                className="w-4 h-4 text-slate-400 cursor-pointer hover:text-slate-600"
                                                onClick={() => setIsStatusPopoverOpen(false)}
                                            />
                                        </div>
                                        <div className="p-4 space-y-3">
                                            {['In stock', 'Low stock', 'Out of stock', 'Non-stock'].map(status => (
                                                <div
                                                    key={status}
                                                    onClick={() => {
                                                        setSelectedStatuses(prev =>
                                                            prev.includes(status) ? prev.filter(s => s !== status) : [...prev, status]
                                                        );
                                                    }}
                                                    className="flex items-center gap-3 cursor-pointer group"
                                                >
                                                    <div className={cn(
                                                        "w-5 h-5 border-2 rounded-lg transition-all flex items-center justify-center",
                                                        selectedStatuses.includes(status) ? "bg-primary border-primary shadow-sm" : "border-border group-hover:border-slate-300"
                                                    )}>
                                                        {selectedStatuses.includes(status) && <Check className="w-3.5 h-3.5 text-white" />}
                                                    </div>
                                                    <span className="text-[14px] font-medium text-foreground">{status}</span>
                                                </div>
                                            ))}
                                        </div>
                                        <div className="p-4 bg-muted/20 border-t border-border/50 flex items-center justify-between">
                                            <button
                                                onClick={() => setSelectedStatuses([])}
                                                className="text-[14px] font-bold text-slate-400 hover:text-slate-600 px-2"
                                            >
                                                Clear
                                            </button>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => setIsStatusPopoverOpen(false)}
                                                    className="px-4 py-2 text-[14px] font-bold text-slate-600 bg-card border border-border rounded-lg shadow-sm"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    onClick={() => setIsStatusPopoverOpen(false)}
                                                    className="px-5 py-2 text-[14px] font-bold text-white bg-primary rounded-lg shadow-lg shadow-primary/20"
                                                >
                                                    Save
                                                </button>
                                            </div>
                                        </div>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>

                    <div className="relative">
                        <div
                            data-testid="incoming-filter-trigger"
                            onClick={() => {
                                const willOpen = !isIncomingQtyPopoverOpen;
                                closeAllPopovers();
                                setIsIncomingQtyPopoverOpen(willOpen);
                            }}
                            className={cn(
                                "h-10 px-4 flex items-center gap-2 border rounded-xl text-[13px] font-bold cursor-pointer transition-all",
                                isIncomingQtyPopoverOpen || excludeIncoming
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border text-slate-600 hover:border-slate-300"
                            )}
                        >
                            <Filter className="w-4 h-4 text-slate-400" />
                            Incoming Qty <ChevronDown className="w-4 h-4 text-slate-300" />
                        </div>

                        <AnimatePresence>
                            {isIncomingQtyPopoverOpen && (
                                <>
                                    <div className="fixed inset-0 z-[25]" onClick={() => setIsIncomingQtyPopoverOpen(false)} />
                                    <motion.div
                                        data-testid="incoming-popover"
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute top-full left-0 mt-2 w-[320px] bg-card rounded-xl shadow-2xl border border-border z-[1001] overflow-hidden"
                                    >
                                        <div className="p-5 flex items-center justify-between border-b border-border/50">
                                            <span className="font-semibold text-foreground text-[15px]">Incoming Qty</span>
                                            <X
                                                className="w-4 h-4 text-slate-400 cursor-pointer hover:text-slate-600"
                                                onClick={() => setIsIncomingQtyPopoverOpen(false)}
                                            />
                                        </div>
                                        <div className="p-6">
                                            <div
                                                onClick={() => setExcludeIncoming(!excludeIncoming)}
                                                className="flex items-center gap-3 cursor-pointer group"
                                            >
                                                <div className={cn(
                                                    "w-5 h-5 border-2 rounded-lg transition-all flex items-center justify-center",
                                                    excludeIncoming ? "bg-primary border-primary shadow-sm" : "border-border group-hover:border-slate-300"
                                                )}>
                                                    {excludeIncoming && <Check className="w-3.5 h-3.5 text-white" />}
                                                </div>
                                                <span className="text-[14px] font-medium text-foreground leading-none">Exclude Incoming Inventory</span>
                                            </div>
                                        </div>
                                        <div className="p-4 bg-muted/20 border-t border-border/50 flex items-center justify-between">
                                            <button
                                                onClick={() => setExcludeIncoming(false)}
                                                className="text-[14px] font-bold text-slate-400 hover:text-slate-600 px-2"
                                            >
                                                Clear
                                            </button>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => setIsIncomingQtyPopoverOpen(false)}
                                                    className="px-4 py-2 text-[14px] font-bold text-slate-600 bg-card border border-border rounded-lg shadow-sm"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    onClick={() => setIsIncomingQtyPopoverOpen(false)}
                                                    className="px-5 py-2 text-[14px] font-bold text-white bg-primary rounded-lg shadow-lg shadow-primary/20"
                                                >
                                                    Save
                                                </button>
                                            </div>
                                        </div>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>

                    <div className="relative">
                        <div
                            data-testid="location-filter-trigger"
                            onClick={() => {
                                const willOpen = !isLocationPopoverOpen;
                                closeAllPopovers();
                                setIsLocationPopoverOpen(willOpen);
                            }}
                            className={cn(
                                "h-10 px-4 flex items-center gap-2 border rounded-xl text-[13px] font-bold cursor-pointer transition-all",
                                isLocationPopoverOpen || selectedLocations.length > 0
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border text-slate-600 hover:border-slate-300"
                            )}
                        >
                            Location
                            {selectedLocations.length > 0 && (
                                <span className="px-1.5 py-0.2 bg-primary text-white rounded-full text-[11px] font-semibold">
                                    {selectedLocations.length}
                                </span>
                            )}
                            <ChevronDown className="w-4 h-4 text-slate-300" />
                        </div>

                        <AnimatePresence>
                            {isLocationPopoverOpen && (
                                <>
                                    <div className="fixed inset-0 z-[25]" onClick={() => setIsLocationPopoverOpen(false)} />
                                    <motion.div
                                        data-testid="location-popover"
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute top-full left-0 mt-2 w-[340px] bg-card rounded-xl shadow-2xl border border-border z-[1001] overflow-hidden"
                                    >
                                        <div className="p-5 flex items-center justify-between border-b border-border/50">
                                            <span className="font-semibold text-foreground text-[15px]">Location</span>
                                            <X
                                                className="w-4 h-4 text-slate-400 cursor-pointer hover:text-slate-600"
                                                onClick={() => setIsLocationPopoverOpen(false)}
                                            />
                                        </div>

                                        <div className="p-4 space-y-4">
                                            <div className="relative">
                                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300" />
                                                <input
                                                    type="text"
                                                    placeholder="Search"
                                                    value={locationSearchQuery}
                                                    onChange={(e) => setLocationSearchQuery(e.target.value)}
                                                    className="w-full h-10 pl-10 pr-4 bg-muted border border-border rounded-lg text-[13px] font-medium focus:outline-none focus:border-primary transition-all"
                                                />
                                            </div>

                                            <div className="flex items-center justify-between">
                                                <span className="text-[13px] font-bold text-foreground">Include sub-locations in selection</span>
                                                <div
                                                    onClick={() => setIncludeSubLocations(!includeSubLocations)}
                                                    className={cn(
                                                        "w-10 h-5 rounded-full transition-all relative cursor-pointer",
                                                        includeSubLocations ? "bg-primary" : "bg-slate-200"
                                                    )}
                                                >
                                                    <div className={cn(
                                                        "absolute top-1 w-3 h-3 bg-card rounded-full transition-all",
                                                        includeSubLocations ? "left-6" : "left-1"
                                                    )} />
                                                </div>
                                            </div>

                                            <div className="max-h-[250px] overflow-y-auto custom-scrollbar space-y-1">
                                                {(locations || [])
                                                    .filter((loc: any) => loc.name.toLowerCase().includes(locationSearchQuery.toLowerCase()))
                                                    .map((loc: any) => (
                                                        <div
                                                            key={loc.id}
                                                            onClick={() => {
                                                                setSelectedLocations(prev =>
                                                                    prev.includes(loc.id) ? prev.filter(id => id !== loc.id) : [...prev, loc.id]
                                                                );
                                                            }}
                                                            className="flex items-center justify-between p-2 hover:bg-muted rounded-lg cursor-pointer group"
                                                        >
                                                            <div className="flex items-center gap-3">
                                                                <div className={cn(
                                                                    "w-4 h-4 rounded border-2 transition-all flex items-center justify-center",
                                                                    selectedLocations.includes(loc.id) ? "bg-primary border-primary" : "border-border"
                                                                )}>
                                                                    {selectedLocations.includes(loc.id) && <Check className="w-3 h-3 text-white" />}
                                                                </div>
                                                                <span className="text-[13px] font-bold text-foreground">{loc.name}</span>
                                                            </div>
                                                            {loc.children?.length > 0 && (
                                                                <span className="text-[11px] font-semibold text-muted-foreground">{loc.children.length} Sub</span>
                                                            )}
                                                        </div>
                                                    ))}
                                            </div>
                                        </div>

                                        <div className="p-4 bg-muted/20 border-t border-border/50 flex items-center justify-between">
                                            <span className="text-[13px] font-medium text-muted-foreground">{selectedLocations.length} selected</span>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => setIsLocationPopoverOpen(false)}
                                                    className="px-4 py-2 text-[14px] font-bold text-slate-600 bg-card border border-border rounded-lg shadow-sm"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    onClick={() => setIsLocationPopoverOpen(false)}
                                                    className="px-5 py-2 text-[14px] font-bold text-white bg-primary rounded-lg shadow-lg shadow-primary/20"
                                                >
                                                    Save
                                                </button>
                                            </div>
                                        </div>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>

                    <div className="relative">
                        <div
                            data-testid="tags-filter-trigger"
                            onClick={() => {
                                const willOpen = !isTagsPopoverOpen;
                                closeAllPopovers();
                                setIsTagsPopoverOpen(willOpen);
                            }}
                            className={cn(
                                "h-10 px-4 flex items-center gap-2 border rounded-xl text-[13px] font-bold cursor-pointer transition-all",
                                isTagsPopoverOpen || selectedTags.length > 0
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border text-slate-600 hover:border-slate-300"
                            )}
                        >
                            Tags
                            {selectedTags.length > 0 && (
                                <span className="px-1.5 py-0.2 bg-primary text-white rounded-full text-[11px] font-semibold">
                                    {selectedTags.length}
                                </span>
                            )}
                            <ChevronDown className="w-4 h-4 text-slate-300" />
                        </div>

                        <AnimatePresence>
                            {isTagsPopoverOpen && (
                                <>
                                    <div className="fixed inset-0 z-[25]" onClick={() => setIsTagsPopoverOpen(false)} />
                                    <motion.div
                                        data-testid="tags-popover"
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute top-full left-0 mt-2 w-[300px] bg-card rounded-xl shadow-2xl border border-border z-[1001] overflow-hidden"
                                    >
                                        <div className="p-5 flex items-center justify-between border-b border-border/50">
                                            <span className="font-semibold text-foreground text-[15px]">Tags</span>
                                            <X
                                                className="w-4 h-4 text-slate-400 cursor-pointer hover:text-slate-600"
                                                onClick={() => setIsTagsPopoverOpen(false)}
                                            />
                                        </div>

                                        <div className="p-4 space-y-4">
                                            <div className="relative">
                                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300" />
                                                <input
                                                    type="text"
                                                    placeholder="Search"
                                                    value={tagsSearchQuery}
                                                    onChange={(e) => setTagsSearchQuery(e.target.value)}
                                                    className="w-full h-10 pl-10 pr-4 bg-muted border border-border rounded-lg text-[13px] font-medium focus:outline-none focus:border-primary transition-all"
                                                />
                                            </div>

                                            <div className="max-h-[300px] overflow-y-auto custom-scrollbar space-y-1">
                                                {[
                                                    { name: 'Mechanical', color: 'bg-primary' },
                                                    { name: 'Electrical', color: 'bg-yellow-500' },
                                                    { name: 'Critical', color: 'bg-red-500' },
                                                    { name: 'Consumable', color: 'bg-green-500' },
                                                    { name: 'Spare', color: 'bg-emerald-500' },
                                                    { name: 'Hydraulic', color: 'bg-cyan-500' },
                                                    { name: 'Pneumatic', color: 'bg-primary/80' },
                                                ].filter(tag => tag.name.toLowerCase().includes(tagsSearchQuery.toLowerCase())).map((tag, i) => (
                                                    <div
                                                        key={i}
                                                        onClick={() => {
                                                            setSelectedTags(prev =>
                                                                prev.includes(tag.name) ? prev.filter(t => t !== tag.name) : [...prev, tag.name]
                                                            );
                                                        }}
                                                        className="flex items-center justify-between p-2 hover:bg-muted rounded-lg cursor-pointer group"
                                                    >
                                                        <div className="flex items-center gap-3">
                                                            <div className={cn(
                                                                "w-4 h-4 rounded border-2 transition-all flex items-center justify-center",
                                                                selectedTags.includes(tag.name) ? "bg-primary border-primary" : "border-border"
                                                            )}>
                                                                {selectedTags.includes(tag.name) && <Check className="w-3 h-3 text-white" />}
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                                <div className={cn("w-2 h-2 rounded-full", tag.color)} />
                                                                <span className="text-[13px] font-bold text-foreground">{tag.name}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="p-4 bg-muted/20 border-t border-border/50 flex items-center justify-between">
                                            <button
                                                onClick={() => setSelectedTags([])}
                                                className="text-[14px] font-bold text-slate-400 hover:text-slate-600 px-2"
                                            >
                                                Clear
                                            </button>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => setIsTagsPopoverOpen(false)}
                                                    className="px-4 py-2 text-[14px] font-bold text-slate-600 bg-card border border-border rounded-lg shadow-sm"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    onClick={() => setIsTagsPopoverOpen(false)}
                                                    className="px-5 py-2 text-[14px] font-bold text-white bg-primary rounded-lg shadow-lg shadow-primary/20"
                                                >
                                                    Save
                                                </button>
                                            </div>
                                        </div>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>

                    <div className="relative">
                        <div
                            data-testid="category-filter-trigger"
                            onClick={() => {
                                const willOpen = !isCategoryPopoverOpen;
                                closeAllPopovers();
                                setIsCategoryPopoverOpen(willOpen);
                            }}
                            className={cn(
                                "h-10 px-4 flex items-center gap-2 border rounded-xl text-[13px] font-bold cursor-pointer transition-all",
                                isCategoryPopoverOpen || selectedCategories.length > 0
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border text-slate-600 hover:border-slate-300"
                            )}
                        >
                            Category
                            {selectedCategories.length > 0 && (
                                <span className="px-1.5 py-0.2 bg-primary text-white rounded-full text-[11px] font-semibold">
                                    {selectedCategories.length}
                                </span>
                            )}
                            <ChevronDown className="w-4 h-4 text-slate-300" />
                        </div>

                        <AnimatePresence>
                            {isCategoryPopoverOpen && (
                                <>
                                    <div className="fixed inset-0 z-[25]" onClick={() => setIsCategoryPopoverOpen(false)} />
                                    <motion.div
                                        data-testid="category-popover"
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute top-full left-0 mt-2 w-[300px] bg-card rounded-xl shadow-2xl border border-border z-[1001] overflow-hidden"
                                    >
                                        <div className="p-5 flex items-center justify-between border-b border-border/50">
                                            <span className="font-semibold text-foreground text-[15px]">Category</span>
                                            <X
                                                className="w-4 h-4 text-slate-400 cursor-pointer hover:text-slate-600"
                                                onClick={() => setIsCategoryPopoverOpen(false)}
                                            />
                                        </div>

                                        <div className="p-4 space-y-4">
                                            <div className="relative">
                                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300" />
                                                <input
                                                    type="text"
                                                    placeholder="Search categories..."
                                                    value={categorySearchQuery}
                                                    onChange={(e) => setCategorySearchQuery(e.target.value)}
                                                    className="w-full h-10 pl-10 pr-4 bg-muted border border-border rounded-lg text-[13px] font-medium focus:outline-none focus:border-primary transition-all"
                                                />
                                            </div>

                                            <div className="max-h-[250px] overflow-y-auto custom-scrollbar space-y-1">
                                                {availableCategories
                                                    .filter(cat => cat.name.toLowerCase().includes(categorySearchQuery.toLowerCase()))
                                                    .map((cat, i) => {
                                                        const isSelected = selectedCategories.includes(cat.id || '') || selectedCategories.includes(cat.name);
                                                        const partCount = parts.filter((p: any) => (p.categoryRef?.name || p.category) === cat.name || p.categoryId === cat.id).length;
                                                        return (
                                                            <div
                                                                key={cat.id || i}
                                                                onClick={() => {
                                                                    const idOrName = cat.id || cat.name;
                                                                    setSelectedCategories(prev =>
                                                                        isSelected
                                                                            ? prev.filter(c => c !== cat.id && c !== cat.name)
                                                                            : [...prev, idOrName]
                                                                    );
                                                                }}
                                                                className="flex items-center justify-between p-2 hover:bg-muted rounded-lg cursor-pointer group"
                                                            >
                                                                <div className="flex items-center gap-3">
                                                                    <div className={cn(
                                                                        "w-4 h-4 rounded border-2 transition-all flex items-center justify-center",
                                                                        isSelected ? "bg-primary border-primary" : "border-border"
                                                                    )}>
                                                                        {isSelected && <Check className="w-3 h-3 text-white" />}
                                                                    </div>
                                                                    <span className="text-[13px] font-bold text-foreground">{cat.name}</span>
                                                                </div>
                                                                {partCount > 0 && (
                                                                    <span className="text-[11px] font-medium text-muted-foreground">
                                                                        {partCount}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                {availableCategories.filter(cat => cat.name.toLowerCase().includes(categorySearchQuery.toLowerCase())).length === 0 && (
                                                    <div className="py-6 text-center text-muted-foreground text-[12px] font-medium">
                                                        No categories match "{categorySearchQuery}"
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <div className="p-4 bg-muted/20 border-t border-border/50 flex items-center justify-between">
                                            <button
                                                onClick={() => setSelectedCategories([])}
                                                className="text-[14px] font-bold text-slate-400 hover:text-slate-600 px-2"
                                            >
                                                Clear
                                            </button>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => setIsCategoryPopoverOpen(false)}
                                                    className="px-4 py-2 text-[14px] font-bold text-slate-600 bg-card border border-border rounded-lg shadow-sm"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    onClick={() => setIsCategoryPopoverOpen(false)}
                                                    className="px-5 py-2 text-[14px] font-bold text-white bg-primary rounded-lg shadow-lg shadow-primary/20"
                                                >
                                                    Save
                                                </button>
                                            </div>
                                        </div>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>
                    <button
                        onClick={resetFilters}
                        className="text-[12px] font-bold text-primary hover:text-primary px-2 transition-colors active:scale-95"
                    >
                        Reset Filters
                    </button>
                </div>

                {/* Save View Popover Hub */}
                <div className="relative">
                    <button
                        data-testid="save-view-trigger"
                        onClick={() => {
                            const willOpen = !isSaveViewPopoverOpen;
                            closeAllPopovers();
                            setIsSaveViewPopoverOpen(willOpen);
                        }}
                        className="text-[12px] font-bold text-foreground hover:text-primary transition-colors px-2 py-1"
                    >
                        Save View
                    </button>
                    <AnimatePresence>
                        {isSaveViewPopoverOpen && (
                            <>
                                <div className="fixed inset-0 z-[25]" onClick={() => setIsSaveViewPopoverOpen(false)} />
                                <motion.div
                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 5, scale: 1 }}
                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                    className="absolute top-full right-0 w-[280px] bg-card rounded-2xl shadow-2xl border border-border z-[1001] p-4 mt-1 space-y-3"
                                >
                                    <div className="flex items-center justify-between border-b border-border/50 pb-2">
                                        <span className="text-[14px] font-semibold text-foreground">Save Current View</span>
                                        <button onClick={() => setIsSaveViewPopoverOpen(false)} className="text-slate-400 hover:text-slate-600">
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <div className="space-y-2">
                                        <input
                                            type="text"
                                            placeholder="View name (e.g. Low Stock)"
                                            value={newViewName}
                                            onChange={(e) => setNewViewName(e.target.value)}
                                            className="w-full px-3 py-2 text-[12px] font-bold bg-muted border border-border rounded-xl outline-none text-foreground"
                                        />
                                        <button
                                            onClick={handleSaveView}
                                            disabled={!newViewName.trim()}
                                            className="w-full py-2 bg-primary text-white rounded-xl text-[12px] font-semibold hover:bg-primary/90 disabled:opacity-40 transition-colors"
                                        >
                                            Save View
                                        </button>
                                    </div>
                                    {savedViewsList.length > 0 && (
                                        <div className="pt-2 border-t border-border/50 space-y-1">
                                            <span className="text-[11px] font-semibold text-muted-foreground">Saved Presets</span>
                                            <div className="max-h-[140px] overflow-y-auto space-y-1">
                                                {savedViewsList.map((v: any) => (
                                                    <div
                                                        key={v.id}
                                                        onClick={() => handleApplySavedView(v)}
                                                        className="px-2.5 py-1.5 rounded-lg text-[12px] font-bold text-foreground hover:bg-muted cursor-pointer flex items-center justify-between"
                                                    >
                                                        <span>{v.name}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </motion.div>
                            </>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            {/* Tactical Data Hub */}
            <div className="flex-1 overflow-hidden flex flex-col min-h-0 bg-card">
                {viewMode === 'Table' ? (
                    <div className="flex-1 overflow-auto custom-scrollbar">
                        <table className="w-full border-separate border-spacing-0">
                            <thead className="sticky top-0 z-10 bg-primary">
                                <tr className="border-b border-primary/20">
                                    <th className="w-10 px-3 py-2.5">
                                        <div
                                            data-testid="select-all-parts-checkbox"
                                            onClick={toggleAllRows}
                                            data-hover-tooltip={selectedRows.length === (filteredParts?.length || 0) && filteredParts?.length > 0 ? "Deselect all inventory parts" : "Select all inventory parts"}
                                            className={cn(
                                                "w-5 h-5 border-2 rounded-lg transition-all cursor-pointer relative flex items-center justify-center",
                                                selectedRows.length === (filteredParts?.length || 0) && filteredParts?.length > 0
                                                    ? "bg-white text-primary border-white shadow-sm"
                                                    : selectedRows.length > 0
                                                        ? "bg-white/30 border-white text-white"
                                                        : "border-white/50 hover:border-white"
                                            )}
                                            title={selectedRows.length === (filteredParts?.length || 0) && filteredParts?.length > 0 ? "Deselect all" : "Select all"}
                                        >
                                            {selectedRows.length === (filteredParts?.length || 0) && filteredParts?.length > 0 && (
                                                <Check className="w-3.5 h-3.5 text-primary stroke-[3px]" />
                                            )}
                                            {selectedRows.length > 0 && selectedRows.length < (filteredParts?.length || 0) && (
                                                <div className="w-2.5 h-0.5 bg-white rounded-full" />
                                            )}
                                        </div>
                                    </th>
                                    {visibleColumns.map((col) => {
                                        const config = COLUMN_CONFIG[col];
                                        if (!config) return null;
                                        return (
                                            <th
                                                key={col}
                                                className={cn(
                                                    "px-3 py-2.5 text-[11px] font-semibold text-white/90 whitespace-nowrap",
                                                    config.align === 'center' ? "text-center" : "text-left"
                                                )}
                                            >
                                                {config.header}
                                            </th>
                                        );
                                    })}
                                </tr>
                            </thead>
                            <tbody>
                                {isLoading ? (
                                    Array(5).fill(0).map((_, i) => (
                                        <tr key={i} className="animate-pulse border-b border-border/40">
                                            <td colSpan={visibleColumns.length + 1} className="h-16 px-8 bg-muted/20" />
                                        </tr>
                                    ))
                                ) : filteredParts.length === 0 ? (
                                    <TableEmptyState
                                        variant="part"
                                        colSpan={visibleColumns.length + 1}
                                        title="No inventory entries detected"
                                        description="Try adjusting your filters or search term."
                                    />
                                ) : (
                                    filteredParts.map((part: any) => (
                                        <tr
                                            key={part.id}
                                            onClick={() => setSelectedPartId(part.id)}
                                            className={cn(
                                                "group hover:bg-muted/40 cursor-pointer transition-all border-b border-border/40",
                                                selectedPartId === part.id && "bg-primary/5"
                                            )}
                                        >
                                            <td className="px-3 py-2.5">
                                                <div
                                                    data-testid={`select-part-checkbox-${part.id}`}
                                                    onClick={(e) => { e.stopPropagation(); toggleRow(part.id); }}
                                                    data-hover-tooltip={selectedRows.includes(part.id) ? `Deselect "${part.name}"` : `Select "${part.name}"`}
                                                    className={cn(
                                                        "w-5 h-5 border-2 rounded-lg transition-all flex items-center justify-center cursor-pointer",
                                                        selectedRows.includes(part.id) ? "bg-primary border-primary shadow-sm" : "border-border group-hover:border-slate-300"
                                                    )}
                                                    title={selectedRows.includes(part.id) ? "Deselect" : "Select"}
                                                >
                                                    {selectedRows.includes(part.id) && <Check className="w-3.5 h-3.5 text-white stroke-[3px]" />}
                                                </div>
                                            </td>
                                            {visibleColumns.map((col) => {
                                                const config = COLUMN_CONFIG[col];
                                                if (!config) return null;
                                                return (
                                                    <td
                                                        key={col}
                                                        className={cn(
                                                            "px-3 py-2.5",
                                                            config.align === 'center' ? "text-center" : "text-left"
                                                        )}
                                                    >
                                                        {config.render(part)}
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    )))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="flex-1 overflow-auto custom-scrollbar p-8">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                            {filteredParts.map((part: any) => (
                                <div
                                    key={part.id}
                                    onClick={() => setSelectedPartId(part.id)}
                                    data-hover-tooltip={`Part: ${part.name}${part.partNumber ? ` • PN: ${part.partNumber}` : ''}${part.description ? ` • ${part.description}` : ''} • Qty: ${Number(part.quantity || 0).toFixed(2)}${part.barcode ? ` • Barcode: ${part.barcode}` : ''}`}
                                    className="relative bg-card border border-border rounded-[1.25rem] overflow-hidden hover:shadow-xl hover:border-primary/40 transition-all group cursor-pointer"
                                >
                                    {/* Multiselection checkbox in gallery mode */}
                                    <div
                                        data-testid={`select-part-gallery-${part.id}`}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            toggleRow(part.id);
                                        }}
                                        data-hover-tooltip={selectedRows.includes(part.id) ? `Deselect "${part.name}"` : `Select "${part.name}"`}
                                        className={cn(
                                            "absolute top-3 left-3 w-6 h-6 border-2 rounded-lg transition-all flex items-center justify-center z-10 cursor-pointer shadow-xs",
                                            selectedRows.includes(part.id)
                                                ? "bg-primary border-primary text-white"
                                                : "border-slate-300 bg-white/90 dark:bg-card/90 dark:border-border hover:border-primary opacity-0 group-hover:opacity-100",
                                            selectedRows.includes(part.id) && "opacity-100"
                                        )}
                                        title={selectedRows.includes(part.id) ? "Deselect" : "Select"}
                                    >
                                        {selectedRows.includes(part.id) && <Check className="w-4 h-4 text-white stroke-[3px]" />}
                                    </div>

                                    <div className="aspect-[4/3] bg-muted/20 flex items-center justify-center p-8 border-b border-border/50">
                                        {part.imageUrl ? (
                                            <img src={part.imageUrl} className="w-full h-full object-contain" alt={part.name} />
                                        ) : (
                                            <ImageIcon className="w-16 h-16 text-slate-300" />
                                        )}
                                    </div>
                                    <div className="p-6">
                                        <h3 className="text-[15px] font-semibold text-foreground mb-4 group-hover:text-primary transition-colors">
                                            {part.name}
                                        </h3>
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[13px] font-medium text-muted-foreground">Quantity</span>
                                                <div className="flex items-center gap-2">
                                                    <span className={cn(
                                                        "text-[13px] font-bold",
                                                        Number(part.quantity || 0) <= Number(part.minQuantity || 0) ? "text-red-600" : "text-foreground"
                                                    )}>
                                                        {Number(part.quantity || 0).toFixed(2)}
                                                    </span>
                                                    {Number(part.quantity || 0) <= Number(part.minQuantity || 0) && (
                                                        <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <span className="text-[13px] font-medium text-muted-foreground">Barcode</span>
                                                <span className="text-[13px] font-bold text-foreground">{part.barcode || '—'}</span>
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <span className="text-[13px] font-medium text-muted-foreground">Cost</span>
                                                <span className="text-[13px] font-bold text-foreground">
                                                    ${Number(part.cost ?? part.unitCost ?? 0).toFixed(2)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Floating Bulk Action Dock */}
            <AnimatePresence>
                {selectedRows.length > 0 && (
                    <motion.div
                        data-testid="bulk-actions-dock"
                        initial={{ y: 100, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 100, opacity: 0 }}
                        className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[200] flex items-center gap-6 px-8 py-4 bg-slate-900 text-white rounded-[24px] shadow-[0_32px_64px_-16px_rgba(0,0,0,0.5)] border border-white/10 backdrop-blur-xl"
                    >
                        <div className="flex items-center gap-4 pr-6 border-r border-white/10">
                            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-[14px] font-semibold text-white">
                                {selectedRows.length}
                            </div>
                            <span className="text-[14px] font-semibold opacity-80 whitespace-nowrap">
                                Selected
                            </span>
                        </div>

                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                data-testid="dock-delete-button"
                                onClick={() => setIsBulkDeleteModalOpen(true)}
                                className="flex items-center gap-2 px-5 py-2.5 bg-rose-500 hover:bg-rose-600 rounded-xl text-[12px] font-semibold text-white shadow-lg shadow-rose-500/20 active:scale-95 transition-all cursor-pointer"
                            >
                                <Trash2 className="w-4 h-4" />
                                Delete Selected
                            </button>
                        </div>

                        <div className="w-px h-6 bg-white/10" />

                        <button
                            type="button"
                            onClick={() => setSelectedRows([])}
                            className="p-2 hover:bg-white/10 rounded-xl transition-all text-white/40 hover:text-white cursor-pointer"
                            title="Clear Selection"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Bulk Delete Confirmation Modal */}
            <ConfirmationModal
                isOpen={isBulkDeleteModalOpen}
                onClose={() => setIsBulkDeleteModalOpen(false)}
                onConfirm={handleBulkDelete}
                title="Delete Parts & Inventory"
                message={`Are you sure you want to permanently delete ${selectedRows.length} selected item${selectedRows.length > 1 ? 's' : ''}? This action cannot be undone.`}
                confirmText={bulkDeleteMutation.isPending ? "Deleting..." : "Delete"}
                cancelText="Cancel"
                variant="danger"
                isLoading={bulkDeleteMutation.isPending}
            />

            {/* Modals & Inspectors */}
            <AnimatePresence>
                {selectedPart && (
                    <PartInspector
                        part={selectedPart}
                        onClose={() => setSelectedPartId(null)}
                        onIssuePO={!isModuleEnabled('procurement') ? undefined : (part) => {
                            setInitialPartForPO(part);
                            setIsCreatePOModalOpen(true);
                        }}
                    />
                )}
            </AnimatePresence>

            <CreatePurchaseOrderModal
                isOpen={isCreatePOModalOpen}
                onClose={() => {
                    setIsCreatePOModalOpen(false);
                    setInitialPartForPO(null);
                }}
                initialPartId={initialPartForPO?.id}
            />

            <InventoryPlanningHub
                isOpen={isPlanningHubOpen}
                onClose={() => setIsPlanningHubOpen(false)}
                parts={parts || []}
            />

            <CreatePartModal
                isOpen={isCreatePartModalOpen}
                onClose={() => setIsCreatePartModalOpen(false)}
            />

            <InventoryFiltersModal
                isOpen={isFiltersModalOpen}
                onClose={() => setIsFiltersModalOpen(false)}
                activeFilters={{
                    ...(selectedCategories.length > 0 ? { categoryId: selectedCategories[0] } : {})
                }}
                onApply={(filters) => {
                    if (filters.categoryId) {
                        setSelectedCategories([filters.categoryId]);
                    }
                    if (filters.area) {
                        setLocationSearchQuery(filters.area);
                    }
                    if (filters.partNumber) {
                        setSearchQuery(filters.partNumber);
                    }
                    toast.success('Filters applied');
                }}
            />

            <ImportDataModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                initialDataSet="parts"
            />

            <QRScannerModal
                isOpen={isScannerOpen}
                onClose={() => setIsScannerOpen(false)}
                onScan={handleScan}
            />
        </div>
    );
};
