import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  UseInterceptors,
  UploadedFiles,
  Req,
  Query,
} from '@nestjs/common';
import { RequestsService } from './requests.service';
import {
  CreateRequestDto,
  TransitionRequestStageDto,
  UpdateRequestDto,
} from './dto/request.dto';
import { RequestQueryDto } from './dto/request-query.dto';
import { ApproveRequestDto } from './dto/approve-request.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { ModuleAccessGuard } from '../auth/guards/module-access.guard';
import { RequireModule } from '../auth/decorators/require-module.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { AllowAnyRole } from '../auth/decorators/allow-any-role.decorator';
import { Permission } from '../auth/permissions/permission.enum';
import { Public } from '../auth/decorators/public.decorator';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as os from 'os';
import { extname } from 'path';
import { Throttle } from '@nestjs/throttler';

@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleAccessGuard)
@RequireModule('requests')
@Controller('requests')
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  @RequirePermissions(Permission.CREATE_REQUEST)
  @Post()
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'image', maxCount: 1 },
        { name: 'document', maxCount: 1 },
      ],
      {
        storage: diskStorage({
          destination: os.tmpdir(),
          filename: (req, file, cb) => {
            const uniqueSuffix =
              Date.now() + '-' + Math.round(Math.random() * 1e9);
            cb(null, `${uniqueSuffix}${extname(file.originalname)}`);
          },
        }),
        fileFilter: (req, file, cb) => {
          if (file.fieldname === 'image') {
            const allowedMimeTypes = [
              'image/jpeg',
              'image/png',
              'image/gif',
              'image/webp',
            ];
            if (allowedMimeTypes.includes(file.mimetype)) {
              cb(null, true);
            } else {
              cb(
                new Error('Only image files are allowed for the image field.'),
                false,
              );
            }
          } else if (file.fieldname === 'document') {
            const allowedMimeTypes = [
              'application/pdf',
              'application/msword',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'application/vnd.ms-excel',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              'text/csv',
              'text/plain',
            ];
            if (allowedMimeTypes.includes(file.mimetype)) {
              cb(null, true);
            } else {
              cb(
                new Error(
                  'Only document files are allowed for the document field.',
                ),
                false,
              );
            }
          } else {
            cb(new Error('Unexpected field'), false);
          }
        },
        limits: { fileSize: 10 * 1024 * 1024 },
      },
    ),
  )
  create(
    @Body() createRequestDto: CreateRequestDto,
    @Req() req: any,
    @UploadedFiles()
    files?: { image?: Express.Multer.File[]; document?: Express.Multer.File[] },
  ) {
    if (!createRequestDto.title && (createRequestDto as any).problem) {
      createRequestDto.title = (createRequestDto as any).problem;
    }
    if (!createRequestDto.problem && createRequestDto.title) {
      (createRequestDto as any).problem = createRequestDto.title;
    }
    if (files?.image?.[0]) {
      createRequestDto.imageUrl = `/files/requests/${files.image[0].filename}`;
    }
    if (files?.document?.[0]) {
      createRequestDto.documentUrl = `/files/requests/${files.document[0].filename}`;
    }
    return this.requestsService.create(
      createRequestDto,
      req.user?.userOrgId,
      req.user?.organizationId,
    );
  }

  @RequirePermissions(Permission.READ_REQUEST)
  @Get()
  findAll(@Req() req: any, @Query() query: RequestQueryDto) {
    return this.requestsService.findAll(query);
  }

  @RequirePermissions(Permission.READ_REQUEST)
  @Get('settings')
  getSettings() {
    return this.requestsService.getSettings();
  }

  @AllowAnyRole()
  @Get('progress-options')
  getProgressOptions() {
    return this.requestsService.getProgressOptions();
  }

  @RequirePermissions(Permission.UPDATE_REQUEST)
  @Patch('settings')
  updateSettings(
    @Body()
    dto: {
      fieldSettings?: any;
      formTasks?: any;
      requestPortals?: any;
      progressOptions?: any;
      tableColumns?: any;
      tableFreezeCount?: number;
      autoCloseDays?: number;
    },
  ) {
    return this.requestsService.updateSettings(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Get('portal-config/:customUrl')
  getPortalConfig(@Param('customUrl') customUrl: string) {
    return this.requestsService.getPortalConfig(customUrl);
  }

  @RequirePermissions(Permission.READ_REQUEST)
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.requestsService.findOne(id);
  }

  @RequirePermissions(Permission.UPDATE_REQUEST)
  @Patch(':id')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'image', maxCount: 1 },
        { name: 'document', maxCount: 1 },
      ],
      {
        storage: diskStorage({
          destination: os.tmpdir(),
          filename: (req, file, cb) => {
            const uniqueSuffix =
              Date.now() + '-' + Math.round(Math.random() * 1e9);
            cb(null, `${uniqueSuffix}${extname(file.originalname)}`);
          },
        }),
        fileFilter: (req, file, cb) => {
          if (file.fieldname === 'image') {
            const allowedMimeTypes = [
              'image/jpeg',
              'image/png',
              'image/gif',
              'image/webp',
            ];
            if (allowedMimeTypes.includes(file.mimetype)) cb(null, true);
            else
              cb(
                new Error('Only image files are allowed for the image field.'),
                false,
              );
          } else if (file.fieldname === 'document') {
            const allowedMimeTypes = [
              'application/pdf',
              'application/msword',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'application/vnd.ms-excel',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              'text/csv',
              'text/plain',
            ];
            if (allowedMimeTypes.includes(file.mimetype)) cb(null, true);
            else
              cb(
                new Error(
                  'Only document files are allowed for the document field.',
                ),
                false,
              );
          } else {
            cb(new Error('Unexpected field'), false);
          }
        },
        limits: { fileSize: 10 * 1024 * 1024 },
      },
    ),
  )
  update(
    @Param('id') id: string,
    @Body() updateRequestDto: UpdateRequestDto,
    @UploadedFiles()
    files?: { image?: Express.Multer.File[]; document?: Express.Multer.File[] },
  ) {
    if (!updateRequestDto.title && (updateRequestDto as any).problem) {
      updateRequestDto.title = (updateRequestDto as any).problem;
    }
    if (!updateRequestDto.problem && updateRequestDto.title) {
      (updateRequestDto as any).problem = updateRequestDto.title;
    }
    if (files?.image?.[0]) {
      (updateRequestDto as any).imageUrl =
        `/files/requests/${files.image[0].filename}`;
    }
    if (files?.document?.[0]) {
      (updateRequestDto as any).documentUrl =
        `/files/requests/${files.document[0].filename}`;
    }
    return this.requestsService.update(id, updateRequestDto);
  }

  @RequirePermissions(Permission.UPDATE_REQUEST)
  @Post(':id/acknowledge')
  acknowledge(@Param('id') id: string) {
    return this.requestsService.acknowledge(id);
  }

  @RequirePermissions(Permission.UPDATE_REQUEST)
  @Post(':id/approve')
  approve(@Param('id') id: string, @Body() dto: ApproveRequestDto) {
    return this.requestsService.approve(id, dto);
  }

  @RequirePermissions(Permission.UPDATE_REQUEST)
  @Post(':id/reject')
  reject(@Param('id') id: string, @Body('reason') reason?: string) {
    return this.requestsService.reject(id, reason);
  }

  @AllowAnyRole()
  @Patch(':id/stage')
  transitionStage(
    @Param('id') id: string,
    @Body() dto: TransitionRequestStageDto,
    @Req() req: any,
  ) {
    return this.requestsService.transitionStage(id, dto, req.user);
  }

  @RequirePermissions(Permission.DELETE_REQUEST)
  @Post('bulk-delete')
  bulkRemove(@Body('ids') ids: string[]) {
    return this.requestsService.bulkRemove(ids);
  }

  @RequirePermissions(Permission.DELETE_REQUEST)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.requestsService.remove(id);
  }
}
