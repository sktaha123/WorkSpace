import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import API from '../services/api';
import { Building2, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';

export default function CreateCompany() {
  const { refreshProfile, switchCompany } = useAuth();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ name: '', description: '', website: '', industry: '' });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await API.post('/companies', formData);
      if (res.data.success) {
        toast.success('Company workspace created!');
        await refreshProfile();
        switchCompany(res.data.company);
        navigate('/dashboard');
      }
    } catch (err) {
      console.error('Create company error:', err);
      toast.error(err.response?.data?.message || 'Failed to create company.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-8 space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
          <Building2 className="w-7 h-7 text-[#3f6212]" />
          <span>Create New Company Workspace</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
          Initialize an isolated workspace for your team and organization
        </p>
      </div>

      <form onSubmit={handleSubmit} className="ws-card p-6 sm:p-8 space-y-4">
        <div className="space-y-1 text-xs">
          <label className="block text-slate-700 font-bold uppercase mb-1">
            Company Name
          </label>
          <input
            type="text"
            required
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className="ws-input w-full"
            placeholder="Acme Corporation..."
          />
        </div>

        <div className="space-y-1 text-xs">
          <label className="block text-slate-700 font-bold uppercase mb-1">
            Description
          </label>
          <textarea
            rows={3}
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="ws-input w-full resize-none"
            placeholder="Next generation SaaS software solutions..."
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1 text-xs">
            <label className="block text-slate-700 font-bold uppercase mb-1">
              Website
            </label>
            <input
              type="text"
              value={formData.website}
              onChange={(e) => setFormData({ ...formData, website: e.target.value })}
              className="ws-input w-full"
              placeholder="https://acme.com"
            />
          </div>

          <div className="space-y-1 text-xs">
            <label className="block text-slate-700 font-bold uppercase mb-1">
              Industry
            </label>
            <input
              type="text"
              value={formData.industry}
              onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
              className="ws-input w-full"
              placeholder="Software & Technology"
            />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={loading}
            className="ws-btn-primary w-full py-3 text-sm flex items-center justify-center gap-2 font-bold"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>Launch Company Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
