import {
  Controller,
  Get,
  Post,
  GoneException,
  Query,
  Headers,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { SyncService } from './sync.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';

import { AllowAnyRole } from '../auth/decorators/allow-any-role.decorator';

@Controller('sync')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  /**
   * Retired: changes stored here were never applied. The app now replays offline
   * actions through the normal endpoints. Failing (instead of accepting) makes an
   * outdated app keep its changes until it has updated itself.
   */
  @AllowAnyRole()
  @Post('push')
  push() {
    throw new GoneException('Please update the app to send offline changes.');
  }

  /**
   * Delta pull: Retrieves changes since last sync.
   */
  @AllowAnyRole()
  @Get('pull')
  pull(
    @Query('lastSyncAt') lastSyncAt: string,
    @Headers('x-device-id') deviceId: string,
  ) {
    if (!deviceId) throw new UnauthorizedException('Device ID required');

    // Default to 1 day ago if not provided
    const date = lastSyncAt
      ? new Date(lastSyncAt)
      : new Date(Date.now() - 24 * 60 * 60 * 1000);

    return this.syncService.pull(date, deviceId);
  }
}
