import { nextWorkOrderNo } from '../work-orders/work-order-number';
import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { CronHealthService } from '../super-admin/services/cron-health.service';
import { OnEvent, EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  CreatePMScheduleDto,
  UpdatePMScheduleDto,
} from './dto/pm-schedule.dto';
import { TenancyContext } from '../common/tenancy.context';
import { DateService } from '../common/date.service';
import {
  addDaysMs,
  anchorDayOf,
  atLocalTime,
  calendarRule,
  effectiveAdvanceDays,
  firstOccurrenceAfter,
  inSeason,
  latestDueOccurrence,
  localDateKey,
  localMonth,
  nextOccurrence,
  onWorkingDay,
  pickedDateKey,
  scheduleTimezone,
} from './pm-recurrence';
import { doesMaintenanceWork } from '../auth/constants/app-roles';
import { AppEvents } from '../events/app-events';
import type {
  AssetOperationalPayload,
  MeterReadingLoggedPayload,
  WorkOrderStatusUpdatedPayload,
} from '../events/app-events';
import { Prisma, PMSchedule, ChecklistItemType } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';

const PM_INCLUDES = {
  asset: {
    include: {
      location: true,
      categoryRef: true,
      custodian: {
        include: {
          user: true,
        },
      },
    },
  },
  checklist: {
    include: {
      items: {
        orderBy: { order: 'asc' },
      },
    },
  },
  assignedTo: {
    include: {
      user: true,
    },
  },
  category: true,
  team: true,
  additionalWorkers: {
    include: {
      user: true,
    },
  },
  meter: true,
  plannedParts: { include: { part: true } },
  plannedTasks: true,
  files: true,
  inactivePeriods: {
    orderBy: { createdAt: 'desc' },
    take: 5,
  },
} as const;

/**
 * The meter reading at which a meter PM next fires.
 * "Every N" / "Increases by N" count on from the current reading; "Reaches",
 * "Exceeds", "Falls below" and the legacy THRESHOLD compare against N itself.
 */
export function initialNextMeterReading(
  triggerType: string | null | undefined,
  interval: number | string | Prisma.Decimal | null | undefined,
  currentValue: number | string | Prisma.Decimal | null | undefined,
): Prisma.Decimal {
  const t = String(triggerType || 'INTERVAL').toUpperCase();
  const value = new Prisma.Decimal(interval || 0);
  const isAbsolute =
    t === 'THRESHOLD' ||
    t.startsWith('REACHES') ||
    t.startsWith('EXCEEDS') ||
    t.startsWith('FALLS_BELOW');
  return isAbsolute
    ? value
    : new Prisma.Decimal(currentValue || 0).plus(value);
}

export type PMScheduleWithRelations = Prisma.PMScheduleGetPayload<{
  include: typeof PM_INCLUDES;
}>;

@Injectable()
export class PreventiveMaintenanceService {
  private readonly logger = new Logger(PreventiveMaintenanceService.name);

  constructor(
    private prisma: PrismaService,
    private dateService: DateService,
    private notificationsService: NotificationsService,
    private eventEmitter: EventEmitter2,
    @Optional() private cronHealth?: CronHealthService,
  ) {
    this.cronHealth?.register(
      'pm-generation',
      'PM Job Card Generation',
      'Every minute',
      () => this.processSchedules(),
    );
  }

  @OnEvent(AppEvents.METER_READING_LOGGED)
  async handleMeterReading(payload: MeterReadingLoggedPayload) {
    this.logger.log(
      `Evaluating Meter PM for Asset ${payload.assetId} at value ${payload.value}`,
    );
    // We MUST wrap this in runAsync because it's a background event without a request context
    await TenancyContext.runAsync(
      {
        organizationId: payload.organizationId,
        userId: 'SYSTEM',
        userOrgId: 'SYSTEM',
        role: 'SYSTEM',
        teamIds: [],
        locationIds: [],
        permissions: [],
      },
      () => this.processSchedules(),
    );
  }

  /**
   * Floating PMs: the next date counts from when the job was actually finished,
   * not from the planned date. Runs whenever a PM work order is completed or closed.
   */
  @OnEvent(AppEvents.WORKORDER_STATUS_UPDATED)
  async handleWorkOrderFinished(payload: WorkOrderStatusUpdatedPayload) {
    const done = ['COMPLETED', 'CLOSED'];
    if (!done.includes(payload.toStatus) || done.includes(payload.fromStatus)) return;
    try {
      await this.rescheduleFloatingFromCompletion(payload.id, this.dateService.now());
    } catch (e: any) {
      this.logger.error(`Floating PM reschedule failed for WO ${payload.id}: ${e.message}`);
    }
  }

  async rescheduleFloatingFromCompletion(workOrderId: string, finishedAt: Date) {
    const wo = await this.prisma.workOrder.findUnique({
      where: { id: workOrderId },
      select: { pmScheduleId: true, completedAt: true, closedAt: true },
    });
    if (!wo?.pmScheduleId) return null;
    const s = await this.prisma.pMSchedule.findUnique({
      where: { id: wo.pmScheduleId },
      include: { asset: { include: { location: true } } },
    });
    if (!s || !s.isFloating || s.deletedAt) return null;
    const rule = calendarRule(s);
    if (!rule) return null;

    const tz = scheduleTimezone(s);
    const finished = wo.completedAt || wo.closedAt || finishedAt;
    const finishedDay = atLocalTime(localDateKey(finished, tz), s.dueDateTime, tz);
    const nextDueDate = nextOccurrence(finishedDay, rule, tz, s.dueDateTime, anchorDayOf(finishedDay, tz));
    await this.prisma.pMSchedule.update({
      where: { id: s.id },
      data: { nextDueDate, anchorDay: anchorDayOf(nextDueDate, tz) },
    });
    return nextDueDate;
  }

  @OnEvent(AppEvents.ASSET_OPERATIONAL)
  async handleAssetOperational(payload: AssetOperationalPayload) {
    this.logger.log(
      `Asset ${payload.name} (${payload.id}) returned to OPERATIONAL from ${payload.fromStatus} after ${payload.deferredDays} day(s). Notifying PM department.`,
    );

    await TenancyContext.runAsync(
      {
        organizationId: payload.organizationId,
        userId: 'SYSTEM',
        userOrgId: 'SYSTEM',
        role: 'SYSTEM',
        teamIds: [],
        locationIds: [],
        permissions: [],
      },
      async () => {
        const pausedSchedules = await this.prisma.pMSchedule.findMany({
          where: {
            assetId: payload.id,
            organizationId: payload.organizationId,
            deletedAt: null,
            status: 'PAUSED',
          },
          select: { id: true, name: true, assignedToId: true, frequencyType: true },
        });

        if (pausedSchedules.length === 0) return;

        const weeks = Math.floor(payload.deferredDays / 7);
        const durationLabel =
          weeks >= 1
            ? `${weeks} week${weeks > 1 ? 's' : ''} (${payload.deferredDays} days)`
            : `${payload.deferredDays} day${payload.deferredDays === 1 ? '' : 's'}`;

        const managers = await this.prisma.userOrganization.findMany({
          where: {
            organizationId: payload.organizationId,
            role: {
              name: {
                in: ['Owner', 'Admin', 'Administrator', 'Maintenance Manager', 'Planner'],
              },
            },
          },
          select: { id: true },
        });

        const recipientIds = new Set<string>();
        managers.forEach((m) => recipientIds.add(m.id));
        pausedSchedules.forEach((s) => {
          if (s.assignedToId) recipientIds.add(s.assignedToId);
        });

        const title = `Machine Back Active: ${payload.name}`;
        const content = `"${payload.name}" is back Operational after being deferred for ${durationLabel}. ${pausedSchedules.length} paused PM schedule(s) are ready for PM department review.`;

        for (const recipientId of recipientIds) {
          try {
            await this.notificationsService.create({
              type: 'SYSTEM_ALERT',
              title,
              content,
              userId: recipientId,
              organizationId: payload.organizationId,
              metaData: {
                assetId: payload.id,
                assetName: payload.name,
                deferredDays: payload.deferredDays,
                pausedScheduleCount: pausedSchedules.length,
                link: '/pm',
              },
            });
          } catch (err: any) {
            this.logger.warn(`Failed to notify user ${recipientId}: ${err?.message}`);
          }
        }
      },
    );
  }

