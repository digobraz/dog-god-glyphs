// ODZNAKY POD MENOM — SLUŽOBNÍK + PÚTNIK (25. 10. 2026, len za TEST_BUILD).
// Matej 25. 10.: *„ok daj to von, nech to vidím v appke"*. Schválený vzhľad = nákres
// `plany/nakresy/rebricky/profil.html` + `male.html` (výpočty farieb v `profil.mjs`, funkcia `inject`).
// Zadanie `plany/zadanie-odznaky-sluzobnik-putnik-2026-10-25.md`.
//
// Odznak = AI obrázok (public/icons/pack/rank/) + kapsula s číslom. Kapsula začína v strede odznaku,
// ľavý koniec je rovný a schovaný pod obrázkom; náplň sa ráta z VIDITEĽNEJ časti.
// ⚠️ Číslo sedí v strede viditeľnej časti (`left: s × .48`) — obrázky majú priehľadné okraje,
//    vzorec z boxu klame (merané v prehliadači).
import { useEffect, useState, type CSSProperties } from 'react';
import { APP_NEW } from '@/lib/packFlags';
import { readEvents, appendDogEvents, onDogEventsChange } from '@/lib/dogEvents';
import { PACK_R, PACK_SHADOW, PACK_THEME, PACK_TEXT, PACK_SPACE, FONT_TITLE, FONT_UI } from '@/components/pack/packTheme';
import { LAPIS } from '@/components/pack/navGoldSkin';
import { pluralKey } from '@/lib/plural';
import { PILGRIM_FROM as P_FROM, stepOf, pilgrimColors, pilgrimImg } from '@/lib/packTiers';
import { BrandIcon } from '@/components/pack/BrandIcon';
import { ThinArrow } from '@/components/pack/ThinArrow';
import { useProfile } from './packProfile';
import { BADGE_SHELF_CSS, BadgeShelf, BadgeDetail, badgeCounts, daysWithin, useMyActivity } from './badgeShelf';

/** Odznaky namiesto pilulky DEVOTION + PÚTNIK. Členovia na webe ich nevidia. */
export const RANK_BADGE_ON = APP_NEW;

/* PÚTNIK — 9 stupňov podľa levelu (`levelOf`, body bez zmeny). Smalt odznaku = farba stupňa. */
/* Prahy a farby PÚTNIKA žijú v `lib/packTiers.ts` (od 26. 10. 2026 ich číta aj /map a triplist) — tu sa nepíšu. */

/* SLUŽOBNÍK — číslo = DOKONČENÉ roky so psom (🔒 24. 10.), prvý rok = UČEŇ bez čísla.
 * 8 obrázkov podľa rokov 0–3 · 4–8 · 9–13 · 14–18 · 19–23 · 24–29 · 30–39 · 40+. Súbory sú už
 * zoradené (servant-0 = drevo … servant-7 = svetlo; Matej 8. 11., `plany/nakresy/odznaky-stred-2026-11-08/final-sluzobnik.mjs`). */
const S_FROM = [0, 4, 9, 14, 19, 24, 30, 40];
/** Obrázok štítu Služobníka pre dokončené roky (null = UČEŇ = drevo). Karta dňa ho kreslí na canvas. */
export const servantImg = (years: number | null) => `/icons/pack/rank/servant-${stepOf(S_FROM, Math.max(0, years ?? 0))}.webp`;
/** Zväčšenie obrázka — jedno pre všetky stupne: štít a hovno sedia na spoločnom plátne, top tier je väčší už v obrázku. */
const S_K = [1.7, 1.7, 1.7, 1.7, 1.7, 1.7, 1.7, 1.7];
/** Kde začína kapsula (násobok `--s`) — top tier má krídla, tie by zakryli číslo. */
const S_CP = [-.5, -.5, -.5, -.5, -.5, -.1, -.04, -.02];
/** Aktivita: dni so zápisom za posledných 90 dní; 80+ = plná kapsula a pulz žiary (nákres: 0–100 % ≈ 0–80 dní). */
const ACTIVE_DAYS = 90;
const FULL_DAYS = 80;

/** Šírka náplne: schovaná časť pod odznakom + podiel viditeľnej. */
const fillWidth = (pct: number, skryte = .48) => `calc(var(--s) * ${skryte} + (100% - var(--s) * ${skryte}) * ${Math.max(0, Math.min(100, pct)) / 100})`;

