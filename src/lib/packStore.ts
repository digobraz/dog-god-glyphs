// ─────────────────────────────────────────────────────────────────────────────
// packStore — perzistencia /pack výletov (issue #32, fáza F2).
//
// PROBLÉM, ktorý rieši: prejdené/wishlist žili v localStorage (prežije zatvorenie
// tabu, ale je to JEDEN prehliadač), a hodnotenia, plány, inzeráty a triplist žili
// v **sessionStorage** — teda zmizli používateľovi pri zatvorení tabu. Slice B
// (žiadosti medzi ľuďmi) sa na tom nedá ani otestovať.
//
// VZOR: hydrate-once + write-through (plán §F2). NIE async čítačky.
//   1. `hydratePackStore()` sa raz pri vstupe do /pack stiahne stav z Supabase do
//      localStorage a ohlási to eventom.
//   2. Čítačky (`readWalkedIds()` a spol.) ostávajú SYNCHRÓNNE a čítajú lokálne —
//      preto sa nemusí prepisovať pol /pack (volajú sa v renderi na desiatkach miest).
//   3. Zápis ide optimisticky lokálne a súčasne do DB. Keď sieť padne, operácia sedí
//      vo fronte a odošle sa neskôr — klik sa nestratí. Toto zároveň drží PWA-first
//      sľub: appka musí fungovať na chodníku bez signálu.
//
// ČO JE ZDROJ PRAVDY: DB, ale len pre domény, ktoré nemajú nevyslanú frontu. Pull
// nikdy neprepíše doménu, ktorá má vo fronte čakajúce zápisy (inak by offline klik
// zmizol pri prvom online refreshi).
//
// ROZHODNUTIE (plány vs. triplist): `trp-plans` aj `dogypt.triplist.v1` mapujú na tú
// istú tabuľku `user_trips`. Zdroj pravdy je TRIPLIST — plán je len to, čo sa doň
// ešte nemigrovalo (`seedTriplistFromPlans`). Plány preto do DB zapisujú len tripy,
// ktoré v tripliste ešte nie sú, a hydratácia ich rekonštruuje ako triplist entry.
//
// ⚠️ Bez prihlásenia (DEV_NOAUTH, odhlásený návštevník) beží celý store LOKÁLNE.
// Žiadny zápis sa nestratí ani nevyhodí chybu — len sa nikam neodošle.
// ─────────────────────────────────────────────────────────────────────────────
/* eslint-disable @typescript-eslint/no-explicit-any --
   VEDOMÉ ROZHODNUTIE (plán zadanie-db-migracia §2, nie nedbalosť): `src/integrations/supabase/
   types.ts` je zastaraný — pozná JEDINÚ tabuľku (`pack_members`), preto celý /pack ide cez
   `(supabase as any).from(...)`. Regenerovať typy pre 7 nových tabuliek by znamenalo prepísať
   generovaný súbor proti DEV schéme (LIVE ju ešte nemá), takže `as any` držíme — ale VÝHRADNE
   tu, v jednom dátovom module, nie rozsypané po komponentoch. Regenerácia typov je samostatná
   úloha, keď bude migrácia aj na LIVE. */
import { trackPack } from './packAnalytics';
import { supabase } from '@/integrations/supabase/client';
import { shared } from './sharedFetch';
import { uploadPackTripPhoto } from '@/services/cloudinaryService';
import { takeUploadBlob } from '@/components/pack/addtrip/photoOptimize';
import { withStorageRoom } from './storageGuard';
import { bigGet, bigSet, bigDel } from './bigStore';
import type { HeroTrail } from '@/data/heroTrails.generated';

// ── úložisko ────────────────────────────────────────────────────────────────
// localStorage s fallbackom na sessionStorage (private mode). Rovnaká probe ako
// mala tripShared.tsx — presunutá sem, nech je úložisko /packu na jednom mieste.
export const packStorage: Storage = (() => {
  try { const k = '__trp_probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; }
  catch { return sessionStorage; }
})();

export const PACK_KEYS = {
  walked: 'trp-walked-ids',
  // Kedy som výlet prešiel (`trip_walked.walked_at`, ms) — len na poradie PREJDENÝCH v tripliste
  // (Matej 15. 10. 2026: „prejdené výlety sa posledné ukazovali naľavo").
  walkedAt: 'trp-walked-at-v1',
  // K4 (26. 10. 2026): výlet, ktorý mi zapísal pawmate — `trip_walked.acted_by/acted_name` → štítok v tripliste.
  walkedBy: 'trp-walked-by-v1',
  fav: 'trp-fav-ids',
  localTrails: 'trp-local-trails',
  // Sprievodné údaje k `localTrails`, ktoré sa NEZMESTIA do `HeroTrail` (payload je obsah
  // výletu, nie jeho stav v moderácii): kto ho nahodil a či je schválený. Bez toho appka
  // z lokálneho zoznamu nevie odlíšiť MÔJ čakajúci návrh od CUDZIEHO schváleného výletu —
  // `pack_trips_read` vracia oboje (viď migrácia 20260730_pack_trips_db.sql §8).
  localTrailsMeta: 'trp-local-trails-meta-v1',
  votes: 'trp-votes-v2',
  plans: 'trp-plans',
  events: 'trp-events-v2',
  triplist: 'dogypt.triplist.v1',
  // Zbalenie sekcie OPEN TRIPS v tripliste (Matej 1. 9. 2026) — čisto lokálna preferencia
  // zobrazenia, nesynchronizuje sa s DB.
  openTripsCollapsed: 'trp-opentrips-collapsed',
  // Zbalenie archívu PREJDENÝCH v MOJICH VÝLETOCH (#43, 18. 9. 2026). Pás bol jeden
  // rad, v ktorom sa nadchádzajúci výlet strácal medzi desiatkami prejdených; odteraz sú
  // to dve sekcie a archív si smie človek zavrieť. Tá istá úvaha ako `openTripsCollapsed`:
  // preferencia zobrazenia, nesynchronizuje sa s DB.
  myWalkedCollapsed: 'trp-mywalked-collapsed',
  // PSIE VÝLETY (17. 9. 2026, B20) — `{ '<dog_id>': ['slug', …] }`, zrkadlo tabuľky
  // `dog_trips`. ⚠️ ODVODENÉ, nie druhý zdroj pravdy: kto prešiel, hovorí ďalej
  // `walked` vyššie (= ČLOVEK, pútnik); toto hovorí len KTORÝ PES pri tom bol.
  dogTrips: 'trp-dog-trips-v1',
  // PREPIS VÝLETU Z DATASETU (Matej 5. 10. 2026: „daj mi možnosť upravovať všetky tripy, lebo
  // ja som autor"). `{ '<id>': Partial<HeroTrail> }` — zakladateľove úpravy výletov, ktoré
  // nežijú v `localTrails`, ale v kóde (`HERO_TRAILS`, `HERO_JOURNEYS`). Zrkadlo riadkov
  // `pack_trips` so slugom `ovr-<id>`, viď `saveTrailOverride()`.
  trailOverrides: 'trp-trail-overrides-v1',
  // Stanovačka / roadtrip označené na TRIPSTATS (Matej 8. 11. 2026). `{ '<slug>': kind }`, zrkadlo `trip_marks`.
  tripKinds: 'trp-trip-kinds-v1',
  tripNights: 'trp-trip-nights-v1',
} as const;

const QUEUE_KEY = 'trp-sync-queue-v1';
const MIGRATED_KEY = 'trp-db-migrated-v1';
const HYDRATED_EVENT = 'pack-store-hydrated';

export function readJson<T>(key: string, fallback: T): T {
  try { const raw = packStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; }
  catch { return fallback; }
}
export function writeJson(key: string, val: unknown): boolean {
  const raw = JSON.stringify(val);
  return withStorageRoom(() => { packStorage.setItem(key, raw); }, packStorage);
}

// Plná schránka sa uprace sama — `withStorageRoom` a celé odôvodnenie žije v `storageGuard.ts`
// (od 21. 11. 2026 stráži KAŽDÝ zápis do localStorage v appke, nielen tento modul).
export { withStorageRoom, STORAGE_REPORT_KEY } from './storageGuard';
/** Stav členmi nahodeného výletu v moderácii (`pack_trips.status`) + či je môj. */
export interface LocalTrailMeta { status: 'pending' | 'approved' | 'rejected' | string; mine: boolean }

/**
 * Statusy k `trp-local-trails`. PRÁZDNA mapa = ešte sa nehydratovalo (alebo sa beží offline),
 * NIE „nič nie je schválené" — volajúci to musí rozlíšiť, inak by po odhlásení/výpadku spadli
 * body za nahodené výlety na nulu.
 */
export const readLocalTrailMeta = (): Record<string, LocalTrailMeta> =>
  readJson<Record<string, LocalTrailMeta>>(PACK_KEYS.localTrailsMeta, {});

export const readStringSet = (key: string): Set<string> => new Set(readJson<string[]>(key, []));
export const writeStringSet = (key: string, s: Set<string>): boolean => writeJson(key, Array.from(s));

// ── fronta zápisov ──────────────────────────────────────────────────────────
// Operácia je zámerne bez `user_id` — dopĺňa sa až pri odoslaní z aktuálnej session.
// Keby sedelo v operácii, po prelogovaní by sa odoslalo cudzie id (RLS by ho aj tak
// odmietla, ale fronta by sa nikdy nevyprázdnila).
type SyncOp =
  | { kind: 'upsert'; tbl: string; row: Record<string, unknown>; onConflict?: string; own?: 'user_id' | 'host_id' | 'author_id' }
  | { kind: 'delete'; tbl: string; match: Record<string, unknown>; own?: 'user_id' | 'host_id' | 'author_id' };

// Strop, nech offline zápisy nenafúknu localStorage do quoty (radšej stratiť
// najstaršie operácie a vedieť o tom, než rozbiť celý store).
const QUEUE_MAX = 800;

const readQueue = (): SyncOp[] => readJson<SyncOp[]>(QUEUE_KEY, []);
const writeQueue = (q: SyncOp[]) => writeJson(QUEUE_KEY, q.slice(-QUEUE_MAX));

function enqueue(ops: SyncOp[]): void {
  if (!ops.length) return;
  writeQueue([...readQueue(), ...ops]);
  void flushQueue();
}

/** Ktoré tabuľky majú nevyslané zápisy — pull ich nesmie prepísať. */
const pendingTables = (): Set<string> => new Set(readQueue().map((o) => o.tbl));

let flushing = false;
let cachedUserId: string | null = null;

let cachedEmail: string | null = null;

async function currentUserId(): Promise<string | null> {
  if (cachedUserId) return cachedUserId;
  try {
    const { data } = await supabase.auth.getSession();
    cachedUserId = data.session?.user?.id ?? null;
    cachedEmail = data.session?.user?.email ?? null;
    if (cachedUserId) adoptOwner(cachedUserId);
    return cachedUserId;
  } catch { return null; }
}

// Founder = účet, ktorému founder seed patrí (jeho história prejdených trás je reálna).
// Rovnaká adresa ako admin allowlist v pack_members policy — jeden zdroj, žiadny nový flag.
const FOUNDER_EMAIL = 'hekthorsk@gmail.com';
const isFounderAccount = () => (cachedEmail ?? '').toLowerCase() === FOUNDER_EMAIL;

/**
 * Odmietla to DB (RLS, tvar dát), alebo to len neprešlo? postgrest-js vracia aj PÁD SIETE ako
 * `{ error }` — vtedy má `code` prázdny (''). Prázdny kód teda NIE JE odmietnutie a operácia
 * musí ostať vo fronte. To isté vypršaný/neplatný token (PGRST301–303): po obnove prejde.
 * Rovnaké pravidlo ako `if (!error.code) throw error` vo fronte výletov nižšie.
 */
const AUTH_CODES = new Set(['PGRST301', 'PGRST302', 'PGRST303']);
// Audit 22. 12. 2026 (2. kolo): trvalá chyba BEZ kódu (413, ne-JSON telo z brány) by hlavu fronty
// držala navždy a všetko za ňou by stálo. HTTP status to rozlíši: pád siete má status 0,
// 4xx (okrem 401/408/429 = token, timeout, limit) je trvalé odmietnutie.
const RETRY_STATUS = new Set([401, 408, 429]);
function isDbRejection(error: { code?: unknown }, status?: number): boolean {
  const code = typeof error?.code === 'string' ? error.code : '';
  if (code === '' && typeof status === 'number' && status >= 400 && status < 500 && !RETRY_STATUS.has(status)) return true;
  return code !== '' && !AUTH_CODES.has(code);
}

/**
 * Odošle frontu. Vracia počet odoslaných operácií.
 * Operácia, ktorú DB odmietne kvôli DÁTAM (RLS, chybný tvar), sa zahodí — inak by
 * zablokovala frontu navždy. Sieťová chyba operáciu NEZAHADZUJE (skúsi sa znova).
 */
export async function flushQueue(): Promise<number> {
  if (flushing) return 0;
  const uid = await currentUserId();
  if (!uid) return 0;                      // bez prihlásenia sa nikam neposiela
  flushing = true;
  let sent = 0;
  let rejected = 0;
  let lastRej: { tbl: string; msg: string } = { tbl: '?', msg: '' };
  try {
    let q = readQueue();
    while (q.length) {
      const op = q[0];
      const ownCol = op.own ?? 'user_id';
      try {
        if (op.kind === 'upsert') {
          const { error, status } = await (supabase as any)
            .from(op.tbl)
            .upsert({ ...op.row, [ownCol]: uid }, op.onConflict ? { onConflict: op.onConflict } : undefined);
          if (error) throw Object.assign(new Error(error.message), { pg: isDbRejection(error, status) });
        } else {
          const { error, status } = await (supabase as any)
            .from(op.tbl)
            .delete()
            .match({ ...op.match, [ownCol]: uid });
          if (error) throw Object.assign(new Error(error.message), { pg: isDbRejection(error, status) });
        }
        sent += 1;
        q = readQueue().slice(1);          // znovu prečítať: medzitým mohol pribudnúť zápis
        writeQueue(q);
      } catch (e: unknown) {
        if ((e as { pg?: boolean })?.pg) {
          // Odmietla to DB, nie sieť → opakovanie nepomôže, operáciu zahodíme.
          console.warn('[packStore] zápis odmietnutý, zahodené:', op.tbl, (e as Error).message);
          rejected += 1;
          lastRej = { tbl: op.tbl, msg: (e as Error).message };
          q = readQueue().slice(1);
          writeQueue(q);
          continue;
        }
        break;                             // sieť — necháme frontu na neskôr
      }
    }
  } finally { flushing = false; }
  if (rejected) announceRejected(lastRej.tbl, lastRej.msg);
  return sent;
}

/**
 * 🔴 ODMIETNUTÝ ZÁPIS SA UŽ NETVÁRI AKO ULOŽENÝ (audit 5. 10. 2026). Do vtedy ostal len
 * `console.warn`: výlet, hodnotenie či „prejdené" svietilo lokálne, server ho nemal a na
 * inom zariadení chýbalo — kým ho ďalší pull (pri ďalšej návšteve) ticho neprepísal.
 * Teraz: hláška v jazyku appky + nové stiahnutie stavu zo servera, aby obrazovka hneď
 * ukazovala pravdu. Mimo Reactu, preto `toast` z use-toast a jazyk z `dogypt_lang`.
 */
const REJECTED_MSG: Record<string, string> = {
  en: "Your last change wasn't saved — we restored the last saved state.",
  sk: 'Posledná zmena sa neuložila — vrátili sme posledný uložený stav.',
  cs: 'Poslední změna se neuložila — vrátili jsme poslední uložený stav.',
};
// 🔴 POISTKA PROTI SLUČKE (24. 10. 2026): hláška + nové stiahnutie najviac raz za minútu.
// `user_trips.trip_date` bol `date` a plán „2027-08" DB odmietla; stiahnutie upozornilo
// obrazovku, tá triplist zapísala znova a ten istý odmietnutý zápis šiel späť — ~100×
// za sekundu a červená hláška naveky. Každá budúca odmietnutá vec by spravila to isté.
let lastRejectedAt = 0;
function announceRejected(tbl = '?', msg = ''): void {
  const now = Date.now();
  if (now - lastRejectedAt < 60_000) return;
  lastRejectedAt = now;
  // Aj MY sa to dozvieme (12. 10. 2026): `update_own_trip` padal 400 a vedela o tom len testerka.
  // Stráž ho číta z PostHogu (`scripts/ops/analytics-watchdog.mjs`, kontrola pack_write_rejected).
  trackPack('pack_write_rejected', { tbl, msg: String(msg).slice(0, 200) });
  if (typeof window === 'undefined') return;
  let lang = 'en';
  try { lang = (window.localStorage.getItem('dogypt_lang') || navigator.language || 'en').slice(0, 2).toLowerCase(); } catch { /* private mode */ }
  void import('@/hooks/use-toast').then(({ toast }) => toast({ title: REJECTED_MSG[lang] ?? REJECTED_MSG.en, variant: 'destructive' }));
  // Nové stiahnutie: `hydratePackStore` je raz za návštevu (drží prísľub) — uvoľníme ho.
  window.setTimeout(() => { hydrating = null; void hydratePackStore(); }, 0);
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { void flushQueue(); void processTripUploadQueue(); });
}

