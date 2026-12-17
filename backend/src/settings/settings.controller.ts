import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { SettingsService } from './settings.service';
import { CreateSettingDto } from './dto/create-setting.dto';
import { UpdateSettingDto } from './dto/update-setting.dto';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { AllowAnyRole } from '../auth/decorators/allow-any-role.decorator';
import { Permission } from '../auth/permissions/permission.enum';

@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @RequirePermissions(Permission.MANAGE_SETTINGS)
  @Post()
  create(@Body() createSettingDto: CreateSettingDto) {
    return this.settingsService.create(createSettingDto);
  }

  @AllowAnyRole()
  @Get()
  async findAll(@Req() req: any) {
    const hasAdmin = req.user?.permissions?.includes(
      Permission.MANAGE_SETTINGS,
    );
    const settings = await this.settingsService.findAll();

    if (hasAdmin) return settings;

    // Filter out highly sensitive configuration elements if requested by standard user
    return settings.filter(
      (s) =>
        !s.key.includes('api_') &&
        !s.key.includes('webhook_') &&
        !s.key.includes('stripe') &&
        !s.key.includes('secret'),
    );
  }

  @AllowAnyRole()
  @Get('company/profile')
  getCompanyProfile() {
    return this.settingsService.getCompanyProfile();
  }

  @RequirePermissions(Permission.MANAGE_SETTINGS)
  @Patch('company/profile')
  updateCompanyProfile(@Body() body: any) {
    return this.settingsService.updateCompanyProfile(body);
  }

  @AllowAnyRole()
  @Get(':key')
  async findOne(@Param('key') key: string, @Req() req: any) {
    const hasAdmin = req.user?.permissions?.includes(
      Permission.MANAGE_SETTINGS,
    );
    const setting = await this.settingsService.findOne(key);

    if (
      !hasAdmin &&
      (key.includes('api_') ||
        key.includes('webhook_') ||
        key.includes('stripe') ||
        key.includes('secret'))
    ) {
      throw new ForbiddenException(
        'You do not have permission to access this sensitive setting.',
      );
    }

    return setting;
  }

  @RequirePermissions(Permission.MANAGE_SETTINGS)
  @Patch(':key')
  update(
    @Param('key') key: string,
    @Body() updateSettingDto: UpdateSettingDto,
  ) {
    return this.settingsService.update(key, updateSettingDto);
  }

  @RequirePermissions(Permission.MANAGE_SETTINGS)
  @Delete(':key')
  remove(@Param('key') key: string) {
    return this.settingsService.remove(key);
  }
}
