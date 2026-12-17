import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';
import { PartInspector } from './PartInspector';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockPartWithBin = {
    id: 'part-1020',
    name: 'Sterilisation Door Gasket',
    partNumber: 'PRT-1020',
    description: 'Autoclave door high-temp silicon gasket',
    quantity: 100,
    minQuantity: 10,
    maxQuantity: 200,
    cost: 45.0,
    locationId: 'loc-1',
    binLocation: 'shelf a',
    location: { id: 'loc-1', name: 'Warehouse & Logistics Building' },
    assignedTo: null,
    inventoryLines: []
};

let currentMockPart: any = mockPartWithBin;

vi.mock('../lib/api', () => ({
    api: {
        get: vi.fn().mockImplementation((url: string) => {
            if (url.includes('/purchase-history')) {
                return Promise.resolve({ data: { history: [], averageCost: 0 } });
            }
            if (url.includes('/transactions')) {
                return Promise.resolve({ data: [] });
            }
            if (url.includes('/locations')) {
                return Promise.resolve({ data: [{ id: 'loc-1', name: 'Warehouse & Logistics Building' }] });
            }
            if (url.includes('/parts/')) {
                return Promise.resolve({ data: currentMockPart });
            }
            return Promise.resolve({ data: {} });
        }),
        post: vi.fn().mockResolvedValue({ data: {} }),
        patch: vi.fn().mockResolvedValue({ data: {} }),
        delete: vi.fn().mockResolvedValue({ data: {} }),
    }
}));

vi.mock('../hooks/useParts', () => ({
    useDeletePart: () => ({ mutate: vi.fn() })
}));

const mockCustomFields = [
    { id: 'f-1', label: 'Material Grade', type: 'Single Line Text' },
    { id: 'f-2', label: 'Safety Notes', type: 'Multi-Line Text' }
];

vi.mock('../hooks/useAssetSettings', () => ({
    useAssetSettings: () => ({ settings: { data: [] }, fields: { data: mockCustomFields } })
}));

describe('PartInspector Component', () => {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } }
    });

    const renderInspector = (part: any = mockPartWithBin) => {
        currentMockPart = part;
        return render(
            <QueryClientProvider client={queryClient}>
                <PartInspector part={part} onClose={vi.fn()} />
            </QueryClientProvider>
        );
    };

    it('renders part name and does not contain hardcoded "telecast r r"', () => {
        renderInspector();
        expect(screen.getByText('Sterilisation Door Gasket')).toBeInTheDocument();
        expect(screen.queryByText('telecast r r')).not.toBeInTheDocument();
        expect(screen.getByText('Unassigned')).toBeInTheDocument();
    });

    it('displays the created bin and storeroom location dynamically', () => {
        renderInspector();
        expect(screen.getAllByText('shelf a').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Warehouse & Logistics Building').length).toBeGreaterThan(0);
    });

    it('renders the details tab with proper coordinates and without "Default-p2"', async () => {
        renderInspector();
        fireEvent.click(screen.getByText('Details'));
        await waitFor(() => {
            expect(screen.queryByText('Default-p2')).not.toBeInTheDocument();
            expect(screen.getByText('PRT-1020')).toBeInTheDocument();
            expect(screen.getByText('Storeroom / Location')).toBeInTheDocument();
            expect(screen.getByText('Bin / Shelf Coordinate')).toBeInTheDocument();
        });
    });

    it('does not contain hardcoded "Suite B" in the work orders tab', async () => {
        renderInspector();
        fireEvent.click(screen.getByText('Work Orders'));
        await waitFor(() => {
            expect(screen.queryByText('Suite B')).not.toBeInTheDocument();
            expect(screen.getByText('All Locations')).toBeInTheDocument();
        });
    });

    it('renders custom fields dynamically under the Details tab', async () => {
        const partWithCustom = {
            ...mockPartWithBin,
            customFields: {
                'Material Grade': '316L Stainless Steel',
                'Safety Notes': 'Wear gloves when handling'
            }
        };
        renderInspector(partWithCustom);
        fireEvent.click(screen.getByText('Details'));
        await waitFor(() => {
            expect(screen.getByText('Custom Fields')).toBeInTheDocument();
            expect(screen.getByText('Material Grade')).toBeInTheDocument();
            expect(screen.getByText('316L Stainless Steel')).toBeInTheDocument();
            expect(screen.getByText('Safety Notes')).toBeInTheDocument();
            expect(screen.getByText('Wear gloves when handling')).toBeInTheDocument();
        });
    });
});
