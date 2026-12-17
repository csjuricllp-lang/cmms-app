import { Test, TestingModule } from '@nestjs/testing';
import { RequestsService } from './requests.service';
import { PrismaService } from '../prisma/prisma.service';
import { BadRequestException } from '@nestjs/common';

import { NotificationsService } from '../notifications/notifications.service';

describe('Public Maintenance Requests Security (C2 Audit Fix)', () => {
  let service: RequestsService;

  const mockPrisma = {
    organization: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    asset: {
      findFirst: jest.fn(),
    },
    location: {
      findFirst: jest.fn(),
    },
    maintenanceRequest: {
      create: jest.fn(),
    },
    department: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
    userOrganization: {
      findMany: jest.fn().mockResolvedValue([]),
    },
  };

  const mockNotifications = {
    create: jest.fn().mockResolvedValue(true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RequestsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();

    service = module.get<RequestsService>(RequestsService);
    jest.clearAllMocks();
  });

  it('should REJECT public request if assetId belongs to a different organization (Cross-Tenant Linkage Blocked)', async () => {
    mockPrisma.organization.findFirst.mockResolvedValue({ id: 'org-A' });
    // Asset findFirst returns null because asset belongs to org-B
    mockPrisma.asset.findFirst.mockResolvedValue(null);

    await expect(
      service.createPublic({
        organizationId: 'org-A',
        assetId: 'org-B-asset-uuid',
        title: 'Broken HVAC',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(mockPrisma.asset.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'org-B-asset-uuid',
        organizationId: 'org-A',
        deletedAt: null,
      },
      select: { id: true, locationId: true },
    });
  });

  it('should REJECT public request if locationId belongs to a different organization', async () => {
    mockPrisma.organization.findFirst.mockResolvedValue({ id: 'org-A' });
    mockPrisma.location.findFirst.mockResolvedValue(null);

    await expect(
      service.createPublic({
        organizationId: 'org-A',
        locationId: 'org-B-location-uuid',
        title: 'Leaking pipe',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('should ALLOW public request and return SANITIZED response when asset belongs to the target organization', async () => {
    mockPrisma.organization.findFirst.mockResolvedValue({ id: 'org-A' });
    mockPrisma.asset.findFirst.mockResolvedValue({ id: 'valid-asset-id' });
    mockPrisma.department.findFirst.mockResolvedValue({ id: 'dept-genr' });
    mockPrisma.$queryRaw.mockResolvedValue([
      { id: 'dept-genr', code: 'GENR', assignedSerial: 1 },
    ]);
    mockPrisma.$transaction.mockImplementation((cb: any) => cb(mockPrisma));
    mockPrisma.maintenanceRequest.create.mockResolvedValue({
      id: 'req-100',
      requestNumber: 'GENR/0001',
      status: 'TO_ACKNOWLEDGE',
      createdAt: new Date('2026-07-23T10:00:00Z'),
    });

    const result = await service.createPublic({
      organizationId: 'org-A',
      assetId: 'valid-asset-id',
      title: 'Broken Conveyor Belt',
      description: 'Belt #3 is slipping',
      condition: 'BREAKDOWN' as any,
    });

    expect(mockPrisma.maintenanceRequest.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          condition: 'BREAKDOWN',
          status: 'TO_ACKNOWLEDGE',
        }),
      }),
    );

    expect(result).toEqual({
      message: 'Maintenance request submitted successfully.',
      requestId: 'req-100',
      requestNumber: 'GENR/0001',
      status: 'TO_ACKNOWLEDGE',
      submittedAt: expect.any(Date),
    });

    // Verify it never echoes foreign or internal entity objects back
    expect(result).not.toHaveProperty('asset');
    expect(result).not.toHaveProperty('location');
  });
});
