import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight } from 'lucide-react';
import useMarkPresent from '../../hooks/useMarkPresent';
import { healthMeta } from '../../utils/okr';
import { cycleTiming } from '../../utils/cycle';
import { timeOf } from '../home/homeData';
import { Spinner } from '../Brand';
import { ProgressRow, ProjectItem } from './ProgressRow';
import { shortDate } from '../../utils/project';
import Avatar from '../ui/Avatar';
import Segmented from '../ui/Segmented';
import useChoice from '../../hooks/useChoice';
import DayStrand from '../home/DayStrand';

const FIRST = 4;
const FEW = 3; // goals and projects have pages of their own
const clock = (value) => timeOf(value).replace(/^0/, '');
export function Section({ id, title, note, to, link = 'See all', children }) {
  return (
    <section aria-labelledby={id} className="ws-section">
      <div className="flex items-baseline justify-between gap-4 border-b border-line px-4 pb-3 sm:px-5">
        <h2 id={id} className="shrink-0 text-sm font-semibold text-fg">{title}</h2>
        {note && <p className="min-w-0 flex-1 truncate text-xs text-fg-3">{note}</p>}
        {to && <Link to={to} className="-my-3 shrink-0 py-3 text-xs font-medium text-fg-3 active:opacity-60">{link}</Link>}
      </div>
      {children}
    </section>
  );
}

const Quiet = ({ children, ...rest }) => <p className="px-4 sm:px-5 py-4 text-sm text-fg-3" {...rest}>{children}</p>;

/** Where you stand today, on one line. `closed`: see closedDays. On a holiday nobody has to mark anything. */
export function Day({ companyId, failed, log, closed, onMarked }) {
  const { marking, markPresent } = useMarkPresent(companyId, onMarked);
  const tomorrow = closed?.tomorrow && <p className="text-sm text-fg-3">Closed tomorrow: {closed.tomorrow}</p>;
  if (closed?.today && !log && !failed) {
    return (
      <section aria-label="Your day">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <p className="min-w-0 break-words text-sm text-fg">Closed today: {closed.today}</p>
          <button type="button" className="ws-btn-secondary shrink-0" onClick={markPresent} disabled={marking}>{marking ? <><Spinner className="w-4" /> Saving…</> : 'I am working'}</button>
        </div>
        {tomorrow}
      </section>
    );
  }
  return (
    <section aria-label="Your day">
      <div className="flex min-h-11 items-center justify-between gap-3">
        {failed ? <p className="text-sm text-fg-3" role="alert">Attendance did not load.</p> : log ? (
          <p className="flex min-w-0 items-center gap-2 text-sm text-fg">
            <Check className="h-4 w-4 shrink-0 text-ok" strokeWidth={2.5} />
            <span className="truncate">Present{log.clock_in ? ` since ${clock(log.clock_in)}` : ''}</span>
          </p>
        ) : (
          <button type="button" className="ws-btn-primary" onClick={markPresent} disabled={marking}>
            {marking ? <><Spinner className="w-4" /> Saving…</> : 'Mark present'}
          </button>
        )}
        <Link to="/leaves" className="shrink-0 py-3 text-xs font-medium text-fg-3 active:opacity-60">Request leave</Link>
      </div>
      {tomorrow}
    </section>
  );
}

/** The due date comes first, so a long project name never pushes it off the row. */
const noteOf = ({ meta, due, late, today, project }) => (due
  ? [today ? 'Due today' : `${late ? 'Overdue,' : 'Due'} ${shortDate(due)}`, project].filter(Boolean).join(' · ')
  : meta);

function NextRow({ item, onCheckin }) {
  const body = (
    <>
      <item.icon className={`h-5 w-5 shrink-0 ${item.tag ? 'text-bad' : 'text-fg-3'}`} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-fg">{item.title}</span>
        <span className={`block truncate text-xs ${item.tag ? 'text-bad' : 'text-fg-3'}`}>{noteOf(item)}</span>
      </span>
    </>
  );
  const className = 'px-4 sm:px-5 flex w-full items-center gap-3 py-3 text-left';
  return item.keyResult ? (
    <button type="button" className={className} onClick={() => onCheckin(item.keyResult)}>
      {body}<span className="ws-btn-secondary shrink-0 !min-h-0 !px-2.5 !py-1 !text-xs">Check in</span>
    </button>
  ) : (
    <Link to={item.to} state={item.state} className={className}>{body}<ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" /></Link>
  );
}

