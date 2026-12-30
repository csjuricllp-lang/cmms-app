import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Reorder, AnimatePresence } from 'framer-motion';
import { 
    X, Edit3, Plus, Trash2, 
    ChevronDown, Clock, Package, Activity,
    Calendar as CalendarIcon, Gauge, Settings,
    Type, Info, Search, Copy, ChevronRight, Check,
    GripVertical, Box, User as UserIcon, Wrench, FileText,
    Image as ImageIcon, Link as LinkIcon, ClipboardList,
    AlertTriangle, ShieldCheck, Users, Layers, Sparkles,
    CheckCircle2, UserCheck, HelpCircle, Lock, MapPin
} from 'lucide-react';
import { api } from '../lib/api';
import { 
    useAssets, 
    useCategories, 
    useLocations, 
    useParts, 
    useMeters, 
    useUsers, 
    useTeams, 
    useChecklists, 
    usePreventiveMaintenance 
} from '../hooks/useData';
import type { Checklist } from '../types';
import { cn, toLocalDateKey } from '../lib/utils';
import { useSpecialTools } from '../hooks/useSpecialTools';
import { SpecialToolsDropdown } from './SpecialToolsDropdown';
import { partTypeFromTags } from './PartTypeToggle';
import toast from 'react-hot-toast';

interface CreatePMModalProps {
    isOpen: boolean;
    onClose: () => void;
    schedule?: any;
}

interface AssetRow {
    id: string;
    assetId: string;
    locationId: string;
    meterId: string;
    startDate: string;
    endDate?: string;
    timezone?: string;
    assignedToId: string;
    additionalWorkers?: string;
    teamId?: string;
}