// ── tvary (štruktúrne, zámerne bez importu z packCommunity/triplist) ────────
// packCommunity.ts aj triplist.ts importujú TENTO modul, takže opačný import by
// vyrobil cyklus. Store potrebuje len tie polia, ktoré ide do DB.
interface VoteLike { tripId: string; rating?: number; difficulty?: string; crowd?: string; comment?: string; when?: string; hazards?: string[]; at: number }
interface PlanLike { tripId: string; date?: string; intent?: string; at: number }
// ⚠️ `host`, `at` a `joinedByMe` sú tu VOLITEĽNÉ, hoci v `PartnerEvent` (packCommunity.ts)
// sú POVINNÉ. Práve tá medzera spôsobila, že prekladač nechal prejsť hydratáciu nižšie, ktorá
// ich nevypĺňala — a `ev.host.charAt(0)` v karte inzerátu potom zhodil CELÚ mapu, len čo
// človek klikol na UDALOSTI. Voliteľné ostávajú (staré záznamy ich naozaj nemajú), ale kto
// z tohto tvaru skladá `PartnerEvent`, MUSÍ ich doplniť.
interface EventLike { id: string; tripId: string; dates?: string[]; month?: string; socialization?: string; closed?: boolean; hostIsMe?: boolean; host?: string; at?: number; joinedByMe?: boolean; travel?: unknown }
interface TriplistLike { tripId: string; date?: string; status: string; openness: string; joiners?: unknown[]; requests?: unknown[]; addedAt: number }

const isoOf = (ms: number): string => new Date(ms || Date.now()).toISOString();
const msOf = (iso: string | null | undefined): number => (iso ? Date.parse(iso) : Date.now());

// ── write-through: prejdené / wishlist ──────────────────────────────────────
// Diff sa počíta proti tomu, čo JE v localStorage — teda proti poslednému známemu
// stavu. Netreba druhý snapshot a hydratácia sa tým sama „neodošle spať".
function persistSetDiff(key: string, tbl: string, next: Set<string>, extra: Record<string, unknown> = {}): void {
  const prev = readStringSet(key);
  writeStringSet(key, next);
  const ops: SyncOp[] = [];
  const added: string[] = [];
  next.forEach((slug) => { if (!prev.has(slug)) { added.push(slug); ops.push({ kind: 'upsert', tbl, row: { trip_slug: slug, ...extra } }); } });
  prev.forEach((slug) => { if (!next.has(slug)) ops.push({ kind: 'delete', tbl, match: { trip_slug: slug } }); });
  // Meranie (v1-posthog): `pack_trip_walked` sa berie z PRÍRASTKU diffu, nie z kliku v UI —
  // ✓ prejdené sa dá zapnúť z článku výletu aj z mapy a obe cesty končia tu.
  // ⚠️ Hromadný zápis sa NEMERIA. Founder seed (`scheduleFounderSeed`) a hydratácia zapíšu
  // desiatky slugov naraz; jeden človek by tak za sekundu vyrobil 40 „prešiel som to".
  // Reálny klik je vždy jeden slug.
  if (tbl === 'trip_walked' && added.length === 1) trackPack('pack_trip_walked', { slug: added[0] });
  enqueue(ops);
}

/** Kedy som výlet prešiel (ms). Chýba = ešte nesynchronizované, teda práve teraz. */
export const readWalkedAt = (): Record<string, number> => readJson<Record<string, number>>(PACK_KEYS.walkedAt, {});
export const readWalkedBy = (): Record<string, { id: string | null; name: string | null }> => readJson(PACK_KEYS.walkedBy, {});
export const persistWalked = (next: Set<string>) => persistSetDiff(PACK_KEYS.walked, 'trip_walked', next);

/** Moje označenie prejdeného výletu. `none` = zo zápisu vyplýva druh, ale člen ho odmietol. */
export type TripKind = 'stay' | 'roadtrip' | 'none';
export const readTripKinds = (): Record<string, TripKind> => readJson<Record<string, TripKind>>(PACK_KEYS.tripKinds, {});
export const readTripNights = (): Record<string, number> => readJson<Record<string, number>>(PACK_KEYS.tripNights, {});
/** Noci v stane, ktoré člen zadal sám. */
export function setTripNights(slug: string, nights: number): Record<string, number> {
  const next = { ...readTripNights(), [slug]: nights };
  writeJson(PACK_KEYS.tripNights, next);
  enqueue([{ kind: 'upsert', tbl: 'trip_marks', row: { trip_slug: slug, kind: 'stay', nights }, onConflict: 'user_id,trip_slug' }]);
  return next;
}
/** Zapíše lokálne a pošle do frontu; `null` označenie zruší. Vráti novú mapu. */
export function setTripKind(slug: string, kind: TripKind | null): Record<string, TripKind> {
  const next = { ...readTripKinds() };
  if (kind) next[slug] = kind; else delete next[slug];
  writeJson(PACK_KEYS.tripKinds, next);
  enqueue([kind
    ? { kind: 'upsert', tbl: 'trip_marks', row: { trip_slug: slug, kind }, onConflict: 'user_id,trip_slug' }
    : { kind: 'delete', tbl: 'trip_marks', match: { trip_slug: slug } }]);
  return next;
}
export const persistFav = (next: Set<string>) => persistSetDiff(PACK_KEYS.fav, 'trip_fav', next);

