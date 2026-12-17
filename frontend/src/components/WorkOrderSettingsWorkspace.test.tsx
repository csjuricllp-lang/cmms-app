import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@testing-library/jest-dom';
import { WorkOrderSettingsWorkspace } from './WorkOrderSettingsWorkspace';

vi.mock('../lib/api', () => ({
    api: {
        get: vi.fn().mockImplementation((url: string) => {
            if (url === '/settings') {
                return Promise.resolve({
                    data: [
                        { key: 'wo.default_table_freeze_count', value: '3' },
                        { key: 'wo.default_filter_columns', value: JSON.stringify(['asset', 'progress', 'priority']) }
                    ]
                });
            }
            if (url === '/categories') return Promise.resolve({ data: [] });
            if (url === '/custom-statuses') return Promise.resolve({ data: [] });
            return Promise.resolve({ data: [] });
        }),
        post: vi.fn().mockResolvedValue({ data: { success: true } }),
        patch: vi.fn().mockResolvedValue({ data: { success: true } }),
        delete: vi.fn().mockResolvedValue({ data: { success: true } }),
    }
}));

vi.mock('../hooks/useAssetSettings', () => ({
    useAssetSettings: () => ({
        fields: { data: [] },
        deleteField: { mutate: vi.fn() }
    })
}));

vi.mock('../hooks/useFailureCodes', () => ({
    useFailureCodes: () => ({
        failureCodes: { data: [] },
        createFailureCode: { mutate: vi.fn() },
        updateFailureCode: { mutate: vi.fn() },
        deleteFailureCode: { mutate: vi.fn() }
    })
}));

describe('WorkOrderSettingsWorkspace Component', () => {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } }
    });

    const renderComponent = () => {
        return render(
            <QueryClientProvider client={queryClient}>
                <WorkOrderSettingsWorkspace />
            </QueryClientProvider>
        );
    };

    it('renders navigation tabs including Table & Filters', () => {
        renderComponent();
        expect(screen.getByText('General')).toBeDefined();
        expect(screen.getByText('Configuration')).toBeDefined();
        expect(screen.getByText('Table & Filters')).toBeDefined();
    });

    it('navigates to Table & Filters tab and displays governance options', async () => {
        renderComponent();
        const tab = screen.getByText('Table & Filters');
        fireEvent.click(tab);

        expect(screen.getByText('Work Order Registry Table Heads & Filters Governance')).toBeDefined();
        expect(screen.getByText('Default Filter Bar Columns')).toBeDefined();
        expect(screen.getByText('Table Column Freezing & Sticky Headers')).toBeDefined();
        expect(screen.getByText('Default Table Columns & Ordering')).toBeDefined();
    });

    it('allows changing freeze count with quick presets', async () => {
        renderComponent();
        fireEvent.click(screen.getByText('Table & Filters'));

        const preset4 = screen.getByText('First 4 Columns');
        fireEvent.click(preset4);

        expect(screen.getAllByText('4').length).toBeGreaterThan(0);
    });
});
