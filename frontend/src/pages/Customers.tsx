import { formatCurrency } from '../lib/currency';
import { useState } from 'react';
import { 
    Search, 
    Columns, 
    MoreHorizontal, UserSquare, ArrowUpDown, Check, Trash2, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useCustomers, useBulkDeleteCustomers } from '../hooks/useData';
import { CustomerModal } from '../components/CustomerModal';
import { CustomerInspector } from '../components/CustomerInspector';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { MobileCustomers } from './MobileCustomers';
import { cn } from '../lib/utils';

export const CustomersPage = () => {
    const [searchTerm, setSearchTerm] = useState('');
    const [isColumnsMenuOpen, setIsColumnsMenuOpen] = useState(false);
    const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
    const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
    const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
    const [sortBy, setSortBy] = useState('Date Created');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    
    const [visibleColumns, setVisibleColumns] = useState({
        address: true,
        phone: true,
        email: true,
        customerType: true,
        website: true,
        createdAt: true,
        hourlyRate: true
    });

    const sortOptions = [
        'Name', 'Address', 'Phone Number', 'Email', 
        'Customer Type', 'Website', 'Date Created', 'Hourly Rate'
    ];

    const toggleColumn = (key: keyof typeof visibleColumns) => {
        setVisibleColumns(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const { data: customersData, isLoading } = useCustomers();
    const customers = Array.isArray(customersData) ? customersData : (customersData as any)?.items || [];

    const filteredCustomers = customers?.filter((c: any) => {
        return (c?.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
               (c?.email || '').toLowerCase().includes(searchTerm.toLowerCase());
    }).sort((a: any, b: any) => {
        const fieldMap: Record<string, string> = {
            'Name': 'name',
            'Address': 'address',
            'Phone Number': 'phone',
            'Email': 'email',
            'Customer Type': 'type',
            'Website': 'website',
            'Date Created': 'createdAt',
            'Hourly Rate': 'hourlyRate'
        };
        const field = fieldMap[sortBy] || 'createdAt';
        const valA = a[field] || '';
        const valB = b[field] || '';
        
        if (sortOrder === 'asc') {
            return valA > valB ? 1 : -1;
        } else {
            return valA < valB ? 1 : -1;
        }
    });

    const bulkDeleteMutation = useBulkDeleteCustomers();

    const toggleCustomer = (id: string) => {
        setSelectedCustomerIds(prev => 
            prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
        );
    };

    const toggleAllCustomers = () => {
        if (selectedCustomerIds.length === filteredCustomers.length && filteredCustomers.length > 0) {
            setSelectedCustomerIds([]);
        } else {
            setSelectedCustomerIds(filteredCustomers.map((c: any) => c.id));
        }
    };

    const handleBulkDelete = async () => {
        if (selectedCustomerIds.length === 0) return;
        try {
            await bulkDeleteMutation.mutateAsync(selectedCustomerIds);
            setSelectedCustomerIds([]);
            setIsBulkDeleteModalOpen(false);
        } catch (error) {
            console.error('Failed to bulk delete customers:', error);
        }
    };

    const isMobile = useMediaQuery('(max-width: 768px)');

    if (isMobile) {
        return (
            <>
                <MobileCustomers 
                    customers={customers}
                    isLoading={isLoading}
                    onSelectCustomer={(customer) => setSelectedCustomer(customer)}
                    onOpenCreateModal={() => setIsCreateModalOpen(true)}
                />

                {isCreateModalOpen && <CustomerModal onClose={() => setIsCreateModalOpen(false)} />}
                
                <AnimatePresence>
                    {selectedCustomer && (
                        <CustomerInspector 
                            customer={customers.find((c: any) => c.id === selectedCustomer.id) || selectedCustomer} 
                            onClose={() => setSelectedCustomer(null)} 
                        />
                    )}
                </AnimatePresence>
            </>
        );
    }

    return (
        <div className="flex flex-col h-full bg-transparent min-h-screen font-outfit">
            {/* Header */}
            <div className="flex items-center justify-between px-4 md:px-6 h-12 border-b border-gray-100 bg-card sticky top-0 z-30 shrink-0">
                <div className="flex items-center gap-3">
                    <h1 className="text-[18px] font-semibold text-primary tracking-tight">Customers</h1>
                </div>

                <div className="flex items-center gap-2 text-sm">
                    <button 
                        onClick={() => setIsCreateModalOpen(true)}
                        className="h-8 px-3 bg-primary text-white rounded-lg text-xs font-bold hover:bg-primary/90 transition-colors whitespace-nowrap"
                    >
                        Create Customer
                    </button>
                    <button className="h-8 w-8 flex items-center justify-center text-gray-600 hover:bg-muted rounded-lg transition-colors">
                        <MoreHorizontal className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {/* Secondary Toolbar */}
            <div className="flex items-center justify-between px-4 md:px-6 py-2 bg-card border-b border-gray-100 shrink-0 gap-3">
                <div className="flex items-center gap-3">
                    <div className="flex flex-col">
                        <span className="text-xs font-medium text-muted-foreground leading-none whitespace-nowrap">
                            <span className="font-bold text-primary mr-1">{filteredCustomers.length}</span>
                            Result{filteredCustomers.length !== 1 ? 's' : ''} Returned
                        </span>
                    </div>

                    {selectedCustomerIds.length > 0 && (
                        <div className="flex items-center gap-2 px-3 py-1 bg-primary/10 rounded-lg border border-primary/20">
                            <span className="text-xs font-bold text-primary">
                                {selectedCustomerIds.length} selected
                            </span>
                            <button
                                type="button"
                                onClick={() => setSelectedCustomerIds([])}
                                className="text-xs text-muted-foreground hover:text-foreground underline cursor-pointer"
                            >
                                Clear
                            </button>
                            <button
                                type="button"
                                data-testid="bulk-delete-btn"
                                onClick={() => setIsBulkDeleteModalOpen(true)}
                                className="flex items-center gap-1.5 px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer ml-1 active:scale-95"
                                title="Delete selected customers"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete Selected ({selectedCustomerIds.length})
                            </button>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                        <div className="relative">
                            <button 
                                onClick={() => setIsSortMenuOpen(!isSortMenuOpen)}
                                className="flex items-center gap-2 px-3 py-1.5 hover:bg-muted rounded-md transition-colors group"
                            >
                                <ArrowUpDown className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                                <span className="text-sm">Sort: <span className="font-semibold text-foreground">{sortBy}</span></span>
                            </button>

                            <AnimatePresence>
                                {isSortMenuOpen && (
                                    <>
                                        <div className="fixed inset-0 z-40" onClick={() => setIsSortMenuOpen(false)} />
                                        <motion.div 
                                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                            className="absolute left-0 top-full mt-2 w-64 bg-card rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.1)] border border-gray-100 z-50 overflow-hidden"
                                        >
                                            <div className="p-2 space-y-0.5">
                                                <div className="px-3 py-2 text-[11px] font-bold text-foreground">Sort By</div>
                                                {sortOptions.map(option => (
                                                    <button
                                                        key={option}
                                                        onClick={() => {
                                                            setSortBy(option);
                                                            setIsSortMenuOpen(false);
                                                        }}
                                                        className={`w-full flex items-center justify-between px-3 py-2 text-[14px] rounded-lg transition-colors ${sortBy === option ? "bg-primary/10/50 text-primary font-medium" : "text-foreground/90 hover:bg-muted/50"}`}
                                                    >
                                                        {option}
                                                        {sortBy === option && <div className="w-1.5 h-1.5 bg-primary rounded-full" />}
                                                    </button>
                                                ))}
                                            </div>
                                            
                                            <div className="h-px bg-muted w-full" />
                                            
                                            <div className="p-2 space-y-0.5">
                                                <div className="px-3 py-2 text-[11px] font-bold text-foreground">Order</div>
                                                <button
                                                    onClick={() => {
                                                        setSortOrder('desc');
                                                        setIsSortMenuOpen(false);
                                                    }}
                                                    className={`w-full flex items-center justify-between px-3 py-2 text-[14px] rounded-lg transition-colors ${sortOrder === 'desc' ? "bg-primary/10/50 text-primary font-medium" : "text-foreground/90 hover:bg-muted/50"}`}
                                                >
                                                    Descending
                                                    {sortOrder === 'desc' && <motion.div layoutId="sortCheckmark"><Check className="w-4 h-4 text-primary" /></motion.div>}
                                                </button>
                                                <button
                                                    onClick={() => {
                                                        setSortOrder('asc');
                                                        setIsSortMenuOpen(false);
                                                    }}
                                                    className={`w-full flex items-center justify-between px-3 py-2 text-[14px] rounded-lg transition-colors ${sortOrder === 'asc' ? "bg-primary/10/50 text-primary font-medium" : "text-foreground/90 hover:bg-muted/50"}`}
                                                >
                                                    Ascending
                                                    {sortOrder === 'asc' && <motion.div layoutId="sortCheckmark"><Check className="w-4 h-4 text-primary" /></motion.div>}
                                                </button>
                                            </div>
                                        </motion.div>
                                    </>
                                )}
                            </AnimatePresence>
                        </div>
                        
                        <div className="relative">
                            <button 
                                onClick={() => setIsColumnsMenuOpen(!isColumnsMenuOpen)}
                                className="flex items-center gap-2 px-3 py-1.5 hover:bg-muted rounded-md transition-colors"
                            >
                                <Columns className="w-4 h-4 text-muted-foreground" />
                                <span className="text-sm font-medium">Columns</span>
                            </button>
                            
                            <AnimatePresence>
                                {isColumnsMenuOpen && (
                                    <>
                                        <div className="fixed inset-0 z-40" onClick={() => setIsColumnsMenuOpen(false)} />
                                        <motion.div 
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: 10 }}
                                            className="absolute right-0 top-full mt-2 w-56 bg-card rounded-xl shadow-xl border border-gray-100 z-50 p-2"
                                        >
                                            {[
                                                { key: 'address', label: 'Address' },
                                                { key: 'phone', label: 'Phone Number' },
                                                { key: 'email', label: 'Email' },
                                                { key: 'customerType', label: 'Customer Type' },
                                                { key: 'website', label: 'Website' },
                                                { key: 'createdAt', label: 'Date Created' },
                                                { key: 'hourlyRate', label: 'Hourly Rate' }
                                            ].map(({ key, label }) => (
                                                <button
                                                    key={key}
                                                    onClick={() => toggleColumn(key as any)}
                                                    className="w-full flex items-center gap-3 px-3 py-2 text-[14px] text-foreground/90 hover:bg-muted/50 rounded-lg transition-colors group"
                                                >
                                                    <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${visibleColumns[key as keyof typeof visibleColumns] ? 'bg-primary border-primary' : 'border-gray-300 group-hover:border-gray-400'}`}>
                                                        {visibleColumns[key as keyof typeof visibleColumns] && <Check className="w-3 h-3 text-white" />}
                                                    </div>
                                                    {label}
                                                </button>
                                            ))}
                                        </motion.div>
                                    </>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>

                    <div className="relative group">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 group-focus-within:text-primary/80 transition-colors" />
                            <input
                                type="text"
                                placeholder="Search customers..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="h-8 w-56 pl-9 pr-3 bg-muted/60 border border-border/70 rounded-lg text-xs text-foreground focus:bg-card focus:border-primary/80 focus:ring-2 focus:ring-primary/10 transition-all outline-none"
                            />
                        </div>
                    </div>
                </div>

            {/* Table Area - Industrial Grid Style */}
            <div className="flex-1 bg-transparent/50 p-4 max-w-full overflow-hidden">
                <div className="bg-card rounded-xl border border-border overflow-x-auto shadow-sm">
                    <table className="w-full border-collapse min-w-full">
                        <thead className="sticky top-0 z-10 bg-primary text-white">
                            <tr className="border-b border-primary/20">
                                <th className="w-10 px-3 py-2.5">
                                    <div className="flex items-center justify-center">
                                        <div 
                                            data-testid="select-all-customers-checkbox"
                                            onClick={toggleAllCustomers}
                                            data-hover-tooltip={selectedCustomerIds.length === filteredCustomers.length && filteredCustomers.length > 0 ? "Deselect all customers" : "Select all customers"}
                                            className={cn(
                                                "w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-colors relative",
                                                selectedCustomerIds.length === filteredCustomers.length && filteredCustomers.length > 0 
                                                    ? "bg-white border-white text-primary" 
                                                    : selectedCustomerIds.length > 0
                                                    ? "bg-white/30 border-white text-white"
                                                    : "border-white/50 hover:border-white bg-transparent"
                                            )}
                                            title={selectedCustomerIds.length === filteredCustomers.length && filteredCustomers.length > 0 ? "Deselect all" : "Select all"}
                                        >
                                            {selectedCustomerIds.length === filteredCustomers.length && filteredCustomers.length > 0 && (
                                                <Check className="w-3 h-3 stroke-[3]" />
                                            )}
                                            {selectedCustomerIds.length > 0 && selectedCustomerIds.length < filteredCustomers.length && (
                                                <div className="w-2 h-0.5 bg-white rounded-full" />
                                            )}
                                        </div>
                                    </div>
                                </th>
                                <th className="text-left px-3 py-2.5 text-[11px] font-semibold text-white/95 uppercase tracking-wide whitespace-nowrap">Name</th>
                                {visibleColumns.address && <th className="text-left px-3 py-2.5 text-[11px] font-semibold text-white/95 uppercase tracking-wide whitespace-nowrap">Address</th>}
                                {visibleColumns.phone && <th className="text-left px-3 py-2.5 text-[11px] font-semibold text-white/95 uppercase tracking-wide whitespace-nowrap">Phone Number</th>}
                                {visibleColumns.email && <th className="text-left px-3 py-2.5 text-[11px] font-semibold text-white/95 uppercase tracking-wide whitespace-nowrap">Email</th>}
                                {visibleColumns.customerType && <th className="text-left px-3 py-2.5 text-[11px] font-semibold text-white/95 uppercase tracking-wide whitespace-nowrap">Customer Type</th>}
                                {visibleColumns.website && <th className="text-left px-3 py-2.5 text-[11px] font-semibold text-white/95 uppercase tracking-wide whitespace-nowrap">Website</th>}
                                {visibleColumns.createdAt && (
                                    <th className="text-left px-3 py-2.5 text-[11px] font-semibold text-white/95 uppercase tracking-wide whitespace-nowrap">
                                        <div className="flex items-center gap-1.5">
                                            Date Created
                                            <ArrowUpDown className="w-3 h-3 text-white/70" />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.hourlyRate && <th className="text-left px-3 py-2.5 text-[11px] font-semibold text-white/95 uppercase tracking-wide whitespace-nowrap">Hourly Rate</th>}
                                <th className="w-10 px-3 py-2.5 text-right"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-[13px]">
                            {isLoading ? (
                                Array(5).fill(0).map((_, i) => (
                                    <tr key={i} className="animate-pulse">
                                        <td className="px-4 py-5 border-r border-slate-50"><div className="h-4 w-4 bg-muted rounded mx-auto" /></td>
                                        <td className="px-5 py-5 border-r border-slate-50"><div className="h-4 w-32 bg-muted rounded" /></td>
                                        {Object.values(visibleColumns).filter(v => v).map((_, idx) => (
                                            <td key={idx} className="px-5 py-5 border-r border-slate-50"><div className="h-4 w-40 bg-muted rounded" /></td>
                                        ))}
                                        <td className="px-4 py-5"></td>
                                    </tr>
                                ))
                            ) : filteredCustomers.length > 0 ? (
                                filteredCustomers.map((customer: any) => (
                                    <tr 
                                        key={customer.id} 
                                        onClick={() => setSelectedCustomer(customer)}
                                        className={cn(
                                            "hover:bg-transparent/50 transition-colors group cursor-pointer border-b border-slate-100 last:border-0 font-outfit",
                                            selectedCustomerIds.includes(customer.id) && "bg-primary/5"
                                        )}
                                    >
                                        <td className="px-3 py-2.5 border-r border-slate-100" onClick={(e) => e.stopPropagation()}>
                                            <div className="flex items-center justify-center">
                                                <div
                                                    data-testid={`select-customer-checkbox-${customer.id}`}
                                                    onClick={() => toggleCustomer(customer.id)}
                                                    data-hover-tooltip={selectedCustomerIds.includes(customer.id) ? `Deselect customer "${customer.name}"` : `Select customer "${customer.name}"`}
                                                    className={cn(
                                                        "w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-colors",
                                                        selectedCustomerIds.includes(customer.id)
                                                            ? "bg-primary border-primary text-white"
                                                            : "border-slate-300 hover:border-primary/80 bg-card"
                                                    )}
                                                    title={selectedCustomerIds.includes(customer.id) ? "Deselect" : "Select"}
                                                >
                                                    {selectedCustomerIds.includes(customer.id) && (
                                                        <Check className="w-3 h-3 stroke-[3]" />
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-3 py-2.5 font-semibold text-foreground border-r border-slate-100 max-w-[220px]">
                                            <span 
                                                data-hover-tooltip={`Customer: ${customer.name}${customer.type ? ` • Type: ${customer.type}` : ''}${customer.email ? ` • Email: ${customer.email}` : ''}${customer.phone ? ` • Tel: ${customer.phone}` : ''}`}
                                                className="cursor-pointer hover:text-primary transition-colors truncate block"
                                            >
                                                {customer.name}
                                            </span>
                                        </td>
                                        {visibleColumns.address && (
                                            <td className="px-3 py-2.5 text-muted-foreground border-r border-slate-100 max-w-[200px] truncate">
                                                <span 
                                                    data-hover-tooltip={customer.address ? `Billing / Facility Address: ${customer.address}` : "No address specified"}
                                                    className="cursor-pointer"
                                                >
                                                    {customer.address || '-'}
                                                </span>
                                            </td>
                                        )}
                                        {visibleColumns.phone && (
                                            <td className="px-3 py-2.5 text-muted-foreground border-r border-slate-100 whitespace-nowrap">
                                                <span 
                                                    data-hover-tooltip={customer.phone ? `Phone: ${customer.phone}` : "No phone number recorded"}
                                                    className="cursor-pointer"
                                                >
                                                    {customer.phone || '-'}
                                                </span>
                                            </td>
                                        )}
                                        {visibleColumns.email && (
                                            <td className="px-3 py-2.5 text-muted-foreground border-r border-slate-100 max-w-[200px] truncate">
                                                <span 
                                                    data-hover-tooltip={customer.email ? `Email: ${customer.email}` : "No email recorded"}
                                                    className="cursor-pointer"
                                                >
                                                    {customer.email || '-'}
                                                </span>
                                            </td>
                                        )}
                                        {visibleColumns.customerType && (
                                            <td className="px-3 py-2.5 text-muted-foreground border-r border-slate-100 whitespace-nowrap">
                                                <span 
                                                    data-hover-tooltip={customer.type ? `Classification: ${customer.type} account` : 'No type set'}
                                                    className="cursor-pointer"
                                                >
                                                    {customer.type || 'N/A'}
                                                </span>
                                            </td>
                                        )}
                                        {visibleColumns.website && (
                                            <td className="px-3 py-2.5 text-primary border-r border-slate-100 max-w-[180px] truncate hover:underline">
                                                <span 
                                                    data-hover-tooltip={customer.website ? `Website: ${customer.website}` : "No website on file"}
                                                    className="cursor-pointer"
                                                >
                                                    {customer.website || '-'}
                                                </span>
                                            </td>
                                        )}
                                        {visibleColumns.createdAt && (
                                            <td className="px-3 py-2.5 text-muted-foreground border-r border-slate-100 whitespace-nowrap">
                                                <span 
                                                    data-hover-tooltip={customer.createdAt ? `Account Enrolled: ${new Date(customer.createdAt).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })}` : "Enrollment date not recorded"}
                                                    className="cursor-pointer"
                                                >
                                                    {customer.createdAt ? new Date(customer.createdAt).toLocaleDateString('en-US', {
                                                        month: '2-digit', day: '2-digit', year: '2-digit'
                                                    }) + ' - ' + new Date(customer.createdAt).toLocaleTimeString('en-US', {
                                                        hour: '2-digit', minute: '2-digit', hour12: false
                                                    }) : '-'}
                                                </span>
                                            </td>
                                        )}
                                        {visibleColumns.hourlyRate && (
                                            <td className="px-3 py-2.5 text-muted-foreground border-r border-slate-100 whitespace-nowrap">
                                                <span 
                                                    data-hover-tooltip={customer.hourlyRate ? `Billed hourly rate: ${formatCurrency(customer.hourlyRate)}/hr` : "No hourly rate set"}
                                                    className="cursor-pointer"
                                                >
                                                    {customer.hourlyRate ? formatCurrency(customer.hourlyRate) : 'N/A'}
                                                </span>
                                            </td>
                                        )}
                                        <td className="px-4 py-4 text-right">
                                            <button className="p-2 text-slate-400 hover:text-foreground transition-colors opacity-0 group-hover:opacity-100">
                                                <MoreHorizontal className="w-5 h-5" />
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={10} className="py-24 text-center text-slate-400 bg-card">
                                        <div className="flex flex-col items-center gap-4 opacity-40">
                                            <UserSquare className="w-10 h-10" />
                                            <p className="text-[12px] font-bold">No Customer Dossiers Indexed</p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Floating Bulk Actions Dock */}
            <AnimatePresence>
                {selectedCustomerIds.length > 0 && (
                    <motion.div 
                        data-testid="bulk-actions-dock"
                        initial={{ opacity: 0, y: 50, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 50, scale: 0.95 }}
                        className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[200] flex items-center gap-4 px-6 py-3.5 bg-slate-900/95 backdrop-blur-md rounded-2xl shadow-2xl border border-white/10 text-white"
                    >
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse" />
                            <span className="text-[13px] font-semibold tracking-wide">
                                {selectedCustomerIds.length} CUSTOMER{selectedCustomerIds.length > 1 ? 'S' : ''} SELECTED
                            </span>
                        </div>

                        <div className="w-px h-6 bg-white/10" />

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
                            onClick={() => setSelectedCustomerIds([])}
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
                title="Delete Customers"
                message={`Are you sure you want to delete ${selectedCustomerIds.length} selected customer${selectedCustomerIds.length > 1 ? 's' : ''}? This action will archive them.`}
                confirmText={bulkDeleteMutation.isPending ? "Deleting..." : "Delete"}
                cancelText="Cancel"
                variant="danger"
                isLoading={bulkDeleteMutation.isPending}
            />

            {isCreateModalOpen && <CustomerModal onClose={() => setIsCreateModalOpen(false)} />}
            
            <AnimatePresence>
                {selectedCustomer && (
                    <CustomerInspector 
                        customer={customers.find((c: any) => c.id === selectedCustomer.id) || selectedCustomer} 
                        onClose={() => setSelectedCustomer(null)} 
                    />
                )}
            </AnimatePresence>
        </div>
    );
};
