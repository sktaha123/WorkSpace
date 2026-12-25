import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useAuth } from '../../context/AuthContext';
import { ago } from '../../utils/ago';
import Avatar from '../ui/Avatar';

const MAX = 2000;
// How a reason was written before 25 December 2026.
const text = (note) => note.content.replace(/^🔄 \*\*Revision Requested:\*\* /u, 'Sent back: ');

/** What the people on a task wrote to each other about it. The other side gets an alert. */
export default function TaskNotes({ companyId, taskId }) {
  const { user } = useAuth();
  const [notes, setNotes] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const load = useCallback(async () => {
    const { data } = await API.get(`/companies/${companyId}/tasks/${taskId}/timeline`);
    return () => setNotes([...(data.timeline?.comments || [])].reverse());
  }, [companyId, taskId]);
  const { loading, failed, reload } = useLoad(load, ['tasks']);

  const send = async (e) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      const { data } = await API.post(`/companies/${companyId}/tasks/${taskId}/comments`, { content });
      setNotes((all) => (all.some((n) => n.id === data.comment.id) ? all : [...all, data.comment]));
      setDraft('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No connection. Your note was not sent.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section aria-labelledby={`notes-${taskId}`}>
      <h4 id={`notes-${taskId}`} className="text-sm font-medium text-fg">Notes</h4>
      {loading ? <div className="skeleton-shimmer mt-2 h-10 w-full" aria-label="Loading" /> : failed ? (
        <button type="button" onClick={() => reload()} className="ws-btn-secondary mt-2 w-full">The notes did not load. Try again</button>
      ) : (
        <>
          {notes.length > 0 && (
            <ul className="mt-3 space-y-4">
              {notes.map((note) => (
                <li key={note.id} className="flex gap-3">
                  <Avatar name={note.profiles?.name || 'Someone'} src={note.profiles?.avatar_url} size="xs" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-fg-3">{note.user_id === user?.id ? 'You' : note.profiles?.name || 'Someone'}, {ago(note.created_at)}</p>
                    <p className="mt-0.5 whitespace-pre-line break-words text-sm text-fg">{text(note)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={send} className="mt-3 flex items-center gap-2">
            <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={MAX} placeholder={notes.length ? 'Answer' : 'Ask or explain something'} aria-label="Write a note" className="ws-input min-w-0 flex-1" />
            {draft.trim() && <button type="submit" disabled={sending} className="ws-btn-secondary shrink-0">Send</button>}
          </form>
        </>
      )}
    </section>
  );
}
