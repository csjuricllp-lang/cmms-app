import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PreventiveMaintenanceService } from './preventive-maintenance.service';
import { PrismaService } from '../prisma/prisma.service';
import { DateService } from '../common/date.service';
import { NotificationsService } from '../notifications/notifications.service';

describe('PreventiveMaintenanceService', () => {
  let service: PreventiveMaintenanceService;
  let prismaMock: any;

  const now = new Date('2026-12-03T10:00:00.000Z');

  beforeEach(async () => {
    const txMock = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      $queryRaw: jest.fn().mockResolvedValue([{ max: 1000 }]),
      pMSchedule: {
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      pMSchedulePlannedPart: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      setting: {
        findFirst: jest.fn().mockResolvedValue({
          key: 'wo.specialToolsCatalog',
          value: JSON.stringify([
            { id: 'tool-1', name: 'Digital Torque Wrench', code: 'TW-01', status: 'AVAILABLE' },
          ]),
        }),
      },
      workOrder: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: 'wo-1',
          workOrderNo: 101,
          title: 'Daily Check',
          organizationId: 'org-1',
          assignedToId: 'tech-1',
        }),
      },
    };

    prismaMock = {
      _tx: txMock,
      $transaction: jest.fn(async (cb: any) => cb(txMock)),
      pMSchedule: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      pMScheduleInactivePeriod: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    const dateServiceMock = {
      now: jest.fn(() => new Date(now)),
      toTimezone: jest.fn((d: Date) => new Date(d)),
      toUTC: jest.fn((d: Date) => new Date(d)),
      calculateNextDueDate: jest.fn((d: Date) => {
        const next = new Date(d);
        next.setDate(next.getDate() + 1);
        return next;
      }),
    };

    const notificationsMock = {
      notifyAssignment: jest.fn(),
    };

    const eventEmitterMock = {
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PreventiveMaintenanceService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: DateService, useValue: dateServiceMock },
        { provide: NotificationsService, useValue: notificationsMock },
        { provide: EventEmitter2, useValue: eventEmitterMock },
      ],
    }).compile();

    service = module.get<PreventiveMaintenanceService>(
      PreventiveMaintenanceService,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('generates a Work Order with signatureRequired, requiresLOTO, priority, and requiredTools when due', async () => {
    const dueSchedule = {
      id: 'pm-1',
      name: '21_PMT_D_1',
      woTitle: 'Asset 01 Daily Check',
      woDescription: 'Check oil & pressure',
      frequencyType: 'DAYS',
      frequencyValue: 1,
      nextDueDate: new Date('2026-12-03T09:00:00.000Z'),
      endDate: null,
      advanceNoticeDays: 0,
      lastGenerated: null,
      status: 'ACTIVE',
      isActive: true,
      isSeasonal: false,
      isFloating: false,
      priority: 'HIGH',
      requiresSignature: true,
      requiresLOTO: true,
      requiredToolIds: ['tool-1'],
      assetId: 'asset-1',
      assignedToId: 'tech-1',
      organizationId: 'org-1',
      plannedParts: [],
      plannedTasks: [],
      additionalWorkers: [],
      files: [],
      asset: { id: 'asset-1', locationId: 'loc-1', requiresLOTO: false, location: { timezone: 'UTC' } },
    };

    prismaMock.pMSchedule.findMany.mockResolvedValueOnce([dueSchedule]);
    prismaMock._tx.pMSchedule.findUnique.mockResolvedValueOnce(dueSchedule);

    const processed = await service.processDueSchedules();

    expect(processed).toBe(1);
    expect(prismaMock._tx.workOrder.create).toHaveBeenCalledTimes(1);
    const createArgs = prismaMock._tx.workOrder.create.mock.calls[0][0].data;
    expect(createArgs.signatureRequired).toBe(true);
    expect(createArgs.requiresLOTO).toBe(true);
    expect(createArgs.priority).toBe('HIGH');
    expect(createArgs.customFields.requiredToolIds).toEqual(['tool-1']);
    expect(createArgs.customFields.requiredTools).toHaveLength(1);
    expect(createArgs.customFields.requiredTools[0].name).toBe('Digital Torque Wrench');
    expect(prismaMock._tx.pMSchedule.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pm-1' },
        data: expect.objectContaining({
          lastGenerated: now,
        }),
      }),
    );
  });

  const baseSchedule = (over: Record<string, any> = {}) => ({
    id: 'pm-x',
    name: '30_PMT_W_1',
    woTitle: 'Weekly check',
    frequencyType: 'WEEKS',
    frequencyValue: 1,
    advanceNoticeDays: 0,
    lastGenerated: null,
    endDate: null,
    status: 'ACTIVE',
    isActive: true,
    isSeasonal: false,
    isFloating: false,
    requiresSignature: false,
    requiresLOTO: false,
    requiredToolIds: [],
    assetId: 'asset-1',
    organizationId: 'org-1',
    plannedParts: [],
    plannedTasks: [],
    additionalWorkers: [],
    files: [],
    asset: { id: 'asset-1', location: { timezone: 'UTC' } },
    ...over,
  });

  it('does not raise a second work order while the last one is open, and waits for an upcoming date', async () => {
    // Weekly PM, 6 days' notice, due in 2 days, previous work order still open.
    const sched = baseSchedule({
      advanceNoticeDays: 6,
      nextDueDate: new Date('2026-12-05T10:00:00.000Z'),
    });
    prismaMock.pMSchedule.findMany.mockResolvedValueOnce([sched]);
    prismaMock._tx.pMSchedule.findUnique.mockResolvedValueOnce(sched);
    prismaMock._tx.workOrder.findFirst.mockResolvedValue({ id: 'wo-open' });

    await service.processDueSchedules();

    expect(prismaMock._tx.workOrder.create).not.toHaveBeenCalled();
    // The upcoming occurrence is kept, not thrown away.
    expect(prismaMock._tx.pMSchedule.update).not.toHaveBeenCalled();
  });

  it('counts an occurrence as missed when its date passes while the last work order is still open', async () => {
    const sched = baseSchedule({ nextDueDate: new Date('2026-12-02T09:00:00.000Z') });
    prismaMock.pMSchedule.findMany.mockResolvedValueOnce([sched]);
    prismaMock._tx.pMSchedule.findUnique.mockResolvedValueOnce(sched);
    prismaMock._tx.workOrder.findFirst.mockResolvedValue({ id: 'wo-open' });

    await service.processDueSchedules();

    expect(prismaMock._tx.workOrder.create).not.toHaveBeenCalled();
    expect(prismaMock._tx.pMSchedule.update).toHaveBeenCalledWith({
      where: { id: 'pm-x' },
      data: {
        nextDueDate: new Date('2026-12-09T09:00:00.000Z'),
        overdueCount: { increment: 1 },
      },
    });
  });

  it('a PM that fell several cycles behind gets one work order and moves to its next future date', async () => {
    // Was stuck before: lastGenerated after nextDueDate, nothing open.
    const sched = baseSchedule({
      nextDueDate: new Date('2026-11-11T09:00:00.000Z'),
      lastGenerated: new Date('2026-11-25T06:30:00.000Z'),
    });
    prismaMock.pMSchedule.findMany.mockResolvedValueOnce([sched]);
    prismaMock._tx.pMSchedule.findUnique.mockResolvedValueOnce(sched);

    const processed = await service.processDueSchedules();

    expect(processed).toBe(1);
    expect(prismaMock._tx.workOrder.create).toHaveBeenCalledTimes(1);
    expect(prismaMock._tx.workOrder.create.mock.calls[0][0].data.dueDate).toEqual(
      new Date('2026-12-02T09:00:00.000Z'),
    );
    expect(prismaMock._tx.pMSchedule.update).toHaveBeenCalledWith({
      where: { id: 'pm-x' },
      data: {
        nextDueDate: new Date('2026-12-09T09:00:00.000Z'),
        lastGenerated: now,
        overdueCount: { increment: 3 },
      },
    });
  });

  it('a daily PM with 7 days notice raises only today, not a week of work orders', async () => {
    const sched = baseSchedule({
      frequencyType: 'DAYS',
      advanceNoticeDays: 7,
      nextDueDate: new Date('2026-12-04T09:00:00.000Z'),
    });
    prismaMock.pMSchedule.findMany.mockResolvedValueOnce([sched]);

    await service.processDueSchedules();

    expect(prismaMock._tx.pMSchedule.findUnique).not.toHaveBeenCalled();
    expect(prismaMock._tx.workOrder.create).not.toHaveBeenCalled();
  });

  it('triggers early within advanceNoticeDays and skips when outside the advance window', async () => {
    const earlySchedule = {
      id: 'pm-early',
      name: '23_PMT_W_1',
      woTitle: 'Weekly Early Trigger',
      frequencyType: 'WEEKS',
      frequencyValue: 1,
      nextDueDate: new Date('2026-12-05T10:00:00.000Z'), // +2 days from now
      advanceNoticeDays: 3, // within 3-day window
      lastGenerated: null,
      status: 'ACTIVE',
      isActive: true,
      isSeasonal: false,
      isFloating: false,
      requiresSignature: false,
      requiresLOTO: false,
      requiredToolIds: [],
      assetId: 'asset-1',
      organizationId: 'org-1',
      plannedParts: [],
      plannedTasks: [],
      additionalWorkers: [],
      files: [],
      asset: { id: 'asset-1', locationId: 'loc-1', requiresLOTO: false, location: { timezone: 'UTC' } },
    };

    const futureSchedule = {
      ...earlySchedule,
      id: 'pm-future',
      nextDueDate: new Date('2026-12-08T10:00:00.000Z'), // +5 days from now
      advanceNoticeDays: 1, // outside 1-day window
    };

    prismaMock.pMSchedule.findMany.mockResolvedValueOnce([earlySchedule, futureSchedule]);
    prismaMock._tx.pMSchedule.findUnique.mockResolvedValueOnce(earlySchedule);

    const processed = await service.processDueSchedules();

    expect(processed).toBe(1);
    expect(prismaMock._tx.workOrder.create).toHaveBeenCalledTimes(1);
    expect(prismaMock._tx.workOrder.create.mock.calls[0][0].data.title).toBe('Weekly Early Trigger');
  });

  it('auto-pauses schedule without generating a Work Order once nextDueDate passes endDate', async () => {
    const endedSchedule = {
      id: 'pm-ended',
      name: '24_PMT_W_1',
      frequencyType: 'WEEKS',
      frequencyValue: 1,
      nextDueDate: new Date('2026-12-04T09:00:00.000Z'),
      endDate: new Date('2026-12-03T23:59:59.999Z'),
      advanceNoticeDays: 2,
      lastGenerated: null,
      status: 'ACTIVE',
      isActive: true,
      isSeasonal: false,
      assetId: 'asset-1',
      organizationId: 'org-1',
      asset: { id: 'asset-1', location: { timezone: 'UTC' } },
    };

    prismaMock.pMSchedule.findMany.mockResolvedValueOnce([endedSchedule]);
    prismaMock._tx.pMSchedule.findUnique.mockResolvedValueOnce(endedSchedule);

    await service.processDueSchedules();

    expect(prismaMock._tx.workOrder.create).not.toHaveBeenCalled();
    expect(prismaMock._tx.pMSchedule.update).toHaveBeenCalledWith({
      where: { id: 'pm-ended' },
      data: { status: 'PAUSED', isActive: false },
    });
  });

  it('floating PM: next date counts from the day the job was finished', async () => {
    prismaMock.workOrder = {
      findUnique: jest.fn().mockResolvedValue({
        pmScheduleId: 'pm-float',
        completedAt: new Date('2026-12-20T11:00:00.000Z'),
        closedAt: null,
      }),
    };
    prismaMock.pMSchedule.findUnique = jest.fn().mockResolvedValue(
      baseSchedule({ id: 'pm-float', isFloating: true, frequencyType: 'MONTHS', dueDateTime: '09:00 AM' }),
    );
    prismaMock.pMSchedule.update = jest.fn().mockResolvedValue({});

    await service.handleWorkOrderFinished({
      id: 'wo-1',
      fromStatus: 'IN_PROGRESS',
      toStatus: 'COMPLETED',
      userId: 'u',
      organizationId: 'org-1',
    } as any);

    expect(prismaMock.pMSchedule.update).toHaveBeenCalledWith({
      where: { id: 'pm-float' },
      data: { nextDueDate: new Date('2027-01-20T09:00:00.000Z'), anchorDay: 20 },
    });
  });

  it('a fixed (non-floating) PM keeps its plan when the job is finished', async () => {
    prismaMock.workOrder = {
      findUnique: jest.fn().mockResolvedValue({ pmScheduleId: 'pm-x', completedAt: now, closedAt: null }),
    };
    prismaMock.pMSchedule.findUnique = jest.fn().mockResolvedValue(baseSchedule());
    prismaMock.pMSchedule.update = jest.fn();

    await service.handleWorkOrderFinished({
      id: 'wo-1', fromStatus: 'OPEN', toStatus: 'CLOSED', userId: 'u', organizationId: 'org-1',
    } as any);

    expect(prismaMock.pMSchedule.update).not.toHaveBeenCalled();
  });
});
