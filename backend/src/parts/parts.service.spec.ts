import { Test, TestingModule } from '@nestjs/testing';
import { PartsService } from './parts.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TenancyContext } from '../common/tenancy.context';

describe('PartsService - Multi-Tenant Functional Tests', () => {
  let service: PartsService;
  let mockPrisma: any;
  let mockNotifications: any;

  beforeEach(async () => {
    mockPrisma = {
      part: {
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'part-1', ...data })),
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
      },
      location: {
        findFirst: jest.fn().mockResolvedValue({ id: 'loc-1', organizationId: 'tenant-123' }),
      },
      inventoryLine: {
        create: jest.fn().mockResolvedValue({ id: 'inv-1' }),
      },
      inventoryTransaction: {
        create: jest.fn().mockResolvedValue({ id: 'tx-1' }),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
      },
      $transaction: jest.fn().mockImplementation((cb) => (typeof cb === 'function' ? cb(mockPrisma) : Promise.all(cb))),
    };

    mockNotifications = {
      createNotification: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PartsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();

    service = module.get<PartsService>(PartsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('create() should enforce tenant scoping on new part creation', async () => {
    await TenancyContext.runAsync({ organizationId: 'tenant-123' } as any, async () => {
      const result = await service.create({
        name: 'Hydraulic Seal 50mm',
        partNumber: 'SEAL-HYD-50',
        quantity: 10,
        cost: 15.5,
      } as any);

      expect(result).toBeDefined();
      expect(mockPrisma.part.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            organizationId: 'tenant-123',
            name: 'Hydraulic Seal 50mm',
            partNumber: 'SEAL-HYD-50',
          }),
        }),
      );
    });
  });

  it('findByBarcode() should strictly find parts scoped to organizationId', async () => {
    mockPrisma.part.findFirst.mockResolvedValue({
      id: 'part-1',
      name: 'Hydraulic Seal 50mm',
      barcode: 'BAR-50MM',
      organizationId: 'tenant-123',
    });

    await TenancyContext.runAsync({ organizationId: 'tenant-123' } as any, async () => {
      const part = await service.findByBarcode('BAR-50MM');
      expect(part).toBeDefined();
      expect(mockPrisma.part.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            barcode: 'BAR-50MM',
            organizationId: 'tenant-123',
          }),
        }),
      );
    });
  });
});
