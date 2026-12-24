import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import API from '../services/api';
import PageHeader from '../components/PageHeader';
import toast from 'react-hot-toast';
import useUnsaved from '../hooks/useUnsaved';
import { Spinner } from '../components/Brand';

export default function CreateCompany() {
  const { refreshProfile, switchCompany } = useAuth();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ name: '', description: '', website: '', industry: '' });
  const [loading, setLoading] = useState(false);
  useUnsaved(!loading && Object.values(formData).some((value) => value.trim()));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await API.post('/companies', formData);
      if (res.data.success) {
        toast.success('Workspace created');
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
    <div className="mx-auto w-full max-w-xl space-y-6 px-4 py-6 sm:space-y-8 sm:px-6">
      <PageHeader title="Create a company" description="This is the workspace your team joins. You will be its owner." />

      <form onSubmit={handleSubmit} className="ws-section space-y-4 p-4 sm:p-5">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-fg-2">Company name</span>
          <input
            type="text"
            required
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className="ws-input w-full"
            placeholder="Acme"
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-fg-2">Description</span>
          <textarea
            rows={3}
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="ws-input w-full resize-none"
            placeholder="What your company does"
          />
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-fg-2">Website</span>
            <input
              type="text"
              value={formData.website}
              onChange={(e) => setFormData({ ...formData, website: e.target.value })}
              className="ws-input w-full"
              placeholder="https://acme.com"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-fg-2">Industry</span>
            <input
              type="text"
              value={formData.industry}
              onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
              className="ws-input w-full"
              placeholder="Software & Technology"
            />
          </label>
        </div>

        <div className="flex justify-end pt-1">
          <button type="submit" disabled={loading} className="ws-btn-primary">
            {loading ? <Spinner className="w-5" /> : 'Create company'}
          </button>
        </div>
      </form>
    </div>
  );
}
