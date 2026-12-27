const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
require('dotenv').config();

const logger = require('../utils/logger');
const { assertEnv } = require('../config/env');

// The API has moved to another server: this one only passes everything on (docs/chat-plan.md).
if (process.env.FORWARD_TO) {
  require('./forward').startForwarding(process.env.FORWARD_TO, process.env.PORT || 5000);
  return;
}

// Refuse to start with a broken environment instead of failing on the first request that needs a key.
try {
  for (const warning of assertEnv()) logger.warn('env_warning', { warning });
} catch (err) {
  logger.error('startup_failed', { message: err.message });
  process.exit(1);
}

const { autoClosePreviousDayAttendance } = require('../controllers/attendance.controller');
const { sendDeadlineReminders } = require('../jobs/deadline-reminders');
const { sendWeeklySummaries, sendDaySummaries } = require('../jobs/company-alerts');
const { eraseAccounts } = require('../jobs/erase-accounts');
const { eraseCompanies } = require('../jobs/erase-companies');
const { makeRepeatingTasks } = require('../jobs/repeating-tasks');
const { initSocket } = require('./socket');
const { supabaseAdmin } = require('../config/supabase');
const { requestId, accessLog } = require('../middleware/request-log.middleware');
const { apiLimiter, answerLimiter } = require('../middleware/rate-limit.middleware');

const app = express();
const server = http.createServer(app);

// Socket.IO Setup
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    credentials: true,
  },
  // A phone that lost its network is noticed, and catches up, within 18 seconds (45 by default).
  pingInterval: 10000,
  pingTimeout: 8000,
});

// Number of reverse proxies in front of the API, so rate limiting sees real client IPs.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));

// Middleware
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
  maxAge: 7200, // the browser asks once in two hours whether it may, not before every request
}));
// Request bodies are small JSON; files go through multer with its own per-route limits.
app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ extended: true, limit: '256kb' }));
app.use(cookieParser());
app.use(requestId);
app.use(accessLog);
app.use('/api', apiLimiter);

// Attach Socket.io instance to every request
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Authenticated Socket.IO: JWT handshake, membership-checked rooms.
initSocket(io);

// Route Imports
const authRoutes = require('../routes/auth.routes');
const companyRoutes = require('../routes/company.routes');
const departmentRoutes = require('../routes/department.routes');
const projectRoutes = require('../routes/project.routes');
const taskRoutes = require('../routes/task.routes');
const customerRoutes = require('../routes/customer.routes');
const serviceRoutes = require('../routes/service.routes');
const payRoutes = require('../routes/pay.routes');
const countRoutes = require('../routes/count.routes');
const templateRoutes = require('../routes/template.routes');
const okrRoutes = require('../routes/okr.routes');
const attendanceRoutes = require('../routes/attendance.routes');
const chatRoutes = require('../routes/chat.routes');
const dashboardRoutes = require('../routes/dashboard.routes');
const superAdminRoutes = require('../routes/superadmin.routes');
const profileRoutes = require('../routes/profile.routes');
const calendarRoutes = require('../routes/calendar.routes');
const notificationRoutes = require('../routes/notification.routes');
const joinRoutes = require('../routes/join.routes');
const receiptRoutes = require('../routes/receipt.routes');
const dayPageRoutes = require('../routes/day-page.routes');
const pushRoutes = require('../routes/push.routes');
const verificationRoutes = require('../routes/verification.routes');

