import React, { useState, useEffect, useMemo } from 'react';
import { X, RotateCcw, Lock } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '../lib/utils';

import { useRoles, type Role } from '../hooks/useRoles';
import { getDesignations } from '../constants/roles';
import { toast } from 'react-hot-toast';

interface CreateRoleModalProps {
    isOpen: boolean;
    onClose: () => void;
    roleToEdit?: Role | null;
}

interface PermissionGroup {
    id: string;
    label: string;
    actions: { key: string; label: string; hint?: string }[];
}

/** Every permission the app checks, grouped as an admin thinks of them. */
const PERMISSION_GROUPS: PermissionGroup[] = [
    { id: 'dashboard', label: 'Dashboard', actions: [{ key: 'dashboard.access', label: 'Open dashboard' }] },
    {
        id: 'work-orders', label: 'Work Orders', actions: [
            { key: 'work-orders.read', label: 'View', hint: 'Their own and assigned work orders' },
            { key: 'work-orders.read-all', label: 'View all', hint: 'Every work order, not only their own' },
            { key: 'work-orders.create', label: 'Create' },
            { key: 'work-orders.update', label: 'Edit' },
            { key: 'work-orders.assign', label: 'Assign' },
            { key: 'work-orders.complete', label: 'Complete' },
            { key: 'work-orders.manage-costs', label: 'Edit costs' },
            { key: 'work-orders.delete', label: 'Delete' },
        ],
    },
    {
        id: 'requests', label: 'Maintenance Requests', actions: [
            { key: 'requests.read', label: 'View' },
            { key: 'requests.create', label: 'Create' },
            { key: 'requests.update', label: 'Edit' },
            { key: 'requests.delete', label: 'Delete' },
        ],
    },
    {
        id: 'pm', label: 'Preventive Maintenance', actions: [
            { key: 'pm.read', label: 'View' },
            { key: 'pm.create', label: 'Create' },
            { key: 'pm.update', label: 'Edit' },
            { key: 'pm.delete', label: 'Delete' },
        ],
    },
    {
        id: 'assets', label: 'Assets', actions: [
            { key: 'assets.read', label: 'View' },
            { key: 'assets.create', label: 'Create' },
            { key: 'assets.update', label: 'Edit' },
            { key: 'assets.delete', label: 'Delete' },
        ],
    },
    {
        id: 'locations', label: 'Locations', actions: [
            { key: 'locations.read', label: 'View' },
            { key: 'locations.create', label: 'Create' },
            { key: 'locations.update', label: 'Edit' },
            { key: 'locations.delete', label: 'Delete' },
        ],
    },
    {
        id: 'parts', label: 'Parts & Inventory', actions: [
            { key: 'parts.read', label: 'View' },
            { key: 'parts.create', label: 'Create' },
            { key: 'parts.update', label: 'Edit' },
            { key: 'parts.issue', label: 'Issue to work orders' },
            { key: 'parts.delete', label: 'Delete' },
        ],
    },
    {
        id: 'po', label: 'Purchase Orders', actions: [
            { key: 'po.read', label: 'View' },
            { key: 'po.create', label: 'Create' },
            { key: 'po.update', label: 'Edit / approve' },
            { key: 'po.delete', label: 'Delete' },
        ],
    },
    {
        id: 'vendors', label: 'Vendors', actions: [
            { key: 'vendors.read', label: 'View' },
            { key: 'vendors.create', label: 'Create' },
            { key: 'vendors.update', label: 'Edit' },
            { key: 'vendors.delete', label: 'Delete' },
        ],
    },
    {
        id: 'customers', label: 'Customers', actions: [
            { key: 'customers.read', label: 'View' },
            { key: 'customers.create', label: 'Create' },
            { key: 'customers.update', label: 'Edit' },
            { key: 'customers.delete', label: 'Delete' },
        ],
    },
    {
        id: 'checklists', label: 'Checklists', actions: [
            { key: 'checklists.read', label: 'View' },
            { key: 'checklists.create', label: 'Create' },
            { key: 'checklists.update', label: 'Edit' },
            { key: 'checklists.delete', label: 'Delete' },
        ],
    },
    {
        id: 'analytics', label: 'Analytics & Reports', actions: [
            { key: 'analytics.view', label: 'Open analytics' },
            { key: 'analytics.read', label: 'Read analytics data' },
            { key: 'reports.view', label: 'View reports' },
        ],
    },
    { id: 'workflows', label: 'Workflows', actions: [{ key: 'workflows.read', label: 'View' }] },
];

