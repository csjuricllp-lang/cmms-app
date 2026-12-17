import { useState, useEffect, useRef } from 'react';
import { RefreshCw, Filter, PanelTop, Zap, ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';
import { DraggableCard } from './DraggableCard';
import { type WorkOrderSync } from '../../lib/db';
import { type User } from '../../hooks/useUsers';
import { getPriorityColors } from '../PriorityBadge';
import { type TagConfig } from './ConfigureTagsModal';
import { useSpecialTools, TOOL_STATUS_META } from '../../hooks/useSpecialTools';

interface UnscheduledSectionProps {
    unscheduledWOs: WorkOrderSync[];
    fetchNextPage: () => void;
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    showFilters: boolean;
    setShowFilters: (show: boolean) => void;
    
    // Sort & Filters
    woSortField: string;
    setWoSortField: (s: string) => void;
    woPriorityFilter: string;
    setWoPriorityFilter: (s: string) => void;
    woAssigneeFilter: string;
    setWoAssigneeFilter: (s: string) => void;
    woCategoryFilter: string;
    setWoCategoryFilter: (s: string) => void;
    woAssetFilter: string;
    setWoAssetFilter: (s: string) => void;
    woLocationFilter: string;
    setWoLocationFilter: (s: string) => void;
    woStatusFilter: string;
    setWoStatusFilter: (s: string) => void;
    woDueDateFilter: string;
    setWoDueDateFilter: (s: string) => void;
    woTeamFilter: string;
    setWoTeamFilter: (s: string) => void;
    
    assets: any[];
    categories: string[];
    locations: any[];
    teams: any[];
    users: User[];

    tagConfig: TagConfig[];
    onOpenTagsModal: () => void;
    isHidden: boolean;
    setIsHidden: (hidden: boolean) => void;
    onRefetch: () => void;
    onSelectWo: (wo: WorkOrderSync) => void;
    onEditWo: (wo: WorkOrderSync) => void;
}

const CARDS_PER_ROW = 4;

export const UnscheduledSection = ({
    unscheduledWOs = [],
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    woSortField,
    setWoSortField,
    woPriorityFilter,
    setWoPriorityFilter,
    woAssigneeFilter,
    setWoAssigneeFilter,
    woCategoryFilter,
    setWoCategoryFilter,
    woAssetFilter,
    setWoAssetFilter,
    woLocationFilter,
    setWoLocationFilter,
    woStatusFilter,
    setWoStatusFilter,
    woDueDateFilter,
    setWoDueDateFilter,
    woTeamFilter,
    setWoTeamFilter,
    assets,
    categories,
    locations,
    teams,
    users,
    tagConfig,
    onOpenTagsModal,
    isHidden,
    setIsHidden,
    onRefetch,
    onSelectWo,
    onEditWo
}: UnscheduledSectionProps) => {
    // Old local filter states were removed
    const safeWos = unscheduledWOs || [];
    const { tools: specialTools } = useSpecialTools();

    return (
        <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                    <h2 className="text-[16px] font-bold text-[#1E293B]">Unscheduled Work Orders</h2>
                    <span className="px-2 py-0.5 bg-violet-100 text-violet-700 rounded-md text-xs font-bold">{safeWos.length}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {/* Hide/Show Section Button - Orange */}
                    <button 
                        onClick={() => setIsHidden(!isHidden)}
                        className="px-3 py-1.5 bg-orange-50/50 border border-orange-200 rounded-xl text-xs font-bold text-orange-700 hover:bg-orange-100/60 flex items-center gap-1.5 transition-all active:scale-95 shadow-sm"
                    >
                        <Zap className={cn("w-3.5 h-3.5", isHidden ? "text-orange-600 fill-orange-600/20" : "text-orange-400")} />
                        {isHidden ? "Show Section" : "Hide Section"}
                    </button>
                </div>
            </div>

            {!isHidden && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
                    {safeWos.length === 0 ? (
                        <div className="col-span-4 py-8 text-center bg-card rounded-2xl border-2 border-dashed border-gray-100 text-gray-400 font-bold italic text-sm">
                            No unscheduled work orders found.
                        </div>
                    ) : (
                        safeWos.map((wo: WorkOrderSync) => {
                            const reqToolIds: string[] = Array.isArray((wo as any).customFields?.requiredToolIds)
                                ? (wo as any).customFields.requiredToolIds
                                : [];
                            const unavailableTools = specialTools
                                .filter(t => reqToolIds.includes(t.id) && TOOL_STATUS_META[t.status]?.isUnavailable)
                                .map(t => `${t.name} (${TOOL_STATUS_META[t.status].label})`);

                            return (
                                <DraggableCard 
                                    key={wo.id} 
                                    wo={wo} 
                                    onClick={() => onSelectWo(wo)} 
                                    onEdit={() => onEditWo(wo)}
                                    tagConfig={tagConfig}
                                    locationName={(locations || []).find((l: any) => l.id === wo.locationId)?.name}
                                    unavailableTools={unavailableTools}
                                />
                            );
                        })
                    )}
                </div>
            )}
            
            {hasNextPage && !isHidden && (
                <div className="mt-6 flex justify-center">
                    <button 
                        onClick={() => fetchNextPage()}
                        disabled={isFetchingNextPage}
                        className="px-6 py-2.5 bg-card border border-border text-muted-foreground font-bold text-[14px] rounded-xl hover:border-gray-300 hover:text-foreground/90 hover:bg-muted/50 transition-all active:scale-95 disabled:opacity-50"
                    >
                        {isFetchingNextPage ? 'Loading more...' : 'Load More Unscheduled'}
                    </button>
                </div>
            )}
        </section>
    );
};
