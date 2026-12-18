import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, Search, MoreVertical, RefreshCw, AlertCircle, CheckCircle2, TrendingUp, Users } from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import { toast } from 'react-hot-toast';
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

interface Organization {
  id: string;
  name: string;
  plan: string | null;
  status: string;
  mrr: number;
  createdAt: string;
  usersCount: number;
  storageBytes: number;
  subscriptionEndsAt: string | null;
  subscription: { status?: string; trialEndsAt?: string | null; renewalDate?: string | null } | null;
  members?: { user?: { name?: string | null; email?: string } }[];
}

const formatBytes = (bytes: number) => {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};

export const SubscriptionsPage = () => {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);

  const fetchSubscriptions = async () => {
    setLoading(true);
    try {
      const { data } = await superAdminClient.get('/organizations?limit=100');
      setOrganizations(data.items || []);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load subscriptions'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubscriptions();
  }, []);

  const handleSuspend = async (org: Organization) => {
    setActiveDropdown(null);
    const reason = window.prompt(`Why are you suspending ${org.name}? Everyone in this company will be signed out.`);
    if (reason === null) return;
    if (!reason.trim()) return toast.error('A reason is needed to suspend a company');
    try {
      await superAdminClient.patch(`/organizations/${org.id}/suspend`, { reason: reason.trim() });
      toast.success(`${org.name} suspended`);
      fetchSubscriptions();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not suspend the company'));
    }
  };

  const handleActivate = async (org: Organization) => {
    setActiveDropdown(null);
    try {
      await superAdminClient.patch(`/organizations/${org.id}/reactivate`);
      toast.success(`${org.name} is active again`);
      fetchSubscriptions();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not reactivate the company'));
    }
  };

  const handleExtendTrial = async (org: Organization) => {
    setActiveDropdown(null);
    const days = window.prompt(`Give ${org.name} a trial for how many more days?`, '14');
    if (days === null) return;
    const n = Number(days);
    if (!Number.isInteger(n) || n < 1 || n > 365) return toast.error('Enter a number of days between 1 and 365');
    const base = org.subscription?.trialEndsAt && new Date(org.subscription.trialEndsAt) > new Date()
      ? new Date(org.subscription.trialEndsAt)
      : new Date();
    base.setDate(base.getDate() + n);
    try {
      await superAdminClient.post(`/subscriptions/${org.id}/trial/extend`, {
        newEndDate: base.toISOString(),
        reason: `Trial extended by ${n} days`,
      });
      toast.success(`Trial runs until ${formatDate(base)}`);
      fetchSubscriptions();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not extend the trial'));
    }
  };

  const filteredOrgs = organizations.filter(org =>
    org.name.toLowerCase().includes(search.toLowerCase())
  );

  const totalMRR = useMemo(() => organizations.reduce((acc, org) => acc + (Number(org.mrr) || 0), 0), [organizations]);
  const activeCount = useMemo(() => organizations.filter(org => org.status === 'ACTIVE').length, [organizations]);
  const trialCount = useMemo(() => organizations.filter(org => org.subscription?.status === 'TRIAL').length, [organizations]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-indigo-600" />
            Subscriptions
          </h2>
          <p className="text-gray-500 mt-1 text-sm">Plans, trials, revenue and access dates for every company.</p>
        </div>
        <button
          onClick={fetchSubscriptions}
          className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 hover:bg-gray-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-sm font-medium text-gray-500 mb-1">Revenue, last 30 days</div>
            <div className="text-2xl font-semibold text-gray-900">{formatINR(totalMRR)}</div>
          </div>
          <div className="h-10 w-10 bg-green-100 text-green-600 rounded-full flex items-center justify-center">
            <TrendingUp size={20} />
          </div>
        </div>
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-sm font-medium text-gray-500 mb-1">Active companies</div>
            <div className="text-2xl font-semibold text-gray-900">{activeCount}</div>
          </div>
          <div className="h-10 w-10 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center">
            <CheckCircle2 size={20} />
          </div>
        </div>
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-sm font-medium text-gray-500 mb-1">On trial</div>
            <div className="text-2xl font-semibold text-gray-900">{trialCount}</div>
          </div>
          <div className="h-10 w-10 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center">
            <Users size={20} />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
        <div className="p-4 border-b border-gray-200 bg-gray-50 rounded-t-xl">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
            <input
              type="text"
              placeholder="Search companies"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
        </div>

        <table className="w-full text-left border-collapse table-fixed">
          <thead>
            <tr className="bg-gray-50 text-gray-500 text-xs">
              <th className="px-4 py-3 font-medium w-[34%]">Company</th>
              <th className="px-4 py-3 font-medium">Plan</th>
              <th className="px-4 py-3 font-medium hidden md:table-cell">Revenue (30 days)</th>
              <th className="px-4 py-3 font-medium hidden lg:table-cell">Usage</th>
              <th className="px-4 py-3 font-medium hidden sm:table-cell">Access until</th>
              <th className="px-4 py-3 font-medium text-right w-14"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-6 py-8 text-center text-sm text-gray-500">
                  <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-indigo-500" />
                  Loading subscriptions…
                </td>
              </tr>
            ) : filteredOrgs.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-8 text-center text-sm text-gray-500">
                  <AlertCircle className="h-6 w-6 text-gray-400 mx-auto mb-2" />
                  No companies found.
                </td>
              </tr>
            ) : (
              filteredOrgs.map((org) => {
                const admin = org.members?.[0]?.user;
                return (
                  <tr key={org.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-4 min-w-0">
                      <Link to={`/super-admin/organizations/${org.id}`} className="block font-medium text-sm text-gray-900 hover:text-indigo-600 truncate">
                        {org.name}
                      </Link>
                      <div className="text-xs text-gray-500 truncate">
                        {admin ? admin.name || admin.email : 'No admin yet'}
                      </div>
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-medium ${orgStatusClass(org.status)}`}>
                        {orgStatusLabel(org.status)}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-sm text-gray-900 truncate">{org.plan ? titleCase(org.plan) : 'No plan'}</div>
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-medium ${subscriptionClass(org.subscription?.status)}`}>
                        {subscriptionLabel(org.subscription?.status)}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-sm font-medium text-gray-900 hidden md:table-cell">
                      {formatINR(org.mrr)}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-500 hidden lg:table-cell">
                      <div>{org.usersCount ?? 0} {org.usersCount === 1 ? 'user' : 'users'}</div>
                      <div className="text-xs">{formatBytes(org.storageBytes || 0)} of files</div>
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-500 hidden sm:table-cell">
                      {org.subscriptionEndsAt ? formatDate(org.subscriptionEndsAt) : 'No end date'}
                    </td>
                    <td className="px-4 py-4 text-right relative">
                      <button
                        onClick={() => setActiveDropdown(activeDropdown === org.id ? null : org.id)}
                        className="text-gray-400 hover:text-indigo-600 p-1 rounded-md hover:bg-indigo-50 transition-colors"
                        aria-label={`Actions for ${org.name}`}
                      >
                        <MoreVertical size={16} />
                      </button>
                      {activeDropdown === org.id && (
                        <div className="absolute right-4 top-10 w-52 bg-white rounded-lg shadow-xl border border-gray-200 z-50 overflow-hidden text-left">
                          <div className="py-1">
                            <Link
                              to={`/super-admin/organizations/${org.id}`}
                              className="block px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700"
                            >
                              Change plan or limits
                            </Link>
                            <button
                              onClick={() => handleExtendTrial(org)}
                              className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700"
                            >
                              {org.subscription?.status === 'TRIAL' ? 'Extend trial' : 'Start a trial'}
                            </button>
                            {org.status === 'SUSPENDED' ? (
                              <button
                                onClick={() => handleActivate(org)}
                                className="w-full text-left px-4 py-2 text-sm text-green-600 hover:bg-green-50"
                              >
                                Reactivate company
                              </button>
                            ) : org.status === 'ACTIVE' ? (
                              <button
                                onClick={() => handleSuspend(org)}
                                className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                              >
                                Suspend company
                              </button>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
