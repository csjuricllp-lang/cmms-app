import { useState, useRef, useEffect } from 'react';
import { X, Mail, Shield, Plus, Trash2, Loader2, IndianRupee, ChevronDown, Check } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import toast from 'react-hot-toast';
import { cn } from '../lib/utils';
import { canBeAdmin, canBeExternal, designationOptions, groupRoles } from '../constants/roles';
import { motion, AnimatePresence } from 'framer-motion';

interface InviteModalProps {
    isOpen: boolean;
    onClose: () => void;
}

interface InviteRow {
    id: string;
    email: string;
    roleId: string;
    /** 'd:<designation key>' for a designation from the role table, 'r:<role id>' for an older role. */
    selection: string;
    jobTitle: string;
    isExternal: boolean;
    isAdmin: boolean;
}

interface RoleOption {
    key: string;
    title: string;
    roleId: string;
    roleName: string;
    flag?: string;
    description?: string;
    jobTitle: string;
    isAdmin?: boolean;
    isExternal?: boolean;
}

/** Designations from the role table first (R1 to R11), then the older roles. */
const buildRoleOptions = (roles: any[]) => {
    const designations: RoleOption[] = designationOptions(roles).map(d => ({
        key: `d:${d.key}`,
        title: d.label,
        roleId: d.roleId,
        roleName: d.role,
        flag: d.isAdmin ? 'Admin' : d.isExternal ? 'External' : undefined,
        description: d.summary,
        jobTitle: d.label,
        isAdmin: d.isAdmin,
        isExternal: d.isExternal,
    }));
    const older: RoleOption[] = groupRoles(roles).otherRoles.map((r: any) => ({
        key: `r:${r.id}`,
        title: r.name,
        roleId: r.id,
        roleName: r.name,
        description: r.description,
        jobTitle: '',
    }));
    return [
        { label: 'Designations', options: designations },
        { label: 'Other roles', options: older },
    ].filter(g => g.options.length > 0);
};

