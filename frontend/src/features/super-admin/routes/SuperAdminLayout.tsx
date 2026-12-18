import React, { Suspense } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, Building2, Users, ArrowLeft, ShieldCheck, Settings, Activity, FileText, Database, LifeBuoy, Code, CreditCard, Radio, Lock, Menu, X } from 'lucide-react';
import toast from 'react-hot-toast';

const NAV_GROUPS: { label?: string; items: { to: string; label: string; icon: any; end?: boolean }[] }[] = [
  { items: [{ to: '/super-admin', label: 'Overview', icon: LayoutDashboard, end: true }] },
  { label: 'Customers', items: [
    { to: '/super-admin/organizations', label: 'Organizations', icon: Building2 },
    { to: '/super-admin/users', label: 'Users', icon: Users },
    { to: '/super-admin/subscriptions', label: 'Subscriptions', icon: CreditCard },
  ] },
  { label: 'Platform', items: [
    { to: '/super-admin/settings', label: 'Configuration', icon: Settings },
    { to: '/super-admin/broadcasts', label: 'Broadcasts', icon: Radio },
  ] },
  { label: 'System', items: [
    { to: '/super-admin/system-health', label: 'System health', icon: Activity },
    { to: '/super-admin/system-logs', label: 'System logs', icon: FileText },
    { to: '/super-admin/security', label: 'Security center', icon: Lock },
    { to: '/super-admin/audit-log', label: 'Audit log', icon: ShieldCheck },
  ] },
  { label: 'Data and support', items: [
    { to: '/super-admin/data', label: 'Data management', icon: Database },
    { to: '/super-admin/support', label: 'Support', icon: LifeBuoy },
    { to: '/super-admin/internal', label: 'Tester tools', icon: Code },
  ] },
];

export const SuperAdminLayout = () => {
  const [isVerified, setIsVerified] = React.useState(true);
  const [code, setCode] = React.useState('');
  const [isNavigating, setIsNavigating] = React.useState(false);
  // Below the md breakpoint the menu is a slide-over opened from the top bar.
  const [menuOpen, setMenuOpen] = React.useState(false);
  const location = useLocation();
  React.useEffect(() => setMenuOpen(false), [location.pathname]);

  // Message left by a view-as session that just ended (see impersonation.ts).
  React.useEffect(() => {
    const notice = sessionStorage.getItem('superAdminNotice');
    if (notice) {
      sessionStorage.removeItem('superAdminNotice');
      toast(notice);
    }
  }, []);

  const handleNavClick = (e: React.MouseEvent) => {
    // If the click is on an anchor tag (NavLink) and we are currently throttling navigation, block it
    const target = e.target as HTMLElement;
    if (target.closest('a')) {
      if (isNavigating) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      setIsNavigating(true);
      setTimeout(() => setIsNavigating(false), 800); // 800ms debounce
    }
  };

  if (!isVerified) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8 font-sans">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="flex justify-center">
            <div className="h-12 w-12 bg-indigo-100 rounded-full flex items-center justify-center">
              <ShieldCheck className="h-6 w-6 text-indigo-600" />
            </div>
          </div>
          <h2 className="mt-6 text-center text-2xl font-bold text-gray-900">
            Super Admin Access
          </h2>
          <p className="mt-2 text-center text-sm text-gray-600">
            A login code has been sent to your registered phone number.
          </p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-white py-8 px-4 shadow-xl border border-gray-100 sm:rounded-lg sm:px-10">
            <form className="space-y-6" onSubmit={(e) => {
              e.preventDefault();
              if (code.length === 6) {
                setIsVerified(true);
              }
            }}>
              <div>
                <label htmlFor="code" className="block text-sm font-medium text-gray-700">
                  Verification Code
                </label>
                <div className="mt-1">
                  <input
                    id="code"
                    name="code"
                    type="text"
                    required
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm text-center text-2xl font-mono"
                    placeholder="000000"
                  />
                </div>
              </div>

              <div>
                <button
                  type="submit"
                  disabled={code.length !== 6}
                  className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                >
                  Verify & Enter
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 text-gray-900 font-sans">
      {/* Dark Sidebar specifically for Super Admin */}
      {menuOpen && <div className="fixed inset-0 bg-black/40 z-30 md:hidden" onClick={() => setMenuOpen(false)} />}
      <aside className={`w-60 shrink-0 flex-col h-full bg-[#0f1226] ${menuOpen ? 'flex fixed inset-y-0 left-0 z-40' : 'hidden'} md:static md:flex text-white border-r border-[#1a1f3c] shadow-xl md:z-20`}>
        <div className="h-12 shrink-0 flex items-center px-6 border-b border-[#1a1f3c]">
          <span className="font-semibold text-[15px] text-white flex items-center gap-2">
            Control Center
          </span>
        </div>
        
        <nav className="flex-1 py-2.5 px-3 space-y-3 overflow-y-auto custom-scrollbar" onClickCapture={handleNavClick}>
          {NAV_GROUPS.map((group, gi) => (
            <div key={gi}>
              {group.label && <div className="mb-0.5 px-3 text-[11px] leading-4 font-medium text-gray-500">{group.label}</div>}
              <div className="space-y-0.5">
                {group.items.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) => `flex items-center gap-2.5 px-3 h-7 rounded-lg text-[13px] font-medium transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}
                  >
                    <Icon size={16} className="shrink-0" />
                    <span className="truncate">{label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 flex flex-col h-full bg-gray-50 overflow-auto">
        <header className="h-12 shrink-0 flex items-center justify-between gap-3 px-4 md:px-6 border-b border-gray-200 bg-white z-10">
          <div className="flex items-center gap-2 min-w-0">
            <button onClick={() => setMenuOpen(o => !o)} className="md:hidden p-1.5 -ml-1.5 rounded-lg text-gray-600 hover:bg-gray-100" aria-label={menuOpen ? 'Close menu' : 'Open menu'}>
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <h1 className="text-[14px] font-medium text-gray-700 truncate">Platform admin</h1>
          </div>
          <NavLink to="/dashboard" className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors shrink-0">
            <ArrowLeft size={15} /> Exit Control Center
          </NavLink>
        </header>
        <div className="p-5 lg:p-6 flex-1 max-w-7xl mx-auto w-full min-w-0">
          <Suspense fallback={<div className="flex-1 min-h-[40vh] flex items-center justify-center" role="status" aria-label="Loading"><div className="w-6 h-6 rounded-full border-2 border-primary/20 border-t-primary animate-spin" /></div>}>
              <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
};
