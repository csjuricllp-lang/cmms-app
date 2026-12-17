import { Module, Global } from '@nestjs/common';
import { WebhookService } from './webhook.service';
import { WebhookController } from './webhook.controller';
import { WebhookListener } from './webhook.listener';
import { HttpModule } from '@nestjs/axios';

import { WebhooksQueueProcessor } from '../queues/processors/webhooks.processor';

@Global()
@Module({
  imports: [HttpModule],
  providers: [WebhookService, WebhookListener, WebhooksQueueProcessor],
  controllers: [WebhookController],
  exports: [WebhookService],
})
export class WebhookModule {}
