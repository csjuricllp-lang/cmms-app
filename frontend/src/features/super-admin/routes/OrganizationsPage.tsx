import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ChevronRight, Filter, MoreVertical, ExternalLink, UserCog, CheckCircle, Ban, AlertTriangle, Plus, Columns } from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import { toast } from 'react-hot-toast';

const statuses = ['ALL', 'ACTIVE', 'INACTIVE', 'SUSPENDED'];

export const OrganizationsPage = () => {
  const [orgs, setOrgs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [targetImpersonate, setTargetImpersonate] = useState<any>(null);
  const [impersonateModalOpen, setImpersonateModalOpen] = useState(false);
  const [impersonateReason, setImpersonateReason] = useState('');
  const [isImpersonating, setIsImpersonating] = useState(false);
  
  // Column visibility state
  const [visibleColumns, setVisibleColumns] = useState({
    primaryAdmin: true,
    users: true,
    assets: true,
    workOrders: false,
    locations: false,
    parts: false,
    vendors: false,
    customers: false,
    pmSchedules: false,
    meters: false,
    status: true,
    joined: true,
  });
  const [showColumnToggle, setShowColumnToggle] = useState(false);

  const toggleColumn = (key: keyof typeof visibleColumns) => {
    setVisibleColumns(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const navigate = useNavigate();

  const fetchOrgs = async (query = '', status = 'ALL', currentPage = 1) => {
    try {
      setLoading(true);
      let endpoint = '/organizations';
      const params = new URLSearchParams();
      if (query) params.append('search', query);
      if (status !== 'ALL') params.append('status', status);
      params.append('page', currentPage.toString());
      params.append('limit', '10');
      
      if (params.toString()) {
        endpoint += `?${params.toString()}`;
      }
      
      const { data } = await superAdminClient.get(endpoint);
      setOrgs(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    } catch (error) {
      console.error('Failed to fetch orgs', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      setPage(1); // Reset to page 1 on filter change
      fetchOrgs(searchQuery, statusFilter, 1);
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    fetchOrgs(searchQuery, statusFilter, page);
  }, [page]);

  const handleStatusChange = async (orgId: string, newStatus: string) => {
    try {
      await superAdminClient.patch(`/organizations/${orgId}/status`, { status: newStatus });
      setOrgs(orgs.map(o => o.id === orgId ? { ...o, status: newStatus } : o));
      toast.success(`Organization ${newStatus.toLowerCase()} successfully`);
      setActiveDropdown(null);
    } catch (error) {
      toast.error(`Failed to update organization status`);
    }
  };

  const handleImpersonate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetImpersonate) return;
    
    setIsImpersonating(true);
    try {
      const { data } = await superAdminClient.post('/impersonation/start', {
        organizationId: targetImpersonate.id,
        reason: impersonateReason
      });

      if (data.token) {
        // Backup super admin token
        const currentToken = localStorage.getItem('token');
        if (currentToken) {
          localStorage.setItem('superAdminToken', currentToken);
        }
        
        // Swap to impersonation token
        localStorage.setItem('token', data.token);
        
        toast.success(`Impersonation started for ${targetImpersonate.name}`);
        
        // Hard refresh to reload the app as the tenant
        window.location.href = '/dashboard';
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to start impersonation');
      setIsImpersonating(false);
    }
  };

  const handleCreateSandbox = async () => {
    try {
      const name = window.prompt("Enter name for new Sandbox Organization:");
      if (!name) return;
      await superAdminClient.post('/organizations', { name });
      toast.success("Sandbox Organization created!");
      fetchOrgs(searchQuery, statusFilter, 1);
    } catch (error) {
      toast.error("Failed to create Sandbox Organization");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-900">Organizations</h2>
        <button
          onClick={handleCreateSandbox}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
        >
          <Plus size={18} />
          <span>Add Sandbox Organization</span>
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-gray-100 flex gap-4 items-center bg-gray-50/50">
          <div className="relative flex-1 max-w-md">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="text-gray-400" size={18} />
            </div>
            <input
              type="text"
              placeholder="Search organizations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
            />
          </div>
          
          <div className="relative flex items-center">
            <Filter className="absolute left-3 text-gray-400 pointer-events-none" size={16} />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="pl-9 pr-8 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm appearance-none bg-white text-gray-700 font-medium cursor-pointer"
            >
              {statuses.map(s => (
                <option key={s} value={s}>{s === 'ALL' ? 'All Statuses' : s.replace('_', ' ')}</option>
              ))}
            </select>
          </div>
          
          {/* Columns Toggle */}
          <div className="relative">
            <button
              onClick={() => setShowColumnToggle(!showColumnToggle)}
              className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm font-medium text-gray-700 bg-white"
            >
              <Columns size={16} className="text-gray-400" />
              Columns
            </button>
            {showColumnToggle && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setShowColumnToggle(false)}></div>
                <div className="absolute right-0 mt-2 w-56 bg-white border border-gray-200 rounded-lg shadow-xl z-20 py-2">
                  <div className="px-4 py-2 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Toggle Columns
                  </div>
                  <div className="max-h-64 overflow-y-auto p-2 space-y-1">
                    {Object.entries(visibleColumns).map(([key, isVisible]) => (
                      <label key={key} className="flex items-center gap-3 px-2 py-1.5 hover:bg-gray-50 rounded cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isVisible}
                          onChange={() => toggleColumn(key as keyof typeof visibleColumns)}
                          className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-sm text-gray-700 capitalize">{key.replace(/([A-Z])/g, ' $1').trim()}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="overflow-x-auto min-h-[400px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider border-b border-gray-100 whitespace-nowrap">
                <th className="px-6 py-4 font-semibold">Tenant</th>
                {visibleColumns.primaryAdmin && <th className="px-6 py-4 font-semibold">Primary Admin</th>}
                {visibleColumns.users && <th className="px-6 py-4 font-semibold">Users</th>}
                {visibleColumns.assets && <th className="px-6 py-4 font-semibold">Assets</th>}
                {visibleColumns.workOrders && <th className="px-6 py-4 font-semibold">Work Orders</th>}
                {visibleColumns.locations && <th className="px-6 py-4 font-semibold">Locations</th>}
                {visibleColumns.parts && <th className="px-6 py-4 font-semibold">Parts</th>}
                {visibleColumns.vendors && <th className="px-6 py-4 font-semibold">Vendors</th>}
                {visibleColumns.customers && <th className="px-6 py-4 font-semibold">Customers</th>}
                {visibleColumns.pmSchedules && <th className="px-6 py-4 font-semibold">PMs</th>}
                {visibleColumns.meters && <th className="px-6 py-4 font-semibold">Meters</th>}
                {visibleColumns.status && <th className="px-6 py-4 font-semibold">Status</th>}
                {visibleColumns.joined && <th className="px-6 py-4 font-semibold">Joined</th>}
                <th className="px-6 py-4 text-right sticky right-0 bg-gray-50">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                // Skeleton Rows
                [...Array(5)].map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-6 py-4"><div className="h-4 bg-gray-200 rounded w-3/4"></div></td>
                    <td className="px-6 py-4"><div className="h-8 bg-gray-200 rounded w-40"></div></td>
                    <td className="px-6 py-4"><div className="h-4 bg-gray-200 rounded w-8"></div></td>
                    <td className="px-6 py-4"><div className="h-4 bg-gray-200 rounded w-8"></div></td>
                    <td className="px-6 py-4"><div className="h-6 bg-gray-200 rounded-full w-20"></div></td>
                    <td className="px-6 py-4"><div className="h-4 bg-gray-200 rounded w-24"></div></td>
                    <td className="px-6 py-4"><div className="h-4 bg-gray-200 rounded w-4 ml-auto"></div></td>
                  </tr>
                ))
              ) : orgs.length > 0 ? (
                orgs.map((org) => (
                  <tr 
                    key={org.id} 
                    className="hover:bg-indigo-50/30 transition-colors group"
                  >
                    <td className="px-6 py-4 font-medium text-gray-900 group-hover:text-indigo-700 transition-colors cursor-pointer" onClick={() => navigate(`/super-admin/organizations/${org.id}`)}>
                      <div className="truncate max-w-[250px]" title={org.name}>
                        {org.name}
                      </div>
                    </td>
                    {visibleColumns.primaryAdmin && (
                      <td className="px-6 py-4 cursor-pointer" onClick={() => navigate(`/super-admin/organizations/${org.id}`)}>
                        {org.members?.[0]?.user ? (
                          <div className="flex flex-col">
                            <span className="text-gray-900 font-medium truncate max-w-[200px]">{org.members[0].user.name || 'Admin'}</span>
                            <span className="text-gray-500 text-xs truncate max-w-[200px]">{org.members[0].user.email}</span>
                          </div>
                        ) : (
                          <span className="text-gray-400 text-xs italic">No admin assigned</span>
                        )}
                      </td>
                    )}
                    {visibleColumns.users && <td className="px-6 py-4 text-gray-700 font-medium cursor-pointer" onClick={() => navigate(`/super-admin/organizations/${org.id}`)}>{org._count?.members || 0}</td>}
                    {visibleColumns.assets && <td className="px-6 py-4 text-gray-700 font-medium cursor-pointer" onClick={() => navigate(`/super-admin/organizations/${org.id}`)}>{org._count?.assets || 0}</td>}
                    {visibleColumns.workOrders && <td className="px-6 py-4 text-gray-700 font-medium cursor-pointer" onClick={() => navigate(`/super-admin/organizations/${org.id}`)}>{org._count?.workOrders || 0}</td>}
                    {visibleColumns.locations && <td className="px-6 py-4 text-gray-700 font-medium cursor-pointer" onClick={() => navigate(`/super-admin/organizations/${org.id}`)}>{org._count?.locations || 0}</td>}
                    {visibleColumns.parts && <td className="px-6 py-4 text-gray-700 font-medium cursor-pointer" onClick={() => navigate(`/super-admin/organizations/${org.id}`)}>{org._count?.parts || 0}</td>}
                    {visibleColumns.vendors && <td className="px-6 py-4 text-gray-700 font-medium cursor-pointer" onClick={() => navigate(`/super-admin/organizations/${org.id}`)}>{org._count?.vendors || 0}</td>}
                    {visibleColumns.customers && <td className="px-6 py-4 text-gray-700 font-medium cursor-pointer" onClick={() => navigate(`/super-admin/organizations/${org.id}`)}>{org._count?.customers || 0}</td>}
                    {visibleColumns.pmSchedules && <td className="px-6 py-4 text-gray-700 font-medium cursor-pointer" onClick={() => navigate(`/super-admin/organizations/${org.id}`)}>{org._count?.pmSchedules || 0}</td>}
                    {visibleColumns.meters && <td className="px-6 py-4 text-gray-700 font-medium cursor-pointer" onClick={() => navigate(`/super-admin/organizations/${org.id}`)}>{org._count?.meters || 0}</td>}
                    
                    {visibleColumns.status && (
                      <td className="px-6 py-4 cursor-pointer" onClick={() => navigate(`/super-admin/organizations/${org.id}`)}>
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${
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
                      </td>
                    )}
                    {visibleColumns.joined && <td className="px-6 py-4 text-gray-500 cursor-pointer" onClick={() => navigate(`/super-admin/organizations/${org.id}`)}>{new Date(org.createdAt).toLocaleDateString()}</td>}
                    
                    <td className="px-6 py-4 text-right relative sticky right-0 bg-white group-hover:bg-indigo-50/10">
                      <button 
                        onClick={(e) => { e.stopPropagation(); setActiveDropdown(activeDropdown === org.id ? null : org.id); }}
                        className="text-gray-400 hover:text-indigo-600 p-1.5 rounded-md hover:bg-indigo-50 transition-colors"
                      >
                        <MoreVertical size={18} />
                      </button>
                      
                      <>
                        {activeDropdown === org.id && (
                          <div
                            
                            
                            
                            
                            className="absolute right-8 top-10 w-48 bg-white rounded-lg shadow-xl border border-gray-200 z-50 overflow-hidden"
                          >
                            <div className="py-1">
                              <button
                                onClick={() => { setActiveDropdown(null); navigate(`/super-admin/organizations/${org.id}`); }}
                                className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                              >
                                <ExternalLink size={14} className="text-gray-400" />
                                View Details
                              </button>
                              
                              <div className="h-px bg-gray-100 my-1"></div>
                              
                              <button
                                onClick={() => { setActiveDropdown(null); setTargetImpersonate(org); setImpersonateModalOpen(true); }}
                                className="w-full text-left px-4 py-2 text-sm text-indigo-700 hover:bg-indigo-50 flex items-center gap-2 font-medium"
                              >
                                <UserCog size={14} />
                                Login As...
                              </button>
                              
                              <div className="h-px bg-gray-100 my-1"></div>

                              {org.status === 'SUSPENDED' ? (
                                <button
                                  onClick={() => handleStatusChange(org.id, 'ACTIVE')}
                                  className="w-full text-left px-4 py-2 text-sm text-emerald-600 hover:bg-emerald-50 flex items-center gap-2"
                                >
                                  <CheckCircle size={14} />
                                  Activate
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleStatusChange(org.id, 'SUSPENDED')}
                                  className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                                >
                                  <Ban size={14} />
                                  Suspend
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center justify-center">
                      <p className="text-gray-500 font-medium mb-2">No organizations match your filters.</p>
                      {(searchQuery || statusFilter !== 'ALL') && (
                        <button 
                          onClick={() => { setSearchQuery(''); setStatusFilter('ALL'); }}
                          className="text-indigo-600 hover:text-indigo-700 font-medium text-sm underline underline-offset-2"
                        >
                          Clear filters
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        
        {/* Pagination placeholder matching spec */}
        <div className="px-6 py-3 border-t border-gray-100 bg-gray-50 flex items-center justify-between">
          <span className="text-sm text-gray-500">Showing {orgs.length} of {total} organizations</span>
          <div className="flex gap-2">
            <button 
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page <= 1} 
              className="px-3 py-1 border border-gray-200 rounded text-sm font-medium bg-white text-gray-700 disabled:text-gray-400 disabled:bg-gray-50 hover:bg-gray-50 transition-colors disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <button 
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages} 
              className="px-3 py-1 border border-gray-200 rounded text-sm font-medium bg-white text-gray-700 disabled:text-gray-400 disabled:bg-gray-50 hover:bg-gray-50 transition-colors disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Impersonation Warning Modal */}
      <>
        {impersonateModalOpen && targetImpersonate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              
              
              
              className="absolute inset-0 bg-gray-900/40 backdrop-blur-sm"
              onClick={() => !isImpersonating && setImpersonateModalOpen(false)}
            />
            <div
              
              
              
              className="relative bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
            >
              <div className="p-6">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                    <AlertTriangle className="h-6 w-6 text-amber-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">Impersonate Tenant</h3>
                    <p className="text-sm text-gray-500">You are about to log in as <span className="font-semibold text-gray-700">{targetImpersonate.name}</span>.</p>
                  </div>
                </div>

                <div className="bg-amber-50 rounded-lg p-4 border border-amber-200 mb-6">
                  <p className="text-sm text-amber-800 font-medium">
                    ⚠️ Important Security Notice
                  </p>
                  <p className="text-xs text-amber-700 mt-1 leading-relaxed">
                    You will have full administrative access to this organization's data. All actions taken during this session will be recorded in the audit log under your Super Admin identity.
                  </p>
                </div>

                <form onSubmit={handleImpersonate}>
                  <div className="mb-6">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Reason for impersonation <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      required
                      value={impersonateReason}
                      onChange={(e) => setImpersonateReason(e.target.value)}
                      placeholder="e.g. Investigating support ticket #1234..."
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      rows={3}
                    />
                  </div>

                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      disabled={isImpersonating}
                      onClick={() => setImpersonateModalOpen(false)}
                      className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!impersonateReason.trim() || isImpersonating}
                      className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                    >
                      {isImpersonating ? 'Logging in...' : 'Proceed & Login'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}
      </>
    </div>
  );
};
