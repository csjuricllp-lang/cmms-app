import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  DEFAULT_REQUEST_PROGRESS_OPTIONS,
  RequestsService,
} from './requests.service';
import { WorkOrdersService } from '../work-orders/work-orders.service';
import { TenancyContext } from '../common/tenancy.context';

describe('A.5.2 Work Order & Request Progress Configuration', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns all 9 default A.5.2 progress options when none are configured yet', async () => {
    const mockPrisma: any = {
      setting: {
        findUnique: jest.fn(async () => null),
      },
    };
    const service = new RequestsService(mockPrisma, {} as any);
    jest.spyOn(TenancyContext, 'organizationId', 'get').mockReturnValue('org-1');

    const options = await service.getProgressOptions();
    expect(options).toHaveLength(9);
    expect(options.map((o) => o.label)).toEqual(
      DEFAULT_REQUEST_PROGRESS_OPTIONS.map((o) => o.label),
    );
  });

  it('allows Admin to add, edit, and deactivate progress options in configuration', async () => {
    const upserted: any[] = [];
    const mockPrisma: any = {
      setting: {
        upsert: jest.fn(async (args: any) => {
          upserted.push(args);
          return args;
        }),
      },
    };
    const service = new RequestsService(mockPrisma, {} as any);
    jest.spyOn(TenancyContext, 'organizationId', 'get').mockReturnValue('org-1');
    jest.spyOn(TenancyContext, 'role', 'get').mockReturnValue('ADMIN');

    await service.updateSettings({
      progressOptions: [
        {
          id: 'yet-to-attend',
          label: 'Yet to Attend',
          description: 'Allocated, technician has not started.',
          isActive: true,
        },
        {
          id: 'technician-on-leave',
          label: 'Technician on Leave',
          description: 'Assigned technician is absent.',
          isActive: false,
        },
        {
          id: 'qa-signoff',
          label: 'QA Sign-off Awaited',
          description: 'Waiting for Quality Assurance clearance.',
          isActive: true,
        },
      ],
    });

    expect(upserted).toHaveLength(1);
    const saved = JSON.parse(upserted[0].create.value);
    expect(saved).toHaveLength(3);
    expect(saved.find((x: any) => x.label === 'Technician on Leave')?.isActive).toBe(false);
    expect(saved.find((x: any) => x.label === 'QA Sign-off Awaited')?.isActive).toBe(true);
  });

  it('blocks Requesters from modifying progress configuration', async () => {
    const service = new RequestsService({} as any, {} as any);
    jest.spyOn(TenancyContext, 'organizationId', 'get').mockReturnValue('org-1');
    jest.spyOn(TenancyContext, 'role', 'get').mockReturnValue('REQUESTER');

    await expect(
      service.updateSettings({ progressOptions: [] }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows Technician/Admin to update WorkOrder progress to an active option and rejects inactive ones', async () => {
    const woRow: any = {
      id: 'wo-1',
      organizationId: 'org-1',
      status: 'IN_PROGRESS',
      progress: 'Yet to Attend',
      signatureUrl: null,
      signedById: null,
    };

    const mockPrisma: any = {
      workOrder: {
        findFirst: jest.fn(async () => ({ ...woRow })),
        update: jest.fn(async ({ data }: any) => {
          Object.assign(woRow, data);
          return { ...woRow };
        }),
      },
      setting: {
        findUnique: jest.fn(async () => ({
          value: JSON.stringify([
            { id: '1', label: 'Yet to Attend', isActive: true },
            { id: '2', label: 'Diagnosing', isActive: true },
            { id: '3', label: 'Technician on Leave', isActive: false },
          ]),
        })),
      },
      auditLog: {
        create: jest.fn(async () => ({})),
      },
      $transaction: jest.fn(async (cb: any) => cb(mockPrisma)),
    };

    const woService = new WorkOrdersService(
      mockPrisma,
      { logActivity: jest.fn() } as any,
      {} as any,
      {} as any,
      { getString: jest.fn(async () => 'false') } as any,
      { pauseAllActiveTimers: jest.fn() } as any,
      { emit: jest.fn() } as any,
      { checkCanRead: jest.fn() } as any,
      { sanitize: jest.fn((x: any) => x) } as any,
    );
    jest.spyOn(woService, 'findOne').mockResolvedValue(woRow);
    jest.spyOn(TenancyContext, 'organizationId', 'get').mockReturnValue('org-1');
    jest.spyOn(TenancyContext, 'tryGetUserId').mockReturnValue('user-tech');

    const res = await woService.updateProgress('wo-1', 'Diagnosing');
    expect(res.progress).toBe('Diagnosing');
    expect(mockPrisma.auditLog.create).toHaveBeenCalledTimes(1);

    await expect(
      woService.updateProgress('wo-1', 'Technician on Leave'),
    ).rejects.toThrow(BadRequestException);
  });
});

