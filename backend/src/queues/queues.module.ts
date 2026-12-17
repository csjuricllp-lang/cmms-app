import { Module, Global, Logger } from '@nestjs/common';
import { BullModule, getQueueToken } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { NotificationsQueueProcessor } from './processors/notifications.processor';
import { MaintenanceQueueProcessor } from './processors/maintenance.processor';
import { AuditQueueProcessor } from './processors/audit.processor';
import { UploadsQueueProcessor } from './processors/uploads.processor';
import { Queue } from 'bullmq';

const useRedis = !!(process.env.REDIS_HOST || process.env.REDIS_URL);
const mockQueue = {
  add: async () => ({ id: 'mock-id' }),
  getWaitingCount: async () => 0,
  getActiveCount: async () => 0,
  getCompletedCount: async () => 0,
  getFailedCount: async () => 0,
  getDelayedCount: async () => 0,
  getFailed: async () => [],
  getJob: async () => null,
};

@Global()
@Module({
  imports: useRedis
    ? [
        ConfigModule,
        BullModule.forRootAsync({
          imports: [ConfigModule],
          useFactory: async (configService: ConfigService) => {
            const url = configService.get<string>('REDIS_URL');
            const connectionOptions = {
              maxRetriesPerRequest: null,
              connectTimeout: 2000,
              retryStrategy: (times: number) => Math.min(times * 50, 2000), // Standard ioredis retry strategy for BullMQ
            };

            if (url) {
              return { connection: { url, ...connectionOptions } };
            }
            return {
              connection: {
                host: configService.get<string>('REDIS_HOST', 'localhost'),
                port: configService.get<number>('REDIS_PORT', 6379),
                password: configService.get<string>('REDIS_PASSWORD'),
                ...connectionOptions,
              },
            };
          },
          inject: [ConfigService],
        }),
        BullModule.registerQueue(
          { name: 'notifications' },
          { name: 'maintenance' },
          { name: 'audit' },
          { name: 'uploads' },
          { name: 'webhooks' },
        ),
      ]
    : [ConfigModule],
  providers: useRedis
    ? [
        NotificationsQueueProcessor,
        MaintenanceQueueProcessor,
        AuditQueueProcessor,
        UploadsQueueProcessor,
        {
          provide: 'BullQueue_notifications',
          useFactory: (queue: Queue) => queue,
          inject: [getQueueToken('notifications')],
        },
        {
          provide: 'BullQueue_maintenance',
          useFactory: (queue: Queue) => queue,
          inject: [getQueueToken('maintenance')],
        },
        {
          provide: 'BullQueue_audit',
          useFactory: (queue: Queue) => queue,
          inject: [getQueueToken('audit')],
        },
        {
          provide: 'BullQueue_uploads',
          useFactory: (queue: Queue) => queue,
          inject: [getQueueToken('uploads')],
        },
        {
          provide: 'BullQueue_webhooks',
          useFactory: (queue: Queue) => queue,
          inject: [getQueueToken('webhooks')],
        },
      ]
    : [
        { provide: 'BullQueue_notifications', useValue: mockQueue },
        { provide: 'BullQueue_maintenance', useValue: mockQueue },
        { provide: 'BullQueue_audit', useValue: mockQueue },
        { provide: 'BullQueue_uploads', useValue: mockQueue },
        { provide: 'BullQueue_webhooks', useValue: mockQueue },
      ],
  exports: [
    'BullQueue_notifications',
    'BullQueue_maintenance',
    'BullQueue_audit',
    'BullQueue_uploads',
    'BullQueue_webhooks',
  ],
})
export class QueuesModule {
  constructor() {
    if (process.env.NODE_ENV === 'production' && !useRedis) {
      Logger.warn(
        'Redis is not configured. Background queues are running in MOCK mode: jobs will not be persisted or retried.',
        'QueuesModule',
      );
    }
  }
}
