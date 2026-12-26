const { supabaseAdmin } = require('../config/supabase');
const { isOpen } = require('../config/closing');
const { isUuid } = require('../utils/input');
const { isChatParticipant, chatMemberIds, WHOLE_CHAT } = require('../utils/access');
const logger = require('../utils/logger');

const onlineUsers = new Map(); // socketId -> { userId, companyId }

const onlineIds = (companyId) => [...new Set(
  [...onlineUsers.values()].filter((u) => u.companyId === companyId).map((u) => u.userId),
)];

const publishPresence = (io, companyId) =>
  io.to(`company_${companyId}`).emit('presence_update', { onlineUserIds: onlineIds(companyId) });

const canEnterCompany = async (user, companyId) => {
  if (!isUuid(companyId)) return false;
  const [{ data: company }, { data: member }] = await Promise.all([
    supabaseAdmin.from('companies').select('status').eq('id', companyId).maybeSingle(),
    supabaseAdmin.from('company_members').select('status').eq('company_id', companyId).eq('user_id', user.userId).maybeSingle(),
  ]);
  if (!company) return false;
  if (user.isSuperAdmin) return true;
  return isOpen(company) && member?.status === 'ACTIVE';
};

/** The chat, when this person may enter it. */
const enterableChat = async (user, chatId) => {
  if (!isUuid(chatId)) return null;
  const { data: chat } = await supabaseAdmin.from('chats').select(WHOLE_CHAT).eq('id', chatId).maybeSingle();
  return chat && isChatParticipant(chat, user.userId) && (await canEnterCompany(user, chat.company_id)) ? chat : null;
};

// Wrap handlers so a failed lookup never becomes an unhandled rejection.
const safe = (fn) => (...args) => Promise.resolve(fn(...args))
  .catch((err) => console.error('Socket handler error:', err.message));

const tokenExpiry = (token) => {
  try {
    // The signature was already verified by getUser; this only reads the expiry.
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).exp;
  } catch {
    return 0;
  }
};

/**
 * Who hears about a new message, whether or not they have that conversation open:
 * a channel reaches everyone connected to the company, a direct message its two people, a group or project those in it.
 */
const messageRooms = (chat) => [`chat_${chat.id}`, ...(chatMemberIds(chat)?.map((id) => `user_${id}`) || [`company_${chat.company_id}`])];

/**
 * Who sees that someone is typing: a channel reaches the company, a direct chat the other person's connections in
 * this company (onlineUsers), so someone who was removed from it hears nothing. In a group or project it is those
 * who have it open: `chat` is from when this person entered, and people may have left since.
 */
const typingRooms = (chat, userId) => {
  if (['GROUP', 'PROJECT'].includes(chat.type)) return [`chat_${chat.id}`];
  if (chat.type !== 'DIRECT') return [`chat_${chat.id}`, `company_${chat.company_id}`];
  const other = chat.initiator_user_id === userId ? chat.recipient_user_id : chat.initiator_user_id;
  const theirs = [...onlineUsers].filter(([, u]) => u.userId === other && u.companyId === chat.company_id);
  return [`chat_${chat.id}`, ...theirs.map(([socketId]) => socketId)];
};

const initSocket = (io) => {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('unauthorized'));
      const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
      if (error || !user) return next(new Error('unauthorized'));
      const { data: profile } = await supabaseAdmin
        .from('profiles').select('name, username, system_role, closing_at').eq('id', user.id).maybeSingle();
      if (profile?.closing_at) return next(new Error('unauthorized'));
      socket.data = {
        userId: user.id,
        username: profile?.name || profile?.username || 'User',
        isSuperAdmin: profile?.system_role === 'SUPER_ADMIN',
        exp: tokenExpiry(token),
      };
      return next();
    } catch (err) {
      console.error('Socket auth error:', err.message);
      return next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const chats = new Map(); // the chats this connection entered
    socket.join(`user_${socket.data.userId}`);
    logger.info('live_connected', { user: socket.data.userId, via: socket.conn?.transport?.name });
    const expiry = setTimeout(
      () => socket.disconnect(true),
      Math.max(0, socket.data.exp * 1000 - Date.now()),
    );

    const enterCompany = safe(async (companyId) => {
      if (!(await canEnterCompany(socket.data, companyId))) return;
      for (const room of socket.rooms) {
        if (room.startsWith('company_') && room !== `company_${companyId}`) socket.leave(room);
      }
      socket.join(`company_${companyId}`);
      onlineUsers.set(socket.id, { userId: socket.data.userId, companyId });
      publishPresence(io, companyId);
    });

    socket.on('user_online', (payload) => enterCompany(payload?.companyId));
    socket.on('join_company', enterCompany);

    socket.on('join_chat', safe(async (chatId) => {
      const chat = await enterableChat(socket.data, chatId);
      if (!chat) return;
      chats.set(chatId, chat);
      socket.join(`chat_${chatId}`);
    }));

    const relay = (event) => (payload) => {
      const chatId = payload?.chatId;
      const chat = chats.get(chatId);
      if (!chat || !socket.rooms.has(`chat_${chatId}`)) return;
      const { userId, username } = socket.data;
      socket.to(typingRooms(chat, userId)).emit(event, { chatId, userId, username });
    };
    socket.on('typing', relay('user_typing'));
    socket.on('stop_typing', relay('user_stop_typing'));

    socket.on('disconnect', (reason) => {
      clearTimeout(expiry);
      logger.info('live_disconnected', { user: socket.data.userId, reason });
      const info = onlineUsers.get(socket.id);
      if (!info) return;
      onlineUsers.delete(socket.id);
      publishPresence(io, info.companyId);
    });
  });
};

/** Nobody hears anything from a company that closed. */
const emptyCompany = async (io, companyId) => {
  if (!io) return;
  const { data: chats } = await supabaseAdmin.from('chats').select('id').eq('company_id', companyId);
  const rooms = [`company_${companyId}`, ...(chats || []).map((c) => `chat_${c.id}`)];
  io.in(rooms).socketsLeave(rooms);
  for (const [socketId, info] of onlineUsers) if (info.companyId === companyId) onlineUsers.delete(socketId);
};

/** Remove a user from every room of a company after removal or deactivation. */
const evictFromCompany = async (io, userId, companyId) => {
  if (!io) return;
  const { data: chats } = await supabaseAdmin.from('chats').select('id').eq('company_id', companyId);
  io.in(`user_${userId}`).socketsLeave([
    `company_${companyId}`,
    ...(chats || []).map((c) => `chat_${c.id}`),
  ]);
  for (const [socketId, info] of onlineUsers) {
    if (info.userId === userId && info.companyId === companyId) onlineUsers.delete(socketId);
  }
  publishPresence(io, companyId);
};

module.exports = { initSocket, emptyCompany, evictFromCompany, messageRooms, typingRooms };
