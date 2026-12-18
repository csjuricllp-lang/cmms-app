import React, { useState, useEffect } from 'react';
import { LifeBuoy, Search, UserCheck, Key, ShieldAlert, AlertTriangle, Inbox, MessageSquare, CheckCircle, Send } from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import toast from 'react-hot-toast';
import { beginImpersonation } from '../impersonation';
import { errorMessage, orgStatusLabel } from '../format';

export const SupportPage = () => {
  const [activeTab, setActiveTab] = useState<'inbox' | 'diagnostics'>('inbox');
  
  // Diagnostics State
  const [searchQuery, setSearchQuery] = useState('');
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [resetLink, setResetLink] = useState<{ email: string; link: string } | null>(null);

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
      toast.error(errorMessage(err, 'Could not load tickets'));
    } finally {
      setLoadingTickets(false);
    }
  };

  const loadTicketDetails = async (ticketId: string) => {
    try {
      const res = await superAdminClient.get(`/support/tickets/${ticketId}`);
      setSelectedTicket(res.data);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not open the ticket'));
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
      toast.error(errorMessage(err, 'Could not send the reply'));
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
      toast.error(errorMessage(err, 'Could not resolve the ticket'));
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery || searchQuery.length < 2) return;

    try {
      setLoading(true);
      const res = await superAdminClient.get(`/support/users/search?q=${encodeURIComponent(searchQuery)}`);
      setUsers(res.data);
      if (res.data.length === 0) toast('No one matches that search.');
    } catch (err) {
      toast.error(errorMessage(err, 'Search failed'));
    } finally {
      setLoading(false);
    }
  };

  const handleImpersonate = async (user: any) => {
    const memberships: any[] = (user.organizations || []).filter((m: any) => m.organization);
    if (memberships.length === 0) {
      toast.error(`${user.name || user.email} does not belong to any company.`);
      return;
    }
    let membership = memberships[0];
    if (memberships.length > 1) {
      const list = memberships.map((m, i) => `${i + 1}. ${m.organization.name}`).join('\n');
      const pick = window.prompt(`${user.name || user.email} is in more than one company. Type the number of the one to open:\n${list}`, '1');
      if (pick === null) return;
      const idx = Number(pick) - 1;
      if (!memberships[idx]) return toast.error('That number is not in the list');
      membership = memberships[idx];
    }
    const reason = window.prompt(
      `You will see ${membership.organization.name} exactly as ${user.name || user.email} sees it, for up to 1 hour. This is logged.\n\nReason (at least 10 characters):`,
    );
    if (reason === null) return;
    if (reason.trim().length < 10) return toast.error('The reason must be at least 10 characters');
    try {
      const res = await superAdminClient.post(`/support/impersonate/${user.id}`, {
        organizationId: membership.organization.id,
        reason: reason.trim(),
      });
      await beginImpersonation(res.data, `${user.name || user.email} at ${membership.organization.name}`);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not start the session'));
    }
  };

  const handleResetPassword = async (user: any) => {
    if (!window.confirm(`Create a password reset link for ${user.email}? Their current password keeps working until they set a new one.`)) return;
    try {
      const res = await superAdminClient.post(`/support/reset-password/${user.id}`);
      if (res.data.emailSent) {
        setResetLink(null);
        toast.success(res.data.message);
      } else if (res.data.resetLink) {
        setResetLink({ email: user.email, link: res.data.resetLink });
        toast(res.data.message, { duration: 6000 });
      }
    } catch (err) {
      toast.error(errorMessage(err, 'Could not create a reset link'));
    }
  };

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div className="flex justify-between items-center shrink-0">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            <LifeBuoy className="h-5 w-5 text-indigo-600" />
            Support
          </h2>
          <p className="text-gray-500 mt-1 text-sm">Find a user, send a password reset, or see the app as they see it.</p>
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
            <Inbox size={18} /> Tickets
          </button>
          <button
            onClick={() => setActiveTab('diagnostics')}
            className={`whitespace-nowrap pb-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2 ${
              activeTab === 'diagnostics'
                ? 'border-indigo-500 text-indigo-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            <Search size={18} /> Find a user
          </button>
        </nav>
      </div>

      {activeTab === 'diagnostics' && (
        <div className="space-y-6">
          <div className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded-r-md flex gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0" />
            <div className="text-sm text-amber-700">
              Every view-as session is logged with your reason and shown in the Security Center. Get the customer's permission before you look at their data.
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
                  placeholder="Name or email"
                  className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-indigo-500 sm:text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loading || searchQuery.length < 2}
                className="px-6 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
              >
                {loading ? 'Searching…' : 'Search'}
              </button>
            </form>
          </div>

          {resetLink && (
            <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 space-y-2">
              <p className="text-sm text-indigo-900">
                Email is not working right now. Send this link to <span className="font-medium">{resetLink.email}</span> yourself. It works for 1 hour.
              </p>
              <div className="flex gap-2">
                <input readOnly value={resetLink.link} onFocus={(e) => e.target.select()} className="flex-1 min-w-0 px-3 py-2 border border-indigo-200 rounded-md text-sm bg-white" />
                <button
                  onClick={() => navigator.clipboard.writeText(resetLink.link).then(() => toast.success('Link copied'))}
                  className="px-3 py-2 bg-white border border-gray-300 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-50"
                >
                  Copy
                </button>
              </div>
            </div>
          )}

          {users.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col">
              <div className="px-5 py-3 border-b border-gray-200 bg-gray-50 rounded-t-xl">
                <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                  <UserCheck size={16} className="text-gray-500" />
                  {users.length} {users.length === 1 ? 'person' : 'people'} found
                </h3>
              </div>
              <ul className="divide-y divide-gray-200">
                {users.map((user) => {
                  const memberships: any[] = user.organizations || [];
                  const locked = user.lockedUntil && new Date(user.lockedUntil) > new Date();
                  return (
                    <li key={user.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-900 truncate">{user.name || user.email}</span>
                          {locked ? (
                            <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-red-100 text-red-800">Locked</span>
                          ) : user.isActive ? (
                            <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-green-100 text-green-800">Active</span>
                          ) : (
                            <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-800">Suspended</span>
                          )}
                        </div>
                        <div className="text-xs text-gray-500 truncate">{user.email}</div>
                        <div className="text-xs text-gray-500 mt-1">
                          {memberships.length === 0
                            ? 'Not in any company'
                            : memberships.map((m: any) => `${m.organization?.name}${m.role?.name ? ` (${m.role.name})` : ''}${m.organization?.status && m.organization.status !== 'ACTIVE' ? `, ${orgStatusLabel(m.organization.status).toLowerCase()}` : ''}`).join(' · ')}
                        </div>
                      </div>
                      <div className="flex gap-4 text-sm font-medium shrink-0">
                        <button onClick={() => handleResetPassword(user)} className="text-gray-600 hover:text-indigo-600 inline-flex items-center gap-1">
                          <Key size={16} /> Reset password
                        </button>
                        <button onClick={() => handleImpersonate(user)} disabled={memberships.length === 0} className="text-red-600 hover:text-red-900 inline-flex items-center gap-1 disabled:opacity-40">
                          <ShieldAlert size={16} /> View as user
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {activeTab === 'inbox' && (
        <div className="flex-1 flex flex-col lg:flex-row gap-6 lg:min-h-[600px] lg:max-h-[800px]">
          {/* Ticket List (Left Pane) */}
          <div className="lg:w-1/3 max-h-80 lg:max-h-none flex flex-col bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-gray-200 bg-gray-50">
              <h3 className="font-semibold text-gray-900 flex items-center gap-2"><Inbox size={18} /> Tickets</h3>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {loadingTickets ? (
                <div className="p-4 text-center text-gray-500">Loading tickets...</div>
              ) : tickets.length === 0 ? (
                <div className="p-4 text-center text-gray-500">No tickets yet.</div>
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
                    <div className="text-xs text-gray-500 truncate">{ticket.organization?.name} · {ticket.creator?.name || ticket.creator?.email}</div>
                    <div className="text-xs text-gray-400 mt-1">{ticket._count?.messages ?? 0} messages · {new Date(ticket.updatedAt).toLocaleDateString('en-IN')}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Chat Interface (Right Pane) */}
          <div className="flex-1 min-h-[400px] flex flex-col bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            {selectedTicket ? (
              <>
                <div className="p-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
                  <div>
                    <h3 className="font-semibold text-base text-gray-900">{selectedTicket.subject}</h3>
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
