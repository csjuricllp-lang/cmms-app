import React, { useState, useMemo } from 'react';
import { Search, Check, Users, Clock, ShieldCheck } from 'lucide-react';
import { cn } from '../lib/utils';
import { useUsers, useVendors, useCustomers } from '../hooks/useData';
import { getTechnicianShiftStatus } from '../utils/shiftUtils';

export type AssigneeCategory = 'ALL' | 'INTERNAL' | 'PROVIDERS' | 'CUSTOMERS';

export interface AssigneeOption {
    id: string;
    name: string;
    type: 'INTERNAL' | 'PROVIDER' | 'CUSTOMER';
    roleOrCompany?: string;
    email?: string;
    avatarLetter: string;
    avatarColor: string;
    raw: any;
}

interface AssigneePickerProps {
    isOpen: boolean;
    onClose: () => void;
    isMulti?: boolean;
    selectedId?: string | null;
    selectedIds?: string[];
    onSelectSingle?: (option: AssigneeOption | null) => void;
    onToggleMulti?: (option: AssigneeOption) => void;
    excludeId?: string | null;
    showUnassigned?: boolean;
    targetDate?: Date | string | null;
}

export const AssigneePicker: React.FC<AssigneePickerProps> = ({
    isOpen,
    onClose,
    isMulti = false,
    selectedId,
    selectedIds = [],
    onSelectSingle,
    onToggleMulti,
    excludeId,
    showUnassigned = true,
    targetDate,
}) => {
    const [activeTab, setActiveTab] = useState<AssigneeCategory>('ALL');
    const [searchQuery, setSearchQuery] = useState('');

    const { data: usersRes = [] } = useUsers();
    const { data: vendorsRes = [] } = useVendors();
    const { data: customersRes = [] } = useCustomers();

    const users = Array.isArray(usersRes) ? usersRes : (usersRes as any)?.items || [];
    const vendors = Array.isArray(vendorsRes) ? vendorsRes : (vendorsRes as any)?.items || [];
    const customers = Array.isArray(customersRes) ? customersRes : (customersRes as any)?.items || [];

    // Map internal users
    const internalOptions: AssigneeOption[] = useMemo(() => {
        return users.map((u: any) => ({
            id: u.userOrgId || u.id,
            name: u.name || 'Unnamed User',
            type: 'INTERNAL',
            roleOrCompany: u.roleName || u.role?.name || 'Administrator',
            email: u.email,
            avatarLetter: (u.name || 'U')[0].toUpperCase(),
            avatarColor: 'bg-emerald-600',
            raw: u,
        }));
    }, [users]);

    // Map providers / vendors
    const providerOptions: AssigneeOption[] = useMemo(() => {
        return vendors.map((v: any) => {
            const displayName = v.contactName || v.name || 'Vendor';
            const companyName = v.contactName && v.contactName !== v.name ? v.name : (v.type || '');
            return {
                id: v.id,
                name: displayName,
                type: 'PROVIDER',
                roleOrCompany: companyName,
                email: v.email,
                avatarLetter: (displayName || 'P')[0].toUpperCase(),
                avatarColor: 'bg-purple-700',
                raw: v,
            };
        });
    }, [vendors]);

    // Map customers
    const customerOptions: AssigneeOption[] = useMemo(() => {
        return customers.map((c: any) => ({
            id: c.id,
            name: c.name || 'Customer',
            type: 'CUSTOMER',
            roleOrCompany: c.phone || c.email || '',
            email: c.email,
            avatarLetter: (c.name || 'C')[0].toUpperCase(),
            avatarColor: 'bg-rose-700',
            raw: c,
        }));
    }, [customers]);

    // Filter by search query
    const filterList = (list: AssigneeOption[]) => {
        if (!searchQuery.trim()) return list;
        const q = searchQuery.toLowerCase();
        return list.filter(item => 
            item.name.toLowerCase().includes(q) ||
            (item.roleOrCompany && item.roleOrCompany.toLowerCase().includes(q)) ||
            (item.email && item.email.toLowerCase().includes(q))
        );
    };

    const filteredInternal = useMemo(() => {
        const list = filterList(internalOptions).filter(u => u.id !== excludeId);
        // Technicians on duty float to the top
        return list.sort((a, b) => {
            const aShift = getTechnicianShiftStatus(a.raw, targetDate);
            const bShift = getTechnicianShiftStatus(b.raw, targetDate);
            if (aShift.isOnShift && !bShift.isOnShift) return -1;
            if (!aShift.isOnShift && bShift.isOnShift) return 1;
            return a.name.localeCompare(b.name);
        });
    }, [internalOptions, searchQuery, excludeId, targetDate]);

    const filteredProviders = useMemo(() => filterList(providerOptions).filter(p => p.id !== excludeId), [providerOptions, searchQuery, excludeId]);
    const filteredCustomers = useMemo(() => filterList(customerOptions).filter(c => c.id !== excludeId), [customerOptions, searchQuery, excludeId]);

    const onDutyCount = useMemo(() => {
        return internalOptions.filter(u => {
            const st = getTechnicianShiftStatus(u.raw, targetDate);
            return st.hasShift && st.isOnShift;
        }).length;
    }, [internalOptions, targetDate]);

    if (!isOpen) return null;

    const renderOptionRow = (option: AssigneeOption) => {
        const isSelected = isMulti 
            ? selectedIds.includes(option.id)
            : selectedId === option.id;

        return (
            <div
                key={option.id}
                onClick={() => {
                    if (isMulti) {
                        onToggleMulti?.(option);
                    } else {
                        onSelectSingle?.(option);
                        onClose();
                    }
                }}
                className={cn(
                    "w-full px-4 py-2.5 flex items-center gap-3 transition-colors cursor-pointer select-none",
                    isSelected ? "bg-blue-50/70" : "hover:bg-slate-50"
                )}
            >
                {/* Checkbox (Multi) or Radio (Single) */}
                {isMulti ? (
                    <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}} // Handled by container onClick
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer pointer-events-none"
                    />
                ) : null}

                {/* Avatar */}
                <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-black text-white shrink-0 shadow-sm", option.avatarColor)}>
                    {option.avatarLetter}
                </div>

                {/* Name & Badges */}
                <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="text-[13.5px] font-bold text-slate-800 truncate">
                        {option.name}
                    </span>

                    {option.type === 'INTERNAL' && option.roleOrCompany && (
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full text-[11px] font-medium shrink-0">
                            {option.roleOrCompany}
                        </span>
                    )}

                    {/* Live Shift Availability Badge */}
                    {option.type === 'INTERNAL' && (() => {
                        const shiftStatus = getTechnicianShiftStatus(option.raw, targetDate);
                        if (!shiftStatus.hasShift) {
                            return (
                                <span className="px-2 py-0.5 bg-slate-100 text-slate-500 rounded-full text-[10px] font-medium shrink-0">
                                    Flexible
                                </span>
                            );
                        }
                        if (shiftStatus.isOnShift) {
                            return (
                                <span 
                                    className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200/80 rounded-full text-[10px] font-bold flex items-center gap-1 shrink-0 shadow-2xs"
                                    title={shiftStatus.reason}
                                >
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    <span>On Shift ({shiftStatus.shiftTime})</span>
                                </span>
                            );
                        }
                        return (
                            <span 
                                className="px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200/80 rounded-full text-[10px] font-bold flex items-center gap-1 shrink-0"
                                title={shiftStatus.reason}
                            >
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                                <span>Off Shift ({shiftStatus.shiftTime})</span>
                            </span>
                        );
                    })()}

                    {option.type === 'PROVIDER' && (
                        <>
                            <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-[11px] font-semibold shrink-0">
                                Provider
                            </span>
                            {option.roleOrCompany && (
                                <span className="text-[12px] font-medium text-slate-400 truncate">
                                    {option.roleOrCompany}
                                </span>
                            )}
                        </>
                    )}

                    {option.type === 'CUSTOMER' && (
                        <span className="px-2 py-0.5 bg-rose-50 text-rose-700 rounded-full text-[11px] font-semibold shrink-0">
                            Customer
                        </span>
                    )}
                </div>

                {!isMulti && isSelected && (
                    <Check className="w-4 h-4 text-blue-600 shrink-0 ml-auto" />
                )}
            </div>
        );
    };

    return (
        <div 
            onClick={(e) => e.stopPropagation()} 
            className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl z-[70] border border-slate-200/90 overflow-hidden flex flex-col animate-in fade-in slide-in-from-top-1 duration-150 font-outfit"
            style={{ maxHeight: '380px' }}
        >
            {/* Header Tabs: All | Internal | Providers | Customers */}
            <div className="flex items-center gap-1.5 p-3 pb-2 border-b border-slate-100 bg-white">
                <button
                    type="button"
                    onClick={() => setActiveTab('ALL')}
                    className={cn(
                        "px-3 py-1 rounded-lg text-[12.5px] font-bold transition-all",
                        activeTab === 'ALL'
                            ? "bg-blue-600 text-white shadow-sm"
                            : "bg-white text-slate-600 hover:bg-slate-50 border border-slate-200/80"
                    )}
                >
                    All
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('INTERNAL')}
                    className={cn(
                        "px-3 py-1 rounded-lg text-[12.5px] font-bold transition-all flex items-center gap-1.5",
                        activeTab === 'INTERNAL'
                            ? "bg-blue-600 text-white shadow-sm"
                            : "bg-white text-slate-600 hover:bg-slate-50 border border-slate-200/80"
                    )}
                >
                    <span>Internal</span>
                    {onDutyCount > 0 && (
                        <span className={cn(
                            "px-1.5 py-0.2 rounded-full text-[10px] font-black",
                            activeTab === 'INTERNAL' ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-700"
                        )}>
                            {onDutyCount} on duty
                        </span>
                    )}
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('PROVIDERS')}
                    className={cn(
                        "px-3 py-1 rounded-lg text-[12.5px] font-bold transition-all",
                        activeTab === 'PROVIDERS'
                            ? "bg-blue-600 text-white shadow-sm"
                            : "bg-white text-slate-600 hover:bg-slate-50 border border-slate-200/80"
                    )}
                >
                    Providers
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('CUSTOMERS')}
                    className={cn(
                        "px-3 py-1 rounded-lg text-[12.5px] font-bold transition-all",
                        activeTab === 'CUSTOMERS'
                            ? "bg-blue-600 text-white shadow-sm"
                            : "bg-white text-slate-600 hover:bg-slate-50 border border-slate-200/80"
                    )}
                >
                    Customers
                </button>
            </div>

            {/* Search Input */}
            <div className="px-3 py-2 border-b border-slate-100 bg-white">
                <div className="relative flex items-center">
                    <Search className="absolute left-3 w-4 h-4 text-slate-400" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search"
                        className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[13px] font-medium text-slate-800 placeholder-slate-400 outline-none focus:bg-white focus:border-blue-500 transition-all"
                    />
                </div>
            </div>

            {/* Scrollable Grouped Content */}
            <div className="flex-1 overflow-y-auto py-1 divide-y divide-slate-100">
                {/* Unassigned Option (Single Select Only) */}
                {!isMulti && showUnassigned && (!searchQuery || 'unassigned'.includes(searchQuery.toLowerCase())) && (
                    <div
                        onClick={() => {
                            onSelectSingle?.(null);
                            onClose();
                        }}
                        className={cn(
                            "w-full px-4 py-2.5 flex items-center gap-3 transition-colors cursor-pointer select-none",
                            !selectedId || selectedId === 'unassigned' ? "bg-blue-50/70" : "hover:bg-slate-50"
                        )}
                    >
                        <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-500 flex items-center justify-center text-[12px] font-black shrink-0">
                            U
                        </div>
                        <span className="text-[13.5px] font-bold text-slate-600 flex-1">Unassigned</span>
                        {(!selectedId || selectedId === 'unassigned') && (
                            <Check className="w-4 h-4 text-blue-600 shrink-0" />
                        )}
                    </div>
                )}

                {/* Section: INTERNAL */}
                {(activeTab === 'ALL' || activeTab === 'INTERNAL') && filteredInternal.length > 0 && (
                    <div>
                        <div className="text-[11px] font-black text-slate-400 uppercase tracking-wider px-4 pt-2.5 pb-1">
                            Internal
                        </div>
                        {filteredInternal.map(renderOptionRow)}
                    </div>
                )}

                {/* Section: PROVIDERS */}
                {(activeTab === 'ALL' || activeTab === 'PROVIDERS') && filteredProviders.length > 0 && (
                    <div>
                        <div className="text-[11px] font-black text-slate-400 uppercase tracking-wider px-4 pt-2.5 pb-1">
                            Providers
                        </div>
                        {filteredProviders.map(renderOptionRow)}
                    </div>
                )}

                {/* Section: CUSTOMERS */}
                {(activeTab === 'ALL' || activeTab === 'CUSTOMERS') && filteredCustomers.length > 0 && (
                    <div>
                        <div className="text-[11px] font-black text-slate-400 uppercase tracking-wider px-4 pt-2.5 pb-1">
                            Customers
                        </div>
                        {filteredCustomers.map(renderOptionRow)}
                    </div>
                )}

                {/* Empty State */}
                {filteredInternal.length === 0 && filteredProviders.length === 0 && filteredCustomers.length === 0 && (
                    <div className="py-8 text-center text-slate-400 text-[13px] font-medium">
                        No assignees found matching "{searchQuery}"
                    </div>
                )}
            </div>
        </div>
    );
};
