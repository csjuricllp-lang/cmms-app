import { useState } from 'react';
import { Clock, Plus, Search, Calendar as CalendarIcon, Users, X, UserPlus, Trash2, Edit2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { TableEmptyState } from '../components/EmptyState';
import { useShifts } from '../hooks/useData';
import { useUsers } from '../hooks/useUsers';
import { toast } from 'react-hot-toast';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { MobileShifts } from './MobileShifts';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const ShiftsPage = () => {
    const { shifts, isLoading, createShift, updateShift, deleteShift } = useShifts();
    const [searchQuery, setSearchQuery] = useState('');
    const [currentView, setCurrentView] = useState<'List' | 'Calendar'>('List');
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [selectedShift, setSelectedShift] = useState<any>(null);
    const { data: users } = useUsers();

    // Form states
    const [name, setName] = useState('');
    const [startTime, setStartTime] = useState('09:00');
    const [endTime, setEndTime] = useState('17:00');
    const [workDays, setWorkDays] = useState<number[]>([1, 2, 3, 4, 5]);
    const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
    
    // Team member search
    const [searchTerm, setSearchTerm] = useState('');
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);

    const filteredUsers = users?.filter(u => 
        !selectedUserIds.includes(u.userOrgId) && 
        u.name?.toLowerCase().includes(searchTerm.toLowerCase())
    ) || [];

    const filteredShifts = (shifts || []).filter(s => s.name.toLowerCase().includes(searchQuery.toLowerCase()));

    // Helpers for calendar rendering
    const hours = Array.from({ length: 24 }, (_, i) => i);

    const handleCreateClick = () => {
        setSelectedShift(null);
        setName('');
        setStartTime('09:00');
        setEndTime('17:00');
        setWorkDays([1, 2, 3, 4, 5]);
        setSelectedUserIds([]);
        setSearchTerm('');
        setIsDropdownOpen(false);
        setIsCreateModalOpen(true);
    };

    const handleEditClick = (shift: any) => {
        setSelectedShift(shift);
        setName(shift.name);
        setStartTime(shift.startTime);
        setEndTime(shift.endTime);
        setWorkDays(shift.workDays);
        setSelectedUserIds(shift.userIds || []);
        setSearchTerm('');
        setIsDropdownOpen(false);
        setIsCreateModalOpen(true);
    };

    const handleToggleDay = (dayIndex: number) => {
        setWorkDays(prev => 
            prev.includes(dayIndex) 
                ? prev.filter(d => d !== dayIndex) 
                : [...prev, dayIndex].sort()
        );
    };

    const handleSave = async (addAnother: boolean = false) => {
        if (!name.trim()) {
            toast.error('Shift name is required');
            return;
        }

        try {
            if (selectedShift) {
                await updateShift.mutateAsync({
                    id: selectedShift.id,
                    name,
                    startTime,
                    endTime,
                    workDays,
                    userIds: selectedUserIds
                });
                toast.success('Shift updated successfully');
            } else {
                await createShift.mutateAsync({
                    name,
                    startTime,
                    endTime,
                    workDays,
                    userIds: selectedUserIds
                });
                toast.success('Shift created successfully');
            }
            
            if (addAnother) {
                setName('');
                setSelectedUserIds([]);
                setSearchTerm('');
                // keep the modal open and reset name
            } else {
                setIsCreateModalOpen(false);
                setSelectedShift(null);
            }
        } catch (error) {
            toast.error('Failed to save shift');
        }
    };

    const handleDelete = async (id: string) => {
        if (!window.confirm('Are you sure you want to delete this shift?')) return;
        try {
            await deleteShift.mutateAsync(id);
            toast.success('Shift deleted successfully');
        } catch (error) {
            toast.error('Failed to delete shift');
        }
    };

    const isMobile = useMediaQuery('(max-width: 768px)');
    if (isMobile) return <MobileShifts />;

    return (
        <div className="flex h-full bg-transparent overflow-hidden animate-in fade-in duration-500">
            <div className="flex-1 flex flex-col h-full overflow-hidden bg-transparent">
                {/* Header */}
                <div className="h-12 flex items-center px-4 md:px-6 bg-card border-b border-slate-100 z-50 shrink-0">
                    <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/10 flex items-center justify-center">
                            <Clock className="w-4 h-4 text-primary" />
                        </div>
                        <h1 className="text-[18px] font-semibold text-primary tracking-tight whitespace-nowrap">Shifts Management</h1>
                    </div>

                    <div className="flex-1" />

                    <div className="flex items-center gap-2.5">
                        <div className="flex bg-muted p-0.5 rounded-lg">
                            {['List', 'Calendar'].map((view) => (
                                <button
                                    key={view}
                                    onClick={() => setCurrentView(view as any)}
                                    className={cn(
                                        "flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider transition-all",
                                        currentView === view ? "bg-card text-primary shadow-2xs" : "text-slate-400 hover:text-slate-600"
                                    )}
                                >
                                    {view === 'List' ? <Users className="w-3.5 h-3.5" /> : <CalendarIcon className="w-3.5 h-3.5" />}
                                    {view}
                                </button>
                            ))}
                        </div>
                        <div className="h-5 w-px bg-slate-200" />
                        <button 
                            onClick={handleCreateClick}
                            className="flex items-center gap-1.5 h-8 px-3 bg-primary hover:bg-primary/90 text-white rounded-lg text-xs font-bold transition-all shadow-sm active:scale-95 whitespace-nowrap"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Create Shift</span>
                        </button>
                    </div>
                </div>

                {/* Filter Bar */}
                <div className="h-11 bg-card border-b border-slate-100 flex items-center justify-between px-4 md:px-6 z-40 shrink-0">
                    <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
                        <span className="font-bold text-primary mr-1">{filteredShifts.length}</span>
                        Shift{filteredShifts.length !== 1 ? 's' : ''} Returned
                    </span>
                    <div className="relative w-56">
                        <input
                            type="text"
                            placeholder="Search shifts..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-8 pl-3 pr-8 bg-muted/50 border border-border/60 rounded-lg text-xs text-foreground outline-none focus:bg-card focus:border-primary/80 transition-all font-medium"
                        />
                        <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                    </div>
                </div>

                {/* Main Content */}
                {isLoading ? (
                    <div className="flex-1 flex items-center justify-center">
                        <div className="w-8 h-8 rounded-full border-4 border-primary/10 border-t-indigo-600 animate-spin" />
                    </div>
                ) : currentView === 'List' ? (
                    <div className="flex-1 p-4 overflow-auto custom-scrollbar">
                        <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
                            <table className="w-full text-left border-collapse">
                                <thead className="bg-primary text-white">
                                    <tr className="border-b border-primary/20">
                                        <th className="px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-white/95">Shift Name</th>
                                        <th className="px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-white/95">Schedule</th>
                                        <th className="px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-white/95">Work Days</th>
                                        <th className="px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-white/95">Assigned Users</th>
                                        <th className="px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-white/95 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredShifts.length === 0 ? (
                                        <TableEmptyState 
                                            variant="person" 
                                            title="No Shifts Found" 
                                            description="Create a shift to start managing schedules." 
                                            colSpan={5} 
                                        />
                                    ) : (
                                        filteredShifts.map(shift => (
                                            <tr key={shift.id} className="hover:bg-muted/40 transition-colors group">
                                                <td className="px-4 py-2.5">
                                                    <span className="text-[13px] font-bold text-foreground">{shift.name}</span>
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="flex items-center gap-1.5">
                                                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                                                        <span className="text-[13px] font-semibold text-foreground/90">{shift.startTime} - {shift.endTime}</span>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="flex items-center gap-1">
                                                        {DAYS.map((day, index) => (
                                                            <div 
                                                                key={day} 
                                                                className={cn(
                                                                    "w-6 h-6 rounded flex items-center justify-center text-[10px] font-black transition-colors",
                                                                    shift.workDays.includes(index) ? "bg-primary/15 text-primary/90 border border-primary/20" : "bg-transparent text-slate-300 border border-slate-100"
                                                                )}
                                                            >
                                                                {day.charAt(0)}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="flex items-center gap-2">
                                                        <div className="flex -space-x-2">
                                                            {[...Array(Math.min(3, shift.usersCount))].map((_, i) => (
                                                                <div key={i} className="w-6 h-6 rounded-full bg-slate-200 border-2 border-white flex items-center justify-center text-[8px] font-bold text-slate-600">
                                                                    U{i+1}
                                                                </div>
                                                            ))}
                                                        </div>
                                                        <span className="text-xs font-semibold text-muted-foreground">{shift.usersCount} users</span>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button 
                                                            onClick={() => handleEditClick(shift)}
                                                            className="p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-primary transition-colors"
                                                            title="Edit Shift"
                                                        >
                                                            <Edit2 className="w-4 h-4" />
                                                        </button>
                                                        <button 
                                                            onClick={() => handleDelete(shift.id)}
                                                            className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-600 transition-colors"
                                                            title="Delete Shift"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ) : (
                    <div className="flex-1 p-6 overflow-hidden flex flex-col">
                        <div className="bg-card rounded-2xl border border-border shadow-sm flex-1 flex flex-col overflow-hidden">
                            <div className="p-4 border-b border-slate-100 bg-transparent flex items-center justify-between">
                                <h2 className="text-[14px] font-black text-slate-800">Weekly Shift Coverage</h2>
                                <div className="flex items-center gap-4 text-[12px] font-bold text-muted-foreground">
                                    <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-primary/80" /> Coverage</div>
                                </div>
                            </div>
                            <div className="flex-1 overflow-auto custom-scrollbar relative">
                                <div className="min-w-[800px] h-full flex">
                                    {/* Time Sidebar */}
                                    <div className="w-16 border-r border-slate-100 flex flex-col shrink-0">
                                        <div className="h-10 border-b border-slate-100 bg-transparent" />
                                        {hours.map(h => (
                                            <div key={h} className="h-12 border-b border-slate-50 relative">
                                                <span className="absolute -top-2.5 right-2 text-[10px] font-black text-slate-400">{String(h).padStart(2, '0')}:00</span>
                                            </div>
                                        ))}
                                    </div>
                                    
                                    {/* Days Grid */}
                                    <div className="flex-1 flex">
                                        {DAYS.map((day, index) => (
                                            <div key={day} className="flex-1 border-r border-slate-100 relative min-w-[120px]">
                                                <div className="h-10 border-b border-slate-100 bg-transparent flex items-center justify-center sticky top-0 z-10">
                                                    <span className="text-[12px] font-black text-slate-600 uppercase tracking-wider">{day}</span>
                                                </div>
                                                <div className="relative h-[1152px]">
                                                    {filteredShifts.map((shift, sIdx) => {
                                                        if (!shift.workDays.includes(index)) return null;
                                                        
                                                        const startH = parseInt(shift.startTime.split(':')[0]) || 0;
                                                        const endH = parseInt(shift.endTime.split(':')[0]) || 0;
                                                        const top = startH * 48;
                                                        let height = (endH > startH ? endH - startH : (24 - startH) + endH) * 48;
                                                        if (height <= 0) height = 48;
                                                        
                                                        const colors = [
                                                            'bg-primary/15 border-primary/20 text-primary/90',
                                                            'bg-amber-100 border-amber-200 text-amber-700',
                                                            'bg-slate-800 border-slate-700 text-slate-100',
                                                            'bg-emerald-100 border-emerald-200 text-emerald-700'
                                                        ];

                                                        return (
                                                            <div 
                                                                key={`${shift.id}-${day}`}
                                                                className={cn(
                                                                    "absolute left-1 right-1 rounded-lg border p-2 shadow-sm flex flex-col gap-1 overflow-hidden transition-all hover:ring-2 ring-primary/50 cursor-pointer hover:z-20",
                                                                    colors[sIdx % colors.length]
                                                                )}
                                                                style={{ top: `${top}px`, height: `${height}px` }}
                                                                onClick={() => handleEditClick(shift)}
                                                            >
                                                                <span className="text-[11px] font-black leading-tight truncate">{shift.name}</span>
                                                                <span className="text-[9px] font-bold opacity-80">{shift.startTime} - {shift.endTime}</span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                                <div className="absolute inset-0 pointer-events-none mt-10">
                                                    {hours.map(h => (
                                                        <div key={h} className="h-12 border-b border-slate-50 w-full" />
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Create/Edit Modal */}
            <AnimatePresence>
                {isCreateModalOpen && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/20 backdrop-blur-sm">
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 10 }}
                            className="bg-card rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-border"
                        >
                            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-transparent">
                                <h2 className="text-lg font-black text-slate-800">
                                    {selectedShift ? 'Edit Shift' : 'Create New Shift'}
                                </h2>
                                <button 
                                    onClick={() => { setIsCreateModalOpen(false); setSelectedShift(null); }}
                                    className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-400 transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="p-6 space-y-5">
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Shift Name</label>
                                    <input 
                                        type="text" 
                                        value={name}
                                        onChange={e => setName(e.target.value)}
                                        className="w-full px-4 py-2 bg-transparent border border-border rounded-xl text-[14px] font-bold text-foreground outline-none focus:bg-card focus:border-primary/80/50 transition-colors" 
                                        placeholder="e.g. Morning Shift"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Start Time</label>
                                        <input 
                                            type="time" 
                                            value={startTime}
                                            onChange={e => setStartTime(e.target.value)}
                                            className="w-full px-4 py-2 bg-transparent border border-border rounded-xl text-[14px] font-bold text-foreground outline-none focus:bg-card focus:border-primary/80/50 transition-colors" 
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">End Time</label>
                                        <input 
                                            type="time" 
                                            value={endTime}
                                            onChange={e => setEndTime(e.target.value)}
                                            className="w-full px-4 py-2 bg-transparent border border-border rounded-xl text-[14px] font-bold text-foreground outline-none focus:bg-card focus:border-primary/80/50 transition-colors" 
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Work Days</label>
                                    <div className="flex gap-2">
                                        {DAYS.map((day, i) => (
                                            <button 
                                                key={day}
                                                onClick={() => handleToggleDay(i)}
                                                className={cn(
                                                    "w-10 h-10 rounded-xl flex items-center justify-center text-[12px] font-black transition-colors",
                                                    workDays.includes(i) ? "bg-primary text-white" : "bg-muted text-slate-400 hover:bg-slate-200"
                                                )}
                                            >
                                                {day.charAt(0)}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Team Members */}
                                <div className="space-y-2 relative border-t border-slate-100 pt-4">
                                    <label className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Team Members</label>
                                    
                                    {/* Selected Members Chips */}
                                    {selectedUserIds.length > 0 && (
                                        <div className="flex flex-wrap gap-2 mb-2">
                                            {selectedUserIds.map(id => {
                                                const user = users?.find(u => u.userOrgId === id);
                                                return (
                                                    <div key={id} className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 text-primary rounded-lg text-[13px] font-bold">
                                                        {user?.name || 'Unknown'}
                                                        <button onClick={() => setSelectedUserIds(prev => prev.filter(uid => uid !== id))}>
                                                            <X className="w-3 h-3 hover:text-red-500" />
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    <div className="relative">
                                        <input 
                                            type="text"
                                            placeholder="Search team members..."
                                            value={searchTerm}
                                            onChange={(e) => setSearchTerm(e.target.value)}
                                            onFocus={() => setIsDropdownOpen(true)}
                                            className="w-full px-4 py-2 bg-transparent border border-border rounded-xl text-[14px] font-medium text-foreground focus:border-primary/50 outline-none"
                                        />
                                        {isDropdownOpen && filteredUsers.length > 0 && (
                                            <div className="absolute z-50 bottom-full mb-2 left-0 right-0 bg-card border border-border rounded-xl shadow-lg max-h-48 overflow-y-auto">
                                                {filteredUsers.map(user => (
                                                    <div 
                                                        key={user.userOrgId} 
                                                        className="px-4 py-3 hover:bg-muted cursor-pointer text-[14px] font-medium text-slate-700"
                                                        onClick={() => {
                                                            if (user.shift && user.shift.id !== selectedShift?.id) {
                                                                if (!window.confirm(`${user.name} is currently assigned to the "${user.shift.name}" shift.\n\nAre you sure you want to move them to this shift?`)) {
                                                                    return;
                                                                }
                                                            }
                                                            setSelectedUserIds(prev => [...prev, user.userOrgId]);
                                                            setSearchTerm('');
                                                            setIsDropdownOpen(false);
                                                        }}
                                                    >
                                                        {user.name}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                        {isDropdownOpen && (
                                            <div 
                                                className="fixed inset-0 z-40" 
                                                onClick={() => setIsDropdownOpen(false)} 
                                            />
                                        )}
                                    </div>
                                </div>
                            </div>
                            <div className="p-4 bg-transparent border-t border-slate-100 flex items-center justify-end gap-3">
                                <button 
                                    onClick={() => { setIsCreateModalOpen(false); setSelectedShift(null); }}
                                    className="px-4 py-2 text-[13px] font-black text-slate-600 hover:bg-slate-200 rounded-xl transition-colors"
                                >
                                    Cancel
                                </button>
                                {!selectedShift && (
                                    <button 
                                        onClick={() => handleSave(true)}
                                        disabled={createShift.isPending || updateShift.isPending}
                                        className="px-4 py-2 bg-slate-100 text-slate-600 hover:bg-slate-200 text-[13px] font-black rounded-xl shadow-sm transition-colors disabled:opacity-50"
                                    >
                                        Save & Add Another
                                    </button>
                                )}
                                <button 
                                    onClick={() => handleSave(false)}
                                    disabled={createShift.isPending || updateShift.isPending}
                                    className="px-6 py-2 bg-primary hover:bg-primary/90 text-white text-[13px] font-black rounded-xl shadow-sm transition-colors disabled:opacity-50"
                                >
                                    {selectedShift ? 'Save Changes' : 'Create Shift'}
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
};
