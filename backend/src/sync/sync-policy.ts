import { Prisma } from '@prisma/client';

/**
 * What offline sync may touch. The app only ever syncs work orders, so anything
 * else (users, roles, parts...) is refused. Used when a change is pushed and
 * again when it is applied.
 */
export const SYNC_ENTITY_TYPE = 'WorkOrder';

const PERMISSION_BY_OPERATION: Record<string, string> = {
  CREATE: 'work-orders.create',
  UPDATE: 'work-orders.update',
};

const EXECUTION_FIELDS = [
  'status',
  'progress',
  'resolutionNotes',
  'rootCauseCode',
  'onHoldReason',
];
const PLANNING_FIELDS = [
  'title',
  'description',
  'priority',
  'category',
  'startDate',
  'dueDate',
  'estimatedHours',
];
// Completing, closing and approving have their own rules and stay online-only.
const SYNCABLE_STATUSES = ['OPEN', 'IN_PROGRESS', 'ON_HOLD'];

export interface SyncActor {
  userOrgId: string;
  organizationId: string;
  can: (permission: string) => boolean;
}

/** Returns why a change is refused, or null when it is allowed. */
export const getSyncRefusal = (
  entityType: unknown,
  operation: unknown,
  actor: SyncActor,
): string | null => {
  if (entityType !== 'work-order' && entityType !== SYNC_ENTITY_TYPE) {
    return 'Only work orders can be synced offline.';
  }
  const permission = Object.prototype.hasOwnProperty.call(
    PERMISSION_BY_OPERATION,
    String(operation),
  )
    ? PERMISSION_BY_OPERATION[String(operation)]
    : null;
  if (!permission) return 'Unsupported sync operation.';
  if (!actor.can(permission)) {
    return 'You do not have permission to make this change.';
  }
  return null;
};

/** The work orders an actor may see: same rule as the work order list. */
export const visibleWorkOrders = (
  actor: SyncActor,
): Prisma.WorkOrderWhereInput => ({
  organizationId: actor.organizationId,
  deletedAt: null,
  ...(actor.can('work-orders.read-all')
    ? {}
    : {
        OR: [
          { assignedToId: actor.userOrgId },
          { technicians: { some: { userId: actor.userOrgId } } },
          {
            assignedTeam: { users: { some: { userOrgId: actor.userOrgId } } },
          },
        ],
      }),
});

/** Keeps only the plain fields this actor may write through sync. */
export const pickSyncFields = (
  operation: string,
  payload: Record<string, any>,
  actor: SyncActor,
): Record<string, any> => {
  const allowed =
    operation === 'CREATE' || actor.can('work-orders.assign')
      ? [...EXECUTION_FIELDS, ...PLANNING_FIELDS]
      : EXECUTION_FIELDS;

  return Object.fromEntries(
    Object.entries(payload || {}).filter(
      ([key, value]) =>
        allowed.includes(key) &&
        (value === null || typeof value !== 'object') &&
        (key !== 'status' || SYNCABLE_STATUSES.includes(value)),
    ),
  );
};
