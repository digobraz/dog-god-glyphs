#!/usr/bin/env node
/**
 * STRÁŽ „VIDÍM, ČO PÍŠEM“ (22. 12. 2026) — `npm run check:klavesnica`
 *
 * Matej 22. 12.: *„kliknem míľnik a mám písať… nevidím čo píšem! … aj každú takúto možnosť skontroluj,
 * aby človek vždy videl čo píše“*. Opravuje to `src/lib/vidnoPole.ts`, toto ho meria — vlastným meraním, nie jeho kódom.
 *
 * AKO: klávesnica iPhonu sa napodobní (okno ostane, `visualViewport` sa zmenší o jej výšku — tak to robí appka).
 * Na každej routine nájde textové polia, naklikne tlačidlá, ktoré nejaké odkryjú, každé pole posunie na SPODOK obrazu
 * (najhorší prípad), ťukne doň a po dosadnutí klávesnice zisťuje bod po bode, koľko poľa je naozaj vidno.
 *
 * Beh:  npm run check:klavesnica                     všetky routy (v session NA POZADÍ, minúty)
 *       npm run check:klavesnica -- --len /pack/me   len vymenované (čiarkou) — po zásahu do formulára
 *       --base http://localhost:8080  použiť bežiaci dev server (inak vlastný na 8094) · --plytko = bez klikania
 *       --foto <priečinok>  snímka každého nálezu · STRAZ_SKUSKA=1 = vypne strážcu poľa, MUSÍ zasvietiť
 *       --stav <súbor>  hotové prihlásenie (storageState) — dva behy naraz by si jednorazový token zobrali navzájom
 * Beží proti DEV Supabase, zápisy sú zablokované. Výstup: 0 čisté · 1 nález · 2 stráž nebežala.
 */
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setriCloudinary, restZPamate } from './setri-cloudinary.mjs';

const ARGS = process.argv.slice(2);
const arg = (k) => { const i = ARGS.indexOf(k); return i >= 0 ? ARGS[i + 1] : undefined; };
const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FOTO = arg('--foto'), PLYTKO = ARGS.includes('--plytko'), SKUSKA = process.env.STRAZ_SKUSKA === '1';
const OKNA = [{ w: 402, h: 874, kb: 336 }, { w: 375, h: 667, kb: 260 }]; // iPhone 17 Pro · iPhone SE
const ROUTES = arg('--len')?.split(',') ?? [
  '/login', '/join', '/heroglyph/name', '/heroglyph/email', '/heroglyph/owner-info', '/heroglyph/reveal', '/heroglyph/breed', '/join/you', '/pack', '/pack/me', '/pack/profile/edit', '/pack/profile',
  '/pack/dogs', '/pack/dogs/dogid', '/pack/dogs/chronicle', '/pack/map', '/pack/map/triplist', '/pack/add', '/pack/add/trip',
  '/pack/sniffer', '/pack/ainubis', '/pack/ainubis?plane=chat', '/pack/bazaar/new', '/pack/sos/new', '/pack/sos/nasiel', '/pack/sos/karticka',
  '/pack/sos/nebezpecenstvo/podnet', '/pack/sos/nebezpecenstvo/otrava', '/pack/sos/nebezpecenstvo/tyranie/miesto', '/pack/sos/nebezpecenstvo/priroda',
  '/pack/staviame', '/pack/nature',
];
const NEKLIKAJ = /sign ?out|log ?out|odhl|delete|zmaž|vymaž|remove|odstr|zruš|pay\b|zaplat|stripe|odosla|send|publish|zverejn|uložiť|save$|share|zdieľ/i;
const PISE = /prida|vytvor|nov[ýéá]|zapís|napís|odpove|koment|uprav|hľada|vlastn|míľnik|váha|poznám|iné|add|create|write|edit|search|milestone|weight/i;

let server = null;
const up = async (b) => { try { return (await fetch(b + '/', { signal: AbortSignal.timeout(2000) })).ok; } catch { return false; } };
async function ensureServer() {
  if (arg('--base')) return arg('--base').replace(/\/$/, '');
  const base = 'http://localhost:8094';
  if (await up(base)) return base;
  server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '8094', '--strictPort'], { cwd: WEB, env: { ...process.env, VITE_PACK_FULL: 'true' }, stdio: 'ignore', detached: true });
  for (let i = 0; i < 60; i++) { if (await up(base)) return base; await new Promise((r) => setTimeout(r, 1000)); }
  throw new Error('vite na 8094 nenaštartoval do 60 s');
}
const stop = () => { if (server) try { process.kill(-server.pid); } catch { /* už nebeží */ } };
process.on('exit', stop);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { console.log(`✗ stráž PRERUŠENÁ (${s}) — nie je to nález`); stop(); process.exit(2); });

