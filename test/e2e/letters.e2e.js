// Grotere letters (Meer): drie keuzes, blijft bewaard, en staat er meteen bij het openen.
const setup = require('./harness');
(async () => {
  const doc = { documentElement: { dataset: {} } };
  const begin = async (ls = {}) => { const t = setup({ ls: { introDone: 'true', ...ls } }); await t.wait(30); return t; };
  let t = await begin(); const ok = t.ok, kies = (g) => t.click('bigPick', { g: String(g) }), html = () => t.mk('bigPick').innerHTML;
  ok((html().match(/role="radio"/g) || []).length === 3 && /Gewoon.*Groot.*Extra groot/.test(t.strip(html())), 'drie keuzes: ' + t.strip(html()));
  ok(/aria-checked="true" data-g="0"/.test(html()) && t.mk('bigV').textContent === '', 'eerst staat Gewoon aan, en bij Meer staat niets');
  kies(2); ok(t.ls.letters === '2' && /aria-checked="true" data-g="2"/.test(html()) && t.mk('bigV').textContent === 'Extra groot', 'Extra groot: bewaard, aangevinkt en te zien bij Meer');
  kies(1); ok(t.ls.letters === '1' && t.mk('bigV').textContent === 'Groot', 'Groot');
  const bewaard = t.ls.letters; t = await begin({ letters: bewaard }); ok(/aria-checked="true" data-g="1"/.test(html()), 'na opnieuw openen staat Groot er nog');
  kies(0); ok(/aria-checked="true" data-g="0"/.test(html()) && t.mk('bigV').textContent === '', 'en weer terug naar Gewoon');
  for (const raar of ['7', '"groot"', 'null', '{kapot', '-1']) { t = await begin({ letters: raar }); ok(/aria-checked="true" data-g="0"/.test(html()), 'onleesbare instelling ' + raar + ': Gewoon'); }
  // Het script bovenin de pagina: zet de grootte voordat er iets te zien is
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../dist/index.html'), 'utf8'), kop = src.slice(0, src.indexOf('</head>')), s = [...kop.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((x) => x.includes('letters'));
  const vroeg = (v) => { doc.documentElement.dataset = {}; new Function('localStorage', 'document', s)({ getItem: () => v }, doc); return doc.documentElement.dataset.letters; };
  ok(vroeg('2') === 2 && vroeg('1') === 1 && vroeg('0') === undefined && vroeg(null) === undefined && vroeg('{') === undefined && vroeg('9') === undefined, 'meteen groot bij het openen');
  const B = require('../../lib/backup'), st = (o) => ({ length: Object.keys(o).length, key: (i) => Object.keys(o)[i], getItem: (k) => o[k] });
  ok(B.exportData(st({ letters: '2' }), 1).data.letters === 2, 'gaat mee in de back-up');
})().catch((e) => { console.error(e); process.exitCode = 1; });
