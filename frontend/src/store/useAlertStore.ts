import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { playAlertSound, type SoundTheme } from '../lib/audioAlert';

export type AlertType = 
    | 'CRITICAL_BREAKDOWN'
    | 'WORK_ORDER_ASSIGNED'
    | 'REQUEST_UPDATE'
    | 'OVERDUE'
    | 'SYSTEM_ALERT';

export type UrgencyLevel = 'CRITICAL' | 'HIGH' | 'NORMAL';

export interface ActiveAlert {
    id: string;
    title: string;
    message: string;
    type: AlertType;
    urgency: UrgencyLevel;
    location?: string;
    actionUrl?: string;
    timestamp: string;
    repeatCount: number;
    metadata?: any;
}

export interface AlertSettings {
    repeatEnabled: boolean;
    repeatInterval: number; // In seconds (e.g. 3, 5, 8, 10, 15)
    soundEnabled: boolean;
    soundVolume: number; // 0.1 to 1.0
    soundTheme: SoundTheme;
    vibrateEnabled: boolean;
    flashTabTitle: boolean;
    desktopNotifications: boolean;
}

interface AlertStoreState {
    alertQueue: ActiveAlert[];
    activeAlertIndex: number;
    activeAlert: ActiveAlert | null; // Kept for backward compatibility
    isAlarmRinging: boolean;
    isMuted: boolean;
    isSettingsModalOpen: boolean;
    snoozedUntil: number | null;
    settings: AlertSettings;

    // Actions
    triggerAlert: (alert: Omit<ActiveAlert, 'repeatCount'>) => void;
    nextAlert: () => void;
    prevAlert: () => void;
    goToAlert: (index: number) => void;
    acknowledgeAlert: (id?: string) => void;
    acknowledgeAll: () => void;
    snoozeAlert: (minutes: number) => void;
    toggleMute: () => void;
    dismissAlert: (id?: string) => void;
    testAlert: (customUrgency?: UrgencyLevel) => void;
    testMultiAlert: () => void;
    openSettingsModal: () => void;
    closeSettingsModal: () => void;
    updateSettings: (partial: Partial<AlertSettings>) => void;
}

// Global timers to control intervals cleanly outside react lifecycle
let repeatTimer: any = null;
let titleFlasherTimer: any = null;
let snoozeTimer: any = null;
let cachedOriginalTitle = typeof document !== 'undefined' ? document.title : 'CMMS Juric';
let lastSoundTimestamp = 0;

function debouncedPlaySound(theme: SoundTheme, volume: number, isCritical: boolean) {
    const now = Date.now();
    // Prevent harsh audio screech if 5 alerts arrive in 300ms
    if (now - lastSoundTimestamp < 350) return;
    lastSoundTimestamp = now;
    playAlertSound(theme, volume, isCritical);
}

function startTitleFlasher(queue: ActiveAlert[]) {
    if (typeof document === 'undefined') return;
    clearInterval(titleFlasherTimer);

    if (!cachedOriginalTitle || cachedOriginalTitle.includes('🚨') || cachedOriginalTitle.includes('⚠️')) {
        cachedOriginalTitle = 'CMMS Juric';
    }

    let toggle = false;
    titleFlasherTimer = setInterval(() => {
        toggle = !toggle;
        const count = queue.length;
        if (count > 1) {
            document.title = toggle
                ? `🚨 (${count}) URGENT ALERTS!`
                : `⚠️ Action Required - CMMS Juric`;
        } else if (count === 1) {
            const first = queue[0];
            document.title = toggle
                ? `🚨 ALERT: ${first.title.slice(0, 22)}...`
                : `⚠️ Action Required - CMMS Juric`;
        } else {
            document.title = cachedOriginalTitle || 'CMMS Juric';
        }
    }, 1000);
}

function stopTitleFlasher() {
    if (typeof document === 'undefined') return;
    clearInterval(titleFlasherTimer);
    titleFlasherTimer = null;
    if (cachedOriginalTitle) {
        document.title = cachedOriginalTitle;
    }
}

