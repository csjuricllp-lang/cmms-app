import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    X, Upload, Loader2, AlertCircle, CheckCircle2, 
    FileSpreadsheet, Download, FileText, Trash2, 
    ChevronDown, ChevronUp, AlertTriangle, RefreshCw
} from 'lucide-react';
import { api } from '../lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { useLocations } from '../hooks/useData';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';

interface ImportAssetsModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
}

export const ImportAssetsModal: React.FC<ImportAssetsModalProps> = ({
    isOpen,
    onClose,
    onSuccess
}) => {
    const queryClient = useQueryClient();
    const { data: locations } = useLocations();

    const [file, setFile] = useState<File | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [totalRows, setTotalRows] = useState<number | null>(null);
    const [hasNameColumn, setHasNameColumn] = useState<boolean | null>(null);
    const [previewRows, setPreviewRows] = useState<any[]>([]);
    const [showPreview, setShowPreview] = useState(false);
    const [result, setResult] = useState<{ 
        assetsCreated: number; 
        failedCount: number; 
        errors: { row: number; reason: string }[] 
    } | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);

    if (!isOpen) return null;

    const resetSelection = () => {
        setFile(null);
        setTotalRows(null);
        setHasNameColumn(null);
        setPreviewRows([]);
        setShowPreview(false);
        setResult(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const processSelectedFile = async (selectedFile: File) => {
        const ext = selectedFile.name.substring(selectedFile.name.lastIndexOf('.')).toLowerCase();
        if (!['.xlsx', '.xls', '.csv'].includes(ext)) {
            toast.error('Please select an Excel (.xlsx, .xls) or CSV (.csv) file.');
            return;
        }

        if (selectedFile.size > 10 * 1024 * 1024) {
            toast.error('File size exceeds the 10MB limit.');
            return;
        }

        setFile(selectedFile);
        setResult(null);

        try {
            const buffer = await selectedFile.arrayBuffer();
            const workbook = XLSX.read(buffer, { type: 'array' });
            if (workbook.SheetNames && workbook.SheetNames.length > 0) {
                const sheet = workbook.Sheets[workbook.SheetNames[0]];
                const rows: any[] = XLSX.utils.sheet_to_json(sheet);
                if (rows && rows.length > 0) {
                    setTotalRows(rows.length);
                    setPreviewRows(rows.slice(0, 4));
                    const sample = rows[0];
                    const detected = Object.keys(sample).some(k => {
                        const clean = k.toLowerCase().replace(/[\s_\-\.]/g, '').trim();
                        return ['name', 'assetname', 'asset', 'equipment', 'equipmentname', 'machine', 'machinename', 'item', 'itemname', 'title'].includes(clean);
                    });
                    setHasNameColumn(detected);
                } else {
                    setTotalRows(0);
                    setPreviewRows([]);
                    setHasNameColumn(false);
                }
            }
        } catch (err) {
            console.error('Error pre-parsing file:', err);
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            processSelectedFile(e.target.files[0]);
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            processSelectedFile(e.dataTransfer.files[0]);
        }
    };

    const handleDownloadTemplate = (formatType: 'xlsx' | 'csv') => {
        // Find existing organization location names or fallback to standard ones
        const loc1 = locations?.[0]?.name || 'Main Factory - Building A';
        const loc2 = locations?.[1]?.name || 'Boiler & Plant Room';
        const loc3 = locations?.[2]?.name || 'Assembly Line Bay 2';

        const sampleRows = [
            {
                'Asset Name': 'Centrifugal Chiller Unit 1',
                'Location Name': loc1,
                'Category': 'HVAC',
                'Brand': 'Carrier',
                'Model': 'AquaEdge 19DV',
                'Serial Number': 'CR-2024-9981',
                'Barcode': 'AST-10001',
                'Status': 'OPERATIONAL',
                'Criticality': 'CRITICAL',
                'Purchase Price': 45000,
                'Description': 'Primary facility cooling system chiller'
            },
            {
                'Asset Name': 'Main Feed Water Pump P-101',
                'Location Name': loc2,
                'Category': 'Plumbing',
                'Brand': 'Grundfos',
                'Model': 'CR-32-4',
                'Serial Number': 'GF-8832-11',
                'Barcode': 'AST-10002',
                'Status': 'OPERATIONAL',
                'Criticality': 'HIGH',
                'Purchase Price': 12500,
                'Description': 'High pressure boiler feed pump'
            },
            {
                'Asset Name': 'Emergency Diesel Generator 1500kVA',
                'Location Name': loc1,
                'Category': 'Electrical',
                'Brand': 'Cummins',
                'Model': 'QSK60-G4',
                'Serial Number': 'CM-7729-01',
                'Barcode': 'AST-10003',
                'Status': 'STANDBY',
                'Criticality': 'CRITICAL',
                'Purchase Price': 95000,
                'Description': 'Automatic mains failure standby power generator'
            },
            {
                'Asset Name': 'Rotary Screw Air Compressor',
                'Location Name': loc3,
                'Category': 'Pneumatics',
                'Brand': 'Atlas Copco',
                'Model': 'GA 37 VSD+',
                'Serial Number': 'AC-5512-90',
                'Barcode': 'AST-10004',
                'Status': 'MAINTENANCE',
                'Criticality': 'MEDIUM',
                'Purchase Price': 18500,
                'Description': 'Shop floor pneumatic air supply'
            },
            {
                'Asset Name': 'Overhead Bridge Crane 10 Ton',
                'Location Name': loc3,
                'Category': 'Material Handling',
                'Brand': 'Konecranes',
                'Model': 'CXT500',
                'Serial Number': 'KC-1102-44',
                'Barcode': 'AST-10005',
                'Status': 'OPERATIONAL',
                'Criticality': 'HIGH',
                'Purchase Price': 34000,
                'Description': 'Heavy manufacturing bay hoist crane'
            }
        ];

        const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
            header: [
                'Asset Name',
                'Location Name',
                'Category',
                'Brand',
                'Model',
                'Serial Number',
                'Barcode',
                'Status',
                'Criticality',
                'Purchase Price',
                'Description'
            ]
        });

        // Set column widths
        worksheet['!cols'] = [
            { wch: 32 }, // Asset Name
            { wch: 26 }, // Location Name
            { wch: 18 }, // Category
            { wch: 16 }, // Brand
            { wch: 18 }, // Model
            { wch: 18 }, // Serial Number
            { wch: 14 }, // Barcode
            { wch: 15 }, // Status
            { wch: 14 }, // Criticality
            { wch: 16 }, // Purchase Price
            { wch: 45 }, // Description
        ];

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Asset Template');

        if (formatType === 'xlsx') {
            XLSX.writeFile(workbook, 'CMMS_Assets_Import_Template.xlsx');
            toast.success('Excel starter template downloaded!');
        } else {
            const csvOutput = XLSX.utils.sheet_to_csv(worksheet);
            const blob = new Blob([csvOutput], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = 'CMMS_Assets_Import_Template.csv';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            toast.success('CSV starter template downloaded!');
        }
    };

    const handleUpload = async () => {
        if (!file) return;
        setIsUploading(true);
        setResult(null);

        const formData = new FormData();
        formData.append('file', file);

        try {
            const token = localStorage.getItem('token');
            const response = await api.post('/assets/import', formData, {
                headers: {
                    'Content-Type': undefined, // Let Axios/browser generate multipart/form-data boundary
                    'Authorization': token ? `Bearer ${token}` : undefined
                }
            });

            const count = response.data.assetsCreated ?? response.data.importedCount ?? 0;
            const rawErrors = response.data.errors || [];
            const formattedErrors = rawErrors.map((e: any) => ({
                row: e.row || '?',
                reason: e.reason || (typeof e === 'string' ? e : 'Unknown error')
            }));

            setResult({
                assetsCreated: count,
                failedCount: formattedErrors.length,
                errors: formattedErrors
            });

            // Force cache invalidation and active refetch on assets queries
            await queryClient.invalidateQueries({ queryKey: ['assets'] });
            await queryClient.refetchQueries({ queryKey: ['assets'] });
            await queryClient.invalidateQueries({ queryKey: ['locations'] });
            await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
            await queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });

            if (count === 0) {
                toast.error(response.data.message || 'No assets were imported. Please check your column headers.');
            } else if (formattedErrors.length > 0) {
                toast.success(`Imported ${count} assets (${formattedErrors.length} warnings)`);
            } else {
                toast.success(`Successfully imported ${count} assets!`);
            }

            if (count > 0 && onSuccess) {
                onSuccess();
            }
        } catch (err: any) {
            const msg = err.response?.data?.message || 'Failed to import assets file.';
            toast.error(msg);
        } finally {
            setIsUploading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
            <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={!isUploading ? onClose : undefined}
                className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="relative w-full max-w-2xl bg-card rounded-2xl shadow-2xl border border-border overflow-hidden z-10 flex flex-col max-h-[92vh]"
            >
                {/* Header */}
                <div className="px-6 py-4 border-b border-border bg-muted/20 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600">
                            <Upload className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-foreground">Import Asset Registry</h2>
                            <p className="text-xs text-muted-foreground">
                                Batch import machines, equipment, and assets via Excel or CSV
                            </p>
                        </div>
                    </div>
                    <button 
                        onClick={onClose}
                        disabled={isUploading}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Body Content */}
                <div className="p-6 overflow-y-auto space-y-5">
                    {/* Template Helper Card */}
                    {!result && (
                        <div className="p-4 rounded-xl border border-indigo-100 bg-indigo-50/40 dark:bg-indigo-950/20 dark:border-indigo-900/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-3">
                                <FileSpreadsheet className="w-6 h-6 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                                <div>
                                    <h4 className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                                        Need the standard template?
                                    </h4>
                                    <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80 leading-relaxed mt-0.5">
                                        Includes pre-configured headers, sample assets, and valid locations matching your organization.
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                <button
                                    type="button"
                                    onClick={() => handleDownloadTemplate('xlsx')}
                                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer active:scale-95"
                                >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Excel Template</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleDownloadTemplate('csv')}
                                    className="px-2.5 py-1.5 bg-card hover:bg-muted border border-indigo-200 dark:border-indigo-800 text-indigo-900 dark:text-indigo-200 rounded-lg text-xs font-bold transition-all cursor-pointer"
                                    title="Download as CSV format"
                                >
                                    <span>CSV</span>
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Step: File Upload & Drag-Drop */}
                    {!result && (
                        <div className="space-y-4">
                            <input 
                                ref={fileInputRef}
                                type="file" 
                                accept=".csv, .xlsx, .xls"
                                onChange={handleFileChange}
                                className="hidden"
                                disabled={isUploading}
                            />

                            {!file ? (
                                <div 
                                    onDragOver={handleDragOver}
                                    onDragLeave={handleDragLeave}
                                    onDrop={handleDrop}
                                    onClick={() => fileInputRef.current?.click()}
                                    className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                                        isDragging 
                                            ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20 scale-[0.99]' 
                                            : 'border-border hover:border-emerald-500/70 hover:bg-muted/30 bg-muted/10'
                                    }`}
                                >
                                    <div className="w-12 h-12 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center mb-3">
                                        <Upload className="w-6 h-6" />
                                    </div>
                                    <p className="text-sm font-bold text-foreground">
                                        Click to browse or drag and drop your file here
                                    </p>
                                    <p className="text-xs text-muted-foreground mt-1">
                                        Supports <span className="font-semibold text-foreground">.xlsx</span>, <span className="font-semibold text-foreground">.xls</span>, and <span className="font-semibold text-foreground">.csv</span> up to 10MB
                                    </p>
                                    <div className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground bg-card border border-border px-3 py-1 rounded-full shadow-2xs">
                                        <AlertCircle className="w-3.5 h-3.5 text-emerald-600" />
                                        <span>Up to 500 equipment rows per batch upload</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                                                <FileText className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-sm font-bold text-foreground truncate max-w-[280px]">
                                                        {file.name}
                                                    </span>
                                                    <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                                                        {(file.size / 1024).toFixed(1)} KB
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
                                                    {totalRows !== null && (
                                                        <span>{totalRows} {totalRows === 1 ? 'row' : 'rows'} detected</span>
                                                    )}
                                                    {hasNameColumn === true && (
                                                        <span className="text-emerald-600 flex items-center gap-1 font-medium">
                                                            • <CheckCircle2 className="w-3 h-3" /> Header verified
                                                        </span>
                                                    )}
                                                    {hasNameColumn === false && (
                                                        <span className="text-amber-600 flex items-center gap-1 font-medium">
                                                            • <AlertTriangle className="w-3 h-3" /> "Asset Name" column not found
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            {previewRows.length > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setShowPreview(!showPreview)}
                                                    className="px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                                >
                                                    <span>{showPreview ? 'Hide preview' : 'Preview data'}</span>
                                                    {showPreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={resetSelection}
                                                disabled={isUploading}
                                                className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                                                title="Remove file"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Collapsible Preview Table */}
                                    {showPreview && previewRows.length > 0 && (
                                        <div className="mt-3 border border-border rounded-lg overflow-x-auto text-[11px] bg-muted/20">
                                            <table className="w-full text-left border-collapse">
                                                <thead>
                                                    <tr className="bg-muted/50 border-b border-border text-muted-foreground">
                                                        <th className="p-2 font-bold">#</th>
                                                        <th className="p-2 font-bold">Asset Name</th>
                                                        <th className="p-2 font-bold">Location</th>
                                                        <th className="p-2 font-bold">Category</th>
                                                        <th className="p-2 font-bold">Status</th>
                                                        <th className="p-2 font-bold">Criticality</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {previewRows.map((row, idx) => (
                                                        <tr key={idx} className="border-b border-border/50 last:border-none">
                                                            <td className="p-2 text-muted-foreground">{idx + 1}</td>
                                                            <td className="p-2 font-semibold text-foreground">
                                                                {row['Asset Name'] || row.name || row.Name || '-'}
                                                            </td>
                                                            <td className="p-2 text-muted-foreground">
                                                                {row['Location Name'] || row.location || row.Location || '-'}
                                                            </td>
                                                            <td className="p-2 text-muted-foreground">
                                                                {row['Category'] || row.category || '-'}
                                                            </td>
                                                            <td className="p-2">
                                                                <span className="px-1.5 py-0.5 rounded bg-muted text-[10px] font-bold">
                                                                    {row['Status'] || row.status || 'OPERATIONAL'}
                                                                </span>
                                                            </td>
                                                            <td className="p-2 text-muted-foreground">
                                                                {row['Criticality'] || row.criticality || 'MEDIUM'}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                            {totalRows !== null && totalRows > previewRows.length && (
                                                <div className="p-1.5 text-center text-[10px] text-muted-foreground bg-muted/40">
                                                    Showing first {previewRows.length} of {totalRows} rows
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Required Columns Hint */}
                            <div className="bg-muted/30 border border-border/80 rounded-xl p-3.5 text-xs space-y-1.5 text-muted-foreground">
                                <div className="font-bold text-foreground flex items-center gap-1.5">
                                    <span>Recognized Column Headers:</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5 pt-1">
                                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200 font-bold border border-emerald-200">
                                        Asset Name *
                                    </span>
                                    <span className="px-2 py-0.5 rounded-md bg-card border border-border text-foreground">Location Name</span>
                                    <span className="px-2 py-0.5 rounded-md bg-card border border-border text-foreground">Category</span>
                                    <span className="px-2 py-0.5 rounded-md bg-card border border-border text-foreground">Brand</span>
                                    <span className="px-2 py-0.5 rounded-md bg-card border border-border text-foreground">Model</span>
                                    <span className="px-2 py-0.5 rounded-md bg-card border border-border text-foreground">Serial Number</span>
                                    <span className="px-2 py-0.5 rounded-md bg-card border border-border text-foreground">Barcode</span>
                                    <span className="px-2 py-0.5 rounded-md bg-card border border-border text-foreground">Status</span>
                                    <span className="px-2 py-0.5 rounded-md bg-card border border-border text-foreground">Criticality</span>
                                    <span className="px-2 py-0.5 rounded-md bg-card border border-border text-foreground">Purchase Price</span>
                                    <span className="px-2 py-0.5 rounded-md bg-card border border-border text-foreground">Description</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Step: Result Summary After Upload */}
                    {result && (
                        <div className="space-y-4">
                            {result.assetsCreated > 0 ? (
                                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-start gap-3">
                                    <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                                    <div>
                                        <h4 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                                            Import Completed Successfully
                                        </h4>
                                        <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5">
                                            <span className="font-extrabold text-sm">{result.assetsCreated}</span> assets have been registered into your CMMS.
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-3">
                                    <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                                    <div>
                                        <h4 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                                            No Assets Imported (0 Created)
                                        </h4>
                                        <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                                            No assets were added to the registry. Please ensure your file has equipment rows with recognized header names (e.g. "Asset Name" or "Name").
                                        </p>
                                    </div>
                                </div>
                            )}

                            {result.errors && result.errors.length > 0 && (
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 text-xs font-bold">
                                        <AlertCircle className="w-4 h-4" />
                                        <span>Row Issues & Details ({result.errors.length})</span>
                                    </div>
                                    <div className="max-h-44 overflow-y-auto border border-rose-200 dark:border-rose-900 bg-rose-50/30 dark:bg-rose-950/20 rounded-xl p-3 space-y-2 text-xs font-mono text-rose-800 dark:text-rose-300">
                                        {result.errors.map((err, idx) => (
                                            <div key={idx} className="border-b border-rose-200/50 dark:border-rose-900/50 pb-1.5 last:border-none last:pb-0">
                                                <span className="font-bold text-rose-950 dark:text-rose-100">Row {err.row}:</span> {err.reason}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer Controls */}
                <div className="px-6 py-4 border-t border-border bg-muted/20 flex items-center justify-between">
                    {!result ? (
                        <>
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={isUploading}
                                className="px-4 py-2 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50 cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleUpload}
                                disabled={!file || isUploading}
                                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm hover:shadow transition-all disabled:opacity-50 flex items-center gap-2 cursor-pointer active:scale-95"
                            >
                                {isUploading ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>Importing Assets...</span>
                                    </>
                                ) : (
                                    <>
                                        <Upload className="w-4 h-4" />
                                        <span>Import {totalRows ? `${totalRows} Assets` : 'File'}</span>
                                    </>
                                )}
                            </button>
                        </>
                    ) : (
                        <div className="w-full flex items-center justify-between">
                            <button
                                type="button"
                                onClick={resetSelection}
                                className="px-4 py-2 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors flex items-center gap-1.5 cursor-pointer"
                            >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>Import Another File</span>
                            </button>
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-6 py-2.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition-all shadow-sm cursor-pointer active:scale-95"
                            >
                                Done & View Registry
                            </button>
                        </div>
                    )}
                </div>
            </motion.div>
        </div>
    );
};
