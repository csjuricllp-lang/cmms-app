import { NotFoundException, BadRequestException } from '@nestjs/common';
import { AssetsService } from '../assets/assets.service';
import { TenancyContext } from './tenancy.context';

describe('Tenant Isolation Verification (Multi-Module)', () => {
  const TENANT_A = 'org-tenant-alpha-111';
  const TENANT_B = 'org-tenant-bravo-222';

  describe('Assets Module - Multi-Tenancy Boundary Enforcement', () => {
    let service: AssetsService;
    let mockPrisma: any;
    let mockGateway: any;
    let mockEventEmitter: any;

    beforeEach(() => {
      mockPrisma = {
        asset: {
          findMany: jest.fn(),
          findFirst: jest.fn(),
          count: jest.fn(),
          create: jest.fn(),
          update: jest.fn(),
        },
        location: {
          findFirst: jest.fn(),
        },
        vendor: {
          findFirst: jest.fn(),
        },
        customer: {
          findFirst: jest.fn(),
        },
        category: {
          findFirst: jest.fn(),
        },
        team: {
          findFirst: jest.fn(),
        },
        organizationSubscription: {
          findUnique: jest.fn().mockResolvedValue(null),
        },
      };

      mockGateway = {
        notifyAssetDown: jest.fn(),
        notifyAssetCreated: jest.fn(),
        notifyAssetUpdated: jest.fn(),
      };

      mockEventEmitter = {
        emit: jest.fn(),
      };

      service = new AssetsService(
        mockPrisma,
        mockGateway,
        mockEventEmitter,
      );
    });

    it('Tenant A cannot list Tenant B assets (findAll scopes where to organizationId)', async () => {
      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'user-a',
          userOrgId: 'user-org-a',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          mockPrisma.asset.findMany.mockResolvedValue([
            { id: 'asset-1', name: 'Alpha Pump', organizationId: TENANT_A },
          ]);
          mockPrisma.asset.count.mockResolvedValue(1);

          const result = await service.findAll({});

          expect(mockPrisma.asset.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
              where: expect.objectContaining({
                organizationId: TENANT_A,
                deletedAt: null,
              }),
            }),
          );
          expect(result[0].organizationId).toBe(TENANT_A);
        },
      );
    });

    it('Changing a record ID cannot expose another tenant data (findOne throws NotFoundException for cross-tenant ID)', async () => {
      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'user-a',
          userOrgId: 'user-org-a',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          // findFirst returns null because organizationId doesn't match
          mockPrisma.asset.findFirst.mockResolvedValue(null);

          await expect(service.findOne('asset-bravo-id')).rejects.toThrow(
            NotFoundException,
          );

          expect(mockPrisma.asset.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({
              where: expect.objectContaining({
                id: 'asset-bravo-id',
                organizationId: TENANT_A,
                deletedAt: null,
              }),
            }),
          );
        },
      );
    });

    it('Updates cannot affect another tenant records', async () => {
      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'user-a',
          userOrgId: 'user-org-a',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          // Tenant A attempts to update Tenant B's asset
          mockPrisma.asset.findFirst.mockResolvedValue(null);

          await expect(
            service.update('asset-bravo-id', { name: 'Hacked Name' }),
          ).rejects.toThrow(NotFoundException);

          expect(mockPrisma.asset.update).not.toHaveBeenCalled();
        },
      );
    });

    it('Deletes cannot affect another tenant records', async () => {
      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'user-a',
          userOrgId: 'user-org-a',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          // Tenant A attempts to delete Tenant B's asset
          mockPrisma.asset.findFirst.mockResolvedValue(null);

          await expect(service.remove('asset-bravo-id')).rejects.toThrow(
            NotFoundException,
          );

          expect(mockPrisma.asset.update).not.toHaveBeenCalled();
        },
      );
    });

    it('Tenant-owned relations cannot reference another tenant records (cross-tenant locationId rejected)', async () => {
      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'user-a',
          userOrgId: 'user-org-a',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          // Location belongs to Tenant B, so looking up for Tenant A returns null
          mockPrisma.location.findFirst.mockResolvedValue(null);

          await expect(
            service.create({
              name: 'Alpha CNC Machine',
              locationId: 'bravo-secret-vault-loc',
            } as any),
          ).rejects.toThrow(BadRequestException);

          expect(mockPrisma.asset.create).not.toHaveBeenCalled();
        },
      );
    });
  });

  describe('Work Orders Module - Multi-Tenancy Boundary Enforcement', () => {
    let woService: any;
    let mockPrisma: any;

    beforeEach(() => {
      mockPrisma = {
        workOrder: {
          findMany: jest.fn(),
          findFirst: jest.fn(),
          count: jest.fn(),
          create: jest.fn(),
          update: jest.fn(),
        },
        vendor: {
          findFirst: jest.fn(),
        },
      };

      const { WorkOrdersService } = require('../work-orders/work-orders.service');
      woService = new WorkOrdersService(
        mockPrisma,
        { notifyWorkOrderCreated: jest.fn(), notifyWorkOrderUpdated: jest.fn() } as any,
        { notifyAssignment: jest.fn(), notifyStatusChange: jest.fn() } as any,
        { emit: jest.fn() } as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
      );
    });

    it('Tenant A cannot list Tenant B work orders (findAll scopes to organizationId)', async () => {
      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'user-a',
          userOrgId: 'user-org-a',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          mockPrisma.workOrder.findMany.mockResolvedValue([
            { id: 'wo-1', title: 'Alpha Repair', organizationId: TENANT_A },
          ]);
          mockPrisma.workOrder.count.mockResolvedValue(1);

          const result = await woService.findAll({});

          expect(mockPrisma.workOrder.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
              where: expect.objectContaining({
                organizationId: TENANT_A,
                deletedAt: null,
              }),
            }),
          );
          expect(result[0].organizationId).toBe(TENANT_A);
        },
      );
    });

    it('Changing a work order record ID cannot expose another tenant data (findOne throws NotFoundException)', async () => {
      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'user-a',
          userOrgId: 'user-org-a',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          mockPrisma.workOrder.findFirst.mockResolvedValue(null);

          await expect(woService.findOne('wo-bravo-id')).rejects.toThrow(
            NotFoundException,
          );

          expect(mockPrisma.workOrder.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({
              where: expect.objectContaining({
                id: 'wo-bravo-id',
                organizationId: TENANT_A,
              }),
            }),
          );
        },
      );
    });

    it('Updates cannot affect another tenant work order', async () => {
      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'user-a',
          userOrgId: 'user-org-a',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          mockPrisma.workOrder.findFirst.mockResolvedValue(null);

          await expect(
            woService.update('wo-bravo-id', { title: 'Hacked WO' }),
          ).rejects.toThrow(NotFoundException);

          expect(mockPrisma.workOrder.update).not.toHaveBeenCalled();
        },
      );
    });

    it('Deletes cannot affect another tenant work order', async () => {
      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'user-a',
          userOrgId: 'user-org-a',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          mockPrisma.workOrder.findFirst.mockResolvedValue(null);

          await expect(woService.remove('wo-bravo-id')).rejects.toThrow(
            NotFoundException,
          );

          expect(mockPrisma.workOrder.update).not.toHaveBeenCalled();
        },
      );
    });

    it('Tenant-owned relations cannot reference another tenant records (cross-tenant assetId rejected)', async () => {
      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'user-a',
          userOrgId: 'user-org-a',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          mockPrisma.asset = { findUnique: jest.fn().mockResolvedValue(null) };

          await expect(
            woService.create({
              title: 'Fix Compressor',
              assetId: 'bravo-asset-id',
            } as any),
          ).rejects.toThrow(NotFoundException);

          expect(mockPrisma.workOrder.create).not.toHaveBeenCalled();
        },
      );
    });
  });
});

