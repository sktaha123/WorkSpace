const { sequelize } = require('../config/db');
const User = require('./User');
const Company = require('./Company');
const CompanyMember = require('./CompanyMember');
const Department = require('./Department');
const Project = require('./Project');
const ProjectMember = require('./ProjectMember');
const Task = require('./Task');
const TaskComment = require('./TaskComment');
const TaskFile = require('./TaskFile');
const Invitation = require('./Invitation');
const Notification = require('./Notification');
const Attendance = require('./Attendance');
const Leave = require('./Leave');
const { Announcement, ActivityLog, Chat, Message } = require('./Announcement');

// --- Associations ---

// Company & Owner
User.hasMany(Company, { foreignKey: 'ownerId', as: 'ownedCompanies' });
Company.belongsTo(User, { foreignKey: 'ownerId', as: 'owner' });

// Company & CompanyMembers
Company.hasMany(CompanyMember, { foreignKey: 'companyId', as: 'members' });
CompanyMember.belongsTo(Company, { foreignKey: 'companyId' });

User.hasMany(CompanyMember, { foreignKey: 'userId', as: 'companyMemberships' });
CompanyMember.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Departments
Company.hasMany(Department, { foreignKey: 'companyId', as: 'departments' });
Department.belongsTo(Company, { foreignKey: 'companyId' });
Department.belongsTo(User, { foreignKey: 'managerId', as: 'manager' });

CompanyMember.belongsTo(Department, { foreignKey: 'departmentId', as: 'department' });
Department.hasMany(CompanyMember, { foreignKey: 'departmentId', as: 'members' });

// Projects
Company.hasMany(Project, { foreignKey: 'companyId', as: 'projects' });
Project.belongsTo(Company, { foreignKey: 'companyId' });
Project.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });

Project.hasMany(ProjectMember, { foreignKey: 'projectId', as: 'members' });
ProjectMember.belongsTo(Project, { foreignKey: 'projectId' });
ProjectMember.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Tasks
Project.hasMany(Task, { foreignKey: 'projectId', as: 'tasks' });
Task.belongsTo(Project, { foreignKey: 'projectId' });
Company.hasMany(Task, { foreignKey: 'companyId', as: 'tasks' });
Task.belongsTo(Company, { foreignKey: 'companyId' });
Task.belongsTo(User, { foreignKey: 'assignedTo', as: 'assignee' });
Task.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });

// Task Comments & Files
Task.hasMany(TaskComment, { foreignKey: 'taskId', as: 'comments' });
TaskComment.belongsTo(Task, { foreignKey: 'taskId' });
TaskComment.belongsTo(User, { foreignKey: 'user' });

Task.hasMany(TaskFile, { foreignKey: 'taskId', as: 'files' });
TaskFile.belongsTo(Task, { foreignKey: 'taskId' });
TaskFile.belongsTo(User, { foreignKey: 'uploader', foreignKeyAttribute: 'uploadedBy' });

// Invitations
Company.hasMany(Invitation, { foreignKey: 'companyId', as: 'invitations' });
Invitation.belongsTo(Company, { foreignKey: 'companyId' });
Invitation.belongsTo(User, { foreignKey: 'senderId', as: 'sender' });

// Notifications
User.hasMany(Notification, { foreignKey: 'userId', as: 'notifications' });
Notification.belongsTo(User, { foreignKey: 'userId' });

// Attendance
User.hasMany(Attendance, { foreignKey: 'userId', as: 'attendances' });
Attendance.belongsTo(User, { foreignKey: 'userId' });

// Leave
User.hasMany(Leave, { foreignKey: 'userId', as: 'leaves' });
Leave.belongsTo(User, { foreignKey: 'userId' });
Leave.belongsTo(User, { foreignKey: 'reviewedBy', as: 'reviewer' });

// Announcements & Activity Logs
Company.hasMany(Announcement, { foreignKey: 'companyId', as: 'announcements' });
Announcement.belongsTo(Company, { foreignKey: 'companyId' });
Announcement.belongsTo(User, { foreignKey: 'authorId', as: 'author' });

Company.hasMany(ActivityLog, { foreignKey: 'companyId', as: 'activityLogs' });
ActivityLog.belongsTo(Company, { foreignKey: 'companyId' });
ActivityLog.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Chat & Messages
Company.hasMany(Chat, { foreignKey: 'companyId', as: 'chats' });
Chat.belongsTo(Company, { foreignKey: 'companyId' });
Chat.hasMany(Message, { foreignKey: 'chatId', as: 'messages' });
Message.belongsTo(Chat, { foreignKey: 'chatId' });
Message.belongsTo(User, { foreignKey: 'senderId', as: 'sender' });

// Database sync helper
const syncDatabase = async (force = false) => {
  try {
    await sequelize.sync({ force });
    console.log('✅ Database models synchronized successfully.');
  } catch (error) {
    console.error('❌ Error synchronizing database models:', error);
  }
};

module.exports = {
  sequelize,
  syncDatabase,
  User,
  Company,
  CompanyMember,
  Department,
  Project,
  ProjectMember,
  Task,
  TaskComment,
  TaskFile,
  Invitation,
  Notification,
  Attendance,
  Leave,
  Announcement,
  ActivityLog,
  Chat,
  Message
};