const RoleSelect = ({ value, onChange, roles }: { value: string, onChange: (option: RoleOption) => void, roles: any[] }) => {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const roleGroups = buildRoleOptions(roles);
    const selected = roleGroups.flatMap(g => g.options).find(o => o.key === value);
    const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        const updateCoords = () => {
            if (containerRef.current) {
                const rect = containerRef.current.getBoundingClientRect();
                setCoords({
                    top: rect.bottom + 8,
                    left: rect.left,
                    width: rect.width
                });
            }
        };

        if (isOpen) {
            updateCoords();
            window.addEventListener('scroll', updateCoords, true);
            window.addEventListener('resize', updateCoords);
        }

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('scroll', updateCoords, true);
            window.removeEventListener('resize', updateCoords);
        };
    }, [isOpen]);

    const hasDollarBadge = (roleName: string) => {
        const paidRoles = ['Owner', 'OWNER', 'Administrator', 'Maintenance Manager', 'Maintenance Leads', 'Limited Administrator', 'Limited Technician', 'Technician'];
        return paidRoles.some(r => r.toLowerCase() === (roleName || '').toLowerCase());
    };

    return (
        <div className="relative" ref={containerRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className={cn(
                    "w-full pl-10 pr-4 py-2.5 border-2 border-slate-100 rounded-lg text-[14px] font-medium text-left flex items-center justify-between transition-all bg-card",
                    isOpen ? "border-primary/80 ring-4 ring-primary/10" : "hover:border-border"
                )}
            >
                <div className="flex items-center gap-2 overflow-hidden">
                    <Shield className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <span className={cn("truncate", !selected && "text-slate-400")}>
                        {selected ? selected.title : "Select designation"}
                    </span>
                    {selected && hasDollarBadge(selected.roleName) && (
                        <div className="flex-shrink-0 bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded text-[10px] font-black flex items-center">
                            <IndianRupee className="w-3 h-3" />
                        </div>
                    )}
                </div>
                <ChevronDown className={cn("w-4 h-4 text-slate-400 transition-transform", isOpen && "rotate-180")} />
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        style={{ 
                            position: 'fixed',
                            top: coords.top,
                            left: coords.left,
                            width: coords.width,
                        }}
                        className="bg-card rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.3)] border border-slate-100 z-[9999] overflow-hidden py-2"
                    >
                        <div className="max-h-[300px] overflow-y-auto custom-scrollbar">
                            {roleGroups.map((group) => (
                                <div key={group.label}>
                                    <div className="px-4 pt-2 pb-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                                        {group.label}
                                    </div>
                                    {group.options.map((option) => (
                                        <button
                                            key={option.key}
                                            type="button"
                                            onClick={() => {
                                                onChange(option);
                                                setIsOpen(false);
                                            }}
                                            className={cn(
                                                "w-full px-4 py-3 text-left hover:bg-muted/50 transition-colors border-b border-slate-50 last:border-0 group",
                                                value === option.key && "bg-primary/10"
                                            )}
                                        >
                                            <div className="flex items-center justify-between mb-1">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-slate-800 text-[14px]">{option.title}</span>
                                                    {hasDollarBadge(option.roleName) && (
                                                        <div className="bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded text-[10px] font-black flex items-center">
                                                            <IndianRupee className="w-3 h-3" />
                                                        </div>
                                                    )}
                                                </div>
                                                {value === option.key && <Check className="w-4 h-4 text-primary" />}
                                            </div>
                                            {option.description && (
                                                <p className="text-[12px] text-muted-foreground leading-relaxed font-medium">
                                                    {option.description}
                                                </p>
                                            )}
                                            {option.key.startsWith('d:') && (
                                                <p className="text-[11px] text-slate-400 mt-1">
                                                    Role: {option.roleName}{option.flag ? ` + ${option.flag}` : ''}
                                                </p>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export const InviteModal = ({ isOpen, onClose }: InviteModalProps) => {
    const queryClient = useQueryClient();
    const [rows, setRows] = useState<InviteRow[]>([
        { id: Math.random().toString(), email: '', roleId: '', selection: '', jobTitle: '', isExternal: false, isAdmin: false }
    ]);
    const [generatedLinks, setGeneratedLinks] = useState<{email: string, link: string}[] | null>(null);

    useEffect(() => {
        if (!isOpen) {
            setRows([{ id: Math.random().toString(), email: '', roleId: '', selection: '', jobTitle: '', isExternal: false, isAdmin: false }]);
            setGeneratedLinks(null);
        }
    }, [isOpen]);

    const { data: roles = [] } = useQuery({
        queryKey: ['roles'],
        queryFn: async () => {
            const response = await api.get('/roles');
            return Array.isArray(response.data) ? response.data : [];
        }
    });

    const inviteMutation = useMutation({
        mutationFn: async (invites: InviteRow[]) => {
            const validInvites = invites.filter(i => i.email && i.roleId);
            const promises = validInvites.map(invite => 
                api.post('/invitations/invite', {
                    email: invite.email,
                    roleId: invite.roleId,
                    name: invite.email.split('@')[0],
                    jobTitle: invite.jobTitle || undefined,
                    isExternal: invite.isExternal,
                    isAdmin: invite.isAdmin,
                })
            );
            return Promise.all(promises);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            queryClient.invalidateQueries({ queryKey: ['invitations'] });
            toast.success('Invitations dispatched successfully');
            onClose();
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to dispatch invitations');
        }
    });

    const linkMutation = useMutation({
        mutationFn: async (invites: InviteRow[]) => {
            const validInvites = invites.filter(i => i.email && i.roleId);
            const promises = validInvites.map(async invite => {
                const res = await api.post('/invitations/invite', {
                    email: invite.email,
                    roleId: invite.roleId,
                    name: invite.email.split('@')[0],
                    jobTitle: invite.jobTitle || undefined,
                    isExternal: invite.isExternal,
                    isAdmin: invite.isAdmin,
                });
                return {
                    email: invite.email,
                    link: `${window.location.origin}/accept-invitation/${res.data.token}`
                };
            });
            return Promise.all(promises);
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            queryClient.invalidateQueries({ queryKey: ['invitations'] });
            toast.success('Links generated successfully');
            setGeneratedLinks(data);
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || 'Failed to generate links');
        }
    });

    const addRow = () => {
        setRows([...rows, { id: Math.random().toString(), email: '', roleId: '', selection: '', jobTitle: '', isExternal: false, isAdmin: false }]);
    };

    const removeRow = (id: string) => {
        if (rows.length > 1) {
            setRows(rows.filter(r => r.id !== id));
        }
    };

    const updateRow = (id: string, field: 'email', value: string) => {
        setRows(rows.map(r => r.id === id ? { ...r, [field]: value } : r));
    };

    const roleNameOf = (roleId: string) => roles.find((r: any) => r.id === roleId)?.name;

    // A designation sets its role and flags as in the role table; an older role keeps only flags it can carry.
    const updateRole = (id: string, option: RoleOption) => {
        const isDesignation = option.key.startsWith('d:');
        setRows(rows.map(r => r.id === id
            ? {
                ...r,
                roleId: option.roleId,
                selection: option.key,
                jobTitle: option.jobTitle,
                isExternal: isDesignation ? Boolean(option.isExternal) : r.isExternal && canBeExternal(option.roleName),
                isAdmin: isDesignation ? Boolean(option.isAdmin) : r.isAdmin && canBeAdmin(option.roleName),
            }
            : r));
    };

    const setFlag = (id: string, flag: 'isExternal' | 'isAdmin', value: boolean) => {
        setRows(rows.map(r => r.id === id ? { ...r, [flag]: value } : r));
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={onClose}
                className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" 
            />
            
            <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="relative w-full max-w-[720px] bg-card rounded-xl shadow-[0_20px_70px_rgba(0,0,0,0.2)]"
            >
                {/* Header */}
                <div className="px-8 py-6 border-b border-slate-100 flex items-center justify-between">
                    <h2 className="text-[20px] font-bold text-slate-800">Invite Users</h2>
                    <button onClick={onClose} className="p-2 hover:bg-muted/50 rounded-full text-slate-400 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Sub-Header */}
                <div className="px-8 py-4 bg-muted/50 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-[13px] text-muted-foreground font-medium">Unused paid seats: 9</span>
                    <a href="#" className="text-[13px] text-primary font-medium hover:underline">
                        Learn more about seats, inviting, and roles
                    </a>
                </div>

                {/* Body */}
                <div className="p-8 space-y-4 max-h-[60vh] overflow-y-auto custom-scrollbar">
                    {generatedLinks ? (
                        <div className="space-y-4">
                            <p className="text-[13px] text-muted-foreground font-medium">
                                Copy these links and share them with the users directly:
                            </p>
                            {generatedLinks.map((item, idx) => (
                                <div key={idx} className="p-4 bg-muted/50 rounded-xl border border-slate-100 space-y-2">
                                    <span className="text-[12px] font-bold text-slate-600 block">{item.email}</span>
                                    <div className="flex items-center gap-2">
                                        <input 
                                            readOnly 
                                            value={item.link} 
                                            className="flex-1 px-4 py-2 border-2 border-slate-100 rounded-lg text-[13px] font-medium outline-none bg-card text-slate-800"
                                        />
                                        <button 
                                            onClick={() => {
                                                navigator.clipboard.writeText(item.link);
                                                toast.success('Link copied to clipboard');
                                            }}
                                            className="px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-lg text-[13px] font-bold transition-all"
                                        >
                                            Copy
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <>
                            <AnimatePresence initial={false}>
                                {rows.map((row) => (
                                    <motion.div 
                                        key={row.id}
                                        initial={{ opacity: 0, x: -10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, x: 10 }}
                                        className="flex items-center gap-4 group"
                                    >
                                        <div className="flex-1 space-y-1">
                                            <label className="text-[12px] font-bold text-muted-foreground block">Email</label>
                                            <div className="relative">
                                                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                                <input 
                                                    type="email"
                                                    placeholder="Enter email address"
                                                    className="w-full pl-10 pr-4 py-2.5 border-2 border-slate-100 rounded-lg text-[14px] font-medium focus:border-primary/80 focus:ring-4 focus:ring-primary/10 outline-none transition-all"
                                                    value={row.email}
                                                    onChange={(e) => updateRow(row.id, 'email', e.target.value)}
                                                />
                                            </div>
                                        </div>
                                        
                                        <div className="w-[300px] space-y-1">
                                            <label className="text-[12px] font-bold text-muted-foreground block">Designation</label>
                                            <RoleSelect 
                                                value={row.selection} 
                                                onChange={(option) => updateRole(row.id, option)} 
                                                roles={roles} 
                                            />
                                            {canBeExternal(roleNameOf(row.roleId)) && (
                                                <label className="flex items-center gap-2 pt-1 text-[12px] font-medium text-muted-foreground cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={row.isExternal}
                                                        onChange={(e) => setFlag(row.id, 'isExternal', e.target.checked)}
                                                        className="w-4 h-4 rounded border-gray-300"
                                                    />
                                                    External contractor
                                                </label>
                                            )}
                                            {canBeAdmin(roleNameOf(row.roleId)) && (
                                                <label className="flex items-center gap-2 pt-1 text-[12px] font-medium text-muted-foreground cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={row.isAdmin}
                                                        onChange={(e) => setFlag(row.id, 'isAdmin', e.target.checked)}
                                                        className="w-4 h-4 rounded border-gray-300"
                                                    />
                                                    Admin (settings, users, roles)
                                                </label>
                                            )}
                                        </div>

                                        <div className="pt-5">
                                            <button 
                                                onClick={() => removeRow(row.id)}
                                                disabled={rows.length === 1}
                                                className="p-2.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all disabled:opacity-0"
                                            >
                                                <Trash2 className="w-5 h-5" />
                                            </button>
                                        </div>
                                    </motion.div>
                                ))}
                            </AnimatePresence>

                            <button 
                                onClick={addRow}
                                className="flex items-center gap-2 text-primary font-bold text-[14px] hover:text-primary/90 transition-colors pt-2"
                            >
                                <Plus className="w-4 h-4" />
                                Add User
                            </button>
                        </>
                    )}
                </div>

                {/* Footer */}
                <div className="px-8 py-6 bg-muted/50 border-t border-slate-100 flex items-center justify-end gap-3">
                    {generatedLinks ? (
                        <button 
                            onClick={onClose}
                            className="px-8 py-2.5 bg-primary text-white rounded-lg text-[15px] font-bold shadow-lg shadow-primary/20 transition-all hover:bg-primary/90 active:scale-95"
                        >
                            Close
                        </button>
                    ) : (
                        <>
                            <button 
                                onClick={onClose}
                                className="px-6 py-2.5 border border-border rounded-lg text-[15px] font-bold text-muted-foreground hover:bg-muted/50 transition-colors"
                            >
                                Cancel
                            </button>
                            <button 
                                disabled={linkMutation.isPending || inviteMutation.isPending || rows.some(r => !r.email || !r.roleId)}
                                onClick={() => linkMutation.mutate(rows)}
                                className={cn(
                                    "px-6 py-2.5 border border-primary text-primary rounded-lg text-[15px] font-bold transition-all hover:bg-primary/10 active:scale-95 disabled:opacity-50 disabled:pointer-events-none flex items-center gap-2"
                                )}
                            >
                                {linkMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                                Generate Link
                            </button>
                            <button 
                                disabled={inviteMutation.isPending || linkMutation.isPending || rows.some(r => !r.email || !r.roleId)}
                                onClick={() => inviteMutation.mutate(rows)}
                                className={cn(
                                    "px-10 py-2.5 bg-primary text-white rounded-lg text-[15px] font-bold shadow-lg shadow-primary/20 transition-all hover:bg-primary/90 active:scale-95 disabled:opacity-50 disabled:pointer-events-none flex items-center gap-2"
                                )}
                            >
                                {inviteMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                                Invite
                            </button>
                        </>
                    )}
                </div>
            </motion.div>
        </div>
    );
};