// ── write-through: PSIE VÝLETY (`dog_trips`, B20 — Matej 17. 9. 2026) ───────
//
// 🔒 PÚTNIK SA TÝMTO NEDELÍ. Body, level ani km v hlavičke `/map` sa odtiaľto
// nečítajú — tie ostávajú človeku a ich zdroj je `trip_walked`. Tu sa drží
// jediná vec navyše: KTORÝ pes pri tom bol.
//
// Prečo to appka píše, keď to vie odvodiť trigger v DB: trigger pripíše výlet
// VŠETKÝM živým psom účtu (najlepší odhad), ale len sprievodca zápisu pozná
// posádku. Preto dva vstupy — `attributeDogTrips` (odhad, dopĺňa) a
// `setDogTripCrew` (rozhodnutie človeka, prepisuje).
export const readDogTrips = (): Record<string, string[]> =>
  readJson<Record<string, string[]>>(PACK_KEYS.dogTrips, {});

const writeDogTrips = (m: Record<string, string[]>) => writeJson(PACK_KEYS.dogTrips, m);

/** Lokálny zápis: `slug` pribudne psom v `dogIds`, ostatným sa odoberie (keď `exclusive`). */
function applyDogTripsLocal(slug: string, dogIds: string[], exclusive: boolean): void {
  const cur = readDogTrips();
  const next: Record<string, string[]> = {};
  for (const [dogId, slugs] of Object.entries(cur)) {
    const keep = exclusive || !dogIds.includes(dogId) ? slugs.filter((s) => s !== slug) : slugs;
    next[dogId] = keep;
  }
  for (const dogId of dogIds) next[dogId] = [...new Set([...(next[dogId] ?? []), slug])];
  writeDogTrips(next);
}

/**
 * ODHAD: výlet prešiel človek a nepovedal, s ktorým psom ⇒ pripíše sa všetkým
 * zadaným (volajúci posiela ŽIVÉ psy účtu). Nič neodoberá — ručne vymenovaná
 * posádka staršieho výletu ostáva, ako bola.
 * ⚠️ Zrkadlí to, čo v DB spraví trigger `dog_trips_sync_walked`. Píše sa to aj
 * odtiaľto, lebo bez toho by sa psí profil o výlete dozvedel až po ďalšej
 * hydratácii — a offline (PWA na chodníku) vôbec.
 */
export function attributeDogTrips(slug: string, dogIds: string[]): void {
  if (!dogIds.length) return;
  applyDogTripsLocal(slug, dogIds, false);
  enqueue(dogIds.map((dogId) => ({
    kind: 'upsert' as const, tbl: 'dog_trips', onConflict: 'dog_id,trip_slug',
    row: { dog_id: dogId, trip_slug: slug, source: 'auto' },
  })));
}

/**
 * ROZHODNUTIE: v sprievodcovi človek vymenoval posádku ⇒ pre tento výlet platí
 * presne ona. Odhad triggeru sa prepíše — najprv mazanie, potom zápis (fronta je
 * FIFO, takže poradie drží aj po výpadku siete).
 */
export function setDogTripCrew(slug: string, dogIds: string[]): void {
  applyDogTripsLocal(slug, dogIds, true);
  enqueue([
    { kind: 'delete' as const, tbl: 'dog_trips', match: { trip_slug: slug } },
    ...dogIds.map((dogId) => ({
      kind: 'upsert' as const, tbl: 'dog_trips', onConflict: 'dog_id,trip_slug',
      row: { dog_id: dogId, trip_slug: slug, source: 'crew' },
    })),
  ]);
}

/** Človek výlet odťukol ⇒ zásluha zaniká aj psovi (to isté robí trigger v DB). */
export function clearDogTrip(slug: string): void {
  applyDogTripsLocal(slug, [], true);
  enqueue([{ kind: 'delete' as const, tbl: 'dog_trips', match: { trip_slug: slug } }]);
}

// ── write-through: hodnotenia ───────────────────────────────────────────────
export function persistVotes(next: Record<string, VoteLike>): void {
  const prev = readJson<Record<string, VoteLike>>(PACK_KEYS.votes, {});
  writeJson(PACK_KEYS.votes, next);
  const ops: SyncOp[] = [];
  for (const [slug, v] of Object.entries(next)) {
    if (JSON.stringify(prev[slug]) === JSON.stringify(v)) continue;
    ops.push({
      kind: 'upsert', tbl: 'trip_votes', onConflict: 'user_id,trip_slug',
      row: {
        trip_slug: slug, rating: v.rating ?? null, difficulty: v.difficulty ?? null,
        crowd: v.crowd ?? null, comment: v.comment ?? null,
        when_ym: v.when ?? null, hazards: v.hazards ?? [], at: isoOf(v.at),
      },
    });
    // Meranie: hodnotenie sa ráta len keď sa zmenil počet packiek. Dopísaný komentár alebo
    // opravená obtiažnosť idú tým istým zápisom, ale „ohodnotil výlet" to nie je.
    if (v.rating != null && prev[slug]?.rating !== v.rating) trackPack('pack_trip_rated', { slug, rating: v.rating });
  }
  for (const slug of Object.keys(prev)) if (!next[slug]) ops.push({ kind: 'delete', tbl: 'trip_votes', match: { trip_slug: slug } });
  enqueue(ops);
}

// ── write-through: môj výlet (triplist) ─────────────────────────────────────
// `joiners`/`requests` sa ZÁMERNE neposielajú: to je doména `trip_requests` a wiring
// Slice B je samostatné issue (#41). Tu ide len dátum, status a otvorenosť.
export function persistTriplist(next: Record<string, TriplistLike>): void {
  const prev = readJson<Record<string, TriplistLike>>(PACK_KEYS.triplist, {});
  writeJson(PACK_KEYS.triplist, next);
  const ops: SyncOp[] = [];
  const same = (a?: TriplistLike, b?: TriplistLike) =>
    a && b && a.date === b.date && a.status === b.status && a.openness === b.openness;
  for (const [slug, t] of Object.entries(next)) {
    if (same(prev[slug], t)) continue;
    ops.push({
      kind: 'upsert', tbl: 'user_trips', onConflict: 'user_id,trip_slug',
      row: { trip_slug: slug, trip_date: t.date || null, status: t.status, openness: t.openness },
    });
  }
  for (const slug of Object.keys(prev)) if (!next[slug]) ops.push({ kind: 'delete', tbl: 'user_trips', match: { trip_slug: slug } });
  enqueue(ops);
}

// ── write-through: plány ────────────────────────────────────────────────────
// Plán je „predtriplistová" forma toho istého faktu. Do DB ide len ako `user_trips`
// riadok a len keď pre daný trip ešte žiadny triplist záznam neexistuje — inak by
// dva zdroje pravdy prepisovali jeden riadok navzájom.
export function persistPlans(next: PlanLike[]): void {
  const prev = readJson<PlanLike[]>(PACK_KEYS.plans, []);
  writeJson(PACK_KEYS.plans, next);
  const triplist = readJson<Record<string, TriplistLike>>(PACK_KEYS.triplist, {});
  const prevBySlug = new Map(prev.map((p) => [p.tripId, p]));
  const ops: SyncOp[] = [];
  for (const p of next) {
    if (triplist[p.tripId]) continue;
    const before = prevBySlug.get(p.tripId);
    if (before && before.date === p.date && before.intent === p.intent) continue;
    ops.push({
      kind: 'upsert', tbl: 'user_trips', onConflict: 'user_id,trip_slug',
      row: {
        trip_slug: p.tripId,
        trip_date: /^\d{4}-\d{2}-\d{2}$/.test(p.date ?? '') ? p.date : null,
        status: p.intent === 'partner' ? 'looking' : 'solo',
        openness: p.intent === 'partner' ? 'open' : 'closed',
      },
    });
  }
  const nextSlugs = new Set(next.map((p) => p.tripId));
  for (const p of prev) if (!nextSlugs.has(p.tripId) && !triplist[p.tripId]) ops.push({ kind: 'delete', tbl: 'user_trips', match: { trip_slug: p.tripId } });
  enqueue(ops);
}

// ── write-through: inzeráty ─────────────────────────────────────────────────
// Posielajú sa VÝHRADNE moje (`hostIsMe`). Seed/mock inzeráty (`seed-event-*`) nie sú
// ničí reálny obsah a do DB nepatria.
export function persistEvents(next: EventLike[]): void {
  const prev = readJson<EventLike[]>(PACK_KEYS.events, []);
  writeJson(PACK_KEYS.events, next);
  const mine = (e: EventLike) => e.hostIsMe === true && !e.id.startsWith('seed-');
  const prevById = new Map(prev.filter(mine).map((e) => [e.id, e]));
  const ops: SyncOp[] = [];
  for (const e of next.filter(mine)) {
    const before = prevById.get(e.id);
    if (before && JSON.stringify(before) === JSON.stringify(e)) continue;
    ops.push({
      kind: 'upsert', tbl: 'trip_events', onConflict: 'host_id,client_id', own: 'host_id',
      row: {
        client_id: e.id, trip_slug: e.tripId, dates: e.dates ?? [],
        month: e.month ?? null, socialization: e.socialization ?? null, closed: e.closed ?? false,
        // AKO SA TAM IDE (stĺpec `travel jsonb`, migrácia 20260827). Posiela sa `null`, nie
        // `undefined` — pri upserte by sa vynechaný kľúč tváril ako „nemeň", takže vymazaná
        // doprava by v DB ostala visieť aj potom, čo ju človek odobral.
        travel: e.travel ?? null,
      },
    });
  }
  const nextIds = new Set(next.filter(mine).map((e) => e.id));
  for (const id of prevById.keys()) if (!nextIds.has(id)) ops.push({ kind: 'delete', tbl: 'trip_events', match: { client_id: id }, own: 'host_id' });
  enqueue(ops);
}

