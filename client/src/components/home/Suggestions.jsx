import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { ago } from '../../utils/ago';
import Avatar from '../ui/Avatar';
import Modal from '../Modal';
import { Spinner } from '../Brand';
import { WriteIcon } from '../Icons';
import SuggestTask from '../tasks/SuggestTask';
import { tr } from '../../utils/language';

const TITLE = 'border-b border-line px-4 pb-3 text-sm font-semibold text-fg sm:px-5';
const nameOf = (person) => person?.name || person?.username || 'Member';

function SayNo({ companyId, suggestion, onSaved, onClose }) {
  const [answer, setAnswer] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await API.post(`/companies/${companyId}/tasks/suggestions/${suggestion.id}/decline`, { answer });
      toast.success(`${nameOf(suggestion.person).split(' ')[0]} has been told`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save that. Please try again.');
      if (err.response?.status !== 409 && err.response?.status !== 404) { setSaving(false); return; }
    }
    onSaved();
    onClose();
  };
  return (
    <Modal
      isOpen onClose={onClose} title="Say no"
      footer={(
        <>
          <button type="button" onClick={onClose} className="ws-btn-secondary">Cancel</button>
          <button type="submit" form="say-no" disabled={saving} className="ws-btn-primary">{saving ? <Spinner className="w-4" /> : 'Say no'}</button>
        </>
      )}
    >
      <form id="say-no" onSubmit={save}>
        <label className="block">
          <span className="mb-1.5 block text-sm text-fg-2">Why not? {nameOf(suggestion.person).split(' ')[0]} will read this. <span className="text-fg-3">{tr('(optional)')}</span></span>
          <textarea rows={2} maxLength={200} value={answer} onChange={(e) => setAnswer(e.target.value)} className="ws-input w-full resize-none" data-autofocus />
        </label>
      </form>
    </Modal>
  );
}

/** What employees suggest, for whoever may give out tasks. Accept opens the task form, filled in. */
export function SuggestionList({ companyId, suggestions, onChanged }) {
  const navigate = useNavigate();
  const [refusing, setRefusing] = useState(null);
  const [photo, setPhoto] = useState(null);
  const list = suggestions?.toDecide || [];
  if (!list.length) return null;
  return (
    <section className="ws-section" aria-labelledby="suggestions">
      <h2 id="suggestions" className={TITLE}>{list.length === 1 ? 'A suggestion from your team' : `${list.length} suggestions from your team`}</h2>
      <ul className="divide-y divide-line">
        {list.map((s) => (
          <li key={s.id} className="flex gap-3 px-4 py-4 sm:px-5">
            <Avatar name={nameOf(s.person)} src={s.person?.avatar_url} size="md" />
            <div className="min-w-0 flex-1">
              <div className="flex gap-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium text-fg">{s.title}</p>
                  <p className="mt-0.5 text-xs text-fg-3">{nameOf(s.person)}, {ago(s.created_at)}{s.customer ? `, for ${s.customer}` : ''}</p>
                  {s.note && <p className="mt-1 whitespace-pre-line break-words text-sm text-fg-2">{s.note}</p>}
                </div>
                {s.photo_url && (
                  <button type="button" onClick={() => setPhoto(s)} aria-label={`View the photo of ${s.title}`} className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-surface-2 active:opacity-70">
                    <img src={s.photo_url} alt="" className="h-full w-full object-cover" />
                  </button>
                )}
              </div>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => setRefusing(s)} className="ws-btn-secondary max-lg:flex-1">No</button>
                <button type="button" onClick={() => navigate('/tasks', { state: { create: true, suggestion: s } })} className="ws-btn-primary max-lg:flex-1">Accept</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {refusing && <SayNo companyId={companyId} suggestion={refusing} onSaved={onChanged} onClose={() => setRefusing(null)} />}
      <Modal isOpen={Boolean(photo)} onClose={() => setPhoto(null)} title={photo?.title || ''} maxWidth="max-w-4xl">
        {photo && <img src={photo.photo_url} alt={photo.title} className="mx-auto max-h-[65vh] w-auto max-w-full object-contain" />}
      </Modal>
    </section>
  );
}

const STATE = {
  PENDING: { text: tr('Waiting for an answer'), tone: 'text-fg-3' },
  ACCEPTED: { text: tr('Accepted'), tone: 'text-ok' },
  DECLINED: { text: tr('Not now'), tone: 'text-fg-2' },
};

/** For employees: suggest a task, and what became of the ones they suggested. */
export function MySuggestions({ companyId, suggestions, onChanged }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const mine = suggestions?.mine || [];
  const takeBack = async (s) => {
    setBusy(s.id);
    try {
      await API.delete(`/companies/${companyId}/tasks/suggestions/${s.id}`);
      toast.success(tr('Taken back'));
    } catch (err) {
      toast.error(err.response?.data?.message || tr('Could not take that back.'));
    }
    await onChanged();
    setBusy(null);
  };
  return (
    <section className="ws-section" aria-labelledby="my-suggestions">
      <h2 id="my-suggestions" className={TITLE}>{tr('Seen something that needs doing?')}</h2>
      {mine.length > 0 && (
        <ul className="divide-y divide-line border-b border-line">
          {mine.map((s) => (
            <li key={s.id} className="flex min-h-14 items-center gap-3 px-4 py-3 sm:px-5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-fg">{s.title}</span>
                <span className={`block break-words text-xs ${STATE[s.status].tone}`}>{STATE[s.status].text}{s.answer ? `: ${s.answer}` : ''}</span>
              </span>
              {s.status === 'PENDING' && <button type="button" disabled={busy === s.id} onClick={() => takeBack(s)} aria-label={tr('Take back {title}', { title: s.title })} className="min-h-11 shrink-0 text-xs font-medium text-fg-3 hover:text-fg">{tr('Take back')}</button>}
            </li>
          ))}
        </ul>
      )}
      <div className="px-4 pt-4 sm:px-5">
        <button type="button" onClick={() => setOpen(true)} className="ws-btn-secondary max-lg:min-h-12 max-lg:w-full"><WriteIcon className="h-5 w-5" /> {tr('Suggest a task')}</button>
      </div>
      {open && <SuggestTask companyId={companyId} onClose={() => setOpen(false)} onSent={onChanged} />}
    </section>
  );
}
