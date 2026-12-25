import { BarChart3, Image } from 'lucide-react';
import Modal from '../Modal';
import { TasksIcon } from '../Icons';

/** What can go into a message besides words. onPick receives 'files', 'task' or 'poll'; `polls`: this person may make one here. */
export default function AddMenu({ polls, onPick, onClose }) {
  const kinds = [
    ['files', Image, 'Photos and files', 'From this device, up to 10 at once'],
    ['task', TasksIcon, 'A task', 'Shows who does it and how far it is'],
    polls && ['poll', BarChart3, 'A poll', 'Ask everyone in the chat to choose'],
  ].filter(Boolean);
  return (
    <Modal isOpen onClose={onClose} title="Add" maxWidth="max-w-sm">
      <ul className="-mx-5 divide-y divide-line border-y border-line">
        {kinds.map(([key, Icon, label, text]) => (
          <li key={key}>
            <button type="button" onClick={() => onPick(key)} className="flex min-h-16 w-full items-center gap-4 px-5 text-left hover:bg-surface-2 active:bg-surface-2">
              <Icon className="h-5 w-5 shrink-0 text-fg-2" aria-hidden="true" />
              <span><span className="block text-sm font-medium text-fg">{label}</span><span className="block text-xs text-fg-3">{text}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