export const RANK_BADGE_CSS = `
.rk{ --s:46px; display:inline-flex; align-items:center; flex:none; padding:0; border:0; background:none; cursor:pointer; }
/* Bez hranatého rámu po ťuku (Matej 25. 10.: *„pri kliknutí na odznaky sa mi vykreslí hranatý obdĺžnik … nechcem to
   tak"*). Rám bol lem pilulky DEVOTION („.me-lv > .on“) — odznak je obdĺžnik, tak z neho vyšla krabica. Aktívny
   odznak nesie biely lem kapsuly („.rk.on .cp“). */
.rk{ -webkit-tap-highlight-color:transparent; }
.me-lv > .rk.on{ box-shadow:none; }
.rk:focus{ outline:none; }
.rk .ic{ width:var(--s); height:var(--s); flex:0 0 auto; position:relative; z-index:2; }
/* Stránka má img{max-width:100%} — bez none sa obrázok nezväčší. */
.rk .ic img{ position:absolute; left:50%; top:50%; width:calc(var(--s) * var(--k, 1.4)); height:auto; max-width:none; max-height:none;
  transform:translate(-50%, -50%); pointer-events:none; }
.rk .cp{ flex:0 0 auto; position:relative; margin-left:calc(var(--s) * var(--cp, -.5)); height:calc(var(--s) * .62); width:calc(var(--s) * 1.6);
  border-radius:0 ${PACK_R.pill}px ${PACK_R.pill}px 0; overflow:hidden; background:linear-gradient(180deg, #1b2350, #0c1030);
  border:1.5px solid rgba(231,196,108,.85); border-left:0; box-shadow:inset 0 2px 4px rgba(0,0,0,.6); }
.rk .fl{ position:absolute; left:0; top:0; bottom:0; border-radius:0 ${PACK_R.pill}px ${PACK_R.pill}px 0; overflow:hidden; }
/* Tekutá náplň: sklenený odlesk hore + prebeh svetla. */
.rk .fl::before{ content:''; position:absolute; left:0; right:6%; top:8%; height:34%; border-radius:${PACK_R.pill}px;
  background:linear-gradient(180deg, rgba(255,255,255,.75), rgba(255,255,255,0)); }
.rk .fl::after{ content:''; position:absolute; top:0; bottom:0; width:40%; left:-40%;
  background:linear-gradient(90deg, transparent, rgba(255,255,255,.45), transparent); animation:rk-flow 3.2s ease-in-out infinite; }
.rk .fl.full{ animation:rk-glow 2.4s ease-in-out infinite; }
@keyframes rk-flow{ 0%{ left:-40%; } 60%,100%{ left:110%; } }
@keyframes rk-glow{ 0%,100%{ box-shadow:inset 0 -3px 5px rgba(60,30,0,.45), 0 0 4px 1px rgba(255,214,120,.5); }
  50%{ box-shadow:inset 0 -3px 5px rgba(60,30,0,.45), 0 0 12px 3px rgba(255,224,150,1); } }
@media (prefers-reduced-motion:reduce){ .rk .fl::after, .rk .fl.full{ animation:none; } }
.rk .nb{ position:absolute; top:0; bottom:0; right:0; left:calc(var(--s) * .48); display:flex; align-items:center; justify-content:center;
  font-family:${FONT_UI}; font-weight:600; font-size:calc(var(--s) * .42); line-height:1; letter-spacing:0; color:#fff; text-shadow:0 1px 2px rgba(0,0,0,.85); }
.rk.on .cp{ border-color:#fff; }
/* BONES: kapsula podľa dĺžky čísla (1 240 je širšie než 9). */
.rk .cp.cp--auto{ width:auto; min-width:calc(var(--s) * 1.6); padding:0 14px 0 calc(var(--s) * .72); display:flex; align-items:center; justify-content:center; }
.rk .cp.cp--auto .nb{ position:static; font-size:calc(var(--s) * .36); white-space:nowrap; }
/* BONES = zlatá kapsula so ŠIKMÝM koncom a tmavým číslom (Matej 25. 10.: „suma zlatým, text tmavým…
   nie ukončenie pils ale takto“ + „daj len bones skosené, tie dve nechaj ako sú“). Skosenie = skewX
   celej kapsuly; ľavý koniec sa schová pod mincu, číslo sa vyrovná späť. */
/* BONES je menej podstatné než hodnosti → menšie (Matej 25. 10.: „má to byť menšie, to nie je tak podstatné“). */
.rk.rk--bones{ --s:34px; }
.rk--bones .cp{ border-radius:5px; border:1.5px solid #F6E3A6; transform:skewX(-24deg); transform-origin:0 100%;
  background:linear-gradient(180deg, #F2D27A, #C99A3F 55%, #A3782B); box-shadow:inset 0 1px 0 rgba(255,255,255,.55), inset 0 -2px 3px rgba(80,50,0,.35); }
.rk--bones .cp .nb{ transform:skewX(24deg); font-size:calc(var(--s) * .42); color:#241a06; text-shadow:0 1px 0 rgba(255,240,200,.6); }
/* Riadok pod menom: odznak nie je pilulka — zruší odsadenie a zmršťovanie z .me-lv > * (meHead.tsx). */
.me-lv.rk-row{ gap:8px; align-items:center; }
.me-lv.rk-row > .rk{ flex:none; padding:0; gap:0; border-radius:0; letter-spacing:0; }
/* Mobil: vedľa fotky je ~200 px — dva odznaky v 46 px sa zmestia len s medzerou 8 (flag z náhľadu 25. 10.);
   pod 390 px ustúpi odznak na 40 px, inak kapsula pútnika vybehne z karty. */
@media (max-width:389px){ .me-lv.rk-row > .rk{ --s:40px; } }
/* TRI odznaky (+ UČEŇ, 6. 11. 2026): na mobile je vedľa fotky ~224 px — odznak 38 px a kratšia kapsula,
   inak tretí vybehne z karty (namerané pri 390: 456 px proti okraju 374). */
@media (max-width:767px){ .rk-row.rk3{ gap:${PACK_SPACE.sm}px; } .rk-row.rk3 > .rk{ --s:38px; } .rk-row.rk3 .cp{ width:calc(var(--s) * 1.25); } }
@media (max-width:389px){ .rk-row.rk3 > .rk{ --s:34px; } }
@media (min-width:768px){ .me-lv.rk-row{ gap:24px; max-width:none; } }
`;

/** Dni so zápisom za posledných 90 dní. `null` = ešte nevieme.
 *  🔴 Ten istý „deň" ako odznaky DNI SO PSOM / DNI V RADE (`loadMyActivity` v badgeShelf.tsx, 30. 10. 2026):
 *  dovtedy sa tu čítal len `devotion_events`, takže výlet, príspevok či zvitok zlato neplnili. */
export function useActiveDays(enabled: boolean): number | null {
  const [a] = useMyActivity(enabled);
  return a && a !== 'error' ? daysWithin(a, ACTIVE_DAYS) : null;
}

/** Dokončené roky služby = čas, keď mal človek aspoň jedného psa: od DOG ID `basics.since`
 *  („Together since") po odchod psa (`dogs.death_date`, `MemorialControl`) alebo po dnes.
 *  Matej 25. 10.: *„musí to byť v DOG ID — ja to tam mám 06.06.2017"* · *„kedy pes odišiel máme"*.
 *  Psy naraz sa nezdvojujú (zjednotenie úsekov), medzera medzi psami sa nerátá.
 *  `null` = nikto z psov dátum nemá → UČEŇ. */
