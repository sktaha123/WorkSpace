# Phase 0 code changes (historical: merged in PR #1 to PR #3)

Companion to [phase-0-plan.md](phase-0-plan.md). **These diffs were applied and merged; the code on `main` is the source of truth and may have changed since (see Phase 1).** The text below is the proposal as reviewed.

`diff` blocks show edits to existing code. Blocks titled "replace" give the complete new version of the named function.

---

## Server: new files

### `server/utils/roles.js`

```js
const COMPANY_ROLES = ['OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE'];
const MANAGER_ROLES = ['OWNER', 'ADMIN', 'MANAGER'];

// Roles an actor may grant. Mirrors private.role_can_assign in SQL.
// Approved 2026-12-08: Managers cannot invite or assign roles (B3).
const ASSIGNABLE = {
  OWNER: COMPANY_ROLES,
  ADMIN: ['MANAGER', 'EMPLOYEE'],
  MANAGER: [],
  EMPLOYEE: [],
};

// Existing members an actor may modify or remove. Owners are never listed.
const MANAGEABLE = {
  OWNER: ['ADMIN', 'MANAGER', 'EMPLOYEE'],
  ADMIN: ['MANAGER', 'EMPLOYEE'],
  MANAGER: [],
  EMPLOYEE: [],
};

const actorRole = (req) =>
  req.user.system_role === 'SUPER_ADMIN' ? 'OWNER' : req.membership.role;

const isManager = (req) => MANAGER_ROLES.includes(actorRole(req));
const canAssign = (req, role) => Boolean(ASSIGNABLE[actorRole(req)]?.includes(role));
const canManage = (req, member) => Boolean(MANAGEABLE[actorRole(req)]?.includes(member.role));

/** Returns an error message, or null when the change is allowed. */
const roleChangeError = (req, member, newRole) => {
  if (!COMPANY_ROLES.includes(newRole)) return 'Invalid role.';
  if (member.role === 'OWNER') return 'An Owner cannot be demoted.';
  if (member.user_id === req.user.id) return 'You cannot change your own role.';
  if (!canManage(req, member) || !canAssign(req, newRole)) return 'You cannot assign that role.';
  return null;
};

module.exports = { COMPANY_ROLES, MANAGER_ROLES, actorRole, isManager, canAssign, canManage, roleChangeError };
```

### `server/utils/input.js`

```js
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);

// Escape LIKE wildcards for an exact, case-insensitive match.
// PostgREST also treats '*' as a wildcard in like/ilike, and it cannot be
// escaped, so callers must reject input containing it (see hasStar).
const escapeLike = (v) => String(v).replace(/[\\%_]/g, '\\$&');
const hasStar = (v) => String(v).includes('*');

// For values interpolated into PostgREST .or() strings: drop every
// character with filter-syntax or wildcard meaning.
const toSearchTerm = (v) =>
  String(v || '').trim().slice(0, 64)
    .replace(/[^\p{L}\p{N} @._-]/gu, '')
    .replace(/_/g, '\\_');

const isHttpsUrl = (v) => {
  try { return new URL(v).protocol === 'https:'; } catch { return false; }
};

module.exports = { isUuid, escapeLike, hasStar, toSearchTerm, isHttpsUrl };
```

### `server/utils/access.js`

```js
const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('./input');
const { isManager } = require('./roles');

const findInCompany = async (table, id, companyId, columns = '*') => {
  if (!isUuid(id)) return null;
  const { data, error } = await supabaseAdmin
    .from(table).select(columns).eq('id', id).eq('company_id', companyId).maybeSingle();
  if (error) throw error;
  return data;
};

const canAccessTask = (req, task) =>
  isManager(req) || task.assigned_to === req.user.id || task.created_by === req.user.id;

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

const isChatParticipant = (chat, userId) =>
  chat.type !== 'DIRECT' || [chat.initiator_user_id, chat.recipient_user_id].includes(userId);

const requireChat = async (req, res, chatId) => {
  const chat = await findInCompany('chats', chatId, req.company.id);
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
    .from('company_members').select('id', { count: 'exact', head: true })
    .eq('company_id', companyId).eq('status', 'ACTIVE').in('user_id', ids);
  if (error) throw error;
  return count === ids.length;
};

const departmentInCompany = async (companyId, departmentId) =>
  Boolean(await findInCompany('departments', departmentId, companyId, 'id'));

module.exports = {
  findInCompany, canAccessTask, requireTask, isChatParticipant, requireChat,
  areActiveMembers, departmentInCompany,
};
```

### `server/src/socket.js`

```js
const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('../utils/input');
const { isChatParticipant } = require('../utils/access');

const onlineUsers = new Map(); // socketId -> { userId, companyId }

const onlineIds = (companyId) => [...new Set(
  [...onlineUsers.values()].filter((u) => u.companyId === companyId).map((u) => u.userId),
)];

const publishPresence = (io, companyId) =>
  io.to(`company_${companyId}`).emit('presence_update', { onlineUserIds: onlineIds(companyId) });

const canEnterCompany = async (user, companyId) => {
  if (!isUuid(companyId)) return false;
  const { data: company } = await supabaseAdmin
    .from('companies').select('status').eq('id', companyId).maybeSingle();
  if (!company) return false;
  if (user.isSuperAdmin) return true;
  if (company.status === 'SUSPENDED') return false;
  const { data: member } = await supabaseAdmin
    .from('company_members').select('status')
    .eq('company_id', companyId).eq('user_id', user.userId).maybeSingle();
  return member?.status === 'ACTIVE';
};

const canEnterChat = async (user, chatId) => {
  if (!isUuid(chatId)) return false;
  const { data: chat } = await supabaseAdmin.from('chats').select('*').eq('id', chatId).maybeSingle();
  return Boolean(chat)
    && isChatParticipant(chat, user.userId)
    && canEnterCompany(user, chat.company_id);
};

// Wrap handlers so a failed lookup never becomes an unhandled rejection.
const safe = (fn) => (...args) => Promise.resolve(fn(...args))
  .catch((err) => console.error('Socket handler error:', err.message));

const initSocket = (io) => {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('unauthorized'));
      const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
      if (error || !user) return next(new Error('unauthorized'));
      const { data: profile } = await supabaseAdmin
        .from('profiles').select('name, username, system_role').eq('id', user.id).maybeSingle();
      // Signature already verified by getUser; this only reads the expiry.
      const { exp } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
      socket.data = {
        userId: user.id,
        username: profile?.name || profile?.username || 'User',
        isSuperAdmin: profile?.system_role === 'SUPER_ADMIN',
        exp,
      };
      return next();
    } catch (err) {
      console.error('Socket auth error:', err.message);
      return next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user_${socket.data.userId}`);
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
      if (await canEnterChat(socket.data, chatId)) socket.join(`chat_${chatId}`);
    }));

    const relay = (event) => (payload) => {
      const chatId = payload?.chatId;
      if (!socket.rooms.has(`chat_${chatId}`)) return;
      socket.to(`chat_${chatId}`).emit(event, { chatId, username: socket.data.username });
    };
    socket.on('typing', relay('user_typing'));
    socket.on('stop_typing', relay('user_stop_typing'));

    socket.on('disconnect', () => {
      clearTimeout(expiry);
      const info = onlineUsers.get(socket.id);
      if (!info) return;
      onlineUsers.delete(socket.id);
      publishPresence(io, info.companyId);
    });
  });
};

