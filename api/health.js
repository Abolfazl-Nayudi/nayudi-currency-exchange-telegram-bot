// GET /api/health?key=<WEBHOOK_SECRET>  -> shows which rate sources answer right now (for troubleshooting).
const { TOMAN_PROVIDERS, AMD_PROVIDERS, sane } = require('../lib/rates');

module.exports = async (req, res) => {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret || req.query.key !== secret) return res.status(401).json({ ok: false, error: 'add ?key=<WEBHOOK_SECRET>' });
  const run = async (kind, list) => Promise.all(list.map(async (p) => {
    try { const v = await p.fn(); return { source: p.name, ok: sane(kind, v), value: v }; }
    catch (e) { return { source: p.name, ok: false, error: e.message }; }
  }));
  res.status(200).json({
    ok: true,
    env: { BOT_TOKEN: !!process.env.BOT_TOKEN, WEBHOOK_SECRET: true, BOT_USERNAME: !!process.env.BOT_USERNAME, NAVASAN_API_KEY: !!process.env.NAVASAN_API_KEY, USD_TOMAN_FALLBACK: !!process.env.USD_TOMAN_FALLBACK },
    toman_per_usd: await run('toman', TOMAN_PROVIDERS),
    dram_per_usd: await run('amd', AMD_PROVIDERS),
  });
};
