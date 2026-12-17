import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { RescheduleJobCardModal } from './RescheduleJobCardModal';
import { api } from '../lib/api';

vi.mock('../lib/api', () => ({
    api: {
        patch: vi.fn()
    }
}));

vi.mock('react-hot-toast', () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn()
    }
}));

describe('RescheduleJobCardModal (Section D.4)', () => {
    const mockWo = {
        id: 'wo-123',
        workOrderNo: 42,
        title: 'Moulding Press Main Pump Overhaul',
        dueDate: '2026-11-20T14:00:00.000Z',
        customFields: {
            originalDueDate: '2026-11-18T14:00:00.000Z',
            dueDateChangeReason: 'Spares Awaited',
            dueDateHistory: [
                {
                    previousDueDate: '2026-11-18T14:00:00.000Z',
                    newDueDate: '2026-11-20T14:00:00.000Z',
                    reason: 'Spares Awaited',
                    changedAt: '2026-11-17T10:00:00.000Z'
                }
            ]
        }
    };

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renders baseline due date, original promised target, and D.4 reasons', () => {
        render(
            <RescheduleJobCardModal
                isOpen={true}
                onClose={vi.fn()}
                workOrder={mockWo}
            />
        );

        // Header info
        expect(screen.getByText('Reschedule Due By')).toBeDefined();
        expect(screen.getByText('Admin Only')).toBeDefined();
        expect(screen.getByText(/Job #42 • Moulding Press Main Pump Overhaul/)).toBeDefined();

        // Baseline & Original Promised Target
        expect(screen.getByText('Current Due By:')).toBeDefined();
        expect(screen.getByText('Original Promised Target:')).toBeDefined();

        // Reason dropdown should include 'Spares Awaited'
        const select = screen.getByRole('combobox');
        expect(select).toBeDefined();
        expect(screen.getByRole('option', { name: 'Spares Awaited' })).toBeDefined();
        expect(screen.getByRole('option', { name: 'Machine Not Released by Production' })).toBeDefined();
        expect(screen.getByRole('option', { name: 'Technician on Emergency Breakdown' })).toBeDefined();

        // Previous audits history
        expect(screen.getByText(/Previous Rescheduling Audits \(1\)/)).toBeDefined();
        expect(screen.getByText('Reason: Spares Awaited')).toBeDefined();
    });

    it('submits reschedule with mandatory reason to api.patch', async () => {
        (api.patch as any).mockResolvedValueOnce({
            data: {
                ...mockWo,
                dueDate: '2026-11-25T18:00:00.000Z'
            }
        });

        const onSuccess = vi.fn();
        const onClose = vi.fn();

        render(
            <RescheduleJobCardModal
                isOpen={true}
                onClose={onClose}
                workOrder={mockWo}
                onSuccess={onSuccess}
            />
        );

        const submitBtn = screen.getByRole('button', { name: /Save & Reschedule/i });
        fireEvent.click(submitBtn);

        await waitFor(() => {
            expect(api.patch).toHaveBeenCalledWith(
                '/work-orders/wo-123',
                expect.objectContaining({
                    dueDateChangeReason: 'Spares Awaited'
                })
            );
            expect(onSuccess).toHaveBeenCalled();
            expect(onClose).toHaveBeenCalled();
        });
    });

    it('validates that "Other" reason requires detailed explanation', async () => {
        render(
            <RescheduleJobCardModal
                isOpen={true}
                onClose={vi.fn()}
                workOrder={mockWo}
            />
        );

        const select = screen.getByRole('combobox');
        fireEvent.change(select, { target: { value: 'Other (Specify Reason Below)' } });

        const submitBtn = screen.getByRole('button', { name: /Save & Reschedule/i });
        fireEvent.click(submitBtn);

        await waitFor(() => {
            expect(screen.getByText(/Please describe the reason when selecting "Other"/i)).toBeDefined();
            expect(api.patch).not.toHaveBeenCalled();
        });
    });
});

