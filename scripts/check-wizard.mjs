#!/usr/bin/env node
// STRÁŽ PREHLIADKY — každá routa `/pack` v `App.tsx` musí mať v registri `wizSteps.ts`
// rozhodnutie (kroky · čaká · nehodí sa). Nová funkcia bez rozhodnutia = červená.
// Matej 6. 10. 2026: „pipeline wizarda … aby sme vždy vedeli doplniť nového pri novej funkcii".
//
//   npm run check:wizard          → kontrola (exit 1 pri chybe)
//   npm run check:wizard -- --mapa → vypíše mapu obrazovka × kôš × stav × kroky
//   Naživo ako nový človek (mobil, PC): `node scripts/skuska-prehliadka.mjs` z koreňa DOGYPT.
//
// Kontroluje aj opačný smer: vzor v registri, ktorý v App.tsx už nie je (mŕtvy riadok),
// kotvu kroku, ktorá vo `wizAnchors.ts` nie je, a duplicitné ID krokov.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mapa = process.argv.includes('--mapa');

const out = await build({
  entryPoints: [join(root, 'src/components/pack/wizSteps.ts')],
  bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent',
  // Mimo Vite `import.meta.env` neexistuje — bez tohto stráž padla skôr, než niečo zmerala (22. 12. 2026).
  define: { 'import.meta.env': '{"MODE":"production","DEV":false,"PROD":true}' },
});
const mod = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const { WIZ_SCREENS, KOMNATY } = mod;

const app = readFileSync(join(root, 'src/App.tsx'), 'utf8');
import { execFileSync } from 'node:child_process';
// Register krokov sa nepočíta: trieda, ktorú pozná už len on, je práve tá stratená.
const srcHas = (cls) => { try { execFileSync('grep', ['-rqw', '--include=*.tsx', '--include=*.ts', '--exclude=wizSteps.ts', '--exclude=wizAnchors.ts', cls, join(root, 'src')]); return true; } catch { return false; } };
const WIZ = readFileSync(join(root, 'src/components/pack/wizAnchors.ts'), 'utf8');
const menoKotvy = (id) => WIZ.match(new RegExp(`(\\w+): '${id}'`))?.[1];
const routes = [...new Set([...app.matchAll(/<Route\s+path="(\/pack[^"]*)"/g)].map((m) => m[1]))];
const inReg = new Map();
for (const s of WIZ_SCREENS) for (const r of s.routes) inReg.set(r, s);

const zle = [];
for (const r of routes) if (!inReg.has(r)) zle.push(`🔴 routa bez rozhodnutia: ${r}  → pridaj riadok do wizSteps.ts (kroky / caka / nie + why)`);
for (const [r] of inReg) if (!routes.includes(r)) zle.push(`🔴 mŕtvy riadok v registri: ${r} (v App.tsx už nie je)`);
const ids = new Set();
for (const s of WIZ_SCREENS) {
  if (s.status === 'nie' && !s.why) zle.push(`🔴 ${s.key}: „nie" bez dôvodu (why)`);
  if (s.status === 'kroky' && !s.steps.length) zle.push(`🔴 ${s.key}: status „kroky" bez krokov`);
  for (const st of s.steps) {
    if (ids.has(st.id)) zle.push(`🔴 duplicitné id kroku: ${st.id}`);
    ids.add(st.id);
    if (st.on === false) continue;
    if (!st.anchor) zle.push(`🔴 ${st.id}: kotva neexistuje vo wizAnchors.ts`);
    // Kotva `.trieda` = trieda, ktorú si obrazovka nesie sama. Keď ju redizajn zmaže, krok by
    // ticho zmizol (runtime ho preskočí) — tu sa to ozve ešte pred buildom.
    else if (st.anchor.startsWith('.')) for (const c of st.anchor.split(',').map((x) => x.trim().slice(1))) if (!srcHas(c)) zle.push(`🔴 ${st.id}: trieda .${c} už v src/ nie je`);
  }
}

// KOMNATY (to, čo ľudia naozaj vidia od 23. 11. 2026). Či cieľ na obrazovke aj JE, povie až prejdenie: `node scripts/skuska-prehliadka.mjs`
// z koreňa DOGYPT (26. 12. 2026: terč ostal v starom chate, statická kontrola bola zelená a úvod mesiac nikto nedokončil).
let krokov = 0;
for (const k of KOMNATY) {
  const mena = new Set(k.kroky.map((x) => x.id));
  for (const u of k.uci) if (!mena.has(u.uk)) zle.push(`🔴 komnata ${k.id}: položka ${u.id} ukazuje na krok ${u.uk}, ktorý nie je`);
  for (const st of k.kroky) {
    krokov += 1;
    if (ids.has(st.id)) zle.push(`🔴 duplicitné id kroku: ${st.id}`);
    ids.add(st.id);
    if (st.anchor === 'welcome') continue;
    if (st.anchor?.startsWith('.')) { for (const c of new Set([...st.anchor.matchAll(/\.([A-Za-z][\w-]*)/g)].map((m) => m[1]))) if (!srcHas(c)) zle.push(`🔴 ${st.id}: trieda .${c} už v src/ nie je`); }
    else if (!menoKotvy(st.anchor) || !srcHas(`WIZ.${menoKotvy(st.anchor)}`)) zle.push(`🔴 ${st.id}: kotvu ${st.anchor} nenesie žiadny prvok (id={WIZ.…})`);
  }
}

const caka = WIZ_SCREENS.filter((s) => s.status === 'caka');
if (mapa) {
  console.log('obrazovka'.padEnd(14), 'kôš', 'stav'.padEnd(6), 'kroky');
  for (const s of WIZ_SCREENS) {
    const on = s.steps.filter((x) => x.on !== false).length;
    console.log(s.key.padEnd(14), String(s.basket).padEnd(3), s.status.padEnd(6), s.status === 'nie' ? `— ${s.why}` : `${on}/${s.steps.length} zapnutých`);
  }
}
if (zle.length) { console.log(zle.join('\n')); process.exit(1); }
console.log(`✓ prehliadka: ${routes.length} rout /pack, každá má rozhodnutie · ${KOMNATY.length} komnát, ${krokov} krokov`
  + (caka.length ? ` · 🟠 čaká na text: ${caka.map((s) => s.key).join(', ')}` : ''));
