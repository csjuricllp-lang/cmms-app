import { MemberFlagBadges } from './MemberFlagBadges';
import { useState } from 'react';
import { 
    X, Phone, Mail, Clock, Trash2, Edit2, IndianRupee, Building, Power, RefreshCw, 
    Copy, Check, AlertTriangle, Shield, ArrowRightLeft, Crown, Activity, Wrench, 
    Calendar, FileText, ExternalLink, Users2, MapPin, Loader2, CheckCircle2, UserPlus,
    Tag, Award, Briefcase
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import toast from 'react-hot-toast';
import { EditUserModal } from './EditUserModal';
import { ConfirmationModal } from './ConfirmationModal';
import { HandoverModal } from './HandoverModal';
import { cn } from '../lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { getTechnicianShiftStatus, formatWorkDays } from '../utils/shiftUtils';

interface UserInspectorProps {
    user: any;
    onClose: () => void;
}

type InspectorTab = 'overview' | 'activity' | 'assignments';

export const UserInspector = ({ user, onClose }: UserInspectorProps) => {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState<InspectorTab>('overview');
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [showHandoverModal, setShowHandoverModal] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);
    const [deactivationReason, setDeactivationReason] = useState('');
    const [blockingError, setBlockingError] = useState<{ openWorkOrders?: number; activePMSchedules?: number; pendingApprovals?: number } | null>(null);
    const [copiedLink, setCopiedLink] = useState(false);

    const isInvitation = !!user.isInvitation;

    // Fetch authoritative live profile details (locations, categories, skills, rates)
    const { data: userDetails } = useQuery({
        queryKey: ['user-detail', user?.id],
        queryFn: async () => {
            if (!user?.id || isInvitation) return null;
            const res = await api.get(`/users/${user.id}`);
            return res.data;
        },
        enabled: !isInvitation && !!user?.id,
    });

    const activeUser = userDetails ? { ...user, ...userDetails } : user;
    const isUserOwner = (activeUser.roleName || activeUser.role || '').toUpperCase() === 'OWNER';

    // 1. Fetch live operational summary (Work Orders, PMs, Requests, Teams)
    const { data: summary, isLoading: isSummaryLoading } = useQuery({
        queryKey: ['user-operational-summary', user?.id],
        queryFn: async () => {
            if (!user?.id || isInvitation) return null;
            const res = await api.get(`/users/${user.id}/operational-summary`);
            return res.data;
        },
        enabled: !isInvitation && !!user?.id,
    });

    // 2. Fetch live user activity / audit logs
    const { data: auditData, isLoading: isAuditLoading } = useQuery({
        queryKey: ['user-audit-logs', user?.id],
        queryFn: async () => {
            if (!user?.id || isInvitation) return [];
            try {
                const res = await api.get(`/audit-logs?userId=${user.id}&limit=20`);
                return res.data?.items || [];
            } catch (err) {
                return [];
            }
        },
        enabled: !isInvitation && !!user?.id && activeTab === 'activity',
    });

    const auditLogs = auditData || [];

    // Resend Invitation Mutation (48-Hour Clock Reset)
    const resendMutation = useMutation({
        mutationFn: async () => {
            return api.post(`/invitations/${user.id}/resend`);
        },
        onSuccess: () => {
            toast.success("Invitation resent! 48-hour expiration clock reset.");
            queryClient.invalidateQueries({ queryKey: ['invitations'] });
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to resend invitation');
        }
    });

    // Revoke Invitation Mutation
    const revokeInvitationMutation = useMutation({
        mutationFn: async () => {
            return api.delete(`/invitations/${user.id}`);
        },
        onSuccess: () => {
            toast.success('Invitation cancelled successfully');
            queryClient.invalidateQueries({ queryKey: ['invitations'] });
            onClose();
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to cancel invitation');
        }
    });

    // Delete / Remove Member Mutation
    const deleteMutation = useMutation({
        mutationFn: async () => {
            return api.delete(`/users/${user.id}`);
        },
        onSuccess: () => {
            toast.success('User membership removed successfully');
            queryClient.invalidateQueries({ queryKey: ['users'] });
            setShowDeleteConfirm(false);
            onClose();
        },
        onError: (error: any) => {
            setShowDeleteConfirm(false);
            if (error.response?.status === 409 && error.response?.data?.blockingEntities) {
                setBlockingError(error.response.data.blockingEntities);
            } else {
                toast.error(error.response?.data?.message || 'Failed to remove user');
            }
        }
    });

    // Toggle Active Status Mutation (Deactivate / Reactivate)
    const toggleStatusMutation = useMutation({
        mutationFn: async () => {
            return api.patch(`/users/${user.id}`, { 
                isActive: !user.isActive,
                ...( !user.isActive ? {} : { deactivationReason } )
            });
        },
        onSuccess: () => {
            toast.success(`User ${user.isActive ? 'deactivated' : 'activated'} successfully`);
            queryClient.invalidateQueries({ queryKey: ['users'] });
            setShowDeactivateConfirm(false);
            setDeactivationReason('');
            onClose();
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || `Failed to ${user.isActive ? 'deactivate' : 'activate'} user`);
            setShowDeactivateConfirm(false);
            setDeactivationReason('');
        }
    });

    const handleCopyInviteLink = () => {
        if (!user.invitationToken) return;
        const link = `${window.location.origin}/accept-invitation/${user.invitationToken}`;
        navigator.clipboard.writeText(link);
        setCopiedLink(true);
        toast.success("Invitation link copied to clipboard");
        setTimeout(() => setCopiedLink(false), 2500);
    };

    const getRemainingHours = () => {
        if (!user.expiresAt) return null;
        const diff = new Date(user.expiresAt).getTime() - Date.now();
        const hours = Math.round(diff / (1000 * 60 * 60));
        return hours;
    };

    const remainingHours = getRemainingHours();
    const totalActiveTasks = summary?.counts?.totalActiveTasks || user.activeWoCount || 0;

    const getAuditIcon = (action: string) => {
        if (action.includes('WORK_ORDER')) return <Wrench className="w-3.5 h-3.5 text-blue-500" />;
        if (action.includes('ASSET')) return <Building className="w-3.5 h-3.5 text-purple-500" />;
        if (action.includes('LOCATION')) return <MapPin className="w-3.5 h-3.5 text-emerald-500" />;
        if (action.includes('USER') || action.includes('ROLE')) return <Shield className="w-3.5 h-3.5 text-amber-500" />;
        return <Activity className="w-3.5 h-3.5 text-slate-400" />;
    };

    return (
        <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[1000] flex items-center justify-end"
            onClick={onClose}
        >
            <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="w-full max-w-[560px] h-full bg-card shadow-2xl flex flex-col font-outfit border-l border-border"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="bg-muted/40 px-7 py-6 border-b border-border flex items-start justify-between shrink-0">
                    <div className="flex items-center gap-4">
                        <div className={cn(
                            "w-14 h-14 rounded-2xl flex items-center justify-center text-white text-[20px] font-black shadow-lg",
                            isInvitation 
                                ? "bg-gradient-to-tr from-amber-500 to-orange-500 shadow-amber-500/20"
                                : isUserOwner
                                    ? "bg-gradient-to-tr from-amber-500 to-yellow-500 shadow-amber-500/20 text-white"
                                    : "bg-gradient-to-tr from-blue-500 to-indigo-600 shadow-primary/20"
                        )}>
                            {isUserOwner ? (
                                <Crown className="w-7 h-7" />
                            ) : (
                                (activeUser.name || 'U').split(' ').map((n: string) => n[0]).join('').substring(0, 2)
                            )}
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-2xl font-bold text-foreground tracking-tight">{activeUser.name}</h2>
                                {isUserOwner && (
                                    <span className="p-1 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400" title="Primary Organization Owner">
                                        <Crown className="w-4 h-4" />
                                    </span>
                                )}
                            </div>
                            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                                {isUserOwner ? (
                                    <span className="flex items-center gap-1 text-[11px] font-black text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 border border-amber-300/60 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                                        <Crown className="w-3 h-3 text-amber-600" />
                                        OWNER
                                    </span>
                                ) : (
                                    <span className="text-[11px] font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded-full border border-primary/20 uppercase tracking-widest">
                                        {activeUser.jobTitle || activeUser.roleName || activeUser.role || 'Member'}
                                    </span>
                                )}
                                
                                {isInvitation ? (
                                    remainingHours !== null && remainingHours > 0 ? (
                                        <span className="flex items-center gap-1 text-[11px] font-bold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full uppercase tracking-wider">
                                            <div className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                                            Pending ({remainingHours}h left)
                                        </span>
                                    ) : (
                                        <span className="flex items-center gap-1 text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full uppercase tracking-wider">
                                            <div className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                            Invite Expired
                                        </span>
                                    )
                                ) : activeUser.isActive ? (
                                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-full uppercase tracking-widest">
                                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                        Active
                                    </span>
                                ) : (
                                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 border border-slate-200 px-2.5 py-0.5 rounded-full uppercase tracking-widest">
                                        <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                        Inactive
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                    
                    <div className="flex items-center gap-2">
                        {isInvitation ? (
                            <>
                                <button 
                                    onClick={() => resendMutation.mutate()}
                                    disabled={resendMutation.isPending}
                                    className="p-2.5 bg-card border border-border rounded-xl hover:bg-amber-50 hover:text-amber-600 transition-colors shadow-sm text-muted-foreground disabled:opacity-50"
                                    title="Resend Invitation (Reset 48h Clock)"
                                >
                                    <RefreshCw className={`w-4 h-4 ${resendMutation.isPending ? 'animate-spin text-amber-600' : ''}`} />
                                </button>
                                <button 
                                    onClick={handleCopyInviteLink}
                                    className="p-2.5 bg-card border border-border rounded-xl hover:bg-blue-50 hover:text-blue-600 transition-colors shadow-sm text-muted-foreground"
                                    title="Copy Invite Link"
                                >
                                    {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                                </button>
                                <button 
                                    onClick={() => revokeInvitationMutation.mutate()}
                                    disabled={revokeInvitationMutation.isPending}
                                    className="p-2.5 bg-card border border-border rounded-xl hover:bg-red-50 hover:text-red-600 transition-colors shadow-sm text-muted-foreground disabled:opacity-50"
                                    title="Cancel Invitation"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </>
                        ) : (
                            <>
                                <button 
                                    onClick={() => setIsEditModalOpen(true)}
                                    className="p-2.5 bg-card border border-border rounded-xl hover:bg-muted hover:text-primary transition-colors shadow-sm text-muted-foreground"
                                    title="Edit Profile & Permissions"
                                >
                                    <Edit2 className="w-4 h-4" />
                                </button>

                                {user.isActive && (
                                    <button
                                        onClick={() => setShowHandoverModal(true)}
                                        className={cn(
                                            "p-2.5 border rounded-xl transition-colors shadow-sm",
                                            isUserOwner
                                                ? "bg-amber-50 border-amber-300 text-amber-700 hover:bg-amber-100"
                                                : "bg-card border-border text-muted-foreground hover:bg-blue-50 hover:border-blue-200 hover:text-blue-600"
                                        )}
                                        title={isUserOwner ? "Owner Succession & Task Handover" : "Handover Active Tasks & Reassign"}
                                    >
                                        {isUserOwner ? (
                                            <Crown className="w-4 h-4 text-amber-600" />
                                        ) : (
                                            <ArrowRightLeft className="w-4 h-4" />
                                        )}
                                    </button>
                                )}

                                <button 
                                    onClick={() => {
                                        if (user.isActive) {
                                            setShowHandoverModal(true);
                                        } else {
                                            toggleStatusMutation.mutate();
                                        }
                                    }}
                                    disabled={toggleStatusMutation.isPending}
                                    className={`p-2.5 bg-card border border-border rounded-xl transition-colors shadow-sm disabled:opacity-50 text-muted-foreground ${user.isActive ? 'hover:bg-amber-50 hover:border-amber-200 hover:text-amber-600' : 'hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-600'}`}
                                    title={user.isActive ? "Deactivate / Handover User" : "Activate User"}
                                >
                                    <Power className="w-4 h-4" />
                                </button>
                                <button 
                                    onClick={() => setShowDeleteConfirm(true)}
                                    disabled={deleteMutation.isPending}
                                    className="p-2.5 bg-card border border-border rounded-xl hover:bg-red-50 hover:border-red-200 hover:text-red-600 transition-colors shadow-sm text-muted-foreground disabled:opacity-50"
                                    title="Remove User"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </>
                        )}
                        <div className="w-px h-6 bg-border mx-1" />
                        <button onClick={onClose} className="p-2 hover:bg-muted rounded-xl transition-colors text-muted-foreground">
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Enterprise Navigation Tabs */}
                {!isInvitation && (
                    <div className="flex items-center gap-1 px-7 border-b border-border bg-card shrink-0">
                        <button
                            type="button"
                            onClick={() => setActiveTab('overview')}
                            className={cn(
                                "py-3 px-3 text-[13px] font-bold border-b-2 transition-all flex items-center gap-2",
                                activeTab === 'overview'
                                    ? "border-primary text-primary"
                                    : "border-transparent text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <Shield className="w-4 h-4" />
                            Overview & Role
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('activity')}
                            className={cn(
                                "py-3 px-3 text-[13px] font-bold border-b-2 transition-all flex items-center gap-2",
                                activeTab === 'activity'
                                    ? "border-primary text-primary"
                                    : "border-transparent text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <Activity className="w-4 h-4" />
                            Activity Log
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('assignments')}
                            className={cn(
                                "py-3 px-3 text-[13px] font-bold border-b-2 transition-all flex items-center gap-2",
                                activeTab === 'assignments'
                                    ? "border-primary text-primary"
                                    : "border-transparent text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <Wrench className="w-4 h-4" />
                            Active Tasks
                            {totalActiveTasks > 0 && (
                                <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-black bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                                    {totalActiveTasks}
                                </span>
                            )}
                        </button>
                    </div>
                )}

                {/* Content Area */}
                <div className="flex-1 overflow-y-auto custom-scrollbar p-7 space-y-6">
                    
                    {/* Invitation Pending Banner */}
                    {isInvitation && (
                        <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl p-5 shadow-sm space-y-3">
                            <div className="flex items-center gap-3 text-amber-800 font-bold text-[14px]">
                                <Clock className="w-5 h-5 text-amber-600 shrink-0" />
                                {remainingHours !== null && remainingHours > 0 
                                    ? `Invitation Expires in ${remainingHours} Hours` 
                                    : 'Invitation Expired (No Response within 48 Hours)'}
                            </div>
                            <p className="text-[12px] text-amber-700 leading-relaxed">
                                {remainingHours !== null && remainingHours > 0
                                    ? 'The invitee has received an onboarding link. If they do not respond or lose their email, you can resend the invite anytime to reset the 48-hour expiration window.'
                                    : 'This invitation has passed the 48-hour acceptance window. Click "Resend Invitation" below to rotate the secure token and issue a fresh 48-hour invitation.'}
                            </p>
                            <div className="flex items-center gap-3 pt-1">
                                <button
                                    onClick={() => resendMutation.mutate()}
                                    disabled={resendMutation.isPending}
                                    className="px-4 py-2 bg-amber-600 text-white rounded-xl text-[12px] font-bold hover:bg-amber-700 transition-colors shadow-sm flex items-center gap-2 disabled:opacity-50"
                                >
                                    <RefreshCw className={`w-3.5 h-3.5 ${resendMutation.isPending ? 'animate-spin' : ''}`} />
                                    Resend Invite Now
                                </button>
                                {user.invitationToken && (
                                    <button
                                        onClick={handleCopyInviteLink}
                                        className="px-4 py-2 bg-white border border-amber-300 text-amber-800 rounded-xl text-[12px] font-bold hover:bg-amber-100/50 transition-colors shadow-sm flex items-center gap-2"
                                    >
                                        {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                        Copy Link
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {/* TAB 1: OVERVIEW */}
                    {(!isInvitation && activeTab === 'overview') && (
                        <div className="space-y-6">
                            {/* OWNER Information Banner */}
                            {isUserOwner && (
                                <div className="bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-transparent border border-amber-500/30 rounded-2xl p-5 shadow-sm space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-300 font-bold text-[15px]">
                                            <Crown className="w-5 h-5 text-amber-500 shrink-0" />
                                            Primary Organization Owner
                                        </div>
                                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/30">
                                            Top Governance
                                        </span>
                                    </div>
                                    <p className="text-[12px] text-muted-foreground leading-relaxed">
                                        Jose Plakkeel holds supreme organization authority: billing administrator, team succession controller, and full access across all 59 CMMS functional permissions.
                                    </p>
                                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-amber-500/20">
                                        <span className="px-2.5 py-1 rounded-lg bg-card/80 border border-border text-[11px] font-bold text-foreground flex items-center gap-1.5 shadow-xs">
                                            <Shield className="w-3.5 h-3.5 text-emerald-500" /> All Permissions Enabled
                                        </span>
                                        <span className="px-2.5 py-1 rounded-lg bg-card/80 border border-border text-[11px] font-bold text-foreground flex items-center gap-1.5 shadow-xs">
                                            <Building className="w-3.5 h-3.5 text-blue-500" /> Root Tenant Admin
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setShowHandoverModal(true)}
                                            className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold transition-colors ml-auto shadow-sm flex items-center gap-1.5"
                                        >
                                            <Crown className="w-3.5 h-3.5" />
                                            Transfer Ownership
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Personnel Handover & Replacement Card for Technicians, Managers, Requesters */}
                            {user.isActive && !isUserOwner && (
                                <div className="bg-gradient-to-r from-blue-50/70 to-indigo-50/70 dark:from-blue-950/30 dark:to-indigo-950/30 border border-blue-200/80 dark:border-blue-900/60 rounded-2xl p-4 space-y-2.5">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2 text-blue-900 dark:text-blue-300 font-bold text-[14px]">
                                            <ArrowRightLeft className="w-4 h-4 text-blue-600 shrink-0" />
                                            <span>Personnel Handover & Replacement</span>
                                        </div>
                                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200 border border-blue-300/40">
                                            {user.jobTitle || user.roleName || user.role || 'Member'}
                                        </span>
                                    </div>
                                    <p className="text-[12px] text-muted-foreground leading-relaxed">
                                        Reassign active work orders, recurring PM schedules, and requests from <strong className="text-foreground">{user.name}</strong> to an existing member or invite a new replacement via email while cleanly deactivating this account.
                                    </p>
                                    <div className="flex items-center justify-end pt-1">
                                        <button
                                            type="button"
                                            onClick={() => setShowHandoverModal(true)}
                                            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[12px] font-bold transition-all shadow-sm flex items-center gap-1.5"
                                        >
                                            <UserPlus className="w-3.5 h-3.5" />
                                            <span>Handover & Replace</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Live Workload Metrics Grid */}
                            <div>
                                <h3 className="text-[12px] font-black text-muted-foreground uppercase tracking-[0.15em] border-b border-border pb-2.5 mb-3 flex items-center justify-between">
                                    <span>Operational Workload Overview</span>
                                    {isSummaryLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />}
                                </h3>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                    <div className="bg-muted/40 border border-border rounded-xl p-3 text-center">
                                        <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-0.5">Work Orders</div>
                                        <div className="text-[18px] font-black text-foreground">
                                            {summary?.counts?.openWorkOrders ?? (user.activeWoCount || 0)}
                                        </div>
                                        <div className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">Active Assigned</div>
                                    </div>
                                    <div className="bg-muted/40 border border-border rounded-xl p-3 text-center">
                                        <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-0.5">PM Schedules</div>
                                        <div className="text-[18px] font-black text-foreground">
                                            {summary?.counts?.activePMSchedules ?? 0}
                                        </div>
                                        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">Recurring PMs</div>
                                    </div>
                                    <div className="bg-muted/40 border border-border rounded-xl p-3 text-center">
                                        <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-0.5">Requests</div>
                                        <div className="text-[18px] font-black text-foreground">
                                            {summary?.counts?.pendingRequests ?? 0}
                                        </div>
                                        <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">Pending Tickets</div>
                                    </div>
                                    <div className="bg-muted/40 border border-border rounded-xl p-3 text-center">
                                        <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-0.5">Teams</div>
                                        <div className="text-[18px] font-black text-foreground">
                                            {summary?.counts?.teamsCount ?? (user.teams?.length || 0)}
                                        </div>
                                        <div className="text-[10px] text-purple-600 dark:text-purple-400 font-semibold">Assigned Teams</div>
                                    </div>
                                </div>
                            </div>

                            {/* Key Rates */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-muted/40 rounded-2xl p-4 border border-border flex items-start gap-3.5">
                                    <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 shrink-0">
                                        <IndianRupee className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-[11px] font-black text-muted-foreground uppercase tracking-widest mb-1">Labor Cost (H)</p>
                                        <p className="text-[16px] font-bold text-foreground">
                                            {activeUser.hourlyRate ? `₹${Number(activeUser.hourlyRate).toFixed(2)}/hr` : 'Not Set'}
                                        </p>
                                    </div>
                                </div>
                                <div className="bg-muted/40 rounded-2xl p-4 border border-border flex items-start gap-3.5">
                                    <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/60 flex items-center justify-center text-primary shrink-0">
                                        <Building className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-[11px] font-black text-muted-foreground uppercase tracking-widest mb-1">Billing Rate (H)</p>
                                        <p className="text-[16px] font-bold text-foreground">
                                            {activeUser.companyRate ? `$${Number(activeUser.companyRate).toFixed(2)}/hr` : 'Not Set'}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Work Shift & Roster Schedule Card */}
                            <div>
                                <h3 className="text-[12px] font-black text-muted-foreground uppercase tracking-[0.15em] border-b border-border pb-2.5 mb-3 flex items-center justify-between">
                                    <span>Work Shift & Roster Schedule</span>
                                    {activeUser.shift && (
                                        <span className="text-[11px] font-bold text-muted-foreground">
                                            {formatWorkDays(activeUser.shift.workDays || [])}
                                        </span>
                                    )}
                                </h3>
                                {activeUser.shift ? (() => {
                                    const shiftStatus = getTechnicianShiftStatus(activeUser);
                                    return (
                                        <div className="bg-card border border-border rounded-2xl p-4 shadow-xs space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <div 
                                                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-sm shrink-0 shadow-sm"
                                                        style={{ backgroundColor: activeUser.shift.color || '#3B82F6' }}
                                                    >
                                                        <Clock className="w-5 h-5" />
                                                    </div>
                                                    <div>
                                                        <h4 className="text-[15px] font-bold text-foreground">
                                                            {activeUser.shift.name}
                                                        </h4>
                                                        <p className="text-[12px] text-muted-foreground font-semibold">
                                                            {activeUser.shift.startTime} – {activeUser.shift.endTime} • {formatWorkDays(activeUser.shift.workDays || [])}
                                                        </p>
                                                    </div>
                                                </div>
                                                {shiftStatus.isOnShift ? (
                                                    <span className="px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[11px] font-bold flex items-center gap-1.5 shadow-2xs">
                                                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                                        On Shift (Working)
                                                    </span>
                                                ) : (
                                                    <span className="px-3 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-full text-[11px] font-bold flex items-center gap-1.5">
                                                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                                                        Off Shift
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-[12px] text-muted-foreground bg-muted/30 rounded-xl p-2.5 border border-border/50">
                                                <span>Live Status: </span>
                                                <strong className="text-foreground">{shiftStatus.reason}</strong>
                                            </div>
                                        </div>
                                    );
                                })() : (
                                    <div className="bg-muted/30 border border-border rounded-2xl p-4 text-center">
                                        <p className="text-[13px] font-bold text-muted-foreground">Flexible Availability</p>
                                        <p className="text-[11px] text-muted-foreground/80 mt-0.5">
                                            No fixed roster hours. Available for standard scheduling or emergency dispatch.
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Contact Info */}
                            <div>
                                <h3 className="text-[12px] font-black text-muted-foreground uppercase tracking-[0.15em] border-b border-border pb-2.5 mb-3">
                                    Contact & Identity
                                </h3>
                                <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs divide-y divide-border">
                                    <div className="p-4 flex items-center hover:bg-muted/30 transition-colors">
                                        <div className="w-1/3 flex items-center gap-3 text-[13px] font-bold text-muted-foreground">
                                            <Mail className="w-4 h-4 text-slate-400" />
                                            Email
                                        </div>
                                        <div className="w-2/3 text-[14px] font-medium text-foreground truncate">
                                            {activeUser.email}
                                        </div>
                                    </div>
                                    <div className="p-4 flex items-center hover:bg-muted/30 transition-colors">
                                        <div className="w-1/3 flex items-center gap-3 text-[13px] font-bold text-muted-foreground">
                                            <Phone className="w-4 h-4 text-slate-400" />
                                            Phone
                                        </div>
                                        <div className="w-2/3 text-[14px] font-medium text-foreground truncate">
                                            {activeUser.phone || <span className="text-slate-400 italic">Not Provided</span>}
                                        </div>
                                    </div>
                                    <div className="p-4 flex items-center hover:bg-muted/30 transition-colors">
                                        <div className="w-1/3 flex items-center gap-3 text-[13px] font-bold text-muted-foreground">
                                            <Briefcase className="w-4 h-4 text-slate-400" />
                                            Job Title
                                        </div>
                                        <div className="w-2/3 text-[14px] font-medium text-foreground truncate">
                                            {activeUser.jobTitle || <span className="text-slate-400 italic">Not Provided</span>}
                                        </div>
                                    </div>
                                    <div className="p-4 flex items-center hover:bg-muted/30 transition-colors">
                                        <div className="w-1/3 flex items-center gap-3 text-[13px] font-bold text-muted-foreground">
                                            <Shield className="w-4 h-4 text-slate-400" />
                                            Platform Role
                                        </div>
                                        <div className="w-2/3 text-[14px] font-bold text-foreground flex items-center gap-2">
                                            <span>{activeUser.roleName || activeUser.role || 'Member'}</span>
                                            <MemberFlagBadges member={activeUser} />
                                            {activeUser.departmentName && <span className="text-[12px] font-medium text-muted-foreground">{activeUser.departmentName}</span>}
                                            {isUserOwner && <Crown className="w-3.5 h-3.5 text-amber-500" />}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Facility Access (LBAC) */}
                            <div>
                                <h3 className="text-[12px] font-black text-muted-foreground uppercase tracking-[0.15em] border-b border-border pb-2.5 mb-3 flex items-center justify-between">
                                    <span>Facility Access (LBAC)</span>
                                    <span className="text-[11px] font-semibold text-muted-foreground normal-case tracking-normal">
                                        {activeUser.locationRefs && activeUser.locationRefs.length > 0 
                                            ? `${activeUser.locationRefs.length} Assigned` 
                                            : 'Unrestricted'}
                                    </span>
                                </h3>
                                <div className="bg-card border border-border rounded-2xl p-4 shadow-xs">
                                    {activeUser.locationRefs && activeUser.locationRefs.length > 0 ? (
                                        <div className="flex flex-wrap gap-2">
                                            {activeUser.locationRefs.map((loc: any) => (
                                                <span 
                                                    key={loc.id} 
                                                    className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-[12px] font-bold flex items-center gap-1.5 shadow-2xs"
                                                >
                                                    <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                                    {loc.name}
                                                </span>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
                                            <div className="w-2 h-2 rounded-full bg-emerald-500" />
                                            <span>All Facilities (Unrestricted Organization Access)</span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Categories & Skills */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <h3 className="text-[12px] font-black text-muted-foreground uppercase tracking-[0.15em] border-b border-border pb-2.5 mb-3 flex items-center gap-1.5">
                                        <Tag className="w-3.5 h-3.5 text-primary" />
                                        <span>Worker Categories</span>
                                    </h3>
                                    <div className="bg-card border border-border rounded-2xl p-3.5 shadow-xs min-h-[58px]">
                                        {activeUser.categories && activeUser.categories.length > 0 ? (
                                            <div className="flex flex-wrap gap-1.5">
                                                {activeUser.categories.map((cat: string, idx: number) => (
                                                    <span 
                                                        key={idx}
                                                        className="px-2.5 py-1 bg-primary/10 text-primary border border-primary/20 rounded-lg text-[11px] font-bold"
                                                    >
                                                        {cat}
                                                    </span>
                                                ))}
                                            </div>
                                        ) : (
                                            <p className="text-[12px] text-muted-foreground italic">No worker categories assigned</p>
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <h3 className="text-[12px] font-black text-muted-foreground uppercase tracking-[0.15em] border-b border-border pb-2.5 mb-3 flex items-center gap-1.5">
                                        <Award className="w-3.5 h-3.5 text-amber-500" />
                                        <span>Skills & Certifications</span>
                                    </h3>
                                    <div className="bg-card border border-border rounded-2xl p-3.5 shadow-xs min-h-[58px]">
                                        {activeUser.skills && activeUser.skills.length > 0 ? (
                                            <div className="flex flex-wrap gap-1.5">
                                                {activeUser.skills.map((skill: string, idx: number) => (
                                                    <span 
                                                        key={idx}
                                                        className="px-2.5 py-1 bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 rounded-lg text-[11px] font-bold flex items-center gap-1"
                                                    >
                                                        <CheckCircle2 className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                                                        {skill}
                                                    </span>
                                                ))}
                                            </div>
                                        ) : (
                                            <p className="text-[12px] text-muted-foreground italic">No skills or certifications recorded</p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* TAB 2: ACTIVITY & AUDIT LOG */}
                    {(!isInvitation && activeTab === 'activity') && (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between pb-2 border-b border-border">
                                <div>
                                    <h3 className="text-[13px] font-bold text-foreground">
                                        Recent Actions & Activity Stream
                                    </h3>
                                    <p className="text-[11px] text-muted-foreground">
                                        Chronological audit history of actions taken by {user.name}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => navigate('/audit')}
                                    className="px-3 py-1.5 text-[11px] font-bold text-primary hover:bg-primary/10 rounded-lg transition-colors flex items-center gap-1"
                                >
                                    <span>Full Audit Page</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                            </div>

                            {isAuditLoading ? (
                                <div className="py-12 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                                    <span className="text-[13px] font-medium">Loading user activity stream...</span>
                                </div>
                            ) : auditLogs.length === 0 ? (
                                <div className="py-12 border border-dashed border-border rounded-2xl flex flex-col items-center justify-center text-center p-6 space-y-2">
                                    <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center text-muted-foreground">
                                        <Activity className="w-5 h-5" />
                                    </div>
                                    <h4 className="text-[14px] font-bold text-foreground">No Activity Logs Found</h4>
                                    <p className="text-[12px] text-muted-foreground max-w-xs">
                                        No recent audit events recorded for this user yet. As they manage work orders, assets, or settings, their actions will stream here.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    {auditLogs.map((log: any) => (
                                        <div 
                                            key={log.id} 
                                            className="bg-muted/30 border border-border rounded-xl p-3.5 flex items-start gap-3 hover:bg-muted/50 transition-colors"
                                        >
                                            <div className="w-8 h-8 rounded-lg bg-card border border-border flex items-center justify-center shrink-0 mt-0.5">
                                                {getAuditIcon(log.action)}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-[13px] font-bold text-foreground truncate">
                                                        {log.action.replace(/_/g, ' ')}
                                                    </span>
                                                    <span className="text-[11px] text-muted-foreground shrink-0 font-medium">
                                                        {log.createdAt ? formatDistanceToNow(new Date(log.createdAt), { addSuffix: true }) : ''}
                                                    </span>
                                                </div>
                                                <p className="text-[12px] text-muted-foreground mt-0.5">
                                                    Entity: <span className="font-semibold text-foreground/80">{log.model}</span> (ID: {log.entityId ? log.entityId.substring(0, 8) : 'N/A'}...)
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* TAB 3: ASSIGNMENTS & TASKS */}
                    {(!isInvitation && activeTab === 'assignments') && (
                        <div className="space-y-6">
                            {/* Work Orders Section */}
                            <div>
                                <div className="flex items-center justify-between pb-2 border-b border-border mb-3">
                                    <div className="flex items-center gap-2">
                                        <Wrench className="w-4 h-4 text-primary" />
                                        <h3 className="text-[13px] font-bold text-foreground">
                                            Active Assigned Work Orders ({summary?.openWorkOrders?.length || 0})
                                        </h3>
                                    </div>
                                    <button 
                                        type="button"
                                        onClick={() => navigate('/work-orders')}
                                        className="text-[11px] font-bold text-primary hover:underline flex items-center gap-1"
                                    >
                                        View All <ExternalLink className="w-3 h-3" />
                                    </button>
                                </div>

                                {(!summary?.openWorkOrders || summary.openWorkOrders.length === 0) ? (
                                    <p className="text-[12px] text-muted-foreground italic bg-muted/20 border border-dashed border-border rounded-xl p-3.5 text-center">
                                        No active work orders currently assigned to {user.name}.
                                    </p>
                                ) : (
                                    <div className="space-y-2">
                                        {summary.openWorkOrders.map((wo: any) => (
                                            <div key={wo.id} className="bg-card border border-border rounded-xl p-3 flex items-center justify-between shadow-xs">
                                                <div>
                                                    <h4 className="text-[13px] font-bold text-foreground">{wo.title}</h4>
                                                    <span className="text-[11px] text-muted-foreground">Status: {wo.status}</span>
                                                </div>
                                                <span className={cn(
                                                    "px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider",
                                                    wo.priority === 'CRITICAL' || wo.priority === 'HIGH' ? "bg-red-100 text-red-700" : "bg-blue-100 text-blue-700"
                                                )}>
                                                    {wo.priority}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Preventive Maintenance Section */}
                            <div>
                                <div className="flex items-center justify-between pb-2 border-b border-border mb-3">
                                    <div className="flex items-center gap-2">
                                        <Calendar className="w-4 h-4 text-emerald-600" />
                                        <h3 className="text-[13px] font-bold text-foreground">
                                            Preventive Maintenance Schedules ({summary?.activePMSchedules?.length || 0})
                                        </h3>
                                    </div>
                                </div>

                                {(!summary?.activePMSchedules || summary.activePMSchedules.length === 0) ? (
                                    <p className="text-[12px] text-muted-foreground italic bg-muted/20 border border-dashed border-border rounded-xl p-3.5 text-center">
                                        No recurring preventive maintenance schedules assigned.
                                    </p>
                                ) : (
                                    <div className="space-y-2">
                                        {summary.activePMSchedules.map((pm: any) => (
                                            <div key={pm.id} className="bg-card border border-border rounded-xl p-3 flex items-center justify-between shadow-xs">
                                                <h4 className="text-[13px] font-bold text-foreground">{pm.title}</h4>
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase tracking-wider">
                                                    {pm.frequency || 'Scheduled'}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Teams Section */}
                            <div>
                                <div className="flex items-center gap-2 pb-2 border-b border-border mb-3">
                                    <Users2 className="w-4 h-4 text-purple-600" />
                                    <h3 className="text-[13px] font-bold text-foreground">
                                        Assigned Teams ({summary?.teams?.length || 0})
                                    </h3>
                                </div>

                                {(!summary?.teams || summary.teams.length === 0) ? (
                                    <p className="text-[12px] text-muted-foreground italic bg-muted/20 border border-dashed border-border rounded-xl p-3.5 text-center">
                                        Not assigned to any maintenance teams.
                                    </p>
                                ) : (
                                    <div className="flex flex-wrap gap-2">
                                        {summary.teams.map((t: any) => (
                                            <span key={t.id} className="px-3 py-1 bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800 rounded-lg text-[12px] font-bold">
                                                {t.name}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-7 py-4 border-t border-border bg-muted/30 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2 text-muted-foreground">
                        <Clock className="w-3.5 h-3.5" />
                        <span className="text-[11px] font-bold uppercase tracking-widest">
                            {isInvitation 
                                ? `Invited: ${user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}` 
                                : `Onboarded: ${user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}`}
                        </span>
                    </div>
                    {user.lastLoginAt && (
                        <span className="text-[11px] font-semibold text-muted-foreground">
                            Last Active: {new Date(user.lastLoginAt).toLocaleDateString()}
                        </span>
                    )}
                </div>
            </motion.div>

            {/* Edit Profile Modal */}
            <AnimatePresence>
                {isEditModalOpen && (
                    <EditUserModal 
                        user={activeUser} 
                        onClose={() => setIsEditModalOpen(false)} 
                    />
                )}
            </AnimatePresence>

            {/* Delete Confirmation Modal */}
            <ConfirmationModal
                isOpen={showDeleteConfirm}
                onClose={() => setShowDeleteConfirm(false)}
                onConfirm={() => deleteMutation.mutate()}
                title="Remove Organization Member"
                message={`Are you sure you want to remove ${activeUser.name} from this organization? Their membership will be revoked while all historical closed work orders and audit logs remain preserved.`}
                confirmText="Remove Member"
                cancelText="Cancel"
                variant="danger"
                isLoading={deleteMutation.isPending}
            />

            {/* Blocking Assignments Conflict Modal (409 Guard) */}
            {blockingError && (
                <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
                    <div className="bg-card rounded-2xl w-full max-w-md p-6 shadow-2xl border border-red-100 space-y-4 animate-in zoom-in-95 duration-200">
                        <div className="flex items-center gap-3 text-red-600">
                            <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center shrink-0">
                                <AlertTriangle className="w-5 h-5 text-red-600" />
                            </div>
                            <h3 className="text-[16px] font-bold text-foreground">Cannot Remove Member</h3>
                        </div>
                        <p className="text-[13px] text-muted-foreground leading-relaxed">
                            {activeUser.name} has active operational assignments. To prevent orphaned tickets, you must reassign or close their active tasks before removing their membership:
                        </p>
                        <div className="bg-red-50/50 border border-red-100 rounded-xl p-4 space-y-2 text-[13px] font-semibold text-red-800">
                            {blockingError.openWorkOrders ? (
                                <p>• {blockingError.openWorkOrders} Open / In-Progress Work Orders</p>
                            ) : null}
                            {blockingError.activePMSchedules ? (
                                <p>• {blockingError.activePMSchedules} Active Preventive Maintenance Schedules</p>
                            ) : null}
                            {blockingError.pendingApprovals ? (
                                <p>• {blockingError.pendingApprovals} Pending Purchase Order Approvals</p>
                            ) : null}
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                onClick={() => setBlockingError(null)}
                                className="px-4 py-2 border border-border text-muted-foreground rounded-xl text-[13px] font-bold hover:bg-muted transition-colors"
                            >
                                Dismiss
                            </button>
                            <button
                                onClick={() => {
                                    setBlockingError(null);
                                    setShowHandoverModal(true);
                                }}
                                className="px-5 py-2 bg-primary text-white rounded-xl text-[13px] font-bold hover:bg-primary/90 transition-colors flex items-center gap-2 shadow-sm"
                            >
                                <ArrowRightLeft className="w-4 h-4" />
                                <span>Reassign & Handover Tasks Now</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Handover & Succession Modal */}
            <HandoverModal
                user={activeUser}
                isOpen={showHandoverModal}
                onClose={() => setShowHandoverModal(false)}
                onSuccess={() => onClose()}
            />

            {/* Deactivation Modal */}
            <ConfirmationModal
                isOpen={showDeactivateConfirm}
                onClose={() => {
                    setShowDeactivateConfirm(false);
                    setDeactivationReason('');
                }}
                onConfirm={() => toggleStatusMutation.mutate()}
                title="Deactivate User"
                message={`Are you sure you want to deactivate ${activeUser.name}? They will immediately lose access and free up their paid license seat.`}
                confirmText="Deactivate"
                cancelText="Cancel"
                variant="warning"
                isLoading={toggleStatusMutation.isPending}
            >
                <div className="space-y-2">
                    <label className="text-[12px] font-bold text-foreground/80 uppercase tracking-widest">
                        Reason (Optional)
                    </label>
                    <textarea
                        value={deactivationReason}
                        onChange={(e) => setDeactivationReason(e.target.value)}
                        placeholder="Why is this user being deactivated?"
                        className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl text-[14px] font-medium text-foreground placeholder:text-gray-400 focus:bg-card focus:border-primary/80 focus:ring-4 focus:ring-primary/10 transition-all outline-none resize-none"
                        rows={3}
                    />
                </div>
            </ConfirmationModal>
        </motion.div>
    );
};
