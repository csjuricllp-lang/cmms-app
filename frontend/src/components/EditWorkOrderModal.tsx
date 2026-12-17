import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
    X, ChevronDown, Search, Plus,
    Wrench, Calendar, Trash2, AlertCircle,
    Clock, ImageIcon, Edit3, Type, Box,
    Link as LinkIcon, FileSignature, Barcode, Gauge, Check,
    ClipboardList, GripVertical, User as UserIcon, FileText,
    Paperclip, Upload, File
} from 'lucide-react';
import { cn } from '../lib/utils';
import { 
    useAssets, useLocations, useUsers, useTeams, usePurchaseOrders, useParts, useCategories, useChecklists, useVendors, useCustomers
} from '../hooks/useData';
import { AssigneePicker, type AssigneeOption } from './AssigneePicker';
import { getTechnicianShiftStatus } from '../utils/shiftUtils';
import type { Asset, Location, User, Team, Checklist } from '../types';
import { useWorkOrders } from '../hooks/useWorkOrders';
import { type WorkOrderSync } from '../lib/db';
import { toast } from 'react-hot-toast';
import { AnimatePresence, Reorder } from 'framer-motion';
import { PartInspector } from './PartInspector';
import { api } from '../lib/api';

interface EditWorkOrderModalProps {
    isOpen: boolean;
    onClose: () => void;
    workOrder: WorkOrderSync;
}

const getInitialTasks = (wo: any) => {
    if (wo?.tasks && Array.isArray(wo.tasks) && wo.tasks.length > 0) {
        return wo.tasks.map((t: any) => ({
            id: t.id || crypto.randomUUID(),
            text: t.task || t.text || '',
            type: t.dataType || t.type || 'Inspection',
            status: t.status || 'Todo',
            isRequired: !!t.isRequired,
            requirements: {
                notes: !!(t.requireNotes || t.requirements?.notes),
                photo: !!(t.requirePhoto || t.requirements?.photo),
                url: !!(t.requireUrl || t.requirements?.url),
                signature: !!(t.requireSignature || t.requirements?.signature),
                reading: !!(t.requireReading || t.requirements?.reading),
                barcode: !!(t.requireBarcode || t.requirements?.barcode)
            },
            assetId: t.assetId || null,
            assignedToId: t.assignedToId || null,
            instruction: t.instruction || '',
            instructionPhotos: Array.isArray(t.instructionPhotos) ? t.instructionPhotos : [],
            instructionUrlTitle: t.instructionUrlTitle || '',
            instructionUrl: t.instructionUrl || '',
            isExpanded: false
        }));
    }
    if (wo?.checklist?.items && Array.isArray(wo.checklist.items) && wo.checklist.items.length > 0) {
        return wo.checklist.items.map((item: any) => ({
            id: item.id || crypto.randomUUID(),
            text: item.task || item.text || '',
            type: item.dataType || item.type || 'Inspection',
            status: item.status || 'Todo',
            isRequired: !!item.isRequired,
            requirements: {
                notes: !!(item.requireNotes || item.requirements?.notes),
                photo: !!(item.requirePhoto || item.requirements?.photo),
                url: !!(item.requireUrl || item.requirements?.url),
                signature: !!(item.requireSignature || item.requirements?.signature),
                reading: !!(item.requireReading || item.requirements?.reading),
                barcode: !!(item.requireBarcode || item.requirements?.barcode)
            },
            assetId: item.assetId || null,
            assignedToId: item.assignedToId || null,
            instruction: item.instruction || '',
            instructionPhotos: Array.isArray(item.instructionPhotos) ? item.instructionPhotos : [],
            instructionUrlTitle: item.instructionUrlTitle || '',
            instructionUrl: item.instructionUrl || '',
            isExpanded: false
        }));
    }
    return [];
};

const getInitialParts = (wo: any) => {
    if (wo?.plannedParts && Array.isArray(wo.plannedParts) && wo.plannedParts.length > 0) {
        return wo.plannedParts.map((p: any) => ({
            partId: p.partId || p.part?.id || p.id,
            name: p.part?.name || p.name || 'Unknown Part',
            quantity: Number(p.quantity) || 1,
            unitCost: Number(p.unitCost || p.part?.cost || 0),
            part: p.part || p
        }));
    }
    if (wo?.parts && Array.isArray(wo.parts) && wo.parts.length > 0) {
        return wo.parts.map((p: any) => ({
            partId: p.partId || p.part?.id || p.id,
            name: p.part?.name || p.name || 'Unknown Part',
            quantity: Number(p.quantity) || 1,
            unitCost: Number(p.unitCost || p.part?.cost || 0),
            part: p.part || p
        }));
    }
    if (wo?.partsUsed && Array.isArray(wo.partsUsed) && wo.partsUsed.length > 0) {
        return wo.partsUsed.map((p: any) => ({
            partId: p.partId || p.part?.id || p.id,
            name: p.part?.name || p.name || 'Unknown Part',
            quantity: Number(p.quantity) || 1,
            unitCost: Number(p.unitCost || p.part?.cost || 0),
            part: p.part || p
        }));
    }
    return [];
};

