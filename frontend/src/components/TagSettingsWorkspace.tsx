import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MoreHorizontal, X, Edit2, Trash2 } from 'lucide-react';
import { useTags } from '../hooks/useData';
import { toast } from 'react-hot-toast';
import { ConfirmationModal } from './ConfirmationModal';

export const TagSettingsWorkspace: React.FC = () => {
    const [isAddModalOpen, setIsAddModalOpen] = React.useState(false);
    const [editingTag, setEditingTag] = React.useState<any>(null);
    const [tagToDelete, setTagToDelete] = React.useState<any | null>(null);
    const [tagName, setTagName] = React.useState('');
    const [selectedModel, setSelectedModel] = React.useState('WORK_ORDER');
    const [activeMenu, setActiveMenu] = React.useState<string | null>(null);

    const { data: tags, createTag, updateTag, deleteTag } = useTags();

    const handleConfirm = () => {
        const trimmed = tagName.trim();
        if (!trimmed) {
            toast.error('Please enter a tag name');
            return;
        }
        if (editingTag) {
            updateTag.mutate({ id: editingTag.id, name: trimmed, model: selectedModel }, {
                onSuccess: () => {
                    setEditingTag(null);
                    setTagName('');
                    setIsAddModalOpen(false);
                    toast.success(`Tag "${trimmed}" updated`);
                },
                onError: (err: any) => {
                    toast.error(err?.response?.data?.message || 'Failed to update tag');
                }
            });
        } else {
            createTag.mutate({ name: trimmed, model: selectedModel }, {
                onSuccess: () => {
                    setIsAddModalOpen(false);
                    setTagName('');
                    toast.success(`Tag "${trimmed}" created`);
                },
                onError: (err: any) => {
                    toast.error(err?.response?.data?.message || 'Failed to create tag');
                }
            });
        }
    };

    const models = [
        { id: 'WORK_ORDER', label: 'Work Order' },
        { id: 'ASSET', label: 'Asset' },
        { id: 'PART', label: 'Part & Inventory' },
        { id: 'PURCHASE_ORDER', label: 'Purchase Order' },
        { id: 'METER', label: 'Meter' }
    ];

    const isSubmitting = createTag.isPending || updateTag.isPending;

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header / Tabs */}
            <div className="border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center">
                    <button className="pb-4 px-2 text-[14px] font-bold text-slate-800 relative">
                        Tags
                        <div className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-primary rounded-t-full" />
                    </button>
                </div>
                <div className="pb-4">
                    <button 
                        onClick={() => {
                            setEditingTag(null);
                            setTagName('');
                            setSelectedModel('WORK_ORDER');
                            setIsAddModalOpen(true);
                        }}
                        className="px-6 py-2.5 bg-primary text-white text-[13px] font-bold rounded-lg hover:bg-primary/90 transition-all shadow-md shadow-primary/20 cursor-pointer"
                    >
                        Add
                    </button>
                </div>
            </div>

            {/* Table Container */}
            <div className="bg-card border border-border rounded-2xl shadow-[0_2px_12px_rgba(0,0,0,0.03)] mt-8 overflow-visible pb-8">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-card border-b border-gray-100">
                            <th className="px-10 py-5 text-[14px] font-bold text-slate-800">Name</th>
                            <th className="px-10 py-5 text-[14px] font-bold text-slate-800 text-center">Date Created</th>
                            <th className="px-10 py-5 text-[14px] font-bold text-slate-800 w-[100px]"></th>
                        </tr>
                    </thead>
                    <tbody>
                        {Array.isArray(tags) && tags.length > 0 ? (
                            tags.map((tag: any, idx: number) => (
                                <tr key={tag?.id || `tag-${idx}`} className="border-b border-gray-50 last:border-b-0 hover:bg-slate-50/30 transition-all group">
                                    <td className="px-10 py-6">
                                        <div className="space-y-1">
                                            <div className="text-[15px] font-medium text-slate-700 italic">{tag.name}</div>
                                            <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                                {models.find(m => m.id === tag.model)?.label || tag.model}
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-10 py-6 text-[15px] font-medium text-slate-400 text-center">
                                        {new Date(tag.createdAt).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: '2-digit' })}
                                    </td>
                                    <td className="px-10 py-6 text-right relative">
                                        <div className="flex items-center justify-end">
                                            <div className="relative">
                                                <button 
                                                    onClick={() => setActiveMenu(activeMenu === tag.id ? null : tag.id)}
                                                    className="p-2 hover:bg-muted/60 rounded-lg transition-all cursor-pointer"
                                                    title="More actions"
                                                >
                                                    <MoreHorizontal className="w-5 h-5 text-slate-400 hover:text-slate-600" />
                                                </button>
                                                
                                                <AnimatePresence>
                                                    {activeMenu === tag.id && (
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
                                                                        setEditingTag(tag);
                                                                        setTagName(tag.name);
                                                                        setSelectedModel(tag.model || 'WORK_ORDER');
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
                                                                        setTagToDelete(tag);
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
                                        <div className="text-[17px] font-bold text-slate-800">No Tags Found</div>
                                        <div className="text-[14px] text-slate-400 font-medium italic">Create your first tag to start classifying your assets and work orders.</div>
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
                                    <h2 className="text-[20px] font-bold text-slate-800">{editingTag ? 'Edit Tag' : 'Add Tag'}</h2>
                                    <button onClick={() => setIsAddModalOpen(false)} className="p-2 hover:bg-muted/50 rounded-lg cursor-pointer">
                                        <X className="w-5 h-5 text-slate-400" />
                                    </button>
                                </div>

                                <div className="space-y-6">
                                    <div className="space-y-2">
                                        <label className="text-[13px] font-bold text-muted-foreground ml-1 uppercase tracking-widest">Tag Name</label>
                                        <input 
                                            autoFocus
                                            type="text"
                                            placeholder="Enter tag name"
                                            value={tagName}
                                            onChange={(e) => setTagName(e.target.value)}
                                            onKeyDown={(e) => e.key === 'Enter' && handleConfirm()}
                                            className="w-full px-4 py-3.5 bg-card border border-primary/80 rounded-lg text-[15px] font-medium outline-none focus:ring-4 focus:ring-primary/10 transition-all placeholder:text-slate-300"
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <label className="text-[13px] font-bold text-muted-foreground ml-1 uppercase tracking-widest">Models</label>
                                        <select 
                                            value={selectedModel}
                                            onChange={(e) => setSelectedModel(e.target.value)}
                                            className="w-full bg-card border border-border rounded-xl px-4 py-3.5 text-[15px] font-medium text-slate-600 outline-none focus:border-primary/80 transition-all cursor-pointer shadow-sm"
                                        >
                                            {models.map(m => (
                                                <option key={m.id} value={m.id}>{m.label}</option>
                                            ))}
                                        </select>
                                    </div>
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
                                        disabled={isSubmitting}
                                        className="px-8 py-2.5 bg-primary text-white text-[14px] font-bold rounded-lg hover:bg-primary/90 transition-all shadow-md shadow-primary/20 cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                                    >
                                        {isSubmitting ? 'Saving...' : (editingTag ? 'Save Changes' : 'Confirm')}
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Delete Confirmation Modal */}
            <ConfirmationModal
                isOpen={!!tagToDelete}
                onClose={() => setTagToDelete(null)}
                onConfirm={() => {
                    if (!tagToDelete) return;
                    deleteTag.mutate(tagToDelete.id, {
                        onSuccess: () => {
                            toast.success(`Tag "${tagToDelete.name}" deleted`);
                            setTagToDelete(null);
                        },
                        onError: (err: any) => {
                            toast.error(err?.response?.data?.message || 'Failed to delete tag');
                            setTagToDelete(null);
                        }
                    });
                }}
                title="Delete Tag"
                message={`Are you sure you want to delete tag "${tagToDelete?.name}"? This action cannot be undone.`}
                confirmText="Delete"
                cancelText="Cancel"
                variant="danger"
                isLoading={deleteTag.isPending}
            />
        </div>
    );
};
