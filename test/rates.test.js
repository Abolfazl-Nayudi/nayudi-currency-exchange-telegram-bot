const test = require('node:test');
const assert = require('node:assert');

let routes = {};
global.fetch = async (url) => {
  const u = String(url);
  const key = Object.keys(routes).find((k) => u.startsWith(k));
  if (!key) throw new Error(`unexpected fetch ${u}`);
  const r = routes[key];
  if (r instanceof Error) throw r;
  return { ok: r.status === undefined, status: r.status || 200, json: async () => r.body };
};
const rates = require('../lib/rates');

const TGJU = { current: { price_dollar_rl: { p: '1,050,000', ts: 'x' } } };
const ER = { result: 'success', rates: { AMD: 383.5, IRR: 42000 } };

test.beforeEach(() => { rates.resetCache(); routes = {}; delete process.env.NAVASAN_API_KEY; delete process.env.USD_TOMAN_FALLBACK; });

test('normal case: tgju rial -> toman, dram from ExchangeRate-API', async () => {
  routes = { 'https://call1.tgju.org': { body: TGJU }, 'https://open.er-api.com': { body: ER } };
  const r = await rates.getRates();
  assert.strictEqual(r.usdToman, 105000);
  assert.strictEqual(r.usdAmd, 383.5);
  assert.strictEqual(r.toman.stale, false);
});

test('falls back to the second tgju host, and to Frankfurter (v2 array and v1 object shapes)', async () => {
  routes = { 'https://call1.tgju.org': new Error('timeout'), 'https://call4.tgju.org': { body: TGJU }, 'https://open.er-api.com': { status: 500 }, 'https://api.frankfurter.dev': { body: [{ base: 'USD', quote: 'AMD', rate: 381 }] } };
  let r = await rates.getRates();
  assert.strictEqual(r.usdToman, 105000);
  assert.strictEqual(r.usdAmd, 381);
  rates.resetCache();
  routes['https://api.frankfurter.dev'] = { body: { rates: { AMD: 380 } } };
  r = await rates.getRates();
  assert.strictEqual(r.usdAmd, 380);
});

test('implausible values are rejected (e.g. a feed that suddenly returns rial)', async () => {
  routes = { 'https://call1.tgju.org': { body: { current: { price_dollar_rl: { p: '999999999999' } } } }, 'https://call4.tgju.org': { body: TGJU }, 'https://open.er-api.com': { body: ER } };
  assert.strictEqual((await rates.getRates()).usdToman, 105000);
});

test('Navasan key and manual fallback are used only when needed', async () => {
  routes = { 'https://call1.tgju.org': new Error('x'), 'https://call4.tgju.org': new Error('x'), 'https://open.er-api.com': { body: ER },
    'https://api.navasan.tech': { body: { usd_sell: { value: '104000' } } } };
  process.env.NAVASAN_API_KEY = 'k';
  assert.strictEqual((await rates.getRates()).usdToman, 104000);
  rates.resetCache(); delete process.env.NAVASAN_API_KEY; process.env.USD_TOMAN_FALLBACK = '100000';
  const r = await rates.getRates();
  assert.strictEqual(r.usdToman, 100000);
  assert.strictEqual(r.toman.manual, true);
});

test('all sources down: error, or the last known rate flagged as stale', async () => {
  routes = { 'https://call1.tgju.org': new Error('x'), 'https://call4.tgju.org': new Error('x'), 'https://open.er-api.com': new Error('x'), 'https://api.frankfurter.dev': new Error('x') };
  await assert.rejects(rates.getRates());
  routes = { 'https://call1.tgju.org': { body: TGJU }, 'https://open.er-api.com': { body: ER } };
  await rates.getRates();
  // expire the cache entry by faking time
  const realNow = Date.now; Date.now = () => realNow() + 60 * 60 * 1000;
  routes = { 'https://call1.tgju.org': new Error('x'), 'https://call4.tgju.org': new Error('x'), 'https://open.er-api.com': new Error('x'), 'https://api.frankfurter.dev': new Error('x') };
  const r = await rates.getRates();
  Date.now = realNow;
  assert.strictEqual(r.toman.stale, true);
  assert.strictEqual(r.usdToman, 105000);
});

test('cache: a second call does not hit the network again', async () => {
  let hits = 0;
  const base = global.fetch;
  global.fetch = async (u) => { hits++; return base(u); };
  routes = { 'https://call1.tgju.org': { body: TGJU }, 'https://open.er-api.com': { body: ER } };
  await rates.getRates(); const n = hits; await rates.getRates();
  global.fetch = base;
  assert.strictEqual(hits, n);
});

test('conversion maths goes through the dollar', () => {
  const r = { usdToman: 100000, usdAmd: 400 };
  const a = rates.convert(2000, 'AMD', r);
  assert.deepStrictEqual([a.USD, a.IRT, a.AMD], [5, 500000, 2000]);
  const t = rates.convert(2000000, 'IRT', r);
  assert.deepStrictEqual([t.USD, t.AMD], [20, 8000]);
  const u = rates.convert(250, 'USD', r);
  assert.deepStrictEqual([u.IRT, u.AMD], [25000000, 100000]);
});
