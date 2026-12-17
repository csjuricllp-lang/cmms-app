/**
 * The seven app roles that cover every maintenance designation.
 * Single source for their names, descriptions and permissions: used when a new
 * organization is onboarded, on server boot (AppService), and by the seed.
 *
 * Maintenance Manager and Technician already existed, so their permissions stay
 * where they are defined today; only the five new roles carry a list here.
 */
export const AppRole = {
  MANAGEMENT: 'Management',
  MAINTENANCE_MANAGER: 'Maintenance Manager',
  MAINTENANCE_LEADS: 'Maintenance Leads',
  TECHNICIAN: 'Technician',
  DEPT_LEADS: 'Dept Leads',
  EQUIPMENT_LEADS: 'Equipment Leads',
  STORE_LEAD: 'Store Lead',
} as const;

export const APP_ROLE_NAMES: string[] = Object.values(AppRole);

export interface AppRoleDefinition {
  name: string;
  description: string;
  permissions: string[];
}

export const NEW_APP_ROLES: AppRoleDefinition[] = [
  {
    name: AppRole.MANAGEMENT,
    description:
      'Senior / group management and plant managers. Views everything, including analytics, but cannot edit',
    permissions: [
      'dashboard.access',
      'assets.read',
      'locations.read',
      'work-orders.read',
      'work-orders.read-all',
      'pm.read',
      'requests.read',
      'parts.read',
      'po.read',
      'purchase-orders.read',
      'vendors.read',
      'customers.read',
      'checklists.read',
      'workflows.read',
      'analytics.view',
      'analytics.read',
      'reports.view',
    ],
  },
  {
    name: AppRole.MAINTENANCE_LEADS,
    description:
      'Maintenance engineers and shift in-charges. Assigns, verifies and closes work, and leads root cause analysis. No system setup',
    permissions: [
      'dashboard.access',
      'assets.read',
      'locations.read',
      'work-orders.read',
      'work-orders.read-all',
      'work-orders.create',
      'work-orders.update',
      'work-orders.complete',
      'work-orders.assign',
      'pm.read',
      'pm.create',
      'pm.update',
      'requests.read',
      'requests.create',
      'requests.update',
      'parts.read',
      'parts.update',
      'vendors.read',
      'customers.read',
      'checklists.read',
      'reports.view',
    ],
  },
  {
    name: AppRole.DEPT_LEADS,
    description:
      'Production supervisors and department in-charges. Raises requests, accepts finished work for their department, sees all requests and the PM plan',
    permissions: [
      'dashboard.access',
      'assets.read',
      'locations.read',
      'requests.create',
      'requests.read',
      'pm.read',
    ],
  },
  {
    name: AppRole.EQUIPMENT_LEADS,
    description:
      'Machine operators. Does the daily checks assigned to them, raises requests and sees only their own',
    permissions: [
      'dashboard.access',
      'assets.read',
      'locations.read',
      'requests.create',
      'requests.read',
      'work-orders.read',
      'work-orders.update',
      'work-orders.complete',
      'checklists.read',
    ],
  },
  {
    name: AppRole.STORE_LEAD,
    description:
      'Stores coordinators. Issues parts to work orders and keeps stock up to date',
    permissions: [
      'dashboard.access',
      'assets.read',
      'locations.read',
      'work-orders.read',
      'work-orders.read-all',
      'parts.read',
      'parts.create',
      'parts.update',
      'parts.issue',
      'po.read',
      'purchase-orders.read',
      'vendors.read',
    ],
  },
];

const normalize = (roleName?: string | null) =>
  (roleName || '').trim().toUpperCase().replace(/_/g, ' ');

/** Roles that may only see maintenance requests they raised themselves. */
export const seesOnlyOwnRequests = (roleName?: string | null): boolean =>
  ['REQUESTER', 'EQUIPMENT LEADS'].includes(normalize(roleName));