type ServDog = { id: string; life_status?: string | null; death_date?: string | null };
export function useServantYears(dogs: ServDog[], enabled: boolean): number | null {
  return useServantSpan(dogs, enabled).years;
}
/** To isté a navyše počet dní so psom (Matej 2. 11.: *„nie len roky, do zátvorky"*). */
export function useServantSpan(dogs: ServDog[], enabled: boolean): { years: number | null; days: number | null; toNext: number | null } {
  const [years, setYears] = useState<number | null>(null);
  const [days, setDays] = useState<number | null>(null);
  // Dni do ďalšieho levelu; null = dnes nie je so živým psom, čas nebeží (Matej 4. 11.).
  const [toNext, setToNext] = useState<number | null>(null);
  // Dátum doplnený priamo v rozkliku odznaku (SinceRows) prepočíta číslo hneď.
  const [rev, setRev] = useState(0);
  useEffect(() => onDogEventsChange(() => setRev((n) => n + 1)), []);
  const key = dogs.map((d) => `${d.id}:${d.life_status === 'deceased' ? d.death_date ?? '' : ''}`).join(',');
  useEffect(() => {
    if (!enabled || !key) return;
    let alive = true;
    const end: Record<string, string | null> = {};
    for (const part of key.split(',')) { const [id, dd] = part.split(':'); end[id] = dd || null; }
    readEvents(Object.keys(end), ['basics.since']).then((evs) => {
      if (!alive) return;
      const since: Record<string, string> = {};
      for (const e of evs) if (typeof e.value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(e.value)) since[e.dogId] = e.value.slice(0, 10);
      const today = new Date().toLocaleDateString('sv');
      const spans = Object.entries(since)
        .map(([id, s]) => [s, (end[id] ?? today).slice(0, 10)] as [string, string])
        .filter(([s, e]) => s <= e)
        .sort((x, y) => (x[0] < y[0] ? -1 : 1));
      if (!spans.length) { setYears(null); setDays(null); setToNext(null); return; }
      const merged: [string, string][] = [];
      for (const sp of spans) {
        const last = merged[merged.length - 1];
        if (last && sp[0] <= last[1]) { if (sp[1] > last[1]) last[1] = sp[1]; } else merged.push([...sp]);
      }
      const day = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
      const total = merged.reduce((n, [s, e]) => n + (day(e) - day(s)) / 864e5, 0);
      setDays(Math.round(total));
      const running = merged[merged.length - 1][1] === today;
      // Jeden súvislý úsek = presne podľa výročia; viac úsekov = súčet dní.
      if (merged.length === 1) {
        const [s, e] = merged[0];
        const full = +e.slice(0, 4) - +s.slice(0, 4) - (e.slice(5) < s.slice(5) ? 1 : 0);
        setYears(Math.max(0, full));
        const nextYear = +s.slice(0, 4) + Math.max(0, full) + 1;
        setToNext(running ? Math.round((day(`${nextYear}${s.slice(4)}`) - day(e)) / 864e5) : null);
      } else {
        const full = Math.max(0, Math.floor(total / 365.2425));
        setYears(full);
        setToNext(running ? Math.ceil((full + 1) * 365.2425 - total) : null);
      }
    }).catch(() => {});
    return () => { alive = false; };
  }, [key, enabled, rev]);
  // NOVÝ ONBOARDING (11. 12. 2026): roky, ktoré človek zadal v /join, sú DNO — SLUŽOBNÍK = vyššie z nich
  // a z „Spolu od". Inak onboarding ukáže LVL 12 a appka 0, kým nikto nevyplní „Spolu od".
  const { profile } = useProfile();
  const claimed = enabled ? profile?.human?.yearsWithDogs : undefined;
  if (typeof claimed === 'number' && claimed > 0 && (years == null || claimed > years)) return { years: claimed, days, toNext: null };
  return { years, days, toNext };
}

type BadgeBtn = { on?: boolean; onClick?: () => void; label: string };

/** SLUŽOBNÍK — číslo VŽDY, aj 0 (Matej 30. 10.: *„minimálne 1 alebo 0, ale nie prázdnota“*); null = bez dátumu = 0. `activeDays` plní kapsulu žiariacim zlatom. */
export function ServantBadge({ years, activeDays, on, onClick, label }: BadgeBtn & { years: number | null; activeDays: number | null }) {
  const y = Math.max(0, years ?? 0);
  const t = stepOf(S_FROM, y);
  const d = activeDays ?? 0;
  const pct = (d / FULL_DAYS) * 100;
  return (
    <button type="button" data-rank-toggle className={`rk${on ? ' on' : ''}`} style={{ ['--cp' as string]: S_CP[t] }} onClick={onClick} aria-expanded={on} aria-label={label}>
      <span className="ic" style={{ ['--k' as string]: S_K[t] }}><img src={`/icons/pack/rank/servant-${t}.webp`} alt="" /></span>
      <span className="cp">
        <span className={`fl${d >= FULL_DAYS ? ' full' : ''}`} style={{
          width: fillWidth(pct, t >= 5 ? .25 : .48),
          background: 'linear-gradient(180deg,#FFF6CC,#F2C24E 40%,#C88A22 75%,#8A5A12)',
          boxShadow: 'inset 0 -3px 5px rgba(60,30,0,.45), 0 0 10px rgba(255,200,90,.6)',
        }} />
        <span className="nb">{y}</span>
      </span>
    </button>
  );
}

/** BONES — tretí odznak, hore v titulke (25. 10. 2026, Matej vybral mincu C7 z
 *  `plany/nakresy/rebricky/bones.html`: *„len tyrkys a zlatú ako mincu, lapis nie"*). Bez náplne —
 *  BONES nie sú postup, len stav. Kapsula sa rozšíri podľa čísla. */
export function BonesBadge({ value, onClick, label }: { value: string; onClick?: () => void; label: string }) {
  const inner = (
    <>
      <span className="ic" style={{ ['--k' as string]: 1.25 }}><img src="/icons/pack/rank/bones.webp" alt="" /></span>
      <span className="cp cp--auto"><span className="nb">{value}</span></span>
    </>
  );
  return onClick
    ? <button type="button" className="rk rk--bones" onClick={onClick} aria-label={label}>{inner}</button>
    : <span className="rk rk--bones" aria-label={label}>{inner}</span>;
}

/** Zväčšenie obrázka PÚTNIKA — plátno má rovnakú mierku ako SLUŽOBNÍK (`final-putnik.mjs`). */
const P_K = 1.7;
/** Kde začína kapsula — prstence top tieru a galaxia sú širšie, zakryli by číslo. */
const P_CP = [-.5, -.5, -.5, -.5, -.5, -.5, -.4, -.35, -.2];

/** PÚTNIK — level + postup k ďalšiemu; náplň prechádza z farby stupňa k farbe ďalšieho. */
export function PilgrimBadge({ level, pct, on, onClick, label }: BadgeBtn & { level: number; pct: number }) {
  const { t, c0, c1 } = pilgrimColors(level, pct);
  return (
    <button type="button" data-rank-toggle className={`rk${on ? ' on' : ''}`} style={{ ['--cp' as string]: P_CP[t] }} onClick={onClick} aria-expanded={on} aria-label={label}>
      <span className="ic" style={{ ['--k' as string]: P_K }}><img src={pilgrimImg(t)} alt="" /></span>
      <span className="cp">
        <span className="fl" style={{
          width: fillWidth(pct),
          background: `linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,.08) 42%,rgba(0,0,0,0) 55%,rgba(0,0,0,.32)),linear-gradient(90deg,${c0},${c1})`,
          boxShadow: `inset 0 -3px 5px rgba(0,0,0,.35), 0 0 10px ${c1}`,
        }} />
        <span className="nb">{level}</span>
      </span>
    </button>
  );
}

