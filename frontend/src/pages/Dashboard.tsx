import { useDashboardStats, useLocations, useAuditLogs, usePurchaseOrders } from '../hooks/useData';
import { useWorkOrders } from '../hooks/useWorkOrders';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import {
    Activity,
    AlertCircle,
    Clock,
    TrendingUp,
    ShieldCheck,
    FileDown,
    MapPin,
    Boxes,
    ChevronRight,
    Plus,
    Search,
    CircleCheck,
    BarChart,
    Gauge,
    IndianRupee,
    type LucideIcon,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { describeActivity } from '../lib/activity';
import { CreateWorkOrderModal } from '../components/CreateWorkOrderModal';
import { useState, type ReactNode } from 'react';

/*
 * Layout: on wide screens (xl) the dashboard fills exactly the visible area and
 * every list scrolls inside its own panel, so nothing is cut off and the page
 * itself never scrolls. Smaller screens stack the panels and scroll normally.
 * All panels share the Panel component below so they look the same.
 */

type Tone = 'red' | 'violet' | 'rose' | 'amber' | 'emerald' | 'cyan' | 'primary';

const TONE_CHIP: Record<Tone, string> = {
    red: 'bg-red-500/10 text-red-600 dark:text-red-400',
    violet: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
    rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    cyan: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
    primary: 'bg-primary/10 text-primary',
};

const TONE_BAR: Record<Tone, string> = {
    red: 'bg-red-500',
    violet: 'bg-violet-500',
    rose: 'bg-rose-500',
    amber: 'bg-amber-500',
    emerald: 'bg-emerald-500',
    cyan: 'bg-cyan-500',
    primary: 'bg-primary',
};

const STATUS_TONE: Record<string, Tone> = {
    OPEN: 'primary',
    IN_PROGRESS: 'amber',
    ON_HOLD: 'violet',
    COMPLETED: 'emerald',
    CLOSED: 'cyan',
    CANCELLED: 'rose',
};

const formatStatus = (status: string) =>
    status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, ' ');

const formatRupees = (value?: number) => `₹${Number(value || 0).toLocaleString('en-IN')}`;

const matches = (search: string, ...values: (string | undefined)[]) =>
    !search || values.some(v => v?.toLowerCase().includes(search.toLowerCase()));

interface PanelProps {
    title: string;
    icon: LucideIcon;
    tone: Tone;
    action?: { label: string; onClick: () => void };
    footer?: ReactNode;
    className?: string;
    bodyClassName?: string;
    children: ReactNode;
}

/** The one card style used by every dashboard section. */
const Panel = ({ title, icon: Icon, tone, action, footer, className, bodyClassName, children }: PanelProps) => (
    <section className={cn('flex flex-col min-h-0 rounded-xl border border-border bg-card shadow-sm', className)}>
        <header className="flex items-center justify-between gap-2 px-4 h-11 border-b border-border shrink-0">
            <div className="flex items-center gap-2 min-w-0">
                <span className={cn('w-6 h-6 rounded-md flex items-center justify-center shrink-0', TONE_CHIP[tone])}>
                    <Icon className="w-3.5 h-3.5" />
                </span>
                <h3 className="text-sm font-semibold text-foreground truncate">{title}</h3>
            </div>
            {action && (
                <button
                    type="button"
                    onClick={action.onClick}
                    className="flex items-center gap-0.5 text-xs font-medium text-primary hover:underline shrink-0"
                >
                    {action.label}
                    <ChevronRight className="w-3.5 h-3.5" />
                </button>
            )}
        </header>
        <div className={cn('flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3', bodyClassName)}>{children}</div>
        {footer && <div className="px-3 pb-3 shrink-0">{footer}</div>}
    </section>
);

const EmptyState = ({ icon: Icon, text }: { icon: LucideIcon; text: string }) => (
    <div className="h-full min-h-10 flex flex-col items-center justify-center gap-1.5 text-muted-foreground">
        <Icon className="w-5 h-5 opacity-40" />
        <p className="text-xs">{text}</p>
    </div>
);

