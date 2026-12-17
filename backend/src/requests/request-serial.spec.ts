import { BadRequestException } from '@nestjs/common';
import { RequestsService } from './requests.service';
import { RequestSortField } from './dto/request-query.dto';
import { TenancyContext } from '../common/tenancy.context';

describe('Request Continuous Serial & Requester Department Logic', () => {
  let service: RequestsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      organization: { findFirst: jest.fn() },
      asset: { findFirst: jest.fn() },
      location: { findFirst: jest.fn() },
      department: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      userOrganization: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      maintenanceRequest: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        count: jest.fn(),
      },
      $queryRaw: jest.fn(),
      $transaction: jest.fn((cb: any) => cb(mockPrisma)),
    };

    const mockNotifications: any = {
      notifyAdminOfNewRequest: jest.fn().mockResolvedValue(true),
    };

    service = new RequestsService(mockPrisma, mockNotifications);
  });

  it('allocates a 4-digit zero-padded continuous numeric serial (e.g. 1 -> 0001) and saves it as Int', async () => {
    mockPrisma.asset.findFirst.mockResolvedValue({ id: 'asset-1', locationId: null });
    mockPrisma.department.findFirst.mockResolvedValue({
      id: 'dept-prod',
      code: 'PROD',
      isMaintenance: false,
      isActive: true,
    });
    mockPrisma.$queryRaw.mockResolvedValue([
      { id: 'dept-prod', code: 'PROD', assignedSerial: 1 },
    ]);
    mockPrisma.maintenanceRequest.create.mockImplementation((args: any) => ({
      id: 'req-1',
      ...args.data,
    }));

    const result = await service.create(
      {
        title: 'Packaging Line Issue',
        assetId: 'asset-1',
        condition: 'BREAKDOWN',
        departmentId: 'dept-prod',
      } as any,
      'user-org-1',
      'org-1',
    );

    expect(mockPrisma.maintenanceRequest.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          departmentId: 'dept-prod',
          requestNumber: 'PROD/0001',
          serial: 1,
        }),
      }),
    );
    expect(result.serial).toBe(1);
    expect(result.requestNumber).toBe('PROD/0001');
  });

  it('expands beyond 9999 to 10000 without truncation and keeps continuous sequence', async () => {
    mockPrisma.asset.findFirst.mockResolvedValue({ id: 'asset-1', locationId: null });
    mockPrisma.department.findFirst.mockResolvedValue({
      id: 'dept-ops',
      code: 'OPS',
      isMaintenance: false,
      isActive: true,
    });
    mockPrisma.$queryRaw.mockResolvedValue([
      { id: 'dept-ops', code: 'OPS', assignedSerial: 10000 },
    ]);
    mockPrisma.maintenanceRequest.create.mockImplementation((args: any) => ({
      id: 'req-10000',
      ...args.data,
    }));

    const result = await service.create(
      {
        title: 'Sensor Calibration',
        assetId: 'asset-1',
        condition: 'BREAKDOWN',
        departmentId: 'dept-ops',
      } as any,
      'user-org-1',
      'org-1',
    );

    expect(mockPrisma.maintenanceRequest.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          requestNumber: 'OPS/10000',
          serial: 10000,
        }),
      }),
    );
    expect(result.serial).toBe(10000);
    expect(result.requestNumber).toBe('OPS/10000');
  });

  it('strictly rejects or bypasses Maintenance department (isMaintenance: true) as requester department', async () => {
    mockPrisma.asset.findFirst.mockResolvedValue({ id: 'asset-1', locationId: null });
    // First lookup: explicit departmentId requested was Maintenance -> findFirst returns null because isMaintenance: false filter
    mockPrisma.department.findFirst
      .mockResolvedValueOnce(null) // Not accepted because isMaintenance: false
      .mockResolvedValueOnce({ id: 'dept-genr', code: 'GENR', isMaintenance: false }); // Fallback to non-maintenance

    mockPrisma.$queryRaw.mockResolvedValue([
      { id: 'dept-genr', code: 'GENR', assignedSerial: 55 },
    ]);
    mockPrisma.maintenanceRequest.create.mockImplementation((args: any) => ({
      id: 'req-55',
      ...args.data,
    }));

    const result = await service.create(
      {
        title: 'HVAC Vent Clutter',
        assetId: 'asset-1',
        condition: 'BREAKDOWN',
        departmentId: 'maint-dept-uuid',
      } as any,
      'user-org-1',
      'org-1',
    );

    // Fallback was used to guarantee a non-maintenance requester department
    expect(result.departmentId).toBe('dept-genr');
    expect(result.requestNumber).toBe('GENR/0055');
    expect(result.serial).toBe(55);
  });

  it('orders by serial number for RequestSortField.SERIAL and RequestSortField.REQUEST_NUMBER so 10000 sorts after 9999', async () => {
    mockPrisma.maintenanceRequest.findMany.mockResolvedValue([]);
    mockPrisma.maintenanceRequest.count.mockResolvedValue(0);

    await TenancyContext.run({ organizationId: 'org-1' }, async () => {
      await service.findAll({
        sortBy: RequestSortField.REQUEST_NUMBER,
        sortOrder: 'asc',
      } as any);
    });

    expect(mockPrisma.maintenanceRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ serial: 'asc' }, { requestNumber: 'asc' }],
      }),
    );
  });
});
