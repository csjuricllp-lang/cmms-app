import React, { useRef, useState } from 'react';
import { X, Check, Eraser, PenTool } from 'lucide-react';

interface SignaturePadProps {
    onSave: (signatureBase64: string) => void;
    onCancel: () => void;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({ onSave, onCancel }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [hasContent, setHasContent] = useState(false);

    const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
        setIsDrawing(true);
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const rect = canvas.getBoundingClientRect();
        const x = ('touches' in e) ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
        const y = ('touches' in e) ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

        ctx.beginPath();
        ctx.moveTo(x, y);
    };

    const draw = (e: React.MouseEvent | React.TouchEvent) => {
        if (!isDrawing) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const rect = canvas.getBoundingClientRect();
        const x = ('touches' in e) ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
        const y = ('touches' in e) ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

        ctx.lineTo(x, y);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        setHasContent(true);
    };

    const stopDrawing = () => {
        setIsDrawing(false);
    };

    const clear = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setHasContent(false);
    };

    const save = () => {
        const canvas = canvasRef.current;
        if (!canvas || !hasContent) return;
        onSave(canvas.toDataURL('image/png'));
    };

    return (
        <div className="fixed inset-0 z-[600] flex items-center justify-center bg-black/60 backdrop-blur-[2px] animate-in fade-in duration-200">
            <div className="w-full max-w-2xl bg-[#0f172a] border border-white/10 rounded-xl overflow-hidden shadow-xl">
                <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
                    <div>
                        <h3 className="text-[17px] font-semibold text-white flex items-center gap-2">
                            <PenTool className="w-4 h-4 text-primary" />
                            Sign here
                        </h3>
                        <p className="text-[13px] text-slate-400 mt-0.5">Use your finger or mouse</p>
                    </div>
                    <button onClick={onCancel} className="p-2 hover:bg-white/5 rounded-full transition-colors text-muted-foreground hover:text-white">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6">
                    <div className="relative aspect-[2/1] bg-slate-900/50 rounded-lg border border-dashed border-white/15 overflow-hidden group">
                        <canvas
                            ref={canvasRef}
                            width={1200}
                            height={600}
                            className="w-full h-full cursor-crosshair touch-none"
                            onMouseDown={startDrawing}
                            onMouseMove={draw}
                            onMouseUp={stopDrawing}
                            onMouseLeave={stopDrawing}
                            onTouchStart={startDrawing}
                            onTouchMove={draw}
                            onTouchEnd={stopDrawing}
                        />
                        {!hasContent && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none opacity-20">
                                <PenTool className="w-8 h-8 mb-2" />
                                <p className="text-[14px] font-medium">Sign here</p>
                            </div>
                        )}
                        <div className="absolute bottom-6 left-6 flex items-center gap-3 pointer-events-none opacity-50">
                            <div className="w-4 h-[1px] bg-slate-400" />
                            <span className="text-[12px]">Technician signature</span>
                        </div>
                    </div>

                    <div className="flex gap-2 mt-5">
                        <button
                            onClick={clear}
                            className="flex-1 h-10 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300 text-[14px] font-medium flex items-center justify-center gap-2 transition-colors"
                        >
                            <Eraser className="w-4 h-4" />
                            Clear
                        </button>
                        <button
                            onClick={save}
                            disabled={!hasContent}
                            className="flex-[2] h-10 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:grayscale text-white text-[14px] font-medium flex items-center justify-center gap-2 transition-colors"
                        >
                            <Check className="w-4 h-4" />
                            Use this signature
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
