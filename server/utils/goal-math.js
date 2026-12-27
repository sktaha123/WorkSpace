// How far a goal is and whether that is far enough for today (docs/goals.md). Pure functions, days are YYYY-MM-DD.
const { addDays, mondayOf } = require('./clock');
const { countDays } = require('./leave');

const REPEATS = ['WEEK', 'MONTH', 'QUARTER'];
const ON_TRACK_FROM = 0.9; // of what should be there by today
const AT_RISK_FROM = 0.7;
const NEAR = 0.1; // how far outside a line still counts as close to it
const LAST_STRETCH = 80; // percent of the time after which something that is not done yet is worth a look
const FORECAST_AFTER = 3; // working days: a guess from fewer says nothing
const RANK = { OFF_TRACK: 0, AT_RISK: 1, ON_TRACK: 2 };

const later = (a, b) => (a > b ? a : b);
const earlier = (a, b) => (a < b ? a : b);
const round = (n) => Math.round(n * 100) / 100;
const clamp = (n) => Math.max(0, Math.min(100, n));

/** The first day of the month that is `count` months after the one of `day`. */
const monthStart = (day, count = 0) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 + count, 1)).toISOString().slice(0, 10);

/** The week, month or quarter a day is in. */
const repeatPeriod = (repeats, day) => {
  if (repeats === 'WEEK') return { start: mondayOf(day), end: addDays(mondayOf(day), 6) };
  const months = repeats === 'QUARTER' ? 3 : 1;
  const start = monthStart(day, repeats === 'QUARTER' ? -((Number(day.slice(5, 7)) - 1) % 3) : 0);
  return { start, end: addDays(monthStart(start, months), -1) };
};

/** The period a goal is in on `today`: { start, end }. A goal from before migration 52 has the dates of its cycle. */
const periodOf = (goal, cycle, today) => {
  if (goal.repeats) return repeatPeriod(goal.repeats, later(today, goal.start_date));
  if (goal.end_date) return { start: goal.start_date, end: goal.end_date };
  return cycle ? { start: cycle.start_date, end: cycle.end_date } : null;
};

/** The periods of a repeating goal before the one it is in, newest first. */
const earlierPeriods = (goal, today, most) => {
  const list = [];
  if (!goal.repeats) return list;
  let { start } = periodOf(goal, null, today);
  while (list.length < most) {
    const period = repeatPeriod(goal.repeats, addDays(start, -1));
    if (period.end < goal.start_date) break;
    list.push(period);
    start = period.start;
  }
  return list;
};

/** What the target was on a day: a target changed later does not change what was asked before. */
const targetOn = (keyResult, day) => {
  const old = (keyResult.past_targets || []).filter((t) => t.until >= day).sort((a, b) => (a.until < b.until ? -1 : 1))[0];
  return Number(old ? old.target : keyResult.target_value);
};

/**
 * The time of a goal in working days. What should be there is asked at the end of a day, so today does not count as
 * gone yet, but it is one of the days left. A repeating goal is only held to the days since it was made.
 */
const paceOf = (goal, period, today, { rules = null, holidays = [] } = {}) => {
  const from = goal.repeats ? later(period.start, earlier(goal.start_date, period.end)) : period.start;
  const days = (start, end) => countDays(start, end, rules && { ...rules, holidays }, holidays);
  const total = days(from, period.end);
  const gone = days(from, earlier(addDays(today, -1), period.end));
  const ended = today > period.end;
  const works = today >= from && !ended && days(today, today) > 0;
  return { total, gone, works, left: ended ? 0 : days(later(today, from), period.end), ended, elapsed: ended ? 100 : total ? clamp((gone / total) * 100) : 0 };
};

/** What is still needed per working day to get there, or null when that says nothing. */
const perDay = (target, value, pace) => (pace.left > 0 && target > value ? round((target - value) / pace.left) : null);

/**
 * What today asks for: what was missing this morning, shared by the days left. { done, target }, or null on a day off,
 * and once the goal was reached before today.
 */
const todayOf = (target, value, done, pace) => {
  const missing = target - (value - done);
  return pace.works && pace.left > 0 && missing > 0 ? { done, target: round(missing / pace.left) } : null;
};

/**
 * One number of a goal: { value, target, progress_pct, health, expected, need_per_day, forecast }. `value` is null when
 * there is nothing to judge yet, such as a share of finished tasks before any was finished.
 */
const judge = (keyResult, value, pace, target = Number(keyResult.target_value)) => {
  const base = { value, target, expected: null, need_per_day: null, forecast: null };
  if (keyResult.aim !== 'REACH') {
    if (value === null) return { ...base, progress_pct: null, health: null };
    const inside = keyResult.aim === 'AT_LEAST' ? value >= target : value <= target;
    const close = Math.abs(value - target) <= Math.abs(target) * NEAR;
    const share = inside ? 100 : keyResult.aim === 'AT_LEAST' ? (value / target) * 100 : (target / value) * 100;
    return { ...base, progress_pct: round(clamp(share)), health: inside ? 'ON_TRACK' : close ? 'AT_RISK' : 'OFF_TRACK' };
  }
  const start = Number(keyResult.start_value);
  const pct = round(clamp((((value ?? start) - start) / (target - start)) * 100));
  const done = { ...base, value: value ?? start, progress_pct: pct };
  if (pct >= 100) return { ...done, health: 'ON_TRACK' };
  if (pace.ended) return { ...done, health: pct >= ON_TRACK_FROM * 100 ? 'AT_RISK' : 'OFF_TRACK' };
  if (keyResult.type === 'BINARY') return { ...done, health: pace.elapsed >= LAST_STRETCH ? 'AT_RISK' : 'ON_TRACK' };
  const ratio = pace.elapsed ? pct / pace.elapsed : 1;
  const up = target > start;
  return {
    ...done,
    expected: round(start + (target - start) * (pace.elapsed / 100)),
    need_per_day: up && keyResult.source !== 'WORK' ? perDay(target, done.value, pace) : null,
    forecast: up && start === 0 && keyResult.source !== 'WORK' && pace.gone >= FORECAST_AFTER ? round((done.value / pace.gone) * pace.total) : null,
    health: ratio >= ON_TRACK_FROM ? 'ON_TRACK' : ratio >= AT_RISK_FROM ? 'AT_RISK' : 'OFF_TRACK',
  };
};

/** All its numbers together: progress by weight, and as healthy as the weakest one. */
const summarise = (goal, keyResults, pace) => {
  const known = keyResults.filter((k) => k.progress.progress_pct !== null);
  const weight = known.reduce((sum, k) => sum + Number(k.weight), 0);
  const judged = keyResults.map((k) => k.progress.health).filter(Boolean).sort((a, b) => RANK[a] - RANK[b]);
  return {
    key_result_count: keyResults.length,
    progress_pct: weight ? round(known.reduce((sum, k) => sum + Number(k.weight) * k.progress.progress_pct, 0) / weight) : 0,
    // A line to stay above or below has nothing to do with how much time is gone.
    elapsed_pct: pace && (!keyResults.length || keyResults.some((k) => k.aim === 'REACH')) ? round(pace.elapsed) : null,
    health: goal.health_override || judged[0] || null,
  };
};

module.exports = { REPEATS, repeatPeriod, periodOf, earlierPeriods, targetOn, paceOf, todayOf, judge, summarise };
