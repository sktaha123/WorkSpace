import { useState } from 'react';
import Avatar from './ui/Avatar';
import { noticeKind, noticeWords } from '../utils/noticeKinds';
import { shortAgo } from '../utils/shortAgo';
import { ago } from '../utils/ago';

const MARK = { ok: 'bg-ok text-canvas', warn: 'bg-warn text-canvas', bad: 'bg-bad text-canvas' };

/** One notification, as a button: who, what they did in one sentence, how long ago, and the photo of the work. */
export default function NoticeRow({ notice, unread, onOpen, className = '' }) {
  const [broken, setBroken] = useState(false);
  const [Icon, tone] = noticeKind(notice);
  const { bold, text } = noticeWords(notice);
  const { actor, meta, company } = notice;
  const person = actor?.name || actor?.username || meta?.who;
  return (
    <button type="button" onClick={onOpen} className={`relative flex min-w-0 flex-1 items-center gap-3 text-left active:opacity-60 ${className}`}>
      {unread && <span className="absolute left-1 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-accent-text"><span className="sr-only">New</span></span>}
      <span className="relative shrink-0">
        <Avatar name={person || company?.name || 'Goalstrand'} src={person ? actor?.avatar_url : company?.logo} square={!person} className="!h-11 !w-11 !text-sm" />
        <span className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-surface ${MARK[tone] || 'bg-fg-3 text-canvas'}`}>
          <Icon className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
        </span>
      </span>
      <span className="line-clamp-3 min-w-0 flex-1 break-words text-sm leading-snug text-fg">
        {bold && <strong className="font-semibold">{bold}</strong>}{text}{' '}
        <time dateTime={notice.created_at} title={ago(notice.created_at)} className="whitespace-nowrap text-fg-3">{shortAgo(notice.created_at)}</time>
      </span>
      {notice.photo && !broken && <img src={notice.photo} alt="Photo of the work" loading="lazy" decoding="async" onError={() => setBroken(true)} className="h-11 w-11 shrink-0 rounded-lg object-cover" />}
    </button>
  );
}
