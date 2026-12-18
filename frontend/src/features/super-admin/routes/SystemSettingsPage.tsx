import React, { useEffect, useState } from 'react';
import { superAdminClient } from '../api/superAdminClient';
import { Settings, Save, AlertTriangle } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { errorMessage } from '../format';

export const SystemSettingsPage = () => {
  const [settings, setSettings] = useState({
    maintenanceMode: false,
    maintenanceMessage: '',
    allowPublicRegistration: true,
    enforceSubscriptionBilling: false,
    maxUploadSizeMb: 50,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMaintenance, setSavedMaintenance] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const { data } = await superAdminClient.get('/settings');
        setSavedMaintenance(!!data.maintenanceMode);
        setSettings({
          maintenanceMode: !!data.maintenanceMode,
          maintenanceMessage: data.maintenanceMessage || '',
          allowPublicRegistration: data.allowPublicRegistration ?? true,
          enforceSubscriptionBilling: !!data.enforceSubscriptionBilling,
          maxUploadSizeMb: data.maxUploadSizeMb ?? 50,
        });
      } catch (error) {
        toast.error(errorMessage(error, 'Could not load settings'));
      } finally {
        setLoading(false);
      }
    };
    fetchSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (settings.maintenanceMode && !savedMaintenance && !window.confirm('Turn on maintenance mode? Every company is blocked from the app until you turn it off. Platform admins can still sign in.')) return;
    setSaving(true);
    try {
      // Send only the editable fields; the server rejects anything else.
      await superAdminClient.patch('/settings', settings);
      setSavedMaintenance(settings.maintenanceMode);
      toast.success('Settings saved. Changes reach every server within a minute.');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not save settings'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 text-sm text-gray-500">Loading settings…</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            <Settings className="h-5 w-5 text-indigo-600" />
            Platform settings
          </h2>
          <p className="text-gray-500 mt-1 text-sm">These apply to every company on the platform.</p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-medium flex items-center gap-2 hover:bg-indigo-700 disabled:opacity-50"
        >
          <Save size={18} />
          {saving ? 'Saving…' : 'Save settings'}
        </button>
      </div>

      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-6">
        
        <div>
          <h3 className="text-base font-semibold border-b pb-2 mb-4">Sign-ups and access</h3>
          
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
                <div className="font-medium text-gray-900">Allow new company sign-ups</div>
                <div className="text-sm text-gray-500">When off, the sign-up page refuses new companies. Invitations into existing companies still work.</div>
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
                <div className="font-medium text-gray-900">Block companies whose access has ended</div>
                <div className="text-sm text-gray-500">When on, people in a company past its "Access until" date (set on the company's Overview tab) cannot sign in. When off, the date is shown but not enforced.</div>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Largest file upload (MB)</label>
              <input
                type="number"
                min={1}
                max={500}
                value={settings.maxUploadSizeMb}
                onChange={(e) => setSettings({ ...settings, maxUploadSizeMb: parseInt(e.target.value) || 0 })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
              />
              <p className="text-xs text-gray-500 mt-1">Between 1 and 500. Larger uploads are refused.</p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t">
          <h3 className="text-base font-semibold flex items-center gap-2 mb-2">
            <AlertTriangle className="text-amber-500 h-5 w-5" />
            Maintenance mode
          </h3>
          <p className="text-sm text-gray-500 mb-4">
            While on, everyone except platform admins sees a maintenance screen instead of the app.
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
                {settings.maintenanceMode ? 'On' : 'Off'}
              </div>
            </label>
          </div>

          {settings.maintenanceMode && (
            <div  >
              <label className="block text-sm font-medium text-gray-700 mb-1">Message people will see</label>
              <textarea
                value={settings.maintenanceMessage}
                onChange={(e) => setSettings({ ...settings, maintenanceMessage: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                rows={3}
                maxLength={500}
                placeholder="We are updating the app and will be back shortly."
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
