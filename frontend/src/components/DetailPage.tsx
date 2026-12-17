import React from 'react';
import { Plus } from 'lucide-react';
import { cn } from '../lib/utils';
import { humanize, statusTone, TONES } from '../lib/detailPage';

/**
 * Shared pieces for record detail pages (locations, assets): one card, badge,
 * table and detail-row style so every detail page looks the same.
 */

export const Badge = ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <span className={cn('inline-block whitespace-nowrap px-2 py-0.5 rounded-md text-[11px] font-medium border', className || TONES.plain)}>
        {children}
    </span>
);

export const StatusBadge = ({ status }: { status: unknown }) => (
    <Badge className={statusTone(status)}>{humanize(status) || 'Unknown'}</Badge>
);

export const Card = ({ title, count, action, children, className, id }: {
    title: string;
    count?: number;
    action?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
    id?: string;
}) => (
    <section id={id} className={cn('bg-card rounded-xl border border-border', className)}>
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-border">
            <h2 className="text-[14px] font-semibold text-foreground flex items-center gap-2">
                {title}
                {count !== undefined && <span className="text-[12px] font-normal text-muted-foreground">{count}</span>}
            </h2>
            {action}
        </div>
        {children}
    </section>
);

export const Empty = ({ children }: { children: React.ReactNode }) => (
    <p className="px-5 py-8 text-center text-[13px] text-muted-foreground">{children}</p>
);

export const LinkButton = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
    <button onClick={onClick} className="text-[12px] font-medium text-primary hover:underline whitespace-nowrap">
        {children}
    </button>
);

export const AddButton = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
    <button
        onClick={onClick}
        className="h-7 px-2.5 flex items-center gap-1 rounded-md border border-border text-[12px] font-medium text-foreground hover:bg-muted/50 whitespace-nowrap"
    >
        <Plus className="w-3.5 h-3.5" />
        {children}
    </button>
);

export const DetailRow = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="flex items-start justify-between gap-4 py-2">
        <dt className="text-[12px] text-muted-foreground shrink-0">{label}</dt>
        <dd className="text-[13px] text-foreground text-right min-w-0 break-words">{children}</dd>
    </div>
);

export const NotSet = ({ children = 'Not set' }: { children?: React.ReactNode }) => (
    <span className="text-muted-foreground">{children}</span>
);

export const StatTile = ({ label, value, note, alert, onClick }: {
    label: string;
    value: React.ReactNode;
    note?: string;
    alert?: boolean;
    onClick?: () => void;
}) => (
    <button
        onClick={onClick}
        disabled={!onClick}
        className={cn('bg-card rounded-xl border border-border px-5 py-4 text-left', onClick && 'hover:border-primary/40')}
    >
        <p className="text-[12px] text-muted-foreground">{label}</p>
        <p className="text-2xl font-semibold text-foreground mt-1">{value}</p>
        {note && <p className={cn('text-[12px] mt-0.5', alert ? 'text-rose-600 font-medium' : 'text-muted-foreground')}>{note}</p>}
    </button>
);

export const Tabs = <T extends string>({ tabs, active, onChange }: {
    tabs: { id: T; label: string }[];
    active: T;
    onChange: (id: T) => void;
}) => (
    <div className="flex items-center gap-6 overflow-x-auto">
        {tabs.map(tab => (
            <button
                key={tab.id}
                onClick={() => onChange(tab.id)}
                className={cn(
                    'pb-3 text-[13px] whitespace-nowrap border-b-2 -mb-px',
                    active === tab.id
                        ? 'border-primary text-foreground font-semibold'
                        : 'border-transparent text-muted-foreground hover:text-foreground font-medium'
                )}
            >
                {tab.label}
            </button>
        ))}
    </div>
);

