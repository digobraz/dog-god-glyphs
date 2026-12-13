// BAZAAR (marketplace, 12. 12. 2026): JEDINÉ miesto, odkiaľ frontend volá DB tejto funkcie.
// Zadanie: plany/bazaar-2026-12-12.md · migrácia: vystupy/supabase/migrations/20261212_bazaar.sql (len DEV).
// Tabuľky nie sú v `types.ts` (Lovable bot ho prepisuje), preto `as any` ako v `danger.ts` / `sos.ts`; typy sú tu.
// Inzerovať smie len človek so 100 % DOG ID (`canPost()`); DB to vynúti aj keď UI zlyhá.
import { supabase } from '@/integrations/supabase/client';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;

export type LocalizedName = { en?: string; sk?: string; cs?: string; [lang: string]: string | undefined };
export type OfferTypeId = 'product' | 'used' | 'service' | 'gift' | 'wanted' | (string & {});
export type PriceMode = 'fixed' | 'negotiable' | 'from' | 'free' | 'max';
export type ListingStatus = 'active' | 'reserved' | 'done' | 'hidden';
export type TrackKind = 'view' | 'web' | 'contact';

export interface BazaarOfferType {
  id: OfferTypeId; sort: number; emoji: string; icon?: string | null; name: LocalizedName;
  has_price: boolean; price_modes: PriceMode[]; active: boolean;
}
export interface BazaarCategory {
  id: string; parent_id: string | null; sort: number; emoji: string; icon?: string | null; name: LocalizedName;
  offer_types: OfferTypeId[]; active: boolean;
}
export interface BazaarBranch {
  id: string; owner_id: string; name: string; logo_url: string | null; web_url: string | null;
  has_eshop: boolean; address: string | null; lat: number | null; lng: number | null;
  country: string | null; region: string | null; hours: string | null; verified: boolean;
  created_at: string; updated_at: string;
}
export type BazaarBranchInput = Partial<Omit<BazaarBranch, 'id' | 'owner_id' | 'verified' | 'created_at' | 'updated_at'>> & { name: string };

export interface BazaarListing {
  id: string; owner_id: string; dog_id: string | null; branch_id: string | null;
  seller_kind: 'citizen' | 'branch'; offer_type: OfferTypeId; category_id: string;
  title: string; description: string; photos: string[]; price_cents: number | null; currency: string;
  price_mode: PriceMode | null; condition: string | null;
  lat: number | null; lng: number | null; place_label: string | null; country: string | null; region: string | null;
  web_url: string | null; show_in_feed: boolean; status: ListingStatus;
  views_count: number; web_clicks_count: number; contact_count: number;
  meta: Record<string, unknown>; created_at: string; updated_at: string; expires_at: string;
}
/** Polia, ktoré smie poslať klient (počítadlá, id a časy nastavuje DB). */
export type BazaarListingInput = Pick<BazaarListing, 'seller_kind' | 'offer_type' | 'category_id' | 'title'> &
  Partial<Pick<BazaarListing, 'dog_id' | 'branch_id' | 'description' | 'photos' | 'price_cents' | 'currency' | 'price_mode'
    | 'condition' | 'lat' | 'lng' | 'place_label' | 'country' | 'region' | 'web_url' | 'show_in_feed' | 'status' | 'meta' | 'expires_at'>>;
export type BazaarListingPatch = Partial<Omit<BazaarListingInput, 'seller_kind'>>;

export interface BazaarReview {
  id: string; author_id: string; listing_id: string | null; branch_id: string | null;
  paws: number; body: string; created_at: string;
}
export interface BazaarComment {
  id: string; listing_id: string; author_id: string; parent_id: string | null; body: string; created_at: string;
}

export interface ListFilters {
  offerType?: OfferTypeId;
  categoryId?: string;               // zhoda s kategóriou ALEBO jej podkategóriami (rieši sa cez zoznam ids)
  categoryIds?: string[];            // alternatíva: explicitný zoznam
  /** Okruh: stred + km. Hrubý výber v DB (bounding box), presný kruh (haversine) tu. */
  near?: { lat: number; lng: number; km: number };
  country?: string;
  region?: string;
  q?: string;                        // text v názve a popise
  sellerKind?: 'citizen' | 'branch';
  limit?: number;                    // default 50
  offset?: number;
}
export type BazaarListingWithDistance = BazaarListing & { distance_km?: number };

