/** The seven app roles, in reporting order, with the designations each one covers. */
export const APP_ROLES = [
    { name: 'Management', designations: 'Senior / Group Management, Plant Manager, IT or plant admin (+ Admin)' },
    { name: 'Maintenance Manager', designations: 'Maintenance Manager / In-Charge (+ Admin), Maintenance Planner' },
    { name: 'Maintenance Leads', designations: 'Maintenance Engineer / shift in-charge' },
    { name: 'Technician', designations: 'Maintenance Technician (+ Verifier where authorised), External Contractor (+ External)' },
    { name: 'Dept Leads', designations: 'Production Supervisor / Department In-Charge' },
    { name: 'Equipment Leads', designations: 'Machine Operator' },
    { name: 'Store Lead', designations: 'Stores Coordinator' },
];

/**
 * The eleven designations from the role table, in the same order as the review workbook (R1 to R11).
 * Picking one sets the app role and the flags it carries; the designation is saved as the job title.
 * `functions` is the "Functional roles performed" column of the role table, word for word.
 */
export const DESIGNATIONS = [
    { key: 'senior-management', functions: 'Reviewer', label: 'Senior / Group Management', role: 'Management', isAdmin: false, isExternal: false,
      summary: 'Views everything, including analytics and costs. Cannot edit.' },
    { key: 'plant-manager', functions: 'Reviewer, Escalation owner, Approver (A-class and second postponements, large contractor jobs)', label: 'Plant Manager', role: 'Management', isAdmin: false, isExternal: false,
      summary: 'Views everything, including analytics and costs. Cannot edit.' },
    { key: 'maintenance-manager', functions: 'Planner, Approver, Escalation owner, Master data custodian', label: 'Maintenance Manager / In-Charge', role: 'Maintenance Manager', isAdmin: true, isExternal: false,
      summary: 'Runs maintenance: work orders, PMs, assets, teams and approvals, plus system setup.' },
    { key: 'maintenance-planner', functions: 'Planner', label: 'Maintenance Planner', role: 'Maintenance Manager', isAdmin: false, isExternal: false,
      summary: 'Same access as the Maintenance Manager, without system setup.' },
    { key: 'maintenance-engineer', functions: 'Assigner, Verifier, Closer, RCA lead', label: 'Maintenance Engineer / Shift In-Charge', role: 'Maintenance Leads', isAdmin: false, isExternal: false,
      summary: 'Plans, assigns and supervises work orders and PMs, and does maintenance work.' },
    { key: 'maintenance-technician', functions: 'Executor, Requester; Verifier where authorised', label: 'Maintenance Technician', role: 'Technician', isAdmin: false, isExternal: false,
      summary: 'Does the work assigned. Can verify others\' work if set as a Verifier.' },
    { key: 'external-contractor', functions: 'Executor', label: 'External Contractor', role: 'Technician', isAdmin: false, isExternal: true,
      summary: 'Sees only work orders assigned to them or their team.' },
    { key: 'production-supervisor', functions: 'Requester, Acceptor; agrees PM windows', label: 'Production Supervisor / Department In-Charge', role: 'Dept Leads', isAdmin: false, isExternal: false,
      summary: 'Raises requests and accepts finished work for their department.' },
    { key: 'machine-operator', functions: 'Executor (daily checks), Requester', label: 'Machine Operator', role: 'Equipment Leads', isAdmin: false, isExternal: false,
      summary: 'Raises requests for their machines and sees only their own requests.' },
    { key: 'stores-coordinator', functions: 'Parts issuer', label: 'Stores Coordinator', role: 'Store Lead', isAdmin: false, isExternal: false,
      summary: 'Manages parts, stock and purchase orders.' },
    { key: 'it-admin', functions: 'System setup', label: 'IT or Plant Admin (backup)', role: 'Management', isAdmin: true, isExternal: false,
      summary: 'Views everything and does system setup: settings, users, roles and data.' },
] as const;

export type Designation = (typeof DESIGNATIONS)[number];

/** Asset classes a technician can be authorised to verify (Asset.criticality). */
export const CRITICALITY_CLASSES = [
    { value: 'CRITICAL', label: 'Critical' },
    { value: 'HIGH', label: 'High' },
    { value: 'MEDIUM', label: 'Medium' },
    { value: 'LOW', label: 'Low' },
];

/** System setup permissions: only granted through the Admin flag on the roles below. */
export const ADMIN_PERMISSIONS = [
    'settings.manage', 'users.manage', 'roles.manage', 'data.manage', 'data.import-export', 'workflows.manage',
];

const normalize = (name?: string | null) => (name || '').trim().toUpperCase().replace(/_/g, ' ');

const appRoleIndex = (name?: string | null) =>
    APP_ROLES.findIndex(r => normalize(r.name) === normalize(name));

export const getDesignations = (name?: string | null): string | undefined =>
    APP_ROLES[appRoleIndex(name)]?.designations;

/** Splits roles into the app roles (in reporting order) and every other role. */
export const groupRoles = <T extends { name: string }>(roles: T[] = []) => ({
    appRoles: roles
        .filter(r => appRoleIndex(r.name) !== -1)
        .sort((a, b) => appRoleIndex(a.name) - appRoleIndex(b.name)),
    otherRoles: roles.filter(r => appRoleIndex(r.name) === -1),
});

/** Only technicians can be external contractors. Mirrors the backend rule. */
export const canBeExternal = (roleName?: string | null) =>
    ['TECHNICIAN', 'LIMITED TECHNICIAN'].includes(normalize(roleName));

/** Dept Leads accept resolved requests for the department they are linked to. */
export const canAcceptForDepartment = (
    roleName?: string | null,
    memberDepartmentId?: string | null,
    requestDepartmentId?: string | null,
) => normalize(roleName) === 'DEPT LEADS' && Boolean(memberDepartmentId) && memberDepartmentId === requestDepartmentId;

/** Roles that can carry the Admin flag. Mirrors the backend rule. */
export const canBeAdmin = (roleName?: string | null) =>
    ['MANAGEMENT', 'MAINTENANCE MANAGER'].includes(normalize(roleName));

/** Roles that only ever see the maintenance requests they raised. */
export const seesOnlyOwnRequests = (roleName?: string | null) =>
    ['REQUESTER', 'EQUIPMENT LEADS'].includes(normalize(roleName));

/** Designations whose role exists in this organization, each with that role's id. */
export const designationOptions = <T extends { id: string; name: string }>(roles: T[] = []) =>
    DESIGNATIONS.flatMap(d => {
        const role = roles.find(r => normalize(r.name) === normalize(d.role));
        return role ? [{ ...d, roleId: role.id }] : [];
    });

/**
 * The designation a member already holds: the one whose label matches their job title and role,
 * otherwise the first one of their role with the same Admin and External flags. Undefined for roles outside the table.
 */
export const findDesignation = (
    roleName?: string | null,
    jobTitle?: string | null,
    flags: { isAdmin?: boolean; isExternal?: boolean } = {},
): Designation | undefined => {
    const forRole = DESIGNATIONS.filter(d => normalize(d.role) === normalize(roleName));
    return forRole.find(d => normalize(d.label) === normalize(jobTitle))
        ?? forRole.find(d => d.isAdmin === Boolean(flags.isAdmin) && d.isExternal === Boolean(flags.isExternal))
        ?? forRole[0];
};
