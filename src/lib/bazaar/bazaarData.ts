// BAZAAR — dáta pre frontend (12. 12. 2026). Zadanie `plany/bazaar-2026-12-12.md`.
//
// 🔴 TENTO SÚBOR NIE JE `api.ts`. `./api` píše druhý agent (DB) a nesie volania na Supabase: `listListings`, `getListing`,
//    `createListing`, `updateListing`, `trackListing`, `listComments`, `addComment`, `listReviews`, `addReview`,
//    `getMyListings`, `getBranch`, `upsertBranch`, `listOfferTypes`, `listCategories`, `canPost`. Tu je len TVAR dát podľa
//    schémy v zadaní, jedna tenká vrstva nad api (`call`) a háčiky, ktoré obrazovky potrebujú. Rozíde sa podpis → opravuje sa
//    na JEDNOM mieste (tu), nie v desiatich komponentoch.
// ⚠️ Predajca: meno + #číslo psa + fotka prichádzajú v odpovedi api ako `seller_name` / `seller_number` / `seller_photo`
//    (číslo sa NErátá na klientovi — CLAUDE.md, „dva nezhodné spôsoby rátania čísla majiteľa"). Chýba → zobrazí sa bez čísla.
// ⚠️ ❤️ a 🔖 sú zatiaľ LOKÁLNE (jedno zariadenie): `feed_marks.target` má CHECK na `trip|quote|map|story` a `bazaar:` neprijme.
//    Keď DB pustí prefix, vymení sa `useBazaarMarks` za `useFeedMarks` — obrazovky sa nemenia.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as api from './api';
import { supabase } from '@/integrations/supabase/client';
import type { LangCode } from '@/i18n/LanguageContext';

// ── TVARY: jediný zdroj je `./api` (schéma zo zadania) ─────────────────────────────────────────────────────────
export type {
  BazaarOfferType, BazaarCategory, BazaarBranch, BazaarBranchInput, BazaarListing, BazaarListingInput, BazaarListingPatch,
  BazaarReview, BazaarComment, ListFilters, PriceMode, ListingStatus, TrackKind, LocalizedName, BazaarListingWithDistance,
} from './api';
import type {
  BazaarListingWithDistance as Listing, BazaarCategory, BazaarOfferType, BazaarListingInput, BazaarListingPatch,
  BazaarBranchInput, PriceMode, TrackKind, ListFilters, LocalizedName,
} from './api';
export type SellerKind = 'citizen' | 'branch';

/** Predajca: meno, #číslo psa (najnižšie voľné číslo zaplateného psa majiteľa) a fotka psa. */
export interface Seller { name: string; number: number | null; photo: string | null; dog: string | null }

export const bazaarApi = {
  listings: (f: ListFilters) => api.listListings(f),
  listing: (id: string) => api.getListing(id),
  create: (input: BazaarListingInput) => api.createListing(input),
  update: (id: string, patch: BazaarListingPatch) => api.updateListing(id, patch),
  track: (id: string, kind: TrackKind) => api.trackListing(id, kind).catch(() => false),
  comments: (id: string) => api.listComments(id),
  addComment: (id: string, body: string, parentId?: string | null) => api.addComment(id, body, parentId),
  reviews: (target: { listingId?: string; branchId?: string }) => api.listReviews(target),
  addReview: (target: { listingId?: string; branchId?: string }, paws: number, body?: string) => api.addReview(target, paws, body),
  mine: () => api.getMyListings(),
  branch: (id?: string) => api.getBranch(id),
  upsertBranch: (input: BazaarBranchInput, id?: string) => api.upsertBranch(input, id),
  types: () => api.listOfferTypes(),
  categories: () => api.listCategories(),
  canPost: () => api.canPost(),
};
type BazaarName = LocalizedName;

// ── POMOCNÉ ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** Názov z jsonb: jazyk človeka → EN → SK → prvý, ktorý je. */
export function nameOf(n: BazaarName | null | undefined, lang: LangCode | string): string {
  if (!n) return '';
  return n[lang] || n.en || n.sk || Object.values(n)[0] || '';
}

