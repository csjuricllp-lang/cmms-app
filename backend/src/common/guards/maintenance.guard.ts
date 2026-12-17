import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class MaintenanceGuard implements CanActivate {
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

    // Super Admins bypass maintenance mode
    if (user && user.role === 'SUPER_ADMIN') {
      return true;
    }

    const now = Date.now();
    if (now - this.lastCheck > this.CACHE_TTL_MS) {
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
