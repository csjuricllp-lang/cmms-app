import React, { useEffect, useState } from 'react';
import { Search, Download, Filter, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import toast from 'react-hot-toast';
import { describeAction, errorMessage } from '../format';

const isFailed = (log: any) =>
  typeof log.actionType === 'string' &&
  (log.actionType.endsWith('(FAILED)') || log.actionType === 'LOGIN_FAILED' || log.actionType === 'ACCOUNT_LOCKED');

const csvCell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;

export const AuditLogPage = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [organizations, setOrganizations] = useState<{ id: string; name: string }[]>([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [orgFilter, setOrgFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [dateRange, setDateRange] = useState('');

  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const limit = 20;

  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  const orgName = (id?: string | null) => (id ? organizations.find(o => o.id === id)?.name : undefined);

  useEffect(() => {
    superAdminClient
      .get('/organizations?limit=100')
      .then(({ data }) => setOrganizations((data.items || []).map((o: any) => ({ id: o.id, name: o.name }))))
      .catch(() => undefined);
  }, []);

  const buildParams = (p: number, l: number) => {
    const params = new URLSearchParams();
    if (searchQuery) params.append('search', searchQuery);
    if (actorFilter) params.append('actor', actorFilter);
    if (orgFilter) params.append('organization', orgFilter);
    if (actionFilter) params.append('action', actionFilter);
    if (dateRange) params.append('date', dateRange);
    params.append('page', p.toString());
    params.append('limit', l.toString());
    return params.toString();
  };

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const { data } = await superAdminClient.get(`/metrics/audit-logs?${buildParams(page, limit)}`);
      setLogs(data.data || []);
      setTotalCount(data.total || 0);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load the audit log'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(fetchLogs, 300);
    return () => clearTimeout(t);
  }, [searchQuery, actorFilter, orgFilter, actionFilter, dateRange, page]);

  // Any filter change starts again from the first page.
  useEffect(() => {
    setPage(1);
  }, [searchQuery, actorFilter, orgFilter, actionFilter, dateRange]);

  const handleExport = async () => {
    setExporting(true);
    try {
      // Everything matching the current filters (up to 1000 rows), not just this page.
      const { data } = await superAdminClient.get(`/metrics/audit-logs?${buildParams(1, 1000)}`);
      const rows: any[] = data.data || [];
      const headers = ['Time', 'Done by', 'Email', 'Action', 'Request', 'Company or record', 'Result', 'IP address'];
      const csv = [
        headers.map(csvCell).join(','),
        ...rows.map(log =>
          [
            new Date(log.createdAt).toISOString(),
            log.user?.name || (log.user ? '' : 'System'),
            log.user?.email || '',
            describeAction(log.actionType),
            log.actionType,
            orgName(log.targetId) || log.targetId || '',
            isFailed(log) ? 'Failed' : 'Done',
            log.ipAddress || '',
          ].map(csvCell).join(','),
        ),
      ].join('\n');

      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `audit_log_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success(`Exported ${rows.length} entries`);
    } catch (error) {
      toast.error(errorMessage(error, 'Export failed'));
    } finally {
      setExporting(false);
    }
  };

  const hasFilters = !!(searchQuery || actorFilter || orgFilter || actionFilter || dateRange);
  const lastPage = Math.max(1, Math.ceil(totalCount / limit));

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Audit log</h2>
          <p className="text-sm text-gray-500 mt-1">Every change made from the Control Center, plus wrong passwords and account locks. Entries cannot be edited.</p>
        </div>
        <button
          onClick={handleExport}
          disabled={exporting || totalCount === 0}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
        >
          {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
          {exporting ? 'Exporting…' : 'Export CSV'}
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 flex flex-col min-h-[600px]">
        <div className="p-4 border-b border-gray-100 bg-gray-50/50 flex flex-wrap gap-3 items-center rounded-t-xl">
          <div className="relative flex-1 min-w-[200px]">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="text-gray-400" size={16} />
            </div>
            <input
              type="text"
              placeholder="Search by person, email or record"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select value={actorFilter} onChange={(e) => setActorFilter(e.target.value)} className="px-3 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm bg-white">
              <option value="">Anyone</option>
              <option value="admin">People</option>
              <option value="system">Automatic</option>
            </select>

            <select value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="px-3 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm bg-white max-w-[200px]">
              <option value="">All companies</option>
              {organizations.map(o => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>

            <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="px-3 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm bg-white">
              <option value="">All actions</option>
              <option value="CREATE">Created or started</option>
              <option value="UPDATE">Changed</option>
              <option value="DELETE">Deleted</option>
              <option value="LOGIN">Sign-ins and view-as</option>
              <option value="FAILED">Failed</option>
            </select>

            <select value={dateRange} onChange={(e) => setDateRange(e.target.value)} className="px-3 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm bg-white">
              <option value="">Any date</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>
          </div>
        </div>

        <div className="flex-1">
          <table className="w-full text-left border-collapse table-fixed">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs border-b border-gray-100">
                <th className="px-4 py-3 font-medium w-40 hidden md:table-cell">Time</th>
                <th className="px-4 py-3 font-medium w-1/4">Done by</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium hidden lg:table-cell">Company or record</th>
                <th className="px-4 py-3 font-medium w-20">Result</th>
                <th className="px-2 py-3 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading && logs.length === 0 ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-4 py-4 hidden md:table-cell"><div className="h-4 bg-gray-200 rounded w-24"></div></td>
                    <td className="px-4 py-4"><div className="h-4 bg-gray-200 rounded w-32"></div></td>
                    <td className="px-4 py-4"><div className="h-4 bg-gray-200 rounded w-40"></div></td>
                    <td className="px-4 py-4 hidden lg:table-cell"><div className="h-4 bg-gray-200 rounded w-32"></div></td>
                    <td className="px-4 py-4"><div className="h-4 bg-gray-200 rounded w-12"></div></td>
                    <td className="px-2 py-4"></td>
                  </tr>
                ))
              ) : logs.map((log) => {
                const failed = isFailed(log);
                const target = orgName(log.targetId) || log.targetId;
                const who = log.user?.name || log.user?.email;
                return (
                  <React.Fragment key={log.id}>
                    <tr onClick={() => setExpandedRow(expandedRow === log.id ? null : log.id)} className="hover:bg-gray-50 transition-colors cursor-pointer group">
                      <td className="px-4 py-3 text-gray-500 text-xs hidden md:table-cell">
                        {new Date(log.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                      </td>
                      <td className="px-4 py-3 min-w-0">
                        {log.user ? (
                          <>
                            <div className="font-medium text-gray-900 truncate group-hover:text-indigo-700">{who}</div>
                            {log.user.name && <div className="text-gray-500 text-xs truncate">{log.user.email}</div>}
                          </>
                        ) : (
                          <span className="text-gray-500">Automatic</span>
                        )}
                      </td>
                      <td className="px-4 py-3 min-w-0">
                        <div className="text-gray-900 truncate">{describeAction(log.actionType)}</div>
                        <div className="text-gray-500 text-xs md:hidden">
                          {new Date(log.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-600 text-xs truncate hidden lg:table-cell">{target || '—'}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${failed ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
                          {failed ? 'Failed' : 'Done'}
                        </span>
                      </td>
                      <td className="px-2 py-3 text-right text-gray-400 group-hover:text-indigo-600">
                        {expandedRow === log.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </td>
                    </tr>

                    {expandedRow === log.id && (
                      <tr className="bg-slate-50 border-b border-gray-200">
                        <td colSpan={6} className="px-4 py-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
                            <div className="min-w-0">
                              <h4 className="text-xs font-semibold text-gray-500 mb-2">Details</h4>
                              <div className="bg-white p-3 rounded border border-gray-200 text-xs text-gray-600 space-y-1 break-all">
                                <div><span className="text-gray-400">Request:</span> {log.actionType}</div>
                                {log.targetId && <div><span className="text-gray-400">Record:</span> {target}{target !== log.targetId ? ` (${log.targetId})` : ''}</div>}
                                <div><span className="text-gray-400">IP address:</span> {log.ipAddress || 'Not recorded'}</div>
                                <div><span className="text-gray-400">Browser:</span> {log.userAgent || 'Not recorded'}</div>
                              </div>
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-xs font-semibold text-gray-500 mb-2">What was sent and returned</h4>
                              <pre className="bg-gray-900 p-3 rounded border border-gray-800 font-mono text-xs text-green-400 whitespace-pre-wrap break-all max-h-80 overflow-y-auto">
                                {log.snapshot || log.newData || log.oldData
                                  ? JSON.stringify(log.snapshot ?? { old: log.oldData, new: log.newData }, null, 2)
                                  : 'Nothing recorded'}
                              </pre>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {!loading && logs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center justify-center text-gray-500">
                      <Filter size={28} className="text-gray-300 mb-3" />
                      {hasFilters ? (
                        <>
                          <p className="font-medium text-gray-900 mb-1">Nothing matches these filters</p>
                          <button
                            onClick={() => { setSearchQuery(''); setActorFilter(''); setOrgFilter(''); setActionFilter(''); setDateRange(''); }}
                            className="mt-2 text-sm text-indigo-600 font-medium hover:underline"
                          >
                            Clear filters
                          </button>
                        </>
                      ) : (
                        <p className="font-medium text-gray-900">No entries yet</p>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-gray-100 bg-gray-50 flex flex-wrap gap-2 items-center justify-between rounded-b-xl">
          <span className="text-sm text-gray-500">
            {totalCount === 0
              ? 'No entries'
              : `${(page - 1) * limit + 1}–${(page - 1) * limit + logs.length} of ${totalCount.toLocaleString('en-IN')}`}
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1 border border-gray-300 rounded text-sm text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Previous
            </button>
            <button
              onClick={() => setPage(p => Math.min(lastPage, p + 1))}
              disabled={page >= lastPage}
              className="px-3 py-1 border border-gray-300 rounded text-sm text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
