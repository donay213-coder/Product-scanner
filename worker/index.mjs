// Begin van de eigen server zoals Cloudflare hem uit deze map bouwt (zie wrangler.jsonc): alles uit bol-worker.mjs, plus de meldingen en de gedeelde prijzen.
// Plak je de server met de hand in Cloudflare, gebruik dan bol-worker.mjs: dan werkt alles behalve de meldingen en het delen van prijzen.
import app, { Lijst } from './bol-worker.mjs';
import { Melding, meldingRoute } from './melding.mjs';
import { Prijzen, prijzenRoute } from './prijzen.mjs';

export { Lijst, Melding, Prijzen };
export default {
  async fetch(request, env = {}, ctx) {
    const path = new URL(request.url).pathname;
    if (path === '/prijzen') return prijzenRoute(request, env);
    return path === '/melding' || path.startsWith('/melding/') ? meldingRoute(request, env, path) : app.fetch(request, env, ctx);
  },
};