  private async resolveChecklist(
    checklistId?: string | null,
    tasks?: any[],
    plannedTasks?: any[],
    titlePrefix: string = 'PM Schedule',
    organizationId: string = TenancyContext.organizationId || '',
  ): Promise<string | null> {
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
        task: typeof t === 'string' ? t : (t.text || t.task || 'New Task'),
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

    const tasksToProcess = (tasks && Array.isArray(tasks) && tasks.length > 0)
      ? tasks
      : (plannedTasks && Array.isArray(plannedTasks) && tasks === undefined && plannedTasks.length > 0
          ? plannedTasks.map((pt: any) => ({ text: pt.task || pt.title || 'Task', type: 'STATUS', isRequired: false }))
          : []);

    if (checklistId) {
      const templateChecklist = await this.prisma.checklist.findFirst({
        where: {
          id: checklistId,
          OR: [{ organizationId }, { isSystem: true }],
          deletedAt: null,
        },
        include: { items: { orderBy: { order: 'asc' } } },
      });

      if (templateChecklist) {
        const clonedTemplateItems = templateChecklist.items.map((item: any, idx: number) => ({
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

        const newInlineItems = (tasksToProcess && tasksToProcess.length > 0)
          ? tasksToProcess.map((t: any, idx: number) => mapChecklistItem(t, idx, clonedTemplateItems.length))
          : [];

        const pmChecklist = await (this.prisma.checklist.create as any)({
          data: {
            title: (tasksToProcess && tasksToProcess.length > 0)
              ? `${templateChecklist.title} (${titlePrefix})`
              : `${templateChecklist.title}`,
            description: templateChecklist.description,
            organizationId,
            items: {
              create: [...clonedTemplateItems, ...newInlineItems],
            },
          },
        });
        return pmChecklist.id;
      }
    } else if (tasksToProcess && tasksToProcess.length > 0) {
      const checklist = await (this.prisma.checklist.create as any)({
        data: {
          title: `Checklist for ${titlePrefix}`,
          organizationId,
          items: {
            create: tasksToProcess.map((t: any, idx: number) => mapChecklistItem(t, idx, 0)),
          },
        },
      });
      return checklist.id;
    }

    return null;
  }

  async create(
    createPMScheduleDto: CreatePMScheduleDto,
  ): Promise<PMSchedule[]> {
    const {
      plannedParts,
      plannedTasks,
      inactivePeriods,
      assets,
      createNow,
      tasks,
      ...rest
    } = createPMScheduleDto as any;

    const cleanRest: any = { ...rest };
    if (cleanRest.assignedToId === '') delete cleanRest.assignedToId;
    if (cleanRest.categoryId === '') delete cleanRest.categoryId;
    if (cleanRest.checklistId === '') delete cleanRest.checklistId;
    if (cleanRest.teamId === '') delete cleanRest.teamId;
    if (cleanRest.meterId === '') delete cleanRest.meterId;
    if (cleanRest.locationId === '') delete cleanRest.locationId;
    if (cleanRest.lastGenerated) {
      const parsed = new Date(cleanRest.lastGenerated);
      cleanRest.lastGenerated = isNaN(parsed.getTime()) ? undefined : parsed;
    } else {
      delete cleanRest.lastGenerated;
    }

    const additionalWorkersId = cleanRest.additionalWorkers;
    delete cleanRest.additionalWorkers;

    const results: PMSchedule[] = [];

    // Vulnerability Fix: DoS Prevention (Payload bounding)
    if (assets && assets.length > 50) throw new BadRequestException('Cannot create schedules for more than 50 assets at once.');
    if (plannedParts && plannedParts.length > 50) throw new BadRequestException('Cannot add more than 50 planned parts per schedule.');
    if (plannedTasks && plannedTasks.length > 50) throw new BadRequestException('Cannot add more than 50 tasks per schedule.');
    if (inactivePeriods && inactivePeriods.length > 20) throw new BadRequestException('Cannot add more than 20 inactive periods per schedule.');

    const organizationId = TenancyContext.organizationId || '';

    // Industrial Strategy: Resolve/Merge Checklist for PM Schedule
    const finalChecklistId = await this.resolveChecklist(
      cleanRest.checklistId,
      tasks,
      plannedTasks,
      cleanRest.name || 'PM Schedule',
      organizationId,
    );
    if (finalChecklistId) {
      cleanRest.checklistId = finalChecklistId;
    }

    // Industrial Strategy: If assets are provided in a table, we create one schedule per row
    const targetAssets =
      assets && assets.length > 0
        ? assets
        : [
            {
              assetId: cleanRest.assetId,
              meterId: cleanRest.meterId,
              assignedToId: cleanRest.assignedToId,
              startDate: cleanRest.nextDueDate,
            },
          ];

    for (const rawAssetRow of targetAssets) {
      const assetRow = rawAssetRow as any;
      if (!assetRow.assetId) continue;

      let meterData = {};
      const currentMeterId = assetRow.meterId || cleanRest.meterId || undefined;
      const currentAssignedToId =
        assetRow.assignedToId || cleanRest.assignedToId || undefined;
      const currentTeamId = assetRow.teamId || cleanRest.teamId || undefined;
      const currentAdditionalWorkers =
        assetRow.additionalWorkers || additionalWorkersId || undefined;
      const currentStartDate = assetRow.startDate || cleanRest.nextDueDate;

      if (
        (createPMScheduleDto.frequencyType === 'METER' ||
          createPMScheduleDto.frequencyType === 'HYBRID') &&
        currentMeterId
      ) {
        // Vulnerability Fix: Strict IDOR prevention on meter lookup
        const meter = await this.prisma.meter.findFirst({
          where: { id: currentMeterId, organizationId: TenancyContext.organizationId || '' },
        });
        if (meter) {
          const nextReading = initialNextMeterReading(
            createPMScheduleDto.meterTriggerType,
            createPMScheduleDto.meterInterval,
            meter.currentValue,
          );

          meterData = {
            meterId: currentMeterId,
            lastMeterReading: meter.currentValue || 0,
            nextMeterReading: nextReading,
          };
        }
      }

      let resolvedAssignedToId = currentAssignedToId;
      if (resolvedAssignedToId) {
        const userOrg = await this.prisma.userOrganization.findFirst({
          where: {
            organizationId,
            OR: [
              { id: resolvedAssignedToId },
              { userId: resolvedAssignedToId },
            ],
          },
          select: { id: true },
        });
        if (userOrg) {
          resolvedAssignedToId = userOrg.id;
        }
      }

      let resolvedWorkerIds: string[] = [];
      if (currentAdditionalWorkers !== undefined) {
        const rawWorkerIds = (
          Array.isArray(currentAdditionalWorkers)
            ? currentAdditionalWorkers
            : typeof currentAdditionalWorkers === 'string' && currentAdditionalWorkers.trim()
            ? currentAdditionalWorkers.split(',').map((s: string) => s.trim()).filter(Boolean)
            : currentAdditionalWorkers ? [currentAdditionalWorkers] : []
        ).map((item: any) => (typeof item === 'object' && item?.id ? item.id : item)).filter(Boolean);

        if (rawWorkerIds.length > 0) {
          const userOrgs = await this.prisma.userOrganization.findMany({
            where: {
              organizationId,
              OR: [
                { id: { in: rawWorkerIds } },
                { userId: { in: rawWorkerIds } },
              ],
            },
            select: { id: true },
          });
          resolvedWorkerIds = userOrgs.map((uo) => uo.id);
        }
      }

      const schedule = await this.prisma.pMSchedule.create({
        data: {
          ...cleanRest,
          checklistId: cleanRest.checklistId || undefined,
          ...meterData,
          organizationId,
          assetId: assetRow.assetId,
          assignedToId: resolvedAssignedToId,
          teamId: currentTeamId,
          additionalWorkers: resolvedWorkerIds.length > 0
            ? {
                connect: resolvedWorkerIds.map((wid) => ({ id: wid })),
              }
            : undefined,
          ...(await this.initialDueFields(
            assetRow.assetId,
            currentStartDate,
            cleanRest.dueDateTime,
          )),
          endDate: this.endOfPickedDay(
            cleanRest.endDate,
            await this.assetTimezone(assetRow.assetId),
          ),
          plannedParts: plannedParts
            ? {
                create: plannedParts
                  .filter((p) => p.partId && p.partId.trim() !== '')
                  .map((p) => ({
                    partId: p.partId,
                    quantity: Math.max(0, Number(p.quantity) || 0), // Vulnerability Fix: Prevent negative quantities
                    organizationId,
                  })),
              }
            : undefined,
          plannedTasks: plannedTasks
            ? {
                create: plannedTasks.map((t, i) => ({
                  task: t.task,
                  order: i,
                  organizationId,
                })),
              }
            : undefined,
          inactivePeriods: inactivePeriods
            ? {
                create: inactivePeriods.map((p) => ({
                  startDate: new Date(p.startDate),
                  endDate: new Date(p.endDate),
                  reason: p.reason,
                  organizationId,
                })),
              }
            : undefined,
        },
        include: {
          asset: {
            include: {
              location: true,
            },
          },
          checklist: PM_INCLUDES.checklist,
          assignedTo: true,
          plannedParts: { include: { part: true } },
          plannedTasks: true,
          inactivePeriods: true,
          additionalWorkers: true,
          team: true,
          files: true,
        },
      });

      const createNowRule = calendarRule(schedule);
      if (createNow && createNowRule) {
        const now = this.dateService.now();
        const tz = scheduleTimezone(schedule as any);
        const occurrence = schedule.nextDueDate
          ? new Date(schedule.nextDueDate)
          : atLocalTime(localDateKey(now, tz), schedule.dueDateTime, tz);
        await this.generateWorkOrder({ ...schedule, nextDueDate: occurrence });

        // The work order just raised covers this occurrence; the PM continues
        // from the next one that is still ahead.
        const nextDue = firstOccurrenceAfter(
          occurrence,
          now,
          createNowRule,
          tz,
          schedule.dueDateTime,
          schedule.anchorDay,
        ).occurrence;
        const updatedSchedule = await this.prisma.pMSchedule.update({
          where: { id: schedule.id },
          data: {
            lastGenerated: now,
            nextDueDate:
              nextDue > occurrence
                ? nextDue
                : nextOccurrence(occurrence, createNowRule, tz, schedule.dueDateTime, schedule.anchorDay),
          },
          include: PM_INCLUDES,
        });
        results.push(updatedSchedule);
      } else {
        results.push(schedule);
      }
    }

    return results;
  }

  async bulkCreate(data: any[]): Promise<any> {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) throw new Error('No organization ID found');

    if (!Array.isArray(data) || data.length === 0) {
      throw new BadRequestException('Import payload must be a non-empty array of PM schedule rows.');
    }

    if (data.length > 500) {
      throw new BadRequestException('Cannot bulk create more than 500 schedules at once.');
    }

    let createdCount = 0;
    const errors: string[] = [];
    const createdIds: string[] = [];

    for (const [index, row] of data.entries()) {
      try {
        const name =
          row['Name'] ||
          row['PM Name'] ||
          row['Title'] ||
          row['PM Title'] ||
          row['Task Name'] ||
          row['Task'] ||
          row['name'];
        if (!name || String(name).trim() === '') {
          throw new Error('PM Name / Title is required');
        }

        const rawAssetName =
          row['Asset Name (Exact Match)'] ||
          row['Asset Name'] ||
          row['Asset'] ||
          row['Machine'] ||
          row['Equipment'] ||
          row['Asset No'] ||
          row['Asset Code'] ||
          row['Barcode'] ||
          row['asset'];
        if (!rawAssetName || String(rawAssetName).trim() === '') {
          throw new Error('Asset Name / Machine is required');
        }

        const assetQuery = String(rawAssetName).trim();
        let asset = await this.prisma.asset.findFirst({
          where: {
            organizationId,
            OR: [
              { name: { equals: assetQuery, mode: 'insensitive' } },
              { barCode: { equals: assetQuery, mode: 'insensitive' } },
              { model: { equals: assetQuery, mode: 'insensitive' } },
            ],
          },
          include: { location: true },
        });

        // If asset not found, resolve location or create default and auto-create asset so PM is never lost
        if (!asset) {
          let locId: string | null = null;
          const locName =
            row['Location'] ||
            row['Location Name'] ||
            row['Area'] ||
            row['Facility'];
          if (locName && String(locName).trim() !== '') {
            const loc = await this.prisma.location.findFirst({
              where: {
                organizationId,
                name: { equals: String(locName).trim(), mode: 'insensitive' },
              },
            });
            if (loc) {
              locId = loc.id;
            } else {
              const newLoc = await this.prisma.location.create({
                data: { name: String(locName).trim(), organizationId },
              });
              locId = newLoc.id;
            }
          }

          asset = await this.prisma.asset.create({
            data: {
              organizationId,
              name: assetQuery,
              locationId: locId,
              barCode:
                assetQuery.length <= 20 && !assetQuery.includes(' ')
                  ? assetQuery
                  : undefined,
            },
            include: { location: true },
          });
        }
        const assetId = asset.id;

        // 1. Assigned User lookup by email OR name
        const assignedVal =
          row['Assigned To Email'] ||
          row['Assigned To'] ||
          row['Assignee Email'] ||
          row['Technician'] ||
          row['Tech'] ||
          row['Worker'] ||
          row['Assignee'];
        let assignedToId: string | null = null;
        if (assignedVal && String(assignedVal).trim() !== '') {
          const cleanAssigned = String(assignedVal).trim();
          const user = await this.prisma.user.findFirst({
            where: {
              OR: [
                { email: { equals: cleanAssigned, mode: 'insensitive' } },
                { name: { equals: cleanAssigned, mode: 'insensitive' } },
              ],
            },
            include: { organizations: { where: { organizationId } } },
          });
          if (user && user.organizations.length > 0) {
            assignedToId = user.organizations[0].id;
          }
        }

        // 2. Category lookup by name or segment
        const categoryName =
          row['Category'] ||
          row['Category Name'] ||
          row['Segment'] ||
          row['Classification'];
        let categoryId: string | null = null;
        if (categoryName && String(categoryName).trim() !== '') {
          const cleanCat = String(categoryName).trim();
          const category = await this.prisma.category.findFirst({
            where: {
              organizationId,
              OR: [
                { name: { equals: cleanCat, mode: 'insensitive' } },
                { name: { startsWith: cleanCat + ':', mode: 'insensitive' } },
              ],
            },
          });
          if (category) {
            categoryId = category.id;
          }
        }

        // 3. Location lookup by name or fallback to asset's location
        const locationName =
          row['Location'] ||
          row['Location Name'] ||
          row['Area'] ||
          row['Facility'];
        let locationId: string | null = null;
        if (locationName && String(locationName).trim() !== '') {
          const loc = await this.prisma.location.findFirst({
            where: {
              organizationId,
              name: { equals: String(locationName).trim(), mode: 'insensitive' },
            },
          });
          if (loc) {
            locationId = loc.id;
          }
        }
        if (!locationId && asset.locationId) {
          const loc = await this.prisma.location.findFirst({
            where: {
              id: asset.locationId,
              organizationId,
            },
          });
          if (loc) {
            locationId = loc.id;
          }
        }

        // 4. Checklist lookup by title
        const checklistName =
          row['Checklist Name'] ||
          row['Checklist'] ||
          row['Checklist Title'] ||
          row['Procedure'];
        let checklistId: string | null = null;
        if (checklistName && String(checklistName).trim() !== '') {
          const checklist = await this.prisma.checklist.findFirst({
            where: {
              organizationId,
              title: { equals: String(checklistName).trim(), mode: 'insensitive' },
            },
          });
          if (checklist) {
            checklistId = checklist.id;
          }
        }

        // 5. Team lookup by name
        const teamName = row['Team'] || row['Team Name'] || row['Crew'];
        let teamId: string | null = null;
        if (teamName && String(teamName).trim() !== '') {
          const team = await this.prisma.team.findFirst({
            where: {
              organizationId,
              name: { equals: String(teamName).trim(), mode: 'insensitive' },
            },
          });
          if (team) {
            teamId = team.id;
          }
        }

        // 6. Priority normalization
        const priorityRaw =
          row['Priority (CRITICAL/HIGH/MEDIUM/LOW/NONE)'] ||
          row['Priority'] ||
          row['Criticality'] ||
          row['priority'] ||
          'MEDIUM';
        let priority = 'MEDIUM';
        const cleanPriority = String(priorityRaw).toUpperCase().trim();
        if (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'NONE'].includes(cleanPriority)) {
          priority = cleanPriority;
        } else if (cleanPriority === 'URGENT') {
          priority = 'HIGH';
        } else if (cleanPriority === 'NORMAL') {
          priority = 'MEDIUM';
        }

        // 7. Frequency Type normalization
        const freqTypeRaw =
          row['Frequency Type (DAYS/WEEKS/MONTHS/YEARS)'] ||
          row['Frequency Type'] ||
          row['Frequency'] ||
          row['Interval Unit'] ||
          row['Period'] ||
          row['Recurrence'] ||
          'DAYS';
        let frequencyType: 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS' = 'DAYS';
        const cleanFreq = String(freqTypeRaw).toUpperCase().trim();
        if (['DAYS', 'WEEKS', 'MONTHS', 'YEARS'].includes(cleanFreq)) {
          frequencyType = cleanFreq as any;
        } else if (cleanFreq === 'DAILY' || cleanFreq === 'DAY') {
          frequencyType = 'DAYS';
        } else if (cleanFreq === 'WEEKLY' || cleanFreq === 'WEEK') {
          frequencyType = 'WEEKS';
        } else if (cleanFreq === 'MONTHLY' || cleanFreq === 'MONTH') {
          frequencyType = 'MONTHS';
        } else if (cleanFreq.includes('QUARTER')) {
          frequencyType = 'MONTHS';
        } else if (cleanFreq.includes('HALF') || cleanFreq.includes('SEMI')) {
          frequencyType = 'MONTHS';
        } else if (cleanFreq === 'YEARLY' || cleanFreq === 'ANNUAL' || cleanFreq === 'YEAR') {
          frequencyType = 'YEARS';
        }

        let frequencyValue = Math.max(1, parseInt(String(row['Frequency Value'] || row['Value'] || row['Interval'] || row['Every'] || '1')) || 1);
        if (cleanFreq.includes('QUARTER')) {
          frequencyValue = 3;
        } else if (cleanFreq.includes('HALF') || cleanFreq.includes('SEMI')) {
          frequencyValue = 6;
        }

        // 8. Duration Hours
        const durationRaw = row['Estimated Duration (Hours)'] || row['Duration (Hours)'] || row['Duration'];
        let durationHours: number | null = null;
        if (durationRaw !== undefined && durationRaw !== null && String(durationRaw).trim() !== '') {
          const parsedDuration = parseFloat(String(durationRaw));
          if (!isNaN(parsedDuration) && parsedDuration >= 0) {
            durationHours = parsedDuration;
          }
        }

        // 9. Due Date Calculation (Mandatory & timezone aware)
        const rawDueDate =
          row['First Due Date (YYYY-MM-DD)'] ||
          row['First Due Date'] ||
          row['Starts on Date'] ||
          row['Next Due Date'] ||
          row['Start Date'];
        let nextDueDate: Date | undefined = undefined;

        if (rawDueDate) {
          let parsedDate: Date | null = null;
          if (typeof rawDueDate === 'number') {
            // Excel serial date format (days since 1900-01-01)
            parsedDate = new Date((rawDueDate - 25569) * 86400 * 1000);
          } else if (typeof rawDueDate === 'string' && rawDueDate.trim() !== '') {
            const d = new Date(rawDueDate.trim());
            if (!isNaN(d.getTime())) {
              parsedDate = d;
            }
          } else if (rawDueDate instanceof Date && !isNaN(rawDueDate.getTime())) {
            parsedDate = rawDueDate;
          }

          if (parsedDate && !isNaN(parsedDate.getTime())) {
            nextDueDate =
              (await this.calculateInitialNextDueDate(
                assetId,
                parsedDate.toISOString(),
                null,
              )) || parsedDate;
          }
        }

        // If no valid date provided, calculate standard first interval starting from today
        if (!nextDueDate) {
          const baseDate = new Date();
          const calculatedNext = this.dateService.calculateNextDueDate(
            baseDate,
            frequencyType,
            frequencyValue,
          );
          nextDueDate =
            (await this.calculateInitialNextDueDate(
              assetId,
              calculatedNext.toISOString(),
              null,
            )) || calculatedNext;
        }

        const newSchedule = await this.prisma.pMSchedule.create({
          data: {
            organizationId,
            name: String(name).trim(),
            description: row['Description'] ? String(row['Description']).trim() : null,
            woTitle: row['Work Order Title']
              ? String(row['Work Order Title']).trim()
              : String(name).trim(),
            woDescription: row['Work Order Description']
              ? String(row['Work Order Description']).trim()
              : (row['Description'] ? String(row['Description']).trim() : null),
            priority: priority as any,
            frequencyType: frequencyType as any,
            frequencyValue,
            assetId,
            assignedToId,
            categoryId,
            locationId,
            checklistId,
            teamId,
            durationHours: durationHours ? (durationHours as any) : null,
            nextDueDate,
            status: 'ACTIVE',
          },
        });
        createdCount++;
        createdIds.push(newSchedule.id);
      } catch (err: any) {
        errors.push(`Row ${index + 2}: ${err.message}`);
      }
    }

    if (createdCount === 0 && errors.length > 0) {
      throw new BadRequestException({
        message: `Failed to import PMs: All rows had errors`,
        errors,
        createdCount: 0,
        totalRows: data.length,
      });
    }

    return {
      success: true,
      totalRows: data.length,
      createdCount,
      errorCount: errors.length,
      errors,
      createdIds,
    };
  }

  async findAll(query?: any) {
    const {
      page,
      limit,
      search,
      status,
      priority,
      assetId,
      locationId,
      assignedToId,
      categoryId,
      sortBy,
      sortOrder,
      id,
      teamId,
      workers,
    } = query || {};

    // Always exclude soft-deleted records and ENFORCE tenant isolation
    const where: any = { 
      deletedAt: null,
      organizationId: TenancyContext.organizationId || '',
    };

    if (status)
      where.status = status.includes(',') ? { in: status.split(',') } : status;
    if (priority)
      where.priority = priority.includes(',')
        ? { in: priority.split(',') }
        : priority;
    if (assetId)
      where.assetId = assetId.includes(',')
        ? { in: assetId.split(',') }
        : assetId;
    if (assignedToId)
      where.assignedToId = assignedToId.includes(',')
        ? { in: assignedToId.split(',') }
        : assignedToId;
    if (categoryId)
      where.categoryId = categoryId.includes(',')
        ? { in: categoryId.split(',') }
        : categoryId;
    if (id) {
      where.id = id;
    }
    if (teamId) {
      where.teamId = teamId.includes(',') ? { in: teamId.split(',') } : teamId;
    }
    if (workers) {
      const workerIds = workers.split(',');
      where.additionalWorkers = {
        some: { id: { in: workerIds } },
      };
    }

    // Build AND conditions array — all filters that need OR logic go here
    const andConditions: any[] = [];

    // locationId: covers both PM.locationId and asset.locationId
    if (locationId) {
      const locationIds = locationId.includes(',')
        ? locationId.split(',')
        : [locationId];
      andConditions.push({
        OR: [
          { locationId: { in: locationIds } },
          { asset: { locationId: { in: locationIds } } },
        ],
      });
    }

    // search: OR across name, woTitle, asset name
    if (search) {
      andConditions.push({
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { woTitle: { contains: search, mode: 'insensitive' } },
          { asset: { name: { contains: search, mode: 'insensitive' } } },
        ],
      });
    }

    // Merge AND conditions — both locationId and search can coexist safely
    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    // Server-side sorting
    const direction = sortOrder === 'asc' ? 'asc' : 'desc';
    let orderBy: any = { createdAt: direction };
    if (sortBy === 'name') orderBy = { name: direction };
    else if (sortBy === 'woTitle') orderBy = { woTitle: direction };
    else if (sortBy === 'priority') orderBy = { priority: direction };
    else if (sortBy === 'nextDueDate') orderBy = { nextDueDate: direction };
    else if (sortBy === 'createdAt') orderBy = { createdAt: direction };

    if (!page || !limit) {
      const items = await this.prisma.pMSchedule.findMany({
        where,
        include: PM_INCLUDES,
        orderBy,
        take: 1000, // Vulnerability Fix: Limit unpaginated dumps to prevent DoS
      });
      return items;
    }

    const pageNum = parseInt(page as string, 10) || 1;
    let limitNum = parseInt(limit as string, 10) || 50;
    if (limitNum > 1000) limitNum = 1000; // Vulnerability Fix: Cap limit to prevent memory DoS
    const skip = (pageNum - 1) * limitNum;

    const [items, total] = await Promise.all([
      this.prisma.pMSchedule.findMany({
        where,
        include: PM_INCLUDES,
        skip,
        take: limitNum,
        orderBy,
      }),
      this.prisma.pMSchedule.count({ where }),
    ]);

    return {
      items,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    };
  }

