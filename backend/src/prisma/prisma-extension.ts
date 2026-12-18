import { PrismaClient, Prisma } from '@prisma/client';
import { TenancyContext } from '../common/tenancy.context';
import { SystemRole } from '../auth/constants/system-roles';
import { seesOnlyOwnRequests } from '../auth/constants/app-roles';

export const softDeleteModels = [
  'User',
  'Asset',
  'Location',
  'WorkOrder',
  'Vendor',
  'Customer',
  'Part',
  'PurchaseOrder',
  'Checklist',
  'PMSchedule',
  'MaintenanceRequest',
  'Team',
  'Organization',
  'Meter',
  'UserOrganization',
];

export const multiTenancyModels = [
  'AuditLog',
  'Role',
  'UserOrganization',
  'Team',
  'Shift',
  'Location',
  'Asset',
  'AssetField',
  'AssetPart',
  'AssetSchedule',
  'AssetTemplate',
  'WorkOrder',
  'WorkOrderLink',
  'WorkOrderLOTO',
  'FeatureFlag',
  'Setting',
  'Vendor',
  'Customer',
  'Part',
  'PartTemplate',
  'InventoryLine',
  'PurchaseOrder',
  'Checklist',
  'ChecklistResponse',
  'PMSchedule',
  'PMScheduleTemplate',
  'PMScheduleTask',
  'PMSchedulePlannedPart',
  'MaintenanceRequest',
  'Notification',
  'NotificationTemplate',
  'Category',
  'WorkflowRule',
  'ApiKey',
  'WebhookSubscription',
  'SyncState',
  'SyncQueue',
  'ChangeLog',
  'SyncConflict',
  'CustomStatus',
  'ApprovalChain',
  'ApprovalRecord',
  'WorkOrderPlannedPart',
  'Meter',
  'MeterReading',
  'PushSubscription',
  'SavedView',
  'ScheduledReport',
  'Tag',
  'Department',
];

