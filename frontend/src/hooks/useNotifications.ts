import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { useAlertStore } from '../store/useAlertStore';

const SOCKET_URL = import.meta.env.VITE_API_URL || 'https://cmms-app-1-zmfn.onrender.com';

let sharedSocket: Socket | null = null;
let sharedToken: string | null = null;
let activeSubscribers = 0;

function dispatchNotificationAlert(notification: any, queryClient: ReturnType<typeof useQueryClient>) {
    if (!notification) return;
    const isCritical = notification.type?.includes('CRITICAL') ||
        notification.title?.toLowerCase().includes('critical') ||
        notification.title?.toLowerCase().includes('emergency');
    const isAssignment = notification.type?.includes('ASSIGNED') ||
        notification.title?.toLowerCase().includes('assigned');
    const isRequest = notification.type?.includes('REQUEST') ||
        notification.title?.toLowerCase().includes('request');
    const isOverdue = notification.type?.includes('OVERDUE');
    const isWorkOrderUpdate =
        notification.type?.includes('WORK_ORDER') ||
        !!notification.metaData?.workOrderId;

    let actionUrl = notification.metaData?.actionUrl;
    if (!actionUrl) {
        if (notification.metaData?.requestId) actionUrl = `/requests?id=${notification.metaData.requestId}`;
        else if (notification.metaData?.workOrderId) actionUrl = `/work-orders?id=${notification.metaData.workOrderId}`;
        else if (isRequest) actionUrl = '/requests';
        else if (isAssignment || isOverdue || isWorkOrderUpdate) actionUrl = '/work-orders';
    }

    useAlertStore.getState().triggerAlert({
        id: notification.id || `notif-${Date.now()}`,
        title: notification.title || 'New Notification',
        message: notification.content || '',
        type: isCritical ? 'CRITICAL_BREAKDOWN' : isAssignment ? 'WORK_ORDER_ASSIGNED' : isRequest ? 'REQUEST_UPDATE' : isOverdue ? 'OVERDUE' : 'SYSTEM_ALERT',
        urgency: isCritical ? 'CRITICAL' : (isAssignment || isOverdue || notification.type === 'WORK_ORDER_REJECTED') ? 'HIGH' : 'NORMAL',
        actionUrl,
        timestamp: notification.createdAt || new Date().toISOString(),
    });

    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    if (isWorkOrderUpdate) {
        queryClient.invalidateQueries({ queryKey: ['work-orders'] });
        queryClient.invalidateQueries({ queryKey: ['workOrders'] });
        if (notification.metaData?.workOrderId) {
            queryClient.invalidateQueries({ queryKey: ['workOrder', notification.metaData.workOrderId] });
            queryClient.invalidateQueries({ queryKey: ['work-order', notification.metaData.workOrderId] });
        }
    }
    if (isRequest || notification?.type === 'REQUEST_STATUS_UPDATE') {
        queryClient.invalidateQueries({ queryKey: ['requests'] });
    }
}

export interface SystemAlert {
    id: string;
    name: string;
    location?: string;
    title?: string;
    type?: 'BREAKDOWN' | 'ASSIGNMENT' | 'OVERDUE';
    timestamp: string;
}

