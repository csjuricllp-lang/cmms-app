import * as XLSX from 'xlsx';
import type { PMSchedule } from '../types';

export const PM_TEMPLATE_HEADERS = [
    'Name',
    'Description',
    'Work Order Title',
    'Work Order Description',
    'Asset Name (Exact Match)',
    'Category',
    'Location',
    'Assigned To Email',
    'Team',
    'Priority (CRITICAL/HIGH/MEDIUM/LOW/NONE)',
    'Frequency Type (DAYS/WEEKS/MONTHS/YEARS)',
    'Frequency Value',
    'First Due Date (YYYY-MM-DD)',
    'Estimated Duration (Hours)',
    'Checklist Name'
];

/**
 * Downloads an empty template (with rich sample guidance rows) for users to fill in their PMs
 */
export const downloadPMTemplate = () => {
    const sampleRows = [
        [
            'S1 CNC Daily Walk-around',
            'Daily visual inspection, lubricant level check, pneumatic pressure verification',
            'CNC Daily Inspection Protocol',
            'Verify spindle oil, inspect chip conveyor, check emergency stop response',
            'CNC Lathe CN-04',
            'S1: Advanced / Automated Production Machines',
            'Main Machine Shop',
            'tech@company.com',
            'Mechanical Maintenance',
            'HIGH',
            'DAYS',
            '1',
            '2026-11-25',
            '0.3',
            'Daily CNC Checklist'
        ],
        [
            'Compressor Weekly Filter & Belt Check',
            'Weekly preventative maintenance and filter inspection on central compressor',
            'Inspect Compressor Filters & Belts',
            'Check air filters, test pressure release valve, inspect belt tension',
            'Air Compressor AC-01',
            'S5: Utilities & Infrastructure',
            'Utility Building',
            'tech@company.com',
            'Facilities Team',
            'MEDIUM',
            'WEEKS',
            '1',
            '2026-11-25',
            '0.8',
            'Compressor Weekly Protocol'
        ],
        [
            'Boiler Monthly Safety Inspection',
            'Comprehensive monthly inspection of steam boiler safety valves & burner',
            'Boiler Monthly Safety Protocol',
            'Test low-water fuel cut-off, inspect flame sensor, log flue gas temperature',
            'Steam Boiler BL-02',
            'S5: Utilities & Infrastructure',
            'Boiler Room',
            'tech@company.com',
            'Mechanical Maintenance',
            'CRITICAL',
            'MONTHS',
            '1',
            '2026-11-25',
            '2.0',
            'Monthly Boiler Checklist'
        ]
    ];

    const ws = XLSX.utils.aoa_to_sheet([PM_TEMPLATE_HEADERS, ...sampleRows]);
    const wb = XLSX.utils.book_new();
    
    // Set column widths for better UX
    ws['!cols'] = [
        { wch: 32 }, // Name
        { wch: 38 }, // Description
        { wch: 32 }, // WO Title
        { wch: 42 }, // WO Description
        { wch: 28 }, // Asset Name
        { wch: 25 }, // Category
        { wch: 24 }, // Location
        { wch: 26 }, // Assigned To Email
        { wch: 24 }, // Team
        { wch: 22 }, // Priority
        { wch: 22 }, // Frequency Type
        { wch: 16 }, // Frequency Value
        { wch: 24 }, // First Due Date
        { wch: 24 }, // Duration
        { wch: 26 }, // Checklist Name
    ];

    XLSX.utils.book_append_sheet(wb, ws, "PM Template");
    XLSX.writeFile(wb, "Preventive_Maintenance_Template.xlsx");
};

/**
 * Exports current PM schedules to Excel with mapped names and readable dates
 */
