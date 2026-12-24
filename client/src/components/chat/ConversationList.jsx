import { useState } from 'react';
import { AtSign, Hash } from 'lucide-react';
import Avatar from '../ui/Avatar';
import LoadFailed from '../LoadFailed';
import AlertsPrompt from './AlertsPrompt';
import SearchInput from '../SearchInput';
import { messageText } from '../../utils/chat';

const timeOf = (value) => {
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const days = (now - date) / 86400000;
  return date.toLocaleDateString(undefined, days < 6 ? { weekday: 'short' } : { day: 'numeric', month: 'short' });
};

const sentAt = (chat) => chat.last_message?.created_at || '';

function Row({ icon, name, message, unread = 0, mentioned = false, onClick }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex min-h-[68px] w-full items-center gap-3.5 px-4 py-2.5 text-left active:bg-surface-2 sm:px-6">
        {icon}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-3">
            <span className={`min-w-0 flex-1 truncate text-sm text-fg ${unread ? 'font-semibold' : 'font-medium'}`}>{name}</span>
            {message?.at && <span className={`shrink-0 font-mono text-2xs ${unread ? 'text-accent-text' : 'text-fg-3'}`}>{timeOf(message.at)}</span>}
          </span>
          <span className="mt-0.5 flex items-center gap-3">
            <span className={`min-w-0 flex-1 truncate text-sm ${unread ? 'text-fg-2' : 'text-fg-3'}`}>{message?.text}</span>
            {mentioned && <AtSign className="-mr-1.5 h-4 w-4 shrink-0 text-accent-text" role="img" aria-label="You were mentioned" />}
            {unread > 0 && (
              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 font-mono text-2xs text-accent-fg">
                {unread > 99 ? '99+' : unread}<span className="sr-only"> unread</span>
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}

/** Phones: every conversation, newest first, with its last message. People without one yet come after. */
export default function ConversationList({ state, chats, members, me, online, typing, onOpen, onOpenPerson, onRetry }) {
  const [query, setQuery] = useState('');
  const matches = (name) => String(name || '').toLowerCase().includes(query.trim().toLowerCase());
  const personOf = (id) => members.find((m) => m.user_id === id)?.profiles;

  const last = (chat) => {
    const m = chat.last_message;
    const writing = typing[chat.id];
    if (writing?.length) return { text: chat.type === 'DIRECT' ? 'Typing…' : `${writing.map((name) => name.split(' ')[0]).join(', ')} ${writing.length === 1 ? 'is' : 'are'} typing…`, at: m?.created_at };
    if (!m) return { text: m === null ? 'No messages yet' : '' };
    if (m._unsent && m._unsent !== 'sending') return { text: `${m._unsent === 'failed' ? 'Not sent' : 'Waiting to send'}: ${messageText(m)}`, at: m.created_at };
    const sender = m.sender_id === me ? 'You' : chat.type === 'DIRECT' ? null : personOf(m.sender_id)?.name?.split(' ')[0];
    return { text: `${sender ? `${sender}: ` : ''}${messageText(m)}`, at: m.created_at };
  };
  const face = (name, src, id) => (
    <span className="relative shrink-0">
      <Avatar name={name} src={src} size="lg" />
      {online.has(id) && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-ok ring-2 ring-canvas" title="Online" />}
    </span>
  );

  // A direct chat nobody wrote in yet is just a person.
  const conversations = chats
    .filter((c) => (c.type !== 'DIRECT' || c.last_message !== null) && matches(c.name))
    .sort((a, b) => new Date(sentAt(b) || 0) - new Date(sentAt(a) || 0));
  const talking = new Set(chats.filter((c) => c.type === 'DIRECT' && c.last_message !== null).map((c) => c.recipient_user_id));
  const others = members.filter((m) => !talking.has(m.user_id) && matches(m.profiles?.name));

  return (
    <section className="flex min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-6" aria-label="Conversations" data-lenis-prevent>
      <h1 className="px-4 pb-3 pt-4 font-display text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-fg sm:px-6">Chat</h1>
      {state === 'failed' ? <LoadFailed onRetry={onRetry} /> : state === 'loading' ? (
        <div role="status" aria-label="Loading conversations" className="divide-y divide-line border-t border-line">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex min-h-[68px] items-center gap-3.5 px-4 sm:px-6">
              <span className="skeleton-shimmer h-10 w-10 shrink-0 rounded-full" />
              <span className="flex-1 space-y-2"><span className="skeleton-shimmer block h-3.5 w-1/3" /><span className="skeleton-shimmer block h-3 w-2/3" /></span>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="px-4 pb-4 sm:px-6"><SearchInput value={query} onChange={setQuery} placeholder="Find a person or channel" /></div>
          <AlertsPrompt />
          {conversations.length > 0 && (
            <ul className="divide-y divide-line border-y border-line">
              {conversations.map((chat) => (
                <Row
                  key={chat.id}
                  icon={chat.type === 'DIRECT'
                    ? face(chat.name, chat.recipient?.avatar_url, chat.recipient_user_id)
                    : <span className="flex h-10 w-10 shrink-0 items-center justify-center text-fg-3"><Hash className="h-6 w-6" aria-hidden="true" /></span>}
                  name={chat.name || 'general'}
                  message={last(chat)}
                  unread={chat.unread}
                  mentioned={chat.unread > 0 && chat.mentioned}
                  onClick={() => onOpen(chat)}
                />
              ))}
            </ul>
          )}
          {others.length > 0 && (
            <>
              <h2 className="px-4 pb-1.5 pt-6 text-xs text-fg-3 sm:px-6">Start a conversation</h2>
              <ul className="divide-y divide-line border-y border-line">
                {others.map((m) => (
                  <Row key={m.user_id} icon={face(m.profiles?.name, m.profiles?.avatar_url, m.user_id)} name={m.profiles?.name || 'Team member'} message={{ text: m.profiles?.username ? `@${m.profiles.username}` : '' }} onClick={() => onOpenPerson(m.user_id, m.profiles?.name || 'Member')} />
                ))}
              </ul>
            </>
          )}
          {conversations.length === 0 && others.length === 0 && <p className="px-4 py-10 text-center text-sm text-fg-3">{query ? 'Nobody by that name.' : 'Nobody to write to yet.'}</p>}
        </>
      )}
    </section>
  );
}
