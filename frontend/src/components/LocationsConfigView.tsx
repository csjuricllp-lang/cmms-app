import React, { useState, useMemo, useEffect } from 'react';
import { 
    Search,
    GitBranch, Building2, ChevronRight, ChevronDown, ArrowRight, Plus, 
    Link2, Unlink, Check, Loader2, Move, Layers, Box,
    RefreshCw, X, Info, CornerDownRight, MapPin, Eye,
    Columns, Network, CheckCircle2, AlertCircle, Pencil, Trash2, Edit2
} from 'lucide-react';
import { useLocations, useUpdateLocation, useCreateLocation } from '../hooks/useData';
import { toast } from 'react-hot-toast';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'framer-motion';

interface LocationsConfigViewProps {
    onOpenCreateModal: (parentId?: string) => void;
    onEditLocation: (loc: any) => void;
}

export interface TierConfig {
    id: string;
    level: number;
    title: string;
    subtitle: string;
}

const DEFAULT_TIERS: TierConfig[] = [
    { id: 'tier_1', level: 1, title: 'Factories / Main Sites', subtitle: 'Main Parent Units (Default Landing)' },
    { id: 'tier_2', level: 2, title: 'Buildings', subtitle: 'Inside Level 1' },
    { id: 'tier_3', level: 3, title: 'Department / Zone', subtitle: 'Inside Level 2' },
    { id: 'tier_4', level: 4, title: 'Sub-Units / Rooms', subtitle: 'Inside Level 3' }
];

export interface ColumnTheme {
    id: string;
    levelName: string;
    // Top colored stripe on column
    topStripe: string;
    // Column frame
    columnBorder: string;
    columnBg: string;
    // Header
    headerBg: string;
    headerBorder: string;
    headerIconPill: string;
    headerLevelPill: string;
    headerAddBtn: string;
    // Quick Add
    quickAddBox: string;
    quickAddInputFocus: string;
    quickAddBtn: string;
    // Card styling inside this grid
    cardBorder: string;
    cardBorderHover: string;
    cardBg: string;
    cardAccentBar: string;
    cardSelected: string;
    cardBadge: string;
    cardInsideText: string;
    cardInsideIcon: string;
    cardPullConnect: string;
    cardSelectedChevron: string;
    cardDragIcon: string;
    // Visual Tree node styling
    treeNodeBorder: string;
    treeNodeBg: string;
    treeNodeBadge: string;
    treeNodeConnectBtn: string;
    // Breadcrumb
    breadcrumbActive: string;
}

