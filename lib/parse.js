// Finds money amounts in free text: "2 هزار درام", "2000 درام", "2 میلیون تومن", "250 دلار", "$250", "دو میلیون تومان", "1.5m usd"...
// Returns [{ amount, cur: 'USD'|'AMD'|'IRT', text }]  (rial is converted to toman).

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

function normalize(input) {
  return String(input)
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace(/٬/g, ',')       // Arabic thousands separator
    .replace(/٫/g, '.')       // Arabic decimal separator
    .replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ە/g, 'ه')
    .replace(/ـ/g, '')        // tatweel
    .replace(/[‌‏‎]/g, ' ') // half-space / direction marks -> space
    .toLowerCase();
}

// ---- Persian number words ----
const WORDS = {
  یک: 1, یه: 1, دو: 2, سه: 3, چهار: 4, پنج: 5, شش: 6, شیش: 6, هفت: 7, هشت: 8, ده: 10,
  یازده: 11, دوازده: 12, سیزده: 13, چهارده: 14, پانزده: 15, شانزده: 16, هفده: 17, هجده: 18, نوزده: 19,
  بیست: 20, سی: 30, چهل: 40, پنجاه: 50, شصت: 60, هفتاد: 70, هشتاد: 80, نود: 90,
  صد: 100, یکصد: 100, دویست: 200, سیصد: 300, چهارصد: 400, پانصد: 500, ششصد: 600, هفتصد: 700, هشتصد: 800, نهصد: 900,
};
const MULT = { هزار: 1e3, میلیون: 1e6, میلیارد: 1e9 };

// "دو میلیون و پانصد هزار" -> "2500000"; only runs that are followed by a currency word are kept by the main regex.
function wordsToDigits(text) {
  const tokens = text.split(/(\s+)/);
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    const tk = tokens[i];
    // "2 هزار" keeps its digits: a multiplier right after a digit number is handled by the main regex
    const prev = out.filter((x) => !/^\s+$/.test(x)).pop() || '';
    if ((tk in WORDS || tk in MULT) && !(tk in MULT && /\d$/.test(prev))) {
      let total = 0, cur = 0, j = i, last = i, hasNumberWord = false;
      while (j < tokens.length) {
        const w = tokens[j];
        if (/^\s+$/.test(w)) { j++; continue; }
        if (w in WORDS) { cur += WORDS[w]; hasNumberWord = true; last = j; j++; }
        else if (w in MULT) { total += (cur || 1) * MULT[w]; cur = 0; last = j; j++; }
        else if (w === 'و' && j + 2 < tokens.length && (tokens[j + 2] in WORDS || tokens[j + 2] in MULT)) { j++; }
        else break;
      }
      void hasNumberWord;
      out.push(String(total + cur));
      i = last + 1;
    } else { out.push(tk); i++; }
  }
  return out.join('');
}

// ---- currencies ----
const CUR = [
  ['USD', '\\$|dollars?|usd|bucks|دلار'],
  ['AMD', 'drams?|amd|درام|֏|դր'],
  ['IRT', 'tomans?|tmn|irt|تومن|تومان'],
  ['IRR', 'rials?|irr|ریال'],
];
const CUR_WORDS = CUR.map(([, p]) => p).join('|');
const END = '(?![a-z\\u0600-\\u06ff\\u0531-\\u058f])';       // currency word must end here
const MULT_RE = 'k|m|b|thousand|million|billion|mil|هزار|میلیون|میلیارد';
const MULT_VAL = { k: 1e3, thousand: 1e3, m: 1e6, mil: 1e6, million: 1e6, b: 1e9, billion: 1e9, هزار: 1e3, میلیون: 1e6, میلیارد: 1e9 };
const NUM = '(\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.(\\d+))?';
const BEFORE = '(?<![\\d.,/\\-a-z\\u0600-\\u06ff])'; // not in the middle of a word, phone number or date

const reAfter = new RegExp(`${BEFORE}${NUM}\\s*(${MULT_RE})?\\s*(${CUR_WORDS})${END}`, 'g');
const reDollarSign = new RegExp(`\\$\\s*${NUM}\\s*(${MULT_RE})?(?![a-z\\u0600-\\u06ff])`, 'g');

function curOf(word) {
  for (const [code, p] of CUR) if (new RegExp(`^(?:${p})$`).test(word)) return code;
  return null;
}
const toNumber = (int, frac, mult) => {
  const base = Number(int.replace(/,/g, '') + (frac ? '.' + frac : ''));
  return base * (mult ? MULT_VAL[mult] : 1);
};

function parseAmounts(text, max = 3) {
  let s = normalize(text);
  // Persian decimal slash: "2/5 میلیون" -> "2.5 میلیون" (only right before a multiplier or currency word)
  s = s.replace(new RegExp(`(\\d+)/(\\d{1,2})(?=\\s*(?:${MULT_RE}|${CUR_WORDS}))`, 'g'), '$1.$2');
  // chains with digits: "2 هزار و 500 تومن", "3 میلیون و 200 هزار تومان" -> one number (only when a currency follows)
  const PART = '\\d+(?:\\.\\d+)?(?:\\s*(?:هزار|میلیون|میلیارد))?';
  s = s.replace(new RegExp(`${PART}(?:\\s+و\\s+${PART})+(?=\\s*(?:${CUR_WORDS}))`, 'g'), (chain) =>
    String(chain.split(/\s+و\s+/).reduce((sum, p) => {
      const m = p.match(/^(\d+(?:\.\d+)?)\s*(هزار|میلیون|میلیارد)?$/);
      return sum + Number(m[1]) * (m[2] ? MULT[m[2]] : 1);
    }, 0)));
  // European decimal comma before a multiplier: "2,5 میلیون" -> "2.5 میلیون"
  s = s.replace(new RegExp(`(\\d),(\\d{1,2})(?=\\s*(?:${MULT_RE}))`, 'g'), '$1.$2');
  s = wordsToDigits(s);
  const found = [];
  for (const m of s.matchAll(reAfter)) {
    found.push({ index: m.index, amount: toNumber(m[1], m[2], m[3]), cur: curOf(m[4]), text: m[0].trim() });
  }
  for (const m of s.matchAll(reDollarSign)) {
    // "250$" is already caught above ($ is a currency word); this one is "$250"
    found.push({ index: m.index, amount: toNumber(m[1], m[2], m[3]), cur: 'USD', text: m[0].trim() });
  }
  found.sort((a, b) => a.index - b.index);
  const seen = new Set();
  const out = [];
  for (const f of found) {
    if (!f.cur || !(f.amount > 0) || f.amount > 1e15) continue;
    if (/^0\d{7,}/.test(f.text.replace(/\D*/, ''))) continue; // phone number like 0912…
    if (f.cur === 'IRR') { f.amount /= 10; f.cur = 'IRT'; }
    const key = `${f.cur}:${f.amount}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ amount: f.amount, cur: f.cur, text: f.text });
    if (out.length >= max) break;
  }
  return out;
}

const hasPersian = (s) => /[؀-ۿ]/.test(s);

module.exports = { parseAmounts, normalize, wordsToDigits, hasPersian };