/** Remove a user from every room of a company after removal or deactivation. */
const evictFromCompany = async (io, userId, companyId) => {
  const { data: chats } = await supabaseAdmin.from('chats').select('id').eq('company_id', companyId);
  io.in(`user_${userId}`).socketsLeave([
    `company_${companyId}`, ...(chats || []).map((c) => `chat_${c.id}`),
  ]);
  for (const [socketId, info] of onlineUsers) {
    if (info.userId === userId && info.companyId === companyId) onlineUsers.delete(socketId);
  }
  publishPresence(io, companyId);
};

module.exports = { initSocket, evictFromCompany };
```

### `server/middleware/rate-limit.middleware.js`

New dependency: `npm --prefix server install express-rate-limit@^7`

```js
const rateLimit = require('express-rate-limit');

const options = { windowMs: 15 * 60 * 1000, standardHeaders: true, legacyHeaders: false };

module.exports = {
  loginLimiter: rateLimit({ ...options, limit: 10, skipSuccessfulRequests: true }),
  lookupLimiter: rateLimit({ ...options, limit: 30 }),
};
```

---

## Server: edits

### `server/src/server.js`

```diff
 const { autoClosePreviousDayAttendance } = require('../controllers/attendance.controller');
+const { initSocket } = require('./socket');
 ...
 // Middleware
+if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
 app.use(helmet({ contentSecurityPolicy: false }));
 ...
-// Socket.IO Presence State Map ... (delete lines 41-95: the map,
-// getOnlineUserIds and the whole io.on('connection') block)
+initSocket(io);
```

### `server/config/supabase.js`

```diff
-module.exports = { supabaseAdmin, supabaseAnon };
+const noSession = { autoRefreshToken: false, persistSession: false };
+
+// A fresh client per sign-in, so no session is ever shared between requests.
+// Never call sign-in methods on supabaseAdmin.
+const createAuthClient = () => createClient(supabaseUrl, supabaseAnonKey, { auth: noSession });
+
+// Acts as the calling user, so auth.uid() works inside SQL functions.
+const createUserClient = (accessToken) => createClient(supabaseUrl, supabaseAnonKey, {
+  auth: noSession,
+  global: { headers: { Authorization: `Bearer ${accessToken}` } },
+});
+
+module.exports = { supabaseAdmin, supabaseAnon, createAuthClient, createUserClient };
```

### `server/middleware/auth.middleware.js`

```diff
 const { supabaseAdmin } = require('../config/supabase');
-
-const SUPER_ADMIN_EMAILS = ['<hardcoded address>'];
 ...
-    const isSuperAdminEmail = SUPER_ADMIN_EMAILS.includes(user.email?.toLowerCase());
-
+    req.accessToken = token;
     req.user = {
       id: user.id,
       email: user.email,
       user_metadata: user.user_metadata || {},
       ...profile,
-      system_role: isSuperAdminEmail ? 'SUPER_ADMIN' : (profile?.system_role || 'USER'),
+      system_role: profile?.system_role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'USER',
     };
 ...