export const CreatePMModal: React.FC<CreatePMModalProps> = ({ isOpen, onClose, schedule }) => {
    // Basic PM Info
    const [pmName, setPmName] = useState('Untitled PM');
    const [pmNo, setPmNo] = useState('');
    const [assetNo, setAssetNo] = useState('');
    const [assetDesc, setAssetDesc] = useState('');
    const [woTitle, setWoTitle] = useState('');
    const [woDescription, setWoDescription] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [segment, setSegment] = useState('');
    const [assetOwnedBy, setAssetOwnedBy] = useState('');
    const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | 'NONE'>('MEDIUM');
    const [isEditingName, setIsEditingName] = useState(false);

    // Maintenance Trigger Strategy
    // TIME = Calendar based, METER = Usage based, HYBRID = Whichever comes first
    const [triggerStrategy, setTriggerStrategy] = useState<'TIME' | 'METER' | 'HYBRID'>('TIME');
    const [freqType, setFreqType] = useState<'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS' | 'METER' | 'HYBRID'>('MONTHS');
    const [freqValue, setFreqValue] = useState(1);
    const [frequencyPreset, setFrequencyPreset] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'HALF_YEARLY' | 'YEARLY' | 'CUSTOM'>('MONTHLY');
    const [startDate, setStartDate] = useState(toLocalDateKey()); // PROPOSED PM DATE
    const [endDate, setEndDate] = useState(''); // Optional End Date (leave blank to repeat forever)
    const [lastPerformedDate, setLastPerformedDate] = useState(''); // LAST PERFORMED
    const [lastPersonnel, setLastPersonnel] = useState(''); // LAST PERSONNEL
    const [usageFrequency, setUsageFrequency] = useState(''); // USAGE FREQUENCY
    const [dueDateTime, setDueDateTime] = useState('08:00 AM');
    const [createWOType, setCreateWOType] = useState<'AHEAD' | 'ON_DAY'>('AHEAD');
    const [advanceNoticeDays, setAdvanceNoticeDays] = useState(1);
    // Floating: next date counts from the day the job is finished, not the planned date.
    const [isFloating, setIsFloating] = useState(false);

    // Meter Trigger Details
    const [meterId, setMeterId] = useState('');
    const [meterInterval, setMeterInterval] = useState(26280);
    const [meterTriggerType, setMeterTriggerType] = useState<'INTERVAL' | 'THRESHOLD' | 'RELATIVE'>('INTERVAL');
    const [meterWODueValue, setMeterWODueValue] = useState(1);
    const [meterWODueUnit, setMeterWODueUnit] = useState<'HOURS' | 'DAYS' | 'WEEKS'>('DAYS');

    // Plant Engineering Metadata (Matching Plant Sheets)
    const [who, setWho] = useState<'MAINT' | 'OPERATOR' | 'EXTERNAL'>('MAINT');
    const [complexity, setComplexity] = useState<'Low' | 'Medium' | 'High'>('Medium');
    const [criticality, setCriticality] = useState<'A' | 'B' | 'C'>('B');
    const [durationHours, setDurationHours] = useState<number>(1);
    const [plannedConsumables, setPlannedConsumables] = useState<string>('');
    
    // Eligible Team & Personnel
    const [selectedTeamId, setSelectedTeamId] = useState<string>('');
    const [primaryAssigneeId, setPrimaryAssigneeId] = useState<string>('');
    const [selectedWorkerIds, setSelectedWorkerIds] = useState<string[]>([]);
    const [workerSearch, setWorkerSearch] = useState('');
    const [isWorkerDropdownOpen, setIsWorkerDropdownOpen] = useState(false);

    // Primary Asset & Multiple Rows
    const [selectedAssetId, setSelectedAssetId] = useState<string>('');
    const [assetRows, setAssetRows] = useState<AssetRow[]>([
        { 
            id: crypto.randomUUID(), 
            assetId: '', 
            locationId: '', 
            meterId: '',
            startDate: toLocalDateKey(),
            endDate: '',
            timezone: '(UTC+05:30) Asia/Calcutta',
            assignedToId: '',
            additionalWorkers: '',
            teamId: ''
        }
    ]);
    const [isAssetPickerOpen, setIsAssetPickerOpen] = useState(false);
    const [assetPickerSearch, setAssetPickerSearch] = useState('');
    const [pickerSelectedIds, setPickerSelectedIds] = useState<string[]>([]);

    // Advanced WO Details
    const [createNow, setCreateNow] = useState(false);
    const [requiresSignature, setRequiresSignature] = useState(false);
    const [requiresLOTO, setRequiresLOTO] = useState(false);
    const { tools: specialTools } = useSpecialTools();
    const [selectedToolIds, setSelectedToolIds] = useState<string[]>([]);
    const [plannedParts, setPlannedParts] = useState<{ partId: string; quantity: number }[]>([]);
    const [tasks, setTasks] = useState<any[]>([]);
    const [selectedChecklistId, setSelectedChecklistId] = useState<string | null>(null);
    const [checklistSearch, setChecklistSearch] = useState('');
    const [isChecklistDropdownOpen, setIsChecklistDropdownOpen] = useState(false);
    const [inactivePeriods, setInactivePeriods] = useState<{ startDate: string; endDate: string; reason?: string }[]>([]);
    const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
    const photoInputRef = useRef<HTMLInputElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Task instruction dialog state
    const [editingInstructionTaskId, setEditingInstructionTaskId] = useState<string | null>(null);
    const [instructionDraft, setInstructionDraft] = useState<{
        description: string;
        photos: string[];
        urlTitle: string;
        url: string;
    }>({ description: '', photos: [], urlTitle: '', url: '' });
    const instructionPhotoInputRef = useRef<HTMLInputElement>(null);

    // Hooks
    const { data: assets } = useAssets();
    const { data: locations } = useLocations();
    const { createPM, updatePM, uploadAttachment, deletePM, schedules } = usePreventiveMaintenance();
    const { data: categories } = useCategories('WORK_ORDER');
    const { data: parts } = useParts();
    const { data: checklistsRes = [] } = useChecklists();
    const { data: meters } = useMeters();
    const { data: users } = useUsers();
    const { data: teams } = useTeams();

    const assetList = Array.isArray(assets) ? assets : (assets as any)?.items || [];
    const userList = Array.isArray(users) ? users : (users as any)?.items || [];
    const checklistList: Checklist[] = Array.isArray(checklistsRes) ? checklistsRes : (checklistsRes as any)?.items || [];
    const meterList = Array.isArray(meters) ? meters : (meters as any)?.items || [];

    const [rescheduleReason, setRescheduleReason] = useState('');

    const originalStartDateStr = useMemo(() => {
        if (!schedule?.nextDueDate) return null;
        try {
            return toLocalDateKey(schedule.nextDueDate);
        } catch {
            return null;
        }
    }, [schedule?.nextDueDate]);

    const isDateRescheduled = Boolean(
        schedule?.id &&
        originalStartDateStr &&
        startDate &&
        originalStartDateStr !== startDate
    );

    // Selected Asset Details Lookup
    const currentAsset = useMemo(() => {
        return assetList.find((a: any) => a.id === selectedAssetId);
    }, [assetList, selectedAssetId]);

    // Primary Machine / Asset Searchable Hierarchical Dropdown State
    const [isPrimaryAssetOpen, setIsPrimaryAssetOpen] = useState(false);
    const [primaryAssetSearch, setPrimaryAssetSearch] = useState('');
    const primaryAssetRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!isPrimaryAssetOpen) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (primaryAssetRef.current && !primaryAssetRef.current.contains(e.target as Node)) {
                setIsPrimaryAssetOpen(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsPrimaryAssetOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isPrimaryAssetOpen]);

    const primaryAssetTree = useMemo(() => {
        const byId = new Map<string, any>();
        const childrenByParent = new Map<string | null, any[]>();
        assetList.forEach((a: any) => byId.set(a.id, a));
        assetList.forEach((a: any) => {
            const pId = a.parentAssetId && byId.has(a.parentAssetId) ? a.parentAssetId : null;
            if (!childrenByParent.has(pId)) childrenByParent.set(pId, []);
            childrenByParent.get(pId)!.push(a);
        });
        childrenByParent.forEach((arr) => arr.sort((a: any, b: any) => (a.name || '').localeCompare(b.name || '')));

        const flat: Array<{ asset: any; depth: number; parentPath: string; fullPath: string; locationName: string }> = [];
        const visited = new Set<string>();

        const walk = (asset: any, depth: number, ancestors: string[]) => {
            if (visited.has(asset.id)) return;
            visited.add(asset.id);
            const parentPath = ancestors.join(' › ');
            const fullPath = parentPath ? `${parentPath} › ${asset.name}` : asset.name;
            const locationName = asset.location?.name || '';
            flat.push({ asset, depth, parentPath, fullPath, locationName });
            (childrenByParent.get(asset.id) || []).forEach((child: any) => walk(child, depth + 1, [...ancestors, asset.name]));
        };

        (childrenByParent.get(null) || []).forEach((root: any) => walk(root, 0, []));
        assetList.forEach((a: any) => {
            if (!visited.has(a.id)) walk(a, 0, []);
        });
        return flat;
    }, [assetList]);

    const filteredPrimaryAssetTree = useMemo(() => {
        const q = primaryAssetSearch.trim().toLowerCase();
        if (!q) return primaryAssetTree;
        return primaryAssetTree.filter(
            (item) =>
                item.asset.name?.toLowerCase().includes(q) ||
                item.asset.barCode?.toLowerCase().includes(q) ||
                item.asset.model?.toLowerCase().includes(q) ||
                item.fullPath.toLowerCase().includes(q) ||
                item.locationName.toLowerCase().includes(q)
        );
    }, [primaryAssetTree, primaryAssetSearch]);

    // Available meters for current asset
    const availableMeters = useMemo(() => {
        if (!selectedAssetId) return meterList;
        return meterList.filter((m: any) => m.assetId === selectedAssetId);
    }, [meterList, selectedAssetId]);

    // Duration formatting helper (0.3h -> 18m, 0.8h -> 48m, 2h -> 2h)
    const formattedDuration = useMemo(() => {
        if (!durationHours || durationHours <= 0) return '15 mins';
        const num = Number(durationHours);
        if (num < 1) return `${Math.round(num * 60)} mins`;
        const whole = Math.floor(num);
        const mins = Math.round((num - whole) * 60);
        return mins > 0 ? `${whole}h ${mins}m` : `${whole}h`;
    }, [durationHours]);

    // Dynamic Plant PM Code Preview: {Seq}_{Type}_{Freq}_{Duration/Interval}
    const dynamicPmCode = useMemo(() => {
        // Calculate the actual serial sequence index
        let seq = 1;
        const existingMatch = (schedule?.name || pmNo || '').match(/^(\d+)_/);
        if (existingMatch) {
            seq = parseInt(existingMatch[1], 10);
        } else if (schedule?.id && Array.isArray(schedules)) {
            const idx = schedules.findIndex((s: any) => s.id === schedule.id);
            if (idx >= 0) seq = idx + 1;
        } else if (Array.isArray(schedules) && schedules.length > 0) {
            const maxSeq = schedules.reduce((max: number, s: any) => {
                const m = (s.name || '').match(/^(\d+)_/);
                return m ? Math.max(max, parseInt(m[1], 10)) : max;
            }, schedules.length);
            seq = maxSeq + 1;
        }

        const isMeter = triggerStrategy === 'METER';
        const isHybrid = triggerStrategy === 'HYBRID';
        const typeCode = isMeter ? 'PMU' : isHybrid ? 'PMH' : 'PMT';
        let freqCode = 'M';
        if (triggerStrategy === 'TIME') {
            if (freqType === 'DAYS') freqCode = 'D';
            else if (freqType === 'WEEKS') freqCode = 'W';
            else if (freqType === 'MONTHS') {
                if (freqValue === 3) freqCode = 'Q';
                else if (freqValue === 6) freqCode = 'H';
                else freqCode = 'M';
            }
            else if (freqType === 'YEARS') freqCode = 'Y';
        } else {
            freqCode = 'M';
        }
        const durationOrHours = isMeter ? (meterInterval || 26280) : (durationHours || 1);
        return `${seq}_${typeCode}_${freqCode}_${durationOrHours}`;
    }, [triggerStrategy, freqType, freqValue, meterInterval, durationHours, schedule, schedules]);

    useEffect(() => {
        if (!currentAsset) return;
        const hasAssetLoto = Boolean(
            (currentAsset as any).requiresLOTO ||
            (Array.isArray((currentAsset as any).specifications?.lotoChecklist) &&
                (currentAsset as any).specifications.lotoChecklist.length > 0)
        );
        if (hasAssetLoto) {
            setRequiresLOTO(true);
        }
    }, [currentAsset]);

    // Populate data when editing an existing PM
    useEffect(() => {
        if (schedule && isOpen) {
            setPmName(schedule.name || 'Untitled PM');
            setWoTitle(schedule.woTitle || '');
            setWoDescription(schedule.woDescription || schedule.description || '');
            setCategoryId(schedule.categoryId || '');
            setPriority(schedule.priority || 'MEDIUM');
            setDurationHours(schedule.durationHours ? Number(schedule.durationHours) : 1);
            setRequiresSignature(schedule.requiresSignature || false);
            setRequiresLOTO(
                Boolean(
                    schedule.requiresLOTO ||
                    schedule.asset?.requiresLOTO ||
                    (Array.isArray(schedule.asset?.specifications?.lotoChecklist) &&
                        schedule.asset.specifications.lotoChecklist.length > 0)
                )
            );
            setSelectedToolIds(
                Array.isArray(schedule.requiredToolIds) ? schedule.requiredToolIds : []
            );

            // Frequency & Trigger Strategy
            const sFreq = schedule.frequencyType;
            if (sFreq === 'METER') {
                setTriggerStrategy('METER');
                setFreqType('METER');
            } else if (sFreq === 'HYBRID') {
                setTriggerStrategy('HYBRID');
                setFreqType((schedule.hybridTimeUnit as any) || 'MONTHS');
            } else {
                setTriggerStrategy('TIME');
                setFreqType(sFreq || 'MONTHS');
            }

            setFreqValue(schedule.frequencyValue || 1);
            if (schedule.nextDueDate) {
                setStartDate(toLocalDateKey(schedule.nextDueDate));
            }
            setEndDate(schedule.endDate ? toLocalDateKey(schedule.endDate) : '');
            setAdvanceNoticeDays(schedule.advanceNoticeDays || 1);
            setIsFloating(Boolean(schedule.isFloating));
            setDueDateTime(schedule.dueDateTime || '08:00 AM');
            setCreateWOType(schedule.createWOType || 'AHEAD');

            if (schedule.meterId) setMeterId(schedule.meterId);
            if (schedule.meterInterval) setMeterInterval(Number(schedule.meterInterval));
            if (schedule.meterTriggerType) setMeterTriggerType(schedule.meterTriggerType);
            if (schedule.meterWODueValue) setMeterWODueValue(schedule.meterWODueValue);
            if (schedule.meterWODueUnit) setMeterWODueUnit(schedule.meterWODueUnit);

            if (schedule.teamId) setSelectedTeamId(schedule.teamId);
            if (schedule.assignedToId) setPrimaryAssigneeId(schedule.assignedToId);

            // Qualified Technicians
            if (schedule.additionalWorkers && Array.isArray(schedule.additionalWorkers)) {
                setSelectedWorkerIds(schedule.additionalWorkers.map((w: any) => (w.userOrgId || w.id)));
            }

            // Extract Plant metadata from description if present
            const fullDesc = (schedule.description || '') + ' ' + (schedule.woDescription || '');
            
            const pmNoMatch = fullDesc.match(/PM NO:\s*([^|\n]+)/i);
            if (pmNoMatch) {
                setPmNo(pmNoMatch[1].trim());
            } else if (schedule.name) {
                setPmNo(schedule.name);
            }

            const assetNoMatch = fullDesc.match(/ASSET NO:\s*([^|\n]+)/i);
            if (assetNoMatch) {
                setAssetNo(assetNoMatch[1].trim());
            } else if (schedule.asset?.barCode || schedule.asset?.model) {
                setAssetNo(schedule.asset.barCode || schedule.asset.model);
            }

            const assetDescMatch = fullDesc.match(/ASSET DESCRIPTION:\s*([^|\n]+)/i);
            if (assetDescMatch) {
                setAssetDesc(assetDescMatch[1].trim());
            } else if (schedule.asset?.name || schedule.woTitle) {
                setAssetDesc(schedule.asset?.name || schedule.woTitle);
            }

            const whoMatch = fullDesc.match(/WHO:\s*([A-Za-z]+)/i);
            if (whoMatch) {
                const w = whoMatch[1].toUpperCase();
                if (w === 'MAINT') setWho('MAINT');
                else if (w === 'OWNER' || w === 'OPERATOR') setWho('OPERATOR');
                else if (w === 'EXTERNAL' || w === 'EXTERIOR') setWho('EXTERNAL');
            }
            const compMatch = fullDesc.match(/Complexity:\s*([A-Za-z]+)/i);
            if (compMatch) {
                const c = compMatch[1].toLowerCase();
                if (c === 'high') setComplexity('High');
                else if (c === 'low') setComplexity('Low');
                else setComplexity('Medium');
            }
            const critMatch = fullDesc.match(/Criticality:\s*([A-Za-z])/i);
            if (critMatch) {
                const cr = critMatch[1].toUpperCase();
                if (cr === 'A' || cr === 'B' || cr === 'C') setCriticality(cr as any);
            }
            const consMatch = fullDesc.match(/Consumables?:\s*([^|\n]+)/i);
            if (consMatch) {
                setPlannedConsumables(consMatch[1].trim());
            }

            const segMatch = fullDesc.match(/Segment:\s*([^|\n]+)/i);
            if (segMatch) {
                setSegment(segMatch[1].trim());
            } else if (schedule.category?.name) {
                setSegment(schedule.category.name);
            } else if (schedule.asset?.categoryRef?.name || schedule.asset?.category) {
                setSegment(schedule.asset.categoryRef?.name || schedule.asset.category);
            }

            const ownerMatch = fullDesc.match(/Asset Owned By:\s*([^|\n]+)/i);
            if (ownerMatch) {
                setAssetOwnedBy(ownerMatch[1].trim());
            } else if (schedule.asset?.custodian?.user?.name || schedule.asset?.location?.name) {
                setAssetOwnedBy(schedule.asset.custodian?.user?.name || schedule.asset.location?.name);
            }

            const lastPerfMatch = fullDesc.match(/Last Performed:\s*([^|\n]+)/i);
            if (lastPerfMatch) {
                setLastPerformedDate(lastPerfMatch[1].trim());
            } else if (schedule.lastGenerated) {
                setLastPerformedDate(toLocalDateKey(schedule.lastGenerated));
            }

            const lastPersMatch = fullDesc.match(/Last Personnel:\s*([^|\n]+)/i);
            if (lastPersMatch) {
                setLastPersonnel(lastPersMatch[1].trim());
            }

            const usageMatch = fullDesc.match(/Usage Frequency:\s*([^|\n]+)/i);
            if (usageMatch) {
                setUsageFrequency(usageMatch[1].trim());
            } else if (schedule.meterInterval) {
                setUsageFrequency(`${schedule.meterInterval} units`);
            }

            // Asset
            if (schedule.assetId) {
                setSelectedAssetId(schedule.assetId);
                setAssetRows([{
                    id: crypto.randomUUID(),
                    assetId: schedule.assetId,
                    locationId: schedule.locationId || schedule.asset?.locationId || '',
                    meterId: schedule.meterId || '',
                    startDate: schedule.nextDueDate ? toLocalDateKey(schedule.nextDueDate) : toLocalDateKey(),
                    assignedToId: schedule.assignedToId || '',
                    teamId: schedule.teamId || ''
                }]);
            }

            // Parts
            if (schedule.plannedParts) {
                setPlannedParts(schedule.plannedParts.map((p: any) => ({ partId: p.partId, quantity: Number(p.quantity) })));
            }

            // Checklist & Tasks
            if (schedule.checklistId) setSelectedChecklistId(schedule.checklistId);
            if (schedule.checklist?.items && schedule.checklist.items.length > 0) {
                setTasks(schedule.checklist.items.map((item: any) => ({
                    id: item.id || Math.random().toString(36).substr(2, 9),
                    text: item.task || '',
                    type: item.dataType || 'Status',
                    isRequired: !!item.isRequired,
                    isExpanded: false,
                    assetId: item.assetId || null,
                    assignedToId: item.assignedToId || null,
                    instruction: item.instruction || '',
                    instructionPhotos: item.instructionPhotos || [],
                    instructionUrlTitle: item.instructionUrlTitle || '',
                    instructionUrl: item.instructionUrl || '',
                    requirements: { notes: !!item.requireNotes, photo: !!item.requirePhoto, url: !!item.requireUrl }
                })));
            } else if (schedule.plannedTasks && schedule.plannedTasks.length > 0) {
                setTasks(schedule.plannedTasks.map((t: any) => ({
                    id: t.id || Math.random().toString(36).substr(2, 9),
                    text: t.task || '',
                    type: t.type || 'Status',
                    isRequired: !!t.isRequired,
                    isExpanded: false,
                    assetId: t.assetId || null,
                    assignedToId: t.assignedToId || null,
                    requirements: t.requirements || { notes: false, photo: false, url: false }
                })));
            }
        }
    }, [schedule, isOpen]);

    // Handle Frequency Preset Click
    const handleSelectPreset = (preset: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'HALF_YEARLY' | 'YEARLY') => {
        setFrequencyPreset(preset);
        if (preset === 'DAILY') {
            setFreqType('DAYS');
            setFreqValue(1);
        } else if (preset === 'WEEKLY') {
            setFreqType('WEEKS');
            setFreqValue(1);
        } else if (preset === 'MONTHLY') {
            setFreqType('MONTHS');
            setFreqValue(1);
        } else if (preset === 'QUARTERLY') {
            setFreqType('MONTHS');
            setFreqValue(3);
        } else if (preset === 'HALF_YEARLY') {
            setFreqType('MONTHS');
            setFreqValue(6);
        } else if (preset === 'YEARLY') {
            setFreqType('YEARS');
            setFreqValue(1);
        }
    };

    // When primary asset is chosen, automatically set location and pre-select meter
    const handleSelectPrimaryAsset = (assetId: string) => {
        setSelectedAssetId(assetId);
        const asset = assetList.find((a: any) => a.id === assetId);
        if (asset) {
            setAssetNo(asset.barCode || asset.model || '');
            setAssetDesc(asset.name || '');
            if (!woTitle || woTitle.trim() === '' || woTitle === 'Preventive Maintenance') {
                setWoTitle(`${asset.name} Maintenance`);
            }
            if (!pmName || pmName === 'Untitled PM') {
                setPmName(`${asset.name} PM Schedule`);
            }
            if (asset.categoryRef?.name || asset.category) {
                setSegment(asset.categoryRef?.name || asset.category);
            }
            if (asset.custodian?.user?.name || asset.location?.name) {
                setAssetOwnedBy(asset.custodian?.user?.name || asset.location?.name || '');
            }
            // Auto pre-select meter if available
            const assetMeters = meterList.filter((m: any) => m.assetId === assetId);
            if (assetMeters.length > 0 && !meterId) {
                setMeterId(assetMeters[0].id);
            }
            setAssetRows([{
                id: crypto.randomUUID(),
                assetId: asset.id,
                locationId: asset.locationId || '',
                meterId: assetMeters[0]?.id || '',
                startDate: startDate,
                assignedToId: primaryAssigneeId,
                teamId: selectedTeamId
            }]);
        }
    };

    // Toggle Qualified Worker Chip
    const toggleWorker = (userId: string) => {
        setSelectedWorkerIds(prev => 
            prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
        );
    };

    const handleSelectAllWorkers = () => {
        const allIds = userList.map((u: any) => (u.userOrgId || u.id));
        setSelectedWorkerIds(allIds);
    };

    const handleClearWorkers = () => {
        setSelectedWorkerIds([]);
    };

    // Tasks Management
    const addTask = () => {
        const id = Math.random().toString(36).substr(2, 9);
        setTasks(prev => [...prev, { 
            id, 
            text: '', 
            type: 'Status', 
            isRequired: false, 
            isExpanded: true,
            assetId: selectedAssetId || null,
            assignedToId: primaryAssigneeId || null,
            requirements: { notes: false, photo: false, url: false }
        }]);
    };

    const removeTask = (id: string) => {
        setTasks(prev => prev.filter(t => t.id !== id));
    };

    const updateTask = (id: string, updates: any) => {
        setTasks(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
    };

    // Deploy / Save Handler
    const handleCreate = async () => {
        try {
            // Target asset: selected directly, from assetRows, or matched from asset inventory (no silent fallback)
            let targetAssetId = selectedAssetId || assetRows.find(r => r.assetId)?.assetId;
            if (!targetAssetId) {
                const matched = assetList.find((a: any) => 
                    (assetNo && (a.barCode?.toLowerCase() === assetNo.trim().toLowerCase() || a.model?.toLowerCase() === assetNo.trim().toLowerCase())) ||
                    (assetDesc && a.name?.toLowerCase().includes(assetDesc.trim().toLowerCase()))
                );
                targetAssetId = matched?.id;
            }

            if (!targetAssetId) {
                toast.error('Please select an existing Asset from the inventory dropdown or Browse All Assets.');
                return;
            }

            const targetLocationId = currentAsset?.locationId || assetList.find((a: any) => a.id === targetAssetId)?.locationId || assetRows[0]?.locationId || undefined;

            // Compute effective frequencyType for backend
            let effectiveFreqType: 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS' | 'METER' | 'HYBRID' = freqType;
            if (triggerStrategy === 'METER') effectiveFreqType = 'METER';
            else if (triggerStrategy === 'HYBRID') effectiveFreqType = 'HYBRID';

            const effectiveAssetNo = assetNo.trim() || currentAsset?.barCode || currentAsset?.model || '';
            const effectiveAssetDesc = assetDesc.trim() || currentAsset?.name || assetList.find((a: any) => a.id === targetAssetId)?.name || 'Machine';

            const selectedToolNames = specialTools
                .filter(t => selectedToolIds.includes(t.id))
                .map(t => (t.code ? `${t.name} (#${t.code})` : t.name));

            // Enrich description with plant engineering metadata matching Master PM Register columns
            const plantMetaTags = [
                `PM NO: ${pmNo.trim() || dynamicPmCode}`,
                effectiveAssetNo ? `ASSET NO: ${effectiveAssetNo}` : '',
                `ASSET DESCRIPTION: ${effectiveAssetDesc}`,
                `WHO: ${who}`,
                assetOwnedBy.trim() ? `Asset Owned By: ${assetOwnedBy.trim()}` : '',
                segment.trim() ? `Segment: ${segment.trim()}` : '',
                `Complexity: ${complexity}`,
                `Criticality: ${criticality} = ${criticality === 'A' ? 'high' : criticality === 'B' ? 'medium' : 'low'} impact`,
                plannedConsumables.trim() ? `Consumables: ${plannedConsumables.trim()}` : '',
                selectedToolNames.length > 0 ? `Required Tools: ${selectedToolNames.join(', ')}` : '',
                lastPerformedDate ? `Last Performed: ${lastPerformedDate}` : '',
                lastPersonnel ? `Last Personnel: ${lastPersonnel.trim()}` : '',
                usageFrequency ? `Usage Frequency: ${usageFrequency.trim()}` : ''
            ].filter(Boolean).join(' | ');
            const cleanWoDesc = woDescription ? `${woDescription.trim()}\n\n${plantMetaTags}` : plantMetaTags;

            // Safe Date Parser Helper
            const safeIsoDate = (val?: string | null) => {
                if (!val || typeof val !== 'string') return undefined;
                const trimmed = val.trim();
                if (!trimmed) return undefined;
                const d = new Date(trimmed);
                return isNaN(d.getTime()) ? undefined : d.toISOString();
            };

            if (isDateRescheduled && !rescheduleReason.trim()) {
                toast.error('Please provide a reason for rescheduling the Proposed PM Date.');
                return;
            }

            if (endDate && startDate && new Date(endDate) < new Date(startDate)) {
                toast.error('End Date cannot be earlier than the Proposed PM Date.');
                return;
            }

            const safeNextDueDate = effectiveFreqType === 'METER' ? undefined : (safeIsoDate(startDate) || new Date().toISOString());
            const safeEndDate = effectiveFreqType === 'METER' ? null : (safeIsoDate(endDate) || null);
            const safeLastGenerated = safeIsoDate(lastPerformedDate);

            const payload: any = {
                name: pmNo.trim() || pmName || dynamicPmCode,
                description: cleanWoDesc,
                woTitle: woTitle || `${effectiveAssetDesc} Maintenance`,
                woDescription: cleanWoDesc,
                categoryId: categoryId || undefined,
                priority: criticality === 'A' ? 'HIGH' : criticality === 'C' ? 'LOW' : 'MEDIUM',
                assetId: targetAssetId,
                locationId: targetLocationId,
                assignedToId: primaryAssigneeId || undefined,
                teamId: selectedTeamId || undefined,
                additionalWorkers: selectedWorkerIds,
                checklistId: selectedChecklistId || undefined,
                frequencyType: effectiveFreqType,
                frequencyValue: effectiveFreqType === 'METER' ? undefined : Number(freqValue),
                ...(effectiveFreqType === 'HYBRID'
                    ? { hybridTimeUnit: (freqType === 'HYBRID' || freqType === 'METER') ? 'MONTHS' : freqType }
                    : {}),
                advanceNoticeDays: Number(advanceNoticeDays),
                isFloating: triggerStrategy === 'METER' ? false : isFloating,
                nextDueDate: safeNextDueDate,
                endDate: safeEndDate,
                ...(isDateRescheduled ? { dueDateChangeReason: rescheduleReason.trim() } : {}),
                status: 'ACTIVE',
                durationHours: Number(durationHours),
                requiresSignature,
                requiresLOTO,
                requiredToolIds: selectedToolIds,
                createNow,
                dueDateTime,
                createWOType,
                lastGenerated: safeLastGenerated,
                meterWODueValue: (triggerStrategy === 'METER' || triggerStrategy === 'HYBRID') ? Number(meterWODueValue) : undefined,
                meterWODueUnit: (triggerStrategy === 'METER' || triggerStrategy === 'HYBRID') ? meterWODueUnit : undefined,
                meterTriggerType: (triggerStrategy === 'METER' || triggerStrategy === 'HYBRID') ? meterTriggerType : undefined,
                meterInterval: (triggerStrategy === 'METER' || triggerStrategy === 'HYBRID') ? Number(meterInterval) : undefined,
                meterId: (triggerStrategy === 'METER' || triggerStrategy === 'HYBRID') ? (meterId || undefined) : undefined,
                inactivePeriods,
                assets: [
                    {
                        assetId: targetAssetId,
                        locationId: targetLocationId,
                        meterId: meterId || undefined,
                        startDate: startDate,
                        assignedToId: primaryAssigneeId || undefined
                    }
                ],
                plannedParts: plannedParts.filter(p => p.partId),
                tasks: tasks.map(t => ({
                    text: (t.text || '').trim() || 'Inspection Check',
                    type: t.type || 'Status',
                    isRequired: !!t.isRequired,
                    assetId: t.assetId || targetAssetId,
                    assignedToId: t.assignedToId || primaryAssigneeId || undefined,
                    instruction: t.instruction || undefined,
                    requirements: t.requirements
                }))
            };

            let response;
            const targetScheduleId = schedule?.id ? String(schedule.id).split('__')[0] : null;
            if (targetScheduleId) {
                response = await updatePM.mutateAsync({ id: targetScheduleId, ...payload });
            } else {
                response = await createPM.mutateAsync(payload);
            }

            const createdPmIds = Array.isArray(response) ? response.map(r => r.id) : (response?.id ? [response.id] : []);
            if (createdPmIds.length > 0 && queuedFiles.length > 0) {
                for (const createdPmId of createdPmIds) {
                    await Promise.all(queuedFiles.map(file => uploadAttachment.mutateAsync({ id: createdPmId, file })));
                }
            }

            toast.success(schedule ? 'PM schedule updated' : 'PM schedule created');
            onClose();
        } catch (error: any) {
            console.error('Failed to create/update PM:', error);
            toast.error(error.response?.data?.message || 'Failed to save PM Strategy');
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200">
            <div className="pm-form bg-card w-full max-w-[1300px] h-[95vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-border">
                
                {/* ── MODAL TOP BAR ── */}
                <div className="px-5 py-3 border-b border-border bg-card flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-4 min-w-0">
                        <button onClick={onClose} className="p-2 hover:bg-muted/80 rounded-xl text-muted-foreground hover:text-foreground transition-colors">
                            <X className="w-5 h-5" />
                        </button>
                        <div className="flex items-center gap-3 min-w-0">
                            <h2 className="text-[18px] font-semibold text-foreground truncate">
                                {assetDesc.trim() || (schedule ? 'Edit PM Routine' : 'Create PM Routine')}
                            </h2>

                            {/* Dynamic Plant PM NO Badge */}
                            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 bg-primary/10 border border-primary/20 rounded-xl">
                                <span className="text-[11px] font-semibold text-primary shrink-0">PM no.</span>
                                <span className="text-[12px] font-semibold text-primary truncate max-w-[150px]">
                                    {pmNo.trim() || dynamicPmCode}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                        <button onClick={onClose} className="px-4 py-2 text-[13px] font-bold text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-all">
                            Cancel
                        </button>
                        <button
                            onClick={handleCreate}
                            disabled={schedule ? updatePM.isPending : createPM.isPending}
                            className="px-6 py-2.5 bg-primary text-white rounded-xl text-[13px] font-semibold shadow-lg shadow-primary/25 hover:opacity-95 active:scale-[0.98] transition-all flex items-center gap-2 disabled:opacity-50"
                        >
                            {(schedule ? updatePM.isPending : createPM.isPending) && (
                                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            )}
                            <span>{schedule ? 'Save changes' : 'Create PM'}</span>
                        </button>
                    </div>
                </div>

                {/* ── MODAL SCROLLABLE BODY ── */}
                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 custom-scrollbar">

                    {/* ══════════════════════════════════════════════════════════
                        SECTION 1: EQUIPMENT & ROUTINE IDENTIFICATION
                        (Matches Master PM Register: PM NO, ASSET NO, ASSET DESCRIPTION, ASSET OWNED BY, SEGMENT)
                    ══════════════════════════════════════════════════════════ */}
                    <div className="bg-card border border-primary/20 rounded-2xl p-4 space-y-3.5 shadow-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                            <h3 className="text-[15px] font-semibold text-foreground flex items-center gap-2">
                                <Layers className="w-4 h-4 text-primary" />
                                Machine and routine
                            </h3>

                            <button
                                type="button"
                                onClick={() => setIsAssetPickerOpen(true)}
                                className="px-3 py-1.5 border border-border hover:bg-muted rounded-xl text-[12px] font-bold text-foreground transition-all flex items-center gap-1.5 shrink-0 cursor-pointer"
                            >
                                <Search className="w-3.5 h-3.5 text-primary" />
                                Browse All Assets
                            </button>
                        </div>

                        {/* ROW 1: Select Machine / Asset (Required) */}
                        <div className="space-y-1.5" ref={primaryAssetRef}>
                            <div className="flex items-center justify-between">
                                <label className="text-[12px] font-semibold text-foreground flex items-center gap-1.5">
                                    Machine / asset *
                                </label>
                                <span className="text-[11px] text-primary font-medium">Auto-fills Asset No, Description, LOTO &amp; Linked Tools</span>
                            </div>
                            <div className="relative">
                                <button
                                    type="button"
                                    onClick={() => setIsPrimaryAssetOpen((prev) => !prev)}
                                    className={cn(
                                        "w-full px-3 py-2 bg-muted/30 hover:bg-muted/50 border rounded-xl text-left flex items-center justify-between gap-2 transition-all shadow-xs cursor-pointer",
                                        selectedAssetId ? "border-primary/50" : "border-primary/40"
                                    )}
                                >
                                    {currentAsset ? (
                                        <div className="flex items-center gap-2 min-w-0 flex-1">
                                            <Box className="w-4 h-4 text-primary shrink-0" />
                                            {currentAsset.barCode && (
                                                <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[11px] font-semibold shrink-0">
                                                    {currentAsset.barCode}
                                                </span>
                                            )}
                                            <span className="text-[13px] font-bold text-foreground truncate">
                                                {currentAsset.name}
                                            </span>
                                            <span className="text-[11px] text-muted-foreground font-medium truncate hidden sm:inline">
                                                — {currentAsset.location?.name || 'No Location'}
                                            </span>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-2 text-muted-foreground">
                                            <Box className="w-4 h-4 shrink-0" />
                                            <span className="text-[13px] font-semibold">Choose machine from plant inventory...</span>
                                        </div>
                                    )}
                                    <ChevronDown className={cn("w-4 h-4 text-muted-foreground shrink-0 transition-transform", isPrimaryAssetOpen && "rotate-180")} />
                                </button>

                                {isPrimaryAssetOpen && (
                                    <div className="absolute left-0 right-0 mt-1.5 z-50 bg-card border border-border rounded-xl shadow-xl overflow-hidden flex flex-col max-h-72">
                                        {/* Sticky Search Input */}
                                        <div className="p-2 border-b border-border bg-muted/30 shrink-0">
                                            <div className="relative">
                                                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                                <input
                                                    type="text"
                                                    value={primaryAssetSearch}
                                                    onChange={(e) => setPrimaryAssetSearch(e.target.value)}
                                                    placeholder="Search by machine name, code (e.g. AST-0001), or location..."
                                                    autoFocus
                                                    className="w-full pl-8 pr-7 py-1.5 bg-background border border-border rounded-lg text-xs font-medium outline-none focus:border-primary"
                                                />
                                                {primaryAssetSearch && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPrimaryAssetSearch('')}
                                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {/* Hierarchical Machine List */}
                                        <div className="overflow-y-auto custom-scrollbar py-1">
                                            {filteredPrimaryAssetTree.length === 0 ? (
                                                <div className="px-4 py-6 text-center text-xs text-muted-foreground">
                                                    No machines match "{primaryAssetSearch}"
                                                </div>
                                            ) : (
                                                filteredPrimaryAssetTree.map(({ asset, depth, parentPath, locationName }) => {
                                                    const isSelected = selectedAssetId === asset.id;
                                                    const isSearching = Boolean(primaryAssetSearch.trim());
                                                    const statusLower = (asset.status || '').toLowerCase();
                                                    const isDown = statusLower === 'down' || statusLower === 'out_of_service';
                                                    return (
                                                        <button
                                                            key={asset.id}
                                                            type="button"
                                                            onClick={() => {
                                                                handleSelectPrimaryAsset(asset.id);
                                                                setIsPrimaryAssetOpen(false);
                                                                setPrimaryAssetSearch('');
                                                            }}
                                                            style={{ paddingLeft: isSearching ? '12px' : `${12 + depth * 16}px` }}
                                                            className={cn(
                                                                "w-full pr-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-muted/70 transition-colors cursor-pointer border-b border-border/30 last:border-b-0",
                                                                isSelected && "bg-primary/10"
                                                            )}
                                                        >
                                                            <div className="min-w-0 flex-1">
                                                                <div className="flex items-center gap-1.5">
                                                                    {!isSearching && depth > 0 && (
                                                                        <span className="text-[11px] text-muted-foreground/60 shrink-0">└</span>
                                                                    )}
                                                                    <span className={cn(
                                                                        "text-[9.5px] font-semibold px-1.5 py-0.5 rounded shrink-0",
                                                                        depth === 0
                                                                            ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                                                            : depth === 1
                                                                                ? "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300"
                                                                                : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                                                    )}>
                                                                        T{depth + 1}
                                                                    </span>
                                                                    {asset.barCode && (
                                                                        <span className="px-1.5 py-0.5 rounded bg-muted text-foreground/80 text-[10.5px] font-bold shrink-0">
                                                                            {asset.barCode}
                                                                        </span>
                                                                    )}
                                                                    <span className={cn("text-[13px] truncate", isSelected ? "font-semibold text-primary" : "font-bold text-foreground")}>
                                                                        {asset.name}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5 pl-6 truncate">
                                                                    <span className="inline-flex items-center gap-1 truncate">
                                                                        <MapPin className="w-3 h-3 shrink-0" />
                                                                        {locationName || 'No Location'}
                                                                    </span>
                                                                    {parentPath && (
                                                                        <span className="truncate text-muted-foreground/80">
                                                                            · Part of: {parentPath}
                                                                        </span>
                                                                    )}
                                                                    {isDown && (
                                                                        <span className="px-1.5 py-0.2 rounded bg-rose-500/10 text-rose-600 font-bold text-[9.5px] shrink-0">
                                                                            Down
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                            {isSelected && <Check className="w-4 h-4 text-primary shrink-0" />}
                                                        </button>
                                                    );
                                                })
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* ROW 2: Auto-generated PM NO, Auto-filled ASSET NO, ASSET DESCRIPTION */}
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                            {/* PM NO */}
                            <div className="sm:col-span-3 space-y-1">
                                <div className="flex items-center justify-between">
                                    <label className="text-[11px] font-bold text-muted-foreground">
                                        PM No
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setPmNo(dynamicPmCode)}
                                        className="text-[10.5px] font-bold text-primary hover:underline cursor-pointer"
                                        title="Generate automatic PM code"
                                    >
                                        Auto Generate
                                    </button>
                                </div>
                                <div className="relative">
                                    <input
                                        type="text"
                                        value={pmNo}
                                        onChange={(e) => setPmNo(e.target.value)}
                                        placeholder={dynamicPmCode}
                                        className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-semibold text-primary outline-none focus:border-primary shadow-2xs"
                                    />
                                    {pmNo && pmNo !== dynamicPmCode && (
                                        <button
                                            type="button"
                                            onClick={() => setPmNo(dynamicPmCode)}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-primary/70 bg-primary/10 px-1.5 py-0.5 rounded hover:bg-primary/20"
                                        >
                                            Reset
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* ASSET NO */}
                            <div className="sm:col-span-3 space-y-1">
                                <label className="text-[11px] font-bold text-muted-foreground block">
                                    Asset No
                                </label>
                                <input
                                    type="text"
                                    value={assetNo}
                                    readOnly={Boolean(selectedAssetId)}
                                    onChange={(e) => setAssetNo(e.target.value)}
                                    placeholder="e.g. AST-0001"
                                    className={cn(
                                        "w-full px-3 py-2 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none shadow-2xs",
                                        selectedAssetId ? "bg-muted/60 text-muted-foreground cursor-not-allowed" : "bg-muted/30 focus:border-primary"
                                    )}
                                />
                            </div>

                            {/* ASSET DESCRIPTION */}
                            <div className="sm:col-span-6 space-y-1">
                                <label className="text-[11px] font-bold text-muted-foreground block">
                                    Asset Description / Routine Name
                                </label>
                                <input
                                    type="text"
                                    value={assetDesc}
                                    onChange={(e) => {
                                        setAssetDesc(e.target.value);
                                        setWoTitle(e.target.value);
                                        setPmName(e.target.value);
                                    }}
                                    placeholder="e.g. Injection Moulding Machine – Monthly Inspection"
                                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary shadow-2xs"
                                />
                            </div>
                        </div>

                        {/* ROW 3: ASSET OWNED BY and SEGMENT */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold text-muted-foreground block">
                                    Asset Owned By (Department)
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={assetOwnedBy}
                                        onChange={(e) => setAssetOwnedBy(e.target.value)}
                                        placeholder="e.g. Moulding Dept, Production Dept"
                                        className="flex-1 px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary"
                                    />
                                    <select
                                        value=""
                                        onChange={(e) => { if (e.target.value) setAssetOwnedBy(e.target.value); }}
                                        className="px-2.5 py-2 bg-muted/30 border border-border rounded-xl text-[12px] font-semibold text-muted-foreground outline-none shrink-0 cursor-pointer"
                                    >
                                        <option value="">Presets...</option>
                                        <option value="Moulding Dept">Moulding Dept</option>
                                        <option value="Production Dept">Production Dept</option>
                                        <option value="Maintenance Dept">Maintenance Dept</option>
                                        <option value="Tool Room">Tool Room</option>
                                        <option value="Quality Assurance">Quality Assurance</option>
                                        <option value="Assembly Line 1">Assembly Line 1</option>
                                    </select>
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label className="text-[11px] font-bold text-muted-foreground block">
                                    Segment / Classification
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={segment}
                                        onChange={(e) => setSegment(e.target.value)}
                                        placeholder="e.g. Production & Machinery"
                                        className="flex-1 px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary"
                                    />
                                    <select
                                        value=""
                                        onChange={(e) => {
                                            if (e.target.value) {
                                                setSegment(e.target.value);
                                                const matchedCat = (categories || []).find((c: any) => c.name === e.target.value);
                                                if (matchedCat) setCategoryId(matchedCat.id);
                                            }
                                        }}
                                        className="px-2 py-2 bg-muted/30 border border-border rounded-xl text-[12px] font-semibold text-muted-foreground outline-none shrink-0"
                                    >
                                        <option value="">Presets...</option>
                                        <option value="Production & Machinery">Production & Machinery</option>
                                        <option value="S2: Conventional Production Machines">S2: Conventional</option>
                                        <option value="Utility & Infrastructure">Utility & Infrastructure</option>
                                        <option value="Moulding & Tooling">Moulding & Tooling</option>
                                        <option value="Packaging & Dispatch">Packaging & Dispatch</option>
                                        {(categories || []).map((cat: any) => (
                                            <option key={cat.id} value={cat.name}>{cat.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </div>

                        {/* Location and Status details when asset is selected */}
                        {currentAsset && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 bg-muted/20 border border-border rounded-xl text-[12px]">
                                <div>
                                    <span className="text-[11px] font-semibold text-muted-foreground block">Plant Location</span>
                                    <span className="font-bold text-foreground">{currentAsset.location?.name || 'Main Plant'}</span>
                                </div>
                                <div>
                                    <span className="text-[11px] font-semibold text-muted-foreground block">Model / Serial</span>
                                    <span className="font-mono font-bold text-foreground">{currentAsset.model || currentAsset.serialNumber || 'N/A'}</span>
                                </div>
                                <div>
                                    <span className="text-[11px] font-semibold text-muted-foreground block">Equipment Status</span>
                                    <span className="font-bold text-emerald-600">● Operational</span>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* ══════════════════════════════════════════════════════════
                        SECTION 2: FREQUENCY & SCHEDULE DATES
                        (Matches Master PM Register: FREQUENCY, LAST PERFORMED, PROPOSED PM DATE, LAST PERSONNEL, USAGE FREQUENCY)
                    ══════════════════════════════════════════════════════════ */}
                    <div className="bg-muted/30 border border-border rounded-2xl p-4 space-y-3.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-2.5">
                            <div>
                                <h3 className="text-[15px] font-semibold text-foreground flex items-center gap-2">
                                    <Sparkles className="w-4 h-4 text-primary" />
                                    When it is due
                                </h3>
                                <p className="text-[11.5px] text-muted-foreground">By date, by meter reading, or whichever comes first.</p>
                            </div>

                            {/* 3-Way Strategy Segmented Switch */}
                            <div className="inline-flex p-1 bg-card border border-border rounded-xl shadow-2xs shrink-0">
                                <button
                                    type="button"
                                    onClick={() => { setTriggerStrategy('TIME'); setFreqType('MONTHS'); }}
                                    className={cn(
                                        "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer",
                                        triggerStrategy === 'TIME' 
                                            ? "bg-primary text-white shadow-sm" 
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    <CalendarIcon className="w-3.5 h-3.5" />
                                    Time-Based
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { setTriggerStrategy('METER'); setFreqType('METER'); }}
                                    className={cn(
                                        "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer",
                                        triggerStrategy === 'METER' 
                                            ? "bg-amber-500 text-white shadow-sm" 
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    <Gauge className="w-3.5 h-3.5" />
                                    Usage-Based (Meter)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { setTriggerStrategy('HYBRID'); if (freqType === 'METER' || freqType === 'HYBRID') setFreqType('MONTHS'); }}
                                    className={cn(
                                        "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer",
                                        triggerStrategy === 'HYBRID' 
                                            ? "bg-purple-600 text-white shadow-sm" 
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    <Settings className="w-3.5 h-3.5" />
                                    Hybrid (Both)
                                </button>
                            </div>
                        </div>

                        {/* ── TIME-BASED CONTROLS ── */}
                        {(triggerStrategy === 'TIME' || triggerStrategy === 'HYBRID') && (
                            <div className="space-y-3.5 bg-card p-4 rounded-xl border border-border">
                                <div className="flex items-center justify-between">
                                    <span className="text-[12px] font-semibold text-primary flex items-center gap-1.5">
                                        <CalendarIcon className="w-3.5 h-3.5" />
                                        Repeat by date
                                    </span>
                                    {triggerStrategy === 'HYBRID' && (
                                        <span className="text-[10.5px] font-semibold px-2 py-0.5 bg-purple-50 text-purple-700 rounded-full border border-purple-200">
                                            Condition A
                                        </span>
                                    )}
                                </div>

                                {/* Quick Frequency Preset Chips */}
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    {[
                                        { id: 'DAILY', label: 'Daily (D)', badge: 'D', hex: '#507fe6' },
                                        { id: 'WEEKLY', label: 'Weekly (W)', badge: 'W', hex: '#539b5c' },
                                        { id: 'MONTHLY', label: 'Monthly (M)', badge: 'M', hex: '#dd903a' },
                                        { id: 'QUARTERLY', label: 'Quarterly (Q)', badge: 'Q', hex: '#8460ee' },
                                        { id: 'HALF_YEARLY', label: 'Half-Yearly (H)', badge: 'H', hex: '#54a1a2' },
                                        { id: 'YEARLY', label: 'Yearly (Y)', badge: 'Y', hex: '#ce5352' },
                                    ].map(item => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() => handleSelectPreset(item.id as any)}
                                            className={cn(
                                                "px-3 py-1.5 rounded-lg text-[11.5px] font-bold tracking-wide transition-all border flex items-center gap-1.5 cursor-pointer",
                                                frequencyPreset === item.id 
                                                    ? "bg-primary text-white border-primary shadow-xs" 
                                                    : "bg-card hover:bg-muted text-foreground border-border shadow-2xs"
                                            )}
                                        >
                                            <span 
                                                className="w-3.5 h-3.5 rounded-[4px] flex items-center justify-center text-[11px] font-semibold text-white shrink-0"
                                                style={{ backgroundColor: item.hex }}
                                            >
                                                {item.badge}
                                            </span>
                                            <span>{item.label}</span>
                                        </button>
                                    ))}
                                </div>

                                {/* Custom Interval / Anchor date / Execution Dates (Balanced 4-col rows) */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                                    <div className="space-y-1">
                                        <label className="text-[11px] font-bold text-muted-foreground block">Repeat Every</label>
                                        <div className="flex items-center gap-1.5">
                                            <input
                                                type="number"
                                                min="1"
                                                value={freqValue}
                                                onChange={(e) => {
                                                    setFreqValue(Math.max(1, parseInt(e.target.value) || 1));
                                                    setFrequencyPreset('CUSTOM');
                                                }}
                                                className="w-16 px-2.5 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground text-center outline-none focus:border-primary"
                                            />
                                            <select
                                                value={freqType === 'HYBRID' ? 'MONTHS' : freqType}
                                                onChange={(e) => {
                                                    setFreqType(e.target.value as any);
                                                    setFrequencyPreset('CUSTOM');
                                                }}
                                                className="flex-1 px-2.5 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none"
                                            >
                                                <option value="DAYS">Day(s)</option>
                                                <option value="WEEKS">Week(s)</option>
                                                <option value="MONTHS">Month(s)</option>
                                                <option value="YEARS">Year(s)</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="space-y-1">
                                        <label className="text-[11px] font-bold text-primary flex items-center gap-1">
                                            <CalendarIcon className="w-3 h-3" />
                                            Proposed PM Date
                                        </label>
                                        <input
                                            type="date"
                                            value={startDate}
                                            onChange={(e) => setStartDate(e.target.value)}
                                            className="w-full px-3 py-2 bg-muted/30 border border-primary/40 rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary shadow-2xs"
                                        />
                                        {isDateRescheduled && (
                                            <div className="mt-1 space-y-1">
                                                <label className="text-[11px] font-semibold text-rose-600 block">
                                                    Reason for Reschedule *
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={rescheduleReason}
                                                    onChange={(e) => setRescheduleReason(e.target.value)}
                                                    placeholder="Why does this PM need to be rescheduled?"
                                                    className="w-full px-2.5 py-1.5 bg-rose-50/50 dark:bg-rose-950/20 border border-rose-300 dark:border-rose-800 rounded-lg text-xs font-medium text-foreground outline-none focus:border-rose-500"
                                                />
                                            </div>
                                        )}
                                    </div>

                                    <div className="space-y-1">
                                        <div className="flex items-center justify-between">
                                            <label className="text-[11px] font-bold text-muted-foreground flex items-center gap-1" title="Leave blank to repeat forever. Stops generating after this date.">
                                                <CalendarIcon className="w-3 h-3" />
                                                End Date (Optional)
                                            </label>
                                            {endDate && (
                                                <button
                                                    type="button"
                                                    onClick={() => setEndDate('')}
                                                    className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                                                >
                                                    Clear
                                                </button>
                                            )}
                                        </div>
                                        <input
                                            type="date"
                                            value={endDate}
                                            min={startDate || undefined}
                                            onChange={(e) => setEndDate(e.target.value)}
                                            title="Leave blank to repeat forever"
                                            className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary shadow-2xs"
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <label className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                                            <Clock className="w-3 h-3" />
                                            Last Performed
                                        </label>
                                        <input
                                            type="date"
                                            value={lastPerformedDate}
                                            onChange={(e) => setLastPerformedDate(e.target.value)}
                                            className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                    <div className="space-y-1">
                                        <label className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                                            <UserIcon className="w-3 h-3" />
                                            Last Personnel
                                        </label>
                                        <input
                                            type="text"
                                            value={lastPersonnel}
                                            onChange={(e) => setLastPersonnel(e.target.value)}
                                            placeholder="e.g. David, Rahul Menon"
                                            className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary"
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <label className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                                            <Gauge className="w-3 h-3" />
                                            Usage Frequency
                                        </label>
                                        <input
                                            type="text"
                                            value={usageFrequency}
                                            onChange={(e) => setUsageFrequency(e.target.value)}
                                            placeholder="e.g. 26280 units, 250 hrs"
                                            className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-semibold text-muted-foreground">Dispatch Time</label>
                                        {(() => {
                                            const match = String(dueDateTime || '08:00 AM').match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
                                            let h24 = match ? parseInt(match[1], 10) : 8;
                                            const minVal = match ? match[2] : '00';
                                            let period: 'AM' | 'PM' = 'AM';
                                            if (match?.[3]) {
                                                period = match[3].toUpperCase() === 'PM' ? 'PM' : 'AM';
                                                if (h24 === 0) h24 = 12;
                                                if (h24 > 12) h24 = h24 % 12;
                                            } else {
                                                period = h24 >= 12 ? 'PM' : 'AM';
                                                h24 = h24 % 12 || 12;
                                            }
                                            const hourStr = String(h24).padStart(2, '0');
                                            const update12h = (nextH: string, nextM: string, nextP: 'AM' | 'PM') => {
                                                setDueDateTime(`${nextH}:${nextM} ${nextP}`);
                                            };
                                            return (
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <select
                                                        value={hourStr}
                                                        onChange={(e) => update12h(e.target.value, minVal, period)}
                                                        aria-label="Dispatch Hour"
                                                        className="px-2.5 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary cursor-pointer"
                                                    >
                                                        {Array.from({ length: 12 }, (_, idx) => String(idx + 1).padStart(2, '0')).map(h => (
                                                            <option key={h} value={h}>{h}</option>
                                                        ))}
                                                    </select>
                                                    <span className="font-semibold text-muted-foreground">:</span>
                                                    <select
                                                        value={minVal}
                                                        onChange={(e) => update12h(hourStr, e.target.value, period)}
                                                        aria-label="Dispatch Minute"
                                                        className="px-2.5 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary cursor-pointer"
                                                    >
                                                        {Array.from({ length: 60 }, (_, idx) => String(idx).padStart(2, '0')).map(m => (
                                                            <option key={m} value={m}>{m}</option>
                                                        ))}
                                                    </select>
                                                    <div className="flex shrink-0 rounded-xl border border-border overflow-hidden bg-muted/30">
                                                        {(['AM', 'PM'] as const).map(p => (
                                                            <button
                                                                key={p}
                                                                type="button"
                                                                onClick={() => update12h(hourStr, minVal, p)}
                                                                className={cn(
                                                                    'px-2.5 py-2 text-[12px] font-semibold transition-colors cursor-pointer',
                                                                    period === p
                                                                        ? 'bg-primary text-white'
                                                                        : 'text-muted-foreground hover:text-foreground'
                                                                )}
                                                            >
                                                                {p}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            );
                                        })()}
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-semibold text-muted-foreground">WO Advance Notice</label>
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="number"
                                                min="0"
                                                value={advanceNoticeDays}
                                                onChange={(e) => setAdvanceNoticeDays(parseInt(e.target.value) || 0)}
                                                className="w-16 px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground text-center outline-none"
                                            />
                                            <span className="text-[12px] text-muted-foreground font-semibold">day(s) ahead</span>
                                        </div>
                                        <label className="flex items-start gap-2 pt-1 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={isFloating}
                                                onChange={(e) => setIsFloating(e.target.checked)}
                                                className="mt-0.5 h-4 w-4 accent-primary cursor-pointer"
                                            />
                                            <span className="text-[12px] text-foreground font-semibold leading-snug">
                                                Count from completion
                                                <span className="block text-[11px] text-muted-foreground font-medium">Next date starts from the day the job is finished</span>
                                            </span>
                                        </label>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ── USAGE-BASED (METER) CONTROLS ── */}
                        {(triggerStrategy === 'METER' || triggerStrategy === 'HYBRID') && (
                            <div className="space-y-5 bg-card p-5 rounded-2xl border border-border">
                                <div className="flex items-center justify-between">
                                    <span className="text-[13px] font-semibold text-amber-600 flex items-center gap-2">
                                        <Gauge className="w-4 h-4" />
                                        Usage / Meter Trigger Parameters (ISO 55000)
                                    </span>
                                    {triggerStrategy === 'HYBRID' && (
                                        <span className="text-[11px] font-semibold px-2.5 py-1 bg-amber-50 text-amber-700 rounded-full border border-amber-200">
                                            Condition B (Whichever First)
                                        </span>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-semibold text-muted-foreground">
                                            Target Meter on Asset
                                        </label>
                                        <select
                                            value={meterId}
                                            onChange={(e) => setMeterId(e.target.value)}
                                            className="w-full px-3 py-2.5 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-amber-500"
                                        >
                                            <option value="">Select linked meter...</option>
                                            {availableMeters.map((m: any) => (
                                                <option key={m.id} value={m.id}>
                                                    {m.name} ({m.unit || 'units'} · Current: {m.currentValue ?? 0})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-semibold text-muted-foreground">
                                            Trigger Rule
                                        </label>
                                        <select
                                            value={meterTriggerType}
                                            onChange={(e) => setMeterTriggerType(e.target.value as any)}
                                            className="w-full px-3 py-2.5 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-amber-500"
                                        >
                                            <option value="INTERVAL">Every Interval (e.g. Every 26,280 Hours)</option>
                                            <option value="THRESHOLD">Reaches Value (e.g. At 100,000 Cycles)</option>
                                            <option value="RELATIVE">Increases By (Relative change)</option>
                                        </select>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-semibold text-muted-foreground">
                                            Hours / Usage Units (e.g. 26280)
                                        </label>
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="number"
                                                min="1"
                                                value={meterInterval}
                                                onChange={(e) => setMeterInterval(parseFloat(e.target.value) || 1)}
                                                className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-semibold text-foreground outline-none focus:border-amber-500"
                                            />
                                            <span className="text-[12px] font-bold text-muted-foreground shrink-0">units</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3 p-3 bg-amber-50/60 border border-amber-100 rounded-xl text-[12px] text-amber-800 font-medium">
                                    <Info className="w-4 h-4 text-amber-600 shrink-0" />
                                    <span>
                                        When a meter reading is logged, the app works out the remaining interval and creates the job card with a due date of {meterWODueValue} {meterWODueUnit.toLowerCase()} after threshold.
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>





                    {/* ══════════════════════════════════════════════════════════
                        SECTION 3: PLANT OPERATIONS & CLASSIFICATION (Images 3 & 4)
                    ══════════════════════════════════════════════════════════ */}
                    <div className="bg-card border border-border rounded-2xl p-4 space-y-3.5">
                        <div className="border-b border-border/60 pb-2.5">
                            <h3 className="text-[15px] font-semibold text-foreground flex items-center gap-2">
                                <Wrench className="w-4 h-4 text-primary" />
                                Operational Classification &amp; Sizing
                            </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {/* WHO Execution Responsibility */}
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold text-muted-foreground block">
                                    Responsibility (Who)
                                </label>
                                <select
                                    value={who}
                                    onChange={(e) => setWho(e.target.value as any)}
                                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary"
                                >
                                    <option value="MAINT">MAINT — Maintenance Team</option>
                                    <option value="OPERATOR">OPERATOR — Operator / Owner</option>
                                    <option value="EXTERNAL">EXTERNAL — Vendor / Specialist</option>
                                </select>
                            </div>

                            {/* Estimated Duration in Hours */}
                            <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                    <label className="text-[11px] font-bold text-muted-foreground">
                                        Est. Time (Hrs)
                                    </label>
                                    <span className="text-primary text-[11px] font-bold">{formattedDuration}</span>
                                </div>
                                <input
                                    type="number"
                                    step="0.1"
                                    min="0.1"
                                    value={durationHours}
                                    onChange={(e) => setDurationHours(parseFloat(e.target.value) || 0.1)}
                                    placeholder="e.g. 1 for 1h, 0.3 for 18m"
                                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary"
                                />
                            </div>

                            {/* Complexity */}
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold text-muted-foreground block">
                                    Complexity
                                </label>
                                <select
                                    value={complexity}
                                    onChange={(e) => setComplexity(e.target.value as any)}
                                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary"
                                >
                                    <option value="Low">Low — Basic inspection / lubrication</option>
                                    <option value="Medium">Medium — Filter &amp; belt replacement</option>
                                    <option value="High">High — Overhaul / internal calibration</option>
                                </select>
                            </div>

                            {/* Criticality */}
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold text-muted-foreground block">
                                    Criticality
                                </label>
                                <select
                                    value={criticality}
                                    onChange={(e) => setCriticality(e.target.value as any)}
                                    className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary"
                                >
                                    <option value="A">A = High Impact (Production Critical)</option>
                                    <option value="B">B = Medium Impact (Operational)</option>
                                    <option value="C">C = Low Impact (Non-Critical)</option>
                                </select>
                            </div>
                        </div>

                        {/* Planned Consumables + Required Special Tools side-by-side */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold text-muted-foreground block">
                                    Planned Consumables
                                </label>
                                {(() => {
                                    const chosen = plannedConsumables.split(',').map(x => x.trim()).filter(Boolean);
                                    const setChosen = (list: string[]) => setPlannedConsumables(list.join(', '));
                                    const options = (parts || [])
                                        .filter((pt: any) => partTypeFromTags(pt.tags) === 'CONSUMABLE')
                                        .filter((pt: any) => !chosen.some(c => c.toLowerCase() === String(pt.name || '').trim().toLowerCase()));
                                    const hasAny = (parts || []).some((pt: any) => partTypeFromTags(pt.tags) === 'CONSUMABLE');
                                    return (
                                        <div className="space-y-2">
                                            <select
                                                value=""
                                                onChange={(e) => { if (e.target.value) setChosen([...chosen, e.target.value]); }}
                                                disabled={options.length === 0}
                                                aria-label="Add a consumable"
                                                className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-semibold text-foreground outline-none focus:border-primary disabled:opacity-60"
                                            >
                                                <option value="">
                                                    {!hasAny ? 'No consumables in stock list yet' : options.length === 0 ? 'All consumables added' : 'Add a consumable...'}
                                                </option>
                                                {options.map((pt: any) => (
                                                    <option key={pt.id} value={String(pt.name).trim()}>
                                                        {pt.name}{pt.partNumber ? ` (${pt.partNumber})` : ''} · Stock: {pt.quantityOnHand ?? 0}
                                                    </option>
                                                ))}
                                            </select>
                                            {chosen.length > 0 && (
                                                <div className="flex flex-wrap gap-1.5">
                                                    {chosen.map((c, i) => (
                                                        <span key={c + i} className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 bg-primary/10 text-primary rounded-lg text-[12px] font-semibold">
                                                            {c}
                                                            <button
                                                                type="button"
                                                                aria-label={`Remove ${c}`}
                                                                onClick={() => setChosen(chosen.filter((_, j) => j !== i))}
                                                                className="p-0.5 rounded hover:bg-primary/20 cursor-pointer"
                                                            >
                                                                <X className="w-3 h-3" />
                                                            </button>
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                            {!hasAny && (
                                                <p className="text-[11px] text-muted-foreground">Mark parts as Consumable in Inventory to pick them here.</p>
                                            )}
                                        </div>
                                    );
                                })()}
                            </div>

                            <div>
                                <SpecialToolsDropdown
                                    tools={specialTools}
                                    selectedToolIds={selectedToolIds}
                                    onChange={setSelectedToolIds}
                                    linkedToolIds={(currentAsset as any)?.specifications?.linkedToolIds || []}
                                    label="Required Special Tools"
                                    placeholder="Search & tick special tools needed for this PM..."
                                />
                            </div>
                        </div>

                        {/* LOTO Safety Compliance Toggle */}
                        <div>
                            <div
                                onClick={() => setRequiresLOTO(prev => !prev)}
                                className={cn(
                                    "flex items-center justify-between gap-4 p-3 rounded-xl border transition-all cursor-pointer select-none",
                                    requiresLOTO
                                        ? "bg-rose-50/70 border-rose-200"
                                        : "bg-muted/20 border-border hover:border-slate-300"
                                )}
                            >
                                <div className="flex items-center gap-3">
                                    <div
                                        className={cn(
                                            "w-10 h-10 rounded-xl flex items-center justify-center transition-colors",
                                            requiresLOTO ? "bg-rose-600 text-white" : "bg-muted text-muted-foreground"
                                        )}
                                    >
                                        <Lock className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h4 className={cn("text-[13px] font-semibold tracking-wide", requiresLOTO ? "text-rose-800" : "text-foreground")}>
                                            LOTO Safety Required
                                        </h4>
                                        <p className="text-[11px] text-muted-foreground font-medium">
                                            Technicians must tick every machine LOTO checklist step before starting or changing PM status.
                                        </p>
                                    </div>
                                </div>
                                <div
                                    className={cn(
                                        "relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200",
                                        requiresLOTO ? "bg-rose-600" : "bg-slate-300"
                                    )}
                                >
                                    <span
                                        className={cn(
                                            "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200",
                                            requiresLOTO ? "translate-x-5" : "translate-x-0"
                                        )}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>


                    {/* ══════════════════════════════════════════════════════════
                        SECTION 4: QUALIFIED TECHNICIANS & LEAD ASSIGNEE
                    ══════════════════════════════════════════════════════════ */}
                    <div className="bg-card border border-border rounded-2xl p-4 space-y-3.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                            <div>
                                <h3 className="text-[15px] font-semibold text-foreground flex items-center gap-2">
                                    <Users className="w-4 h-4 text-primary" />
                                    Qualified Technicians &amp; Personnel
                                </h3>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleSelectAllWorkers}
                                    className="px-2.5 py-1 text-[11px] font-semibold text-primary bg-primary/10 hover:bg-primary/20 rounded-lg transition-all cursor-pointer"
                                >
                                    Select All Technicians
                                </button>
                                <button
                                    type="button"
                                    onClick={handleClearWorkers}
                                    className="px-2.5 py-1 text-[11px] font-semibold text-muted-foreground hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"
                                >
                                    Clear
                                </button>
                            </div>
                        </div>

                        {/* Primary Assignee */}
                        <div className="space-y-1 max-w-md">
                            <label className="text-[11px] font-bold text-muted-foreground block">
                                Primary Lead Assignee
                            </label>
                            <select
                                value={primaryAssigneeId}
                                onChange={(e) => setPrimaryAssigneeId(e.target.value)}
                                className="w-full px-3 py-2 bg-muted/30 border border-border rounded-xl text-[13px] font-bold text-foreground outline-none focus:border-primary"
                            >
                                <option value="">Select Lead Tech...</option>
                                {userList.map((u: any) => (
                                    <option key={u.userOrgId || u.id} value={u.userOrgId || u.id}>
                                        {u.name} {u.role ? `(${u.role})` : ''}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Multi-Select Qualified Technicians Chips */}
                        <div className="space-y-2 pt-1">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-muted-foreground">
                                    Choose who is qualified to do this job
                                </span>
                                <span className="text-[11px] font-bold text-primary">{selectedWorkerIds.length} selected</span>
                            </div>

                            {/* Interactive Technicians Grid */}
                            <div className="flex flex-wrap gap-2">
                                {userList.map((u: any, idx: number) => {
                                    const uId = u.userOrgId || u.id;
                                    const isSelected = selectedWorkerIds.includes(uId);
                                    const initials = String(u.name || 'T')
                                        .trim()
                                        .split(/\s+/)
                                        .slice(0, 2)
                                        .map((p: string) => p[0]?.toUpperCase() || '')
                                        .join('');
                                    const avatarColors = [
                                        'bg-indigo-100 text-indigo-700 border-indigo-200',
                                        'bg-sky-100 text-sky-700 border-sky-200',
                                        'bg-violet-100 text-violet-700 border-violet-200',
                                        'bg-amber-100 text-amber-800 border-amber-200',
                                        'bg-teal-100 text-teal-700 border-teal-200',
                                        'bg-rose-100 text-rose-700 border-rose-200',
                                    ];
                                    const colorCls = avatarColors[idx % avatarColors.length];
                                    return (
                                        <button
                                            key={uId}
                                            type="button"
                                            onClick={() => toggleWorker(uId)}
                                            className={cn(
                                                "pl-1.5 pr-3 py-1 rounded-full text-[12px] font-bold transition-all border flex items-center gap-2 cursor-pointer",
                                                isSelected 
                                                    ? "bg-emerald-50 text-emerald-800 border-emerald-300 shadow-xs dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800" 
                                                    : "bg-card hover:bg-muted/60 text-foreground border-border shadow-2xs hover:border-primary/40"
                                            )}
                                        >
                                            <span className={cn(
                                                "w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold border shrink-0 transition-colors",
                                                isSelected
                                                    ? "bg-emerald-500 text-white border-emerald-500"
                                                    : colorCls
                                            )}>
                                                {isSelected ? <Check className="w-3.5 h-3.5" /> : initials}
                                            </span>
                                            <span>{u.name}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>


                    {/* ══════════════════════════════════════════════════════════
                        SECTION 5: PLANNED SPARES & CONSUMABLES
                    ══════════════════════════════════════════════════════════ */}
                    <div className="bg-card border border-border rounded-2xl p-4 space-y-3.5">
                        <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-2.5">
                            <div>
                                <h3 className="text-[15px] font-semibold text-foreground flex items-center gap-2">
                                    <Package className="w-4 h-4 text-primary" />
                                    Planned spare parts
                                </h3>
                                <p className="text-[12px] text-muted-foreground font-medium">Pre-allocated spare parts required for this preventive maintenance execution.</p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setPlannedParts([...plannedParts, { partId: '', quantity: 1 }])}
                                className="px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-[12px] font-semibold transition-all flex items-center gap-1.5"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                Add Spare Part
                            </button>
                        </div>

                        <div className="space-y-3">
                            {plannedParts.map((p, idx) => (
                                <div key={idx} className="flex items-center gap-4 p-3 bg-muted/30 rounded-2xl border border-border">
                                    <Package className="w-4 h-4 text-primary shrink-0" />
                                    <select
                                        value={p.partId}
                                        onChange={(e) => {
                                            const next = [...plannedParts];
                                            next[idx].partId = e.target.value;
                                            setPlannedParts(next);
                                        }}
                                        className="flex-1 bg-transparent text-[13px] font-bold text-foreground outline-none"
                                    >
                                        <option value="">Select Spare Part...</option>
                                        {(parts || []).map((part: any) => (
                                            <option key={part.id} value={part.id}>
                                                {part.name} ({part.partNumber || 'No Part #'} · Stock: {part.quantityOnHand ?? 0})
                                            </option>
                                        ))}
                                    </select>

                                    <div className="flex items-center gap-2 bg-card border border-border rounded-xl px-2.5 py-1">
                                        <span className="text-[11px] font-semibold text-muted-foreground">Qty:</span>
                                        <input
                                            type="number"
                                            min="1"
                                            value={p.quantity}
                                            onChange={(e) => {
                                                const next = [...plannedParts];
                                                next[idx].quantity = Math.max(1, parseInt(e.target.value) || 1);
                                                setPlannedParts(next);
                                            }}
                                            className="w-12 text-[13px] font-semibold text-foreground outline-none text-center bg-transparent"
                                        />
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setPlannedParts(plannedParts.filter((_, i) => i !== idx))}
                                        className="p-1.5 text-muted-foreground hover:text-rose-500 rounded-lg transition-colors"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}

                            {plannedParts.length === 0 && (
                                <div className="py-4 border border-dashed border-border rounded-xl flex items-center justify-center text-muted-foreground text-[12px] font-medium">
                                    No replacement spare parts linked. Click "Add Spare Part" to allocate parts.
                                </div>
                            )}
                        </div>
                    </div>


                    {/* ══════════════════════════════════════════════════════════
                        SECTION 6: PROCEDURES & CHECKLISTS
                    ══════════════════════════════════════════════════════════ */}
                    <div className="bg-card border border-border rounded-2xl p-4 space-y-3.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-2.5">
                            <div>
                                <h3 className="text-[15px] font-semibold text-foreground flex items-center gap-2">
                                    <ClipboardList className="w-4 h-4 text-primary" />
                                    Checklist
                                </h3>
                                <p className="text-[12px] text-muted-foreground font-medium">Attach an existing checklist procedure or configure custom inspection checks.</p>
                            </div>

                            <div className="flex items-center gap-3">
                                {/* Checklist dropdown */}
                                <div className="relative">
                                    <button
                                        type="button"
                                        onClick={() => setIsChecklistDropdownOpen(!isChecklistDropdownOpen)}
                                        className="px-4 py-2 bg-card border border-border hover:bg-muted rounded-xl text-[12px] font-bold text-foreground transition-all flex items-center gap-2"
                                    >
                                        <ClipboardList className="w-3.5 h-3.5 text-primary" />
                                        <span>Link Checklist</span>
                                        <ChevronDown className="w-3 h-3 text-slate-400" />
                                    </button>

                                    {isChecklistDropdownOpen && (
                                        <>
                                            <div className="fixed inset-0 z-[100]" onClick={() => setIsChecklistDropdownOpen(false)} />
                                            <div className="absolute right-0 top-full mt-2 w-80 bg-card border border-border rounded-2xl shadow-2xl py-2 z-[110]">
                                                <div className="px-3 pb-2 border-b border-border">
                                                    <input
                                                        type="text"
                                                        placeholder="Search checklist..."
                                                        value={checklistSearch}
                                                        onChange={(e) => setChecklistSearch(e.target.value)}
                                                        className="w-full px-3 py-1.5 text-[12px] bg-muted/50 border border-border rounded-lg outline-none text-foreground"
                                                        autoFocus
                                                    />
                                                </div>
                                                <div className="max-h-60 overflow-y-auto custom-scrollbar">
                                                    {checklistList
                                                        .filter(cl => (cl.title || '').toLowerCase().includes(checklistSearch.toLowerCase()))
                                                        .map(cl => (
                                                            <button
                                                                key={cl.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedChecklistId(cl.id);
                                                                    setChecklistSearch('');
                                                                    setIsChecklistDropdownOpen(false);
                                                                }}
                                                                className="w-full text-left px-4 py-2.5 hover:bg-muted text-[13px] font-bold text-foreground flex items-center justify-between"
                                                            >
                                                                <span>{cl.title}</span>
                                                                {selectedChecklistId === cl.id && <Check className="w-4 h-4 text-primary" />}
                                                            </button>
                                                        ))}
                                                </div>
                                            </div>
                                        </>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    onClick={addTask}
                                    className="px-4 py-2 bg-primary text-white rounded-xl text-[12px] font-semibold hover:opacity-95 transition-all flex items-center gap-1.5 shadow-sm"
                                >
                                    <Plus className="w-3.5 h-3.5" /> Add Task
                                </button>
                            </div>
                        </div>

                        {/* Selected Checklist Banner */}
                        {selectedChecklistId && (() => {
                            const cl = checklistList.find(c => c.id === selectedChecklistId);
                            if (!cl) return null;
                            return (
                                <div className="flex items-center justify-between px-5 py-4 bg-emerald-50 border border-emerald-200 rounded-2xl">
                                    <div className="flex items-center gap-3">
                                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                                        <div>
                                            <span className="text-[13px] font-semibold text-emerald-900 block">Procedure Linked: {cl.title}</span>
                                            <span className="text-[11px] font-medium text-emerald-700">Checklist items will be automatically locked and applied to every spawned Work Order.</span>
                                        </div>
                                    </div>
                                    <button type="button" onClick={() => setSelectedChecklistId(null)} className="p-1 text-emerald-500 hover:text-rose-500">
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                            );
                        })()}

                        {/* Inline Tasks List */}
                        {tasks.length === 0 && !selectedChecklistId && (
                            <p className="text-[12px] text-muted-foreground">No checks yet. Link a checklist or add a task.</p>
                        )}
                        <div className={cn("space-y-3", tasks.length === 0 && "hidden")}>
                            {tasks.map((task, index) => (
                                <div key={task.id} className="flex items-center gap-3 p-3 bg-muted/20 border border-border rounded-xl">
                                    <span className="w-6 h-6 rounded-lg bg-primary/10 text-primary font-semibold text-[11px] flex items-center justify-center shrink-0">
                                        {index + 1}
                                    </span>
                                    <input
                                        type="text"
                                        value={task.text}
                                        onChange={(e) => updateTask(task.id, { text: e.target.value })}
                                        placeholder="Describe inspection check or procedural step..."
                                        className="flex-1 bg-transparent text-[13px] font-bold text-foreground outline-none"
                                    />
                                    <select
                                        value={task.type}
                                        onChange={(e) => updateTask(task.id, { type: e.target.value })}
                                        className="px-2.5 py-1 bg-card border border-border rounded-lg text-[11px] font-semibold text-muted-foreground outline-none"
                                    >
                                        <option value="Status">Pass / Fail</option>
                                        <option value="Text">Text Input</option>
                                        <option value="Number">Number</option>
                                        <option value="Meter">Meter Reading</option>
                                        <option value="Signature">Sign-off</option>
                                    </select>
                                    <button type="button" onClick={() => removeTask(task.id)} className="p-1 text-muted-foreground hover:text-rose-500">
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* ── STICKY FOOTER ── */}
                <div className="px-6 py-4 border-t border-border bg-card flex items-center justify-between shrink-0">
                    <button onClick={onClose} className="text-[13px] font-bold text-muted-foreground hover:text-foreground">
                        Cancel
                    </button>

                    <div className="flex items-center gap-3">
                        {schedule && (
                            <button
                                type="button"
                                onClick={() => {
                                    if (window.confirm('Are you sure you want to delete this Preventive Maintenance schedule?')) {
                                        const targetDelId = String(schedule.id || '').split('__')[0];
                                        deletePM.mutate(targetDelId, {
                                            onSuccess: () => { onClose(); }
                                        });
                                    }
                                }}
                                className="px-4 py-2 bg-rose-50 border border-rose-200 text-rose-600 rounded-xl text-[12px] font-semibold hover:bg-rose-100 transition-all flex items-center gap-1.5"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete PM
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={handleCreate}
                            disabled={schedule ? updatePM.isPending : createPM.isPending}
                            className="px-8 py-3 bg-primary text-white rounded-xl text-[13px] font-semibold shadow-lg shadow-primary/25 hover:opacity-95 active:scale-[0.98] transition-all flex items-center gap-2 disabled:opacity-50"
                        >
                            {(schedule ? updatePM.isPending : createPM.isPending) && (
                                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            )}
                            <span>{schedule ? 'Save changes' : 'Create PM'}</span>
                        </button>
                    </div>
                </div>

                {/* ── BROWSE ALL ASSETS MODAL ── */}
                {isAssetPickerOpen && (
                    <div className="fixed inset-0 z-[1100] bg-black/60 flex items-center justify-center p-4">
                        <div className="bg-card w-full max-w-3xl rounded-3xl shadow-2xl flex flex-col max-h-[80vh] overflow-hidden border border-border">
                            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
                                <h3 className="text-[16px] font-semibold text-foreground">Select Equipment</h3>
                                <button onClick={() => setIsAssetPickerOpen(false)} className="p-1 text-muted-foreground hover:text-foreground">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="p-4 border-b border-border">
                                <input
                                    type="text"
                                    placeholder="Search asset name or barcode..."
                                    value={assetPickerSearch}
                                    onChange={(e) => setAssetPickerSearch(e.target.value)}
                                    className="w-full px-4 py-2 bg-muted/40 border border-border rounded-xl text-[13px] outline-none text-foreground font-bold"
                                    autoFocus
                                />
                            </div>
                            <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
                                {assetList
                                    .filter((a: any) => 
                                        (a.name || '').toLowerCase().includes(assetPickerSearch.toLowerCase()) ||
                                        (a.barCode || '').toLowerCase().includes(assetPickerSearch.toLowerCase())
                                    )
                                    .map((a: any) => (
                                        <button
                                            key={a.id}
                                            type="button"
                                            onClick={() => {
                                                handleSelectPrimaryAsset(a.id);
                                                setIsAssetPickerOpen(false);
                                            }}
                                            className="w-full p-3 bg-muted/20 hover:bg-muted/50 rounded-2xl border border-border flex items-center justify-between text-left transition-all"
                                        >
                                            <div>
                                                <span className="text-[13px] font-semibold text-foreground block">{a.name}</span>
                                                <span className="text-[11px] text-muted-foreground">{a.barCode || 'No Barcode'} · {a.location?.name || 'No Location'}</span>
                                            </div>
                                            <span className="text-[11px] font-bold text-primary px-3 py-1 bg-primary/10 rounded-lg">Select</span>
                                        </button>
                                    ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default CreatePMModal;
