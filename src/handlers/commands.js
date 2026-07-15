const User = require('../models/User');
const { getGroupMenu, getAdminMenuKeyboard } = require('../keyboards');
const { sendDynamicMenu } = require('../utils/menu');
const adminId = parseInt(process.env.ADMIN_ID);

module.exports = {
    handleStart: async (bot, msg) => {
        const chatId = msg.chat.id;
        const username = msg.from.username || 'Без юзернейма';

        try {
            let user = await User.findByPk(chatId);
            if (!user) { 
                user = await User.create({ id: chatId, username: username, role: chatId === adminId ? 'admin' : 'user' }); 
            }
            if (user.groupId) { 
                return await sendDynamicMenu(bot, chatId, '🏠 Главное меню группы'); 
            }
            await bot.sendMessage(chatId, `Привет! Выбери свою группу или создай новую:`, await getGroupMenu());
        } catch (error) { 
            console.error(error); 
        }
    },

    handleAdmin: async (bot, msg) => {
        const chatId = msg.chat.id;
        if (chatId !== adminId) return bot.sendMessage(chatId, '🛑 У вас нет прав.');
        try {
            await bot.sendMessage(chatId, '⚙️ *Панель Администратора:*', { parse_mode: 'Markdown', ...getAdminMenuKeyboard() });
        } catch (error) { 
            console.error(error); 
        }
    }
};