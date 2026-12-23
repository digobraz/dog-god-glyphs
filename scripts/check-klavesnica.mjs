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
 *       npm run check:klavesnica -- --cesty         len formuláre za viacerými krokmi (`CESTY`, ~1 min) · jednu: --len vylet
 *       --base http://localhost:8080  použiť bežiaci dev server (inak vlastný na 8094) · --plytko = bez klikania
 *       --foto <priečinok>  snímka každého nálezu · STRAZ_SKUSKA=1 = vypne strážcu poľa, MUSÍ zasvietiť
 *       --stav <súbor>  hotové prihlásenie (storageState) — dva behy naraz by si jednorazový token zobrali navzájom
 * Beží proti DEV Supabase, zápisy sú zablokované. Výstup: 0 čisté · 1 nález alebo neprejdená cesta · 2 stráž nebežala.
 */
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { setriCloudinary, restZPamate } from './setri-cloudinary.mjs';

const ARGS = process.argv.slice(2);
const arg = (k) => { const i = ARGS.indexOf(k); return i >= 0 ? ARGS[i + 1] : undefined; };
const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FOTO = arg('--foto'), PLYTKO = ARGS.includes('--plytko'), SKUSKA = process.env.STRAZ_SKUSKA === '1';
const OKNA = [{ w: 402, h: 874, kb: 336 }, { w: 375, h: 667, kb: 260, klik: true }]; // appka na celý displej: iPhone 17 Pro · iPhone SE
// WEB má menej miesta, časť okna berie lišta prehliadača (23. 12. 2026): Safari na bežnom iPhone · Chrome na Androide 360×800 (Samsung A).
// Len verejné obrazovky (registrácia, prihlásenie), členská časť sa na webe v telefóne neotvára.
const OKNA_WEB = [{ w: 402, h: 730, kb: 300 }, { w: 360, h: 672, kb: 290 }];
const LEN = arg('--len')?.split(','), LEN_CESTY = ARGS.includes('--cesty');
const ROUTES = LEN_CESTY ? [] : LEN?.filter((x) => x.startsWith('/')) ?? [
  '/login', '/join', '/heroglyph/name', '/heroglyph/email', '/heroglyph/owner-info', '/heroglyph/reveal', '/heroglyph/breed', '/join/you', '/pack', '/pack/me', '/pack/profile/edit', '/pack/profile',
  '/pack/dogs', '/pack/dogs/dogid', '/pack/dogs/chronicle', '/pack/map', '/pack/map/triplist', '/pack/add', '/pack/add/trip',
  '/pack/sniffer', '/pack/ainubis', '/pack/ainubis?plane=chat', '/pack/bazaar/new', '/pack/sos/new', '/pack/sos/nasiel', '/pack/sos/karticka',
  '/pack/sos/nebezpecenstvo/podnet', '/pack/sos/nebezpecenstvo/otrava', '/pack/sos/nebezpecenstvo/tyranie/miesto', '/pack/sos/nebezpecenstvo/priroda',
  '/pack/staviame', '/pack/nature',
];
// ── CESTY (22. 12. 2026): formuláre, ku ktorým sa ide cez viac krokov ──────────────────────────────────────────────
// Klikanie naslepo (`prejdi`) sa k nim nedostane: zápis výletu chce bod na mape, DOG ID je 30 otázok za sebou.
// Krok = selektor, na ktorý sa ťukne, alebo: { pis, co } vyplň pole, bez ktorého to ďalej nepustí · { mapa: [x, y], kym } približuj
// a ťukaj do mapy, kým sa neukáže `kym` · { dookola, krat } ťukaj na to isté, kým to na obrazovke je · { odkaz, plus } otvor adresu
// z odkazu a pridaj príponu. Po KAŽDOM kroku sa zmerajú polia, ktoré pribudli.
// `poli` = koľko ich cesta musí zmerať. Premenované tlačidlo tak zhodí stráž („cesta sa neprešla“), nie potichu zmenší meranie.
const PLUS = 'button[aria-label="Pridať"] >> nth=-1', CLANOK = '/pack/map/svk/gacovska-skala-slovensky-raj';
const CESTY = [
  { meno: 'zapis-dna', routa: '/pack', poli: 3, kroky: [PLUS, '.att-entry-row:has-text("Zapísať deň")', '.zd-tile:has-text("Míľnik")', '.zd-tile:has-text("Váha")', '.zd-wfield'] },
  { meno: 'vylet', routa: '/pack/add/trip', poli: 7, kroky: ['.att-entry-row:has-text("Pridať výlet")', '.atl-tile:has-text("Návšteva")', '.atl-chip--own', '.atl-chip:has-text("Park")', '.btn-gold:has-text("Ďalej")',
    { mapa: [187, 300], kym: '.trp-dbar-done' }, '.trp-dbar-done', '.atl-nrow:has-text("Tip")', { mapa: [187, 300], kym: '.mna-body' }, '.mna-close', '.trp-dbar-done:has-text("Pokračovať")',
    { pis: 'input.atl-input >> nth=0', co: 'Skúška stráže' }, '.atl-toggle-btn:has-text("Nepamätám")', '.atl-chip:has-text("Prechádzka")', '.btn-gold:has-text("Ďalej")', '.atl-expand'] },
  { meno: 'podujatie', routa: '/pack/map', poli: 5, kroky: ['.trp-planepill', 'button:has-text("Podujatia")', PLUS, '.att-entry-row:has-text("Podujatie")', '.aev-pill:has-text("Našiel som")'] },
  { meno: 'prispevok', routa: '/pack', poli: 2, kroky: [PLUS, '.att-entry-row:has-text("Pridať príspevok")', '[role="dialog"] button:has-text("Ďalej")'] },
  { meno: 'uprava-vyletu', routa: CLANOK, poli: 1, kroky: ['.pta-edit'] },
  { meno: 'hodnotenie', routa: CLANOK, poli: 1, kroky: ['.tcm-btn-brandgold'] },
  { meno: 'komentar', routa: CLANOK, poli: 1, kroky: ['.tcm-tab:has-text("Komentáre")'] },
  { meno: 'problem', routa: CLANOK, poli: 1, kroky: ['.pta-problem'] },
  { meno: 'upozornenie-pri-vylete', routa: CLANOK, poli: 1, kroky: ['.pta-mapadd', '.np-item:has-text("Upozornenie")', { mapa: [187, 300], kym: '.mna-body' }] },
  { meno: 'pribeh', routa: '/pack/map/svk/stefanikova-magistrala', poli: 4, kroky: ['.pta-walkedrow', '[role="menuitem"]:has-text("Napísať príbeh")'] },
  { meno: 'dogid', routa: '/pack/dogs/quiz/base', poli: 15, kroky: ['.dfl-noteb', { dookola: '.dfl-skip', krat: 45 }] },
  { meno: 'karticka', routa: '/pack/dogs', poli: 4, kroky: [{ odkaz: 'a[href^="/pack/dogs/"]', plus: '/karticka' }] },
  { meno: 'klinika', routa: '/pack/klinika/vetline-24h-bratislava', poli: 1, kroky: ['.kl-invite'] },
  { meno: 'znacka', routa: '/pack/map', poli: 2, kroky: [PLUS, '.att-entry-row:has-text("Rýchly odkaz")', '.np-item:has-text("Tip")', { mapa: [187, 480], kym: '.mna-body' }, '.mnk-tile:has-text("Unikát")'] },
  { meno: 'pawmate', routa: '/pack/profile/edit', poli: 5, kroky: ['.pe-ghb:has-text("Moja svorka")', '.pe-addbtn'] },
  { meno: 'termin', routa: '/pack/dogs', poli: 1, kroky: ['.dv2-tab:has-text("Kalendár")', 'button:has-text("Pridať termín")', '.pk-pill:has-text("Iné")'] },
].filter((c) => LEN_CESTY || !LEN || LEN.includes(c.meno));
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
    tuk(id) {
      const e = document.querySelector(`[data-kl="${id}"]`); if (!e) return false; document.activeElement?.blur?.();
      // `instant`: <html> má v index.css plynulé rolovanie, poloha hneď po posune by bola ešte stará a pole by sa ticho preskočilo.
      // Spodok obrazu je najhorší prípad; keď tam na poli niečo leží (lišta), človek si ho posunie vyššie a ťukne tam.
      const volne = (block) => { e.scrollIntoView({ block, behavior: 'instant' }); const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + r.height / 2, innerHeight - 4)); return !h || h === e || h.contains(e) || e.parentElement.contains(h) || !!h.closest('.dev-nav,nav'); };
      if (!volne('end') && !volne('center')) return false; // leží pod iným oknom — človek naň nemá ako ťuknúť
      e.focus({ preventScroll: true }); return document.activeElement === e;
    },
    zmeraj(id) {
      const e = document.querySelector(`[data-kl="${id}"]`); if (!e || document.activeElement !== e) return null;
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2, dno = innerHeight - up; let vidno = 0;
      // Ikonka či počítadlo V POLI nie je prekážka. Tlačidlo v tom istom rodičovi áno (e-mail pri registrácii, 23. 12. 2026): do 23. 12. sa rátalo ako viditeľné pole.
      const vPoli = (h) => { let n = h; while (n.parentElement && !n.parentElement.contains(e)) n = n.parentElement; const q = n.getBoundingClientRect(); return e.parentElement.contains(h) && q.top >= r.top - 4 && q.bottom <= r.bottom + 4; };
      for (let y = Math.ceil(r.top); y < r.bottom; y += 2) { if (y < 0 || y >= dno) continue; const h = document.elementFromPoint(x, y); if (h && (h === e || e.contains(h) || h.contains(e) || vPoli(h))) vidno += 2; }
      return { vidno, vyska: Math.round(r.height), top: Math.round(r.top), dno, kb: up };
    },
  };
};

