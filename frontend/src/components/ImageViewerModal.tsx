import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    X, ZoomIn, ZoomOut, RotateCw, Download, 
    ExternalLink, RefreshCw, Image as ImageIcon,
    ChevronLeft, ChevronRight, Maximize2, Minimize2
} from 'lucide-react';

export interface ImageViewerItem {
    url: string;
    title?: string;
    subtitle?: string;
    metadata?: string;
}

export interface ImageViewerModalProps {
    isOpen: boolean;
    onClose: () => void;
    imageUrl?: string | null;
    images?: Array<ImageViewerItem | string>;
    initialIndex?: number;
    title?: string;
    subtitle?: string;
}

export const ImageViewerModal: React.FC<ImageViewerModalProps> = ({
    isOpen,
    onClose,
    imageUrl,
    images,
    initialIndex = 0,
    title = 'Inspection Visual',
    subtitle,
}) => {
    // Normalize single vs multi image input into uniform items
    const normalizedImages: ImageViewerItem[] = useMemo(() => {
        if (images && images.length > 0) {
            return images.map(item => 
                typeof item === 'string' ? { url: item, title, subtitle } : item
            ).filter(item => Boolean(item.url));
        }
        if (imageUrl) {
            return [{ url: imageUrl, title, subtitle }];
        }
        return [];
    }, [images, imageUrl, title, subtitle]);

    const [currentIndex, setCurrentIndex] = useState(initialIndex);
    const [scale, setScale] = useState(1);
    const [rotation, setRotation] = useState(0);
    const [isLoading, setIsLoading] = useState(true);
    const [hasError, setHasError] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    const hasMultiple = normalizedImages.length > 1;
    const activeImage = normalizedImages[currentIndex] || normalizedImages[0];
    const activeUrl = activeImage?.url || '';
    const activeTitle = activeImage?.title || title || 'Inspection Visual';
    const activeSubtitle = activeImage?.subtitle || subtitle;
    const activeMetadata = activeImage?.metadata;

    // Synchronize initial index when modal opens
    useEffect(() => {
        if (isOpen) {
            const clamped = Math.max(0, Math.min(initialIndex, normalizedImages.length - 1));
            setCurrentIndex(clamped);
            setScale(1);
            setRotation(0);
            setIsLoading(true);
            setHasError(false);
        }
    }, [isOpen, initialIndex, normalizedImages.length]);

    // Reset transformations when active image switches
    useEffect(() => {
        setScale(1);
        setRotation(0);
        setIsLoading(true);
        setHasError(false);
    }, [currentIndex, activeUrl]);

    // Fullscreen event listener
    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(Boolean(document.fullscreenElement));
        };
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, []);

    const handlePrev = () => {
        if (!hasMultiple) return;
        setCurrentIndex(prev => (prev > 0 ? prev - 1 : normalizedImages.length - 1));
    };

    const handleNext = () => {
        if (!hasMultiple) return;
        setCurrentIndex(prev => (prev < normalizedImages.length - 1 ? prev + 1 : 0));
    };

    const handleZoomIn = () => setScale(prev => Math.min(Number((prev + 0.25).toFixed(2)), 5));
    const handleZoomOut = () => setScale(prev => Math.max(Number((prev - 0.25).toFixed(2)), 0.5));
    const handleRotate = () => setRotation(prev => (prev + 90) % 360);
    const handleReset = () => {
        setScale(1);
        setRotation(0);
    };

    // Double-click to toggle between 1x and 2.5x zoom
    const handleDoubleClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        setScale(prev => (prev > 1.2 ? 1 : 2.5));
    };

    // Mouse wheel / trackpad pinch zoom
    const handleWheel = (e: React.WheelEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const delta = e.deltaY < 0 ? 0.2 : -0.2;
        setScale(prev => Math.min(Math.max(Number((prev + delta).toFixed(2)), 0.5), 5));
    };

    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            containerRef.current?.requestFullscreen?.().catch(() => {});
        } else {
            document.exitFullscreen?.().catch(() => {});
        }
    };

    // Keyboard navigation
    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
            } else if (e.key === '+' || e.key === '=') {
                setScale(prev => Math.min(Number((prev + 0.25).toFixed(2)), 5));
            } else if (e.key === '-' || e.key === '_') {
                setScale(prev => Math.max(Number((prev - 0.25).toFixed(2)), 0.5));
            } else if (e.key === '0') {
                setScale(1);
                setRotation(0);
            } else if (e.key === 'r' || e.key === 'R') {
                setRotation(prev => (prev + 90) % 360);
            } else if (e.key === 'f' || e.key === 'F') {
                toggleFullscreen();
            } else if (e.key === 'ArrowLeft' && hasMultiple) {
                handlePrev();
            } else if (e.key === 'ArrowRight' && hasMultiple) {
                handleNext();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose, hasMultiple, normalizedImages.length]);

    const handleDownload = async () => {
        if (!activeUrl) return;
        try {
            const response = await fetch(activeUrl);
            const blob = await response.blob();
            const blobUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            const ext = blob.type.split('/')[1] || 'jpeg';
            a.download = `${activeTitle.toLowerCase().replace(/[^a-z0-9]/g, '_')}.${ext}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(blobUrl);
        } catch {
            // Fallback direct link
            window.open(activeUrl, '_blank');
        }
    };

    if (!isOpen || normalizedImages.length === 0 || !activeUrl) return null;

    return (
        <AnimatePresence>
            <div 
                ref={containerRef}
                className="fixed inset-0 z-[3000] flex flex-col items-center justify-between p-3 sm:p-5 bg-slate-950/90 backdrop-blur-md select-none overflow-hidden animate-in fade-in duration-200"
            >
                {/* Header bar */}
                <div className="w-full flex items-center justify-between max-w-6xl z-20 pt-1 px-2">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center border border-white/10 text-white shadow-sm shrink-0">
                            <ImageIcon className="w-5 h-5 text-primary-300" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h3 className="text-[15px] font-bold text-white tracking-wide truncate max-w-xs sm:max-w-md">
                                    {activeTitle}
                                </h3>
                                {hasMultiple && (
                                    <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-black text-slate-200 border border-white/10 shrink-0">
                                        {currentIndex + 1} / {normalizedImages.length}
                                    </span>
                                )}
                            </div>
                            {(activeSubtitle || activeMetadata) && (
                                <p className="text-[12px] font-medium text-slate-400 truncate max-w-xs sm:max-w-md">
                                    {activeSubtitle} {activeMetadata ? `• ${activeMetadata}` : ''}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2">
                        {/* Fullscreen Toggle */}
                        <button
                            onClick={toggleFullscreen}
                            title={isFullscreen ? "Exit Fullscreen (F)" : "Enter Fullscreen (F)"}
                            className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-all active:scale-95 cursor-pointer border border-white/10 hidden sm:flex"
                        >
                            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                        </button>

                        {/* Download */}
                        <button
                            onClick={handleDownload}
                            title="Download High-Res Image"
                            className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-all active:scale-95 cursor-pointer border border-white/10"
                        >
                            <Download className="w-4 h-4" />
                        </button>

                        {/* Open in New Tab */}
                        <a
                            href={activeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open in New Tab"
                            className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-all active:scale-95 cursor-pointer border border-white/10"
                        >
                            <ExternalLink className="w-4 h-4" />
                        </a>

                        {/* Close Modal */}
                        <button
                            onClick={onClose}
                            title="Close (Esc)"
                            className="p-2.5 rounded-xl bg-white/10 hover:bg-rose-500/80 text-white transition-all active:scale-95 cursor-pointer border border-white/10 ml-1"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Central Canvas with Wheel Zoom and Pan */}
                <div 
                    className="relative flex-1 w-full flex items-center justify-center overflow-hidden my-2"
                    onWheel={handleWheel}
                    onClick={(e) => {
                        // Close if clicked on canvas backdrop
                        if (e.target === e.currentTarget) {
                            onClose();
                        }
                    }}
                >
                    {/* Previous Button */}
                    {hasMultiple && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                handlePrev();
                            }}
                            title="Previous Image (←)"
                            className="absolute left-3 sm:left-6 z-30 p-3 rounded-full bg-slate-900/70 hover:bg-slate-900 text-white border border-white/15 backdrop-blur-md shadow-xl transition-all active:scale-90 cursor-pointer group"
                        >
                            <ChevronLeft className="w-5 h-5 group-hover:-translate-x-0.5 transition-transform" />
                        </button>
                    )}

                    {/* Next Button */}
                    {hasMultiple && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                handleNext();
                            }}
                            title="Next Image (→)"
                            className="absolute right-3 sm:right-6 z-30 p-3 rounded-full bg-slate-900/70 hover:bg-slate-900 text-white border border-white/15 backdrop-blur-md shadow-xl transition-all active:scale-90 cursor-pointer group"
                        >
                            <ChevronRight className="w-5 h-5 group-hover:translate-x-0.5 transition-transform" />
                        </button>
                    )}

                    {isLoading && !hasError && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-300">
                            <div className="w-10 h-10 border-3 border-primary/20 border-t-primary rounded-full animate-spin" />
                            <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">Loading High-Res Visual...</span>
                        </div>
                    )}

                    {hasError ? (
                        <div className="p-8 text-center text-slate-400 bg-white/5 rounded-2xl border border-white/10 max-w-md">
                            <ImageIcon className="w-12 h-12 mx-auto mb-3 opacity-40 text-rose-400" />
                            <p className="text-sm font-bold text-white mb-1">Unable to Display Visual</p>
                            <p className="text-xs text-slate-400 mb-4">The visual could not be loaded or was removed.</p>
                            <button
                                onClick={onClose}
                                className="px-4 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold text-white uppercase tracking-wider transition-colors"
                            >
                                Dismiss
                            </button>
                        </div>
                    ) : (
                        <motion.div
                            drag={scale > 1}
                            dragConstraints={{
                                left: -Math.max(200, window.innerWidth * (scale - 0.7)),
                                right: Math.max(200, window.innerWidth * (scale - 0.7)),
                                top: -Math.max(150, window.innerHeight * (scale - 0.7)),
                                bottom: Math.max(150, window.innerHeight * (scale - 0.7)),
                            }}
                            dragElastic={0.08}
                            style={{
                                cursor: scale > 1 ? 'grab' : 'zoom-in',
                            }}
                            className="relative max-w-full max-h-full flex items-center justify-center"
                            onDoubleClick={handleDoubleClick}
                            title="Double-click to toggle zoom • Scroll to zoom"
                        >
                            <motion.img
                                key={activeUrl}
                                src={activeUrl}
                                alt={activeTitle}
                                onLoad={() => setIsLoading(false)}
                                onError={() => {
                                    setIsLoading(false);
                                    setHasError(true);
                                }}
                                animate={{
                                    scale: scale,
                                    rotate: rotation,
                                }}
                                transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                                className={`max-h-[72vh] max-w-[86vw] object-contain rounded-2xl shadow-2xl transition-opacity duration-200 pointer-events-auto select-none ${
                                    isLoading ? 'opacity-0' : 'opacity-100'
                                }`}
                                draggable={false}
                            />
                        </motion.div>
                    )}
                </div>

                {/* Bottom Control Hub: Multi-Image Indicators & Floating Toolbelt */}
                <div className="z-20 flex flex-col items-center gap-2 pb-2">
                    {/* Multi-image thumbnail dots / indicator strip */}
                    {hasMultiple && (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/80 border border-white/10 backdrop-blur-md">
                            {normalizedImages.map((img, idx) => (
                                <button
                                    key={img.url || idx}
                                    onClick={() => setCurrentIndex(idx)}
                                    title={img.title || `Visual ${idx + 1}`}
                                    className={`transition-all rounded-full ${
                                        idx === currentIndex 
                                            ? 'w-6 h-2 bg-primary' 
                                            : 'w-2 h-2 bg-white/30 hover:bg-white/60'
                                    }`}
                                />
                            ))}
                        </div>
                    )}

                    {/* Floating Bottom Toolbar */}
                    <div className="flex items-center gap-1 sm:gap-2 px-4 py-2 rounded-full bg-slate-900/90 border border-white/15 backdrop-blur-md shadow-2xl text-white">
                        <button
                            onClick={handleZoomOut}
                            disabled={scale <= 0.5}
                            title="Zoom Out (-)"
                            className="p-2 rounded-full hover:bg-white/15 disabled:opacity-40 disabled:hover:bg-transparent transition-colors cursor-pointer"
                        >
                            <ZoomOut className="w-4 h-4" />
                        </button>

                        <span className="text-xs font-bold font-mono px-2 min-w-[52px] text-center text-slate-200">
                            {Math.round(scale * 100)}%
                        </span>

                        <button
                            onClick={handleZoomIn}
                            disabled={scale >= 5}
                            title="Zoom In (+)"
                            className="p-2 rounded-full hover:bg-white/15 disabled:opacity-40 disabled:hover:bg-transparent transition-colors cursor-pointer"
                        >
                            <ZoomIn className="w-4 h-4" />
                        </button>

                        <div className="w-px h-4 bg-white/20 mx-1" />

                        <button
                            onClick={handleRotate}
                            title="Rotate 90° Clockwise (R)"
                            className="p-2 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
                        >
                            <RotateCw className="w-4 h-4" />
                        </button>

                        <button
                            onClick={handleReset}
                            title="Reset View (0)"
                            className="p-2 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
                        >
                            <RefreshCw className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>
        </AnimatePresence>
    );
};
