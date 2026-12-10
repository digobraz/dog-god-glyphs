// ════════════════════════════════════════════════════════════════════════════
// ODZNAKY AINUBISA (VAULT) — schválené 10. 12. 2026 (nákres plany/nakresy/odznaky-ainubis/v8.html)
// ────────────────────────────────────────────────────────────────────────────
// Matej 10. 12.: *„musia byť systémové nie bohaté… odznak v tvare 6-uholníka“* · *„mali by byť len vo
// farbách ainubisu… aby sme ich vedeli aj dobudúcne vždy rozlíšiť“* · *„rozhovor by som zatiaľ len počítal
// bez odznaku, nechceme ich navádzať na kvantitu“* · *„kedže ostne majú už výlety… lemovanie zlato modré
// ako faraónska čiapka“* · svety *„ako vysvedčenie papyrus a na ňom ikonka“* · *„chýbajú mi odznaky za
// všetky… skrátka 100 %“*. Ucho, Srdce, Hlas a Jazyky vypadli; jednorazové odznaky ešte prejdeme.
//
// TRI DRUHY:
//  · RADOVÉ (8 stupňov, šesťuholník): Hodiny = prepočúvaný čas · Séria = najdlhší rad dní so zvitkom
//    alebo podcastom · Okruhy = uzavreté okruhy. Stupeň nesie ZDOBENIE rámu, nie číslo.
//  · SVETY (4 stupne po 25 %, papyrus roztrhaný → kráľovský) — percento zo zvitkov sveta, ktoré už sú v DB.
//  · ZA 100 % (pečať): všetky podcasty dopočúvané · všetky okruhy · všetky svety.
//
// MECHANIKA (8. 10. 2026, Matej: *„treba si pamätať každú interakciu, nie že to zmizne“*):
//  · Každý stupeň je samostatný odznak s vlastným `id` (`hodiny-3`, `svet-nutrition-2`, `sto-svety`).
//    Keď `have ≥ goal`, `awardBadges()` (vaultScrolls.ts) ho zapíše do `vault_badges_earned`
//    PRVÝKRÁT — odtiaľ ho UI číta a už nezhasne. Bez migrácie.
//  · Staré odznaky návrhu (first, ear, seven, circle, heart, voice, tongues, hero42) v DB ostávajú,
//    UI ich už neukazuje.
// Obrázky: /icons/pack/ainubis-odznaky/ (skladá plany/nakresy/odznaky-ainubis/zloz-v8.py).
// ════════════════════════════════════════════════════════════════════════════
import type { DemoScroll, EventSum, ReadRow, VaultRequest } from './vaultScrolls';

export type L3 = { sk: string; cs: string; en: string };
export type BadgeInput = { reads: ReadRow[]; scrolls: DemoScroll[]; requests: VaultRequest[]; ev: EventSum[] };
export type VaultBadge = {
  id: string; goal: number;
  /** Koľko z `goal` má člen dnes. */
  have: (x: BadgeInput) => number;
};

const IMG = '/icons/pack/ainubis-odznaky';
const done = (r: ReadRow) => !!(r.read_at || r.listened_at);

/** Prepočúvaný čas v sekundách (súčet `listen_sec`). */
export const listenSec = (x: BadgeInput) => x.reads.reduce((a, r) => a + (r.listen_sec || 0), 0);

