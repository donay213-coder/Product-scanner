// Melding bij aanbiedingen: aanzetten, het lijstje bijwerken, proef, uitzetten, geen toestemming, iPhone buiten het beginscherm,
// en tikken op een melding. De telefoon en de server zijn nagemaakt; de server zelf staat in test/melding.test.js.
const fs = require('fs'), path = require('path');
const setup = require('./harness'), B = 'https://server.example/';

const KEY = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url');
const LIST = { lists: JSON.stringify({ '': [{ id: '1', name: 'melk', qty: 1 }, { id: '2', name: 'Calvé Pindakaas 650 g', ean: '8712100000000', qty: 1 }, { id: '3', name: 'kaas', qty: 1, done: true }] }), favs: JSON.stringify([{ name: 'bananen', q: 'bananen' }]), introDone: 'true', newsSeen: '"2027-01-01c"' };
const PP = (q) => (/melk/.test(q) ? [{ r: 'aldi', n: 'Langlekker houdbare melk', b: 'CAMPINA', q: '1 l', p: 0.89, d: [], t: 'limited', f: '2020-01-01', u: '2099-01-03', url: 'https://www.aldi.nl/x' }] : []);
function app({ permission = 'default', answer = 'granted', ls = { ...LIST }, down = false, hash = '', navigator = {}, push = true } = {}) {
  const S = { server: [], n: 0, sub: null, msg: null, down, proef: 200 };
  const N = { permission, requestPermission: async () => { N.permission = answer; return answer; } };
  const make = () => ({ endpoint: 'https://web.push.apple.com/' + ++S.n, toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'p', auth: 'a' } }; }, unsubscribe: async () => { S.sub = null; } });
  const reg = { pushManager: { getSubscription: async () => S.sub, subscribe: async (o) => { S.opt = o; return (S.sub = make()); } } };
  const a = setup({ ls, location: { hash, pathname: '/', search: '' }, navigator: { ...(push ? { serviceWorker: { register: async () => reg, ready: Promise.resolve(reg), addEventListener: (t, f) => { S.msg = f; } } } : {}), ...navigator },
    extra: { BOL_BASE: B, AbortSignal: { timeout: () => undefined }, atob, Uint8Array, history: { replaceState() {} }, ...(push ? { PushManager: function () {}, Notification: N } : {}) },
    routes: (u, resp, o = {}) => {
      if (u.startsWith(B + 'acties')) return resp({ items: PP(new URL(u).searchParams.get('q')), source: 'PrijsProfeet', link: 'https://www.prijsprofeet.nl' });
      if (!u.startsWith(B + 'melding')) return null;
      if (S.down) throw new Error('geen internet');
      const m = o.method || 'GET'; S.server.push(m + ' ' + u.slice(B.length) + (o.body ? ' ' + o.body : ''));
      return u.endsWith('/proef') ? resp({}, S.proef) : m === 'GET' ? resp({ key: KEY }) : resp({ id: 'A'.repeat(22), first: true });
    } });
  return { ...a, S, N };
}
(async () => {
  let a = app(); const { ok } = a; await a.wait(1400);
  const E = (x) => x.els;
  ok(!E(a).meldBox.hidden && E(a).meldVal.textContent === 'Uit' && E(a).meldBtn.textContent === 'Zet meldingen aan' && !E(a).meldTip.hidden && E(a).meldTipV.textContent === 'Uit', 'bij Meer staat de schakelaar, uit; bij Aanbiedingen staat dat ook');
  ok(a.S.server.length === 0, 'zolang het uit staat gaat er niets naar de server');
  a.click('meldBtn'); await a.wait(200);
  ok(a.S.server[0] === 'GET melding' && a.S.server.length === 2, 'aanzetten: sleutel halen en aanmelden');
  const sent = JSON.parse(a.S.server[1].slice('POST melding '.length));
  ok(JSON.stringify(sent.items) === JSON.stringify([{ name: 'melk' }, { name: 'Calvé Pindakaas 650 g', code: '8712100000000' }, { name: 'bananen' }]), 'alleen naam en barcode, zonder wat al gekocht is; lijstje eerst');
  ok(sent.sub.endpoint === 'https://web.push.apple.com/1' && sent.lang === 'nl' && a.S.opt.userVisibleOnly === true && a.S.opt.applicationServerKey.length === 65, 'het adres van de telefoon en de sleutel kloppen');
  ok(E(a).meldVal.textContent === 'Aan' && /Binnen een minuut/.test(E(a).meldInfo.textContent) && !E(a).meldTest.hidden && E(a).meldTipV.textContent === 'Aan', 'daarna staat het aan');
  a.click('meldTest'); await a.wait(100);
  ok(a.S.server.at(-1) === `POST melding/${'A'.repeat(22)}/proef` && /Onderweg/.test(E(a).meldInfo.textContent), 'proefmelding');
  a.S.proef = 429; a.click('meldTest'); await a.wait(100); ok(/net al/.test(E(a).meldInfo.textContent), 'niet te vaak achter elkaar');
  // Lijstje verandert
  const before = a.S.server.length; a.els.liName.value = 'koffie'; a.submit('listAdd'); await a.wait(5400);
  const last = a.S.server.at(-1); ok(a.S.server.length === before + 1 && /^POST melding \{/.test(last) && /"koffie"/.test(last), 'iets erbij op het lijstje: één keer bijwerken, een paar tellen later');
  // Uitzetten
  a.click('meldBtn'); await a.wait(200);
  ok(a.S.server.at(-1) === 'DELETE melding/' + 'A'.repeat(22) && !a.S.sub && E(a).meldVal.textContent === 'Uit' && /is gewist/.test(E(a).meldInfo.textContent), 'uitzetten: afgemeld en gewist op de server');
  // Opnieuw aan, en uitzetten zonder internet: later alsnog wissen
  a.click('meldBtn'); await a.wait(200); a.S.down = true; a.click('meldBtn'); await a.wait(200);
  ok(/zodra je de app weer/.test(E(a).meldInfo.textContent) && JSON.parse(a.ls.meldWeg).length === 1, 'zonder internet: wordt later gewist');
  const b = app({ ls: a.ls }), c = app({ answer: 'denied' }), d = app({ push: false, navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1' } }), e = app({ push: false }), f = app({ down: true });
  // In de telefoon zelf uitgezet: de app merkt het
  const g = app({ permission: 'denied', ls: { ...LIST, melding: JSON.stringify({ id: 'B'.repeat(22), sent: '', t: 0 }) } });
  // Binnengekomen via een melding
  const h = app({ hash: '#aanbiedingen' });
  await b.wait(1500); c.click('meldBtn'); f.click('meldBtn'); await c.wait(200);
  ok(/geblokkeerd/.test(c.els.meldInfo.textContent) && c.els.meldVal.textContent === 'Uit' && !c.S.server.length, 'geen toestemming: uitleg, en er gaat niets weg');
  ok(d.els.meldBtn.hidden && /beginscherm/.test(d.els.meldInfo.textContent), 'iPhone buiten het beginscherm: uitleg in plaats van de knop');
  ok(e.els.meldBtn.hidden && /Deze browser/.test(e.els.meldInfo.textContent), 'browser zonder meldingen');
  ok(/lukte niet/.test(f.els.meldInfo.textContent) && f.els.meldVal.textContent === 'Uit' && !f.els.meldBtn.disabled, 'geen internet: nette fout, opnieuw proberen kan');
  ok(!h.els.dealWrap.hidden && h.els.scanView.dataset.page === 'pgDeals' && /Aldi/.test(h.els.deals.innerHTML), 'via een melding binnen: naar de aanbiedingen');
  await b.wait(4200);
  ok(b.S.server.includes('DELETE melding/' + 'A'.repeat(22)) && b.ls.meldWeg === '[]', 'bij de volgende keer openen alsnog gewist');
  ok(g.els.meldVal.textContent === 'Uit' && g.S.server.includes('DELETE melding/' + 'B'.repeat(22)), 'in de telefoon uitgezet: ook hier uit en gewist');
  b.click('tabMore'); b.S.msg({ data: { open: 'aanbiedingen' } }); await b.wait(300);
  ok(b.els.scanView.dataset.page === 'pgDeals' && !b.els.scanView.hidden, 'tikken op een melding met de app open');
  // De service worker zelf
  const on = {}, shown = [], did = []; const win = { url: 'https://x.example/app/', postMessage: (m) => did.push(m.open), focus: async () => did.push('focus') }; let wins = [win];
  require('vm').runInNewContext(fs.readFileSync(path.join(__dirname, '../../public/sw.js'), 'utf8'), { URL, self: { addEventListener: (t, fn) => { on[t] = fn; }, registration: { scope: 'https://x.example/app/', showNotification: async (t, o) => shown.push([t, o.body]) }, clients: { matchAll: async () => wins, openWindow: async (u) => did.push(u) } } });
  const ev = (x) => { const w = []; return { ...x, waitUntil: (p) => w.push(p), done: () => Promise.all(w) }; };
  let x = ev({ data: { json: () => ({ title: 'In de aanbieding: melk', body: 'Aldi' }) } }); on.push(x); await x.done(); x = ev({ data: { json: () => { throw new Error('leeg'); } } }); on.push(x); await x.done();
  ok(shown[0].join('|') === 'In de aanbieding: melk|Aldi' && shown[1][0] === 'Prijsscanner', 'de melding komt in beeld, ook bij een onleesbaar bericht');
  x = ev({ notification: { close() {} } }); on.notificationclick(x); await x.done(); wins = []; x = ev({ notification: { close() {} } }); on.notificationclick(x); await x.done();
  ok(did.join(' ') === 'aanbiedingen focus ./#aanbiedingen', 'tikken: de open app, of anders een nieuw venster');
})();
