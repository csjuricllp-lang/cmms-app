import { useState, useEffect } from 'react';
import { 
    X, Loader2, ArrowRightLeft, Shield, AlertTriangle, 
    CheckCircle2, Clock, Wrench, Calendar, FileText, Check, Crown,
    Mail, UserPlus, Users, Copy, Sparkles, ExternalLink
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import toast from 'react-hot-toast';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoles } from '../hooks/useRoles';

interface HandoverModalProps {
    user: any;
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
}

export const HandoverModal = ({ user, isOpen, onClose, onSuccess }: HandoverModalProps) => {
    const queryClient = useQueryClient();
    const { roles, isLoadingRoles } = useRoles();

    // Mode: 'existing' team member or 'invite' new replacement via email
    const [successorMode, setSuccessorMode] = useState<'existing' | 'invite'>('existing');

    // Existing candidate selection
    const [targetUserId, setTargetUserId] = useState('');

    // New replacement invitation inputs
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteName, setInviteName] = useState('');
    const [inviteRoleId, setInviteRoleId] = useState('');

    // Ownership & Deactivation controls
    const [transferOwnerRole, setTransferOwnerRole] = useState(false);
    const [deactivate, setDeactivate] = useState(true);
    const [deactivationReason, setDeactivationReason] = useState('');

    // Completion / Success modal state (for invitation links and reassignment breakdown)
    const [completionData, setCompletionData] = useState<any>(null);
    const [copiedLink, setCopiedLink] = useState(false);

    const isUserOwner = (user?.roleName || user?.role || '').toUpperCase() === 'OWNER';

    // 1. Fetch live operational summary of the departing user
    const { data: summary, isLoading: isSummaryLoading } = useQuery({
        queryKey: ['operational-summary', user?.id],
        queryFn: async () => {
            if (!user?.id) return null;
            const res = await api.get(`/users/${user.id}/operational-summary`);
            return res.data;
        },
        enabled: isOpen && !!user?.id,
    });

    // 2. Fetch active candidates for existing team succession
    const { data: usersData, isLoading: isUsersLoading } = useQuery({
        queryKey: ['users', 'active-candidates'],
        queryFn: async () => {
            const res = await api.get('/users?status=active');
            const list = Array.isArray(res.data) ? res.data : (res.data?.items || []);
            return list.filter((u: any) => u.id !== user?.id && u.isActive !== false);
        },
        enabled: isOpen,
    });
    const candidates = usersData || [];

    // Initialize defaults when modal opens
    useEffect(() => {
        if (isOpen) {
            setSuccessorMode('existing');
            setTransferOwnerRole(isUserOwner);
            setDeactivate(true);
            setDeactivationReason(isUserOwner ? 'Owner Succession & Account Handover' : 'Personnel Handover & Succession');
            setTargetUserId('');
            setInviteEmail('');
            setInviteName('');
            setCompletionData(null);
            setCopiedLink(false);

            // Default inviteRoleId to current user's role if available
            if (user?.roleId) {
                setInviteRoleId(user.roleId);
            } else if (roles && roles.length > 0) {
                const matchingRole = roles.find(r => 
                    r.name.toLowerCase() === (user?.roleName || user?.role || '').toLowerCase()
                );
                if (matchingRole) {
                    setInviteRoleId(matchingRole.id);
                } else if (roles[0]) {
                    setInviteRoleId(roles[0].id);
                }
            }
        }
    }, [isOpen]);

    // Automatically select Owner role when transferring ownership
    useEffect(() => {
        if (transferOwnerRole && roles.length > 0) {
            const ownerRole = roles.find(r => r.name.toUpperCase() === 'OWNER');
            if (ownerRole) {
                setInviteRoleId(ownerRole.id);
            }
        }
    }, [transferOwnerRole, roles]);

    // Handover mutation
    const handoverMutation = useMutation({
        mutationFn: async () => {
            const isInvite = successorMode === 'invite';
            const payload: any = {
                targetUserId: !isInvite ? (targetUserId || undefined) : undefined,
                inviteEmail: isInvite ? inviteEmail.trim() : undefined,
                inviteName: isInvite ? (inviteName.trim() || undefined) : undefined,
                inviteRoleId: isInvite ? (inviteRoleId || undefined) : undefined,
                transferOwnerRole: isUserOwner && transferOwnerRole,
                deactivate,
                deactivationReason: deactivationReason.trim() || undefined,
            };
            const res = await api.post(`/users/${user.id}/handover`, payload);
            return res.data;
        },
        onSuccess: (data) => {
            // Invalidate queries across the app
            queryClient.invalidateQueries({ queryKey: ['users'] });
            queryClient.invalidateQueries({ queryKey: ['workOrders'] });
            queryClient.invalidateQueries({ queryKey: ['pmSchedules'] });
            queryClient.invalidateQueries({ queryKey: ['requests'] });
            queryClient.invalidateQueries({ queryKey: ['roles'] });
            queryClient.invalidateQueries({ queryKey: ['invitations'] });
            queryClient.invalidateQueries({ queryKey: ['audit-logs'] });

            const reassignedTotal = 
                (data.reassigned?.openWorkOrders || 0) +
                (data.reassigned?.activePMSchedules || 0) +
                (data.reassigned?.pendingRequests || 0) +
                (data.reassigned?.pendingApprovals || 0);

            if (data.invitation) {
                // If invitation was generated, display the sleek completion view with copyable link
                setCompletionData(data);
                toast.success(
                    reassignedTotal > 0
                        ? `Reassigned ${reassignedTotal} tasks & dispatched replacement invitation!`
                        : 'Replacement invitation generated successfully!'
                );
            } else {
                if (reassignedTotal > 0) {
                    toast.success(`Successfully reassigned ${reassignedTotal} active tasks & completed handover!`);
                } else if (data.targetUser?.receivedOwnership) {
                    toast.success(`Organization ownership successfully transferred to ${data.targetUser.name}!`);
                } else {
                    toast.success(`Handover completed successfully.`);
                }
                onSuccess?.();
                onClose();
            }
        },
        onError: (err: any) => {
            toast.error(err?.response?.data?.message || 'Failed to complete handover');
        }
    });

    if (!isOpen) return null;

    const totalActiveTasks = summary?.counts?.totalActiveTasks || 0;
    const hasActiveWork = totalActiveTasks > 0;
    const requiresSuccessor = hasActiveWork || (isUserOwner && transferOwnerRole);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (requiresSuccessor) {
            if (successorMode === 'existing' && !targetUserId) {
                toast.error('Please select an active team member to receive the active tasks and responsibilities.');
                return;
            }
            if (successorMode === 'invite') {
                if (!inviteEmail.trim()) {
                    toast.error('Please enter the replacement user\'s email address.');
                    return;
                }
                const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                if (!emailRegex.test(inviteEmail.trim())) {
                    toast.error('Please enter a valid email address.');
                    return;
                }
                if (inviteEmail.trim().toLowerCase() === (user?.email || '').toLowerCase()) {
                    toast.error('Cannot invite replacement using the outgoing member\'s email address.');
                    return;
                }
            }
        }

        handoverMutation.mutate();
    };

    const handleCopyInviteLink = () => {
        if (!completionData?.invitation?.token) return;
        const link = `${window.location.origin}/accept-invitation/${completionData.invitation.token}`;
        navigator.clipboard.writeText(link);
        setCopiedLink(true);
        toast.success('Invitation link copied to clipboard!');
        setTimeout(() => setCopiedLink(false), 2500);
    };

    return (
        <div 
            className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 font-outfit"
            onClick={(e) => {
                if (e.target === e.currentTarget && !handoverMutation.isPending) {
                    if (completionData) {
                        onSuccess?.();
                    }
                    onClose();
                }
            }}
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                className="bg-card w-full max-w-xl rounded-2xl shadow-2xl border border-border flex flex-col overflow-hidden max-h-[90vh]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-6 py-5 border-b border-border bg-muted/40 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-3">
                        <div className={cn(
                            "w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-md",
                            isUserOwner 
                                ? "bg-gradient-to-tr from-amber-500 to-yellow-500 shadow-amber-500/20"
                                : "bg-gradient-to-tr from-blue-600 to-indigo-600 shadow-primary/20"
                        )}>
                            {isUserOwner ? <Crown className="w-5 h-5" /> : <ArrowRightLeft className="w-5 h-5" />}
                        </div>
                        <div>
                            <h2 className="text-[18px] font-bold text-foreground">
                                {isUserOwner ? "Owner Succession & Handover" : "Task Handover & Deactivation"}
                            </h2>
                            <p className="text-[12px] text-muted-foreground">
                                Reassign active workload and transfer responsibilities from <span className="font-semibold text-foreground">{user?.name}</span> ({user?.roleName || user?.role || 'Member'})
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={() => {
                            if (completionData) onSuccess?.();
                            onClose();
                        }}
                        disabled={handoverMutation.isPending}
                        className="p-2 hover:bg-muted rounded-xl transition-colors text-muted-foreground disabled:opacity-50"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Content */}
                {completionData ? (
                    /* --- Completion Screen with Invitation Link & Summary --- */
                    <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
                        <div className="text-center space-y-3 py-2">
                            <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 text-emerald-600 mx-auto flex items-center justify-center shadow-lg shadow-emerald-500/10">
                                <CheckCircle2 className="w-8 h-8" />
                            </div>
                            <h3 className="text-xl font-black text-foreground">
                                Handover & Succession Complete!
                            </h3>
                            <p className="text-[13px] text-muted-foreground max-w-md mx-auto">
                                All active tasks and responsibilities have been safely transferred. An official invitation has been generated for the replacement.
                            </p>
                        </div>

                        {/* Invitation Link Box */}
                        {completionData.invitation && (
                            <div className="bg-muted/40 border border-border rounded-xl p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-foreground font-bold text-[13px]">
                                        <Mail className="w-4 h-4 text-primary" />
                                        <span>Replacement Invitation Link</span>
                                    </div>
                                    <span className="text-[11px] font-bold text-amber-700 bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                                        48h Expiration
                                    </span>
                                </div>

                                <p className="text-[12px] text-muted-foreground">
                                    Invitation dispatched to <strong className="text-foreground">{completionData.invitation.email}</strong>. You can also share the direct activation link below:
                                </p>

                                <div className="flex items-center gap-2">
                                    <input 
                                        type="text" 
                                        readOnly 
                                        value={`${window.location.origin}/accept-invitation/${completionData.invitation.token}`}
                                        className="flex-1 h-10 px-3 bg-card border border-border rounded-lg text-[12px] text-foreground font-mono select-all focus:outline-none"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleCopyInviteLink}
                                        className={cn(
                                            "h-10 px-4 rounded-lg font-bold text-[13px] flex items-center gap-1.5 transition-all shadow-sm shrink-0",
                                            copiedLink
                                                ? "bg-emerald-600 text-white"
                                                : "bg-primary text-white hover:bg-primary/90"
                                        )}
                                    >
                                        {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                                        <span>{copiedLink ? "Copied!" : "Copy Link"}</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Reassignment Breakdown */}
                        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                                Reassigned Workload Breakdown
                            </span>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                <div className="bg-muted/30 border border-border/70 rounded-lg p-2.5 text-center">
                                    <div className="text-[11px] font-bold text-blue-600 mb-0.5">Work Orders</div>
                                    <div className="text-[16px] font-black text-foreground">
                                        {completionData.reassigned?.openWorkOrders || 0}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground">Open / In-Progress</div>
                                </div>
                                <div className="bg-muted/30 border border-border/70 rounded-lg p-2.5 text-center">
                                    <div className="text-[11px] font-bold text-emerald-600 mb-0.5">PM Schedules</div>
                                    <div className="text-[16px] font-black text-foreground">
                                        {completionData.reassigned?.activePMSchedules || 0}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground">Recurring Tasks</div>
                                </div>
                                <div className="bg-muted/30 border border-border/70 rounded-lg p-2.5 text-center">
                                    <div className="text-[11px] font-bold text-amber-600 mb-0.5">Requests</div>
                                    <div className="text-[16px] font-black text-foreground">
                                        {completionData.reassigned?.pendingRequests || 0}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground">Pending Tickets</div>
                                </div>
                                <div className="bg-muted/30 border border-border/70 rounded-lg p-2.5 text-center">
                                    <div className="text-[11px] font-bold text-purple-600 mb-0.5">Approvals</div>
                                    <div className="text-[16px] font-black text-foreground">
                                        {completionData.reassigned?.pendingApprovals || 0}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground">PO Approvals</div>
                                </div>
                                <div className="bg-muted/30 border border-border/70 rounded-lg p-2.5 text-center">
                                    <div className="text-[11px] font-bold text-indigo-600 mb-0.5">Assets</div>
                                    <div className="text-[16px] font-black text-foreground">
                                        {completionData.reassigned?.managedAssets || 0}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground">Custodianships</div>
                                </div>
                                <div className="bg-muted/30 border border-border/70 rounded-lg p-2.5 text-center">
                                    <div className="text-[11px] font-bold text-rose-600 mb-0.5">Parts</div>
                                    <div className="text-[16px] font-black text-foreground">
                                        {completionData.reassigned?.managedParts || 0}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground">Inventory Items</div>
                                </div>
                            </div>
                        </div>

                        {/* Departing User Status Notice */}
                        {completionData.fromUser?.deactivated && (
                            <div className="p-3 bg-muted/40 border border-border rounded-xl text-[12px] text-muted-foreground flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>
                                    <strong>{user.name}</strong> was cleanly deactivated. Their past completed work orders and audit logs remain permanently preserved under their signature.
                                </span>
                            </div>
                        )}

                        <div className="pt-2 flex justify-end">
                            <button
                                type="button"
                                onClick={() => {
                                    onSuccess?.();
                                    onClose();
                                }}
                                className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-white font-bold rounded-xl text-[13px] shadow-lg shadow-primary/20 transition-all"
                            >
                                Done & Close
                            </button>
                        </div>
                    </div>
                ) : (
                    /* --- Standard Handover & Succession Form --- */
                    <form data-testid="handover-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
                        {/* Operational Summary */}
                        {isSummaryLoading ? (
                            <div className="py-8 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                                <span className="text-[13px] font-medium">Scanning active assignments...</span>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {/* Workload Metric Pills */}
                                <div className="bg-muted/30 border border-border rounded-xl p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                                            Current Workload Overview
                                        </span>
                                        <span className={cn(
                                            "text-[11px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider",
                                            hasActiveWork ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                        )}>
                                            {hasActiveWork ? `${totalActiveTasks} Active Tasks` : 'Clean Workload (0 Tasks)'}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                        <div className="bg-card border border-border/70 rounded-lg p-2.5 text-center">
                                            <div className="flex items-center justify-center gap-1 text-blue-600 mb-1">
                                                <Wrench className="w-3.5 h-3.5" />
                                                <span className="text-[11px] font-bold">Work Orders</span>
                                            </div>
                                            <div className="text-[18px] font-black text-foreground">
                                                {summary?.counts?.openWorkOrders || 0}
                                            </div>
                                            <div className="text-[10px] text-muted-foreground">Open / In-Progress</div>
                                        </div>

                                        <div className="bg-card border border-border/70 rounded-lg p-2.5 text-center">
                                            <div className="flex items-center justify-center gap-1 text-emerald-600 mb-1">
                                                <Calendar className="w-3.5 h-3.5" />
                                                <span className="text-[11px] font-bold">PM Schedules</span>
                                            </div>
                                            <div className="text-[18px] font-black text-foreground">
                                                {summary?.counts?.activePMSchedules || 0}
                                            </div>
                                            <div className="text-[10px] text-muted-foreground">Recurring Tasks</div>
                                        </div>

                                        <div className="bg-card border border-border/70 rounded-lg p-2.5 text-center">
                                            <div className="flex items-center justify-center gap-1 text-amber-600 mb-1">
                                                <FileText className="w-3.5 h-3.5" />
                                                <span className="text-[11px] font-bold">Requests</span>
                                            </div>
                                            <div className="text-[18px] font-black text-foreground">
                                                {summary?.counts?.pendingRequests || 0}
                                            </div>
                                            <div className="text-[10px] text-muted-foreground">Pending Tickets</div>
                                        </div>

                                        <div className="bg-card border border-border/70 rounded-lg p-2.5 text-center">
                                            <div className="flex items-center justify-center gap-1 text-purple-600 mb-1">
                                                <Shield className="w-3.5 h-3.5" />
                                                <span className="text-[11px] font-bold">Approvals</span>
                                            </div>
                                            <div className="text-[18px] font-black text-foreground">
                                                {summary?.counts?.pendingApprovals || 0}
                                            </div>
                                            <div className="text-[10px] text-muted-foreground">Waiting POs</div>
                                        </div>
                                    </div>
                                </div>

                                {/* Owner Succession Notice */}
                                {isUserOwner && (
                                    <div className="bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-950/40 dark:to-yellow-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4 space-y-2">
                                        <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-bold text-[14px]">
                                            <Crown className="w-4 h-4 text-amber-600 shrink-0" />
                                            Primary Owner Handover
                                        </div>
                                        <p className="text-[12px] text-amber-800 dark:text-amber-400 leading-relaxed">
                                            {user.name} currently holds the Organization <strong>OWNER</strong> role. Selecting a successor and transferring ownership will elevate the replacement to Owner, ensuring uninterrupted governance of your CMMS organization.
                                        </p>
                                        <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={transferOwnerRole}
                                                onChange={(e) => setTransferOwnerRole(e.target.checked)}
                                                className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-gray-300"
                                            />
                                            <span className="text-[13px] font-bold text-amber-900 dark:text-amber-200">
                                                Promote successor to Organization Owner
                                            </span>
                                        </label>
                                    </div>
                                )}

                                {/* Successor Options: Existing Team Member vs. + Invite New Replacement */}
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[12px] font-bold text-foreground/80 uppercase tracking-wider block">
                                            {requiresSuccessor ? "Choose Successor (Required)" : "Assign Successor (Optional)"}
                                        </label>
                                    </div>

                                    {/* Segmented Control / Tabs */}
                                    <div className="grid grid-cols-2 p-1 bg-muted/60 border border-border rounded-xl">
                                        <button
                                            type="button"
                                            onClick={() => setSuccessorMode('existing')}
                                            className={cn(
                                                "py-2 px-3 rounded-lg text-[13px] font-bold flex items-center justify-center gap-2 transition-all",
                                                successorMode === 'existing'
                                                    ? "bg-card text-foreground shadow-sm"
                                                    : "text-muted-foreground hover:text-foreground"
                                            )}
                                        >
                                            <Users className="w-4 h-4" />
                                            <span>Existing Member</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setSuccessorMode('invite')}
                                            className={cn(
                                                "py-2 px-3 rounded-lg text-[13px] font-bold flex items-center justify-center gap-2 transition-all",
                                                successorMode === 'invite'
                                                    ? "bg-card text-primary shadow-sm"
                                                    : "text-muted-foreground hover:text-foreground"
                                            )}
                                        >
                                            <UserPlus className="w-4 h-4" />
                                            <span>+ Invite Replacement</span>
                                        </button>
                                    </div>

                                    {/* Tab 1: Existing Member Selection */}
                                    {successorMode === 'existing' ? (
                                        <div className="space-y-2 pt-1">
                                            {isUsersLoading ? (
                                                <div className="h-11 bg-muted/40 rounded-xl animate-pulse" />
                                            ) : candidates.length === 0 ? (
                                                <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-amber-800 dark:text-amber-300 text-[13px] flex items-center gap-2.5">
                                                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                                                    <span>No other active team members found. Click <strong>&quot;+ Invite Replacement&quot;</strong> above to invite a replacement via email.</span>
                                                </div>
                                            ) : (
                                                <select
                                                    value={targetUserId}
                                                    onChange={(e) => setTargetUserId(e.target.value)}
                                                    className="w-full h-11 px-3 bg-card border border-border rounded-xl text-[14px] font-medium text-foreground focus:outline-none focus:border-primary/80 focus:ring-4 focus:ring-primary/10 transition-all"
                                                    required={requiresSuccessor && successorMode === 'existing'}
                                                >
                                                    <option value="">-- Choose active team member --</option>
                                                    {candidates.map((c: any) => (
                                                        <option key={c.id} value={c.id}>
                                                            {c.name} — {c.accountType || c.roleName || c.role || 'Member'} ({c.email})
                                                        </option>
                                                    ))}
                                                </select>
                                            )}
                                        </div>
                                    ) : (
                                        /* Tab 2: Invite New Replacement via Email */
                                        <div className="space-y-3.5 pt-1 bg-muted/20 border border-border/80 rounded-xl p-4">
                                            <div className="space-y-1.5">
                                                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                                                    Replacement Email <span className="text-rose-500">*</span>
                                                </label>
                                                <div className="relative">
                                                    <Mail className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
                                                    <input
                                                        type="email"
                                                        value={inviteEmail}
                                                        onChange={(e) => setInviteEmail(e.target.value)}
                                                        placeholder="replacement@company.com"
                                                        className="w-full h-10 pl-9 pr-3 bg-card border border-border rounded-lg text-[13px] text-foreground focus:outline-none focus:border-primary/80 focus:ring-2 focus:ring-primary/10 transition-colors"
                                                        required={requiresSuccessor && successorMode === 'invite'}
                                                    />
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <div className="space-y-1.5">
                                                    <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                                                        Full Name (Optional)
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={inviteName}
                                                        onChange={(e) => setInviteName(e.target.value)}
                                                        placeholder="e.g. John Doe"
                                                        className="w-full h-10 px-3 bg-card border border-border rounded-lg text-[13px] text-foreground focus:outline-none focus:border-primary/80 focus:ring-2 focus:ring-primary/10 transition-colors"
                                                    />
                                                </div>

                                                <div className="space-y-1.5">
                                                    <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                                                        Assigned Role
                                                    </label>
                                                    {isUserOwner && transferOwnerRole ? (
                                                        <div className="h-10 px-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg text-[13px] font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                                                            <Crown className="w-4 h-4 text-amber-600" />
                                                            <span>OWNER (Primary Governance)</span>
                                                        </div>
                                                    ) : (
                                                        <select
                                                            value={inviteRoleId}
                                                            onChange={(e) => setInviteRoleId(e.target.value)}
                                                            disabled={isLoadingRoles}
                                                            className="w-full h-10 px-3 bg-card border border-border rounded-lg text-[13px] font-medium text-foreground focus:outline-none focus:border-primary/80 focus:ring-2 focus:ring-primary/10 transition-colors disabled:opacity-50"
                                                        >
                                                            {roles.map((r: any) => (
                                                                <option key={r.id} value={r.id}>
                                                                    {r.name}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    )}
                                                </div>
                                            </div>

                                            <p className="text-[11px] text-muted-foreground leading-relaxed pt-1">
                                                An invitation email will be dispatched with a secure 48-hour activation link. Open tasks will immediately be assigned to this successor, taking effect as soon as they set their password.
                                            </p>
                                        </div>
                                    )}

                                    <p className="text-[11px] text-muted-foreground pt-1">
                                        All open work orders, PM schedules, and pending requests will be reassigned to this member. Historical completed work logs will remain stamped with {user.name}&apos;s name for audit integrity.
                                    </p>
                                </div>

                                {/* Deactivation Toggle */}
                                <div className="pt-2 border-t border-border/60 space-y-3">
                                    <label className="flex items-center gap-3 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={deactivate}
                                            onChange={(e) => setDeactivate(e.target.checked)}
                                            className="w-4 h-4 rounded text-primary focus:ring-primary/20 border-gray-300"
                                        />
                                        <div>
                                            <span className="text-[13px] font-bold text-foreground block">
                                                Deactivate {user.name} upon completing handover
                                            </span>
                                            <span className="text-[11px] text-muted-foreground block">
                                                Immediately frees up their paid license seat so your replacement can take over without subscription limits.
                                            </span>
                                        </div>
                                    </label>

                                    {deactivate && (
                                        <div className="space-y-1.5 pt-1">
                                            <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                                                Departure Reason (Audit Record)
                                            </label>
                                            <input
                                                type="text"
                                                value={deactivationReason}
                                                onChange={(e) => setDeactivationReason(e.target.value)}
                                                placeholder="e.g. Retirement / Replaced by new hire"
                                                className="w-full h-10 px-3 bg-muted/40 border border-border rounded-lg text-[13px] text-foreground focus:bg-card focus:outline-none focus:border-primary/80 transition-colors"
                                            />
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Footer Actions */}
                        <div className="flex items-center justify-end gap-3 pt-4 border-t border-border shrink-0">
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={handoverMutation.isPending}
                                className="px-4 py-2.5 rounded-xl border border-border text-[13px] font-bold text-muted-foreground hover:bg-muted transition-colors disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={
                                    handoverMutation.isPending || 
                                    (requiresSuccessor && successorMode === 'existing' && !targetUserId) ||
                                    (requiresSuccessor && successorMode === 'invite' && !inviteEmail.trim())
                                }
                                className={cn(
                                    "px-5 py-2.5 rounded-xl text-[13px] font-bold text-white shadow-lg flex items-center gap-2 transition-all disabled:opacity-50",
                                    isUserOwner
                                        ? "bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-700 hover:to-yellow-700 shadow-amber-500/20"
                                        : "bg-primary hover:bg-primary/90 shadow-primary/20"
                                )}
                            >
                                {handoverMutation.isPending ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>Processing Handover...</span>
                                    </>
                                ) : (
                                    <>
                                        {successorMode === 'invite' ? <Mail className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                                        <span>
                                            {successorMode === 'invite' 
                                                ? (deactivate ? "Invite Replacement & Deactivate" : "Send Replacement Invitation")
                                                : (deactivate ? "Complete Handover & Deactivate" : "Transfer Tasks & Responsibilities")
                                            }
                                        </span>
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                )}
            </motion.div>
        </div>
    );
};