/** Najdlhší rad dní, keď člen uzavrel aspoň jeden zvitok alebo dopočúval podcast (miestny dátum). */
export function bestStreak(x: BadgeInput): number {
  const days = new Set<number>();
  const day = (iso: string | null) => {
    if (!iso) return;
    const d = new Date(iso);
    days.add(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime());
  };
  for (const r of x.reads) { day(r.read_at); day(r.listened_at); }
  let best = 0, run = 0, prev = NaN;
  for (const t of [...days].sort((a, b) => a - b)) {
    run = Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return best;
}

function circleGroups(scrolls: DemoScroll[]): DemoScroll[][] {
  const by = new Map<string, DemoScroll[]>();
  for (const z of scrolls) by.set(`${z.world}-${z.okruh}`, [...(by.get(`${z.world}-${z.okruh}`) || []), z]);
  return [...by.values()];
}
const isFull = (l: DemoScroll[]) => l.length >= (l[0]?.total || Infinity);
/** Okruhy, v ktorých má člen hotové VŠETKY zvitky (len okruhy, ktoré už vo VAULTE sú celé). */
export function closedCircles(x: BadgeInput): number {
  const doneIds = new Set(x.reads.filter(done).map((r) => r.scroll_id));
  return circleGroups(x.scrolls).filter((l) => isFull(l) && l.every((z) => doneIds.has(z.id))).length;
}
/** Koľko okruhov je vo VAULTE celých (cieľ pečate „všetky okruhy“). */
export const fullCircles = (scrolls: DemoScroll[]) => circleGroups(scrolls).filter(isFull).length;

/** Percento hotových zvitkov sveta zo zvitkov, ktoré v DB sú (0–100). */
export function worldPct(x: BadgeInput, world: string): number {
  const ids = x.scrolls.filter((z) => z.world === world).map((z) => z.id);
  if (!ids.length) return 0;
  const doneIds = new Set(x.reads.filter(done).map((r) => r.scroll_id));
  return Math.floor((ids.filter((id) => doneIds.has(id)).length / ids.length) * 100);
}
/** Svety, v ktorých má člen hotové VŠETKY zvitky, ktoré v DB sú. */
export function closedWorlds(x: BadgeInput): number {
  return [...new Set(x.scrolls.map((z) => z.world))].filter((w) => worldPct(x, w) >= 100).length;
}

// ── RADOVÉ ──────────────────────────────────────────────────────────────────
export type BadgeFamily = { id: string; name: L3; how: L3; unit: (v: number, L: keyof L3) => string; prahy: number[]; have: (x: BadgeInput) => number };
const hm = (v: number) => (v < 3600 ? `${Math.floor(v / 60)} min` : `${Math.floor(v / 3600)} h`);
const dni = (v: number, L: keyof L3) => L === 'en' ? `${v} ${v === 1 ? 'day' : 'days'}`
  : L === 'cs' ? `${v} ${v === 1 ? 'den' : v > 1 && v < 5 ? 'dny' : 'dní'}`
    : `${v} ${v === 1 ? 'deň' : v > 1 && v < 5 ? 'dni' : 'dní'}`;
export const VAULT_FAMILIES: BadgeFamily[] = [
  { id: 'hodiny',
    name: { sk: 'Hodiny', cs: 'Hodiny', en: 'Hours' },
    how: { sk: 'Čas, ktorý si prepočúval s AINUBISOM.', cs: 'Čas, který jsi proposlouchal s AINUBISEM.', en: 'Time you spent listening with AINUBIS.' },
    unit: (v) => hm(v),
    // 26 h = všetky SK podcasty spolu (403 nahrávok, merané 10. 12. 2026) → strop 25 h
    prahy: [15, 30, 60, 120, 240, 480, 900, 1500].map((m) => m * 60),
    have: listenSec },
  { id: 'seria',
    name: { sk: 'Séria', cs: 'Série', en: 'Streak' },
    how: { sk: 'Dni v rade so zvitkom alebo podcastom.', cs: 'Dny v řadě se svitkem nebo podcastem.', en: 'Days in a row with a scroll or a podcast.' },
    unit: dni,
    prahy: [3, 7, 14, 30, 60, 100, 200, 365],
    have: bestStreak },
  { id: 'okruhy',
    name: { sk: 'Okruhy', cs: 'Okruhy', en: 'Circles' },
    how: { sk: 'Uzavreté okruhy zvitkov.', cs: 'Uzavřené okruhy svitků.', en: 'Circles of scrolls you closed.' },
    unit: (v) => String(v),
    prahy: [1, 2, 3, 5, 8, 13, 21, 34],
    have: closedCircles },
];

// ── SVETY ───────────────────────────────────────────────────────────────────
export const WORLD_KEYS = ['dogsPath', 'understanding', 'anatomy', 'nutrition', 'prevention', 'training', 'problems'] as const;
export const WORLD_STEPS = [25, 50, 75, 100];

// ── ZA 100 % ────────────────────────────────────────────────────────────────
export type SealDef = { id: string; img: string; name: L3; how: L3; have: (x: BadgeInput) => number; goal: (x: BadgeInput) => number };
const pods = (x: BadgeInput) => x.scrolls.filter((z) => Object.keys(z.pod || {}).length > 0).length;
export const VAULT_SEALS: SealDef[] = [
  { id: 'sto-hodiny', img: `${IMG}/sto-hodiny.webp`,
    name: { sk: 'Všetko vypočuté', cs: 'Vše vyslechnuto', en: 'Heard it all' },
    how: { sk: 'Dopočúvaj všetky podcasty.', cs: 'Doposlechni všechny podcasty.', en: 'Finish every podcast.' },
    have: (x) => x.reads.filter((r) => r.listened_at).length, goal: pods },
  { id: 'sto-okruhy', img: `${IMG}/sto-okruhy.webp`,
    name: { sk: 'Všetky okruhy', cs: 'Všechny okruhy', en: 'Every circle' },
    how: { sk: 'Uzavri všetky okruhy.', cs: 'Uzavři všechny okruhy.', en: 'Close every circle.' },
    have: closedCircles, goal: (x) => fullCircles(x.scrolls) },
  { id: 'sto-svety', img: `${IMG}/sto-svety.webp`,
    name: { sk: 'Všetky svety', cs: 'Všechny světy', en: 'Every world' },
    how: { sk: 'Prejdi všetky svety na 100 %.', cs: 'Projdi všechny světy na 100 %.', en: 'Complete every world to 100 %.' },
    have: closedWorlds, goal: (x) => new Set(x.scrolls.map((z) => z.world)).size },
];
/** Pečať je splnená, keď VAULT niečo obsahuje a člen má všetko (prázdny VAULT nič nedá). */
export const sealDone = (s: SealDef, x: BadgeInput) => { const g = s.goal(x); return g > 0 && s.have(x) >= g; };

/** Plochý zoznam VŠETKÝCH stupňov — z neho `awardBadges()` zapisuje získané odznaky. */
export const VAULT_BADGES: VaultBadge[] = [
  ...VAULT_FAMILIES.flatMap((f) => f.prahy.map((goal, i) => ({ id: `${f.id}-${i + 1}`, goal, have: f.have }))),
  ...WORLD_KEYS.flatMap((w) => WORLD_STEPS.map((goal, i) => ({ id: `svet-${w}-${i + 1}`, goal, have: (x: BadgeInput) => worldPct(x, w) }))),
  ...VAULT_SEALS.map((s) => ({ id: s.id, goal: 1, have: (x: BadgeInput) => (sealDone(s, x) ? 1 : 0) })),
];
export const familyImg = (fam: string, tier: number) => `${IMG}/${fam}-${tier}.webp`;
export const worldImg = (w: string, step: number) => `${IMG}/svet-${w}-${step}.webp`;
