// Goals and checklists a business can start with (docs/business-templates.md). They are only words in the app: a company
// has one once it chooses it, and can change everything first and later. A money goal has no amount, because only the
// company knows it. `lists` are names from readyChecklists.js.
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
  },
  REAL_ESTATE: {
    goals: [add('Deals closed', 'deals'), add('Fees earned', '₹'), tasks('Site visits done', 'visit', 'WEEK'), add('New properties listed', 'properties'), onTime()],
    lists: ['New enquiry', 'Site visit', 'New property to sell or rent', 'Closing a deal'],
  },
  REPAIR: {
    goals: [add('Money collected', '₹'), tasks('Jobs finished'), onTime(), firstTime(), happy(), complaints(2)],
    lists: ['Repair visit', 'AC service', 'Fitting at a new place', 'Home or office cleaning'],
  },
  SHOP: {
    goals: [add('Monthly sales', '₹'), add('New customers', 'customers'), onTime(95), complaints(2)],
    lists: ['Opening', 'Closing', 'Goods arrive', 'Kitchen cleaning'],
  },
  TEAM: {
    goals: [add('Money invoiced', '₹'), add('New clients', 'clients'), onTime(), firstTime(85)],
    lists: ['New client', 'Design for a client', 'Monthly report', 'First day of a new person'],
  },
};

export const readyLists = (business) => (READY_BUSINESSES[business]?.lists || []).map((name) => READY.find((r) => r.name === name));
