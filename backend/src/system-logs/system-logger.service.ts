import { ConsoleLogger, Injectable, Scope } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface LogEntry {
  level: string;
  message: string;
  context?: string;
  timestamp: string;
}

@Injectable()
export class SystemLoggerService extends ConsoleLogger {
  private static readonly MAX_LOGS = 500;
  private static readonly logsBuffer: LogEntry[] = [];

  constructor(private eventEmitter: EventEmitter2) {
    super();
  }

  static getHistory(): LogEntry[] {
    return this.logsBuffer;
  }

  private pushLog(level: string, message: any, context?: string) {
    const entry: LogEntry = {
      level,
      message: typeof message === 'string' ? message : JSON.stringify(message),
      context,
      timestamp: new Date().toISOString(),
    };

    SystemLoggerService.logsBuffer.push(entry);
    if (SystemLoggerService.logsBuffer.length > SystemLoggerService.MAX_LOGS) {
      SystemLoggerService.logsBuffer.shift();
    }

    // Emit event asynchronously so logging doesn't block
    setImmediate(() => {
      try {
        this.eventEmitter.emit('system.log', entry);
      } catch (e) {
        // Suppress errors during emission
      }
    });
  }

  log(message: any, context?: string) {
    super.log(message, context);
    this.pushLog('INFO', message, context);
  }

  error(message: any, stackOrContext?: string) {
    super.error(message, stackOrContext);
    this.pushLog('ERROR', message, stackOrContext);
  }

  warn(message: any, context?: string) {
    super.warn(message, context);
    this.pushLog('WARN', message, context);
  }

  debug(message: any, context?: string) {
    super.debug(message, context);
    this.pushLog('DEBUG', message, context);
  }

  verbose(message: any, context?: string) {
    super.verbose(message, context);
    this.pushLog('VERBOSE', message, context);
  }
}
