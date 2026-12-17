import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { REQUIRE_MODULE_KEY } from '../decorators/require-module.decorator';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ModuleAccessGuard implements CanActivate {
  private readonly logger = new Logger(ModuleAccessGuard.name);

  constructor(
    private reflector: Reflector,
    private prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredModules = this.reflector.getAllAndOverride<string[]>(
      REQUIRE_MODULE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredModules || requiredModules.length === 0) {
      return true; // No module restriction on this route
    }

    const req = context.switchToHttp().getRequest();
    const user = req.user;

    if (!user || !user.organizationId) {
      // System Admins (not linked to an org via tenant flow) typically bypass module restrictions if they have access to the route
      return true;
    }

    const organization = await this.prisma.organization.findUnique({
      where: { id: user.organizationId },
      select: { id: true, modules: true },
    });

    if (!organization) {
      return false;
    }

    const orgModules = organization.modules || [];
    if (orgModules.length > 0) {
      const hasAccess = requiredModules.every((mod) => orgModules.includes(mod));

      if (!hasAccess) {
        this.logger.warn(
          `Org ${organization.id} denied access to modules: ${requiredModules}`,
        );
        throw new ForbiddenException(
          `This feature requires the following module(s): ${requiredModules.join(', ')}. It is currently disabled for your organization.`,
        );
      }
    }

    return true;
  }
}
