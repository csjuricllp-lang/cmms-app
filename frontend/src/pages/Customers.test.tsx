import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CustomersPage } from './Customers';
import React from 'react';
import { api } from '../lib/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const createTestQueryClient = () => new QueryClient({
    defaultOptions: {
        queries: { retry: false },
    },
});

const renderWithClient = (ui: React.ReactElement) => {
    const testQueryClient = createTestQueryClient();
    return render(
        <QueryClientProvider client={testQueryClient}>
            {ui}
        </QueryClientProvider>
    );
};

const mockCustomers = [
    {
        id: 'cust-1',
        name: 'Acme Corporation',
        address: '123 Main St, Springfield',
        phone: '555-1234',
        email: 'contact@acme.com',
        type: 'External',
        website: 'www.acme.com',
        createdAt: '2026-01-01T00:00:00.000Z',
        hourlyRate: 150
    },
    {
        id: 'cust-2',
        name: 'Stark Industries',
        address: '10880 Malibu Point, Malibu',
        phone: '555-9999',
        email: 'info@stark.com',
        type: 'Internal',
        website: 'www.stark.com',
        createdAt: '2026-02-01T00:00:00.000Z',
        hourlyRate: 200
    }
];

vi.mock('../lib/api', () => ({
    api: {
        get: vi.fn(),
        post: vi.fn(),
        delete: vi.fn(),
        patch: vi.fn()
    }
}));

vi.mock('react-router-dom', () => ({
    useNavigate: () => vi.fn(),
    useSearchParams: () => [new URLSearchParams(), vi.fn()]
}));

vi.mock('../hooks/useMediaQuery', () => ({
    useMediaQuery: () => false
}));

describe('CustomersPage Multiselection and Bulk Deletion', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        (api.get as any).mockImplementation((url: string) => {
            if (url === '/customers') {
                return Promise.resolve({ data: mockCustomers });
            }
            return Promise.resolve({ data: [] });
        });
        (api.post as any).mockResolvedValue({ data: { count: 2, message: '2 customers archived successfully' } });
    });

    it('renders the Customers page header and customers list', async () => {
        renderWithClient(<CustomersPage />);
        expect(screen.getByRole('heading', { name: 'Customers' })).toBeDefined();
        expect(await screen.findByText('Acme Corporation')).toBeDefined();
        expect(screen.getByText('Stark Industries')).toBeDefined();
    });

    it('allows multiselecting customers and displays bulk actions dock with selected count', async () => {
        renderWithClient(<CustomersPage />);
        expect(await screen.findByText('Acme Corporation')).toBeDefined();

        // Initially no items selected
        expect(screen.queryByTestId('bulk-actions-dock')).toBeNull();

        // Select the first customer
        const cust1Checkbox = screen.getByTestId('select-customer-checkbox-cust-1');
        fireEvent.click(cust1Checkbox);

        // Dock should now be visible with count 1
        expect(screen.getByTestId('bulk-actions-dock')).toBeDefined();
        expect(screen.getByText('1 selected')).toBeDefined();
        expect(screen.getByText('1 CUSTOMER SELECTED')).toBeDefined();

        // Select the second customer
        const cust2Checkbox = screen.getByTestId('select-customer-checkbox-cust-2');
        fireEvent.click(cust2Checkbox);

        expect(screen.getByText('2 selected')).toBeDefined();
        expect(screen.getByText('2 CUSTOMERS SELECTED')).toBeDefined();
    });

    it('select all toggles all customers and deselects all when clicked again', async () => {
        renderWithClient(<CustomersPage />);
        expect(await screen.findByText('Acme Corporation')).toBeDefined();

        const selectAllCheckbox = screen.getByTestId('select-all-customers-checkbox');
        fireEvent.click(selectAllCheckbox);

        // Both customers should now be selected
        expect(screen.getByText('2 selected')).toBeDefined();
        expect(screen.getByText('2 CUSTOMERS SELECTED')).toBeDefined();

        // Click again to deselect all
        fireEvent.click(selectAllCheckbox);
        expect(screen.queryByText('selected')).toBeNull();
    });

    it('clears selection when Clear button is clicked', async () => {
        renderWithClient(<CustomersPage />);
        expect(await screen.findByText('Acme Corporation')).toBeDefined();

        const cust1Checkbox = screen.getByTestId('select-customer-checkbox-cust-1');
        fireEvent.click(cust1Checkbox);

        expect(screen.getByTestId('bulk-actions-dock')).toBeDefined();

        const clearBtn = screen.getByRole('button', { name: 'Clear' });
        fireEvent.click(clearBtn);

        expect(screen.queryByText('selected')).toBeNull();
    });

    it('clicking delete selected opens confirmation modal and confirms bulk deletion', async () => {
        renderWithClient(<CustomersPage />);
        expect(await screen.findByText('Acme Corporation')).toBeDefined();

        // Select customer 1
        const cust1Checkbox = screen.getByTestId('select-customer-checkbox-cust-1');
        fireEvent.click(cust1Checkbox);

        // Click delete selected in the dock
        const dockDeleteBtn = screen.getByTestId('dock-delete-button');
        fireEvent.click(dockDeleteBtn);

        // Confirmation modal should be visible
        expect(screen.getByText('Delete Customers')).toBeDefined();
        expect(screen.getByText(/Are you sure you want to delete 1 selected customer\? This action will archive them\./i)).toBeDefined();

        // Click Confirm/Delete in the modal
        const confirmBtn = screen.getByRole('button', { name: 'Delete' });
        await act(async () => {
            fireEvent.click(confirmBtn);
        });

        expect(api.post).toHaveBeenCalledWith('/customers/bulk-delete', { ids: ['cust-1'] });
    });

    it('renders data-hover-tooltip attributes across table cells and checkboxes for rich hover reading', async () => {
        const { container } = renderWithClient(<CustomersPage />);
        expect(await screen.findByText('Acme Corporation')).toBeDefined();

        const tooltips = container.querySelectorAll('[data-hover-tooltip]');
        expect(tooltips.length).toBeGreaterThan(0);

        // Customer Name tooltip
        const nameTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('Customer: Acme Corporation'));
        expect(nameTooltip).toBeDefined();

        // Customer Address tooltip
        const addrTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('Billing / Facility Address: 123 Main St, Springfield'));
        expect(addrTooltip).toBeDefined();

        // Customer Type tooltip
        const typeTooltip = Array.from(tooltips).find(el => el.getAttribute('data-hover-tooltip')?.includes('Classification: External account'));
        expect(typeTooltip).toBeDefined();
    });
});