export const COLUMN_THEMES: ColumnTheme[] = [
    // Level 1: Main Parent Sites (Brand Crimson / Burgundy Red)
    {
        id: 'crimson',
        levelName: 'Level 1',
        topStripe: 'bg-rose-600',
        columnBorder: 'border-rose-200/90 dark:border-rose-900/50',
        columnBg: 'bg-rose-50/15 dark:bg-rose-950/10',
        headerBg: 'bg-rose-50/80 dark:bg-rose-950/40',
        headerBorder: 'border-rose-200/80 dark:border-rose-900/50',
        headerIconPill: 'bg-rose-600 text-white shadow-xs',
        headerLevelPill: 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800',
        headerAddBtn: 'text-rose-600 hover:bg-rose-100/70 dark:text-rose-300 dark:hover:bg-rose-900/50',
        quickAddBox: 'bg-rose-50/90 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-800',
        quickAddInputFocus: 'focus:border-rose-500 focus:ring-rose-500/20',
        quickAddBtn: 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs',
        cardBorder: 'border-rose-200/90 dark:border-rose-900/60',
        cardBorderHover: 'hover:border-rose-400 dark:hover:border-rose-500',
        cardBg: 'bg-rose-50/25 dark:bg-rose-950/20 hover:bg-rose-50/50 dark:hover:bg-rose-950/40',
        cardAccentBar: 'border-l-[3.5px] border-l-rose-600',
        cardSelected: 'border-2 border-rose-600 bg-rose-50/80 dark:bg-rose-950/60 ring-2 ring-rose-500/25 shadow-xs',
        cardBadge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800',
        cardInsideText: 'text-rose-700 dark:text-rose-300',
        cardInsideIcon: 'text-rose-600 dark:text-rose-400',
        cardPullConnect: 'text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300 font-bold',
        cardSelectedChevron: 'text-rose-600 dark:text-rose-400',
        cardDragIcon: 'group-hover:text-rose-600',
        treeNodeBorder: 'border-rose-300 dark:border-rose-800 bg-rose-50/30 dark:bg-rose-950/30',
        treeNodeBg: 'bg-rose-50/40 dark:bg-rose-950/30',
        treeNodeBadge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300 border border-rose-200',
        treeNodeConnectBtn: 'text-rose-600 hover:bg-rose-100/60 dark:text-rose-400 dark:hover:bg-rose-950',
        breadcrumbActive: 'text-rose-700 bg-rose-50 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
    },
    // Level 2: Buildings (Deep Violet / Indigo / Purple)
    {
        id: 'violet',
        levelName: 'Level 2',
        topStripe: 'bg-violet-600',
        columnBorder: 'border-violet-200/90 dark:border-violet-900/50',
        columnBg: 'bg-violet-50/15 dark:bg-violet-950/10',
        headerBg: 'bg-violet-50/80 dark:bg-violet-950/40',
        headerBorder: 'border-violet-200/80 dark:border-violet-900/50',
        headerIconPill: 'bg-violet-600 text-white shadow-xs',
        headerLevelPill: 'bg-violet-100 text-violet-700 dark:bg-violet-900/60 dark:text-violet-300 border border-violet-200 dark:border-violet-800',
        headerAddBtn: 'text-violet-600 hover:bg-violet-100/70 dark:text-violet-300 dark:hover:bg-violet-900/50',
        quickAddBox: 'bg-violet-50/90 dark:bg-violet-950/50 border-b border-violet-200 dark:border-violet-800',
        quickAddInputFocus: 'focus:border-violet-500 focus:ring-violet-500/20',
        quickAddBtn: 'bg-violet-600 hover:bg-violet-700 text-white shadow-xs',
        cardBorder: 'border-violet-200/90 dark:border-violet-900/60',
        cardBorderHover: 'hover:border-violet-400 dark:hover:border-violet-500',
        cardBg: 'bg-violet-50/25 dark:bg-violet-950/20 hover:bg-violet-50/50 dark:hover:bg-violet-950/40',
        cardAccentBar: 'border-l-[3.5px] border-l-violet-600',
        cardSelected: 'border-2 border-violet-600 bg-violet-50/80 dark:bg-violet-950/60 ring-2 ring-violet-500/25 shadow-xs',
        cardBadge: 'bg-violet-100 text-violet-700 dark:bg-violet-900/60 dark:text-violet-300 border border-violet-200/80 dark:border-violet-800',
        cardInsideText: 'text-violet-700 dark:text-violet-300',
        cardInsideIcon: 'text-violet-600 dark:text-violet-400',
        cardPullConnect: 'text-violet-600 hover:text-violet-800 dark:text-violet-400 dark:hover:text-violet-300 font-bold',
        cardSelectedChevron: 'text-violet-600 dark:text-violet-400',
        cardDragIcon: 'group-hover:text-violet-600',
        treeNodeBorder: 'border-violet-300 dark:border-violet-800 bg-violet-50/30 dark:bg-violet-950/30',
        treeNodeBg: 'bg-violet-50/40 dark:bg-violet-950/30',
        treeNodeBadge: 'bg-violet-100 text-violet-700 dark:bg-violet-900/60 dark:text-violet-300 border border-violet-200',
        treeNodeConnectBtn: 'text-violet-600 hover:bg-violet-100/60 dark:text-violet-400 dark:hover:bg-violet-950',
        breadcrumbActive: 'text-violet-700 bg-violet-50 border-violet-300 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800'
    },
    // Level 3: Department / Zone (Warm Amber)
    {
        id: 'amber',
        levelName: 'Level 3',
        topStripe: 'bg-amber-600',
        columnBorder: 'border-amber-200/90 dark:border-amber-900/50',
        columnBg: 'bg-amber-50/15 dark:bg-amber-950/10',
        headerBg: 'bg-amber-50/80 dark:bg-amber-950/40',
        headerBorder: 'border-amber-200/80 dark:border-amber-900/50',
        headerIconPill: 'bg-amber-600 text-white shadow-xs',
        headerLevelPill: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800',
        headerAddBtn: 'text-amber-700 hover:bg-amber-100/70 dark:text-amber-300 dark:hover:bg-amber-900/50',
        quickAddBox: 'bg-amber-50/90 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800',
        quickAddInputFocus: 'focus:border-amber-500 focus:ring-amber-500/20',
        quickAddBtn: 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs',
        cardBorder: 'border-amber-200/90 dark:border-amber-900/60',
        cardBorderHover: 'hover:border-amber-400 dark:hover:border-amber-500',
        cardBg: 'bg-amber-50/25 dark:bg-amber-950/20 hover:bg-amber-50/50 dark:hover:bg-amber-950/40',
        cardAccentBar: 'border-l-[3.5px] border-l-amber-600',
        cardSelected: 'border-2 border-amber-500 bg-amber-50/80 dark:bg-amber-950/60 ring-2 ring-amber-500/25 shadow-xs',
        cardBadge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800',
        cardInsideText: 'text-amber-800 dark:text-amber-300',
        cardInsideIcon: 'text-amber-600 dark:text-amber-400',
        cardPullConnect: 'text-amber-700 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-300 font-bold',
        cardSelectedChevron: 'text-amber-600 dark:text-amber-400',
        cardDragIcon: 'group-hover:text-amber-600',
        treeNodeBorder: 'border-amber-300 dark:border-amber-800 bg-amber-50/30 dark:bg-amber-950/30',
        treeNodeBg: 'bg-amber-50/40 dark:bg-amber-950/30',
        treeNodeBadge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300 border border-amber-200',
        treeNodeConnectBtn: 'text-amber-700 hover:bg-amber-100/60 dark:text-amber-400 dark:hover:bg-amber-950',
        breadcrumbActive: 'text-amber-800 bg-amber-50 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
    },
    // Level 4: Sub-Units / Rooms (Emerald Green)
    {
        id: 'emerald',
        levelName: 'Level 4',
        topStripe: 'bg-emerald-600',
        columnBorder: 'border-emerald-200/90 dark:border-emerald-900/50',
        columnBg: 'bg-emerald-50/15 dark:bg-emerald-950/10',
        headerBg: 'bg-emerald-50/80 dark:bg-emerald-950/40',
        headerBorder: 'border-emerald-200/80 dark:border-emerald-900/50',
        headerIconPill: 'bg-emerald-600 text-white shadow-xs',
        headerLevelPill: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800',
        headerAddBtn: 'text-emerald-700 hover:bg-emerald-100/70 dark:text-emerald-300 dark:hover:bg-emerald-900/50',
        quickAddBox: 'bg-emerald-50/90 dark:bg-emerald-950/50 border-b border-emerald-200 dark:border-emerald-800',
        quickAddInputFocus: 'focus:border-emerald-500 focus:ring-emerald-500/20',
        quickAddBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs',
        cardBorder: 'border-emerald-200/90 dark:border-emerald-900/60',
        cardBorderHover: 'hover:border-emerald-400 dark:hover:border-emerald-500',
        cardBg: 'bg-emerald-50/25 dark:bg-emerald-950/20 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/40',
        cardAccentBar: 'border-l-[3.5px] border-l-emerald-600',
        cardSelected: 'border-2 border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/60 ring-2 ring-emerald-500/25 shadow-xs',
        cardBadge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800',
        cardInsideText: 'text-emerald-800 dark:text-emerald-300',
        cardInsideIcon: 'text-emerald-600 dark:text-emerald-400',
        cardPullConnect: 'text-emerald-700 hover:text-emerald-900 dark:text-emerald-400 dark:hover:text-emerald-300 font-bold',
        cardSelectedChevron: 'text-emerald-600 dark:text-emerald-400',
        cardDragIcon: 'group-hover:text-emerald-600',
        treeNodeBorder: 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/30',
        treeNodeBg: 'bg-emerald-50/40 dark:bg-emerald-950/30',
        treeNodeBadge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 border border-emerald-200',
        treeNodeConnectBtn: 'text-emerald-700 hover:bg-emerald-100/60 dark:text-emerald-400 dark:hover:bg-emerald-950',
        breadcrumbActive: 'text-emerald-800 bg-emerald-50 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
    },
    // Level 5: Custom Tier 5 (Sapphire Blue)
    {
        id: 'blue',
        levelName: 'Level 5',
        topStripe: 'bg-blue-600',
        columnBorder: 'border-blue-200/80 dark:border-blue-900/40',
        columnBg: 'bg-blue-50/15 dark:bg-blue-950/10',
        headerBg: 'bg-blue-50/80 dark:bg-blue-950/40',
        headerBorder: 'border-blue-200/80 dark:border-blue-900/50',
        headerIconPill: 'bg-blue-600 text-white shadow-xs',
        headerLevelPill: 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800',
        headerAddBtn: 'text-blue-700 hover:bg-blue-100/70 dark:text-blue-300 dark:hover:bg-blue-900/50',
        quickAddBox: 'bg-blue-50/90 dark:bg-blue-950/50 border-b border-blue-200 dark:border-blue-800',
        quickAddInputFocus: 'focus:border-blue-500 focus:ring-blue-500/20',
        quickAddBtn: 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs',
        cardBorder: 'border-blue-200/90 dark:border-blue-900/50',
        cardBorderHover: 'hover:border-blue-400 dark:hover:border-blue-600',
        cardBg: 'bg-card hover:bg-blue-50/30 dark:hover:bg-blue-950/20',
        cardAccentBar: 'border-l-[3.5px] border-l-blue-600',
        cardSelected: 'border-blue-500 bg-blue-50/80 dark:bg-blue-950/60 ring-2 ring-blue-500/25',
        cardBadge: 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800',
        cardInsideText: 'text-blue-800 dark:text-blue-300',
        cardInsideIcon: 'text-blue-600 dark:text-blue-400',
        cardPullConnect: 'text-blue-700 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300',
        cardSelectedChevron: 'text-blue-600 dark:text-blue-400',
        cardDragIcon: 'group-hover:text-blue-600',
        treeNodeBorder: 'border-blue-300 dark:border-blue-800 bg-blue-50/30 dark:bg-blue-950/30',
        treeNodeBg: 'bg-blue-50/40 dark:bg-blue-950/30',
        treeNodeBadge: 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300 border border-blue-200',
        treeNodeConnectBtn: 'text-blue-700 hover:bg-blue-100/60 dark:text-blue-400 dark:hover:bg-blue-950',
        breadcrumbActive: 'text-blue-800 bg-blue-50 border-blue-300 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800'
    },
    // Level 6: Custom Tier 6 (Teal / Cyan)
    {
        id: 'teal',
        levelName: 'Level 6',
        topStripe: 'bg-teal-600',
        columnBorder: 'border-teal-200/80 dark:border-teal-900/40',
        columnBg: 'bg-teal-50/15 dark:bg-teal-950/10',
        headerBg: 'bg-teal-50/80 dark:bg-teal-950/40',
        headerBorder: 'border-teal-200/80 dark:border-teal-900/50',
        headerIconPill: 'bg-teal-600 text-white shadow-xs',
        headerLevelPill: 'bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-300 border border-teal-200 dark:border-teal-800',
        headerAddBtn: 'text-teal-700 hover:bg-teal-100/70 dark:text-teal-300 dark:hover:bg-teal-900/50',
        quickAddBox: 'bg-teal-50/90 dark:bg-teal-950/50 border-b border-teal-200 dark:border-teal-800',
        quickAddInputFocus: 'focus:border-teal-500 focus:ring-teal-500/20',
        quickAddBtn: 'bg-teal-600 hover:bg-teal-700 text-white shadow-xs',
        cardBorder: 'border-teal-200/90 dark:border-teal-900/50',
        cardBorderHover: 'hover:border-teal-400 dark:hover:border-teal-600',
        cardBg: 'bg-card hover:bg-teal-50/30 dark:hover:bg-teal-950/20',
        cardAccentBar: 'border-l-[3.5px] border-l-teal-600',
        cardSelected: 'border-teal-500 bg-teal-50/80 dark:bg-teal-950/60 ring-2 ring-teal-500/25',
        cardBadge: 'bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800',
        cardInsideText: 'text-teal-800 dark:text-teal-300',
        cardInsideIcon: 'text-teal-600 dark:text-teal-400',
        cardPullConnect: 'text-teal-700 hover:text-teal-900 dark:text-teal-400 dark:hover:text-teal-300',
        cardSelectedChevron: 'text-teal-600 dark:text-teal-400',
        cardDragIcon: 'group-hover:text-teal-600',
        treeNodeBorder: 'border-teal-300 dark:border-teal-800 bg-teal-50/30 dark:bg-teal-950/30',
        treeNodeBg: 'bg-teal-50/40 dark:bg-teal-950/30',
        treeNodeBadge: 'bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-300 border border-teal-200',
        treeNodeConnectBtn: 'text-teal-700 hover:bg-teal-100/60 dark:text-teal-400 dark:hover:bg-teal-950',
        breadcrumbActive: 'text-teal-800 bg-teal-50 border-teal-300 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800'
    },
    // Level 7: Custom Tier 7 (Indigo)
    {
        id: 'indigo',
        levelName: 'Level 7',
        topStripe: 'bg-indigo-600',
        columnBorder: 'border-indigo-200/80 dark:border-indigo-900/40',
        columnBg: 'bg-indigo-50/15 dark:bg-indigo-950/10',
        headerBg: 'bg-indigo-50/80 dark:bg-indigo-950/40',
        headerBorder: 'border-indigo-200/80 dark:border-indigo-900/50',
        headerIconPill: 'bg-indigo-600 text-white shadow-xs',
        headerLevelPill: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800',
        headerAddBtn: 'text-indigo-600 hover:bg-indigo-100/70 dark:text-indigo-300 dark:hover:bg-indigo-900/50',
        quickAddBox: 'bg-indigo-50/90 dark:bg-indigo-950/50 border-b border-indigo-200 dark:border-indigo-800',
        quickAddInputFocus: 'focus:border-indigo-500 focus:ring-indigo-500/20',
        quickAddBtn: 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs',
        cardBorder: 'border-indigo-200/90 dark:border-indigo-900/50',
        cardBorderHover: 'hover:border-indigo-400 dark:hover:border-indigo-600',
        cardBg: 'bg-card hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20',
        cardAccentBar: 'border-l-[3.5px] border-l-indigo-600',
        cardSelected: 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/60 ring-2 ring-indigo-500/25',
        cardBadge: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800',
        cardInsideText: 'text-indigo-700 dark:text-indigo-300',
        cardInsideIcon: 'text-indigo-600 dark:text-indigo-400',
        cardPullConnect: 'text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300',
        cardSelectedChevron: 'text-indigo-600 dark:text-indigo-400',
        cardDragIcon: 'group-hover:text-indigo-600',
        treeNodeBorder: 'border-indigo-300 dark:border-indigo-800 bg-indigo-50/30 dark:bg-indigo-950/30',
        treeNodeBg: 'bg-indigo-50/40 dark:bg-indigo-950/30',
        treeNodeBadge: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300 border border-indigo-200',
        treeNodeConnectBtn: 'text-indigo-600 hover:bg-indigo-100/60 dark:text-indigo-400 dark:hover:bg-indigo-950',
        breadcrumbActive: 'text-indigo-700 bg-indigo-50 border-indigo-300 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800'
    }
];

