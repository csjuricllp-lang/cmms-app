import React, { useState, useEffect } from 'react';
import { LifeBuoy, Search, UserCheck, Key, ShieldAlert, AlertTriangle, Inbox, MessageSquare, CheckCircle, Send } from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import toast from 'react-hot-toast';

export const SupportPage = () => {
  const [activeTab, setActiveTab] = useState<'inbox' | 'diagnostics'>('inbox');
  
  // Diagnostics State
  const [searchQuery, setSearchQuery] = useState('');
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Inbox State
  const [tickets, setTickets] = useState<any[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<any>(null);
  const [replyContent, setReplyContent] = useState('');
  const [loadingTickets, setLoadingTickets] = useState(false);

  useEffect(() => {
    if (activeTab === 'inbox') {
      fetchTickets();
    }
  }, [activeTab]);

  const fetchTickets = async () => {
    try {
      setLoadingTickets(true);
      const res = await superAdminClient.get('/support/tickets');
      setTickets(res.data);
    } catch (err) {
      toast.error('Failed to load tickets');
    } finally {
      setLoadingTickets(false);
    }
  };

  const loadTicketDetails = async (ticketId: string) => {
    try {
      const res = await superAdminClient.get(`/support/tickets/${ticketId}`);
      setSelectedTicket(res.data);
    } catch (err) {
      toast.error('Failed to load ticket details');
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyContent.trim() || !selectedTicket) return;

    try {
      await superAdminClient.post(`/support/tickets/${selectedTicket.id}/reply`, { content: replyContent });
      setReplyContent('');
      toast.success('Reply sent');
      loadTicketDetails(selectedTicket.id); // refresh chat
      fetchTickets(); // refresh list to update counts/status
    } catch (err) {
      toast.error('Failed to send reply');
    }
  };

  const handleResolve = async () => {
    if (!selectedTicket) return;
    if (!window.confirm('Mark this ticket as resolved?')) return;

    try {
      await superAdminClient.post(`/support/tickets/${selectedTicket.id}/resolve`);
      toast.success('Ticket resolved');
      setSelectedTicket(null);
      fetchTickets();
    } catch (err) {
      toast.error('Failed to resolve ticket');
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery || searchQuery.length < 2) return;

    try {
      setLoading(true);
      const res = await superAdminClient.get(`/support/users/search?q=${encodeURIComponent(searchQuery)}`);
      setUsers(res.data);
      if (res.data.length === 0) toast('No users found matching that query.');
    } catch (err) {
      toast.error('Search failed');
    } finally {
      setLoading(false);
    }
  };

  const handleImpersonate = async (targetUserId: string, targetName: string) => {
    if (!window.confirm(`WARNING: You are about to initiate an impersonation session as ${targetName}. This action grants you full access to their organization's data and is strictly audited. Proceed?`)) {
      return;
    }
    try {
      const res = await superAdminClient.post(`/support/impersonate/${targetUserId}`);
      const { access_token, refresh_token } = res.data;
      localStorage.setItem('superAdmin_token', localStorage.getItem('token') || '');
      localStorage.setItem('token', access_token);
      localStorage.setItem('refresh_token', refresh_token);
      toast.success(`Impersonation started. Reloading app...`);
      setTimeout(() => { window.location.href = '/dashboard'; }, 1000);
    } catch (err) {
      toast.error('Impersonation failed');
    }
  };

  const handleResetPassword = async (targetUserId: string) => {
    if (!window.confirm('Send a password reset email to this user?')) return;
    try {
      const res = await superAdminClient.post(`/support/reset-password/${targetUserId}`);
      toast.success(res.data.message || 'Password reset triggered');
    } catch (err) {
      toast.error('Failed to trigger password reset');
    }
  };

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div className="flex justify-between items-center shrink-0">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <LifeBuoy className="h-6 w-6 text-indigo-600" />
            Support Access Gateway
          </h2>
          <p className="text-gray-500 mt-1 text-sm">Customer diagnostics and Tier 2 impersonation tools.</p>
        </div>
      </div>

      <div className="border-b border-gray-200 shrink-0">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setActiveTab('inbox')}
            className={`whitespace-nowrap pb-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2 ${
              activeTab === 'inbox'
                ? 'border-indigo-500 text-indigo-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            <Inbox size={18} /> Ticketing Inbox
          </button>
          <button
            onClick={() => setActiveTab('diagnostics')}
            className={`whitespace-nowrap pb-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2 ${
              activeTab === 'diagnostics'
                ? 'border-indigo-500 text-indigo-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            <Search size={18} /> User Diagnostics
          </button>
        </nav>
      </div>

      {activeTab === 'diagnostics' && (
        <div className="space-y-6">
          <div className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded-r-md flex gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0" />
            <div className="text-sm text-amber-700">
              <strong>Strictly Audited Environment.</strong> Any impersonation session initiated from this gateway is permanently logged and visible in the Security Center. Ensure you have documented customer consent before accessing their data.
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
            <form onSubmit={handleSearch} className="flex gap-3 max-w-2xl">
              <div className="relative flex-1">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Search className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search users by Name or Email..."
                  className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-indigo-500 sm:text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loading || searchQuery.length < 2}
                className="px-6 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
              >
                {loading ? 'Searching...' : 'Search Diagnostics'}
              </button>
            </form>
          </div>

          {users.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col">
              <div className="p-5 border-b border-gray-200 bg-gray-50 rounded-t-xl">
                <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <UserCheck size={18} className="text-gray-500" />
                  Diagnostics Results ({users.length})
                </h3>
              </div>
              <div className="p-0 overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tenant / Role</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {users.map((user) => {
                      const membership = user.organizations?.[0];
                      return (
                        <tr key={user.id} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm font-medium text-gray-900">{user.name}</div>
                            <div className="text-xs text-gray-500">{user.email}</div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm text-gray-900">{membership?.organization?.name || 'No Org'}</div>
                            <div className="text-xs text-gray-500">{membership?.role?.name || 'No Role'}</div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {user.lockedUntil && new Date(user.lockedUntil) > new Date() ? (
                              <span className="px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">Locked</span>
                            ) : user.isActive ? (
                              <span className="px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">Active</span>
                            ) : (
                              <span className="px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-gray-100 text-gray-800">Inactive</span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-3">
                            <button onClick={() => handleResetPassword(user.id)} className="text-gray-600 hover:text-indigo-600 inline-flex items-center gap-1">
                              <Key size={16} /> Reset
                            </button>
                            <button onClick={() => handleImpersonate(user.id, user.name)} className="text-red-600 hover:text-red-900 inline-flex items-center gap-1">
                              <ShieldAlert size={16} /> Impersonate
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'inbox' && (
        <div className="flex-1 flex gap-6 min-h-[600px] max-h-[800px]">
          {/* Ticket List (Left Pane) */}
          <div className="w-1/3 flex flex-col bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-gray-200 bg-gray-50">
              <h3 className="font-semibold text-gray-900 flex items-center gap-2"><Inbox size={18} /> Open Tickets</h3>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {loadingTickets ? (
                <div className="p-4 text-center text-gray-500">Loading tickets...</div>
              ) : tickets.length === 0 ? (
                <div className="p-4 text-center text-gray-500">No tickets found.</div>
              ) : (
                tickets.map(ticket => (
                  <div
                    key={ticket.id}
                    onClick={() => loadTicketDetails(ticket.id)}
                    className={`p-3 rounded-lg cursor-pointer border ${selectedTicket?.id === ticket.id ? 'bg-indigo-50 border-indigo-200' : 'border-transparent hover:bg-gray-50'}`}
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-medium text-gray-900 truncate pr-2">{ticket.subject}</span>
                      {ticket.status === 'OPEN' && <span className="bg-green-100 text-green-800 text-xs px-2 py-0.5 rounded-full font-medium">New</span>}
                      {ticket.status === 'IN_PROGRESS' && <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full font-medium">Active</span>}
                      {ticket.status === 'RESOLVED' && <span className="bg-gray-100 text-gray-800 text-xs px-2 py-0.5 rounded-full font-medium">Closed</span>}
                    </div>
                    <div className="text-xs text-gray-500">{ticket.organization.name} ? {ticket.creator.name}</div>
                    <div className="text-xs text-gray-400 mt-1">{ticket._count.messages} messages ? {new Date(ticket.updatedAt).toLocaleDateString()}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Chat Interface (Right Pane) */}
          <div className="flex-1 flex flex-col bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            {selectedTicket ? (
              <>
                <div className="p-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
                  <div>
                    <h3 className="font-bold text-lg text-gray-900">{selectedTicket.subject}</h3>
                    <p className="text-sm text-gray-500">From: {selectedTicket.creator.name} ({selectedTicket.organization.name})</p>
                  </div>
                  {selectedTicket.status !== 'RESOLVED' && (
                    <button onClick={handleResolve} className="px-4 py-2 bg-green-50 text-green-700 hover:bg-green-100 border border-green-200 rounded-md text-sm font-medium flex items-center gap-2">
                      <CheckCircle size={16} /> Resolve
                    </button>
                  )}
                </div>
                
                <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-gray-50/50">
                  {selectedTicket.messages.map((msg: any) => (
                    <div key={msg.id} className={`flex flex-col ${msg.isFromSupport ? 'items-end' : 'items-start'}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-medium text-gray-500">{msg.isFromSupport ? msg.sender.name : selectedTicket.creator.name}</span>
                        <span className="text-xs text-gray-400">{new Date(msg.createdAt).toLocaleTimeString()}</span>
                      </div>
                      <div className={`px-4 py-3 rounded-2xl max-w-[80%] whitespace-pre-wrap ${msg.isFromSupport ? 'bg-indigo-600 text-white rounded-tr-none shadow-sm' : 'bg-white border border-gray-200 text-gray-800 rounded-tl-none shadow-sm'}`}>
                        {msg.content}
                      </div>
                    </div>
                  ))}
                </div>

                {selectedTicket.status !== 'RESOLVED' ? (
                  <div className="p-4 border-t border-gray-200 bg-white">
                    <form onSubmit={handleReply} className="flex gap-3">
                      <textarea
                        value={replyContent}
                        onChange={(e) => setReplyContent(e.target.value)}
                        placeholder="Type your reply here..."
                        className="flex-1 resize-none border border-gray-300 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                        rows={3}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleReply(e);
                          }
                        }}
                      />
                      <button
                        type="submit"
                        disabled={!replyContent.trim()}
                        className="self-end p-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                      >
                        <Send size={20} />
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="p-4 border-t border-gray-200 bg-gray-50 text-center text-gray-500 flex items-center justify-center gap-2">
                    <CheckCircle size={18} className="text-green-500" /> This ticket has been resolved.
                  </div>
                )}
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-gray-400">
                <MessageSquare size={48} className="mb-4 text-gray-300" />
                <p>Select a ticket to view the conversation</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
