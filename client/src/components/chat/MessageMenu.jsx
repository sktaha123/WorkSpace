import { Copy, EyeOff, Pencil, Pin, PinOff, Reply, RotateCw, Trash2 } from 'lucide-react';
import Modal from '../Modal';
import { TasksIcon } from '../Icons';
import { canDeleteForAll, canEdit, messageText } from '../../utils/chat';

const EMOJI = ['👍', '❤️', '🎉', '🔥', '🚀', '😂'];

const list = (names) => (names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', ').replace(/, ([^,]*)$/, ' and $1'));

/**
 * What can be done with a message. `viewers`: the names of the others who have seen it. `members`: everyone in the chat. `makesTasks`: this person may turn it into a task.
 * `mayWrite`: they may write in this chat. `pin`: 'pin' or 'unpin' when they may do that, else null.
 * onAction receives 'reply', 'copy', 'edit', 'task', 'openTask', 'pin', 'unpin', 'hide' or 'delete', and for a message that was not sent 'retry' or 'discard'.
 */
export default function MessageMenu({ msg, me, direct, viewers, members, makesTasks, pin, mayWrite, onReact, onAction, onClose }) {
  if (!msg) return null;
  const mine = msg.sender_id === me;
  const gone = Boolean(msg.deleted_at);
  const unsent = msg._unsent;
  const count = viewers.length;
  const card = Boolean(msg.shared_task_id || msg.poll);
  const edit = mine && !gone && !card && canEdit(count);
  const everyone = mine && !gone && canDeleteForAll(count, members);

  const seen = count === 0 ? 'Not seen yet.' : direct ? 'Seen.' : `Seen by ${list(viewers)}.`;
  const rule = edit || (card && everyone) ? '' : everyone ? ' It can no longer be edited.' : ' It can no longer be edited, or deleted for everyone.';

  const actions = unsent ? [
    ['retry', RotateCw, 'Try again'],
    msg.content && ['copy', Copy, 'Copy text'],
    ['discard', Trash2, 'Delete'],
  ].filter(Boolean) : [
    !gone && mayWrite && ['reply', Reply, 'Reply'],
    !gone && !card && makesTasks && (msg.task_id ? ['openTask', TasksIcon, 'Open the task'] : ['task', TasksIcon, 'Make a task']),
    !gone && msg.content && ['copy', Copy, 'Copy text'],
    !gone && pin && (pin === 'pin' ? ['pin', Pin, 'Pin to the top'] : ['unpin', PinOff, 'Unpin']),
    edit && ['edit', Pencil, 'Edit'],
    ['hide', EyeOff, 'Delete for me'],
    everyone && ['delete', Trash2, 'Delete for everyone'],
  ].filter(Boolean);

  return (
    <Modal isOpen onClose={onClose} title="Message" maxWidth="max-w-sm">
      <p className="line-clamp-2 break-words text-sm text-fg-2">{messageText(msg)}</p>
      {unsent
        ? <p className="mt-1.5 text-xs text-fg-3">{unsent === 'failed' ? `Not sent. ${msg._reason}` : 'It is sent as soon as there is a connection.'}</p>
        : mine && !gone && <p className="mt-1.5 text-xs text-fg-3">{seen}{rule}</p>}
      {!gone && !unsent && (
        <div className="mt-3 flex justify-between border-t border-line pt-2" role="group" aria-label="React">
          {EMOJI.map((emoji) => (
            <button key={emoji} type="button" onClick={() => onReact(emoji)} className="flex h-11 w-11 items-center justify-center rounded-lg text-xl hover:bg-surface-2 active:bg-surface-2" aria-label={`React with ${emoji}`}>{emoji}</button>
          ))}
        </div>
      )}
      <ul className="-mx-5 mt-2 divide-y divide-line border-t border-line">
        {actions.map(([key, Icon, label]) => (
          <li key={key}>
            <button type="button" onClick={() => onAction(key)} className={`flex min-h-12 w-full items-center gap-3 px-5 text-left text-sm hover:bg-surface-2 active:bg-surface-2 ${['delete', 'discard'].includes(key) ? 'text-bad' : 'text-fg'}`}>
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{label}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
