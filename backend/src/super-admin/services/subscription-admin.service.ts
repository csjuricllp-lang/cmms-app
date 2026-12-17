import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SubscriptionAdminService {
  constructor(private prisma: PrismaService) {}

  async approveTrial(organizationId: string, endDate?: string) {
    const defaultEndDate = new Date();
    defaultEndDate.setDate(defaultEndDate.getDate() + 14); // 14 days default trial

    const parsedEndDate = endDate ? new Date(endDate) : defaultEndDate;

    return this.prisma.organizationSubscription.update({
      where: { organizationId },
      data: {
        status: 'TRIAL',
        trialEndsAt: parsedEndDate,
      },
    });
  }

  async extendTrial(
    organizationId: string,
    newEndDate: string,
    reason: string,
  ) {
    if (!reason)
      throw new BadRequestException('Trial extension requires a reason');

    const subscription = await this.prisma.organizationSubscription.findUnique({
      where: { organizationId },
    });

    if (!subscription || subscription.status !== 'TRIAL') {
      throw new BadRequestException(
        'Organization is not currently in an active trial',
      );
    }

    return this.prisma.organizationSubscription.update({
      where: { organizationId },
      data: {
        trialEndsAt: new Date(newEndDate),
        trialExtensionReason: reason,
      },
    });
  }

  async cancelSubscription(organizationId: string, reason: string) {
    if (!reason)
      throw new BadRequestException('Cancellation requires a reason');

    const subscription = await this.prisma.organizationSubscription.findUnique({
      where: { organizationId },
    });

    if (!subscription) throw new NotFoundException('Subscription not found');

    // Default behavior: access follows end-of-term rule.
    // The actual end-of-term logic would run a cron to suspend the account once endDate hits.
    const endDate = subscription.renewalDate || new Date();

    return this.prisma.organizationSubscription.update({
      where: { organizationId },
      data: {
        cancellationReason: reason,
        endDate: endDate,
        status: 'CANCELLED',
      },
    });
  }

  async adjustRenewal(organizationId: string, newDate: string) {
    return this.prisma.organizationSubscription.update({
      where: { organizationId },
      data: {
        renewalDate: new Date(newDate),
      },
    });
  }
}