const IN_PAGE = ({ kb, skuska }) => {
  try { localStorage.setItem('dogypt_consent', JSON.stringify({ analytics: false, marketing: false, v: 1, ts: Date.now() })); } catch { /* bez úložiska */ }
  // Registrácia bez stavu presmeruje na prvý krok — dev seed (lib/devSeed.ts) ju pustí na každú obrazovku.
  try { if (location.pathname.startsWith('/heroglyph')) localStorage.setItem('dogypt-dev-seed', JSON.stringify({ dogName: 'HEKTHOR', email: '', packNumber: 73, lifeStatus: 'alive', extraDogs: 0, photoUrl: '/icons/ainubis-pes.webp', photoLabel: 'stráž', popup: null, ts: Date.now() })); } catch { /* bez úložiska */ }
  window.open = () => null; window.alert = () => {}; window.confirm = () => false;
  // ── napodobnená klávesnica: okno stojí, viditeľná časť sa skráti (Capacitor resize:'none', Safari)
  const vv = new EventTarget(); let up = 0;
  for (const [k, f] of Object.entries({ height: () => innerHeight - up, width: () => innerWidth, offsetTop: () => 0, offsetLeft: () => 0, pageTop: () => scrollY, pageLeft: () => scrollX, scale: () => 1 })) Object.defineProperty(vv, k, { get: f });
  if (skuska) { const add = document.addEventListener.bind(document); document.addEventListener = (t, f, o) => (/^focus(in|out)$/.test(t) && String(f).includes('isField') ? undefined : add(t, f, o)); }
  Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
  const NOT = /^(checkbox|radio|file|button|submit|reset|range|color|image|hidden|date|time|month|week|datetime-local)$/;
  const text = (e) => e && e.getAttribute?.('aria-hidden') !== 'true' && !e.disabled && !e.readOnly && (e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && !NOT.test(e.type)));
  const set = (px) => { if (px !== up) { up = px; vv.dispatchEvent(new Event('resize')); } };
  addEventListener('focusin', (e) => { if (text(e.target)) setTimeout(() => text(document.activeElement) && set(kb), 250); }, true);
  addEventListener('focusout', () => setTimeout(() => { if (!text(document.activeElement)) set(0); }, 120), true);
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 12 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  const name = (e) => (e.getAttribute('aria-label') || e.placeholder || e.name || e.closest('label')?.innerText || e.className || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 46);
  window.__kl = {
    polia: () => [...document.querySelectorAll('input,textarea')].filter((e) => text(e) && vis(e)).map((e, i) => { e.dataset.kl ??= `${Date.now()}-${i}-${Math.random()}`; return { id: e.dataset.kl, meno: name(e), sig: `${e.tagName}|${e.className}|${name(e)}` }; }),
    klik: () => [...document.querySelectorAll('button,[role="button"],[role="tab"],summary')].filter((e) => vis(e) && !e.disabled).map((e, i) => { e.dataset.klb = String(i); return { i, okno: !!e.closest('[role="dialog"],.ppu-sheet'), meno: (e.getAttribute('aria-label') || e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), sig: `${e.className}` }; }),
    tuk(id) { const e = document.querySelector(`[data-kl="${id}"]`); if (!e) return false; document.activeElement?.blur?.(); e.scrollIntoView({ block: 'end' }); const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + r.height / 2, innerHeight - 4)); if (h && h !== e && !h.contains(e) && !e.parentElement.contains(h) && !h.closest('.dev-nav,nav')) { e.dataset.klZakryte = '1'; return false; } /* leží pod iným oknom — človek naň nemá ako ťuknúť */ e.focus({ preventScroll: true }); return document.activeElement === e; },
    zmeraj(id) {
      const e = document.querySelector(`[data-kl="${id}"]`); if (!e || document.activeElement !== e) return null;
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2, dno = innerHeight - up; let vidno = 0;
      for (let y = Math.ceil(r.top); y < r.bottom; y += 2) { if (y < 0 || y >= dno) continue; const h = document.elementFromPoint(x, y); if (h && (h === e || e.contains(h) || h.contains(e) || e.parentElement.contains(h))) vidno += 2; }
      return { vidno, vyska: Math.round(r.height), top: Math.round(r.top), dno, kb: up };
    },
  };
};

const zle = (m) => m && m.kb > 0 && m.vidno < Math.min(m.vyska * 0.9, 44);
const nalezy = [], merane = new Set(), padli = [];

async function polia(p, okno, route, cesta, seen) {
  for (const f of await p.evaluate(() => window.__kl.polia())) {
    if (seen.has(f.sig)) continue; seen.add(f.sig);
    if (!(await p.evaluate((id) => window.__kl.tuk(id), f.id))) continue;
    let m = null; // klávesnica 250 ms + dosadnutie + plynulý posun; čakáme na výsledok, najviac 2,6 s
    for (let t = 0; t < 13; t++) { await p.waitForTimeout(200); m = await p.evaluate((id) => window.__kl.zmeraj(id), f.id); if (t >= 5 && !zle(m)) break; }
    if (!m || !m.kb) continue;
    merane.add(`${route} ${f.sig}`);
    if (zle(m)) {
      nalezy.push(`${route} · ${okno.w}×${okno.h}${cesta ? ` · po „${cesta}“` : ''} · pole „${f.meno}“ — vidno ${m.vidno} z ${m.vyska} px (pole od ${m.top}, klávesnica od ${m.dno})`);
      if (FOTO) await p.screenshot({ path: path.join(FOTO, `nalez-${nalezy.length}.png`) });
    }
  }
}

