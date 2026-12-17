import React, { useEffect, useState } from 'react';
import { ShieldCheck, Key, Lock, Activity, Unlock, Trash2, ShieldAlert } from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import toast from 'react-hot-toast';

export const SecurityDashboardPage = () => {
  const [metrics, setMetrics] = useState({
    activeThreats: 0,
    activeAdminSessions: 0,
    failedLogins24h: 0,
    accountsLocked: 0,
  });
  const [lockedAccounts, setLockedAccounts] = useState<any[]>([]);
  const [impersonations, setImpersonations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [revokeUserId, setRevokeUserId] = useState('');

  const fetchData = async () => {
    try {
      setLoading(true);
      const [metricsRes, lockedRes, impersonationsRes] = await Promise.all([
        superAdminClient.get('/security/metrics'),
        superAdminClient.get('/security/locked-accounts'),
        superAdminClient.get('/security/impersonations'),
      ]);
      setMetrics(metricsRes.data);
      setLockedAccounts(lockedRes.data);
      setImpersonations(impersonationsRes.data);
    } catch (error) {
      toast.error('Failed to load security data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleUnlock = async (userId: string) => {
    try {
      await superAdminClient.post(`/security/unlock-account/${userId}`);
      fetchData();
    } catch (e) {
      toast.error('Failed to unlock account');
    }
  };

  const handleRevokeSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeUserId) return;
    try {
      await superAdminClient.post(`/security/revoke-session/${revokeUserId}`);
      toast.success('User sessions revoked globally');
      setRevokeUserId('');
    } catch (e) {
      toast.error('Failed to revoke session. Check User ID.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-indigo-600" />
            Security Center
          </h2>
          <p className="text-gray-500 mt-1 text-sm">Platform-wide security monitoring and active threat mitigation.</p>
        </div>
        <button onClick={fetchData} className="px-4 py-2 bg-white border border-gray-300 text-sm font-medium rounded-lg shadow-sm hover:bg-gray-50">
          Refresh Data
        </button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col items-center justify-center text-center">
          <div className="h-12 w-12 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-4">
            <ShieldCheck size={24} />
          </div>
          <div className="text-3xl font-bold text-gray-900 mb-1">{metrics.activeThreats}</div>
          <div className="text-sm font-medium text-gray-500">Active Threats Detected</div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col items-center justify-center text-center">
          <div className="h-12 w-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-4">
            <Key size={24} />
          </div>
          <div className="text-3xl font-bold text-gray-900 mb-1">{metrics.activeAdminSessions}</div>
          <div className="text-sm font-medium text-gray-500">Logins (24h)</div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col items-center justify-center text-center">
          <div className="h-12 w-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mb-4">
            <Activity size={24} />
          </div>
          <div className="text-3xl font-bold text-gray-900 mb-1">{metrics.failedLogins24h}</div>
          <div className="text-sm font-medium text-gray-500">Failed Logins (24h)</div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col items-center justify-center text-center">
          <div className="h-12 w-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mb-4">
            <Lock size={24} />
          </div>
          <div className="text-3xl font-bold text-gray-900 mb-1">{metrics.accountsLocked}</div>
          <div className="text-sm font-medium text-gray-500">Accounts Locked</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Locked Accounts Table */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col">
          <div className="p-5 border-b border-gray-200 flex justify-between items-center bg-gray-50 rounded-t-xl">
            <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <Lock size={18} className="text-red-500" />
              Locked Accounts
            </h3>
          </div>
          <div className="p-0 flex-1">
            {loading ? (
              <div className="p-8 text-center text-gray-500">Loading...</div>
            ) : lockedAccounts.length === 0 ? (
              <div className="p-8 text-center text-gray-500 italic">No accounts are currently locked.</div>
            ) : (
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Failed Attempts</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {lockedAccounts.map((account) => (
                    <tr key={account.id}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{account.firstName} {account.lastName}</div>
                        <div className="text-sm text-gray-500">{account.email}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">
                          {account.failedLoginAttempts} attempts
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <button
                          onClick={() => handleUnlock(account.id)}
                          className="text-indigo-600 hover:text-indigo-900 flex items-center justify-end gap-1 ml-auto"
                        >
                          <Unlock size={16} /> Unlock
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="space-y-6">
          {/* Session Revocation Tool */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col">
            <div className="p-5 border-b border-gray-200 bg-gray-50 rounded-t-xl">
              <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <Trash2 size={18} className="text-amber-500" />
                Emergency Session Revocation
              </h3>
              <p className="text-sm text-gray-500 mt-1">Instantly invalidate all active JWT sessions for a user.</p>
            </div>
            <div className="p-5">
              <form onSubmit={handleRevokeSession} className="flex gap-3">
                <input
                  type="text"
                  placeholder="Enter User ID (UUID)"
                  value={revokeUserId}
                  onChange={(e) => setRevokeUserId(e.target.value)}
                  className="flex-1 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                />
                <button
                  type="submit"
                  disabled={!revokeUserId}
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700 disabled:opacity-50"
                >
                  Kill Sessions
                </button>
              </form>
            </div>
          </div>

          {/* Impersonation Audit Feed */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col h-[300px]">
            <div className="p-5 border-b border-gray-200 bg-gray-50 rounded-t-xl">
              <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <ShieldCheck size={18} className="text-indigo-500" />
                Live Impersonation Audit Feed
              </h3>
            </div>
            <div className="p-4 overflow-y-auto flex-1 bg-gray-900 text-gray-300 font-mono text-xs rounded-b-xl">
              {loading ? (
                <div>Loading feed...</div>
              ) : impersonations.length === 0 ? (
                <div className="text-gray-500 italic">No recent impersonation sessions.</div>
              ) : (
                impersonations.map((imp) => (
                  <div key={imp.id} className="mb-2 pb-2 border-b border-gray-800 last:border-0 break-words">
                    <span className="text-emerald-400">[{new Date(imp.createdAt).toISOString()}]</span>{' '}
                    <span className="text-indigo-400 font-bold">SYS_ADMIN_IMPERSONATE</span>{' '}
                    <br />
                    Actor ID: {imp.userId} <br />
                    Target ID: {imp.details?.targetUserId || 'Unknown'} <br />
                    IP: {imp.ipAddress}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
