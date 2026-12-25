// Calendar days written as YYYY-MM-DD.
export const addDays = (day, count) => new Date(Date.parse(`${day}T00:00:00Z`) + count * 86400000).toISOString().slice(0, 10);
export const dayText = (day, options) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, options);
export const longDay = (day) => dayText(day, { weekday: 'long', day: 'numeric', month: 'long' });

const INDIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
/** Today for attendance, whatever the clock of this device says. The server uses the same day. */
export const workToday = () => INDIA.format(new Date());
