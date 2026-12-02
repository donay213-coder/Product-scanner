// Een tabblad dat lang open staat draait oude code: de app ziet zelf dat er een nieuwe versie is.
const fs = require('fs'), path = require('path');
const setup = require('./harness');
const cur = (fs.readFileSync(path.join(__dirname, '../../dist/index.html'), 'utf8').match(/window\.APP_VERSION="([^"]+)"/) || [])[1];
const MIN = 60e3;
const run = (served) => {
  const clock = { t: Date.UTC(2026, 10, 21, 1, 0, 0) }, seen = [];
  const t = setup({
    clock, location: { pathname: '/product-scanner/', href: 'https://x.github.io/product-scanner/' },
    routes: (u, r, opts) => {
      if (u === '/product-scanner/') { seen.push(opts && opts.cache); return { ok: true, status: 200, text: async () => `<script>window.STANDALONE=true;window.APP_VERSION="${served}";</script>` }; }
    },
  });
  return { ...t, clock, seen, show: () => t.fire('_document', 'visibilitychange') };
};
(async () => {
  const { ok } = run(cur);
  ok(!!cur, 'gebouwde versie heeft een versienummer: ' + cur);
  const a = run('2099-01-01-abcdef0');
  await a.wait(50);
  ok(a.seen.length === 0, 'bij openen van de app geen extra controle');
  a.clock.t += 5 * MIN; a.show(); await a.wait(50);
  ok(a.seen.length === 0, 'na 5 minuten terug in beeld: nog niet controleren');
  a.clock.t += 40 * MIN; a.show(); await a.wait(50);
  ok(a.seen.length === 1 && a.seen[0] === 'reload', 'na 45 minuten terug in beeld: één controle, buiten de cache om (' + a.seen.join(',') + ')');
  const bar = a.mk('updBar');
  ok(bar.hidden === false && /nieuwe versie/i.test(a.strip(bar.innerHTML)) && /data-upd/.test(bar.innerHTML), 'melding met knop Vernieuwen: ' + a.strip(bar.innerHTML));
  a.show(); await a.wait(50);
  ok(a.seen.length === 1, 'meteen weer in beeld: niet opnieuw controleren');
  a.click('updBar', { upd: '1' });
  ok(a.state.reloaded === 1, 'Vernieuwen laadt de app opnieuw');
  const b = run(cur);
  b.clock.t += 45 * MIN; b.show(); await b.wait(50);
  ok(b.seen.length === 1 && !/nieuwe versie/i.test(b.strip(b.mk('updBar').innerHTML)), 'zelfde versie: geen melding');
})();
