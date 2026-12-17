import { Test, TestingModule } from '@nestjs/testing';
import { PurchaseOrdersService } from './purchase-orders.service';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { TenancyContext } from '../common/tenancy.context';

describe('PurchaseOrdersService - Bulk Generate & Multi-Tenant Isolation', () => {
  let service: PurchaseOrdersService;
  let mockPrisma: any;
  let mockMail: any;

  beforeEach(async () => {
    mockPrisma = {
      part: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'part-1',
            name: 'Air Filter',
            cost: 25,
            partVendors: [{ vendorId: 'vendor-1', Vendor: { id: 'vendor-1', name: 'Filter Corp' } }],
          },
        ]),
      },
      purchaseOrder: {
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'po-generated-1', ...data })),
      },
      setting: {
        findMany: jest.fn().mockResolvedValue([]),
        upsert: jest.fn().mockResolvedValue({}),
      },
      pONumberSequence: {
        upsert: jest.fn().mockResolvedValue({ nextNumber: 101 }),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
      },
      $transaction: jest.fn().mockImplementation((cb) => (typeof cb === 'function' ? cb(mockPrisma) : Promise.all(cb))),
    };

    mockMail = {
      sendMail: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PurchaseOrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: MailService, useValue: mockMail },
      ],
    }).compile();

    service = module.get<PurchaseOrdersService>(PurchaseOrdersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('bulkGenerate() should group low stock parts by vendor and generate POs under active tenant', async () => {
    await TenancyContext.runAsync({ organizationId: 'tenant-123' } as any, async () => {
      const result = await service.bulkGenerate({
        partRequests: [{ partId: 'part-1', quantity: 15 }],
      });

      expect(result).toBeDefined();
      expect(result.poCount).toBe(1);
      expect(mockPrisma.purchaseOrder.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            organizationId: 'tenant-123',
            vendorId: 'vendor-1',
            status: 'DRAFT',
          }),
        }),
      );
    });
  });
});
