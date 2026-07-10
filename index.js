require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const { Op, DataTypes } = require('sequelize');

const sequelize = require('./src/db');
const User = require('./src/models/User');
const Group = require('./src/models/Group');
const Task = require('./src/models/Task');
const Subject = require('./src/models/Subject');

const { generateDeadlineCard } = require('./src/imageGenerator');

const Schedule = sequelize.define('Schedule', {
    groupId: { type: DataTypes.INTEGER, allowNull: false },
    dayOfWeek: { type: DataTypes.INTEGER, allowNull: false }, 
    pairNumber: { type: DataTypes.INTEGER, allowNull: false }, 
    subjectName: { type: DataTypes.STRING, allowNull: false },
    classTime: { type: DataTypes.STRING, allowNull: true },    
    teacherName: { type: DataTypes.STRING, allowNull: true }   
});

const UserSetting = sequelize.define('UserSetting', {
    userId: { type: DataTypes.BIGINT, primaryKey: true },
    remindDays: { type: DataTypes.INTEGER, defaultValue: 1 } 
});

const { 
    getGroupMenu, 
    cancelKeyboard, 
    getAdminGroupManageKeyboard, 
    getAdminMenuKeyboard, 
    getSubjectSelectKeyboard, 
    getTaskFilterKeyboard, 
    getTaskTypeKeyboard, 
    getSubjectDeleteKeyboard, 
    getCuratorTaskApproveKeyboard,
    getScheduleMenu,
    getCuratorScheduleDays,
    getPairNumbersKeyboard,
    getSettingsKeyboard
} = require('./src/keyboards');
const initCron = require('./src/cron');

const token = process.env.TELEGRAM_TOKEN;
const adminId = parseInt(process.env.ADMIN_ID);
const bot = new TelegramBot(token, { polling: true });

const userStates = {};
const taskRequests = {}; 

const daysMap = { 1: 'Понедельник', 2: 'Вторник', 3: 'Среда', 4: 'Четверг', 5: 'Пятница', 6: 'Суббота', 7: 'Воскресенье' };
const pairEmojis = { 1: '1️⃣', 2: '2️⃣', 3: '3️⃣', 4: '4️⃣', 5: '5️⃣', 6: '6️⃣' };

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

sequelize.sync({ alter: true })
    .then(() => {
        console.log('📦 База данных успешно синхронизирована!');
        initCron(bot);
        console.log('⏰ Планировщик запущен!');
    })
    .catch(err => console.error('❌ Ошибка синхронизации БД:', err));

console.log('🤖 Бот успешно запущен и готов к работе!');

bot.onText(/\/start/, async (msg) => {
    const chatId = msg.chat.id;
    const username = msg.from.username || 'Без юзернейма';

    try {
        let user = await User.findByPk(chatId);
        if (!user) { user = await User.create({ id: chatId, username: username, role: chatId === adminId ? 'admin' : 'user' }); }
        if (user.groupId) { return await sendDynamicMenu(bot, chatId, '🏠 Главное меню группы'); }
        await bot.sendMessage(chatId, `Привет! Выбери свою группу или создай новую:`, await getGroupMenu());
    } catch (error) { console.error(error); }
});

bot.onText(/\/admin/, async (msg) => {
    const chatId = msg.chat.id;
    if (chatId !== adminId) return bot.sendMessage(chatId, '🛑 У вас нет прав.');
    try {
        await bot.sendMessage(chatId, '⚙️ *Панель Администратора:*', { parse_mode: 'Markdown', ...getAdminMenuKeyboard() });
    } catch (error) { console.error(error); }
});

bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const messageId = query.message.message_id;
    const data = query.data;

    bot.answerCallbackQuery(query.id);

    if (data === 'cancel_action' || data === 'back_to_menu') {
        delete userStates[chatId];
        await bot.deleteMessage(chatId, messageId).catch(() => {});
        const user = await User.findByPk(chatId);
        if (user && user.groupId) { return await sendDynamicMenu(bot, chatId, '🏠 Главное меню группы'); }
        return bot.sendMessage(chatId, 'Выбери группу:', await getGroupMenu());
    }

    if (data === 'open_settings') {
        try {
            const [settings] = await UserSetting.findOrCreate({
                where: { userId: chatId },
                defaults: { remindDays: 1 }
            });
            
            let statusText = settings.remindDays === 0 
                ? '🛑 Сейчас уведомления полностью *выключены*.' 
                : `🔔 Бот присылает напоминания за *${settings.remindDays} дн.* до дедлайна.`;

            await bot.editMessageText(`⚙️ *Настройки уведомлений*\n\n${statusText}\n\nВыберите желаемый интервал напоминаний:`, {
                chat_id: chatId,
                message_id: messageId,
                parse_mode: 'Markdown',
                ...getSettingsKeyboard(settings.remindDays)
            });
        } catch (error) { console.error(error); }
    }

    if (data.startsWith('set_remind_')) {
        const days = parseInt(data.split('_')[2]);
        try {
            await UserSetting.update({ remindDays: days }, { where: { userId: chatId } });
            
            let statusText = days === 0 
                ? '🛑 Сейчас уведомления полностью *выключены*.' 
                : `🔔 Бот присылает напоминания за *${days} дн.* до дедлайна.`;

            await bot.editMessageText(`⚙️ *Настройки уведомлений*\n\n${statusText}\n\nПоменяли! Выберите желаемый интервал напоминаний:`, {
                chat_id: chatId,
                message_id: messageId,
                parse_mode: 'Markdown',
                ...getSettingsKeyboard(days)
            });
        } catch (error) { console.error(error); }
    }

    if (data === 'add_new_group') {
        userStates[chatId] = { action: 'AWAITING_GROUP_NAME' };
        return bot.sendMessage(chatId, 'Введите название новой группы (например, ИП-11):', cancelKeyboard);
    }

    if (data.startsWith('select_group_')) {
        const groupId = data.split('_')[2];
        try {
            await User.update({ groupId: groupId, groupRole: 'student' }, { where: { id: chatId } });
            await bot.editMessageText(`🎉 Вы успешно вошли в группу!`, { chat_id: chatId, message_id: messageId });
            await sendDynamicMenu(bot, chatId, 'Добро пожаловать в рабочее пространство');
        } catch (error) { console.error(error); }
    }

    if (data === 'leave_group') {
        try {
            await User.update({ groupId: null, groupRole: null }, { where: { id: chatId } });
            await bot.editMessageText('Вы вышли из группы.', { chat_id: chatId, message_id: messageId });
            return bot.sendMessage(chatId, 'Выбери группу заново:', await getGroupMenu());
        } catch (error) { console.error(error); }
    }

    if (data === 'view_tasks') {
        return bot.sendMessage(chatId, '🔍 Выберите, какие задачи отобразить:', getTaskFilterKeyboard());
    }

    if (data.startsWith('filter_tasks_')) {
        const filterType = data.split('_')[2];
        
        try {
            const user = await User.findByPk(chatId);
            const group = await Group.findByPk(user.groupId);
            const groupName = group ? group.name : 'Личные';
            const showCompleted = (filterType === 'completed');
            
            const tasks = await Task.findAll({ 
                where: { 
                    [Op.or]: [
                        { groupId: user.groupId }, 
                        { userId: chatId, groupId: null }
                    ],
                    isCompleted: showCompleted 
                }, 
                order: [['deadline', 'ASC']] 
            });

            if (tasks.length === 0) { 
                return bot.sendMessage(chatId, '🎉 Задач в этой категории нет!'); 
            }

            if (filterType === 'image') {
                await bot.sendMessage(chatId, '🎨 Генерирую красивую карточку дедлайнов, подождите секунду...');
                const imageBuffer = await generateDeadlineCard(groupName, tasks);
                return await bot.sendPhoto(chatId, imageBuffer, {
                    caption: `📊 Вот актуальный список дедлайнов для группы *${groupName}* на данный момент.`,
                    parse_mode: 'Markdown'
                });
            }

            await bot.sendMessage(chatId, showCompleted ? '✅ *Список выполненных задач:*' : '📋 *Список актуальных задач:*', { parse_mode: 'Markdown' });
            
            for (const task of tasks) {
                const typeLabel = task.groupId ? '👥 Для группы' : '🔒 Личная';
                let taskText = `📌 *${task.title}*\n🏷️ *Тип:* ${typeLabel}\n📅 Дедлайн: ${task.deadline}\n📝 Описание: ${task.description || 'Нет'}`;
                const buttons = !showCompleted ? [[{ text: '✅ Отметить как выполненное', callback_data: `complete_task_${task.id}` }]] : [];
                
                await bot.sendMessage(chatId, taskText, {
                    parse_mode: 'Markdown',
                    reply_markup: JSON.stringify({ inline_keyboard: buttons })
                });
            }
        } catch (error) { 
            console.error(error); 
            bot.sendMessage(chatId, '⚠️ Не удалось сгенерировать или отправить карточку.');
        }
    }

    if (data === 'add_task_start') {
        userStates[chatId] = { action: 'AWAITING_TASK_TYPE', taskData: {} };
        return bot.sendMessage(chatId, '❓ Какой тип задачи вы хотите создать?', getTaskTypeKeyboard());
    }

    if (data.startsWith('task_type_')) {
        userStates[chatId].taskData.isPersonal = (data === 'task_type_personal');
        userStates[chatId].action = 'AWAITING_TASK_SUBJECT';
        const user = await User.findByPk(chatId);
        return bot.sendMessage(chatId, '📚 Шаг 1: Выберите ПРЕДМЕТ из списка ниже:', await getSubjectSelectKeyboard(user.groupId));
    }

    if (data.startsWith('select_sub_for_task_')) {
        const subId = data.split('_')[4];
        userStates[chatId].taskData.subjectId = subId === 'none' ? null : subId;
        userStates[chatId].action = 'AWAITING_TASK_TITLE';
        return bot.sendMessage(chatId, '📝 Шаг 2: Введите НАЗВАНИЕ задачи:', cancelKeyboard);
    }

    if (data === 'view_schedule') {
        return bot.sendMessage(chatId, '📅 Выберите период расписания:', getScheduleMenu());
    }

    if (data === 'schedule_today' || data === 'schedule_tomorrow') {
        try {
            const user = await User.findByPk(chatId);
            if (!user.groupId) return bot.sendMessage(chatId, '🛑 Вы не состоите в группе.');
            
            let dayNum = new Date().getDay(); 
            dayNum = dayNum === 0 ? 7 : dayNum; 
            
            if (data === 'schedule_tomorrow') {
                dayNum = (dayNum % 7) + 1;
            }
            
            const list = await Schedule.findAll({
                where: { groupId: user.groupId, dayOfWeek: dayNum },
                order: [['pairNumber', 'ASC']]
            });
            
            let text = `📅 *Расписание на ${daysMap[dayNum]}:*\n\n`;
            if (list.length === 0) {
                text += '🎉 Пар нет! Можно отдыхать.';
            } else {
                list.forEach(s => {
                    text += `⏱️ \`${s.classTime || '⏳ --:--'}\` | ${pairEmojis[s.pairNumber] || s.pairNumber} пара\n`;
                    text += `📚 *${s.subjectName}*\n`;
                    text += `👤 преп. _${s.teacherName || 'Не указан'}_\n`;
                    text += `───────────────────\n`;
                });
            }
            return bot.sendMessage(chatId, text, { parse_mode: 'Markdown' });
        } catch (error) { console.error(error); }
    }

    if (data === 'schedule_week') {
        try {
            const user = await User.findByPk(chatId);
            if (!user.groupId) return bot.sendMessage(chatId, '🛑 Вы не состоите в группе.');
            
            const list = await Schedule.findAll({
                where: { groupId: user.groupId },
                order: [['dayOfWeek', 'ASC'], ['pairNumber', 'ASC']]
            });
            
            if (list.length === 0) return bot.sendMessage(chatId, '📅 Расписание для вашей группы пока не заполнено.');
            
            let text = `🗓️ *Расписание на неделю:*\n\n`;
            for (let d = 1; d <= 6; d++) {
                const dayClasses = list.filter(s => s.dayOfWeek === d);
                if (dayClasses.length > 0) {
                    text += `🔷 *${daysMap[d].toUpperCase()}*\n`;
                    dayClasses.forEach(s => {
                        text += `  \`${s.classTime || '--:--'}\` | ${s.pairNumber}️⃣ пар. *${s.subjectName}* (_${s.teacherName || '—'}_)\n`;
                    });
                    text += `\n`;
                }
            }
            return bot.sendMessage(chatId, text, { parse_mode: 'Markdown' });
        } catch (error) { console.error(error); }
    }

    if (data === 'curator_schedule_start') {
        const user = await User.findByPk(chatId);
        if (user.groupRole !== 'curator') return bot.sendMessage(chatId, '🛑 Вы не куратор.');
        userStates[chatId] = { action: 'AWAITING_SCHEDULE_DAY', schedData: { groupId: user.groupId } };
        return bot.sendMessage(chatId, '🗓️ *Шаг 1:* Выберите ДЕНЬ недели для изменения:', getCuratorScheduleDays());
    }

    if (data.startsWith('curator_sched_day_')) {
        const day = parseInt(data.split('_')[3]);
        if (!userStates[chatId] || userStates[chatId].action !== 'AWAITING_SCHEDULE_DAY') return;
        userStates[chatId].schedData.dayOfWeek = day;
        userStates[chatId].action = 'AWAITING_SCHEDULE_PAIR';
        return bot.editMessageText('*Шаг 2:* Выберите НОМЕР пары:', { chat_id: chatId, message_id: messageId, parse_mode: 'Markdown', ...getPairNumbersKeyboard() });
    }

    if (data.startsWith('curator_sched_pair_')) {
        const pair = parseInt(data.split('_')[3]);
        if (!userStates[chatId] || userStates[chatId].action !== 'AWAITING_SCHEDULE_PAIR') return;
        userStates[chatId].schedData.pairNumber = pair;
        userStates[chatId].action = 'AWAITING_SCHEDULE_NAME';
        return bot.editMessageText('*Шаг 3:* Введите НАЗВАНИЕ предмета:\n\n💡 _Если хотите ОЧИСТИТЬ эту пару — напишите слово "удалить" (без кавычек)._', { chat_id: chatId, message_id: messageId, parse_mode: 'Markdown', ...cancelKeyboard });
    }

    if (data === 'curator_add_subject') {
        const user = await User.findByPk(chatId);
        if (user.groupRole !== 'curator') return bot.sendMessage(chatId, '🛑 Вы не куратор.');
        userStates[chatId] = { action: 'AWAITING_SUBJECT_NAME', groupId: user.groupId };
        return bot.sendMessage(chatId, '📚 Введите НАЗВАНИЕ нового предмета:', cancelKeyboard);
    }

    if (data === 'curator_delete_subject_start') {
        const user = await User.findByPk(chatId);
        if (user.groupRole !== 'curator') return bot.sendMessage(chatId, '🛑 Вы не куратор.');
        return bot.sendMessage(chatId, '📚 Выберите предмет для УДАЛЕНИЯ:', await getSubjectDeleteKeyboard(user.groupId));
    }

    if (data.startsWith('curator_del_sub_')) {
        const subId = data.split('_')[3];
        try {
            const subject = await Subject.findByPk(subId);
            if (subject) {
                const subName = subject.name;
                await subject.destroy();
                await bot.editMessageText(`❌ Предмет *"${subName}"* успешно удален куратором!`, { chat_id: chatId, message_id: messageId, parse_mode: 'Markdown' });
            }
        } catch (error) { console.error(error); }
    }

    if (data === 'admin_view_pending_groups') {
        try {
            const pendingGroups = await Group.findAll({ where: { status: 'pending' } });
            if (pendingGroups.length === 0) return bot.sendMessage(chatId, '🎉 Нет групп, ожидающих модерации.');
            await bot.sendMessage(chatId, '📋 Список групп на модерацию:');
            for (const group of pendingGroups) {
                await bot.sendMessage(chatId, `Группа: *${group.name}*`, { parse_mode: 'Markdown', ...getAdminGroupManageKeyboard(group.id) });
            }
        } catch (error) { console.error(error); }
    }

    if (data === 'admin_give_curator') {
        userStates[chatId] = { action: 'AWAITING_CURATOR_ID' };
        return bot.sendMessage(chatId, '👤 Введите Telegram ID пользователя:', cancelKeyboard);
    }

    if (data === 'curator_broadcast') {
        const user = await User.findByPk(chatId);
        if (user.groupRole !== 'curator') return bot.sendMessage(chatId, '🛑 Вы не куратор.');
        userStates[chatId] = { action: 'AWAITING_BROADCAST_TEXT', groupId: user.groupId };
        return bot.sendMessage(chatId, '📝 Введите текст объявления:', cancelKeyboard);
    }

    if (data.startsWith('curator_approve_t_')) {
        const requestId = data.split('_')[3];
        const taskData = taskRequests[requestId];
        if (!taskData) return bot.sendMessage(chatId, '❌ Срок действия заявки истек или она уже обработана.');
        try {
            await Task.create(taskData);
            delete taskRequests[requestId];
            await bot.editMessageText(`✅ Задача *"${taskData.title}"* успешно одобрена и добавлена для всей группы!`, { chat_id: chatId, message_id: messageId, parse_mode: 'Markdown' });
        } catch (error) { console.error(error); }
    }

    if (data.startsWith('curator_reject_t_')) {
        const requestId = data.split('_')[3];
        const taskData = taskRequests[requestId];
        if (taskData) {
            delete taskRequests[requestId];
            await bot.editMessageText(`❌ Заявка на задачу *"${taskData.title}"* отклонена.`, { chat_id: chatId, message_id: messageId, parse_mode: 'Markdown' });
        }
    }

    if (data.startsWith('complete_task_')) {
        const taskId = data.split('_')[2];
        try {
            const task = await Task.findByPk(taskId);
            if (task) {
                const title = task.title;
                await task.update({ isCompleted: true });
                await bot.editMessageText(`✅ Задача *"${title}"* перенесена в архив выполненных!`, { chat_id: chatId, message_id: messageId, parse_mode: 'Markdown' });
            }
        } catch (error) { console.error(error); }
    }

    if (data.startsWith('admin_approve_g_')) {
        const groupId = data.split('_')[3];
        try {
            const group = await Group.findByPk(groupId);
            if (group) { await group.update({ status: 'active' }); await bot.editMessageText(`✅ Группа *${group.name}* успешно одобрена!`, { chat_id: chatId, message_id: messageId, parse_mode: 'Markdown' }); }
        } catch (error) { console.error(error); }
    }

    if (data.startsWith('admin_reject_g_')) {
        const groupId = data.split('_')[3];
        try { const group = await Group.findByPk(groupId); if (group) { await group.destroy(); await bot.editMessageText(`❌ Заявка отклонена.`, { chat_id: chatId, message_id: messageId, parse_mode: 'Markdown' }); } } catch (error) { console.error(error); }
    }
});

bot.on('message', async (msg) => {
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
            await bot.sendMessage(chatId, '🎉 Расписание успешно обновлено и отформатировано!');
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
});