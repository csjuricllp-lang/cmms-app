import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { FilesPage } from './Files';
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

const mockDocuments = [
    {
        id: 'doc-1',
        filename: 'HVAC_Manual.pdf',
        url: '/files/serve/general/hvac.pdf',
        mimeType: 'application/pdf',
        size: 2048576,
        tags: ['Manual'],
        createdAt: '2026-10-15T10:00:00Z',
        uploadedBy: { user: { name: 'Alice Engineer', email: 'alice@example.com' } }
    },
    {
        id: 'doc-2',
        filename: 'Floor_Plan_Wiring.png',
        url: '/files/serve/general/plan.png',
        mimeType: 'image/png',
        size: 512000,
        tags: ['Blueprint'],
        createdAt: '2026-10-20T12:00:00Z',
        uploadedBy: { user: { name: 'Bob Tech', email: 'bob@example.com' } }
    }
];

vi.mock('../lib/api', () => ({
    api: {
        get: vi.fn(),
        post: vi.fn(),
        delete: vi.fn(),
        patch: vi.fn(),
        defaults: { baseURL: 'http://localhost:3001' }
    }
}));

vi.mock('react-router-dom', () => ({
    useNavigate: () => vi.fn(),
    useSearchParams: () => [new URLSearchParams(), vi.fn()]
}));

describe('FilesPage Multiselection, Preview and Bulk Deletion', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        (api.get as any).mockImplementation((url: string) => {
            if (url === '/documents') {
                return Promise.resolve({ data: mockDocuments });
            }
            return Promise.resolve({ data: [] });
        });
        (api.post as any).mockResolvedValue({ data: { count: 2, message: '2 documents deleted successfully' } });
    });

    it('renders the File Management header, table and document items', async () => {
        renderWithClient(<FilesPage />);
        expect(screen.getByText('File Management')).toBeDefined();
        expect(await screen.findByText('HVAC_Manual.pdf')).toBeDefined();
        expect(screen.getByText('Floor_Plan_Wiring.png')).toBeDefined();
        expect(screen.getByText('2 Results Returned')).toBeDefined();
    });

    it('opens file preview modal when clicking a file row in the table', async () => {
        renderWithClient(<FilesPage />);
        expect(await screen.findByText('HVAC_Manual.pdf')).toBeDefined();

        // Initially preview modal is closed
        expect(screen.queryByTestId('file-preview-modal')).toBeNull();

        // Click the row for HVAC_Manual.pdf
        const fileRow = screen.getByTestId('file-row-doc-1');
        fireEvent.click(fileRow);

        // Preview modal should open
        expect(screen.getByTestId('file-preview-modal')).toBeDefined();
        expect(screen.getAllByText('HVAC_Manual.pdf').length).toBeGreaterThanOrEqual(1);
    });

    it('opens file preview modal when clicking the preview eye button', async () => {
        renderWithClient(<FilesPage />);
        expect(await screen.findByText('Floor_Plan_Wiring.png')).toBeDefined();

        const previewBtn = screen.getByTestId('preview-file-btn-doc-2');
        fireEvent.click(previewBtn);

        expect(screen.getByTestId('file-preview-modal')).toBeDefined();
        expect(screen.getAllByText('Floor_Plan_Wiring.png').length).toBeGreaterThanOrEqual(1);
    });

    it('allows multiselecting files and displays bulk actions dock with selected count', async () => {
        renderWithClient(<FilesPage />);
        expect(await screen.findByText('HVAC_Manual.pdf')).toBeDefined();

        // Initially dock is hidden
        expect(screen.queryByTestId('bulk-actions-dock')).toBeNull();

        // Select the first file
        const doc1Checkbox = screen.getByTestId('select-file-checkbox-doc-1');
        fireEvent.click(doc1Checkbox);

        // Dock should be visible with count 1
        expect(screen.getByTestId('bulk-actions-dock')).toBeDefined();
        expect(screen.getByText('1 selected')).toBeDefined();
        expect(screen.getByText('1 FILE SELECTED')).toBeDefined();

        // Select the second file
        const doc2Checkbox = screen.getByTestId('select-file-checkbox-doc-2');
        fireEvent.click(doc2Checkbox);

        expect(screen.getByText('2 selected')).toBeDefined();
        expect(screen.getByText('2 FILES SELECTED')).toBeDefined();
    });

    it('select all toggles all files and deselects all when clicked again', async () => {
        renderWithClient(<FilesPage />);
        expect(await screen.findByText('HVAC_Manual.pdf')).toBeDefined();

        const selectAllCheckbox = screen.getByTestId('select-all-files-checkbox');
        fireEvent.click(selectAllCheckbox);

        // Both selected
        expect(screen.getByText('2 selected')).toBeDefined();
        expect(screen.getByText('2 FILES SELECTED')).toBeDefined();

        // Deselect all
        fireEvent.click(selectAllCheckbox);
        expect(screen.queryByText('selected')).toBeNull();
    });

    it('clears selection when Clear button is clicked', async () => {
        renderWithClient(<FilesPage />);
        expect(await screen.findByText('HVAC_Manual.pdf')).toBeDefined();

        const doc1Checkbox = screen.getByTestId('select-file-checkbox-doc-1');
        fireEvent.click(doc1Checkbox);

        expect(screen.getByTestId('bulk-actions-dock')).toBeDefined();

        const clearBtn = screen.getByRole('button', { name: 'Clear' });
        fireEvent.click(clearBtn);

        expect(screen.queryByText('selected')).toBeNull();
    });

    it('clicking delete selected opens confirmation modal and confirms bulk deletion', async () => {
        renderWithClient(<FilesPage />);
        expect(await screen.findByText('HVAC_Manual.pdf')).toBeDefined();

        // Select file 1
        const doc1Checkbox = screen.getByTestId('select-file-checkbox-doc-1');
        fireEvent.click(doc1Checkbox);

        // Click delete selected in the dock
        const dockDeleteBtn = screen.getByTestId('dock-delete-button');
        fireEvent.click(dockDeleteBtn);

        // Confirmation modal should be visible
        expect(screen.getByText('Delete Files')).toBeDefined();
        expect(screen.getByText(/Are you sure you want to permanently delete 1 selected file\?/i)).toBeDefined();

        // Click Confirm/Delete in the modal
        const confirmBtn = screen.getByRole('button', { name: 'Delete' });
        await act(async () => {
            fireEvent.click(confirmBtn);
        });

        expect(api.post).toHaveBeenCalledWith('/documents/bulk-delete', { ids: ['doc-1'] });
    });

    it('switches between Table and Cards view', async () => {
        renderWithClient(<FilesPage />);
        expect(await screen.findByText('HVAC_Manual.pdf')).toBeDefined();

        // Table headers exist
        expect(screen.getByText('File Name')).toBeDefined();

        // Switch to Cards
        const cardsBtn = screen.getByTitle('Grid View');
        fireEvent.click(cardsBtn);

        // Cards rendered
        expect(screen.getByTestId('file-card-doc-1')).toBeDefined();
        expect(screen.getByTestId('file-card-doc-2')).toBeDefined();
    });
});
