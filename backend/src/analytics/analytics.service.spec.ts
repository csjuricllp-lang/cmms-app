import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsService } from './analytics.service';
import { PrismaService } from '../prisma/prisma.service';
import { SLAService } from '../sla/sla.service';

describe('AnalyticsService', () => {
  let service: AnalyticsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        {
          provide: PrismaService,
          useValue: {
            asset: { count: jest.fn(), groupBy: jest.fn(), findMany: jest.fn() },
            workOrder: { count: jest.fn(), groupBy: jest.fn(), findMany: jest.fn(), aggregate: jest.fn() },
            maintenanceRequest: { count: jest.fn() },
            userOrganization: { count: jest.fn(), findMany: jest.fn() },
            location: { count: jest.fn(), findMany: jest.fn() },
            part: { findMany: jest.fn() },
            $queryRaw: jest.fn().mockResolvedValue([]),
          },
        },
        {
          provide: SLAService,
          useValue: {
            calculateMWT: jest.fn().mockReturnValue(0),
          },
        },
      ],
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
