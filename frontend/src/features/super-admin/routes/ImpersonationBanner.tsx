import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, LogOut } from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';

export const ImpersonationBanner = () => {
  const navigate = useNavigate();
  const [impersonationToken, setImpersonationToken] = useState<string | null>(localStorage.getItem('impersonationToken'));
  const [orgName, setOrgName] = useState<string | null>(localStorage.getItem('impersonationOrg'));
  const [reason, setReason] = useState<string | null>(localStorage.getItem('impersonationReason'));
  const [sessionStartTime, setSessionStartTime] = useState<string | null>(localStorage.getItem('impersonationStartTime'));

  useEffect(() => {
    const interval = setInterval(() => {
      const token = localStorage.getItem('impersonationToken');
      if (token !== impersonationToken) {
        setImpersonationToken(token);
        setOrgName(localStorage.getItem('impersonationOrg'));
        setReason(localStorage.getItem('impersonationReason'));
        setSessionStartTime(localStorage.getItem('impersonationStartTime'));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [impersonationToken]);

  const endSession = async () => {
    // End session in the backend if there is an endpoint, or just clear local data
    localStorage.removeItem('impersonationToken');
    localStorage.removeItem('impersonationOrg');
    localStorage.removeItem('impersonationReason');
    localStorage.removeItem('impersonationStartTime');
    setImpersonationToken(null);
    window.location.href = '/super-admin/organizations'; // Full reload to clear auth state context
  };

  if (!impersonationToken) return null;

  return (
    <div className="fixed top-0 left-0 w-full z-[100] bg-indigo-600/95 backdrop-blur-md text-white px-6 py-3 flex items-center justify-between shadow-md">
      <div className="flex items-center gap-4">
        <ShieldAlert size={20} className="animate-pulse shrink-0 text-white" />
        <div className="flex flex-col">
          <span className="font-bold text-sm leading-tight">
            Viewing as Customer at {orgName || 'Unknown Organization'} — session started {sessionStartTime ? new Date(sessionStartTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'just now'}
          </span>
          <span className="text-xs opacity-90 leading-tight">
            Reason: {reason || 'No reason provided'} • All actions are permanently logged
          </span>
        </div>
      </div>
      <button 
        onClick={endSession}
        className="flex items-center gap-2 bg-white text-indigo-900 hover:bg-gray-100 px-4 py-2 rounded-lg text-sm font-bold shadow-sm transition-colors whitespace-nowrap"
      >
        <LogOut size={16} />
        End Session
      </button>
    </div>
  );
};
