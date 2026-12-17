import { useState, useEffect } from 'react';
import { X, Plus, ChevronDown, Trash2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'framer-motion';

interface WorkOrderFiltersModalProps {
    isOpen: boolean;
    onClose: () => void;
    onApply: (filters: any) => void;
    activeFilters: any;
}

const ALL_FIELDS = [
    { id: 'search', label: 'WO #' },
    { id: 'title', label: 'Work Order Title' },
    { id: 'dueDate', label: 'Due Date' },
    { id: 'startDate', label: 'Start Date' },
    { id: 'priority', label: 'Priority' },
    { id: 'category', label: 'Category' },
    { id: 'location', label: 'Location' },
    { id: 'asset', label: 'Asset' },
    { id: 'parts', label: 'Parts' },
    { id: 'files', label: 'Files' },
    { id: 'assignedTo', label: 'Assigned To' },
    { id: 'additionalWorkers', label: 'Additional Workers' },
    { id: 'createdBy', label: 'Created By' },
    { id: 'completedBy', label: 'Completed By' },
    { id: 'team', label: 'Team' },
    { id: 'requestedBy', label: 'Requested By' },
    { id: 'dateCreated', label: 'Date Created' },
    { id: 'lastUpdated', label: 'Last Updated' },
    { id: 'dateCompleted', label: 'Date Completed' },
    { id: 'reactiveRepeating', label: 'Reactive or Repeating' },
    { id: 'bookmarked', label: 'Bookmarked' },
    { id: 'archived', label: 'Archived' },
    { id: 'status', label: 'Status' },
];

export const WorkOrderFiltersModal: React.FC<WorkOrderFiltersModalProps> = ({
    isOpen,
    onClose,
    onApply,
    activeFilters
}) => {
    const [visibleFields, setVisibleFields] = useState<string[]>([]);
    const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
    const [localFilters, setLocalFilters] = useState<any>(activeFilters || {});

    // State for custom multi-select dropdowns
    const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen) {
            setLocalFilters(activeFilters || {});
            const initialFields = [];
            if (activeFilters.hideArchived !== undefined) initialFields.push('archived');
            if (activeFilters.activeStatuses?.length) initialFields.push('status');
            if (activeFilters.selectedPriorities?.length) initialFields.push('priority');
            if (activeFilters.selectedLocationIds?.length) initialFields.push('location');
            if (activeFilters.selectedAssetIds?.length) initialFields.push('asset');
            if (activeFilters.selectedAssignees?.length) initialFields.push('assignedTo');
            if (activeFilters.selectedTeams?.length) initialFields.push('team');
            if (activeFilters.bookmarked !== undefined) initialFields.push('bookmarked');
            if (activeFilters.parts !== undefined) initialFields.push('parts');
            if (activeFilters.files !== undefined) initialFields.push('files');
            // Add defaults if empty to match screenshot
            if (initialFields.length === 0) {
                initialFields.push('archived', 'status');
            }
            setVisibleFields([...new Set(initialFields)]);
        }
    }, [isOpen, activeFilters]);

    if (!isOpen) return null;

    const handleApply = () => {
        onApply(localFilters);
        onClose();
    };

    const addField = (id: string) => {
        if (!visibleFields.includes(id)) {
            setVisibleFields(prev => [...prev, id]);
        }
        setIsAddMenuOpen(false);
    };

    const removeField = (id: string) => {
        setVisibleFields(prev => prev.filter(f => f !== id));
        const newFilters = { ...localFilters };
        
        // Clear the data for this field
        if (id === 'archived') delete newFilters.hideArchived;
        if (id === 'status') delete newFilters.activeStatuses;
        if (id === 'priority') delete newFilters.selectedPriorities;
        if (id === 'location') delete newFilters.selectedLocationIds;
        if (id === 'asset') delete newFilters.selectedAssetIds;
        if (id === 'assignedTo') delete newFilters.selectedAssignees;
        if (id === 'team') delete newFilters.selectedTeams;
        if (id === 'bookmarked') delete newFilters.bookmarked;
        if (id === 'parts') delete newFilters.parts;
        if (id === 'files') delete newFilters.files;
        if (id === 'search') delete newFilters.searchWO;
        if (id === 'title') delete newFilters.searchTitle;
        if (id === 'dateCreated') { delete newFilters.createdAtStart; delete newFilters.createdAtEnd; }
        
        setLocalFilters(newFilters);
    };

    const updateFilter = (key: string, value: any) => {
        setLocalFilters((prev: any) => ({ ...prev, [key]: value }));
    };

    const toggleArrayFilter = (key: string, value: string) => {
        setLocalFilters((prev: any) => {
            const arr = prev[key] || [];
            if (arr.includes(value)) return { ...prev, [key]: arr.filter((x: string) => x !== value) };
            return { ...prev, [key]: [...arr, value] };
        });
    };

    const renderFieldControl = (fieldId: string) => {
        switch (fieldId) {
            case 'archived':
                return (
                    <select 
                        value={localFilters.hideArchived !== false ? 'hide' : 'show'} 
                        onChange={e => updateFilter('hideArchived', e.target.value === 'hide')}
                        className="w-full h-10 border border-gray-200 rounded-lg px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    >
                        <option value="hide">Hide Archived</option>
                        <option value="show">Show Archived</option>
                    </select>
                );
            case 'status':
                const statuses = ['Open', 'In Progress', 'On Hold', 'Complete'];
                const activeStatuses = localFilters.activeStatuses || [];
                return (
                    <div className="relative">
                        <div 
                            className="w-full min-h-10 border border-gray-200 rounded-lg px-2 py-1.5 flex flex-wrap gap-1 items-center cursor-pointer bg-white"
                            onClick={() => setOpenDropdownId(openDropdownId === 'status' ? null : 'status')}
                        >
                            {activeStatuses.length === 0 && <span className="text-gray-400 text-sm px-2">Select Statuses...</span>}
                            {activeStatuses.map((s: string) => (
                                <span key={s} className="bg-blue-50 text-blue-700 text-[13px] font-medium px-2 py-1 rounded flex items-center gap-1 border border-blue-100">
                                    {s}
                                    <X 
                                        className="w-3 h-3 hover:text-blue-900 cursor-pointer" 
                                        onClick={(e) => { e.stopPropagation(); toggleArrayFilter('activeStatuses', s); }}
                                    />
                                </span>
                            ))}
                            <ChevronDown className="w-4 h-4 ml-auto text-gray-400 mr-2" />
                        </div>
                        
                        {openDropdownId === 'status' && (
                            <>
                                <div className="fixed inset-0 z-40" onClick={() => setOpenDropdownId(null)} />
                                <div className="absolute top-full left-0 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg z-50 py-2">
                                    {statuses.map(s => (
                                        <label key={s} className="flex items-center px-4 py-2 hover:bg-gray-50 cursor-pointer">
                                            <input 
                                                type="checkbox" 
                                                checked={activeStatuses.includes(s)}
                                                onChange={() => toggleArrayFilter('activeStatuses', s)}
                                                className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 mr-3"
                                            />
                                            <span className="text-sm text-gray-700">{s}</span>
                                        </label>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>
                );
            case 'priority':
                const priorities = ['High', 'Medium', 'Low', 'None'];
                const activePriorities = localFilters.selectedPriorities || [];
                return (
                    <div className="relative">
                        <div 
                            className="w-full min-h-10 border border-gray-200 rounded-lg px-2 py-1.5 flex flex-wrap gap-1 items-center cursor-pointer bg-white"
                            onClick={() => setOpenDropdownId(openDropdownId === 'priority' ? null : 'priority')}
                        >
                            {activePriorities.length === 0 && <span className="text-gray-400 text-sm px-2">Select Priorities...</span>}
                            {activePriorities.map((p: string) => (
                                <span key={p} className="bg-blue-50 text-blue-700 text-[13px] font-medium px-2 py-1 rounded flex items-center gap-1 border border-blue-100">
                                    {p}
                                    <X 
                                        className="w-3 h-3 hover:text-blue-900 cursor-pointer" 
                                        onClick={(e) => { e.stopPropagation(); toggleArrayFilter('selectedPriorities', p); }}
                                    />
                                </span>
                            ))}
                            <ChevronDown className="w-4 h-4 ml-auto text-gray-400 mr-2" />
                        </div>
                        {openDropdownId === 'priority' && (
                            <>
                                <div className="fixed inset-0 z-40" onClick={() => setOpenDropdownId(null)} />
                                <div className="absolute top-full left-0 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg z-50 py-2">
                                    {priorities.map(p => (
                                        <label key={p} className="flex items-center px-4 py-2 hover:bg-gray-50 cursor-pointer">
                                            <input 
                                                type="checkbox" 
                                                checked={activePriorities.includes(p)}
                                                onChange={() => toggleArrayFilter('selectedPriorities', p)}
                                                className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 mr-3"
                                            />
                                            <span className="text-sm text-gray-700">{p}</span>
                                        </label>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>
                );
            case 'parts':
            case 'files':
            case 'bookmarked':
                return (
                    <select 
                        value={localFilters[fieldId] !== undefined ? String(localFilters[fieldId]) : ''} 
                        onChange={e => updateFilter(fieldId, e.target.value === '' ? undefined : e.target.value === 'true')}
                        className="w-full h-10 border border-gray-200 rounded-lg px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    >
                        <option value="">Any</option>
                        <option value="true">Yes</option>
                        <option value="false">No</option>
                    </select>
                );
            case 'dateCreated':
            case 'dueDate':
            case 'startDate':
            case 'dateCompleted':
            case 'lastUpdated':
                const prefix = fieldId === 'dateCreated' ? 'createdAt' : fieldId === 'dateCompleted' ? 'completedAt' : fieldId === 'lastUpdated' ? 'updatedAt' : fieldId;
                return (
                    <div className="flex items-center gap-2">
                        <input 
                            type="date" 
                            value={localFilters[`${prefix}Start`] || ''} 
                            onChange={e => updateFilter(`${prefix}Start`, e.target.value)}
                            className="flex-1 h-10 border border-gray-200 rounded-lg px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                        <span className="text-gray-400">to</span>
                        <input 
                            type="date" 
                            value={localFilters[`${prefix}End`] || ''} 
                            onChange={e => updateFilter(`${prefix}End`, e.target.value)}
                            className="flex-1 h-10 border border-gray-200 rounded-lg px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                    </div>
                );
            case 'search':
            case 'title':
            case 'category':
                return (
                    <input 
                        type="text" 
                        placeholder={`Enter ${ALL_FIELDS.find(f => f.id === fieldId)?.label}...`}
                        value={localFilters[fieldId] || ''} 
                        onChange={e => updateFilter(fieldId, e.target.value)}
                        className="w-full h-10 border border-gray-200 rounded-lg px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                );
            case 'reactiveRepeating':
                return (
                    <select 
                        value={localFilters.maintenanceType || ''} 
                        onChange={e => updateFilter('maintenanceType', e.target.value)}
                        className="w-full h-10 border border-gray-200 rounded-lg px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    >
                        <option value="">Any</option>
                        <option value="REACTIVE">Reactive</option>
                        <option value="PREVENTATIVE">Repeating / PM</option>
                    </select>
                );
            default:
                return (
                    <input 
                        type="text" 
                        placeholder={`Search ${ALL_FIELDS.find(f => f.id === fieldId)?.label} IDs (comma separated)...`}
                        value={localFilters[fieldId] || ''} 
                        onChange={e => updateFilter(fieldId, e.target.value)}
                        className="w-full h-10 border border-gray-200 rounded-lg px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                );
        }
    };

    return (
        <AnimatePresence>
            <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
                <motion.div
                    initial={{ opacity: 0, scale: 0.98, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98, y: 10 }}
                    transition={{ duration: 0.2 }}
                    className="bg-white w-full max-w-[600px] rounded-xl shadow-2xl flex flex-col overflow-hidden"
                >
                    {/* Header */}
                    <div className="px-6 py-4 flex items-center justify-between border-b border-gray-100">
                        <h2 className="text-[20px] font-semibold text-gray-800 tracking-tight">Filters</h2>
                        <button 
                            onClick={onClose}
                            className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Content */}
                    <div className="min-h-[300px] max-h-[60vh] overflow-y-auto flex flex-col p-6 space-y-5 custom-scrollbar bg-gray-50/50">
                        {visibleFields.map((fieldId) => {
                            const field = ALL_FIELDS.find(f => f.id === fieldId);
                            if (!field) return null;
                            return (
                                <div key={fieldId} className="space-y-1.5 group">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[13px] font-medium text-gray-700">{field.label}</label>
                                        <button 
                                            onClick={() => removeField(fieldId)}
                                            className="text-[12px] font-medium text-gray-400 hover:text-red-500 transition-colors flex items-center gap-1 opacity-0 group-hover:opacity-100"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            Remove
                                        </button>
                                    </div>
                                    {renderFieldControl(fieldId)}
                                </div>
                            );
                        })}
                        
                        {visibleFields.length === 0 && (
                            <div className="flex-1 flex flex-col items-center justify-center text-gray-400 py-10">
                                <p className="text-sm">No filters applied.</p>
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between bg-white">
                        <div className="relative">
                            <button 
                                onClick={() => setIsAddMenuOpen(!isAddMenuOpen)}
                                className="flex items-center gap-2 text-blue-600 hover:text-blue-700 font-medium text-[15px] px-2 py-1 rounded-lg hover:bg-blue-50 transition-colors"
                            >
                                <Plus className="w-4 h-4" />
                                Add Filter
                                <ChevronDown className={cn("w-4 h-4 transition-transform", isAddMenuOpen && "rotate-180")} />
                            </button>

                            <AnimatePresence>
                                {isAddMenuOpen && (
                                    <>
                                        <div className="fixed inset-0 z-40" onClick={() => setIsAddMenuOpen(false)} />
                                        <motion.div 
                                            initial={{ opacity: 0, y: -5, scale: 0.95 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: -5, scale: 0.95 }}
                                            transition={{ duration: 0.15 }}
                                            className="absolute bottom-full left-0 mb-2 w-64 bg-white border border-gray-200 rounded-lg shadow-xl z-50 py-2 max-h-[300px] overflow-y-auto custom-scrollbar"
                                        >
                                            {ALL_FIELDS.map(f => {
                                                const isActive = visibleFields.includes(f.id);
                                                return (
                                                <button
                                                    key={f.id}
                                                    onClick={() => addField(f.id)}
                                                    disabled={isActive}
                                                    className={cn(
                                                        "w-full text-left px-4 py-2 text-[14px] transition-colors flex items-center justify-between",
                                                        isActive ? "text-gray-300 cursor-not-allowed" : "text-gray-700 hover:bg-gray-50"
                                                    )}
                                                >
                                                    {f.label}
                                                </button>
                                                );
                                            })}
                                        </motion.div>
                                    </>
                                )}
                            </AnimatePresence>
                        </div>
                        
                        <div className="flex items-center gap-3">
                            <button 
                                onClick={onClose}
                                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium text-sm hover:bg-gray-50 transition-colors"
                            >
                                Cancel
                            </button>
                            <button 
                                onClick={handleApply}
                                className="px-6 py-2 bg-blue-600 rounded-lg text-white font-medium text-sm hover:bg-blue-700 transition-colors shadow-sm"
                            >
                                Apply
                            </button>
                        </div>
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>
    );
};
