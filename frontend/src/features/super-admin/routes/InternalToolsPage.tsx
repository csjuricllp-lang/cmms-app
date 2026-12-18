import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Database, Zap, RefreshCw, AlertTriangle, Cpu, TerminalSquare } from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import toast from 'react-hot-toast';
import { errorMessage } from '../format';

interface CronJob {
  name: string;
  label: string;
  schedule: string;
  lastRunAt: string | null;
  lastStatus: 'success' | 'failed' | 'running' | 'never';
  lastError: string | null;
  canRunNow: boolean;
}

const STATUS_TEXT: Record<CronJob['lastStatus'], string> = {
  success: 'Last run worked',
  failed: 'Last run failed',
  running: 'Running now',
  never: 'Not run since the server started',
};

export const InternalToolsPage = () => {
  const [busy, setBusy] = useState<string | null>(null);
  const [orgs, setOrgs] = useState<{ id: string; name: string }[]>([]);
  const [orgId, setOrgId] = useState('');
  const [seedCount, setSeedCount] = useState(10);
  const [seedType, setSeedType] = useState('assets');
  const [jobs, setJobs] = useState<CronJob[]>([]);

  const loadJobs = async () => {
    try {
      const { data } = await superAdminClient.get('/queues/crons');
      setJobs((data || []).filter((j: CronJob) => j.canRunNow));
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load scheduled jobs'));
    }
  };

  useEffect(() => {
    superAdminClient
      .get('/organizations?limit=100')
      .then(({ data }) => setOrgs((data.items || []).map((o: any) => ({ id: o.id, name: o.name }))))
      .catch(() => undefined);
    loadJobs();
  }, []);

  const handleSeedData = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return toast.error('Pick a sandbox company');
    setBusy('seed');
    try {
      const response = await superAdminClient.post('/internal/seed', {
        organizationId: orgId,
        count: seedCount,
        type: seedType,
      });
      toast.success(response.data.message || `Added ${seedCount} ${seedType}`);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not add sample data'));
    } finally {
      setBusy(null);
    }
  };

  const handleClearFailedJobs = async () => {
    if (!window.confirm('Remove every failed background job? They will not be retried.')) return;
    setBusy('queues');
    try {
      const response = await superAdminClient.post('/internal/cache/clear', { target: 'queues' });
      toast.success(response.data.message || 'Failed jobs cleared');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not clear failed jobs'));
    } finally {
      setBusy(null);
    }
  };

  const handleRunJob = async (job: CronJob) => {
    if (!window.confirm(`Run "${job.label}" now? It does the same work as its scheduled run, for every company.`)) return;
    setBusy(job.name);
    try {
      const response = await superAdminClient.post(`/internal/crons/trigger/${job.name}`);
      toast.success(response.data.message || `${job.label} finished`);
    } catch (error) {
      toast.error(errorMessage(error, `${job.label} failed`));
    } finally {
      setBusy(null);
      loadJobs();
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
        <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          <TerminalSquare className="text-indigo-600" size={20} /> Tester tools
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Sample data for sandbox companies, and manual runs of the scheduled jobs.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200 bg-gray-50 flex items-center gap-2">
            <Database className="text-blue-500" size={18} />
            <h3 className="font-semibold text-gray-800">Sample data</h3>
          </div>
          <div className="p-5">
            <p className="text-sm text-gray-500 mb-4">
              Only works on sandbox companies, so real customer data is never mixed with fake records.
              Create one with <Link to="/super-admin/organizations" className="text-indigo-600 hover:underline">Add sandbox company</Link>.
            </p>
            <form onSubmit={handleSeedData} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Company</label>
                <select
                  value={orgId}
                  onChange={(e) => setOrgId(e.target.value)}
                  className="w-full border border-gray-300 rounded-md p-2 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                >
                  <option value="">Choose a sandbox company</option>
                  {orgs.map(o => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-4">
                <div className="flex-1 min-w-0">
                  <label className="block text-sm font-medium text-gray-700 mb-1">What to add</label>
                  <select
                    value={seedType}
                    onChange={(e) => setSeedType(e.target.value)}
                    className="w-full border border-gray-300 rounded-md p-2 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                  >
                    <option value="users">Users</option>
                    <option value="assets">Assets</option>
                    <option value="work-orders">Job cards</option>
                    <option value="locations">Locations</option>
                    <option value="parts">Parts</option>
                    <option value="vendors">Vendors</option>
                    <option value="customers">Customers</option>
                    <option value="pm-schedules">PM schedules</option>
                    <option value="meters">Meters</option>
                  </select>
                </div>

                <div className="w-28">
                  <label className="block text-sm font-medium text-gray-700 mb-1">How many</label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    required
                    value={seedCount}
                    onChange={(e) => setSeedCount(parseInt(e.target.value) || 1)}
                    className="w-full border border-gray-300 rounded-md p-2 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy !== null}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-md transition-colors disabled:opacity-50 flex items-center justify-center gap-2 text-sm"
              >
                {busy === 'seed' ? <RefreshCw className="animate-spin" size={16} /> : <Zap size={16} />}
                Add sample data
              </button>
            </form>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200 bg-gray-50 flex items-center gap-2">
              <Cpu className="text-orange-500" size={18} />
              <h3 className="font-semibold text-gray-800">Scheduled jobs</h3>
            </div>
            <div className="p-4 space-y-3">
              {jobs.length === 0 && <p className="text-sm text-gray-500">No jobs can be run by hand.</p>}
              {jobs.map(job => (
                <div key={job.name} className="flex items-center justify-between gap-3 p-3 border border-gray-200 rounded-lg bg-white">
                  <div className="min-w-0">
                    <h4 className="font-medium text-sm text-gray-800 truncate">{job.label}</h4>
                    <p className={`text-xs ${job.lastStatus === 'failed' ? 'text-red-600' : 'text-gray-500'}`}>
                      {STATUS_TEXT[job.lastStatus]}
                      {job.lastRunAt ? `, ${new Date(job.lastRunAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}
                    </p>
                    {job.lastStatus === 'failed' && job.lastError && (
                      <p className="text-xs text-red-500 truncate" title={job.lastError}>{job.lastError}</p>
                    )}
                  </div>
                  <button
                    onClick={() => handleRunJob(job)}
                    disabled={busy !== null}
                    className="shrink-0 px-3 py-1.5 bg-orange-100 hover:bg-orange-200 text-orange-700 text-sm font-medium rounded-md transition-colors disabled:opacity-50"
                  >
                    {busy === job.name ? 'Running…' : 'Run now'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200 bg-gray-50 flex items-center gap-2">
              <AlertTriangle className="text-red-500" size={18} />
              <h3 className="font-semibold text-gray-800">Failed background jobs</h3>
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <p className="text-sm text-gray-500">Removes failed jobs from every queue. See System Health for details first.</p>
              <button
                onClick={handleClearFailedJobs}
                disabled={busy !== null}
                className="shrink-0 px-3 py-1.5 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-sm font-medium rounded-md transition-colors disabled:opacity-50"
              >
                {busy === 'queues' ? 'Clearing…' : 'Clear'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