-module.exports = { authenticateToken, SUPER_ADMIN_EMAILS };
+const requireSuperAdmin = (req, res, next) => (
+  req.user?.system_role === 'SUPER_ADMIN'
+    ? next()
+    : res.status(403).json({ success: false, message: 'Super Admin access required.' })
+);
+
+module.exports = { authenticateToken, requireSuperAdmin };
```

### `server/routes/superadmin.routes.js`

```diff
+router.use(authenticateToken, requireSuperAdmin);
-router.get('/companies', authenticateToken, superAdminController.getAllCompanies);
-router.patch('/companies/:companyId/status', authenticateToken, superAdminController.toggleCompanyStatus);
+router.get('/companies', superAdminController.getAllCompanies);
+router.patch('/companies/:companyId/status', superAdminController.toggleCompanyStatus);
-router.get('/verifications', authenticateToken, verificationController.getAllVerificationRequests);
-router.patch('/verifications/:id/review', authenticateToken, verificationController.reviewVerification);
+router.get('/verifications', verificationController.getAllVerificationRequests);
+router.patch('/verifications/:id/review', verificationController.reviewVerification);
```

Import `requireSuperAdmin` from the auth middleware.

### `server/controllers/superadmin.controller.js`

```diff
-const isSuperAdminUser = (user) => { ... };
 exports.getAllCompanies = async (req, res) => {
   try {
-    if (!isSuperAdminUser(req.user)) { ... }
 ...
 exports.toggleCompanyStatus = async (req, res) => {
   try {
-    if (!isSuperAdminUser(req.user)) { ... }
     const { companyId } = req.params;
     const { status } = req.body;
+    if (!['ACTIVE', 'SUSPENDED'].includes(status)) {
+      return res.status(400).json({ success: false, message: 'Invalid status.' });
+    }
```

### `server/routes/auth.routes.js`

```diff
+const { loginLimiter, lookupLimiter } = require('../middleware/rate-limit.middleware');
 ...
-router.post('/resolve-email', authController.resolveEmail);
+router.post('/login', loginLimiter, authController.loginWithUsername);
+router.post('/username-available', lookupLimiter, authController.usernameAvailable);
```

### `server/controllers/auth.controller.js`

Delete `exports.resolveEmail`. Add:

```js
const crypto = require('crypto');
const { createAuthClient } = require('../config/supabase');
const { escapeLike } = require('../utils/input');

const findProfileByUsername = async (username) => {
  if (!username || username.length > 64 || username.includes('*')) return null;
  const { data, error } = await supabaseAdmin
    .from('profiles').select('id').ilike('username', escapeLike(username)).limit(2);
  if (error) throw error;
  return data.length === 1 ? data[0] : null;
};

// POST /api/auth/login  (username sign-in; email sign-in stays in the browser)
exports.loginWithUsername = async (req, res) => {
  const invalid = () => res.status(401).json({ success: false, message: 'Invalid username or password.' });
  try {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    if (!username || !password) return invalid();

    const profile = await findProfileByUsername(username);
    let email = null;
    if (profile) {
      const { data } = await supabaseAdmin.auth.admin.getUserById(profile.id);
      email = data?.user?.email || null;
    }

    // Unknown usernames still attempt a sign-in, to keep timing similar.
    const { data, error } = await createAuthClient().auth.signInWithPassword({
      email: email || `unknown-${crypto.randomUUID()}@invalid.test`,
      password,
    });
    if (error || !data.session) return invalid();

    const { access_token, refresh_token } = data.session;
    return res.json({ success: true, session: { access_token, refresh_token } });
  } catch (err) {
    console.error('Username login error:', err.message);
    return res.status(500).json({ success: false, message: 'Sign-in failed.' });
  }
};

// POST /api/auth/username-available
exports.usernameAvailable = async (req, res) => {
  try {
    const username = String(req.body.username || '').trim().toLowerCase();
    if (!/^[a-z0-9_.]{3,24}$/.test(username)) {
      return res.status(400).json({ success: false, message: 'Use 3-24 letters, numbers, dots or underscores.' });
    }
    return res.json({ success: true, available: !(await findProfileByUsername(username)) });
  } catch (err) {
    console.error('Username check error:', err.message);
    return res.status(500).json({ success: false, message: 'Could not check username.' });
  }
};
```

In `getProfile`, the fallback upsert must never reset an existing role after a transient read error:

```diff
-        .upsert({ id: req.user.id, name: fallbackName, username: fallbackUsername, system_role: 'USER' }, { onConflict: 'id' })
+        .upsert({ id: req.user.id, name: fallbackName, username: fallbackUsername }, { onConflict: 'id', ignoreDuplicates: true })
         .select()
-        .single();
+        .maybeSingle();
```

### `server/routes/company.routes.js`

Approved B3: only Owners and Admins invite.

```diff
-router.get('/:companyId/search-users', authenticateToken, checkCompanyAccess, companyController.searchUsersToInvite);
+router.get('/:companyId/search-users', authenticateToken, checkCompanyAccess, authorizeRoles('OWNER', 'ADMIN'), companyController.searchUsersToInvite);
 ...
 router.post(
   '/:companyId/invite',
   authenticateToken,
   checkCompanyAccess,
-  authorizeRoles('OWNER', 'ADMIN', 'MANAGER'),
+  authorizeRoles('OWNER', 'ADMIN'),
   companyController.inviteUser
 );
```

`GET /:companyId/invitations` stays open to Managers (read-only list, tokens excluded).

### `server/controllers/company.controller.js`

```diff
 const crypto = require('crypto');
+const { COMPANY_ROLES, actorRole, canAssign, canManage, roleChangeError } = require('../utils/roles');
+const { isUuid, escapeLike, hasStar, toSearchTerm } = require('../utils/input');
+const { departmentInCompany } = require('../utils/access');
+const { evictFromCompany } = require('../src/socket');
```

`searchUsersToInvite` and `searchCompaniesGlobal`:

```diff
-    const cleanQuery = query?.trim();          // searchUsersToInvite
+    const cleanQuery = toSearchTerm(query);
 ...
-    const cleanQuery = q?.trim() || '';        // searchCompaniesGlobal
+    const cleanQuery = toSearchTerm(q);
```

`toggleDirectoryVisibility`:

```diff
-    const isAdmin = ['OWNER', 'ADMIN'].includes(req.membership.role);
+    const isAdmin = ['OWNER', 'ADMIN'].includes(actorRole(req));
```

Replace `inviteUser`:

```js
const INVITE_FIELDS = 'id, company_id, sender_id, recipient_user_id, recipient_username, role, department_id, status, expires_at, created_at, message';

exports.inviteUser = async (req, res) => {
  const fail = (code, message) => res.status(code).json({ success: false, message });
  try {
    const { recipientIdentifier, role = 'EMPLOYEE', departmentId } = req.body;
    const identifier = String(recipientIdentifier || '').trim();
    const message = String(req.body.message || '').trim().slice(0, 500) || null;

    if (!identifier) return fail(400, 'Please provide a username or email.');
    if (!COMPANY_ROLES.includes(role)) return fail(400, 'Invalid role.');
    if (!canAssign(req, role)) return fail(403, 'You cannot invite someone with that role.');
    if (departmentId && !(await departmentInCompany(req.company.id, departmentId))) {
      return fail(400, 'Department not found.');
    }

    // Exact match only. Display names are never used to pick a recipient.
    let query = supabaseAdmin.from('profiles').select('id, name, username');
    if (identifier.includes('@')) {
      const { data: userId, error } = await supabaseAdmin.rpc('find_user_id_by_email', { p_email: identifier });
      if (error) throw error;
      query = userId ? query.eq('id', userId) : null;
    } else if (hasStar(identifier)) {
      query = null;
    } else {
      query = query.ilike('username', escapeLike(identifier));
    }
    const { data: matches, error: matchError } = query ? await query.limit(2) : { data: [] };
    if (matchError) throw matchError;
    if (matches.length !== 1) return fail(404, 'No registered user found with that username or email.');
    const target = matches[0];

    const { data: member } = await supabaseAdmin.from('company_members').select('id')
      .eq('company_id', req.company.id).eq('user_id', target.id).eq('status', 'ACTIVE').maybeSingle();
    if (member) return fail(409, 'This user is already a member of this workspace.');

    await supabaseAdmin.from('invitations').update({ status: 'EXPIRED' })
      .eq('company_id', req.company.id).eq('recipient_user_id', target.id)
      .eq('status', 'PENDING').lte('expires_at', new Date().toISOString());

    const { data: pending } = await supabaseAdmin.from('invitations').select('id')
      .eq('company_id', req.company.id).eq('recipient_user_id', target.id)
      .eq('status', 'PENDING').limit(1);
    if (pending?.length) return fail(409, 'An invite has already been sent to this user.');

    const token = crypto.randomBytes(32).toString('hex');
    const { data: invitation, error: insertError } = await supabaseAdmin.from('invitations').insert({
      company_id: req.company.id,
      sender_id: req.user.id,
      recipient_user_id: target.id,
      recipient_username: target.username,
      role,
      department_id: departmentId || null,
      token,
      status: 'PENDING',
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      message,
    }).select(INVITE_FIELDS).single();
    if (insertError) throw insertError;

    const sender = req.user.name || req.user.username || 'Someone';
    const { data: notification } = await supabaseAdmin.from('notifications').insert({
      user_id: target.id,
      company_id: req.company.id,
      title: `Workspace Invite: ${req.company.name}`,
      message: `${sender} invited you to join ${req.company.name} as ${role}.${message ? ` Message: "${message}"` : ''}`,
      type: 'COMPANY_INVITATION',
      link: `/invites?token=${token}`, // only the recipient can read or use it
      is_read: false,
      related_entity_id: invitation.id,
      entity_type: 'INVITATION',
      meta: { invitationId: invitation.id, role },
    }).select().single();
    req.io?.to(`user_${target.id}`).emit('notification', notification);

    return res.status(201).json({ success: true, message: `Invite sent to ${target.name || target.username}!`, invitation });
  } catch (error) {
    console.error('Invite Error:', error.message);
    return fail(500, 'Failed to send invite.');
  }
};
```

Replace `respondToInvitation`:

```js
const ACCEPT_ERRORS = {
  INVALID: [404, 'Invitation invalid or already used.'],
  NOT_RECIPIENT: [403, 'This invitation is not for you.'],
  EXPIRED: [410, 'This invitation has expired.'],
  COMPANY_UNAVAILABLE: [403, 'This workspace is not available.'],
  SENDER_NOT_AUTHORIZED: [403, 'This invitation is no longer authorized. Ask for a new one.'],
};

exports.respondToInvitation = async (req, res) => {
  const fail = (code, message) => res.status(code).json({ success: false, message });
  try {
    const token = String(req.body.token || '');
    const { action } = req.body;
    if (!token || !['ACCEPT', 'DECLINE', 'REJECT'].includes(action)) return fail(400, 'Invalid request.');

    const { data: invitation } = await supabaseAdmin.from('invitations')
      .select('id, sender_id, company_id, recipient_user_id, companies(name)')
      .eq('token', token).eq('status', 'PENDING').maybeSingle();
    if (!invitation) return fail(...ACCEPT_ERRORS.INVALID);
    if (invitation.recipient_user_id !== req.user.id) return fail(...ACCEPT_ERRORS.NOT_RECIPIENT);

    const accepting = action === 'ACCEPT';
    if (accepting) {
      const { data: result, error } = await supabaseAdmin.rpc('accept_invitation', {
        p_token: token, p_user_id: req.user.id,
      });
      if (error) throw error;
      if (!['ACCEPTED', 'ALREADY_MEMBER'].includes(result)) return fail(...(ACCEPT_ERRORS[result] || ACCEPT_ERRORS.INVALID));
    } else {
      const { error } = await supabaseAdmin.from('invitations')
        .update({ status: 'DECLINED' }).eq('id', invitation.id).eq('status', 'PENDING');
      if (error) throw error;
    }

    const name = req.user.name || req.user.username || 'A user';
    await supabaseAdmin.from('notifications').insert({
      user_id: invitation.sender_id,
      company_id: invitation.company_id,
      title: accepting ? 'Invite Accepted' : 'Invite Declined',
      message: `${name} ${accepting ? 'accepted your invitation and joined' : 'declined your invitation to join'} ${invitation.companies?.name}.`,
      type: accepting ? 'INVITATION_ACCEPTED' : 'INVITATION_REJECTED',
      link: '/members',
      is_read: false,
    });

    return res.json({ success: true, message: accepting ? 'Successfully joined the company!' : 'Invitation declined.' });
  } catch (error) {
    console.error('Respond Invitation Error:', error.message);
    return fail(500, 'Error processing invitation.');
  }
};
```

Replace `getPendingInvitations` (also fixes the broken join) and `getMyInvitations`:

```js
exports.getPendingInvitations = async (req, res) => {
  try {
    const { data: invitations, error } = await supabaseAdmin.from('invitations')
      .select(INVITE_FIELDS) // never the token
      .eq('company_id', req.company.id).eq('status', 'PENDING')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });
    if (error) throw error;

    const ids = [...new Set(invitations.map((i) => i.sender_id))];
    const { data: senders } = ids.length
      ? await supabaseAdmin.from('profiles').select('id, name, username, avatar_url').in('id', ids)
      : { data: [] };
    const byId = Object.fromEntries((senders || []).map((p) => [p.id, p]));

    res.json({ success: true, invitations: invitations.map((i) => ({ ...i, profiles: byId[i.sender_id] || null })) });
  } catch (error) {
    console.error('Get Invitations Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch invitations.' });
  }
};

exports.getMyInvitations = async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin.from('invitations')
      .select('*, companies(name, id, unique_id)')
      .eq('recipient_user_id', req.user.id).eq('status', 'PENDING')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ success: true, invitations: data });
  } catch (error) {
    console.error('Get My Invitations Error:', error.message);
    res.status(500).json({ success: false, invitations: [], message: 'Failed to fetch your invitations.' });
  }
};
```

Replace `updateMemberRole`:

```js
exports.updateMemberRole = async (req, res) => {
  const fail = (code, message) => res.status(code).json({ success: false, message });
  try {
    const { memberId } = req.params;
    const { role, status, departmentId } = req.body;
    if (!isUuid(memberId)) return fail(404, 'Member not found.');

    const { data: current } = await supabaseAdmin.from('company_members').select('*')
      .eq('id', memberId).eq('company_id', req.company.id).maybeSingle();
    if (!current) return fail(404, 'Member not found.');

    const updates = {};
    if (role && role !== current.role) {
      const problem = roleChangeError(req, current, role);
      if (problem) return fail(403, problem);
      updates.role = role;
    }
    if (status && status !== current.status) {
      if (!['ACTIVE', 'INACTIVE'].includes(status)) return fail(400, 'Invalid status.');
      if (!canManage(req, current) || current.user_id === req.user.id) return fail(403, 'You cannot change this member.');
      updates.status = status;
    }
    if (departmentId !== undefined) {
      if (departmentId && !(await departmentInCompany(req.company.id, departmentId))) return fail(400, 'Department not found.');
      updates.department_id = departmentId || null;
    }
    if (!Object.keys(updates).length) return res.json({ success: true, message: 'No changes.', member: current });

    const { data: member, error } = await supabaseAdmin.from('company_members')
      .update(updates).eq('id', current.id).select().single();
    if (error) throw error;

    if (updates.status === 'INACTIVE') await evictFromCompany(req.io, member.user_id, req.company.id);
    if (updates.role) {
      await supabaseAdmin.from('notifications').insert({
        user_id: member.user_id, company_id: req.company.id,
        title: 'Role Changed', message: `Your role in ${req.company.name} was changed to ${updates.role}.`,
        type: 'ROLE_CHANGED', link: '/members', is_read: false,
      });
    }
    res.json({ success: true, message: 'Member updated.', member });
  } catch (error) {
    console.error('Update Member Error:', error.message);
    fail(500, 'Failed to update member.');
  }
};
```

`removeMember`:

```diff
     const { memberId } = req.params;
