import { Injectable, ExecutionContext } from '@nestjs/common';
import {
  ThrottlerGuard,
  ThrottlerException,
  ThrottlerStorage,
  InjectThrottlerOptions,
  InjectThrottlerStorage,
} from '@nestjs/throttler';
import type {
  ThrottlerRequest,
  ThrottlerModuleOptions,
} from '@nestjs/throttler';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CustomThrottlerGuard extends ThrottlerGuard {
  private limitCache = new Map<string, { limit: number; expiresAt: number }>();

  constructor(
    @InjectThrottlerOptions()
    protected readonly options: ThrottlerModuleOptions,
    @InjectThrottlerStorage()
    protected readonly storageService: ThrottlerStorage,
    protected readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {
    super(options, storageService, reflector);
  }

  protected async handleRequest(
    requestProps: ThrottlerRequest,
  ): Promise<boolean> {
    const { context, limit, ttl, throttler } = requestProps;
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    // Bypass rate limiting for Super Admins
    if (user?.role === 'SUPER_ADMIN') {
      return true;
    }

    // Default to a safer limit if process.env wasn't loaded in time
    const baseLimit = limit < 100 ? 100 : limit;
    let finalLimit = baseLimit;

    if (user?.organizationId) {
      finalLimit = await this.getOrganizationLimit(
        user.organizationId,
        baseLimit,
      );
    }

    const throttlerName = throttler.name || 'default';
    const userIdentifier = user?.organizationId
      ? `tenant:${user.organizationId}:${user.id || user.userId || request.ip}`
      : request.ip;
    const key = this.generateKey(context, userIdentifier, throttlerName);

    const { totalHits } = await this.storageService.increment(
      key,
      ttl,
      finalLimit,
      Number(throttler.blockDuration) || ttl,
      throttlerName,
    );

    if (totalHits > finalLimit) {
      throw new ThrottlerException(
        `API Rate Limit Exceeded. Your plan allows ${finalLimit} requests per window.`,
      );
    }

    return true;
  }

  private async getOrganizationLimit(
    organizationId: string,
    defaultLimit: number,
  ): Promise<number> {
    const now = Date.now();
    const cached = this.limitCache.get(organizationId);

    if (cached && cached.expiresAt > now) {
      return cached.limit;
    }

    try {
      const org = await this.prisma.organization.findUnique({
        where: { id: organizationId },
      });

      let newLimit = defaultLimit;
      if (org?.plan?.toLowerCase().includes('enterprise')) {
        newLimit = defaultLimit * 5;
      } else if (org?.plan?.toLowerCase().includes('premium')) {
        newLimit = defaultLimit * 2;
      }

      this.limitCache.set(organizationId, {
        limit: newLimit,
        expiresAt: now + 5 * 60 * 1000, // 5 minutes cache
      });

      return newLimit;
    } catch (e) {
      return defaultLimit;
    }
  }

  protected generateKey(
    context: ExecutionContext,
    suffix: string,
    name: string,
  ): string {
    const request = context.switchToHttp().getRequest();
    const identifier = request.user?.organizationId || suffix;
    return `${name}-${identifier}`;
  }
}
