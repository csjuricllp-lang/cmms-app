import React from 'react';
import { Unlink } from 'lucide-react';

interface RowActionsPopoverProps {
    isOpen: boolean;
    onClose: () => void;
    onAddSubLocation: () => void;
    onEdit?: () => void;
    onUnassign?: () => void;
    onPrintQR?: () => void;
    onDelete?: () => void;
    anchorRect?: DOMRect;
}

export const RowActionsPopover: React.FC<RowActionsPopoverProps> = ({
    isOpen,
    onClose,
    onAddSubLocation,
    onEdit,
    onUnassign,
    onPrintQR,
    onDelete,
    anchorRect
}) => {
    if (!isOpen || !anchorRect) return null;

    return (
        <>
            <div className="fixed inset-0 z-[250]" onClick={onClose} />
            <div 
                className="fixed z-[260] w-52 bg-card border border-border rounded-xl shadow-2xl overflow-hidden py-1 animate-in fade-in zoom-in-95 duration-200"
                style={{ 
                    top: anchorRect.bottom + 8, 
                    right: window.innerWidth - anchorRect.right 
                }}
            >
                {onEdit && (
                    <button
                        onClick={() => { onEdit(); onClose(); }}
                        className="w-full text-left px-4 py-2.5 text-[14px] font-medium text-foreground hover:bg-muted/50 transition-colors"
                    >
                        Edit Location
                    </button>
                )}
                <button
                    onClick={() => { onAddSubLocation(); onClose(); }}
                    className="w-full text-left px-4 py-2.5 text-[14px] font-medium text-foreground hover:bg-muted/50 transition-colors"
                >
                    Add Sub Location
                </button>
                {onPrintQR && (
                    <button
                        onClick={() => { onPrintQR(); onClose(); }}
                        className="w-full text-left px-4 py-2.5 text-[14px] font-medium text-foreground hover:bg-muted/50 transition-colors flex items-center justify-between"
                    >
                        <span>Print QR Badge</span>
                    </button>
                )}
                {onUnassign && (
                    <button
                        onClick={() => { onUnassign(); onClose(); }}
                        className="w-full text-left px-4 py-2.5 text-[14px] font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors flex items-center gap-2"
                    >
                        <Unlink className="w-4 h-4 text-amber-500" />
                        <span>Unassign from Parent</span>
                    </button>
                )}
                {onDelete && (
                    <button
                        onClick={() => { onDelete(); onClose(); }}
                        className="w-full text-left px-4 py-2.5 text-[14px] font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors border-t border-border"
                    >
                        Delete Location
                    </button>
                )}
            </div>
        </>
    );
};
