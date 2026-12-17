import React, { useState, useRef, useEffect } from 'react';
import { X, ChevronDown, Download, Upload, Check, Loader2, AlertCircle, FileSpreadsheet, ArrowLeft, Search, BookOpen, Info, Table, Plus, Trash2, CheckCircle2, ArrowRight, HelpCircle, Filter, Replace, Sparkles, EyeOff } from 'lucide-react';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { useQueryClient } from '@tanstack/react-query';

export interface DataSetOption {
    id: string;
    name: string;
    endpoint: string;
    tip: string;
    templateFilename: string;
    resultKey: string;
    resultLabel: string;
    sampleData: Record<string, any>[];
}

export const DATA_SETS: DataSetOption[] = [
    {
        id: 'work-orders',
        name: 'Work Orders',
        endpoint: '/import/work-orders',
        tip: 'Tip: Ensure Assets and Locations exist before assigning them in Work Orders.',
        templateFilename: 'Juric_Work_Orders_Template.xlsx',
        resultKey: 'workOrdersCreated',
        resultLabel: 'Work Orders Created',
        sampleData: [
            {
                'Title': 'HVAC Filter Replacement',
                'Description': 'Quarterly air filter replacement on Main Rooftop unit',
                'Priority': 'Medium',
                'Status': 'Open',
                'Maintenance Type': 'Preventive',
                'Location': 'Building A',
                'Asset': 'Main Rooftop HVAC',
                'Assigned User': 'technician@example.com',
                'Assigned Team': 'Maintenance Alpha',
                'Due Date': '2026-11-01',
                'Estimated Hours': 2.5
            },
            {
                'Title': 'Conveyor Belt Motor Inspection',
                'Description': 'Check motor temperature and belt tension',
                'Priority': 'High',
                'Status': 'Open',
                'Maintenance Type': 'Reactive',
                'Location': 'Warehouse 1',
                'Asset': 'Packaging Conveyor',
                'Assigned User': 'technician@example.com',
                'Assigned Team': 'Mechanical Team',
                'Due Date': '2026-11-05',
                'Estimated Hours': 1.0
            }
        ]
    },
    {
        id: 'preventive-maintenance',
        name: 'Preventive Maintenance',
        endpoint: '/import/preventive-maintenance',
        tip: 'Tip: Ensure Assets are created before setting up PM schedules.',
        templateFilename: 'Juric_Preventive_Maintenance_Template.xlsx',
        resultKey: 'pmSchedulesCreated',
        resultLabel: 'PM Schedules Created',
        sampleData: [
            {
                'Title': 'Monthly Compressor Lubrication',
                'Description': 'Apply ISO 68 lubricant to compressor bearings',
                'Asset': 'Air Compressor #1',
                'Location': 'Central Plant',
                'Priority': 'Medium',
                'Frequency Type': 'Months',
                'Frequency Value': 1,
                'Advance Notice Days': 7
            }
        ]
    },
    {
        id: 'locations',
        name: 'Locations',
        endpoint: '/import/locations',
        tip: 'Tip: If you are assigning parent locations, create the top-level sites first.',
        templateFilename: 'Juric_Locations_Template.xlsx',
        resultKey: 'locationsCreated',
        resultLabel: 'Locations Created',
        sampleData: [
            {
                'Name': 'Building A',
                'Address': '100 Industrial Parkway, Austin, TX',
                'Description': 'Primary manufacturing and offices facility',
                'Type': 'Site',
                'Parent Location': ''
            },
            {
                'Name': 'Building A - 1st Floor',
                'Address': '100 Industrial Parkway, Floor 1',
                'Description': 'Assembly lines and clean rooms',
                'Type': 'Floor',
                'Parent Location': 'Building A'
            }
        ]
    },
    {
        id: 'assets',
        name: 'Assets',
        endpoint: '/import/assets',
        tip: 'Tip: Make sure the associated location names match existing locations in your account.',
        templateFilename: 'Juric_Assets_Template.xlsx',
        resultKey: 'assetsCreated',
        resultLabel: 'Assets Created',
        sampleData: [
            {
                'Asset Name': 'Main Rooftop HVAC',
                'Location Name': 'Building A',
                'Model': 'Carrier 50TCQ',
                'Serial Number': 'SN-8837192',
                'Manufacturer': 'Carrier',
                'Barcode': 'AST-HVAC-001',
                'Category': 'HVAC',
                'Status': 'OPERATIONAL',
                'Description': '20-ton commercial rooftop unit'
            }
        ]
    },
    {
        id: 'parts',
        name: 'Parts',
        endpoint: '/import/parts',
        tip: 'Tip: Assign parts to locations to track quantities and stock levels accurately.',
        templateFilename: 'Juric_Parts_Template.xlsx',
        resultKey: 'partsCreated',
        resultLabel: 'Parts Created',
        sampleData: [
            {
                'Part Name': 'HEPA Air Filter 24x24x2',
                'Part Number': 'FLT-HP-2424',
                'Description': 'Standard pleated HEPA filter',
                'Category': 'Filters',
                'Quantity': 25,
                'Min Quantity': 5,
                'Cost': 18.5,
                'Barcode': 'PRT-FLT-001',
                'Location': 'Building A',
                'Area': 'Shelf B-3'
            }
        ]
    },
    {
        id: 'inventory',
        name: 'Inventory',
        endpoint: '/import/inventory',
        tip: 'Tip: Inventory rows update existing part quantities across specific locations and bins.',
        templateFilename: 'Juric_Inventory_Template.xlsx',
        resultKey: 'inventoryCreated',
        resultLabel: 'Inventory Lines Created',
        sampleData: [
            {
                'Part Name': 'HEPA Air Filter 24x24x2',
                'Location': 'Building A',
                'Area / Bin': 'Shelf B-3',
                'Available Quantity': 25,
                'Min Quantity': 5,
                'Cost': 18.5,
                'Barcode': 'INV-001'
            }
        ]
    },
    {
        id: 'customers',
        name: 'Customers',
        endpoint: '/import/customers',
        tip: 'Tip: Customer records can be linked to work orders, locations, and invoices.',
        templateFilename: 'Juric_Customers_Template.xlsx',
        resultKey: 'customersCreated',
        resultLabel: 'Customers Created',
        sampleData: [
            {
                'Customer Name': 'Acme Manufacturing Corp',
                'Contact Name': 'Robert Johnson',
                'Email': 'r.johnson@acmemfg.com',
                'Phone': '+1 555-4010',
                'Address': '500 Enterprise Way, Dallas, TX',
                'Type': 'Commercial',
                'Hourly Rate': 85.0,
                'Description': 'Tier-1 client'
            }
        ]
    },
    {
        id: 'providers',
        name: 'Providers',
        endpoint: '/import/providers',
        tip: 'Tip: Providers represent vendors, contractors, and external service specialists.',
        templateFilename: 'Juric_Providers_Template.xlsx',
        resultKey: 'providersCreated',
        resultLabel: 'Providers Created',
        sampleData: [
            {
                'Provider Name': 'Apex Mechanical Contractors',
                'Contact Name': 'Sarah Connor',
                'Email': 'service@apexmech.com',
                'Phone': '+1 555-8822',
                'Address': '12 Commercial Blvd, Houston, TX',
                'Type': 'HVAC & Mechanical',
                'Hourly Rate': 110.0,
                'Description': 'Emergency chillers and boilers service provider'
            }
        ]
    },
    {
        id: 'meters',
        name: 'Meters',
        endpoint: '/import/meters',
        tip: 'Tip: Meters must be assigned to existing assets to track operational readings.',
        templateFilename: 'Juric_Meters_Template.xlsx',
        resultKey: 'metersCreated',
        resultLabel: 'Meters Created',
        sampleData: [
            {
                'Meter Name': 'Generator Operating Hours',
                'Unit': 'Hours',
                'Asset Name': 'Backup Generator A',
                'Current Value': 450,
                'Frequency (Days)': 7,
                'Location Name': 'Central Plant'
            }
        ]
    },
    {
        id: 'meter-readings',
        name: 'Meter Readings',
        endpoint: '/import/meter-readings',
        tip: 'Tip: Ensure the Meter Name matches an existing meter before importing readings.',
        templateFilename: 'Juric_Meter_Readings_Template.xlsx',
        resultKey: 'meterReadingsCreated',
        resultLabel: 'Meter Readings Created',
        sampleData: [
            {
                'Meter Name': 'Generator Operating Hours',
                'Reading Value': 462.5,
                'Recorded By': 'john.doe@example.com',
                'Notes': 'Weekly routine reading'
            }
        ]
    },
    {
        id: 'meter-triggers',
        name: 'Meter Trigger',
        endpoint: '/import/meter-triggers',
        tip: 'Tip: Triggers automatically generate work orders when readings cross defined thresholds.',
        templateFilename: 'Juric_Meter_Trigger_Template.xlsx',
        resultKey: 'meterTriggersCreated',
        resultLabel: 'Meter Triggers Configured',
        sampleData: [
            {
                'Meter Name': 'Generator Operating Hours',
                'Threshold': 500,
                'Trigger PM': 'YES',
                'Work Order Title': '500-Hour Generator Maintenance'
            }
        ]
    },
    {
        id: 'pm-templates-legacy',
        name: 'PM Templates (Legacy)',
        endpoint: '/import/pm-templates-legacy',
        tip: 'Tip: Legacy PM templates can be attached to work order generations and checklists.',
        templateFilename: 'Juric_PM_Templates_Template.xlsx',
        resultKey: 'pmTemplatesCreated',
        resultLabel: 'PM Templates Created',
        sampleData: [
            {
                'Template Title': 'Quarterly Chiller Inspection',
                'Description': 'Comprehensive inspection of compressors and coils',
                'Frequency Type': 'Months',
                'Frequency Value': 3,
                'Checklist Title': 'Monthly HVAC Inspection'
            }
        ]
    },
    {
        id: 'pm-schedules-legacy',
        name: 'PM Schedules (Legacy)',
        endpoint: '/import/pm-schedules-legacy',
        tip: 'Tip: Legacy PM schedules define recurrence intervals on specific assets.',
        templateFilename: 'Juric_PM_Schedules_Template.xlsx',
        resultKey: 'pmSchedulesCreated',
        resultLabel: 'PM Schedules Created',
        sampleData: [
            {
                'Schedule Name': 'Bi-Weekly Air Compressor Inspection',
                'Description': 'Drain moisture traps, check oil level and pressure',
                'Asset Name': 'Air Compressor #1',
                'Frequency Type': 'Weeks',
                'Frequency Value': 2,
                'Priority': 'Medium',
                'Location': 'Central Plant'
            }
        ]
    },
    {
        id: 'checklists',
        name: 'Checklists',
        endpoint: '/import/checklists',
        tip: 'Tip: Checklists can be assigned to preventive maintenance tasks and work orders.',
        templateFilename: 'Juric_Checklists_Template.xlsx',
        resultKey: 'checklistsCreated',
        resultLabel: 'Checklists Created',
        sampleData: [
            {
                'Checklist Title': 'Monthly HVAC Inspection',
                'Description': 'Routine check of all HVAC systems',
                'Task': 'Inspect air filters',
                'Type': 'PASS_FAIL',
                'Required': 'YES'
            },
            {
                'Checklist Title': 'Monthly HVAC Inspection',
                'Description': 'Routine check of all HVAC systems',
                'Task': 'Record refrigerant pressure',
                'Type': 'METER_READING',
                'Required': 'YES'
            }
        ]
    },
    {
        id: 'people',
        name: 'People',
        endpoint: '/import/people',
        tip: 'Tip: If you are assigning any teams, ensure they are already created in your Juric account.',
        templateFilename: 'Juric_People_Import_Template.xlsx',
        resultKey: 'usersCreated',
        resultLabel: 'People Created',
        sampleData: [
            {
                'ID': '',
                'First Name': 'John',
                'Last Name': 'Doe',
                'Status': 'Active',
                'Account Type': 'Technician',
                'Rate': 45.0,
                'Email': 'john.doe@example.com',
                'Team IDs': 'Maintenance Alpha',
                'Phone Number': '+1 555-0101',
                'Job Title': 'HVAC Specialist',
                'Company': 'Acme Services',
                'Is Location Based': 'FALSE',
                'Location Based User': 'FALSE',
                'Location Names': 'Building A, Warehouse'
            },
            {
                'ID': '',
                'First Name': 'Jane',
                'Last Name': 'Smith',
                'Status': 'Active',
                'Account Type': 'Administrator',
                'Rate': 65.0,
                'Email': 'jane.smith@example.com',
                'Team IDs': 'Leadership',
                'Phone Number': '+1 555-0102',
                'Job Title': 'Maintenance Manager',
                'Company': 'Acme Services',
                'Is Location Based': 'TRUE',
                'Location Based User': 'TRUE',
                'Location Names': 'Headquarters'
            }
        ]
    },
    {
        id: 'teams',
        name: 'Teams',
        endpoint: '/import/teams',
        tip: 'Tip: Teams can be assigned to work orders, assets, and preventive maintenance tasks.',
        templateFilename: 'Juric_Teams_Template.xlsx',
        resultKey: 'teamsCreated',
        resultLabel: 'Teams Created',
        sampleData: [
            {
                'Team Name': 'Maintenance Alpha',
                'Description': 'Primary electrical and mechanical rapid response team',
                'Member Emails': 'john.doe@example.com, jane.smith@example.com'
            }
        ]
    }
];

