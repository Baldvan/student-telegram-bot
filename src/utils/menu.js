const User = require('../models/User');
const Group = require('../models/Group');

async function sendDynamicMenu(bot, chatId, text) {
    const user = await User.findByPk(chatId);
    const group = await Group.findByPk(user.groupId);

    const inline_keyboard = [
        [{ text: '📋 Мои Задачи', callback_data: 'view_tasks' }],
        [{ text: '📅 Расписание занятий', callback_data: 'view_schedule' }],
        [
            { text: '➕ Добавить задачу', callback_data: 'add_task_start' },
            { text: '⚙️ Настройки', callback_data: 'open_settings' }
        ]
    ];

    if (user && user.groupRole === 'curator') {
        inline_keyboard.push([{ text: '📢 Отправить уведомление группе', callback_data: 'curator_broadcast' }]);
        inline_keyboard.push([{ text: '📚 Добавить предмет в группу', callback_data: 'curator_add_subject' }]);
        inline_keyboard.push([{ text: '❌ Удалить предмет из группы', callback_data: 'curator_delete_subject_start' }]);
        inline_keyboard.push([{ text: '✏️ Изменить расписание', callback_data: 'curator_schedule_start' }]);
    }

    inline_keyboard.push([{ text: '🚪 Выйти из группы / Сменить', callback_data: 'leave_group' }]);

    await bot.sendMessage(chatId, `${text} *${group ? group.name : ''}*:`, {
        parse_mode: 'Markdown',
        reply_markup: JSON.stringify({ inline_keyboard })
    });
}

module.exports = { sendDynamicMenu };