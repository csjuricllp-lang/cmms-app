import { seesOnlyOwnRequests } from '../../constants/roles';
import { useState, useEffect, useRef, useCallback } from 'react';
import { HelpCircle, Palette, Monitor, ChevronRight, PanelLeft, Menu, Check } from 'lucide-react';
import { useLocation, NavLink } from 'react-router-dom';
import { useThemeStore } from '../../store/useThemeStore';
import { THEME_OPTIONS, ACCENT_COLORS, DEFAULT_ACCENT, DEFAULT_THEME, type Theme } from '../../constants/theme';
import { NotificationsPopover } from '../NotificationsPopover';
import { GlobalSearchModal } from '../GlobalSearchModal';
import { cn } from '../../lib/utils';
import { SyncIndicator } from '../SyncIndicator';

// Route → human-readable label map for breadcrumbs
const ROUTE_LABELS: Record<string, string> = {
    '/':              'Dashboard',
    '/work-orders':   'Work Orders',
    '/pm':            'Preventive Maintenance',
    '/scheduler':     'Scheduler',
    '/requests':      'Request Board',
    '/shared':        'Shared Orders',
    '/locations':     'Locations',
    '/assets':        'Assets',
    '/inventory':     'Parts & Inventory',
    '/meters':        'Meters',
    '/po':            'Purchase Orders',
    '/vendors':       'Providers & Network',
    '/customers':     'Customers',
    '/analytics':     'Analytics',
    '/workflows':     'Workflows',
    '/people':        'People & Teams',
    '/shifts':        'Shifts Management',
    '/checklists':    'Checklists',
    '/audit':         'Audit Activity',
    '/files':         'Files',
    '/settings':      'Settings',
    '/support':       'Help and support',
};

// Build breadcrumb segments from a pathname
function buildBreadcrumbs(pathname: string, isRequester: boolean = false): { label: string; path: string }[] {
    if (pathname === '/' || pathname === '/dashboard') return [{ label: 'Dashboard', path: pathname }];

    const crumbs: { label: string; path: string }[] = [{ label: 'Dashboard', path: '/' }];

    // Try exact match first
    let exactLabel = ROUTE_LABELS[pathname];
    if (pathname === '/requests' && isRequester) {
        exactLabel = 'My Requests';
    }
    if (exactLabel) {
        crumbs.push({ label: exactLabel, path: pathname });
        return crumbs;
    }

    // Build progressive segments for nested paths (e.g. /work-orders/abc123)
    const segments = pathname.split('/').filter(Boolean);
    let accumulated = '';
    segments.forEach((seg) => {
        accumulated += '/' + seg;
        const label = ROUTE_LABELS[accumulated];
        if (label) {
            crumbs.push({ label, path: accumulated });
        } else {
            // Capitalise the raw segment as fallback (e.g. an ID or sub-page)
            let labelText = seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, ' ');
            
            // Check if it is a database ID / UUID
            const isUUID = seg.length > 20 || /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(seg);
            const isMongoId = /^[0-9a-fA-F]{24}$/.test(seg);
            const isHexLikeId = seg.length > 10 && /[0-9a-f]/.test(seg) && /[a-f]/.test(seg);
            
            if (isUUID || isMongoId || isHexLikeId) {
                const parentRoute = segments[0];
                if (parentRoute === 'pm') labelText = 'PM Detail';
                else if (parentRoute === 'work-orders') labelText = 'Work Order Detail';
                else if (parentRoute === 'assets') labelText = 'Asset Detail';
                else if (parentRoute === 'locations') labelText = 'Location Detail';
                else if (parentRoute === 'vendors') labelText = 'Provider Detail';
                else if (parentRoute === 'customers') labelText = 'Customer Detail';
                else labelText = 'Detail';
            }
            crumbs.push({ label: labelText, path: accumulated });
        }
    });

    return crumbs;
}

/** Closes a header popover when the user clicks or taps outside it. */
function useOutsideClose(open: boolean, close: () => void) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const handler = (e: MouseEvent | TouchEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) close();
        };
        if (open) {
            document.addEventListener('mousedown', handler);
            document.addEventListener('touchstart', handler);
        }
        return () => {
            document.removeEventListener('mousedown', handler);
            document.removeEventListener('touchstart', handler);
        };
    }, [open, close]);
    return ref;
}

