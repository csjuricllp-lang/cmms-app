import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { GlobalTruncatedTooltip } from './GlobalTruncatedTooltip';

const mockSizes = (
    el: HTMLElement,
    dims: { scrollWidth: number; clientWidth: number; scrollHeight?: number; clientHeight?: number },
) => {
    Object.defineProperty(el, 'scrollWidth', { configurable: true, value: dims.scrollWidth });
    Object.defineProperty(el, 'clientWidth', { configurable: true, value: dims.clientWidth });
    Object.defineProperty(el, 'scrollHeight', { configurable: true, value: dims.scrollHeight ?? 20 });
    Object.defineProperty(el, 'clientHeight', { configurable: true, value: dims.clientHeight ?? 20 });
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
        top: 120,
        bottom: 140,
        left: 80,
        right: 260,
        width: 180,
        height: 20,
        x: 80,
        y: 120,
        toJSON: () => ({}),
    });
};

describe('GlobalTruncatedTooltip', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('shows full text tooltip when hovering a horizontally truncated cell and hides on mouseout', () => {
        const fullTitle = 'Cooling Water Leakage from Main Compressor Return Header';
        render(
            <>
                <GlobalTruncatedTooltip />
                <table>
                    <tbody>
                        <tr>
                            <td>
                                <button type="button" title="View request details">
                                    <span data-testid="truncated-cell" className="block truncate max-w-[180px]">
                                        {fullTitle}
                                    </span>
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </>,
        );

        const cellSpan = screen.getByTestId('truncated-cell');
        mockSizes(cellSpan, { scrollWidth: 380, clientWidth: 180 });

        fireEvent.mouseOver(cellSpan);

        const tooltip = screen.getByTestId('global-truncated-tooltip');
        expect(tooltip.textContent).toBe(fullTitle);
        // Generic parent title is temporarily suppressed so it doesn't show "View request details" over the tooltip
        expect(cellSpan.closest('button')?.getAttribute('title')).toBeNull();

        fireEvent.mouseOut(cellSpan);
        expect(screen.queryByTestId('global-truncated-tooltip')).toBeNull();
        expect(cellSpan.closest('button')?.getAttribute('title')).toBe('View request details');
    });

    it('does not show tooltip when cell text fits without truncation', () => {
        render(
            <>
                <GlobalTruncatedTooltip />
                <span data-testid="fitting-cell" className="block truncate max-w-[200px]">
                    Short Title
                </span>
            </>,
        );

        const fitting = screen.getByTestId('fitting-cell');
        mockSizes(fitting, { scrollWidth: 80, clientWidth: 200 });

        fireEvent.mouseOver(fitting);
        expect(screen.queryByTestId('global-truncated-tooltip')).toBeNull();
    });

    it('shows full text tooltip for multi-line clamped descriptions on vertical overflow', () => {
        const longDesc = 'Severe oil seepage observed around shaft seal housing during night shift run.';
        render(
            <>
                <GlobalTruncatedTooltip />
                <p data-testid="clamped-desc" className="line-clamp-2">
                    {longDesc}
                </p>
            </>,
        );

        const clamped = screen.getByTestId('clamped-desc');
        mockSizes(clamped, { scrollWidth: 220, clientWidth: 220, scrollHeight: 64, clientHeight: 32 });

        fireEvent.mouseOver(clamped);
        expect(screen.getByTestId('global-truncated-tooltip').textContent).toBe(longDesc);

        fireEvent.scroll(window);
        expect(screen.queryByTestId('global-truncated-tooltip')).toBeNull();
    });

    it('detects truncated spans inside <button> when Chromium hit-tests the outer button element', () => {
        const fullTitle = 'Cooling Water Leakage from Mould Cooling Line';
        render(
            <>
                <GlobalTruncatedTooltip />
                <table>
                    <tbody>
                        <tr>
                            <td>
                                <button type="button" data-testid="outer-btn">
                                    <span data-testid="code-span" className="block truncate">GENR/0004</span>
                                    <span data-testid="title-span" className="block truncate">{fullTitle}</span>
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </>,
        );

        const outerBtn = screen.getByTestId('outer-btn');
        const codeSpan = screen.getByTestId('code-span');
        const titleSpan = screen.getByTestId('title-span');
        mockSizes(codeSpan, { scrollWidth: 80, clientWidth: 196 });
        mockSizes(titleSpan, { scrollWidth: 320, clientWidth: 196 });

        fireEvent.mouseOver(outerBtn, { clientX: 120, clientY: 130 });
        expect(screen.getByTestId('global-truncated-tooltip').textContent).toBe(fullTitle);
    });

    it('shows dark hover tooltip immediately for badges with data-hover-tooltip (Condition, Stage, Progress, Priority)', () => {
        render(
            <>
                <GlobalTruncatedTooltip />
                <table>
                    <tbody>
                        <tr>
                            <td>
                                <span data-testid="condition-badge" data-hover-tooltip="Machine fully down. No production.">
                                    Breakdown
                                </span>
                            </td>
                            <td>
                                <button
                                    type="button"
                                    data-testid="stage-badge"
                                    data-hover-tooltip="Request raised. Maintenance has not yet confirmed the plan."
                                >
                                    To Acknowledge
                                </button>
                            </td>
                            <td>
                                <span data-testid="progress-badge" data-hover-tooltip="Spares needed; ordered or being ordered.">
                                    Spares Awaited
                                </span>
                            </td>
                            <td>
                                <span data-testid="priority-badge" data-hover-tooltip="High priority — urgent repair needed as soon as possible.">
                                    HIGH
                                </span>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </>,
        );

        fireEvent.mouseOver(screen.getByTestId('condition-badge'));
        expect(screen.getByTestId('global-truncated-tooltip').textContent).toBe('Machine fully down. No production.');

        fireEvent.mouseOver(screen.getByTestId('stage-badge'));
        expect(screen.getByTestId('global-truncated-tooltip').textContent).toBe('Request raised. Maintenance has not yet confirmed the plan.');

        fireEvent.mouseOver(screen.getByTestId('progress-badge'));
        expect(screen.getByTestId('global-truncated-tooltip').textContent).toBe('Spares needed; ordered or being ordered.');

        fireEvent.mouseOver(screen.getByTestId('priority-badge'));
        expect(screen.getByTestId('global-truncated-tooltip').textContent).toBe('High priority — urgent repair needed as soon as possible.');
    });

    it('updates tooltip text dynamically between Click to deactivate and Click to activate', () => {
        const ToggleProbe = () => {
            const [isActive, setIsActive] = React.useState(true);
            return (
                <>
                    <GlobalTruncatedTooltip />
                    <button
                        type="button"
                        data-testid="status-toggle"
                        data-hover-tooltip={isActive ? 'Click to deactivate' : 'Click to activate'}
                        onClick={() => setIsActive((v) => !v)}
                    >
                        {isActive ? 'Active' : 'Deactivated'}
                    </button>
                </>
            );
        };

        render(<ToggleProbe />);
        const btn = screen.getByTestId('status-toggle');

        fireEvent.mouseOver(btn);
        expect(screen.getByTestId('global-truncated-tooltip').textContent).toBe('Click to deactivate');

        fireEvent.click(btn);
        fireEvent.mouseMove(btn);
        expect(screen.getByTestId('global-truncated-tooltip').textContent).toBe('Click to activate');
    });
});

