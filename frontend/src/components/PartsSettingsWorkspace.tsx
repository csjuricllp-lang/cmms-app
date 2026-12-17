import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { useAssetSettings } from '../hooks/useAssetSettings';
import { useCategoriesByType } from '../hooks/useData';
import { AddCategoryModal } from './AddCategoryModal';
import { AutoGroupPartsModal } from './AutoGroupPartsModal';
import { CreateAssetFieldModal } from './CreateAssetFieldModal';
import { 
    ChevronDown, Type, AlignLeft, 
    Hash, DollarSign, Calendar, List, Trash2,
    Plus, FolderTree, RefreshCw, Edit2, Search
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

export const PartsSettingsWorkspace: React.FC = () => {
    const [activeTab, setActiveTab] = useState<'General' | 'Custom Fields' | 'Categories'>('General');
    const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
    const [isCreateFieldModalOpen, setIsCreateFieldModalOpen] = useState(false);
    const [selectedFieldType, setSelectedFieldType] = useState('Single Line Text');
    const [showCreateDropdown, setShowCreateDropdown] = useState(false);

    const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState<any | null>(null);
    const [categorySearchQuery, setCategorySearchQuery] = useState('');
    const { data: partCategories = [], createCategory, updateCategory, deleteCategory } = useCategoriesByType('PART');

    const { fields, settings, updateSetting, deleteField } = useAssetSettings('PART');
    const queryClient = useQueryClient();

    const syncPartCategoriesMutation = useMutation({
        mutationFn: async () => {
            const response = await api.post('/categories/sync-part-categories');
            return response.data;
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['categories', 'PART'] });
            queryClient.invalidateQueries({ queryKey: ['categories'] });
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            toast.success(
                `Sync complete! ${data.synced} categories processed (${data.created} newly registered).`,
                { duration: 5000, icon: '🏷️' }
            );
        },
        onError: (error: any) => {
            const message = error.response?.data?.message || 'Failed to sync categories';
            toast.error(message);
        }
    });

    const syncAllocatedMutation = useMutation({
        mutationFn: async () => {
            const response = await api.post('/parts/sync-allocated');
            return response.data;
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['parts'] });
            queryClient.invalidateQueries({ queryKey: ['asset-settings', 'PART'] });
            toast.success(
                `Sync complete! Recalculated allocation values for all ${data.partsSynced} parts.`,
                { duration: 6000, icon: '✅' }
            );
        },
        onError: (error: any) => {
            const message = error.response?.data?.message || 'Failed to sync allocated quantities';
            toast.error(message);
        }
    });

    const handleSync = () => {
        if (syncAllocatedMutation.isPending) return;
        syncAllocatedMutation.mutate();
    };

    const isMultipleInventoryEnabled = (settings.data || []).find((s: any) => s.key === 'parts.multipleInventoryLines')?.value === 'true';
    const isPurchaseHistoryEnabled = (settings.data || []).find((s: any) => s.key === 'parts.purchaseHistory')?.value === 'true';

    const filteredCategories = partCategories.filter((cat: any) =>
        cat.name.toLowerCase().includes(categorySearchQuery.toLowerCase())
    );

    return (
        <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Top Navigation */}
            <div className="border-b border-gray-100 -mt-6">
                <div className="flex items-center gap-8">
                    {['General', 'Custom Fields', 'Categories'].map((tab) => (
                        <button 
                            key={tab}
                            onClick={() => setActiveTab(tab as any)}
                            className={cn(
                                "pb-4 text-[14px] font-bold transition-all relative",
                                activeTab === tab ? "text-primary" : "text-gray-400 hover:text-gray-600"
                            )}
                        >
                            {tab}
                            {activeTab === tab && (
                                <motion.div layoutId="parts-tab-underline" className="absolute bottom-0 left-0 right-0 h-[3px] bg-primary rounded-full" />
                            )}
                        </button>
                    ))}
                </div>
            </div>

            <div className="flex gap-20">
                {/* Sidebar Navigation */}
                <div className="w-[180px] shrink-0 pt-2">
                    <h2 className="text-[14px] font-bold text-slate-800">Parts & Inventory</h2>
                </div>

                {/* Content Area */}
                <div className="flex-1 space-y-8 pb-20">
                    {activeTab === 'General' ? (
                        <>
                            {/* Card 1: Multiple Inventory Lines */}
                            <div className="bg-card border border-gray-100 rounded-lg p-10 space-y-8">
                                <div className="flex items-start gap-8">
                                    <button 
                                        onClick={() => updateSetting.mutate({ 
                                            key: 'parts.multipleInventoryLines', 
                                            value: (!isMultipleInventoryEnabled).toString() 
                                        })}
                                        className={cn(
                                            "w-12 h-6 rounded-full transition-all flex items-center px-0.5 shrink-0 mt-1",
                                            isMultipleInventoryEnabled ? "bg-primary" : "bg-slate-200"
                                        )}
                                    >
                                        <motion.div 
                                            animate={{ x: isMultipleInventoryEnabled ? 24 : 0 }}
                                            transition={{ type: "spring", stiffness: 500, damping: 30 }}
                                            className="w-5 h-5 bg-card rounded-full shadow-md"
                                        />
                                    </button>
                                    <div className="space-y-2">
                                        <h3 className="text-[14px] font-bold text-foreground/90 leading-none">Enable Parts with multiple inventory lines</h3>
                                        <p className="text-[13px] text-muted-foreground font-medium leading-relaxed">
                                            Please follow <a href="#" className="text-primary hover:underline">this import process</a> to update your data
                                        </p>
                                    </div>
                                </div>
                                <div className="pl-20">
                                    <button 
                                        onClick={() => setIsGroupModalOpen(true)}
                                        className="px-6 py-2.5 bg-primary text-white text-[13px] font-bold rounded-lg shadow-sm hover:bg-primary/90 transition-all"
                                    >
                                        Group Parts
                                    </button>
                                </div>
                            </div>

                            {/* Card 2: Sync Allocated Quantities */}
                            <div className="bg-card border border-gray-100 rounded-lg p-10 space-y-8">
                                <div className="space-y-4">
                                    <h3 className="text-[14px] font-bold text-foreground/90">Sync allocated part quantities</h3>
                                    <p className="text-[13px] text-muted-foreground font-medium leading-relaxed max-w-[700px]">
                                        The allocated quantity field on your parts to be synced to match the total quantity of parts on incomplete work orders. Parts on deleted, archived, or complete work orders do not get counted as allocated.
                                    </p>
                                </div>
                                <div>
                                    <button 
                                        onClick={handleSync}
                                        disabled={syncAllocatedMutation.isPending}
                                        className="px-8 py-2.5 bg-primary text-white text-[13px] font-bold rounded-lg shadow-sm hover:bg-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        {syncAllocatedMutation.isPending ? 'Syncing...' : 'Sync'}
                                    </button>
                                </div>
                            </div>

                            {/* Card 3: Purchase History */}
                            <div className="bg-card border border-gray-100 rounded-lg p-10">
                                <div className="flex items-start gap-8">
                                    <button 
                                        onClick={() => updateSetting.mutate({ 
                                            key: 'parts.purchaseHistory', 
                                            value: (!isPurchaseHistoryEnabled).toString() 
                                        })}
                                        className={cn(
                                            "w-12 h-6 rounded-full transition-all flex items-center px-0.5 shrink-0 mt-1",
                                            isPurchaseHistoryEnabled ? "bg-primary" : "bg-slate-200"
                                        )}
                                    >
                                        <motion.div 
                                            animate={{ x: isPurchaseHistoryEnabled ? 24 : 0 }}
                                            transition={{ type: "spring", stiffness: 500, damping: 30 }}
                                            className="w-5 h-5 bg-card rounded-full shadow-md"
                                        />
                                    </button>
                                    <div className="space-y-2">
                                        <h3 className="text-[14px] font-bold text-foreground/90 leading-none">Enable Purchase History</h3>
                                        <p className="text-[13px] text-muted-foreground font-medium leading-relaxed max-w-[700px]">
                                            Track historical purchase costs and view average cost over time for your parts. This allows you to see purchase history, unit costs, and calculated average costs.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
                             {/* Content Header */}
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <h3 className="text-[18px] font-black text-slate-800">Parts Custom Fields</h3>
                                    <p className="text-[14px] text-slate-400 font-medium">Extend your inventory profiles with domain-specific metadata.</p>
                                </div>

                                <div className="relative">
                                    <button 
                                        onClick={() => setShowCreateDropdown(!showCreateDropdown)}
                                        className="h-12 px-6 bg-primary hover:bg-primary/90 text-white rounded-xl shadow-xl shadow-primary/20 flex items-center gap-3 transition-all active:scale-95 z-20"
                                    >
                                        <span className="text-[14px] font-black uppercase tracking-widest">Create Field</span>
                                        <ChevronDown className={cn("w-4 h-4 transition-transform duration-300", showCreateDropdown && "rotate-180")} />
                                    </button>

                                    <AnimatePresence>
                                        {showCreateDropdown && (
                                            <>
                                                <div className="fixed inset-0 z-10" onClick={() => setShowCreateDropdown(false)} />
                                                <motion.div 
                                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                                    className="absolute right-0 mt-3 w-64 bg-card border border-gray-100 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.1)] z-30 overflow-hidden py-2"
                                                >
                                                    {[
                                                        { id: 'Single Line Text', label: 'Single Line Text', icon: Type },
                                                        { id: 'Multi-Line Text', label: 'Multi-Line Text', icon: AlignLeft },
                                                        { id: 'Dropdown', label: 'Dropdown', icon: List },
                                                        { id: 'Date', label: 'Date', icon: Calendar },
                                                        { id: 'Number', label: 'Number', icon: Hash },
                                                        { id: 'Currency', label: 'Currency', icon: DollarSign },
                                                    ].map((item) => (
                                                        <button
                                                            key={item.id}
                                                            onClick={() => {
                                                                setSelectedFieldType(item.id);
                                                                setIsCreateFieldModalOpen(true);
                                                                setShowCreateDropdown(false);
                                                            }}
                                                            className="w-full px-5 py-3.5 flex items-center gap-4 hover:bg-muted/50 transition-colors group text-left"
                                                        >
                                                            <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center text-slate-400 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                                                                <item.icon className="w-4 h-4" />
                                                            </div>
                                                            <span className="text-[14px] font-bold text-slate-600 group-hover:text-foreground transition-colors">{item.label}</span>
                                                        </button>
                                                    ))}
                                                </motion.div>
                                            </>
                                        )}
                                    </AnimatePresence>
                                </div>
                            </div>

                            {/* Fields Table */}
                            {fields.isLoading ? (
                                <div className="py-20 flex flex-col items-center justify-center space-y-4">
                                    <div className="w-12 h-12 border-4 border-primary/20 border-t-indigo-600 rounded-full animate-spin" />
                                    <p className="text-slate-400 font-bold uppercase tracking-widest text-[11px]">Loading Registry...</p>
                                </div>
                            ) : fields.data?.length === 0 ? (
                                <div className="bg-card border border-gray-100 rounded-[2.5rem] p-24 flex flex-col items-center justify-center text-center space-y-6 shadow-sm">
                                    <div className="w-24 h-24 rounded-full bg-muted/50 flex items-center justify-center border border-slate-100">
                                        <Type className="w-10 h-10 text-slate-200" />
                                    </div>
                                    <div className="space-y-2">
                                        <h3 className="text-xl font-bold text-slate-800">No custom fields yet.</h3>
                                        <p className="text-slate-400 max-w-[320px] mx-auto text-[15px]">Create individual data points to track the specific needs of your inventory.</p>
                                    </div>
                                    <button 
                                        onClick={() => setShowCreateDropdown(true)}
                                        className="text-primary font-black uppercase tracking-widest text-[12px] hover:text-primary/90 transition-colors"
                                    >
                                        Create your first field
                                    </button>
                                </div>
                            ) : (
                                <div className="bg-card border border-gray-100 rounded-[2.5rem] overflow-hidden shadow-sm">
                                    <table className="w-full text-left">
                                        <thead>
                                            <tr className="bg-transparent border-b border-gray-100">
                                                <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-widest">Field Label</th>
                                                <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-widest">Type</th>
                                                <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-widest">Created At</th>
                                                <th className="px-10 py-6 text-[11px] font-black text-slate-400 uppercase tracking-widest text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50">
                                            {fields.data?.map((field) => (
                                                <tr key={field.id} className="group hover:bg-slate-50/30 transition-colors">
                                                    <td className="px-10 py-6">
                                                        <span className="text-[15px] font-bold text-foreground/90">{field.label}</span>
                                                    </td>
                                                    <td className="px-10 py-6">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-8 h-8 rounded-lg bg-card border border-border flex items-center justify-center text-slate-400">
                                                                {field.type === 'Single Line Text' && <Type className="w-4 h-4" />}
                                                                {field.type === 'Multi-Line Text' && <AlignLeft className="w-4 h-4" />}
                                                                {field.type === 'Dropdown' && <List className="w-4 h-4" />}
                                                                {field.type === 'Date' && <Calendar className="w-4 h-4" />}
                                                                {field.type === 'Number' && <Hash className="w-4 h-4" />}
                                                                {field.type === 'Currency' && <DollarSign className="w-4 h-4" />}
                                                            </div>
                                                            <span className="text-[13px] font-black text-slate-400 uppercase tracking-wider">{field.type}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-10 py-6">
                                                        <span className="text-[14px] font-medium text-slate-400">{new Date(field.createdAt).toLocaleDateString()}</span>
                                                    </td>
                                                    <td className="px-10 py-6 text-right">
                                                        <button 
                                                            onClick={() => {
                                                                if (window.confirm('Are you sure you want to delete this field?')) {
                                                                    deleteField.mutate(field.id);
                                                                }
                                                            }}
                                                            className="p-2.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
                                                        >
                                                            <Trash2 className="w-5 h-5" />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'Categories' && (
                        <div className="space-y-6">
                            {/* Toolbar */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="flex items-center gap-3">
                                    <div className="relative w-64">
                                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="text"
                                            value={categorySearchQuery}
                                            onChange={(e) => setCategorySearchQuery(e.target.value)}
                                            placeholder="Search categories..."
                                            className="w-full pl-9 pr-3 py-2 bg-card border border-border rounded-xl text-[13px] font-medium outline-none focus:border-primary transition-all placeholder:text-slate-400"
                                        />
                                    </div>
                                    <span className="text-[13px] font-bold text-slate-400">
                                        {partCategories.length} {partCategories.length === 1 ? 'category' : 'categories'}
                                    </span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <button
                                        type="button"
                                        onClick={() => syncPartCategoriesMutation.mutate()}
                                        disabled={syncPartCategoriesMutation.isPending}
                                        title="Import & link any legacy categories currently used by parts"
                                        className="px-4 py-2 bg-muted/60 hover:bg-muted text-slate-700 text-[13px] font-bold rounded-xl border border-border transition-all flex items-center gap-2"
                                    >
                                        <RefreshCw className={cn("w-3.5 h-3.5", syncPartCategoriesMutation.isPending && "animate-spin")} />
                                        <span>{syncPartCategoriesMutation.isPending ? 'Syncing...' : 'Sync From Parts'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setEditingCategory(null);
                                            setIsAddCategoryModalOpen(true);
                                        }}
                                        className="px-5 py-2 bg-primary text-white text-[13px] font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all flex items-center gap-2"
                                    >
                                        <Plus className="w-4 h-4" />
                                        <span>Add Category</span>
                                    </button>
                                </div>
                            </div>

                            {/* Table / Empty State */}
                            {filteredCategories.length === 0 ? (
                                <div className="w-full py-24 flex flex-col items-center justify-center gap-5 bg-card border border-gray-100 rounded-[2rem] text-center px-4">
                                    <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                                        <FolderTree className="w-7 h-7" />
                                    </div>
                                    <div className="space-y-1">
                                        <h3 className="text-[16px] font-bold text-foreground">
                                            {categorySearchQuery ? 'No matching categories found' : 'No part categories created yet'}
                                        </h3>
                                        <p className="text-[13px] text-slate-400 max-w-sm">
                                            {categorySearchQuery
                                                ? `No category name matches "${categorySearchQuery}"`
                                                : 'Organize your parts and inventory items with custom categories, or click "Sync From Parts" to import existing part categories.'}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <button
                                            type="button"
                                            onClick={() => syncPartCategoriesMutation.mutate()}
                                            disabled={syncPartCategoriesMutation.isPending}
                                            className="px-5 py-2.5 bg-muted hover:bg-muted/80 text-slate-700 text-[13px] font-bold rounded-xl border border-border transition-all"
                                        >
                                            Sync From Parts
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setEditingCategory(null);
                                                setIsAddCategoryModalOpen(true);
                                            }}
                                            className="px-6 py-2.5 bg-primary text-white text-[13px] font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all"
                                        >
                                            Add Category
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-card border border-gray-100 rounded-[2rem] overflow-hidden shadow-sm">
                                    <table className="w-full text-left">
                                        <thead>
                                            <tr className="bg-transparent border-b border-gray-100">
                                                <th className="px-8 py-5 text-[11px] font-black text-slate-400 uppercase tracking-widest">Category Name</th>
                                                <th className="px-8 py-5 text-[11px] font-black text-slate-400 uppercase tracking-widest">Parent Category</th>
                                                <th className="px-8 py-5 text-[11px] font-black text-slate-400 uppercase tracking-widest text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50">
                                            {filteredCategories.map((cat: any) => {
                                                const parentCat = partCategories.find((p: any) => p.id === cat.parentId);
                                                return (
                                                    <tr key={cat.id} className="group hover:bg-slate-50/30 transition-colors">
                                                        <td className="px-8 py-5">
                                                            <div className="flex items-center gap-3">
                                                                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
                                                                    <FolderTree className="w-4 h-4" />
                                                                </div>
                                                                <span className="text-[14px] font-bold text-foreground/90">{cat.name}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-8 py-5">
                                                            <span className="text-[13px] font-medium text-slate-400">
                                                                {parentCat ? parentCat.name : '—'}
                                                            </span>
                                                        </td>
                                                        <td className="px-8 py-5 text-right">
                                                            <div className="flex items-center justify-end gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setEditingCategory(cat);
                                                                        setIsAddCategoryModalOpen(true);
                                                                    }}
                                                                    className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-lg transition-all"
                                                                    title="Edit category"
                                                                >
                                                                    <Edit2 className="w-4 h-4" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        if (window.confirm(`Are you sure you want to delete category "${cat.name}"?`)) {
                                                                            deleteCategory.mutate(cat.id);
                                                                        }
                                                                    }}
                                                                    className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                                                                    title="Delete category"
                                                                >
                                                                    <Trash2 className="w-4 h-4" />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <AutoGroupPartsModal 
                isOpen={isGroupModalOpen}
                onClose={() => setIsGroupModalOpen(false)}
            />

            <CreateAssetFieldModal 
                isOpen={isCreateFieldModalOpen}
                onClose={() => setIsCreateFieldModalOpen(false)}
                fieldType={selectedFieldType}
                entityType="PART"
            />

            <AnimatePresence>
                {isAddCategoryModalOpen && (
                    <AddCategoryModal 
                        isOpen={isAddCategoryModalOpen}
                        onClose={() => {
                            setIsAddCategoryModalOpen(false);
                            setEditingCategory(null);
                        }}
                        categories={partCategories}
                        editingCategory={editingCategory}
                        onCreate={(data) => {
                            if (editingCategory) {
                                updateCategory.mutate({ id: editingCategory.id, ...data });
                            } else {
                                createCategory.mutate(data);
                            }
                        }}
                    />
                )}
            </AnimatePresence>
        </div>
    );
};
