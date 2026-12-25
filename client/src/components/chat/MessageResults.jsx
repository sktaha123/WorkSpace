import { FileText } from 'lucide-react';
import Avatar from '../ui/Avatar';
import { Spinner } from '../Brand';
import { excerpt, pieces } from '../../utils/search';
import { shortTime } from '../../utils/chat';

const Marked = ({ text, words }) => pieces(text, words).map((p, i) => (p.hit ? <mark key={i} className="bg-transparent font-semibold text-fg">{p.text}</mark> : p.text));

function Picture({ message }) {
  const { file_meta: meta, file_url: url, sender } = message;
  if (url && meta?.type?.startsWith('image/')) return <img src={meta.preview || url} alt="" loading="lazy" decoding="async" className="h-10 w-10 shrink-0 rounded-lg bg-surface-2 object-cover" />;
  if (message.file_name) return <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-fg-3"><FileText className="h-5 w-5" aria-hidden="true" /></span>;
  return <Avatar name={sender.name} src={sender.avatar_url} size="lg" />;
}

/** The messages, photos and files with the words searched for. A tap goes to the message in its conversation. */
export default function MessageResults({ search, chats, me, onOpen }) {
  const { words, state, results, more, adding, next, retry } = search;
  if (state === 'idle') return null;
  const place = (message) => {
    const chat = chats.find((c) => c.id === message.chat_id);
    if (!chat) return 'Chat';
    return chat.type === 'DIRECT' ? chat.name : `#${chat.name || 'general'}`;
  };
  return (
    <section aria-label="Messages found">
      <h2 className="px-4 pb-1.5 pt-6 text-xs text-fg-3 sm:px-6 lg:px-2.5 lg:pb-1 lg:pt-3 lg:text-2xs">Messages</h2>
      <div role="status">
        {state === 'loading' && <p className="flex items-center gap-2 px-4 py-4 text-sm text-fg-3 sm:px-6 lg:px-2.5"><Spinner className="w-4" /> Searching</p>}
        {state === 'ready' && results.length === 0 && !more && <p className="px-4 py-4 text-sm text-fg-3 sm:px-6 lg:px-2.5">No message, photo or file has these words.</p>}
        {state === 'failed' && <p className="px-4 py-2 text-sm text-fg-3 sm:px-6 lg:px-2.5">The search did not work. <button type="button" onClick={retry} className="min-h-11 font-medium text-accent-text">Try again</button></p>}
      </div>
      {results.length > 0 && (
        <ul className="divide-y divide-line border-y border-line lg:border-y-0">
          {results.map((message) => (
            <li key={message.id}>
              <button type="button" onClick={() => onOpen(message)} className="flex min-h-[68px] w-full items-start gap-3.5 px-4 py-3 text-left transition-colors active:bg-surface-2 sm:px-6 lg:gap-2.5 lg:rounded-lg lg:px-2.5 lg:py-2.5 lg:hover:bg-surface-2/60">
                <span className="contents lg:hidden"><Picture message={message} /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-3">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{place(message)}</span>
                    <span className="shrink-0 font-mono text-2xs text-fg-3">{shortTime(message.created_at)}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-2 break-words text-sm text-fg-3 lg:text-xs">
                    {message.sender_id === me ? 'You' : (message.sender.name || 'Team member').split(' ')[0]}: {message.file_name && <><Marked text={message.file_name} words={words} />{message.content ? ', ' : ''}</>}
                    {message.content && <Marked text={excerpt(message.content, words)} words={words} />}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {more && (
        <button type="button" onClick={next} disabled={adding} className="flex min-h-11 w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium text-fg-2 hover:text-fg sm:px-6 lg:px-2.5">
          {adding && <Spinner className="w-4" />} Show older ones
        </button>
      )}
    </section>
  );
}