const FooterButton = ({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) => (
    <button
        type="button"
        onClick={onClick}
        className="w-full h-9 rounded-lg border border-border bg-muted/40 hover:bg-muted text-xs font-semibold text-foreground flex items-center justify-center gap-2 transition-colors"
    >
        <Icon className="w-3.5 h-3.5" />
        {label}
    </button>
);

export const Dashboard = () => {
    const navigate = useNavigate();
    const [isCreateWoModalOpen, setIsCreateWoModalOpen] = useState(false);
    const [globalSearch, setGlobalSearch] = useState('');

    const userJson = localStorage.getItem('user');
    const user = userJson ? JSON.parse(userJson) : null;
    let userRole = (user?.roleName || '').toUpperCase();
    if (!userRole && user?.organizations?.[0]?.role) {
        userRole = user.organizations[0].role.toUpperCase();
    }

    const isManager = ['OWNER', 'ADMINISTRATOR', 'MANAGER', 'ADMIN', 'MISSION SPECIALIST', 'MAINTENANCE MANAGER', 'MANAGEMENT'].includes(userRole);
    const isActualManager = ['OWNER', 'ADMINISTRATOR', 'MANAGER', 'ADMIN', 'MAINTENANCE MANAGER'].includes(userRole);

    const { data: stats, isLoading: statsLoading } = useDashboardStats();
    const { data: locations, isLoading: locationsLoading } = useLocations();
    const { data: activity } = useAuditLogs();
    // Keeps technicians' assigned open work warm in the cache for the work order pages.
    useWorkOrders({
        assignedToId: !isManager ? user?.userOrgId : undefined,
        status: !isManager ? 'OPEN' : undefined,
    });
    const { data: pendingPOs, isLoading: pendingPOsLoading } = usePurchaseOrders();

    const handleGenerateReport = async () => {
        try {
            const response = await api.get('/analytics/reliability-report/pdf', { responseType: 'blob' });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `Operation_Audit_${new Date().toISOString().split('T')[0]}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (error) {
            console.error('Report Engine Error:', error);
        }
    };

    const overview = stats?.data?.overview || {
        totalWorkOrders: 0,
        totalRequests: 0,
        mttrHours: '0.00',
        pmComplianceRate: 0,
        assetAvailability: 0,
        totalStockValue: 0,
        totalCosts: 0,
        lotoComplianceRate: 0,
    };
    const statusMap: { status: string; _count: number }[] = stats?.data?.workOrderStatus || [];
    const countOf = (status: string) => statusMap.find(s => s.status === status)?._count || 0;

    const displayStats: { label: string; value: string | number; trend: string; icon: LucideIcon; tone: Tone; path: string }[] = isManager
        ? [
              { label: 'Work orders', value: overview.totalWorkOrders, trend: overview.trends?.workOrders || '+0%', icon: Activity, tone: 'red', path: '/work-orders' },
              { label: 'Mean time to repair', value: `${overview.mttrHours}h`, trend: overview.trends?.mttr || '0%', icon: Clock, tone: 'violet', path: '/analytics' },
              { label: 'LOTO compliance', value: `${overview.lotoComplianceRate}%`, trend: overview.trends?.loto || 'Secure', icon: ShieldCheck, tone: 'rose', path: '/checklists' },
              { label: 'PM compliance', value: `${overview.pmComplianceRate}%`, trend: overview.trends?.pm || '+0%', icon: TrendingUp, tone: 'amber', path: '/pm' },
              { label: 'Mean wait time', value: `${overview.mwtHours || 0}h`, trend: overview.trends?.mwt || '0%', icon: Clock, tone: 'emerald', path: '/analytics' },
          ]
        : [
              { label: 'Completed', value: countOf('COMPLETED'), trend: 'Done', icon: CircleCheck, tone: 'emerald', path: '/work-orders?status=COMPLETED' },
              { label: 'All work orders', value: overview.totalWorkOrders || 0, trend: 'All', icon: Clock, tone: 'violet', path: '/work-orders' },
              { label: 'Open work orders', value: countOf('OPEN') + countOf('IN_PROGRESS'), trend: 'Priority', icon: Activity, tone: 'red', path: '/work-orders' },
              { label: 'Requests', value: overview.totalRequests || 0, trend: 'New', icon: AlertCircle, tone: 'rose', path: '/requests' },
              {
                  label: 'Schedule compliance',
                  value: `${stats?.data?.complianceMetrics?.scheduleCompliance || 0}%`,
                  trend: stats?.data?.complianceMetrics?.summary?.total > 0 ? 'On Time' : 'No SLA',
                  icon: BarChart,
                  tone: 'amber',
                  path: '/performance',
              },
              { label: 'Average wait time', value: `${overview.mwtHours || 0}h`, trend: 'Assigned', icon: Clock, tone: 'cyan', path: '/work-orders' },
          ];

    const visibleLocations = (locations || []).filter((loc: any) => matches(globalSearch, loc.name, loc.type));
    const openPOs = (pendingPOs || []).filter(
        (po: any) =>
            (po.status === 'PENDING_APPROVAL' || po.status === 'DRAFT') &&
            matches(globalSearch, po.number, po.vendor?.name),
    );
    const activityItems = (activity?.pages?.flatMap((p: any) => p.items) || []).filter((log: any) =>
        matches(globalSearch, log.action, log.user?.name, log.model, describeActivity(log).action, describeActivity(log).subject ?? undefined),
    );
    const topAssetsByCost: any[] = stats?.data?.topAssetsByCost || [];
    const totalForBar = overview.totalWorkOrders || statusMap.reduce((sum, s) => sum + s._count, 0) || 1;

    return (
        <div className="flex flex-col gap-3 p-4 xl:p-5 xl:flex-1 xl:h-full xl:min-h-0 xl:overflow-hidden">
            {/* Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <h1 className="text-base font-semibold text-foreground">Overview</h1>
                <div className="flex items-center gap-2">
                    <div className="relative flex-1 sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Search sites, orders, activity..."
                            value={globalSearch}
                            onChange={e => setGlobalSearch(e.target.value)}
                            className="w-full h-9 rounded-lg border border-border bg-card pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={() => setIsCreateWoModalOpen(true)}
                        className="flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:brightness-110 transition whitespace-nowrap"
                    >
                        <Plus className="w-4 h-4" /> Create Work Order
                    </button>
                </div>
            </div>

            <CreateWorkOrderModal isOpen={isCreateWoModalOpen} onClose={() => setIsCreateWoModalOpen(false)} />

            {/* Key figures */}
            <div className={cn('grid grid-cols-2 sm:grid-cols-3 gap-3 shrink-0', displayStats.length === 6 ? 'xl:grid-cols-6' : 'xl:grid-cols-5')}>
                {displayStats.map(stat => (
                    <button
                        key={stat.label}
                        type="button"
                        onClick={() => navigate(stat.path)}
                        className="group relative overflow-hidden text-left rounded-xl border border-border bg-card shadow-sm p-3 hover:border-primary/40 hover:shadow-md transition-all"
                    >
                        <span className={cn('absolute inset-x-0 top-0 h-1', TONE_BAR[stat.tone])} />
                        <div className="flex items-center justify-between gap-2">
                            <span className={cn('w-8 h-8 rounded-lg flex items-center justify-center', TONE_CHIP[stat.tone])}>
                                <stat.icon className="w-4 h-4" />
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                                {stat.trend}
                            </span>
                        </div>
                        <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-foreground truncate">
                            {statsLoading ? '…' : stat.value}
                        </p>
                        <p className="text-xs font-medium text-muted-foreground truncate">{stat.label}</p>
                    </button>
                ))}
            </div>

            {/* Panels */}
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-12 gap-3 xl:flex-1 xl:min-h-0">
                {/* Sites and workload */}
                <div className="flex flex-col gap-3 min-h-0 xl:col-span-6">
                    <Panel
                        title="Locations"
                        icon={MapPin}
                        tone="primary"
                        action={{ label: 'View all', onClick: () => navigate('/assets') }}
                        className="xl:flex-1 max-h-[26rem] xl:max-h-none"
                    >
                        {locationsLoading ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-2">
                                {[1, 2, 3].map(i => <div key={i} className="h-14 rounded-lg bg-muted animate-pulse" />)}
                            </div>
                        ) : visibleLocations.length === 0 ? (
                            <EmptyState icon={MapPin} text={globalSearch ? 'No locations match your search.' : 'No locations yet.'} />
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-2">
                                {visibleLocations.map((loc: any) => (
                                    <button
                                        key={loc.id}
                                        type="button"
                                        onClick={() => navigate(`/assets?locationId=${loc.id}`)}
                                        className="group flex items-center gap-3 p-2.5 rounded-lg border border-border hover:border-primary/40 hover:bg-primary/5 text-left transition-colors"
                                    >
                                        <span className={cn('w-8 h-8 rounded-lg flex items-center justify-center shrink-0', TONE_CHIP.primary)}>
                                            <MapPin className="w-4 h-4" />
                                        </span>
                                        <span className="flex-1 min-w-0">
                                            <span className="block text-sm font-semibold text-foreground truncate" title={loc.name}>{loc.name}</span>
                                            <span className="block text-[11px] text-muted-foreground capitalize">{(loc.type || 'Site').toLowerCase()}</span>
                                        </span>
                                        <span className="text-right shrink-0">
                                            <span className="block text-base font-bold tabular-nums text-foreground leading-tight">{loc._count?.assets || 0}</span>
                                            <span className="block text-[10px] text-muted-foreground">assets</span>
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </Panel>

                    <Panel title="Work order status" icon={Gauge} tone="cyan" className="shrink-0" bodyClassName="overflow-visible space-y-3">
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                            {statusMap.length === 0 && <p className="text-xs text-muted-foreground">No work orders yet.</p>}
                            {statusMap.map(s => (
                                <div key={s.status} className="flex items-center gap-1.5 text-xs">
                                    <span className={cn('w-2 h-2 rounded-full', TONE_BAR[STATUS_TONE[s.status] || 'primary'])} />
                                    <span className="text-muted-foreground">{formatStatus(s.status)}</span>
                                    <span className="font-semibold tabular-nums text-foreground">{s._count}</span>
                                </div>
                            ))}
                        </div>
                        <div className="h-2 w-full rounded-full bg-muted overflow-hidden flex">
                            {statusMap.map(s => (
                                <div
                                    key={s.status}
                                    className={cn('h-full', TONE_BAR[STATUS_TONE[s.status] || 'primary'])}
                                    style={{ width: `${(s._count / totalForBar) * 100}%` }}
                                />
                            ))}
                        </div>
                        <div className="flex items-center gap-3 pt-1">
                            <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">Asset availability</span>
                            <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                                <div className="h-full bg-cyan-500" style={{ width: `${overview.assetAvailability}%` }} />
                            </div>
                            <span className="text-sm font-bold tabular-nums text-foreground">{overview.assetAvailability}%</span>
                        </div>
                    </Panel>
                </div>

                {/* Purchasing and costs */}
                <div className="flex flex-col gap-3 min-h-0 xl:col-span-3">
                    {isManager && (
                        <Panel
                            title={isActualManager ? 'Pending approvals' : 'My purchase orders'}
                            icon={Boxes}
                            tone="amber"
                            action={{ label: 'View all', onClick: () => navigate('/po') }}
                            className="xl:flex-1 max-h-80 xl:max-h-none"
                        >
                            {pendingPOsLoading ? (
                                <div className="space-y-2">{[1, 2].map(i => <div key={i} className="h-14 rounded-lg bg-muted animate-pulse" />)}</div>
                            ) : openPOs.length === 0 ? (
                                <EmptyState icon={ShieldCheck} text="Nothing awaiting approval." />
                            ) : (
                                <ul className="space-y-2">
                                    {openPOs.map((po: any) => (
                                        <li key={po.id}>
                                            <button
                                                type="button"
                                                onClick={() => navigate('/po')}
                                                className="w-full text-left p-2.5 rounded-lg border border-border hover:border-amber-500/40 hover:bg-amber-500/5 transition-colors"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-sm font-semibold text-foreground truncate">{po.number}</span>
                                                    <span className="text-sm font-bold tabular-nums text-foreground">{formatRupees(po.totalCost)}</span>
                                                </div>
                                                <div className="flex items-center justify-between gap-2 mt-0.5">
                                                    <span className="text-[11px] text-muted-foreground truncate">{po.vendor?.name || 'No supplier'}</span>
                                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 whitespace-nowrap">
                                                        {formatStatus(po.status)}
                                                    </span>
                                                </div>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>
                    )}

                    <Panel
                        title="Top costs · last 30 days"
                        icon={IndianRupee}
                        tone="amber"
                        className="xl:flex-1 max-h-80 xl:max-h-none"
                        footer={<FooterButton icon={BarChart} label="Cost breakdown" onClick={() => navigate('/analytics')} />}
                    >
                        {topAssetsByCost.length === 0 ? (
                            <EmptyState icon={IndianRupee} text="No costs recorded yet." />
                        ) : (
                            <ol className="space-y-1">
                                {topAssetsByCost.map((asset, i) => (
                                    <li key={asset.id || i} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50">
                                        <span className="w-6 h-6 rounded-md bg-muted text-[11px] font-bold text-muted-foreground flex items-center justify-center shrink-0">{i + 1}</span>
                                        <span className="flex-1 min-w-0 text-sm font-medium text-foreground truncate" title={asset.name}>{asset.name}</span>
                                        <span className="text-sm font-semibold tabular-nums text-foreground">{formatRupees(asset.totalCost)}</span>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </Panel>
                </div>

                {/* Activity */}
                <div className="flex flex-col min-h-0 lg:col-span-2 xl:col-span-3">
                    <Panel
                        title="Recent activity"
                        icon={Activity}
                        tone="violet"
                        action={{ label: 'View all', onClick: () => navigate('/audit') }}
                        className="xl:flex-1 max-h-[28rem] xl:max-h-none"
                        footer={<FooterButton icon={FileDown} label="Download audit report" onClick={handleGenerateReport} />}
                    >
                        {activityItems.length === 0 ? (
                            <EmptyState icon={Activity} text={globalSearch ? 'No activity matches your search.' : 'No activity yet.'} />
                        ) : (
                            <ul className="relative space-y-3 pl-4 before:absolute before:left-[3px] before:top-1 before:bottom-1 before:w-px before:bg-border">
                                {activityItems.map((log: any) => {
                                    const text = describeActivity(log);
                                    return (
                                        <li key={log.id} className="relative">
                                            <span className="absolute -left-4 top-1.5 w-[7px] h-[7px] rounded-full bg-violet-500 ring-2 ring-card" />
                                            <p className="text-xs text-foreground leading-snug line-clamp-2">
                                                <span className="font-semibold">{log.user?.name || 'System'}</span> {text.action}
                                            </p>
                                            <p className="text-[11px] text-muted-foreground truncate" title={text.subject || undefined}>
                                                {text.subject && <>{text.subject} · </>}
                                                {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
                                            </p>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </Panel>
                </div>
            </div>
        </div>
    );
};

function cn(...inputs: any[]) {
    return inputs.filter(Boolean).join(' ');
}
