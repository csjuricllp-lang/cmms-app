import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Query,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateLocationAccessDto } from './dto/update-location-access.dto';
import { HandoverUserDto } from './dto/handover-user.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/permissions/permission.enum';
import { TenancyContext } from '../common/tenancy.context';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @RequirePermissions(Permission.MANAGE_USERS)
  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  @RequirePermissions(
    Permission.READ_WORK_ORDER,
    Permission.READ_REQUEST,
    Permission.MANAGE_USERS,
    Permission.MANAGE_SETTINGS,
  )
  @Get()
  findAll(@Query('status') status?: string) {
    return this.usersService.findAll(status);
  }

  @RequirePermissions(Permission.MANAGE_USERS)
  @Get(':id/operational-summary')
  getOperationalSummary(@Param('id') id: string) {
    return this.usersService.getOperationalSummary(id);
  }

  @RequirePermissions(Permission.MANAGE_USERS)
  @Post(':id/handover')
  handover(@Param('id') id: string, @Body() dto: HandoverUserDto) {
    return this.usersService.handover(id, dto);
  }

  @RequirePermissions(Permission.READ_WORK_ORDER, Permission.READ_REQUEST)
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  @RequirePermissions(Permission.MANAGE_USERS)
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
    return this.usersService.update(id, updateUserDto);
  }

  @RequirePermissions(Permission.MANAGE_USERS)
  @Post(':id/locations')
  updateLocationAccess(
    @Param('id') userId: string,
    @Body() dto: UpdateLocationAccessDto,
  ) {
    const organizationId = TenancyContext.organizationId;
    return this.usersService.updateLocationAccess(
      userId,
      organizationId,
      dto.locationIds,
    );
  }

  @RequirePermissions(Permission.MANAGE_USERS)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.usersService.remove(id);
  }

  @RequirePermissions(Permission.MANAGE_USERS)
  @Post('bulk-delete')
  bulkRemove(@Body('ids') ids: string[]) {
    return this.usersService.bulkRemove(ids);
  }
}
