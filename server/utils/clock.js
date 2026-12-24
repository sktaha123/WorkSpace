// Deadlines are calendar days, so "today" needs one time zone. Every company uses this one for now.
const TIME_ZONE = 'Asia/Kolkata';

/** The calendar day (YYYY-MM-DD) and the hour in that time zone. */
const clock = (now = new Date()) => ({
  today: new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now),
  hour: Number(new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(now)),
});

/** The calendar day a stored deadline stands for. */
const dayOf = (deadline) => new Date(deadline).toISOString().slice(0, 10);

module.exports = { clock, dayOf };
