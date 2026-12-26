const { supabaseAdmin } = require('../config/supabase');
const { signMany } = require('./storage');

// Notices about finished work show the photo of it.
const ABOUT_WORK = new Set(['TASK_REVIEW', 'TASK_COMPLETED', 'CUSTOMER_GOOD', 'CUSTOMER_WRONG']);
const SEES_ALL = ['OWNER', 'ADMIN', 'MANAGER'];

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
};

/**
 * Adds `photo` to notices about finished work: the newest photo from after it. An old notice does not outlive someone's
 * access: they must still be in the company, and lead there or have the task. A notice without its photo is still a notice.
 */
const withPhotos = async (userId, notices) => {
  try {
    const ids = [...new Set(notices.filter((n) => ABOUT_WORK.has(n.type) && n.entity_type === 'TASK' && n.related_entity_id).map((n) => n.related_entity_id))];
    if (!ids.length) return notices;
    const [memberships, tasks] = await Promise.all([
      read(supabaseAdmin.from('company_members').select('company_id, role, companies(status)').eq('user_id', userId).eq('status', 'ACTIVE')),
      read(supabaseAdmin.from('tasks').select('id, company_id, assigned_to, created_by, verification_image_url').in('id', ids)),
    ]);
    const roles = new Map(memberships.filter((m) => !['CLOSED', 'SUSPENDED'].includes(m.companies?.status)).map((m) => [m.company_id, m.role]));
    const allowed = tasks.filter((t) => roles.has(t.company_id) && (SEES_ALL.includes(roles.get(t.company_id)) || [t.assigned_to, t.created_by].includes(userId)));
    if (!allowed.length) return notices;
    const photos = await read(supabaseAdmin.from('task_photos').select('task_id, path').in('task_id', allowed.map((t) => t.id)).eq('kind', 'AFTER').order('created_at', { ascending: true }));
    const pathOf = new Map([
      ...allowed.filter((t) => t.verification_image_url).map((t) => [t.id, t.verification_image_url]),
      ...photos.map((p) => [p.task_id, p.path]), // the last one stays
    ]);
    const urls = await signMany([...pathOf.values()]);
    return notices.map((n) => (ABOUT_WORK.has(n.type) && urls[pathOf.get(n.related_entity_id)] ? { ...n, photo: urls[pathOf.get(n.related_entity_id)] } : n));
  } catch (error) {
    console.error('Notice photos:', error.message);
    return notices;
  }
};

module.exports = { withPhotos };
