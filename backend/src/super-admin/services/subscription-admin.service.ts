import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Trial, renewal and cancellation. Every change writes the date that login
 * enforces (Organization.subscriptionEndsAt) as well as the subscription row,
 * and creates the subscription row when the company has none yet.
 */
@Injectable()
export class SubscriptionAdminService {
  constructor(private prisma: PrismaService) {}

  private parseDate(value: string | undefined, label: string) {
    const d = value ? new Date(value) : null;
    if (!d || isNaN(d.getTime())) {
      throw new BadRequestException(`${label} is not a valid date.`);
    }
    return d;
  }

  private async apply(
    organizationId: string,
    data: Record<string, any>,
    accessEndsAt: Date | null,
  ) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, plan: true },
    });
    if (!org) throw new NotFoundException('Organization not found.');

    const [, subscription] = await this.prisma.$transaction([
      this.prisma.organization.update({
        where: { id: organizationId },
        data: { subscriptionEndsAt: accessEndsAt },
      }),
      this.prisma.organizationSubscription.upsert({
        where: { organizationId },
        update: data,
        create: { organizationId, planId: org.plan || 'CUSTOM', ...data },
      }),
    ]);
    return subscription;
  }

  async approveTrial(organizationId: string, endDate?: string) {
    const end = endDate
      ? this.parseDate(endDate, 'Trial end date')
      : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    return this.apply(
      organizationId,
      { status: 'TRIAL', trialEndsAt: end, renewalDate: end },
      end,
    );
  }

  async extendTrial(
    organizationId: string,
    newEndDate: string,
    reason: string,
  ) {
    if (!reason)
      throw new BadRequestException('Trial extension requires a reason');
    const end = this.parseDate(newEndDate, 'New trial end date');
    if (end < new Date()) {
      throw new BadRequestException('The new trial end date must be in the future.');
    }
    return this.apply(
      organizationId,
      {
        status: 'TRIAL',
        trialEndsAt: end,
        renewalDate: end,
        trialExtensionReason: reason,
      },
      end,
    );
  }

  /**
   * Access continues until the end of the paid term, then stops. With no term
   * end on record, access stops now.
   */
  async cancelSubscription(organizationId: string, reason: string) {
    if (!reason)
      throw new BadRequestException('Cancellation requires a reason');

    const [subscription, org] = await Promise.all([
      this.prisma.organizationSubscription.findUnique({
        where: { organizationId },
      }),
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { subscriptionEndsAt: true },
      }),
    ]);
    if (!org) throw new NotFoundException('Organization not found.');

    const now = new Date();
    const termEnd = subscription?.renewalDate || org.subscriptionEndsAt;
    const endDate = termEnd && termEnd > now ? termEnd : now;

    return this.apply(
      organizationId,
      { cancellationReason: reason, endDate, status: 'CANCELLED' },
      endDate,
    );
  }

  async adjustRenewal(organizationId: string, newDate: string) {
    const date = this.parseDate(newDate, 'Renewal date');
    return this.apply(organizationId, { renewalDate: date }, date);
  }
}