// Stĺpce namiesto hviezdičky v select (stráž check:spotreba, W1) — zrkadlia rozhrania vyššie; nový stĺpec = pridať aj sem.
const OFFER_TYPE_COLS = 'id,sort,emoji,icon,name,has_price,price_modes,active';
const CATEGORY_COLS = 'id,parent_id,sort,emoji,icon,name,offer_types,active';
const BRANCH_COLS = 'id,owner_id,name,logo_url,web_url,has_eshop,address,lat,lng,country,region,hours,verified,created_at,updated_at';
const LISTING_COLS = 'id,owner_id,dog_id,branch_id,seller_kind,offer_type,category_id,title,description,photos,price_cents,currency,price_mode,condition,lat,lng,place_label,country,region,web_url,show_in_feed,status,views_count,web_clicks_count,contact_count,meta,created_at,updated_at,expires_at';
const REVIEW_COLS = 'id,author_id,listing_id,branch_id,paws,body,created_at';
const COMMENT_COLS = 'id,listing_id,author_id,parent_id,body,created_at';
const LISTING_ORDER = 'created_at';

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const r = Math.PI / 180;
  const dLat = (bLat - aLat) * r;
  const dLng = (bLng - aLng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function check<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data;
}

async function uid(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('not_authenticated');
  return data.user.id;
}

// ─── číselníky ────────────────────────────────────────────────────────────────
export async function listOfferTypes(): Promise<BazaarOfferType[]> {
  return check(await sb.from('bazaar_offer_types').select(OFFER_TYPE_COLS).eq('active', true).order('sort')) ?? [];
}

export async function listCategories(offerType?: OfferTypeId): Promise<BazaarCategory[]> {
  let q = sb.from('bazaar_categories').select(CATEGORY_COLS).eq('active', true).order('sort');
  if (offerType) q = q.contains('offer_types', [offerType]);
  return check(await q) ?? [];
}

// ─── oprávnenie (100 % DOG ID) ────────────────────────────────────────────────
export async function canPost(): Promise<boolean> {
  const { data, error } = await sb.rpc('bazaar_can_post');
  if (error) return false;
  return data === true;
}

// ─── inzeráty ─────────────────────────────────────────────────────────────────
export async function listListings(f: ListFilters = {}): Promise<BazaarListingWithDistance[]> {
  let q = sb.from('bazaar_listings').select(LISTING_COLS)
    .in('status', ['active', 'reserved']).gt('expires_at', new Date().toISOString())
    .order(LISTING_ORDER, { ascending: false });
  if (f.offerType) q = q.eq('offer_type', f.offerType);
  let cats = f.categoryIds;
  if (!cats && f.categoryId) {
    const all = await listCategories();
    cats = [f.categoryId, ...all.filter((c) => c.parent_id === f.categoryId).map((c) => c.id)];
  }
  if (cats?.length) q = q.in('category_id', cats);
  if (f.sellerKind) q = q.eq('seller_kind', f.sellerKind);
  if (f.country) q = q.eq('country', f.country);
  if (f.region) q = q.eq('region', f.region);
  if (f.q?.trim()) {
    const t = f.q.trim().replace(/[%,()]/g, ' ');
    q = q.or(`title.ilike.%${t}%,description.ilike.%${t}%`);
  }
  if (f.near) {
    const { lat, lng, km } = f.near;
    const dLat = km / 111.2;
    const dLng = km / (111.2 * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
    q = q.gte('lat', lat - dLat).lte('lat', lat + dLat).gte('lng', lng - dLng).lte('lng', lng + dLng);
  }
  const limit = f.limit ?? 50;
  const offset = f.offset ?? 0;
  // Pri okruhu berieme viac (bounding box je väčší ako kruh), kruh doreže haversine.
  q = q.range(offset, offset + (f.near ? limit * 2 : limit) - 1);
  const rows = (check(await q) ?? []) as BazaarListing[];
  if (!f.near) return rows;
  const { lat, lng, km } = f.near;
  return rows
    .map((r) => ({ ...r, distance_km: r.lat == null || r.lng == null ? Infinity : haversineKm(lat, lng, r.lat, r.lng) }))
    .filter((r) => r.distance_km <= km)
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, limit);
}

