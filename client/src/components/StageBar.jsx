import { Link } from 'react-router-dom';

const STAGES = {
  Todo: { label: 'To do', color: 'var(--ws-fg-3)' },
  'In Progress': { label: 'In progress', color: 'var(--ws-fg-2)' },
  'Under Review': { label: 'In review', color: 'var(--ws-warn)' },
  Completed: { label: 'Done', color: 'var(--ws-ok)' },
};

/** Tasks by stage as one bar. `distribution` is chartData.taskDistribution from the dashboard endpoint. */
export default function StageBar({ distribution }) {
  const stages = distribution.filter((item) => STAGES[item.name]);
  const total = stages.reduce((sum, item) => sum + item.value, 0);
  return (
    <section className="ws-section p-4 sm:p-5" aria-labelledby="stages">
      <div className="flex items-center justify-between">
        <h2 id="stages" className="text-sm font-semibold text-fg">Where work stands</h2>
        <Link to="/tasks" className="text-xs font-medium text-fg-3 hover:text-fg">Open board</Link>
      </div>
      {total === 0 ? <p className="mt-3 text-sm text-fg-3">No tasks in this period.</p> : (
        <>
          <div className="mt-4 flex h-2.5 gap-0.5 overflow-hidden rounded-[2px]">
            {stages.map((item) => (
              <span key={item.name} className="h-full transition-[flex-grow] duration-500 ease-ws" style={{ flexGrow: item.value, background: STAGES[item.name].color }} />
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {stages.map((item) => (
              <div key={item.name}>
                <p className="flex items-center gap-1.5 text-xs text-fg-3">
                  <span className="h-2 w-2 rounded-[2px]" style={{ background: STAGES[item.name].color }} />
                  {STAGES[item.name].label}
                </p>
                <p className="mt-1 font-display font-medium text-2xl tabular-nums text-fg">{item.value}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
