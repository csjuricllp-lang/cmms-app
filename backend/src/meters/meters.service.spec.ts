import { Test, TestingModule } from '@nestjs/testing';
import { MetersService } from './meters.service';
import { PrismaService } from '../prisma/prisma.service';
import { TenancyContext } from '../common/tenancy.context';
import { PreventiveMaintenanceService } from '../preventive-maintenance/preventive-maintenance.service';

const asOrg = <T>(fn: () => Promise<T>) =>
  TenancyContext.runAsync(
    {
      organizationId: 'org-1',
      userId: 'u1',
      userOrgId: 'uo1',
      role: 'ADMIN',
      teamIds: [],
      locationIds: [],
      permissions: [],
    } as any,
    fn,
  );

describe('MetersService', () => {
  let service: MetersService;
  let prisma: any;
  let pm: any;

  beforeEach(async () => {
    prisma = {
      meterReading: { create: jest.fn().mockResolvedValue({ id: 'r1', value: 520 }) },
      meter: { update: jest.fn().mockResolvedValue({}) },
      pMSchedule: { findMany: jest.fn().mockResolvedValue([]) },
    };
    pm = { processMeterSchedules: jest.fn().mockResolvedValue(1) };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MetersService,
        { provide: PrismaService, useValue: prisma },
        { provide: PreventiveMaintenanceService, useValue: pm },
      ],
    }).compile();

    service = module.get<MetersService>(MetersService);
    jest
      .spyOn(service, 'findOne')
      .mockResolvedValue({ id: 'm1', currentValue: 480, organizationId: 'org-1' } as any);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('a reading that reaches a meter PM limit starts PM generation', async () => {
    prisma.pMSchedule.findMany.mockResolvedValue([
      { id: 'pm-due', nextMeterReading: 500, meterTriggerType: 'INTERVAL' },
      { id: 'pm-later', nextMeterReading: 750, meterTriggerType: 'INTERVAL' },
    ]);

    const res = await asOrg(() => service.addReading({ meterId: 'm1', value: 520 }));

    expect(res.triggeredPMs.map((s: any) => s.id)).toEqual(['pm-due']);
    await new Promise((r) => setImmediate(r));
    expect(pm.processMeterSchedules).toHaveBeenCalled();
  });

  it('a reading below every limit does not start PM generation', async () => {
    prisma.pMSchedule.findMany.mockResolvedValue([
      { id: 'pm-later', nextMeterReading: 750, meterTriggerType: 'INTERVAL' },
    ]);

    const res = await asOrg(() => service.addReading({ meterId: 'm1', value: 520 }));

    expect(res.triggeredPMs).toEqual([]);
    expect(pm.processMeterSchedules).not.toHaveBeenCalled();
  });
});
