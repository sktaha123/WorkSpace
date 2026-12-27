// What the goal forms hold, and what the server gets from them.
import { workToday } from '../../utils/days';
import { SOURCES } from '../../utils/okr';

/** A number to follow, as the form holds it. */
export const NEW_NUMBER = { kind: 'REACH', source: 'ENTRIES', aim: 'REACH', start_value: '', target_value: '', unit: '', task_word: '', so_far: '' };

/** The same for a number that exists. */
export const numberOf = (kr) => ({
  ...NEW_NUMBER, source: kr.source, aim: kr.aim, kind: kr.aim !== 'REACH' ? 'KEEP' : kr.type === 'BINARY' || kr.source === 'WORK' ? 'FINISH' : 'REACH',
  start_value: Number(kr.start_value), target_value: Number(kr.target_value), unit: kr.type === 'PERCENT' ? '%' : kr.unit || '', task_word: kr.task_word || '',
});

export const typeOf = ({ kind, source, unit }) => {
  if (kind === 'FINISH') return source === 'WORK' ? 'PERCENT' : 'BINARY';
  return SOURCES[source].percent || (source === 'CHECKIN' && unit.trim() === '%') ? 'PERCENT' : 'NUMERIC';
};

/** What the server needs to know about it. */
export function numberBody(value) {
  const { kind, source, aim, start_value, target_value, unit, task_word } = value;
  const type = typeOf(value);
  return {
    type, source, aim,
    ...(type === 'BINARY' ? {} : { start_value: kind === 'REACH' && source === 'CHECKIN' ? Number(start_value || 0) : 0, target_value: source === 'WORK' ? 100 : target_value === '' ? '' : Number(target_value) }),
    ...(type === 'NUMERIC' ? { unit: unit.trim() } : {}),
    ...(SOURCES[source].word ? { task_word: task_word.trim() } : {}),
  };
}

/** When a goal runs, as the form holds it. */
export const timeOf = (goal) => ({ repeats: goal?.repeats || '', start_date: goal?.start_date || goal?.cycle?.start_date || workToday(), end_date: goal?.end_date || goal?.cycle?.end_date || '' });
export const timeBody = ({ repeats, start_date, end_date }) => (repeats ? { repeats } : { repeats: null, start_date, end_date });

const ROUND = [100000, 10000, 1000, 100, 10, 1];

/** Equal parts that people can remember: the rest goes to the first ones. */
export function equalParts(total, people) {
  const step = ROUND.find((r) => total % r === 0 && total / r >= people * 5) || (Number.isInteger(total) && total >= people ? 1 : 0.01);
  const units = Math.round(total / step);
  const each = Math.floor(units / people);
  return Array.from({ length: people }, (_, i) => Number(((each + (i < units - each * people ? 1 : 0)) * step).toFixed(2)));
}

export const sharesBody = (value) => Object.entries(value).map(([user_id, target]) => ({ user_id, target: target === '' ? null : Number(target) }));
export const sharesOf = (shares) => Object.fromEntries(shares.map((s) => [s.user_id, s.target === null ? '' : String(s.target)]));
