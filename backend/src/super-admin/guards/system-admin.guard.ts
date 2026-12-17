import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SystemRole } from '@prisma/client';
import { SYSTEM_ROLES_KEY } from '../../auth/decorators/require-system-role.decorator';

@Injectable()
export class SystemAdminGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('User is not authenticated.');
    }

    if (user.systemRole === SystemRole.NONE) {
      throw new ForbiddenException(
        'Access denied. System privileges required.',
      );
    }

    const requiredRoles = this.reflector.getAllAndOverride<SystemRole[]>(
      SYSTEM_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles) {
      // If no decorator, default to allowing any system role (SUPER_ADMIN or SUPPORT)
      return true;
    }

    if (!requiredRoles.includes(user.systemRole)) {
      throw new ForbiddenException(
        'Access denied. You do not have the required system role for this action.',
      );
    }

    return true;
  }
}
