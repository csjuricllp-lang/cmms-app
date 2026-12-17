import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { VendorsPage } from './Vendors';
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

const mockVendors = [
    {
        id: 'vendor-1',
        name: 'McMaster-Carr Supply',
        contactName: 'Jane Smith',
        type: 'Supplier',
        address: '9630 Norwalk Boulevard, Santa Fe Springs, CA 90670',
        email: 'sales@mcmaster.com',
        phone: '555-0199',
        specialties: ['Hardware', 'Fasteners'],
        isFavorite: false
    },
    {
        id: 'vendor-2',
        name: 'Grainger Industrial Supply',
        contactName: 'Bob Jones',
        type: 'Vendor',
        address: '100 Grainger Pkwy, Lake Forest, IL 60045',
        email: 'contact@grainger.com',
        phone: '555-0188',
        specialties: ['Safety', 'Electrical'],
        isFavorite: true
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
    useNavigate: () => vi.fn()
}));

vi.mock('../hooks/useMediaQuery', () => ({
    useMediaQuery: () => false
}));

const permissions = { current: ['vendors.read', 'vendors.create', 'vendors.update', 'vendors.delete'] };
vi.mock('../hooks/useUserRole', () => ({
    useUserRole: () => ({ hasPermission: (p: string) => permissions.current.includes(p) })
}));

describe('VendorsPage Multiselection and Bulk Deletion', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        (api.get as any).mockResolvedValue({ data: mockVendors });
        (api.post as any).mockResolvedValue({ data: { success: true } });
        (api.delete as any).mockResolvedValue({ data: { success: true } });
    });

    it('renders the Providers page heading and results', async () => {
        renderWithClient(<VendorsPage />);
        expect(screen.getByText('Providers')).toBeDefined();
        expect(await screen.findByText('McMaster-Carr Supply')).toBeDefined();
        expect(screen.getByText('Grainger Industrial Supply')).toBeDefined();
    });

    it('allows multiselecting providers and displays bulk actions dock with selected count', async () => {
        renderWithClient(<VendorsPage />);
        expect(await screen.findByText('McMaster-Carr Supply')).toBeDefined();

        // Initially no items selected
        expect(screen.queryByTestId('bulk-actions-dock')).toBeNull();

        // Select the first provider
        const vendor1Checkbox = screen.getByTestId('select-vendor-checkbox-vendor-1');
        fireEvent.click(vendor1Checkbox);

        // Dock should now be visible with count 1
        expect(screen.getByTestId('bulk-actions-dock')).toBeDefined();
        expect(screen.getByText('1 selected')).toBeDefined();

        // Select the second provider
        const vendor2Checkbox = screen.getByTestId('select-vendor-checkbox-vendor-2');
        fireEvent.click(vendor2Checkbox);

        expect(screen.getByText('2 selected')).toBeDefined();
    });

    it('select all toggles all providers and deselects all when clicked again', async () => {
        renderWithClient(<VendorsPage />);
        expect(await screen.findByText('McMaster-Carr Supply')).toBeDefined();

        const selectAllButton = screen.getByTestId('toggle-all-button');
        fireEvent.click(selectAllButton);

        // Both providers should now be selected
        expect(screen.getByText('2 selected')).toBeDefined();

        // Click again to deselect all
        fireEvent.click(selectAllButton);
        expect(screen.queryByText('selected')).toBeNull();
    });

    it('clicking delete selected opens confirmation modal and confirms bulk deletion', async () => {
        renderWithClient(<VendorsPage />);
        expect(await screen.findByText('McMaster-Carr Supply')).toBeDefined();

        // Select provider 1
        const vendor1Checkbox = screen.getByTestId('select-vendor-checkbox-vendor-1');
        fireEvent.click(vendor1Checkbox);

        // Click delete selected in the dock
        const dockDeleteBtn = screen.getByTestId('dock-delete-button');
        fireEvent.click(dockDeleteBtn);

        // Confirmation modal should be visible
        expect(screen.getByText('Delete Providers')).toBeDefined();
        expect(screen.getByText(/Delete 1 selected provider\?/i)).toBeDefined();

        // Click Confirm/Delete in the modal
        const confirmBtn = screen.getByRole('button', { name: 'Delete' });
        await act(async () => {
            fireEvent.click(confirmBtn);
        });

        expect(api.post).toHaveBeenCalledWith('/vendors/bulk-delete', { ids: ['vendor-1'] });
    });

    it('search matches contact, trade and service, not just the name', async () => {
        renderWithClient(<VendorsPage />);
        expect(await screen.findByText('McMaster-Carr Supply')).toBeDefined();

        fireEvent.change(screen.getByPlaceholderText(/Search name, contact/i), { target: { value: 'electrical' } });
        expect(screen.queryByText('McMaster-Carr Supply')).toBeNull();
        expect(screen.getByText('Grainger Industrial Supply')).toBeDefined();

        fireEvent.change(screen.getByPlaceholderText(/Search name, contact/i), { target: { value: 'jane smith' } });
        expect(screen.getByText('McMaster-Carr Supply')).toBeDefined();
        expect(screen.queryByText('Grainger Industrial Supply')).toBeNull();
    });

    it('favourites filter shows only starred providers', async () => {
        renderWithClient(<VendorsPage />);
        expect(await screen.findByText('McMaster-Carr Supply')).toBeDefined();

        fireEvent.change(screen.getByTitle('Show'), { target: { value: 'favorites' } });
        expect(screen.queryByText('McMaster-Carr Supply')).toBeNull();
        expect(screen.getByText('Grainger Industrial Supply')).toBeDefined();
    });

    it('switches to grid view, keeps selection working and remembers the choice', async () => {
        localStorage.removeItem('providers-view');
        try {
            renderWithClient(<VendorsPage />);
            expect(await screen.findByText('McMaster-Carr Supply')).toBeDefined();
            expect(screen.queryByTestId('providers-grid')).toBeNull();

            fireEvent.click(screen.getByRole('button', { name: 'Grid view' }));
            expect(screen.getByTestId('providers-grid')).toBeDefined();
            expect(screen.getByText('McMaster-Carr Supply')).toBeDefined();
            expect(localStorage.getItem('providers-view')).toBe('grid');

            fireEvent.click(screen.getByTestId('select-vendor-checkbox-vendor-1'));
            expect(screen.getByTestId('bulk-actions-dock').textContent).toContain('1 selected');

            fireEvent.click(screen.getByRole('button', { name: 'List view' }));
            expect(screen.queryByTestId('providers-grid')).toBeNull();
            expect(localStorage.getItem('providers-view')).toBe('list');
        } finally {
            localStorage.removeItem('providers-view');
        }
    });

    it('does not show selection or delete controls without delete permission', async () => {
        permissions.current = ['vendors.read'];
        try {
            renderWithClient(<VendorsPage />);
            expect(await screen.findByText('McMaster-Carr Supply')).toBeDefined();
            expect(screen.queryByTestId('toggle-all-button')).toBeNull();
            expect(screen.queryByTestId('select-vendor-checkbox-vendor-1')).toBeNull();
            expect(screen.queryByText('Create Provider')).toBeNull();
        } finally {
            permissions.current = ['vendors.read', 'vendors.create', 'vendors.update', 'vendors.delete'];
        }
    });
});
