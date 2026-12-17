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
  UploadedFile,
  UseInterceptors,
  Res,
  BadRequestException,
} from '@nestjs/common';
import { LocationsService } from './locations.service';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { CreateHierarchyDto } from './dto/create-hierarchy.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/permissions/permission.enum';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as os from 'os';
import { extname } from 'path';

const LIST_KEYS = ['workerIds', 'teamIds', 'statuses', 'priorities', 'types', 'vendorIds'];

/**
 * Express 5's default query parser leaves `workerIds[]=a&workerIds[]=b` under
 * the literal key "workerIds[]" and a single `workerIds=a` as a plain string,
 * so list filters were ignored (or crashed Prisma). Accept every form:
 * key[], key, repeated keys and comma-separated values.
 */
export function normalizeLocationQuery(query: any) {
  const out: any = { ...(query || {}) };
  for (const key of LIST_KEYS) {
    const raw = [out[key], out[`${key}[]`]].flat().filter((v) => v !== undefined && v !== null);
    delete out[`${key}[]`];
    const values = raw
      .flatMap((v: any) => String(v).split(','))
      .map((v: string) => v.trim())
      .filter(Boolean);
    out[key] = values.length > 0 ? Array.from(new Set(values)) : undefined;
  }
  if (out.customerId !== undefined && typeof out.customerId !== 'string') {
    out.customerId = Array.isArray(out.customerId) ? String(out.customerId[0] ?? '') : undefined;
  }
  return out;
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('locations')
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @RequirePermissions(Permission.CREATE_LOCATION)
  @Post()
  create(@Body() createLocationDto: CreateLocationDto) {
    return this.locationsService.create(createLocationDto);
  }

  @RequirePermissions(Permission.CREATE_LOCATION)
  @Post('hierarchy')
  createHierarchy(@Body() createHierarchyDto: CreateHierarchyDto) {
    return this.locationsService.createHierarchy(createHierarchyDto);
  }

  @RequirePermissions(Permission.READ_LOCATION)
  @Get()
  findAll(@Query() query: any) {
    return this.locationsService.findAll(normalizeLocationQuery(query));
  }

  @RequirePermissions(Permission.CREATE_LOCATION)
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
    return this.locationsService.importCsv(file);
  }

  @RequirePermissions(Permission.READ_LOCATION)
  @Get('export')
  async exportCsv(@Res() res: any) {
    const buffer = await this.locationsService.exportCsv();
    res.set({
      'Content-Type': 'text/csv',
      'Content-Disposition': 'attachment; filename="locations.csv"',
    });
    res.send(buffer);
  }

  @RequirePermissions(Permission.READ_LOCATION)
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.locationsService.findOne(id);
  }

  @RequirePermissions(Permission.READ_LOCATION)
  @Get(':id/breadcrumbs')
  async getBreadcrumbs(@Param('id') id: string) {
    return this.locationsService.getBreadcrumbs(id);
  }

  @RequirePermissions(Permission.READ_LOCATION)
  @Get(':id/metrics')
  async getRollupMetrics(@Param('id') id: string) {
    return this.locationsService.getRollupMetrics(id);
  }

  @RequirePermissions(Permission.UPDATE_LOCATION)
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateLocationDto: UpdateLocationDto,
  ) {
    return this.locationsService.update(id, updateLocationDto);
  }

  @RequirePermissions(Permission.UPDATE_LOCATION)
  @Post(':id/files')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: os.tmpdir(),
        filename: (req, file, cb) => {
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          cb(null, `location-${uniqueSuffix}${extname(file.originalname)}`);
        },
      }),
      limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
      fileFilter: (req, file, cb) => {
        const ext = extname(file.originalname).toLowerCase();
        const dangerousExts = [
          '.exe',
          '.bat',
          '.cmd',
          '.sh',
          '.php',
          '.phtml',
          '.jsp',
          '.asp',
          '.aspx',
          '.html',
          '.htm',
          '.js',
          '.vbs',
          '.scr',
          '.com',
          '.msi',
        ];
        if (dangerousExts.includes(ext)) {
          cb(
            new BadRequestException(
              `Prohibited file type: files with extension ${ext} are blocked for security.`,
            ),
            false,
          );
        } else {
          cb(null, true);
        }
      },
    }),
  )
  addFile(@Param('id') id: string, @UploadedFile() file: Express.Multer.File) {
    return this.locationsService.addFile(id, file);
  }

  @RequirePermissions(Permission.UPDATE_LOCATION)
  @Delete(':id/files/:fileId')
  removeFile(@Param('id') id: string, @Param('fileId') fileId: string) {
    return this.locationsService.removeFile(id, fileId);
  }

  @RequirePermissions(Permission.DELETE_LOCATION)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.locationsService.remove(id);
  }

  @RequirePermissions(Permission.DELETE_LOCATION)
  @Post('bulk-delete')
  bulkRemove(@Body('ids') ids: string[]) {
    return this.locationsService.bulkRemove(ids);
  }
}
