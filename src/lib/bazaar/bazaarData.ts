// MARKET — stav a háčiky pre obrazovky (interné meno `bazaar`). Volania na server sú výhradne v `./api`.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as api from './api';
import { onFeedRefresh, useFeedMarks } from '@/components/pack/feed/feedData';
import type { LangCode } from '@/i18n/LanguageContext';

export type {
  BazaarOfferType, BazaarCategory, BazaarListing, BazaarListingInput, BazaarComment, AdminListing, ListFilters, PriceMode, ListingStatus,
  ReviewCode, ReviewState, TrackKind, LocalizedName, Gate, Who,
} from './api';
import type { BazaarListing as Listing, BazaarCategory, BazaarOfferType, PriceMode, ListFilters, LocalizedName, Gate } from './api';

export const bazaarApi = api;

// ── POMOCNÉ ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** Názov z jsonb: jazyk človeka → EN → SK → prvý, ktorý je. */
export function nameOf(n: LocalizedName | null | undefined, lang: LangCode | string): string {
  if (!n) return '';
  return n[lang] || n.en || n.sk || Object.values(n)[0] || '';
}

/** Suma v mene ponuky; `null` = bez čísla. */
export function money(cents: number | null | undefined, currency: string, locale: string): string | null {
  if (cents == null) return null;
  try { return new Intl.NumberFormat(locale, { style: 'currency', currency: currency || 'EUR', maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100); }
  catch { return `${cents / 100} ${currency}`; }
}

/** Režim ceny podľa typu (gift bez ceny, service „od", wanted „max"). */
export function defaultPriceMode(type: BazaarOfferType | undefined): PriceMode {
  if (!type) return 'fixed';
  if (!type.has_price) return 'free';
  return type.price_modes[0] ?? 'fixed';
}

export const MAX_PHOTOS = 6;
export const RADII = [5, 20, 50] as const;
/** Veci (nie služba ani Hľadám) musia mať fotku (Matej 13. 12. 2026). To isté pravidlo drží aj server (`photo_required`). */
export const needsPhoto = (typeId: string | null): boolean => typeId === 'product' || typeId === 'used' || typeId === 'gift';
/** Deň, keď ponuka skončí; `null` = služba, tá koniec nemá. Obnoviť sa dá posledných 7 dní a po konci. */
export const daysLeft = (iso: string | null): number | null => (iso ? Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000) : null);
export const canRenew = (l: Pick<Listing, 'expires_at' | 'status'>): boolean => l.status !== 'done' && (daysLeft(l.expires_at) ?? 99) <= 7;

