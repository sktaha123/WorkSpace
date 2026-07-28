import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { Building, Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';

export default function Departments() {
  const { activeCompany } = useAuth();
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [newDep, setNewDep] = useState({ name: '', description: '' });

  const fetchDepartments = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/departments`);
      if (res.data.success) {
        setDepartments(res.data.departments || []);
      }
    } catch (err) {
      console.error('Error fetching departments:', err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany]);

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    try {
      const res = await API.post(`/companies/${activeCompany.id}/departments`, newDep);
      if (res.data.success) {
        toast.success('Department created!');
        setShowModal(false);
        setNewDep({ name: '', description: '' });
        fetchDepartments();
      }
    } catch (err) {
      console.error('Error creating department:', err);
      toast.error('Failed to create department.');
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Building className="w-7 h-7 text-[#3f6212]" />
            <span>Departments</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Organize teams into Engineering, HR, Product, Marketing & Design for <span className="text-slate-900 font-bold">{activeCompany?.name}</span>
          </p>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="ws-btn-primary"
        >
          <Plus className="w-4 h-4" />
          <span>Add Department</span>
        </button>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {departments.length === 0 ? (
          <div className="lg:col-span-3 ws-card p-12 text-center border-dashed">
            <Building className="w-12 h-12 text-slate-400 mx-auto mb-3" />
            <p className="font-extrabold text-slate-900">No departments added yet</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">Create a department to organize your workforce.</p>
            <button onClick={() => setShowModal(true)} className="ws-btn-primary">
              <Plus className="w-4 h-4" />
              <span>Create Department</span>
            </button>
          </div>
        ) : (
          departments.map((dep) => (
            <div
              key={dep.id}
              className="ws-card-interactive p-6 space-y-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-lg font-extrabold text-slate-900">{dep.name}</h3>
                  <div className="w-9 h-9 rounded-2xl bg-[#a3e635]/20 text-[#3f6212] flex items-center justify-center font-bold">
                    <Building className="w-4.5 h-4.5" />
                  </div>
                </div>

                <p className="text-xs text-slate-500 font-medium line-clamp-2">
                  {dep.description || 'No description provided.'}
                </p>
              </div>

              <div className="pt-3 flex items-center justify-between text-xs border-t border-slate-100 font-medium">
                <span className="text-slate-500">Manager: <strong className="text-slate-900 font-bold">{dep.manager?.name || 'Unassigned'}</strong></span>
                <span className="ws-badge ws-badge-neon">{dep.members?.length || 0} Members</span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="ws-card max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-lg font-extrabold text-slate-900">Create Department</h3>
              <button onClick={() => setShowModal(false)} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateDepartment} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold uppercase mb-1">Department Name</label>
                <input
                  type="text" required
                  value={newDep.name}
                  onChange={(e) => setNewDep({ ...newDep, name: e.target.value })}
                  className="ws-input w-full"
                  placeholder="Software Engineering..."
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold uppercase mb-1">Description</label>
                <textarea
                  rows={3}
                  value={newDep.description}
                  onChange={(e) => setNewDep({ ...newDep, description: e.target.value })}
                  className="ws-input w-full resize-none"
                  placeholder="Team scope and responsibilities..."
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowModal(false)} className="ws-btn-secondary text-xs">
                  Cancel
                </button>
                <button type="submit" className="ws-btn-primary text-xs">
                  Create Department
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
