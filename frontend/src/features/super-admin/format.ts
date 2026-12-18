// Shared display helpers for the Control Center.

export const ORG_STATUS_OPTIONS = [
  'ALL',
  'ACTIVE',
  'SUSPENDED',
  'PENDING_APPROVAL',
  'PENDING_DELETION',
  'ARCHIVED',
] as const;

const ORG_STATUS_LABELS: Record<string, string> = {
  ALL: 'All statuses',
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  PENDING_APPROVAL: 'Awaiting approval',
  PENDING_DELETION: 'Pending deletion',
  ARCHIVED: 'Archived',
};

export const orgStatusLabel = (status?: string | null) =>
  (status && ORG_STATUS_LABELS[status]) || (status ? titleCase(status) : 'Unknown');

export const orgStatusClass = (status?: string | null) => {
  switch (status) {
    case 'ACTIVE':
      return 'bg-emerald-100 text-emerald-800';
    case 'SUSPENDED':
      return 'bg-red-100 text-red-800';
    case 'PENDING_APPROVAL':
      return 'bg-amber-100 text-amber-800';
    case 'PENDING_DELETION':
      return 'bg-orange-100 text-orange-800';
    default:
      return 'bg-gray-100 text-gray-700';
  }
};

const SUB_STATUS_LABELS: Record<string, string> = {
  TRIAL: 'Trial',
  ACTIVE: 'Paid',
  CANCELLED: 'Cancelled',
};

export const subscriptionLabel = (status?: string | null) =>
  (status && SUB_STATUS_LABELS[status]) || (status ? titleCase(status) : 'No subscription');

export const subscriptionClass = (status?: string | null) => {
  switch (status) {
    case 'TRIAL':
      return 'bg-blue-100 text-blue-800';
    case 'ACTIVE':
      return 'bg-emerald-100 text-emerald-800';
    case 'CANCELLED':
      return 'bg-red-100 text-red-800';
    default:
      return 'bg-gray-100 text-gray-700';
  }
};

