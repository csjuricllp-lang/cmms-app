import { nextWorkOrderNo as nextWorkOrderNoFor } from './work-order-number';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWorkOrderDto, UpdateWorkOrderDto } from './dto/work-order.dto';
import { AddWorkOrderCommentDto } from './dto/add-comment.dto';
import { AddWorkOrderPartDto } from './dto/add-part.dto';
import { AddTimeLogDto } from './dto/add-time-log.dto';
import { AddExpenseDto } from './dto/add-expense.dto';
import { AddWorkOrderPartsDto } from './dto/add-parts.dto';
import { AddChecklistResponseDto } from './dto/add-checklist-response.dto';
import { AddLOTODto } from './dto/add-loto.dto';
import { AddLinkDto } from './dto/add-link.dto';
import { SmartScheduleDto } from './dto/smart-schedule.dto';
import { DeferWorkOrderDto } from './dto/defer-work-order.dto';
import { TenancyContext } from '../common/tenancy.context';
import {
  AppEvents,
  WorkOrderCreatedPayload,
  WorkOrderStatusUpdatedPayload,
  WorkOrderCompletedPayload,
} from '../events/app-events';
import { PreventiveMaintenanceService } from '../preventive-maintenance/preventive-maintenance.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { MailService } from '../mail/mail.service';
import { Permissions } from '../auth/permissions/permissions.constants';
import twilio = require('twilio');

import { EventEmitter2 } from '@nestjs/event-emitter';
import { SLAService } from '../sla/sla.service';
import { InventoryService } from '../inventory/inventory.service';
import { ChecklistsService } from '../checklists/checklists.service';
import { WorkOrderQueryDto } from './dto/work-order-query.dto';
import { WorkOrderLifecycleService } from './work-order-lifecycle.service';
import { WorkOrderFinanceService } from './work-order-finance.service';
import { WorkOrderCollaborationService } from './work-order-collaboration.service';
import { WorkOrderSchedulerService } from './work-order-scheduler.service';
import { SettingsService } from '../settings/settings.service';

import { Prisma, WorkOrder, ChecklistItemType } from '@prisma/client';

