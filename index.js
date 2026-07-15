require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const sequelize = require('./src/db');
const initCron = require('./src/cron');

// Подключаем модульные обработчики
const commandHandler = require('./src/handlers/commands');
const callbackHandler = require('./src/handlers/callbacks');
const messageHandler = require('./src/handlers/messages');

const token = process.env.TELEGRAM_TOKEN;
const bot = new TelegramBot(token, { polling: true });

// Синхронизация БД и старт планировщика уведомлений
sequelize.sync({ alter: true })
    .then(() => {
        console.log('📦 База данных успешно синхронизирована!');
        initCron(bot);
        console.log('⏰ Планировщик запущен!');
    })
    .catch(err => console.error('❌ Ошибка синхронизации БД:', err));

console.log('🤖 Бот успешно запущен и готов к работе!');

// Маршрутизация событий
bot.onText(/\/start/, (msg) => commandHandler.handleStart(bot, msg));
bot.onText(/\/admin/, (msg) => commandHandler.handleAdmin(bot, msg));
bot.on('callback_query', (query) => callbackHandler.handle(bot, query));
bot.on('message', (msg) => messageHandler.handle(bot, msg));