import { useState } from 'react';
import { UserCog, LogOut } from 'lucide-react';
import { endImpersonation, impersonationLabel, isImpersonating } from '../features/super-admin/impersonation';

export const ImpersonationBanner = () => {
  const [leaving, setLeaving] = useState(false);

  if (!isImpersonating()) return null;
  const label = impersonationLabel();

  return (
    <div className="bg-amber-500 text-white px-4 py-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 z-[9999] relative shadow-md w-full text-sm">
      <div className="flex items-center gap-2 font-medium min-w-0">
        <UserCog size={16} className="shrink-0" />
        <span className="truncate">
          Viewing {label || 'a company'} as a platform admin. Everything you do is logged.
        </span>
      </div>
      <button
        onClick={() => {
          setLeaving(true);
          void endImpersonation();
        }}
        disabled={leaving}
        className="flex items-center gap-2 bg-amber-600 hover:bg-amber-700 px-3 py-1 rounded-lg text-sm transition-colors shadow-sm font-medium disabled:opacity-60"
      >
        <LogOut size={14} />
        {leaving ? 'Leaving…' : 'Exit'}
      </button>
    </div>
  );
};
