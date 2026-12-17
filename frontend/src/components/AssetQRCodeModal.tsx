import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { X, Printer, Download, Link2 } from 'lucide-react';
import { toast } from 'react-hot-toast';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    asset: {
        id: string;
        name: string;
        serialNumber?: string;
        barCode?: string;
        location?: { name?: string } | null;
    };
}

const escapeHtml = (text: string) =>
    text.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string));

/** A label to stick on the machine: scanning it opens this asset's page. */
export const AssetQRCodeModal: React.FC<Props> = ({ isOpen, onClose, asset }) => {
    if (!isOpen) return null;

    const link = `${window.location.origin}/assets/${asset.id}`;
    const subtitle = [asset.serialNumber && `SN ${asset.serialNumber}`, asset.location?.name].filter(Boolean).join(' · ');
    const qrSvg = () => document.getElementById('asset-qr-code')?.outerHTML || '';

    const handlePrint = () => {
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            toast.error('Allow pop-ups to print the label');
            return;
        }
        printWindow.document.write(`<!doctype html>
<html>
<head>
<title>QR label - ${escapeHtml(asset.name)}</title>
<style>
  body { font-family: Arial, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
  .label { border: 1px solid #000; border-radius: 8px; padding: 24px; width: 260px; text-align: center; }
  .label svg { width: 200px; height: 200px; }
  .name { font-size: 16px; font-weight: bold; margin-top: 12px; }
  .sub { font-size: 12px; color: #444; margin-top: 4px; }
</style>
</head>
<body onload="window.print(); window.close();">
  <div class="label">
    ${qrSvg()}
    <div class="name">${escapeHtml(asset.name)}</div>
    ${subtitle ? `<div class="sub">${escapeHtml(subtitle)}</div>` : ''}
  </div>
</body>
</html>`);
        printWindow.document.close();
    };

    // Draws the QR code with the asset name under it and saves it as a PNG.
    const handleDownload = () => {
        const svg = qrSvg();
        if (!svg) return;
        const img = new Image();
        img.onload = () => {
            const size = 600;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size + 120;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 40, 40, size - 80, size - 80);
            ctx.fillStyle = '#000000';
            ctx.textAlign = 'center';
            ctx.font = 'bold 32px Arial';
            ctx.fillText(asset.name, size / 2, size + 20, size - 40);
            if (subtitle) {
                ctx.font = '24px Arial';
                ctx.fillStyle = '#444444';
                ctx.fillText(subtitle, size / 2, size + 64, size - 40);
            }
            const a = document.createElement('a');
            a.href = canvas.toDataURL('image/png');
            a.download = `QR - ${asset.name}.png`.replace(/[\\/:*?"<>|]/g, '-');
            a.click();
        };
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.includes('xmlns') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'))}`;
    };

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(link);
            toast.success('Link copied');
        } catch {
            toast.error('Could not copy the link');
        }
    };

    const actionButton = 'flex-1 h-9 flex items-center justify-center gap-1.5 rounded-md border border-border bg-card text-[13px] font-medium text-foreground hover:bg-muted/50';

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-slate-900/40" onClick={onClose} />
            <div className="relative w-full max-w-sm bg-card rounded-xl border border-border shadow-xl">
                <div className="flex items-center justify-between px-5 py-3 border-b border-border">
                    <h2 className="text-[15px] font-semibold text-foreground">QR label</h2>
                    <button onClick={onClose} className="p-1 text-muted-foreground hover:text-foreground rounded-md" title="Close">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="px-5 py-5 flex flex-col items-center text-center">
                    <div className="p-4 bg-white rounded-lg border border-border">
                        <QRCodeSVG id="asset-qr-code" value={link} size={180} level="H" />
                    </div>
                    <p className="mt-3 text-[14px] font-semibold text-foreground">{asset.name}</p>
                    {subtitle && <p className="text-[12px] text-muted-foreground">{subtitle}</p>}
                    <p className="mt-3 text-[12px] text-muted-foreground">
                        Stick this label on the machine. Scanning it opens this asset's page, so anyone can see its job cards or report a problem.
                    </p>
                </div>

                <div className="px-5 pb-5 space-y-2">
                    <button
                        onClick={handlePrint}
                        className="w-full h-9 flex items-center justify-center gap-1.5 rounded-md bg-primary text-white text-[13px] font-medium hover:bg-primary/95"
                    >
                        <Printer className="w-4 h-4" />
                        Print label
                    </button>
                    <div className="flex gap-2">
                        <button onClick={handleDownload} className={actionButton}>
                            <Download className="w-4 h-4" />
                            Download image
                        </button>
                        <button onClick={handleCopyLink} className={actionButton}>
                            <Link2 className="w-4 h-4" />
                            Copy link
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
