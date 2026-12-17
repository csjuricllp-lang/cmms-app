import { useDraggable } from '@dnd-kit/core';
import { Edit3, AlertTriangle, Clock } from 'lucide-react';
import { cn } from '../../lib/utils';
import { type WorkOrderSync } from '../../lib/db';
import { parseISO, format } from 'date-fns';
import { type TagConfig } from './ConfigureTagsModal';

interface TimelineCardProps {
    wo: WorkOrderSync;
    onClick: () => void;
    onEdit: () => void;
    tagConfig: TagConfig[];
    hasConflict?: boolean;
    activeView?: string;
    slotIndex?: number;
    slotTotal?: number;
    locationName?: string;
    stepMinutes?: number;
}

const safeParseDate = (dateVal: any): Date | null => {
    if (!dateVal) return null;
    try {
        const d = typeof dateVal === 'string' ? parseISO(dateVal) : new Date(dateVal);
        return isNaN(d.getTime()) ? null : d;
    } catch {
        return null;
    }
};

export const TimelineCard = ({ 
    wo, 
    onClick, 
    onEdit, 
    tagConfig, 
    hasConflict, 
    activeView,
    slotIndex = 0,
    slotTotal = 1,
    locationName,
    stepMinutes = 60,
}: TimelineCardProps) => {
    const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
        id: `scheduled-${wo.id}`,
        data: { wo }
    });

    const total = slotTotal || 1;
    const index = slotIndex || 0;

    let dynamicStyle: React.CSSProperties = transform ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: 1000
    } : {};

    const startDate = safeParseDate(wo.startDate) || new Date();
    if (activeView === 'Day') {
        const minutes = startDate.getMinutes();
        const leftPercent = ((minutes % stepMinutes) / stepMinutes) * 100;
        const durationHours = Math.max(Number(wo.estimatedHours) || 1, 0.25);
        const widthPercent = ((durationHours * 60) / stepMinutes) * 100;
        
        dynamicStyle = {
            ...dynamicStyle,
            left: `${leftPercent}%`,
            width: `calc(${widthPercent}% - 8px)`,
        };
    }

    // When multiple work orders share the same time slot, allocate discrete vertical lanes
    if (total > 1) {
        const heightPercent = 100 / total;
        dynamicStyle = {
            ...dynamicStyle,
            top: `calc(${index * heightPercent}% + 2px)`,
            height: `calc(${heightPercent}% - 4px)`,
            bottom: 'auto',
        };
    }

    const woNumberStr = String(wo.woNumber ?? '').padStart(3, '0');
    const resolvedLoc = locationName || (wo as any).locationName || (wo as any).location?.name || (wo.locationId && wo.locationId.length <= 15 ? wo.locationId : (wo.locationId ? 'Assigned Location' : ''));
    const resolvedAsset = (wo as any).assetName || (wo as any).asset?.name;

    const parsedStart = safeParseDate(wo.startDate);
    const parsedEnd = parsedStart && wo.estimatedHours ? new Date(parsedStart.getTime() + (Number(wo.estimatedHours) || 1) * 3600000) : null;

    return (
        <div 
            ref={setNodeRef}
            style={dynamicStyle}
            {...listeners}
            {...attributes}
            onClick={onClick}
            className={cn(
                "absolute bg-card border-l-4 border-primary shadow-sm rounded-lg flex flex-col justify-center cursor-grab active:cursor-grabbing hover:shadow-md transition-all z-10 overflow-hidden",
                total > 1 ? "p-2" : "inset-y-1 p-3",
                activeView !== 'Day' && "inset-x-1", // For week/month view, take up full width
                hasConflict && "border border-amber-300 bg-amber-50/90 border-l-4 border-l-amber-500 shadow-sm shadow-amber-100",
                isDragging && "opacity-50"
            )}
        >
            {/* Header: WO Number & Title */}
            <div className="flex items-center gap-1.5 text-[11px] font-black text-slate-800 truncate leading-tight pr-5">
                {hasConflict && (
                    <span title="Scheduling Conflict: Overlapping assignments">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    </span>
                )}
                <span className="truncate">#{woNumberStr || '---'}: {wo.title || 'Untitled'}</span>
            </div>

            {/* Compact meta row for multi-card view */}
            {total > 1 ? (
                <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-500 uppercase tracking-wider truncate mt-0.5">
                    {parsedStart && (
                        <span className="flex items-center gap-1 shrink-0">
                            <Clock className="w-2.5 h-2.5 text-slate-400" />
                            {format(parsedStart, 'h:mm a')}{parsedEnd ? ` - ${format(parsedEnd, 'h:mm a')}` : ''}
                        </span>
                    )}
                    {wo.status && (
                        <span className="text-slate-600 dark:text-slate-400 font-extrabold truncate">
                            • {wo.status}
                        </span>
                    )}
                    {resolvedLoc && (
                        <span className="text-teal-600 dark:text-teal-400 font-extrabold truncate">
                            • {resolvedLoc}
                        </span>
                    )}
                    {wo.category && (
                        <span className="text-purple-600 dark:text-purple-400 font-extrabold truncate">
                            • {wo.category}
                        </span>
                    )}
                </div>
            ) : (
                /* Full meta section for single-card view */
                <div className="flex flex-col gap-0.5 mt-1">
                    {parsedStart && (
                        <div className="text-[9px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1 mb-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            {format(parsedStart, 'h:mm a')}
                            {parsedEnd ? ` - ${format(parsedEnd, 'h:mm a')}` : ''}
                        </div>
                    )}
                    {(tagConfig || []).filter(t => t?.visible).map(tag => {
                        if (tag.id === 'asset' && resolvedAsset) {
                            return <div key={tag.id} className="text-[9px] font-bold text-slate-500 uppercase tracking-widest truncate">{resolvedAsset}</div>;
                        }
                        if (tag.id === 'status' && wo.status) {
                            return <div key={tag.id} className="text-[9px] font-bold text-slate-500 uppercase tracking-widest truncate">{wo.status}</div>;
                        }
                        if (tag.id === 'location' && resolvedLoc) {
                            return <div key={tag.id} className="text-[9px] font-bold text-teal-600 dark:text-teal-400 uppercase tracking-widest truncate">{resolvedLoc}</div>;
                        }
                        if (tag.id === 'category' && wo.category) {
                            return <div key={tag.id} className="text-[9px] font-bold text-purple-600 dark:text-purple-400 uppercase tracking-widest truncate">{wo.category}</div>;
                        }
                        return null;
                    })}
                </div>
            )}

            <button 
                onClick={(e) => { e.stopPropagation(); onEdit(); }}
                className="absolute top-1 right-1 p-1 hover:bg-blue-50 rounded text-primary transition-all opacity-100 md:opacity-0 md:group-hover:opacity-100 bg-card shadow-sm border border-blue-100 cursor-pointer"
            >
                <Edit3 className="w-2.5 h-2.5" />
            </button>
        </div>
    );
};
