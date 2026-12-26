import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight } from 'lucide-react';
import useMarkPresent from '../../hooks/useMarkPresent';
import { healthMeta } from '../../utils/okr';
import { cycleTiming } from '../../utils/cycle';
import { DO_NEXT_LIMIT, timeOf } from './homeData';
import { useIsPhone } from '../../hooks/useIsPhone';
import PageTitle from '../PageTitle';
import { Spinner } from '../Brand';
import { ProgressRow, ProjectItem } from '../phone/ProgressRow';
import { shortDate } from '../../utils/project';
import Avatar from '../ui/Avatar';
import Segmented from '../ui/Segmented';
import useChoice from '../../hooks/useChoice';

const FIRST = 4;
const FEW = 3; // goals and projects have pages of their own
const clock = (value) => timeOf(value).replace(/^0/, '');

/** The top of Home and its columns. `side` is only there on computers. */
export function HomeFrame({ title, note, evening, setup, side, children }) {
  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:space-y-8 lg:px-8 lg:py-6">
      <header>
        <PageTitle>{title}</PageTitle>
        {note && <p className="mt-2 text-lg text-fg-2">{note}</p>}
        {evening}
      </header>
      {setup}
      {children && <div className="lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start lg:gap-x-4">
        <div className="min-w-0 space-y-3 lg:space-y-4">{children}</div>
        {side && <div className="min-w-0 space-y-3 lg:space-y-4">{side}</div>}
      </div>}
    </div>
  );
}

