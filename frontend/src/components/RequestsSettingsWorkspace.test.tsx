import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@testing-library/jest-dom';
import { RequestsSettingsWorkspace } from './RequestsSettingsWorkspace';

vi.mock('../lib/api', () => ({
    api: {
        get: vi.fn().mockResolvedValue({
            data: {
                fieldSettings: {
                    title: { create: 'Required', approve: 'Required' },
                    description: { create: 'Optional', approve: 'Optional' }
                },
                formTasks: [
                    { id: 'task-1', label: 'Is power disconnected?', type: 'checklist', isRequired: true }
                ],
                requestPortals: [
                    { id: 'portal-1', name: 'Plant 1 Guest Portal', customUrl: 'plant-1', type: 'general' }
                ]
            }
        }),
        patch: vi.fn().mockResolvedValue({ data: { success: true } })
    }
}));

vi.mock('../hooks/useData', () => ({
    useCategoriesByType: () => ({
        data: [{ id: 'cat-1', name: 'Electrical' }],
        createCategory: { mutate: vi.fn() },
        updateCategory: { mutate: vi.fn() },
        deleteCategory: { mutate: vi.fn() }
    }),
    useAssets: () => ({
        data: [{ id: 'ast-1', name: 'CNC Lathe 1' }],
        isLoading: false
    }),
    useLocations: () => ({
        data: [{ id: 'loc-1', name: 'Main Plant' }],
        isLoading: false
    })
}));

vi.mock('../hooks/useWorkflows', () => ({
    useWorkflows: () => ({
        workflows: [{ id: 'wf-1', name: 'Auto Route HVAC', trigger: 'On Request Created', isActive: true }],
        createWorkflow: { mutateAsync: vi.fn() },
        updateWorkflow: { mutate: vi.fn() },
        deleteWorkflow: { mutate: vi.fn() }
    })
}));

describe('RequestsSettingsWorkspace Component', () => {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } }
    });

    const renderComponent = (onBack = vi.fn()) => {
        return render(
            <QueryClientProvider client={queryClient}>
                <RequestsSettingsWorkspace onBack={onBack} />
            </QueryClientProvider>
        );
    };

    it('renders the header and tabs correctly', async () => {
        const onBack = vi.fn();
        renderComponent(onBack);

        expect(await screen.findByText('Configuration - Request Board')).toBeInTheDocument();
        expect(screen.getByText('Governance')).toBeInTheDocument();
        expect(screen.getByText('Form Fields & Logic')).toBeInTheDocument();
        expect(screen.getByText('Custom Questions')).toBeInTheDocument();
        expect(screen.getByText('Public Portals')).toBeInTheDocument();
        expect(screen.getByText('Categories')).toBeInTheDocument();
        expect(screen.getByText('Triage Workflows')).toBeInTheDocument();
    });

    it('renders the field properties table with Create and Approval options', async () => {
        renderComponent();

        expect(await screen.findByText('Problem')).toBeInTheDocument();
        expect(screen.getByText('Details of the Problem')).toBeInTheDocument();
        expect(screen.getByText('Priority')).toBeInTheDocument();
        expect(screen.getByText('During Create (Requester)')).toBeInTheDocument();
        expect(screen.getByText('During Approval (Triage)')).toBeInTheDocument();
    });

    it('navigates to Custom Questions and Public Portals tabs', async () => {
        renderComponent();

        // Switch to Custom Questions
        const questionsTab = await screen.findByText('Custom Questions');
        fireEvent.click(questionsTab);
        expect(await screen.findByText('Intake Questionnaire & Tasks')).toBeInTheDocument();

        // Switch to Public Portals
        const portalsTab = screen.getByText('Public Portals');
        fireEvent.click(portalsTab);
        expect(await screen.findByText('External & Public Request Portals')).toBeInTheDocument();
    });

    it('calls onBack callback when Back to Registry button is clicked', async () => {
        const onBack = vi.fn();
        renderComponent(onBack);

        const backBtns = await screen.findAllByRole('button', { name: /Back to Request Board/i });
        fireEvent.click(backBtns[0]);
        expect(onBack).toHaveBeenCalled();
    });

    it('manages Table Heads & Columns tab, allows adding custom table head', async () => {
        renderComponent();

        const columnsTab = await screen.findByText('Table Heads & Columns');
        fireEvent.click(columnsTab);

        expect(await screen.findByText('Registry Table Heads & Columns Governance')).toBeInTheDocument();
        expect(screen.getByText('Add New Table Head')).toBeInTheDocument();

        const input = screen.getByPlaceholderText(/Enter table head name/i);
        fireEvent.change(input, { target: { value: 'Vendor' } });

        const addBtn = screen.getByRole('button', { name: /Add Table Head/i });
        fireEvent.click(addBtn);

        expect((await screen.findAllByText('Vendor')).length).toBeGreaterThanOrEqual(1);
        expect(screen.getByRole('button', { name: /Delete Vendor table head/i })).toBeInTheDocument();
    });

    it('allows admin to customize table column freezing count with stepper and presets', async () => {
        renderComponent();

        const columnsTab = await screen.findByText('Table Heads & Columns');
        fireEvent.click(columnsTab);

        expect(await screen.findByText(/Table Column Freezing & Sticky Headers/i)).toBeInTheDocument();
        const display = screen.getByTestId('freeze-count-display');
        expect(display.textContent?.trim()).toBe('3');

        // Increase with + button
        const incBtn = screen.getByRole('button', { name: /Freeze one more column/i });
        fireEvent.click(incBtn);
        expect(display.textContent?.trim()).toBe('4');

        // Wait for mutation to settle
        await waitFor(() => expect(incBtn).not.toBeDisabled());

        // Click preset "Request Only (1)"
        const preset1 = screen.getByRole('button', { name: /Request Only \(1\)/i });
        fireEvent.click(preset1);
        expect(display.textContent?.trim()).toBe('1');

        await waitFor(() => expect(preset1).not.toBeDisabled());

        // Click Reset to Default (3)
        const resetBtn = screen.getByRole('button', { name: /Reset to Default \(3\)/i });
        fireEvent.click(resetBtn);
        expect(display.textContent?.trim()).toBe('3');
    });
});