// Target columns for People matching the uploaded image exactly
export interface TargetColumnConfig {
    key: string;
    label: string;
    hasInfo: boolean;
    required: boolean;
    type?: 'text' | 'select' | 'checkbox' | 'number';
    options?: string[];
    aliases: string[];
}

export const PEOPLE_COLUMNS: TargetColumnConfig[] = [
    { key: 'id', label: 'ID', hasInfo: true, required: false, aliases: ['id', 'user id', 'person id'] },
    { key: 'email', label: 'Email', hasInfo: true, required: true, aliases: ['email', 'e-mail', 'mail', 'email address'] },
    { key: 'accountType', label: 'Account type', hasInfo: true, required: false, type: 'select', options: ['Technician', 'Management', 'Maintenance Manager', 'Maintenance Leads', 'Dept Leads', 'Equipment Leads', 'Store Lead', 'Administrator', 'Limited Technician', 'View Only'], aliases: ['account type', 'role', 'role name', 'user type'] },
    { key: 'firstName', label: 'First name', hasInfo: false, required: true, aliases: ['first name', 'firstname', 'first', 'given name'] },
    { key: 'lastName', label: 'Last name', hasInfo: false, required: false, aliases: ['last name', 'lastname', 'last', 'surname', 'family name'] },
    { key: 'jobTitle', label: 'Job title', hasInfo: false, required: false, aliases: ['job title', 'title', 'position', 'role title'] },
    { key: 'companyName', label: 'Company name', hasInfo: true, required: false, aliases: ['company name', 'company', 'organization', 'org'] },
    { key: 'phone', label: 'Phone number', hasInfo: false, required: false, aliases: ['phone number', 'phone', 'telephone', 'mobile', 'cell'] },
    { key: 'hourlyRate', label: 'Rate', hasInfo: false, required: false, type: 'number', aliases: ['rate', 'hourly rate', 'wage', 'pay rate', 'cost'] },
    { key: 'teams', label: 'Team IDs', hasInfo: true, required: false, aliases: ['team ids', 'team', 'teams', 'team id'] },
    { key: 'isLocationBased', label: 'Is Location Based User (YES/NO)', hasInfo: false, required: false, type: 'checkbox', aliases: ['is location based', 'location based user', 'is location based user'] },
    { key: 'locationIds', label: 'Location Based User Location IDs', hasInfo: true, required: false, aliases: ['location based user location ids', 'location ids', 'location names', 'locations'] },
];

const WIZARD_STEPS = [
    { id: 1, key: 'upload', label: 'Upload' },
    { id: 2, key: 'set_header', label: 'Set header' },
    { id: 3, key: 'match_columns', label: 'Match columns' },
    { id: 4, key: 'bulk_fix', label: 'Bulk fix' },
    { id: 5, key: 'review_edit', label: 'Review and edit' }
];

interface ImportDataModalProps {
    isOpen: boolean;
    onClose: () => void;
    defaultDataSet?: string;
    filteredUsers?: any[];
}

