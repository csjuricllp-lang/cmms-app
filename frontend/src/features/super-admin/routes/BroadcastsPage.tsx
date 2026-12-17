import React, { useEffect, useState } from 'react';
import { superAdminClient } from '../api/superAdminClient';
import toast from 'react-hot-toast';
import { Megaphone, Plus, Trash2, Edit3, CheckCircle, XCircle, Clock } from 'lucide-react';

export const BroadcastsPage = () => {
  const [broadcasts, setBroadcasts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({ message: '', type: 'info', isActive: true });
  const [saving, setSaving] = useState(false);

  const fetchBroadcasts = async () => {
    try {
      setLoading(true);
      const { data } = await superAdminClient.get('/broadcasts');
      setBroadcasts(data);
    } catch (error) {
      toast.error('Failed to load broadcasts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBroadcasts();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await superAdminClient.post('/broadcasts', formData);
      toast.success('Broadcast created successfully');
      setShowModal(false);
      setFormData({ message: '', type: 'info', isActive: true });
      fetchBroadcasts();
    } catch (error) {
      toast.error('Failed to create broadcast');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (id: string, currentStatus: boolean) => {
    try {
      await superAdminClient.patch(`/broadcasts/${id}`, { isActive: !currentStatus });
      toast.success(currentStatus ? 'Broadcast deactivated' : 'Broadcast activated');
      fetchBroadcasts();
    } catch (error) {
      toast.error('Failed to update broadcast status');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this broadcast?')) return;
    try {
      await superAdminClient.delete(`/broadcasts/${id}`);
      toast.success('Broadcast deleted');
      fetchBroadcasts();
    } catch (error) {
      toast.error('Failed to delete broadcast');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Global Broadcasts</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage system-wide maintenance banners and announcements for all tenants.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors"
        >
          <Plus size={16} /> New Broadcast
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-gray-500 animate-pulse">Loading broadcasts...</div>
        ) : broadcasts.length === 0 ? (
          <div className="p-12 text-center">
            <Megaphone className="mx-auto h-12 w-12 text-gray-400 mb-4" />
            <h3 className="text-lg font-medium text-gray-900">No broadcasts found</h3>
            <p className="text-gray-500 mt-2">Create a broadcast to announce maintenance or updates to all users.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {broadcasts.map((b) => (
              <div key={b.id} className="p-6 flex items-start gap-4 hover:bg-gray-50 transition-colors">
                <div className={`mt-1 shrink-0 p-2 rounded-lg ${
                  b.type === 'critical' ? 'bg-red-100 text-red-600' :
                  b.type === 'warning' ? 'bg-amber-100 text-amber-600' :
                  'bg-blue-100 text-blue-600'
                }`}>
                  <Megaphone size={20} />
                </div>
                
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-start gap-4">
                    <div>
                      <p className="text-sm font-medium text-gray-900 line-clamp-2">{b.message}</p>
                      <div className="mt-1 flex items-center gap-4 text-xs text-gray-500">
                        <span className="flex items-center gap-1">
                          <Clock size={12} /> {new Date(b.createdAt).toLocaleDateString()}
                        </span>
                        <span className="uppercase font-medium tracking-wider">{b.type}</span>
                        <span className={`flex items-center gap-1 font-medium ${b.isActive ? 'text-emerald-600' : 'text-gray-500'}`}>
                          {b.isActive ? <CheckCircle size={12} /> : <XCircle size={12} />}
                          {b.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => toggleStatus(b.id, b.isActive)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                          b.isActive 
                            ? 'border-gray-200 text-gray-600 hover:bg-gray-100'
                            : 'border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                        }`}
                      >
                        {b.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        onClick={() => handleDelete(b.id)}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <>
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div 
               
               
              
              className="absolute inset-0 bg-gray-900/50 backdrop-blur-sm" 
              onClick={() => setShowModal(false)}
            />
            
            <div 
              
              
              
              className="relative bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
                <h3 className="text-lg font-semibold text-gray-900">Create System Broadcast</h3>
                <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600">
                  <XCircle size={20} />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto">
                <form id="broadcast-form" onSubmit={handleSave} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Message</label>
                    <textarea 
                      required
                      rows={3}
                      value={formData.message}
                      onChange={(e) => setFormData({...formData, message: e.target.value})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg sm:text-sm resize-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" 
                      placeholder="e.g., Scheduled maintenance window on Saturday 2 AM UTC."
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Severity / Type</label>
                    <select 
                      value={formData.type}
                      onChange={(e) => setFormData({...formData, type: e.target.value})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg sm:text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                    >
                      <option value="info">Info (Blue)</option>
                      <option value="warning">Warning (Amber)</option>
                      <option value="critical">Critical (Red)</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <input 
                      type="checkbox" 
                      id="isActive"
                      checked={formData.isActive}
                      onChange={(e) => setFormData({...formData, isActive: e.target.checked})}
                      className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <label htmlFor="isActive" className="text-sm text-gray-700">Activate immediately</label>
                  </div>
                </form>
              </div>

              <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3 shrink-0">
                <button 
                  type="button" 
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  form="broadcast-form"
                  disabled={saving || !formData.message.trim()}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                >
                  {saving ? 'Creating...' : 'Create Broadcast'}
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    </div>
  );
};