// ── ❤️ / ☆ (`feed_marks`, cieľ `bazaar:<id>`) ─────────────────────────────────────────────────────────────────
/** Srdce a ☆ ponuky. `ids` = ponuky, ktorých stav treba zo servera (jedna dávka). */
export function useBazaarMarks(ids: string[] = []) {
  const m = useFeedMarks();
  const key = ids.join(',');
  useEffect(() => { if (key) m.want(key.split(',').map((i) => `bazaar:${i}`)); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    liked: (id: string) => m.get(`bazaar:${id}`).liked,
    saved: (id: string) => m.get(`bazaar:${id}`).saved,
    likes: (id: string) => m.get(`bazaar:${id}`).likes,
    saves: (id: string) => m.get(`bazaar:${id}`).saves,
    toggle: (id: string, kind: 'like' | 'save') => m.toggle(`bazaar:${id}`, kind),
  };
}

// ── KATALÓG TYPOV A KATEGÓRIÍ (DB, nie kód) ───────────────────────────────────────────────────────────────────
let catalogPromise: Promise<{ types: BazaarOfferType[]; categories: BazaarCategory[] }> | null = null;
export function useBazaarCatalog() {
  const [cat, setCat] = useState<{ types: BazaarOfferType[]; categories: BazaarCategory[] } | null>(null);
  useEffect(() => {
    let on = true;
    catalogPromise ??= Promise.all([api.listOfferTypes(), api.listCategories()])
      .then(([types, categories]) => ({ types, categories }))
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
  /** 'all' = všade (predvolené, kým je ponúk málo: okruh 20 km by takmer každému ukázal prázdny trh). */
  q: string; scope: 'all' | 'radius' | 'country'; km: number; country: string;
  typeId: string | null; categoryId: string | null; sort: 'new' | 'near' | 'cheap';
}
export const INIT: BrowseState = { q: '', scope: 'all', km: 20, country: 'SK', typeId: null, categoryId: null, sort: 'new' };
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

/** Spustí načítanie podľa filtra (drží ho povrch, ktorý ho potrebuje). Písanie sa zdrží 300 ms. Radenie a okruh robí server. */
export function useBazaarBrowseLoader(active: boolean, pos: { lat: number; lon: number } | null) {
  const [s] = useBrowseState();
  const seq = useRef(0);
  const key = JSON.stringify([s, pos?.lat, pos?.lon]);
  useEffect(() => {
    if (!active) return;
    const me = ++seq.current;
    results = { ...results, loading: true, error: false }; emit();
    const h = window.setTimeout(() => {
      const here = pos ? { lat: pos.lat, lng: pos.lon } : undefined;
      const f: ListFilters = {
        offerType: s.typeId ?? undefined, categoryId: s.categoryId ?? undefined, q: s.q, sort: s.sort, limit: 60, pos: here,
        ...(s.scope === 'radius' && here ? { near: { ...here, km: s.km } } : {}),
        ...(s.scope === 'country' ? { country: s.country } : {}),
      };
      api.listListings(f)
        .then((items) => { if (seq.current === me) { results = { items, loading: false, error: false }; emit(); } })
        .catch(() => { if (seq.current === me) { results = { items: [], loading: false, error: true }; emit(); } });
    }, s.q ? 300 : 0);
    return () => window.clearTimeout(h);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, key]);
}

/** Ďalší väčší okruh (5 → 20 → 50), po 50 km celá krajina; `null` = už nie je kam rozšíriť. */
export function widerScope(s: Pick<BrowseState, 'scope' | 'km'>): { scope: 'radius' | 'country'; km: number } | null {
  if (s.scope !== 'radius') return null;
  const next = RADII.find((r) => r > s.km);
  return next ? { scope: 'radius', km: next } : { scope: 'country', km: s.km };
}

// ── JEDNA PONUKA, MOJE PONUKY, BRÁNA ─────────────────────────────────────────────────────────────────────────
export function useListing(id: string | undefined) {
  const [state, setState] = useState<{ l: Listing | null; loading: boolean; failed: boolean }>({ l: null, loading: true, failed: false });
  const reload = useCallback(() => {
    if (!id) return Promise.resolve();
    return api.getListing(id).then((l) => setState({ l, loading: false, failed: false })).catch(() => setState((s) => ({ l: s.l, loading: false, failed: !s.l })));
  }, [id]);
  useEffect(() => { setState({ l: null, loading: true, failed: false }); void reload(); }, [reload]);
  return { ...state, reload };
}

/** Kým AINUBIS ponuku číta (1 až 4 s), pýtaj sa servera, čo povedal. Skončí verdiktom, prechodom na človeka alebo po ~40 s. */
export function useReviewWatch(id: string | null, waiting: boolean, onVerdict: (l: Listing) => void) {
  const cb = useRef(onVerdict); cb.current = onVerdict;
  useEffect(() => {
    if (!id || !waiting) return;
    let on = true, n = 0, h = 0;
    const tick = async () => {
      const l = await api.getListing(id).catch(() => null);
      if (!on) return;
      if (l && (l.review !== 'pending' || l.needs_human || l.hidden)) { cb.current(l); return; }
      if (++n < 12) h = window.setTimeout(() => void tick(), n < 4 ? 1500 : 4000);
    };
    h = window.setTimeout(() => void tick(), 1500);
    return () => { on = false; window.clearTimeout(h); };
  }, [id, waiting]);
}

export function useMyListings(enabled = true) {
  const [items, setItems] = useState<Listing[] | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(() => api.getMyListings().then((r) => { setItems(r); setFailed(false); }).catch(() => setFailed(true)), []);
  useEffect(() => { if (enabled) void reload(); }, [enabled, reload]);
  return { items, failed, reload };
}

/** `null` = ešte nevieme (aj pri výpadku: človeka s hotovým DOG ID nesmie poslať vypĺňať ho znova). */
export function useGate(enabled = true): { gate: Gate | null; failed: boolean; retry: () => void } {
  const [st, setSt] = useState<{ gate: Gate | null; failed: boolean }>({ gate: null, failed: false });
  const load = useCallback(() => {
    setSt({ gate: null, failed: false });
    api.gate().then((g) => setSt({ gate: g, failed: false })).catch(() => setSt({ gate: null, failed: true }));
  }, []);
  useEffect(() => { if (enabled) load(); }, [enabled, load]);
  return { ...st, retry: load };
}

/** Najnovšie ponuky pre FEED (najviac 1 z 5 položiek rieši feed). Vlastné tam nepatria, človek ich má v profile. */
export function useBazaarFeed(enabled: boolean, limit = 6) {
  const [items, setItems] = useState<Listing[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let on = true;
    const load = () => api.listListings({ limit: limit * 2 })
      .then((r) => { if (on) setItems(r.filter((x) => !x.mine && x.status === 'active').slice(0, limit)); })
      .catch(() => {});
    void load();
    const off = onFeedRefresh(load);
    return () => { on = false; off(); };
  }, [enabled, limit]);
  return useMemo(() => items, [items]);
}