// ── privacy close-through: trip_events (issue #42) ──────────────────────────
// AddTripLog (PackMap.tsx submitAddTripDraft) môže pri "Looking for pack" spolu s
// user_trips vytvoriť aj vlastný `trip_events` riadok — TEN má svoj vlastný `closed`
// príznak a vlastnú RLS politiku (`trip_events_read_open`: vidí ho KAŽDÝ platiaci člen,
// kým `closed=false`, BEZ OHĽADU na `user_trips.openness`). Keď človek výlet neskôr
// SPRIVATIZUJE cez "Who can see this trip" (PackTriplist.tsx `setVisibility`), tá zmena
// sedí len v `user_trips` — bez tejto funkcie by inzerát ostal verejný navždy, hoci appka
// tvrdí "Private". PackTriplist.tsx a PackMap.tsx sú DVE rôzne stránky s vlastným React
// state, takže to nejde riešiť volaním `setEvents()` priamo — packStore je jediné
// spoločné miesto (localStorage `trp-events-v2` + DB).
export function closeMyTripEvents(tripSlug: string): void {
  const events = readJson<EventLike[]>(PACK_KEYS.events, []);
  let changed = false;
  const next = events.map((e) => {
    if (e.tripId !== tripSlug || e.hostIsMe !== true || e.id.startsWith('seed-') || e.closed === true) return e;
    changed = true;
    return { ...e, closed: true };
  });
  if (!changed) return;
  writeJson(PACK_KEYS.events, next);
  const ops: SyncOp[] = next
    .filter((e) => e.tripId === tripSlug && e.hostIsMe === true && !e.id.startsWith('seed-'))
    .map((e) => ({
      kind: 'upsert', tbl: 'trip_events', onConflict: 'host_id,client_id', own: 'host_id',
      row: {
        client_id: e.id, trip_slug: e.tripId, dates: e.dates ?? [],
        month: e.month ?? null, socialization: e.socialization ?? null, closed: true,
      },
    }));
  enqueue(ops);
}

// ── write-through: členmi nahodené výlety (pack_trips, issue #32 fáza F5) ──────────────────
// Odlišné od domén vyššie: fotky sú dnes v `trp-local-trails` uložené ako base64 (tripShared.tsx
// `writeLocalTrails`) a DB stĺpec `pack_trips.payload` ich smie niesť len ako Cloudinary URL
// (migrácia §7 komentár). Medzi „nový trip pribudol" a „zápis do SyncOp fronty" preto MUSÍ byť
// async krok (upload) — čo obyčajná `SyncOp` fronta nevie (spracúva hotové riadky, nie kroky).
// Vlastná malá fronta (`trp-trip-upload-pending-v1`, slugy) preto obaľuje tento async krok:
// slug sa z nej odstráni AŽ keď sú všetky fotky nahraté A upsert je bezpečne v `SyncOp` fronte
// (tá už offline/reload prežije sama — viď `enqueue`/`flushQueue` vyššie).
const TRIP_PENDING_KEY = 'trp-trip-upload-pending-v1';
const TRIP_MIGRATED_KEY = 'trp-trips-db-migrated-v1';

const OVR_PENDING_KEY = 'trp-trail-overrides-pending-v1';
// Magistrály, ktoré som PREVZAL ja (`pack_trips.author_id` = ja pri `claimed`) — ceruzka v článku.
const MY_CLAIMS_KEY = 'trp-my-journey-claims-v1';
/** Podpis posledného plného pullu `pack_trips` — šetrí egress, viď hydratáciu. */
const TRIPS_SIG_KEY = 'trp-pack-trips-sig-v1';
const TRIPS_FULL_EVERY_MS = 6 * 3600_000;
const readTripPending = (): string[] => readJson<string[]>(TRIP_PENDING_KEY, []);
const writeTripPending = (ids: string[]): void => { writeJson(TRIP_PENDING_KEY, Array.from(new Set(ids))); };

/**
 * ZMAZANIE členmi nahodeného výletu z `pack_trips` (2026-08-22).
 *
 * ⚠️ BEZ TOHTO SA VÝLET ZMAZAŤ NEDÁ, len na oko. Hydratácia nižšie robí
 * `writeJson(PACK_KEYS.localTrails, fromDb)` — teda `trp-local-trails` PREPÍŠE celým
 * obsahom `pack_trips`, nezlučuje. Odstránenie len z prehliadača preto vydrží presne
 * do najbližšieho prihlásenia (alebo do ďalšieho pullu na inom zariadení) a výlet aj
 * s pinom sa vráti. Vyzeralo by to ako „mazanie sa neukladá", pritom sa ukladá — len
 * ho server o chvíľu prebije.
 *
 * Poradie: najprv VON z čakajúcej fronty uploadu (inak by `processTripUploadQueue()`
 * stihol nahrať práve zmazaný výlet naspäť a delete by dopadol na už neexistujúci
 * riadok), potom delete op, potom meta.
 */
export function deletePackTrip(slug: string): void {
  writeTripPending(readTripPending().filter((s) => s !== slug));
  enqueue([{ kind: 'delete', tbl: 'pack_trips', match: { slug }, own: 'author_id' }]);
  const meta = readJson<Record<string, LocalTrailMeta>>(PACK_KEYS.localTrailsMeta, {});
  if (slug in meta) { delete meta[slug]; writeJson(PACK_KEYS.localTrailsMeta, meta); }
}

/** Volá `writeLocalTrails` (tripShared.tsx) pre každý nový/nemigrovaný trip id. Idempotentné —
 *  bezpečné volať opakovane, slug sa vo fronte nezduplikuje. */
export function queueLocalTripUpload(ids: string[]): void {
  if (!ids.length) return;
  if (tripInflight && ids.includes(tripInflight)) tripInflightRequeued = true;
  writeTripPending([...readTripPending(), ...ids]);
  void processTripUploadQueue();
}

let tripProcessing = false;
// Slug, ktorý práve ide hore, a či ho počas uploadu niekto zaradil znova (EN preklad, úprava).
let tripInflight: string | null = null;
let tripInflightRequeued = false;

async function processTripUploadQueue(): Promise<void> {
  if (tripProcessing) return;
  const uid = await currentUserId();
  if (!uid) return; // DEV_NOAUTH / odhlásený návštevník — beží čisto lokálne, nič sa neodosiela
  tripProcessing = true;
  try {
    let pending = readTripPending();
    while (pending.length) {
      const slug = pending[0];
      const trail = readJson<HeroTrail[]>(PACK_KEYS.localTrails, []).find((t) => t.id === slug);
      if (!trail) { pending = pending.slice(1); writeTripPending(pending); continue; } // zmazaný lokálne medzitým
      // 🔴 SLUG OSTÁVA VO FRONTE, KÝM NIE JE ODOVZDANÝ (31. 10. 2026, Matejov Rosuchov).
      //    Od 11. 10. sa vyberal PRED nahrávaním fotiek — appku na iPhone uspalo po 3. fotke,
      //    `catch` sa nespustil, fronta bola prázdna, takže pull nižšie (`tripsBlocked`) prepísal
      //    `localTrails` zo servera a výlet zmizol aj z telefónu. Teraz slug odchádza až PO
      //    odovzdaní upsertu do `enqueue` (od tej chvíle blokuje pull `pendingTables`).
      //    Pôvodný dôvod (EN preklad dobehnutý počas uploadu sa zlial so slugom a stratil)
      //    rieši `tripInflightRequeued`: taký slug vo fronte ostane a prejde ešte raz.
      tripInflight = slug;
      tripInflightRequeued = false;
      const done = () => {
        const requeued = tripInflightRequeued;
        tripInflight = null;
        if (!requeued) writeTripPending(readTripPending().filter((s) => s !== slug));
      };
      try {
        const photos = await uploadTrailPhotos(slug);
        const fresh = readJson<HeroTrail[]>(PACK_KEYS.localTrails, []).find((t) => t.id === slug) ?? trail;
        // SCHVÁLENÝ výlet: RLS pustí člena len na `pending`, preto ide cez RPC `update_own_trip`
        // (bezpečné polia: fotky, popis, názov). Chyba DB sa zahodí s hláškou, sieť sa opakuje.
        // 🔴 STAV SA PÝTA SERVERA, NIE PAMÄTE (11. 10. 2026, Danka: „posledná zmena sa neuložila"
        //    pri fotkách k Dreilindenparku aj pri Fälensee). Meta je snímka z otvorenia appky —
        //    výlet, ktorý sme schválili, kým mala appku otvorenú, v nej stál ako `pending`, šiel
        //    cez upsert a RLS (`update_own_pending`) ho odmietla (42501). Jeden riadok navyše
        //    na uloženie; zlyhanie siete padne do `catch` a fronta sa zopakuje ako pri uploade.
        const { data: srv, error: stErr } = await (supabase as any).from('pack_trips').select('status').eq('slug', slug).maybeSingle();
        if (stErr && !(stErr as { code?: string }).code) throw stErr;
        const st = (srv as { status?: string } | null)?.status
          ?? readJson<Record<string, { status?: string }>>(PACK_KEYS.localTrailsMeta, {})[slug]?.status;
        if (st === 'approved') {
          const { error } = await (supabase as any).rpc('update_own_trip', { p_slug: slug, p_payload: { ...fresh, photos } });
          if (error) {
            if (!(error as { code?: string }).code) throw error;
            console.warn('[packStore] update_own_trip odmietnutý:', error.message);
            announceRejected('rpc:update_own_trip', error.message);
          }
          done();
          pending = readTripPending();
          continue;
        }
        // Zmazaný počas uploadu (`deletePackTrip` ho vyhodil z fronty) — upsert by ho vzkriesil.
        if (!readTripPending().includes(slug)) { tripInflight = null; pending = readTripPending(); continue; }
        enqueue([{
          kind: 'upsert', tbl: 'pack_trips', onConflict: 'slug', own: 'author_id',
          row: {
            slug,
            payload: { ...fresh, photos },
            km: Number.parseFloat(fresh.km) || null,
            ascent: fresh.ascentM ?? null,
            country: fresh.country ?? null,
          },
        }]);
        done();
      } catch {
        tripInflight = null; // slug vo fronte ostal — necháme ho tam
        break; // sieť padla uprostred uploadu — skúsi sa znova (online event / ďalšia hydratácia)
      }
      pending = readTripPending();
    }
  } finally { tripProcessing = false; }
}

// ── PREPIS VÝLETU Z DATASETU (5. 10. 2026) ──────────────────────────────────
// 81 výletov z datasetu je zapečených v kóde (`heroTrails.generated.ts`, generuje ho
// `plany/trails-nahadzovac-state.json`). Ich autor je Matej, takže ich má vedieť upraviť
// z appky rovnako ako člen svoj výlet — text, fotky, hodnotenie.
//
// ⚠️ PREČO NIE `localTrails`: do toho zoznamu patria výlety NAHODENÉ ČLENMI a ráta sa z neho
// „pridal som N výletov" (profil, body pútnika). Kópia datasetu by sa tam započítala ako nový
// výlet a v mape by sa nakreslil dvakrát. Prepis preto nesie len ZMENENÉ polia a kladie sa
// na pôvodný objekt (`applyTrailOverrides`), dataset ostáva základ.
//
// ⚠️ PREČO `pack_trips` A NIE NOVÁ TABUĽKA: politika `pack_trips_admin` už zakladateľovi
// povoľuje zápis s ľubovoľným stavom a `pack_trips_read` pustí `approved` každému — presne to,
// čo prepis potrebuje. Riadok má slug `ovr-<id>` (s členským výletom sa nezrazí) a pull ho
// odkladá BOKOM od `localTrails`.
// ⚠️ Prepis prežije pregenerovanie datasetu — keď ten istý výlet neskôr upravíš aj v
// `npm run trip-audit`, v appke vyhrá prepis.
export const OVR_SLUG_PREFIX = 'ovr-';
export const readTrailOverrides = (): Record<string, Partial<HeroTrail>> =>
  readJson<Record<string, Partial<HeroTrail>>>(PACK_KEYS.trailOverrides, {});