/* UČEŇ — štúdium vo VAULTe (6. 11. 2026). Matej: *„učeň bude na štýl pútnika, názov sa nemení, len level“*.
 * Level = PODIEL uzavretých zvitkov z plánu VAULTu (9 pásiem, 1 = prvý zvitok … 9 = 100 %), NIKDY neklesá:
 * keď pribudnú zvitky, % klesne, level ostane (najvyšší dosiahnutý drží DB, `human.learner`).
 * Obrázky = ČIAPKY bez dosky (Matej 23. 11. 2026): Zelenáč · Zvedavec · Bádateľ · Dobyvateľ · Kapitán ·
 * Absolvent · Kozmonaut · Mág · Panovník (`plany/nakresy/odznaky-stred-2026-11-08/final-ucen-ciapky.mjs`).
 * Do 23. 11. atóm vodík až neón v 10 stupňoch; 10. stupeň zanikol, uložený level 10 sa zreže na 9. */
const L_FROM = [0, 2, 5, 10, 20, 35, 55, 80, 100];
/** Najvyšší level UČŇA = 100 % psieho rozumu. */
export const L_MAX = L_FROM.length;
/** Zväčšenie obrázka — plátno má rovnakú mierku ako SLUŽOBNÍK (`final-ucen.mjs`). */
const L_K = 1.7;
/** Kde začína kapsula — hroty a výboje top tieru by zakryli číslo. */
const L_CP = [-.5, -.5, -.5, -.5, -.5, -.5, -.5, -.45, -.35];
/** Meno stupňa UČŇA (Matej 23. 11. 2026: „dajme naše názvy ako ich máme a prelož ich“) — čiapka na odznaku. */
const L_NAME = ['Greenhorn', 'Snoop', 'Explorer', 'Conqueror', 'Captain', 'Graduate', 'Cosmonaut', 'Mage', 'Sovereign'];
export const learnerLvName = (tx: Tx, level: number) => { const l = Math.max(1, Math.min(L_MAX, level)); return tx(`pack.rank.learnerLv${l}`, L_NAME[l - 1]); };
export const learnerImg = (level: number) => `/icons/pack/rank/learner-${Math.max(1, Math.min(L_MAX, level))}.webp`;
/** `read` uzavretých z `total` → level (0 = ešte nič) a postup k ďalšiemu v %.
 *  `floor` = najvyšší dosiahnutý level z DB (`human.learner.level`) — level NIKDY NEKLESÁ, ani keď VAULT
 *  pribudne zvitkami a podiel sa zmenší. Do večera 6. 11. 2026 to držal `localStorage` (iný telefón začínal
 *  odznova a na spoločnom zariadení si druhý človek zdedil level prvého). Zápis robí `useLearner`. */
/** Koľko zvitkov chýba do ďalšieho levelu (0 na vrchole). */
export const learnerNeed = (read: number, total: number, level: number) => (level === 0 ? 1 : level < L_MAX ? Math.max(1, Math.ceil((L_FROM[level] / 100) * total) - read) : 0);

export function learnerProgress(read: number, total: number, floor = 0): { level: number; pct: number; share: number } {
  const share = total > 0 ? (read / total) * 100 : 0;
  let level = read > 0 ? 1 + L_FROM.slice(1).filter((f) => share >= f).length : 0;
  level = Math.min(L_MAX, Math.max(level, floor));
  if (level >= L_MAX || level === 0) return { level, pct: level >= L_MAX ? 100 : 0, share };
  const lo = L_FROM[level - 1], hi = L_FROM[level];
  return { level, pct: Math.max(0, Math.min(100, ((share - lo) / (hi - lo)) * 100)), share };
}
/** Prstenec okolo fotky v hlavičke AINUBISA (`PackIdentityBar ring`) — tie isté farby ako kapsula. */
export const learnerRingVars = (level: number): CSSProperties => (level >= L_MAX
  ? { '--tier-a': '#F5C73D', '--tier-b': '#E69E1A', '--tier-ink': '#2A1600', '--tier-glow': 'rgba(245,170,40,.45)' }
  : { '--tier-a': '#5FE6FF', '--tier-b': '#1FA9C9', '--tier-ink': '#04212A', '--tier-glow': 'rgba(95,230,255,.42)' }) as CSSProperties;
/** Náplň kapsuly: cyan ako prstence; vrchol zlato-oranžová AINUBISA. */
const learnerFill = (level: number): CSSProperties => (level >= L_MAX
  ? { background: 'linear-gradient(180deg,#FFE9A8,#F5C73D 45%,#E69E1A 80%,#9A5E08)', boxShadow: 'inset 0 -3px 5px rgba(60,30,0,.45), 0 0 10px rgba(245,170,40,.7)' }
  : { background: 'linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,.08) 42%,rgba(0,0,0,0) 55%,rgba(0,0,0,.32)),linear-gradient(90deg,#1FA9C9,#5FE6FF)', boxShadow: 'inset 0 -3px 5px rgba(0,0,0,.35), 0 0 10px rgba(95,230,255,.6)' });

export function LearnerBadge({ level, pct, on, onClick, label }: BadgeBtn & { level: number; pct: number }) {
  return (
    <button type="button" data-rank-toggle className={`rk${on ? ' on' : ''}`} style={{ ['--cp' as string]: L_CP[Math.max(0, level - 1)] }} onClick={onClick} aria-expanded={on} aria-label={label}>
      <span className="ic" style={{ ['--k' as string]: L_K, opacity: 1 }}><img src={learnerImg(level)} alt="" /></span>
      <span className="cp">
        <span className={`fl${level >= L_MAX ? ' full' : ''}`} style={{ width: fillWidth(pct), ...learnerFill(level) }} />
        <span className="nb">{level}</span>
      </span>
    </button>
  );
}