export const getExtendedClient = (prisma: PrismaClient) => {
  return prisma.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }: any) {
          if (model === 'InventoryTransaction') {
            return query(args);
          }

          const organizationId = TenancyContext.tryGetOrganizationId();
          const userId = TenancyContext.tryGetUserId();
          const userOrgId = TenancyContext.tryGetUserOrgId();
          const role = TenancyContext.role;
          const roleName = TenancyContext.roleName;
          const teamIds = TenancyContext.teamIds;
          const locationIds = TenancyContext.locationIds;

          // Skip for models that don't need isolation
          if (model === 'RefreshToken' || model === 'Invitation') {
            return query(args);
          }

          const isSoftDelete = softDeleteModels.includes(model);
          const isMultiTenant = multiTenancyModels.includes(model);

          // Standardize 'where' clause initialization only for operations that support it
          const supportsWhere = [
            'findFirst',
            'findMany',
            'count',
            'update',
            'updateMany',
            'delete',
            'deleteMany',
            'aggregate',
            'groupBy',
            'findUnique',
            'upsert',
          ].includes(operation);

          if (supportsWhere) {
            args.where = args.where || {};
          }

          const showArchived = Boolean(args.where?.showArchived);
          if (args.where && 'showArchived' in args.where) {
            delete args.where.showArchived;
          }

          const forceHardDelete = Boolean(args.where?.forceHardDelete);
          if (args.where && 'forceHardDelete' in args.where) {
            delete args.where.forceHardDelete;
          }

          // 1. SOFT DELETE: Filter out deleted records for read operations
          if (
            isSoftDelete &&
            [
              'findFirst',
              'findMany',
              'count',
              'aggregate',
              'groupBy',
              'findUnique', // Note: Prisma 5 might require findFirst for this to work with soft-delete
            ].includes(operation)
          ) {
            if (args.where?.deletedAt === undefined && !showArchived) {
              args.where = { ...args.where, deletedAt: null };
            }
          }

          // 2. MULTI-TENANCY: Force organizationId scoping
          // (not for Control Center requests, which manage every company)
          if (isMultiTenant && !TenancyContext.isPlatformScope) {
            const isBypass = args?.where?.bypassTenantCheck || args?.bypassTenantCheck;
            if (isBypass) {
              if (args?.where) delete args.where.bypassTenantCheck;
              if (args) delete args.bypassTenantCheck;
            } else if (!organizationId && process.env.STRICT_TENANT_ISOLATION === 'true') {
              throw new Error(
                `TenantIsolationViolation: Query on multi-tenant model '${model}' attempted without active organizationId context.`,
              );
            }

            if (organizationId) {
              // SAFEGUARD FOR UNIQUE OPERATIONS:
              // Since Prisma's findUnique/update/delete require unique identifiers and reject organizationId
              // in the where clause, we manually enforce RLS here by verifying ownership before mutation,
              // or converting to findFirst.
              if (['update', 'delete'].includes(operation)) {
                const record = await (prisma as any)[model].findFirst({
                  where: {
                    id: args.where.id,
                    organizationId,
                  },
                });
                if (!record) {
                  throw new Error(
                    `Record not found or access denied for ${model}`,
                  );
                }
                // If we reach here, it exists and is owned by the organization. Let the original operation run.
              } else if (operation === 'findUnique') {
                operation = 'findFirst';
              }

            if (
              [
                'findFirst',
                'findMany',
                'count',
                'updateMany',
                'deleteMany',
                'aggregate',
                'groupBy',
                'findUnique', // now handled as findFirst
              ].includes(operation)
            ) {
              args.where = { ...args.where, organizationId };

              // RBAC/LBAC Scoping
              if (
                role === SystemRole.LIMITED_TECHNICIAN &&
                ['WorkOrder', 'MaintenanceRequest'].includes(model)
              ) {
                args.where = {
                  ...args.where,
                  OR: [
                    { assignedToId: userOrgId },
                    { assignedTeamId: { in: teamIds } },
                    { requesterId: userOrgId },
                  ],
                };
              }

              // Contractors and operators: any work order list (search, sync, asset
              // history...) only contains orders assigned to them or their teams.
              if (
                TenancyContext.assignedOnly &&
                model === 'WorkOrder' &&
                operation === 'findMany'
              ) {
                const existingAnd = args.where.AND
                  ? [].concat(args.where.AND)
                  : [];
                args.where.AND = [
                  ...existingAnd,
                  {
                    OR: [
                      { assignedToId: userOrgId },
                      { technicians: { some: { userId: userOrgId } } },
                      { assignedTeam: { users: { some: { userOrgId } } } },
                    ],
                  },
                ];
              }

              // Requester Scoping: A requester should strictly only see their own submitted requests
              if (
                (seesOnlyOwnRequests(role) || seesOnlyOwnRequests(roleName)) &&
                model === 'MaintenanceRequest' &&
                userOrgId
              ) {
                const requesterFilter = userId && userId !== userOrgId
                  ? { OR: [{ requesterId: userOrgId }, { requesterId: userId }] }
                  : { requesterId: userOrgId };

                if (args.where.AND) {
                  args.where.AND = Array.isArray(args.where.AND)
                    ? [...args.where.AND, requesterFilter]
                    : [args.where.AND, requesterFilter];
                } else if (args.where.OR) {
                  args.where.AND = [{ OR: args.where.OR }, requesterFilter];
                  delete args.where.OR;
                } else {
                  args.where = { ...args.where, ...requesterFilter };
                }
              }
              // Location-based access. Users with full access (owners, admins)
              // are never narrowed just because they are assigned as a worker
              // somewhere. The restriction is ANDed with the query's own filter:
              // overwriting where.id / where.locationId made "get location X"
              // return one of the user's locations instead, and made updates
              // aimed at other rows hit the user's location.
              if (locationIds && locationIds.length > 0 && !TenancyContext.hasPermission('ALL')) {
                if (model === 'Asset') {
                  args.where.AND = [
                    ...(args.where.AND ? [].concat(args.where.AND) : []),
                    { locationId: { in: locationIds } },
                  ];
                } else if (model === 'Location') {
                  args.where.AND = [
                    ...(args.where.AND ? [].concat(args.where.AND) : []),
                    { id: { in: locationIds } },
                  ];
                } else if (model === 'WorkOrder') {
                  // Flatter structure for better indexing
                  const locationFilter = {
                    asset: { locationId: { in: locationIds } },
                  };
                  if (args.where.OR) {
                    args.where.AND = [
                      ...(args.where.AND ? [].concat(args.where.AND) : []),
                      { OR: args.where.OR },
                      { OR: [locationFilter, { assignedToId: userOrgId }] },
                    ];
                    delete args.where.OR;
                  } else {
                    args.where.OR = [
                      locationFilter,
                      { assignedToId: userOrgId },
                    ];
                  }
                }
              }
            }

            if (['create', 'createMany'].includes(operation)) {
              if (Array.isArray(args.data))
                args.data = args.data.map((i: any) => ({
                  ...i,
                  organizationId,
                }));
              else args.data = { ...args.data, organizationId };
            }
            if (operation === 'upsert') {
              args.create = { ...args.create, organizationId };
              args.update = { ...args.update, organizationId };
            }
          }
        }

          // 3. SOFT DELETE: Override delete operations to perform updates instead
          if (isSoftDelete) {
            if (operation === 'delete') {
              if (forceHardDelete) {
                return query(args);
              }
              const result = await (prisma as any)[model].update({
                where: args.where,
                data: { deletedAt: new Date() },
              });

              // Manual Audit for Delete (since it's now an update)
              if (organizationId) {
                (prisma as any).auditLog
                  ?.create({
                    data: {
                      action: 'DELETE',
                      model,
                      entityId: result?.id || args?.where?.id,
                      userId,
                      organizationId,
                      oldData: result, // result contains the state after soft-delete, or we could fetch before
                      createdAt: new Date(),
                    },
                  })
                  .catch(() => {});
              }
              return result;
            }
            if (operation === 'deleteMany') {
              if (forceHardDelete) {
                return query(args);
              }
              return (prisma as any)[model].updateMany({
                where: args.where,
                data: { deletedAt: new Date() },
              });
            }
          }

          // 4. PRE-FETCH OLD DATA (For Update Audit)
          let oldData = null;
          if (
            operation === 'update' &&
            organizationId &&
            model !== 'AuditLog'
          ) {
            oldData = await (prisma as any)[model]
              .findUnique({ where: args.where })
              .catch(() => null);
          }

          // Execute query
          const result = await query(args);

          // 5. AUTOMATED AUDIT LOGGING (Non-blocking)
          if (
            ['create', 'update', 'upsert', 'updateMany'].includes(operation) &&
            model !== 'AuditLog' &&
            organizationId
          ) {
            (prisma as any).auditLog
              ?.create({
                data: {
                  action: operation.toUpperCase(),
                  model,
                  entityId: typeof result?.id === 'string' ? result.id : typeof args?.where?.id === 'string' ? args.where.id : 'batch',
                  userId,
                  organizationId,
                  oldData: oldData,
                  newData: ['create', 'update', 'upsert'].includes(operation)
                    ? args.data || args.create
                    : null,
                  createdAt: new Date(),
                },
              })
              .catch(() => {});
          }

          return result;
        },
      },
    },
  });
};

export type ExtendedPrismaClient = ReturnType<typeof getExtendedClient>;
