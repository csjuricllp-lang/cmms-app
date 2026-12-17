import React, { useEffect, useState } from 'react';
import { Megaphone, X } from 'lucide-react';
import { api } from '../../lib/api';

export const GlobalBanner = () => {
  const [broadcasts, setBroadcasts] = useState<any[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  useEffect(() => {
    // We store dismissed broadcast IDs in sessionStorage so they don't reappear on every navigation,
    // but they will reappear on a fresh session if still active.
    const saved = sessionStorage.getItem('dismissed_broadcasts');
    if (saved) {
      setDismissed(new Set(JSON.parse(saved)));
    }

    const fetchBroadcasts = async () => {
      try {
        const { data } = await api.get('/system/broadcasts/active');
        setBroadcasts(data || []);
      } catch (error) {
        // Silently fail if endpoint is not available or user is offline
      }
    };
    
    fetchBroadcasts();
    // Poll for new broadcasts every 5 minutes
    const interval = setInterval(fetchBroadcasts, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const handleDismiss = (id: string) => {
    const newDismissed = new Set(dismissed);
    newDismissed.add(id);
    setDismissed(newDismissed);
    sessionStorage.setItem('dismissed_broadcasts', JSON.stringify(Array.from(newDismissed)));
  };

  const activeBroadcasts = broadcasts.filter(b => !dismissed.has(b.id));

  if (activeBroadcasts.length === 0) return null;

  return (
    <div className="flex flex-col w-full z-[200]">
      {activeBroadcasts.map((b) => (
        <div 
          key={b.id} 
          className={`flex items-center justify-between px-4 py-2 sm:px-6 lg:px-8 text-sm font-medium ${
            b.type === 'critical' ? 'bg-red-600 text-white' :
            b.type === 'warning' ? 'bg-amber-500 text-white' :
            'bg-indigo-600 text-white'
          }`}
        >
          <div className="flex items-center gap-3 w-full">
            <Megaphone size={16} className="shrink-0" />
            <span className="flex-1 text-center md:text-left">{b.message}</span>
            <button 
              onClick={() => handleDismiss(b.id)}
              className="p-1 hover:bg-black/10 rounded-md transition-colors shrink-0 focus:outline-none"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