/** UČEŇ po rozkliku: obrázok, pás k ďalšiemu pásmu, čísla zo VAULTu, rebrík 9 čiapok, odkaz do VAULTu. */
export function LearnerPanel({ read, total, floor = 0, liked, saved, onVault, tx }: {
  read: number; total: number; floor?: number; liked: number; saved: number; onVault?: () => void; tx: Tx;
}) {
  const { level, pct, share } = learnerProgress(read, total, floor);
  const need = learnerNeed(read, total, level);
  const name = tx('pack.rank.learner', 'Disciple');
  return (
    <>
      <div className="rkp-hd">
        <span className="im" style={{ ['--k' as string]: L_K }}><img src={learnerImg(level)} alt="" style={{ opacity: 1 }} /></span>
        <div className="tx"><h3>{level ? learnerLvName(tx, level) : name}</h3>{level > 0 && <p>{name} {level}</p>}</div>
        {/* to isté zaokrúhlenie ako profil a AINUBIS: prvý zvitok nesmie ukázať 0 % */}
        <span className="ab">{read ? Math.max(1, Math.round(share)) : 0} %</span>
      </div>
      <div className="rkp-prog">
        <div className="rkp-lbl"><span>{level >= L_MAX
          ? tx('pack.rank.learnerTop', 'You have mastered all of Dog Sense.')
          : tx('pack.rank.learnerToNext', '{n} more scrolls to level {level}').replace('{n}', String(need)).replace('{level}', String(level + 1))}</span></div>
        <div className="rkp-bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
          <i className="fl" style={{ width: `max(${Math.min(100, pct)}%, 20px)`, ...learnerFill(level) }} />
          <span>{read} / {total}</span>
        </div>
        {/* ĎALŠÍ LEVEL ako pri PÚTNIKOVI (Matej 9. 11. 2026) */}
        {level < L_MAX && <div className="rkp-nx"><img src={learnerImg(level + 1)} alt="" />{learnerLvName(tx, level + 1)} · {name} {level + 1}</div>}
      </div>
      <div className="rkp-nums">
        <div><b>{read}</b><span>{tx('pack.rank.scrolls', 'scrolls')}</span></div>
        <div><b>{liked}</b><span>{tx('pack.rank.liked', 'liked')}</span></div>
        <div><b>{saved}</b><span>{tx('pack.rank.saved', 'saved')}</span></div>
      </div>
      <div className="rkp-lad" style={{ ['--n' as string]: L_FROM.length }}>
        {L_FROM.map((from, i) => (
          <div key={from} className={i + 1 === level ? 'on' : i + 1 < level ? 'done' : ''}>
            <img src={learnerImg(i + 1)} alt="" />
            <small>{i === 0 ? '1' : `${from} %`}</small>
          </div>
        ))}
      </div>
      <p className="rkp-cap">{tx('pack.rank.learnerCap', 'share of Dog Sense')}</p>
      {onVault && <button type="button" className="rkp-act" onClick={onVault}>{tx('pack.rank.openVault', 'My knowledge in Dog Sense')}<NextArrow /></button>}
    </>
  );
}

/* ── ROZKLIK ODZNAKU (25. 10. 2026) ─────────────────────────────────────────────────────────────
 * Matej: *„teraz to musíme aplikovať aj do príslušných blokov po rozkliknutí, keďže sú tam staré
 * veci = zmeniť ikonku aj informácie a prispôsobiť aj dizajn"*. Blok pod hlavou (`MeRank`) dovtedy
 * ukazoval DEVOTION pyramídu (22 stupňov, body ☥) a Pútnika v starých farbách pásiem s glóbusom.
 * Odteraz hovorí tým istým jazykom ako odznak: NOC so zlatým lemom (rám odznakov je zlatý), obrázok
 * stupňa, TEKUTÝ pás ako kapsula a rebrík všetkých obrázkov — dosiahnuté plné, ďalšie v tieni. */
