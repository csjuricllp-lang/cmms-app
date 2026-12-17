import { useState, useMemo } from 'react';
import { 
    Plus, Search, Users2, MoreHorizontal,
    ArrowUpDown, Columns, LayoutGrid, List, Filter, X, SlidersHorizontal, Trash2, Check,
    RefreshCw, Power, Clock, Upload, Download, ArrowRightLeft
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useUsers, useTeams } from '../hooks/useData';
import { useRoles } from '../hooks/useRoles';
import { useUserRole } from '../hooks/useUserRole';
import type { User, Team } from '../types';
import { cn } from '../lib/utils';
import { AnimatePresence } from 'framer-motion';
import { DebouncedSearchInput } from '../components/DebouncedSearchInput';

import { InviteModal } from '../components/InviteModal';
import { CreateTeamModal } from '../components/CreateTeamModal';
import { ImportTeamsModal } from '../components/ImportTeamsModal';
import { ImportDataModal } from '../components/ImportDataModal';
import { TeamDetail } from '../components/TeamDetail';
import { UserInspector } from '../components/UserInspector';
import { HandoverModal } from '../components/HandoverModal';
import { EmptyState } from '../components/EmptyState';
import { MemberFlagBadges } from '../components/MemberFlagBadges';
import { groupRoles } from '../constants/roles';
import { toast } from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { getTechnicianShiftStatus } from '../utils/shiftUtils';

type Tab = 'people' | 'teams';

