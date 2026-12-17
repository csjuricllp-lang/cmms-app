import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';
import { ensureDepartmentForLocationInTx } from './departments/departments.service';
import { AppRole, NEW_APP_ROLES } from './auth/constants/app-roles';
import { getDefaultPermissions, ROLE_PERMISSION_MANIFEST } from './auth/constants/role-defaults';

@Injectable()
export class AppService implements OnModuleInit {
  private readonly logger = new Logger(AppService.name);

  constructor(private prisma: PrismaService) {}

  getHello(): string {
    return 'Hello World!';
  }

  /**
   * On every server boot, sync permissions for all system roles across all orgs.
   * This is idempotent (safe to run multiple times) and ensures role permissions
   * never go stale when new features are added.
   */
  async onModuleInit() {
    try {
      const requests = await this.prisma.maintenanceRequest.findMany({
        where: { title: 'dfgdd' },
        select: { id: true, title: true, requesterId: true, guestName: true, requester: { select: { id: true, userId: true, user: { select: { id: true, name: true, email: true } } } } },
      });
      this.logger.log(`DFGDD REQUESTS: ${JSON.stringify(requests)}`);
      this.logger.log('Starting role permission sync...');
      let syncCount = 0;

      // Built-in roles an admin never changed get any default permission they
      // are missing (new features). Roles changed in Settings are left as set.
      const roles = await (this.prisma as any).role.findMany({
        where: { isCustomized: false },
        include: { permissions: { select: { key: true } } },
      });
      for (const role of roles) {
        const requiredPermissions = getDefaultPermissions(role.name);
        if (!requiredPermissions) continue;
        const existingKeys = new Set(role.permissions.map((p: any) => p.key));
        const missingKeys = requiredPermissions.filter((k) => !existingKeys.has(k));
        if (missingKeys.length === 0) continue;

        await (this.prisma as any).permission.createMany({
          data: missingKeys.map((key) => ({ key, name: key })),
          skipDuplicates: true,
        });
        await (this.prisma as any).role.update({
          where: { id: role.id },
          data: { permissions: { connect: missingKeys.map((key) => ({ key })) } },
        });
        this.logger.log(
          `Synced ${missingKeys.length} missing permissions to role "${role.name}" (org: ${role.organizationId}): ${missingKeys.join(', ')}`,
        );
        syncCount++;
      }

      this.logger.log(
        `Role permission sync complete. ${syncCount} roles updated.`,
      );

      await this.ensureMaintenanceManagerRoles();
      await this.ensureAppRoles();
      await this.ensureDepartmentsAndBackfillRequests();
      await this.migrateLegacyRequestStatuses();
    } catch (err) {
      // Non-fatal: log error but don't crash the server
      this.logger.error(
        'Role permission sync failed (non-fatal):',
        err?.message,
      );
    }
  }

  /**
   * Ensures every active non-system organization has a Maintenance Manager role.
   */
  private async ensureMaintenanceManagerRoles() {
    const SYSTEM_ORG_ID = '00000000-0000-0000-0000-000000000000';
    const orgs = await this.prisma.organization.findMany({
      where: { id: { not: SYSTEM_ORG_ID }, deletedAt: null },
      select: { id: true },
    });

    const requiredKeys = ROLE_PERMISSION_MANIFEST['Maintenance Manager'] || [];
    for (const key of requiredKeys) {
      await (this.prisma as any).permission.upsert({
        where: { key },
        update: {},
        create: { key, name: key },
      });
    }

    for (const org of orgs) {
      const existing = await this.prisma.role.findFirst({
        where: { organizationId: org.id, name: 'Maintenance Manager' },
        select: { id: true },
      });
      if (existing) continue;

      await (this.prisma as any).role.create({
        data: {
          name: 'Maintenance Manager',
          description:
            'Maintenance Manager has full access to manage maintenance operations, work orders, assets, and teams',
          isSystem: true,
          organizationId: org.id,
          permissions: {
            connect: requiredKeys.map((key) => ({ key })),
          },
        },
      });
      this.logger.log(
        `Provisioned missing "Maintenance Manager" role for org ${org.id}`,
      );
    }
  }

