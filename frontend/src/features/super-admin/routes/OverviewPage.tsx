import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { superAdminClient } from '../api/superAdminClient';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';

export const OverviewPage = () => {
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const { data } = await superAdminClient.get('/metrics');
        setMetrics(data);
      } catch (error) {
        console.error('Failed to fetch platform metrics', error);
      } finally {
        setLoading(false);
      }
    };
    fetchMetrics();
  }, []);

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 },
    },
  };

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } },
  };

  if (loading) return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="h-32 bg-gray-200 rounded-xl"></div>
        <div className="h-32 bg-gray-200 rounded-xl"></div>
        <div className="h-32 bg-gray-200 rounded-xl"></div>
        <div className="h-32 bg-gray-200 rounded-xl"></div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 h-96 bg-gray-200 rounded-xl"></div>
        <div className="h-96 bg-gray-200 rounded-xl"></div>
      </div>
    </div>
  );

  const isHealthBad = metrics?.systemHealth !== 'ONLINE';

  return (
    <div    className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div  className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate('/super-admin/organizations')}>
          <span className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-2">Total Customers</span>
          <span className="text-4xl font-bold text-gray-900">{metrics?.totalOrganizations || 0}</span>
        </div>

        <div  className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate('/super-admin/organizations')}>
          <span className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-2">Active Customers</span>
          <span className="text-4xl font-bold text-gray-900">{metrics?.activeOrganizations || 0}</span>
        </div>

        <div  className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col">
          <span className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-2">Monthly Recurring Rev</span>
          <span className="text-4xl font-bold text-gray-900">${metrics?.monthlyRecurringRevenueCents === undefined ? '0' : (metrics.monthlyRecurringRevenueCents / 100).toLocaleString()}</span>
        </div>

        <div  className={`p-6 rounded-xl shadow-sm flex flex-col transition-colors ${isHealthBad ? 'bg-amber-50 border-2 border-amber-500' : 'bg-white border border-gray-100'}`}>
          <span className={`text-sm font-medium uppercase tracking-wider mb-2 ${isHealthBad ? 'text-amber-700' : 'text-gray-500'}`}>System Health</span>
          <div className="flex items-center gap-2 mt-auto">
            <div className={`w-3 h-3 rounded-full ${!isHealthBad ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500 animate-pulse'}`} />
            <span className={`text-xl font-bold ${isHealthBad ? 'text-amber-900' : 'text-gray-900'}`}>ONLINE</span>
          </div>
        </div>
      </div>

      <div  className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 min-h-[350px]">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">Tenant Growth (Last 6 Months)</h3>
          {metrics?.historicalGrowth ? (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={metrics.historicalGrowth.slice().reverse()}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fill: '#6b7280', fontSize: 12}} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{fill: '#6b7280', fontSize: 12}} dx={-10} />
                  <RechartsTooltip 
                    contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}} 
                    cursor={{stroke: '#e5e7eb', strokeWidth: 2}}
                  />
                  <Line type="monotone" dataKey="tenants" stroke="#6366f1" strokeWidth={3} dot={{r: 4, fill: '#6366f1', strokeWidth: 2, stroke: '#fff'}} activeDot={{r: 6}} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[250px] flex items-center justify-center text-gray-400">No data available</div>
          )}
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 min-h-[350px]">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">Plan Distribution</h3>
          {metrics?.plansDistribution ? (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={metrics.plansDistribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {metrics.plansDistribution.map((entry: any, index: number) => {
                      const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#3b82f6'];
                      return <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />;
                    })}
                  </Pie>
                  <RechartsTooltip contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}} />
                  <Legend verticalAlign="bottom" height={36} iconType="circle" />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[250px] flex items-center justify-center text-gray-400">No data available</div>
          )}
        </div>
      </div>

      <div  className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-100 p-6 min-h-[400px]">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Recent Platform Activity</h3>
            <Link to="/super-admin/audit-logs" className="text-sm font-medium text-indigo-600 hover:text-indigo-800">View All Audit Logs</Link>
          </div>
          {metrics?.recentActivity?.length > 0 ? (
            <div className="space-y-2">
              {metrics.recentActivity.slice(0, 10).map((activity: any) => (
                <div 
                  key={activity.id} 
                  onClick={() => navigate('/super-admin/audit-logs')}
                  className="flex items-start gap-3 p-3 rounded-lg hover:bg-gray-50 cursor-pointer border border-transparent hover:border-gray-100 transition-colors"
                >
                  <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 font-bold text-xs uppercase">
                    {(activity.action || activity.actionType || '??').substring(0, 2)}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm text-gray-800 font-medium">{activity.action || activity.actionType}</p>
                    <p className="text-xs text-gray-500">{activity.user?.name || 'System'} • {new Date(activity.createdAt).toLocaleString()}</p>
                  </div>
                  <div className="shrink-0 text-gray-400">
                    &rarr;
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500 text-sm">No recent activity to show.</p>
          )}
        </div>
        
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 min-h-[400px]">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Orgs Needing Attention</h3>
          {metrics?.orgsNeedingAttention?.length > 0 ? (
            <div className="space-y-3">
              {metrics.orgsNeedingAttention.map((org: any) => (
                <div key={org.id} onClick={() => navigate(`/super-admin/organizations/${org.id}`)} className="p-3 bg-amber-50 rounded-lg border border-amber-100 flex flex-col gap-1 cursor-pointer hover:bg-amber-100/50 transition-colors">
                  <span className="font-semibold text-amber-900 text-sm">{org.name}</span>
                  <span className="text-xs text-amber-700 font-medium tracking-wide uppercase">{org.status}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-40 text-center">
              <div className="w-10 h-10 bg-emerald-50 rounded-full flex items-center justify-center mb-2">
                <span className="text-emerald-500 font-bold">✓</span>
              </div>
              <p className="text-emerald-600 font-medium text-sm">All organizations are healthy.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
