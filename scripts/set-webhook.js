// npm run set-webhook -- https://your-app.vercel.app
require('./_env');
const base = (process.argv[2] || '').replace(/\/+$/, '');
if (!/^https:\/\//.test(base)) { console.error('Usage: npm run set-webhook -- https://your-app.vercel.app'); process.exit(1); }
if (!process.env.BOT_TOKEN) { console.error('BOT_TOKEN is missing (.env or environment).'); process.exit(1); }
const api = (m, body) => fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/${m}`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
}).then((r) => r.json());
(async () => {
  console.log('setWebhook:', await api('setWebhook', {
    url: `${base}/api/webhook`, secret_token: process.env.WEBHOOK_SECRET || undefined,
    allowed_updates: ['message'], drop_pending_updates: true,
  }));
  console.log('webhook info:', await api('getWebhookInfo', {}));
})();
