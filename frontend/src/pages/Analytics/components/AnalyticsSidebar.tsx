import { useState } from 'react';
import { 
    Search, 
    X, 
    TrendingUp, 
    Users, 
    Clock, 
    ShieldAlert, 
    Box, 
    Package, 
    BarChart, 
    Pin,
    Home
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../../lib/utils';
import { ALL_DASHBOARDS } from '../dashboards';

interface AnalyticsSidebarProps {
    isOpen: boolean;
    onClose: () => void;
    pinnedIds: string[];
    onTogglePin: (id: string) => void;
    activeTab: string;
    onSelectTab: (id: string) => void;
}

export const AnalyticsSidebar = ({
    isOpen,
    onClose,
    pinnedIds,
    onTogglePin,
    activeTab,
    onSelectTab
}: AnalyticsSidebarProps) => {
    const [search, setSearch] = useState('');

    const categories = [
        { name: 'General', icon: TrendingUp },
        { name: 'Work Orders', icon: BarChart },
        { name: 'Assets', icon: Box },
        { name: 'Parts', icon: Package },
        { name: 'Meters', icon: Clock },
        { name: 'Requests', icon: ShieldAlert },
        { name: 'Users', icon: Users },
        { name: 'Audit Trail', icon: Clock }
    ];

    const filteredDashboards = (ALL_DASHBOARDS || []).filter(d => 
        d.label.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 bg-slate-900/20 backdrop-blur-[2px] z-[500]"
                    />

                    {/* Sidebar Panel */}
                    <motion.div
                        initial={{ x: -320 }}
                        animate={{ x: 0 }}
                        exit={{ x: -320 }}
                        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                        className="fixed left-0 top-0 bottom-0 w-[300px] max-w-[85vw] bg-card border-r border-border shadow-xl z-[501] flex flex-col"
                        role="dialog"
                        aria-label="All dashboards"
                    >
                        {/* Header */}
                        <div className="h-12 px-4 border-b border-border flex items-center justify-between shrink-0">
                            <h2 className="text-[15px] font-semibold text-foreground">All dashboards</h2>
                            <button
                                onClick={onClose}
                                aria-label="Close"
                                className="w-8 h-8 -mr-1.5 flex items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Search */}
                        <div className="px-4 pt-3 pb-2 shrink-0">
                            <div className="relative">
                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                <input
                                    type="text"
                                    placeholder="Search dashboards"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className="w-full h-9 bg-card border border-border rounded-md pl-8 pr-3 text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/60"
                                />
                            </div>
                        </div>

                        {/* List */}
                        <div className="flex-1 overflow-y-auto custom-scrollbar px-2 pb-3">
                            {filteredDashboards.length === 0 && (
                                <p className="px-2.5 py-6 text-center text-[13px] text-muted-foreground">No dashboards match "{search}".</p>
                            )}
                            {(categories || []).map(cat => {
                                const catDashboards = (filteredDashboards || []).filter(d => d.category === cat.name);
                                if (catDashboards.length === 0) return null;

                                return (
                                    <div key={cat.name} className="pt-3">
                                        <div className="px-2.5 pb-1 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                                            <cat.icon className="w-3.5 h-3.5" />
                                            {cat.name}
                                        </div>
                                        <div className="space-y-px">
                                            {(catDashboards || []).map(d => {
                                                const isActive = activeTab === d.id;
                                                const isPinned = pinnedIds.includes(d.id);
                                                return (
                                                    <div
                                                        key={d.id}
                                                        data-testid={`dashboard-item-${d.id}`}
                                                        onClick={() => { onSelectTab(d.id); onClose(); }}
                                                        className={cn(
                                                            "group flex items-center justify-between gap-2 h-8 pl-2.5 pr-1 rounded-md cursor-pointer transition-colors",
                                                            isActive ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"
                                                        )}
                                                    >
                                                        <span className="text-[13px] font-medium truncate">{d.label}</span>
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); onTogglePin(d.id); }}
                                                            aria-label={isPinned ? `Unpin ${d.label}` : `Pin ${d.label}`}
                                                            title={isPinned ? 'Unpin from tabs' : 'Pin to tabs'}
                                                            className={cn(
                                                                "w-6 h-6 shrink-0 flex items-center justify-center rounded transition-all",
                                                                isPinned
                                                                    ? "text-primary"
                                                                    : "text-muted-foreground hover:text-primary opacity-0 group-hover:opacity-100 focus:opacity-100"
                                                            )}
                                                        >
                                                            <Pin className={cn("w-3.5 h-3.5", isPinned && "fill-current")} />
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Footer */}
                        <div className="px-2 py-2 border-t border-border shrink-0">
                            <button
                                onClick={() => { onSelectTab('Performance'); onClose(); }}
                                className="w-full h-8 flex items-center gap-2 px-2.5 rounded-md text-[13px] font-medium text-foreground hover:bg-muted transition-colors"
                            >
                                <Home className="w-4 h-4 text-muted-foreground" />
                                Analytics home
                            </button>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
};
