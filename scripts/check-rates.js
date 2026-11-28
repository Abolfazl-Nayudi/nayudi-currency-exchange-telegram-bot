// npm run check-rates  -> tries every rate source once and prints what each returned.
require('./_env');
const { TOMAN_PROVIDERS, AMD_PROVIDERS, sane } = require('../lib/rates');
(async () => {
  for (const [title, kind, list] of [['Toman per 1 USD (free market)', 'toman', TOMAN_PROVIDERS], ['Dram per 1 USD', 'amd', AMD_PROVIDERS]]) {
    console.log(`\n${title}`);
    for (const p of list) {
      try { const v = await p.fn(); console.log(`  ${sane(kind, v) ? '✔' : '✖ implausible'} ${p.name}: ${v}`); }
      catch (e) { console.log(`  ✖ ${p.name}: ${e.message}`); }
    }
  }
  console.log('\nAt least one ✔ line per section is enough. If a whole section fails, send me this output.');
})();
