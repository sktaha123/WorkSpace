// The drawn parts of the website. vite.config.js puts them in index.html where a comment names them, so the page
// arrives complete and the browser has nothing to work out.
import { GOAL, HEIGHT, STRAND, THREADS } from '../components/brandPaths.js';

const logo = (size, id) => {
  const t = THREADS[size];
  return `<svg viewBox="0 0 ${t.width} ${HEIGHT}" fill="none" aria-hidden="true"><clipPath id="${id}"><path d="${STRAND}"/></clipPath><path fill="currentColor" d="${GOAL}"/><path clip-path="url(#${id})" stroke="currentColor" stroke-width="${t.cutWidth}" d="${t.cuts}"/><path stroke="currentColor" stroke-width="${t.tailWidth}" d="${t.tail}"/></svg>`;
};

const icon = (paths) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
const TICK = icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>');

/* The people of the example company */
const PEOPLE = { RM: ['Ravi Menon', '#7a5a1c'], AN: ['Asha Nair', '#4b6b3c'], AK: ['Arjun Kumar', '#3453a4'], SR: ['Sunil Rao', '#586174'], FK: ['Farah Khan', '#a33b59'], DJ: ['Deepak Joshi', '#8a4b1f'], MR: ['Meera Rao', '#5b3a7a'] };
const face = (id, kind = '') => `<span class="face${kind && ` ${kind}`}" style="--c:${PEOPLE[id][1]}" aria-hidden="true">${id}</span>`;

/* Real pictures of the app, light, with the same made-up company. */
const SCREENS = [
  ['home', 'Home', 'What needs you today, on one screen.'],
  ['work', 'Work', 'Every open task with its person and its date, late ones first.'],
  ['reviews', 'Reviews', 'Finished work with its photo. Approve it or send it back.'],
  ['chat', 'Chat', 'Groups, direct messages, and a task from any message.'],
  ['time', 'Attendance and leave', 'Every day of the month, for everyone.'],
  ['calendar', 'Calendar', 'What is due, who is away, and when you are closed.'],
  ['goals', 'Goals', 'What you want to reach, and if you are keeping pace.'],
  ['reports', 'Reports', 'What got finished, what was sent back, and where work is stuck.'],
];
const screens = () => SCREENS.map(([id, name, text]) => `<li><picture><source media="(min-width: 700px)" srcset="/site/${id}-1100.webp 1100w, /site/${id}.webp 1800w" sizes="(min-width: 1400px) 1000px, 72vw" width="1800" height="1125"><img src="/site/m-${id}.webp" width="780" height="1688" loading="lazy" decoding="async" alt="${name} in Goalstrand, with an example company"></picture><h3>${name}</h3><p>${text}</p></li>`).join('\n');

const LEVELS = [['Tasks with photos', 1], ['Pages for your customers', 1], ['Attendance and leave', 1], ['Chat', 1], ['Projects'], ['Departments'], ['Goals'], ['Reports']];
const levels = () => LEVELS.map(([name, both]) => `<tr><th scope="row">${name}</th><td>${both ? `${TICK}<span class="hide">Yes</span>` : '<span class="hide">No</span>'}</td><td>${TICK}<span class="hide">Yes</span></td></tr>`).join('');

