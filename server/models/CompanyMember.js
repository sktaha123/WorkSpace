const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const CompanyMember = sequelize.define('CompanyMember', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },
  companyId: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  userId: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  role: {
    type: DataTypes.ENUM('OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE'),
    defaultValue: 'EMPLOYEE'
  },
  departmentId: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('ACTIVE', 'SUSPENDED'),
    defaultValue: 'ACTIVE'
  },
  joinedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  timestamps: true,
  tableName: 'company_members'
});

module.exports = CompanyMember;
