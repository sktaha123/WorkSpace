// Steps ordered from most essential → least essential based on feature dependencies.
// Without a Company, nothing else works — so it comes first.
const TOUR_STEPS = [
  {
    target: '.tour-company',
    title: 'Create Your Workspace',
    body: 'Create or select a company. Everything else lives inside it.',
    side: 'right',
  },
  {
    target: '.tour-members',
    title: 'Build Your Team',
    body: 'Invite members to your company. You must have members before you can assign tasks or start projects.',
    side: 'right',
  },
  {
    target: '.tour-okrs',
    feature: 'GOALS',
    title: 'Set goals',
    body: 'Set goals with measurable key results for the company, departments and individuals, then check in on progress each cycle.',
    side: 'right',
  },
  {
    target: '.tour-projects',
    feature: 'PROJECTS',
    title: 'Organize With Projects',
    body: 'Create projects to group related tasks under one deadline and see how many are finished.',
    side: 'right',
  },
  {
    target: '.tour-tasks',
    title: 'My work',
    body: 'Create tasks, assign them and move them across the board.',
    side: 'right',
  },
  {
    target: '.tour-chat',
    title: 'Communicate in Real Time',
    body: 'Message your team. Channels are organized by company and department.',
    side: 'right',
  },
  {
    target: '.tour-verify',
    owner: true,
    title: 'Verify Your Company',
    body: 'Submit your documents to get a verified badge on your company.',
    side: 'right',
  },
];

export default TOUR_STEPS;
