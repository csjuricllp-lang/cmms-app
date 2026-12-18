import { ForbiddenException } from '@nestjs/common';

/**
 * One rule for "may members of this company use the app right now".
 * Used at login, 2FA, organization switch, token refresh and on every request,
 * so a company the platform admin suspends or closes is cut off everywhere at once.
 * Platform admins (systemRole other than NONE) are never blocked.
 */
export function organizationAccessError(
  org: {
    status?: string | null;
    deletedAt?: Date | null;
    subscriptionEndsAt?: Date | null;
  } | null | undefined,
  options: {
    systemRole?: string | null;
    enforceBilling?: boolean;
    membershipEndsAt?: Date | null;
  } = {},
): string | null {
  if (!org) return 'This company account could not be found.';
  if (options.systemRole && options.systemRole !== 'NONE') return null;

  if (org.deletedAt) return 'This company account has been closed.';

  switch (org.status) {
    case 'SUSPENDED':
      return 'This company account has been suspended. Please contact support.';
    case 'ARCHIVED':
    case 'PENDING_DELETION':
      return 'This company account has been closed. Please contact support.';
    case 'PENDING_APPROVAL':
      return 'This company account is waiting for approval.';
  }

  if (options.enforceBilling) {
    const now = new Date();
    if (org.subscriptionEndsAt && new Date(org.subscriptionEndsAt) < now) {
      return "This company's subscription has expired. Please contact support to renew.";
    }
    if (options.membershipEndsAt && new Date(options.membershipEndsAt) < now) {
      return 'Your access to this company has expired.';
    }
  }

  return null;
}

export function assertOrganizationAccessible(
  ...args: Parameters<typeof organizationAccessError>
) {
  const message = organizationAccessError(...args);
  if (message) throw new ForbiddenException(message);
}

/**
 * The billing switch is read on every request, so it is cached briefly.
 * A change in the Control Center applies within this window.
 */
let billingCache: { value: boolean; at: number } | null = null;
const BILLING_CACHE_MS = 30_000;

export async function shouldEnforceBillingCached(prisma: any): Promise<boolean> {
  if (billingCache && Date.now() - billingCache.at < BILLING_CACHE_MS) {
    return billingCache.value;
  }
  const config = await prisma.platformConfiguration.findUnique({
    where: { id: 'global' },
    select: { enforceSubscriptionBilling: true },
  });
  const value = config?.enforceSubscriptionBilling ?? true;
  billingCache = { value, at: Date.now() };
  return value;
}

export function clearBillingCache() {
  billingCache = null;
}
