// The drawn parts of the website. vite.config.js puts them in index.html where a comment names them, so the page
// arrives complete and the browser has nothing to work out.
import { GOAL, HEIGHT, STRAND, THREADS } from '../components/brandPaths.js';

const COLORS = ['#d23a50', '#ec6842', '#a32739', '#f0aaa0'];

const logo = (size, id) => {
  const t = THREADS[size];
  return `<svg viewBox="0 0 ${t.width} ${HEIGHT}" fill="none" aria-hidden="true"><clipPath id="${id}"><path d="${STRAND}"/></clipPath><path fill="currentColor" d="${GOAL}"/><path clip-path="url(#${id})" stroke="currentColor" stroke-width="${t.cutWidth}" d="${t.cuts}"/><path stroke="currentColor" stroke-width="${t.tailWidth}" d="${t.tail}"/></svg>`;
};

const line = (count, at) => `M${Array.from({ length: count + 1 }, (_, i) => at(i / count).map((n) => n.toFixed(1)).join(' ')).join('L')}`;

// Out of the last picture of the story and down behind the screens. site.js draws the same seven lines before it, from
// the middle of the phone: 50 of 100 here.
const strands = () => Array.from({ length: 7 }, (_, k) => `<path stroke="${COLORS[k % 4]}" d="${line(60, (t) => [50 + (k - 3) * (4 + 26 * Math.sin(t * 5) ** 2 * Math.cos(t * 4 + k * 0.2)) + 22 * Math.sin(t * 6.3) * t, t * 100])}"/>`).join('');

const SCREENS = [
  ['home', 'Home', 'What needs you today.'],
  ['reports', 'Reports', 'What got done, and where work is stuck.'],
  ['time', 'Attendance', 'Who is in, day by day.'],
  ['people', 'People', 'Your team, and what each person can do.'],
  ['chat', 'Chat', 'One person, a group or everyone.'],
];
const screens = () => `${SCREENS.map(([id], i) => `<input type="radio" name="screen" id="s-${id}"${i ? '' : ' checked'}>`).join('')}
<div class="tabs">${SCREENS.map(([id, name]) => `<label for="s-${id}">${name}</label>`).join('')}</div>
${SCREENS.map(([id, name, text]) => `<div class="shot"><p>${text}</p><picture><source media="(min-width: 1024px)" srcset="/landing/${id}-1200.webp 1200w, /landing/${id}.webp 2000w" sizes="(min-width: 1408px) 1046px, 76vw" width="2000" height="1250"><img src="/landing/m-${id}.webp" width="780" height="1000" loading="lazy" decoding="async" alt="The ${name} screen of an example company"></picture></div>`).join('\n')}
<style>${SCREENS.map(([id], i) => `#s-${id}:checked~.tabs label:nth-child(${i + 1}){color:var(--fg);border-color:var(--red)}#s-${id}:focus-visible~.tabs label:nth-child(${i + 1}){outline:2px solid;outline-offset:2px}#s-${id}:checked~.shot:nth-of-type(${i + 2}){display:block}`).join('')}</style>`;

export const parts = { logo: logo('small', 'a'), wordmark: logo('large', 'b'), strands: strands(), screens: screens() };
