import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/utils';

interface TooltipState {
    text: string;
    bg?: string;
    borderColor?: string;
    textColor?: string;
    accentColor?: string;
    badgeText?: string;
    badgeBg?: string;
    rect: {
        top: number;
        bottom: number;
        left: number;
        right: number;
        width: number;
    };
}

const SKIP_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'TABLE', 'TBODY', 'THEAD', 'TR', 'HTML', 'BODY']);

const hasHoverTooltip = (el: HTMLElement): boolean => {
    if (SKIP_TAGS.has(el.tagName)) return false;
    const tip = el.getAttribute('data-hover-tooltip');
    return Boolean(tip && tip.trim().length > 0);
};

const isTruncatedElement = (el: HTMLElement): boolean => {
    if (SKIP_TAGS.has(el.tagName)) return false;
    if (el instanceof SVGElement) return false;

    const text = (el.getAttribute('data-full-text') || el.textContent || '').trim();
    if (!text) return false;

    const className = typeof el.className === 'string' ? el.className : '';
    const hasTruncateClass = /\btruncate\b/.test(className);
    const hasLineClampClass = /\bline-clamp-\d+\b/.test(className);

    const horizontalOverflow = el.scrollWidth > el.clientWidth + 1;
    const verticalOverflow = el.scrollHeight > el.clientHeight + 1;

    if (!horizontalOverflow && !verticalOverflow) {
        return false;
    }

    const style = window.getComputedStyle(el);
    const isEllipsisStyled =
        hasTruncateClass ||
        style.textOverflow === 'ellipsis' ||
        ((style.overflowX === 'hidden' || style.overflowX === 'clip' || style.overflow === 'hidden') &&
            style.whiteSpace === 'nowrap');

    const lineClampVal = (style as any).webkitLineClamp;
    const isLineClampStyled =
        hasLineClampClass ||
        (Boolean(lineClampVal && lineClampVal !== 'none') &&
            (style.overflowY === 'hidden' || style.overflow === 'hidden'));

    if (horizontalOverflow && isEllipsisStyled) {
        return true;
    }
    if (verticalOverflow && isLineClampStyled) {
        return true;
    }

    return false;
};

const isPointInsideRect = (x: number, y: number, rect: DOMRect, pad = 2): boolean =>
    x >= rect.left - pad &&
    x <= rect.right + pad &&
    y >= rect.top - pad &&
    y <= rect.bottom + pad;

const findTruncatedMatch = (
    target: EventTarget | null,
    clientX = 0,
    clientY = 0,
): HTMLElement | null => {
    let current = target instanceof HTMLElement ? target : (target as Node | null)?.parentElement || null;
    let depth = 0;
    let interactiveContainer: HTMLElement | null = null;
    let explicitHoverEl: HTMLElement | null = null;
    let truncatedEl: HTMLElement | null = null;

    while (current && current !== document.body && current !== document.documentElement && depth < 8) {
        if (
            current.hasAttribute('data-no-truncate-tooltip') ||
            current.getAttribute('data-testid') === 'request-image-hover-preview' ||
            current.getAttribute('data-testid') === 'global-truncated-tooltip'
        ) {
            return null;
        }
        if (!explicitHoverEl && hasHoverTooltip(current)) {
            explicitHoverEl = current;
        }
        if (!truncatedEl && isTruncatedElement(current)) {
            truncatedEl = current;
        }
        if (
            !interactiveContainer &&
            (current.tagName === 'BUTTON' ||
                current.tagName === 'A' ||
                current.getAttribute('role') === 'button')
        ) {
            interactiveContainer = current;
        }
        current = current.parentElement;
        depth += 1;
    }

    if (explicitHoverEl) {
        return explicitHoverEl;
    }
    if (truncatedEl) {
        return truncatedEl;
    }

    // Chromium/Blink hit-tests <button>/<a> instead of inner non-interactive <span> children,
    // so check truncated descendants inside the hovered button/link.
    if (interactiveContainer) {
        const candidates = Array.from(
            interactiveContainer.querySelectorAll<HTMLElement>('[data-hover-tooltip], .truncate, [class*="line-clamp-"], [data-full-text]'),
        ).filter((el) => hasHoverTooltip(el) || isTruncatedElement(el));

        if (candidates.length > 0) {
            const hasPointerCoords = clientX !== 0 || clientY !== 0;
            if (hasPointerCoords) {
                const hit = candidates.find((el) => isPointInsideRect(clientX, clientY, el.getBoundingClientRect()));
                if (hit) return hit;
            } else {
                return candidates[0];
            }
        }
    }

    return null;
};

