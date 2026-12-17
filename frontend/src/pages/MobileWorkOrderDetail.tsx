import React, { useState, useRef, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useWorkOrderDetail, useWorkOrders } from '../hooks/useWorkOrders';
import { useUsers, useParts, useDepartments, useLocations } from '../hooks/useData';
import {
  ChevronLeft, Calendar, MapPin, Box, Check, Clock,
  Package, Camera, Send, FileSignature,
  Trash2, RotateCcw, AlertTriangle, Loader2,
  Printer, X, Bookmark, Link, IndianRupee, Edit3, MoreHorizontal,
  FileText, ExternalLink, Download,
  ShieldAlert, ShieldCheck, Lock, CalendarClock
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { toast } from 'react-hot-toast';
import { api } from '../lib/api';
import { formatJobCardCode } from '../lib/workOrderNumber';
import { formatRequestCode } from '../lib/requestNumber';
import { getTenantCurrency, CURRENCY_SYMBOLS } from '../lib/currency';
import { RootCauseAnalysisWorkspace } from '../components/work-orders/RootCauseAnalysisWorkspace';
import { RescheduleJobCardModal } from '../components/RescheduleJobCardModal';
import { HoldReasonModal } from '../components/HoldReasonModal';
import AddTimeModal from '../components/AddTimeModal';
import AddCostModal from '../components/AddCostModal';
import AddPartModal from '../components/AddPartModal';
import { AddSavedFileModal } from '../components/AddSavedFileModal';
import { DeferWorkOrderModal } from '../components/DeferWorkOrderModal';
import { EditWorkOrderModal } from '../components/EditWorkOrderModal';
import { LinkWorkOrderModal } from '../components/LinkWorkOrderModal';
import { LOTOWizard } from '../components/LOTOWizard';

const WORK_ORDER_TABS = [
  { id: 'Overview', label: 'Overview' },
  { id: 'Checklist', label: 'Checklist' },
  { id: 'Manpower', label: 'Manpower' },
  { id: 'Spares', label: 'Spares' },
  { id: 'Work Permit', label: 'Work Permit' },
  { id: 'Root Cause', label: 'Root Cause' },
  { id: 'Documents', label: 'Documents' },
  { id: 'Cost', label: 'Cost' },
  { id: 'Related', label: 'Related' },
  { id: 'History', label: 'History' },
  { id: 'Vendor', label: 'Vendor' },
];

const formatDuration = (hours: number) => {
  const totalSeconds = Math.round(hours * 3600);
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const totalMinutes = Math.round(totalSeconds / 60);
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  return `${hours.toFixed(1)}h`;
};

const formatManpowerHours = (hours: number): string => {
  if (!hours || hours <= 0) return '0:00';
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
};

interface MobileWorkOrderDetailProps {
  id: string;
  onClose: () => void;
  asOverlay?: boolean;
}

export const MobileWorkOrderDetail: React.FC<MobileWorkOrderDetailProps> = ({ id, onClose, asOverlay = false }) => {
  const queryClient = useQueryClient();
  const { data: order, isLoading } = useWorkOrderDetail(id);
  const {
    updateStatus,
    addTimeLog,
    consumePart,
    uploadFile,
    removeFile,
    addComment,
    startTimer,
    pauseTimer,
    toggleBookmark,
    updateWorkOrder,
    share,
    unshare,
    removeLink,
    deferWorkOrder,
    resumeWorkOrder,
    completeLOTO
  } = useWorkOrders({ enabled: false });

  const { data: usersData } = useUsers();
  const { data: partsData } = useParts();
  const { data: departmentsData } = useDepartments();
  const { data: locationsData } = useLocations();

  const users = (Array.isArray(usersData) ? usersData : (usersData as any)?.items || []) as any[];
  const parts = (Array.isArray(partsData) ? partsData : (partsData as any)?.items || []) as any[];
  const departments = (Array.isArray(departmentsData) ? departmentsData : (departmentsData as any)?.items || []) as any[];
  const locations = (Array.isArray(locationsData) ? locationsData : (locationsData as any)?.items || []) as any[];

  const userLocal = JSON.parse(localStorage.getItem('user') || '{}');

  const currentUserRole = React.useMemo(() => {
    try {
      const token = localStorage.getItem('token');
      if (token) {
        const payload = JSON.parse(atob(token.split('.')[1]));
        if (payload.role) return payload.role.toUpperCase();
      }
    } catch { }
    try {
      const userStr = localStorage.getItem('user');
      if (userStr) {
        const user = JSON.parse(userStr);
        const r = user?.roleName || user?.role || user?.organizations?.[0]?.role;
        if (r) return r.toUpperCase();
      }
    } catch { }
    return null;
  }, []);

  const isManagerOrAdmin = ['ADMINISTRATOR', 'OWNER', 'MANAGER', 'ADMIN', 'LIMITED ADMINISTRATOR', 'LIMITED_ADMINISTRATOR', 'MAINTENANCE MANAGER', 'MAINTENANCE_MANAGER', 'MAINTENANCE LEADS', 'SUPER_ADMIN', 'SUPERADMIN'].includes(currentUserRole || '');

  // Navigation / Tabs state
  const [activeTab, setActiveTab] = useState<string>('Overview');

  // Modal open states
  const [isAddTimeModalOpen, setIsAddTimeModalOpen] = useState(false);
  const [isAddCostModalOpen, setIsAddCostModalOpen] = useState(false);
  const [isAddPartModalOpen, setIsAddPartModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isLOTOWizardOpen, setIsLOTOWizardOpen] = useState(false);
  const [isRescheduleModalOpen, setIsRescheduleModalOpen] = useState(false);

  const handleLOTOComplete = (data: { lockVerified: boolean; tagVerified: boolean; energyVerified: boolean }) => {
    completeLOTO.mutate({
      workOrderId: order.id,
      data: {
        lockVerified: data.lockVerified,
        tagVerified: data.tagVerified,
        energyVerified: data.energyVerified,
        locksApplied: data.lockVerified ? 1 : 0,
        tagsApplied: data.tagVerified ? 1 : 0,
        energyIsolated: data.energyVerified
      }
    });
    setIsLOTOWizardOpen(false);
  };
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [isAddSavedFileModalOpen, setIsAddSavedFileModalOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [isDeferModalOpen, setIsDeferModalOpen] = useState(false);

  // Timer states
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

  // Find if there is an active running timer log for the current user
  const activeTimeLog = React.useMemo(() => {
    if (!order || !order.timeLogs || !currentUserOrgId) return null;
    return order.timeLogs.find((log: any) => log.userId === currentUserOrgId && !log.endTime) || null;
  }, [order?.timeLogs, currentUserOrgId]);

  useEffect(() => {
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

  const totalLoggedHours = React.useMemo(() => {
    return (order?.timeLogs || []).reduce((acc: number, log: any) => acc + Number(log.hoursLogged || 0), 0);
  }, [order?.timeLogs]);

  const totalCost = React.useMemo(() => {
    if (!order) return 0;
    const sparesCost = (order.partsUsed || []).reduce((acc: number, p: any) => acc + Number(p.totalCost || 0), 0);
    const manpowerCost = (order.timeLogs || []).reduce((acc: number, l: any) => acc + Number(l.totalCost || 0), 0);
    const expensesCost = ((order as any).expenses || []).reduce((acc: number, e: any) => acc + Number(e.amount || 0), 0);
    return sparesCost + manpowerCost + expensesCost;
  }, [order]);

  // Signature Pad Refs & States
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [showCompleteForm, setShowCompleteForm] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState('');

  // Time logging states
  const [logHours, setLogHours] = useState(0);
  const [logMinutes, setLogMinutes] = useState(0);
  const [logCategory, setLogCategory] = useState('Wrench Time');
  const [logDescription, setLogDescription] = useState('');

  // Parts logging states
  const [selectedPartId, setSelectedPartId] = useState('');
  const [partQty, setPartQty] = useState(1);

  // Chat/Comment state
  const [newComment, setNewComment] = useState('');

  // Local Checklist Responses Cache
  const [localResponses, setLocalResponses] = useState<Record<string, string>>({});
  const [localNotes, setLocalNotes] = useState<Record<string, string>>({});
  const [localPhotos, setLocalPhotos] = useState<Record<string, string>>({});
  const [localUrls, setLocalUrls] = useState<Record<string, string>>({});
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const mobileFileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [isHoldReasonModalOpen, setIsHoldReasonModalOpen] = useState(false);

  useEffect(() => {
    if (order?.checklistResponses) {
      const initialResp: Record<string, string> = {};
      const initialNotes: Record<string, string> = {};
      const initialPhotos: Record<string, string> = {};
      const initialUrls: Record<string, string> = {};
      (order.checklistResponses || []).forEach((res: any) => {
        initialResp[res.checklistItemId] = res.responseValue || '';
        initialNotes[res.checklistItemId] = res.notes || '';
        initialPhotos[res.checklistItemId] = res.photoUrl || '';
        initialUrls[res.checklistItemId] = res.url || '';
      });
      setLocalResponses(initialResp);
      setLocalNotes(initialNotes);
      setLocalPhotos(initialPhotos);
      setLocalUrls(initialUrls);
    }
  }, [order]);

  // Touch Signature drawing logic
  const getTouchPos = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches[0];
    return {
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top
    };
  };

  const startDrawing = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getTouchPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    setIsDrawing(true);
  };

  const draw = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getTouchPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    setHasSignature(true);
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  // Initialize Canvas styles
  useEffect(() => {
    if (showCompleteForm && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }
    }
  }, [showCompleteForm]);

  if (isLoading || !order) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
        <span className="text-[12px] font-bold text-muted-foreground uppercase tracking-widest">Hydrating details...</span>
      </div>
    );
  }

  // Handle Mobile Photo Upload for Checklist
  const handleMobilePhotoUpload = async (itemId: string, file: File) => {
    setUploadingItemId(itemId);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploadRes = await api.post(`/work-orders/${id}/files`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const photoUrl = uploadRes.data.url;
      setLocalPhotos(prev => ({ ...prev, [itemId]: photoUrl }));

      await api.post(`/work-orders/${id}/checklist-responses`, {
        checklistItemId: itemId,
        responseValue: localResponses[itemId] || 'Incomplete',
        passed: localResponses[itemId] === 'Completed',
        notes: localNotes[itemId] || null,
        url: localUrls[itemId] || null,
        photoUrl: photoUrl
      });
      toast.success('Task photo attached');
    } catch {
      toast.error('Failed to upload task photo');
    } finally {
      setUploadingItemId(null);
    }
  };

  const handleMobileNotesBlur = async (itemId: string) => {
    try {
      await api.post(`/work-orders/${id}/checklist-responses`, {
        checklistItemId: itemId,
        responseValue: localResponses[itemId] || 'Incomplete',
        passed: localResponses[itemId] === 'Completed',
        notes: localNotes[itemId] || null,
        url: localUrls[itemId] || null,
        photoUrl: localPhotos[itemId] || null
      });
    } catch {
      // offline queue
    }
  };

  const handleMobileUrlBlur = async (itemId: string) => {
    try {
      await api.post(`/work-orders/${id}/checklist-responses`, {
        checklistItemId: itemId,
        responseValue: localResponses[itemId] || 'Incomplete',
        passed: localResponses[itemId] === 'Completed',
        notes: localNotes[itemId] || null,
        url: localUrls[itemId] || null,
        photoUrl: localPhotos[itemId] || null
      });
    } catch {
      // offline queue
    }
  };

  // Handle Checklist items updates with strict evidence validation
  const handleChecklistItemChange = async (item: any, value: string) => {
    const isFinishing = value === 'Completed' || value === 'Pass';
    if (isFinishing) {
      if (item.requireNotes && (!localNotes[item.id] || !localNotes[item.id].trim())) {
        toast.error(`"${item.task}" requires notes before marking as completed.`);
        return;
      }
      if (item.requirePhoto && !localPhotos[item.id]) {
        toast.error(`"${item.task}" requires a photo attachment before marking as completed.`);
        mobileFileInputRefs.current[item.id]?.click();
        return;
      }
      if (item.requireUrl && (!localUrls[item.id] || !localUrls[item.id].trim())) {
        toast.error(`"${item.task}" requires a reference URL before marking as completed.`);
        return;
      }
    }

    setLocalResponses(prev => ({ ...prev, [item.id]: value }));
    try {
      await api.post(`/work-orders/${id}/checklist-responses`, {
        checklistItemId: item.id,
        responseValue: value,
        notes: localNotes[item.id] || null,
        url: localUrls[item.id] || null,
        photoUrl: localPhotos[item.id] || null
      });
      toast.success('Task updated');
    } catch {
      toast.error('Offline queue: Task queued for sync');
    }
  };

  // Handle Log Time Submit
  const handleLogTime = async () => {
    const totalHours = Number(logHours) + (Number(logMinutes) / 60);
    if (totalHours <= 0) {
      toast.error('Duration must be greater than zero');
      return;
    }
    const currentWorker = users.find(u => u.userId === userLocal.id) || users[0];

    try {
      await addTimeLog.mutateAsync({
        workOrderId: id,
        data: {
          userId: currentWorker?.userOrgId || undefined,
          hoursLogged: totalHours,
          hourlyRate: currentWorker?.hourlyRate || 0,
          startTime: new Date().toISOString(),
          category: logCategory.toUpperCase().replace(' ', '_'),
          description: logDescription || 'Logged via mobile view'
        }
      });
      setLogHours(0);
      setLogMinutes(0);
      setLogDescription('');
    } catch {
      toast.error('Failed to log labor time');
    }
  };

  // Handle Log Part Submit
  const handleLogPart = async () => {
    if (!selectedPartId || partQty <= 0) {
      toast.error('Please select a part and valid quantity');
      return;
    }
    try {
      await consumePart.mutateAsync({
        workOrderId: id,
        partId: selectedPartId,
        quantity: partQty
      });
      setSelectedPartId('');
      setPartQty(1);
      toast.success('Part logged successfully');
    } catch {
      toast.error('Failed to log part usage');
    }
  };

  // Handle Sign-off Submit
  const handleCompleteWorkOrder = async () => {
    let signatureUrl = '';
    if (hasSignature && canvasRef.current) {
      signatureUrl = canvasRef.current.toDataURL();
    }

    try {
      await updateStatus.mutateAsync({
        id,
        status: 'COMPLETED',
        resolutionNotes,
        rootCauseCode: 'MAINTENANCE_COMPLETED',
        // Note: signature parameter matches endpoint
        signature: signatureUrl || undefined
      } as any);
      setShowCompleteForm(false);
      onClose();
      toast.success('Work Order Completed successfully!');
    } catch {
      toast.error('Failed to complete work order');
    }
  };

  const handleCameraCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        await uploadFile.mutateAsync({ id, file });
        toast.success('Photo uploaded');
      } catch {
        toast.error('Offline queue: Photo queued for sync');
      }
    }
  };

  const handleAddComment = async () => {
    if (!newComment.trim()) return;
    try {
      await addComment.mutateAsync({ workOrderId: id, text: newComment });
      setNewComment('');
      toast.success('Comment posted');
    } catch {
      toast.error('Failed to post comment');
    }
  };

  const content = (
    <div className="min-h-screen bg-background text-foreground pb-20">
      {/* Top Header Bar */}
      <div className="sticky top-0 z-50 bg-background/95 backdrop-blur-md px-4 py-3 border-b border-white/5 flex items-center justify-between">
        <button
          onClick={onClose}
          className="flex items-center gap-1 text-muted-foreground active:scale-95 transition-all py-1.5 pr-2 pl-1"
        >
          <ChevronLeft className="w-5 h-5" />
          <span className="text-[12px] font-black uppercase tracking-widest">Back</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="w-1.5 h-4 bg-primary rounded-full shrink-0" />
          <span className="text-[14px] font-black tracking-widest uppercase">
            {formatJobCardCode(order, departments, locations)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="p-1.5 hover:text-primary active:scale-95 text-muted-foreground rounded-lg transition-all"
            title="Print Work Order"
          >
            <Printer className="w-5 h-5" />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 hover:text-primary active:scale-95 text-muted-foreground rounded-lg transition-all"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Secondary Status & Action Row */}
      <div className="bg-card px-4 py-3 border-b border-white/5 flex flex-col gap-3">
        {(order as any).deferredUntilDate && (
          <div className="flex items-center gap-2 px-3 py-2 bg-orange-50 border border-orange-200 rounded-xl">
            <span className="text-[12px] font-black text-orange-700 uppercase tracking-tight">
              Deferred to {new Date((order as any).deferredUntilDate).toLocaleDateString()}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          {/* Status selector */}
          <div className="relative">
            <select disabled={['MANAGEMENT', 'STORE LEAD'].includes(currentUserRole || '')}
              value={order.status?.toUpperCase().replace(' ', '_')}
              onChange={(e) => {
                const status = e.target.value;
                const currentStatusNormalized = order.status?.toUpperCase().replace(' ', '_');
                if (status === 'ON_HOLD') {
                  setIsHoldReasonModalOpen(true);
                  return;
                }
                if (status === 'OPEN' && currentStatusNormalized === 'IN_PROGRESS') {
                  const confirmReopen = window.confirm(
                    "Returning this work order to 'Open' will stop the active labor timer and return the job to the backlog queue. Do you want to proceed?"
                  );
                  if (!confirmReopen) return;
                }
                updateStatus.mutate({ id, status }, {
                  onSuccess: () => {
                    toast.success(`Status updated to ${status}`);
                  }
                });
              }}
              className="flex items-center gap-2 px-3 py-2 bg-background border border-border rounded-xl text-[12px] font-black uppercase tracking-wider text-foreground outline-none cursor-pointer"
            >
              {(order.status?.toUpperCase().replace(' ', '_') !== 'IN_PROGRESS' || isManagerOrAdmin) && (
                <option value="OPEN">🟢 OPEN</option>
              )}
              <option value="IN_PROGRESS">🔵 IN PROGRESS</option>
              <option value="ON_HOLD">🟡 ON HOLD</option>
              <option value="COMPLETED">⚫ COMPLETED</option>
            </select>
          </div>

          {/* Defer or Resume Action */}
          {(order as any).deferredUntilDate ? (
            <button
              onClick={() => resumeWorkOrder.mutate(id)}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-[12px] font-black uppercase tracking-widest shadow-lg shadow-emerald-500/20 active:scale-95 transition-all"
            >
              Resume
            </button>
          ) : (
            <button
              onClick={() => setIsDeferModalOpen(true)}
              className="px-4 py-2 bg-card border border-orange-200 text-orange-600 hover:bg-orange-50 rounded-xl text-[12px] font-black uppercase tracking-widest shadow-sm active:scale-95 transition-all"
            >
              Defer
            </button>
          )}

          {/* Start/Stop Work button */}
          <button
            onClick={async () => {
              if (activeTimeLog) {
                await pauseTimer.mutateAsync(id);
              } else {
                await startTimer.mutateAsync(id);
              }
            }}
            disabled={startTimer.isPending || pauseTimer.isPending}
            title="Records manpower time automatically."
            className={cn(
              "flex items-center gap-2 px-4 py-2 border rounded-xl text-[12px] font-black transition-all shadow-sm active:scale-95 disabled:opacity-50",
              activeTimeLog
                ? "bg-rose-500/10 border-rose-500/20 text-rose-500 hover:bg-rose-500/20"
                : "bg-background border-border text-primary hover:bg-muted"
            )}
          >
            <Clock className={cn("w-3.5 h-3.5", activeTimeLog ? "text-rose-500 animate-spin" : "text-primary")} style={{ animationDuration: activeTimeLog ? '8s' : undefined }} />
            {activeTimeLog ? `Stop Work (${elapsedTime})` : 'Start Work'}
          </button>
        </div>

        {/* Quick Action Shortcuts */}
        <div className="flex items-center justify-between px-1 text-muted-foreground border-t border-white/5 pt-2 mt-1">
          <button
            onClick={() => setIsAddTimeModalOpen(true)}
            className="p-2 hover:text-primary active:scale-95 rounded-lg transition-all flex flex-col items-center gap-1"
            title="Add Time"
          >
            <Clock className="w-5 h-5 text-primary" />
            <span className="text-[9px] font-bold uppercase tracking-tight">Time</span>
          </button>

          <button
            onClick={() => setIsAddCostModalOpen(true)}
            className="p-2 hover:text-primary active:scale-95 rounded-lg transition-all flex flex-col items-center gap-1"
            title="Add Cost"
          >
            <IndianRupee className="w-5 h-5 text-emerald-500" />
            <span className="text-[9px] font-bold uppercase tracking-tight">Cost</span>
          </button>

          <button
            onClick={() => setIsAddPartModalOpen(true)}
            className="p-2 hover:text-primary active:scale-95 rounded-lg transition-all flex flex-col items-center gap-1"
            title="Add Part"
          >
            <Package className="w-5 h-5 text-amber-500" />
            <span className="text-[9px] font-bold uppercase tracking-tight">Part</span>
          </button>

          <button
            onClick={() => toggleBookmark.mutate({ id: order.id, isBookmarked: !order.isBookmarked })}
            className={cn(
              "p-2 active:scale-95 rounded-lg transition-all flex flex-col items-center gap-1",
              order.isBookmarked ? "text-yellow-500" : "hover:text-primary text-muted-foreground"
            )}
            title="Bookmark"
          >
            <Bookmark className={cn("w-5 h-5", order.isBookmarked && "fill-current")} />
            <span className="text-[9px] font-bold uppercase tracking-tight">Save</span>
          </button>

          {isManagerOrAdmin && (
            <button
              onClick={() => setIsEditModalOpen(true)}
              className="p-2 hover:text-primary active:scale-95 rounded-lg transition-all flex flex-col items-center gap-1"
              title="Edit Detail"
            >
              <Edit3 className="w-5 h-5 text-primary" />
              <span className="text-[9px] font-bold uppercase tracking-tight">Edit</span>
            </button>
          )}

          <button
            onClick={() => setIsLinkModalOpen(true)}
            className="p-2 hover:text-primary active:scale-95 rounded-lg transition-all flex flex-col items-center gap-1"
            title="Link Work Order"
          >
            <Link className="w-5 h-5 text-primary/80" />
            <span className="text-[9px] font-bold uppercase tracking-tight">Link</span>
          </button>

          <div className="relative">
            <button
              onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
              className={cn(
                "p-2 active:scale-95 rounded-lg transition-all flex flex-col items-center gap-1",
                isMoreMenuOpen ? "text-primary bg-muted" : "hover:text-primary text-muted-foreground"
              )}
              title="More Actions"
            >
              <MoreHorizontal className="w-5 h-5" />
              <span className="text-[9px] font-bold uppercase tracking-tight">More</span>
            </button>

            {isMoreMenuOpen && (
              <div className="absolute right-0 top-full mt-2 bg-background border border-border rounded-2xl shadow-2xl z-[80] py-2 w-48 animate-in fade-in slide-in-from-top-2 duration-200">
                <button
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    window.print();
                  }}
                  className="w-full text-left px-4 py-3 text-[12px] font-bold text-foreground hover:bg-muted transition-all uppercase tracking-wider flex items-center gap-2"
                >
                  <Printer className="w-4 h-4 text-muted-foreground" />
                  Print Mission
                </button>
                <button
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    setIsHoldReasonModalOpen(true);
                  }}
                  className="w-full text-left px-4 py-3 text-[12px] font-bold text-foreground hover:bg-muted transition-all uppercase tracking-wider flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  Hold Reason
                </button>
                <button
                  onClick={async () => {
                    setIsMoreMenuOpen(false);
                    try {
                      const res = await share.mutateAsync(order.id);
                      const shareUrl = res?.data?.shareUrl || `${window.location.origin}/vendor-portal/${res?.data?.token}`;
                      await navigator.clipboard.writeText(shareUrl);
                      toast.success("Share link copied!");
                    } catch {
                      toast.error("Failed to generate share link");
                    }
                  }}
                  className="w-full text-left px-4 py-3 text-[12px] font-bold text-foreground hover:bg-muted transition-all uppercase tracking-wider flex items-center gap-2"
                >
                  <Link className="w-4 h-4 text-primary/80" />
                  Share Order
                </button>
                <button
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    setIsAddSavedFileModalOpen(true);
                  }}
                  className="w-full text-left px-4 py-3 text-[12px] font-bold text-foreground hover:bg-muted transition-all uppercase tracking-wider flex items-center gap-2"
                >
                  <Box className="w-4 h-4 text-primary" />
                  Add Saved File
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Horizontal Scrollable Tabs */}
      <div className="flex border-b border-white/5 bg-card sticky top-[49px] z-40 overflow-x-auto scrollbar-hide flex-nowrap whitespace-nowrap">
        {WORK_ORDER_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={cn(
              "px-5 py-3.5 text-[11px] font-black uppercase tracking-widest relative border-b-2 transition-colors shrink-0",
              activeTab === tab.id
                ? "border-primary text-primary font-black"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content Body */}
      <div className="px-4 py-6">
        <AnimatePresence mode="wait">
          {/* 1. OVERVIEW TAB */}
          {activeTab === 'Overview' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Mobile LOTO Safety Banner */}
              {order.requiresLOTO && !order.lotoVerified && (
                <div className="p-4 rounded-2xl bg-red-500/10 border-2 border-red-500/30 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
                      <ShieldAlert className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-[9px] font-black uppercase tracking-wider text-red-500 bg-red-500/10 px-2 py-0.5 rounded">
                        OSHA 1910.147
                      </span>
                      <h4 className="text-[14px] font-black uppercase italic text-foreground mt-0.5">
                        LOTO Safety Audit Pending
                      </h4>
                    </div>
                  </div>
                  <p className="text-[12px] font-medium text-muted-foreground">
                    Hazardous energy isolation must be certified before starting work on this asset.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsLOTOWizardOpen(true)}
                    className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-2 shadow-md active:scale-95"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Perform LOTO Audit
                  </button>
                </div>
              )}

              {order.requiresLOTO && order.lotoVerified && (
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-[13px] font-black uppercase text-foreground">
                        LOTO Verified & Locked
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        Certified by {order.lotoAudit?.lockedBy?.user?.name || 'Technician'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsLOTOWizardOpen(true)}
                    className="px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 rounded-lg text-[11px] font-bold uppercase tracking-wider shrink-0"
                  >
                    View Log
                  </button>
                </div>
              )}

              <div>
                <h2 className="text-[18px] font-black uppercase tracking-tight mb-2">{order.title}</h2>
                {order.description && (
                  <p className="text-[14px] text-muted-foreground font-medium leading-relaxed bg-card border border-border p-4 rounded-2xl">
                    {order.description}
                  </p>
                )}
              </div>

              {/* Mission Metrics Summary (Mobile Friendly) */}
              <div className="bg-card rounded-2xl border border-border p-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">Spares Used</p>
                    <p className="text-[16px] font-black text-foreground mt-1">{order.partsUsed?.length || 0}</p>
                  </div>
                  <div className="w-px h-8 bg-white/5" />
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">Manpower Hours</p>
                    <p className="text-[16px] font-black text-foreground mt-1">{formatManpowerHours(totalLoggedHours)}</p>
                  </div>
                  <div className="w-px h-8 bg-white/5" />
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">Total Cost</p>
                    <p className="text-[16px] font-black text-foreground mt-1">
                      {totalCost === 0 ? '₹0' : `₹${totalCost.toFixed(2)}`}
                    </p>
                  </div>
                </div>

                <label className="cursor-pointer group shrink-0">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleCameraCapture}
                  />
                  <div className="w-12 h-12 border border-dashed border-border rounded-xl flex items-center justify-center text-muted-foreground hover:border-primary hover:text-primary transition-all">
                    <Camera className="w-5 h-5 group-hover:scale-110 transition-transform" />
                  </div>
                </label>
              </div>

              {/* Specs Grid */}
              <div className="bg-card rounded-2xl border border-border p-4 space-y-4 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Box className="w-5 h-5 text-primary/75" />
                    <div>
                      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">Asset</p>
                      <button className="text-[14px] font-black mt-1 text-primary hover:underline text-left">
                        {(order.asset as any)?.name || order.assetName || 'No Asset Assigned'}
                      </button>
                    </div>
                  </div>
                  {/* Asset status badge */}
                  <span className="px-3 py-1 bg-emerald-500/15 text-emerald-500 border border-emerald-500/10 rounded-lg text-[10px] font-bold uppercase tracking-wider shrink-0">
                    {(order.asset as any)?.status || 'OPERATION'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="w-5 h-5 text-primary/75" />
                    <div>
                      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">Priority</p>
                      <select
                        value={order.priority || 'MEDIUM'}
                        onChange={(e) => {
                          const priority = e.target.value;
                          updateWorkOrder.mutate({ id, data: { priority } }, {
                            onSuccess: () => {
                              toast.success(`Priority updated to ${priority}`);
                            }
                          });
                        }}
                        className="text-[14px] font-black mt-1 bg-transparent border-none text-primary uppercase outline-none cursor-pointer font-sans"
                      >
                        <option value="LOW">LOW</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="HIGH">HIGH</option>
                        <option value="CRITICAL">CRITICAL</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <MapPin className="w-5 h-5 text-primary/75" />
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">Sector Location</p>
                    <p className="text-[14px] font-black mt-1">{order.locationName || 'N/A'}</p>
                  </div>
                </div>

                <div
                  className={cn("flex items-center justify-between", isManagerOrAdmin && "cursor-pointer hover:opacity-80 transition-opacity")}
                  onClick={() => {
                    if (isManagerOrAdmin) {
                      setIsRescheduleModalOpen(true);
                    }
                  }}
                >
                  <div className="flex items-center gap-3">
                    <Calendar className="w-5 h-5 text-primary/75" />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">Due By</p>
                        {isManagerOrAdmin && <Edit3 className="w-3 h-3 text-primary" />}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <p className="text-[14px] font-black">
                          {order.dueDate ? new Date(order.dueDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : 'Flexible'}
                        </p>
                        {order.customFields?.originalDueDate && new Date(order.customFields.originalDueDate).toDateString() !== new Date(order.dueDate).toDateString() && (
                          <span className="text-[10px] font-bold text-amber-600 bg-amber-500/10 px-1.5 py-0.5 rounded">
                            Promised: {new Date(order.customFields.originalDueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {isManagerOrAdmin && (
                    <span className="text-[10px] font-black uppercase text-primary tracking-wider">
                      Change Due By
                    </span>
                  )}
                </div>
              </div>

              {/* Status Selector / Sign-Off button */}
              {order.status !== 'COMPLETED' && (
                <div className="pt-2">
                  <button
                    onClick={() => setShowCompleteForm(true)}
                    className="w-full py-4 bg-emerald-600 text-white rounded-xl text-[13px] font-black uppercase tracking-widest shadow-lg shadow-emerald-500/10 active:scale-95 flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    Sign-Off Work Order
                  </button>
                </div>
              )}
            </motion.div>
          )}

          {/* 2. CHECKLIST TAB */}
          {(activeTab === 'Checklist' || activeTab === 'Tasks') && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <h3 className="text-[16px] font-black uppercase tracking-tight mb-2">Checklist</h3>

              {order.checklist?.items?.length > 0 ? (
                <div className="space-y-3">
                  {(order.checklist.items || []).map((item: any, index: number) => {
                    const response = localResponses[item.id] || 'Incomplete';
                    const hasNotes = !!localNotes[item.id];
                    const hasPhoto = !!localPhotos[item.id];
                    const hasUrl = !!localUrls[item.id];

                    return (
                      <div key={item.id} className="p-4 bg-card border border-border rounded-2xl space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <h4 className="text-[14px] font-bold text-foreground leading-snug">
                            <span className="text-muted-foreground mr-1.5">{index + 1}.</span>
                            {item.task}
                          </h4>
                          <div className="flex items-center gap-1 flex-wrap shrink-0">
                            {item.isRequired && (
                              <span className="text-[8px] bg-rose-500/15 text-rose-500 border border-rose-500/10 rounded px-1.5 py-0.5 font-bold uppercase tracking-wider">
                                Req
                              </span>
                            )}
                            {item.requireNotes && (
                              <span className="text-[8px] bg-amber-500/15 text-amber-500 border border-amber-500/10 rounded px-1.5 py-0.5 font-bold uppercase tracking-wider">
                                Notes
                              </span>
                            )}
                            {item.requirePhoto && (
                              <span className="text-[8px] bg-purple-500/15 text-purple-500 border border-purple-500/10 rounded px-1.5 py-0.5 font-bold uppercase tracking-wider">
                                Photo
                              </span>
                            )}
                            {item.requireUrl && (
                              <span className="text-[8px] bg-blue-500/15 text-blue-500 border border-blue-500/10 rounded px-1.5 py-0.5 font-bold uppercase tracking-wider">
                                URL
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Input options based on type */}
                        <div className="relative">
                          {item.dataType === 'PASS_FAIL' || item.dataType === 'MULTIPLE_CHOICE' ? (
                            <select
                              value={response}
                              onChange={(e) => handleChecklistItemChange(item, e.target.value)}
                              className="w-full h-11 bg-muted border border-border rounded-xl px-4 text-[13px] font-bold text-foreground outline-none cursor-pointer"
                            >
                              <option value="Incomplete">Incomplete</option>
                              <option value="Completed">Completed</option>
                              <option value="Pass">Pass</option>
                              <option value="Fail">Fail</option>
                              <option value="On Hold">On Hold</option>
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={response}
                              onChange={(e) => setLocalResponses(prev => ({ ...prev, [item.id]: e.target.value }))}
                              onBlur={(e) => handleChecklistItemChange(item, e.target.value)}
                              placeholder="Record reading value..."
                              className="w-full h-11 bg-muted border border-border rounded-xl px-4 text-[13px] font-bold text-foreground outline-none"
                            />
                          )}
                        </div>

                        {/* Mobile Notes Input */}
                        {(item.requireNotes || hasNotes) && (
                          <div className="space-y-1 pt-1">
                            <label className="text-[10px] font-bold text-muted-foreground uppercase flex items-center justify-between">
                              <span className="flex items-center gap-1">
                                <FileText className="w-3 h-3 text-amber-500" />
                                Task Notes
                              </span>
                              {item.requireNotes && <span className="text-amber-500 font-bold">* Required</span>}
                            </label>
                            <textarea
                              value={localNotes[item.id] || ''}
                              onChange={(e) => setLocalNotes(prev => ({ ...prev, [item.id]: e.target.value }))}
                              onBlur={() => handleMobileNotesBlur(item.id)}
                              placeholder={item.requireNotes ? "Notes are required for this task..." : "Add task notes..."}
                              rows={2}
                              className={cn(
                                "w-full bg-muted border rounded-xl p-2.5 text-[12px] font-medium outline-none",
                                item.requireNotes && !localNotes[item.id]?.trim() ? "border-amber-500/50" : "border-border"
                              )}
                            />
                          </div>
                        )}

                        {/* Mobile Photo Upload Input */}
                        {(item.requirePhoto || hasPhoto) && (
                          <div className="space-y-1 pt-1">
                            <label className="text-[10px] font-bold text-muted-foreground uppercase flex items-center justify-between">
                              <span className="flex items-center gap-1">
                                <Camera className="w-3 h-3 text-purple-500" />
                                Task Photo
                              </span>
                              {item.requirePhoto && <span className="text-purple-500 font-bold">* Required</span>}
                            </label>
                            {localPhotos[item.id] ? (
                              <div className="relative w-28 h-20 rounded-xl overflow-hidden border border-border group">
                                <img src={localPhotos[item.id]} alt="Attachment" className="w-full h-full object-cover" />
                                <a href={localPhotos[item.id]} target="_blank" rel="noreferrer" className="absolute top-1 right-1 p-1 bg-black/60 text-white rounded">
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            ) : (
                              <div
                                onClick={() => mobileFileInputRefs.current[item.id]?.click()}
                                className={cn(
                                  "p-2.5 border-2 border-dashed rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all",
                                  item.requirePhoto ? "border-purple-500/40 bg-purple-500/5 text-purple-600" : "border-border text-muted-foreground"
                                )}
                              >
                                {uploadingItemId === item.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Camera className="w-4 h-4" />
                                )}
                                <span className="text-[11px] font-bold">
                                  {uploadingItemId === item.id ? "Uploading..." : item.requirePhoto ? "Upload Required Photo" : "Attach Photo"}
                                </span>
                              </div>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              ref={(el) => { mobileFileInputRefs.current[item.id] = el; }}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleMobilePhotoUpload(item.id, file);
                              }}
                              className="hidden"
                            />
                          </div>
                        )}

                        {/* Mobile URL Input */}
                        {(item.requireUrl || hasUrl) && (
                          <div className="space-y-1 pt-1">
                            <label className="text-[10px] font-bold text-muted-foreground uppercase flex items-center justify-between">
                              <span className="flex items-center gap-1">
                                <Link className="w-3 h-3 text-blue-500" />
                                Reference URL
                              </span>
                              {item.requireUrl && <span className="text-blue-500 font-bold">* Required</span>}
                            </label>
                            <div className="relative">
                              <input
                                type="text"
                                value={localUrls[item.id] || ''}
                                onChange={(e) => setLocalUrls(prev => ({ ...prev, [item.id]: e.target.value }))}
                                onBlur={() => handleMobileUrlBlur(item.id)}
                                placeholder="https://..."
                                className={cn(
                                  "w-full h-9 bg-muted border rounded-xl px-3 pr-8 text-[12px] font-medium outline-none",
                                  item.requireUrl && !localUrls[item.id]?.trim() ? "border-blue-500/50" : "border-border"
                                )}
                              />
                              {localUrls[item.id] && (
                                <a href={localUrls[item.id]} target="_blank" rel="noreferrer" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-primary">
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-12 border-2 border-dashed border-border rounded-3xl text-center flex flex-col items-center justify-center gap-2">
                  <AlertTriangle className="w-7 h-7 text-muted-foreground opacity-30" />
                  <p className="text-[12px] font-bold text-muted-foreground uppercase tracking-widest">No active checklists</p>
                </div>
              )}
            </motion.div>
          )}

          {/* 3. MANPOWER TAB */}
          {(activeTab === 'Manpower' || activeTab === 'Labor') && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <div className="flex justify-between items-center pb-2 border-b border-white/5">
                <h3 className="text-[16px] font-black uppercase tracking-tight">Manpower Hours</h3>
                <button
                  onClick={() => setIsAddTimeModalOpen(true)}
                  className="px-4 py-2 bg-primary text-primary-foreground text-[11px] font-black uppercase tracking-wider rounded-xl active:scale-95 transition-all flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5" />
                  Add Time
                </button>
              </div>

              <div className="space-y-3">
                {(order.timeLogs || []).map((log: any) => {
                  const workerName = log.user?.user?.name || log.user?.name || 'Technician';
                  const durationStr = formatManpowerHours(Number(log.hoursLogged || 0));
                  const costVal = Number(log.totalCost || 0);

                  return (
                    <div key={log.id} className="p-4 bg-card border border-border rounded-2xl flex justify-between items-center shadow-sm">
                      <div>
                        <p className="text-[14px] font-bold text-foreground">{workerName}</p>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-widest mt-0.5">
                          {log.startTime ? new Date(log.startTime).toLocaleDateString() : 'N/A'} • {log.category?.replace('_', ' ') || 'Wrench Time'}
                        </p>
                        {log.description && <p className="text-[11px] text-muted-foreground/80 mt-1 italic">"{log.description}"</p>}
                      </div>
                      <div className="text-right">
                        <p className="text-[14px] font-black text-foreground">{durationStr} hrs</p>
                        {costVal > 0 && <p className="text-[11px] text-emerald-500 font-bold mt-0.5">₹{costVal.toFixed(2)}</p>}
                      </div>
                    </div>
                  );
                })}

                {(!order.timeLogs || order.timeLogs.length === 0) && (
                  <div className="py-12 border border-border border-dashed rounded-3xl text-center text-muted-foreground/60 italic text-[12px] font-bold uppercase tracking-widest">
                    No manpower hours logged yet.
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* 4. SPARES TAB */}
          {(activeTab === 'Spares' || activeTab === 'Parts') && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <div className="flex justify-between items-center pb-2 border-b border-white/5">
                <h3 className="text-[16px] font-black uppercase tracking-tight">Spares Used</h3>
                <button
                  onClick={() => setIsAddPartModalOpen(true)}
                  className="px-4 py-2 bg-primary text-primary-foreground text-[11px] font-black uppercase tracking-wider rounded-xl active:scale-95 transition-all flex items-center gap-1.5"
                >
                  <Package className="w-3.5 h-3.5" />
                  Add Spare
                </button>
              </div>

              <div className="space-y-3">
                {(order.partsUsed || []).map((part: any) => {
                  const unitCost = Number(part.unitCost || 0);
                  const qty = Number(part.quantity || 0);
                  const partTotalCost = Number(part.totalCost || unitCost * qty);

                  return (
                    <div key={part.id} className="p-4 bg-card border border-border rounded-2xl flex justify-between items-center shadow-sm">
                      <div>
                        <p className="text-[14px] font-bold text-foreground">{part.part?.name || 'Unknown Part'}</p>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-widest mt-0.5">
                          {part.part?.partNumber || 'No Ref'} • {part.part?.location?.name || 'No Location'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[14px] font-black text-foreground">Qty: {qty}</p>
                        <p className="text-[11px] text-emerald-500 font-bold mt-0.5">₹{partTotalCost.toFixed(2)}</p>
                      </div>
                    </div>
                  );
                })}

                {(!order.partsUsed || order.partsUsed.length === 0) && (
                  <div className="py-12 border border-border border-dashed rounded-3xl text-center text-muted-foreground/60 italic text-[12px] font-bold uppercase tracking-widest">
                    No spares used yet.
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* 5. COST TAB */}
          {(activeTab === 'Cost' || activeTab === 'Costs') && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              {/* Cost Reconciliation Breakdown Card */}
              <div className="p-4 bg-card border border-border rounded-2xl space-y-3 shadow-sm">
                <h4 className="text-[12px] font-black uppercase tracking-wider text-muted-foreground">Cost Breakdown (₹)</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-muted/40 rounded-xl border border-border/50">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase">Spares Cost</span>
                    <p className="text-[15px] font-black text-foreground mt-0.5">
                      ₹{((order.partsUsed || []).reduce((acc: number, p: any) => acc + Number(p.totalCost || 0), 0)).toFixed(2)}
                    </p>
                  </div>
                  <div className="p-3 bg-muted/40 rounded-xl border border-border/50">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase">Manpower Cost</span>
                    <p className="text-[15px] font-black text-foreground mt-0.5">
                      ₹{((order.timeLogs || []).reduce((acc: number, l: any) => acc + Number(l.totalCost || 0), 0)).toFixed(2)}
                    </p>
                  </div>
                  <div className="p-3 bg-muted/40 rounded-xl border border-border/50">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase">Vendor / Expenses</span>
                    <p className="text-[15px] font-black text-foreground mt-0.5">
                      ₹{(((order as any).expenses || []).reduce((acc: number, e: any) => acc + Number(e.amount || 0), 0)).toFixed(2)}
                    </p>
                  </div>
                  <div className="p-3 bg-primary/10 rounded-xl border border-primary/20">
                    <span className="text-[10px] font-black text-primary uppercase">Total Job Cost</span>
                    <p className="text-[15px] font-black text-primary mt-0.5">
                      ₹{totalCost.toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-white/5">
                <h3 className="text-[16px] font-black uppercase tracking-tight">Expenses</h3>
                <button
                  onClick={() => setIsAddCostModalOpen(true)}
                  className="px-4 py-2 bg-primary text-primary-foreground text-[11px] font-black uppercase tracking-wider rounded-xl active:scale-95 transition-all flex items-center gap-1.5"
                >
                  <IndianRupee className="w-3.5 h-3.5" />
                  Add Cost
                </button>
              </div>

              <div className="space-y-3">
                {((order as any).expenses || []).map((expense: any) => (
                  <div key={expense.id} className="p-4 bg-card border border-border rounded-2xl flex justify-between items-center shadow-sm">
                    <div>
                      <p className="text-[14px] font-bold text-foreground">{expense.description || 'Miscellaneous Expense'}</p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-widest mt-0.5">
                        {new Date(expense.createdAt).toLocaleDateString()} • {expense.category || 'Maintenance Expense'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[14px] font-black text-foreground">₹{Number(expense.amount || 0).toFixed(2)}</p>
                    </div>
                  </div>
                ))}

                {(!((order as any).expenses) || (order as any).expenses.length === 0) && (
                  <div className="py-12 border border-border border-dashed rounded-3xl text-center text-muted-foreground/60 italic text-[12px] font-bold uppercase tracking-widest">
                    No additional expenses logged yet.
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* 6. DOCUMENTS TAB */}
          {(activeTab === 'Documents' || activeTab === 'Files') && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <div className="flex justify-between items-center pb-2 border-b border-white/5">
                <div>
                  <h3 className="text-[16px] font-black uppercase tracking-tight">Documents and Photos</h3>
                  <p className="text-[11px] text-muted-foreground font-medium">Drawings, photos and reports for this job.</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setIsAddSavedFileModalOpen(true)}
                    className="px-3 py-2 bg-card border border-border text-muted-foreground text-[10px] font-black uppercase tracking-wider rounded-xl active:scale-95 transition-all"
                  >
                    From Saved
                  </button>
                  <label className="cursor-pointer">
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleCameraCapture}
                    />
                    <div className="px-3 py-2 bg-primary text-primary-foreground text-[10px] font-black uppercase tracking-wider rounded-xl active:scale-95 transition-all flex items-center gap-1">
                      <Camera className="w-3 h-3" />
                      Upload
                    </div>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {(order.files || []).map((file: any) => (
                  <div key={file.id} className="relative aspect-square rounded-2xl border border-border overflow-hidden bg-card flex flex-col justify-end group">
                    <a href={file.url} target="_blank" rel="noreferrer" className="absolute inset-0 z-0 flex items-center justify-center">
                      {file.mimeType?.startsWith('image/') ? (
                        <img src={file.url} alt={file.filename} className="w-full h-full object-cover" />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-muted-foreground/50 p-2 text-center">
                          <FileText className="w-12 h-12 mb-1 text-primary" />
                          <span className="text-[10px] font-bold uppercase text-primary/80">Tap to Open</span>
                        </div>
                      )}
                    </a>
                    <div className="absolute inset-x-0 bottom-0 bg-background/80 p-2.5 flex items-center justify-between gap-1.5 backdrop-blur-sm z-10">
                      <a href={file.url} target="_blank" rel="noreferrer" className="text-[11px] font-black text-white truncate flex-1 uppercase tracking-tight hover:underline flex items-center gap-1">
                        <span className="truncate">{file.filename}</span>
                      </a>
                      <div className="flex items-center gap-1 shrink-0">
                        <a href={file.url} target="_blank" rel="noreferrer" className="p-1 bg-slate-800 rounded text-blue-400">
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          onClick={() => {
                            if (window.confirm('Delete file?')) {
                              removeFile.mutate({ id, fileId: file.id });
                            }
                          }}
                          className="p-1 bg-slate-800 rounded text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {(!order.files || order.files.length === 0) && (
                  <div className="col-span-2 py-12 border border-border border-dashed rounded-3xl text-center text-muted-foreground/60 italic text-[12px] font-bold uppercase tracking-widest">
                    No files uploaded yet.
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* 7. HISTORY TAB */}
          {(activeTab === 'History' || activeTab === 'Activity') && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <h3 className="text-[16px] font-black uppercase tracking-tight">History</h3>

              <div className="space-y-4 max-h-[350px] overflow-y-auto pr-1">
                {/* Cornerstone event */}
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center text-[11px] font-black shrink-0 italic">
                    {(order as any).creator?.name?.[0] || 'S'}
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                      {(order as any).creator?.name || 'System Agent'} • {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : ''}
                    </p>
                    <p className="text-[13px] font-bold text-foreground mt-0.5">Mission Established: {order.title}</p>
                  </div>
                </div>

                {/* Status history */}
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
                    <div key={`hist-${idx}`} className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-[12px] font-black text-slate-400 shrink-0 uppercase">
                        {history.user?.name?.[0] || 'U'}
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                          {history.user?.name || 'System Agent'} • {new Date(history.createdAt).toLocaleDateString()}
                        </p>
                        <p className="text-[13px] font-bold text-foreground mt-0.5">
                          Status Changed: <span className="text-primary">{fromLabel}</span> → <span className="text-emerald-500">{toLabel}</span>
                        </p>
                        {deferReason && (
                          <p className="text-[12px] font-semibold text-amber-600/90 italic mt-0.5">
                            Reason: {deferReason}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Comments */}
                {[...(order.comments || [])].sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()).map((comment: any, idx: number) => {
                  const initials = comment.user?.name ? comment.user.name.split(' ').map((n: string) => n[0]).join('').toUpperCase() : 'US';
                  const isSelf = comment.user?.userId === userLocal.id;

                  return (
                    <div
                      key={`comment-${idx}`}
                      className={cn(
                        "flex items-start gap-2.5 max-w-[85%] rounded-2xl p-3 text-[13px]",
                        isSelf
                          ? "bg-primary text-primary-foreground ml-auto"
                          : "bg-muted text-foreground"
                      )}
                    >
                      {!isSelf && (
                        <div className="w-6 h-6 rounded-full bg-slate-700 text-white flex items-center justify-center text-[10px] font-black shrink-0">
                          {initials}
                        </div>
                      )}
                      <div>
                        <p className="font-bold text-[10px] opacity-60 leading-none mb-1">
                          {comment.user?.name || 'Worker'}
                        </p>
                        <p className="font-medium leading-relaxed">{comment.text}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add comment */}
              <div className="flex gap-2 pt-2">
                <input
                  type="text"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Post brief report or question..."
                  className="flex-1 h-11 bg-muted border border-border rounded-xl px-4 text-[13px] font-bold outline-none"
                />
                <button
                  onClick={handleAddComment}
                  disabled={!newComment.trim()}
                  className="w-11 h-11 bg-primary text-primary-foreground rounded-xl flex items-center justify-center shadow-lg shadow-primary/10 active:scale-95 disabled:opacity-50 transition-all shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* 8. RELATED TAB */}
          {(activeTab === 'Related' || activeTab === 'Links') && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <div className="flex justify-between items-center pb-2 border-b border-white/5">
                <h3 className="text-[16px] font-black uppercase tracking-tight">Related Request & Linked Jobs</h3>
                <button
                  onClick={() => setIsLinkModalOpen(true)}
                  className="px-4 py-2 bg-primary text-primary-foreground text-[11px] font-black uppercase tracking-wider rounded-xl active:scale-95 transition-all flex items-center gap-1.5"
                >
                  <Link className="w-3.5 h-3.5" />
                  Link Order
                </button>
              </div>

              {(order.requestId || order.request) && (
                <div className="p-4 bg-primary/5 border border-primary/20 rounded-2xl space-y-1 shadow-sm">
                  <span className="text-[9px] font-black uppercase text-primary tracking-widest">Originated Request</span>
                  <p className="text-[14px] font-black text-foreground">
                    {order.request?.requestCode || (order.request ? formatRequestCode(order.request) : 'Maintenance Request')}
                  </p>
                  <p className="text-[12px] text-muted-foreground font-medium">{order.request?.title || order.title}</p>
                </div>
              )}

              <div className="space-y-3">
                {[...(order.linkedWorkOrders || []), ...(order.linkedFromOrders || [])].map((link: any) => {
                  const target = link.targetWorkOrder || link.sourceWorkOrder;
                  const isSource = !!link.targetWorkOrder;
                  return (
                    <div key={link.id} className="p-4 bg-card border border-border rounded-2xl flex items-center justify-between shadow-sm">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-muted flex items-center justify-center text-[11px] font-black text-muted-foreground">
                          #{String(target.workOrderNo || '').padStart(3, '0')}
                        </div>
                        <div>
                          <p className="text-[13px] font-bold text-foreground">{target.title}</p>
                          <p className="text-[10px] text-primary font-bold uppercase tracking-widest mt-0.5">
                            {isSource ? `→ ${link.linkType || 'RELATED'}` : `← ${link.linkType || 'RELATED'}`}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          if (confirm('Revoke this association?')) {
                            removeLink.mutate(link.id);
                          }
                        }}
                        className="p-2 text-slate-300 hover:text-rose-500 rounded-lg transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}

                {(!order.linkedWorkOrders?.length && !order.linkedFromOrders?.length) && (
                  <div className="py-12 border border-border border-dashed rounded-3xl text-center text-muted-foreground/60 italic text-[12px] font-bold uppercase tracking-widest">
                    No work orders linked yet.
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* 9. VENDOR TAB */}
          {(activeTab === 'Vendor' || activeTab === 'Provider Portal') && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-white/5">
                <h3 className="text-[16px] font-black uppercase tracking-tight">Vendor</h3>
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
                  <div className="w-11 h-6 bg-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-card after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                </div>
              </div>

              {order.isShared && order.shareToken && (
                <div className="p-4 bg-primary/10 border border-primary/20 rounded-2xl space-y-3">
                  <div>
                    <h4 className="text-[12px] font-black text-primary uppercase tracking-widest">Collaborator Access Link</h4>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Share with external agents for secure updates.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 px-3 py-2 bg-background border border-border rounded-xl text-[12px] font-bold text-muted-foreground truncate shadow-inner">
                      {window.location.origin}/public/wo/{order.shareToken}
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(`${window.location.origin}/public/wo/${order.shareToken}`);
                        toast.success('Link copied!');
                      }}
                      className="px-4 py-2 bg-primary text-primary-foreground rounded-xl text-[11px] font-black uppercase tracking-wider transition-all active:scale-95"
                    >
                      Copy
                    </button>
                  </div>
                </div>
              )}

              <div className="p-6 bg-card border border-border rounded-2xl text-center space-y-2">
                <h4 className="text-[14px] font-black text-foreground uppercase tracking-tight">Outside Vendor / OEM Collaboration</h4>
                <p className="text-[12px] text-muted-foreground leading-relaxed">
                  Outside vendor or OEM work: quotation, visit report, invoice. Enable the collaborator portal link above to share with external technicians without requiring system login.
                </p>
              </div>
            </motion.div>
          )}

          {/* 10. WORK PERMIT TAB */}
          {(activeTab === 'Work Permit' || activeTab === 'Permits') && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <div className="pb-2 border-b border-white/5 space-y-1">
                <h3 className="text-[16px] font-black uppercase tracking-tight">Work Permit (PTW)</h3>
                <p className="text-[11px] text-muted-foreground font-medium">
                  Hot work, work at height, electrical isolation / LOTO. Common safety requirement in Indian plants.
                </p>
              </div>

              <div className="p-4 bg-card border border-border rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-primary" />
                    <span className="text-[13px] font-black uppercase">LOTO Safety Audit</span>
                  </div>
                  <span className={cn(
                    "px-2.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider",
                    order.lotoVerified ? "bg-emerald-500/15 text-emerald-500" : "bg-amber-500/15 text-amber-500"
                  )}>
                    {order.lotoVerified ? 'Verified' : 'Audit Required'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsLOTOWizardOpen(true)}
                  className="w-full py-2.5 bg-primary text-primary-foreground text-xs font-black uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm active:scale-95"
                >
                  <Lock className="w-3.5 h-3.5" />
                  {order.lotoVerified ? 'Review LOTO Protocol' : 'Perform LOTO Audit'}
                </button>
              </div>

              <div className="p-8 border border-dashed border-border rounded-2xl text-center space-y-2">
                <p className="text-[13px] font-bold text-foreground">No Permits Linked</p>
                <p className="text-[11px] text-muted-foreground max-w-xs mx-auto">
                  If this mission requires a Permit to Work (PTW), you must request it before starting work.
                </p>
              </div>
            </motion.div>
          )}

          {/* 11. ROOT CAUSE TAB */}
          {activeTab === 'Root Cause' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="pb-6"
            >
              <RootCauseAnalysisWorkspace
                order={order}
                canEdit={order.status !== 'COMPLETED' && order.status !== 'CLOSED'}
                onUpdate={() => {
                  queryClient.invalidateQueries({ queryKey: ['workOrder', id] });
                  queryClient.invalidateQueries({ queryKey: ['workOrders'] });
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Signature & Sign-Off slide-up Dialog */}
      <AnimatePresence>
        {showCompleteForm && (
          <div className="fixed inset-0 z-[100] flex items-end justify-center">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCompleteForm(false)}
              className="absolute inset-0 bg-background/60 backdrop-blur-sm"
            />

            {/* Modal Body */}
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="relative w-full max-w-md bg-card border-t border-border rounded-t-[32px] p-6 space-y-6 shadow-2xl z-10 pb-safe-bottom"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[18px] font-black uppercase tracking-tight flex items-center gap-2">
                  <FileSignature className="w-5 h-5 text-emerald-500" />
                  Sign-Off Mission
                </h3>
                <button
                  onClick={() => setShowCompleteForm(false)}
                  className="px-3 py-1 bg-muted text-muted-foreground rounded-lg text-[10px] font-bold uppercase tracking-wider"
                >
                  Cancel
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Closeout Resolution Notes</label>
                <textarea
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Summarize changes, maintenance actions, or findings..."
                  className="w-full min-h-[90px] p-4 bg-muted border border-border rounded-2xl text-[14px] font-bold outline-none resize-none"
                />
              </div>

              {order.signatureRequired && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Draw Hand Signature</label>
                    {hasSignature && (
                      <button
                        onClick={clearSignature}
                        className="text-[10px] font-black text-rose-500 hover:text-rose-600 uppercase tracking-widest flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Clear
                      </button>
                    )}
                  </div>

                  {/* Touch Signature Canvas */}
                  <div className="border border-dashed border-border rounded-2xl overflow-hidden bg-muted h-[150px] relative">
                    <canvas
                      ref={canvasRef}
                      width={350}
                      height={150}
                      onTouchStart={startDrawing}
                      onTouchMove={draw}
                      onTouchEnd={stopDrawing}
                      className="w-full h-full cursor-crosshair touch-none"
                    />
                    {!hasSignature && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-muted-foreground/45 text-[11px] font-bold uppercase tracking-widest">
                        Sign with finger here
                      </div>
                    )}
                  </div>
                </div>
              )}

              <button
                onClick={handleCompleteWorkOrder}
                disabled={!resolutionNotes.trim()}
                className={cn(
                  "w-full py-4 text-white rounded-xl text-[13px] font-black uppercase tracking-widest shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50",
                  resolutionNotes.trim()
                    ? "bg-emerald-600 shadow-emerald-500/10"
                    : "bg-muted text-muted-foreground cursor-not-allowed border border-border shadow-none"
                )}
              >
                <Check className="w-4 h-4" />
                Submit Verification
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <HoldReasonModal
        isOpen={isHoldReasonModalOpen}
        onClose={() => setIsHoldReasonModalOpen(false)}
        onSubmit={(reason) => {
          updateStatus.mutate({ id, status: 'ON_HOLD', onHoldReason: reason }, {
            onSuccess: () => {
              toast.success(`Status updated to ON_HOLD`);
            }
          });
        }}
      />
      <DeferWorkOrderModal
        isOpen={isDeferModalOpen}
        onClose={() => setIsDeferModalOpen(false)}
        onSubmit={(data) => {
          deferWorkOrder.mutate({ id, data });
        }}
      />

      <AddTimeModal
        isOpen={isAddTimeModalOpen}
        onClose={() => setIsAddTimeModalOpen(false)}
        workOrderId={order.id}
        defaultWorkerId={order.assignedToId}
      />

      <AddCostModal
        isOpen={isAddCostModalOpen}
        onClose={() => setIsAddCostModalOpen(false)}
        workOrderId={order.id}
        defaultUserId={order.assignedToId}
      />

      <AddPartModal
        isOpen={isAddPartModalOpen}
        onClose={() => setIsAddPartModalOpen(false)}
        workOrderId={order.id}
        onPartsAdded={() => setActiveTab('ACTIONS')}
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
        workOrderId={order.id}
      />

      <LOTOWizard
        isOpen={isLOTOWizardOpen}
        onClose={() => setIsLOTOWizardOpen(false)}
        onComplete={handleLOTOComplete}
        workOrderTitle={order.title}
        isAlreadyVerified={Boolean(order.lotoVerified)}
        initialData={order.lotoAudit}
      />

      <RescheduleJobCardModal
        isOpen={isRescheduleModalOpen}
        onClose={() => setIsRescheduleModalOpen(false)}
        workOrder={order}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['workOrder', id] });
          queryClient.invalidateQueries({ queryKey: ['workOrders'] });
        }}
      />
    </div>
  );

  if (asOverlay) {
    return (
      <div className="fixed inset-0 z-[500] bg-background overflow-y-auto">
        {content}
      </div>
    );
  }

  return content;
};