const readOvrPending = (): string[] => readJson<string[]>(OVR_PENDING_KEY, []);
const writeOvrPending = (ids: string[]): void => { writeJson(OVR_PENDING_KEY, Array.from(new Set(ids))); };

/** Položí prepisy na objekty datasetu NA MIESTE — `HERO_TRAILS` číta ~20 povrchov a každý
 *  si ho skladá sám (`[...local, ...HERO_JOURNEYS, ...HERO_TRAILS]`); mutácia zdieľaného
 *  objektu je jediné miesto, kde sa to nedá rozísť. Idempotentné. */
export function applyTrailOverrides(list: HeroTrail[]): void {
  const ovr = readTrailOverrides();
  if (!Object.keys(ovr).length) return;
  for (const tr of list) { const p = ovr[tr.id]; if (p) Object.assign(tr, p); }
}
let datasetApplied: Promise<void> | null = null;
function applyToDataset(): Promise<void> {
  datasetApplied = Promise.all([import('@/data/heroTrails.generated'), import('@/data/heroJourneys')])
    .then(([a, b]) => applyTrailOverrides([...a.HERO_TRAILS, ...(b.HERO_JOURNEYS as HeroTrail[])]))
    .catch(() => { /* bez prepisu ostane dataset — nič sa nerozbije */ });
  return datasetApplied;
}
if (typeof window !== 'undefined' && Object.keys(readTrailOverrides()).length) void applyToDataset();

/** Uloží zakladateľovu úpravu výletu z datasetu: lokálne hneď, do DB cez frontu.
 *  `false` = kvóta úložiska (rovnaký kontrakt ako `updateLocalTrail`). */
export function saveTrailOverride(id: string, patch: Partial<HeroTrail>): boolean {
  const all = readTrailOverrides();
  if (!writeJson(PACK_KEYS.trailOverrides, { ...all, [id]: { ...(all[id] ?? {}), ...patch } })) {
    // Plné aj po upratani: úprava sa uloží bez nových base64 fotiek, tie počkajú v IndexedDB
    // a fronta ich nahrá (ten istý postup ako `updateLocalTrail`, 21. 11. 2026).
    if (!patch.photos?.some((u) => u.startsWith('data:'))) return false;
    const light = { ...patch, photos: patch.photos.filter((u) => !u.startsWith('data:')) };
    if (!writeJson(PACK_KEYS.trailOverrides, { ...all, [id]: { ...(all[id] ?? {}), ...light } })) return false;
    stashTripPhotos(OVR_SLUG_PREFIX + id, patch.photos);
  }
  void applyToDataset();
  writeOvrPending([...readOvrPending(), id]);
  void processOverrideQueue();
  return true;
}

/**
 * PREVZATIE MAGISTRÁLY (Matej 5. 10. 2026: „vyplň ju ako prvý (privlastni si ju)"). Ten istý
 * nosič ako prepis zakladateľa (`ovr-<id>`), len s `claimed: true` — do DB ide cez RPC
 * `claim_journey`, lebo člen do `pack_trips` schválený riadok sám zapísať nesmie. Kto bol prvý,
 * rozhodne server; prehra (`taken`) sa prejaví pri najbližšom pulle, kde vyhrá cudzí zápis.
 */
export function claimJourney(id: string, patch: Partial<HeroTrail>): boolean {
  const ok = saveTrailOverride(id, { ...patch, claimed: true } as Partial<HeroTrail>);
  if (ok) writeJson(MY_CLAIMS_KEY, Array.from(new Set([...readMyClaims(), id])));
  return ok;
}
export const readMyClaims = (): string[] => readJson<string[]>(MY_CLAIMS_KEY, []);

/** Hmla aj karty výletov sa pýtajú naraz: kým dotaz beží, druhý volajúci dostane ten istý. */
let walkedRowsInFlight: Promise<{ data: { trip_slug: string }[] | null; error: { message: string } | null }> | null = null;
export function packWalkedRows() {
  // Bez session RPC vracia 401 (permission denied) — nevolaj ju, volajúci dostane „bez dát“.
  return walkedRowsInFlight ??= Promise.resolve(supabase.auth.getSession())
    .then(({ data: s }) => (s?.session
      ? (supabase as any).rpc('get_pack_walked_slugs')
      : { data: null, error: { message: 'no session' } }))
    .finally(() => { walkedRowsInFlight = null; }) as NonNullable<typeof walkedRowsInFlight>;
}

/** Slugy prejdené aspoň jedným členom svorky — agregát bez mien (viď migrácia
 *  20260804_fog_walked_agg.sql). Chyba = prázdny zoznam, volajúci si pridá vlastné. */
export async function fetchPackWalkedSlugs(): Promise<string[]> {
  try {
    const { data, error } = await packWalkedRows();
    if (error || !Array.isArray(data)) return [];
    return data.map((r: { trip_slug: string }) => r.trip_slug);
  } catch { return []; }
}

/**
 * EN PREKLAD PO ÚPRAVE (Matej 5. 10. 2026: „treba ošetriť tie preklady"). Úprava popisu
 * EN preklad zahadzuje (`TripEditPanel`), táto funkcia ho hneď vyrobí znova cez Edge Function
 * `translate-trip`. `null` = nepodarilo sa (offline, limit) — výlet ostane na SK fallbacku,
 * ako doteraz, a preloží sa pri ďalšom uložení.
 */
export async function translateTripDesc(text: string): Promise<string | null> {
  if (!text.trim()) return null;
  try {
    const { data, error } = await (supabase as any).functions.invoke('translate-trip', { body: { text } });
    if (error || typeof data?.en !== 'string' || !data.en.trim()) return null;
    const en = data.en.trim();
    // Poistka aj tu (11. 10. 2026): odpoveď modelu namiesto prekladu („I don't see the Slovak
    // text…") skončila v `nameEN`. Preklad nebýva trikrát dlhší než originál.
    if (en.length > text.trim().length * 3 + 60) return null;
    return en;
  } catch { return null; }
}

/**
 * 3 NÁVRHY NÁZVU S LOKALITOU (Matej 11. 10. 2026: „odbremení to človeka od rozmýšľania").
 * Edge Function `suggest-trip-name` zistí z bodov miesto (Mapy.com) a zloží názvy
 * „Lokalita: pohľad autora". Bodov ide max ~300 (riedenie) — miesto stačí odhadnúť.
 * `null` = nepodarilo sa; pole s názvom funguje ďalej bez návrhov.
 */
export async function suggestTripNames(
  path: readonly (readonly number[])[], draft: string, dogs: string[], lang: string,
): Promise<string[] | null> {
  if (!path.length) return null;
  const step = Math.max(1, Math.ceil(path.length / 300));
  const pts = path.filter((_, i) => i % step === 0 || i === path.length - 1);
  try {
    const { data, error } = await (supabase as any).functions.invoke('suggest-trip-name', { body: { path: pts, draft, dogs, lang } });
    if (error || !Array.isArray(data?.titles)) return null;
    const titles = data.titles.filter((s: unknown) => typeof s === 'string' && s.trim()) as string[];
    return titles.length ? titles : null;
  } catch { return null; }
}

let ovrProcessing = false;
async function processOverrideQueue(): Promise<void> {
  if (ovrProcessing) return;
  const uid = await currentUserId();
  if (!uid) return;
  ovrProcessing = true;
  try {
    let pending = readOvrPending();
    while (pending.length) {
      const id = pending[0];
      const ov = readTrailOverrides()[id];
      if (ov) {
        try {
          const sk = OVR_SLUG_PREFIX + id;
          const stashed = tripPhotoStash.get(sk) ?? (await bigGet<string[]>(stashKey(sk))) ?? undefined;
          const photos = [...(stashed ?? ov.photos ?? [])];
          for (let i = 0; i < photos.length; i++) {
            if (!photos[i].startsWith('data:')) continue;
            const { secureUrl } = await uploadPackTripPhoto(takeUploadBlob(photos[i]) ?? dataUrlToBlob(photos[i]), sk, i);
            photos[i] = secureUrl;
            const cur = readTrailOverrides();
            writeJson(PACK_KEYS.trailOverrides, { ...cur, [id]: { ...cur[id], photos } });
            if (stashed) stashTripPhotos(sk, photos);
          }
          if (stashed) {
            tripPhotoStash.delete(sk); void bigDel(stashKey(sk));
            const cur = readTrailOverrides();
            writeJson(PACK_KEYS.trailOverrides, { ...cur, [id]: { ...cur[id], photos } });
          }
          const fresh = readTrailOverrides()[id] ?? ov;
          if ((fresh as { claimed?: boolean }).claimed) {
            // Prevzatá magistrála — zapisuje ju server (aj zakladateľovu úpravu, autor ostane).
            const { error } = await (supabase as any).rpc('claim_journey', { p_trip: id, p_payload: fresh });
            if (error) throw error;
            pending = readOvrPending().slice(1);
            writeOvrPending(pending);
            continue;
          }
          enqueue([{
            kind: 'upsert', tbl: 'pack_trips', onConflict: 'slug', own: 'author_id',
            // `status: 'approved'` — prepis autora datasetu moderáciou neprechádza; politika
            // `pack_trips_admin` to zakladateľovi dovolí, nikomu inému nie.
            row: { slug: OVR_SLUG_PREFIX + id, status: 'approved', payload: { ...fresh, override: id } },
          }]);
        } catch {
          break; // sieť — skúsi sa pri ďalšej hydratácii
        }
      }
      pending = readOvrPending().slice(1);
      writeOvrPending(pending);
    }
  } finally { ovrProcessing = false; }
}

/**
 * ── FOTKY, KTORÉ SA NEZMESTILI DO ÚLOŽISKA (Matej 21. 11. 2026: „fotky sa nenahrali, ktoré som
 * tam dal! prečo?") ─ výlet „Ahoj/Banka" prišiel na server s `photos: []`. Plné localStorage
 * v telefóne → poistka v PackMap uložila výlet bez fotiek (trasa je práca, fotky doplnok) — lenže
 * fotky tým zanikli úplne, hoci ešte ležali v pamäti. Teraz ich poistka odloží SEM a nahrávanie
 * ich zoberie odtiaľto; na server aj do úložiska potom idú už len krátke Cloudinary URL.
 * Od 21. 11. 2026 ležia aj v IndexedDB (`bigStore`), takže prežijú aj zabitie appky: fronta
 * nahrávania ich pri ďalšom štarte nájde a nahrá.
 */
