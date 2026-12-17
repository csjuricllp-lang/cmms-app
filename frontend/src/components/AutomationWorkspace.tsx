import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Zap, Plus, Trash2, Power, Filter, 
    CheckCircle2, Clock, Bell, RefreshCw, X, ChevronDown, Sparkles
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useWorkflows, type WorkflowRule } from '../hooks/useWorkflows';
import { toast } from 'react-hot-toast';

export const AutomationWorkspace: React.FC = () => {
    const { workflows, isLoading, createWorkflow, updateWorkflow, deleteWorkflow } = useWorkflows();
    const [selectedEntity, setSelectedEntity] = useState<string>('ALL');
    const [isCreateOpen, setIsCreateOpen] = useState(false);

    // Form state for new rule
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [entity, setEntity] = useState<'WorkOrder' | 'Asset' | 'Part' | 'MaintenanceRequest'>('WorkOrder');
    const [trigger, setTrigger] = useState('CREATED');
    const [actionType, setActionType] = useState<'NOTIFY_USER' | 'UPDATE_FIELD'>('NOTIFY_USER');
    const [actionField, setActionField] = useState('priority');
    const [actionValue, setActionValue] = useState('HIGH');

    const triggerOptions: Record<string, { label: string; value: string }[]> = {
        WorkOrder: [
            { label: 'When a Work Order is created', value: 'CREATED' },
            { label: 'When Work Order status changes', value: 'STATUS_CHANGED' },
        ],
        Asset: [
            { label: 'When an Asset is created', value: 'CREATED' },
            { label: 'When Asset status changes (e.g. Down / Offline)', value: 'STATUS_CHANGED' },
        ],
        Part: [
            { label: 'When Part quantity drops below minimum (Low Stock)', value: 'LOW_STOCK' },
        ],
        MaintenanceRequest: [
            { label: 'When a Maintenance Request is submitted', value: 'request_created' },
            { label: 'When Request status changes', value: 'status_changed' },
            { label: 'When Request priority changes', value: 'priority_changed' },
        ],
    };

    const handleCreateRule = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) {
            toast.error('Please enter a rule name');
            return;
        }

        try {
            const actions = actionType === 'NOTIFY_USER' 
                ? [{ type: 'NOTIFY_USER', value: 'ORGANIZATION_ADMINS' }]
                : [{ type: 'UPDATE_FIELD', field: actionField, value: actionValue }];

            await createWorkflow.mutateAsync({
                name,
                description: description.trim() || undefined,
                entity,
                trigger,
                conditions: [],
                actions,
                isActive: true,
            });

            toast.success('Automation rule created successfully');
            setName('');
            setDescription('');
            setIsCreateOpen(false);
        } catch (error: any) {
            toast.error(error?.response?.data?.message || 'Failed to create automation rule');
        }
    };

    const filteredRules = workflows.filter(rule => {
        if (selectedEntity === 'ALL') return true;
        return rule.entity?.toLowerCase() === selectedEntity.toLowerCase();
    });

    const entityPills = [
        { id: 'ALL', label: 'All Entities' },
        { id: 'WorkOrder', label: 'Work Orders' },
        { id: 'Asset', label: 'Assets' },
        { id: 'Part', label: 'Parts & Stock' },
        { id: 'MaintenanceRequest', label: 'Requests' },
    ];

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-6">
                <div>
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                            <Zap className="w-5 h-5 text-primary" />
                        </div>
                        <h1 className="text-2xl font-black text-foreground tracking-tight">Workflow Automations</h1>
                    </div>
                    <p className="text-[14px] text-muted-foreground font-medium mt-1">
                        Configure automated triggers, real-time alert routing, and auto-progression rules.
                    </p>
                </div>

                <button 
                    onClick={() => setIsCreateOpen(true)}
                    className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white text-[13px] font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all active:scale-95 self-start md:self-auto"
                >
                    <Plus className="w-4 h-4" />
                    New Automation Rule
                </button>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
                {entityPills.map(pill => (
                    <button
                        key={pill.id}
                        onClick={() => setSelectedEntity(pill.id)}
                        className={cn(
                            "px-4 py-2 rounded-xl text-[12px] font-bold transition-all shrink-0 border",
                            selectedEntity === pill.id
                                ? "bg-primary text-white border-primary shadow-sm"
                                : "bg-card text-muted-foreground border-border hover:bg-muted/50"
                        )}
                    >
                        {pill.label}
                    </button>
                ))}
            </div>

            {/* Rules List */}
            {isLoading ? (
                <div className="p-12 text-center text-muted-foreground font-medium">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                    Loading automation rules...
                </div>
            ) : filteredRules.length === 0 ? (
                <div className="bg-card border-2 border-dashed border-border rounded-3xl p-12 text-center space-y-4">
                    <div className="w-14 h-14 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mx-auto">
                        <Zap className="w-7 h-7" />
                    </div>
                    <div className="space-y-1">
                        <h3 className="text-lg font-bold text-foreground">No Automation Rules Configured</h3>
                        <p className="text-[14px] text-muted-foreground max-w-md mx-auto">
                            Automate work order notifications, asset downtime alerts, and inventory re-order alerts to streamline operations.
                        </p>
                    </div>
                    <button
                        onClick={() => setIsCreateOpen(true)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white text-[13px] font-bold rounded-xl shadow-md hover:bg-primary/90 transition-all"
                    >
                        <Plus className="w-4 h-4" />
                        Create First Rule
                    </button>
                </div>
            ) : (
                <div className="space-y-3">
                    {filteredRules.map((rule) => (
                        <div 
                            key={rule.id}
                            className={cn(
                                "bg-card border rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm transition-all",
                                rule.isActive ? "border-border hover:border-primary/40" : "border-border opacity-70 bg-muted/20"
                            )}
                        >
                            <div className="flex items-start gap-4">
                                <div className={cn(
                                    "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5",
                                    rule.isActive ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                                )}>
                                    <Zap className="w-5 h-5" />
                                </div>
                                <div className="space-y-1.5">
                                    <div className="flex items-center gap-2.5 flex-wrap">
                                        <h3 className="text-[15px] font-bold text-foreground">{rule.name}</h3>
                                        <span className="px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider rounded-md bg-muted text-muted-foreground border border-border">
                                            {rule.entity}
                                        </span>
                                        <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-md bg-primary/10 text-primary border border-primary/20">
                                            Trigger: {rule.trigger}
                                        </span>
                                    </div>
                                    {rule.description && (
                                        <p className="text-[13px] text-muted-foreground line-clamp-1">{rule.description}</p>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center gap-3 self-end md:self-auto shrink-0">
                                <button
                                    onClick={() => updateWorkflow.mutate({ id: rule.id, isActive: !rule.isActive })}
                                    className={cn(
                                        "px-3.5 py-1.5 rounded-lg text-[12px] font-bold transition-all flex items-center gap-1.5",
                                        rule.isActive 
                                            ? "bg-emerald-50 text-emerald-600 border border-emerald-200 hover:bg-emerald-100" 
                                            : "bg-muted text-muted-foreground border border-border hover:bg-slate-200"
                                    )}
                                    title={rule.isActive ? 'Deactivate rule' : 'Activate rule'}
                                >
                                    <Power className="w-3.5 h-3.5" />
                                    {rule.isActive ? 'Active' : 'Paused'}
                                </button>
                                <button
                                    onClick={() => {
                                        if (confirm(`Delete automation rule "${rule.name}"?`)) {
                                            deleteWorkflow.mutate(rule.id, {
                                                onSuccess: () => toast.success('Rule deleted'),
                                                onError: () => toast.error('Failed to delete rule')
                                            });
                                        }
                                    }}
                                    className="p-2 text-muted-foreground hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                                    title="Delete rule"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Create Rule Modal */}
            <AnimatePresence>
                {isCreateOpen && (
                    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsCreateOpen(false)}
                            className="fixed inset-0 bg-black/40 backdrop-blur-sm"
                        />
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 10 }}
                            className="relative w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden z-10"
                        >
                            <div className="p-6 border-b border-border flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
                                        <Sparkles className="w-4 h-4" />
                                    </div>
                                    <h2 className="text-[17px] font-bold text-foreground">Create Automation Rule</h2>
                                </div>
                                <button 
                                    onClick={() => setIsCreateOpen(false)}
                                    className="p-1.5 hover:bg-muted rounded-lg text-muted-foreground transition-colors"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <form onSubmit={handleCreateRule} className="p-6 space-y-4">
                                <div className="space-y-1.5">
                                    <label className="text-[12px] font-bold text-foreground">Rule Name *</label>
                                    <input 
                                        type="text"
                                        required
                                        placeholder="e.g. Alert on Critical Downtime"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        className="w-full px-3.5 py-2.5 bg-background border border-border rounded-xl text-[13px] font-medium outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[12px] font-bold text-foreground">Description (Optional)</label>
                                    <input 
                                        type="text"
                                        placeholder="Describe what this automation does..."
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        className="w-full px-3.5 py-2.5 bg-background border border-border rounded-xl text-[13px] font-medium outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label className="text-[12px] font-bold text-foreground">Entity</label>
                                        <select 
                                            value={entity}
                                            onChange={(e) => {
                                                const newEntity = e.target.value as any;
                                                setEntity(newEntity);
                                                setTrigger(triggerOptions[newEntity][0].value);
                                            }}
                                            className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-[13px] font-medium outline-none focus:border-primary cursor-pointer"
                                        >
                                            <option value="WorkOrder">Work Order</option>
                                            <option value="Asset">Asset</option>
                                            <option value="Part">Part & Inventory</option>
                                            <option value="MaintenanceRequest">Maintenance Request</option>
                                        </select>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-[12px] font-bold text-foreground">Trigger</label>
                                        <select 
                                            value={trigger}
                                            onChange={(e) => setTrigger(e.target.value)}
                                            className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-[13px] font-medium outline-none focus:border-primary cursor-pointer"
                                        >
                                            {triggerOptions[entity]?.map(opt => (
                                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[12px] font-bold text-foreground">Action</label>
                                    <select 
                                        value={actionType}
                                        onChange={(e) => setActionType(e.target.value as any)}
                                        className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-[13px] font-medium outline-none focus:border-primary cursor-pointer"
                                    >
                                        <option value="NOTIFY_USER">Send Alert Notification</option>
                                        <option value="UPDATE_FIELD">Update Record Field Value</option>
                                    </select>
                                </div>

                                {actionType === 'UPDATE_FIELD' && (
                                    <div className="grid grid-cols-2 gap-4 p-3 bg-muted/30 rounded-xl border border-border">
                                        <div className="space-y-1">
                                            <label className="text-[11px] font-bold text-muted-foreground">Field to Update</label>
                                            <select 
                                                value={actionField}
                                                onChange={(e) => setActionField(e.target.value)}
                                                className="w-full px-2.5 py-1.5 bg-card border border-border rounded-lg text-[12px]"
                                            >
                                                <option value="priority">Priority</option>
                                                <option value="status">Status</option>
                                            </select>
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[11px] font-bold text-muted-foreground">New Value</label>
                                            <input 
                                                type="text"
                                                value={actionValue}
                                                onChange={(e) => setActionValue(e.target.value)}
                                                placeholder="e.g. HIGH"
                                                className="w-full px-2.5 py-1.5 bg-card border border-border rounded-lg text-[12px]"
                                            />
                                        </div>
                                    </div>
                                )}

                                <div className="pt-4 flex items-center justify-end gap-3 border-t border-border mt-4">
                                    <button
                                        type="button"
                                        onClick={() => setIsCreateOpen(false)}
                                        className="px-5 py-2 border border-border rounded-xl text-[13px] font-bold text-muted-foreground hover:bg-muted transition-all"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={createWorkflow.isPending}
                                        className="px-6 py-2 bg-primary text-white rounded-xl text-[13px] font-bold hover:bg-primary/90 transition-all shadow-md shadow-primary/20 disabled:opacity-50"
                                    >
                                        {createWorkflow.isPending ? 'Creating...' : 'Save Automation'}
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
};

