import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  ArrowLeft, CreditCard, Activity, Users, Building2, ShieldAlert, LogIn, MessageSquare,
  Layers, Package, ShoppingCart, Gauge, Truck, BarChart3, CheckSquare, GitBranch,
  Zap, RefreshCcw, Check, Sparkles, AlertCircle, Clock, CheckCheck, ShieldCheck, Key, Mail, Files, FileCheck, Plus
} from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import toast from 'react-hot-toast';

const TABS = [
  { id: 'overview', label: 'Overview', icon: Building2 },
  { id: 'modules', label: 'Feature Entitlements', icon: Layers },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'billing', label: 'Billing', icon: CreditCard },
  { id: 'usage', label: 'Usage', icon: Activity },
  { id: 'communication', label: 'Communication', icon: MessageSquare },
  { id: 'security', label: 'Security & SSO', icon: ShieldAlert },
  { id: 'compliance', label: 'Compliance', icon: ShieldAlert },
];

export const OrganizationDetailPage = () => {
  const { id } = useParams();
  const [activeTab, setActiveTab] = useState('overview');
  const [org, setOrg] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchOrg = async () => {
    try {
      setLoading(true);
      const { data } = await superAdminClient.get(`/organizations/${id}`);
      setOrg(data);
    } catch (error) {
      toast.error('Failed to load organization details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrg();
  }, [id]);

  if (loading) return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12 animate-pulse">
      <div className="h-20 bg-gray-200 rounded-xl w-full"></div>
      <div className="grid grid-cols-4 gap-4">
        <div className="h-24 bg-gray-200 rounded-xl"></div>
        <div className="h-24 bg-gray-200 rounded-xl"></div>
        <div className="h-24 bg-gray-200 rounded-xl"></div>
        <div className="h-24 bg-gray-200 rounded-xl"></div>
      </div>
      <div className="h-64 bg-gray-200 rounded-xl w-full"></div>
    </div>
  );
  
  if (!org) return (
    <div className="p-8 text-center">
      <h3 className="text-lg font-medium text-gray-900">Organization not found</h3>
      <Link to="/super-admin/organizations" className="mt-4 inline-block text-indigo-600 hover:underline">
        &larr; Back to organizations
      </Link>
    </div>
  );

  const handleAction = async (action: string) => {
    try {
      if (action === 'delete') {
        const confirmName = window.prompt(`Type "${org.name}" to confirm permanent deletion:`);
        if (confirmName !== org.name) {
          if (confirmName !== null) toast.error("Confirmation name didn't match.");
          return;
        }
      } else if (action === 'suspend' || action === 'archive') {
        const reason = window.prompt(`Reason for ${action}:`);
        if (!reason) return;
      }
      
      const endpointAction = action === 'delete' ? 'request-deletion' : action;
      await superAdminClient.patch(`/organizations/${org.id}/${endpointAction}`);
      toast.success(`Action ${action} completed`);
      fetchOrg();
    } catch (error) {
      toast.error(`Failed to perform ${action}`);
    }
  };

  const startImpersonation = async () => {
    const reason = window.prompt(`Reason for accessing ${org.name}'s account:`);
    if (!reason) return;
    
    try {
      const { data } = await superAdminClient.post(`/impersonation/start`, { organizationId: org.id, reason });
      localStorage.setItem('impersonationToken', data.token);
      localStorage.setItem('impersonationOrg', org.name);
      localStorage.setItem('impersonationReason', reason);
      localStorage.setItem('impersonationStartTime', new Date().toISOString());
      localStorage.setItem('organization', JSON.stringify({
        id: org.id,
        name: org.name,
        plan: org.plan,
        modules: org.modules || [],
      }));
      window.location.href = '/dashboard';
    } catch (error) {
      toast.error('Failed to initiate impersonation session');
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header Band */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link to="/super-admin/organizations" className="p-2 hover:bg-gray-100 rounded-lg transition-colors shrink-0">
            <ArrowLeft size={20} className="text-gray-500" />
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-gray-900">{org.name}</h1>
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                org.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 
                org.status === 'TRIAL' ? 'bg-blue-100 text-blue-800' :
                org.status === 'PAST_DUE' ? 'bg-amber-100 text-amber-800' :
                org.status === 'SUSPENDED' ? 'bg-red-100 text-red-800' :
                org.status === 'CANCELLED' ? 'bg-gray-800 text-white' :
                org.status === 'ARCHIVED' ? 'bg-gray-100 text-gray-600' :
                'bg-gray-100 text-gray-700'
              }`}>
                {org.status}
              </span>
            </div>
            <p className="text-sm text-gray-500 mt-1 font-mono">{org.id}</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={startImpersonation} className="flex items-center gap-2 px-3 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 rounded-md text-sm font-medium transition-colors">
            <LogIn size={16} /> View as Customer
          </button>
          
          <div className="w-px h-6 bg-gray-200 mx-2"></div>
          
          {org.status !== 'SUSPENDED' ? (
            <button onClick={() => handleAction('suspend')} className="px-3 py-1.5 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-md text-sm font-medium transition-colors">
              Suspend
            </button>
          ) : (
            <button onClick={() => handleAction('reactivate')} className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-md text-sm font-medium transition-colors">
              Reactivate
            </button>
          )}
          
          <button onClick={() => handleAction('archive')} disabled={org.status === 'ARCHIVED'} className="px-3 py-1.5 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-md text-sm font-medium transition-colors disabled:opacity-50">
            Archive
          </button>
          
          <button onClick={() => handleAction('delete')} className="px-3 py-1.5 bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 rounded-md text-sm font-medium transition-colors">
            Remove
          </button>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Users</p>
          <p className="text-2xl font-bold text-gray-900">{org._count?.members || 0}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Assets</p>
          <p className="text-2xl font-bold text-gray-900">{org._count?.assets || 0}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Work Orders</p>
          <p className="text-2xl font-bold text-gray-900">{org._count?.workOrders || 0}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Locations</p>
          <p className="text-2xl font-bold text-gray-900">{org._count?.locations || 0}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Parts</p>
          <p className="text-2xl font-bold text-gray-900">{org._count?.parts || 0}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Vendors</p>
          <p className="text-2xl font-bold text-gray-900">{org._count?.vendors || 0}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Customers</p>
          <p className="text-2xl font-bold text-gray-900">{org._count?.customers || 0}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">PM Schedules</p>
          <p className="text-2xl font-bold text-gray-900">{org._count?.pmSchedules || 0}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Meters</p>
          <p className="text-2xl font-bold text-gray-900">{org._count?.meters || 0}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Storage</p>
          <p className="text-2xl font-bold text-gray-900">{((org.totalStorageBytes || 0) / (1024 * 1024 * 1024)).toFixed(2)} GB</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="flex border-b border-gray-100 overflow-x-auto hide-scrollbar">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-6 py-4 text-sm font-medium transition-colors relative whitespace-nowrap ${
                  isActive ? 'text-indigo-600' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                }`}
              >
                <Icon size={18} />
                {tab.label}
                {isActive && (
                  <div
                    
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600"
                    initial={false}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="p-6">
          <>
            <div
              key={activeTab}
              
              
              
              
            >
              {activeTab === 'overview' && <OverviewTab org={org} onUpdate={fetchOrg} />}
              {activeTab === 'modules' && <ModulesTab org={org} onUpdate={fetchOrg} />}
              {activeTab === 'members' && <MembersTab org={org} />}
              {activeTab === 'billing' && <BillingTab org={org} onUpdate={fetchOrg} />}
              {activeTab === 'usage' && <UsageTab org={org} />}
              {activeTab === 'communication' && <CommunicationTab org={org} onUpdate={fetchOrg} />}
              {activeTab === 'security' && <SecurityTab org={org} />}
              {activeTab === 'compliance' && <ComplianceTab org={org} />}
            </div>
          </>
        </div>
      </div>
    </div>
  );
};

// --- Subcomponents for Tabs ---

const OverviewTab = ({ org, onUpdate }: { org: any, onUpdate: () => void }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [status, setStatus] = useState(org.status || 'ACTIVE');
  const [renewal, setRenewal] = useState(org.subscription?.renewalDate ? org.subscription.renewalDate.split('T')[0] : '');
  const [reason, setReason] = useState('');

  const handleSave = async () => {
    if (status !== org.status && !reason) {
      toast.error('Reason is required when changing status');
      return;
    }
    try {
      if (status !== org.status) {
        await superAdminClient.patch(`/organizations/${org.id}/status`, { status, reason });
      }
      toast.success('Subscription status updated');
      setIsEditing(false);
      onUpdate();
    } catch (error) {
      toast.error('Failed to update status');
    }
  };

  return (
    <div className="max-w-2xl">
      <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4">Subscription Status & Renewal</h3>
      
      {!isEditing ? (
        <div className="bg-gray-50 p-5 rounded-xl border border-gray-200 flex items-center justify-between">
          <div className="grid grid-cols-2 gap-8 flex-1">
            <div>
              <span className="block text-xs font-medium text-gray-500 mb-1">Status</span>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-800'
              }`}>{status}</span>
            </div>
            <div>
              <span className="block text-xs font-medium text-gray-500 mb-1">Renewal Date</span>
              <span className="text-sm font-medium text-gray-900">{renewal || 'N/A'}</span>
            </div>
          </div>
          <button onClick={() => setIsEditing(true)} className="p-2 text-gray-400 hover:text-indigo-600 transition-colors">
            Edit
          </button>
        </div>
      ) : (
        <div className="bg-gray-50 p-5 rounded-xl border border-gray-200 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Status</label>
              <select 
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
              >
                <option value="TRIAL">Trial</option>
                <option value="ACTIVE">Active</option>
                <option value="PAST_DUE">Past Due</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Renewal Date</label>
              <input 
                type="date"
                value={renewal}
                onChange={(e) => setRenewal(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
              />
            </div>
          </div>
          {status !== org.status && (
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Reason for Status Change (Required)</label>
              <input 
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                placeholder="e.g., Customer requested cancellation"
              />
            </div>
          )}
          <div className="flex gap-2 justify-end pt-2">
            <button onClick={() => setIsEditing(false)} className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded-md">Cancel</button>
            <button onClick={handleSave} className="px-3 py-1.5 text-sm bg-indigo-600 text-white rounded-md hover:bg-indigo-700">Save Changes</button>
          </div>
        </div>
      )}

      <div className="mt-8 pt-8 border-t border-gray-100">
        <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4">Workflow & Policy Governance</h3>
        <div className="flex items-center justify-between p-4 bg-gray-50 border border-gray-200 rounded-xl">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-gray-900">Direct Job Card Creation (+ Job Card)</span>
              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                (!org.modules || org.modules.length === 0 || org.modules.includes('direct_job_cards'))
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-rose-100 text-rose-800'
              }`}>
                {(!org.modules || org.modules.length === 0 || org.modules.includes('direct_job_cards')) ? 'Enabled' : 'Disabled (Strict Traceability)'}
              </span>
            </div>
            <p className="text-xs text-gray-500 max-w-xl">
              When disabled, users cannot create manual job cards directly. All jobs must originate from an allocated Maintenance Request (Breakdown) or a scheduled PM Plan.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const currentActive = !org.modules || org.modules.length === 0 || org.modules.includes('direct_job_cards');
              const allIds = SYSTEM_MODULES.map(m => m.id);
              const baseModules = (!org.modules || org.modules.length === 0) ? allIds : [...org.modules];
              const updatedModules = currentActive
                ? baseModules.filter(m => m !== 'direct_job_cards')
                : Array.from(new Set([...baseModules, 'direct_job_cards']));
              try {
                await superAdminClient.patch(`/organizations/${org.id}/modules`, { modules: updatedModules });
                toast.success(currentActive ? 'Direct + Job Card disabled (Strict Traceability enforced)' : 'Direct + Job Card enabled');
                onUpdate();
              } catch (err) {
                toast.error('Failed to update policy');
              }
            }}
            className={`px-4 py-2 text-xs font-bold rounded-lg border transition-all ${
              (!org.modules || org.modules.length === 0 || org.modules.includes('direct_job_cards'))
                ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
            }`}
          >
            {(!org.modules || org.modules.length === 0 || org.modules.includes('direct_job_cards')) ? 'Disable + Job Card' : 'Enable + Job Card'}
          </button>
        </div>
      </div>

      <div className="mt-8 pt-8 border-t border-gray-100">
        <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4">Account Information</h3>
        <dl className="grid grid-cols-2 gap-y-6">
          <div>
            <dt className="text-xs text-gray-500 font-medium">Signup Date</dt>
            <dd className="mt-1 text-sm text-gray-900">{new Date(org.createdAt).toLocaleDateString()}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500 font-medium">Current Plan</dt>
            <dd className="mt-1 text-sm text-gray-900">{org.plan}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500 font-medium">Last Login Across Org</dt>
            <dd className="mt-1 text-sm text-gray-900">
              {org.lastLogin ? (
                `${new Date(org.lastLogin.date).toLocaleString()} (User: ${org.lastLogin.user.email})`
              ) : 'Never'}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
};