/* The first screen: six parts of the app, which come together into one and are then shown one by one (site.js). */
const SIX = [
['Tasks','Everyone knows what to do.','Give each task one person and one date. It arrives on their phone, and late work comes first.','Steps to tick off, tasks that repeat, a reminder before the date.',
 `<ul class="c-t">${[['Set up the waiting area','Today','RM','tick'],['Call back the client','Today','AN',''],['Pay the bill','Late, 25 Dec','FK','late']].map(([a,b,w,c])=>`<li class="${c}"><i>${TICK}</i><span><b>${a}</b><small>${b}</small></span>${face(w)}</li>`).join('')}</ul>`],
['Attendance','See who is in today.','The team marks itself present and asks for leave in the app. You see the days left before you answer.','Holidays, days left for each person, the whole month in one view.',
 `<div class="c-f">${['RM','AN','AK','SR','FK','DJ'].map((i,k)=>face(i, k === 5 ? 'out' : 'in')).join('')}</div><p class="big"><b>6 of 7</b> are in</p>`],
['Chat','Talk where the work is.','Groups, photos and voice messages. One touch turns a message into a task.','Polls, announcements, search, a chat for each project.',
 `<div class="c-c"><p>Need the price list by 4&nbsp;pm.</p><p class="mk">${TICK}New task made</p><p class="me">On it.</p></div>`],
['Photo proof','Get a photo when it is done.','Ask for a photo, and the work cannot be sent without one. You approve it or send it back.','The time on each photo, and photos without internet.',
 `<div class="c-p"><img src="/site/proof.webp" width="840" height="630" alt="A round table with three chairs, set up and ready"></div><p class="yes">${TICK}Approved</p>`],
['Goals','Know if you are on track.','Write down what the company wants to reach. The upright line is today. A bar that reaches it is keeping pace.','Projects with a deadline, departments with their own manager.',
 `<ul class="c-g">${[['Finish 12 projects',75],['Answer the same day',78],['Win 8 clients',38,'w']].map(([a,v,c])=>`<li class="${c||''}"><b>${a}</b><span style="--v:${v/100}"><i></i></span></li>`).join('')}</ul>`],
['Reports','Your day on one page.','What is finished, what is not, who was in, and what customers said. Every Monday the week comes to you by itself.','Charts by person and by month, and where work is stuck.',
 `<div class="c-r">${[46,64,54,78,66,96].map((h,k)=>`<i style="--h:${h}%;--k:${k}"></i>`).join('')}</div><p class="big"><b>102</b> finished this month</p>`]];
const six = {
  names: SIX.map(([name]) => `<span>${name}</span>`).join(''),
  tells: SIX.map(([name, title, text, also]) => `<div class="tell"><p class="nm">${name}</p><h2>${title}</h2><p>${text}</p><p class="al">${also}</p></div>`).join(''),
  dock: SIX.map(([name], k) => `<button type="button" data-go="${k}" aria-label="Show ${name}"></button>`).join(''),
  cards: SIX.map(([name,,,, body], k) => `<div class="card"><div class="fl" style="--k:${k}"><h3>${name}</h3>${body}</div></div>`).join(''),
};

/* What people ask all day, and where they see it instead. */
const ASKS = [
  ['Who does this?', `${face('RM')}Ravi, today`],
  ['Is it done?', '<img src="/site/proof-420.webp" alt="" width="420" height="315" loading="lazy">Yes, 11:40 am'],
  ['Who is in today?', `${face('AN')}${face('AK')}${face('SR')}6 of 7`],
  ['Can I have Friday off?', `${TICK}Yes, 9 days left`],
  ['How far are we?', '<span class="mini"><i></i></span>75%, on track'],
];
const asks = ASKS.map(([question, answer]) => `<li><b>${question}</b><span class="an">${answer}</span></li>`).join('');

