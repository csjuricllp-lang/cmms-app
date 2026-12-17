import { useState } from 'react';
import {
    Plus,
    Filter,
    Search,
    ChevronDown,
    MoreHorizontal,
    LayoutGrid,
    ArrowUpDown,
    Check,
    X,
    Tag,
    CheckCircle2,
    RotateCcw,
    Bookmark,
    ShieldAlert,
    Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePurchaseOrders, useBulkDeletePurchaseOrders } from '../hooks/useData';
import { cn } from '../lib/utils';
import { POInspector } from '@/components/POInspector';
import { POModal } from '@/components/POModal';
import { TableEmptyState } from '../components/EmptyState';
import { ConfirmationModal } from '../components/ConfirmationModal';
import * as XLSX from 'xlsx';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { MobilePurchaseOrders } from './MobilePurchaseOrders';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

const SaveViewModal = ({ onSave, onClose, isPending }: any) => {
    const [name, setName] = useState('');

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div 
                initial={{ opacity: 0 }} 
                animate={{ opacity: 1 }} 
                exit={{ opacity: 0 }} 
                onClick={onClose}
                className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" 
            />
            <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="relative w-full max-w-[500px] bg-card rounded-xl shadow-[0_20px_70px_rgba(0,0,0,0.2)] p-8"
            >
                <div className="flex items-center justify-between mb-8">
                    <h3 className="text-[20px] font-bold text-slate-800">Save View</h3>
                    <button onClick={onClose} className="p-2 hover:bg-transparent rounded-full text-slate-400 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="space-y-2 mb-10">
                    <label className="text-[14px] font-bold text-slate-600">Name</label>
                    <input 
                        type="text" 
                        autoFocus
                        className="w-full border-2 border-primary/20 rounded-lg px-4 py-3 text-[15px] focus:ring-4 focus:ring-primary/10 outline-none transition-all"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </div>

                <div className="flex items-center justify-end gap-3">
                    <button 
                        onClick={onClose}
                        className="px-6 py-2.5 border border-border rounded-lg text-[15px] font-bold text-muted-foreground hover:bg-transparent transition-colors"
                    >
                        Cancel
                    </button>
                    <button 
                        disabled={!name || isPending}
                        onClick={() => onSave(name)}
                        className={cn(
                            "px-8 py-2.5 bg-muted text-slate-400 rounded-lg text-[15px] font-bold transition-all",
                            name && !isPending && "bg-primary text-white shadow-lg shadow-primary/20 active:scale-95"
                        )}
                    >
                        {isPending ? 'Saving...' : 'Save'}
                    </button>
                </div>
            </motion.div>
        </div>
    );
};

