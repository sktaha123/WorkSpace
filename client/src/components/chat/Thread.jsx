import EmptyState from '../EmptyState';
import { Fragment, memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import toast from 'react-hot-toast';
import Message from './Message';
import LoadFailed from '../LoadFailed';
import { Spinner } from '../Brand';
import { messageTime, seenBy } from '../../utils/chat';

const AT_END = 80; // px from the end that still count as reading the newest message
const SHOW_JUMP = 300;
const LOAD_OLDER = 600; // px from the top: fetched before the person gets there
const QUOTE_PAGES = 10;
const OPENING_MS = 1500; // what comes in this soon after opening is part of opening: no gliding

const dayOf = (message) => new Date(message.created_at).toDateString();
const dayLabel = (message) => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const day = dayOf(message);
  if (day === new Date().toDateString()) return 'Today';
  if (day === yesterday.toDateString()) return 'Yesterday';
  return new Date(message.created_at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};

const Skeleton = () => (
  <div role="status" aria-label="Loading messages" className="space-y-3 px-4">
    {['h-9 w-1/2', 'h-14 w-2/3', 'ml-auto h-9 w-2/5', 'h-9 w-3/5', 'ml-auto h-14 w-1/2'].map((shape) => <span key={shape} className={`skeleton-shimmer block max-w-sm !rounded-[20px] ${shape}`} />)}
  </div>
);

/**
 * The messages of a conversation, and where they are scrolled to.
 *
 * `newFrom`: the first message that arrived since the person last looked; a line is drawn above it.
 * `mayWrite`: this person can write here.
 * `direct`: a chat of two, where nobody has to be named.
 * `pinned`: the ids of the pinned messages, a Set.
 * `older`: { more, loading, failed } for the messages before the first one here. `onOlder` fetches them and resolves to
 * whether there may be even more. `target`: { id, at }, a message to go to, however far back; `onArrived` is called once
 * it was tried. `onOpenTask`: only for who may see every task. `team`: { person(id), mayOpen(task), open(id) } for shared tasks.
 * `onMenu`, `onReact`, `onOpenPhoto`, `onOpenTask`, `onVote`, `onOlder`, `onArrived`, `onRetry` and `team` must not change between renders.
 */
function Thread({ chatId, direct, mayWrite, messages, me, seen, pinned, newFrom, loading, failed, older, target, onArrived, onOlder, onRetry, onMenu, onReact, onOpenPhoto, onOpenTask, onVote, team }) {
  const area = useRef(null);
  const line = useRef(null);
  const [away, setAway] = useState(false); // far enough from the end to offer a way back
  const [below, setBelow] = useState(0); // messages of others that arrived below what is on the screen
  const bars = useRef(null); // as high as the header and the message field that lie over the conversation
  const at = useRef({ end: true, gliding: false, lastTop: 0 }); // `lastTop`: how far down the newest message starts
  const shown = useRef({}); // what was on the screen after the last render

  const topOf = (id) => document.getElementById(`message-${id}`)?.offsetTop ?? null;
  const measure = () => {
    const el = area.current;
    const left = el.scrollHeight - el.scrollTop - el.clientHeight;
    at.current.lastTop = topOf(shown.current.last);
    if (left < AT_END) at.current.gliding = false;
    at.current.end = left < AT_END || at.current.gliding;
    setAway(left > SHOW_JUMP && !at.current.gliding);
    if (at.current.end) setBelow(0);
  };
  const toEnd = (smooth) => {
    const el = area.current;
    at.current.end = true;
    at.current.gliding = Boolean(smooth);
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    measure();
  };

  const last = messages.at(-1);
  useLayoutEffect(() => {
    const before = shown.current;
    const same = before.chatId === chatId && before.last;
    shown.current = { chatId, last: last?.id, newFrom, since: same ? before.since : Date.now() };
    if (!last) return;
    const el = area.current;
    const lineIsNew = newFrom && line.current && (!same || before.newFrom !== newFrom);
    if (lineIsNew) {
      at.current.gliding = false;
      // Not measured on the screen: a page that is sliding in is drawn smaller.
      const place = () => { if (line.current) { el.scrollTop = line.current.offsetTop - parseFloat(getComputedStyle(el).scrollPaddingTop); measure(); } };
      place();
      // A glide that was under way still moves the page a little in the next frame.
      requestAnimationFrame(() => { place(); requestAnimationFrame(place); });
    } else if (!same) {
      toEnd(false);
    } else {
      // Something came in above, such as older messages: stay with the ones on the screen.
      const top = topOf(before.last);
      if (!at.current.end && top !== null && at.current.lastTop !== null && top !== at.current.lastTop) el.scrollTop += top - at.current.lastTop;
      if (before.last !== last.id) {
        const from = messages.findIndex((m) => m.id === before.last);
        const arrived = from === -1 ? [last] : messages.slice(from + 1);
        if (arrived.some((m) => m.sender_id === me) || at.current.end) toEnd(Date.now() - before.since > OPENING_MS);
        else setBelow((n) => n + arrived.length);
      } else if (at.current.end && !at.current.gliding) toEnd(false);
      measure();
    }
  }, [chatId, last, newFrom, messages, me, older.more]);

  // The keyboard, a reply or chosen photos take room below: the newest message stays in sight.
  useEffect(() => {
    const observer = new ResizeObserver(() => { if (!area.current) return; if (at.current.end && !at.current.gliding) toEnd(false); else measure(); });
    observer.observe(area.current);
    observer.observe(bars.current);
    return () => observer.disconnect();
  }, []);

  const wantOlder = () => { if (messages.length && older.more && !older.loading && !older.failed && area.current.scrollTop < LOAD_OLDER) onOlder(); };
  const onScroll = () => { measure(); wantOlder(); };
  // Whoever takes hold of the page decides where it goes.
  const release = () => { at.current.gliding = false; };

  /** Goes to a message, fetching older ones until it is here. `from`: when it was sent, if known, to fetch them in one go. */
  const goTo = async (id, from) => {
    const find = () => document.getElementById(`message-${id}`);
    const near = Boolean(find());
    let more = older.more;
    for (let page = 0; !find() && more && page < QUOTE_PAGES; page += 1) {
      more = await onOlder(from);
      await new Promise((resolve) => { requestAnimationFrame(() => setTimeout(resolve, 0)); });
    }
    const el = find();
    if (!el) { toast(from ? 'That message did not load.' : 'That message is further back.'); return; }
    release();
    at.current.end = false;
    // A long glide would be cut short by the next older page.
    el.scrollIntoView({ behavior: near && !from ? 'smooth' : 'auto', block: 'center' });
    el.classList.add('bg-surface-2');
    setTimeout(() => el.classList.remove('bg-surface-2'), 1400);
  };

  const latestGoTo = useRef(goTo);
  useEffect(() => { latestGoTo.current = goTo; });
  const { id: targetId, at: targetAt } = target || {};
  useEffect(() => {
    if (!targetId) return undefined;
    // After the conversation has found its own place.
    const timer = setTimeout(() => latestGoTo.current(targetId, targetAt).finally(onArrived), 60);
    return () => clearTimeout(timer);
  }, [targetId, targetAt, onArrived]);

  return (
    <div className="relative h-full">
      <span ref={bars} aria-hidden="true" className="invisible absolute left-0 top-0 h-[calc(var(--chat-top)+var(--chat-bottom))] w-px" />
      <div ref={area} onScroll={onScroll} onWheel={release} onTouchStart={release} onPointerDown={release} data-lenis-prevent role="region" aria-label="Messages" className="scrollbar-thin h-full overflow-y-auto overscroll-contain scroll-pb-[calc(var(--chat-bottom)+0.75rem)] scroll-pt-[calc(var(--chat-top)+0.75rem)] [overflow-anchor:none]">
        <div className="flex min-h-full flex-col justify-end pb-[calc(var(--chat-bottom)+0.75rem)] pt-[calc(var(--chat-top)+0.5rem)]">
        {loading && (failed ? <LoadFailed onRetry={onRetry} /> : <Skeleton />)}
        {messages.length === 0 && !loading && (
          <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
            <EmptyState scene="chat" title={chatId ? 'No messages yet' : 'No conversation open'} description={chatId ? (mayWrite ? 'Write the first one below.' : 'News from the company shows up here.') : 'Choose a channel or a person.'} />
          </div>
        )}

        {older.more && messages.length > 0 && (
          <div className="flex h-11 items-center justify-center">
            {older.failed
              ? <button type="button" onClick={() => onOlder()} className="px-4 py-2 text-xs font-medium text-accent-text">Older messages did not load. Try again</button>
              : <span role="status" aria-label="Loading older messages"><Spinner className="w-4" /></span>}
          </div>
        )}

        {messages.map((msg, i) => {
          const before = messages[i - 1];
          const newDay = !before || dayOf(before) !== dayOf(msg);
          const isNew = msg.id === newFrom;
          const after = messages[i + 1];
          const followed = Boolean(after) && after.sender_id === msg.sender_id && !after.reply && after.id !== newFrom && dayOf(after) === dayOf(msg);
          const mine = msg.sender_id === me;
          const isSeen = (m) => mine && seenBy(seen, m).length > 0;
          return (
            <Fragment key={msg.id}>
              {newDay && (
                <p className="pb-0.5 pt-5 text-center text-2xs font-medium text-fg-3">{dayLabel(msg)}</p>
              )}
              {isNew && (
                <div ref={line} role="separator" aria-label="New messages" className="flex justify-center pb-0.5 pt-4">
                  <span className="rounded-full bg-accent-soft px-3 py-1 text-2xs font-medium text-accent-text">New messages</span>
                </div>
              )}
              <Message
                msg={msg}
                direct={direct}
                me={me}
                grouped={!newDay && !isNew && before.sender_id === msg.sender_id && !msg.reply}
                followed={followed}
                quiet={followed && !after._unsent && messageTime(after) === messageTime(msg) && isSeen(after) === isSeen(msg)}
                seen={isSeen(msg)}
                pinned={pinned.has(msg.id)}
                onMenu={onMenu}
                onReact={onReact}
                onOpenQuote={goTo}
                onOpenPhoto={onOpenPhoto}
                onOpenTask={onOpenTask}
                onVote={onVote}
                team={team}
              />
            </Fragment>
          );
        })}
        </div>
      </div>

      {away && messages.length > 0 && (
        <button
          type="button"
          onClick={() => toEnd(true)}
          aria-label={below ? `Go to the latest message, ${below} new` : 'Go to the latest message'}
          className="ws-glass absolute bottom-[calc(var(--chat-bottom)+0.5rem)] right-3 flex h-11 min-w-11 animate-fade-in items-center justify-center gap-1.5 rounded-full border border-line px-3 text-fg shadow-pop active:opacity-70 sm:right-4"
        >
          {below > 0 && <span className="text-xs font-medium">{below > 99 ? '99+' : below} new</span>}
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export default memo(Thread);
