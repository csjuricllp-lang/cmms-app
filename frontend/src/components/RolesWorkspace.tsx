import React from 'react';
import { cn } from '../lib/utils';
import { CreateRoleModal } from './CreateRoleModal';
import { ConfirmationModal } from './ConfirmationModal';
import { AnimatePresence } from 'framer-motion';
import { useRoles, type Role } from '../hooks/useRoles';
import { DESIGNATIONS, findDesignation, getDesignations, groupRoles } from '../constants/roles';
import { useUsers } from '../hooks/useData';
import { Plus, Trash2, Pencil, RotateCcw, Eye } from 'lucide-react';
import { toast } from 'react-hot-toast';

/** What the Status column says about a role. */
const roleStatus = (role: Role) => {
    if (role.isFullAccess) return { label: 'Full access', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
    if (role.hasDefault && role.isCustomized) return { label: 'Customized', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
    if (role.hasDefault) return { label: 'Default', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    return { label: 'Custom role', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
};

const errorText = (error: any, fallback: string) => {
    const msg = error?.response?.data?.message;
    return typeof msg === 'string' ? msg : fallback;
};

export const RolesWorkspace: React.FC = () => {
    const [isCreateModalOpen, setIsCreateModalOpen] = React.useState(false);
    const [editingRole, setEditingRole] = React.useState<Role | null>(null);
    const [roleToDelete, setRoleToDelete] = React.useState<Role | null>(null);
    const [roleToReset, setRoleToReset] = React.useState<Role | null>(null);
    const { roles: allRoles, isLoadingRoles, deleteRole, resetRole } = useRoles();
    const { appRoles, otherRoles } = groupRoles(allRoles);
    const roles = [...appRoles, ...otherRoles];
    const customizedCount = roles.filter(r => r.hasDefault && r.isCustomized).length;

    // People per designation: their job title when it names one, otherwise their role and flags.
    const { data: users = [] } = useUsers();
    const peopleByDesignation = React.useMemo(() => {
        const counts: Record<string, number> = {};
        for (const u of users as any[]) {
            const d = findDesignation(u.roleName, u.jobTitle, { isAdmin: u.isAdmin, isExternal: u.isExternal });
            if (d) counts[d.key] = (counts[d.key] || 0) + 1;
        }
        return counts;
    }, [users]);
    const roleByName = (name: string) => allRoles.find(r => r.name.trim().toLowerCase() === name.toLowerCase());

    const openRole = (role: Role | null) => {
        setEditingRole(role);
        setIsCreateModalOpen(true);
    };

    const confirmDelete = async () => {
        if (!roleToDelete) return;
        try {
            await deleteRole.mutateAsync(roleToDelete.id);
            toast.success(`Role "${roleToDelete.name}" deleted`);
        } catch (error) {
            toast.error(errorText(error, 'Failed to delete role'));
        } finally {
            setRoleToDelete(null);
        }
    };

    const confirmReset = async () => {
        if (!roleToReset) return;
        try {
            await resetRole.mutateAsync(roleToReset.id);
            toast.success(`"${roleToReset.name}" is back to its default permissions`);
        } catch (error) {
            toast.error(errorText(error, 'Failed to reset role'));
        } finally {
            setRoleToReset(null);
        }
    };

    return (
        <div className="space-y-5 animate-in fade-in duration-300">
            <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 max-w-3xl">
                    <h1 className="text-[22px] font-semibold text-foreground">Roles</h1>
                    <p className="text-[13px] text-muted-foreground">
                        Each built-in role starts with its default permissions. Open a role to change what it can do;
                        a changed role shows as Customized and can be reset to its default at any time.
                        {customizedCount > 0 && ` ${customizedCount} role${customizedCount === 1 ? ' is' : 's are'} customized.`}
                    </p>
                </div>
                <button
                    onClick={() => openRole(null)}
                    className="h-9 px-4 bg-primary text-white text-[13px] font-medium rounded-lg hover:bg-primary/90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                    <Plus className="w-4 h-4" />
                    Create Role
                </button>
            </div>

            {/* The 11 designations of the role table and the app role each one gets */}
            <div className="space-y-2">
                <div>
                    <h2 className="text-[15px] font-semibold text-foreground">Designations</h2>
                    <p className="text-[12px] text-muted-foreground">
                        The designation to app role mapping. People are given a designation in People &amp; Teams;
                        what they can do comes from the app role below, plus the flag shown here. Click a designation to open its role.
                    </p>
                </div>
                <div className="bg-card rounded-xl border border-border">
                    {/* Four columns with the details stacked inside them, so the table fits the page at any width. */}
                    <table className="w-full table-fixed border-collapse">
                        <colgroup>
                            <col className="w-10" />
                            <col />
                            <col className="w-[38%]" />
                            <col className="w-[76px]" />
                        </colgroup>
                        <thead>
                            <tr className="border-b border-border">
                                {['#', 'Designation', 'App role', 'People'].map(h => (
                                    <th key={h} className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                        {h}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {DESIGNATIONS.map((d, i) => {
                                const role = roleByName(d.role);
                                const flag = d.isAdmin ? 'Admin' : d.isExternal ? 'External' : d.key === 'maintenance-technician' ? 'Verifier (where authorised)' : '';
                                return (
                                    <tr
                                        key={d.key}
                                        onClick={() => role && openRole(role)}
                                        className={cn(role ? "hover:bg-muted/30 cursor-pointer" : "opacity-60")}
                                        title={role ? `Open the ${d.role} role` : `The ${d.role} role does not exist in this organization`}
                                    >
                                        <td className="px-3 py-2.5 align-top text-[12px] text-muted-foreground">{i + 1}</td>
                                        <td className="px-3 py-2.5 align-top">
                                            <div className="text-[13px] font-semibold text-foreground">{d.label}</div>
                                            <div className="text-[12px] text-muted-foreground">{d.functions}</div>
                                        </td>
                                        <td className="px-3 py-2.5 align-top">
                                            <div className="text-[13px] text-foreground">{d.role}</div>
                                            {flag && (
                                                <span className="inline-block mt-1 px-2 py-0.5 rounded-md text-[11px] font-medium border bg-violet-50 text-violet-700 border-violet-200">
                                                    + {flag}
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-3 py-2.5 align-top text-[13px] text-muted-foreground">{peopleByDesignation[d.key] || 0}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            <div>
                <h2 className="text-[15px] font-semibold text-foreground">Roles and permissions</h2>
                <p className="text-[12px] text-muted-foreground">The 7 app roles first, then older and custom roles.</p>
            </div>
            <div className="bg-card rounded-xl border border-border max-h-[560px] overflow-y-auto">
                <table className="w-full table-fixed border-collapse">
                    <colgroup>
                        <col />
                        <col className="w-16" />
                        <col className="w-[112px]" />
                        <col className="w-[88px] xl:w-[190px]" />
                    </colgroup>
                    <thead>
                        <tr className="border-b border-border">
                            {['Name', 'Users', 'Status', ''].map((h, i) => (
                                <th
                                    key={i}
                                    className={cn(
                                        "px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground sticky top-0 bg-card z-10 whitespace-nowrap",
                                        i === 3 ? 'text-right' : 'text-left'
                                    )}
                                >
                                    {h}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                        {isLoadingRoles ? (
                            <tr>
                                <td colSpan={4} className="px-4 py-10 text-center text-[13px] text-muted-foreground">Loading roles...</td>
                            </tr>
                        ) : roles.length === 0 ? (
                            <tr>
                                <td colSpan={4} className="px-4 py-10 text-center text-[13px] text-muted-foreground">No roles found.</td>
                            </tr>
                        ) : (
                            roles.map((role) => {
                                const status = roleStatus(role);
                                const canDelete = !role.hasDefault && !role.isFullAccess && !role.isSystem;
                                return (
                                    <tr
                                        key={role.id}
                                        onClick={() => openRole(role)}
                                        className="hover:bg-muted/30 cursor-pointer"
                                    >
                                        <td className="px-4 py-2.5">
                                            <div className="flex flex-col">
                                                <span className="text-[13px] font-semibold text-foreground">{role.name}</span>
                                                {getDesignations(role.name) && (
                                                    <span className="text-[12px] text-muted-foreground">{getDesignations(role.name)}</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-2.5 text-[13px] text-muted-foreground">
                                            {role._count?.userOrganizations || 0}
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <span className={cn("inline-block whitespace-nowrap px-2 py-0.5 rounded-md text-[11px] font-medium border", status.cls)}>
                                                {status.label}
                                            </span>
                                        </td>
                                        <td className="px-2 py-2.5 whitespace-nowrap">
                                            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                                                {role.hasDefault && role.isCustomized && (
                                                    <button
                                                        onClick={() => setRoleToReset(role)}
                                                        className="h-7 px-2 flex items-center gap-1 whitespace-nowrap text-[12px] text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-md"
                                                        title="Reset to default permissions"
                                                    >
                                                        <RotateCcw className="w-3.5 h-3.5" /> <span className="hidden xl:inline">Reset to default</span>
                                                    </button>
                                                )}
                                                <button
                                                    onClick={() => openRole(role)}
                                                    className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-md"
                                                    title={role.isFullAccess ? 'View role' : 'Edit role'}
                                                >
                                                    {role.isFullAccess ? <Eye className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                                                </button>
                                                {canDelete && (
                                                    <button
                                                        onClick={() => setRoleToDelete(role)}
                                                        className="p-1.5 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 rounded-md"
                                                        title="Delete role"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            <AnimatePresence>
                <CreateRoleModal
                    isOpen={isCreateModalOpen}
                    onClose={() => {
                        setIsCreateModalOpen(false);
                        setEditingRole(null);
                    }}
                    roleToEdit={editingRole}
                />
            </AnimatePresence>

            <ConfirmationModal
                isOpen={Boolean(roleToDelete)}
                onClose={() => setRoleToDelete(null)}
                onConfirm={confirmDelete}
                title="Delete Role"
                message={`Delete the "${roleToDelete?.name}" role? This cannot be undone.`}
                confirmText="Delete Role"
                cancelText="Cancel"
                isLoading={deleteRole.isPending}
            />

            <ConfirmationModal
                isOpen={Boolean(roleToReset)}
                onClose={() => setRoleToReset(null)}
                onConfirm={confirmReset}
                title="Reset to Default"
                message={`Put "${roleToReset?.name}" back to its default permissions? Everyone with this role gets the default access straight away.`}
                confirmText="Reset to Default"
                cancelText="Cancel"
                isLoading={resetRole.isPending}
            />
        </div>
    );
};
