import { useState } from 'react';
import Avatar from '../ui/Avatar';
import { stuckText } from '../../utils/stuck';
import DoneRows from './DoneRows';
import useStages from '../../hooks/useStages';
import { stageOf } from '../../utils/work';
import { dueOf, placeOf, priorityOf, subtaskCount } from './taskMeta';

/** Desktop board: drag a task to its next stage. Dropping runs the same change as the list, so the same rules apply. */
export default function TaskBoard({ tasks, openId, decides, moves, onOpen, onMove, older = 0, onOlder }) {
  const stages = useStages();
  const [dragId, setDragId] = useState(null);
  const [over, setOver] = useState(null);
  const dragged = tasks.find((t) => t.id === dragId);
  const canDrop = (stage) => dragged && (stage.kind !== 'COMPLETED' || decides(dragged));

  const drop = (stage) => {
    if (canDrop(stage) && stageOf(stages, dragged) !== stage) onMove(dragged.id, stage.id);
    setDragId(null);
    setOver(null);
  };

  const card = (task) => {
    const due = dueOf(task);
    const { done, total } = subtaskCount(task);
    return (
      <div
        key={task.id}
        draggable={moves(task)}
        onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', task.id); setDragId(task.id); }}
        onDragEnd={() => { setDragId(null); setOver(null); }}
        className={`relative rounded-xl p-4 transition-colors hover:bg-surface-2 ${moves(task) ? 'cursor-grab active:cursor-grabbing' : ''} ${task.id === openId ? 'bg-surface-2' : 'bg-surface'} ${dragId === task.id ? 'opacity-40' : ''}`}
      >
        <button type="button" onClick={() => onOpen(task.id)} className="block w-full text-left text-base font-medium leading-snug text-fg after:absolute after:inset-0">{task.title}</button>
        <p className="mt-1 truncate text-xs text-fg-3">{[placeOf(task), total > 0 && `${done} of ${total} steps`].filter(Boolean).join(' · ')}</p>
        {task.stuck_reason && <p className="mt-1 truncate text-xs text-warn">Stuck: {stuckText(task)}</p>}
        <p className="mt-3 flex items-center gap-2 text-xs text-fg-3">
          <span className={`h-2 w-2 rounded-[2px] ${priorityOf(task).dot}`} title={`${priorityOf(task).label} priority`} />
          <span className={due?.late ? 'text-bad' : ''}>{due?.text || 'No date'}</span>
          <Avatar name={task.assignee?.name || 'Unassigned'} src={task.assignee?.avatar_url} size="xs" className="ml-auto" />
        </p>
      </div>
    );
  };

  return (
    <div className="grid gap-4 overflow-x-auto" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(${stages.length > 4 ? '11rem' : '0px'}, 1fr))` }}>
      {stages.map((stage) => {
        const rows = tasks.filter((t) => stageOf(stages, t) === stage);
        return (
          <section
            key={stage.id}
            aria-label={stage.title}
            onDragOver={(e) => { if (canDrop(stage)) { e.preventDefault(); setOver(stage.id); } }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }}
            onDrop={(e) => { e.preventDefault(); drop(stage); }}
            className={`flex min-h-[calc(100dvh-260px)] flex-col rounded-2xl transition-colors ${over === stage.id ? 'bg-accent-soft' : ''}`}
          >
            <h2 className="flex items-center gap-2 py-3 ws-h">
              <span className={`h-2 w-2 rounded-full ${stage.bar}`} aria-hidden="true" />{stage.title}
              <span className="font-normal tabular-nums text-fg-3">{rows.length}</span>
            </h2>
            <div className="ws-stagger max-h-[calc(100dvh-310px)] flex-1 space-y-2 overflow-y-auto pb-4" data-lenis-prevent>
              {rows.length === 0 && <p className="py-2 text-xs text-fg-3">{stage.empty}</p>}
              {stage.kind === 'COMPLETED' ? <DoneRows className="space-y-2" tasks={rows} row={card} older={stage === stages.at(-1) ? older : 0} onOlder={onOlder} /> : rows.map(card)}
            </div>
          </section>
        );
      })}
    </div>
  );
}
