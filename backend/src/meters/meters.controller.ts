import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Request,
  Query,
} from '@nestjs/common';
import { MetersService } from './meters.service';
import { CreateMeterDto } from './dto/create-meter.dto';
import { UpdateMeterDto } from './dto/update-meter.dto';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/permissions/permission.enum';
import { ModuleAccessGuard } from '../auth/guards/module-access.guard';
import { RequireModule } from '../auth/decorators/require-module.decorator';

@UseGuards(AuthGuard('jwt'), PermissionsGuard, ModuleAccessGuard)
@RequireModule('meters')
@Controller('meters')
export class MetersController {
  constructor(private readonly metersService: MetersService) {}

  @RequirePermissions(Permission.UPDATE_ASSET) // Managing an asset's meters requires asset update perms
  @Post()
  create(@Body() createMeterDto: CreateMeterDto) {
    return this.metersService.create(createMeterDto);
  }

  @RequirePermissions(Permission.READ_ASSET)
  @Get()
  findAll(@Query('archived') archived?: string) {
    return this.metersService.findAll(archived === 'true');
  }

  @RequirePermissions(Permission.READ_ASSET)
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.metersService.findOne(id, true);
  }

  @RequirePermissions(Permission.READ_ASSET)
  @Get(':id/readings')
  getReadings(@Param('id') id: string) {
    return this.metersService.getReadings(id);
  }

  @RequirePermissions(Permission.UPDATE_ASSET)
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateMeterDto: UpdateMeterDto) {
    return this.metersService.update(id, updateMeterDto);
  }

  @RequirePermissions(Permission.UPDATE_ASSET)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.metersService.remove(id);
  }

  @RequirePermissions(Permission.UPDATE_ASSET)
  @Post('bulk-delete')
  bulkRemove(@Body('ids') ids: string[]) {
    return this.metersService.bulkRemove(ids);
  }

  @RequirePermissions(Permission.UPDATE_ASSET)
  @Post(':id/readings')
  addReading(
    @Request() req,
    @Param('id') id: string,
    @Body() readingData: { value: number; notes?: string; allowDecrease?: boolean },
  ) {
    return this.metersService.addReading(
      {
        value: readingData.value,
        allowDecrease: readingData.allowDecrease === true,
        meterId: id,
        notes:
          typeof readingData.notes === 'string'
            ? readingData.notes.slice(0, 500)
            : undefined,
      },
      req.user?.userOrgId,
    );
  }

  @RequirePermissions(Permission.UPDATE_ASSET)
  @Delete(':meterId/readings/:readingId')
  deleteReading(
    @Param('meterId') meterId: string,
    @Param('readingId') readingId: string,
  ) {
    return this.metersService.deleteReading(meterId, readingId);
  }

  @RequirePermissions(Permission.UPDATE_ASSET)
  @Post(':meterId/readings/bulk-delete')
  bulkDeleteReadings(
    @Param('meterId') meterId: string,
    @Body('ids') ids: string[],
  ) {
    return this.metersService.bulkDeleteReadings(meterId, ids);
  }
}
