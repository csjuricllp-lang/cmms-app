import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  ForbiddenException,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import { PrismaService } from '../../prisma/prisma.service';

const SENSITIVE_KEYS = [
  'cert',
  'password',
  'secret',
  'token',
  'accessToken',
  'access_token',
  'refreshToken',
  'refresh_token',
  'apiKey',
  'privateKey',
];

function redact(obj: any): any {
  if (Array.isArray(obj)) return obj.map(redact);
  if (obj && typeof obj === 'object') {
    return Object.fromEntries(
      Object.entries(obj).map(([k, v]) =>
        SENSITIVE_KEYS.includes(k) ? [k, '[REDACTED]'] : [k, redact(v)],
      ),
    );
  }
  return obj;
}

@Injectable()
export class SystemAuditInterceptor implements NestInterceptor {
  constructor(private prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    // Only intercept mutating requests (POST, PATCH, PUT, DELETE)
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      return next.handle();
    }

    // Fail closed — never log a mutation as 'UNKNOWN' actor
    if (!user?.id) {
      throw new ForbiddenException(
        'Unable to attribute this action to an authenticated admin.',
      );
    }

    const actionType = `${request.method} ${request.route?.path}`;
    const targetEntity = request.route?.path?.split('/')[3] || 'UNKNOWN';
    const targetId = request.params?.id || 'UNKNOWN';
    const ipAddress =
      request.ip || request.connection?.remoteAddress || 'UNKNOWN';
    const userAgent = request.headers['user-agent'] || 'UNKNOWN';

    return next.handle().pipe(
      tap(async (data) => {
        // Success — redact sensitive fields before persisting
        await this.prisma.systemAuditLog.create({
          data: {
            organizationId: 'SYSTEM',
            actorId: user.id,
            actionType,
            targetEntity,
            targetId,
            ipAddress,
            userAgent,
            snapshot: data ? redact(JSON.parse(JSON.stringify(data))) : null,
          },
        });
      }),
      catchError(async (error) => {
        // Failure
        await this.prisma.systemAuditLog.create({
          data: {
            organizationId: 'SYSTEM',
            actorId: user.id,
            actionType: `${actionType} (FAILED)`,
            targetEntity,
            targetId,
            ipAddress,
            userAgent,
            snapshot: { error: error.message },
          },
        });
        throw error;
      }),
    );
  }
}