/** Suma v menu listingu; `null` = bez čísla. */
export function money(cents: number | null | undefined, currency: string, locale: string): string | null {
  if (cents == null) return null;
  try { return new Intl.NumberFormat(locale, { style: 'currency', currency: currency || 'EUR', maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100); }
  catch { return `${cents / 100} ${currency}`; }
}

/** Režim ceny podľa typu (zadanie: gift bez ceny, service „od", wanted „max"). */
export function defaultPriceMode(type: BazaarOfferType | undefined): PriceMode {
  if (!type) return 'fixed';
  if (!type.has_price) return 'free';
  return type.price_modes[0] ?? 'fixed';
}

export const MAX_PHOTOS = 6;
export const RADII = [5, 20, 50] as const;

// ── LOKÁLNE ❤️ / 🔖 (viď hlavička) ────────────────────────────────────────────────────────────────────────────
const MARK_KEY = 'dogypt-bazaar-marks-v1';
type MarkSet = { like: string[]; save: string[] };
const markListeners = new Set<() => void>();
let markCache: MarkSet | null = null;
function readMarks(): MarkSet {
  if (markCache) return markCache;
  try {
    const v = JSON.parse(localStorage.getItem(MARK_KEY) || 'null') as Partial<MarkSet> | null;
    markCache = { like: v?.like ?? [], save: v?.save ?? [] };
  } catch { markCache = { like: [], save: [] }; }
  return markCache;
}
export function useBazaarMarks() {
  const snap = useSyncExternalStore((cb) => { markListeners.add(cb); return () => { markListeners.delete(cb); }; }, readMarks, readMarks);
  const toggle = useCallback((id: string, kind: 'like' | 'save') => {
    const cur = readMarks();
    const has = cur[kind].includes(id);
    markCache = { ...cur, [kind]: has ? cur[kind].filter((x) => x !== id) : [...cur[kind], id].slice(-200) };
    try { localStorage.setItem(MARK_KEY, JSON.stringify(markCache)); } catch { /* súkromné okno — ostane len v pamäti */ }
    markListeners.forEach((l) => l());
  }, []);
  return { liked: (id: string) => snap.like.includes(id), saved: (id: string) => snap.save.includes(id), toggle };
}

// ── KATALÓG TYPOV A KATEGÓRIÍ (DB, nie kód) ───────────────────────────────────────────────────────────────────
let catalogPromise: Promise<{ types: BazaarOfferType[]; categories: BazaarCategory[] }> | null = null;
export function useBazaarCatalog() {
  const [cat, setCat] = useState<{ types: BazaarOfferType[]; categories: BazaarCategory[] } | null>(null);
  useEffect(() => {
    let on = true;
    catalogPromise ??= Promise.all([bazaarApi.types(), bazaarApi.categories()])
      .then(([types, categories]) => ({
        types: types.filter((x) => x.active).sort((a, b) => a.sort - b.sort),
        categories: categories.filter((x) => x.active).sort((a, b) => a.sort - b.sort),
      }))
      .catch((e) => { catalogPromise = null; throw e; });
    catalogPromise.then((c) => { if (on) setCat(c); }).catch(() => { if (on) setCat({ types: [], categories: [] }); });
    return () => { on = false; };
  }, []);
  return { types: cat?.types ?? [], categories: cat?.categories ?? [], ready: !!cat };
}

/** Kategórie, ktoré sa smú ponúkať pri danom type (listy stromu, ak majú rodiča, tak oba stupne). */
export function categoriesFor(categories: BazaarCategory[], typeId: string | null): BazaarCategory[] {
  return categories.filter((c) => !typeId || c.offer_types.length === 0 || c.offer_types.includes(typeId));
}

// ── ZOZNAM + FILTRE (zdieľaný stav: rovina vo VON aj mapová vrstva čítajú tie isté výsledky) ─────────────────
export interface BrowseState {
  kind: SellerKind; q: string; scope: 'radius' | 'country'; km: number; country: string;
  typeId: string | null; categoryId: string | null;
}
const INIT: BrowseState = { kind: 'citizen', q: '', scope: 'radius', km: 20, country: 'SK', typeId: null, categoryId: null };
let browse: BrowseState = INIT;
let results: { items: Listing[]; loading: boolean; error: boolean } = { items: [], loading: false, error: false };
const browseListeners = new Set<() => void>();
const emit = () => browseListeners.forEach((l) => l());
const sub = (cb: () => void) => { browseListeners.add(cb); return () => { browseListeners.delete(cb); }; };

export function useBrowseState() {
  const s = useSyncExternalStore(sub, () => browse, () => browse);
  const set = useCallback((p: Partial<BrowseState>) => { browse = { ...browse, ...p }; emit(); }, []);
  return [s, set] as const;
}
export function useBrowseResults() {
  return useSyncExternalStore(sub, () => results, () => results);
}

/** Spustí načítanie podľa filtra (drží ho povrch, ktorý ho potrebuje — rovina BAZAAR). Dopyt q sa zdrží 300 ms. */
export function useBazaarBrowseLoader(active: boolean, pos: { lat: number; lon: number } | null) {
  const [s] = useBrowseState();
  const seq = useRef(0);
  const key = JSON.stringify([s, pos?.lat, pos?.lon]);
  useEffect(() => {
    if (!active) return;
    const me = ++seq.current;
    results = { ...results, loading: true, error: false }; emit();
    const h = window.setTimeout(() => {
      const f: ListFilters = {
        sellerKind: s.kind, offerType: s.typeId ?? undefined, categoryId: s.categoryId ?? undefined, q: s.q.trim() || undefined, limit: 60,
        ...(s.scope === 'radius' && pos ? { near: { lat: pos.lat, lng: pos.lon, km: s.km } } : {}),
        ...(s.scope === 'country' ? { country: s.country } : {}),
      };
      bazaarApi.listings(f)
        .then((items) => { if (seq.current === me) { results = { items, loading: false, error: false }; emit(); } })
        .catch(() => { if (seq.current === me) { results = { items: [], loading: false, error: true }; emit(); } });
    }, s.q ? 300 : 0);
    return () => window.clearTimeout(h);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, key]);
}

// ── JEDEN INZERÁT, MOJE PONUKY, MOŽNOSŤ PRIDAŤ ───────────────────────────────────────────────────────────────
export function useListing(id: string | undefined) {
  const [state, setState] = useState<{ l: Listing | null; loading: boolean }>({ l: null, loading: true });
  const reload = useCallback(() => {
    if (!id) return Promise.resolve();
    return bazaarApi.listing(id).then((l) => setState({ l, loading: false })).catch(() => setState({ l: null, loading: false }));
  }, [id]);
  useEffect(() => { setState({ l: null, loading: true }); void reload(); }, [reload]);
  return { ...state, reload };
}

export function useMyListings(enabled = true) {
  const [items, setItems] = useState<Listing[] | null>(null);
  const reload = useCallback(() => bazaarApi.mine().then(setItems).catch(() => setItems([])), []);
  useEffect(() => { if (enabled) void reload(); }, [enabled, reload]);
  return { items, reload };
}

export function useCanPost(enabled = true) {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let on = true;
    bazaarApi.canPost().then((v) => { if (on) setOk(v); }).catch(() => { if (on) setOk(false); });
    return () => { on = false; };
  }, [enabled]);
  return ok;
}

