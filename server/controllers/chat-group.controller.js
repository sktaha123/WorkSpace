// Groups: chats that only the people in them can see (docs/chat-plan.md). Owners, admins and managers make them, and
// those of them who are in a group look after it.
const { supabaseAdmin } = require('../config/supabase');
const { requireChat, findChat, areActiveMembers, chatMemberIds } = require('../utils/access');
const { isManager, MANAGER_ROLES } = require('../utils/roles');
const { isUuid } = require('../utils/input');
const { clearChatFiles } = require('../utils/company-files');
const { tell } = require('../utils/notify');
const { presentChats } = require('./chat.controller');

const NAME_LENGTH = 60;
const DAY = 24 * 60 * 60 * 1000;

const refuse = (res, code, message) => { res.status(code).json({ success: false, message }); };
const fail = (res, what, error) => {
  console.error(`${what}:`, error.message);
  refuse(res, 500, 'Something went wrong. Try again.');
};
const nameFrom = (value) => {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  return name && name.length <= NAME_LENGTH ? name : null;
};
/** Different ids in lower case, or null when it is not a list of ids. */
const idsFrom = (value = []) => (Array.isArray(value) && value.every(isUuid) ? [...new Set(value.map((id) => id.toLowerCase()))] : null);

/** The group, or sends the error response and returns null. */
const requireGroup = async (req, res, { manage = false } = {}) => {
  const chat = await requireChat(req, res, req.params.chatId);
  if (!chat) return null;
  if (chat.type !== 'GROUP') { refuse(res, 400, 'This chat is not a group.'); return null; }
  if (manage && !isManager(req)) { refuse(res, 403, 'Only an Owner, Admin or Manager can change a group.'); return null; }
  return chat;
};

/** A group nobody can look after could never be changed again. */
const hasManager = async (companyId, userIds) => {
  if (!userIds.length) return false;
  const { count, error } = await supabaseAdmin.from('company_members').select('id', { count: 'exact', head: true })
    .eq('company_id', companyId).eq('status', 'ACTIVE').in('user_id', userIds).in('role', MANAGER_ROLES);
  if (error) throw error;
  return count > 0;
};

const addPeople = async (req, chatId, userIds) => {
  if (!userIds.length) return;
  const { error } = await supabaseAdmin.from('chat_members')
    .upsert(userIds.map((userId) => ({ chat_id: chatId, user_id: userId, added_by: req.user.id })), { onConflict: 'chat_id,user_id', ignoreDuplicates: true });
  if (error) throw error;
};
const removePeople = async (chatId, userIds) => {
  const { error } = await supabaseAdmin.from('chat_members').delete().eq('chat_id', chatId).in('user_id', userIds);
  if (error) throw error;
};

/** Open apps of these people read their chats again. `gone`: they are no longer in it, and hear nothing more of it. */
const tellApps = (io, chatId, userIds, gone = false) => userIds.forEach((id) => {
  if (gone) io?.in(`user_${id}`).socketsLeave(`chat_${chatId}`);
  io?.to(`user_${id}`).emit('chats_changed', { chatId, gone });
});
const welcome = (req, chat, userIds) => tell(req.io, userIds, {
  company_id: req.company.id,
  title: `You were added to ${chat.name}`,
  message: `${req.user.name || 'Someone'} added you to this group.`,
  type: 'CHAT_GROUP',
  link: `/chat?chat=${chat.id}`,
});
const answer = async (req, res, code, chatId, message) => {
  const [chat] = await presentChats([await findChat(chatId, req.company.id)], req.user.id);
  res.status(code).json({ success: true, message, chat });
};

