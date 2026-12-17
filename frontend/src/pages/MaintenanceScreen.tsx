import React, { useEffect, useState } from 'react';
import { Settings, Clock } from 'lucide-react';
import { api } from '../lib/api';

export const MaintenanceScreen = () => {
  const [message, setMessage] = useState('System is undergoing maintenance. Please try again later.');

  useEffect(() => {
    const savedMessage = sessionStorage.getItem('maintenanceMessage');
    if (savedMessage) {
      setMessage(savedMessage);
    }
  }, []);

  const handleRetry = async () => {
    try {
      // Ping health endpoint to see if maintenance mode is over
      await api.get('/health');
      // If it doesn't throw 503, maintenance is over!
      window.location.href = '/dashboard';
    } catch (error: any) {
      if (error.response?.status === 503 && error.response?.data?.maintenance) {
        // Still in maintenance
        setMessage(error.response.data.message || 'System is still undergoing maintenance.');
      }
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
      <div className="bg-white p-8 rounded-2xl shadow-xl border border-gray-200 max-w-lg w-full text-center">
        <div className="flex justify-center mb-6 relative">
          <div className="w-24 h-24 bg-amber-100 rounded-full flex items-center justify-center">
            <Settings className="w-12 h-12 text-amber-600 animate-[spin_4s_linear_infinite]" />
          </div>
        </div>
        
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Under Maintenance</h1>
        <div className="w-16 h-1 bg-amber-500 mx-auto mb-6 rounded-full"></div>
        
        <p className="text-gray-600 mb-8 text-lg leading-relaxed">
          {message}
        </p>

        <div className="bg-gray-50 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-center gap-4 text-sm text-gray-500">
          <div className="flex items-center gap-2">
            <Clock size={16} />
            <span>We'll be back shortly</span>
          </div>
        </div>

        <button 
          onClick={handleRetry}
          className="mt-8 bg-indigo-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-indigo-700 transition-colors shadow-sm w-full sm:w-auto"
        >
          Check Status
        </button>
      </div>
    </div>
  );
};
