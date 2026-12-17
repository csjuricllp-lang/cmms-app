import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ShiftsService } from './shifts.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/permissions/permission.enum';
import { ModuleAccessGuard } from '../auth/guards/module-access.guard';
import { RequireModule } from '../auth/decorators/require-module.decorator';

@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleAccessGuard)
@RequireModule('shifts')
@Controller('shifts')
export class ShiftsController {
  constructor(private readonly shiftsService: ShiftsService) {}

  @RequirePermissions(
    Permission.MANAGE_SETTINGS,
    Permission.MANAGE_USERS,
    Permission.READ_WORK_ORDER,
    Permission.READ_ALL_WORK_ORDERS,
    Permission.ACCESS_DASHBOARD,
  )
  @Get()
  findAll(@Request() req) {
    const organizationId = req.user.organizationId;
    return this.shiftsService.findAll(organizationId);
  }

  @RequirePermissions(
    Permission.MANAGE_SETTINGS,
    Permission.MANAGE_USERS,
    Permission.READ_WORK_ORDER,
    Permission.READ_ALL_WORK_ORDERS,
    Permission.ACCESS_DASHBOARD,
  )
  @Get(':id')
  findOne(@Request() req, @Param('id') id: string) {
    const organizationId = req.user.organizationId;
    return this.shiftsService.findOne(id, organizationId);
  }

  @RequirePermissions(
    Permission.MANAGE_SETTINGS,
    Permission.MANAGE_USERS,
    Permission.CREATE_WORK_ORDER,
  )
  @Post()
  create(
    @Request() req,
    @Body()
    data: {
      name: string;
      startTime: string;
      endTime: string;
      workDays: number[];
      color?: string;
      userIds?: string[];
    },
  ) {
    const organizationId = req.user.organizationId;
    return this.shiftsService.create(organizationId, data);
  }

  @RequirePermissions(
    Permission.MANAGE_SETTINGS,
    Permission.MANAGE_USERS,
    Permission.UPDATE_WORK_ORDER,
  )
  @Patch(':id')
  update(
    @Request() req,
    @Param('id') id: string,
    @Body()
    data: {
      name?: string;
      startTime?: string;
      endTime?: string;
      workDays?: number[];
      color?: string;
      userIds?: string[];
    },
  ) {
    const organizationId = req.user.organizationId;
    return this.shiftsService.update(id, organizationId, data);
  }

  @RequirePermissions(
    Permission.MANAGE_SETTINGS,
    Permission.MANAGE_USERS,
    Permission.DELETE_WORK_ORDER,
  )
  @Delete(':id')
  delete(@Request() req, @Param('id') id: string) {
    const organizationId = req.user.organizationId;
    return this.shiftsService.delete(id, organizationId);
  }
}
