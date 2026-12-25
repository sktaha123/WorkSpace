import { CameraIcon, ReviewIcon, ChatIcon } from './Icons';

const STEPS = [
  { icon: CameraIcon, title: 'Your team takes a photo', text: 'When a job is finished, right in the app.' },
  { icon: ReviewIcon, title: 'You approve it', text: 'Or send it back and say why.' },
  { icon: ChatIcon, title: 'Your customer says it is fine', text: 'On a page you send on WhatsApp.' },
];

/** What Goalstrand does, in three pictures tied together by one thread. For people who just arrived. */
export default function HowItGoes() {
  return (
    <section aria-labelledby="how-it-goes">
      <h2 id="how-it-goes" className="text-sm font-semibold text-fg">How it goes</h2>
      <ol className="relative mt-4 space-y-7">
        <svg className="absolute left-0 top-2 h-[calc(100%-1rem)] w-12" viewBox="0 0 48 200" preserveAspectRatio="none" fill="none" aria-hidden="true">
          <path d="M24 0c-14 30 14 40 0 68s14 38 0 66 8 40 0 66" pathLength="1" strokeWidth="2.5" vectorEffect="non-scaling-stroke" className="ws-scene-thread" />
        </svg>
        {STEPS.map((step) => (
          <li key={step.title} className="relative flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-line-strong bg-canvas text-fg"><step.icon className="h-6 w-6" /></span>
            <span><span className="block text-base font-medium text-fg">{step.title}</span><span className="block text-sm text-fg-3">{step.text}</span></span>
          </li>
        ))}
      </ol>
      <a href="/r/example" target="_blank" rel="noreferrer" className="ws-btn-secondary mt-6">See what a customer gets</a>
    </section>
  );
}