const tripPhotoStash = new Map<string, string[]>();
const stashKey = (slug: string) => `trip-photos.${slug}`;
export function stashTripPhotos(slug: string, photos: string[]): void {
  if (!photos.length) return;
  tripPhotoStash.set(slug, photos);
  void bigSet(stashKey(slug), photos);
}

/** Nahradí base64 fotky trasy `slug` Cloudinary URL-kami. Zapisuje priebežne (po každej fotke)
 *  do `trp-local-trails`, aby retry po výpadku siete neopakoval už hotové uploady. */
async function uploadTrailPhotos(slug: string): Promise<string[]> {
  const trail = readJson<HeroTrail[]>(PACK_KEYS.localTrails, []).find((t) => t.id === slug);
  const stashed = tripPhotoStash.get(slug) ?? (await bigGet<string[]>(stashKey(slug))) ?? undefined;
  const photos = [...(stashed ?? trail?.photos ?? [])];
  for (let i = 0; i < photos.length; i++) {
    if (!photos[i].startsWith('data:')) continue; // už URL (predchádzajúci beh / plánovaný trip bez fotky)
    const blob = takeUploadBlob(photos[i]) ?? dataUrlToBlob(photos[i]);
    const { secureUrl } = await uploadPackTripPhoto(blob, slug, i);
    photos[i] = secureUrl;
    const all = readJson<HeroTrail[]>(PACK_KEYS.localTrails, []);
    writeJson(PACK_KEYS.localTrails, all.map((t) => (t.id === slug ? { ...t, photos } : t)));
    if (stashed) stashTripPhotos(slug, photos);
  }
  if (stashed) { tripPhotoStash.delete(slug); void bigDel(stashKey(slug)); }
  return photos;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, b64] = dataUrl.split(',');
  const mime = meta.match(/data:(.*?);base64/)?.[1] ?? 'image/jpeg';
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

// ── hydratácia ──────────────────────────────────────────────────────────────
type Listener = () => void;
const listeners = new Set<Listener>();

/** Zavolá `cb` po dobehnutí hydratácie. Vracia odhlasovaciu funkciu (pre useEffect). */
export function onPackStoreHydrated(cb: Listener): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

let hydrated = false;
let hasSession = false;
let hydrating: Promise<boolean> | null = null;
export const isPackStoreHydrated = () => hydrated;

function notifyListeners(): void {
  listeners.forEach((cb) => { try { cb(); } catch { /* jeden padnutý listener nezhodí ostatné */ } });
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(HYDRATED_EVENT));
}

/**
 * Raz za návštevu: (1) jednorazovo vytlačí lokálny stav do DB (F3 — Matejova reálna
 * história prejdených trás), (2) stiahne stav z DB do localStorage, (3) ohlási to.
 * Bez prihlásenia nerobí nič a appka beží lokálne.
 */
export function hydratePackStore(): Promise<boolean> {
  if (hydrating) return hydrating;
  hydrating = (async () => {
    const uid = await currentUserId();
    if (!uid) {
      // Lokálny režim (DEV_NOAUTH, odhlásený). Hydratácia sa nekoná, ale MUSÍ sa ohlásiť —
      // inak by odložený founder seed (scheduleFounderSeed) čakal navždy.
      hydrated = true; hasSession = false;
      notifyListeners();
      return false;
    }
    hasSession = true;

    // (1) jednorazový upload existujúceho lokálneho stavu (guard = beží raz na prehliadač)
    if (!packStorage.getItem(MIGRATED_KEY)) {
      try {
        pushLocalStateUp();
        packStorage.setItem(MIGRATED_KEY, '1');
      } catch { /* non-fatal, skúsi sa pri ďalšom vstupe */ }
    }
    // (1b) jednorazová migrácia členmi nahodených výletov (`trp-local-trails` → `pack_trips`,
    // issue #32 fáza F5) — VLASTNÝ guard, lebo tento krok má vlastnú async frontu (fotky) a beží
    // nezávisle od (1) vyššie.
    if (!packStorage.getItem(TRIP_MIGRATED_KEY)) {
      try {
        const localIds = readJson<HeroTrail[]>(PACK_KEYS.localTrails, []).map((t) => t.id);
        if (localIds.length) queueLocalTripUpload(localIds);
        packStorage.setItem(TRIP_MIGRATED_KEY, '1');
      } catch { /* non-fatal, skúsi sa pri ďalšom vstupe */ }
    }
    await flushQueue();

    /**
     * (1c) 🔴 DORUČENIE ZASEKNUTÉHO VÝLETU (2026-09-15) — „naklikal som výlet a neuložil sa".
     *
     * `processTripUploadQueue()` sa do dnes volalo z DVOCH miest: `queueLocalTripUpload()`
     * (teda v okamihu zápisu) a z `online` udalosti. Keď upload v tom okamihu neprešiel —
     * človek bol offline, zavrel kartu uprostred nahrávania fotiek, alebo `uploadTrailPhotos`
     * hodil chybu a slučka spravila `break` — slug ostal vo fronte `trp-trip-upload-pending-v1`
     * a NIKTO sa k nemu už nevrátil: krok (1b) nad týmto má vlastný guard `TRIP_MIGRATED_KEY`,
     * takže po prvom behu je slepý, a ďalšie otvorenie appky frontu nespúšťa vôbec.
     * Výlet teda v prehliadači bol, na mape sa kreslil — a v `pack_trips` nikdy nevznikol.
     * Odmerané 15. 9.: slug vo fronte prežil celé načítanie appky bez jediného POST-u,
     * a hneď po umelej `online` udalosti odišiel na prvý pokus (201).
     *
     * ⚠️ BEZ `await` zámerne: fronta ťahá fotky cez Cloudinary a hydratácia appky na ňu
     * nesmie čakať. Pull nižšie sa s ňou nepobije — `tripsBlocked` (§ pack_trips) sa pýta
     * priamo `readTripPending()`, takže kým je čo odoslať, pull `pack_trips` preskočí.
     */
    if (readTripPending().length) void processTripUploadQueue();
    if (readOvrPending().length) void processOverrideQueue();

    // (2) pull — doménu s nevyslanou frontou nechávame na pokoji
    const blocked = pendingTables();
    try {
      const [walked, fav, trips, votes, events, packTrips, heroEarned, dogTrips, tripMarks] = await Promise.all([
        (supabase as any).from('trip_walked').select('trip_slug,walked_at,acted_by,acted_name'),
        (supabase as any).from('trip_fav').select('trip_slug'),
        (supabase as any).from('user_trips').select('trip_slug,trip_date,status,openness,added_at').eq('user_id', uid),
        // Len stĺpce, ktoré sa nižšie čítajú (lock spotreba.md: `select('*')` sa nezakladá).
        (supabase as any).from('trip_votes').select('trip_slug,rating,difficulty,crowd,comment,when_ym,hazards,at'),
        (supabase as any).from('trip_events').select('client_id,trip_slug,month,dates,travel,socialization,closed,created_at').eq('host_id', uid),
        // Len podpis riadkov, nie payload — plné výlety (423 KB, z toho trasa 263 KB) sa
        // stiahnu nižšie iba pri zmene. Egress Supabase Free 5. 11. 2026, viď TRIPS_SIG_KEY.
        (supabase as any).from('pack_trips').select('slug,status,author_id,reviewed_at'),
        shared('hero-badges-earned', () => Promise.resolve((supabase as any).from('hero_badges_earned').select('badge_id,earned_at')), 3_000),
        // PSIE VÝLETY (B20) — bez `.eq('user_id', uid)`: RLS pustí aj psa, pri ktorom
        // som pawmate, a jeho výlety patria do psieho profilu rovnako ako moje.
        (supabase as any).from('dog_trips').select('dog_id,trip_slug'),
        (supabase as any).from('trip_marks').select('trip_slug,kind,nights').eq('user_id', uid),
      ]);

      if (!blocked.has('trip_walked') && !walked.error && walked.data) {
        writeStringSet(PACK_KEYS.walked, new Set(walked.data.map((r: any) => r.trip_slug)));
        const at: Record<string, number> = {};
        for (const r of walked.data as any[]) { const ms = Date.parse(r.walked_at); if (Number.isFinite(ms)) at[r.trip_slug] = ms; }
        writeJson(PACK_KEYS.walkedAt, at);
        const by: Record<string, { id: string | null; name: string | null }> = {};
        for (const r of walked.data as any[]) if (r.acted_by || r.acted_name) by[r.trip_slug] = { id: r.acted_by ?? null, name: r.acted_name ?? null };
        writeJson(PACK_KEYS.walkedBy, by);
      }
      if (!blocked.has('dog_trips') && !dogTrips.error && dogTrips.data) {
        // Celý obsah, nie zlúčenie: `dog_trips` je odvodená tabuľka, takže DB je tu
        // jediný zdroj. Doména s nevyslanou frontou sa preskočí ako všetky ostatné.
        const byDog: Record<string, string[]> = {};
        for (const r of dogTrips.data as any[]) (byDog[r.dog_id] ??= []).push(r.trip_slug);
        writeDogTrips(byDog);
      }
      if (!blocked.has('trip_marks') && !tripMarks.error && tripMarks.data) {
        const kinds: Record<string, TripKind> = {};
        const nights: Record<string, number> = {};
        for (const r of tripMarks.data as any[]) { kinds[r.trip_slug] = r.kind; if (r.nights != null) nights[r.trip_slug] = r.nights; }
        writeJson(PACK_KEYS.tripKinds, kinds);
        writeJson(PACK_KEYS.tripNights, nights);
      }
      if (!blocked.has('trip_fav') && !fav.error && fav.data) {
        writeStringSet(PACK_KEYS.fav, new Set(fav.data.map((r: any) => r.trip_slug)));
      }
      if (!blocked.has('user_trips') && !trips.error && trips.data) {
        // Zachovávame lokálne `joiners`/`requests` — DB ich (zatiaľ, viď #41) nedrží,
        // takže by ich pull inak zmazal.
        const local = readJson<Record<string, TriplistLike>>(PACK_KEYS.triplist, {});
        const merged: Record<string, TriplistLike> = {};
        for (const r of trips.data as any[]) {
          merged[r.trip_slug] = {
            tripId: r.trip_slug,
            date: r.trip_date ?? undefined,
            status: r.status,
            openness: r.openness,
            joiners: local[r.trip_slug]?.joiners ?? [],
            requests: local[r.trip_slug]?.requests ?? [],
            addedAt: msOf(r.added_at),
          };
        }
        writeJson(PACK_KEYS.triplist, merged);
      }
      if (!blocked.has('trip_votes') && !votes.error && votes.data) {
        const rec: Record<string, VoteLike> = {};
        for (const r of votes.data as any[]) {
          rec[r.trip_slug] = {
            tripId: r.trip_slug, rating: r.rating ?? undefined, difficulty: r.difficulty ?? undefined,
            crowd: r.crowd ?? undefined, comment: r.comment ?? undefined,
            when: r.when_ym ?? undefined, hazards: r.hazards ?? [], at: msOf(r.at),
          };
        }
        writeJson(PACK_KEYS.votes, rec);
      }
      if (!blocked.has('trip_events') && !events.error && events.data) {
        // Cudzie otvorené inzeráty (RLS ich pustí) sem ZÁMERNE neťaháme — mock seed
        // ich zatiaľ zastupuje a mieša sa to až v Slice B (#41). Držíme svoje +
        // nechávame lokálne cudzie/seed záznamy tak, ako sú.
        const local = readJson<EventLike[]>(PACK_KEYS.events, []);
        const notMine = local.filter((e) => !(e.hostIsMe === true && !e.id.startsWith('seed-')));
        // ⚠️ `trip_events` NEMÁ stĺpec `host` — drží len `host_id` (uuid). Meno hostiteľa teda
        // z DB dotiahnuť NEVIEME a do 22. 8. sa jednoducho nevypĺňalo: po hydratácii mal každý
        // vlastný inzerát `host: undefined` a karta padla na `ev.host.charAt(0)`. Zhodila celú
        // mapu, nielen kartu. Prejavilo sa to až na DRUHOM zariadení (alebo po vymazaní cache),
        // lebo v prehliadači, kde inzerát vznikol, meno v localStorage prežilo.
        // Riešenie bez vymýšľania dát: čo o inzeráte vieme LOKÁLNE, to si ponecháme; čo nevieme,
        // necháme prázdne a text dorobí UI (fallback „ty"). `at` berieme z `created_at`, nech
        // zoradenie po hydratácii nespadne na 0.
        const localById = new Map(local.map((e) => [e.id, e]));
        const dbMine: EventLike[] = (events.data as any[]).map((r) => {
          const had = localById.get(r.client_id);
          return {
            id: r.client_id, tripId: r.trip_slug, dates: r.dates ?? [], month: r.month ?? '',
            socialization: r.socialization ?? '', closed: r.closed ?? false, hostIsMe: true,
            host: had?.host ?? '',
            at: had?.at ?? (Date.parse(r.created_at) || Date.now()),
            // Inzerát som vypísal ja, teda idem — presne to sa zapisuje pri jeho vzniku
            // (`joinedByMe: true` v PackMap.tsx). Nie je to odhad, je to ten istý fakt.
            joinedByMe: had?.joinedByMe ?? true,
            // AKO SA TAM IDE — od 27. 8. má vlastný stĺpec (migrácia 20260827_trip_events_travel),
            // takže na rozdiel od `host`/`at` nad ním sa NEBERIE z lokálnej kópie: server je
            // zdroj pravdy a doprava zapísaná na inom zariadení sem musí dôjsť.
            // Lokálna hodnota drží len záznamy, ktoré do DB ešte neodišli (offline fronta) —
            // bez toho fallbacku by ju pull stihol zmazať skôr, než sa odošle.
            travel: (r.travel ?? had?.travel) as EventLike['travel'],
          };
        });
        writeJson(PACK_KEYS.events, [...dbMine, ...notMine]);
      }
      // pack_trips (issue #32 fáza F5): vlastný "blocked" — okrem SyncOp fronty (`enqueue`) môže
      // mať trip aj nedokončený upload fotiek (`trp-trip-upload-pending-v1`); v oboch prípadoch
      // pull PRESKOČÍME celý, nech neprepíše rozpracovaný lokálny zápis (rovnaká opatrnosť ako
      // `blocked` vyššie — tento krok len rozširuje, čo sa počíta za "má nevyslaný zápis").
      const tripsBlocked = blocked.has('pack_trips') || readTripPending().length > 0;
      // 🔴 EGRESS (5. 11. 2026): plný pull `pack_trips` bežal pri KAŽDOM otvorení appky
      // (~170× denne × 423 KB) a s ďalšími ťahmi tlačil Supabase Free k limitu 5 GB.
      // Plné riadky ťaháme len keď sa zmenil podpis (pribudol/zmizol výlet, zmena stavu,
      // posúdenie, iný účet), alebo raz za 6 h — úprava payloadu cudzím autorom bez zmeny
      // stavu sa tak prejaví najneskôr o 6 h. Vlastné úpravy sú lokálne hneď.
      let tripRows: any[] | null = null;
      if (!tripsBlocked && !packTrips.error && packTrips.data) {
        const sig = uid + '|' + (packTrips.data as any[])
          .map((r) => `${r.slug}:${r.status}:${r.author_id}:${r.reviewed_at ?? ''}`).sort().join(',');
        const prev = readJson<{ sig?: string; at?: number }>(TRIPS_SIG_KEY, {});
        const fresh = prev.sig === sig && Date.now() - (prev.at ?? 0) < TRIPS_FULL_EVERY_MS
          && readJson<unknown[]>(PACK_KEYS.localTrails, []).length > 0;
        if (!fresh) {
          const full = await (supabase as any).from('pack_trips').select('slug,payload,status,author_id');
          if (!full.error && full.data) tripRows = full.data;
        }
        if (tripRows) writeJson(TRIPS_SIG_KEY, { sig, at: Date.now() });
      }
      if (tripRows) {
        const packTrips = { data: tripRows };
        // Prepisy datasetu (`ovr-…`) idú BOKOM — nie sú to výlety členov, viď `saveTrailOverride`.
        const isOvr = (r: any) => typeof r.slug === 'string' && r.slug.startsWith(OVR_SLUG_PREFIX);
        if (!readOvrPending().length) {
          const ovr: Record<string, Partial<HeroTrail>> = {};
          for (const r of (packTrips.data as any[]).filter(isOvr)) {
            const { override, ...patch } = r.payload ?? {};
            if (typeof override === 'string') ovr[override] = patch;
          }
          writeJson(MY_CLAIMS_KEY, (packTrips.data as any[])
            .filter((r) => isOvr(r) && r.payload?.claimed && r.author_id === uid)
            .map((r) => r.payload.override));
          writeJson(PACK_KEYS.trailOverrides, ovr);
          await applyToDataset();
        }
        const memberRows = (packTrips.data as any[]).filter((r) => !isOvr(r));
        const fromDb = memberRows.map((r) => r.payload as HeroTrail);
        writeJson(PACK_KEYS.localTrails, fromDb);
        // Meta ide RUKA V RUKE s payloadom (ten istý guard, ten istý zápis) — dva zápisy do
        // rôznych vetiev by vyrobili stav, kde zoznam výletov a ich statusy patria k inému pullu.
        const meta: Record<string, LocalTrailMeta> = {};
        for (const r of memberRows) meta[r.slug] = { status: r.status, mine: r.author_id === uid };
        writeJson(PACK_KEYS.localTrailsMeta, meta);
      }
      // hero_badges_earned je append-only (issue #48) → MERGE, nikdy overwrite: lokálny
      // záznam môže byť čerstvejší než posledný pull (napr. práve odomknuté touto session,
      // ešte vo fronte), DB záznam dopĺňa len id-čka, ktoré lokálne ešte chýbajú.
      if (!blocked.has('hero_badges_earned') && !heroEarned.error && heroEarned.data) {
        const local = readHeroEarned();
        const merged = { ...local };
        for (const r of heroEarned.data as any[]) { if (!merged[r.badge_id]) merged[r.badge_id] = r.earned_at; }
        writeJson(HERO_EARNED_KEY, merged);
      }
    } catch { return false; }

    hydrated = true;
    notifyListeners();
    return true;
  })();
  return hydrating;
}

