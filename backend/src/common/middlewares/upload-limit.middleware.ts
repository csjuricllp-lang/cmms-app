import {
  Injectable,
  NestMiddleware,
  PayloadTooLargeException,
  Logger,
} from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class UploadLimitMiddleware implements NestMiddleware {
  private readonly logger = new Logger(UploadLimitMiddleware.name);
  private cachedMaxSizeBytes: number = 50 * 1024 * 1024; // Default 50MB
  private lastCheck: number = 0;
  private readonly CACHE_TTL_MS = 60000; // 1 minute

  constructor(private prisma: PrismaService) {}

  async use(req: Request, res: Response, next: NextFunction) {
    // Only intercept requests that likely contain files
    if (
      ['POST', 'PUT', 'PATCH'].includes(req.method) &&
      req.headers['content-type']?.includes('multipart/form-data')
    ) {
      const contentLength = parseInt(req.headers['content-length'] || '0', 10);

      const now = Date.now();
      if (now - this.lastCheck > this.CACHE_TTL_MS) {
        try {
          const config = await this.prisma.platformConfiguration.findUnique({
            where: { id: 'global' },
          });
          if (config && config.maxUploadSizeMb) {
            this.cachedMaxSizeBytes = config.maxUploadSizeMb * 1024 * 1024;
          }
          this.lastCheck = now;
        } catch (e) {
          this.logger.error(
            'Failed to fetch platform configuration for upload limit check',
            e,
          );
        }
      }

      // Add a 5% buffer for multipart form boundaries and other form fields
      const bufferSizeBytes = this.cachedMaxSizeBytes * 1.05;

      if (contentLength > bufferSizeBytes) {
        throw new PayloadTooLargeException(
          `Payload too large. Maximum allowed upload size is ${this.cachedMaxSizeBytes / (1024 * 1024)} MB.`,
        );
      }
    }

    next();
  }
}
