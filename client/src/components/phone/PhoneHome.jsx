import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight } from 'lucide-react';
import useMarkPresent from '../../hooks/useMarkPresent';
import { healthMeta } from '../../utils/okr';
import { cycleTiming } from '../../utils/cycle';
import { PROJECT_PACE, projectPace } from '../../utils/project';
import { timeOf } from '../home/homeData';
import { Spinner } from '../Brand';
import ProgressBar from '../okr/ProgressBar';
import Avatar from '../ui/Avatar';

const FIRST = 4;
const clock = (value) => timeOf(value).replace(/^0/, '');
/** The year is said only when it is another one. */
const shortDate = (value) => {
  const date = new Date(value);
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
};

function Section({ id, title, note, to, link = 'See all', children }) {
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

/** Where you stand today, on one line. */
function Day({ companyId, failed, log, onMarked }) {
  const { marking, markPresent } = useMarkPresent(companyId, onMarked);
  return (
    <section aria-label="Your day" className="flex min-h-11 items-center justify-between gap-3">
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
    <Link to={item.to} className={className}>{body}<ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" /></Link>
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

/** One thing that moves towards an end: its name, how far it is, and one line that says how that is going. */
function ProgressRow({ to, title, value, elapsed, bar, note, tone = 'text-fg-3' }) {
  return (
    <li>
      <Link to={to} className="px-4 sm:px-5 block py-3.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-medium text-fg">{title}</span>
          <span className="shrink-0 font-mono text-xs text-fg-2">{value}%</span>
        </span>
        <span className="mt-2.5 block"><ProgressBar value={value} elapsed={elapsed} tone={bar} label={`${title} progress`} /></span>
        <span className={`mt-2.5 block truncate text-xs ${tone}`}>{note}</span>
      </Link>
    </li>
  );
}

function ProjectItem({ project }) {
  const { progress, deadline, elapsed, pace } = projectPace(project);
  const { label, text } = PROJECT_PACE[pace];
  return (
    <ProgressRow
      to={`/projects/${project.id}`} title={project.name} value={Math.min(100, progress)} elapsed={pace === 'DONE' ? null : elapsed} bar="bg-fg-2"
      note={!deadline || pace === 'DONE' ? label : pace === 'OVERDUE' ? `Overdue since ${shortDate(deadline)}` : `${label}, due ${shortDate(deadline)}`}
      tone={pace === 'OVERDUE' || pace === 'BEHIND' ? text : undefined}
    />
  );
}

function Projects({ projects }) {
  return (
    <Section id="my-projects" title="My projects" to="/projects">
      {projects === null ? <Quiet role="alert">Projects did not load.</Quiet> : projects.length === 0 ? <Quiet>Projects appear here once you are added to one.</Quiet> : (
        <ul className="divide-y divide-line">{projects.slice(0, FIRST).map((project) => <ProjectItem key={project.id} project={project} />)}</ul>
      )}
    </Section>
  );
}

const HEALTH_TEXT = { ON_TRACK: 'text-ok', AT_RISK: 'text-warn', OFF_TRACK: 'text-bad' };

function Goals({ goals, cycle }) {
  const timing = cycleTiming(cycle);
  return (
    <Section id="goal-pace" title="Company goals" to="/okrs" note={cycle && [cycle.name, timing?.text.toLowerCase()].filter(Boolean).join(', ')}>
      {goals === null ? <Quiet role="alert">Goals did not load.</Quiet> : goals.length === 0 ? (
        <Quiet>No company goal in this cycle yet. A company goal says what everyone is working towards.</Quiet>
      ) : (
        <ul className="divide-y divide-line">
          {goals.slice(0, FIRST).map((goal) => {
            const health = healthMeta(goal.progress?.health);
            const gone = goal.progress?.elapsed_pct ?? timing?.elapsed;
            return (
              <ProgressRow
                key={goal.id} to={`/okrs/${goal.id}`} title={goal.title} bar={health.bar} elapsed={gone}
                value={Math.round(Math.max(0, Math.min(100, Number(goal.progress?.progress_pct) || 0)))}
                note={<><span className={HEALTH_TEXT[goal.progress?.health]}>{health.label}</span>{gone != null && `, ${Math.round(gone)}% of the time gone`}</>}
              />
            );
          })}
        </ul>
      )}
    </Section>
  );
}

const TEAM_TONE = { IN: 'text-ok', LEAVE: 'text-warn', OUT: 'text-fg-3' };

function Team({ people }) {
  return (
    <Section id="team-today" title="Team today" note={`${people.filter((p) => p.state === 'IN').length} of ${people.length} in`} to="/attendance">
      <ul className="divide-y divide-line">
        {people.slice(0, 6).map((p) => (
          <li key={p.id} className="px-4 sm:px-5 flex min-h-12 items-center gap-3">
            <Avatar name={p.name} src={p.avatar} size="sm" />
            <span className="min-w-0 flex-1 truncate text-sm text-fg">{p.name}</span>
            <span className={`shrink-0 text-sm ${TEAM_TONE[p.state]}`}>{p.state === 'IN' ? `In ${clock(p.at)}`.trim() : p.state === 'LEAVE' ? 'On leave' : 'Not marked'}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function KeyResults({ list, onCheckin }) {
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
 * Home on a phone, for everyone: your day, what to do, then how things stand. Every block is one
 * heading, one line and its rows, and a row says each thing once.
 * counts: [{ label, value, to, tone }]. goals, team and keyResults are left out when not passed.
 */
export default function PhoneHome({ title, note, setup, counts, day, items, tasksFailed, onCheckin, projects, goals, cycle, team, keyResults }) {
  return (
    <div className="space-y-8 px-4 py-4 sm:px-6">
      <header>
        <h1 className="font-display text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-fg">{title}</h1>
        <p className="mt-1 text-sm text-fg-3">{note}</p>
      </header>

      {setup}

      <div className="space-y-3">
        <Day {...day} />
        <ul aria-label="At a glance" className="grid auto-cols-fr grid-flow-col gap-x-3 border-y border-line">
          {counts.map(({ label, value, to, tone = 'text-fg' }) => (
            <li key={label}>
              <Link to={to} className="flex flex-col gap-2 py-4 active:opacity-60">
                <span className={`font-display text-3xl font-medium !leading-none tracking-tight tabular-nums ${value ? tone : 'text-fg-3'}`}>{value ?? '–'}</span>
                <span className="text-xs text-fg-3">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <DoNext items={items} failed={tasksFailed} onCheckin={onCheckin} />
      <Projects projects={projects} />
      {goals !== undefined && <Goals goals={goals} cycle={cycle} />}
      {team && <Team people={team} />}
      {keyResults?.length > 0 && <KeyResults list={keyResults} onCheckin={onCheckin} />}
    </div>
  );
}
