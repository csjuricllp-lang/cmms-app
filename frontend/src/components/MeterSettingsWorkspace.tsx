import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MoreHorizontal, X, Edit2, Trash2 } from 'lucide-react';
import { useCategoriesByType } from '../hooks/useData';
import { toast } from 'react-hot-toast';
import { ConfirmationModal } from './ConfirmationModal';

export const MeterSettingsWorkspace: React.FC = () => {
    const [isAddModalOpen, setIsAddModalOpen] = React.useState(false);
    const [editingCategory, setEditingCategory] = React.useState<any>(null);
    const [categoryToDelete, setCategoryToDelete] = React.useState<any | null>(null);
    const [newName, setNewName] = React.useState('');
    const [activeMenu, setActiveMenu] = React.useState<string | null>(null);

    const { data: categories, createCategory, updateCategory, deleteCategory } = useCategoriesByType('METER');

    const handleConfirm = () => {
        if (!newName.trim()) return;
        if (editingCategory) {
            updateCategory.mutate({ id: editingCategory.id, name: newName }, {
                onSuccess: () => {
                    setEditingCategory(null);
                    setNewName('');
                    toast.success('Category updated');
                }
            });
        } else {
            createCategory.mutate(newName, {
                onSuccess: () => {
                    setIsAddModalOpen(false);
                    setNewName('');
                    toast.success('Category added');
                }
            });
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header / Tabs */}
            <div className="border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center">
                    <button className="pb-4 px-2 text-[14px] font-bold text-slate-800 relative">
                        Categories
                        <div className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-primary rounded-t-full" />
                    </button>
                </div>
                <div className="pb-4">
                    <button 
                        onClick={() => {
                            setEditingCategory(null);
                            setNewName('');
                            setIsAddModalOpen(true);
                        }}
                        className="px-6 py-2.5 bg-primary text-white text-[13px] font-bold rounded-lg hover:bg-primary transition-all shadow-md shadow-primary/20"
                    >
                        Add
                    </button>
                </div>
            </div>

            {/* Table Container */}
            <div className="bg-card border border-border rounded-2xl overflow-visible shadow-[0_2px_12px_rgba(0,0,0,0.03)] mt-8 pb-8">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-card border-b border-gray-100">
                            <th className="px-10 py-5 text-[14px] font-bold text-slate-800">Name</th>
                            <th className="px-10 py-5 text-[14px] font-bold text-slate-800 text-center">Date Created</th>
                            <th className="px-10 py-5 text-[14px] font-bold text-slate-800 w-[140px] text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {Array.isArray(categories) && categories.length > 0 ? (
                            categories.map((cat: any, idx: number) => (
                                <tr key={cat?.id || `cat-${idx}`} className="border-b border-gray-50 last:border-b-0 hover:bg-slate-50/30 transition-all group">
                                    <td className="px-10 py-6 text-[15px] font-medium text-slate-600 italic">
                                        {cat.name}
                                    </td>
                                    <td className="px-10 py-6 text-[15px] font-medium text-slate-400 text-center">
                                        {new Date(cat.createdAt).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: '2-digit' })}
                                    </td>
                                    <td className="px-10 py-6 text-right relative">
                                        <div className="flex items-center justify-end">
                                            <div className="relative">
                                                <button 
                                                    onClick={() => setActiveMenu(activeMenu === cat.id ? null : cat.id)}
                                                    className="p-2 hover:bg-muted/60 rounded-lg transition-all cursor-pointer"
                                                    title="More actions"
                                                >
                                                    <MoreHorizontal className="w-5 h-5 text-slate-400 hover:text-slate-600" />
                                                </button>
                                                
                                                <AnimatePresence>
                                                    {activeMenu === cat.id && (
                                                        <>
                                                            <div className="fixed inset-0 z-40" onClick={() => setActiveMenu(null)} />
                                                            <motion.div 
                                                                initial={{ opacity: 0, scale: 0.95, y: -6 }}
                                                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                                                exit={{ opacity: 0, scale: 0.95, y: -6 }}
                                                                className="absolute right-0 top-11 w-44 bg-card border border-border rounded-xl shadow-2xl z-50 py-1.5 overflow-hidden"
                                                            >
                                                                <button 
                                                                    onClick={() => {
                                                                        setEditingCategory(cat);
                                                                        setNewName(cat.name);
                                                                        setIsAddModalOpen(true);
                                                                        setActiveMenu(null);
                                                                    }}
                                                                    className="w-full px-4 py-2.5 text-left text-[13px] font-bold text-foreground/90 hover:bg-muted/60 flex items-center gap-2.5 transition-colors cursor-pointer"
                                                                >
                                                                    <Edit2 className="w-4 h-4 text-primary" />
                                                                    <span>Edit</span>
                                                                </button>
                                                                <button 
                                                                    onClick={() => {
                                                                        setCategoryToDelete(cat);
                                                                        setActiveMenu(null);
                                                                    }}
                                                                    className="w-full px-4 py-2.5 text-left text-[13px] font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2.5 transition-colors cursor-pointer border-t border-border/50"
                                                                >
                                                                    <Trash2 className="w-4 h-4 text-rose-500" />
                                                                    <span>Delete</span>
                                                                </button>
                                                            </motion.div>
                                                        </>
                                                    )}
                                                </AnimatePresence>
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan={3} className="px-10 py-24 text-center">
                                    <div className="space-y-2">
                                        <div className="text-[17px] font-bold text-slate-800">No Meter Categories</div>
                                        <div className="text-[14px] text-slate-400 font-medium italic">Your meter categories will appear in this registry.</div>
                                    </div>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Add/Edit Modal */}
            <AnimatePresence>
                {isAddModalOpen && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsAddModalOpen(false)}
                            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                        />
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="relative w-full max-w-md bg-card rounded-2xl shadow-2xl overflow-hidden"
                        >
                            <div className="p-8 space-y-8">
                                <div className="flex items-center justify-between">
                                    <h2 className="text-[20px] font-bold text-slate-800">{editingCategory ? 'Edit Category' : 'Add Category'}</h2>
                                    <button onClick={() => setIsAddModalOpen(false)} className="p-2 hover:bg-muted/50 rounded-lg">
                                        <X className="w-5 h-5 text-slate-400" />
                                    </button>
                                </div>
                                <div className="space-y-4">
                                    <input 
                                        autoFocus
                                        type="text"
                                        value={newName}
                                        onChange={(e) => setNewName(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleConfirm()}
                                        className="w-full px-4 py-3 bg-card border border-primary/80 rounded-lg text-[15px] font-medium outline-none focus:ring-4 focus:ring-primary/10 transition-all"
                                    />
                                </div>
                                <div className="flex items-center justify-end gap-3 pt-4">
                                    <button 
                                        onClick={() => setIsAddModalOpen(false)}
                                        className="px-6 py-2.5 border border-border text-slate-600 text-[14px] font-bold rounded-lg hover:bg-muted/50 cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button 
                                        onClick={handleConfirm}
                                        disabled={createCategory.isPending || updateCategory.isPending}
                                        className="px-8 py-2.5 bg-primary text-white text-[14px] font-bold rounded-lg hover:bg-primary/90 transition-all shadow-md shadow-primary/20 cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                                    >
                                        {(createCategory.isPending || updateCategory.isPending) ? 'Saving...' : (editingCategory ? 'Save Changes' : 'Confirm')}
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Delete Confirmation Modal */}
            <ConfirmationModal
                isOpen={!!categoryToDelete}
                onClose={() => setCategoryToDelete(null)}
                onConfirm={() => {
                    if (!categoryToDelete) return;
                    deleteCategory.mutate(categoryToDelete.id, {
                        onSuccess: () => {
                            toast.success(`Category "${categoryToDelete.name}" deleted`);
                            setCategoryToDelete(null);
                        },
                        onError: (err: any) => {
                            toast.error(err?.response?.data?.message || 'Failed to delete category');
                            setCategoryToDelete(null);
                        }
                    });
                }}
                title="Delete Category"
                message={`Are you sure you want to delete category "${categoryToDelete?.name}"? This action cannot be undone.`}
                confirmText="Delete"
                cancelText="Cancel"
                variant="danger"
                isLoading={deleteCategory.isPending}
            />
        </div>
    );
};