  async findOne(id: string): Promise<PMScheduleWithRelations> {
    const organizationId = TenancyContext.organizationId || '';
    const schedule = await this.prisma.pMSchedule.findFirst({
      where: { id, deletedAt: null, organizationId }, // Vulnerability Fix: IDOR Prevention
      include: PM_INCLUDES,
    });
    if (!schedule) {
      throw new NotFoundException(`PM Schedule with ID ${id} not found`);
    }
    return schedule;
  }

  async update(
    id: string,
    updatePMScheduleDto: UpdatePMScheduleDto,
  ): Promise<PMSchedule> {
    const {
      plannedParts,
      plannedTasks,
      inactivePeriods,
      createNow,
      assets,
      tasks,
      dueDateChangeReason,
      ...rest
    } = updatePMScheduleDto as any;

    const cleanRest: any = { ...rest };
    if (cleanRest.assignedToId === '') cleanRest.assignedToId = null;
    if (cleanRest.categoryId === '') cleanRest.categoryId = null;
    if (cleanRest.checklistId === '') cleanRest.checklistId = null;
    if (cleanRest.teamId === '') cleanRest.teamId = null;
    if (cleanRest.meterId === '') cleanRest.meterId = null;
    if (cleanRest.locationId === '') cleanRest.locationId = null;
    if (cleanRest.lastGenerated) {
      const parsed = new Date(cleanRest.lastGenerated);
      cleanRest.lastGenerated = isNaN(parsed.getTime()) ? null : parsed;
    } else if (cleanRest.lastGenerated === '' || cleanRest.lastGenerated === null) {
      cleanRest.lastGenerated = null;
    }
    if (cleanRest.nextDueDate === '') {
      cleanRest.nextDueDate = null;
    }

    const additionalWorkersId = cleanRest.additionalWorkers;
    delete cleanRest.additionalWorkers;

    // Vulnerability Fix: IDOR Prevention - verify ownership before updating
    const existing = await this.findOne(id);
    const organizationId = TenancyContext.organizationId || '';

    if (cleanRest.endDate !== undefined) {
      const endAssetId = cleanRest.assetId || existing?.assetId;
      cleanRest.endDate = this.endOfPickedDay(
        cleanRest.endDate,
        endAssetId ? await this.assetTimezone(endAssetId) : scheduleTimezone({}),
      );
    }

    // Robust ID Resolution: Ensure assignedToId maps to a valid UserOrganization ID in this org
    if (cleanRest.assignedToId) {
      const userOrg = await this.prisma.userOrganization.findFirst({
        where: {
          organizationId,
          OR: [
            { id: cleanRest.assignedToId },
            { userId: cleanRest.assignedToId },
          ],
        },
        select: { id: true },
      });
      if (userOrg) {
        cleanRest.assignedToId = userOrg.id;
      }
    }

    // Robust ID Resolution: Ensure additionalWorkers map to valid UserOrganization IDs in this org
    let resolvedWorkerIds: string[] = [];
    if (additionalWorkersId !== undefined) {
      const rawWorkerIds = (
        Array.isArray(additionalWorkersId)
          ? additionalWorkersId
          : typeof additionalWorkersId === 'string' && additionalWorkersId.trim()
          ? additionalWorkersId.split(',').map((s: string) => s.trim()).filter(Boolean)
          : additionalWorkersId ? [additionalWorkersId] : []
      ).map((item: any) => (typeof item === 'object' && item?.id ? item.id : item)).filter(Boolean);

      if (rawWorkerIds.length > 0) {
        const userOrgs = await this.prisma.userOrganization.findMany({
          where: {
            organizationId,
            OR: [
              { id: { in: rawWorkerIds } },
              { userId: { in: rawWorkerIds } },
            ],
          },
          select: { id: true },
        });
        resolvedWorkerIds = userOrgs.map((uo) => uo.id);
      }
    }

    if (tasks !== undefined || cleanRest.checklistId !== undefined) {
      const resolvedChecklistId = await this.resolveChecklist(
        cleanRest.checklistId !== undefined ? cleanRest.checklistId : existing?.checklistId,
        tasks,
        plannedTasks,
        cleanRest.name || existing?.name || 'PM Schedule',
        organizationId,
      );
      if (resolvedChecklistId) {
        cleanRest.checklistId = resolvedChecklistId;
      } else if (cleanRest.checklistId === null || (tasks && tasks.length === 0 && !cleanRest.checklistId)) {
        cleanRest.checklistId = null;
      }
    }

    if (cleanRest.nextDueDate) {
      const dueAssetId = cleanRest.assetId || existing?.assetId;
      const dueTimezone = dueAssetId
        ? await this.assetTimezone(dueAssetId)
        : scheduleTimezone({});
      const incomingDateKey = pickedDateKey(cleanRest.nextDueDate, dueTimezone);
      const existingDateKey = existing?.nextDueDate
        ? localDateKey(existing.nextDueDate, dueTimezone)
        : null;

      if (existingDateKey && incomingDateKey !== existingDateKey) {
        if (!dueDateChangeReason || !String(dueDateChangeReason).trim()) {
          throw new BadRequestException(
            'A reason is mandatory when rescheduling a PM due date.',
          );
        }

        await this.prisma.auditLog.create({
          data: {
            action: 'RESCHEDULE_PM',
            model: 'PMSchedule',
            entityId: id,
            userId: TenancyContext.userId || null,
            organizationId,
            oldData: {
              nextDueDate: existing.nextDueDate,
            },
            newData: {
              nextDueDate: cleanRest.nextDueDate,
              reason: String(dueDateChangeReason).trim(),
            },
          },
        }).catch(() => {});
      }

      if (dueAssetId) {
        const fields = await this.initialDueFields(
          dueAssetId,
          cleanRest.nextDueDate,
          cleanRest.dueDateTime || existing?.dueDateTime,
        );
        if (fields.nextDueDate) {
          cleanRest.nextDueDate = fields.nextDueDate;
          cleanRest.anchorDay = fields.anchorDay;
        }
      }
    }

    // Only the time of day changed: keep the same next day, at the new time.
    if (
      !cleanRest.nextDueDate &&
      cleanRest.dueDateTime &&
      cleanRest.dueDateTime !== existing?.dueDateTime &&
      existing?.nextDueDate
    ) {
      const tz = await this.assetTimezone(cleanRest.assetId || existing.assetId);
      cleanRest.nextDueDate = atLocalTime(
        localDateKey(existing.nextDueDate, tz),
        cleanRest.dueDateTime,
        tz,
      );
    }

    // Meter rule changed (meter, trigger, value, or switched to a meter PM):
    // work out the reading that fires it again, or it would keep the old target
    // (or none at all, so it would never fire).
    const changed = (key: string, a: any, b: any) =>
      cleanRest[key] !== undefined && String(a ?? '') !== String(b ?? '');
    const finalFrequencyType = cleanRest.frequencyType ?? existing?.frequencyType;
    const finalMeterId =
      cleanRest.meterId !== undefined ? cleanRest.meterId : existing?.meterId;
    const meterRuleChanged =
      changed('meterId', cleanRest.meterId, existing?.meterId) ||
      changed('meterTriggerType', cleanRest.meterTriggerType, existing?.meterTriggerType) ||
      (cleanRest.meterInterval !== undefined &&
        Number(cleanRest.meterInterval) !== Number(existing?.meterInterval ?? NaN)) ||
      changed('frequencyType', cleanRest.frequencyType, existing?.frequencyType) ||
      ((existing as any)?.nextMeterReading == null && !!finalMeterId);
    if (
      meterRuleChanged &&
      finalMeterId &&
      (finalFrequencyType === 'METER' || finalFrequencyType === 'HYBRID')
    ) {
      const meter = await this.prisma.meter.findFirst({
        where: { id: finalMeterId, organizationId, deletedAt: null },
        select: { currentValue: true },
      });
      if (!meter) {
        throw new BadRequestException('The selected meter was not found.');
      }
      cleanRest.lastMeterReading = meter.currentValue || 0;
      cleanRest.nextMeterReading = initialNextMeterReading(
        cleanRest.meterTriggerType ?? existing?.meterTriggerType,
        cleanRest.meterInterval ?? existing?.meterInterval,
        meter.currentValue,
      );
    }

    // Handle nested updates for parts and tasks
    if (plannedParts) {
      await this.prisma.pMSchedulePlannedPart.deleteMany({
        where: { pmScheduleId: id },
      });
    }
    if (plannedTasks) {
      await this.prisma.pMScheduleTask.deleteMany({
        where: { pmScheduleId: id },
      });
    }

    const updatedSchedule = await this.prisma.pMSchedule.update({
      where: { id },
      data: {
        ...cleanRest,
        additionalWorkers: additionalWorkersId !== undefined
          ? {
              set: resolvedWorkerIds.map((wid) => ({ id: wid })),
            }
          : undefined,
        plannedParts: plannedParts
          ? {
              create: plannedParts
                .filter((p) => p.partId && p.partId.trim() !== '')
                .map((p) => ({
                  partId: p.partId,
                  quantity: Math.max(0, Number(p.quantity) || 0), // Vulnerability Fix: Prevent negative quantities
                  organizationId,
                })),
            }
          : undefined,
        plannedTasks: plannedTasks
          ? {
              create: plannedTasks.map((t, i) => ({
                task: t.task,
                order: i,
                organizationId,
              })),
            }
          : undefined,
      },
      include: PM_INCLUDES,
    });

    if (cleanRest.assignedToId !== undefined || additionalWorkersId !== undefined) {
      const openWOs = await this.prisma.workOrder.findMany({
        where: {
          pmScheduleId: id,
          organizationId,
          status: { in: ['OPEN', 'IN_PROGRESS', 'ON_HOLD'] },
        },
        select: { id: true },
      });

      if (openWOs.length > 0) {
        const woIds = openWOs.map((w) => w.id);
        if (cleanRest.assignedToId !== undefined) {
          await this.prisma.workOrder.updateMany({
            where: {
              id: { in: woIds },
              organizationId,
            },
            data: {
              assignedToId: cleanRest.assignedToId,
            },
          });
        }

        if (additionalWorkersId !== undefined) {
          for (const woId of woIds) {
            await this.prisma.workOrderTechnician.deleteMany({
              where: { workOrderId: woId },
            });
            if (resolvedWorkerIds.length > 0) {
              await this.prisma.workOrderTechnician.createMany({
                data: resolvedWorkerIds.map((wid: string) => ({
                  workOrderId: woId,
                  userId: wid,
                })),
                skipDuplicates: true,
              });
            }
          }
        }
      }
    }

    return updatedSchedule;
  }

