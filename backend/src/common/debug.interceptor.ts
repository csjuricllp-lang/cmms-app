import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { TenancyContext } from './tenancy.context';

@Injectable()
export class DebugInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    console.log('[DebugInterceptor] URL:', req.url);
    console.log('[DebugInterceptor] req.user:', !!req.user);
    try {
      console.log(
        '[DebugInterceptor] TenancyContext:',
        TenancyContext.organizationId,
      );
    } catch (e: any) {
      console.log('[DebugInterceptor] TenancyContext Error:', e.message);
    }
    return next.handle();
  }
}
