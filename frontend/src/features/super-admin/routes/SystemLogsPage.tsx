import React, { useEffect, useState, useRef } from 'react';
import { FileText, AlertCircle, Info, AlertTriangle, Pause, Play } from 'lucide-react';
import { fetchEventSource } from '@microsoft/fetch-event-source';
import { superAdminClient } from '../api/superAdminClient';

interface LogEntry {
  level: string;
  message: string;
  context?: string;
  timestamp: string;
}

export const SystemLogsPage = () => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [filter, setFilter] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const logsEndRef = useRef<HTMLDivElement>(null);
  const logsContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll when new logs arrive, unless paused
  useEffect(() => {
    if (!isPaused && logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, isPaused]);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const { data } = await superAdminClient.get('/logs/history');
        setLogs(data);
      } catch (err) {
        console.error('Failed to fetch log history', err);
      }
    };

    fetchHistory();

    const token = localStorage.getItem('token');
    
    // Connect to SSE stream
    const ctrl = new AbortController();

    const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

    fetchEventSource(`${API_URL}/system/logs/stream`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal: ctrl.signal,
      onmessage(ev) {
        if (!ev.data) return; // Skip empty keep-alive pings
        try {
          const entry: LogEntry = JSON.parse(ev.data);
          setLogs((prev) => {
            const newLogs = [...prev, entry];
            // Keep only last 1000 in memory on frontend
            if (newLogs.length > 1000) {
              return newLogs.slice(newLogs.length - 1000);
            }
            return newLogs;
          });
        } catch (e) {
          console.warn('Failed to parse SSE message:', ev.data);
        }
      },
      onerror(err: any) {
        console.error('SSE Error:', err);
        // If it's a known auth/not-found error, abort. Otherwise allow auto-retry.
        if (err && (err.status === 401 || err.status === 403 || err.status === 404)) {
          ctrl.abort();
          throw err;
        }
      }
    });

    return () => {
      ctrl.abort();
    };
  }, []);

  const getLogColor = (level: string) => {
    switch (level) {
      case 'ERROR': return 'text-red-400';
      case 'WARN': return 'text-amber-400';
      case 'DEBUG': return 'text-purple-400';
      case 'VERBOSE': return 'text-blue-400';
      default: return 'text-gray-300';
    }
  };

  const filteredLogs = filter ? logs.filter(l => l.level === filter) : logs;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <FileText className="h-6 w-6 text-indigo-600" />
            System Logs
          </h2>
          <p className="text-gray-500 mt-1 text-sm">Real-time application server logs, warnings, and errors.</p>
        </div>
        
        <button
          onClick={() => setIsPaused(!isPaused)}
          className={`px-4 py-2 text-sm font-medium rounded-lg flex items-center gap-2 transition-colors ${
            isPaused ? 'bg-amber-100 text-amber-700 hover:bg-amber-200' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          {isPaused ? <Play size={16} /> : <Pause size={16} />}
          {isPaused ? 'Resume Tailing' : 'Pause Tailing'}
        </button>
      </div>

      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col h-[700px]">
        <div className="flex items-center gap-4 mb-4 pb-4 border-b">
          <button 
            onClick={() => setFilter(filter === 'INFO' ? null : 'INFO')}
            className={`px-3 py-1.5 text-sm font-medium rounded-lg flex items-center gap-2 transition-colors ${
              filter === 'INFO' ? 'bg-gray-200 text-gray-900 ring-2 ring-gray-400' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            <Info size={16} /> INFO
          </button>
          <button 
            onClick={() => setFilter(filter === 'WARN' ? null : 'WARN')}
            className={`px-3 py-1.5 text-sm font-medium rounded-lg flex items-center gap-2 transition-colors ${
              filter === 'WARN' ? 'bg-amber-200 text-amber-900 ring-2 ring-amber-400' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
            }`}
          >
            <AlertTriangle size={16} /> WARN
          </button>
          <button 
            onClick={() => setFilter(filter === 'ERROR' ? null : 'ERROR')}
            className={`px-3 py-1.5 text-sm font-medium rounded-lg flex items-center gap-2 transition-colors ${
              filter === 'ERROR' ? 'bg-red-200 text-red-900 ring-2 ring-red-400' : 'bg-red-50 text-red-700 hover:bg-red-100'
            }`}
          >
            <AlertCircle size={16} /> ERROR
          </button>
        </div>
        
        <div 
          ref={logsContainerRef}
          className="flex-1 bg-gray-900 rounded-lg p-4 font-mono text-[13px] overflow-y-auto leading-relaxed shadow-inner"
        >
          {filteredLogs.length === 0 ? (
            <div className="text-gray-500 italic text-center mt-10">No logs found matching criteria.</div>
          ) : (
            filteredLogs.map((log, i) => (
              <div key={`${log.timestamp}-${i}`} className={`mb-1 break-words ${getLogColor(log.level)}`}>
                <span className="opacity-50">[{log.timestamp.replace('T', ' ').substring(0, 19)}]</span>{' '}
                <span className="font-bold">[{log.level}]</span>{' '}
                {log.context && <span className="text-indigo-400">[{log.context}]</span>}{' '}
                {typeof log.message === 'object' ? JSON.stringify(log.message) : String(log.message)}
              </div>
            ))
          )}
          
          <div ref={logsEndRef} className="h-4"></div>
          
          {!isPaused && (
            <div className="text-emerald-500/70 italic mt-4 text-xs animate-pulse">
              -- Live log tailing active --
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
