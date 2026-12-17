import { useState } from 'react';
import { 
    Search, MoreHorizontal, Filter, 
    Tag, ChevronDown, ListChecks, 
    CheckSquare, Check, Trash2, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useChecklists, useBulkDeleteChecklists } from '../hooks/useData';
import { CreateChecklistModal } from '../components/CreateChecklistModal';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { MobileChecklists } from './MobileChecklists';
import { TemplateLibrary } from './Checklists/components/TemplateLibrary';

type Tab = 'your' | 'library';

export const ChecklistsPage = () => {
    const [activeTab, setActiveTab] = useState<Tab>('your');
    const [searchTerm, setSearchTerm] = useState('');
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [selectedChecklistIds, setSelectedChecklistIds] = useState<string[]>([]);
    const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
    
    const { data: checklists, isLoading } = useChecklists();
    const bulkDeleteMutation = useBulkDeleteChecklists();

    const filteredChecklists = (checklists || []).filter((c: any) =>
        (c.title || c.name || '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    const toggleChecklist = (id: string) => {
        setSelectedChecklistIds(prev => 
            prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
        );
    };

    const toggleAllChecklists = () => {
        if (selectedChecklistIds.length === filteredChecklists.length && filteredChecklists.length > 0) {
            setSelectedChecklistIds([]);
        } else {
            setSelectedChecklistIds(filteredChecklists.map((c: any) => c.id));
        }
    };

    const handleBulkDelete = async () => {
        if (selectedChecklistIds.length === 0) return;
        try {
            await bulkDeleteMutation.mutateAsync(selectedChecklistIds);
            setSelectedChecklistIds([]);
            setIsBulkDeleteModalOpen(false);
        } catch (error) {
            console.error('Failed to bulk delete checklists:', error);
        }
    };

    const handleResetFilters = () => {
        setSearchTerm('');
        setSelectedChecklistIds([]);
        toast.success('Filters reset to procedural defaults');
    };

    const isMobile = useMediaQuery('(max-width: 768px)');
    if (isMobile) return <MobileChecklists />;

    return (
        <div className="flex flex-col h-full bg-transparent relative overflow-hidden">
            {/* Page Header */}
            <div className="flex items-center justify-between px-4 md:px-6 h-12 border-b border-gray-100 bg-card z-20 shrink-0">
                <div className="flex items-center gap-6 h-full">
                    <h1 className="text-[18px] font-semibold text-primary tracking-tight whitespace-nowrap">Checklists</h1>
                    <div className="flex items-center gap-5 h-full">
                        <button 
                            onClick={() => setActiveTab('your')}
                            className={cn(
                                "text-[13px] font-bold h-full flex items-center transition-all relative whitespace-nowrap",
                                activeTab === 'your' ? "text-primary after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-primary" : "text-gray-400 hover:text-gray-600"
                            )}
                        >
                            Your Checklists
                        </button>
                        <button 
                            onClick={() => setActiveTab('library')}
                            className={cn(
                                "text-[13px] font-bold h-full flex items-center transition-all relative whitespace-nowrap",
                                activeTab === 'library' ? "text-primary after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-primary" : "text-gray-400 hover:text-gray-600"
                            )}
                        >
                            Template Library
                        </button>
                    </div>
                </div>
                {activeTab === 'your' && (
                    <div className="flex items-center gap-2 shrink-0">
                        <button 
                            onClick={() => setIsCreateModalOpen(true)}
                            className="flex items-center gap-1.5 h-8 px-3 bg-primary hover:bg-primary/90 text-white rounded-lg text-xs font-bold transition-all shadow-sm active:scale-95 whitespace-nowrap"
                        >
                            Add Checklist
                        </button>
                        <button className="h-8 w-8 flex items-center justify-center hover:bg-muted/50 rounded-lg text-gray-400 border border-border/60">
                            <MoreHorizontal className="w-4 h-4" />
                        </button>
                    </div>
                )}
            </div>

            {activeTab === 'library' ? (
                <div className="flex-1 overflow-hidden">
                    <TemplateLibrary onChecklistCreated={() => setActiveTab('your')} />
                </div>
            ) : (
                <>
                    {/* Action Bar 1 (Count & Search) */}
                    <div className="flex items-center justify-between px-4 md:px-6 py-2 bg-card border-b border-gray-100 shrink-0">
                <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                        <span className="font-bold text-primary mr-1">{filteredChecklists.length}</span>
                        {filteredChecklists.length === 1 ? 'Checklist' : 'Checklists'} Returned
                    </span>
                    {selectedChecklistIds.length > 0 && (
                        <div className="flex items-center gap-2 px-3 py-1 bg-primary/10 rounded-lg border border-primary/20 ml-2">
                            <span className="text-xs font-bold text-primary">
                                {selectedChecklistIds.length} selected
                            </span>
                            <button
                                type="button"
                                onClick={() => setSelectedChecklistIds([])}
                                className="text-xs text-muted-foreground hover:text-foreground underline cursor-pointer"
                            >
                                Clear
                            </button>
                            <button
                                type="button"
                                data-testid="bulk-delete-btn"
                                onClick={() => setIsBulkDeleteModalOpen(true)}
                                className="flex items-center gap-1.5 px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer ml-1 active:scale-95"
                                title="Delete selected checklists"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete Selected ({selectedChecklistIds.length})
                            </button>
                        </div>
                    )}
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative group">
                        <input 
                            type="text" 
                            placeholder="Search by Name" 
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-8 pl-3.5 pr-8 border border-border/70 bg-muted/40 rounded-lg text-xs font-medium w-56 focus:bg-card focus:border-primary/60 focus:ring-2 focus:ring-primary/10 outline-none transition-all placeholder:text-gray-400"
                        />
                        <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 group-focus-within:text-primary transition-colors" />
                    </div>
                </div>
            </div>

            {/* Action Bar 2 (Filters & Tags) */}
            <div className="flex items-center gap-2.5 px-4 md:px-6 py-2 bg-card border-b border-gray-100 shrink-0">
                <button className="flex items-center gap-1.5 h-7 px-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-bold text-emerald-700 hover:bg-emerald-100/60 transition-all">
                    <Filter className="w-3.5 h-3.5 text-emerald-600" />
                    Filters
                </button>
                <div className="relative group">
                    <button className="flex items-center gap-1.5 h-7 px-3 bg-sky-50 border border-sky-200 rounded-lg text-xs font-bold text-sky-700 hover:bg-sky-100/60 transition-all">
                        <Tag className="w-3.5 h-3.5 text-sky-600" />
                        Tags
                        <ChevronDown className="w-3.5 h-3.5 text-sky-500" />
                    </button>
                </div>
                <button 
                    onClick={handleResetFilters}
                    className="text-xs font-bold text-primary hover:text-primary/80 ml-2 transition-colors"
                >
                    Reset Filters
                </button>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-auto p-4 bg-gray-50/10">
                <div className="bg-card rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-primary">
                            <tr className="border-b border-primary/20">
                                <th className="px-3 py-2.5 w-10 text-center">
                                    <div className="flex items-center justify-center">
                                        <div 
                                            data-testid="select-all-checklists-checkbox"
                                            onClick={toggleAllChecklists}
                                            className={cn(
                                                "w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-colors relative",
                                                selectedChecklistIds.length === filteredChecklists.length && filteredChecklists.length > 0 
                                                    ? "bg-white text-primary border-white shadow-sm" 
                                                    : selectedChecklistIds.length > 0
                                                    ? "bg-white/30 border-white text-white"
                                                    : "border-white/50 bg-white/10 hover:border-white"
                                            )}
                                            title={selectedChecklistIds.length === filteredChecklists.length && filteredChecklists.length > 0 ? "Deselect all" : "Select all"}
                                        >
                                            {selectedChecklistIds.length === filteredChecklists.length && filteredChecklists.length > 0 && (
                                                <Check className="w-3 h-3 stroke-[3]" />
                                            )}
                                            {selectedChecklistIds.length > 0 && selectedChecklistIds.length < filteredChecklists.length && (
                                                <div className="w-2 h-0.5 bg-white rounded-full" />
                                            )}
                                        </div>
                                    </div>
                                </th>
                                <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-white/95">Name</th>
                                <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-white/95 border-l border-primary/20">Description</th>
                                <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-white/95 border-l border-primary/20 text-center">Tasks</th>
                                <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-white/95 border-l border-primary/20">Tags</th>
                                <th className="w-10"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {isLoading ? (
                                Array(3).fill(0).map((_, i) => (
                                    <tr key={i} className="animate-pulse bg-card">
                                        <td colSpan={6} className="p-8">
                                            <div className="h-4 bg-muted/50 rounded w-full" />
                                        </td>
                                    </tr>
                                ))
                            ) : filteredChecklists.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-24 text-center bg-card">
                                        <div className="flex flex-col items-center">
                                            <div className="w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center text-primary mb-4">
                                                <ListChecks className="w-8 h-8" />
                                            </div>
                                            <h3 className="text-[18px] font-bold text-foreground">No checklists detected</h3>
                                            <p className="text-[14px] text-muted-foreground mt-1 max-w-xs text-center">Standardize safety and maintenance procedures by creating your first template.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                filteredChecklists.map((checklist: any) => (
                                    <tr 
                                        key={checklist.id} 
                                        className={cn(
                                            "hover:bg-blue-50/30 transition-all group cursor-pointer bg-card",
                                            selectedChecklistIds.includes(checklist.id) && "bg-primary/5"
                                        )}
                                    >
                                        <td className="px-3 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                                            <div className="flex items-center justify-center">
                                                <div
                                                    data-testid={`select-checklist-checkbox-${checklist.id}`}
                                                    onClick={() => toggleChecklist(checklist.id)}
                                                    className={cn(
                                                        "w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-colors",
                                                        selectedChecklistIds.includes(checklist.id)
                                                            ? "bg-primary border-primary text-white"
                                                            : "border-gray-300 hover:border-primary/80 bg-card"
                                                    )}
                                                    title={selectedChecklistIds.includes(checklist.id) ? "Deselect" : "Select"}
                                                >
                                                    {selectedChecklistIds.includes(checklist.id) && (
                                                        <Check className="w-3 h-3 stroke-[3]" />
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-3 py-2.5">
                                            <div className="flex items-center gap-2.5 max-w-[280px]">
                                                <div className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center text-primary group-hover:bg-blue-100 transition-colors shrink-0">
                                                    <CheckSquare className="w-3.5 h-3.5" />
                                                </div>
                                                <span className="text-[13px] font-bold text-foreground group-hover:text-primary transition-colors line-clamp-2">
                                                    {checklist.title || checklist.name}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-3 py-2.5 text-[13px] font-medium text-muted-foreground border-l border-gray-100/50 max-w-[260px]">
                                            <div className="flex items-center justify-between">
                                                <span className="line-clamp-1 italic text-gray-400">
                                                    {checklist.description || "These tasks and checks should be performed for standardized operations..."}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-3 py-2.5 text-center border-l border-gray-100/50">
                                            <span className="px-2.5 py-0.5 bg-blue-50 text-primary rounded-full text-xs font-bold">
                                                {checklist.items?.length || 0}
                                            </span>
                                        </td>
                                        <td className="px-3 py-2.5 border-l border-gray-100/50">
                                            <div className="flex items-center flex-nowrap gap-1.5 whitespace-nowrap">
                                                {(checklist.tags || ['Safety', 'Audit']).map((tag: string, i: number) => (
                                                    <span key={i} className="px-2 py-0.5 bg-muted text-muted-foreground rounded text-[11px] font-bold">
                                                        {tag}
                                                    </span>
                                                ))}
                                            </div>
                                        </td>
                                        <td className="px-3 py-2.5 text-right">
                                            <button className="p-1.5 hover:bg-muted rounded-lg text-gray-300 hover:text-gray-600 transition-all">
                                                <MoreHorizontal className="w-4 h-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
            </>
            )}

            {/* Floating Bulk Actions Dock */}
            <AnimatePresence>
                {selectedChecklistIds.length > 0 && (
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
                                {selectedChecklistIds.length} CHECKLIST{selectedChecklistIds.length > 1 ? 'S' : ''} SELECTED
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
                            onClick={() => setSelectedChecklistIds([])}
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
                title="Delete Checklists"
                message={`Are you sure you want to delete ${selectedChecklistIds.length} selected checklist${selectedChecklistIds.length > 1 ? 's' : ''}? This action will archive them.`}
                confirmText={bulkDeleteMutation.isPending ? "Deleting..." : "Delete"}
                cancelText="Cancel"
                variant="danger"
                isLoading={bulkDeleteMutation.isPending}
            />

            {/* Template Creation Modal */}
            <CreateChecklistModal 
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
                onUseTemplate={() => setActiveTab('library')}
            />
        </div>
    );
};
