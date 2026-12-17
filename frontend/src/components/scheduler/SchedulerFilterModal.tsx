import React, { useEffect, useState } from 'react';
import { X, Check } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useShifts } from '../../hooks/useShifts';

interface SchedulerFilterModalProps {
    isOpen: boolean;
    onClose: () => void;
    // Current state passed from parent
    filters: {
        woLocationFilter: string;
        woTeamFilter: string;
        woAssigneeFilter: string;
        woStatusFilter: string;
        woPriorityFilter: string;
        woCategoryFilter: string;
        woAssetFilter: string;
        woDueDateFilter: string;
        locationFilter: string;
        teamFilter: string;
        roleFilter: string;
        shiftFilter: string;
        includeDeactivated?: boolean;
    };
    onApply: (newFilters: any) => void;
    
    // Lookups
    locations: any[];
    teams: any[];
    users: any[];
    categories: any[];
    assets: any[];
}

export const SchedulerFilterModal: React.FC<SchedulerFilterModalProps> = ({
    isOpen,
    onClose,
    filters: initialFilters,
    onApply,
    locations,
    teams,
    users,
    categories,
    assets
}) => {
    const [localFilters, setLocalFilters] = useState(initialFilters);
    const { shifts } = useShifts();

    // Sync when opened
    useEffect(() => {
        if (isOpen) {
            setLocalFilters(initialFilters);
        }
    }, [isOpen, initialFilters]);

    if (!isOpen) return null;

    const handleApply = () => {
        onApply(localFilters);
        onClose();
    };

    const handleReset = () => {
        const resetState = {
            woLocationFilter: '',
            woTeamFilter: '',
            woAssigneeFilter: '',
            woStatusFilter: '',
            woPriorityFilter: '',
            woCategoryFilter: '',
            woAssetFilter: '',
            woDueDateFilter: '',
            locationFilter: '',
            teamFilter: '',
            roleFilter: '',
            shiftFilter: '',
            includeDeactivated: false,
        };
        setLocalFilters(resetState);
        onApply(resetState);
        onClose();
    };

    const handleChange = (key: keyof typeof localFilters, value: string) => {
        setLocalFilters(prev => ({ ...prev, [key]: value }));
    };

    return (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
            
            <div className="relative w-full max-w-4xl bg-white rounded-[24px] shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-in fade-in zoom-in duration-300">
                {/* Header */}
                <div className="px-8 py-6 flex items-center justify-between border-b border-gray-100">
                    <h2 className="text-[22px] font-semibold text-slate-800 tracking-tight">Filters</h2>
                    <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-8 flex flex-col md:flex-row gap-12">
                    
                    {/* Left Column: Work Orders */}
                    <div className="flex-1 space-y-6">
                        <div className="flex items-center gap-3 mb-8">
                            <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-500">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                            </div>
                            <h3 className="text-[18px] font-medium text-slate-800">Filter work orders</h3>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[14px] font-medium text-slate-700">Location</label>
                            <select 
                                value={localFilters.woLocationFilter} 
                                onChange={e => handleChange('woLocationFilter', e.target.value)}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] font-medium text-slate-600 focus:ring-2 focus:ring-primary/20 outline-none appearance-none"
                            >
                                <option value="">All Locations</option>
                                {locations?.map(l => (
                                    <option key={l.id} value={l.id}>{l.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[14px] font-medium text-slate-700">Assigned team</label>
                            <select 
                                value={localFilters.woTeamFilter} 
                                onChange={e => handleChange('woTeamFilter', e.target.value)}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] font-medium text-slate-600 focus:ring-2 focus:ring-primary/20 outline-none appearance-none"
                            >
                                <option value="">All Teams</option>
                                {teams?.map(t => (
                                    <option key={t.id} value={t.id}>{t.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[14px] font-medium text-slate-700">Assigned To</label>
                            <select 
                                value={localFilters.woAssigneeFilter} 
                                onChange={e => handleChange('woAssigneeFilter', e.target.value)}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] font-medium text-slate-600 focus:ring-2 focus:ring-primary/20 outline-none appearance-none"
                            >
                                <option value="">All Assignees</option>
                                {users?.map(u => (
                                    <option key={u.userOrgId} value={u.userOrgId}>{u.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[14px] font-medium text-slate-700">Status</label>
                            <select 
                                value={localFilters.woStatusFilter} 
                                onChange={e => handleChange('woStatusFilter', e.target.value)}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] font-medium text-slate-600 focus:ring-2 focus:ring-primary/20 outline-none appearance-none"
                            >
                                <option value="">All Statuses</option>
                                <option value="OPEN">Open</option>
                                <option value="IN_PROGRESS">In Progress</option>
                                <option value="ON_HOLD">On Hold</option>
                                <option value="COMPLETED">Completed</option>
                            </select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[14px] font-medium text-slate-700">Priority</label>
                            <select 
                                value={localFilters.woPriorityFilter} 
                                onChange={e => handleChange('woPriorityFilter', e.target.value)}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] font-medium text-slate-600 focus:ring-2 focus:ring-primary/20 outline-none appearance-none"
                            >
                                <option value="">All Priorities</option>
                                <option value="LOW">Low</option>
                                <option value="MEDIUM">Medium</option>
                                <option value="HIGH">High</option>
                                <option value="CRITICAL">Critical</option>
                            </select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[14px] font-medium text-slate-700">Category</label>
                            <select 
                                value={localFilters.woCategoryFilter} 
                                onChange={e => handleChange('woCategoryFilter', e.target.value)}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] font-medium text-slate-600 focus:ring-2 focus:ring-primary/20 outline-none appearance-none"
                            >
                                <option value="">All Categories</option>
                                {categories?.map(c => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[14px] font-medium text-slate-700">Asset</label>
                            <select 
                                value={localFilters.woAssetFilter} 
                                onChange={e => handleChange('woAssetFilter', e.target.value)}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] font-medium text-slate-600 focus:ring-2 focus:ring-primary/20 outline-none appearance-none"
                            >
                                <option value="">All Assets</option>
                                {assets?.map(a => (
                                    <option key={a.id} value={a.id}>{a.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[14px] font-medium text-slate-700">Due Date</label>
                            <select 
                                value={localFilters.woDueDateFilter} 
                                onChange={e => handleChange('woDueDateFilter', e.target.value)}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] font-medium text-slate-600 focus:ring-2 focus:ring-primary/20 outline-none appearance-none"
                            >
                                <option value="">Any Time</option>
                                <option value="Today">Today</option>
                                <option value="This Week">This Week</option>
                                <option value="This Month">This Month</option>
                                <option value="Overdue">Overdue</option>
                                <option value="Not Set">Not Set</option>
                            </select>
                        </div>
                    </div>

                    {/* Divider for Desktop */}
                    <div className="hidden md:block w-[1px] bg-gray-100" />

                    {/* Right Column: Team Members */}
                    <div className="flex-1 space-y-6">
                        <div className="flex items-center gap-3 mb-8">
                            <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-500">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                            </div>
                            <h3 className="text-[18px] font-medium text-slate-800">Filter team members</h3>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[14px] font-medium text-slate-700">Location</label>
                            <select 
                                value={localFilters.locationFilter} 
                                onChange={e => handleChange('locationFilter', e.target.value)}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] font-medium text-slate-600 focus:ring-2 focus:ring-primary/20 outline-none appearance-none"
                            >
                                <option value="">All Locations</option>
                                {locations?.map(l => (
                                    <option key={l.id} value={l.id}>{l.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[14px] font-medium text-slate-700">Team</label>
                            <select 
                                value={localFilters.teamFilter} 
                                onChange={e => handleChange('teamFilter', e.target.value)}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] font-medium text-slate-600 focus:ring-2 focus:ring-primary/20 outline-none appearance-none"
                            >
                                <option value="">All Teams</option>
                                {teams?.map(t => (
                                    <option key={t.id} value={t.id}>{t.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[14px] font-medium text-slate-700">Account Type</label>
                            <select 
                                value={localFilters.roleFilter} 
                                onChange={e => handleChange('roleFilter', e.target.value)}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] font-medium text-slate-600 focus:ring-2 focus:ring-primary/20 outline-none appearance-none"
                            >
                                <option value="">All Account Types</option>
                                <option value="ADMIN">Admin</option>
                                <option value="TECHNICIAN">Technician</option>
                                <option value="LIMITED_TECHNICIAN">Limited Technician</option>
                                <option value="VIEWER">Viewer</option>
                                <option value="REQUESTER">Requester</option>
                            </select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[14px] font-medium text-slate-700">Shift</label>
                            <select 
                                value={localFilters.shiftFilter} 
                                onChange={e => handleChange('shiftFilter', e.target.value)}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] font-medium text-slate-600 focus:ring-2 focus:ring-primary/20 outline-none appearance-none"
                            >
                                <option value="">All Shifts</option>
                                {shifts?.map(s => (
                                    <option key={s.id} value={s.id}>{s.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="pt-2">
                            <label 
                                className="flex items-center gap-3 cursor-pointer group select-none"
                                onClick={() => setLocalFilters(prev => ({ ...prev, includeDeactivated: !prev.includeDeactivated }))}
                            >
                                <div className={cn(
                                    "w-4 h-4 rounded-[4px] border flex items-center justify-center transition-colors",
                                    localFilters.includeDeactivated ? "bg-primary border-primary text-white" : "border-slate-300 bg-white group-hover:border-primary/80"
                                )}>
                                    {localFilters.includeDeactivated && <Check className="w-3 h-3 stroke-[3.5px]" />}
                                </div>
                                <span className="text-[13px] font-medium text-slate-700">Include deactivated team members</span>
                            </label>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="p-6 border-t border-gray-100 flex items-center justify-between">
                    <button 
                        onClick={handleReset}
                        className="px-6 py-2.5 text-[14px] font-medium text-slate-400 hover:text-slate-600 transition-colors"
                    >
                        Reset Filters
                    </button>
                    <button 
                        onClick={handleApply}
                        className="px-8 py-3 bg-indigo-600 text-white rounded-xl text-[15px] font-medium shadow-md shadow-indigo-600/20 hover:bg-indigo-700 transition-all active:scale-95"
                    >
                        Save & Close
                    </button>
                </div>
            </div>
        </div>
    );
};
