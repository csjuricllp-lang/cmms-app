import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle, Clock, RefreshCw, Server, Timer, XCircle, Trash2, RotateCcw, ChevronDown, ChevronUp, Code } from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import toast from 'react-hot-toast';

interface QueueStatus {
  name: string;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
}

interface FailedJob {
  id: string;
  name: string;
  failedReason: string;
  timestamp: number;
  attemptsMade: number;
  data?: any;
}

interface CronJobStatus {
  name: string;
  label: string;
  schedule: string;
  lastRunAt: string | null;
  lastStatus: 'success' | 'failed' | 'running' | 'never';
  lastError: string | null;
  lastDurationMs: number | null;
}

interface IntegrationStatus {
  id: string;
  name: string;
  status: 'Healthy' | 'Unhealthy';
  latency: number;
  updatedAt: string;
}

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  }
};

const item = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0 }
};

export const SystemHealthPage = () => {
  const [queues, setQueues] = useState<QueueStatus[]>([]);
  const [crons, setCrons] = useState<CronJobStatus[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedQueue, setSelectedQueue] = useState<string | null>(null);
  const [failedJobs, setFailedJobs] = useState<FailedJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);

  const fetchAll = async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const [queuesRes, cronsRes, intRes] = await Promise.all([
        superAdminClient.get('/queues'),
        superAdminClient.get('/queues/crons'),
        superAdminClient.get('/metrics/integrations'),
      ]);
      setQueues(queuesRes.data);
      setCrons(cronsRes.data);
      setIntegrations(intRes.data);
    } catch (error) {
      toast.error('Failed to load system health metrics');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const fetchFailedJobs = async (queueName: string) => {
    try {
      setLoadingJobs(true);
      const { data } = await superAdminClient.get(`/queues/${queueName}/jobs/failed`);
      setFailedJobs(data);
    } catch (error) {
      toast.error(`Failed to load failed jobs for ${queueName}`);
    } finally {
      setLoadingJobs(false);
    }
  };

  const handleQueueClick = (queueName: string) => {
    if (selectedQueue === queueName) {
      setSelectedQueue(null);
      return;
    }
    setSelectedQueue(queueName);
    fetchFailedJobs(queueName);
  };

  const handleRetry = async (queueName: string, jobId: string) => {
    try {
      await superAdminClient.post(`/queues/${queueName}/jobs/${jobId}/retry`);
      toast.success('Job queued for retry');
      fetchFailedJobs(queueName);
      fetchAll(true);
    } catch (error) {
      toast.error('Failed to retry job');
    }
  };

  const handleRetryAll = async (queueName: string) => {
    try {
      await superAdminClient.post(`/queues/${queueName}/jobs/retry-all`);
      toast.success(`All failed jobs in ${queueName} queued for retry`);
      fetchFailedJobs(queueName);
      fetchAll(true);
    } catch (error) {
      toast.error('Failed to retry all jobs');
    }
  };

  const handleClearFailed = async (queueName: string) => {
    if (!window.confirm(`Are you sure you want to permanently delete all failed jobs in ${queueName}?`)) return;
    try {
      await superAdminClient.delete(`/queues/${queueName}/jobs/failed`);
      toast.success(`Cleared all failed jobs in ${queueName}`);
      fetchFailedJobs(queueName);
      fetchAll(true);
    } catch (error) {
      toast.error('Failed to clear jobs');
    }
  };

  const getCronStatusColor = (status: CronJobStatus['lastStatus']) => {
    switch (status) {
      case 'success': return 'text-emerald-600 bg-emerald-50 border-emerald-200';
      case 'failed': return 'text-red-600 bg-red-50 border-red-200';
      case 'running': return 'text-blue-600 bg-blue-50 border-blue-200';
      default: return 'text-gray-500 bg-gray-50 border-gray-200';
    }
  };

  const getCronStatusIcon = (status: CronJobStatus['lastStatus']) => {
    switch (status) {
      case 'success': return <CheckCircle size={14} className="text-emerald-500" />;
      case 'failed': return <XCircle size={14} className="text-red-500" />;
      case 'running': return <RefreshCw size={14} className="text-blue-500 animate-spin" />;
      default: return <Clock size={14} className="text-gray-400" />;
    }
  };

  const formatDuration = (ms: number | null) => {
    if (!ms) return '—';
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
  };

  const formatLastRun = (dateStr: string | null) => {
    if (!dateStr) return 'Never';
    const d = new Date(dateStr);
    const diffMs = Date.now() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return d.toLocaleDateString();
  };

  const failedCronsCount = crons.filter(c => c.lastStatus === 'failed').length;

  if (loading) return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 animate-pulse">
      <div className="h-20 bg-gray-200 rounded-xl w-full"></div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1,2,3,4].map(i => <div key={i} className="h-32 bg-gray-200 rounded-xl"></div>)}
      </div>
    </div>
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">System Health</h1>
          <p className="mt-1 text-sm text-gray-500">Real-time monitoring of queues, crons, and external integrations.</p>
        </div>
        <button
          onClick={() => fetchAll(true)}
          disabled={refreshing || loading}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50 transition-colors shadow-sm"
        >
          <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
          Refresh Status
        </button>
      </div>

      <div    className="space-y-8 mt-6">
        {/* External Integrations */}
        <div>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
            <Activity size={14} /> Integrations Health
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {integrations.map((int) => (
              <div key={int.id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 flex flex-col justify-between hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${int.status === 'Healthy' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                      {int.id === 'database' && <Server size={20} />}
                      {int.id === 'redis' && <Activity size={20} />}
                      {int.id === 'razorpay' && <CheckCircle size={20} />}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-gray-900">{int.name}</h3>
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full mt-1 ${int.status === 'Healthy' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                        {int.status === 'Healthy' ? <CheckCircle size={10} /> : <XCircle size={10} />}
                        {int.status}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-auto pt-4 border-t border-gray-50">
                  <div className="flex flex-col">
                    <span className="text-[10px] text-gray-400 uppercase font-semibold">Latency</span>
                    <span className="text-sm font-mono text-gray-700">{int.latency}ms</span>
                  </div>
                  <div className="flex flex-col text-right">
                    <span className="text-[10px] text-gray-400 uppercase font-semibold">Last Checked</span>
                    <span className="text-xs text-gray-500">{new Date(int.updatedAt).toLocaleTimeString()}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Queues Overview */}
        <div>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
            <Activity size={14} /> Background Queues (BullMQ)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
            {queues.map((q) => (
              <div
                key={q.name}
              onClick={() => handleQueueClick(q.name)}
              className={`bg-white rounded-xl shadow-sm border cursor-pointer transition-all ${
                selectedQueue === q.name ? 'border-indigo-500 ring-1 ring-indigo-500 shadow-md' : 'border-gray-200 hover:border-gray-300'
              } p-5`}
            >
              <div className="flex justify-between items-start mb-4">
                <h3 className="text-base font-bold text-gray-900 capitalize flex items-center gap-2">
                  <Activity size={18} className={q.failed > 0 ? 'text-red-500' : 'text-emerald-500'} />
                  {q.name}
                </h3>
                {q.failed > 0 && (
                  <span className="px-2 py-0.5 bg-red-100 text-red-800 text-xs font-bold rounded-full">
                    {q.failed} Failed
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-medium text-gray-500 flex items-center gap-1"><Clock size={12}/> Waiting</p>
                  <p className="text-lg font-bold text-gray-900">{q.waiting}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 flex items-center gap-1"><RefreshCw size={12}/> Active</p>
                  <p className="text-lg font-bold text-gray-900">{q.active}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 flex items-center gap-1"><CheckCircle size={12}/> Done</p>
                  <p className="text-lg font-bold text-gray-900">{q.completed}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 flex items-center gap-1"><XCircle size={12}/> Failed</p>
                  <p className={`text-lg font-bold ${q.failed > 0 ? 'text-red-600' : 'text-gray-900'}`}>{q.failed}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Dead Letter Queue Inspector */}
      <>
        {selectedQueue && (
          <div
            
            
            
            className="overflow-hidden"
          >
            <div className="bg-white rounded-xl shadow-sm border border-gray-200">
              <div className="p-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
                <h3 className="font-semibold text-gray-900 capitalize">
                  {selectedQueue} Dead Letter Queue
                </h3>
                {failedJobs.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleClearFailed(selectedQueue)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-red-200 text-red-600 hover:bg-red-50 rounded-md text-xs font-medium transition-colors"
                    >
                      <Trash2 size={14} /> Clear All
                    </button>
                    <button
                      onClick={() => handleRetryAll(selectedQueue)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 rounded-md text-xs font-medium transition-colors"
                    >
                      <RotateCcw size={14} /> Retry All
                    </button>
                  </div>
                )}
              </div>
              <div className="p-0">
                {loadingJobs ? (
                  <div className="p-8 text-center text-gray-500 animate-pulse">Loading failed jobs...</div>
                ) : failedJobs.length === 0 ? (
                  <div className="p-12 text-center">
                    <CheckCircle className="mx-auto h-12 w-12 text-emerald-400 mb-3" />
                    <h3 className="text-lg font-medium text-gray-900">Queue is healthy</h3>
                    <p className="text-gray-500">There are no failed jobs in the {selectedQueue} queue.</p>
                  </div>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
                      <tr>
                        <th className="px-6 py-3 font-medium">Job ID</th>
                        <th className="px-6 py-3 font-medium">Name</th>
                        <th className="px-6 py-3 font-medium">Error Reason</th>
                        <th className="px-6 py-3 font-medium">Failed At</th>
                        <th className="px-6 py-3 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                      {failedJobs.map((job) => (
                        <React.Fragment key={job.id}>
                          <tr className="hover:bg-red-50/30 transition-colors group">
                            <td className="px-6 py-4 font-mono text-xs text-gray-500">{job.id}</td>
                            <td className="px-6 py-4 font-medium text-gray-900">{job.name}</td>
                            <td className="px-6 py-4">
                              <span className="text-red-600 line-clamp-2 max-w-md" title={job.failedReason}>
                                {job.failedReason}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-gray-500">
                              {new Date(job.timestamp).toLocaleString()}
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => setExpandedJobId(expandedJobId === job.id ? null : job.id)}
                                  className="px-2 py-1.5 bg-white border border-gray-300 text-gray-500 hover:bg-gray-50 rounded-md transition-colors"
                                  title="View Payload"
                                >
                                  {expandedJobId === job.id ? <ChevronUp size={16} /> : <Code size={16} />}
                                </button>
                                <button
                                  onClick={() => handleRetry(selectedQueue, job.id)}
                                  className="px-3 py-1.5 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 hover:text-indigo-600 rounded-md text-xs font-medium transition-colors"
                                >
                                  Retry Job
                                </button>
                              </div>
                            </td>
                          </tr>
                          {expandedJobId === job.id && (
                            <tr className="bg-gray-50/80 border-b border-gray-100">
                              <td colSpan={5} className="p-4">
                                <div className="bg-gray-900 rounded-lg p-4 overflow-x-auto">
                                  <div className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                                    <Code size={14} /> Job Payload Data
                                  </div>
                                  <pre className="text-emerald-400 text-xs font-mono">
                                    {JSON.stringify(job.data, null, 2)}
                                  </pre>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}
      </>

      {/* Scheduled Cron Jobs */}
      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
          <Timer size={14} /> Scheduled Jobs (Cron)
          {failedCronsCount > 0 && (
            <span className="flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-700 text-xs font-bold rounded-full">
              <AlertTriangle size={11} /> {failedCronsCount} failing
            </span>
          )}
        </h2>

        {crons.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400">
            <Timer className="mx-auto h-8 w-8 mb-2" />
            <p>No scheduled jobs have run yet. They will appear here once they execute.</p>
          </div>
        ) : (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 text-gray-500 border-b border-gray-200 text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3 font-medium">Job Name</th>
                  <th className="px-5 py-3 font-medium">Schedule</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Last Ran</th>
                  <th className="px-5 py-3 font-medium">Duration</th>
                  <th className="px-5 py-3 font-medium">Last Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {crons.map((cron) => (
                  <tr key={cron.name} className={`transition-colors ${cron.lastStatus === 'failed' ? 'bg-red-50/40 hover:bg-red-50' : 'hover:bg-gray-50'}`}>
                    <td className="px-5 py-4 font-semibold text-gray-900">{cron.label}</td>
                    <td className="px-5 py-4 text-gray-500 font-mono text-xs">{cron.schedule}</td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${getCronStatusColor(cron.lastStatus)}`}>
                        {getCronStatusIcon(cron.lastStatus)}
                        {cron.lastStatus === 'never' ? 'Waiting' : cron.lastStatus.charAt(0).toUpperCase() + cron.lastStatus.slice(1)}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-gray-500">
                      {cron.lastRunAt ? (
                        <span title={new Date(cron.lastRunAt).toLocaleString()}>{formatLastRun(cron.lastRunAt)}</span>
                      ) : (
                        <span className="text-gray-400 italic">Never</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-gray-500 font-mono text-xs">{formatDuration(cron.lastDurationMs)}</td>
                    <td className="px-5 py-4">
                      {cron.lastError ? (
                        <span className="text-red-600 text-xs line-clamp-1 max-w-xs" title={cron.lastError}>{cron.lastError}</span>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </div>
    </div>
  );
};
