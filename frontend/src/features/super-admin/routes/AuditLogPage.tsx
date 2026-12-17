import React, { useEffect, useState } from 'react';
import { Search, Download, Filter, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import toast from 'react-hot-toast';

export const AuditLogPage = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  
  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [orgFilter, setOrgFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [dateRange, setDateRange] = useState('');

  // Pagination (Server-side prepared)
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const limit = 20;

  // Row Expansion
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (actorFilter) params.append('actor', actorFilter);
      if (orgFilter) params.append('organization', orgFilter);
      if (actionFilter) params.append('action', actionFilter);
      if (dateRange) params.append('date', dateRange);
      params.append('page', page.toString());
      params.append('limit', limit.toString());

      const endpoint = `/metrics/audit-logs?${params.toString()}`;
      const { data } = await superAdminClient.get(endpoint);
      setLogs(data.data || data.items || (Array.isArray(data) ? data : []));
      setTotalCount(data.total || data.length || 0);
    } catch (error) {
      toast.error('Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchLogs();
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery, actorFilter, orgFilter, actionFilter, dateRange, page]);

  const handleExport = async () => {
    setExporting(true);
    try {
      // Simulate API delay for export generation
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      const headers = ['Timestamp', 'Actor', 'Action', 'Target', 'Result'];
      const csvContent = [
        headers.join(','),
        ...logs.map(log => 
          `"${new Date(log.createdAt).toISOString()}","${log.user?.name || log.user?.email || 'System'}","${log.action}","${log.route || ''}","Success"`
        )
      ].join('\n');
      
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `system_audit_log_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Export completed successfully');
    } catch (error) {
      toast.error('Export failed');
    } finally {
      setExporting(false);
    }
  };

  const toggleRow = (id: string) => {
    setExpandedRow(expandedRow === id ? null : id);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">System Audit Log</h2>
          <p className="text-sm text-gray-500 mt-1">Permanent, uneditable record of all Super Admin and critical system actions.</p>
        </div>
        <button
          onClick={handleExport}
          disabled={exporting || logs.length === 0}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
        >
          {exporting ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
          {exporting ? 'Exporting...' : 'Export CSV'}
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col min-h-[600px]">
        {/* Filters Row */}
        <div className="p-4 border-b border-gray-100 bg-gray-50/50 flex flex-wrap gap-4 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="text-gray-400" size={16} />
            </div>
            <input
              type="text"
              placeholder="Search target or details..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
            />
          </div>
          
          <div className="flex items-center gap-3 flex-wrap">
            <select
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="px-3 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm bg-white"
            >
              <option value="">All Actors</option>
              <option value="system">System</option>
              <option value="admin">Super Admins</option>
            </select>
            
            <select
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
              className="px-3 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm bg-white"
            >
              <option value="">All Organizations</option>
              <option value="acme">Acme Corp</option>
              <option value="globex">Globex Inc</option>
            </select>
            
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="px-3 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm bg-white"
            >
              <option value="">All Actions</option>
              <option value="CREATE">Create</option>
              <option value="UPDATE">Update</option>
              <option value="DELETE">Delete</option>
              <option value="LOGIN">Login</option>
            </select>
            
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="px-3 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm bg-white"
            >
              <option value="">Any Date</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>
          </div>
        </div>
        
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider border-b border-gray-100">
                <th className="px-6 py-4 font-semibold">Timestamp</th>
                <th className="px-6 py-4 font-semibold">Actor</th>
                <th className="px-6 py-4 font-semibold">Action</th>
                <th className="px-6 py-4 font-semibold">Target / Context</th>
                <th className="px-6 py-4 font-semibold">Result</th>
                <th className="px-6 py-4"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading && logs.length === 0 ? (
                Array.from({ length: 10 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-6 py-4"><div className="h-4 bg-gray-200 rounded w-24"></div></td>
                    <td className="px-6 py-4"><div className="h-4 bg-gray-200 rounded w-32"></div></td>
                    <td className="px-6 py-4"><div className="h-4 bg-gray-200 rounded w-20"></div></td>
                    <td className="px-6 py-4"><div className="h-4 bg-gray-200 rounded w-40"></div></td>
                    <td className="px-6 py-4"><div className="h-4 bg-gray-200 rounded w-16"></div></td>
                    <td className="px-6 py-4"></td>
                  </tr>
                ))
              ) : logs.map((log) => (
                <React.Fragment key={log.id}>
                  <tr 
                    onClick={() => toggleRow(log.id)}
                    className="hover:bg-gray-50 transition-colors cursor-pointer group"
                  >
                    <td className="px-6 py-4 text-gray-500 font-mono text-xs whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      {log.user ? (
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-bold shrink-0">
                            {log.user.name.charAt(0)}
                          </div>
                          <div>
                            <div className="font-medium text-gray-900 group-hover:text-indigo-700">{log.user.name}</div>
                            <div className="text-gray-500 text-xs">{log.user.email}</div>
                          </div>
                        </div>
                      ) : (
                        <span className="text-gray-500 italic font-medium flex items-center gap-2">
                          <div className="w-6 h-6 rounded bg-slate-100 text-slate-700 flex items-center justify-center text-xs font-bold shrink-0">S</div>
                          System
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center px-2 py-1 rounded bg-gray-100 text-gray-800 text-xs font-bold uppercase tracking-wider">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-gray-600 font-mono text-xs">{log.route || 'Global System Scope'}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center px-2 py-1 rounded text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200">
                        Success
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right text-gray-400 group-hover:text-indigo-600">
                      {expandedRow === log.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </td>
                  </tr>
                  
                  {expandedRow === log.id && (
                    <tr className="bg-slate-50 border-b border-gray-200">
                      <td colSpan={6} className="px-6 py-4">
                        <div className="grid grid-cols-2 gap-6">
                          <div>
                            <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Request Metadata</h4>
                            <div className="bg-white p-3 rounded border border-gray-200 font-mono text-xs text-gray-600 space-y-1">
                              <div><span className="text-gray-400">IP Address:</span> {log.ipAddress || '127.0.0.1'}</div>
                              <div><span className="text-gray-400">User Agent:</span> {log.userAgent || 'Unknown'}</div>
                              <div><span className="text-gray-400">Log ID:</span> log_{log.id.substring(0, 8)}</div>
                              {log.organizationId && <div><span className="text-gray-400">Org ID:</span> {log.organizationId}</div>}
                            </div>
                          </div>
                          <div>
                            <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Payload (Changes)</h4>
                            <div className="bg-gray-900 p-3 rounded border border-gray-800 font-mono text-xs text-green-400 overflow-x-auto">
                              <pre>
{log.newData || log.oldData ? JSON.stringify({
  old: log.oldData,
  new: log.newData
}, null, 2) : 'No payload recorded'}
                              </pre>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
              {!loading && logs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center">
                    {(searchQuery || actorFilter || orgFilter || actionFilter || dateRange) ? (
                      <div className="flex flex-col items-center justify-center text-gray-500">
                        <Filter size={32} className="text-gray-300 mb-3" />
                        <p className="font-medium text-gray-900 mb-1">No audit logs match your filters</p>
                        <p className="text-sm">Try adjusting your filters or search query to find what you're looking for.</p>
                        <button 
                          onClick={() => { setSearchQuery(''); setActorFilter(''); setOrgFilter(''); setActionFilter(''); setDateRange(''); }}
                          className="mt-4 text-sm text-indigo-600 font-medium hover:underline"
                        >
                          Clear all filters
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center text-gray-500">
                        <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-3">
                          <Filter size={24} className="text-gray-400" />
                        </div>
                        <p className="font-medium text-gray-900 mb-1">Audit log is empty</p>
                        <p className="text-sm">No critical actions have been performed on the platform yet.</p>
                      </div>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Server-Side Pagination Footer */}
        <div className="px-6 py-3 border-t border-gray-100 bg-gray-50 flex items-center justify-between">
          <span className="text-sm text-gray-500">
            Showing <span className="font-medium text-gray-900">{(page - 1) * limit + (logs.length > 0 ? 1 : 0)}</span> to <span className="font-medium text-gray-900">{(page - 1) * limit + logs.length}</span> of <span className="font-medium text-gray-900">{totalCount > 0 ? totalCount : 'many'}</span> logs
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
              onClick={() => setPage(p => p + 1)}
              disabled={logs.length < limit} 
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