/**
 * F3 — jednorazový upload toho, čo už v prehliadači je. Ide cez tú istú frontu ako
 * bežné zápisy, takže je idempotentný (upserty) a prežije offline.
 * `founder_seed` sa označuje ako zdroj, nech sa v DB dá odlíšiť „reálne prejdené"
 * od naseedovaného — a nech sa seed nikdy nemusí robiť per-prehliadač znova.
 */
function pushLocalStateUp(): void {
  // Bezpečné aj bez filtrovania founder seedu: seed sa od 2026-07-30 spúšťa až PO hydratácii
  // (scheduleFounderSeed), takže v tejto chvíli je v localStorage výhradne to, čo si tam
  // naklikal reálny človek v tomto prehliadači.
  const ops: SyncOp[] = [];
  readStringSet(PACK_KEYS.walked).forEach((slug) => ops.push({ kind: 'upsert', tbl: 'trip_walked', row: { trip_slug: slug }, onConflict: 'user_id,trip_slug' }));
  readStringSet(PACK_KEYS.fav).forEach((slug) => ops.push({ kind: 'upsert', tbl: 'trip_fav', row: { trip_slug: slug }, onConflict: 'user_id,trip_slug' }));
  for (const [slug, t] of Object.entries(readJson<Record<string, TriplistLike>>(PACK_KEYS.triplist, {}))) {
    ops.push({ kind: 'upsert', tbl: 'user_trips', onConflict: 'user_id,trip_slug', row: { trip_slug: slug, trip_date: t.date || null, status: t.status, openness: t.openness } });
  }
  for (const [slug, v] of Object.entries(readJson<Record<string, VoteLike>>(PACK_KEYS.votes, {}))) {
    ops.push({ kind: 'upsert', tbl: 'trip_votes', onConflict: 'user_id,trip_slug', row: { trip_slug: slug, rating: v.rating ?? null, difficulty: v.difficulty ?? null, crowd: v.crowd ?? null, comment: v.comment ?? null, when_ym: v.when ?? null, hazards: v.hazards ?? [], at: isoOf(v.at) } });
  }
  for (const e of readJson<EventLike[]>(PACK_KEYS.events, [])) {
    if (e.hostIsMe !== true || e.id.startsWith('seed-')) continue;
    ops.push({ kind: 'upsert', tbl: 'trip_events', onConflict: 'host_id,client_id', own: 'host_id', row: { client_id: e.id, trip_slug: e.tripId, dates: e.dates ?? [], month: e.month ?? null, socialization: e.socialization ?? null, closed: e.closed ?? false } });
  }
  enqueue(ops);
}

// ── FOUNDER SEED (issue #32, fáza F3) ───────────────────────────────────────
// „Čo nahodím, to som aj prešiel" (Matej 2026-07-24, LOCKED) je Matejova HISTÓRIA, nie
// štartovací balík pre každého nového člena. Doteraz sa seed nasadzoval per-prehliadač,
// takže každý nový člen mal 64 prejdených trás vrátane troch magistrál.
//
// Preto sa seed ODKLADÁ za hydratáciu a spustí sa len keď platí VŠETKO:
//   1. je to founder účet (alebo vôbec nie je session → lokálny dev režim, nech sa /pack testuje),
//   2. po hydratácii je prejdených 0 (teda účet v DB naozaj nič nemá).
// Vďaka bodu 2 sa ručné odškrtnutie („túto som neprešiel") na inom zariadení už nevzkriesi.
const SEED_GUARD_KEY = 'trp-walked-seeded-v2';

