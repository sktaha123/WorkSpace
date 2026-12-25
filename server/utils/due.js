const { clock, dayOf } = require('./clock');

/** A deadline is a whole day in the company's time zone: work sent on that day is on time. */
const isLate = (task, at = new Date()) => {
  const deadline = task.due_date || task.deadline;
  return Boolean(deadline) && clock(new Date(at)).today > dayOf(deadline);
};

/** What changes on a task when it is sent for review. */
const sentForReview = (task, now = new Date()) => ({ submitted_at: now.toISOString(), is_late: isLate(task, now) });

module.exports = { isLate, sentForReview };
