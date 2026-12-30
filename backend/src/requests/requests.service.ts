import { nextWorkOrderNo } from '../work-orders/work-order-number';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateRequestDto,
  RequestCondition,
  UpdateRequestDto,
} from './dto/request.dto';
import { CreatePublicRequestDto } from './dto/create-public-request.dto';
import { RequestQueryDto, RequestSortField } from './dto/request-query.dto';
import { ApproveRequestDto } from './dto/approve-request.dto';
import { TenancyContext } from '../common/tenancy.context';
import { acceptsForDepartment, seesOnlyOwnRequests } from '../auth/constants/app-roles';
import { NotificationsService } from '../notifications/notifications.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AppEvents } from '../events/app-events';
import { DEFAULT_PM_TIMEZONE, atLocalTime, localDateKey } from '../preventive-maintenance/pm-recurrence';

/** 11:59:59 PM today in the given timezone. */
function endOfTodayIn(timezone: string): Date {
  return new Date(atLocalTime(localDateKey(new Date(), timezone), '11:59 PM', timezone).getTime() + 59_999);
}
import { ensureDepartmentForLocationInTx } from '../departments/departments.service';

export interface RequestProgressOption {
  id: string;
  label: string;
  description: string;
  isActive: boolean;
}

export const DEFAULT_REQUEST_PROGRESS_OPTIONS: RequestProgressOption[] = [
  {
    id: 'yet-to-attend',
    label: 'Yet to Attend',
    description: 'Allocated, technician has not started.',
    isActive: true,
  },
  {
    id: 'diagnosing',
    label: 'Diagnosing',
    description: 'Attended, root cause not yet found.',
    isActive: true,
  },
  {
    id: 'spares-awaited',
    label: 'Spares Awaited',
    description: 'Spares needed; ordered or being ordered.',
    isActive: true,
  },
  {
    id: 'awaiting-vendor',
    label: 'Awaiting Vendor',
    description: 'Waiting for an outside vendor or the machine maker (OEM).',
    isActive: true,
  },
  {
    id: 'awaiting-machine-release',
    label: 'Awaiting Machine Release',
    description: 'Production cannot stop the machine yet.',
    isActive: true,
  },
  {
    id: 'technician-on-leave',
    label: 'Technician on Leave',
    description: 'Assigned technician is absent.',
    isActive: true,
  },
  {
    id: 'technician-on-other-job',
    label: 'Technician on Other Job',
    description: 'Assigned technician is busy with higher-priority work.',
    isActive: true,
  },
  {
    id: 'repair-in-progress',
    label: 'Repair in Progress',
    description: 'Work is being carried out.',
    isActive: true,
  },
  {
    id: 'repair-done-testing',
    label: 'Repair Done – Testing',
    description: 'Work finished, being tested before handing back.',
    isActive: true,
  },
];

@Injectable()
export class RequestsService {
  private readonly logger = new Logger(RequestsService.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    @Optional() private eventEmitter?: EventEmitter2,
  ) { }

  private normalizeCondition(value?: string | null): RequestCondition | null {
    if (value === undefined || value === null) return null;
    const raw = String(value).trim().toUpperCase().replace(/[\s-]+/g, '_');
    if (!raw) return null;
    const valid = Object.values(RequestCondition) as string[];
    if (!valid.includes(raw)) {
      throw new BadRequestException(`Invalid request condition: "${value}".`);
    }
    return raw as RequestCondition;
  }

  private async resolveStageActorInTx(
    tx: any,
    fallback?: { changedById?: string | null; changedByName?: string | null },
  ): Promise<{ changedById: string | null; changedByName: string }> {
    const userOrgId =
      fallback?.changedById ?? TenancyContext.tryGetUserOrgId() ?? null;
    if (fallback?.changedByName && fallback.changedByName.trim()) {
      return { changedById: userOrgId, changedByName: fallback.changedByName.trim() };
    }
    if (userOrgId && tx?.userOrganization?.findUnique) {
      const uo = await tx.userOrganization
        .findUnique({
          where: { id: userOrgId },
          select: { user: { select: { name: true, email: true } } },
        })
        .catch(() => null);
      const resolvedName = uo?.user?.name || uo?.user?.email;
      if (resolvedName) {
        return { changedById: userOrgId, changedByName: resolvedName };
      }
    }
    const userId = TenancyContext.tryGetUserId() || TenancyContext.userId;
    if (userId && tx?.user?.findUnique) {
      const u = await tx.user
        .findUnique({
          where: { id: userId },
          select: { name: true, email: true },
        })
        .catch(() => null);
      const resolvedName = u?.name || u?.email;
      if (resolvedName) {
        return { changedById: userOrgId, changedByName: resolvedName };
      }
    }
    return {
      changedById: userOrgId,
      changedByName: userOrgId ? 'User' : 'System',
    };
  }

  private async recordStageChangeInTx(
    tx: any,
    params: {
      organizationId: string;
      requestId: string;
      fromStage?: string | null;
      toStage: string;
      changedById?: string | null;
      changedByName?: string | null;
      reason?: string | null;
      changedAt?: Date;
    },
  ) {
    if (!tx?.requestStageHistory?.create) return;
    const actor = await this.resolveStageActorInTx(tx, {
      changedById: params.changedById,
      changedByName: params.changedByName,
    });
    await tx.requestStageHistory.create({
      data: {
        organizationId: params.organizationId,
        requestId: params.requestId,
        fromStage: (params.fromStage as any) || null,
        toStage: params.toStage as any,
        changedById: actor.changedById,
        changedByName: actor.changedByName,
        reason: params.reason || null,
        changedAt: params.changedAt || new Date(),
      },
    });
  }

  private async notifyManagersOfNewRequest(organizationId: string, req: any) {
    try {
      const managers = await this.prisma.userOrganization.findMany({
        where: {
          organizationId,
          user: { isActive: true, deletedAt: null }, // Exclude deleted or disabled manager accounts
          role: {
            name: {
              notIn: [
                'TECHNICIAN',
                'LIMITED TECHNICIAN',
                'LIMITED_TECHNICIAN',
                'REQUESTER',
                'CUSTOMER DEPARTMENT MANAGER',
                'VIEW ONLY',
              ],
              mode: 'insensitive',
            },
          },
          OR: [
            {
              role: {
                name: {
                  in: [
                    'ADMINISTRATOR',
                    'OWNER',
                    'MANAGER',
                    'ADMIN',
                    'LIMITED ADMINISTRATOR',
                    'MAINTENANCE MANAGER',
                    'MAINTENANCE LEADS',
                  ],
                  mode: 'insensitive',
                },
              },
            },
            {
              role: {
                permissions: {
                  some: {
                    key: {
                      in: [
                        'requests.update',
                        'requests.delete',
                        'work-orders.assign',
                      ],
                    },
                  },
                },
              },
            },
            {
              customPermissions: {
                some: {
                  key: {
                    in: [
                      'requests.update',
                      'requests.delete',
                      'work-orders.assign',
                    ],
                  },
                },
              },
            },
          ],
        },
        include: { user: true },
        take: 50, // Cap notification fan-out to prevent DoS
      });

      for (const mgr of managers) {
        // Do not self-notify if the manager is the one who submitted the request
        if (req.requesterId && mgr.id === req.requesterId) {
          continue;
        }
        await this.notificationsService.notifyAdminOfNewRequest(
          mgr.id,
          organizationId,
          req,
          mgr.user?.email,
          mgr.user?.phone,
        );
      }
    } catch (err) {
      console.error('Failed to notify managers of new request:', err);
    }
  }

  /**
   * Resolves the target department (strictly non-maintenance requester department)
   * and atomically increments its serial counter inside the active transaction so
   * generated numbers (DEPT/0001, DEPT/10000) never collide, reset yearly, or repeat.
   */
  private async allocateRequestNumberInTx(
    tx: any,
    organizationId: string,
    opts: {
      targetLocation?: { id: string; name: string } | null;
      requestedDepartmentId?: string | null;
      requesterDepartmentName?: string | null;
    },
  ): Promise<{ departmentId: string; requestNumber: string; serial: number }> {
    let targetDeptId: string | null = null;

    // 1. Explicit requested department (must be active and NOT Maintenance)
    if (opts.requestedDepartmentId?.trim()) {
      const explicitDept = await tx.department.findFirst({
        where: {
          id: opts.requestedDepartmentId.trim(),
          organizationId,
          isActive: true,
          isMaintenance: false,
        },
        select: { id: true },
      });
      if (explicitDept) {
        targetDeptId = explicitDept.id;
      }
    }

    // 2. Operational location's department (derived from the selected asset)
    if (!targetDeptId && opts.targetLocation) {
      const dept = await ensureDepartmentForLocationInTx(
        tx,
        organizationId,
        opts.targetLocation,
      );
      if (dept) {
        const deptRow = await tx.department.findFirst({
          where: { id: dept.id, isMaintenance: false, isActive: true },
          select: { id: true },
        });
        if (deptRow) {
          targetDeptId = deptRow.id;
        }
      }
    }

    // 3. Requester's user profile department (fallback if asset has no department/location)
    if (!targetDeptId && opts.requesterDepartmentName?.trim()) {
      const userDept = await tx.department.findFirst({
        where: {
          organizationId,
          isActive: true,
          isMaintenance: false,
          OR: [
            { name: { equals: opts.requesterDepartmentName.trim(), mode: 'insensitive' } },
            { code: { equals: opts.requesterDepartmentName.trim(), mode: 'insensitive' } },
          ],
        },
        select: { id: true },
      });
      if (userDept) {
        targetDeptId = userDept.id;
      }
    }

    // 4. Fallback to general non-maintenance department (GENR)
    if (!targetDeptId) {
      let fallback = await tx.department.findFirst({
        where: { organizationId, code: 'GENR', isMaintenance: false },
        select: { id: true },
      });
      if (!fallback) {
        try {
          fallback = await tx.department.create({
            data: {
              name: 'General',
              code: 'GENR',
              isMaintenance: false,
              isActive: true,
              organizationId,
            },
            select: { id: true },
          });
        } catch {
          fallback = await tx.department.findFirst({
            where: { organizationId, code: 'GENR', isMaintenance: false },
            select: { id: true },
          });
        }
      }
      if (!fallback) {
        fallback = await tx.department.findFirst({
          where: { organizationId, isActive: true, isMaintenance: false },
          orderBy: [{ createdAt: 'asc' }],
          select: { id: true },
        });
      }
      if (!fallback) {
        throw new BadRequestException(
          'No active non-maintenance department configured for this organization.',
        );
      }
      targetDeptId = fallback.id;
    }

    const allocated = await tx.$queryRaw<
      Array<{ id: string; code: string; assignedSerial: number }>
    >`
      UPDATE "Department"
      SET "nextSerial" = "nextSerial" + 1, "updatedAt" = NOW()
      WHERE "id" = ${targetDeptId} AND "organizationId" = ${organizationId}
      RETURNING "id", "code", ("nextSerial" - 1) AS "assignedSerial"
    `;
    const row = allocated?.[0];
    if (!row) {
      throw new BadRequestException('Failed to allocate request number.');
    }

    const serial = Number(row.assignedSerial);
    const requestNumber = `${row.code}/${String(serial).padStart(4, '0')}`;
    return { departmentId: row.id, requestNumber, serial };
  }

