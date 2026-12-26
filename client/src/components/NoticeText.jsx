import { useAuth } from '../context/AuthContext';
import { noticeKind } from '../utils/noticeKinds';

const TILE = { ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad' };
const WORD = { ok: 'text-ok', warn: 'text-warn', bad: 'text-bad' };

/** One notification: a picture and a word for what kind it is, then what happened. `small`: in the list under the bell. */
export default function NoticeText({ notice, when, small = false }) {
  const { companies } = useAuth();
  const { name, Icon, tone } = noticeKind(notice);
  const company = companies.length > 1 && companies.find((c) => c.companies?.id === notice.company_id)?.companies?.name;
  return (
    <>
      <span className={`flex shrink-0 items-center justify-center rounded-xl ${small ? 'h-9 w-9' : 'h-11 w-11'} ${TILE[tone] || 'bg-surface-3 text-fg-2'}`}>
        <Icon className={small ? 'h-4 w-4' : 'h-5 w-5'} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-xs text-fg-3">
          <span className="min-w-0 flex-1 truncate"><span className={`font-medium ${WORD[tone] || 'text-fg-2'}`}>{name}</span>{company && <span> · {company}</span>}</span>
          <span className="shrink-0">{when}</span>
          {!notice.is_read && <span className="h-2 w-2 shrink-0 rounded-full bg-accent-text"><span className="sr-only">Unread</span></span>}
        </span>
        <span className={`mt-0.5 block break-words ${small ? 'text-sm' : 'text-base leading-snug'} ${notice.is_read ? 'text-fg-2' : 'font-semibold text-fg'}`}>{notice.title}</span>
        <span className={`mt-0.5 break-words text-fg-3 ${small ? 'line-clamp-2 text-xs leading-relaxed' : 'block text-sm leading-relaxed'}`}>{notice.message}</span>
      </span>
    </>
  );
}
