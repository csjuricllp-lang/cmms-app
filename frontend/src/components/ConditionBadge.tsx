import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Flag } from 'lucide-react';
import { cn } from '../lib/utils';
import {
    REQUEST_CONDITION_OPTIONS,
    getRequestConditionMeta,
} from '../lib/requestCondition';

interface ConditionBadgeProps {
    condition?: string | null;
    className?: string;
    size?: 'xs' | 'sm' | 'md';
    withHoverTooltip?: boolean;
}

export const ConditionBadge: React.FC<ConditionBadgeProps> = ({
    condition,
    className,
    size = 'sm',
    withHoverTooltip = false,
}) => {
    const condMeta = getRequestConditionMeta(condition);
    if (!condMeta) return null;

    const sizeClass =
        size === 'xs'
            ? 'h-6 px-2 text-[10px] gap-1'
            : size === 'md'
              ? 'h-8 px-2.5 text-xs gap-1.5'
              : 'h-7 px-2.5 text-[11px] gap-1.5';

    const iconSize = size === 'xs' ? 'w-3 h-3' : 'w-3.5 h-3.5';

    return (
        <span
            data-hover-tooltip={withHoverTooltip ? condMeta.meaning : undefined}
            className={cn(
                'inline-flex items-center justify-center rounded-md font-bold border whitespace-nowrap uppercase tracking-wider',
                sizeClass,
                condMeta.badgeClass,
                className,
            )}
        >
            <Flag
                aria-hidden="true"
                data-testid={`condition-flag-${condMeta.value}`}
                className={cn(iconSize, 'shrink-0', condMeta.flagClass)}
            />
            <span>{condMeta.label}</span>
        </span>
    );
};

interface ConditionSelectProps {
    id?: string;
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
    placeholder?: string;
    variant?: 'light' | 'dark';
    className?: string;
}

export const ConditionSelect: React.FC<ConditionSelectProps> = ({
    id,
    value,
    onChange,
    disabled = false,
    placeholder = 'Select Condition',
    variant = 'light',
    className,
}) => {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const selectedMeta = getRequestConditionMeta(value);

    useEffect(() => {
        if (!open) return;
        const handleOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleKey);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleKey);
        };
    }, [open]);

    const isDark = variant === 'dark';

    return (
        <div ref={containerRef} className={cn('relative', className)}>
            <button
                id={id}
                type="button"
                aria-label="Condition"
                disabled={disabled}
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => {
                    if (!disabled) setOpen((prev) => !prev);
                }}
                className={cn(
                    'w-full flex items-center justify-between gap-2 text-left transition-all',
                    isDark
                        ? 'h-16 px-8 bg-white/5 border border-white/5 rounded-3xl text-white font-bold focus:outline-none focus:ring-4 focus:ring-primary/20 focus:border-primary/40 hover:bg-white/10'
                        : 'min-h-10 h-10 bg-card border border-gray-300 rounded-md px-3 text-sm text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 disabled:bg-muted/50 disabled:text-muted-foreground disabled:border-border disabled:cursor-not-allowed cursor-pointer',
                )}
            >
                <div className="flex items-center gap-2.5 min-w-0">
                    {selectedMeta ? (
                        <>
                            <span
                                className={cn(
                                    'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-bold border shrink-0 uppercase tracking-wider',
                                    selectedMeta.badgeClass,
                                )}
                            >
                                <Flag
                                    aria-hidden="true"
                                    className={cn('w-3.5 h-3.5 shrink-0', selectedMeta.flagClass)}
                                />
                                {selectedMeta.label}
                            </span>
                            <span
                                className={cn(
                                    'text-xs truncate font-medium',
                                    isDark ? 'text-white/80' : 'text-foreground/80',
                                )}
                            >
                                {selectedMeta.meaning}
                            </span>
                        </>
                    ) : (
                        <span className={cn('truncate font-medium', isDark ? 'text-white/90' : 'text-foreground')}>
                            {placeholder}
                        </span>
                    )}
                </div>
                <ChevronDown
                    className={cn(
                        'w-4 h-4 shrink-0 transition-transform',
                        isDark ? 'text-white/70' : 'text-foreground/70',
                        open && 'rotate-180',
                    )}
                />
            </button>

            {open && !disabled && (
                <div
                    role="listbox"
                    className={cn(
                        'absolute left-0 right-0 mt-1.5 rounded-xl border shadow-2xl z-[120] py-1.5 max-h-72 overflow-y-auto custom-scrollbar',
                        isDark
                            ? 'bg-slate-900 border-white/15 text-white'
                            : 'bg-card border-border text-foreground',
                    )}
                >
                    <button
                        type="button"
                        role="option"
                        aria-selected={!value}
                        onClick={() => {
                            onChange('');
                            setOpen(false);
                        }}
                        className={cn(
                            'w-full px-3 py-2 text-left text-xs font-medium flex items-center justify-between transition-colors',
                            isDark ? 'text-white/70 hover:bg-white/10' : 'text-foreground hover:bg-muted/60 font-medium',
                        )}
                    >
                        <span>{placeholder}</span>
                        {!value && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                    </button>

                    {REQUEST_CONDITION_OPTIONS.map((opt) => {
                        const isSelected = selectedMeta?.value === opt.value;
                        return (
                            <button
                                key={opt.value}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                    onChange(opt.value);
                                    setOpen(false);
                                }}
                                className={cn(
                                    'w-full px-3 py-2.5 text-left flex items-start justify-between gap-2 transition-colors',
                                    isDark
                                        ? isSelected
                                            ? 'bg-white/10'
                                            : 'hover:bg-white/10'
                                        : isSelected
                                          ? 'bg-primary/5'
                                          : 'hover:bg-muted/60',
                                )}
                            >
                                <div className="flex flex-col gap-1 min-w-0">
                                    <span
                                        className={cn(
                                            'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold border w-fit uppercase tracking-wider',
                                            opt.badgeClass,
                                        )}
                                    >
                                        <Flag
                                            aria-hidden="true"
                                            className={cn('w-3.5 h-3.5 shrink-0', opt.flagClass)}
                                        />
                                        {opt.label}
                                    </span>
                                    <span
                                        className={cn(
                                            'text-[11px] leading-snug font-normal',
                                            isDark ? 'text-white/70' : 'text-foreground/75',
                                        )}
                                    >
                                        {opt.meaning}
                                    </span>
                                </div>
                                {isSelected && <Check className="w-4 h-4 text-primary shrink-0 mt-1" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