/** "External" (contractor) only has a meaning on technician roles. */
export const canBeExternal = (roleName?: string | null): boolean =>
  ['TECHNICIAN', 'LIMITED TECHNICIAN'].includes(normalize(roleName));

/** Roles whose people carry out maintenance work (shown in workload and capacity). */
export const doesMaintenanceWork = (roleName?: string | null): boolean =>
  ['TECHNICIAN', 'LIMITED TECHNICIAN', 'MAINTENANCE LEADS'].includes(normalize(roleName));

/** Dept Leads accept resolved requests on behalf of their department. */
export const acceptsForDepartment = (roleName?: string | null): boolean =>
  normalize(roleName) === 'DEPT LEADS';

/** The Admin flag (system setup) applies to these roles only. */
export const canBeAdmin = (roleName?: string | null): boolean =>
  ['MANAGEMENT', 'MAINTENANCE MANAGER'].includes(normalize(roleName));

/** The Verifier flag applies to in-house technicians only. */
export const canBeVerifier = (
  roleName?: string | null,
  isExternal?: boolean | null,
): boolean => canBeExternal(roleName) && !isExternal;

export const ADMIN_PERMISSIONS = [
  'settings.manage',
  'users.manage',
  'roles.manage',
  'data.manage',
  'data.import-export',
  'workflows.manage',
];

const ASSIGNED_ONLY_DENIED = [
  'ALL',
  'work-orders.read-all',
  'work-orders.create',
  'work-orders.delete',
  'work-orders.assign',
];

export interface MemberFlags {
  isExternal?: boolean | null;
  isAdmin?: boolean | null;
  verifierClasses?: string[] | null;
}

/**
 * Applies a member's Admin, Verifier and External flags on top of what their
 * role grants. Every place that builds a permission list goes through here.
 */
export const resolveMemberAccess = (
  roleName: string | null | undefined,
  flags: MemberFlags,
  rolePermissions: string[],
) => {
  let permissions = rolePermissions;

  if (canBeAdmin(roleName)) {
    permissions = permissions.filter(
      (p) => p !== 'ALL' && !ADMIN_PERMISSIONS.includes(p),
    );
    if (flags.isAdmin) permissions = [...permissions, ...ADMIN_PERMISSIONS];
  }

  // Contractors and machine operators work on what they are assigned.
  const assignedOnly =
    (Boolean(flags.isExternal) && canBeExternal(roleName)) ||
    normalize(roleName) === 'EQUIPMENT LEADS';
  if (assignedOnly) {
    permissions = permissions.filter((p) => !ASSIGNED_ONLY_DENIED.includes(p));
  }

  // Owners and administrators can do everything, as at login. Without this a
  // new organization's Owner role (no rows yet) would have no access at all.
  if (isAdminMember(roleName, flags.isAdmin) && !permissions.includes('ALL')) {
    permissions = [...permissions, 'ALL'];
  }

  return {
    permissions,
    assignedOnly,
    verifierClasses: canBeVerifier(roleName, flags.isExternal)
      ? flags.verifierClasses || []
      : [],
  };
};

/** Members who can do system setup: used to protect the last one. */
export const ADMIN_MEMBER_WHERE = {
  OR: [
    {
      role: {
        name: {
          in: ['OWNER', 'ADMIN', 'ADMINISTRATOR'],
          mode: 'insensitive' as const,
        },
      },
    },
    {
      isAdmin: true,
      role: {
        name: {
          in: ['MANAGEMENT', 'MAINTENANCE MANAGER'],
          mode: 'insensitive' as const,
        },
      },
    },
  ],
};

export const isAdminMember = (
  roleName?: string | null,
  isAdmin?: boolean | null,
): boolean =>
  ['OWNER', 'ADMIN', 'ADMINISTRATOR'].includes(normalize(roleName)) ||
  (Boolean(isAdmin) && canBeAdmin(roleName));