  async remove(id: string) {
    const organizationId = TenancyContext.organizationId || '';
    await this.prisma.pMSchedule.updateMany({ // Vulnerability Fix: updateMany to enforce organizationId
      where: { id, organizationId },
      data: {
        deletedAt: new Date(),
        isActive: false,
        status: 'PAUSED',
      },
    });
    return { message: 'PM Schedule deleted successfully' };
  }

  async bulkRemove(ids: string[]) {
    // Vulnerability Fix: Bound DoS arrays
    if (ids.length > 500) {
      throw new BadRequestException('Cannot bulk remove more than 500 schedules at once.');
    }
    const organizationId = TenancyContext.organizationId || '';
    const result = await this.prisma.pMSchedule.updateMany({
      where: { id: { in: ids }, organizationId }, // Vulnerability Fix: IDOR Prevention
      data: { deletedAt: new Date(), isActive: false },
    });
    return { message: `${result.count} PM Schedules deleted successfully` };
  }

  async addAttachment(pmScheduleId: string, file: Express.Multer.File) {
    const pm = await this.findOne(pmScheduleId);
    let userOrgId = TenancyContext.tryGetUserOrgId();
    const organizationId = TenancyContext.organizationId || '';
    if (!userOrgId || userOrgId === 'SYSTEM_API' || userOrgId === 'SYSTEM') {
      const fallback = await this.prisma.userOrganization.findFirst({
        where: { organizationId },
      });
      userOrgId = fallback?.id || '';
    }

    const fileRecord = await this.prisma.pMScheduleFile.create({
      data: {
        organizationId,
        pmScheduleId,
        filename: file.originalname,
        url: `/files/serve/${file.filename}`,
        mimeType: file.mimetype,
        size: file.size,
        uploadedById: userOrgId || '',
      },
    });

    // Mirror the file to the most recent open Work Order to resolve immediate-creation race conditions
    const recentWO = await this.prisma.workOrder.findFirst({
      where: { pmScheduleId, status: { in: ['OPEN'] } },
      orderBy: { createdAt: 'desc' },
    });

    if (recentWO) {
      await this.prisma.workOrderFile.create({
        data: {
          organizationId,
          workOrderId: recentWO.id,
          filename: file.originalname,
          url: `/files/serve/${file.filename}`,
          mimeType: file.mimetype,
          size: file.size,
          uploadedById: userOrgId || '',
        },
      });
    }

    return fileRecord;
  }

