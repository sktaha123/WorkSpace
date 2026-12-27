import { ChevronRight } from 'lucide-react';
import Avatar from '../ui/Avatar';
import useStages from '../../hooks/useStages';
import { stageOf } from '../../utils/work';
import { dueOf } from '../tasks/taskMeta';

/** A task in a message, as it is now: who does it, how far it is and when it is due. `onOpen` only for who may see it. */
export default function TaskCard({ task, person, onOpen }) {
  const stage = stageOf(useStages(), task);
  const due = task.status === 'COMPLETED' ? null : dueOf(task);
  const name = person?.name || (task.assigned_to ? 'Team member' : 'Nobody yet');
  const Box = onOpen ? 'button' : 'div';
  return (
    <Box {...(onOpen && { type: 'button', onClick: () => onOpen(task.id), 'aria-label': `Open the task ${task.title}` })} className="flex w-72 max-w-full items-center gap-2 rounded-[16px] px-2.5 pb-1 pt-2 text-left">
      <span className="min-w-0 flex-1">
        <span className="line-clamp-3 break-words text-sm font-medium leading-snug text-fg">{task.title}</span>
        <span className="mt-2 flex items-center gap-2 text-xs text-fg-2">
          {task.assigned_to && <Avatar name={name} src={person?.avatar_url} size="xs" />}
          <span className="min-w-0 truncate">{name}</span>
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-fg-2">
          <span className="flex items-center gap-1.5"><span className={`h-2 w-2 shrink-0 rounded-full ${task.stuck_reason ? 'bg-warn' : stage.bar}`} aria-hidden="true" />{task.stuck_reason ? 'Stuck' : stage.title}</span>
          {due && <span className={due.late ? 'text-bad' : ''}>{due.text}</span>}
        </span>
      </span>
      {onOpen && <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />}
    </Box>
  );
}
