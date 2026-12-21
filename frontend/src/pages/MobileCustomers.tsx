import { customerCurrencyCode, formatCurrency } from '../lib/currency';
import { useState, useEffect } from 'react';
import { Search, MapPin, Mail, Phone, Users, Plus, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '../lib/utils';

interface MobileCustomersProps {
  customers: any[];
  isLoading: boolean;
  onSelectCustomer: (customer: any) => void;
  onOpenCreateModal: () => void;
}

export const MobileCustomers = ({
  customers,
  isLoading,
  onSelectCustomer,
  onOpenCreateModal
}: MobileCustomersProps) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeType, setActiveType] = useState<'ALL' | 'INTERNAL' | 'EXTERNAL'>('ALL');

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const filteredCustomers = customers.filter((cust) => {
    // Search filter
    const matchesSearch = !debouncedSearch || 
      (cust.name || '').toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      (cust.email || '').toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      (cust.address || '').toLowerCase().includes(debouncedSearch.toLowerCase());

    // Type filter
    if (activeType === 'ALL') return matchesSearch;
    const typeLower = (cust.type || '').toLowerCase();
    return matchesSearch && typeLower === activeType.toLowerCase();
  });

  const getInitials = (name: string) => {
    if (!name) return 'CS';
    const parts = name.split(' ');
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const avatarColors = [
    'bg-primary/10 text-primary/90 border-primary/10',
    'bg-emerald-50 text-emerald-700 border-emerald-100',
    'bg-blue-50 text-primary/90 border-blue-100',
    'bg-amber-50 text-amber-700 border-amber-100',
    'bg-rose-50 text-rose-700 border-rose-100',
    'bg-primary/10 text-primary/90 border-purple-100'
  ];

  const getAvatarColor = (id: string) => {
    const charCodeSum = (id || '').split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
    return avatarColors[charCodeSum % avatarColors.length];
  };

  return (
    <div className="flex flex-col h-full bg-background font-outfit select-none relative pb-20">
      {/* Header Bar */}
      <div className="bg-card px-4 py-4 border-b border-slate-100 sticky top-0 z-30 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/10 flex items-center justify-center text-primary">
              <Users className="w-4 h-4" />
            </div>
            <h1 className="text-[17px] font-semibold text-foreground tracking-tight">Customers</h1>
          </div>
        </div>

        {/* Search */}
        <div className="relative group">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 focus-within:text-primary transition-colors" />
          <input
            type="text"
            placeholder="Search customer name, email, address..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-11 pl-10 pr-4 bg-transparent border border-transparent rounded-xl text-[14px] font-semibold text-foreground outline-none focus:bg-card focus:border-primary/80/30 focus:ring-4 focus:ring-primary/5 transition-all placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="px-4 py-3 flex gap-2 overflow-x-auto scrollbar-none sticky top-[125px] z-20 bg-background border-b border-slate-100/50">
        {[
          { id: 'ALL', label: 'All Customers' },
          { id: 'INTERNAL', label: 'Internal' },
          { id: 'EXTERNAL', label: 'External' }
        ].map((tab) => {
          const isSelected = activeType === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveType(tab.id as any)}
              className={cn(
                "h-8 px-4 rounded-full text-[12px] font-bold transition-all whitespace-nowrap active:scale-95 shadow-sm",
                isSelected
                  ? "bg-primary text-white shadow-primary/20"
                  : "bg-card border border-border text-muted-foreground hover:bg-transparent"
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content Area */}
      <div className="flex-1 px-4 py-3 overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="bg-card rounded-3xl border border-border p-12 text-center my-6 space-y-4">
            <div className="w-12 h-12 bg-transparent rounded-2xl border border-slate-100 flex items-center justify-center text-slate-300 mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-[14px] font-semibold text-foreground/90">No Customers Found</p>
              <p className="text-[11px] text-slate-400 font-medium">Try broadening your search or clear active filters.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredCustomers.map((cust) => {
              const avatarColor = getAvatarColor(cust.id);
              const totalRate = cust.hourlyRate ? formatCurrency(cust.hourlyRate, customerCurrencyCode(cust.currency)) : 'N/A';

              return (
                <motion.div
                  key={cust.id}
                  layout
                  onClick={() => onSelectCustomer(cust)}
                  className="bg-card border border-slate-200/80 rounded-2xl p-4 flex gap-4 items-start shadow-sm active:bg-transparent/50 active:scale-[0.99] transition-all cursor-pointer font-sans"
                >
                  {/* Initials Avatar */}
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center font-bold text-[15px] border ${avatarColor} shrink-0 shadow-inner`}>
                    {getInitials(cust.name)}
                  </div>

                  {/* Body details */}
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[14px] font-semibold text-foreground leading-tight truncate">
                          {cust.name}
                        </h3>
                        {cust.type && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-primary/10 text-primary/90 border border-primary/10 shrink-0">
                          {cust.type}
                        </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1 text-[12px] font-medium text-muted-foreground">
                      {cust.address && (
                        <p className="flex items-start gap-2 leading-relaxed">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span className="truncate">{cust.address}</span>
                        </p>
                      )}
                      {cust.email && (
                        <p className="flex items-center gap-2">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{cust.email}</span>
                        </p>
                      )}
                      {cust.phone && (
                        <p className="flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{cust.phone}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Pricing Rate Indicator */}
                  <div className="flex flex-col items-end justify-center shrink-0">
                    <span className="text-sm font-semibold text-slate-800 tracking-tight leading-none">
                      {totalRate}
                    </span>
                    <span className="text-[11px] font-bold text-slate-400 mt-1">Rate</span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Floating Action Button */}
      <button
        onClick={onOpenCreateModal}
        className="fixed right-6 bottom-20 z-40 w-12 h-12 bg-primary hover:bg-primary/90 text-white rounded-full flex items-center justify-center shadow-lg shadow-primary/20 transition-transform active:scale-90"
        title="Add Customer"
      >
        <Plus className="w-6 h-6" />
      </button>
    </div>
  );
};
