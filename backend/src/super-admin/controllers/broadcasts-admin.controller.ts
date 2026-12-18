import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { BroadcastsAdminService } from '../services/broadcasts-admin.service';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CreateBroadcastDto, UpdateBroadcastDto } from '../dto/broadcasts.dto';

@Controller('system/broadcasts')
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class BroadcastsAdminController {
  constructor(
    private readonly broadcastsAdminService: BroadcastsAdminService,
  ) {}

  // Public/All authenticated users endpoint for active broadcasts
  @Get('active')
  @UseGuards(JwtAuthGuard)
  async getActiveBroadcasts() {
    return this.broadcastsAdminService.getActiveBroadcasts();
  }

  @Get()
  @UseGuards(JwtAuthGuard, SystemAdminGuard)
  async getAllBroadcasts() {
    return this.broadcastsAdminService.getAllBroadcasts();
  }

  @Post()
  @UseGuards(JwtAuthGuard, SystemAdminGuard)
  async createBroadcast(@Body() dto: CreateBroadcastDto, @Req() req: any) {
    return this.broadcastsAdminService.createBroadcast({
      ...dto,
      createdBy: req.user.id,
    });
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, SystemAdminGuard)
  async updateBroadcast(
    @Param('id') id: string,
    @Body() dto: UpdateBroadcastDto,
  ) {
    return this.broadcastsAdminService.updateBroadcast(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, SystemAdminGuard)
  async deleteBroadcast(@Param('id') id: string) {
    return this.broadcastsAdminService.deleteBroadcast(id);
  }
}
