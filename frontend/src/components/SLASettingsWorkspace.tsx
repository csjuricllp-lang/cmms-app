import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { cn } from '../lib/utils';

type PriorityKey = 'HIGH' | 'MEDIUM' | 'LOW';

interface SLAConfigState {
    HIGH: { response: number; resolution: number };
    MEDIUM: { response: number; resolution: number };
    LOW: { response: number; resolution: number };
    escalationEnabled: boolean;
    breachNotificationsEnabled: boolean;
}

const DEFAULT_SLA_CONFIG: SLAConfigState = {
    HIGH: { response: 4, resolution: 24 },
    MEDIUM: { response: 24, resolution: 48 },
    LOW: { response: 72, resolution: 168 },
    escalationEnabled: true,
    breachNotificationsEnabled: true,
};

const PRIORITY_META: Array<{
    key: PriorityKey;
    label: string;
    dotClass: string;
    hint: string;
    responseKey: string;
    resolutionKey: string;
}> = [
    {
        key: 'HIGH',
        label: 'HIGH',
        dotClass: 'bg-rose-500',
        hint: 'Urgent breakdown / same day',
        responseKey: 'sla_high_response_hours',
        resolutionKey: 'sla_high_resolution_hours',
    },
    {
        key: 'MEDIUM',
        label: 'MEDIUM',
        dotClass: 'bg-amber-400',
        hint: 'Standard / 2 days',
        responseKey: 'sla_medium_response_hours',
        resolutionKey: 'sla_medium_resolution_hours',
    },
    {
        key: 'LOW',
        label: 'LOW',
        dotClass: 'bg-primary/90',
        hint: 'Scheduled / 7 days',
        responseKey: 'sla_low_response_hours',
        resolutionKey: 'sla_low_resolution_hours',
    },
];