  /**
   * Secure, tenant-isolated public endpoint handler for unauthenticated maintenance request submissions.
   */
  async createPublic(dto: CreatePublicRequestDto) {
    const {
      organizationId,
      assetId,
      locationId,
      departmentId,
      departmentLocationId,
      title,
      description,
      guestName,
      guestEmail,
      guestPhone,
      imageUrl,
      documentUrl,
      condition,
    } = dto || ({} as CreatePublicRequestDto);

    if (!organizationId || typeof organizationId !== 'string') {
      throw new BadRequestException('Organization ID is required.');
    }

    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      throw new BadRequestException('Title is required.');
    }

    const validatedPublicCondition = this.normalizeCondition(condition);
    if (!validatedPublicCondition) {
      throw new BadRequestException('Condition is mandatory when raising a request.');
    }

    // 1. Verify organization exists and is active
    const org = await this.prisma.organization.findFirst({
      where: { id: organizationId, deletedAt: null },
      select: { id: true },
    });
    if (!org) {
      throw new BadRequestException('Invalid organization.');
    }

    // 2. Validate asset ownership & cross-table location relationship
    let validAssetId: string | null = null;
    let validLocationId: string | null = null;

    if (assetId && typeof assetId === 'string' && assetId.trim().length > 0) {
      const asset = await this.prisma.asset.findFirst({
        where: { id: assetId.trim(), organizationId, deletedAt: null },
        select: { id: true, locationId: true },
      });
      if (!asset) {
        throw new BadRequestException('Invalid asset for this organization.');
      }
      validAssetId = asset.id;

      // Cross-table Relational Integrity: Asset to Location check
      if (
        locationId &&
        asset.locationId &&
        asset.locationId !== locationId.trim()
      ) {
        throw new BadRequestException(
          'The selected asset does not belong to the provided location.',
        );
      }

      // Auto-assign asset's location if none was explicitly given
      if (!locationId && asset.locationId) {
        validLocationId = asset.locationId;
      }
    }

    // 3. Validate location ownership if locationId is provided or derived
    let resolvedLocationObj: { id: string; name: string } | null = null;
    const targetLocationId = locationId?.trim() || validLocationId;
    if (targetLocationId) {
      const location = await this.prisma.location.findFirst({
        where: { id: targetLocationId, organizationId, deletedAt: null },
        select: { id: true, name: true },
      });
      if (!location) {
        throw new BadRequestException(
          'Invalid location for this organization.',
        );
      }
      validLocationId = location.id;
      resolvedLocationObj = location;
    }

    let departmentLocationObj: { id: string; name: string } | null = null;
    if (departmentLocationId && String(departmentLocationId).trim() !== '') {
      const deptLoc = await this.prisma.location.findFirst({
        where: {
          id: String(departmentLocationId).trim(),
          organizationId,
          deletedAt: null,
        },
        select: { id: true, name: true },
      });
      if (!deptLoc) {
        throw new BadRequestException(
          'Invalid department location for this organization.',
        );
      }
      departmentLocationObj = deptLoc;
      if (!validLocationId) {
        validLocationId = deptLoc.id;
      }
    }

    // 4. Create the maintenance request securely with atomic department request number
    const newRequest = await this.prisma.$transaction(async (tx: any) => {
      const { departmentId: resolvedDeptId, requestNumber, serial } =
        await this.allocateRequestNumberInTx(tx, organizationId, {
          targetLocation: departmentLocationObj || resolvedLocationObj,
          requestedDepartmentId: departmentId,
        });

      const normalizedPublicCondition = this.normalizeCondition(condition);
      const publicPriority =
        normalizedPublicCondition === RequestCondition.BREAKDOWN ||
          normalizedPublicCondition === RequestCondition.UNSAFE
          ? 'HIGH'
          : 'MEDIUM';

      let relId: string | null = (dto as any)?.relatedRequestId?.trim() || null;
      let relNumber: string | null = (dto as any)?.relatedRequestNumber?.trim() || null;

      if (relId && !relNumber) {
        const rel = await tx.maintenanceRequest.findFirst({
          where: { id: relId, organizationId },
          select: { id: true, requestNumber: true },
        });
        if (rel) {
          relNumber = rel.requestNumber;
        } else {
          relId = null;
        }
      } else if (relNumber && !relId) {
        const rel = await tx.maintenanceRequest.findFirst({
          where: {
            organizationId,
            requestNumber: { equals: relNumber, mode: 'insensitive' },
          },
          select: { id: true, requestNumber: true },
        });
        if (rel) {
          relId = rel.id;
          relNumber = rel.requestNumber;
        }
      }

      const created = await tx.maintenanceRequest.create({
        data: {
          title: String(title).trim().slice(0, 255),
          description: description ? String(description).slice(0, 2000) : null,
          organizationId,
          assetId: validAssetId,
          locationId: validLocationId,
          departmentId: resolvedDeptId,
          requestNumber,
          serial,
          relatedRequestId: relId,
          relatedRequestNumber: relNumber,
          guestName: guestName ? String(guestName).trim().slice(0, 100) : null,
          guestEmail: guestEmail ? String(guestEmail).trim().slice(0, 255) : null,
          guestPhone: guestPhone ? String(guestPhone).trim().slice(0, 30) : null,
          imageUrl: imageUrl ? String(imageUrl).slice(0, 500) : null,
          documentUrl: documentUrl ? String(documentUrl).slice(0, 500) : null,
          priority: publicPriority,
          status: 'TO_ACKNOWLEDGE',
          condition: normalizedPublicCondition,
        },
        select: {
          id: true,
          requestNumber: true,
          serial: true,
          status: true,
          condition: true,
          createdAt: true,
          title: true,
        },
      });

      await this.recordStageChangeInTx(tx, {
        organizationId,
        requestId: created.id,
        fromStage: null,
        toStage: 'TO_ACKNOWLEDGE',
        changedById: null,
        changedByName: guestName ? String(guestName).trim() : 'Public Requester',
        changedAt: created.createdAt || new Date(),
      });

      return created;
    });

    // Asynchronously dispatch notifications without blocking HTTP response
    this.notifyManagersOfNewRequest(organizationId, newRequest).catch((err) => {
      this.logger.error('Failed to notify managers of new public request:', err);
    });