+    if (!isUuid(memberId)) {
+      return res.status(404).json({ success: false, message: 'Member not found.' });
+    }
 ...
+    if (!canManage(req, memberToRemove)) {
+      return res.status(403).json({ success: false, message: 'You cannot remove this member.' });
+    }
 ...
     if (removeError) throw removeError;
+    await evictFromCompany(req.io, memberToRemove.user_id, req.company.id);
```

Place the `canManage` check after the existing Owner and self checks.

### `server/controllers/department.controller.js`

```diff
+const { roleChangeError } = require('../utils/roles');
+const { areActiveMembers, departmentInCompany } = require('../utils/access');
```

`getDepartments` and the two profile lookups in `assignMember` / `updateMemberRole` (stop returning phone and other private fields):

```diff
-        .select('*')
+        .select('id, name, username, avatar_url, skills')     // from('profiles') only
```

`createDepartment`:

```diff
+    if (managerId && !(await areActiveMembers(req.company.id, [managerId]))) {
+      return res.status(400).json({ success: false, message: 'Manager must be an active member.' });
+    }
 ...
     if (managerId) {
-      await supabaseAdmin
-        .from('company_members')
-        .update({ role: 'MANAGER', department_id: department.id })
-        .eq('company_id', req.company.id)
-        .eq('user_id', managerId);
+      const scoped = () => supabaseAdmin.from('company_members');
+      await scoped().update({ department_id: department.id })
+        .eq('company_id', req.company.id).eq('user_id', managerId);
+      // Promote employees only. Never demote an Owner or Admin.
+      await scoped().update({ role: 'MANAGER' })
+        .eq('company_id', req.company.id).eq('user_id', managerId).eq('role', 'EMPLOYEE');
     }
```

Add this helper, and use it in `assignMember` and `updateMemberRole`:

```js
const getMember = async (companyId, userId) => {
  if (!isUuid(userId)) return null;
  const { data } = await supabaseAdmin.from('company_members').select('*')
    .eq('company_id', companyId).eq('user_id', userId).eq('status', 'ACTIVE').maybeSingle();
  return data;
};
```

(import `isUuid` from `../utils/input`)

```diff
 // assignMember
+    if (!(await departmentInCompany(req.company.id, departmentId))) {
+      return res.status(404).json({ success: false, message: 'Department not found.' });
+    }
+    const current = await getMember(req.company.id, userId);
+    if (!current) return res.status(404).json({ success: false, message: 'Member not found.' });
     const updates = { department_id: departmentId };
-    if (role && ['EMPLOYEE', 'MANAGER', 'ADMIN'].includes(role)) {
-      updates.role = role;
-    }
+    if (role && role !== current.role) {
+      const problem = roleChangeError(req, current, role);
+      if (problem) return res.status(403).json({ success: false, message: problem });
+      updates.role = role;
+    }

 // updateMemberRole