export const ImportDataModal: React.FC<ImportDataModalProps> = ({
    isOpen,
    onClose,
    defaultDataSet = 'People',
    filteredUsers = []
}) => {
    const queryClient = useQueryClient();

    // Find default option (case-insensitive name or id matching)
    const initialOption = DATA_SETS.find(
        d => d.name.toLowerCase() === defaultDataSet.toLowerCase() || d.id === defaultDataSet.toLowerCase()
    ) || DATA_SETS.find(d => d.name === 'People') || DATA_SETS[0];

    const [selectedDataSet, setSelectedDataSet] = useState<DataSetOption>(initialOption);
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    
    // Navigation flow: 'select' -> 'wizard' (with wizardStep 1..5) -> 'results'
    const [step, setStep] = useState<'select' | 'wizard' | 'results'>('select');
    const [wizardStep, setWizardStep] = useState<number>(1); // 1 to 5
    const [isManualMode, setIsManualMode] = useState(false); // When true, shows 2-step stepper: Upload -> Review and edit
    const [showGuidelines, setShowGuidelines] = useState(false);
    
    // File & Data Parsing State
    const [file, setFile] = useState<File | null>(null);
    const [rawRows, setRawRows] = useState<any[][]>([]);
    const [headerRowIndex, setHeaderRowIndex] = useState<number>(0);
    const [columnMapping, setColumnMapping] = useState<Record<number, string>>({}); // colIndex -> targetFieldKey
    const [editableRows, setEditableRows] = useState<Record<string, any>[]>([]);
    
    // Review and Edit Interactive Toolbar State
    const [filterOnlyErrors, setFilterOnlyErrors] = useState(false);
    const [searchTableQuery, setSearchTableQuery] = useState('');
    const [showSearchBar, setShowSearchBar] = useState(false);
    const [showFindReplaceModal, setShowFindReplaceModal] = useState(false);
    const [findText, setFindText] = useState('');
    const [replaceText, setReplaceText] = useState('');
    const [findColumnKey, setFindColumnKey] = useState('all');
    const [matchCase, setMatchCase] = useState(false);
    const [matchEntireCell, setMatchEntireCell] = useState(false);
    const [showUnmatchedOnly, setShowUnmatchedOnly] = useState(false);

    const [isImporting, setIsImporting] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [results, setResults] = useState<any | null>(null);

    const dropdownRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Sync if defaultDataSet prop changes
    useEffect(() => {
        if (defaultDataSet) {
            const matched = DATA_SETS.find(
                d => d.name.toLowerCase() === defaultDataSet.toLowerCase() || d.id === defaultDataSet.toLowerCase()
            );
            if (matched) setSelectedDataSet(matched);
        }
    }, [defaultDataSet]);

    // Close dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Close modal on Escape key
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                resetModal();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen]);

    if (!isOpen) return null;

    const filteredOptions = DATA_SETS.filter(d =>
        d.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const handleSelectOption = (option: DataSetOption) => {
        setSelectedDataSet(option);
        setIsDropdownOpen(false);
        setSearchTerm('');
    };

    // Target fields configuration for active dataset
    const targetColumns: TargetColumnConfig[] = selectedDataSet.id === 'people'
        ? PEOPLE_COLUMNS
        : Object.keys(selectedDataSet.sampleData[0] || {}).map(k => ({
            key: k,
            label: k,
            hasInfo: false,
            required: k.toLowerCase().includes('name') || k.toLowerCase().includes('title'),
            aliases: [k.toLowerCase()]
        }));

    // Auto-map column headers
    const generateAutoMapping = (headers: string[]) => {
        const mapping: Record<number, string> = {};
        headers.forEach((h, idx) => {
            const norm = String(h || '').trim().toLowerCase();
            const matchedField = targetColumns.find(f => 
                f.label.toLowerCase() === norm || f.aliases.includes(norm) || norm.includes(f.key.toLowerCase())
            );
            if (matchedField) {
                mapping[idx] = matchedField.key;
            } else {
                mapping[idx] = 'ignore';
            }
        });
        return mapping;
    };

    // Helper to compute Excel column letters A, B, C...
    const getExcelColumnLetter = (colIndex: number): string => {
        let dividend = colIndex + 1;
        let columnName = '';
        while (dividend > 0) {
            const modulo = (dividend - 1) % 26;
            columnName = String.fromCharCode(65 + modulo) + columnName;
            dividend = Math.floor((dividend - modulo) / 26);
        }
        return columnName;
    };

    // Dynamic fallback generators based on selected dataset
    const getFallbackSourceRows = (dataSet: DataSetOption): any[][] => {
        if (dataSet.id === 'people') {
            return [
                ['ID', 'First Name', 'Last Name'],
                ['aae6fd04-60c8-4ace-bef4-cb58ba4df918', 'wox', 'tax'],
                ['3b1f3272-077a-4218-8f47-e3e5af275799', 'Janot', '']
            ];
        }
        if (dataSet.sampleData && dataSet.sampleData.length > 0) {
            const headers = Object.keys(dataSet.sampleData[0]);
            const rows = dataSet.sampleData.map(item => headers.map(h => (item as any)[h] !== undefined ? String((item as any)[h]) : ''));
            return [headers, ...rows];
        }
        return [
            ['Name', 'Description'],
            ['Sample Item 1', 'Standard item description']
        ];
    };

    const getFallbackHeadersAndRows = (dataSet: DataSetOption): { headers: string[]; rows: any[][] } => {
        if (dataSet.id === 'people') {
            return {
                headers: [
                    'ID', 'First Name', 'Last Name', 'Status', 'Account Type', 'Rate', 'Email', 
                    'Team IDs', 'Phone Number', 'Job Title', 'Company', 'Is Location Based', 
                    'Location Based User', 'Location Names'
                ],
                rows: [
                    ['aae6fd04-60c8-4ace-bef4-cb58ba4df918', 'wox', 'tax', 'Active', 'OWNER', '', 'woxxtax140@dreamseg.com', '', '8576735643', 'n/a', 'woxctax', 'FALSE', 'FALSE', ''],
                    ['3b1f3272-077a-4218-8f47-e3e5af275799', 'Janot', '', 'Active', 'Technician', '', 'janot17680@hireddify.com', '', '', 'n/a', 'woxctax', 'FALSE', 'FALSE', '']
                ]
            };
        }
        if (dataSet.sampleData && dataSet.sampleData.length > 0) {
            const headers = Object.keys(dataSet.sampleData[0]);
            const rows = dataSet.sampleData.map(item => headers.map(h => (item as any)[h] !== undefined ? String((item as any)[h]) : ''));
            return { headers, rows };
        }
        return {
            headers: ['Name', 'Description'],
            rows: [['Sample Item 1', 'Standard item description']]
        };
    };

    // Build structured editable rows from rawRows and columnMapping
    const buildMappedRows = (mapping: Record<number, string>, hIndex: number, raw: any[][]) => {
        const sourceRows = raw.length > 0 ? raw : getFallbackSourceRows(selectedDataSet);
        const dataRows = hIndex === -1 ? sourceRows : sourceRows.slice(hIndex + 1);
        const mapped = dataRows.map((r, rIdx) => {
            const rowObj: Record<string, any> = { _id: rIdx + 1 };
            targetColumns.forEach(f => {
                rowObj[f.key] = f.type === 'checkbox' ? false : '';
            });
            Object.entries(mapping).forEach(([colIdxStr, fieldKey]) => {
                const colIdx = Number(colIdxStr);
                if (fieldKey && fieldKey !== 'ignore') {
                    const rawVal = r[colIdx] !== undefined ? String(r[colIdx]).trim() : '';
                    if (fieldKey === 'isLocationBased') {
                        rowObj[fieldKey] = rawVal.toLowerCase() === 'true' || rawVal.toLowerCase() === 'yes';
                    } else {
                        rowObj[fieldKey] = rawVal;
                    }
                }
            });
            return rowObj;
        });
        return mapped.filter(r => Object.values(r).some(val => val !== '' && val !== false && val !== r._id));
    };

    // Check row errors (email required and valid, first name required for People)
    const getRowErrors = (row: Record<string, any>) => {
        const errors: string[] = [];
        if (selectedDataSet.id === 'people') {
            if (!row.email || !String(row.email).trim()) {
                errors.push('Email is required');
            } else if (!String(row.email).includes('@')) {
                errors.push('Invalid email format');
            }
            if (!row.firstName && !row.name) {
                errors.push('First name is required');
            }
        }
        return errors;
    };

    // Count invalid email rows for header badge
    const emailErrorCount = editableRows.filter(r => {
        if (!r.email || !String(r.email).trim()) return true;
        if (!String(r.email).includes('@')) return true;
        return false;
    }).length;

    // Handle file selection and parsing into raw 2D array
    const processUploadedFile = (uploadedFile: File) => {
        setFile(uploadedFile);
        setIsManualMode(false);
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = new Uint8Array(e.target?.result as ArrayBuffer);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                const parsedRows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

                if (!parsedRows || parsedRows.length === 0) {
                    toast.error('The selected file contains no rows');
                    return;
                }

                setRawRows(parsedRows);
                setHeaderRowIndex(0);
                const headers = parsedRows[0] || [];
                const autoMap = generateAutoMapping(headers);
                setColumnMapping(autoMap);

                // Advance to Step 2: Set header
                setWizardStep(2);
            } catch (err: any) {
                toast.error('Failed to parse file: ' + err.message);
            }
        };
        reader.readAsArrayBuffer(uploadedFile);
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (selectedFile) {
            processUploadedFile(selectedFile);
        }
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        const droppedFile = e.dataTransfer.files?.[0];
        if (droppedFile) {
            processUploadedFile(droppedFile);
        }
    };

    // Manual Data Entry Handler (Directly opens Step 5 spreadsheet editor with exact table heads)
    const handleManualEntry = () => {
        setIsManualMode(true);
        // Pre-populate 3 rows matching the structure in user's image
        const initialManualRows = [
            { _id: 1, id: '', email: 'john.doe@example.com', accountType: 'Technician', firstName: 'John', lastName: 'Doe', jobTitle: 'Maintenance Lead', companyName: 'Juric', phone: '+1 555-0101', hourlyRate: '45', teams: '', isLocationBased: false, locationIds: '' },
            { _id: 2, id: '', email: '', accountType: 'Technician', firstName: '', lastName: '', jobTitle: '', companyName: '', phone: '', hourlyRate: '', teams: '', isLocationBased: true, locationIds: '' },
            { _id: 3, id: '', email: '', accountType: 'Technician', firstName: '', lastName: '', jobTitle: '', companyName: '', phone: '', hourlyRate: '', teams: '', isLocationBased: false, locationIds: '' },
        ];
        setEditableRows(initialManualRows);
        setWizardStep(5);
    };

    const handleDownloadTemplate = () => {
        const worksheet = XLSX.utils.json_to_sheet(selectedDataSet.sampleData);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, `${selectedDataSet.name} Template`);
        XLSX.writeFile(workbook, selectedDataSet.templateFilename);
        toast.success(`${selectedDataSet.name} template downloaded successfully`);
    };

    const handleExportCurrent = async () => {
        if (selectedDataSet.id === 'people' && filteredUsers && filteredUsers.length > 0) {
            const data = filteredUsers.map((user: any) => {
                const nameParts = (user.name || '').trim().split(' ');
                const firstName = user.firstName || nameParts[0] || '';
                const lastName = user.lastName || nameParts.slice(1).join(' ') || '';
                const isLocationBased = (user.assignedLocationIds?.length > 0 || user.locationRefs?.length > 0 || user.locations?.length > 0) ? 'TRUE' : 'FALSE';
                const locNames = Array.isArray(user.locationRefs)
                    ? user.locationRefs.map((l: any) => l.name).filter(Boolean).join(', ')
                    : (Array.isArray(user.locations) ? user.locations.map((l: any) => l.name || l.location?.name).filter(Boolean).join(', ') : '');

                return {
                    'ID': user.id || '',
                    'First Name': firstName,
                    'Last Name': lastName,
                    'Status': user.status || 'Active',
                    'Account Type': user.accountType || user.roleName || user.role || 'Technician',
                    'Rate': user.hourlyRate !== undefined && user.hourlyRate !== null ? Number(user.hourlyRate) : '',
                    'Email': user.email || '',
                    'Team IDs': Array.isArray(user.teams) ? user.teams.map((t: any) => t.id || t.name || t).join(', ') : (user.teamIds?.join(', ') || ''),
                    'Phone Number': user.phone || '',
                    'Job Title': user.jobTitle || 'n/a',
                    'Company': user.companyName || user.company || '',
                    'Is Location Based': isLocationBased,
                    'Location Based User': isLocationBased,
                    'Location Names': locNames
                };
            });

            const worksheet = XLSX.utils.json_to_sheet(data);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, 'People');
            XLSX.writeFile(workbook, `Juric_People_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
            toast.success('Current people exported in Juric format');
            return;
        }

        setIsExporting(true);
        const exportToast = toast.loading(`Generating ${selectedDataSet.name} export...`);
        try {
            const response = await api.get(`/import/export/${selectedDataSet.id}`, {
                responseType: 'blob'
            });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `Juric_${selectedDataSet.name.replace(/[^a-zA-Z0-9]/g, '_')}_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            toast.success(`${selectedDataSet.name} export downloaded`, { id: exportToast });
        } catch (error: any) {
            toast.error(error.response?.data?.message || `Failed to export ${selectedDataSet.name}`, { id: exportToast });
        } finally {
            setIsExporting(false);
        }
    };

    // Advance to Step 3 (Match columns)
    const handleConfirmHeader = () => {
        const sourceRows = rawRows.length > 0 ? rawRows : getFallbackSourceRows(selectedDataSet);
        if (rawRows.length === 0) {
            setRawRows(sourceRows);
        }
        const headers = sourceRows[headerRowIndex] || [];
        const autoMap = generateAutoMapping(headers);
        setColumnMapping(autoMap);
        setWizardStep(3);
    };

    // When the file has no column names (Row 1 is already data)
    const handleNoColumnNames = () => {
        const sourceRows = rawRows.length > 0 ? rawRows : getFallbackSourceRows(selectedDataSet);
        if (rawRows.length === 0) {
            setRawRows(sourceRows);
        }
        setHeaderRowIndex(-1);
        const colCount = (sourceRows[0] || []).length || 3;
        const genericHeaders = Array.from({ length: colCount }, (_, i) => `Column ${getExcelColumnLetter(i)}`);
        const autoMap = generateAutoMapping(genericHeaders);
        setColumnMapping(autoMap);
        setWizardStep(3);
    };

    // Ignore all columns in Step 3
    const handleIgnoreAll = () => {
        const fallback = getFallbackHeadersAndRows(selectedDataSet);
        const sourceHeaders = (headerRowIndex !== -1 && rawRows[headerRowIndex]?.length > 0)
            ? rawRows[headerRowIndex]
            : fallback.headers;
        const updated: Record<number, string> = {};
        sourceHeaders.forEach((_, idx) => {
            updated[idx] = 'ignore';
        });
        setColumnMapping(updated);
        toast('All columns set to unmapped', { icon: '👁️' });
    };

    // Ignore single column in Step 3
    const handleIgnoreColumn = (colIdx: number) => {
        setColumnMapping(prev => ({
            ...prev,
            [colIdx]: 'ignore'
        }));
    };

    // Advance to Step 4 (Bulk fix)
    const handleConfirmMapping = () => {
        const fallback = getFallbackHeadersAndRows(selectedDataSet);
        const sourceRows = rawRows.length > 0 ? rawRows : [fallback.headers, ...fallback.rows];
        const mapped = buildMappedRows(columnMapping, headerRowIndex, sourceRows);
        setEditableRows(mapped);
        setWizardStep(4);
    };

    // Advance to Step 5 (Review and edit)
    const handleProceedToReview = () => {
        setWizardStep(5);
    };

    // Cell edit in spreadsheet grid
    const handleCellChange = (rowIndex: number, fieldKey: string, value: any) => {
        const updated = [...editableRows];
        updated[rowIndex] = { ...updated[rowIndex], [fieldKey]: value };
        setEditableRows(updated);
    };

    const handleAddRow = () => {
        const newRow: Record<string, any> = { _id: editableRows.length + 1 };
        targetColumns.forEach(f => {
            newRow[f.key] = f.type === 'checkbox' ? false : (f.type === 'select' ? 'Technician' : '');
        });
        setEditableRows([...editableRows, newRow]);
    };

    const handleDeleteRow = (index: number) => {
        const updated = editableRows.filter((_, idx) => idx !== index);
        setEditableRows(updated);
    };

    // Toolbar Actions - Find and Replace Execution
    const handleExecuteFindAndReplace = () => {
        let replacedCount = 0;
        const targetCols = findColumnKey === 'all'
            ? targetColumns
            : targetColumns.filter(c => c.key === findColumnKey);

        const isFindingEmpty = findText.trim() === '' || findText.trim().toLowerCase() === 'empty cell';

        const updated = editableRows.map(row => {
            const newRow = { ...row };
            targetCols.forEach(col => {
                const rawVal = newRow[col.key];
                const currentStr = rawVal !== undefined && rawVal !== null ? String(rawVal) : '';

                if (isFindingEmpty) {
                    // Empty cell replacement
                    if (currentStr.trim() === '') {
                        if (col.type === 'checkbox') {
                            newRow[col.key] = replaceText.toLowerCase() === 'true' || replaceText.toLowerCase() === 'yes';
                        } else {
                            newRow[col.key] = replaceText;
                        }
                        replacedCount++;
                    }
                } else if (matchEntireCell) {
                    // Match entire cell
                    const isMatch = matchCase
                        ? currentStr === findText
                        : currentStr.toLowerCase() === findText.toLowerCase();

                    if (isMatch) {
                        if (col.type === 'checkbox') {
                            newRow[col.key] = replaceText.toLowerCase() === 'true' || replaceText.toLowerCase() === 'yes';
                        } else {
                            newRow[col.key] = replaceText;
                        }
                        replacedCount++;
                    }
                } else {
                    // Substring match
                    if (currentStr.length > 0) {
                        const flags = matchCase ? 'g' : 'gi';
                        const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                        const regex = new RegExp(escaped, flags);
                        if (regex.test(currentStr)) {
                            newRow[col.key] = currentStr.replace(regex, replaceText);
                            replacedCount++;
                        }
                    }
                }
            });
            return newRow;
        });

        if (replacedCount === 0) {
            toast('No matching cells found to replace', { icon: 'ℹ️' });
        } else {
            setEditableRows(updated);
            toast.success(`Successfully replaced ${replacedCount} cell value${replacedCount > 1 ? 's' : ''}`);
        }
        setShowFindReplaceModal(false);
    };

    const handleExportCurrentGrid = () => {
        const worksheet = XLSX.utils.json_to_sheet(editableRows.map(({ _id, ...rest }) => rest));
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Review Data');
        XLSX.writeFile(workbook, `Juric_Review_${selectedDataSet.name}_${new Date().toISOString().split('T')[0]}.xlsx`);
        toast.success('Grid data exported to Excel');
    };

    // Submit finalized data to backend
    const handleCompleteImport = async () => {
        // In manual mode, if user enters data, filter valid rows
        const validRowsToSubmit = editableRows.filter(r => 
            selectedDataSet.id === 'people' ? (r.email && (r.firstName || r.name)) : true
        );

        if (validRowsToSubmit.length === 0) {
            toast.error('No valid records to import. Please ensure Email and First Name are provided.');
            return;
        }

        setIsImporting(true);
        const loadingToast = toast.loading(`Importing ${validRowsToSubmit.length} ${selectedDataSet.name}...`);

        try {
            const submitData = validRowsToSubmit.map(({ _id, ...rest }) => {
                if (selectedDataSet.id === 'people') {
                    return {
                        'ID': rest.id || '',
                        'First Name': rest.firstName || '',
                        'Last Name': rest.lastName || '',
                        'Email': rest.email || '',
                        'Account Type': rest.accountType || 'Technician',
                        'Job Title': rest.jobTitle || '',
                        'Company': rest.companyName || '',
                        'Phone Number': rest.phone || '',
                        'Rate': rest.hourlyRate ? Number(rest.hourlyRate) : '',
                        'Team IDs': rest.teams || '',
                        'Is Location Based': rest.isLocationBased ? 'TRUE' : 'FALSE',
                        'Location Based User': rest.isLocationBased ? 'TRUE' : 'FALSE',
                        'Location Names': rest.locationIds || '',
                    };
                }
                return rest;
            });

            const worksheet = XLSX.utils.json_to_sheet(submitData);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, selectedDataSet.name);
            const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
            const excelBlob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

            const formData = new FormData();
            formData.append('file', excelBlob, `${selectedDataSet.name}_import.xlsx`);

            const response = await api.post(selectedDataSet.endpoint, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            setResults(response.data);
            setStep('results');

            queryClient.invalidateQueries({ queryKey: ['users'] });
            queryClient.invalidateQueries({ queryKey: ['teams'] });
            queryClient.invalidateQueries({ queryKey: ['invitations'] });
            queryClient.invalidateQueries({ queryKey: ['workOrders'] });
            queryClient.invalidateQueries({ queryKey: ['locations'] });
            queryClient.invalidateQueries({ queryKey: ['assets'] });
            queryClient.invalidateQueries({ queryKey: ['parts'] });

            toast.success('Import completed successfully', { id: loadingToast });
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Import process failed', { id: loadingToast });
        } finally {
            setIsImporting(false);
        }
    };

    const resetModal = () => {
        try {
            setStep('select');
            setWizardStep(1);
            setIsManualMode(false);
            setShowGuidelines(false);
            setFilterOnlyErrors(false);
            setShowSearchBar(false);
            setShowFindReplaceModal(false);
            setFile(null);
            setRawRows([]);
            setEditableRows([]);
            setResults(null);
            setIsDropdownOpen(false);
            setSearchTerm('');
        } catch (err) {
            console.error('Error resetting import modal:', err);
        } finally {
            onClose();
        }
    };

    // Filter displayed rows based on errors or search
    const displayedRows = editableRows.filter(row => {
        if (filterOnlyErrors) {
            const errs = getRowErrors(row);
            if (errs.length === 0) return false;
        }
        if (searchTableQuery) {
            const match = Object.values(row).some(v => String(v).toLowerCase().includes(searchTableQuery.toLowerCase()));
            if (!match) return false;
        }
        return true;
    });

    return (
        <div 
            onClick={(e) => {
                if (e.target === e.currentTarget) {
                    resetModal();
                }
            }}
            className="fixed inset-0 z-[1200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
        >
            <div className={`w-full ${step === 'wizard' ? 'max-w-6xl' : 'max-w-2xl'} bg-white rounded-2xl shadow-2xl overflow-hidden border border-gray-100 flex flex-col transition-all duration-300 max-h-[92vh]`}>
                
                {/* --- TOP STEPPER HEADER --- */}
                {step === 'wizard' ? (
                    <div className="flex items-center justify-between px-8 py-3.5 border-b border-border/60 bg-white">
                        {/* Go Back button (Matching uploaded image) */}
                        <div className="min-w-[120px] flex items-center">
                            {wizardStep > 1 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (isManualMode) {
                                            setWizardStep(1);
                                        } else {
                                            setWizardStep(wizardStep - 1);
                                        }
                                    }}
                                    className="px-3.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-[13px] font-semibold text-slate-700 flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                                >
                                    <ArrowLeft className="w-4 h-4" />
                                    Go Back
                                </button>
                            )}
                        </div>

                        <div className="flex-1 flex items-center justify-center gap-6 sm:gap-8 overflow-x-auto py-1">
                            {isManualMode ? (
                                /* 2-Step Stepper (Upload -> Review and edit) for Manual Entry as shown in image */
                                <>
                                    <div className="flex items-center gap-2 select-none whitespace-nowrap">
                                        <div className="w-5 h-5 rounded-full flex items-center justify-center text-[12px] font-bold bg-emerald-600 text-white shadow-xs">
                                            <Check className="w-3 h-3 stroke-[3]" />
                                        </div>
                                        <span className="text-[13px] font-semibold text-emerald-700">
                                            Upload
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 select-none whitespace-nowrap">
                                        <div className="w-5 h-5 rounded-full flex items-center justify-center text-[12px] font-bold bg-primary text-white shadow-sm ring-2 ring-primary/20">
                                            2
                                        </div>
                                        <span className="text-[13px] font-bold text-slate-900">
                                            Review and edit
                                        </span>
                                    </div>
                                </>
                            ) : (
                                /* Standard 5-Step Stepper for File Upload Pipeline */
                                WIZARD_STEPS.map((s) => {
                                    const isActive = wizardStep === s.id;
                                    const isCompleted = wizardStep > s.id;
                                    return (
                                        <div key={s.id} className="flex items-center gap-2 select-none whitespace-nowrap">
                                            <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[12px] font-bold transition-all ${
                                                isActive 
                                                    ? 'bg-primary text-white shadow-sm ring-2 ring-primary/20' 
                                                    : isCompleted
                                                    ? 'bg-emerald-600 text-white'
                                                    : 'border border-slate-300 text-slate-500 bg-white'
                                            }`}>
                                                {isCompleted ? <Check className="w-3 h-3 stroke-[3]" /> : s.id}
                                            </div>
                                            <span className={`text-[13px] transition-colors ${
                                                isActive 
                                                    ? 'font-bold text-slate-900' 
                                                    : isCompleted
                                                    ? 'font-semibold text-slate-700'
                                                    : 'font-normal text-slate-500'
                                            }`}>
                                                {s.label}
                                            </span>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        <div className="min-w-[120px] flex justify-end">
                            <button 
                                type="button"
                                onClick={resetModal} 
                                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                                aria-label="Close"
                                title="Close"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                ) : (
                    /* Initial Select Screen Header */
                    <div className="flex items-center justify-between px-6 py-4 border-b border-border/60 bg-muted/30">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                                <FileSpreadsheet className="w-4 h-4" />
                            </div>
                            <h2 className="text-[15px] font-bold text-foreground tracking-tight">
                                Import Data into Juric
                            </h2>
                        </div>
                        <button 
                            type="button"
                            onClick={resetModal} 
                            aria-label="Close"
                            title="Close"
                            className="p-1.5 hover:bg-slate-200/80 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                )}

                {/* --- MODAL CONTENT --- */}
                <div className="p-8 overflow-y-auto flex-1">
                    
                    {/* IN-MODAL GUIDELINES VIEW */}
                    {showGuidelines && (
                        <div className="space-y-6 animate-in fade-in duration-200">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <button 
                                        onClick={() => setShowGuidelines(false)}
                                        className="p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                    >
                                        <ArrowLeft className="w-4 h-4" />
                                    </button>
                                    <h3 className="text-[18px] font-bold text-foreground">
                                        Juric Import Guidelines: {selectedDataSet.name}
                                    </h3>
                                </div>
                                <button
                                    onClick={handleDownloadTemplate}
                                    className="px-3.5 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg text-[13px] font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
                                >
                                    <Download className="w-3.5 h-3.5" />
                                    Download Template
                                </button>
                            </div>

                            <div className="p-4 bg-muted/30 rounded-xl border border-border/60 text-[13px] text-muted-foreground space-y-2">
                                <p className="font-semibold text-foreground flex items-center gap-1.5">
                                    <Info className="w-4 h-4 text-primary" />
                                    Accepted File Formats & Formatting Tips:
                                </p>
                                <ul className="list-disc pl-5 space-y-1">
                                    <li>Supported formats: <strong>.csv</strong>, <strong>.tsv</strong>, <strong>.txt</strong>, <strong>.xls</strong>, <strong>.xlsx</strong>, or <strong>.xml</strong>.</li>
                                    <li>Ensure column headers on Row 1 match the template field names.</li>
                                    <li>{selectedDataSet.tip}</li>
                                </ul>
                            </div>

                            <div className="pt-2 flex justify-end">
                                <button
                                    onClick={() => setShowGuidelines(false)}
                                    className="px-6 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-[13px] font-semibold transition-all cursor-pointer shadow-sm"
                                >
                                    Back to Import
                                </button>
                            </div>
                        </div>
                    )}

                    {/* SELECT DATASET VIEW */}
                    {!showGuidelines && step === 'select' && (
                        <div className="space-y-6">
                            <div>
                                <h3 className="text-[22px] font-bold text-foreground tracking-tight">
                                    Import Data
                                </h3>
                            </div>

                            {/* Data Set Dropdown */}
                            <div className="space-y-2" ref={dropdownRef}>
                                <label className="block text-[13px] font-semibold text-foreground/80">
                                    Data Set
                                </label>
                                <div className="relative max-w-sm">
                                    <div
                                        onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                                        className={`w-full px-4 py-2.5 bg-card border rounded-xl text-[14px] font-medium text-foreground transition-all flex items-center justify-between cursor-pointer select-none shadow-sm ${
                                            isDropdownOpen 
                                                ? 'border-primary ring-2 ring-primary/20 shadow-primary/5' 
                                                : 'border-border hover:border-foreground/30'
                                        }`}
                                    >
                                        <span className="truncate">{selectedDataSet.name}</span>
                                        <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${isDropdownOpen ? 'rotate-180 text-primary' : ''}`} />
                                    </div>

                                    {isDropdownOpen && (
                                        <div className="absolute top-full left-0 right-0 mt-1.5 bg-card border border-border/80 rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                                            <div className="p-2 border-b border-border/40 bg-muted/20 flex items-center gap-2">
                                                <Search className="w-3.5 h-3.5 text-muted-foreground ml-1" />
                                                <input
                                                    type="text"
                                                    value={searchTerm}
                                                    onChange={(e) => setSearchTerm(e.target.value)}
                                                    placeholder="Search data set..."
                                                    className="w-full bg-transparent text-[13px] text-foreground placeholder:text-muted-foreground outline-none"
                                                    autoFocus
                                                />
                                            </div>

                                            <div className="max-h-60 overflow-y-auto py-1 divide-y divide-border/20">
                                                {filteredOptions.length > 0 ? (
                                                    filteredOptions.map((opt) => {
                                                        const isSelected = opt.id === selectedDataSet.id;
                                                        return (
                                                            <div
                                                                key={opt.id}
                                                                onClick={() => handleSelectOption(opt)}
                                                                className={`px-4 py-2.5 text-[14px] cursor-pointer transition-colors flex items-center justify-between ${
                                                                    isSelected
                                                                        ? 'font-bold text-foreground bg-muted/50'
                                                                        : 'text-foreground/90 font-normal hover:bg-muted/40 hover:text-foreground'
                                                                }`}
                                                            >
                                                                <span>{opt.name}</span>
                                                                {isSelected && (
                                                                    <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                                                                )}
                                                            </div>
                                                        );
                                                    })
                                                ) : (
                                                    <div className="px-4 py-3 text-[13px] text-muted-foreground text-center">
                                                        No matching data set
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Start Import Process Button -> Opens 5-Step Wizard */}
                            <div className="pt-2">
                                <button
                                    onClick={() => {
                                        setStep('wizard');
                                        setWizardStep(1);
                                        setIsManualMode(false);
                                    }}
                                    className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-[14px] font-semibold transition-all shadow-md shadow-primary/20 active:scale-95 flex items-center gap-2 cursor-pointer"
                                >
                                    Start {selectedDataSet.name} Import Process
                                </button>
                            </div>

                            {/* Action Links & Tips */}
                            <div className="border-t border-border/60 pt-6 mt-6">
                                <div className="flex flex-wrap items-center gap-3 text-[14px] font-semibold text-primary">
                                    <button 
                                        type="button" 
                                        onClick={handleDownloadTemplate} 
                                        className="hover:underline flex items-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                        Download Template
                                    </button>
                                    <span className="text-muted-foreground/40 font-normal">|</span>
                                    <button 
                                        type="button" 
                                        onClick={handleExportCurrent} 
                                        disabled={isExporting}
                                        className="hover:underline flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                        {isExporting ? 'Exporting...' : `Export Current ${selectedDataSet.name === 'People' ? 'Peoples' : selectedDataSet.name}`}
                                    </button>
                                    <span className="text-muted-foreground/40 font-normal">|</span>
                                    <button
                                        type="button"
                                        onClick={() => setShowGuidelines(true)}
                                        className="hover:underline flex items-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                        See Examples & Tutorials
                                        <BookOpen className="w-3.5 h-3.5" />
                                    </button>
                                </div>

                                <p className="text-[12px] text-muted-foreground mt-4 leading-relaxed">
                                    <span className="font-semibold text-foreground">Tip:</span> {selectedDataSet.tip.replace(/^Tip:\s*/, '')}
                                </p>
                            </div>
                        </div>
                    )}

                    {/* WIZARD STEP 1: UPLOAD (Exact Match to User's Uploaded Screenshot) */}
                    {!showGuidelines && step === 'wizard' && wizardStep === 1 && (
                        <div className="space-y-6 animate-in fade-in duration-200">
                            <div>
                                <h3 className="text-[22px] font-bold text-slate-800 tracking-tight">
                                    Add {selectedDataSet.name}
                                </h3>
                            </div>

                            {/* Large Dashed Dropzone Container with Background Table Graphic */}
                            <div
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={handleDrop}
                                onClick={() => fileInputRef.current?.click()}
                                className="border border-dashed border-slate-300 rounded-xl relative overflow-hidden bg-slate-50/50 hover:bg-slate-50/80 transition-all cursor-pointer min-h-[300px] flex flex-col items-center justify-center p-8 select-none group"
                            >
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".csv, .tsv, .txt, .xls, .xlsx, .xml"
                                    onChange={handleFileChange}
                                    className="hidden"
                                />

                                {/* Background Faded Table Graphic (Exact representation of image) */}
                                <div className="absolute inset-x-8 inset-y-6 opacity-35 pointer-events-none overflow-hidden flex flex-col justify-center">
                                    <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
                                        <div className="grid grid-cols-9 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 py-2 px-3 text-center">
                                            <div>ID</div>
                                            <div>Email</div>
                                            <div>Account type</div>
                                            <div>First name</div>
                                            <div>Last name</div>
                                            <div>Job title</div>
                                            <div>Company name</div>
                                            <div>Phone number</div>
                                            <div>Rate</div>
                                        </div>
                                        {[1, 2, 3, 4].map((r) => (
                                            <div key={r} className="grid grid-cols-9 py-2.5 px-3 border-b border-slate-100 last:border-b-0 items-center justify-items-center">
                                                <div className="w-8 h-2.5 bg-slate-200 rounded-full" />
                                                <div className="w-14 h-2.5 bg-slate-200 rounded-full" />
                                                <div className="w-14 h-2.5 bg-slate-200 rounded-full" />
                                                <div className="w-12 h-2.5 bg-slate-200 rounded-full" />
                                                <div className="w-12 h-2.5 bg-slate-200 rounded-full" />
                                                <div className="w-12 h-2.5 bg-slate-200 rounded-full" />
                                                <div className="w-16 h-2.5 bg-slate-200 rounded-full" />
                                                <div className="w-14 h-2.5 bg-slate-200 rounded-full" />
                                                <div className="w-8 h-2.5 bg-slate-200 rounded-full" />
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Dropzone Foreground Call-to-action */}
                                <div className="relative z-10 flex flex-col items-center text-center">
                                    <p className="text-[16px] font-bold text-slate-800 tracking-tight">
                                        Drag and drop a file here
                                    </p>
                                    <p className="text-[13px] text-slate-500 mt-1 mb-5">
                                        You can upload: .csv, .tsv, .txt, .xls, .xlsx, .xml
                                    </p>
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            fileInputRef.current?.click();
                                        }}
                                        className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-white font-semibold text-[14px] rounded-lg shadow-sm transition-all active:scale-95 cursor-pointer"
                                    >
                                        Choose a file
                                    </button>
                                </div>
                            </div>

                            {/* Divider */}
                            <div className="flex items-center justify-center my-6">
                                <div className="h-[1px] bg-slate-200 flex-1 max-w-[140px]" />
                                <span className="px-4 text-[13px] text-slate-400 font-medium">or</span>
                                <div className="h-[1px] bg-slate-200 flex-1 max-w-[140px]" />
                            </div>

                            {/* Manually Enter Your Data Button */}
                            <div className="text-center">
                                <button
                                    type="button"
                                    onClick={handleManualEntry}
                                    className="px-5 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-[13px] font-semibold text-slate-700 shadow-xs transition-all flex items-center gap-2.5 cursor-pointer mx-auto active:scale-95"
                                >
                                    <Table className="w-4 h-4 text-slate-600" />
                                    Manually enter your data
                                </button>
                            </div>
                        </div>
                    )}

                    {/* WIZARD STEP 2: SET HEADER (Exact Match to User's Uploaded Screenshot) */}
                    {!showGuidelines && step === 'wizard' && wizardStep === 2 && (() => {
                        const previewData = rawRows.length > 0 ? rawRows.slice(0, 8) : getFallbackSourceRows(selectedDataSet);
                        const numCols = Math.max(...previewData.map(r => r.length), 3);
                        const colLetters = Array.from({ length: numCols }, (_, i) => getExcelColumnLetter(i));

                        return (
                            <div className="space-y-6 animate-in fade-in duration-200">
                                <div>
                                    <h3 className="text-[22px] font-bold text-slate-800 tracking-tight">
                                        Select the header row
                                    </h3>
                                    <p className="text-[14px] text-slate-500 mt-1">
                                        We've pre-selected the row that seems to contain column names. Click a row to change the selection.
                                    </p>
                                </div>

                                {/* Action Buttons matching screenshot */}
                                <div className="flex flex-wrap items-center gap-3">
                                    <button
                                        type="button"
                                        onClick={handleConfirmHeader}
                                        className="px-5 py-2.5 bg-primary hover:bg-primary/90 text-white font-semibold text-[14px] rounded-lg shadow-sm transition-all cursor-pointer active:scale-95"
                                    >
                                        Confirm selection and continue
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleNoColumnNames}
                                        className="px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-medium text-[14px] rounded-lg transition-all cursor-pointer shadow-2xs hover:border-slate-400"
                                    >
                                        The file has no column names
                                    </button>
                                </div>

                                {/* Excel-style Table Grid Container */}
                                <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white shadow-2xs max-h-80">
                                    <table className="w-full text-left text-[13px] border-collapse select-none">
                                        {/* Top Column Letters Row: Corner empty cell, A, B, C... */}
                                        <thead>
                                            <tr className="border-b border-slate-200 bg-white">
                                                <th className="w-12 px-3 py-2 border-r border-slate-200 bg-white text-center"></th>
                                                {colLetters.map((letter, cIdx) => (
                                                    <th 
                                                        key={cIdx} 
                                                        className="px-4 py-2 text-[12px] font-bold text-slate-600 border-r border-slate-200 last:border-r-0 min-w-[170px] bg-white"
                                                    >
                                                        {letter}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {previewData.map((row, rIdx) => {
                                                const isSelected = headerRowIndex === rIdx;
                                                return (
                                                    <tr 
                                                        key={rIdx} 
                                                        onClick={() => setHeaderRowIndex(rIdx)}
                                                        className={`cursor-pointer transition-colors ${
                                                            isSelected 
                                                                ? 'bg-blue-50/25 font-bold text-slate-900 border-y-2 border-primary' 
                                                                : 'hover:bg-slate-50 text-slate-700 border-b border-slate-200'
                                                        }`}
                                                    >
                                                        {/* Row Index */}
                                                        <td className={`w-12 px-3 py-2.5 text-center font-mono text-[12px] border-r border-slate-200 ${
                                                            isSelected ? 'bg-primary/10 text-primary font-bold' : 'bg-white text-slate-500'
                                                        }`}>
                                                            {rIdx + 1}
                                                        </td>

                                                        {/* Row Cells */}
                                                        {Array.from({ length: numCols }).map((_, cIdx) => {
                                                            const cell = row[cIdx];
                                                            return (
                                                                <td 
                                                                    key={cIdx} 
                                                                    className={`px-4 py-2.5 whitespace-nowrap border-r border-slate-200 last:border-r-0 max-w-xs truncate ${
                                                                        isSelected ? 'border-y-2 border-primary' : ''
                                                                    }`}
                                                                >
                                                                    {cell !== undefined && cell !== null && String(cell) !== '' ? String(cell) : ''}
                                                                </td>
                                                            );
                                                        })}
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        );
                    })()}

                    {/* WIZARD STEP 3: MATCH YOUR COLUMNS (Exact Match to User's Uploaded Screenshot) */}
                    {!showGuidelines && step === 'wizard' && wizardStep === 3 && (() => {
                        const fallback = getFallbackHeadersAndRows(selectedDataSet);
                        const fallbackHeaders = fallback.headers;
                        const fallbackRows = fallback.rows;

                        const sourceHeaders = (headerRowIndex !== -1 && rawRows[headerRowIndex]?.length > 0)
                            ? rawRows[headerRowIndex]
                            : fallbackHeaders;

                        const sampleRows = (headerRowIndex !== -1 && rawRows.length > headerRowIndex + 1)
                            ? rawRows.slice(headerRowIndex + 1, headerRowIndex + 3)
                            : fallbackRows;

                        // Build active mapping map with AI auto-suggestions
                        const currentMapping = { ...columnMapping };
                        sourceHeaders.forEach((h, idx) => {
                            if (currentMapping[idx] === undefined) {
                                const norm = String(h || '').trim().toLowerCase();
                                const exact = targetColumns.find(t => t.label.toLowerCase() === norm);
                                if (exact) {
                                    currentMapping[idx] = exact.key;
                                } else {
                                    const alias = targetColumns.find(t => t.aliases.includes(norm) || norm.includes(t.key.toLowerCase()));
                                    currentMapping[idx] = alias ? alias.key : 'ignore';
                                }
                            }
                        });

                        // Filter by unmatched only if toggled
                        const displayedIndices = sourceHeaders
                            .map((_, idx) => idx)
                            .filter(idx => {
                                if (!showUnmatchedOnly) return true;
                                const mapped = currentMapping[idx];
                                return !mapped || mapped === 'ignore';
                            });

                        return (
                            <div className="space-y-4 animate-in fade-in duration-200">
                                {/* Top Header Bar: Title, Subtitle, Ignore all, and Show unmatched only */}
                                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                    <div>
                                        <h3 className="text-[22px] font-bold text-slate-800 tracking-tight">
                                            Match your columns
                                        </h3>
                                        <p className="text-[13px] text-slate-500 mt-0.5">
                                            We use AI to suggest matches where possible. Review and confirm matches below.
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-5 shrink-0 select-none">
                                        <button
                                            type="button"
                                            onClick={handleIgnoreAll}
                                            className="flex items-center gap-1.5 text-[13px] font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                                        >
                                            <EyeOff className="w-3.5 h-3.5" />
                                            Ignore all
                                        </button>

                                        <label className="flex items-center gap-2 cursor-pointer select-none">
                                            <button
                                                type="button"
                                                role="switch"
                                                aria-checked={showUnmatchedOnly}
                                                onClick={() => setShowUnmatchedOnly(!showUnmatchedOnly)}
                                                className={`w-8 h-4.5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                                                    showUnmatchedOnly ? 'bg-primary' : 'bg-slate-300'
                                                }`}
                                            >
                                                <div className={`w-3.5 h-3.5 rounded-full bg-white shadow-xs transform transition-transform ${
                                                    showUnmatchedOnly ? 'translate-x-3.5' : 'translate-x-0'
                                                }`} />
                                            </button>
                                            <span className="text-[13px] font-medium text-slate-600">
                                                Show unmatched only
                                            </span>
                                        </label>
                                    </div>
                                </div>

                                {/* Information Callout Banner */}
                                <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-blue-50/80 border border-blue-200/80 rounded-lg text-blue-900 text-[12px]">
                                    <Info className="w-4 h-4 text-blue-600 shrink-0" />
                                    <span>
                                        This step is for mapping your columns — the values shown are only a preview. No rows are removed here; every row in your file continues to the review step.
                                    </span>
                                </div>

                                {/* Column Matching Table Container */}
                                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs max-h-[52vh] overflow-y-auto">
                                    <table className="w-full text-left text-[13px] border-collapse">
                                        <thead>
                                            <tr className="border-b border-slate-200 bg-slate-50/70 sticky top-0 z-10">
                                                <th className="w-1/2 px-4 py-2.5 text-[12px] font-bold text-slate-700 border-r border-slate-200">
                                                    Your column name
                                                </th>
                                                <th className="w-1/2 px-4 py-2.5 text-[12px] font-bold text-slate-700">
                                                    Matches to
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-200">
                                            {displayedIndices.map((colIdx) => {
                                                const headerName = sourceHeaders[colIdx] || `Column ${getExcelColumnLetter(colIdx)}`;
                                                const mappedKey = currentMapping[colIdx] || 'ignore';
                                                const isMatched = mappedKey !== 'ignore';
                                                const targetField = targetColumns.find(t => t.key === mappedKey);

                                                // Determine if exact match vs fuzzy AI match
                                                const isFuzzyAiMatch = targetField && targetField.label.toLowerCase() !== headerName.toLowerCase();

                                                // Preview values
                                                const pVals = sampleRows.map(r => r[colIdx]);

                                                return (
                                                    <React.Fragment key={colIdx}>
                                                        {/* Top Row: Column header & Target dropdown selector */}
                                                        <tr className="bg-white hover:bg-slate-50/50 transition-colors">
                                                            <td className="px-4 py-2.5 border-r border-slate-200 align-top">
                                                                <div className="flex items-center gap-2 text-slate-700 font-medium text-[13px]">
                                                                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                                    <span className={headerName.startsWith('Column ') ? 'italic text-slate-400' : 'text-slate-800 font-semibold'}>
                                                                        {headerName.startsWith('Column ') ? 'No header' : headerName}
                                                                    </span>
                                                                </div>
                                                            </td>
                                                            <td className="px-4 py-2 align-top">
                                                                <div className="flex items-center gap-2">
                                                                    <div className="relative flex-1 max-w-xs">
                                                                        <select
                                                                            value={mappedKey}
                                                                            onChange={(e) => setColumnMapping({ ...columnMapping, [colIdx]: e.target.value })}
                                                                            className="w-full pl-3 pr-8 py-1.5 bg-white border border-slate-300 rounded-lg text-[13px] font-medium text-slate-800 outline-none focus:border-primary focus:ring-1 focus:ring-primary cursor-pointer shadow-2xs appearance-none truncate"
                                                                        >
                                                                            <option value="ignore">Unmatched</option>
                                                                            {targetColumns.map(tc => (
                                                                                <option key={tc.key} value={tc.key}>
                                                                                    {tc.label} {tc.required ? '*' : ''}
                                                                                </option>
                                                                            ))}
                                                                        </select>
                                                                        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1 pointer-events-none">
                                                                            {isMatched && (
                                                                                isFuzzyAiMatch ? (
                                                                                    <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                                                                                ) : (
                                                                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                                                                )
                                                                            )}
                                                                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                                                        </div>
                                                                    </div>

                                                                    {isMatched && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleIgnoreColumn(colIdx)}
                                                                            className="flex items-center gap-1 px-2.5 py-1 text-[12px] font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
                                                                        >
                                                                            <EyeOff className="w-3.5 h-3.5" />
                                                                            Ignore
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>

                                                        {/* Sub-rows: Header name + Sample preview values underneath */}
                                                        <tr className="bg-slate-50/20 text-slate-600 text-[12px]">
                                                            <td colSpan={2} className="px-4 py-1.5 space-y-1 border-b border-slate-100">
                                                                <div className="font-medium text-slate-800 truncate">
                                                                    {headerName}
                                                                </div>
                                                                {pVals.map((val, pIdx) => (
                                                                    <div key={pIdx} className="text-slate-600 font-mono text-[11px] truncate">
                                                                        {val !== undefined && val !== null && String(val) !== '' ? String(val) : '—'}
                                                                    </div>
                                                                ))}
                                                            </td>
                                                        </tr>
                                                    </React.Fragment>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Footer Confirm Button */}
                                <div className="flex items-center justify-end pt-2">
                                    <button
                                        type="button"
                                        onClick={handleConfirmMapping}
                                        className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-lg text-[14px] font-semibold transition-all shadow-sm active:scale-95 cursor-pointer"
                                    >
                                        Confirm matching and continue
                                    </button>
                                </div>
                            </div>
                        );
                    })()}

                    {/* WIZARD STEP 4: BULK FIX / VALIDATION */}
                    {!showGuidelines && step === 'wizard' && wizardStep === 4 && (
                        <div className="space-y-6 animate-in fade-in duration-200">
                            <div>
                                <h3 className="text-[20px] font-bold text-slate-800">
                                    Validate & Bulk Fix
                                </h3>
                                <p className="text-[13px] text-slate-500 mt-1">
                                    Review any validation issues before finalizing your import.
                                </p>
                            </div>

                            {/* Summary Bar */}
                            <div className="flex items-center gap-4">
                                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex-1 text-center">
                                    <p className="text-[11px] font-bold uppercase text-slate-500">Total Rows</p>
                                    <p className="text-[18px] font-bold text-slate-800">{editableRows.length}</p>
                                </div>
                                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex-1 text-center">
                                    <p className="text-[11px] font-bold uppercase text-emerald-600">Valid Rows</p>
                                    <p className="text-[18px] font-bold text-emerald-700">
                                        {editableRows.filter(r => getRowErrors(r).length === 0).length}
                                    </p>
                                </div>
                                <div className={`p-3 rounded-xl flex-1 text-center border ${emailErrorCount > 0 ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'}`}>
                                    <p className={`text-[11px] font-bold uppercase ${emailErrorCount > 0 ? 'text-amber-700' : 'text-slate-500'}`}>Issues</p>
                                    <p className={`text-[18px] font-bold ${emailErrorCount > 0 ? 'text-amber-800' : 'text-slate-800'}`}>
                                        {emailErrorCount}
                                    </p>
                                </div>
                            </div>

                            {emailErrorCount > 0 ? (
                                <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-xl text-[13px] text-amber-800 space-y-2">
                                    <p className="font-bold flex items-center gap-1.5">
                                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                                        Found {emailErrorCount} rows with missing or invalid required fields (e.g. Email).
                                    </p>
                                    <p className="text-[12px] text-amber-700">
                                        You can review and edit every cell inline in the next Review and Edit step.
                                    </p>
                                </div>
                            ) : (
                                <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 text-emerald-800">
                                    <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                                    <div>
                                        <p className="font-bold text-[14px]">All Data Looks Great!</p>
                                        <p className="text-[12px] text-emerald-700 mt-0.5">Every row passed validation and is ready to be reviewed.</p>
                                    </div>
                                </div>
                            )}

                            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                                <button
                                    onClick={() => setWizardStep(3)}
                                    className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                                >
                                    Back
                                </button>
                                <button
                                    onClick={handleProceedToReview}
                                    className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-[14px] font-semibold transition-all shadow-sm active:scale-95 flex items-center gap-2 cursor-pointer"
                                >
                                    Proceed to Review & Edit
                                    <ArrowRight className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    )}

                    {/* WIZARD STEP 5: REVIEW AND EDIT (Spreadsheet Grid matching user's exact uploaded image) */}
                    {!showGuidelines && step === 'wizard' && wizardStep === 5 && (
                        <div className="space-y-4 animate-in fade-in duration-200">
                            {/* Toolbar Header (Exact Match to User's Screenshot) */}
                            <div className="flex flex-wrap items-center justify-between gap-4 pb-1">
                                <div>
                                    <h3 className="text-[22px] font-bold text-slate-800 tracking-tight">
                                        Review and edit
                                    </h3>
                                </div>

                                <div className="flex items-center gap-2 select-none">
                                    {/* Show rows with errors Button */}
                                    <button
                                        type="button"
                                        onClick={() => setFilterOnlyErrors(!filterOnlyErrors)}
                                        className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs border ${
                                            filterOnlyErrors 
                                                ? 'bg-red-600 text-white border-red-600' 
                                                : 'text-red-700 bg-red-50 hover:bg-red-100 border-red-200'
                                        }`}
                                    >
                                        Show rows with errors
                                        {emailErrorCount > 0 && (
                                            <span className={`px-1.5 py-0.2 rounded-full text-[11px] font-bold ${filterOnlyErrors ? 'bg-white text-red-700' : 'bg-red-200 text-red-800'}`}>
                                                {emailErrorCount}
                                            </span>
                                        )}
                                    </button>

                                    {/* Find and replace Button */}
                                    <button
                                        type="button"
                                        onClick={() => setShowFindReplaceModal(true)}
                                        className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs border ${
                                            showFindReplaceModal ? 'bg-slate-100 border-slate-400 text-slate-900' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                                        }`}
                                    >
                                        <Replace className="w-3.5 h-3.5" />
                                        Find and replace
                                    </button>

                                    {/* Transform data Button */}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            // Quick data cleanup: trim whitespaces & lowercase emails
                                            const cleaned = editableRows.map(row => ({
                                                ...row,
                                                email: row.email ? String(row.email).trim().toLowerCase() : '',
                                                firstName: row.firstName ? String(row.firstName).trim() : '',
                                                lastName: row.lastName ? String(row.lastName).trim() : '',
                                            }));
                                            setEditableRows(cleaned);
                                            toast.success('Cleaned up whitespaces and normalized emails');
                                        }}
                                        className="px-3.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-[13px] font-medium text-slate-700 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                                    >
                                        <Sparkles className="w-3.5 h-3.5 text-slate-500" />
                                        Transform data
                                    </button>

                                    {/* Export Dropdown Button */}
                                    <button
                                        type="button"
                                        onClick={handleExportCurrentGrid}
                                        className="px-3.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-[13px] font-medium text-slate-700 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                                    >
                                        <Download className="w-3.5 h-3.5" />
                                        Export
                                        <ChevronDown className="w-3 h-3 text-slate-400" />
                                    </button>

                                    {/* Search Button */}
                                    <button
                                        type="button"
                                        onClick={() => setShowSearchBar(!showSearchBar)}
                                        className={`p-2 rounded-lg transition-all cursor-pointer shadow-2xs border ${
                                            showSearchBar ? 'bg-slate-100 border-slate-400 text-slate-900' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                                        }`}
                                        title="Search table"
                                    >
                                        <Search className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>

                            {/* Exact Find and Replace Modal (Exact Match to User's Uploaded Screenshot) */}
                            {showFindReplaceModal && (
                                <div className="fixed inset-0 z-[1300] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
                                    <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200/80 p-6 animate-in zoom-in-95 duration-150">
                                        {/* Modal Header */}
                                        <div className="flex items-center justify-between pb-4">
                                            <h4 className="text-[20px] font-bold text-slate-800 tracking-tight">
                                                Find and replace
                                            </h4>
                                            <button
                                                type="button"
                                                onClick={() => setShowFindReplaceModal(false)}
                                                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                                                title="Close"
                                            >
                                                <X className="w-5 h-5" />
                                            </button>
                                        </div>

                                        {/* Form Fields */}
                                        <div className="space-y-4 pt-1">
                                            {/* Find */}
                                            <div>
                                                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">
                                                    Find
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="Empty cell"
                                                    value={findText}
                                                    onChange={(e) => setFindText(e.target.value)}
                                                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-[14px] text-slate-800 placeholder:text-slate-400 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                                                    autoFocus
                                                />
                                            </div>

                                            {/* Replace with */}
                                            <div>
                                                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">
                                                    Replace with
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder=""
                                                    value={replaceText}
                                                    onChange={(e) => setReplaceText(e.target.value)}
                                                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-[14px] text-slate-800 placeholder:text-slate-400 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                                                />
                                            </div>

                                            {/* In column */}
                                            <div>
                                                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">
                                                    In column
                                                </label>
                                                <div className="relative">
                                                    <select
                                                        value={findColumnKey}
                                                        onChange={(e) => setFindColumnKey(e.target.value)}
                                                        className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-[14px] text-slate-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all cursor-pointer appearance-none pr-10"
                                                    >
                                                        <option value="all">All columns</option>
                                                        {targetColumns.map(col => (
                                                            <option key={col.key} value={col.key}>
                                                                {col.label}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                                </div>
                                            </div>

                                            {/* Toggles */}
                                            <div className="flex items-center gap-6 pt-1">
                                                {/* Match case */}
                                                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                                                    <button
                                                        type="button"
                                                        role="switch"
                                                        aria-checked={matchCase}
                                                        onClick={() => setMatchCase(!matchCase)}
                                                        className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                                                            matchCase ? 'bg-primary' : 'bg-slate-300'
                                                        }`}
                                                    >
                                                        <div className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                                                            matchCase ? 'translate-x-4' : 'translate-x-0'
                                                        }`} />
                                                    </button>
                                                    <span className="text-[13px] font-medium text-slate-700">
                                                        Match case
                                                    </span>
                                                </label>

                                                {/* Match entire cell */}
                                                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                                                    <button
                                                        type="button"
                                                        role="switch"
                                                        aria-checked={matchEntireCell}
                                                        onClick={() => setMatchEntireCell(!matchEntireCell)}
                                                        className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                                                            matchEntireCell ? 'bg-primary' : 'bg-slate-300'
                                                        }`}
                                                    >
                                                        <div className={`w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                                                            matchEntireCell ? 'translate-x-4' : 'translate-x-0'
                                                        }`} />
                                                    </button>
                                                    <span className="text-[13px] font-medium text-slate-700">
                                                        Match entire cell
                                                    </span>
                                                </label>
                                            </div>
                                        </div>

                                        {/* Footer Buttons */}
                                        <div className="flex items-center justify-end gap-3 pt-6">
                                            <button
                                                type="button"
                                                onClick={() => setShowFindReplaceModal(false)}
                                                className="px-5 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl font-semibold text-[13px] transition-all cursor-pointer shadow-2xs"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleExecuteFindAndReplace}
                                                className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl font-semibold text-[13px] transition-all cursor-pointer shadow-sm active:scale-95"
                                            >
                                                Replace
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Optional Search Bar */}
                            {showSearchBar && (
                                <div className="relative animate-in fade-in duration-150">
                                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="text"
                                        placeholder="Filter rows by text..."
                                        value={searchTableQuery}
                                        onChange={(e) => setSearchTableQuery(e.target.value)}
                                        className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-[13px] text-slate-800 outline-none focus:bg-white focus:border-primary transition-all"
                                    />
                                </div>
                            )}

                            {/* Interactive Excel-like Spreadsheet Grid with Exact Column Headers */}
                            <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-[380px] bg-white shadow-2xs">
                                <table className="w-full text-left text-[12px] border-collapse select-none">
                                    {/* Table Headers (Exact Order & Icons matching image) */}
                                    <thead className="bg-slate-50/90 border-b border-slate-200 text-slate-700 font-semibold sticky top-0 z-20 backdrop-blur-xs">
                                        <tr>
                                            {/* Row Index Column */}
                                            <th className="px-3 py-2.5 w-12 text-center border-r border-slate-200 bg-slate-50">#</th>

                                            {targetColumns.map(col => {
                                                const hasEmailErrors = col.key === 'email' && emailErrorCount > 0;
                                                return (
                                                    <th key={col.key} className="px-3 py-2.5 whitespace-nowrap border-r border-slate-200 last:border-r-0 min-w-[140px] text-slate-700">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="truncate">{col.label}</span>
                                                            
                                                            {/* Info Circle Icon */}
                                                            {col.hasInfo && (
                                                                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 cursor-help" />
                                                            )}

                                                            {/* Red Error Badge on Header (Matching Image: ⚠️ 2) */}
                                                            {hasEmailErrors && (
                                                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-200 flex items-center gap-0.5 shrink-0 ml-1">
                                                                    <AlertCircle className="w-2.5 h-2.5 text-red-600" />
                                                                    {emailErrorCount}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </th>
                                                );
                                            })}
                                        </tr>
                                    </thead>

                                    {/* Table Body (Cells & Row Highlights) */}
                                    <tbody className="divide-y divide-slate-200">
                                        {displayedRows.length > 0 ? (
                                            displayedRows.map((row, rIdx) => {
                                                const isEmailInvalid = !row.email || !String(row.email).includes('@');
                                                return (
                                                    <tr key={row._id || rIdx} className="hover:bg-slate-50/60 transition-colors">
                                                        {/* Row Number */}
                                                        <td className="px-3 py-2 text-center text-slate-500 font-mono text-[11px] border-r border-slate-200 bg-slate-50/40">
                                                            {rIdx + 1}
                                                        </td>

                                                        {targetColumns.map(col => {
                                                            const val = row[col.key];

                                                            // 1. Checkbox Column (Is Location Based User (YES/NO))
                                                            if (col.type === 'checkbox') {
                                                                return (
                                                                    <td key={col.key} className="px-3 py-1.5 border-r border-slate-200 last:border-r-0 text-center">
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={Boolean(val)}
                                                                            onChange={(e) => handleCellChange(rIdx, col.key, e.target.checked)}
                                                                            className="w-4 h-4 rounded text-primary focus:ring-primary/20 border-slate-300 cursor-pointer accent-primary"
                                                                        />
                                                                    </td>
                                                                );
                                                            }

                                                            // 2. Select Dropdown Column (Account type)
                                                            if (col.type === 'select' && col.options) {
                                                                return (
                                                                    <td key={col.key} className="p-0 border-r border-slate-200 last:border-r-0">
                                                                        <div className="relative">
                                                                            <select
                                                                                value={val || 'Technician'}
                                                                                onChange={(e) => handleCellChange(rIdx, col.key, e.target.value)}
                                                                                className="w-full px-3 py-2 bg-transparent text-[12px] text-slate-800 outline-none cursor-pointer focus:bg-primary/5 focus:ring-1 focus:ring-primary/30 appearance-none pr-6"
                                                                            >
                                                                                {col.options.map(opt => (
                                                                                    <option key={opt} value={opt}>{opt}</option>
                                                                                ))}
                                                                            </select>
                                                                            <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                                                                        </div>
                                                                    </td>
                                                                );
                                                            }

                                                            // 3. Email Column (Highlighted in Soft Red when Invalid/Empty)
                                                            if (col.key === 'email') {
                                                                return (
                                                                    <td key={col.key} className={`p-0 border-r border-slate-200 last:border-r-0 transition-colors ${
                                                                        isEmailInvalid ? 'bg-red-50/70 border-b-red-200' : ''
                                                                    }`}>
                                                                        <input
                                                                            type="text"
                                                                            value={val || ''}
                                                                            onChange={(e) => handleCellChange(rIdx, col.key, e.target.value)}
                                                                            placeholder="Enter email..."
                                                                            className={`w-full px-3 py-2 text-[12px] text-slate-800 outline-none transition-all ${
                                                                                isEmailInvalid 
                                                                                    ? 'bg-transparent placeholder:text-red-300 focus:bg-white focus:ring-1 focus:ring-red-400' 
                                                                                    : 'bg-transparent focus:bg-primary/5 focus:ring-1 focus:ring-primary/30'
                                                                            }`}
                                                                        />
                                                                    </td>
                                                                );
                                                            }

                                                            // 4. Standard Text/Number Column
                                                            return (
                                                                <td key={col.key} className="p-0 border-r border-slate-200 last:border-r-0">
                                                                    <input
                                                                        type="text"
                                                                        value={val !== undefined && val !== null ? String(val) : ''}
                                                                        onChange={(e) => handleCellChange(rIdx, col.key, e.target.value)}
                                                                        className="w-full px-3 py-2 bg-transparent text-[12px] text-slate-800 outline-none focus:bg-primary/5 focus:ring-1 focus:ring-primary/30"
                                                                    />
                                                                </td>
                                                            );
                                                        })}
                                                    </tr>
                                                );
                                            })
                                        ) : (
                                            <tr>
                                                <td colSpan={targetColumns.length + 1} className="py-8 text-center text-slate-400 text-[13px]">
                                                    No rows match your current filter.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            {/* Bottom Actions Bar */}
                            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                                <div className="flex items-center gap-3">
                                    <button
                                        onClick={() => {
                                            if (isManualMode) {
                                                setWizardStep(1);
                                            } else {
                                                setWizardStep(4);
                                            }
                                        }}
                                        className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                                    >
                                        Back
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleAddRow}
                                        className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[13px] font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                        Add Row
                                    </button>
                                </div>

                                <button
                                    onClick={handleCompleteImport}
                                    disabled={isImporting || editableRows.length === 0}
                                    className="px-7 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-[14px] font-semibold transition-all shadow-md shadow-primary/20 active:scale-95 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                                >
                                    {isImporting ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            Importing...
                                        </>
                                    ) : (
                                        <>
                                            <Upload className="w-4 h-4" />
                                            Import {editableRows.length} {selectedDataSet.name}
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* RESULTS VIEW */}
                    {step === 'results' && results && !showGuidelines && (
                        <div className="space-y-6 text-center py-4 animate-in zoom-in-95 duration-200">
                            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center shadow-lg shadow-emerald-500/20">
                                <Check className="w-7 h-7" />
                            </div>
                            <div>
                                <h3 className="text-[20px] font-bold text-foreground">Import Complete</h3>
                                <p className="text-[14px] text-muted-foreground mt-1">Your {selectedDataSet.name} data has been processed into the organization.</p>
                            </div>

                            {/* Dynamic Metrics Cards */}
                            <div className="flex flex-wrap justify-center gap-4 max-w-md mx-auto text-left">
                                {selectedDataSet.id === 'people' ? (
                                    <>
                                        <div className="p-4 bg-muted/40 rounded-xl border border-border/60 min-w-[130px] flex-1">
                                            <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">People Created</p>
                                            <p className="text-[20px] font-bold text-emerald-600 mt-1">{results.usersCreated || 0}</p>
                                        </div>
                                        <div className="p-4 bg-muted/40 rounded-xl border border-border/60 min-w-[130px] flex-1">
                                            <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Teams Created</p>
                                            <p className="text-[20px] font-bold text-primary mt-1">{results.teamsCreated || 0}</p>
                                        </div>
                                    </>
                                ) : (
                                    <div className="p-4 bg-muted/40 rounded-xl border border-border/60 min-w-[160px] flex-1">
                                        <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{selectedDataSet.resultLabel}</p>
                                        <p className="text-[20px] font-bold text-emerald-600 mt-1">
                                            {results[selectedDataSet.resultKey] || 0}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {results.errors && results.errors.length > 0 && (
                                <div className="max-w-md mx-auto text-left p-4 bg-amber-50/80 border border-amber-200 rounded-xl text-[12px] text-amber-800 max-h-32 overflow-y-auto">
                                    <p className="font-bold mb-1 flex items-center gap-1.5">
                                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                                        Warnings / Skipped Rows:
                                    </p>
                                    {results.errors.map((err: string, i: number) => (
                                        <p key={i}>• {err}</p>
                                    ))}
                                </div>
                            )}

                            <div className="pt-4">
                                <button
                                    onClick={resetModal}
                                    className="px-8 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-[14px] font-semibold transition-all shadow-md shadow-primary/20 active:scale-95 cursor-pointer"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
