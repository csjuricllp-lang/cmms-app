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
  Res,
  BadRequestException,
} from '@nestjs/common';
import { AssetQueryDto } from './dto/asset-query.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as os from 'os';
import { extname } from 'path';
import { AssetsService } from './assets.service';
import { CreateAssetDto } from './dto/create-asset.dto';
import { CreateAssetHierarchyDto } from './dto/create-asset-hierarchy.dto';
import { UpdateAssetDto } from './dto/update-asset.dto';
import { CreateMeterReadingDto } from './dto/create-meter-reading.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/permissions/permission.enum';

const DANGEROUS_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.sh',
  '.php',
  '.phtml',
  '.py',
  '.js',
  '.vbs',
  '.ps1',
  '.msi',
  '.dll',
  '.com',
  '.scr',
  '.jar',
  '.svg',
]);

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
  'video/mp4',
  'video/webm',
  'audio/mpeg',
  'audio/webm',
  'audio/ogg',
]);

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('assets')
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  @RequirePermissions(Permission.CREATE_ASSET)
  @Post()
  create(@Body() createAssetDto: CreateAssetDto) {
    return this.assetsService.create(createAssetDto);
  }

  @RequirePermissions(Permission.CREATE_ASSET)
  @Post('hierarchy')
  createHierarchy(@Body() createAssetHierarchyDto: CreateAssetHierarchyDto) {
    return this.assetsService.createHierarchy(createAssetHierarchyDto);
  }

  @RequirePermissions(Permission.READ_ASSET)
  @Get()
  findAll(@Query() query: AssetQueryDto) {
    return this.assetsService.findAll(query);
  }

  @RequirePermissions(Permission.CREATE_ASSET)
  @Post('import')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
      fileFilter: (req, file, cb) => {
        const ext = extname(file.originalname).toLowerCase();
        if (['.csv', '.xlsx', '.xls'].includes(ext)) {
          cb(null, true);
        } else {
          cb(
            new BadRequestException(
              'Only .csv, .xlsx, or .xls files are allowed for import.',
            ),
            false,
          );
        }
      },
    }),
  )
  async importCsv(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Import file is required.');
    }
    return this.assetsService.importCsv(file);
  }

  @RequirePermissions(Permission.READ_ASSET)
  @Get('export')
  async exportCsv(@Res() res: any) {
    const buffer = await this.assetsService.exportCsv();
    res.set({
      'Content-Type': 'text/csv',
      'Content-Disposition': 'attachment; filename="assets.csv"',
    });
    res.send(buffer);
  }

  @RequirePermissions(Permission.READ_ASSET)
  @Get('tree')
  getHierarchyTree(
    @Query('rootAssetId') rootAssetId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('locationId') locationId?: string,
    @Query('criticality') criticality?: string,
  ) {
    return this.assetsService.getHierarchyTree({
      rootAssetId,
      status,
      search,
      locationId,
      criticality,
    });
  }

  /** QR / Barcode scan — used by mobile apps in the field */
  @RequirePermissions(Permission.READ_ASSET)
  @Get('scan/:code')
  findByCode(@Param('code') code: string) {
    return this.assetsService.findByCode(code);
  }

  @RequirePermissions(Permission.READ_ASSET)
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.assetsService.findOne(id);
  }

  @RequirePermissions(Permission.READ_ASSET)
  @Get(':id/history')
  getStatusHistory(@Param('id') id: string) {
    return this.assetsService.getStatusHistory(id);
  }

  @RequirePermissions(Permission.READ_ASSET)
  @Get(':id/metrics')
  getMetrics(@Param('id') id: string) {
    return this.assetsService.getReliabilityMetrics(id);
  }

  @RequirePermissions(Permission.UPDATE_ASSET)
  @Patch(':id/parent')
  updateParent(
    @Param('id') id: string,
    @Body('parentAssetId') parentAssetId: string | null,
  ) {
    return this.assetsService.updateParent(id, parentAssetId);
  }

  @RequirePermissions(Permission.UPDATE_ASSET)
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateAssetDto: UpdateAssetDto) {
    return this.assetsService.update(id, updateAssetDto);
  }

  /** Upload a photo / document attachment to an asset */
  @RequirePermissions(Permission.UPDATE_ASSET)
  @Post(':id/attachments')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: os.tmpdir(),
        filename: (req, file, cb) => {
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          cb(null, `asset-${uniqueSuffix}${extname(file.originalname)}`);
        },
      }),
      limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
      fileFilter: (req, file, cb) => {
        const ext = extname(file.originalname).toLowerCase();
        if (DANGEROUS_EXTENSIONS.has(ext)) {
          return cb(
            new BadRequestException(
              `Files with extension '${ext}' are prohibited for security.`,
            ),
            false,
          );
        }
        if (file.mimetype && !ALLOWED_ATTACHMENT_MIMES.has(file.mimetype)) {
          return cb(
            new BadRequestException(
              `MIME type '${file.mimetype}' is not permitted for attachments.`,
            ),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  addAttachment(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Attachment file is required.');
    }
    return this.assetsService.addAttachment(id, file);
  }

  /** Remove an attachment from an asset */
  @RequirePermissions(Permission.UPDATE_ASSET)
  @Delete(':id/attachments/:fileId')
  removeAttachment(@Param('id') id: string, @Param('fileId') fileId: string) {
    return this.assetsService.removeAttachment(id, fileId);
  }

  /** Log a meter reading — auto-triggers PM Work Order if threshold exceeded */
  @RequirePermissions(Permission.UPDATE_ASSET)
  @Post(':id/meters/:meterId/readings')
  logMeterReading(
    @Param('id') id: string,
    @Param('meterId') meterId: string,
    @Body() dto: CreateMeterReadingDto,
  ) {
    return this.assetsService.logMeterReading(
      id,
      meterId,
      dto.value,
      dto.notes,
    );
  }

  @RequirePermissions(Permission.DELETE_ASSET, Permission.UPDATE_ASSET)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.assetsService.hardDelete(id);
  }

  @RequirePermissions(Permission.DELETE_ASSET, Permission.UPDATE_ASSET)
  @Post(':id/archive')
  archive(@Param('id') id: string) {
    return this.assetsService.archive(id);
  }

  @RequirePermissions(Permission.DELETE_ASSET, Permission.UPDATE_ASSET)
  @Post('bulk-delete')
  bulkRemove(@Body('ids') ids: string[]) {
    return this.assetsService.bulkHardDelete(ids);
  }

  @RequirePermissions(Permission.DELETE_ASSET, Permission.UPDATE_ASSET)
  @Post('bulk-archive')
  bulkArchive(@Body('ids') ids: string[]) {
    return this.assetsService.bulkArchive(ids);
  }

  @RequirePermissions(Permission.UPDATE_ASSET, Permission.DELETE_ASSET)
  @Post(':id/restore')
  restore(@Param('id') id: string) {
    return this.assetsService.restore(id);
  }

  @RequirePermissions(Permission.UPDATE_ASSET, Permission.DELETE_ASSET)
  @Post('bulk-restore')
  bulkRestore(@Body() body: { ids?: string[]; restoreAll?: boolean }) {
    return this.assetsService.bulkRestore(body?.ids, body?.restoreAll);
  }
}