  async removeAttachment(pmScheduleId: string, fileId: string) {
    const organizationId = TenancyContext.organizationId || '';
    const file = await this.prisma.pMScheduleFile.findFirst({
      where: { id: fileId, pmScheduleId, organizationId }, // Vulnerability Fix: IDOR Prevention
    });
    if (!file) {
      throw new NotFoundException('Attachment not found on this PM Strategy');
    }
    await this.prisma.pMScheduleFile.delete({ where: { id: fileId } });
    return { message: 'Attachment removed' };
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async processSchedules() {
    try {
      await this.processDueSchedules();
      await this.processMeterSchedules();
    } catch (err) {
      this.logger.warn('Skipping scheduled PM background check: DB is currently unreachable');
    }
  }

  async withRetry<T>(operation: () => Promise<T>, maxRetries = 3): Promise<T> {
    let attempt = 0;
    while (attempt < maxRetries) {
      try {
        return await operation();
      } catch (error: any) {
        attempt++;
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          ['P2028', 'P2034'].includes(error.code) &&
          attempt < maxRetries
        ) {
          const backoff = Math.pow(2, attempt) * 100;
          this.logger.warn(
            `Transaction failed (attempt ${attempt}), retrying in ${backoff}ms...`,
          );
          await new Promise((resolve) => setTimeout(resolve, backoff));
        } else {
          throw error;
        }
      }
    }
    throw new Error('Transaction failed after maximum retries');
  }

  async processDueSchedules() {
    this.logger.log('Checking for due Time-based PM schedules...');
    const now = this.dateService.now();
    let processed = 0;
    let hasMore = true;
    // Soonest first, a page at a time, so every PM is looked at each minute
    // (not just the first few hundred), with a time limit so runs never pile up.
    const deadline = Date.now() + 45_000;
    let cursor: string | undefined;
    const maxAdvanceWindow = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

    while (hasMore && Date.now() < deadline) {
      const activeSchedules = await this.prisma.pMSchedule.findMany({
        where: {
          isActive: true,
          status: 'ACTIVE',
          deletedAt: null,
          frequencyType: { in: ['DAYS', 'WEEKS', 'MONTHS', 'YEARS', 'HYBRID'] },
          nextDueDate: { lte: maxAdvanceWindow },
          organization: { deletedAt: null },
          asset: {
            deletedAt: null,
            status: { notIn: ['DISPOSED' as any, 'DECOMMISSIONED' as any] },
          },
        },
        orderBy: [{ nextDueDate: 'asc' }, { id: 'asc' }],
        take: 200,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: {
          id: true,
          nextDueDate: true,
          advanceNoticeDays: true,
          frequencyType: true,
          frequencyValue: true,
          hybridTimeUnit: true,
        },
      });

      if (activeSchedules.length < 200) hasMore = false;
      cursor = activeSchedules[activeSchedules.length - 1]?.id;

      for (const schedule of activeSchedules) {
        const rule = calendarRule(schedule);
        if (!rule || !schedule.nextDueDate) continue;
        const cutoff = addDaysMs(
          now,
          effectiveAdvanceDays(schedule.advanceNoticeDays, rule),
        );
        if (new Date(schedule.nextDueDate) > cutoff) continue;

        try {
          const generated = await this.withRetry(() =>
            this.prisma.$transaction((tx) =>
              this.advanceTimeSchedule(schedule.id, now, tx),
            ),
          );
          if (generated) processed++;
        } catch (error: any) {
          this.logger.error(
            `Failed to generate WO for PM Schedule ${schedule.id}: ${error.message}`,
          );
        }
      }
    }
    return processed;
  }

  /**
   * Handles one calendar PM whose next occurrence is inside its notice window.
   * Returns true when a work order was created.
   *
   * - Only one open work order per PM: while the last one is still open, an
   *   upcoming occurrence waits; an occurrence whose date has already passed is
   *   counted as missed and the PM moves on to its next date.
   * - A PM that fell several cycles behind (server down, asset back from repair)
   *   gets one work order for the latest cycle, not one per missed cycle.
   */
  private async advanceTimeSchedule(
    scheduleId: string,
    now: Date,
    tx: any,
  ): Promise<boolean> {
    // Row lock so two servers can't generate the same occurrence.
    try {
      await tx.$queryRaw`SELECT id FROM "PMSchedule" WHERE id = ${scheduleId} FOR UPDATE`;
    } catch (e) {
      // Fallback for mock environments
    }

    const s = await tx.pMSchedule.findUnique({
      where: { id: scheduleId },
      include: {
        asset: { include: { location: true } },
        assignedTo: { include: { shift: true } },
        meter: true,
        plannedParts: { include: { part: true } },
        plannedTasks: true,
        additionalWorkers: true,
        files: true,
        inactivePeriods: true,
      },
    });
    if (!s || s.deletedAt || !s.isActive || s.status !== 'ACTIVE' || !s.nextDueDate) {
      return false;
    }
    const rule = calendarRule(s);
    if (!rule) return false;

    const tz = scheduleTimezone(s);
    const due = new Date(s.nextDueDate);
    if (due > addDaysMs(now, effectiveAdvanceDays(s.advanceNoticeDays, rule))) {
      return false;
    }

    const endDate = s.endDate ? new Date(s.endDate) : null;
    const step = (from: Date) =>
      nextOccurrence(from, rule, tz, s.dueDateTime, s.anchorDay);
    const save = async (nextDue: Date, extra: Record<string, any> = {}) => {
      const finished = Boolean(endDate && nextDue > endDate);
      await tx.pMSchedule.update({
        where: { id: s.id },
        data: {
          nextDueDate: nextDue,
          ...extra,
          ...(finished ? { status: 'PAUSED', isActive: false } : {}),
        },
      });
    };

    if (endDate && due > endDate) {
      await tx.pMSchedule.update({
        where: { id: s.id },
        data: { status: 'PAUSED', isActive: false },
      });
      return false;
    }

    // Catch up: work on the latest occurrence that is already due.
    const { occurrence, skipped } = latestDueOccurrence(
      due,
      now,
      rule,
      tz,
      s.dueDateTime,
      s.anchorDay,
    );

    // Seasonal PMs: an occurrence outside the season is skipped, not generated.
    if (s.isSeasonal && !inSeason(localMonth(occurrence, tz), s.startMonth, s.endMonth)) {
      await save(step(occurrence));
      return false;
    }

    // Pause periods (e.g. plant shutdown): an occurrence inside one is skipped.
    const day = localDateKey(occurrence, tz);
    const paused = ((s as any).inactivePeriods || []).some((p: any) => {
      const from = pickedDateKey(new Date(p.startDate).toISOString(), tz);
      const to = pickedDateKey(new Date(p.endDate).toISOString(), tz);
      return from && to && day >= from && day <= to;
    });
    if (paused) {
      await save(step(occurrence));
      return false;
    }

    const existingOpen = await tx.workOrder.findFirst({
      where: {
        pmScheduleId: s.id,
        deletedAt: null,
        status: { in: ['OPEN', 'IN_PROGRESS', 'ON_HOLD', 'PENDING_APPROVAL'] },
      },
      select: { id: true },
    });
    if (existingOpen) {
      // Floating PMs re-plan from the day the open job is finished, so they just wait.
      if (due > now || s.isFloating) return false; // upcoming: wait for the open one to close
      const missed = firstOccurrenceAfter(due, now, rule, tz, s.dueDateTime, s.anchorDay);
      await save(missed.occurrence, {
        overdueCount: { increment: missed.skipped },
      });
      return false;
    }

    const workDays = (s as any).assignedTo?.shift?.workDays;
    const woDue = onWorkingDay(occurrence, tz, workDays);
    const created = await this.generateWorkOrder({ ...s, nextDueDate: woDue }, tx);

    // Floating PMs get a provisional next date from this; finishing the job resets it.
    const base = occurrence;
    // Hybrid ("whichever comes first"): a calendar-triggered service also
    // restarts the meter count from the current reading.
    const meterReset: Record<string, any> = {};
    const trigger = String(s.meterTriggerType || 'INTERVAL');
    if (
      created &&
      s.frequencyType === 'HYBRID' &&
      (s as any).meter &&
      (trigger === 'INTERVAL' || trigger === 'RELATIVE' || trigger.includes('INCREASES_BY'))
    ) {
      const current = new Prisma.Decimal((s as any).meter.currentValue || 0);
      const interval = Math.max(1, Number(s.meterInterval) || 1);
      meterReset.lastMeterReading = current;
      meterReset.nextMeterReading = current.plus(new Prisma.Decimal(interval));
    }

    await save(step(base), {
      lastGenerated: now,
      ...meterReset,
      ...(skipped > 0 ? { overdueCount: { increment: skipped } } : {}),
    });
    return Boolean(created);
  }

