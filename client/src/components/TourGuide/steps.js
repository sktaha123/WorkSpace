// What the menu holds, for someone who opens a company for the first time. A step without its menu item is left out.
const TOUR_STEPS = [
  { target: '.tour-company', title: 'Your company', body: 'Its name is always here. In more than one company, switch from here.' },
  { target: '.tour-tasks', title: 'My work', body: 'What to do, in order of what is due first.' },
  { target: '.tour-projects', feature: 'PROJECTS', title: 'Projects', body: 'Tasks that belong together, with one deadline.' },
  { target: '.tour-okrs', feature: 'GOALS', title: 'Goals', body: 'What the company wants to reach, and how far it is.' },
  { target: '.tour-members', title: 'People', body: 'Who is in the company, and how to reach them.' },
  { target: '.tour-chat', title: 'Chat', body: 'Talk to one person, a group or everyone.' },
  { target: '.tour-verify', owner: true, title: 'Settings', body: 'The company page, what is turned on, and getting verified.' },
].map((step) => ({ side: 'right', ...step }));

export default TOUR_STEPS;
