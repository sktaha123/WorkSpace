// Steps ordered from most essential → least essential based on feature dependencies.
// Without a Company, nothing else works — so it comes first.
const TOUR_STEPS = [
  {
    target: '.tour-company',
    title: 'Create Your Workspace',
    body: 'Start here. Create or select a company — everything in WorkSphere lives inside a company workspace.',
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
    title: 'Set Goals With OKRs',
    body: 'Define objectives and measurable key results for the company, departments and individuals, then check in on progress each cycle.',
    side: 'right',
  },
  {
    target: '.tour-projects',
    title: 'Organize With Projects',
    body: 'Create projects to group related tasks under a single objective and track progress at a high level.',
    side: 'right',
  },
  {
    target: '.tour-tasks',
    title: 'Assign & Track Tasks',
    body: 'The heart of WorkSphere. Create tasks, assign them to team members, and manage progress on the board.',
    side: 'right',
  },
  {
    target: '.tour-chat',
    title: 'Communicate in Real Time',
    body: 'Message your team instantly without switching apps. Channels are organized by company and department.',
    side: 'right',
  },
  {
    target: '.tour-verify',
    title: 'Verify Your Company',
    body: 'Complete verification to unlock trust badges, improve visibility, and manage company-wide notifications.',
    side: 'right',
  },
];

export default TOUR_STEPS;