/** "PENDING_DELETION" -> "Pending deletion", "PROFESSIONAL" -> "Professional". */
export function titleCase(value: string) {
  const words = value.replace(/[_-]+/g, ' ').toLowerCase().trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const formatINR = (amount: number | string | null | undefined, decimals = 0) =>
  '₹' +
  Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

export const formatDate = (value?: string | Date | null) =>
  value
    ? new Date(value).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';

/** The server's message for a failed request, or a fallback. */
export const errorMessage = (error: any, fallback: string) => {
  const m = error?.response?.data?.message;
  if (Array.isArray(m)) return m.join('. ');
  return typeof m === 'string' && m ? m : fallback;
};

const ACTION_LABELS: [RegExp, string][] = [
  [/^POST \/system\/billing\/invoices\/:id\/credit$/, 'Applied a credit to an invoice'],
  [/^POST \/system\/billing\/invoices\/:id\/fail$/, 'Marked an invoice as failed'],
  [/^POST \/system\/broadcasts$/, 'Created an announcement'],
  [/^PATCH \/system\/broadcasts\/:id$/, 'Edited an announcement'],
  [/^DELETE \/system\/broadcasts\/:id$/, 'Deleted an announcement'],
  [/^POST \/system\/data\/garbage-collect$/, 'Ran data clean-up'],
  [/^POST \/system\/feature-flags/, 'Changed a feature flag'],
  [/^DELETE \/system\/feature-flags/, 'Changed a feature flag'],
  [/^POST \/system\/impersonation\/start$/, 'Started viewing as a company'],
  [/^PATCH \/system\/impersonation\/:sessionId\/end$/, 'Stopped viewing as a company'],
  [/^POST \/system\/internal\/seed$/, 'Added sample data to a sandbox'],
  [/^POST \/system\/internal\/cache\/clear$/, 'Cleared failed background jobs'],
  [/^POST \/system\/internal\/crons\/trigger/, 'Ran a scheduled job'],
  [/^POST \/system\/organizations$/, 'Created a sandbox company'],
  [/^PATCH \/system\/organizations\/:id\/status$/, 'Changed a company status'],
  [/^PATCH \/system\/organizations\/:id\/plan$/, 'Changed a plan or limits'],
  [/^PATCH \/system\/organizations\/:id\/approve$/, 'Approved a company'],
  [/^PATCH \/system\/organizations\/:id\/suspend$/, 'Suspended a company'],
  [/^PATCH \/system\/organizations\/:id\/reactivate$/, 'Reactivated a company'],
  [/^PATCH \/system\/organizations\/:id\/archive$/, 'Archived a company'],
  [/^PATCH \/system\/organizations\/:id\/request-deletion$/, 'Asked to close a company account'],
  [/^PATCH \/system\/organizations\/:id\/modules$/, 'Turned modules on or off'],
  [/^(PATCH|PUT) \/system\/organizations\/:id$/, 'Edited company details'],
  [/^DELETE \/system\/organizations\/:id\/hard-delete$/, 'Permanently deleted a company'],
  [/^(POST|DELETE) \/system\/queues/, 'Changed background jobs'],
  [/^POST \/system\/security\/unlock-account/, 'Unlocked an account'],
  [/^POST \/system\/security\/revoke-session/, 'Ended a sign-in session'],
  [/^(POST|DELETE) \/system\/organizations\/:id\/sso$/, 'Changed single sign-on'],
  [/^POST \/system\/subscriptions\/:orgId\/trial\/approve$/, 'Started a trial'],
  [/^POST \/system\/subscriptions\/:orgId\/trial\/extend$/, 'Extended a trial'],
  [/^POST \/system\/subscriptions\/:orgId\/cancel$/, 'Cancelled a subscription'],
  [/^PATCH \/system\/subscriptions\/:orgId\/renewal$/, 'Changed a renewal date'],
  [/^POST \/system\/support\/impersonate/, 'Started viewing as a user'],
  [/^POST \/system\/support\/reset-password/, 'Sent a password reset'],
  [/^POST \/system\/support\/tickets\/:ticketId\/reply$/, 'Replied to a support ticket'],
  [/^POST \/system\/support\/tickets\/:ticketId\/resolve$/, 'Resolved a support ticket'],
  [/^PATCH \/system\/settings$/, 'Changed platform settings'],
  [/^POST \/system\/usage\/:orgId\/exception$/, 'Changed usage limits'],
  [/^POST \/system\/users\/:id\/assign-organization$/, 'Added a user to a company'],
  [/^PATCH \/system\/users\/:id\/tester$/, 'Changed tester access'],
  [/^PATCH \/system\/users\/:id\/suspend$/, 'Suspended a user'],
  [/^PATCH \/system\/users\/:id\/activate$/, 'Reactivated a user'],
  [/^POST \/system\/users\/:id\/sign-out$/, 'Signed a user out everywhere'],
  [/^POST \/system\/users\/:id\/sign-out-session$/, 'Ended a user session'],
  [/^LOGIN_FAILED$/, 'Wrong password entered'],
  [/^ACCOUNT_LOCKED$/, 'Account locked after wrong passwords'],
  [/IMPERSONATION_STARTED$/, 'Started viewing as a company'],
  [/IMPERSONATION_ENDED$/, 'Stopped viewing as a company'],
];

/** Plain-English description of an audit log action such as "PATCH /system/organizations/:id/suspend". */
export const describeAction = (actionType?: string | null) => {
  if (!actionType) return 'Unknown action';
  const failed = actionType.endsWith(' (FAILED)');
  const raw = failed ? actionType.slice(0, -' (FAILED)'.length) : actionType;
  const hit = ACTION_LABELS.find(([re]) => re.test(raw));
  const label = hit ? hit[1] : /^[A-Z_]+$/.test(raw) ? titleCase(raw) : raw;
  return failed ? `${label} (failed)` : label;
};
