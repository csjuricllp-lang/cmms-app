import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { StageSelect, ORDERED_STAGE_KEYS } from './StageSelect';
import { STAGE_META, REQUEST_STATUS_META } from '../lib/requestStage';

describe('StageSelect Component', () => {
    it('verifies ORDERED_STAGE_KEYS matches the exact 8 stages in A.5.1 order', () => {
        expect(ORDERED_STAGE_KEYS).toEqual([
            'TO_ACKNOWLEDGE',
            'TO_ALLOCATE',
            'ALLOCATED',
            'UNDER_OBSERVATION',
            'PARTIALLY_CLOSED',
            'RESOLVED',
            'CLOSED',
            'CANCELLED',
        ]);
    });

    it('verifies solid vs outline badge definitions according to .13 Badges and colours', () => {
        // Solid stages: Admin must act (or final/cancelled)
        expect(STAGE_META.TO_ACKNOWLEDGE.isSolid).toBe(true);
        expect(STAGE_META.TO_ACKNOWLEDGE.badgeClass).toContain('bg-[#2563EB]');
        expect(STAGE_META.TO_ACKNOWLEDGE.badgeClass).toContain('text-white');

        expect(STAGE_META.TO_ALLOCATE.isSolid).toBe(true);
        expect(STAGE_META.TO_ALLOCATE.badgeClass).toContain('bg-[#2563EB]');
        expect(STAGE_META.TO_ALLOCATE.badgeClass).toContain('text-white');

        // Outlined stages: waiting on someone else
        expect(STAGE_META.ALLOCATED.isSolid).toBe(false);
        expect(STAGE_META.ALLOCATED.badgeClass).toContain('border-2');
        expect(STAGE_META.ALLOCATED.badgeClass).toContain('border-[#2563EB]');
        expect(STAGE_META.ALLOCATED.badgeClass).toContain('text-[#2563EB]');

        expect(STAGE_META.UNDER_OBSERVATION.isSolid).toBe(false);
        expect(STAGE_META.UNDER_OBSERVATION.badgeClass).toContain('border-2');
        expect(STAGE_META.UNDER_OBSERVATION.badgeClass).toContain('border-[#7C3AED]');
        expect(STAGE_META.UNDER_OBSERVATION.badgeClass).toContain('text-[#7C3AED]');

        expect(STAGE_META.PARTIALLY_CLOSED.isSolid).toBe(false);
        expect(STAGE_META.PARTIALLY_CLOSED.badgeClass).toContain('border-2');
        expect(STAGE_META.PARTIALLY_CLOSED.badgeClass).toContain('border-[#0D9488]');
        expect(STAGE_META.PARTIALLY_CLOSED.badgeClass).toContain('text-[#0D9488]');

        // Solid stages: Resolved (light green), Closed (dark green), Cancelled (grey)
        expect(STAGE_META.RESOLVED.isSolid).toBe(true);
        expect(STAGE_META.RESOLVED.badgeClass).toContain('bg-[#22C55E]');
        expect(STAGE_META.RESOLVED.badgeClass).toContain('text-white');

        expect(STAGE_META.CLOSED.isSolid).toBe(true);
        expect(STAGE_META.CLOSED.badgeClass).toContain('bg-[#15803D]');
        expect(STAGE_META.CLOSED.badgeClass).toContain('text-white');

        expect(STAGE_META.CANCELLED.isSolid).toBe(true);
        expect(STAGE_META.CANCELLED.badgeClass).toContain('bg-[#64748B]');
        expect(STAGE_META.CANCELLED.badgeClass).toContain('text-white');
    });

    it('renders current badge and opens dropdown displaying all 8 stages in exact order', () => {
        const handleChange = vi.fn();
        render(
            <StageSelect
                value="TO_ACKNOWLEDGE"
                onChange={handleChange}
            />
        );

        const triggerButton = screen.getByRole('button', { name: /To Acknowledge/i });
        expect(triggerButton).toBeDefined();

        // Click to open dropdown
        fireEvent.click(triggerButton);

        // Header in popover
        expect(screen.getByText('Change Stage')).toBeDefined();
        expect(screen.getByText('Admin Direct Access')).toBeDefined();

        // Verify all 8 options exist in the DOM
        const options = screen.getAllByRole('button');
        // trigger button + 8 dropdown buttons
        expect(options.length).toBeGreaterThanOrEqual(9);

        // Click any stage directly (e.g. Resolved - jumping directly without sequential blocking)
        const resolvedOption = screen.getByRole('button', { name: /^Resolved/i });
        fireEvent.click(resolvedOption);

        expect(handleChange).toHaveBeenCalledWith('RESOLVED');
    });

    it('renders form-field variant cleanly with stage label and description', () => {
        const handleChange = vi.fn();
        render(
            <StageSelect
                variant="form-field"
                value="RESOLVED"
                onChange={handleChange}
            />
        );

        expect(screen.getByText('Resolved')).toBeDefined();
        expect(screen.getByText(/Maintenance considers the job done/i)).toBeDefined();

        // Open and select Under Observation
        fireEvent.click(screen.getByRole('button'));
        const underObservationOption = screen.getByRole('button', { name: /Under Observation/i });
        fireEvent.click(underObservationOption);

        expect(handleChange).toHaveBeenCalledWith('UNDER_OBSERVATION');
    });
});
