const User = require('../models/User');
const Group = require('../models/Group');
const Task = require('../models/Task');
const Subject = require('../models/Subject');
const Schedule = require('../models/Schedule');
const { userStates, taskRequests } = require('../utils/state');
const { cancelKeyboard, getCuratorTaskApproveKeyboard } = require('../keyboards');
const { sendDynamicMenu } = require('../utils/menu');

module.exports = {
    handle: async (bot, msg) => {
        const chatId = msg.chat.id;
        const text = msg.text;

        if (!text || text.startsWith('/')) return;
        const state = userStates[chatId];
        if (!state) return;

        if (state.action === 'AWAITING_SCHEDULE_NAME') {
            const { groupId, dayOfWeek, pairNumber } = state.schedData;
            if (text.toLowerCase() === 'удалить') {
                try {
                    await Schedule.destroy({ where: { groupId, dayOfWeek, pairNumber } });
                    delete userStates[chatId];
                    await bot.sendMessage(chatId, '✅ Пара успешно удалена из расписания!');
                    return await sendDynamicMenu(bot, chatId, '🏠 Главное меню');
                } catch (error) { console.error(error); }
            }
            state.schedData.subjectName = text;
            state.action = 'AWAITING_SCHEDULE_TIME';
            return bot.sendMessage(chatId, '*Шаг 4:* Введите ВРЕМЯ проведения пары (например, `08:30-10:00`):', { parse_mode: 'Markdown', ...cancelKeyboard });
        }

        if (state.action === 'AWAITING_SCHEDULE_TIME') {
            state.schedData.classTime = text;
            state.action = 'AWAITING_SCHEDULE_TEACHER';
            return bot.sendMessage(chatId, '*Шаг 5:* Введите ФИО ПРЕПОДАВАТЕЛЯ:', { parse_mode: 'Markdown', ...cancelKeyboard });
        }

        if (state.action === 'AWAITING_SCHEDULE_TEACHER') {
            try {
                const { groupId, dayOfWeek, pairNumber, subjectName, classTime } = state.schedData;
                const [sched, created] = await Schedule.findOrCreate({
                    where: { groupId, dayOfWeek, pairNumber },
                    defaults: { subjectName, classTime, teacherName: text }
                });
                if (!created) { await sched.update({ subjectName, classTime, teacherName: text }); }
                delete userStates[chatId];
                await bot.sendMessage(chatId, '🎉 Расписание успешно обновлено!');
                await sendDynamicMenu(bot, chatId, '🏠 Главное меню');
            } catch (error) { console.error(error); bot.sendMessage(chatId, '⚠️ Ошибка при сохранении расписания.'); }
        }

        if (state.action === 'AWAITING_GROUP_NAME') {
            try {
                const existGroup = await Group.findOne({ where: { name: text } });
                if (existGroup) return bot.sendMessage(chatId, 'Такая группа уже есть!', cancelKeyboard);
                await Group.create({ name: text, status: 'pending' });
                delete userStates[chatId];
                await bot.sendMessage(chatId, `✅ Заявка на группу "${text}" отправлена!`);
            } catch (error) { console.error(error); }
        }

        if (state.action === 'AWAITING_SUBJECT_NAME') {
            try {
                await Subject.create({ name: text, groupId: state.groupId });
                delete userStates[chatId];
                await bot.sendMessage(chatId, `✅ Предмет *"${text}"* успешно добавлен!`, { parse_mode: 'Markdown' });
                await sendDynamicMenu(bot, chatId, '🏠 Меню');
            } catch (error) { console.error(error); }
        }

        if (state.action === 'AWAITING_TASK_TITLE') {
            state.taskData.title = text;
            state.action = 'AWAITING_TASK_DESC';
            return bot.sendMessage(chatId, '📝 Шаг 3: Введите ОПИСАНИЕ задачи (или напишите "нет"):', cancelKeyboard);
        }

        if (state.action === 'AWAITING_TASK_DESC') {
            state.taskData.description = text.toLowerCase() === 'нет' ? null : text;
            state.action = 'AWAITING_TASK_DEADLINE';
            return bot.sendMessage(chatId, '📅 Шаг 4: Введите ДЕДЛАЙН в формате ГГГГ-ММ-ДД:', cancelKeyboard);
        }

        if (state.action === 'AWAITING_TASK_DEADLINE') {
            const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
            if (!dateRegex.test(text)) { return bot.sendMessage(chatId, '❌ Неверный формат! Формат: ГГГГ-ММ-ДД', cancelKeyboard); }
            try {
                const user = await User.findByPk(chatId);
                
                if (state.taskData.isPersonal) {
                    await Task.create({
                        title: state.taskData.title,
                        description: state.taskData.description,
                        deadline: text,
                        groupId: null, 
                        userId: chatId,
                        subjectId: state.taskData.subjectId
                    });
                    delete userStates[chatId];
                    await bot.sendMessage(chatId, '🎉 Ваша личная задача успешно добавлена!');
                    await sendDynamicMenu(bot, chatId, '🏠 Меню');
                } else {
                    if (user.groupRole === 'curator') {
                        await Task.create({
                            title: state.taskData.title,
                            description: state.taskData.description,
                            deadline: text,
                            groupId: user.groupId,
                            userId: chatId,
                            subjectId: state.taskData.subjectId
                        });
                        delete userStates[chatId];
                        await bot.sendMessage(chatId, '🎉 Задача успешно добавлена всей группе!');
                        await sendDynamicMenu(bot, chatId, '🏠 Меню');
                    } else {
                        const requestId = Date.now().toString();
                        taskRequests[requestId] = {
                            title: state.taskData.title,
                            description: state.taskData.description,
                            deadline: text,
                            groupId: user.groupId,
                            userId: chatId,
                            subjectId: state.taskData.subjectId
                        };

                        const curators = await User.findAll({ where: { groupId: user.groupId, groupRole: 'curator' } });
                        
                        if (curators.length === 0) {
                            await bot.sendMessage(chatId, '⚠️ В вашей группе пока нет кураторов для утверждения общих задач. Задача сохранена как личная!');
                            await Task.create({ ...taskRequests[requestId], groupId: null });
                            delete userStates[chatId];
                            await sendDynamicMenu(bot, chatId, '🏠 Меню');
                            return;
                        }

                        for (const curator of curators) {
                            try {
                                await bot.sendMessage(curator.id, `🔔 *Запрос от студента на общую задачу (ID: ${chatId}):*\n\n📌 *${state.taskData.title}*\n📅 Дедлайн: ${text}\n📝 Описание: ${state.taskData.description || 'Нет'}`, {
                                    parse_mode: 'Markdown',
                                    ...getCuratorTaskApproveKeyboard(requestId)
                                });
                            } catch (e) {}
                        }

                        delete userStates[chatId];
                        await bot.sendMessage(chatId, '⏳ Запрос на добавление задачи отправлен вашему куратору на одобрение.');
                        await sendDynamicMenu(bot, chatId, '🏠 Меню');
                    }
                }
            } catch (error) { console.error(error); bot.sendMessage(chatId, '⚠️ Ошибка сохранения задачи.'); }
        }

        if (state.action === 'AWAITING_CURATOR_ID') {
            const targetId = parseInt(text);
            if (isNaN(targetId)) return bot.sendMessage(chatId, '❌ ID должен быть числом!', cancelKeyboard);
            state.action = 'AWAITING_CURATOR_GROUP';
            state.targetUserId = targetId;
            return bot.sendMessage(chatId, `ID принят. Теперь введите точное НАЗВАНИЕ активной группы:`, cancelKeyboard);
        }

        if (state.action === 'AWAITING_CURATOR_GROUP') {
            try {
                const group = await Group.findOne({ where: { name: text, status: 'active' } });
                if (!group) return bot.sendMessage(chatId, '❌ Группа не найдена. Введите имя еще раз:', cancelKeyboard);
                await User.update({ groupId: group.id, groupRole: 'curator' }, { where: { id: state.targetUserId } });
                delete userStates[chatId];
                await bot.sendMessage(chatId, `👑 Пользователь ${state.targetUserId} теперь куратор группы ${group.name}!`);
            } catch (error) { console.error(error); }
        }

        if (state.action === 'AWAITING_BROADCAST_TEXT') {
            try {
                const students = await User.findAll({ where: { groupId: state.groupId } });
                let count = 0;
                for (const student of students) {
                    try { await bot.sendMessage(student.id, `📢 *Объявление от Куратора:*\n\n${text}`, { parse_mode: 'Markdown' }); count++; } catch (e) {}
                }
                delete userStates[chatId];
                await bot.sendMessage(chatId, `✅ Доставлено ${count} пользователям.`);
                await sendDynamicMenu(bot, chatId, '🏠 Меню');
            } catch (error) { console.error(error); }
        }
    }
};