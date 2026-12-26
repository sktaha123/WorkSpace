import { AtSign, BellOff, UsersRound } from 'lucide-react';
import ChatFace, { PersonFace } from './ChatFace';
import LoadFailed from '../LoadFailed';
import AlertsPrompt from './AlertsPrompt';
import SearchInput from '../SearchInput';
import { useIsPhone } from '../../hooks/useIsPhone';
import { messageText, shortTime } from '../../utils/chat';

const sentAt = (chat) => chat.last_message?.created_at || '';

const LIST = { true: 'ws-section mx-4 divide-y divide-line sm:mx-6', false: 'space-y-0.5 px-2' };

function Row({ icon, name, message, unread = 0, mentioned = false, muted = false, active = false, onClick }) {
  return (
    <li>
      <button type="button" onClick={onClick} aria-current={active || undefined} className={`relative flex min-h-[68px] w-full items-center gap-3.5 px-4 py-2.5 text-left transition-colors active:bg-fg/5 lg:min-h-16 lg:gap-3 lg:rounded-xl lg:px-2.5 ${active ? 'bg-surface' : 'lg:hover:bg-fg/5'}`}>
        {icon}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-3">
            <span className={`min-w-0 flex-1 truncate text-sm text-fg ${unread ? 'font-semibold' : 'font-medium'}`}>{name}</span>
            {muted && <BellOff className="h-3.5 w-3.5 shrink-0 self-center text-fg-3" role="img" aria-label="Muted" />}
            {message?.at && <span className={`shrink-0 text-2xs tabular-nums ${unread && !muted ? 'text-accent-text' : 'text-fg-3'}`}>{shortTime(message.at)}</span>}
          </span>
          <span className="mt-0.5 flex items-center gap-3">
            <span className={`min-w-0 flex-1 truncate text-sm ${unread ? 'text-fg-2' : 'text-fg-3'}`}>{message?.text}</span>
            {mentioned && <AtSign className="-mr-1.5 h-4 w-4 shrink-0 text-accent-text" role="img" aria-label="You were mentioned" />}
            {unread > 0 && (
              <span className={`flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-2xs font-medium tabular-nums ${muted ? 'bg-surface-2 text-fg-2' : 'bg-accent text-accent-fg'}`}>
                {unread > 99 ? '99+' : unread}<span className="sr-only"> unread</span>
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}

/** Every conversation, newest first, with its last message: the whole page on phones, a column beside the open one (`activeId`) on computers. People without one yet come after, and `results`: messages with the words searched for. */
export default function ConversationList({ state, chats, members, me, company, activeId, online, typing, muted, query, onQuery, results, onOpen, onOpenPerson, onNewGroup, writesNews, onRetry }) {
  const isPhone = useIsPhone();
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
  // A direct chat nobody wrote in yet is just a person. Announcements show once there is one, and before that to who can write it.
  const conversations = chats
    .filter((c) => (c.last_message !== null || (c.type === 'ANNOUNCEMENT' ? writesNews : c.type !== 'DIRECT')) && matches(c.name))
    .sort((a, b) => new Date(sentAt(b) || 0) - new Date(sentAt(a) || 0));
  const talking = new Set(chats.filter((c) => c.type === 'DIRECT' && c.last_message !== null).map((c) => c.recipient_user_id));
  const others = members.filter((m) => !talking.has(m.user_id) && matches(m.profiles?.name));

  return (
    <section className="scrollbar-thin flex min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-6 lg:w-80 lg:flex-none lg:border-r lg:border-line" aria-label="Conversations" data-lenis-prevent>
      {isPhone && (
        <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-4 sm:px-6">
          <h1 className="text-4xl font-medium leading-none tracking-[-0.05em] text-fg">Chat</h1>
          {onNewGroup && <button type="button" onClick={onNewGroup} className="ws-btn-secondary min-h-11 shrink-0 !rounded-full !px-4"><UsersRound className="h-4 w-4" aria-hidden="true" />New group</button>}
        </div>
      )}
      {state === 'failed' ? <LoadFailed onRetry={onRetry} /> : state === 'loading' ? (
        <div role="status" aria-label="Loading conversations">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex min-h-[68px] items-center gap-3.5 px-4 sm:px-6">
              <span className="skeleton-shimmer h-10 w-10 shrink-0 rounded-full" />
              <span className="flex-1 space-y-2"><span className="skeleton-shimmer block h-3.5 w-1/3" /><span className="skeleton-shimmer block h-3 w-2/3" /></span>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="px-4 pb-4 sm:px-6 lg:flex lg:items-center lg:gap-1 lg:px-3 lg:py-3">
            <div className="min-w-0 flex-1"><SearchInput value={query} onChange={onQuery} placeholder="Find a person or message" inputClassName="!rounded-full !border-transparent !bg-surface focus:!border-line-strong" /></div>
            {!isPhone && onNewGroup && <button type="button" onClick={onNewGroup} aria-label="New group" title="New group" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg-2 hover:bg-surface-2 hover:text-fg"><UsersRound className="h-[18px] w-[18px]" aria-hidden="true" /></button>}
          </div>
          {isPhone && <AlertsPrompt />}
          {conversations.length > 0 && (
            <ul className={LIST[isPhone]}>
              {conversations.map((chat) => (
                <Row
                  key={chat.id}
                  icon={<ChatFace chat={chat} company={company} online={online.has(chat.recipient_user_id)} />}
                  active={chat.id === activeId}
                  name={chat.name || 'general'}
                  message={last(chat)}
                  unread={chat.unread}
                  mentioned={chat.unread > 0 && chat.mentioned}
                  muted={muted(chat.id)}
                  onClick={() => onOpen(chat)}
                />
              ))}
            </ul>
          )}
          {others.length > 0 && (
            <>
              <h2 className="px-4 pb-2 pt-6 text-sm font-medium text-fg-2 sm:px-6 lg:text-xs">Start a conversation</h2>
              <ul className={LIST[isPhone]}>
                {others.map((m) => (
                  <Row key={m.user_id} active={Boolean(activeId) && chats.some((c) => c.id === activeId && c.recipient_user_id === m.user_id)} icon={<PersonFace name={m.profiles?.name} src={m.profiles?.avatar_url} online={online.has(m.user_id)} />} name={m.profiles?.name || 'Team member'} message={{ text: m.profiles?.username ? `@${m.profiles.username}` : '' }} onClick={() => onOpenPerson(m.user_id, m.profiles?.name || 'Member')} />
                ))}
              </ul>
            </>
          )}
          {conversations.length === 0 && others.length === 0 && !query.trim() && <p className="px-4 py-10 text-center text-sm text-fg-3">Nobody to write to yet.</p>}
          {results}
        </>
      )}
    </section>
  );
}
