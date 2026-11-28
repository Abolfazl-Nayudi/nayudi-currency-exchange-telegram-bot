const test = require('node:test');
const assert = require('node:assert');
const { parseAmounts } = require('../lib/parse');

const p = (s) => parseAmounts(s).map((x) => [x.amount, x.cur]);

test('dram: thousands as words or digits', () => {
  assert.deepStrictEqual(p('2 هزار درام'), [[2000, 'AMD']]);
  assert.deepStrictEqual(p('2000 درام'), [[2000, 'AMD']]);
  assert.deepStrictEqual(p('۲ هزار درام'), [[2000, 'AMD']]);
  assert.deepStrictEqual(p('2,000 dram'), [[2000, 'AMD']]);
  assert.deepStrictEqual(p('10k amd'), [[10000, 'AMD']]);
});

test('toman: تومن / تومان, million, and plain digits are the same value', () => {
  const v = [[2000000, 'IRT']];
  assert.deepStrictEqual(p('2 میلیون تومن'), v);
  assert.deepStrictEqual(p('2 میلیون تومان'), v);
  assert.deepStrictEqual(p('2000000 تومن'), v);
  assert.deepStrictEqual(p('۲٬۰۰۰٬۰۰۰ تومان'), v);
  assert.deepStrictEqual(p('2 million toman'), v);
  assert.deepStrictEqual(p('2 میلیون‌تومان'), v);
  assert.deepStrictEqual(p('2000 تومن'), [[2000, 'IRT']]);
  assert.deepStrictEqual(p('2/5 میلیون تومن'), [[2500000, 'IRT']]);
  assert.deepStrictEqual(p('2,5 میلیون تومن'), [[2500000, 'IRT']]);
});

test('dollar: word, symbol before/after, english', () => {
  assert.deepStrictEqual(p('250 دلار'), [[250, 'USD']]);
  assert.deepStrictEqual(p('$250'), [[250, 'USD']]);
  assert.deepStrictEqual(p('250$'), [[250, 'USD']]);
  assert.deepStrictEqual(p('100 dollars'), [[100, 'USD']]);
  assert.deepStrictEqual(p('1.5m usd'), [[1500000, 'USD']]);
  assert.deepStrictEqual(p('120 هزار دلار'), [[120000, 'USD']]);
});

test('number words and chains', () => {
  assert.deepStrictEqual(p('سه هزار و پانصد درام'), [[3500, 'AMD']]);
  assert.deepStrictEqual(p('دو میلیون و پانصد هزار تومان'), [[2500000, 'IRT']]);
  assert.deepStrictEqual(p('یه میلیون تومن'), [[1000000, 'IRT']]);
  assert.deepStrictEqual(p('۲ هزار و ۵۰۰ تومن'), [[2500, 'IRT']]);
  assert.deepStrictEqual(p('3 میلیون و 200 هزار تومان'), [[3200000, 'IRT']]);
});

test('rial is converted to toman', () => assert.deepStrictEqual(p('500 ریال'), [[50, 'IRT']]));

test('several amounts in one message (max 3), duplicates removed', () => {
  assert.deepStrictEqual(p('من 3 دلار دارم و 400 درام'), [[3, 'USD'], [400, 'AMD']]);
  assert.strictEqual(parseAmounts('1 دلار 2 دلار 3 دلار 4 دلار').length, 3);
  assert.deepStrictEqual(p('5 دلار و 5 دلار'), [[5, 'USD']]);
});

test('does NOT trigger on ordinary text, dates, phone numbers or "no"', () => {
  for (const s of ['سلام چطوری', 'نه دلار نمیخوام', '1405/09/20 تومن', 'تماس 09123456789 تومن', 'دلار گران شده', '2 ساعت دیگه', 'hello 250 world', 'تومنی', 'دلارم']) {
    assert.deepStrictEqual(p(s), [], s);
  }
});
