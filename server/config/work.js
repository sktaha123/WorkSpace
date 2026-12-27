// How a company names its work: the steps a task goes through and the extra things to fill in (docs/work-setup.md).
// A step always belongs to one of the four statuses. Those decide everything (approval, goals, reports); a step only
// says more about where the task is. client/src/utils/work.js has the same rules.
const { randomUUID } = require('crypto');
const { isDay } = require('../utils/input');

const CURRENCIES = ['₹', '$', '€', '£'];
const KINDS = ['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED'];
const USUAL_STAGES = [
  { id: 'TODO', name: 'To do', kind: 'TODO' },
  { id: 'IN_PROGRESS', name: 'In progress', kind: 'IN_PROGRESS' },
  { id: 'REVIEW', name: 'In review', kind: 'REVIEW' },
  { id: 'COMPLETED', name: 'Done', kind: 'COMPLETED' },
];
const FIELD_TYPES = ['TEXT', 'NUMBER', 'MONEY', 'DATE', 'CHOICE', 'YESNO'];
const MAX_STAGES = 12;
const MAX_FIELDS = 10;
const MAX_NAME = 30;
const MAX_OPTIONS = 20;
const MAX_TEXT = 300;
const MAX_NUMBER = 1000000000;

const tidy = (value) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');
const idOf = (value) => (typeof value === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(value) ? value : randomUUID());
const hasTwice = (values) => new Set(values).size !== values.length;

const stagesOf = (company) => (Array.isArray(company?.stages) && company.stages.length ? company.stages : USUAL_STAGES);

/** The steps as sent: { value } to store, null for the usual ones, or { error }. */
const readStages = (sent) => {
  if (sent === null) return { value: null };
  if (!Array.isArray(sent) || sent.length > MAX_STAGES) return { error: `Use up to ${MAX_STAGES} steps.` };
  const value = sent.map((s) => ({ id: idOf(s?.id), name: tidy(s?.name), kind: s?.kind }))
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
  if (value.some((s) => !KINDS.includes(s.kind))) return { error: 'Those steps are not valid.' };
  if (value.some((s) => !s.name)) return { error: 'Give every step a name.' };
  if (value.some((s) => s.name.length > MAX_NAME)) return { error: `The name of a step can have up to ${MAX_NAME} letters.` };
  if (hasTwice(value.map((s) => s.name.toLowerCase()))) return { error: 'Two steps have the same name.' };
  if (hasTwice(value.map((s) => s.id))) return { error: 'Those steps are not valid.' };
  if (KINDS.some((kind) => !value.some((s) => s.kind === kind))) return { error: 'Keep at least one step in every part.' };
  if (value.filter((s) => s.kind === 'REVIEW').length > 1) return { error: 'There is one step for checking the work.' };
  return { value: JSON.stringify(value) === JSON.stringify(USUAL_STAGES) ? null : value };
};

/** The extra things to fill in, as sent: { value } or { error }. */
const readFields = (sent) => {
  if (!Array.isArray(sent) || sent.length > MAX_FIELDS) return { error: `Use up to ${MAX_FIELDS} details.` };
  const value = sent.map((f) => ({
    id: idOf(f?.id), name: tidy(f?.name), type: f?.type, required: f?.required === true,
    ...(f?.type === 'CHOICE' && { options: [...new Set((Array.isArray(f.options) ? f.options : []).map(tidy).filter(Boolean))] }),
  }));
  if (value.some((f) => !FIELD_TYPES.includes(f.type))) return { error: 'Those details are not valid.' };
  if (value.some((f) => !f.name)) return { error: 'Give every detail a name.' };
  if (value.some((f) => f.name.length > MAX_NAME)) return { error: `The name of a detail can have up to ${MAX_NAME} letters.` };
  if (hasTwice(value.map((f) => f.name.toLowerCase())) || hasTwice(value.map((f) => f.id))) return { error: 'Two details have the same name.' };
  const choice = value.find((f) => f.type === 'CHOICE' && (f.options.length < 2 || f.options.length > MAX_OPTIONS || f.options.some((o) => o.length > 60)));
  if (choice) return { error: `Give "${choice.name}" 2 to ${MAX_OPTIONS} short choices.` };
  return { value };
};

const isEmpty = (value) => value === undefined || value === null || value === '';

/** What was filled in for a task, on top of what is there. Only the company's own details count: { value } or { error }. */
const readDetails = (company, sent, before = {}) => {
  if (sent === null || typeof sent !== 'object' || Array.isArray(sent)) return { error: 'Those details are not valid.' };
  const value = { ...before };
  for (const field of company.task_fields || []) {
    if (!(field.id in sent)) continue;
    const given = typeof sent[field.id] === 'string' ? sent[field.id].trim() : sent[field.id];
    if (isEmpty(given)) { delete value[field.id]; continue; }
    // An answer that was right when it was given may stay, also when the choices have changed since.
    if (JSON.stringify(given) === JSON.stringify(before[field.id])) continue;
    const wrong = { error: `Check "${field.name}".` };
    if (field.type === 'NUMBER' || field.type === 'MONEY') {
      const number = typeof given === 'boolean' ? NaN : Number(given);
      if (!Number.isFinite(number) || Math.abs(number) > MAX_NUMBER) return wrong;
      value[field.id] = number;
    } else if (field.type === 'YESNO') {
      if (typeof given !== 'boolean') return wrong;
      value[field.id] = given;
    } else {
      if (typeof given !== 'string' || given.length > MAX_TEXT) return wrong;
      if (field.type === 'DATE' && !isDay(given)) return wrong;
      if (field.type === 'CHOICE' && !field.options.includes(given)) return wrong;
      value[field.id] = given;
    }
  }
  return { value };
};

/** Why this task cannot be sent yet, or null: something that must be filled in is empty. */
const detailsLeft = (company, task) => {
  const missing = (company.task_fields || []).filter((f) => f.required && isEmpty(task.details?.[f.id]));
  if (!missing.length) return null;
  return `Fill in ${missing.map((f) => f.name).join(', ').replace(/, ([^,]+)$/, ' and $1')} first.`;
};

module.exports = { CURRENCIES, KINDS, USUAL_STAGES, FIELD_TYPES, stagesOf, readStages, readFields, readDetails, detailsLeft };
