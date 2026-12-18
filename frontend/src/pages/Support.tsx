import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LifeBuoy, Plus, Send, ArrowLeft, MessageSquare } from 'lucide-react';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { TONES, outlineButton, primaryButton } from '../lib/detailPage';

type Ticket = {
    id: string;
    subject: string;
    status: string;
    priority: string;
    createdAt: string;
    updatedAt: string;
    _count?: { messages: number };
    messages?: { id?: string; content?: string; isFromSupport: boolean; createdAt: string; sender?: { name?: string | null } }[];
};

const STATUS: Record<string, { label: string; tone: string }> = {
    OPEN: { label: 'Waiting for support', tone: TONES.info },
    IN_PROGRESS: { label: 'Support replied', tone: TONES.warn },
    RESOLVED: { label: 'Resolved', tone: TONES.good },
};

const errorText = (err: any, fallback: string) => {
    const m = err?.response?.data?.message;
    return Array.isArray(m) ? m.join('. ') : typeof m === 'string' && m ? m : fallback;
};

const inputClass = 'w-full px-3 py-2 bg-card border border-border rounded-md text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30';

export const SupportPage = () => {
    const [params, setParams] = useSearchParams();
    const selectedId = params.get('ticket');
    const creating = params.get('new') === '1';

    const [tickets, setTickets] = useState<Ticket[]>([]);
    const [loading, setLoading] = useState(true);
    const [ticket, setTicket] = useState<Ticket | null>(null);
    const [reply, setReply] = useState('');
    const [sending, setSending] = useState(false);

    const [subject, setSubject] = useState('');
    const [message, setMessage] = useState('');
    const [priority, setPriority] = useState('MEDIUM');

    const loadList = async () => {
        try {
            const res = await api.get('/support-tickets');
            setTickets(res.data || []);
        } catch (err) {
            toast.error(errorText(err, 'Could not load your tickets'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadList();
    }, []);

    useEffect(() => {
        if (!selectedId) {
            setTicket(null);
            return;
        }
        api.get(`/support-tickets/${selectedId}`)
            .then(res => setTicket(res.data))
            .catch(err => {
                toast.error(errorText(err, 'Could not open the ticket'));
                setParams({});
            });
    }, [selectedId]);

    const open = (id: string) => setParams({ ticket: id });

    const submitTicket = async (e: React.FormEvent) => {
        e.preventDefault();
        if (subject.trim().length < 3) return toast.error('Write a short subject');
        if (!message.trim()) return toast.error('Describe the problem');
        setSending(true);
        try {
            const res = await api.post('/support-tickets', { subject: subject.trim(), message: message.trim(), priority });
            toast.success('Ticket sent. We will reply here.');
            setSubject('');
            setMessage('');
            setPriority('MEDIUM');
            await loadList();
            open(res.data.id);
        } catch (err) {
            toast.error(errorText(err, 'Could not send the ticket'));
        } finally {
            setSending(false);
        }
    };

    const sendReply = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!ticket || !reply.trim()) return;
        setSending(true);
        try {
            const res = await api.post(`/support-tickets/${ticket.id}/reply`, { content: reply.trim() });
            setTicket(res.data);
            setReply('');
            loadList();
        } catch (err) {
            toast.error(errorText(err, 'Could not send the reply'));
        } finally {
            setSending(false);
        }
    };

    const showDetail = creating || !!selectedId;

    return (
        <div className="p-4 md:p-6 space-y-4 max-w-6xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-base font-semibold text-foreground flex items-center gap-2">
                        <LifeBuoy className="w-4 h-4 text-primary" /> Help and support
                    </h1>
                    <p className="text-[12px] text-muted-foreground mt-0.5">
                        Report a problem or ask a question. Our team replies here and you get a notification.
                    </p>
                </div>
                <button onClick={() => setParams({ new: '1' })} className={cn(primaryButton, 'flex items-center gap-1.5')}>
                    <Plus className="w-4 h-4" /> New ticket
                </button>
            </div>

            <div className="flex flex-col lg:flex-row gap-4 lg:h-[calc(100vh-12rem)] lg:min-h-[480px]">
                {/* Ticket list */}
                <div className={cn('lg:w-80 shrink-0 bg-card border border-border rounded-lg flex flex-col overflow-hidden', showDetail && 'hidden lg:flex')}>
                    <div className="px-4 py-3 border-b border-border text-[13px] font-semibold text-foreground">Your tickets</div>
                    <div className="flex-1 overflow-y-auto">
                        {loading ? (
                            <p className="p-4 text-[13px] text-muted-foreground">Loading…</p>
                        ) : tickets.length === 0 ? (
                            <p className="p-4 text-[13px] text-muted-foreground">You have not opened any tickets yet.</p>
                        ) : (
                            tickets.map(t => {
                                const st = STATUS[t.status] || STATUS.OPEN;
                                return (
                                    <button
                                        key={t.id}
                                        onClick={() => open(t.id)}
                                        className={cn(
                                            'w-full text-left px-4 py-3 border-b border-border last:border-b-0 hover:bg-muted/50',
                                            selectedId === t.id && 'bg-primary/5',
                                        )}
                                    >
                                        <div className="text-[13px] font-medium text-foreground truncate">{t.subject}</div>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className={cn('px-2 py-0.5 rounded-full border text-[11px] font-medium', st.tone)}>{st.label}</span>
                                            <span className="text-[11px] text-muted-foreground">{format(new Date(t.updatedAt), 'd MMM yyyy')}</span>
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Detail / new ticket */}
                <div className={cn('flex-1 min-w-0 bg-card border border-border rounded-lg flex flex-col overflow-hidden', !showDetail && 'hidden lg:flex')}>
                    {creating ? (
                        <form onSubmit={submitTicket} className="p-5 space-y-4 overflow-y-auto">
                            <button type="button" onClick={() => setParams({})} className="lg:hidden flex items-center gap-1 text-[13px] text-muted-foreground">
                                <ArrowLeft className="w-4 h-4" /> Back
                            </button>
                            <h2 className="text-[15px] font-semibold text-foreground">New ticket</h2>
                            <div>
                                <label className="block text-[12px] font-medium text-foreground mb-1">Subject</label>
                                <input value={subject} onChange={e => setSubject(e.target.value)} maxLength={150} className={inputClass} placeholder="e.g. Cannot add a new asset" />
                            </div>
                            <div>
                                <label className="block text-[12px] font-medium text-foreground mb-1">How urgent is it?</label>
                                <select value={priority} onChange={e => setPriority(e.target.value)} className={inputClass}>
                                    <option value="LOW">Low: a question or small issue</option>
                                    <option value="MEDIUM">Normal: something is not working</option>
                                    <option value="HIGH">High: work is blocked</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-[12px] font-medium text-foreground mb-1">What happened?</label>
                                <textarea value={message} onChange={e => setMessage(e.target.value)} rows={7} maxLength={5000} className={inputClass} placeholder="What you were doing, what you expected, and what happened instead." />
                            </div>
                            <div className="flex gap-2 justify-end">
                                <button type="button" onClick={() => setParams({})} className={outlineButton}>Cancel</button>
                                <button type="submit" disabled={sending} className={cn(primaryButton, 'disabled:opacity-60')}>
                                    {sending ? 'Sending…' : 'Send ticket'}
                                </button>
                            </div>
                        </form>
                    ) : ticket ? (
                        <>
                            <div className="px-5 py-3 border-b border-border">
                                <button onClick={() => setParams({})} className="lg:hidden flex items-center gap-1 text-[13px] text-muted-foreground mb-2">
                                    <ArrowLeft className="w-4 h-4" /> All tickets
                                </button>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-[15px] font-semibold text-foreground min-w-0 break-words">{ticket.subject}</h2>
                                    <span className={cn('px-2 py-0.5 rounded-full border text-[11px] font-medium', (STATUS[ticket.status] || STATUS.OPEN).tone)}>
                                        {(STATUS[ticket.status] || STATUS.OPEN).label}
                                    </span>
                                </div>
                                <p className="text-[12px] text-muted-foreground mt-0.5">Opened {format(new Date(ticket.createdAt), 'd MMM yyyy, h:mm a')}</p>
                            </div>
                            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-muted/20 min-h-[240px]">
                                {(ticket.messages || []).map((m, i) => (
                                    <div key={m.id || i} className={cn('flex flex-col', m.isFromSupport ? 'items-start' : 'items-end')}>
                                        <span className="text-[11px] text-muted-foreground mb-1">
                                            {m.isFromSupport ? 'Support team' : 'You'} · {format(new Date(m.createdAt), 'd MMM, h:mm a')}
                                        </span>
                                        <div className={cn(
                                            'px-4 py-2.5 rounded-lg max-w-[85%] text-[13px] whitespace-pre-wrap break-words',
                                            m.isFromSupport ? 'bg-card border border-border text-foreground' : 'bg-primary text-white',
                                        )}>
                                            {m.content}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <form onSubmit={sendReply} className="p-4 border-t border-border flex gap-2">
                                <textarea
                                    value={reply}
                                    onChange={e => setReply(e.target.value)}
                                    rows={2}
                                    maxLength={5000}
                                    className={cn(inputClass, 'resize-none flex-1')}
                                    placeholder={ticket.status === 'RESOLVED' ? 'Still a problem? Reply to reopen the ticket.' : 'Write a reply'}
                                />
                                <button type="submit" disabled={sending || !reply.trim()} className={cn(primaryButton, 'self-end flex items-center gap-1.5 disabled:opacity-60')}>
                                    <Send className="w-4 h-4" /> Send
                                </button>
                            </form>
                        </>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-muted-foreground">
                            <MessageSquare className="w-8 h-8 mb-3 opacity-40" />
                            <p className="text-[13px]">Pick a ticket, or open a new one.</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
