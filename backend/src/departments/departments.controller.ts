import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto, UpdateDepartmentDto } from './dto/department.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { AllowAnyRole } from '../auth/decorators/allow-any-role.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Permission } from '../auth/permissions/permission.enum';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly departmentsService: DepartmentsService) {}

  @Public()
  @Get('public/:orgId')
  findPublic(@Param('orgId') orgId: string) {
    return this.departmentsService.findPublicByOrganization(orgId);
  }

  @AllowAnyRole()
  @Get()
  findAll(
    @Request() req: any,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.departmentsService.findAll(
      req.user.organizationId,
      includeInactive === 'true',
    );
  }

  @RequirePermissions(Permission.MANAGE_SETTINGS, Permission.MANAGE_USERS)
  @Post()
  create(@Request() req: any, @Body() dto: CreateDepartmentDto) {
    return this.departmentsService.create(req.user.organizationId, dto);
  }

  @RequirePermissions(Permission.MANAGE_SETTINGS, Permission.MANAGE_USERS)
  @Patch(':id')
  update(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return this.departmentsService.update(id, req.user.organizationId, dto);
  }

  @RequirePermissions(Permission.MANAGE_SETTINGS, Permission.MANAGE_USERS)
  @Delete(':id')
  remove(@Request() req: any, @Param('id') id: string) {
    return this.departmentsService.remove(id, req.user.organizationId);
  }
}