export const exportPMSchedules = (
    schedules: PMSchedule[], 
    assets: any[] = [], 
    users: any[] = [],
    categories: any[] = [],
    locations: any[] = []
) => {
    const data = (schedules || []).map(schedule => {
        const asset = (assets || []).find(a => a.id === schedule.assetId);
        const user = (users || []).find(u => (u.userOrgId || u.id) === schedule.assignedToId);
        const category = (categories || []).find(c => c.id === schedule.categoryId) || (schedule as any).category;
        const location = (locations || []).find(l => l.id === schedule.locationId) || asset?.location;

        return {
            'Name': schedule.name,
            'Description': schedule.description || '',
            'Work Order Title': schedule.woTitle || '',
            'Work Order Description': schedule.woDescription || '',
            'Asset Name (Exact Match)': asset ? asset.name : (schedule.asset?.name || ''),
            'Category': category?.name || '',
            'Location': location?.name || '',
            'Assigned To Email': user ? (user.email || user.user?.email || '') : '',
            'Team': (schedule as any).team?.name || '',
            'Priority (CRITICAL/HIGH/MEDIUM/LOW/NONE)': schedule.priority || 'MEDIUM',
            'Frequency Type (DAYS/WEEKS/MONTHS/YEARS)': schedule.frequencyType || 'DAYS',
            'Frequency Value': schedule.frequencyValue || 1,
            'First Due Date (YYYY-MM-DD)': schedule.nextDueDate ? new Date(schedule.nextDueDate).toISOString().split('T')[0] : '',
            'Estimated Duration (Hours)': schedule.durationHours || '',
            'Checklist Name': (schedule as any).checklist?.title || '',
            'Status': schedule.status
        };
    });

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    
    ws['!cols'] = [
        { wch: 28 },
        { wch: 35 },
        { wch: 30 },
        { wch: 40 },
        { wch: 25 },
        { wch: 18 },
        { wch: 22 },
        { wch: 25 },
        { wch: 20 },
        { wch: 22 },
        { wch: 22 },
        { wch: 16 },
        { wch: 24 },
        { wch: 24 },
        { wch: 24 },
        { wch: 15 }
    ];

    XLSX.utils.book_append_sheet(wb, ws, "Schedules");
    XLSX.writeFile(wb, "Exported_PM_Schedules.xlsx");
};

/**
 * Normalizes case and common header aliases so users can upload Excel files with
 * headers like "Title", "Asset", "Machine", "Due Date", etc.
 */
