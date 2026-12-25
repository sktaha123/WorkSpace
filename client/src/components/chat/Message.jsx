import { Check, CheckCheck, Clock, MoreHorizontal, Pin } from 'lucide-react';
import Avatar from '../ui/Avatar';
import Attachment from './Attachment';
import TaskCard from './TaskCard';
import PollCard from './PollCard';
import { TasksIcon } from '../Icons';
import useLongPress from '../../hooks/useLongPress';
import { useIsPhone } from '../../hooks/useIsPhone';
import { splitMentions } from '../../utils/mentions';
import { splitLinks } from '../../utils/links';
import { messageText, messageTime } from '../../utils/chat';

const Tick = ({ msg, seen }) => {
  if (msg._unsent === 'failed') return <span className="ml-1.5 font-medium text-bad">Not sent</span>;
  if (msg._unsent === 'waiting') return <span className="ml-1.5"><Clock className="mr-1 inline h-3 w-3" aria-hidden="true" />Waiting to send</span>;
  const [Icon, label, tone] = msg._unsent ? [Clock, 'Sending', ''] : seen ? [CheckCheck, 'Seen', 'text-accent-text'] : [Check, 'Sent', ''];
  return <Icon className={`ml-1 h-3.5 w-3.5 ${tone}`} role="img" aria-label={label} />;
};

/** The message a reply answers, in one line. */
export function Quote({ reply, me, onClick }) {
  const inside = reply.gone
    ? <span className="italic">Message not available</span>
    : <><span className="font-medium text-fg">{reply.sender_id === me ? 'You' : reply.name}</span> {reply.text}</>;
  const look = 'block max-w-full truncate border-l-2 border-accent-text/60 pl-2 text-left text-xs leading-5 text-fg-2';
  return reply.gone || !onClick
    ? <span className={look}>{inside}</span>
    : <button type="button" onClick={onClick} className={`${look} hover:text-fg`}>{inside}</button>;
}

