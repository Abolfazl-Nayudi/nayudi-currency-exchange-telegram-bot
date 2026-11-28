// Vercel function: Telegram posts every update here.
const { handleUpdate } = require('../lib/bot');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(200).send('ok');
  const secret = process.env.WEBHOOK_SECRET;
  if (secret && req.headers['x-telegram-bot-api-secret-token'] !== secret) return res.status(401).send('forbidden');
  try {
    await handleUpdate(req.body || {});
  } catch (e) {
    console.error('update failed:', e); // always answer 200 so Telegram does not retry the same update forever
  }
  res.status(200).send('ok');
};