  async processMeterSchedules() {
    this.logger.log('Checking for due Meter-based PM schedules...');
    let processed = 0;
    let hasMore = true;
    const deadline = Date.now() + 45_000;
    let cursor: string | undefined;

    while (hasMore && Date.now() < deadline) {
      const meterSchedules = await this.prisma.pMSchedule.findMany({
        where: {
          isActive: true,
          status: 'ACTIVE',
          deletedAt: null,
          frequencyType: { in: ['METER', 'HYBRID'] },
          meterId: { not: null },
          nextMeterReading: { not: null },
          organization: { deletedAt: null },
          asset: {
            deletedAt: null,
            status: { notIn: ['DISPOSED' as any, 'DECOMMISSIONED' as any] },
          },
        },
        orderBy: { id: 'asc' },
        take: 200,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        include: {
          meter: true,
          plannedParts: { include: { part: true } },
          plannedTasks: true,
          additionalWorkers: true,
          files: true,
          team: true,
          asset: { include: { location: true } },
          assignedTo: { include: { shift: true } },
        },
      });

      if (meterSchedules.length < 200) hasMore = false;
      cursor = meterSchedules[meterSchedules.length - 1]?.id;

      for (const schedule of meterSchedules) {
        const meterObj = (schedule as any).meter;
        if (!meterObj || schedule.nextMeterReading === null) continue;

        const currentValue = new Prisma.Decimal(meterObj.currentValue || 0);
        const nextMeterReading = schedule.nextMeterReading
          ? new Prisma.Decimal(schedule.nextMeterReading)
          : null;

        const outerTrigger = String(schedule.meterTriggerType || 'INTERVAL');
        const meterDue = nextMeterReading
          ? outerTrigger.includes('FALLS_BELOW')
            ? currentValue.lte(nextMeterReading)
            : currentValue.gte(nextMeterReading)
          : false;
        if (meterDue) {
          try {
            await this.withRetry(async () => {
              await this.prisma.$transaction(async (tx) => {
                // 1. Pessimistic Row Locking
                try {
                  await tx.$queryRaw`SELECT id FROM "PMSchedule" WHERE id = ${schedule.id} FOR UPDATE`;
                } catch (e) {
                  // Fallback for mock environments
                }

                // 2. Fetch fresh schedule inside locked transaction
                const freshSchedule = await tx.pMSchedule.findUnique({
                  where: { id: schedule.id },
                  include: {
                    meter: true,
                    asset: { include: { location: true } },
                    assignedTo: { include: { shift: true } },
                    plannedParts: { include: { part: true } },
                    additionalWorkers: true,
                    files: true,
                  },
                });

                if (
                  !freshSchedule ||
                  !freshSchedule.isActive ||
                  freshSchedule.status !== 'ACTIVE'
                ) {
                  return;
                }

                const freshMeter = (freshSchedule as any).meter;
                if (!freshMeter || freshSchedule.nextMeterReading === null)
                  return;

                const freshCurrentValue = new Prisma.Decimal(
                  freshMeter.currentValue || 0,
                );
                const freshNextMeterReading = freshSchedule.nextMeterReading
                  ? new Prisma.Decimal(freshSchedule.nextMeterReading)
                  : null;

                const triggerType =
                  freshSchedule.meterTriggerType || 'INTERVAL';

                let shouldTrigger = false;
                if (triggerType.includes('FALLS_BELOW')) {
                  if (
                    freshNextMeterReading &&
                    freshCurrentValue.lte(freshNextMeterReading)
                  ) {
                    shouldTrigger = true;
                  }
                } else {
                  if (
                    freshNextMeterReading &&
                    freshCurrentValue.gte(freshNextMeterReading)
                  ) {
                    shouldTrigger = true;
                  }
                }

                if (!shouldTrigger) {
                  return;
                }

                const created = await this.generateWorkOrder(freshSchedule, tx, {
                  meterTriggered: true,
                });
                // The last meter work order is still open: keep this reading due
                // so the service is raised as soon as that one is closed.
                if (!created) return;

                let nextReading: Prisma.Decimal | null = freshNextMeterReading;

                if (
                  triggerType.includes('INCREASES_BY') ||
                  triggerType === 'INTERVAL' ||
                  triggerType === 'RELATIVE'
                ) {
                  let interval = Number(freshSchedule.meterInterval) || 1;
                  if (interval <= 0) interval = 1; // Vulnerability Fix: Prevent zero-interval infinite WO generation DoS
                  nextReading = freshCurrentValue.plus(
                    new Prisma.Decimal(interval),
                  );
                }

                let isActive: boolean = freshSchedule.isActive;
                if (
                  triggerType.includes('ONE_TIME') ||
                  triggerType.includes('ONETIME') ||
                  triggerType === 'THRESHOLD'
                ) {
                  isActive = false;
                  nextReading = null;
                }

                // Hybrid ("whichever comes first"): a meter-triggered service also
                // restarts the calendar side from today.
                let hybridNextDue: Date | undefined;
                const hybridRule =
                  freshSchedule.frequencyType === 'HYBRID'
                    ? calendarRule(freshSchedule)
                    : null;
                if (hybridRule) {
                  const tz = scheduleTimezone(freshSchedule as any);
                  const today = atLocalTime(
                    localDateKey(this.dateService.now(), tz),
                    freshSchedule.dueDateTime,
                    tz,
                  );
                  hybridNextDue = nextOccurrence(
                    today,
                    hybridRule,
                    tz,
                    freshSchedule.dueDateTime,
                    freshSchedule.anchorDay,
                  );
                }

                await tx.pMSchedule.update({
                  where: { id: freshSchedule.id },
                  data: {
                    lastGenerated: this.dateService.now(),
                    lastMeterReading: freshMeter.currentValue,
                    nextMeterReading: nextReading,
                    isActive,
                    ...(hybridNextDue ? { nextDueDate: hybridNextDue } : {}),
                  },
                });
              });
            });
            processed++;
          } catch (error: any) {
            this.logger.error(
              `Failed to generate meter WO for PM Schedule ${schedule.id}: ${error.message}`,
            );
          }
        }
      }
    }
    return processed;
  }

  /**
   * Due date of a job card raised by a meter reading: the PM's "due N hours /
   * days / weeks after" setting, or else the PM's time of day (location time),
   * today if still ahead, otherwise tomorrow. Never a time already past.
   */
  private meterJobDueDate(schedule: any): Date {
    const now = this.dateService.now();
    const offset = Math.max(0, Math.floor(Number(schedule.meterWODueValue) || 0));
    if (offset > 0) {
      const unit = String(schedule.meterWODueUnit || 'DAYS').toUpperCase();
      if (unit === 'HOURS') return new Date(now.getTime() + offset * 3600_000);
      return addDaysMs(now, unit === 'WEEKS' ? offset * 7 : offset);
    }
    const tz = scheduleTimezone(schedule);
    const today = atLocalTime(localDateKey(now, tz), schedule.dueDateTime, tz);
    return today > now
      ? today
      : nextOccurrence(today, { unit: 'DAYS', value: 1 }, tz, schedule.dueDateTime);
  }

  private async generateWorkOrder(
    schedule: any,
    tx: any = this.prisma,
    opts: { meterTriggered?: boolean } = {},
  ) {
    const existingOpen = await tx.workOrder.findFirst({
      where: {
        pmScheduleId: schedule.id,
        deletedAt: null,
        status: { in: ['OPEN', 'IN_PROGRESS', 'ON_HOLD', 'PENDING_APPROVAL'] },
      },
    });

    if (existingOpen) {
      this.logger.warn(
        `Skipping Work Order generation for PM Schedule ${schedule.id} because Work Order ${existingOpen.workOrderNo || existingOpen.id} is still open.`,
      );
      return null;
    }

    // Calendar work is due on its PM date; meter work (and a hybrid PM fired
    // by its meter) is due counted from now, not on the calendar date.
    const dueDate: Date =
      opts.meterTriggered || schedule.frequencyType === 'METER' || !schedule.nextDueDate
        ? this.meterJobDueDate(schedule)
        : new Date(schedule.nextDueDate);

    let finalDescription =
      schedule.woDescription ||
      schedule.description ||
      'Auto-generated Preventive Maintenance';

    if (schedule.plannedTasks?.length) {
      finalDescription +=
        '\n\nPlanned Tasks:\n' +
        schedule.plannedTasks
          .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
          .map((t: any, i: number) => `${i + 1}. ${t.task}`)
          .join('\n');
    }

    // Ensure relational data is fully loaded if omitted on incoming schedule
    let plannedParts = schedule.plannedParts;
    if ((!plannedParts || plannedParts.length === 0) && schedule.id) {
      plannedParts = await tx.pMSchedulePlannedPart.findMany({
        where: { pmScheduleId: schedule.id },
        include: { part: true },
      });
    }

    let additionalWorkers = schedule.additionalWorkers;
    if ((!additionalWorkers || additionalWorkers.length === 0) && schedule.id) {
      const pmWithWorkers = await tx.pMSchedule.findUnique({
        where: { id: schedule.id },
        include: { additionalWorkers: true },
      });
      additionalWorkers = pmWithWorkers?.additionalWorkers;
    }

    let files = schedule.files;
    if ((!files || files.length === 0) && schedule.id) {
      const pmWithFiles = await tx.pMSchedule.findUnique({
        where: { id: schedule.id },
        include: { files: true },
      });
      files = pmWithFiles?.files;
    }

    const scheduleToolIds: string[] = Array.isArray(schedule.requiredToolIds)
      ? schedule.requiredToolIds
      : [];
    let resolvedTools: any[] = [];
    if (scheduleToolIds.length > 0 && schedule.organizationId) {
      try {
        const toolsSetting = await tx.setting.findFirst({
          where: {
            organizationId: schedule.organizationId,
            key: 'wo.specialToolsCatalog',
          },
        });
        if (toolsSetting?.value) {
          const catalog = JSON.parse(toolsSetting.value);
          if (Array.isArray(catalog)) {
            resolvedTools = catalog.filter((t: any) =>
              scheduleToolIds.includes(t.id),
            );
          }
        }
      } catch {
        // Ignore malformed catalog JSON
      }
    }

    const workOrderNo = await nextWorkOrderNo(tx, schedule.organizationId);
    const workOrder = await tx.workOrder.create({
      data: {
        workOrderNo,
        title: schedule.woTitle || `[PM] ${schedule.name}`,
        description: finalDescription,
        priority: schedule.woPriority || schedule.priority || 'MEDIUM',
        maintenanceType: 'PREVENTIVE',
        startDate: new Date(),
        dueDate: dueDate,
        customFields: {
          originalDueDate: dueDate ? new Date(dueDate).toISOString() : null,
          ...(scheduleToolIds.length > 0
            ? {
                requiredToolIds: scheduleToolIds,
                requiredTools: resolvedTools,
              }
            : {}),
        },
        assetId: schedule.assetId,
        locationId: schedule.asset?.locationId || null,
        organizationId: schedule.organizationId,
        assignedToId: schedule.assignedToId || null,
        assignedTeamId: schedule.teamId || null,
        categoryId: schedule.categoryId || null,
        checklistId: schedule.checklistId || null,
        requiresLOTO: Boolean(
          schedule.requiresLOTO || schedule.asset?.requiresLOTO,
        ),
        signatureRequired: Boolean(schedule.requiresSignature),
        // The PM's "Est. Time (Hrs)" becomes the job card's estimate (scheduler load, planning)
        ...(Number(schedule.durationHours) > 0
          ? { estimatedHours: Number(schedule.durationHours) }
          : {}),
        status: 'OPEN',
        technicians: additionalWorkers?.length
          ? {
              create: additionalWorkers.map((w: any) => ({
                userId: w.id,
              })),
            }
          : undefined,
        plannedParts: plannedParts?.length
          ? {
              create: Array.from(
                new Map(
                  plannedParts
                    .filter((p: any) => p.partId)
                    .map((p: any) => [
                      p.partId,
                      {
                        partId: p.partId,
                        quantity: Math.max(1, Number(p.quantity) || 1),
                        organizationId: schedule.organizationId,
                        status: 'PLANNED',
                      },
                    ]),
                ).values(),
              ),
            }
          : undefined,
        files: files?.length
          ? {
              create: files.map((f: any) => ({
                filename: f.filename,
                url: f.url,
                mimeType: f.mimeType,
                size: f.size,
                uploadedById: f.uploadedById,
                organizationId: schedule.organizationId,
              })),
            }
          : undefined,
        pmScheduleId: schedule.id,
      },
    });

    try {
      this.eventEmitter.emit(AppEvents.WORKORDER_CREATED, {
        id: workOrder.id,
        userId: null, // PM Schedule is an automated protocol generation, not manually initiated by technician
        organizationId: workOrder.organizationId,
        title: workOrder.title,
        workOrderNo: workOrder.workOrderNo,
        assignedToId: workOrder.assignedToId,
      });
      void this.alertPmJobCard(
        workOrder,
        (additionalWorkers || []).map((w: any) => w.id),
      );
    } catch (e: any) {
      this.logger.error(
        `Failed to emit notification for PM generated WO: ${e.message}`,
      );
    }

    return workOrder;
  }