const popoverClass = 'absolute top-full right-0 mt-2 bg-card border border-border rounded-xl shadow-lg z-[110] animate-in fade-in zoom-in-95 duration-150';
const triggerClass = (open: boolean) =>
    cn('w-9 h-9 flex items-center justify-center rounded-xl transition-all', open ? 'bg-primary/10 text-primary' : 'hover:bg-primary/10 text-primary/70 hover:text-primary');

function ThemeSelector({ theme, setTheme, accentColor, setAccentColor }: {
    theme: Theme; setTheme: (id: Theme) => void; accentColor: string; setAccentColor: (value: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const ref = useOutsideClose(open, useCallback(() => setOpen(false), []));
    const isDefault = theme === DEFAULT_THEME && accentColor === DEFAULT_ACCENT;

    return (
        <div ref={ref} className="relative">
            <button onClick={() => setOpen(!open)} className={triggerClass(open)} title="Workspace mood" aria-expanded={open}>
                <Monitor className="w-4.5 h-4.5" />
            </button>
            {open && (
                <div className={cn(popoverClass, 'w-72 p-2 max-h-[calc(100vh-5rem)] overflow-y-auto')}>
                    <p className="px-2 pt-1 pb-2 text-[12px] font-semibold text-foreground">Workspace mood</p>
                    {(['light', 'dark'] as const).map((mode) => (
                        <div key={mode} className="mb-1">
                            <p className="px-2 pt-1 pb-1 text-[11px] font-medium text-muted-foreground">{mode === 'light' ? 'Light' : 'Dark'}</p>
                            {THEME_OPTIONS.filter(t => t.mode === mode).map((opt) => {
                                const active = theme === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        onClick={() => { setTheme(opt.id); setOpen(false); }}
                                        aria-pressed={active}
                                        className={cn('w-full flex items-center gap-3 px-2 py-1.5 rounded-lg text-left transition-colors', active ? 'bg-primary/10' : 'hover:bg-muted')}
                                    >
                                        {/* Preview: page background, a card and the current accent */}
                                        <span
                                            className="relative w-10 h-7 rounded-md shrink-0 overflow-hidden"
                                            style={{ backgroundColor: opt.preview.background, border: `1px solid ${opt.preview.border}` }}
                                        >
                                            <span
                                                className="absolute left-1.5 top-1.5 right-1.5 bottom-0 rounded-t-[3px]"
                                                style={{ backgroundColor: opt.preview.card, border: `1px solid ${opt.preview.border}`, borderBottom: 'none' }}
                                            />
                                            <span className="absolute left-2.5 top-2.5 w-3 h-1 rounded-full" style={{ backgroundColor: `hsl(${accentColor})` }} />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className={cn('block text-[13px] font-medium', active ? 'text-primary' : 'text-foreground')}>{opt.name}</span>
                                            <span className="block text-[11px] text-muted-foreground truncate">{opt.description}</span>
                                        </span>
                                        {active && <Check className="w-4 h-4 text-primary shrink-0" />}
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                    <div className="border-t border-border mt-1 pt-1.5 px-2 pb-0.5 flex items-center justify-between">
                        <span className="text-[11px] text-muted-foreground">Default: Porcelain + Cobalt</span>
                        <button
                            onClick={() => { setTheme(DEFAULT_THEME); setAccentColor(DEFAULT_ACCENT); setOpen(false); }}
                            disabled={isDefault}
                            className="text-[12px] font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline disabled:cursor-default"
                        >
                            Reset to default
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

function ColorSelector({ accentColor, setAccentColor }: { accentColor: string, setAccentColor: (value: string) => void }) {
    const [open, setOpen] = useState(false);
    const ref = useOutsideClose(open, useCallback(() => setOpen(false), []));
    const current = ACCENT_COLORS.find(c => c.value === accentColor);

    return (
        <div ref={ref} className="relative">
            <button onClick={() => setOpen(!open)} className={triggerClass(open)} title="Accent colour" aria-expanded={open}>
                <Palette className="w-4.5 h-4.5" />
            </button>
            {open && (
                <div className={cn(popoverClass, 'w-64 p-3')}>
                    <p className="text-[12px] font-semibold text-foreground mb-3">Accent colour</p>
                    <div className="grid grid-cols-5 gap-2.5 justify-items-center">
                        {ACCENT_COLORS.map((color) => {
                            const active = accentColor === color.value;
                            return (
                                <button
                                    key={color.value}
                                    onClick={() => setAccentColor(color.value)}
                                    aria-pressed={active}
                                    aria-label={color.name}
                                    title={color.name}
                                    className={cn(
                                        'w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-110 ring-offset-2 ring-offset-card',
                                        active && 'ring-2'
                                    )}
                                    style={{ backgroundColor: `hsl(${color.value})`, ['--tw-ring-color' as string]: `hsl(${color.value})` }}
                                >
                                    {active && <Check className="w-4 h-4 text-white" strokeWidth={3} />}
                                </button>
                            );
                        })}
                    </div>
                    <p className="mt-3 pt-2 border-t border-border text-[12px] text-muted-foreground">
                        <span className="font-medium text-foreground">{current?.name ?? 'Custom'}</span>
                        {accentColor === DEFAULT_ACCENT && ' · default'}
                    </p>
                </div>
            )}
        </div>
    );
}

export const Header = () => {
    const { theme, setTheme, setAccentColor, accentColor, toggleSidebar } = useThemeStore();
    const location = useLocation();
    const userStr = typeof window !== 'undefined' ? localStorage.getItem('user') : null;
    const user = userStr && userStr !== 'undefined' ? JSON.parse(userStr) : null;
    const isRequester = seesOnlyOwnRequests(user?.roleName || user?.role || user?.organizations?.[0]?.role);
    const crumbs = buildBreadcrumbs(location.pathname, isRequester);

    return (
        <header className="@container h-14 border-b border-border bg-card sticky top-0 z-[100] flex items-center justify-between px-3 @3xl:px-4 gap-2 @3xl:gap-4 shrink-0">
            {/* Left: toggle + breadcrumbs */}
            <div className="flex items-center gap-2 flex-1 min-w-0">
                {/* Sidebar toggle */}
                <button
                    onClick={toggleSidebar}
                    className="inline-flex p-2 hover:bg-primary/10 rounded-xl text-primary/70 hover:text-primary transition-all shrink-0"
                    title="Toggle sidebar"
                >
                    <PanelLeft className="w-5 h-5 hidden md:block" />
                    <Menu className="w-5 h-5 block md:hidden" />
                </button>

                {/* Breadcrumbs */}
                <nav className="flex items-center space-x-2 min-w-0" aria-label="Breadcrumb">
                    {crumbs.map((crumb, idx) => {
                        const isLast = idx === crumbs.length - 1;
                        // On mobile: only show the last (current) crumb
                        return (
                            <div key={crumb.path} className={cn("flex items-center space-x-2", !isLast && "hidden @3xl:flex", isLast && "min-w-0")}>
                                {idx > 0 && (
                                    <ChevronRight className="hidden @3xl:block w-3.5 h-3.5 text-muted-foreground/60 shrink-0 mx-0.5" />
                                )}
                                {isLast ? (
                                    // Current page — bold, colored with primary
                                    <span className="text-[13px] font-semibold text-primary truncate block max-w-[200px]">
                                        {crumb.label}
                                    </span>
                                ) : (
                                    // Ancestor — link, muted
                                    <NavLink
                                        to={crumb.path}
                                        className="text-[13px] font-medium text-muted-foreground hover:text-primary transition-colors shrink-0"
                                    >
                                        {crumb.label}
                                    </NavLink>
                                )}
                            </div>
                        );
                    })}
                </nav>
            </div>

            {/* Centre: Global search — opens ⌘K command palette */}
            <div className="flex items-center justify-end gap-2 @3xl:gap-3 min-w-0 @3xl:flex-1">
                <div className="shrink-0">
                    <SyncIndicator />
                </div>
                <GlobalSearchModal />
            </div>

            {/* Right: actions */}
            <div className="flex items-center gap-1 md:gap-2 shrink-0">
                {/* Theme and accent pickers: hidden when the bar is phone-narrow, so the page name has room */}
                <div className="hidden @md:flex items-center gap-1 md:gap-2">
                    <ThemeSelector theme={theme} setTheme={setTheme} accentColor={accentColor} setAccentColor={setAccentColor} />
                    <ColorSelector accentColor={accentColor} setAccentColor={setAccentColor} />
                    <div className="h-7 w-[1px] bg-border mx-1" />
                </div>

                <NavLink
                    to="/support"
                    className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-primary/10 text-primary/70 hover:text-primary transition-all"
                    title="Help and support"
                    aria-label="Help and support"
                >
                    <HelpCircle className="w-4.5 h-4.5" />
                </NavLink>

                <NotificationsPopover />
            </div>
        </header>
    );
};
