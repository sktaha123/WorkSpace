import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../services/api';
import { tr } from '../utils/language';

/** Say why you cannot go on with a task of yours, or that you can again. Both answer whether it was saved. */
export default function useStuck(companyId, onSaved) {
  const [busy, setBusy] = useState(false);
  const run = async (request) => {
    setBusy(true);
    try {
      const res = await request();
      toast.success(res.data.message);
      await onSaved();
      return true;
    } catch (err) {
      console.error('Could not save stuck:', err);
      toast.error(err.response?.data?.message || tr('Could not send that. Please try again.'));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const path = (task) => `/companies/${companyId}/tasks/${task.id}/stuck`;
  return {
    busy,
    setStuck: (task, reason, note) => run(() => API.put(path(task), { reason, note })),
    goOn: (task) => run(() => API.delete(path(task))),
  };
}