export const SLASettingsWorkspace: React.FC = () => {
    const queryClient = useQueryClient();
    const [config, setConfig] = useState<SLAConfigState>(DEFAULT_SLA_CONFIG);
    const [savedSnapshot, setSavedSnapshot] = useState<SLAConfigState>(DEFAULT_SLA_CONFIG);

    const { data: allSettings = [], isLoading } = useQuery<any[]>({
        queryKey: ['sla-settings'],
        queryFn: async () => {
            const res = await api.get('/settings');
            return Array.isArray(res.data) ? res.data : [];
        },
    });

    useEffect(() => {
        if (!allSettings.length) return;
        const map = new Map<string, string>();
        allSettings.forEach((s: any) => {
            if (s?.key) map.set(s.key, String(s.value));
        });

        const getNum = (key: string, fallback: number) => {
            const raw = map.get(key);
            if (raw === undefined) return fallback;
            const parsed = Number(raw);
            return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
        };

        const loaded: SLAConfigState = {
            HIGH: {
                response: getNum('sla_high_response_hours', DEFAULT_SLA_CONFIG.HIGH.response),
                resolution: getNum('sla_high_resolution_hours', DEFAULT_SLA_CONFIG.HIGH.resolution),
            },
            MEDIUM: {
                response: getNum('sla_medium_response_hours', DEFAULT_SLA_CONFIG.MEDIUM.response),
                resolution: getNum('sla_medium_resolution_hours', DEFAULT_SLA_CONFIG.MEDIUM.resolution),
            },
            LOW: {
                response: getNum('sla_low_response_hours', DEFAULT_SLA_CONFIG.LOW.response),
                resolution: getNum('sla_low_resolution_hours', DEFAULT_SLA_CONFIG.LOW.resolution),
            },
            escalationEnabled: map.has('sla_escalation_enabled')
                ? map.get('sla_escalation_enabled') !== 'false'
                : DEFAULT_SLA_CONFIG.escalationEnabled,
            breachNotificationsEnabled: map.has('sla_breach_notifications_enabled')
                ? map.get('sla_breach_notifications_enabled') !== 'false'
                : DEFAULT_SLA_CONFIG.breachNotificationsEnabled,
        };

        setConfig(loaded);
        setSavedSnapshot(loaded);
    }, [allSettings]);

    const hasChanges = useMemo(
        () => JSON.stringify(config) !== JSON.stringify(savedSnapshot),
        [config, savedSnapshot]
    );

    const saveMutation = useMutation({
        mutationFn: async (next: SLAConfigState) => {
            const entries: Array<{ key: string; value: string }> = [
                { key: 'sla_high_response_hours', value: String(next.HIGH.response) },
                { key: 'sla_high_resolution_hours', value: String(next.HIGH.resolution) },
                { key: 'sla_medium_response_hours', value: String(next.MEDIUM.response) },
                { key: 'sla_medium_resolution_hours', value: String(next.MEDIUM.resolution) },
                { key: 'sla_low_response_hours', value: String(next.LOW.response) },
                { key: 'sla_low_resolution_hours', value: String(next.LOW.resolution) },
                { key: 'sla_escalation_enabled', value: String(next.escalationEnabled) },
                { key: 'sla_breach_notifications_enabled', value: String(next.breachNotificationsEnabled) },
            ];
            await Promise.all(entries.map((entry) => api.post('/settings', entry)));
            return next;
        },
        onSuccess: (saved) => {
            setSavedSnapshot(saved);
            queryClient.invalidateQueries({ queryKey: ['sla-settings'] });
            toast.success('SLA configuration saved');
        },
        onError: () => {
            toast.error('Failed to save SLA configuration');
        },
    });

    const handleNumberChange = (priority: PriorityKey, field: 'response' | 'resolution', rawValue: string) => {
        const parsed = Math.max(0, Number(rawValue) || 0);
        setConfig((prev) => ({
            ...prev,
            [priority]: {
                ...prev[priority],
                [field]: parsed,
            },
        }));
    };

    return (
        <div className="space-y-6 pb-12 animate-in fade-in duration-500 slide-in-from-bottom-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-2xl font-bold text-foreground tracking-tight">SLA Configuration</h2>
                    <p className="text-muted-foreground font-medium mt-1 text-[14px]">
                        Define Service Level Agreements for work orders and configure escalation rules.
                    </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => setConfig(DEFAULT_SLA_CONFIG)}
                        disabled={saveMutation.isPending}
                        className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-xs font-bold text-foreground/80 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset Defaults
                    </button>
                    <button
                        type="button"
                        onClick={() => saveMutation.mutate(config)}
                        disabled={saveMutation.isPending || isLoading || !hasChanges}
                        className="h-9 px-4 rounded-xl bg-primary text-white text-xs font-bold shadow-sm hover:bg-primary/90 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {saveMutation.isPending ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                            <Save className="w-3.5 h-3.5" />
                        )}
                        <span>{saveMutation.isPending ? 'Saving...' : 'Save SLA Settings'}</span>
                    </button>
                </div>
            </div>

            <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
                <div className="p-5 border-b border-border/60 flex items-center justify-between">
                    <div>
                        <h3 className="text-base font-semibold text-foreground">Priority Targets</h3>
                        <p className="text-[13px] text-muted-foreground font-medium">
                            Set response and resolution times based on priority (High = same day, Medium = 2 days, Low = 7 days).
                        </p>
                    </div>
                </div>

                <div className="p-5">
                    {isLoading ? (
                        <div className="py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                            <Loader2 className="w-4 h-4 animate-spin text-primary" />
                            Loading SLA targets...
                        </div>
                    ) : (
                        <table className="w-full text-left">
                            <thead>
                                <tr className="border-b border-border/60">
                                    <th className="pb-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Priority Level</th>
                                    <th className="pb-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Response Time (Hours)</th>
                                    <th className="pb-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Resolution Time (Hours)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/40">
                                {PRIORITY_META.map((item) => (
                                    <tr key={item.key}>
                                        <td className="py-3.5">
                                            <div className="flex items-center gap-2.5">
                                                <div className={cn('w-2.5 h-2.5 rounded-full', item.dotClass)} />
                                                <div>
                                                    <span className="text-[13px] font-bold text-foreground block">{item.label}</span>
                                                    <span className="text-[11px] text-muted-foreground">{item.hint}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="py-3.5">
                                            <input
                                                type="number"
                                                min={0}
                                                value={config[item.key].response}
                                                onChange={(e) => handleNumberChange(item.key, 'response', e.target.value)}
                                                className="w-24 px-3 py-1.5 bg-background border border-border rounded-lg text-[13px] font-semibold focus:border-primary/80 focus:ring-1 focus:ring-primary outline-none"
                                            />
                                        </td>
                                        <td className="py-3.5">
                                            <input
                                                type="number"
                                                min={0}
                                                value={config[item.key].resolution}
                                                onChange={(e) => handleNumberChange(item.key, 'resolution', e.target.value)}
                                                className="w-24 px-3 py-1.5 bg-background border border-border rounded-lg text-[13px] font-semibold focus:border-primary/80 focus:ring-1 focus:ring-primary outline-none"
                                            />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
                <div className="p-5 border-b border-border/60 flex items-center justify-between">
                    <div>
                        <h3 className="text-base font-semibold text-foreground">Escalation &amp; Alerts</h3>
                        <p className="text-[13px] text-muted-foreground font-medium">Configure what happens when an SLA is breached.</p>
                    </div>
                </div>

                <div className="p-5 space-y-4">
                    <button
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, escalationEnabled: !prev.escalationEnabled }))}
                        className="w-full flex items-center justify-between gap-4 p-3 rounded-xl border border-border/60 hover:bg-muted/40 transition-colors text-left cursor-pointer"
                    >
                        <div className="flex items-start gap-3">
                            <div
                                className={cn(
                                    'mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center transition-colors shrink-0',
                                    config.escalationEnabled
                                        ? 'border-primary bg-primary text-white'
                                        : 'border-muted-foreground/40 bg-background text-transparent'
                                )}
                            >
                                <ShieldCheck className="w-3.5 h-3.5" />
                            </div>
                            <div>
                                <h4 className="text-[14px] font-bold text-foreground">Enable Escalation Protocol</h4>
                                <p className="text-[12.5px] text-muted-foreground mt-0.5">
                                    Automatically mark overdue work orders as escalated and bump priority to High when resolution targets are missed.
                                </p>
                            </div>
                        </div>
                        <span
                            className={cn(
                                'px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0',
                                config.escalationEnabled
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-muted text-muted-foreground'
                            )}
                        >
                            {config.escalationEnabled ? 'Enabled' : 'Disabled'}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() =>
                            setConfig((prev) => ({
                                ...prev,
                                breachNotificationsEnabled: !prev.breachNotificationsEnabled,
                            }))
                        }
                        className="w-full flex items-center justify-between gap-4 p-3 rounded-xl border border-border/60 hover:bg-muted/40 transition-colors text-left cursor-pointer"
                    >
                        <div className="flex items-start gap-3">
                            <div
                                className={cn(
                                    'mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center transition-colors shrink-0',
                                    config.breachNotificationsEnabled
                                        ? 'border-primary bg-primary text-white'
                                        : 'border-muted-foreground/40 bg-background text-transparent'
                                )}
                            >
                                <ShieldCheck className="w-3.5 h-3.5" />
                            </div>
                            <div>
                                <h4 className="text-[14px] font-bold text-foreground">Send Breach Notifications</h4>
                                <p className="text-[12.5px] text-muted-foreground mt-0.5">
                                    Notify assigned technicians and managers when SLA response or resolution targets are breached.
                                </p>
                            </div>
                        </div>
                        <span
                            className={cn(
                                'px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0',
                                config.breachNotificationsEnabled
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-muted text-muted-foreground'
                            )}
                        >
                            {config.breachNotificationsEnabled ? 'Enabled' : 'Disabled'}
                        </span>
                    </button>
                </div>
            </div>
        </div>
    );
};
