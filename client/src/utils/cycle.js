// Where today falls inside an OKR cycle. Display only: goal health comes from the database.
const DAY_MS = 86400000;
const dayNumber = (value) => {
  const [y, m, d] = String(value).slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
};

export function cycleTiming(cycle, now = new Date()) {
  if (!cycle?.start_date || !cycle?.end_date) return null;
  const start = dayNumber(cycle.start_date);
  const end = dayNumber(cycle.end_date);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS;
  const total = Math.max(1, end - start + 1);
  const elapsed = Math.max(0, Math.min(100, ((today - start + 1) / total) * 100));

  if (today < start) {
    const n = start - today;
    return { elapsed, text: `Starts in ${n} ${n === 1 ? 'day' : 'days'}` };
  }
  if (today > end) return { elapsed, text: 'Ended' };
  const left = end - today;
  return { elapsed, text: left === 0 ? 'Last day' : `${left} ${left === 1 ? 'day' : 'days'} left` };
}
