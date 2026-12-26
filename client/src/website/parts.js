// The drawn parts of the website. vite.config.js puts them in index.html where a comment names them, so the page
// arrives complete and the browser has nothing to work out.
import { GOAL, HEIGHT, STRAND, THREADS } from '../components/brandPaths.js';

const logo = (size, id) => {
  const t = THREADS[size];
  return `<svg viewBox="0 0 ${t.width} ${HEIGHT}" fill="none" aria-hidden="true"><clipPath id="${id}"><path d="${STRAND}"/></clipPath><path fill="currentColor" d="${GOAL}"/><path clip-path="url(#${id})" stroke="currentColor" stroke-width="${t.cutWidth}" d="${t.cuts}"/><path stroke="currentColor" stroke-width="${t.tailWidth}" d="${t.tail}"/></svg>`;
};

const icon = (paths) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
const TICK = icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
const ICONS = {
  reviews: '<path d="M8.5 12l2.5 2.5L20 5.5M20 12v5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h7"/>',
  work: '<path d="M4 7h2M4 12h2M4 17h2M10 7h10M10 12h10M10 17h10"/>',
  chat: '<path d="M20 11.5a8 8 0 1 0-3.2 6.4L20 19l-.8-3.2a8 8 0 0 0 .8-4.3z"/>',
  time: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  goals: '<path d="M4 7h11M4 12h16M4 17h7"/>',
};

/* The working copy of the app on the first screen. Its look follows the app (light theme); site.js makes it work. */
const PEOPLE = { RM: ['Ravi Menon', '#7a5a1c'], AN: ['Asha Nair', '#7a5a1c'], AK: ['Arjun Kumar', '#3453a4'], SR: ['Sunil Rao', '#586174'], FK: ['Farah Khan', '#a33b59'], DJ: ['Deepak Joshi', '#7a5a1c'], MR: ['Meera Rao', '#a33b59'] };
const face = (id) => `<span class="face" style="--c:${PEOPLE[id][1]}" aria-hidden="true">${id}</span>`;
const first = (id) => PEOPLE[id][0].split(' ')[0];

const PHOTO = (sizes) => `<img src="/site/proof-420.webp" srcset="/site/proof-420.webp 420w, /site/proof.webp 840w" sizes="${sizes}" width="840" height="630" alt="A round table with three chairs and a plant beside it">`;
const REVIEWS = [
  ['RM', 'Set up the waiting area', 'Lotus Dental', 'The table and the chairs are in place.', `<figure class="photo">${PHOTO('(min-width: 1024px) 380px, 86vw')}<figcaption>Taken in the app, 11:40 am</figcaption></figure>`],
  ['SR', 'Count the stock', 'the office', 'All 212 boxes are there. The list is in the task.', '<p class="dim">No photo was asked for.</p>'],
];
const TASKS = [
  ['Call back the new client', 'Today', 'Hotel Sunrise', 'AN'],
  ['Pay the electricity bill', 'Late, 25 Dec', 'Office', 'FK', 'late'],
  ['Plan the January shifts', '27 Dec', 'Office', 'DJ'],
  ['Send the offer for the second floor', '28 Dec', 'Lotus Dental', 'AK'],
  ['Check the invoices of December', '30 Dec', 'Office', 'FK'],
];
const TALK = [
  ['AK', 'Good morning. Lotus Dental is first today.', '8:42'],
  ['RM', 'On my way. The chairs are with me.', '8:47'],
  ['', 'Thank you. Please add a photo when it is done.', '8:55'],
  ['RM', 'Done, it is in the task.', '11:42'],
  ['AK', 'Sharma Traders need the price list by 4 pm.', '11:46'],
];
const IN = [['SR', '9:05'], ['MR', '9:11'], ['AN', '9:16'], ['AK', '9:22'], ['RM', '9:33'], ['FK', '9:44'], ['DJ', '']];
const GOALS = [['Finish 12 projects this winter', 67, 'ok', 'On track', 8], ['Answer clients the same day', 78, 'ok', 'On track'], ['Win 8 new clients', 38, 'warn', 'At risk'], ['Open the studio in Pune', 20, 'bad', 'Off track']];
export const goal = ([name, value, tone, word, count]) => `<li class="${tone}"${count ? ` data-count="${count}"` : ''}><b>${name}</b><span class="bar" style="--v:${value}%"><i></i></span><em>${word}</em></li>`;

