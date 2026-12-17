import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { ImportPMModal } from './ImportPMModal';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as pmUtils from '../utils/pm-export-utils';

vi.mock('../lib/api', () => ({
    api: {
        get: vi.fn().mockResolvedValue({ data: [] }),
        post: vi.fn().mockResolvedValue({
            data: { success: true, createdCount: 2, totalRows: 2, errorCount: 0, errors: [] }
        }),
    },
}));

vi.mock('react-hot-toast', () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn(),
    },
}));

describe('ImportPMModal Component', () => {
    let queryClient: QueryClient;

    beforeEach(() => {
        vi.clearAllMocks();
        queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
    });

    it('renders the modal with header, template download button, and dropzone', () => {
        render(
            <QueryClientProvider client={queryClient}>
                <ImportPMModal isOpen={true} onClose={vi.fn()} />
            </QueryClientProvider>
        );

        expect(screen.getByText('Import Preventive Maintenance')).toBeDefined();
        expect(screen.getByText(/Bulk upload recurring schedules, assets, frequencies/i)).toBeDefined();
        expect(screen.getByText('Need the standardized template?')).toBeDefined();
        expect(screen.getByText('Template')).toBeDefined();
        expect(screen.getByText(/Click to upload or drag and drop/i)).toBeDefined();
        expect(screen.getByText(/Accepts .xlsx, .xls, or .csv/i)).toBeDefined();
    });

    it('triggers downloadPMTemplate when Template button is clicked', () => {
        const downloadSpy = vi.spyOn(pmUtils, 'downloadPMTemplate').mockImplementation(() => {});

        render(
            <QueryClientProvider client={queryClient}>
                <ImportPMModal isOpen={true} onClose={vi.fn()} />
            </QueryClientProvider>
        );

        const templateBtn = screen.getByText('Template');
        fireEvent.click(templateBtn);

        expect(downloadSpy).toHaveBeenCalled();
    });

    it('shows preview table when a file is parsed successfully', async () => {
        const mockRows = [
            {
                'Name': 'Daily CNC Check',
                'Asset Name (Exact Match)': 'CNC Lathe CN-04',
                'Priority (CRITICAL/HIGH/MEDIUM/LOW/NONE)': 'HIGH',
                'Frequency Type (DAYS/WEEKS/MONTHS/YEARS)': 'DAYS',
                'Frequency Value': '1',
                'Category': 'S1: Advanced Production'
            },
            {
                'Name': 'Weekly Compressor PM',
                'Asset Name (Exact Match)': 'Air Compressor AC-01',
                'Priority (CRITICAL/HIGH/MEDIUM/LOW/NONE)': 'MEDIUM',
                'Frequency Type (DAYS/WEEKS/MONTHS/YEARS)': 'WEEKS',
                'Frequency Value': '1',
                'Category': 'S5: Utilities'
            }
        ];

        vi.spyOn(pmUtils, 'parsePMImportFile').mockResolvedValue(mockRows);

        render(
            <QueryClientProvider client={queryClient}>
                <ImportPMModal isOpen={true} onClose={vi.fn()} />
            </QueryClientProvider>
        );

        const input = document.querySelector('input[type="file"]') as HTMLInputElement;
        const testFile = new File(['dummy content'], 'pm_schedules.xlsx', {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });

        fireEvent.change(input, { target: { files: [testFile] } });

        await waitFor(() => {
            expect(screen.getByText(/2 records ready to import/i)).toBeDefined();
            expect(screen.getByText('Daily CNC Check')).toBeDefined();
            expect(screen.getByText('CNC Lathe CN-04')).toBeDefined();
            expect(screen.getByText('Weekly Compressor PM')).toBeDefined();
        });

        // The import action button should now show IMPORT (2) PMS
        const importBtn = screen.getByRole('button', { name: /IMPORT \(2\) PMS/i });
        expect(importBtn).toBeDefined();
        expect(importBtn.hasAttribute('disabled')).toBe(false);
    });
});