/** Body: { name, members: [user ids] }. Whoever makes it is in it. */
exports.createGroup = async (req, res) => {
  try {
    if (!isManager(req)) return refuse(res, 403, 'Only an Owner, Admin or Manager can make a group.');
    const name = nameFrom(req.body.name);
    if (!name) return refuse(res, 400, `Give the group a name of up to ${NAME_LENGTH} letters.`);
    const others = idsFrom(req.body.members)?.filter((id) => id !== req.user.id);
    if (!others?.length) return refuse(res, 400, 'Choose at least one person.');
    if (!(await areActiveMembers(req.company.id, [...others, req.user.id]))) return refuse(res, 400, 'Someone you chose is no longer in this company.');

    const { data: chat, error } = await supabaseAdmin.from('chats')
      .insert({ company_id: req.company.id, type: 'GROUP', category: 'GENERAL', name }).select().single();
    if (error) throw error;
    try {
      await addPeople(req, chat.id, [req.user.id, ...others]);
    } catch (peopleError) {
      await supabaseAdmin.from('chats').delete().eq('id', chat.id);
      throw peopleError;
    }
    tellApps(req.io, chat.id, [req.user.id, ...others]);
    welcome(req, chat, others);
    return await answer(req, res, 201, chat.id, `${name} is ready`);
  } catch (error) { return fail(res, 'Create Group Error', error); }
};

/** Body: { name?, add?: [user ids], remove?: [user ids] }. */
exports.updateGroup = async (req, res) => {
  try {
    const chat = await requireGroup(req, res, { manage: true });
    if (!chat) return undefined;
    const name = req.body.name === undefined ? chat.name : nameFrom(req.body.name);
    if (!name) return refuse(res, 400, `Give the group a name of up to ${NAME_LENGTH} letters.`);
    const inside = chatMemberIds(chat);
    const add = idsFrom(req.body.add)?.filter((id) => !inside.includes(id));
    const remove = idsFrom(req.body.remove)?.filter((id) => inside.includes(id));
    if (!add || !remove) return refuse(res, 400, 'Choose people of this company.');
    if (remove.includes(req.user.id)) return refuse(res, 400, 'To go out of the group yourself, choose Leave group.');
    if (!(await areActiveMembers(req.company.id, add))) return refuse(res, 400, 'Someone you chose is no longer in this company.');

    if (name !== chat.name) {
      const { error } = await supabaseAdmin.from('chats').update({ name }).eq('id', chat.id);
      if (error) throw error;
    }
    await addPeople(req, chat.id, add);
    if (remove.length) await removePeople(chat.id, remove);
    tellApps(req.io, chat.id, remove, true);
    tellApps(req.io, chat.id, [...inside.filter((id) => !remove.includes(id)), ...add]);
    welcome(req, { ...chat, name }, add);
    return await answer(req, res, 200, chat.id, 'Saved');
  } catch (error) { return fail(res, 'Update Group Error', error); }
};

exports.leaveGroup = async (req, res) => {
  try {
    const chat = await requireGroup(req, res);
    if (!chat) return undefined;
    const others = chatMemberIds(chat).filter((id) => id !== req.user.id);
    if (isManager(req) && !(await hasManager(req.company.id, others))) {
      return refuse(res, 409, 'You are the only one who can look after this group. Add another manager first, or delete the group.');
    }
    await removePeople(chat.id, [req.user.id]);
    tellApps(req.io, chat.id, [req.user.id], true);
    tellApps(req.io, chat.id, others);
    return res.status(200).json({ success: true });
  } catch (error) { return fail(res, 'Leave Group Error', error); }
};

/** The group with its messages and files, for everyone. */
exports.deleteGroup = async (req, res) => {
  try {
    const chat = await requireGroup(req, res, { manage: true });
    if (!chat) return undefined;
    await clearChatFiles(req.company.id, new Date(Date.now() + DAY).toISOString(), chat.id);
    const { error } = await supabaseAdmin.from('chats').delete().eq('id', chat.id).eq('type', 'GROUP');
    if (error) throw error;
    tellApps(req.io, chat.id, chatMemberIds(chat), true);
    return res.status(200).json({ success: true });
  } catch (error) { return fail(res, 'Delete Group Error', error); }
};