export const getColumnTheme = (levelIndex: number): ColumnTheme => {
    return COLUMN_THEMES[levelIndex % COLUMN_THEMES.length];
};

export const LocationsConfigView: React.FC<LocationsConfigViewProps> = ({ 
    onOpenCreateModal, 
    onEditLocation 
}) => {
    const { data: locationsRes, isLoading, refetch } = useLocations();
    const updateLocation = useUpdateLocation();
    const createLocation = useCreateLocation();

    // Mode: 'columns' (spreadsheet cascade matching user sketch) or 'tree' (visual org-chart tree)
    const [viewMode, setViewMode] = useState<'columns' | 'tree'>('columns');
    const [searchQuery, setSearchQuery] = useState('');
    const [collapsedTreeIds, setCollapsedTreeIds] = useState<Set<string>>(new Set());

    // Dynamic Customizable Tier Levels
    const [tiers, setTiers] = useState<TierConfig[]>(() => {
        try {
            const saved = localStorage.getItem('cmms_location_tiers');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length >= 2) return parsed;
            }
        } catch (e) {}
        return DEFAULT_TIERS;
    });

    const saveTiers = (newTiers: TierConfig[]) => {
        setTiers(newTiers);
        try {
            localStorage.setItem('cmms_location_tiers', JSON.stringify(newTiers));
        } catch (e) {}
    };

    // State for renaming tier titles
    const [editingTierIndex, setEditingTierIndex] = useState<number | null>(null);
    const [editingTierTitle, setEditingTierTitle] = useState('');

    const handleStartEditTier = (index: number, currentTitle: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setEditingTierIndex(index);
        setEditingTierTitle(currentTitle);
    };

    const handleSaveTierTitle = (index: number) => {
        const trimmed = editingTierTitle.trim();
        if (!trimmed) {
            toast.error("Unit level name cannot be empty");
            return;
        }
        const updated = tiers.map((t, i) => i === index ? { ...t, title: trimmed } : t);
        saveTiers(updated);
        setEditingTierIndex(null);
        toast.success(`Unit Level ${index + 1} renamed to "${trimmed}"`);
    };

    // Adding more unit levels
    const handleAddMoreUnits = () => {
        const nextLevel = tiers.length + 1;
        const newTier: TierConfig = {
            id: `tier_${nextLevel}_${Date.now()}`,
            level: nextLevel,
            title: `Unit Level ${nextLevel}`,
            subtitle: `Inside Level ${nextLevel - 1}`
        };
        const updated = [...tiers, newTier];
        saveTiers(updated);
        toast.success(`Added Unit Level ${nextLevel}! You can click the pencil icon to rename it.`);
    };

    // Removing a custom unit level (if > 2)
    const handleRemoveCustomTier = (index: number) => {
        if (tiers.length <= 2) {
            toast.error("At least 2 unit levels are required");
            return;
        }
        const updated = tiers.filter((_, i) => i !== index).map((t, idx) => ({
            ...t,
            level: idx + 1,
            subtitle: idx === 0 ? 'Main Parent Units (Default Landing)' : `Inside Level ${idx}`
        }));
        saveTiers(updated);
        toast.success("Unit level removed");
    };

    // Reset tiers to default
    const handleResetTiers = () => {
        saveTiers(DEFAULT_TIERS);
        toast.success("Reset unit levels to default");
    };

    // Selected hierarchy path array [level1Id, level2Id, level3Id, ...]
    const [selectedPathIds, setSelectedPathIds] = useState<(string | null)[]>([]);

    // Drag and Drop state
    const [draggedLocationId, setDraggedLocationId] = useState<string | null>(null);
    const [dragOverTargetId, setDragOverTargetId] = useState<string | null>(null);

    // Pull & Connect mode state (click-to-link)
    const [linkingSourceId, setLinkingSourceId] = useState<string | null>(null);

    // Unassign Confirmation Modal state
    const [unassignTargetLoc, setUnassignTargetLoc] = useState<any | null>(null);

    // Inline quick creation state per column
    const [quickAddColumn, setQuickAddColumn] = useState<number | null>(null);
    const [quickAddName, setQuickAddName] = useState('');
    const [isSavingQuick, setIsSavingQuick] = useState(false);

    // In-place Location Card Renaming state
    const [editingLocationId, setEditingLocationId] = useState<string | null>(null);
    const [editingLocationName, setEditingLocationName] = useState('');
    const [isSavingLocationName, setIsSavingLocationName] = useState(false);

    const handleStartRenameLocation = (loc: any, e: React.MouseEvent) => {
        e.stopPropagation();
        setEditingLocationId(loc.id);
        setEditingLocationName(loc.name);
    };

    const handleSaveRenameLocation = async (locId: string, e?: React.MouseEvent | React.KeyboardEvent) => {
        if (e) e.stopPropagation();
        const trimmed = editingLocationName.trim();
        if (!trimmed) {
            toast.error("Location name cannot be empty");
            return;
        }
        setIsSavingLocationName(true);
        try {
            await updateLocation.mutateAsync({
                id: locId,
                data: { name: trimmed }
            });
            toast.success(`Renamed to "${trimmed}"`);
            setEditingLocationId(null);
            refetch();
        } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to rename location");
        } finally {
            setIsSavingLocationName(false);
        }
    };

    const locations = useMemo(() => {
        return Array.isArray(locationsRes) ? locationsRes : (locationsRes?.items || []);
    }, [locationsRes]);

    // Map for fast lookups
    const locationMap = useMemo(() => {
        const map = new Map<string, any>();
        locations.forEach((l: any) => map.set(l.id, l));
        return map;
    }, [locations]);

    // Parent -> Children map
    const childrenMap = useMemo(() => {
        const map = new Map<string, any[]>();
        locations.forEach((l: any) => {
            const pid = l.parentId || '__ROOT__';
            const list = map.get(pid) || [];
            list.push(l);
            map.set(pid, list);
        });
        return map;
    }, [locations]);

    // Helper: Find all descendant IDs of a location (to prevent circular drag/link)
    const getDescendantIds = (locationId: string): Set<string> => {
        const descendants = new Set<string>();
        const queue = [locationId];
        while (queue.length > 0) {
            const current = queue.shift()!;
            const children = childrenMap.get(current) || [];
            for (const child of children) {
                if (!descendants.has(child.id)) {
                    descendants.add(child.id);
                    queue.push(child.id);
                }
            }
        }
        return descendants;
    };

    // Helper: Check if location or any of its descendants matches search query
    const matchesSearch = (locId: string, query: string): boolean => {
        if (!query.trim()) return true;
        const q = query.toLowerCase().trim();
        const loc = locationMap.get(locId);
        if (loc?.name?.toLowerCase().includes(q) || loc?.address?.toLowerCase().includes(q)) {
            return true;
        }
        const descendants = getDescendantIds(locId);
        for (const descId of descendants) {
            const desc = locationMap.get(descId);
            if (desc?.name?.toLowerCase().includes(q) || desc?.address?.toLowerCase().includes(q)) {
                return true;
            }
        }
        return false;
    };

    // Level 1: Top-Level Main Parent Locations / Factories (no parent)
    const topLevelFactories = useMemo(() => {
        return (childrenMap.get('__ROOT__') || []).filter((l: any) => 
            matchesSearch(l.id, searchQuery)
        );
    }, [childrenMap, searchQuery, locationMap]);

    // When search query is entered, auto-select path to first matching location so it is instantly revealed
    useEffect(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return;

        const match = locations.find((l: any) => l.name?.toLowerCase().includes(q) || l.address?.toLowerCase().includes(q));
        if (match) {
            const path: string[] = [];
            let curr: any = match;
            while (curr) {
                path.unshift(curr.id);
                curr = curr.parentId ? locationMap.get(curr.parentId) : null;
            }
            setSelectedPathIds(prev => {
                const next = [...prev];
                for (let i = 0; i < tiers.length; i++) {
                    next[i] = path[i] || null;
                }
                return next;
            });
        }
    }, [searchQuery, locations, locationMap, tiers.length]);

    // Auto-maintain selectedPathIds for all tiers
    useEffect(() => {
        setSelectedPathIds(prev => {
            const next = [...prev];
            // Ensure array has enough slots for all tiers
            while (next.length < tiers.length) next.push(null);

            // Auto-select first root factory if none selected
            if (!next[0] && topLevelFactories.length > 0) {
                next[0] = topLevelFactories[0].id;
            }

            // For subsequent levels, ensure valid selection
            for (let i = 1; i < tiers.length; i++) {
                const parentId = next[i - 1];
                if (!parentId) {
                    next[i] = null;
                } else {
                    const children = childrenMap.get(parentId) || [];
                    if (children.length > 0 && (!next[i] || !children.some(c => c.id === next[i]))) {
                        next[i] = children[0].id;
                    } else if (children.length === 0) {
                        next[i] = null;
                    }
                }
            }

            const sliced = next.slice(0, tiers.length);
            const isDifferent = sliced.length !== prev.length || sliced.some((val, idx) => val !== prev[idx]);
            return isDifferent ? sliced : prev;
        });
    }, [tiers.length, topLevelFactories, childrenMap]);

    // Select location handler
    const handleSelectLocation = (tierIndex: number, locId: string) => {
        setSelectedPathIds(prev => {
            const next = [...prev];
            next[tierIndex] = locId;
            // Clear deeper selections
            for (let i = tierIndex + 1; i < next.length; i++) {
                next[i] = null;
            }
            return next;
        });
    };

    // Execute Re-parenting Connection
    const executeConnect = async (childId: string, parentId: string | null) => {
        if (childId === parentId) {
            toast.error("A location cannot be connected to itself");
            return;
        }

        if (parentId) {
            const descendants = getDescendantIds(childId);
            if (descendants.has(parentId)) {
                toast.error("Circular connection rejected: cannot connect a parent into its own child location");
                return;
            }
        }

        const childName = locationMap.get(childId)?.name || 'Location';
        const parentName = parentId ? locationMap.get(parentId)?.name : 'Main Parent Location';

        try {
            await updateLocation.mutateAsync({
                id: childId,
                data: { parentId: parentId || null }
            });
            if (parentId === null) {
                toast.success(`Unassigned "${childName}" from parent location!`);
            } else {
                toast.success(`Connected "${childName}" under "${parentName}"!`);
            }
            setLinkingSourceId(null);
            setDraggedLocationId(null);
            setDragOverTargetId(null);

            // Clean up selected path if unassigned or changed to prevent dangling cascade selections
            setSelectedPathIds(prev => {
                const idx = prev.indexOf(childId);
                if (idx >= 0) {
                    const next = [...prev];
                    for (let i = idx; i < next.length; i++) {
                        next[i] = null;
                    }
                    return next;
                }
                return prev;
            });

            refetch();
        } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to update connection");
        }
    };

    // Drag Handlers
    const handleDragStart = (e: React.DragEvent, locationId: string) => {
        e.dataTransfer.setData('text/plain', locationId);
        e.dataTransfer.effectAllowed = 'move';
        setDraggedLocationId(locationId);
    };

    const handleDragOver = (e: React.DragEvent, targetId: string | '__ROOT__') => {
        e.preventDefault();
        e.stopPropagation();
        if (draggedLocationId && draggedLocationId !== targetId) {
            setDragOverTargetId(targetId);
        }
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        setDragOverTargetId(null);
    };

    const handleDrop = (e: React.DragEvent, targetParentId: string | null) => {
        e.preventDefault();
        e.stopPropagation();
        const droppedId = e.dataTransfer.getData('text/plain') || draggedLocationId;
        if (!droppedId) return;

        executeConnect(droppedId, targetParentId);
    };

    // Quick Add in Column
    const handleQuickAdd = async (tierIndex: number, parentId: string | null) => {
        const name = quickAddName.trim();
        if (!name) {
            toast.error("Please enter a location name");
            return;
        }
        setIsSavingQuick(true);
        try {
            await createLocation.mutateAsync({
                name,
                parentId: parentId || undefined,
                type: tierIndex === 0 ? 'SITE' : tierIndex === 1 ? 'BUILDING' : 'ROOM'
            });
            toast.success(`Created "${name}"`);
            setQuickAddName('');
            setQuickAddColumn(null);
            refetch();
        } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to create location");
        } finally {
            setIsSavingQuick(false);
        }
    };

    const linkingSource = linkingSourceId ? locationMap.get(linkingSourceId) : null;

    if (isLoading) {
        return (
            <div className="flex-1 flex items-center justify-center p-12">
                <Loader2 className="w-8 h-8 text-primary animate-spin" />
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col bg-slate-50/60 dark:bg-background overflow-hidden font-outfit select-none">
            {/* Top Toolbar */}
            <div className="bg-card border-b border-border px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-2xs">
                <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center bg-muted/60 p-0.5 rounded-lg border border-border/80">
                        <button
                            onClick={() => setViewMode('columns')}
                            className={cn(
                                "flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all whitespace-nowrap",
                                viewMode === 'columns' 
                                    ? "bg-card text-foreground shadow-2xs border border-border" 
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <Columns className="w-3 h-3 text-primary" />
                            <span>Cascade Columns</span>
                        </button>
                        <button
                            onClick={() => setViewMode('tree')}
                            className={cn(
                                "flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all whitespace-nowrap",
                                viewMode === 'tree' 
                                    ? "bg-card text-foreground shadow-2xs border border-border" 
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <Network className="w-3 h-3 text-indigo-500" />
                            <span>Visual Tree</span>
                        </button>
                    </div>

                    {/* Button to add more units / tier levels */}
                    <button
                        onClick={handleAddMoreUnits}
                        className="flex items-center gap-1 h-7 px-2.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/25 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap"
                        title="Add an additional unit level/tier to the hierarchy"
                    >
                        <Plus className="w-3 h-3" />
                        <span>Add More Units (Level {tiers.length + 1})</span>
                    </button>

                    {tiers.length > 4 && (
                        <button
                            onClick={handleResetTiers}
                            className="text-[11px] text-muted-foreground hover:text-foreground underline font-semibold whitespace-nowrap"
                            title="Reset unit tier names to default"
                        >
                            Reset Tiers
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    {/* Unparent / Top-Level Drop Target */}
                    <div
                        onDragOver={(e) => handleDragOver(e, '__ROOT__')}
                        onDragLeave={handleDragLeave}
                        onDrop={(e) => handleDrop(e, null)}
                        className={cn(
                            "h-7 px-2.5 border border-dashed rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-default whitespace-nowrap",
                            dragOverTargetId === '__ROOT__'
                                ? "bg-amber-500/15 border-amber-500 text-amber-600 scale-105 shadow-sm ring-2 ring-amber-500/20"
                                : "bg-card border-border text-muted-foreground hover:border-amber-500/60 hover:text-foreground hover:bg-amber-50/20 dark:hover:bg-amber-950/20"
                        )}
                        title="Drag any child location card here to unassign it from its parent and make it a top-level location (Level 1)"
                    >
                        <Unlink className="w-3 h-3 text-amber-500 shrink-0" />
                        <span>Drop to Unassign</span>
                    </div>

                    <div className="relative flex items-center">
                        <Search className="w-3 h-3 text-muted-foreground absolute left-2.5 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Search locations..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="h-7 pl-7 pr-6 bg-card border border-border rounded-lg text-[11px] w-44 focus:outline-none focus:ring-1 focus:ring-primary placeholder:text-muted-foreground/70"
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className="absolute right-2 p-0.5 text-muted-foreground hover:text-foreground rounded cursor-pointer"
                                title="Clear search"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Active Link / Pull & Connect Notification Banner */}
            <AnimatePresence>
                {linkingSourceId && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="bg-primary/10 border-b border-primary/30 px-6 py-2.5 flex items-center justify-between overflow-hidden shrink-0"
                    >
                        <div className="flex items-center gap-3">
                            <div className="w-2.5 h-2.5 rounded-full bg-primary animate-ping" />
                            <span className="text-[13px] font-bold text-foreground">
                                Pull & Connect Active: Select any target location below to make <span className="text-primary underline font-black">{linkingSource?.name}</span> its child.
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => executeConnect(linkingSourceId, null)}
                                className="px-3 py-1 bg-card hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/40 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1.5"
                                title="Unassign this location from its parent and move to Level 1"
                            >
                                <Unlink className="w-3.5 h-3.5" />
                                Unassign from Parent
                            </button>
                            <button
                                onClick={() => setLinkingSourceId(null)}
                                className="px-3 py-1 bg-primary text-white rounded-lg text-[11px] font-bold hover:bg-primary/90 transition-colors"
                            >
                                Cancel
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* View 1: DYNAMIC CASCADE COLUMNS */}
            {viewMode === 'columns' && (
                <div className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden p-3 flex gap-1.5 items-stretch custom-scrollbar">
                    {tiers.map((tier, tierIndex) => {
                        const isRootTier = tierIndex === 0;
                        const parentId = isRootTier ? null : selectedPathIds[tierIndex - 1];
                        const parentLoc = parentId ? locationMap.get(parentId) : null;

                        // Items for this column
                        const items = isRootTier
                            ? topLevelFactories
                            : (parentId ? (childrenMap.get(parentId) || []).filter((l: any) => 
                                matchesSearch(l.id, searchQuery)
                            ) : []);

                        const selectedId = selectedPathIds[tierIndex];
                        const targetDropId = isRootTier ? '__ROOT__' : parentId;

                        const theme = getColumnTheme(tierIndex);

                        return (
                            <React.Fragment key={tier.id}>
                                {/* Visual Connector between columns */}
                                {tierIndex > 0 && (
                                    <div className="flex flex-col items-center justify-center shrink-0 text-muted-foreground/40">
                                        <div className="w-5 h-5 rounded-full bg-card border border-border shadow-2xs flex items-center justify-center text-muted-foreground">
                                            <ChevronRight className="w-3 h-3" />
                                        </div>
                                    </div>
                                )}

                                {/* Column Container with Distinct Uniform Color Theme */}
                                <div 
                                    onDragOver={(e) => targetDropId && handleDragOver(e, targetDropId)}
                                    onDragLeave={handleDragLeave}
                                    onDrop={(e) => targetDropId && handleDrop(e, isRootTier ? null : targetDropId)}
                                    className={cn(
                                        "flex-1 basis-0 min-w-[190px] max-w-[360px] flex flex-col min-h-0 bg-card border rounded-2xl shadow-xs transition-all overflow-hidden",
                                        theme.columnBorder,
                                        theme.columnBg,
                                        dragOverTargetId === targetDropId ? "border-emerald-500 ring-2 ring-emerald-500/30 shadow-md" : ""
                                    )}
                                >
                                    {/* Top colored accent stripe */}
                                    <div className={cn("h-1.5 w-full shrink-0", theme.topStripe)} />

                                    {/* Column Header */}
                                    <div className={cn("p-3.5 border-b flex items-center justify-between gap-2 shrink-0 transition-colors", theme.headerBg, theme.headerBorder)}>
                                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                            <div className={cn("p-2 rounded-xl shrink-0 transition-transform shadow-xs", theme.headerIconPill)}>
                                                {tierIndex === 0 ? <Building2 className="w-4 h-4 text-white" /> :
                                                 tierIndex === 1 ? <Layers className="w-4 h-4 text-white" /> :
                                                 tierIndex === 2 ? <Box className="w-4 h-4 text-white" /> :
                                                 <CornerDownRight className="w-4 h-4 text-white" />}
                                            </div>

                                            {/* Editable Unit/Tier Name */}
                                            <div className="min-w-0 flex-1">
                                                {editingTierIndex === tierIndex ? (
                                                    <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                                        <input
                                                            type="text"
                                                            value={editingTierTitle}
                                                            onChange={e => setEditingTierTitle(e.target.value)}
                                                            onKeyDown={e => {
                                                                if (e.key === 'Enter') handleSaveTierTitle(tierIndex);
                                                                if (e.key === 'Escape') setEditingTierIndex(null);
                                                            }}
                                                            className="w-full h-7 px-1.5 bg-card border border-primary rounded text-[12px] font-bold focus:outline-none"
                                                            autoFocus
                                                        />
                                                        <button 
                                                            onClick={() => handleSaveTierTitle(tierIndex)} 
                                                            className="p-1 text-emerald-600 hover:bg-emerald-500/10 rounded"
                                                            title="Save tier name"
                                                        >
                                                            <Check className="w-3 h-3" />
                                                        </button>
                                                        <button 
                                                            onClick={() => setEditingTierIndex(null)} 
                                                            className="p-1 text-slate-400 hover:bg-slate-100 rounded"
                                                            title="Cancel"
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="flex items-center gap-1 group/th">
                                                        <h3 className="text-[13px] font-black text-foreground truncate" title={tier.title}>
                                                            {tier.title}
                                                        </h3>
                                                        <button
                                                            onClick={(e) => handleStartEditTier(tierIndex, tier.title, e)}
                                                            className="opacity-0 group-hover/th:opacity-100 p-0.5 hover:bg-muted text-muted-foreground hover:text-primary rounded transition-all shrink-0"
                                                            title="Edit unit/tier name"
                                                        >
                                                            <Pencil className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                )}

                                                <div className="flex items-center gap-1.5 mt-0.5">
                                                    <span className={cn("text-[9px] font-extrabold px-1.5 py-0.2 rounded uppercase tracking-wider shrink-0", theme.headerLevelPill)}>
                                                        Level {tierIndex + 1}
                                                    </span>
                                                    <span className="text-[10px] text-muted-foreground font-semibold truncate">
                                                        {isRootTier ? 'Main Parent (Default)' : (parentLoc ? `in ${parentLoc.name}` : '')} • {items.length} units
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1 shrink-0">
                                            {(isRootTier || parentId) && (
                                                <button
                                                    onClick={() => setQuickAddColumn(quickAddColumn === tierIndex ? null : tierIndex)}
                                                    className={cn("p-1.5 rounded-lg transition-colors font-bold", theme.headerAddBtn)}
                                                    title={`Add unit to ${tier.title}`}
                                                >
                                                    <Plus className="w-4 h-4" />
                                                </button>
                                            )}

                                            {/* Allow removing custom tier if > 4 */}
                                            {tierIndex >= 4 && (
                                                <button
                                                    onClick={() => handleRemoveCustomTier(tierIndex)}
                                                    className="p-1.5 hover:bg-red-50 text-muted-foreground hover:text-red-500 rounded-lg transition-colors"
                                                    title="Remove this custom unit level"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Inline Quick Add */}
                                    {quickAddColumn === tierIndex && (isRootTier || parentId) && (
                                        <div className={cn("p-3 space-y-2", theme.quickAddBox)}>
                                            <input
                                                type="text"
                                                placeholder={`Enter ${tier.title.toLowerCase()} name...`}
                                                value={quickAddName}
                                                onChange={(e) => setQuickAddName(e.target.value)}
                                                onKeyDown={(e) => { if (e.key === 'Enter') handleQuickAdd(tierIndex, parentId); }}
                                                className={cn("w-full h-8 px-2.5 bg-card border border-border rounded-md text-[12px] focus:outline-none focus:ring-1", theme.quickAddInputFocus)}
                                                autoFocus
                                            />
                                            <div className="flex justify-end gap-1.5">
                                                <button
                                                    onClick={() => setQuickAddColumn(null)}
                                                    className="px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    disabled={isSavingQuick}
                                                    onClick={() => handleQuickAdd(tierIndex, parentId)}
                                                    className={cn("px-2.5 py-1 text-[11px] font-bold rounded-md flex items-center gap-1 transition-all", theme.quickAddBtn)}
                                                >
                                                    {isSavingQuick && <Loader2 className="w-3 h-3 animate-spin" />}
                                                    Add Unit
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* Cards List */}
                                    <div className="flex-1 overflow-y-auto p-3 space-y-2.5 custom-scrollbar">
                                        {!isRootTier && !parentId ? (
                                            <p className="text-[12px] text-muted-foreground text-center py-8 italic">
                                                Select an item in column {tierIndex} to view its {tier.title.toLowerCase()}.
                                            </p>
                                        ) : items.length === 0 ? (
                                            <div className="text-center py-8 space-y-2">
                                                <p className="text-[12px] text-muted-foreground italic">
                                                    {isRootTier 
                                                        ? 'No main parent locations yet. Click "+" or create one in the main tab.'
                                                        : `No units configured under ${parentLoc?.name || 'parent'}.`}
                                                </p>
                                                <p className={cn("text-[11px] font-bold", theme.cardPullConnect)}>
                                                    Drag any location here or click "+" to add.
                                                </p>
                                            </div>
                                        ) : (
                                            items.map((loc: any) => {
                                                const isSelected = selectedId === loc.id;
                                                const childCount = (childrenMap.get(loc.id) || []).length;
                                                const isDragTarget = dragOverTargetId === loc.id;
                                                const isLinkingSource = linkingSourceId === loc.id;
                                                const isEditingThisLoc = editingLocationId === loc.id;

                                                return (
                                                    <div
                                                        key={loc.id}
                                                        draggable={!isEditingThisLoc}
                                                        onDragStart={(e) => handleDragStart(e, loc.id)}
                                                        onDragOver={(e) => handleDragOver(e, loc.id)}
                                                        onDragLeave={handleDragLeave}
                                                        onDrop={(e) => handleDrop(e, loc.id)}
                                                        onClick={() => {
                                                            if (linkingSourceId && linkingSourceId !== loc.id) {
                                                                executeConnect(linkingSourceId, loc.id);
                                                            } else {
                                                                handleSelectLocation(tierIndex, loc.id);
                                                            }
                                                        }}
                                                        className={cn(
                                                            "p-2.5 rounded-xl border transition-all cursor-pointer relative group",
                                                            theme.cardAccentBar,
                                                            isSelected 
                                                                ? theme.cardSelected 
                                                                : cn(theme.cardBorder, theme.cardBg, theme.cardBorderHover, "shadow-2xs"),
                                                            isDragTarget && "border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/30 scale-102",
                                                            isLinkingSource && "ring-2 ring-primary animate-pulse bg-primary/20",
                                                            linkingSourceId && linkingSourceId !== loc.id && "hover:border-emerald-500 hover:bg-emerald-50/50"
                                                        )}
                                                    >
                                                        {/* Card Header & Inline Rename */}
                                                        <div className="flex items-start justify-between gap-1.5">
                                                            {isEditingThisLoc ? (
                                                                <div className="flex items-center gap-1.5 flex-1" onClick={e => e.stopPropagation()}>
                                                                    <input
                                                                        type="text"
                                                                        value={editingLocationName}
                                                                        onChange={e => setEditingLocationName(e.target.value)}
                                                                        onKeyDown={e => {
                                                                            if (e.key === 'Enter') handleSaveRenameLocation(loc.id, e);
                                                                            if (e.key === 'Escape') setEditingLocationId(null);
                                                                        }}
                                                                        className="flex-1 h-7 px-2 bg-card border border-primary rounded text-[12px] font-bold focus:outline-none"
                                                                        autoFocus
                                                                    />
                                                                    <button
                                                                        disabled={isSavingLocationName}
                                                                        onClick={e => handleSaveRenameLocation(loc.id, e)}
                                                                        className="p-1 hover:bg-emerald-500/10 text-emerald-600 rounded"
                                                                        title="Save name"
                                                                    >
                                                                        {isSavingLocationName ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                                                    </button>
                                                                    <button
                                                                        onClick={e => { e.stopPropagation(); setEditingLocationId(null); }}
                                                                        className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 text-muted-foreground rounded"
                                                                        title="Cancel"
                                                                    >
                                                                        <X className="w-3.5 h-3.5" />
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <div className="flex items-center gap-1 flex-1 min-w-0">
                                                                    <Move className={cn("w-3 h-3 text-muted-foreground/40 transition-colors shrink-0 cursor-grab", theme.cardDragIcon)} />
                                                                    <span className="text-[12.5px] font-black text-foreground truncate">{loc.name}</span>
                                                                    <button
                                                                        type="button"
                                                                        onClick={e => handleStartRenameLocation(loc, e)}
                                                                        className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-muted text-muted-foreground hover:text-primary rounded transition-all shrink-0"
                                                                        title="Edit location name inline"
                                                                    >
                                                                        <Pencil className="w-3 h-3" />
                                                                    </button>
                                                                </div>
                                                            )}

                                                            <div className="flex items-center gap-0.5 shrink-0">
                                                                <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded shadow-2xs whitespace-nowrap", theme.cardBadge)}>
                                                                    {childCount} {childCount === 1 ? 'unit' : 'units'}
                                                                </span>
                                                                {isSelected && (
                                                                    <ChevronRight className={cn("w-3.5 h-3.5 shrink-0 font-bold", theme.cardSelectedChevron)} />
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* Explicit Inside Badge with matching column color */}
                                                        {parentLoc && (
                                                            <div className={cn("text-[10px] flex items-center gap-1 mt-1 pl-4 font-semibold truncate", theme.cardInsideText)}>
                                                                <CornerDownRight className={cn("w-3 h-3 shrink-0", theme.cardInsideIcon)} />
                                                                <span className="truncate">Inside: <strong className="text-foreground">{parentLoc.name}</strong></span>
                                                            </div>
                                                        )}

                                                        {loc.address && (
                                                            <p className="text-[11px] text-muted-foreground mt-0.5 truncate pl-4">
                                                                {loc.address}
                                                            </p>
                                                        )}

                                                        {/* Actions */}
                                                        <div className="mt-2 pt-1.5 border-t border-border/50 flex items-center justify-between gap-1 flex-wrap text-[10.5px]">
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setLinkingSourceId(loc.id);
                                                                }}
                                                                className={cn("hover:underline flex items-center gap-1 font-bold transition-colors whitespace-nowrap", theme.cardPullConnect)}
                                                                title="Pull & Connect"
                                                            >
                                                                <Link2 className="w-3 h-3 shrink-0" /> Connect
                                                            </button>

                                                            <div className="flex items-center gap-1 shrink-0">
                                                                {!isRootTier && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            setUnassignTargetLoc(loc);
                                                                        }}
                                                                        className="text-amber-600 dark:text-amber-400 hover:text-amber-700 hover:bg-amber-500/10 px-1 py-0.5 rounded font-bold flex items-center gap-0.5 transition-colors text-[10.5px] whitespace-nowrap"
                                                                        title={`Unassign "${loc.name}" from parent (move to Level 1)`}
                                                                    >
                                                                        <Unlink className="w-3 h-3 text-amber-500 shrink-0" />
                                                                        Unassign
                                                                    </button>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        onEditLocation(loc);
                                                                    }}
                                                                    className="text-muted-foreground hover:text-foreground font-semibold px-1 py-0.5 rounded transition-colors whitespace-nowrap"
                                                                    title="Full Edit"
                                                                >
                                                                    Edit
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            </React.Fragment>
                        );
                    })}

                    {/* "+ Add More Units" Column Card at the end */}
                    <div 
                        onClick={handleAddMoreUnits}
                        className="w-64 border-2 border-dashed border-border hover:border-primary/50 bg-card/50 hover:bg-primary/5 rounded-2xl flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-all shrink-0 group space-y-2 shadow-xs"
                    >
                        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center group-hover:scale-110 transition-transform">
                            <Plus className="w-5 h-5" />
                        </div>
                        <h4 className="text-[13px] font-black text-foreground">Add More Units</h4>
                        <p className="text-[11px] text-muted-foreground leading-snug">
                            Add Level {tiers.length + 1} with custom unit names (e.g. Workstations, Lines, Racks).
                        </p>
                    </div>
                </div>
            )}

            {/* View 2: INTERACTIVE TREE & CONNECTORS */}
            {/* View 2: INTERACTIVE ORG-CHART TREE */}
            {viewMode === 'tree' && (
                <div className="flex-1 overflow-auto p-4 sm:p-5 custom-scrollbar">
                    <div className="min-w-max mx-auto space-y-4">
                        {/* Compact Org Chart Header Strip */}
                        <div className="bg-card border border-border px-4 py-2 rounded-xl shadow-2xs flex items-center justify-between gap-4">
                            <div className="flex items-center gap-2.5">
                                <div className="p-1.5 bg-indigo-500/10 text-indigo-600 rounded-lg">
                                    <Network className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3 className="text-xs font-bold text-foreground">Interactive Facility Org Chart</h3>
                                    <p className="text-[11px] text-muted-foreground">
                                        Drag any card onto another to reparent, or hover a card for quick actions.
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setCollapsedTreeIds(new Set())}
                                    className="px-2.5 py-1 rounded-lg border border-border bg-muted/40 hover:bg-muted text-[11px] font-semibold text-foreground transition-colors"
                                >
                                    Expand All
                                </button>
                                <span className="text-[11px] font-bold px-2.5 py-1 bg-muted rounded-full text-foreground">
                                    {locations.length} Facilities
                                </span>
                            </div>
                        </div>

                        <div className="space-y-6">
                            {topLevelFactories.map((root: any) => {
                                const renderOrgNode = (node: any, depth = 0) => {
                                    const children = (childrenMap.get(node.id) || []).filter((c: any) => matchesSearch(c.id, searchQuery));
                                    const isCollapsed = collapsedTreeIds.has(node.id);
                                    const isDragTarget = dragOverTargetId === node.id;
                                    const isLinkingSource = linkingSourceId === node.id;
                                    const isEditingThisLoc = editingLocationId === node.id;
                                    const nodeTheme = getColumnTheme(depth);

                                    return (
                                        <div key={node.id} className="flex flex-col items-center">
                                            {/* Node Card */}
                                            <div
                                                draggable={!isEditingThisLoc}
                                                onDragStart={(e) => handleDragStart(e, node.id)}
                                                onDragOver={(e) => handleDragOver(e, node.id)}
                                                onDragLeave={handleDragLeave}
                                                onDrop={(e) => handleDrop(e, node.id)}
                                                onClick={() => {
                                                    if (linkingSourceId && linkingSourceId !== node.id) {
                                                        executeConnect(linkingSourceId, node.id);
                                                    }
                                                }}
                                                className={cn(
                                                    "w-[215px] rounded-xl border bg-card p-2.5 shadow-xs transition-all group relative cursor-grab active:cursor-grabbing",
                                                    nodeTheme.treeNodeBorder,
                                                    nodeTheme.cardAccentBar,
                                                    isDragTarget && "border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/30 scale-[1.03]",
                                                    isLinkingSource && "ring-2 ring-primary animate-pulse bg-primary/10",
                                                    linkingSourceId && linkingSourceId !== node.id && "hover:border-emerald-500 hover:bg-emerald-50/40 cursor-pointer"
                                                )}
                                            >
                                                {/* Top row: Level badge + Collapse toggle */}
                                                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                                                    <span className={cn("text-[9.5px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider", nodeTheme.treeNodeBadge)}>
                                                        {depth === 0 ? 'Level 1 · Site' : `Level ${depth + 1}`}
                                                    </span>
                                                    <div className="flex items-center gap-1">
                                                        {children.length > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setCollapsedTreeIds(prev => {
                                                                        const next = new Set(prev);
                                                                        if (next.has(node.id)) next.delete(node.id);
                                                                        else next.add(node.id);
                                                                        return next;
                                                                    });
                                                                }}
                                                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-muted hover:bg-muted/80 text-[10px] font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                                                title={isCollapsed ? `Expand ${children.length} sub-locations` : `Collapse ${children.length} sub-locations`}
                                                            >
                                                                <span>{children.length}</span>
                                                                <ChevronDown className={cn("w-3 h-3 transition-transform", isCollapsed && "-rotate-90")} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Name + Icon */}
                                                {isEditingThisLoc ? (
                                                    <div className="flex items-center gap-1 my-1" onClick={e => e.stopPropagation()}>
                                                        <input
                                                            type="text"
                                                            value={editingLocationName}
                                                            onChange={e => setEditingLocationName(e.target.value)}
                                                            onKeyDown={e => {
                                                                if (e.key === 'Enter') handleSaveRenameLocation(node.id, e);
                                                                if (e.key === 'Escape') setEditingLocationId(null);
                                                            }}
                                                            className="h-6 px-1.5 bg-card border border-primary rounded text-xs font-bold w-full focus:outline-none"
                                                            autoFocus
                                                        />
                                                        <button
                                                            disabled={isSavingLocationName}
                                                            onClick={e => handleSaveRenameLocation(node.id, e)}
                                                            className="p-0.5 hover:bg-emerald-500/10 text-emerald-600 rounded shrink-0"
                                                        >
                                                            {isSavingLocationName ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                                        </button>
                                                        <button
                                                            onClick={e => { e.stopPropagation(); setEditingLocationId(null); }}
                                                            className="p-0.5 hover:bg-muted text-muted-foreground rounded shrink-0"
                                                        >
                                                            <X className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="flex items-start gap-2 min-w-0">
                                                        {depth === 0 ? (
                                                            <Building2 className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                                                        ) : depth === 1 ? (
                                                            <Layers className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                                                        ) : depth === 2 ? (
                                                            <Box className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                                        ) : (
                                                            <CornerDownRight className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                                        )}
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center gap-1">
                                                                <span className="text-[13px] font-bold text-foreground truncate" title={node.name}>
                                                                    {node.name}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    onClick={e => handleStartRenameLocation(node, e)}
                                                                    className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-muted text-muted-foreground hover:text-primary rounded transition-all shrink-0"
                                                                    title="Rename inline"
                                                                >
                                                                    <Pencil className="w-3 h-3" />
                                                                </button>
                                                            </div>
                                                            {node.address && (
                                                                <p className="text-[10.5px] text-muted-foreground truncate mt-0.5" title={node.address}>
                                                                    {node.address}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Subtle Action Strip (shown on hover / focus) */}
                                                <div className="mt-2 pt-1.5 border-t border-border/50 flex items-center justify-between gap-1 opacity-75 group-hover:opacity-100 transition-opacity">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setLinkingSourceId(node.id);
                                                        }}
                                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                                                        title="Connect to a new parent"
                                                    >
                                                        <Link2 className="w-3 h-3" />
                                                        <span>Connect</span>
                                                    </button>
                                                    <div className="flex items-center gap-1">
                                                        {depth > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setUnassignTargetLoc(node);
                                                                }}
                                                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10.5px] font-semibold text-amber-600 hover:bg-amber-500/10 transition-colors cursor-pointer"
                                                                title="Move to Level 1"
                                                            >
                                                                <Unlink className="w-3 h-3" />
                                                                <span>Unassign</span>
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                onEditLocation(node);
                                                            }}
                                                            className="px-1.5 py-0.5 rounded bg-muted/70 hover:bg-muted text-[10.5px] font-semibold text-foreground transition-colors cursor-pointer"
                                                        >
                                                            Edit
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Branching Connector Lines & Children */}
                                            {children.length > 0 && !isCollapsed && (
                                                <div className="flex flex-col items-center">
                                                    {/* Stem down from parent */}
                                                    <div className="w-0.5 h-5 bg-slate-300 dark:bg-slate-700" />
                                                    <div className="flex items-start justify-center">
                                                        {children.map((child: any, idx: number) => (
                                                            <div key={child.id} className="relative flex flex-col items-center px-2.5">
                                                                {/* Horizontal branch lines connecting siblings */}
                                                                {children.length > 1 && idx > 0 && (
                                                                    <div className="absolute top-0 left-0 w-1/2 h-0.5 bg-slate-300 dark:bg-slate-700" />
                                                                )}
                                                                {children.length > 1 && idx < children.length - 1 && (
                                                                    <div className="absolute top-0 right-0 w-1/2 h-0.5 bg-slate-300 dark:bg-slate-700" />
                                                                )}
                                                                {/* Vertical drop into child */}
                                                                <div className="w-0.5 h-5 bg-slate-300 dark:bg-slate-700" />
                                                                {renderOrgNode(child, depth + 1)}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                };

                                return (
                                    <div key={root.id} className="bg-card/60 border border-border rounded-2xl p-6 shadow-xs flex justify-center overflow-x-auto">
                                        {renderOrgNode(root, 0)}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* Unassign Confirmation Modal */}
            <AnimatePresence>
                {unassignTargetLoc && (
                    <div 
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
                        onClick={() => setUnassignTargetLoc(null)}
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-card border border-border rounded-2xl p-6 shadow-2xl max-w-md w-full space-y-5"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-start gap-4">
                                <div className="p-3 bg-amber-500/10 text-amber-600 rounded-xl shrink-0">
                                    <Unlink className="w-6 h-6" />
                                </div>
                                <div className="space-y-1">
                                    <h3 className="text-base font-black text-foreground">
                                        Unassign Location
                                    </h3>
                                    <p className="text-xs text-muted-foreground leading-relaxed">
                                        Are you sure you want to unassign <span className="font-bold text-foreground">"{unassignTargetLoc.name}"</span> from its current parent{unassignTargetLoc.parentId && locationMap.get(unassignTargetLoc.parentId) ? ` "${locationMap.get(unassignTargetLoc.parentId)?.name}"` : ''}?
                                    </p>
                                </div>
                            </div>

                            <div className="bg-muted/40 border border-border/60 rounded-xl p-3.5 space-y-2 text-xs">
                                <div className="flex items-center gap-2 text-foreground font-semibold">
                                    <Building2 className="w-4 h-4 text-primary shrink-0" />
                                    <span>Will be moved to Level 1 ({tiers[0]?.title || 'Main Sites'})</span>
                                </div>
                                {(childrenMap.get(unassignTargetLoc.id) || []).length > 0 && (
                                    <div className="flex items-start gap-2 text-amber-600 dark:text-amber-400 font-medium">
                                        <Info className="w-4 h-4 shrink-0 mt-0.5" />
                                        <span>
                                            This location has {(childrenMap.get(unassignTargetLoc.id) || []).length} sub-unit(s). They will remain connected under "{unassignTargetLoc.name}".
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div className="flex items-center justify-end gap-2.5 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setUnassignTargetLoc(null)}
                                    className="px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground bg-muted hover:bg-muted/80 rounded-xl transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={async () => {
                                        const targetId = unassignTargetLoc.id;
                                        setUnassignTargetLoc(null);
                                        await executeConnect(targetId, null);
                                    }}
                                    className="px-4 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-md shadow-amber-600/20 transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                                >
                                    <Unlink className="w-3.5 h-3.5" />
                                    <span>Unassign Location</span>
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
};