export const EditWorkOrderModal: React.FC<EditWorkOrderModalProps> = ({ isOpen, onClose, workOrder }) => {
    // Current user role verification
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

    const { updateWorkOrder, uploadFile: uploadWorkOrderFile } = useWorkOrders({ enabled: false });
    const { data: assets = [] } = useAssets();
    const { data: locations = [] } = useLocations();
    const { data: users = [] } = useUsers();
    const { data: teams = [] } = useTeams();
    const isLocked = !!(workOrder as any)?.signatureUrl || !!(workOrder as any)?.signedById;
    const { data: purchaseOrders = [] } = usePurchaseOrders();
    const { data: allParts = [] } = useParts();
    const { data: orgCategories = [] } = useCategories('WORK_ORDER');
    const { data: checklistsRes = [] } = useChecklists();
    const checklists: Checklist[] = Array.isArray(checklistsRes) ? checklistsRes : (checklistsRes as any)?.items || [];

    // Form State
    const [title, setTitle] = useState(workOrder?.title || '');
    const [description, setDescription] = useState(workOrder?.description || '');
    const [category, setCategory] = useState(workOrder?.category || 'Corrective');
    const [priority, setPriority] = useState(workOrder?.priority || 'Medium');
    const [selectedAssetId, setSelectedAssetId] = useState<string | null>(workOrder?.assetId || null);
    const [selectedLocationId, setSelectedLocationId] = useState<string | null>(workOrder?.locationId || null);
    
    // Date formatting for input type="datetime-local" (YYYY-MM-DDTHH:mm) in local timezone
    const formatDateForInput = (dateStr?: string) => {
        if (!dateStr) return '';
        const date = new Date(dateStr);
        const offset = date.getTimezoneOffset();
        const localDate = new Date(date.getTime() - offset * 60 * 1000);
        return localDate.toISOString().slice(0, 16);
    };

    const [startDate, setStartDate] = useState(formatDateForInput(workOrder?.startDate));
    const [dueDate, setDueDate] = useState(formatDateForInput(workOrder?.dueDate));
    const [duration, setDuration] = useState<number | ''>(workOrder?.estimatedHours || '');
    const [primaryAssigneeId, setPrimaryAssigneeId] = useState<string | null>(workOrder?.assignedToId || null);
    const [selectedVendorId, setSelectedVendorId] = useState<string | null>(workOrder?.vendorId || null);
    const [primaryAssigneeDisplay, setPrimaryAssigneeDisplay] = useState<AssigneeOption | null>(null);
    const [teamId, setTeamId] = useState<string | null>(workOrder?.assignedTeamId || null);
    const [additionalAssignees, setAdditionalAssignees] = useState<AssigneeOption[]>([]);
    
    const [photos, setPhotos] = useState<File[]>([]);
    const photoInputRef = useRef<HTMLInputElement>(null);
    const [documents, setDocuments] = useState<File[]>([]);
    const documentInputRef = useRef<HTMLInputElement>(null);

    // Checklist & Tasks State
    const [selectedChecklistId, setSelectedChecklistId] = useState<string | null>(
        workOrder?.checklistId || (workOrder?.checklist as any)?.id || null
    );
    const [checklistSearch, setChecklistSearch] = useState('');
    const [tasks, setTasks] = useState<any[]>(() => getInitialTasks(workOrder));
    const [activeAssetDropdownTaskId, setActiveAssetDropdownTaskId] = useState<string | null>(null);
    const [activeUserDropdownTaskId, setActiveUserDropdownTaskId] = useState<string | null>(null);
    const [taskAssetSearch, setTaskAssetSearch] = useState('');
    const [taskUserSearch, setTaskUserSearch] = useState('');

    // Task Instruction Drawer State
    const [editingInstructionTaskId, setEditingInstructionTaskId] = useState<string | null>(null);
    const [instructionDraft, setInstructionDraft] = useState<{
        description: string;
        photos: string[];
        urlTitle: string;
        url: string;
    }>({ description: '', photos: [], urlTitle: '', url: '' });
    const instructionPhotoInputRef = useRef<HTMLInputElement>(null);

    const [signatureRequired, setSignatureRequired] = useState(workOrder?.signatureRequired ?? (workOrder as any)?.requiresSignature ?? false);
    const [selectedPoId, setSelectedPoId] = useState<string | null>(workOrder?.purchaseOrderId || null);
    const [parts, setParts] = useState<any[]>(() => getInitialParts(workOrder));
    const [technicianIds, setTechnicianIds] = useState<string[]>(workOrder?.technicians?.map((t: any) => t.user?.id || t.userId) || []);
    const [selectedPartForInspector, setSelectedPartForInspector] = useState<any | null>(null);

    // Dropdown Visibility
    const [dropdowns, setDropdowns] = useState({
        category: false, priority: false, asset: false, location: false, assignee: false, team: false, additionalAssignee: false, po: false, parts: false, checklist: false
    });

    useEffect(() => {
        if (workOrder) {
            const userList = Array.isArray(users) ? users : (users as any)?.items || [];
            setTitle(workOrder.title);
            setDescription(workOrder.description || '');
            setCategory(workOrder.category || 'Corrective');
            setPriority(workOrder.priority || 'Medium');
            setSelectedAssetId(workOrder.assetId || null);
            setSelectedLocationId(workOrder.locationId || null);
            setStartDate(formatDateForInput(workOrder.startDate));
            setDueDate(formatDateForInput(workOrder.dueDate));
            setDuration(workOrder.estimatedHours || '');
            setPrimaryAssigneeId(workOrder.assignedToId || null);
            setSelectedVendorId(workOrder.vendorId || null);
            setTeamId(workOrder.assignedTeamId || null);
            setTechnicianIds(workOrder.technicians?.map((t: any) => t.user?.id || t.userId) || []);
            setParts(getInitialParts(workOrder));
            setSelectedPoId(workOrder.purchaseOrderId || null);
            setSelectedChecklistId(workOrder.checklistId || (workOrder.checklist as any)?.id || null);
            setTasks(getInitialTasks(workOrder));
            setSignatureRequired(workOrder.signatureRequired ?? (workOrder as any)?.requiresSignature ?? false);

            if (workOrder.assignedToId) {
                const u = userList.find((usr: any) => usr.id === workOrder.assignedToId || usr.userOrgId === workOrder.assignedToId);
                if (u) {
                    setPrimaryAssigneeDisplay({
                        id: u.userOrgId || u.id,
                        name: u.name,
                        type: 'INTERNAL',
                        roleOrCompany: u.roleName || u.role?.name || 'Administrator',
                        avatarLetter: (u.name || 'U')[0].toUpperCase(),
                        avatarColor: 'bg-emerald-600',
                        raw: u
                    });
                } else {
                    setPrimaryAssigneeDisplay({
                        id: workOrder.assignedToId,
                        name: (workOrder.assignedTo as any)?.user?.name || (workOrder.assignedTo as any)?.name || 'Assigned User',
                        type: 'INTERNAL',
                        avatarLetter: 'U',
                        avatarColor: 'bg-emerald-600',
                        raw: workOrder.assignedTo
                    });
                }
            } else if (workOrder.vendorId) {
                setPrimaryAssigneeDisplay({
                    id: workOrder.vendorId,
                    name: (workOrder.vendor as any)?.contactName || (workOrder.vendor as any)?.name || 'Vendor',
                    type: 'PROVIDER',
                    roleOrCompany: (workOrder.vendor as any)?.name || 'Provider',
                    avatarLetter: ((workOrder.vendor as any)?.name || 'P')[0].toUpperCase(),
                    avatarColor: 'bg-purple-700',
                    raw: workOrder.vendor
                });
            } else {
                setPrimaryAssigneeDisplay(null);
            }

            if (workOrder.technicians?.length) {
                const initAdd: AssigneeOption[] = workOrder.technicians.map((t: any) => {
                    const u = t.user || userList.find((usr: any) => (usr.userOrgId || usr.id) === (t.user?.id || t.userId));
                    return {
                        id: t.userId || t.user?.id,
                        name: u?.name || t.user?.name || 'Technician',
                        type: 'INTERNAL',
                        roleOrCompany: u?.roleName || 'Technician',
                        avatarLetter: (u?.name || t.user?.name || 'T')[0].toUpperCase(),
                        avatarColor: 'bg-emerald-600',
                        raw: u || t
                    };
                });
                setAdditionalAssignees(initAdd);
            } else {
                setAdditionalAssignees([]);
            }
        }
    }, [workOrder, isOpen, users]);

    const handleInstructionPhotoUpload = (files: FileList | null) => {
        if (!files) return;
        const currentCount = instructionDraft.photos?.length || 0;
        const remainingSlots = Math.max(0, 20 - currentCount);
        const filesToProcess = Array.from(files).slice(0, remainingSlots);
        filesToProcess.forEach(file => {
            const reader = new FileReader();
            reader.onload = (e) => {
                if (e.target?.result) {
                    const img = new Image();
                    img.onload = () => {
                        const canvas = document.createElement('canvas');
                        const maxDim = 1200;
                        let { width, height } = img;
                        if (width > maxDim || height > maxDim) {
                            if (width > height) {
                                height = Math.round((height * maxDim) / width);
                                width = maxDim;
                            } else {
                                width = Math.round((width * maxDim) / height);
                                height = maxDim;
                            }
                        }
                        canvas.width = width;
                        canvas.height = height;
                        const ctx = canvas.getContext('2d');
                        if (ctx) {
                            ctx.drawImage(img, 0, 0, width, height);
                            const compressed = canvas.toDataURL('image/jpeg', 0.8);
                            setInstructionDraft(prev => ({
                                ...prev,
                                photos: [...prev.photos, compressed].slice(0, 20)
                            }));
                        } else {
                            setInstructionDraft(prev => ({
                                ...prev,
                                photos: [...prev.photos, e.target?.result as string].slice(0, 20)
                            }));
                        }
                    };
                    img.src = e.target.result as string;
                }
            };
            reader.readAsDataURL(file);
        });
    };

    if (!isOpen || !isManagerOrAdmin) return null;

    const categories = orgCategories.length > 0 ? orgCategories.map((c: any) => c.name) : ['Preventive', 'Corrective', 'Emergency', 'Inspection', 'Safety', 'Other'];
    const priorities = [
        { label: 'None', color: 'bg-white/5 text-muted-foreground/60', icon: <AlertCircle className="w-3.5 h-3.5" /> },
        { label: 'Low', color: 'bg-primary/10 text-blue-400', icon: <AlertCircle className="w-3.5 h-3.5" /> },
        { label: 'Medium', color: 'bg-orange-500/10 text-orange-400', icon: <AlertCircle className="w-3.5 h-3.5" /> },
        { label: 'High', color: 'bg-red-500/10 text-red-400', icon: <AlertCircle className="w-3.5 h-3.5" /> },
        { label: 'Critical', color: 'bg-primary/80/10 text-purple-400', icon: <AlertCircle className="w-3.5 h-3.5" /> }
    ];

    const toggleDropdown = (key: keyof typeof dropdowns) => {
        setDropdowns(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const handleAddPhotos = (files: FileList | null) => {
        if (!files) return;
        const newFiles = Array.from(files).filter(f => f.type.startsWith('image/'));
        setPhotos(prev => [...prev, ...newFiles]);
    };

    const handleRemovePhoto = (index: number) => {
        setPhotos(prev => prev.filter((_, i) => i !== index));
    };

    const handleAddDocuments = (files: FileList | null) => {
        if (!files) return;
        setDocuments(prev => [...prev, ...Array.from(files)]);
    };

    const handleRemoveDocument = (index: number) => {
        setDocuments(prev => prev.filter((_, i) => i !== index));
    };

    const getDocIcon = (file: File | { name?: string; filename?: string }) => {
        const name = (file as File).name || (file as any).filename || '';
        const ext = name.split('.').pop()?.toLowerCase() || '';
        if (['pdf'].includes(ext)) return { bg: 'bg-red-50', text: 'text-red-500', label: 'PDF' };
        if (['doc', 'docx'].includes(ext)) return { bg: 'bg-blue-50', text: 'text-primary', label: 'DOC' };
        if (['xls', 'xlsx', 'csv'].includes(ext)) return { bg: 'bg-emerald-50', text: 'text-emerald-500', label: 'XLS' };
        if (['ppt', 'pptx'].includes(ext)) return { bg: 'bg-orange-50', text: 'text-orange-500', label: 'PPT' };
        if (['zip', 'rar', '7z'].includes(ext)) return { bg: 'bg-primary/10', text: 'text-purple-500', label: 'ZIP' };
        return { bg: 'bg-muted/50', text: 'text-muted-foreground', label: ext.toUpperCase() || 'FILE' };
    };

    const formatFileSize = (bytes?: number) => {
        if (!bytes) return '';
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    };

    const getFileUrl = (url?: string) => {
        if (!url) return '#';
        let cleanUrl = url;
        if (cleanUrl.startsWith('/files/') && !cleanUrl.startsWith('/files/serve/')) {
            cleanUrl = cleanUrl.replace('/files/', '/files/serve/');
        }
        const token = localStorage.getItem('token') || '';
        return cleanUrl.startsWith('http') ? cleanUrl : `${api.defaults.baseURL || ''}${cleanUrl}?token=${token}`;
    };

    const addTask = () => {
        setTasks(prev => [...prev, { 
            id: crypto.randomUUID(), 
            text: '', 
            type: 'Inspection', 
            status: 'Todo', 
            assignedToId: null,
            assetId: null,
            instruction: '',
            instructionPhotos: [],
            instructionUrlTitle: '',
            instructionUrl: '',
            isRequired: false,
            requirements: { notes: false, photo: false, url: false, signature: false, reading: false, barcode: false },
            isExpanded: true 
        }]);
    };

    const handleSelectChecklist = (checklist: Checklist) => {
        setSelectedChecklistId(checklist.id);
        if (checklist.items && checklist.items.length > 0) {
            const importedTasks = checklist.items.map((item: any) => ({
                id: crypto.randomUUID(),
                text: item.task || item.text || '',
                type: item.dataType || item.type || 'Inspection',
                status: 'Todo',
                isRequired: !!item.isRequired,
                requirements: {
                    notes: !!(item.requireNotes || item.requirements?.notes),
                    photo: !!(item.requirePhoto || item.requirements?.photo),
                    url: !!(item.requireUrl || item.requirements?.url),
                    signature: !!(item.requireSignature || item.requirements?.signature),
                    reading: !!(item.requireReading || item.requirements?.reading),
                    barcode: !!(item.requireBarcode || item.requirements?.barcode)
                },
                assetId: item.assetId || null,
                assignedToId: item.assignedToId || null,
                instruction: item.instruction || '',
                instructionPhotos: Array.isArray(item.instructionPhotos) ? item.instructionPhotos : [],
                instructionUrlTitle: item.instructionUrlTitle || '',
                instructionUrl: item.instructionUrl || '',
                isExpanded: false
            }));
            setTasks(prev => [...prev, ...importedTasks]);
            toast.success(`Imported ${importedTasks.length} tasks from ${checklist.title}`);
        } else {
            toast.success(`Attached ${checklist.title}`);
        }
    };

    const updateTask = (id: string, updates: any) => {
        if (updates.text) {
            const isDuplicate = tasks.some(t => t.id !== id && t.text.toLowerCase() === updates.text.toLowerCase());
            if (isDuplicate) {
                toast.error('Task with this protocol already exists');
            }
        }
        setTasks(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
    };

    const removeTask = (id: string) => {
        setTasks(prev => prev.filter(t => t.id !== id));
    };

    const addPart = (part: any) => {
        if (parts.some(p => p.partId === part.id)) return;
        setParts(prev => [...prev, { 
            partId: part.id, 
            name: part.name, 
            quantity: 1, 
            unitCost: Number(part.cost || 0),
            part: part 
        }]);
    };

    const updatePartQuantity = (partId: string, quantity: number) => {
        setParts(prev => prev.map(p => p.partId === partId ? { ...p, quantity } : p));
    };

    const removePart = (partId: string) => {
        setParts(prev => prev.filter(p => p.partId !== partId));
    };

    const toggleTechnician = (userId: string) => {
        setTechnicianIds(prev => 
            prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
        );
    };

    const handleSave = async () => {
        if (!title) return;

        try {
            const updates: any = {
                title,
                description: description || undefined,
                priority: priority.toUpperCase(),
                category: category || undefined,
                assetId: selectedAssetId || undefined,
                locationId: selectedLocationId || undefined,
                startDate: startDate ? new Date(startDate).toISOString() : undefined,
                dueDate: dueDate ? new Date(dueDate).toISOString() : undefined,
                estimatedHours: duration !== '' ? Number(duration) : 0,
                assignedToId: primaryAssigneeDisplay?.type === 'INTERNAL' 
                    ? primaryAssigneeDisplay.id 
                    : (primaryAssigneeDisplay ? null : (primaryAssigneeId || undefined)),
                vendorId: primaryAssigneeDisplay?.type === 'PROVIDER' 
                    ? primaryAssigneeDisplay.id 
                    : (selectedVendorId || undefined),
                assignedTeamId: teamId || undefined,
                technicianIds: additionalAssignees.length > 0 
                    ? additionalAssignees.filter(a => a.type === 'INTERNAL').map(a => a.id)
                    : (technicianIds.length > 0 ? technicianIds : undefined),
                signatureRequired: signatureRequired,
                checklistId: selectedChecklistId || undefined,
                tasks: tasks.map(t => ({
                    text: (t.text || '').trim() || 'New Task',
                    type: t.type || 'Inspection',
                    status: t.status || 'Todo',
                    isRequired: !!t.isRequired,
                    assetId: t.assetId || undefined,
                    assignedToId: t.assignedToId || undefined,
                    instruction: t.instruction || undefined,
                    instructionPhotos: t.instructionPhotos?.length ? t.instructionPhotos : undefined,
                    instructionUrlTitle: t.instructionUrlTitle || undefined,
                    instructionUrl: t.instructionUrl || undefined,
                    requirements: t.requirements
                })),
                parts: parts.map(p => ({
                    partId: p.partId || p.id,
                    quantity: Number(p.quantity) || 1
                }))
            };

            await updateWorkOrder.mutateAsync({ id: workOrder.id, data: updates });

            // Upload photos if any
            if (photos.length > 0) {
                await Promise.all(
                    photos.map(file => uploadWorkOrderFile.mutateAsync({ id: workOrder.id, file }))
                );
            }

            // Upload documents/reference files if any
            if (documents.length > 0) {
                await Promise.all(
                    documents.map(file => uploadWorkOrderFile.mutateAsync({ id: workOrder.id, file }))
                );
            }

            toast.success('Mission Updated Successfully');
            onClose();
        } catch (error: any) {
            const errorMessage = error.response?.data?.message || error.message;
            toast.error(`System Failure: ${errorMessage}`);
        }
    };

    const assetList = Array.isArray(assets) ? assets : (assets as any)?.items || [];
    const locationList = Array.isArray(locations) ? locations : (locations as any)?.items || [];
    const userList = Array.isArray(users) ? users : (users as any)?.items || [];
    const teamList = Array.isArray(teams) ? teams : (teams as any)?.items || [];

    const selectedAsset = assetList.find((a: Asset) => a.id === selectedAssetId);
    const selectedLocation = locationList.find((l: Location) => l.id === selectedLocationId);
    
    const isDirty =
        title !== (workOrder?.title || '') ||
        description !== (workOrder?.description || '') ||
        category !== (workOrder?.category || 'Corrective') ||
        priority !== (workOrder?.priority || 'Medium') ||
        (selectedAssetId || null) !== (workOrder?.assetId || null) ||
        (selectedLocationId || null) !== ((workOrder as any)?.locationId || null) ||
        startDate !== formatDateForInput(workOrder?.startDate) ||
        dueDate !== formatDateForInput(workOrder?.dueDate) ||
        String(duration ?? '') !== String(workOrder?.estimatedHours || '') ||
        (primaryAssigneeId || null) !== (workOrder?.assignedToId || null) ||
        (teamId || null) !== ((workOrder as any)?.assignedTeamId || null);

    return createPortal(
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-2">
            <div className="absolute inset-0 bg-[#0F172A]/80 backdrop-blur-sm animate-in fade-in duration-300" onClick={onClose} />
            
            <div className="relative bg-card w-full max-w-[1200px] h-[96vh] rounded-[20px] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-300">
                {/* Header */}
                <div className="px-6 py-3 border-b border-border/60 flex items-center justify-between bg-card">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                            <Wrench className="w-4 h-4" />
                        </div>
                        <h2 className="text-lg font-black text-foreground">Edit Work Order</h2>
                    </div>
                    <button onClick={onClose} className="p-1.5 hover:bg-muted/60 rounded-full transition-colors text-muted-foreground hover:text-foreground">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 custom-scrollbar bg-background">
                  <div className="space-y-3.5">
                    {isLocked && (
                        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 select-none">
                            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                                <h4 className="text-[13px] font-black text-amber-800">FDA 21 CFR Part 11 Compliance Lock</h4>
                                <p className="text-[12px] font-medium text-amber-700 mt-0.5">
                                    This work order is digitally signed. Editing is disabled to preserve regulatory audit integrity. If revisions are required, the work order must be formally reopened from the detail page.
                                </p>
                            </div>
                        </div>
                    )}
                    {/* Two-column workspace: main content (left) + quick-edit sidebar (right) */}
                    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-3.5 items-start">
                    {/* Work Order Details */}
                    <section className="bg-card border border-border/70 rounded-2xl p-5 shadow-2xs space-y-4 lg:col-start-1 lg:row-start-1">
                        <h3 className="text-[15px] font-bold tracking-tight text-foreground pb-2 border-b border-border/50 flex items-center gap-2">
                            <FileText className="w-4 h-4 text-primary shrink-0" />
                            <span>Work Order Details</span>
                        </h3>
                        <div className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Work Order Title <span className="text-red-500">*</span></label>
                                <input
                                    type="text"
                                    className="w-full px-3.5 py-2.5 bg-background border border-border rounded-xl text-sm font-semibold text-foreground outline-none focus:border-primary transition-all"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Description</label>
                                <textarea
                                    rows={4}
                                    className="w-full min-h-[110px] max-h-[280px] field-sizing-content px-3.5 py-2.5 bg-background border border-border rounded-xl text-sm font-normal leading-relaxed text-foreground outline-none focus:border-primary transition-all resize-y"
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Photos</label>
                                <div 
                                    className="border border-dashed border-border rounded-xl px-4 py-3 flex items-center justify-center gap-3 bg-muted/20 hover:border-primary/50 transition-all cursor-pointer"
                                    onClick={() => photoInputRef.current?.click()}
                                    onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('border-primary'); }}
                                    onDragLeave={(e) => { e.currentTarget.classList.remove('border-primary'); }}
                                    onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('border-primary'); handleAddPhotos(e.dataTransfer.files); }}
                                >
                                    <button 
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); photoInputRef.current?.click(); }}
                                        className="px-4 py-1.5 border border-primary/20 bg-primary/10 text-primary rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-primary/20 transition-all shadow-2xs"
                                    >
                                        Upload
                                    </button>
                                    <p className="text-xs font-medium text-muted-foreground">or drop images here</p>
                                    <input ref={photoInputRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => handleAddPhotos(e.target.files)} />
                                </div>

                                {photos.length > 0 && (
                                    <div className="flex flex-wrap gap-2 pt-2">
                                        {photos.map((photo, i) => (
                                            <div key={i} className="relative w-16 h-16 rounded-xl border border-border overflow-hidden group">
                                                <img src={URL.createObjectURL(photo)} alt="Preview" className="w-full h-full object-cover" />
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); handleRemovePhoto(i); }}
                                                    className="absolute inset-0 bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </section>

                    {/* Job Specifications (sidebar) */}
                    <section className="bg-card border border-border/70 rounded-2xl p-5 shadow-2xs space-y-4 lg:col-start-2 lg:row-start-1 lg:row-span-2">
                        <h3 className="text-[15px] font-bold tracking-tight text-foreground pb-2 border-b border-border/50 flex items-center gap-2">
                            <Wrench className="w-4 h-4 text-primary shrink-0" />
                            <span>Job Specifications</span>
                        </h3>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5 relative">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Category</label>
                                <button type="button" onClick={() => toggleDropdown('category')} className="w-full flex items-center justify-between gap-1 px-3 py-2.5 bg-background border border-border rounded-xl hover:border-primary/40 transition-all">
                                    <span className="text-sm font-semibold text-foreground truncate">{category}</span>
                                    <ChevronDown className={cn("w-4 h-4 text-muted-foreground shrink-0 transition-transform", dropdowns.category && "rotate-180")} />
                                </button>
                                {dropdowns.category && (
                                    <div className="absolute top-full left-0 right-0 mt-2 popover-solid rounded-xl shadow-xl z-50 py-2 border border-slate-100">
                                        {categories.map(cat => (
                                            <button key={cat} onClick={() => { setCategory(cat); toggleDropdown('category'); }} className="w-full text-left px-3 py-2 text-sm font-medium text-foreground/80 hover:bg-muted/50 hover:text-primary transition-all">{cat}</button>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="space-y-1.5 relative">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Priority</label>
                                <button type="button" onClick={() => toggleDropdown('priority')} className="w-full flex items-center justify-between gap-1 px-3 py-2.5 bg-background border border-border rounded-xl hover:border-primary/40 transition-all">
                                    <span className="flex items-center gap-2 text-sm font-semibold text-foreground min-w-0">
                                        <span className={cn(
                                            "w-2 h-2 rounded-full shrink-0",
                                            String(priority).toUpperCase() === 'HIGH' || String(priority).toUpperCase() === 'CRITICAL' ? "bg-rose-500" :
                                            String(priority).toUpperCase() === 'MEDIUM' ? "bg-amber-500" :
                                            String(priority).toUpperCase() === 'LOW' ? "bg-emerald-500" : "bg-slate-400"
                                        )} />
                                        <span className="truncate">{priority}</span>
                                    </span>
                                    <ChevronDown className={cn("w-4 h-4 text-muted-foreground shrink-0 transition-transform", dropdowns.priority && "rotate-180")} />
                                </button>
                                {dropdowns.priority && (
                                    <div className="absolute top-full left-0 right-0 mt-2 popover-solid rounded-xl shadow-xl z-50 py-2 border border-slate-100">
                                        {priorities.map(p => (
                                            <button key={p.label} onClick={() => { setPriority(p.label); toggleDropdown('priority'); }} className="w-full text-left px-3 py-2 text-sm font-medium text-foreground/80 hover:bg-muted/50 hover:text-primary transition-all">{p.label}</button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="grid grid-cols-1 gap-3.5">
                            <div className="space-y-1.5 relative">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Asset</label>
                                <div className="relative group">
                                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                    <input 
                                        type="text" 
                                        placeholder="Scan or Find Asset"
                                        className="w-full pl-10 pr-9 py-2.5 bg-background border border-border rounded-xl text-sm font-semibold text-foreground outline-none focus:border-primary"
                                        value={selectedAsset?.name || ''}
                                        readOnly
                                        onClick={() => toggleDropdown('asset')}
                                    />
                                    {selectedAssetId && (
                                        <button onClick={(e) => { e.stopPropagation(); setSelectedAssetId(null); }} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                                            <X className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                                {dropdowns.asset && (
                                    <div className="absolute top-full left-0 right-0 mt-2 popover-solid rounded-xl shadow-xl z-50 py-2 border border-slate-100 max-h-48 overflow-y-auto custom-scrollbar">
                                        {assetList.map((a: Asset) => (
                                            <button key={a.id} onClick={() => { setSelectedAssetId(a.id); toggleDropdown('asset'); }} className="w-full text-left px-4 py-2 text-sm font-medium text-foreground/80 hover:bg-muted/50 transition-all">{a.name}</button>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="space-y-1.5 relative">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Location</label>
                                <button type="button" onClick={() => toggleDropdown('location')} className="w-full flex items-center justify-between px-3.5 py-2.5 bg-background border border-border rounded-xl hover:border-primary/40 transition-all text-left">
                                    <span className="text-sm font-semibold text-foreground">{selectedLocation?.name ? selectedLocation.name.replace(/_/g, ' ') : 'Select Location'}</span>
                                    <ChevronDown className="w-4 h-4 text-muted-foreground" />
                                </button>
                                {dropdowns.location && (
                                    <div className="absolute top-full left-0 right-0 mt-2 popover-solid rounded-xl shadow-xl z-50 py-2 border border-slate-100">
                                        {locationList.map((l: Location) => (
                                            <button key={l.id} onClick={() => { setSelectedLocationId(l.id); toggleDropdown('location'); }} className="w-full text-left px-4 py-2 text-sm font-medium text-foreground/80 hover:bg-muted/50 transition-all">{l.name.replace(/_/g, ' ')}</button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Timeline Row inside Job Specifications */}
                        <div className="grid grid-cols-1 gap-3.5 pt-3.5 border-t border-border/50">
                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Start Date</label>
                                <input type="datetime-local" className="w-full px-3.5 py-2.5 bg-background border border-border rounded-xl text-sm font-medium text-foreground outline-none focus:border-primary" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Due Date</label>
                                <input type="datetime-local" className="w-full px-3.5 py-2.5 bg-background border border-border rounded-xl text-sm font-medium text-foreground outline-none focus:border-primary" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Duration (Hours)</label>
                                <input type="number" min="0" step="0.5" placeholder="e.g. 1.5" className="w-full px-3.5 py-2.5 bg-background border border-border rounded-xl text-sm font-medium text-foreground outline-none focus:border-primary" value={duration} onChange={(e) => setDuration(e.target.value === '' ? '' : Number(e.target.value))} />
                            </div>
                        </div>
                    </section>

                    {/* Assignment (sidebar) */}
                    <section className="bg-card border border-border/70 rounded-2xl p-5 shadow-2xs space-y-4 lg:col-start-2 lg:row-start-3 lg:row-span-2">
                        <h3 className="text-[15px] font-bold tracking-tight text-foreground pb-2 border-b border-border/50 flex items-center gap-2">
                            <UserIcon className="w-4 h-4 text-primary shrink-0" />
                            <span>Assignment &amp; Team</span>
                        </h3>
                        <div className="grid grid-cols-1 gap-3.5">
                            <div className="space-y-1.5 relative">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Primary Assignee</label>
                                <button 
                                    type="button"
                                    onClick={() => toggleDropdown('assignee')} 
                                    className="w-full flex items-center justify-between px-3.5 py-2 bg-background border border-border rounded-xl hover:border-primary/40 transition-all text-left"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        {primaryAssigneeDisplay ? (
                                            <div className={cn("w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-black text-white shrink-0 shadow-sm", primaryAssigneeDisplay.avatarColor)}>
                                                {primaryAssigneeDisplay.avatarLetter}
                                            </div>
                                        ) : (
                                            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-[11px] font-black shrink-0">
                                                {userList.find((u: any) => u.id === primaryAssigneeId || u.userOrgId === primaryAssigneeId)?.name[0] || 'U'}
                                            </div>
                                        )}
                                        <div className="flex items-center gap-2 truncate">
                                            <span className="text-[14px] font-bold text-foreground/90 truncate">
                                                {primaryAssigneeDisplay ? primaryAssigneeDisplay.name : (userList.find((u: any) => u.id === primaryAssigneeId || u.userOrgId === primaryAssigneeId)?.name || 'Unassigned')}
                                            </span>
                                            {primaryAssigneeDisplay?.type === 'PROVIDER' && (
                                                <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-[11px] font-semibold shrink-0">
                                                    Provider
                                                </span>
                                            )}
                                            {primaryAssigneeDisplay?.type === 'CUSTOMER' && (
                                                <span className="px-2 py-0.5 bg-rose-50 text-rose-700 rounded-full text-[11px] font-semibold shrink-0">
                                                    Customer
                                                </span>
                                            )}
                                            {primaryAssigneeDisplay?.type === 'INTERNAL' && primaryAssigneeDisplay.roleOrCompany && (
                                                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full text-[11px] font-medium shrink-0">
                                                    {primaryAssigneeDisplay.roleOrCompany}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <ChevronDown className={cn("w-4 h-4 text-slate-400 flex-shrink-0 transition-transform", dropdowns.assignee && "rotate-180")} />
                                </button>
                                <AssigneePicker
                                    isOpen={dropdowns.assignee}
                                    onClose={() => toggleDropdown('assignee')}
                                    isMulti={false}
                                    targetDate={dueDate || null}
                                    selectedId={primaryAssigneeDisplay?.id || primaryAssigneeId}
                                    onSelectSingle={(opt) => {
                                        setPrimaryAssigneeDisplay(opt);
                                        if (opt?.type === 'INTERNAL') {
                                            setPrimaryAssigneeId(opt.id);
                                            setSelectedVendorId(null);
                                        } else if (opt?.type === 'PROVIDER') {
                                            setPrimaryAssigneeId(null);
                                            setSelectedVendorId(opt.id);
                                        } else if (opt?.type === 'CUSTOMER') {
                                            setPrimaryAssigneeId(null);
                                            setSelectedVendorId(null);
                                        } else {
                                            setPrimaryAssigneeId(null);
                                            setSelectedVendorId(null);
                                        }
                                    }}
                                />

                                {/* Context-Aware Shift Availability Alert (Informative & Non-Blocking) */}
                                {primaryAssigneeDisplay?.type === 'INTERNAL' && (() => {
                                    const shiftInfo = getTechnicianShiftStatus(primaryAssigneeDisplay.raw, dueDate || null);
                                    if (!shiftInfo.hasShift) return null;

                                    if (!shiftInfo.isOnShift) {
                                        return (
                                            <div className="mt-2.5 p-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200 animate-in fade-in duration-200">
                                                <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                                <div className="flex-1 min-w-0">
                                                    <div className="font-bold flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                                                        <span>Off-Shift Assignment</span>
                                                        <span className="text-[10px] bg-amber-500/20 px-2 py-0.5 rounded-full font-black uppercase">Overtime / Call-Out</span>
                                                    </div>
                                                    <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-0.5 leading-relaxed">
                                                        {primaryAssigneeDisplay.name}&apos;s scheduled shift is <strong>{shiftInfo.shiftTime}</strong> ({shiftInfo.shiftName}). 
                                                        {dueDate ? ` Scheduled time (${new Date(dueDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}) falls outside regular shift hours.` : ' Technician is currently off-duty.'} You may proceed with dispatch.
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    }

                                    return (
                                        <div className="mt-2 p-2 px-3 bg-emerald-500/10 border border-emerald-500/25 rounded-xl flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 animate-in fade-in duration-200">
                                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                                            <span className="font-bold">{primaryAssigneeDisplay.name}</span>
                                            <span className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                                                is on-duty ({shiftInfo.shiftName} • {shiftInfo.shiftTime})
                                            </span>
                                        </div>
                                    );
                                })()}
                            </div>
                            <div className="space-y-1.5 relative">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Team</label>
                                <button type="button" onClick={() => toggleDropdown('team')} className="w-full flex items-center justify-between px-3.5 py-2.5 bg-background border border-border rounded-xl hover:border-primary/40 transition-all text-left">
                                    <span className={cn("text-sm font-semibold", teamList.find((t: any) => t.id === teamId)?.name ? "text-foreground" : "text-muted-foreground")}>
                                        {teamList.find((t: any) => t.id === teamId)?.name || 'Select team'}
                                    </span>
                                    <ChevronDown className="w-4 h-4 text-muted-foreground" />
                                </button>
                                {dropdowns.team && (
                                    <div className="absolute top-full left-0 right-0 mt-2 popover-solid rounded-xl shadow-xl z-50 py-2 border border-slate-100">
                                        {teamList.map((t: Team) => (
                                            <button key={t.id} onClick={() => { setTeamId(t.id); toggleDropdown('team'); }} className="w-full text-left px-5 py-2.5 text-[14px] font-bold text-slate-600 hover:bg-muted/50 transition-all">{t.name}</button>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="space-y-1.5 relative">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Additional Assignee(s)</label>
                                <div 
                                    onClick={() => toggleDropdown('additionalAssignee')}
                                    className="w-full px-3.5 py-2.5 bg-background border border-border rounded-xl min-h-[42px] flex flex-wrap items-center gap-2 cursor-pointer hover:border-primary/40 transition-all text-left"
                                >
                                    {additionalAssignees.length === 0 && technicianIds.length === 0 && (
                                        <span className="text-[14px] text-slate-300 font-bold">Select additional technicians, providers, or customers...</span>
                                    )}
                                    {additionalAssignees.map(opt => (
                                        <div key={opt.id} className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200/80 text-slate-800 rounded-lg text-[12px] font-black">
                                            <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black text-white", opt.avatarColor)}>
                                                {opt.avatarLetter}
                                            </span>
                                            {opt.name}
                                            {opt.type === 'PROVIDER' && (
                                                <span className="text-[10px] text-blue-600 font-bold ml-0.5">· Provider</span>
                                            )}
                                            {opt.type === 'CUSTOMER' && (
                                                <span className="text-[10px] text-rose-600 font-bold ml-0.5">· Customer</span>
                                            )}
                                            <X 
                                                onClick={(e) => { 
                                                    e.stopPropagation(); 
                                                    setAdditionalAssignees(prev => prev.filter(p => p.id !== opt.id)); 
                                                    setTechnicianIds(prev => prev.filter(id => id !== opt.id)); 
                                                }} 
                                                className="w-3 h-3 hover:text-red-500 transition-colors ml-1" 
                                            />
                                        </div>
                                    ))}
                                    <ChevronDown className={cn("w-4 h-4 text-slate-400 ml-auto transition-transform", dropdowns.additionalAssignee && "rotate-180")} />
                                </div>
                                <AssigneePicker
                                    isOpen={dropdowns.additionalAssignee}
                                    onClose={() => toggleDropdown('additionalAssignee')}
                                    isMulti={true}
                                    targetDate={dueDate || null}
                                    selectedIds={additionalAssignees.map(a => a.id)}
                                    excludeId={primaryAssigneeDisplay?.id || primaryAssigneeId}
                                    onToggleMulti={(opt) => {
                                        setAdditionalAssignees(prev => {
                                            const exists = prev.some(p => p.id === opt.id);
                                            if (exists) {
                                                setTechnicianIds(ids => ids.filter(id => id !== opt.id));
                                                return prev.filter(p => p.id !== opt.id);
                                            } else {
                                                setTechnicianIds(ids => [...ids, opt.id]);
                                                return [...prev, opt];
                                            }
                                        });
                                    }}
                                />
                            </div>
                        </div>
                    </section>

                    {/* Parts */}
                    <section className="bg-card border border-border/70 rounded-2xl p-5 shadow-2xs space-y-4 lg:col-start-1 lg:row-start-2">
                        <div className="flex items-center justify-between pb-2 border-b border-border/50">
                            <h3 className="text-[15px] font-bold tracking-tight text-foreground flex items-center gap-2">
                                <Box className="w-4 h-4 text-primary shrink-0" />
                                <span>Parts</span>
                            </h3>
                            <button type="button" onClick={() => toggleDropdown('parts')} className="px-3.5 py-1.5 border border-primary/20 bg-primary/10 text-primary rounded-xl text-xs font-bold hover:bg-primary/20 transition-all cursor-pointer">Add Parts</button>
                        </div>
                        {dropdowns.parts && (
                            <div className="bg-card border border-border rounded-2xl p-4 shadow-xl max-h-48 overflow-y-auto">
                                <p className="text-[11px] font-bold text-slate-400 mb-2 uppercase tracking-widest">Select Part to Add</p>
                                {allParts.length === 0 && <p className="text-[12px] text-slate-400 italic">No parts found in inventory.</p>}
                                {allParts.map((p: any) => (
                                    <button 
                                        type="button"
                                        key={p.id} 
                                        onClick={() => { 
                                            addPart(p); 
                                            toggleDropdown('parts'); 
                                        }} 
                                        className="w-full text-left px-4 py-2 hover:bg-muted/50 rounded-lg text-[13px] font-bold text-slate-600 transition-all flex items-center justify-between"
                                    >
                                        <span>{p.name}</span>
                                        <span className="text-[11px] text-slate-400">#{p.partNumber || 'N/A'}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                        <div className="w-full border border-border rounded-2xl bg-card shadow-sm overflow-hidden">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-border/60 bg-muted/20">
                                        <th className="px-4 py-2.5 text-xs font-black uppercase tracking-wider text-muted-foreground">Name</th>
                                        <th className="px-4 py-2.5 text-xs font-black uppercase tracking-wider text-muted-foreground">Status</th>
                                        <th className="px-4 py-2.5 text-xs font-black uppercase tracking-wider text-muted-foreground">Cost</th>
                                        <th className="px-4 py-2.5 text-xs font-black uppercase tracking-wider text-muted-foreground">Quantity</th>
                                        <th className="px-4 py-2.5 text-xs font-black uppercase tracking-wider text-muted-foreground">Total Cost</th>
                                        <th className="px-4 py-2.5 text-xs font-black uppercase tracking-wider text-muted-foreground"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {parts.map((p: any) => {
                                        const actualPart = p.part || p;
                                        const unitCost = Number(p.unitCost || actualPart?.cost || 0);
                                        const qty = Number(p.quantity || 0);
                                        const totalCost = Number(p.totalCost || unitCost * qty);
                                        const locationName = actualPart?.location?.name || 'No Location';
                                        const rawStatus = actualPart?.status || (actualPart?.quantity > (actualPart?.minQuantity || 5) ? 'In stock' : 'Non-stock');

                                        return (
                                            <tr 
                                                key={p.partId} 
                                                onClick={() => setSelectedPartForInspector(actualPart)}
                                                className="hover:bg-slate-50/20 transition-all cursor-pointer group/row"
                                            >
                                                <td className="px-6 py-5">
                                                    <div className="flex flex-col">
                                                        <span 
                                                            className="text-[15px] font-bold text-primary group-hover/row:underline text-left w-fit"
                                                        >
                                                            {p.name || actualPart?.name || 'Unknown Part'}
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
                                                    ${unitCost.toFixed(2)}
                                                </td>
                                                <td className="px-6 py-5">
                                                    <input 
                                                        type="number" 
                                                        min="1"
                                                        className="w-16 px-2 py-1 bg-card border border-border rounded-lg text-[13px] font-bold text-foreground/90 outline-none focus:border-primary/80" 
                                                        value={qty} 
                                                        onClick={(e) => e.stopPropagation()}
                                                        onChange={(e) => updatePartQuantity(p.partId, Math.max(1, Number(e.target.value)))}
                                                    />
                                                </td>
                                                <td className="px-6 py-5 text-[15px] font-bold text-foreground/90">
                                                    ${totalCost.toFixed(2)}
                                                </td>
                                                <td className="px-6 py-5 text-right">
                                                    <button 
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); removePart(p.partId); }} 
                                                        className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-all"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {parts.length === 0 && (
                                        <tr>
                                            <td colSpan={6} className="px-6 py-8 text-center text-xs font-semibold text-muted-foreground italic">
                                                No planned parts requested for this work order.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {parts.length > 0 && (
                            <div className="flex justify-end items-center gap-3 pr-6 pt-2">
                                <span className="text-[18px] font-black text-slate-800">Total:</span>
                                <span className="text-[18px] font-black text-foreground">
                                    ${parts.reduce((acc: number, p: any) => {
                                        const actualPart = p.part || p;
                                        const unitCost = Number(p.unitCost || actualPart?.cost || 0);
                                        const qty = Number(p.quantity || 0);
                                        const totalCost = Number(p.totalCost || unitCost * qty);
                                        return acc + totalCost;
                                    }, 0).toFixed(2)}
                                </span>
                            </div>
                        )}
                    </section>

                    {/* Tasks & Checklists */}
                    <section className="bg-card border border-border/70 rounded-2xl p-5 shadow-2xs space-y-4 lg:col-start-1 lg:row-start-3">
                        <div className="flex items-center justify-between pb-2 border-b border-border/50">
                            <div className="space-y-0.5">
                                <h3 className="text-[15px] font-bold tracking-tight text-foreground flex items-center gap-2">
                                    <ClipboardList className="w-4 h-4 text-primary shrink-0" />
                                    <span>Tasks &amp; Checklists</span>
                                </h3>
                                <p className="text-xs text-muted-foreground font-medium">Attach a saved checklist and/or configure tasks for this work order.</p>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="relative">
                                    <button 
                                        type="button"
                                        onClick={() => toggleDropdown('checklist')} 
                                        className="px-5 py-2.5 border border-emerald-200 bg-emerald-50 text-emerald-700 rounded-xl text-[13px] font-black uppercase tracking-widest hover:bg-emerald-100 shadow-sm flex items-center gap-2 transition-all"
                                    >
                                        <ClipboardList className="w-4 h-4" />
                                        {selectedChecklistId ? 'Change Checklist' : 'Add Checklist'}
                                    </button>
                                    {dropdowns.checklist && (
                                        <>
                                            <div className="fixed inset-0 z-[60]" onClick={() => toggleDropdown('checklist')} />
                                            <div className="absolute top-full right-0 mt-2 w-[340px] popover-solid rounded-2xl shadow-2xl z-[70] overflow-hidden flex flex-col animate-in slide-in-from-top-2 duration-200 border border-slate-200">
                                                <div className="p-4 bg-muted/50 border-b border-border">
                                                    <p className="text-[11px] font-black text-muted-foreground uppercase tracking-widest mb-3">Select a Saved Checklist</p>
                                                    <div className="relative">
                                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                                                        <input 
                                                            className="w-full pl-9 pr-4 py-2 bg-card border border-border rounded-xl text-[13px] font-medium outline-none focus:border-primary" 
                                                            placeholder="Search checklists..." 
                                                            value={checklistSearch} 
                                                            onChange={(e) => setChecklistSearch(e.target.value)} 
                                                            autoFocus 
                                                        />
                                                    </div>
                                                </div>
                                                <div className="max-h-[260px] overflow-y-auto custom-scrollbar">
                                                    {checklists
                                                        .filter((c: Checklist) => (c.title || '').toLowerCase().includes(checklistSearch.toLowerCase()))
                                                        .map((cl: Checklist) => (
                                                            <button 
                                                                key={cl.id} 
                                                                type="button"
                                                                onClick={() => { 
                                                                    handleSelectChecklist(cl); 
                                                                    setChecklistSearch(''); 
                                                                    toggleDropdown('checklist'); 
                                                                }} 
                                                                className="w-full text-left px-5 py-3.5 hover:bg-muted/50 border-b border-border/50 last:border-0 flex items-center justify-between group transition-all"
                                                            >
                                                                <div className="flex flex-col gap-0.5">
                                                                    <span className={cn(
                                                                        "text-[13px] font-bold transition-colors", 
                                                                        selectedChecklistId === cl.id ? "text-primary" : "text-foreground group-hover:text-primary"
                                                                    )}>
                                                                        {cl.title}
                                                                    </span>
                                                                    <span className="text-[11px] text-slate-400 font-medium">
                                                                        {cl._count?.items ?? cl.items?.length ?? 0} items
                                                                    </span>
                                                                </div>
                                                                {selectedChecklistId === cl.id && <Check className="w-4 h-4 text-primary stroke-[3px]" />}
                                                            </button>
                                                        ))}
                                                    {checklists.length === 0 && (
                                                        <p className="p-5 text-center text-slate-400 text-[13px] font-medium">No checklists available</p>
                                                    )}
                                                </div>
                                            </div>
                                        </>
                                    )}
                                </div>
                                <button 
                                    type="button"
                                    onClick={addTask} 
                                    className="px-5 py-2.5 border border-border bg-card rounded-xl text-[13px] font-black uppercase tracking-widest hover:bg-muted/50 shadow-sm flex items-center gap-2"
                                >
                                    <Plus className="w-4 h-4" /> Add Task
                                </button>
                            </div>
                        </div>

                        {/* Selected Checklist Procedure Banner */}
                        {selectedChecklistId && (() => {
                            const cl = checklists.find((c: Checklist) => c.id === selectedChecklistId);
                            return (
                                <div className="flex items-center justify-between px-6 py-4 bg-emerald-50 border-2 border-emerald-200 rounded-[24px] shadow-sm animate-in zoom-in-95 duration-200">
                                    <div className="flex items-center gap-4">
                                        <div className="w-11 h-11 rounded-2xl bg-emerald-500 flex items-center justify-center shadow-md shadow-emerald-200 text-white">
                                            <ClipboardList className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <p className="text-[15px] font-black text-emerald-800 italic uppercase">Procedure: {cl?.title || 'Selected Checklist'}</p>
                                            <p className="text-[12px] font-bold text-emerald-600 uppercase tracking-widest mt-0.5">{cl?._count?.items ?? cl?.items?.length ?? tasks.length} Items Configured</p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedChecklistId(null)}
                                        className="p-2 text-emerald-600 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                                        title="Remove Checklist"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>
                            );
                        })()}

                        {/* Empty state */}
                        {tasks.length === 0 && !selectedChecklistId && (
                            <div className="bg-card p-12 rounded-[24px] border-2 border-dashed border-border flex flex-col items-center justify-center text-center">
                                <div className="w-16 h-16 rounded-3xl bg-muted/50 flex items-center justify-center text-slate-300 mb-4">
                                    <ClipboardList className="w-8 h-8" />
                                </div>
                                <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">No tasks currently active for this work order.</p>
                                <button type="button" onClick={addTask} className="mt-4 text-[13px] font-black text-primary hover:underline uppercase tracking-widest">
                                    Add your first task
                                </button>
                            </div>
                        )}

                        {/* Tasks List */}
                        <Reorder.Group axis="y" values={tasks} onReorder={setTasks} className="space-y-6">
                            {tasks.map((task) => (
                                <Reorder.Item key={task.id} value={task} className="relative group/task">
                                    <div className="bg-card border border-border rounded-[24px] overflow-hidden shadow-sm hover:shadow-md transition-all">
                                        <div className="p-7 space-y-6">
                                            {/* Task Header Row: Input + Type + Trash */}
                                            <div className="flex items-center gap-4">
                                                {/* Drag handle */}
                                                <div className="text-slate-300 hover:text-slate-600 cursor-grab active:cursor-grabbing p-1 transition-colors shrink-0">
                                                    <GripVertical className="w-5 h-5" />
                                                </div>

                                                <div className="flex-1">
                                                    <input 
                                                        type="text"
                                                        placeholder="Task protocol or description..."
                                                        className="w-full px-4 py-3 bg-[#fdfdfd] border-2 border-slate-100 rounded-xl text-[15px] font-bold text-slate-800 outline-none focus:border-primary transition-all"
                                                        value={task.text}
                                                        onChange={(e) => updateTask(task.id, { text: e.target.value })}
                                                    />
                                                </div>

                                                <div className="relative group/type">
                                                    <select 
                                                        className="appearance-none flex items-center gap-2 px-5 py-3 bg-card border-2 border-border rounded-xl text-[14px] font-bold text-slate-600 outline-none pr-10 cursor-pointer hover:border-primary/40 transition-all"
                                                        value={task.type || 'Inspection'}
                                                        onChange={(e) => updateTask(task.id, { type: e.target.value })}
                                                    >
                                                        <option value="Inspection">Inspection</option>
                                                        <option value="Status">Status</option>
                                                        <option value="Number">Number</option>
                                                        <option value="Text">Text</option>
                                                        <option value="Meter">Meter</option>
                                                        <option value="Checkbox">Checkbox</option>
                                                        <option value="Multiple Choice">Multiple Choice</option>
                                                        <option value="Signature">Signature</option>
                                                        <option value="Warning">Warning</option>
                                                    </select>
                                                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                                                </div>

                                                <button 
                                                    type="button"
                                                    onClick={() => removeTask(task.id)} 
                                                    className="p-3 text-red-500 hover:bg-red-50 rounded-xl transition-all"
                                                    title="Delete task"
                                                >
                                                    <Trash2 className="w-5 h-5" />
                                                </button>
                                            </div>

                                            {/* Action Buttons & Toggle Row: ADD ASSET | ASSIGNEE | INSTRUCTIONS ... REQUIRED */}
                                            <div className="flex flex-wrap items-center justify-between gap-4">
                                                <div className="flex flex-wrap items-center gap-3">
                                                    {/* ADD ASSET */}
                                                    {task.assetId ? (
                                                        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-primary rounded-xl text-[12px] font-black border border-blue-200 shadow-sm">
                                                            <Box className="w-4 h-4 text-primary shrink-0" />
                                                            <span className="max-w-[140px] truncate">
                                                                {assetList.find((a: Asset) => a.id === task.assetId)?.name || 'Asset'}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => updateTask(task.id, { assetId: null })}
                                                                className="p-0.5 hover:bg-blue-200/60 rounded-md text-blue-500 hover:text-blue-800 transition-colors"
                                                            >
                                                                <X className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <div className="relative">
                                                            <button 
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setActiveAssetDropdownTaskId(activeAssetDropdownTaskId === task.id ? null : task.id);
                                                                }}
                                                                className="flex items-center gap-2 px-4 py-2 bg-card text-primary rounded-[14px] text-[12px] font-[900] uppercase tracking-wider hover:bg-blue-50 transition-all border-2 border-blue-100 shadow-sm"
                                                            >
                                                                <Box className="w-4 h-4" />
                                                                ADD ASSET
                                                            </button>

                                                            {activeAssetDropdownTaskId === task.id && (
                                                                <>
                                                                    <div className="fixed inset-0 z-[100]" onClick={() => setActiveAssetDropdownTaskId(null)} />
                                                                    <div className="absolute left-0 top-full mt-2 w-72 bg-card border border-border rounded-2xl shadow-2xl py-2 z-[110] animate-in fade-in zoom-in-95 duration-150">
                                                                        <div className="px-3 pb-2 border-b border-border">
                                                                            <div className="relative">
                                                                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                                                                <input
                                                                                    type="text"
                                                                                    placeholder="Search asset..."
                                                                                    value={taskAssetSearch}
                                                                                    onChange={(e) => setTaskAssetSearch(e.target.value)}
                                                                                    className="w-full pl-8 pr-3 py-1.5 text-[12px] bg-muted/40 border border-border rounded-lg outline-none focus:border-primary"
                                                                                    autoFocus
                                                                                />
                                                                            </div>
                                                                        </div>
                                                                        <div className="max-h-52 overflow-y-auto custom-scrollbar">
                                                                            {assetList
                                                                                .filter((a: Asset) => (a.name || '').toLowerCase().includes(taskAssetSearch.toLowerCase()))
                                                                                .map((a: Asset) => (
                                                                                    <button
                                                                                        key={a.id}
                                                                                        type="button"
                                                                                        onClick={() => {
                                                                                            updateTask(task.id, { assetId: a.id });
                                                                                            setActiveAssetDropdownTaskId(null);
                                                                                            setTaskAssetSearch('');
                                                                                        }}
                                                                                        className="w-full text-left px-3.5 py-2 text-[13px] font-bold text-foreground hover:bg-blue-50 hover:text-primary flex items-center gap-2.5 transition-colors"
                                                                                    >
                                                                                        <Box className="w-4 h-4 text-slate-400 shrink-0" />
                                                                                        <span className="truncate">{a.name}</span>
                                                                                    </button>
                                                                                ))}
                                                                            {assetList.length === 0 && (
                                                                                <p className="px-3 py-4 text-[12px] text-slate-400 text-center font-medium">No assets found</p>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                </>
                                                            )}
                                                        </div>
                                                    )}

                                                    {/* ASSIGNEE */}
                                                    {task.assignedToId ? (
                                                        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-primary rounded-xl text-[12px] font-black border border-blue-200 shadow-sm">
                                                            <div className="w-6 h-6 rounded-full bg-blue-200 text-primary flex items-center justify-center text-[10px] font-black shrink-0">
                                                                {(userList.find((u: any) => u.id === task.assignedToId || u.userOrgId === task.assignedToId)?.name || 'U')[0]}
                                                            </div>
                                                            <span className="max-w-[140px] truncate">
                                                                {userList.find((u: any) => u.id === task.assignedToId || u.userOrgId === task.assignedToId)?.name || 'Assigned'}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => updateTask(task.id, { assignedToId: null })}
                                                                className="p-0.5 hover:bg-blue-200/60 rounded-md text-blue-500 hover:text-blue-800 transition-colors"
                                                            >
                                                                <X className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <div className="relative">
                                                            <button 
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setActiveUserDropdownTaskId(activeUserDropdownTaskId === task.id ? null : task.id);
                                                                }}
                                                                className="flex items-center gap-2 px-3.5 py-1.5 bg-card rounded-full border-2 border-slate-100 shadow-sm hover:border-blue-200 hover:bg-blue-50/50 transition-all text-slate-600"
                                                            >
                                                                <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-[11px] font-black text-slate-500">
                                                                    <UserIcon className="w-3.5 h-3.5" />
                                                                </div>
                                                                <span className="text-[13px] font-black text-muted-foreground pr-1">Assignee</span>
                                                                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                                            </button>

                                                            {activeUserDropdownTaskId === task.id && (
                                                                <>
                                                                    <div className="fixed inset-0 z-[100]" onClick={() => setActiveUserDropdownTaskId(null)} />
                                                                    <div className="absolute left-0 top-full mt-2 w-72 bg-card border border-border rounded-2xl shadow-2xl py-2 z-[110] animate-in fade-in zoom-in-95 duration-150">
                                                                        <div className="px-3 pb-2 border-b border-border">
                                                                            <div className="relative">
                                                                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                                                                <input
                                                                                    type="text"
                                                                                    placeholder="Search technician..."
                                                                                    value={taskUserSearch}
                                                                                    onChange={(e) => setTaskUserSearch(e.target.value)}
                                                                                    className="w-full pl-8 pr-3 py-1.5 text-[12px] bg-muted/40 border border-border rounded-lg outline-none focus:border-primary"
                                                                                    autoFocus
                                                                                />
                                                                            </div>
                                                                        </div>
                                                                        <div className="max-h-52 overflow-y-auto custom-scrollbar">
                                                                            {userList
                                                                                .filter((u: any) => (u.name || u.email || '').toLowerCase().includes(taskUserSearch.toLowerCase()))
                                                                                .map((u: any) => (
                                                                                    <button
                                                                                        key={u.id}
                                                                                        type="button"
                                                                                        onClick={() => {
                                                                                            updateTask(task.id, { assignedToId: u.userOrgId || u.id });
                                                                                            setActiveUserDropdownTaskId(null);
                                                                                            setTaskUserSearch('');
                                                                                        }}
                                                                                        className="w-full text-left px-3.5 py-2 text-[13px] font-bold text-foreground hover:bg-blue-50 hover:text-primary flex items-center gap-2.5 transition-colors"
                                                                                    >
                                                                                        <div className="w-6 h-6 rounded-full bg-muted text-slate-600 flex items-center justify-center text-[10px] font-black shrink-0">
                                                                                            {(u.name || u.email || '?')[0].toUpperCase()}
                                                                                        </div>
                                                                                        <span className="truncate">{u.name || u.email}</span>
                                                                                    </button>
                                                                                ))}
                                                                            {userList.length === 0 && (
                                                                                <p className="px-3 py-4 text-[12px] text-slate-400 text-center font-medium">No users found</p>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                </>
                                                            )}
                                                        </div>
                                                    )}

                                                    {/* INSTRUCTIONS */}
                                                    <button 
                                                        type="button"
                                                        onClick={() => {
                                                            setEditingInstructionTaskId(task.id);
                                                            setInstructionDraft({
                                                                description: task.instruction || '',
                                                                photos: task.instructionPhotos || [],
                                                                urlTitle: task.instructionUrlTitle || '',
                                                                url: task.instructionUrl || ''
                                                            });
                                                        }}
                                                        className={cn(
                                                            "flex items-center gap-2 px-4 py-2 rounded-[14px] text-[12px] font-[900] uppercase tracking-wider transition-all border-2 shadow-sm",
                                                            (task.instruction || task.instructionPhotos?.length || task.instructionUrl)
                                                                ? "bg-blue-50 text-primary border-blue-200"
                                                                : "bg-card text-primary border-blue-100 hover:bg-blue-50"
                                                        )}
                                                    >
                                                        <Wrench className="w-4 h-4" />
                                                        <span>INSTRUCTIONS</span>
                                                        {(task.instruction || task.instructionPhotos?.length || task.instructionUrl) && (
                                                            <span className="w-2 h-2 rounded-full bg-primary" />
                                                        )}
                                                    </button>
                                                </div>

                                                {/* REQUIRED TOGGLE */}
                                                <div className="flex items-center gap-3 pr-2">
                                                    <span className="text-[14px] font-black text-slate-400">Required</span>
                                                    <button 
                                                        type="button"
                                                        onClick={() => updateTask(task.id, { isRequired: !task.isRequired })}
                                                        className={cn(
                                                            "w-12 h-6 rounded-full transition-all relative",
                                                            task.isRequired ? "bg-primary" : "bg-slate-200"
                                                        )}
                                                    >
                                                        <div className={cn(
                                                            "absolute top-1 w-4 h-4 bg-card rounded-full transition-all shadow-sm",
                                                            task.isRequired ? "left-7" : "left-1"
                                                        )} />
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Requirements Expandable Section */}
                                            <div className="border-t border-slate-50 pt-6">
                                                <button 
                                                    type="button"
                                                    onClick={() => updateTask(task.id, { isExpanded: !task.isExpanded })}
                                                    className="w-full flex items-center justify-between group/expand"
                                                >
                                                    <span className="text-[15px] font-[900] text-foreground">Additional Requirements</span>
                                                    <ChevronDown className={cn("w-6 h-6 text-slate-300 group-hover/expand:text-slate-600 transition-all", !task.isExpanded && "-rotate-90")} />
                                                </button>
                                                
                                                {task.isExpanded && (
                                                    <div className="mt-8 space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
                                                        {[
                                                            { id: 'notes', label: 'Notes', desc: 'Require technician to add a note with this task.', icon: <Type className="w-5 h-5" /> },
                                                            { id: 'photo', label: 'Photo', desc: 'Require technician to upload images (up to 20).', icon: <ImageIcon className="w-5 h-5" /> },
                                                            { id: 'url', label: 'URL', desc: 'Require technician to attach a relevant link.', icon: <LinkIcon className="w-5 h-5" /> },
                                                            { id: 'reading', label: 'Meter Reading', desc: 'Require technician to record a meter reading.', icon: <Gauge className="w-5 h-5" /> },
                                                            { id: 'signature', label: 'Signature', desc: 'Require technician to sign off on this task.', icon: <FileSignature className="w-5 h-5" /> },
                                                            { id: 'barcode', label: 'Barcode', desc: 'Require technician to scan a barcode/QR code.', icon: <Barcode className="w-5 h-5" /> }
                                                        ].map((item) => (
                                                            <div key={item.id} className="p-5 bg-[#fdfdfd] border border-slate-100 rounded-[20px] flex items-center justify-between hover:border-border transition-all shadow-sm">
                                                                <div className="flex items-center gap-5">
                                                                    <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-primary border border-blue-100/50">
                                                                        {item.icon}
                                                                    </div>
                                                                    <div>
                                                                        <p className="text-[15px] font-[900] text-foreground">{item.label}</p>
                                                                        <p className="text-[13px] font-bold text-slate-400">{item.desc}</p>
                                                                    </div>
                                                                </div>
                                                                <button 
                                                                    type="button"
                                                                    onClick={() => updateTask(task.id, { requirements: { ...task.requirements, [item.id]: !task.requirements?.[item.id] } })}
                                                                    className={cn(
                                                                        "w-12 h-6 rounded-full transition-all relative",
                                                                        task.requirements?.[item.id] ? "bg-primary" : "bg-slate-200"
                                                                    )}
                                                                >
                                                                    <div className={cn(
                                                                        "absolute top-1 w-4 h-4 bg-card rounded-full transition-all shadow-sm",
                                                                        task.requirements?.[item.id] ? "left-7" : "left-1"
                                                                    )} />
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </Reorder.Item>
                            ))}
                        </Reorder.Group>
                    </section>

                    {/* Documents & Reference */}
                    <section className="bg-card border border-border/70 rounded-2xl p-5 shadow-2xs space-y-4 lg:col-start-1 lg:row-start-4">
                        <h3 className="text-[15px] font-bold tracking-tight text-foreground pb-2 border-b border-border/50 flex items-center gap-2">
                            <Paperclip className="w-4 h-4 text-primary shrink-0" />
                            <span>Documents &amp; Reference</span>
                        </h3>

                        <div className="space-y-3">
                            <div className="space-y-2">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Files</label>
                                
                                {/* Upload / Drop Zone */}
                                <div
                                    className="relative border-2 border-dashed border-border rounded-xl p-5 flex flex-col items-center justify-center gap-2.5 hover:border-primary/50 hover:bg-primary/5 transition-all cursor-pointer group bg-muted/20"
                                    onClick={() => documentInputRef.current?.click()}
                                    onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('border-primary', 'bg-primary/10/40'); }}
                                    onDragLeave={(e) => { e.currentTarget.classList.remove('border-primary', 'bg-primary/10/40'); }}
                                    onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('border-primary', 'bg-primary/10/40'); handleAddDocuments(e.dataTransfer.files); }}
                                >
                                    <div className="w-12 h-12 rounded-2xl bg-muted/50 border border-slate-100 flex items-center justify-center group-hover:scale-110 transition-transform">
                                        <Paperclip className="w-6 h-6 text-slate-400 group-hover:text-primary transition-colors" />
                                    </div>
                                    <div className="text-center">
                                        <p className="text-[14px] font-black text-foreground/90">Drop files here or <span className="text-primary underline underline-offset-2">browse</span></p>
                                        <p className="text-[11px] text-slate-400 font-medium mt-1">PDF, DOCX, XLSX, XLS, PPT, ZIP and more · Up to 20MB</p>
                                    </div>
                                    <div className="flex items-center gap-2 px-4 py-2 bg-muted rounded-xl group-hover:bg-primary/10 transition-colors">
                                        <Upload className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
                                        <span className="text-[12px] font-black text-muted-foreground group-hover:text-primary uppercase tracking-wider transition-colors">Upload Files</span>
                                    </div>
                                    <input
                                        ref={documentInputRef}
                                        type="file"
                                        multiple
                                        className="hidden"
                                        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.zip,.rar,.7z,image/*"
                                        onChange={(e) => handleAddDocuments(e.target.files)}
                                    />
                                </div>

                                {/* Staged Documents List */}
                                {documents.length > 0 && (
                                    <div className="space-y-2">
                                        {documents.map((doc, i) => {
                                            const icon = getDocIcon(doc);
                                            return (
                                                <div key={i} className="flex items-center gap-3 px-4 py-3 bg-muted/50 rounded-2xl border border-slate-100 group hover:border-border transition-all">
                                                    <div className={`w-10 h-10 rounded-xl ${icon.bg} flex items-center justify-center flex-shrink-0`}>
                                                        <span className={`text-[10px] font-black ${icon.text}`}>{icon.label}</span>
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-[13px] font-bold text-slate-800 truncate">{doc.name}</p>
                                                        <p className="text-[11px] text-slate-400 font-medium">{formatFileSize(doc.size)}</p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveDocument(i)}
                                                        className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl opacity-0 group-hover:opacity-100 transition-all"
                                                        title="Remove file"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            );
                                        })}
                                        <div className="flex items-center justify-between px-4 py-2.5 bg-muted/50 rounded-xl border border-slate-100 mt-2">
                                            <span className="text-[12px] font-bold text-slate-600 flex items-center gap-2">
                                                <File className="w-3.5 h-3.5 text-primary" />
                                                {documents.length} file{documents.length !== 1 ? 's' : ''} staged — will upload on save
                                            </span>
                                            <button 
                                                type="button" 
                                                onClick={() => setDocuments([])} 
                                                className="text-[11px] font-black text-red-400 hover:text-red-600 uppercase tracking-wider transition-colors"
                                            >
                                                Clear All
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Existing Attached Files from Work Order */}
                                {workOrder?.files && workOrder.files.length > 0 && (
                                    <div className="space-y-2 pt-2">
                                        <label className="text-[11px] font-black text-muted-foreground uppercase tracking-widest">Existing Attachments</label>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            {workOrder.files.map((f: any, idx: number) => {
                                                const icon = getDocIcon({ filename: f.filename });
                                                return (
                                                    <div key={f.id || idx} className="flex items-center gap-3 px-3.5 py-2.5 bg-card rounded-xl border border-border shadow-xs">
                                                        <div className={`w-8 h-8 rounded-lg ${icon.bg} flex items-center justify-center flex-shrink-0`}>
                                                            <span className={`text-[9px] font-black ${icon.text}`}>{icon.label}</span>
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <a 
                                                                href={getFileUrl(f.url)}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="text-[12px] font-bold text-slate-700 hover:text-primary truncate block"
                                                                title={f.filename}
                                                            >
                                                                {f.filename}
                                                            </a>
                                                            {f.size && <span className="text-[10px] text-slate-400">{formatFileSize(f.size)}</span>}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-3 pt-6 relative">
                                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Purchase Order</label>
                                <div 
                                    onClick={() => toggleDropdown('po')}
                                    className="w-full px-5 py-4 bg-card border border-border rounded-xl flex items-center justify-between cursor-pointer hover:border-slate-300 transition-all"
                                >
                                    <span className={cn("text-[14px] font-bold", selectedPoId ? "text-slate-800" : "text-slate-400")}>
                                        {purchaseOrders.find((p: any) => p.id === selectedPoId)?.number || 'Select...'}
                                    </span>
                                    <ChevronDown className="w-5 h-5 text-slate-300" />
                                </div>
                                
                                {dropdowns.po && (
                                    <div className="absolute top-full left-0 right-0 mt-2 popover-solid rounded-xl shadow-xl z-50 py-2 border border-slate-100 max-h-48 overflow-y-auto custom-scrollbar">
                                        <button 
                                            type="button"
                                            onClick={() => { setSelectedPoId(null); toggleDropdown('po'); }}
                                            className="w-full text-left px-5 py-2.5 text-[14px] font-bold text-slate-400 hover:bg-muted/50 transition-all"
                                        >
                                            None / Clear
                                        </button>
                                        {purchaseOrders.map((p: any) => (
                                            <button 
                                                key={p.id} 
                                                type="button"
                                                onClick={() => { setSelectedPoId(p.id); toggleDropdown('po'); }}
                                                className="w-full text-left px-5 py-2.5 text-[14px] font-bold text-slate-600 hover:bg-muted/50 transition-all"
                                            >
                                                {p.number} - {p.vendor?.name || 'No Vendor'}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="pt-8 flex items-center justify-between">
                                <div className="space-y-1">
                                    <h4 className="text-[14px] font-black text-slate-800">Signature Required</h4>
                                    <p className="text-[12px] font-bold text-slate-400">Require technicians to upload a signature image in order to complete this work order.</p>
                                </div>
                                <button 
                                    type="button"
                                    onClick={() => setSignatureRequired(!signatureRequired)}
                                    className={cn(
                                        "w-12 h-6 rounded-full transition-all relative",
                                        signatureRequired ? "bg-primary" : "bg-slate-200"
                                    )}
                                >
                                    <div className={cn(
                                        "absolute top-1 w-4 h-4 bg-card rounded-full transition-all",
                                        signatureRequired ? "left-7" : "left-1"
                                    )} />
                                </button>
                            </div>
                        </div>
                    </section>
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-3 border-t border-border/60 flex items-center justify-between gap-3 bg-card z-10">
                    <div className="min-h-[20px] text-xs font-medium">
                        {isDirty && !isLocked && (
                            <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                Unsaved changes
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-3">
                    <button type="button" onClick={onClose} className="px-6 py-2 border border-border rounded-xl text-sm font-bold text-foreground/80 hover:bg-muted/60 transition-all">Cancel</button>
                    <button 
                        type="button"
                        disabled={isLocked}
                        onClick={handleSave} 
                        className={cn(
                            "px-8 py-2.5 rounded-xl text-[14px] font-black transition-all",
                            isLocked 
                                ? "bg-muted text-slate-400 cursor-not-allowed border border-border" 
                                : "bg-primary hover:bg-primary/90 text-white shadow-lg shadow-primary/20 active:scale-95"
                        )}
                    >
                        {isLocked ? 'Locked (Signed)' : 'Save Changes'}
                    </button>
                    </div>
                </div>
            </div>

            {/* Task Instructions Drawer/Modal */}
            <AnimatePresence>
                {editingInstructionTaskId && (
                    <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4">
                        <div 
                            className="fixed inset-0 bg-[#0F172A]/70 backdrop-blur-xs transition-opacity" 
                            onClick={() => setEditingInstructionTaskId(null)} 
                        />
                        
                        <div className="relative bg-card border border-border w-full max-w-[560px] rounded-[24px] shadow-2xl overflow-hidden flex flex-col z-10 animate-in zoom-in-95 duration-200">
                            {/* Header */}
                            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
                                <h3 className="text-[18px] font-black text-slate-800">Task Instructions</h3>
                                <button
                                    type="button"
                                    onClick={() => setEditingInstructionTaskId(null)}
                                    className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-muted/60 rounded-full transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Body */}
                            <div className="p-6 space-y-5">
                                {/* Description */}
                                <div className="space-y-1.5">
                                    <label className="text-[13px] font-black text-muted-foreground uppercase tracking-wider">Description</label>
                                    <textarea
                                        rows={3}
                                        placeholder="Enter specific instructions or procedure notes for the technician..."
                                        value={instructionDraft.description}
                                        onChange={(e) => setInstructionDraft(prev => ({ ...prev, description: e.target.value }))}
                                        className="w-full border border-border rounded-xl p-3 text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-primary transition-all resize-y bg-card"
                                    />
                                </div>

                                {/* Photos (Up To 20) */}
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[13px] font-black text-muted-foreground uppercase tracking-wider">Photos (Up To 20)</label>
                                        {instructionDraft.photos.length > 0 && (
                                            <span className="text-[12px] font-bold text-slate-400">{instructionDraft.photos.length} / 20</span>
                                        )}
                                    </div>

                                    <input
                                        type="file"
                                        ref={instructionPhotoInputRef}
                                        accept="image/*"
                                        multiple
                                        className="hidden"
                                        onChange={(e) => handleInstructionPhotoUpload(e.target.files)}
                                    />

                                    <div
                                        onClick={() => instructionPhotoInputRef.current?.click()}
                                        onDragOver={(e) => e.preventDefault()}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            handleInstructionPhotoUpload(e.dataTransfer.files);
                                        }}
                                        className="border-2 border-dashed border-border rounded-xl py-6 px-4 flex items-center justify-center gap-2 cursor-pointer hover:border-slate-400 hover:bg-muted/30 transition-all"
                                    >
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                instructionPhotoInputRef.current?.click();
                                            }}
                                            className="px-4 py-1.5 border border-border rounded-lg text-[13px] font-bold text-slate-700 bg-card hover:bg-muted/50 shadow-sm"
                                        >
                                            Upload
                                        </button>
                                        <span className="text-[13px] font-medium text-slate-500">or drop a photo</span>
                                    </div>

                                    {/* Photo Previews */}
                                    {instructionDraft.photos.length > 0 && (
                                        <div className="flex flex-wrap gap-2 pt-2 max-h-36 overflow-y-auto custom-scrollbar">
                                            {instructionDraft.photos.map((photo, pIdx) => (
                                                <div key={pIdx} className="relative w-16 h-16 rounded-xl overflow-hidden border border-border group/img">
                                                    <img src={photo} alt="" className="w-full h-full object-cover" />
                                                    <button
                                                        type="button"
                                                        onClick={() => setInstructionDraft(prev => ({ ...prev, photos: prev.photos.filter((_, i) => i !== pIdx) }))}
                                                        className="absolute top-1 right-1 bg-black/60 hover:bg-black/80 text-white rounded-full p-0.5 opacity-0 group-hover/img:opacity-100 transition-opacity"
                                                    >
                                                        <X className="w-3 h-3" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* URL */}
                                <div className="space-y-1.5">
                                    <label className="text-[13px] font-black text-muted-foreground uppercase tracking-wider">Reference Link</label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="text"
                                            placeholder="Link title (e.g. Service Manual)"
                                            value={instructionDraft.urlTitle}
                                            onChange={(e) => setInstructionDraft(prev => ({ ...prev, urlTitle: e.target.value }))}
                                            className="flex-1 border border-border rounded-xl px-3.5 py-2.5 text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-primary transition-all bg-card"
                                        />
                                        <input
                                            type="text"
                                            placeholder="https://"
                                            value={instructionDraft.url}
                                            onChange={(e) => setInstructionDraft(prev => ({ ...prev, url: e.target.value }))}
                                            className="flex-1 border border-border rounded-xl px-3.5 py-2.5 text-[14px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-primary transition-all bg-card"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Footer */}
                            <div className="border-t border-border px-6 py-4 flex items-center justify-end gap-3 bg-muted/20">
                                <button
                                    type="button"
                                    onClick={() => setEditingInstructionTaskId(null)}
                                    className="px-5 py-2 border border-border rounded-xl text-[14px] font-bold text-slate-600 bg-card hover:bg-muted/50 transition-colors shadow-sm"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (editingInstructionTaskId) {
                                            updateTask(editingInstructionTaskId, {
                                                instruction: instructionDraft.description,
                                                instructionPhotos: instructionDraft.photos,
                                                instructionUrlTitle: instructionDraft.urlTitle,
                                                instructionUrl: instructionDraft.url
                                            });
                                        }
                                        setEditingInstructionTaskId(null);
                                    }}
                                    className="px-6 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-[14px] font-bold transition-colors shadow-md shadow-primary/20"
                                >
                                    Save
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </AnimatePresence>
            <AnimatePresence>
                {selectedPartForInspector && (
                    <PartInspector
                        part={selectedPartForInspector}
                        onClose={() => setSelectedPartForInspector(null)}
                    />
                )}
            </AnimatePresence>
        </div>,
        document.body
    );
};
