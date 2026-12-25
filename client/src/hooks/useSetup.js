import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';

/** Saves how much of the app the company uses: { level, workplace, extraFeatures }. The Owner's screens change at once, everyone else's when they hear of it. */
export default function useSetup() {
  const { activeCompany, updateActiveCompany } = useAuth();
  const [saving, setSaving] = useState(false);
  const save = async (change, done) => {
    setSaving(true);
    try {
      const { data } = await API.patch(`/companies/${activeCompany.id}/setup`, change);
      updateActiveCompany((company) => ({ ...company, ...data.company }));
      if (done) toast.success(done);
      return true;
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save this. Try again.');
      return false;
    } finally {
      setSaving(false);
    }
  };
  return { save, saving };
}
