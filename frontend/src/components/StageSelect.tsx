import React, { useEffect, useRef, useState, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../lib/utils';
import {
    ORDERED_STAGE_KEYS,
    REQUEST_STATUS_META,
    normalizeStageKey,
    type OrderedStageKey,
} from '../lib/requestStage';

export { ORDERED_STAGE_KEYS, type OrderedStageKey };

export interface StageSelectProps {
    value?: string | null;
    onChange: (stage: string) => void;
    disabled?: boolean;
    className?: string;
    variant?: 'badge-only' | 'form-field';
    align?: 'left' | 'center' | 'right';
    allowClosedOption?: boolean;
    /** false = the request has no job card yet, so work stages are not offered. */
    hasJobCard?: boolean;
}

const WORK_STAGES = ['ALLOCATED', 'UNDER_OBSERVATION', 'PARTIALLY_CLOSED', 'RESOLVED'];

export const StageSelect: React.FC<StageSelectProps> = ({
    value,
    onChange,
    disabled = false,
    className,
    variant = 'badge-only',
    align = 'center',
    allowClosedOption = false,
    hasJobCard,
}) => {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const [popoverPos, setPopoverPos] = useState<{
        top?: number;
        bottom?: number;
        left: number;
        transform: string;
        width?: number;
    } | null>(null);

    const normalizedValue = normalizeStageKey(value);
    const currentMeta = REQUEST_STATUS_META[normalizedValue] || REQUEST_STATUS_META.TO_ACKNOWLEDGE;

    const computePosition = () => {
        if (!triggerRef.current) return;
        const rect = triggerRef.current.getBoundingClientRect();
        const dropdownHeight = 350;
        const spaceBelow = window.innerHeight - rect.bottom;
        const openUpwards = spaceBelow < dropdownHeight && rect.top > dropdownHeight;

        let leftPos = rect.left + rect.width / 2;
        let transformStr = 'translateX(-50%)';

        if (align === 'left') {
            leftPos = rect.left;
            transformStr = 'none';
        } else if (align === 'right') {
            leftPos = rect.right;
            transformStr = 'translateX(-100%)';
        } else {
            // center alignment with viewport edge protection
            const popoverWidth = variant === 'form-field' ? Math.max(rect.width, 320) : 340;
            const halfWidth = popoverWidth / 2;
            if (leftPos - halfWidth < 12) {
                leftPos = 12;
                transformStr = 'none';
            } else if (leftPos + halfWidth > window.innerWidth - 12) {
                leftPos = window.innerWidth - 12;
                transformStr = 'translateX(-100%)';
            }
        }

        if (openUpwards) {
            setPopoverPos({
                bottom: window.innerHeight - rect.top + 6,
                left: leftPos,
                transform: transformStr,
                width: variant === 'form-field' ? rect.width : undefined,
            });
        } else {
            setPopoverPos({
                top: rect.bottom + 6,
                left: leftPos,
                transform: transformStr,
                width: variant === 'form-field' ? rect.width : undefined,
            });
        }
    };

    useLayoutEffect(() => {
        if (open) {
            computePosition();
        }
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const handleOutside = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                triggerRef.current &&
                !triggerRef.current.contains(target) &&
                dropdownRef.current &&
                !dropdownRef.current.contains(target)
            ) {
                setOpen(false);
            }
        };
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        const handleScroll = () => {
            computePosition();
        };

        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleKey);
        window.addEventListener('scroll', handleScroll, true);
        window.addEventListener('resize', handleScroll);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleKey);
            window.removeEventListener('scroll', handleScroll, true);
            window.removeEventListener('resize', handleScroll);
        };
    }, [open]);

    const handleSelect = (stageKey: string) => {
        if (disabled) return;
        onChange(stageKey);
        setOpen(false);
    };

    const dropdownMenu = open && popoverPos && typeof document !== 'undefined'
        ? createPortal(
            <div
                ref={dropdownRef}
                onClick={(e) => e.stopPropagation()}
                style={{
                    position: 'fixed',
                    top: popoverPos.top !== undefined ? `${popoverPos.top}px` : undefined,
                    bottom: popoverPos.bottom !== undefined ? `${popoverPos.bottom}px` : undefined,
                    left: `${popoverPos.left}px`,
                    transform: popoverPos.transform,
                    width: variant === 'form-field' && popoverPos.width ? `${Math.max(popoverPos.width, 320)}px` : '340px',
                    zIndex: 99999,
                }}
                className="bg-card border border-border rounded-xl shadow-2xl p-1.5 space-y-1 animate-in fade-in zoom-in-95 duration-150 text-foreground font-outfit"
            >
                <div className="px-3 py-1.5 text-[11px] font-bold text-muted-foreground border-b border-border/50 flex items-center justify-between">
                    <span>Change Stage</span>
                    <span className="text-[11px] text-primary/80 font-bold">Admin Direct Access</span>
                </div>
                <div className="max-h-[340px] overflow-y-auto space-y-1 custom-scrollbar py-1">
                    {ORDERED_STAGE_KEYS.map((stageKey) => {
                        const meta = REQUEST_STATUS_META[stageKey];
                        const isSelected = stageKey === normalizedValue;
                        const isClosedRestricted = stageKey === 'CLOSED' && !allowClosedOption;
                        const needsAllocation =
                            hasJobCard === false && (WORK_STAGES.includes(stageKey) || stageKey === 'CLOSED');
                        const blocked = !isSelected && (isClosedRestricted || needsAllocation);
                        const blockedText = needsAllocation
                            ? stageKey === 'ALLOCATED'
                                ? 'Use Allocate & Dispatch and choose a technician'
                                : 'Allocate to a technician first'
                            : 'Requester only — Accepted by requester or auto-closed';
                        return (
                            <button
                                key={stageKey}
                                type="button"
                                disabled={disabled || blocked}
                                onClick={() => !blocked && handleSelect(stageKey)}
                                title={blocked ? blockedText : undefined}
                                className={cn(
                                    'w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors group',
                                    blocked ? 'opacity-40 cursor-not-allowed bg-muted/20' : isSelected ? 'bg-primary/10 cursor-pointer' : 'hover:bg-muted/60 cursor-pointer',
                                )}
                            >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <span
                                        className={cn(
                                            'w-[145px] h-7 inline-flex items-center justify-center px-2 rounded-md text-[11px] font-bold shrink-0 whitespace-nowrap',
                                            meta.badgeClass,
                                        )}
                                    >
                                        {meta.label}
                                    </span>
                                    <span className="text-[11px] text-muted-foreground line-clamp-1 group-hover:text-foreground/80">
                                        {blocked ? blockedText : meta.description}
                                    </span>
                                </div>
                                {isSelected && (
                                    <Check className="w-4 h-4 text-primary shrink-0 stroke-[2.5]" />
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>,
            document.body,
        )
        : null;

    if (variant === 'form-field') {
        return (
            <div className={cn('relative', className)}>
                <button
                    ref={triggerRef}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                        if (!disabled) {
                            computePosition();
                            setOpen((prev) => !prev);
                        }
                    }}
                    className={cn(
                        'w-full min-h-10 h-10 bg-card border border-gray-300 rounded-md px-3 flex items-center justify-between text-sm shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80 cursor-pointer disabled:bg-muted/50 disabled:cursor-not-allowed',
                    )}
                >
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span
                            className={cn(
                                'w-[145px] h-7 inline-flex items-center justify-center px-2.5 rounded-md text-[11px] font-bold shrink-0 whitespace-nowrap',
                                currentMeta.badgeClass,
                            )}
                        >
                            {currentMeta.label}
                        </span>
                        <span className="text-xs text-muted-foreground truncate hidden sm:inline">
                            {currentMeta.description}
                        </span>
                    </div>
                    <ChevronDown
                        className={cn(
                            'w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-200 ml-2',
                            open && 'rotate-180',
                        )}
                    />
                </button>
                {dropdownMenu}
            </div>
        );
    }

    // Default badge-only variant (used in table cells and compact displays)
    return (
        <div className={cn('relative inline-flex items-center justify-center', className)}>
            <button
                ref={triggerRef}
                type="button"
                disabled={disabled}
                onClick={(e) => {
                    e.stopPropagation();
                    if (!disabled) {
                        computePosition();
                        setOpen((prev) => !prev);
                    }
                }}
                className={cn(
                    'w-[155px] h-7 inline-flex items-center justify-center text-center px-2.5 rounded-md text-[11px] font-bold border cursor-pointer hover:ring-2 hover:ring-primary/30 transition-all focus:outline-none focus:ring-2 focus:ring-primary/40 whitespace-nowrap gap-1',
                    currentMeta.badgeClass,
                )}
            >
                <span className="truncate">{currentMeta.label}</span>
                <ChevronDown
                    className={cn(
                        'w-3 h-3 shrink-0 transition-transform opacity-80',
                        open && 'rotate-180',
                    )}
                />
            </button>
            {dropdownMenu}
        </div>
    );
};
