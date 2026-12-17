import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useAssetSegments } from './useAssetSegments';
import { api } from '../lib/api';

vi.mock('../lib/api', () => ({
    api: {
        get: vi.fn(),
        post: vi.fn(),
        delete: vi.fn(),
    },
}));

vi.mock('react-hot-toast', () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn(),
    },
}));

describe('useAssetSegments hook', () => {
    let queryClient: QueryClient;

    beforeEach(() => {
        vi.clearAllMocks();
        queryClient = new QueryClient({
            defaultOptions: {
                queries: { retry: false },
            },
        });
    });

    const createWrapper = () => {
        return ({ children }: { children: React.ReactNode }) => (
            <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        );
    };

    it('returns standard S1–S6 segments by default', async () => {
        (api.get as any).mockImplementation((url: string) => {
            if (url === '/settings') return Promise.resolve({ data: [] });
            if (url === '/categories') return Promise.resolve({ data: [] });
            return Promise.resolve({ data: [] });
        });

        const { result } = renderHook(() => useAssetSegments(), {
            wrapper: createWrapper(),
        });

        expect(result.current.standardSegments).toHaveLength(6);
        expect(result.current.standardSegments.map(s => s.code)).toEqual(['S1', 'S2', 'S3', 'S4', 'S5', 'S6']);
        expect(result.current.customSegments).toHaveLength(0);
        expect(result.current.segments).toHaveLength(6);
    });

    it('parses custom segments from settings key asset.custom_segments', async () => {
        const mockCustom = [
            {
                id: 'custom-1',
                code: 'S7',
                name: 'Cleanroom Machinery & Environmental Control',
                fullName: 'S7: Cleanroom Machinery & Environmental Control',
                description: 'HEPA filtration, laminar airflow units',
                badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                isCustom: true,
            },
        ];

        (api.get as any).mockImplementation((url: string) => {
            if (url === '/settings') {
                return Promise.resolve({
                    data: [{ key: 'asset.custom_segments', value: JSON.stringify(mockCustom) }],
                });
            }
            if (url === '/categories') return Promise.resolve({ data: [] });
            return Promise.resolve({ data: [] });
        });

        const { result } = renderHook(() => useAssetSegments(), {
            wrapper: createWrapper(),
        });

        await waitFor(() => {
            expect(result.current.customSegments).toHaveLength(1);
        });

        expect(result.current.customSegments[0].code).toBe('S7');
        expect(result.current.customSegments[0].isCustom).toBe(true);
        expect(result.current.segments).toHaveLength(7);
        expect(result.current.segments.some(s => s.code === 'S7')).toBe(true);
    });

    it('correctly retrieves segment metadata with getSegmentMeta', async () => {
        (api.get as any).mockImplementation((url: string) => {
            if (url === '/settings') return Promise.resolve({ data: [] });
            if (url === '/categories') return Promise.resolve({ data: [] });
            return Promise.resolve({ data: [] });
        });

        const { result } = renderHook(() => useAssetSegments(), {
            wrapper: createWrapper(),
        });

        const s1 = result.current.getSegmentMeta('S1');
        expect(s1?.code).toBe('S1');
        expect(s1?.name).toBe('Advanced / Automated Production Machines');

        const s2FromPrefix = result.current.getSegmentMeta('S2: Conventional Production Machines');
        expect(s2FromPrefix?.code).toBe('S2');
    });
});