export const normalizePMRowKeys = (row: Record<string, any>): Record<string, any> => {
    const normalized: Record<string, any> = { ...row };

    for (const [key, val] of Object.entries(row)) {
        if (!key) continue;
        const cleanKey = key.trim().toLowerCase();

        // Title / Name
        if (cleanKey === 'title' || cleanKey === 'pm title' || cleanKey === 'task' || cleanKey === 'pm name' || cleanKey === 'task name' || cleanKey === 'name') {
            if (!normalized['Name'] && val) normalized['Name'] = String(val).trim();
        }

        // Asset
        if (cleanKey === 'asset' || cleanKey === 'asset name' || cleanKey === 'machine' || cleanKey === 'equipment' || cleanKey === 'asset no' || cleanKey === 'asset code' || cleanKey === 'barcode' || cleanKey === 'asset name (exact match)') {
            if (!normalized['Asset Name (Exact Match)'] && val) normalized['Asset Name (Exact Match)'] = String(val).trim();
        }

        // Description
        if (cleanKey === 'description' || cleanKey === 'desc' || cleanKey === 'pm description' || cleanKey === 'details' || cleanKey === 'notes') {
            if (!normalized['Description'] && val) normalized['Description'] = String(val).trim();
        }

        // Work Order Title
        if (cleanKey === 'work order title' || cleanKey === 'wo title' || cleanKey === 'wo name') {
            if (!normalized['Work Order Title'] && val) normalized['Work Order Title'] = String(val).trim();
        }

        // Work Order Description
        if (cleanKey === 'work order description' || cleanKey === 'wo description' || cleanKey === 'wo desc') {
            if (!normalized['Work Order Description'] && val) normalized['Work Order Description'] = String(val).trim();
        }

        // Priority
        if (cleanKey === 'priority' || cleanKey === 'criticality' || cleanKey.includes('priority')) {
            if (!normalized['Priority (CRITICAL/HIGH/MEDIUM/LOW/NONE)'] && val) normalized['Priority (CRITICAL/HIGH/MEDIUM/LOW/NONE)'] = String(val).trim();
        }

        // Frequency Type
        if (cleanKey === 'frequency' || cleanKey === 'frequency type' || cleanKey === 'interval unit' || cleanKey === 'recurrence' || cleanKey === 'period' || cleanKey.includes('frequency type')) {
            if (!normalized['Frequency Type (DAYS/WEEKS/MONTHS/YEARS)'] && val) normalized['Frequency Type (DAYS/WEEKS/MONTHS/YEARS)'] = String(val).trim();
        }

        // Frequency Value
        if (cleanKey === 'frequency value' || cleanKey === 'value' || cleanKey === 'interval' || cleanKey === 'every') {
            if (!normalized['Frequency Value'] && val) normalized['Frequency Value'] = val;
        }

        // Due Date
        if (cleanKey === 'first due date' || cleanKey === 'due date' || cleanKey === 'next due date' || cleanKey === 'start date' || cleanKey === 'date' || cleanKey.includes('due date')) {
            if (!normalized['First Due Date (YYYY-MM-DD)'] && val) normalized['First Due Date (YYYY-MM-DD)'] = val;
        }

        // Duration
        if (cleanKey === 'duration' || cleanKey === 'estimated duration' || cleanKey === 'duration (hours)' || cleanKey === 'hours' || cleanKey.includes('duration')) {
            if (!normalized['Estimated Duration (Hours)'] && val) normalized['Estimated Duration (Hours)'] = val;
        }

        // Category
        if (cleanKey === 'category' || cleanKey === 'segment' || cleanKey === 'classification' || cleanKey === 'category name') {
            if (!normalized['Category'] && val) normalized['Category'] = String(val).trim();
        }

        // Location
        if (cleanKey === 'location' || cleanKey === 'area' || cleanKey === 'facility' || cleanKey === 'location name') {
            if (!normalized['Location'] && val) normalized['Location'] = String(val).trim();
        }

        // Assigned To
        if (cleanKey === 'assigned to' || cleanKey === 'assigned to email' || cleanKey === 'assignee' || cleanKey === 'technician' || cleanKey === 'tech' || cleanKey === 'worker' || cleanKey.includes('assigned to')) {
            if (!normalized['Assigned To Email'] && val) normalized['Assigned To Email'] = String(val).trim();
        }

        // Team
        if (cleanKey === 'team' || cleanKey === 'team name' || cleanKey === 'crew') {
            if (!normalized['Team'] && val) normalized['Team'] = String(val).trim();
        }

        // Checklist
        if (cleanKey === 'checklist' || cleanKey === 'checklist name' || cleanKey === 'procedure') {
            if (!normalized['Checklist Name'] && val) normalized['Checklist Name'] = String(val).trim();
        }
    }

    return normalized;
};

/**
 * Parses an uploaded Excel or CSV file and returns sanitized JSON rows
 */
export const parsePMImportFile = async (file: File): Promise<any[]> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = new Uint8Array(e.target?.result as ArrayBuffer);
                const workbook = XLSX.read(data, { type: 'array' });
                
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                
                const rawJson = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });
                
                // Normalize column aliases and filter out empty rows
                const cleanedData = (rawJson || [])
                    .map(row => normalizePMRowKeys(row))
                    .filter((row: any) => {
                        const hasName = row['Name'] && String(row['Name']).trim() !== '';
                        const hasAsset = (row['Asset Name (Exact Match)'] || row['Asset Name']) && 
                                         String(row['Asset Name (Exact Match)'] || row['Asset Name']).trim() !== '';
                        return hasName || hasAsset;
                    });

                resolve(cleanedData);
            } catch (error) {
                reject(error);
            }
        };
        reader.onerror = (error) => reject(error);
        reader.readAsArrayBuffer(file);
    });
};
