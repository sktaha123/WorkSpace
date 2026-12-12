// Who is on a project, and who may see it.
const { supabaseAdmin } = require('../config/supabase');

// Added rows never overwrite existing ones, so a LEAD stays a LEAD.
const addProjectMembers = async (projectId, userIds) => {
  const rows = [...new Set(userIds)].filter(Boolean)
    .map((userId) => ({ project_id: projectId, user_id: userId, role: 'MEMBER' }));
  if (rows.length === 0) return;
  const { error } = await supabaseAdmin
    .from('project_members')
    .upsert(rows, { onConflict: 'project_id,user_id', ignoreDuplicates: true });
  if (error) throw error;
};

/**
 * The projects an employee may see: those they are a member of, or hold an open task in.
 * The second rule covers tasks assigned before members were recorded.
 */
const visibleProjectIds = async (companyId, userId) => {
  const [memberships, tasks] = await Promise.all([
    supabaseAdmin.from('project_members').select('project_id').eq('user_id', userId),
    supabaseAdmin.from('tasks').select('project_id').eq('company_id', companyId).eq('assigned_to', userId).neq('status', 'COMPLETED'),
  ]);
  if (memberships.error) throw memberships.error;
  if (tasks.error) throw tasks.error;
  return new Set([...memberships.data, ...tasks.data].map((row) => row.project_id).filter(Boolean));
};

/** Members of the given projects with their public profiles, grouped by project id. */
const membersByProject = async (projectIds) => {
  const grouped = new Map(projectIds.map((id) => [id, []]));
  if (projectIds.length === 0) return grouped;
  const { data: rows, error } = await supabaseAdmin
    .from('project_members')
    .select('project_id, user_id, role')
    .in('project_id', projectIds);
  if (error) throw error;

  const userIds = [...new Set(rows.map((row) => row.user_id))];
  const profiles = new Map();
  if (userIds.length > 0) {
    const { data, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, name, username, avatar_url')
      .in('id', userIds);
    if (profileError) throw profileError;
    data.forEach((profile) => profiles.set(profile.id, profile));
  }

  rows.forEach((row) => grouped.get(row.project_id)?.push({
    user_id: row.user_id,
    role: row.role,
    profile: profiles.get(row.user_id) || null,
  }));
  return grouped;
};

module.exports = { addProjectMembers, visibleProjectIds, membersByProject };
