// Update handler: commands (/start /help /rates) and automatic conversion of amounts found in any message,
// in private chats and in groups.
const { parseAmounts, hasPersian } = require('./parse');
const { getRates, convert } = require('./rates');
const fmt = require('./format');
const { tg, reply } = require('./telegram');

// --- flood control: at most MAX_PER_MIN automatic replies per chat per minute (groups can be chatty) ---
const MAX_PER_MIN = Number(process.env.MAX_REPLIES_PER_MIN || 15);
const buckets = new Map();
function allowed(chatId, now = Date.now()) {
  const b = (buckets.get(chatId) || []).filter((t) => now - t < 60000);
  if (b.length >= MAX_PER_MIN) { buckets.set(chatId, b); return false; }
  b.push(now);
  buckets.set(chatId, b);
  if (buckets.size > 5000) buckets.clear();
  return true;
}

let myUsername = (process.env.BOT_USERNAME || '').replace(/^@/, '').toLowerCase();
async function username() {
  if (!myUsername) {
    try { myUsername = ((await tg('getMe')).username || '').toLowerCase(); } catch (e) { /* ignore: treat all /cmd@x as ours */ }
  }
  return myUsername;
}

// "/rates@MyBot arg" -> { cmd: 'rates', target: 'mybot' }
function parseCommand(text) {
  const m = /^\/([a-z_]+)(?:@([a-z0-9_]+))?(?:\s|$)/i.exec(text.trim());
  return m ? { cmd: m[1].toLowerCase(), target: (m[2] || '').toLowerCase() } : null;
}

async function handleUpdate(update) {
  const msg = update.message;
  if (!msg || !msg.from || msg.from.is_bot) return;
  const text = msg.text || msg.caption;
  if (!text) return;
  const chatId = msg.chat.id;
  const isPrivate = msg.chat.type === 'private';
  const uiLang = (msg.from.language_code || '').startsWith('fa') ? 'fa' : 'en';

  const c = parseCommand(text);
  if (c) {
    if (c.target && c.target !== (await username())) return; // meant for another bot in the group
    if (c.cmd === 'start' || c.cmd === 'help') return reply(chatId, msg.message_id, fmt.HELP_BOTH);
    if (c.cmd === 'rates') {
      try { return await reply(chatId, msg.message_id, fmt.ratesMessage(await getRates(), uiLang)); }
      catch (e) { console.error('rates failed:', e.message); return reply(chatId, msg.message_id, fmt.ERROR[uiLang]); }
    }
    return; // unknown command: stay quiet (it may be for another bot)
  }

  const items = parseAmounts(text);
  if (!items.length) return;
  if (!allowed(chatId)) return;
  const lang = hasPersian(text) ? 'fa' : 'en';
  try {
    const r = await getRates();
    const values = items.map((it) => convert(it.amount, it.cur, r));
    await reply(chatId, msg.message_id, fmt.conversion(items, values, r, lang));
  } catch (e) {
    console.error('conversion failed:', e.message);
    if (isPrivate) await reply(chatId, msg.message_id, fmt.ERROR[lang]).catch(() => {});
  }
}

module.exports = { handleUpdate, parseCommand, allowed };