// Mount API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', profileRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/join', joinRoutes);
app.use('/api/receipts', receiptRoutes);
app.use('/api/day-pages', dayPageRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/companies/:companyId/departments', departmentRoutes);
app.use('/api/companies/:companyId/projects', projectRoutes);
app.use('/api/companies/:companyId/tasks', taskRoutes);
app.use('/api/companies/:companyId/customers', customerRoutes);
app.use('/api/companies/:companyId/services', serviceRoutes);
app.use('/api/companies/:companyId/pay', payRoutes);
app.use('/api/companies/:companyId/counts', countRoutes);
app.use('/api/companies/:companyId/templates', templateRoutes);
app.use('/api/companies/:companyId/okrs', okrRoutes);
app.use('/api/companies/:companyId/attendance', attendanceRoutes);
app.use('/api/companies/:companyId/verification', verificationRoutes);
app.use('/api/companies/:companyId/communication', chatRoutes);
app.use('/api/companies/:companyId/dashboard', dashboardRoutes);
app.use('/api/companies/:companyId/calendar', calendarRoutes);
app.use('/api/superadmin', superAdminRoutes);
app.post('/api/crashes', answerLimiter, require('../controllers/crash.controller').report);

// Scheduled Task: Run attendance auto-close check every hour & on startup
// (Idempotent: it only touches rows whose clock_out is still empty, so a second instance is harmless.)
const autoCloseTimer = setInterval(() => {
  autoClosePreviousDayAttendance();
}, 60 * 60 * 1000);

// Run initial auto-close check at server startup
autoClosePreviousDayAttendance();

// Deadline reminders: at startup, because a daily timer in the database wakes this server at 9:00
// (docs/deadline-reminders.md), and every 5 minutes for a server that is already awake.
// The Monday summary for managers goes the same way (docs/weekly-summary.md), and so do repeating tasks
// (docs/repeating-tasks.md). Accounts that were deleted a week ago lose their details (docs/delete-account.md),
// and companies closed 30 days ago are deleted (docs/close-company.md).
const sendDue = () => { makeRepeatingTasks(io); sendDeadlineReminders(io); sendWeeklySummaries(io); sendDaySummaries(io); eraseAccounts(); eraseCompanies(); };
const reminderTimer = setInterval(sendDue, 5 * 60 * 1000);
sendDue();

// Liveness: the process is up. Cheap, no dependencies. Used by the hosting platform and the live test.
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', message: 'Goalstrand API is operational (Supabase backend).' });
});

// Readiness: the process can reach its database. Returns 503 when it cannot, so monitors see the difference.
app.get('/api/ready', async (req, res) => {
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('database check timed out')), 3000));
  try {
    const { error } = await Promise.race([supabaseAdmin.from('profiles').select('id').limit(1), timeout]);
    if (error) throw error;
    res.status(200).json({ status: 'ready' });
  } catch (err) {
    logger.error('readiness_failed', { id: req.id, message: err.message });
    res.status(503).json({ status: 'unavailable' });
  }
});

// Global error handler
app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ success: false, message: 'File is too large.' });
  }
  if (err.name === 'MulterError') {
    return res.status(400).json({ success: false, message: err.message });
  }
  logger.error('unhandled_error', { id: req.id, message: err.message, name: err.name });
  res.status(err.status || 500).json({
    success: false,
    message: err.status && err.status < 500 ? err.message : 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  logger.info('server_started', { port: Number(PORT), env: process.env.NODE_ENV || 'development' });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    logger.error('port_in_use', {
      port: Number(PORT),
      hint: 'The server is probably already running via "npm run dev" at the project root. Stop it, or run: npx kill-port ' + PORT,
    });
    process.exit(1);
  } else {
    throw err;
  }
});

// Graceful shutdown: Render sends SIGTERM on every deploy. Stop accepting connections, let in-flight
// requests finish, then exit. A hard exit after 10 seconds covers connections that never close.
let shuttingDown = false;
const shutdown = (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('shutdown_started', { signal });
  clearInterval(autoCloseTimer);
  clearInterval(reminderTimer);
  const force = setTimeout(() => {
    logger.warn('shutdown_forced', { afterMs: 10000 });
    process.exit(1);
  }, 10000);
  force.unref();
  io.close(() => server.close(() => {
    logger.info('shutdown_complete');
    process.exit(0);
  }));
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
