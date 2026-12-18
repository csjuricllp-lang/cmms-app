import { PrismaService } from '../prisma/prisma.service';
import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable, from, firstValueFrom } from 'rxjs';
import { TenancyContext } from './tenancy.context';
import { resolveMemberAccess } from '../auth/constants/app-roles';

@Injectable()
export class TenancyInterceptor implements NestInterceptor {
  constructor(private prisma: PrismaService) {}
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const user = request.user || request.apiKey;

    // Control Center API: a platform admin works across all companies, so the
    // request is not tied to the admin's own company.
    const path: string = (request.originalUrl || request.url || '').split('?')[0];
    if (
      request.user?.systemRole &&
      request.user.systemRole !== 'NONE' &&
      !request.user.isImpersonation &&
      /^\/(api\/)?system\//.test(path)
    ) {
      return from(
        TenancyContext.runAsync(
          {
            organizationId: '',
            userId: request.user.userId || request.user.id,
            userOrgId: 'PLATFORM_ADMIN',
            role: 'SUPER_ADMIN',
            roleName: 'SUPER_ADMIN',
            teamIds: [],
            locationIds: [],
            permissions: ['ALL'],
            platformScope: true,
          },
          () => firstValueFrom(next.handle(), { defaultValue: undefined }),
        ),
      );
    }

    if (user && user.organizationId) {
      return from(
        (async () => {
          let permissions = user.permissions || [];
          let assignedOnly = Boolean(user.assignedOnly);
          let verifierClasses: string[] = user.verifierClasses || [];
          let role = user.role || 'API_CLIENT';
          let roleName = user.roleName || user.role || 'API_CLIENT';

          // Fresh permissions for this request. The JWT check has just read them
          // from the database (tenancyAccess); only API keys and other callers
          // without it need the lookup.
          if (user.tenancyAccess) {
            const access = user.tenancyAccess;
            role = access.role;
            roleName = access.role;
            ({ permissions, assignedOnly, verifierClasses } = access);
            request.user.permissions = permissions;
            request.user.role = role;
            request.user.roleName = roleName;
          } else if (user.userOrgId) {
            const userOrg = await this.prisma.userOrganization.findUnique({
              where: { id: user.userOrgId },
              include: {
                role: { include: { permissions: true } },
                customPermissions: true,
              },
            });
            if (userOrg) {
              role = userOrg.role?.name || role;
              roleName = userOrg.role?.name || roleName;
              const rolePerms =
                userOrg.role?.permissions?.map((p) => p.key) || [];
              const customPerms =
                userOrg.customPermissions?.map((p) => p.key) || [];
              ({ permissions, assignedOnly, verifierClasses } =
                resolveMemberAccess(role, userOrg, [
                  ...new Set([...rolePerms, ...customPerms]),
                ]));

              // Re-sync onto the request so other legacy middleware doesn't see stale data
              request.user.permissions = permissions;
              request.user.role = role;
              request.user.roleName = roleName;
            }
          }

          return await TenancyContext.runAsync(
            {
              organizationId: user.organizationId,
              userId: user.userId || user.sub || 'SYSTEM_API',
              userOrgId: user.userOrgId || 'SYSTEM_API',
              role,
              roleName,
              teamIds: user.teamIds || [],
              locationIds: user.locationIds || [],
              permissions,
              assignedOnly,
              verifierClasses,
            },
            async () => {
              return await firstValueFrom(next.handle());
            },
          );
        })(),
      );
    }

    return next.handle();
  }
}