-    if (!role || !['EMPLOYEE', 'MANAGER', 'ADMIN'].includes(role)) { ... }
+    const current = await getMember(req.company.id, userId);
+    if (!current) return res.status(404).json({ success: false, message: 'Member not found.' });
+    const problem = roleChangeError(req, current, role);
+    if (problem) return res.status(403).json({ success: false, message: problem });
```

The Departments screen sends the dropdown's default role (`EMPLOYEE`) when adding a member, which would now be rejected for Managers. See the client change below.

### `server/controllers/chat.controller.js`

```diff
 const { supabaseAdmin } = require('../config/supabase');
+const { requireChat, isChatParticipant, areActiveMembers } = require('../utils/access');
+const { isUuid } = require('../utils/input');
```

Replace `getCompanyChats` and `getOrCreateDMChat`:

```js
// A direct chat is shown to each side under the OTHER person's name. Setting
// recipient_user_id to the other person keeps the current client matching.
const presentChats = async (chats, me) => {
  const otherId = (c) => (c.initiator_user_id === me ? c.recipient_user_id : c.initiator_user_id);
  const ids = chats.filter((c) => c.type === 'DIRECT').map(otherId).filter(Boolean);
  const { data: profiles } = ids.length
    ? await supabaseAdmin.from('profiles').select('id, name, username, avatar_url').in('id', ids)
    : { data: [] };
  const byId = Object.fromEntries((profiles || []).map((p) => [p.id, p]));
  return chats.map((c) => {
    if (c.type !== 'DIRECT') return { ...c, recipient: null };
    const other = byId[otherId(c)];
    return { ...c, recipient_user_id: otherId(c), recipient: other || null, name: other?.name || other?.username || 'Direct Message' };
  });
};

exports.getCompanyChats = async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin.from('chats').select('*').eq('company_id', req.company.id);
    if (error) throw error;
    const mine = data.filter((c) => isChatParticipant(c, req.user.id));
    res.json({ success: true, chats: await presentChats(mine, req.user.id) });
  } catch (error) {
    console.error('Get Chats Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch chats.' });
  }
};

exports.getOrCreateDMChat = async (req, res) => {
  try {
    const me = req.user.id;
    const { targetUserId } = req.body;
    if (!isUuid(targetUserId) || targetUserId === me
        || !(await areActiveMembers(req.company.id, [targetUserId]))) {
      return res.status(400).json({ success: false, message: 'Choose another member of this workspace.' });
    }
    const pair = `and(initiator_user_id.eq.${me},recipient_user_id.eq.${targetUserId}),`
      + `and(initiator_user_id.eq.${targetUserId},recipient_user_id.eq.${me})`;
    const find = () => supabaseAdmin.from('chats').select('*')
      .eq('company_id', req.company.id).eq('type', 'DIRECT').or(pair).maybeSingle();

    let { data: chat, error } = await find();
    if (error) throw error;
    let status = 200;
    if (!chat) {
      ({ data: chat, error } = await supabaseAdmin.from('chats').insert({
        company_id: req.company.id, type: 'DIRECT', category: 'DIRECT',
        initiator_user_id: me, recipient_user_id: targetUserId,
      }).select().single());
      if (error?.code === '23505') ({ data: chat, error } = await find()); // created concurrently
      else status = 201;
      if (error) throw error;
    }
    const [presented] = await presentChats([chat], me);
    res.status(status).json({ success: true, chat: presented });
  } catch (error) {
    console.error('Get/Create DM Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to open DM chat.' });
  }
};
```

Guards for the other three handlers:

```diff
 // getChatMessages and sendMessage, first lines inside try
     const { chatId } = req.params;
+    if (!(await requireChat(req, res, chatId))) return;

 // toggleMessageReaction
