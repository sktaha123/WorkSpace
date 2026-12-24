import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight } from 'lucide-react';
import useMarkPresent from '../../hooks/useMarkPresent';
import { healthMeta } from '../../utils/okr';
import { cycleTiming } from '../../utils/cycle';
import { PROJECT_PACE, projectPace } from '../../utils/project';
import { timeOf } from '../home/homeData';
import { Spinner } from '../Brand';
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
    <section aria-labelledby={id}>
      <div className="mb-2.5 flex items-baseline justify-between gap-4">
        <div className="min-w-0">
          <h2 id={id} className="text-lg font-semibold text-fg">{title}</h2>
          {note && <p className="truncate text-xs text-fg-3">{note}</p>}
        </div>
        {to && <Link to={to} className="-my-2 shrink-0 py-2 text-sm text-accent-text active:opacity-60">{link}</Link>}
      </div>
      <div className="ws-group">{children}</div>
    </section>
  );
}

const Quiet = ({ children, ...rest }) => <p className="ws-group-row py-4 text-sm text-fg-3" {...rest}>{children}</p>;

/** Where you stand today, on one line. */
function Day({ companyId, failed, log, onMarked }) {
  const { marking, markPresent } = useMarkPresent(companyId, onMarked);
  return (
    <section aria-label="Your day" className="ws-group">
      <div className="ws-group-row flex min-h-[56px] items-center justify-between gap-3 py-2">
        {failed ? <p className="text-sm text-fg-3" role="alert">Attendance did not load.</p> : log ? (
          <p className="flex min-w-0 items-center gap-2.5 text-sm text-fg">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ok-soft text-ok"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
            <span className="truncate">Present{log.clock_in ? ` since ${clock(log.clock_in)}` : ''}</span>
          </p>
        ) : (
          <button type="button" className="ws-btn-primary" onClick={markPresent} disabled={marking}>
            {marking ? <><Spinner className="w-4" /> Saving…</> : 'Mark present'}
          </button>
        )}
        <Link to="/leaves" className="shrink-0 py-2 text-sm text-accent-text active:opacity-60">Request leave</Link>
      </div>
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
  const className = 'ws-group-row flex min-h-[60px] w-full items-center gap-3 py-2.5 text-left';
  return item.keyResult ? (
    <button type="button" className={className} onClick={() => onCheckin(item.keyResult)}>
      {body}<span className="shrink-0 text-sm text-accent-text">Check in</span>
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
        <ul style={{ '--ws-group-inset': '2rem' }}>
          {(all ? items : items.slice(0, FIRST)).map((item) => <li key={item.key}><NextRow item={item} onCheckin={onCheckin} /></li>)}
          {!all && items.length > FIRST && (
            <li><button type="button" className="ws-group-row w-full py-3.5 text-left text-sm text-accent-text" onClick={() => setAll(true)}>Show {items.length - FIRST} more</button></li>
          )}
        </ul>
      )}
    </Section>
  );
}

/** One thing that moves towards an end: its name, how far it is, and one line that says how that is going. */
function ProgressRow({ to, title, value, bar, note, tone = 'text-fg-3' }) {
  return (
    <li>
      <Link to={to} className="ws-group-row block py-3.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-medium text-fg">{title}</span>
          <span className="shrink-0 text-sm tabular-nums text-fg-2">{value}%</span>
        </span>
        <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
          <span className={`ws-fill block h-full rounded-full ${bar}`} style={{ width: `${value}%` }} />
        </span>
        <span className={`mt-2 block truncate text-xs ${tone}`}>{note}</span>
      </Link>
    </li>
  );
}

function ProjectItem({ project }) {
  const { progress, deadline, pace } = projectPace(project);
  const { label, bar, text } = PROJECT_PACE[pace];
  return (
    <ProgressRow
      to={`/projects/${project.id}`} title={project.name} value={Math.min(100, progress)} bar={bar}
      note={!deadline || pace === 'DONE' ? label : pace === 'OVERDUE' ? `Overdue since ${shortDate(deadline)}` : `${label}, due ${shortDate(deadline)}`}
      tone={pace === 'OVERDUE' || pace === 'BEHIND' ? text : undefined}
    />
  );
}

function Projects({ projects }) {
  return (
    <Section id="my-projects" title="My projects" to="/projects">
      {projects === null ? <Quiet role="alert">Projects did not load.</Quiet> : projects.length === 0 ? <Quiet>Projects appear here once you are added to one.</Quiet> : (
        <ul>{projects.slice(0, FIRST).map((project) => <ProjectItem key={project.id} project={project} />)}</ul>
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
        <ul>
          {goals.slice(0, FIRST).map((goal) => {
            const health = healthMeta(goal.progress?.health);
            const gone = goal.progress?.elapsed_pct ?? timing?.elapsed;
            return (
              <ProgressRow
                key={goal.id} to={`/okrs/${goal.id}`} title={goal.title} bar={health.bar}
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
      <ul style={{ '--ws-group-inset': '2.75rem' }}>
        {people.slice(0, 6).map((p) => (
          <li key={p.id} className="ws-group-row flex min-h-[52px] items-center gap-3">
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
      <ul>
        {list.map(({ keyResult, note }) => (
          <li key={keyResult.id}>
            <button type="button" className="ws-group-row flex min-h-[60px] w-full items-center gap-3 py-2.5 text-left" onClick={() => onCheckin(keyResult)}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-fg">{keyResult.title}</span>
                <span className="block truncate text-xs text-fg-3">{note}</span>
              </span>
              <span className="shrink-0 text-sm text-accent-text">Check in</span>
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/**
 * Home on a phone, for everyone: your day, what to do, then how things stand. Every block is one
 * heading and one group of rows, and a row says each thing once.
 * counts: [{ label, value, to, tone }]. goals, team and keyResults are left out when not passed.
 */
export default function PhoneHome({ title, note, setup, counts, day, items, tasksFailed, onCheckin, projects, goals, cycle, team, keyResults }) {
  return (
    <div className="space-y-8 px-4 pb-8 pt-3 sm:px-6">
      <header>
        <h1 className="font-display text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-fg">{title}</h1>
        <p className="mt-1 text-sm text-fg-3">{note}</p>
      </header>

      {setup}

      <div className="space-y-4">
        <Day {...day} />
        <ul aria-label="At a glance" className="grid auto-cols-fr grid-flow-col">
          {counts.map(({ label, value, to, tone = 'text-fg' }) => (
            <li key={label}>
              <Link to={to} className="flex flex-col items-center gap-1 rounded-xl py-2 active:opacity-60">
                <span className={`text-2xl font-semibold leading-none tabular-nums ${value ? tone : 'text-fg-3'}`}>{value ?? '–'}</span>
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