function triggerDesktopNotification(alert: ActiveAlert, totalQueueCount: number) {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'granted') {
        try {
            const heading = totalQueueCount > 1
                ? `🚨 CMMS: (${totalQueueCount}) Alerts Waiting`
                : `🚨 CMMS Alert: ${alert.title}`;
            
            const n = new Notification(heading, {
                body: totalQueueCount > 1
                    ? `[Most Urgent] ${alert.title}\n${alert.message}`
                    : alert.message,
                icon: '/favicon.ico',
                tag: 'cmms-unmissable-alert',
                requireInteraction: true, // Remains on screen until user interacts
            });
            n.onclick = () => {
                window.focus();
                n.close();
            };
        } catch (e) {
            console.warn('Desktop notification dispatch failed:', e);
        }
    }
}

export const useAlertStore = create<AlertStoreState>()(
    persist(
        (set, get) => ({
            alertQueue: [],
            activeAlertIndex: 0,
            activeAlert: null,
            isAlarmRinging: false,
            isMuted: false,
            isSettingsModalOpen: false,
            snoozedUntil: null,
            settings: {
                repeatEnabled: true,
                repeatInterval: 5, // Repeat chime every 5 seconds until acknowledged
                soundEnabled: true,
                soundVolume: 0.8,
                soundTheme: 'chime',
                vibrateEnabled: true,
                flashTabTitle: true,
                desktopNotifications: true,
            },

            triggerAlert: (alertInput) => {
                const { settings, isMuted, alertQueue, activeAlertIndex } = get();

                // If same alert ID is already in the queue, update its details without duplicating
                const existingIdx = alertQueue.findIndex(a => a.id === alertInput.id);
                if (existingIdx !== -1) {
                    const updatedQueue = [...alertQueue];
                    updatedQueue[existingIdx] = {
                        ...updatedQueue[existingIdx],
                        ...alertInput,
                    };
                    set({
                        alertQueue: updatedQueue,
                        activeAlert: updatedQueue[activeAlertIndex] || updatedQueue[0],
                    });
                    return;
                }

                const newAlert: ActiveAlert = {
                    ...alertInput,
                    repeatCount: 1,
                    timestamp: alertInput.timestamp || new Date().toISOString(),
                };

                // Priority sorting: CRITICAL alerts jump to the front of the queue
                let updatedQueue: ActiveAlert[];
                let newActiveIndex = activeAlertIndex;

                if (newAlert.urgency === 'CRITICAL') {
                    // Put critical alert at index 0 so it immediately gets visual focus
                    updatedQueue = [newAlert, ...alertQueue];
                    newActiveIndex = 0;
                } else {
                    // Append high/normal alerts to the queue
                    updatedQueue = [...alertQueue, newAlert];
                    // If queue was empty, focus the new alert
                    if (alertQueue.length === 0) {
                        newActiveIndex = 0;
                    }
                }

                const topAlert = updatedQueue[newActiveIndex] || newAlert;

                set({
                    alertQueue: updatedQueue,
                    activeAlertIndex: newActiveIndex,
                    activeAlert: topAlert,
                    isAlarmRinging: true,
                    snoozedUntil: null,
                });

                // Immediate Audio Chime (Debounced)
                if (settings.soundEnabled && !isMuted) {
                    const hasCritical = updatedQueue.some(a => a.urgency === 'CRITICAL');
                    debouncedPlaySound(settings.soundTheme, settings.soundVolume, hasCritical);
                }

                // Haptic Vibration for Mobile
                if (settings.vibrateEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                    navigator.vibrate(newAlert.urgency === 'CRITICAL' ? [300, 100, 300, 100, 500] : [200, 100, 200]);
                }

                // Tab Title Flasher showing stack count
                if (settings.flashTabTitle) {
                    startTitleFlasher(updatedQueue);
                }

                // Desktop OS Notification
                if (settings.desktopNotifications) {
                    triggerDesktopNotification(newAlert, updatedQueue.length);
                }

                // Ensure repeating timer loop is active if enabled
                if (settings.repeatEnabled && !repeatTimer) {
                    const intervalMs = Math.max(2, settings.repeatInterval) * 1000;
                    repeatTimer = setInterval(() => {
                        const state = get();
                        const currentQueue = state.alertQueue;
                        if (!currentQueue || currentQueue.length === 0) {
                            clearInterval(repeatTimer);
                            repeatTimer = null;
                            return;
                        }

                        // Play audio chime if not muted and not currently snoozed
                        if (state.settings.soundEnabled && !state.isMuted && (!state.snoozedUntil || Date.now() > state.snoozedUntil)) {
                            const hasCritical = currentQueue.some(a => a.urgency === 'CRITICAL');
                            debouncedPlaySound(
                                state.settings.soundTheme,
                                state.settings.soundVolume,
                                hasCritical
                            );
                        }

                        // Repeat haptic vibration on mobile
                        if (state.settings.vibrateEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                            navigator.vibrate([200, 100, 200]);
                        }

                        // Increment repeat count across active queue
                        const incrementedQueue = currentQueue.map(a => ({
                            ...a,
                            repeatCount: a.repeatCount + 1,
                        }));

                        set({
                            alertQueue: incrementedQueue,
                            activeAlert: incrementedQueue[state.activeAlertIndex] || incrementedQueue[0],
                        });
                    }, intervalMs);
                }
            },

            nextAlert: () => {
                const { alertQueue, activeAlertIndex } = get();
                if (activeAlertIndex < alertQueue.length - 1) {
                    const nextIdx = activeAlertIndex + 1;
                    set({
                        activeAlertIndex: nextIdx,
                        activeAlert: alertQueue[nextIdx],
                    });
                }
            },

            prevAlert: () => {
                const { alertQueue, activeAlertIndex } = get();
                if (activeAlertIndex > 0) {
                    const prevIdx = activeAlertIndex - 1;
                    set({
                        activeAlertIndex: prevIdx,
                        activeAlert: alertQueue[prevIdx],
                    });
                }
            },

            goToAlert: (index: number) => {
                const { alertQueue } = get();
                if (index >= 0 && index < alertQueue.length) {
                    set({
                        activeAlertIndex: index,
                        activeAlert: alertQueue[index],
                    });
                }
            },

            acknowledgeAlert: (id?: string) => {
                const { alertQueue, activeAlertIndex } = get();
                if (alertQueue.length === 0) return;

                const targetId = id || alertQueue[activeAlertIndex]?.id;
                const remaining = alertQueue.filter(a => a.id !== targetId);

                if (remaining.length === 0) {
                    // Queue completely cleared
                    clearInterval(repeatTimer);
                    repeatTimer = null;
                    clearTimeout(snoozeTimer);
                    stopTitleFlasher();

                    set({
                        alertQueue: [],
                        activeAlertIndex: 0,
                        activeAlert: null,
                        isAlarmRinging: false,
                        snoozedUntil: null,
                    });
                } else {
                    // Adjust active index so it remains in valid bounds
                    const newIndex = Math.min(activeAlertIndex, remaining.length - 1);
                    set({
                        alertQueue: remaining,
                        activeAlertIndex: newIndex,
                        activeAlert: remaining[newIndex],
                    });
                    startTitleFlasher(remaining);
                }
            },

            acknowledgeAll: () => {
                clearInterval(repeatTimer);
                repeatTimer = null;
                clearTimeout(snoozeTimer);
                stopTitleFlasher();

                set({
                    alertQueue: [],
                    activeAlertIndex: 0,
                    activeAlert: null,
                    isAlarmRinging: false,
                    isMuted: false,
                    snoozedUntil: null,
                });
            },

            snoozeAlert: (minutes: number) => {
                const { alertQueue } = get();
                if (alertQueue.length === 0) return;

                clearInterval(repeatTimer);
                repeatTimer = null;
                stopTitleFlasher();

                const snoozeExpiry = Date.now() + minutes * 60 * 1000;
                set({
                    isAlarmRinging: false,
                    snoozedUntil: snoozeExpiry,
                });

                snoozeTimer = setTimeout(() => {
                    const currentQueue = get().alertQueue;
                    if (currentQueue.length > 0) {
                        set({ isAlarmRinging: true, snoozedUntil: null });
                        startTitleFlasher(currentQueue);
                    }
                }, minutes * 60 * 1000);
            },

            toggleMute: () => {
                set((state) => ({ isMuted: !state.isMuted }));
            },

            dismissAlert: (id?: string) => {
                get().acknowledgeAlert(id);
            },

            testAlert: (customUrgency = 'CRITICAL') => {
                const isCrit = customUrgency === 'CRITICAL';
                get().triggerAlert({
                    id: `test-alert-${Date.now()}`,
                    title: isCrit 
                        ? 'CRITICAL BREAKDOWN: Main CNC Milling Station #3 Overheat' 
                        : 'New Work Order Assigned: REQ-57D2CAAD Hydraulic Seal Replacement',
                    message: isCrit
                        ? 'Coolant temperature exceeded 98°C threshold. Machine halted. Immediate dispatch inspection required.'
                        : 'You have been assigned to high-priority maintenance on Line 2. Tap to review details.',
                    type: isCrit ? 'CRITICAL_BREAKDOWN' : 'WORK_ORDER_ASSIGNED',
                    urgency: customUrgency,
                    location: 'Building B - Machine Hall Section 4',
                    actionUrl: '/work-orders',
                    timestamp: new Date().toISOString(),
                });
            },

            testMultiAlert: () => {
                const now = Date.now();
                const sampleBatch: Omit<ActiveAlert, 'repeatCount'>[] = [
                    {
                        id: `test-crit-${now}`,
                        title: 'CRITICAL BREAKDOWN: Main CNC Milling Station #3 Overheat',
                        message: 'Coolant temperature exceeded 98°C threshold. Machine halted. Immediate dispatch inspection required.',
                        type: 'CRITICAL_BREAKDOWN',
                        urgency: 'CRITICAL',
                        location: 'Building B - Machine Hall Section 4',
                        actionUrl: '/assets',
                        timestamp: new Date().toISOString(),
                    },
                    {
                        id: `test-wo-${now + 1}`,
                        title: 'Work Order Assigned: Line 2 Hydraulic Pump Leak',
                        message: 'Dispatched to urgent preventive task #WO-9024. Safety lockout tagout protocol is required.',
                        type: 'WORK_ORDER_ASSIGNED',
                        urgency: 'HIGH',
                        location: 'Factory Floor 2 - Assembly Bay',
                        actionUrl: '/work-orders',
                        timestamp: new Date().toISOString(),
                    },
                    {
                        id: `test-overdue-${now + 2}`,
                        title: 'OVERDUE ALERT: Compressor 4 Quarterly Pressure Test',
                        message: 'Scheduled compliance maintenance exceeded deadline by 24h. Immediate inspection required.',
                        type: 'OVERDUE',
                        urgency: 'HIGH',
                        location: 'Compressor Yard Bay 1',
                        actionUrl: '/work-orders',
                        timestamp: new Date().toISOString(),
                    },
                ];

                // Dispatch batch into the queue
                sampleBatch.forEach(item => get().triggerAlert(item));
            },

            openSettingsModal: () => set({ isSettingsModalOpen: true }),
            closeSettingsModal: () => set({ isSettingsModalOpen: false }),

            updateSettings: (partial) => {
                set((state) => {
                    const newSettings = { ...state.settings, ...partial };

                    if (partial.flashTabTitle === false) {
                        stopTitleFlasher();
                    } else if (partial.flashTabTitle === true && state.alertQueue.length > 0) {
                        startTitleFlasher(state.alertQueue);
                    }

                    if (!newSettings.repeatEnabled) {
                        clearInterval(repeatTimer);
                        repeatTimer = null;
                    } else if (
                        state.alertQueue.length > 0 &&
                        (partial.repeatInterval !== undefined || partial.repeatEnabled === true)
                    ) {
                        clearInterval(repeatTimer);
                        repeatTimer = null;
                        const intervalMs = Math.max(2, newSettings.repeatInterval) * 1000;
                        repeatTimer = setInterval(() => {
                            const st = get();
                            const currentQueue = st.alertQueue;
                            if (!currentQueue || currentQueue.length === 0 || !st.settings.repeatEnabled) {
                                clearInterval(repeatTimer);
                                repeatTimer = null;
                                return;
                            }
                            if (st.settings.soundEnabled && !st.isMuted && (!st.snoozedUntil || Date.now() > st.snoozedUntil)) {
                                const hasCritical = currentQueue.some(a => a.urgency === 'CRITICAL');
                                debouncedPlaySound(st.settings.soundTheme, st.settings.soundVolume, hasCritical);
                            }
                            if (st.settings.vibrateEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                                navigator.vibrate([200, 100, 200]);
                            }
                            set({
                                alertQueue: currentQueue.map(a => ({ ...a, repeatCount: a.repeatCount + 1 })),
                            });
                        }, intervalMs);
                    }
                    return { settings: newSettings };
                });
            },
        }),
        {
            name: 'elite-alert-settings',
            partialize: (state) => ({ settings: state.settings }),
        }
    )
);
