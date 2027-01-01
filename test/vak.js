// Nagemaakt opslagvak (Durable Object) voor de tests: net als bij Cloudflare gaat alles wat bewaard wordt door JSON, en kan er tussen
// twee stappen een ander verzoek door. sleep(): het vak valt in slaap en leest de volgende keer alles opnieuw.
module.exports = function vak(Klas) {
  const m = new Map(), copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v))), tick = () => new Promise((r) => setImmediate(r));
  const storage = {
    get: async (k) => { await tick(); return copy(m.get(k)); },
    put: async (k, v) => { const o = typeof k === 'object' ? copy(k) : { [k]: copy(v) }; if (Object.keys(o).length > 128) throw new Error('te veel tegelijk'); await tick(); for (const [a, b] of Object.entries(o)) m.set(a, b); },
    delete: async (k) => { const all = [].concat(k); if (all.length > 128) throw new Error('te veel tegelijk'); await tick(); for (const a of all) m.delete(a); },
    list: async ({ prefix }) => { await tick(); return new Map([...m].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, copy(v)])); },
    setAlarm: async (t) => { storage.at = t; },
  };
  const ns = { m, storage, obj: null, idFromName: (x) => x, get: () => ({ fetch: (u, i) => ns.wake().fetch(new Request(u, i)) }), wake: () => (ns.obj = ns.obj || new Klas({ storage })), sleep: () => { ns.obj = null; } };
  return ns;
};
