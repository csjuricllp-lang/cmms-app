import { Module } from '@nestjs/common';
import { SLAService } from './sla.service';
import { SLAScheduler } from './sla.scheduler';
import { PrismaModule } from '../prisma/prisma.module';
import { QueuesModule } from '../queues/queues.module';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [
    PrismaModule,
    QueuesModule,
    // Timed jobs are switched on once, in AppModule. A second forRoot() here made
    // every @Cron job in the app run twice.
    SettingsModule,
  ],
  providers: [SLAService, SLAScheduler],
  exports: [SLAService],
})
export class SLAModule {}