export const RANK_PANEL_CSS = `
.rkp-hd{ display:flex; align-items:center; gap:12px; }
.rkp-hd .im{ flex:none; position:relative; width:56px; height:56px; }
.rkp-hd .im img{ position:absolute; left:50%; top:50%; width:calc(56px * var(--k, 1.4)); height:auto; max-width:none; transform:translate(-50%, -50%); }
.rkp-hd .tx{ flex:1; min-width:0; }
.rkp-hd h3{ margin:0; font-family:${FONT_TITLE}; font-weight:700; font-size:16px; letter-spacing:.14em; text-transform:uppercase; color:#F3E6C8; }
.rkp-hd p{ margin:4px 0 0; font-size:14px; color:#F3E6C8; }
.rkp-hd .ab{ flex:none; font-family:${FONT_UI}; font-weight:600; font-size:12px; letter-spacing:.02em; color:#E7C46C; }
.rkp-lbl{ display:flex; justify-content:space-between; gap:8px; margin:16px 0 4px; font-size:12px; color:rgba(243,230,200,.75); }
.rkp-lbl b{ font-family:${FONT_UI}; font-weight:600; color:#F3E6C8; }
/* Pás = kapsula odznaku natiahnutá: tmavá ryha, zlatý lem, tekutá náplň s odleskom a prebehom svetla. */
.rkp-bar{ position:relative; height:24px; border-radius:${PACK_R.pill}px; overflow:hidden; background:linear-gradient(180deg, #1b2350, #0c1030);
  border:1.5px solid rgba(231,196,108,.85); box-shadow:inset 0 2px 4px rgba(0,0,0,.6); }
.rkp-bar .fl{ position:absolute; left:0; top:0; bottom:0; border-radius:${PACK_R.pill}px; overflow:hidden; transition:width .8s cubic-bezier(.2,.8,.2,1); }
.rkp-bar .fl::before{ content:''; position:absolute; left:4px; right:8px; top:12%; height:34%; border-radius:${PACK_R.pill}px;
  background:linear-gradient(180deg, rgba(255,255,255,.7), rgba(255,255,255,0)); }
.rkp-bar .fl::after{ content:''; position:absolute; top:0; bottom:0; width:40%; left:-40%;
  background:linear-gradient(90deg, transparent, rgba(255,255,255,.45), transparent); animation:rk-flow 3.2s ease-in-out infinite; }
.rkp-bar .fl.full{ animation:rk-glow 2.4s ease-in-out infinite; }
.rkp-bar span{ position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-family:${FONT_UI}; font-weight:600;
  font-size:12px; color:#fff; text-shadow:0 1px 2px rgba(0,0,0,.85); }
.rkp-prog{ display:block; }
.rkp-nx{ display:flex; align-items:center; gap:8px; margin-top:8px; font-size:12px; color:rgba(243,230,200,.75); }
.rkp-nx img{ width:32px; height:32px; object-fit:contain; }
/* SLUŽOBNÍK, PÚTNIK a UČEŇ majú na plátne miesto na top tier, bez zväčšenia by bol nižší stupeň v rebríku menší. */
.rkp-nx img[src*="/servant-"], .rkp-lad img[src*="/servant-"], .rkp-nx img[src*="/pilgrim-"], .rkp-lad img[src*="/pilgrim-"], .rkp-nx img[src*="/learner-"], .rkp-lad img[src*="/learner-"]{ scale:1.2; }
/* Rebrík: všetky obrázky stupňov v rade; dosiahnuté plné, môj so zlatou žiarou, ďalšie v tieni. */
/* Deliaca čiara nad rebríkom aj nad ODZNAKMI (badgeShelf.tsx) — jedna hodnota. */
.rkp-lad, .bd-sec{ border-top:1px solid rgba(231,196,108,.25); }
.rkp-lad{ display:grid; grid-template-columns:repeat(4, 1fr); gap:12px 8px; margin-top:16px; padding-top:12px; }
@media (min-width:768px){ .rkp-lad{ grid-template-columns:repeat(var(--n), 1fr); } }
.rkp-lad div{ display:flex; flex-direction:column; align-items:center; gap:4px; min-width:0; }
.rkp-lad img{ width:100%; max-width:72px; aspect-ratio:1; object-fit:contain; filter:grayscale(1) brightness(.75); opacity:.8; }
.rkp-lad .done img{ filter:none; opacity:1; }
.rkp-lad .on img{ filter:drop-shadow(0 0 6px rgba(255,214,120,.9)); opacity:1; transform:scale(1.15); }
.rkp-lad small{ font-family:${FONT_UI}; font-weight:600; font-size:10px; color:rgba(243,230,200,.55); }
.rkp-lad .on small{ color:#E7C46C; }
.rkp-cap{ margin:4px 0 0; text-align:center; font-size:10px; letter-spacing:.22em; text-transform:uppercase; color:rgba(243,230,200,.5); }
.rkp-how{ margin:12px 0 0; font-size:12px; line-height:1.45; color:rgba(243,230,200,.75); }
.rkp-act{ display:inline-flex; align-items:center; gap:4px; margin-top:12px; border:0; background:none; padding:0; cursor:pointer;
  font-weight:600; font-size:12px; color:#E7C46C; text-decoration:underline; text-underline-offset:3px; }
.rkp-since{ margin-top:${PACK_SPACE.md}px; display:flex; flex-direction:column; gap:${PACK_SPACE.sm}px; }
.rkp-since p{ margin:0; font-size:12px; color:rgba(243,230,200,.75); }
.rkp-since label{ display:flex; align-items:center; gap:${PACK_SPACE.sm}px; }
.rkp-since b{ flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-family:${FONT_UI}; font-weight:600; font-size:14px; color:#F3E6C8; }
.rkp-since input{ font:500 14px/1.2 ${FONT_UI}; padding:${PACK_SPACE.xs}px ${PACK_SPACE.sm}px; border-radius:${PACK_R.field}px; border:1px solid ${PACK_THEME.cardEdge}; background:${PACK_THEME.card}; color:${PACK_THEME.inkStrong}; }
.rkp-since button{ font:600 12px/1 ${FONT_UI}; padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px; border-radius:${PACK_R.field}px; border:0; cursor:pointer; background:linear-gradient(180deg,#C99A3F,#A3782B); color:#2A1B06; }
.rkp-since button:disabled{ opacity:.45; cursor:default; }
.rkp-nums{ display:grid; grid-template-columns:repeat(3, 1fr); margin-top:16px; text-align:center; }
.rkp-nums b{ display:block; font-family:${FONT_UI}; font-weight:600; font-size:20px; color:#F3E6C8; }
.rkp-nums span{ font-size:10px; color:rgba(243,230,200,.6); }
@media (prefers-reduced-motion:reduce){ .rkp-bar .fl::after, .rkp-bar .fl.full{ animation:none; } }
`;

/** Šípka „ďalej" v odkaze rozkliku: v appke tenká SVG (ThinArrow), na webe stará kresba. */
const NextArrow = () => (APP_NEW
  ? <ThinArrow dir="right" size={18} style={{ color: 'currentColor' }} />
  : <BrandIcon name="back" size={12} tint="gold" style={{ transform: 'rotate(180deg)' }} />);

type Tx = (key: string, fallback: string) => string;
const SERVANT_FILL = 'linear-gradient(180deg,#FFF6CC,#F2C24E 40%,#C88A22 75%,#8A5A12)';
/** Zlatá náplň pásu SLUŽOBNÍKA — ten istý pás nesie aj detail odznaku. */
const SERVANT_BAR: CSSProperties = { background: SERVANT_FILL, boxShadow: 'inset 0 -3px 5px rgba(60,30,0,.45), 0 0 10px rgba(255,200,90,.6)' };

/** SLUŽOBNÍK po rozkliku: roky + obrázok stupňa, zlatý pás aktivity, rebrík 8 odznakov. */
/** Pod rebríkom rokov sú ODZNAKY (30. 10. 2026) — ťuk na odznak ukáže detail v tom istom paneli.
 *  `trips` a `abroad` = čísla PÚTNIKA (počet prejdených výletov, krajiny mimo vlastnej). */
