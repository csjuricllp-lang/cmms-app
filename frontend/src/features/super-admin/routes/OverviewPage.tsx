import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { superAdminClient } from '../api/superAdminClient';
import { describeAction, formatINR, orgStatusLabel, titleCase } from '../format';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';

export const OverviewPage = () => {
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const { data } = await superAdminClient.get('/metrics');
        setMetrics(data);
      } catch (error) {
        console.error('Failed to fetch platform metrics', error);
        setFailed(true);
      } finally {
        setLoading(false);
      }
    };
    fetchMetrics();
  }, []);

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

  // The metrics call answering at all means the API and database are up.
  const isHealthBad = failed || metrics?.systemHealth !== 'ONLINE';

  return (
    <div    className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div  className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate('/super-admin/organizations')}>
          <span className="text-sm font-medium text-gray-500 mb-2">Companies</span>
          <span className="text-3xl font-semibold text-gray-900">{metrics?.totalOrganizations || 0}</span>
        </div>

        <div  className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate('/super-admin/organizations')}>
          <span className="text-sm font-medium text-gray-500 mb-2">Active companies</span>
          <span className="text-3xl font-semibold text-gray-900">{metrics?.activeOrganizations || 0}</span>
        </div>

        <div  className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col">
          <span className="text-sm font-medium text-gray-500 mb-2">Revenue, last 30 days</span>
          <span className="text-3xl font-semibold text-gray-900">{formatINR((metrics?.monthlyRecurringRevenueCents || 0) / 100)}</span>
        </div>

        <div  className={`p-6 rounded-xl shadow-sm flex flex-col transition-colors ${isHealthBad ? 'bg-amber-50 border-2 border-amber-500' : 'bg-white border border-gray-100'}`}>
          <span className={`text-sm font-medium mb-2 ${isHealthBad ? 'text-amber-700' : 'text-gray-500'}`}>System health</span>
          <div className="flex items-center gap-2 mt-auto">
            <div className={`w-3 h-3 rounded-full ${!isHealthBad ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
            <span className={`text-lg font-semibold ${isHealthBad ? 'text-amber-900' : 'text-gray-900'}`}>{isHealthBad ? 'Not responding' : 'Online'}</span>
          </div>
        </div>
      </div>

      <div  className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 min-h-[350px]">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">Total companies, last 6 months</h3>
          {metrics?.historicalGrowth ? (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={metrics.historicalGrowth}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fill: '#6b7280', fontSize: 12}} dy={10} />
                  <YAxis allowDecimals={false} domain={[0, 'auto']} width={32} axisLine={false} tickLine={false} tick={{fill: '#6b7280', fontSize: 12}} dx={-6} />
                  <RechartsTooltip
                    cursor={{stroke: '#e5e7eb', strokeWidth: 2}}
                    content={({ active, payload }: any) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div className="bg-white rounded-lg shadow-md border border-gray-100 px-3 py-2 text-[13px]">
                          <div className="font-medium text-gray-900">{d.month}</div>
                          <div className="text-gray-700">{d.tenants} {d.tenants === 1 ? 'company' : 'companies'} in total</div>
                          <div className="text-gray-500">{d.joined ?? 0} joined this month</div>
                        </div>
                      );
                    }}
                  />
                  <Line type="linear" dataKey="tenants" name="Companies" stroke="#6366f1" strokeWidth={2.5} dot={{r: 3.5, fill: '#6366f1', strokeWidth: 2, stroke: '#fff'}} activeDot={{r: 5}} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[250px] flex items-center justify-center text-gray-400">No data available</div>
          )}
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 min-h-[350px]">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">Plans</h3>
          {metrics?.plansDistribution ? (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={metrics.plansDistribution.map((p: any) => ({ ...p, name: titleCase(String(p.name)) }))}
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
            <h3 className="text-lg font-semibold text-gray-900">Recent admin activity</h3>
            <Link to="/super-admin/audit-log" className="text-sm font-medium text-indigo-600 hover:text-indigo-800">Open audit log</Link>
          </div>
          {metrics?.recentActivity?.length > 0 ? (
            <div className="space-y-2">
              {metrics.recentActivity.slice(0, 10).map((activity: any) => (
                <div 
                  key={activity.id} 
                  onClick={() => navigate('/super-admin/audit-log')}
                  className="flex items-start gap-3 p-3 rounded-lg hover:bg-gray-50 cursor-pointer border border-transparent hover:border-gray-100 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-800 font-medium truncate">{describeAction(activity.actionType)}</p>
                    <p className="text-xs text-gray-500 truncate">{activity.user?.name || activity.user?.email || 'System'} • {new Date(activity.createdAt).toLocaleString('en-IN')}</p>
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
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Companies needing attention</h3>
          {metrics?.orgsNeedingAttention?.length > 0 ? (
            <div className="space-y-3">
              {metrics.orgsNeedingAttention.map((org: any) => (
                <div key={org.id} onClick={() => navigate(`/super-admin/organizations/${org.id}`)} className="p-3 bg-amber-50 rounded-lg border border-amber-100 flex flex-col gap-1 cursor-pointer hover:bg-amber-100/50 transition-colors">
                  <span className="font-semibold text-amber-900 text-sm">{org.name}</span>
                  <span className="text-xs text-amber-700 font-medium">{orgStatusLabel(org.status)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-40 text-center">
              <div className="w-10 h-10 bg-emerald-50 rounded-full flex items-center justify-center mb-2">
                <span className="text-emerald-500 font-bold">✓</span>
              </div>
              <p className="text-emerald-600 font-medium text-sm">Nothing needs attention.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
