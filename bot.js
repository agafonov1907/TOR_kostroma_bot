// bot.js
require('dotenv').config();
const fs = require('fs').promises;
const path = require('path');
const { Bot, Keyboard } = require('@maxhub/max-bot-api');

// === КОНФИГУРАЦИЯ ===
const CATEGORIES = {
  vet: {
    name: '🐾 Ветеринария',
    telegram: 'https://t.me/+ylQMvbeWkzA2NDM6',
    yandexDisk: 'https://disk.yandex.ru/d/2l1tiXcFuEIaTQ',
  },
  ads: {
    name: '📢 Торговля',
    telegram: 'https://t.me/+ylQMvbeWkzA2NDM6',
    yandexDisk: 'https://disk.yandex.ru/d/EE81M361zIzfkg',
  },
};

const STATS_FILE = path.join(__dirname, 'stats.json');
const HISTORY_FILE = path.join(__dirname, 'history.json');

// === ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ===
async function readJSONFile(file, defaultValue = {}) {
  try {
    const content = await fs.readFile(file, 'utf8');
    return JSON.parse(content);
  } catch (e) {
    return defaultValue;
  }
}

async function writeJSONFile(file, data) {
  await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf8');
}

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

// Счётчик запросов
async function incrementStats() {
  const stats = await readJSONFile(STATS_FILE, { total: 0 });
  stats.total += 1;
  await writeJSONFile(STATS_FILE, stats);
  return stats.total;
}

// История выборов пользователя
async function saveUserHistory(userId, categoryKey) {
  const history = await readJSONFile(HISTORY_FILE, {});
  if (!history[userId]) history[userId] = [];
  history[userId].push({
    timestamp: new Date().toISOString(),
    category: CATEGORIES[categoryKey]?.name || 'unknown',
  });
  await writeJSONFile(HISTORY_FILE, history);
}

// === КЛАВИАТУРА ===
const buildMainMenu = () => Keyboard.inlineKeyboard(
  Object.entries(CATEGORIES).map(([key, cat]) => [
    Keyboard.button.callback(cat.name, JSON.stringify({ type: 'select_category', key }))
  ])
);

const buildBackToMenuButton = () => Keyboard.inlineKeyboard([
  [Keyboard.button.callback('◀️ Все категории', JSON.stringify({ type: 'main_menu' }))]
]);

// === ПРИВЕТСТВЕННОЕ СООБЩЕНИЕ ===
const getWelcomeText = (name = 'коллега') => `Здравствуйте! 👋

Я — бот поддержки **Депцифры** по типовым отраслевым решениям (ТОР) Костромской области 🏛️

Моя задача — помочь вам найти актуальные ресурсы и документы для успешной реализации ТОР в нашем регионе 📄✅

Выберите интересующую вас категорию ниже 👇`;

// === ФУНКЦИЯ ФОРМИРОВАНИЯ ТЕКСТА РЕЗУЛЬТАТА ===
function getResultText(cat) {
  const now = new Date().toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return `✅ **${cat.name}**

💬 Telegram-чат: ${cat.telegram}  
📁 Яндекс.Диск: ${cat.yandexDisk}

📅 **Данные актуальны на:** ${now}

🔄 Выберите другую категорию или вернитесь в главное меню:`;
}

// === ИНИЦИАЛИЗАЦИЯ БОТА ===
const bot = new Bot(process.env.BOT_TOKEN);

// Событие "бот запущен" — срабатывает при нажатии кнопки "Начать"
bot.on('bot_started', async (ctx) => {
  await incrementStats();
  const name = ctx.user?.first_name || 'коллега';
  log(`User ${ctx.user?.user_id} (${name}) started bot via 'bot_started'`);
  return ctx.reply(getWelcomeText(name), {
    format: 'markdown',
    attachments: [buildMainMenu()]
  });
});

// Обработка нажатий на кнопки
bot.on('message_callback', async (ctx) => {
  const raw = ctx.callback?.payload;
  if (!raw) return ctx.reply('⚠️ Payload отсутствует.');

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return ctx.reply('⚠️ Неверный формат команды.');
  }

  if (payload.type === 'select_category') {
    const cat = CATEGORIES[payload.key];
    if (!cat) return ctx.reply('❌ Категория не найдена.');

    await saveUserHistory(ctx.user?.user_id, payload.key);

    const text = getResultText(cat);

    return ctx.reply(text, {
      format: 'markdown',
      attachments: [buildBackToMenuButton()]
    });
  }

  if (payload.type === 'main_menu') {
    return ctx.reply('📋 **Главное меню** — выберите категорию:', {
      format: 'markdown',
      attachments: [buildMainMenu()]
    });
  }

  return ctx.reply('❓ Неизвестное действие.');
});

// Обработчик любого сообщения (для повторного вызова меню)
bot.on('message_created', async (ctx) => {
  await incrementStats();
  const name = ctx.user?.first_name || 'коллега';
  log(`User ${ctx.user?.user_id} (${name}) sent: ${ctx.message?.body?.text}`);
  return ctx.reply(getWelcomeText(name), {
    format: 'markdown',
    attachments: [buildMainMenu()]
  });
});

// === ЗАПУСК ===
log('✅ Бот запускается...');
bot.start().catch(err => console.error('[FATAL]', err));