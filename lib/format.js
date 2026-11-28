// Message text. Persian replies use Persian digits; English replies use plain digits.
const FA = '۰۱۲۳۴۵۶۷۸۹';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const NAMES = {
  fa: { USD: 'دلار', IRT: 'تومان', AMD: 'درام' },
  en: { USD: 'USD', IRT: 'toman', AMD: 'AMD' },
};
const FLAG = { USD: '🇺🇸', IRT: '🇮🇷', AMD: '🇦🇲' };

function digits(str, lang) {
  return lang === 'fa' ? str.replace(/\d/g, (d) => FA[d]).replace(/,/g, '٬').replace(/\./g, '٫') : str;
}
// decimals: dollars always 2 (4 for tiny), dram/toman none for big numbers, a little precision for small ones
function number(n, cur, lang) {
  const a = Math.abs(n);
  let d;
  if (cur === 'USD') d = a < 0.01 ? 4 : 2;
  else d = a >= 100 ? 0 : a >= 1 ? 1 : 2;
  const s = n.toLocaleString('en-US', { minimumFractionDigits: d === 0 ? 0 : cur === 'USD' ? d : 0, maximumFractionDigits: d });
  return digits(s, lang);
}
const money = (n, cur, lang) => `${number(n, cur, lang)} ${NAMES[lang][cur]}`;
// the amount the user typed: no forced decimals (250 -> "250", 2.5 -> "2.5")
const typed = (n, cur, lang) => `${digits(Number.isInteger(n) ? n.toLocaleString('en-US') : String(+n.toFixed(4)), lang)} ${NAMES[lang][cur]}`;

function ago(ms, lang) {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 1) return lang === 'fa' ? 'همین الان' : 'just now';
  if (m < 90) return lang === 'fa' ? `${digits(String(m), 'fa')} دقیقه پیش` : `${m} min ago`;
  const h = Math.round(m / 60);
  return lang === 'fa' ? `${digits(String(h), 'fa')} ساعت پیش` : `${h} h ago`;
}

// one conversion block
function block(item, values, lang) {
  const head = `💱 <b>${esc(typed(item.amount, item.cur, lang))}</b>`;
  const lines = ['USD', 'IRT', 'AMD'].filter((c) => c !== item.cur)
    .map((c) => `${FLAG[c]} ≈ <b>${esc(money(values[c], c, lang))}</b>`);
  return [head, ...lines].join('\n');
}

function footer(r, lang) {
  const base = `1 USD = ${number(r.usdToman, 'IRT', 'en')} IRT = ${number(r.usdAmd, 'AMD', 'en')} AMD`;
  const line = lang === 'fa'
    ? `۱ دلار = ${number(r.usdToman, 'IRT', 'fa')} تومان = ${number(r.usdAmd, 'AMD', 'fa')} درام`
    : base;
  const note = lang === 'fa' ? 'دلار آزاد' : 'free-market USD';
  let out = `<i>${esc(line)} · ${note}</i>`;
  if (r.toman.manual) out += `\n⚠️ ${lang === 'fa' ? 'نرخ دلار دستی است (منبع آنلاین در دسترس نبود).' : 'USD rate is a manual value (no live source reachable).'}`;
  else if (r.toman.stale || r.amd.stale) out += `\n⚠️ ${lang === 'fa' ? 'یکی از نرخ‌ها کهنه است (منبع موقتاً در دسترس نبود).' : 'One rate is outdated (its source was temporarily unreachable).'}`;
  return out;
}

function conversion(items, values, r, lang) {
  return items.map((it, i) => block(it, values[i], lang)).join('\n\n') + '\n\n' + footer(r, lang);
}

function ratesMessage(r, lang) {
  const t = lang === 'fa' ? 'نرخ‌های امروز' : 'Current rates';
  const rows = lang === 'fa'
    ? [`🇺🇸 ۱ دلار = <b>${number(r.usdToman, 'IRT', 'fa')} تومان</b> (دلار آزاد، ${ago(r.toman.at, 'fa')})`,
       `🇺🇸 ۱ دلار = <b>${number(r.usdAmd, 'AMD', 'fa')} درام</b> (${ago(r.amd.at, 'fa')})`,
       `🇦🇲 ۱۰۰۰ درام = <b>${number(r.usdToman / r.usdAmd * 1000, 'IRT', 'fa')} تومان</b>`,
       `🇮🇷 ۱٬۰۰۰٬۰۰۰ تومان = <b>${number(1e6 / r.usdToman, 'USD', 'fa')} دلار</b> = <b>${number(1e6 / r.usdToman * r.usdAmd, 'AMD', 'fa')} درام</b>`]
    : [`🇺🇸 1 USD = <b>${number(r.usdToman, 'IRT', 'en')} toman</b> (free market, ${ago(r.toman.at, 'en')})`,
       `🇺🇸 1 USD = <b>${number(r.usdAmd, 'AMD', 'en')} AMD</b> (${ago(r.amd.at, 'en')})`,
       `🇦🇲 1,000 AMD = <b>${number(r.usdToman / r.usdAmd * 1000, 'IRT', 'en')} toman</b>`,
       `🇮🇷 1,000,000 toman = <b>${number(1e6 / r.usdToman, 'USD', 'en')} USD</b> = <b>${number(1e6 / r.usdToman * r.usdAmd, 'AMD', 'en')} AMD</b>`];
  const credit = '<i>Sources: tgju.org · <a href="https://www.exchangerate-api.com">Rates By Exchange Rate API</a></i>';
  return `📊 <b>${t}</b>\n\n${rows.join('\n')}\n\n${credit}`;
}

const HELP = {
  fa:
    '👋 <b>ربات تبدیل ارز</b>\nدلار آمریکا 🇺🇸 · تومان ایران 🇮🇷 · درام ارمنستان 🇦🇲\n\n' +
    'فقط مبلغ را بنویسید تا خودم تبدیلش کنم، مثلاً:\n' +
    '• <code>2 هزار درام</code> یا <code>2000 درام</code>\n• <code>2 میلیون تومان</code> یا <code>2000000 تومن</code>\n• <code>250 دلار</code> یا <code>$250</code>\n\n' +
    'در گروه هم کار می‌کنم؛ مرا اضافه کنید و پیام‌ها را می‌خوانم.\n' +
    '/rates ← نرخ‌های امروز\n\nنرخ دلار، دلار آزاد بازار است و نرخ درام از منابع بین‌المللی؛ نرخ تبدیل واقعی صرافی‌ها ممکن است کمی فرق کند.',
  en:
    '👋 <b>Currency converter</b>\nUS dollar 🇺🇸 · Iranian toman 🇮🇷 · Armenian dram 🇦🇲\n\n' +
    'Just write an amount and I convert it, e.g.:\n' +
    '• <code>2000 dram</code> / <code>2 هزار درام</code>\n• <code>2 million toman</code> / <code>2 میلیون تومان</code>\n• <code>250 dollars</code> / <code>$250</code>\n\n' +
    'I also work in groups — add me and I read the messages.\n' +
    '/rates → today’s rates\n\nThe USD rate is the Iranian free-market rate; the dram rate comes from international sources. Exchange offices may differ slightly.',
};
const HELP_BOTH = `${HELP.fa}\n\n━━━━━━━━\n\n${HELP.en}`;

const ERROR = {
  fa: '⚠️ الان نتوانستم نرخ‌ها را بگیرم. کمی بعد دوباره امتحان کنید.',
  en: '⚠️ I couldn’t fetch the rates right now. Please try again in a moment.',
};

module.exports = { conversion, ratesMessage, HELP, HELP_BOTH, ERROR, number, money, esc };
