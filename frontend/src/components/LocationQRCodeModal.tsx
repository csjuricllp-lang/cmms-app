import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { 
    X, Printer, Download, Copy, ShieldCheck, MapPin, 
    Building2, Users, Briefcase, ExternalLink, Check, Sparkles,
    Zap, ArrowRight, Eye, Wrench, Plus, ScanLine, CheckCircle2, RefreshCcw, Loader2
} from 'lucide-react';
import { toast } from 'react-hot-toast';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    location: {
        id: string;
        name: string;
        type?: string;
        address?: string;
        hierarchyPath?: string;
        parent?: { id: string; name: string };
        teams?: Array<{ id: string; name: string }>;
        workers?: Array<{ id: string; user?: { id: string; name: string } }>;
        vendors?: Array<{ id: string; name: string }>;
        assets?: any[];
        _count?: { assets?: number; children?: number };
    } | null;
    breadcrumbs?: Array<{ id: string; name: string }>;
}

export const LocationQRCodeModal: React.FC<Props> = ({ isOpen, onClose, location, breadcrumbs }) => {
    const navigate = useNavigate();
    const [badgeFormat, setBadgeFormat] = useState<'standard' | 'compact' | 'scanner'>('standard');
    const [isCopied, setIsCopied] = useState(false);
    const [isLaserScanning, setIsLaserScanning] = useState(false);
    const [scannedLinkResult, setScannedLinkResult] = useState<string | null>(null);

    useEffect(() => {
        setIsLaserScanning(false);
        setScannedLinkResult(null);
    }, [location?.id, isOpen]);

    if (!isOpen || !location) return null;

    const qrValue = `${window.location.origin}/locations/${location.id}`;

    const triggerLaserScan = () => {
        setIsLaserScanning(true);
        setScannedLinkResult(null);
        setTimeout(() => {
            setIsLaserScanning(false);
            setScannedLinkResult(qrValue);
            toast.success(`Scanned: ${location.name}`, { icon: '🎯' });
        }, 1200);
    };

    // Compute hierarchy display string
    const hierarchyDisplay = breadcrumbs && breadcrumbs.length > 0 
        ? breadcrumbs.map(b => b.name).join(' › ')
        : location.hierarchyPath || (location.parent ? `${location.parent.name} › ${location.name}` : location.name);

    const assetCount = location._count?.assets ?? location.assets?.length ?? 0;
    const teamNames = location.teams?.map(t => t.name).join(', ');
    const vendorNames = location.vendors?.map(v => v.name).join(', ');

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(qrValue);
            setIsCopied(true);
            toast.success('Location scan link copied to clipboard');
            setTimeout(() => setIsCopied(false), 2000);
        } catch {
            toast.error('Failed to copy link');
        }
    };

    const handleDownloadSVG = () => {
        const svgElement = document.getElementById('location-qr-code');
        if (!svgElement) return;

        const serializer = new XMLSerializer();
        const svgString = serializer.serializeToString(svgElement);
        const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
        const URL = window.URL || window.webkitURL || window;
        const blobURL = URL.createObjectURL(svgBlob);

        const downloadLink = document.createElement('a');
        downloadLink.href = blobURL;
        downloadLink.download = `location-qr-${location.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}.svg`;
        document.body.appendChild(downloadLink);
        downloadLink.click();
        document.body.removeChild(downloadLink);
        URL.revokeObjectURL(blobURL);
        toast.success('QR Code SVG saved');
    };

    const handlePrint = () => {
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            toast.error('Unable to open print preview. Please check popup blockers.');
            return;
        }

        const qrSvg = document.getElementById('location-qr-code')?.outerHTML || '';

        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
                <head>
                    <title>Door Tag - ${location.name}</title>
                    <style>
                        @page {
                            size: ${badgeFormat === 'compact' ? '4in 4in' : '5in 7in'};
                            margin: 0;
                        }
                        * { box-sizing: border-box; }
                        body {
                            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
                            margin: 0;
                            padding: 24px;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            min-height: 100vh;
                            background: #ffffff;
                            color: #0f172a;
                        }
                        .placard {
                            width: 100%;
                            max-width: ${badgeFormat === 'compact' ? '360px' : '440px'};
                            border: 3px solid #0f172a;
                            border-radius: 16px;
                            padding: 24px;
                            text-align: center;
                            background: #ffffff;
                            position: relative;
                        }
                        .header-banner {
                            border-bottom: 2px solid #0f172a;
                            padding-bottom: 12px;
                            margin-bottom: 16px;
                        }
                        .org-title {
                            font-size: 10px;
                            font-weight: 900;
                            letter-spacing: 2px;
                            text-transform: uppercase;
                            color: #64748b;
                        }
                        .badge-type {
                            display: inline-block;
                            margin-top: 4px;
                            background: #0f172a;
                            color: #ffffff;
                            padding: 2px 10px;
                            border-radius: 6px;
                            font-size: 11px;
                            font-weight: 800;
                            letter-spacing: 1.5px;
                            text-transform: uppercase;
                        }
                        .hierarchy {
                            font-size: 11px;
                            font-weight: 700;
                            color: #475569;
                            margin-bottom: 8px;
                            text-transform: uppercase;
                            letter-spacing: 0.5px;
                            word-break: break-word;
                        }
                        .location-name {
                            font-size: 26px;
                            font-weight: 900;
                            line-height: 1.15;
                            margin: 6px 0 14px 0;
                            color: #0f172a;
                            text-transform: uppercase;
                            letter-spacing: -0.5px;
                        }
                        .qr-box {
                            background: #f8fafc;
                            border: 2px dashed #cbd5e1;
                            border-radius: 14px;
                            padding: 16px;
                            margin: 14px auto;
                            display: inline-flex;
                            align-items: center;
                            justify-content: center;
                        }
                        .qr-box svg {
                            width: 180px;
                            height: 180px;
                            display: block;
                        }
                        .scan-instruction {
                            font-size: 12px;
                            font-weight: 700;
                            color: #0f172a;
                            margin: 10px 0 6px 0;
                        }
                        .scan-subtext {
                            font-size: 10px;
                            color: #64748b;
                            line-height: 1.4;
                            max-width: 320px;
                            margin: 0 auto;
                        }
                        .metadata-grid {
                            margin-top: 16px;
                            padding-top: 12px;
                            border-top: 1px solid #e2e8f0;
                            display: grid;
                            grid-template-columns: 1fr 1fr;
                            gap: 8px;
                            text-align: left;
                            font-size: 10px;
                        }
                        .metadata-item span {
                            display: block;
                            color: #64748b;
                            font-weight: 600;
                            text-transform: uppercase;
                            font-size: 8.5px;
                            letter-spacing: 0.5px;
                        }
                        .metadata-item strong {
                            color: #0f172a;
                            font-weight: 800;
                            font-size: 10.5px;
                        }
                        .footer-id {
                            margin-top: 14px;
                            font-family: monospace;
                            font-size: 9px;
                            color: #94a3b8;
                            letter-spacing: 1px;
                        }
                    </style>
                </head>
                <body onload="window.print(); window.close();">
                    <div class="placard">
                        <div class="header-banner">
                            <div class="org-title">Juric CMMS Pro • Facility Registry</div>
                            <span class="badge-type">${location.type || 'LOCATION PLACARD'}</span>
                        </div>

                        ${hierarchyDisplay ? `<div class="hierarchy">${hierarchyDisplay}</div>` : ''}
                        
                        <div class="location-name">${location.name}</div>
                        
                        <div class="qr-box">
                            ${qrSvg}
                        </div>

                        <div class="scan-instruction">Scan to Inspect Room & Equipment</div>
                        <div class="scan-subtext">Point your mobile CMMS scanner to open room assets, view active work orders, or report a facility issue.</div>

                        ${badgeFormat === 'standard' ? `
                            <div class="metadata-grid">
                                <div class="metadata-item">
                                    <span>Assigned Team</span>
                                    <strong>${teamNames || 'General Operations'}</strong>
                                </div>
                                <div class="metadata-item">
                                    <span>Active Equipment</span>
                                    <strong>${assetCount} ${assetCount === 1 ? 'Machine' : 'Machines'}</strong>
                                </div>
                                ${location.address ? `
                                    <div class="metadata-item" style="grid-column: span 2;">
                                        <span>Address / Coordinates</span>
                                        <strong>${location.address}</strong>
                                    </div>
                                ` : ''}
                            </div>
                        ` : ''}

                        <div class="footer-id">LOC-ID: ${location.id.slice(0, 18).toUpperCase()}</div>
                    </div>
                </body>
            </html>
        `);
        printWindow.document.close();
    };

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
            {/* Backdrop */}
            <div 
                className="fixed inset-0 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-300" 
                onClick={onClose} 
            />

            {/* Modal Dialog */}
            <div className="relative w-full max-w-lg bg-card rounded-[32px] shadow-[0_32px_120px_rgba(0,0,0,0.5)] border border-border overflow-hidden animate-in fade-in zoom-in-95 duration-300 z-10 flex flex-col max-h-[92vh]">
                
                {/* Header */}
                <div className="bg-slate-900 px-7 py-6 text-white relative">
                    <button 
                        onClick={onClose}
                        className="absolute top-6 right-6 p-2 text-white/50 hover:text-white rounded-full hover:bg-white/10 transition-colors"
                        title="Close"
                    >
                        <X className="w-5 h-5" />
                    </button>

                    <div className="flex items-center gap-3 mb-2">
                        <div className="w-10 h-10 rounded-xl bg-primary/20 border border-primary/40 flex items-center justify-center">
                            <MapPin className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">
                                Physical Door Tag
                            </span>
                            <h2 className="text-[20px] font-black italic tracking-tight uppercase leading-none text-white">
                                {location.name}
                            </h2>
                        </div>
                    </div>

                    {/* Hierarchy Path Badge */}
                    <div className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 bg-white/5 border border-white/10 rounded-xl px-3 py-1.5">
                        <Building2 className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span className="truncate">{hierarchyDisplay}</span>
                        {location.type && (
                            <span className="ml-auto text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-primary/20 text-primary border border-primary/30 shrink-0">
                                {location.type}
                            </span>
                        )}
                    </div>
                </div>

                {/* Content Body */}
                <div className="p-6 overflow-y-auto flex-1 space-y-6">
                    
                    {/* Format Switcher */}
                    <div className="flex items-center justify-center gap-1.5 p-1 bg-muted/60 rounded-2xl border border-border">
                        <button
                            type="button"
                            onClick={() => setBadgeFormat('standard')}
                            className={`flex-1 py-2 text-[11px] font-bold rounded-xl transition-all cursor-pointer ${
                                badgeFormat === 'standard' 
                                    ? 'bg-card text-foreground shadow-sm' 
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            Placard (4x6")
                        </button>
                        <button
                            type="button"
                            onClick={() => setBadgeFormat('compact')}
                            className={`flex-1 py-2 text-[11px] font-bold rounded-xl transition-all cursor-pointer ${
                                badgeFormat === 'compact' 
                                    ? 'bg-card text-foreground shadow-sm' 
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            Compact Tag
                        </button>
                        <button
                            type="button"
                            onClick={() => setBadgeFormat('scanner')}
                            className={`flex-1 py-2 text-[11px] font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                badgeFormat === 'scanner' 
                                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30' 
                                    : 'text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 font-extrabold'
                            }`}
                        >
                            <Zap className="w-3.5 h-3.5 fill-current" />
                            <span>Live Scanner</span>
                        </button>
                    </div>

                    {/* View A: Simulated Live Scanner View */}
                    {badgeFormat === 'scanner' ? (
                        <div className="space-y-4 animate-in fade-in zoom-in-95 duration-200">
                            {/* Simulated Camera Scanner Box */}
                            <div className="relative aspect-video w-full bg-slate-950 rounded-[28px] border-2 border-emerald-500/40 overflow-hidden flex flex-col items-center justify-center p-6 shadow-2xl">
                                {/* Grid scan background */}
                                <div className="absolute inset-0 bg-[radial-gradient(#10b981_1px,transparent_1px)] [background-size:16px_16px] opacity-15" />
                                
                                {/* Reticle Target */}
                                <div className="relative w-36 h-36 border-2 border-emerald-400 rounded-2xl flex items-center justify-center shadow-[0_0_30px_rgba(16,185,129,0.3)]">
                                    <div className="absolute inset-0 bg-emerald-500/10 animate-pulse" />
                                    <div className="absolute top-0 left-0 right-0 h-[2px] bg-emerald-400 shadow-[0_0_12px_#34d399] animate-[bounce_2s_infinite]" />
                                    <ScanLine className="w-12 h-12 text-emerald-400 animate-pulse" />
                                </div>

                                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 bg-black/60 backdrop-blur-md rounded-full border border-emerald-500/30 text-[10px] font-black uppercase tracking-widest text-emerald-400 flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                                    <span>Code Decoded • Verified Node</span>
                                </div>
                            </div>

                            {/* Scanned Location Result Card (Exact Mobile Screen) */}
                            <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-5 shadow-2xl space-y-4">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
                                        <MapPin className="w-4.5 h-4.5 text-emerald-400" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400 block">
                                            {location.type || 'Location Placard'} Identified
                                        </span>
                                        <h3 className="text-[17px] font-black text-white truncate">{location.name}</h3>
                                    </div>
                                </div>

                                <div className="bg-white/5 rounded-xl p-3 text-[12px] space-y-2 text-slate-300">
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-400">Hierarchy:</span>
                                        <span className="font-semibold text-white truncate max-w-[220px]">{hierarchyDisplay}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-400">Machines in Room:</span>
                                        <span className="font-bold text-emerald-400">{assetCount} active</span>
                                    </div>
                                    {teamNames && (
                                        <div className="flex justify-between items-center">
                                            <span className="text-slate-400">Assigned Team:</span>
                                            <span className="font-semibold text-white truncate max-w-[200px]">{teamNames}</span>
                                        </div>
                                    )}
                                </div>

                                <div className="space-y-2 pt-1">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onClose();
                                            navigate(`/work-orders?create=true&locationId=${location.id}`);
                                        }}
                                        className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[13px] rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-emerald-600/20 active:scale-98"
                                    >
                                        <Plus className="w-4 h-4" />
                                        <span>Create Work Order Here</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onClose();
                                            navigate(`/locations/${location.id}`);
                                        }}
                                        className="w-full py-2.5 px-4 bg-white/10 hover:bg-white/15 text-white font-bold text-[13px] rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer"
                                    >
                                        <span>View Room & Equipment</span>
                                        <ArrowRight className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => {
                                    onClose();
                                    navigate(`/scan?code=${encodeURIComponent(qrValue)}`);
                                }}
                                className="w-full py-3 bg-muted/60 hover:bg-muted text-foreground border border-border rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                            >
                                <ScanLine className="w-4 h-4 text-primary" />
                                <span>Open in Full-Screen Live Scanner Page</span>
                            </button>
                        </div>
                    ) : (
                        /* View B: Placard / Tag View */
                        <>
                            {/* Placard Preview Card */}
                            <div className="p-6 bg-muted/30 rounded-[28px] border-2 border-dashed border-border flex flex-col items-center text-center relative group">
                                
                                {/* QR Code Container with interactive laser overlay */}
                                <div 
                                    onClick={triggerLaserScan}
                                    className="relative p-4 bg-white rounded-2xl shadow-md border-2 border-slate-200 transition-all cursor-pointer group hover:shadow-xl hover:border-emerald-400 overflow-hidden"
                                    title="Click to live-scan this QR code on your screen"
                                >
                                    <QRCodeSVG 
                                        id="location-qr-code"
                                        value={qrValue} 
                                        size={170}
                                        level="H"
                                        includeMargin={false}
                                    />

                                    {/* Hover prompt when idle */}
                                    {!isLaserScanning && !scannedLinkResult && (
                                        <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-2 text-white">
                                            <ScanLine className="w-8 h-8 text-emerald-400 animate-pulse mb-1" />
                                            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                                                Click to Scan QR
                                            </span>
                                        </div>
                                    )}

                                    {/* Laser Scanner In Action */}
                                    {isLaserScanning && (
                                        <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-[2px] flex flex-col items-center justify-center p-3 animate-in fade-in duration-200 z-20">
                                            {/* Corner reticles */}
                                            <div className="absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-emerald-400" />
                                            <div className="absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-emerald-400" />
                                            <div className="absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-emerald-400" />
                                            <div className="absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-emerald-400" />

                                            {/* Sweeping Laser Line */}
                                            <div className="absolute left-2 right-2 h-[2px] bg-emerald-400 shadow-[0_0_15px_#34d399] animate-[bounce_1s_infinite]" />
                                            
                                            <ScanLine className="w-10 h-10 text-emerald-400 animate-pulse mb-1.5" />
                                            <span className="text-[11px] font-black uppercase tracking-widest text-emerald-400 animate-pulse">
                                                Scanning Code...
                                            </span>
                                        </div>
                                    )}

                                    {/* Decoded Success Stamp */}
                                    {scannedLinkResult && !isLaserScanning && (
                                        <div className="absolute inset-0 bg-emerald-950/90 backdrop-blur-sm flex flex-col items-center justify-center p-3 text-center animate-in zoom-in-95 duration-200 z-20">
                                            <CheckCircle2 className="w-10 h-10 text-emerald-400 mb-1 animate-bounce" />
                                            <span className="text-[12px] font-black uppercase tracking-widest text-emerald-300">
                                                Decoded 100%!
                                            </span>
                                            <span className="text-[10px] text-white/90 font-mono mt-0.5 truncate max-w-[160px]">
                                                {location.name}
                                            </span>
                                        </div>
                                    )}
                                </div>

                                {/* Decoded Link Result Card */}
                                {scannedLinkResult && (
                                    <div className="w-full mt-4 bg-slate-900 border-2 border-emerald-500/60 rounded-2xl p-4 space-y-3 shadow-xl animate-in fade-in slide-in-from-top-3 duration-300 text-left">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-1.5 text-emerald-400 font-extrabold text-[12px] uppercase tracking-wider">
                                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                                <span>Scanned Target Link:</span>
                                            </div>
                                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                                Live Decoded
                                            </span>
                                        </div>

                                        {/* Link display with copy button */}
                                        <div className="p-2.5 bg-black/60 rounded-xl border border-emerald-500/30 flex items-center justify-between gap-2">
                                            <span className="font-mono text-[11px] text-emerald-300 truncate select-all">
                                                {scannedLinkResult}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={handleCopyLink}
                                                className="p-1.5 hover:bg-white/10 rounded-lg text-emerald-400 transition-colors shrink-0"
                                                title="Copy Link to Clipboard"
                                            >
                                                <Copy className="w-3.5 h-3.5" />
                                            </button>
                                        </div>

                                        {/* Direct Navigation Action Buttons */}
                                        <div className="grid grid-cols-2 gap-2 pt-1">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    onClose();
                                                    navigate(`/locations/${location.id}`);
                                                }}
                                                className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-95 cursor-pointer"
                                            >
                                                <ExternalLink className="w-3.5 h-3.5" />
                                                <span>Go to Location</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    onClose();
                                                    navigate(`/work-orders?create=true&locationId=${location.id}`);
                                                }}
                                                className="py-2.5 px-3 bg-white/10 hover:bg-white/15 text-white border border-white/10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                                            >
                                                <Plus className="w-3.5 h-3.5 text-emerald-400" />
                                                <span>Create Work Order</span>
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Location Name & Details below QR */}
                                {!scannedLinkResult && (
                                    <div className="mt-4 space-y-1">
                                        <h3 className="text-[17px] font-black text-foreground uppercase tracking-tight">
                                            {location.name}
                                        </h3>
                                        <p className="text-[11px] font-semibold text-muted-foreground">
                                            Click the QR code or the button below to scan and retrieve link
                                        </p>
                                    </div>
                                )}

                                {/* Metadata Tag Pills */}
                                <div className="flex flex-wrap items-center justify-center gap-2 mt-4 pt-4 border-t border-border/60 w-full text-[11px]">
                                    {assetCount > 0 && (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-bold">
                                            <Sparkles className="w-3 h-3" />
                                            {assetCount} {assetCount === 1 ? 'Machine' : 'Machines'}
                                        </span>
                                    )}
                                    {teamNames && (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold">
                                            <Users className="w-3 h-3" />
                                            {teamNames}
                                        </span>
                                    )}
                                    {vendorNames && (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold">
                                            <Briefcase className="w-3 h-3" />
                                            {vendorNames}
                                        </span>
                                    )}
                                </div>

                                <span className="mt-3 font-mono text-[10px] text-muted-foreground/60 tracking-wider">
                                    ID: {location.id}
                                </span>
                            </div>

                            {/* Action Buttons */}
                            <div className="space-y-3">
                                {/* 1-Click Live Scan Action */}
                                <button 
                                    type="button"
                                    onClick={triggerLaserScan}
                                    disabled={isLaserScanning}
                                    className="w-full py-4 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-2xl text-[14px] font-black uppercase tracking-wider flex items-center justify-center gap-2.5 shadow-xl shadow-emerald-600/30 active:scale-98 transition-all cursor-pointer"
                                    title="Scan this QR code with animated laser and retrieve the link"
                                >
                                    {isLaserScanning ? (
                                        <>
                                            <Loader2 className="w-5 h-5 animate-spin" />
                                            <span>Scanning QR Code with Laser...</span>
                                        </>
                                    ) : scannedLinkResult ? (
                                        <>
                                            <RefreshCcw className="w-4 h-4" />
                                            <span>⚡ Scan Again (Laser Sweep)</span>
                                        </>
                                    ) : (
                                        <>
                                            <Zap className="w-5 h-5 fill-white text-white" />
                                            <span>⚡ Scan This QR Code (Show Link)</span>
                                        </>
                                    )}
                                </button>

                                <button 
                                    type="button"
                                    onClick={handlePrint}
                                    className="w-full py-3.5 bg-primary hover:bg-primary/95 text-white rounded-2xl text-[13px] font-bold flex items-center justify-center gap-2.5 shadow-md shadow-primary/25 active:scale-98 transition-all cursor-pointer"
                                >
                                    <Printer className="w-4.5 h-4.5" />
                                    <span>Print Door Placard Badge</span>
                                </button>
                                
                                <div className="grid grid-cols-2 gap-2.5">
                                    <button 
                                        type="button"
                                        onClick={handleDownloadSVG}
                                        className="py-2.5 px-4 bg-muted/60 hover:bg-muted text-foreground font-semibold rounded-xl text-xs flex items-center justify-center gap-2 transition-all border border-border cursor-pointer"
                                    >
                                        <Download className="w-3.5 h-3.5 text-muted-foreground" />
                                        <span>Save SVG Badge</span>
                                    </button>
                                    <button 
                                        type="button"
                                        onClick={handleCopyLink}
                                        className="py-2.5 px-4 bg-muted/60 hover:bg-muted text-foreground font-semibold rounded-xl text-xs flex items-center justify-center gap-2 transition-all border border-border cursor-pointer"
                                    >
                                        {isCopied ? (
                                            <>
                                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                                                <span className="text-emerald-600">Copied!</span>
                                            </>
                                        ) : (
                                            <>
                                                <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                                                <span>Copy Direct URL</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* Footer Tip */}
                <div className="px-6 py-3.5 bg-muted/40 border-t border-border flex items-center gap-2.5 text-[11px] text-muted-foreground">
                    <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                    <span>Laminated door badges allow technicians to instantly access room assets using standard mobile camera scan.</span>
                </div>
            </div>
        </div>
    );
};
