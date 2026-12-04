// Openingstijden uit OpenStreetMap (opening_hours) lezen, voor "open tot 21:00" of "dicht, opent om 08:00".
// Alleen de gewone vormen ("Mo-Sa 08:00-21:00; Su 10:00-18:00", "24/7", "Su off"). Maanden, weeknummers, zonsopgang,
// open eind ("08:00+") en opmerkingen: dan zeggen we niets (null), liever geen tijd dan een verkeerde.
// Feestdagen (PH) kunnen we niet weten; die regels slaan we over.
(function (root) {
  const DAY = { Su: 0, Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6 };
  const NL = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
  const UNSUPPORTED = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|week|sunrise|sunset|dawn|dusk|SH|easter)\b|["+[\]]/;
  const D = '(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)';
  const RULE = new RegExp(`^((?:${D}(?:-${D})?)(?:\\s*,\\s*${D}(?:-${D})?)*)?\\s*(.*)$`);
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (min) => { const m = ((min % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };

  // Per weekdag (0 = zondag) de blokken in minuten [begin, eind]; eind > 1440 = na middernacht. null = niet te lezen.
  function parse(spec) {
    const s = String(spec || '').trim();
    if (!s || UNSUPPORTED.test(s)) return null;
    if (s === '24/7') return Array.from({ length: 7 }, () => [[0, 1440]]);
    const week = Array.from({ length: 7 }, () => []);
    let any = false;
    // "Mo-Fr 08:00-20:00, Sa 09:00-17:00": een komma na een tijd (of off) begint een nieuwe regel.
    const rules = s.replace(/(\d|off|closed)\s*,\s*(?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/g, '$1;').split(/\s*(?:;|\|\|)\s*/);
    for (const rule of rules) {
      if (!rule) continue;
      const m = RULE.exec(rule);
      if (!m) return null;
      const [, dayPart, rest] = m;
      let days = [0, 1, 2, 3, 4, 5, 6];
      if (dayPart) {
        days = [];
        let onlyPH = true;
        for (const item of dayPart.split(/\s*,\s*/)) {
          if (item === 'PH') continue;
          onlyPH = false;
          const [a, b] = item.split('-');
          if (b === 'PH' || a === 'PH') return null;
          let d = DAY[a];
          const end = b ? DAY[b] : d;
          days.push(d);
          while (d !== end) { d = (d + 1) % 7; days.push(d); }
        }
        if (onlyPH) continue; // alleen feestdagen: weten we niet
      }
      const t = rest.trim();
      let blocks;
      if (/^(off|closed)$/i.test(t)) blocks = [];
      else {
        if (!t) return null;
        blocks = [];
        for (const r of t.split(/\s*,\s*/)) {
          const x = /^(\d\d):(\d\d)-(\d\d):(\d\d)$/.exec(r);
          if (!x) return null;
          const a = +x[1] * 60 + +x[2];
          let b = +x[3] * 60 + +x[4];
          if (a > 1440 || b > 1440) return null;
          if (b <= a) b += 1440; // over middernacht
          blocks.push([a, b]);
        }
      }
      for (const d of days) week[d] = blocks.map((x) => x.slice());
      any = true;
    }
    return any ? week : null;
  }

  // Status op dit moment (plaatselijke tijd van de telefoon).
  function status(spec, now = new Date()) {
    const week = parse(spec);
    if (!week) return null;
    const m = now.getHours() * 60 + now.getMinutes(), d = now.getDay();
    const iv = [];
    for (let k = -1; k <= 7; k++) for (const [a, b] of week[(((d + k) % 7) + 7) % 7]) iv.push([a + k * 1440, b + k * 1440]);
    iv.sort((x, y) => x[0] - y[0]);
    const cur = iv.find(([a, b]) => a <= m && m < b);
    if (cur) {
      let end = cur[1], grew = true;
      while (grew) { grew = false; for (const [a, b] of iv) if (a <= end && b > end) { end = b; grew = true; } }
      if (end - m >= 6 * 1440) return { open: true, until: null, soon: false, always: true };
      const left = end - m;
      return { open: true, until: end % 1440 === 0 ? '24:00' : fmt(end), soon: left <= 30, ...(left <= 30 ? { left } : {}) };
    }
    const next = iv.find(([a]) => a > m);
    if (!next) return { open: false, opens: null };
    const off = Math.floor(next[0] / 1440);
    return { open: false, opens: fmt(next[0]), day: off === 0 ? '' : off === 1 ? 'morgen' : NL[(d + off) % 7] };
  }

  function label(st) {
    if (!st) return '';
    if (st.always) return '24 uur open';
    if (st.open) return `open tot ${st.until}` + (st.soon ? `, nog ${st.left} min` : '');
    if (!st.opens) return 'dicht';
    return `dicht, opent ${st.day ? st.day + ' ' : ''}om ${st.opens}`;
  }

  const API = { parse, status, label };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Hours = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
