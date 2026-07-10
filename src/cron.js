const cron = require('node-cron');
const { Op } = require('sequelize');
const Task = require('./models/Task');
const User = require('./models/User');

function initCron(bot) {
    cron.schedule('0 9 * * *', async () => {
        console.log('⏰ Запущена ежедневная проверка дедлайнов...');

        try {
            const today = new Date();
            
            const sevenDaysLater = new Date();
            sevenDaysLater.setDate(today.getDate() + 7);
            const date7 = sevenDaysLater.toISOString().split('T')[0];

            const threeDaysLater = new Date();
            threeDaysLater.setDate(today.getDate() + 3);
            const date3 = threeDaysLater.toISOString().split('T')[0];

            const burningTasks = await Task.findAll({
                where: {
                    deadline: {
                        [Op.or]: [
                            date7, 
                            { [Op.lte]: date3 }
                        ]
                    }
                }
            });

            for (const task of burningTasks) {
                const students = await User.findAll({ where: { groupId: task.groupId } });

                const taskDate = new Date(task.deadline);
                const diffTime = Math.ceil((taskDate - today) / (1000 * 60 * 60 * 24));

                let reminderText = `🔥 *Внимание! Горит дедлайн!*\n\n`;
                reminderText += `📌 Задача: *${task.title}*\n`;
                reminderText += `📅 Дата сдачи: ${task.deadline}\n`;
                reminderText += `⏳ Осталось дней: *${diffTime}*\n`;
                if (task.description) reminderText += `📝 Описание: ${task.description}`;

                for (const student of students) {
                    try {
                        await bot.sendMessage(student.id, reminderText, { parse_mode: 'Markdown' });
                    } catch (err) {
                        console.error(`Не удалось отправить уведомление пользователю ${student.id}:`, err.message);
                    }
                }
            }
        } catch (error) {
            console.error('Ошибка при проверке дедлайнов в Cron:', error);
        }
    });
}

module.exports = initCron;