export async function getListing(id: string): Promise<BazaarListing | null> {
  const { data, error } = await sb.from('bazaar_listings').select(LISTING_COLS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ?? null;
}

/** Zlyhá chybou RLS (42501), keď človek nemá 100 % DOG ID — UI má pred tým ukázať pozvánku (`canPost()`). */
export async function createListing(input: BazaarListingInput): Promise<BazaarListing> {
  const owner_id = await uid();
  return check(await sb.from('bazaar_listings').insert({ ...input, owner_id }).select(LISTING_COLS).single());
}

/** Úprava vlastného inzerátu vrátane stavu (označiť predané/darované = `status: 'done'`, skryť = `'hidden'`). */
export async function updateListing(id: string, patch: BazaarListingPatch): Promise<BazaarListing> {
  return check(await sb.from('bazaar_listings').update(patch).eq('id', id).select(LISTING_COLS).single());
}

export async function getMyListings(): Promise<BazaarListing[]> {
  const owner = await uid();
  return check(await sb.from('bazaar_listings').select(LISTING_COLS).eq('owner_id', owner)
    .order(LISTING_ORDER, { ascending: false })) ?? [];
}

/** Počítadlo: 'view' pri otvorení detailu, 'web' pri kliku na web predajcu, 'contact' pri „Napísať". Vráti true, ak sa započítalo (1× za deň a diváka, vlastník nikdy). */
export async function trackListing(id: string, kind: TrackKind): Promise<boolean> {
  const { data, error } = await sb.rpc('bazaar_track', { listing: id, kind });
  if (error) return false;
  return data === true;
}

// ─── komentáre a recenzie ─────────────────────────────────────────────────────
export async function listComments(listingId: string): Promise<BazaarComment[]> {
  return check(await sb.from('bazaar_comments').select(COMMENT_COLS).eq('listing_id', listingId).order('created_at')) ?? [];
}

export async function addComment(listingId: string, body: string, parentId?: string | null): Promise<BazaarComment> {
  const author_id = await uid();
  return check(await sb.from('bazaar_comments')
    .insert({ listing_id: listingId, author_id, body, parent_id: parentId ?? null }).select(COMMENT_COLS).single());
}

export async function listReviews(target: { listingId?: string; branchId?: string }): Promise<BazaarReview[]> {
  let q = sb.from('bazaar_reviews').select(REVIEW_COLS).order('created_at', { ascending: false });
  if (target.listingId) q = q.eq('listing_id', target.listingId);
  else if (target.branchId) q = q.eq('branch_id', target.branchId);
  else return [];
  return check(await q) ?? [];
}

/** Packy 1–5. Jedna recenzia na autora a cieľ (opakované volanie ju prepíše). */
export async function addReview(
  target: { listingId?: string; branchId?: string }, paws: number, body = '',
): Promise<BazaarReview> {
  const author_id = await uid();
  const row = { author_id, listing_id: target.listingId ?? null, branch_id: target.branchId ?? null, paws, body };
  const onConflict = target.listingId ? 'author_id,listing_id' : 'author_id,branch_id';
  return check(await sb.from('bazaar_reviews').upsert(row, { onConflict }).select(REVIEW_COLS).single());
}

// ─── pobočky ──────────────────────────────────────────────────────────────────
/** Pobočka podľa id, alebo (bez argumentu) moja vlastná. */
export async function getBranch(id?: string): Promise<BazaarBranch | null> {
  let q = sb.from('bazaar_branches').select(BRANCH_COLS);
  q = id ? q.eq('id', id) : q.eq('owner_id', await uid()).order('created_at').limit(1);
  const { data, error } = await q.maybeSingle();
  if (error) throw error;
  return data ?? null;
}

export async function upsertBranch(input: BazaarBranchInput, id?: string): Promise<BazaarBranch> {
  if (id) return check(await sb.from('bazaar_branches').update(input).eq('id', id).select(BRANCH_COLS).single());
  const owner_id = await uid();
  return check(await sb.from('bazaar_branches').insert({ ...input, owner_id }).select(BRANCH_COLS).single());
}
