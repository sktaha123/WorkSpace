// Deadlines are calendar days, so "today" needs one time zone. Every company uses this one for now.
const TIME_ZONE = 'Asia/Kolkata';

/** The calendar day (YYYY-MM-DD) and the hour in that time zone. */
const clock = (now = new Date()) => ({
  today: new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now),
  hour: Number(new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(now)),
});

/** The calendar day a stored deadline stands for. */
const dayOf = (deadline) => new Date(deadline).toISOString().slice(0, 10);

const addDays = (day, count) => new Date(Date.parse(`${day}T00:00:00Z`) + count * 86400000).toISOString().slice(0, 10);

/** The Monday of the week a day is in. */
const mondayOf = (day) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

/** The moment a calendar day begins in that time zone, which has no summer time. */
const startOf = (day) => new Date(`${day}T00:00:00+05:30`);

module.exports = { clock, dayOf, addDays, mondayOf, startOf };
