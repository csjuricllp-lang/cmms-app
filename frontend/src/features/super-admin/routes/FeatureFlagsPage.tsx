import React, { useState, useEffect } from 'react';
import { Search, Plus, X, ChevronDown, ChevronUp } from 'lucide-react';
import toast from 'react-hot-toast';
import { superAdminClient } from '../api/superAdminClient';

export const FeatureFlagsPage = () => {
  const [flags, setFlags] = useState<any[]>([]);
  const [expandedFlagId, setExpandedFlagId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadFlags = async () => {
    try {
      setLoading(true);
      const { data } = await superAdminClient.get('/feature-flags');
      setFlags(data);
    } catch (error) {
      toast.error('Failed to load feature flags');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFlags();
  }, []);

  const toggleFlag = async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === 'ON' ? 'OFF' : 'ON';
    
    // Optimistic update
    setFlags(flags.map(f => f.id === id ? { ...f, status: newStatus } : f));
    
    try {
      await superAdminClient.post(`/feature-flags/${id}/status`, { status: newStatus });
      toast.success(`Feature flag ${id} is now ${newStatus}`);
    } catch (error) {
      toast.error('Failed to update feature flag');
      // Revert on error
      setFlags(flags.map(f => f.id === id ? { ...f, status: currentStatus } : f));
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedFlagId(expandedFlagId === id ? null : id);
  };

  if (loading && flags.length === 0) {
    return <div className="p-8 text-center text-gray-500">Loading feature flags...</div>;
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Feature Flags</h2>
        <p className="text-sm text-gray-500 mt-1">Global management of beta features and experimental releases.</p>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr className="text-xs font-medium text-gray-500 uppercase tracking-wider">
              <th className="px-6 py-4">Feature Name & ID</th>
              <th className="px-6 py-4">Description</th>
              <th className="px-6 py-4 text-center">Global Status</th>
              <th className="px-6 py-4 text-center">Overrides</th>
              <th className="px-6 py-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {flags.map((flag) => (
              <React.Fragment key={flag.id}>
                <tr className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-semibold text-gray-900">{flag.name}</div>
                    <div className="text-xs text-gray-400 font-mono mt-0.5">{flag.id}</div>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">
                    {flag.description}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex justify-center">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        flag.status === 'ON' ? 'bg-green-100 text-green-800' :
                        flag.status === 'PARTIAL' ? 'bg-amber-100 text-amber-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        {flag.status}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <button
                      onClick={() => toggleExpand(flag.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
                    >
                      {flag.overrides} Overrides
                      {expandedFlagId === flag.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => toggleFlag(flag.id, flag.status)}
                      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:ring-offset-2 ${
                        flag.status === 'ON' ? 'bg-indigo-600' : 'bg-gray-200'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                          flag.status === 'ON' ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </td>
                </tr>
                {expandedFlagId === flag.id && (
                  <tr>
                    <td colSpan={5} className="px-6 py-6 bg-slate-50 border-b border-gray-100">
                      <OverrideScreen flag={flag} onClose={() => setExpandedFlagId(null)} onOverridesChanged={() => loadFlags()} />
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const OverrideScreen = ({ flag, onClose, onOverridesChanged }: { flag: any, onClose: () => void, onOverridesChanged: () => void }) => {
  const [search, setSearch] = useState('');
  const [overrides, setOverrides] = useState<any[]>([]);
  const [filteredOrgs, setFilteredOrgs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchOverrides = async () => {
      try {
        const { data } = await superAdminClient.get(`/feature-flags/${flag.id}/overrides`);
        setOverrides(data);
      } catch (error) {
        toast.error('Failed to load overrides');
      } finally {
        setLoading(false);
      }
    };
    fetchOverrides();
  }, [flag.id]);

  useEffect(() => {
    const searchOrgs = async () => {
      if (!search.trim()) {
        setFilteredOrgs([]);
        return;
      }
      try {
        // Wait, organizations endpoint might not have /system prefix in backend... let's check organizations controller
        const { data } = await superAdminClient.get('/organizations', {
          params: { search, limit: 10 }
        });
        const results = data.data || data.items || data;
        setFilteredOrgs(results.filter((o: any) => !overrides.find(ov => ov.id === o.id)));
      } catch (error) {
        // Ignore search errors
      }
    };
    
    const timer = setTimeout(searchOrgs, 300);
    return () => clearTimeout(timer);
  }, [search, overrides]);

  const addOverride = async (org: any) => {
    try {
      await superAdminClient.post(`/feature-flags/${flag.id}/overrides`, {
        organizationId: org.id
      });
      setOverrides([...overrides, org]);
      toast.success(`${org.name} granted access to ${flag.name}`);
      onOverridesChanged();
    } catch (error) {
      toast.error('Failed to add override');
    }
  };

  const removeOverride = async (id: string) => {
    try {
      await superAdminClient.delete(`/feature-flags/${flag.id}/overrides/${id}`);
      setOverrides(overrides.filter(o => o.id !== id));
      toast.success('Override removed');
      onOverridesChanged();
    } catch (error) {
      toast.error('Failed to remove override');
    }
  };

  return (
    <div className="max-w-2xl mx-auto bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h4 className="font-semibold text-gray-900">Per-Customer Overrides: {flag.name}</h4>
          <p className="text-xs text-gray-500 mt-0.5">Explicitly toggle this feature for specific organizations.</p>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
          <X size={20} />
        </button>
      </div>

      <div className="flex gap-6">
        <div className="flex-1 space-y-3 border-r border-gray-100 pr-6">
          <h5 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Add Override</h5>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="text-gray-400" size={16} />
            </div>
            <input
              type="text"
              placeholder="Search organizations..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
            />
          </div>
          {search && (
            <div className="border border-gray-200 rounded-md max-h-40 overflow-y-auto">
              {filteredOrgs.map(org => (
                <button
                  key={org.id}
                  onClick={() => addOverride(org)}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 border-b border-gray-100 last:border-0 flex justify-between items-center group"
                >
                  <span className="font-medium text-gray-700 group-hover:text-indigo-600">{org.name}</span>
                  <Plus size={16} className="text-gray-400 group-hover:text-indigo-600" />
                </button>
              ))}
              {filteredOrgs.length === 0 && (
                <div className="px-3 py-2 text-sm text-gray-500 italic">No matching organizations</div>
              )}
            </div>
          )}
        </div>

        <div className="flex-1 space-y-3">
          <h5 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Active Overrides ({overrides.length})</h5>
          <div className="space-y-2">
            {overrides.map(org => (
              <div key={org.id} className="flex justify-between items-center p-2 bg-gray-50 border border-gray-200 rounded-md">
                <span className="text-sm font-medium text-gray-800">{org.name}</span>
                <button
                  onClick={() => removeOverride(org.id)}
                  className="text-red-500 hover:text-red-700 text-xs font-medium"
                >
                  Remove
                </button>
              </div>
            ))}
            {overrides.length === 0 && (
              <p className="text-sm text-gray-500 italic">No active overrides.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
