import React, { useEffect, useState } from 'react';
import { Database, HardDrive, Trash2, CloudUpload, ShieldAlert } from 'lucide-react';
import { superAdminClient } from '../api/superAdminClient';
import toast from 'react-hot-toast';

export const DataManagementPage = () => {
  const [metrics, setMetrics] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    try {
      setLoading(true);
      const res = await superAdminClient.get('/data/metrics');
      setMetrics(res.data);
    } catch (err) {
      toast.error('Failed to load data metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleGarbageCollection = async () => {
    if (!window.confirm('WARNING: This will permanently delete soft-deleted records older than 30 days. This action is irreversible. Proceed?')) return;
    
    try {
      const res = await superAdminClient.post('/data/garbage-collect');
      toast.success(`Garbage collection complete. ${res.data.purgedCount} records purged.`);
    } catch (err) {
      toast.error('Garbage collection failed');
    }
  };



  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Database className="h-6 w-6 text-indigo-600" />
            Data Management
          </h2>
          <p className="text-gray-500 mt-1 text-sm">Tenant storage metrics, garbage collection, and database maintenance.</p>
        </div>
        <button onClick={fetchData} className="px-4 py-2 bg-white border border-gray-300 text-sm font-medium rounded-lg shadow-sm hover:bg-gray-50">
          Refresh Metrics
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Actions Panel */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-gray-200 bg-gray-50">
              <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <Trash2 size={18} className="text-red-500" />
                Garbage Collection
              </h3>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-gray-600">
                Permanently purges records that have been soft-deleted for more than 30 days. Use this to reclaim database storage and improve query performance.
              </p>
              <button
                onClick={handleGarbageCollection}
                className="w-full flex justify-center items-center gap-2 px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700"
              >
                <Trash2 size={16} /> Run Garbage Collection
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-gray-200 bg-gray-50">
              <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <Database size={18} className="text-indigo-500" />
                Database Backups
              </h3>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-gray-600">
                Database backups are managed by Supabase. Open the Supabase dashboard &gt; Database &gt; Backups to view or restore backups.
              </p>
            </div>
          </div>
        </div>

        {/* Storage Metrics Table */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col">
          <div className="p-5 border-b border-gray-200 flex justify-between items-center bg-gray-50 rounded-t-xl">
            <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <HardDrive size={18} className="text-gray-500" />
              Tenant Storage Consumption
            </h3>
          </div>
          <div className="p-0 flex-1 overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-gray-500">Loading metrics...</div>
            ) : metrics.length === 0 ? (
              <div className="p-8 text-center text-gray-500 italic">No organizations found.</div>
            ) : (
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Organization</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Users</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Assets</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Work Orders</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Est. DB Size</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {metrics.map((org) => (
                    <tr key={org.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{org.name}</div>
                        <div className="text-xs text-gray-500">{org.id}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm text-gray-500">
                        {org.userCount.toLocaleString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm text-gray-500">
                        {org.assetCount.toLocaleString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm text-gray-500">
                        {org.workOrderCount.toLocaleString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800">
                          ~{org.estimatedSizeMb} MB
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
