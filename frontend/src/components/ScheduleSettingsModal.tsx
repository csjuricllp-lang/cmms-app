import React, { useState } from 'react';
import { X, Clock, Eye, Info, AlertTriangle, Plus, MoreVertical, Edit2, Trash2 } from 'lucide-react';
import { useShifts, type Shift } from '../hooks/useShifts';
import { NewShiftModal } from './scheduler/NewShiftModal';
import toast from 'react-hot-toast';

interface ScheduleSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    currentSettings: {
        visibleUnits: number;
        timeGranularity: string;
        defaultDailyHours: number;
        startTime: number;
        endTime: number;
        workDays: string[];
    };
    onSave: (settings: any) => void;
}

export const ScheduleSettingsModal: React.FC<ScheduleSettingsModalProps> = ({ 
    isOpen, 
    onClose, 
    currentSettings,
    onSave
}) => {
    const [settings, setSettings] = useState(currentSettings);
    const { shifts, isLoading, deleteShift } = useShifts();
    const [isAddingShift, setIsAddingShift] = useState(false);
    const [shiftToEdit, setShiftToEdit] = useState<Shift | null>(null);
    const [openMenuShiftId, setOpenMenuShiftId] = useState<string | null>(null);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
            
            <div className="relative w-full max-w-2xl bg-card rounded-[24px] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-300">
                {/* Header */}
                <div className="px-8 py-6 border-b border-gray-100 flex items-center justify-between">
                    <h2 className="text-[24px] font-black text-slate-800 tracking-tight">Schedule Settings</h2>
                    <button onClick={onClose} className="p-2 hover:bg-muted/50 rounded-xl text-slate-400 transition-colors">
                        <X className="w-6 h-6" />
                    </button>
                </div>

                {/* Content */}
                <div className="p-8 space-y-10 overflow-y-auto max-h-[70vh]">
                    {/* Chart View Settings */}
                    <section className="space-y-6">
                        <div className="flex items-center gap-2 text-slate-400">
                            <span className="text-[14px] font-bold uppercase tracking-widest">Chart View Settings</span>
                            <Info className="w-4 h-4" />
                        </div>
                        
                        <div className="grid grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <label className="text-[14px] font-black text-foreground/90">Visible Units</label>
                                <div className="relative">
                                    <Eye className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                    <select 
                                        className="w-full pl-11 pr-4 py-3 bg-card border border-border rounded-xl text-[14px] font-bold text-slate-600 appearance-none focus:ring-2 focus:ring-primary/20 outline-none"
                                        value={settings.visibleUnits}
                                        onChange={(e) => setSettings({...settings, visibleUnits: Number(e.target.value)})}
                                    >
                                        <option value={8}>8 hours</option>
                                        <option value={10}>10 hours</option>
                                        <option value={12}>12 hours</option>
                                        <option value={24}>24 hours</option>
                                    </select>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[14px] font-black text-foreground/90">Time Granularity</label>
                                <div className="relative">
                                    <Clock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                    <select 
                                        className="w-full pl-11 pr-4 py-3 bg-card border border-border rounded-xl text-[14px] font-bold text-slate-600 appearance-none focus:ring-2 focus:ring-primary/20 outline-none"
                                        value={settings.timeGranularity}
                                        onChange={(e) => setSettings({...settings, timeGranularity: e.target.value})}
                                    >
                                        <option value="1h">Hours (:00)</option>
                                        <option value="30m">30 Minutes</option>
                                        <option value="15m">15 Minutes</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Technician Capacity Defaults */}
                    <section className="space-y-6">
                        <div className="flex items-center gap-2 text-slate-400">
                            <span className="text-[14px] font-bold uppercase tracking-widest">Technician Capacity Defaults</span>
                            <Info className="w-4 h-4" />
                        </div>

                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-[14px] font-black text-foreground/90">Default Daily Hours</label>
                                <input 
                                    type="number"
                                    className="w-full px-4 py-3 bg-card border border-border rounded-xl text-[14px] font-bold text-slate-600 focus:ring-2 focus:ring-primary/20 outline-none"
                                    value={settings.defaultDailyHours}
                                    onChange={(e) => setSettings({...settings, defaultDailyHours: Number(e.target.value)})}
                                    min={1}
                                    max={24}
                                />
                                <p className="text-[12px] font-bold text-slate-400 italic">Enter the number of hours a technician is expected to work per day (min 1, max 24).</p>
                            </div>


                            {/* Shifts Section */}
                            <div className="space-y-4 pt-6 border-t border-gray-100">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-[18px] font-black text-slate-800">Shifts</h3>
                                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                                </div>
                                
                                {shifts?.length > 0 && (
                                    <div className="space-y-3">
                                        {shifts.map((shift) => (
                                            <div key={shift.id} className="p-4 bg-slate-50 border border-slate-100 rounded-xl flex items-center justify-between relative">
                                                <div className="flex items-center gap-3">
                                                    <div 
                                                        className="w-4 h-4 rounded-full" 
                                                        style={{ backgroundColor: shift.color || '#3B82F6' }}
                                                    />
                                                    <div>
                                                        <div className="text-[14px] font-bold text-slate-800">{shift.name}</div>
                                                        <div className="text-[12px] font-medium text-slate-500">
                                                            {shift.startTime} - {shift.endTime} • {shift.usersCount} Members
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* 3-dots Action Menu */}
                                                <div className="relative">
                                                    <button 
                                                        type="button"
                                                        onClick={() => setOpenMenuShiftId(openMenuShiftId === shift.id ? null : shift.id)}
                                                        className="p-2 hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 rounded-lg transition-colors cursor-pointer"
                                                        title="Shift actions"
                                                    >
                                                        <MoreVertical className="w-4 h-4" />
                                                    </button>
                                                    {openMenuShiftId === shift.id && (
                                                        <>
                                                            <div 
                                                                className="fixed inset-0 z-20" 
                                                                onClick={() => setOpenMenuShiftId(null)} 
                                                            />
                                                            <div className="absolute right-0 top-full mt-1 w-36 bg-card border border-slate-200 rounded-xl shadow-lg py-1 z-30 animate-in fade-in zoom-in-95 duration-150">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setShiftToEdit(shift);
                                                                        setOpenMenuShiftId(null);
                                                                    }}
                                                                    className="w-full px-3 py-2 text-left text-[13px] font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer"
                                                                >
                                                                    <Edit2 className="w-3.5 h-3.5 text-blue-500" />
                                                                    Edit Shift
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setOpenMenuShiftId(null);
                                                                        if (window.confirm(`Are you sure you want to delete "${shift.name}"? This shift will be unassigned from members.`)) {
                                                                            deleteShift.mutate(shift.id, {
                                                                                onSuccess: () => toast.success('Shift deleted successfully'),
                                                                                onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to delete shift')
                                                                            });
                                                                        }
                                                                    }}
                                                                    className="w-full px-3 py-2 text-left text-[13px] font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer"
                                                                >
                                                                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                                                    Delete Shift
                                                                </button>
                                                            </div>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <button 
                                    onClick={() => {
                                        setShiftToEdit(null);
                                        setIsAddingShift(true);
                                    }}
                                    className="w-full py-4 border-2 border-dashed border-primary/30 rounded-xl text-primary font-bold text-[14px] hover:bg-primary/5 hover:border-primary/50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" /> Add Shift
                                </button>
                            </div>
                        </div>
                    </section>
                </div>

                <NewShiftModal 
                    isOpen={isAddingShift || !!shiftToEdit} 
                    onClose={() => {
                        setIsAddingShift(false);
                        setShiftToEdit(null);
                    }}
                    shiftToEdit={shiftToEdit}
                />

                {/* Footer */}
                <div className="p-8 border-t border-gray-100 bg-slate-50/30 flex justify-end gap-4">
                    <button 
                        onClick={onClose}
                        className="px-8 py-3 bg-card border border-border text-slate-600 rounded-xl text-[15px] font-black hover:bg-muted/50 transition-all active:scale-95"
                    >
                        Cancel
                    </button>
                    <button 
                        onClick={() => onSave(settings)}
                        className="px-10 py-3 bg-primary text-white rounded-xl text-[15px] font-black shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all active:scale-95"
                    >
                        Save
                    </button>
                </div>
            </div>
        </div>
    );
};
