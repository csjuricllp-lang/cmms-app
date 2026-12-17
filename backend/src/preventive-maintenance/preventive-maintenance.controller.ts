import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  UploadedFile,
  UseInterceptors,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { PreventiveMaintenanceService } from './preventive-maintenance.service';
import {
  CreatePMScheduleDto,
  UpdatePMScheduleDto,
  MergePMSchedulesDto,
  RevertMergePMSchedulesDto,
} from './dto/pm-schedule.dto';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/permissions/permission.enum';
import { ModuleAccessGuard } from '../auth/guards/module-access.guard';
import { RequireModule } from '../auth/decorators/require-module.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as os from 'os';
import { extname } from 'path';

@UseGuards(AuthGuard('jwt'), PermissionsGuard, ModuleAccessGuard)
@RequireModule('pm')
@Controller('preventive-maintenance')
export class PreventiveMaintenanceController {
  constructor(private readonly pmService: PreventiveMaintenanceService) {}

  @RequirePermissions(Permission.CREATE_PM)
  @Post()
  create(@Body() createPMScheduleDto: CreatePMScheduleDto) {
    return this.pmService.create(createPMScheduleDto);
  }

  @RequirePermissions(Permission.CREATE_PM)
  @Post('bulk')
  bulkCreate(@Body() data: any[]) {
    return this.pmService.bulkCreate(data);
  }

  @RequirePermissions(Permission.UPDATE_PM)
  @Post('merge')
  mergeSchedules(@Body() mergeDto: MergePMSchedulesDto) {
    return this.pmService.mergeSchedules(mergeDto);
  }

  @RequirePermissions(Permission.UPDATE_PM)
  @Post('revert-merge')
  revertMerge(@Body() revertDto: RevertMergePMSchedulesDto) {
    return this.pmService.revertMerge(revertDto.items);
  }

  @RequirePermissions(Permission.READ_PM)
  @Get()
  findAll(@Query() query: any) {
    return this.pmService.findAll(query);
  }

  @RequirePermissions(Permission.READ_PM)
  @Get('technician-workload')
  getTechnicianWorkload(@Query('date') date?: string) {
    return this.pmService.getTechnicianWorkload(date);
  }

  @RequirePermissions(Permission.READ_PM)
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.pmService.findOne(id);
  }

  @RequirePermissions(Permission.UPDATE_PM)
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updatePMScheduleDto: UpdatePMScheduleDto,
  ) {
    return this.pmService.update(id, updatePMScheduleDto);
  }

  @RequirePermissions(Permission.DELETE_PM)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.pmService.remove(id);
  }

  @RequirePermissions(Permission.DELETE_PM)
  @Post('bulk-delete')
  bulkRemove(@Body('ids') ids: string[]) {
    return this.pmService.bulkRemove(ids);
  }

  @RequirePermissions(Permission.UPDATE_PM)
  @Post(':id/attachments')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: os.tmpdir(),
        filename: (req, file, cb) => {
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          cb(null, `pm-${uniqueSuffix}${extname(file.originalname)}`);
        },
      }),
      limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
      fileFilter: (req, file, cb) => {
        const allowedMimeTypes = [
          'image/jpeg',
          'image/png',
          'image/gif',
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'text/csv',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ];
        if (allowedMimeTypes.includes(file.mimetype)) {
          cb(null, true);
        } else {
          cb(
            new BadRequestException(
              'Invalid file type uploaded. Executables and scripts are forbidden.',
            ),
            false,
          );
        }
      },
    }),
  )
  addAttachment(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    console.log(
      `[PM Controller] addAttachment called for PM ${id} with file:`,
      file?.originalname,
    );
    return this.pmService.addAttachment(id, file);
  }

  @RequirePermissions(Permission.UPDATE_PM)
  @Delete(':id/attachments/:fileId')
  removeAttachment(@Param('id') id: string, @Param('fileId') fileId: string) {
    return this.pmService.removeAttachment(id, fileId);
  }

  @RequirePermissions(Permission.CREATE_PM)
  @Post('trigger-process')
  triggerProcess() {
    return this.pmService.processDueSchedules();
  }

  @RequirePermissions(Permission.UPDATE_PM)
  @Post(':id/mark-inactive')
  markMissedInactive(
    @Param('id') id: string,
    @Body()
    body: {
      comment?: string;
      overdueDays?: number;
      missedDate?: string;
      runNewCycle?: boolean;
    },
  ) {
    return this.pmService.markMissedInactive(id, body || {});
  }

  @RequirePermissions(Permission.UPDATE_PM)
  @Post('asset/:assetId/resume')
  resumeDeferredAssetPMs(
    @Param('assetId') assetId: string,
    @Body() body?: { resetDueDateFromToday?: boolean },
  ) {
    return this.pmService.resumeDeferredAssetPMs(assetId, body);
  }
}
