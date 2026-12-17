import {
  Controller,
  Post,
  Get,
  Param,
  UploadedFile,
  UseInterceptors,
  UseGuards,
  BadRequestException,
  Res,
} from '@nestjs/common';
import * as express from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/permissions/permission.enum';
import { ImportService } from './import.service';

@Controller('import')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ImportController {
  constructor(private readonly importService: ImportService) {}

  // --- Templates & Exports ---

  @RequirePermissions(Permission.MANAGE_DATA_IMPORT_EXPORT, Permission.MANAGE_USERS)
  @Get('template/:dataset')
  async getTemplate(
    @Param('dataset') dataset: string,
    @Res() res: express.Response,
  ) {
    const buffer = await this.importService.generateTemplateForDataSet(dataset);
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="juric_${dataset}_template.xlsx"`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @RequirePermissions(Permission.MANAGE_DATA_IMPORT_EXPORT, Permission.MANAGE_USERS)
  @Get('export/:dataset')
  async getExport(
    @Param('dataset') dataset: string,
    @Res() res: express.Response,
  ) {
    const buffer = await this.importService.generateExportForDataSet(dataset);
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="juric_${dataset}_export.xlsx"`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  // --- Legacy Endpoints (Kept for full backward compatibility) ---

  @RequirePermissions(Permission.MANAGE_DATA_IMPORT_EXPORT, Permission.MANAGE_USERS)
  @Post('teams-personnel')
  @UseInterceptors(FileInterceptor('file'))
  async importTeamsAndPersonnel(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.importService.processTeamsAndPersonnel(file);
  }

  @RequirePermissions(Permission.MANAGE_DATA_IMPORT_EXPORT, Permission.MANAGE_USERS)
  @Post('assets')
  @UseInterceptors(FileInterceptor('file'))
  async importAssets(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.importService.processAssets(file);
  }

  @RequirePermissions(Permission.MANAGE_DATA_IMPORT_EXPORT, Permission.MANAGE_USERS)
  @Post('export-teams')
  async exportTeams(@Res() res: express.Response) {
    const buffer = await this.importService.generateTeamsExport();
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="teams_export.xlsx"',
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @RequirePermissions(Permission.MANAGE_DATA_IMPORT_EXPORT, Permission.MANAGE_USERS)
  @Post('download-template')
  async downloadTemplate(@Res() res: express.Response) {
    const buffer = await this.importService.generateTemplate();
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="migration_template.xlsx"',
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @RequirePermissions(Permission.MANAGE_DATA_IMPORT_EXPORT, Permission.MANAGE_USERS)
  @Post('checklists')
  @UseInterceptors(FileInterceptor('file'))
  async importChecklists(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.importService.processChecklists(file);
  }

  @RequirePermissions(Permission.MANAGE_DATA_IMPORT_EXPORT, Permission.MANAGE_USERS)
  @Post('download-checklists-template')
  async downloadChecklistsTemplate(@Res() res: express.Response) {
    const buffer = await this.importService.generateChecklistsTemplate();
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition':
        'attachment; filename="checklist_import_template.xlsx"',
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  // --- Dynamic Universal Import Route for all 16 Data Sets ---

  @RequirePermissions(Permission.MANAGE_DATA_IMPORT_EXPORT, Permission.MANAGE_USERS)
  @Post(':dataset')
  @UseInterceptors(FileInterceptor('file'))
  async importDataSet(
    @Param('dataset') dataset: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.importService.processImport(dataset, file);
  }
}
