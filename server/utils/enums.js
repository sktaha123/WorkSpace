// Allowed values for columns that get a CHECK constraint in migration 08
// (docs/phase-1-plan.md, D2, list approved 2026-12-10). Keep in step with that
// migration: a value missing here is rejected with a 400 before it reaches the
// database, and a value missing there would fail with a 500.

const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED'];
const SUBTASK_STATUSES = ['TODO', 'IN_PROGRESS', 'COMPLETED'];

// Tasks store priority in lowercase, projects in uppercase. They are kept as they
// are today; unifying them is a separate data and UI change.
const TASK_PRIORITIES = ['critical', 'high', 'medium', 'low'];
const PROJECT_PRIORITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

const LEAVE_TYPES = ['CASUAL', 'SICK', 'ANNUAL', 'MATERNITY'];
const COMPANY_TYPES = ['OFFICE', 'REMOTE', 'HYBRID'];

const lower = (v) => v.toLowerCase();
const upper = (v) => v.toUpperCase();

/**
 * Returns the value in canonical form (via `fold`) when it is one of `allowed`,
 * otherwise null. Callers decide first whether the field was sent at all.
 */
const normalizeEnum = (value, allowed, fold = (v) => v) => {
  if (typeof value !== 'string') return null;
  const folded = fold(value.trim());
  return allowed.includes(folded) ? folded : null;
};

module.exports = {
  TASK_STATUSES,
  SUBTASK_STATUSES,
  TASK_PRIORITIES,
  PROJECT_PRIORITIES,
  LEAVE_TYPES,
  COMPANY_TYPES,
  lower,
  upper,
  normalizeEnum,
};
