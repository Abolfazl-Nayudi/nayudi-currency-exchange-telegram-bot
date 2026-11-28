const test = require('node:test');
const assert = require('node:assert');
process.env.BOT_TOKEN = 'x';
process.env.BOT_USERNAME = 'MyCurrencyBot';
process.env.MAX_REPLIES_PER_MIN = '3';

const sent = [];
global.fetch = async (url, opts) => {
  const u = String(url);
  if (u.includes('api.telegram.org')) {
    sent.push({ method: u.split('/').pop(), ...JSON.parse(opts.body) });
    return { ok: true, status: 200, json: async () => ({ ok: true, result: {} }) };
  }
  if (u.includes('tgju')) return { ok: true, status: 200, json: async () => ({ current: { price_dollar_rl: { p: '1,050,000' } } }) };
  if (u.includes('er-api')) return { ok: true, status: 200, json: async () => ({ result: 'success', rates: { AMD: 400 } }) };
  throw new Error('unexpected ' + u);
};
const { handleUpdate } = require('../lib/bot');

let mid = 0;
const msg = (text, extra = {}) => handleUpdate({ message: { message_id: ++mid, from: { id: 1, language_code: 'fa' }, chat: { id: extra.chat || 10, type: extra.type || 'private' }, text } });
const last = () => sent.at(-1);

test('dram in -> dollars and toman out, as a reply, in Persian', async () => {
  await msg('2 هزار درام');
  assert.strictEqual(last().method, 'sendMessage');
  assert.strictEqual(last().reply_parameters.message_id, mid);
  assert.match(last().text, /۲٬۰۰۰ درام/);
  assert.match(last().text, /۵٫۰۰ دلار/); // 2000 / 400
  assert.match(last().text, /۵۲۵٬۰۰۰ تومان/); // 5 * 105000
});

test('toman in -> dollar and dram out; 2 million written three ways gives the same answer', async () => {
  const texts = [];
  for (const s of ['2 میلیون تومان', '2 میلیون تومن', '2000000 تومن']) { await msg(s); texts.push(last().text.split('\n').slice(1, 3).join('|')); }
  assert.strictEqual(new Set(texts).size, 1);
  assert.match(texts[0], /۱۹٫۰۵ دلار/);
  assert.match(texts[0], /۷٬۶۱۹ درام/);
});

test('dollar in -> toman and dram out, English text gets an English reply', async () => {
  await msg('250 dollars', { chat: 11 });
  assert.match(last().text, /26,250,000 toman/);
  assert.match(last().text, /100,000 AMD/);
});

test('works in groups; ignores plain chat and other bots', async () => {
  const n = sent.length;
  await msg('سلام بچه‌ها', { chat: -100, type: 'supergroup' });
  await handleUpdate({ message: { message_id: 1, from: { id: 2, is_bot: true }, chat: { id: -100, type: 'supergroup' }, text: '5 دلار' } });
  assert.strictEqual(sent.length, n);
  await msg('این 5 دلار شد', { chat: -100, type: 'supergroup' });
  assert.strictEqual(sent.length, n + 1);
});

test('commands: /start, /rates, and /cmd@OtherBot is ignored', async () => {
  await msg('/start');
  assert.match(last().text, /ربات تبدیل ارز/);
  assert.match(last().text, /Currency converter/);
  await msg('/rates');
  assert.match(last().text, /۱۰۵٬۰۰۰ تومان/);
  const n = sent.length;
  await msg('/rates@SomeOtherBot', { type: 'supergroup', chat: -5 });
  assert.strictEqual(sent.length, n);
  await msg('/rates@MyCurrencyBot', { type: 'supergroup', chat: -5 });
  assert.strictEqual(sent.length, n + 1);
});

test('flood control: only a few automatic replies per chat per minute', async () => {
  const n = sent.length;
  for (let i = 0; i < 8; i++) await msg(`${i + 1} دلار`, { chat: -777, type: 'supergroup' });
  assert.strictEqual(sent.length - n, 3);
});
