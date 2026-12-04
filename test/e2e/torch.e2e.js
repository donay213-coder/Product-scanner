// Zaklamp en inzoomen bij scannen: alleen als de camera van de telefoon het kan.
const setup = require('./harness');
const mkCam = (caps) => {
  const calls = [];
  const track = { getCapabilities: () => caps, getSettings: () => ({ zoom: 1 }), applyConstraints: async (c) => { calls.push(c); }, stop() {} };
  const stream = { getVideoTracks: () => [track], getTracks: () => [track] };
  return { calls, nav: { mediaDevices: { getUserMedia: async () => stream } } };
};
(async () => {
  const OLD = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]) };
  const cam = mkCam({ torch: true, zoom: { min: 1, max: 10, step: 0.5 } });
  const t = setup({ ls: { ...OLD }, navigator: cam.nav });
  await t.wait(30);
  t.mk('video').play = async () => {}; t.mk('torchBtn').hidden = true; t.mk('zoomRow').hidden = true;
  t.click('startBtn'); await t.wait(50);
  t.ok(t.mk('torchBtn').hidden === false && t.mk('zoomRow').hidden === false, 'camera kan het: knop Lamp en schuif Inzoomen');
  t.ok(t.mk('zoomIn').min === '1' && t.mk('zoomIn').max === '8', 'inzoomen tot 8x (niet verder: dan wordt het beeld te wazig)');
  t.click('torchBtn'); await t.wait(10);
  t.ok(JSON.stringify(cam.calls[0]) === '{"advanced":[{"torch":true}]}' && /Lamp uit/.test(t.mk('torchBtn').textContent), 'lamp aan');
  t.click('torchBtn'); await t.wait(10);
  t.ok(JSON.stringify(cam.calls[1]) === '{"advanced":[{"torch":false}]}' && /Lamp aan/.test(t.mk('torchBtn').textContent), 'lamp weer uit');
  t.fire('zoomIn', 'input', { target: { value: '2.5' } }); await t.wait(10);
  t.ok(JSON.stringify(cam.calls[2]) === '{"advanced":[{"zoom":2.5}]}', 'inzoomen');
  t.click('stopBtn'); await t.wait(10);
  t.ok(t.mk('torchBtn').hidden === true && t.mk('zoomRow').hidden === true, 'camera uit: knoppen weg');
  const c2 = mkCam({});
  const u = setup({ ls: { ...OLD }, navigator: c2.nav }); await u.wait(30);
  u.mk('video').play = async () => {}; u.mk('torchBtn').hidden = true; u.mk('zoomRow').hidden = true;
  u.click('startBtn'); await u.wait(50);
  u.ok(u.mk('torchBtn').hidden === true && u.mk('zoomRow').hidden === true, 'camera kan het niet (zoals vaak op de iPhone): geen knoppen');
})().catch((e) => { console.error(e); process.exitCode = 1; });
