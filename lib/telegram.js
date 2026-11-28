// Minimal Telegram Bot API client (built-in fetch).
const API = (method) => `https://api.telegram.org/bot${process.env.BOT_TOKEN}/${method}`;

async function tg(method, params = {}) {
  const res = await fetch(API(method), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) {
    const err = new Error(`Telegram ${method} failed: ${data.description || res.status}`);
    err.code = data.error_code;
    throw err;
  }
  return data.result;
}

// reply under the user's message (works in groups); keep going if that message was deleted
const reply = (chat_id, message_id, text) =>
  tg('sendMessage', {
    chat_id,
    text,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    reply_parameters: message_id ? { message_id, allow_sending_without_reply: true } : undefined,
  });

module.exports = { tg, reply };
