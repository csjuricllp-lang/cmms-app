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
  UploadedFile,
  Put,
  Request,
  BadRequestException,
} from '@nestjs/common';
import { VendorsService } from './vendors.service';
import {
  ContactVendorDto,
  CreateVendorDto,
  SetVendorLocationsDto,
  UpdateVendorDto,
} from './dto/vendor.dto';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/permissions/permission.enum';
import { FilesService } from '../files/files.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { MailService } from '../mail/mail.service';

import { ModuleAccessGuard } from '../auth/guards/module-access.guard';
import { RequireModule } from '../auth/decorators/require-module.decorator';

@RequireModule('vendors')
@UseGuards(AuthGuard('jwt'), PermissionsGuard, ModuleAccessGuard)
@Controller('vendors')
export class VendorsController {
  constructor(
    private readonly vendorsService: VendorsService,
    private readonly filesService: FilesService,
    private readonly mailService: MailService,
  ) {}

  @RequirePermissions(Permission.CREATE_VENDOR)
  @Post()
  create(@Body() createVendorDto: CreateVendorDto) {
    return this.vendorsService.create(createVendorDto);
  }

  @RequirePermissions(Permission.READ_VENDOR)
  @Get()
  findAll() {
    return this.vendorsService.findAll();
  }

  @RequirePermissions(Permission.READ_VENDOR)
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.vendorsService.findOne(id);
  }

  @RequirePermissions(Permission.UPDATE_VENDOR)
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateVendorDto: UpdateVendorDto) {
    return this.vendorsService.update(id, updateVendorDto);
  }

  @RequirePermissions(Permission.UPDATE_VENDOR)
  @Put(':id/locations')
  setLocations(@Param('id') id: string, @Body() body: SetVendorLocationsDto) {
    return this.vendorsService.setLocations(id, body.locationIds);
  }

  @RequirePermissions(Permission.DELETE_VENDOR)
  @Post('bulk-delete')
  async bulkDelete(@Body('ids') ids: string[]) {
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) {
      throw new BadRequestException('ids must be a list of provider IDs');
    }
    return this.vendorsService.bulkRemove(ids);
  }

  @RequirePermissions(Permission.DELETE_VENDOR)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.vendorsService.remove(id);
  }

  @RequirePermissions(Permission.UPDATE_VENDOR)
  @Post(':id/files')
  @UseInterceptors(FileInterceptor('file'))
  async addFile(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    const fileInfo = await this.filesService.uploadFile(file, `vendors/${id}`);
    return this.vendorsService.addFile(id, fileInfo);
  }

  @RequirePermissions(Permission.UPDATE_VENDOR)
  @Delete('files/:fileId')
  async removeFile(@Param('fileId') fileId: string) {
    return this.vendorsService.removeFile(fileId);
  }

  @RequirePermissions(Permission.READ_VENDOR)
  @Post(':id/contact')
  async contactVendor(
    @Request() req,
    @Param('id') id: string,
    @Body() body: ContactVendorDto,
  ) {
    const vendor = await this.vendorsService.getContact(id);
    if (!vendor.email) {
      throw new BadRequestException(
        'This provider has no email address. Add one before sending a message.',
      );
    }
    const delivered = await this.mailService.sendVendorMessage(
      vendor.email,
      vendor.name,
      body.subject,
      body.message,
      req.user?.email && req.user.email.includes('@') ? req.user.email : undefined,
    );
    return { success: true, delivered, to: vendor.email };
  }
}