/* The other features. Each one is seen at work, with a name of two or three words. */
const list = (n, draw) => Array.from({ length: n }, (_, k) => draw(k)).join('');
const picture = (name, about, body, kind = '') => `<li class="${kind}"><h3>${name}</h3><div class="see" role="img" aria-label="${about}">${body}</div></li>`;
// Who was not in: the person and the day
const AWAY = ['0-8', '1-3', '3-1', '3-2', '4-9', '5-6'];
const more = [
  picture('Who was in, all month', 'A sheet with six people and the days of the month, a green mark for each day someone was in', `<div class="m-in">${['RM', 'AN', 'AK', 'SR', 'FK', 'MR'].map((id, row) => `<p>${face(id)}${list(12, (k) => `<i class="${k % 6 === 5 ? 'shut' : AWAY.includes(`${row}-${k}`) ? '' : 'in'}" style="--k:${k}"></i>`)}</p>`).join('')}</div><p class="m-key"><i class="in"></i>In<i></i>Not in<i class="shut"></i>Closed</p>`, 'wide tall'),
  picture('Checklists', 'Three steps, ticked off one by one', `<ul class="m-list">${['Lights off', 'Doors locked', 'Keys back'].map((step, k) => `<li style="--k:${k}"><i>${TICK}</i>${step}</li>`).join('')}</ul>`),
  picture('“I am stuck”', 'Ravi says that a key is missing, and you hear it at once', `<p class="m-stuck">${face('RM')}<span>The key is missing.</span></p><p class="m-told">You know at once</p>`),
  picture('Calendar', 'A month with the days that have work, and one holiday', `<div class="m-month">${list(28, (k) => `<i class="${k === 17 ? 'today' : k === 24 ? 'closed' : [2, 4, 9, 11, 15, 19, 22].includes(k) ? 'due' : ''}" style="--k:${k}">${k + 1}</i>`)}</div><p class="m-key"><i></i>Holiday</p>`),
  picture('Leave', 'Nine of twelve days are left', `<p class="m-big"><b>9</b> days left</p><div class="m-days">${list(12, (k) => `<i class="${k > 8 ? 'used' : ''}" style="--k:${k}"></i>`)}</div>`),
  picture('Voice messages', 'A voice message of twelve seconds', `<div class="m-voice"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg></span><p>${[30, 55, 40, 80, 60, 95, 45, 70, 35, 85, 60, 40, 75, 100, 55, 80, 45, 65, 30, 50, 75, 40, 60, 25].map((h, k) => `<i style="--h:${h}%;--k:${k}"></i>`).join('')}</p><b>0:12</b></div>`, 'wide low'),
  picture('Polls', 'A poll: five for Friday, two for Saturday', `<ul class="m-poll">${[['Friday', 5], ['Saturday', 2]].map(([day, votes]) => `<li style="--v:${votes / 7}"><i></i><span>${day}</span><b>${votes}</b></li>`).join('')}</ul>`),
  picture('Repeats by itself', 'A task that comes back on five days of the week', `<div class="m-week">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, k) => `<i class="${k < 5 ? 'on-day' : ''}" style="--k:${k}">${day}</i>`).join('')}</div><p class="m-line">Every weekday</p>`),
  picture('Monday summary', 'A summary of the week, day by day', `<div class="m-bars">${[55, 80, 60, 100, 75, 35].map((h, k) => `<i style="--h:${h}%;--k:${k}"></i>`).join('')}</div>`),
  picture('Suggest a task', 'Asha suggests to order more paper, and you accept it', `<p class="m-ask">${face('AN')}<span>Order more paper</span></p><p class="m-yes">${TICK}Accepted</p>`),
  picture('Alerts on the phone', 'An alert: Meera gave you a task', `<p class="m-alert"><img src="/favicon.svg" width="40" height="40" alt="" loading="lazy"><span><b>New task</b><small>Set up the waiting area</small></span><time>now</time></p>`, 'wide low'),
].join('');

const QUESTIONS = [['Starting',[
['What is Goalstrand?','An app to run your team. You give out tasks, your people do them, and you approve, with a photo as proof when you ask for one. Attendance, leave, chat, goals and reports are in it too.'],
['What kind of company is it for?','Any company with a team: an agency, a building firm, a clinic, a shop, a school. It helps most when work happens in more places than you can be.'],
['Is it free?','Yes. Everything is free right now, and you do not need a card.'],
['Do we have to install something?','No. It opens in the browser, on a phone and on a computer. You can add it to your home screen, and then it opens like any other app.'],
['How does my team join?','Send them one link. They sign in, and you accept each person.']]],
['Every day',[
['Who can give out tasks?','Owners, admins and managers. Employees do the tasks they get, and they can suggest one.'],
['Can someone cheat with the photo?','A photo taken in the app shows when it was taken. One chosen from the phone is marked, so you can see the difference. It is good evidence, but no photo is perfect proof.'],
['What if there is no internet?','Screens you opened before still open. Photos wait on the phone and are sent when the internet is back.'],
['Can I start small and add more later?','Yes. Start with Simple and turn on projects, goals or reports when you need them. Nothing gets deleted when you change it.'],
['Does my customer need an account?','No. You send a link, and the page opens. It works for 90 days, and you can turn it off before that.']]],
['Your data',[
['Who sees our work?','People in your company, and their role decides how much. A customer sees one page, and only when you send it.'],
['Do you follow where my people are?','No. The app does not save anyone’s location, and photos taken in it carry none.'],
['Can I take our data out?','Yes. The owner can download tasks, people, attendance, leave and goals as one Excel file.'],
['What happens if someone leaves?','You remove them, and they cannot see the company any more. The work they did stays with you.'],
['What if we stop using it?','The owner can close the company. You have 30 days to open it again, and after that everything is deleted for good.']]]];
const questions = QUESTIONS.map(([title, list]) => `<h3>${title}</h3>${list.map(([ask, answer]) => `<details><summary>${ask}</summary><p>${answer}</p></details>`).join('')}`).join('');

export const parts = { logo: logo('small', 'a'), endlogo: logo('small', 'b'), screens: screens(), levels: levels(), ...six, asks, more, questions };
