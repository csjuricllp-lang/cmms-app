import React, { useEffect, useState } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, CreditCard, Activity, Users, Building2, LogIn, MessageSquare, Copy,
  Layers, Package, ShoppingCart, Gauge, Truck, BarChart3, CheckSquare, GitBranch,
  RefreshCcw, AlertCircle, Clock, CheckCheck, ShieldCheck, Key, Mail, Files, FileCheck,
  Plus, KeyRound, Database, Download, Trash2, Pencil,
} from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import toast from 'react-hot-toast';
import { beginImpersonation } from '../impersonation';
import {
  orgStatusLabel,
  orgStatusClass,
  subscriptionLabel,
  subscriptionClass,
  titleCase,
  formatINR,
  formatDate,
  errorMessage,
} from '../format';

// ---------------------------------------------------------------------------
// Shared look for this page. Button colours are unchanged from the original
// design; only size, spacing and type were standardised.
// ---------------------------------------------------------------------------
const card = 'bg-white border border-gray-200 rounded-xl';
const labelCls = 'block text-[12px] font-medium text-gray-600 mb-1';
const inputCls =
  'w-full h-9 px-3 bg-white border border-gray-300 rounded-lg text-[13px] text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500';
const btn = 'inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-[13px] font-medium transition-colors disabled:opacity-50 whitespace-nowrap';
const btnOutline = `${btn} bg-white border border-gray-300 text-gray-700 hover:bg-gray-50`;
const btnPrimary = `${btn} bg-indigo-600 text-white hover:bg-indigo-700`;
const pill = 'inline-flex items-center px-2 py-0.5 rounded-full text-[12px] font-medium';

const SectionHeader = ({ title, description, right }: { title: string; description?: React.ReactNode; right?: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-3 mb-4">
    <div className="min-w-0 flex-1">
      <h3 className="text-[15px] font-semibold text-gray-900">{title}</h3>
      {description && <p className="text-[13px] text-gray-500 mt-0.5 max-w-2xl">{description}</p>}
    </div>
    {right && <div className="shrink-0">{right}</div>}
  </div>
);

const Toggle = ({ checked, onChange, disabled, onColor = 'peer-checked:bg-indigo-600', label }: {
  checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; onColor?: string; label: string;
}) => (
  <label className="relative inline-flex items-center cursor-pointer shrink-0" title={label}>
    <input type="checkbox" className="sr-only peer" aria-label={label} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <div className={`w-9 h-5 bg-gray-300 rounded-full peer peer-disabled:opacity-50 peer-checked:after:translate-x-4 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:shadow-sm after:transition-all ${onColor}`} />
  </label>
);

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-[12px] text-gray-500">{label}</dt>
    <dd className="mt-0.5 text-[13px] font-medium text-gray-900 break-words">{children}</dd>
  </div>
);

const TABS = [
  { id: 'overview', label: 'Overview', icon: Building2 },
  { id: 'modules', label: 'Modules', icon: Layers },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'billing', label: 'Billing', icon: CreditCard },
  { id: 'usage', label: 'Usage and limits', icon: Activity },
  { id: 'communication', label: 'Messaging', icon: MessageSquare },
  { id: 'security', label: 'Single sign-on', icon: KeyRound },
  { id: 'compliance', label: 'Data and deletion', icon: Database },
];

const planName = (plan?: string | null) => (plan ? titleCase(plan) : 'No plan');

