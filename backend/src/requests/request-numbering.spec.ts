import { RequestsService } from './requests.service';
import { TenancyContext } from '../common/tenancy.context';

describe('RequestsService Request Numbering (DEPT/0001 from Locations)', () => {
  let service: RequestsService;
  let mockPrisma: any;
  let locations: Record<string, { id: string; name: string }>;
  let deptCounters: Record<
    string,
    { id: string; code: string; name: string; locationId: string | null; nextSerial: number; isActive: boolean }
  >;

  beforeEach(() => {
    locations = {
      'loc-form': { id: 'loc-form', name: 'Forming_Dept' },
      'loc-npd': { id: 'loc-npd', name: 'NPD_Quality_Dept' },
      'loc-b1': { id: 'loc-b1', name: 'Building_No_1' },
      'loc-b2': { id: 'loc-b2', name: 'Building_No_2' },
    };

    deptCounters = {
      'dept-genr': {
        id: 'dept-genr',
        code: 'GENR',
        name: 'General',
        locationId: null,
        nextSerial: 1,
        isActive: true,
      },
    };

    let deptSeq = 1;

    const txClient: any = {
      department: {
        findFirst: jest.fn(async ({ where }: any) => {
          if (where.locationId) {
            return (
              Object.values(deptCounters).find(
                (d) => d.locationId === where.locationId,
              ) || null
            );
          }
          if (where.id && deptCounters[where.id]) {
            const d = deptCounters[where.id];
            return where.isActive && !d.isActive ? null : d;
          }
          if (where.code) {
            return (
              Object.values(deptCounters).find((d) => d.code === where.code) ||
              null
            );
          }
          return null;
        }),
        findMany: jest.fn(async () => Object.values(deptCounters)),
        create: jest.fn(async ({ data }: any) => {
          const id = `dept-${deptSeq++}`;
          deptCounters[id] = {
            id,
            code: data.code,
            name: data.name,
            locationId: data.locationId || null,
            nextSerial: 1,
            isActive: true,
          };
          return deptCounters[id];
        }),
      },
      $queryRaw: jest.fn(async (_strings: any, targetId: string) => {
        const dept = deptCounters[targetId];
        if (!dept) return [];
        const assignedSerial = dept.nextSerial;
        dept.nextSerial += 1;
        return [{ id: dept.id, code: dept.code, assignedSerial }];
      }),
      maintenanceRequest: {
        create: jest.fn(async ({ data }: any) => ({
          id: `req-${data.requestNumber}`,
          ...data,
        })),
      },
    };

    mockPrisma = {
      $transaction: jest.fn(async (cb: any) => cb(txClient)),
      asset: {
        findFirst: jest.fn(async ({ where }: any) =>
          where.id === 'asset-1' ? { id: 'asset-1', locationId: null } : null,
        ),
      },
      location: {
        findFirst: jest.fn(async ({ where }: any) => locations[where.id] || null),
      },
      userOrganization: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'uo-req',
          user: { name: 'Shop Operator', email: 'op@example.com' },
        }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      maintenanceRequest: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn(),
      },
    };

    service = new RequestsService(mockPrisma, {
      notifyAdminOfNewRequest: jest.fn(),
    } as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('auto-derives department code from selected location name and formats 0009 before 0010', async () => {
    jest.spyOn(TenancyContext, 'tryGetOrganizationId').mockReturnValue('org-1');

    const first = await service.create(
      { title: 'Press leak', assetId: 'asset-1', condition: 'BREAKDOWN', departmentLocationId: 'loc-form' } as any,
      'uo-req',
      'org-1',
    );
    const second = await service.create(
      { title: 'Die clamp loose', assetId: 'asset-1', condition: 'BREAKDOWN', departmentLocationId: 'loc-form' } as any,
      'uo-req',
      'org-1',
    );
    const third = await service.create(
      { title: 'CMM error', assetId: 'asset-1', condition: 'BREAKDOWN', departmentLocationId: 'loc-npd' } as any,
      'uo-req',
      'org-1',
    );

    expect(first.requestNumber).toBe('FORM/0001');
    expect(second.requestNumber).toBe('FORM/0002');
    expect(third.requestNumber).toBe('NPDQ/0001');
    expect(first.requestNumber! < second.requestNumber!).toBe(true);
  });

  it('disambiguates colliding auto-derived location prefixes and uses GENR fallback when no location is selected', async () => {
    jest.spyOn(TenancyContext, 'tryGetOrganizationId').mockReturnValue('org-1');

    const b1 = await service.create(
      { title: 'Roof fan', assetId: 'asset-1', condition: 'BREAKDOWN', departmentLocationId: 'loc-b1' } as any,
      'uo-req',
      'org-1',
    );
    const b2 = await service.create(
      { title: 'Dock door', assetId: 'asset-1', condition: 'BREAKDOWN', departmentLocationId: 'loc-b2' } as any,
      'uo-req',
      'org-1',
    );
    const general = await service.create(
      { title: 'General request', assetId: 'asset-1', condition: 'BREAKDOWN' } as any,
      'uo-req',
      'org-1',
    );

    expect(b1.requestNumber).toBe('BUIL/0001');
    expect(b2.requestNumber).toBe('BUI2/0001');
    expect(general.requestNumber).toBe('GENR/0001');
  });

  it('rejects raising a request without an Asset', async () => {
    jest.spyOn(TenancyContext, 'tryGetOrganizationId').mockReturnValue('org-1');
    await expect(
      service.create({ title: 'Missing asset' } as any, 'uo-req', 'org-1'),
    ).rejects.toThrow('Asset is required when raising a request.');
  });

  it('rejects raising a request without a Condition', async () => {
    jest.spyOn(TenancyContext, 'tryGetOrganizationId').mockReturnValue('org-1');
    mockPrisma.asset.findFirst.mockResolvedValue({ id: 'asset-1', locationId: null });
    await expect(
      service.create({ title: 'Missing condition', assetId: 'asset-1' } as any, 'uo-req', 'org-1'),
    ).rejects.toThrow('Condition is mandatory when raising a request.');
  });

  it('pre-fills Priority to HIGH when Condition is Breakdown or Unsafe, leaving other conditions untouched', async () => {
    jest.spyOn(TenancyContext, 'tryGetOrganizationId').mockReturnValue('org-1');
    mockPrisma.asset.findFirst.mockResolvedValue({ id: 'asset-1', locationId: null });

    const breakdownReq = await service.create(
      { title: 'Conveyor broke', assetId: 'asset-1', condition: 'BREAKDOWN' } as any,
      'uo-req',
      'org-1',
    );
    expect(breakdownReq.priority).toBe('HIGH');

    const unsafeReq = await service.create(
      { title: 'Exposed wire', assetId: 'asset-1', condition: 'UNSAFE' } as any,
      'uo-req',
      'org-1',
    );
    expect(unsafeReq.priority).toBe('HIGH');

    const degradedReq = await service.create(
      { title: 'Slight vibration', assetId: 'asset-1', condition: 'DEGRADED' } as any,
      'uo-req',
      'org-1',
    );
    expect(degradedReq.priority).toBe('MEDIUM');
  });

  describe('findAll backend scope and column filters', () => {
    beforeEach(() => {
      mockPrisma.maintenanceRequest.findMany.mockResolvedValue([]);
      mockPrisma.maintenanceRequest.count.mockResolvedValue(0);
    });

    it('defaults scope to OPEN, excluding CLOSED, CANCELLED, and REJECTED statuses', async () => {
      await TenancyContext.run({ organizationId: 'org-1' }, async () => {
        await service.findAll({} as any);
      });

      expect(mockPrisma.maintenanceRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: expect.arrayContaining([
              { organizationId: 'org-1' },
              { deletedAt: null },
              { status: { notIn: ['CLOSED', 'CANCELLED', 'REJECTED'] } },
            ]),
          }),
        }),
      );
    });

    it('filters for CLOSED history when scope is CLOSED', async () => {
      await TenancyContext.run({ organizationId: 'org-1' }, async () => {
        await service.findAll({ scope: 'CLOSED' } as any);
      });

      expect(mockPrisma.maintenanceRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: expect.arrayContaining([
              { organizationId: 'org-1' },
              { deletedAt: null },
              { status: { in: ['CLOSED', 'CANCELLED', 'REJECTED'] } },
            ]),
          }),
        }),
      );
    });

    it('does not constrain status when scope is ALL to pull full history', async () => {
      await TenancyContext.run({ organizationId: 'org-1' }, async () => {
        await service.findAll({ scope: 'ALL' } as any);
      });

      const callArgs = mockPrisma.maintenanceRequest.findMany.mock.calls.find((c: any) => c[0]?.where?.AND)?.[0];
      const andArr = callArgs.where.AND;
      const statusCondition = andArr.find((c: any) => c.status);
      expect(statusCondition).toBeUndefined();
    });

    it('filters by comma-separated condition, priority, and departmentId at the database layer', async () => {
      await TenancyContext.run({ organizationId: 'org-1' }, async () => {
        await service.findAll({
          condition: 'BREAKDOWN,UNSAFE',
          priority: 'HIGH',
          departmentId: 'dept-prod',
        } as any);
      });

      expect(mockPrisma.maintenanceRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: expect.arrayContaining([
              { condition: { in: ['BREAKDOWN', 'UNSAFE'] } },
              { priority: { in: ['HIGH'] } },
              { departmentId: { in: ['dept-prod'] } },
            ]),
          }),
        }),
      );
    });
  });
});
