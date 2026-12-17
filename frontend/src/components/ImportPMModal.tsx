import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    X, 
    Upload, 
    FileSpreadsheet, 
    AlertCircle, 
    CheckCircle2, 
    AlertTriangle, 
    Copy, 
    Check, 
    Download,
    RefreshCw
} from 'lucide-react';
import { parsePMImportFile, downloadPMTemplate } from '../utils/pm-export-utils';
import { usePreventiveMaintenance } from '../hooks/useData';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';

interface ImportPMModalProps {
    isOpen: boolean;
    onClose: () => void;
}

interface ImportResult {
    success: boolean;
    totalRows: number;
    createdCount: number;
    errorCount: number;
    errors: string[];
}

export const ImportPMModal: React.FC<ImportPMModalProps> = ({ isOpen, onClose }) => {
    const [file, setFile] = useState<File | null>(null);
    const [parsedData, setParsedData] = useState<any[]>([]);
    const [isParsing, setIsParsing] = useState(false);
    const [parseError, setParseError] = useState<string | null>(null);
    const [importResult, setImportResult] = useState<ImportResult | null>(null);
    const [copiedErrors, setCopiedErrors] = useState(false);

    const queryClient = useQueryClient();
    const { bulkCreatePM } = usePreventiveMaintenance();

    if (!isOpen) return null;

    const handleReset = () => {
        setFile(null);
        setParsedData([]);
        setIsParsing(false);
        setParseError(null);
        setImportResult(null);
        setCopiedErrors(false);
    };

    const handleModalClose = () => {
        handleReset();
        onClose();
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            const selectedFile = e.target.files[0];
            setFile(selectedFile);
            setParseError(null);
            setImportResult(null);
            setIsParsing(true);

            try {
                const rows = await parsePMImportFile(selectedFile);
                if (!rows || rows.length === 0) {
                    setParseError("The uploaded file does not contain any valid PM data rows.");
                    setParsedData([]);
                } else {
                    // Check for required column headers (with alias support)
                    const firstRow = rows[0] || {};
                    const hasName = Boolean(firstRow['Name'] || firstRow['PM Name'] || firstRow['Title'] || firstRow['PM Title']);
                    const hasAsset = Boolean(firstRow['Asset Name (Exact Match)'] || firstRow['Asset Name'] || firstRow['Asset'] || firstRow['Machine'] || firstRow['Equipment']);
                    
                    if (!hasName || !hasAsset) {
                        setParseError("Missing required columns: Make sure 'Name' (or 'Title') and 'Asset Name' (or 'Asset'/'Machine') columns are present in the sheet.");
                    }
                    setParsedData(rows);
                }
            } catch (err: any) {
                console.error("Error parsing PM import file:", err);
                setParseError("Failed to parse file. Please ensure it is a valid .xlsx or .csv matching the template.");
                setParsedData([]);
            } finally {
                setIsParsing(false);
            }
        }
    };

    const handleImport = async () => {
        if (!parsedData || parsedData.length === 0) {
            toast.error("No valid data rows to import");
            return;
        }

        try {
            const response = await bulkCreatePM.mutateAsync(parsedData);
            
            // Invalidate queries so that table, calendar, and assets instantly refresh with the new PMs
            await queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            await queryClient.invalidateQueries({ queryKey: ['assets'] });
            await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
            await queryClient.invalidateQueries({ queryKey: ['locations'] });

            // If there are error rows, display the detailed review card
            if (response?.errors && response.errors.length > 0) {
                setImportResult({
                    success: response.createdCount > 0,
                    totalRows: response.totalRows || parsedData.length,
                    createdCount: response.createdCount || 0,
                    errorCount: response.errorCount || response.errors.length,
                    errors: response.errors
                });
            } else {
                // Complete clean success
                toast.success(`Successfully imported ${response?.createdCount || parsedData.length} PM schedule(s)!`);
                handleModalClose();
            }
        } catch (error: any) {
            console.error("Error executing bulk PM import:", error);
            const errData = error.response?.data;
            if (errData?.errors && Array.isArray(errData.errors)) {
                setImportResult({
                    success: false,
                    totalRows: parsedData.length,
                    createdCount: errData.createdCount || 0,
                    errorCount: errData.errors.length,
                    errors: errData.errors
                });
            } else {
                toast.error(errData?.message || "Import failed. Please check your data format and try again.");
            }
        }
    };

    const handleCopyErrors = () => {
        if (!importResult?.errors) return;
        const text = importResult.errors.join('\n');
        navigator.clipboard.writeText(text);
        setCopiedErrors(true);
        toast.success("Error details copied to clipboard");
        setTimeout(() => setCopiedErrors(false), 2000);
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
                    <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={handleModalClose}
                        className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
                    />
                    
                    <motion.div 
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        className="relative w-full max-w-2xl bg-card rounded-[28px] shadow-2xl flex flex-col overflow-hidden border border-border"
                    >
                        {/* Header */}
                        <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-muted/30">
                            <div>
                                <h3 className="text-[18px] font-black text-foreground">Import Preventive Maintenance</h3>
                                <p className="text-[12px] text-muted-foreground font-medium mt-0.5">Bulk upload recurring schedules, assets, frequencies, and work order templates</p>
                            </div>
                            <button 
                                onClick={handleModalClose}
                                className="p-2 hover:bg-muted rounded-full transition-colors"
                            >
                                <X className="w-5 h-5 text-muted-foreground" />
                            </button>
                        </div>

                        {/* Content Body */}
                        <div className="p-6 flex flex-col gap-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
                            {/* RESULTS VIEW (If finished with errors/warnings) */}
                            {importResult ? (
                                <div className="space-y-5">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-4 flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-600 shrink-0">
                                                <CheckCircle2 className="w-6 h-6" />
                                            </div>
                                            <div>
                                                <div className="text-[20px] font-black text-foreground">{importResult.createdCount}</div>
                                                <div className="text-[12px] font-bold text-muted-foreground uppercase tracking-wider">Successfully Created</div>
                                            </div>
                                        </div>

                                        <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-600 shrink-0">
                                                <AlertTriangle className="w-6 h-6" />
                                            </div>
                                            <div>
                                                <div className="text-[20px] font-black text-foreground">{importResult.errorCount}</div>
                                                <div className="text-[12px] font-bold text-muted-foreground uppercase tracking-wider">Failed / Rejected Rows</div>
                                            </div>
                                        </div>
                                    </div>

                                    {importResult.errors.length > 0 && (
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[12px] font-black uppercase tracking-wider text-muted-foreground">Error Details Breakdown</span>
                                                <button
                                                    onClick={handleCopyErrors}
                                                    className="flex items-center gap-1.5 text-[11px] font-bold text-primary hover:underline"
                                                >
                                                    {copiedErrors ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                                    {copiedErrors ? "Copied" : "Copy Errors"}
                                                </button>
                                            </div>
                                            <div className="bg-muted/40 border border-border rounded-xl p-3 max-h-48 overflow-y-auto custom-scrollbar text-[12px] font-mono text-muted-foreground space-y-1">
                                                {importResult.errors.map((err, idx) => (
                                                    <div key={idx} className="flex items-start gap-2 text-rose-500">
                                                        <span className="shrink-0">•</span>
                                                        <span>{err}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <>
                                    {/* Template Helper Box */}
                                    <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 flex items-center justify-between gap-4">
                                        <div className="flex items-start gap-3">
                                            <AlertCircle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                                            <div className="text-[13px] text-foreground/90">
                                                <p className="font-bold text-foreground">Need the standardized template?</p>
                                                <p className="text-muted-foreground text-[12px] mt-0.5">Includes columns for Asset Name, Frequency, First Due Date, Category, Location, and Duration with sample data.</p>
                                            </div>
                                        </div>
                                        <button 
                                            onClick={downloadPMTemplate}
                                            className="flex items-center gap-2 px-3.5 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-[12px] font-black transition-colors shrink-0"
                                        >
                                            <Download className="w-4 h-4" />
                                            Template
                                        </button>
                                    </div>

                                    {/* Upload Dropzone */}
                                    <div>
                                        <label className="block text-[12px] font-black uppercase text-muted-foreground mb-2">Upload Spreadsheet</label>
                                        <label className="flex flex-col items-center justify-center w-full min-h-[140px] border-2 border-dashed border-border hover:border-primary/50 hover:bg-primary/5 transition-all rounded-2xl cursor-pointer group p-4">
                                            <div className="flex flex-col items-center justify-center text-center">
                                                {isParsing ? (
                                                    <>
                                                        <RefreshCw className="w-8 h-8 text-primary animate-spin mb-2" />
                                                        <p className="text-[13px] font-bold text-foreground">Parsing spreadsheet...</p>
                                                    </>
                                                ) : file ? (
                                                    <>
                                                        <FileSpreadsheet className="w-9 h-9 text-primary mb-2" />
                                                        <p className="text-[14px] font-black text-foreground">{file.name}</p>
                                                        <p className="text-[12px] text-muted-foreground mt-0.5">
                                                            {(file.size / 1024).toFixed(1)} KB • {parsedData.length} rows detected
                                                        </p>
                                                        <span className="text-[11px] font-bold text-primary mt-2 group-hover:underline">Click to change file</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Upload className="w-8 h-8 text-muted-foreground group-hover:text-primary transition-colors mb-2" />
                                                        <p className="text-[13px] font-bold text-foreground">Click to upload or drag and drop</p>
                                                        <p className="text-[11px] text-muted-foreground mt-1">Accepts .xlsx, .xls, or .csv up to 10MB</p>
                                                    </>
                                                )}
                                            </div>
                                            <input 
                                                type="file" 
                                                className="hidden" 
                                                accept=".xlsx, .xls, .csv" 
                                                onChange={handleFileChange}
                                            />
                                        </label>
                                    </div>

                                    {/* Parse Error Notification */}
                                    {parseError && (
                                        <div className="bg-rose-500/10 border border-rose-500/20 text-rose-600 rounded-xl p-3 text-[12px] font-bold flex items-center gap-2">
                                            <AlertCircle className="w-4 h-4 shrink-0" />
                                            <span>{parseError}</span>
                                        </div>
                                    )}

                                    {/* Pre-flight Data Preview */}
                                    {parsedData.length > 0 && !parseError && (
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[12px] font-black uppercase tracking-wider text-muted-foreground">
                                                    Preview ({parsedData.length} records ready to import)
                                                </span>
                                            </div>
                                            <div className="border border-border rounded-xl overflow-hidden text-[12px]">
                                                <div className="max-h-40 overflow-y-auto custom-scrollbar">
                                                    <table className="w-full text-left border-collapse">
                                                        <thead className="bg-muted/50 sticky top-0 border-b border-border text-[11px] font-black text-muted-foreground uppercase">
                                                            <tr>
                                                                <th className="px-3 py-2">Name</th>
                                                                <th className="px-3 py-2">Asset</th>
                                                                <th className="px-3 py-2">Priority</th>
                                                                <th className="px-3 py-2">Frequency</th>
                                                                <th className="px-3 py-2">Category</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-border font-medium">
                                                            {parsedData.slice(0, 4).map((row, idx) => (
                                                                <tr key={idx} className="hover:bg-muted/20">
                                                                    <td className="px-3 py-2 font-bold text-foreground truncate max-w-[140px]">{row['Name'] || '-'}</td>
                                                                    <td className="px-3 py-2 text-muted-foreground truncate max-w-[120px]">{row['Asset Name (Exact Match)'] || row['Asset Name'] || '-'}</td>
                                                                    <td className="px-3 py-2 text-muted-foreground">{row['Priority (CRITICAL/HIGH/MEDIUM/LOW/NONE)'] || row['Priority'] || 'MEDIUM'}</td>
                                                                    <td className="px-3 py-2 text-muted-foreground">{row['Frequency Value'] || '1'} {row['Frequency Type (DAYS/WEEKS/MONTHS/YEARS)'] || row['Frequency Type'] || 'DAYS'}</td>
                                                                    <td className="px-3 py-2 text-muted-foreground">{row['Category'] || '-'}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                                {parsedData.length > 4 && (
                                                    <div className="bg-muted/20 px-3 py-1.5 text-center text-[11px] font-bold text-muted-foreground border-t border-border">
                                                        + {parsedData.length - 4} more rows
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* Footer Controls */}
                        <div className="px-6 py-4 bg-muted/30 border-t border-border flex items-center justify-end gap-3">
                            {importResult ? (
                                <button 
                                    onClick={handleModalClose}
                                    className="bg-primary text-primary-foreground px-6 py-2.5 rounded-xl text-[13px] font-black hover:opacity-90 transition-opacity"
                                >
                                    DONE
                                </button>
                            ) : (
                                <>
                                    <button 
                                        onClick={handleModalClose}
                                        className="px-4 py-2 text-[13px] font-black text-muted-foreground hover:text-foreground transition-colors"
                                    >
                                        CANCEL
                                    </button>
                                    <button 
                                        onClick={handleImport}
                                        disabled={!file || parsedData.length === 0 || isParsing || bulkCreatePM.isPending || !!parseError}
                                        className="flex items-center gap-2 bg-primary text-primary-foreground px-6 py-2.5 rounded-xl text-[13px] font-black hover:opacity-90 transition-opacity disabled:opacity-50"
                                    >
                                        {bulkCreatePM.isPending ? (
                                            <>
                                                <RefreshCw className="w-4 h-4 animate-spin" />
                                                IMPORTING...
                                            </>
                                        ) : (
                                            `IMPORT ${parsedData.length > 0 ? `(${parsedData.length})` : ''} PMS`
                                        )}
                                    </button>
                                </>
                            )}
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};