export const OrganizationDetailPage = () => {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const activeTab = TABS.some(t => t.id === params.get('tab')) ? (params.get('tab') as string) : 'overview';
  const setActiveTab = (tab: string) => setParams(tab === 'overview' ? {} : { tab }, { replace: true });
  const [org, setOrg] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchOrg = async () => {
    try {
      setLoading(true);
      const { data } = await superAdminClient.get(`/organizations/${id}`);
      setOrg(data);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load this company'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrg();
  }, [id]);

  if (loading && !org) return (
    <div className="space-y-4 max-w-6xl mx-auto animate-pulse">
      <div className="h-24 bg-gray-200 rounded-xl" />
      <div className="h-20 bg-gray-200 rounded-xl" />
      <div className="h-80 bg-gray-200 rounded-xl" />
    </div>
  );

  if (!org) return (
    <div className="p-8 text-center">
      <h3 className="text-[15px] font-semibold text-gray-900">Company not found</h3>
      <Link to="/super-admin/organizations" className="mt-3 inline-block text-[13px] text-indigo-600 hover:underline">
        Back to companies
      </Link>
    </div>
  );

  // Suspend, archive and close all sign the company's users out (server org-access
  // rule); reactivate lets them back in.
  const handleAction = async (action: 'suspend' | 'reactivate' | 'archive' | 'close') => {
    let body: any = undefined;
    if (action === 'suspend') {
      const reason = window.prompt(`Why are you suspending ${org.name}? Everyone in it is signed out and cannot sign in until you reactivate it.`);
      if (!reason || !reason.trim()) return;
      body = { reason: reason.trim() };
    } else if (action === 'archive') {
      if (!window.confirm(`Archive ${org.name}? Everyone in it loses access until you reactivate it. No data is deleted.`)) return;
    } else if (action === 'close') {
      const confirmName = window.prompt(`Close ${org.name}'s account? Everyone loses access and the company is marked for deletion. Its data is kept until you delete it under "Data and deletion". Type "${org.name}" to confirm:`);
      if (confirmName === null) return;
      if (confirmName !== org.name) {
        toast.error("The name didn't match.");
        return;
      }
    }
    const endpoint = action === 'close' ? 'request-deletion' : action;
    try {
      await superAdminClient.patch(`/organizations/${org.id}/${endpoint}`, body);
      const done: Record<string, string> = {
        suspend: 'Company suspended',
        reactivate: 'Company reactivated',
        archive: 'Company archived',
        close: 'Company account closed',
      };
      toast.success(done[action]);
      fetchOrg();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not update the company'));
    }
  };

  const startImpersonation = async () => {
    const reason = window.prompt(`Why do you need to open ${org.name}'s account? This is recorded in the audit log.`);
    if (!reason || !reason.trim()) return;
    try {
      const { data } = await superAdminClient.post(`/impersonation/start`, { organizationId: org.id, reason: reason.trim() });
      await beginImpersonation(data, org.name);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not open this company'));
    }
  };

  const copyId = () => navigator.clipboard.writeText(org.id).then(() => toast.success('Company ID copied'));

  const c = org._count || {};
  const storageMB = (org.totalStorageBytes || 0) / (1024 * 1024);
  const stats: [string, React.ReactNode][] = [
    ['Users', c.members || 0],
    ['Assets', c.assets || 0],
    ['Work orders', c.workOrders || 0],
    ['Locations', c.locations || 0],
    ['PM plans', c.pmSchedules || 0],
    ['Parts', c.parts || 0],
    ['Vendors', c.vendors || 0],
    ['Customers', c.customers || 0],
    ['Meters', c.meters || 0],
    ['Files', storageMB >= 1024 ? `${(storageMB / 1024).toFixed(1)} GB` : `${storageMB.toFixed(storageMB < 10 ? 1 : 0)} MB`],
  ];

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-10">
      {/* Header */}
      <div className={`${card} px-5 py-4 flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/super-admin/organizations" title="Back to companies" className="p-1.5 -ml-1.5 hover:bg-gray-100 rounded-lg transition-colors shrink-0">
            <ArrowLeft size={18} className="text-gray-500" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[20px] font-semibold text-gray-900 break-words">{org.name}</h1>
              <span className={`${pill} ${orgStatusClass(org.status)}`}>{orgStatusLabel(org.status)}</span>
            </div>
            <div className="mt-0.5 flex items-center gap-x-2 gap-y-0.5 flex-wrap text-[12px] text-gray-500">
              <span>{planName(org.plan)} plan</span>
              <span className="text-gray-300">·</span>
              <span>{subscriptionLabel(org.subscription?.status)}</span>
              <span className="text-gray-300">·</span>
              <span>Joined {formatDate(org.createdAt)}</span>
              <span className="text-gray-300">·</span>
              <button onClick={copyId} className="inline-flex items-center gap-1 hover:text-gray-700" title={org.id}>
                ID {org.id.slice(0, 8)} <Copy size={12} />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={startImpersonation} className={`${btn} bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200`}>
            <LogIn size={15} /> View as company
          </button>
          <div className="w-px h-6 bg-gray-200 mx-1 hidden sm:block" />
          {org.status === 'ACTIVE' ? (
            <button onClick={() => handleAction('suspend')} className={btnOutline}>Suspend</button>
          ) : (
            <button onClick={() => handleAction('reactivate')} className={`${btn} bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200`}>
              Reactivate
            </button>
          )}
          <button onClick={() => handleAction('archive')} disabled={org.status === 'ARCHIVED'} className={btnOutline}>Archive</button>
          <button onClick={() => handleAction('close')} disabled={org.status === 'PENDING_DELETION'} className={`${btn} bg-red-50 border border-red-200 text-red-700 hover:bg-red-100`}>
            Close account
          </button>
        </div>
      </div>

      {/* Key figures */}
      <div className="grid grid-cols-2 sm:grid-cols-5 xl:grid-cols-10 gap-px bg-gray-200 border border-gray-200 rounded-xl overflow-hidden">
        {stats.map(([label, value]) => (
          <div key={label} className="bg-white px-3 py-3 min-w-0">
            <div className="text-[12px] leading-4 text-gray-500">{label}</div>
            <div className="text-[18px] font-semibold text-gray-900 tabular-nums leading-tight mt-1 break-words">{value}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className={card}>
        <div className="flex flex-wrap gap-x-1 px-2 border-b border-gray-200" role="tablist">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center gap-1.5 px-3 py-3 text-[13px] font-medium whitespace-nowrap transition-colors ${
                  isActive ? 'text-indigo-600' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                <Icon size={15} />
                {tab.label}
                {isActive && <span className="absolute -bottom-px left-2 right-2 h-0.5 rounded-full bg-indigo-600" />}
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {activeTab === 'overview' && <OverviewTab org={org} onUpdate={fetchOrg} />}
          {activeTab === 'modules' && <ModulesTab org={org} onUpdate={fetchOrg} />}
          {activeTab === 'members' && <MembersTab org={org} />}
          {activeTab === 'billing' && <BillingTab org={org} onUpdate={fetchOrg} />}
          {activeTab === 'usage' && <UsageTab org={org} />}
          {activeTab === 'communication' && <CommunicationTab org={org} onUpdate={fetchOrg} />}
          {activeTab === 'security' && <SecurityTab org={org} />}
          {activeTab === 'compliance' && <ComplianceTab org={org} />}
        </div>
      </div>
    </div>
  );
};

// --- Overview ---------------------------------------------------------------

const OverviewTab = ({ org, onUpdate }: { org: any, onUpdate: () => void }) => {
  const sub = org.subscription || {};
  const toDateInput = (v?: string | null) => (v ? new Date(v).toISOString().split('T')[0] : '');
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    plan: org.plan || '',
    status: sub.status || 'ACTIVE',
    accessEndsAt: toDateInput(org.subscriptionEndsAt),
    maxUsers: sub.maxUsers ?? '',
    maxAssets: sub.maxAssets ?? '',
  });

  const expired = org.subscriptionEndsAt && new Date(org.subscriptionEndsAt) < new Date();
  const admin = (org.members || []).find((m: any) => /admin|owner|management/i.test(m.role?.name || '')) || org.members?.[0];

  const handleSave = async () => {
    if (!form.plan.trim()) {
      toast.error('Enter a plan name');
      return;
    }
    try {
      setSaving(true);
      await superAdminClient.patch(`/organizations/${org.id}/plan`, {
        plan: form.plan.trim().toUpperCase(),
        status: form.status,
        accessEndsAt: form.accessEndsAt || null,
        maxUsers: form.maxUsers === '' ? null : Number(form.maxUsers),
        maxAssets: form.maxAssets === '' ? null : Number(form.maxAssets),
      });
      toast.success('Plan and access saved');
      setIsEditing(false);
      onUpdate();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not save the plan'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2">
        <SectionHeader
          title="Plan and access"
          description="Seat and asset limits apply straight away. The access date blocks sign-in only when billing enforcement is on in Configuration."
          right={!isEditing && (
            <button onClick={() => setIsEditing(true)} className={btnOutline}>
              <Pencil size={14} /> Edit
            </button>
          )}
        />

        {!isEditing ? (
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 p-4 rounded-xl bg-gray-50 border border-gray-200">
            <Fact label="Plan">{planName(org.plan)}</Fact>
            <Fact label="Subscription">
              <span className={`${pill} ${subscriptionClass(sub.status)}`}>{subscriptionLabel(sub.status)}</span>
            </Fact>
            <Fact label="Access until">
              <span className={expired ? 'text-red-600' : ''}>
                {org.subscriptionEndsAt ? formatDate(org.subscriptionEndsAt) : 'No end date'}{expired ? ' (ended)' : ''}
              </span>
            </Fact>
            <Fact label="Users">{sub.maxUsers ? `${org._count?.members || 0} of ${sub.maxUsers}` : `${org._count?.members || 0}, no limit`}</Fact>
            <Fact label="Assets">{sub.maxAssets ? `${org._count?.assets || 0} of ${sub.maxAssets}` : `${org._count?.assets || 0}, no limit`}</Fact>
            <Fact label="Trial ends">{sub.trialEndsAt ? formatDate(sub.trialEndsAt) : 'Not on trial'}</Fact>
          </dl>
        ) : (
          <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Plan name</label>
                <input value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })} list="plan-names" className={inputCls} placeholder="e.g. Professional" />
                <datalist id="plan-names">
                  {['FREE', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE'].map((p) => <option key={p} value={p} />)}
                </datalist>
              </div>
              <div>
                <label className={labelCls}>Subscription</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inputCls}>
                  <option value="TRIAL">Trial</option>
                  <option value="ACTIVE">Paid</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Access until</label>
                <input type="date" value={form.accessEndsAt} onChange={(e) => setForm({ ...form, accessEndsAt: e.target.value })} className={inputCls} />
                <p className="text-[12px] text-gray-500 mt-1">Leave empty for no end date.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Max users</label>
                  <input type="number" min={1} value={form.maxUsers} onChange={(e) => setForm({ ...form, maxUsers: e.target.value })} className={inputCls} placeholder="No limit" />
                </div>
                <div>
                  <label className={labelCls}>Max assets</label>
                  <input type="number" min={1} value={form.maxAssets} onChange={(e) => setForm({ ...form, maxAssets: e.target.value })} className={inputCls} placeholder="No limit" />
                </div>
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setIsEditing(false)} disabled={saving} className={btnOutline}>Cancel</button>
              <button onClick={handleSave} disabled={saving} className={btnPrimary}>{saving ? 'Saving…' : 'Save changes'}</button>
            </div>
          </div>
        )}
      </div>

      <div>
        <SectionHeader title="Account" />
        <dl className="space-y-3 p-4 rounded-xl border border-gray-200">
          <Fact label="Main contact">
            {admin ? <>{admin.user?.name || admin.user?.email}<span className="block text-[12px] font-normal text-gray-500 break-all">{admin.user?.email}</span></> : 'No members yet'}
          </Fact>
          <Fact label="Joined">{formatDate(org.createdAt)}</Fact>
          <Fact label="Last activity">
            {org.lastLogin
              ? <>{new Date(org.lastLogin.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}<span className="block text-[12px] font-normal text-gray-500 break-words">by {org.lastLogin.user?.name || org.lastLogin.user?.email}</span></>
              : 'No one has signed in yet'}
          </Fact>
        </dl>
      </div>
    </div>
  );
};

// --- Members ----------------------------------------------------------------

const MembersTab = ({ org }: { org: any }) => {
  const members: any[] = org.members || [];
  return (
    <div>
      <SectionHeader
        title={`${members.length} ${members.length === 1 ? 'member' : 'members'}`}
        description="Everyone who can sign in to this company. To suspend or move a person, use Users in the menu."
      />
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <table className="w-full table-fixed text-left text-[13px]">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr className="text-[12px] text-gray-500">
              <th className="px-4 py-2.5 font-medium">Name</th>
              <th className="px-4 py-2.5 font-medium w-40">Role</th>
              <th className="px-4 py-2.5 font-medium w-28">Status</th>
              <th className="px-4 py-2.5 font-medium w-44 hidden md:table-cell">Last signed in</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {members.map((ou: any) => (
              <tr key={ou.user.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 min-w-0">
                  <div className="font-medium text-gray-900 break-words">{ou.user.name || ou.user.email}</div>
                  <div className="text-[12px] text-gray-500 break-all">{ou.user.email}</div>
                </td>
                <td className="px-4 py-3 text-gray-700 break-words">{ou.role?.name ? titleCase(ou.role.name) : '—'}</td>
                <td className="px-4 py-3">
                  <span className={`${pill} ${ou.user.isActive === false ? 'bg-gray-100 text-gray-600' : 'bg-emerald-50 text-emerald-700'}`}>
                    {ou.user.isActive === false ? 'Suspended' : 'Active'}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-500 hidden md:table-cell">
                  {ou.user.lastLoginAt ? new Date(ou.user.lastLoginAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Never'}
                </td>
              </tr>
            ))}
            {members.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-gray-500">No one has joined this company yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// --- Billing ----------------------------------------------------------------

const BillingTab = ({ org, onUpdate }: { org: any, onUpdate: () => void }) => {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const sub = org.subscription || {};
  const toDateInput = (v?: string | null) => (v ? new Date(v).toISOString().split('T')[0] : '');
  const [subLoading, setSubLoading] = useState(false);
  const [renewalDate, setRenewalDate] = useState(toDateInput(sub.renewalDate || org.subscriptionEndsAt));
  const [cancelReason, setCancelReason] = useState('');
  const [trialEndDate, setTrialEndDate] = useState(toDateInput(sub.trialEndsAt));
  const [trialReason, setTrialReason] = useState('');

  const fetchInvoices = async () => {
    try {
      setLoading(true);
      const { data } = await superAdminClient.get(`/billing/${org.id}/invoices`);
      setInvoices(data || []);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load invoices'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
  }, [org.id]);

  const run = async (fn: () => Promise<unknown>, success: string, fallback: string) => {
    try {
      setSubLoading(true);
      await fn();
      toast.success(success);
      onUpdate();
    } catch (error) {
      toast.error(errorMessage(error, fallback));
    } finally {
      setSubLoading(false);
    }
  };

  const handleAdjustRenewal = () => {
    if (!renewalDate) return toast.error('Pick a date');
    run(
      () => superAdminClient.patch(`/subscriptions/${org.id}/renewal`, { newDate: renewalDate }),
      'Renewal date saved. Access now runs until this date.',
      'Could not change the renewal date',
    );
  };

  const handleExtendTrial = () => {
    if (!trialEndDate || !trialReason.trim()) return toast.error('Pick an end date and give a reason');
    run(
      () => superAdminClient.post(`/subscriptions/${org.id}/trial/extend`, { newEndDate: trialEndDate, reason: trialReason.trim() }),
      'Trial saved',
      'Could not save the trial',
    );
  };

  const handleCancelSubscription = () => {
    if (!cancelReason.trim()) return toast.error('Give a reason for cancelling');
    if (!window.confirm(`Cancel ${org.name}'s subscription? Access continues until the end of the paid term, then stops.`)) return;
    run(
      () => superAdminClient.post(`/subscriptions/${org.id}/cancel`, { reason: cancelReason.trim() }),
      'Subscription cancelled',
      'Could not cancel the subscription',
    );
  };

  const handleCredit = async (inv: any) => {
    const outstanding = Number(inv.amount || 0) - Number(inv.creditsApplied || 0);
    const amountStr = window.prompt(`Credit amount in ₹ for this invoice (up to ${formatINR(outstanding)}):`);
    if (!amountStr) return;
    const amount = Number(amountStr);
    if (!amount || amount <= 0) return toast.error('Enter an amount above zero');
    const reason = window.prompt('Reason for the credit (recorded in the audit log):');
    if (!reason || !reason.trim()) return;
    try {
      await superAdminClient.post(`/billing/invoices/${inv.id}/credit`, { amount, reason: reason.trim() });
      toast.success('Credit applied');
      fetchInvoices();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not apply the credit'));
    }
  };

  const totalPaid = invoices
    .filter(inv => inv.status === 'PAID')
    .reduce((sum, inv) => sum + Number(inv.amount || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <SectionHeader
          title="Subscription"
          description="The plan name, seat limit and access date are edited on the Overview tab."
          right={<span className={`${pill} ${subscriptionClass(sub.status)}`}>{subscriptionLabel(sub.status)}</span>}
        />

        <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-4 p-4 rounded-xl bg-gray-50 border border-gray-200 mb-4">
          <Fact label="Plan">{planName(org.plan)}</Fact>
          <Fact label="Started">{formatDate(sub.startDate || org.createdAt)}</Fact>
          <Fact label="Access until">{org.subscriptionEndsAt ? formatDate(org.subscriptionEndsAt) : 'No end date'}</Fact>
          <Fact label="Trial ends">{sub.trialEndsAt ? formatDate(sub.trialEndsAt) : 'Not on trial'}</Fact>
        </dl>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl border border-gray-200 flex flex-col gap-3">
            <div>
              <div className="text-[13px] font-semibold text-gray-900">Renewal date</div>
              <p className="text-[12px] text-gray-500">Access runs until this date.</p>
            </div>
            <input type="date" value={renewalDate} onChange={e => setRenewalDate(e.target.value)} className={inputCls} />
            <button disabled={subLoading} onClick={handleAdjustRenewal} className={`${btnOutline} mt-auto`}>Save renewal date</button>
          </div>

          <div className="p-4 rounded-xl border border-gray-200 flex flex-col gap-3">
            <div>
              <div className="text-[13px] font-semibold text-gray-900">{sub.status === 'TRIAL' ? 'Extend the trial' : 'Start a trial'}</div>
              <p className="text-[12px] text-gray-500">Pick when the trial ends.</p>
            </div>
            <input type="date" value={trialEndDate} onChange={e => setTrialEndDate(e.target.value)} className={inputCls} />
            <input type="text" placeholder="Reason" value={trialReason} onChange={e => setTrialReason(e.target.value)} className={inputCls} />
            <button disabled={subLoading} onClick={handleExtendTrial} className={`${btn} mt-auto bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100`}>
              {sub.status === 'TRIAL' ? 'Extend trial' : 'Start trial'}
            </button>
          </div>

          {sub.status !== 'CANCELLED' ? (
            <div className="p-4 rounded-xl border border-gray-200 flex flex-col gap-3">
              <div>
                <div className="text-[13px] font-semibold text-red-700">Cancel subscription</div>
                <p className="text-[12px] text-gray-500">Access continues to the end of the paid term.</p>
              </div>
              <input type="text" placeholder="Reason" value={cancelReason} onChange={e => setCancelReason(e.target.value)} className={inputCls} />
              <button disabled={subLoading} onClick={handleCancelSubscription} className={`${btn} mt-auto bg-red-50 border border-red-200 text-red-700 hover:bg-red-100`}>
                Cancel subscription
              </button>
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-dashed border-gray-200 text-[13px] text-gray-500 flex items-center">
              This subscription is cancelled. Start a trial or set a renewal date to restore access.
            </div>
          )}
        </div>
      </div>

      <div>
        <SectionHeader
          title="Invoices"
          right={<span className="text-[13px] text-gray-600">Total paid <span className="font-semibold text-gray-900">{formatINR(totalPaid, 2)}</span></span>}
        />
        <div className="border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full table-fixed text-left text-[13px]">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr className="text-[12px] text-gray-500">
                <th className="px-4 py-2.5 font-medium">Invoice</th>
                <th className="px-4 py-2.5 font-medium">Issued</th>
                <th className="px-4 py-2.5 font-medium">Amount</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right w-32"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{inv.id.split('-')[0].toUpperCase()}</td>
                  <td className="px-4 py-3 text-gray-600">{formatDate(inv.issueDate || inv.createdAt)}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {formatINR(inv.amount, 2)}
                    {Number(inv.creditsApplied || 0) > 0 && (
                      <span className="block text-[12px] text-gray-500">{formatINR(inv.creditsApplied, 2)} credited</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`${pill} ${
                      inv.status === 'PAID' ? 'bg-emerald-50 text-emerald-700' :
                      inv.status === 'FAILED' ? 'bg-red-50 text-red-700' :
                      'bg-amber-50 text-amber-700'
                    }`}>
                      {inv.status === 'PAID' ? 'Paid' : inv.status === 'FAILED' ? 'Failed' : 'Unpaid'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {inv.status !== 'PAID' && (
                      <button onClick={() => handleCredit(inv)} className="text-indigo-600 hover:text-indigo-800 font-medium">Apply credit</button>
                    )}
                  </td>
                </tr>
              ))}
              {invoices.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-gray-500">{loading ? 'Loading invoices…' : 'No invoices yet.'}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// --- Modules ----------------------------------------------------------------

type ModuleDef = { id: string; name: string; group: string; icon: any; description: string };

const SYSTEM_MODULES: ModuleDef[] = [
  { id: 'pm', name: 'Preventive maintenance', group: 'Maintenance', icon: RefreshCcw, description: 'Recurring maintenance plans that create work orders on schedule.' },
  { id: 'meters', name: 'Meters', group: 'Maintenance', icon: Gauge, description: 'Run hours and readings that can trigger maintenance.' },
  { id: 'checklists', name: 'Checklists', group: 'Maintenance', icon: CheckSquare, description: 'Inspection checklists filled in during a job.' },
  { id: 'requests', name: 'Maintenance requests', group: 'Maintenance', icon: MessageSquare, description: 'Staff report problems, including by scanning a QR code.' },
  { id: 'direct_job_cards', name: 'Direct work orders', group: 'Maintenance', icon: Plus, description: 'Lets people create a work order directly. Turn off so every job must come from a request or a PM plan.' },
  { id: 'inventory', name: 'Parts and inventory', group: 'Stock and buying', icon: Package, description: 'Spare parts stock, store locations and reorder levels.' },
  { id: 'procurement', name: 'Purchase orders', group: 'Stock and buying', icon: ShoppingCart, description: 'Raise, approve and receive purchase orders.' },
  { id: 'vendors', name: 'Vendors and contractors', group: 'Stock and buying', icon: Truck, description: 'Supplier and contractor directory; jobs can be given to them.' },
  { id: 'hierarchy', name: 'Location hierarchy', group: 'Operations', icon: GitBranch, description: 'Sites, buildings and areas arranged as a tree.' },
  { id: 'customers', name: 'Customers', group: 'Operations', icon: Users, description: 'Clients whose equipment this company maintains.' },
  { id: 'shifts', name: 'Shifts and roster', group: 'Operations', icon: Clock, description: 'Technician shifts and who is on duty.' },
  { id: 'documents', name: 'Files and documents', group: 'Operations', icon: Files, description: 'Manuals, drawings and other files stored with assets.' },
  { id: 'approvals', name: 'Approval chains', group: 'Control and safety', icon: CheckCheck, description: 'Step-by-step sign-off for work orders and purchase orders.' },
  { id: 'permits', name: 'Work permits', group: 'Control and safety', icon: FileCheck, description: 'Hot work, isolation (LOTO) and confined space permits.' },
  { id: 'audit_logs', name: 'Audit trail', group: 'Control and safety', icon: ShieldCheck, description: 'A record of who changed what, and when.' },
  { id: 'analytics', name: 'Analytics', group: 'Reports and connections', icon: BarChart3, description: 'Downtime, MTTR, MTBF and maintenance cost reports.' },
  { id: 'scheduled_reports', name: 'Scheduled reports', group: 'Reports and connections', icon: Mail, description: 'Reports emailed to managers on a schedule.' },
  { id: 'api_access', name: 'API keys', group: 'Reports and connections', icon: Key, description: 'Keys for connecting other systems, such as an ERP.' },
];
const MODULE_GROUPS = Array.from(new Set(SYSTEM_MODULES.map(m => m.group)));

const PRESETS: { id: string; label: string; hint: string; modules: string[]; active: string }[] = [
  { id: 'all', label: 'Everything', hint: 'Every module on', modules: SYSTEM_MODULES.map(m => m.id), active: 'bg-indigo-600 text-white border-indigo-700' },
  { id: 'standard', label: 'Standard', hint: 'Core plus buying, vendors, meters, shifts and analytics', active: 'bg-emerald-600 text-white border-emerald-700',
    modules: ['pm', 'inventory', 'checklists', 'requests', 'hierarchy', 'documents', 'procurement', 'vendors', 'meters', 'shifts', 'analytics', 'direct_job_cards'] },
  { id: 'core', label: 'Core', hint: 'PM, parts, checklists, requests, locations and files', active: 'bg-blue-600 text-white border-blue-700',
    modules: ['pm', 'inventory', 'checklists', 'requests', 'hierarchy', 'documents', 'direct_job_cards'] },
  { id: 'requests_only', label: 'Requests only', hint: 'Just maintenance requests and files', active: 'bg-slate-700 text-white border-slate-800',
    modules: ['requests', 'documents'] },
];

const ModulesTab = ({ org, onUpdate }: { org: any; onUpdate: () => void }) => {
  const allIds = SYSTEM_MODULES.map(m => m.id);
  const isDefaultAll = !org.modules || org.modules.length === 0;
  const [enabledModules, setEnabledModules] = useState<string[]>(isDefaultAll ? allIds : org.modules);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEnabledModules(!org.modules || org.modules.length === 0 ? allIds : org.modules);
  }, [org.modules]);

  const isModuleActive = (id: string) => enabledModules.includes(id);

  const saveModules = async (newModules: string[]) => {
    try {
      setSaving(true);
      await superAdminClient.patch(`/organizations/${org.id}/modules`, { modules: newModules });
      toast.success('Modules updated');
      setEnabledModules(newModules);
      const storedOrgStr = localStorage.getItem('organization');
      if (storedOrgStr) {
        try {
          const storedOrg = JSON.parse(storedOrgStr);
          if (storedOrg.id === org.id || !storedOrg.id) {
            storedOrg.modules = newModules;
            localStorage.setItem('organization', JSON.stringify(storedOrg));
            window.dispatchEvent(new Event('organization-modules-updated'));
          }
        } catch (_) {}
      }
      onUpdate();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update modules'));
    } finally {
      setSaving(false);
    }
  };

  const toggleModule = (id: string) => {
    saveModules(isModuleActive(id) ? enabledModules.filter(m => m !== id) : [...enabledModules, id]);
  };

  const activeCount = SYSTEM_MODULES.filter(m => isModuleActive(m.id)).length;
  const sameSet = (a: string[]) => a.length === activeCount && a.every(isModuleActive);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Modules"
        description={<>Choose which parts of the app <span className="font-medium text-gray-700">{org.name}</span> can use. Turning a module off hides it from their menu and blocks it for everyone in the company straight away.</>}
        right={<span className={`${pill} bg-indigo-50 text-indigo-700`}>{activeCount} of {SYSTEM_MODULES.length} on</span>}
      />

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12px] text-gray-500 mr-1">Quick setup</span>
        {PRESETS.map(p => (
          <button
            key={p.id}
            disabled={saving}
            onClick={() => saveModules(p.modules)}
            title={p.hint}
            className={`h-8 px-3 text-[12px] font-medium rounded-lg border transition-colors disabled:opacity-50 ${
              sameSet(p.modules) ? p.active : 'bg-white text-gray-700 hover:bg-gray-50 border-gray-300'
            }`}
          >
            {p.label} <span className="opacity-70">({p.modules.length})</span>
          </button>
        ))}
      </div>

      {isDefaultAll && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 flex items-start gap-2 text-[13px] text-amber-800">
          <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <span>Everything is on because no modules have been chosen for this company yet. Changing any switch saves a fixed list from then on.</span>
        </div>
      )}

      {MODULE_GROUPS.map(group => (
        <div key={group}>
          <h4 className="text-[13px] font-semibold text-gray-700 mb-2">{group}</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {SYSTEM_MODULES.filter(m => m.group === group).map((mod) => {
              const Icon = mod.icon;
              const active = isModuleActive(mod.id);
              return (
                <div key={mod.id} className={`rounded-xl border p-3.5 flex items-start gap-3 transition-colors ${active ? 'bg-white border-gray-200' : 'bg-gray-50 border-gray-200'}`}>
                  <div className={`p-2 rounded-lg shrink-0 ${active ? 'bg-indigo-50 text-indigo-600' : 'bg-gray-100 text-gray-400'}`}>
                    <Icon size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={`text-[13px] font-medium ${active ? 'text-gray-900' : 'text-gray-500'}`}>{mod.name}</div>
                    <p className="text-[12px] text-gray-500 leading-snug mt-0.5">{mod.description}</p>
                  </div>
                  <Toggle label={`${active ? 'Turn off' : 'Turn on'} ${mod.name}`} checked={active} disabled={saving} onChange={() => toggleModule(mod.id)} />
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};

// --- Usage ------------------------------------------------------------------

const UsageTab = ({ org }: { org: any }) => {
  const [usage, setUsage] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [maxUsers, setMaxUsers] = useState('');
  const [maxAssets, setMaxAssets] = useState('');
  const [reason, setReason] = useState('');

  const load = async () => {
    try {
      setLoading(true);
      const { data } = await superAdminClient.get(`/usage/${org.id}`);
      setUsage(data);
      setMaxUsers(data.allowances?.maxUsers ? String(data.allowances.maxUsers) : '');
      setMaxAssets(data.allowances?.maxAssets ? String(data.allowances.maxAssets) : '');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load usage'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [org.id]);

  const save = async () => {
    if (reason.trim().length < 10) return toast.error('Give a reason of at least 10 characters');
    const body: Record<string, unknown> = { reason: reason.trim() };
    if (maxUsers) body.maxUsers = Number(maxUsers);
    if (maxAssets) body.maxAssets = Number(maxAssets);
    if (!body.maxUsers && !body.maxAssets) return toast.error('Enter at least one limit');
    try {
      setSaving(true);
      await superAdminClient.post(`/usage/${org.id}/exception`, body);
      toast.success('Limits saved');
      setReason('');
      load();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not save the limits'));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !usage) return <div className="py-10 text-center text-[13px] text-gray-500">Loading usage…</div>;
  if (!usage) return <div className="py-10 text-center text-[13px] text-gray-500">Usage is not available.</div>;

  const cur = usage.currentUsage || {};
  const lim = usage.allowances || {};
  const Bar = ({ label, used, limit }: { label: string; used: number; limit: number | null }) => (
    <div>
      <div className="flex justify-between text-[13px] mb-1.5">
        <span className="font-medium text-gray-700">{label}</span>
        <span className="text-gray-500 tabular-nums">{used.toLocaleString('en-IN')}{limit ? ` of ${limit.toLocaleString('en-IN')}` : ', no limit'}</span>
      </div>
      <div className="w-full bg-gray-100 rounded-full h-1.5">
        <div
          className={`h-1.5 rounded-full ${limit && used >= limit ? 'bg-red-500' : 'bg-indigo-600'}`}
          style={{ width: `${limit ? Math.min((used / limit) * 100, 100) : 0}%` }}
        />
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div>
        <SectionHeader title="Current usage" />
        <div className="space-y-4 p-4 rounded-xl border border-gray-200">
          <Bar label="Users" used={cur.users || 0} limit={lim.maxUsers} />
          <Bar label="Assets" used={cur.assets || 0} limit={lim.maxAssets} />
          <div className="flex justify-between text-[13px] border-t border-gray-100 pt-3">
            <span className="font-medium text-gray-700">Work orders</span>
            <span className="text-gray-500 tabular-nums">{(cur.workOrders || 0).toLocaleString('en-IN')}</span>
          </div>
          <div className="flex justify-between text-[13px]">
            <span className="font-medium text-gray-700">File storage</span>
            <span className="text-gray-500 tabular-nums">{Number(cur.storageMB || 0).toLocaleString('en-IN')} MB</span>
          </div>
          {usage.exceptionReason && (
            <p className="text-[12px] text-gray-500 border-t border-gray-100 pt-3">Last limit change: {usage.exceptionReason}</p>
          )}
        </div>
      </div>

      <div>
        <SectionHeader title="Limits" description="The company cannot add users or assets beyond these numbers. Leave a box empty to keep it as it is." />
        <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Max users</label>
              <input type="number" min={1} max={5000} value={maxUsers} onChange={e => setMaxUsers(e.target.value)} className={inputCls} placeholder="No limit" />
            </div>
            <div>
              <label className={labelCls}>Max assets</label>
              <input type="number" min={1} max={100000} value={maxAssets} onChange={e => setMaxAssets(e.target.value)} className={inputCls} placeholder="No limit" />
            </div>
          </div>
          <div>
            <label className={labelCls}>Reason</label>
            <input type="text" value={reason} onChange={e => setReason(e.target.value)} className={inputCls} placeholder="e.g. Agreed on the call with the plant head" />
          </div>
          <button disabled={saving} className={`${btnPrimary} w-full`} onClick={save}>
            {saving ? 'Saving…' : 'Save limits'}
          </button>
        </div>
      </div>
    </div>
  );
};

// --- Data and deletion ------------------------------------------------------

const ComplianceTab = ({ org }: { org: any }) => {
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleExport = async () => {
    try {
      setExporting(true);
      const { data } = await superAdminClient.get(`/organizations/${org.id}/export`);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${org.name.replace(/\s+/g, '_').toLowerCase()}_data_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Data downloaded');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not export the data'));
    } finally {
      setExporting(false);
    }
  };

  const handleHardDelete = async () => {
    const confirmation = window.prompt(`This permanently deletes ${org.name} and everything in it: users, assets, work orders, parts and invoices. It cannot be undone.\n\nType "${org.name}" to confirm:`);
    if (confirmation === null) return;
    if (confirmation !== org.name) {
      toast.error("The name didn't match. Nothing was deleted.");
      return;
    }
    try {
      setDeleting(true);
      await superAdminClient.delete(`/organizations/${org.id}/hard-delete`, { data: { confirmationName: org.name } });
      toast.success(`${org.name} has been permanently deleted`);
      window.location.href = '/super-admin/organizations';
    } catch (error) {
      toast.error(errorMessage(error, 'Could not delete the company'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-4">
      <SectionHeader title="Data and deletion" description="Use these when a customer asks for a copy of their data, or to remove a company completely." />

      <div className="p-4 rounded-xl border border-gray-200 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-gray-100 text-gray-600 shrink-0"><Download size={16} /></div>
          <div>
            <div className="text-[13px] font-semibold text-gray-900">Download all data</div>
            <p className="text-[13px] text-gray-500 mt-0.5">One file with everything this company has stored: users, assets, work orders, parts and billing.</p>
          </div>
        </div>
        <button onClick={handleExport} disabled={exporting} className={`${btnOutline} shrink-0`}>
          {exporting ? 'Preparing…' : 'Download (JSON)'}
        </button>
      </div>

      <div className="p-4 rounded-xl border border-red-200 bg-red-50/40 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-red-100 text-red-600 shrink-0"><Trash2 size={16} /></div>
          <div>
            <div className="text-[13px] font-semibold text-red-700">Delete permanently</div>
            <p className="text-[13px] text-gray-600 mt-0.5">Erases the company and all of its records. This cannot be undone, so download the data first if it may be needed.</p>
          </div>
        </div>
        <button onClick={handleHardDelete} disabled={deleting} className={`${btn} shrink-0 bg-red-600 text-white hover:bg-red-700`}>
          {deleting ? 'Deleting…' : 'Delete company'}
        </button>
      </div>
    </div>
  );
};

// --- Single sign-on ---------------------------------------------------------

const SecurityTab = ({ org }: { org: any }) => {
  const [ssoConfig, setSsoConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const empty = { provider: 'SAML', isEnabled: false, entryPoint: '', issuer: '', cert: '' };
  const [formData, setFormData] = useState(empty);

  const fetchSso = async () => {
    try {
      setLoading(true);
      const { data } = await superAdminClient.get(`/organizations/${org.id}/sso`);
      if (data) {
        setSsoConfig(data);
        setFormData({
          provider: data.provider,
          isEnabled: data.isEnabled,
          entryPoint: data.entryPoint || '',
          issuer: data.issuer || '',
          cert: data.cert || '',
        });
      }
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load single sign-on settings'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSso();
  }, [org.id]);

  const handleSave = async () => {
    try {
      setSaving(true);
      await superAdminClient.post(`/organizations/${org.id}/sso`, formData);
      toast.success('Single sign-on saved');
      fetchSso();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not save single sign-on'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Remove single sign-on for this company? Everyone goes back to signing in with email and password.')) return;
    try {
      await superAdminClient.delete(`/organizations/${org.id}/sso`);
      toast.success('Single sign-on removed');
      setSsoConfig(null);
      setFormData(empty);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not remove single sign-on'));
    }
  };

  if (loading) return <div className="py-10 text-center text-[13px] text-gray-500">Loading…</div>;

  return (
    <div className="max-w-3xl">
      <SectionHeader
        title="Single sign-on"
        description="Let this company's staff sign in with their work account (Okta, Microsoft Entra ID, Google Workspace and similar) instead of a separate password."
      />

      <div className="rounded-xl border border-gray-200 divide-y divide-gray-100">
        <div className="p-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-[13px] font-semibold text-gray-900">{formData.isEnabled ? 'Single sign-on is on' : 'Single sign-on is off'}</div>
            <p className="text-[12px] text-gray-500">When on, people with this company's email domain are sent to their sign-in page.</p>
          </div>
          <Toggle label="Single sign-on" checked={formData.isEnabled} onChange={(v) => setFormData({ ...formData, isEnabled: v })} />
        </div>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Connection type</label>
            <select value={formData.provider} onChange={(e) => setFormData({ ...formData, provider: e.target.value })} className={inputCls}>
              <option value="SAML">SAML 2.0 (Okta, Entra ID, OneLogin)</option>
              <option value="OIDC">OpenID Connect</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Provider ID (entity ID)</label>
            <input type="text" value={formData.issuer} onChange={(e) => setFormData({ ...formData, issuer: e.target.value })} className={inputCls} placeholder="urn:example:idp" />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Sign-in URL</label>
            <input type="url" value={formData.entryPoint} onChange={(e) => setFormData({ ...formData, entryPoint: e.target.value })} className={inputCls} placeholder="https://idp.example.com/sso/saml" />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Signing certificate (X.509)</label>
            <textarea
              rows={4}
              value={formData.cert}
              onChange={(e) => setFormData({ ...formData, cert: e.target.value })}
              className={`${inputCls.replace('h-9 ', '').replace('text-[13px] ', '')} py-2 font-mono text-[12px]`}
              placeholder={'-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----'}
            />
          </div>
        </div>

        <div className="p-4 flex justify-between items-center gap-3">
          {ssoConfig ? (
            <button onClick={handleDelete} className="text-[13px] text-red-600 font-medium hover:text-red-800">Remove single sign-on</button>
          ) : <span />}
          <button onClick={handleSave} disabled={saving} className={btnPrimary}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
};

// --- Messaging --------------------------------------------------------------

const Channel = ({ title, description, enabled, onToggle, limit, onLimit, used, note }: {
  title: string; description: string; enabled: boolean; onToggle: (v: boolean) => void;
  limit: number; onLimit: (n: number) => void; used: number; note?: string;
}) => (
  <div className="p-4">
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="text-[13px] font-semibold text-gray-900">{title}</div>
        <p className="text-[12px] text-gray-500">{description}</p>
        {note && <p className="text-[12px] text-amber-700 mt-0.5">{note}</p>}
      </div>
      <Toggle label={title} checked={enabled} onChange={onToggle} onColor="peer-checked:bg-green-500" />
    </div>
    {enabled && (
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="text-[13px] text-gray-700">Monthly limit</label>
        <input type="number" min={0} className={`${inputCls.replace('w-full ', '')} w-28`} value={limit} onChange={(e) => onLimit(parseInt(e.target.value) || 0)} />
        <span className="text-[12px] text-gray-500 tabular-nums">{used.toLocaleString('en-IN')} used this month · resets on the 1st</span>
      </div>
    )}
  </div>
);

const CommunicationTab = ({ org, onUpdate }: { org: any, onUpdate: () => void }) => {
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    isEmailEnabled: org?.isEmailEnabled ?? true,
    emailLimit: org?.emailLimit ?? 1000,
    isWhatsAppEnabled: org?.isWhatsAppEnabled ?? false,
    whatsappLimit: org?.whatsappLimit ?? 50,
  });

  const handleSave = async () => {
    try {
      setSaving(true);
      await superAdminClient.put(`/organizations/${org.id}`, formData);
      toast.success('Messaging settings saved');
      onUpdate();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not save messaging settings'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <SectionHeader title="Messaging" description="Automatic alerts this company can send outside the app, and how many per month." />
      <div className="rounded-xl border border-gray-200 divide-y divide-gray-100">
        <Channel
          title="Email alerts"
          description="Automatic emails to the company's admins, such as new requests."
          enabled={formData.isEmailEnabled}
          onToggle={(v) => setFormData({ ...formData, isEmailEnabled: v })}
          limit={formData.emailLimit}
          onLimit={(n) => setFormData({ ...formData, emailLimit: n })}
          used={org.emailUsedThisMonth || 0}
        />
        <Channel
          title="WhatsApp alerts"
          description="The same alerts sent by WhatsApp."
          note="Not connected to WhatsApp yet, so no messages are actually sent."
          enabled={formData.isWhatsAppEnabled}
          onToggle={(v) => setFormData({ ...formData, isWhatsAppEnabled: v })}
          limit={formData.whatsappLimit}
          onLimit={(n) => setFormData({ ...formData, whatsappLimit: n })}
          used={org.whatsappUsedThisMonth || 0}
        />
        <div className="p-4 flex justify-end">
          <button onClick={handleSave} disabled={saving} className={btnPrimary}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
};