export const GlobalTruncatedTooltip: React.FC = () => {
    const [tooltip, setTooltip] = useState<TooltipState | null>(null);
    const activeTargetRef = useRef<HTMLElement | null>(null);
    const activeTextRef = useRef<string>('');
    const suppressedTitlesRef = useRef<Array<{ el: HTMLElement; title: string }>>([]);

    const restoreSuppressedTitles = () => {
        for (const entry of suppressedTitlesRef.current) {
            if (entry.el && entry.el.isConnected) {
                entry.el.setAttribute('title', entry.title);
            }
        }
        suppressedTitlesRef.current = [];
    };

    const suppressAncestorTitles = (el: HTMLElement) => {
        restoreSuppressedTitles();
        let current: HTMLElement | null = el;
        let depth = 0;
        while (current && current !== document.body && depth < 4) {
            const existingTitle = current.getAttribute('title');
            if (existingTitle) {
                suppressedTitlesRef.current.push({ el: current, title: existingTitle });
                current.removeAttribute('title');
            }
            if (current.tagName === 'TD' || current.tagName === 'TH' || current.tagName === 'LI') {
                break;
            }
            current = current.parentElement;
            depth += 1;
        }
    };

    const hideTooltip = () => {
        restoreSuppressedTitles();
        activeTargetRef.current = null;
        activeTextRef.current = '';
        setTooltip(null);
    };

    useEffect(() => {
        const updateTooltipFromEvent = (e: MouseEvent) => {
            const match = findTruncatedMatch(e.target, e.clientX, e.clientY);
            if (!match) {
                if (activeTargetRef.current) {
                    hideTooltip();
                }
                return;
            }

            const rawTooltip = match.getAttribute('data-hover-tooltip');
            const fullText = (rawTooltip !== null && rawTooltip !== undefined)
                ? rawTooltip.trim()
                : (match.getAttribute('data-full-text') || match.textContent || '').replace(/\s+/g, ' ').trim();

            if (!fullText) {
                hideTooltip();
                return;
            }

            const tooltipBg = match.getAttribute('data-tooltip-bg') || undefined;
            const tooltipBorder = match.getAttribute('data-tooltip-border') || undefined;
            const tooltipColor = match.getAttribute('data-tooltip-color') || undefined;
            const tooltipAccent = match.getAttribute('data-tooltip-accent') || undefined;
            const tooltipBadge = match.getAttribute('data-tooltip-badge') || undefined;
            const tooltipBadgeBg = match.getAttribute('data-tooltip-badge-bg') || undefined;

            if (activeTargetRef.current === match && activeTextRef.current === fullText) {
                return;
            }

            suppressAncestorTitles(match);
            activeTargetRef.current = match;
            activeTextRef.current = fullText;
            const rect = match.getBoundingClientRect();
            setTooltip({
                text: fullText,
                bg: tooltipBg,
                borderColor: tooltipBorder,
                textColor: tooltipColor,
                accentColor: tooltipAccent,
                badgeText: tooltipBadge,
                badgeBg: tooltipBadgeBg,
                rect: {
                    top: rect.top,
                    bottom: rect.bottom,
                    left: rect.left,
                    right: rect.right,
                    width: rect.width,
                },
            });
        };

        const handleMouseOver = (e: MouseEvent) => {
            updateTooltipFromEvent(e);
        };

        const handleMouseMove = (e: MouseEvent) => {
            const target = e.target as HTMLElement | null;
            if (
                activeTargetRef.current ||
                (target && typeof target.closest === 'function' && target.closest('button, a, [role="button"]'))
            ) {
                updateTooltipFromEvent(e);
            }
        };

        const handleMouseOut = (e: MouseEvent) => {
            if (!activeTargetRef.current) return;
            const related = e.relatedTarget as Node | null;
            if (related && activeTargetRef.current.contains(related)) {
                return;
            }
            if (related && findTruncatedMatch(related, e.clientX, e.clientY) === activeTargetRef.current) {
                return;
            }
            hideTooltip();
        };

        const handleScrollOrDismiss = () => {
            if (activeTargetRef.current) {
                hideTooltip();
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && activeTargetRef.current) {
                hideTooltip();
            }
        };

        document.addEventListener('mouseover', handleMouseOver, true);
        document.addEventListener('mousemove', handleMouseMove, true);
        document.addEventListener('mouseout', handleMouseOut, true);
        window.addEventListener('scroll', handleScrollOrDismiss, true);
        document.addEventListener('mousedown', handleScrollOrDismiss, true);
        document.addEventListener('keydown', handleKeyDown, true);

        return () => {
            restoreSuppressedTitles();
            document.removeEventListener('mouseover', handleMouseOver, true);
            document.removeEventListener('mousemove', handleMouseMove, true);
            document.removeEventListener('mouseout', handleMouseOut, true);
            window.removeEventListener('scroll', handleScrollOrDismiss, true);
            document.removeEventListener('mousedown', handleScrollOrDismiss, true);
            document.removeEventListener('keydown', handleKeyDown, true);
        };
    }, []);

    if (!tooltip) return null;

    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
    const maxWidth = Math.min(420, Math.max(200, viewportW - 24));
    const showAbove = tooltip.rect.bottom + 84 > viewportH && tooltip.rect.top > 96;
    const left = Math.min(Math.max(12, tooltip.rect.left), Math.max(12, viewportW - maxWidth - 12));
    const top = showAbove
        ? Math.max(12, tooltip.rect.top - 8)
        : Math.min(viewportH - 12, tooltip.rect.bottom + 8);

    const tooltipEl = (
        <div
            data-testid="global-truncated-tooltip"
            role="tooltip"
            style={{
                position: 'fixed',
                top: `${top}px`,
                left: `${left}px`,
                maxWidth: `${maxWidth}px`,
                transform: showAbove ? 'translateY(-100%)' : undefined,
                backgroundColor: tooltip.bg || undefined,
                borderColor: tooltip.borderColor || undefined,
                color: tooltip.textColor || undefined,
                zIndex: 99999,
                pointerEvents: 'none',
            }}
            className={cn(
                "fixed pointer-events-none rounded-xl shadow-2xl text-xs font-medium leading-relaxed whitespace-normal break-words overflow-hidden select-none",
                !tooltip.bg && "p-2.5 sm:p-3 bg-[#e8effc] dark:bg-[#131c31] text-[#14244d] dark:text-[#e2e8f0] border-2 border-[#507fe6] shadow-xl shadow-[#507fe6]/15",
                tooltip.bg && "p-2.5 sm:p-3 border-2"
            )}
        >
            <div>
                {tooltip.badgeText && (
                    <div className="flex items-center gap-1.5 mb-1.5">
                        <span 
                            className="px-1.5 py-0.5 rounded text-[11px] font-semibold text-white shrink-0 shadow-2xs"
                            style={{ backgroundColor: tooltip.badgeBg || tooltip.accentColor || '#507fe6' }}
                        >
                            {tooltip.badgeText}
                        </span>
                    </div>
                )}
                <div className="space-y-0.5">
                    {tooltip.text.split('\n').map((line, idx) => {
                        const isTitle = idx === 0 && tooltip.text.includes('\n');
                        return (
                            <div 
                                key={idx} 
                                className={cn(
                                    isTitle ? "font-semibold text-[12px] tracking-tight border-b pb-1 mb-1.5" : "text-[11px]",
                                    !tooltip.bg && isTitle && "border-[#507fe6]/20 text-[#14244d] dark:text-white",
                                    !tooltip.bg && !isTitle && "text-[#14244d]/90 dark:text-slate-200 font-semibold",
                                    tooltip.bg && isTitle && "border-current/15 opacity-100",
                                    tooltip.bg && !isTitle && "opacity-90"
                                )}
                            >
                                {line}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );

    if (typeof document !== 'undefined' && document.body) {
        return createPortal(tooltipEl, document.body);
    }
    return tooltipEl;
};
