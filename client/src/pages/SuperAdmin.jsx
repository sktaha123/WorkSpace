import React, { useState, useEffect } from 'react';
import API from '../services/api';
import { ShieldAlert, Building2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { TableSkeleton } from '../components/SkeletonLoader';

export default function SuperAdmin() {
  const [companies, setCompanies] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);

  const fetchGlobalData = async () => {
    try {
      const res = await API.get('/superadmin/companies');
      if (res.data.success) {
        setCompanies(res.data.companies || []);
        setStats(res.data.stats || {});
      }
    } catch (err) {
      console.error('Super admin error:', err);
      toast.error('Super Admin authorization required.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGlobalData();
  }, []);

  const handleToggleStatus = async (companyId, currentStatus) => {
    const nextStatus = currentStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      const res = await API.patch(`/superadmin/companies/${companyId}/status`, { status: nextStatus });
      if (res.data.success) {
        toast.success(`Company ${nextStatus.toLowerCase()}!`);
        fetchGlobalData();
      }
    } catch (err) {
      console.error('Toggle status error:', err);
      toast.error('Failed to change company status.');
    }
  };

  if (loading) {
    return <TableSkeleton rows={6} />;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <ShieldAlert className="w-7 h-7 text-amber-600" />
            <span>Super Admin Global Control Panel</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Platform-wide management, tenant governance, and system-wide metrics
          </p>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="ws-card p-5 space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Companies</span>
          <p className="text-3xl font-black tracking-tight text-slate-900">{stats.totalCompanies || 0}</p>
        </div>
        <div className="ws-card p-5 space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Platform Users</span>
          <p className="text-3xl font-black tracking-tight text-slate-900">{stats.totalUsers || 0}</p>
        </div>
        <div className="ws-card p-5 space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Projects</span>
          <p className="text-3xl font-black tracking-tight text-slate-900">{stats.totalProjects || 0}</p>
        </div>
      </div>

      {/* Table */}
      <div className="ws-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs font-bold uppercase tracking-wider bg-slate-50 text-slate-500 border-b border-slate-200/80">
              <tr>
                <th className="p-4">Company Name</th>
                <th className="p-4">Owner</th>
                <th className="p-4">Unique ID</th>
                <th className="p-4">Members</th>
                <th className="p-4">Status</th>
                <th className="p-4">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {companies.map((c) => {
                const owner = c.owner || {};
                const isActive = c.status === 'ACTIVE';
                return (
                  <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-4 font-extrabold text-slate-900 flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#3f6212]" />
                      <span>{c.name}</span>
                    </td>
                    <td className="p-4 text-slate-600 font-medium">
                      {owner.name || 'Owner'} ({owner.email || '—'})
                    </td>
                    <td className="p-4 font-mono text-xs font-bold text-slate-700">
                      {c.uniqueId || c.unique_id}
                    </td>
                    <td className="p-4 font-bold text-slate-900">
                      {c.members?.length || 1}
                    </td>
                    <td className="p-4">
                      <span className={`ws-badge ${isActive ? 'ws-badge-green' : 'ws-badge-red'}`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="p-4">
                      <button
                        onClick={() => handleToggleStatus(c.id, c.status)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                          isActive
                            ? 'bg-red-100 text-red-700 hover:bg-red-200'
                            : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                        }`}
                      >
                        {isActive ? 'Suspend' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
