import { WorkOrderSchedulerService } from './work-order-scheduler.service';
import { TenancyContext } from '../common/tenancy.context';

describe('WorkOrderSchedulerService.smartSchedule — keeps existing assignees', () => {
  const techs = [
    { id: 'tech-busy', skills: [], shift: null, user: { name: 'Mathew' } },
    { id: 'tech-free', skills: [], shift: null, user: { name: 'Alias' } },
  ];

  const run = async (workOrders: any[], scheduledOnDays: any[] = []) => {
    const tx: any = {
      $executeRaw: jest.fn(),
      shift: { findFirst: jest.fn() },
      userOrganization: { findMany: jest.fn().mockResolvedValue(techs) },
      workOrder: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce(workOrders)
          .mockResolvedValueOnce(scheduledOnDays),
      },
    };
    const prisma: any = { $transaction: (cb: any) => cb(tx) };
    const service = new WorkOrderSchedulerService(prisma);
    const bulk = jest.spyOn(service, 'bulkUpdate').mockImplementation(async (u: any) => u);
    await service.smartSchedule({ startDate: '2026-12-21', endDate: '2026-12-21', timezone: 'Asia/Kolkata' } as any);
    return bulk.mock.calls[0][0] as { id: string; assignedToId: string }[];
  };

  beforeEach(() => {
    jest.spyOn(TenancyContext, 'organizationId', 'get').mockReturnValue('org-1');
  });
  afterEach(() => jest.restoreAllMocks());

  it('gives a job card with a technician a time slot without changing the technician', async () => {
    // tech-busy already carries load, so load balancing alone would pick tech-free
    const updates = await run(
      [{ id: 'wo-assigned', assignedToId: 'tech-busy', estimatedHours: 1 }],
      [{ assignedToId: 'tech-busy', estimatedHours: 4, startDate: new Date('2026-12-21T05:00:00Z') }],
    );
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({ id: 'wo-assigned', assignedToId: 'tech-busy' });
  });

  it('leaves a job card alone when its technician is outside the scheduling pool', async () => {
    const updates = await run([{ id: 'wo-other', assignedToId: 'tech-not-in-pool', estimatedHours: 1 }]);
    expect(updates).toHaveLength(0);
  });

  it('still load-balances job cards that have no technician', async () => {
    const updates = await run(
      [{ id: 'wo-open', assignedToId: null, estimatedHours: 1 }],
      [{ assignedToId: 'tech-busy', estimatedHours: 4, startDate: new Date('2026-12-21T05:00:00Z') }],
    );
    expect(updates[0]).toMatchObject({ id: 'wo-open', assignedToId: 'tech-free' });
  });
});