  /**
   * Gives every existing organization the seven app roles. Only creates what is
   * missing: a role that already has the name (custom or edited) is left as is.
   */
  private async ensureAppRoles() {
    const SYSTEM_ORG_ID = '00000000-0000-0000-0000-000000000000';
    const definitions = [
      ...NEW_APP_ROLES,
      {
        name: AppRole.TECHNICIAN,
        description: 'Industrial maintenance staff focusing on task execution',
        permissions: ROLE_PERMISSION_MANIFEST.TECHNICIAN,
      },
    ];

    await this.prisma.permission.createMany({
      data: Array.from(new Set(definitions.flatMap((d) => d.permissions))).map(
        (key) => ({ key, name: key }),
      ),
      skipDuplicates: true,
    });

    const orgs = await this.prisma.organization.findMany({
      where: { id: { not: SYSTEM_ORG_ID }, deletedAt: null },
      select: { id: true, roles: { select: { name: true } } },
    });

    for (const org of orgs) {
      const existing = new Set(org.roles.map((r) => r.name.toUpperCase()));
      for (const def of definitions) {
        if (existing.has(def.name.toUpperCase())) continue;
        await this.prisma.role.create({
          data: {
            name: def.name,
            description: def.description,
            isSystem: true,
            organizationId: org.id,
            permissions: { connect: def.permissions.map((key) => ({ key })) },
          },
        });
        this.logger.log(`Provisioned "${def.name}" role for org ${org.id}`);
      }
    }
  }

  /**
   * Cleans up unreferenced starter departments and backfills legacy requests
   * with DEPT/0001 serial numbers derived from their location (or GENR fallback).
   */
  private async ensureDepartmentsAndBackfillRequests() {
    const SYSTEM_ORG_ID = '00000000-0000-0000-0000-000000000000';
    const orgs = await this.prisma.organization.findMany({
      where: { id: { not: SYSTEM_ORG_ID }, deletedAt: null },
      select: { id: true },
    });

    for (const org of orgs) {
      // Remove previously seeded generic starter departments that have no location link or requests
      await this.prisma.department.deleteMany({
        where: {
          organizationId: org.id,
          locationId: null,
          code: { in: ['PROD', 'QCTL', 'QASS', 'STOR', 'MAIN'] },
          requests: { none: {} },
        },
      });

      const pendingBackfill = await this.prisma.maintenanceRequest.findMany({
        where: {
          organizationId: org.id,
          requestNumber: null,
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          location: { select: { id: true, name: true } },
          asset: { select: { location: { select: { id: true, name: true } } } },
        },
      });

      if (pendingBackfill.length === 0) continue;

      let fallbackDept = await this.prisma.department.findFirst({
        where: { organizationId: org.id, code: 'GENR' },
      });
      if (!fallbackDept) {
        fallbackDept = await this.prisma.department.create({
          data: {
            name: 'General',
            code: 'GENR',
            isMaintenance: false,
            organizationId: org.id,
          },
        });
      }

      for (const req of pendingBackfill) {
        const targetLocation = req.location || req.asset?.location || null;
        await this.prisma.$transaction(async (tx: any) => {
          const targetDeptId = targetLocation
            ? (
                await ensureDepartmentForLocationInTx(
                  tx,
                  org.id,
                  targetLocation,
                )
              ).id
            : fallbackDept!.id;

          const allocated = await tx.$queryRaw<
            Array<{ id: string; code: string; assignedSerial: number }>
          >`
            UPDATE "Department"
            SET "nextSerial" = "nextSerial" + 1, "updatedAt" = NOW()
            WHERE "id" = ${targetDeptId} AND "organizationId" = ${org.id}
            RETURNING "id", "code", ("nextSerial" - 1) AS "assignedSerial"
          `;
          if (!allocated || allocated.length === 0) return;
          const row = allocated[0];
          const formatted = `${row.code}/${String(Number(row.assignedSerial)).padStart(4, '0')}`;
          await tx.maintenanceRequest.update({
            where: { id: req.id },
            data: {
              departmentId: row.id,
              requestNumber: formatted,
            },
          });
        });
      }

      this.logger.log(
        `Backfilled request numbers for ${pendingBackfill.length} legacy request(s) in org ${org.id}.`,
      );
    }
  }

  /**
   * Migrates legacy request statuses (PENDING/APPROVED/REJECTED) to the A.5.1 stages.
   */
  private async migrateLegacyRequestStatuses() {
    try {
      const [ackCount, allocCount, cancelCount] = await Promise.all([
        this.prisma.$executeRawUnsafe(
          `UPDATE "MaintenanceRequest" SET status = 'TO_ACKNOWLEDGE' WHERE status::text = 'PENDING'`,
        ),
        this.prisma.$executeRawUnsafe(
          `UPDATE "MaintenanceRequest" SET status = 'ALLOCATED' WHERE status::text = 'APPROVED'`,
        ),
        this.prisma.$executeRawUnsafe(
          `UPDATE "MaintenanceRequest" SET status = 'CANCELLED', "cancellationReason" = 'Declined' WHERE status::text = 'REJECTED'`,
        ),
      ]);
      const migrated = (Number(ackCount) || 0) + (Number(allocCount) || 0) + (Number(cancelCount) || 0);
      if (migrated > 0) {
        this.logger.log(
          `Migrated ${migrated} legacy request status(es) to A.5.1 stages.`,
        );
      }
    } catch (err: any) {
      this.logger.warn(`Legacy request status check: ${err?.message || err}`);
    }
  }
}
