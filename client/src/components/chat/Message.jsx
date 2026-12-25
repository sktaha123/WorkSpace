import { Check, CheckCheck, Clock, MoreHorizontal, Pin } from 'lucide-react';
import Avatar from '../ui/Avatar';
import Attachment from './Attachment';
import { TasksIcon } from '../Icons';
import useLongPress from '../../hooks/useLongPress';
import { useIsPhone } from '../../hooks/useIsPhone';
import { splitMentions } from '../../utils/mentions';
import { messageText, messageTime } from '../../utils/chat';

const Tick = ({ msg, seen }) => {
  if (msg._unsent === 'failed') return <span className="ml-2 text-xs text-bad">Not sent</span>;
  if (msg._unsent === 'waiting') return <span className="ml-2 text-xs text-fg-3"><Clock className="mr-1 inline h-3 w-3" aria-hidden="true" />Waiting to send</span>;
  const [Icon, label, tone] = msg._unsent ? [Clock, 'Sending', 'text-fg-3'] : seen ? [CheckCheck, 'Seen', 'text-fg'] : [Check, 'Sent', 'text-fg-3'];
  return <Icon className={`ml-1.5 inline h-3 w-3 ${tone}`} role="img" aria-label={label} />;
};

/** The message a reply answers, in one line. */
export function Quote({ reply, me, onClick }) {
  const inside = reply.gone
    ? <span className="italic">Message not available</span>
    : <><span className="font-medium text-fg-2">{reply.sender_id === me ? 'You' : reply.name}</span> {reply.text}</>;
  const look = 'block max-w-full truncate border-l-2 border-line-strong pl-2 text-left text-xs leading-5 text-fg-3';
  return reply.gone || !onClick
    ? <span className={look}>{inside}</span>
    : <button type="button" onClick={onClick} className={`${look} hover:text-fg-2`}>{inside}</button>;
}

/** The words of a message, with the people it mentions standing out, most of all the reader. */
function Words({ msg, me }) {
  const mentions = msg.mentions || [];
  const mine = mentions.find((m) => m.id === me)?.name;
  return splitMentions(msg.content || '', mentions.map((m) => m.name)).map((piece, i) => (typeof piece === 'string'
    ? piece
    : <span key={i} className={`font-medium text-accent-text ${piece.name === mine ? 'rounded bg-accent-text/15 px-0.5' : ''}`}>@{piece.name}</span>));
}

/** One message. Press and hold (phones) or the button that shows on hover opens what can be done with it. */
export default function Message({ msg, me, grouped, seen, pinned, onMenu, onReact, onOpenQuote, onOpenPhoto, onOpenTask }) {
  const isPhone = useIsPhone();
  const isMe = msg.sender_id === me;
  const sender = msg.sender || {};
  const name = sender.name || 'Team member';
  const canOpen = msg._unsent !== 'sending';
  const hold = useLongPress(isPhone && canOpen ? () => onMenu(msg) : null);

  return (
    <div
      id={`message-${msg.id}`}
      {...hold}
      onContextMenu={isPhone && canOpen ? (e) => e.preventDefault() : undefined}
      className={`group ${msg._at || msg._unsent ? 'msg-pop-in' : ''} relative flex gap-3 px-4 transition-colors hover:bg-surface-2/60 focus-within:bg-surface-2/60 max-lg:select-none max-lg:[-webkit-touch-callout:none] ${grouped ? 'py-0.5' : 'mt-3 py-1'}`}
    >
      <div className="w-8 shrink-0">
        {grouped
          ? <span className="block pt-0.5 text-right font-mono text-2xs text-fg-3 opacity-0 group-hover:opacity-100">{messageTime(msg)}</span>
          : <Avatar name={name} src={sender.avatar_url} size="sm" />}
      </div>

      <div className="min-w-0 flex-1">
        {!grouped && (
          <p className="flex items-baseline gap-2">
            <span className="text-sm font-semibold text-fg">{isMe ? 'You' : name}</span>
            <span className="font-mono text-2xs text-fg-3">{messageTime(msg)}</span>
          </p>
        )}
        {msg.reply && !msg.deleted_at && <Quote reply={msg.reply} me={me} onClick={() => onOpenQuote(msg.reply.id)} />}
        {(msg.file_url || msg.file_meta) && !msg.deleted_at && <Attachment msg={msg} onOpen={onOpenPhoto} />}
        {msg.deleted_at ? <p className="text-sm italic leading-relaxed text-fg-3">{messageText(msg)}</p> : (
          <p className={`whitespace-pre-wrap break-words text-sm leading-relaxed text-fg-2 ${msg._unsent === 'sending' ? 'msg-sending' : ''}`}>
            <Words msg={msg} me={me} />
            {msg.edited_at && <span className="ml-1.5 text-2xs text-fg-3">edited</span>}
            {pinned && <Pin className="ml-1.5 inline h-3 w-3 text-fg-3" role="img" aria-label="Pinned" />}
            {isMe && <Tick msg={msg} seen={seen} />}
          </p>
        )}

        {msg.task_id && !msg.deleted_at && (onOpenTask
          ? <button type="button" onClick={() => onOpenTask(msg.task_id)} className="mt-0.5 flex min-h-8 items-center gap-1.5 text-xs font-medium text-fg-2 hover:text-fg"><TasksIcon className="h-4 w-4 shrink-0" />Open the task</button>
          : <p className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-3"><TasksIcon className="h-4 w-4 shrink-0" />This is now a task</p>)}

        {msg.reactions?.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {msg.reactions.map((r, i) => (
              <button key={i} type="button" onClick={() => onReact(msg.id, r.emoji)} className="flex items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-0.5 text-2xs text-fg-2 hover:border-line-strong">
                {r.emoji} {r.count > 1 && <span>{r.count}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {canOpen && (
        <button
          type="button"
          onClick={() => onMenu(msg)}
          className="absolute right-3 top-0 rounded-md border border-line bg-surface p-1 text-fg-3 opacity-0 shadow-pop transition-opacity hover:text-fg focus-visible:opacity-100 group-hover:opacity-100 max-lg:sr-only"
          aria-label="Message options"
        >
          <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
