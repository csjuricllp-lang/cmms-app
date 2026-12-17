import React, { Suspense } from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import { LayoutDashboard, Building2, Users, ArrowLeft, ShieldCheck, Settings, Activity, FileText, Database, LifeBuoy, Code, CreditCard, ToggleLeft, Radio, Lock } from 'lucide-react';

export const SuperAdminLayout = () => {
  const [isVerified, setIsVerified] = React.useState(true);
  const [code, setCode] = React.useState('');
  const [isNavigating, setIsNavigating] = React.useState(false);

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
      <aside className="w-64 flex flex-col h-full bg-[#0f1226] text-white border-r border-[#1a1f3c] shadow-xl z-20">
        <div className="h-16 flex items-center px-6 border-b border-[#1a1f3c]">
          <span className="font-bold text-lg tracking-wide text-white flex items-center gap-2">
            Control Center
          </span>
        </div>
        
        <nav className="flex-1 py-4 px-4 space-y-6 overflow-y-auto custom-scrollbar" onClickCapture={handleNavClick}>
          
          <div>
            <div className="mb-2 px-2 text-[11px] font-bold text-gray-500">Dashboard</div>
            <div className="space-y-1">
              <NavLink to="/super-admin" end className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <LayoutDashboard size={18} />
                <span className="font-medium text-sm">Overview</span>
              </NavLink>
            </div>
          </div>

          <div>
            <div className="mb-2 px-2 text-[11px] font-bold text-gray-500">Customers</div>
            <div className="space-y-1">
              <NavLink to="/super-admin/organizations" className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <Building2 size={18} />
                <span className="font-medium text-sm">Organizations</span>
              </NavLink>
              <NavLink to="/super-admin/users" className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <Users size={18} />
                <span className="font-medium text-sm">Users</span>
              </NavLink>
              <NavLink to="/super-admin/subscriptions" className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <CreditCard size={18} />
                <span className="font-medium text-sm">Subscriptions</span>
              </NavLink>
            </div>
          </div>

          <div>
            <div className="mb-2 px-2 text-[11px] font-bold text-gray-500">Platform</div>
            <div className="space-y-1">
              <NavLink to="/super-admin/settings" className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <Settings size={18} />
                <span className="font-medium text-sm">Configuration</span>
              </NavLink>
              <NavLink to="/super-admin/feature-flags" className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <ToggleLeft size={18} />
                <span className="font-medium text-sm">Feature Flags</span>
              </NavLink>
              <NavLink to="/super-admin/broadcasts" className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <Radio size={18} />
                <span className="font-medium text-sm">Broadcasts</span>
              </NavLink>
            </div>
          </div>

          <div>
            <div className="mb-2 px-2 text-[11px] font-bold text-gray-500">Operations</div>
            <div className="space-y-1">
              <NavLink to="/super-admin/system-health" className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <Activity size={18} />
                <span className="font-medium text-sm">System Health</span>
              </NavLink>
              <NavLink to="/super-admin/system-logs" className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <FileText size={18} />
                <span className="font-medium text-sm">System Logs</span>
              </NavLink>
            </div>
          </div>

          <div>
            <div className="mb-2 px-2 text-[11px] font-bold text-gray-500">Security</div>
            <div className="space-y-1">
              <NavLink to="/super-admin/security" className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <Lock size={18} />
                <span className="font-medium text-sm">Security Center</span>
              </NavLink>
              <NavLink to="/super-admin/audit-log" className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <ShieldCheck size={18} />
                <span className="font-medium text-sm">Audit Log</span>
              </NavLink>
            </div>
          </div>

          <div>
            <div className="mb-2 px-2 text-[11px] font-bold text-gray-500">Data & Support</div>
            <div className="space-y-1">
              <NavLink to="/super-admin/data" className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <Database size={18} />
                <span className="font-medium text-sm">Data Management</span>
              </NavLink>
              <NavLink to="/super-admin/support" className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <LifeBuoy size={18} />
                <span className="font-medium text-sm">Support</span>
              </NavLink>
            </div>
          </div>

          <div>
            <div className="mb-2 px-2 text-[11px] font-bold text-gray-500">Internal</div>
            <div className="space-y-1">
              <NavLink to="/super-admin/internal" className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                <Code size={18} />
                <span className="font-medium text-sm">Tester Tools</span>
              </NavLink>
            </div>
          </div>

        </nav>

        <div className="p-4 border-t border-[#1a1f3c]">
          <NavLink
            to="/dashboard"
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <ArrowLeft size={20} />
            <span className="font-medium text-sm">Exit Control Center</span>
          </NavLink>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-full bg-gray-50 overflow-auto">
        <header className="h-16 flex items-center px-8 border-b border-gray-200 bg-white shadow-sm z-10">
          <h1 className="text-xl font-semibold text-gray-800">Super Admin Control Center</h1>
        </header>
        <div className="p-8 flex-1 max-w-7xl mx-auto w-full">
          <Suspense fallback={<div className="flex-1 min-h-[40vh] flex items-center justify-center" role="status" aria-label="Loading"><div className="w-6 h-6 rounded-full border-2 border-primary/20 border-t-primary animate-spin" /></div>}>
              <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
};
