import React from 'react';
import { UserCog, LogOut } from 'lucide-react';

export const ImpersonationBanner = () => {
  const superAdminToken = localStorage.getItem('superAdminToken');

  if (!superAdminToken) return null;

  const handleExit = async () => {
    try {
      // Restore Super Admin token
      localStorage.setItem('token', superAdminToken);
      localStorage.removeItem('superAdminToken');
      
      // Reload back to super-admin dashboard
      window.location.href = '/super-admin/organizations';
    } catch (error) {
      console.error('Failed to exit impersonation');
      // Force exit anyway to prevent getting stuck
      localStorage.setItem('token', superAdminToken);
      localStorage.removeItem('superAdminToken');
      window.location.href = '/super-admin/organizations';
    }
  };

  return (
    <div className="bg-amber-500 text-white px-4 py-2 flex items-center justify-center gap-4 z-[9999] relative shadow-md w-full">
      <div className="flex items-center gap-2 font-medium">
        <UserCog size={18} />
        <span>You are currently impersonating a tenant. All actions are logged.</span>
      </div>
      <button 
        onClick={handleExit}
        className="flex items-center gap-2 bg-amber-600 hover:bg-amber-700 px-3 py-1 rounded text-sm transition-colors shadow-sm font-semibold"
      >
        <LogOut size={14} />
        Exit Impersonation
      </button>
    </div>
  );
};
