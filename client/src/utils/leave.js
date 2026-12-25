// Names and wording for leave, shared by its screens. The server counts the days (docs/leave-balance.md).
export const LEAVE_TYPES = [
  { id: 'CASUAL', name: 'Casual' },
  { id: 'SICK', name: 'Sick' },
  { id: 'ANNUAL', name: 'Annual' },
  { id: 'MATERNITY', name: 'Maternity' },
];
export const leaveName = (type) => LEAVE_TYPES.find((t) => t.id === type)?.name || type;
export const dayCount = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** Maternity leave does not concern everyone, so it shows once someone uses it. The form always counts it. */
export const worthShowing = (types) => types.filter((t) => t.type !== 'MATERNITY' || t.used > 0 || t.waiting > 0);

/** Number fields: what was typed, as the server wants it. Empty is null. */
export const toDays = (fields) => Object.fromEntries(LEAVE_TYPES.map(({ id }) => [id, String(fields[id] ?? '').trim() === '' ? null : Number(fields[id])]));
export const toFields = (days) => Object.fromEntries(LEAVE_TYPES.map(({ id }) => [id, days?.[id] ?? '']));
