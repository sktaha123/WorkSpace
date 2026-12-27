// How much of Goalstrand a company sees (docs/company-levels.md). It hides screens; roles still decide who may do what.
// The server checks the same names in server/config/levels.js.
export const LEVELS = [
  { id: 'SIMPLE', name: 'Simple', text: 'Tasks, photos, proof for customers, attendance, leave and chat.', fit: 'Fits most teams of up to 15 people.' },
  { id: 'TEAM', name: 'Team', text: 'All of Simple, with projects, departments, goals and reports.', fit: 'Fits companies with managers.' },
];

export const FEATURES = [
  { id: 'PROJECTS', name: 'Projects', text: 'Group tasks under one deadline.' },
  { id: 'DEPARTMENTS', name: 'Departments', text: 'Teams with their own manager.' },
  { id: 'GOALS', name: 'Goals', text: 'Numbers the company wants to reach.' },
  { id: 'REPORTS', name: 'Reports', text: 'Trends, and a summary every Monday.' },
];

/** `example` fills the empty task form. `photo`: work there is usually shown with a photo, so a new task asks for one. */
export const WORKPLACES = [
  { id: 'CUSTOMER_SITES', name: 'At customers’ places', text: 'Repairs, fitting, cleaning, events', example: 'Repair the air conditioner', customer: 'Sharma Clinic', photo: true },
  { id: 'OFFICE', name: 'In an office', text: 'Design, accounts, software, consulting', example: 'Send the March report', customer: 'Sharma Traders', photo: false },
  { id: 'SHOP', name: 'In a shop', text: 'Retail, restaurant, salon, clinic', example: 'Refill the front shelf', customer: 'Asha Nair', photo: true },
  { id: 'FACTORY', name: 'In a factory', text: 'Making, packing, storing', example: 'Clean machine 3', customer: 'Metro Traders', photo: true },
];

export const TEAM_SIZES = [
  { id: 'ME', name: 'Only me for now', level: 'SIMPLE' },
  { id: 'SMALL', name: '2 to 15 people', level: 'SIMPLE' },
  { id: 'MIDDLE', name: '16 to 75 people', level: 'TEAM' },
  { id: 'LARGE', name: 'More than 75 people', level: 'TEAM' },
];

/** What the company does. It chooses the ready-made goals and checklists (readyBusinesses.js), and where most of its work is. */
export const BUSINESSES = [
  { id: 'SALON', name: 'Salon or spa', text: 'Hair, beauty, massage', workplace: 'SHOP' },
  { id: 'REAL_ESTATE', name: 'Real estate', text: 'Selling and renting out property', workplace: 'CUSTOMER_SITES' },
  { id: 'REPAIR', name: 'Repair and service', text: 'AC, electrical, plumbing, cleaning, fitting', workplace: 'CUSTOMER_SITES' },
  { id: 'INTERIORS', name: 'Interiors and building', text: 'Design, carpentry, painting, construction', workplace: 'CUSTOMER_SITES' },
  { id: 'SHOP', name: 'Shop', text: 'Retail, pharmacy, showroom', workplace: 'SHOP' },
  { id: 'RESTAURANT', name: 'Restaurant or café', text: 'Kitchen, tables, delivery, catering', workplace: 'SHOP' },
  { id: 'FACTORY', name: 'Factory or workshop', text: 'Making, printing, packing', workplace: 'FACTORY' },
  { id: 'AGENCY', name: 'Agency', text: 'Marketing, design, video, events', workplace: 'OFFICE' },
  { id: 'TEAM', name: 'Office or team', text: 'Accounts, software, consulting', workplace: 'OFFICE' },
  { id: 'OTHER', name: 'Something else', text: 'You start empty and make your own' },
];

/** What a new company starts with. An office works in projects even when it is small. */
export const startingSetup = (size, workplace) => {
  const level = TEAM_SIZES.find((s) => s.id === size)?.level || 'TEAM';
  return { level, workplace, extraFeatures: level === 'SIMPLE' && workplace === 'OFFICE' ? ['PROJECTS'] : [] };
};

export const hasFeature = (company, feature) => company?.level !== 'SIMPLE' || (company.extra_features || []).includes(feature);
export const workplaceOf = (company) => WORKPLACES.find((w) => w.id === company?.workplace) || null;