export function ServantPanel({ years, days, toNext, onDogId, dogs = [], trips = 0, abroad = 0, home = 'SK', blank = false, tx }: {
  years: number | null; days?: number | null; toNext?: number | null; onDogId?: () => void; trips?: number; abroad?: number; home?: string;
  /** Vlastní psi — kto nemá „Spolu od“, dostane riadok s dátumom priamo tu (Matej 30. 10.). */
  dogs?: SinceDog[];
  /** Náhľad „nový člen“ (`?novice`) — odznaky ukáže prázdne, nie skutočné. */
  blank?: boolean; tx: Tx;
}) {
  const [st, retry] = useMyActivity(true);
  const act = st && st !== 'error' ? st : null;
  const activeDays = blank ? 0 : act ? daysWithin(act, ACTIVE_DAYS) : null;
  const counts = blank ? {} : act ? badgeCounts(act, trips, abroad, home) : null;
  const [open, setOpen] = useState<string | null>(null);
  if (open && counts) return <><style>{BADGE_SHELF_CSS}</style><BadgeDetail id={open} counts={counts} fill={SERVANT_BAR} onBack={() => setOpen(null)} tx={tx} /></>;
  const y = Math.max(0, years ?? 0);
  const t = stepOf(S_FROM, y);
  const d = activeDays ?? 0;
  const pct = Math.min(100, (d / FULL_DAYS) * 100);
  const next = t < S_FROM.length - 1 ? S_FROM[t + 1] : null;
  const sub = y === 0 ? tx('pack.rank.servantFirst', 'First year with a dog')
    : y === 1 ? tx('pack.rank.servantYear1', '1 year with a dog')
    : tx('pack.rank.servantYears', '{n} years with a dog').replace('{n}', String(y));
  // Pod mesiac už v dňoch, inak celé mesiace.
  const months = toNext != null ? Math.floor(toNext / 30.44) : 0;
  const nextIn = toNext == null ? null
    : months >= 1 ? tx(`pack.rank.servantMonths${pluralKey(months)}`, '{n} months').replace('{n}', String(months))
    : tx(`pack.rank.servantDays${pluralKey(toNext)}`, '{n} days').replace('{n}', String(toNext));
  return (
    <>
      <div className="rkp-hd">
        <span className="im" style={{ ['--k' as string]: S_K[t] }}><img src={`/icons/pack/rank/servant-${t}.webp`} alt="" /></span>
        <div className="tx">
          <h3>{tx('pack.ladder.servant', 'Servant')} {y}</h3>
          <p>{sub}{days != null && ` (${tx(`pack.rank.servantDays${pluralKey(days)}`, '{n} days').replace('{n}', days.toLocaleString('sk-SK'))})`}</p>
          {nextIn && <p>{tx('pack.rank.servantNext', '{time} to Servant {level}').replace('{level}', String(y + 1)).replace('{time}', nextIn)}</p>}
        </div>
      </div>
      <div className="rkp-lbl"><span>{tx('pack.rank.servantActive', 'Days in the app · last 90')}</span><b>{activeDays == null ? '—' : `${d} / ${FULL_DAYS}`}</b></div>
      <div className="rkp-bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <i className={`fl${d >= FULL_DAYS ? ' full' : ''}`} style={{ width: `max(${pct}%, 20px)`, ...SERVANT_BAR }} />
      </div>
      <div className="rkp-nx">
        {next != null ? <><img src={`/icons/pack/rank/servant-${t + 1}.webp`} alt="" />{tx('pack.rank.servantToNext', '{n} more years to the next badge').replace('{n}', String(next - y))}</>
          : tx('pack.rank.servantTop', 'The highest badge. Nothing left but the dog.')}
      </div>
      <div className="rkp-lad" style={{ ['--n' as string]: S_FROM.length }}>
        {S_FROM.map((f, i) => (
          <div key={f} className={i === t ? 'on' : i < t ? 'done' : ''}>
            <img src={`/icons/pack/rank/servant-${i}.webp`} alt="" />
            <small>{f === 0 ? 1 : f}</small>
          </div>
        ))}
      </div>
      <p className="rkp-cap">{tx('pack.rank.ladderYears', 'years')}</p>
      <p className="rkp-how">{tx('pack.rank.servantHow', 'The number counts full years with a dog, from “Together since” in DOG ID. The gold fills with every day you write something in the app.')}</p>
      {!blank && <SinceRows dogs={dogs} tx={tx} />}
      {years == null && onDogId && !dogs.length && (
        <button type="button" className="rkp-act" onClick={onDogId}>{tx('pack.rank.servantNoDate', 'Add “Together since” in DOG ID')}<NextArrow /></button>
      )}
      <style>{BADGE_SHELF_CSS}</style>
      <BadgeShelf counts={counts} failed={st === 'error'} onRetry={retry} onOpen={setOpen} tx={tx} />
    </>
  );
}

/** „SPOLU OD“ priamo v rozkliku SLUŽOBNÍKA — dovtedy sa dal dátum zadať len v DOG ID (Základ) a profil JA
 *  naň ani neodkazoval. Zapisuje do toho istého poľa `basics.since`, takže DOG ID ho uvidí tiež. */