export function Section({ id, title, note, to, link = 'See all', children }) {
  return (
    <section aria-labelledby={id} className="ws-section">
      <div className="flex items-baseline justify-between gap-4 px-4 pb-1.5 pt-4 sm:px-5 lg:pt-5">
        <h2 id={id} className="ws-h shrink-0">{title}</h2>
        {note && <p className="min-w-0 flex-1 truncate text-xs text-fg-3">{note}</p>}
        {to && <Link to={to} className="-my-3 shrink-0 py-3 text-xs font-medium text-fg-3 hover:text-fg active:opacity-60">{link}</Link>}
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
      <div className="ws-section flex min-h-16 items-center justify-between gap-3 px-4 py-3 sm:px-5">
        {failed ? <p className="text-sm text-fg-3" role="alert">Attendance did not load.</p> : log ? (
          <p className="flex min-w-0 items-center gap-3 text-fg">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-ok text-surface"><Check className="h-4.5 w-4.5" strokeWidth={3} /></span>
            <span className="ws-h"><span className="whitespace-nowrap">You are in{log.clock_in && ','}</span>{log.clock_in && <> <span className="whitespace-nowrap text-fg-3">{clock(log.clock_in)}</span></>}</span>
          </p>
        ) : (
          <button type="button" className="ws-btn-primary" onClick={markPresent} disabled={marking}>
            {marking ? <><Spinner className="w-4" /> Saving…</> : 'Mark present'}
          </button>
        )}
        <Link to="/leaves" className="shrink-0 py-3 text-xs font-medium text-fg-3 hover:text-fg active:opacity-60">Request leave</Link>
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
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${item.tag ? 'bg-bad-soft text-bad' : 'bg-surface-2 text-fg'}`}><item.icon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-medium text-fg">{item.title}</span>
        <span className={`block truncate text-xs ${item.tag ? 'text-bad' : 'text-fg-3'}`}>{noteOf(item)}</span>
      </span>
    </>
  );
  const className = 'px-4 sm:px-5 flex w-full items-center gap-3 py-3 text-left transition-colors lg:hover:bg-surface-2';
  return item.keyResult ? (
    <button type="button" className={className} onClick={() => onCheckin(item.keyResult)}>
      {body}<span className="ws-btn-secondary shrink-0 !min-h-0 !px-2.5 !py-1 !text-xs">Check in</span>
    </button>
  ) : (
    <Link to={item.to} state={item.state} className={className}>{body}<ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" /></Link>
  );
}

function DoNext({ items, failed, onCheckin, first }) {
  const [all, setAll] = useState(false);
  return (
    <Section id="do-next" title="Do next">
      {failed ? <Quiet role="alert">Your tasks did not load.</Quiet> : items.length === 0 ? <Quiet>Nothing is assigned to you right now.</Quiet> : (
        <ul className="divide-y divide-line">
          {(all ? items : items.slice(0, first)).map((item) => <li key={item.key}><NextRow item={item} onCheckin={onCheckin} /></li>)}
          {!all && items.length > first && (
            <li><button type="button" className="px-4 sm:px-5 w-full py-3 text-left text-xs font-medium text-fg-3" onClick={() => setAll(true)}>Show {items.length - first} more</button></li>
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
                note={<><span className={health.text}>{health.label}</span>{gone != null && `, ${Math.round(gone)}% of the time gone`}</>}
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
export function Standing({ goals, projects, cycle }) {
  const kinds = [goals !== undefined && 'goals', projects !== undefined && 'projects'].filter(Boolean);
  const [kind, choose] = useChoice('ws_home_standing', kinds);
  if (!kind) return null;
  const { label, to } = STANDING[kind];
  return (
    <section aria-label="How things stand" className="ws-section">
      <div className="flex min-h-11 items-center justify-between gap-4 px-4 pb-1 pt-4 sm:px-5 lg:pt-5">
        {kinds.length > 1
          ? <Segmented label="How things stand" options={kinds.map((value) => ({ value, label: STANDING[value].label }))} value={kind} onChange={choose} />
          : <h2 className="ws-h">{label}</h2>}
        <Link to={to} className="-my-3 shrink-0 py-3 text-xs font-medium text-fg-3 hover:text-fg active:opacity-60">See all</Link>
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
    <section aria-labelledby="team-today" className="ws-section px-4 py-4 sm:px-5 lg:py-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="team-today" className="ws-h">{title}</h2>
        <Link to="/attendance" className="-my-3 shrink-0 py-3 text-xs font-medium text-fg-3 hover:text-fg active:opacity-60">See all</Link>
      </div>
      <ul className="mt-4 grid grid-cols-4 gap-x-1 gap-y-4 pt-1">
        {sorted.slice(0, 8).map((p) => (
          <li key={p.id} className="min-w-0 text-center">
            <Avatar name={p.name} src={p.avatar} size="lg" className={`!h-12 !w-12 !text-base ring-[2.5px] ring-offset-2 ring-offset-surface ${TEAM[p.state].ring} ${p.state === 'OUT' ? 'opacity-45' : ''}`} />
            <span className="mt-1.5 block truncate text-xs text-fg-2">{p.name.split(' ')[0]}</span>
            <span className={`block text-2xs leading-tight ${TEAM[p.state].text}`}>{p.state === 'IN' ? clock(p.at) || 'In' : p.state === 'LEAVE' ? 'On leave' : closed ? 'Day off' : 'Not marked'}</span>
          </li>
        ))}
      </ul>
      <p className="mt-5 flex items-baseline gap-2 text-fg-3"><span className="ws-big">{people.filter((p) => p.state === 'IN').length} of {people.length}</span> are in</p>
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
 * Home, for everyone who runs something. It answers "what needs me today?" first: your day, what is stuck, what to do.
 * Then the team, and how goals and projects stand. Every block is one heading, one line and its rows, and a row says
 * each thing once. On a computer the same blocks stand in two columns: the work, and beside it the day and the team.
 * evening: a link under the title. goals, projects, team, keyResults and stuck are left out when not passed.
 */
/** `fresh`: a company with nobody else and no work yet. Only its first steps are shown, not a row of empty sections. */
export default function HomeScreen({ fresh, title, note, evening, setup, day, items, tasksFailed, onCheckin, projects, goals, cycle, team, keyResults, stuck }) {
  const isPhone = useIsPhone();
  if (fresh) return <HomeFrame title={title} note={note} setup={setup} />;
  const today = <Day {...day} />;
  const next = <DoNext items={items} failed={tasksFailed} onCheckin={onCheckin} first={isPhone ? FIRST : DO_NEXT_LIMIT} />;
  const results = keyResults?.length > 0 && <KeyResults list={keyResults} onCheckin={onCheckin} />;
  const faces = team && <Team people={team} closed={Boolean(day.closed?.today)} />;
  const standing = <Standing goals={goals} projects={projects} cycle={cycle} />;
  return (
    <HomeFrame
      title={title} note={note} evening={evening} setup={setup}
      side={!isPhone && <>{today}{faces}{results}</>}
    >
      {isPhone && today}
      {stuck}
      {next}
      {isPhone && results}
      {isPhone && faces}
      {standing}
    </HomeFrame>
  );
}
