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

/** When it was sent, at the end of the last line when there is room. `quiet`: the next message says the same. */
const Meta = ({ msg, isMe, seen, pinned, quiet }) => (quiet && !pinned && !msg.edited_at && !msg._unsent ? <span className="sr-only">{messageTime(msg)}</span> : (
  <span className="float-right -mb-0.5 ml-3 mt-1.5 flex items-center text-2xs tabular-nums text-fg-3">
    {pinned && <Pin className="mr-1.5 h-3 w-3" role="img" aria-label="Pinned" />}
    {msg.edited_at && !msg.deleted_at && <span className="mr-1.5">edited</span>}
    <span>{messageTime(msg)}</span>
    {isMe && !msg.deleted_at && <Tick msg={msg} seen={seen} />}
  </span>
));

/**
 * One message: mine on the right, those of others on the left, with who wrote it unless the chat is `direct`.
 * `grouped` and `followed`: the message before or after it is of the same person and belongs with it.
 * Press and hold (phones) or the button that shows on hover opens what can be done with it.
 */
export default function Message({ msg, me, direct, grouped, followed, quiet, seen, pinned, onMenu, onReact, onOpenQuote, onOpenPhoto, onOpenTask, onVote, team }) {
  const isPhone = useIsPhone();
  const isMe = msg.sender_id === me;
  const sender = msg.sender || {};
  const name = sender.name || 'Team member';
  const canOpen = msg._unsent !== 'sending';
  const hold = useLongPress(isPhone && canOpen ? () => onMenu(msg) : null);
  const named = !isMe && !direct;
  const hasFile = Boolean(msg.file_url || msg.file_meta) && !msg.deleted_at;
  const task = !msg.deleted_at && msg.shared_task;
  const poll = !msg.deleted_at && msg.poll;
  const card = task || poll;
  // A photo reaches almost to the edge; words keep their distance.
  const wide = hasFile || card;
  // A photo without words fills its bubble and carries the time itself.
  const bare = hasFile && !msg.content && !msg.reply && !msg.task_id && !msg._unsent && msg.file_url && msg.file_meta?.type?.startsWith('image/');
  const words = !card && (msg.deleted_at || msg.content);
  const inset = wide ? 'px-2.5' : '';
  // Messages of one person in a row hold together: the corners between them are small.
  const corner = isMe
    ? `${grouped ? 'rounded-tr-md' : ''} ${followed ? 'rounded-br-md' : ''}`
    : `${grouped ? 'rounded-tl-md' : ''} ${followed ? 'rounded-bl-md' : ''}`;
  const meta = <Meta msg={msg} isMe={isMe} seen={seen} pinned={pinned} quiet={quiet} />;

  return (
    <div
      id={`message-${msg.id}`}
      {...hold}
      onContextMenu={isPhone && canOpen ? (e) => e.preventDefault() : undefined}
      className={`group ${msg._at || msg._unsent ? 'msg-pop-in' : ''} relative flex items-end gap-2 px-3 transition-colors duration-300 max-lg:select-none max-lg:[-webkit-touch-callout:none] sm:px-4 ${isMe ? 'flex-row-reverse' : ''} ${grouped ? 'pt-0.5' : 'pt-3.5'}`}
    >
      {named && <div className="w-7 shrink-0">{!followed && <Avatar name={name} src={sender.avatar_url} size="sm" />}</div>}

      <div className={`flex min-w-0 max-w-[82%] flex-col lg:max-w-[min(70%,36rem)] ${isMe ? 'items-end' : 'items-start'}`}>
        <p className={named && !grouped ? 'mb-1 max-w-full truncate px-3 text-xs font-medium text-fg-2' : 'sr-only'}>{isMe ? 'You' : name}</p>
        <div className={`relative max-w-full rounded-[20px] text-sm leading-relaxed ${corner} ${bare ? 'p-[3px]' : wide ? 'p-1' : 'px-3.5 py-2'} ${isMe ? 'ws-mine-ink bg-mine' : 'bg-theirs'} text-fg ${msg._unsent === 'sending' ? 'msg-sending' : ''}`}>
          {msg.reply && !msg.deleted_at && <div className={wide ? 'px-2.5 pb-1 pt-1.5' : 'mb-1'}><Quote reply={msg.reply} me={me} onClick={() => onOpenQuote(msg.reply.id)} /></div>}
          {hasFile && <Attachment msg={msg} mine={isMe} onOpen={onOpenPhoto} />}
          {task && <TaskCard task={task} person={team.person(task.assigned_to)} onOpen={team.mayOpen(task) ? team.open : null} />}
          {poll && <PollCard question={msg.content} poll={poll} me={me} nameOf={(id) => team.person(id)?.name || 'Team member'} onVote={msg._unsent ? null : (option) => onVote(msg, option)} />}
          {words
            ? <p className={`flow-root whitespace-pre-wrap break-words ${inset} ${wide ? 'pb-1 pt-0.5' : ''} ${msg.deleted_at ? 'italic text-fg-3' : ''}`}><span>{msg.deleted_at ? messageText(msg) : <Words msg={msg} me={me} />}</span>{meta}</p>
            : <p className={bare ? 'pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/55 px-2 pb-1 text-white [--ws-accent-text:#ffd9d6] [--ws-fg-3:#fff] [&>span]:ml-0' : '-mt-1 flow-root px-2.5 pb-1'}>{meta}</p>}
          {msg.task_id && !msg.deleted_at && (onOpenTask
            ? <button type="button" onClick={() => onOpenTask(msg.task_id)} className={`flex min-h-9 items-center gap-1.5 text-xs font-medium text-fg hover:underline ${inset}`}><TasksIcon className="h-4 w-4 shrink-0" />Open the task</button>
            : <p className={`flex min-h-7 items-center gap-1.5 text-xs text-fg-2 ${inset}`}><TasksIcon className="h-4 w-4 shrink-0" />This is now a task</p>)}
        </div>

        {msg.reactions?.length > 0 && (
          <div className={`relative -mt-1.5 flex flex-wrap gap-1 px-2.5 ${isMe ? 'justify-end' : ''}`}>
            {msg.reactions.map((r, i) => (
              <button key={i} type="button" onClick={() => onReact(msg.id, r.emoji)} className="flex items-center gap-1 rounded-full bg-surface-3 px-2 py-0.5 text-2xs text-fg-2 ring-2 ring-canvas hover:text-fg">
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