/** System setup: given only through the Admin flag on a person, never through a role. */
const ADMIN_GROUP: PermissionGroup = {
    id: 'admin', label: 'System setup (Admin flag only)', actions: [
        { key: 'settings.manage', label: 'Settings' },
        { key: 'users.manage', label: 'People' },
        { key: 'roles.manage', label: 'Roles' },
        { key: 'data.manage', label: 'Data' },
        { key: 'data.import-export', label: 'Import / export' },
        { key: 'workflows.manage', label: 'Manage workflows' },
    ],
};
const ADMIN_KEYS = ADMIN_GROUP.actions.map(a => a.key);

/** The same right stored under two names: kept in step when one is toggled. */
const ALIASES: Record<string, string> = {
    'po.read': 'purchase-orders.read',
    'po.create': 'purchase-orders.create',
    'po.update': 'purchase-orders.update',
    'po.delete': 'purchase-orders.delete',
};

export const CreateRoleModal: React.FC<CreateRoleModalProps> = ({ isOpen, onClose, roleToEdit }) => {
    const { permissions: dbPermissions, createRole, updateRole } = useRoles();

    const isFullAccess = Boolean(roleToEdit?.isFullAccess);
    const isBuiltIn = Boolean(roleToEdit?.hasDefault) || isFullAccess;
    const defaults = useMemo(() => new Set(roleToEdit?.defaultPermissions || []), [roleToEdit]);

    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [externalId, setExternalId] = useState('');
    const [selected, setSelected] = useState<Set<string>>(new Set());

    useEffect(() => {
        if (!isOpen) return;
        setName(roleToEdit?.name || '');
        setDescription(roleToEdit?.description || '');
        setExternalId(roleToEdit?.externalId || '');
        setSelected(new Set((roleToEdit?.permissions || []).map(p => p.key)));
    }, [isOpen, roleToEdit]);

    // Groups limited to permissions that exist, plus any key the app has that is not listed above.
    const groups = useMemo(() => {
        const known = new Set(dbPermissions.map(p => p.key));
        const listed = new Set([...PERMISSION_GROUPS, ADMIN_GROUP].flatMap(g => g.actions.map(a => a.key)));
        Object.values(ALIASES).forEach(k => listed.add(k));
        const result = PERMISSION_GROUPS
            .map(g => ({ ...g, actions: g.actions.filter(a => known.size === 0 || known.has(a.key)) }))
            .filter(g => g.actions.length > 0);
        const others = dbPermissions.filter(p => !listed.has(p.key));
        if (others.length > 0) {
            result.push({ id: 'other', label: 'Other', actions: others.map(p => ({ key: p.key, label: p.name || p.key })) });
        }
        return result;
    }, [dbPermissions]);

    const editableKeys = groups.flatMap(g => g.actions.map(a => a.key));
    const differsFromDefault = isBuiltIn && !isFullAccess && roleToEdit?.hasDefault
        && editableKeys.some(k => selected.has(k) !== defaults.has(k));

    const isFormValid = name.trim().length > 0 && name.length <= 50 && description.length <= 150 && externalId.length <= 50;
    const readOnly = isFullAccess;

    const toggle = (key: string, on?: boolean) => {
        setSelected(prev => {
            const next = new Set(prev);
            const value = on ?? !next.has(key);
            [key, ALIASES[key]].filter(Boolean).forEach(k => (value ? next.add(k) : next.delete(k)));
            return next;
        });
    };

    const useDefault = () => {
        setSelected(prev => new Set([
            ...[...defaults].filter(k => !ADMIN_KEYS.includes(k)),
            ...[...prev].filter(k => ADMIN_KEYS.includes(k)),
        ]));
    };

    const handleSave = async () => {
        if (!isFormValid) return;
        const permissionKeys = [...selected].filter(k => !ADMIN_KEYS.includes(k));
        try {
            if (roleToEdit) {
                await updateRole.mutateAsync({
                    id: roleToEdit.id,
                    ...(isBuiltIn ? {} : { name: name.trim() }),
                    description,
                    externalId,
                    permissionKeys,
                });
                toast.success('Role saved');
            } else {
                await createRole.mutateAsync({ name: name.trim(), description, externalId, permissionKeys });
                toast.success('Role created');
            }
            onClose();
        } catch (error: any) {
            const msg = error?.response?.data?.message;
            toast.error(typeof msg === 'string' ? msg : roleToEdit ? 'Failed to save role' : 'Failed to create role');
        }
    };

    if (!isOpen) return null;
    const saving = createRole.isPending || updateRole.isPending;
    const inputCls = "w-full h-9 px-3 bg-card border border-border rounded-lg text-[13px] focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none disabled:bg-muted/50 disabled:text-muted-foreground";

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-[#000000]/40 backdrop-blur-[2px]"
                onClick={onClose}
            />
            <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 12 }}
                className="relative w-full max-w-[820px] max-h-[90vh] bg-card rounded-xl shadow-2xl flex flex-col overflow-hidden"
            >
                {/* Header */}
                <div className="px-6 py-4 border-b border-border flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2">
                        <h2 className="text-[16px] font-semibold text-foreground">
                            {readOnly ? 'View Role' : roleToEdit ? 'Edit Role' : 'Create Role'}
                        </h2>
                        {roleToEdit?.hasDefault && (
                            <span className={cn(
                                "px-2 py-0.5 rounded-md text-[11px] font-medium border",
                                differsFromDefault ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-emerald-50 text-emerald-700 border-emerald-200"
                            )}>
                                {differsFromDefault ? 'Customized' : 'Default'}
                            </span>
                        )}
                    </div>
                    <button onClick={onClose} className="p-1.5 hover:bg-muted/50 rounded-md transition-colors" aria-label="Close">
                        <X className="w-4 h-4 text-muted-foreground" />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <label className="text-[12px] font-medium text-foreground/80">Name</label>
                            <input
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                disabled={isBuiltIn}
                                placeholder="Name"
                                className={inputCls}
                            />
                            <p className="text-[11px] text-muted-foreground">
                                {isBuiltIn ? 'Built-in role names cannot be changed.' : 'Up to 50 characters.'}
                            </p>
                        </div>
                        <div className="space-y-1">
                            <label className="text-[12px] font-medium text-foreground/80">External ID</label>
                            <input
                                value={externalId}
                                onChange={(e) => setExternalId(e.target.value)}
                                disabled={readOnly}
                                placeholder="External ID"
                                className={cn(inputCls, "font-mono")}
                            />
                            <p className="text-[11px] text-muted-foreground">Optional code used in import / export.</p>
                        </div>
                        <div className="space-y-1 md:col-span-2">
                            <label className="text-[12px] font-medium text-foreground/80">Description</label>
                            <textarea
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                disabled={readOnly}
                                placeholder="Description"
                                rows={2}
                                className="w-full px-3 py-2 bg-card border border-border rounded-lg text-[13px] focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none resize-none disabled:bg-muted/50 disabled:text-muted-foreground"
                            />
                            {getDesignations(roleToEdit?.name) && (
                                <p className="text-[11px] text-muted-foreground">For: {getDesignations(roleToEdit?.name)}</p>
                            )}
                        </div>
                    </div>

                    {/* Permissions */}
                    <div className="space-y-3">
                        <div className="flex items-start justify-between gap-4 border-b border-border pb-2">
                            <div>
                                <h3 className="text-[14px] font-semibold text-foreground">Permissions</h3>
                                <p className="text-[12px] text-muted-foreground">
                                    {readOnly
                                        ? `${roleToEdit?.name} always has full access to everything.`
                                        : roleToEdit?.hasDefault
                                            ? 'Ticked boxes are what this role can do. Changes from the default are marked.'
                                            : 'Tick what people with this role can do.'}
                                </p>
                            </div>
                            {roleToEdit?.hasDefault && !readOnly && (
                                <button
                                    type="button"
                                    onClick={useDefault}
                                    disabled={!differsFromDefault}
                                    className="shrink-0 h-8 px-3 flex items-center gap-1.5 border border-border rounded-lg text-[12px] font-medium text-foreground hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" /> Use default
                                </button>
                            )}
                        </div>

                        {!readOnly && groups.map(group => {
                            const keys = group.actions.map(a => a.key);
                            const all = keys.every(k => selected.has(k));
                            return (
                                <div key={group.id} className="border border-border rounded-lg">
                                    <div className="flex items-center justify-between px-3 py-2 bg-muted/30 border-b border-border">
                                        <span className="text-[13px] font-semibold text-foreground">{group.label}</span>
                                        <label className="flex items-center gap-1.5 text-[12px] text-muted-foreground cursor-pointer">
                                            <input
                                                type="checkbox"
                                                className="w-3.5 h-3.5"
                                                checked={all}
                                                onChange={() => keys.forEach(k => toggle(k, !all))}
                                            />
                                            Select all
                                        </label>
                                    </div>
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-2 px-3 py-2.5">
                                        {group.actions.map(action => {
                                            const on = selected.has(action.key);
                                            const changed = Boolean(roleToEdit?.hasDefault) && on !== defaults.has(action.key);
                                            return (
                                                <label
                                                    key={action.key}
                                                    title={action.hint || action.key}
                                                    className={cn(
                                                        "flex items-center gap-2 text-[13px] cursor-pointer rounded px-1 -mx-1",
                                                        changed && "bg-amber-50"
                                                    )}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        className="w-3.5 h-3.5"
                                                        checked={on}
                                                        onChange={() => toggle(action.key)}
                                                    />
                                                    <span className="text-foreground/90">{action.label}</span>
                                                    {changed && (
                                                        <span className="text-[11px] font-medium text-amber-700">
                                                            {on ? 'added' : 'removed'}
                                                        </span>
                                                    )}
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })}

                        {!readOnly && (
                            <div className="border border-dashed border-border rounded-lg px-3 py-2.5">
                                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
                                    <Lock className="w-3.5 h-3.5 text-muted-foreground" /> {ADMIN_GROUP.label}
                                </div>
                                <p className="text-[12px] text-muted-foreground mt-0.5">
                                    {ADMIN_GROUP.actions.map(a => a.label).join(', ')}. These are given to a person with the
                                    Admin flag (Management or Maintenance Manager) in People &amp; Teams, not through a role.
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-3 border-t border-border bg-muted/20 flex items-center justify-end gap-2 shrink-0">
                    <button
                        onClick={onClose}
                        className="h-9 px-5 bg-card border border-border text-foreground/80 text-[13px] font-medium rounded-lg hover:bg-muted/50"
                    >
                        {readOnly ? 'Close' : 'Cancel'}
                    </button>
                    {!readOnly && (
                        <button
                            onClick={handleSave}
                            disabled={!isFormValid || saving}
                            className={cn(
                                "h-9 px-6 text-[13px] font-medium rounded-lg",
                                isFormValid && !saving
                                    ? "bg-primary text-white hover:bg-primary/90"
                                    : "bg-muted text-muted-foreground cursor-not-allowed"
                            )}
                        >
                            {saving ? 'Saving...' : roleToEdit ? 'Save' : 'Create'}
                        </button>
                    )}
                </div>
            </motion.div>
        </div>
    );
};
