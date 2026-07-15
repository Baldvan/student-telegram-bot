const { DataTypes } = require('sequelize');
const sequelize = require('../db');

const Schedule = sequelize.define('Schedule', {
    groupId: { type: DataTypes.INTEGER, allowNull: false },
    dayOfWeek: { type: DataTypes.INTEGER, allowNull: false }, 
    pairNumber: { type: DataTypes.INTEGER, allowNull: false }, 
    subjectName: { type: DataTypes.STRING, allowNull: false },
    classTime: { type: DataTypes.STRING, allowNull: true },    
    teacherName: { type: DataTypes.STRING, allowNull: true }   
});

module.exports = Schedule;