function DoNext({ items, failed, onCheckin }) {
  const [all, setAll] = useState(false);
  return (
    <Section id="do-next" title="Do next">
      {failed ? <Quiet role="alert">Your tasks did not load.</Quiet> : items.length === 0 ? <Quiet>Nothing is assigned to you right now.</Quiet> : (
        <ul className="divide-y divide-line">
          {(all ? items : items.slice(0, FIRST)).map((item) => <li key={item.key}><NextRow item={item} onCheckin={onCheckin} /></li>)}
          {!all && items.length > FIRST && (
            <li><button type="button" className="px-4 sm:px-5 w-full py-3 text-left text-xs font-medium text-fg-3" onClick={() => setAll(true)}>Show {items.length - FIRST} more</button></li>
          )}
        </ul>
      )}
    </Section>
  );
}

function Projects({ projects }) {
  return (
    <>
      {projects === null ? <Quiet role="alert">Projects did not load.</Quiet> : projects.length === 0 ? <Quiet>Projects appear here once you are added to one.</Quiet> : (
        <ul className="divide-y divide-line">{projects.slice(0, FEW).map((project) => <ProjectItem key={project.id} project={project} />)}</ul>
      )}
    </>
  );
}


function Goals({ goals, cycle }) {
  const timing = cycleTiming(cycle);
  return (
    <>
      {goals === null ? <Quiet role="alert">Goals did not load.</Quiet> : goals.length === 0 ? (
        <Quiet>No company goal in this cycle yet. A company goal says what everyone is working towards.</Quiet>
      ) : (
        <ul className="divide-y divide-line">
          {goals.slice(0, FEW).map((goal) => {
            const health = healthMeta(goal.progress?.health);
            const gone = goal.progress?.elapsed_pct ?? timing?.elapsed;
            return (
              <ProgressRow
                key={goal.id} to={`/okrs/${goal.id}`} title={goal.title} bar={health.bar} elapsed={gone}
                value={Math.round(Math.max(0, Math.min(100, Number(goal.progress?.progress_pct) || 0)))}
                note={<><span className={health.text}>{goal.progress?.key_result_count === 0 ? 'Not measured yet' : health.label}</span>{gone != null && `, ${Math.round(gone)}% of the time gone`}</>}
              />
            );
          })}
        </ul>
      )}
    </>
  );
}

const STANDING = { goals: { label: 'Goals', to: '/okrs' }, projects: { label: 'Projects', to: '/projects' } };

/** How things stand, after what needs doing: goals or projects, one at a time. Remembers which one was open. */
function Standing({ goals, projects, cycle }) {
  const kinds = [goals !== undefined && 'goals', projects !== undefined && 'projects'].filter(Boolean);
  const [kind, choose] = useChoice('ws_home_standing', kinds);
  if (!kind) return null;
  const { label, to } = STANDING[kind];
  return (
    <section aria-label="How things stand" className="ws-section">
      <div className="flex min-h-11 items-center justify-between gap-4 border-b border-line px-4 pb-3 sm:px-5">
        {kinds.length > 1
          ? <Segmented label="How things stand" options={kinds.map((value) => ({ value, label: STANDING[value].label }))} value={kind} onChange={choose} />
          : <h2 className="text-sm font-semibold text-fg">{label}</h2>}
        <Link to={to} className="-my-3 shrink-0 py-3 text-xs font-medium text-fg-3 active:opacity-60">See all</Link>
      </div>
      {kind === 'goals' ? <Goals goals={goals} cycle={cycle} /> : <Projects projects={projects} />}
    </section>
  );
}

const TEAM = {
  IN: { order: 0, ring: 'ring-ok', text: 'text-ok' },
  LEAVE: { order: 1, ring: 'ring-warn', text: 'text-warn' },
  OUT: { order: 2, ring: 'ring-transparent', text: 'text-fg-3' },
};