export function scheduleFounderSeed(defaultWalkedIds: string[]): void {
  if (packStorage.getItem(SEED_GUARD_KEY)) return;
  if (hydrated) { applyFounderSeed(defaultWalkedIds); return; }
  const off = onPackStoreHydrated(() => { off(); applyFounderSeed(defaultWalkedIds); });
}

function applyFounderSeed(defaultWalkedIds: string[]): void {
  try {
    if (packStorage.getItem(SEED_GUARD_KEY)) return;
    packStorage.setItem(SEED_GUARD_KEY, '1');       // rozhodnutie padne raz, nech to skončí akokoľvek
    if (hasSession && !isFounderAccount()) return;  // cudzí účet founder seed nedostane
    const walked = readStringSet(PACK_KEYS.walked);
    if (walked.size > 0) return;                    // účet už má vlastnú históriu → DB je pravda
    const ops: SyncOp[] = [];
    defaultWalkedIds.forEach((id) => {
      walked.add(id);
      ops.push({ kind: 'upsert', tbl: 'trip_walked', row: { trip_slug: id, source: 'founder_seed' }, onConflict: 'user_id,trip_slug' });
    });
    writeStringSet(PACK_KEYS.walked, walked);
    if (hasSession) enqueue(ops);                   // do DB raz, so zdrojom `founder_seed`
    notifyListeners();                              // povrchy nech si prečítajú naseedovaný stav
  } catch { /* non-fatal */ }
}

// ── HERO BADGES — perzistované odomknutie (issue #48) ───────────────────────
// Doteraz sa „získané" počítalo za behu z walkedCount (HeroBadges.tsx) — nikde sa
// nezapisovalo, takže zmazanie prejdenej trasy odznak vzalo späť a nikdy sa nedalo
// povedať „toto som odomkol vtedy". Vzor = rovnaký ako `trip_walked` vyššie, len
// APPEND-ONLY: odznak sa raz zapíše a už nikdy nezmaže (na rozdiel od `persistSetDiff`
// niet druhého smeru — odomknutie je nevratné rozhodnutie, nie prepínač).
const HERO_EARNED_KEY = 'trp-hero-earned-v1';
const HERO_BACKFILL_KEY = 'trp-hero-earned-backfilled-v1';

/** id odznaku (`HeroBadge.id`) → ISO dátum prvého odomknutia. Synchrónna čítačka. */
export const readHeroEarned = (): Record<string, string> => readJson<Record<string, string>>(HERO_EARNED_KEY, {});

/**
 * Zapíše nové odomknutia natrvalo (write-through). Id, ktoré už v mape je, sa
 * NEPREPÍŠE — prvý dátum odomknutia je ten platný.
 */
export function persistHeroEarned(newIds: string[]): void {
  const already = readHeroEarned();
  const fresh = newIds.filter((id) => !already[id]);
  if (!fresh.length) return;
  const now = new Date().toISOString();
  const next = { ...already };
  const ops: SyncOp[] = [];
  fresh.forEach((id) => {
    next[id] = now;
    ops.push({ kind: 'upsert', tbl: 'hero_badges_earned', onConflict: 'user_id,badge_id', row: { badge_id: id, earned_at: now } });
  });
  writeJson(HERO_EARNED_KEY, next);
  enqueue(ops);
  notifyListeners(); // HeroBadges.tsx sedí na tomto evente, nech si prečíta čerstvý stav
}

/**
 * Jednorazová migrácia (issue #48): kto má DNES odznaky odvodené len z počtu
 * prejdených trás, nesmie o ne prísť len preto, že appka teraz odomknutie perzistuje.
 * Guard beží raz na prehliadač — rovnaký vzor ako `scheduleFounderSeed` — a spustí sa
 * AŽ po hydratácii, nech nezapíše odznak skôr, než DB stihne poslať to, čo tam
 * prípadne už je (inak by dva prehliadače toho istého člena vyrobili dva `earned_at`).
 */
export function scheduleHeroBadgeBackfill(badges: { id: string; trips: number }[]): void {
  if (packStorage.getItem(HERO_BACKFILL_KEY)) return;
  if (hydrated) { applyHeroBadgeBackfill(badges); return; }
  const off = onPackStoreHydrated(() => { off(); applyHeroBadgeBackfill(badges); });
}

function applyHeroBadgeBackfill(badges: { id: string; trips: number }[]): void {
  try {
    if (packStorage.getItem(HERO_BACKFILL_KEY)) return;
    packStorage.setItem(HERO_BACKFILL_KEY, '1'); // rozhodnutie padne raz, nech to skončí akokoľvek
    const walkedCount = readStringSet(PACK_KEYS.walked).size;
    const already = readHeroEarned();
    const toBackfill = badges.filter((b) => walkedCount >= b.trips && !already[b.id]).map((b) => b.id);
    if (toBackfill.length) persistHeroEarned(toBackfill);
  } catch { /* non-fatal */ }
}

/** Diagnostika pre dev konzolu — koľko zápisov ešte čaká na odoslanie. */
export const pendingSyncCount = () => readQueue().length;

// ── ZMENA ÚČTU (audit 22. 12. 2026) ─────────────────────────────────────────
// Fronta zápisov je zámerne bez `user_id` (dopĺňa sa pri odoslaní) a lokálny stav nemá
// majiteľa. Bez tohto bloku by po odhlásení a prihlásení INÉHO človeka na tom istom
// zariadení odišli čakajúce zápisy prvého pod id druhého a druhý by do prvej hydratácie
// (offline navždy) videl cudzie prejdené, triplist a hodnotenia.
// `OWNER_KEY` drží, komu lokálny stav patrí — pamäť modulu (`cachedUserId`) reload neprežije.
// ⚠️ TOKEN_REFRESHED / INITIAL_SESSION s tým istým uid nesmie zmazať nič — rozhoduje LEN
// iné uid alebo SIGNED_OUT. Guardy „raz na prehliadač" (seed, backfill, migrácie) a verejná
// cache (`localTrails`, `trailOverrides`, preferencie zobrazenia) ostávajú.
const OWNER_KEY = 'trp-owner-uid-v1';
const PER_USER_KEYS: string[] = [
  QUEUE_KEY, TRIP_PENDING_KEY, OVR_PENDING_KEY, MY_CLAIMS_KEY, TRIPS_SIG_KEY, HERO_EARNED_KEY,
  PACK_KEYS.walked, PACK_KEYS.walkedAt, PACK_KEYS.walkedBy, PACK_KEYS.fav, PACK_KEYS.votes,
  PACK_KEYS.plans, PACK_KEYS.triplist, PACK_KEYS.dogTrips, PACK_KEYS.tripKinds,
  PACK_KEYS.tripNights, PACK_KEYS.localTrailsMeta,
];

function wipeUserState(): void {
  cachedUserId = null; cachedEmail = null;
  hydrating = null; hydrated = false; hasSession = false;
  try {
    // Inzeráty: moje preč, cudzie a seed ostávajú (rovnaký filter ako hydratácia).
    const ev = readJson<EventLike[]>(PACK_KEYS.events, []);
    const notMine = ev.filter((e) => !(e.hostIsMe === true && !e.id.startsWith('seed-')));
    if (notMine.length !== ev.length) writeJson(PACK_KEYS.events, notMine);
    for (const k of PER_USER_KEYS) packStorage.removeItem(k);
  } catch { /* private mode */ }
}

// Audit 22. 12. 2026 (2. kolo): koncepty, vlákno AINUBISA a fronta udalostí psa tiež patria
// človeku. Mažú sa LEN pri prihlásení INÉHO účtu (nie pri SIGNED_OUT) — vypršaný token toho
// istého človeka mu rozpísaný koncept nezoberie. Bez toho B dostal predvyplnený denník účtu A,
// otvoril jeho rozhovor s AINUBISOM a fronta `dogEvents` s riadkami A zhodila aj zápisy B.
const LAST_UID_KEY = 'trp-last-uid-v1';
const OTHER_USER_KEYS = [
  'dogypt-diary-draft-v1', 'dogypt-deed-draft-v1', 'trp-addtrip-draft', 'trp-addtrip-notes',
  'dogypt.dogEvents.v1', 'ainubis.conv', 'ainubis.tok', 'ainubis.email', 'dogypt_seen_day',
];
function wipeOtherUserDrafts(): void {
  for (const k of OTHER_USER_KEYS) { try { localStorage.removeItem(k); } catch { /* private mode */ } }
  void bigDel('bazaar-draft-v1').catch(() => undefined);
  try { indexedDB.deleteDatabase('dogypt-addtrip'); } catch { /* bez IndexedDB */ }
}

/** Prihlásený `uid` preberá lokálny stav; ak patril inému účtu, najprv sa zmaže. */
function adoptOwner(uid: string): void {
  try {
    const prev = packStorage.getItem(OWNER_KEY);
    if (prev && prev !== uid) { wipeUserState(); cachedUserId = uid; }
    // Koncepty: porovnáva sa s POSLEDNÝM účtom na zariadení — OWNER_KEY po odhlásení zmizne.
    const last = packStorage.getItem(LAST_UID_KEY);
    if (last && last !== uid) wipeOtherUserDrafts();
    if (last !== uid) packStorage.setItem(LAST_UID_KEY, uid);
    if (prev !== uid) packStorage.setItem(OWNER_KEY, uid);
  } catch { /* private mode */ }
}

/** Jadro poslucháča auth — exportované kvôli testu, appka ho nevolá. */
export function handleAuthChange(event: string, uid: string | null, email: string | null = null): void {
  if (event === 'SIGNED_OUT') {
    // Audit 22. 12. 2026 (2. kolo, regresia 1. kola): SIGNED_OUT NEMAŽE úložisko. Supabase ho
    // posiela aj sám (neobnoviteľný token, odhlásenie z iného zariadenia) — mazanie zahodilo
    // offline frontu a čakajúci výlet a pull po prihlásení ich prepísal natrvalo. Stav i fronta
    // patria `OWNER_KEY`; zmaže ich až prihlásenie INÉHO účtu (`adoptOwner`). Tu len pamäť modulu.
    cachedUserId = null; cachedEmail = null; hydrating = null; hydrated = false; hasSession = false;
    return;
  }
  if (!uid) return;
  if (cachedUserId && cachedUserId !== uid) wipeUserState();
  adoptOwner(uid);
  cachedUserId = uid;
  if (email) cachedEmail = email;
}

// Poslucháč je synchrónny a nevolá Supabase — vnútri `onAuthStateChange` by to zamklo auth.
try {
  supabase?.auth?.onAuthStateChange?.((event, session) => {
    handleAuthChange(event, session?.user?.id ?? null, session?.user?.email ?? null);
  });
} catch { /* test / prostredie bez auth */ }
