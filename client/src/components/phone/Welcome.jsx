import { useState } from 'react';
import { useTour } from '../../context/TourContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useAuth } from '../../context/AuthContext';
import usePhoneTabs from '../../hooks/usePhoneTabs';
import Modal from '../Modal';
import { PlusIcon } from '../Icons';

const TAB_TEXT = {
  '/dashboard': 'What needs you today, and marking yourself in.',
  '/tasks': 'Your tasks, most urgent first.',
  '/okrs': 'What the company wants to reach, and how far it is.',
  '/projects': 'The projects you are on.',
  '/chat': 'One person, a group or everyone.',
  '/menu': 'Everything else. Tap “What do you want to do?” there to find anything.',
};

/** Phones: three short steps for someone new, in place of the desktop tour. Shown once. */
export default function Welcome() {
  const { isActive, skip } = useTour();
  const { user } = useAuth();
  const { canReviewWork } = usePermissions();
  const { tabs, create } = usePhoneTabs();
  const [step, setStep] = useState(0);

  const steps = [
    {
      title: `Welcome${user?.name ? `, ${user.name.split(' ')[0]}` : ''}`,
      text: 'The bar at the bottom takes you everywhere.',
      items: [
        ...tabs.map((tab) => ({ key: tab.path, icon: tab.icon, label: tab.label, text: TAB_TEXT[tab.path] })),
        ...(create.length ? [{ key: 'create', icon: PlusIcon, label: 'Create', text: `The button in the middle: a new ${create.map((item) => item.label.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' or $1')}.` }] : []),
      ],
    },
    {
      title: 'Work with your thumb',
      text: 'Tapping always works too.',
      items: [
        { key: 'task', label: 'Swipe a task to the right', text: 'Starts it, or finishes it.' },
        ...(canReviewWork ? [{ key: 'review', label: 'Swipe a review to the right', text: 'Approves the work after you confirm.' }] : []),
        { key: 'pull', label: 'Pull a page down', text: 'Loads it again.' },
        { key: 'panel', label: 'Drag a panel down', text: 'Closes it.' },
      ],
    },
    {
      title: 'It keeps itself current',
      text: 'Changes from your team appear on their own.',
      items: [
        { key: 'offline', label: 'Without a connection', text: 'You still see what was last loaded. Changes need a connection.' },
        { key: 'switch', label: 'More than one company', text: 'Tap the company name at the top to switch.' },
        { key: 'home', label: 'Add it to your Home Screen', text: 'Use your browser’s share or menu button. It then opens like any other app.' },
      ],
    },
  ];
  const current = steps[step];
  const last = step === steps.length - 1;

  return (
    <Modal
      isOpen={isActive}
      onClose={skip}
      title={current.title}
      footer={(
        <>
          {step > 0
            ? <button type="button" onClick={() => setStep(step - 1)} className="ws-btn-secondary">Back</button>
            : <button type="button" onClick={skip} className="ws-btn-secondary">Skip</button>}
          <button type="button" data-autofocus onClick={() => (last ? skip() : setStep(step + 1))} className="ws-btn-primary">{last ? 'Start' : 'Next'}</button>
        </>
      )}
    >
      <p className="-mt-3 text-sm text-fg-3">{current.text}</p>
      <ul className="-mx-5 mt-4 divide-y divide-line border-t border-line">
        {current.items.map((item) => (
          <li key={item.key} className="flex items-center gap-4 px-5 py-3">
            {item.icon && <item.icon className="h-[22px] w-[22px] shrink-0 text-fg-3" />}
            <span>
              <span className="block text-sm font-medium text-fg">{item.label}</span>
              <span className="block text-xs text-fg-3">{item.text}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-fg-3">Step {step + 1} of {steps.length}</p>
    </Modal>
  );
}
