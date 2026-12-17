import { useDroppable } from '@dnd-kit/core';
import { isSameDay } from 'date-fns';
import { cn } from '../../lib/utils';

interface DroppableSlotProps {
    slotId: string;
    userId: string;
    time: Date;
    isOffHour?: boolean;
    children?: React.ReactNode;
}

export const DroppableSlot = ({ slotId, userId, time, isOffHour, children }: DroppableSlotProps) => {
    const { isOver, setNodeRef } = useDroppable({
        id: slotId,
        data: { userId, time }
    });
    const isTodayCol = isSameDay(time, new Date());

    return (
        <div 
            ref={setNodeRef}
            className={cn(
                "flex-1 min-w-[95px] h-full min-h-[64px] border-r border-border/40 last:border-0 transition-colors relative",
                isOver ? "bg-primary/10" : isTodayCol ? "bg-primary/[0.02] hover:bg-primary/[0.04]" : "hover:bg-slate-50/40",
                isOffHour && !isOver && "bg-slate-50/80 bg-[repeating-linear-gradient(45deg,transparent,transparent_10px,rgba(0,0,0,0.03)_10px,rgba(0,0,0,0.03)_20px)]",
            )}
        >
            {children}
        </div>
    );
};
