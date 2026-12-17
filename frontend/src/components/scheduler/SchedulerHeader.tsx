import { RotateCcw, Zap, Filter } from 'lucide-react';
import { cn } from '../../lib/utils';

interface SchedulerHeaderProps {
    onReload: () => void;
    onSmartSchedule: () => void;
    isOptimizing: boolean;
    onOpenSavedViews?: () => void;
    onOpenFilters?: () => void;
    hasActiveFilters?: boolean;
}

export const SchedulerHeader = ({ onReload, onSmartSchedule, isOptimizing, onOpenFilters, hasActiveFilters }: SchedulerHeaderProps) => {
    return (
        <header className="px-4 md:px-6 h-12 bg-card border-b border-border/60 flex items-center justify-between gap-3 sticky top-0 z-30 shrink-0">
            <h1 className="text-[18px] font-semibold text-primary tracking-tight whitespace-nowrap">Scheduler</h1>
            <div className="flex items-center gap-2">
                {onOpenFilters && (
                    <button 
                        onClick={onOpenFilters}
                        className={cn(
                            "flex items-center gap-1.5 px-3 py-1.5 border rounded-xl text-xs font-bold transition-all active:scale-95 shadow-2xs",
                            hasActiveFilters 
                                ? "bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-200" 
                                : "bg-card border-border text-foreground/80 hover:bg-muted/60"
                        )}
                    >
                        <Filter className="w-3.5 h-3.5" />
                        <span>Filters{hasActiveFilters ? ' (Active)' : ''}</span>
                    </button>
                )}
                {/* Refresh Button */}
                <button 
                    onClick={onReload} 
                    className="p-1.5 bg-card border border-border rounded-xl text-muted-foreground transition-all hover:bg-muted/60 hover:text-foreground active:scale-95 shadow-2xs" 
                    title="Refresh"
                >
                    <RotateCcw className="w-4 h-4" />
                </button>
                {/* Smart Schedule Button */}
                <button 
                    onClick={onSmartSchedule}
                    disabled={isOptimizing}
                    className={cn(
                        "flex items-center gap-1.5 px-3.5 py-1.5 bg-primary border border-primary text-white rounded-xl text-xs font-bold shadow-sm hover:bg-primary/90 transition-all active:scale-95",
                        isOptimizing && "opacity-80 cursor-wait"
                    )}
                >
                    <Zap className={cn("w-3.5 h-3.5 fill-current", isOptimizing && "animate-pulse")} />
                    {isOptimizing ? "Optimizing..." : "Smart Schedule"}
                </button>
            </div>
        </header>
    );
};
