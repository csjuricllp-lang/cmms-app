import React, { useState } from 'react';
import { Database, Zap, RefreshCw, AlertTriangle, Code, HardDrive, Cpu, TerminalSquare } from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import toast from 'react-hot-toast';

export const InternalToolsPage = () => {
  const [loading, setLoading] = useState(false);
  const [orgId, setOrgId] = useState('');
  const [seedCount, setSeedCount] = useState(10);
  const [seedType, setSeedType] = useState('users');

  const handleSeedData = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) {
      toast.error('Organization ID is required');
      return;
    }
    
    setLoading(true);
    try {
      const response = await superAdminClient.post('/internal/seed', {
        organizationId: orgId,
        count: seedCount,
        type: seedType,
      });
      toast.success(response.data.message || `Successfully seeded ${seedCount} ${seedType}`);
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to seed data');
    } finally {
      setLoading(false);
    }
  };

  const handleClearCache = async (target: string) => {
    setLoading(true);
    try {
      const response = await superAdminClient.post('/internal/cache/clear', { target });
      toast.success(response.data.message || `Cleared ${target} cache`);
    } catch (error: any) {
      toast.error(error.response?.data?.message || `Failed to clear ${target}`);
    } finally {
      setLoading(false);
    }
  };

  const handleTriggerCron = async (jobName: string) => {
    setLoading(true);
    try {
      const response = await superAdminClient.post(`/internal/crons/trigger/${jobName}`);
      toast.success(response.data.message || `Triggered ${jobName}`);
    } catch (error: any) {
      toast.error(error.response?.data?.message || `Failed to trigger ${jobName}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <TerminalSquare className="text-indigo-600" /> Internal Tester Tools
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Sandbox environments, test data generation, and internal dev scripts.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Data Seeder */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-200 bg-gray-50 flex items-center gap-2">
            <Database className="text-blue-500" size={20} />
            <h3 className="font-bold text-gray-800">Mock Data Seeder</h3>
          </div>
          <div className="p-6">
            <form onSubmit={handleSeedData} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Target Organization ID</label>
                <input
                  type="text"
                  required
                  value={orgId}
                  onChange={(e) => setOrgId(e.target.value)}
                  placeholder="e.g. 123e4567-e89b-12d3-a456-426614174000"
                  className="w-full border border-gray-300 rounded-md p-2 focus:ring-2 focus:ring-blue-500 outline-none font-mono text-sm"
                />
              </div>
              
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Data Type</label>
                  <select
                    value={seedType}
                    onChange={(e) => setSeedType(e.target.value)}
                    className="w-full border border-gray-300 rounded-md p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="users">Users & Technicians</option>
                    <option value="assets">Assets & Equipment</option>
                    <option value="work-orders">Work Orders</option>
                    <option value="locations">Locations & Facilities</option>
                    <option value="parts">Parts & Inventory</option>
                    <option value="vendors">Vendors</option>
                    <option value="customers">Customers</option>
                    <option value="pm-schedules">Preventive Maintenance (PM)</option>
                    <option value="meters">Meters & IoT Readings</option>
                  </select>
                </div>
                
                <div className="w-32">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Count</label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    required
                    value={seedCount}
                    onChange={(e) => setSeedCount(parseInt(e.target.value))}
                    className="w-full border border-gray-300 rounded-md p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-md transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {loading ? <RefreshCw className="animate-spin" size={18} /> : <Zap size={18} />}
                  Generate Sandbox Data
                </button>
              </div>
            </form>
          </div>
        </div>

        <div className="space-y-6">
          {/* Cache Management */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-gray-200 bg-gray-50 flex items-center gap-2">
              <HardDrive className="text-purple-500" size={20} />
              <h3 className="font-bold text-gray-800">System Cache Management</h3>
            </div>
            <div className="p-6 grid grid-cols-2 gap-4">
              <button
                onClick={() => handleClearCache('redis')}
                disabled={loading}
                className="flex flex-col items-center justify-center p-4 border border-gray-200 rounded-lg hover:bg-purple-50 hover:border-purple-200 transition-colors gap-2 group disabled:opacity-50"
              >
                <div className="p-3 bg-purple-100 rounded-full group-hover:bg-purple-200 transition-colors">
                  <HardDrive className="text-purple-600" size={24} />
                </div>
                <span className="font-medium text-gray-700">Flush Redis Cache</span>
              </button>
              
              <button
                onClick={() => handleClearCache('queues')}
                disabled={loading}
                className="flex flex-col items-center justify-center p-4 border border-gray-200 rounded-lg hover:bg-red-50 hover:border-red-200 transition-colors gap-2 group disabled:opacity-50"
              >
                <div className="p-3 bg-red-100 rounded-full group-hover:bg-red-200 transition-colors">
                  <AlertTriangle className="text-red-600" size={24} />
                </div>
                <span className="font-medium text-gray-700">Clear Failed Queues</span>
              </button>
            </div>
          </div>

          {/* Cron Jobs */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-gray-200 bg-gray-50 flex items-center gap-2">
              <Cpu className="text-orange-500" size={20} />
              <h3 className="font-bold text-gray-800">Manual Cron Triggers</h3>
            </div>
            <div className="p-4 space-y-3">
              {[
                { id: 'pm-generation', label: 'PM Generation Job', desc: 'Forces generation of due PM schedules' },
                { id: 'subscription-check', label: 'Subscription Monitor', desc: 'Checks for expired org subscriptions' },
                { id: 'notification-digest', label: 'Daily Digest', desc: 'Sends queued notification digests' }
              ].map(job => (
                <div key={job.id} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg bg-white">
                  <div>
                    <h4 className="font-medium text-gray-800">{job.label}</h4>
                    <p className="text-xs text-gray-500">{job.desc}</p>
                  </div>
                  <button
                    onClick={() => handleTriggerCron(job.id)}
                    disabled={loading}
                    className="px-3 py-1.5 bg-orange-100 hover:bg-orange-200 text-orange-700 text-sm font-medium rounded-md transition-colors disabled:opacity-50"
                  >
                    Run
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
