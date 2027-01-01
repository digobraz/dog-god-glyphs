// ── JEDNO VOLANIE, VIAC ČITATEĽOV (audit homepage 26. 9. 2026) ─────────────────
// Homepage pýtala tie isté dáta z viacerých miest naraz: `get-pack-stats` 2× (Pack.tsx
// + usePackIdentity v lište), `get_or_create_my_affiliate` 3× (Pack.tsx, lišta,
// FounderInvite). Každé miesto si ich pýta samo a o ostatných nevie — tak to má ostať,
// komponenty sa nemajú poznať. Zdieľa sa preto SĽUB: kto príde počas letu alebo do
// pár sekúnd po ňom, dostane ten istý výsledok, nie nové volanie.
//
// ⚠️ Krátke okno (TTL), nie pamäť na celú návštevu: BONES sa menia (pozvánka, výlet)
//    a štatistiky tiež. Po uplynutí okna ide ďalší čitateľ na sieť znova.
// ⚠️ Chyba sa nezdieľa dopredu — zlyhaný sľub sa z pamäte hneď zahodí, aby ďalší
//    pokus nedostal tú istú chybu.
import { supabase } from '@/integrations/supabase/client';
import { EDGE_BASE, LIVE_EDGE_BASE } from '@/lib/env';
import { gridFetch, GRID_URL_ALL } from '@/lib/earlyFetch';

const TTL_MS = 5_000;
const cache = new Map<string, { at: number; p: Promise<unknown> }>();

/** Zdieľaný sľub pod kľúčom. `ttl` kratší než 5 s = len „dvaja naraz", nie pamäť. */
export function shared<T>(key: string, run: () => Promise<T>, ttl = TTL_MS): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.p as Promise<T>;
  // Dotaz Supabase (`db.rpc()`, `.from()`) má len `then`, nie `catch` ⇒ `p.catch` nižšie spadol a hodnosti sa nenačítali (1. 1. 2027).
  const p = Promise.resolve(run());
  cache.set(key, { at: Date.now(), p });
  p.catch(() => { if (cache.get(key)?.p === p) cache.delete(key); });
  return p;
}

/**
 * `Promise.all(items.map(fn))` so stropom súbežnosti — zoznam s jedným volaním na položku (N+1) nesmie
 * vystreliť desiatky požiadaviek naraz (audit spotreby 22. 12. 2026). Poradie výsledkov = poradie vstupu.
 */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** Zahodí všetky zdieľané sľuby, ktorých kľúč začína `prefix` (napr. `pack-dogs:` — kľúč nesie `select`). */
export function forgetSharedPrefix(prefix: string): void {
  for (const k of [...cache.keys()]) if (k.startsWith(prefix)) cache.delete(k);
}

/** Zahodí zdieľaný sľub pod kľúčom — volaj po zápise, po ktorom musí ďalší čitateľ ísť na sieť. */
export function forgetShared(key: string): void {
  cache.delete(key);
}

// B2 (audit záťaže 15. 11. 2026): 5 s okno stačilo len na „dvaja naraz", nie na návštevu —
// pri prechádzke appkou išlo `get-pack-stats` 10× a `get_or_create_my_affiliate` 10× za 5 minút.
// Verejné čísla svorky sa menia raz za pár minút, BONES po pozvánke či výlete — preto 2 min / 1 min.
const STATS_TTL_MS = 120_000;
const AFFILIATE_TTL_MS = 60_000;

// Bezpečnostná previerka 21. 11. 2026: Supabase pred sebou Cloudflare nemá a `get-pack-stats` robí
// 9 dotazov na volanie. Ostrá prevádzka preto číta kópiu z okraja (`/api/stats`, worker.js, 60 s);
// priamo ide len DEV projekt a záloha, keď Worker neodpovie (aj kým nová verzia Workera nie je vonku).
const STATS_VIA_WORKER = !import.meta.env.DEV && EDGE_BASE === LIVE_EDGE_BASE;
const statsDirect = <T,>() =>
  fetch(`${EDGE_BASE}/get-pack-stats`).then((r) => {
    if (!r.ok) throw new Error(`get-pack-stats ${r.status}`);
    return r.json() as Promise<T>;
  });

/** `get-pack-stats` — verejné čísla svorky (počty, top krajiny a plemená). */
export function getPackStats<T = unknown>(): Promise<T> {
  return shared('pack-stats', () =>
    STATS_VIA_WORKER
      ? fetch('https://dogypt.com/api/stats')
          .then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(r.status)))
          .catch(() => statsDirect<T>())
      : statsDirect<T>(),
    STATS_TTL_MS,
  );
}

