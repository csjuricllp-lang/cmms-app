import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/** Bumped when settings are saved so every guard instance re-reads at once. */
let cacheGeneration = 0;
export function clearMaintenanceCache() {
  cacheGeneration++;
}

@Injectable()
export class MaintenanceGuard implements CanActivate {
  private seenGeneration = 0;
  private readonly logger = new Logger(MaintenanceGuard.name);

  // Basic in-memory cache to avoid hitting the DB on every single request
  private cachedIsMaintenance: boolean = false;
  private cachedMessage: string =
    'System is undergoing maintenance. Please try again later.';
  private lastCheck: number = 0;
  private readonly CACHE_TTL_MS = 10000; // 10 seconds

  constructor(private prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    // Platform admins (and their impersonation sessions) keep working so they
    // can finish the maintenance and switch it off.
    if (user && ((user.systemRole && user.systemRole !== 'NONE') || user.isImpersonation)) {
      return true;
    }
    // Sign-in and the Control Center API stay reachable; without this a platform
    // admin could not sign in to turn maintenance mode off again.
    const path: string = (request.originalUrl || request.url || '').split('?')[0];
    if (/^\/(api\/)?(auth|system)(\/|$)/.test(path) || /^\/(api\/)?health/.test(path)) {
      return true;
    }

    const now = Date.now();
    if (
      now - this.lastCheck > this.CACHE_TTL_MS ||
      this.seenGeneration !== cacheGeneration
    ) {
      this.seenGeneration = cacheGeneration;
      try {
        const config = await this.prisma.platformConfiguration.findUnique({
          where: { id: 'global' },
        });
        if (config) {
          this.cachedIsMaintenance = config.maintenanceMode;
          this.cachedMessage =
            config.maintenanceMessage ||
            'System is undergoing maintenance. Please try again later.';
        }
        this.lastCheck = now;
      } catch (e) {
        this.logger.error(
          'Failed to fetch platform configuration for maintenance check',
          e,
        );
      }
    }

    if (this.cachedIsMaintenance) {
      throw new ServiceUnavailableException({
        statusCode: 503,
        message: this.cachedMessage,
        error: 'Service Unavailable',
        maintenance: true,
      });
    }

    return true;
  }
}
