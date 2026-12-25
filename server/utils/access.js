const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('./input');
const { isManager } = require('./roles');
const { manages } = require('./departments');

const findInCompany = async (table, id, companyId, columns = '*') => {
  if (!isUuid(id)) return null;
  const { data, error } = await supabaseAdmin
    .from(table)
    .select(columns)
    .eq('id', id)
    .eq('company_id', companyId)
    .maybeSingle();
  if (error) throw error;
  return data;
};

const canAccessTask = (req, task) =>
  isManager(req) || task.assigned_to === req.user.id || task.created_by === req.user.id
  || manages(req, task.assigned_to);

/** Returns the task, or sends the error response and returns null. */
const requireTask = async (req, res, taskId) => {
  const task = await findInCompany('tasks', taskId, req.company.id);
  if (!task || !canAccessTask(req, task)) {
    // 404 in both cases so task ids cannot be probed.
    res.status(404).json({ success: false, message: 'Task not found.' });
    return null;
  }
  return task;
};

// What has to be read of a chat to know who is in it.
const CHAT_PEOPLE = 'id, company_id, type, initiator_user_id, recipient_user_id, chat_members(user_id, added_at)';
const WHOLE_CHAT = '*, chat_members(user_id, added_at)';

/** The ids of the people in a direct chat, a group or the chat of a project. Null for a chat of the whole company: its channel and its announcements. */
const chatMemberIds = (chat) => {
  if (chat.type === 'COMPANY' || chat.type === 'ANNOUNCEMENT') return null;
  if (chat.type === 'DIRECT') return [chat.initiator_user_id, chat.recipient_user_id];
  return (chat.chat_members || []).map((m) => m.user_id);
};

const isChatParticipant = (chat, userId) => chatMemberIds(chat)?.includes(userId) ?? true;

const findChat = (chatId, companyId) => findInCompany('chats', chatId, companyId, WHOLE_CHAT);

/** Returns the chat, or sends the error response and returns null. */
const requireChat = async (req, res, chatId) => {
  const chat = await findChat(chatId, req.company.id);
  if (!chat || !isChatParticipant(chat, req.user.id)) {
    res.status(404).json({ success: false, message: 'Chat not found.' });
    return null;
  }
  return chat;
};

const areActiveMembers = async (companyId, userIds) => {
  const ids = [...new Set(userIds)];
  if (!ids.every(isUuid)) return false;
  if (ids.length === 0) return true;
  const { count, error } = await supabaseAdmin
    .from('company_members')
    .select('id', { count: 'exact', head: true })
    .eq('company_id', companyId)
    .eq('status', 'ACTIVE')
    .in('user_id', ids);
  if (error) throw error;
  return count === ids.length;
};

const departmentInCompany = async (companyId, departmentId) =>
  Boolean(await findInCompany('departments', departmentId, companyId, 'id'));

// The invite code lets anyone who has it request to join, so only Owners and Admins
// receive it. Other members get the company without that field.
const CODE_ROLES = ['OWNER', 'ADMIN'];
const redactCompany = (company, role) => {
  if (!company || CODE_ROLES.includes(role)) return company;
  const { invite_code: _omit, ...rest } = company;
  return rest;
};
const redactMemberships = (memberships) =>
  (memberships || []).map((m) => (m.companies ? { ...m, companies: redactCompany(m.companies, m.role) } : m));

module.exports = {
  redactCompany,
  redactMemberships,
  findInCompany,
  canAccessTask,
  requireTask,
  CHAT_PEOPLE,
  WHOLE_CHAT,
  chatMemberIds,
  isChatParticipant,
  findChat,
  requireChat,
  areActiveMembers,
  departmentInCompany,
};
