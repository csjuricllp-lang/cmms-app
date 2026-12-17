import { cn } from "../lib/utils";

interface PriorityBadgeProps {
    priority: string;
    className?: string;
    hoverTooltip?: string;
    size?: 'xs' | 'sm' | 'md';
}

export const getPriorityColors = (priority: string) => {
    const p = (priority || "").toUpperCase();
    if (p === "HIGH" || p === "CRITICAL") return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800";
    if (p === "MEDIUM") return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";
    if (p === "LOW") return "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
    return "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
};

export const getPriorityMeaning = (priority: string): string => {
    const p = (priority || "").toUpperCase();
    if (p === "HIGH" || p === "CRITICAL") return "Attend first.";
    if (p === "MEDIUM") return "Attend in normal sequence.";
    if (p === "LOW") return "Attend when capacity allows.";
    return "Attend in normal sequence.";
};

export const PriorityBadge = ({ priority, className, hoverTooltip, size = 'sm' }: PriorityBadgeProps) => {
    const colors = getPriorityColors(priority);
    const tip = hoverTooltip ?? getPriorityMeaning(priority);
    const sizeClass =
        size === 'xs'
            ? 'h-6 px-2 text-[10px]'
            : size === 'md'
              ? 'h-8 px-2.5 text-xs'
              : 'h-7 px-2.5 text-[11px]';
    return (
        <span
            data-hover-tooltip={tip}
            className={cn("inline-flex items-center justify-center rounded-md font-bold uppercase tracking-wider border whitespace-nowrap", sizeClass, colors, className)}
        >
            {priority || "NONE"}
        </span>
    );
};
