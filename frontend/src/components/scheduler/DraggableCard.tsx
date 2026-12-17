import { useDraggable } from '@dnd-kit/core';
import { Link, Edit3, Clock, AlertTriangle, Lock, Box, MapPin } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { cn } from '../../lib/utils';
import { type WorkOrderSync } from '../../lib/db';
import { PriorityBadge } from '../PriorityBadge';

interface DraggableCardProps {
    wo: WorkOrderSync;
    onClick: () => void;
    onEdit: () => void;
    tagConfig: TagConfig[];
    locationName?: string;
    unavailableTools?: string[];
}

import { type TagConfig } from './ConfigureTagsModal';

const safeParseDate = (dateVal: any): Date | null => {
    if (!dateVal) return null;
    try {
        const d = typeof dateVal === 'string' ? parseISO(dateVal) : new Date(dateVal);
        return isNaN(d.getTime()) ? null : d;
    } catch {
        return null;
    }
};

export const DraggableCard = ({ wo, onClick, onEdit, tagConfig, locationName, unavailableTools = [] }: DraggableCardProps) => {
    const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
        id: wo.id,
        data: { wo }
    });

    const style = transform ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: 1000,
        opacity: isDragging ? 0.4 : 1
    } : undefined;

    const woNumberStr = String(wo.woNumber ?? '').padStart(3, '0');
    const parsedStart = safeParseDate(wo.startDate);
    const showStatus = (tagConfig || []).some(t => t?.id === 'status' && t?.visible);
    const showAsset = (tagConfig || []).some(t => t?.id === 'asset' && t?.visible) && Boolean(wo.assetName);
    const rawLocLabel = (wo as any).location?.name || (wo as any).locationName || locationName;
    const showLocation = (tagConfig || []).some(t => t?.id === 'location' && t?.visible) && Boolean(rawLocLabel);
    const locLabel = rawLocLabel ? String(rawLocLabel).replace(/_/g, ' ') : '';
    const showCategory = (tagConfig || []).some(t => t?.id === 'category' && t?.visible) && Boolean(wo.category);

    return (
        <div 
            ref={setNodeRef}
            style={style}
            {...listeners}
            {...attributes}
            onClick={onClick}
            className={cn(
                "bg-card border border-border/70 rounded-xl p-2.5 shadow-2xs hover:shadow-md hover:border-primary/30 transition-all group flex flex-col gap-1.5 cursor-grab active:cursor-grabbing relative",
                isDragging && "scale-105 shadow-xl border-primary/20"
            )}
        >
            {/* Top Row: ID + Priority + Status + Hover Actions */}
            <div className="flex items-center justify-between gap-2 min-h-[24px]">
                <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                    <span className="font-mono text-[11px] font-bold text-muted-foreground">
                        #{woNumberStr || '---'}
                    </span>
                    {wo.priority && String(wo.priority).toUpperCase() !== 'NONE' && (
                        <div className="scale-90 origin-left">
                            <PriorityBadge priority={wo.priority} />
                        </div>
                    )}
                    {showStatus && wo.status && (
                        <span className="px-2 py-0.5 bg-muted text-muted-foreground rounded-md text-[10px] font-bold uppercase tracking-wide border border-border/60">
                            {wo.status}
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity shrink-0">
                    <button 
                        onClick={(e) => { e.stopPropagation(); (window as any).openWoLinks?.(wo); }}
                        className="p-1.5 hover:bg-primary/10 rounded-lg text-primary transition-colors"
                        title="Link Work Order"
                    >
                        <Link className="w-3.5 h-3.5" />
                    </button>
                    <button 
                        onClick={(e) => { e.stopPropagation(); onEdit(); }}
                        className="p-1.5 hover:bg-primary/10 rounded-lg text-primary transition-colors"
                        title="Edit Mission"
                    >
                        <Edit3 className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>

            {/* Title */}
            <div className="text-[13px] font-semibold text-foreground leading-snug group-hover:text-primary transition-colors line-clamp-2">
                {wo.title || 'Untitled'}
            </div>

            {/* Structured Metadata (Asset & Location as clean icon rows) */}
            {(showAsset || showLocation) && (
                <div className="space-y-0.5 text-[11.5px] text-muted-foreground">
                    {showAsset && (
                        <div className="flex items-center gap-1.5 min-w-0" title={wo.assetName}>
                            <Box className="w-3.5 h-3.5 text-primary/70 shrink-0" />
                            <span className="truncate font-medium text-foreground/80">{wo.assetName}</span>
                        </div>
                    )}
                    {showLocation && (
                        <div className="flex items-center gap-1.5 min-w-0" title={locLabel}>
                            <MapPin className="w-3.5 h-3.5 text-emerald-600/80 shrink-0" />
                            <span className="truncate capitalize">{locLabel.toLowerCase()}</span>
                        </div>
                    )}
                </div>
            )}

            {/* Alert / Category Chips only when present */}
            {(showCategory || (wo as any).requiresLOTO || String((wo as any).progress || '').toLowerCase() === 'spares awaited' || unavailableTools.length > 0) && (
                <div className="flex flex-wrap gap-1.5">
                    {showCategory && (
                        <span className="px-2 py-0.5 bg-primary/10 text-primary rounded-md text-[10px] font-bold uppercase tracking-wide border border-primary/15 truncate max-w-[140px]">
                            {wo.category}
                        </span>
                    )}
                    {(wo as any).requiresLOTO && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-50 text-rose-700 rounded-md text-[10px] font-bold uppercase tracking-wide border border-rose-200">
                            <Lock className="w-2.5 h-2.5" />
                            LOTO
                        </span>
                    )}
                    {String((wo as any).progress || '').toLowerCase() === 'spares awaited' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-800 rounded-md text-[10px] font-bold uppercase tracking-wide border border-amber-200">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            Spares Awaited
                        </span>
                    )}
                    {unavailableTools.length > 0 && (
                        <span
                            title={`Unavailable tools: ${unavailableTools.join(', ')}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-50 text-rose-700 rounded-md text-[10px] font-bold uppercase tracking-wide border border-rose-200 truncate max-w-[170px]"
                        >
                            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                            Tool Unavailable
                        </span>
                    )}
                </div>
            )}

            {/* Footer */}
            <div className="mt-auto flex items-center justify-between text-[11px] font-semibold text-muted-foreground pt-1.5 border-t border-border/50">
                <div className="flex items-center gap-1.5">
                    <div className={cn(
                        "w-2 h-2 rounded-full", 
                        String(wo.priority).toUpperCase() === 'HIGH' || String(wo.priority).toUpperCase() === 'CRITICAL' ? "bg-rose-500" : "bg-primary"
                    )} />
                    <span>
                        {parsedStart
                            ? format(parsedStart, 'M/d/yyyy')
                            : wo.dueDate
                            ? `Due ${format(new Date(wo.dueDate), 'M/d/yyyy')}`
                            : 'Unscheduled'}
                    </span>
                </div>
                <div className="flex items-center gap-1 bg-muted/60 px-2 py-0.5 rounded-full border border-border/50 text-foreground/80">
                    <Clock className="w-3 h-3 text-muted-foreground" />
                    <span>{wo.estimatedHours || 1}h</span>
                </div>
            </div>
        </div>
    );
};