export type SinceDog = { id: string; name: string };
function SinceRows({ dogs, tx }: { dogs: SinceDog[]; tx: Tx }) {
  const [missing, setMissing] = useState<SinceDog[]>([]);
  const [val, setVal] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const ids = dogs.map((d) => d.id).join(',');
  useEffect(() => {
    if (!ids) return;
    let alive = true;
    readEvents(ids.split(','), ['basics.since']).then((evs) => {
      if (!alive) return;
      const has = new Set(evs.filter((e) => typeof e.value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(e.value)).map((e) => e.dogId));
      setMissing(dogs.filter((d) => !has.has(d.id)));
    }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  if (!missing.length) return null;
  const today = new Date().toLocaleDateString('sv');
  const save = async (d: SinceDog) => {
    const v = val[d.id];
    if (!v || v > today) return;
    setBusy(d.id);
    try {
      await appendDogEvents([{ dogId: d.id, field: 'basics.since', value: v, source: 'profile' }]);
      setMissing((m) => m.filter((x) => x.id !== d.id));
    } finally { setBusy(null); }
  };
  return (
    <div className="rkp-since">
      <p>{tx('pack.rank.sinceAsk', 'Since when do you have your dog? Roughly is fine.')}</p>
      {missing.map((d) => (
        <label key={d.id}>
          <b>{d.name}</b>
          <input type="date" max={today} value={val[d.id] ?? ''} onChange={(e) => setVal((m) => ({ ...m, [d.id]: e.target.value }))} />
          <button type="button" disabled={!val[d.id] || busy === d.id} onClick={() => save(d)}>{tx('pack.rank.sinceSave', 'Save')}</button>
        </label>
      ))}
    </div>
  );
}

/** PÚTNIK po rozkliku: level + obrázok stupňa, pás v prechode farieb stupňa, čísla, rebrík 9 odznakov. */
export function PilgrimPanel({ level, pct, points, floor, nextAt, trips, km, countries, onStats, tx }: {
  level: number; pct: number; points: number; floor: number; nextAt: number;
  /** Bez `onStats` (cudzí profil) sa tlačidlo „Štatistiky výletov“ nekreslí — sú to moje štatistiky. */
  trips: number; km: number; countries: number; onStats?: () => void; tx: Tx;
}) {
  const { t, c0, c1 } = pilgrimColors(level, pct);
  const fmtN = (n: number) => Math.round(n).toLocaleString('sk-SK');
  const nt = stepOf(P_FROM, level + 1);
  return (
    <>
      <div className="rkp-hd">
        <span className="im" style={{ ['--k' as string]: P_K }}><img src={pilgrimImg(t)} alt="" /></span>
        <div className="tx"><h3>{tx('pack.map.rankPilgrim', 'Pilgrim')} {level}</h3></div>
        <span className="ab">{fmtN(points)} {tx('pack.rank.pts', 'pts')}</span>
      </div>
      <div className="rkp-prog">
        <div className="rkp-lbl"><span>{tx('pack.tier.toNext', '{n} points to level {level}').replace('{n}', fmtN(nextAt - points)).replace('{level}', String(level + 1))}</span></div>
        <div className="rkp-bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
          <i className="fl" style={{ width: `max(${Math.min(100, pct)}%, 20px)`,
            background: `linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,.08) 42%,rgba(0,0,0,0) 55%,rgba(0,0,0,.32)),linear-gradient(90deg,${c0},${c1})`,
            boxShadow: `inset 0 -3px 5px rgba(0,0,0,.35), 0 0 10px ${c1}` }} />
          <span>{fmtN(points - floor)} / {fmtN(nextAt - floor)}</span>
        </div>
        <div className="rkp-nx"><img src={pilgrimImg(nt)} alt="" />{tx('pack.map.rankPilgrim', 'Pilgrim')} {level + 1}</div>
      </div>
      <div className="rkp-nums">
        <div><b>{trips}</b><span>{tx('pack.rank.trips', 'trips')}</span></div>
        <div><b>{km}</b><span>km</span></div>
        <div><b>{countries}</b><span>{tx('pack.rank.countries', 'countries')}</span></div>
      </div>
      <div className="rkp-lad" style={{ ['--n' as string]: P_FROM.length }}>
        {P_FROM.map((from, i) => (
          <div key={from} className={i === t ? 'on' : i < t ? 'done' : ''}>
            <img src={pilgrimImg(i)} alt="" />
            <small>{from}</small>
          </div>
        ))}
      </div>
      <p className="rkp-cap">{tx('pack.rank.ladderLevels', 'level')}</p>
      {onStats && <button type="button" className="rkp-act" onClick={onStats}>{tx('pack.rank.openStats', 'Trip stats')}<NextArrow /></button>}
    </>
  );
}

/* ── OBRUČ STORY V1 + PSY PO OBLÚKU (25. 10. 2026, len TEST_BUILD) ───────────────────────────────
 * Tá istá rodina ako odznaky (nákres `plany/nakresy/obruc/ig.html`, 4 kolá): pás 6 px a linka 1,5 px
 * sú GEOMETRIA obruče, nie odsadenie z PACK_SPACE — preto žije tu, v súbore, ktorý stráž check:pack
 * vedome vynecháva (herný vizuál), a nie v meHead.tsx. */
export const RING_V1 = 'linear-gradient(45deg,#FFD54A 0%,#F7A21B 32%,#2F7BFF 72%,#1034A6 100%)';
export const STORY_RING_CSS = `
/* TEST_BUILD · OBRUČ V1: pás 6 px (5 % priemeru), papyrusová medzera = rám fotky, jemné 3D svetlo zhora,
   bez otáčania a žiary. Bez story = tenká papyrusová linka (ako Instagram). */
.me-own{ padding:6px; }
.me-own.st-live::before{ animation:none; }
.me-own.st-live{ animation:none; box-shadow:${PACK_SHADOW.card}; }
.me-own.st-live::after{ content:''; position:absolute; inset:0; border-radius:${PACK_R.pill}px; pointer-events:none;
  background:linear-gradient(180deg, rgba(255,255,255,.35), rgba(255,255,255,0) 40%, rgba(0,0,0,0) 60%, rgba(0,0,0,.22));
  -webkit-mask:radial-gradient(farthest-side, transparent calc(100% - 6px), #000 calc(100% - 5.5px));
          mask:radial-gradient(farthest-side, transparent calc(100% - 6px), #000 calc(100% - 5.5px)); }
/* Bez story = ten istý pás 6 px, len BEZ FARBY story (Matej 25. 10.: *„hrúbka je ok a mala by byť aj
   v /profile, ale nemá byť ako keby má storku"*). Krémová linka splývala s rámom fotky do 10 px valca. */
.me-own.st-none::before{ background:${PACK_THEME.border}; }
/* + story ustúpi hore doprava — dolný oblúk patrí psom. */
.me-own .me-add{ bottom:auto; top:${PACK_SPACE.xs}px; }
/* PSY PO SPODNOM OBLÚKU: stred psa leží na obruči, rad súmerne okolo spodku. Polohy a priemer v % z fotky
   majiteľa (počíta arcDogs), takže mobil 126 aj PC 158 sedia z jednej rovnice. */
.me-arc{ position:absolute; inset:0; z-index:2; padding:0; border:0; background:none; pointer-events:none; }
.me-arc .ad{ position:absolute; aspect-ratio:1; border-radius:${PACK_R.pill}px; padding:1.5px; background:${PACK_THEME.border}; pointer-events:auto; cursor:pointer;
  box-shadow:${PACK_SHADOW.card}; }
.me-arc .ad img{ width:100%; height:100%; border-radius:${PACK_R.pill}px; object-fit:cover; display:block; border:2px solid ${PACK_THEME.card}; }
.me-arc .ad.cnt{ display:grid; place-items:center; background:${LAPIS.grad}; color:${LAPIS.ink}; border:2px solid ${PACK_THEME.card};
  font-family:${FONT_UI}; font-weight:600; font-size:${PACK_TEXT.micro}px; }
`;

/* Psy po spodnom oblúku — priemer psa ako podiel fotky majiteľa podľa počtu (nákres: 56·46·40·36·32 px pri 126).
   Uhol medzi psami z tetivy 0,9 × priemer; stred psa na kružnici s polomerom 0,475 fotky (stred pásu obruče).
   Viac než 5 psov: prvé 4 + krúžok „+N". */
export const ARC_MAX = 5;
const ARC_D = [0, .444, .365, .317, .286, .254];
const ARC_R = .475;
/** O koľko (podiel fotky majiteľa) siaha najnižší pes pod spodok fotky — najhlbšie visí jediný pes (najväčší, v osi).
 *  Z toho meHead ráta medzeru nad číslami (rovnica, nie meranie). */
export const ARC_BELOW = ARC_R + ARC_D[1] / 2 - .5;
export function arcDogs(count: number): CSSProperties[] {
  const n = Math.min(count, ARC_MAX);
  const d = ARC_D[n];
  const r = ARC_R;
  const step = 2 * Math.asin(Math.min(1, (d * .9) / (2 * r)));
  return Array.from({ length: n }, (_, k) => {
    const a = Math.PI / 2 - (k - (n - 1) / 2) * step;
    return { width: `${d * 100}%`, left: `${(.5 + r * Math.cos(a) - d / 2) * 100}%`, top: `${(.5 + r * Math.sin(a) - d / 2) * 100}%` };
  });
}