  /**
   * Who hears about a new PM job card: the lead and every qualified technician
   * on it. If nobody is on it, the people who can assign jobs are told instead,
   * so an unassigned PM job card is never silent.
   */
  private async alertPmJobCard(workOrder: any, technicianIds: string[]) {
    try {
      const people = Array.from(
        new Set([workOrder.assignedToId, ...technicianIds].filter(Boolean)),
      ) as string[];
      if (people.length > 0) {
        for (const id of people) {
          await this.notificationsService
            .notifyAssignment({ ...workOrder, assignedToId: id })
            .catch((e: any) => this.logger.error(`PM alert failed: ${e.message}`));
        }
        return;
      }
      const canAssign = ['work-orders.assign'];
      const planners = await this.prisma.userOrganization.findMany({
        where: {
          organizationId: workOrder.organizationId,
          OR: [
            // Owners and admins hold every right by role name, not by a list
            {
              role: {
                name: {
                  in: ['OWNER', 'ADMIN', 'ADMINISTRATOR'],
                  mode: 'insensitive',
                },
              },
            },
            { role: { permissions: { some: { key: { in: canAssign } } } } },
            { customPermissions: { some: { key: { in: canAssign } } } },
          ],
        },
        select: { id: true },
        take: 20,
      });
      const ref = workOrder.workOrderNo || String(workOrder.id).substring(0, 8);
      for (const p of planners) {
        await this.notificationsService
          .create({
            type: 'WORK_ORDER_ASSIGNED',
            title: 'PM job card needs a technician',
            content: `PM job card #${ref}: "${workOrder.title}" was created with nobody assigned. Please assign it.`,
            userId: p.id,
            organizationId: workOrder.organizationId,
            metaData: { workOrderId: workOrder.id },
          })
          .catch((e: any) => this.logger.error(`PM alert failed: ${e.message}`));
      }
    } catch (e: any) {
      this.logger.error(`PM alert failed for job card ${workOrder.id}: ${e.message}`);
    }
  }

  private async calculateInitialNextDueDate(
    assetId: string,
    startDateStr?: string | null,
    dueDateTimeStr?: string | null,
  ): Promise<Date | undefined> {
    if (!startDateStr) return undefined;
    const timezone = await this.assetTimezone(assetId);
    const key = pickedDateKey(startDateStr, timezone);
    if (!key) return undefined;
    return atLocalTime(key, dueDateTimeStr, timezone);
  }

  /** Last minute of the picked end day, on the location's clock. */
  private endOfPickedDay(input: any, timezone: string): Date | null {
    if (input === null || input === undefined || input === '') return null;
    const key = pickedDateKey(input instanceof Date ? input.toISOString() : String(input), timezone);
    if (!key) return null;
    return new Date(atLocalTime(key, '11:59 PM', timezone).getTime() + 59_999);
  }

  private async assetTimezone(assetId: string): Promise<string> {
    const asset = await this.prisma.asset.findUnique({
      where: { id: assetId },
      include: { location: true },
    });
    return scheduleTimezone({ asset } as any);
  }

  /** nextDueDate plus the day of the month that monthly/yearly PMs keep. */
  private async initialDueFields(
    assetId: string,
    startDateStr?: string | null,
    dueDateTimeStr?: string | null,
  ): Promise<{ nextDueDate?: Date; anchorDay?: number }> {
    const nextDueDate = await this.calculateInitialNextDueDate(
      assetId,
      startDateStr,
      dueDateTimeStr,
    );
    if (!nextDueDate) return {};
    const timezone = await this.assetTimezone(assetId);
    return { nextDueDate, anchorDay: anchorDayOf(nextDueDate, timezone) };
  }

  async mergeSchedules(dto: {
    scheduleIds: string[];
    targetDate: string;
    assignedToId?: string;
    bundleNote?: string;
  }) {
    const organizationId = TenancyContext.organizationId;
    if (!dto.scheduleIds || dto.scheduleIds.length < 2) {
      throw new BadRequestException('At least two PM schedules are required to merge.');
    }

    // 1. Fetch all requested schedules
    const schedules = await this.prisma.pMSchedule.findMany({
      where: {
        id: { in: dto.scheduleIds },
        organizationId,
        deletedAt: null,
      },
      include: PM_INCLUDES,
    });

    if (schedules.length !== dto.scheduleIds.length) {
      throw new NotFoundException('One or more PM schedules were not found or access is denied.');
    }

    // 2. Capture previous state for UNDO support
    const previousState = schedules.map((s) => ({
      id: s.id,
      name: s.name,
      nextDueDate: s.nextDueDate ? s.nextDueDate.toISOString() : null,
      assignedToId: s.assignedToId,
      description: s.description,
    }));

    // The merged date keeps each PM's own due time, on that day in the asset's location.
    const dueOnTarget = async (sched: { assetId: string; dueDateTime?: string | null }) => {
      const tz = await this.assetTimezone(sched.assetId);
      const key = pickedDateKey(dto.targetDate, tz);
      if (!key) throw new BadRequestException('Please pick a valid date to merge the PMs on.');
      return atLocalTime(key, sched.dueDateTime, tz);
    };
    const targetDateObj = await dueOnTarget(schedules[0]);
    const assignedToId = dto.assignedToId !== undefined ? dto.assignedToId : schedules[0].assignedToId;

    // 3. Update all schedules to match targetDate & assignedToId
    const updatedSchedules: any[] = [];
    for (const s of schedules) {
      const updated = await this.prisma.pMSchedule.update({
        where: { id: s.id },
        data: {
          nextDueDate: await dueOnTarget(s),
          ...(assignedToId !== undefined ? { assignedToId: assignedToId || null } : {}),
        },
        include: PM_INCLUDES,
      });
      updatedSchedules.push(updated);
    }

    // 4. Also align any open work orders linked to these PM schedules
    await this.prisma.workOrder.updateMany({
      where: {
        pmScheduleId: { in: dto.scheduleIds },
        organizationId,
        status: { in: ['OPEN', 'ON_HOLD'] },
        deletedAt: null,
      },
      data: {
        dueDate: targetDateObj,
        ...(assignedToId ? { assignedToId } : {}),
      },
    });

    return {
      success: true,
      count: updatedSchedules.length,
      targetDate: dto.targetDate,
      assignedToId,
      previousState,
      updatedSchedules,
    };
  }

  async revertMerge(items: { id: string; nextDueDate: string | null; assignedToId?: string | null }[]) {
    const organizationId = TenancyContext.organizationId;
    if (!items || items.length === 0) {
      throw new BadRequestException('No items provided to revert.');
    }

    const reverted: any[] = [];
    for (const item of items) {
      const existing = await this.prisma.pMSchedule.findFirst({
        where: { id: item.id, organizationId, deletedAt: null },
      });
      if (existing) {
        const updated = await this.prisma.pMSchedule.update({
          where: { id: item.id },
          data: {
            nextDueDate: item.nextDueDate ? new Date(item.nextDueDate) : null,
            assignedToId: item.assignedToId !== undefined ? (item.assignedToId || null) : existing.assignedToId,
          },
          include: PM_INCLUDES,
        });
        reverted.push(updated);

        // Also revert any open work orders
        if (item.nextDueDate) {
          await this.prisma.workOrder.updateMany({
            where: {
              pmScheduleId: item.id,
              organizationId,
              status: { in: ['OPEN', 'ON_HOLD'] },
              deletedAt: null,
            },
            data: {
              dueDate: new Date(item.nextDueDate),
              ...(item.assignedToId !== undefined ? { assignedToId: item.assignedToId || null } : {}),
            },
          });
        }
      }
    }

    return {
      success: true,
      revertedCount: reverted.length,
      reverted,
    };
  }

  async getTechnicianWorkload(dateStr?: string) {
    const organizationId = TenancyContext.organizationId;
    let targetDay: Date;
    if (dateStr) {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        targetDay = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
      } else {
        targetDay = new Date(dateStr);
      }
    } else {
      targetDay = new Date();
    }

