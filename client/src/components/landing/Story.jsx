import { useEffect, useRef, useState } from 'react';

// One piece of work followed through the product. The pictures are the real app with example data.
const STEPS = [
  { image: 'goals', title: 'Say what you want', text: 'Write the goal and how you will measure it. Department and personal goals sit under it, so everyone can see which one their work helps.', alt: 'The Goals screen: company goals with the goals that support them, each with a progress bar against today.' },
  { image: 'work', title: 'Give the work to people', text: 'Split the project into tasks with one owner and one date each. People get a list of their own work, with whatever is due first at the top.', alt: 'The task board: to do, in progress, in review and done.' },
  { image: 'review', phoneHeight: 1140, title: 'Check it before it counts', text: 'Finished work arrives with a note and a photo of the result. Approve it, or send it back and say what to change.', alt: 'The Reviews screen: a finished pricing page waiting for approval.' },
  { image: 'checkin', title: 'Record how far you got', text: 'A check-in takes a new number and a line about it. The goal moves, and anyone can see if it is ahead of today or behind it.', alt: 'The check-in form: a new value and how confident you are.' },
];
const src = (image) => `/landing/step-${image}.webp`;

export default function Story() {
  const [active, setActive] = useState(0);
  const refs = useRef([]);

  // The step crossing the middle of the screen decides which picture is up.
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => { if (entry.isIntersecting) setActive(Number(entry.target.dataset.step)); });
    }, { rootMargin: '-45% 0px -45% 0px' });
    refs.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="mt-12 lg:mt-0 lg:grid lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-x-20">
      <ol className="space-y-16 lg:space-y-0 lg:pb-[12vh]">
        {STEPS.map((step, i) => (
          <li
            key={step.title}
            ref={(el) => { refs.current[i] = el; }}
            data-step={i}
            className={`transition-opacity duration-300 lg:flex lg:min-h-[62vh] lg:flex-col lg:justify-center ${active === i ? '' : 'lg:opacity-35'}`}
          >
            <h3 className="text-2xl font-semibold tracking-tight text-fg lg:text-[32px] lg:leading-tight">{step.title}</h3>
            <p className="mt-3 max-w-md text-base leading-relaxed text-fg-2 lg:text-[17px]">{step.text}</p>
            {/* Phones get the phone screens, at the size they really are. */}
            <img src={src(`phone-${step.image}`)} alt={step.alt} width="780" height={step.phoneHeight || 960} loading="lazy" className="-mx-5 mt-5 w-[calc(100%+2.5rem)] max-w-[480px] sm:-mx-3 lg:hidden" />
          </li>
        ))}
      </ol>
      <div className="hidden lg:block">
        <div className="sticky top-[calc(50vh-280px)] aspect-[1500/1050] w-full xl:w-[calc(100%+6vw)]" aria-hidden="true">
          {STEPS.map((step, i) => (
            <img key={step.image} src={src(step.image)} alt="" width="1500" height="1050" loading="lazy" className={`absolute inset-0 h-full w-full object-contain object-left transition-opacity duration-500 ${active === i ? 'opacity-100' : 'opacity-0'}`} />
          ))}
        </div>
      </div>
    </div>
  );
}
