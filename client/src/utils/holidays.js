import { addDays } from './days';

/** The name of the holiday on a day, or undefined. `holidays` is null when it did not load. */
export const holidayOn = (holidays, day) => holidays?.find((h) => h.day === day)?.name;

/** Days in a row with the same name, as one: [{ name, from, to }]. */
export const inRuns = (holidays) => holidays.reduce((runs, { day, name }) => {
  const last = runs.at(-1);
  if (last && last.name === name && addDays(last.to, 1) === day) last.to = day;
  else runs.push({ name, from: day, to: day });
  return runs;
}, []);

// India's holidays that are on the same date every year. The others move, so the Owner enters those.
const FIXED = [['01-26', 'Republic Day'], ['08-15', 'Independence Day'], ['10-02', 'Gandhi Jayanti'], ['12-25', 'Christmas']];

/** The next time each of them comes, first one first, without the days that are marked already. */
export const suggested = (holidays, today) => {
  const year = Number(today.slice(0, 4));
  return FIXED
    .map(([date, name]) => ({ name, day: `${year}-${date}` >= today ? `${year}-${date}` : `${year + 1}-${date}` }))
    .filter(({ day }) => !holidayOn(holidays, day))
    .sort((a, b) => a.day.localeCompare(b.day));
};
