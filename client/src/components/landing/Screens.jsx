import { useState } from 'react';

const SCREENS = [
  { image: 'home', name: 'Home', text: 'What is late, due today or waiting for your decision.' },
  { image: 'reports', name: 'Reports', text: 'How much gets finished, how long it takes and where it gets stuck.' },
  { image: 'projects', name: 'Projects', text: 'Tasks under one deadline. Progress counts finished tasks.' },
  { image: 'time', name: 'Attendance and leave', text: 'Who is in today, who is away and who asked for time off.' },
  { image: 'people', name: 'People', text: 'Roles and departments decide what each person can open.' },
  { image: 'chat', name: 'Chat', text: 'Channels and direct messages beside the work.' },
];

/** A list that is also the switch for the picture next to it. */
export default function Screens() {
  const [chosen, setChosen] = useState(0);
  return (
    <div className="mt-10 lg:mt-14 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,8fr)] lg:items-start lg:gap-x-14">
      <ul className="border-t border-line">
        {SCREENS.map((screen, i) => (
          <li key={screen.name} className="border-b border-line">
            <button type="button" aria-pressed={chosen === i} onClick={() => setChosen(i)} className="group block w-full py-4 text-left lg:py-[18px]">
              <span className={`block text-lg font-medium tracking-tight transition-colors lg:text-xl ${chosen === i ? 'text-fg' : 'text-fg-3 group-hover:text-fg-2'}`}>{screen.name}</span>
              <span className={`mt-1 text-sm leading-relaxed text-fg-3 ${chosen === i ? 'block' : 'hidden'}`}>{screen.text}</span>
            </button>
            {/* Phones: the phone version of the screen opens under the row that was tapped. */}
            {chosen === i && <img src={`/landing/m-${screen.image}.webp`} alt={`The ${screen.name} screen with example data`} width="780" height="1000" loading="lazy" className="animate-fade-in -mx-5 mb-3 w-[calc(100%+2.5rem)] max-w-[480px] sm:-mx-3 lg:hidden" />}
          </li>
        ))}
      </ul>
      <div className="relative hidden aspect-[16/10] lg:block lg:w-[calc(100%+max(2rem,(100vw-1240px)/2))]">
        <img key={chosen} src={`/landing/${SCREENS[chosen].image}.webp`} alt={`The ${SCREENS[chosen].name} screen with example data`} width="2000" height="1250" className="animate-fade-in h-full w-full rounded-l-xl border border-r-0 border-line-strong object-cover object-left-top" />
      </div>
    </div>
  );
}
