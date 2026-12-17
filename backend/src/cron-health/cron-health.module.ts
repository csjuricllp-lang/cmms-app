import { Module, Global } from '@nestjs/common';
import { CronHealthService } from '../super-admin/services/cron-health.service';

@Global()
@Module({
  providers: [CronHealthService],
  exports: [CronHealthService],
})
export class CronHealthModule {}