export const useNotifications = () => {
    const [socket, setSocket] = useState<Socket | null>(() => sharedSocket);
    const [token, setToken] = useState<string | null>(() => localStorage.getItem('token'));
    const queryClient = useQueryClient();

    // Detect same-tab login/logout or cross-tab token changes without requiring a browser refresh
    useEffect(() => {
        const syncToken = () => {
            const current = localStorage.getItem('token');
            setToken(prev => (prev !== current ? current : prev));
        };
        window.addEventListener('storage', syncToken);
        const pollId = window.setInterval(syncToken, 1500);
        return () => {
            window.removeEventListener('storage', syncToken);
            window.clearInterval(pollId);
        };
    }, []);

    useEffect(() => {
        if (!token) {
            if (sharedSocket) {
                sharedSocket.disconnect();
                sharedSocket = null;
                sharedToken = null;
                setSocket(null);
            }
            return;
        }

        // Request Persistent Storage to prevent IndexedDB purging
        if (navigator.storage && navigator.storage.persist) {
            navigator.storage.persist().then(persistent => {
                if (persistent) console.log("EliteCMMS: Storage marked as DURABLE");
            });
        }

        activeSubscribers += 1;

        if (!sharedSocket || sharedToken !== token) {
            if (sharedSocket) {
                sharedSocket.disconnect();
            }
            sharedToken = token;
            const newSocket = io(SOCKET_URL, {
                auth: { token },
                reconnection: true,
                reconnectionAttempts: Infinity,
                reconnectionDelay: 1000,
                reconnectionDelayMax: 5000,
                transports: ['websocket', 'polling']
            });

            newSocket.on('connect', () => {
                console.log('Antigravity Secure WebSocket: Operational');
                try {
                    const payload = JSON.parse(atob(token.split('.')[1]));
                    const userId = payload.userOrgId || payload.sub || payload.userId;
                    if (userId) newSocket.emit('join_user', { userId });
                    if (payload.userOrgId && payload.userOrgId !== userId) {
                        newSocket.emit('join_user', { userId: payload.userOrgId });
                    }
                } catch (e) {}
            });

            // 1. Asset Breakdown Alarm (Global / Org Broadcast)
            newSocket.on('asset_down', (alert: any) => {
                const locName = typeof alert.location === 'string' ? alert.location : alert.location?.name;
                useAlertStore.getState().triggerAlert({
                    id: alert.id || `asset-down-${Date.now()}`,
                    title: `CRITICAL BREAKDOWN: ${alert.name || 'Equipment Offline'}`,
                    message: alert.reason || `Asset reported offline at ${locName || 'facility'}. Immediate technician response needed.`,
                    type: 'CRITICAL_BREAKDOWN',
                    urgency: 'CRITICAL',
                    location: locName,
                    actionUrl: '/assets',
                    timestamp: new Date().toISOString(),
                });
                queryClient.invalidateQueries({ queryKey: ['assets'] });
            });

            // 2. Critical Work Order Breakdown (Urgent Safety / Emergency)
            newSocket.on('critical_breakdown', (wo: any) => {
                const locName = wo.locationName || wo.location?.name;
                useAlertStore.getState().triggerAlert({
                    id: wo.id || `breakdown-${Date.now()}`,
                    title: `CRITICAL BREAKDOWN: ${wo.title || 'Emergency Work Order'}`,
                    message: wo.description || `Immediate maintenance required for critical work order #${wo.id?.slice(0, 8)?.toUpperCase()}.`,
                    type: 'CRITICAL_BREAKDOWN',
                    urgency: 'CRITICAL',
                    location: locName,
                    actionUrl: `/work-orders?id=${wo.id}`,
                    timestamp: new Date().toISOString(),
                });
                queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            });

            // 3. Work Order Assigned (Private to Technician)
            newSocket.on('work_order_assigned', (wo: any) => {
                const locName = wo.locationName || wo.location?.name;
                const priority = (wo.priority || 'MEDIUM').toUpperCase();
                useAlertStore.getState().triggerAlert({
                    id: wo.id || `assignment-${Date.now()}`,
                    title: `Work Order Assigned: ${wo.title || 'New Assignment'}`,
                    message: `You have been dispatched to work order #${wo.id?.slice(0, 8)?.toUpperCase()} (Priority: ${priority}). Tap to inspect.`,
                    type: 'WORK_ORDER_ASSIGNED',
                    urgency: priority === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
                    location: locName,
                    actionUrl: `/work-orders?id=${wo.id}`,
                    timestamp: new Date().toISOString(),
                });
                queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            });

            // 4. Overdue Work Order Alert
            newSocket.on('work_order_overdue', (wo: any) => {
                const locName = wo.locationName || wo.location?.name;
                useAlertStore.getState().triggerAlert({
                    id: `overdue-${wo.id}`,
                    title: `OVERDUE ALERT: ${wo.title}`,
                    message: `Work Order #${wo.id?.slice(0, 8)?.toUpperCase()} has passed its due date without completion. Immediate review required.`,
                    type: 'OVERDUE',
                    urgency: 'HIGH',
                    location: locName,
                    actionUrl: `/work-orders?id=${wo.id}`,
                    timestamp: new Date().toISOString(),
                });
                queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            });

            // 5. In-App Notification Created (Requests, Approvals, Status changes)
            newSocket.on('notification_created', (notification: any) => {
                dispatchNotificationAlert(notification, queryClient);
            });

            // 5b. Reconciled missed notifications upon reconnect/login
            newSocket.on('reconciled_notifications', (missed: any[]) => {
                if (!Array.isArray(missed)) return;
                missed.filter(n => !n.isRead).slice(0, 5).forEach(n => {
                    dispatchNotificationAlert(n, queryClient);
                });
            });

            // 6. System Broadcast
            newSocket.on('system_broadcast', (broadcast: any) => {
                useAlertStore.getState().triggerAlert({
                    id: broadcast.id || `broadcast-${Date.now()}`,
                    title: `SYSTEM BROADCAST: ${broadcast.title || 'Attention Required'}`,
                    message: broadcast.message || 'System-wide alert broadcasted by administrators.',
                    type: 'SYSTEM_ALERT',
                    urgency: 'HIGH',
                    timestamp: new Date().toISOString(),
                });
            });

            sharedSocket = newSocket;
        }

        setSocket(sharedSocket);

        return () => {
            activeSubscribers = Math.max(0, activeSubscribers - 1);
            if (activeSubscribers === 0 && sharedSocket) {
                sharedSocket.disconnect();
                sharedSocket = null;
                sharedToken = null;
            }
        };
    }, [token, queryClient]);

    return { 
        socket, 
        lastAlert: useAlertStore((state) => state.activeAlert),
        clearAlert: useAlertStore((state) => state.dismissAlert) 
    };
};
