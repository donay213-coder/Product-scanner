// Taalkeuze in Meer: Nederlands standaard; English kiezen bewaart de keuze en laadt de pagina opnieuw (dan vertaalt de vertaallaag).
const setup = require('./harness');
(async () => {
  const t = setup({});
  await t.wait(30);
  const h = t.mk('langPick').innerHTML;
  t.ok(/data-lang="nl"[^>]*aria-pressed="true"/.test(h) && /data-lang="en"[^>]*aria-pressed="false"/.test(h), 'standaard Nederlands');
  t.click('langPick', { lang: 'nl' }); await t.wait(10);
  t.ok(t.state.reloaded === 0, 'zelfde taal: niets');
  t.click('langPick', { lang: 'en' }); await t.wait(10);
  t.ok(t.ls.lang === '"en"' && t.state.reloaded === 1, 'English gekozen: bewaard en opnieuw geladen');
})().catch((e) => { console.error(e); process.exitCode = 1; });
