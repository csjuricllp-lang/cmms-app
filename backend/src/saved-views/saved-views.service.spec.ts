import { Test, TestingModule } from '@nestjs/testing';
import { SavedViewsService } from './saved-views.service';
import { PrismaService } from '../prisma/prisma.service';
import { ForbiddenException } from '@nestjs/common';
import { TenancyContext } from '../common/tenancy.context';

describe('SavedViewsService', () => {
  let service: SavedViewsService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      savedView: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SavedViewsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<SavedViewsService>(SavedViewsService);
    jest.spyOn(TenancyContext, 'organizationId', 'get').mockReturnValue('test-org-id');
  });

  describe('create', () => {
    it('allows OWNER to create shared reports', async () => {
      prisma.savedView.create.mockResolvedValue({ id: 'view-1', name: 'Shared Report' });

      const result = await service.create('user-1', 'OWNER', {
        name: 'Shared Report',
        entityType: 'ANALYTICS_REPORT',
        config: { dimension: 'type', metric: 'workOrderCount' },
        isShared: true,
      });

      expect(result).toEqual({ id: 'view-1', name: 'Shared Report' });
      expect(prisma.savedView.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            isShared: true,
            userId: 'user-1',
            organizationId: 'test-org-id',
          }),
        }),
      );
    });

    it('blocks regular TECHNICIAN from creating shared reports', async () => {
      await expect(
        service.create('user-2', 'TECHNICIAN', {
          name: 'Tech Shared Report',
          entityType: 'ANALYTICS_REPORT',
          config: {},
          isShared: true,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('update', () => {
    it('allows OWNER to update an existing shared report even if authored by someone else', async () => {
      prisma.savedView.findUnique.mockResolvedValue({
        id: 'view-2',
        userId: 'other-user',
        organizationId: 'test-org-id',
      });
      prisma.savedView.update.mockResolvedValue({ id: 'view-2', name: 'Updated Name' });

      const result = await service.update('owner-user', 'OWNER', 'view-2', {
        name: 'Updated Name',
      });

      expect(result.name).toBe('Updated Name');
    });

    it('prevents non-author non-admin from updating', async () => {
      prisma.savedView.findUnique.mockResolvedValue({
        id: 'view-2',
        userId: 'other-user',
        organizationId: 'test-org-id',
      });

      await expect(
        service.update('tech-user', 'TECHNICIAN', 'view-2', {
          name: 'Hacked Name',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('remove', () => {
    it('allows OWNER to delete a shared view', async () => {
      prisma.savedView.findUnique.mockResolvedValue({
        id: 'view-3',
        userId: 'other-user',
        organizationId: 'test-org-id',
      });
      prisma.savedView.delete.mockResolvedValue({ id: 'view-3' });

      const result = await service.remove('owner-user', 'OWNER', 'view-3');
      expect(result).toEqual({ id: 'view-3' });
    });
  });
});
