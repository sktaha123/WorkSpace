const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
require('dotenv').config();

const { autoClosePreviousDayAttendance } = require('../controllers/attendance.controller');
const { initSocket } = require('./socket');

const app = express();
const server = http.createServer(app);

// Socket.IO Setup
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    credentials: true,
  },
});

// Number of reverse proxies in front of the API, so rate limiting sees real client IPs.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));

// Middleware
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(morgan('dev'));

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
const attendanceRoutes = require('../routes/attendance.routes');
const chatRoutes = require('../routes/chat.routes');
const dashboardRoutes = require('../routes/dashboard.routes');
const superAdminRoutes = require('../routes/superadmin.routes');
const profileRoutes = require('../routes/profile.routes');
const notificationRoutes = require('../routes/notification.routes');
const verificationRoutes = require('../routes/verification.routes');

// Mount API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', profileRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/companies/:companyId/departments', departmentRoutes);
app.use('/api/companies/:companyId/projects', projectRoutes);
app.use('/api/companies/:companyId/tasks', taskRoutes);
app.use('/api/companies/:companyId/attendance', attendanceRoutes);
app.use('/api/companies/:companyId/verification', verificationRoutes);
app.use('/api/companies/:companyId/communication', chatRoutes);
app.use('/api/companies/:companyId/dashboard', dashboardRoutes);
app.use('/api/superadmin', superAdminRoutes);

// Scheduled Task: Run attendance auto-close check every hour & on startup
setInterval(() => {
  autoClosePreviousDayAttendance();
}, 60 * 60 * 1000);

// Run initial auto-close check at server startup
autoClosePreviousDayAttendance();

// Health Check
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', message: 'WorkSphere API is operational (Supabase backend).' });
});

// Global error handler
app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ success: false, message: 'File is too large.' });
  }
  if (err.name === 'MulterError') {
    return res.status(400).json({ success: false, message: err.message });
  }
  console.error('Unhandled Error:', err.message);
  res.status(err.status || 500).json({
    success: false,
    message: err.status && err.status < 500 ? err.message : 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`🚀 WorkSphere Server running on port ${PORT} [Supabase Mode]`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Port ${PORT} is already in use.`);
    console.error(`   The server is likely already running via "npm run dev" at the project root.`);
    console.error(`   → Run from the ROOT directory: npm run dev`);
    console.error(`   → Or kill the existing process: npx kill-port ${PORT}\n`);
    process.exit(1);
  } else {
    throw err;
  }
});