    // 5. Return sanitized confirmation (does NOT echo internal asset/location/org details)
    return {
      message: 'Maintenance request submitted successfully.',
      requestId: newRequest.id,
      requestNumber: newRequest.requestNumber,
      status: newRequest.status,
      submittedAt: newRequest.createdAt,
    };
  }

  async create(createRequestDto: CreateRequestDto, requesterId?: string, orgId?: string) {
    const organizationId = TenancyContext.tryGetOrganizationId() || orgId || createRequestDto.organizationId;

    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    let validAssetId: string | null = null;
    let validLocationId: string | null = null;

    // Validate asset ownership & cross-table location relationship (Asset is mandatory)
    const rawAssetId = createRequestDto.assetId?.trim();
    if (!rawAssetId) {
      throw new BadRequestException('Asset is required when raising a request.');
    }

    // Condition is mandatory when raising a request
    const validatedCondition = this.normalizeCondition(createRequestDto.condition);
    if (!validatedCondition) {
      throw new BadRequestException('Condition is mandatory when raising a request.');
    }

    const asset = await this.prisma.asset.findFirst({
      where: {
        id: rawAssetId,
        organizationId,
        deletedAt: null,
      },
      select: { id: true, locationId: true },
    });
    if (!asset) {
      throw new BadRequestException('Invalid asset for this organization.');
    }
    validAssetId = asset.id;

    // Cross-table Relational Integrity: Asset to Location check
    if (
      createRequestDto.locationId &&
      asset.locationId &&
      asset.locationId !== createRequestDto.locationId.trim()
    ) {
      throw new BadRequestException(
        'The selected asset does not belong to the provided location.',
      );
    }

    // Auto-assign asset's location if none was explicitly given
    if (!createRequestDto.locationId && asset.locationId) {
      validLocationId = asset.locationId;
    }

    // Validate location ownership if provided or derived
    let resolvedLocationObj: { id: string; name: string } | null = null;
    const targetLocId =
      createRequestDto.locationId?.trim() || validLocationId;
    if (targetLocId) {
      const location = await this.prisma.location.findFirst({
        where: {
          id: targetLocId,
          organizationId,
          deletedAt: null,
        },
        select: { id: true, name: true },
      });
      if (!location) {
        throw new BadRequestException(
          'Invalid location for this organization.',
        );
      }
      validLocationId = location.id;
      resolvedLocationObj = location;
    }

    let departmentLocationObj: { id: string; name: string } | null = null;
    if (
      createRequestDto.departmentLocationId &&
      String(createRequestDto.departmentLocationId).trim() !== ''
    ) {
      const deptLoc = await this.prisma.location.findFirst({
        where: {
          id: String(createRequestDto.departmentLocationId).trim(),
          organizationId,
          deletedAt: null,
        },
        select: { id: true, name: true },
      });
      if (!deptLoc) {
        throw new BadRequestException(
          'Invalid department location for this organization.',
        );
      }
      departmentLocationObj = deptLoc;
      if (!validLocationId) {
        validLocationId = deptLoc.id;
      }
    }

    // Snapshot original submitter identity for immutable audit provenance
    let submitterSnapshotName = createRequestDto.guestName
      ? String(createRequestDto.guestName).trim().slice(0, 100)
      : null;
    let submitterSnapshotEmail = createRequestDto.guestEmail
      ? String(createRequestDto.guestEmail).trim().slice(0, 255)
      : null;

    if (requesterId) {
      const requesterMembership = await this.prisma.userOrganization.findUnique({
        where: { id: requesterId },
        include: {
          user: { select: { name: true, email: true, department: true } },
        },
      });
      if (requesterMembership) {
        if (!submitterSnapshotName && requesterMembership.user) {
          submitterSnapshotName = requesterMembership.user.name;
          if (!submitterSnapshotEmail) {
            submitterSnapshotEmail = requesterMembership.user.email;
          }
        }
      }
    }

    // Explicit field mapping to prevent mass assignment, with atomic DEPT/0001 number generation
    const newReq = await this.prisma.$transaction(async (tx: any) => {
      let requesterDeptName: string | null = null;
      if (requesterId && tx.userOrganization?.findUnique) {
        const uOrg = await tx.userOrganization.findUnique({
          where: { id: requesterId },
          include: { user: { select: { department: true } } },
        });
        requesterDeptName = uOrg?.user?.department || null;
      }

      // Check if the asset's location is mapped to an active non-maintenance department
      let assetDeptId: string | null = null;
      if (asset?.locationId) {
        const deptForAsset = await tx.department.findFirst({
          where: {
            organizationId,
            locationId: asset.locationId,
            isActive: true,
            isMaintenance: false,
          },
          select: { id: true },
        });
        if (deptForAsset) {
          assetDeptId = deptForAsset.id;
        }
      }

      const { departmentId: resolvedDeptId, requestNumber, serial } =
        await this.allocateRequestNumberInTx(tx, organizationId, {
          targetLocation: departmentLocationObj || resolvedLocationObj,
          requestedDepartmentId: createRequestDto.departmentId || assetDeptId,
          requesterDepartmentName: requesterDeptName,
        });

      const normalizedCreateCond = this.normalizeCondition(createRequestDto.condition);
      const isBreakdownOrUnsafe =
        normalizedCreateCond === RequestCondition.BREAKDOWN ||
        normalizedCreateCond === RequestCondition.UNSAFE;
      const initialPriority =
        isBreakdownOrUnsafe &&
          (!createRequestDto.priority ||
            createRequestDto.priority === 'NONE' ||
            createRequestDto.priority === 'MEDIUM')
          ? 'HIGH'
          : (createRequestDto.priority as any) || 'MEDIUM';

      let relId: string | null = createRequestDto.relatedRequestId?.trim() || null;
      let relNumber: string | null = createRequestDto.relatedRequestNumber?.trim() || null;

      if (relId && !relNumber) {
        const rel = await tx.maintenanceRequest.findFirst({
          where: { id: relId, organizationId },
          select: { id: true, requestNumber: true },
        });
        if (rel) {
          relNumber = rel.requestNumber;
        } else {
          relId = null;
        }
      } else if (relNumber && !relId) {
        const rel = await tx.maintenanceRequest.findFirst({
          where: {
            organizationId,
            requestNumber: { equals: relNumber, mode: 'insensitive' },
          },
          select: { id: true, requestNumber: true },
        });
        if (rel) {
          relId = rel.id;
          relNumber = rel.requestNumber;
        }
      }

      const resolvedProblem = String(createRequestDto.title || (createRequestDto as any).problem || '').trim().slice(0, 255);
      if (!resolvedProblem) {
        throw new BadRequestException('Problem is required when raising a request.');
      }

      const createdReq = await tx.maintenanceRequest.create({
        data: {
          title: resolvedProblem,
          description: createRequestDto.description
            ? String(createRequestDto.description).slice(0, 2000)
            : null,
          priority: initialPriority,
          condition: normalizedCreateCond,
          assetId: validAssetId,
          locationId: validLocationId,
          departmentId: resolvedDeptId,
          requestNumber,
          serial,
          relatedRequestId: relId,
          relatedRequestNumber: relNumber,
          guestName: submitterSnapshotName,
          guestEmail: submitterSnapshotEmail,
          guestPhone: createRequestDto.guestPhone
            ? String(createRequestDto.guestPhone).trim().slice(0, 30)
            : null,
          imageUrl: createRequestDto.imageUrl
            ? String(createRequestDto.imageUrl).slice(0, 500)
            : null,
          documentUrl: createRequestDto.documentUrl
            ? String(createRequestDto.documentUrl).slice(0, 500)
            : null,
          requesterId: requesterId || null,
          organizationId,
          status: 'TO_ACKNOWLEDGE', // Always starts as To Acknowledge on Create Request
        },
        include: {
          asset: { select: { id: true, name: true } },
          department: { select: { id: true, name: true, code: true, isMaintenance: true } },
          location: { select: { id: true, name: true } },
          relatedRequest: {
            select: {
              id: true,
              requestNumber: true,
              title: true,
              status: true,
              createdAt: true,
              closedAt: true,
            },
          },
          repeatingRequests: {
            select: {
              id: true,
              requestNumber: true,
              title: true,
              status: true,
              createdAt: true,
              closedAt: true,
            },
          },
          requester: {
            select: {
              id: true,
              user: { select: { id: true, name: true, email: true } },
            },
          },
        },
      });

      await this.recordStageChangeInTx(tx, {
        organizationId,
        requestId: createdReq.id,
        fromStage: null,
        toStage: 'TO_ACKNOWLEDGE',
        changedById: requesterId || null,
        changedByName: submitterSnapshotName || 'System',
        changedAt: createdReq.createdAt || new Date(),
      });

      return {
        ...createdReq,
        problem: createdReq.title,
      };
    });
    // Asynchronously dispatch notifications without blocking HTTP response
    this.notifyManagersOfNewRequest(organizationId, newReq).catch((err) => {
      this.logger.error('Failed to notify managers of new request:', err);
    });
    return newReq;
  }

  async autoCloseOverdueResolvedRequests(organizationId: string) {
    try {
      if (!this.prisma?.maintenanceRequest?.findMany) return;
      const setting = await this.prisma.setting?.findUnique?.({
        where: {
          key_organizationId: {
            key: 'request_auto_close_days',
            organizationId,
          },
        },
      });
      let autoCloseDays = 7;
      if (setting?.value) {
        try {
          const parsed = parseInt(JSON.parse(setting.value), 10);
          if (!isNaN(parsed) && parsed >= 1) autoCloseDays = parsed;
        } catch {
          const parsed = parseInt(setting.value, 10);
          if (!isNaN(parsed) && parsed >= 1) autoCloseDays = parsed;
        }
      }

      const cutoffDate = new Date(Date.now() - autoCloseDays * 24 * 60 * 60 * 1000);

      const overdueRequests = await this.prisma.maintenanceRequest.findMany({
        where: {
          organizationId,
          status: 'RESOLVED',
          deletedAt: null,
          resolvedAt: { lte: cutoffDate },
        },
        select: { id: true, resolvedAt: true },
        take: 50,
      });

      if (!overdueRequests || overdueRequests.length === 0) return;

      const now = new Date();
      for (const req of overdueRequests) {
        await this.prisma.$transaction(async (tx: any) => {
          await tx.maintenanceRequest.update({
            where: { id: req.id },
            data: {
              status: 'CLOSED',
              closedAt: now,
            },
          });

          await this.recordStageChangeInTx(tx, {
            organizationId,
            requestId: req.id,
            fromStage: 'RESOLVED',
            toStage: 'CLOSED',
            changedById: null,
            changedByName: 'System (Auto-closed)',
            reason: `Auto-closed after ${autoCloseDays} days without requester response`,
            changedAt: now,
          });
        });
      }
    } catch (err) {
      // Non-blocking auto-close sweep
    }
  }

  async findAll(query: RequestQueryDto) {
    const organizationId = TenancyContext.organizationId;

    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    // Auto-close overdue resolved requests according to configured autoCloseDays
    await this.autoCloseOverdueResolvedRequests(organizationId);

    const {
      search,
      status,
      priority,
      condition,
      scope,
      assetId,
      locationId,
      assigneeId,
      requesterId,
      departmentId,
      from,
      to,
      sortBy,
      sortOrder = 'desc',
      limit,
      offset,
    } = query;

    // Strict bounds to prevent CPU/Memory Denial of Service
    const take = Math.min(Math.max(1, Number(limit) || 50), 200);
    const skip = Math.max(0, Number(offset) || 0);

    const andConditions: any[] = [
      { organizationId },
      { deletedAt: null },
    ];

    if (search && search.trim()) {
      const term = search.trim();
      andConditions.push({
        OR: [
          { requestNumber: { contains: term, mode: 'insensitive' } },
          { relatedRequestNumber: { contains: term, mode: 'insensitive' } },
          { title: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
          { asset: { name: { contains: term, mode: 'insensitive' } } },
          { location: { name: { contains: term, mode: 'insensitive' } } },
          { department: { name: { contains: term, mode: 'insensitive' } } },
          { requester: { user: { name: { contains: term, mode: 'insensitive' } } } },
          { requester: { user: { email: { contains: term, mode: 'insensitive' } } } },
          { guestName: { contains: term, mode: 'insensitive' } },
          { guestEmail: { contains: term, mode: 'insensitive' } },
          { workOrder: { assignedTo: { user: { name: { contains: term, mode: 'insensitive' } } } } },
          { workOrder: { assignedTeam: { name: { contains: term, mode: 'insensitive' } } } },
        ],
      });
    }

    if (status && status.trim()) {
      const statusList = status
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      if (statusList.length > 0) {
        andConditions.push({ status: { in: statusList } });
      }
    } else {
      const normalizedScope = String(scope || 'OPEN').trim().toUpperCase();
      if (normalizedScope === 'OPEN') {
        // Open requests: everything except Closed and Cancelled
        andConditions.push({
          status: { notIn: ['CLOSED', 'CANCELLED'] },
        });
      } else if (normalizedScope === 'CLOSED') {
        // Closed history requests
        andConditions.push({
          status: { in: ['CLOSED', 'CANCELLED'] },
        });
      }
      // 'ALL' does not constrain status so full history can be pulled
    }

    if (condition && condition.trim()) {
      const conditionList = condition
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);
      if (conditionList.length > 0) {
        andConditions.push({ condition: { in: conditionList } });
      }
    }

    if (priority && priority.trim()) {
      const priorityList = priority
        .split(',')
        .map((p) => p.trim().toUpperCase())
        .filter(Boolean);
      if (priorityList.length > 0) {
        andConditions.push({ priority: { in: priorityList } });
      }
    }

    if (assetId && assetId.trim()) {
      const assetList = assetId
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);
      if (assetList.length > 0) {
        andConditions.push({ assetId: { in: assetList } });
      }
    }

    if (locationId && locationId.trim() && locationId !== 'All') {
      const locList = locationId
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean);
      if (locList.length > 0) {
        andConditions.push({ locationId: { in: locList } });
      }
    }

    if (departmentId && departmentId.trim()) {
      const deptList = departmentId
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean);
      if (deptList.length > 0) {
        andConditions.push({ departmentId: { in: deptList } });
      }
    }

    if (assigneeId && assigneeId.trim()) {
      const assigneeList = assigneeId
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);
      const orAssignee: any[] = [];

      if (assigneeList.includes('unassigned')) {
        orAssignee.push(
          { workOrderId: null },
          { workOrder: { assignedToId: null } },
        );
      }

      const realUserIds = assigneeList.filter((id) => id !== 'unassigned');
      if (realUserIds.length > 0) {
        orAssignee.push({ workOrder: { assignedToId: { in: realUserIds } } });
      }

      if (orAssignee.length > 0) {
        andConditions.push({ OR: orAssignee });
      }
    }

    const userRole = (TenancyContext.role || TenancyContext.roleName || '').toUpperCase();
    const userOrgId = TenancyContext.tryGetUserOrgId();
    const currentUserId = TenancyContext.tryGetUserId();

    if (seesOnlyOwnRequests(userRole) && userOrgId) {
      if (currentUserId && currentUserId !== userOrgId) {
        andConditions.push({
          OR: [
            { requesterId: userOrgId },
            { requesterId: currentUserId },
          ],
        });
      } else {
        andConditions.push({ requesterId: userOrgId });
      }
    } else if (requesterId && requesterId.trim()) {
      andConditions.push({ requesterId: requesterId.trim() });
    }

    if (from || to) {
      const dateFilter: any = {};
      if (from) {
        const fromDate = new Date(from);
        if (!isNaN(fromDate.getTime())) dateFilter.gte = fromDate;
      }
      if (to) {
        const toDate = new Date(to);
        if (!isNaN(toDate.getTime())) dateFilter.lte = toDate;
      }
      if (Object.keys(dateFilter).length > 0) {
        andConditions.push({ createdAt: dateFilter });
      }
    }

    const where: any = { AND: andConditions };

    let orderBy: any = { createdAt: 'desc' };

    if (sortBy) {
      switch (sortBy) {
        case RequestSortField.SERIAL:
        case RequestSortField.REQUEST_NUMBER:
          orderBy = [{ serial: sortOrder }, { requestNumber: sortOrder }];
          break;
        case RequestSortField.TITLE:
          orderBy = { title: sortOrder };
          break;
        case RequestSortField.PRIORITY:
          orderBy = { priority: sortOrder };
          break;
        case RequestSortField.CONDITION:
          orderBy = { condition: sortOrder };
          break;
        case RequestSortField.STATUS:
          orderBy = { status: sortOrder };
          break;
        case RequestSortField.CREATED_AT:
          orderBy = { createdAt: sortOrder };
          break;
        case RequestSortField.ASSET:
          orderBy = { asset: { name: sortOrder } };
          break;
        case RequestSortField.CATEGORY:
          orderBy = { asset: { categoryRef: { name: sortOrder } } };
          break;
        default:
          orderBy = { createdAt: sortOrder };
      }
    }

    try {
      const [items, total] = await Promise.all([
        this.prisma.maintenanceRequest.findMany({
          where,
          include: {
            asset: {
              select: {
                id: true,
                name: true,
                categoryRef: { select: { name: true } },
              },
            },
            department: {
              select: { id: true, name: true, code: true, isMaintenance: true },
            },
            location: { select: { id: true, name: true } },
            relatedRequest: {
              select: {
                id: true,
                requestNumber: true,
                title: true,
                status: true,
                createdAt: true,
                closedAt: true,
              },
            },
            repeatingRequests: {
              select: {
                id: true,
                requestNumber: true,
                title: true,
                status: true,
                createdAt: true,
                closedAt: true,
              },
            },
            requester: {
              select: {
                id: true,
                user: { select: { id: true, name: true, email: true } },
              },
            },
            workOrder: {
              select: {
                id: true,
                workOrderNo: true,
                status: true,
                progress: true,
                title: true,
                resolutionNotes: true,
                assignedTo: {
                  select: { user: { select: { name: true } } },
                },
                assignedTeam: { select: { name: true } },
                technicians: {
                  select: {
                    user: { select: { user: { select: { name: true } } } },
                  },
                },
                checklist: {
                  select: { items: { select: { id: true } } },
                },
              },
            },
            stageHistory: {
              select: {
                id: true,
                fromStage: true,
                toStage: true,
                changedById: true,
                changedByName: true,
                reason: true,
                changedAt: true,
              },
              orderBy: { changedAt: 'asc' },
            },
          },
          orderBy,
          take,
          skip,
        }),
        this.prisma.maintenanceRequest.count({ where }),
      ]);
      return {
        items: items.map((item: any) => ({
          ...item,
          problem: item.title,
        })),
        total,
      };
    } catch (error) {
      console.error('[RequestsService] findMany FAILED:', error);
      throw error;
    }
  }

  async findOne(id: string) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const request = await this.prisma.maintenanceRequest.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: {
        asset: { select: { id: true, name: true } },
        department: { select: { id: true, name: true, code: true, isMaintenance: true } },
        location: { select: { id: true, name: true } },
        relatedRequest: {
          select: {
            id: true,
            requestNumber: true,
            title: true,
            status: true,
            createdAt: true,
            closedAt: true,
          },
        },
        repeatingRequests: {
          select: {
            id: true,
            requestNumber: true,
            title: true,
            status: true,
            createdAt: true,
            closedAt: true,
          },
        },
        requester: {
          select: {
            id: true,
            user: { select: { id: true, name: true, email: true } },
          },
        },
        workOrder: {
          select: {
            id: true,
            title: true,
            status: true,
            progress: true,
            workOrderNo: true,
            resolutionNotes: true,
          },
        },
        stageHistory: {
          select: {
            id: true,
            fromStage: true,
            toStage: true,
            changedById: true,
            changedByName: true,
            reason: true,
            changedAt: true,
          },
          orderBy: { changedAt: 'asc' },
        },
      },
    });
    if (!request) {
      throw new NotFoundException('Request not found.');
    }

    const userRole = (TenancyContext.role || TenancyContext.roleName || '').toUpperCase();
    const userOrgId = TenancyContext.tryGetUserOrgId();
    const currentUserId = TenancyContext.tryGetUserId();

    if (seesOnlyOwnRequests(userRole) && userOrgId) {
      const isOwnerOfRequest =
        request.requesterId === userOrgId ||
        (currentUserId && request.requesterId === currentUserId);
      if (!isOwnerOfRequest) {
        throw new ForbiddenException('You do not have permission to view this request.');
      }
    }

    return {
      ...request,
      problem: request.title,
    };
  }

  async update(id: string, updateRequestDto: UpdateRequestDto) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const existing = await this.findOne(id);

    // Business Logic Integrity: Finalized requests cannot be modified
    if (
      existing.status === 'CLOSED' ||
      existing.status === 'CANCELLED'
    ) {
      throw new BadRequestException(
        `Cannot update a request with status ${existing.status}.`,
      );
    }

    // IDOR Prevention: Verify new asset ownership
    let validAssetId: string | null | undefined = undefined;
    if (updateRequestDto.assetId !== undefined) {
      if (updateRequestDto.assetId && updateRequestDto.assetId.trim() !== '') {
        const asset = await this.prisma.asset.findFirst({
          where: {
            id: updateRequestDto.assetId.trim(),
            organizationId,
            deletedAt: null,
          },
          select: { id: true, locationId: true },
        });
        if (!asset) {
          throw new BadRequestException('Invalid asset for this organization.');
        }
        validAssetId = asset.id;
      } else {
        validAssetId = null;
      }
    }

    // IDOR Prevention: Verify new location ownership
    let validLocationId: string | null | undefined = undefined;
    if (updateRequestDto.locationId !== undefined) {
      if (
        updateRequestDto.locationId &&
        updateRequestDto.locationId.trim() !== ''
      ) {
        const location = await this.prisma.location.findFirst({
          where: {
            id: updateRequestDto.locationId.trim(),
            organizationId,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!location) {
          throw new BadRequestException(
            'Invalid location for this organization.',
          );
        }
        validLocationId = location.id;
      } else {
        validLocationId = null;
      }
    }

    // Cross-Table Relational Integrity: Asset and Location compatibility
    const effectiveAssetId =
      validAssetId !== undefined ? validAssetId : existing.assetId;
    let effectiveLocationId =
      validLocationId !== undefined ? validLocationId : existing.locationId;

    // Auto-assign asset's location if none was explicitly given or matched
    if (effectiveAssetId && !effectiveLocationId) {
      const assetLoc = await this.prisma.asset.findFirst({
        where: { id: effectiveAssetId, organizationId, deletedAt: null },
        select: { locationId: true },
      });
      if (assetLoc?.locationId) {
        validLocationId = assetLoc.locationId;
        effectiveLocationId = assetLoc.locationId;
      }
    }

    if (effectiveAssetId && effectiveLocationId) {
      const asset = await this.prisma.asset.findFirst({
        where: { id: effectiveAssetId, organizationId, deletedAt: null },
        select: { locationId: true },
      });
      if (asset?.locationId && asset.locationId !== effectiveLocationId) {
        throw new BadRequestException(
          'The selected asset does not belong to the provided location.',
        );
      }
    }

    const isConditionCorrected =
      updateRequestDto.condition !== undefined &&
      this.normalizeCondition(updateRequestDto.condition) !== existing.condition;

    let relId: string | null | undefined = undefined;
    let relNumber: string | null | undefined = undefined;
    if (
      updateRequestDto.relatedRequestId !== undefined ||
      updateRequestDto.relatedRequestNumber !== undefined
    ) {
      const inputId = updateRequestDto.relatedRequestId?.trim();
      const inputNumber = updateRequestDto.relatedRequestNumber?.trim();
      if (inputId) {
        const rel = await this.prisma.maintenanceRequest.findFirst({
          where: { id: inputId, organizationId, deletedAt: null },
          select: { id: true, requestNumber: true },
        });
        relId = rel ? rel.id : null;
        relNumber = rel ? rel.requestNumber : null;
      } else if (inputNumber) {
        const rel = await this.prisma.maintenanceRequest.findFirst({
          where: {
            organizationId,
            requestNumber: { equals: inputNumber, mode: 'insensitive' },
            deletedAt: null,
          },
          select: { id: true, requestNumber: true },
        });
        relId = rel ? rel.id : null;
        relNumber = rel ? rel.requestNumber : inputNumber;
      } else {
        relId = null;
        relNumber = null;
      }
    }

    return this.prisma.maintenanceRequest.update({
      where: { id, organizationId },
      data: {
        ...((updateRequestDto.title !== undefined || (updateRequestDto as any).problem !== undefined) && {
          title: String(updateRequestDto.title !== undefined ? updateRequestDto.title : (updateRequestDto as any).problem).trim().slice(0, 255),
        }),
        ...(updateRequestDto.description !== undefined && {
          description: updateRequestDto.description
            ? String(updateRequestDto.description).slice(0, 2000)
            : null,
        }),
        ...(updateRequestDto.priority !== undefined && {
          priority: updateRequestDto.priority as any,
        }),
        ...(updateRequestDto.condition !== undefined && {
          condition: this.normalizeCondition(updateRequestDto.condition),
        }),
        ...(isConditionCorrected && {
          conditionCorrectedAt: new Date(),
        }),
        ...(updateRequestDto.conditionRemark !== undefined && {
          conditionRemark: updateRequestDto.conditionRemark
            ? String(updateRequestDto.conditionRemark).trim().slice(0, 500)
            : null,
        }),
        ...(validAssetId !== undefined && { assetId: validAssetId }),
        ...(validLocationId !== undefined && { locationId: validLocationId }),
        ...(relId !== undefined && { relatedRequestId: relId }),
        ...(relNumber !== undefined && { relatedRequestNumber: relNumber }),
        ...(updateRequestDto.imageUrl !== undefined && {
          imageUrl: updateRequestDto.imageUrl
            ? String(updateRequestDto.imageUrl).slice(0, 500)
            : null,
        }),
        ...(updateRequestDto.documentUrl !== undefined && {
          documentUrl: updateRequestDto.documentUrl
            ? String(updateRequestDto.documentUrl).slice(0, 500)
            : null,
        }),
      },
    });
  }

  /**
   * Approves a maintenance request and automatically spawns a Work Order with dispatch details.
   */
  async approve(id: string, dto?: ApproveRequestDto, callerUserOrgId?: string) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    // Mathematical & Logic Integrity: Validate estimated duration bounds
    let parsedEstimatedHours: number | null = null;
    if (
      dto?.estimatedHours !== undefined &&
      dto?.estimatedHours !== null &&
      String(dto.estimatedHours).trim() !== ''
    ) {
      const hoursNum = Number(dto.estimatedHours);
      if (isNaN(hoursNum) || !isFinite(hoursNum) || hoursNum <= 0 || hoursNum > 10000) {
        throw new BadRequestException(
          'Estimated duration must be a valid positive number between 0 and 10,000 hours.',
        );
      }
      parsedEstimatedHours = Math.round(hoursNum * 100) / 100;
    }

    // Logic Integrity: Date range boundary verification
    if (dto?.startDate && dto?.dueDate) {
      const start = new Date(dto.startDate);
      const due = new Date(dto.dueDate);
      if (isNaN(start.getTime()) || isNaN(due.getTime())) {
        throw new BadRequestException('Invalid date format provided.');
      }
      if (start > due) {
        throw new BadRequestException('Start date cannot be after due date.');
      }
    }

    // A request is allocated to a person: no technician, no allocation.
    if (!dto?.assignedToId) {
      throw new BadRequestException(
        'Choose a technician before allocating this request.',
      );
    }

    return this.prisma.$transaction(async (tx: any) => {
      const request = await tx.maintenanceRequest.findFirst({
        where: { id, organizationId, deletedAt: null },
      });

      if (!request) throw new NotFoundException('Request not found.');

      if (
        request.status !== 'TO_ACKNOWLEDGE' &&
        request.status !== 'TO_ALLOCATE'
      ) {
        throw new BadRequestException(
          `Only To Acknowledge or To Allocate requests can be allocated. Current stage: ${request.status}`,
        );
      }

      // IDOR & Active Status Validation on Assigned Technician
      if (dto?.assignedToId) {
        const tech = await tx.userOrganization.findFirst({
          where: {
            id: dto.assignedToId,
            organizationId,
            user: { isActive: true, deletedAt: null },
          },
          select: { id: true },
        });
        if (!tech) {
          throw new BadRequestException(
            'Invalid or inactive technician for this organization.',
          );
        }
      }

      // IDOR Validation on Checklist
      if (dto?.checklistId) {
        const checklist = await tx.checklist.findFirst({
          where: { id: dto.checklistId, organizationId, deletedAt: null },
          select: { id: true },
        });
        if (!checklist) {
          throw new BadRequestException(
            'Invalid checklist for this organization.',
          );
        }
      }

      // IDOR Validation on Team
      if (dto?.assignedTeamId) {
        const team = await tx.team.findFirst({
          where: { id: dto.assignedTeamId, organizationId, deletedAt: null },
          select: { id: true },
        });
        if (!team) {
          throw new BadRequestException('Invalid team for this organization.');
        }
      }

      // 1. Create the Work Order with dispatch details
      const isBreakdownOrUnsafe =
        request.condition === RequestCondition.BREAKDOWN ||
        request.condition === RequestCondition.UNSAFE;
      const confirmedPriority =
        dto?.priority ||
        (isBreakdownOrUnsafe ? 'HIGH' : request.priority || 'MEDIUM');

      let effectiveDueDate = dto?.dueDate
        ? new Date(dto.dueDate)
        : request.dueDate
          ? new Date(request.dueDate)
          : null;

      // D.4: Breakdown (from a request) - Pre-fill Due By target from Priority if not already specified
      // High = same day, Medium = 2 days, Low = 7 days.
      if (!effectiveDueDate) {
        const p = String(confirmedPriority || '').toUpperCase();
        if (p === 'HIGH' || p === 'CRITICAL') {
          // End of today on the plant's clock (the server runs on UTC).
          effectiveDueDate = endOfTodayIn(DEFAULT_PM_TIMEZONE);
        } else {
          const targetDate = new Date();
          // Low = 7 days, Medium = 2 days
          targetDate.setDate(targetDate.getDate() + (p === 'LOW' ? 7 : 2));
          effectiveDueDate = targetDate;
        }
      }

      const workOrderNo = await nextWorkOrderNo(tx, request.organizationId);
      const workOrder = await tx.workOrder.create({
        data: {
          workOrderNo,
          title: `[REQ] ${request.title}`,
          description: request.description,
          maintenanceType: 'REACTIVE',
          priority: confirmedPriority as any,
          status: 'OPEN',
          progress: 'Yet to Attend',
          assetId: request.assetId,
          locationId: request.locationId,
          assignedToId: dto?.assignedToId || null,
          assignedTeamId: dto?.assignedTeamId || null,
          checklistId: dto?.checklistId || null,
          estimatedHours: parsedEstimatedHours,
          signatureRequired: dto?.signatureRequired ?? false,
          startDate: dto?.startDate ? new Date(dto.startDate) : null,
          dueDate: effectiveDueDate,
          customFields: effectiveDueDate ? { originalDueDate: effectiveDueDate.toISOString() } : undefined,
          organizationId: request.organizationId,
        },
      });

      // 1.1 Carry over image if exists
      if (request.imageUrl) {
        const imgName = request.imageUrl.split('/').pop() || 'request-image.jpg';
        let imgSize: number | null = null;
        try {
          const stat = fs.statSync(path.join(os.tmpdir(), imgName));
          imgSize = stat.size;
        } catch { }
        await tx.workOrderFile.create({
          data: {
            workOrderId: workOrder.id,
            filename: imgName,
            url: request.imageUrl,
            mimeType: 'image/jpeg',
            size: imgSize,
            uploadedById: request.requesterId || TenancyContext.userId || 'SYSTEM',
            organizationId: request.organizationId,
          },
        });
      }

      // 1.2 Carry over document if exists
      if (request.documentUrl) {
        const docName = request.documentUrl.split('/').pop() || 'request-document';
        let docSize: number | null = null;
        let mimeType = 'application/octet-stream';
        const lowerName = docName.toLowerCase();
        if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
          mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        } else if (lowerName.endsWith('.pdf')) {
          mimeType = 'application/pdf';
        } else if (lowerName.endsWith('.docx') || lowerName.endsWith('.doc')) {
          mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        } else if (lowerName.endsWith('.csv')) {
          mimeType = 'text/csv';
        }
        try {
          const stat = fs.statSync(path.join(os.tmpdir(), docName));
          docSize = stat.size;
        } catch { }
        await tx.workOrderFile.create({
          data: {
            workOrderId: workOrder.id,
            filename: docName,
            url: request.documentUrl,
            mimeType,
            size: docSize,
            uploadedById: request.requesterId || TenancyContext.userId || 'SYSTEM',
            organizationId: request.organizationId,
          },
        });
      }

      // 2. Concurrency Control: Atomically transition stage to ALLOCATED
      const now = new Date();
      const updateResult = await tx.maintenanceRequest.updateMany({
        where: {
          id,
          organizationId,
          status: { in: ['TO_ACKNOWLEDGE', 'TO_ALLOCATE'] },
          deletedAt: null,
        },
        data: {
          status: 'ALLOCATED',
          priority: confirmedPriority as any,
          workOrderId: workOrder.id,
          allocatedAt: now,
          acknowledgedAt: request.acknowledgedAt || now,
        },
      });

      if (updateResult.count === 0) {
        throw new BadRequestException(
          'Request could not be allocated. It may have already been allocated or cancelled by another user.',
        );
      }

      await this.recordStageChangeInTx(tx, {
        organizationId,
        requestId: id,
        fromStage: request.status,
        toStage: 'ALLOCATED',
        changedById: callerUserOrgId || null,
        changedAt: now,
      });

      const updatedReq = await tx.maintenanceRequest.findUnique({
        where: { id },
        include: {
          workOrder: true,
          stageHistory: {
            select: {
              id: true,
              fromStage: true,
              toStage: true,
              changedById: true,
              changedByName: true,
              reason: true,
              changedAt: true,
            },
            orderBy: { changedAt: 'asc' },
          },
        },
      });

      // Capture audit trail of allocation
      if (TenancyContext.userId) {
        await tx.auditLog.create({
          data: {
            action: 'ALLOCATE',
            model: 'MaintenanceRequest',
            entityId: id,
            userId: TenancyContext.userId,
            organizationId,
            oldData: { status: request.status },
            newData: {
              status: 'ALLOCATED',
              workOrderId: workOrder.id,
              assignedToId: dto?.assignedToId || null,
            },
          },
        });
      }

      if (updatedReq?.requesterId) {
        this.notificationsService.notifyRequesterStatusChange(
          updatedReq.requesterId,
          organizationId,
          updatedReq.title,
          'ALLOCATED',
          undefined,
          updatedReq.id,
        );
      }

      return updatedReq;
    });
  }

  /**
   * Admin acknowledges receipt of a raised request (To Acknowledge -> To Allocate).
   */
  async acknowledge(id: string, callerUserOrgId?: string) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const request = await this.findOne(id);
    if (request.status !== 'TO_ACKNOWLEDGE') {
      throw new BadRequestException(
        `Only To Acknowledge requests can be acknowledged. Current stage: ${request.status}`,
      );
    }

    return this.prisma.$transaction(async (tx: any) => {
      const now = new Date();
      const updateResult = await tx.maintenanceRequest.updateMany({
        where: {
          id,
          organizationId,
          status: 'TO_ACKNOWLEDGE',
          deletedAt: null,
        },
        data: {
          status: 'TO_ALLOCATE',
          acknowledgedAt: now,
        },
      });

      if (updateResult.count === 0) {
        throw new BadRequestException(
          'Request could not be acknowledged. It may have already progressed.',
        );
      }

      await this.recordStageChangeInTx(tx, {
        organizationId,
        requestId: id,
        fromStage: request.status,
        toStage: 'TO_ALLOCATE',
        changedById: callerUserOrgId || null,
        changedAt: now,
      });

      const updatedReq = await tx.maintenanceRequest.findUnique({
        where: { id },
        include: {
          asset: { select: { id: true, name: true } },
          location: { select: { id: true, name: true } },
          department: { select: { id: true, name: true, code: true } },
          workOrder: { select: { id: true, status: true, progress: true } },
          relatedRequest: {
            select: {
              id: true,
              requestNumber: true,
              title: true,
              status: true,
              createdAt: true,
              closedAt: true,
            },
          },
          repeatingRequests: {
            select: {
              id: true,
              requestNumber: true,
              title: true,
              status: true,
              createdAt: true,
              closedAt: true,
            },
          },
          stageHistory: {
            select: {
              id: true,
              fromStage: true,
              toStage: true,
              changedById: true,
              changedByName: true,
              reason: true,
              changedAt: true,
            },
            orderBy: { changedAt: 'asc' },
          },
        },
      });

      if (TenancyContext.userId) {
        await tx.auditLog.create({
          data: {
            action: 'ACKNOWLEDGE',
            model: 'MaintenanceRequest',
            entityId: id,
            userId: TenancyContext.userId,
            organizationId,
            oldData: { status: request.status },
            newData: { status: 'TO_ALLOCATE' },
          },
        });
      }

      if (updatedReq?.requesterId) {
        this.notificationsService.notifyRequesterStatusChange(
          updatedReq.requesterId,
          organizationId,
          updatedReq.title,
          'TO_ALLOCATE',
          undefined,
          updatedReq.id,
        );
      }

      return updatedReq;
    });
  }

  /** True when the caller is a Dept Lead linked to the request's department. */
  private async isDepartmentAcceptor(
    role: string,
    userOrgId: string,
    organizationId: string,
    departmentId?: string | null,
  ): Promise<boolean> {
    if (!departmentId || !userOrgId || !acceptsForDepartment(role)) return false;
    const member = await this.prisma.userOrganization.findFirst({
      where: { id: userOrgId, organizationId, departmentId },
      select: { id: true },
    });
    return Boolean(member);
  }

  /**
   * Transitions a request across the operational Stage workflow with role enforcement.
   */
  async transitionStage(
    id: string,
    dto: { stage: string; reason?: string; expectedDate?: string },
    caller?: { userId?: string; userOrgId?: string; role?: string; roleName?: string },
  ) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    let targetStage = String(dto?.stage || '').trim().toUpperCase();
    if (targetStage === 'PARTLY_RESOLVED') targetStage = 'PARTIALLY_CLOSED';
    const reason = dto?.reason ? String(dto.reason).trim() : '';
    const callerRole = (
      caller?.role ||
      caller?.roleName ||
      TenancyContext.role ||
      TenancyContext.roleName ||
      ''
    ).toUpperCase();
    const callerUserOrgId = caller?.userOrgId || TenancyContext.tryGetUserOrgId() || '';

    const isAdminOrManager = [
      'OWNER',
      'ADMIN',
      'ADMINISTRATOR',
      'MANAGER',
      'MAINTENANCE MANAGER',
      'MAINTENANCE LEADS',
      'MAINTENANCE_MANAGER',
      'LIMITED ADMINISTRATOR',
    ].includes(callerRole);
    const isTechnician = [
      'TECHNICIAN',
      'LIMITED TECHNICIAN',
      'LIMITED_TECHNICIAN',
    ].includes(callerRole);
    const isRequesterRole = [
      'REQUESTER',
      'CUSTOMER DEPARTMENT MANAGER',
      'CUSTOMER_DEPARTMENT_MANAGER',
    ].includes(callerRole);

    const VALID_STAGES = [
      'TO_ACKNOWLEDGE',
      'TO_ALLOCATE',
      'ALLOCATED',
      'UNDER_OBSERVATION',
      'PARTIALLY_CLOSED',
      'PARTLY_RESOLVED',
      'RESOLVED',
      'CLOSED',
      'CANCELLED',
    ];

    if (!VALID_STAGES.includes(targetStage)) {
      throw new BadRequestException(`Unsupported stage transition: ${dto.stage}`);
    }

    const request = await this.findOne(id);
    const currentStage = String(request.status || '').toUpperCase();

    // Repeat fault after closing: A closed request is finalized and can never be reopened.
    if (currentStage === 'CLOSED') {
      throw new BadRequestException(
        'A closed request is finalized and can never be reopened. If the fault returns, please raise a new request referencing this request.',
      );
    }

    const isDepartmentAcceptor = await this.isDepartmentAcceptor(
      callerRole,
      callerUserOrgId,
      organizationId,
      request.departmentId,
    );

    // Strict Two-Step Closing: Closed belongs strictly to the Requester upon acceptance.
    // Maintenance (Admin, Owner, Maintenance Manager) marks Resolved; only the requester who raised it, their Dept Lead (or 7-day auto-close) can close it.
    if (targetStage === 'CLOSED') {
      const isCreator = Boolean(
        (callerUserOrgId && (request.requesterId === callerUserOrgId || request.requester?.id === callerUserOrgId)) ||
        (caller?.userId && request.requester?.user?.id === caller.userId) ||
        ((caller as any)?.id && request.requester?.user?.id === (caller as any)?.id),
      );
      if (!isCreator && !isDepartmentAcceptor) {
        throw new ForbiddenException(
          'Closed belongs strictly to the Requester. Maintenance marks the request as Resolved; only the requesting department (or 7-day auto-close) can close it.',
        );
      }
      if (currentStage !== 'RESOLVED') {
        throw new BadRequestException(
          'A request must be in the Resolved stage before it can be accepted and closed by the requester.',
        );
      }
    }

    if (!isAdminOrManager) {
      if (currentStage === 'CANCELLED') {
        throw new BadRequestException(
          `Request is already finalized (${currentStage}) and cannot change stage.`,
        );
      }
      if (targetStage === 'UNDER_OBSERVATION') {
        if (!isTechnician) {
          throw new ForbiddenException(
            'Only Technician or Admin can move a request to Under Observation.',
          );
        }
      } else if (targetStage === 'CANCELLED') {
        const isCreator = Boolean(
          callerUserOrgId && request.requesterId === callerUserOrgId,
        );
        if (!isRequesterRole && !isCreator) {
          throw new ForbiddenException(
            'Only the Requester or Admin can cancel a request.',
          );
        }
        if (!reason || !reason.trim()) {
          throw new BadRequestException(
            'A cancellation reason is required when cancelling a request.',
          );
        }
      } else if (currentStage === 'RESOLVED' && targetStage === 'ALLOCATED') {
        // Requester Not Satisfied -> back to Allocated (remark mandatory)
        const isCreator = Boolean(
          callerUserOrgId && request.requesterId === callerUserOrgId,
        );
        if (!isRequesterRole && !isCreator && !isDepartmentAcceptor) {
          throw new ForbiddenException(
            'Only the Requester or requesting department can mark a resolved request as Not Satisfied.',
          );
        }
        if (!reason || !reason.trim()) {
          throw new BadRequestException(
            'A remark is mandatory when marking a resolved request as Not Satisfied.',
          );
        }
      } else if (targetStage !== 'CLOSED') {
        throw new ForbiddenException('Only Admin / Maintenance Manager can change stage directly.');
      }
    }

    // Work stages need a job card: the request must be allocated first.
    if (
      ['UNDER_OBSERVATION', 'PARTIALLY_CLOSED', 'RESOLVED'].includes(targetStage) &&
      !request.workOrderId
    ) {
      throw new BadRequestException(
        'Allocate this request to a technician first (Allocate & Dispatch). It has no job card yet.',
      );
    }
    if (targetStage === 'ALLOCATED' && !request.workOrderId) {
      throw new BadRequestException(
        'Use Allocate & Dispatch and choose a technician to allocate this request.',
      );
    }

    // "Partly Resolved" means the job is waiting (spares, machine not released...):
    // the reason is needed because the job card is paused for it.
    if (targetStage === 'PARTIALLY_CLOSED' && !String(reason || '').trim()) {
      throw new BadRequestException(
        'Give the reason the job is waiting (e.g. Spares awaited, Machine not released).',
      );
    }
    if (dto.expectedDate) {
      const exp = new Date(dto.expectedDate);
      if (isNaN(exp.getTime())) {
        throw new BadRequestException('The new expected date is not valid.');
      }
      if (exp.getTime() < Date.now() - 60_000) {
        throw new BadRequestException('The new expected date cannot be in the past.');
      }
    }

    if (targetStage === 'TO_ALLOCATE' && !request.acknowledgedAt) {
      return this.acknowledge(id, callerUserOrgId || undefined);
    }

    if (targetStage === 'ALLOCATED' && !request.workOrderId && currentStage !== 'RESOLVED') {
      return this.approve(id, undefined, callerUserOrgId || undefined);
    }

    const now = new Date();
    let finalReason = reason?.trim() || (targetStage === 'CANCELLED' ? 'Cancelled by Admin' : null);
    if (currentStage === 'RESOLVED' && targetStage === 'CLOSED' && !finalReason) {
      finalReason = isDepartmentAcceptor && request.requesterId !== callerUserOrgId
        ? 'Accepted by Dept Lead (Final close)'
        : 'Accepted by Requester (Final close)';
    } else if (currentStage === 'RESOLVED' && targetStage === 'ALLOCATED') {
      finalReason = reason?.trim() ? `Not Satisfied: ${reason.trim()}` : 'Returned to Allocated by Admin';
    }

    const result = await this.prisma.$transaction(async (tx: any) => {
      await tx.maintenanceRequest.update({
        where: { id },
        data: {
          status: targetStage as any,
          ...(targetStage === 'TO_ALLOCATE' && { acknowledgedAt: request.acknowledgedAt || now }),
          ...(targetStage === 'ALLOCATED' && { allocatedAt: request.allocatedAt || now }),
          ...(targetStage === 'UNDER_OBSERVATION' && { underObservationAt: now }),
          ...(targetStage === 'PARTIALLY_CLOSED' && { partiallyClosedAt: now }),
          ...(targetStage === 'RESOLVED' && { resolvedAt: now }),
          ...(targetStage === 'CLOSED' && { closedAt: now }),
          ...(targetStage === 'CANCELLED' && {
            cancellationReason: finalReason,
            cancelledAt: now,
          }),
        },
      });

      await this.recordStageChangeInTx(tx, {
        organizationId,
        requestId: id,
        fromStage: currentStage,
        toStage: targetStage,
        changedById: callerUserOrgId || null,
        reason: finalReason,
        changedAt: now,
      });

      const updatedReq = await tx.maintenanceRequest.findUnique({
        where: { id },
        include: {
          asset: { select: { id: true, name: true } },
          location: { select: { id: true, name: true } },
          department: { select: { id: true, name: true, code: true } },
          workOrder: { select: { id: true, status: true, progress: true } },
          relatedRequest: {
            select: {
              id: true,
              requestNumber: true,
              title: true,
              status: true,
              createdAt: true,
              closedAt: true,
            },
          },
          repeatingRequests: {
            select: {
              id: true,
              requestNumber: true,
              title: true,
              status: true,
              createdAt: true,
              closedAt: true,
            },
          },
          stageHistory: {
            select: {
              id: true,
              fromStage: true,
              toStage: true,
              changedById: true,
              changedByName: true,
              reason: true,
              changedAt: true,
            },
            orderBy: { changedAt: 'asc' },
          },
        },
      });

      if (TenancyContext.userId) {
        await tx.auditLog.create({
          data: {
            action: targetStage === 'CANCELLED' ? 'CANCEL' : 'STAGE_CHANGE',
            model: 'MaintenanceRequest',
            entityId: id,
            userId: TenancyContext.userId,
            organizationId,
            oldData: { status: currentStage },
            newData: {
              status: targetStage,
              ...(reason ? { reason } : {}),
            },
          },
        });
      }

      if (updatedReq?.requesterId) {
        this.notificationsService.notifyRequesterStatusChange(
          updatedReq.requesterId,
          organizationId,
          updatedReq.title,
          targetStage,
          reason || undefined,
          updatedReq.id,
        );
      }

      return updatedReq;
    });

    // Keep the job card in step (pause while waiting, resume when work restarts).
    if (this.eventEmitter && request.workOrderId) {
      try {
        await this.eventEmitter.emitAsync(AppEvents.REQUEST_STAGE_CHANGED, {
          organizationId,
          requestId: id,
          workOrderId: request.workOrderId,
          fromStage: currentStage,
          toStage: targetStage,
          reason: finalReason,
          expectedDate: dto.expectedDate || null,
          userOrgId: callerUserOrgId || null,
        });
      } catch (e: any) {
        this.logger.error(`Job card sync failed for request ${id}: ${e.message}`);
      }
    }
    return result;
  }

  async remove(id: string) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }
    await this.findOne(id);
    await this.prisma.maintenanceRequest.updateMany({
      where: { id, organizationId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return { message: 'Maintenance Request deleted successfully' };
  }

  async bulkRemove(ids: string[]) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      throw new BadRequestException('No request IDs provided.');
    }

    const result = await this.prisma.maintenanceRequest.updateMany({
      where: {
        id: { in: ids },
        organizationId,
        deletedAt: null,
      },
      data: {
        deletedAt: new Date(),
      },
    });

    return {
      message: `${result.count} Maintenance Request(s) deleted successfully`,
      count: result.count,
    };
  }

  async reject(id: string, reason?: string) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const request = await this.findOne(id);

    if (request.status === 'CLOSED' || request.status === 'CANCELLED') {
      throw new BadRequestException(
        `Finalized requests cannot be cancelled. Current stage: ${request.status}`,
      );
    }

    const effectiveReason = reason?.trim() || 'Declined by Maintenance';
    const now = new Date();

    return this.prisma.$transaction(async (tx: any) => {
      const updatedReq = await tx.maintenanceRequest.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          cancellationReason: effectiveReason,
          cancelledAt: now,
        },
      });

      await this.recordStageChangeInTx(tx, {
        organizationId,
        requestId: id,
        fromStage: request.status,
        toStage: 'CANCELLED',
        reason: effectiveReason,
        changedAt: now,
      });

      if (TenancyContext.userId) {
        await tx.auditLog.create({
          data: {
            action: 'CANCEL',
            model: 'MaintenanceRequest',
            entityId: id,
            userId: TenancyContext.userId,
            organizationId,
            oldData: { status: request.status },
            newData: { status: 'CANCELLED', reason: effectiveReason },
          },
        });
      }

      if (updatedReq?.requesterId) {
        this.notificationsService.notifyRequesterStatusChange(
          updatedReq.requesterId,
          organizationId,
          updatedReq.title,
          'CANCELLED',
          effectiveReason,
          updatedReq.id,
        );
      }

      return updatedReq;
    });
  }

  async getSettings() {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const settings = await this.prisma.setting.findMany({
      where: {
        organizationId,
        key: {
          in: [
            'request_form_fields',
            'request_form_tasks',
            'request_portals',
            'request_progress_options',
            'request_table_columns',
            'request_table_freeze_count',
            'request_auto_close_days',
          ],
        },
      },
    });

    const fieldSettingsVal = settings.find(
      (s) => s.key === 'request_form_fields',
    )?.value;
    const formTasksVal = settings.find(
      (s) => s.key === 'request_form_tasks',
    )?.value;
    const requestPortalsVal = settings.find(
      (s) => s.key === 'request_portals',
    )?.value;
    const progressOptionsVal = settings.find(
      (s) => s.key === 'request_progress_options',
    )?.value;

    let fieldSettings: any = null;
    let formTasks = [];
    let requestPortals = [];
    let progressOptions: RequestProgressOption[] = [
      ...DEFAULT_REQUEST_PROGRESS_OPTIONS,
    ];

    if (fieldSettingsVal) {
      try {
        fieldSettings = JSON.parse(fieldSettingsVal);
      } catch (e) {
        console.error(
          '[RequestsService] Failed to parse request_form_fields setting:',
          e,
        );
      }
    }

    if (fieldSettings && typeof fieldSettings === 'object') {
      fieldSettings = {
        ...fieldSettings,
        asset: {
          ...(fieldSettings.asset || {}),
          create: 'Required',
          approve: fieldSettings.asset?.approve || 'Optional',
        },
        condition: {
          ...(fieldSettings.condition || {}),
          create: 'Required',
          approve: fieldSettings.condition?.approve || 'Optional',
        },
      };
    }

    if (formTasksVal) {
      try {
        formTasks = JSON.parse(formTasksVal);
      } catch (e) {
        console.error(
          '[RequestsService] Failed to parse request_form_tasks setting:',
          e,
        );
      }
    }

    if (requestPortalsVal) {
      try {
        requestPortals = JSON.parse(requestPortalsVal);
      } catch (e) {
        console.error(
          '[RequestsService] Failed to parse request_portals setting:',
          e,
        );
      }
    }

    if (progressOptionsVal) {
      try {
        const parsed = JSON.parse(progressOptionsVal);
        if (Array.isArray(parsed) && parsed.length > 0) {
          progressOptions = parsed;
        }
      } catch (e) {
        console.error(
          '[RequestsService] Failed to parse request_progress_options setting:',
          e,
        );
      }
    }

    const tableColumnsVal = settings.find(
      (s) => s.key === 'request_table_columns',
    )?.value;
    let tableColumns: any[] = [];
    if (tableColumnsVal) {
      try {
        const parsed = JSON.parse(tableColumnsVal);
        if (Array.isArray(parsed)) {
          tableColumns = parsed;
        }
      } catch (e) {
        console.error(
          '[RequestsService] Failed to parse request_table_columns setting:',
          e,
        );
      }
    }

    const tableFreezeCountVal = settings.find(
      (s) => s.key === 'request_table_freeze_count',
    )?.value;
    let tableFreezeCount: number = 3;
    if (tableFreezeCountVal !== undefined && tableFreezeCountVal !== null) {
      try {
        const parsed = parseInt(JSON.parse(tableFreezeCountVal), 10);
        if (!isNaN(parsed) && parsed >= 0) {
          tableFreezeCount = Math.max(0, Math.min(20, parsed));
        }
      } catch (e) {
        const directParsed = parseInt(tableFreezeCountVal, 10);
        if (!isNaN(directParsed) && directParsed >= 0) {
          tableFreezeCount = Math.max(0, Math.min(20, directParsed));
        }
      }
    }

    const autoCloseDaysVal = settings.find(
      (s) => s.key === 'request_auto_close_days',
    )?.value;
    let autoCloseDays: number = 7;
    if (autoCloseDaysVal !== undefined && autoCloseDaysVal !== null) {
      try {
        const parsed = parseInt(JSON.parse(autoCloseDaysVal), 10);
        if (!isNaN(parsed) && parsed >= 1) {
          autoCloseDays = Math.max(1, Math.min(365, parsed));
        }
      } catch (e) {
        const directParsed = parseInt(autoCloseDaysVal, 10);
        if (!isNaN(directParsed) && directParsed >= 1) {
          autoCloseDays = Math.max(1, Math.min(365, directParsed));
        }
      }
    }

    return {
      fieldSettings,
      formTasks,
      requestPortals,
      progressOptions,
      tableColumns,
      tableFreezeCount,
      autoCloseDays,
    };
  }

  async getProgressOptions(): Promise<RequestProgressOption[]> {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }
    const setting = await this.prisma.setting.findUnique({
      where: {
        key_organizationId: {
          key: 'request_progress_options',
          organizationId,
        },
      },
    });
    if (setting?.value) {
      try {
        const parsed = JSON.parse(setting.value);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      } catch (e) {
        console.error(
          '[RequestsService] Failed to parse request_progress_options:',
          e,
        );
      }
    }
    return [...DEFAULT_REQUEST_PROGRESS_OPTIONS];
  }

  async updateSettings(dto: {
    fieldSettings?: any;
    formTasks?: any;
    requestPortals?: any;
    progressOptions?: any;
    tableColumns?: any;
    tableFreezeCount?: number;
    autoCloseDays?: number;
  }) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context is missing.');
    }

    const userRole = (TenancyContext.role || TenancyContext.roleName || '').toUpperCase();
    if (
      seesOnlyOwnRequests(userRole) ||
      ['LIMITED TECHNICIAN', 'MAINTENANCE LEADS'].includes(userRole)
    ) {
      throw new ForbiddenException('You do not have permission to modify request settings.');
    }

    if (JSON.stringify(dto).length > 50000) {
      throw new BadRequestException(
        'Settings payload too large. Maximum 50KB allowed.',
      );
    }

    const updates: Promise<any>[] = [];
    if (dto.fieldSettings) {
      const normalizedFieldSettings = {
        ...dto.fieldSettings,
        asset: {
          ...(dto.fieldSettings.asset || {}),
          create: 'Required',
          approve: dto.fieldSettings.asset?.approve || 'Optional',
        },
        condition: {
          ...(dto.fieldSettings.condition || {}),
          create: 'Required',
          approve: dto.fieldSettings.condition?.approve || 'Optional',
        },
      };
      updates.push(
        this.prisma.setting.upsert({
          where: {
            key_organizationId: { key: 'request_form_fields', organizationId },
          },
          create: {
            key: 'request_form_fields',
            value: JSON.stringify(normalizedFieldSettings),
            organizationId,
          },
          update: { value: JSON.stringify(normalizedFieldSettings) },
        }),
      );
    }
    if (dto.formTasks) {
      updates.push(
        this.prisma.setting.upsert({
          where: {
            key_organizationId: { key: 'request_form_tasks', organizationId },
          },
          create: {
            key: 'request_form_tasks',
            value: JSON.stringify(dto.formTasks),
            organizationId,
          },
          update: { value: JSON.stringify(dto.formTasks) },
        }),
      );
    }
    if (dto.requestPortals) {
      updates.push(
        this.prisma.setting.upsert({
          where: {
            key_organizationId: { key: 'request_portals', organizationId },
          },
          create: {
            key: 'request_portals',
            value: JSON.stringify(dto.requestPortals),
            organizationId,
          },
          update: { value: JSON.stringify(dto.requestPortals) },
        }),
      );
    }
    if (Array.isArray(dto.progressOptions)) {
      const cleaned: RequestProgressOption[] = [];
      const seenLabels = new Set<string>();
      for (const item of dto.progressOptions) {
        const label = String(item?.label || '').trim();
        if (!label) continue;
        const lower = label.toLowerCase();
        if (seenLabels.has(lower)) continue;
        seenLabels.add(lower);
        cleaned.push({
          id:
            String(item?.id || '').trim() ||
            lower.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') ||
            `prog-${cleaned.length + 1}`,
          label,
          description: String(item?.description || '').trim(),
          isActive: item?.isActive !== false,
        });
      }
      if (cleaned.length === 0) {
        throw new BadRequestException(
          'At least one Progress option with a non-empty label is required.',
        );
      }
      updates.push(
        this.prisma.setting.upsert({
          where: {
            key_organizationId: {
              key: 'request_progress_options',
              organizationId,
            },
          },
          create: {
            key: 'request_progress_options',
            value: JSON.stringify(cleaned),
            organizationId,
          },
          update: { value: JSON.stringify(cleaned) },
        }),
      );
    }

    if (Array.isArray(dto.tableColumns)) {
      updates.push(
        this.prisma.setting.upsert({
          where: {
            key_organizationId: {
              key: 'request_table_columns',
              organizationId,
            },
          },
          create: {
            key: 'request_table_columns',
            value: JSON.stringify(dto.tableColumns),
            organizationId,
          },
          update: { value: JSON.stringify(dto.tableColumns) },
        }),
      );
    }

    if (typeof dto.tableFreezeCount === 'number') {
      const safeCount = Math.max(0, Math.min(20, Math.floor(dto.tableFreezeCount)));
      updates.push(
        this.prisma.setting.upsert({
          where: {
            key_organizationId: {
              key: 'request_table_freeze_count',
              organizationId,
            },
          },
          create: {
            key: 'request_table_freeze_count',
            value: JSON.stringify(safeCount),
            organizationId,
          },
          update: { value: JSON.stringify(safeCount) },
        }),
      );
    }

    if (dto.autoCloseDays !== undefined) {
      const parsedDays = Math.max(1, Math.min(365, parseInt(String(dto.autoCloseDays), 10) || 7));
      updates.push(
        this.prisma.setting.upsert({
          where: {
            key_organizationId: {
              key: 'request_auto_close_days',
              organizationId,
            },
          },
          create: {
            key: 'request_auto_close_days',
            value: JSON.stringify(parsedDays),
            organizationId,
          },
          update: { value: JSON.stringify(parsedDays) },
        }),
      );
    }

    await Promise.all(updates);
    return { success: true };
  }

  async getPortalConfig(customUrl: string) {
    const sanitizedUrl = String(customUrl || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!sanitizedUrl) {
      throw new NotFoundException('Portal not found.');
    }

    // Denial of Service Bounding: take limit on portal settings
    const settings = await this.prisma.setting.findMany({
      where: {
        key: 'request_portals',
        value: { contains: `"customUrl":"${sanitizedUrl}"` },
      },
      take: 10,
    });

    for (const setting of settings) {
      try {
        const portals = JSON.parse(setting.value);
        if (Array.isArray(portals)) {
          const match = portals.find((p) => p.customUrl === sanitizedUrl);
          if (match) {
            const { organizationId: _omitted, ...safeMatch } = match;

            // Retrieve custom questions (formTasks) configured for this organization
            const tasksSetting = await this.prisma.setting.findFirst({
              where: {
                organizationId: setting.organizationId,
                key: 'request_form_tasks',
              },
            });
            let formTasks = [];
            if (tasksSetting?.value) {
              try {
                formTasks = JSON.parse(tasksSetting.value);
              } catch (e) { }
            }

            return {
              ...safeMatch,
              organizationId: setting.organizationId,
              formTasks,
            };
          }
        }
      } catch (e) {
        // ignore malformed settings JSON
      }
    }
    throw new NotFoundException('Portal not found.');
  }
}

