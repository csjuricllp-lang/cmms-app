import { useUserRole } from '../hooks/useUserRole';
import { 
    X, ChevronDown, IndianRupee, Edit3, 
    MoreHorizontal, Plus, Clock, Package, Bookmark, Link, ImageIcon, Send,
    CircleCheck, Circle, Type, FileText, 
    FileSignature, Barcode, Gauge, Trash2, Paperclip, Sparkles, Link2, Info,
    Check, RotateCcw, AlertTriangle, Printer, Copy, CalendarClock, QrCode,
    SlidersHorizontal, Receipt, Files, FilePlus, Archive, Wrench,
    ShieldAlert, ShieldCheck, Lock, CheckCircle2
} from 'lucide-react';
import React, { useState, useRef, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { cn } from '../lib/utils';
import { formatRequestCode } from '../lib/requestNumber';
import { formatJobCardCode } from '../lib/workOrderNumber';
import { type WorkOrderSync } from '../lib/db';
import { api } from '../lib/api';
import { useWorkOrders, useWorkOrderDetail } from '../hooks/useWorkOrders';
import { useWorkOrderSettings } from '../hooks/useWorkOrderSettings';
import { useSpecialTools } from '../hooks/useSpecialTools';
import { SpecialToolsDropdown } from './SpecialToolsDropdown';
import { useRequestProgressOptions, useDepartments, useLocations } from '../hooks/useData';
import { getTenantCurrency, CURRENCY_SYMBOLS } from '../lib/currency';
import {
    DEFAULT_REQUEST_PROGRESS_OPTIONS,
    getProgressBadgeClass,
    type RequestProgressOption,
} from '../lib/requestProgress';
import { CompletionWizard } from './CompletionWizard';
import { RaiseDefectRequestModal } from './RaiseDefectRequestModal';
import { LOTOWizard } from './LOTOWizard';
import { RescheduleJobCardModal } from './RescheduleJobCardModal';
import { ChecklistRenderer } from './ChecklistRenderer';
import { RootCauseAnalysisWorkspace } from './work-orders/RootCauseAnalysisWorkspace';
import AddTimeModal from './AddTimeModal';
import AddCostModal from './AddCostModal';
import AddPartModal from './AddPartModal';
import AddSavedFileModal from './AddSavedFileModal';
import { EditWorkOrderModal } from './EditWorkOrderModal';
import { LinkWorkOrderModal } from './LinkWorkOrderModal';
import { PartInspector } from './PartInspector';
import { HoldReasonModal } from './HoldReasonModal';
import { DeferWorkOrderModal } from './DeferWorkOrderModal';
import { InvoiceModal, type InvoiceData } from './InvoiceModal';
import { CustomPrintModal, type CustomPrintSections } from './CustomPrintModal';
import { UnlockWorkOrderModal } from './UnlockWorkOrderModal';
import { getTechnicianShiftStatus } from '../utils/shiftUtils';

const WORK_ORDER_TABS = [
    'Overview',
    'Checklist',
    'Manpower',
    'Spares',
    'Work Permit',
    'Root Cause',
    'Documents',
    'Cost',
    'Related',
    'History',
    'Vendor',
] as const;

const normalizeWorkOrderTab = (tab?: string) => {
    if (!tab) return 'Overview';
    const lower = tab.toLowerCase().trim();
    if (lower === 'tasks' || lower === 'checklist') return 'Checklist';
    if (lower === 'labor' || lower === 'manpower') return 'Manpower';
    if (lower === 'parts' || lower === 'spares') return 'Spares';
    if (lower === 'costs' || lower === 'cost') return 'Cost';
    if (lower === 'files' || lower === 'documents') return 'Documents';
    if (lower === 'activity' || lower === 'history') return 'History';
    if (lower === 'links' || lower === 'related') return 'Related';
    if (lower === 'provider portal' || lower === 'vendor') return 'Vendor';
    if (lower === 'permits' || lower === 'work permit') return 'Work Permit';
    if (lower === 'root cause') return 'Root Cause';
    return tab;
};

// Helper to format duration from hours logged decimal
const formatDuration = (hours: number) => {
    if (!hours || hours <= 0) return '0s';
    const totalSeconds = Math.round(hours * 3600);
    if (totalSeconds < 60) {
        return `${totalSeconds}s`;
    }
    const totalMinutes = Math.round(totalSeconds / 60);
    if (totalMinutes < 60) {
        return `${totalMinutes}m`;
    }
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
};

// Helper to format manpower hours as H:MM (hours and minutes; seconds not useful)
const formatManpowerHours = (hours: number): string => {
    if (!hours || hours <= 0) return '0:00';
    const totalMinutes = Math.round(hours * 60);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return `${h}:${String(m).padStart(2, '0')}`;
};

// Helper to format date-time as MM/DD/YY - hh:mm AM/PM
const formatDateTime = (dateStr: string | Date) => {
    const d = new Date(dateStr);
    const pad = (n: number) => String(n).padStart(2, '0');
    
    const month = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const year = String(d.getFullYear()).slice(-2);
    
    let hours = d.getHours();
    const minutes = pad(d.getMinutes());
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12; // the hour '0' should be '12'
    const hoursStr = pad(hours);
    
    return `${month}/${day}/${year} - ${hoursStr}:${minutes} ${ampm}`;
};

interface WorkOrderDetailModalProps {
    isOpen: boolean;
    onClose: () => void;
    workOrder: WorkOrderSync;
    initialTab?: string;
    autoOpenLinkModal?: boolean;
    autoOpenEditModal?: boolean;
}

export const WorkOrderDetailModal: React.FC<WorkOrderDetailModalProps> = ({ isOpen, onClose, workOrder: shallowWorkOrder, initialTab, autoOpenLinkModal, autoOpenEditModal }) => {
    const queryClient = useQueryClient();
    const { data: workOrder } = useWorkOrderDetail(shallowWorkOrder?.id || null);
    const displayOrder = workOrder || shallowWorkOrder;
    const { data: configuredProgressOptions = [] } = useRequestProgressOptions();
    const progressDropdownOptions: RequestProgressOption[] = React.useMemo(() => {
        const source: RequestProgressOption[] =
            Array.isArray(configuredProgressOptions) && configuredProgressOptions.length > 0
                ? configuredProgressOptions
                : DEFAULT_REQUEST_PROGRESS_OPTIONS;
        const active = source.filter((o) => o.isActive !== false);
        const currentVal = String((displayOrder as any)?.progress || '').trim();
        if (currentVal && !active.some((o) => o.label.toLowerCase() === currentVal.toLowerCase())) {
            return [
                ...active,
                {
                    id: `legacy-${currentVal}`,
                    label: currentVal,
                    description: 'Deactivated custom progress value',
                    isActive: false,
                },
            ];
        }
        return active;
    }, [configuredProgressOptions, (displayOrder as any)?.progress]);

    const { data: departments = [] } = useDepartments();
    const { data: locations = [] } = useLocations();
    const currencySymbol = '₹';

    const [activeTab, setActiveTab] = useState(normalizeWorkOrderTab(initialTab));
    const { 
        updateStatus,
        updateProgress, 
        completeLOTO, 
        addComment, 
        toggleBookmark, 
        uploadFile, 
        removeFile,
        share,
        unshare,
        removeLink,
        approveWorkOrder,
        reviewWorkOrder,
        startTimer,
        pauseTimer,
        deferWorkOrder,
        resumeWorkOrder,
        consumePart,
        rejectPlannedPart,
        deletePlannedPart,
        duplicateWorkOrder,
        archiveWorkOrder,
        restoreWorkOrder,
        deleteWorkOrder,
        convertToTemplate,
        convertToPM,
        generateInvoice,
    } = useWorkOrders({ enabled: false });
    const { settings: woSettingsQuery } = useWorkOrderSettings();
    const { tools: specialTools } = useSpecialTools();

    const [isEditingCloseoutNotes, setIsEditingCloseoutNotes] = useState(false);
    const [closeoutNotesValue, setCloseoutNotesValue] = useState('');
    const [isCompletionWizardOpen, setIsCompletionWizardOpen] = React.useState(false);
    const [isLOTOWizardOpen, setIsLOTOWizardOpen] = React.useState(false);
    const [lotoVerifiedOptimistic, setLotoVerifiedOptimistic] = React.useState(false);

    React.useEffect(() => {
        setLotoVerifiedOptimistic(false);
    }, [displayOrder.id]);
    const [isAddTimeModalOpen, setIsAddTimeModalOpen] = React.useState(false);
    const [isAddCostModalOpen, setIsAddCostModalOpen] = React.useState(false);
    const [isAddPartModalOpen, setIsAddPartModalOpen] = React.useState(false);
    const [isAddSavedFileModalOpen, setIsAddSavedFileModalOpen] = React.useState(false);
    const [isRaiseRequestOpen, setIsRaiseRequestOpen] = React.useState(false);

    // Extract current user role from token or user storage
    const currentUserRole = React.useMemo(() => {
        try {
            const token = localStorage.getItem('token');
            if (token) {
                const payload = JSON.parse(atob(token.split('.')[1]));
                if (payload.role) return payload.role.toUpperCase();
            }
        } catch (e) {}
        try {
            const userStr = localStorage.getItem('user');
            if (userStr) {
                const user = JSON.parse(userStr);
                const r = user?.roleName || user?.role || user?.organizations?.[0]?.role;
                if (r) return r.toUpperCase();
            }
        } catch (e) {}
        return null;
    }, []);

    const isManagerOrAdmin = ['ADMINISTRATOR', 'OWNER', 'MANAGER', 'ADMIN', 'LIMITED ADMINISTRATOR', 'LIMITED_ADMINISTRATOR', 'MAINTENANCE MANAGER', 'MAINTENANCE_MANAGER', 'MAINTENANCE LEADS', 'SUPER_ADMIN', 'SUPERADMIN'].includes(currentUserRole || '');

    const isViewOnly = ['MANAGEMENT', 'STORE LEAD'].includes(currentUserRole || '');
    const { verifierClasses } = useUserRole();

    const [isEditModalOpen, setIsEditModalOpen] = React.useState(Boolean(autoOpenEditModal && isManagerOrAdmin));
    const [isLinkModalOpen, setIsLinkModalOpen] = React.useState(autoOpenLinkModal || false);
    const [newComment, setNewComment] = React.useState('');
    const [selectedPartForInspector, setSelectedPartForInspector] = useState<any | null>(null);
    const [isHoldReasonModalOpen, setIsHoldReasonModalOpen] = useState(false);
    const [isDeferModalOpen, setIsDeferModalOpen] = useState(false);
    const [isUnlockModalOpen, setIsUnlockModalOpen] = useState(false);
    const [isRescheduleModalOpen, setIsRescheduleModalOpen] = useState(false);

    // 9 Actions Menu States
    const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
    const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
    const [invoiceData, setInvoiceData] = useState<InvoiceData | null>(null);
    const [isCustomPrintModalOpen, setIsCustomPrintModalOpen] = useState(false);
    const [customPrintSections, setCustomPrintSections] = useState<CustomPrintSections | null>(null);
    const moreMenuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
                setIsMoreMenuOpen(false);
            }
        };
        if (isMoreMenuOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isMoreMenuOpen]);

    const [elapsedTime, setElapsedTime] = useState<string>('');

    // Extract current userOrgId from token
    const currentUserOrgId = React.useMemo(() => {
        const token = localStorage.getItem('token');
        if (!token) return null;
        try {
            const payload = JSON.parse(atob(token.split('.')[1]));
            return payload.userOrgId || null;
        } catch (e) {
            return null;
        }
    }, []);

    const [optimisticTimerState, setOptimisticTimerState] = React.useState<{ startTime: Date | null, isRunning: boolean } | null>(null);

    // Clear optimistic state when the work order data finally updates from the server
    React.useEffect(() => {
        setOptimisticTimerState(null);
    }, [displayOrder?.timeLogs]);

    // Find if there is an active running timer log for the current user
    const activeTimeLog = React.useMemo(() => {
        if (optimisticTimerState) {
            if (optimisticTimerState.isRunning) {
                return { startTime: optimisticTimerState.startTime, endTime: null, userId: currentUserOrgId };
            } else {
                return null;
            }
        }
        
        if (!displayOrder || !displayOrder.timeLogs || !currentUserOrgId) return null;
        return displayOrder.timeLogs.find((log: any) => log.userId === currentUserOrgId && !log.endTime) || null;
    }, [displayOrder?.timeLogs, currentUserOrgId, optimisticTimerState]);

    React.useEffect(() => {
        if (!activeTimeLog || !activeTimeLog.startTime) {
            setElapsedTime('');
            return;
        }

        const updateTimer = () => {
            const start = new Date(activeTimeLog.startTime).getTime();
            const now = new Date().getTime();
            const diffMs = now - start;

            if (diffMs < 0) {
                setElapsedTime('00:00:00');
                return;
            }

            const secs = Math.floor(diffMs / 1000) % 60;
            const mins = Math.floor(diffMs / (1000 * 60)) % 60;
            const hours = Math.floor(diffMs / (1000 * 60 * 60));

            const pad = (num: number) => String(num).padStart(2, '0');
            setElapsedTime(`${pad(hours)}:${pad(mins)}:${pad(secs)}`);
        };

        updateTimer();
        const interval = setInterval(updateTimer, 1000);
        return () => clearInterval(interval);
    }, [activeTimeLog]);

    React.useEffect(() => {
        if (initialTab) setActiveTab(normalizeWorkOrderTab(initialTab));
    }, [initialTab]);

    if (!isOpen || !displayOrder) return null;

    const order = displayOrder as WorkOrderSync;
    const normalizedStatus = String(order.status || '').toUpperCase();
    const isClosedOrCompleted = ['COMPLETED', 'COMPLETE', 'CLOSED', 'CANCELLED'].includes(normalizedStatus);
    const isApprovedClosed = normalizedStatus === 'CLOSED';
    const isSigned = !!(order as any).signatureUrl || !!(order as any).signedById;
    const isOrderLocked = isSigned || (!isManagerOrAdmin && isClosedOrCompleted);
    const isLocked = isOrderLocked || isViewOnly;
    // The Store Lead issues parts but cannot change anything else on the order
    const isPartsLocked = isOrderLocked || currentUserRole === 'MANAGEMENT';
    // Technicians with the Verifier flag review their authorised asset classes (the server also blocks their own work)
    const assetCriticality = (order as any).asset?.criticality;
    const canReview = isManagerOrAdmin ||
        (verifierClasses.length > 0 && (!assetCriticality || verifierClasses.includes(assetCriticality)));
    const hasPhotos = !!(order.files && order.files.length > 0);
    const hasNotes = !!(order.resolutionNotes && order.resolutionNotes.trim().length > 0);
    const hasParts = !!(order.partsUsed && order.partsUsed.length > 0);
    const hasTime = !!((order.timeLogs && order.timeLogs.length > 0) || ((order as any).actualHours && (order as any).actualHours > 0));

    // Filter time logs where technician has a defined hourly rate (> 0)
    const applicableLaborLogs = React.useMemo(() => {
        return (order.timeLogs || []).filter((log: any) => Number(log.hourlyRate || 0) > 0);
    }, [order.timeLogs]);

    const applicableLaborHours = React.useMemo(() => {
        return applicableLaborLogs.reduce((acc: number, log: any) => acc + Number(log.hoursLogged || 0), 0);
    }, [applicableLaborLogs]);

    const applicableLaborCost = React.useMemo(() => {
        return applicableLaborLogs.reduce((acc: number, log: any) => acc + Number(log.totalCost || 0), 0);
    }, [applicableLaborLogs]);

    const totalLoggedHours = React.useMemo(() => {
        return (order.timeLogs || []).reduce((acc: number, log: any) => acc + Number(log.hoursLogged || 0), 0);
    }, [order.timeLogs]);

    const unratedLogsCount = (order.timeLogs || []).length - applicableLaborLogs.length;
    const checklistItems = order.checklist?.items || order.tasks || [];
    const responses = order.checklistResponses || [];
    const missingRequired = checklistItems.filter((item: any) => {
        if (!item.isRequired) return false;
        const response = responses.find((r: any) => r.checklistItemId === item.id);
        return !response || response.responseValue === null || response.responseValue === '';
    });
    const isChecklistIncomplete = missingRequired.length > 0;
    const hasChecklist = checklistItems.length > 0 && !isChecklistIncomplete;

    const handleApproval = (status: 'APPROVED' | 'REJECTED') => {
        let notes = undefined;
        if (status === 'REJECTED') {
            notes = window.prompt("Please provide a reason for rejection:");
            if (notes === null) return; // User cancelled
        }
        approveWorkOrder.mutate({ workOrderId: order.id, status, notes });
    };

    const handleReview = (status: 'CLOSED' | 'IN_PROGRESS') => {
        if (status === 'IN_PROGRESS') {
            const notes = window.prompt("Please provide a reason for returning this work order to the technician:");
            if (notes === null) return; // User cancelled
            reviewWorkOrder.mutate({ workOrderId: displayOrder.id, status, notes });
        } else {
            reviewWorkOrder.mutate({ workOrderId: displayOrder.id, status });
        }
    };

    const orgRequireLoto = woSettingsQuery.data?.find((s: any) => s.key === 'wo.requireLoto')?.value === 'true';
    const orgLotoChecklist = (() => {
        try {
            const raw = woSettingsQuery.data?.find((s: any) => s.key === 'wo.lotoChecklist')?.value;
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch { }
        return undefined;
    })();
    const assetLotoChecklist = (displayOrder as any).asset?.specifications?.lotoChecklist;
    const effectiveLotoChecklist =
        Array.isArray(assetLotoChecklist) && assetLotoChecklist.length > 0
            ? assetLotoChecklist
            : orgLotoChecklist;
    const isLotoRequiredForJob = Boolean(
        displayOrder.requiresLOTO || (displayOrder as any).asset?.requiresLOTO || orgRequireLoto
    );
    const isLotoVerified = Boolean(displayOrder.lotoVerified || lotoVerifiedOptimistic);

    const handleStatusUpdate = (newStatus: string) => {
        if (isLotoRequiredForJob && !isLotoVerified && newStatus !== 'CANCELLED') {
            toast.error('Safety Compliance (LOTO): All LOTO checklist steps must be ticked before changing Work Order status.');
            setIsLOTOWizardOpen(true);
            return;
        }
        if (newStatus === 'COMPLETED') {
            setIsCompletionWizardOpen(true);
            return;
        }
        const currentStatusNormalized = displayOrder.status?.toUpperCase().replace(' ', '_');
        if (newStatus === 'ON_HOLD' && currentStatusNormalized === 'IN_PROGRESS') {
            setIsHoldReasonModalOpen(true);
            return;
        }
        if (newStatus === 'OPEN' && currentStatusNormalized === 'IN_PROGRESS') {
            const confirmReopen = window.confirm(
                "Returning this work order to 'Open' will stop the active labor timer and return the job to the backlog queue. Do you want to proceed?"
            );
            if (!confirmReopen) return;
        }
        if ((displayOrder as any).deferredUntilDate) {
            resumeWorkOrder.mutate(displayOrder.id);
        }
        updateStatus.mutate({ id: displayOrder.id, status: newStatus });
    };

    const handleStatusSelect = (status: string) => {
        if (status === 'DEFER') {
            setIsDeferModalOpen(true);
        } else {
            handleStatusUpdate(status);
        }
    };

    const handleCompletion = async (data: {
        resolutionNotes: string;
        rcaCode: string;
        signature?: string;
        raiseRequest?: { title: string; priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' };
    }) => {
        updateStatus.mutate({ 
            id: displayOrder.id, 
            status: 'COMPLETED', 
            resolutionNotes: data.resolutionNotes,
            rootCauseCode: data.rcaCode || 'MAINTENANCE_COMPLETED',
            signatureUrl: data.signature
        });
        if (data.raiseRequest && displayOrder.assetId) {
            try {
                await api.post('/requests', {
                    title: data.raiseRequest.title,
                    description: `Reported from Work Order #${displayOrder.workOrderNo || displayOrder.id?.slice(-6)}: ${displayOrder.title}\nTechnician Notes: ${data.resolutionNotes}`,
                    assetId: displayOrder.assetId,
                    locationId: displayOrder.locationId || undefined,
                    priority: data.raiseRequest.priority,
                });
                queryClient.invalidateQueries({ queryKey: ['requests'] });
                toast.success('Maintenance Request raised & sent to Request Board!');
            } catch (err: any) {
                toast.error(err?.response?.data?.message || 'Work order closed, but failed to raise request');
            }
        }
        setIsCompletionWizardOpen(false);
    };

    const handleLOTOComplete = (data: {
        lockVerified: boolean;
        tagVerified: boolean;
        energyVerified: boolean;
        safetyNote?: string;
        completedSteps?: { id: string; title: string; checked: boolean }[];
    }) => {
        setLotoVerifiedOptimistic(true);
        completeLOTO.mutate({ 
            workOrderId: displayOrder.id, 
            data: {
                lockVerified: data.lockVerified,
                tagVerified: data.tagVerified,
                energyVerified: data.energyVerified,
                locksApplied: data.lockVerified ? 1 : 0,
                tagsApplied: data.tagVerified ? 1 : 0,
                energyIsolated: data.energyVerified,
                notes: data.safetyNote?.trim() || undefined,
                completedSteps: data.completedSteps,
            }
        }, {
            onError: () => {
                setLotoVerifiedOptimistic(false);
            }
        });
        if (data.safetyNote?.trim()) {
            addComment.mutate({
                id: displayOrder.id,
                content: `[LOTO Verified] ${data.safetyNote.trim()}`,
            });
        }
        setIsLOTOWizardOpen(false);
    };

    const handleAddComment = () => {
        if (!newComment.trim()) return;
        addComment.mutate({ workOrderId: displayOrder.id, text: newComment });
        setNewComment('');
    };

    // ── 9 ACTIONS MENU HANDLERS ──────────────────────────────────────────────
    const handlePrintPDF = () => {
        setIsMoreMenuOpen(false);
        setCustomPrintSections(null);
        setTimeout(() => window.print(), 100);
    };

    const handleCustomPrintPDF = () => {
        setIsMoreMenuOpen(false);
        setIsCustomPrintModalOpen(true);
    };

    const executeCustomPrint = (sections: CustomPrintSections) => {
        setCustomPrintSections(sections);
        setTimeout(() => window.print(), 150);
    };

    const handleGenerateInvoice = async () => {
        setIsMoreMenuOpen(false);
        try {
            const data = await generateInvoice.mutateAsync(order.id);
            setInvoiceData(data);
            setIsInvoiceModalOpen(true);
        } catch {
            // error toast handled in mutation
        }
    };

    const handleCopyFeedbackLink = async () => {
        setIsMoreMenuOpen(false);
        try {
            let token = order.shareToken;
            if (!token) {
                const res = await share.mutateAsync(order.id);
                token = res?.shareToken || order.id;
            }
            const url = `${window.location.origin}/vendor-portal/${token}`;
            await navigator.clipboard.writeText(url);
            toast.success('Feedback Link Copied to Clipboard!');
        } catch {
            toast.error('Failed to copy feedback link');
        }
    };

    const handleDuplicate = async () => {
        setIsMoreMenuOpen(false);
        try {
            await duplicateWorkOrder.mutateAsync(order.id);
        } catch {
            // error toast handled in mutation
        }
    };

    const handleConvertToTemplate = async () => {
        setIsMoreMenuOpen(false);
        try {
            await convertToTemplate.mutateAsync(order.id);
        } catch {
            // error toast handled in mutation
        }
    };

    const handleConvertToPM = async () => {
        setIsMoreMenuOpen(false);
        try {
            await convertToPM.mutateAsync(order.id);
        } catch {
            // error toast handled in mutation
        }
    };

    const isArchived = !!((displayOrder as any)?.deletedAt || order?.deletedAt);

    const handleArchive = async () => {
        setIsMoreMenuOpen(false);
        if (window.confirm('Are you sure you want to archive this work order? It will be safely archived.')) {
            try {
                await archiveWorkOrder.mutateAsync(order.id);
                onClose();
            } catch {
                // error toast handled in mutation
            }
        }
    };

    const handleRestore = async () => {
        setIsMoreMenuOpen(false);
        try {
            await restoreWorkOrder.mutateAsync(order.id);
            onClose();
        } catch {
            // error toast handled in mutation
        }
    };

    const handleDelete = async () => {
        setIsMoreMenuOpen(false);
        const woNumber = (displayOrder as any).workOrderNo || displayOrder.id.substring(0, 5);
        if (window.confirm(`Are you sure you want to permanently delete Work Order #${woNumber}? This action cannot be undone.`)) {
            try {
                await deleteWorkOrder.mutateAsync(order.id);
                onClose();
            } catch {
                // error toast handled in mutation
            }
        }
    };

    return (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 md:p-6 animate-in fade-in duration-300">
            <div className="absolute inset-0 bg-background/20 backdrop-blur-[2px]" onClick={onClose} />
            <div className="relative w-full max-w-4xl h-[85vh] max-h-[900px] bg-card shadow-2xl flex flex-col rounded-2xl animate-in zoom-in-95 duration-300 overflow-hidden ring-1 ring-black/5">
                {/* Header */}
                <div className="flex items-center justify-between px-8 py-7 border-b border-slate-50 bg-card sticky top-0 z-[60]">
                    <h2 className="text-[26px] font-[900] text-slate-950 tracking-tight flex items-center gap-4 flex-wrap">
                        <div className="flex items-center gap-4">
                            <div className="w-2.5 h-10 bg-primary rounded-full shadow-lg shadow-primary/20" />
                            <span className="uppercase italic tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-slate-950 to-slate-700">
                                {formatJobCardCode(displayOrder, departments, locations)}
                            </span>
                        </div>
                    </h2>
                    <div className="flex items-center gap-2">
                        <button 
                            onClick={() => window.print()}
                            className="p-2.5 hover:bg-blue-50 hover:text-primary rounded-2xl text-slate-400 transition-all border border-transparent hover:border-blue-100 shadow-sm"
                            title="Export to PDF"
                        >
                            <Printer className="w-5 h-5" />
                        </button>
                        <button 
                            onClick={onClose}
                            className="p-2.5 hover:bg-slate-100/50 rounded-2xl text-muted-foreground transition-all hover:text-foreground hover:rotate-90"
                        >
                            <X className="w-6 h-6" />
                        </button>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar bg-card">
                    <div className="sticky top-0 z-[60] bg-card flex flex-col">
                        {isArchived && (
                            <div className="px-8 py-3 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between text-amber-800 dark:text-amber-300">
                                <div className="flex items-center gap-2.5 text-[13px] font-bold">
                                    <Archive className="w-4 h-4 text-amber-600 shrink-0" />
                                    <span>This work order is archived and hidden from active boards.</span>
                                </div>
                                <button
                                    onClick={handleRestore}
                                    disabled={restoreWorkOrder.isPending}
                                    className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all shadow-sm disabled:opacity-50 flex items-center gap-1.5"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>{restoreWorkOrder.isPending ? 'Restoring...' : 'Restore to Active'}</span>
                                </button>
                            </div>
                        )}
                        {order.status === 'PENDING_APPROVAL' && !isViewOnly && (
                            <div className="px-8 py-4 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center text-amber-600">
                                        <AlertTriangle className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h4 className="text-[14px] font-black text-amber-900 uppercase tracking-tight">Mission Approval Required</h4>
                                        <p className="text-[12px] font-bold text-amber-700/70">This work order requires manager sign-off before execution can commence.</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <button 
                                        disabled={approveWorkOrder.isPending}
                                        onClick={() => handleApproval('REJECTED')}
                                        className="px-6 py-2.5 bg-card border border-amber-200 text-amber-700 rounded-xl text-[12px] font-black uppercase tracking-widest hover:bg-amber-100 transition-all shadow-sm disabled:opacity-50"
                                    >
                                        Reject
                                    </button>
                                    <button 
                                        disabled={approveWorkOrder.isPending}
                                        onClick={() => handleApproval('APPROVED')}
                                        className="px-6 py-2.5 bg-amber-500 text-white rounded-xl text-[12px] font-black uppercase tracking-widest hover:bg-amber-600 transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50"
                                    >
                                        {approveWorkOrder.isPending ? 'Processing...' : 'Approve Mission'}
                                    </button>
                                </div>
                            </div>
                        )}
                        {isApprovedClosed && (
                            <div className="px-8 py-4 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-4">
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
                                        <CircleCheck className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h4 className="text-[14px] font-bold text-emerald-950 tracking-tight">
                                            Work Order Approved &amp; Closed
                                        </h4>
                                        <p className="text-[12px] font-medium text-emerald-800/80">
                                            Approved by management{(order as any).closedAt ? ` on ${new Date((order as any).closedAt).toLocaleString()}` : ''}. This work order is locked.
                                        </p>
                                        {(order as any).closeoutNotes && (
                                            <p className="text-[12px] font-medium text-emerald-900 mt-1">
                                                Closeout Notes: {(order as any).closeoutNotes}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <span className="px-3.5 py-1.5 bg-emerald-600 text-white rounded-lg text-[12px] font-bold uppercase tracking-wider shrink-0">
                                    Approved
                                </span>
                            </div>
                        )}
                        {(order.status === 'COMPLETED' || order.status === 'Complete' || order.status === 'COMPLETE') && !canReview && (
                            <div className="px-8 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-xl bg-slate-200/70 flex items-center justify-center text-slate-700 shrink-0">
                                        <CircleCheck className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h4 className="text-[14px] font-bold text-slate-900 tracking-tight">
                                            Work Order Completed
                                        </h4>
                                        <p className="text-[12px] font-medium text-slate-600">
                                            Submitted for manager closeout approval. Editing is locked.
                                        </p>
                                    </div>
                                </div>
                                <span className="px-3.5 py-1.5 bg-slate-700 text-white rounded-lg text-[12px] font-bold uppercase tracking-wider shrink-0">
                                    Completed
                                </span>
                            </div>
                        )}
                        {(order.status === 'COMPLETED' || order.status === 'Complete' || order.status === 'COMPLETE') && canReview && (
                            <div className="px-8 py-4 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-600">
                                        <CircleCheck className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h4 className="text-[14px] font-black text-emerald-900 uppercase tracking-tight">Manager Closeout Review</h4>
                                        <p className="text-[12px] font-bold text-emerald-700/70">Verify mission requirements before final closure.</p>
                                    </div>
                                    <div className="ml-6 flex items-center gap-4 hidden md:flex">
                                        <div className="flex items-center gap-1.5" title={hasPhotos ? "Photos attached" : "No photos attached"}>
                                            {hasPhotos ? <CircleCheck className="w-3.5 h-3.5 text-emerald-500" /> : <Circle className="w-3.5 h-3.5 text-slate-300" />}
                                            <span className={cn("text-[10px] font-black uppercase tracking-wider", hasPhotos ? "text-foreground/90" : "text-slate-400 opacity-60")}>Photos</span>
                                        </div>
                                        <div className="flex items-center gap-1.5" title={hasNotes ? "Closeout notes documented" : "No closeout notes"}>
                                            {hasNotes ? <CircleCheck className="w-3.5 h-3.5 text-emerald-500" /> : <Circle className="w-3.5 h-3.5 text-slate-300" />}
                                            <span className={cn("text-[10px] font-black uppercase tracking-wider", hasNotes ? "text-foreground/90" : "text-slate-400 opacity-60")}>Notes</span>
                                        </div>
                                        <div className="flex items-center gap-1.5" title={hasParts ? "Parts logged" : "No parts logged"}>
                                            {hasParts ? <CircleCheck className="w-3.5 h-3.5 text-emerald-500" /> : <Circle className="w-3.5 h-3.5 text-slate-300" />}
                                            <span className={cn("text-[10px] font-black uppercase tracking-wider", hasParts ? "text-foreground/90" : "text-slate-400 opacity-60")}>Parts</span>
                                        </div>
                                        <div className="flex items-center gap-1.5" title={hasTime ? "Labor hours recorded" : "No time recorded"}>
                                            {hasTime ? <CircleCheck className="w-3.5 h-3.5 text-emerald-500" /> : <Circle className="w-3.5 h-3.5 text-slate-300" />}
                                            <span className={cn("text-[10px] font-black uppercase tracking-wider", hasTime ? "text-foreground/90" : "text-slate-400 opacity-60")}>Time</span>
                                        </div>
                                        <div className="flex items-center gap-1.5" title={hasChecklist ? "Checklist tasks present" : "No checklist tasks"}>
                                            {hasChecklist ? <CircleCheck className="w-3.5 h-3.5 text-emerald-500" /> : <Circle className="w-3.5 h-3.5 text-slate-300" />}
                                            <span className={cn("text-[10px] font-black uppercase tracking-wider", hasChecklist ? "text-foreground/90" : "text-slate-400 opacity-60")}>Checklist</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <button 
                                        disabled={reviewWorkOrder.isPending}
                                        onClick={() => handleReview('IN_PROGRESS')}
                                        className="px-6 py-2.5 bg-card border border-rose-200 text-rose-700 rounded-xl text-[12px] font-black uppercase tracking-widest hover:bg-rose-50 transition-all shadow-sm disabled:opacity-50"
                                    >
                                        Return to Tech
                                    </button>
                                    <button 
                                        disabled={reviewWorkOrder.isPending}
                                        onClick={() => handleReview('CLOSED')}
                                        className="px-6 py-2.5 bg-emerald-500 text-white rounded-xl text-[12px] font-black uppercase tracking-widest hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                                    >
                                        {reviewWorkOrder.isPending ? 'Processing...' : 'Approve & Close'}
                                    </button>
                                </div>
                            </div>
                        )}
                        {/* Action Bar */}
                        <div className="px-8 py-5 border-b border-slate-50 flex flex-wrap items-center justify-between gap-4">
                            <div className="flex flex-wrap items-center gap-4 md:gap-6">
                            {isLocked ? (
                                <div className="flex items-center gap-3 select-none">
                                    <div className="flex items-center gap-3 px-5 py-3 bg-muted/50 border border-border rounded-2xl text-[14px] font-black text-muted-foreground cursor-not-allowed">
                                        <FileSignature className="w-4 h-4 text-slate-400" />
                                        <span className="uppercase tracking-tight">
                                            {isApprovedClosed
                                                ? 'Approved & Closed (Locked)'
                                                : isSigned
                                                ? `${displayOrder.status || 'Open'} (Signed)`
                                                : `${displayOrder.status || 'Completed'} (Locked)`}
                                        </span>
                                    </div>
                                    {isManagerOrAdmin && (
                                        <button
                                            type="button"
                                            onClick={() => setIsUnlockModalOpen(true)}
                                            className="flex items-center gap-2 px-5 py-3 bg-amber-500 hover:bg-amber-600 border border-amber-300 text-white rounded-2xl text-[14px] font-black shadow-lg shadow-amber-500/20 active:scale-95 transition-all cursor-pointer"
                                        >
                                            <AlertTriangle className="w-4 h-4" />
                                            Unlock to Edit
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="flex flex-wrap items-center gap-4">
                                     {(displayOrder as any).deferredUntilDate && (
                                         <div className="flex items-center gap-2 px-4 py-2 bg-orange-50 border border-orange-200 rounded-xl">
                                             <CalendarClock className="w-4 h-4 text-orange-500" />
                                             <span className="text-[12px] font-black text-orange-700 uppercase tracking-tight">
                                                 Deferred to {new Date((displayOrder as any).deferredUntilDate).toLocaleDateString()}
                                             </span>
                                         </div>
                                     )}
                                     <div className="relative group/status dropdown">
                                         <button
                                             type="button"
                                             disabled={updateProgress.isPending}
                                             className={cn(
                                                 "flex items-center gap-3 px-5 py-3 bg-card border border-border rounded-2xl text-[14px] font-black text-slate-800 hover:border-primary/80 transition-all shadow-sm active:scale-95 disabled:opacity-60",
                                                 (displayOrder as any).progress && (displayOrder as any).progress !== 'Yet to Attend' && getProgressBadgeClass((displayOrder as any).progress)
                                             )}
                                         >
                                             <div className="w-4 h-4 rounded-full border-4 border-slate-100 border-t-primary shrink-0" />
                                             <span className="tracking-tight whitespace-nowrap">
                                                 {(displayOrder as any).deferredUntilDate
                                                     ? `DEFERRED • ${(displayOrder as any).progress || 'Yet to Attend'}`
                                                     : ((displayOrder as any).progress || 'Yet to Attend')}
                                             </span>
                                             <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                                         </button>
                                         <div className="hidden group-focus-within/status:block absolute top-full left-0 mt-2 bg-card border border-border rounded-2xl shadow-xl z-[70] py-2 w-72 max-h-96 overflow-y-auto custom-scrollbar">
                                             <div className="px-4 py-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground border-b border-border/60 mb-1">
                                                 Technician Progress
                                             </div>
                                             {progressDropdownOptions
                                                 .filter((opt) => opt.isActive !== false)
                                                 .map((opt) => {
                                                     const isCurrent =
                                                         String((displayOrder as any).progress || 'Yet to Attend').toLowerCase() ===
                                                         opt.label.toLowerCase();
                                                     return (
                                                         <button
                                                             key={opt.id || opt.label}
                                                             type="button"
                                                             onClick={() => {
                                                                 if (!isCurrent) {
                                                                     const isWaitingInitial = opt.label.trim().toLowerCase() === 'yet to attend';
                                                                     if (isLotoRequiredForJob && !isLotoVerified && !isWaitingInitial) {
                                                                         toast.error('Safety Compliance (LOTO): Complete and tick all LOTO checklist steps before changing Technician Progress.');
                                                                         setIsLOTOWizardOpen(true);
                                                                         if (document.activeElement instanceof HTMLElement) {
                                                                             document.activeElement.blur();
                                                                         }
                                                                         return;
                                                                     }
                                                                     updateProgress.mutate({
                                                                         id: displayOrder.id,
                                                                         progress: opt.label,
                                                                     });
                                                                 }
                                                                 if (document.activeElement instanceof HTMLElement) {
                                                                     document.activeElement.blur();
                                                                 }
                                                             }}
                                                             className={cn(
                                                                 "w-full text-left px-4 py-2.5 hover:bg-muted/60 transition-all flex items-start justify-between gap-2",
                                                                 isCurrent && "bg-primary/5"
                                                             )}
                                                         >
                                                             <div className="min-w-0">
                                                                 <div className={cn(
                                                                     "text-[13px] font-bold leading-snug",
                                                                     isCurrent ? "text-primary" : "text-foreground"
                                                                 )}>
                                                                     {opt.label}
                                                                 </div>
                                                                 {opt.description && (
                                                                     <div className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                                                                         {opt.description}
                                                                     </div>
                                                                 )}
                                                             </div>
                                                             {isCurrent && <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />}
                                                         </button>
                                                     );
                                                 })}
                                         </div>
                                     </div>
                                     
                                     {(displayOrder as any).deferredUntilDate && (
                                         <button 
                                             onClick={() => resumeWorkOrder.mutate(displayOrder.id)}
                                             className="px-5 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl text-[14px] font-black uppercase tracking-widest shadow-lg shadow-emerald-500/20 transition-all active:scale-95"
                                         >
                                             Resume Work
                                         </button>
                                     )}

                                     {(displayOrder.requiresLOTO || (displayOrder as any).asset?.requiresLOTO) ? (
                                         displayOrder.lotoVerified ? (
                                             <button
                                                 type="button"
                                                 onClick={() => setIsLOTOWizardOpen(true)}
                                                 className="flex items-center gap-2 px-4 py-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 rounded-2xl text-[13px] font-black uppercase tracking-wider hover:bg-emerald-500/20 transition-all shadow-sm active:scale-95"
                                                 title="LOTO Verified - Click to review audit details"
                                             >
                                                 <ShieldCheck className="w-4 h-4 text-emerald-600" />
                                                 <span>LOTO Verified</span>
                                             </button>
                                         ) : (
                                             <button
                                                 type="button"
                                                 onClick={() => setIsLOTOWizardOpen(true)}
                                                 className="flex items-center gap-2 px-4 py-3 bg-red-500/10 border-2 border-red-500/40 text-red-600 rounded-2xl text-[13px] font-black uppercase tracking-wider hover:bg-red-500/20 transition-all shadow-sm active:scale-95 animate-pulse"
                                                 title="Safety Protocol: Click to complete LOTO Audit"
                                             >
                                                 <ShieldAlert className="w-4 h-4 text-red-600" />
                                                 <span>LOTO Required</span>
                                             </button>
                                         )
                                     ) : (
                                         <button
                                             type="button"
                                             onClick={() => setIsLOTOWizardOpen(true)}
                                             className="flex items-center gap-1.5 px-3.5 py-2.5 bg-muted/50 hover:bg-amber-500/10 border border-border hover:border-amber-500/40 text-muted-foreground hover:text-amber-700 dark:hover:text-amber-300 rounded-2xl text-[12px] font-bold transition-all shadow-2xs active:scale-95 cursor-pointer"
                                             title="Lock-Out Tag-Out (LOTO) Safety Verification"
                                         >
                                             <ShieldAlert className="w-4 h-4 text-amber-500" />
                                             <span>LOTO</span>
                                         </button>
                                     )}
                                 </div>
                            )}
 
                            <div className="flex flex-wrap items-center gap-1 text-muted-foreground border-l border-slate-100 pl-4 ml-2">
                                {!isLocked && (
                                <>
                                <div className="relative group/tooltip">
                                    <button 
                                        onClick={() => setIsAddTimeModalOpen(true)}
                                        className="p-2 hover:text-primary hover:bg-muted/50 rounded-lg transition-all outline-none"
                                    >
                                        <Clock className="w-5 h-5" />
                                    </button>
                                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 bg-card border border-gray-100 rounded-lg shadow-xl text-[12px] font-bold text-slate-600 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-all scale-95 group-hover:scale-100 z-[100]">
                                        Add Time
                                        <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-white" />
                                    </div>
                                </div>
                                <div className="relative group/tooltip">
                                    <button 
                                        className="p-2 hover:text-primary hover:bg-muted/50 rounded-lg transition-all"
                                        onClick={() => setIsAddCostModalOpen(true)}
                                    >
                                        <IndianRupee className="w-5 h-5" />
                                    </button>
                                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 bg-card border border-gray-100 rounded-lg shadow-xl text-[12px] font-bold text-slate-600 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-all scale-95 group-hover:scale-100 z-[100]">
                                        Add Cost
                                        <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-white" />
                                    </div>
                                </div>

                                <div className="relative group/tooltip">
                                    <button 
                                        className="p-2 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-lg transition-all cursor-pointer"
                                        onClick={() => setIsRaiseRequestOpen(true)}
                                        title="Report Defect / Raise Maintenance Request"
                                    >
                                        <AlertTriangle className="w-5 h-5 text-amber-500" />
                                    </button>
                                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 bg-card border border-gray-100 rounded-lg shadow-xl text-[12px] font-bold text-slate-600 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-all scale-95 group-hover:scale-100 z-[100]">
                                        Raise Request
                                        <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-white" />
                                    </div>
                                </div>

                                <div className="relative group/tooltip">
                                    <button 
                                        className="p-2 hover:text-primary hover:bg-muted/50 rounded-lg transition-all"
                                        onClick={() => setIsAddPartModalOpen(true)}
                                    >
                                        <Package className="w-5 h-5" />
                                    </button>
                                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 bg-card border border-gray-100 rounded-lg shadow-xl text-[12px] font-bold text-slate-600 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-all scale-95 group-hover:scale-100 z-[100]">
                                        Add Part
                                        <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-white" />
                                    </div>
                                </div>
                                </>
                                )}

                                <div className="relative group/tooltip">
                                    <button 
                                        className={cn(
                                            "p-2 rounded-lg transition-all",
                                            order.isBookmarked ? "text-yellow-500 bg-yellow-50" : "hover:text-primary hover:bg-muted/50 text-slate-400"
                                        )}
                                        onClick={() => toggleBookmark.mutate({ id: order.id, isBookmarked: !order.isBookmarked })}
                                    >
                                        <Bookmark className={cn("w-5 h-5", order.isBookmarked && "fill-current")} />
                                    </button>
                                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 bg-card border border-gray-100 rounded-lg shadow-xl text-[12px] font-bold text-slate-600 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-all scale-95 group-hover:scale-100 z-[100]">
                                        {order.isBookmarked ? 'Remove Bookmark' : 'Bookmark Mission'}
                                        <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-white" />
                                    </div>
                                </div>

                                {isManagerOrAdmin && (
                                    <div className="relative group/tooltip">
                                        <button 
                                            onClick={() => setIsEditModalOpen(true)}
                                            className="p-2 hover:text-primary hover:bg-muted/50 rounded-lg transition-all"
                                            title="Edit Detail"
                                        >
                                            <Edit3 className="w-5 h-5" />
                                        </button>
                                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 bg-card border border-gray-100 rounded-lg shadow-xl text-[12px] font-bold text-slate-600 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-all scale-95 group-hover:scale-100 z-[100]">
                                            Edit Detail
                                            <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-white" />
                                        </div>
                                    </div>
                                )}

                                <div className="relative group/tooltip">
                                    <button 
                                        onClick={() => setIsLinkModalOpen(true)}
                                        className="p-2 hover:text-primary hover:bg-muted/50 text-slate-400 rounded-lg transition-all"
                                    >
                                        <Link className="w-5 h-5" />
                                    </button>
                                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 bg-card border border-gray-100 rounded-lg shadow-xl text-[12px] font-bold text-slate-600 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-all scale-95 group-hover:scale-100 z-[100]">
                                        Link Work Order
                                        <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-white" />
                                    </div>
                                </div>

                                <div className="relative" ref={moreMenuRef}>
                                    <button 
                                        onClick={() => setIsMoreMenuOpen(prev => !prev)}
                                        className={cn(
                                            "p-2 hover:text-primary hover:bg-muted/50 rounded-lg transition-all",
                                            isMoreMenuOpen ? "text-primary bg-muted/60" : "text-muted-foreground"
                                        )}
                                        title="More Actions"
                                    >
                                        <MoreHorizontal className="w-5 h-5" />
                                    </button>

                                    {/* Dropdown Menu matching Image 1 */}
                                    {isMoreMenuOpen && (
                                        <div className="absolute right-0 top-full mt-2 w-64 bg-card rounded-2xl shadow-2xl border border-border/80 py-2 z-[200] animate-in fade-in zoom-in-95 duration-150 ring-1 ring-black/5 divide-y divide-border/40">
                                            <div className="py-1">
                                                {/* 1. Print PDF */}
                                                <button
                                                    onClick={handlePrintPDF}
                                                    className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[14px] font-semibold text-foreground hover:bg-muted/60 transition-colors text-left"
                                                >
                                                    <div className="relative flex items-center justify-center">
                                                        <FileText className="w-5 h-5 text-foreground/80" />
                                                        <span className="absolute -bottom-1 -left-1 text-[7px] font-black uppercase tracking-tighter bg-slate-900 text-white dark:bg-white dark:text-black px-0.5 rounded-[2px] scale-75">PDF</span>
                                                    </div>
                                                    <span>Print PDF</span>
                                                </button>

                                                {/* 2. Custom Print PDF */}
                                                <button
                                                    onClick={handleCustomPrintPDF}
                                                    className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[14px] font-semibold text-foreground hover:bg-muted/60 transition-colors text-left"
                                                >
                                                    <SlidersHorizontal className="w-5 h-5 text-foreground/80" />
                                                    <span>Custom Print PDF</span>
                                                </button>

                                                {/* 3. Generate Invoice */}
                                                <button
                                                    onClick={handleGenerateInvoice}
                                                    disabled={generateInvoice.isPending}
                                                    className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[14px] font-semibold text-foreground hover:bg-muted/60 transition-colors text-left disabled:opacity-50"
                                                >
                                                    <Receipt className="w-5 h-5 text-foreground/80" />
                                                    <span>{generateInvoice.isPending ? 'Generating...' : 'Generate Invoice'}</span>
                                                </button>

                                                {/* 4. Copy Feedback Link */}
                                                <button
                                                    onClick={handleCopyFeedbackLink}
                                                    disabled={share.isPending}
                                                    className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[14px] font-semibold text-foreground hover:bg-muted/60 transition-colors text-left disabled:opacity-50"
                                                >
                                                    <Copy className="w-5 h-5 text-foreground/80" />
                                                    <span>Copy Feedback Link</span>
                                                </button>
                                            </div>

                                            {isManagerOrAdmin && (
                                                <div className="py-1">
                                                    {/* 5. Duplicate */}
                                                    <button
                                                        onClick={handleDuplicate}
                                                        disabled={duplicateWorkOrder.isPending}
                                                        className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[14px] font-semibold text-foreground hover:bg-muted/60 transition-colors text-left disabled:opacity-50"
                                                    >
                                                        <Files className="w-5 h-5 text-foreground/80" />
                                                        <span>{duplicateWorkOrder.isPending ? 'Duplicating...' : 'Duplicate'}</span>
                                                    </button>

                                                    {/* 6. Convert to Template */}
                                                    <button
                                                        onClick={handleConvertToTemplate}
                                                        disabled={convertToTemplate.isPending}
                                                        className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[14px] font-semibold text-foreground hover:bg-muted/60 transition-colors text-left disabled:opacity-50"
                                                    >
                                                        <FilePlus className="w-5 h-5 text-foreground/80" />
                                                        <span>{convertToTemplate.isPending ? 'Converting...' : 'Convert to Template'}</span>
                                                    </button>

                                                    {/* 7. Convert to PM */}
                                                    <button
                                                        onClick={handleConvertToPM}
                                                        disabled={convertToPM.isPending}
                                                        className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[14px] font-semibold text-foreground hover:bg-muted/60 transition-colors text-left disabled:opacity-50"
                                                    >
                                                        <Wrench className="w-5 h-5 text-foreground/80" />
                                                        <span>{convertToPM.isPending ? 'Converting...' : 'Convert to PM'}</span>
                                                    </button>

                                                    {/* 8. Archive or Restore */}
                                                    {isArchived ? (
                                                        <button
                                                            onClick={handleRestore}
                                                            disabled={restoreWorkOrder.isPending}
                                                            className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[14px] font-semibold text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 transition-colors text-left disabled:opacity-50"
                                                        >
                                                            <RotateCcw className="w-5 h-5 text-emerald-600" />
                                                            <span>{restoreWorkOrder.isPending ? 'Restoring...' : 'Restore to Active'}</span>
                                                        </button>
                                                    ) : (
                                                        <button
                                                            onClick={handleArchive}
                                                            disabled={archiveWorkOrder.isPending}
                                                            className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[14px] font-semibold text-foreground hover:bg-muted/60 transition-colors text-left disabled:opacity-50"
                                                        >
                                                            <Archive className="w-5 h-5 text-foreground/80" />
                                                            <span>{archiveWorkOrder.isPending ? 'Archiving...' : 'Archive'}</span>
                                                        </button>
                                                    )}
                                                </div>
                                            )}

                                            {isManagerOrAdmin && (
                                                <div className="py-1">
                                                    {/* 9. Delete (in red) */}
                                                    <button
                                                        onClick={handleDelete}
                                                        disabled={deleteWorkOrder.isPending}
                                                        className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[14px] font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50/70 dark:hover:bg-rose-950/20 transition-colors text-left disabled:opacity-50"
                                                    >
                                                        <Trash2 className="w-5 h-5 text-rose-600" />
                                                        <span>{deleteWorkOrder.isPending ? 'Deleting...' : 'Delete'}</span>
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {!isLocked && !isClosedOrCompleted && (
                        <>
                        <button 
                            onClick={async () => {
                                if (activeTimeLog) {
                                    setOptimisticTimerState({ startTime: activeTimeLog.startTime, isRunning: false });
                                    try {
                                        await pauseTimer.mutateAsync(displayOrder.id);
                                    } catch {
                                        setOptimisticTimerState(null);
                                    }
                                } else {
                                    if (isLotoRequiredForJob && !isLotoVerified) {
                                        toast.error('Safety Compliance (LOTO): Complete and tick all LOTO checklist steps before starting work.');
                                        setIsLOTOWizardOpen(true);
                                        return;
                                    }
                                    setOptimisticTimerState({ startTime: new Date(), isRunning: true });
                                    try {
                                        await startTimer.mutateAsync(displayOrder.id);
                                    } catch {
                                        setOptimisticTimerState(null);
                                    }
                                }
                            }}
                            disabled={startTimer.isPending || pauseTimer.isPending}
                            title="Records manpower time automatically."
                            className={cn(
                                "flex items-center gap-2 px-6 py-2.5 border rounded-xl text-[14px] font-black transition-all shadow-sm group",
                                activeTimeLog 
                                    ? "bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100" 
                                    : "bg-card border-border text-primary hover:bg-muted/50"
                            )}
                        >
                            <Clock className={cn("w-4 h-4", activeTimeLog ? "text-rose-500 animate-spin" : "text-primary")} style={{ animationDuration: activeTimeLog ? '8s' : undefined }} />
                            {activeTimeLog ? `Stop Work (${elapsedTime})` : 'Start Work'}
                        </button>

                        {displayOrder.status !== 'COMPLETED' && displayOrder.status !== 'CANCELLED' && (
                            <button
                                type="button"
                                onClick={() => handleStatusUpdate('COMPLETED')}
                                disabled={updateStatus.isPending}
                                className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[14px] font-bold transition-all shadow-sm active:scale-95 disabled:opacity-50 cursor-pointer"
                            >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Complete Job</span>
                            </button>
                        )}
                        </>
                        )}
                    </div>
                    </div>

                    {/* Tabs Navigation */}
                    <div className="px-8 border-b border-gray-50 flex items-center gap-8 bg-card sticky top-[84px] z-[40] overflow-x-auto scrollbar-hide">
                        {WORK_ORDER_TABS.map(tab => (
                            <button
                                key={tab}
                                onClick={() => setActiveTab(tab)}
                                className={cn(
                                    "pb-5 pt-5 text-[14px] font-black transition-all relative whitespace-nowrap uppercase tracking-widest",
                                    activeTab === tab ? "text-primary" : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                {tab}
                                {activeTab === tab && (
                                    <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-primary rounded-full shadow-lg shadow-primary/20" />
                                )}
                            </button>
                        ))}
                    </div>

                    {/* Mission Metrics Summary */}
                    <div className="px-8 py-7 border-b border-gray-50 flex flex-wrap items-center justify-between bg-card gap-4">
                        <div className="flex flex-wrap items-center gap-6 md:gap-14">
                            <div className="space-y-1">
                                <p className="text-[12px] font-black text-muted-foreground uppercase tracking-widest">Spares Used</p>
                                <p className="text-[18px] font-black text-slate-950">{order.partsUsed?.length || 0}</p>
                            </div>
                            <div className="w-px h-10 bg-muted" />
                            <div className="space-y-1">
                                <p className="text-[12px] font-black text-muted-foreground uppercase tracking-widest">Manpower Hours</p>
                                <p className="text-[18px] font-black text-slate-950">
                                    {formatManpowerHours(totalLoggedHours)}
                                </p>
                            </div>
                            <div className="w-px h-10 bg-muted" />
                            <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                    <p className="text-[12px] font-black text-slate-400 uppercase tracking-widest">Total Cost</p>
                                    <Info className="w-4 h-4 text-blue-400" />
                                </div>
                                <p className="text-[18px] font-black text-slate-950">
                                    {(() => {
                                        const total = (
                                            (order.partsUsed?.reduce((acc: number, p: any) => acc + Number(p.totalCost || 0), 0) || 0) +
                                            applicableLaborCost +
                                            ((order as any).expenses?.reduce((acc: number, e: any) => acc + Number(e.amount || 0), 0) || 0)
                                        );
                                        return total === 0 ? '₹0' : `₹${total.toFixed(2)}`;
                                    })()}
                                </p>
                            </div>
                        </div>

                        {!isLocked && (
                        <label className="cursor-pointer group">
                            <input 
                                type="file" 
                                className="hidden" 
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                        uploadFile.mutate({ id: displayOrder.id, file });
                                    }
                                }}
                            />
                            <div className="w-16 h-16 border-2 border-dashed border-border rounded-[22px] flex items-center justify-center text-slate-300 hover:border-primary hover:text-primary hover:bg-blue-50 transition-all shadow-sm">
                                 <ImageIcon className="w-7 h-7 group-hover:scale-110 transition-transform" />
                            </div>
                        </label>
                        )}
                    </div>


                    <div className="p-8">
                        {activeTab === 'Overview' && (
                            <div className="bg-card rounded-3xl animate-in fade-in zoom-in duration-500">
                                {/* LOTO Safety Banner */}
                                {isLotoRequiredForJob && !isLotoVerified && (
                                    <div className="mb-8 p-6 rounded-3xl bg-gradient-to-r from-red-500/10 via-amber-500/10 to-transparent border-2 border-red-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-sm">
                                        <div className="flex items-center gap-5">
                                            <div className="w-14 h-14 rounded-2xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-xl shadow-red-600/30">
                                                <ShieldAlert className="w-8 h-8" />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2.5">
                                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-red-600 text-white shadow-sm">
                                                        OSHA 1910.147
                                                    </span>
                                                    <h4 className="text-[18px] font-black italic uppercase tracking-tight text-foreground">
                                                        LOTO Safety Protocol Required
                                                    </h4>
                                                </div>
                                                <p className="text-[13px] font-medium text-muted-foreground mt-1 max-w-xl">
                                                    Hazardous energy sources must be physically locked out, tagged, and tested for zero energy before beginning work on this asset.
                                                </p>
                                            </div>
                                        </div>
                                        {!isLocked && !isClosedOrCompleted && (
                                        <button
                                            type="button"
                                            onClick={() => setIsLOTOWizardOpen(true)}
                                            className="px-6 py-3.5 bg-red-600 hover:bg-red-700 text-white rounded-2xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2.5 shadow-xl shadow-red-600/30 active:scale-95 shrink-0"
                                        >
                                            <Lock className="w-4 h-4" />
                                            Perform LOTO Audit
                                        </button>
                                        )}
                                    </div>
                                )}

                                {isLotoRequiredForJob && isLotoVerified && (
                                    <div className="mb-8 p-6 rounded-3xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-transparent border-2 border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-sm">
                                        <div className="flex items-center gap-5">
                                            <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xl shadow-emerald-600/30">
                                                <ShieldCheck className="w-8 h-8" />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2.5">
                                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-emerald-600 text-white shadow-sm">
                                                        Isolation Certified
                                                    </span>
                                                    <h4 className="text-[18px] font-black italic uppercase tracking-tight text-foreground">
                                                        LOTO Safety Audit Verified
                                                    </h4>
                                                </div>
                                                <p className="text-[13px] font-medium text-muted-foreground mt-1 max-w-xl">
                                                    Locks & tags applied, zero energy verified{displayOrder.lotoAudit?.lockedBy?.user?.name ? ` by ${displayOrder.lotoAudit.lockedBy.user.name}` : ''}{displayOrder.lotoAudit?.lockedAt || displayOrder.lotoAudit?.createdAt ? ` on ${new Date(displayOrder.lotoAudit?.lockedAt || displayOrder.lotoAudit?.createdAt).toLocaleString()}` : ''}.
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setIsLOTOWizardOpen(true)}
                                            className="px-5 py-3 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 rounded-2xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shrink-0"
                                        >
                                            <CheckCircle2 className="w-4 h-4" />
                                            Review Audit Sign-off
                                        </button>
                                    </div>
                                )}

                                {/* Required Special Tools Card */}
                                <div className="mb-6 p-5 rounded-2xl bg-muted/20 border border-border">
                                    <SpecialToolsDropdown
                                        tools={specialTools}
                                        disabled={isLocked}
                                        selectedToolIds={
                                            Array.isArray((displayOrder as any).customFields?.requiredToolIds)
                                                ? (displayOrder as any).customFields.requiredToolIds
                                                : []
                                        }
                                        onChange={async (nextIds) => {
                                            try {
                                                await api.patch(`/work-orders/${displayOrder.id}`, {
                                                    customFields: {
                                                        ...((displayOrder as any).customFields || {}),
                                                        requiredToolIds: nextIds,
                                                        requiredTools: specialTools.filter(t => nextIds.includes(t.id)),
                                                    },
                                                });
                                                queryClient.invalidateQueries({ queryKey: ['work-order', displayOrder.id] });
                                                queryClient.invalidateQueries({ queryKey: ['work-orders'] });
                                                toast.success('Required special tools updated');
                                            } catch {
                                                toast.error('Failed to update required tools');
                                            }
                                        }}
                                        linkedToolIds={(displayOrder as any).asset?.specifications?.linkedToolIds || []}
                                        label="Required Special Tools"
                                        placeholder="Search & tick required special tools for this job..."
                                    />
                                </div>

                                <div className="space-y-8">
                                    {displayOrder.description && (
                                        <div className="space-y-4">
                                            <h3 className="text-[17px] font-[900] text-slate-800 tracking-tight uppercase italic underline decoration-blue-500/30 underline-offset-8 decoration-4">Mission Intelligence</h3>
                                            <p className="text-[15px] text-muted-foreground leading-relaxed max-w-2xl font-medium">
                                                {displayOrder.description}
                                            </p>
                                            <div className="h-px bg-muted w-full pt-4" />
                                        </div>
                                    )}

                                    {/* Details Grid */}
                                    <div className="space-y-7">
                                        <div className="grid grid-cols-1 md:grid-cols-[200px,1fr] gap-1 md:gap-0 items-center">
                                            <span className="text-[15px] font-bold text-muted-foreground">Asset</span>
                                            <div className="flex items-center justify-between">
                                                <button className="text-[15px] font-extrabold text-primary hover:underline text-left">
                                                    {(order.asset as any)?.name || order.assetName || 'No Asset Assigned'}
                                                </button>
                                                <select className="px-5 py-2 border border-gray-100 rounded-xl text-[13px] font-black uppercase tracking-widest text-emerald-600 bg-card outline-none cursor-pointer hover:border-blue-100 transition-all">
                                                    <option>{(order.asset as any)?.status || 'Operation'}</option>
                                                    <option>Down</option>
                                                    <option>Limited</option>
                                                </select>
                                            </div>
                                        </div>

                                        {((order as any).request?.id || (order as any).requestId) && (
                                            <div className="grid grid-cols-1 md:grid-cols-[200px,1fr] gap-1 md:gap-0 items-center">
                                                <span className="text-[15px] font-bold text-muted-foreground">Originated From</span>
                                                <div className="flex items-center gap-3 flex-wrap">
                                                    <span className="px-3 py-1 bg-primary/10 border border-primary/20 rounded-xl text-[13px] font-black text-primary/90 uppercase tracking-widest italic shadow-sm">
                                                        Request {formatRequestCode((order as any).request, (order as any).requestId)}
                                                    </span>
                                                    {((order as any).request?.guestName || (order as any).request?.requester?.user?.name) && (
                                                        <span className="text-[13px] font-medium text-slate-600">
                                                            by {((order as any).request?.guestName || (order as any).request?.requester?.user?.name)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        <div className="grid grid-cols-1 md:grid-cols-[200px,1fr] gap-1 md:gap-0 items-center">
                                            <span className="text-[15px] font-bold text-muted-foreground">Priority</span>
                                            <div className="relative group w-fit">
                                                <div className="flex items-center gap-3 px-4 py-1.5 rounded-lg bg-muted/50 border border-slate-100 transition-all cursor-pointer hover:border-blue-200">
                                                    <span className="text-[13px] font-black text-foreground/90 uppercase tracking-widest">{order.priority || 'MEDIUM'}</span>
                                                    <ChevronDown className="w-4 h-4 text-slate-400 opacity-40 group-hover:opacity-100 transition-opacity" />
                                                </div>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-[200px,1fr] gap-1 md:gap-0 items-start">
                                            <span className="text-[15px] font-bold text-muted-foreground mt-2">Closeout Notes</span>
                                            <div className="relative group">
                                                {!isEditingCloseoutNotes ? (
                                                    <div className="flex items-center justify-between min-h-[44px]">
                                                        <span className="text-[15px] font-bold text-foreground/90 opacity-60 italic py-2">
                                                            {order.resolutionNotes || 'No notes archived for this mission.'}
                                                        </span>
                                                        <button 
                                                            onClick={() => {
                                                                setIsEditingCloseoutNotes(true);
                                                                setCloseoutNotesValue(order.resolutionNotes || '');
                                                            }}
                                                            className="p-2.5 hover:bg-blue-50 rounded-2xl text-primary hover:text-primary transition-all ml-4 shadow-sm bg-card border border-blue-50"
                                                        >
                                                            <Edit3 className="w-5 h-5" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <div className="space-y-4 animate-in fade-in zoom-in-95 duration-200">
                                                            <div className="relative flex items-start gap-3">
                                                                <textarea 
                                                                    autoFocus
                                                                    value={closeoutNotesValue}
                                                                    onChange={(e) => setCloseoutNotesValue(e.target.value)}
                                                                    className="w-full min-h-[120px] p-4 bg-card border-2 border-primary/80 rounded-2xl text-[15px] font-bold text-slate-800 outline-none shadow-[0_0_0_4px_rgba(59,130,246,0.1)] transition-all resize-none"
                                                                    placeholder="Transmit mission reconciliation intelligence..."
                                                                />
                                                                <button 
                                                                    disabled={updateStatus.isPending}
                                                                    onClick={() => {
                                                                        if (isLotoRequiredForJob && !isLotoVerified) {
                                                                            toast.error('Safety Compliance (LOTO): All LOTO checklist steps must be ticked before completing.');
                                                                            setIsLOTOWizardOpen(true);
                                                                            return;
                                                                        }
                                                                        if ((displayOrder as any).signatureRequired && !(displayOrder as any).signatureUrl) {
                                                                            setIsEditingCloseoutNotes(false);
                                                                            setIsCompletionWizardOpen(true);
                                                                            return;
                                                                        }
                                                                        updateStatus.mutate({ id: order.id, status: 'COMPLETED', resolutionNotes: closeoutNotesValue });
                                                                        setIsEditingCloseoutNotes(false);
                                                                    }}
                                                                    className="w-10 h-10 bg-card border border-emerald-100 rounded-xl flex items-center justify-center text-emerald-600 hover:bg-emerald-50 transition-all shadow-sm active:scale-95 disabled:opacity-50"
                                                                >
                                                                    <Check className="w-5 h-5 text-emerald-600" />
                                                                </button>
                                                                <button 
                                                                    onClick={() => setIsEditingCloseoutNotes(false)}
                                                                    className="w-10 h-10 bg-card border border-slate-100 rounded-xl flex items-center justify-center text-slate-400 hover:bg-muted/50 transition-all shadow-sm active:scale-95"
                                                                >
                                                                    <RotateCcw className="w-5 h-5" />
                                                                </button>
                                                            </div>
                                                        </div>
                                                        <div className="flex justify-end">
                                                            <button className="flex items-center gap-2 px-6 py-2.5 bg-primary text-white rounded-xl text-[13px] font-black uppercase tracking-widest italic hover:scale-105 transition-all shadow-lg shadow-primary/20">
                                                                Auto-generate summary
                                                            </button>
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {(order as any).signatureUrl && (
                                            <div className="grid grid-cols-1 md:grid-cols-[200px,1fr] gap-1 md:gap-0 items-start">
                                                <span className="text-[15px] font-bold text-muted-foreground mt-2">Technician Sign-off</span>
                                                <div className="p-4 bg-muted/50 rounded-2xl border border-border inline-block w-fit">
                                                    <img src={(order as any).signatureUrl} alt="Technician Signature" className="max-h-24 object-contain rounded-lg bg-slate-900 p-2 border border-slate-800 shadow-sm" />
                                                    <div className="flex items-center gap-2 mt-2">
                                                        <CircleCheck className="w-3.5 h-3.5 text-emerald-500" />
                                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">Verified Digital Signature</p>
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        <div className="grid grid-cols-1 md:grid-cols-[200px,1fr] gap-1 md:gap-0 items-center">
                                            <span className="text-[15px] font-bold text-slate-400">Created</span>
                                            <p className="text-[15px] font-bold text-foreground/90">
                                                <span className="font-black opacity-40">
                                                    {order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''} 
                                                    {order.createdAt ? new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                                                </span> by <button className="text-primary font-extrabold hover:underline italic">{(order as any).creator?.name || 'System Agent'}</button>
                                            </p>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-[200px,1fr] gap-1 md:gap-0 items-center">
                                            <span className="text-[15px] font-bold text-slate-400">Last Updated</span>
                                            <p className="text-[15px] font-bold text-foreground/90">
                                                <span className="font-black opacity-40">
                                                    {order.updatedAt ? new Date(order.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''} 
                                                    {order.updatedAt ? new Date(order.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                                                </span>
                                            </p>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-[200px,1fr] gap-1 md:gap-0 items-start">
                                            <span className="text-[15px] font-bold text-slate-400 mt-0.5">Due Date</span>
                                            <div className="flex flex-col gap-1.5">
                                                <div className="flex items-center gap-3">
                                                    <p className="text-[15px] font-bold text-foreground/90">
                                                        {order.dueDate ? (
                                                            <span className="font-black opacity-80">
                                                                {new Date(order.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}{' '}
                                                                {new Date(order.dueDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                            </span>
                                                        ) : (
                                                            <span className="italic text-slate-300">No Deadline Established</span>
                                                        )}
                                                    </p>
                                                    {isManagerOrAdmin && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setIsRescheduleModalOpen(true)}
                                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-lg bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 transition-colors shadow-2xs"
                                                            title="Change Due Date (Admin Only)"
                                                        >
                                                            <CalendarClock className="w-3.5 h-3.5" />
                                                            Reschedule
                                                        </button>
                                                    )}
                                                </div>

                                                {(() => {
                                                    const orig = (order.customFields as any)?.originalDueDate;
                                                    if (orig && order.dueDate && Math.abs(new Date(orig).getTime() - new Date(order.dueDate).getTime()) > 60000) {
                                                        return (
                                                            <div className="flex flex-col gap-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-500/10 border border-amber-300/40 rounded-lg px-2.5 py-1.5 w-fit mt-0.5">
                                                                <div className="flex items-center gap-1.5">
                                                                    <span className="font-black uppercase tracking-wider text-[10px]">Promised Target:</span>
                                                                    <span>{new Date(orig).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} {new Date(orig).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                                </div>
                                                                {(order.customFields as any)?.dueDateChangeReason && (
                                                                    <div className="text-[11px] text-muted-foreground font-medium">
                                                                        Audit Reason: <span className="font-semibold text-foreground">{(order.customFields as any).dueDateChangeReason}</span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    }
                                                    return null;
                                                })()}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-[200px,1fr] gap-1 md:gap-0 items-center">
                                            <span className="text-[15px] font-bold text-slate-400">Primary Assignee</span>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <button className="text-[15px] font-black uppercase tracking-tight text-primary hover:underline w-fit italic">
                                                    {(order.assignedTo as any)?.user?.name || 'Mission Pending Assignment'}
                                                </button>
                                                {(() => {
                                                    if (!(order.assignedTo as any)?.shift) return null;
                                                    const shiftInfo = getTechnicianShiftStatus(order.assignedTo, order.dueDate);
                                                    if (!shiftInfo.isOnShift) {
                                                        return (
                                                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-800 border border-amber-300 shadow-2xs">
                                                                <Clock className="w-3 h-3 text-amber-600" />
                                                                <span>Call-Out Dispatch ({shiftInfo.shiftName} • {shiftInfo.shiftTime})</span>
                                                            </span>
                                                        );
                                                    }
                                                    return (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                                            <span>On Duty ({shiftInfo.shiftName} • {shiftInfo.shiftTime})</span>
                                                        </span>
                                                    );
                                                })()}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Mission Tasks section */}
                                    <div className="pt-10 space-y-6">
                                        <div className="flex items-center justify-between">
                                            <h3 className="text-[18px] font-black italic uppercase tracking-tight text-slate-800">Mission Tasks</h3>
                                            <span className="px-3 py-1 bg-blue-50 text-primary rounded-full text-[11px] font-black uppercase tracking-widest border border-blue-100">
                                                {order.tasks?.length || 0} Protocols
                                            </span>
                                        </div>

                                        <div className="space-y-4">
                                            {(order.tasks || []).map((task: any, idx: number) => (
                                                <div key={`task-view-${idx}`} className={cn(
                                                    "p-6 rounded-[24px] border transition-all flex items-center justify-between group",
                                                    task.status === 'COMPLETED' ? "bg-emerald-50/30 border-emerald-100" : "bg-muted/50 border-slate-100 hover:border-blue-100"
                                                )}>
                                                    <div className="flex items-center gap-4">
                                                        <div className={cn(
                                                            "w-10 h-10 rounded-xl flex items-center justify-center transition-all",
                                                            task.status === 'COMPLETED' ? "bg-emerald-500 text-white shadow-lg shadow-emerald-200" : "bg-card border border-border text-slate-300"
                                                        )}>
                                                            {task.status === 'COMPLETED' ? <CircleCheck className="w-5 h-5" /> : <div className="w-5 h-5 rounded-md border-2 border-border" />}
                                                        </div>
                                                        <div>
                                                            <p className={cn("text-[15px] font-bold italic transition-all", task.status === 'COMPLETED' ? "text-emerald-700 line-through opacity-50" : "text-foreground/90 uppercase tracking-tight")}>
                                                                {task.text}
                                                            </p>
                                                            <div className="flex items-center gap-2 mt-0.5">
                                                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{task.type || 'Inspection'}</span>
                                                                {task.isRequired && <span className="text-[8px] px-1.5 py-0.5 bg-red-50 text-red-500 rounded font-black uppercase tracking-widest border border-red-100">Required</span>}
                                                            </div>
                                                            {/* Requirement Indicators */}
                                                            <div className="flex items-center gap-1.5 mt-2">
                                                                {task.requirements?.notes && <div className="p-1 bg-blue-50 text-primary rounded-md border border-blue-100" title="Notes Required"><Type className="w-3 h-3" /></div>}
                                                                {task.requirements?.photo && <div className="p-1 bg-blue-50 text-primary rounded-md border border-blue-100" title="Photo Required"><ImageIcon className="w-3 h-3" /></div>}
                                                                {task.requirements?.url && <div className="p-1 bg-blue-50 text-primary rounded-md border border-blue-100" title="Link Required"><Link className="w-3 h-3" /></div>}
                                                                {task.requirements?.reading && <div className="p-1 bg-blue-50 text-primary rounded-md border border-blue-100" title="Reading Required"><Gauge className="w-3 h-3" /></div>}
                                                                {task.requirements?.signature && <div className="p-1 bg-blue-50 text-primary rounded-md border border-blue-100" title="Signature Required"><FileSignature className="w-3 h-3" /></div>}
                                                                {task.requirements?.barcode && <div className="p-1 bg-blue-50 text-primary rounded-md border border-blue-100" title="Barcode Required"><Barcode className="w-3 h-3" /></div>}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                            {(!order.tasks || order.tasks.length === 0) && (
                                                <div className="p-10 border-2 border-dashed border-slate-100 rounded-[32px] text-center">
                                                    <p className="text-[13px] font-bold text-slate-400 italic uppercase tracking-widest opacity-60">No protocols currently active for this mission.</p>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Parts Consumed Section */}
                                    {order.partsUsed && order.partsUsed.length > 0 && (
                                        <div className="pt-10 space-y-6">
                                            <div className="flex items-center justify-between">
                                                <h3 className="text-[18px] font-black italic uppercase tracking-tight text-slate-800">Parts Consumed</h3>
                                                <span className="px-3 py-1 bg-blue-50 text-primary rounded-full text-[11px] font-black uppercase tracking-widest border border-blue-100">
                                                    {order.partsUsed.length} Line Item{order.partsUsed.length !== 1 ? 's' : ''}
                                                </span>
                                            </div>

                                            <div className="w-full border border-border rounded-2xl bg-card shadow-sm overflow-hidden">
                                                <table className="w-full text-left border-collapse">
                                                    <thead>
                                                        <tr className="border-b border-slate-100 bg-slate-50/20">
                                                            <th className="px-6 py-4 text-[14px] font-extrabold text-slate-800">Name</th>
                                                            <th className="px-6 py-4 text-[14px] font-extrabold text-slate-800">Status</th>
                                                            <th className="px-6 py-4 text-[14px] font-extrabold text-slate-800">Cost</th>
                                                            <th className="px-6 py-4 text-[14px] font-extrabold text-slate-800">Quantity</th>
                                                            <th className="px-6 py-4 text-[14px] font-extrabold text-slate-800">Total Cost</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100">
                                                        {(order.partsUsed || []).map((part: any) => {
                                                            const unitCost = Number(part.unitCost || 0);
                                                            const qty = Number(part.quantity || 0);
                                                            const totalCost = Number(part.totalCost || unitCost * qty);
                                                            const locationName = part.part?.location?.name || 'No Location';
                                                            const rawStatus = part.part?.status || (part.part?.quantity > (part.part?.minQuantity || 5) ? 'In stock' : 'Non-stock');

                                                            return (
                                                                <tr 
                                                                    key={part.id} 
                                                                    onClick={() => setSelectedPartForInspector(part.part)}
                                                                    className="hover:bg-slate-50/20 transition-all cursor-pointer group/row"
                                                                >
                                                                    <td className="px-6 py-5">
                                                                        <div className="flex flex-col">
                                                                            <span 
                                                                                className="text-[15px] font-bold text-primary group-hover/row:underline text-left w-fit"
                                                                            >
                                                                                {part.part?.name || 'Unknown Part'}
                                                                            </span>
                                                                            <span className="text-[12px] text-slate-400 font-bold mt-1">
                                                                                {locationName}
                                                                            </span>
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-6 py-5">
                                                                        <span className="inline-flex items-center px-3 py-1 rounded-md text-[13px] font-bold bg-slate-100/70 text-slate-600">
                                                                            {rawStatus}
                                                                        </span>
                                                                    </td>
                                                                    <td className="px-6 py-5 text-[15px] font-bold text-foreground/90">
                                                                        {currencySymbol}{unitCost.toFixed(2)}
                                                                    </td>
                                                                    <td className="px-6 py-5 text-[15px] font-bold text-foreground/90">
                                                                        {qty}
                                                                    </td>
                                                                    <td className="px-6 py-5 text-[15px] font-bold text-foreground/90">
                                                                        {currencySymbol}{totalCost.toFixed(2)}
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>

                                            <div className="flex justify-end items-center gap-3 pr-6 pt-2">
                                                <span className="text-[18px] font-black text-slate-800">Total:</span>
                                                <span className="text-[18px] font-black text-foreground">
                                                    {currencySymbol}{order.partsUsed.reduce((acc: number, part: any) => {
                                                        const unitCost = Number(part.unitCost || 0);
                                                        const qty = Number(part.quantity || 0);
                                                        const totalCost = Number(part.totalCost || unitCost * qty);
                                                        return acc + totalCost;
                                                    }, 0).toFixed(2)}
                                                </span>
                                            </div>
                                        </div>
                                    )}

                                    {/* Documentation Section */}
                                    <div className="pt-10 space-y-6 pb-20">
                                        <h3 className="text-[18px] font-black italic uppercase tracking-tight text-slate-800">Documentation & Reference</h3>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <div className="p-6 rounded-[24px] bg-muted/50 border border-slate-100 space-y-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-primary">
                                                        <FileText className="w-4 h-4" />
                                                    </div>
                                                    <span className="text-[13px] font-black uppercase tracking-widest text-foreground/90">Reference Media</span>
                                                </div>
                                                <div className="flex gap-3 overflow-x-auto pb-2 custom-scrollbar">
                                                    {(order.files || []).map((file: any) => (
                                                        <a 
                                                            key={file.id} 
                                                            href={(() => {
    let url = file.url || '';
    if (url.startsWith('/files/') && !url.startsWith('/files/serve/')) {
        url = url.replace('/files/', '/files/serve/');
    }
    const token = localStorage.getItem('token') || '';
    return url.startsWith('http') ? url : `${api.defaults.baseURL}${url}?token=${token}`;
})()} 
                                                            target="_blank" 
                                                            rel="noreferrer"
                                                            title={file.filename}
                                                            className="w-16 h-16 rounded-xl bg-card border border-border flex-shrink-0 overflow-hidden hover:border-primary/80 hover:scale-105 transition-all flex items-center justify-center relative group/media shadow-sm"
                                                        >
                                                            {file.mimeType?.startsWith('image/') ? (
                                                                <img src={(() => {
    let url = file.url || '';
    if (url.startsWith('/files/') && !url.startsWith('/files/serve/')) {
        url = url.replace('/files/', '/files/serve/');
    }
    const token = localStorage.getItem('token') || '';
    return url.startsWith('http') ? url : `${api.defaults.baseURL}${url}?token=${token}`;
})()} alt={file.filename} className="w-full h-full object-cover" />
                                                            ) : (
                                                                <div className="flex flex-col items-center justify-center text-primary p-1">
                                                                    <FileText className="w-6 h-6" />
                                                                    <span className="text-[7px] font-black uppercase truncate max-w-[56px] text-muted-foreground mt-0.5">{file.filename}</span>
                                                                </div>
                                                            )}
                                                        </a>
                                                    ))}
                                                    {(!order.files || order.files.length === 0) && <div className="text-[11px] font-bold text-slate-400 italic">No media transmitted.</div>}
                                                </div>
                                            </div>

                                            <div className="p-6 rounded-[24px] bg-muted/50 border border-slate-100 space-y-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-500">
                                                        <IndianRupee className="w-4 h-4" />
                                                    </div>
                                                    <span className="text-[13px] font-black uppercase tracking-widest text-foreground/90">Procurement</span>
                                                </div>
                                                <p className="text-[14px] font-bold text-slate-600">
                                                    {order.purchaseOrderId ? `Linked PO Ref: ${order.purchaseOrderId}` : 'No PO Link Reconciliation Required'}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {(activeTab === 'Checklist' || activeTab === 'Tasks') && (
                            <div className="animate-in slide-in-from-bottom-4 duration-500">
                                <fieldset disabled={isLocked} className={cn(isLocked && "opacity-75 pointer-events-none select-none")}>
                                    <ChecklistRenderer workOrder={order} />
                                </fieldset>
                            </div>
                        )}

                        {(activeTab === 'Manpower' || activeTab === 'Labor') && (
                            <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-500">
                                <div className="flex flex-wrap justify-between items-center gap-4 pr-2">
                                    <div className="flex items-center gap-3">
                                        <span className="text-[13px] font-bold text-slate-500">Total Manpower Hours:</span>
                                        <span className="text-[16px] font-black text-slate-900 bg-slate-100 px-3 py-1 rounded-lg">
                                            {formatManpowerHours(totalLoggedHours)}
                                        </span>
                                        <span className="text-[13px] font-bold text-slate-500 ml-2">Total Manpower Cost:</span>
                                        <span className="text-[16px] font-black text-emerald-600 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-100">
                                            ₹{applicableLaborCost.toFixed(2)}
                                        </span>
                                    </div>
                                    {!isLocked && (
                                    <button 
                                        className="flex items-center gap-2 px-5 py-2.5 border border-border bg-card text-slate-800 rounded-xl text-[14px] font-bold hover:bg-muted/50 transition-all shadow-sm active:scale-95"
                                        onClick={() => setIsAddTimeModalOpen(true)}
                                    >
                                        <Clock className="w-5 h-5 text-slate-800" />
                                        Add Manpower Time
                                    </button>
                                    )}
                                </div>

                                <div className="w-full border border-slate-100 rounded-2xl bg-card shadow-sm overflow-x-auto custom-scrollbar">
                                    <table className="w-full text-left border-collapse min-w-[1000px]">
                                        <thead>
                                            <tr className="border-b border-slate-100 bg-transparent">
                                                <th className="px-6 py-4 text-[13px] font-black text-slate-600 uppercase tracking-wider">Manpower / Technician</th>
                                                <th className="px-6 py-4 text-[13px] font-black text-slate-600 uppercase tracking-wider">Start Date</th>
                                                <th className="px-6 py-4 text-[13px] font-black text-slate-600 uppercase tracking-wider">Duration</th>
                                                <th className="px-6 py-4 text-[13px] font-black text-slate-600 uppercase tracking-wider">Hourly Rate</th>
                                                <th className="px-6 py-4 text-[13px] font-black text-slate-600 uppercase tracking-wider">Cost</th>
                                                <th className="px-6 py-4 text-[13px] font-black text-slate-600 uppercase tracking-wider">Category</th>
                                                <th className="px-6 py-4 text-[13px] font-black text-slate-600 uppercase tracking-wider">Date Created</th>
                                                <th className="px-6 py-4 text-[13px] font-black text-slate-600 uppercase tracking-wider">Created By</th>
                                                <th className="px-6 py-4 text-[13px] font-black text-slate-600 uppercase tracking-wider">Record Type</th>
                                                <th className="px-6 py-4 text-[13px] font-black text-slate-600 uppercase tracking-wider">Add to Total Cost</th>
                                                <th className="px-6 py-4 text-[13px] font-black text-slate-600 uppercase tracking-wider">Add to Total Time</th>
                                                <th className="px-6 py-4 text-[13px] font-black text-slate-600 uppercase tracking-wider"></th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {(order.timeLogs || []).map((log: any) => {
                                                const workerName = log.user?.user?.name || 'Technician';
                                                const initial = workerName.charAt(0).toUpperCase();
                                                const recordType = log.description === 'Automated Log (Clock-In)' ? 'Timer' : 'Manual';
                                                
                                                // Formatting rates and costs
                                                const rateVal = Number(log.hourlyRate || 0);
                                                const costVal = Number(log.totalCost || 0);
                                                const rateStr = rateVal > 0 ? `${currencySymbol}${rateVal.toFixed(2)}` : 'N/A';
                                                const costStr = costVal > 0 ? `${currencySymbol}${costVal.toFixed(2)}` : 'N/A';
                                                
                                                // Format duration (hours and minutes; seconds not useful)
                                                const durationStr = formatManpowerHours(Number(log.hoursLogged || 0));
                                                
                                                // Category display (e.g. "Other T..." for "Other Time")
                                                const categoryRaw = log.category || 'N/A';
                                                const categoryStr = categoryRaw.length > 7 ? categoryRaw.substring(0, 7) + '...' : categoryRaw;

                                                return (
                                                    <tr key={log.id} className="hover:bg-transparent transition-colors">
                                                        {/* Worker */}
                                                        <td className="px-6 py-4 whitespace-nowrap">
                                                            <div className="flex items-center gap-3">
                                                                <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-[13px] font-black text-foreground/90 uppercase">
                                                                    {initial}
                                                                </div>
                                                                <span className="text-[14px] font-bold text-slate-800">{workerName}</span>
                                                            </div>
                                                        </td>
                                                        {/* Start Date */}
                                                        <td className="px-6 py-4 whitespace-nowrap text-[14px] font-medium text-slate-600">
                                                            {log.startTime ? formatDateTime(log.startTime) : 'N/A'}
                                                        </td>
                                                        {/* Duration */}
                                                        <td className="px-6 py-4 whitespace-nowrap text-[14px] font-medium text-slate-600">
                                                            {durationStr}
                                                        </td>
                                                        {/* Hourly Rate */}
                                                        <td className="px-6 py-4 whitespace-nowrap text-[14px] font-medium text-slate-600">
                                                            {rateStr}
                                                        </td>
                                                        {/* Cost */}
                                                        <td className="px-6 py-4 whitespace-nowrap text-[14px] font-medium text-slate-600">
                                                            {costStr}
                                                        </td>
                                                        {/* Category */}
                                                        <td className="px-6 py-4 whitespace-nowrap text-[14px] font-medium text-slate-600" title={categoryRaw}>
                                                            {categoryStr}
                                                        </td>
                                                        {/* Date Created */}
                                                        <td className="px-6 py-4 whitespace-nowrap text-[14px] font-medium text-slate-600">
                                                            {log.createdAt ? formatDateTime(log.createdAt) : 'N/A'}
                                                        </td>
                                                        {/* Created By */}
                                                        <td className="px-6 py-4 whitespace-nowrap">
                                                            <div className="flex items-center gap-3">
                                                                <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-[13px] font-black text-foreground/90 uppercase">
                                                                    {initial}
                                                                </div>
                                                                <span className="text-[14px] font-bold text-slate-800">{workerName}</span>
                                                            </div>
                                                        </td>
                                                        {/* Record Type */}
                                                        <td className="px-6 py-4 whitespace-nowrap text-[14px] font-medium text-slate-600">
                                                            {recordType}
                                                        </td>
                                                        {/* Add to Total Cost */}
                                                        <td className="px-6 py-4 whitespace-nowrap text-[14px] font-medium">
                                                            {rateVal > 0 ? (
                                                                <span className="text-emerald-600 font-bold">Yes</span>
                                                            ) : (
                                                                <span className="text-slate-400 font-bold" title="Labor rate not defined">No</span>
                                                            )}
                                                        </td>
                                                        {/* Add to Total Time */}
                                                        <td className="px-6 py-4 whitespace-nowrap text-[14px] font-medium">
                                                            <span className="text-emerald-600 font-bold">Yes</span>
                                                        </td>
                                                        {/* Actions */}
                                                        <td className="px-6 py-4 whitespace-nowrap text-right">
                                                            <div className="flex items-center justify-end gap-3">
                                                                <button 
                                                                    onClick={() => {
                                                                        navigator.clipboard.writeText(`${workerName} - ${durationStr} - ${categoryRaw}`);
                                                                        toast.success('Log details copied to clipboard');
                                                                    }}
                                                                    className="p-1.5 hover:bg-muted rounded-lg transition-colors"
                                                                    title="Copy Log Details"
                                                                >
                                                                    <Copy className="w-4 h-4 text-slate-400 hover:text-slate-600" />
                                                                </button>
                                                                <button className="p-1.5 hover:bg-muted rounded-lg transition-colors">
                                                                    <MoreHorizontal className="w-5 h-5 text-slate-400 hover:text-slate-600" />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                            {(!order.timeLogs || order.timeLogs.length === 0) && (
                                                <tr>
                                                    <td colSpan={12} className="px-6 py-12 text-center text-[14px] font-medium text-slate-400 italic">
                                                        No labor hours logged yet.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>

                                {order.timeLogs && order.timeLogs.length > 0 && (
                                    <div className="flex flex-wrap justify-between items-center gap-4 px-5 py-4 bg-card border border-border rounded-2xl shadow-sm">
                                        <div className="text-[12px] text-muted-foreground font-medium italic">
                                            {unratedLogsCount > 0 
                                                ? `* Labor cost applies only to technicians with defined hourly rates (${unratedLogsCount} log${unratedLogsCount > 1 ? 's' : ''} have no rate defined).`
                                                : '* All logged hours have defined labor rates.'}
                                        </div>
                                        <div className="flex items-center gap-6">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[14px] font-black text-slate-600 uppercase tracking-wider">Total Manpower Hours:</span>
                                                <span className="text-[18px] font-black text-slate-900">
                                                    {formatManpowerHours(totalLoggedHours)}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-[14px] font-black text-slate-600 uppercase tracking-wider">Total Manpower Cost:</span>
                                                <span className="text-[18px] font-black text-emerald-600">
                                                    {currencySymbol}{applicableLaborCost.toFixed(2)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {(activeTab === 'Spares' || activeTab === 'Parts') && (
                            <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
                                {!isPartsLocked && (
                                <div className="flex justify-end gap-3">
                                    <button 
                                        onClick={() => setIsAddPartModalOpen(true)}
                                        className="flex items-center gap-2 px-4 py-2 border border-border bg-card text-foreground/90 rounded-xl text-[14px] font-bold hover:bg-muted/50 transition-all shadow-sm active:scale-95 cursor-pointer"
                                        title="Scan part bin barcode"
                                    >
                                        <QrCode className="w-4 h-4 text-primary" />
                                        <span>Scan Spares</span>
                                    </button>
                                    <button 
                                        onClick={() => setIsAddPartModalOpen(true)}
                                        className="px-5 py-2 bg-card border border-border text-foreground/90 rounded-xl text-[14px] font-bold hover:bg-muted/50 transition-all shadow-sm active:scale-95 cursor-pointer"
                                    >
                                        Edit
                                    </button>
                                    <button 
                                        onClick={() => setIsAddPartModalOpen(true)}
                                        className="flex items-center gap-2 px-5 py-2 border border-border bg-card text-foreground/90 rounded-xl text-[14px] font-bold hover:bg-muted/50 transition-all shadow-sm active:scale-95 cursor-pointer"
                                    >
                                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5 text-foreground/90">
                                            <path d="M12 3l8 4.5v9l-8 4.5-8-4.5v-9z" />
                                            <circle cx="12" cy="12" r="3" />
                                            <path d="M16 16h5M18.5 13.5v5" />
                                        </svg>
                                        Add Spares
                                    </button>
                                </div>
                                )}

                                {(() => {
                                    const combinedParts = [
                                        ...(order.plannedParts || []).map((p: any) => {
                                            const unitCost = Number(p.unitCost ?? p.part?.cost ?? 0);
                                            const qty = Number(p.quantity || 1);
                                            const totalCost = Number(p.totalCost ?? unitCost * qty);
                                            const locationName = p.part?.location?.name || 'No Location';
                                            return {
                                                id: p.id,
                                                partId: p.partId || p.part?.id,
                                                part: p.part,
                                                name: p.part?.name || 'Unknown Part',
                                                locationName,
                                                status: p.status || 'PLANNED',
                                                isPlanned: true,
                                                unitCost,
                                                quantity: qty,
                                                totalCost,
                                            };
                                        }),
                                        ...(order.partsUsed || []).map((p: any) => {
                                            const unitCost = Number(p.unitCost ?? p.part?.cost ?? 0);
                                            const qty = Number(p.quantity || 1);
                                            const totalCost = Number(p.totalCost ?? unitCost * qty);
                                            const locationName = p.part?.location?.name || 'No Location';
                                            return {
                                                id: p.id,
                                                partId: p.partId || p.part?.id,
                                                part: p.part,
                                                name: p.part?.name || 'Unknown Part',
                                                locationName,
                                                status: 'CONSUMED',
                                                isPlanned: false,
                                                unitCost,
                                                quantity: qty,
                                                totalCost,
                                            };
                                        }),
                                    ];

                                    return (
                                        <>
                                            <div className="w-full border border-border rounded-2xl bg-card shadow-sm overflow-hidden">
                                                <table className="w-full text-left border-collapse">
                                                    <thead>
                                                        <tr className="border-b border-slate-100 bg-slate-50/20">
                                                            <th className="px-6 py-4 text-[14px] font-extrabold text-slate-800">Name</th>
                                                            <th className="px-6 py-4 text-[14px] font-extrabold text-slate-800">Status</th>
                                                            <th className="px-6 py-4 text-[14px] font-extrabold text-slate-800">Cost</th>
                                                            <th className="px-6 py-4 text-[14px] font-extrabold text-slate-800">Quantity</th>
                                                            <th className="px-6 py-4 text-[14px] font-extrabold text-slate-800">Total Cost</th>
                                                            <th className="px-6 py-4 text-[14px] font-extrabold text-slate-800 text-right">Actions</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100">
                                                        {combinedParts.map((part: any) => (
                                                            <tr 
                                                                key={part.id} 
                                                                onClick={() => setSelectedPartForInspector(part.part)}
                                                                className="hover:bg-slate-50/20 transition-all cursor-pointer group/row"
                                                            >
                                                                <td className="px-6 py-5">
                                                                    <div className="flex flex-col">
                                                                        <span 
                                                                            className="text-[15px] font-bold text-primary group-hover/row:underline text-left w-fit"
                                                                        >
                                                                            {part.name}
                                                                        </span>
                                                                        <span className="text-[12px] text-slate-400 font-bold mt-1">
                                                                            {part.locationName}
                                                                        </span>
                                                                    </div>
                                                                </td>
                                                                <td className="px-6 py-5">
                                                                    {part.isPlanned ? (
                                                                        part.status === 'CONSUMED' ? (
                                                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[13px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                                <Check className="w-3.5 h-3.5" /> Used
                                                                            </span>
                                                                        ) : part.status === 'CANCELLED' ? (
                                                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[13px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                                                                <X className="w-3.5 h-3.5" /> Not Used
                                                                            </span>
                                                                        ) : (
                                                                            <span className="inline-flex items-center px-3 py-1 rounded-md text-[13px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                                                                Planned
                                                                            </span>
                                                                        )
                                                                    ) : (
                                                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[13px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                            <Check className="w-3.5 h-3.5" /> Consumed
                                                                        </span>
                                                                    )}
                                                                </td>
                                                                <td className="px-6 py-5 text-[15px] font-bold text-foreground/90">
                                                                    {currencySymbol}{part.unitCost.toFixed(2)}
                                                                </td>
                                                                <td className="px-6 py-5 text-[15px] font-bold text-foreground/90">
                                                                    {part.quantity}
                                                                </td>
                                                                <td className="px-6 py-5 text-[15px] font-bold text-foreground/90">
                                                                    {currencySymbol}{part.totalCost.toFixed(2)}
                                                                </td>
                                                                <td className="px-6 py-5 text-right" onClick={(e) => e.stopPropagation()}>
                                                                    {part.isPlanned && part.status === 'PLANNED' && !isPartsLocked ? (
                                                                        <div className="flex items-center justify-end gap-2">
                                                                            <button
                                                                                disabled={consumePart.isPending}
                                                                                onClick={() => {
                                                                                    consumePart.mutate(
                                                                                        { 
                                                                                            workOrderId: displayOrder.id, 
                                                                                            partId: part.partId, 
                                                                                            quantity: Number(part.quantity || 1) 
                                                                                        },
                                                                                        {
                                                                                            onSuccess: () => toast.success(`Used ${part.quantity}x ${part.name}`),
                                                                                            onError: (err: any) => toast.error(err?.response?.data?.message || 'Failed to consume part'),
                                                                                        }
                                                                                    );
                                                                                }}
                                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[12px] font-black uppercase tracking-wider shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                                                                                title="Consume this part from inventory"
                                                                            >
                                                                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                                                                                <span>Use Part</span>
                                                                            </button>
                                                                            <button
                                                                                disabled={rejectPlannedPart.isPending}
                                                                                onClick={() => {
                                                                                    if (window.confirm(`Mark ${part.name} as Not Used / Rejected for this mission?`)) {
                                                                                        rejectPlannedPart.mutate(
                                                                                            { 
                                                                                                workOrderId: displayOrder.id, 
                                                                                                plannedPartId: part.id 
                                                                                            },
                                                                                            {
                                                                                                onSuccess: () => toast.success(`Marked ${part.name} as Not Used`),
                                                                                                onError: () => toast.error('Failed to reject planned part'),
                                                                                            }
                                                                                        );
                                                                                    }
                                                                                }}
                                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-[12px] font-black uppercase tracking-wider transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                                                                                title="Mark as Not Used (do not deduct inventory)"
                                                                            >
                                                                                <X className="w-3.5 h-3.5 stroke-[3]" />
                                                                                <span>Reject</span>
                                                                            </button>
                                                                        </div>
                                                                    ) : part.isPlanned && part.status === 'PLANNED' && isPartsLocked ? (
                                                                        <span className="text-[12px] font-bold text-slate-400 italic">Locked</span>
                                                                    ) : part.isPlanned && part.status === 'CANCELLED' ? (
                                                                        <div className="flex items-center justify-end gap-2">
                                                                            <span className="text-[12px] font-bold text-rose-500 italic">Not Used</span>
                                                                            {!isPartsLocked && (
                                                                            <button
                                                                                disabled={deletePlannedPart.isPending}
                                                                                onClick={() => {
                                                                                    deletePlannedPart.mutate(
                                                                                        { workOrderId: displayOrder.id, plannedPartId: part.id },
                                                                                        { onSuccess: () => toast.success('Removed part') }
                                                                                    );
                                                                                }}
                                                                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-all"
                                                                                title="Delete from list"
                                                                            >
                                                                                <Trash2 className="w-4 h-4" />
                                                                            </button>
                                                                            )}
                                                                        </div>
                                                                    ) : (
                                                                        <span className="text-[12px] font-bold text-emerald-600 flex items-center justify-end gap-1">
                                                                            <Check className="w-4 h-4" /> Deducted
                                                                        </span>
                                                                    )}
                                                                </td>
                                                            </tr>
                                                        ))}
                                                        {combinedParts.length === 0 && (
                                                            <tr>
                                                                <td colSpan={6} className="px-6 py-16 text-center text-[14px] font-bold text-slate-400 italic">
                                                                    No parts planned or consumed on this mission yet.
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>

                                            <div className="flex justify-end items-center gap-3 pr-6 pt-4">
                                                <span className="text-[18px] font-black text-slate-800">Total:</span>
                                                <span className="text-[18px] font-black text-foreground">
                                                    {currencySymbol}{combinedParts.filter(p => p.status === 'CONSUMED' || p.status === 'PLANNED').reduce((acc: number, p: any) => acc + p.totalCost, 0).toFixed(2)}
                                                </span>
                                            </div>
                                        </>
                                    );
                                })()}
                            </div>
                        )}
                        {(activeTab === 'Cost' || activeTab === 'Costs') && (
                            <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500 pb-20">
                                <div className="flex items-center justify-between px-2">
                                    <div className="space-y-1">
                                        <h3 className="text-[20px] font-black italic uppercase tracking-tight">Cost Breakdown</h3>
                                        <p className="text-[12px] text-muted-foreground font-bold italic opacity-60">Spares + manpower + vendor, in {currencySymbol}.</p>
                                    </div>
                                    {!isLocked && (
                                    <button 
                                        onClick={() => setIsAddCostModalOpen(true)}
                                        className="flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-2xl text-[11px] font-black uppercase tracking-widest italic hover:scale-105 transition-all shadow-lg shadow-primary/20"
                                    >
                                        <Plus className="w-4 h-4" />
                                        Add Cost
                                    </button>
                                    )}
                                </div>

                                {/* Spares + Manpower + Vendor Summary Card */}
                                {(() => {
                                    const sparesCost = (order.partsUsed || []).reduce((acc: number, p: any) => acc + Number(p.totalCost || 0), 0);
                                    const manpowerCost = applicableLaborCost;
                                    const vendorMiscCost = ((displayOrder as any).expenses || []).reduce((acc: number, e: any) => acc + Number(e.amount || 0), 0);
                                    const grandTotal = sparesCost + manpowerCost + vendorMiscCost;
                                    return (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 p-5 rounded-2xl bg-card border border-border shadow-sm">
                                            <div className="space-y-1 p-3 bg-muted/40 rounded-xl">
                                                <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Spares Cost</p>
                                                <p className="text-[17px] font-black text-foreground">{currencySymbol}{sparesCost.toFixed(2)}</p>
                                            </div>
                                            <div className="space-y-1 p-3 bg-muted/40 rounded-xl">
                                                <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Manpower Cost</p>
                                                <p className="text-[17px] font-black text-foreground">{currencySymbol}{manpowerCost.toFixed(2)}</p>
                                            </div>
                                            <div className="space-y-1 p-3 bg-muted/40 rounded-xl">
                                                <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Vendor / Expenses</p>
                                                <p className="text-[17px] font-black text-foreground">{currencySymbol}{vendorMiscCost.toFixed(2)}</p>
                                            </div>
                                            <div className="space-y-1 p-3 bg-primary/10 border border-primary/20 rounded-xl">
                                                <p className="text-[10px] font-black uppercase tracking-wider text-primary">Total Job Cost</p>
                                                <p className="text-[18px] font-black text-primary">{currencySymbol}{grandTotal.toFixed(2)}</p>
                                            </div>
                                        </div>
                                    );
                                })()}

                                <div className="space-y-4">
                                    {((displayOrder as any).expenses || []).map((expense: any) => (
                                        <div key={expense.id} className="p-8 rounded-[32px] bg-muted/50 border border-slate-100 flex items-center justify-between group">
                                            <div className="flex items-center gap-5">
                                                <div className="w-12 h-12 rounded-2xl bg-card border border-border flex items-center justify-center text-slate-400">
                                                    <IndianRupee className="w-6 h-6" />
                                                </div>
                                                <div>
                                                    <p className="text-[15px] font-black italic text-foreground uppercase tracking-tight">{expense.description || 'Miscellaneous Expense'}</p>
                                                    <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest opacity-40">{new Date(expense.createdAt).toLocaleDateString()} • {expense.category || 'Mission Supply'}</p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-[18px] font-black italic text-foreground tracking-tighter">₹{Number(expense.amount || 0).toFixed(2)}</p>
                                            </div>
                                        </div>
                                    ))}

                                    {((displayOrder as any).expenses || []).length === 0 && (
                                        <div className="py-20 border-2 border-dashed border-slate-100 rounded-[48px] flex flex-col items-center justify-center text-center bg-slate-50/20">
                                            <div className="w-16 h-16 rounded-[24px] bg-card shadow-sm flex items-center justify-center mb-6">
                                                <IndianRupee className="w-8 h-8 text-slate-200" />
                                            </div>
                                            <p className="text-[14px] font-black uppercase tracking-widest text-slate-300 italic mb-1">No Additional Expenses Logged</p>
                                            <p className="text-[11px] font-bold text-slate-400 opacity-60">Track procurement costs outside of standard parts and labor.</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {(activeTab === 'Documents' || activeTab === 'Files') && (
                            <div className="space-y-10 animate-in slide-in-from-bottom-4 duration-500 pb-20">
                                <div className="flex items-center justify-between px-2">
                                    <div className="space-y-1">
                                        <h3 className="text-[20px] font-black italic uppercase tracking-tight">Documents and Photos</h3>
                                        <p className="text-[12px] text-muted-foreground font-bold italic opacity-60">Drawings, photos and reports for this job.</p>
                                    </div>
                                    {!isLocked && (
                                    <div className="flex items-center gap-3">
                                        <button 
                                            onClick={() => setIsAddSavedFileModalOpen(true)}
                                            className="px-6 py-3 bg-card border border-border text-muted-foreground rounded-2xl text-[11px] font-black uppercase tracking-widest italic hover:bg-muted/50 transition-all shadow-sm"
                                        >
                                            Add from Saved Files
                                        </button>
                                        <label className="cursor-pointer">
                                            <input 
                                                type="file" 
                                                className="hidden" 
                                                onChange={(e) => {
                                                    const file = e.target.files?.[0];
                                                    if (file) {
                                                        uploadFile.mutate({ id: displayOrder.id, file });
                                                    }
                                                }}
                                            />
                                            <div className="flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-2xl text-[11px] font-black uppercase tracking-widest italic hover:scale-105 transition-all shadow-lg shadow-primary/20">
                                                <Plus className="w-4 h-4" />
                                                Upload Media
                                            </div>
                                        </label>
                                    </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {(order.files || []).map((file: any) => (
                                        <div key={file.id} className="relative group/file p-4 bg-card border border-slate-100 rounded-[32px] hover:border-blue-200 transition-all shadow-sm">
                                            <div className="aspect-[4/3] rounded-[24px] bg-muted/50 border border-slate-100 overflow-hidden mb-4 relative">
                                                {file.mimeType?.startsWith('image/') ? (
                                                    <img src={(() => {
    let url = file.url || '';
    if (url.startsWith('/files/') && !url.startsWith('/files/serve/')) {
        url = url.replace('/files/', '/files/serve/');
    }
    const token = localStorage.getItem('token') || '';
    return url.startsWith('http') ? url : `${api.defaults.baseURL}${url}?token=${token}`;
})()} alt={file.filename} className="w-full h-full object-cover" />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center text-slate-300">
                                                        <FileText className="w-12 h-12" />
                                                    </div>
                                                )}
                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/file:opacity-100 transition-all flex items-center justify-center gap-3">
                                                    <a 
                                                        href={(() => {
    let url = file.url || '';
    if (url.startsWith('/files/') && !url.startsWith('/files/serve/')) {
        url = url.replace('/files/', '/files/serve/');
    }
    const token = localStorage.getItem('token') || '';
    return url.startsWith('http') ? url : `${api.defaults.baseURL}${url}?token=${token}`;
})()} 
                                                        target="_blank" 
                                                        rel="noreferrer"
                                                        className="w-10 h-10 bg-card rounded-xl flex items-center justify-center text-slate-600 hover:text-primary transition-all active:scale-95"
                                                    >
                                                        <ImageIcon className="w-5 h-5" />
                                                    </a>
                                                    {!isLocked && (
                                                    <button 
                                                        onClick={() => removeFile.mutate({ id: displayOrder.id, fileId: file.id })}
                                                        className="w-10 h-10 bg-rose-500 rounded-xl flex items-center justify-center text-white hover:bg-rose-600 transition-all active:scale-95"
                                                    >
                                                        <Trash2 className="w-5 h-5" />
                                                    </button>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="px-2">
                                                <p className="text-[14px] font-black italic text-slate-800 truncate uppercase tracking-tight">{file.filename}</p>
                                                <p className="text-[10px] font-bold text-slate-400 mt-0.5">{(file.size / 1024 / 1024).toFixed(2)} MB • {new Date(file.createdAt).toLocaleDateString()}</p>
                                            </div>
                                        </div>
                                    ))}

                                    {(!order.files || order.files.length === 0) && (
                                        <div className="col-span-full py-20 border-2 border-dashed border-slate-100 rounded-[48px] flex flex-col items-center justify-center text-center bg-slate-50/20">
                                            <div className="w-16 h-16 rounded-[24px] bg-card shadow-sm flex items-center justify-center mb-6">
                                                <ImageIcon className="w-8 h-8 text-slate-200" />
                                            </div>
                                            <p className="text-[14px] font-black uppercase tracking-widest text-slate-300 italic mb-1">No Mission Media Transmitted</p>
                                            <p className="text-[11px] font-bold text-slate-400 opacity-60">Upload site photos or technical manuals for this mission.</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {(activeTab === 'Related' || activeTab === 'Links') && (
                            <div className="space-y-10 animate-in slide-in-from-bottom-4 duration-500 pb-20">
                                <div className="flex items-center justify-between px-2">
                                    <div className="space-y-1">
                                        <h3 className="text-[24px] font-black text-slate-800 tracking-tight">Related Jobs & Requests</h3>
                                        <p className="text-[12px] text-muted-foreground font-medium">Related Request and linked jobs (A.4.14).</p>
                                    </div>
                                    {!isLocked && (
                                    <button 
                                        onClick={() => setIsLinkModalOpen(true)}
                                        className="flex items-center gap-2 px-6 py-3 bg-card border border-border text-slate-600 rounded-2xl text-[16px] font-bold hover:bg-muted/50 transition-all shadow-sm group"
                                    >
                                        <Link2 className="w-5 h-5 text-slate-400 group-hover:text-primary transition-colors" />
                                        Link Work Orders
                                    </button>
                                    )}
                                </div>

                                {((displayOrder as any).request || (displayOrder as any).requestId) && (
                                    <div className="p-5 bg-primary/5 border border-primary/20 rounded-2xl flex items-center justify-between">
                                        <div className="space-y-1">
                                            <span className="text-[10px] font-black uppercase tracking-wider text-primary">Originated Maintenance Request</span>
                                            <p className="text-[15px] font-black text-foreground">
                                                {formatRequestCode((displayOrder as any).request, (displayOrder as any).requestId)} — {(displayOrder as any).request?.title || 'Maintenance Request'}
                                            </p>
                                            <p className="text-[11px] text-muted-foreground font-medium">
                                                Requester: {(displayOrder as any).request?.guestName || (displayOrder as any).request?.requester?.user?.name || 'Authorized Requester'}
                                            </p>
                                        </div>
                                        <div className="px-3 py-1 bg-primary/10 text-primary border border-primary/20 rounded-xl text-xs font-black uppercase tracking-wider">
                                            Origin Request
                                        </div>
                                    </div>
                                )}

                                {((order.linkedWorkOrders || []).length === 0 && (order.linkedFromOrders || []).length === 0) ? (
                                    <div className="flex-1 flex flex-col items-center justify-center py-40">
                                        <p className="text-[14px] font-bold text-slate-400 italic">No work orders linked</p>
                                    </div>
                                ) : (
                                    /* Active Links Details - Only show if links exist */
                                    <div className="space-y-6 pt-6 border-t border-slate-50">
                                        <h4 className="text-[14px] font-black text-slate-800 uppercase tracking-widest italic px-2">Established Dependencies</h4>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            {[...(order.linkedWorkOrders || []), ...(order.linkedFromOrders || [])].map((link: any) => {
                                                const target = link.targetWorkOrder || link.sourceWorkOrder;
                                                const isSource = !!link.targetWorkOrder;
                                                return (
                                                    <div key={link.id} className="p-4 bg-card border border-slate-100 rounded-2xl flex items-center justify-between group/link-item hover:border-blue-200 transition-all">
                                                        <div className="flex items-center gap-4">
                                                            <div className="w-10 h-10 rounded-xl bg-muted/50 flex items-center justify-center text-[12px] font-black text-slate-400">
                                                                #{String(target.workOrderNo || '').padStart(3, '0')}
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <p className="text-[13px] font-black text-slate-800 truncate">{target.title}</p>
                                                                <p className="text-[11px] font-bold text-primary uppercase tracking-widest">
                                                                    {isSource ? `→ ${link.linkType || 'RELATED'}` : `← ${link.linkType || 'RELATED'}`}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <button 
                                                            onClick={() => {
                                                                if(confirm('Are you sure you want to revoke this mission association?')) {
                                                                    removeLink.mutate(link.id);
                                                                }
                                                            }}
                                                            className="p-2 opacity-0 group-hover/link-item:opacity-100 hover:bg-red-50 text-slate-300 hover:text-red-500 rounded-lg transition-all"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {(activeTab === 'History' || activeTab === 'Activity') && (
                            <div className="flex flex-col animate-in slide-in-from-bottom-4 duration-500">
                                {/* Activity List */}
                                <div className="space-y-8 pb-[240px]">
                                    {/* Mission Established Cornerstone */}
                                    <div className="flex gap-4">
                                        <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-[12px] font-black text-white shrink-0 italic">
                                            {(displayOrder as any).creator?.name?.[0] || 'S'}
                                        </div>
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[14px] font-black text-slate-800 uppercase tracking-tight italic underline decoration-blue-500/20 underline-offset-4">{(displayOrder as any).creator?.name || 'System Agent'}</span>
                                                <span className="text-[11px] font-black text-slate-300 uppercase tracking-widest">{displayOrder.createdAt ? new Date(displayOrder.createdAt).toLocaleString() : ''}</span>
                                            </div>
                                            <p className="text-[14px] font-bold text-muted-foreground italic">Mission Established: {displayOrder.title}</p>
                                        </div>
                                    </div>

                                    {/* Dynamic Status History */}
                                    {(order.statusHistory || []).map((history: any, idx: number) => {
                                        const isDeferredTransition = history.reason?.startsWith('Deferred:') || 
                                            history.reason?.toLowerCase().includes('deferred') ||
                                            (history.toStatus === 'ON_HOLD' && history.reason && history.reason.toLowerCase().includes('defer'));
                                        const isResumedFromDeferred = history.reason?.toLowerCase().includes('resumed from deferred') ||
                                            history.reason?.toLowerCase().includes('un-defer');

                                        const fromLabel = isResumedFromDeferred 
                                            ? 'DEFERRED' 
                                            : (history.fromStatus || history.oldStatus || 'NONE');
                                        const toLabel = isDeferredTransition 
                                            ? 'DEFERRED' 
                                            : (history.toStatus || history.newStatus || 'UNKNOWN');
                                        const deferReason = isDeferredTransition 
                                            ? history.reason.replace(/^Deferred:\s*/i, '') 
                                            : (history.reason && !isResumedFromDeferred ? history.reason : null);

                                        return (
                                            <div key={`hist-${idx}`} className="flex gap-4">
                                                <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-[14px] font-black text-slate-400 shrink-0 uppercase">
                                                    {history.user?.name?.[0] || 'U'}
                                                </div>
                                                <div className="space-y-1">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-[15px] font-black text-slate-800">{history.user?.name || 'System Agent'}</span>
                                                        <span className="text-[12px] font-bold text-slate-400">{new Date(history.createdAt).toLocaleString()}</span>
                                                    </div>
                                                    <p className="text-[15px] font-bold text-slate-600">
                                                        Work Order Status Changed: <span className="text-primary">{fromLabel}</span> → <span className="text-emerald-500">{toLabel}</span>
                                                    </p>
                                                    {deferReason && (
                                                        <p className="text-[13px] font-semibold text-amber-600/90 italic">
                                                            Reason: {deferReason}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}

                                    {/* Comments */}
                                    {[...(order.comments || [])].sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()).map((comment: any, idx: number) => (
                                        <div key={`comment-${idx}`} className="flex gap-4">
                                            <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-[14px] font-black text-slate-400 shrink-0 uppercase">
                                                {comment.user?.name?.[0] || 'U'}
                                            </div>
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[15px] font-black text-slate-800">{comment.user?.name || 'Unknown Agent'}</span>
                                                    <span className="text-[12px] font-bold text-slate-400">{new Date(comment.createdAt).toLocaleTimeString()}</span>
                                                </div>
                                                <p className="text-[15px] font-bold text-slate-600 leading-relaxed">{comment.text}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Message Input */}
                                {!isLocked && (
                                <div className="absolute bottom-0 left-0 right-0 p-6 bg-slate-50/80 backdrop-blur-md border-t border-slate-100">
                                    <div className="relative bg-card border border-border rounded-2xl shadow-sm focus-within:border-primary/80 focus-within:ring-4 focus-within:ring-blue-100/50 transition-all">
                                        <textarea 
                                            className="w-full pl-6 pr-12 pt-5 pb-16 bg-transparent text-[15px] font-bold text-slate-800 outline-none resize-none min-h-[120px]"
                                            placeholder="Write a message..."
                                            value={newComment}
                                            onChange={(e) => setNewComment(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' && !e.shiftKey) {
                                                    e.preventDefault();
                                                    handleAddComment();
                                                }
                                            }}
                                        />
                                        <div className="absolute bottom-4 left-4 flex items-center gap-4">
                                            <button className="p-2 hover:bg-muted/50 text-slate-400 hover:text-slate-600 rounded-lg transition-all">
                                                <Paperclip className="w-5 h-5" />
                                            </button>
                                            <button className="p-2 hover:bg-muted/50 text-slate-400 hover:text-slate-600 rounded-lg transition-all">
                                                <Sparkles className="w-5 h-5" />
                                            </button>
                                        </div>
                                        <button 
                                            onClick={handleAddComment}
                                            disabled={!newComment.trim()}
                                            className="absolute bottom-4 right-4 p-2 bg-transparent text-slate-300 hover:text-primary disabled:opacity-30 disabled:hover:text-slate-300 transition-all active:scale-90"
                                        >
                                            <Send className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                                )}
                            </div>
                        )}
                        {(activeTab === 'Vendor' || activeTab === 'Provider Portal') && (
                            <div className="space-y-10 animate-in slide-in-from-bottom-4 duration-500 pb-20">
                                <div className="flex items-center justify-between px-2">
                                    <div className="space-y-1">
                                        <h3 className="text-[20px] font-black italic uppercase tracking-tight text-slate-800">Vendor Management</h3>
                                        <p className="text-[14px] font-bold text-muted-foreground">Outside vendor or OEM work: quotation, visit report, invoice.</p>
                                    </div>
                                    <div className="relative inline-flex items-center cursor-pointer select-none">
                                        <input 
                                            type="checkbox" 
                                            className="sr-only peer" 
                                            checked={order.isShared}
                                            onChange={(e) => {
                                                if (e.target.checked) share.mutate(order.id);
                                                else unshare.mutate(order.id);
                                            }}
                                        />
                                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-card after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                    </div>
                                </div>

                                {order.isShared && order.shareToken && (
                                    <div className="p-8 bg-blue-50 border border-blue-100 rounded-[32px] space-y-4 animate-in fade-in slide-in-from-top-4">
                                        <div className="space-y-1">
                                            <h4 className="text-[15px] font-black text-blue-800 uppercase tracking-widest italic">Mission Access Link Established</h4>
                                            <p className="text-[13px] font-bold text-primary/60">Share this link with external agents for secure collaboration.</p>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <div className="flex-1 px-5 py-3 bg-card border border-blue-200 rounded-2xl text-[14px] font-bold text-slate-600 truncate shadow-inner">
                                                {window.location.origin}/public/wo/{order.shareToken}
                                            </div>
                                            <button 
                                                onClick={() => {
                                                    navigator.clipboard.writeText(`${window.location.origin}/public/wo/${order.shareToken}`);
                                                    toast.success('Link copied to mission clipboard.');
                                                }}
                                                className="px-6 py-3 bg-primary text-white rounded-2xl text-[12px] font-black uppercase tracking-widest hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 active:scale-95"
                                            >
                                                Copy Link
                                            </button>
                                        </div>
                                    </div>
                                )}

                                <div className="p-20 bg-card border border-slate-100 rounded-[32px] shadow-sm flex flex-col items-center justify-center text-center space-y-6">
                                    <h4 className="text-[18px] font-black text-slate-800">Keep Vendors in the Loop</h4>
                                    <div className="space-y-1 max-w-md">
                                        <p className="text-[14px] font-bold text-slate-400">Assign a vendor to this Work Order to create the provider portal.</p>
                                        <p className="text-[14px] font-bold text-slate-400">They'll be able to track updates and stay connected—no extra accounts needed.</p>
                                    </div>
                                </div>
                            </div>
                        )}
                        {(activeTab === 'Work Permit' || activeTab === 'Permits') && (
                            <div className="space-y-10 animate-in slide-in-from-bottom-4 duration-500 pb-20">
                                <div className="flex items-center justify-between px-2">
                                    <div className="space-y-1">
                                        <h3 className="text-[20px] font-black italic uppercase tracking-tight text-slate-800">Work Permit (PTW)</h3>
                                        <p className="text-[14px] font-bold text-muted-foreground">Hot work, work at height, electrical isolation / LOTO. Common safety requirement in Indian plants.</p>
                                    </div>
                                    {!isLocked && (
                                    <button 
                                        className="px-5 py-2.5 bg-primary text-white rounded-xl text-[14px] font-black hover:bg-primary/90 transition-all shadow-sm flex items-center gap-2"
                                        onClick={() => {
                                            toast.success('Permit creation modal to be implemented');
                                        }}
                                    >
                                        <Plus className="w-4 h-4" />
                                        Request Permit
                                    </button>
                                    )}
                                </div>
                                <div className="p-20 bg-card border border-slate-100 rounded-[32px] shadow-sm flex flex-col items-center justify-center text-center space-y-6">
                                    <h4 className="text-[18px] font-black text-slate-800">No Permits Linked</h4>
                                    <div className="space-y-1 max-w-md">
                                        <p className="text-[14px] font-bold text-slate-400">If this mission requires a Permit to Work (PTW), you must request it here.</p>
                                        <p className="text-[14px] font-bold text-slate-400">Work cannot begin until required permits are approved.</p>
                                    </div>
                                </div>
                            </div>
                        )}
                        {activeTab === 'Root Cause' && (
                            <div className="p-4 md:p-8 pb-20 animate-in slide-in-from-bottom-4 duration-500">
                                <RootCauseAnalysisWorkspace
                                    order={displayOrder}
                                    canEdit={!isArchived && !isLocked}
                                    onUpdate={() => {
                                        queryClient.invalidateQueries({ queryKey: ['workOrder', displayOrder.id] });
                                        queryClient.invalidateQueries({ queryKey: ['workOrders'] });
                                    }}
                                />
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <CompletionWizard
                isOpen={isCompletionWizardOpen}
                onClose={() => setIsCompletionWizardOpen(false)}
                onComplete={handleCompletion}
                workOrderTitle={displayOrder.title}
                signatureRequired={!!(displayOrder?.signatureRequired ?? (displayOrder as any)?.requiresSignature)}
            />

            <RaiseDefectRequestModal
                isOpen={isRaiseRequestOpen}
                onClose={() => setIsRaiseRequestOpen(false)}
                workOrder={displayOrder}
                initialDefectSummary={
                    (displayOrder.checklistResponses || [])
                        .filter((r: any) => String(r.responseValue || '').toLowerCase() === 'fail')
                        .map((r: any) => {
                            const matched = (displayOrder.checklist?.items || []).find((i: any) => i.id === r.checklistItemId);
                            return matched?.task || r.notes || 'Checklist item failed';
                        })
                        .join('; ') || undefined
                }
            />

            <LOTOWizard 
                isOpen={isLOTOWizardOpen} 
                onClose={() => setIsLOTOWizardOpen(false)} 
                onComplete={handleLOTOComplete} 
                workOrderTitle={displayOrder.title}
                lockoutProcedure={(displayOrder as any).asset?.lockoutProcedure}
                checklistSteps={effectiveLotoChecklist}
                isAlreadyVerified={isLotoVerified}
                initialData={{
                    ...(displayOrder.lotoAudit || {}),
                    completedSteps: (displayOrder as any).customFields?.lotoChecklistResponses,
                    safetyNote: (displayOrder as any).customFields?.lotoSafetyNote || displayOrder.lotoAudit?.safetyNote,
                }}
            />

            <AddTimeModal 
                isOpen={isAddTimeModalOpen} 
                onClose={() => setIsAddTimeModalOpen(false)} 
                workOrderId={displayOrder.id}
                defaultWorkerId={displayOrder.assignedToId}
            />

            <AddCostModal 
                isOpen={isAddCostModalOpen} 
                onClose={() => setIsAddCostModalOpen(false)} 
                workOrderId={displayOrder.id}
                defaultUserId={displayOrder.assignedToId}
            />

            <AddPartModal 
                isOpen={isAddPartModalOpen} 
                onClose={() => setIsAddPartModalOpen(false)} 
                workOrderId={displayOrder.id}
                onPartsAdded={() => setActiveTab('Spares')}
            />

            <EditWorkOrderModal
                isOpen={isEditModalOpen}
                onClose={() => setIsEditModalOpen(false)}
                workOrder={order}
            />

            <LinkWorkOrderModal 
                isOpen={isLinkModalOpen}
                onClose={() => setIsLinkModalOpen(false)}
                currentWorkOrder={order}
            />

            <AddSavedFileModal
                isOpen={isAddSavedFileModalOpen}
                onClose={() => setIsAddSavedFileModalOpen(false)}
                workOrderId={displayOrder.id}
            />

            <AnimatePresence>
                {selectedPartForInspector && (
                    <PartInspector
                        part={selectedPartForInspector}
                        onClose={() => setSelectedPartForInspector(null)}
                    />
                )}
            </AnimatePresence>
            <HoldReasonModal
                isOpen={isHoldReasonModalOpen}
                onClose={() => setIsHoldReasonModalOpen(false)}
                onSubmit={(reason) => {
                    updateStatus.mutate({ id: displayOrder.id, status: 'ON_HOLD', onHoldReason: reason });
                }}
            />
            <UnlockWorkOrderModal
                isOpen={isUnlockModalOpen}
                onClose={() => setIsUnlockModalOpen(false)}
                workOrderNo={(displayOrder as any).workOrderNo}
                isPending={updateStatus.isPending}
                onSubmit={(reason) => {
                    updateStatus.mutate(
                        { id: displayOrder.id, status: 'IN_PROGRESS', reopenReason: reason } as any,
                        {
                            onSuccess: () => {
                                setIsUnlockModalOpen(false);
                                toast.success('Work Order unlocked and reopened for edits');
                            },
                        }
                    );
                }}
            />
            <DeferWorkOrderModal
                isOpen={isDeferModalOpen}
                onClose={() => setIsDeferModalOpen(false)}
                onSubmit={(data) => {
                    deferWorkOrder.mutate({ id: displayOrder.id, data });
                }}
            />

            <InvoiceModal
                isOpen={isInvoiceModalOpen}
                onClose={() => setIsInvoiceModalOpen(false)}
                invoice={invoiceData}
            />

            <CustomPrintModal
                isOpen={isCustomPrintModalOpen}
                onClose={() => setIsCustomPrintModalOpen(false)}
                workOrderNo={(displayOrder as any).workOrderNo || displayOrder.id.substring(0, 4)}
                onPrint={executeCustomPrint}
            />

            <RescheduleJobCardModal
                isOpen={isRescheduleModalOpen}
                onClose={() => setIsRescheduleModalOpen(false)}
                workOrder={displayOrder}
                onSuccess={() => {
                    queryClient.invalidateQueries({ queryKey: ['work-orders'] });
                    queryClient.invalidateQueries({ queryKey: ['work-orders', displayOrder.id] });
                }}
            />
        </div>
    );
};