/** A text with its links, email addresses and phone numbers ready to tap. */
const Linked = ({ text }) => splitLinks(text).map((piece, i) => (typeof piece === 'string'
  ? piece
  : <a key={i} href={piece.href} {...(piece.href.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' })} draggable="false" className="break-words underline decoration-fg-3 underline-offset-2 hover:decoration-fg">{piece.text}</a>));

/** The words of a message, with the people it mentions standing out, most of all the reader. */
export function Words({ msg, me }) {
  const mentions = msg.mentions || [];
  const mine = mentions.find((m) => m.id === me)?.name;
  return splitMentions(msg.content || '', mentions.map((m) => m.name)).map((piece, i) => (typeof piece === 'string'
    ? <Linked key={i} text={piece} />
    : <span key={i} className={`font-medium text-accent-text ${piece.name === mine ? 'rounded bg-accent-text/15 px-0.5' : ''}`}>@{piece.name}</span>));
}

/** When it was sent, at the end of the last line when there is room. */
const Meta = ({ msg, isMe, seen, pinned }) => (
  <span className={`float-right -mb-0.5 ml-3 mt-1.5 flex items-center text-2xs ${isMe ? 'text-fg-2' : 'text-fg-3'}`}>
    {pinned && <Pin className="mr-1.5 h-3 w-3" role="img" aria-label="Pinned" />}
    {msg.edited_at && !msg.deleted_at && <span className="mr-1.5">edited</span>}
    <span className="font-mono">{messageTime(msg)}</span>
    {isMe && !msg.deleted_at && <Tick msg={msg} seen={seen} />}
  </span>
);

/**
 * One message: mine on the right, those of others on the left, with who wrote it unless the chat is `direct`.
 * Press and hold (phones) or the button that shows on hover opens what can be done with it.
 */
export default function Message({ msg, me, direct, grouped, seen, pinned, onMenu, onReact, onOpenQuote, onOpenPhoto, onOpenTask, onVote, team }) {
  const isPhone = useIsPhone();
  const isMe = msg.sender_id === me;
  const sender = msg.sender || {};
  const name = sender.name || 'Team member';
  const canOpen = msg._unsent !== 'sending';
  const hold = useLongPress(isPhone && canOpen ? () => onMenu(msg) : null);
  const named = !isMe && !direct;
  const hasFile = Boolean(msg.file_url || msg.file_meta) && !msg.deleted_at;
  const task = !msg.deleted_at && msg.shared_task;
  // A photo reaches almost to the edge; words keep their distance.
  const poll = !msg.deleted_at && msg.poll;
  const wide = hasFile || task || poll;
  const inset = wide ? 'px-2' : '';
  const corner = grouped ? '' : isMe ? 'rounded-tr-sm' : 'rounded-tl-sm';

  return (
    <div
      id={`message-${msg.id}`}
      {...hold}
      onContextMenu={isPhone && canOpen ? (e) => e.preventDefault() : undefined}
      className={`group ${msg._at || msg._unsent ? 'msg-pop-in' : ''} relative flex gap-2 px-3 transition-colors duration-300 max-lg:select-none max-lg:[-webkit-touch-callout:none] sm:px-4 ${isMe ? 'flex-row-reverse' : ''} ${grouped ? 'py-px' : 'mt-2.5 py-px'}`}
    >
      {named && <div className="w-7 shrink-0">{!grouped && <Avatar name={name} src={sender.avatar_url} size="sm" />}</div>}

      <div className={`flex min-w-0 max-w-[82%] flex-col lg:max-w-[min(70%,36rem)] ${isMe ? 'items-end' : 'items-start'}`}>
        <div className={`max-w-full rounded-3xl text-sm leading-relaxed ${corner} ${wide ? 'px-1 pb-1' : 'px-3 py-1.5'} ${isMe ? 'bg-mine' : 'bg-theirs'} ${msg._unsent === 'sending' ? 'msg-sending' : ''}`}>
          <p className={named && !grouped ? `truncate text-xs font-semibold leading-5 text-fg-2 ${wide ? 'px-2 pt-1' : ''}` : 'sr-only'}>{isMe ? 'You' : name}</p>
          {msg.reply && !msg.deleted_at && <div className={wide ? 'px-2 pt-1' : 'mb-0.5'}><Quote reply={msg.reply} me={me} onClick={() => onOpenQuote(msg.reply.id)} /></div>}
          {hasFile && <Attachment msg={msg} mine={isMe} onOpen={onOpenPhoto} />}
          {task && <TaskCard task={task} person={team.person(task.assigned_to)} onOpen={team.mayOpen(task) ? team.open : null} />}
          {poll && <PollCard question={msg.content} poll={poll} me={me} nameOf={(id) => team.person(id)?.name || 'Team member'} onVote={msg._unsent ? null : (option) => onVote(msg, option)} />}
          <p className={`flow-root whitespace-pre-wrap break-words ${inset} ${msg.deleted_at ? 'italic text-fg-3' : 'text-fg'}`}>
            <span>{msg.deleted_at ? messageText(msg) : task || poll ? null : <Words msg={msg} me={me} />}</span>
            <Meta msg={msg} isMe={isMe} seen={seen} pinned={pinned} />
          </p>
          {msg.task_id && !msg.deleted_at && (onOpenTask
            ? <button type="button" onClick={() => onOpenTask(msg.task_id)} className={`flex min-h-9 items-center gap-1.5 text-xs font-medium text-fg hover:underline ${inset}`}><TasksIcon className="h-4 w-4 shrink-0" />Open the task</button>
            : <p className={`flex min-h-7 items-center gap-1.5 text-xs text-fg-2 ${inset}`}><TasksIcon className="h-4 w-4 shrink-0" />This is now a task</p>)}
        </div>

        {msg.reactions?.length > 0 && (
          <div className={`relative -mt-1 flex flex-wrap gap-1 px-2 ${isMe ? 'justify-end' : ''}`}>
            {msg.reactions.map((r, i) => (
              <button key={i} type="button" onClick={() => onReact(msg.id, r.emoji)} className="flex items-center gap-1 rounded-full border border-line-strong bg-surface px-2 py-0.5 text-2xs text-fg-2 hover:bg-surface-2">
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
          className="flex h-8 w-8 shrink-0 items-center justify-center self-center rounded-lg text-fg-3 opacity-0 transition-opacity hover:bg-surface-2 hover:text-fg focus-visible:opacity-100 group-hover:opacity-100 max-lg:sr-only"
          aria-label="Message options"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
