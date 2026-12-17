import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ChecklistsPage } from './Checklists';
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

const mockChecklists = [
    {
        id: 'chk-1',
        title: 'Daily Forklift Inspection',
        description: 'Comprehensive pre-shift check for electric and LPG forklifts.',
        items: [
            { id: 'item-1', task: 'Check tire pressure', dataType: 'BOOLEAN' },
            { id: 'item-2', task: 'Test brakes and horn', dataType: 'BOOLEAN' }
        ],
        tags: ['Safety', 'Daily']
    },
    {
        id: 'chk-2',
        title: 'HVAC Monthly Maintenance',
        description: 'Filter replacement and coil inspection routine.',
        items: [
            { id: 'item-3', task: 'Replace pleated air filters', dataType: 'BOOLEAN' },
            { id: 'item-4', task: 'Inspect compressor belts', dataType: 'BOOLEAN' }
        ],
        tags: ['HVAC', 'Monthly']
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

describe('ChecklistsPage Multiselection and Bulk Deletion', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        (api.get as any).mockImplementation((url: string) => {
            if (url === '/checklists') {
                return Promise.resolve({ data: mockChecklists });
            }
            return Promise.resolve({ data: [] });
        });
        (api.post as any).mockResolvedValue({ data: { count: 2, message: '2 checklists deleted successfully' } });
    });

    it('renders the Checklists page header and checklists list', async () => {
        renderWithClient(<ChecklistsPage />);
        expect(screen.getByRole('heading', { name: 'Checklists' })).toBeDefined();
        expect(await screen.findByText('Daily Forklift Inspection')).toBeDefined();
        expect(screen.getByText('HVAC Monthly Maintenance')).toBeDefined();
    });

    it('allows multiselecting checklists and displays bulk actions dock with selected count', async () => {
        renderWithClient(<ChecklistsPage />);
        expect(await screen.findByText('Daily Forklift Inspection')).toBeDefined();

        // Initially no items selected
        expect(screen.queryByTestId('bulk-actions-dock')).toBeNull();

        // Select the first checklist
        const chk1Checkbox = screen.getByTestId('select-checklist-checkbox-chk-1');
        fireEvent.click(chk1Checkbox);

        // Dock should now be visible with count 1
        expect(screen.getByTestId('bulk-actions-dock')).toBeDefined();
        expect(screen.getByText('1 selected')).toBeDefined();
        expect(screen.getByText('1 CHECKLIST SELECTED')).toBeDefined();

        // Select the second checklist
        const chk2Checkbox = screen.getByTestId('select-checklist-checkbox-chk-2');
        fireEvent.click(chk2Checkbox);

        expect(screen.getByText('2 selected')).toBeDefined();
        expect(screen.getByText('2 CHECKLISTS SELECTED')).toBeDefined();
    });

    it('select all toggles all checklists and deselects all when clicked again', async () => {
        renderWithClient(<ChecklistsPage />);
        expect(await screen.findByText('Daily Forklift Inspection')).toBeDefined();

        const selectAllCheckbox = screen.getByTestId('select-all-checklists-checkbox');
        fireEvent.click(selectAllCheckbox);

        // Both checklists should now be selected
        expect(screen.getByText('2 selected')).toBeDefined();
        expect(screen.getByText('2 CHECKLISTS SELECTED')).toBeDefined();

        // Click again to deselect all
        fireEvent.click(selectAllCheckbox);
        expect(screen.queryByText('selected')).toBeNull();
    });

    it('clears selection when Clear button is clicked', async () => {
        renderWithClient(<ChecklistsPage />);
        expect(await screen.findByText('Daily Forklift Inspection')).toBeDefined();

        const chk1Checkbox = screen.getByTestId('select-checklist-checkbox-chk-1');
        fireEvent.click(chk1Checkbox);

        expect(screen.getByTestId('bulk-actions-dock')).toBeDefined();

        const clearBtn = screen.getByRole('button', { name: 'Clear' });
        fireEvent.click(clearBtn);

        expect(screen.queryByText('selected')).toBeNull();
    });

    it('clicking delete selected opens confirmation modal and confirms bulk deletion', async () => {
        renderWithClient(<ChecklistsPage />);
        expect(await screen.findByText('Daily Forklift Inspection')).toBeDefined();

        // Select checklist 1
        const chk1Checkbox = screen.getByTestId('select-checklist-checkbox-chk-1');
        fireEvent.click(chk1Checkbox);

        // Click delete selected in the dock
        const dockDeleteBtn = screen.getByTestId('dock-delete-button');
        fireEvent.click(dockDeleteBtn);

        // Confirmation modal should be visible
        expect(screen.getByText('Delete Checklists')).toBeDefined();
        expect(screen.getByText(/Are you sure you want to delete 1 selected checklist\? This action will archive them\./i)).toBeDefined();

        // Click Confirm/Delete in the modal
        const confirmBtn = screen.getByRole('button', { name: 'Delete' });
        await act(async () => {
            fireEvent.click(confirmBtn);
        });

        expect(api.post).toHaveBeenCalledWith('/checklists/bulk-delete', { ids: ['chk-1'] });
    });
});