// ── STENA A POKLADNICA: JEDNA KÓPIA NA OKNO (audit spotreby 22. 12. 2026) ─────────────────────
// `get-grid-dogs?tiers=all` (~200 KB z DB) a `get-dashboard-stats` sa pýtali priamo zo Supabase z viacerých
// obrazoviek naraz, každá zvlášť a bez pamäte. Zlyhanie sa nekešuje (prázdny zoznam = chyba).
const WALL_TTL_MS = 180_000;
const nonEmpty = <T,>(rows: unknown): T[] => {
  if (!Array.isArray(rows) || !rows.length) throw new Error('wall feed empty');
  return rows as T[];
};

/**
 * Verejná stena cez Cloudflare `/api/dogs` (`gridFetch`; mimo dogypt.com priamo OSTRÁ Supabase), kópia 3 min.
 * ⚠️ Kópia na okraji je až 10–60 min stará — na čerstvo zapísaného psa použi `getWallFeedDirect`.
 */
export function getWallFeed<T = unknown>(): Promise<T[]> {
  return shared('wall-feed', () => gridFetch(GRID_URL_ALL).then((rows) => nonEmpty<T>(rows)), WALL_TTL_MS);
}

/**
 * Stena PRIAMO z `EDGE_BASE` (v deve DEV projekt) — pre krst a ďakovačku, kde musí byť vidno psa zapísaného
 * pred pár sekundami (číslo podľa `wall_id`), čo kópia na okraji nevie. Všetci čitatelia zdieľajú jeden sľub;
 * `maxAge` = ako starú kópiu volajúci znesie (default 3 min, čerstvé číslo si pýta kratšie okno).
 */
export function getWallFeedDirect<T = unknown>(maxAge = WALL_TTL_MS): Promise<T[]> {
  return shared('wall-feed-direct', () =>
    fetch(`${EDGE_BASE}/get-grid-dogs?tiers=all`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`get-grid-dogs ${r.status}`))))
      .then((rows) => nonEmpty<T>(rows)),
    maxAge,
  );
}

/** `get-dashboard-stats` — verejná pokladnica (príjem po mesiacoch, dary); kópia 2 min na základňu. */
export function getDashboardStats<T = unknown>(base: string = EDGE_BASE): Promise<T> {
  return shared(`dashboard-stats:${base}`, () =>
    fetch(`${base}/get-dashboard-stats`).then((r) => {
      if (!r.ok) throw new Error(`get-dashboard-stats ${r.status}`);
      return r.json() as Promise<T>;
    }),
    STATS_TTL_MS,
  );
}

/** `get_or_create_my_affiliate` — riadok affiliate prihláseného člena (BONES, kód). */
export function getMyAffiliate<T = unknown>(): Promise<{ data: T[] | null; error: { message: string } | null }> {
  return shared('my-affiliate', async () => {
    const { data, error } = await supabase.rpc('get_or_create_my_affiliate');
    if (error) throw error;
    return { data: data as T[] | null, error: null };
  }, AFFILIATE_TTL_MS).catch((e: { message?: string }) => ({ data: null, error: { message: e?.message ?? String(e) } }));
}

/** Zahodí pamäť BONES — volaj po akcii, po ktorej sa body menia (pozvánka, odmena). */
export function invalidateMyAffiliate(): void {
  cache.delete('my-affiliate');
}

let authWatch = false;
/**
 * Prihlásený používateľ z `auth.getUser()` — jedna cesta na auth server na okno, nie na komponent
 * (14× za 5 min prechádzky). Pamäť sa zahodí pri KAŽDEJ zmene auth stavu (USER_UPDATED po úprave
 * profilu či súhlasu, prihlásenie, odhlásenie, obnova tokenu), takže čerstvé `user_metadata`
 * po zápise neostane staré; inak platí okno 60 s.
 */
export function getUserShared() {
  if (!authWatch) {
    authWatch = true;
    supabase.auth.onAuthStateChange(() => { cache.delete('auth-user'); });
  }
  return shared('auth-user', () => supabase.auth.getUser(), 60_000);
}

/**
 * Identita prihláseného z ULOŽENEJ session (bez cesty na auth server) v tvare `getUser()`.
 * Audit 9. 12. 2026: `/auth/v1/user` 595×/deň, jedno Android zariadenie 83×. Kde stačí `id`/`email`
 * (zápis vlastného riadku, strážca „som prihlásený"), nepotrebujeme čerstvé `user_metadata` — právo
 * si server overí sám z JWT (RLS). Čerstvé metadata (súhlas s podmienkami…) ostávajú na `getUserShared()`.
 */
export async function getSessionUser(): Promise<{ data: { user: import('@supabase/supabase-js').User | null } }> {
  const { data } = await supabase.auth.getSession();
  return { data: { user: data.session?.user ?? null } };
}
