// How often a task repeats, in words. The server decides the days (server/utils/repeats.js).
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']; // 1 to 7

export const weekdayOf = (day) => new Date(`${day}T00:00:00`).getDay() || 7;

/** The day a weekly repeat starts with: the one of the due date. */
export const firstWeekdays = (day) => [day ? weekdayOf(day) : 1];

/** The schedule after the due date changed: it moves along, unless other days were picked by hand. */
export const followDay = (repeat, oldDay, newDay) => (
  repeat?.frequency === 'WEEK' && newDay && repeat.weekdays.join() === firstWeekdays(oldDay).join()
    ? { ...repeat, weekdays: firstWeekdays(newDay) }
    : repeat
);

const ordinal = (n) => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${(!teen && { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10]) || 'th'}`;
};

export const repeatText = ({ frequency, weekdays, month_day: monthDay }) => {
  if (frequency === 'MONTH') return monthDay > 28 ? `Every month on the ${ordinal(monthDay)}, or the last day` : `Every month on the ${ordinal(monthDay)}`;
  if (weekdays.length === 7) return 'Every day';
  if (weekdays.length === 1) return `Every ${WEEKDAYS[weekdays[0] - 1]}`;
  if (weekdays.join() === '1,2,3,4,5') return 'Monday to Friday';
  if (weekdays.join() === '1,2,3,4,5,6') return 'Monday to Saturday';
  const names = weekdays.map((d) => WEEKDAYS[d - 1].slice(0, 3));
  return `Every ${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
};
