// „Našiel som psa“ (SOS, 14. 12. 2026): JEDINÉ miesto, odkiaľ frontend volá backend nálezov.
// Migrácie: vystupy/supabase/migrations/20261214_found_dogs.sql + 20261214b_found_poistky.sql · edge `found-dog` (zápis, zatvorenie, e-mail,
// zhoda `match`, telefón `phone`; prihlásený aj anonym). `found_match_lost` a `found_phone` majú v DB právo LEN service_role — priamo ich volať nejde.
// Tabuľky nie sú v generovanom `integrations/supabase/types.ts`, preto `as any` ako v `lib/sos.ts`.
//
// 🔴 Kontakt nálezcu (telefón, e-mail, účet) tu nikdy nie je v zozname: `foundNear` a `foundFeed` ho nevracajú. Telefón vydá len `foundPhone`
//    a len majiteľovi aktívnej straty v okolí (do 15 km), po `foundClaim`, cez edge. Anonym zapisuje len cez edge `found-dog` (rate limit na IP).
// Čakané chyby: bad_coords · bad_region · bad_url · bad_phone · bad_email · rate_limited · no_access · not_found · timeout (edge neodpovedala do 15 s).
import { supabase } from '@/integrations/supabase/client';
import { EDGE_BASE, SUPABASE_ANON_KEY } from '@/lib/env';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (name: string, args?: Record<string, unknown>) => (supabase as any).rpc(name, args);

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await rpc(name, args);
  if (error) throw error;
  return data as T;
}

/** Čo nálezca vidí (chipy z kroku 3). */
export type FoundSeen = 'hurt' | 'road' | 'tag' | 'scared' | 'ok';
export type FoundPuppy = 'yes' | 'no' | 'unknown';

/** Pátranie v okolí nálezu (verejné údaje, tie isté ako na `/lost/<slug>`). */
export interface FoundMatchRow {
  slug: string;
  dog_name: string;
  photo: string | null;
  breed: string | null;
  color: string | null;
  place_label: string | null;
  last_seen_at: string;
  distance_km: number;
}

/** Nález v okolí vlastnej straty. `has_contact` = nálezcu sa dá dosiahnuť (telefón, e-mail alebo účet). Súradnice server nevracia, vzdialenosť je po 0,5 km. */
export interface FoundNearRow {
  id: string;
  photo_url: string | null;
  place_label: string | null;
  seen: FoundSeen[];
  puppy: FoundPuppy | null;
  created_at: string;
  distance_km: number;
  has_contact: boolean;
}

export interface FoundFeedRow {
  id: string;
  photo_url: string | null;
  place_label: string | null;
  created_at: string;
  distance_km: number;
  seen: FoundSeen[];
  puppy: FoundPuppy | null;
}

/** Pátrania v okolí nálezu: cez edge `found-dog` (rate limit na IP), RPC je len pre service_role. */
export const foundMatchLost = async (lat: number, lng: number): Promise<FoundMatchRow[]> =>
  (await edge<{ ok: boolean; rows: FoundMatchRow[] }>({ action: 'match', lat, lng })).rows ?? [];
/** Nálezy v okolí MOJEJ aktívnej straty (poloha sa berie zo straty na serveri, nie od klienta). */
export const foundNear = (lostId: string) => call<FoundNearRow[]>('found_near', { p_lost: lostId });
export const foundFeed = () => call<FoundFeedRow[]>('found_feed');
export interface FoundMineRow { id: string; photo_url: string | null; place_label: string | null; created_at: string }
/** Moje aktívne nálezy: nálezca svoj nález nájde vo FEEDe a zatvorí ho, keď je pes v bezpečí. */
export const foundMine = () => call<FoundMineRow[]>('found_mine');
/** Zatvorenie z FEEDu: člena overí server podľa prihlásenia, token z vyhlásenia netreba. */
export const foundCloseMine = (id: string) => edge<{ ok: boolean }>({ action: 'close', id });
/** Telefón nálezcu (`null` = nenechal). Edge `found-dog` (JWT povinný, 10/24 h): len po `foundClaim` na tej istej dvojici, 3 nálezy na stratu. */
export const foundPhone = async (foundId: string, lostId: string): Promise<string | null> =>
  (await edge<{ ok: boolean; phone: string | null }>({ action: 'phone', found: foundId, lost: lostId })).phone ?? null;
/** „To je on!“: nálezca dostane správu (push alebo mail) s odkazom na `/lost/<slug>`. Vráti, či sa dá nálezca dosiahnuť. */
export const foundClaim = (foundId: string, lostId: string) => call<boolean>('found_claim', { p_found: foundId, p_lost: lostId });

export const foundErrorCode = (e: unknown): string => {
  const m = String((e as { message?: string } | null)?.message ?? e ?? '');
  return /bad_coords|bad_region|bad_url|bad_phone|bad_email|rate_limited|no_access|not_authenticated|not_found|timeout/.exec(m)?.[0] ?? 'error';
};

const EDGE_TIMEOUT_MS = 15000;
/** Edge `found-dog`: prihlásený nálezca ide s JWT (server z neho vezme `user_id`), anonym s verejným kľúčom. */
async function edge<T>(body: Record<string, unknown>): Promise<T> {
  let tok = SUPABASE_ANON_KEY;
  try { tok = (await supabase.auth.getSession()).data.session?.access_token ?? SUPABASE_ANON_KEY; } catch { /* anonym */ }
  // Bez limitu by pri zlej sieti visel „Zverejňujem…“ naveky: po 15 s sa volanie preruší a tok ukáže bežnú chybu so zase aktívnym tlačidlom.
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), EDGE_TIMEOUT_MS);
  let r: Response;
  try {
    r = await fetch(`${EDGE_BASE}/found-dog`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${tok}` },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    throw ctl.signal.aborted ? new Error('timeout') : e;
  }
  const j = await r.json().catch(() => ({})) as T & { error?: string };
  clearTimeout(timer);
  if (ctl.signal.aborted) throw new Error('timeout');
  if (!r.ok) throw new Error(j.error ?? `found_${r.status}`);
  return j;
}

export interface FoundDeclared { id: string; token: string }

/** Vyhlási nález. `country` = ISO3 z miesta (server pri chýbajúcej vezme krajinu člena, inak SVK). */
export async function foundDeclare(a: {
  lat: number; lng: number; place: string; country: string | null; photo: string | null;
  seen: FoundSeen[]; puppy: FoundPuppy | null; phone?: string; email?: string;
  /** Tajný kľúč jedného vyplnenia: keď odpoveď nepríde a človek ťukne znova, server vráti prvý nález, nezaloží druhý. */
  key?: string;
}): Promise<FoundDeclared> {
  const r = await edge<{ ok: boolean; id: string; token: string }>({
    action: 'declare', lat: a.lat, lng: a.lng, place: a.place, country: a.country, photo: a.photo,
    seen: a.seen, puppy: a.puppy, phone: a.phone || undefined, email: a.email || undefined, key: a.key,
  });
  return { id: r.id, token: r.token };
}

/** Pes je v bezpečí: nález sa zatvorí a zmizne z FEEDu aj zo zhody. */
export const foundClose = (d: FoundDeclared) => edge<{ ok: boolean }>({ action: 'close', id: d.id, token: d.token });
/** „Daj mi vedieť“: e-mail pre správu, keď sa majiteľ ozve. */
export const foundEmail = (d: FoundDeclared, email: string) => edge<{ ok: boolean }>({ action: 'email', id: d.id, token: d.token, email });