const VIEWS = [
  ['reviews', 'Reviews', 'Finished work waits here for your yes.', `<div class="split"><ul class="pick">${REVIEWS.map(([who, name, client], n) => `<li><button type="button" data-review="${n}"${n ? '' : ' aria-current="true"'}>${face(who)}<span><b>${name}</b><small>${first(who)}, ${client}</small></span></button></li>`).join('')}</ul>
<div class="papers">${REVIEWS.map(([who, name, client, note, proof], n) => `<article class="paper" data-says="${first(who)} gets a message."${n ? ' hidden' : ''}><h3>${name}</h3><p class="dim">Sent by ${PEOPLE[who][0]}, for ${client}</p><p class="note">${note}</p>${proof}<div class="decide"><button type="button" class="soft" data-back>Send back</button><button type="button" class="go" data-yes>${TICK}Approve</button></div><p class="answer" role="status"></p></article>`).join('')}<p class="empty" hidden>${TICK}Nothing is waiting for you.</p></div></div>`],
  ['work', 'My work', 'What to do, in order of what is due first.', `<ul class="tasks">${TASKS.map(([name, when, where, who, late]) => `<li><span class="${late || 'dot'}"></span><span><b>${name}</b><small><u class="${late || ''}">${when}</u>, ${where}</small></span>${face(who)}<button type="button" class="soft" data-task>Start</button></li>`).join('')}</ul>`],
  ['chat', 'Chat', '', `<p class="room">${face('MR')}<b>Everyone</b><small>7 people</small></p><ol class="talk" tabindex="0" aria-label="Messages">${TALK.map(([who, text, at]) => `<li${who ? '' : ' class="mine"'}>${who ? face(who) : ''}<p>${who ? `<small>${first(who)}</small>` : ''}${text} <time>${at}</time></p>${who === 'AK' && at === '11:46' ? '<button type="button" class="soft" data-make>Make a task</button>' : ''}</li>`).join('')}</ol><form class="say"><label class="hide" for="say">Message</label><input id="say" placeholder="Message Everyone" autocomplete="off" maxlength="120"><button class="go" type="submit">Send</button></form>`],
  ['time', 'Time', 'Who is in today. Touch a name to mark them.', `<p class="count"><b id="in">6</b> of 7 are in</p><ul class="team">${IN.map(([who, at]) => `<li><button type="button" aria-pressed="${!!at}" data-in>${face(who)}<b>${first(who)}</b><small>${at || 'Not in yet'}</small></button></li>`).join('')}</ul>`],
  ['goals', 'Goals', 'The upright line is today. A bar that reaches it is keeping pace.', `<ul class="goals">${GOALS.map(goal).join('')}</ul>`],
];
const badge = { reviews: '<em id="waiting">2</em>' };
const app = () => `<div class="side"><p class="firm"><span class="face" style="--c:#a33b59" aria-hidden="true">NS</span><span><b>Nila Studio</b><small>Owner</small></span></p><div class="menu" role="group" aria-label="Screens of the app">${VIEWS.map(([id, name], n) => `<button type="button" data-open="${id}"${n ? '' : ' aria-current="true"'}>${icon(ICONS[id])}<span>${name}</span>${badge[id] || ''}</button>`).join('')}</div><p class="me">${face('MR')}<span>Meera Rao</span></p></div>
<div class="views">${VIEWS.map(([id, name, text, body], n) => `<section id="v-${id}" aria-label="${name}"${n ? ' hidden' : ''}>${text ? `<h2>${name}</h2><p class="dim">${text}</p>` : ''}${body}</section>`).join('')}</div>`;

/* Real pictures of the app, light, with the same made-up company. */
const SCREENS = [
  ['work', 'Work', 'Every open task with its person and its date, late ones first.'],
  ['time', 'Attendance and leave', 'Every day of the month, for everyone.'],
  ['calendar', 'Calendar', 'What is due, who is away, and when you are closed.'],
  ['reports', 'Reports', 'What got finished, what was sent back, and where work is stuck.'],
];
const screens = () => SCREENS.map(([id, name, text]) => `<li><picture><source media="(min-width: 700px)" srcset="/site/${id}-1100.webp 1100w, /site/${id}.webp 1800w" sizes="(min-width: 1400px) 1000px, 72vw" width="1800" height="1125"><img src="/site/m-${id}.webp" width="780" height="1688" loading="lazy" decoding="async" alt="${name} in Goalstrand, with an example company"></picture><h3>${name}</h3><p>${text}</p></li>`).join('\n');

const LEVELS = [['Tasks with photos', 1], ['Pages for your customers', 1], ['Attendance and leave', 1], ['Chat', 1], ['Projects'], ['Departments'], ['Goals'], ['Reports']];
const levels = () => LEVELS.map(([name, both]) => `<tr><th scope="row">${name}</th><td>${both ? `${TICK}<span class="hide">Yes</span>` : '<span class="hide">No</span>'}</td><td>${TICK}<span class="hide">Yes</span></td></tr>`).join('');

/* Attendance in the list of what the app does: three people, the last twelve days. */
const DAYS = [['AN', ''], ['RM', '4'], ['DJ', '7 8']];
const days = () => DAYS.map(([who, away]) => `<li>${face(who)}<b>${first(who)}</b><span class="days" role="img" aria-label="${first(who)} was in on ${12 - away.split(' ').filter(Boolean).length} of 12 days">${Array.from({ length: 12 }, (_, n) => `<i${away.split(' ').includes(String(n)) ? ' class="off"' : ''}></i>`).join('')}</span></li>`).join('');

export const parts = { logo: logo('small', 'a'), wordmark: logo('large', 'b'), app: app(), screens: screens(), levels: levels(), days: days(), goals: `<ul class="goals">${GOALS.slice(0, 3).map(goal).join('')}</ul>`, photo: PHOTO('(min-width: 1024px) 560px, 86vw').replace('<img', '<img loading="lazy" decoding="async"'), tick: TICK, ravi: face('RM'), arjun: face('AK'), asha: face('AN') };
