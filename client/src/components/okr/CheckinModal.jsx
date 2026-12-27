import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../Modal';
import { okrApi, errorMessage } from '../../services/okrApi';
import { HEALTH, numberLine } from '../../utils/okr';
import { Spinner } from '../Brand';

/** Record a new value for a key result. The input suits the key result's type; the server validates again. */
export default function CheckinModal({ isOpen, onClose, companyId, keyResult, onSaved }) {
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [confidence, setConfidence] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen && keyResult) {
      setValue(keyResult.type === 'BINARY' ? String(Number(keyResult.current_value) >= 1 ? 1 : 0) : String(Number(keyResult.current_value)));
      setNote('');
      setConfidence('');
    }
  }, [isOpen, keyResult]);

  if (!keyResult) return null;
  const isBinary = keyResult.type === 'BINARY';
  const isPercent = keyResult.type === 'PERCENT';

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await okrApi.createCheckin(companyId, keyResult.id, { value: Number(value), note: note || undefined, confidence: confidence || undefined });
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
    <Modal isOpen={isOpen} onClose={onClose} title={`Update ${keyResult.title}`} maxWidth="max-w-md">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <p className="text-sm text-fg-3">Now: {numberLine(keyResult)}</p>
        </div>
        <div>
          <label htmlFor="ci-value" className="block text-sm font-medium text-fg-2 mb-1.5">
            {isBinary ? 'Status' : `New value${keyResult.unit ? ` (${keyResult.unit})` : isPercent ? ' (0 to 100)' : ''}`}
          </label>
          {isBinary ? (
            <select id="ci-value" className="ws-input w-full" value={value} onChange={(e) => setValue(e.target.value)}>
              <option value="0">Not done</option>
              <option value="1">Done</option>
            </select>
          ) : (
            <input id="ci-value" type="number" step="any" className="ws-input w-full" required min={isPercent ? 0 : undefined} max={isPercent ? 100 : undefined} value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
          )}
        </div>
        <div>
          <label htmlFor="ci-note" className="block text-sm font-medium text-fg-2 mb-1.5">Note (optional)</label>
          <textarea id="ci-note" className="ws-input w-full" rows={3} maxLength={2000} placeholder="What changed since last time?" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <div>
          <label htmlFor="ci-conf" className="block text-sm font-medium text-fg-2 mb-1.5">How confident are you? (optional)</label>
          <select id="ci-conf" className="ws-input w-full" value={confidence} onChange={(e) => setConfidence(e.target.value)}>
            <option value="">Not stated</option>
            {Object.entries(HEALTH).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="ws-btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="ws-btn-primary" disabled={busy}>{busy ? <><Spinner className="w-4" /> Saving…</> : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}
