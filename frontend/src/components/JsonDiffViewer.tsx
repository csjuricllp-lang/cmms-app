import { ArrowRight, Edit2 } from 'lucide-react';
import React from 'react';

export interface EntityLookup {
    users?: any[];
    locations?: any[];
    assets?: any[];
    vendors?: any[];
    checklists?: any[];
}

interface JsonDiffViewerProps {
    oldData?: any;
    newData?: any;
    compact?: boolean;
    users?: any[];
    entityLookup?: EntityLookup;
    actorUser?: any;
    actorUserId?: string | null;
}

const IGNORED_KEYS = new Set([
    'id', 
    'organizationId', 
    'createdAt', 
    'updatedAt', 
    'deletedAt', 
    'version', 
    'password', 
    'passwordHash', 
    'salt',
    'token'
]);

const USER_ID_KEYS = new Set([
    'userid',
    'assignedtoid',
    'technicianid',
    'createdbyid',
    'authorid',
    'workerid',
    'managerid',
    'reportedbyid',
    'assignedto',
    'createdby',
    'closedbyid',
    'signedbyid'
]);

const FIELD_NAME_MAP: Record<string, string> = {
    locationid: 'Location / Facility',
    assetid: 'Associated Asset',
    parentassetid: 'Parent Asset',
    parentlocationid: 'Parent Location',
    vendorid: 'Vendor / Supplier',
    checklistid: 'Inspection Checklist',
    pmscheduleid: 'PM Schedule #',
    workorderno: 'Work Order #',
    assignedtoid: 'Assigned Technician',
    userid: 'Initiating User',
    createdbyid: 'Created By',
    closedbyid: 'Closed By',
    signedbyid: 'Signed By',
    duedate: 'Target Due Date',
    startdate: 'Scheduled Start Date',
    completedat: 'Completed Date',
    closedat: 'Closed Date',
    priority: 'Priority Level',
    status: 'Status State',
    maintenancetype: 'Maintenance Type',
    estimatedhours: 'Estimated Hours',
    actualhours: 'Actual Hours',
    totalcost: 'Total Cost',
    partnumber: 'Part Number',
    minquantity: 'Min Stock Level',
    maxquantity: 'Max Stock Level',
    reopenreason: 'Reopen Audit Reason',
    resolutionnotes: 'Resolution Notes',
};

const formatFieldName = (key: string) => {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (FIELD_NAME_MAP[normalized]) {
        return FIELD_NAME_MAP[normalized];
    }
    const withSpaces = key.replace(/_/g, ' ').replace(/([A-Z])/g, " $1");
    return withSpaces.charAt(0).toUpperCase() + withSpaces.slice(1).trim();
};

const resolveEntityName = (id: string, list?: any[], actorUser?: any, actorUserId?: string | null) => {
    if (!id) return null;
    const cleanId = id.replace(/^#/, '').toLowerCase();

    // 1. Prioritize direct actor match from audit record context if matching
    if (actorUser) {
        const actorId = String(actorUserId || actorUser.id || '').toLowerCase();
        const actorOrgId = String(actorUser.userOrgId || '').toLowerCase();
        if (
            (actorId && (actorId === cleanId || (cleanId.length >= 4 && actorId.includes(cleanId)))) ||
            (actorOrgId && (actorOrgId === cleanId || (cleanId.length >= 4 && actorOrgId.includes(cleanId))))
        ) {
            return actorUser.name || actorUser.title || `${actorUser.firstName || ''} ${actorUser.lastName || ''}`.trim() || actorUser.email || null;
        }
    }

    if (!list || !Array.isArray(list)) return null;
    const match = list.find(item => {
        if (!item) return false;
        const itemId = String(item.id || '').toLowerCase();
        const itemOrgId = String(item.userOrgId || '').toLowerCase();
        return itemId === cleanId || 
               itemOrgId === cleanId || 
               (cleanId.length >= 4 && (itemId.includes(cleanId) || itemOrgId.includes(cleanId)));
    });
    if (!match) return null;
    return match.name || match.title || `${match.firstName || ''} ${match.lastName || ''}`.trim() || match.email || null;
};

const formatValue = (value: any, key?: string, entityLookup?: EntityLookup, fallbackUsers?: any[], actorUser?: any, actorUserId?: string | null) => {
    if (value === null || value === undefined) {
        return <span className="opacity-50 italic">null / none</span>;
    }
    if (typeof value === 'boolean') {
        return value ? 'True / Yes' : 'False / No';
    }
    if (typeof value === 'object') {
        try {
            return JSON.stringify(value);
        } catch {
            return String(value);
        }
    }

    const str = String(value);
    const normalizedKey = (key || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    // Check for System user representation
    if ((normalizedKey === 'userid' || normalizedKey === 'createdby') && (str === 'SYSTEM' || str === 'system' || str === 'null')) {
        return 'Automated System Protocol';
    }

    // Resolve User names
    if (USER_ID_KEYS.has(normalizedKey)) {
        const usersList = entityLookup?.users || fallbackUsers;
        const userName = resolveEntityName(str, usersList, actorUser, actorUserId);
        if (userName) {
            const shortId = str.length > 8 ? ` (#${str.slice(-6)})` : '';
            return `${userName}${shortId}`;
        }
    }

    // Resolve Location names
    if (normalizedKey === 'locationid' || normalizedKey === 'parentlocationid') {
        const locName = resolveEntityName(str, entityLookup?.locations);
        if (locName) {
            const shortId = str.length > 8 ? ` (#${str.slice(-6)})` : '';
            return `${locName}${shortId}`;
        }
    }

    // Resolve Asset names
    if (normalizedKey === 'assetid' || normalizedKey === 'parentassetid') {
        const assetName = resolveEntityName(str, entityLookup?.assets);
        if (assetName) {
            const shortId = str.length > 8 ? ` (#${str.slice(-6)})` : '';
            return `${assetName}${shortId}`;
        }
    }

    // Resolve Vendor names
    if (normalizedKey === 'vendorid') {
        const vendorName = resolveEntityName(str, entityLookup?.vendors);
        if (vendorName) {
            const shortId = str.length > 8 ? ` (#${str.slice(-6)})` : '';
            return `${vendorName}${shortId}`;
        }
    }

    // Resolve Checklist names
    if (normalizedKey === 'checklistid') {
        const checklistName = resolveEntityName(str, entityLookup?.checklists);
        if (checklistName) {
            const shortId = str.length > 8 ? ` (#${str.slice(-6)})` : '';
            return `${checklistName}${shortId}`;
        }
    }

    // Check if string is a valid ISO date
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(str)) {
        try {
            const date = new Date(str);
            if (!isNaN(date.getTime())) {
                return date.toLocaleString();
            }
        } catch {
            // fallback
        }
    }

    // Cleanly shorten raw UUIDs so they don't break UI layout, while keeping tooltip
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str)) {
        return `#${str.slice(-6)}`;
    }

    return str;
};

