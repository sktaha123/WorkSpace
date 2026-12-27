// Display helpers for the OKR screens. No rules live here: the server decides what is allowed
// and the database computes progress and health (migration 14). This only formats and labels.

export const LEVELS = ['COMPANY', 'DEPARTMENT', 'INDIVIDUAL'];
export const LEVEL_LABELS = { COMPANY: 'Company', DEPARTMENT: 'Department', INDIVIDUAL: 'Individual' };
export const STATUS_LABELS = { DRAFT: 'Draft', ACTIVE: 'Active', ARCHIVED: 'Archived' };
export const KR_TYPE_LABELS = { NUMERIC: 'Number', PERCENT: 'Percentage', BINARY: 'Done / not done' };

export const HEALTH = {
  ON_TRACK: { label: 'On track', badge: 'ws-badge-green', bar: 'bg-ok', text: 'text-ok' },
  AT_RISK: { label: 'At risk', badge: 'ws-badge-amber', bar: 'bg-warn', text: 'text-warn' },
  OFF_TRACK: { label: 'Off track', badge: 'ws-badge-red', bar: 'bg-bad', text: 'text-bad' },
};
export const healthMeta = (health) => HEALTH[health] || { label: 'Not measured', badge: 'ws-badge-gray', bar: 'bg-surface-3', text: 'text-fg-3' };

/** Convenience only: which levels to offer in the create form. The server still decides. */
export const levelsForRole = (role) => { // goalRole of usePermissions
  if (role === 'OWNER' || role === 'ADMIN') return LEVELS;
  if (role === 'MANAGER') return ['DEPARTMENT', 'INDIVIDUAL'];
  return ['INDIVIDUAL'];
};

const trim = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return '-';
  return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(2)));
};
export const formatNumber = trim;
export const formatPct = (n) => `${trim(n)}%`;

export function formatValue(kr, value) {
  if (kr.type === 'BINARY') return Number(value) >= 1 ? 'Done' : 'Not done';
  if (kr.type === 'PERCENT') return formatPct(value);
  if (/^[$₹€£]$/.test(kr.unit || '')) return `${kr.unit}${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  return `${trim(value)}${kr.unit ? ` ${kr.unit}` : ''}`;
}

export function formatDate(value) {
  if (!value) return '';
  const d = new Date(String(value).length <= 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export const formatRange = (cycle) => (cycle ? `${formatDate(cycle.start_date)} to ${formatDate(cycle.end_date)}` : '');

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** The active cycle that contains today, else the newest active one, else the newest cycle. */
export function pickDefaultCycle(cycles) {
  if (!cycles?.length) return null;
  const today = todayKey();
  const active = cycles.filter((c) => c.status === 'ACTIVE');
  const current = active.find((c) => c.start_date <= today && today <= c.end_date);
  return (current || active[0] || cycles[0]).id;
}

export const initials = (person) => {
  const text = String(person?.name || '').trim();
  if (!text) return '?';
  const words = text.split(/\s+/);
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
};

// ---- Stale check-ins (P3-5a) ----------------------------------------------------------------
// Display only: the server returns last_checkin_at, the client decides what counts as stale.
export const STALE_DAYS = 14;
const DAY_MS = 86400000;

/** Whole days since the key result's last check-in (or since it was created when it has none). */
export function checkinAgeDays(kr, now = Date.now()) {
  const ref = Date.parse(kr.last_checkin_at || kr.created_at);
  if (Number.isNaN(ref)) return null;
  return Math.max(0, Math.floor((now - ref) / DAY_MS));
}

export function checkinAgeLabel(kr, now = Date.now()) {
  const days = checkinAgeDays(kr, now);
  const never = !kr.last_checkin_at;
  if (days === null) return never ? 'No check-ins yet' : '';
  if (never) return 'No check-ins yet';
  if (days === 0) return 'Last check-in today';
  return `Last check-in ${days} day${days === 1 ? '' : 's'} ago`;
}

/**
 * A key result needs an update when it is still open work in a live objective (active cycle, not a draft,
 * not archived, not already at 100%) and its last check-in (or creation, if none) is STALE_DAYS or older.
 */
export function needsUpdate(kr, { objectiveStatus, cycleStatus }, now = Date.now()) {
  if (cycleStatus !== 'ACTIVE' || objectiveStatus !== 'ACTIVE') return false;
  if (Number(kr.progress?.progress_pct ?? 0) >= 100) return false;
  const days = checkinAgeDays(kr, now);
  return days !== null && days >= STALE_DAYS;
}
