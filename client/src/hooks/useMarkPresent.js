import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../services/api';
import { errorMessage } from '../services/okrApi';
import { tr } from '../utils/language';

/** Mark yourself present today. `onMarked` runs once it is saved. */
export default function useMarkPresent(companyId, onMarked) {
  const [marking, setMarking] = useState(false);
  const markPresent = async () => {
    setMarking(true);
    try {
      await API.post(`/companies/${companyId}/attendance/mark-present`);
      toast.success(tr('Marked as present'));
      await onMarked();
    } catch (err) {
      toast.error(errorMessage(err, tr('Could not mark you present.')));
    } finally {
      setMarking(false);
    }
  };
  return { marking, markPresent };
}