export const JsonDiffViewer = ({ 
    oldData, 
    newData, 
    compact = false, 
    users, 
    entityLookup,
    actorUser,
    actorUserId
}: JsonDiffViewerProps) => {
    const oldObj = oldData || {};
    const newObj = newData || {};
    
    // Get all unique keys from both objects
    const allKeys = Array.from(new Set([...Object.keys(oldObj), ...Object.keys(newObj)]));
    
    // Filter out internal plumbing keys and keys where values haven't changed
    const changedKeys = allKeys.filter(key => {
        if (IGNORED_KEYS.has(key)) return false;
        return JSON.stringify(oldObj[key]) !== JSON.stringify(newObj[key]);
    });

    if (changedKeys.length === 0) {
        return (
            <div className="text-xs italic text-muted-foreground py-2 px-1">
                No significant data modifications recorded in payload.
            </div>
        );
    }

    return (
        <div className="w-full space-y-2">
            {!compact && (
                <div className="grid grid-cols-12 gap-4 pb-2 border-b border-border/80 px-3">
                    <div className="col-span-4 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Property Field</div>
                    <div className="col-span-8 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Audit Recorded State</div>
                </div>
            )}
            
            <div className="divide-y divide-border/40">
                {changedKeys.map(key => {
                    const oldVal = oldObj[key];
                    const newVal = newObj[key];
                    const isAdded = oldVal === undefined && newVal !== undefined;
                    const isRemoved = oldVal !== undefined && newVal === undefined;
                    const isModified = oldVal !== undefined && newVal !== undefined && oldVal !== newVal;

                    return (
                        <div 
                            key={key} 
                            className={`group grid grid-cols-12 gap-3 sm:gap-4 items-center py-2.5 px-3 rounded-lg transition-colors hover:bg-muted/40 ${compact ? 'text-xs' : 'text-sm'}`}
                        >
                            {/* Property Name */}
                            <div className="col-span-12 sm:col-span-4 flex items-center gap-2 min-w-0">
                                {isAdded && (
                                    <span className="w-4 h-4 rounded flex items-center justify-center bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 shrink-0 font-bold text-xs" title="Created / Added property">
                                        +
                                    </span>
                                )}
                                {isRemoved && (
                                    <span className="w-4 h-4 rounded flex items-center justify-center bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 shrink-0 font-bold text-xs" title="Removed / Deleted property">
                                        -
                                    </span>
                                )}
                                {isModified && (
                                    <span className="w-4 h-4 rounded flex items-center justify-center bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 shrink-0 text-[10px]" title="Modified property">
                                        <Edit2 className="w-2.5 h-2.5" />
                                    </span>
                                )}
                                <span className="font-semibold text-foreground/90 truncate" title={key}>
                                    {formatFieldName(key)}
                                </span>
                            </div>
                            
                            {/* Values */}
                            <div className="col-span-12 sm:col-span-8 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 overflow-hidden">
                                {(isRemoved || isModified) && (
                                    <span 
                                        className="text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/80 font-mono text-[11px] font-medium line-through px-2.5 py-1 rounded-md max-w-full break-all"
                                        title={typeof oldVal === 'object' ? JSON.stringify(oldVal) : String(oldVal)}
                                    >
                                        {formatValue(oldVal, key, entityLookup, users, actorUser, actorUserId)}
                                    </span>
                                )}

                                {isModified && (
                                    <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/80 shrink-0 hidden sm:block" />
                                )}

                                {(isAdded || isModified) && (
                                    <span 
                                        className="text-emerald-900 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800/80 font-mono text-[11px] font-bold px-2.5 py-1 rounded-md max-w-full break-all shadow-xs"
                                        title={typeof newVal === 'object' ? JSON.stringify(newVal) : String(newVal)}
                                    >
                                        {formatValue(newVal, key, entityLookup, users, actorUser, actorUserId)}
                                    </span>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
