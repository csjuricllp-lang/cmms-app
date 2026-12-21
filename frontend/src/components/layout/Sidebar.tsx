import { isModuleEnabled } from '../../lib/modules';
import { useState, useEffect, useMemo } from 'react';
import {
    ClipboardList,
    BarChart3,
    MessageSquare,
    MapPin,
    Box,
    Package,
    ShoppingCart,
    Gauge,
    Users,
    Truck,
    CheckSquare,
    Files,
    Settings,
    LayoutDashboard,
    LogOut,
    History,
    RefreshCcw,
    Zap,
    Download,
    Clock,
    ShieldCheck
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { useThemeStore } from '../../store/useThemeStore';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useUserRole } from '../../hooks/useUserRole';
import { seesOnlyOwnRequests } from '../../constants/roles';
import { db } from '../../lib/db';

const navGroups = [
    {
        title: "Maintenance",
        items: [
            { name: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
            { name: "Request Board", path: "/requests", icon: MessageSquare, permission: "requests.read", module: 'requests' },
            { name: "Breakdown Maintenance", path: "/work-orders", icon: ClipboardList, permission: "work-orders.read" },
            { name: "Scheduler", path: "/scheduler", icon: CheckSquare, permission: "pm.read", roles: ['ADMINISTRATOR', 'OWNER', 'MANAGER', 'ADMIN', 'LIMITED ADMINISTRATOR', 'MAINTENANCE MANAGER', 'MAINTENANCE LEADS', 'MANAGEMENT', 'DEPT LEADS'], module: 'pm' },
            { name: "Preventive Maintenance", path: "/pm", icon: RefreshCcw, permission: "pm.read", roles: ['ADMINISTRATOR', 'OWNER', 'MANAGER', 'ADMIN', 'LIMITED ADMINISTRATOR', 'MAINTENANCE MANAGER', 'MAINTENANCE LEADS', 'MANAGEMENT', 'DEPT LEADS'], module: 'pm' },
        ]
    },
    {
        title: "Assets & Inventory",
        items: [
            { name: "Locations", path: "/locations", icon: MapPin, permission: "locations.read" },
            { name: "Assets", path: "/assets", icon: Box, permission: "assets.read" },
            { name: "Parts & Inventory", path: "/inventory", icon: Package, permission: "parts.read", module: 'inventory' },
            { name: "Meters", path: "/meters", icon: Gauge, permission: "assets.read", module: 'meters' },
        ]
    },
    {
        title: "Procurement",
        permission: "po.read",
        roles: ['ADMINISTRATOR', 'OWNER', 'MANAGER', 'ADMIN', 'LIMITED ADMINISTRATOR', 'MAINTENANCE MANAGER', 'MANAGEMENT', 'STORE LEAD'],
        items: [
            { name: "Purchase Orders", path: "/po", icon: ShoppingCart, permission: "po.read", module: 'procurement' },
            { name: "Providers & Network", path: "/vendors", icon: Truck, permission: "vendors.read", module: 'vendors' },
            { name: "Customers", path: "/customers", icon: Users, permission: "customers.read", module: 'customers' },
        ]
    },
    {
        title: "System",
        items: [
            { name: "Analytics", path: "/analytics", icon: BarChart3, permission: "analytics.view", roles: ['ADMINISTRATOR', 'OWNER', 'MANAGER', 'ADMIN', 'LIMITED ADMINISTRATOR', 'MAINTENANCE MANAGER', 'MANAGEMENT'], module: 'analytics' },
            { name: "People & Teams", path: "/people", icon: Users, permission: "users.manage", roles: ['ADMINISTRATOR', 'OWNER', 'ADMIN', 'LIMITED ADMINISTRATOR', 'MAINTENANCE MANAGER', 'MANAGEMENT'] },
            { name: "Shifts & Roster", path: "/shifts", icon: Clock, permission: "work-orders.read", module: 'shifts' },
            { name: "Checklists", path: "/checklists", icon: CheckSquare, permission: "checklists.read", module: 'checklists' },
            { name: "Files & Documents", path: "/files", icon: Files, module: 'documents' },
            { name: "Audit Trail", path: "/audit", icon: ShieldCheck, permission: "users.manage", roles: ['ADMINISTRATOR', 'OWNER', 'ADMIN', 'MAINTENANCE MANAGER', 'MANAGEMENT'], module: 'audit_logs' },
            { name: "Settings", path: "/settings", icon: Settings, permission: "settings.manage", roles: ['ADMINISTRATOR', 'OWNER', 'ADMIN', 'MAINTENANCE MANAGER', 'MANAGEMENT'] },
        ]
    }
];

import { useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';

/** "OWNER" or "plant_manager" -> "Owner" / "Plant Manager"; leaves names that are already mixed case alone. */
const roleLabel = (role?: string | null) => {
    if (!role) return 'Member';
    if (role !== role.toUpperCase() && role.includes(' ')) return role;
    return role.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
};

export const Sidebar = () => {
    const { sidebarCollapsed, toggleSidebar } = useThemeStore();
    const { isInstallable, isInstalled, install } = usePWAInstall();
    const { role, hasPermission } = useUserRole();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const userStr = localStorage.getItem('user');
    // Parse once per stored value. A fresh object on every render re-ran the
    // organization sync effect below on every render, which looped forever.
    const user = useMemo(
        () => (userStr && userStr !== 'undefined' ? JSON.parse(userStr) : { name: "Guest User", email: "guest@example.com" }),
        [userStr],
    );

    const userName = user?.name || "Guest User";
    const initials = userName.split(' ').map((n: string) => n[0]).join('').toUpperCase().substring(0, 2);

    let userRole = (role || user.roleName || '').toUpperCase();
    if (!userRole && user.organizations?.[0]?.role) {
        userRole = user.organizations[0].role.toUpperCase();
    }
    if (!userRole) userRole = 'TECHNICIAN';

    const handleLogout = async () => {
        try {
            // Unsent offline changes stay: they belong to this user and are sent at their next login.
            const unsent = new Set((await db.syncQueue.toArray()).map(c => c.workOrderId));
            await db.workOrders.filter(wo => !wo.isDirty && !unsent.has(wo.id)).delete();
        } catch (err) {
            console.error('Failed to clear IndexedDB tables on logout:', err);
        }
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('organization');
        navigate('/login');
    };

    const [currentOrgModules, setCurrentOrgModules] = useState<string[]>(() => {
        const orgStr = localStorage.getItem('organization');
        const org = orgStr && orgStr !== 'undefined' ? JSON.parse(orgStr) : null;
        return org?.modules || user?.organizations?.[0]?.modules || [];
    });

    useEffect(() => {
        let lastSyncTime = 0;
        const syncLiveOrg = async (isFocusEvent = false) => {
            const now = Date.now();
            if (isFocusEvent && now - lastSyncTime < 30000) {
                return; // At most once every 30s on window focus
            }
            const token = localStorage.getItem('token');
            if (!token) return;
            try {
                const res = await api.get('/auth/organization');
                lastSyncTime = Date.now();
                if (res.data) {
                    const orgData = res.data;
                    const orgStr = localStorage.getItem('organization');
                    const existing = orgStr && orgStr !== 'undefined' ? JSON.parse(orgStr) : {};
                    const merged = { ...existing, ...orgData };
                    localStorage.setItem('organization', JSON.stringify(merged));
                    if (Array.isArray(orgData.modules)) {
                        const next: string[] = orgData.modules;
                        setCurrentOrgModules(prev =>
                            prev.length === next.length && prev.every((m, i) => m === next[i]) ? prev : next,
                        );
                    }
                }
            } catch (_) {}
        };

        syncLiveOrg(false);
        const handleWindowFocus = () => syncLiveOrg(true);
        window.addEventListener('focus', handleWindowFocus);

        const handleUpdate = () => {
            const orgStr = localStorage.getItem('organization');
            const org = orgStr && orgStr !== 'undefined' ? JSON.parse(orgStr) : null;
            setCurrentOrgModules(org?.modules || user?.organizations?.[0]?.modules || []);
        };
        window.addEventListener('storage', handleUpdate);
        window.addEventListener('organization-modules-updated', handleUpdate);
        return () => {
            window.removeEventListener('focus', handleWindowFocus);
            window.removeEventListener('storage', handleUpdate);
            window.removeEventListener('organization-modules-updated', handleUpdate);
        };
    }, [user]);

    const canSee = (permission?: string, requiredRoles?: string[], moduleName?: string) => {
        // Module entitlement check: if tenant has specific modules assigned, enforce visibility
        if (moduleName && currentOrgModules && currentOrgModules.length > 0) {
            if (!currentOrgModules.includes(moduleName)) return false;
        }
        if (permission && requiredRoles) {
            return hasPermission(permission) && requiredRoles.includes(userRole);
        }
        if (permission) return hasPermission(permission);
        if (requiredRoles) return requiredRoles.includes(userRole);
        return true;
    };

    const handlePrefetch = (path: string) => {
        // Precise prefetch for Work Orders and Scheduler (already handles specific default params)
        if (path === '/work-orders') {
            const defaultParams = { page: 1, limit: 20, search: "", status: "OPEN,PENDING_APPROVAL,IN_PROGRESS,ON_HOLD", sortBy: "createdAt", sortOrder: "desc" };
            queryClient.prefetchQuery({ queryKey: ['work-orders', defaultParams], queryFn: async () => { const res = await api.get('/work-orders', { params: defaultParams }); return { items: Array.isArray(res.data) ? res.data : (res.data.items || []), meta: res.data.meta }; }, staleTime: 1000 * 60 * 5 });
        }
        if (path === '/scheduler') {
            const unscheduledParams = { isScheduled: 'false', limit: 50 };
            queryClient.prefetchQuery({ queryKey: ['work-orders-infinite', unscheduledParams], queryFn: async () => { const res = await api.get('/work-orders', { params: unscheduledParams }); return { items: Array.isArray(res.data) ? res.data : (res.data.items || []), meta: res.data.meta }; }, staleTime: 1000 * 60 * 5 });
        }
        // Generic Array Prefetches for all other routes (used by placeholderData in useData.ts)
        const genericRoutes: Record<string, { key: string, endpoint: string }> = {
            '/assets': { key: 'assets', endpoint: '/assets' },
            '/locations': { key: 'locations', endpoint: '/locations' },
            '/inventory': { key: 'parts', endpoint: '/parts' },
            '/people': { key: 'users', endpoint: '/users' },
            '/vendors': { key: 'vendors', endpoint: '/vendors' },
            '/customers': { key: 'customers', endpoint: '/customers' },
            '/po': { key: 'purchase-orders', endpoint: '/purchase-orders' },
            '/pm': { key: 'preventive-maintenance', endpoint: '/preventive-maintenance' },
            '/meters': { key: 'meters', endpoint: '/meters' },
            '/checklists': { key: 'checklists', endpoint: '/checklists' }
        };

        if (genericRoutes[path]) {
            const route = genericRoutes[path];
            queryClient.prefetchQuery({
                queryKey: [route.key],
                queryFn: async () => {
                    const response = await api.get(route.endpoint);
                    return Array.isArray(response.data) ? response.data : (response.data.items || []);
                },
                staleTime: 1000 * 60 * 5
            });
        }
    };

    return (
        <aside className={cn(
            "flex w-60 h-screen bg-card border-r border-border fixed left-0 top-0 z-[150] flex-col transition-transform duration-300",
            sidebarCollapsed ? "-translate-x-full" : "translate-x-0"
        )}>
            {/* Logo */}
            <div className="px-5 h-14 flex items-center border-b border-border shrink-0">
                <div className="flex items-center gap-2.5 relative w-full">
                    <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center shrink-0">
                        <span className="text-white font-semibold text-[15px] leading-none">J</span>
                    </div>
                    <h1 className="text-[15px] font-semibold text-foreground tracking-tight">
                        CMMS Juric
                    </h1>
                    {user?.systemRole === 'SUPER_ADMIN' && (
                        <NavLink to="/super-admin" className="absolute right-0 opacity-0 hover:opacity-100 transition-opacity" title="Control Center">
                            <Zap className="w-3.5 h-3.5 text-primary cursor-pointer" />
                        </NavLink>
                    )}
                </div>
            </div>

            {/* Nav */}
            <nav className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-3.5 scrollbar-hide">
                {navGroups.filter(g => canSee((g as any).permission, (g as any).roles, (g as any).module)).map((group) => {
                    const visibleItems = group.items.filter(item => canSee((item as any).permission, (item as any).roles, (item as any).module));
                    if (visibleItems.length === 0) return null;

                    return (
                        <div key={group.title}>
                            {/* Group label */}
                            <p className="px-2.5 mb-1 text-[11px] font-medium text-muted-foreground select-none">
                                {group.title === 'Procurement' && !isModuleEnabled('procurement') ? 'Partners' : group.title}
                            </p>
                            <div className="space-y-0.5">
                                {visibleItems.map((item: any) => (
                                    <NavLink
                                        key={item.name}
                                        to={item.path}
                                        end={item.end}
                                        draggable={false}
                                        onMouseEnter={() => handlePrefetch(item.path)}
                                        onClick={() => {
                                            handlePrefetch(item.path);
                                            if (window.innerWidth < 768) {
                                                toggleSidebar();
                                            }
                                        }}
                                        className={({ isActive }) => cn(
                                            // Base
                                            "relative flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] transition-colors duration-150 group/nav select-none whitespace-nowrap",
                                            isActive
                                                // Active: vivid left-accent bar + tinted bg + primary text
                                                ? "bg-primary/10 text-primary"
                                                // Inactive: muted + hover state
                                                : "text-foreground/65 hover:text-foreground hover:bg-foreground/5"
                                        )}
                                    >
                                        {({ isActive }) => (
                                            <>
                                                {/* Left accent bar — only on active */}
                                                {isActive && (
                                                    <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 bg-primary rounded-r-full" />
                                                )}

                                                {/* Icon */}
                                                <item.icon className={cn(
                                                    "shrink-0 transition-all duration-200",
                                                    "w-4 h-4",
                                                    isActive && "text-primary"
                                                )} />

                                                {/* Label */}
                                                <span className={cn(
                                                    "leading-none",
                                                    isActive ? "font-semibold" : "font-medium"
                                                )}>
                                                    {item.path === '/requests'
                                                        ? (seesOnlyOwnRequests(userRole) ? 'My Requests' : 'Request Board')
                                                        : item.name}
                                                </span>

                                            </>
                                        )}
                                    </NavLink>
                                ))}
                            </div>
                        </div>
                    );
                })}
            </nav>

            {/* User footer */}
            <div className="p-3 border-t border-border space-y-2 shrink-0">
                {/* User card */}
                <div className="flex items-center gap-2.5 px-2 py-1 rounded-lg hover:bg-foreground/5 transition-colors cursor-default">
                    <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center text-primary text-[11px] font-semibold shrink-0">
                        {initials}
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-foreground truncate">{user.name}</p>
                        <p className="text-[11px] text-muted-foreground truncate leading-none mt-0.5">
                            {roleLabel(user.roleName)}
                        </p>
                    </div>
                </div>

                {/* Install App Prompt */}
                {isInstallable && !isInstalled && (
                    <button
                        onClick={install}
                        className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white hover:bg-primary/90 border border-primary/20 transition-colors text-[12px] font-medium group/install"
                    >
                        <Download className="w-3.5 h-3.5" />
                        Install app
                    </button>
                )}

                {/* Logout */}
                <button
                    onClick={handleLogout}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-foreground/5 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500 border border-border/40 hover:border-rose-500/25 transition-colors text-[12px] font-medium group/logout"
                >
                    <LogOut className="w-3.5 h-3.5 group-hover/logout:-translate-x-0.5 transition-transform" />
                    Log out
                </button>
            </div>
        </aside>
    );
};
