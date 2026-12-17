import { Test, TestingModule } from '@nestjs/testing';
import { PreventiveMaintenanceController } from './preventive-maintenance.controller';
import { PreventiveMaintenanceService } from './preventive-maintenance.service';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { ModuleAccessGuard } from '../auth/guards/module-access.guard';

describe('PreventiveMaintenanceController', () => {
  let controller: PreventiveMaintenanceController;
  const service = {
    processDueSchedules: jest.fn().mockResolvedValue(2),
    getTechnicianWorkload: jest.fn().mockResolvedValue({ technicians: [] }),
    remove: jest.fn().mockResolvedValue({ message: 'ok' }),
  };

  beforeEach(async () => {
    const allow = { canActivate: () => true };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PreventiveMaintenanceController],
      providers: [{ provide: PreventiveMaintenanceService, useValue: service }],
    })
      .overrideGuard(PermissionsGuard)
      .useValue(allow)
      .overrideGuard(ModuleAccessGuard)
      .useValue(allow)
      .compile();

    controller = module.get<PreventiveMaintenanceController>(
      PreventiveMaintenanceController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('runs PM generation on request', async () => {
    await expect(controller.triggerProcess()).resolves.toBe(2);
    expect(service.processDueSchedules).toHaveBeenCalled();
  });

  it('passes the chosen day to technician workload', async () => {
    await controller.getTechnicianWorkload('2026-12-09');
    expect(service.getTechnicianWorkload).toHaveBeenCalledWith('2026-12-09');
  });
});
