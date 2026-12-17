import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Bell, Volume2, VolumeX, Smartphone, Monitor, Clock, Play, 
    ShieldAlert, X, Check, Radio, Sparkles, Layers
} from 'lucide-react';
import { useAlertStore } from '../store/useAlertStore';
import { playAlertSound, type SoundTheme } from '../lib/audioAlert';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';

export const AlertSettingsModal: React.FC = () => {
    const { 
        isSettingsModalOpen, 
        closeSettingsModal, 
        settings, 
        updateSettings, 
        testAlert,
        testMultiAlert
    } = useAlertStore();

    const [previewingTheme, setPreviewingTheme] = useState<SoundTheme | null>(null);
    const [previewFocus, setPreviewFocus] = useState<'repeat' | 'sound' | 'tab' | 'vibrate' | 'desktop'>('repeat');
    const [tabFlashTick, setTabFlashTick] = useState(false);
    const [ringPulseCount, setRingPulseCount] = useState(1);

    useEffect(() => {
        if (!isSettingsModalOpen) return;
        const tabTimer = window.setInterval(() => {
            setTabFlashTick(t => !t);
        }, 1000);
        return () => window.clearInterval(tabTimer);
    }, [isSettingsModalOpen]);

    useEffect(() => {
        if (!isSettingsModalOpen || !settings.repeatEnabled) return;
        const ms = Math.max(2, settings.repeatInterval) * 1000;
        const ringTimer = window.setInterval(() => {
            setRingPulseCount(c => (c >= 9 ? 1 : c + 1));
        }, ms);
        return () => window.clearInterval(ringTimer);
    }, [isSettingsModalOpen, settings.repeatEnabled, settings.repeatInterval]);

    if (!isSettingsModalOpen) return null;

    const handlePreview = (theme: SoundTheme) => {
        setPreviewingTheme(theme);
        playAlertSound(theme, settings.soundVolume, theme === 'siren');
        setTimeout(() => setPreviewingTheme(null), 1200);
    };

    const requestDesktopNotification = async () => {
        if (!('Notification' in window)) {
            toast.error('Desktop notifications not supported in this browser.');
            return;
        }
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
            toast.success('Desktop notifications enabled! Critical alerts will pop up over other apps.');
            updateSettings({ desktopNotifications: true });
        } else {
            toast.error('Notification permission was denied in your browser settings.');
            updateSettings({ desktopNotifications: false });
        }
    };

    const soundThemes: { id: SoundTheme; name: string; desc: string; icon: string }[] = [
        { id: 'chime', name: 'Enterprise Chime', desc: 'Pleasant 2-tone melodic harmonic. Pierces plant noise smoothly.', icon: '🎵' },
        { id: 'pager', name: 'Industrial Pager', desc: 'Rapid 3-beep high-urgency pager alarm. Impossible to miss.', icon: '📟' },
        { id: 'siren', name: 'Emergency Siren', desc: 'Alternating critical breakdown alarm. For zero-delay dispatch.', icon: '🚨' },
        { id: 'pulse', name: 'Radar Pulse', desc: 'Low-frequency resonant sonar ping. Clean and professional.', icon: '📡' },
    ];

    const intervals = [
        { sec: 3, label: '3 Seconds', badge: 'High Urgency' },
        { sec: 5, label: '5 Seconds', badge: 'Recommended' },
        { sec: 8, label: '8 Seconds', badge: 'Standard' },
        { sec: 15, label: '15 Seconds', badge: 'Extended' },
    ];

    return (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={closeSettingsModal}
                className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />

            <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="relative w-full max-w-[960px] bg-card border border-border rounded-3xl shadow-2xl overflow-hidden z-10 flex flex-col font-outfit max-h-[90vh]"
            >
                {/* Header */}
                <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-muted/40 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0 shadow-inner">
                            <Radio className="w-5 h-5 animate-pulse text-primary" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                                Unmissable Alert & Repeating Chime Hub
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                Alerts ring repeatedly every few seconds until acknowledged.
                            </p>
                        </div>
                    </div>
                    <button 
                        onClick={closeSettingsModal}
                        className="p-2 hover:bg-muted rounded-full text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Body Content */}
                <div className="flex-1 overflow-y-auto custom-scrollbar grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] divide-y lg:divide-y-0 lg:divide-x divide-border">
                <div className="p-6 space-y-6 text-sm">
                    
                    {/* Primary Master Switch */}
                    <div
                        onClick={() => setPreviewFocus('repeat')}
                        className="p-4 rounded-2xl bg-primary/[0.04] border border-primary/20 flex items-center justify-between gap-4 cursor-pointer"
                    >
                        <div className="space-y-1">
                            <div className="flex items-center gap-2">
                                <span className="font-bold text-foreground">Repeating Alert Engine</span>
                                <span className={cn(
                                    "text-[10px] uppercase font-black tracking-widest px-2 py-0.5 rounded-full border",
                                    settings.repeatEnabled
                                        ? "bg-primary/10 text-primary border-primary/20"
                                        : "bg-muted text-muted-foreground border-border"
                                )}>
                                    {settings.repeatEnabled ? 'Active' : 'Idle'}
                                </span>
                            </div>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                Repeatedly plays sound, pulses on-screen pop-up, and vibrates until an operator clicks Acknowledge or Snooze.
                            </p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0" onClick={(e) => e.stopPropagation()}>
                            <input 
                                type="checkbox"
                                checked={settings.repeatEnabled}
                                onChange={(e) => {
                                    updateSettings({ repeatEnabled: e.target.checked });
                                    setPreviewFocus('repeat');
                                }}
                                className="sr-only peer"
                            />
                            <div className="w-12 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary shadow-sm" />
                        </label>
                    </div>

                    {/* Section: Repeat Interval */}
                    <div className="space-y-2.5">
                        <label className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
                            <Clock className="w-4 h-4 text-primary" />
                            Repeat Frequency (Seconds Between Rings)
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {intervals.map((item) => {
                                const isSelected = settings.repeatInterval === item.sec;
                                return (
                                    <button
                                        key={item.sec}
                                        type="button"
                                        onClick={() => {
                                            updateSettings({ repeatInterval: item.sec });
                                            setPreviewFocus('repeat');
                                        }}
                                        className={cn(
                                            "p-3 rounded-xl border text-left transition-all relative flex flex-col justify-between",
                                            isSelected 
                                                ? "border-primary bg-primary/10 shadow-sm" 
                                                : "border-border bg-card hover:bg-muted/50 text-muted-foreground"
                                        )}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className={cn("text-sm font-bold", isSelected ? "text-primary" : "text-foreground")}>
                                                {item.label}
                                            </span>
                                            {isSelected && <Check className="w-3.5 h-3.5 text-primary stroke-[3]" />}
                                        </div>
                                        <span className="text-[10px] font-medium text-muted-foreground mt-1">
                                            {item.badge}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Section: Sound Theme Selection */}
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
                                <Volume2 className="w-4 h-4 text-primary" />
                                Audio Chime Tone
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-muted-foreground">
                                <input 
                                    type="checkbox"
                                    checked={settings.soundEnabled}
                                    onChange={(e) => updateSettings({ soundEnabled: e.target.checked })}
                                    className="rounded border-border text-primary focus:ring-primary w-4 h-4"
                                />
                                Enable Audio Chimes
                            </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {soundThemes.map((theme) => {
                                const isSelected = settings.soundTheme === theme.id;
                                const isPreviewing = previewingTheme === theme.id;
                                return (
                                    <div
                                        key={theme.id}
                                        onClick={() => {
                                            updateSettings({ soundTheme: theme.id });
                                            setPreviewFocus('sound');
                                        }}
                                        className={cn(
                                            "p-3 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-3 group relative",
                                            isSelected 
                                                ? "border-primary bg-primary/5 shadow-sm" 
                                                : "border-border bg-card hover:border-primary/40 hover:bg-muted/40"
                                        )}
                                    >
                                        <div className="flex items-start gap-2.5 min-w-0">
                                            <span className="text-xl shrink-0 mt-0.5">{theme.icon}</span>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className={cn("font-bold text-xs", isSelected ? "text-primary font-black" : "text-foreground")}>
                                                        {theme.name}
                                                    </span>
                                                    {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
                                                </div>
                                                <p className="text-[11px] text-muted-foreground leading-snug mt-0.5 line-clamp-2">
                                                    {theme.desc}
                                                </p>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handlePreview(theme.id);
                                            }}
                                            className={cn(
                                                "p-2 rounded-xl text-xs font-bold shrink-0 transition-colors flex items-center gap-1",
                                                isPreviewing 
                                                    ? "bg-primary text-white" 
                                                    : "bg-muted hover:bg-primary/20 hover:text-primary text-muted-foreground"
                                            )}
                                            title="Preview sound"
                                        >
                                            <Play className={cn("w-3.5 h-3.5 fill-current", isPreviewing && "animate-spin")} />
                                        </button>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Volume Slider */}
                        {settings.soundEnabled && (
                            <div className="pt-2 flex items-center gap-3 bg-muted/30 p-3 rounded-xl border border-border">
                                <Volume2 className="w-4 h-4 text-muted-foreground shrink-0" />
                                <span className="text-xs font-medium text-foreground min-w-[50px]">Volume</span>
                                <input 
                                    type="range"
                                    min="0.1"
                                    max="1.0"
                                    step="0.05"
                                    value={settings.soundVolume}
                                    onChange={(e) => updateSettings({ soundVolume: parseFloat(e.target.value) })}
                                    className="flex-1 accent-primary h-1.5 bg-muted-foreground/20 rounded-lg cursor-pointer"
                                />
                                <span className="text-xs font-black text-primary font-mono w-10 text-right">
                                    {Math.round(settings.soundVolume * 100)}%
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Section: Multimodal Attention Hooks */}
                    <div className="space-y-3 pt-1">
                        <label className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-primary" />
                            Attention & Provenance Hooks
                        </label>
                        
                        <div className="space-y-2">
                            {/* Browser Tab Title Flasher */}
                            <div
                                onClick={() => setPreviewFocus('tab')}
                                className={cn(
                                    "p-3 rounded-xl border flex items-center justify-between gap-3 bg-card cursor-pointer transition-all",
                                    previewFocus === 'tab' ? "border-indigo-400 ring-2 ring-indigo-500/15" : "border-border hover:border-indigo-300"
                                )}
                            >
                                <div className="flex items-center gap-3">
                                    <Monitor className="w-4 h-4 text-indigo-500 shrink-0" />
                                    <div>
                                        <p className="text-xs font-bold text-foreground">Flash Browser Tab Title</p>
                                        <p className="text-[11px] text-muted-foreground">
                                            Alternates tab title with "🚨 URGENT ALERT" when working in another tab or app.
                                        </p>
                                    </div>
                                </div>
                                <input 
                                    type="checkbox"
                                    checked={settings.flashTabTitle}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(e) => {
                                        updateSettings({ flashTabTitle: e.target.checked });
                                        setPreviewFocus('tab');
                                    }}
                                    className="rounded border-border text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                                />
                            </div>

                            {/* Mobile Haptic Vibration */}
                            <div
                                onClick={() => setPreviewFocus('vibrate')}
                                className={cn(
                                    "p-3 rounded-xl border flex items-center justify-between gap-3 bg-card cursor-pointer transition-all",
                                    previewFocus === 'vibrate' ? "border-emerald-400 ring-2 ring-emerald-500/15" : "border-border hover:border-emerald-300"
                                )}
                            >
                                <div className="flex items-center gap-3">
                                    <Smartphone className="w-4 h-4 text-emerald-500 shrink-0" />
                                    <div>
                                        <p className="text-xs font-bold text-foreground">Haptic Vibration (Mobile Phones)</p>
                                        <p className="text-[11px] text-muted-foreground">
                                            Vibrates device on every repeat cycle so technicians feel it in their pocket.
                                        </p>
                                    </div>
                                </div>
                                <input 
                                    type="checkbox"
                                    checked={settings.vibrateEnabled}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(e) => {
                                        updateSettings({ vibrateEnabled: e.target.checked });
                                        setPreviewFocus('vibrate');
                                    }}
                                    className="rounded border-border text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                                />
                            </div>

                            {/* Desktop System Notifications */}
                            <div
                                onClick={() => setPreviewFocus('desktop')}
                                className={cn(
                                    "p-3 rounded-xl border flex items-center justify-between gap-3 bg-card cursor-pointer transition-all",
                                    previewFocus === 'desktop' ? "border-amber-400 ring-2 ring-amber-500/15" : "border-border hover:border-amber-300"
                                )}
                            >
                                <div className="flex items-center gap-3">
                                    <Bell className="w-4 h-4 text-amber-500 shrink-0" />
                                    <div>
                                        <p className="text-xs font-bold text-foreground">Native OS Desktop Popups</p>
                                        <p className="text-[11px] text-muted-foreground">
                                            Windows / macOS desktop alerts that remain on screen even if browser is minimized.
                                        </p>
                                    </div>
                                </div>
                                {typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted' ? (
                                    <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                            {settings.desktopNotifications ? 'Enabled' : 'Paused'}
                                        </span>
                                        <input
                                            type="checkbox"
                                            checked={settings.desktopNotifications}
                                            onChange={(e) => {
                                                updateSettings({ desktopNotifications: e.target.checked });
                                                setPreviewFocus('desktop');
                                            }}
                                            className="rounded border-border text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                                        />
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setPreviewFocus('desktop');
                                            requestDesktopNotification();
                                        }}
                                        className="px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 text-xs font-bold rounded-lg border border-amber-500/30 transition-colors shrink-0"
                                    >
                                        Grant Permission
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Live Visual Preview Panel */}
                <div className="p-6 bg-muted/25 flex flex-col justify-between gap-5">
                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-black uppercase tracking-wider text-primary">
                                    Live Visual Preview
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    How this alert behaves when triggered in real time
                                </p>
                            </div>
                            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-card border border-border text-foreground capitalize">
                                Focus: {previewFocus === 'tab' ? 'Tab Title' : previewFocus === 'vibrate' ? 'Haptics' : previewFocus === 'desktop' ? 'OS Popup' : previewFocus === 'sound' ? 'Audio Chime' : 'Repeat Popup'}
                            </span>
                        </div>

                        {/* 1. Browser Tab Title Preview */}
                        <div className={cn(
                            "rounded-xl border bg-card p-3 transition-all",
                            previewFocus === 'tab' ? "border-indigo-400 shadow-md ring-2 ring-indigo-500/15" : "border-border opacity-85"
                        )}>
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    Browser Tab Preview
                                </span>
                                <span className={cn(
                                    "text-[10px] font-semibold px-2 py-0.5 rounded-full",
                                    settings.flashTabTitle ? "bg-indigo-50 text-indigo-700" : "bg-muted text-muted-foreground"
                                )}>
                                    {settings.flashTabTitle ? 'Flashing Every 1s' : 'Static Title'}
                                </span>
                            </div>
                            <div className="bg-muted/70 rounded-lg p-1.5 flex items-center gap-2">
                                <div className="flex items-center gap-2 bg-card border border-border rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-foreground flex-1 min-w-0 shadow-2xs">
                                    <span className={cn(
                                        "w-2 h-2 rounded-full shrink-0",
                                        settings.flashTabTitle && tabFlashTick ? "bg-red-500 animate-ping" : "bg-primary"
                                    )} />
                                    <span className="truncate">
                                        {settings.flashTabTitle
                                            ? (tabFlashTick ? '🚨 ALERT: Asset 01 - Bearing...' : '⚠️ Action Required - CMMS Juric')
                                            : 'CMMS Juric'}
                                    </span>
                                </div>
                                <div className="px-2 py-1 text-[10px] text-muted-foreground truncate hidden sm:block">
                                    Other Tab
                                </div>
                            </div>
                        </div>

                        {/* 2. On-Screen Alert Card Preview (mirrors GlobalAlerts.tsx) */}
                        <motion.div
                            key={`${previewFocus}-${ringPulseCount}`}
                            animate={
                                previewFocus === 'vibrate' && settings.vibrateEnabled
                                    ? { x: [0, -4, 4, -3, 3, 0] }
                                    : { scale: [0.99, 1.01, 1] }
                            }
                            transition={{ duration: 0.35 }}
                            className={cn(
                                "rounded-2xl border bg-card overflow-hidden shadow-lg transition-all",
                                previewFocus === 'repeat' || previewFocus === 'sound' || previewFocus === 'vibrate'
                                    ? "border-primary/40 ring-2 ring-primary/15"
                                    : "border-border"
                            )}
                        >
                            <div className="h-1.5 w-full bg-red-600" />
                            <div className="p-4 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                                        <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
                                        Critical Alert
                                    </span>
                                    <span className="text-[10px] font-semibold text-muted-foreground">
                                        {settings.repeatEnabled
                                            ? `Ringing #${ringPulseCount} • Every ${settings.repeatInterval}s`
                                            : 'Single Alert (Repeat Idle)'}
                                    </span>
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="w-9 h-9 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                                        <ShieldAlert className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-foreground truncate">
                                            Work Order Assigned: Asset 01 Maintenance
                                        </p>
                                        <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                                            You have been dispatched to #MOUL-0058. Tap to inspect and begin work.
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 pt-1">
                                    <span className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-[10px] font-semibold">
                                        Acknowledge &amp; Open
                                    </span>
                                    <span className="px-2.5 py-1.5 bg-muted text-foreground rounded-lg text-[10px] font-medium">
                                        Snooze 5m
                                    </span>
                                </div>
                            </div>
                        </motion.div>

                        {/* 3. Native OS Desktop Popup Preview */}
                        <div className={cn(
                            "rounded-xl border bg-slate-900 text-white p-3.5 shadow-md transition-all",
                            previewFocus === 'desktop'
                                ? "border-amber-400 ring-2 ring-amber-400/30"
                                : settings.desktopNotifications ? "border-slate-700 opacity-90" : "border-slate-800 opacity-50"
                        )}>
                            <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                                    <Bell className="w-3 h-3 text-amber-400" />
                                    OS Desktop Notification
                                </span>
                                <span className="text-[10px] text-slate-400">
                                    {settings.desktopNotifications ? 'Stays on screen' : 'Disabled'}
                                </span>
                            </div>
                            <p className="text-xs font-bold text-white">
                                🚨 CMMS Alert: Critical Breakdown
                            </p>
                            <p className="text-[11px] text-slate-300 mt-0.5">
                                Appears over other apps even when the browser is minimized.
                            </p>
                        </div>
                    </div>

                    {/* Active Config Summary */}
                    <div className="p-3 rounded-xl bg-card border border-border text-[11px] text-muted-foreground flex flex-wrap items-center justify-between gap-2">
                        <span>
                            Tone: <strong className="text-foreground capitalize">{settings.soundEnabled ? settings.soundTheme : 'Muted'}</strong> ({Math.round(settings.soundVolume * 100)}%)
                        </span>
                        <span>
                            Haptics: <strong className="text-foreground">{settings.vibrateEnabled ? 'On' : 'Off'}</strong>
                        </span>
                    </div>
                </div>
                </div>

                {/* Footer Controls & Live Test */}
                <div className="px-6 py-4 border-t border-border bg-muted/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                closeSettingsModal();
                                testAlert('CRITICAL');
                            }}
                            className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
                        >
                            <ShieldAlert className="w-4 h-4" />
                            Test Single Alarm
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                closeSettingsModal();
                                testAlert('HIGH');
                            }}
                            className="px-3.5 py-2 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all"
                        >
                            <Bell className="w-4 h-4" />
                            Test Assignment
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                closeSettingsModal();
                                testMultiAlert();
                            }}
                            className="px-3.5 py-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
                            title="Simulate 3 simultaneous alarms arriving at once to test the stacked queue"
                        >
                            <Layers className="w-4 h-4 text-amber-500" />
                            Test Multi-Alert Stack (3x Burst)
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={closeSettingsModal}
                        className="px-5 py-2 bg-foreground text-background hover:opacity-90 rounded-xl text-xs font-bold transition-all"
                    >
                        Save & Close
                    </button>
                </div>
            </motion.div>
        </div>
    );
};
