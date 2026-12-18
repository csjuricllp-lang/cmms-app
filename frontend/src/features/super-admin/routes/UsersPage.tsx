import React, { useEffect, useState, useMemo } from 'react';
import { errorMessage } from '../format';
import { 
  Search, 
  ShieldAlert, 
  LogOut, 
  X, 
  MonitorSmartphone, 
  Building2, 
  Filter, 
  AlertTriangle, 
  UserCheck, 
  RefreshCw, 
  UserPlus, 
  ChevronRight, 
  Check,
  Shield,
  Layers,
  Sparkles
} from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import toast from 'react-hot-toast';

export const UsersPage = () => {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<any>(null);

  // Filters
  const [selectedOrg, setSelectedOrg] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [hideTestUsers, setHideTestUsers] = useState<boolean>(true);
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [counts, setCounts] = useState<{ total: number; filtered: number; orphanCount: number; testCount: number }>({
    total: 0,
    filtered: 0,
    orphanCount: 0,
    testCount: 0,
  });

  // Organizations list for dropdown
  const [organizations, setOrganizations] = useState<Array<{ id: string; name: string }>>([]);

  // Orphan Assignment Modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignTargetOrgId, setAssignTargetOrgId] = useState('');
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  // Fetch Organizations on Mount
  useEffect(() => {
    const loadOrganizations = async () => {
      try {
        const { data } = await superAdminClient.get('/organizations?limit=100');
        setOrganizations(data.items || []);
      } catch (err) {
        console.error('Failed to load organizations for dropdown', err);
      }
    };
    loadOrganizations();
  }, []);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      if (selectedOrg && selectedOrg !== 'ALL') params.append('organizationId', selectedOrg);
      if (selectedStatus && selectedStatus !== 'ALL') params.append('status', selectedStatus);
      if (selectedType && selectedType !== 'ALL') params.append('accountType', selectedType);
      if (hideTestUsers) params.append('hideTestUsers', 'true');
      params.append('page', page.toString());
      params.append('limit', '20');

      const { data } = await superAdminClient.get(`/users?${params.toString()}`);
      setUsers(data.items || []);
      setTotalPages(data.totalPages || 1);
      if (data.counts) {
        setCounts(data.counts);
      }

      if (selectedUser) {
        const updated = data.items.find((u: any) => u.id === selectedUser.id);
        if (updated) setSelectedUser(updated);
      }
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load users'));
    } finally {
      setLoading(false);
    }
  };

  // Debounced search and filter triggering
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchUsers();
    }, 250);
    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery, selectedOrg, selectedStatus, selectedType, hideTestUsers, page]);

  // Reset page when filters change
  const handleFilterChange = (setter: (val: any) => void, val: any) => {
    setter(val);
    setPage(1);
  };

  const handleAction = async (userId: string, action: 'suspend' | 'sign-out' | 'reactivate' | 'sign-out-session') => {
    try {
      if (action === 'suspend') {
        const reason = window.prompt('Why are you suspending this person? They will be signed out everywhere. (At least 10 characters)');
        if (reason === null) return;
        if (reason.trim().length < 10) {
          toast.error('The reason must be at least 10 characters');
          return;
        }
        await superAdminClient.patch(`/users/${userId}/suspend`, { reason: reason.trim() });
      } else if (action === 'reactivate') {
        await superAdminClient.patch(`/users/${userId}/activate`);
      } else if (action === 'sign-out') {
        if (!window.confirm('Sign this person out on every device?')) return;
        await superAdminClient.post(`/users/${userId}/sign-out`);
      } else {
        await superAdminClient.post(`/users/${userId}/${action}`);
      }
      toast.success(
        action === 'suspend' ? 'User suspended' :
        action === 'reactivate' ? 'User reactivated' :
        'User signed out everywhere',
      );
      fetchUsers();
    } catch (error) {
      toast.error(errorMessage(error, 'That did not work'));
    }
  };

  const handleSessionAction = async (userId: string, sessionId: string) => {
    try {
      await superAdminClient.post(`/users/${userId}/sign-out-session`, { sessionId });
      toast.success('Session signed out successfully');
      fetchUsers();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not end the session'));
    }
  };

  const toggleQA = async (user: any) => {
    try {
      await superAdminClient.patch(`/users/${user.id}/tester`, { isTester: !user.isTester });
      toast.success(`Tester status ${!user.isTester ? 'granted' : 'revoked'}`);
      fetchUsers();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not change tester access'));
    }
  };

  const handleAssignToOrg = async () => {
    if (!selectedUser || !assignTargetOrgId) {
      toast.error('Please select an organization');
      return;
    }
    try {
      setAssignSubmitting(true);
      await superAdminClient.post(`/users/${selectedUser.id}/assign-organization`, {
        organizationId: assignTargetOrgId,
      });
      toast.success('User successfully assigned to organization');
      setAssignModalOpen(false);
      setAssignTargetOrgId('');
      fetchUsers();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to assign organization');
    } finally {
      setAssignSubmitting(false);
    }
  };

  const isTestAccount = (user: any) => {
    return (
      user.isTester ||
      user.email?.toLowerCase().endsWith('@test.local') ||
      user.name?.includes('[TEST]')
    );
  };

  const hasActiveFilters = selectedOrg !== 'ALL' || selectedStatus !== 'ALL' || selectedType !== 'ALL' || searchQuery.trim() !== '' || !hideTestUsers;

  const resetAllFilters = () => {
    setSearchQuery('');
    setSelectedOrg('ALL');
    setSelectedStatus('ALL');
    setSelectedType('ALL');
    setHideTestUsers(true);
    setPage(1);
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] gap-6">
      {/* Main Table Column */}
      <div className={`flex-1 flex flex-col space-y-4 ${selectedUser ? 'hidden lg:flex' : 'flex'}`}>
        
        {/* Top Header & Context */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
              Global Users Directory
              <span className="text-xs px-2.5 py-0.5 font-bold rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                Super Admin
              </span>
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Platform-wide user management, security enforcement, and cross-tenant access control.
            </p>
          </div>

          {/* Test Account Isolation Switch */}
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-gray-700 bg-white border border-gray-200 px-3.5 py-2 rounded-lg hover:bg-gray-50 shadow-xs transition-colors select-none">
              <input
                type="checkbox"
                checked={hideTestUsers}
                onChange={(e) => handleFilterChange(setHideTestUsers, e.target.checked)}
                className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
              />
              <span className="flex items-center gap-1.5">
                <Sparkles size={13} className={hideTestUsers ? "text-indigo-600" : "text-gray-400"} />
                Exclude Mock / Test Accounts
              </span>
            </label>

            <button
              onClick={() => fetchUsers()}
              title="Refresh users"
              className="p-2 border border-gray-200 bg-white rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-50 shadow-xs transition-colors"
            >
              <RefreshCw size={15} className={loading ? "animate-spin text-indigo-600" : ""} />
            </button>
          </div>
        </div>

        {/* Segmentation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          {[
            { id: 'ALL', label: 'All Users', count: counts.total },
            { id: 'CLIENT', label: 'Tenant Clients' },
            { id: 'SUPER_ADMIN', label: 'Platform Admins' },
            { id: 'ORPHAN', label: 'Unassigned / Orphans', badge: counts.orphanCount, badgeColor: 'bg-rose-100 text-rose-700' },
            { id: 'TEST', label: 'Test / Seed Accounts', badge: counts.testCount, badgeColor: 'bg-amber-100 text-amber-800' },
          ].map((tab) => {
            const isActive = selectedType === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleFilterChange(setSelectedType, tab.id)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all flex items-center gap-1.5 shrink-0 ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[11px] font-bold ${isActive ? 'bg-white/20 text-white' : tab.badgeColor}`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Table Container Card */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col min-h-0 flex-1 overflow-hidden">
          
          {/* Action Toolbar */}
          <div className="p-3 border-b border-gray-100 flex flex-wrap gap-3 items-center justify-between bg-gray-50/70">
            <div className="flex flex-wrap items-center gap-2 flex-1 max-w-2xl">
              
              {/* Search Box */}
              <div className="relative flex-1 min-w-[200px]">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Search className="text-gray-400" size={16} />
                </div>
                <input
                  type="text"
                  placeholder="Search by name, email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-1.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs bg-white"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-gray-400 hover:text-gray-600"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Organization Filter Dropdown */}
              <div className="relative flex items-center">
                <Building2 size={14} className="absolute left-2.5 text-gray-400 pointer-events-none" />
                <select
                  value={selectedOrg}
                  onChange={(e) => handleFilterChange(setSelectedOrg, e.target.value)}
                  className="pl-8 pr-7 py-1.5 border border-gray-300 rounded-lg text-xs bg-white font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="ALL">All Organizations</option>
                  <option value="orphan">⚠️ Unassigned (Orphans Only)</option>
                  <optgroup label="Tenant Organizations">
                    {organizations.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Status Filter Dropdown */}
              <select
                value={selectedStatus}
                onChange={(e) => handleFilterChange(setSelectedStatus, e.target.value)}
                className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active Only</option>
                <option value="DISABLED">Disabled Only</option>
              </select>

              {/* Clear Filters Button */}
              {hasActiveFilters && (
                <button
                  onClick={resetAllFilters}
                  className="text-xs text-rose-600 hover:text-rose-700 font-semibold flex items-center gap-1 hover:underline px-2 py-1"
                >
                  <X size={13} /> Reset Filters
                </button>
              )}
            </div>

            <div className="text-xs text-gray-500 font-medium">
              Showing <span className="font-bold text-gray-800">{users.length}</span> matching records
            </div>
          </div>
          
          {/* Main User Records Table */}
          <div className="overflow-y-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-gray-50/95 backdrop-blur-xs z-10 border-b border-gray-200">
                <tr className="text-gray-500 text-[11px] font-bold">
                  <th className="px-6 py-3 font-semibold">Name & Identity</th>
                  <th className="px-6 py-3 font-semibold">Email</th>
                  <th className="px-6 py-3 font-semibold">Tenant Organization & Role</th>
                  <th className="px-6 py-3 font-semibold">Status</th>
                  <th className="px-6 py-3 font-semibold">Last Login / Active</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {users.map((user) => {
                  const orgCount = user.organizations?.length || 0;
                  const firstTwoOrgs = user.organizations?.slice(0, 2) || [];
                  const remainingOrgs = orgCount - 2;
                  const isTest = isTestAccount(user);
                  const isSuperAdmin = user.systemRole === 'SYSTEM_ADMIN' || user.systemRole === 'SUPER_ADMIN';

                  return (
                    <tr 
                      key={user.id} 
                      onClick={() => setSelectedUser(user)}
                      className={`hover:bg-indigo-50/50 cursor-pointer transition-colors ${
                        selectedUser?.id === user.id ? 'bg-indigo-50/80' : ''
                      }`}
                    >
                      {/* Name & Identity */}
                      <td className="px-6 py-3.5">
                        <div className="font-bold text-gray-900 flex items-center gap-1.5 flex-wrap">
                          <span>{user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Unnamed User'}</span>
                          
                          {/* Test Badge */}
                          {isTest && (
                            <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold rounded">
                              Test Account
                            </span>
                          )}

                          {/* Super Admin Badge */}
                          {isSuperAdmin && (
                            <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold rounded flex items-center gap-0.5">
                              <Shield size={10} /> Root Admin
                            </span>
                          )}
                        </div>
                        {user.jobTitle && (
                          <p className="text-[11px] text-gray-400 mt-0.5 font-normal">{user.jobTitle}</p>
                        )}
                      </td>

                      {/* Email */}
                      <td className="px-6 py-3.5 font-mono text-[11px] text-gray-600">
                        {user.email}
                      </td>

                      {/* Organizations & Role */}
                      <td className="px-6 py-3.5">
                        {orgCount > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {firstTwoOrgs.map((org: any, idx: number) => (
                              <button
                                key={idx}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleFilterChange(setSelectedOrg, org.organization.id);
                                }}
                                title={`Click to filter by ${org.organization.name}`}
                                className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-[11px] font-medium rounded transition-colors text-left"
                              >
                                {org.organization.name} <span className="text-slate-500 font-normal">({org.role?.name || 'Member'})</span>
                              </button>
                            ))}
                            {remainingOrgs > 0 && (
                              <span className="px-1.5 py-0.5 bg-gray-50 border border-dashed border-gray-300 text-gray-500 text-[11px] rounded">
                                +{remainingOrgs} more
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold rounded">
                            <AlertTriangle size={11} /> Unassigned (Orphan)
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-6 py-3.5">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${
                          user.isActive ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-red-100 text-red-800 border border-red-200'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${user.isActive ? 'bg-emerald-600' : 'bg-red-600'}`}></span>
                          {user.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>

                      {/* Last Login */}
                      <td className="px-6 py-3.5 text-gray-500">
                        {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString() : (user.updatedAt ? new Date(user.updatedAt).toLocaleDateString() : 'Never')}
                      </td>

                      {/* Row Action Arrow */}
                      <td className="px-4 py-3.5 text-right">
                        <button className="text-gray-400 hover:text-indigo-600 p-1">
                          <ChevronRight size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {/* Empty State */}
                {!loading && users.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                      <div className="max-w-xs mx-auto text-center space-y-2">
                        <AlertTriangle className="mx-auto text-gray-300" size={32} />
                        <h4 className="font-bold text-gray-800 text-sm">No users match your filter</h4>
                        <p className="text-xs text-gray-500">
                          Try clearing your filters or enabling "Mock / Test Accounts" to view additional records.
                        </p>
                        {hasActiveFilters && (
                          <button
                            onClick={resetAllFilters}
                            className="mt-2 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                          >
                            Reset All Filters
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          
          {/* Pagination Footer */}
          <div className="px-6 py-2.5 border-t border-gray-100 bg-gray-50 flex items-center justify-between text-xs">
            <span className="text-gray-500">
              Page <span className="font-bold text-gray-800">{page}</span> of <span className="font-bold text-gray-800">{totalPages || 1}</span>
            </span>
            <div className="flex gap-2">
              <button 
                disabled={page <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                className="px-3 py-1 border border-gray-200 rounded text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
              >
                Previous
              </button>
              <button 
                disabled={page >= totalPages}
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                className="px-3 py-1 border border-gray-200 rounded text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Slide-out Inspector Drawer */}
      {selectedUser && (
        <div className="w-full lg:w-[420px] bg-white border border-gray-200 shadow-xl flex flex-col h-full rounded-xl overflow-hidden shrink-0 animate-in slide-in-from-right-4 duration-150">
          {!selectedUser.isActive && (
            <div className="bg-red-50 p-3 flex items-start gap-3 border-b border-red-100">
              <ShieldAlert className="text-red-600 shrink-0 mt-0.5" size={16} />
              <div>
                <h4 className="text-xs font-bold text-red-900">Account Disabled</h4>
                <p className="text-[11px] text-red-700 mt-0.5">This user's access is currently revoked. All active tokens are terminated.</p>
              </div>
            </div>
          )}
          
          {/* Drawer Top Header */}
          <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
            <h3 className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
              <UserCheck size={16} className="text-indigo-600" /> User Profile & Security
            </h3>
            <button 
              onClick={() => setSelectedUser(null)} 
              className="p-1 text-gray-400 hover:text-gray-600 rounded-md hover:bg-gray-200/50"
            >
              <X size={18} />
            </button>
          </div>
          
          <div className="p-5 overflow-y-auto flex-1 space-y-6 text-xs">
            
            {/* User Identity Card */}
            <div className="flex gap-3.5 items-center bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div className="w-12 h-12 bg-indigo-600 text-white rounded-full flex items-center justify-center text-lg font-bold shadow-xs">
                {(selectedUser.name || selectedUser.email || 'U').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-bold text-gray-900 truncate">{selectedUser.name || 'Unnamed User'}</h4>
                <p className="text-xs font-mono text-gray-500 truncate">{selectedUser.email}</p>
                <div className="flex items-center gap-1 mt-1">
                  {isTestAccount(selectedUser) && (
                    <span className="px-1.5 py-0.2 bg-amber-100 text-amber-800 text-[11px] font-bold rounded">
                      Test
                    </span>
                  )}
                  {selectedUser.systemRole && (
                    <span className="px-1.5 py-0.2 bg-indigo-100 text-indigo-700 text-[11px] font-bold rounded">
                      {selectedUser.systemRole}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Orphan Alert & Remediation */}
            {(!selectedUser.organizations || selectedUser.organizations.length === 0) && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-rose-800 font-bold text-xs">
                  <AlertTriangle size={15} />
                  <span>Unassigned Orphan User</span>
                </div>
                <p className="text-[11px] text-rose-700 leading-relaxed">
                  This user has no tenant membership and cannot access CMMS workspace features. Assign them to an organization.
                </p>
                <button
                  onClick={() => setAssignModalOpen(true)}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs shadow-xs transition-colors"
                >
                  <UserPlus size={14} /> Assign to Organization
                </button>
              </div>
            )}
            
            {/* Organizations & Roles */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h5 className="text-[11px] font-bold text-gray-400">Tenant Memberships</h5>
                <button
                  onClick={() => setAssignModalOpen(true)}
                  className="text-indigo-600 hover:text-indigo-800 text-[11px] font-bold flex items-center gap-1"
                >
                  <UserPlus size={12} /> Add Org
                </button>
              </div>
              <div className="space-y-2">
                {selectedUser.organizations?.map((org: any) => (
                  <div key={org.organizationId} className="bg-white p-3 rounded-lg border border-gray-200 flex justify-between items-center shadow-2xs">
                    <div className="min-w-0 pr-2">
                      <p className="font-bold text-xs text-gray-900 truncate">{org.organization.name}</p>
                      <p className="text-[11px] text-gray-400 font-mono truncate">{org.organization.id}</p>
                    </div>
                    <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded shrink-0">
                      {org.role?.name || 'Member'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* QA Section */}
            <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 flex justify-between items-center">
              <div>
                <h5 className="text-xs font-bold text-gray-900">Tester / QA Account</h5>
                <p className="text-[11px] text-gray-500 mt-0.5">Enables pre-release feature preview flags.</p>
              </div>
              <button
                onClick={() => toggleQA(selectedUser)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                  selectedUser.isTester 
                    ? 'text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs' 
                    : 'text-gray-700 bg-white border border-gray-300 hover:bg-gray-50'
                }`}
              >
                {selectedUser.isTester ? 'Revoke Access' : 'Make QA'}
              </button>
            </div>

            {/* Active Sessions */}
            <div className="space-y-2.5">
              <h5 className="text-[11px] font-bold text-gray-400">Active Device Sessions</h5>
              <div className="space-y-2">
                {selectedUser.refreshTokens?.map((session: any) => (
                  <div key={session.id} className="border border-gray-200 rounded-lg p-2.5 bg-white shadow-2xs">
                    <div className="flex justify-between items-start mb-1">
                      <div className="flex items-center gap-1.5">
                        <MonitorSmartphone size={14} className="text-gray-400" />
                        <span className="font-bold text-gray-900 text-xs">{session.device || 'Browser Client'}</span>
                      </div>
                      <button 
                        onClick={() => handleSessionAction(selectedUser.id, session.id)}
                        className="text-[11px] text-red-600 hover:text-red-800 font-bold hover:bg-red-50 px-1.5 py-0.5 rounded transition-colors"
                      >
                        Revoke
                      </button>
                    </div>
                    <div className="text-[11px] text-gray-500 font-mono">{session.ipAddress || 'IP N/A'}</div>
                    <div className="text-[11px] text-gray-400 mt-0.5">
                      Last active: {new Date(session.lastActiveAt).toLocaleString()}
                    </div>
                  </div>
                ))}
                {(!selectedUser.refreshTokens || selectedUser.refreshTokens.length === 0) && (
                  <p className="text-gray-400 italic">No active logged-in sessions.</p>
                )}
              </div>
              
              {selectedUser.refreshTokens?.length > 0 && (
                <button
                  onClick={() => handleAction(selectedUser.id, 'sign-out')}
                  className="w-full mt-2 flex items-center gap-1.5 justify-center px-3 py-1.5 bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 text-xs font-bold rounded-lg transition-colors"
                >
                  <LogOut size={13} /> Revoke All Active Sessions
                </button>
              )}
            </div>

            {/* Security Enforcement */}
            <div className="pt-4 border-t border-gray-200 space-y-2">
              <h5 className="text-[11px] font-bold text-gray-400">Account Access Enforcement</h5>
              {selectedUser.isActive ? (
                <button
                  onClick={() => handleAction(selectedUser.id, 'suspend')}
                  className="w-full flex items-center gap-1.5 justify-center px-4 py-2 bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 text-xs font-bold rounded-lg transition-colors"
                >
                  <ShieldAlert size={15} /> Disable Account Access
                </button>
              ) : (
                <button
                  onClick={() => handleAction(selectedUser.id, 'reactivate')}
                  className="w-full flex items-center gap-1.5 justify-center px-4 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-xs font-bold rounded-lg transition-colors"
                >
                  <ShieldAlert size={15} /> Reactivate Account
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Assign Orphan to Organization */}
      {assignModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-gray-100 p-6 space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <h3 className="font-bold text-base text-gray-900 flex items-center gap-2">
                <UserPlus size={18} className="text-indigo-600" /> Assign User to Organization
              </h3>
              <button 
                onClick={() => setAssignModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-gray-500 font-medium">User:</span>{' '}
                <span className="font-bold text-gray-900">{selectedUser?.name}</span> ({selectedUser?.email})
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Select Target Organization:
                </label>
                <select
                  value={assignTargetOrgId}
                  onChange={(e) => setAssignTargetOrgId(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-xs bg-white font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">-- Choose an Organization --</option>
                  {organizations.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-[11px] text-gray-500">
                The user will be granted a standard role in this organization and can now log in and access the workspace.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100 text-xs">
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="px-4 py-2 border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!assignTargetOrgId || assignSubmitting}
                onClick={handleAssignToOrg}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold disabled:opacity-40 shadow-xs flex items-center gap-1.5"
              >
                {assignSubmitting ? <RefreshCw size={13} className="animate-spin" /> : <Check size={14} />}
                Confirm Assignment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
