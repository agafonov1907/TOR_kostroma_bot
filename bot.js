// bot.js
require('dotenv').config();
const fs = require('fs').promises;
const path = require('path');
const { Bot, Keyboard } = require('@maxhub/max-bot-api');

// === КОНФИГУРАЦИЯ КАТЕГОРИЙ ===
const CATEGORIES = {
  vet: {
    name: 'Ветеринария',
    telegram: 'https://t.me/vet_chat',
    yandexDisk: 'https://disk.yandex.ru/d/your_vet_link',
    status: 'green', // 'green' или 'red'
  },
  ads: {
    name: 'Торговля',
    telegram: 'https://t.me/ads_chat',
    yandexDisk: 'https://disk.yandex.ru/d/your_ads_link',
    status: 'red',
  },
  // Добавляйте новые категории здесь
};

// === ФАЙЛЫ ДАННЫХ ===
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

function getEmojiByStatus(status) {
  return status === 'green' ? '🟢' : '🔴';
}

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

async function incrementStats() {
  const stats = await readJSONFile(STATS_FILE, { total: 0 });
  stats.total += 1;
  await writeJSONFile(STATS_FILE, stats);
  return stats.total;
}

async function saveUserHistory(userId, categoryKey) {
  const history = await readJSONFile(HISTORY_FILE, {});
  if (!history[userId]) history[userId] = [];
  history[userId].push({
    timestamp: new Date().toISOString(),
    category: CATEGORIES[categoryKey]?.name || 'unknown',
  });
  await writeJSONFile(HISTORY_FILE, history);
}

// === КЛАВИАТУРЫ ===
const buildMainMenu = () => Keyboard.inlineKeyboard(
  Object.entries(CATEGORIES).map(([key, cat]) => [
    Keyboard.button.callback(
      `${getEmojiByStatus(cat.status)} ${cat.name}`,
      JSON.stringify({ type: 'select_category', key })
    )
  ])
);

const buildResultKeyboard = () => Keyboard.inlineKeyboard([
  [Keyboard.button.callback('◀️ Все категории', JSON.stringify({ type: 'main_menu' }))],
  [Keyboard.button.callback('⏹️ Завершить общение', JSON.stringify({ type: 'stop' }))],
]);

const buildStopKeyboard = () => Keyboard.inlineKeyboard([
  [Keyboard.button.callback('🔄 Начать заново', 'restart')],
]);

// === ТЕКСТЫ ===
const getWelcomeText = (name = 'коллега') => `Здравствуйте! 👋

Я — бот поддержки **Депцифры** по типовым отраслевым решениям (ТОР) Костромской области 🏛️

Моя задача — помочь вам найти актуальные ресурсы и документы для успешной реализации ТОР в нашем регионе 📄✅

Выберите интересующую вас категорию ниже 👇`;

function getResultText(cat) {
  const emoji = getEmojiByStatus(cat.status);
  const now = new Date().toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return `${emoji} **${cat.name}**

💬 Telegram-чат: ${cat.telegram}  
📁 Яндекс.Диск: ${cat.yandexDisk}

📅 **Данные актуальны на:** ${now}

🔄 Выберите другую категорию или завершите общение:`;
}

// === ИНИЦИАЛИЗАЦИЯ БОТА ===
const bot = new Bot(process.env.BOT_TOKEN);

// === СОБЫТИЯ ===

// Нажали "Начать"
bot.on('bot_started', async (ctx) => {
  await incrementStats();
  const name = ctx.user?.first_name || 'коллега';
  log(`User ${ctx.user?.user_id} (${name}) started via 'bot_started'`);
  return ctx.reply(getWelcomeText(name), {
    format: 'markdown',
    attachments: [buildMainMenu()]
  });
});

// Команда /start
bot.command('start', async (ctx) => {
  await incrementStats();
  const name = ctx.user?.first_name || 'коллега';
  log(`User ${ctx.user?.user_id} (${name}) used /start`);
  return ctx.reply('🔄 Вы перезапустили бота.\n\n' + getWelcomeText(name), {
    format: 'markdown',
    attachments: [buildMainMenu()]
  });
});

// Команда /stop
bot.command('stop', async (ctx) => {
  await ctx.reply('Благодарим за обращение! 👋\nЧтобы начать заново — нажмите кнопку ниже или отправьте /start.', {
    attachments: [buildStopKeyboard()]
  });
});

// Обработка кнопок
bot.on('message_callback', async (ctx) => {
  const raw = ctx.callback?.payload;
  if (!raw) return ctx.reply('⚠️ Payload отсутствует.');

  let payload;
  try {
    payload = typeof raw === 'string' && raw.startsWith('{') ? JSON.parse(raw) : { type: raw };
  } catch {
    return ctx.reply('⚠️ Неверный формат команды.');
  }

  if (payload.type === 'select_category') {
    const cat = CATEGORIES[payload.key];
    if (!cat) return ctx.reply('❌ Категория не найдена.');

    await saveUserHistory(ctx.user?.user_id, payload.key);
    return ctx.reply(getResultText(cat), {
      format: 'markdown',
      attachments: [buildResultKeyboard()]
    });
  }

  if (payload.type === 'main_menu') {
    return ctx.reply('📋 **Главное меню** — выберите категорию:', {
      format: 'markdown',
      attachments: [buildMainMenu()]
    });
  }

  if (payload.type === 'stop') {
    return ctx.reply('Благодарим за обращение! 👋\nЧтобы начать заново — нажмите кнопку ниже или отправьте /start.', {
      attachments: [buildStopKeyboard()]
    });
  }

  if (payload.type === 'restart') {
    await incrementStats();
    return ctx.reply(getWelcomeText(ctx.user?.first_name || 'коллега'), {
      format: 'markdown',
      attachments: [buildMainMenu()]
    });
  }

  return ctx.reply('❓ Неизвестное действие.');
});

// Произвольные сообщения — дружелюбный ответ
bot.on('message_created', async (ctx) => {
  const text = (ctx.message?.body?.text || '').trim().toLowerCase();
  if (text === '/start' || text === '/stop') return; // уже обработано командами

  const replyText = `💬 Извините, я не обрабатываю произвольные сообщения.

Я — бот-помощник Депцифры Костромской области и работаю **только через кнопки и команды**.

Чтобы продолжить, пожалуйста:
- Нажмите на одну из кнопок категорий
- Или используйте команды:
  • \`/start\` — начать заново  
  • \`/stop\` — завершить общение

Спасибо за понимание! 🙏`;

  return ctx.reply(replyText, {
    format: 'markdown',
    attachments: [buildMainMenu()]
  });
});

// === ЗАПУСК ===
log('✅ Бот запускается...');
bot.start().catch(err => console.error('[FATAL]', err));