import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { 
    ShieldAlert, Bell, Volume2, VolumeX, Settings, X, 
    ArrowRight, MapPin, Clock, RotateCcw, ChevronLeft, ChevronRight,
    Layers, CheckCheck
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAlertStore } from '../store/useAlertStore';
import { useNotifications } from '../hooks/useNotifications';
import { AlertSettingsModal } from './AlertSettingsModal';
import { cn } from '../lib/utils';
import { formatDistanceToNow } from 'date-fns';

export const GlobalAlerts: React.FC = () => {
    useNotifications();
    const {
        alertQueue,
        activeAlertIndex,
        isMuted,
        settings,
        acknowledgeAlert,
        acknowledgeAll,
        nextAlert,
        prevAlert,
        goToAlert,
        snoozeAlert,
        toggleMute,
        dismissAlert,
        openSettingsModal,
    } = useAlertStore();

    const [showSnoozeMenu, setShowSnoozeMenu] = useState(false);
    const navigate = useNavigate();

    const totalAlerts = alertQueue.length;
    const activeAlert = alertQueue[activeAlertIndex] || alertQueue[0] || null;

    return (
        <>
            <AnimatePresence>
                {activeAlert && totalAlerts > 0 && (
                    <motion.div
                        initial={{ opacity: 0, y: -60, scale: 0.92 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9, y: -40 }}
                        transition={{ type: 'spring', stiffness: 350, damping: 25 }}
                        className="fixed top-5 right-5 z-[99999] w-[calc(100vw-2.5rem)] sm:w-[480px] font-outfit"
                    >
                        <div className="relative group">
                            {/* Layer 3: Deep Stacked Card Backdrop (when 3+ alerts queued) */}
                            {totalAlerts >= 3 && (
                                <div 
                                    className="absolute inset-0 translate-y-3.5 scale-[0.93] rounded-[32px] bg-slate-900/80 border border-slate-700/60 shadow-xl pointer-events-none transition-all duration-300"
                                    aria-hidden="true"
                                />
                            )}

                            {/* Layer 2: Mid Stacked Card Backdrop (when 2+ alerts queued) */}
                            {totalAlerts >= 2 && (
                                <div 
                                    className="absolute inset-0 translate-y-1.5 scale-[0.98] rounded-2xl bg-card border border-border shadow-md pointer-events-none transition-all duration-300"
                                    aria-hidden="true"
                                />
                            )}

                            {/* Top Main Active Card */}
                            <div className="relative bg-card text-foreground border border-border rounded-2xl overflow-hidden shadow-2xl transition-colors duration-300">
                                {/* Clean Solid Accent Top Bar */}
                                <div className={cn(
                                    "h-1.5 w-full",
                                    activeAlert.urgency === 'CRITICAL'
                                        ? "bg-red-600"
                                        : activeAlert.urgency === 'HIGH'
                                        ? "bg-amber-500"
                                        : "bg-blue-600"
                                )} />

                                <div className="p-5 space-y-4">
                                    {/* Top Status Header */}
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <span className={cn(
                                                "inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border",
                                                activeAlert.urgency === 'CRITICAL'
                                                    ? "bg-red-50 text-red-700 border-red-200"
                                                    : activeAlert.urgency === 'HIGH'
                                                    ? "bg-amber-50 text-amber-800 border-amber-200"
                                                    : "bg-blue-50 text-blue-700 border-blue-200"
                                            )}>
                                                <span className={cn(
                                                    "w-1.5 h-1.5 rounded-full",
                                                    activeAlert.urgency === 'CRITICAL'
                                                        ? "bg-red-600"
                                                        : activeAlert.urgency === 'HIGH'
                                                        ? "bg-amber-500"
                                                        : "bg-blue-600"
                                                )} />
                                                {activeAlert.urgency === 'CRITICAL' ? 'Critical Alert' : activeAlert.urgency === 'HIGH' ? 'High Priority' : 'New Assignment'}
                                            </span>

                                            {/* Stacked Queue Paging Controls (when multiple alerts exist) */}
                                            {totalAlerts > 1 && (
                                                <div className="flex items-center bg-muted/60 border border-border rounded-full px-1.5 py-0.5 text-xs text-foreground">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            prevAlert();
                                                        }}
                                                        disabled={activeAlertIndex === 0}
                                                        className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30 rounded-full transition-colors cursor-pointer"
                                                        title="Previous alert"
                                                    >
                                                        <ChevronLeft className="w-3.5 h-3.5" />
                                                    </button>
                                                    
                                                    <span className="px-1.5 text-[11px] font-semibold text-foreground whitespace-nowrap">
                                                        {activeAlertIndex + 1} of {totalAlerts}
                                                    </span>

                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            nextAlert();
                                                        }}
                                                        disabled={activeAlertIndex === totalAlerts - 1}
                                                        className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30 rounded-full transition-colors cursor-pointer"
                                                        title="Next alert"
                                                    >
                                                        <ChevronRight className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        {/* Action Icons: Mute, Settings, Close */}
                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={toggleMute}
                                                className={cn(
                                                    "p-1.5 rounded-lg border text-xs transition-colors flex items-center justify-center cursor-pointer",
                                                    isMuted 
                                                        ? "bg-red-50 border-red-200 text-red-600" 
                                                        : "bg-muted/40 border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                                                )}
                                                title={isMuted ? "Unmute sound" : "Mute sound"}
                                            >
                                                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                                            </button>

                                            <button
                                                type="button"
                                                onClick={openSettingsModal}
                                                className="p-1.5 rounded-lg border border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                                                title="Alert preferences"
                                            >
                                                <Settings className="w-4 h-4" />
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => dismissAlert(activeAlert.id)}
                                                className="p-1.5 rounded-lg border border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                                                title="Dismiss alert"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Middle: Alert Details */}
                                    <div className="flex items-start gap-3.5">
                                        <div className={cn(
                                            "w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5",
                                            activeAlert.urgency === 'CRITICAL'
                                                ? "bg-red-50 border-red-200 text-red-600"
                                                : activeAlert.urgency === 'HIGH'
                                                ? "bg-amber-50 border-amber-200 text-amber-600"
                                                : "bg-blue-50 border-blue-200 text-blue-600"
                                        )}>
                                            {activeAlert.urgency === 'CRITICAL' ? (
                                                <ShieldAlert className="w-5 h-5" />
                                            ) : (
                                                <Bell className="w-5 h-5" />
                                            )}
                                        </div>

                                        <div className="flex-1 min-w-0 space-y-1">
                                            <h4 className="text-[15px] font-bold text-foreground leading-snug">
                                                {activeAlert.title}
                                            </h4>
                                            <p className="text-[13px] text-muted-foreground leading-relaxed line-clamp-3">
                                                {activeAlert.message}
                                            </p>

                                            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-muted-foreground">
                                                {activeAlert.location && (
                                                    <div className="flex items-center gap-1 font-medium text-foreground/80">
                                                        <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                                                        <span className="truncate max-w-[180px]">{activeAlert.location}</span>
                                                    </div>
                                                )}
                                                <div className="flex items-center gap-1">
                                                    <Clock className="w-3 h-3" />
                                                    <span>
                                                        {activeAlert.timestamp 
                                                            ? formatDistanceToNow(new Date(activeAlert.timestamp), { addSuffix: true }) 
                                                            : 'Just now'}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Multi-Queue Quick Preview Strip (when 2+ alerts) */}
                                    {totalAlerts > 1 && (
                                        <div className="flex items-center justify-between text-[12px] bg-muted/40 border border-border rounded-xl px-3 py-2 text-muted-foreground">
                                            <div className="flex items-center gap-2 font-medium">
                                                <Layers className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                                <span>
                                                    {totalAlerts - 1} more {totalAlerts - 1 === 1 ? 'notification' : 'notifications'} pending
                                                </span>
                                            </div>

                                            <div className="flex items-center gap-1.5">
                                                {alertQueue.map((item, idx) => (
                                                    <button
                                                        key={item.id}
                                                        type="button"
                                                        onClick={() => goToAlert(idx)}
                                                        className={cn(
                                                            "h-2 rounded-full transition-all duration-200 cursor-pointer",
                                                            idx === activeAlertIndex 
                                                                ? "w-5 bg-primary"
                                                                : "w-2 bg-slate-300 hover:bg-slate-400"
                                                        )}
                                                        title={item.title}
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Bottom Action Footer */}
                                    <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const url = activeAlert.actionUrl;
                                                const isLast = totalAlerts === 1;
                                                acknowledgeAlert(activeAlert.id);
                                                if (isLast && url) {
                                                    navigate(url);
                                                }
                                            }}
                                            className={cn(
                                                "flex-1 min-w-[150px] py-2.5 px-4 rounded-xl text-[13px] font-semibold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer",
                                                activeAlert.urgency === 'CRITICAL'
                                                    ? "bg-red-600 hover:bg-red-700"
                                                    : "bg-primary hover:bg-primary/90"
                                            )}
                                        >
                                            {totalAlerts > 1 ? (
                                                <>
                                                    <span>Acknowledge &amp; Next</span>
                                                    <ArrowRight className="w-4 h-4" />
                                                </>
                                            ) : (
                                                <>
                                                    <span>View Details</span>
                                                    <ArrowRight className="w-4 h-4" />
                                                </>
                                            )}
                                        </button>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                            {totalAlerts > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={acknowledgeAll}
                                                    className="py-2.5 px-3 bg-muted/50 hover:bg-muted text-foreground border border-border rounded-xl text-[12px] font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                                                    title={`Clear all ${totalAlerts} alerts`}
                                                >
                                                    <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                                                    <span>Clear All</span>
                                                </button>
                                            )}

                                            {/* Snooze Dropdown */}
                                            <div className="relative">
                                                <button
                                                    type="button"
                                                    onClick={() => setShowSnoozeMenu(!showSnoozeMenu)}
                                                    className="py-2.5 px-3 bg-muted/50 hover:bg-muted text-foreground border border-border rounded-xl text-[12px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                                                    title="Snooze alert"
                                                >
                                                    <RotateCcw className="w-3.5 h-3.5 text-muted-foreground" />
                                                    <span>Snooze</span>
                                                </button>

                                                {showSnoozeMenu && (
                                                    <div className="absolute bottom-full right-0 mb-2 w-36 bg-card border border-border rounded-xl shadow-lg p-1 z-20 space-y-0.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setShowSnoozeMenu(false);
                                                                snoozeAlert(2);
                                                            }}
                                                            className="w-full text-left px-3 py-2 text-xs font-medium text-foreground hover:bg-muted rounded-lg transition-colors cursor-pointer"
                                                        >
                                                            2 minutes
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setShowSnoozeMenu(false);
                                                                snoozeAlert(5);
                                                            }}
                                                            className="w-full text-left px-3 py-2 text-xs font-medium text-foreground hover:bg-muted rounded-lg transition-colors cursor-pointer"
                                                        >
                                                            5 minutes
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setShowSnoozeMenu(false);
                                                                snoozeAlert(15);
                                                            }}
                                                            className="w-full text-left px-3 py-2 text-xs font-medium text-foreground hover:bg-muted rounded-lg transition-colors cursor-pointer"
                                                        >
                                                            15 minutes
                                                        </button>
                                                    </div>
                                                )}
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => dismissAlert(activeAlert.id)}
                                                className="py-2.5 px-3 bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground border border-border rounded-xl text-[12px] font-semibold transition-colors cursor-pointer"
                                                title="Dismiss"
                                            >
                                                Dismiss
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Persistent Alert & Chime Hub Settings Modal */}
            <AlertSettingsModal />
        </>
    );
};
