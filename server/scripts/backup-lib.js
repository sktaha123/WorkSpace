// Shared pieces for the backup, verify and restore scripts. No network, no secrets: safe to unit test.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

// Every table in the public schema, in an order where parents come before children
// (restore uses this order; backup does not care). test/backup.test.js fails if a migration
// creates a table that is missing here, so a new table cannot silently go unbacked.
const TABLES = [
  'profiles', 'companies', 'company_verifications', 'departments', 'company_members', 'invitations', 'join_links', 'join_requests',
  'okr_cycles', 'objectives', 'projects', 'project_members', 'customers', 'task_repeats', 'tasks', 'subtasks', 'proof_of_work', 'task_rejections',
  'task_comments', 'task_files', 'task_photos', 'task_suggestions', 'checklists', 'receipts', 'day_pages', 'leaves', 'leave_rules', 'leave_allowances', 'holidays', 'attendance', 'chats', 'chat_members', 'messages', 'poll_votes', 'notifications',
  'activity_logs', 'profile_connections',
  'key_results', 'okr_checkins', 'goal_shares', 'goal_entries', 'chat_reads', 'push_subscriptions', 'task_reminders', 'message_hides', 'services', 'task_sales', 'pay_items', 'work_counts', 'pay_rules', 'pay_extras', 'pay_months', 'setup_templates', 'app_errors',
];

const BUCKETS = ['worksphere-avatars', 'worksphere-files', 'worksphere-private'];

// Foreign keys that the verify step checks inside a dump: [table, column, parentTable].
// Parent ids are compared to the parent's `id`. User columns point at profiles (profiles.id = auth.users.id).
const REFERENCES = [
  ['company_verifications', 'company_id', 'companies'],
  ['departments', 'company_id', 'companies'],
  ['company_members', 'company_id', 'companies'],
  ['company_members', 'user_id', 'profiles'],
  ['invitations', 'company_id', 'companies'],
  ['projects', 'company_id', 'companies'],
  ['projects', 'objective_id', 'objectives'],
  ['project_members', 'project_id', 'projects'],
  ['project_members', 'user_id', 'profiles'],
  ['customers', 'company_id', 'companies'],
  ['tasks', 'customer_id', 'customers'],
  ['task_repeats', 'customer_id', 'customers'],
  ['tasks', 'company_id', 'companies'],
  ['tasks', 'project_id', 'projects'],
  ['tasks', 'objective_id', 'objectives'],
  ['tasks', 'parent_task_id', 'tasks'],
  ['tasks', 'repeat_id', 'task_repeats'],
  ['task_repeats', 'company_id', 'companies'],
  ['task_repeats', 'project_id', 'projects'],
  ['task_repeats', 'objective_id', 'objectives'],
  ['task_repeats', 'assigned_to', 'profiles'],
  ['subtasks', 'task_id', 'tasks'],
  ['subtasks', 'company_id', 'companies'],
  ['proof_of_work', 'task_id', 'tasks'],
  ['task_rejections', 'task_id', 'tasks'],
  ['task_comments', 'task_id', 'tasks'],
  ['task_files', 'task_id', 'tasks'],
  ['task_photos', 'company_id', 'companies'],
  ['task_photos', 'task_id', 'tasks'],
  ['task_suggestions', 'company_id', 'companies'],
  ['task_suggestions', 'created_by', 'profiles'],
  ['task_suggestions', 'task_id', 'tasks'],
  ['checklists', 'company_id', 'companies'],
  ['receipts', 'company_id', 'companies'],
  ['receipts', 'task_id', 'tasks'],
  ['day_pages', 'company_id', 'companies'],
  ['leaves', 'company_id', 'companies'],
  ['leaves', 'user_id', 'profiles'],
  ['join_links', 'company_id', 'companies'],
  ['join_requests', 'company_id', 'companies'],
  ['join_requests', 'user_id', 'profiles'],
  ['leave_rules', 'company_id', 'companies'],
  ['leave_allowances', 'company_id', 'companies'],
  ['leave_allowances', 'user_id', 'profiles'],
  ['holidays', 'company_id', 'companies'],
  ['attendance', 'company_id', 'companies'],
  ['attendance', 'user_id', 'profiles'],
  ['chats', 'company_id', 'companies'],
  ['chats', 'project_id', 'projects'],
  ['messages', 'chat_id', 'chats'],
  ['notifications', 'user_id', 'profiles'],
  ['activity_logs', 'company_id', 'companies'],
  ['okr_cycles', 'company_id', 'companies'],
  ['objectives', 'company_id', 'companies'],
  ['objectives', 'cycle_id', 'okr_cycles'],
  ['objectives', 'department_id', 'departments'],
  ['objectives', 'parent_id', 'objectives'],
  ['key_results', 'company_id', 'companies'],
  ['key_results', 'objective_id', 'objectives'],
  ['okr_checkins', 'company_id', 'companies'],
  ['okr_checkins', 'key_result_id', 'key_results'],
  ['goal_shares', 'company_id', 'companies'],
  ['goal_shares', 'key_result_id', 'key_results'],
  ['goal_shares', 'user_id', 'profiles'],
  ['goal_entries', 'company_id', 'companies'],
  ['goal_entries', 'key_result_id', 'key_results'],
  ['goal_entries', 'user_id', 'profiles'],
  ['chat_members', 'chat_id', 'chats'],
  ['chat_members', 'user_id', 'profiles'],
  ['chat_members', 'added_by', 'profiles'],
  ['chat_reads', 'user_id', 'profiles'],
  ['chat_reads', 'chat_id', 'chats'],
  ['messages', 'reply_to', 'messages'],
  ['messages', 'task_id', 'tasks'],
  ['messages', 'shared_task_id', 'tasks'],
  ['messages', 'pinned_by', 'profiles'],
  ['poll_votes', 'message_id', 'messages'],
  ['poll_votes', 'user_id', 'profiles'],
  ['message_hides', 'user_id', 'profiles'],
  ['message_hides', 'message_id', 'messages'],
  ['task_reminders', 'task_id', 'tasks'],
  ['task_reminders', 'user_id', 'profiles'],
  ['push_subscriptions', 'user_id', 'profiles'],
  ['services', 'company_id', 'companies'],
  ['task_sales', 'task_id', 'tasks'],
  ['pay_rules', 'company_id', 'companies'],
  ['pay_rules', 'user_id', 'profiles'],
  ['pay_rules', 'service_id', 'services'],
  ['pay_rules', 'key_result_id', 'key_results'],
  ['pay_rules', 'item_id', 'pay_items'],
  ['pay_items', 'company_id', 'companies'],
  ['work_counts', 'company_id', 'companies'],
  ['work_counts', 'item_id', 'pay_items'],
  ['work_counts', 'user_id', 'profiles'],
  ['pay_extras', 'company_id', 'companies'],
  ['pay_extras', 'user_id', 'profiles'],
  ['pay_months', 'company_id', 'companies'],
  ['pay_months', 'user_id', 'profiles'],
  ['setup_templates', 'owner_id', 'profiles'],
];