-    if (!emoji) {
+    if (typeof emoji !== 'string' || !emoji || emoji.length > 16) {
 ...
+    if (!isUuid(messageId)) return res.status(404).json({ success: false, message: 'Message not found.' });
     const { data: existingMsg, error: fetchErr } = ...
     if (fetchErr || !existingMsg) { ... }
+    if (!(await requireChat(req, res, existingMsg.chat_id))) return;
```

### `server/controllers/task.controller.js`

```diff
 const { supabaseAdmin } = require('../config/supabase');
+const { actorRole, isManager } = require('../utils/roles');
+const { findInCompany, canAccessTask, requireTask, areActiveMembers } = require('../utils/access');
+const { isHttpsUrl } = require('../utils/input');
+
+const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED'];
+const SUBTASK_STATUSES = ['TODO', 'IN_PROGRESS', 'COMPLETED'];
```

`getTasks`, so employees cannot read other people's tasks by passing `assignedTo`:

```diff
-    if (assignedTo) query = query.eq('assigned_to', assignedTo);
-    if (req.membership.role === 'EMPLOYEE' && !assignedTo) {
-      query = query.eq('assigned_to', req.user.id);
-    }
+    if (actorRole(req) === 'EMPLOYEE') query = query.eq('assigned_to', req.user.id);
+    else if (assignedTo) query = query.eq('assigned_to', assignedTo);
```

`createTask`:

```diff
+    if (!(await areActiveMembers(req.company.id, [assignedTo]))) {
+      return res.status(400).json({ success: false, message: 'Assignee must be an active member.' });
+    }
 ...
-    req.io?.to(`company_${req.company.id}`).emit('notification', notification);
+    req.io?.to(`user_${assignedTo}`).emit('notification', notification);
```

`updateTaskStatus`: replace the lookup and the whole permission section (current lines 208-252):

```js
    const existingTask = await requireTask(req, res, taskId);
    if (!existingTask) return;

    const manager = isManager(req);
    const isAssignee = existingTask.assigned_to === req.user.id;
    const isCreator = existingTask.created_by === req.user.id;
    const taskPerms = existingTask.permissions || {};
    const deny = (message) => res.status(403).json({ success: false, message });

    if (status && !TASK_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }

    let finalStatus = status;
    if (!manager && finalStatus === 'COMPLETED') finalStatus = 'REVIEW';

    if (!manager) {
      // Present AND different: unchanged values sent by a form are allowed.
      const changes = (value, current) => value !== undefined && JSON.stringify(value) !== JSON.stringify(current);
      if (changes(permissions, existingTask.permissions) || changes(priority?.toLowerCase(), existingTask.priority)
          || changes(deadline, existingTask.deadline) || changes(dueDate, existingTask.due_date)
          || changes(effortPoints, existingTask.effort_points)) {
        return deny('Only managers can change those fields.');
      }
      if (changes(finalStatus, existingTask.status)
          && !((isAssignee || isCreator) && taskPerms.can_mark_complete !== false)) {
        return deny('You do not have permission to update task status.');
      }
      if ((changes(title, existingTask.title) || changes(description, existingTask.description)
          || changes(checklists, existingTask.checklists)) && !taskPerms.can_edit_task) {
        return deny('You do not have permission to edit this task.');
      }
      if (changes(assignedTo, existingTask.assigned_to) && !taskPerms.can_reassign_task) {
        return deny('You do not have permission to reassign this task.');
      }
      if (finalStatus === 'REVIEW' && taskPerms.requires_proof_of_work
          && !['APPROVED', 'PENDING'].includes(existingTask.verification_status)) {
        return res.status(400).json({ success: false, requiresProof: true,
          message: 'Proof of work (image upload < 5MB) is required to submit this task for review.' });
      }
    }
    if (assignedTo && assignedTo !== existingTask.assigned_to
        && !(await areActiveMembers(req.company.id, [assignedTo]))) {
      return res.status(400).json({ success: false, message: 'Assignee must be an active member.' });
    }
```

`addTaskComment` and `uploadTaskFile`, before any insert or upload:

```diff
+    if (!(await requireTask(req, res, taskId))) return;
```

(Both still fail until Phase 1 creates their tables.)

`createSubtask`:

```diff
-    const { data: task } = await supabaseAdmin
-      .from('tasks')
-      .select('project_id')
-      .eq('id', taskId)
-      .eq('company_id', req.company.id)
-      .single();
+    const task = await requireTask(req, res, taskId);
+    if (!task) return;
+    if (!isManager(req) && task.permissions?.can_create_subtasks === false) {
+      return res.status(403).json({ success: false, message: 'You cannot add subtasks to this task.' });
+    }
+    if (assignedTo && !(await areActiveMembers(req.company.id, [assignedTo]))) {
+      return res.status(400).json({ success: false, message: 'Assignee must be an active member.' });
+    }
```

`updateSubtask`:

```diff
-    const { data: existingSubtask } = await supabaseAdmin
-      .from('subtasks')
-      .select('task_id')
-      .eq('id', subtaskId)
-      .single();
+    const existingSubtask = await findInCompany('subtasks', subtaskId, req.company.id);
+    const parent = existingSubtask
+      && await findInCompany('tasks', existingSubtask.task_id, req.company.id);
+    if (!parent || !(canAccessTask(req, parent) || existingSubtask.assigned_to === req.user.id)) {
+      return res.status(404).json({ success: false, message: 'Subtask not found.' });
+    }
+    if (status && !SUBTASK_STATUSES.includes(status)) {
+      return res.status(400).json({ success: false, message: 'Invalid status.' });
+    }
 ...
       .update(updates)
       .eq('id', subtaskId)
+      .eq('company_id', req.company.id)
```

`submitTaskVerification`, after `existingTask` is loaded and before the upload:

```diff
-    if (!existingTask) {
+    if (!existingTask || !canAccessTask(req, existingTask)) {
```

`submitProofOfWork`:

```diff
-    const { data: task } = await supabaseAdmin ... ;
-    if (!task) return res.status(404).json({ success: false, message: 'Task not found.' });
+    if (!(await requireTask(req, res, taskId))) return;
+    const links = [...(documentLinks || []), ...(imageUrls || [])].filter((l) => l?.trim());
+    if (!links.every(isHttpsUrl)) {
+      return res.status(400).json({ success: false, message: 'Links must start with https://' });
+    }
```

`getTaskTimeline`:

```diff
     const { taskId } = req.params;
+    if (!(await requireTask(req, res, taskId))) return;
```

All three "notify admins" queries (`updateTaskStatus`, `updateSubtask`, `submitTaskVerification`) must skip removed members:

```diff
         .eq('company_id', req.company.id)
+        .eq('status', 'ACTIVE')
         .in('role', ['OWNER', 'ADMIN', 'MANAGER']);
```

### `server/controllers/project.controller.js`

```diff
+const { areActiveMembers } = require('../utils/access');
 // createProject, before the project insert
+    const members = (Array.isArray(memberIds) ? memberIds : [memberIds]).filter(Boolean);
+    if (!(await areActiveMembers(req.company.id, members))) {
+      return res.status(400).json({ success: false, message: 'Project members must belong to this workspace.' });
+    }
 ...
-      const allMembers = Array.isArray(memberIds) ? memberIds : [memberIds];
+      const allMembers = [...new Set(members)];
```

### `server/controllers/attendance.controller.js`

```diff
+const { actorRole } = require('../utils/roles');
 // getCompanyAttendance, after the query is built
+    if (actorRole(req) === 'EMPLOYEE') query = query.eq('user_id', req.user.id);

 // applyLeave
+        .eq('status', 'ACTIVE')                       // admin lookup
-      inserted?.forEach(n => req.io?.to(`company_${req.company.id}`).emit('notification', n));
+      inserted?.forEach(n => req.io?.to(`user_${n.user_id}`).emit('notification', n));

 // reviewLeave
     const { status, reviewerComment } = req.body;
+    if (!['APPROVED', 'REJECTED'].includes(status)) {
+      return res.status(400).json({ success: false, message: 'Invalid status.' });
+    }
 ...
-    req.io?.to(`company_${req.company.id}`).emit('notification', notification);
+    req.io?.to(`user_${leave.user_id}`).emit('notification', notification);
```

### `server/controllers/profile.controller.js`

Replace `searchUsersGlobal` (the unrestricted fallback query is removed):

```js
exports.searchUsersGlobal = async (req, res) => {
  try {
    const term = String(req.query.q || '').trim();
    if (term.length < 2) return res.json({ success: true, users: [] });
    const { data, error } = await createUserClient(req.accessToken)
      .rpc('search_users', { search_query: term });
    if (error) throw error;
    res.json({ success: true, users: data || [] });
  } catch (error) {
    console.error('Search Users Global Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to search users.' });
  }
};
```

```diff
-const { supabaseAdmin } = require('../config/supabase');
+const { supabaseAdmin, createUserClient } = require('../config/supabase');
+const { escapeLike, hasStar } = require('../utils/input');
 // getUserProfile
+    if (!cleanUsername || hasStar(cleanUsername)) {
+      return res.status(404).json({ success: false, message: 'User not found.' });
+    }
 ...
-      .ilike('username', cleanUsername)
+      .ilike('username', escapeLike(cleanUsername))
```

### `server/routes/verification.routes.js`

```diff
-const { checkCompanyAccess } = require('../middleware/tenant.middleware');
+const { checkCompanyAccess, authorizeRoles } = require('../middleware/tenant.middleware');
 router.use(checkCompanyAccess);
+router.use(authorizeRoles('OWNER', 'ADMIN'));
```

### `server/controllers/verification.controller.js`

```diff
+const { isHttpsUrl } = require('../utils/input');
+const FIELDS = 'id, company_id, submitted_by, identity_holder_name, business_registration_number, company_document_link, additional_notes, status, rejection_reason, reviewed_by, reviewed_at, created_at, updated_at';

 // submitVerification
     const {
       identityHolderName,
-      nationalIdLink,
-      aadhaarNumber,
       businessRegistrationNumber,
 ...
+    if (!isHttpsUrl(companyDocumentLink)) {
+      return res.status(400).json({ success: false, message: 'Document link must start with https://' });
+    }
 ...
-        national_id_link: nationalIdLink || null,
-        aadhaar_number: aadhaarNumber || null,
 ...
-      .select()
+      .select(FIELDS)
       .single();
     if (error) throw error;
-    // Update company verification_status
-    await supabaseAdmin.from('companies').update({ verification_status: 'PENDING' }).eq('id', req.company.id);
     // (the database trigger is now the only writer of this status)

 // getCompanyVerificationStatus
-      .select('*')
+      .select(FIELDS)

 // getAllVerificationRequests
-    const isSuperAdmin = ...; if (!isSuperAdmin) { ... }
-      .select('*, company:companies(id, name, logo, industry, address, unique_id)')
+      .select(`${FIELDS}, company:companies(id, name, logo, industry, address, unique_id)`)

 // reviewVerification
-    const isSuperAdmin = ...; if (!isSuperAdmin) { ... }
 ...
       .eq('id', id)
+      .eq('status', 'PENDING')
-      .select()
+      .select(FIELDS)
 ...
-    // Update target company
     const isApproved = status === 'APPROVED';
-    await supabaseAdmin.from('companies').update({ is_verified: isApproved, verification_status: status }).eq('id', verification.company_id);
```

The `SUPER_ADMIN` notification lookup in `submitVerification` stays as it is.

---

## Client

### `client/src/context/AuthContext.jsx`

```diff
 // register
-      const { data, error } = await supabase.auth.signUp({
+      const handle = username.trim().toLowerCase();
+      try {
+        const check = await API.post('/auth/username-available', { username: handle });
+        if (!check.data.available) { toast.error('That username is taken.'); return false; }
+      } catch (err) {
+        toast.error(err.response?.data?.message || 'Could not check that username.');
+        return false;
+      }
+      const { data, error } = await supabase.auth.signUp({
         email,
         password,
-        options: { data: { name, username } },
+        options: { data: { name, username: handle } },
       });
 ...
-      // Insert or upsert profile record in public.profiles table
-      if (data.user) { await supabase.from('profiles').upsert({ ... }) ... }
+      // The database trigger creates the profile.
+      if (!data.session) {
+        toast.success('Check your email to confirm your account.');
+        return false;
+      }

 // login: replace everything from "Auto-detect" through signInWithPassword
+      if (!email.includes('@')) {
+        try {
+          const res = await API.post('/auth/login', { username: email, password });
+          const { data, error } = await supabase.auth.setSession(res.data.session);
+          if (error) throw error;
+          await fetchProfile(data.session.access_token, data.user);
+          toast.success('Welcome back!');
+          return true;
+        } catch (err) {
+          toast.error(err.response?.data?.message || 'Sign-in failed.');
+          return false;
+        }
+      }
+      const { data, error } = await supabase.auth.signInWithPassword({ email, password });

 // Super Admin
-  const isSuperAdmin = user?.system_role === 'SUPER_ADMIN' || user?.email === '<hardcoded address>';
+  const isSuperAdmin = user?.system_role === 'SUPER_ADMIN';
```

`client/src/services/api.js` retries a 401 after refreshing the session. A wrong password on `/auth/login` happens while signed out, so the refresh fails and the original error is returned. No change needed; the test list covers it.

### `client/src/pages/Register.jsx`

```diff
-                type="text" required
+                type="text" required pattern="[A-Za-z0-9_.]{3,24}" title="3-24 letters, numbers, dots or underscores"
                 value={formData.username}
```

### `client/src/pages/RealtimeChat.jsx`

```diff
+import { supabase } from '../lib/supabase';
 ...
-    const socketClient = io(backendUrl, { withCredentials: true, transports: ['websocket', 'polling'] });
+    const socketClient = io(backendUrl, {
+      withCredentials: true,
+      transports: ['websocket', 'polling'],
+      // Called on every (re)connect, so a refreshed token is used.
+      auth: (cb) => supabase.auth.getSession().then(({ data }) => cb({ token: data.session?.access_token })),
+    });
+    // The server disconnects when a token expires; socket.io does not retry that case itself.
+    socketClient.on('disconnect', (reason) => {
+      if (reason === 'io server disconnect') socketClient.connect();
+    });
+    // A handshake rejected as unauthorized is not retried either: refresh, then retry
+    // with backoff. Stop once signed out (no session to refresh).
+    let retryDelay = 1000;
+    socketClient.on('connect', () => { retryDelay = 1000; });
+    socketClient.on('connect_error', async (err) => {
+      if (err.message !== 'unauthorized') return; // other errors retry automatically
+      const { data } = await supabase.auth.refreshSession();
+      if (!data.session) return;
+      setTimeout(() => socketClient.connect(), retryDelay);
+      retryDelay = Math.min(retryDelay * 2, 30000);
+    });
 ...
-  useEffect(() => {
-    if (socket && user && activeCompany) {
-      socket.emit('user_online', { userId: user.id, companyId: activeCompany.id, username: user.name || user.username });
-    }
-  }, [socket, user, activeCompany]);
+  // Join rooms now and again after every reconnect.
+  useEffect(() => {
+    if (!socket || !user || !activeCompany) return;
+    const join = () => {
+      socket.emit('user_online', { companyId: activeCompany.id });
+      if (activeChat) socket.emit('join_chat', activeChat.id);
+    };
+    join();
+    socket.on('connect', join);
+    return () => socket.off('connect', join);
+  }, [socket, user, activeCompany, activeChat]);
```

### `client/src/pages/CompanyVerification.jsx`

```diff
     identityHolderName: '',
-    nationalIdLink: '',
-    aadhaarNumber: '',
     businessRegistrationNumber: '',
 ...
-              <SettingsRow label="National ID Document Link" ...> ... </SettingsRow>
-              <SettingsRow label="Aadhaar Number / Tax ID" ...> ... </SettingsRow>
```

(remove lines 244-268). The status endpoint is now Owner/Admin only. `fetchStatus` should treat 403 as "not available":

```diff
     } catch (err) {
+      if (err.response?.status === 403) setStatusData(null);
       console.error('Fetch verification status error:', err);
```

### `client/src/pages/SuperAdmin.jsx`

```diff
-                        {v.aadhaar_number && <span className="block text-[9px] text-slate-400">ID: {v.aadhaar_number}</span>}
 ...
-                        {v.national_id_link && (
-                          <a href={v.national_id_link} ...>
-                            <ExternalLink className="w-3.5 h-3.5" />
-                            National ID Link
-                          </a>
-                        )}
```

(lines 254 and 269-279; drop the `ExternalLink` import only if nothing else uses it)

### `client/src/utils/roles.js` (new)

```js
// Mirrors server/utils/roles.js ASSIGNABLE.
export const assignableRoles = (userRole, isSuperAdmin) => {
  if (isSuperAdmin || userRole === 'OWNER') return ['EMPLOYEE', 'MANAGER', 'ADMIN', 'OWNER'];
  if (userRole === 'ADMIN') return ['EMPLOYEE', 'MANAGER'];
  return [];
};

export const roleLabel = (r) => r.charAt(0) + r.slice(1).toLowerCase();
```

### `client/src/pages/MembersPage.jsx`

```diff
+import { assignableRoles, roleLabel } from '../utils/roles';
-  const { activeCompany, user } = useAuth();
+  const { activeCompany, user, userRole, isSuperAdmin } = useAuth();
+  const roles = assignableRoles(userRole, isSuperAdmin);

 // invite queue select
-                      <option value="EMPLOYEE">Employee</option>
-                      <option value="MANAGER">Manager</option>
-                      <option value="ADMIN">Admin</option>
+                      {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}

 // member row: only offer the select when the target is manageable
-                        {canManageMembers && !isOwner && !isSelf ? (
+                        {canManageMembers && !isOwner && !isSelf && (roles.includes('ADMIN') || m.role !== 'ADMIN') ? (
 ...
-                            <option value="ADMIN">ADMIN</option>
-                            <option value="MANAGER">MANAGER</option>
-                            <option value="EMPLOYEE">EMPLOYEE</option>
+                            {roles.map((r) => <option key={r} value={r}>{r}</option>)}

 // handleRoleChange: confirm the irreversible case and show the server's reason
+    if (newRole === 'OWNER' && !window.confirm('Make this member an Owner? Owners cannot be demoted afterwards.')) return;
 ...
-      toast.error('Failed to update member role.');
+      toast.error(err.response?.data?.message || 'Failed to update member role.');
```

The same `window.confirm` applies in `handleSendAllInvites` when any queued role is `OWNER`.

### `client/src/pages/Departments.jsx`

```diff
+import { assignableRoles, roleLabel } from '../utils/roles';
-  const { activeCompany } = useAuth();
+  const { activeCompany, userRole, isSuperAdmin } = useAuth();
+  const roles = assignableRoles(userRole, isSuperAdmin).filter((r) => r !== 'OWNER');
-  const [selectedUserRole, setSelectedUserRole] = useState('EMPLOYEE');
+  const [selectedUserRole, setSelectedUserRole] = useState('');   // '' = keep current role
```

Change the three `setSelectedUserRole('EMPLOYEE')` resets to `setSelectedUserRole('')`. In `handleAddMember` send `role: selectedUserRole || undefined`.

```diff
 // add-member select
+                                    <option value="">Keep current role</option>
-                                    <option value="EMPLOYEE">Employee</option>
-                                    <option value="MANAGER">Manager</option>
-                                    <option value="ADMIN">Admin</option>
+                                    {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}

 // member role select
-                    {canManageDepartments ? (
+                    {canManageDepartments && m.role !== 'OWNER' && (roles.includes('ADMIN') || m.role !== 'ADMIN') ? (
 ...
-                        <option value="EMPLOYEE">Employee</option>
-                        <option value="MANAGER">Manager</option>
-                        <option value="ADMIN">Admin</option>
+                        {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
```

### `client/src/hooks/usePermissions.js`

No change required. It already reads only `system_role`.

---

## Approved additions (2026-12-08)

These implement the business decisions approved on 2026-12-08 (plan section 2) and the upload limits brought into Phase 0.

### B4: Managers move only Employees, only in departments they manage

`server/controllers/department.controller.js`, in `assignMember` and `removeMember`, after the department and member are loaded:

```js
const isOwnerOrAdmin = ['OWNER', 'ADMIN'].includes(actorRole(req));
if (!isOwnerOrAdmin) {
  const { data: dept } = await supabaseAdmin.from('departments').select('manager_id')
    .eq('id', departmentId).eq('company_id', req.company.id).maybeSingle();
  if (dept?.manager_id !== req.user.id || current.role !== 'EMPLOYEE') {
    return res.status(403).json({ success: false, message: 'Managers can only move Employees within their own departments.' });
  }
  // Managers never send a role change (B3); roleChangeError rejects it anyway.
}
```

Import `actorRole` from `../utils/roles`. In `removeMember`, load `current` with `getMember` first. The Departments UI already hides these controls from Managers, so no client change is needed.

### B5: No self-approval, except an Owner

```js
// server/utils/roles.js
const canReviewOwn = (req) => actorRole(req) === 'OWNER';
module.exports = { /* ...existing */, canReviewOwn };
```

```diff
 // attendance.controller.js reviewLeave: load the leave before updating
+    const { data: existing } = await supabaseAdmin.from('leaves').select('user_id, status')
+      .eq('id', leaveId).eq('company_id', req.company.id).maybeSingle();
+    if (!existing) return res.status(404).json({ success: false, message: 'Leave not found.' });
+    if (existing.user_id === req.user.id && !canReviewOwn(req)) {
+      return res.status(403).json({ success: false, message: 'You cannot review your own leave.' });
+    }
+    if (existing.status !== 'PENDING') {
+      return res.status(409).json({ success: false, message: 'This leave has already been reviewed.' });
+    }

 // task.controller.js reviewTaskVerification, after existingTask is loaded
+    if (existingTask.assigned_to === req.user.id && !canReviewOwn(req)) {
+      return res.status(403).json({ success: false, message: 'You cannot review your own work.' });
+    }

 // task.controller.js updateTaskStatus: a manager completing their OWN task
 // goes to REVIEW instead of COMPLETED
-    if (!manager && finalStatus === 'COMPLETED') finalStatus = 'REVIEW';
+    if (finalStatus === 'COMPLETED' && (!manager || (isAssignee && !canReviewOwn(req)))) finalStatus = 'REVIEW';
```

Apply the same rule in `updateSubtask` where all subtasks complete (`targetStatus`). `TaskVerifications.jsx` should hide Approve on the viewer's own tasks; `LeavesPage.jsx` already does for leaves.

### B8: Employees see project tasks without proof material

`server/controllers/project.controller.js`, `getProjectById`, before the response:

```js
const PROOF_FIELDS = ['verification_image_url', 'verification_note'];
const redact = (t) => (isManager(req) || [t.assigned_to, t.created_by].includes(req.user.id)
  ? t
  : Object.fromEntries(Object.entries(t).filter(([k]) => !PROOF_FIELDS.includes(k))));
// tasks = tasks.map(redact)
```

Import `isManager` from `../utils/roles`.

### B10: Super Admin cannot read direct messages

Already covered: `isChatParticipant` and `private.can_access_chat` require participation for `DIRECT` chats regardless of role.

### Upload limits (brought into Phase 0)

`server/middleware/upload.middleware.js` (new), replacing each route's `multer({ storage: multer.memoryStorage() })`:

```js
const multer = require('multer');

const IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const DOCUMENT = [...IMAGE, 'application/pdf', 'text/plain', 'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'];

const make = (types, maxBytes) => multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxBytes, files: 1, fields: 30 },
  fileFilter: (req, file, cb) => (types.includes(file.mimetype)
    ? cb(null, true)
    : cb(Object.assign(new Error('Unsupported file type.'), { status: 415 }))),
});

module.exports = {
  avatarUpload: make(IMAGE, 2 * 1024 * 1024),
  logoUpload: make(IMAGE, 500 * 1024),
  proofUpload: make(IMAGE, 5 * 1024 * 1024),
  fileUpload: make(DOCUMENT, 10 * 1024 * 1024),
};
```

| Route file | Use |
|---|---|
| `auth.routes.js` (avatar) | `avatarUpload` |
| `company.routes.js` (logo, twice) | `logoUpload` |
| `task.routes.js` `/verify` | `proofUpload` |
| `task.routes.js` `/files`, `chat.routes.js` | `fileUpload` |

The global error handler in `server.js` must map Multer errors to 413/415:

```diff
 app.use((err, req, res, next) => {
+  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ success: false, message: 'File is too large.' });
+  if (err.name === 'MulterError') return res.status(400).json({ success: false, message: err.message });
```

The type check is on the declared MIME type; content sniffing comes with private buckets (sequence step 9). Bucket-level size and type limits are set in the dashboard by you (plan section 1.5).

Storage paths currently embed `req.file.originalname`. Sanitise them everywhere as `submitTaskVerification` already does:

```js
const safeName = (n) => n.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100);
```

---

## Config

`server/.env.example`: replace the unused database, JWT, Cloudinary and SMTP entries with:

```
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
# Number of reverse proxies in front of the API; leave empty locally.
TRUST_PROXY=
```
