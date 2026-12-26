// The numbers behind the Reports charts, ready to draw. Display only: the server counts.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MOST_DAYS = 45; // more columns than this are too thin to touch on a phone
const MOST_WEEKS = 20;

const at = (day) => new Date(`${day}T00:00:00Z`);
const short = (day) => `${at(day).getUTCDate()} ${MONTHS[at(day).getUTCMonth()]}`;
const localToday = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};
const mondayOf = (day) => {
  const date = at(day);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
};

/**
 * One point per day, week or month, up to today. `performance` comes from the dashboard endpoint, a point per
 * day, or per month when `monthly`. Long periods are added up, so every column stays wide enough to press.
 * Returns { unit, points: [{ key, day, label, name, completed, created, rejected }] }: label for the axis, name in full.
 */
export function chartPoints(performance = [], monthly = false, today = localToday()) {
  const rows = performance.filter((p) => p.day && p.day <= today);
  const unit = monthly || rows.length > MOST_WEEKS * 7 ? 'month' : rows.length > MOST_DAYS ? 'week' : 'day';
  const points = new Map();
  for (const row of rows) {
    const key = unit === 'month' ? row.day.slice(0, 7) : unit === 'week' ? mondayOf(row.day) : row.day;
    if (!points.has(key)) {
      const month = MONTHS[at(row.day).getUTCMonth()];
      points.set(key, {
        key, day: row.day, completed: 0, created: 0, rejected: 0,
        label: unit === 'month' ? month : short(row.day),
        name: unit === 'month' ? `${month} ${row.day.slice(0, 4)}` : unit === 'week' ? `Week of ${short(row.day)}` : `${WEEKDAYS[at(row.day).getUTCDay()]}, ${short(row.day)}`,
      });
    }
    const point = points.get(key);
    for (const what of ['completed', 'created', 'rejected']) point[what] += Number(row[what]) || 0;
  }
  return { unit, points: [...points.values()] };
}

/** Monday is 0. */
export const weekdayIndex = (day) => (at(day).getUTCDay() + 6) % 7;

/** Hours as a person would say them. */
export function howLong(hours) {
  if (!hours) return null;
  const [n, word] = hours < 1 ? [Math.max(1, Math.round(hours * 60)), 'minute'] : hours < 48 ? [Math.round(hours), 'hour'] : [Math.round(hours / 24), 'day'];
  return `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
}
