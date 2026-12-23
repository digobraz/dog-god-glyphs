// MARKET: JEDINÉ miesto, odkiaľ frontend volá DB tejto funkcie (interné meno `bazaar`, človek číta „Market“).
// Migrácia: vystupy/supabase/migrations/20270120_market_live.sql (23. 12. 2026) + test, ktorý sa správa ako útočník.
// 🔴 K TABUĽKÁM NEMÁ APPKA PRÁVO. Číta aj píše len cez funkcie `bazaar_*`: tie overia bránu, polohu zaokrúhlia, fotku pustia
//    len z nášho priečinka a ponuku ukážu svorke až po kontrole AINUBISA. Nový údaj = najprv funkcia, potom riadok tu.
// Typy sú tu, lebo `types.ts` je generovaný (preto `as any` ako v `danger.ts` / `sos.ts`).
import { supabase } from '@/integrations/supabase/client';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;

export type LocalizedName = { en?: string; sk?: string; cs?: string; [lang: string]: string | undefined };
export type OfferTypeId = 'product' | 'used' | 'service' | 'gift' | 'wanted' | (string & {});
export type PriceMode = 'fixed' | 'negotiable' | 'from' | 'free' | 'max';
export type ListingStatus = 'active' | 'reserved' | 'done' | 'hidden';
export type ReviewState = 'pending' | 'approved' | 'rejected';
export type ReviewCode = 'animal' | 'medicine' | 'offensive' | 'scam' | 'unrelated' | 'spam' | 'other';
export type TrackKind = 'view' | 'contact';
/** Smiem ponúkať? 'dogid' = DOG ID nie je hotové · 'no_dog' = nemám vlastného psa (pawmate). */
export type Gate = 'ok' | 'dogid' | 'no_dog';

export interface BazaarOfferType {
  id: OfferTypeId; sort: number; emoji: string; icon?: string | null; name: LocalizedName;
  has_price: boolean; price_modes: PriceMode[]; active: boolean;
}
export interface BazaarCategory {
  id: string; parent_id: string | null; sort: number; emoji: string; icon?: string | null; name: LocalizedName;
  offer_types: OfferTypeId[]; active: boolean;
}

/** Človek pri ponuke alebo komentári: číslo psa (adresa člena), meno podľa jeho voľby, fotka, pes. `user_id` server nevydáva. */
export interface Who { n: number | null; name: string; photo: string | null; dog: string | null }

/** Karta ponuky. V zozname nesie najviac jednu fotku, detail všetky. */
export interface BazaarListing {
  id: string; offer_type: OfferTypeId; category_id: string; title: string; photos: string[];
  price_cents: number | null; currency: string; price_mode: PriceMode;
  /** Zaokrúhlené na ~1 km; presnú polohu predajcu server neukladá. */
  lat: number; lng: number; place_label: string; country: string | null;
  trader: boolean; trader_name: string | null; status: ListingStatus;
  published_at: string; expires_at: string | null; distance_km: number | null;
  mine: boolean; seller: Who;
  // detail a moje ponuky
  description?: string; condition?: string | null; region?: string | null; views?: number;
  // vidí len autor
  review?: ReviewState; review_code?: ReviewCode | null; needs_human?: boolean; hidden?: boolean; contacts?: number;
}
/** Riadok v /admin?tab=market. */
export interface AdminListing extends BazaarListing { review_note: string | null; hidden_reason: string | null; created_at: string; reports: number }

/** Celá ponuka naraz (nová aj úprava). Zvyšok (stav, platnosť, kontrola, počty) určuje server. */
export interface BazaarListingInput {
  offer_type: OfferTypeId; category_id: string; title: string; description: string; photos: string[];
  price_cents: number | null; price_mode: PriceMode; currency?: string; condition: string | null;
  lat: number; lng: number; place_label: string; country: string | null; region: string | null;
  trader: boolean; trader_name: string | null;
}

export interface BazaarComment {
  id: string; parent_id: string | null; body: string; created_at: string;
  mine: boolean; can_delete: boolean; seller: boolean; who: Who;
}

export interface ListFilters {
  offerType?: OfferTypeId;
  categoryId?: string;               // aj s podkategóriami
  near?: { lat: number; lng: number; km: number };
  pos?: { lat: number; lng: number };   // vzdialenosť na karte aj bez okruhu
  country?: string;
  q?: string;                        // bez diakritiky a veľkosti písma, v názve aj popise
  sort?: 'new' | 'near' | 'cheap';
  ids?: string[];                    // polica Uložené
  limit?: number;
  offset?: number;
}

