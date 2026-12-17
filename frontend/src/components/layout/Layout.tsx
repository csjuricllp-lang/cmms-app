import { useEffect, Suspense } from 'react';
import { motion } from 'framer-motion';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { BottomNavbar } from './BottomNavbar';
import { GlobalBanner } from './GlobalBanner';
import { SyncStatus } from '../SyncStatus';
import { OfflineIssues } from '../OfflineIssues';
import { Outlet } from 'react-router-dom';
import { useThemeStore } from '../../store/useThemeStore';
import { cn } from '../../lib/utils';
import { useInactivityTimeout } from '../../hooks/useInactivityTimeout';

export const Layout = () => {
    const { sidebarCollapsed, toggleSidebar } = useThemeStore();
    useInactivityTimeout(24 * 60 * 60 * 1000); // 24 hours timeout

    useEffect(() => {
        // Enforce visible sidebar on desktop viewports on initial mount, and collapsed on mobile viewports.
        // We check the direct localStorage state synchronously to bypass any async hydration race conditions.
        let isCollapsed = sidebarCollapsed;
        try {
            const themeStorage = localStorage.getItem('elite-theme-storage');
            if (themeStorage) {
                const parsed = JSON.parse(themeStorage);
                if (parsed.state && parsed.state.sidebarCollapsed !== undefined) {
                    isCollapsed = parsed.state.sidebarCollapsed;
                }
            }
        } catch (e) {}

        if (window.innerWidth < 768) {
            if (!isCollapsed) {
                useThemeStore.setState({ sidebarCollapsed: true });
            }
        } else {
            if (isCollapsed) {
                useThemeStore.setState({ sidebarCollapsed: false });
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div className="flex h-screen overflow-hidden bg-background text-foreground selection:bg-primary/30 relative">
            {/* Global background is now solid white (or bg-background) */}
            <div className="fixed inset-0 pointer-events-none z-0 bg-background" />

            {/* Subtle premium grain overlay (Global) */}
            <div className="fixed inset-0 opacity-[0.015] pointer-events-none z-0" style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")` }} />

            <Sidebar />

            {/* Mobile backdrop overlay when sidebar is open */}
            {!sidebarCollapsed && (
                <div 
                    className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[140] md:hidden cursor-pointer"
                    onClick={toggleSidebar}
                />
            )}

            <main className={cn(
                "flex-1 flex flex-col h-screen overflow-hidden relative transition-all duration-300",
                sidebarCollapsed ? "ml-0" : "ml-0 md:ml-60"
            )}>
                <GlobalBanner />
                <Header />

                <div className="flex-1 min-h-0 flex flex-col overflow-auto pb-16 md:pb-0">
                    <Suspense fallback={<div className="flex-1 min-h-[40vh] flex items-center justify-center" role="status" aria-label="Loading"><div className="w-6 h-6 rounded-full border-2 border-primary/20 border-t-primary animate-spin" /></div>}>
                        <Outlet />
                    </Suspense>
                </div>
            </main>

            <div className="block md:hidden">
                <BottomNavbar />
            </div>

            <SyncStatus />
            <OfflineIssues />
        </div>
    );
};

