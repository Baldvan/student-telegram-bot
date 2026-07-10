const Group = require('./models/Group');
const Subject = require('./models/Subject');

module.exports = {
    getTaskTypeKeyboard: () => {
        return {
            reply_markup: JSON.stringify({
                inline_keyboard: [
                    [
                        { text: '👥 Для группы', callback_data: 'task_type_group' },
                        { text: '👤 Личная', callback_data: 'task_type_personal' }
                    ],
                    [{ text: '❌ Отмена', callback_data: 'cancel_action' }]
                ]
            })
        };
    },

    getGroupMenu: async () => {
        const activeGroups = await Group.findAll({ where: { status: 'active' } });
        const inline_keyboard = [];
        for (let i = 0; i < activeGroups.length; i += 2) {
            const row = [];
            row.push({ text: activeGroups[i].name, callback_data: `select_group_${activeGroups[i].id}` });
            if (activeGroups[i + 1]) { row.push({ text: activeGroups[i + 1].name, callback_data: `select_group_${activeGroups[i + 1].id}` }); }
            inline_keyboard.push(row);
        }
        inline_keyboard.push([{ text: '➕ Добавить новую группу', callback_data: 'add_new_group' }]);
        return { reply_markup: JSON.stringify({ inline_keyboard }) };
    },

    getAdminGroupManageKeyboard: (groupId) => {
        return { reply_markup: JSON.stringify({ inline_keyboard: [[{ text: '✅ Одобрить', callback_data: `admin_approve_g_${groupId}` }, { text: '❌ Отклонить', callback_data: `admin_reject_g_${groupId}` }]] }) };
    },

    getAdminMenuKeyboard: () => {
        return { 
            reply_markup: JSON.stringify({ 
                inline_keyboard: [
                    [{ text: '👑 Назначить Куратора (по ID)', callback_data: 'admin_give_curator' }],
                    [{ text: '📋 Группы, что ожидают добавление', callback_data: 'admin_view_pending_groups' }]
                ] 
            }) 
        };
    },

    getSubjectSelectKeyboard: async (groupId) => {
        const subjects = await Subject.findAll({ where: { groupId } });
        const inline_keyboard = [];
        for (let i = 0; i < subjects.length; i += 2) {
            const row = [];
            row.push({ text: subjects[i].name, callback_data: `select_sub_for_task_${subjects[i].id}` });
            if (subjects[i + 1]) { row.push({ text: subjects[i + 1].name, callback_data: `select_sub_for_task_${subjects[i + 1].id}` }); }
            inline_keyboard.push(row);
        }
        inline_keyboard.push([{ text: '❌ Без привязки к предмету', callback_data: 'select_sub_for_task_none' }]);
        return { reply_markup: JSON.stringify({ inline_keyboard }) };
    },

    getTaskFilterKeyboard: () => {
        return {
            reply_markup: JSON.stringify({
                inline_keyboard: [
                    [
                        { text: '⏳ Актуальные (текстом)', callback_data: 'filter_tasks_active' },
                        { text: '✅ Выполненные', callback_data: 'filter_tasks_completed' }
                    ],
                    [{ text: '🖼️ Скачать карточкой (PNG)', callback_data: 'filter_tasks_image' }],
                    [{ text: '❌ Отмена', callback_data: 'cancel_action' }]
                ]
            })
        };
    },

    getSubjectDeleteKeyboard: async (groupId) => {
        const subjects = await Subject.findAll({ where: { groupId } });
        const inline_keyboard = [];
        for (let i = 0; i < subjects.length; i += 2) {
            const row = [];
            row.push({ text: `❌ ${subjects[i].name}`, callback_data: `curator_del_sub_${subjects[i].id}` });
            if (subjects[i + 1]) { row.push({ text: `❌ ${subjects[i + 1].name}`, callback_data: `curator_del_sub_${subjects[i + 1].id}` }); }
            inline_keyboard.push(row);
        }
        inline_keyboard.push([{ text: '❌ Отмена', callback_data: 'cancel_action' }]);
        return { reply_markup: JSON.stringify({ inline_keyboard }) };
    },

    getCuratorTaskApproveKeyboard: (taskRequestId) => {
        return { 
            reply_markup: JSON.stringify({ 
                inline_keyboard: [[
                    { text: '✅ Одобрить задачу', callback_data: `curator_approve_t_${taskRequestId}` },
                    { text: '❌ Отклонить', callback_data: `curator_reject_t_${taskRequestId}` }
                ]] 
            }) 
        };
    },

    getScheduleMenu: () => {
        return {
            reply_markup: JSON.stringify({
                inline_keyboard: [
                    [
                        { text: '☀️ На сегодня', callback_data: 'schedule_today' },
                        { text: '⛅ На завтра', callback_data: 'schedule_tomorrow' }
                    ],
                    [{ text: '🗓️ На всю неделю', callback_data: 'schedule_week' }],
                    [{ text: '❌ Отмена', callback_data: 'cancel_action' }]
                ]
            })
        };
    },

    getCuratorScheduleDays: () => {
        return {
            reply_markup: JSON.stringify({
                inline_keyboard: [
                    [{ text: 'Понедельник', callback_data: 'curator_sched_day_1' }, { text: 'Вторник', callback_data: 'curator_sched_day_2' }],
                    [{ text: 'Среда', callback_data: 'curator_sched_day_3' }, { text: 'Четверг', callback_data: 'curator_sched_day_4' }],
                    [{ text: 'Пятница', callback_data: 'curator_sched_day_5' }, { text: 'Суббота', callback_data: 'curator_sched_day_6' }],
                    [{ text: '❌ Отмена', callback_data: 'cancel_action' }]
                ]
            })
        };
    },

    getPairNumbersKeyboard: () => {
        return {
            reply_markup: JSON.stringify({
                inline_keyboard: [
                    [{ text: '1️⃣ 1 пара', callback_data: 'curator_sched_pair_1' }, { text: '2️⃣ 2 пара', callback_data: 'curator_sched_pair_2' }],
                    [{ text: '3️⃣ 3 пара', callback_data: 'curator_sched_pair_3' }, { text: '4️⃣ 4 пара', callback_data: 'curator_sched_pair_4' }],
                    [{ text: '5️⃣ 5 пара', callback_data: 'curator_sched_pair_5' }, { text: '6️⃣ 6 пара', callback_data: 'curator_sched_pair_6' }],
                    [{ text: '❌ Отмена', callback_data: 'cancel_action' }]
                ]
            })
        };
    },

    getSettingsKeyboard: (currentDays) => {
        const check = (days) => currentDays === days ? '🔹 ' : '';
        return {
            reply_markup: JSON.stringify({
                inline_keyboard: [
                    [{ text: `${check(1)}За 1 день до дедлайна`, callback_data: 'set_remind_1' }],
                    [{ text: `${check(3)}За 3 дня до дедлайна`, callback_data: 'set_remind_3' }],
                    [{ text: `${check(7)}За 7 дней до дедлайна`, callback_data: 'set_remind_7' }],
                    [{ text: `${check(0)}🚫 Выключить напоминания`, callback_data: 'set_remind_0' }],
                    [{ text: '🔙 В главное меню', callback_data: 'back_to_menu' }]
                ]
            })
        };
    },

    cancelKeyboard: {
        reply_markup: JSON.stringify({ inline_keyboard: [[{ text: '❌ Отмена', callback_data: 'cancel_action' }]] })
    }
};