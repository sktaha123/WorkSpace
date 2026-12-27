// Goals and checklists a business can start with (docs/business-templates.md). They are only words in the app: a company
// has one once it chooses it, and can change everything first and later. A money goal has no amount, because only the
// company knows it. `lists` are names from readyChecklists.js,
// `services` lines for the price list, without a price for the same reason, `stages` work steps with their part.
import { READY } from './readyChecklists.js';

const add = (title, unit) => ({ title, repeats: 'MONTH', measure: { type: 'NUMERIC', source: 'ENTRIES', aim: 'REACH', unit } });
const tasks = (title, taskWord, repeats = 'MONTH') => ({ title, repeats, measure: { type: 'NUMERIC', source: 'TASKS_DONE', aim: 'REACH', task_word: taskWord } });
const share = (source, title, target) => ({ title, repeats: 'MONTH', measure: { type: 'PERCENT', source, aim: 'AT_LEAST', target_value: target } });
const onTime = (target = 90) => share('ON_TIME', 'Work finished on time', target);
const firstTime = (target = 90) => share('FIRST_TIME', 'Work right the first time', target);
const happy = (target = 95) => share('HAPPY', 'Happy customers', target);
const complaints = (target = 2) => ({ title: 'Few complaints', repeats: 'MONTH', measure: { type: 'NUMERIC', source: 'COMPLAINTS', aim: 'AT_MOST', target_value: target } });

export const READY_BUSINESSES = {
  SALON: {
    goals: [add('Monthly sales', '₹'), add('Products sold', '₹'), add('New customers', 'customers'), happy(), complaints(2)],
    lists: ['Opening the salon', 'Hair colour', 'Facial', 'Closing the salon'],
    services: ['Haircut', 'Beard trim', 'Hair colour', 'Facial', 'Head massage'],
  },
  REAL_ESTATE: {
    goals: [add('Deals closed', 'deals'), add('Fees earned', '₹'), tasks('Site visits done', 'visit', 'WEEK'), add('New properties listed', 'properties'), onTime()],
    lists: ['New enquiry', 'Site visit', 'New property to sell or rent', 'Closing a deal'],
    fields: [{ name: 'Area', type: 'TEXT' }, { name: 'Budget', type: 'MONEY' }, { name: 'Buy or rent', type: 'CHOICE', options: ['Buy', 'Rent'] }],
  },
  REPAIR: {
    goals: [add('Money collected', '₹'), tasks('Jobs finished'), onTime(), firstTime(), happy(), complaints(2)],
    lists: ['Repair visit', 'AC service', 'Fitting at a new place', 'Home or office cleaning'],
    services: ['Visit charge', 'AC service', 'Repair', 'Fitting', 'Cleaning'],
    stages: [['New', 'TODO'], ['On the way', 'IN_PROGRESS'], ['Working', 'IN_PROGRESS'], ['Being checked', 'REVIEW'], ['Done', 'COMPLETED'], ['Paid', 'COMPLETED']],
    fields: [{ name: 'Machine and model', type: 'TEXT' }, { name: 'Under warranty', type: 'YESNO' }],
  },
  SHOP: {
    goals: [add('Monthly sales', '₹'), add('New customers', 'customers'), onTime(95), complaints(2)],
    lists: ['Opening', 'Closing', 'Goods arrive', 'Kitchen cleaning'],
  },
  INTERIORS: {
    goals: [add('Money collected', '₹'), add('New projects signed', 'projects'), tasks('Site visits done', 'visit', 'WEEK'), onTime(85), happy()],
    lists: ['First visit to a site', 'Site check of the week', 'Fitting at a new place', 'Handing over the site'],
    services: ['Site visit', 'Design of one room', 'Painting of one room', 'Wardrobe', 'Kitchen'],
    stages: [['To do', 'TODO'], ['Measuring', 'IN_PROGRESS'], ['Making', 'IN_PROGRESS'], ['Fitting', 'IN_PROGRESS'], ['Being checked', 'REVIEW'], ['Done', 'COMPLETED'], ['Paid', 'COMPLETED']],
    fields: [{ name: 'Room', type: 'TEXT' }, { name: 'Size', type: 'TEXT' }, { name: 'Material', type: 'TEXT' }],
  },
  RESTAURANT: {
    goals: [add('Monthly sales', '₹'), add('Catering orders', 'orders'), onTime(95), happy(), complaints(3)],
    lists: ['Opening the kitchen', 'Setting the tables', 'Kitchen cleaning', 'Goods arrive', 'Closing the restaurant'],
  },
  FACTORY: {
    goals: [add('Pieces made', 'pieces'), tasks('Orders finished'), onTime(), firstTime(95), complaints(2)],
    lists: ['Start of a shift', 'Machine cleaning', 'Packing an order', 'Loading a truck'],
    stages: [['Waiting', 'TODO'], ['Being made', 'IN_PROGRESS'], ['Being packed', 'IN_PROGRESS'], ['Being checked', 'REVIEW'], ['Ready', 'COMPLETED'], ['Sent', 'COMPLETED']],
    fields: [{ name: 'Order number', type: 'TEXT' }, { name: 'Pieces', type: 'NUMBER' }],
  },
  AGENCY: {
    goals: [add('Money invoiced', '₹'), add('New clients', 'clients'), tasks('Posts published', 'post', 'WEEK'), onTime(), firstTime(80)],
    lists: ['New client', 'New campaign', 'Social media post', 'Design for a client', 'Monthly report'],
    services: ['Logo', 'Social media for a month', 'Short video', 'Website'],
    stages: [['To do', 'TODO'], ['Making it', 'IN_PROGRESS'], ['With the client', 'IN_PROGRESS'], ['In review', 'REVIEW'], ['Done', 'COMPLETED'], ['Invoiced', 'COMPLETED']],
  },
  TEAM: {
    goals: [add('Money invoiced', '₹'), add('New clients', 'clients'), onTime(), firstTime(85)],
    lists: ['New client', 'Design for a client', 'Monthly report', 'First day of a new person'],
  },
};

/** What a ready-made start offers, in one shape: a business from here, or a template somebody saved (docs/business-templates.md). */
export const kitOf = (business, template) => {
  if (template) return { goals: [], checklists: [], services: [], stages: null, taskFields: [], ...template.content };
  const { goals = [], services = [], stages, fields = [] } = READY_BUSINESSES[business] || {};
  return {
    goals, checklists: readyLists(business).map(({ name, steps }) => ({ name, steps })), services: services.map((name) => ({ name, price: '' })),
    stages: stages ? stages.map(([name, kind]) => ({ name, kind })) : null, taskFields: fields,
  };
};

export const readyLists = (business) => (READY_BUSINESSES[business]?.lists || []).map((name) => READY.find((r) => r.name === name));
