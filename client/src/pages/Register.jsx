import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import { User, Mail, Lock, AtSign, ArrowRight } from 'lucide-react';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ name: '', username: '', email: '', password: '' });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const success = await register(formData);
      if (success) navigate('/dashboard');
    } catch (err) {
      console.error('Register submit error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">Create your account</h3>
        <p className="text-xs text-slate-500 font-medium mt-1">Start managing companies, departments, and tasks</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div>
          <label className="block text-slate-700 font-bold uppercase mb-1">
            Full Name
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text" required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="ws-input w-full pl-10"
              placeholder="John Doe"
            />
          </div>
        </div>

        <div>
          <label className="block text-slate-700 font-bold uppercase mb-1">
            Username
          </label>
          <div className="relative">
            <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text" required
              pattern="[A-Za-z0-9_.]{3,24}"
              title="3-24 letters, numbers, dots or underscores"
              value={formData.username}
              onChange={(e) => setFormData({ ...formData, username: e.target.value })}
              className="ws-input w-full pl-10"
              placeholder="johndoe"
            />
          </div>
        </div>

        <div>
          <label className="block text-slate-700 font-bold uppercase mb-1">
            Email Address
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="email" required
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="ws-input w-full pl-10"
              placeholder="john@company.com"
            />
          </div>
        </div>

        <div>
          <label className="block text-slate-700 font-bold uppercase mb-1">
            Password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="password" required minLength={8} autoComplete="new-password"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              className="ws-input w-full pl-10"
              placeholder="••••••••"
            />
          </div>
          <p className="text-slate-500 mt-1">Use at least 8 characters.</p>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="ws-btn-primary w-full py-3 text-sm flex items-center justify-center gap-2 font-bold"
        >
          {loading ? (
            <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
          ) : (
            <>
              <span>Create Account</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>

      <div className="text-center pt-3 border-t border-slate-100">
        <p className="text-xs text-slate-500 font-medium">
          Already have an account?{' '}
          <Link to="/login" className="text-slate-900 font-bold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