/** The team's faces: who is in comes first, with the time under the name. `closed`: the company was closed that day. */
export function Team({ people, closed = false, title = 'Team today' }) {
  const sorted = [...people].sort((a, b) => TEAM[a.state].order - TEAM[b.state].order || String(a.at || '').localeCompare(String(b.at || '')));
  return (
    <section aria-labelledby="team-today" className="border-t border-line pt-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="team-today" className="text-sm font-semibold text-fg">{title} <span className="ml-1 font-normal text-fg-3">{people.filter((p) => p.state === 'IN').length} of {people.length} in</span></h2>
        <Link to="/attendance" className="-my-3 shrink-0 py-3 text-xs font-medium text-fg-3 active:opacity-60">See all</Link>
      </div>
      <ul className="-mx-4 mt-3 flex gap-1 overflow-x-auto px-4 pb-1 pt-1 [scrollbar-width:none] sm:-mx-6 sm:px-6">
        {sorted.slice(0, 12).map((p) => (
          <li key={p.id} className="w-[4.75rem] shrink-0 text-center">
            <Avatar name={p.name} src={p.avatar} size="lg" className={`ring-2 ring-offset-2 ring-offset-canvas ${TEAM[p.state].ring} ${p.state === 'OUT' ? 'opacity-45' : ''}`} />
            <span className="mt-1.5 block truncate text-xs text-fg-2">{p.name.split(' ')[0]}</span>
            <span className={`block truncate text-2xs ${TEAM[p.state].text}`}>{p.state === 'IN' ? clock(p.at) || 'In' : p.state === 'LEAVE' ? 'On leave' : closed ? 'Day off' : 'Not marked'}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function KeyResults({ list, onCheckin }) {
  return (
    <Section id="my-goals" title="My key results">
      <ul className="divide-y divide-line">
        {list.map(({ keyResult, note }) => (
          <li key={keyResult.id}>
            <button type="button" className="px-4 sm:px-5 flex w-full items-center gap-3 py-3 text-left" onClick={() => onCheckin(keyResult)}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-fg">{keyResult.title}</span>
                <span className="block truncate text-xs text-fg-3">{note}</span>
              </span>
              <span className="ws-btn-secondary shrink-0 !min-h-0 !px-2.5 !py-1 !text-xs">Check in</span>
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/**
 * Home on a phone, for everyone. It answers "what needs me today?" first: your day, what is stuck, what to do.
 * Then the team, and how goals and projects stand. Every block is one
 * heading, one line and its rows, and a row says each thing once.
 * strand: { done, total } of today. evening: a link under it. counts: [{ label, value, to, tone }]. counts, projects, goals, team, keyResults and stuck are left out when not passed.
 */
export default function PhoneHome({ title, note, strand, evening, setup, counts, day, items, tasksFailed, onCheckin, projects, goals, cycle, team, keyResults, stuck }) {
  return (
    <div className="space-y-8 px-4 py-4 sm:px-6">
      <header>
        <h1 className="font-display text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-fg">{title}</h1>
        <p className="mt-1 text-sm text-fg-3">{note}</p>
        <DayStrand {...strand} className="mt-2" />
        {evening}
      </header>

      {setup}

      <Day {...day} />
      {stuck}
      <DoNext items={items} failed={tasksFailed} onCheckin={onCheckin} />
      {keyResults?.length > 0 && <KeyResults list={keyResults} onCheckin={onCheckin} />}

      {team && <Team people={team} closed={Boolean(day.closed?.today)} />}
      {counts && <ul aria-label="At a glance" className="grid auto-cols-fr grid-flow-col gap-x-3 border-y border-line">
          {counts.map(({ label, value, to, tone = 'text-fg' }) => (
            <li key={label}>
              <Link to={to} className="flex flex-col gap-2 py-4 active:opacity-60">
                <span className={`text-3xl font-semibold !leading-none tracking-tight tabular-nums ${value ? tone : 'text-fg-3'}`}>{value ?? '–'}</span>
                <span className="text-xs text-fg-3">{label}</span>
              </Link>
            </li>
          ))}
        </ul>}
      <Standing goals={goals} projects={projects} cycle={cycle} />
    </div>
  );
}
