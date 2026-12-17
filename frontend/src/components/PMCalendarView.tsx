import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { 
    ChevronLeft, 
    ChevronRight, 
    ChevronUp,
    ChevronDown,
    X,
    Search, 
    Plus, 
    Printer, 
    Download, 
    Upload,
    AlertTriangle, 
    RotateCcw,
    Calendar as CalendarIcon,
    Layers,
    User,
    Check,
    Clock,
    Wrench,
    Gauge,
    Box,
    Building2,
    MapPin,
    Users,
    ClipboardList,
    Package,
    Copy,
    CheckCheck,
    Maximize2,
    PanelRight,
    Tag,
    ShieldAlert,
    GripVertical,
    ArrowRightLeft,
    Zap,
    CalendarClock,
    History
} from 'lucide-react';
import { RescheduleJobCardModal } from './RescheduleJobCardModal';
import { getRescheduleAudits, isItemRescheduled } from '../utils/rescheduleAuditUtils';
import { extractAssetDeferralGroups, getAssetDeferralInfo } from '../utils/pmDeferralUtils';
import { cn } from '../lib/utils';
import { PM_FREQUENCY_LABEL, pmFrequencyCode, pmUpcomingBetween } from '../lib/pmRecurrence';
import { ASSET_SEGMENTS, getAssetSegmentMeta, type AssetSegment } from '../constants/assetSegments';
import { 
    startOfMonth, 
    endOfMonth, 
    startOfWeek, 
    endOfWeek, 
    eachDayOfInterval, 
    format, 
    isSameDay, isSameMonth, 
    addMonths, 
    subMonths, 
    isPast,
    isToday,
    addDays,
    differenceInCalendarDays
} from 'date-fns';

export const EXACT_FREQUENCY_COLORS = {
    Daily: {
        hex: '#507fe6',
        cardBg: '#e8effc',
        cardBorder: '#507fe640',
        label: 'Daily',
        letter: 'D'
    },
    Weekly: {
        hex: '#539b5c',
        cardBg: '#e4f1e8',
        cardBorder: '#539b5c40',
        label: 'Weekly',
        letter: 'W'
    },
    Monthly: {
        hex: '#dd903a',
        cardBg: '#faefe1',
        cardBorder: '#dd903a40',
        label: 'Monthly',
        letter: 'M'
    },
    Quarterly: {
        hex: '#8460ee',
        cardBg: '#efeafc',
        cardBorder: '#8460ee40',
        label: 'Quarterly',
        letter: 'Q'
    },
    'Half-yearly': {
        hex: '#54a1a2',
        cardBg: '#e5f3f4',
        cardBorder: '#54a1a240',
        label: 'Half-yearly',
        letter: 'H'
    },
    Yearly: {
        hex: '#ce5352',
        cardBg: '#fbebeb',
        cardBorder: '#ce535240',
        label: 'Yearly',
        letter: 'Y'
    }
} as const;

export const TECH_COLORS: Record<string, string> = {
    A: '#507fe6',  // Alias (solid blue)
    JP: '#539b5c', // Jose Plakkeel (solid green)
    M: '#dd903a',  // Mark (solid amber)
    RM: '#507fe6', // Rahul Menon (solid blue)
    AK: '#539b5c', // Anil Kumar (solid green)
    SN: '#dd903a', // Suresh Nair (solid amber)
    DR: '#8460ee', // Divya Raj (solid purple)
    MT: '#ce5352', // Meera Thomas (solid red)
};

export const getTechColor = (initials: string, name?: string) => {
    if (TECH_COLORS[initials]) return TECH_COLORS[initials];
    const palette = ['#507fe6', '#539b5c', '#dd903a', '#8460ee', '#ce5352', '#06b6d4', '#ec4899', '#f97316'];
    let hash = 0;
    const str = name || initials || 'T';
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return palette[Math.abs(hash) % palette.length];
};

export const resolveAssetSegment = (asset?: any, item?: any): AssetSegment => {
    const rawVal = asset?.specifications?.segment || asset?.category || asset?.category?.name || '';
    const meta = getAssetSegmentMeta(rawVal);
    if (meta) return meta;

    const text = `${asset?.name || ''} ${asset?.barCode || ''} ${item?.assetCode || ''} ${item?.assetName || ''} ${item?.taskTitle || ''}`.toLowerCase();
    if (text.includes('compressor') || text.includes('boiler') || text.includes('generator') || text.includes('chiller') || text.includes('hvac')) {
        return ASSET_SEGMENTS.find(s => s.code === 'S5') || ASSET_SEGMENTS[4];
    }
    if (text.includes('conveyor') || text.includes('crane') || text.includes('forklift') || text.includes('hoist') || text.includes('lift')) {
        return ASSET_SEGMENTS.find(s => s.code === 'S6') || ASSET_SEGMENTS[5];
    }
    if (text.includes('cnc') || text.includes('robot') || text.includes('plc') || text.includes('pack')) {
        return ASSET_SEGMENTS.find(s => s.code === 'S1') || ASSET_SEGMENTS[0];
    }
    if (text.includes('mould') || text.includes('lathe') || text.includes('press') || text.includes('mill') || text.includes('blast')) {
        return ASSET_SEGMENTS.find(s => s.code === 'S2') || ASSET_SEGMENTS[1];
    }
    if (text.includes('gauge') || text.includes('cmm') || text.includes('test') || text.includes('sensor') || text.includes('meter')) {
        return ASSET_SEGMENTS.find(s => s.code === 'S4') || ASSET_SEGMENTS[3];
    }
    return ASSET_SEGMENTS.find(s => s.code === 'S3') || ASSET_SEGMENTS[2];
};

interface PMCalendarViewProps {
    schedules: any[];
    users: any[];
    assets: any[];
    locations: any[];
    teams?: any[];
    categories?: any[];
    workOrders?: any[];
    initialDate?: Date;
    initialScheduleId?: string;
    onConsumeInitialSchedule?: () => void;
    onSelectSchedule: (schedule: any) => void;
    onCreatePM: (date?: Date) => void;
    onImportPM?: () => void;
    onSwitchToList: () => void;
    onSwitchToOverview?: () => void;
}