async function prejdi(ctx, base, okno, route) {
  const p = await ctx.newPage(); p.setDefaultTimeout(6000);
  const nacitaj = async () => { await p.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 30000 }); await p.waitForFunction(() => document.querySelectorAll('button,input').length > 0, null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1600); };
  const seen = new Set(), kliknute = new Set();
  try {
    await nacitaj(); await polia(p, okno, route, '', seen);
    if (!PLYTKO && okno.h < 700) for (let kolo = 0; kolo < 35; kolo++) { // klikanie len na menšom telefóne, kde je miesta najmenej
      // Jedno meno a trieda = raz. Najprv tlačidlá v otvorenom okne, potom tie, čo sľubujú písanie, zvyšok nakoniec.
      const rad = (x) => (x.okno ? 0 : PISE.test(x.meno) ? 1 : 2);
      const b = (await p.evaluate(() => window.__kl.klik())).filter((x) => !kliknute.has(x.sig + x.meno) && !NEKLIKAJ.test(x.meno)).sort((x, y) => rad(x) - rad(y))[0];
      if (!b) break;
      kliknute.add(b.sig + b.meno);
      const url = p.url(), pred = await p.evaluate(() => window.__kl.polia().length);
      await p.evaluate((i) => document.querySelector(`[data-klb="${i}"]`)?.click(), b.i).catch(() => {});
      await p.waitForTimeout(550);
      if (p.url().split('?')[0] !== url.split('?')[0]) { await nacitaj(); continue; }
      if ((await p.evaluate(() => window.__kl.polia().length)) !== pred || pred) await polia(p, okno, route, b.meno, seen);
    }
  } catch (e) { padli.push(`${route} ${okno.w}: ${e.message.split('\n')[0].slice(0, 120)}`); }
  await p.close().catch(() => {});
  console.log(`· ${route} ${okno.w}×${okno.h} — klikov ${kliknute.size}, polí ${seen.size}`);
}

const base = await ensureServer().catch((e) => { console.log('✗', e.message); process.exit(2); });
const b = await chromium.launch();
const prihlas = await b.newContext(); let state = arg('--stav');
if (!state) try {
  const link = execFileSync('bash', [path.join(WEB, '../../scripts/dev-login.sh'), 'hekthorsk@gmail.com', new URL(base).port], { env: { ...process.env, DEV_LOGIN_PRINT: '1' }, encoding: 'utf8' }).trim().split('\n').pop();
  const p = await prihlas.newPage(); await p.goto(link); await p.waitForURL(/\/pack/, { timeout: 25000 }); await p.waitForTimeout(1500); state = await prihlas.storageState();
} catch (e) { console.log('✗ prihlásenie do DEV zlyhalo:', String(e.message).split('\n')[0]); await b.close(); process.exit(2); }

const praca = ROUTES.flatMap((r) => OKNA.map((o) => [r, o]));
const ctxs = new Map();
for (const o of OKNA) {
  const verejne = async (st) => {
    const c = await b.newContext({ viewport: { width: o.w, height: o.h }, hasTouch: true, isMobile: true, locale: 'sk-SK', ...(st ? { storageState: st } : {}) });
    await setriCloudinary(c);
    await c.route(/posthog|googletagmanager|\/functions\/v1\/|api\.cloudinary|stripe\.com|maptiles/, (r) => r.abort());
    await c.route(/\/rest\/v1\//, (r) => { // len čítanie: zápis do DEV by po klikaní ostal ležať
      const q = r.request();
      if (/^(GET|HEAD|OPTIONS)$/.test(q.method()) || /\/rpc\/(get|list|feed|my|post_social|vault_scroll|search|find|is_|has_|human|pack_)/.test(q.url())) return r.fallback();
      return r.abort();
    });
    await c.addInitScript(IN_PAGE, { kb: o.kb, skuska: SKUSKA });
    return c;
  };
  ctxs.set(o, { pack: await verejne(state), web: await verejne(null) });
}
const t0 = Date.now();
await Promise.all(Array.from({ length: 6 }, async () => { // 6 kariet naraz, viac by Mac spomalilo a merania rozhádzalo
  for (let j = praca.shift(); j; j = praca.shift()) { const [r, o] = j; await prejdi(ctxs.get(o)[r.startsWith('/pack') ? 'pack' : 'web'], base, o, r); }
}));
await b.close(); stop();
padli.forEach((x) => console.log('⚠️ nedobehlo:', x));
nalezy.forEach((x) => console.log('✗', x));
console.log(`${nalezy.length ? '✗' : '✓'} klávesnica: ${merane.size} polí na ${ROUTES.length} routách × ${OKNA.length} okná, zakrytých ${nalezy.length} · ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(nalezy.length ? 1 : merane.size ? 0 : 2);
