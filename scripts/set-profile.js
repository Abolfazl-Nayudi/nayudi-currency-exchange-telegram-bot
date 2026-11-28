// npm run set-profile  -> bot name, About, description and command menu (English default + Persian).
// The picture: upload assets/profile.png in @BotFather -> /mybots -> your bot -> Edit Bot -> Edit Botpic.
require('./_env');
if (!process.env.BOT_TOKEN) { console.error('BOT_TOKEN is missing (.env or environment).'); process.exit(1); }
const PROFILE = {
  '': {
    name: 'Currency Converter',
    short: 'Converts US dollar, Iranian toman and Armenian dram. Works in groups too.',
    description: '💱 Write an amount and I convert it:\n• 2000 dram\n• 2 million toman\n• 250 dollars\n\nUSD 🇺🇸 · Toman 🇮🇷 · Dram 🇦🇲\nAdd me to your group — I read the messages and answer under them.',
    commands: [['rates', 'Today’s rates'], ['help', 'How to use']],
  },
  fa: {
    name: 'مبدل ارز',
    short: 'تبدیل دلار، تومان و درام؛ در گروه هم کار می‌کند.',
    description: '💱 مبلغ را بنویسید تا تبدیل کنم:\n• ۲ هزار درام\n• ۲ میلیون تومان\n• ۲۵۰ دلار\n\nدلار 🇺🇸 · تومان 🇮🇷 · درام 🇦🇲\nمرا به گروه اضافه کنید؛ پیام‌ها را می‌خوانم و زیرشان جواب می‌دهم.',
    commands: [['rates', 'نرخ‌های امروز'], ['help', 'راهنما']],
  },
};
const api = (m, body) => fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/${m}`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
}).then((r) => r.json());
(async () => {
  for (const [lang, p] of Object.entries(PROFILE)) {
    if (p.name.length > 64 || p.short.length > 120 || p.description.length > 512) throw new Error('profile text too long');
    const lc = lang ? { language_code: lang } : {};
    const tag = lang || 'default';
    const rs = [
      ['name', await api('setMyName', { name: p.name, ...lc })],
      ['about', await api('setMyShortDescription', { short_description: p.short, ...lc })],
      ['description', await api('setMyDescription', { description: p.description, ...lc })],
      ['commands', await api('setMyCommands', { commands: p.commands.map(([command, description]) => ({ command, description })), ...lc })],
    ];
    for (const [w, r] of rs) console.log(`${tag} ${w}:`, r.ok ? 'ok' : `FAILED - ${r.description}`);
  }
  console.log('\nManual step for groups: @BotFather -> /mybots -> your bot -> Bot Settings -> Group Privacy -> Turn off.');
})().catch((e) => { console.error(e.message); process.exit(1); });
