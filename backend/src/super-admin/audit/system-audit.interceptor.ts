import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  ForbiddenException,
} from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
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

    const routePath: string = request.route?.path || request.url || '';
    const actionType = `${request.method} ${routePath}`;
    const segments = routePath.split('/').filter(Boolean);
    const systemIdx = segments.indexOf('system');
    const targetEntity =
      (systemIdx >= 0 ? segments[systemIdx + 1] : segments[0]) || 'UNKNOWN';
    const params = request.params || {};
    const targetId =
      params.id ||
      params.orgId ||
      params.organizationId ||
      params.userId ||
      params.key ||
      params.sessionId ||
      params.ticketId ||
      params.jobName ||
      null;
    const ipAddress =
      request.ip || request.connection?.remoteAddress || 'UNKNOWN';
    const userAgent = request.headers['user-agent'] || 'UNKNOWN';
    const requestBody =
      request.body && Object.keys(request.body).length
        ? redact(JSON.parse(JSON.stringify(request.body)))
        : null;

    const write = (data: any) =>
      this.prisma.systemAuditLog
        .create({ data })
        .catch(() => undefined); // never fail the admin action over the log

    return next.handle().pipe(
      tap((data) => {
        let result: any = null;
        try {
          const json = data ? JSON.stringify(data) : '';
          // Keep the log row small: large responses (exports, lists) are summarised.
          result =
            json && json.length <= 20000
              ? redact(JSON.parse(json))
              : json
                ? { summary: `response of ${json.length} characters omitted` }
                : null;
        } catch {
          result = null;
        }
        void write({
          organizationId: 'SYSTEM',
          actorId: user.id,
          actionType,
          targetEntity,
          targetId,
          ipAddress,
          userAgent,
          snapshot: { request: requestBody, result },
        });
      }),
      catchError((error) => {
        void write({
          organizationId: 'SYSTEM',
          actorId: user.id,
          actionType: `${actionType} (FAILED)`,
          targetEntity,
          targetId,
          ipAddress,
          userAgent,
          snapshot: { request: requestBody, error: error?.message },
        });
        return throwError(() => error);
      }),
    );
  }
}