const MembersTab = ({ org }: { org: any }) => {
  return (
    <div>
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
            <tr>
              <th className="px-6 py-3 font-medium">Name</th>
              <th className="px-6 py-3 font-medium">Email</th>
              <th className="px-6 py-3 font-medium">Role</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 bg-white">
            {org.members?.map((ou: any) => (
              <tr key={ou.user.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 font-medium text-gray-900">{ou.user.name}</td>
                <td className="px-6 py-4 text-gray-500">{ou.user.email}</td>
                <td className="px-6 py-4">
                  <span className="px-2.5 py-1 bg-gray-100 text-gray-700 text-xs rounded-md font-medium">
                    {ou.role.name}
                  </span>
                </td>
              </tr>
            ))}
            {(!org.members || org.members.length === 0) && (
              <tr>
                <td colSpan={3} className="px-6 py-12 text-center text-gray-500">No members found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const BillingTab = ({ org, onUpdate }: { org: any, onUpdate: () => void }) => {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Credit/Refund states
  const [actionType, setActionType] = useState('credit');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');

  // Subscription states
  const sub = org.subscription || {};
  const [subLoading, setSubLoading] = useState(false);
  const [renewalDate, setRenewalDate] = useState(sub.renewalDate ? new Date(sub.renewalDate).toISOString().split('T')[0] : '');
  const [cancelReason, setCancelReason] = useState('');
  const [trialEndDate, setTrialEndDate] = useState(sub.trialEndsAt ? new Date(sub.trialEndsAt).toISOString().split('T')[0] : '');
  const [trialReason, setTrialReason] = useState('');

  const fetchInvoices = async () => {
    try {
      setLoading(true);
      const { data } = await superAdminClient.get(`/billing/${org.id}/invoices`);
      setInvoices(data || []);
    } catch (error) {
      toast.error('Failed to load billing history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
  }, [org.id]);

  const handleAdjustRenewal = async () => {
    if (!renewalDate) return toast.error('Please select a date');
    try {
      setSubLoading(true);
      await superAdminClient.patch(`/subscriptions/${org.id}/renewal`, { newDate: renewalDate });
      toast.success('Renewal date adjusted');
      onUpdate();
    } catch (err) {
      toast.error('Failed to adjust renewal date');
    } finally {
      setSubLoading(false);
    }
  };

  const handleCancelSubscription = async () => {
    if (!cancelReason) return toast.error('Cancellation requires a reason');
    if (!window.confirm('Are you sure you want to cancel this subscription?')) return;
    try {
      setSubLoading(true);
      await superAdminClient.post(`/subscriptions/${org.id}/cancel`, { reason: cancelReason });
      toast.success('Subscription cancelled');
      setCancelReason('');
      onUpdate();
    } catch (err) {
      toast.error('Failed to cancel subscription');
    } finally {
      setSubLoading(false);
    }
  };

  const handleExtendTrial = async () => {
    if (!trialEndDate || !trialReason) return toast.error('Date and reason required');
    try {
      setSubLoading(true);
      await superAdminClient.post(`/subscriptions/${org.id}/trial/extend`, { newEndDate: trialEndDate, reason: trialReason });
      toast.success('Trial extended');
      setTrialReason('');
      onUpdate();
    } catch (err) {
      toast.error('Failed to extend trial');
    } finally {
      setSubLoading(false);
    }
  };

  const totalPaid = invoices
    .filter(inv => inv.status === 'PAID')
    .reduce((sum, inv) => sum + Number(inv.amount || 0), 0);

  const handleCreditRefund = () => {
    if (!amount || !reason) {
      toast.error('Amount and reason are required');
      return;
    }
    const confirm = window.confirm(`Are you sure you want to issue a ${actionType} of $${amount}?`);
    if (confirm) {
      toast.success(`${actionType === 'credit' ? 'Credit applied' : 'Refund initiated'} successfully`);
      setAmount('');
      setReason('');
    }
  };

  return (
    <div className="space-y-8">
      {/* Subscription Management Panel */}
      <div>
        <div className="flex justify-between items-end mb-4">
          <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider">Subscription Management</h3>
          <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                sub.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 
                sub.status === 'TRIAL' ? 'bg-blue-100 text-blue-800' :
                sub.status === 'CANCELLED' ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-800'
              }`}>
            {sub.status || 'NO SUBSCRIPTION'}
          </span>
        </div>
        
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-8 bg-gray-50/50 border-b border-gray-100">
            {/* Plan Info */}
            <div>
              <span className="block text-xs font-medium text-gray-500 mb-1">Current Plan Tier</span>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-gray-900">{sub.planId || org.plan || 'UNKNOWN'}</span>
                <button className="text-xs font-medium text-indigo-600 hover:text-indigo-800">Change Tier</button>
              </div>
            </div>
            {/* Start / End Dates */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="block text-xs font-medium text-gray-500 mb-1">Start Date</span>
                <span className="text-sm font-medium text-gray-900">{sub.startDate ? new Date(sub.startDate).toLocaleDateString() : 'N/A'}</span>
              </div>
              <div>
                <span className="block text-xs font-medium text-gray-500 mb-1">End / Cancel Date</span>
                <span className="text-sm font-medium text-gray-900">{sub.endDate ? new Date(sub.endDate).toLocaleDateString() : 'N/A'}</span>
              </div>
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Renewal Adjustment */}
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-gray-700">Adjust Renewal Date</label>
              <input type="date" value={renewalDate} onChange={e => setRenewalDate(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-md sm:text-sm" />
              <button disabled={subLoading} onClick={handleAdjustRenewal} className="w-full px-3 py-2 bg-white border border-gray-300 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-50">
                Update Renewal
              </button>
            </div>

            {/* Trial Extension */}
            {sub.status === 'TRIAL' && (
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-gray-700">Extend Trial</label>
                <input type="date" value={trialEndDate} onChange={e => setTrialEndDate(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-md sm:text-sm mb-2" />
                <input type="text" placeholder="Reason for extension" value={trialReason} onChange={e => setTrialReason(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-md sm:text-sm" />
                <button disabled={subLoading} onClick={handleExtendTrial} className="w-full px-3 py-2 bg-blue-50 border border-blue-200 text-blue-700 rounded-md text-sm font-medium hover:bg-blue-100">
                  Extend Trial
                </button>
              </div>
            )}

            {/* Cancellation */}
            {sub.status !== 'CANCELLED' && (
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-red-700">Cancel Subscription</label>
                <input type="text" placeholder="Reason for cancellation" value={cancelReason} onChange={e => setCancelReason(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-md sm:text-sm" />
                <button disabled={subLoading} onClick={handleCancelSubscription} className="w-full px-3 py-2 bg-red-50 border border-red-200 text-red-700 rounded-md text-sm font-medium hover:bg-red-100">
                  Cancel Immediately
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Action Form */}
      <div>
        <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4">Issue Credit / Refund</h3>
        <div className="bg-gray-50 p-5 border border-gray-200 rounded-xl max-w-3xl">
          <div className="flex flex-col sm:flex-row gap-6">
            <div className="space-y-3">
              <label className="block text-xs font-medium text-gray-700">Type</label>
              <div className="flex gap-4">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="radio" name="actionType" checked={actionType === 'credit'} onChange={() => setActionType('credit')} className="text-indigo-600 focus:ring-indigo-500" />
                  Credit
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="radio" name="actionType" checked={actionType === 'refund'} onChange={() => setActionType('refund')} className="text-indigo-600 focus:ring-indigo-500" />
                  Refund
                </label>
              </div>
            </div>
            <div className="w-32">
              <label className="block text-xs font-medium text-gray-700 mb-1">Amount ($)</label>
              <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} min="0" step="0.01" className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" placeholder="0.00" />
            </div>
            <div className="flex-1">
              <label className="block text-xs font-medium text-gray-700 mb-1">Reason</label>
              <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" placeholder="Required" />
            </div>
            <div className="flex items-end">
              <button onClick={handleCreditRefund} className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 transition-colors">
                Submit
              </button>
            </div>
          </div>
        </div>
      </div>

      <div>
        <div className="flex justify-between items-end mb-4">
          <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider">Invoices & Payment History</h3>
          <div className="text-sm font-medium bg-emerald-50 text-emerald-800 px-3 py-1 rounded-md border border-emerald-200">
            Lifetime total paid: ${totalPaid.toFixed(2)}
          </div>
        </div>

        <div className="border border-gray-200 rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 font-medium">Invoice Number</th>
                <th className="px-4 py-3 font-medium">Date Issued</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-gray-50">
                  <td className="px-4 py-4 font-medium text-gray-900">{inv.number || inv.id.split('-')[0].toUpperCase()}</td>
                  <td className="px-4 py-4 text-gray-500">{new Date(inv.issueDate || inv.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-4 font-medium">${Number(inv.amount || 0).toFixed(2)} {inv.currency || 'USD'}</td>
                  <td className="px-4 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold tracking-wider uppercase ${
                      inv.status === 'PAID' ? 'bg-emerald-100 text-emerald-800' :
                      inv.status === 'FAILED' ? 'bg-red-100 text-red-800' :
                      inv.status === 'REFUNDED' ? 'bg-purple-100 text-purple-800' :
                      'bg-amber-100 text-amber-800'
                    }`}>
                      {inv.status || 'OPEN'}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-right">
                    <button className="text-indigo-600 hover:text-indigo-800 text-sm font-medium">View PDF</button>
                  </td>
                </tr>
              ))}
              {invoices.length === 0 && !loading && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-gray-500">
                    No invoices yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const SYSTEM_MODULES = [
  {
    id: 'pm',
    name: 'Preventive Maintenance',
    category: 'Maintenance',
    badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: RefreshCcw,
    iconBg: 'text-blue-600 bg-blue-50 border-blue-100',
    description: 'Scheduled maintenance tasks, recurring calendar triggers, and automated work order generation.',
    features: ['Recurring Schedules', 'Calendar Planner', 'Asset Triggers'],
  },
  {
    id: 'inventory',
    name: 'Parts & Inventory',
    category: 'Inventory',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: Package,
    iconBg: 'text-emerald-600 bg-emerald-50 border-emerald-100',
    description: 'Track spare parts stock, warehouse locations, minimum inventory thresholds, and cost tracking.',
    features: ['Multi-Warehouse', 'Min/Max Thresholds', 'Parts Tracking'],
  },
  {
    id: 'procurement',
    name: 'Purchase Orders & Procurement',
    category: 'Procurement',
    badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: ShoppingCart,
    iconBg: 'text-amber-600 bg-amber-50 border-amber-100',
    description: 'PO creation, line-item approvals, vendor ordering, and parts delivery receipts.',
    features: ['PO Lifecycle', 'Approval Workflow', 'Line Item Receiving'],
  },
  {
    id: 'meters',
    name: 'Meters & IoT Readings',
    category: 'Maintenance',
    badgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
    icon: Gauge,
    iconBg: 'text-purple-600 bg-purple-50 border-purple-100',
    description: 'Condition-based monitoring: machine run-hours, pressure/temperature sensors, and threshold triggers.',
    features: ['Run-Hour Meters', 'Condition Triggers', 'Sensor Telemetry'],
  },
  {
    id: 'vendors',
    name: 'Vendors & External Contractors',
    category: 'Procurement',
    badgeColor: 'bg-orange-50 text-orange-700 border-orange-200',
    icon: Truck,
    iconBg: 'text-orange-600 bg-orange-50 border-orange-100',
    description: 'Outside contractor directory, service contracts, vendor rate sheets, and work order assignment.',
    features: ['Contractor Network', 'Rate Sheets', 'Direct Assignment'],
  },
  {
    id: 'customers',
    name: 'Customer & Client Portal',
    category: 'Operations',
    badgeColor: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    icon: Users,
    iconBg: 'text-cyan-600 bg-cyan-50 border-cyan-100',
    description: 'Multi-client facility management, customer maintenance requests, and billable work logging.',
    features: ['External Customers', 'Client Requests', 'Billing Tagging'],
  },
  {
    id: 'analytics',
    name: 'Advanced Analytics & BI',
    category: 'Intelligence',
    badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: BarChart3,
    iconBg: 'text-indigo-600 bg-indigo-50 border-indigo-100',
    description: 'MTTR, MTBF, asset downtime charts, maintenance cost reports, and PDF compliance exports.',
    features: ['MTTR / MTBF', 'Cost Analytics', 'Custom Reports'],
  },
  {
    id: 'checklists',
    name: 'Checklists & Inspections',
    category: 'Operations',
    badgeColor: 'bg-teal-50 text-teal-700 border-teal-200',
    icon: CheckSquare,
    iconBg: 'text-teal-600 bg-teal-50 border-teal-100',
    description: 'Digital inspection checklists, OSHA safety procedures, photo attachments, and compliance sign-offs.',
    features: ['OSHA Checklists', 'Photo Verification', 'Field Signatures'],
  },
  {
    id: 'hierarchy',
    name: 'Hierarchy Connect Studio',
    category: 'Operations',
    badgeColor: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: GitBranch,
    iconBg: 'text-rose-600 bg-rose-50 border-rose-100',
    description: 'Spatial facility modeling, cascading factory hierarchies, and drag-and-drop location configuration.',
    features: ['Visual Cascade', 'Multi-Site Mapping', 'Spatial Drag & Drop'],
  },
  {
    id: 'requests',
    name: 'Public Request Portal',
    category: 'Operations',
    badgeColor: 'bg-sky-50 text-sky-700 border-sky-200',
    icon: MessageSquare,
    iconBg: 'text-sky-600 bg-sky-50 border-sky-100',
    description: 'QR-code driven maintenance request forms allowing non-authenticated staff to report issues.',
    features: ['QR Issuance', 'Anonymous Requests', 'Photo Uploads'],
  },
  {
    id: 'automations',
    name: 'Automations & Webhooks',
    category: 'Intelligence',
    badgeColor: 'bg-violet-50 text-violet-700 border-violet-200',
    icon: Zap,
    iconBg: 'text-violet-600 bg-violet-50 border-violet-100',
    description: 'Event-driven triggers, automated status changes, external webhook notifications, and alerts.',
    features: ['Event Triggers', 'Status Automation', 'Outbound Webhooks'],
  },
  {
    id: 'shifts',
    name: 'Shift Management & Rostering',
    category: 'Workforce',
    badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: Clock,
    iconBg: 'text-blue-600 bg-blue-50 border-blue-100',
    description: 'Multi-shift technician rostering, day/swing/night coverage schedules, and technician availability calendars.',
    features: ['Shift Rostering', 'Technician Schedules', 'Shift Color Codes'],
  },
  {
    id: 'approvals',
    name: 'Multi-Tier Approval Chains',
    category: 'Governance',
    badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: CheckCheck,
    iconBg: 'text-amber-600 bg-amber-50 border-amber-100',
    description: 'Dollar-threshold approval matrices for Work Orders and Purchase Orders with sequential managerial sign-offs.',
    features: ['Threshold Rules', 'Manager Sign-offs', 'Multi-Step Routing'],
  },
  {
    id: 'permits',
    name: 'Safety & Work Permits',
    category: 'Safety & EHS',
    badgeColor: 'bg-red-50 text-red-700 border-red-200',
    icon: FileCheck,
    iconBg: 'text-red-600 bg-red-50 border-red-100',
    description: 'OSHA Hot Work, Lockout/Tagout (LOTO), Confined Space, and High-Voltage safety permits with digital signatures.',
    features: ['OSHA / LOTO Permits', 'Digital Signatures', 'Hazard Assessments'],
  },
  {
    id: 'audit_logs',
    name: 'Compliance Audit Trail',
    category: 'Security & Compliance',
    badgeColor: 'bg-slate-50 text-slate-700 border-slate-200',
    icon: ShieldCheck,
    iconBg: 'text-slate-600 bg-slate-50 border-slate-100',
    description: 'Immutable chronological audit history of record modifications, deletions, authentication events, and exports.',
    features: ['21 CFR Part 11', 'IP & Timestamp Audit', 'Activity Search'],
  },
  {
    id: 'api_access',
    name: 'REST API & Developer Keys',
    category: 'Intelligence & API',
    badgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
    icon: Key,
    iconBg: 'text-purple-600 bg-purple-50 border-purple-100',
    description: 'Scoped API keys, OpenAPI web endpoints, and programmatic access for ERP/SAP integrations.',
    features: ['Scoped API Keys', 'REST Endpoints', 'ERP Integrations'],
  },
  {
    id: 'scheduled_reports',
    name: 'Scheduled Email Reports',
    category: 'Intelligence & API',
    badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: Mail,
    iconBg: 'text-indigo-600 bg-indigo-50 border-indigo-100',
    description: 'Automated recurring generation of PDF/Excel maintenance reports delivered directly to management inboxes.',
    features: ['Automated Emailing', 'PDF & Excel Digests', 'Executive Summaries'],
  },
  {
    id: 'documents',
    name: 'Central Document Repository',
    category: 'Operations',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: Files,
    iconBg: 'text-emerald-600 bg-emerald-50 border-emerald-100',
    description: 'Central storage for machine blueprints, OEM manuals, safety data sheets (MSDS), warranties, and media files.',
    features: ['OEM Manuals', 'Blueprints & MSDS', 'Isolated Storage'],
  },
  {
    id: 'direct_job_cards',
    name: 'Direct Job Card Creation (+ Job Card)',
    category: 'Operations',
    badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: Plus,
    iconBg: 'text-indigo-600 bg-indigo-50 border-indigo-100',
    description: 'Enables manual "+ Job Card" creation button. When disabled, strict origin traceability is enforced: all job cards must originate from an allocated Maintenance Request or a scheduled PM Plan.',
    features: ['Manual Job Card Trigger', 'Ad-Hoc Creation', 'Origin Traceability Policy'],
  },
];

const ModulesTab = ({ org, onUpdate }: { org: any; onUpdate: () => void }) => {
  const allIds = SYSTEM_MODULES.map(m => m.id);
  const isDefaultAll = !org.modules || org.modules.length === 0;
  const [enabledModules, setEnabledModules] = useState<string[]>(
    isDefaultAll ? allIds : org.modules
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!org.modules || org.modules.length === 0) {
      setEnabledModules(allIds);
    } else {
      setEnabledModules(org.modules);
    }
  }, [org.modules]);

  const isModuleActive = (id: string) => enabledModules.includes(id);

  const saveModules = async (newModules: string[]) => {
    try {
      setSaving(true);
      await superAdminClient.patch(`/organizations/${org.id}/modules`, { modules: newModules });
      toast.success('Feature entitlements updated');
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
      toast.error('Failed to update feature entitlements');
    } finally {
      setSaving(false);
    }
  };

  const toggleModule = (id: string) => {
    const updated = isModuleActive(id)
      ? enabledModules.filter(m => m !== id)
      : [...enabledModules, id];
    saveModules(updated);
  };

  const applyPreset = (preset: 'all' | 'standard' | 'core' | 'requests_only') => {
    let presetModules: string[] = [];
    if (preset === 'all') {
      presetModules = allIds;
    } else if (preset === 'standard') {
      // Professional / Growth Ops (12 modules): Core + Procurement, Vendors, Meters, Shifts, Analytics, Automations
      presetModules = [
        'pm', 'inventory', 'checklists', 'requests', 'hierarchy', 'documents',
        'procurement', 'vendors', 'meters', 'shifts', 'analytics', 'automations'
      ];
    } else if (preset === 'core') {
      // True Core Maintenance (6 modules): Essential PM, Spares, Inspections, Requests, Hierarchy & Docs
      presetModules = [
        'pm', 'inventory', 'checklists', 'requests', 'hierarchy', 'documents'
      ];
    } else if (preset === 'requests_only') {
      // Lightweight Ticketing Portal (2 modules): Requests & Docs
      presetModules = ['requests', 'documents'];
    }
    saveModules(presetModules);
  };

  const activeCount = enabledModules.length;

  return (
    <div className="space-y-6">
      {/* Top Banner & Control Deck */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-base font-bold text-gray-900">Feature Modules & Entitlements Switchboard</h3>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
              {activeCount} of {SYSTEM_MODULES.length} Active
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1 max-w-2xl">
            Control which CMMS tools are unlocked for <strong>{org.name}</strong>. Disabling a module immediately hides its sidebar navigation, routes, and APIs for all tenant users.
          </p>
        </div>

        {/* Quick Presets */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Presets:</span>
          <button
            disabled={saving}
            onClick={() => applyPreset('all')}
            title="Unlock all 18 enterprise features including compliance, approval chains, permits & APIs"
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors disabled:opacity-50 flex items-center gap-1 cursor-pointer border ${
              activeCount === 18
                ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200'
            }`}
          >
            <Sparkles size={12} /> All (18)
          </button>
          <button
            disabled={saving}
            onClick={() => applyPreset('standard')}
            title="Standard operations (12 modules): Core + Procurement, Vendors, Meters, Shifts, Analytics & Automations"
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors disabled:opacity-50 cursor-pointer border ${
              activeCount === 12
                ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200'
            }`}
          >
            Standard Ops (12)
          </button>
          <button
            disabled={saving}
            onClick={() => applyPreset('core')}
            title="Essential maintenance foundation (6 modules): PM, Spares, Checklists, Requests, Hierarchy & Docs"
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors disabled:opacity-50 cursor-pointer border ${
              activeCount === 6
                ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200'
            }`}
          >
            Core Ops (6)
          </button>
          <button
            disabled={saving}
            onClick={() => applyPreset('requests_only')}
            title="Minimal issue ticketing only (2 modules): Public Request Portal & Documents"
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors disabled:opacity-50 cursor-pointer border ${
              activeCount === 2
                ? 'bg-slate-700 text-white border-slate-800 shadow-xs'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border-gray-200'
            }`}
          >
            Requester Lite (2)
          </button>
        </div>
      </div>

      {isDefaultAll && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-800">
          <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Default Entitlement State:</span> This tenant currently has all modules provisioned under their {org.plan || 'ENTERPRISE'} tier. Toggling any switch below will establish custom module entitlement locks.
          </div>
        </div>
      )}

      {/* Grid of Switchable Modules */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {SYSTEM_MODULES.map((mod) => {
          const Icon = mod.icon;
          const active = isModuleActive(mod.id);

          return (
            <div
              key={mod.id}
              className={`rounded-xl border p-4 transition-all duration-200 flex flex-col justify-between ${
                active 
                  ? 'bg-white border-gray-200 shadow-xs hover:border-indigo-300' 
                  : 'bg-gray-50/70 border-gray-200/60 opacity-60 hover:opacity-100'
              }`}
            >
              <div>
                {/* Header: Icon, Category & Toggle */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className={`p-2 rounded-lg border ${mod.iconBg}`}>
                      <Icon size={18} />
                    </div>
                    <div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${mod.badgeColor}`}>
                        {mod.category}
                      </span>
                    </div>
                  </div>

                  {/* Toggle Switch */}
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={saving}
                      checked={active}
                      onChange={() => toggleModule(mod.id)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                  </label>
                </div>

                {/* Module Title & Description */}
                <h4 className="font-bold text-sm text-gray-900 mb-1 flex items-center justify-between">
                  <span>{mod.name}</span>
                  <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded uppercase ${
                    active ? 'text-emerald-700 bg-emerald-50' : 'text-gray-400 bg-gray-100'
                  }`}>
                    {active ? 'Unlocked' : 'Locked'}
                  </span>
                </h4>
                <p className="text-xs text-gray-500 leading-relaxed mb-3">
                  {mod.description}
                </p>
              </div>

              {/* Sub-features list */}
              <div className="pt-2.5 border-t border-gray-100 flex flex-wrap gap-1">
                {mod.features.map((feat, idx) => (
                  <span key={idx} className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded">
                    • {feat}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const UsageTab = ({ org }: { org: any }) => {

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div>
          <h3 className="text-sm font-medium text-gray-900 mb-4">Usage vs Allowance</h3>
          <div className="space-y-6">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="font-medium text-gray-700">Users (Seats)</span>
                <span className="text-gray-500">{org._count?.members || 0} / 20</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div className="bg-indigo-600 h-2 rounded-full" style={{ width: `${Math.min(((org._count?.members || 0) / 20) * 100, 100)}%` }}></div>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="font-medium text-gray-700">Assets</span>
                <span className="text-gray-500">{org._count?.assets || 0} / 500</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div className="bg-amber-500 h-2 rounded-full" style={{ width: `${Math.min(((org._count?.assets || 0) / 500) * 100, 100)}%` }}></div>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="font-medium text-gray-700">Storage (GB)</span>
                <span className="text-gray-500">{((org.totalStorageBytes || 0) / (1024 * 1024 * 1024)).toFixed(2)} / 10</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div className="bg-indigo-600 h-2 rounded-full" style={{ width: `${Math.min((((org.totalStorageBytes || 0) / (1024 * 1024 * 1024)) / 10) * 100, 100)}%` }}></div>
              </div>
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-medium text-gray-900 mb-4">Manual Limit Override</h3>
          <div className="bg-gray-50 p-5 border border-gray-200 rounded-xl space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Resource</label>
              <select className="w-full px-3 py-2 border border-gray-300 rounded-md sm:text-sm">
                <option>Users (Seats)</option>
                <option>Assets</option>
                <option>Storage</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">New Limit</label>
              <input type="number" className="w-full px-3 py-2 border border-gray-300 rounded-md sm:text-sm" placeholder="Enter new allowance" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Reason (Mandatory)</label>
              <input type="text" className="w-full px-3 py-2 border border-gray-300 rounded-md sm:text-sm" placeholder="e.g. Approved by Sales VP" />
            </div>
            <button className="w-full px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 transition-colors" onClick={() => toast.success('Limit successfully overridden')}>
              Apply Override
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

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
      a.download = `dsar_export_${org.name.replace(/\s+/g, '_').toLowerCase()}_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      toast.success('Data exported successfully');
    } catch (error) {
      toast.error('Failed to export organization data');
    } finally {
      setExporting(false);
    }
  };

  const handleHardDelete = async () => {
    const confirmation = window.prompt(`CRITICAL WARNING: You are about to permanently delete all data for "${org.name}". This action cannot be undone and will scrub all users, assets, work orders, and invoices associated with this tenant. Type "${org.name}" to confirm:`);
    
    if (confirmation === org.name) {
      try {
        setDeleting(true);
        await superAdminClient.delete(`/organizations/${org.id}/hard-delete`);
        toast.success(`Organization ${org.name} has been permanently deleted.`);
        window.location.href = '/super-admin/organizations'; // redirect back to org list
      } catch (error) {
        toast.error('Failed to hard delete organization');
      } finally {
        setDeleting(false);
      }
    } else if (confirmation !== null) {
      toast.error('Confirmation name did not match. Deletion aborted.');
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h3 className="text-lg font-medium text-gray-900 mb-1">Privacy & Compliance</h3>
        <p className="text-sm text-gray-500 mb-6">Tools for handling GDPR/CCPA data requests and tenant offboarding.</p>
        
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
          {/* DSAR Export */}
          <div className="p-6 border-b border-gray-200 flex flex-col sm:flex-row gap-6 items-start justify-between hover:bg-gray-50 transition-colors">
            <div>
              <h4 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                Data Subject Access Request (DSAR) Export
              </h4>
              <p className="mt-1 text-sm text-gray-500 max-w-xl">
                Generate a complete JSON archive of this organization's data, including all users, assets, work orders, parts, and billing history.
              </p>
            </div>
            <button 
              onClick={handleExport}
              disabled={exporting}
              className="shrink-0 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              {exporting ? 'Compiling Data...' : 'Export JSON Data'}
            </button>
          </div>

          {/* Right to be Forgotten */}
          <div className="p-6 flex flex-col sm:flex-row gap-6 items-start justify-between bg-red-50/30 hover:bg-red-50/50 transition-colors">
            <div>
              <h4 className="text-sm font-semibold text-red-700 flex items-center gap-2">
                Right to be Forgotten (Hard Delete)
              </h4>
              <p className="mt-1 text-sm text-gray-600 max-w-xl">
                Permanently erase this organization and all associated records from the database. <strong className="text-red-700 font-medium">This action cannot be undone.</strong>
              </p>
            </div>
            <button 
              onClick={handleHardDelete}
              disabled={deleting}
              className="shrink-0 px-4 py-2 bg-red-600 text-white rounded-md text-sm font-medium hover:bg-red-700 disabled:opacity-50 transition-colors"
            >
              {deleting ? 'Erasing...' : 'Permanently Delete'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const SecurityTab = ({ org }: { org: any }) => {
  const [ssoConfig, setSsoConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  
  const [formData, setFormData] = useState({
    provider: 'SAML',
    isEnabled: false,
    entryPoint: '',
    issuer: '',
    cert: '',
  });

  const fetchSso = async () => {
    try {
      setLoading(true);
      const { data } = await superAdminClient.get(`/organizations/${org.id}/sso`);
      if (data) {
        setSsoConfig(data);
        setFormData({
          provider: data.provider,
          isEnabled: data.isEnabled,
          entryPoint: data.entryPoint,
          issuer: data.issuer,
          cert: data.cert,
        });
      }
    } catch (error) {
      console.error(error);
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
      toast.success('SSO Configuration saved');
      fetchSso();
    } catch (error) {
      toast.error('Failed to save SSO configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Are you sure you want to delete this SSO configuration? Users will fall back to email/password.')) return;
    try {
      await superAdminClient.delete(`/organizations/${org.id}/sso`);
      toast.success('SSO Configuration removed');
      setSsoConfig(null);
      setFormData({
        provider: 'SAML',
        isEnabled: false,
        entryPoint: '',
        issuer: '',
        cert: '',
      });
    } catch (error) {
      toast.error('Failed to remove SSO configuration');
    }
  };

  if (loading) return <div className="p-8 text-center text-gray-500 animate-pulse">Loading SSO settings...</div>;

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h3 className="text-lg font-medium text-gray-900 mb-1">Single Sign-On (SSO) Configurator</h3>
        <p className="text-sm text-gray-500 mb-6">Manage Identity Provider (IdP) connections for this tenant to enforce enterprise authentication.</p>
        
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-gray-200 pb-4">
            <div className="flex items-center gap-3">
              <ShieldAlert className="text-indigo-600" size={24} />
              <div>
                <h4 className="text-sm font-semibold text-gray-900">SSO Status</h4>
                <p className="text-xs text-gray-500">Enable or disable SSO enforcement.</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" className="sr-only peer" checked={formData.isEnabled} onChange={(e) => setFormData({...formData, isEnabled: e.target.checked})} />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-indigo-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
            </label>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Identity Provider Protocol</label>
              <select 
                value={formData.provider}
                onChange={(e) => setFormData({...formData, provider: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md sm:text-sm"
              >
                <option value="SAML">SAML 2.0 (Okta, Entra ID, OneLogin)</option>
                <option value="OIDC">OpenID Connect (OIDC)</option>
              </select>
            </div>
            
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">IdP Entry Point (Login URL)</label>
              <input 
                type="url" 
                value={formData.entryPoint}
                onChange={(e) => setFormData({...formData, entryPoint: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md sm:text-sm" 
                placeholder="https://idp.example.com/sso/saml" 
              />
            </div>
            
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">IdP Issuer (Entity ID)</label>
              <input 
                type="text" 
                value={formData.issuer}
                onChange={(e) => setFormData({...formData, issuer: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md sm:text-sm" 
                placeholder="urn:example:idp" 
              />
            </div>
            
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Public Certificate (X.509)</label>
              <textarea 
                rows={4}
                value={formData.cert}
                onChange={(e) => setFormData({...formData, cert: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md sm:text-sm font-mono" 
                placeholder="-----BEGIN CERTIFICATE-----&#10;...&#10;-----END CERTIFICATE-----" 
              />
            </div>
          </div>
          
          <div className="flex justify-between items-center pt-4 border-t border-gray-200">
            {ssoConfig ? (
              <button onClick={handleDelete} className="text-sm text-red-600 font-medium hover:text-red-800 transition-colors">
                Remove SSO Config
              </button>
            ) : <div />}
            <button 
              onClick={handleSave} 
              disabled={saving}
              className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {saving ? 'Saving...' : (ssoConfig ? 'Update Configuration' : 'Save Configuration')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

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
      toast.success('Communication settings updated successfully');
      onUpdate();
    } catch (error) {
      toast.error('Failed to update communication settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h3 className="text-lg font-medium text-gray-900 mb-1">Communication Controls</h3>
        <p className="text-sm text-gray-500 mb-6">Manage external messaging capabilities and quotas for this tenant.</p>
        
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm p-6 space-y-6">
          
          <div className="flex items-center justify-between border-b border-gray-200 pb-4">
            <div className="flex items-center gap-3">
              <MessageSquare className="text-indigo-600" size={24} />
              <div>
                <h4 className="text-sm font-semibold text-gray-900">Email Notifications</h4>
                <p className="text-xs text-gray-500">Allow this organization to dispatch automated emails.</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" className="sr-only peer" checked={formData.isEmailEnabled} onChange={(e) => setFormData({...formData, isEmailEnabled: e.target.checked})} />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-indigo-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
            </label>
          </div>

          {formData.isEmailEnabled && (
            <div className="border-b border-gray-200 pb-4">
              <label className="block text-sm font-semibold text-gray-900 mb-2">Monthly Email Quota</label>
              <div className="flex gap-4 items-center">
                <input
                  type="number"
                  min="0"
                  className="w-32 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={formData.emailLimit}
                  onChange={(e) => setFormData({...formData, emailLimit: parseInt(e.target.value) || 0})}
                />
                <span className="text-sm text-gray-500">messages per month</span>
              </div>
              <div className="mt-2 text-xs text-gray-500 flex items-center justify-between">
                <span>Currently Used: <b>{org.emailUsedThisMonth || 0}</b></span>
                <span className="text-indigo-600">Resets on the 1st of every month</span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-b border-gray-200 pb-4">
            <div className="flex items-center gap-3">
              <MessageSquare className="text-green-500" size={24} />
              <div>
                <h4 className="text-sm font-semibold text-gray-900">WhatsApp Notifications</h4>
                <p className="text-xs text-gray-500">Enable premium WhatsApp messaging for this tenant.</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" className="sr-only peer" checked={formData.isWhatsAppEnabled} onChange={(e) => setFormData({...formData, isWhatsAppEnabled: e.target.checked})} />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-indigo-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
            </label>
          </div>

          {formData.isWhatsAppEnabled && (
            <div className="border-b border-gray-200 pb-4">
              <label className="block text-sm font-semibold text-gray-900 mb-2">Monthly WhatsApp Quota</label>
              <div className="flex gap-4 items-center">
                <input
                  type="number"
                  min="0"
                  className="w-32 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={formData.whatsappLimit}
                  onChange={(e) => setFormData({...formData, whatsappLimit: parseInt(e.target.value) || 0})}
                />
                <span className="text-sm text-gray-500">messages per month</span>
              </div>
              <div className="mt-2 text-xs text-gray-500 flex items-center justify-between">
                <span>Currently Used: <b>{org.whatsappUsedThisMonth || 0}</b></span>
                <span className="text-indigo-600">Resets on the 1st of every month</span>
              </div>
            </div>
          )}

          <div className="pt-4 flex justify-end">
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {saving ? 'Saving...' : 'Save Communication Settings'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

