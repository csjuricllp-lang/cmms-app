import {
  Controller,
  Get,
  UseGuards,
  Sse,
  UseInterceptors,
} from '@nestjs/common';
import { SystemAuditInterceptor } from '../audit/system-audit.interceptor';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Observable } from 'rxjs';
import { SystemAdminGuard } from '../guards/system-admin.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';
import {
  SystemLoggerService,
  LogEntry,
} from '../../system-logs/system-logger.service';

@Controller('system/logs')
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@AllowAnyRole()
@UseInterceptors(SystemAuditInterceptor)
export class SystemLogsAdminController {
  constructor(private eventEmitter: EventEmitter2) {}

  @Get('history')
  getHistory(): LogEntry[] {
    return SystemLoggerService.getHistory();
  }

  @Sse('stream')
  streamLogs(): Observable<{ data: LogEntry }> {
    return new Observable((subscriber) => {
      const listener = (entry: LogEntry) => {
        subscriber.next({ data: entry });
      };

      this.eventEmitter.on('system.log', listener);

      return () => {
        this.eventEmitter.off('system.log', listener);
      };
    });
  }
}
