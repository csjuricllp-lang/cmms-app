import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { Settings2, Plus, Globe, Trash2, CheckCircle2, AlertCircle, Copy, Check, Eye, EyeOff } from 'lucide-react';
import { toast } from 'react-hot-toast';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export const WebhooksWorkspace = () => {
    const token = localStorage.getItem('token');
    const queryClient = useQueryClient();
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [newUrl, setNewUrl] = useState('');
    const [newEvent, setNewEvent] = useState('workorder.*');
    const [newSecret, setNewSecret] = useState('');
    const [showSecretId, setShowSecretId] = useState<string | null>(null);

    const { data: webhooks = [], isLoading } = useQuery({
        queryKey: ['webhooks'],
        queryFn: async () => {
            const res = await axios.get(`${API_URL}/webhooks`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            return res.data;
        }
    });

    const createWebhook = useMutation({
        mutationFn: async (data: { url: string; event: string; secret: string }) => {
            const res = await axios.post(`${API_URL}/webhooks`, data, {
                headers: { Authorization: `Bearer ${token}` }
            });
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['webhooks'] });
            toast.success('Webhook created successfully');
            setIsAddModalOpen(false);
            setNewUrl('');
            setNewSecret('');
        },
        onError: () => toast.error('Failed to create webhook')
    });

    const deleteWebhook = useMutation({
        mutationFn: async (id: string) => {
            await axios.delete(`${API_URL}/webhooks/${id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['webhooks'] });
            toast.success('Webhook deleted successfully');
        },
        onError: () => toast.error('Failed to delete webhook')
    });

    return (
        <div className="flex-1 bg-slate-50 flex flex-col h-full overflow-hidden relative">
            <div className="flex-1 overflow-y-auto p-8">
                <div className="max-w-4xl mx-auto space-y-8">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-2xl font-black text-slate-800 tracking-tight">Webhooks</h2>
                            <p className="text-[14px] text-slate-500 mt-1.5 leading-relaxed max-w-2xl">
                                Configure webhooks to receive real-time HTTP requests to your custom endpoints when events occur in your CMMS instance.
                            </p>
                        </div>
                        <button
                            onClick={() => setIsAddModalOpen(true)}
                            className="flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-[14px] font-bold shadow-sm transition-all active:scale-95"
                        >
                            <Plus className="w-4 h-4" />
                            Add Endpoint
                        </button>
                    </div>

                    {/* Content */}
                    {isLoading ? (
                        <div className="p-12 text-center text-slate-400">Loading webhooks...</div>
                    ) : webhooks.length === 0 ? (
                        <div className="p-12 bg-white rounded-2xl border border-slate-200 border-dashed text-center">
                            <Globe className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                            <h3 className="text-lg font-bold text-slate-800">No webhooks configured</h3>
                            <p className="text-slate-500 mt-2 text-[14px]">Add an endpoint to start receiving real-time events.</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {webhooks.map((webhook: any) => (
                                <div key={webhook.id} className="p-5 bg-white rounded-2xl border border-slate-200 shadow-sm flex items-start justify-between group">
                                    <div className="space-y-3 flex-1 mr-8">
                                        <div className="flex items-center gap-3">
                                            <div className="px-2.5 py-1 bg-emerald-50 text-emerald-700 text-[11px] font-black uppercase tracking-wider rounded-lg border border-emerald-100">
                                                {webhook.event}
                                            </div>
                                            <span className={`text-[12px] font-bold flex items-center gap-1.5 ${webhook.isActive ? 'text-emerald-600' : 'text-slate-400'}`}>
                                                {webhook.isActive ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                                                {webhook.isActive ? 'Active' : 'Inactive'}
                                            </span>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-[13px] font-black uppercase tracking-widest text-slate-400">Payload URL</p>
                                            <p className="font-mono text-[14px] text-slate-700 font-medium break-all">{webhook.url}</p>
                                        </div>
                                        {webhook.secret && (
                                            <div className="space-y-1">
                                                <p className="text-[13px] font-black uppercase tracking-widest text-slate-400">Secret Token</p>
                                                <div className="flex items-center gap-2">
                                                    <code className="font-mono text-[12px] text-slate-500 bg-slate-50 px-2 py-1 rounded">
                                                        {showSecretId === webhook.id ? webhook.secret : '••••••••••••••••••••••••'}
                                                    </code>
                                                    <button onClick={() => setShowSecretId(showSecretId === webhook.id ? null : webhook.id)} className="p-1 hover:bg-slate-100 rounded text-slate-400">
                                                        {showSecretId === webhook.id ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    <button 
                                        onClick={() => deleteWebhook.mutate(webhook.id)}
                                        disabled={deleteWebhook.isPending}
                                        className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors opacity-0 group-hover:opacity-100 disabled:opacity-50"
                                    >
                                        <Trash2 className="w-5 h-5" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Add Webhook Modal */}
            {isAddModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/20 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200">
                        <div className="px-6 py-4 border-b border-slate-100">
                            <h2 className="text-lg font-black text-slate-800">Add Webhook</h2>
                        </div>
                        <div className="p-6 space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black uppercase tracking-widest text-slate-500">Payload URL</label>
                                <input 
                                    type="url" 
                                    value={newUrl}
                                    onChange={e => setNewUrl(e.target.value)}
                                    placeholder="https://example.com/webhook"
                                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[14px] font-medium outline-none focus:bg-white focus:border-primary/50 transition-colors"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black uppercase tracking-widest text-slate-500">Event</label>
                                <select 
                                    value={newEvent}
                                    onChange={e => setNewEvent(e.target.value)}
                                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[14px] font-medium outline-none focus:bg-white focus:border-primary/50 transition-colors"
                                >
                                    <option value="**">All Events</option>
                                    <option value="workorder.*">All Work Order Events</option>
                                    <option value="workorder.created">Work Order Created</option>
                                    <option value="workorder.status_updated">Work Order Status Updated</option>
                                    <option value="asset.*">All Asset Events</option>
                                    <option value="part.*">All Part Events</option>
                                </select>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                                    Secret (Optional)
                                    <span className="text-slate-400 font-normal lowercase tracking-normal">for HMAC signature validation</span>
                                </label>
                                <input 
                                    type="text" 
                                    value={newSecret}
                                    onChange={e => setNewSecret(e.target.value)}
                                    placeholder="Your custom secret token"
                                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[14px] font-medium outline-none focus:bg-white focus:border-primary/50 transition-colors"
                                />
                            </div>
                        </div>
                        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-end gap-3 bg-slate-50">
                            <button 
                                onClick={() => setIsAddModalOpen(false)}
                                className="px-5 py-2 text-[14px] font-bold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors"
                            >
                                Cancel
                            </button>
                            <button 
                                onClick={() => createWebhook.mutate({ url: newUrl, event: newEvent, secret: newSecret })}
                                disabled={!newUrl || createWebhook.isPending}
                                className="px-5 py-2 bg-primary hover:bg-primary/90 text-white text-[14px] font-bold rounded-xl shadow-sm transition-colors disabled:opacity-50"
                            >
                                {createWebhook.isPending ? 'Creating...' : 'Create Webhook'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