const TagsFilter = ({ isOpen, onClose, selectedTags, onSave, availableTags }: any) => {
    const [search, setSearch] = useState('');
    const [localTags, setLocalTags] = useState<string[]>(selectedTags || []);

    if (!isOpen) return null;

    const filteredTags = availableTags.filter((tag: string) => 
        tag.toLowerCase().includes(search.toLowerCase())
    );

    const toggleTag = (tag: string) => {
        setLocalTags(prev => 
            prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
        );
    };

    return (
        <div className="absolute top-full left-0 mt-2 z-50">
            <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: -10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -10 }}
                className="w-[340px] bg-card rounded-xl shadow-[0_20px_70px_rgba(0,0,0,0.2)] border border-slate-100 overflow-hidden flex flex-col"
            >
                {/* Header */}
                <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100 bg-transparent/30">
                    <h3 className="text-[15px] font-black text-slate-800 uppercase tracking-tight">Tags</h3>
                    <button onClick={onClose} className="p-1.5 hover:bg-muted rounded-full text-slate-400 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Search */}
                <div className="px-6 py-4">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input 
                            type="text" 
                            placeholder="Search Tags..."
                            className="w-full border-2 border-slate-100 rounded-lg pl-10 pr-4 py-2.5 text-[14px] font-medium focus:border-primary/80/20 focus:ring-4 focus:ring-primary/5 outline-none transition-all placeholder:text-slate-300"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                </div>

                {/* Body: Tag List */}
                <div className="max-h-[300px] overflow-y-auto custom-scrollbar px-2 pb-4">
                    {filteredTags.length > 0 ? (
                        <div className="space-y-1">
                            {filteredTags.map((tag: string) => (
                                <div 
                                    key={tag}
                                    onClick={() => toggleTag(tag)}
                                    className={cn(
                                        "flex items-center justify-between px-4 py-2.5 rounded-lg cursor-pointer transition-all group mx-2",
                                        localTags.includes(tag) ? "bg-primary/10/50" : "hover:bg-transparent"
                                    )}
                                >
                                    <span className={cn(
                                        "text-[14px] font-medium",
                                        localTags.includes(tag) ? "text-primary" : "text-slate-600 group-hover:text-foreground"
                                    )}>{tag}</span>
                                    {localTags.includes(tag) && <Check className="w-4 h-4 text-primary/80 stroke-[3]" />}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="py-12 flex flex-col items-center justify-center text-center opacity-40">
                            <p className="text-[14px] font-bold text-slate-600">No Results Found</p>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-4 bg-transparent border-t border-slate-100 flex items-center justify-between">
                    <button 
                        onClick={() => setLocalTags([])}
                        className="text-[14px] font-black text-slate-400 hover:text-primary transition-colors uppercase tracking-tight"
                    >
                        Clear All
                    </button>
                    <div className="flex items-center gap-3">
                        <button 
                            onClick={onClose}
                            className="px-5 py-2 hover:bg-slate-200/50 rounded-lg text-[14px] font-bold text-muted-foreground transition-colors"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={() => { onSave(localTags); onClose(); }}
                            className="px-7 py-2 bg-primary text-white rounded-lg text-[14px] font-bold shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all active:scale-95"
                        >
                            Save
                        </button>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};

const StatusFilter = ({ isOpen, onClose, selectedStatuses, onSave }: any) => {
    const [localStatuses, setLocalStatuses] = useState<string[]>(selectedStatuses || []);

    if (!isOpen) return null;

    const statuses = [
        { label: 'Draft', value: 'DRAFT' },
        { label: 'Awaiting Approval', value: 'PENDING_APPROVAL' },
        { label: 'Approved', value: 'APPROVED' },
        { label: 'Ordered', value: 'ORDERED' },
        { label: 'Received', value: 'RECEIVED' },
        { label: 'Declined', value: 'DENIED' },
        { label: 'Completed', value: 'COMPLETED' },
        { label: 'Cancelled', value: 'CANCELLED' }
    ];

    const toggleStatus = (val: string) => {
        setLocalStatuses(prev => 
            prev.includes(val) ? prev.filter(s => s !== val) : [...prev, val]
        );
    };

    return (
        <div className="absolute top-full left-0 mt-2 z-50">
            <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: -10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -10 }}
                className="w-[280px] bg-card rounded-xl shadow-[0_15px_60px_rgba(0,0,0,0.15)] border border-slate-100 overflow-hidden flex flex-col"
            >
                {/* Header */}
                <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100">
                    <h3 className="text-[16px] font-bold text-slate-800">Status</h3>
                    <button onClick={onClose} className="p-1 hover:bg-transparent rounded-full text-slate-400">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Body: Status List */}
                <div className="p-4 space-y-1">
                    {statuses.map((s) => (
                        <div 
                            key={s.value}
                            onClick={() => toggleStatus(s.value)}
                            className="flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer transition-colors hover:bg-transparent group"
                        >
                            <div className={cn(
                                "w-5 h-5 rounded border-2 flex items-center justify-center transition-all",
                                localStatuses.includes(s.value) ? "bg-primary border-primary shadow-sm" : "border-border group-hover:border-slate-300"
                            )}>
                                {localStatuses.includes(s.value) && <Check className="w-3.5 h-3.5 text-white stroke-[4]" />}
                            </div>
                            <span className={cn(
                                "text-[14px] font-medium transition-colors",
                                localStatuses.includes(s.value) ? "text-foreground" : "text-slate-600"
                            )}>{s.label}</span>
                        </div>
                    ))}
                </div>

                {/* Footer */}
                <div className="px-6 py-4 bg-transparent/50 border-t border-slate-100 flex items-center justify-between">
                    <button 
                        onClick={() => setLocalStatuses([])}
                        className="text-[14px] font-bold text-slate-400 hover:text-slate-600 transition-colors"
                    >
                        Clear
                    </button>
                    <div className="flex items-center gap-2">
                        <button 
                            onClick={onClose}
                            className="px-4 py-2 bg-card border border-border rounded-lg text-[14px] font-bold text-foreground/90 hover:bg-transparent transition-colors"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={() => { onSave(localStatuses); onClose(); }}
                            className="px-6 py-2 bg-primary text-white rounded-lg text-[14px] font-bold shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all active:scale-95"
                        >
                            Save
                        </button>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};

const statusStyles: any = {
    'DRAFT': 'bg-muted text-muted-foreground border-border',
    'PENDING_APPROVAL': 'bg-[#FFF4E5] text-[#B76E00] border-[#FFE2C2]', // Awaiting Approval style
    'APPROVED': 'bg-blue-50 text-primary border-blue-100',
    'ORDERED': 'bg-primary/10 text-primary border-primary/10',
    'RECEIVED': 'bg-green-50 text-green-600 border-green-100',
    'DENIED': 'bg-red-50 text-red-600 border-red-100',
};

const filterFields = [
    { label: 'Title', type: 'text' },
    { label: 'PO Number', type: 'text' },
    { label: 'Parts', type: 'text' },
    { label: 'Total Cost', type: 'number' },
    { label: 'Created By', type: 'text' },
    { label: 'Vendor', type: 'text' },
    { label: 'Tags', type: 'text' },
    { label: 'Date Created', type: 'date' },
    { label: 'Due Date', type: 'date' },
    { label: 'Category', type: 'text' },
    { label: 'Company Name', type: 'text' }
];

export const PurchaseOrdersPage = () => {
    const queryClient = useQueryClient();
    const navigate = useNavigate();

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

    const [searchQuery, setSearchQuery] = useState('');
    // ?id=<purchase order id> opens that order (used by links from provider pages)
    const [searchParams] = useSearchParams();
    const [selectedPoId, setSelectedPoId] = useState<string | null>(() => searchParams.get('id'));
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showFiltersModal, setShowFiltersModal] = useState(false);
    const [selectedRows, setSelectedRows] = useState<string[]>([]);
    const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
    const bulkDeleteMutation = useBulkDeletePurchaseOrders();
    const [showColumnsDropdown, setShowColumnsDropdown] = useState(false);
    const [showSortDropdown, setShowSortDropdown] = useState(false);
    const [showSaveViewModal, setShowSaveViewModal] = useState(false);
    const [showExportDropdown, setShowExportDropdown] = useState(false);
    const [showTagsFilter, setShowTagsFilter] = useState(false);
    const [showStatusFilter, setShowStatusFilter] = useState(false);
    const [activeTags, setActiveTags] = useState<string[]>([]);
    const [activeStatuses, setActiveStatuses] = useState<string[]>([]);
    const [customFilters, setCustomFilters] = useState<{ type: string; operator: string; value: string }[]>([]);
    const [activeCustomFilters, setActiveCustomFilters] = useState<{ type: string; operator: string; value: string }[]>([]);
    const [isAddFilterMenuOpen, setIsAddFilterMenuOpen] = useState(false);

    const [sortBy, setSortBy] = useState('Date Created');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

    const [visibleColumns, setVisibleColumns] = useState<string[]>([
        'Title', 'PO Number', '# of Items', 'Total Quantity', 'Total Cost', 
        'Created By', 'Vendor', 'Tags', 'Date Created', 'Due Date', 
        'Status', 'Category', 'Approved By', 'Company Name'
    ]);

    const [columnsList, setColumnsList] = useState<string[]>([
        'Title', 'PO Number', '# of Items', 'Total Quantity', 'Total Cost', 
        'Created By', 'Vendor', 'Tags', 'Date Created', 'Due Date', 
        'Status', 'Category', 'Approved By', 'Company Name'
    ]);

    const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

    const handleDragStart = (e: React.DragEvent, index: number) => {
        setDraggedIndex(index);
        e.dataTransfer.effectAllowed = "move";
        // Create an empty transparent pixel drag image to prevent ugly ghosting
        const img = new Image();
        img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
        e.dataTransfer.setDragImage(img, 0, 0);
    };

    const handleDragOver = (e: React.DragEvent, index: number) => {
        e.preventDefault();
        if (draggedIndex === null || draggedIndex === index) return;
        
        const newList = [...columnsList];
        const item = newList[draggedIndex];
        newList.splice(draggedIndex, 1);
        newList.splice(index, 0, item);
        
        setDraggedIndex(index);
        setColumnsList(newList);
    };

    const handleDragEnd = () => {
        setDraggedIndex(null);
    };

    const saveViewMutation = useMutation({
        mutationFn: async (name: string) => {
            return api.post('/saved-views', {
                name,
                entityType: 'PURCHASE_ORDER',
                config: {
                    visibleColumns,
                    columnsList, // also save the column order!
                    sortBy,
                    sortOrder,
                    searchQuery
                }
            });

        },
        onSuccess: () => {
            setShowSaveViewModal(false);
            queryClient.invalidateQueries({ queryKey: ['saved-views', 'PURCHASE_ORDER'] });
        }
    });


    const sortOptions = ['Title', 'PO Number', 'Total Cost', 'Date Created', 'Due Date', 'Status', 'Category'];

    const toggleColumn = (col: string) => {
        if (col === 'Title') return;
        setVisibleColumns(prev => 
            prev.includes(col) ? prev.filter(c => c !== col) : [...prev, col]
        );
    };

    const { data: ordersData, isLoading, error } = usePurchaseOrders({
        search: searchQuery,
        tags: activeTags.length > 0 ? activeTags.join(',') : undefined,
        status: activeStatuses.length > 0 ? activeStatuses.join(',') : undefined
    });


    const isForbidden = (error as any)?.response?.status === 403;

    const orders = Array.isArray(ordersData) ? ordersData : (ordersData as any)?.items || [];
    const selectedOrder = orders?.find((o: any) => o.id === selectedPoId);

    // Apply custom filters & sort
    const filteredOrders = [...orders].filter((order: any) => {
        for (const filter of activeCustomFilters) {
            const { type, operator, value } = filter;
            if (!value) continue; // Skip empty filters

            const lowerVal = value.toLowerCase().trim();

            switch (type) {
                case 'Title': {
                    const title = (order.title || `Restock: ${order.vendor?.name || 'Inventory'}`).toLowerCase();
                    if (operator === 'equals') {
                        if (title !== lowerVal) return false;
                    } else if (operator === 'starts_with') {
                        if (!title.startsWith(lowerVal)) return false;
                    } else { // contains
                        if (!title.includes(lowerVal)) return false;
                    }
                    break;
                }
                case 'PO Number': {
                    const num = (order.number || '').toLowerCase();
                    if (operator === 'equals') {
                        if (num !== lowerVal) return false;
                    } else if (operator === 'starts_with') {
                        if (!num.startsWith(lowerVal)) return false;
                    } else { // contains
                        if (!num.includes(lowerVal)) return false;
                    }
                    break;
                }
                case 'Parts': {
                    const items = order.items || [];
                    const matchesPart = items.some((item: any) => {
                        const partName = (item.part?.name || '').toLowerCase();
                        const partNum = (item.part?.partNumber || '').toLowerCase();
                        if (operator === 'equals') {
                            return partName === lowerVal || partNum === lowerVal;
                        } else if (operator === 'starts_with') {
                            return partName.startsWith(lowerVal) || partNum.startsWith(lowerVal);
                        } else { // contains
                            return partName.includes(lowerVal) || partNum.includes(lowerVal);
                        }
                    });

                    if (!matchesPart) return false;
                    break;
                }
                case 'Total Cost': {
                    const cost = Number(order.totalCost || 0);
                    const numVal = Number(value);
                    if (isNaN(numVal)) break;
                    if (operator === 'greater_than') {
                        if (cost <= numVal) return false;
                    } else if (operator === 'less_than') {
                        if (cost >= numVal) return false;
                    } else { // equals
                        if (cost !== numVal) return false;
                    }
                    break;
                }
                case 'Created By': {
                    const user = (order.user?.name || 'Jason Daniel').toLowerCase();
                    if (operator === 'equals') {
                        if (user !== lowerVal) return false;
                    } else if (operator === 'starts_with') {
                        if (!user.startsWith(lowerVal)) return false;
                    } else { // contains
                        if (!user.includes(lowerVal)) return false;
                    }
                    break;
                }
                case 'Vendor': {
                    const vendor = (order.vendor?.name || '').toLowerCase();
                    if (operator === 'equals') {
                        if (vendor !== lowerVal) return false;
                    } else if (operator === 'starts_with') {
                        if (!vendor.startsWith(lowerVal)) return false;
                    } else { // contains
                        if (!vendor.includes(lowerVal)) return false;
                    }
                    break;
                }
                case 'Tags': {
                    const tags = order.tags || [];
                    const matchesTag = tags.some((t: string) => {
                        const tagLower = t.toLowerCase();
                        if (operator === 'equals') {
                            return tagLower === lowerVal;
                        } else if (operator === 'starts_with') {
                            return tagLower.startsWith(lowerVal);
                        } else { // contains
                            return tagLower.includes(lowerVal);
                        }
                    });

                    if (!matchesTag) return false;
                    break;
                }
                case 'Date Created': {
                    const oDate = new Date(order.createdAt).setHours(0,0,0,0);
                    const fDate = new Date(value).setHours(0,0,0,0);
                    if (isNaN(fDate)) break;

                    if (operator === 'on_or_after') {
                        if (oDate < fDate) return false;
                    } else if (operator === 'on_or_before') {
                        if (oDate > fDate) return false;
                    } else { // exactly
                        if (oDate !== fDate) return false;
                    }
                    break;
                }
                case 'Due Date': {
                    if (!order.expectedDeliveryDate) return false;
                    const oDate = new Date(order.expectedDeliveryDate).setHours(0,0,0,0);
                    const fDate = new Date(value).setHours(0,0,0,0);
                    if (isNaN(fDate)) break;

                    if (operator === 'on_or_after') {
                        if (oDate < fDate) return false;
                    } else if (operator === 'on_or_before') {
                        if (oDate > fDate) return false;
                    } else { // exactly
                        if (oDate !== fDate) return false;
                    }
                    break;
                }
                case 'Category': {
                    const category = (order.category || '').toLowerCase();
                    if (operator === 'equals') {
                        if (category !== lowerVal) return false;
                    } else if (operator === 'starts_with') {
                        if (!category.startsWith(lowerVal)) return false;
                    } else { // contains
                        if (!category.includes(lowerVal)) return false;
                    }
                    break;
                }
                case 'Company Name': {
                    const comp = (order.company || companyName).toLowerCase();
                    if (operator === 'equals') {
                        if (comp !== lowerVal) return false;
                    } else if (operator === 'starts_with') {
                        if (!comp.startsWith(lowerVal)) return false;
                    } else { // contains
                        if (!comp.includes(lowerVal)) return false;
                    }
                    break;
                }
            }
        }
        return true;
    }).sort((a, b) => {
        let valA, valB;
        switch(sortBy) {
            case 'Title': valA = a.title || ''; valB = b.title || ''; break;
            case 'PO Number': valA = a.number || ''; valB = b.number || ''; break;
            case 'Total Cost': valA = a.totalCost || 0; valB = b.totalCost || 0; break;
            case 'Date Created': valA = new Date(a.createdAt).getTime(); valB = new Date(b.createdAt).getTime(); break;
            case 'Due Date': valA = a.expectedDeliveryDate ? new Date(a.expectedDeliveryDate).getTime() : 0; valB = b.expectedDeliveryDate ? new Date(b.expectedDeliveryDate).getTime() : 0; break;
            case 'Status': valA = a.status || ''; valB = b.status || ''; break;
            default: valA = 0; valB = 0;
        }
        
        if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
        return 0;
    });


    const toggleRow = (id: string) => {
        setSelectedRows(prev => prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]);
    };

    const toggleAll = () => {
        if (selectedRows.length === filteredOrders.length && filteredOrders.length > 0) setSelectedRows([]);
        else setSelectedRows(filteredOrders.map((o: any) => o.id));
    };

    const handleBulkDelete = async () => {
        if (selectedRows.length === 0) return;
        try {
            await bulkDeleteMutation.mutateAsync(selectedRows);
            setSelectedRows([]);
            setIsBulkDeleteModalOpen(false);
        } catch (error) {
            console.error('Failed to bulk delete purchase orders:', error);
        }
    };

    const exportToExcel = () => {
        if (!filteredOrders || filteredOrders.length === 0) {
            toast.error('No purchase orders to export');
            return;
        }

        const data = filteredOrders.map((order: any, i: number) => {
            const row: any = {};
            columnsList.forEach(col => {
                if (!visibleColumns.includes(col)) return;

                switch (col) {
                    case 'Title':
                        row['Title'] = order.title || `Restock: ${order.vendor?.name || 'Inventory'}`;
                        break;
                    case 'PO Number':
                        row['PO Number'] = order.number || `PO-${2000 + i}`;
                        break;
                    case '# of Items':
                        row['# of Items'] = order._count?.items || 0;
                        break;
                    case 'Total Quantity':
                        row['Total Quantity'] = order.items?.reduce((sum: number, item: any) => sum + (item.quantity || 0), 0) || 10;
                        break;
                    case 'Total Cost':
                        row['Total Cost'] = order.totalCost || 0;
                        break;
                    case 'Created By':
                        row['Created By'] = order.user?.name || 'Jason Daniel';
                        break;
                    case 'Vendor':
                        row['Vendor'] = order.vendor?.name || 'McMaster-Carr';
                        break;
                    case 'Tags':
                        row['Tags'] = order.tags?.join(', ') || '';
                        break;
                    case 'Date Created':
                        row['Date Created'] = new Date(order.createdAt).toLocaleDateString();
                        break;
                    case 'Due Date':
                        row['Due Date'] = order.expectedDeliveryDate ? new Date(order.expectedDeliveryDate).toLocaleDateString() : '-';
                        break;
                    case 'Status':
                        row['Status'] = order.status === 'PENDING_APPROVAL' ? 'Awaiting Approval' : order.status.replace('_', ' ');
                        break;
                    case 'Category':
                        row['Category'] = order.category || '-';
                        break;
                    case 'Approved By':
                        row['Approved By'] = order.approvedBy || '-';
                        break;
                    case 'Company Name':
                        row['Company Name'] = order.company || companyName;
                        break;
                    default:
                        break;
                }
            });

            return row;
        });


        const worksheet = XLSX.utils.json_to_sheet(data);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Purchase Orders');
        XLSX.writeFile(workbook, `CMMS_Purchase_Orders_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
        toast.success('Purchase orders exported successfully');
    };

    const isMobile = useMediaQuery('(max-width: 768px)');

    if (isForbidden) {
        return (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-card">
                <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 mb-4 shadow-sm">
                    <ShieldAlert className="w-8 h-8" />
                </div>
                <h2 className="text-xl font-bold text-foreground">Purchase Orders Module Disabled</h2>
                <p className="text-sm text-muted-foreground max-w-md mt-2 leading-relaxed">
                    The Purchase Orders & Procurement module is currently disabled for <span className="font-semibold text-foreground">{companyName}</span>. Contact your platform administrator to enable this feature.
                </p>
                <button
                    onClick={() => navigate('/dashboard')}
                    className="mt-6 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:bg-primary/90 transition-all shadow-sm active:scale-95"
                >
                    Return to Dashboard
                </button>
            </div>
        );
    }

    if (isMobile) {
        return (
            <>
                <MobilePurchaseOrders 
                    orders={orders}
                    isLoading={isLoading}
                    onSelectOrder={(order) => setSelectedPoId(order.id)}
                    onOpenCreateModal={() => setShowCreateModal(true)}
                />
                
                {selectedOrder && (
                    <POInspector
                        order={selectedOrder}
                        onClose={() => setSelectedPoId(null)}
                    />
                )}

                {showCreateModal && <POModal onClose={() => setShowCreateModal(false)} />}
            </>
        );
    }

    return (
        <div className="h-full bg-card flex flex-col overflow-hidden">
            {/* Top Header Bar */}
            <div className="relative z-30 flex items-center justify-between px-6 py-3 border-b border-slate-100 shrink-0 bg-card">
                <div className="flex items-center gap-4">
                    <LayoutGrid className="w-5 h-5 text-slate-300" />
                    <h1 className="text-[18px] font-bold text-[#1E293B]">Purchase Orders</h1>
                </div>
                <div className="flex items-center gap-3">
                    <button
                        onClick={() => setShowSaveViewModal(true)}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-sky-50 hover:bg-sky-100 border border-sky-300/80 text-sky-800 hover:text-sky-950 rounded-lg text-[13px] font-bold transition-all shadow-xs active:scale-95"
                    >
                        <Bookmark className="w-3.5 h-3.5 text-sky-600" />
                        <span>Save View</span>
                    </button>
                    <button
                        onClick={() => setShowCreateModal(true)}
                        className="px-6 py-2 bg-primary hover:bg-primary/90 text-white rounded-md text-[13px] font-bold shadow-sm transition-all active:scale-95"
                    >
                        Create Purchase Order
                    </button>
                    <div className="relative">
                        <button 
                            onClick={() => setShowExportDropdown(!showExportDropdown)}
                            className={cn(
                                "p-2 hover:bg-transparent rounded-md transition-colors",
                                showExportDropdown && "bg-muted"
                            )}
                        >
                            <MoreHorizontal className="w-5 h-5 text-slate-400" />
                        </button>

                        <AnimatePresence>
                            {showExportDropdown && (
                                <>
                                    <div className="fixed inset-0 z-[100]" onClick={() => setShowExportDropdown(false)} />
                                    <motion.div 
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute right-0 top-full mt-2 w-52 bg-card rounded-xl shadow-[0_15px_50px_rgba(0,0,0,0.18)] border border-slate-100 py-2 z-[110]"
                                    >
                                        <button 
                                            onClick={() => {
                                                exportToExcel();
                                                setShowExportDropdown(false);
                                            }}
                                            className="w-full flex items-center gap-4 px-5 py-3 hover:bg-transparent transition-colors text-left group"
                                        >
                                            <div className="shrink-0 w-8 h-8 rounded-lg bg-transparent flex items-center justify-center group-hover:bg-card transition-colors border border-slate-100">
                                                <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                                    <polyline points="7 10 12 15 17 10" />
                                                    <line x1="12" y1="15" x2="12" y2="3" />
                                                </svg>
                                            </div>
                                            <span className="text-[14px] font-bold text-foreground/90 leading-tight">Export Filtered View</span>
                                        </button>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>
                </div>
            </div>

            {/* Filter Toolbar */}
            <div className="relative z-20 px-6 py-2.5 flex items-center justify-between border-b border-slate-100 shrink-0 gap-4 bg-card">
                <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-2">{filteredOrders.length} {filteredOrders.length === 1 ? 'Result' : 'Results'} Returned</span>

                    {filteredOrders.length > 0 && (
                        <button
                            type="button"
                            data-testid="toggle-all-button"
                            onClick={toggleAll}
                            className="text-[12px] font-bold text-primary hover:underline cursor-pointer mr-2"
                        >
                            {selectedRows.length === filteredOrders.length ? "Deselect All" : "Select All"}
                        </button>
                    )}

                    {selectedRows.length > 0 && (
                        <div className="flex items-center gap-2 pl-3 border-l border-slate-200 mr-2">
                            <span className="text-[12px] font-bold text-primary">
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
                                title="Delete selected purchase orders"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete Selected ({selectedRows.length})
                            </button>
                        </div>
                    )}
                    
                    <button 
                        onClick={() => setShowFiltersModal(true)}
                        className={cn(
                            "h-9 px-4 rounded-lg flex items-center gap-2 text-[13px] font-bold border transition-all shadow-xs active:scale-95",
                            activeCustomFilters.length > 0 
                                ? "bg-amber-500 hover:bg-amber-600 text-white border-amber-600 shadow-amber-200/50" 
                                : "bg-amber-50/90 hover:bg-amber-100/90 text-amber-900 border-amber-300/80 shadow-amber-100/40"
                        )}
                    >
                        <Filter className={cn("w-3.5 h-3.5", activeCustomFilters.length > 0 ? "text-white" : "text-amber-600")} />
                        <span>Filters</span>
                        {activeCustomFilters.length > 0 && (
                            <span className="px-1.5 py-0.2 bg-white text-amber-900 rounded-full text-[10px] font-black leading-none shadow-xs">
                                {activeCustomFilters.length}
                            </span>
                        )}
                    </button>

                    {activeCustomFilters.map((filter, idx) => (
                        <div key={idx} className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded-md text-[12px] font-bold shadow-2xs animate-fadeIn">
                            <span className="capitalize">{filter.type}: {filter.operator.replace('_', ' ')} "{filter.value}"</span>
                            <button 
                                onClick={() => {
                                    const nextActive = activeCustomFilters.filter((_, i) => i !== idx);
                                    setActiveCustomFilters(nextActive);
                                    setCustomFilters(nextActive);
                                }}
                                className="hover:bg-amber-200/60 rounded-full p-0.5 transition-colors text-amber-700"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ))}
                    
                    <div className="relative">
                        <button 
                            onClick={() => setShowTagsFilter(!showTagsFilter)}
                            className={cn(
                                "h-9 px-4 rounded-lg flex items-center gap-2 text-[13px] font-bold border transition-all shadow-xs active:scale-95",
                                showTagsFilter || activeTags.length > 0
                                    ? "bg-teal-600 hover:bg-teal-700 text-white border-teal-700 shadow-teal-200/50" 
                                    : "bg-teal-50/90 hover:bg-teal-100/90 text-teal-900 border-teal-300/80 shadow-teal-100/40"
                            )}
                        >
                            <Tag className={cn("w-3.5 h-3.5", showTagsFilter || activeTags.length > 0 ? "text-white" : "text-teal-600")} />
                            <span>Tags</span>
                            {activeTags.length > 0 && (
                                <span className="px-1.5 py-0.2 bg-white text-teal-900 rounded-full text-[10px] font-black leading-none shadow-xs">
                                    {activeTags.length}
                                </span>
                            )}
                            <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", showTagsFilter ? "rotate-180 text-white" : activeTags.length > 0 ? "text-white" : "text-teal-600")} />
                        </button>
                        <AnimatePresence>
                            {showTagsFilter && (
                                <TagsFilter 
                                    isOpen={showTagsFilter} 
                                    onClose={() => setShowTagsFilter(false)} 
                                    selectedTags={activeTags}
                                    onSave={setActiveTags}
                                    availableTags={Array.from(new Set(orders.flatMap((o: any) => o.tags || [])))}
                                />
                            )}
                        </AnimatePresence>
                    </div>

                    <div className="relative">
                        <button 
                            onClick={() => setShowStatusFilter(!showStatusFilter)}
                            className={cn(
                                "h-9 px-4 rounded-lg flex items-center gap-2 text-[13px] font-bold border transition-all shadow-xs active:scale-95",
                                showStatusFilter || activeStatuses.length > 0
                                    ? "bg-pink-600 hover:bg-pink-700 text-white border-pink-700 shadow-pink-200/50" 
                                    : "bg-pink-50/90 hover:bg-pink-100/90 text-pink-900 border-pink-200/90 shadow-pink-100/40"
                            )}
                        >
                            <CheckCircle2 className={cn("w-3.5 h-3.5", showStatusFilter || activeStatuses.length > 0 ? "text-white" : "text-pink-600")} />
                            <span>Status</span>
                            {activeStatuses.length > 0 && (
                                <span className="px-1.5 py-0.2 bg-white text-pink-900 rounded-full text-[10px] font-black leading-none shadow-xs">
                                    {activeStatuses.length}
                                </span>
                            )}
                            <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", showStatusFilter ? "rotate-180 text-white" : activeStatuses.length > 0 ? "text-white" : "text-pink-600")} />
                        </button>
                        <AnimatePresence>
                            {showStatusFilter && (
                                <StatusFilter 
                                    isOpen={showStatusFilter} 
                                    onClose={() => setShowStatusFilter(false)} 
                                    selectedStatuses={activeStatuses}
                                    onSave={setActiveStatuses}
                                />
                            )}
                        </AnimatePresence>
                    </div>

                    <button 
                        onClick={() => {
                            setSearchQuery('');
                            setActiveTags([]);
                            setActiveStatuses([]);
                            setCustomFilters([]);
                            setActiveCustomFilters([]);
                        }}
                        className="group flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-800 hover:text-orange-950 border border-orange-300/80 rounded-lg text-[12px] font-bold transition-all shadow-xs active:scale-95 ml-1"
                        title="Reset all filters"
                    >
                        <RotateCcw className="w-3.5 h-3.5 text-orange-600 group-hover:text-orange-800 transition-transform group-hover:-rotate-45" />
                        <span>Reset Filters</span>
                    </button>
                </div>

                <div className="flex items-center gap-6">
                    <div className="relative">
                        <div 
                            onClick={() => setShowSortDropdown(!showSortDropdown)}
                            className={cn(
                                "flex items-center gap-2 text-[13px] font-medium transition-colors cursor-pointer hover:text-primary",
                                showSortDropdown ? "text-primary" : "text-slate-600"
                            )}
                        >
                            <ArrowUpDown className={cn("w-4 h-4 transition-transform", sortOrder === 'asc' ? "" : "rotate-180")} />
                            Sort: {sortBy}
                        </div>

                        <AnimatePresence>
                            {showSortDropdown && (
                                <>
                                    <div className="fixed inset-0 z-[60]" onClick={() => setShowSortDropdown(false)} />
                                    <motion.div 
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute right-0 top-full mt-2 w-56 bg-card rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.15)] border border-slate-100 py-4 z-[70]"
                                    >
                                        <div className="px-4 mb-2">
                                            <span className="text-[14px] font-black text-slate-800">Sort By</span>
                                        </div>
                                        <div className="max-h-[220px] overflow-y-auto custom-scrollbar mb-3 px-1">
                                            {sortOptions.map((opt) => (
                                                <div 
                                                    key={opt}
                                                    onClick={() => setSortBy(opt)}
                                                    className={cn(
                                                        "px-3 py-2 text-[14px] font-medium transition-colors cursor-pointer rounded-lg hover:bg-transparent mx-1",
                                                        sortBy === opt ? "bg-muted text-slate-800" : "text-muted-foreground hover:text-foreground/90"
                                                    )}
                                                >
                                                    {opt}
                                                </div>
                                            ))}
                                        </div>
                                        <div className="border-t border-slate-50 my-2 shadow-[0_-1px_0_rgba(241,245,249,0.5)]" />
                                        <div className="px-4 mb-2 mt-3">
                                            <span className="text-[14px] font-black text-slate-800">Order</span>
                                        </div>
                                        <div className="space-y-0.5 px-1">
                                            {[
                                                { label: 'Descending', value: 'desc' as const },
                                                { label: 'Ascending', value: 'asc' as const }
                                            ].map((opt) => (
                                                <div 
                                                    key={opt.label}
                                                    onClick={() => setSortOrder(opt.value)}
                                                    className={cn(
                                                        "flex items-center justify-between px-3 py-2 text-[14px] font-medium transition-colors cursor-pointer rounded-lg hover:bg-transparent mx-1",
                                                        sortOrder === opt.value ? "text-slate-800" : "text-muted-foreground hover:text-foreground/90"
                                                    )}
                                                >
                                                    {opt.label}
                                                    {sortOrder === opt.value && <Check className="w-4 h-4 text-primary/80 stroke-[3]" />}
                                                </div>
                                            ))}
                                        </div>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>

                    <div className="relative">
                        <div 
                            onClick={() => setShowColumnsDropdown(!showColumnsDropdown)}
                            className={cn(
                                "flex items-center gap-2 text-[13px] font-medium transition-colors cursor-pointer hover:text-primary",
                                showColumnsDropdown ? "text-primary" : "text-slate-600"
                            )}
                        >
                            <svg className="w-4 h-4" viewBox="0 0 16 16" fill="currentColor">
                                <path d="M1 2a1 1 0 011-1h12a1 1 0 011 1v12a1 1 0 01-1 1H2a1 1 0 01-1-1V2zm2 1v10h2V3H3zm3 0v10h1V3H6zm2 0v10h5V3H8z" />
                            </svg>
                            Columns
                        </div>

                        <AnimatePresence>
                            {showColumnsDropdown && (
                                <>
                                    <div className="fixed inset-0 z-[60]" onClick={() => setShowColumnsDropdown(false)} />
                                    <motion.div 
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute right-0 top-full mt-2 w-[280px] bg-card rounded-xl shadow-[0_12px_48px_rgba(0,0,0,0.12)] border border-[#E2E8F0]/80 py-3 z-[70] flex flex-col"
                                    >
                                        <div className="max-h-[420px] overflow-y-auto custom-scrollbar px-1 flex flex-col">
                                            {columnsList.map((col, idx) => (
                                                <div 
                                                    key={col}
                                                    draggable={true}
                                                    onDragStart={(e) => handleDragStart(e, idx)}
                                                    onDragOver={(e) => handleDragOver(e, idx)}
                                                    onDragEnd={handleDragEnd}
                                                    onClick={() => toggleColumn(col)}
                                                    className={cn(
                                                        "group flex items-center gap-3.5 px-4 py-2.5 rounded-lg cursor-pointer transition-all mx-1.5 select-none",
                                                        draggedIndex === idx ? "opacity-30 bg-transparent" : "hover:bg-transparent",
                                                        col === 'Title' && "cursor-default"
                                                    )}
                                                >
                                                    {/* Custom Grab Handle (6 Dots Icon) */}
                                                    <div className="shrink-0 cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-400 p-0.5 -ml-0.5">
                                                        <svg className="w-3.5 h-4 text-[#94A3B8]/60" viewBox="0 0 12 16" fill="currentColor">
                                                            <rect x="2" y="3" width="2" height="2" rx="0.3" />
                                                            <rect x="2" y="7" width="2" height="2" rx="0.3" />
                                                            <rect x="2" y="11" width="2" height="2" rx="0.3" />
                                                            <rect x="6.5" y="3" width="2" height="2" rx="0.3" />
                                                            <rect x="6.5" y="7" width="2" height="2" rx="0.3" />
                                                            <rect x="6.5" y="11" width="2" height="2" rx="0.3" />
                                                        </svg>
                                                    </div>

                                                    {/* Custom Checkbox matching user request mockup */}
                                                    {col === 'Title' ? (
                                                        <div className="w-5 h-5 rounded-md bg-[#E2E8F0] border border-[#E2E8F0] flex items-center justify-center cursor-not-allowed">
                                                            <svg className="w-3.5 h-3.5 text-white stroke-[3.5]" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                                                                <polyline points="2.5 6 5 8.5 9.5 3.5" />
                                                            </svg>
                                                        </div>
                                                    ) : visibleColumns.includes(col) ? (
                                                        <div className="w-5 h-5 rounded-md bg-primary border border-primary flex items-center justify-center shadow-sm">
                                                            <svg className="w-3.5 h-3.5 text-white stroke-[3.5]" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                                                                <polyline points="2.5 6 5 8.5 9.5 3.5" />
                                                            </svg>
                                                        </div>
                                                    ) : (
                                                        <div className="w-5 h-5 rounded-md bg-card border border-[#CBD5E1] flex items-center justify-center shadow-sm group-hover:border-slate-400" />
                                                    )}

                                                    <span className={cn(
                                                        "text-[14.5px] font-medium leading-none select-none tracking-tight transition-colors",
                                                        col === 'Title' ? "text-[#94A3B8]" : visibleColumns.includes(col) ? "text-foreground/90" : "text-slate-400"
                                                    )}>
                                                        {col}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </motion.div>
                                </>
                            )}
                        </AnimatePresence>
                    </div>

                    <div className="relative w-[280px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input 
                            type="text" 
                            placeholder="Search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-1.5 bg-card border border-border rounded-md text-[13px] focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                    </div>
                </div>
            </div>

            {/* Main Table */}
            <div className="flex-1 overflow-auto bg-transparent/30">
                <table className="w-full border-separate border-spacing-0">
                    <thead className="sticky top-0 z-10 bg-primary text-white shadow-sm">
                        <tr className="text-left border-b border-primary/20 bg-primary text-white">
                            <th className="px-4 py-3.5 border-b border-primary/20 w-12">
                                <div 
                                    data-testid="select-all-po-checkbox"
                                    onClick={toggleAll}
                                    data-hover-tooltip={selectedRows.length === filteredOrders.length && filteredOrders.length > 0 ? "Deselect all purchase orders" : "Select all purchase orders"}
                                    className={cn(
                                        "w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-colors relative",
                                        selectedRows.length === filteredOrders.length && filteredOrders.length > 0 
                                            ? "bg-white text-primary border-white" 
                                            : selectedRows.length > 0
                                            ? "bg-white/30 border-white text-white"
                                            : "border-white/40 bg-white/10 hover:border-white"
                                    )}
                                    title={selectedRows.length === filteredOrders.length && filteredOrders.length > 0 ? "Deselect all" : "Select all"}
                                >
                                    {selectedRows.length === filteredOrders.length && filteredOrders.length > 0 && <Check className="w-3 h-3 stroke-[3]" />}
                                    {selectedRows.length > 0 && selectedRows.length < filteredOrders.length && (
                                        <div className="w-2 h-0.5 bg-white rounded-full" />
                                    )}
                                </div>
                            </th>
                            {columnsList.map((col) => visibleColumns.includes(col) && (
                                <th key={col} className="px-4 py-3.5 border-b border-primary/20 text-[11px] font-bold text-white uppercase tracking-wider whitespace-nowrap">
                                    {col}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="bg-card">
                        {isLoading ? (
                            Array(10).fill(0).map((_, i) => (
                                <tr key={i} className="animate-pulse border-b border-slate-100">
                                    <td className="px-4 py-6 w-12"><div className="w-4 h-4 bg-transparent rounded"></div></td>
                                    {columnsList.map(c => visibleColumns.includes(c) && <td key={c} className="px-4 py-6"><div className="h-4 bg-transparent rounded w-full"></div></td>)}
                                </tr>
                            ))
                        ) : filteredOrders.length === 0 ? (
                            <TableEmptyState
                                variant="file"
                                colSpan={20}
                                title="No purchase orders found"
                                description="Adjust your search or filters to find POs."
                            />
                        ) : filteredOrders.map((order: any, i: number) => (
                            <tr 
                                key={order.id} 
                                onClick={() => setSelectedPoId(order.id)}
                                className={cn(
                                    "hover:bg-transparent/50 cursor-pointer group transition-colors border-b border-slate-100",
                                    selectedPoId === order.id && "bg-primary/10/30"
                                )}
                            >
                                <td className="px-4 py-4 border-b border-slate-100" onClick={(e) => e.stopPropagation()}>
                                    <div 
                                        data-testid={`select-po-checkbox-${order.id}`}
                                        onClick={() => toggleRow(order.id)}
                                        data-hover-tooltip={selectedRows.includes(order.id) ? `Deselect purchase order "${order.number || order.title || order.id}"` : `Select purchase order "${order.number || order.title || order.id}"`}
                                        className={cn(
                                            "w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-colors",
                                            selectedRows.includes(order.id) ? "bg-primary border-primary" : "bg-card border-slate-300 hover:border-primary/80"
                                        )}
                                        title={selectedRows.includes(order.id) ? "Deselect" : "Select"}
                                    >
                                        {selectedRows.includes(order.id) && <Check className="w-3 h-3 text-white" />}
                                    </div>
                                </td>
                                
                                {columnsList.map((col) => {
                                    if (!visibleColumns.includes(col)) return null;
                                    
                                    switch (col) {
                                        case 'Title': {
                                            const titleVal = order.title || `Restock: ${order.vendor?.name || 'Inventory'}`;
                                            return (
                                                <td key="Title" className="px-4 py-4 border-b border-slate-100 text-[13px] font-medium text-foreground/90 whitespace-nowrap">
                                                    <span 
                                                        data-hover-tooltip={`Purchase Order: ${titleVal}${order.number ? ` • PO #${order.number}` : ''}${order.vendor?.name ? ` • Vendor: ${order.vendor.name}` : ''}${order.totalCost ? ` • Total: ₹${order.totalCost.toLocaleString()}` : ''}`}
                                                        className="cursor-pointer hover:text-primary transition-colors inline-block"
                                                    >
                                                        {titleVal}
                                                    </span>
                                                </td>
                                            );
                                        }
                                        case 'PO Number': {
                                            const poNum = order.number || i + 1;
                                            return (
                                                <td key="PO Number" className="px-4 py-4 border-b border-slate-100 text-[13px] font-bold text-primary">
                                                    <span 
                                                        data-hover-tooltip={`Purchase Order Number: ${poNum} (Click row to inspect PO)`}
                                                        className="cursor-pointer hover:underline inline-block"
                                                    >
                                                        {poNum}
                                                    </span>
                                                </td>
                                            );
                                        }
                                        case '# of Items': {
                                            const itemCount = order._count?.items ?? (order.items?.length || 0);
                                            return (
                                                <td key="# of Items" className="px-4 py-4 border-b border-slate-100 text-[13px] text-slate-600">
                                                    <span 
                                                        data-hover-tooltip={`Line Items: ${itemCount} distinct inventory part${itemCount === 1 ? '' : 's'} included in order`}
                                                        className="cursor-pointer"
                                                    >
                                                        {itemCount}
                                                    </span>
                                                </td>
                                            );
                                        }
                                        case 'Total Quantity': {
                                            const totalQty = order.totalQuantity ?? order.quantity ?? (order.items ? order.items.reduce((sum: number, it: any) => sum + Number(it.quantity || 0), 0) : 10);
                                            return (
                                                <td key="Total Quantity" className="px-4 py-4 border-b border-slate-100 text-[13px] text-slate-600">
                                                    <span 
                                                        data-hover-tooltip={`Total Ordered Quantity: ${totalQty} units across all line items`}
                                                        className="cursor-pointer"
                                                    >
                                                        {totalQty}
                                                    </span>
                                                </td>
                                            );
                                        }
                                        case 'Total Cost': {
                                            const costFormatted = order.totalCost != null ? `₹${order.totalCost.toLocaleString()}` : '—';
                                            return (
                                                <td key="Total Cost" className="px-4 py-4 border-b border-slate-100 text-[13px] font-bold text-foreground/90">
                                                    <span 
                                                        data-hover-tooltip={`Total Order Cost: ${costFormatted} (inclusive of item prices & taxes)`}
                                                        className="cursor-pointer"
                                                    >
                                                        {costFormatted}
                                                    </span>
                                                </td>
                                            );
                                        }
                                        case 'Created By': {
                                            const creatorName = order.user?.name || 'Jason Daniel';
                                            return (
                                                <td key="Created By" className="px-4 py-4 border-b border-slate-100" onClick={(e) => e.stopPropagation()}>
                                                    <div 
                                                        data-hover-tooltip={`Purchaser / Requester: ${creatorName}${order.user?.email ? ` • ${order.user.email}` : ''}`}
                                                        className="flex items-center gap-2 cursor-pointer"
                                                    >
                                                        <div className="w-6 h-6 rounded-full bg-muted border border-border flex items-center justify-center text-[10px] font-bold text-muted-foreground">
                                                            {creatorName[0]?.toUpperCase() || 'U'}
                                                        </div>
                                                        <span className="text-[13px] text-slate-600">{creatorName}</span>
                                                    </div>
                                                </td>
                                            );
                                        }
                                        case 'Vendor': {
                                            const vendorName = order.vendor?.name || 'McMaster-Carr';
                                            return (
                                                <td key="Vendor" className="px-4 py-4 border-b border-slate-100 text-[13px] text-slate-600">
                                                    <span 
                                                        data-hover-tooltip={`Supplier / Vendor: ${vendorName}${order.vendor?.email ? ` • Email: ${order.vendor.email}` : ''}${order.vendor?.phone ? ` • Tel: ${order.vendor.phone}` : ''}`}
                                                        className="cursor-pointer"
                                                    >
                                                        {vendorName}
                                                    </span>
                                                </td>
                                            );
                                        }
                                        case 'Tags': {
                                            const tags = Array.isArray(order.tags) ? order.tags : [];
                                            return (
                                                <td key="Tags" className="px-4 py-4 border-b border-slate-100">
                                                    {tags.length > 0 ? (
                                                        <div 
                                                            data-hover-tooltip={`Tags: ${tags.join(', ')}`}
                                                            className="flex gap-1 cursor-pointer"
                                                        >
                                                            {tags.map((t: string) => (
                                                                <span key={t} className="px-2 py-0.5 bg-muted text-muted-foreground rounded text-[10px] font-bold">{t}</span>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <span 
                                                            data-hover-tooltip="No tags attached to this purchase order"
                                                            className="text-[13px] text-slate-400 cursor-default"
                                                        >
                                                            -
                                                        </span>
                                                    )}
                                                </td>
                                            );
                                        }
                                        case 'Date Created': {
                                            const createdStr = order.createdAt ? new Date(order.createdAt).toLocaleDateString() : '-';
                                            return (
                                                <td key="Date Created" className="px-4 py-4 border-b border-slate-100 text-[13px] text-slate-400 font-medium">
                                                    <span 
                                                        data-hover-tooltip={order.createdAt ? `PO Issued: ${new Date(order.createdAt).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })}` : "Creation date not recorded"}
                                                        className="cursor-pointer"
                                                    >
                                                        {createdStr}
                                                    </span>
                                                </td>
                                            );
                                        }
                                        case 'Due Date': {
                                            const dueStr = order.expectedDeliveryDate ? new Date(order.expectedDeliveryDate).toLocaleDateString() : '-';
                                            return (
                                                <td key="Due Date" className="px-4 py-4 border-b border-slate-100 text-[13px] text-slate-400 font-medium">
                                                    <span 
                                                        data-hover-tooltip={order.expectedDeliveryDate ? `Expected Delivery Date: ${new Date(order.expectedDeliveryDate).toLocaleDateString(undefined, { dateStyle: 'full' })}` : "No expected delivery due date specified"}
                                                        className="cursor-pointer"
                                                    >
                                                        {dueStr}
                                                    </span>
                                                </td>
                                            );
                                        }
                                        case 'Status': {
                                            const st = order.status || 'DRAFT';
                                            const statusLabel = st === 'PENDING_APPROVAL' ? 'Awaiting Approval' : st.replace('_', ' ');
                                            const statusMeaning = 
                                                st === 'DRAFT' ? 'Draft: PO in preparation, not yet submitted for review' :
                                                st === 'PENDING_APPROVAL' ? 'Awaiting Approval: Submitted to procurement/management for authorization' :
                                                st === 'APPROVED' ? 'Approved: Verified and signed off for vendor issuance' :
                                                st === 'ORDERED' ? 'Ordered: Placed with vendor, restock pending delivery' :
                                                st === 'RECEIVED' ? 'Received: All purchased inventory items inspected and received' :
                                                st === 'DENIED' ? 'Denied: Rejected by approval authority' :
                                                `Status: ${statusLabel}`;
                                            return (
                                                <td key="Status" className="px-4 py-4 border-b border-slate-100">
                                                    <span 
                                                        data-hover-tooltip={`PO Status: ${statusLabel} • ${statusMeaning}`}
                                                        className={cn(
                                                            "text-[10px] font-bold px-2.5 py-1 rounded-full border whitespace-nowrap cursor-pointer",
                                                            statusStyles[order.status] || 'bg-transparent text-muted-foreground border-border'
                                                        )}
                                                    >
                                                        {statusLabel}
                                                    </span>
                                                </td>
                                            );
                                        }
                                        case 'Category': {
                                            const catName = order.category?.name || order.category;
                                            return (
                                                <td key="Category" className="px-4 py-4 border-b border-slate-100 text-[13px] text-slate-600">
                                                    <span 
                                                        data-hover-tooltip={catName ? `Category: ${catName}` : "No PO category assigned"}
                                                        className="cursor-pointer"
                                                    >
                                                        {catName || '-'}
                                                    </span>
                                                </td>
                                            );
                                        }
                                        case 'Approved By': {
                                            const approver = order.approvedBy;
                                            return (
                                                <td key="Approved By" className="px-4 py-4 border-b border-slate-100 text-[13px] text-slate-600">
                                                    <span 
                                                        data-hover-tooltip={approver ? `Approved By: ${approver}` : "Pending authorization / not yet approved"}
                                                        className="cursor-pointer"
                                                    >
                                                        {approver || '-'}
                                                    </span>
                                                </td>
                                            );
                                        }
                                        case 'Company Name': {
                                            const compName = order.company || companyName || 'Company';
                                            return (
                                                <td key="Company Name" className="px-4 py-4 border-b border-slate-100 text-[13px] text-slate-600 font-bold uppercase tracking-tight">
                                                    <span 
                                                        data-hover-tooltip={`Billing Entity / Company: ${compName}`}
                                                        className="cursor-pointer"
                                                    >
                                                        {compName}
                                                    </span>
                                                </td>
                                            );
                                        }
                                        default:
                                            return null;
                                    }
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* PO Inspector */}
            {selectedOrder && (
                <POInspector
                    order={selectedOrder}
                    onClose={() => setSelectedPoId(null)}
                />
            )}

            {showCreateModal && <POModal onClose={() => setShowCreateModal(false)} />}
            
            <AnimatePresence>
                {showSaveViewModal && (
                    <SaveViewModal 
                        onClose={() => setShowSaveViewModal(false)} 
                        onSave={(name: string) => saveViewMutation.mutate(name)}
                        isPending={saveViewMutation.isPending}
                    />
                )}
            </AnimatePresence>

            {/* Filters Modal */}
            <AnimatePresence>
                {showFiltersModal && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                        <motion.div 
                            initial={{ opacity: 0 }} 
                            animate={{ opacity: 1 }} 
                            exit={{ opacity: 0 }} 
                            onClick={() => setShowFiltersModal(false)}
                            className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" 
                        />
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="relative w-full max-w-[600px] bg-card rounded-xl shadow-[0_20px_70px_rgba(0,0,0,0.2)] overflow-hidden"
                        >
                            {/* Header */}
                            <div className="px-8 py-6 flex items-center justify-between border-b border-slate-100">
                                <h3 className="text-[20px] font-bold text-slate-800">Filters</h3>
                                <button onClick={() => setShowFiltersModal(false)} className="p-2 hover:bg-transparent rounded-full text-slate-400 transition-colors">
                                    <X className="w-6 h-6" />
                                </button>
                            </div>

                            {/* Body: Custom Filters Configuration List */}
                            <div className="px-8 py-6 max-h-[400px] overflow-y-auto custom-scrollbar space-y-4">
                                <style>{`
                                    .custom-filter-scrollbar::-webkit-scrollbar {
                                        width: 6px;
                                    }
                                    .custom-filter-scrollbar::-webkit-scrollbar-track {
                                        background: transparent;
                                    }
                                    .custom-filter-scrollbar::-webkit-scrollbar-thumb {
                                        background-color: #CBD5E1;
                                        border-radius: 10px;
                                    }
                                    .custom-filter-scrollbar::-webkit-scrollbar-thumb:hover {
                                        background-color: #94A3B8;
                                    }
                                `}</style>

                                {customFilters.length === 0 ? (
                                    <div className="py-16 flex flex-col items-center justify-center text-center">
                                        <p className="text-[15px] font-bold text-foreground/90">No filters added yet.</p>
                                        <p className="text-[14px] text-slate-400 mt-2">When you add filters, they'll appear here.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-3.5">
                                        {customFilters.map((filter, index) => {
                                            const fieldDef = filterFields.find(f => f.label === filter.type) || { type: 'text' };
                                            return (
                                                <div key={index} className="flex items-center gap-3.5 bg-transparent/50 border border-slate-100 rounded-xl p-4 animate-fadeIn">
                                                    {/* Field Label */}
                                                    <span className="w-32 text-[14px] font-bold text-foreground/90 tracking-tight">{filter.type}</span>
                                                    
                                                    {/* Operator Select */}
                                                    <select
                                                        value={filter.operator}
                                                        onChange={(e) => {
                                                            const newFilters = [...customFilters];
                                                            newFilters[index].operator = e.target.value;
                                                            setCustomFilters(newFilters);
                                                        }}
                                                        className="border border-border bg-card rounded-lg px-3 py-2 text-[14px] font-semibold text-foreground/90 focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary/80 transition-all outline-none"
                                                    >
                                                        {fieldDef.type === 'text' && (
                                                            <>
                                                                <option value="contains">Contains</option>
                                                                <option value="equals">Equals</option>
                                                                <option value="starts_with">Starts With</option>
                                                            </>
                                                        )}
                                                        {fieldDef.type === 'number' && (
                                                            <>
                                                                <option value="greater_than">Greater Than</option>
                                                                <option value="less_than">Less Than</option>
                                                                <option value="equals">Equals</option>
                                                            </>
                                                        )}
                                                        {fieldDef.type === 'date' && (
                                                            <>
                                                                <option value="on_or_after">On or After</option>
                                                                <option value="on_or_before">On or Before</option>
                                                                <option value="exactly">Exactly</option>
                                                            </>
                                                        )}
                                                    </select>

                                                    {/* Value Input */}
                                                    <input
                                                        type={fieldDef.type}
                                                        value={filter.value}
                                                        onChange={(e) => {
                                                            const newFilters = [...customFilters];
                                                            newFilters[index].value = e.target.value;
                                                            setCustomFilters(newFilters);
                                                        }}
                                                        placeholder="Enter value..."
                                                        className="flex-1 border border-border bg-card rounded-lg px-4 py-2 text-[14px] font-medium text-foreground/90 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary/80 transition-all outline-none"
                                                    />

                                                    {/* Remove Button */}
                                                    <button
                                                        onClick={() => {
                                                            setCustomFilters(prev => prev.filter((_, i) => i !== index));
                                                        }}
                                                        className="p-2 hover:bg-red-50 hover:text-red-500 rounded-lg text-slate-400 transition-colors"
                                                    >
                                                        <X className="w-5 h-5" />
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Footer */}
                            <div className="px-8 py-5 border-t border-slate-100 flex items-center justify-between bg-transparent/50">
                                <div className="relative">
                                    <button 
                                        onClick={() => setIsAddFilterMenuOpen(!isAddFilterMenuOpen)}
                                        className="flex items-center gap-2 text-primary hover:text-indigo-800 text-[15px] font-bold group"
                                    >
                                        <Plus className="w-5 h-5 group-hover:scale-110 transition-transform" />
                                        Add Filter
                                        <ChevronDown className={cn("w-4 h-4 transition-transform", isAddFilterMenuOpen && "rotate-180")} />
                                    </button>
                                    
                                    <AnimatePresence>
                                        {isAddFilterMenuOpen && (
                                            <>
                                                <div className="fixed inset-0 z-[120]" onClick={() => setIsAddFilterMenuOpen(false)} />
                                                <motion.div 
                                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                                    className="absolute bottom-full left-0 mb-3 w-[260px] bg-card rounded-xl shadow-[0_15px_60px_rgba(0,0,0,0.2)] border border-slate-100 py-2.5 z-[130] flex flex-col max-h-[300px] overflow-y-auto custom-filter-scrollbar"
                                                >
                                                    {filterFields.map((field) => (
                                                        <button
                                                            key={field.label}
                                                            onClick={() => {
                                                                const defaultOp = field.type === 'number' ? 'greater_than' : field.type === 'date' ? 'on_or_after' : 'contains';
                                                                setCustomFilters(prev => [...prev, { type: field.label, operator: defaultOp, value: '' }]);
                                                                setIsAddFilterMenuOpen(false);
                                                            }}
                                                            className="w-full text-left px-5 py-2.5 hover:bg-transparent text-[14.5px] text-foreground/90 font-medium transition-colors select-none"
                                                        >
                                                            {field.label}
                                                        </button>
                                                    ))}
                                                </motion.div>
                                            </>
                                        )}
                                    </AnimatePresence>
                                </div>
                                <div className="flex items-center gap-3">
                                    <button 
                                        onClick={() => {
                                            setCustomFilters(activeCustomFilters);
                                            setShowFiltersModal(false);
                                        }}
                                        className="px-6 py-2.5 border border-slate-300 rounded-lg text-[15px] font-bold text-slate-600 hover:bg-transparent transition-all font-inter"
                                    >
                                        Cancel
                                    </button>
                                    <button 
                                        onClick={() => {
                                            setActiveCustomFilters(customFilters);
                                            setShowFiltersModal(false);
                                        }}
                                        className="px-8 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-lg text-[15px] font-bold shadow-lg shadow-primary/20 transition-all active:scale-95"
                                    >
                                        Apply
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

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
                            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-[14px] font-black text-white">
                                {selectedRows.length}
                            </div>
                            <span className="text-[14px] font-black uppercase tracking-widest italic opacity-80 whitespace-nowrap">
                                Selected
                            </span>
                        </div>

                        <div className="flex items-center gap-3">
                            <button 
                                type="button"
                                data-testid="dock-delete-button"
                                onClick={() => setIsBulkDeleteModalOpen(true)}
                                className="flex items-center gap-2 px-5 py-2.5 bg-rose-500 hover:bg-rose-600 rounded-xl text-[12px] font-black uppercase tracking-widest text-white shadow-lg shadow-rose-500/20 active:scale-95 transition-all cursor-pointer"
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
                title="Delete Purchase Orders"
                message={`Are you sure you want to permanently delete ${selectedRows.length} selected purchase order${selectedRows.length > 1 ? 's' : ''}? This action cannot be undone.`}
                confirmText={bulkDeleteMutation.isPending ? "Deleting..." : "Delete"}
                cancelText="Cancel"
                variant="danger"
                isLoading={bulkDeleteMutation.isPending}
            />
        </div>
    );
};