/** Inzeráty s `show_in_feed` pre FEED (max 1 z 5 položiek rieši feed, tu sa berie malá dávka najnovších). */
export function useBazaarFeed(enabled: boolean, limit = 6) {
  const [items, setItems] = useState<Listing[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let on = true;
    bazaarApi.listings({ limit: 30 })
      .then((r) => { if (on) setItems(r.filter((x) => x.show_in_feed && x.status === 'active').slice(0, limit)); })
      .catch(() => {});
    return () => { on = false; };
  }, [enabled, limit]);
  return useMemo(() => items, [items]);
}

// ── PREDAJCA: meno + #číslo psa ──────────────────────────────────────────────────────────────────────────────
// 🔴 Číslo sa NErátá nanovo: berie sa `dogs.pack_number` zaplateného psa a z viacerých psov najnižšie (pravidlo „nesieš svoje
//    najnižšie psie číslo“, CLAUDE.md — identita používateľa). Ak RLS na `dogs` cudzie riadky nevydá, predajca sa ukáže
//    bez čísla a oprava je SECURITY DEFINER RPC na strane DB, nie dopočítavanie tu.
const sellerCache = new Map<string, Seller | null>();
export function useSellers(ownerIds: string[]): Map<string, Seller | null> {
  const [, bump] = useState(0);
  const want = [...new Set(ownerIds)].filter((x) => x && !sellerCache.has(x));
  const wantKey = want.sort().join(',');
  useEffect(() => {
    if (!wantKey) return;
    const ids = wantKey.split(',');
    ids.forEach((x) => sellerCache.set(x, null));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    void (supabase as any).from('dogs').select('user_id, dog_name, owner_name, pack_number, cloudinary_main_url, payment_status')
      .in('user_id', ids).then(({ data }: { data: Array<{ user_id: string; dog_name: string | null; owner_name: string | null; pack_number: number | null; cloudinary_main_url: string | null; payment_status: string | null }> | null }) => {
        const by = new Map<string, Seller>();
        for (const d of data ?? []) {
          const cur = by.get(d.user_id);
          const paid = d.payment_status === 'paid' && d.pack_number != null;
          if (!cur || (paid && (cur.number == null || d.pack_number! < cur.number))) {
            by.set(d.user_id, {
              name: (d.owner_name || '').trim().split(' ')[0] || d.dog_name || '', number: paid ? d.pack_number : cur?.number ?? null,
              photo: d.cloudinary_main_url, dog: d.dog_name,
            });
          }
        }
        by.forEach((v, k) => sellerCache.set(k, v));
        bump((n) => n + 1);
      }, () => {});
  }, [wantKey]);
  return sellerCache;
}

/** Hodnotenie packami z recenzií — priemer a počet. */
export function pawStats(rs: Array<{ paws: number }>): { avg: number; n: number } | null {
  if (!rs.length) return null;
  return { avg: rs.reduce((a, r) => a + r.paws, 0) / rs.length, n: rs.length };
}
