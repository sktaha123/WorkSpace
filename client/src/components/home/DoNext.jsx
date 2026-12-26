import EmptyState from '../EmptyState';
import { Link } from 'react-router-dom';
import { DO_NEXT_LIMIT } from './homeData';

function DoNextRow({ item, onCheckin }) {
  const body = (
    <>
      <item.icon className="h-[18px] w-[18px] shrink-0 text-fg-3" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-fg">{item.title}</span>
        <span className="block truncate text-xs text-fg-3">{item.meta}</span>
      </span>
      {item.tag && <span className={`ws-badge ${item.tag.className} shrink-0`}>{item.tag.text}</span>}
    </>
  );
  const className = 'flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2 sm:px-5';

  if (item.keyResult) {
    return (
      <button type="button" className={className} onClick={() => onCheckin(item.keyResult)}>
        {body}
        <span className="ws-btn-secondary shrink-0 !px-2.5 !py-1 !text-xs">Check in</span>
      </button>
    );
  }
  return <Link to={item.to} state={item.state} className={className}>{body}</Link>;
}

/** The "Do next" card: the most urgent things first, with a way into the rest. */
export default function DoNext({ items, failed, onCheckin }) {
  const urgent = items.filter((i) => i.urgent).length;
  return (
    <section className="ws-section overflow-hidden" aria-labelledby="do-next">
      <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
        <h2 id="do-next" className="text-sm font-semibold text-fg">Do next</h2>
        {urgent > 0 && <span className="ws-badge ws-badge-gray">{urgent} today</span>}
      </div>
      {failed ? <p className="px-5 py-4 text-sm text-fg-3" role="alert">Your tasks did not load.</p> : items.length === 0 ? (
        <EmptyState small scene="rest" title="Nothing is assigned to you right now." />
      ) : (
        <ul className="ws-stagger divide-y divide-line">
          {items.slice(0, DO_NEXT_LIMIT).map((item) => (
            <li key={item.key}><DoNextRow item={item} onCheckin={onCheckin} /></li>
          ))}
        </ul>
      )}
      {items.length > DO_NEXT_LIMIT && (
        <Link to="/tasks" className="block border-t border-line px-4 py-2.5 text-xs font-medium text-fg-3 hover:text-fg">
          {items.length - DO_NEXT_LIMIT} more in My work
        </Link>
      )}
    </section>
  );
}