const OFFER_TYPE_COLS = 'id,sort,emoji,icon,name,has_price,price_modes,active';
const CATEGORY_COLS = 'id,parent_id,sort,emoji,icon,name,offer_types,active';

function check<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data;
}

// ─── číselníky ────────────────────────────────────────────────────────────────
export async function listOfferTypes(): Promise<BazaarOfferType[]> {
  return check(await sb.from('bazaar_offer_types').select(OFFER_TYPE_COLS).eq('active', true).order('sort')) ?? [];
}
export async function listCategories(): Promise<BazaarCategory[]> {
  return check(await sb.from('bazaar_categories').select(CATEGORY_COLS).eq('active', true).order('sort')) ?? [];
}

// ─── brána ────────────────────────────────────────────────────────────────────
export async function gate(): Promise<Gate> {
  return check(await sb.rpc('bazaar_gate')) as Gate;
}

// ─── ponuky ───────────────────────────────────────────────────────────────────
export async function listListings(f: ListFilters = {}): Promise<BazaarListing[]> {
  const p = f.near ?? f.pos;
  return check(await sb.rpc('bazaar_list', {
    p_type: f.offerType ?? null, p_category: f.categoryId ?? null, p_q: f.q?.trim() || null,
    p_lat: p?.lat ?? null, p_lng: p?.lng ?? null, p_km: f.near?.km ?? null, p_country: f.country ?? null,
    p_sort: f.sort ?? 'new', p_limit: f.limit ?? 60, p_offset: f.offset ?? 0, p_ids: f.ids ?? null,
  })) ?? [];
}
export async function getListing(id: string): Promise<BazaarListing | null> {
  return check(await sb.rpc('bazaar_get', { p_id: id })) ?? null;
}
export async function getMyListings(): Promise<BazaarListing[]> {
  return check(await sb.rpc('bazaar_mine')) ?? [];
}
/** Vráti id. Chyba nesie kód servera v `message` (gate, bad_text, photo_required, rate_limited…) → `saveError()` v `bazaarUi`. */
export async function saveListing(id: string | null, input: BazaarListingInput): Promise<string> {
  return check(await sb.rpc('bazaar_save', { p_id: id, p: input })) as string;
}
/** Predané / darované = 'done', skryť = 'hidden', späť = 'active' (končiacu alebo skončenú rovno predĺži). */
export async function setListingStatus(id: string, status: ListingStatus): Promise<void> {
  check(await sb.rpc('bazaar_set_status', { p_id: id, p_status: status }));
}
export async function deleteListing(id: string): Promise<void> {
  check(await sb.rpc('bazaar_delete', { p_id: id }));
}
/** 'view' pri otvorení detailu, 'contact' pri „Napísať“. Vráti true, ak sa započítalo (raz za deň a človeka, predajca nikdy). */
export async function trackListing(id: string, kind: TrackKind): Promise<boolean> {
  const { data, error } = await sb.rpc('bazaar_track', { p_id: id, p_kind: kind });
  return !error && data === true;
}

// ─── komentáre ────────────────────────────────────────────────────────────────
export async function listComments(id: string): Promise<BazaarComment[]> {
  return check(await sb.rpc('bazaar_comments_of', { p_id: id })) ?? [];
}
export async function addComment(id: string, body: string, parentId?: string | null): Promise<string> {
  return check(await sb.rpc('bazaar_comment_add', { p_id: id, p_body: body, p_parent: parentId ?? null })) as string;
}
export async function deleteComment(id: string): Promise<void> {
  check(await sb.rpc('bazaar_comment_delete', { p_id: id }));
}

// ─── nahlásenie a admin ───────────────────────────────────────────────────────
/** Server sám upozorní DOGYPT (Telegram) a po troch nezávislých hláseniach obsah skryje. */
export async function reportMarket(kind: 'listing' | 'comment', id: string, reason: string, note?: string): Promise<void> {
  check(await sb.rpc('bazaar_report', { p_kind: kind, p_id: id, p_reason: reason, p_note: note ?? null }));
}
export async function adminList(): Promise<AdminListing[]> {
  return check(await sb.rpc('bazaar_admin_list')) ?? [];
}
export async function adminDecide(id: string, ok: boolean, code: ReviewCode = 'other'): Promise<void> {
  check(await sb.rpc('bazaar_admin_decide', { p_id: id, p_ok: ok, p_code: code }));
}
