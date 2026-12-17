import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ConflictResolverService } from './conflict-resolver.service';
import { ChangeLogService } from './change-log.service';
import { SyncOperationResult } from './types';
import {
  isAdminMember,
  resolveMemberAccess,
} from '../auth/constants/app-roles';
import {
  SyncActor,
  getSyncRefusal,
  pickSyncFields,
  visibleWorkOrders,
} from './sync-policy';

@Processor('sync-queue')
@Injectable()
export class SyncProcessor extends WorkerHost {
  private readonly logger = new Logger(SyncProcessor.name);

  constructor(
    private prisma: PrismaService,
    private conflictResolver: ConflictResolverService,
    private changeLog: ChangeLogService,
  ) {
    super();
  }

  async process(
    job: Job<{ id: string; organizationId: string }>,
  ): Promise<SyncOperationResult> {
    const { id, organizationId } = job.data;

    // 1. Fetch the operation from queue
    const op = await this.prisma.syncQueue.findFirst({
      where: { id, organizationId },
    });

    if (!op || op.status !== 'PENDING')
      return { success: false, error: 'Not pending' };

    await this.prisma.syncQueue.update({
      where: { id },
      data: { status: 'PROCESSING' },
    });

    try {
      // Re-check at apply time: access may have changed since the push, and
      // items stored before these checks existed were never validated.
      const actor = await this.loadActor(op.userId, op.organizationId);
      const refusal = getSyncRefusal(op.entityType, op.operation, actor);
      if (refusal) throw new Error(refusal);

      const model = this.prisma.workOrder as any;
      const payload = pickSyncFields(op.operation, op.payload as any, actor);

      if (op.operation === 'CREATE') {
        const result = await model.create({
          data: {
            ...payload,
            id: op.entityId,
            organizationId: op.organizationId,
            version: 1,
          },
        });
        await this.changeLog.record(
          op.entityType,
          result.id,
          'CREATE',
          1,
          [],
          op.organizationId,
        );
      } else if (op.operation === 'UPDATE') {
        const serverState = await model.findFirst({
          where: { id: op.entityId, ...visibleWorkOrders(actor) },
        });

        if (!serverState) throw new Error('Entity not found for update');

        const { resolvedData, hasConflict, rejectedFields } =
          await this.conflictResolver.resolve(
            op.entityType,
            op.entityId,
            payload,
            op.clientVersion,
            serverState,
            op.userId,
            op.organizationId,
          );

        const result = await model.update({
          where: { id: op.entityId },
          data: {
            ...Object.fromEntries(
              Object.keys(payload).map((key) => [key, resolvedData[key]]),
            ),
            version: { increment: 1 },
            updatedByDeviceId: op.deviceId,
          },
        });

        const newVersion = result.version;

        await this.changeLog.record(
          op.entityType,
          op.entityId,
          'UPDATE',
          newVersion,
          Object.keys(payload),
          op.organizationId,
        );
      }

      await this.prisma.syncQueue.update({
        where: { id },
        data: { status: 'COMPLETED', processedAt: new Date() },
      });
    } catch (err) {
      this.logger.error(`Sync Operation Failed: ${err.message}`);
      await this.prisma.syncQueue.update({
        where: { id },
        data: { status: 'FAILED', error: err.message },
      });
    }

    return { success: true };
  }

  private async loadActor(
    userOrgId: string,
    organizationId: string,
  ): Promise<SyncActor> {
    const member = await this.prisma.userOrganization.findFirst({
      where: {
        id: userOrgId,
        organizationId,
        deletedAt: null,
        user: { isActive: true, deletedAt: null },
      },
      include: {
        role: { include: { permissions: true } },
        customPermissions: true,
      },
    });
    if (!member)
      throw new Error('The member who made this change is not active.');

    const { permissions } = resolveMemberAccess(member.role.name, member, [
      ...member.role.permissions.map((p) => p.key),
      ...member.customPermissions.map((p) => p.key),
    ]);
    const isAdmin = isAdminMember(member.role.name);
    return {
      userOrgId,
      organizationId,
      can: (permission) => isAdmin || permissions.includes(permission),
    };
  }
}
