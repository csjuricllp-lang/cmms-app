import React, { useState, useEffect } from 'react';
import { X, ChevronLeft, Search, Plus } from 'lucide-react';
import { useShifts, type Shift } from '../../hooks/useShifts';
import { useUsers } from '../../hooks/useUsers';
import { cn } from '../../lib/utils';
import toast from 'react-hot-toast';

interface NewShiftModalProps {
    isOpen: boolean;
    onClose: () => void;
    shiftToEdit?: Shift | null;
}

const COLORS = ['#3B82F6', '#22C55E', '#EAB308', '#EF4444', '#8B5CF6', '#EC4899'];
const DAYS = [
    { label: 'Mon', value: 1 },
    { label: 'Tue', value: 2 },
    { label: 'Wed', value: 3 },
    { label: 'Thu', value: 4 },
    { label: 'Fri', value: 5 },
    { label: 'Sat', value: 6 },
    { label: 'Sun', value: 0 },
];

export const NewShiftModal: React.FC<NewShiftModalProps> = ({ isOpen, onClose, shiftToEdit }) => {
    const { createShift, updateShift } = useShifts();
    const { data: users } = useUsers();
    
    const [name, setName] = useState('');
    const [color, setColor] = useState(COLORS[0]);
    const [startTime, setStartTime] = useState('09:00');
    const [endTime, setEndTime] = useState('17:00');
    const [workDays, setWorkDays] = useState<number[]>([1, 2, 3, 4, 5]); // Mon-Fri default
    const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
    
    // Team member search
    const [searchTerm, setSearchTerm] = useState('');
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);

    // Custom Color State
    const [showCustomColor, setShowCustomColor] = useState(false);

    useEffect(() => {
        if (shiftToEdit) {
            setName(shiftToEdit.name || '');
            setColor(shiftToEdit.color || COLORS[0]);
            setStartTime(shiftToEdit.startTime || '09:00');
            setEndTime(shiftToEdit.endTime || '17:00');
            setWorkDays(Array.isArray(shiftToEdit.workDays) ? shiftToEdit.workDays : [1, 2, 3, 4, 5]);
            setSelectedUserIds((shiftToEdit as any).userIds || []);
        } else {
            setName('');
            setColor(COLORS[0]);
            setStartTime('09:00');
            setEndTime('17:00');
            setWorkDays([1, 2, 3, 4, 5]);
            setSelectedUserIds([]);
        }
        setShowCustomColor(false);
        setSearchTerm('');
        setIsDropdownOpen(false);
    }, [shiftToEdit, isOpen]);

    if (!isOpen) return null;

    const filteredUsers = users?.filter(u => 
        !selectedUserIds.includes(u.userOrgId) && 
        u.name?.toLowerCase().includes(searchTerm.toLowerCase())
    ) || [];

    const toggleDay = (val: number) => {
        setWorkDays(prev => prev.includes(val) ? prev.filter(d => d !== val) : [...prev, val]);
    };

    const handleSave = (addAnother: boolean = false) => {
        if (!name.trim()) {
            toast.error('Shift name is required');
            return;
        }

        if (shiftToEdit) {
            updateShift.mutate({
                id: shiftToEdit.id,
                name,
                color,
                startTime,
                endTime,
                workDays,
                userIds: selectedUserIds
            }, {
                onSuccess: () => {
                    toast.success('Shift updated successfully');
                    onClose();
                },
                onError: (err: any) => {
                    toast.error(err.response?.data?.message || 'Failed to update shift');
                }
            });
        } else {
            createShift.mutate({
                name,
                color,
                startTime,
                endTime,
                workDays,
                userIds: selectedUserIds
            }, {
                onSuccess: () => {
                    toast.success('Shift created successfully');
                    if (addAnother) {
                        setName('');
                        setSelectedUserIds([]);
                    } else {
                        onClose();
                    }
                },
                onError: (err: any) => {
                    toast.error(err.response?.data?.message || 'Failed to create shift');
                }
            });
        }
    };

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
            
            <div className="relative w-full max-w-lg bg-card rounded-[24px] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-300">
                {/* Header */}
                <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <button onClick={onClose} className="p-1.5 hover:bg-muted/50 rounded-lg text-slate-400 transition-colors">
                            <ChevronLeft className="w-5 h-5" />
                        </button>
                        <h2 className="text-[20px] font-semibold text-slate-800 tracking-tight">
                            {shiftToEdit ? 'Edit Shift' : 'New Shift'}
                        </h2>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-muted/50 rounded-xl text-slate-400 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Content */}
                <div className="p-6 space-y-6 overflow-y-auto max-h-[70vh]">
                    
                    {/* Shift Name */}
                    <div className="space-y-2">
                        <label className="text-[13px] font-bold text-slate-500">Shift Name</label>
                        <input 
                            type="text"
                            placeholder="e.g. Morning"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="w-full px-4 py-3 bg-card border border-border rounded-xl text-[14px] font-bold text-slate-700 focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                    </div>

                    {/* Color */}
                    <div className="space-y-2">
                        <label className="text-[13px] font-bold text-slate-500">Color</label>
                        {!showCustomColor ? (
                            <div className="flex items-center gap-3">
                                {COLORS.map(c => (
                                    <button
                                        key={c}
                                        onClick={() => setColor(c)}
                                        className={cn(
                                            "w-10 h-10 rounded-full border-2 transition-all duration-200",
                                            color === c ? "scale-110" : "border-transparent hover:scale-105"
                                        )}
                                        style={{ 
                                            backgroundColor: c,
                                            borderColor: color === c ? c : 'transparent',
                                            boxShadow: color === c ? `0 0 0 4px ${c}33` : 'none'
                                        }}
                                    />
                                ))}
                                
                                {/* Custom Color Button */}
                                <button
                                    onClick={() => setShowCustomColor(true)}
                                    className={cn(
                                        "w-10 h-10 rounded-full flex items-center justify-center text-white font-bold transition-all duration-200 hover:scale-105 shadow-inner border-2 border-slate-200/50",
                                        !COLORS.includes(color) && color !== '' ? 'scale-110' : ''
                                    )}
                                    style={{ 
                                        background: 'conic-gradient(from 0deg, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
                                        boxShadow: !COLORS.includes(color) && color !== '' ? `0 0 0 4px ${color}33` : 'none'
                                    }}
                                >
                                    <Plus className="w-5 h-5 drop-shadow-md" />
                                </button>
                            </div>
                        ) : (
                            <div className="flex items-center gap-3 animate-in fade-in slide-in-from-left-4 duration-200">
                                <button
                                    onClick={() => setShowCustomColor(false)}
                                    className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 transition-colors"
                                >
                                    <ChevronLeft className="w-5 h-5" />
                                </button>
                                <div className="flex-1 relative flex items-center">
                                    <span className="absolute left-4 text-slate-400 font-semibold text-[16px]">#</span>
                                    <input 
                                        type="text"
                                        value={color.replace('#', '')}
                                        onChange={(e) => setColor(e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`)}
                                        placeholder="3b82f6"
                                        maxLength={7}
                                        className="w-full pl-10 pr-4 py-3 bg-card border-2 border-slate-200 rounded-xl text-[16px] font-bold text-slate-600 focus:border-primary/50 focus:ring-4 focus:ring-primary/10 outline-none transition-all"
                                    />
                                </div>
                                <div 
                                    className="w-12 h-12 rounded-xl shadow-inner border border-slate-200"
                                    style={{ backgroundColor: color.length >= 4 ? color : '#e2e8f0' }}
                                />
                            </div>
                        )}
                    </div>

                    {/* Start/End Time */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-[13px] font-bold text-slate-500">Start Time</label>
                            <select 
                                className="w-full px-4 py-3 bg-card border border-border rounded-xl text-[14px] font-bold text-slate-700 appearance-none focus:ring-2 focus:ring-primary/20 outline-none"
                                value={startTime}
                                onChange={(e) => setStartTime(e.target.value)}
                            >
                                {Array.from({ length: 24 }, (_, i) => {
                                    const hr = String(i).padStart(2, '0');
                                    return <option key={`${hr}:00`} value={`${hr}:00`}>{hr}:00</option>;
                                })}
                            </select>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[13px] font-bold text-slate-500">End Time</label>
                            <select 
                                className="w-full px-4 py-3 bg-card border border-border rounded-xl text-[14px] font-bold text-slate-700 appearance-none focus:ring-2 focus:ring-primary/20 outline-none"
                                value={endTime}
                                onChange={(e) => setEndTime(e.target.value)}
                            >
                                {Array.from({ length: 24 }, (_, i) => {
                                    const hr = String(i).padStart(2, '0');
                                    return <option key={`${hr}:00`} value={`${hr}:00`}>{hr}:00</option>;
                                })}
                            </select>
                        </div>
                    </div>

                    {/* Work Days */}
                    <div className="space-y-2">
                        <label className="text-[13px] font-bold text-slate-500">Work Days</label>
                        <div className="flex flex-wrap gap-2">
                            {DAYS.map(day => {
                                const isActive = workDays.includes(day.value);
                                return (
                                    <button
                                        key={day.value}
                                        onClick={() => toggleDay(day.value)}
                                        className={cn(
                                            "w-11 h-11 rounded-full text-[13px] font-bold transition-colors border",
                                            isActive
                                                ? "text-white shadow-sm"
                                                : "bg-card text-slate-600 border-border hover:bg-slate-50"
                                        )}
                                        style={isActive ? { 
                                            backgroundColor: color || '#3B82F6',
                                            borderColor: color || '#3B82F6'
                                        } : undefined}
                                    >
                                        {day.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Team Members */}
                    <div className="space-y-2 relative">
                        <label className="text-[13px] font-bold text-slate-500">Team Members</label>
                        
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
                                className="w-full px-4 py-3 bg-card border border-border rounded-xl text-[14px] font-medium text-slate-700 focus:ring-2 focus:ring-primary/20 outline-none"
                            />
                            {isDropdownOpen && filteredUsers.length > 0 && (
                                <div className="absolute z-50 bottom-full mb-2 left-0 right-0 bg-card border border-border rounded-xl shadow-lg max-h-48 overflow-y-auto">
                                    {filteredUsers.map(user => (
                                        <div 
                                            key={user.userOrgId} 
                                            className="px-4 py-3 hover:bg-muted cursor-pointer text-[14px] font-medium text-slate-700"
                                            onClick={() => {
                                                if (user.shift) {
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

                {/* Footer */}
                <div className="p-6 border-t border-gray-100 bg-slate-50/30 flex justify-between items-center">
                    <button 
                        onClick={onClose}
                        className="px-6 py-2.5 bg-card border border-border text-primary rounded-xl text-[14px] font-bold hover:bg-muted/50 transition-all active:scale-95 flex items-center gap-2"
                    >
                        <ChevronLeft className="w-4 h-4" /> Back
                    </button>
                    <div className="flex gap-3">
                        {!shiftToEdit && (
                            <button 
                                onClick={() => handleSave(true)}
                                disabled={!name.trim() || createShift.isPending}
                                className="px-6 py-2.5 bg-card border border-primary/20 text-primary hover:bg-primary/5 disabled:opacity-50 rounded-xl text-[14px] font-semibold transition-all active:scale-95"
                            >
                                Save & Add Another
                            </button>
                        )}
                        <button 
                            onClick={() => handleSave(false)}
                            disabled={!name.trim() || (shiftToEdit ? updateShift.isPending : createShift.isPending)}
                            className="px-8 py-2.5 bg-slate-100 text-slate-400 disabled:opacity-50 enabled:bg-primary enabled:text-white rounded-xl text-[14px] font-semibold transition-all active:scale-95"
                        >
                            {shiftToEdit 
                                ? (updateShift.isPending ? 'Saving...' : 'Save Changes') 
                                : (createShift.isPending ? 'Saving...' : 'Add Shift')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