const zle = (m) => m && m.kb > 0 && m.vidno < Math.min(m.vyska * 0.9, 44);
const nalezy = [], merane = new Set(), padli = [], neprejdene = [], znova = [];

async function polia(p, okno, route, cesta, seen, moje) {
  for (const f of await p.evaluate(() => window.__kl.polia())) {
    if (seen.has(f.sig)) continue; seen.add(f.sig);
    let m = null;
    for (let pokus = 0; pokus < 2; pokus++) { // nález musí potvrdiť druhý ťuk: panel, ktorý sa medzitým otvoril, nie je klávesnica
      if (pokus) { await p.evaluate(() => document.activeElement?.blur?.()); await p.waitForTimeout(700); }
      m = null; if (!(await p.evaluate((id) => window.__kl.tuk(id), f.id))) break;
      for (let t = 0; t < 13; t++) { await p.waitForTimeout(200); m = await p.evaluate((id) => window.__kl.zmeraj(id), f.id); if (t >= 5 && !zle(m)) break; } // klávesnica 250 ms + dosadnutie + plynulý posun, najviac 2,6 s
      if (!zle(m)) break;
    }
    if (!m || !m.kb) continue;
    merane.add(`${route} ${f.sig}`); moje?.add(f.sig);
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
    if (!PLYTKO && okno.klik) for (let kolo = 0; kolo < 35; kolo++) { // klikanie len na menšom telefóne, kde je miesta najmenej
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

/** Prejde CESTU krok za krokom a po každom zmeria, čo pribudlo. Vráti dôvod, prečo sa neprešla, alebo ''. */
async function cesta(ctx, base, okno, c) {
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const seen = new Set(), moje = new Set(); let kde = 'načítanie'; // `moje` = zmerané v TOMTO pokuse; do 23. 12. opakovanie rátalo len polia nové od prvého, takže neprešlo nikdy
  const vidno = (sel) => p.locator(sel).first().isVisible().catch(() => false);
  const zmeraj = (po) => polia(p, okno, `${c.meno} ${c.routa}`, po, seen, moje);
  const pocet = () => moje.size;
  try {
    await p.goto(base + c.routa, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await p.waitForFunction(() => document.querySelectorAll('button,input').length > 0, null, { timeout: 15000 }); await p.waitForTimeout(1200);
    for (const [i, k] of c.kroky.entries()) {
      kde = typeof k === 'string' ? k : JSON.stringify(k);
      await p.evaluate(() => document.activeElement?.blur?.()); await p.waitForTimeout(180); // klávesnica dole, inak by tlačidlo ležalo pod ňou
      if (typeof k === 'string') await p.locator(`${k} >> visible=true`).first().click(i ? {} : { timeout: 25000 }); // viditeľná: tá istá vec býva v kóde aj pre PC, skrytá · prvý krok čaká na studený server
      else if (k.pis) await p.locator(k.pis).fill(k.co);
      else if (k.odkaz) { const h = await p.locator(k.odkaz).first().getAttribute('href'); await p.goto(base + h + k.plus, { waitUntil: 'domcontentloaded', timeout: 30000 }); await p.waitForTimeout(1500); }
      else if (k.mapa) {
        await p.mouse.move(...k.mapa);
        for (let i = 0; i < 14 && !(await vidno(k.kym)); i++) { if (i < 9) await p.mouse.wheel(0, -900); await p.waitForTimeout(380); if (i > 3) { await p.touchscreen.tap(...k.mapa); await p.waitForTimeout(350); } }
        if (!(await vidno(k.kym))) throw new Error('bod na mape sa nepoložil');
      } else for (let i = 0; i < k.krat && (await vidno(k.dookola)); i++) { await p.locator(k.dookola).first().click(); await p.waitForTimeout(260); await zmeraj(`${i + 1}. otázke`); await p.evaluate(() => document.activeElement?.blur?.()); }
      await p.waitForTimeout(450); await zmeraj(kde.slice(0, 60));
    }
    for (let i = 0; i < 10 && pocet() < c.poli; i++) { await p.waitForTimeout(800); await zmeraj('dočítaní'); } // formulár sa ešte načítava
    const n = pocet();
    console.log(`· cesta ${c.meno} — ${c.kroky.length} krokov, polí ${n}`);
    if (n < c.poli && FOTO) await p.screenshot({ path: path.join(FOTO, `cesta-${c.meno}.png`) }).catch(() => {});
    return n < c.poli ? `zmerala ${n} polí, má ich byť aspoň ${c.poli}` : '';
  } catch (e) { if (FOTO) await p.screenshot({ path: path.join(FOTO, `cesta-${c.meno}.png`) }).catch(() => {}); return `krok ${kde}: ${e.message.split('\n')[0].slice(0, 110)}`; }
  finally { await p.close().catch(() => {}); }
}

const base = await ensureServer().catch((e) => { console.log('✗', e.message); process.exit(2); });
const b = await chromium.launch();
const prihlas = await b.newContext(); let state = arg('--stav');
// Bez `.env.development` by dev-login.sh vyrobil prihlásenie do OSTREJ databázy a vite by ju aj čítal.
if (!state && !/^VITE_SUPABASE_PROJECT_ID="?exudmpzfjvowhudjjvhj/m.test(existsSync(path.join(WEB, '.env.development')) ? readFileSync(path.join(WEB, '.env.development'), 'utf8') : '')) { console.log('✗ chýba .env.development s DEV projektom — do ostrej databázy sa neprihlasujem'); await b.close(); process.exit(2); }
if (!state) try {
  const link = execFileSync('bash', [path.join(WEB, '../../scripts/dev-login.sh'), 'hekthorsk@gmail.com', new URL(base).port], { env: { ...process.env, DEV_LOGIN_PRINT: '1' }, encoding: 'utf8' }).trim().split('\n').pop();
  const p = await prihlas.newPage(); await p.goto(link); await p.waitForURL(/\/pack/, { timeout: 25000 }); await p.waitForTimeout(1500); state = await prihlas.storageState();
} catch (e) { console.log('✗ prihlásenie do DEV zlyhalo:', String(e.message).split('\n')[0]); await b.close(); process.exit(2); }

const praca = [...CESTY.map((c) => [c, OKNA[1]]), ...ROUTES.flatMap((r) => [...OKNA, ...(r.startsWith('/pack') ? [] : OKNA_WEB)].map((o) => [r, o]))]; // cesty len na menšom telefóne, kde je miesta najmenej
const ctxs = new Map();
for (const o of [...OKNA, ...OKNA_WEB]) {
  const verejne = async (st) => {
    const c = await b.newContext({ viewport: { width: o.w, height: o.h }, hasTouch: true, isMobile: true, locale: 'sk-SK', ...(st ? { storageState: st } : {}) });
    await setriCloudinary(c);
    await c.route(/posthog|googletagmanager|\/functions\/v1\/|api\.cloudinary|stripe\.com|maptiles/, (r) => r.abort());
    await c.route(/\/rest\/v1\//, (r) => { // len čítanie: zápis do DEV by po klikaní ostal ležať
      if (restZPamate(r)) return; // zoznam zvitkov (~1 MB) raz za beh, nie na každej karte (lock spotreba.md A6)
      const q = r.request();
      if (/^(GET|HEAD|OPTIONS)$/.test(q.method()) || /\/rpc\/(get|list|feed|my|post_social|vault_scroll|search|find|is_|has_|human|pack_|devotion_today)/.test(q.url())) return r.fallback();
      return r.abort();
    });
    await c.addInitScript(IN_PAGE, { kb: o.kb, skuska: SKUSKA });
    return c;
  };
  ctxs.set(o, { pack: await verejne(state), web: await verejne(null) });
}
const t0 = Date.now();
await Promise.all(Array.from({ length: 6 }, async () => { // 6 kariet naraz, viac by Mac spomalilo a merania rozhádzalo
  for (let j = praca.shift(); j; j = praca.shift()) { const [r, o] = j;
    if (r.kroky) { const d = await cesta(ctxs.get(o).pack, base, o, r); if (d) znova.push([r, o, d]); continue; }
    await prejdi(ctxs.get(o)[r.startsWith('/pack') ? 'pack' : 'web'], base, o, r); }
}));
// Neprejdená cesta sa opakuje AŽ NA KONCI A SAMA (23. 12. 2026): prvá nočná stráž hlásila kartičku a zápis dňa, lebo sa DEV databáza
// práve skúšala inde. Druhý pokus hneď potom narazil na to isté. Čo neprejde ani tu, je nález.
for (const [r, o, prvy] of znova) {
  console.log(`· cesta ${r.meno} opakujem samu (prvý raz: ${prvy})`);
  const d = await cesta(ctxs.get(o).pack, base, o, r); if (d) neprejdene.push(`${r.meno} (${r.routa}) — ${d}`);
}
await b.close(); stop();
padli.forEach((x) => console.log('⚠️ nedobehlo:', x));
nalezy.forEach((x) => console.log('✗', x));
neprejdene.forEach((x) => console.log('✗ cesta sa neprešla:', x));
const zlych = nalezy.length + neprejdene.length;
console.log(`${zlych ? '✗' : '✓'} klávesnica: ${merane.size} polí (${ROUTES.length} rout, okná ${[...OKNA, ...OKNA_WEB].map((o) => `${o.w}×${o.h}`).join(' ')}, ${CESTY.length} ciest), zakrytých ${nalezy.length}, neprejdených ciest ${neprejdene.length} · ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(zlych ? 1 : merane.size ? 0 : 2);
