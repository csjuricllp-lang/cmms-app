import { describe, it, expect, vi } from 'vitest';
import { exportPMSchedules, normalizePMRowKeys } from './pm-export-utils';
import * as XLSX from 'xlsx';

vi.mock('xlsx', () => ({
    utils: {
        json_to_sheet: vi.fn().mockReturnValue({}),
        book_new: vi.fn().mockReturnValue({}),
        book_append_sheet: vi.fn(),
        aoa_to_sheet: vi.fn().mockReturnValue({}),
    },
    writeFile: vi.fn()
}));

describe('pm-export-utils', () => {
    it('normalizes flexible Excel column headers and aliases to canonical PM fields', () => {
        const rawRow = {
            'PM Title': 'Weekly Spindle Inspection',
            'Machine': 'CNC Lathe CN-04',
            'Details': 'Inspect cooling line pressure',
            'Criticality': 'HIGH',
            'Recurrence': 'WEEKS',
            'Interval': 2,
            'Due Date': '2026-11-25',
            'Duration': 1.5,
            'Technician': 'suresh.nair@company.com',
            'Area': 'Main Workshop',
            'Segment': 'S1: Advanced Production'
        };

        const normalized = normalizePMRowKeys(rawRow);

        expect(normalized['Name']).toBe('Weekly Spindle Inspection');
        expect(normalized['Asset Name (Exact Match)']).toBe('CNC Lathe CN-04');
        expect(normalized['Description']).toBe('Inspect cooling line pressure');
        expect(normalized['Priority (CRITICAL/HIGH/MEDIUM/LOW/NONE)']).toBe('HIGH');
        expect(normalized['Frequency Type (DAYS/WEEKS/MONTHS/YEARS)']).toBe('WEEKS');
        expect(normalized['Frequency Value']).toBe(2);
        expect(normalized['First Due Date (YYYY-MM-DD)']).toBe('2026-11-25');
        expect(normalized['Estimated Duration (Hours)']).toBe(1.5);
        expect(normalized['Assigned To Email']).toBe('suresh.nair@company.com');
        expect(normalized['Location']).toBe('Main Workshop');
        expect(normalized['Category']).toBe('S1: Advanced Production');
    });

    it('should correctly map asset and user IDs to their names and emails for the Excel export', () => {
        const mockSchedules = [
            {
                id: 'pm-1',
                name: 'Monthly HVAC Check',
                assetId: 'asset-1',
                assignedToId: 'user-1',
                priority: 'HIGH',
                frequencyType: 'MONTHS',
                frequencyValue: 1,
                status: 'ACTIVE'
            }
        ];

        const mockAssets = [{ id: 'asset-1', name: 'Rooftop HVAC Unit A' }];
        const mockUsers = [{ id: 'user-1', email: 'tech@example.com' }];

        // Run the export function
        exportPMSchedules(mockSchedules as any, mockAssets, mockUsers);

        // Verify that the data was mapped correctly before being sent to XLSX
        expect(XLSX.utils.json_to_sheet).toHaveBeenCalledWith([{
            'Name': 'Monthly HVAC Check',
            'Description': '',
            'Work Order Title': '',
            'Work Order Description': '',
            'Asset Name (Exact Match)': 'Rooftop HVAC Unit A', // Asserts mapping logic works
            'Category': '',
            'Location': '',
            'Assigned To Email': 'tech@example.com', // Asserts user mapping works
            'Team': '',
            'Priority (CRITICAL/HIGH/MEDIUM/LOW/NONE)': 'HIGH',
            'Frequency Type (DAYS/WEEKS/MONTHS/YEARS)': 'MONTHS',
            'Frequency Value': 1,
            'First Due Date (YYYY-MM-DD)': '',
            'Estimated Duration (Hours)': '',
            'Checklist Name': '',
            'Status': 'ACTIVE'
        }]);
    });
});