const WO_INCLUDES = {
  asset: { select: { id: true, name: true, status: true, criticality: true, requiresLOTO: true, lockoutProcedure: true, specifications: true } },
  location: { select: { id: true, name: true, type: true, parentId: true } },
  assignedTo: {
    include: {
      user: { select: { id: true, name: true, email: true } },
      shift: true,
    },
  },
  assignedTeam: { select: { id: true, name: true } },
  checklist: { select: { id: true, title: true } },
  vendor: { select: { id: true, name: true } },
  parentWorkOrder: { select: { id: true, title: true } },
  request: {
    include: {
      requester: {
        include: { user: { select: { name: true } } },
      },
    },
  },
  files: true,
  plannedParts: {
    include: { part: true },
  },
  lotoAudit: {
    select: {
      id: true,
      lockVerified: true,
      tagVerified: true,
      energyVerified: true,
      lockedAt: true,
      lockedBy: {
        select: {
          user: {
            select: { name: true },
          },
        },
      },
      createdAt: true,
    },
  },
  technicians: {
    include: {
      user: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  },
  customStatus: {
    select: { id: true, label: true, color: true, systemStatus: true },
  },
  approvals: {
    include: {
      user: {
        include: {
          user: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  },
  linkedWorkOrders: {
    include: {
      targetWorkOrder: {
        select: { id: true, title: true, workOrderNo: true, status: true },
      },
    },
  },
  linkedFromOrders: {
    include: {
      sourceWorkOrder: {
        select: { id: true, title: true, workOrderNo: true, status: true },
      },
    },
  },
} as const;

export type WorkOrderWithRelations = Prisma.WorkOrderGetPayload<{
  include: typeof WO_INCLUDES;
}>;

const WO_LIST_INCLUDES = {
  asset: { select: { id: true, name: true, status: true, criticality: true, requiresLOTO: true, lockoutProcedure: true, specifications: true } },
  location: { select: { id: true, name: true, type: true, parentId: true } },
  assignedTo: {
    include: {
      user: { select: { id: true, name: true, email: true } },
      shift: true,
    },
  },
  assignedTeam: { select: { id: true, name: true } },
  checklist: { select: { id: true, title: true } },
  request: {
    include: {
      requester: {
        include: { user: { select: { name: true } } },
      },
    },
  },
  technicians: {
    include: {
      user: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  },
  customStatus: {
    select: { id: true, label: true, color: true, systemStatus: true },
  },
} as const;

const WO_DETAILED_INCLUDES = {
  ...WO_INCLUDES,
  checklist: {
    include: {
      items: {
        orderBy: { order: 'asc' },
      },
    },
  },
  comments: {
    include: {
      user: { include: { user: { select: { id: true, name: true } } } },
    },
    orderBy: { createdAt: 'desc' },
  },
  timeLogs: {
    include: {
      user: { include: { user: { select: { id: true, name: true } } } },
    },
    orderBy: { createdAt: 'desc' },
  },
  files: { orderBy: { createdAt: 'desc' } },
  partsUsed: {
    include: {
      part: {
        select: {
          id: true,
          name: true,
          partNumber: true,
          status: true,
          minQuantity: true,
          quantity: true,
          cost: true,
          location: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  },
  plannedParts: {
    include: {
      part: {
        select: {
          id: true,
          name: true,
          partNumber: true,
          status: true,
          minQuantity: true,
          quantity: true,
          cost: true,
          location: { select: { id: true, name: true } },
        },
      },
    },
  },
  checklistResponses: true,
} as const;

export type WorkOrderDetailed = Prisma.WorkOrderGetPayload<{
  include: typeof WO_DETAILED_INCLUDES;
}>;

@Injectable()
export class WorkOrdersService {
  constructor(
    private prisma: PrismaService,
    private gateway: NotificationsGateway,
    private notificationsService: NotificationsService,
    private eventEmitter: EventEmitter2,
    private slaService: SLAService,
    private inventoryService: InventoryService,
    private checklistsService: ChecklistsService,
    private lifecycleService: WorkOrderLifecycleService,
    private financeService: WorkOrderFinanceService,
    private collaborationService: WorkOrderCollaborationService,
    private schedulerService: WorkOrderSchedulerService,
    private settingsService: SettingsService,
    private mailService: MailService,
  ) {}

  private readonly logger = new Logger(WorkOrdersService.name);

  async create(
    createWorkOrderDto: CreateWorkOrderDto,
  ): Promise<WorkOrderWithRelations> {
    const {
      technicianIds,
      customStatusId,
      approvalChainId,
      tasks,
      parts,
      assetId,
      locationId,
      idempotencyKey,
      ...rest
    } = createWorkOrderDto;

    const organizationId = TenancyContext.organizationId || '';
    const userId = TenancyContext.userId;
    const priority = createWorkOrderDto.priority || 'MEDIUM';

    // Vulnerability Fix: Unbounded Payload Length Limit (DoS Prevention)
    if (tasks && tasks.length > 50)
      throw new BadRequestException(
        'Cannot add more than 50 tasks to a single work order.',
      );
    if (parts && parts.length > 50)
      throw new BadRequestException(
        'Cannot add more than 50 planned parts to a single work order.',
      );
    if (technicianIds && technicianIds.length > 20)
      throw new BadRequestException(
        'Cannot assign more than 20 technicians to a single work order.',
      );

    // --- Origin Traceability Policy: Block direct ad-hoc creation if disabled for the organization ---
    const isDirectCreation =
      !createWorkOrderDto.requestId &&
      !createWorkOrderDto.pmScheduleId &&
      (createWorkOrderDto as any).maintenanceType !== 'PREVENTIVE';

    if (isDirectCreation && organizationId) {
      const org = await this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { modules: true },
      });

      const moduleRestricted =
        Array.isArray(org?.modules) &&
        org!.modules.length > 0 &&
        !org!.modules.includes('direct_job_cards');

      const settingRestricted =
        (await this.settingsService.getString('wo.disableDirectJobCardCreation', 'false')) === 'true';

      if (moduleRestricted || settingRestricted) {
        const role = (TenancyContext.roleName || TenancyContext.role || '').toUpperCase();
        const isSuperAdmin = role === 'SUPER_ADMIN' || role === 'SUPERADMIN';
        if (!isSuperAdmin) {
          throw new BadRequestException(
            'Direct Job Card creation is disabled for this organization. All Job Cards must originate from an allocated Maintenance Request or a scheduled PM Plan.',
          );
        }
      }
    }

    // --- Enterprise: Idempotency Guard ---
    if (idempotencyKey) {
      const existing = await this.prisma.workOrder.findUnique({
        where: { idempotencyKey },
        include: WO_INCLUDES,
      });
      if (existing) {
        this.logger.log(
          `Idempotency guard triggered: returning existing Work Order for key ${idempotencyKey}`,
        );
        return existing;
      }
    }

    // Validate asset and location existence if provided
    if (assetId) {
      const asset = await this.prisma.asset.findUnique({
        where: { id: assetId, organizationId },
        select: { id: true, locationId: true },
      });
      if (!asset) {
        throw new NotFoundException(
          `Asset with id ${assetId} not found or does not belong to your organization`,
        );
      }

      // Dependency Validation
      if (locationId && asset.locationId && asset.locationId !== locationId) {
        throw new BadRequestException(
          `The specified Asset does not belong to the specified Location`,
        );
      }
    }

    if (locationId) {
      const location = await this.prisma.location.findUnique({
        where: { id: locationId, organizationId },
        select: { id: true },
      });
      if (!location) {
        throw new NotFoundException(
          `Location with id ${locationId} not found or does not belong to your organization`,
        );
      }
    }

    // --- SLA: Fetch Vendor & Calculate Targets ---
    let vendorData: any = undefined;
    if (createWorkOrderDto.vendorId) {
      vendorData =
        (await this.prisma.vendor.findUnique({
          where: { id: createWorkOrderDto.vendorId, organizationId }, // Vulnerability Fix: Added organizationId for Tenant Isolation (IDOR)
          select: { slaResponseHours: true, slaResolutionHours: true },
        })) || undefined;
    }
    const slaTargets = await this.slaService.calculateTargets(
      priority as any,
      vendorData,
    );

    // --- High-Reliability: Inherit Safety Protocols from Asset ---
    let inheritedSafety = {};
    if (createWorkOrderDto.assetId) {
      const asset = await this.prisma.asset.findUnique({
        where: { id: createWorkOrderDto.assetId },
      });
      if (
        (asset as any)?.requiresLOTO ||
        (Array.isArray((asset as any)?.specifications?.lotoChecklist) &&
          (asset as any).specifications.lotoChecklist.length > 0)
      ) {
        inheritedSafety = {
          requiresLOTO: true,
          description:
            `${createWorkOrderDto.description || ''}\n\n[SAFETY NOTICE]\nLOTO Procedure: ${(asset as any).lockoutProcedure || 'Verify energy isolation.'}`.trim(),
        };
      }
    }

    let initialStatus = rest.status || 'OPEN';
    let initialStep = 0;

    // --- Accurate Estimating: Use specific technician rates instead of global flat rate ---
    const globalLaborRate = await this.settingsService.getNumber(
      'labor_rate',
      50,
    );
    const approvalThreshold = await this.settingsService.getNumber(
      'approval_threshold',
      500,
    );

    let effectiveLaborRate = globalLaborRate;

    // Try to get the rate of the primary assignee or the first technician
    const targetTechId =
      rest.assignedToId || (technicianIds && technicianIds[0]);
    if (targetTechId) {
      const tech = await this.prisma.userOrganization.findUnique({
        where: { id: targetTechId, organizationId }, // Vulnerability Fix: Added organizationId for Tenant Isolation (IDOR)
        select: { hourlyRate: true },
      });
      if (tech?.hourlyRate) {
        effectiveLaborRate = Number(tech.hourlyRate);
      }
    }

    const estimatedHours = (rest as any).estimatedHours || 0;
    const estimatedCost = new Prisma.Decimal(estimatedHours).mul(
      effectiveLaborRate,
    );

    if (approvalChainId || estimatedCost.gt(approvalThreshold)) {
      const chain = await this.prisma.approvalChain.findFirst({
        where: {
          organizationId,
          isActive: true,
          OR: [{ id: approvalChainId }, { minCost: { lte: estimatedCost } }],
        },
        include: { steps: true },
      });
      if (chain && chain.steps.length > 0) {
        initialStatus = 'PENDING_APPROVAL';
        initialStep = 1; // 1-indexed for first role
      }
    }

    if (TenancyContext.userOrgId) {
      const creatorOrg = await this.prisma.userOrganization.findUnique({
        where: { id: TenancyContext.userOrgId },
        include: { role: true },
      });
      const restrictedRoles = [
        'LIMITED_TECHNICIAN',
        'LIMITED TECHNICIAN',
        'REQUESTER',
      ];
      if (
        creatorOrg?.role &&
        restrictedRoles.includes(creatorOrg.role.name.toUpperCase())
      ) {
        initialStatus = 'PENDING_APPROVAL';
      }
    }

    // --- Dynamic Workflow: Custom Status Override ---
    if (customStatusId) {
      const custom = await this.prisma.customStatus.findFirst({
        where: { id: customStatusId, organizationId }, // Vulnerability Fix: Added organizationId for Tenant Isolation (IDOR)
      });
      if (custom) initialStatus = custom.systemStatus;
    }

    // --- Task Handling: Create or Merge Checklist on the fly ---
    let finalChecklistId = rest.checklistId;

    const mapChecklistItem = (t: any, idx: number, baseOrder = 0) => {
      const rawType = typeof t === 'object' && t.type ? String(t.type).trim().toUpperCase() : 'STATUS';
      let dataType: ChecklistItemType = ChecklistItemType.STATUS;
      if (rawType === 'STATUS') dataType = ChecklistItemType.STATUS;
      else if (rawType === 'TEXT' || rawType === 'TEXT_INPUT') dataType = ChecklistItemType.TEXT;
      else if (rawType === 'NUMBER') dataType = ChecklistItemType.NUMBER;
      else if (rawType === 'METER' || rawType === 'METER_READING') dataType = ChecklistItemType.METER;
      else if (rawType === 'INSPECTION' || rawType === 'PASS_FAIL') dataType = ChecklistItemType.INSPECTION;
      else if (rawType === 'MULTIPLE CHOICE' || rawType === 'MULTIPLE_CHOICE' || rawType === 'SELECT') dataType = ChecklistItemType.MULTIPLE_CHOICE;
      else if (rawType === 'SIGNATURE') dataType = ChecklistItemType.SIGNATURE;
      else if (rawType === 'CHECKBOX') dataType = ChecklistItemType.CHECKBOX;
      else if (rawType === 'WARNING') dataType = ChecklistItemType.WARNING;
      else if (rawType === 'MULTISELECT') dataType = ChecklistItemType.MULTISELECT;

      return {
        task: typeof t === 'string' ? t : (t.text || 'New Task'),
        isRequired: typeof t === 'object' && t.isRequired !== undefined ? !!t.isRequired : false,
        dataType,
        order: baseOrder + idx,
        organizationId,
        assetId: typeof t === 'object' && t.assetId ? String(t.assetId) : null,
        assignedToId: typeof t === 'object' && t.assignedToId ? String(t.assignedToId) : null,
        instruction: typeof t === 'object' && t.instruction ? String(t.instruction) : null,
        instructionPhotos: typeof t === 'object' && Array.isArray(t.instructionPhotos) ? t.instructionPhotos : [],
        instructionUrlTitle: typeof t === 'object' && t.instructionUrlTitle ? String(t.instructionUrlTitle) : null,
        instructionUrl: typeof t === 'object' && t.instructionUrl ? String(t.instructionUrl) : null,
        requireNotes: typeof t === 'object' ? !!(t.requirements?.notes ?? t.requireNotes) : false,
        requirePhoto: typeof t === 'object' ? !!(t.requirements?.photo ?? t.requirePhoto) : false,
        requireUrl: typeof t === 'object' ? !!(t.requirements?.url ?? t.requireUrl) : false,
      };
    };

    if (rest.checklistId) {
      const templateChecklist = await this.prisma.checklist.findFirst({
        where: {
          id: rest.checklistId,
          OR: [{ organizationId }, { isSystem: true }],
          deletedAt: null,
        },
        include: { items: { orderBy: { order: 'asc' } } },
      });

      if (templateChecklist) {
        const clonedTemplateItems = templateChecklist.items.map((item, idx) => ({
          task: item.task,
          isRequired: item.isRequired,
          dataType: item.dataType,
          options: item.options || [],
          failTriggerWO: item.failTriggerWO,
          order: idx,
          organizationId,
          assetId: item.assetId,
          assignedToId: item.assignedToId,
          instruction: item.instruction,
          instructionPhotos: item.instructionPhotos || [],
          instructionUrlTitle: item.instructionUrlTitle,
          instructionUrl: item.instructionUrl,
          requireNotes: item.requireNotes,
          requirePhoto: item.requirePhoto,
          requireUrl: item.requireUrl,
        }));

        const newInlineItems = (tasks && Array.isArray(tasks) && tasks.length > 0)
          ? tasks.map((t, idx) => mapChecklistItem(t, idx, clonedTemplateItems.length))
          : [];

        const workOrderChecklist = await (this.prisma.checklist.create as any)({
          data: {
            title: (tasks && Array.isArray(tasks) && tasks.length > 0)
              ? `${templateChecklist.title} (${rest.title || 'Work Order'})`
              : `${templateChecklist.title}`,
            description: templateChecklist.description,
            organizationId,
            items: {
              create: [...clonedTemplateItems, ...newInlineItems],
            },
          },
        });
        finalChecklistId = workOrderChecklist.id;
      }
    } else if (tasks && Array.isArray(tasks) && tasks.length > 0) {
      const checklist = await (this.prisma.checklist.create as any)({
        data: {
          title: `Checklist for ${rest.title}`,
          organizationId,
          items: {
            create: tasks.map((t, idx) => mapChecklistItem(t, idx, 0)),
          },
        },
      });
      finalChecklistId = checklist.id;
    }

    const nextWorkOrderNo = await nextWorkOrderNoFor(this.prisma, organizationId);

    const workOrder = await this.prisma.workOrder.create({
      data: {
        ...rest,
        customFields: {
          ...((rest.customFields as any) || {}),
          originalDueDate:
            (rest.customFields as any)?.originalDueDate ||
            (rest.dueDate ? new Date(rest.dueDate).toISOString() : null),
        },
        assetId,
        locationId,
        workOrderNo: nextWorkOrderNo,
        organizationId,
        idempotencyKey,
        status: initialStatus as any,
        ...slaTargets,
        ...inheritedSafety,
        customStatusId,
        checklistId: finalChecklistId,
        currentApprovalStep: initialStep,
        technicians: technicianIds
          ? {
              create: technicianIds.map((id) => ({ userId: id })),
            }
          : undefined,
        plannedParts: parts
          ? {
              create: parts.map((p) => ({
                quantity: p.quantity,
                status: 'PLANNED',
                organizationId,
                part: { connect: { id: p.id } },
              })),
            }
          : undefined,
      },
      include: WO_INCLUDES,
    });

    // --- Event-Driven: Emit Creation Event ---
    const createdPayload: WorkOrderCreatedPayload = {
      id: workOrder.id,
      userId,
      organizationId,
      title: workOrder.title,
      workOrderNo: workOrder.workOrderNo,
      assignedToId: workOrder.assignedToId,
    };
    this.eventEmitter.emit(AppEvents.WORKORDER_CREATED, createdPayload);

    // --- Enterprise: Initial Audit Log ---
    await this.prisma.workOrderStatusHistory
      .create({
        data: {
          organizationId: TenancyContext.organizationId || '',
          workOrderId: workOrder.id,
          fromStatus: 'CREATED',
          toStatus: workOrder.status,
          changedById: userId || 'SYSTEM',
          reason: 'Work Order Initial Creation',
        } as any,
      })
      .catch((err) =>
        this.logger.error('Failed to create initial status history', err),
      );

    // --- EMERGENCY LOGIC: Paging, Halt Production, and LOTO ---
    if (
      workOrder.maintenanceType === 'EMERGENCY' ||
      createWorkOrderDto.haltProduction
    ) {
      // 1. Halt Production (Recursively set asset and parents to EMERGENCY_STOP)
      if (workOrder.assetId) {
        let currentAssetId: string | null = workOrder.assetId;
        const assetIdsToStop: string[] = [];
        const visited = new Set<string>();

        while (currentAssetId) {
          if (visited.has(currentAssetId)) break;
          visited.add(currentAssetId);
          assetIdsToStop.push(currentAssetId);

          const asset = await this.prisma.asset.findUnique({
            where: { id: currentAssetId },
            select: { parentAssetId: true, parentId: true } as any,
          });
          currentAssetId = asset?.parentAssetId || asset?.parentId || null;
        }

        if (assetIdsToStop.length > 0) {
          await this.prisma.asset.updateMany({
            where: { id: { in: assetIdsToStop } },
            data: { status: 'EMERGENCY_STOP', downtimeStartedAt: new Date() },
          });

          // Create status history for each
          for (const aId of assetIdsToStop) {
            await this.prisma.assetStatusHistory.create({
              data: {
                organizationId: TenancyContext.organizationId || '',
                assetId: aId,
                toStatus: 'EMERGENCY_STOP',
                changedById: userId || 'SYSTEM',
                reason: `Emergency Halt Production triggered by Work Order #${workOrder.workOrderNo}`,
              },
            });
          }
        }

        // 2. Safety Tag-Out / LOTO
        await this.prisma.workOrderLOTO
          .create({
            data: {
              workOrderId: workOrder.id,
              organizationId,
              lockedVerified: false,
              tagVerified: false,
              energyVerified: false,
            } as any,
          })
          .catch(() => {}); // ignore if it already exists or schema mismatch
      }

      // 3. Paging (SMS & In-App Notification)
      const techIds = technicianIds ? [...technicianIds] : [];
      if (workOrder.assignedToId && !techIds.includes(workOrder.assignedToId)) {
        techIds.push(workOrder.assignedToId);
      }

      if (techIds.length > 0) {
        // A. In-App Notifications
        for (const tId of techIds) {
          await this.notificationsService
            .create({
              type: 'EMERGENCY_ALERT' as any,
              title: `🚨 EMERGENCY: ${workOrder.title}`,
              content: `Emergency Work Order #${workOrder.workOrderNo} has been assigned. Immediate action required.`,
              userId: tId,
              organizationId,
              metaData: {
                workOrderId: workOrder.id,
                actionUrl: `/work-orders?id=${workOrder.id}`,
              },
            })
            .catch((err) =>
              this.logger.error(
                `Failed to create in-app emergency notification for ${tId}`,
                err,
              ),
            );
        }

        // B. Twilio SMS
        if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
          try {
            const client = twilio(
              process.env.TWILIO_ACCOUNT_SID,
              process.env.TWILIO_AUTH_TOKEN,
            );

            const techs = await this.prisma.userOrganization.findMany({
              where: { id: { in: techIds }, organizationId }, // Vulnerability Fix: Added organizationId for Tenant Isolation (IDOR prevention)
              include: { user: { select: { phone: true, name: true } } },
            });

            const fromPhone = process.env.TWILIO_PHONE_NUMBER || '+1234567890';
            const messageBody = `[URGENT CMMS ALERT]\nEmergency Work Order #${workOrder.workOrderNo}: ${workOrder.title}.\nPlease respond immediately!`;

            for (const tech of techs) {
              if (tech.user?.phone) {
                await client.messages
                  .create({
                    body: messageBody,
                    from: fromPhone,
                    to: tech.user.phone,
                  })
                  .then((msg) =>
                    this.logger.log(
                      `SMS Sent to ${tech.user.name}: ${msg.sid}`,
                    ),
                  )
                  .catch((err) =>
                    this.logger.error(
                      `Failed to send SMS to ${tech.user.name}:`,
                      err,
                    ),
                  );
              }
            }
          } catch (error) {
            this.logger.error(
              'Failed to initialize Twilio client or send SMS',
              error,
            );
          }
        } else {
          this.logger.warn(
            'Emergency Work Order created, but Twilio credentials are missing in .env. SMS Paging skipped.',
          );
        }
      }
    } else if (
      workOrder.assetId &&
      (createWorkOrderDto.isDowntimeEvent ||
        ['CORRECTIVE', 'REACTIVE'].includes(workOrder.maintenanceType))
    ) {
      // 1b. Corrective / Downtime Event (Set machine to DOWN if not already stopped)
      const targetAsset = await this.prisma.asset.findUnique({
        where: { id: workOrder.assetId },
        select: { id: true, status: true, downtimeStartedAt: true, organizationId: true },
      });
      if (
        targetAsset &&
        targetAsset.status !== 'DOWN' &&
        targetAsset.status !== 'EMERGENCY_STOP'
      ) {
        await this.prisma.asset.update({
          where: { id: workOrder.assetId },
          data: {
            status: 'DOWN',
            downtimeStartedAt: targetAsset.downtimeStartedAt || new Date(),
          },
        });
        await this.prisma.assetStatusHistory.create({
          data: {
            organizationId:
              targetAsset.organizationId ||
              organizationId ||
              TenancyContext.organizationId ||
              '',
            assetId: workOrder.assetId,
            fromStatus: targetAsset.status,
            toStatus: 'DOWN',
            changedById: userId || 'SYSTEM',
            reason: `Breakdown Work Order #${workOrder.workOrderNo} created (${workOrder.maintenanceType})`,
          },
        });
      }
    }

    if (workOrder.assignedToId) {
      this.notificationsService.notifyAssignment(workOrder);
    }

    // --- Multi-Level Approval: Notify Managers ---
    if (initialStatus === 'PENDING_APPROVAL') {
      const managers = await this.prisma.userOrganization.findMany({
        where: {
          organizationId,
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
                        'UPDATE_WORK_ORDER',
                        'DELETE_WORK_ORDER',
                        'WORK_ORDER_ADMIN',
                      ],
                    },
                  },
                },
              },
            },
            {
              customPermissions: {
                some: {
                  name: {
                    in: [
                      'UPDATE_WORK_ORDER',
                      'DELETE_WORK_ORDER',
                      'WORK_ORDER_ADMIN',
                    ],
                  },
                },
              },
            },
          ],
        },
        include: { user: { select: { email: true } } },
      });

      for (const mgr of managers) {
        await this.notificationsService.create({
          type: 'APPROVAL_REQUEST',
          title: `APPROVAL REQUIRED: ${workOrder.title}`,
          content: `A new work order #${workOrder.workOrderNo} requires manager review before execution.`,
          userId: mgr.id,
          organizationId,
          metaData: {
            workOrderId: workOrder.id,
            actionUrl: `/work-orders?id=${workOrder.id}`,
          },
        });

        if ((mgr as any).user?.email) {
          await this.mailService
            .sendWorkOrderNotification(
              (mgr as any).user.email,
              'Approval Required',
              `Work order #${workOrder.workOrderNo} is waiting for your review.`,
              `/work-orders/${workOrder.id}`,
            )
            .catch(() => {});
        }
      }
    }

    return workOrder as any;
  }

  async addLink(sourceId: string, dto: AddLinkDto) {
    const organizationId = TenancyContext.organizationId || '';

    // --- Enterprise: Verify both ends belong to the same organization & user has access ---
    await this.findOne(sourceId);
    await this.findOne(dto.targetId);

    return this.prisma.workOrderLink.create({
      data: {
        sourceId,
        targetId: dto.targetId,
        linkType: dto.type || 'RELATED',
        organizationId,
      },
      include: {
        targetWorkOrder: {
          select: { id: true, title: true, workOrderNo: true, status: true },
        },
      },
    });
  }

  async removeLink(linkId: string) {
    const organizationId = TenancyContext.organizationId || '';
    return this.prisma.workOrderLink.deleteMany({
      where: { id: linkId, organizationId },
    });
  }

  private async enrichWorkOrdersWithLocationHierarchy(
    orders: any[],
    organizationId: string,
  ): Promise<any[]> {
    if (!orders || orders.length === 0 || !organizationId) return orders;

    const locIds = orders
      .map((o) => o.locationId || o.location?.id)
      .filter((id): id is string => Boolean(id));

    if (locIds.length === 0) return orders;

    const allOrgLocations = await this.prisma.location.findMany({
      where: { organizationId, deletedAt: null },
      select: { id: true, name: true, type: true, parentId: true },
    });

    const nodeMap = new Map<
      string,
      { id: string; name: string; type: string; parentId: string | null }
    >();
    for (const loc of allOrgLocations) {
      nodeMap.set(loc.id, loc);
    }

    const getAncestors = (id: string) => {
      const ancestors: { id: string; name: string; type: string }[] = [];
      let cur = nodeMap.get(id);
      const visited = new Set<string>();
      while (
        cur &&
        cur.parentId &&
        nodeMap.has(cur.parentId) &&
        !visited.has(cur.parentId) &&
        visited.size < 25
      ) {
        visited.add(cur.parentId);
        const p = nodeMap.get(cur.parentId)!;
        ancestors.unshift({ id: p.id, name: p.name, type: p.type });
        cur = p;
      }
      return ancestors;
    };

    return orders.map((order) => {
      const locId = order.locationId || order.location?.id;
      if (!locId || !nodeMap.has(locId)) {
        return order;
      }
      const currentLoc = nodeMap.get(locId)!;
      const ancestors = getAncestors(locId);
      const hierarchyPath = [...ancestors.map((a) => a.name), currentLoc.name].join(' > ');
      const site = ancestors.find((a) => a.type === 'SITE') || (ancestors.length > 0 ? ancestors[0] : null);

      return {
        ...order,
        location: {
          ...(order.location || {}),
          id: currentLoc.id,
          name: currentLoc.name,
          type: currentLoc.type,
          hierarchyPath,
          ancestors,
          siteName: site ? site.name : (ancestors.length === 0 ? currentLoc.name : undefined),
          siteId: site ? site.id : undefined,
        },
      };
    });
  }

  async findAll(query?: WorkOrderQueryDto) {
    const organizationId = TenancyContext.organizationId || '';
    const userOrgId = TenancyContext.userOrgId;

    // --- High-Performance Server-Side Filtering & Pagination ---
    const {
      page,
      limit,
      search,
      status,
      priority,
      maintenanceType,
      assetId,
      locationId,
      assignedToId,
      assignedTeamId,
      isShared,
      isBookmarked,
      isRepeating,
      pmScheduleId,
      sortBy,
      sortOrder,
      dueDateStart,
      dueDateEnd,
      isScheduled,
      startDateStart,
      startDateEnd,
      category,
      createdAtStart,
      createdAtEnd,
      updatedAtStart,
      updatedAtEnd,
      completedAtStart,
      completedAtEnd,
      createdById,
      closedById,
      requestedById,
      hasParts,
      hasFiles,
      jobType,
      progress,
    } = query || {};

    this.logger.debug(
      `[DEBUG] findAll query parameters: ${JSON.stringify(query)}`,
    );

    const where: Prisma.WorkOrderWhereInput = {
      organizationId, // Vulnerability Fix: Strict Tenant Isolation on root query (IDOR prevention)
      ...(query?.archived === 'only'
        ? { deletedAt: { not: null } }
        : query?.archived === 'show' || query?.archived === 'true'
        ? {}
        : { deletedAt: null }),
    };

    // --- PERMISSION-BASED DATA ISOLATION (RLS) ---
    // If the user lacks 'READ_ALL' permission, strictly limit them to their own assignments.
    // This allows for granular security without hard-coded role names (ADMIN/TECHNICIAN).
    const hasReadAll = TenancyContext.hasPermission(
      Permissions.WORK_ORDERS.READ_ALL,
    );

    if (!hasReadAll) {
      const isolation = {
        OR: [
          { assignedToId: userOrgId },
          { technicians: { some: { userId: userOrgId } } },
          // Also allow them to see work orders assigned to their teams
          { assignedTeam: { users: { some: { userOrgId } } } },
          ...this.verifiableWorkOrders(),
        ],
      };

      if (!where.AND) where.AND = [];
      (where.AND as any[]).push(isolation);

      this.logger.debug(`Applying data isolation for user: ${userOrgId}`);
    }

    if (status) {
      where.status = (
        status.includes(',') ? { in: status.split(',') } : status
      ) as any;
    }
    if (priority) {
      where.priority = (
        priority.includes(',') ? { in: priority.split(',') } : priority
      ) as any;
    }
    if (maintenanceType) where.maintenanceType = maintenanceType as any;
    if (assetId) {
      where.assetId = assetId.includes(',')
        ? { in: assetId.split(',') }
        : assetId;
    }
    if (locationId) {
      where.locationId = locationId.includes(',')
        ? { in: locationId.split(',') }
        : locationId;
    }
    if (assignedToId) {
      const ids = assignedToId.split(',');
      const hasUnassigned = ids.includes('unassigned');
      const realIds = ids.filter((id) => id !== 'unassigned');

      const filterOR: any[] = [];

      if (realIds.length > 0) {
        filterOR.push({ assignedToId: { in: realIds } });
        filterOR.push({ technicians: { some: { userId: { in: realIds } } } });
      }

      if (hasUnassigned) {
        filterOR.push({ assignedToId: null });
      }

      if (filterOR.length > 0) {
        if (!where.AND) where.AND = [];
        (where.AND as any[]).push({ OR: filterOR });
      }
    }
    if (assignedTeamId) {
      where.assignedTeamId = assignedTeamId.includes(',')
        ? { in: assignedTeamId.split(',') }
        : assignedTeamId;
    }

    // PM job cards (from a PM schedule, preventive or repeating) vs breakdown jobs
    const PM_JOB: Prisma.WorkOrderWhereInput = {
      OR: [
        { pmScheduleId: { not: null } },
        { maintenanceType: 'PREVENTIVE' },
        { isRepeating: true },
      ],
    };
    if (jobType === 'PM' || jobType === 'BREAKDOWN') {
      if (!where.AND) where.AND = [];
      (where.AND as any[]).push(jobType === 'PM' ? PM_JOB : { NOT: PM_JOB });
    }

    if (progress) {
      const values = progress.split(',').map((v) => v.trim()).filter(Boolean);
      // Jobs with no progress yet count as "Yet to Attend".
      if (!where.AND) where.AND = [];
      (where.AND as any[]).push({
        OR: [
          { progress: { in: values } },
          ...(values.includes('Yet to Attend') ? [{ progress: null }] : []),
        ],
      });
    }
    if (isShared !== undefined) where.isShared = isShared === 'true';
    if (isBookmarked !== undefined)
      where.isBookmarked = isBookmarked === 'true';
    if (isRepeating !== undefined) where.isRepeating = isRepeating === 'true';
    if (pmScheduleId) where.pmScheduleId = pmScheduleId;

    if (dueDateStart || dueDateEnd) {
      const condition: Prisma.DateTimeNullableFilter = {};
      if (dueDateStart) condition.gte = new Date(dueDateStart);
      if (dueDateEnd) condition.lte = new Date(dueDateEnd);
      where.dueDate = condition;
    }

    // --- Scheduler: Scheduled vs Unscheduled split ---
    if (isScheduled === 'true') {
      // WOs that are fully scheduled: have a startDate AND an assigned user
      if (!where.AND) where.AND = [];
      (where.AND as any[]).push({ startDate: { not: null } });
      (where.AND as any[]).push({ assignedToId: { not: null } });
    } else if (isScheduled === 'false') {
      // WOs that are unscheduled: missing startDate OR missing assignee
      if (!where.AND) where.AND = [];
      (where.AND as any[]).push({
        OR: [{ startDate: null }, { assignedToId: null }],
      });
    }

    // --- Scheduler Timeline: filter by startDate range ---
    if (startDateStart || startDateEnd) {
      const condition: Prisma.DateTimeNullableFilter = {};
      if (startDateStart) condition.gte = new Date(startDateStart);
      if (startDateEnd) condition.lte = new Date(startDateEnd);
      if (!where.AND) where.AND = [];
      (where.AND as any[]).push({ startDate: condition });
    }

    // --- New Advanced Filters ---
    if (createdAtStart || createdAtEnd) {
      const condition: Prisma.DateTimeFilter = {};
      if (createdAtStart) condition.gte = new Date(createdAtStart);
      if (createdAtEnd) condition.lte = new Date(createdAtEnd);
      where.createdAt = condition;
    }

    if (updatedAtStart || updatedAtEnd) {
      const condition: Prisma.DateTimeFilter = {};
      if (updatedAtStart) condition.gte = new Date(updatedAtStart);
      if (updatedAtEnd) condition.lte = new Date(updatedAtEnd);
      where.updatedAt = condition;
    }

    if (completedAtStart || completedAtEnd) {
      const condition: Prisma.DateTimeNullableFilter = {};
      if (completedAtStart) condition.gte = new Date(completedAtStart);
      if (completedAtEnd) condition.lte = new Date(completedAtEnd);
      if (!where.AND) where.AND = [];
      (where.AND as any[]).push({ completedAt: condition });
    }

    // createdById is not in schema

    if (closedById) {
      where.closedById = closedById.includes(',')
        ? { in: closedById.split(',') }
        : closedById;
    }

    if (requestedById) {
      if (!where.AND) where.AND = [];
      (where.AND as any[]).push({
        request: {
          requesterId: requestedById.includes(',')
            ? { in: requestedById.split(',') }
            : requestedById,
        },
      });
    }

    if (hasParts === 'true') {
      if (!where.AND) where.AND = [];
      (where.AND as any[]).push({ partsUsed: { some: {} } });
    } else if (hasParts === 'false') {
      if (!where.AND) where.AND = [];
      (where.AND as any[]).push({ partsUsed: { none: {} } });
    }

    if (hasFiles === 'true') {
      if (!where.AND) where.AND = [];
      (where.AND as any[]).push({ files: { some: {} } });
    } else if (hasFiles === 'false') {
      if (!where.AND) where.AND = [];
      (where.AND as any[]).push({ files: { none: {} } });
    }

    // --- Category filter ---
    if (category) {
      where.category = category.includes(',')
        ? { in: category.split(',') }
        : ({ contains: category, mode: 'insensitive' } as any);
    }

    // --- CreatedAt offline sync limit ---
    if (createdAtStart) {
      if (!where.createdAt) where.createdAt = {};
      (where.createdAt as any).gte = new Date(createdAtStart);
    }

    if (search) {
      const cleanSearch = search.trim();
      // A job number as shown in the app: 68, #68, WO-68, JOB/0068, PM/0068, PROD/PM/0068
      const jobNoMatch = cleanSearch.match(/^(?:[A-Za-z]+\s*[\/\-]\s*)*#?\s*0*(\d{1,9})$/);
      const matchNumber = jobNoMatch ? jobNoMatch[1] : '';

      const searchOrConditions: any[] = [
        // 1. Core Text Fields
        { title: { contains: cleanSearch, mode: 'insensitive' } },
        { description: { contains: cleanSearch, mode: 'insensitive' } },
        { category: { contains: cleanSearch, mode: 'insensitive' } },
        { progress: { contains: cleanSearch, mode: 'insensitive' } },
        { resolutionNotes: { contains: cleanSearch, mode: 'insensitive' } },
        { closeoutNotes: { contains: cleanSearch, mode: 'insensitive' } },
        { problemCode: { contains: cleanSearch, mode: 'insensitive' } },
        { rootCause: { contains: cleanSearch, mode: 'insensitive' } },
        { invoiceNumber: { contains: cleanSearch, mode: 'insensitive' } },

        // 2. Asset Details (Name, Model, Serial, Barcode, QR Code, Brand)
        {
          asset: {
            OR: [
              { name: { contains: cleanSearch, mode: 'insensitive' } },
              { model: { contains: cleanSearch, mode: 'insensitive' } },
              { serialNumber: { contains: cleanSearch, mode: 'insensitive' } },
              { barCode: { contains: cleanSearch, mode: 'insensitive' } },
              { qrCode: { contains: cleanSearch, mode: 'insensitive' } },
              { brand: { contains: cleanSearch, mode: 'insensitive' } },
            ],
          },
        },

        // 3. Location Details (Name, Address)
        {
          location: {
            OR: [
              { name: { contains: cleanSearch, mode: 'insensitive' } },
              { address: { contains: cleanSearch, mode: 'insensitive' } },
            ],
          },
        },

        // 4. Assigned Personnel, Team & Additional Technicians
        {
          assignedTo: {
            user: {
              OR: [
                { name: { contains: cleanSearch, mode: 'insensitive' } },
                { email: { contains: cleanSearch, mode: 'insensitive' } },
              ],
            },
          },
        },
        {
          assignedTeam: {
            name: { contains: cleanSearch, mode: 'insensitive' },
          },
        },
        {
          technicians: {
            some: {
              user: {
                user: {
                  name: { contains: cleanSearch, mode: 'insensitive' },
                },
              },
            },
          },
        },

        // 5. Category (Relation)
        {
          categoryRef: {
            name: { contains: cleanSearch, mode: 'insensitive' },
          },
        },

        // 6. Custom Status & Status
        {
          customStatus: {
            label: { contains: cleanSearch, mode: 'insensitive' },
          },
        },

        // 7. Vendor
        {
          vendor: {
            OR: [
              { name: { contains: cleanSearch, mode: 'insensitive' } },
              { contactName: { contains: cleanSearch, mode: 'insensitive' } },
              { email: { contains: cleanSearch, mode: 'insensitive' } },
            ],
          },
        },

        // 8. Originating Maintenance Request
        {
          request: {
            OR: [
              { requestNumber: { contains: cleanSearch, mode: 'insensitive' } },
              { title: { contains: cleanSearch, mode: 'insensitive' } },
            ],
          },
        },

        // 9. Failure Code
        {
          failureCode: {
            OR: [
              { code: { contains: cleanSearch, mode: 'insensitive' } },
              { name: { contains: cleanSearch, mode: 'insensitive' } },
            ],
          },
        },

        // 10. Checklist
        {
          checklist: {
            title: { contains: cleanSearch, mode: 'insensitive' },
          },
        },

        // 11. Parts & Spares Used
        {
          partsUsed: {
            some: {
              part: {
                OR: [
                  { name: { contains: cleanSearch, mode: 'insensitive' } },
                  { partNumber: { contains: cleanSearch, mode: 'insensitive' } },
                  { barcode: { contains: cleanSearch, mode: 'insensitive' } },
                ],
              },
            },
          },
        },
      ];

      // Numeric Job Number Match (e.g. 101, #101, WO-101, JC-101)
      if (matchNumber && !isNaN(Number(matchNumber))) {
        searchOrConditions.push({ workOrderNo: Number(matchNumber) });
      }

      // Priority Enum Match (e.g. "CRITICAL", "HIGH", "MEDIUM", "LOW")
      const cleanUpper = cleanSearch.toUpperCase();
      if (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'NONE'].includes(cleanUpper)) {
        searchOrConditions.push({ priority: cleanUpper as any });
      }

      // Status Enum Match (e.g. "OPEN", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CLOSED")
      const statusCandidate = cleanUpper.replace(/\s+/g, '_');
      if (['OPEN', 'IN_PROGRESS', 'ON_HOLD', 'COMPLETED', 'CLOSED', 'CANCELLED', 'PENDING_APPROVAL'].includes(statusCandidate)) {
        searchOrConditions.push({ status: statusCandidate as any });
      }

      if (!where.AND) where.AND = [];
      (where.AND as any[]).push({ OR: searchOrConditions });
    }

    // --- Dynamic Sorting ---
    // Only real columns can be sorted on; an unknown field used to crash the list.
    const direction: 'asc' | 'desc' = sortOrder === 'asc' ? 'asc' : 'desc';
    const SORT_ALIASES: Record<string, string> = {
      woNumber: 'workOrderNo',
      jobNumber: 'workOrderNo',
    };
    const SORTABLE = new Set([
      'workOrderNo', 'title', 'description', 'status', 'priority', 'progress',
      'category', 'dueDate', 'startDate', 'createdAt', 'updatedAt', 'completedAt',
    ]);
    const sortField = sortBy ? SORT_ALIASES[sortBy] || sortBy : 'createdAt';
    let orderBy: any;
    if (sortField === 'assetId' || sortField === 'asset') {
      orderBy = [{ asset: { name: direction } }, { createdAt: 'desc' }];
    } else if (SORTABLE.has(sortField)) {
      // Nulls (e.g. no due date) last, then newest first so pages are stable.
      orderBy = [
        ['dueDate', 'startDate', 'completedAt', 'progress', 'category', 'description'].includes(sortField)
          ? { [sortField]: { sort: direction, nulls: 'last' } }
          : { [sortField]: direction },
        { workOrderNo: 'desc' },
      ];
    } else {
      orderBy = [{ createdAt: 'desc' }];
    }

    // --- Backward Compatibility Guard ---
    // If neither page nor limit nor any major filter is provided, return plain array for offline sync hydration.
    if (
      !page &&
      !limit &&
      !search &&
      !status &&
      !priority &&
      !assetId &&
      !locationId &&
      !assignedToId &&
      !isShared &&
      !isBookmarked &&
      !isRepeating &&
      !isScheduled &&
      !startDateStart &&
      !startDateEnd &&
      !category &&
      !createdAtStart
    ) {
      const unpaginatedItems = await this.prisma.workOrder.findMany({
        where,
        include: WO_LIST_INCLUDES,
        orderBy,
        take: 1000, // Vulnerability Fix: Limit unpaginated dumps to prevent DoS via memory exhaustion
      });
      return this.enrichWorkOrdersWithLocationHierarchy(unpaginatedItems, organizationId);
    }

    const currentPage = Number(page) || 1;
    let currentLimit = Number(limit) || 20;
    if (currentLimit > 1000) currentLimit = 1000; // Vulnerability Fix: Cap maximum page size to prevent memory exhaustion DoS
    const skip = (currentPage - 1) * currentLimit;

    const countWhere = { ...where };
    delete countWhere.status;

    const [items, total, statusCountsRaw] = await Promise.all([
      this.prisma.workOrder.findMany({
        where,
        include: WO_LIST_INCLUDES,
        orderBy,
        skip,
        take: currentLimit,
      }),
      this.prisma.workOrder.count({ where }),
      this.prisma.workOrder.groupBy({
        where: countWhere,
        by: ['status'],
        _count: true,
      }),
    ]);

    const statusCounts = statusCountsRaw.reduce(
      (acc, curr) => {
        acc[curr.status] = curr._count;
        return acc;
      },
      {} as Record<string, number>,
    );

    const enrichedItems = await this.enrichWorkOrdersWithLocationHierarchy(
      items,
      organizationId,
    );

    return {
      items: enrichedItems,
      meta: {
        total,
        page: currentPage,
        limit: currentLimit,
        totalPages: Math.ceil(total / currentLimit),
        statusCounts,
      },
    };
  }

  async findOne(id: string): Promise<WorkOrderDetailed> {
    const organizationId = TenancyContext.organizationId || '';
    const userOrgId = TenancyContext.userOrgId;

    // organizationId is the primary tenant boundary — always enforced
    const where: Prisma.WorkOrderWhereInput = { id, organizationId };

    // Secondary RBAC: further restrict to work orders the user is involved in
    const hasReadAll = TenancyContext.hasPermission(
      Permissions.WORK_ORDERS.READ_ALL,
    );

    if (!hasReadAll) {
      where.OR = [
        { assignedToId: userOrgId },
        { technicians: { some: { userId: userOrgId } } },
        { assignedTeam: { users: { some: { userOrgId } } } },
        ...this.verifiableWorkOrders(),
      ];
    }

    const workOrder = await this.prisma.workOrder.findFirst({
      where,
      include: WO_DETAILED_INCLUDES,
    });
    if (!workOrder) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    // Load status history and enrich with user info and legacy aliases (oldStatus, newStatus)
    const rawHistory = await (
      this.prisma as any
    ).workOrderStatusHistory.findMany({
      where: { workOrderId: id },
      orderBy: { createdAt: 'desc' },
    });

    const changedByIds = Array.from(
      new Set(rawHistory.map((h: any) => h.changedById).filter(Boolean)),
    ) as string[];

    const userOrgs = changedByIds.length > 0
      ? await this.prisma.userOrganization.findMany({
          where: { id: { in: changedByIds } },
          include: { user: true },
        })
      : [];
    const userOrgMap = new Map(userOrgs.map((uo: any) => [uo.id, uo.user]));

    const remainingIds = changedByIds.filter((id) => !userOrgMap.has(id));
    const directUsers = remainingIds.length > 0
      ? await this.prisma.user.findMany({
          where: { id: { in: remainingIds } },
          select: { id: true, name: true, firstName: true, lastName: true, email: true },
        })
      : [];
    const directUserMap = new Map(directUsers.map((u: any) => [u.id, u]));

    (workOrder as any).statusHistory = rawHistory.map((h: any) => {
      const u = userOrgMap.get(h.changedById) || directUserMap.get(h.changedById);
      const fullName = u?.name || (u?.firstName ? `${u.firstName} ${u.lastName || ''}`.trim() : null);
      return {
        ...h,
        oldStatus: h.fromStatus,
        newStatus: h.toStatus,
        user: u ? { id: u.id, name: fullName || u.email, email: u.email } : null,
      };
    });

    (workOrder as any).tasks =
      (workOrder as any).checklist?.items?.map((item: any) => ({
        id: item.id,
        text: item.task,
        type: item.dataType,
        status: 'Todo',
        isRequired: item.isRequired,
        assetId: item.assetId,
        assignedToId: item.assignedToId,
        instruction: item.instruction,
        instructionPhotos: item.instructionPhotos || [],
        instructionUrlTitle: item.instructionUrlTitle,
        instructionUrl: item.instructionUrl,
        requirements: {
          notes: item.requireNotes,
          photo: item.requirePhoto,
          url: item.requireUrl,
        },
      })) || [];

    const [enrichedOrder] = await this.enrichWorkOrdersWithLocationHierarchy(
      [workOrder],
      organizationId,
    );
    return enrichedOrder || workOrder;
  }

  /** Completed orders on the asset classes this technician is authorised to verify. */
  private verifiableWorkOrders(): Prisma.WorkOrderWhereInput[] {
    const classes = TenancyContext.verifierClasses;
    return classes.length > 0
      ? [
          {
            status: 'COMPLETED',
            asset: { criticality: { in: classes as any } },
          },
        ]
      : [];
  }

  /** A verifier may review an authorised asset class, but never their own work. */
  private async canVerify(id: string, userOrgId: string): Promise<boolean> {
    const verifiable = this.verifiableWorkOrders();
    if (verifiable.length === 0) return false;
    const match = await this.prisma.workOrder.findFirst({
      where: {
        id,
        organizationId: TenancyContext.organizationId,
        AND: verifiable,
        NOT: [
          { assignedToId: userOrgId },
          { technicians: { some: { userId: userOrgId } } },
        ],
      },
      select: { id: true },
    });
    return Boolean(match);
  }

  async reviewWorkOrder(
    id: string,
    status: 'CLOSED' | 'IN_PROGRESS',
    notes: string,
  ) {
    const userOrgId = TenancyContext.userOrgId;
    if (!userOrgId) throw new ForbiddenException('No user context');
    const organizationId = TenancyContext.organizationId;

    const userOrg = await this.prisma.userOrganization.findUnique({
      where: { id: userOrgId },
      include: { role: true },
    });
    const validRoles = [
      'ADMINISTRATOR',
      'OWNER',
      'MANAGER',
      'ADMIN',
      'LIMITED ADMINISTRATOR',
      'MAINTENANCE MANAGER',
      'MAINTENANCE LEADS',
    ];
    const isReviewer = Boolean(
      userOrg?.role && validRoles.includes(userOrg.role.name.toUpperCase()),
    );
    if (!isReviewer && !(await this.canVerify(id, userOrgId))) {
      throw new ForbiddenException(
        'Only managers, maintenance leads and authorised verifiers can review completed work orders. Verifiers cannot review their own work.',
      );
    }

    const existing = await this.findOne(id);
    if (existing.status !== 'COMPLETED') {
      throw new BadRequestException(
        'Only completed work orders can be reviewed.',
      );
    }

    if (status === 'CLOSED') {
      const updated = await this.prisma.workOrder.update({
        where: { id },
        data: {
          status: 'CLOSED',
          closedById: userOrgId,
          closedAt: new Date(),
          closeoutNotes: notes || null,
        },
      });

      await this.prisma.workOrderStatusHistory.create({
        data: {
          organizationId: TenancyContext.organizationId || '',
          workOrderId: id,
          fromStatus: 'COMPLETED',
          toStatus: 'CLOSED',
          changedById: userOrgId,
          reason: 'Manager Review Approved',
        },
      });

      const statusPayload: WorkOrderStatusUpdatedPayload = {
        id,
        fromStatus: 'COMPLETED',
        toStatus: 'CLOSED',
        userId: userOrgId,
        organizationId: organizationId || '',
      };
      this.eventEmitter.emit(AppEvents.WORKORDER_STATUS_UPDATED, statusPayload);
      this.notificationsService
        .notifyWorkOrderReviewed(updated, 'CLOSED')
        .catch((err) =>
          this.logger.error(
            `Failed to notify technician on WO approval: ${err?.message}`,
          ),
        );

      return updated;
    } else if (status === 'IN_PROGRESS') {
      const updated = await this.prisma.workOrder.update({
        where: { id },
        data: {
          status: 'IN_PROGRESS',
        },
      });

      if (notes) {
        await this.prisma.workOrderComment.create({
          data: {
            organizationId: TenancyContext.organizationId || '',
            workOrderId: id,
            text: `**[Manager Review Rejection]**\n${notes}`,
            userId: userOrgId,
          },
        });
      }

      await this.prisma.workOrderStatusHistory.create({
        data: {
          organizationId: TenancyContext.organizationId || '',
          workOrderId: id,
          fromStatus: 'COMPLETED',
          toStatus: 'IN_PROGRESS',
          changedById: userOrgId,
          reason: 'Manager Review Rejected',
        },
      });

      const statusPayload: WorkOrderStatusUpdatedPayload = {
        id,
        fromStatus: 'COMPLETED',
        toStatus: 'IN_PROGRESS',
        userId: userOrgId,
        organizationId: organizationId || '',
      };
      this.eventEmitter.emit(AppEvents.WORKORDER_STATUS_UPDATED, statusPayload);
      this.notificationsService
        .notifyWorkOrderReviewed(updated, 'IN_PROGRESS')
        .catch((err) =>
          this.logger.error(
            `Failed to notify technician on WO rejection: ${err?.message}`,
          ),
        );

      if (existing.assignedToId) {
        this.gateway.notifyWorkOrderAssignment(existing.assignedToId, {
          id,
          status: 'IN_PROGRESS',
          title: `[REJECTED] ${existing.title}`,
        });
      }

      return updated;
    } else {
      throw new BadRequestException('Invalid review status');
    }
  }

  async update(
    id: string,
    updateWorkOrderDto: UpdateWorkOrderDto,
  ): Promise<WorkOrder> {
    const existing = await this.findOne(id);
    const userOrgId = TenancyContext.userOrgId;

    // --- Regulatory Compliance: Signature Locking (FDA 21 CFR Part 11) ---
    const isSigned = !!existing.signatureUrl || !!existing.signedById;
    const from = existing.status;
    let to = (updateWorkOrderDto as any).status || from;

    if (isSigned) {
      // Check if we are doing a formal reopening/unlocking
      const isReopening =
        (from === 'COMPLETED' || from === 'CLOSED') &&
        (to === 'OPEN' || to === 'IN_PROGRESS') &&
        !!updateWorkOrderDto.reopenReason;

      // If not reopening, block all edits
      if (!isReopening) {
        throw new BadRequestException(
          'FDA 21 CFR Part 11 Compliance: This work order is digitally signed and locked. You must formally reopen or unlock it with an audit reason to make edits.',
        );
      }
    }

    // Check if user has permission to manage financial data
    const canManageCosts = TenancyContext.hasPermission(
      Permissions.WORK_ORDERS.MANAGE_COSTS,
    );

    // --- Field-Level Permissions: Cost Restrictions ---
    if (
      !canManageCosts &&
      (updateWorkOrderDto.laborCost !== undefined ||
        updateWorkOrderDto.partsCost !== undefined ||
        updateWorkOrderDto.estimatedCost !== undefined)
    ) {
      throw new ForbiddenException(
        'PBAC Rule: Only Managers can manually override Work Order costs.',
      );
    }

    const { tasks, parts, technicianIds, ...restDto } = updateWorkOrderDto;

    // Vulnerability Fix: Unbounded Payload Length Limit (DoS Prevention)
    if (tasks && tasks.length > 50)
      throw new BadRequestException(
        'Cannot add more than 50 tasks to a single work order.',
      );
    if (parts && parts.length > 50)
      throw new BadRequestException(
        'Cannot add more than 50 planned parts to a single work order.',
      );
    if (technicianIds && technicianIds.length > 20)
      throw new BadRequestException(
        'Cannot assign more than 20 technicians to a single work order.',
      );

    const data: any = { ...restDto };
    const organizationId = TenancyContext.organizationId || '';

    // --- Core Job Card Edit Guard: Only Admins and Managers can edit work order details ---
    const userRole = (TenancyContext.roleName || TenancyContext.role || '').toUpperCase();
    const isManagerOrAdmin = [
      'ADMINISTRATOR',
      'ADMIN',
      'OWNER',
      'MANAGER',
      'LIMITED ADMINISTRATOR',
      'MAINTENANCE MANAGER',
      'MAINTENANCE LEADS',
      'SUPER_ADMIN',
      'SUPERADMIN',
    ].includes(userRole);

    if (
      !isManagerOrAdmin &&
      ['COMPLETED', 'CLOSED', 'CANCELLED'].includes(String(from || '').toUpperCase())
    ) {
      throw new ForbiddenException(
        'This work order is completed or approved and locked. Only a Manager or Administrator can modify or reopen it.',
      );
    }

    if (!isManagerOrAdmin) {
      const isEditingCoreFields =
        (updateWorkOrderDto.title !== undefined && updateWorkOrderDto.title !== existing.title) ||
        (updateWorkOrderDto.description !== undefined && updateWorkOrderDto.description !== existing.description) ||
        (updateWorkOrderDto.priority !== undefined && updateWorkOrderDto.priority !== existing.priority) ||
        (updateWorkOrderDto.category !== undefined && updateWorkOrderDto.category !== existing.category) ||
        (updateWorkOrderDto.assetId !== undefined && updateWorkOrderDto.assetId !== existing.assetId) ||
        (updateWorkOrderDto.locationId !== undefined && updateWorkOrderDto.locationId !== existing.locationId) ||
        (updateWorkOrderDto.assignedToId !== undefined && updateWorkOrderDto.assignedToId !== existing.assignedToId) ||
        (updateWorkOrderDto.assignedTeamId !== undefined && updateWorkOrderDto.assignedTeamId !== existing.assignedTeamId) ||
        (technicianIds !== undefined) ||
        (updateWorkOrderDto.vendorId !== undefined && updateWorkOrderDto.vendorId !== existing.vendorId) ||
        (updateWorkOrderDto.estimatedHours !== undefined && Number(updateWorkOrderDto.estimatedHours) !== Number(existing.estimatedHours || 0));

      if (isEditingCoreFields) {
        throw new ForbiddenException(
          'Only Administrators and Managers can edit Work Order details. Technicians can execute tasks, log time, report spares, and update status.',
        );
      }
    }

    // --- D.4 Due By Change Guard: Allowed only with a reason, original date is kept ---
    if (
      updateWorkOrderDto.dueDate !== undefined &&
      updateWorkOrderDto.dueDate !== null &&
      existing.dueDate
    ) {
      const oldDueTime = new Date(existing.dueDate).getTime();
      const newDueTime = new Date(updateWorkOrderDto.dueDate).getTime();
      if (!isNaN(oldDueTime) && !isNaN(newDueTime) && Math.abs(oldDueTime - newDueTime) > 60000) {
        if (!isManagerOrAdmin) {
          throw new ForbiddenException('Only Administrators can change the Due By date on a Job Card.');
        }

        const reason = updateWorkOrderDto.dueDateChangeReason || (updateWorkOrderDto.customFields as any)?.dueDateChangeReason;
        if (!reason || !reason.trim()) {
          throw new BadRequestException('A reason is mandatory when changing the Due By date (e.g. Spares Awaited, Machine Not Released).');
        }

        const existingCustom = (existing.customFields as Record<string, any>) || {};
        const originalDueDate = existingCustom.originalDueDate || existing.dueDate;
        const history = Array.isArray(existingCustom.dueDateHistory) ? [...existingCustom.dueDateHistory] : [];
        history.push({
          previousDueDate: existing.dueDate,
          newDueDate: updateWorkOrderDto.dueDate,
          reason: reason.trim(),
          changedAt: new Date().toISOString(),
          changedBy: TenancyContext.userId || 'ADMIN',
        });

        data.customFields = {
          ...existingCustom,
          ...(updateWorkOrderDto.customFields || {}),
          originalDueDate,
          dueDateChangeReason: reason.trim(),
          dueDateHistory: history,
        };
      }
    }

    // --- Flowchart: Guard Decision Tree & Status Transitions ---

    // --- Formal Reopen Flow: Logic & Auditing ---
    if ((from === 'COMPLETED' || from === 'CLOSED') && (to === 'OPEN' || to === 'IN_PROGRESS')) {
      if (!updateWorkOrderDto.reopenReason) {
        throw new BadRequestException(
          'Compliance: Formal Reopening requires an Audit Reason (reopenReason).',
        );
      }
      data.completedAt = null;
      data.closedAt = null;
      data.closedById = null;
      data.signedById = null;
      data.signatureUrl = null;

      // Record in AuditLog for compliance
      await this.prisma.auditLog.create({
        data: {
          action: 'REOPEN',
          model: 'WorkOrder',
          entityId: id,
          userId: TenancyContext.userId || null,
          organizationId,
          oldData: {
            status: from,
            signatureUrl: existing.signatureUrl,
            signedById: existing.signedById,
          },
          newData: { status: to, reason: updateWorkOrderDto.reopenReason },
        },
      });

      // Re-calculate SLA to give 24h grace or reset targets
      let vendorData: any = undefined;
      if (existing.vendorId) {
        vendorData =
          (await this.prisma.vendor.findUnique({
            where: { id: existing.vendorId },
            select: { slaResponseHours: true, slaResolutionHours: true },
          })) || undefined;
      }
      const newTargets = await this.slaService.calculateTargets(
        existing.priority,
        vendorData,
      );
      Object.assign(data, newTargets);
      this.logger.log(`Formal Reopen of Work Order #${id} by ${userOrgId}`);
    }

    // --- Dynamic Workflow: Custom Status Mapping ---
    if (
      updateWorkOrderDto.customStatusId &&
      updateWorkOrderDto.customStatusId !== existing.customStatusId
    ) {
      const custom = await this.prisma.customStatus.findUnique({
        where: { id: updateWorkOrderDto.customStatusId },
      });
      if (custom) {
        to = custom.systemStatus;
        data.status = to;
      }
    }

    // --- Dependency Guard: Block Start/Complete until Predecessor is Finished ---
    if ((to === 'IN_PROGRESS' || to === 'COMPLETED') && from !== to) {
      if (existing.predecessorId) {
        const pred = await this.prisma.workOrder.findUnique({
          where: { id: existing.predecessorId },
          select: { status: true, workOrderNo: true },
        });
        if (pred && pred.status !== 'COMPLETED' && pred.status !== 'CLOSED') {
          throw new BadRequestException(
            `Dependency Rule: Predecessor #${pred.workOrderNo} must be COMPLETED before starting this task.`,
          );
        }
      }
    }

    // --- Status Transition Rules: Guards ---
    if (to !== from) {
      // PERMIT TO WORK GUARD
      if (to === 'IN_PROGRESS') {
        const pendingPermits = await this.prisma.permit.count({
          where: {
            workOrderId: id,
            status: { not: 'APPROVED' },
            deletedAt: null,
          },
        });
        if (pendingPermits > 0) {
          throw new BadRequestException(
            'Safety Compliance: Cannot start Work Order. There are pending Permits that require approval.',
          );
        }
      }

      // A. SAFETY GUARD: LOTO (Lock-Out Tag-Out) Verification
      const requireLotoSetting = await this.settingsService.getString(
        'wo.requireLoto',
        'false',
      );
      const lotoRequiredForJob = Boolean(
        existing.requiresLOTO ||
          (existing as any).asset?.requiresLOTO ||
          requireLotoSetting === 'true',
      );
      if (
        lotoRequiredForJob &&
        !existing.lotoVerified &&
        to !== 'CANCELLED'
      ) {
        throw new BadRequestException(
          'Safety Compliance (LOTO): All LOTO checklist steps must be ticked and verified before changing Work Order status.',
        );
      }

      // 1. Guard: OPEN -> IN_PROGRESS (Start Timer)
      if (from === 'OPEN' && to === 'IN_PROGRESS') {
        data.startDate = existing.startDate || new Date();
        // Respect the 'autoUpdateTimer' setting from Work Order General Settings
        const autoTimer = await this.settingsService.getString(
          'wo.autoUpdateTimer',
          'true',
        );
        if (autoTimer === 'true') {
          await this.startWorkTimer(id, userOrgId);
        }
      }

      // Smart Asset Lifecycle: Transition asset to MAINTENANCE if it was DOWN or EMERGENCY_STOP
      if (to === 'IN_PROGRESS' && existing.assetId) {
        const targetAsset = await this.prisma.asset.findUnique({
          where: { id: existing.assetId },
          select: { id: true, status: true, organizationId: true },
        });
        if (
          targetAsset &&
          (targetAsset.status === 'DOWN' ||
            targetAsset.status === 'EMERGENCY_STOP' ||
            (existing.maintenanceType === 'PREVENTIVE' &&
              (existing.requiresLOTO || existing.haltProduction)))
        ) {
          await this.prisma.asset.update({
            where: { id: existing.assetId },
            data: { status: 'MAINTENANCE' },
          });
          await this.prisma.assetStatusHistory.create({
            data: {
              organizationId:
                existing.organizationId ||
                targetAsset.organizationId ||
                organizationId ||
                TenancyContext.organizationId ||
                '',
              assetId: existing.assetId,
              fromStatus: targetAsset.status,
              toStatus: 'MAINTENANCE',
              changedById: userOrgId || 'SYSTEM',
              reason: `Technician started work on Work Order #${existing.workOrderNo}`,
            },
          });
        }
      }

      // 2. Guard: IN_PROGRESS -> ON_HOLD (Pause Timer)
      if (from === 'IN_PROGRESS' && to === 'ON_HOLD') {
        if (!updateWorkOrderDto.onHoldReason) {
          throw new BadRequestException(
            'Flowchart Rule: Pause Timer requires a Reason (onHoldReason).',
          );
        }
        // Respect the 'autoUpdateTimer' setting
        const autoTimer = await this.settingsService.getString(
          'wo.autoUpdateTimer',
          'true',
        );
        if (autoTimer === 'true') {
          await this.pauseWorkTimer(id, userOrgId);
        }
      }

      // 2b. Guard: IN_PROGRESS -> OPEN (UpKeep-style: Return to Backlog / Re-queue)
      if (from === 'IN_PROGRESS' && to === 'OPEN') {
        const role = (TenancyContext.roleName || TenancyContext.role || '').toUpperCase();
        const isManagerOrAdmin = [
          'ADMINISTRATOR',
          'ADMIN',
          'OWNER',
          'MANAGER',
          'LIMITED ADMINISTRATOR',
          'MAINTENANCE MANAGER',
          'MAINTENANCE LEADS',
          'SUPER_ADMIN',
          'SUPERADMIN',
        ].includes(role);

        if (!isManagerOrAdmin) {
          throw new ForbiddenException(
            'Only Administrators and Managers can return an In-Progress work order back to Open. Technicians should put the work order On Hold or complete it.',
          );
        }

        // Auto-pause timer when returned to OPEN
        const autoTimer = await this.settingsService.getString(
          'wo.autoUpdateTimer',
          'true',
        );
        if (autoTimer === 'true') {
          await this.pauseWorkTimer(id, userOrgId);
        }
      }

      // 3. Guard: ON_HOLD -> IN_PROGRESS (Resume Timer)
      if (from === 'ON_HOLD' && to === 'IN_PROGRESS') {
        const autoTimer = await this.settingsService.getString(
          'wo.autoUpdateTimer',
          'true',
        );
        if (autoTimer === 'true') {
          await this.startWorkTimer(id, userOrgId);
        }
      }

      // 4. Guard: IN_PROGRESS -> COMPLETED (Auto Validation & RCA)
      if (to === 'COMPLETED' && from !== 'COMPLETED') {
        const role = (TenancyContext.roleName || TenancyContext.role || '').toUpperCase();
        const canComplete =
          TenancyContext.hasPermission(Permissions.WORK_ORDERS.COMPLETE) ||
          [
            'TECHNICIAN',
            'LIMITED TECHNICIAN',
            'LIMITED_TECHNICIAN',
            'ADMINISTRATOR',
            'ADMIN',
            'OWNER',
            'MANAGER',
            'MAINTENANCE MANAGER',
            'MAINTENANCE LEADS',
            'SUPER_ADMIN',
          ].includes(role);

        if (!canComplete) {
          throw new ForbiddenException(
            'RBAC Rule: You do not have permission to Complete work orders.',
          );
        }

        const hasAttendedProgress = Boolean(
          existing.progress &&
            existing.progress.trim().toLowerCase() !== 'yet to attend',
        );
        if (
          from !== 'IN_PROGRESS' &&
          from !== 'ON_HOLD' &&
          !(from === 'OPEN' && hasAttendedProgress)
        ) {
          throw new BadRequestException(
            'Status Guard: Must be In Progress or On Hold to Mark Complete.',
          );
        }
      }

      if (to === 'COMPLETED') {
        // FDA Compliance: Signature Guard
        if (
          existing.signatureRequired &&
          !(
            updateWorkOrderDto.signatureUrl ||
            existing.signatureUrl ||
            updateWorkOrderDto.signedById ||
            existing.signedById
          )
        ) {
          throw new BadRequestException(
            'Signature Guard: A digital signature is required before this work order can be completed.',
          );
        }

        if (!(updateWorkOrderDto.resolutionNotes || existing.resolutionNotes)) {
          throw new BadRequestException(
            'Resolution notes are required to complete.',
          );
        }

        // Flowchart Decision: Capture Failure / RCA (Enforce for Reactive work)
        if (
          existing.maintenanceType === 'REACTIVE' &&
          !(updateWorkOrderDto.rootCauseCode || existing.rootCauseCode)
        ) {
          throw new BadRequestException(
            'RCA Enforced: Root Cause Code is required for Reactive breakdowns.',
          );
        }

        // Checklist ticking is optional on close/completion (non-blocking)
        if (existing.checklistId && from !== 'COMPLETED') {
          this.logger.log(
            `Completing Work Order ${id} with optional checklist ${existing.checklistId}.`,
          );
        }

        // Close ALL active timers across all users to prevent orphaned ghost timers when completing
        await this.lifecycleService.pauseAllActiveTimers(id);
        data.completedAt = new Date();

        // --- Asset Intelligence: Sync Downtime to Asset ---
        if (
          existing.assetId &&
          existing.isDowntimeEvent &&
          (updateWorkOrderDto.downtimeMinutes || existing.downtimeMinutes)
        ) {
          await this.prisma.asset.update({
            where: { id: existing.assetId },
            data: {
              totalDowntimeMinutes: {
                increment:
                  updateWorkOrderDto.downtimeMinutes ||
                  existing.downtimeMinutes ||
                  0,
              },
            },
          });
        }

        // Smart Asset Lifecycle: Restore asset to OPERATIONAL upon completion
        if (existing.assetId && updateWorkOrderDto.restoreAssetOperational !== false) {
          const currentAsset = await this.prisma.asset.findUnique({
            where: { id: existing.assetId },
            select: { id: true, status: true, downtimeStartedAt: true, organizationId: true },
          });
          if (
            currentAsset &&
            ['DOWN', 'MAINTENANCE', 'EMERGENCY_STOP'].includes(currentAsset.status)
          ) {
            let additionalDowntimeMinutes = 0;
            if (currentAsset.downtimeStartedAt) {
              additionalDowntimeMinutes = Math.max(
                0,
                Math.round(
                  (Date.now() - new Date(currentAsset.downtimeStartedAt).getTime()) /
                    60000,
                ),
              );
            }
            await this.prisma.asset.update({
              where: { id: existing.assetId },
              data: {
                status: 'OPERATIONAL',
                downtimeStartedAt: null,
                totalDowntimeMinutes: {
                  increment: additionalDowntimeMinutes,
                },
              },
            });
            await this.prisma.assetStatusHistory.create({
              data: {
                organizationId:
                  existing.organizationId ||
                  currentAsset.organizationId ||
                  organizationId ||
                  TenancyContext.organizationId ||
                  '',
                assetId: existing.assetId,
                fromStatus: currentAsset.status,
                toStatus: 'OPERATIONAL',
                changedById: userOrgId || 'SYSTEM',
                reason: `Restored to operational service upon completion of Work Order #${existing.workOrderNo}`,
              },
            });
          }
        }
      }

      // 5. Guard: COMPLETED -> CLOSED (Supervisor Review)
      if (to === 'CLOSED') {
        const requireAdminClose = await this.settingsService.getString(
          'wo.requireAdminClose',
          'false',
        );
        if (requireAdminClose === 'true') {
          if (from !== 'COMPLETED') {
            throw new BadRequestException(
              'Supervisor Guard: Final Closure must follow Completion Review.',
            );
          }
          if (
            !TenancyContext.hasPermission(Permissions.WORK_ORDERS.DELETE) &&
            !TenancyContext.hasPermission('WORK_ORDER_ADMIN')
          ) {
            throw new ForbiddenException(
              'RBAC Rule: Only Supervisors/Admins can Close work orders.',
            );
          }
        }

        // Close ALL active timers across all users to prevent orphaned ghost timers when completing
        await this.lifecycleService.pauseAllActiveTimers(id);
        if (!existing.completedAt) {
          data.completedAt = new Date();
        }
      }

      // Write Status Audit Log (Flowchart: Audit Log - Notify)
      await this.prisma.workOrderStatusHistory.create({
        data: {
          organizationId: TenancyContext.organizationId || '',
          workOrderId: id,
          fromStatus: from,
          toStatus: to,
          changedById: userOrgId,
          reason: updateWorkOrderDto.statusChangeReason || null,
        },
      });

      // --- Event-Driven: Emit Status Change Event ---
      const statusPayload: WorkOrderStatusUpdatedPayload = {
        id,
        fromStatus: from,
        toStatus: to,
        userId: userOrgId,
        organizationId: TenancyContext.organizationId || '',
      };
      this.eventEmitter.emit(AppEvents.WORKORDER_STATUS_UPDATED, statusPayload);

      if (to === 'COMPLETED' && from !== 'COMPLETED') {
        const completedPayload: WorkOrderCompletedPayload = {
          id,
          userId: userOrgId,
          organizationId: TenancyContext.organizationId || '',
          completedAt: new Date(),
        };
        this.eventEmitter.emit(AppEvents.WORKORDER_COMPLETED, completedPayload);
      }

      // Notify Requester on status change
      if (existing.request?.requesterId && to !== from) {
        this.notificationsService.notifyRequesterStatusChange(
          existing.request.requesterId,
          TenancyContext.organizationId || '',
          existing.title,
          to,
          updateWorkOrderDto.resolutionNotes,
          existing.request.id,
        );
      }

      // Logic: Notify Assignee on status change?
      this.gateway.notifyWorkOrderAssignment(existing.assignedToId || 'ALL', {
        id,
        status: to,
        title: existing.title,
      });
    }
    delete data.statusChangeReason; // clean up before save
    delete data.dueDateChangeReason;

    if (data.dueDate !== undefined && data.dueDate !== null) {
      data.dueDate = new Date(data.dueDate);
    }
    if (data.startDate !== undefined && data.startDate !== null) {
      data.startDate = new Date(data.startDate);
    }
    delete data.restoreAssetOperational;

    // --- Assignment Notifications ---
    if (
      updateWorkOrderDto.assignedToId !== undefined &&
      updateWorkOrderDto.assignedToId !== existing.assignedToId
    ) {
      if (updateWorkOrderDto.assignedToId) {
        this.gateway.notifyWorkOrderAssignment(
          updateWorkOrderDto.assignedToId,
          {
            id,
            status: updateWorkOrderDto.status || existing.status,
            title: `[NEW ASSIGNMENT] ${updateWorkOrderDto.title || existing.title}`,
          },
        );
        this.notificationsService
          .notifyAssignment({
            id,
            workOrderNo: existing.workOrderNo,
            title: updateWorkOrderDto.title || existing.title,
            priority: updateWorkOrderDto.priority || existing.priority,
            assignedToId: updateWorkOrderDto.assignedToId,
            organizationId: existing.organizationId,
          })
          .catch((err) =>
            this.logger.error(
              `Failed to dispatch assignment notification: ${err.message}`,
            ),
          );
      }
      if (existing.assignedToId) {
        this.gateway.notifyWorkOrderAssignment(existing.assignedToId, {
          id,
          status: updateWorkOrderDto.status || existing.status,
          title: `[UNASSIGNED] ${updateWorkOrderDto.title || existing.title}`,
        });
      }
    }

    // --- Reschedule Notification (Time Changed for Same Assignee) ---
    const isAssigneeUnchanged =
      (updateWorkOrderDto.assignedToId === undefined ||
        updateWorkOrderDto.assignedToId === existing.assignedToId) &&
      !!existing.assignedToId;

    if (
      isAssigneeUnchanged &&
      updateWorkOrderDto.startDate !== undefined &&
      updateWorkOrderDto.startDate !== null
    ) {
      const oldTime = existing.startDate
        ? new Date(existing.startDate).getTime()
        : 0;
      const newTime = new Date(updateWorkOrderDto.startDate).getTime();
      if (oldTime !== newTime) {
        this.notificationsService
          .notifyReschedule(existing, updateWorkOrderDto.startDate)
          .catch((err) =>
            this.logger.error(
              `Failed to dispatch reschedule notification: ${err.message}`,
            ),
          );
      }
    }

    // --- Accurate Estimating: Dynamic Recalculation on Reassignment ---
    if (
      (updateWorkOrderDto.assignedToId !== undefined &&
        updateWorkOrderDto.assignedToId !== existing.assignedToId) ||
      (updateWorkOrderDto.estimatedHours !== undefined &&
        updateWorkOrderDto.estimatedHours !== Number(existing.estimatedHours))
    ) {
      const globalLaborRate = await this.settingsService.getNumber(
        'labor_rate',
        50,
      );
      let effectiveLaborRate = globalLaborRate;

      const targetTechId =
        updateWorkOrderDto.assignedToId || existing.assignedToId;
      if (targetTechId) {
        const tech = await this.prisma.userOrganization.findUnique({
          where: { id: targetTechId },
          select: { hourlyRate: true },
        });
        if (tech?.hourlyRate) {
          effectiveLaborRate = Number(tech.hourlyRate);
        }
      }

      const estimatedHours =
        updateWorkOrderDto.estimatedHours !== undefined
          ? updateWorkOrderDto.estimatedHours
          : Number(existing.estimatedHours || 0);

      // Only auto-recalculate if the user didn't explicitly provide a new estimatedCost in the DTO
      if (updateWorkOrderDto.estimatedCost === undefined) {
        data.estimatedCost = new Prisma.Decimal(estimatedHours).mul(
          effectiveLaborRate,
        );
      }
    }

    // Dynamic Total Cost Recalculation (if additionalCost changes)
    // Labor and Parts cost are rolled up automatically by their respective log endpoints
    if (
      updateWorkOrderDto.laborCost !== undefined ||
      updateWorkOrderDto.partsCost !== undefined ||
      updateWorkOrderDto.additionalCost !== undefined
    ) {
      const labor = new Prisma.Decimal(
        updateWorkOrderDto.laborCost !== undefined
          ? updateWorkOrderDto.laborCost
          : existing.laborCost || 0,
      );
      const parts = new Prisma.Decimal(
        updateWorkOrderDto.partsCost !== undefined
          ? updateWorkOrderDto.partsCost
          : existing.partsCost || 0,
      );
      const added = new Prisma.Decimal(
        updateWorkOrderDto.additionalCost !== undefined
          ? updateWorkOrderDto.additionalCost
          : existing.additionalCost || 0,
      );
      data.totalCost = labor.plus(parts).plus(added);
    }

    try {
      if (updateWorkOrderDto.technicianIds) {
        const technicianIds = updateWorkOrderDto.technicianIds;
        const currentTechs = await (
          this.prisma as any
        ).workOrderTechnician.findMany({
          where: { workOrderId: id },
        });
        const currentIds = currentTechs.map((t: any) => t.userId);
        const toRemove = currentIds.filter(
          (cid: string) => !technicianIds.includes(cid),
        );
        const toAdd = technicianIds.filter(
          (nid: string) => !currentIds.includes(nid),
        );

        if (toAdd.length > 0) {
          // Vulnerability Fix: Verify all newly added technicians belong to the current organization (IDOR / Relational Integrity)
          const validTechs = await this.prisma.userOrganization.count({
            where: { id: { in: toAdd }, organizationId },
          });
          if (validTechs !== toAdd.length) {
            throw new BadRequestException(
              'One or more technicians are invalid or do not belong to your organization.',
            );
          }
        }

        if (toRemove.length > 0) {
          await this.prisma.workOrderTechnician.deleteMany({
            where: { workOrderId: id, userId: { in: toRemove } },
          });
        }
        if (toAdd.length > 0) {
          await this.prisma.workOrderTechnician.createMany({
            data: toAdd.map((tid) => ({ workOrderId: id, userId: tid })),
          });

          // Notify new collaborating technicians
          for (const tid of toAdd) {
            this.notificationsService
              .notifyAssignment({
                ...existing,
                assignedToId: tid,
                title: `[Collaboration] ${existing.title}`,
              })
              .catch(() => {});
          }
        }
      }

      // --- Task Handling: Sync Checklist Items ---
      if (tasks && Array.isArray(tasks)) {
        const mapTask = (t: any, idx: number) => {
          const rawType = typeof t === 'object' && t.type ? String(t.type).trim().toUpperCase() : 'STATUS';
          let dataType: ChecklistItemType = ChecklistItemType.STATUS;
          if (rawType === 'STATUS') dataType = ChecklistItemType.STATUS;
          else if (rawType === 'TEXT' || rawType === 'TEXT_INPUT') dataType = ChecklistItemType.TEXT;
          else if (rawType === 'NUMBER') dataType = ChecklistItemType.NUMBER;
          else if (rawType === 'METER' || rawType === 'METER_READING') dataType = ChecklistItemType.METER;
          else if (rawType === 'INSPECTION' || rawType === 'PASS_FAIL') dataType = ChecklistItemType.INSPECTION;
          else if (rawType === 'MULTIPLE CHOICE' || rawType === 'MULTIPLE_CHOICE' || rawType === 'SELECT') dataType = ChecklistItemType.MULTIPLE_CHOICE;
          else if (rawType === 'SIGNATURE') dataType = ChecklistItemType.SIGNATURE;
          else if (rawType === 'CHECKBOX') dataType = ChecklistItemType.CHECKBOX;
          else if (rawType === 'WARNING') dataType = ChecklistItemType.WARNING;
          else if (rawType === 'MULTISELECT') dataType = ChecklistItemType.MULTISELECT;

          return {
            task: typeof t === 'string' ? t : (t.text || 'New Task'),
            isRequired: typeof t === 'object' && t.isRequired !== undefined ? !!t.isRequired : false,
            dataType,
            order: idx,
            organizationId,
            assetId: typeof t === 'object' && t.assetId ? String(t.assetId) : null,
            assignedToId: typeof t === 'object' && t.assignedToId ? String(t.assignedToId) : null,
            instruction: typeof t === 'object' && t.instruction ? String(t.instruction) : null,
            instructionPhotos: typeof t === 'object' && Array.isArray(t.instructionPhotos) ? t.instructionPhotos : [],
            instructionUrlTitle: typeof t === 'object' && t.instructionUrlTitle ? String(t.instructionUrlTitle) : null,
            instructionUrl: typeof t === 'object' && t.instructionUrl ? String(t.instructionUrl) : null,
            requireNotes: typeof t === 'object' ? !!(t.requirements?.notes ?? t.requireNotes) : false,
            requirePhoto: typeof t === 'object' ? !!(t.requirements?.photo ?? t.requirePhoto) : false,
            requireUrl: typeof t === 'object' ? !!(t.requirements?.url ?? t.requireUrl) : false,
          };
        };

        let targetChecklistId = existing.checklistId;
        if (targetChecklistId) {
          const woUsingCount = await this.prisma.workOrder.count({
            where: { checklistId: targetChecklistId },
          });
          if (woUsingCount > 1) {
            // It's shared! Fork it into a dedicated checklist for this work order so other records aren't affected
            const newChecklist = await (this.prisma.checklist.create as any)({
              data: {
                title: `Checklist for ${data.title || existing.title}`,
                organizationId,
                items: {
                  create: tasks.map((t, idx) => mapTask(t, idx)),
                },
              },
            });
            data.checklistId = newChecklist.id;
            targetChecklistId = null;
          }
        }

        if (targetChecklistId) {
          // Update existing checklist items
          await this.prisma.checklistItem.deleteMany({
            where: { checklistId: targetChecklistId },
          });
          if (tasks.length > 0) {
            await this.prisma.checklistItem.createMany({
              data: tasks.map((t, idx) => ({
                ...mapTask(t, idx),
                checklistId: targetChecklistId as string,
              })),
            });
          }
        } else if (!data.checklistId && tasks.length > 0) {
          // Create new checklist
          const newChecklist = await (this.prisma.checklist.create as any)({
            data: {
              title: `Checklist for ${data.title || existing.title}`,
              organizationId,
              items: {
                create: tasks.map(mapTask),
              },
            },
          });
          data.checklistId = newChecklist.id;
        }
      }

      // --- Planned Parts Handling: Sync planned parts ---
      if (parts && Array.isArray(parts)) {
        await this.prisma.workOrderPlannedPart.deleteMany({
          where: { workOrderId: id },
        });
        if (parts.length > 0) {
          // Deduplicate parts by partId to avoid unique constraint violations
          const uniqueParts = Array.from(
            new Map(parts.map((p) => [p.partId, p])).values(),
          );

          await this.prisma.workOrderPlannedPart.createMany({
            data: uniqueParts.map((p) => ({
              workOrderId: id,
              partId: p.partId,
              quantity: p.quantity || 1,
              organizationId,
            })),
          });
        }
      }

      // Increment version for compliance tracking and optimistic locking
      const expectedVersion = existing.version || 1;
      data.version = expectedVersion + 1;

      // Record update in AuditLog for compliance
      await this.prisma.auditLog.create({
        data: {
          action: 'UPDATE',
          model: 'WorkOrder',
          entityId: id,
          userId: TenancyContext.userId || null,
          organizationId,
          oldData: {
            version: existing.version,
            status: existing.status,
            title: existing.title,
            description: existing.description,
          },
          newData: {
            version: data.version,
            status: to,
            title: data.title || existing.title,
            description: data.description || existing.description,
          },
        },
      });

      // Optimistic concurrency check: update where id and version match expected version
      const updatedCount = await this.prisma.workOrder.updateMany({
        where: { id, version: expectedVersion, organizationId },
        data,
      });

      if (updatedCount.count === 0) {
        throw new ConflictException(
          'Work Order was updated by another user or session. Please refresh and try again.',
        );
      }

      return this.findOne(id);
    } catch (error: any) {
      console.error('Work Order Update Failure:', error);
      throw new BadRequestException(`Update Failed: ${error.message}`);
    }
  }

  async updateProgress(id: string, progress: string) {
    const organizationId = TenancyContext.organizationId || '';
    const existing = await this.findOne(id);
    const trimmed = String(progress || '').trim();
    if (!trimmed) {
      throw new BadRequestException('Progress value cannot be empty.');
    }

    if (existing.signatureUrl || existing.signedById) {
      throw new BadRequestException(
        'This work order is digitally signed and locked.',
      );
    }

    const userRole = (TenancyContext.roleName || TenancyContext.role || '').toUpperCase();
    const isManagerOrAdmin = [
      'ADMINISTRATOR',
      'ADMIN',
      'OWNER',
      'MANAGER',
      'LIMITED ADMINISTRATOR',
      'MAINTENANCE MANAGER',
      'MAINTENANCE LEADS',
      'SUPER_ADMIN',
      'SUPERADMIN',
    ].includes(userRole);

    if (
      ['COMPLETED', 'CLOSED', 'CANCELLED'].includes(String(existing.status || '').toUpperCase()) &&
      !isManagerOrAdmin
    ) {
      throw new ForbiddenException(
        'This work order is completed or approved and locked. Progress cannot be updated.',
      );
    }

    // Validate against organization's configured Progress options (allow keeping existing value)
    const setting = await this.prisma.setting.findUnique({
      where: {
        key_organizationId: {
          key: 'request_progress_options',
          organizationId,
        },
      },
    });
    let validLabels: string[] = [
      'Yet to Attend',
      'Diagnosing',
      'Spares Awaited',
      'Awaiting Vendor',
      'Awaiting Machine Release',
      'Technician on Leave',
      'Technician on Other Job',
      'Repair in Progress',
      'Repair Done – Testing',
    ];
    if (setting?.value) {
      try {
        const parsed = JSON.parse(setting.value);
        if (Array.isArray(parsed) && parsed.length > 0) {
          validLabels = parsed
            .filter((opt: any) => opt?.isActive !== false && opt?.label)
            .map((opt: any) => String(opt.label).trim());
        }
      } catch {
        // Fallback to defaults if setting JSON is malformed
      }
    }

    if (
      !validLabels.some((l) => l.toLowerCase() === trimmed.toLowerCase()) &&
      String(existing.progress || '').toLowerCase() !== trimmed.toLowerCase()
    ) {
      throw new BadRequestException(
        `Invalid or inactive Progress option: "${trimmed}".`,
      );
    }

    const matchedLabel =
      validLabels.find((l) => l.toLowerCase() === trimmed.toLowerCase()) ||
      trimmed;

    const isWaitingInitial = matchedLabel.toLowerCase() === 'yet to attend';

    const orgRequiresLoto =
      (await this.settingsService.getString('wo.requireLoto', 'false')) === 'true';

    const lotoRequiredForProgress = Boolean(
      existing.requiresLOTO ||
        (existing as any).asset?.requiresLOTO ||
        orgRequiresLoto,
    );
    if (lotoRequiredForProgress && !existing.lotoVerified && !isWaitingInitial) {
      throw new BadRequestException(
        'Safety Compliance (LOTO): Complete and tick all LOTO checklist steps before changing Technician Progress.',
      );
    }

    const isAttendedActiveStage =
      !isWaitingInitial &&
      !/^(spares awaited|awaiting vendor|awaiting machine release|technician on leave|technician on other job)$/i.test(
        matchedLabel,
      );
    const shouldMoveToInProgress =
      isAttendedActiveStage &&
      (existing.status === 'OPEN' || existing.status === 'ON_HOLD');

    const updated = await this.prisma.$transaction(async (tx: any) => {
      const wo = await tx.workOrder.update({
        where: { id },
        data: {
          progress: matchedLabel,
          ...(shouldMoveToInProgress
            ? {
                status: 'IN_PROGRESS',
                startDate: existing.startDate || new Date(),
              }
            : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'PROGRESS_UPDATE',
          model: 'WorkOrder',
          entityId: id,
          userId: TenancyContext.tryGetUserId() || null,
          organizationId,
          oldData: { progress: existing.progress || null },
          newData: { progress: matchedLabel },
        },
      });

      return wo;
    });

    return {
      ...existing,
      progress: updated.progress,
      status: updated.status,
      startDate: updated.startDate,
      updatedAt: updated.updatedAt,
    };
  }

  async remove(id: string): Promise<{ message: string }> {
    const organizationId = TenancyContext.organizationId || '';
    // findOne verifies both org boundary and user RBAC before we delete
    await this.findOne(id);

    await this.prisma.$transaction(async (tx: any) => {
      // Clean up relations without CASCADE
      await tx.workOrderLOTO.deleteMany({ where: { workOrderId: id } }).catch(() => {});
      await tx.workOrderComment.deleteMany({ where: { workOrderId: id } }).catch(() => {});
      await tx.workOrderExpense.deleteMany({ where: { workOrderId: id } }).catch(() => {});
      await tx.workOrderFile.deleteMany({ where: { workOrderId: id } }).catch(() => {});
      await tx.workOrderTimeLog.deleteMany({ where: { workOrderId: id } }).catch(() => {});
      await tx.workOrderPlannedPart.deleteMany({ where: { workOrderId: id } }).catch(() => {});
      await tx.workOrderPart.deleteMany({ where: { workOrderId: id } }).catch(() => {});
      await tx.workOrderChecklistResponse.deleteMany({ where: { workOrderId: id } }).catch(() => {});
      await tx.workOrderStatusHistory.deleteMany({ where: { workOrderId: id } }).catch(() => {});
      await tx.approvalRecord.deleteMany({ where: { workOrderId: id } }).catch(() => {});
      await tx.workOrderLink.deleteMany({ where: { OR: [{ sourceId: id }, { targetId: id }] } }).catch(() => {});
      await tx.workOrderTechnician.deleteMany({ where: { workOrderId: id } }).catch(() => {});
      await tx.permit.updateMany({ where: { workOrderId: id }, data: { workOrderId: null } }).catch(() => {});
      await tx.workOrder.updateMany({ where: { parentWorkOrderId: id }, data: { parentWorkOrderId: null } }).catch(() => {});
      await tx.workOrder.updateMany({ where: { predecessorId: id }, data: { predecessorId: null } }).catch(() => {});
      await tx.workOrder.delete({
        where: { id, organizationId },
      });
    });

    return { message: 'Work Order deleted successfully' };
  }

  async archive(id: string): Promise<{ message: string; workOrder: any }> {
    const organizationId = TenancyContext.organizationId || '';
    await this.findOne(id);
    const updated = await this.prisma.workOrder.update({
      where: { id, organizationId },
      data: { deletedAt: new Date() },
    });
    return { message: 'Work Order archived successfully', workOrder: updated };
  }

  async restore(id: string): Promise<{ message: string; workOrder: any }> {
    const organizationId = TenancyContext.organizationId || '';
    const updated = await this.prisma.workOrder.update({
      where: { id, organizationId },
      data: { deletedAt: null },
    });
    return { message: 'Work Order restored successfully', workOrder: updated };
  }

  async duplicate(id: string) {
    const organizationId = TenancyContext.organizationId || '';
    const existing = await this.prisma.workOrder.findFirst({
      where: { id, organizationId },
      include: {
        checklist: { include: { items: { orderBy: { order: 'asc' } } } },
        plannedParts: true,
        technicians: true,
      },
    });

    if (!existing) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    const nextWorkOrderNo = await nextWorkOrderNoFor(this.prisma, organizationId);

    let newChecklistId: string | null = null;
    if (existing.checklist && existing.checklist.items.length > 0) {
      const clonedItems = existing.checklist.items.map((item, idx) => ({
        task: item.task,
        isRequired: item.isRequired,
        dataType: item.dataType,
        options: item.options || [],
        order: idx,
        organizationId,
        assetId: item.assetId,
        assignedToId: item.assignedToId,
        instruction: item.instruction,
        instructionPhotos: item.instructionPhotos || [],
        instructionUrlTitle: item.instructionUrlTitle,
        instructionUrl: item.instructionUrl,
        requireNotes: item.requireNotes,
        requirePhoto: item.requirePhoto,
        requireUrl: item.requireUrl,
      }));
      const newChecklist = await this.prisma.checklist.create({
        data: {
          title: `Checklist for ${existing.title} (Copy)`,
          organizationId,
          items: {
            create: clonedItems,
          },
        },
      });
      newChecklistId = newChecklist.id;
    }

    const duplicated = await this.prisma.workOrder.create({
      data: {
        title: `${existing.title} (Copy)`,
        description: existing.description,
        priority: existing.priority,
        category: existing.category,
        maintenanceType: existing.maintenanceType,
        status: 'OPEN',
        assetId: existing.assetId,
        locationId: existing.locationId,
        assignedToId: existing.assignedToId,
        assignedTeamId: existing.assignedTeamId,
        vendorId: existing.vendorId,
        estimatedHours: existing.estimatedHours,
        workOrderNo: nextWorkOrderNo,
        checklistId: newChecklistId || existing.checklistId,
        organizationId,
        technicians: existing.technicians.length > 0
          ? {
              create: existing.technicians.map((t) => ({ userId: t.userId })),
            }
          : undefined,
        plannedParts: existing.plannedParts.length > 0
          ? {
              create: existing.plannedParts.map((p) => ({
                quantity: p.quantity,
                partId: p.partId,
                status: 'PLANNED',
                organizationId,
              })),
            }
          : undefined,
      },
      include: WO_INCLUDES,
    });

    return duplicated;
  }

  async convertToTemplate(id: string) {
    const organizationId = TenancyContext.organizationId || '';
    const userOrgId = TenancyContext.userOrgId;
    const existing = await this.prisma.workOrder.findFirst({
      where: { id, organizationId },
      include: {
        checklist: { include: { items: { orderBy: { order: 'asc' } } } },
        plannedParts: { include: { part: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    const tasks =
      existing.checklist?.items.map((item) => ({
        task: item.task,
        isRequired: item.isRequired,
        dataType: item.dataType,
        options: item.options,
      })) || [];

    const parts = existing.plannedParts.map((p) => ({
      partId: p.partId,
      name: p.part?.name,
      partNumber: p.part?.partNumber,
      quantity: p.quantity,
    }));

    const template = await this.prisma.workOrderTemplate.create({
      data: {
        name: `Template: ${existing.title}`,
        description: existing.description || '',
        category: existing.category,
        priority: existing.priority,
        estimatedHours: existing.estimatedHours,
        tasks,
        parts,
        checklistId: existing.checklistId,
        assetId: existing.assetId,
        locationId: existing.locationId,
        assignedToId: existing.assignedToId,
        assignedTeamId: existing.assignedTeamId,
        organizationId,
        createdById: userOrgId || null,
      },
    });

    return template;
  }

  async convertToPM(id: string) {
    const organizationId = TenancyContext.organizationId || '';
    const existing = await this.prisma.workOrder.findFirst({
      where: { id, organizationId },
      include: {
        checklist: { include: { items: { orderBy: { order: 'asc' } } } },
        plannedParts: true,
      },
    });

    if (!existing) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    let targetAssetId = existing.assetId;
    if (!targetAssetId) {
      const anyAsset = await this.prisma.asset.findFirst({
        where: { organizationId, deletedAt: null },
      });
      if (anyAsset) {
        targetAssetId = anyAsset.id;
      } else {
        throw new BadRequestException(
          'Please assign an Asset to this work order before converting to PM.',
        );
      }
    }

    const nextDueDate = new Date();
    nextDueDate.setDate(nextDueDate.getDate() + 30);

    const pmSchedule = await this.prisma.pMSchedule.create({
      data: {
        name: `PM: ${existing.title}`,
        description: existing.description || '',
        woTitle: existing.title,
        woDescription: existing.description,
        assetId: targetAssetId,
        organizationId,
        priority: (existing.priority as any) || 'MEDIUM',
        frequencyType: 'MONTHS',
        frequencyValue: 1,
        nextDueDate,
        checklistId: existing.checklistId,
        assignedToId: existing.assignedToId,
        teamId: existing.assignedTeamId,
        plannedParts: existing.plannedParts.length > 0
          ? {
              create: existing.plannedParts.map((p) => ({
                partId: p.partId,
                quantity: p.quantity,
                organizationId,
              })),
            }
          : undefined,
      },
    });

    return pmSchedule;
  }

  async generateInvoice(id: string) {
    const organizationId = TenancyContext.organizationId || '';
    const wo = await this.prisma.workOrder.findFirst({
      where: { id, organizationId },
      include: {
        asset: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
        timeLogs: {
          include: {
            user: {
              include: {
                user: { select: { id: true, name: true, email: true } },
              },
            },
          },
        },
        partsUsed: {
          include: {
            part: {
              select: { id: true, name: true, partNumber: true, cost: true },
            },
          },
        },
        expenses: true,
        organization: {
          select: { id: true, name: true, defaultCurrency: true },
        },
      },
    });

    if (!wo) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    if (
      ['COMPLETED', 'CLOSED', 'CANCELLED'].includes(
        String(wo.status || '').toUpperCase(),
      )
    ) {
      throw new BadRequestException(
        'Cannot start work timer on a completed, approved, or cancelled work order.',
      );
    }

    let invoiceNumber = wo.invoiceNumber;
    if (!invoiceNumber) {
      invoiceNumber = `INV-${wo.workOrderNo || wo.id.substring(0, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
      await this.prisma.workOrder.update({
        where: { id },
        data: { invoiceNumber },
      });
    }

    const lineItems: any[] = [];
    let subtotalLabor = 0;
    let subtotalParts = 0;
    let subtotalExpenses = 0;

    // 1. Labor line items
    for (const tl of wo.timeLogs) {
      const hours = Number(tl.hoursLogged || 0);
      const rate = Number(tl.hourlyRate || 0);
      const cost = Number(tl.totalCost || hours * rate);
      subtotalLabor += cost;
      lineItems.push({
        id: tl.id,
        type: 'LABOR',
        description: `Labor - ${tl.user?.user?.name || 'Technician'} ${tl.category ? `(${tl.category})` : ''}`,
        quantity: hours,
        unit: 'hrs',
        unitPrice: rate,
        total: cost,
      });
    }

    // 2. Parts line items
    for (const pu of wo.partsUsed) {
      const qty = Number(pu.quantity || 0);
      const unitCost = Number(pu.unitCost || pu.part?.cost || 0);
      const cost = Number(pu.totalCost || qty * unitCost);
      subtotalParts += cost;
      lineItems.push({
        id: pu.id,
        type: 'PART',
        description: `Part - ${pu.part?.name || 'Part'} ${pu.part?.partNumber ? `(#${pu.part.partNumber})` : ''}`,
        quantity: qty,
        unit: 'ea',
        unitPrice: unitCost,
        total: cost,
      });
    }

    // 3. Expenses line items
    for (const exp of wo.expenses) {
      const cost = Number(exp.cost || 0);
      subtotalExpenses += cost;
      lineItems.push({
        id: exp.id,
        type: 'EXPENSE',
        description: `Expense - ${exp.description || exp.category || 'Direct Expense'}`,
        quantity: 1,
        unit: 'item',
        unitPrice: cost,
        total: cost,
      });
    }

    const subtotal = subtotalLabor + subtotalParts + subtotalExpenses;
    const taxRate = 0;
    const taxAmount = 0;
    const grandTotal = subtotal + taxAmount;

    return {
      invoiceNumber,
      status: wo.status === 'COMPLETED' ? 'PAID' : 'ISSUED',
      issueDate: new Date(),
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      currency: wo.organization?.defaultCurrency || 'USD',
      organization: {
        name: wo.organization?.name || 'Enterprise CMMS',
      },
      workOrder: {
        id: wo.id,
        workOrderNo: wo.workOrderNo,
        title: wo.title,
        status: wo.status,
        assetName: wo.asset?.name || 'N/A',
        locationName: wo.location?.name || 'N/A',
      },
      lineItems,
      totals: {
        subtotalLabor,
        subtotalParts,
        subtotalExpenses,
        subtotal,
        taxRate,
        taxAmount,
        grandTotal,
      },
    };
  }

  // ── ENTERPRISE MODULES ──────────────────────────────────────────────────

  async startTimerExternal(id: string) {
    const userOrgId = TenancyContext.userOrgId;
    const organizationId = TenancyContext.organizationId;
    if (!userOrgId) {
      throw new BadRequestException('No User Organization context found.');
    }

    // Also update the work order status to IN_PROGRESS if it's currently OPEN
    const wo = await this.prisma.workOrder.findFirst({
      where: { id, organizationId },
      include: {
        asset: { select: { requiresLOTO: true } },
      },
    });
    if (!wo) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    if (
      ['COMPLETED', 'CLOSED', 'CANCELLED'].includes(
        String(wo.status || '').toUpperCase(),
      )
    ) {
      throw new BadRequestException(
        'Cannot start work timer on a completed, approved, or cancelled work order.',
      );
    }

    const orgRequiresLoto =
      (await this.settingsService.getString('wo.requireLoto', 'false')) === 'true';
    const lotoRequired = Boolean(
      wo.requiresLOTO || (wo as any).asset?.requiresLOTO || orgRequiresLoto,
    );
    if (lotoRequired && !wo.lotoVerified) {
      throw new BadRequestException(
        'Safety Compliance (LOTO): All LOTO checklist steps must be ticked and verified before starting work.',
      );
    }

    if (wo.status === 'OPEN' || wo.status === 'ON_HOLD') {
      const fromStatus = wo.status;
      await this.prisma.workOrder.update({
        where: { id },
        data: { status: 'IN_PROGRESS', startDate: wo.startDate || new Date() },
      });
      // Add status history entry
      await this.prisma.workOrderStatusHistory.create({
        data: {
          organizationId: TenancyContext.organizationId || '',
          workOrderId: id,
          fromStatus,
          toStatus: 'IN_PROGRESS',
          changedById: userOrgId,
          reason: 'Timer Started',
        },
      });

      // Emit status change event
      const statusPayload = {
        id,
        fromStatus,
        toStatus: 'IN_PROGRESS',
        userId: userOrgId,
        organizationId: TenancyContext.organizationId || '',
      };
      this.eventEmitter.emit(AppEvents.WORKORDER_STATUS_UPDATED, statusPayload);

      // Notify assignment gateway
      this.gateway.notifyWorkOrderAssignment(wo.assignedToId || 'ALL', {
        id,
        status: 'IN_PROGRESS',
        title: wo.title,
      });
    }

    await this.startWorkTimer(id, userOrgId);
    return { success: true };
  }

  async pauseTimerExternal(id: string) {
    const userOrgId = TenancyContext.userOrgId;
    if (!userOrgId) {
      throw new BadRequestException('No User Organization context found.');
    }
    // Use pauseAllActiveTimers to stop any running timer on this work order,
    // regardless of which user started it (timers can be started via status transitions)
    await this.lifecycleService.pauseAllActiveTimers(id);
    return { success: true };
  }

  private assertWritableWorkOrder(
    workOrder: { status?: string | null; signatureUrl?: string | null; signedById?: string | null },
    actionLabel = 'modify',
  ) {
    if (workOrder.signatureUrl || workOrder.signedById) {
      throw new BadRequestException(
        'This work order is digitally signed and locked.',
      );
    }
    const userRole = (TenancyContext.roleName || TenancyContext.role || '').toUpperCase();
    const isManagerOrAdmin = [
      'ADMINISTRATOR',
      'ADMIN',
      'OWNER',
      'MANAGER',
      'LIMITED ADMINISTRATOR',
      'MAINTENANCE MANAGER',
      'MAINTENANCE LEADS',
      'SUPER_ADMIN',
      'SUPERADMIN',
    ].includes(userRole);
    const statusUpper = String(workOrder.status || '').toUpperCase();
    if (['COMPLETED', 'CLOSED', 'CANCELLED'].includes(statusUpper) && !isManagerOrAdmin) {
      throw new ForbiddenException(
        `This work order is completed or approved and locked. Technicians cannot ${actionLabel}.`,
      );
    }
  }

  async addTimeLog(workOrderId: string, dto: AddTimeLogDto) {
    const workOrder = await this.findOne(workOrderId);
    this.assertWritableWorkOrder(workOrder, 'add manpower time');
    return this.financeService.addTimeLog(
      workOrderId,
      dto,
      workOrder.laborCost || 0,
      workOrder.actualHours || 0,
      workOrder.partsCost || 0,
      workOrder.additionalCost || 0,
    );
  }

  async addExpense(workOrderId: string, dto: AddExpenseDto) {
    const workOrder = await this.findOne(workOrderId);
    this.assertWritableWorkOrder(workOrder, 'add costs');
    return this.financeService.addExpense(
      workOrderId,
      dto,
      workOrder.laborCost || 0,
      workOrder.partsCost || 0,
    );
  }

  async addComment(workOrderId: string, dto: AddWorkOrderCommentDto) {
    const workOrder = await this.findOne(workOrderId);
    this.assertWritableWorkOrder(workOrder, 'add comments');
    return this.collaborationService.addComment(workOrderId, dto);
  }

  async addFile(workOrderId: string, file: Express.Multer.File) {
    const workOrder = await this.findOne(workOrderId);
    this.assertWritableWorkOrder(workOrder, 'upload files');
    return this.collaborationService.addFile(workOrderId, file);
  }

  async consumePart(workOrderId: string, dto: AddWorkOrderPartDto) {
    const workOrder = await this.findOne(workOrderId);
    this.assertWritableWorkOrder(workOrder, 'consume spares');
    return this.financeService.consumePart(workOrderId, dto);
  }

  async consumeParts(workOrderId: string, dto: AddWorkOrderPartsDto) {
    // Vulnerability Fix: Unbounded Payload Loop DoS
    if (dto.parts && dto.parts.length > 500) {
      throw new BadRequestException(
        'Cannot consume more than 500 parts at once.',
      );
    }
    for (const part of dto.parts) {
      await this.consumePart(workOrderId, part);
    }
    return { success: true, count: dto.parts.length };
  }

  async rejectPlannedPart(workOrderId: string, plannedPartId: string) {
    const workOrder = await this.findOne(workOrderId);
    this.assertWritableWorkOrder(workOrder, 'reject planned spares');
    const organizationId = TenancyContext.organizationId;
    const planned = await this.prisma.workOrderPlannedPart.findFirst({
      where: { id: plannedPartId, workOrderId, organizationId },
    });
    if (!planned) {
      throw new NotFoundException('Planned part not found on this work order');
    }
    if (planned.status === 'ALLOCATED') {
      await this.prisma.part.update({
        where: { id: planned.partId },
        data: { allocatedQuantity: { decrement: Number(planned.quantity) } },
      });
    }
    return this.prisma.workOrderPlannedPart.update({
      where: { id: plannedPartId },
      data: { status: 'CANCELLED' },
    });
  }

  async deletePlannedPart(workOrderId: string, plannedPartId: string) {
    const workOrder = await this.findOne(workOrderId);
    this.assertWritableWorkOrder(workOrder, 'delete planned spares');
    const organizationId = TenancyContext.organizationId;
    const planned = await this.prisma.workOrderPlannedPart.findFirst({
      where: { id: plannedPartId, workOrderId, organizationId },
    });
    if (!planned) {
      throw new NotFoundException('Planned part not found on this work order');
    }
    if (planned.status === 'ALLOCATED') {
      await this.prisma.part.update({
        where: { id: planned.partId },
        data: { allocatedQuantity: { decrement: Number(planned.quantity) } },
      });
    }
    return this.prisma.workOrderPlannedPart.delete({
      where: { id: plannedPartId },
    });
  }

  async getStatusHistory(workOrderId: string) {
    await this.findOne(workOrderId);
    return this.prisma.workOrderStatusHistory.findMany({
      where: { workOrderId },
      orderBy: { createdAt: 'desc' },
      take: 100, // Vulnerability Fix: Limit unpaginated history dumps to prevent DoS
    });
  }

  async addChecklistResponse(
    workOrderId: string,
    dto: AddChecklistResponseDto,
  ) {
    const workOrder = await this.findOne(workOrderId);
    const userOrgId = TenancyContext.userOrgId;

    return this.prisma.$transaction(async (tx: any) => {
      // Vulnerability Fix: Enforce Tenant Isolation (IDOR) on checklist item lookup
      const item = await tx.checklistItem.findFirst({
        where: {
          id: dto.checklistItemId,
          organizationId: TenancyContext.organizationId || '',
        },
      });

      let passed = dto.passed;

      // Smart Range Parsing for NUMBER data types (Enterprise Anomaly Detection)
      if (item && item.dataType === 'NUMBER' && dto.responseValue) {
        const numericVal = parseFloat(dto.responseValue);
        if (!isNaN(numericVal)) {
          let minLimit: number | null = null;
          let maxLimit: number | null = null;

          for (const opt of item.options || []) {
            if (opt.startsWith('min:')) {
              minLimit = parseFloat(opt.split(':')[1]);
            } else if (opt.startsWith('max:')) {
              maxLimit = parseFloat(opt.split(':')[1]);
            }
          }

          if (minLimit !== null && numericVal < minLimit) {
            passed = false;
          }
          if (maxLimit !== null && numericVal > maxLimit) {
            passed = false;
          }
        }
      }

      // 2. Save the response
      const response = await tx.workOrderChecklistResponse.upsert({
        where: {
          workOrderId_checklistItemId: {
            workOrderId,
            checklistItemId: dto.checklistItemId,
          },
        },
        update: {
          responseValue: dto.responseValue,
          passed: passed,
          userId: userOrgId,
          notes: dto.notes,
          photoUrl: dto.photoUrl,
          url: dto.url,
        },
        create: {
          workOrder: { connect: { id: workOrderId } },
          checklistItem: { connect: { id: dto.checklistItemId } },
          user: { connect: { id: userOrgId } },
          Organization: {
            connect: { id: TenancyContext.organizationId || '' },
          },
          responseValue: dto.responseValue,
          passed: passed,
          notes: dto.notes,
          photoUrl: dto.photoUrl,
          url: dto.url,
        },
      });

      // 3. SMART TRIGGER: If item failed and it has a trigger, spawn corrective work order
      if (passed === false && item?.failTriggerWO) {
        await tx.workOrder.create({
          data: {
            title: `[FOLLOW-UP] Failed Task: ${item.task}`,
            description: `Automatically created due to failed checklist item on Work Order #${workOrderId}.\nOriginal Task: ${item.task}`,
            status: 'OPEN',
            priority: 'HIGH',
            maintenanceType: 'CORRECTIVE',
            assetId: workOrder.assetId,
            parentWorkOrderId: workOrderId,
            organizationId: workOrder.organizationId,
          },
        });
      }

      return response;
    });
  }

  // --- Private Flowchart Helpers ---

  private async startWorkTimer(workOrderId: string, userId: string) {
    return this.lifecycleService.startWorkTimer(workOrderId, userId);
  }

  // --- Inventory Planning & BOM ---

  async applyAssetBOM(workOrderId: string) {
    const workOrder = await this.findOne(workOrderId);
    if (!workOrder.assetId) return;

    const assetParts = await this.prisma.assetPart.findMany({
      where: { assetId: workOrder.assetId },
    });

    const organizationId = TenancyContext.organizationId || '';

    for (const ap of assetParts) {
      await this.prisma.workOrderPlannedPart.upsert({
        where: { workOrderId_partId: { workOrderId, partId: ap.partId } },
        update: { quantity: ap.quantityNeeded },
        create: {
          workOrderId,
          partId: ap.partId,
          quantity: ap.quantityNeeded,
          status: 'PLANNED',
          organizationId,
        },
      });
    }
    return { count: assetParts.length };
  }

  private async pauseWorkTimer(workOrderId: string, userId: string) {
    return this.lifecycleService.pauseWorkTimer(workOrderId, userId);
  }

  async addLOTO(workOrderId: string, data: AddLOTODto) {
    return this.lifecycleService.verifyLOTO(workOrderId, data);
  }

  /**
   * Multi-Level Approval Process
   * Verifies if current user has the role required for the next step in the chain
   */
  async processApproval(
    id: string,
    status: 'APPROVED' | 'REJECTED',
    notes?: string,
  ) {
    const res: any = await this.lifecycleService.processApproval(
      id,
      status,
      notes,
    );
    if (res && res.userId) {
      await this.notificationsService.create({
        type: status === 'APPROVED' ? 'STATUS_CHANGE' : 'SYSTEM_ALERT',
        title: `Request ${status === 'APPROVED' ? 'Approved' : 'Declined'}: ${res.title}`,
        content: `Your work order request #${res.workOrderNo} has been ${status.toLowerCase()}.${notes ? ` Reason/Notes: ${notes}` : ''}`,
        userId: res.userId,
        organizationId: res.organizationId,
        metaData: {
          workOrderId: res.id,
          actionUrl: `/work-orders?id=${res.id}`,
        },
      });
    }
    if (status === 'APPROVED' && res && res.assignedToId) {
      this.notificationsService.notifyAssignment(res);
    }
    return res;
  }

  // ── SCHEDULING INTELLIGENCE ──────────────────────────────────────────

  async bulkUpdate(
    updates: { id: string; assignedToId?: string; startDate?: string | Date }[],
  ) {
    return this.schedulerService.bulkUpdate(updates);
  }

  async bulkUnassign(workOrderIds: string[]) {
    const role = TenancyContext.role;
    if (
      role &&
      ![
        'ADMIN',
        'LIMITED_ADMIN',
        'MANAGER',
        'Maintenance Manager',
        'Maintenance Leads',
        'OWNER',
        'SUPER_ADMIN',
        'SYSTEM',
      ].includes(role)
    ) {
      throw new BadRequestException(
        'Insufficient permissions to unassign work orders.',
      );
    }

    // Vulnerability Fix: Unbounded Loop/Payload DoS Prevention
    if (workOrderIds.length > 500) {
      throw new BadRequestException(
        'Cannot unassign more than 500 work orders at once.',
      );
    }

    const res = await this.prisma.workOrder.updateMany({
      where: {
        id: { in: workOrderIds },
        organizationId: TenancyContext.organizationId,
        deletedAt: null, // Protect archived WOs
        status: { notIn: ['COMPLETED', 'CANCELLED'] }, // Protect historical closed WOs
      },
      data: {
        assignedToId: null,
        startDate: null,
        version: { increment: 1 },
      },
    });
    return { success: true, count: res.count };
  }

  async smartSchedule(dto: SmartScheduleDto) {
    return this.schedulerService.smartSchedule(dto);
  }

  // ── SHARING & COLLABORATION ──────────────────────────────────────────

  async share(id: string) {
    return this.collaborationService.share(id);
  }

  async unshare(id: string) {
    return this.collaborationService.unshare(id);
  }

  async findShared(token: string) {
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { shareToken: token, isShared: true },
      include: {
        ...WO_INCLUDES,
        files: true,
        comments: {
          include: { user: { include: { user: { select: { name: true } } } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!workOrder) {
      throw new NotFoundException(
        'Shared Work Order not found or link has expired',
      );
    }

    return workOrder;
  }

  async updateSharedStatus(token: string, status: any) {
    // Restrict which statuses can be set via the public (unauthenticated) share link.
    // This prevents abuse such as setting arbitrary/invalid statuses.
    const ALLOWED_PUBLIC_STATUSES = ['IN_PROGRESS', 'COMPLETED', 'ON_HOLD'];
    if (!status || !ALLOWED_PUBLIC_STATUSES.includes(status)) {
      throw new BadRequestException(
        `Invalid status. Public links can only set status to: ${ALLOWED_PUBLIC_STATUSES.join(', ')}.`,
      );
    }

    const workOrder = await this.findShared(token);

    return this.prisma.workOrder.update({
      where: { id: workOrder.id },
      data: { status },
    });
  }

  async applyTemplate(id: string, templateId: string) {
    const organizationId = TenancyContext.organizationId || '';

    // 1. Get the template
    const templates = await this.checklistsService.getTemplates();
    const template = templates.find((t) => t.id === templateId);
    if (!template) throw new NotFoundException('Protocol Template not found');

    // 2. Create the checklist
    const newChecklist = await (this.prisma.checklist.create as any)({
      data: {
        title: template.title,
        description: template.description,
        organizationId,
        items: {
          create: template.items.map((item: any) => ({
            task: item.task,
            dataType: item.dataType,
            isRequired: item.isRequired,
            order: item.order,
          })),
        },
      },
    });

    // 3. Link it to the work order
    return this.prisma.workOrder.update({
      where: { id },
      data: { checklistId: newChecklist.id },
      include: WO_INCLUDES,
    });
  }

  async removeFile(fileId: string) {
    return this.collaborationService.removeFile('', fileId);
  }

  async deferWorkOrder(id: string, dto: DeferWorkOrderDto) {
    const userOrgId = TenancyContext.userOrgId;
    const organizationId = TenancyContext.organizationId || '';
    if (!userOrgId) throw new ForbiddenException('No user context');

    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id, organizationId },
    });
    if (!workOrder) throw new NotFoundException('Work Order not found');

    const deferredUntil = new Date(dto.deferredUntilDate);
    if (deferredUntil < new Date()) {
      throw new BadRequestException(
        'Deferred until date must be in the future.',
      );
    }

    // Auto-pause timer when deferred
    const autoTimer = await this.settingsService.getString(
      'wo.autoUpdateTimer',
      'true',
    );
    if (autoTimer === 'true') {
      await this.pauseWorkTimer(id, userOrgId);
    }

    const updated = await this.prisma.workOrder.update({
      where: { id },
      data: {
        status: 'ON_HOLD',
        onHoldReason: dto.onHoldReason,
        deferredUntilDate: deferredUntil,
        deferredRiskLevel: dto.deferredRiskLevel,
        deferredComments: dto.deferredComments || null,
        deferredById: userOrgId,
        deferredAt: new Date(),
      },
      include: WO_INCLUDES,
    });

    await this.prisma.workOrderStatusHistory.create({
      data: {
        organizationId: TenancyContext.organizationId || '',
        workOrderId: id,
        fromStatus: workOrder.status,
        toStatus: 'ON_HOLD',
        changedById: userOrgId,
        reason: `Deferred: ${dto.onHoldReason}`,
      } as any,
    });

    this.eventEmitter.emit(AppEvents.WORKORDER_DEFERRED, {
      id,
      userId: userOrgId,
      organizationId,
    });

    return this.findOne(id);
  }

  async resumeWorkOrder(id: string) {
    const userOrgId = TenancyContext.userOrgId;
    const organizationId = TenancyContext.organizationId || '';
    if (!userOrgId) throw new ForbiddenException('No user context');

    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id, organizationId },
    });
    if (!workOrder) throw new NotFoundException('Work Order not found');
    if (workOrder.status !== 'ON_HOLD') {
      throw new BadRequestException('Work Order is not on hold/deferred.');
    }

    const updated = await this.prisma.workOrder.update({
      where: { id },
      data: {
        status: 'OPEN',
        deferredUntilDate: null,
        // We keep deferredRiskLevel and comments for audit trail, or we could clear them.
        // We'll keep them but nullify the date so it is no longer actively deferred.
      },
      include: WO_INCLUDES,
    });

    await this.prisma.workOrderStatusHistory.create({
      data: {
        organizationId: TenancyContext.organizationId || '',
        workOrderId: id,
        fromStatus: 'ON_HOLD',
        toStatus: 'OPEN',
        changedById: userOrgId,
        reason: `Resumed from deferred state`,
      } as any,
    });

    this.eventEmitter.emit(AppEvents.WORKORDER_RESUMED, {
      id,
      userId: userOrgId,
      organizationId,
    });

    return this.findOne(id);
  }
}
