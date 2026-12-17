import { BadRequestException } from '@nestjs/common';
import { ImportService } from './import.service';
import { TenancyContext } from '../common/tenancy.context';
import * as XLSX from 'xlsx';

describe('ImportService - Multi-Tenant Security & Functional Isolation', () => {
  let service: ImportService;
  let mockPrisma: any;

  const TENANT_A = 'tenant-org-alpha-111';
  const TENANT_B = 'tenant-org-bravo-222';

  beforeEach(() => {
    mockPrisma = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      $queryRaw: jest.fn().mockResolvedValue([{ max: 1000 }]),
      workOrder: {
        create: jest.fn().mockResolvedValue({ id: 'wo-1' }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      location: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn().mockImplementation(({ data }) => ({ id: 'loc-' + Math.random(), ...data })),
        update: jest.fn(),
      },
      asset: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn().mockImplementation(({ data }) => ({ id: 'asset-' + Math.random(), ...data })),
      },
      part: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn().mockImplementation(({ data }) => ({ id: 'part-' + Math.random(), ...data })),
        update: jest.fn(),
      },
      inventoryLine: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: 'inv-1' }),
        update: jest.fn(),
      },
      customer: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'cust-1' }),
      },
      vendor: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'vend-1' }),
      },
      meter: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'meter-1' }),
        update: jest.fn(),
      },
      meterReading: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'mr-1' }),
      },
      pMSchedule: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'pm-1' }),
      },
      pMScheduleTemplate: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'pmt-1' }),
      },
      checklist: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'chk-1' }),
      },
      team: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'team-1' }),
      },
      user: {
        findUnique: jest.fn(),
        create: jest.fn().mockImplementation(({ data }) => ({ id: 'usr-new', ...data })),
        update: jest.fn().mockImplementation(({ data }) => ({ id: 'usr-existing', ...data })),
      },
      userOrganization: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'userorg-1' }),
        update: jest.fn().mockResolvedValue({ id: 'userorg-1' }),
      },
      usersOnTeams: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
        upsert: jest.fn().mockResolvedValue({}),
      },
      role: {
        findFirst: jest.fn().mockResolvedValue({ id: 'role-tech' }),
      },
    };

    service = new ImportService(mockPrisma);
  });

  const createMockFile = (rows: any[]): Express.Multer.File => {
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    return {
      fieldname: 'file',
      originalname: 'test.xlsx',
      encoding: '7bit',
      mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer,
      size: buffer.length,
    } as Express.Multer.File;
  };

  describe('Multi-Tenant Context Enforcement', () => {
    it('should throw BadRequestException if organizationId is missing in TenancyContext during import', async () => {
      const file = createMockFile([{ Title: 'Test WO' }]);

      // Running outside TenancyContext should throw
      await expect(service.processWorkOrders(file)).rejects.toThrow();
    });

    it('should strictly scope Work Order imports to the active organizationId', async () => {
      const file = createMockFile([
        {
          Title: 'Repair HVAC unit',
          Priority: 'High',
          Location: 'Building A',
          Asset: 'Rooftop HVAC',
        },
      ]);

      // Mock location and asset lookup returns null, so they get created
      mockPrisma.location.findFirst.mockResolvedValue(null);
      mockPrisma.asset.findFirst.mockResolvedValue(null);

      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'usr-1',
          userOrgId: 'uorg-1',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          const result = await service.processWorkOrders(file);
          expect(result.workOrdersCreated).toBe(1);

          // Verify Location lookup was scoped to TENANT_A
          expect(mockPrisma.location.findFirst).toHaveBeenCalledWith({
            where: { name: 'Building A', organizationId: TENANT_A },
          });

          // Verify Location creation was tagged with TENANT_A
          expect(mockPrisma.location.create).toHaveBeenCalledWith(
            expect.objectContaining({
              data: expect.objectContaining({
                name: 'Building A',
                organizationId: TENANT_A,
              }),
            }),
          );

          // Verify Asset lookup was scoped to TENANT_A
          expect(mockPrisma.asset.findFirst).toHaveBeenCalledWith({
            where: { name: 'Rooftop HVAC', organizationId: TENANT_A },
          });

          // Verify Work Order was created with TENANT_A
          expect(mockPrisma.workOrder.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
              title: 'Repair HVAC unit',
              organizationId: TENANT_A,
            }),
          });
        },
      );
    });

    it('should prevent cross-tenant Parent Location linkage during Location import', async () => {
      const file = createMockFile([
        {
          Name: 'Room 101',
          Type: 'Room',
          'Parent Location': 'Building From Another Tenant',
        },
      ]);

      // When looking up parent location, it queries with active tenant TENANT_A
      mockPrisma.location.findFirst.mockImplementation(({ where }) => {
        // If query looks for parent in TENANT_A, return null (does not exist in this tenant)
        if (where.name === 'Building From Another Tenant' && where.organizationId === TENANT_A) {
          return null;
        }
        return null;
      });

      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'usr-1',
          userOrgId: 'uorg-1',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          await service.processLocations(file);

          // Parent lookup MUST include organizationId: TENANT_A
          expect(mockPrisma.location.findFirst).toHaveBeenCalledWith({
            where: { name: 'Building From Another Tenant', organizationId: TENANT_A },
          });

          // Created room should have parentId: null because parent does not belong to TENANT_A
          expect(mockPrisma.location.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
              name: 'Room 101',
              parentId: null,
              organizationId: TENANT_A,
            }),
          });
        },
      );
    });

    it('should strictly isolate locationRefs in People import to prevent cross-tenant assignment', async () => {
      const file = createMockFile([
        {
          'First Name': 'Alice',
          'Last Name': 'Engineer',
          Email: 'alice@example.com',
          'Location Names': 'Facility X, Malicious Site',
        },
      ]);

      mockPrisma.user.findUnique.mockResolvedValue({ id: 'usr-alice', email: 'alice@example.com' });
      mockPrisma.userOrganization.findFirst.mockResolvedValue(null);
      mockPrisma.userOrganization.create.mockResolvedValue({ id: 'uorg-alice' });

      // Mock location.findMany returns ONLY locations belonging to TENANT_A
      mockPrisma.location.findMany.mockImplementation(({ where }) => {
        expect(where.organizationId).toBe(TENANT_A);
        return [{ id: 'loc-legit-1', name: 'Facility X', organizationId: TENANT_A }];
      });

      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'usr-1',
          userOrgId: 'uorg-1',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          const result = await service.processTeamsAndPersonnel(file);
          expect(result.usersCreated).toBe(1);

          // Verify location query strictly checked organizationId: TENANT_A
          expect(mockPrisma.location.findMany).toHaveBeenCalledWith({
            where: {
              name: { in: ['Facility X', 'Malicious Site'] },
              organizationId: TENANT_A,
            },
          });

          // Verify user was only connected to the legitimate tenant location
          expect(mockPrisma.userOrganization.update).toHaveBeenCalledWith({
            where: { id: 'uorg-alice' },
            data: {
              locationRefs: {
                connect: [{ id: 'loc-legit-1' }],
              },
            },
          });
        },
      );
    });
  });

  describe('Multi-Tenant Export Isolation', () => {
    it('should query only the active organizationId when generating export for any dataset', async () => {
      mockPrisma.workOrder.findMany.mockResolvedValue([
        {
          workOrderNo: 101,
          title: 'Tenant Alpha WO',
          status: 'OPEN',
          priority: 'HIGH',
          maintenanceType: 'REACTIVE',
          dueDate: new Date('2026-11-01'),
          location: { name: 'Alpha Plant' },
          asset: { name: 'Chiller Alpha' },
          assignedTo: { user: { name: 'John Doe' } },
          assignedTeam: { name: 'Team Alpha' },
        },
      ]);

      await TenancyContext.runAsync(
        {
          organizationId: TENANT_A,
          userId: 'usr-1',
          userOrgId: 'uorg-1',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          const buffer = await service.generateExportForDataSet('work-orders');
          expect(buffer).toBeDefined();

          // Verify DB query strictly filtered by organizationId: TENANT_A
          expect(mockPrisma.workOrder.findMany).toHaveBeenCalledWith({
            where: { organizationId: TENANT_A },
            include: expect.any(Object),
          });
        },
      );
    });

    it('should never leak records from another tenant when exporting users', async () => {
      mockPrisma.userOrganization.findMany.mockResolvedValue([]);

      await TenancyContext.runAsync(
        {
          organizationId: TENANT_B,
          userId: 'usr-2',
          userOrgId: 'uorg-2',
          role: 'ADMIN',
          teamIds: [],
          locationIds: [],
          permissions: ['ALL'],
        },
        async () => {
          const buffer = await service.generateExportForDataSet('people');
          expect(buffer).toBeDefined();

          // Verify query requested only TENANT_B
          expect(mockPrisma.userOrganization.findMany).toHaveBeenCalledWith({
            where: { organizationId: TENANT_B },
            include: expect.any(Object),
          });
        },
      );
    });
  });

  describe('Template Security', () => {
    it('should generate generic templates containing no tenant data or private records', async () => {
      for (const dataset of [
        'work-orders',
        'locations',
        'assets',
        'parts',
        'inventory',
        'customers',
        'providers',
        'meters',
        'meter-readings',
        'meter-triggers',
        'checklists',
        'people',
        'teams',
      ]) {
        const buffer = await service.generateTemplateForDataSet(dataset);
        expect(buffer).toBeDefined();
        const workbook = XLSX.read(buffer, { type: 'buffer' });
        expect(workbook.SheetNames.length).toBeGreaterThan(0);
        const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);
        expect(rows.length).toBeGreaterThan(0);

        // Verify no raw database IDs from any real tenant exist in template sample data
        rows.forEach((r: any) => {
          expect(r).not.toHaveProperty('organizationId');
          expect(r).not.toHaveProperty('tenantId');
        });
      }
    });
  });
});
