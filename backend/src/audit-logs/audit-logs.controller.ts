import {
  Controller,
  Get,
  Query,
  UseGuards,
  Request,
  ForbiddenException,
} from '@nestjs/common';
import { AuditLogsService } from './audit-logs.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { AllowAnyRole } from '../auth/decorators/allow-any-role.decorator';
import { Permission } from '../auth/permissions/permission.enum';
import { ModuleAccessGuard } from '../auth/guards/module-access.guard';
import { RequireModule } from '../auth/decorators/require-module.decorator';

@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleAccessGuard)
@RequireModule('audit_logs')
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @RequirePermissions(Permission.MANAGE_SETTINGS)
  @Get()
  findAll(
    @Request() req,
    @Query('model') model?: string,
    @Query('userId') userId?: string,
    @Query('action') action?: string,
    @Query('search') search?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const role = req.user?.role?.toUpperCase();
    if (
      role !== 'OWNER' &&
      role !== 'ADMIN' &&
      role !== 'ADMINISTRATOR' &&
      role !== 'MAINTENANCE MANAGER' &&
      role !== 'MANAGEMENT' // Admin flag only: needs settings.manage
    ) {
      throw new ForbiddenException(
        'Only owners, administrators, and maintenance managers can view the audit log.',
      );
    }
    return this.auditLogsService.findAll(
      model,
      userId,
      action,
      search,
      page ? parseInt(page) : 1,
      limit ? parseInt(limit) : 25,
      startDate,
      endDate,
    );
  }

  @AllowAnyRole() // Allow any authenticated user to see historical entity activity
  @Get('entity')
  findByEntity(@Query('model') model: string, @Query('id') id: string) {
    return this.auditLogsService.findByEntity(model, id);
  }
}
