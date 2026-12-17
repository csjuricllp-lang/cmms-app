import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';
import { InventoryConfigView } from './InventoryConfigView';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Mock hooks
vi.mock('../hooks/useData', () => ({
    useLocations: () => ({
        data: [
            { id: 'loc-1', name: 'Main Storeroom', address: 'Building A' },
            { id: 'loc-2', name: 'Tool Crib B', address: 'Building B' }
        ]
    }),
    useAssets: () => ({
        data: [
            { id: 'asset-1', name: 'CNC Milling Machine #1', criticality: 'CRITICAL', status: 'OPERATIONAL' },
            { id: 'asset-2', name: 'Hydraulic Press #4', criticality: 'HIGH', status: 'MAINTENANCE' }
        ]
    }),
    useCategories: () => ({
        data: []
    })
}));

vi.mock('../lib/api', () => ({
    api: {
        get: vi.fn().mockResolvedValue({ data: {} }),
        post: vi.fn().mockResolvedValue({ data: { success: true } }),
        patch: vi.fn().mockResolvedValue({ data: { success: true } }),
        delete: vi.fn().mockResolvedValue({ data: { success: true } })
    }
}));

const mockParts = [
    {
        id: 'part-1',
        name: 'V-Belt B42 Industrial',
        partNumber: 'V-B42',
        quantity: 0,
        minQuantity: 5,
        maxQuantity: 15,
        cost: 25.50,
        criticality: 'CRITICAL',
        locationId: 'loc-1',
        area: 'Shelf A-01',
        location: { id: 'loc-1', name: 'Main Storeroom' }
    },
    {
        id: 'part-2',
        name: 'Hydraulic Filter 10 Micron',
        partNumber: 'HF-10M',
        quantity: 2,
        minQuantity: 4,
        maxQuantity: 10,
        cost: 45.00,
        criticality: 'HIGH',
        locationId: 'loc-1',
        area: 'Shelf A-02',
        location: { id: 'loc-1', name: 'Main Storeroom' }
    },
    {
        id: 'part-3',
        name: 'Deep Groove Ball Bearing 6205',
        partNumber: 'BB-6205',
        quantity: 8,
        minQuantity: 3,
        maxQuantity: 12,
        cost: 18.00,
        criticality: 'MEDIUM',
        locationId: 'loc-2',
        area: 'Bin B-10',
        location: { id: 'loc-2', name: 'Tool Crib B' }
    }
];

import { MemoryRouter } from 'react-router-dom';

describe('InventoryConfigView Component', () => {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } }
    });

    const renderComponent = () => {
        return render(
            <MemoryRouter>
                <QueryClientProvider client={queryClient}>
                    <InventoryConfigView
                        parts={mockParts}
                        onSelectPart={vi.fn()}
                        onCreatePO={vi.fn()}
                        onOpenPlanningHub={vi.fn()}
                        onOpenCreatePart={vi.fn()}
                    />
                </QueryClientProvider>
            </MemoryRouter>
        );
    };

    it('renders the Stock Health Board with metrics and columns', () => {
        renderComponent();

        expect(screen.getByText('Stock Health Board')).toBeInTheDocument();
        expect(screen.getByText('Storeroom & Bins')).toBeInTheDocument();
        expect(screen.getByText('Machine Spare Parts (BOM)')).toBeInTheDocument();

        // Check columns
        expect(screen.getByText(/Stockout \(0 Qty\)/i)).toBeInTheDocument();
        expect(screen.getByText(/Low Stock \(≤ Min\)/i)).toBeInTheDocument();
        expect(screen.getByText(/Optimal Range/i)).toBeInTheDocument();

        // Check cards
        expect(screen.getByText('V-Belt B42 Industrial')).toBeInTheDocument();
        expect(screen.getByText('Hydraulic Filter 10 Micron')).toBeInTheDocument();
        expect(screen.getByText('Deep Groove Ball Bearing 6205')).toBeInTheDocument();
    });

    it('allows switching to Storeroom & Bins view', () => {
        renderComponent();

        const storeroomTab = screen.getByText('Storeroom & Bins');
        fireEvent.click(storeroomTab);

        expect(screen.getByText('Storerooms & Cribs')).toBeInTheDocument();
        expect(screen.getAllByText('Main Storeroom').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('Tool Crib B')).toBeInTheDocument();
    });

    it('allows switching to Machine Spare Parts (BOM) view', () => {
        renderComponent();

        const bomTab = screen.getByText('Machine Spare Parts (BOM)');
        fireEvent.click(bomTab);

        expect(screen.getByText('Equipment Registry')).toBeInTheDocument();
        expect(screen.getAllByText('CNC Milling Machine #1').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('Hydraulic Press #4')).toBeInTheDocument();
    });
});
