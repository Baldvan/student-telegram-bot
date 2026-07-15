const { DataTypes } = require('sequelize');
const sequelize = require('../db');

const UserSetting = sequelize.define('UserSetting', {
    userId: { type: DataTypes.BIGINT, primaryKey: true },
    remindDays: { type: DataTypes.INTEGER, defaultValue: 1 } 
});

module.exports = UserSetting;