/**
 * True only for PostgREST "table not found in the schema cache" (PGRST205). A migration is normally
 * merged before it is applied, so the table list can name a table the live project does not have yet.
 * Any other error (network, permission, bad column) must still fail the backup.
 */
const isMissingTable = (error) => Boolean(error) && error.code === 'PGRST205';

/**
 * A HEAD count request (used by verify --live) against a table that does not exist comes back with
 * no error and a null count, not PGRST205. Either shape means "table not in the live database".
 */
const liveTableMissing = ({ count, error }) => isMissingTable(error) || (!error && count === null);

const repoRoot = path.resolve(__dirname, '..', '..');

const pad = (n) => String(n).padStart(2, '0');
const stamp = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;

const defaultRoot = () =>
  process.env.WORKSPHERE_BACKUP_ROOT || (process.platform === 'win32' ? 'C:\\WorkSphereBackups' : path.join(os.homedir(), 'WorkSphereBackups'));

/**
 * Returns the absolute output directory or throws. A backup holds personal data and storage files,
 * so it must never land inside the repository (it could be committed) or inside OneDrive (it would
 * sync to the cloud), and it must never overwrite an earlier backup.
 */
function safeOutputDir(requested, now = new Date()) {
  const dir = path.resolve(requested || path.join(defaultRoot(), stamp(now)));
  const rel = path.relative(repoRoot, dir);
  if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw new Error('Refusing to write a backup inside the repository.');
  if (/onedrive/i.test(dir)) throw new Error('Refusing to write a backup inside OneDrive (it would sync to the cloud).');
  if (fs.existsSync(dir) && fs.readdirSync(dir).length > 0) throw new Error(`Refusing to write into a non-empty folder: ${dir}`);
  return dir;
}

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');

/** The project reference in a Supabase URL, e.g. https://abcd.supabase.co gives "abcd". */
const projectRef = (url) => {
  try { return new URL(url).hostname.split('.')[0]; } catch { return null; }
};

module.exports = { TABLES, BUCKETS, REFERENCES, isMissingTable, liveTableMissing, repoRoot, stamp, safeOutputDir, sha256, projectRef };
