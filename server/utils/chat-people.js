// People coming into and going out of a chat (docs/chat-plan.md).
const { supabaseAdmin } = require('../config/supabase');
const { findInCompany, WHOLE_CHAT } = require('./access');
const { clearChatFiles } = require('./company-files');

const DAY = 24 * 60 * 60 * 1000;

/** Open apps of these people read their chats again. `gone`: they are no longer in it, and hear nothing more of it. */
const tellApps = (io, chatId, userIds, gone = false) => userIds.forEach((id) => {
  if (gone) io?.in(`user_${id}`).socketsLeave(`chat_${chatId}`);
  io?.to(`user_${id}`).emit('chats_changed', { chatId, gone });
});

const clearChat = (companyId, chatId) => clearChatFiles(companyId, new Date(Date.now() + DAY).toISOString(), chatId);

/** The chat of a project, or null when nobody opened it yet. */
const projectChat = async (projectId) => {
  const { data, error } = await supabaseAdmin.from('chats').select(WHOLE_CHAT).eq('project_id', projectId).maybeSingle();
  if (error) throw error;
  return data;
};

/** The same, made when it is not there. The database adds later people of the project by itself. */
const openProjectChat = async (project) => {
  const known = await projectChat(project.id);
  if (known) return known;
  const { data: chat, error } = await supabaseAdmin.from('chats')
    .insert({ company_id: project.company_id, type: 'PROJECT', category: 'GENERAL', name: project.name, project_id: project.id }).select().single();
  if (error?.code === '23505') return projectChat(project.id); // someone else was a moment earlier
  if (error) throw error;
  const [{ data: people, error: peopleError }, { data: active, error: activeError }] = await Promise.all([
    supabaseAdmin.from('project_members').select('user_id').eq('project_id', project.id),
    supabaseAdmin.from('company_members').select('user_id').eq('company_id', project.company_id).eq('status', 'ACTIVE'),
  ]);
  const here = new Set(active?.map((m) => m.user_id));
  const rows = (people || []).filter((p) => here.has(p.user_id)).map((p) => ({ chat_id: chat.id, user_id: p.user_id }));
  const { error: addError } = rows.length
    ? await supabaseAdmin.from('chat_members').upsert(rows, { onConflict: 'chat_id,user_id', ignoreDuplicates: true })
    : { error: null };
  const problem = peopleError || activeError || addError;
  if (problem) {
    await supabaseAdmin.from('chats').delete().eq('id', chat.id);
    throw problem;
  }
  return findInCompany('chats', chat.id, project.company_id, WHOLE_CHAT);
};

/** After the people or the name of a project changed. What it is about is already done, so this never throws. */
const projectChatChanged = async (io, projectId, { gone = [] } = {}) => {
  try {
    const chat = await projectChat(projectId);
    if (!chat) return;
    tellApps(io, chat.id, gone, true);
    tellApps(io, chat.id, chat.chat_members.map((m) => m.user_id));
  } catch (error) {
    console.error('Project chat:', error.message);
  }
};

module.exports = { tellApps, clearChat, projectChat, openProjectChat, projectChatChanged };