export const PeoplePage = () => {
    const { canManageUsers } = useUserRole();
    const [activeTab, setActiveTab] = useState<Tab>('people');
    const [searchTerm, setSearchTerm] = useState('');
    const [isColumnsMenuOpen, setIsColumnsMenuOpen] = useState(false);
    const [isActionsMenuOpen, setIsActionsMenuOpen] = useState(false);
    const [showInviteModal, setShowInviteModal] = useState(false);
    const [showCreateTeamModal, setShowCreateTeamModal] = useState(false);
    const [showImportTeamsModal, setShowImportTeamsModal] = useState(false);
    const [showImportDataModal, setShowImportDataModal] = useState(false);
    const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
    const [selectedUser, setSelectedUser] = useState<User | null>(null);
    const [userForHandover, setUserForHandover] = useState<any>(null);
    const [teamToEdit, setTeamToEdit] = useState<Team | null>(null);
    const [teamsViewMode, setTeamsViewMode] = useState<'table' | 'gallery'>('table');
    
    // Table Columns State
    const [visibleColumns] = useState({
        email: true,
        phone: true,
        jobTitle: true,
        shift: true,
        hourlyRate: true,
        companyName: true,
        lastLogin: true,
        dateCreated: true,
        companyDetails: true,
        status: true,
        accountType: true,
        categories: true
    });

    const [includeDeactivated, setIncludeDeactivated] = useState(false);
    const [selectedAccountTypes, setSelectedAccountTypes] = useState<string[]>([]);
    const [isAccountTypePopoverOpen, setIsAccountTypePopoverOpen] = useState(false);
    const [accountTypeAnchor, setAccountTypeAnchor] = useState<HTMLButtonElement | null>(null);
    const [selectedUsers, setSelectedUsers] = useState<string[]>([]);

    const { data: usersData, isLoading: usersLoading, bulkDeleteUser } = useUsers({ status: includeDeactivated ? 'all' : 'active' });
    const { data: rolesData } = useRoles();
    const { appRoles, otherRoles } = groupRoles(rolesData);
    const users = (Array.isArray(usersData) ? usersData : (usersData as any)?.items || []) as User[];

    const { data: teamsData, isLoading: teamsLoading } = useTeams();
    const teams = (Array.isArray(teamsData) ? teamsData : (teamsData as any)?.items || []) as Team[];

    const queryClient = useQueryClient();
    const { data: invitationsData } = useQuery({
        queryKey: ['invitations'],
        queryFn: () => api.get('/invitations').then(res => res.data || []),
    });

    const invitations = useMemo(() => {
        const raw = Array.isArray(invitationsData) ? invitationsData : [];
        const existingEmails = new Set(
            users.map(u => u.email?.trim().toLowerCase()).filter(Boolean)
        );

        return raw
            .filter((inv: any) => {
                if (inv.status === 'ACCEPTED' || inv.status === 'REVOKED') return false;
                if (inv.email && existingEmails.has(inv.email.trim().toLowerCase())) return false;
                return true;
            })
            .map((inv: any) => ({
                id: inv.id,
                name: inv.name || inv.email.split('@')[0],
                email: inv.email,
                phone: inv.phone || 'N/A',
                role: inv.role?.name || 'Technician',
                roleName: inv.role?.name || 'Technician',
                jobTitle: inv.jobTitle || 'Invited User',
                status: inv.isExpired || inv.status === 'EXPIRED' ? 'Invite Expired' : 'Pending',
                accountType: inv.role?.name || 'User',
                isExternal: Boolean(inv.isExternal),
                isAdmin: Boolean(inv.isAdmin),
                hourlyRate: inv.hourlyRate ? Number(inv.hourlyRate) : 0,
                companyRate: inv.companyRate ? Number(inv.companyRate) : 0,
                createdAt: inv.createdAt,
                expiresAt: inv.expiresAt,
                isInvitation: true,
                invitationToken: inv.token,
                categories: inv.skills || [],
            }));
    }, [invitationsData, users]);

    const resendInviteMutation = useMutation({
        mutationFn: async (id: string) => {
            return api.post(`/invitations/${id}/resend`);
        },
        onSuccess: () => {
            toast.success("Invitation resent! 48-hour expiration clock reset.");
            queryClient.invalidateQueries({ queryKey: ['invitations'] });
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || "Failed to resend invitation");
        }
    });

    const reactivateUserMutation = useMutation({
        mutationFn: async (id: string) => {
            return api.patch(`/users/${id}`, { isActive: true });
        },
        onSuccess: () => {
            toast.success("User reactivated successfully");
            queryClient.invalidateQueries({ queryKey: ['users'] });
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || "Failed to reactivate user");
        }
    });

    const allPersonnel = useMemo(() => {
        return [...users, ...invitations];
    }, [users, invitations]);

    const filteredUsers = useMemo(() => {
        return allPersonnel.filter((user: any) => {
            const matchesSearch = user.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                                  user.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                                  user.jobTitle?.toLowerCase().includes(searchTerm.toLowerCase());
            const matchesAccountType = selectedAccountTypes.length === 0 || selectedAccountTypes.includes(user.accountType);
            
            if (!includeDeactivated && user.status === 'Inactive') {
                return false;
            }

            return matchesSearch && matchesAccountType;
        });
    }, [allPersonnel, searchTerm, selectedAccountTypes, includeDeactivated]);

    const filteredTeams = teams.filter((team: any) =>
        team.name?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const exportToExcel = () => {
        const dataToExport = activeTab === 'people' ? filteredUsers : filteredTeams;
        if (!dataToExport || dataToExport.length === 0) {
            toast.error(`No ${activeTab} to export`);
            return;
        }

        const data = activeTab === 'people' 
            ? (dataToExport as any[]).map((user: any) => {
                const nameParts = (user.name || '').trim().split(' ');
                const firstName = user.firstName || nameParts[0] || '';
                const lastName = user.lastName || nameParts.slice(1).join(' ') || '';
                const isLocationBased = (user.assignedLocationIds?.length > 0 || user.locationRefs?.length > 0 || user.locations?.length > 0) ? 'TRUE' : 'FALSE';
                const locNames = Array.isArray(user.locationRefs)
                    ? user.locationRefs.map((l: any) => l.name).filter(Boolean).join(', ')
                    : (Array.isArray(user.locations) ? user.locations.map((l: any) => l.name || l.location?.name).filter(Boolean).join(', ') : '');

                return {
                    'ID': user.id || '',
                    'First Name': firstName,
                    'Last Name': lastName,
                    'Status': user.status || 'Active',
                    'Account Type': user.accountType || user.roleName || user.role || 'Technician',
                    'Rate': user.hourlyRate !== undefined && user.hourlyRate !== null ? Number(user.hourlyRate) : '',
                    'Email': user.email || '',
                    'Team IDs': Array.isArray(user.teams) ? user.teams.map((t: any) => t.id || t.name || t).join(', ') : (user.teamIds?.join(', ') || ''),
                    'Phone Number': user.phone || '',
                    'Job Title': user.jobTitle || 'n/a',
                    'Company': user.companyName || user.company || '',
                    'Is Location Based': isLocationBased,
                    'Location Based User': isLocationBased,
                    'Location Names': locNames
                };
            })
            : (dataToExport as any[]).map((team: any) => ({
                'ID': team.id,
                'Name': team.name,
                'Description': team.description,
                'Member Count': team.users?.length || 0,
                'Date Created': team.createdAt ? new Date(team.createdAt).toLocaleDateString() : ''
            }));

        const worksheet = XLSX.utils.json_to_sheet(data);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, activeTab === 'people' ? 'People' : 'Teams');
        XLSX.writeFile(workbook, `Juric_${activeTab === 'people' ? 'People' : 'Teams'}_Filtered_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
        toast.success(`${activeTab === 'people' ? 'People' : 'Teams'} filtered view exported successfully`);
    };

    const handleDeleteSelected = async () => {
        if (selectedUsers.length === 0) return;
        if (!window.confirm(`Are you sure you want to permanently delete these ${selectedUsers.length} users?`)) return;
        
        try {
            await bulkDeleteUser.mutateAsync(selectedUsers);
            setSelectedUsers([]);
        } catch (error) {
            console.error(error);
        }
    };

    return (
        <div className="flex flex-col h-full bg-transparent relative overflow-hidden">
            {/* Page Header */}
            <div className="flex items-center justify-between px-4 md:px-6 h-12 border-b border-gray-100 bg-card z-20 shrink-0">
                <div className="flex items-center gap-6">
                    <h1 className="text-[18px] font-semibold text-primary tracking-tight whitespace-nowrap">People & Teams</h1>
                    <div className="flex items-center gap-4">
                        <div className="flex gap-5 border-r border-gray-100 pr-5">
                            <button 
                                onClick={() => setActiveTab('people')}
                                className={cn(
                                    "text-[13px] font-bold transition-all relative py-1 whitespace-nowrap",
                                    activeTab === 'people' ? "text-primary after:absolute after:bottom-[-11px] after:left-0 after:right-0 after:h-[2px] after:bg-primary after:rounded-t-full" : "text-gray-400 hover:text-gray-600"
                                )}
                            >
                                People
                            </button>
                            <button 
                                onClick={() => setActiveTab('teams')}
                                className={cn(
                                    "text-[13px] font-bold transition-all relative py-1 whitespace-nowrap",
                                    activeTab === 'teams' ? "text-primary after:absolute after:bottom-[-11px] after:left-0 after:right-0 after:h-[2px] after:bg-primary after:rounded-t-full" : "text-gray-400 hover:text-gray-600"
                                )}
                            >
                                Teams
                            </button>
                        </div>
                        
                        {/* Action buttons */}
                        <div className="flex gap-2">
                            <button 
                                onClick={exportToExcel}
                                className="px-3 py-1 rounded-full text-[11px] font-bold text-white uppercase tracking-wide transition-all duration-300 active:scale-95 bg-gradient-to-r from-teal-400 to-blue-500 shadow-sm hover:shadow-md whitespace-nowrap"
                            >
                                Export
                            </button>
                            {canManageUsers && (
                                <>
                                    <button 
                                        onClick={() => activeTab === 'people' ? setShowInviteModal(true) : setShowCreateTeamModal(true)}
                                        className="px-3 py-1 rounded-full text-[11px] font-bold text-white uppercase tracking-wide transition-all duration-300 active:scale-95 bg-gradient-to-r from-purple-500 to-pink-500 shadow-sm hover:shadow-md whitespace-nowrap"
                                    >
                                        {activeTab === 'people' ? 'Create Person' : 'Create Team'}
                                    </button>
                                    <button 
                                        onClick={() => setShowImportDataModal(true)}
                                        className="px-3 py-1 rounded-full text-[11px] font-bold text-white uppercase tracking-wide transition-all duration-300 active:scale-95 bg-gradient-to-r from-orange-400 to-rose-400 shadow-sm hover:shadow-md whitespace-nowrap"
                                    >
                                        {activeTab === 'people' ? 'Import People' : 'Import Teams'}
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    {canManageUsers && (
                        <button 
                            onClick={() => activeTab === 'people' ? setShowInviteModal(true) : setShowCreateTeamModal(true)}
                            className="flex items-center gap-1.5 h-8 px-3 bg-primary hover:bg-primary/90 text-white rounded-lg text-xs font-bold transition-all shadow-sm shadow-primary/20 active:scale-95 cursor-pointer whitespace-nowrap"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            {activeTab === 'people' ? 'Add Person' : 'Add Team'}
                        </button>
                    )}
                    <div className="relative">
                        <button 
                            onClick={() => setIsActionsMenuOpen(!isActionsMenuOpen)}
                            className="h-8 w-8 bg-white hover:bg-gray-50 border border-slate-300 rounded-lg text-slate-700 transition-all shadow-2xs active:scale-95 flex items-center justify-center cursor-pointer"
                            title="More options"
                        >
                            <MoreHorizontal className="w-4 h-4 text-slate-600" />
                        </button>
                        {isActionsMenuOpen && (
                            <>
                                <div className="fixed inset-0 z-[100]" onClick={() => setIsActionsMenuOpen(false)} />
                                <div className="absolute right-0 top-full mt-2 w-56 bg-white border border-gray-100 rounded-2xl shadow-xl py-2 z-[110] animate-in fade-in zoom-in-95 duration-150">
                                    <button
                                        onClick={() => {
                                            setIsActionsMenuOpen(false);
                                            setShowImportDataModal(true);
                                        }}
                                        className="w-full flex items-center gap-3 px-5 py-3 hover:bg-slate-50 transition-colors text-slate-700 text-[14px] font-medium cursor-pointer"
                                    >
                                        <Upload className="w-4 h-4 text-slate-500" />
                                        <span>Import</span>
                                    </button>
                                    <button
                                        onClick={() => {
                                            setIsActionsMenuOpen(false);
                                            exportToExcel();
                                        }}
                                        className="w-full flex items-center gap-3 px-5 py-3 hover:bg-slate-50 transition-colors text-slate-700 text-[14px] font-medium cursor-pointer"
                                    >
                                        <Download className="w-4 h-4 text-slate-500" />
                                        <span>Export Filtered View</span>
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Toolbar Area */}
            <div className="flex items-center justify-between px-4 md:px-6 py-2 bg-card border-b border-gray-100 shrink-0">
                <div className="flex items-center gap-3">
                    <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
                        <span className="font-bold text-primary mr-1">
                            {activeTab === 'people' ? filteredUsers.length : filteredTeams.length}
                        </span>
                        Result{(activeTab === 'people' ? filteredUsers.length : filteredTeams.length) !== 1 ? 's' : ''} Returned
                    </span>
                    {selectedUsers.length > 0 && activeTab === 'people' && canManageUsers && (
                        <button 
                            onClick={handleDeleteSelected}
                            className="flex items-center gap-1.5 bg-red-50 text-red-600 px-3 py-1 rounded-lg text-xs font-bold hover:bg-red-100 transition-all border border-red-100 shadow-2xs"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete ({selectedUsers.length})
                        </button>
                    )}
                </div>
                <div className="flex items-center gap-5">
                    <button className="flex items-center gap-1.5 text-xs font-bold text-foreground/90 hover:text-foreground transition-colors whitespace-nowrap">
                        <ArrowUpDown className="w-3.5 h-3.5" />
                        Sort: Date Created
                    </button>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-foreground/90 hover:text-foreground transition-colors cursor-pointer whitespace-nowrap" onClick={() => setIsColumnsMenuOpen(!isColumnsMenuOpen)}>
                        <Columns className="w-3.5 h-3.5" />
                        Columns
                    </div>
                    <DebouncedSearchInput
                        value={searchTerm}
                        onChange={setSearchTerm}
                        placeholder={`Search ${activeTab}...`}
                        className="w-[280px]"
                    />
                    {activeTab === 'teams' && (
                        <div className="flex items-center gap-1 bg-muted p-1 rounded-xl border border-border">
                            <button 
                                onClick={() => setTeamsViewMode('table')}
                                className={cn(
                                    "p-1.5 rounded-lg transition-all",
                                    teamsViewMode === 'table' ? "bg-card text-primary shadow-sm" : "text-gray-400 hover:text-gray-600"
                                )}
                            >
                                <List className="w-4 h-4" />
                            </button>
                            <button 
                                onClick={() => setTeamsViewMode('gallery')}
                                className={cn(
                                    "p-1.5 rounded-lg transition-all",
                                    teamsViewMode === 'gallery' ? "bg-card text-primary shadow-sm" : "text-gray-400 hover:text-gray-600"
                                )}
                            >
                                <LayoutGrid className="w-4 h-4" />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-auto bg-card p-0">
                {activeTab === 'people' ? (
                    <div className="h-full flex flex-col">
                        {usersLoading ? (
                            <div className="animate-pulse p-10 space-y-4">
                                {Array(5).fill(0).map((_, i) => <div key={i} className="h-12 bg-muted/50 rounded-xl" />)}
                            </div>
                        ) : filteredUsers.length === 0 ? (
                            <div className="flex-1 flex flex-col items-center justify-center h-full">
                                <EmptyState
                                    variant="person"
                                    title="No People"
                                    description="You can begin by adding or inviting personnel to your organization."
                                    size="lg"
                                    action={
                                        canManageUsers ? (
                                            <div className="flex gap-4">
                                                <button 
                                                    onClick={() => setShowInviteModal(true)}
                                                    className="px-5 py-2 rounded-full text-[12px] font-bold text-white uppercase tracking-wide transition-all duration-300 active:scale-95 bg-gradient-to-r from-purple-500 to-pink-500 shadow-[0_4px_15px_rgba(236,72,153,0.4)] hover:shadow-[0_6px_20px_rgba(236,72,153,0.6)] hover:-translate-y-0.5"
                                                >
                                                    Create Person
                                                </button>
                                                <button 
                                                    onClick={() => setShowImportTeamsModal(true)}
                                                    className="px-5 py-2 rounded-full text-[12px] font-bold text-white uppercase tracking-wide transition-all duration-300 active:scale-95 bg-gradient-to-r from-orange-400 to-rose-400 shadow-[0_4px_15px_rgba(251,146,60,0.4)] hover:shadow-[0_6px_20px_rgba(251,146,60,0.6)] hover:-translate-y-0.5"
                                                >
                                                    Import People
                                                </button>
                                            </div>
                                        ) : undefined
                                    }
                                />
                            </div>
                        ) : (
                            <div className="flex-1 w-full p-4 bg-gray-50/10 flex flex-col gap-4">
                                <div className="flex items-center gap-6 px-2">
                                    <div className="relative">
                                        <button 
                                            onClick={(e) => {
                                                setAccountTypeAnchor(e.currentTarget);
                                                setIsAccountTypePopoverOpen(true);
                                            }}
                                            className={cn(
                                                "flex items-center gap-1.5 h-7 px-3 rounded-lg text-xs font-bold transition-all border",
                                                selectedAccountTypes.length > 0 
                                                    ? "bg-indigo-50 border-indigo-200 text-indigo-700" 
                                                    : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                                            )}
                                        >
                                            <SlidersHorizontal className="w-3.5 h-3.5" />
                                            Account Type: {selectedAccountTypes.length > 0 ? selectedAccountTypes.join(', ') : 'All'}
                                        </button>
                                        {isAccountTypePopoverOpen && accountTypeAnchor && (
                                            <>
                                                <div className="fixed inset-0 z-[100]" onClick={() => setIsAccountTypePopoverOpen(false)} />
                                                <div 
                                                    className="fixed z-[110] w-64 bg-white border border-gray-200 rounded-2xl shadow-xl overflow-hidden py-2"
                                                    style={{
                                                        top: accountTypeAnchor.getBoundingClientRect().bottom + 8,
                                                        left: accountTypeAnchor.getBoundingClientRect().left
                                                    }}
                                                >
                                                    <div className="px-4 py-2 text-[14px] font-bold text-gray-800 flex justify-between items-center border-b border-gray-100 pb-3 mb-2">
                                                        Account Type
                                                        <button onClick={() => setIsAccountTypePopoverOpen(false)} className="text-gray-400 hover:text-gray-600">
                                                            <X className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                    <div className="flex flex-col max-h-[300px] overflow-y-auto">
                                                        {[...appRoles, ...otherRoles].map((role) => (
                                                            <label key={role.id} className="flex items-center gap-3 px-4 py-2 hover:bg-gray-50 cursor-pointer">
                                                                <input 
                                                                    type="checkbox" 
                                                                    className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-600 cursor-pointer"
                                                                    checked={selectedAccountTypes.includes(role.name)}
                                                                    onChange={(e) => {
                                                                        if (e.target.checked) {
                                                                            setSelectedAccountTypes([...selectedAccountTypes, role.name]);
                                                                        } else {
                                                                            setSelectedAccountTypes(selectedAccountTypes.filter(t => t !== role.name));
                                                                        }
                                                                    }}
                                                                />
                                                                <span className="text-[14px] font-medium text-gray-700">{role.name}</span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                    <div className="flex justify-between items-center px-4 pt-3 mt-2 border-t border-gray-100">
                                                        <button 
                                                            onClick={() => setSelectedAccountTypes([])}
                                                            className="text-[13px] font-bold text-indigo-600 hover:text-indigo-700"
                                                        >
                                                            Clear
                                                        </button>
                                                        <div className="flex gap-2">
                                                            <button 
                                                                onClick={() => setIsAccountTypePopoverOpen(false)}
                                                                className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white uppercase tracking-wide transition-all duration-300 active:scale-95 bg-gradient-to-r from-orange-400 to-yellow-400 shadow-[0_4px_15px_rgba(249,115,22,0.4)] hover:shadow-[0_6px_20px_rgba(249,115,22,0.6)] hover:-translate-y-0.5"
                                                            >
                                                                Cancel
                                                            </button>
                                                            <button 
                                                                onClick={() => setIsAccountTypePopoverOpen(false)}
                                                                className="px-4 py-1.5 rounded-full text-[12px] font-bold text-white uppercase tracking-wide transition-all duration-300 active:scale-95 bg-gradient-to-r from-blue-400 to-teal-400 shadow-[0_4px_15px_rgba(59,130,246,0.4)] hover:shadow-[0_6px_20px_rgba(59,130,246,0.6)] hover:-translate-y-0.5"
                                                            >
                                                                Save
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            </>
                                        )}
                                    </div>

                                    <label className="flex items-center gap-2 cursor-pointer group">
                                        <input 
                                            type="checkbox" 
                                            checked={includeDeactivated}
                                            onChange={(e) => setIncludeDeactivated(e.target.checked)}
                                            className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-600 group-hover:border-indigo-400 transition-colors cursor-pointer"
                                        />
                                        <span className="text-[14px] font-medium text-gray-600 group-hover:text-gray-900 transition-colors">Include Deactivated</span>
                                    </label>

                                    {(selectedAccountTypes.length > 0 || includeDeactivated) && (
                                        <button 
                                            onClick={() => {
                                                setSelectedAccountTypes([]);
                                                setIncludeDeactivated(false);
                                            }}
                                            className="text-[13px] font-bold text-indigo-600 hover:text-indigo-700"
                                        >
                                            Reset Filters
                                        </button>
                                    )}
                                </div>
                                <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
                                    <div className="w-full overflow-x-auto custom-scrollbar">
                                        <table className="w-full text-left border-collapse whitespace-nowrap">
                                    <thead className="bg-primary text-white">
                                        <tr className="border-b border-primary/20">
                                            <th className="px-3 py-2.5 w-10 text-center">
                                                <input 
                                                    type="checkbox" 
                                                    className="w-4 h-4 rounded border-white/40 bg-white/10 text-primary focus:ring-white/20 cursor-pointer accent-white" 
                                                    checked={selectedUsers.length > 0 && selectedUsers.length === filteredUsers.length}
                                                    onChange={(e) => {
                                                        if (e.target.checked) {
                                                            setSelectedUsers(filteredUsers.map((u: any) => u.id));
                                                        } else {
                                                            setSelectedUsers([]);
                                                        }
                                                    }}
                                                />
                                            </th>
                                            <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider">Name</th>
                                            {visibleColumns.status && <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider">Status</th>}
                                            {visibleColumns.accountType && <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider">Account Type</th>}
                                            {visibleColumns.email && <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider">Email</th>}
                                            {visibleColumns.phone && <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider">Phone Number</th>}
                                            {visibleColumns.jobTitle && <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider">Job Title</th>}
                                            {visibleColumns.shift && <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider">Shift / Hours</th>}
                                            {visibleColumns.hourlyRate && <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider">Hourly Rate</th>}
                                            {visibleColumns.companyName && <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider">Company Name</th>}
                                            {visibleColumns.lastLogin && <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider">Last Active</th>}
                                            {visibleColumns.dateCreated && <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider">Date Created</th>}
                                            {visibleColumns.categories && <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider">Categories</th>}
                                            <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50">
                                        {filteredUsers.map((user: any) => (
                                            <tr 
                                                key={user.id} 
                                                onClick={() => setSelectedUser(user)}
                                                className={cn("hover:bg-[#F8FAFF] transition-all group cursor-pointer border-b border-gray-50", selectedUsers.includes(user.id) ? "bg-primary/5" : "")}
                                            >
                                                <td className="px-3 py-2.5 text-center">
                                                    <input 
                                                        type="checkbox" 
                                                        className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer" 
                                                        checked={selectedUsers.includes(user.id)}
                                                        onClick={(e) => e.stopPropagation()} 
                                                        onChange={(e) => {
                                                            if (e.target.checked) {
                                                                setSelectedUsers([...selectedUsers, user.id]);
                                                            } else {
                                                                setSelectedUsers(selectedUsers.filter(id => id !== user.id));
                                                            }
                                                        }}
                                                    />
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <div className="flex items-center gap-3">
                                                        <div className={cn(
                                                            "w-8 h-8 rounded-[10px] flex items-center justify-center text-white text-xs font-black shadow-sm shrink-0",
                                                            user.isInvitation 
                                                                ? "bg-gradient-to-tr from-amber-500 to-orange-500 shadow-amber-500/20" 
                                                                : "bg-gradient-to-tr from-blue-500 to-indigo-600 shadow-primary/20"
                                                        )}>
                                                            {user.name?.split(' ').map((n: string) => n[0]).join('').substring(0, 2)}
                                                        </div>
                                                        <div className="flex flex-col">
                                                            <span className="text-[13px] font-bold text-foreground group-hover:text-primary transition-colors">{user.name}</span>
                                                            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{user.roleName || user.role || 'NO ROLE'}</span>
                                                            <MemberFlagBadges member={user} />
                                                        </div>
                                                    </div>
                                                </td>
                                                {visibleColumns.status && (
                                                    <td className="px-3 py-2.5">
                                                        {user.status === 'Active' && (
                                                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60 uppercase tracking-wide">
                                                                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                                                Active
                                                            </div>
                                                        )}
                                                        {user.status === 'Pending' && (
                                                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200/60 uppercase tracking-wide">
                                                                <div className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                                                                Pending
                                                            </div>
                                                        )}
                                                        {user.status === 'Invite Expired' && (
                                                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200/60 uppercase tracking-wide">
                                                                <div className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                                                Expired (48h)
                                                            </div>
                                                        )}
                                                        {user.status === 'Inactive' && (
                                                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200 uppercase tracking-wide">
                                                                <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                                                Inactive
                                                            </div>
                                                        )}
                                                        {!['Active', 'Pending', 'Invite Expired', 'Inactive'].includes(user.status) && (
                                                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-100 text-gray-600 border border-gray-200 uppercase tracking-wide">
                                                                {user.status || 'Active'}
                                                            </div>
                                                        )}
                                                    </td>
                                                )}
                                                {visibleColumns.accountType && <td className="px-3 py-2.5 text-[13px] font-semibold text-gray-600">{user.accountType || 'N/A'}</td>}
                                                {visibleColumns.email && <td className="px-3 py-2.5 text-[13px] font-medium text-gray-600">{user.email}</td>}
                                                {visibleColumns.phone && <td className="px-3 py-2.5 text-[13px] font-medium text-gray-600">{user.phone || 'N/A'}</td>}
                                                {visibleColumns.jobTitle && <td className="px-3 py-2.5 text-[13px] font-medium text-gray-600">{user.jobTitle || 'n/a'}</td>}
                                                {visibleColumns.shift && (
                                                    <td className="px-3 py-2.5 text-[13px] font-bold">
                                                        {user.shift ? (() => {
                                                            const st = getTechnicianShiftStatus(user);
                                                            return (
                                                                <span 
                                                                    className={cn(
                                                                        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border",
                                                                        st.isOnShift 
                                                                            ? "bg-emerald-50 text-emerald-700 border-emerald-200" 
                                                                            : "bg-amber-50 text-amber-700 border-amber-200"
                                                                    )}
                                                                    title={st.reason}
                                                                >
                                                                    <span className={cn("w-1.5 h-1.5 rounded-full", st.isOnShift ? "bg-emerald-500 animate-pulse" : "bg-amber-400")} />
                                                                    <span>{user.shift.name} ({user.shift.startTime} - {user.shift.endTime})</span>
                                                                </span>
                                                            );
                                                        })() : (
                                                            <span className="text-slate-400 font-medium text-[12px]">Flexible</span>
                                                        )}
                                                    </td>
                                                )}
                                                {visibleColumns.hourlyRate && <td className="px-3 py-2.5 text-[13px] font-bold text-emerald-600">${Number(user.hourlyRate || 0).toFixed(2)}</td>}
                                                {visibleColumns.companyName && <td className="px-3 py-2.5 text-[13px] font-medium text-gray-600">{user.companyName || 'N/A'}</td>}
                                                {visibleColumns.lastLogin && <td className="px-3 py-2.5 text-[13px] font-medium text-muted-foreground">{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString() : 'Never'}</td>}
                                                {visibleColumns.dateCreated && <td className="px-3 py-2.5 text-[13px] font-medium text-muted-foreground">{user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}</td>}
                                                {visibleColumns.categories && (
                                                    <td className="px-3 py-2.5">
                                                        <div className="flex flex-wrap gap-1">
                                                            {user.categories?.length > 0 ? user.categories.map((cat: string, i: number) => (
                                                                <span key={i} className="px-2 py-0.5 bg-gray-100 text-gray-600 text-[11px] rounded font-medium">{cat}</span>
                                                            )) : <span className="text-gray-400 text-[13px]">None</span>}
                                                        </div>
                                                    </td>
                                                )}
                                                <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                                                    <div className="flex items-center justify-end gap-2">
                                                        {user.isInvitation ? (
                                                            <button
                                                                onClick={() => resendInviteMutation.mutate(user.id)}
                                                                disabled={resendInviteMutation.isPending}
                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 rounded-xl text-[12px] font-bold transition-all shadow-sm active:scale-95 disabled:opacity-50"
                                                                title="Resend Invitation (Reset 48-hour expiration)"
                                                            >
                                                                <RefreshCw className={cn("w-3.5 h-3.5", resendInviteMutation.isPending && "animate-spin")} />
                                                                Resend
                                                            </button>
                                                        ) : user.status === 'Inactive' ? (
                                                            canManageUsers && (
                                                                <button
                                                                    onClick={() => reactivateUserMutation.mutate(user.id)}
                                                                    disabled={reactivateUserMutation.isPending}
                                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-xl text-[12px] font-bold transition-all shadow-sm active:scale-95 disabled:opacity-50"
                                                                    title="Reactivate User"
                                                                >
                                                                    <Power className="w-3.5 h-3.5" />
                                                                    Reactivate
                                                                </button>
                                                            )
                                                        ) : (
                                                            canManageUsers && (
                                                                <button
                                                                    onClick={() => setUserForHandover(user)}
                                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 rounded-xl text-[12px] font-bold transition-all shadow-sm active:scale-95"
                                                                    title={`Handover tasks & invite replacement for ${user.name}`}
                                                                >
                                                                    <ArrowRightLeft className="w-3.5 h-3.5" />
                                                                    Replace
                                                                </button>
                                                            )
                                                        )}
                                                        <button 
                                                            onClick={() => setSelectedUser(user)}
                                                            className="p-2 hover:bg-muted rounded-lg text-gray-400 hover:text-gray-600 transition-colors"
                                                            title="Inspect / Edit details"
                                                        >
                                                            <MoreHorizontal className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="w-full h-full min-h-[500px] flex flex-col items-center justify-center p-20">
                        {teamsLoading ? (
                            <div className="animate-pulse flex flex-col items-center">
                                <div className="w-16 h-16 bg-muted rounded-full mb-4" />
                                <div className="h-6 w-48 bg-muted rounded mb-2" />
                            </div>
                        ) : filteredTeams.length === 0 ? (
                            <EmptyState
                                variant="generic"
                                title="No Teams"
                                description="You can begin by creating or importing teams."
                                size="lg"
                                action={
                                    <div className="flex gap-4">
                                        <button 
                                            onClick={() => setShowCreateTeamModal(true)}
                                            className="px-5 py-2 rounded-full text-[12px] font-bold text-white uppercase tracking-wide transition-all duration-300 active:scale-95 bg-gradient-to-r from-purple-500 to-pink-500 shadow-[0_4px_15px_rgba(236,72,153,0.4)] hover:shadow-[0_6px_20px_rgba(236,72,153,0.6)] hover:-translate-y-0.5"
                                        >
                                            Create Team
                                        </button>
                                        <button 
                                            onClick={() => setShowImportTeamsModal(true)}
                                            className="px-5 py-2 rounded-full text-[12px] font-bold text-white uppercase tracking-wide transition-all duration-300 active:scale-95 bg-gradient-to-r from-orange-400 to-rose-400 shadow-[0_4px_15px_rgba(251,146,60,0.4)] hover:shadow-[0_6px_20px_rgba(251,146,60,0.6)] hover:-translate-y-0.5"
                                        >
                                            Import Teams
                                        </button>
                                    </div>
                                }
                            />
                        ) : teamsViewMode === 'table' ? (
                            <div className="flex-1 w-full p-4 bg-gray-50/10">
                                <div className="bg-card rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                                    <div className="w-full overflow-x-auto custom-scrollbar">
                                        <table className="w-full text-left border-collapse whitespace-nowrap">
                                    <thead className="bg-primary text-white">
                                        <tr className="border-b border-primary/20 select-none">
                                            <th className="px-3 py-2.5 w-10 text-center cursor-default">
                                                <input type="checkbox" className="w-4 h-4 rounded border-white/40 bg-white/10 text-primary focus:ring-white/20 cursor-pointer accent-white" />
                                            </th>
                                            <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider cursor-default">Name</th>
                                            <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider cursor-default">Description</th>
                                            <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider cursor-default">Number of People</th>
                                            <th className="px-3 py-2.5 text-[11px] font-black text-white/95 uppercase tracking-wider cursor-default">Date Created</th>
                                            <th className="px-3 py-2.5 w-14 cursor-default"></th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50 bg-card">
                                        {filteredTeams.map((team: any) => (
                                            <tr 
                                                key={team.id} 
                                                onClick={() => setSelectedTeam(team)}
                                                className="hover:bg-[#F8FAFF] transition-all group cursor-pointer border-b border-gray-50"
                                            >
                                                <td className="px-3 py-2.5 text-center">
                                                    <input type="checkbox" className="w-4 h-4 rounded border-gray-300" onClick={(e) => e.stopPropagation()} />
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-8 h-8 rounded-lg bg-blue-50 text-primary flex items-center justify-center shrink-0">
                                                            <Users2 className="w-4 h-4" />
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-[13px] font-bold text-foreground group-hover:text-primary transition-colors tracking-tight">{team.name}</span>
                                                            {team.isActive === false && (
                                                                <span className="px-2 py-0.5 bg-muted text-muted-foreground rounded text-[10px] font-black uppercase">Inactive</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5 text-[13px] font-medium text-muted-foreground max-w-md truncate">
                                                    {team.description || "Mission-critical maintenance division."}
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-emerald-50 text-emerald-600 rounded-md text-[11px] font-bold uppercase tracking-tight">
                                                        {team._count?.users || 0} Personnel Deployed
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5 text-[13px] font-medium text-gray-500">
                                                    {new Date(team.createdAt).toLocaleDateString()}
                                                </td>
                                                <td className="px-3 py-2.5 text-right">
                                                    <button className="p-2 hover:bg-muted rounded-lg text-gray-400 opacity-0 group-hover:opacity-100 transition-all">
                                                        <MoreHorizontal className="w-5 h-5" />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="w-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 p-10 bg-gray-50/30">
                                {filteredTeams.map((team: any) => (
                                    <div 
                                        key={team.id} 
                                        onClick={() => setSelectedTeam(team)}
                                        className="bg-card p-8 rounded-[32px] border border-gray-100 shadow-sm hover:shadow-xl hover:shadow-primary/20 hover:-translate-y-1 transition-all group cursor-pointer relative overflow-hidden text-left"
                                    >
                                        <div className="absolute top-0 right-0 p-12 -mr-8 -mt-8 opacity-[0.02] pointer-events-none group-hover:opacity-[0.08] transition-opacity">
                                            <Users2 className="w-32 h-32 text-primary" />
                                        </div>
                                        <div className="flex flex-col gap-4 relative z-10">
                                            <h3 className="text-[20px] font-black text-foreground group-hover:text-primary transition-colors tracking-tight flex items-center gap-2">
                                                {team.name}
                                                {team.isActive === false && (
                                                    <span className="px-2 py-0.5 bg-muted text-muted-foreground rounded text-[10px] font-black uppercase">Inactive</span>
                                                )}
                                            </h3>
                                            <p className="text-[13px] text-muted-foreground font-medium leading-relaxed">
                                                {team.description || "Mission-critical maintenance division."}
                                            </p>
                                            <div className="flex items-center justify-between pt-4 border-t border-gray-50">
                                                <div className="flex -space-x-2">
                                                    <div className="w-8 h-8 rounded-full border-2 border-white bg-blue-100 text-primary flex items-center justify-center text-[10px] font-black">T</div>
                                                </div>
                                                <span className="text-[12px] font-black text-primary uppercase tracking-widest">{team._count?.users || 0} Members</span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Modals */}
            <InviteModal isOpen={showInviteModal} onClose={() => setShowInviteModal(false)} />
            <CreateTeamModal 
                isOpen={showCreateTeamModal} 
                onClose={() => {
                    setShowCreateTeamModal(false);
                    setTeamToEdit(null);
                }} 
                teamToEdit={teamToEdit}
            />
            <ImportTeamsModal isOpen={showImportTeamsModal} onClose={() => setShowImportTeamsModal(false)} />
            <ImportDataModal 
                isOpen={showImportDataModal} 
                onClose={() => setShowImportDataModal(false)} 
                defaultDataSet={activeTab === 'people' ? 'People' : 'Teams'}
                filteredUsers={filteredUsers}
            />

            <AnimatePresence>
                {selectedUser && (
                    <UserInspector
                        user={selectedUser}
                        onClose={() => setSelectedUser(null)}
                    />
                )}
            </AnimatePresence>

            <HandoverModal
                user={userForHandover}
                isOpen={!!userForHandover}
                onClose={() => setUserForHandover(null)}
            />

            <AnimatePresence>
                {selectedTeam && (
                    <TeamDetail 
                        team={selectedTeam} 
                        onClose={() => setSelectedTeam(null)} 
                        onEdit={(team) => {
                            setTeamToEdit(team);
                            setShowCreateTeamModal(true);
                            setSelectedTeam(null);
                        }}
                    />
                )}
            </AnimatePresence>
        </div>
    );
};
