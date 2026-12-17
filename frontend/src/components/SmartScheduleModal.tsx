import React, { useState, useMemo } from 'react';
import { 
    X, ChevronDown, Calendar, Clock, User, Zap, Users, ClipboardList,
    Filter, ChevronLeft, ChevronRight, Check,
    CheckCircle2, AlertCircle, AlertTriangle, FileText,
    MapPin, Box, Save, Tag, ArrowRight
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useUsers } from '../hooks/useUsers';
import { useShifts } from '../hooks/useShifts';
import { useWorkOrders } from '../hooks/useWorkOrders';
import { useLocations, useAssets } from '../hooks/useData';
import { type WorkOrderSync } from '../lib/db';
import { toast } from 'react-hot-toast';
import { format, parseISO } from 'date-fns';

interface SmartScheduleModalProps {
    isOpen: boolean;
    onClose: () => void;
    currentDate: Date;
}

interface IncompleteWorkOrder {
    id: string;
    woNumber: any;
    title: string;
    missingFields: { key: string; label: string }[];
    current: {
        locationId?: string;
        assetId?: string;
        category?: string;
        dueDate?: string;
        estimatedHours?: number;
    };
}

export const SmartScheduleModal: React.FC<SmartScheduleModalProps> = ({ isOpen, onClose, currentDate }) => {
    const { data: users = [] } = useUsers();
    const { shifts = [] } = useShifts();
    const { data: locations = [] } = useLocations();
    const { data: assets = [] } = useAssets();
    const { workOrders = [], bulkUpdate, smartSchedule, updateWorkOrder } = useWorkOrders({ limit: 500, enabled: isOpen });

    // Formatting date helper
    const formatDateToYYYYMMDD = (d: Date) => {
        return d.toISOString().split('T')[0];
    };

    // Form States
    const [startDateStr, setStartDateStr] = useState(formatDateToYYYYMMDD(currentDate));
    const [endDateStr, setEndDateStr] = useState(formatDateToYYYYMMDD(currentDate));
    const [selectedShiftId, setSelectedShiftId] = useState<string>('');
    const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
    const [selectedWoIds, setSelectedWoIds] = useState<string[]>([]);
    const [showCustomTimeRange, setShowCustomTimeRange] = useState(false);
    const [showAllOpen, setShowAllOpen] = useState(false);
    
    // Missing Fields Modal States
    const [showMissingFieldsModal, setShowMissingFieldsModal] = useState(false);
    const [incompleteWos, setIncompleteWos] = useState<IncompleteWorkOrder[]>([]);
    const [draftEdits, setDraftEdits] = useState<Record<string, any>>({});
    const [isSavingDrafts, setIsSavingDrafts] = useState(false);

    // Accordion Sections State
    const [expandedSections, setExpandedSections] = useState({
        when: true,
        who: true,
        what: true
    });

    // Pagination for Work Orders Section (4 per page)
    const [woPage, setWoPage] = useState(1);
    const woPerPage = 4;

    // Helper: check if work order is open (handles both mapped 'Complete'/'Closed' and raw 'COMPLETED'/'CLOSED')
    const isWOOpen = (wo: WorkOrderSync) => {
        const st = String(wo?.status || '').trim().toUpperCase();
        return !['COMPLETE', 'COMPLETED', 'CLOSED', 'CANCELLED', 'CANCELED', 'ARCHIVED'].includes(st);
    };

    // Total open work orders count
    const openCount = useMemo(() => {
        return (workOrders || []).filter(isWOOpen).length;
    }, [workOrders]);

    // Filter candidate work orders to show in the list
    const candidateWorkOrders = useMemo(() => {
        return (workOrders || []).filter((wo: WorkOrderSync) => {
            if (!isWOOpen(wo)) return false;
            if (showAllOpen) return true;
            return !wo.startDate || !wo.assignedToId;
        });
    }, [workOrders, showAllOpen]);

    // Paginated candidate work orders
    const paginatedWos = useMemo(() => {
        const startIndex = (woPage - 1) * woPerPage;
        return candidateWorkOrders.slice(startIndex, startIndex + woPerPage);
    }, [candidateWorkOrders, woPage]);

    const totalWoPages = Math.max(1, Math.ceil(candidateWorkOrders.length / woPerPage));

    const toggleSection = (section: 'when' | 'who' | 'what') => {
        setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
    };

    // Select Page handlers
    const handleSelectAllUsersOnPage = () => {
        const allUserIds = (users || []).map(u => u.userOrgId || u.id);
        const allSelected = allUserIds.length > 0 && allUserIds.every(id => selectedUserIds.includes(id));
        if (allSelected) {
            setSelectedUserIds([]);
        } else {
            setSelectedUserIds(allUserIds);
        }
    };

    const handleSelectAllWosOnPage = () => {
        const pageWoIds = (paginatedWos || []).map(wo => wo.id);
        const allSelected = pageWoIds.length > 0 && pageWoIds.every(id => selectedWoIds.includes(id));
        if (allSelected) {
            setSelectedWoIds(prev => prev.filter(id => !pageWoIds.includes(id)));
        } else {
            setSelectedWoIds(prev => Array.from(new Set([...prev, ...pageWoIds])));
        }
    };

    const handleToggleUserSelection = (userId: string) => {
        setSelectedUserIds(prev => 
            prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
        );
    };

    const handleToggleWoSelection = (woId: string) => {
        setSelectedWoIds(prev => 
            prev.includes(woId) ? prev.filter(id => id !== woId) : [...prev, woId]
        );
    };

    const formatRangeDisplay = (startStr: string, endStr: string) => {
        try {
            const start = new Date(startStr);
            const end = new Date(endStr);
            if (isNaN(start.getTime()) || isNaN(end.getTime())) return `${startStr} - ${endStr}`;
            return `${format(start, 'MM/dd/yyyy')} - ${format(end, 'MM/dd/yyyy')}`;
        } catch {
            return `${startStr} - ${endStr}`;
        }
    };

    const handleDraftChange = (woId: string, field: string, value: any) => {
        setDraftEdits(prev => ({
            ...prev,
            [woId]: {
                ...(prev[woId] || {}),
                [field]: value
            }
        }));
    };

    // Save single work order from the missing fields modal
    const handleSaveSingleWo = async (woId: string) => {
        const edits = draftEdits[woId];
        if (!edits) return;
        const payload: any = {};
        if (edits.locationId) payload.locationId = edits.locationId;
        if (edits.assetId) payload.assetId = edits.assetId;
        if (edits.category) payload.category = edits.category;
        if (edits.dueDate) payload.dueDate = new Date(edits.dueDate).toISOString();
        if (edits.estimatedHours) payload.estimatedHours = Number(edits.estimatedHours);

        try {
            await updateWorkOrder.mutateAsync({ id: woId, data: payload });
            toast.success('Work order details updated!');
            setIncompleteWos(prev => prev.filter(w => w.id !== woId));
            if (incompleteWos.length <= 1) {
                setShowMissingFieldsModal(false);
            }
        } catch (err: any) {
            toast.error('Failed to save: ' + (err.response?.data?.message || err.message || ''));
        }
    };

    // Save all missing fields and immediately run smart schedule
    const handleSaveAllAndSchedule = async () => {
        setIsSavingDrafts(true);
        try {
            const updates = incompleteWos.map(async (item) => {
                const edits = draftEdits[item.id];
                if (!edits) return;
                const payload: any = {};
                if (edits.locationId) payload.locationId = edits.locationId;
                if (edits.assetId) payload.assetId = edits.assetId;
                if (edits.category) payload.category = edits.category;
                if (edits.dueDate) payload.dueDate = new Date(edits.dueDate).toISOString();
                if (edits.estimatedHours) payload.estimatedHours = Number(edits.estimatedHours);

                if (Object.keys(payload).length > 0) {
                    await updateWorkOrder.mutateAsync({ id: item.id, data: payload });
                }
            });

            await Promise.all(updates);
            toast.success('Updated missing fields!');
            setShowMissingFieldsModal(false);
            // Proceed with smart schedule
            await handleGenerate(true);
        } catch (err: any) {
            toast.error('Error saving fields: ' + (err.response?.data?.message || err.message || ''));
        } finally {
            setIsSavingDrafts(false);
        }
    };

    // Run Optimization Scheduling Logic
    const handleGenerate = async (force = false) => {
        if (selectedUserIds.length === 0 || selectedWoIds.length === 0) return;

        if (!force) {
            const selectedWos = (workOrders || []).filter(wo => selectedWoIds.includes(wo.id));
            const missingList: IncompleteWorkOrder[] = [];

            selectedWos.forEach(wo => {
                const missing: { key: string; label: string }[] = [];
                if (!wo.locationId) missing.push({ key: 'locationId', label: 'Location' });
                if (!wo.assetId) missing.push({ key: 'assetId', label: 'Asset' });
                if (!wo.dueDate) missing.push({ key: 'dueDate', label: 'Due Date' });
                if (!wo.category) missing.push({ key: 'category', label: 'Category' });

                if (missing.length > 0) {
                    missingList.push({
                        id: wo.id,
                        woNumber: wo.woNumber,
                        title: wo.title || 'Untitled',
                        missingFields: missing,
                        current: {
                            locationId: wo.locationId || '',
                            assetId: wo.assetId || '',
                            category: wo.category || '',
                            dueDate: wo.dueDate ? wo.dueDate.split('T')[0] : '',
                            estimatedHours: wo.estimatedHours || 1
                        }
                    });
                }
            });

            if (missingList.length > 0) {
                setIncompleteWos(missingList);
                const initialDrafts: Record<string, any> = {};
                missingList.forEach(item => {
                    initialDrafts[item.id] = { ...item.current };
                });
                setDraftEdits(initialDrafts);
                setShowMissingFieldsModal(true);
                return;
            }
        }

        setShowMissingFieldsModal(false);
        try {
            await smartSchedule.mutateAsync({
                startDate: startDateStr,
                endDate: endDateStr,
                shiftId: selectedShiftId || undefined,
                technicianIds: selectedUserIds,
                workOrderIds: selectedWoIds
            });
            onClose();
        } catch (error: any) {
            // Error handling is managed by the mutation promise toast
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-[#0F172A]/80 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose} />
            
            <div className="relative bg-card w-full max-w-[850px] max-h-[90vh] rounded-[24px] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="px-6 py-4 border-b border-border/60 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                            <Zap className="w-4 h-4 fill-current" />
                        </div>
                        <h2 className="text-lg font-black text-foreground">Smart Schedule</h2>
                    </div>
                    <button onClick={onClose} className="p-1.5 hover:bg-muted/60 rounded-full transition-colors text-muted-foreground hover:text-foreground">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar bg-background">
                    
                    {/* Section 1: When should the work be scheduled? */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-black text-muted-foreground uppercase tracking-wider">Date Range</label>
                                    <div className="flex items-center gap-2 border border-border rounded-xl px-3 py-2 bg-card">
                                        <input 
                                            type="date" 
                                            value={startDateStr} 
                                            onChange={(e) => setStartDateStr(e.target.value)} 
                                            className="text-xs font-bold text-foreground outline-none w-full bg-transparent"
                                        />
                                        <span className="text-muted-foreground font-bold text-xs shrink-0">to</span>
                                        <input 
                                            type="date" 
                                            value={endDateStr} 
                                            onChange={(e) => setEndDateStr(e.target.value)} 
                                            className="text-xs font-bold text-foreground outline-none w-full bg-transparent"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-black text-muted-foreground uppercase tracking-wider">Shift</label>
                                    <div className="relative">
                                        <select 
                                            value={selectedShiftId} 
                                            onChange={(e) => setSelectedShiftId(e.target.value)}
                                            className="w-full px-3 py-2 bg-card border border-border rounded-xl text-xs font-bold text-foreground outline-none appearance-none pr-9 hover:border-primary/40 transition-colors"
                                        >
                                            <option value="">All Shifts (Default 8h)</option>
                                            {(shifts || []).map((s: any, idx: number) => (
                                                <option key={s.id || `shift-${idx}`} value={s.id}>{s.name} ({s.startTime} - {s.endTime})</option>
                                            ))}
                                        </select>
                                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                                    </div>
                                </div>
                    </div>

                    {/* Section 2: Who should be considered for the schedule? */}
                    <div className="bg-card border border-border rounded-[20px] shadow-2xs overflow-hidden">
                        <button 
                            onClick={() => toggleSection('who')}
                            className="w-full px-5 py-3.5 flex items-center justify-between border-b border-border/50 bg-muted/20 hover:bg-muted/30 transition-colors"
                        >
                            <div className="flex items-center gap-2.5">
                                <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform", expandedSections.who && "rotate-180")} />
                                <Users className="w-4 h-4 text-primary" />
                                <span className="text-sm font-extrabold text-foreground">Who should be considered for the schedule?</span>
                            </div>
                            <span className={cn(
                                "text-xs font-bold pr-1",
                                selectedUserIds.length > 0 ? "text-primary" : "text-muted-foreground"
                            )}>
                                {selectedUserIds.length} team member(s) selected
                            </span>
                        </button>

                        {expandedSections.who && (
                            <div className="p-4 sm:p-5 space-y-3 animate-in slide-in-from-top-2 duration-200">
                                <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-extrabold text-foreground">Team Members</span>
                                        <span className="bg-primary/10 text-primary px-2 py-0.5 rounded-full text-[11px] font-black">{(users || []).length}</span>
                                    </div>
                                    <button 
                                        type="button"
                                        onClick={handleSelectAllUsersOnPage}
                                        className="px-3 py-1 border border-border rounded-lg text-xs font-bold text-foreground/80 hover:bg-muted/60 transition-colors cursor-pointer"
                                    >
                                        {(users || []).length > 0 && (users || []).every(u => selectedUserIds.includes(u.userOrgId || u.id)) ? 'Clear all' : 'Select all'}
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[210px] overflow-y-auto pr-1 custom-scrollbar">
                                    {(users || []).map((user, idx) => {
                                        const userId = user.userOrgId || user.id || `user-${idx}`;
                                        const isSelected = selectedUserIds.includes(userId);
                                        const roleLabel = user.roleName || (user as any).jobTitle || '';
                                        return (
                                            <div 
                                                key={userId}
                                                onClick={() => handleToggleUserSelection(userId)}
                                                className={cn(
                                                    "border rounded-xl px-3 py-2.5 flex items-center gap-2.5 cursor-pointer transition-all",
                                                    isSelected
                                                        ? "border-primary bg-primary/5 shadow-2xs"
                                                        : "border-border hover:border-primary/40 hover:bg-muted/30"
                                                )}
                                            >
                                                {/* Avatar */}
                                                <div className={cn(
                                                    "w-8 h-8 rounded-full flex items-center justify-center text-xs font-black shrink-0 border",
                                                    isSelected
                                                        ? "bg-primary text-white border-primary"
                                                        : "bg-primary/10 text-primary border-primary/20"
                                                )}>
                                                    {(user.name?.trim() || '?')[0]?.toUpperCase() || '?'}
                                                </div>

                                                {/* Name & Role */}
                                                <div className="flex-1 min-w-0">
                                                    <div className="text-xs font-bold text-foreground truncate">
                                                        {user.name || 'Unnamed'}
                                                    </div>
                                                    {roleLabel && (
                                                        <div className="text-[11px] text-muted-foreground truncate">
                                                            {roleLabel}
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Checkbox */}
                                                <div className={cn(
                                                    "w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors",
                                                    isSelected ? "bg-primary border-primary text-white" : "border-slate-300 bg-card"
                                                )}>
                                                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Section 3: Which work orders should be scheduled? */}
                    <div className="bg-card border border-border rounded-[20px] shadow-2xs overflow-hidden">
                        <button 
                            onClick={() => toggleSection('what')}
                            className="w-full px-5 py-3.5 flex items-center justify-between border-b border-border/50 bg-muted/20 hover:bg-muted/30 transition-colors"
                        >
                            <div className="flex items-center gap-2.5">
                                <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform", expandedSections.what && "rotate-180")} />
                                <ClipboardList className="w-4 h-4 text-primary" />
                                <span className="text-sm font-extrabold text-foreground">Which work orders should be scheduled?</span>
                            </div>
                            <span className={cn(
                                "text-xs font-bold pr-1",
                                selectedWoIds.length > 0 ? "text-primary" : "text-muted-foreground"
                            )}>
                                {selectedWoIds.length} work order(s) selected
                            </span>
                        </button>

                        {expandedSections.what && (
                            <div className="p-4 sm:p-5 space-y-3 animate-in slide-in-from-top-2 duration-200">
                                <div className="flex flex-wrap items-center justify-between border-b border-border/50 pb-2.5 gap-3">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-extrabold text-foreground">Work Orders</span>
                                        <span className="bg-primary/10 text-primary px-2 py-0.5 rounded-full text-[11px] font-black">{candidateWorkOrders.length}</span>
                                        <div className="flex items-center bg-muted/70 p-0.5 rounded-xl border border-border/60 text-[11px] font-bold ml-1">
                                            <button
                                                type="button"
                                                onClick={() => { setShowAllOpen(false); setWoPage(1); }}
                                                className={cn(
                                                    "px-2.5 py-1 rounded-lg transition-colors cursor-pointer",
                                                    !showAllOpen ? "bg-primary text-white shadow-xs font-bold" : "text-muted-foreground hover:text-foreground"
                                                )}
                                            >
                                                Unscheduled Only
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => { setShowAllOpen(true); setWoPage(1); }}
                                                className={cn(
                                                    "px-2.5 py-1 rounded-lg transition-colors cursor-pointer",
                                                    showAllOpen ? "bg-primary text-white shadow-xs font-bold" : "text-muted-foreground hover:text-foreground"
                                                )}
                                            >
                                                All Open ({openCount})
                                            </button>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button 
                                            type="button"
                                            onClick={handleSelectAllWosOnPage}
                                            disabled={candidateWorkOrders.length === 0}
                                            className="px-3 py-1 border border-border rounded-lg text-xs font-bold text-foreground/80 hover:bg-muted/60 transition-colors disabled:opacity-40 cursor-pointer"
                                        >
                                            {paginatedWos.length > 0 && paginatedWos.every(wo => selectedWoIds.includes(wo.id))
                                                ? (totalWoPages === 1 ? 'Clear all' : 'Clear page')
                                                : (totalWoPages === 1 ? 'Select all' : 'Select page')}
                                        </button>
                                        {totalWoPages > 1 && (
                                            <>
                                                {woPage > 1 && (
                                                    <button 
                                                        type="button"
                                                        onClick={() => setWoPage(1)}
                                                        className="px-2.5 py-1 border border-border rounded-lg text-xs font-bold text-foreground/80 hover:bg-muted/60 transition-colors cursor-pointer"
                                                    >
                                                        First
                                                    </button>
                                                )}
                                                {/* Pagination Controls */}
                                                <div className="flex items-center gap-1 pl-2 border-l border-border">
                                                    <button 
                                                        type="button"
                                                        disabled={woPage === 1}
                                                        onClick={() => setWoPage(prev => Math.max(1, prev - 1))}
                                                        className="p-1 hover:bg-muted/60 rounded-lg text-muted-foreground disabled:opacity-40 cursor-pointer"
                                                    >
                                                        <ChevronLeft className="w-4 h-4" />
                                                    </button>
                                                    <span className="text-xs font-bold text-muted-foreground">Page {woPage} / {totalWoPages}</span>
                                                    <button 
                                                        type="button"
                                                        disabled={woPage === totalWoPages}
                                                        onClick={() => setWoPage(prev => Math.min(totalWoPages, prev + 1))}
                                                        className="p-1 hover:bg-muted/60 rounded-lg text-muted-foreground disabled:opacity-40 cursor-pointer"
                                                    >
                                                        <ChevronRight className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </div>

                                {candidateWorkOrders.length === 0 ? (
                                    <div className="p-8 text-center bg-muted/20 rounded-2xl border border-dashed border-border flex flex-col items-center justify-center gap-3">
                                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                                            <CheckCircle2 className="w-5 h-5" />
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-[14px] font-black text-foreground">
                                                {openCount > 0 ? "All Open Work Orders Are Already Scheduled" : "No Open Work Orders Found"}
                                            </p>
                                            <p className="text-[12px] text-muted-foreground max-w-md mx-auto leading-relaxed">
                                                {openCount > 0 
                                                    ? "Smart Schedule by default lists unscheduled tasks (tasks missing an assigned technician or start date). You can switch to 'All Open' above to re-balance or re-assign already scheduled work orders."
                                                    : "Smart Schedule distributes open work orders across your technicians. There are currently no open work orders in the system. Create a work order first to use Smart Schedule."
                                                }
                                            </p>
                                        </div>
                                        {openCount > 0 && !showAllOpen && (
                                            <button
                                                type="button"
                                                onClick={() => { setShowAllOpen(true); setWoPage(1); }}
                                                className="mt-1 px-4 py-2 bg-primary text-white hover:bg-primary/90 rounded-xl text-[12px] font-black transition-all shadow-sm"
                                            >
                                                Show All Open Work Orders ({openCount})
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">
                                        {(paginatedWos || []).map((wo, idx) => {
                                            const woId = wo.id || `wo-${idx}`;
                                            const isSelected = selectedWoIds.includes(woId);
                                            const woNumberStr = String(wo.woNumber ?? '').padStart(3, '0');
                                            const estHours = Number(wo.estimatedHours) || 1;
                                            const hasPriority = Boolean(wo.priority) && String(wo.priority).toUpperCase() !== 'NONE';
                                            let dueDateDisplay = 'No due date';
                                            if (wo.dueDate) {
                                                try {
                                                    const d = parseISO(wo.dueDate);
                                                    if (!isNaN(d.getTime())) dueDateDisplay = format(d, 'M/d/yyyy');
                                                } catch {
                                                    dueDateDisplay = 'No due date';
                                                }
                                            }

                                            return (
                                                <div 
                                                    key={woId} 
                                                    onClick={() => handleToggleWoSelection(woId)} 
                                                    className={cn(
                                                        "border rounded-xl p-3.5 flex flex-col gap-2.5 relative cursor-pointer transition-all",
                                                        isSelected
                                                            ? "border-primary bg-primary/5 shadow-2xs"
                                                            : "border-border bg-card hover:border-primary/40 hover:bg-muted/20"
                                                    )}
                                                >
                                                    {/* Top Row: ID + Priority + Checkbox */}
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <span className="font-mono text-[11px] font-bold text-muted-foreground">
                                                                #{woNumberStr || '---'}
                                                            </span>
                                                            {hasPriority && (
                                                                <span className={cn(
                                                                    "px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide",
                                                                    String(wo.priority).toUpperCase() === 'HIGH' || String(wo.priority).toUpperCase() === 'CRITICAL' ? "bg-rose-50 text-rose-600 border border-rose-200/60" :
                                                                    String(wo.priority).toUpperCase() === 'MEDIUM' ? "bg-orange-50 text-orange-600 border border-orange-200/60" :
                                                                    "bg-emerald-50 text-emerald-600 border border-emerald-200/60"
                                                                )}>
                                                                    {wo.priority}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className={cn(
                                                            "w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors",
                                                            isSelected ? "bg-primary border-primary text-white" : "border-slate-300 bg-card"
                                                        )}>
                                                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                                        </div>
                                                    </div>

                                                    {/* Title */}
                                                    <h4 className="text-[13px] font-bold text-foreground leading-snug line-clamp-2">
                                                        {wo.title || 'Untitled'}
                                                    </h4>

                                                    {/* Footer Meta */}
                                                    <div className="mt-auto flex items-center justify-between gap-2 pt-2 border-t border-border/50 text-[11px] font-semibold text-muted-foreground">
                                                        <div className="flex items-center gap-1.5">
                                                            <Calendar className="w-3.5 h-3.5 text-muted-foreground/70" />
                                                            <span>{dueDateDisplay}</span>
                                                        </div>
                                                        <div className="flex items-center gap-1 bg-muted/60 px-2 py-0.5 rounded-full border border-border/50 text-foreground/80">
                                                            <Clock className="w-3 h-3 text-muted-foreground" />
                                                            <span>{estHours} {estHours === 1 ? 'hour' : 'hours'}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-border/60 flex items-center justify-between gap-3 bg-card">
                    <button 
                        onClick={onClose} 
                        className="px-5 py-2 border border-border rounded-xl text-xs font-bold text-foreground/80 hover:bg-muted/60 transition-colors cursor-pointer"
                    >
                        Cancel
                    </button>
                    <div className="flex items-center gap-3">
                        {(selectedUserIds.length === 0 || selectedWoIds.length === 0) && (
                            <span className="text-xs text-muted-foreground hidden sm:inline">
                                Select at least 1 member &amp; 1 work order
                            </span>
                        )}
                        <button 
                            onClick={() => handleGenerate(false)} 
                            disabled={selectedUserIds.length === 0 || selectedWoIds.length === 0 || smartSchedule.isPending}
                            className={cn(
                                "flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold transition-all",
                                (selectedUserIds.length === 0 || selectedWoIds.length === 0)
                                    ? "bg-muted text-muted-foreground border border-border cursor-not-allowed"
                                    : "bg-primary text-white shadow-sm hover:bg-primary/90 active:scale-95 cursor-pointer",
                                smartSchedule.isPending && "opacity-80 cursor-wait"
                            )}
                        >
                            <Zap className="w-3.5 h-3.5 fill-current" />
                            <span>{smartSchedule.isPending ? 'Optimizing...' : 'Generate'}</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Missing Fields Interactive Modal */}
            {showMissingFieldsModal && (
                <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 animate-in fade-in duration-200">
                    <div className="bg-card w-full max-w-2xl max-h-[85vh] rounded-[24px] shadow-2xl border border-border flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
                        {/* Header */}
                        <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-muted/20">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600">
                                    <AlertTriangle className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-[17px] font-black text-foreground">Missing Fields in Selected Work Orders</h3>
                                    <p className="text-[12px] font-medium text-muted-foreground">
                                        {incompleteWos.length} work order(s) are missing recommended details. Add them below or ignore and schedule.
                                    </p>
                                </div>
                            </div>
                            <button 
                                onClick={() => setShowMissingFieldsModal(false)}
                                className="p-2 hover:bg-muted/50 rounded-full text-slate-400"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Incomplete Work Orders List */}
                        <div className="p-6 overflow-y-auto space-y-4 max-h-[55vh] custom-scrollbar">
                            {incompleteWos.map((item) => {
                                const currentDraft = draftEdits[item.id] || {};
                                return (
                                    <div 
                                        key={item.id} 
                                        className="p-5 rounded-2xl border border-border bg-card/60 hover:border-amber-400/40 transition-colors space-y-4 shadow-xs"
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div>
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="text-[13px] font-black text-primary">#{String(item.woNumber || '---').padStart(3, '0')}</span>
                                                    <h4 className="text-[14px] font-black text-foreground">{item.title}</h4>
                                                </div>
                                                <div className="flex flex-wrap gap-1.5 mt-1.5">
                                                    {item.missingFields.map((mf) => (
                                                        <span key={mf.key} className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200/80">
                                                            Missing {mf.label}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleSaveSingleWo(item.id)}
                                                className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-[12px] font-black transition-colors"
                                            >
                                                <Save className="w-3.5 h-3.5" />
                                                <span>Save Item</span>
                                            </button>
                                        </div>

                                        {/* Inline Input Fields */}
                                        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border/50">
                                            {/* Location Input */}
                                            <div className="space-y-1">
                                                <label className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                                                    <MapPin className="w-3 h-3" /> Location
                                                </label>
                                                <select
                                                    value={currentDraft.locationId || ''}
                                                    onChange={(e) => handleDraftChange(item.id, 'locationId', e.target.value)}
                                                    className="w-full text-[12px] font-bold bg-background border border-border rounded-xl px-3 py-2 outline-none"
                                                >
                                                    <option value="">Select Location...</option>
                                                    {(locations || []).map((loc: any) => (
                                                        <option key={loc.id} value={loc.id}>{loc.name}</option>
                                                    ))}
                                                </select>
                                            </div>

                                            {/* Asset Input */}
                                            <div className="space-y-1">
                                                <label className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                                                    <Box className="w-3 h-3" /> Asset
                                                </label>
                                                <select
                                                    value={currentDraft.assetId || ''}
                                                    onChange={(e) => handleDraftChange(item.id, 'assetId', e.target.value)}
                                                    className="w-full text-[12px] font-bold bg-background border border-border rounded-xl px-3 py-2 outline-none"
                                                >
                                                    <option value="">Select Asset...</option>
                                                    {(assets || []).map((ast: any) => (
                                                        <option key={ast.id} value={ast.id}>{ast.name}</option>
                                                    ))}
                                                </select>
                                            </div>

                                            {/* Due Date Input */}
                                            <div className="space-y-1">
                                                <label className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                                                    <Calendar className="w-3 h-3" /> Due Date
                                                </label>
                                                <input
                                                    type="date"
                                                    value={currentDraft.dueDate || ''}
                                                    onChange={(e) => handleDraftChange(item.id, 'dueDate', e.target.value)}
                                                    className="w-full text-[12px] font-bold bg-background border border-border rounded-xl px-3 py-1.5 outline-none"
                                                />
                                            </div>

                                            {/* Category Input */}
                                            <div className="space-y-1">
                                                <label className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                                                    <Tag className="w-3 h-3" /> Category
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="e.g. Electrical, Mechanical"
                                                    value={currentDraft.category || ''}
                                                    onChange={(e) => handleDraftChange(item.id, 'category', e.target.value)}
                                                    className="w-full text-[12px] font-bold bg-background border border-border rounded-xl px-3 py-1.5 outline-none"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Action Buttons Footer */}
                        <div className="p-5 border-t border-border flex items-center justify-between bg-muted/10 gap-3">
                            <button 
                                type="button"
                                onClick={() => {
                                    setShowMissingFieldsModal(false);
                                    handleGenerate(true);
                                }}
                                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-amber-300 text-amber-700 bg-amber-50 hover:bg-amber-100 font-bold text-[13px] transition-colors"
                            >
                                <Zap className="w-4 h-4 fill-amber-500" />
                                <span>Ignore & Schedule Anyway</span>
                            </button>

                            <div className="flex items-center gap-2">
                                <button 
                                    type="button"
                                    onClick={() => setShowMissingFieldsModal(false)}
                                    className="px-4 py-2.5 rounded-xl border border-border text-foreground hover:bg-muted font-bold text-[13px] transition-colors"
                                >
                                    Cancel
                                </button>
                                <button 
                                    type="button"
                                    disabled={isSavingDrafts}
                                    onClick={handleSaveAllAndSchedule}
                                    className="flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold text-[13px] shadow-md shadow-primary/20 transition-all disabled:opacity-50"
                                >
                                    {isSavingDrafts ? (
                                        <span>Saving Fields...</span>
                                    ) : (
                                        <>
                                            <Save className="w-4 h-4" />
                                            <span>Save All & Schedule</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
