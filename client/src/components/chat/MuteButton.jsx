import { useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { setMute } from '../../services/chatMutes';
import Modal from '../Modal';

const LENGTHS = [['HOURS', 'For 4 hours'], ['DAY', 'For 1 day'], ['ALWAYS', 'Until I turn them back on']];

/** When it ends: "today at 6:30 PM", or null when it does not end by itself. */
const endOf = (until) => {
  const end = new Date(until);
  if (end.getFullYear() > 9000) return null;
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const day = end.toDateString() === new Date().toDateString() ? 'today' : end.toDateString() === tomorrow.toDateString() ? 'tomorrow' : end.toLocaleDateString([], { day: 'numeric', month: 'short' });
  return `${day} at ${end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
};

/** The bell of a chat: alerts from it on, or off for a while. Only for this person. */
export default function MuteButton({ companyId, chatId, direct, until }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const save = async (length) => {
    setSaving(true);
    try {
      const { data } = await API.put(`/companies/${companyId}/communication/chats/${chatId}/mute`, { for: length });
      setMute(chatId, data.until);
      toast.success(length ? 'Alerts are off for this chat' : 'Alerts are back on');
      setOpen(false);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not change the alerts. Try again.');
    } finally { setSaving(false); }
  };
  const Icon = until ? BellOff : Bell;
  const end = until && endOf(until);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={until ? 'Alerts are off for this chat' : 'Alerts for this chat'} className="-mr-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-3 hover:text-fg active:opacity-50">
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title={until ? 'Alerts are off' : 'Turn off alerts'} maxWidth="max-w-sm">
        <p className="text-sm text-fg-2">
          {until && (end ? `They come back ${end}. ` : 'They stay off until you turn them back on. ')}
          Messages still arrive here.{!direct && ' If someone mentions you, you still get an alert.'}
        </p>
        {until ? (
          <button type="button" onClick={() => save(null)} disabled={saving} className="ws-btn-primary mt-5 min-h-12 w-full">Turn alerts back on</button>
        ) : (
          <ul className="-mx-5 mt-4 divide-y divide-line border-t border-line">
            {LENGTHS.map(([length, label]) => (
              <li key={length}><button type="button" onClick={() => save(length)} disabled={saving} className="flex min-h-12 w-full items-center px-5 text-left text-sm text-fg hover:bg-surface-2 active:bg-surface-2 disabled:opacity-50">{label}</button></li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}
