import React from 'react';
import { Upload, Download, QrCode, FileSpreadsheet } from 'lucide-react';

interface AssetHeaderActionsPopoverProps {
    isOpen: boolean;
    onClose: () => void;
    onImport: () => void;
    onExport: () => void;
    onExportExcel?: () => void;
    onGenerateQR: () => void;
    onDownloadLabels: () => void;
    anchorRect?: DOMRect;
}

export const AssetHeaderActionsPopover: React.FC<AssetHeaderActionsPopoverProps> = ({
    isOpen,
    onClose,
    onImport,
    onExport,
    onExportExcel,
    onGenerateQR,
    onDownloadLabels,
    anchorRect
}) => {
    if (!isOpen || !anchorRect) return null;

    return (
        <>
            <div className="fixed inset-0 z-[250]" onClick={onClose} />
            <div 
                className="fixed z-[260] w-[320px] bg-card border border-slate-100 rounded-xl shadow-2xl overflow-hidden py-1 animate-in fade-in zoom-in-95 duration-200"
                style={{ 
                    top: anchorRect.bottom + 8, 
                    right: window.innerWidth - anchorRect.right 
                }}
            >
                <button
                    onClick={() => { onImport(); onClose(); }}
                    className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-muted/50 transition-colors group"
                >
                    <Upload className="w-5 h-5 text-slate-400 group-hover:text-primary" />
                    <span className="text-[15px] font-medium text-foreground/90">Import Assets</span>
                </button>

                <button
                    onClick={() => { onExport(); onClose(); }}
                    className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-muted/50 transition-colors group"
                >
                    <Download className="w-5 h-5 text-slate-400 group-hover:text-primary" />
                    <span className="text-[15px] font-medium text-foreground/90">Export to CSV</span>
                </button>

                {onExportExcel && (
                    <button
                        onClick={() => { onExportExcel(); onClose(); }}
                        className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-muted/50 transition-colors group"
                    >
                        <FileSpreadsheet className="w-5 h-5 text-slate-400 group-hover:text-primary" />
                        <span className="text-[15px] font-medium text-foreground/90">Export to Excel</span>
                    </button>
                )}
                
                <div className="h-[1px] bg-muted my-1" />

                <button
                    onClick={() => { onGenerateQR(); onClose(); }}
                    className="w-full flex items-start gap-3 px-5 py-3.5 hover:bg-muted/50 transition-colors group text-left"
                >
                    <QrCode className="w-5 h-5 text-slate-400 mt-0.5 group-hover:text-primary" />
                    <div className="flex flex-col">
                        <span className="text-[15px] font-medium text-foreground/90">Download & Generate</span>
                        <span className="text-[12px] text-slate-400 leading-tight mt-0.5 font-medium">Generate QR codes for assets without one.</span>
                    </div>
                </button>

                <button
                    onClick={() => { onDownloadLabels(); onClose(); }}
                    className="w-full flex items-start gap-3 px-5 py-3.5 hover:bg-muted/50 transition-colors group text-left"
                >
                    <QrCode className="w-5 h-5 text-slate-400 mt-0.5 group-hover:text-primary" />
                    <div className="flex flex-col">
                        <span className="text-[15px] font-medium text-foreground/90">Download Labels</span>
                        <span className="text-[12px] text-slate-400 leading-tight mt-0.5 font-medium">Download existing QR codes in standard label format.</span>
                    </div>
                </button>
            </div>
        </>
    );
};