export const PMCalendarView: React.FC<PMCalendarViewProps> = ({
    schedules,
    users,
    assets,
    locations,
    teams = [],
    categories = [],
    workOrders = [],
    initialDate,
    initialScheduleId,
    onConsumeInitialSchedule,
    onSelectSchedule,
    onCreatePM,
    onImportPM,
    onSwitchToList,
    onSwitchToOverview
}) => {
    const queryClient = useQueryClient();
    const [currentMonth, setCurrentMonth] = useState<Date>(initialDate || new Date());

    React.useEffect(() => {
        if (initialDate) {
            setCurrentMonth(initialDate);
        }
    }, [initialDate]);

    const [activeView, setActiveView] = useState<'month' | 'week'>('month');
    const [capacityPeriod, setCapacityPeriod] = useState<'day' | 'week' | 'month' | 'all'>('month');
    const [searchQuery, setSearchQuery] = useState('');
    const [locationFilter, setLocationFilter] = useState('ALL');
    const [isLocDropdownOpen, setIsLocDropdownOpen] = useState(false);
    const [locSearchQuery, setLocSearchQuery] = useState('');
    const locDropdownRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!isLocDropdownOpen) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (locDropdownRef.current && !locDropdownRef.current.contains(e.target as Node)) {
                setIsLocDropdownOpen(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsLocDropdownOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isLocDropdownOpen]);

    const locationTreeData = useMemo(() => {
        const list = locations || [];
        const byId = new Map<string, any>();
        const childrenByParent = new Map<string | null, any[]>();
        list.forEach((loc: any) => byId.set(loc.id, loc));
        list.forEach((loc: any) => {
            const pId = loc.parentId && byId.has(loc.parentId) ? loc.parentId : null;
            if (!childrenByParent.has(pId)) childrenByParent.set(pId, []);
            childrenByParent.get(pId)!.push(loc);
        });
        childrenByParent.forEach((arr) => arr.sort((a: any, b: any) => (a.name || '').localeCompare(b.name || '')));

        const flatTree: Array<{ loc: any; depth: number; parentPath: string; fullPath: string }> = [];
        const descendantsById = new Map<string, Set<string>>();
        const visited = new Set<string>();

        const walk = (loc: any, depth: number, ancestors: string[]): Set<string> => {
            const desc = new Set<string>([loc.id]);
            if (visited.has(loc.id)) return desc;
            visited.add(loc.id);
            const parentPath = ancestors.join(' › ');
            const fullPath = parentPath ? `${parentPath} › ${loc.name}` : loc.name;
            flatTree.push({ loc, depth, parentPath, fullPath });

            const children = childrenByParent.get(loc.id) || [];
            children.forEach((child: any) => {
                const childDesc = walk(child, depth + 1, [...ancestors, loc.name]);
                childDesc.forEach((id) => desc.add(id));
            });
            descendantsById.set(loc.id, desc);
            return desc;
        };

        (childrenByParent.get(null) || []).forEach((root: any) => walk(root, 0, []));
        // Include any orphan nodes not reached
        list.forEach((loc: any) => {
            if (!visited.has(loc.id)) walk(loc, 0, []);
        });

        return { flatTree, descendantsById, byId };
    }, [locations]);

    const filteredLocationTree = useMemo(() => {
        const q = locSearchQuery.trim().toLowerCase();
        if (!q) return locationTreeData.flatTree;
        return locationTreeData.flatTree.filter(
            (item) =>
                item.loc.name?.toLowerCase().includes(q) ||
                item.fullPath.toLowerCase().includes(q)
        );
    }, [locationTreeData.flatTree, locSearchQuery]);
    const [assetFilter, setAssetFilter] = useState('ALL');
    const [isAssetDropdownOpen, setIsAssetDropdownOpen] = useState(false);
    const [assetSearchQuery, setAssetSearchQuery] = useState('');
    const assetDropdownRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!isAssetDropdownOpen) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (assetDropdownRef.current && !assetDropdownRef.current.contains(e.target as Node)) {
                setIsAssetDropdownOpen(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsAssetDropdownOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isAssetDropdownOpen]);

    const assetTreeData = useMemo(() => {
        const list = assets || [];
        const byId = new Map<string, any>();
        const childrenByParent = new Map<string | null, any[]>();
        list.forEach((a: any) => byId.set(a.id, a));
        list.forEach((a: any) => {
            const pId = a.parentAssetId && byId.has(a.parentAssetId) ? a.parentAssetId : null;
            if (!childrenByParent.has(pId)) childrenByParent.set(pId, []);
            childrenByParent.get(pId)!.push(a);
        });
        childrenByParent.forEach((arr) => arr.sort((a: any, b: any) => (a.name || '').localeCompare(b.name || '')));

        const flatTree: Array<{ asset: any; depth: number; parentPath: string; fullPath: string; locationName: string }> = [];
        const descendantsById = new Map<string, Set<string>>();
        const visited = new Set<string>();

        const walk = (asset: any, depth: number, ancestors: string[]): Set<string> => {
            const desc = new Set<string>([asset.id]);
            if (visited.has(asset.id)) return desc;
            visited.add(asset.id);
            const parentPath = ancestors.join(' › ');
            const fullPath = parentPath ? `${parentPath} › ${asset.name}` : asset.name;
            const locObj = asset.location || (asset.locationId ? locationTreeData.byId.get(asset.locationId) : null);
            const locationName = locObj?.name || '';
            flatTree.push({ asset, depth, parentPath, fullPath, locationName });

            const children = childrenByParent.get(asset.id) || [];
            children.forEach((child: any) => {
                const childDesc = walk(child, depth + 1, [...ancestors, asset.name]);
                childDesc.forEach((id) => desc.add(id));
            });
            descendantsById.set(asset.id, desc);
            return desc;
        };

        (childrenByParent.get(null) || []).forEach((root: any) => walk(root, 0, []));
        list.forEach((a: any) => {
            if (!visited.has(a.id)) walk(a, 0, []);
        });

        return { flatTree, descendantsById, byId };
    }, [assets, locationTreeData.byId]);

    const filteredAssetTree = useMemo(() => {
        const q = assetSearchQuery.trim().toLowerCase();
        if (!q) return assetTreeData.flatTree;
        return assetTreeData.flatTree.filter(
            (item) =>
                item.asset.name?.toLowerCase().includes(q) ||
                item.fullPath.toLowerCase().includes(q) ||
                item.locationName.toLowerCase().includes(q) ||
                item.asset.barCode?.toLowerCase().includes(q) ||
                item.asset.model?.toLowerCase().includes(q)
        );
    }, [assetTreeData.flatTree, assetSearchQuery]);
    const [segmentFilter, setSegmentFilter] = useState('ALL');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [activeFrequencyFilter, setActiveFrequencyFilter] = useState<string | null>(null);
    const [selectedTechFilter, setSelectedTechFilter] = useState<string | null>(null);
    const [inspectedTech, setInspectedTech] = useState<{ id: string; userId: string; name: string; initials: string } | null>(null);
    const [techListFreqFilter, setTechListFreqFilter] = useState<'ALL' | 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly' | 'Half-yearly' | 'Yearly'>('ALL');
    const [techListSearch, setTechListSearch] = useState('');
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [cellPage, setCellPage] = useState<Record<string, number>>({});
    const [activePopoverDay, setActivePopoverDay] = useState<Date | null>(null);
    const [popoverSearchQuery, setPopoverSearchQuery] = useState('');
    const [selectedWorkOrder, setSelectedWorkOrder] = useState<any | null>(null);
    const [inspectorLayout, setInspectorLayout] = useState<'drawer' | 'modal'>('drawer');
    const [copiedPmNo, setCopiedPmNo] = useState(false);

    // Reschedule Modal State
    const [isRescheduleModalOpen, setIsRescheduleModalOpen] = useState(false);
    const [rescheduleTargetOrder, setRescheduleTargetOrder] = useState<any>(null);

    // Optional Mark Missed/Overdue PM Inactive State
    const [isMarkInactiveOpen, setIsMarkInactiveOpen] = useState(false);
    const [inactiveComment, setInactiveComment] = useState('');
    const [runNewCycleOnInactive, setRunNewCycleOnInactive] = useState(true);
    const [isMarkingInactive, setIsMarkingInactive] = useState(false);

    const { resumedAssets } = useMemo(
        () => extractAssetDeferralGroups(assets, schedules),
        [assets, schedules]
    );
    const [resumingAssetId, setResumingAssetId] = useState<string | null>(null);

    // Drag and Drop States
    const [draggedItem, setDraggedItem] = useState<any | null>(null);
    const [draggedTech, setDraggedTech] = useState<any | null>(null);
    const [dragOverDayKey, setDragOverDayKey] = useState<string | null>(null);
    const [dragOverTechId, setDragOverTechId] = useState<string | null>(null);
    const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);

    // Overrides for moved items & reassigned technicians
    const [itemDateOverrides, setItemDateOverrides] = useState<Record<string, string>>({});
    const [itemTechOverrides, setItemTechOverrides] = useState<Record<string, { id: string; name: string; initials: string }>>({});
    const [customMovedItems, setCustomMovedItems] = useState<Record<string, any>>({});

    // Stable map of schedule ID to sequential Serial Number (SL NO) in strict order (1, 2, 3...)
    const scheduleSlNoMap = useMemo(() => {
        const map = new Map<string, number>();
        const sorted = [...(schedules || [])].sort((a, b) => {
            const numA = (a.name || '').match(/^(\d+)_/);
            const numB = (b.name || '').match(/^(\d+)_/);
            if (numA && numB) return parseInt(numA[1], 10) - parseInt(numB[1], 10);
            if (numA) return -1;
            if (numB) return 1;
            return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        });
        sorted.forEach((s, idx) => {
            const match = (s.name || '').match(/^(\d+)_/);
            map.set(s.id, match ? parseInt(match[1], 10) : idx + 1);
        });
        return map;
    }, [schedules]);

    // Helper: Format PM Identification strictly following the formula:
    // SL. NO_PM TYPE_FREQUENCY_ESTIMATED TIME(HRS)
    // E.g.: 1_PMT_M_2, 2_PMT_M_5, 3_PMT_M_6, 4_PMT_M_16, 5_PMU_M_26280
    const formatPMIdentification = (item: any, fallbackIndex?: number): string => {
        if (!item) return '1_PMT_M_2';

        const sched = item.schedule;

        // 1. Check description, name or pmNo for existing formatted code FIRST
        const existing = item.pmId || item.pmNo || sched?.pmNo;
        const descMatch = (sched?.description || item.description || '').match(/PM\s*(?:NO|ID)?:\s*([^\n|]+)/i);
        const rawCode = (existing && /^\d+_[A-Z]+_[A-Z]+_\d+$/.test(existing))
            ? existing
            : (descMatch && /^\d+_[A-Z]+_[A-Z]+_\d+$/.test(descMatch[1].trim()))
            ? descMatch[1].trim()
            : (sched?.name && /^\d+_[A-Z]+_[A-Z]+_\d+$/.test(sched.name.trim()))
            ? sched.name.trim()
            : (item.name && /^\d+_[A-Z]+_[A-Z]+_\d+$/.test(item.name.trim()))
            ? item.name.trim()
            : null;

        // If the code is already formatted with an authoritative distinct sequence number (e.g. 1_PMT_D_1, 8_PMT_W_1, 15_PMT_Q_3), preserve it untampered!
        if (rawCode && /^\d+_/.test(rawCode)) {
            return rawCode;
        }

        // 2. Determine sequence number (SL NO) from schedule or scheduleSlNoMap
        let slNo = fallbackIndex || 1;
        const nameMatch = (sched?.name || item.name || '').match(/^(\d+)_/);
        if (nameMatch) {
            slNo = parseInt(nameMatch[1], 10);
        } else if (item.slNo) {
            slNo = item.slNo;
        } else if (sched?.id && scheduleSlNoMap.has(sched.id)) {
            slNo = scheduleSlNoMap.get(sched.id)!;
        } else if (item.scheduleId && scheduleSlNoMap.has(item.scheduleId)) {
            slNo = scheduleSlNoMap.get(item.scheduleId)!;
        } else if (item.id && scheduleSlNoMap.has(item.id)) {
            slNo = scheduleSlNoMap.get(item.id)!;
        } else if (sched?.id && Array.isArray(schedules) && schedules.length > 0) {
            const foundIdx = schedules.findIndex((s: any) => s.id === sched.id);
            if (foundIdx >= 0) slNo = foundIdx + 1;
        }

        if (rawCode) {
            return `${slNo}_${rawCode}`;
        }

        // 3. PM TYPE (PMT = Time-based, PMU = Usage/Meter-based)
        const isMeter = sched?.frequencyType === 'METER' || item.isMeter || (item.assetCode && item.assetCode.includes('DG-01'));
        const isHybrid = sched?.frequencyType === 'HYBRID';
        const pmType = isMeter ? 'PMU' : isHybrid ? 'PMH' : 'PMT';

        // 4. FREQUENCY (D, W, M, Q, H, Y)
        let freqCode = item.tag || 'M';
        const freqType = (sched?.frequencyType || '').toUpperCase();
        if (freqType === 'DAYS') freqCode = 'D';
        else if (freqType === 'WEEKS') freqCode = 'W';
        else if (freqType === 'YEARS') freqCode = 'Y';
        else if (freqType === 'MONTHS') {
            const fVal = Number(sched?.frequencyValue || 1);
            if (fVal === 3) freqCode = 'Q';
            else if (fVal === 6) freqCode = 'H';
            else freqCode = 'M';
        } else if (freqType === 'METER') {
            freqCode = 'M';
        }

        // 5. ESTIMATED TIME(HRS)
        let estTime = 2;
        if (isMeter) {
            estTime = sched?.meterInterval || item.meterInterval || 26280;
        } else if (sched?.durationHours && Number(sched.durationHours) > 0) {
            estTime = Math.max(1, Math.round(Number(sched.durationHours)));
        } else if (item.durationNum && Number(item.durationNum) >= 1) {
            estTime = Math.round(Number(item.durationNum));
        } else {
            // Sample plant presets matching the exact sequence and estimated hours from master register:
            // 1: 2h, 2: 5h, 3: 6h, 4: 16h, 5: 26280 (usage) or 2h
            if (slNo === 1) estTime = 2;
            else if (slNo === 2) estTime = 5;
            else if (slNo === 3) estTime = 6;
            else if (slNo === 4) estTime = 16;
            else if (slNo === 5) estTime = isMeter ? 26280 : 2;
            else estTime = 2;
        }

        return `${slNo}_${pmType}_${freqCode}_${estTime}`;
    };

    const handleDropOnDate = async (targetDate: Date) => {
        if (!draggedItem) return;
        const targetDateKey = format(targetDate, 'yyyy-MM-dd');
        const sourceDateKey = draggedItem.date ? format(new Date(draggedItem.date), 'yyyy-MM-dd') : null;

        if (sourceDateKey === targetDateKey) {
            setDraggedItem(null);
            setDragOverDayKey(null);
            return;
        }

        const realSchedId = draggedItem.schedule?.id || draggedItem.scheduleId || (draggedItem.id ? draggedItem.id.split('__')[0] : null);
        const dropTargetWithTime = new Date(targetDate);
        dropTargetWithTime.setHours(9, 0, 0, 0);

        // Require mandatory reason via RescheduleJobCardModal whenever rescheduling
        setRescheduleTargetOrder({
            id: realSchedId || draggedItem.id,
            calendarItemId: draggedItem.id,
            isPMSchedule: true,
            pmScheduleId: realSchedId,
            workOrderNo: formatPMIdentification(draggedItem),
            title: draggedItem.taskTitle || draggedItem.assetName || 'PM Protocol',
            dueDate: draggedItem.date || draggedItem.schedule?.nextDueDate,
            initialNewDueDate: dropTargetWithTime.toISOString(),
            asset: draggedItem.schedule?.asset || { name: draggedItem.assetName, barCode: draggedItem.assetCode },
        });
        setIsRescheduleModalOpen(true);

        setDraggedItem(null);
        setDragOverDayKey(null);
    };

    const handleDropOnTech = async (tech: { id: string; name: string; initials: string }) => {
        if (!draggedItem) return;

        if (draggedItem.techName === tech.name) {
            setDraggedItem(null);
            setDragOverTechId(null);
            return;
        }

        const realSchedId = draggedItem.schedule?.id || draggedItem.scheduleId || (draggedItem.id ? draggedItem.id.split('__')[0] : null);

        // 1. Update local tech overrides immediately
        setItemTechOverrides(prev => ({
            ...prev,
            [draggedItem.id]: {
                id: tech.id,
                name: tech.name,
                initials: tech.initials
            },
            ...(realSchedId ? {
                [realSchedId]: {
                    id: tech.id,
                    name: tech.name,
                    initials: tech.initials
                }
            } : {})
        }));

        setCustomMovedItems(prev => {
            if (!prev[draggedItem.id]) return prev;
            return {
                ...prev,
                [draggedItem.id]: {
                    ...prev[draggedItem.id],
                    techName: tech.name,
                    techInitials: tech.initials
                }
            };
        });

        // 2. Visual Toast
        const pmId = formatPMIdentification(draggedItem);
        toast.success(`Reassigned ${pmId} (${draggedItem.assetCode || 'PM'}) to ${tech.name} (${tech.initials})`, {
            icon: '👤',
            duration: 3500
        });

        // 3. Persist to API
        if (realSchedId && !realSchedId.startsWith('d-') && !realSchedId.startsWith('w-') && !realSchedId.startsWith('m-')) {
            try {
                const realUser = (users || []).find((u: any) => u.id === tech.id || u.userOrgId === tech.id || u.name === tech.name);
                const assignedToId = realUser ? (realUser.userOrgId || realUser.id) : (tech.id.startsWith('tech-') ? undefined : tech.id);
                
                await api.patch(`/preventive-maintenance/${realSchedId}`, {
                    assignedToId: assignedToId || null
                });
                queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            } catch (err: any) {
                console.error('Failed to update PM schedule technician on backend:', err);
                toast.error(`Backend technician update failed: ${err.response?.data?.message || err.message}`);
            }
        }

        setDraggedItem(null);
        setDragOverTechId(null);
    };

    const handleAssignCardToTech = async (cardItem: any, tech: { id: string; name: string; initials: string }) => {
        if (cardItem.techName === tech.name) {
            setDraggedTech(null);
            setDragOverCardId(null);
            return;
        }

        const realSchedId = cardItem.schedule?.id || cardItem.scheduleId || (cardItem.id ? cardItem.id.split('__')[0] : null);

        setItemTechOverrides(prev => ({
            ...prev,
            [cardItem.id]: {
                id: tech.id,
                name: tech.name,
                initials: tech.initials
            },
            ...(realSchedId ? {
                [realSchedId]: {
                    id: tech.id,
                    name: tech.name,
                    initials: tech.initials
                }
            } : {})
        }));

        setCustomMovedItems(prev => {
            const existing = prev[cardItem.id] || cardItem;
            return {
                ...prev,
                [cardItem.id]: {
                    ...existing,
                    techName: tech.name,
                    techInitials: tech.initials
                }
            };
        });

        const pmId = formatPMIdentification(cardItem);
        toast.success(`Reassigned ${pmId} (${cardItem.assetCode || 'PM'}) to ${tech.name} (${tech.initials})`, {
            icon: '👤',
            duration: 3500
        });

        if (realSchedId && !realSchedId.startsWith('d-') && !realSchedId.startsWith('w-') && !realSchedId.startsWith('m-')) {
            try {
                const realUser = (users || []).find((u: any) => u.id === tech.id || u.userOrgId === tech.id || u.name === tech.name);
                const assignedToId = realUser ? (realUser.userOrgId || realUser.id) : (tech.id.startsWith('tech-') ? undefined : tech.id);

                await api.patch(`/preventive-maintenance/${realSchedId}`, {
                    assignedToId: assignedToId || null
                });
                queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
            } catch (err: any) {
                console.error('Failed to update PM schedule technician on backend:', err);
                toast.error(`Backend technician update failed: ${err.response?.data?.message || err.message}`);
            }
        }

        setDraggedTech(null);
        setDragOverCardId(null);
    };

    const handleCopyPmNo = (text: string) => {
        navigator.clipboard.writeText(text);
        setCopiedPmNo(true);
        setTimeout(() => setCopiedPmNo(false), 2000);
    };

    const toggleFilter = (filterKey: string) => {
        setActiveFrequencyFilter(prev => prev === filterKey ? null : filterKey);
    };

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (selectedWorkOrder) {
                    setSelectedWorkOrder(null);
                } else if (activePopoverDay) {
                    setActivePopoverDay(null);
                } else if (activeFrequencyFilter) {
                    setActiveFrequencyFilter(null);
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedWorkOrder, activePopoverDay, activeFrequencyFilter]);

    // Days for Month Grid or Week Grid
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 1 }); // Monday start
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 });
    const weekStart = startOfWeek(currentMonth, { weekStartsOn: 1 });
    const weekEnd = endOfWeek(currentMonth, { weekStartsOn: 1 });

    const calendarDays = useMemo(() => {
        if (activeView === 'week') {
            return eachDayOfInterval({ start: weekStart, end: weekEnd });
        }
        return eachDayOfInterval({ start: startDate, end: endDate });
    }, [activeView, weekStart, weekEnd, startDate, endDate]);

    const numRows = activeView === 'week' ? 1 : Math.ceil(calendarDays.length / 7);

    // Frequency counts calculation dynamically aggregated from real backend schedules
    const frequencyCounts = useMemo(() => {
        let daily = 0;
        let weekly = 0;
        let monthly = 0;
        let quarterly = 0;
        let halfYearly = 0;
        let yearly = 0;

        (schedules || []).forEach((s: any) => {
            if (s.status === 'PAUSED' || s.isActive === false) return;
            const code = pmFrequencyCode(s);
            if (code === 'D') daily += 1;
            else if (code === 'W') weekly += 1;
            else if (code === 'M') monthly += 1;
            else if (code === 'Q') quarterly += 1;
            else if (code === 'H') halfYearly += 1;
            else if (code === 'Y') yearly += 1;
        });

        return {
            Daily: daily,
            Weekly: weekly,
            Monthly: monthly,
            Quarterly: quarterly,
            'Half-yearly': halfYearly,
            Yearly: yearly
        };
    }, [schedules]);

    // Format helper for duration
    const formatDuration = (hours?: number | null) => {
        if (!hours || Number(hours) <= 0) return '—';
        const num = Number(hours);
        if (num < 1) return `${Math.round(num * 60)}m`;
        return `${Number(num.toFixed(2))}h`;
    };

    const capacityWindow = useMemo(() => {
        const now = new Date();
        const isCurrentCalMonth =
            now.getFullYear() === currentMonth.getFullYear() &&
            now.getMonth() === currentMonth.getMonth();
        const refDate = isCurrentCalMonth ? now : startOfMonth(currentMonth);

        if (capacityPeriod === 'day') {
            const s = new Date(refDate);
            s.setHours(0, 0, 0, 0);
            const e = new Date(refDate);
            e.setHours(23, 59, 59, 999);
            return {
                start: s,
                end: e,
                maxHours: 8.0,
                label: isToday(refDate) ? 'Today · 8h' : `${format(refDate, 'd MMM')} · 8h`,
            };
        }

        if (capacityPeriod === 'week') {
            const s = startOfWeek(refDate, { weekStartsOn: 1 });
            s.setHours(0, 0, 0, 0);
            const e = endOfWeek(refDate, { weekStartsOn: 1 });
            e.setHours(23, 59, 59, 999);
            return {
                start: s,
                end: e,
                maxHours: 40.0,
                label: `${format(s, 'd MMM')}–${format(e, 'd MMM')} · 40h`,
            };
        }

        if (capacityPeriod === 'month') {
            const s = startOfMonth(currentMonth);
            s.setHours(0, 0, 0, 0);
            const e = endOfMonth(currentMonth);
            e.setHours(23, 59, 59, 999);
            const workDays = eachDayOfInterval({ start: s, end: e }).filter(d => {
                const day = d.getDay();
                return day !== 0 && day !== 6;
            }).length;
            const maxHours = Math.max(8, workDays * 8);
            return {
                start: s,
                end: e,
                maxHours,
                label: `${format(currentMonth, 'MMM yyyy')} · ${maxHours}h`,
            };
        }

        return {
            start: null as Date | null,
            end: null as Date | null,
            maxHours: 168.0,
            label: 'All Assigned',
        };
    }, [capacityPeriod, currentMonth]);

    // Technicians capacity calculation with dynamic workload adjustments computed from real backend schedules
    const techniciansWithWorkload = useMemo(() => {
        const userList = (users && users.length > 0) ? users : [];

        // How many times each PM is due in the period: the same occurrences the calendar
        // draws (next due date + its repeats; paused PMs only where they stopped).
        const occurrencesInPeriod = (s: any): number => {
            if (capacityPeriod === 'all' || !capacityWindow.start || !capacityWindow.end) return 1;
            const overrideKey = itemDateOverrides[s.id];
            const firstDue = overrideKey ? new Date(`${overrideKey}T00:00:00`) : null;
            if (s.status === 'PAUSED' || s.isActive === false) {
                const d = firstDue || (s.nextDueDate ? new Date(s.nextDueDate) : null);
                return d && !isNaN(d.getTime()) && d >= capacityWindow.start && d <= capacityWindow.end ? 1 : 0;
            }
            return pmUpcomingBetween(s, capacityWindow.start, capacityWindow.end, firstDue).length;
        };
        const periodSchedules = (schedules || [])
            .map((s: any) => ({ s, runs: occurrencesInPeriod(s) }))
            .filter((x: any) => x.runs > 0);

        const techList = userList.map((u: any) => {
            const userId = u.id;
            const userOrgId = u.userOrgId || u.id;
            const name = u.name || `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'Technician';
            const initials = name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase() || 'T';

            const assigned = periodSchedules.filter(({ s }: any) => {
                return (
                    s.assignedToId === userOrgId ||
                    s.assignedToId === userId ||
                    s.assignedTo?.id === userOrgId ||
                    s.assignedTo?.userId === userId ||
                    s.assignedTo?.user?.name === name ||
                    s.assignedTo?.name === name
                );
            });

            const totalWo = assigned.reduce((sum: number, x: any) => sum + x.runs, 0);
            const totalHours = assigned.reduce((sum: number, x: any) => sum + x.runs * (Number(x.s.durationHours) || 0), 0);

            return {
                id: userOrgId,
                userId,
                name,
                initials,
                totalWo,
                totalHours: Math.round((totalHours + 1e-9) * 10) / 10,
                maxHours: capacityWindow.maxHours
            };
        });

        const baseList = techList;

        // Apply adjustments from itemTechOverrides if query hasn't refreshed yet
        const adjusted = baseList.map(t => ({ ...t }));
        Object.entries(itemTechOverrides).forEach(([itemId, newTech]) => {
            const movedItem = customMovedItems[itemId];
            const origInitials = movedItem?.techInitials;
            const duration = movedItem?.durationNum || 0;

            // If moved away from an original technician, decrement
            if (origInitials && origInitials !== newTech.initials) {
                const prevTech = adjusted.find(t => t.initials === origInitials || t.name === movedItem?.techName || t.id === movedItem?.techId);
                if (prevTech) {
                    prevTech.totalWo = Math.max(0, prevTech.totalWo - 1);
                    prevTech.totalHours = Math.max(0, Number((prevTech.totalHours - duration).toFixed(1)));
                }
            }

            // Increment the new technician
            const targetTech = adjusted.find(t => t.initials === newTech.initials || t.name === newTech.name || t.id === newTech.id);
            if (targetTech) {
                targetTech.totalWo += 1;
                targetTech.totalHours = Number((targetTech.totalHours + duration).toFixed(1));
            }
        });

        return adjusted;
    }, [users, schedules, itemTechOverrides, customMovedItems, itemDateOverrides, capacityPeriod, capacityWindow]);

    const inspectedTechSchedules = useMemo(() => {
        if (!inspectedTech) return [];
        const list = (schedules || [])
            .filter((s: any) => {
                const overrideTech = itemTechOverrides[s.id];
                if (overrideTech) {
                    return overrideTech.id === inspectedTech.id || overrideTech.name === inspectedTech.name;
                }
                return (
                    s.assignedToId === inspectedTech.id ||
                    s.assignedToId === inspectedTech.userId ||
                    s.assignedTo?.id === inspectedTech.id ||
                    s.assignedTo?.userId === inspectedTech.userId ||
                    s.assignedTo?.user?.name === inspectedTech.name ||
                    s.assignedTo?.name === inspectedTech.name
                );
            })
            .map((s: any) => {
                const freqLabel = PM_FREQUENCY_LABEL[pmFrequencyCode(s) || 'M'];

                const overrideKey = itemDateOverrides[s.id];
                const effectiveDate = overrideKey
                    ? new Date(`${overrideKey}T00:00:00`)
                    : s.nextDueDate
                    ? new Date(s.nextDueDate)
                    : null;
                const validDate = effectiveDate && !isNaN(effectiveDate.getTime()) ? effectiveDate : null;
                const isOverdueItem =
                    s.status === 'OVERDUE' ||
                    (validDate ? isPast(validDate) && !isToday(validDate) && s.status !== 'COMPLETED' : false);

                return {
                    schedule: s,
                    id: s.id,
                    title: s.woTitle || s.name || 'PM Schedule',
                    pmCode: s.name || `PM-${String(scheduleSlNoMap.get(s.id) || 1).padStart(3, '0')}`,
                    assetName: s.asset?.name || '—',
                    assetCode: s.asset?.barCode || s.asset?.model || '',
                    freqLabel,
                    freqMeta: EXACT_FREQUENCY_COLORS[freqLabel],
                    date: validDate,
                    hours: Number(s.durationHours) || 0,
                    isOverdue: isOverdueItem,
                };
            })
            .filter((row: any) => {
                if (techListFreqFilter !== 'ALL' && row.freqLabel !== techListFreqFilter) return false;
                if (techListSearch.trim()) {
                    const q = techListSearch.toLowerCase();
                    return (
                        row.title.toLowerCase().includes(q) ||
                        row.pmCode.toLowerCase().includes(q) ||
                        row.assetName.toLowerCase().includes(q) ||
                        row.assetCode.toLowerCase().includes(q)
                    );
                }
                return true;
            })
            .sort((a: any, b: any) => {
                if (!a.date && !b.date) return 0;
                if (!a.date) return 1;
                if (!b.date) return -1;
                return a.date.getTime() - b.date.getTime();
            });

        return list;
    }, [inspectedTech, schedules, itemTechOverrides, itemDateOverrides, scheduleSlNoMap, techListFreqFilter, techListSearch]);

    React.useEffect(() => {
        if (!initialScheduleId || !schedules || schedules.length === 0) return;
        const sched = schedules.find((s: any) => s.id === initialScheduleId);
        if (!sched) return;

        const targetDay = initialDate || (sched.nextDueDate ? new Date(sched.nextDueDate) : new Date());
        if (!isNaN(targetDay.getTime())) {
            setCurrentMonth(targetDay);
            const matchedItem = getInstancesForDay(targetDay).find(
                (item: any) => item.scheduleId === initialScheduleId || item.id === initialScheduleId
            );
            if (matchedItem) {
                setSelectedWorkOrder(matchedItem);
            }
        }
        onConsumeInitialSchedule?.();
    }, [initialScheduleId, initialDate, schedules]);

    // A day is over capacity when one technician has more PM hours that day than a work day (8h).
    const TECH_DAY_HOURS = 8;
    const isTechOverloaded = (items: any[]): boolean => {
        const perTech = new Map<string, number>();
        items.forEach((it: any) => {
            if (!it.techId) return;
            perTech.set(it.techId, (perTech.get(it.techId) || 0) + (Number(it.durationNum) || 0));
        });
        return Array.from(perTech.values()).some(h => h > TECH_DAY_HOURS);
    };

    // Generate schedule instances for a given date from real backend schedules ONLY
    const getInstancesForDay = (day: Date) => {
        const dayOfMonth = day.getDate();
        const dayOfWeek = day.getDay(); // 0 is Sunday, 1 is Monday
        const dayKey = format(day, 'yyyy-MM-dd');

        // Every occurrence of each schedule on this day: its next due date (or where it was
        // dragged to) and the repeats after it, using the same rule as the server.
        const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate());
        const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999);
        const directMatches = (schedules || []).filter((s: any) => {
            if (s.status === 'PAUSED' || s.isActive === false) {
                // Paused PMs only show where they stopped, not as repeats.
                if (!s.nextDueDate) return false;
                return isSameDay(new Date(s.nextDueDate), day);
            }
            const overrideDate = itemDateOverrides[s.id];
            const firstDue = overrideDate ? new Date(`${overrideDate}T00:00:00`) : null;
            return pmUpcomingBetween(s, dayStart, dayEnd, firstDue, 1).length > 0;
        });
        void dayKey;

        const items: any[] = [];

        // Real matched schedules from the backend
        directMatches.forEach((s: any) => {
            const tag: 'D' | 'W' | 'M' | 'Q' | 'H' | 'Y' = pmFrequencyCode(s) || 'M';

            const techOverride = itemTechOverrides[s.id];
            const techName = techOverride ? techOverride.name : (s.assignedTo?.user?.name || s.assignedTo?.name || 'Unassigned');
            const techInitials = techOverride ? techOverride.initials : (techName.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase() || 'UN');
            const techId = techOverride ? techOverride.id : (s.assignedToId || s.assignedTo?.id);
            const slNo = scheduleSlNoMap.get(s.id) || 1;

            const isItemOverdue = s.status === 'OVERDUE' || (isPast(day) && !isToday(day) && s.status !== 'COMPLETED');
            const overdueDays = isItemOverdue ? Math.max(1, differenceInCalendarDays(new Date(), day)) : 0;
            const assetObj = s.asset || (assets || []).find((a: any) => a.id === s.assetId);
            const deferralInfo = getAssetDeferralInfo(assetObj, [s]);
            // Only the next due occurrence (or where it was dragged to) is the "real" one:
            // the repeats after it are projections and must not inherit its reschedule/defer tags.
            const overrideDate = itemDateOverrides[s.id];
            const firstDue = overrideDate ? new Date(`${overrideDate}T00:00:00`) : (s.nextDueDate ? new Date(s.nextDueDate) : null);
            const isFirstOccurrence = Boolean(firstDue && isSameDay(firstDue, day));

            items.push({
                id: s.id,
                scheduleId: s.id,
                schedule: s,
                slNo,
                tag,
                assetCode: s.asset?.barCode || s.asset?.model || '',
                assetName: s.asset?.name || '—',
                time: s.dueDateTime || '',
                duration: s.durationHours ? formatDuration(s.durationHours) : '',
                durationNum: Number(s.durationHours) || 0,
                techInitials,
                techName,
                techId,
                isOverdue: isItemOverdue && !deferralInfo?.isDeferred,
                overdueDays,
                isFirstOccurrence,
                deferralBadge: isFirstOccurrence && deferralInfo?.isDeferred ? deferralInfo.badgeLabel : null,
                deferralDetail: isFirstOccurrence && deferralInfo?.isDeferred ? deferralInfo.durationDetail : null,
                isPriority: s.priority === 'HIGH' || s.priority === 'CRITICAL',
                taskTitle: s.woTitle || s.name || 'Inspection',
                date: day,
                location: s.location?.name || s.asset?.location?.name || ''
            });
        });

        const enrichedItems = items;

        // 4. Apply all interactive sidebar filters
        return enrichedItems.filter(item => {
            const s = item.schedule;

            // Search query filter
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const pmCode = formatPMIdentification(item).toLowerCase();
                const matchSearch =
                    pmCode.includes(q) ||
                    (item.assetCode && item.assetCode.toLowerCase().includes(q)) ||
                    (item.assetName && item.assetName.toLowerCase().includes(q)) ||
                    (item.taskTitle && item.taskTitle.toLowerCase().includes(q)) ||
                    (item.techName && item.techName.toLowerCase().includes(q));
                if (!matchSearch) return false;
            }

            // Location filter (matches selected location or any of its child locations)
            if (locationFilter !== 'ALL') {
                const allowedIds = locationTreeData.descendantsById.get(locationFilter);
                const sLocId = s?.locationId || s?.asset?.locationId || s?.asset?.location?.id;
                const matchLoc = allowedIds
                    ? Boolean(sLocId && allowedIds.has(sLocId))
                    : sLocId === locationFilter;
                if (!matchLoc) return false;
            }

            // Asset filter (matches selected machine or any of its sub-assemblies/components)
            if (assetFilter !== 'ALL') {
                const allowedAssetIds = assetTreeData.descendantsById.get(assetFilter);
                const sAssetId = s?.assetId || s?.asset?.id;
                const matchAsset = allowedAssetIds
                    ? Boolean((sAssetId && allowedAssetIds.has(sAssetId)) || item.assetCode === assetFilter)
                    : (sAssetId === assetFilter || item.assetCode === assetFilter);
                if (!matchAsset) return false;
            }

            // Segment filter
            if (segmentFilter !== 'ALL') {
                const assetObj = s?.asset || (assets || []).find((a: any) => a.id === s?.assetId || a.barCode === item.assetCode);
                const segMeta = resolveAssetSegment(assetObj, item);
                if (segMeta?.code !== segmentFilter) return false;
            }

            // Status filter
            if (statusFilter !== 'ALL') {
                if (statusFilter === 'ACTIVE') {
                    if (item.isOverdue || s?.status === 'COMPLETED' || s?.status === 'PAUSED') return false;
                } else if (statusFilter === 'OVERDUE') {
                    if (!item.isOverdue && s?.status !== 'OVERDUE') return false;
                }
            }

            // Technician filter (clicking a tech in the sidebar)
            if (selectedTechFilter) {
                const matchTech =
                    item.techId === selectedTechFilter ||
                    item.techName === selectedTechFilter;
                if (!matchTech) return false;
            }

            // Frequency filter (clicking a frequency pill)
            if (activeFrequencyFilter) {
                if (activeFrequencyFilter === 'Priority') return Boolean(item.isPriority);
                if (activeFrequencyFilter === 'Overdue') return Boolean(item.isOverdue);
                if (activeFrequencyFilter === 'OverCapacity') {
                    return isTechOverloaded(enrichedItems);
                }
                const code =
                    activeFrequencyFilter === 'Daily' ? 'D' :
                    activeFrequencyFilter === 'Weekly' ? 'W' :
                    activeFrequencyFilter === 'Monthly' ? 'M' :
                    activeFrequencyFilter === 'Quarterly' ? 'Q' :
                    activeFrequencyFilter === 'Half-yearly' ? 'H' :
                    activeFrequencyFilter === 'Yearly' ? 'Y' : null;
                if (code && item.tag !== code && item.secondaryTag !== code) {
                    return false;
                }
            }

            return true;
        });
    };

    const handlePrint = () => {
        window.print();
    };

    const handleExportCSV = () => {
        const rows = [
            ['Date', 'PM ID', 'Asset Code', 'Asset Name', 'Frequency', 'Duration', 'Technician', 'Status']
        ];
        calendarDays.forEach(day => {
            const instances = getInstancesForDay(day);
            instances.forEach(inst => {
                const pmId = formatPMIdentification(inst);
                rows.push([
                    format(day, 'yyyy-MM-dd'),
                    pmId,
                    inst.assetCode,
                    inst.assetName,
                    inst.tag,
                    inst.duration,
                    inst.techName,
                    inst.isOverdue ? 'OVERDUE' : 'SCHEDULED'
                ]);
            });
        });
        const csvContent = "data:text/csv;charset=utf-8," + rows.map(e => e.join(",")).join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `PM_Calendar_${format(currentMonth, 'MMMM_yyyy')}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const renderWorkOrderCard = (item: any, isModal = false) => {
        const isOverdue = Boolean(item.isOverdue);
        const isBundled = Boolean(item.isBundled);
        const pmId = formatPMIdentification(item);

        const colorCfg = 
            item.tag === 'D' ? EXACT_FREQUENCY_COLORS.Daily :
            item.tag === 'W' ? EXACT_FREQUENCY_COLORS.Weekly :
            item.tag === 'M' ? EXACT_FREQUENCY_COLORS.Monthly :
            item.tag === 'Q' ? EXACT_FREQUENCY_COLORS.Quarterly :
            item.tag === 'H' ? EXACT_FREQUENCY_COLORS['Half-yearly'] :
            item.tag === 'Y' ? EXACT_FREQUENCY_COLORS.Yearly : EXACT_FREQUENCY_COLORS.Daily;

        const secondaryColorCfg = item.secondaryTag ? (
            item.secondaryTag === 'D' ? EXACT_FREQUENCY_COLORS.Daily :
            item.secondaryTag === 'W' ? EXACT_FREQUENCY_COLORS.Weekly :
            item.secondaryTag === 'M' ? EXACT_FREQUENCY_COLORS.Monthly :
            item.secondaryTag === 'Q' ? EXACT_FREQUENCY_COLORS.Quarterly :
            item.secondaryTag === 'H' ? EXACT_FREQUENCY_COLORS['Half-yearly'] :
            item.secondaryTag === 'Y' ? EXACT_FREQUENCY_COLORS.Yearly : EXACT_FREQUENCY_COLORS.Daily
        ) : null;

        const techBg = getTechColor(item.techInitials, item.techName);

        const cardCleanId = item.scheduleId || (item.id ? String(item.id).split('__')[0] : null);
        const cardAudits = getRescheduleAudits(cardCleanId || item.id);
        const latestAudit = cardAudits[cardAudits.length - 1];
        // A reschedule belongs to one occurrence: the day it was moved to (or, without a
        // recorded target, the next due one). Projected repeats are not "rescheduled".
        const auditMatchesThisDay = latestAudit?.newDueDate && item.date
            ? isSameDay(new Date(latestAudit.newDueDate), new Date(item.date))
            : item.isFirstOccurrence !== false;
        const isRescheduled = Boolean(
            item.isRescheduled ||
            (cardAudits.length > 0 && auditMatchesThisDay) ||
            (item.schedule?.rescheduledFrom && item.isFirstOccurrence !== false)
        );

        const overdueDays = item.overdueDays || (isOverdue && item.date ? Math.max(1, differenceInCalendarDays(new Date(), new Date(item.date))) : 0);
        const overdueBadgeLabel = overdueDays > 0 ? `${item.tag} +${overdueDays}d` : `${item.tag}+`;
        const rescheduleTooltipPart = isRescheduled ? `\n🔄 Rescheduled: ${latestAudit?.reason || 'Revised schedule'}${latestAudit?.newDueDate ? ` (to ${format(new Date(latestAudit.newDueDate), 'MMM d')})` : ''}` : '';
        const tooltipText = `${pmId} · ${item.assetCode} (${item.assetName})\n${colorCfg.label} PM: ${item.taskTitle}\n${[item.time, item.duration, item.techName].filter(Boolean).join(' · ')}${isOverdue ? `\n⚠️ Overdue: ${overdueBadgeLabel} (${overdueDays} days past due)` : ''}${rescheduleTooltipPart}`;

        const tooltipBg = isOverdue ? '#fdf2f2' : colorCfg.cardBg;
        const tooltipBorder = isOverdue ? '#e11d48' : colorCfg.hex;
        const tooltipColor = isOverdue 
            ? '#881337' 
            : item.tag === 'W' 
            ? '#14381b' 
            : item.tag === 'M' 
            ? '#4d2c0e' 
            : item.tag === 'Q' 
            ? '#2a1659' 
            : item.tag === 'H' 
            ? '#0f3637' 
            : item.tag === 'Y' 
            ? '#4a1515' 
            : '#14244d';

        const isDragged = draggedItem?.id === item.id;
        const isDragOverThisCard = dragOverCardId === item.id;

        return (
            <div 
                key={item.id}
                draggable={true}
                onDragStart={(e) => {
                    setDraggedItem(item);
                    e.dataTransfer.setData('text/plain', item.id);
                    e.dataTransfer.setData('application/json', JSON.stringify({
                        id: item.id,
                        pmId: pmId,
                        assetCode: item.assetCode,
                        tag: item.tag,
                        taskTitle: item.taskTitle,
                        techName: item.techName,
                        techInitials: item.techInitials,
                        durationNum: item.durationNum
                    }));
                    e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                    setDraggedItem(null);
                    setDragOverDayKey(null);
                    setDragOverTechId(null);
                    setDragOverCardId(null);
                }}
                onDragOver={(e) => {
                    if (draggedTech) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                        if (dragOverCardId !== item.id) setDragOverCardId(item.id);
                    }
                }}
                onDragLeave={() => {
                    if (dragOverCardId === item.id) setDragOverCardId(null);
                }}
                onDrop={(e) => {
                    if (draggedTech) {
                        e.preventDefault();
                        handleAssignCardToTech(item, draggedTech);
                    }
                }}
                onClick={(e) => {
                    e.stopPropagation();
                    setSelectedWorkOrder(item);
                }}
                data-hover-tooltip={`${tooltipText}\n⠿ Drag card to reschedule date or assign technician`}
                data-tooltip-bg={tooltipBg}
                data-tooltip-border={tooltipBorder}
                data-tooltip-accent={isOverdue ? '#e11d48' : colorCfg.hex}
                data-tooltip-color={tooltipColor}
                data-tooltip-badge={isOverdue ? 'Overdue PM' : pmId}
                data-tooltip-badge-bg={isOverdue ? '#e11d48' : colorCfg.hex}
                className={cn(
                    "group relative transition-all cursor-grab active:cursor-grabbing select-none shrink-0 overflow-hidden",
                    isModal
                        ? "rounded-lg py-2 px-3 pl-3.5 shadow-2xs hover:shadow-xs"
                        : "rounded-md h-6 pl-2 pr-1 flex items-center gap-1 hover:brightness-[0.97]",
                    isModal && isOverdue
                        ? "border-2 border-rose-400 dark:border-rose-500"
                        : isBundled
                        ? "border border-dashed border-[#dd903a]"
                        : "border",
                    isModal && "hover:border-primary/50 hover:shadow-sm",
                    isDragged && "opacity-35 scale-95 border-dashed border-primary ring-2 ring-primary/40",
                    isDragOverThisCard && "ring-2 ring-emerald-500 scale-102 bg-emerald-50/50"
                )}
                style={{
                    backgroundColor: colorCfg.cardBg,
                    borderColor: isOverdue ? '#f87171' : isBundled ? '#dd903a' : colorCfg.cardBorder,
                }}
            >
                {!isModal ? (
                    <>
                        <span className="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-md pointer-events-none" style={{ backgroundColor: isOverdue ? '#e11d48' : colorCfg.hex }} />
                        <span
                            className="w-4 h-4 rounded text-white flex items-center justify-center text-[9px] font-semibold shrink-0"
                            style={{ backgroundColor: colorCfg.hex }}
                        >
                            {item.tag}
                        </span>
                        <span className="text-[11px] font-semibold text-foreground truncate min-w-0">
                            {pmId}
                        </span>
                        <span className="text-[11px] text-muted-foreground truncate min-w-0 flex-1">
                            {item.assetCode}
                        </span>
                        {item.isPriority && <span className="text-[9px] text-[#dd903a] shrink-0" title="High priority">▲</span>}
                        {isRescheduled && <RotateCcw className="w-3 h-3 text-amber-600 shrink-0" aria-label="Rescheduled" />}
                        {item.deferralBadge && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" title={item.deferralDetail || item.deferralBadge} />}
                        {isOverdue && <span className="text-[10px] font-semibold text-rose-600 shrink-0">+{overdueDays}d</span>}
                        <span
                            className="w-4 h-4 rounded-full text-white text-[8px] font-semibold flex items-center justify-center shrink-0"
                            style={{ backgroundColor: techBg }}
                        >
                            {item.techInitials}
                        </span>
                    </>
                ) : (<>
                {/* Left Curved Solid Accent Bar */}
                <span 
                    className={cn(
                        "absolute left-0 top-0 bottom-0 rounded-l-xl pointer-events-none",
                        isModal ? "w-1.5" : "w-1"
                    )}
                    style={{ backgroundColor: colorCfg.hex }} 
                />

                {/* Line 1: Frequency Badges + PM ID + Priority + Right-aligned Status & Tech Avatar */}
                <div className="flex items-center justify-between gap-1 leading-none">
                    <div className="flex items-center gap-1 min-w-0">
                        {/* Primary Badge */}
                        <span 
                            className={cn(
                                "rounded-[4px] text-white flex items-center justify-center font-semibold shrink-0 shadow-2xs",
                                isModal ? "w-5 h-5 text-[10px]" : "w-4 h-4 text-[9px]"
                            )}
                            style={{ backgroundColor: colorCfg.hex }}
                        >
                            {item.tag}
                        </span>

                        {/* Secondary Badge (e.g. Bundled D or W) */}
                        {secondaryColorCfg && (
                            <span 
                                className={cn(
                                    "rounded-[4px] text-white flex items-center justify-center font-semibold shrink-0 shadow-2xs",
                                    isModal ? "w-5 h-5 text-[10px]" : "w-4 h-4 text-[9px]"
                                )}
                                style={{ backgroundColor: secondaryColorCfg.hex }}
                            >
                                {item.secondaryTag}
                            </span>
                        )}

                        {/* PM Identification strictly formatted as SL. NO_PM TYPE_FREQUENCY_ESTIMATED TIME(HRS) */}
                        <span 
                            className={cn(
                                "font-semibold text-slate-800 dark:text-slate-100 tracking-tight whitespace-nowrap ml-0.5 truncate",
                                isModal ? "text-xs sm:text-[13px]" : "text-[10px] sm:text-[10.5px]"
                            )}
                            title={`PM ID: ${pmId}`}
                        >
                            {pmId}
                        </span>

                        {isModal && (
                            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate ml-1.5 hidden sm:inline">
                                · {item.assetCode} ({item.taskTitle || item.assetName})
                            </span>
                        )}

                        {/* Priority Indicator */}
                        {item.isPriority && (
                            <span className="text-[#dd903a] text-[9.5px] font-semibold shrink-0 ml-0.5" title="High Priority">
                                ▲
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                        {/* Rescheduled Tag */}
                        {isRescheduled && (
                            <span 
                                className="px-1 py-0.2 rounded bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40 text-[8px] font-semibold uppercase tracking-wider flex items-center gap-0.5 shrink-0 shadow-2xs"
                                title={`Rescheduled: ${latestAudit?.reason || 'Revised schedule'}`}
                            >
                                <RotateCcw className="w-2.5 h-2.5" />
                                {isModal && <span>Rescheduled</span>}
                            </span>
                        )}

                        {/* Bundled Play Icon */}
                        {isBundled && (
                            <span 
                                className="w-3.5 h-3.5 rounded-[4px] bg-[#507fe6] text-white flex items-center justify-center text-[7.5px] font-semibold shrink-0 shadow-2xs" 
                                title="Bundled with daily"
                            >
                                ▶
                            </span>
                        )}

                        {/* Deferred Machine Badge (e.g. Deferred · 2w) */}
                        {item.deferralBadge && (
                            <span
                                className="px-1 py-0.2 rounded bg-amber-600 text-white font-semibold text-[8px] leading-tight shrink-0 shadow-2xs whitespace-nowrap"
                                title={item.deferralDetail || item.deferralBadge}
                            >
                                {item.deferralBadge}
                            </span>
                        )}

                        {/* Overdue Badge: Frequency + Overdue Days (e.g. W +14d) */}
                        {isOverdue && (
                            <span
                                className="px-1 py-0.2 rounded bg-rose-600 text-white font-semibold text-[8.5px] leading-tight shrink-0 shadow-2xs whitespace-nowrap"
                                title={`Overdue by ${overdueDays} day(s)`}
                            >
                                {overdueBadgeLabel}
                            </span>
                        )}

                        {/* Tech Circle Avatar (Always visible on Line 1) */}
                        <span 
                            className={cn(
                                "rounded-full text-white font-semibold flex items-center justify-center shrink-0 shadow-2xs ml-0.5",
                                isModal ? "w-6 h-6 text-[9.5px]" : "w-4.5 h-4.5 text-[8.5px]"
                            )}
                            style={{ backgroundColor: techBg }}
                            title={`Assigned Technician: ${item.techName}`}
                        >
                            {item.techInitials}
                        </span>
                    </div>
                </div>

                {/* Line 2: Asset Code · Time & Duration */}
                <div className={cn(
                    "flex items-center justify-between gap-1 leading-none text-slate-500 dark:text-slate-400",
                    isModal ? "mt-1.5 text-xs" : "mt-0.5 text-[9.5px] font-medium"
                )}>
                    <span className="truncate">
                        {item.assetCode && <span className="font-semibold text-slate-700 dark:text-slate-200">{item.assetCode} · </span>}
                        {[item.time, item.duration, item.techName].filter(Boolean).join(' · ')}
                    </span>
                </div>
                </>)}
            </div>
        );
    };

    const popoverInstances = useMemo(() => {
        if (!activePopoverDay) return [];
        const all = getInstancesForDay(activePopoverDay);
        if (!popoverSearchQuery.trim()) return all;
        const q = popoverSearchQuery.toLowerCase();
        return all.filter(item => 
            (item.assetCode && item.assetCode.toLowerCase().includes(q)) ||
            (item.assetName && item.assetName.toLowerCase().includes(q)) ||
            (item.taskTitle && item.taskTitle.toLowerCase().includes(q)) ||
            (item.techName && item.techName.toLowerCase().includes(q))
        );
    }, [activePopoverDay, popoverSearchQuery, activeFrequencyFilter, schedules, itemDateOverrides, itemTechOverrides, searchQuery, locationFilter, assetFilter, segmentFilter, statusFilter, selectedTechFilter]);

    const popoverTotalHours = useMemo(() => {
        return popoverInstances.reduce((acc, curr: any) => acc + (curr.durationNum || 0), 0);
    }, [popoverInstances]);

    return (
        <div className="flex-1 flex overflow-hidden bg-background">
            {/* LEFT SIDEBAR: Frequency Filters & Technicians Capacity */}
            {isSidebarOpen ? (
                <div className="w-52 lg:w-56 border-r border-border bg-card flex flex-col shrink-0 overflow-y-auto custom-scrollbar transition-all">
                    {/* 1. Frequency Section */}
                    <div className="p-2 sm:p-2.5 border-b border-border space-y-1">
                        <div className="flex items-center justify-between mb-0.5 px-0.5">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Frequency</span>
                            <button 
                                onClick={() => setIsSidebarOpen(false)}
                                className="text-[10px] text-primary font-bold hover:underline cursor-pointer flex items-center gap-0.5"
                                title="Collapse Sidebar"
                            >
                                <span>hide</span>
                                <span>◀</span>
                            </button>
                        </div>
                        <div className="space-y-1">
                            {Object.entries(frequencyCounts).map(([freqName, count]) => {
                                const colorCfg = EXACT_FREQUENCY_COLORS[freqName as keyof typeof EXACT_FREQUENCY_COLORS] || EXACT_FREQUENCY_COLORS.Daily;
                                const isSelected = activeFrequencyFilter === freqName;
                                const textColor = freqName === 'Weekly' ? '#14381b' : freqName === 'Monthly' ? '#4d2c0e' : freqName === 'Quarterly' ? '#2a1659' : freqName === 'Half-yearly' ? '#0f3637' : freqName === 'Yearly' ? '#4a1515' : '#14244d';

                                return (
                                    <button
                                        key={freqName}
                                        onClick={() => setActiveFrequencyFilter(prev => prev === freqName ? null : freqName)}
                                        data-hover-tooltip={`Filter by ${freqName} (${count} scheduled PMs)`}
                                        data-tooltip-bg={colorCfg.cardBg}
                                        data-tooltip-border={colorCfg.hex}
                                        data-tooltip-accent={colorCfg.hex}
                                        data-tooltip-color={textColor}
                                        data-tooltip-badge={freqName}
                                        data-tooltip-badge-bg={colorCfg.hex}
                                        className={cn(
                                            "w-full flex items-center justify-between px-2.5 py-1 rounded-lg border text-xs font-semibold transition-all cursor-pointer shadow-2xs",
                                            isSelected 
                                                ? "bg-card border-primary ring-2 ring-primary/40 shadow-xs font-bold" 
                                                : "bg-card hover:bg-slate-50/80 dark:hover:bg-slate-800/40 border-slate-200/90 dark:border-border text-foreground"
                                        )}
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span 
                                                className="w-3.5 h-3.5 rounded-[4px] shrink-0 shadow-2xs" 
                                                style={{ backgroundColor: colorCfg.hex }} 
                                            />
                                            <span className="text-xs font-semibold text-foreground/90 truncate">{freqName}</span>
                                        </div>
                                        <span className="text-xs font-medium text-muted-foreground shrink-0 ml-1">
                                            {count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* 2. Search & Filter Section */}
                    <div className="p-2 sm:p-2.5 border-b border-border space-y-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">Search &amp; Filter</span>
                        <div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <input 
                                type="text"
                                placeholder="Search..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-8 pr-2 py-1 bg-muted/40 border border-border rounded-lg text-xs outline-none focus:border-primary transition-all font-medium"
                            />
                        </div>

                        <div ref={locDropdownRef} className="relative">
                            <button
                                type="button"
                                onClick={() => setIsLocDropdownOpen((prev) => !prev)}
                                title={
                                    locationFilter === 'ALL'
                                        ? 'Filter by location (hierarchical)'
                                        : locationTreeData.flatTree.find((i) => i.loc.id === locationFilter)?.fullPath || 'Selected location'
                                }
                                className={cn(
                                    "w-full px-2 py-1 bg-muted/40 hover:bg-muted/70 border rounded-lg text-xs font-semibold flex items-center justify-between gap-1.5 transition-colors cursor-pointer",
                                    locationFilter !== 'ALL' ? "border-primary/50 text-foreground bg-primary/5" : "border-border text-foreground"
                                )}
                            >
                                <span className="flex items-center gap-1.5 min-w-0 truncate">
                                    <MapPin className="w-3 h-3 text-muted-foreground shrink-0" />
                                    <span className="truncate">
                                        {locationFilter === 'ALL'
                                            ? 'All locations'
                                            : locationTreeData.byId.get(locationFilter)?.name || 'Selected location'}
                                    </span>
                                </span>
                                <ChevronDown className={cn("w-3.5 h-3.5 text-muted-foreground shrink-0 transition-transform", isLocDropdownOpen && "rotate-180")} />
                            </button>

                            {isLocDropdownOpen && (
                                <div className="absolute left-0 right-0 mt-1 z-50 bg-card border border-border rounded-xl shadow-lg overflow-hidden flex flex-col max-h-72 min-w-[230px]">
                                    {/* Sticky Search Inside Location Picker */}
                                    <div className="p-1.5 border-b border-border bg-muted/30 shrink-0">
                                        <div className="relative">
                                            <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                            <input
                                                type="text"
                                                value={locSearchQuery}
                                                onChange={(e) => setLocSearchQuery(e.target.value)}
                                                placeholder="Search site, building, room..."
                                                autoFocus
                                                className="w-full pl-6 pr-6 py-1 bg-background border border-border rounded-lg text-[11px] font-medium outline-none focus:border-primary"
                                            />
                                            {locSearchQuery && (
                                                <button
                                                    type="button"
                                                    onClick={() => setLocSearchQuery('')}
                                                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                                                >
                                                    <X className="w-3 h-3" />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Hierarchical Location List */}
                                    <div className="overflow-y-auto custom-scrollbar py-1">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setLocationFilter('ALL');
                                                setIsLocDropdownOpen(false);
                                                setLocSearchQuery('');
                                            }}
                                            className={cn(
                                                "w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 hover:bg-muted/70 transition-colors cursor-pointer",
                                                locationFilter === 'ALL' ? "bg-primary/10 text-primary font-bold" : "text-foreground font-semibold"
                                            )}
                                        >
                                            <span>All locations</span>
                                            {locationFilter === 'ALL' && <Check className="w-3.5 h-3.5 shrink-0" />}
                                        </button>

                                        {filteredLocationTree.length === 0 ? (
                                            <div className="px-3 py-4 text-center text-[11px] text-muted-foreground">
                                                No locations match "{locSearchQuery}"
                                            </div>
                                        ) : (
                                            filteredLocationTree.map(({ loc, depth, parentPath, fullPath }) => {
                                                const isSelected = locationFilter === loc.id;
                                                const isSearching = Boolean(locSearchQuery.trim());
                                                return (
                                                    <button
                                                        key={loc.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setLocationFilter(loc.id);
                                                            setIsLocDropdownOpen(false);
                                                            setLocSearchQuery('');
                                                        }}
                                                        title={fullPath}
                                                        style={{ paddingLeft: isSearching ? '10px' : `${10 + depth * 12}px` }}
                                                        className={cn(
                                                            "w-full pr-2.5 py-1.5 text-left flex items-center justify-between gap-1.5 hover:bg-muted/70 transition-colors cursor-pointer",
                                                            isSelected ? "bg-primary/10 text-primary" : "text-foreground"
                                                        )}
                                                    >
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center gap-1.5">
                                                                {!isSearching && depth > 0 && (
                                                                    <span className="text-[10px] text-muted-foreground/60 font-mono shrink-0">└</span>
                                                                )}
                                                                <span className={cn(
                                                                    "text-[9px] font-extrabold px-1 py-0.2 rounded shrink-0",
                                                                    depth === 0
                                                                        ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                                                        : depth === 1
                                                                            ? "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300"
                                                                            : depth === 2
                                                                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                                                                : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                                                )}>
                                                                    L{depth + 1}
                                                                </span>
                                                                <span className={cn("text-xs truncate", isSelected ? "font-bold" : "font-medium")}>
                                                                    {loc.name}
                                                                </span>
                                                            </div>
                                                            {parentPath && (
                                                                <div className="text-[10px] text-muted-foreground truncate pl-6">
                                                                    {parentPath}
                                                                </div>
                                                            )}
                                                        </div>
                                                        {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-primary" />}
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div ref={assetDropdownRef} className="relative">
                            <button
                                type="button"
                                onClick={() => setIsAssetDropdownOpen((prev) => !prev)}
                                title={
                                    assetFilter === 'ALL'
                                        ? 'Filter by asset (hierarchical)'
                                        : assetTreeData.flatTree.find((i) => i.asset.id === assetFilter)?.fullPath || 'Selected asset'
                                }
                                className={cn(
                                    "w-full px-2 py-1 bg-muted/40 hover:bg-muted/70 border rounded-lg text-xs font-semibold flex items-center justify-between gap-1.5 transition-colors cursor-pointer",
                                    assetFilter !== 'ALL' ? "border-primary/50 text-foreground bg-primary/5" : "border-border text-foreground"
                                )}
                            >
                                <span className="flex items-center gap-1.5 min-w-0 truncate">
                                    <Box className="w-3 h-3 text-muted-foreground shrink-0" />
                                    <span className="truncate">
                                        {assetFilter === 'ALL'
                                            ? 'All assets'
                                            : assetTreeData.byId.get(assetFilter)?.name || 'Selected asset'}
                                    </span>
                                </span>
                                <ChevronDown className={cn("w-3.5 h-3.5 text-muted-foreground shrink-0 transition-transform", isAssetDropdownOpen && "rotate-180")} />
                            </button>

                            {isAssetDropdownOpen && (
                                <div className="absolute left-0 right-0 mt-1 z-50 bg-card border border-border rounded-xl shadow-lg overflow-hidden flex flex-col max-h-72 min-w-[240px]">
                                    {/* Sticky Search Inside Asset Picker */}
                                    <div className="p-1.5 border-b border-border bg-muted/30 shrink-0">
                                        <div className="relative">
                                            <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                            <input
                                                type="text"
                                                value={assetSearchQuery}
                                                onChange={(e) => setAssetSearchQuery(e.target.value)}
                                                placeholder="Search machine, sub-asset, location..."
                                                autoFocus
                                                className="w-full pl-6 pr-6 py-1 bg-background border border-border rounded-lg text-[11px] font-medium outline-none focus:border-primary"
                                            />
                                            {assetSearchQuery && (
                                                <button
                                                    type="button"
                                                    onClick={() => setAssetSearchQuery('')}
                                                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                                                >
                                                    <X className="w-3 h-3" />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Hierarchical Asset List */}
                                    <div className="overflow-y-auto custom-scrollbar py-1">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setAssetFilter('ALL');
                                                setIsAssetDropdownOpen(false);
                                                setAssetSearchQuery('');
                                            }}
                                            className={cn(
                                                "w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 hover:bg-muted/70 transition-colors cursor-pointer",
                                                assetFilter === 'ALL' ? "bg-primary/10 text-primary font-bold" : "text-foreground font-semibold"
                                            )}
                                        >
                                            <span>All assets</span>
                                            {assetFilter === 'ALL' && <Check className="w-3.5 h-3.5 shrink-0" />}
                                        </button>

                                        {filteredAssetTree.length === 0 ? (
                                            <div className="px-3 py-4 text-center text-[11px] text-muted-foreground">
                                                No assets match "{assetSearchQuery}"
                                            </div>
                                        ) : (
                                            filteredAssetTree.map(({ asset, depth, parentPath, fullPath, locationName }) => {
                                                const isSelected = assetFilter === asset.id;
                                                const isSearching = Boolean(assetSearchQuery.trim());
                                                return (
                                                    <button
                                                        key={asset.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setAssetFilter(asset.id);
                                                            setIsAssetDropdownOpen(false);
                                                            setAssetSearchQuery('');
                                                        }}
                                                        title={locationName ? `${fullPath} (${locationName})` : fullPath}
                                                        style={{ paddingLeft: isSearching ? '10px' : `${10 + depth * 12}px` }}
                                                        className={cn(
                                                            "w-full pr-2.5 py-1.5 text-left flex items-center justify-between gap-1.5 hover:bg-muted/70 transition-colors cursor-pointer",
                                                            isSelected ? "bg-primary/10 text-primary" : "text-foreground"
                                                        )}
                                                    >
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center gap-1.5">
                                                                {!isSearching && depth > 0 && (
                                                                    <span className="text-[10px] text-muted-foreground/60 font-mono shrink-0">└</span>
                                                                )}
                                                                <span className={cn(
                                                                    "text-[9px] font-extrabold px-1 py-0.2 rounded shrink-0",
                                                                    depth === 0
                                                                        ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                                                        : depth === 1
                                                                            ? "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300"
                                                                            : depth === 2
                                                                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                                                                : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                                                )}>
                                                                    T{depth + 1}
                                                                </span>
                                                                <span className={cn("text-xs truncate", isSelected ? "font-bold" : "font-medium")}>
                                                                    {asset.name}
                                                                </span>
                                                            </div>
                                                            {(parentPath || locationName) && (
                                                                <div className="text-[10px] text-muted-foreground truncate pl-6">
                                                                    {[parentPath, locationName ? `In: ${locationName}` : ''].filter(Boolean).join(' · ')}
                                                                </div>
                                                            )}
                                                        </div>
                                                        {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-primary" />}
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        <select 
                            value={segmentFilter}
                            onChange={(e) => setSegmentFilter(e.target.value)}
                            className="w-full px-2 py-1 bg-muted/40 border border-border rounded-lg text-xs font-semibold outline-none cursor-pointer"
                        >
                            <option value="ALL">All segments</option>
                            {ASSET_SEGMENTS.map(s => (
                                <option key={s.code} value={s.code}>{s.code}: {s.name}</option>
                            ))}
                        </select>

                        <select 
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="w-full px-2 py-1 bg-muted/40 border border-border rounded-lg text-xs font-semibold outline-none cursor-pointer"
                        >
                            <option value="ALL">Any status</option>
                            <option value="ACTIVE">Active</option>
                            <option value="OVERDUE">Overdue Only</option>
                        </select>

                        {(searchQuery || locationFilter !== 'ALL' || assetFilter !== 'ALL' || segmentFilter !== 'ALL' || statusFilter !== 'ALL' || activeFrequencyFilter || selectedTechFilter) && (
                            <button 
                                onClick={() => {
                                    setSearchQuery('');
                                    setLocationFilter('ALL');
                                    setAssetFilter('ALL');
                                    setSegmentFilter('ALL');
                                    setStatusFilter('ALL');
                                    setActiveFrequencyFilter(null);
                                    setSelectedTechFilter(null);
                                }}
                                className="text-xs font-bold text-primary hover:underline flex items-center gap-1.5 pt-0.5 cursor-pointer"
                            >
                                <RotateCcw className="w-3 h-3" />
                                Clear filters
                            </button>
                        )}
                    </div>

                    {/* 3. Technicians Workload & Capacity */}
                    <div className="p-2 sm:p-2.5 flex-1 flex flex-col justify-between space-y-1.5">
                        <div>
                            <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Technicians</span>
                                <div className="flex items-center bg-muted/60 rounded-md p-0.5 border border-border/50">
                                    {([
                                        { id: 'day', label: 'D', title: 'Daily (8h)' },
                                        { id: 'week', label: 'W', title: 'Weekly (40h)' },
                                        { id: 'month', label: 'M', title: 'Monthly' },
                                        { id: 'all', label: 'All', title: 'All Assigned' },
                                    ] as const).map(opt => (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            title={opt.title}
                                            onClick={() => setCapacityPeriod(opt.id)}
                                            className={cn(
                                                "px-1.5 py-0.5 rounded text-[9px] font-semibold transition-all cursor-pointer",
                                                capacityPeriod === opt.id
                                                    ? "bg-card text-primary shadow-2xs"
                                                    : "text-muted-foreground hover:text-foreground"
                                            )}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="text-[10px] text-muted-foreground font-semibold mb-2">
                                {capacityWindow.label}
                            </div>
                            <div className="space-y-2">
                                {techniciansWithWorkload.map(tech => {
                                    const percentage = Math.min(100, Math.round((tech.totalHours / tech.maxHours) * 100));
                                    const isOverCapacity = tech.totalHours >= tech.maxHours;
                                    const isOverThisTech = dragOverTechId === tech.id;
                                    const isSelectedTech = selectedTechFilter === tech.id || selectedTechFilter === tech.name;

                                    return (
                                        <div 
                                            key={tech.id} 
                                            draggable={true}
                                            onClick={() => setSelectedTechFilter(prev => prev === tech.id ? null : tech.id)}
                                            onDragStart={(e) => {
                                                setDraggedTech(tech);
                                                e.dataTransfer.setData('application/tech', JSON.stringify(tech));
                                                e.dataTransfer.effectAllowed = 'copy';
                                            }}
                                            onDragEnd={() => {
                                                setDraggedTech(null);
                                                setDragOverCardId(null);
                                            }}
                                            onDragOver={(e) => {
                                                if (!draggedItem) return;
                                                e.preventDefault();
                                                e.dataTransfer.dropEffect = 'move';
                                                if (dragOverTechId !== tech.id) setDragOverTechId(tech.id);
                                            }}
                                            onDragLeave={(e) => {
                                                if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                                                if (dragOverTechId === tech.id) setDragOverTechId(null);
                                            }}
                                            onDrop={(e) => {
                                                if (!draggedItem) return;
                                                e.preventDefault();
                                                handleDropOnTech(tech);
                                            }}
                                            className={cn(
                                                "p-2 rounded-xl border transition-all cursor-pointer active:scale-98 select-none",
                                                isOverThisTech
                                                    ? "border-2 border-primary bg-primary/20 scale-[1.03] shadow-md ring-2 ring-primary/40"
                                                    : isSelectedTech
                                                    ? "border-2 border-primary bg-primary/10 shadow-xs ring-2 ring-primary/30"
                                                    : draggedItem
                                                    ? "border-primary/50 bg-primary/5 hover:bg-primary/10 border-dashed animate-pulse"
                                                    : "border-border/80 bg-muted/20 hover:bg-muted/40"
                                            )}
                                            title="Click to filter calendar cards for this technician. Or drop dragged PM card here to assign."
                                        >
                                            <div className="flex items-center justify-between mb-1">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <div 
                                                        className="w-5 h-5 rounded-full text-white font-semibold text-[9px] flex items-center justify-center shrink-0 shadow-2xs"
                                                        style={{ backgroundColor: getTechColor(tech.initials, tech.name) }}
                                                    >
                                                        {tech.initials}
                                                    </div>
                                                    <span className="text-xs font-bold text-foreground truncate">{tech.name}</span>
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0 ml-1">
                                                    <span className="text-[10px] font-bold text-muted-foreground">
                                                        {tech.totalWo} WO ({tech.totalHours.toFixed(1)}h)
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setTechListFreqFilter('ALL');
                                                            setTechListSearch('');
                                                            setInspectedTech({
                                                                id: tech.id,
                                                                userId: tech.userId,
                                                                name: tech.name,
                                                                initials: tech.initials,
                                                            });
                                                        }}
                                                        title={`View all PM works for ${tech.name} with frequency & date`}
                                                        className="p-1 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                                                    >
                                                        <ClipboardList className="w-3 h-3" />
                                                    </button>
                                                </div>
                                            </div>
                                            {/* Progress capacity bar */}
                                            <div className="w-full h-1 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                                                <div 
                                                    className={cn(
                                                        "h-full rounded-full transition-all duration-300",
                                                        isOverCapacity ? "bg-amber-500" : "bg-emerald-500"
                                                    )}
                                                    style={{ width: `${percentage}%` }}
                                                />
                                            </div>
                                            {isOverThisTech && (
                                                <div className="text-[9.5px] font-semibold text-primary mt-1 text-center bg-primary/10 rounded py-0.5 animate-bounce">
                                                    ✓ Drop to assign to {tech.name}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}

                                <div 
                                    onDragOver={(e) => {
                                        if (!draggedItem) return;
                                        e.preventDefault();
                                        e.dataTransfer.dropEffect = 'move';
                                        if (dragOverTechId !== 'unassigned') setDragOverTechId('unassigned');
                                    }}
                                    onDragLeave={(e) => {
                                        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                                        if (dragOverTechId === 'unassigned') setDragOverTechId(null);
                                    }}
                                    onDrop={(e) => {
                                        if (!draggedItem) return;
                                        e.preventDefault();
                                        handleDropOnTech({ id: 'unassigned', name: 'Unassigned', initials: '?' });
                                    }}
                                    className={cn(
                                        "p-2 rounded-xl border border-dashed transition-all cursor-pointer",
                                        dragOverTechId === 'unassigned'
                                            ? "border-2 border-primary bg-primary/20 scale-[1.03] text-foreground"
                                            : "border-border text-muted-foreground hover:bg-muted/30"
                                    )}
                                    title="Drop dragged PM card here to unassign technician"
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-1.5">
                                            <div className="w-5 h-5 rounded-full bg-muted flex items-center justify-center text-[10px] font-bold">
                                                ?
                                            </div>
                                            <span className="text-xs font-bold">Unassigned</span>
                                        </div>
                                        <span className="text-xs font-bold">0 WO</span>
                                    </div>
                                    {dragOverTechId === 'unassigned' && (
                                        <div className="text-[9.5px] font-semibold text-primary mt-1 text-center">
                                            ✓ Drop to unassign technician
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <button 
                            type="button"
                            onClick={() => onCreatePM()}
                            className="w-full mt-3 py-1.5 bg-muted/60 hover:bg-muted text-foreground text-xs font-bold rounded-xl border border-border transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                            Auto-assign
                        </button>
                    </div>
                </div>
            ) : (
                <div className="w-12 border-r border-border bg-card flex flex-col items-center py-4 shrink-0 justify-between transition-all">
                    <div className="flex flex-col items-center gap-3">
                        <button 
                            onClick={() => setIsSidebarOpen(true)}
                            className="w-8 h-8 rounded-xl bg-primary/10 text-primary hover:bg-primary hover:text-white flex items-center justify-center text-xs font-semibold transition-all cursor-pointer shadow-xs"
                            title="Expand Sidebar"
                        >
                            ▶
                        </button>
                        <div className="w-px h-6 bg-border" />
                        <div className="flex flex-col gap-2">
                            {Object.entries(EXACT_FREQUENCY_COLORS).map(([freq, cfg]) => {
                                const count = frequencyCounts[freq as keyof typeof frequencyCounts] || 0;
                                const textColor = freq === 'Weekly' ? '#14381b' : freq === 'Monthly' ? '#4d2c0e' : freq === 'Quarterly' ? '#2a1659' : freq === 'Half-yearly' ? '#0f3637' : freq === 'Yearly' ? '#4a1515' : '#14244d';
                                return (
                                    <span 
                                        key={freq}
                                        className="w-4.5 h-4.5 rounded-[5px] shrink-0 cursor-pointer transition-transform hover:scale-110 shadow-2xs"
                                        style={{ backgroundColor: cfg.hex }}
                                        data-hover-tooltip={`${freq} PM: ${count} scheduled work orders`}
                                        data-tooltip-bg={cfg.cardBg}
                                        data-tooltip-border={cfg.hex}
                                        data-tooltip-accent={cfg.hex}
                                        data-tooltip-color={textColor}
                                        data-tooltip-badge={freq}
                                        data-tooltip-badge-bg={cfg.hex}
                                        onClick={() => setActiveFrequencyFilter(prev => prev === freq ? null : freq)}
                                    />
                                );
                            })}
                        </div>
                    </div>
                    <button 
                        onClick={() => setIsSidebarOpen(true)}
                        className="text-[10px] font-semibold text-muted-foreground -rotate-90 whitespace-nowrap tracking-wider py-4 hover:text-foreground cursor-pointer"
                    >
                        FILTERS
                    </button>
                </div>
            )}

            {/* MAIN CALENDAR DISPATCH BOARD */}
            <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
                {/* Top Control Bar */}
                <div className="h-10 px-3 sm:px-4 border-b border-border bg-card flex items-center justify-between shrink-0 gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                        <button 
                            onClick={() => setCurrentMonth(new Date())}
                            className="px-2.5 py-1 border border-border hover:bg-muted text-xs font-bold rounded-lg transition-all cursor-pointer shadow-2xs shrink-0"
                        >
                            Today
                        </button>
                        <div className="flex items-center gap-1 bg-muted/40 px-1.5 py-0.5 rounded-lg border border-border/60 shrink-0">
                            <button 
                                onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                                className="p-1 hover:bg-card hover:shadow-xs rounded-md text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                                title="Previous Month"
                            >
                                <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-sm font-semibold text-foreground min-w-[100px] sm:min-w-[120px] text-center truncate">
                                {format(currentMonth, 'MMMM yyyy')}
                            </span>
                            <button 
                                onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                                className="p-1 hover:bg-card hover:shadow-xs rounded-md text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                                title="Next Month"
                            >
                                <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>

                    {/* Top Legend & Filter Group: Unified container ensuring filter badge NEVER overlaps buttons */}
                    <div className="hidden lg:flex items-center gap-2.5 shrink-0">
                        {/* Full Legend on 2xl+ */}
                        <div className="hidden 2xl:flex items-center gap-2 text-[11px] font-bold text-muted-foreground px-4 border-x border-border/80 shrink-0">
                            <button 
                                type="button"
                                onClick={() => toggleFilter('Daily')}
                                className={cn(
                                    "flex items-center gap-1.5 cursor-pointer transition-all px-2.5 py-1 rounded-xl select-none shrink-0 opacity-100",
                                    activeFrequencyFilter === 'Daily'
                                        ? "bg-[#507fe6]/20 text-[#1d4ed8] dark:text-[#93c5fd] border border-[#507fe6] ring-2 ring-[#507fe6]/60 ring-offset-1 ring-offset-card font-semibold shadow-xs brightness-110 scale-105"
                                        : "text-slate-700 dark:text-slate-300 hover:text-foreground hover:bg-muted/60 border border-transparent"
                                )}
                                data-hover-tooltip={activeFrequencyFilter === 'Daily' ? "Daily PM: Filter active (Click to reset)" : "Daily PM: Click to show only Daily PMs"}
                                data-tooltip-bg="#e8effc"
                                data-tooltip-border="#507fe6"
                                data-tooltip-accent="#507fe6"
                                data-tooltip-color="#14244d"
                                data-tooltip-badge="Daily"
                                data-tooltip-badge-bg="#507fe6"
                            >
                                <span className="w-3.5 h-3.5 rounded-[5px] text-white flex items-center justify-center text-[9px] font-semibold shrink-0" style={{ backgroundColor: '#507fe6' }}>D</span> Daily
                            </button>
                            <button 
                                type="button"
                                onClick={() => toggleFilter('Weekly')}
                                className={cn(
                                    "flex items-center gap-1.5 cursor-pointer transition-all px-2.5 py-1 rounded-xl select-none shrink-0 opacity-100",
                                    activeFrequencyFilter === 'Weekly'
                                        ? "bg-[#539b5c]/20 text-[#15803d] dark:text-[#86efac] border border-[#539b5c] ring-2 ring-[#539b5c]/60 ring-offset-1 ring-offset-card font-semibold shadow-xs brightness-110 scale-105"
                                        : "text-slate-700 dark:text-slate-300 hover:text-foreground hover:bg-muted/60 border border-transparent"
                                )}
                                data-hover-tooltip={activeFrequencyFilter === 'Weekly' ? "Weekly PM: Filter active (Click to reset)" : "Weekly PM: Click to show only Weekly PMs"}
                                data-tooltip-bg="#e4f1e8"
                                data-tooltip-border="#539b5c"
                                data-tooltip-accent="#539b5c"
                                data-tooltip-color="#14381b"
                                data-tooltip-badge="Weekly"
                                data-tooltip-badge-bg="#539b5c"
                            >
                                <span className="w-3.5 h-3.5 rounded-[5px] text-white flex items-center justify-center text-[9px] font-semibold shrink-0" style={{ backgroundColor: '#539b5c' }}>W</span> Weekly
                            </button>
                            <button 
                                type="button"
                                onClick={() => toggleFilter('Monthly')}
                                className={cn(
                                    "flex items-center gap-1.5 cursor-pointer transition-all px-2.5 py-1 rounded-xl select-none shrink-0 opacity-100",
                                    activeFrequencyFilter === 'Monthly'
                                        ? "bg-[#dd903a]/20 text-[#b45309] dark:text-[#fcd34d] border border-[#dd903a] ring-2 ring-[#dd903a]/60 ring-offset-1 ring-offset-card font-semibold shadow-xs brightness-110 scale-105"
                                        : "text-slate-700 dark:text-slate-300 hover:text-foreground hover:bg-muted/60 border border-transparent"
                                )}
                                data-hover-tooltip={activeFrequencyFilter === 'Monthly' ? "Monthly PM: Filter active (Click to reset)" : "Monthly PM: Click to show only Monthly PMs"}
                                data-tooltip-bg="#faefe1"
                                data-tooltip-border="#dd903a"
                                data-tooltip-accent="#dd903a"
                                data-tooltip-color="#4d2c0e"
                                data-tooltip-badge="Monthly"
                                data-tooltip-badge-bg="#dd903a"
                            >
                                <span className="w-3.5 h-3.5 rounded-[5px] text-white flex items-center justify-center text-[9px] font-semibold shrink-0" style={{ backgroundColor: '#dd903a' }}>M</span> Monthly
                            </button>
                            <button 
                                type="button"
                                onClick={() => toggleFilter('Quarterly')}
                                className={cn(
                                    "flex items-center gap-1.5 cursor-pointer transition-all px-2.5 py-1 rounded-xl select-none shrink-0 opacity-100",
                                    activeFrequencyFilter === 'Quarterly'
                                        ? "bg-[#8460ee]/20 text-[#6d28d9] dark:text-[#c4b5fd] border border-[#8460ee] ring-2 ring-[#8460ee]/60 ring-offset-1 ring-offset-card font-semibold shadow-xs brightness-110 scale-105"
                                        : "text-slate-700 dark:text-slate-300 hover:text-foreground hover:bg-muted/60 border border-transparent"
                                )}
                                data-hover-tooltip={activeFrequencyFilter === 'Quarterly' ? "Quarterly PM: Filter active (Click to reset)" : "Quarterly PM: Click to show only Quarterly PMs"}
                                data-tooltip-bg="#efeafc"
                                data-tooltip-border="#8460ee"
                                data-tooltip-accent="#8460ee"
                                data-tooltip-color="#2a1659"
                                data-tooltip-badge="Quarterly"
                                data-tooltip-badge-bg="#8460ee"
                            >
                                <span className="w-3.5 h-3.5 rounded-[5px] text-white flex items-center justify-center text-[9px] font-semibold shrink-0" style={{ backgroundColor: '#8460ee' }}>Q</span> Quarterly
                            </button>
                            <button 
                                type="button"
                                onClick={() => toggleFilter('Half-yearly')}
                                className={cn(
                                    "flex items-center gap-1.5 cursor-pointer transition-all px-2.5 py-1 rounded-xl select-none shrink-0 opacity-100",
                                    activeFrequencyFilter === 'Half-yearly'
                                        ? "bg-[#54a1a2]/20 text-[#0f766e] dark:text-[#5eead4] border border-[#54a1a2] ring-2 ring-[#54a1a2]/60 ring-offset-1 ring-offset-card font-semibold shadow-xs brightness-110 scale-105"
                                        : "text-slate-700 dark:text-slate-300 hover:text-foreground hover:bg-muted/60 border border-transparent"
                                )}
                                data-hover-tooltip={activeFrequencyFilter === 'Half-yearly' ? "Half-yearly PM: Filter active (Click to reset)" : "Half-yearly PM: Click to show only Half-yearly PMs"}
                                data-tooltip-bg="#e5f3f4"
                                data-tooltip-border="#54a1a2"
                                data-tooltip-accent="#54a1a2"
                                data-tooltip-color="#0f3637"
                                data-tooltip-badge="Half-yearly"
                                data-tooltip-badge-bg="#54a1a2"
                            >
                                <span className="w-3.5 h-3.5 rounded-[5px] text-white flex items-center justify-center text-[9px] font-semibold shrink-0" style={{ backgroundColor: '#54a1a2' }}>H</span> Half-yearly
                            </button>
                            <button 
                                type="button"
                                onClick={() => toggleFilter('Yearly')}
                                className={cn(
                                    "flex items-center gap-1.5 cursor-pointer transition-all px-2.5 py-1 rounded-xl select-none shrink-0 opacity-100",
                                    activeFrequencyFilter === 'Yearly'
                                        ? "bg-[#ce5352]/20 text-[#be123c] dark:text-[#fda4af] border border-[#ce5352] ring-2 ring-[#ce5352]/60 ring-offset-1 ring-offset-card font-semibold shadow-xs brightness-110 scale-105"
                                        : "text-slate-700 dark:text-slate-300 hover:text-foreground hover:bg-muted/60 border border-transparent"
                                )}
                                data-hover-tooltip={activeFrequencyFilter === 'Yearly' ? "Yearly PM: Filter active (Click to reset)" : "Yearly PM: Click to show only Yearly PMs"}
                                data-tooltip-bg="#fbebeb"
                                data-tooltip-border="#ce5352"
                                data-tooltip-accent="#ce5352"
                                data-tooltip-color="#4a1515"
                                data-tooltip-badge="Yearly"
                                data-tooltip-badge-bg="#ce5352"
                            >
                                <span className="w-3.5 h-3.5 rounded-[5px] text-white flex items-center justify-center text-[9px] font-semibold shrink-0" style={{ backgroundColor: '#ce5352' }}>Y</span> Yearly
                            </button>
                            <button 
                                type="button"
                                onClick={() => toggleFilter('Priority')}
                                className={cn(
                                    "flex items-center gap-1 font-bold cursor-pointer transition-all px-2.5 py-1 rounded-xl select-none shrink-0 opacity-100",
                                    activeFrequencyFilter === 'Priority'
                                        ? "bg-slate-900/10 dark:bg-slate-100/15 text-foreground border border-slate-700/60 ring-2 ring-slate-500/50 ring-offset-1 ring-offset-card font-semibold shadow-xs brightness-110 scale-105"
                                        : "text-slate-700 dark:text-slate-300 hover:text-foreground hover:bg-muted/60 border border-transparent"
                                )}
                                data-hover-tooltip={activeFrequencyFilter === 'Priority' ? "High Priority: Filter active (Click to reset)" : "High Priority PM: Click to show only urgent priority tasks"}
                                data-tooltip-bg="#f8fafc"
                                data-tooltip-border="#334155"
                                data-tooltip-accent="#334155"
                                data-tooltip-color="#0f172a"
                                data-tooltip-badge="Priority"
                                data-tooltip-badge-bg="#334155"
                            >
                                ▲ priority
                            </button>
                            <button 
                                type="button"
                                onClick={() => toggleFilter('Overdue')}
                                className={cn(
                                    "flex items-center gap-1 font-semibold cursor-pointer transition-all px-2.5 py-1 rounded-xl select-none shrink-0 opacity-100",
                                    activeFrequencyFilter === 'Overdue'
                                        ? "bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500 ring-2 ring-rose-500/60 ring-offset-1 ring-offset-card font-semibold shadow-xs brightness-110 scale-105"
                                        : "text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 border border-transparent"
                                )}
                                data-hover-tooltip={activeFrequencyFilter === 'Overdue' ? "Overdue PM: Filter active (Click to reset)" : "Overdue Work Orders: Click to show only overdue PMs"}
                                data-tooltip-bg="#fdf2f2"
                                data-tooltip-border="#e11d48"
                                data-tooltip-accent="#e11d48"
                                data-tooltip-color="#4c0519"
                                data-tooltip-badge="Overdue"
                                data-tooltip-badge-bg="#e11d48"
                            >
                                <span className="w-2.5 h-2.5 rounded-xs border border-rose-500 bg-rose-100 dark:bg-rose-950 shrink-0" /> overdue
                            </button>
                            <button 
                                type="button"
                                onClick={() => toggleFilter('OverCapacity')}
                                className={cn(
                                    "flex items-center gap-1 font-bold cursor-pointer transition-all px-2.5 py-1 rounded-xl select-none shrink-0 opacity-100",
                                    activeFrequencyFilter === 'OverCapacity'
                                        ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500 ring-2 ring-amber-500/60 ring-offset-1 ring-offset-card font-semibold shadow-xs brightness-110 scale-105"
                                        : "text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30 border border-transparent"
                                )}
                                data-hover-tooltip={activeFrequencyFilter === 'OverCapacity' ? "Over Capacity: Filter active (Click to reset)" : "Over Capacity Alert: Click to show days where a technician has more than 8h of PMs"}
                                data-tooltip-bg="#fffbeb"
                                data-tooltip-border="#d97706"
                                data-tooltip-accent="#d97706"
                                data-tooltip-color="#78350f"
                                data-tooltip-badge="Over Capacity"
                                data-tooltip-badge-bg="#d97706"
                            >
                                ▲ over capacity
                            </button>
                        </div>

                        {/* Compact Icon Bar on lg/xl screens (1024px to 1535px) */}
                        <div className="flex 2xl:hidden items-center gap-2 text-[10px] font-bold text-muted-foreground px-3 border-x border-border/80 shrink-0">
                            <div className="flex items-center gap-1 shrink-0">
                                <button 
                                    type="button"
                                    onClick={() => toggleFilter('Daily')}
                                    className={cn(
                                        "w-4 h-4 rounded-[5px] text-white flex items-center justify-center text-[8.5px] font-semibold transition-all cursor-pointer shadow-2xs select-none shrink-0 opacity-100",
                                        activeFrequencyFilter === 'Daily'
                                            ? "scale-125 ring-2 ring-[#507fe6] ring-offset-2 ring-offset-card shadow-md brightness-110"
                                            : "hover:scale-110"
                                    )}
                                    style={{ backgroundColor: '#507fe6' }} 
                                    data-hover-tooltip={activeFrequencyFilter === 'Daily' ? "Daily PM: Filter active (Click to reset)" : "Daily PM: Click to show only Daily PMs"}
                                    data-tooltip-bg="#e8effc"
                                    data-tooltip-border="#507fe6"
                                    data-tooltip-accent="#507fe6"
                                    data-tooltip-color="#14244d"
                                    data-tooltip-badge="Daily"
                                    data-tooltip-badge-bg="#507fe6"
                                >
                                    D
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => toggleFilter('Weekly')}
                                    className={cn(
                                        "w-4 h-4 rounded-[5px] text-white flex items-center justify-center text-[8.5px] font-semibold transition-all cursor-pointer shadow-2xs select-none shrink-0 opacity-100",
                                        activeFrequencyFilter === 'Weekly'
                                            ? "scale-125 ring-2 ring-[#539b5c] ring-offset-2 ring-offset-card shadow-md brightness-110"
                                            : "hover:scale-110"
                                    )}
                                    style={{ backgroundColor: '#539b5c' }} 
                                    data-hover-tooltip={activeFrequencyFilter === 'Weekly' ? "Weekly PM: Filter active (Click to reset)" : "Weekly PM: Click to show only Weekly PMs"}
                                    data-tooltip-bg="#e4f1e8"
                                    data-tooltip-border="#539b5c"
                                    data-tooltip-accent="#539b5c"
                                    data-tooltip-color="#14381b"
                                    data-tooltip-badge="Weekly"
                                    data-tooltip-badge-bg="#539b5c"
                                >
                                    W
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => toggleFilter('Monthly')}
                                    className={cn(
                                        "w-4 h-4 rounded-[5px] text-white flex items-center justify-center text-[8.5px] font-semibold transition-all cursor-pointer shadow-2xs select-none shrink-0 opacity-100",
                                        activeFrequencyFilter === 'Monthly'
                                            ? "scale-125 ring-2 ring-[#dd903a] ring-offset-2 ring-offset-card shadow-md brightness-110"
                                            : "hover:scale-110"
                                    )}
                                    style={{ backgroundColor: '#dd903a' }} 
                                    data-hover-tooltip={activeFrequencyFilter === 'Monthly' ? "Monthly PM: Filter active (Click to reset)" : "Monthly PM: Click to show only Monthly PMs"}
                                    data-tooltip-bg="#faefe1"
                                    data-tooltip-border="#dd903a"
                                    data-tooltip-accent="#dd903a"
                                    data-tooltip-color="#4d2c0e"
                                    data-tooltip-badge="Monthly"
                                    data-tooltip-badge-bg="#dd903a"
                                >
                                    M
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => toggleFilter('Quarterly')}
                                    className={cn(
                                        "w-4 h-4 rounded-[5px] text-white flex items-center justify-center text-[8.5px] font-semibold transition-all cursor-pointer shadow-2xs select-none shrink-0 opacity-100",
                                        activeFrequencyFilter === 'Quarterly'
                                            ? "scale-125 ring-2 ring-[#8460ee] ring-offset-2 ring-offset-card shadow-md brightness-110"
                                            : "hover:scale-110"
                                    )}
                                    style={{ backgroundColor: '#8460ee' }} 
                                    data-hover-tooltip={activeFrequencyFilter === 'Quarterly' ? "Quarterly PM: Filter active (Click to reset)" : "Quarterly PM: Click to show only Quarterly PMs"}
                                    data-tooltip-bg="#efeafc"
                                    data-tooltip-border="#8460ee"
                                    data-tooltip-accent="#8460ee"
                                    data-tooltip-color="#2a1659"
                                    data-tooltip-badge="Quarterly"
                                    data-tooltip-badge-bg="#8460ee"
                                >
                                    Q
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => toggleFilter('Half-yearly')}
                                    className={cn(
                                        "w-4 h-4 rounded-[5px] text-white flex items-center justify-center text-[8.5px] font-semibold transition-all cursor-pointer shadow-2xs select-none shrink-0 opacity-100",
                                        activeFrequencyFilter === 'Half-yearly'
                                            ? "scale-125 ring-2 ring-[#54a1a2] ring-offset-2 ring-offset-card shadow-md brightness-110"
                                            : "hover:scale-110"
                                    )}
                                    style={{ backgroundColor: '#54a1a2' }} 
                                    data-hover-tooltip={activeFrequencyFilter === 'Half-yearly' ? "Half-yearly PM: Filter active (Click to reset)" : "Half-yearly PM: Click to show only Half-yearly PMs"}
                                    data-tooltip-bg="#e5f3f4"
                                    data-tooltip-border="#54a1a2"
                                    data-tooltip-accent="#54a1a2"
                                    data-tooltip-color="#0f3637"
                                    data-tooltip-badge="Half-yearly"
                                    data-tooltip-badge-bg="#54a1a2"
                                >
                                    H
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => toggleFilter('Yearly')}
                                    className={cn(
                                        "w-4 h-4 rounded-[5px] text-white flex items-center justify-center text-[8.5px] font-semibold transition-all cursor-pointer shadow-2xs select-none shrink-0 opacity-100",
                                        activeFrequencyFilter === 'Yearly'
                                            ? "scale-125 ring-2 ring-[#ce5352] ring-offset-2 ring-offset-card shadow-md brightness-110"
                                            : "hover:scale-110"
                                    )}
                                    style={{ backgroundColor: '#ce5352' }} 
                                    data-hover-tooltip={activeFrequencyFilter === 'Yearly' ? "Yearly PM: Filter active (Click to reset)" : "Yearly PM: Click to show only Yearly PMs"}
                                    data-tooltip-bg="#fbebeb"
                                    data-tooltip-border="#ce5352"
                                    data-tooltip-accent="#ce5352"
                                    data-tooltip-color="#4a1515"
                                    data-tooltip-badge="Yearly"
                                    data-tooltip-badge-bg="#ce5352"
                                >
                                    Y
                                </button>
                            </div>
                            <button 
                                type="button"
                                onClick={() => toggleFilter('Priority')}
                                className={cn(
                                    "inline-flex items-center justify-center text-slate-700 dark:text-slate-300 font-bold cursor-pointer transition-all select-none shrink-0 opacity-100",
                                    activeFrequencyFilter === 'Priority'
                                        ? "scale-125 text-primary ring-2 ring-primary ring-offset-2 ring-offset-card rounded px-1 shadow-sm brightness-110 font-semibold"
                                        : "hover:scale-110"
                                )}
                                data-hover-tooltip={activeFrequencyFilter === 'Priority' ? "High Priority: Filter active (Click to reset)" : "High Priority PM: Click to show only urgent priority tasks"}
                                data-tooltip-bg="#f8fafc"
                                data-tooltip-border="#334155"
                                data-tooltip-accent="#334155"
                                data-tooltip-color="#0f172a"
                                data-tooltip-badge="Priority"
                                data-tooltip-badge-bg="#334155"
                            >
                                ▲
                            </button>
                            <button 
                                type="button"
                                onClick={() => toggleFilter('Overdue')}
                                className={cn(
                                    "inline-flex w-3.5 h-3.5 rounded-xs border-2 border-rose-500 bg-rose-100 dark:bg-rose-950 cursor-pointer transition-all select-none shrink-0 opacity-100",
                                    activeFrequencyFilter === 'Overdue'
                                        ? "scale-125 ring-2 ring-rose-500 ring-offset-2 ring-offset-card shadow-md brightness-110"
                                        : "hover:scale-110"
                                )}
                                data-hover-tooltip={activeFrequencyFilter === 'Overdue' ? "Overdue PM: Filter active (Click to reset)" : "Overdue Work Orders: Click to show only overdue PMs"}
                                data-tooltip-bg="#fdf2f2"
                                data-tooltip-border="#e11d48"
                                data-tooltip-accent="#e11d48"
                                data-tooltip-color="#4c0519"
                                data-tooltip-badge="Overdue"
                                data-tooltip-badge-bg="#e11d48"
                            />
                            <button 
                                type="button"
                                onClick={() => toggleFilter('OverCapacity')}
                                className={cn(
                                    "inline-flex items-center justify-center text-amber-600 font-bold cursor-pointer transition-all select-none shrink-0 opacity-100",
                                    activeFrequencyFilter === 'OverCapacity'
                                        ? "scale-125 ring-2 ring-amber-500 ring-offset-2 ring-offset-card rounded px-1 shadow-sm brightness-110 font-semibold"
                                        : "hover:scale-110"
                                )}
                                data-hover-tooltip={activeFrequencyFilter === 'OverCapacity' ? "Over Capacity: Filter active (Click to reset)" : "Over Capacity Alert: Click to show days where a technician has more than 8h of PMs"}
                                data-tooltip-bg="#fffbeb"
                                data-tooltip-border="#d97706"
                                data-tooltip-accent="#d97706"
                                data-tooltip-color="#78350f"
                                data-tooltip-badge="Over Capacity"
                                data-tooltip-badge-bg="#d97706"
                            >
                                ▲
                            </button>
                        </div>

                        {/* Active Filter Pill & Reset Button (Placed inline alongside the buttons with shrink-0, NEVER overlapping) */}
                        {activeFrequencyFilter && (
                            <div className="flex items-center gap-1.5 shrink-0 px-1 animate-in fade-in zoom-in-95 duration-150">
                                <button
                                    type="button"
                                    onClick={() => setActiveFrequencyFilter(null)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30 text-[11px] font-semibold transition-all cursor-pointer shadow-2xs group whitespace-nowrap select-none"
                                    title="Click to reset filter and show all work orders (Esc)"
                                >
                                    <span className="flex items-center gap-1">
                                        <span className="font-semibold text-muted-foreground text-[10px]">Filtered:</span>
                                        <span>
                                            {activeFrequencyFilter === 'Priority' ? '▲ Priority' :
                                             activeFrequencyFilter === 'Overdue' ? '! Overdue' :
                                             activeFrequencyFilter === 'OverCapacity' ? '▲ Over Capacity' :
                                             `${activeFrequencyFilter} PM`}
                                        </span>
                                    </span>
                                    <span className="w-4 h-4 rounded-full bg-primary text-white flex items-center justify-center text-[9px] font-semibold group-hover:bg-primary/80 transition-colors shrink-0">
                                        ✕
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActiveFrequencyFilter(null)}
                                    className="text-[10px] font-bold text-muted-foreground hover:text-foreground underline underline-offset-2 cursor-pointer transition-colors whitespace-nowrap"
                                    title="Reset filter (Esc)"
                                >
                                    Reset
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Mobile / Tablet Filter Indicator (< lg screens) */}
                    {activeFrequencyFilter && (
                        <div className="flex lg:hidden items-center gap-1.5 shrink-0 px-1 animate-in fade-in zoom-in-95 duration-150">
                            <button
                                type="button"
                                onClick={() => setActiveFrequencyFilter(null)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30 text-[11px] font-semibold transition-all cursor-pointer shadow-2xs group whitespace-nowrap select-none"
                                title="Click to reset filter (Esc)"
                            >
                                <span className="flex items-center gap-1">
                                    <span className="font-semibold text-muted-foreground text-[10px]">Filtered:</span>
                                    <span>
                                        {activeFrequencyFilter === 'Priority' ? '▲ Priority' :
                                         activeFrequencyFilter === 'Overdue' ? '! Overdue' :
                                         activeFrequencyFilter === 'OverCapacity' ? '▲ Over Capacity' :
                                         `${activeFrequencyFilter} PM`}
                                    </span>
                                </span>
                                <span className="w-4 h-4 rounded-full bg-primary text-white flex items-center justify-center text-[9px] font-semibold group-hover:bg-primary/80 transition-colors shrink-0">
                                    ✕
                                </span>
                            </button>
                        </div>
                    )}

                    {/* Right controls: View Switchers (Month / Week) + CSV + Print */}
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
                        <div className="flex items-center bg-muted/60 p-0.5 rounded-lg border border-border">
                            <button 
                                type="button"
                                onClick={() => setActiveView('month')}
                                className={cn("px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer", activeView === 'month' ? "bg-card text-foreground shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground")}
                            >
                                Month
                            </button>
                            <button 
                                type="button"
                                onClick={() => setActiveView('week')}
                                className={cn("px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer", activeView === 'week' ? "bg-card text-foreground shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground")}
                            >
                                Week
                            </button>
                        </div>

                        {(Object.keys(itemDateOverrides).length > 0 || Object.keys(itemTechOverrides).length > 0) && (
                            <button 
                                onClick={() => {
                                    setItemDateOverrides({});
                                    setItemTechOverrides({});
                                    setCustomMovedItems({});
                                    toast.success('Calendar schedule reset to default');
                                }}
                                className="flex items-center gap-1 px-2 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs"
                                title="Reset all dragged reschedules and reassignments"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Reset</span>
                            </button>
                        )}

                        <button 
                            onClick={handleExportCSV}
                            className="flex items-center gap-1 px-2 py-1 bg-card hover:bg-muted border border-border rounded-lg text-xs font-bold text-foreground transition-all cursor-pointer shadow-2xs"
                            title="Export Calendar to CSV"
                        >
                            <Download className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">CSV</span>
                        </button>

                        <button 
                            onClick={handlePrint}
                            className="flex items-center gap-1 px-2 py-1 bg-card hover:bg-muted border border-border rounded-lg text-xs font-bold text-foreground transition-all cursor-pointer shadow-2xs"
                            title="Print Calendar"
                        >
                            <Printer className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Print</span>
                        </button>
                    </div>
                </div>

                {/* Machine Back Active Banner (shown only when a deferred machine returns Operational with paused PMs) */}
                {resumedAssets.length > 0 && (
                    <div className="px-3 sm:px-4 py-1.5 bg-emerald-50 dark:bg-emerald-950/30 border-b border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2 text-xs shrink-0">
                        <div className="flex items-center gap-2 min-w-0 truncate">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                            <span className="font-bold text-emerald-900 dark:text-emerald-200 truncate">
                                Back Active: {resumedAssets.map((a) => `${a.assetName} (${a.durationDetail}, ${a.pausedScheduleCount} paused PM)`).join(' · ')}
                            </span>
                        </div>
                        <button
                            type="button"
                            disabled={resumingAssetId === resumedAssets[0].assetId}
                            onClick={async () => {
                                const target = resumedAssets[0];
                                setResumingAssetId(target.assetId);
                                try {
                                    await api.post(`/preventive-maintenance/asset/${target.assetId}/resume`, { resetDueDateFromToday: true });
                                    queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
                                    queryClient.invalidateQueries({ queryKey: ['assets'] });
                                    toast.success(`Resumed PM schedules for "${target.assetName}"!`);
                                } catch (err: any) {
                                    toast.error(err?.response?.data?.message || 'Failed to resume PMs');
                                } finally {
                                    setResumingAssetId(null);
                                }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-all cursor-pointer shrink-0 disabled:opacity-50"
                        >
                            {resumingAssetId === resumedAssets[0].assetId ? 'Resuming...' : 'Resume PMs'}
                        </button>
                    </div>
                )}

                {/* Floating Active Drag & Drop Dock: Appears When Moving Any PM Card */}
                {draggedItem && (
                    <div className="bg-primary text-white p-2.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs shrink-0 border-b border-primary/20 shadow-md animate-in slide-in-from-top-2 duration-150 z-30">
                        <div className="flex items-center gap-2 min-w-0">
                            <span 
                                className="w-5 h-5 rounded-md text-white flex items-center justify-center text-[9.5px] font-semibold shrink-0"
                                style={{ backgroundColor: EXACT_FREQUENCY_COLORS[draggedItem.tag === 'D' ? 'Daily' : draggedItem.tag === 'W' ? 'Weekly' : draggedItem.tag === 'M' ? 'Monthly' : draggedItem.tag === 'Q' ? 'Quarterly' : draggedItem.tag === 'H' ? 'Half-yearly' : 'Yearly']?.hex || '#507fe6' }}
                            >
                                {draggedItem.tag}
                            </span>
                            <span className="truncate">
                                Moving <strong className="font-mono">{formatPMIdentification(draggedItem)}</strong> ({draggedItem.assetCode} · {draggedItem.taskTitle})
                            </span>
                            <span className="hidden md:inline opacity-75 font-normal text-[11px]">
                                · Drop on any calendar day or technician target below
                            </span>
                        </div>

                        {/* Direct Technician Drop Targets in the Dock */}
                        <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar py-0.5">
                            <span className="text-[10px] font-semibold uppercase text-white/80 shrink-0 mr-1">
                                Drop on Tech:
                            </span>
                            {techniciansWithWorkload.map(tech => (
                                <div
                                    key={tech.id}
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                        e.dataTransfer.dropEffect = 'move';
                                        if (dragOverTechId !== tech.id) setDragOverTechId(tech.id);
                                    }}
                                    onDragLeave={(e) => {
                                        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                                        if (dragOverTechId === tech.id) setDragOverTechId(null);
                                    }}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        handleDropOnTech(tech);
                                    }}
                                    onClick={() => handleDropOnTech(tech)}
                                    className={cn(
                                        "px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all border shrink-0",
                                        dragOverTechId === tech.id
                                            ? "bg-white text-primary border-white scale-105 shadow-md ring-2 ring-white"
                                            : "bg-white/15 hover:bg-white/25 text-white border-white/20"
                                    )}
                                    title={`Click or drop to assign to ${tech.name}`}
                                >
                                    <span 
                                        className="w-4 h-4 rounded-full text-white flex items-center justify-center text-[9px] font-semibold shadow-2xs"
                                        style={{ backgroundColor: TECH_COLORS[tech.initials] || '#507fe6' }}
                                    >
                                        {tech.initials}
                                    </span>
                                    <span className="whitespace-nowrap">{tech.name.split(' ')[0]}</span>
                                </div>
                            ))}

                            <button
                                type="button"
                                onClick={() => {
                                    setDraggedItem(null);
                                    setDragOverDayKey(null);
                                    setDragOverTechId(null);
                                }}
                                className="ml-1 px-2 py-1 rounded-lg bg-black/20 hover:bg-black/30 text-white/90 text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                )}

                {/* Calendar Days Header */}
                <div className="grid grid-cols-7 border-b border-border bg-muted/40 text-center font-semibold text-[11px] uppercase text-muted-foreground py-1.5 shrink-0 tracking-wide">
                    <div>MON</div>
                    <div>TUE</div>
                    <div>WED</div>
                    <div>THU</div>
                    <div>FRI</div>
                    <div>SAT</div>
                    <div>SUN</div>
                </div>

                {/* Calendar Grid Cells */}
                <div 
                    className="flex-1 min-h-0 grid grid-cols-7 overflow-y-auto custom-scrollbar bg-slate-50/50 dark:bg-slate-900/30"
                    style={{ gridTemplateRows: activeView === 'week' ? '1fr' : `repeat(${numRows}, minmax(112px, 1fr))` }}
                >
                    {calendarDays.map((day, idx) => {
                        const dayKey = format(day, 'yyyy-MM-dd');
                        const dayInstances = getInstancesForDay(day);
                        const totalHours = dayInstances.reduce((acc, curr) => acc + (curr.durationNum || 0), 0);
                        const isDayOverCapacity = isTechOverloaded(dayInstances);

                        const pageSize = activeView === 'week' ? 12 : 3;
                        const visibleInstances = dayInstances.slice(0, pageSize);

                        return (
                            <div 
                                key={day.toISOString()}
                                onDragOver={(e) => {
                                    if (!draggedItem) return;
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                    if (dragOverDayKey !== dayKey) {
                                        setDragOverDayKey(dayKey);
                                    }
                                }}
                                onDragLeave={(e) => {
                                    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                                    if (dragOverDayKey === dayKey) {
                                        setDragOverDayKey(null);
                                    }
                                }}
                                onDrop={(e) => {
                                    if (!draggedItem) return;
                                    e.preventDefault();
                                    handleDropOnDate(day);
                                }}
                                onClick={() => {
                                    setActivePopoverDay(day);
                                    setPopoverSearchQuery('');
                                }}
                                className={cn(
                                    "min-h-0 border-b border-r border-border p-1.5 flex flex-col transition-colors relative group/cell overflow-hidden",
                                    activeView === 'week' && "min-h-[350px]",
                                    dragOverDayKey === dayKey
                                        ? "bg-primary/10 ring-2 ring-inset ring-primary border-primary shadow-inner"
                                        : draggedItem
                                        ? "bg-card hover:bg-primary/[0.04]"
                                        : "bg-card hover:bg-muted/30 cursor-pointer",
                                    !isSameMonth(day, currentMonth) && activeView !== 'week' && "bg-muted/20 [&>*]:opacity-60",
                                    isToday(day) && "bg-primary/[0.04]"
                                )}
                            >
                                {dragOverDayKey === dayKey && (
                                    <div className="absolute inset-1.5 rounded-xl border-2 border-dashed border-primary bg-primary/15 backdrop-blur-2xs flex flex-col items-center justify-center pointer-events-none z-30 animate-in zoom-in-95 duration-100 shadow-sm">
                                        <CalendarIcon className="w-5 h-5 text-primary mb-1 animate-bounce" />
                                        <span className="text-[11px] font-semibold text-primary bg-white/95 dark:bg-slate-900/95 px-2.5 py-0.5 rounded-full shadow-2xs">
                                            Drop to move to {format(day, 'MMM d')}
                                        </span>
                                    </div>
                                )}
                                {/* Cell Top Bar: Date number + daily hours summary + Add button */}
                                <div className="flex items-center justify-between mb-1 shrink-0">
                                    <span 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setActivePopoverDay(day);
                                            setPopoverSearchQuery('');
                                        }}
                                        className={cn(
                                            "text-xs font-semibold cursor-pointer select-none w-5 h-5 rounded-full flex items-center justify-center",
                                            isToday(day) ? "bg-primary text-white" : "text-foreground hover:bg-muted"
                                        )}
                                        title={dayInstances.length > 0 ? "Click to view full day schedule" : "Click to view day"}
                                    >
                                        {format(day, 'd')}
                                    </span>

                                    <div className="flex items-center gap-1">
                                        {dayInstances.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setActivePopoverDay(day);
                                                    setPopoverSearchQuery('');
                                                }}
                                                className={cn(
                                                    "text-[10px] font-medium px-1.5 py-0.5 rounded hover:bg-muted transition-colors cursor-pointer leading-none tabular-nums",
                                                    isDayOverCapacity ? "bg-amber-100 text-amber-700" : "text-muted-foreground"
                                                )}
                                                title="Click to view all work orders for this day"
                                            >
                                                {dayInstances.length} · {totalHours.toFixed(1)}h
                                            </button>
                                        )}
                                        <button 
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onCreatePM(day);
                                            }}
                                            className="w-4.5 h-4.5 rounded-md hover:bg-primary hover:text-white text-muted-foreground flex items-center justify-center opacity-0 group-hover/cell:opacity-100 transition-all text-xs cursor-pointer"
                                            title="Schedule PM on this day"
                                        >
                                            <Plus className="w-3 h-3" />
                                        </button>
                                    </div>
                                </div>

                                {/* PM Work Order Cards Stack */}
                                <div className="flex-1 min-h-0 flex flex-col gap-0.5">
                                    {visibleInstances.map((item) => renderWorkOrderCard(item, false))}
                                </div>

                                {dayInstances.length > pageSize && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setActivePopoverDay(day);
                                            setPopoverSearchQuery('');
                                        }}
                                        className="mt-0.5 self-start text-[11px] font-semibold text-primary hover:underline cursor-pointer px-1 shrink-0"
                                        title={`View all ${dayInstances.length} PMs on ${format(day, 'MMM d')}`}
                                    >
                                        +{dayInstances.length - pageSize} more
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* DAY INSPECTION POPOVER / MODAL */}
            {activePopoverDay && createPortal(
                <div 
                    className="fixed inset-0 z-[999990] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
                    onClick={() => setActivePopoverDay(null)}
                >
                    <div 
                        className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-150"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between bg-muted/20 shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex flex-col items-center justify-center shrink-0 border border-primary/20">
                                    <span className="text-[10px] uppercase font-bold leading-none">{format(activePopoverDay, 'MMM')}</span>
                                    <span className="text-base font-semibold leading-tight">{format(activePopoverDay, 'd')}</span>
                                </div>
                                <div>
                                    <h3 className="text-base font-semibold text-foreground">
                                        {format(activePopoverDay, 'EEEE, d MMMM yyyy')}
                                    </h3>
                                    <p className="text-xs font-semibold text-muted-foreground">
                                        {popoverInstances.length} Work Orders · {popoverTotalHours.toFixed(1)}h Total Capacity
                                    </p>
                                </div>
                            </div>

                            <button 
                                onClick={() => setActivePopoverDay(null)}
                                className="w-8 h-8 rounded-xl hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-all cursor-pointer"
                                title="Close (Esc)"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Search & Filter within day */}
                        <div className="p-3 border-b border-border bg-muted/10 shrink-0">
                            <div className="relative">
                                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                <input 
                                    type="text"
                                    value={popoverSearchQuery}
                                    onChange={(e) => setPopoverSearchQuery(e.target.value)}
                                    placeholder="Search this day's work orders (asset, task, technician)..."
                                    className="w-full pl-9 pr-3 py-1.5 bg-background border border-border rounded-xl text-xs font-medium outline-none focus:border-primary transition-all"
                                    autoFocus
                                />
                            </div>
                        </div>

                        {/* Work Orders List */}
                        <div className="flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4 space-y-2">
                            {popoverInstances.length === 0 ? (
                                <div className="py-8 text-center text-xs font-semibold text-muted-foreground">
                                    No work orders matching "{popoverSearchQuery}"
                                </div>
                            ) : (
                                popoverInstances.map((item) => renderWorkOrderCard(item, true))
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div className="p-3 sm:p-4 border-t border-border bg-muted/20 flex items-center justify-between shrink-0">
                            <button
                                type="button"
                                onClick={() => {
                                    onCreatePM(activePopoverDay);
                                    setActivePopoverDay(null);
                                }}
                                className="px-3.5 py-1.5 bg-primary text-white text-xs font-bold rounded-xl hover:bg-primary/90 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Schedule PM on this day</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setActivePopoverDay(null)}
                                className="px-3 py-1.5 border border-border bg-card hover:bg-muted text-foreground text-xs font-bold rounded-xl transition-all cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Interactive Work Order Inspector (Drawer or Modal: Full PM Details without switching to master list) */}
            {selectedWorkOrder && createPortal(
                (() => {
                    const baseSchedId = selectedWorkOrder.id?.split('__')[0];
                    const sched = selectedWorkOrder.schedule || 
                        (schedules || []).find(s => s.id === baseSchedId || s.id === selectedWorkOrder.id) || 
                        (schedules || []).find(s => s.asset?.barCode === selectedWorkOrder.assetCode || s.name?.includes(selectedWorkOrder.assetCode)) || null;

                    // 1. PM NO (formatted strictly as SL. NO_PM TYPE_FREQUENCY_ESTIMATED TIME(HRS))
                    const pmNumber = formatPMIdentification(selectedWorkOrder);

                    // 2. ASSET NO
                    const assetNoMatch = (sched?.description || '').match(/ASSET NO:\s*([^|\n]+)/i);
                    const assetNumber = assetNoMatch ? assetNoMatch[1].trim() : (sched?.asset?.barCode || sched?.asset?.model || selectedWorkOrder.assetCode || '—');

                    // 3. ASSET DESCRIPTION
                    const assetDescMatch = (sched?.description || '').match(/ASSET DESCRIPTION:\s*([^|\n]+)/i);
                    const assetDescription = assetDescMatch ? assetDescMatch[1].trim() : (sched?.asset?.name || sched?.woTitle || selectedWorkOrder.assetName || selectedWorkOrder.taskTitle || '—');

                    // 4. ASSET OWNED BY
                    const ownerMatch = (sched?.description || '').match(/Asset Owned By:\s*([^|\n]+)/i);
                    const assetOwner = ownerMatch ? ownerMatch[1].trim() : (sched?.assetOwnedBy || sched?.asset?.custodian?.user?.name || sched?.asset?.location?.name || selectedWorkOrder.location || '—');

                    // 5. SEGMENT
                    const assetObjForSeg = sched?.asset || (assets || []).find((a: any) => a.id === sched?.assetId || a.barCode === selectedWorkOrder.assetCode);
                    const resolvedSeg = resolveAssetSegment(assetObjForSeg, selectedWorkOrder);
                    const segMatch = (sched?.description || '').match(/Segment:\s*([^|\n]+)/i);
                    const segmentCategory = segMatch ? segMatch[1].trim() : `${resolvedSeg.code}: ${resolvedSeg.name}`;

                    // 6. FREQUENCY
                    const fType = (sched?.frequencyType || (selectedWorkOrder.tag === 'D' ? 'DAYS' : selectedWorkOrder.tag === 'W' ? 'WEEKS' : selectedWorkOrder.tag === 'M' ? 'MONTHS' : selectedWorkOrder.tag === 'Q' ? 'MONTHS' : selectedWorkOrder.tag === 'H' ? 'MONTHS' : selectedWorkOrder.tag === 'Y' ? 'YEARS' : 'MONTHS')).toUpperCase();
                    const fVal = Number(sched?.frequencyValue || (selectedWorkOrder.tag === 'Q' ? 3 : selectedWorkOrder.tag === 'H' ? 6 : 1));
                    let freqLabel = 'Monthly';
                    let freqLetter = 'M';
                    let freqColor = '#dd903a';
                    let freqBg = '#faefe1';

                    if (fType === 'DAYS' || selectedWorkOrder.tag === 'D') {
                        freqLabel = 'Daily'; freqLetter = 'D'; freqColor = '#507fe6'; freqBg = '#e8effc';
                    } else if (fType === 'WEEKS' || selectedWorkOrder.tag === 'W') {
                        freqLabel = 'Weekly'; freqLetter = 'W'; freqColor = '#539b5c'; freqBg = '#e4f1e8';
                    } else if (fType === 'YEARS' || selectedWorkOrder.tag === 'Y') {
                        freqLabel = 'Yearly'; freqLetter = 'Y'; freqColor = '#ce5352'; freqBg = '#fbebeb';
                    } else if (fType === 'MONTHS') {
                        if (fVal === 3 || selectedWorkOrder.tag === 'Q') {
                            freqLabel = 'Quarterly'; freqLetter = 'Q'; freqColor = '#8460ee'; freqBg = '#efeafc';
                        } else if (fVal === 6 || selectedWorkOrder.tag === 'H') {
                            freqLabel = 'Half-yearly'; freqLetter = 'H'; freqColor = '#54a1a2'; freqBg = '#e5f3f4';
                        } else {
                            freqLabel = 'Monthly'; freqLetter = 'M'; freqColor = '#dd903a'; freqBg = '#faefe1';
                        }
                    }

                    // Reschedule Audits & History Detection
                    const cleanSchedId = sched?.id || selectedWorkOrder.scheduleId || (selectedWorkOrder.id ? String(selectedWorkOrder.id).split('__')[0] : null);

                    // Latest actually completed Work Order for this PM schedule
                    const latestCompletedWO = (workOrders || [])
                        .filter((w: any) => {
                            const st = String(w?.status || '').trim().toUpperCase();
                            const isDone = st === 'COMPLETED' || st === 'COMPLETE' || st === 'CLOSED';
                            const matchesSched = Boolean(cleanSchedId) && (w?.pmScheduleId === cleanSchedId || w?.pmSchedule?.id === cleanSchedId);
                            return isDone && matchesSched;
                        })
                        .sort((a: any, b: any) => {
                            const da = new Date(a.completedAt || a.updatedAt || a.createdAt || 0).getTime();
                            const db = new Date(b.completedAt || b.updatedAt || b.createdAt || 0).getTime();
                            return db - da;
                        })[0] || null;

                    // 7. LAST PERFORMED (strictly from completed Work Order or explicit lastPerformed — never lastGenerated)
                    const lpMatch = (sched?.description || '').match(/Last Performed:\s*([^|\n]+)/i);
                    const lpVal = lpMatch ? lpMatch[1].trim() : (sched?.lastPerformed || latestCompletedWO?.completedAt || latestCompletedWO?.updatedAt || null);
                    let lastPerformedStr = 'Not recorded';
                    if (lpVal) {
                        const d = new Date(lpVal);
                        if (!isNaN(d.getTime())) {
                            lastPerformedStr = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
                        } else {
                            lastPerformedStr = String(lpVal);
                        }
                    }

                    // 8. PROPOSED PM DATE & OVERDUE
                    const propVal = sched?.nextDueDate || selectedWorkOrder.date;
                    let proposedDateStr = 'Not scheduled';
                    let isOverdue = Boolean(selectedWorkOrder.isOverdue);
                    if (propVal) {
                        const d = new Date(propVal);
                        if (!isNaN(d.getTime())) {
                            isOverdue = isOverdue || (d.getTime() < Date.now() && !isToday(d));
                            proposedDateStr = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
                        }
                    }

                    // 9. LAST PERSONNEL (strictly from completed Work Order or explicit lastPersonnel — never assignedTo)
                    const lPersMatch = (sched?.description || '').match(/Last Personnel:\s*([^|\n]+)/i);
                    const completedBy =
                        latestCompletedWO?.closedBy?.user?.name ||
                        latestCompletedWO?.closedByName ||
                        (latestCompletedWO?.assignee && latestCompletedWO.assignee !== 'Unassigned' ? latestCompletedWO.assignee : '');
                    const lastPersonnel = lPersMatch
                        ? lPersMatch[1].trim()
                        : (sched?.lastPersonnel || completedBy || 'Not recorded');
                    const drawerRescheduleAudits = getRescheduleAudits(cleanSchedId || selectedWorkOrder.id);
                    const isRescheduled = Boolean(
                        selectedWorkOrder.isRescheduled || 
                        drawerRescheduleAudits.length > 0 || 
                        sched?.rescheduledFrom ||
                        (sched as any)?.customFields?.dueDateChangeReason
                    );

                    // 10. EST. TIME
                    const estHours = sched?.durationHours || selectedWorkOrder.durationNum || 0;
                    const estimatedDuration = formatDuration(estHours);

                    // 11. ELIGIBLE TEAM (strictly from backend schedule/team)
                    let eligibleTeam = sched?.team?.name || sched?.assignedTeam?.name || '';
                    if (!eligibleTeam && sched?.teamId) {
                        const found = (teams || []).find((t: any) => t.id === sched.teamId);
                        if (found?.name) eligibleTeam = found.name;
                    }

                    // 12. ELIGIBLE PERSONNEL (strictly from backend assignedTo + additionalWorkers)
                    const eligibleTechs: { id: string; name: string; isLead?: boolean }[] = [];
                    const leadTechName = sched?.assignedTo?.user?.name || sched?.assignedTo?.name || (selectedWorkOrder.techName && selectedWorkOrder.techName !== 'Unassigned' ? selectedWorkOrder.techName : '');
                    if (leadTechName) {
                        eligibleTechs.push({ id: 'lead', name: leadTechName, isLead: true });
                    }

                    if (Array.isArray(sched?.additionalWorkers)) {
                        sched.additionalWorkers.forEach((w: any) => {
                            const wName = w?.user?.name || w?.name;
                            if (wName && !eligibleTechs.some(t => t.name === wName)) {
                                eligibleTechs.push({ id: w?.id || wName, name: wName, isLead: false });
                            }
                        });
                    }

                    // 13. WHO
                    const whoMatch = (sched?.description || '').match(/WHO:\s*([A-Za-z]+)/i);
                    const whoRole = (whoMatch ? whoMatch[1] : (sched?.who || sched?.team?.name || '')).toUpperCase();

                    // 14. COMPLEXITY
                    const compMatch = (sched?.description || '').match(/Complexity:\s*([A-Za-z]+)/i);
                    const complexityLevel = compMatch ? compMatch[1] : (sched?.complexity || '');

                    // 15. CRITICALITY
                    const critMatch = (sched?.description || '').match(/Criticality:\s*([A-Za-z])/i);
                    const critChar = (critMatch ? critMatch[1] : (sched?.criticality || sched?.asset?.criticality || '')).toUpperCase();
                    const criticalityLevel = !critChar
                        ? ''
                        : (critChar === 'A' || critChar === 'HIGH' || critChar === 'CRITICAL')
                        ? 'A - high impact'
                        : (critChar === 'B' || critChar === 'MEDIUM')
                        ? 'B - medium impact'
                        : 'C - low impact';

                    // 16. USAGE FREQUENCY
                    const isMeter = sched?.frequencyType === 'METER' || sched?.frequencyType === 'HYBRID';
                    const usageMatch = (sched?.description || '').match(/Usage Frequency:\s*([^|\n]+)/i);
                    const usageFrequency = isMeter
                        ? `Every ${sched?.meterInterval || sched?.meter?.threshold || '—'} ${sched?.meter?.unit || 'hrs'}`
                        : (usageMatch ? usageMatch[1].trim() : `Every ${fVal} ${fType.toLowerCase()}`);

                    // 17. PLANNED SPARES (strictly from backend plannedParts or description)
                    const plannedPartsList = Array.isArray(sched?.plannedParts) ? sched.plannedParts : [];
                    const sparesParts = plannedPartsList
                        .map((p: any) => {
                            const name = p.part?.name || p.part?.partNumber;
                            if (!name) return null;
                            return p.quantity && p.quantity > 1 ? `${name} (×${p.quantity})` : name;
                        })
                        .filter(Boolean);
                    let plannedSpares = sparesParts.length > 0 ? sparesParts.join(', ') : '';
                    if (!plannedSpares) {
                        const sparesMatch = (sched?.description || '').match(/Planned Spares:\s*([^|\n]+)/i);
                        plannedSpares = sparesMatch ? sparesMatch[1].trim() : '';
                    }
                    const sparesStockStatus: 'in_stock' | 'low_stock' | null =
                        plannedPartsList.length > 0 && plannedPartsList.every((p: any) => typeof p.part?.quantityOnHand === 'number')
                            ? (plannedPartsList.every((p: any) => (p.part?.quantityOnHand ?? 0) >= (p.quantity || 1)) ? 'in_stock' : 'low_stock')
                            : null;

                    // 18. PLANNED CONSUMABLES (strictly from backend)
                    const consMatch = (sched?.description || '').match(/Planned Consumables:\s*([^|\n]+)/i);
                    const plannedConsumables = consMatch ? consMatch[1].trim() : (sched?.plannedConsumables || '');

                    // 19. CHECKLIST (from backend checklist.items OR plannedTasks — no fake hardcoded steps)
                    let checklistTitle = sched?.checklist?.title || selectedWorkOrder.taskTitle || 'Standard PM Procedure';
                    let checklistItems: { id: string; text: string; category?: string }[] = [];
                    if (sched?.checklist?.items && Array.isArray(sched.checklist.items) && sched.checklist.items.length > 0) {
                        checklistItems = sched.checklist.items.map((it: any, i: number) => ({
                            id: it.id || `chk-${i}`,
                            text: it.task || it.title || it.name || it.description || String(it),
                            category: it.category || it.dataType || 'Inspection'
                        }));
                    } else if (Array.isArray(sched?.plannedTasks) && sched.plannedTasks.length > 0) {
                        checklistItems = sched.plannedTasks.map((it: any, i: number) => ({
                            id: it.id || `pt-${i}`,
                            text: it.task || it.title || it.name || it.description || String(it),
                            category: it.category || it.dataType || 'Task'
                        }));
                    }

                    const isDrawer = inspectorLayout === 'drawer';

                    return (
                        <div 
                            className={cn(
                                "fixed inset-0 z-[999999] bg-black/60 backdrop-blur-xs transition-opacity duration-200",
                                isDrawer ? "flex justify-end animate-in fade-in" : "flex items-center justify-center p-3 sm:p-4 animate-in fade-in"
                            )}
                            onClick={() => setSelectedWorkOrder(null)}
                        >
                            <div 
                                className={cn(
                                    "bg-card border-border shadow-2xl overflow-hidden flex flex-col text-foreground transition-all duration-200",
                                    isDrawer 
                                        ? "w-full sm:max-w-xl md:max-w-2xl lg:max-w-3xl border-l h-full animate-in slide-in-from-right duration-200" 
                                        : "w-full max-w-3xl rounded-2xl border max-h-[92vh] animate-in zoom-in-95 duration-150"
                                )}
                                onClick={(e) => e.stopPropagation()}
                            >
                                {/* Header with Frequency Branding, PM Code, Title & Layout Controls */}
                                <div 
                                    className="p-4 sm:p-5 border-b border-border flex items-center justify-between shrink-0 gap-3"
                                    style={{ backgroundColor: freqBg }}
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span 
                                            className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-semibold text-white shrink-0 shadow-xs"
                                            style={{ backgroundColor: freqColor }}
                                        >
                                            {freqLetter}
                                        </span>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-xs font-semibold font-mono text-[#14244d] dark:text-blue-200 tracking-wide bg-white/70 dark:bg-black/40 px-2 py-0.5 rounded-md border border-black/10">
                                                    {pmNumber}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopyPmNo(pmNumber)}
                                                    className="p-1 rounded-md hover:bg-black/10 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                                    title="Copy PM Number"
                                                >
                                                    {copiedPmNo ? <CheckCheck className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                                </button>
                                                {copiedPmNo && (
                                                    <span className="text-[10px] font-semibold uppercase text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                                                        Copied
                                                    </span>
                                                )}
                                                {isOverdue ? (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-rose-500 text-white shadow-2xs">
                                                        Overdue · {freqLetter} +{selectedWorkOrder.overdueDays || Math.max(1, differenceInCalendarDays(new Date(), new Date(selectedWorkOrder.date || sched?.nextDueDate || new Date())))}d
                                                    </span>
                                                ) : (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold text-emerald-800 bg-emerald-100/90 border border-emerald-300">
                                                        Scheduled
                                                    </span>
                                                )}
                                                {isRescheduled && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-amber-500 text-white shadow-2xs flex items-center gap-1">
                                                        <RotateCcw className="w-3 h-3" />
                                                        <span>Rescheduled</span>
                                                    </span>
                                                )}
                                                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                                                    {freqLabel} Cadence
                                                </span>
                                            </div>
                                            <h3 className="text-base sm:text-lg font-semibold text-[#14244d] dark:text-foreground truncate mt-0.5">
                                                {assetDescription}
                                            </h3>
                                        </div>
                                    </div>

                                    {/* Header Controls: Toggle Drawer/Modal, Print, Close */}
                                    <div className="flex items-center gap-1 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => setInspectorLayout(prev => prev === 'drawer' ? 'modal' : 'drawer')}
                                            className="w-8 h-8 rounded-xl hover:bg-black/10 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-all cursor-pointer"
                                            title={isDrawer ? 'Switch to Centered Dialog View' : 'Switch to Slide-over Drawer View'}
                                        >
                                            {isDrawer ? <Maximize2 className="w-4 h-4" /> : <PanelRight className="w-4 h-4" />}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => window.print()}
                                            className="w-8 h-8 rounded-xl hover:bg-black/10 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-all cursor-pointer"
                                            title="Print PM Protocol Sheet"
                                        >
                                            <Printer className="w-4 h-4" />
                                        </button>
                                        <button 
                                            type="button"
                                            onClick={() => setSelectedWorkOrder(null)}
                                            className="w-8 h-8 rounded-xl hover:bg-black/10 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-all cursor-pointer"
                                            title="Close (Esc)"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>

                                {/* Content Body: Complete Master PM Register Specifications */}
                                <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-4">
                                    {/* Section 1: Equipment & Core Master Register Identification */}
                                    <div className="bg-muted/30 border border-border/70 rounded-2xl p-3.5 space-y-3">
                                        <div className="flex items-center justify-between flex-wrap gap-2">
                                            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                                <Box className="w-3.5 h-3.5 text-primary" />
                                                <span>Asset Register Details</span>
                                            </span>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                {/* WHO Badge */}
                                                {whoRole && (
                                                    <span className={cn(
                                                        "px-2 py-0.5 rounded text-[10px] font-semibold tracking-wider uppercase border",
                                                        whoRole.includes('OPERATOR') || whoRole.includes('OWNER')
                                                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                                            : whoRole.includes('EXTERNAL')
                                                            ? "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800"
                                                            : "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                                                    )}>
                                                        WHO: {whoRole}
                                                    </span>
                                                )}

                                                {/* Complexity Badge */}
                                                {complexityLevel && (
                                                    <span className={cn(
                                                        "px-2 py-0.5 rounded text-[10px] font-bold border",
                                                        complexityLevel.toLowerCase() === 'high'
                                                            ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                                                            : complexityLevel.toLowerCase() === 'medium'
                                                            ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                                            : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                                    )}>
                                                        Complexity: {complexityLevel}
                                                    </span>
                                                )}

                                                {/* Criticality Badge */}
                                                {criticalityLevel && (
                                                    <span className={cn(
                                                        "px-2 py-0.5 rounded text-[10px] font-bold border",
                                                        criticalityLevel.startsWith('A')
                                                            ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                                                            : criticalityLevel.startsWith('B')
                                                            ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                                            : "bg-slate-50 dark:bg-slate-900/40 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800"
                                                    )}>
                                                        {criticalityLevel}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                                            <div className="p-2.5 bg-card rounded-xl border border-border/60">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-0.5">
                                                    Asset No
                                                </span>
                                                <div className="font-extrabold text-foreground font-mono text-sm">
                                                    {assetNumber}
                                                </div>
                                            </div>

                                            <div className="p-2.5 bg-card rounded-xl border border-border/60">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-0.5">
                                                    Asset Owned By
                                                </span>
                                                <div className="font-bold text-foreground text-xs sm:text-sm truncate flex items-center gap-1.5">
                                                    <Building2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                                    <span>{assetOwner}</span>
                                                </div>
                                            </div>

                                            <div className="p-2.5 bg-card rounded-xl border border-border/60">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-0.5">
                                                    Machine Segment
                                                </span>
                                                <div className="flex items-center gap-1.5 mt-0.5 overflow-hidden">
                                                    <span className={cn(
                                                        "px-2 py-0.5 rounded text-[11px] font-bold border truncate",
                                                        resolvedSeg.badgeColor
                                                    )}>
                                                        {resolvedSeg.code}: {resolvedSeg.name}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Section 2: Master Schedule Timing & Cadence Grid */}
                                    <div>
                                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-2">
                                            Schedule Timing &amp; Cadence (Master Register)
                                        </span>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                            {/* PROPOSED PM DATE */}
                                            <div className={cn(
                                                "p-3 rounded-xl border",
                                                isOverdue 
                                                    ? "bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800" 
                                                    : "bg-muted/40 border-border/60"
                                            )}>
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                                                    Proposed PM Date
                                                </span>
                                                <div className={cn("font-semibold text-xs sm:text-sm", isOverdue ? "text-rose-600 dark:text-rose-400" : "text-foreground")}>
                                                    {proposedDateStr}
                                                </div>
                                                <span className="text-[11px] font-semibold block mt-0.5">
                                                    {isOverdue ? (
                                                        <span className="text-rose-600 dark:text-rose-400 flex items-center gap-1 font-bold">
                                                            <ShieldAlert className="w-3 h-3" /> Overdue
                                                        </span>
                                                    ) : (
                                                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">Next cycle due</span>
                                                    )}
                                                </span>
                                            </div>

                                            {/* LAST PERFORMED */}
                                            <div className="p-3 bg-muted/40 rounded-xl border border-border/60">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                                                    Last Performed
                                                </span>
                                                <div className="font-bold text-foreground text-xs sm:text-sm">
                                                    {lastPerformedStr}
                                                </div>
                                                <span className="text-[11px] text-muted-foreground font-medium block mt-0.5">
                                                    {lastPersonnel !== 'Not recorded' ? `By ${lastPersonnel}` : 'No completed job yet'}
                                                </span>
                                            </div>

                                            {/* EST. TIME */}
                                            <div className="p-3 bg-muted/40 rounded-xl border border-border/60">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                                                    Est. Time (Capacity)
                                                </span>
                                                <div className="flex items-center gap-1.5 font-bold text-foreground text-xs sm:text-sm">
                                                    <Clock className="w-3.5 h-3.5 text-primary" />
                                                    <span>{estimatedDuration}</span>
                                                </div>
                                                <span className="text-[11px] text-muted-foreground font-medium block mt-0.5">
                                                    {estHours} hrs allocated
                                                </span>
                                            </div>

                                            {/* FREQUENCY */}
                                            <div className="p-3 bg-muted/40 rounded-xl border border-border/60">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                                                    Cadence Frequency
                                                </span>
                                                <div className="flex items-center gap-1.5 font-bold text-foreground text-xs sm:text-sm">
                                                    <span 
                                                        className="w-4 h-4 rounded text-white flex items-center justify-center text-[9px] font-semibold shrink-0" 
                                                        style={{ backgroundColor: freqColor }}
                                                    >
                                                        {freqLetter}
                                                    </span>
                                                    <span>{freqLabel}</span>
                                                </div>
                                                <span className="text-[11px] text-muted-foreground font-medium block mt-0.5">
                                                    Cadence cycle
                                                </span>
                                            </div>

                                            {/* USAGE FREQUENCY */}
                                            <div className="p-3 bg-muted/40 rounded-xl border border-border/60">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                                                    Usage Frequency
                                                </span>
                                                <div className="font-bold text-foreground text-xs sm:text-sm truncate">
                                                    {usageFrequency}
                                                </div>
                                                <span className="text-[11px] text-muted-foreground font-medium block mt-0.5">
                                                    {isMeter ? 'Meter / Runtime rule' : 'Time-based rule'}
                                                </span>
                                            </div>

                                            {/* LAST PERSONNEL */}
                                            <div className="p-3 bg-muted/40 rounded-xl border border-border/60">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                                                    Last Personnel
                                                </span>
                                                <div className="font-bold text-foreground text-xs sm:text-sm truncate">
                                                    {lastPersonnel}
                                                </div>
                                                <span className="text-[11px] text-muted-foreground font-medium block mt-0.5">
                                                    Previous signoff
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Reschedule Audit History Card if Rescheduled */}
                                    {drawerRescheduleAudits.length > 0 && (
                                        <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shadow-xs">
                                                        <History className="w-4 h-4" />
                                                    </div>
                                                    <div>
                                                        <span className="text-xs font-semibold uppercase tracking-wider text-amber-900 dark:text-amber-200 block">
                                                            Reschedule Audit History
                                                        </span>
                                                        <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold">
                                                            Section D.4 Compliance · {drawerRescheduleAudits.length} postponement{drawerRescheduleAudits.length > 1 ? 's' : ''} logged
                                                        </span>
                                                    </div>
                                                </div>
                                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-amber-500 text-white shadow-2xs">
                                                    Rescheduled
                                                </span>
                                            </div>

                                            <div className="space-y-2">
                                                {drawerRescheduleAudits.slice().reverse().map((entry, idx) => (
                                                    <div key={idx} className="p-3 bg-card rounded-xl border border-amber-500/25 space-y-1.5 shadow-2xs">
                                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Reason:</span>
                                                                <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded border border-amber-500/30">
                                                                    {entry.reason}
                                                                </span>
                                                            </div>
                                                            <span className="text-[10px] font-semibold text-muted-foreground">
                                                                {entry.changedAt ? format(new Date(entry.changedAt), 'MMM d, yyyy · h:mm a') : 'Recent'}
                                                            </span>
                                                        </div>

                                                        {entry.notes && (
                                                            <p className="text-xs text-muted-foreground italic bg-muted/40 p-2 rounded-lg border border-border/40">
                                                                "{entry.notes}"
                                                            </p>
                                                        )}

                                                        <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/50">
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <span>Original Target: <strong className="text-foreground">{entry.previousDueDate ? format(new Date(entry.previousDueDate), 'MMM d, yyyy') : 'Earlier'}</strong></span>
                                                                <span>➜</span>
                                                                <span>Revised: <strong className="text-primary">{entry.newDueDate ? format(new Date(entry.newDueDate), 'MMM d, yyyy') : proposedDateStr}</strong></span>
                                                            </div>
                                                            {entry.changedBy && (
                                                                <span className="text-[10px] font-bold text-muted-foreground">
                                                                    By {entry.changedBy}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Section 3: Eligible Team & Qualified Technicians Roster */}
                                    <div className="p-3.5 bg-muted/30 border border-border/70 rounded-2xl space-y-2.5">
                                        <div className="flex items-center justify-between flex-wrap gap-2">
                                            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                                <Users className="w-3.5 h-3.5 text-primary" />
                                                <span>Eligible Team &amp; Qualified Personnel</span>
                                            </span>
                                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                                                <Users className="w-3 h-3 text-primary shrink-0" />
                                                <span>{eligibleTeam || 'No team assigned'}</span>
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-2 flex-wrap pt-1">
                                            {eligibleTechs.length === 0 ? (
                                                <span className="text-xs text-muted-foreground italic">No technician assigned</span>
                                            ) : eligibleTechs.map((tech) => (
                                                <div
                                                    key={tech.id}
                                                    className={cn(
                                                        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors shadow-2xs",
                                                        tech.isLead
                                                            ? "bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-800"
                                                            : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                                                    )}
                                                >
                                                    <div 
                                                        className={cn(
                                                            "w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-semibold text-white shrink-0",
                                                            tech.isLead ? "bg-sky-600" : "bg-emerald-600"
                                                        )}
                                                    >
                                                        {tech.name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase()}
                                                    </div>
                                                    <span>{tech.name}</span>
                                                    {tech.isLead && (
                                                        <span className="text-[9px] bg-sky-200 dark:bg-sky-900/60 text-sky-900 dark:text-sky-100 font-semibold uppercase px-1.5 py-0.2 rounded ml-0.5">
                                                            Lead
                                                        </span>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Section 4: Co-located Bundling Notice (if bundled) */}
                                    {selectedWorkOrder.isBundled && (
                                        <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                                            <Layers className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                            <div>
                                                <span className="font-bold block text-sm">⚡ Smart Co-located Bundling Active</span>
                                                <span className="text-xs opacity-90 leading-relaxed">
                                                    This task is grouped with <strong className="font-bold">{selectedWorkOrder.bundledWith || 'Daily walk-around'}</strong> on asset {selectedWorkOrder.assetCode} during the same maintenance visit. Bundling eliminates redundant machine cooldown and saves ~10 minutes of travel downtime.
                                                </span>
                                            </div>
                                        </div>
                                    )}

                                    {/* Section 5: Planned Materials (Spares & Consumables) */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="p-3.5 bg-muted/30 border border-border/70 rounded-2xl flex flex-col justify-between">
                                            <div>
                                                <div className="flex items-center justify-between mb-1.5">
                                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                                        <Package className="w-3.5 h-3.5 text-primary" />
                                                        <span>Planned Spares</span>
                                                    </span>
                                                    {sparesStockStatus === 'in_stock' && (
                                                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300/50">
                                                            In Stock
                                                        </span>
                                                    )}
                                                    {sparesStockStatus === 'low_stock' && (
                                                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-300/50">
                                                            Low / Out of Stock
                                                        </span>
                                                    )}
                                                </div>
                                                <p className={cn("text-xs leading-relaxed", plannedSpares ? "font-semibold text-foreground" : "text-muted-foreground italic")}>
                                                    {plannedSpares || 'No planned spares specified'}
                                                </p>
                                            </div>
                                            {plannedSpares && (
                                                <span className="text-[10px] text-muted-foreground mt-2 block italic">
                                                    Linked to preventive schedule
                                                </span>
                                            )}
                                        </div>

                                        <div className="p-3.5 bg-muted/30 border border-border/70 rounded-2xl flex flex-col justify-between">
                                            <div>
                                                <div className="flex items-center justify-between mb-1.5">
                                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                                        <Wrench className="w-3.5 h-3.5 text-primary" />
                                                        <span>Planned Consumables</span>
                                                    </span>
                                                </div>
                                                <p className={cn("text-xs leading-relaxed", plannedConsumables ? "font-semibold text-foreground" : "text-muted-foreground italic")}>
                                                    {plannedConsumables || 'No planned consumables specified'}
                                                </p>
                                            </div>
                                            {plannedConsumables && (
                                                <span className="text-[10px] text-muted-foreground mt-2 block italic">
                                                    From schedule specification
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Section 6: Standard Protocol Procedure (Read-Only Preview for Job Cards) */}
                                    <div className="space-y-2.5">
                                        <div className="flex items-center justify-between flex-wrap gap-2">
                                            <div className="flex items-center gap-2">
                                                <ClipboardList className="w-4 h-4 text-primary" />
                                                <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
                                                    Protocol Checklist: {checklistTitle}
                                                </span>
                                            </div>
                                            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground bg-muted px-2.5 py-0.5 rounded-full border border-border">
                                                Job Card SOP · {checklistItems.length} Steps
                                            </span>
                                        </div>

                                        <div className="px-3 py-2 rounded-xl bg-primary/5 border border-primary/15 text-[11px] text-muted-foreground flex items-center gap-2">
                                            <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                                            <span>
                                                These procedural steps will be verified and executed by the assigned technician on the active Job Card.
                                            </span>
                                        </div>

                                        {/* Checklist Items list (Read-Only) */}
                                        <div className="space-y-1.5 bg-muted/20 rounded-2xl p-3 sm:p-4 border border-border/60">
                                            {checklistItems.length === 0 ? (
                                                <div className="py-4 text-center text-xs text-muted-foreground italic">
                                                    No protocol checklist or planned tasks attached to this PM schedule.
                                                </div>
                                            ) : checklistItems.map((item, idx) => (
                                                <div
                                                    key={item.id}
                                                    className="flex items-start gap-3 p-2.5 rounded-xl border border-border/60 bg-card transition-colors select-none"
                                                >
                                                    <div className="w-5 h-5 rounded-md bg-muted text-foreground/80 font-mono font-semibold text-[10px] flex items-center justify-center shrink-0 mt-0.5 border border-border">
                                                        {idx + 1}
                                                    </div>
                                                    <div className="flex-1 min-w-0 text-xs">
                                                        <div className="flex items-center gap-2 mb-0.5">
                                                            <span className="text-[10px] font-bold text-muted-foreground">Step {idx + 1}</span>
                                                            {item.category && (
                                                                <span className="text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.2 rounded bg-muted text-muted-foreground border border-border/60">
                                                                    {item.category}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <span className="leading-relaxed block text-foreground/90 font-medium">
                                                            {item.text}
                                                        </span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                {/* Optional Mark Missed/Overdue PM Inactive Panel */}
                                {isOverdue && isMarkInactiveOpen && (
                                    <div className="px-5 py-3.5 border-t border-border bg-rose-50/60 dark:bg-rose-950/20 shrink-0 space-y-2.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-semibold text-foreground">
                                                    Close Past Overdue PM &amp; Mark Inactive <span className="text-rose-600">*</span>
                                                </span>
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-600 text-white">
                                                    {freqLetter} +{selectedWorkOrder.overdueDays || Math.max(1, differenceInCalendarDays(new Date(), new Date(selectedWorkOrder.date || sched?.nextDueDate || new Date())))}d ({selectedWorkOrder.overdueDays || Math.max(1, differenceInCalendarDays(new Date(), new Date(selectedWorkOrder.date || sched?.nextDueDate || new Date())))} days overdue)
                                                </span>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsMarkInactiveOpen(false);
                                                    setInactiveComment('');
                                                }}
                                                className="text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                        <textarea
                                            rows={2}
                                            required
                                            value={inactiveComment}
                                            onChange={(e) => setInactiveComment(e.target.value)}
                                            placeholder="Required: Enter manual reason for closing this past overdue PM (e.g. Missed last week; covered by this week's PM)..."
                                            className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-card text-foreground outline-none focus:border-primary resize-none"
                                        />
                                        <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer select-none">
                                            <input
                                                type="checkbox"
                                                checked={runNewCycleOnInactive}
                                                onChange={(e) => setRunNewCycleOnInactive(e.target.checked)}
                                                className="rounded border-border text-primary focus:ring-primary cursor-pointer"
                                            />
                                            <span>Also generate fresh PM Work Order for the current cycle (skip overdue &amp; run new)</span>
                                        </label>
                                        <div className="flex items-center justify-between gap-2">
                                            <span className={cn("text-[11px]", !inactiveComment.trim() ? "text-rose-600 dark:text-rose-400 font-semibold" : "text-muted-foreground")}>
                                                {!inactiveComment.trim()
                                                    ? 'Manual comment is required before closing this overdue PM.'
                                                    : runNewCycleOnInactive
                                                    ? 'Closes the old missed job with your reason and immediately creates a fresh job for this cycle.'
                                                    : 'Closes this past overdue job with your reason and advances to the next future cycle.'}
                                            </span>
                                            <button
                                                type="button"
                                                disabled={isMarkingInactive || !inactiveComment.trim()}
                                                onClick={async () => {
                                                    if (!inactiveComment.trim()) {
                                                        toast.error('Please enter a manual comment/reason before closing.');
                                                        return;
                                                    }
                                                    const realSchedId = sched?.id || selectedWorkOrder.scheduleId || selectedWorkOrder.schedule?.id || (selectedWorkOrder.id ? String(selectedWorkOrder.id).split('__')[0] : null);
                                                    if (!realSchedId) return;
                                                    const daysVal = selectedWorkOrder.overdueDays || Math.max(1, differenceInCalendarDays(new Date(), new Date(selectedWorkOrder.date || sched?.nextDueDate || new Date())));
                                                    setIsMarkingInactive(true);
                                                    try {
                                                        const { data: res } = await api.post(`/preventive-maintenance/${realSchedId}/mark-inactive`, {
                                                            comment: inactiveComment.trim(),
                                                            overdueDays: daysVal,
                                                            missedDate: (selectedWorkOrder.date || sched?.nextDueDate || new Date()).toISOString?.() || selectedWorkOrder.date || sched?.nextDueDate,
                                                            runNewCycle: runNewCycleOnInactive,
                                                        });
                                                        queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
                                                        queryClient.invalidateQueries({ queryKey: ['work-orders'] });
                                                        toast.success(
                                                            res?.generatedNewWorkOrderNo
                                                                ? `Closed overdue ${pmNumber} (${freqLetter} +${daysVal}d) and created fresh WO #${res.generatedNewWorkOrderNo}!`
                                                                : `Closed overdue ${pmNumber} (${freqLetter} +${daysVal}d) as inactive.`
                                                        );
                                                        setInactiveComment('');
                                                        setIsMarkInactiveOpen(false);
                                                        setSelectedWorkOrder(null);
                                                    } catch (err: any) {
                                                        toast.error(err?.response?.data?.message || 'Failed to mark PM inactive');
                                                    } finally {
                                                        setIsMarkingInactive(false);
                                                    }
                                                }}
                                                className="h-8 px-3.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg transition-all cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                                            >
                                                {isMarkingInactive ? 'Processing...' : runNewCycleOnInactive ? 'Close Old & Run New PM' : 'Confirm & Close Overdue'}
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Footer Actions */}
                                <div className="px-5 py-3.5 border-t border-border bg-card/80 backdrop-blur-xs flex flex-col sm:flex-row sm:items-center justify-between shrink-0 gap-3">
                                    {/* Left: Edit Master Schedule */}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const rowToEdit = sched || {
                                                id: baseSchedId || selectedWorkOrder.id,
                                                assetId: sched?.assetId || (assets || []).find((a: any) => a.barCode === assetNumber || a.name === assetDescription)?.id,
                                                name: pmNumber,
                                                woTitle: assetDescription,
                                                frequencyType: fType,
                                                frequencyValue: fVal,
                                                priority: selectedWorkOrder.isPriority ? 'HIGH' : 'MEDIUM',
                                                durationHours: estHours,
                                                asset: { name: assetDescription, barCode: assetNumber },
                                                assignedTo: { user: { name: leadTechName } }
                                            };
                                            setSelectedWorkOrder(null);
                                            onSelectSchedule(rowToEdit);
                                        }}
                                        className="h-9 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                                        title="Open full master PM schedule to edit cadence, asset, or SOP rules"
                                    >
                                        <Wrench className="w-3.5 h-3.5 text-white" />
                                        <span className="text-white">Edit Schedule</span>
                                    </button>

                                    {/* Right: Operational Actions & Dismiss */}
                                    <div className="flex items-center gap-2.5 justify-end flex-wrap">
                                        {/* Create Work Order (Amber with pure white bold text) */}
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                try {
                                                    await api.post('/preventive-maintenance/trigger-process');
                                                    queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
                                                    queryClient.invalidateQueries({ queryKey: ['work-orders'] });
                                                    toast.success(`Generated work order for ${pmNumber}!`, { icon: '⚡' });
                                                } catch (err: any) {
                                                    toast.error('Failed to trigger work order');
                                                }
                                            }}
                                            className="h-9 px-4 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer shadow-xs"
                                            title="Create active Work Order immediately"
                                        >
                                            <Zap className="w-3.5 h-3.5 text-white" />
                                            <span className="text-white">Create Work Order</span>
                                        </button>

                                        {/* Optional Mark Inactive (for Overdue / Missed PMs) */}
                                        {isOverdue && (
                                            <button
                                                type="button"
                                                onClick={() => setIsMarkInactiveOpen((prev) => !prev)}
                                                className="h-9 px-3.5 bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                                                title="Optionally mark this missed/overdue PM as inactive with a comment"
                                            >
                                                <span className="text-white">Mark Inactive</span>
                                            </button>
                                        )}

                                        {/* Reschedule (Rose with pure white bold text) */}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const realSchedId = sched?.id || selectedWorkOrder.scheduleId || selectedWorkOrder.schedule?.id || (selectedWorkOrder.id ? String(selectedWorkOrder.id).split('__')[0] : null);
                                                const dummyOrder = {
                                                    id: realSchedId,
                                                    calendarItemId: selectedWorkOrder.id,
                                                    isPMSchedule: true,
                                                    pmScheduleId: realSchedId,
                                                    workOrderNo: pmNumber,
                                                    title: assetDescription || sched?.name || 'PM Protocol',
                                                    dueDate: selectedWorkOrder.date || sched?.nextDueDate,
                                                    asset: sched?.asset || { name: assetDescription, barCode: assetNumber }
                                                };
                                                setRescheduleTargetOrder(dummyOrder);
                                                setIsRescheduleModalOpen(true);
                                            }}
                                            className="h-9 px-3.5 bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                                            title="Reschedule overdue PM to a new date with mandatory audit reason"
                                        >
                                            <CalendarClock className="w-3.5 h-3.5 text-white" />
                                            <span className="text-white">Reschedule</span>
                                        </button>

                                        {/* Close */}
                                        <button
                                            type="button"
                                            onClick={() => setSelectedWorkOrder(null)}
                                            className="h-9 px-4 border border-border bg-card hover:bg-muted text-foreground text-xs font-bold rounded-lg transition-all cursor-pointer shadow-2xs"
                                        >
                                            Close
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })(),
                document.body
            )}

            {/* Reschedule Job Card Modal (Section D.4 Mandatory Reason) */}
            {rescheduleTargetOrder && (
                <RescheduleJobCardModal
                    isOpen={isRescheduleModalOpen}
                    onClose={() => {
                        setIsRescheduleModalOpen(false);
                        setRescheduleTargetOrder(null);
                    }}
                    workOrder={rescheduleTargetOrder}
                    onSuccess={(updatedData: any) => {
                        queryClient.invalidateQueries({ queryKey: ['pm-schedules'] });
                        queryClient.invalidateQueries({ queryKey: ['work-orders'] });

                        if (rescheduleTargetOrder?.calendarItemId && updatedData?.newDueDate) {
                            const targetDate = new Date(updatedData.newDueDate);
                            const targetDateKey = format(targetDate, 'yyyy-MM-dd');
                            setItemDateOverrides(prev => ({
                                ...prev,
                                [rescheduleTargetOrder.calendarItemId]: targetDateKey,
                                ...(rescheduleTargetOrder.id ? { [rescheduleTargetOrder.id]: targetDateKey } : {})
                            }));
                            setCustomMovedItems(prev => ({
                                ...prev,
                                [rescheduleTargetOrder.calendarItemId]: {
                                    ...selectedWorkOrder,
                                    date: targetDate,
                                    isOverdue: false
                                }
                            }));
                        }

                        setSelectedWorkOrder(null);
                        toast.success('PM successfully rescheduled to new target date with audit trail.');
                    }}
                />
            )}

            {/* Technician Consolidated PM Works Modal */}
            {inspectedTech && (
                <div className="fixed inset-0 z-[320] flex items-center justify-center p-4">
                    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs" onClick={() => setInspectedTech(null)} />
                    <div className="relative w-full max-w-3xl max-h-[85vh] bg-card border border-border rounded-3xl shadow-2xl flex flex-col overflow-hidden">
                        <div className="px-6 py-4 border-b border-border flex items-center justify-between gap-4 bg-card shrink-0">
                            <div className="flex items-center gap-3 min-w-0">
                                <div
                                    className="w-9 h-9 rounded-full text-white font-semibold text-xs flex items-center justify-center shrink-0 shadow-xs"
                                    style={{ backgroundColor: getTechColor(inspectedTech.initials, inspectedTech.name) }}
                                >
                                    {inspectedTech.initials}
                                </div>
                                <div className="min-w-0">
                                    <h3 className="text-[16px] font-semibold text-foreground truncate">
                                        {inspectedTech.name} — Assigned PM Works
                                    </h3>
                                    <p className="text-[12px] text-muted-foreground">
                                        {inspectedTechSchedules.length} PM schedule{inspectedTechSchedules.length === 1 ? '' : 's'} ·{' '}
                                        {inspectedTechSchedules.reduce((sum: number, r: any) => sum + r.hours, 0).toFixed(1)}h total
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setInspectedTech(null)}
                                className="p-2 rounded-xl text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="px-6 py-3 border-b border-border/70 bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                {(['ALL', 'Daily', 'Weekly', 'Monthly', 'Quarterly', 'Half-yearly', 'Yearly'] as const).map(freqOpt => (
                                    <button
                                        key={freqOpt}
                                        type="button"
                                        onClick={() => setTechListFreqFilter(freqOpt)}
                                        className={cn(
                                            'px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer border',
                                            techListFreqFilter === freqOpt
                                                ? 'bg-primary text-white border-primary'
                                                : 'bg-card text-muted-foreground border-border hover:text-foreground'
                                        )}
                                    >
                                        {freqOpt === 'ALL' ? 'All Frequencies' : freqOpt}
                                    </button>
                                ))}
                            </div>
                            <div className="relative w-full sm:w-56">
                                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={techListSearch}
                                    onChange={(e) => setTechListSearch(e.target.value)}
                                    placeholder="Search PM or asset..."
                                    className="w-full pl-8 pr-3 py-1.5 text-[12px] bg-card border border-border rounded-xl focus:outline-none focus:border-primary"
                                />
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-6 space-y-2">
                            {inspectedTechSchedules.length === 0 ? (
                                <div className="py-12 text-center text-muted-foreground text-sm">
                                    No PM schedules found for {inspectedTech.name} matching this filter.
                                </div>
                            ) : (
                                inspectedTechSchedules.map((row: any) => (
                                    <div
                                        key={row.id}
                                        onClick={() => {
                                            setInspectedTech(null);
                                            onSelectSchedule(row.schedule);
                                        }}
                                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border border-border bg-card hover:border-primary/40 hover:bg-muted/20 transition-all cursor-pointer"
                                    >
                                        <div className="min-w-0 space-y-1">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span
                                                    className="px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider"
                                                    style={{
                                                        backgroundColor: row.freqMeta?.cardBg,
                                                        color: row.freqMeta?.hex,
                                                        border: `1px solid ${row.freqMeta?.cardBorder}`,
                                                    }}
                                                >
                                                    {row.freqLabel}
                                                </span>
                                                <span className="text-[11px] font-bold text-muted-foreground">
                                                    {row.pmCode}
                                                </span>
                                                {row.isOverdue && (
                                                    <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                                                        Overdue
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[14px] font-bold text-foreground truncate">{row.title}</p>
                                            <p className="text-[12px] text-muted-foreground truncate">
                                                Asset: <span className="font-semibold text-foreground/80">{row.assetName}</span>
                                                {row.assetCode ? ` (${row.assetCode})` : ''}
                                            </p>
                                        </div>

                                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0 text-right">
                                            <div className="inline-flex items-center gap-1.5 text-[12px] font-bold text-foreground">
                                                <CalendarIcon className="w-3.5 h-3.5 text-primary" />
                                                {row.date ? format(row.date, 'dd MMM yyyy') : 'No due date'}
                                            </div>
                                            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                                                <Clock className="w-3 h-3" />
                                                {row.hours.toFixed(1)}h
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

