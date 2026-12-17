import React, { useState, useEffect, useMemo } from 'react';
import { CreditCard, Search, MoreVertical, RefreshCw, AlertCircle, CheckCircle2, TrendingUp, Users } from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import { toast } from 'react-hot-toast';

interface Organization {
  id: string;
  name: string;
  plan: string;
  status: string;
  mrr: number;
  createdAt: string;
  usersCount: number;
  storageBytes: number;
  subscriptionEndsAt: string | null;
}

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
      toast.error('Failed to load subscriptions data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubscriptions();
  }, []);

  const handleSuspend = async (orgId: string) => {
    try {
      await superAdminClient.patch(`/organizations/${orgId}/status`, { status: 'SUSPENDED' });
      toast.success('Organization suspended');
      fetchSubscriptions();
    } catch (error) {
      toast.error('Failed to suspend organization');
    } finally {
      setActiveDropdown(null);
    }
  };

  const handleActivate = async (orgId: string) => {
    try {
      await superAdminClient.patch(`/organizations/${orgId}/status`, { status: 'ACTIVE' });
      toast.success('Organization activated');
      fetchSubscriptions();
    } catch (error) {
      toast.error('Failed to activate organization');
    } finally {
      setActiveDropdown(null);
    }
  };

  const handleExtendTrial = async (orgId: string) => {
    // Adding 14 days for a quick extend
    const newDate = new Date();
    newDate.setDate(newDate.getDate() + 14);
    try {
      await superAdminClient.post(`/subscriptions/${orgId}/trial/extend`, { 
        newEndDate: newDate.toISOString(),
        reason: 'Manual extension by Super Admin'
      });
      toast.success('Trial extended by 14 days');
      fetchSubscriptions();
    } catch (error) {
      toast.error('Failed to extend trial');
    } finally {
      setActiveDropdown(null);
    }
  };

  const filteredOrgs = organizations.filter(org => 
    org.name.toLowerCase().includes(search.toLowerCase())
  );

  const totalMRR = useMemo(() => organizations.reduce((acc, org) => acc + (Number(org.mrr) || 0), 0), [organizations]);
  const activeCount = useMemo(() => organizations.filter(org => org.status === 'ACTIVE').length, [organizations]);
  const trialCount = useMemo(() => organizations.filter(org => org.plan === 'TRIAL' || org.status === 'TRIALING').length, [organizations]); // If applicable

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <CreditCard className="h-6 w-6 text-indigo-600" />
            Platform Subscriptions
          </h2>
          <p className="text-gray-500 mt-1 text-sm">Manage tenant billing, MRR, and subscription lifecycles.</p>
        </div>
        <button
          onClick={fetchSubscriptions}
          className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg font-medium flex items-center gap-2 hover:bg-gray-50"
        >
          <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          Refresh Data
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-sm font-medium text-gray-500 mb-1">Total MRR</div>
            <div className="text-3xl font-bold text-gray-900">
              ${totalMRR.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="h-12 w-12 bg-green-100 text-green-600 rounded-full flex items-center justify-center">
            <TrendingUp size={24} />
          </div>
        </div>
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-sm font-medium text-gray-500 mb-1">Active Tenants</div>
            <div className="text-3xl font-bold text-gray-900">{activeCount}</div>
          </div>
          <div className="h-12 w-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center">
            <CheckCircle2 size={24} />
          </div>
        </div>
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-sm font-medium text-gray-500 mb-1">Total Subscriptions</div>
            <div className="text-3xl font-bold text-gray-900">{organizations.length}</div>
          </div>
          <div className="h-12 w-12 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center">
            <Users size={24} />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden min-h-[400px]">
        <div className="p-4 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
            <input
              type="text"
              placeholder="Search tenants..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider">
                <th className="px-6 py-3 font-medium">Tenant</th>
                <th className="px-6 py-3 font-medium">Plan / Status</th>
                <th className="px-6 py-3 font-medium">MRR (30d)</th>
                <th className="px-6 py-3 font-medium">Usage (Users/Storage)</th>
                <th className="px-6 py-3 font-medium">Renewal / Expiry</th>
                <th className="px-6 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-indigo-500" />
                    Loading subscriptions...
                  </td>
                </tr>
              ) : filteredOrgs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-500 flex flex-col items-center">
                    <AlertCircle className="h-8 w-8 text-gray-400 mb-2" />
                    No subscriptions found.
                  </td>
                </tr>
              ) : (
                filteredOrgs.map((org) => (
                  <tr key={org.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-900">{org.name}</div>
                      {org.members?.[0]?.user ? (
                        <div className="text-xs text-gray-500 truncate max-w-[250px]">
                          {org.members[0].user.name || org.members[0].user.email} 
                          {org.members[0].user.name && <span className="text-gray-400"> • {org.members[0].user.email}</span>}
                        </div>
                      ) : (
                        <div className="text-xs text-gray-400 truncate max-w-[200px]">{org.id}</div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1 items-start">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                          {org.plan || 'Enterprise'}
                        </span>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          org.status === 'ACTIVE' ? 'text-green-600 bg-green-50' :
                          org.status === 'SUSPENDED' ? 'text-red-600 bg-red-50' :
                          'text-gray-600 bg-gray-50'
                        }`}>
                          {org.status}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono font-medium text-gray-900">
                      ${Number(org.mrr || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      <div>{org.usersCount} Users</div>
                      <div className="text-xs">{formatBytes(org.storageBytes || 0)}</div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {org.subscriptionEndsAt ? new Date(org.subscriptionEndsAt).toLocaleDateString() : 'N/A'}
                    </td>
                    <td className="px-6 py-4 text-right relative">
                      <button 
                        onClick={() => setActiveDropdown(activeDropdown === org.id ? null : org.id)}
                        className="text-gray-400 hover:text-indigo-600 p-1 rounded-md hover:bg-indigo-50 transition-colors"
                      >
                        <MoreVertical size={16} />
                      </button>
                      <>
                        {activeDropdown === org.id && (
                          <div
                            
                            
                            
                            
                            className="absolute right-8 top-10 w-48 bg-white rounded-lg shadow-xl border border-gray-200 z-50 overflow-hidden"
                          >
                            <div className="py-1">
                              <button
                                onClick={() => handleExtendTrial(org.id)}
                                className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700"
                              >
                                Extend Trial (+14 days)
                              </button>
                              {org.status === 'SUSPENDED' ? (
                                <button
                                  onClick={() => handleActivate(org.id)}
                                  className="w-full text-left px-4 py-2 text-sm text-green-600 hover:bg-green-50"
                                >
                                  Activate Account
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleSuspend(org.id)}
                                  className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                                >
                                  Suspend Account
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
