import React, { useEffect, useState } from 'react';
import { superAdminClient } from '../api/superAdminClient';
import { Settings, Save, AlertTriangle } from 'lucide-react';
import { toast } from 'react-hot-toast';

export const SystemSettingsPage = () => {
  const [settings, setSettings] = useState({
    maintenanceMode: false,
    maintenanceMessage: '',
    allowPublicRegistration: true,
    enforceSubscriptionBilling: true,
    maxUploadSizeMb: 50,
    sessionTimeoutHours: 24,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const { data } = await superAdminClient.get('/settings');
        setSettings({
          ...data,
          allowPublicRegistration: data.allowPublicRegistration ?? true,
          enforceSubscriptionBilling: data.enforceSubscriptionBilling ?? true
        });
      } catch (error) {
        console.error('Error fetching system settings:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await superAdminClient.patch('/settings', settings);
      toast.success('System configuration updated successfully');
    } catch (error) {
      toast.error('Failed to update system configuration');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8">Loading configuration...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Settings className="h-6 w-6 text-indigo-600" />
            System Configuration
          </h2>
          <p className="text-gray-500 mt-1 text-sm">Manage global settings for the entire SaaS platform.</p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-medium flex items-center gap-2 hover:bg-indigo-700 disabled:opacity-50"
        >
          <Save size={18} />
          {saving ? 'Saving...' : 'Save Configuration'}
        </button>
      </div>

      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-6">
        
        <div>
          <h3 className="text-lg font-semibold border-b pb-2 mb-4">Security & Access</h3>
          
          <div className="flex flex-col gap-6 mb-6">
            <label className="flex items-center cursor-pointer">
              <div className="relative">
                <input 
                  type="checkbox" 
                  className="sr-only" 
                  checked={settings.allowPublicRegistration}
                  onChange={(e) => setSettings({ ...settings, allowPublicRegistration: e.target.checked })}
                />
                <div className={`block w-14 h-8 rounded-full transition-colors ${settings.allowPublicRegistration ? 'bg-indigo-600' : 'bg-gray-300'}`}></div>
                <div className={`dot absolute left-1 top-1 bg-white w-6 h-6 rounded-full transition-transform ${settings.allowPublicRegistration ? 'transform translate-x-6' : ''}`}></div>
              </div>
              <div className="ml-3">
                <div className="font-medium text-gray-900">Allow Public Registration</div>
                <div className="text-sm text-gray-500">If disabled, new tenants can only be created via Super Admin invite.</div>
              </div>
            </label>

            <label className="flex items-center cursor-pointer">
              <div className="relative">
                <input 
                  type="checkbox" 
                  className="sr-only" 
                  checked={settings.enforceSubscriptionBilling}
                  onChange={(e) => setSettings({ ...settings, enforceSubscriptionBilling: e.target.checked })}
                />
                <div className={`block w-14 h-8 rounded-full transition-colors ${settings.enforceSubscriptionBilling ? 'bg-indigo-600' : 'bg-gray-300'}`}></div>
                <div className={`dot absolute left-1 top-1 bg-white w-6 h-6 rounded-full transition-transform ${settings.enforceSubscriptionBilling ? 'transform translate-x-6' : ''}`}></div>
              </div>
              <div className="ml-3">
                <div className="font-medium text-gray-900">Enforce Subscription Billing</div>
                <div className="text-sm text-gray-500">If disabled, new signups receive free Enterprise plans and expired subscriptions are not blocked.</div>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Session Timeout (Hours)</label>
              <input
                type="number"
                value={settings.sessionTimeoutHours}
                onChange={(e) => setSettings({ ...settings, sessionTimeoutHours: parseInt(e.target.value) || 0 })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
              />
              <p className="text-xs text-gray-500 mt-1">Global maximum session duration before requiring re-authentication.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Max Upload Size (MB)</label>
              <input
                type="number"
                value={settings.maxUploadSizeMb}
                onChange={(e) => setSettings({ ...settings, maxUploadSizeMb: parseInt(e.target.value) || 0 })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
              />
              <p className="text-xs text-gray-500 mt-1">Platform-wide ceiling for file attachments.</p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t">
          <h3 className="text-lg font-semibold flex items-center gap-2 mb-4">
            <AlertTriangle className="text-amber-500 h-5 w-5" />
            Maintenance Mode
          </h3>
          <p className="text-sm text-gray-500 mb-4">
            Enabling maintenance mode will block all non-Super Admin API requests across the platform.
          </p>
          
          <div className="flex items-center gap-4 mb-4">
            <label className="flex items-center cursor-pointer">
              <div className="relative">
                <input 
                  type="checkbox" 
                  className="sr-only" 
                  checked={settings.maintenanceMode}
                  onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
                />
                <div className={`block w-14 h-8 rounded-full transition-colors ${settings.maintenanceMode ? 'bg-amber-500' : 'bg-gray-300'}`}></div>
                <div className={`dot absolute left-1 top-1 bg-white w-6 h-6 rounded-full transition-transform ${settings.maintenanceMode ? 'transform translate-x-6' : ''}`}></div>
              </div>
              <div className="ml-3 font-medium text-gray-900">
                {settings.maintenanceMode ? 'Maintenance Mode ACTIVE' : 'Maintenance Mode Off'}
              </div>
            </label>
          </div>

          {settings.maintenanceMode && (
            <div  >
              <label className="block text-sm font-medium text-gray-700 mb-1">Maintenance Message (Shown to users)</label>
              <textarea
                value={settings.maintenanceMessage}
                onChange={(e) => setSettings({ ...settings, maintenanceMessage: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                rows={3}
                placeholder="The system is undergoing maintenance..."
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
