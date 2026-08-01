const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
require('dotenv').config();

const { autoClosePreviousDayAttendance } = require('../controllers/attendance.controller');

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

// Socket.IO Presence State Map: socketId -> { userId, companyId, username, status }
const onlineUsers = new Map();

const getOnlineUserIds = (companyId) => {
  const userIds = new Set();
  for (const info of onlineUsers.values()) {
    if (info.companyId === companyId) {
      userIds.add(info.userId);
    }
  }
  return Array.from(userIds);
};

// Socket.IO event handlers
io.on('connection', (socket) => {
  console.log(`🔌 Socket connected: ${socket.id}`);

  socket.on('user_online', ({ userId, companyId, username }) => {
    if (!userId || !companyId) return;
    onlineUsers.set(socket.id, { userId, companyId, username });
    socket.join(`company_${companyId}`);

    // Broadcast updated online list to company
    const onlineIds = getOnlineUserIds(companyId);
    io.to(`company_${companyId}`).emit('presence_update', { onlineUserIds: onlineIds });
  });

  socket.on('join_company', (companyId) => {
    socket.join(`company_${companyId}`);
    const onlineIds = getOnlineUserIds(companyId);
    socket.emit('presence_update', { onlineUserIds: onlineIds });
  });

  socket.on('join_chat', (chatId) => {
    socket.join(`chat_${chatId}`);
  });

  socket.on('typing', ({ chatId, username }) => {
    socket.to(`chat_${chatId}`).emit('user_typing', { chatId, username });
  });

  socket.on('stop_typing', ({ chatId, username }) => {
    socket.to(`chat_${chatId}`).emit('user_stop_typing', { chatId, username });
  });

  socket.on('disconnect', () => {
    const userInfo = onlineUsers.get(socket.id);
    if (userInfo) {
      onlineUsers.delete(socket.id);
      const onlineIds = getOnlineUserIds(userInfo.companyId);
      io.to(`company_${userInfo.companyId}`).emit('presence_update', { onlineUserIds: onlineIds });
    }
    console.log(`❌ Socket disconnected: ${socket.id}`);
  });
});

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
  console.error('Unhandled Error:', err.message);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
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
