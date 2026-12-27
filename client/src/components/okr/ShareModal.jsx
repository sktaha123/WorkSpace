import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../Modal';
import { Spinner } from '../Brand';
import { okrApi, errorMessage } from '../../services/okrApi';
import { sharesBody, sharesOf } from './goalForm';
import ShareFields from './ShareFields';

/** Splits a number of a goal between people, or changes the split. */
export default function ShareModal({ isOpen, onClose, companyId, keyResult, members, onSaved }) {
  const [value, setValue] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (isOpen && keyResult) setValue(sharesOf(keyResult.shares)); }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!keyResult) return null;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await okrApi.setShares(companyId, keyResult.id, sharesBody(value));
      toast.success('Saved');
      onClose();
      await onSaved();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save this. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Split between people" maxWidth="max-w-lg">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-fg-3">{keyResult.source === 'ENTRIES' ? 'Everyone you choose can add to this goal. Each person sees their own part.' : 'The app counts the finished tasks of each person.'}</p>
        <ShareFields value={value} onChange={setValue} members={members} total={keyResult.target_value} number={keyResult} />
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="ws-btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="ws-btn-primary" disabled={busy}>{busy ? <><Spinner className="w-4" /> Saving…</> : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}
