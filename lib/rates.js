// Live rates, all free and keyless:
//   USD -> toman (free market): tgju.org public feed (two hosts), optional Navasan key, optional manual fallback
//   USD -> dram (AMD):           ExchangeRate-API open endpoint, backup Frankfurter
// Everything is converted through the US dollar:  usdToman = toman per 1 USD,  usdAmd = dram per 1 USD.

const TTL_TOMAN = 5 * 60 * 1000;       // the free market moves during the day
const TTL_AMD = 3 * 60 * 60 * 1000;    // the dram feed updates about once a day
const STALE_MAX = 24 * 60 * 60 * 1000; // serve an old rate (flagged) rather than nothing, for up to a day
const TIMEOUT = 6000;

const getJson = async (url, opts = {}) => {
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(TIMEOUT), headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; currency-bot)', ...(opts.headers || {}) } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};
const num = (v) => Number(String(v).replace(/[,\s]/g, ''));

// ---------- toman providers (return toman per 1 USD) ----------
const tgju = (host) => async () => {
  const j = await getJson(`https://${host}/ajax.json`, { headers: { referer: 'https://www.tgju.org/', 'x-requested-with': 'XMLHttpRequest' } });
  const cur = j.current || j;
  const e = cur.price_dollar_rl; // free-market US dollar, quoted in rial
  if (!e) throw new Error('price_dollar_rl not in feed');
  const rial = num(e.p !== undefined ? e.p : e.price);
  return rial / 10;
};
const navasan = async () => {
  const key = process.env.NAVASAN_API_KEY;
  if (!key) throw new Error('no NAVASAN_API_KEY');
  const j = await getJson(`https://api.navasan.tech/latest/?api_key=${encodeURIComponent(key)}`);
  const e = j.usd_sell || j.usd;
  if (!e) throw new Error('usd_sell missing');
  return num(e.value !== undefined ? e.value : e); // already toman
};
const manual = async () => {
  const v = num(process.env.USD_TOMAN_FALLBACK || '');
  if (!v) throw new Error('no USD_TOMAN_FALLBACK');
  return v;
};
const TOMAN_PROVIDERS = [
  { name: 'tgju (call1)', fn: tgju('call1.tgju.org') },
  { name: 'tgju (call4)', fn: tgju('call4.tgju.org') },
  { name: 'navasan', fn: navasan },
  { name: 'manual', fn: manual, manual: true },
];

// ---------- dram providers (return AMD per 1 USD) ----------
const erApi = async () => {
  const j = await getJson('https://open.er-api.com/v6/latest/USD');
  if (j.result && j.result !== 'success') throw new Error(`result=${j.result}`);
  return Number(j.rates && j.rates.AMD);
};
const frankfurter = async () => {
  const j = await getJson('https://api.frankfurter.dev/v2/rates?base=USD&quotes=AMD');
  if (Array.isArray(j)) { const r = j.find((x) => (x.quote || x.currency) === 'AMD') || j[0]; return Number(r && r.rate); }
  if (j.rates && j.rates.AMD) return Number(j.rates.AMD);
  return Number(j.rate);
};
const AMD_PROVIDERS = [
  { name: 'exchangerate-api', fn: erApi },
  { name: 'frankfurter', fn: frankfurter },
];

const SANE = { toman: [1000, 20000000], amd: [100, 3000] };
const sane = (kind, v) => Number.isFinite(v) && v >= SANE[kind][0] && v <= SANE[kind][1];

async function firstGood(kind, providers) {
  const errors = [];
  for (const p of providers) {
    try {
      const v = await p.fn();
      if (!sane(kind, v)) throw new Error(`implausible value ${v}`);
      return { value: v, source: p.name, manual: !!p.manual };
    } catch (e) { errors.push(`${p.name}: ${e.message}`); }
  }
  const err = new Error(errors.join(' | '));
  err.errors = errors;
  throw err;
}

// ---------- cache ----------
const cache = { toman: null, amd: null };
const inflight = {};
async function cached(kind, ttl, providers) {
  const c = cache[kind];
  const now = Date.now();
  if (c && now - c.at < ttl && !c.manual) return { ...c, stale: false };
  if (!inflight[kind]) {
    inflight[kind] = firstGood(kind, providers)
      .then((r) => { cache[kind] = { ...r, at: Date.now() }; return { ...cache[kind], stale: false }; })
      .catch((e) => {
        if (c && now - c.at < STALE_MAX) return { ...c, stale: true };
        throw e;
      })
      .finally(() => { inflight[kind] = null; });
  }
  return inflight[kind];
}

// -> { usdToman, usdAmd, toman: {source, at, stale, manual}, amd: {...} }
async function getRates() {
  const [t, a] = await Promise.all([cached('toman', TTL_TOMAN, TOMAN_PROVIDERS), cached('amd', TTL_AMD, AMD_PROVIDERS)]);
  return {
    usdToman: t.value, usdAmd: a.value,
    toman: { source: t.source, at: t.at, stale: t.stale, manual: t.manual },
    amd: { source: a.source, at: a.at, stale: a.stale },
  };
}

// amount in `cur` -> the three values
function convert(amount, cur, r) {
  let usd;
  if (cur === 'USD') usd = amount;
  else if (cur === 'IRT') usd = amount / r.usdToman;
  else if (cur === 'AMD') usd = amount / r.usdAmd;
  else throw new Error(`unknown currency ${cur}`);
  return { USD: usd, IRT: usd * r.usdToman, AMD: usd * r.usdAmd };
}

const resetCache = () => { cache.toman = null; cache.amd = null; };

module.exports = { getRates, convert, resetCache, TOMAN_PROVIDERS, AMD_PROVIDERS, firstGood, sane };
