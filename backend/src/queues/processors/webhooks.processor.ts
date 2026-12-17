import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';

@Processor('webhooks')
export class WebhooksQueueProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhooksQueueProcessor.name);

  constructor(private readonly httpService: HttpService) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    switch (job.name) {
      case 'dispatch-webhook':
        return this.handleDispatchWebhook(job.data);
      default:
        this.logger.warn(`Unknown job name: ${job.name}`);
    }
  }

  private async handleDispatchWebhook(data: {
    url: string;
    event: string;
    payload: any;
    secret?: string;
  }) {
    const { url, event, payload, secret } = data;
    const timestamp = Date.now().toString();
    const signaturePayload = `${timestamp}.${JSON.stringify(payload)}`;
    let signature = '';

    if (secret) {
      signature = crypto
        .createHmac('sha256', secret)
        .update(signaturePayload)
        .digest('hex');
    }

    try {
      await firstValueFrom(
        this.httpService.post(url, payload, {
          headers: {
            'Content-Type': 'application/json',
            'x-webhook-event': event,
            'x-webhook-timestamp': timestamp,
            ...(signature && { 'x-webhook-signature': `sha256=${signature}` }),
          },
          timeout: 5000,
        }),
      );
      this.logger.log(
        `Successfully dispatched webhook to ${url} for event ${event}`,
      );
    } catch (error: any) {
      this.logger.error(
        `Failed to dispatch webhook to ${url} for event ${event}: ${error.message}`,
      );
      throw error; // Let BullMQ handle retries based on backoff config
    }
  }
}