    // 1. Fetch all technicians / users in organization
    const userOrgs = await this.prisma.userOrganization.findMany({
      where: {
        organizationId,
        deletedAt: null,
        user: { deletedAt: null },
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            jobTitle: true,
            department: true,
            isActive: true,
          },
        },
        role: { select: { name: true } },
        shift: true,
      },
    });

    // 2. Fetch all active PM schedules
    const pmSchedules = await this.prisma.pMSchedule.findMany({
      where: {
        organizationId,
        deletedAt: null,
        status: 'ACTIVE',
      },
      include: {
        asset: {
          select: {
            id: true,
            name: true,
            barCode: true,
            location: { select: { timezone: true } },
          },
        },
      },
    });

    // 3. Fetch all active work orders (OPEN, IN_PROGRESS, ON_HOLD)
    const workOrders = await this.prisma.workOrder.findMany({
      where: {
        organizationId,
        deletedAt: null,
        status: { in: ['OPEN', 'IN_PROGRESS', 'ON_HOLD'] },
      },
      select: {
        id: true,
        title: true,
        status: true,
        dueDate: true,
        assignedToId: true,
        estimatedHours: true,
      },
    });

    const isSameDate = (d1: Date, d2: Date) =>
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate();

    // A PM counts on the target day when one of its coming occurrences falls on
    // that calendar day in the asset's location. Earlier occurrences already have
    // work orders, which are counted separately.
    const targetKey =
      dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : null;
    const isPMActiveOnDay = (s: any): boolean => {
      if (!s.nextDueDate) return false;
      const rule = calendarRule(s);
      const tz = scheduleTimezone(s);
      const key = targetKey || localDateKey(targetDay, tz);
      let occurrence = new Date(s.nextDueDate);
      for (let guard = 0; guard < 1000; guard++) {
        const occKey = localDateKey(occurrence, tz);
        if (occKey === key) return true;
        if (occKey > key || !rule) return false;
        if (s.endDate && occurrence > new Date(s.endDate)) return false;
        occurrence = nextOccurrence(occurrence, rule, tz, s.dueDateTime, s.anchorDay);
      }
      return false;
    };

    // Only people who do maintenance work, plus anyone who has work assigned.
    const hasAssignedWork = (uo: any) =>
      pmSchedules.some(
        (s: any) => s.assignedToId === uo.id || s.assignedToId === uo.user.id,
      ) ||
      workOrders.some(
        (w: any) => w.assignedToId === uo.id || w.assignedToId === uo.user.id,
      );
    const workforce = userOrgs.filter(
      (uo: any) =>
        hasAssignedWork(uo) ||
        (uo.user.isActive !== false && doesMaintenanceWork(uo.role?.name)),
    );

    const technicians = workforce.map((uo: any) => {
      const uId = uo.id;
      const userId = uo.user.id;
      const name = uo.user.name || 'Technician';

      // Match PMs assigned to this technician
      const userPMs = pmSchedules.filter(
        (s: any) => s.assignedToId === uId || s.assignedToId === userId,
      );

      // Match Work Orders assigned to this technician
      const userWOs = workOrders.filter(
        (w: any) => w.assignedToId === uId || w.assignedToId === userId,
      );

      // PMs recurring / active on target date
      const activePMsOnDate = userPMs.filter((s: any) => isPMActiveOnDay(s));

      // WOs scheduled on target date
      const activeWOsOnDate = userWOs.filter(
        (w: any) => w.dueDate && isSameDate(new Date(w.dueDate), targetDay),
      );

      let bookedHoursOnDate = 0;
      activePMsOnDate.forEach((s: any) => {
        bookedHoursOnDate += Number(s.durationHours) || 0.5;
      });
      activeWOsOnDate.forEach((w: any) => {
        bookedHoursOnDate += Number(w.estimatedHours) || 1.0;
      });

      let shiftLimit = 8.0;
      if (uo.shift?.startTime && uo.shift?.endTime) {
        const [sh, sm] = uo.shift.startTime.split(':').map(Number);
        const [eh, em] = uo.shift.endTime.split(':').map(Number);
        let dur = (eh * 60 + (em || 0) - (sh * 60 + (sm || 0))) / 60;
        if (dur < 0) dur += 24;
        if (dur > 0 && dur <= 24) shiftLimit = Number(dur.toFixed(1));
      }

      const freeHoursOnDate = Math.max(0, Number((shiftLimit - bookedHoursOnDate).toFixed(1)));

      const overdueWOs = userWOs.filter(
        (w: any) => w.dueDate && new Date(w.dueDate).getTime() < Date.now(),
      );

      const activeWOHours = userWOs.reduce(
        (acc: number, w: any) => acc + (Number(w.estimatedHours) || 1.0),
        0,
      );

      const monthlyPlannedPmHours = userPMs.reduce(
        (acc: number, s: any) => acc + (Number(s.durationHours) || 0.5),
        0,
      );

      return {
        userId,
        userOrgId: uId,
        name,
        email: uo.user.email,
        jobTitle: uo.user.jobTitle,
        department: uo.user.department,
        roleName: uo.role?.name || 'Technician',
        shiftLimit,
        bookedHoursOnDate: Number(bookedHoursOnDate.toFixed(1)),
        freeHoursOnDate,
        scheduledPMsCount: activePMsOnDate.length,
        scheduledWOsCount: activeWOsOnDate.length,
        scheduledTasksOnDate: [
          ...activePMsOnDate.map((s: any) => ({
            id: s.id,
            name: s.name,
            type: 'PM',
            duration: Number(s.durationHours) || 0.5,
          })),
          ...activeWOsOnDate.map((w: any) => ({
            id: w.id,
            name: w.title,
            type: 'WO',
            duration: Number(w.estimatedHours) || 1.0,
          })),
        ],
        activeWorkOrderCount: userWOs.length,
        activeWorkOrderHours: Number(activeWOHours.toFixed(1)),
        overdueWorkOrderCount: overdueWOs.length,
        totalPmCount: userPMs.length,
        monthlyPlannedPmHours: Number(monthlyPlannedPmHours.toFixed(1)),
      };
    });

    return {
      targetDate: targetDay.toISOString().slice(0, 10),
      technicians,
    };
  }

  /**
   * Optionally mark a missed/overdue PM occurrence as inactive with a department comment
   * and recorded overdue days, closing any open/overdue linked work orders and advancing
   * the schedule cleanly to its next future cycle.
   */
  async markMissedInactive(
    id: string,
    payload: {
      comment?: string;
      overdueDays?: number;
      missedDate?: string;
      runNewCycle?: boolean;
    },
  ) {
    const reason = (payload?.comment || '').trim();
    if (!reason) {
      throw new BadRequestException(
        'A manual comment/reason is required to close or mark a past overdue PM inactive.',
      );
    }

    const schedule = await this.findOne(id);
    const organizationId = TenancyContext.organizationId || '';
    const userOrgId = TenancyContext.userOrgId;
    const now = this.dateService.now();

    return this.prisma.$transaction(async (tx) => {
      const openWorkOrders = await tx.workOrder.findMany({
        where: {
          pmScheduleId: id,
          organizationId,
          deletedAt: null,
          status: { in: ['OPEN', 'IN_PROGRESS', 'ON_HOLD', 'PENDING_APPROVAL'] },
        },
      });

      const referenceDue =
        (payload?.missedDate ? new Date(payload.missedDate) : null) ||
        openWorkOrders.find((w) => w.dueDate)?.dueDate ||
        schedule.nextDueDate ||
        now;

      const computedDays = Math.max(
        0,
        Math.floor((now.getTime() - new Date(referenceDue).getTime()) / (1000 * 60 * 60 * 24)),
      );
      const overdueDays =
        typeof payload?.overdueDays === 'number' && payload.overdueDays >= 0
          ? Math.round(payload.overdueDays)
          : computedDays;

      const noteTag = `[Missed PM Marked Inactive · ${overdueDays}d overdue] ${reason}`;

      for (const wo of openWorkOrders) {
        const existingCustom =
          wo.customFields && typeof wo.customFields === 'object' && !Array.isArray(wo.customFields)
            ? (wo.customFields as Record<string, any>)
            : {};

        await tx.workOrder.update({
          where: { id: wo.id },
          data: {
            status: 'CANCELLED',
            closedAt: now,
            closedById: userOrgId || undefined,
            closeoutNotes: noteTag,
            customFields: {
              ...existingCustom,
              markedInactive: true,
              inactiveComment: reason,
              overdueDays,
              markedInactiveAt: now.toISOString(),
              markedInactiveById: userOrgId || null,
            },
          },
        });
      }

      await tx.pMScheduleInactivePeriod.create({
        data: {
          pmScheduleId: id,
          organizationId,
          startDate: new Date(referenceDue),
          endDate: now,
          reason: `[Inactive · ${overdueDays}d overdue] ${reason}`,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'MARK_PM_INACTIVE',
          model: 'PMSchedule',
          entityId: id,
          userId: TenancyContext.userId || null,
          organizationId,
          oldData: {
            nextDueDate: schedule.nextDueDate,
            closedWorkOrdersCount: openWorkOrders.length,
          },
          newData: {
            reason,
            overdueDays,
            runNewCycle: payload?.runNewCycle !== false,
          },
        },
      }).catch(() => {});

      let updatedNextDueDate = schedule.nextDueDate;
      const isTimeBased = ['DAYS', 'WEEKS', 'MONTHS', 'YEARS', 'HYBRID'].includes(
        (schedule.frequencyType || '').toUpperCase(),
      );

      const assetStatus = ((schedule as any).asset?.status || 'OPERATIONAL').toUpperCase();
      const isAssetDeferred = [
        'DOWN',
        'MAINTENANCE',
        'STANDBY',
        'EMERGENCY_STOP',
        'DECOMMISSIONED',
        'DISPOSED',
      ].includes(assetStatus);
      const shouldRunNew =
        payload?.runNewCycle !== false &&
        schedule.status !== 'PAUSED' &&
        !isAssetDeferred;

      let generatedNewWorkOrder: any = null;
      if (shouldRunNew) {
        const missedTz = scheduleTimezone(schedule as any);
        const currentCycleDue = atLocalTime(
          localDateKey(now, missedTz),
          schedule.dueDateTime,
          missedTz,
        );
        generatedNewWorkOrder = await this.generateWorkOrder(
          { ...schedule, nextDueDate: currentCycleDue },
          tx,
        );
      }

      const missedRule = calendarRule(schedule);
      if (
        isTimeBased &&
        missedRule &&
        schedule.nextDueDate &&
        new Date(schedule.nextDueDate) <= now
      ) {
        updatedNextDueDate = firstOccurrenceAfter(
          new Date(schedule.nextDueDate),
          now,
          missedRule,
          scheduleTimezone(schedule as any),
          schedule.dueDateTime,
          schedule.anchorDay,
        ).occurrence;
        await tx.pMSchedule.update({
          where: { id },
          data: {
            nextDueDate: updatedNextDueDate,
            ...(generatedNewWorkOrder ? { lastGenerated: now } : {}),
            ...(schedule.status !== 'PAUSED' && !isAssetDeferred
              ? { status: 'ACTIVE' }
              : {}),
          },
        });
      } else if ((schedule.status as string) === 'OVERDUE') {
        await tx.pMSchedule.update({
          where: { id },
          data: {
            ...(generatedNewWorkOrder ? { lastGenerated: now } : {}),
            status: isAssetDeferred ? 'PAUSED' : 'ACTIVE',
          },
        });
      }

      return {
        success: true,
        pmScheduleId: id,
        closedWorkOrdersCount: openWorkOrders.length,
        generatedNewWorkOrderId: generatedNewWorkOrder?.id || null,
        generatedNewWorkOrderNo: generatedNewWorkOrder?.workOrderNo || null,
        overdueDays,
        comment: reason,
        nextDueDate: updatedNextDueDate,
      };
    });
  }

  /**
   * Resume paused PM schedules for an asset after the machine returns to OPERATIONAL.
   */
  async resumeDeferredAssetPMs(
    assetId: string,
    payload?: { resetDueDateFromToday?: boolean },
  ) {
    const organizationId = TenancyContext.organizationId || '';
    const now = this.dateService.now();

    const asset = await this.prisma.asset.findFirst({
      where: { id: assetId, organizationId, deletedAt: null },
    });
    if (!asset) {
      throw new NotFoundException(`Asset ${assetId} not found`);
    }

    const pausedSchedules = await this.prisma.pMSchedule.findMany({
      where: {
        assetId,
        organizationId,
        deletedAt: null,
        status: 'PAUSED',
      },
    });

    const timezone = await this.assetTimezone(assetId);
    let resumedCount = 0;
    for (const sched of pausedSchedules) {
      // A PM paused because it reached its end date stays finished.
      if (sched.endDate && sched.nextDueDate && sched.nextDueDate > sched.endDate) {
        continue;
      }
      let nextDueDate = sched.nextDueDate;
      if (
        payload?.resetDueDateFromToday ||
        (nextDueDate && new Date(nextDueDate) < now)
      ) {
        nextDueDate = atLocalTime(localDateKey(now, timezone), sched.dueDateTime, timezone);
      }

      await this.prisma.pMSchedule.update({
        where: { id: sched.id },
        data: {
          status: 'ACTIVE',
          isActive: true,
          nextDueDate,
        },
      });
      resumedCount++;
    }

    const specs =
      asset.specifications &&
      typeof asset.specifications === 'object' &&
      !Array.isArray(asset.specifications)
        ? { ...(asset.specifications as Record<string, any>) }
        : {};

    if (specs.pmDeferral) {
      specs.pmDeferral = {
        ...specs.pmDeferral,
        awaitingPmReview: false,
        reviewedAt: now.toISOString(),
      };
      await this.prisma.asset.update({
        where: { id: assetId, organizationId },
        data: { specifications: specs },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        action: 'RESUME_DEFERRED_PMS',
        model: 'Asset',
        entityId: assetId,
        userId: TenancyContext.userId || null,
        organizationId,
        oldData: { pausedCount: pausedSchedules.length },
        newData: {
          resumedCount,
          resetDueDateFromToday: Boolean(payload?.resetDueDateFromToday),
        },
      },
    }).catch(() => {});

    return {
      success: true,
      assetId,
      resumedCount,
    };
  }
}
