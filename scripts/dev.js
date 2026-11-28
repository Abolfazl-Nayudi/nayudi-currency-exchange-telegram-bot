// npm run dev  -> long polling for local testing (no webhook / Vercel needed).
// In Iran Telegram may be blocked: use a VPN in system/TUN mode, or  NODE_USE_ENV_PROXY=1 HTTPS_PROXY=...  (Node 22+).
require('./_env');
const { handleUpdate } = require('../lib/bot');
const { tg } = require('../lib/telegram');
if (!process.env.BOT_TOKEN) { console.error('BOT_TOKEN is missing (.env).'); process.exit(1); }
(async () => {
  try { await tg('deleteWebhook', { drop_pending_updates: false }); } catch (e) { console.error('Startup failed:', e.message); process.exit(1); }
  console.log('Bot is running (polling). Press Ctrl+C to stop.');
  let offset = 0;
  for (;;) {
    try {
      const ups = await tg('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] });
      for (const u of ups) { offset = u.update_id + 1; await handleUpdate(u).catch((e) => console.error('update failed:', e.message)); }
    } catch (e) { console.error('poll error:', e.message); await new Promise((r) => setTimeout(r, 3000)); }
  }
})();
