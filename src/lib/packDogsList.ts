// ════════════════════════════════════════════════════════════════════════════
// ZOZNAM MOJICH PSOV pre obrazovky `/pack/dogs*` — JEDEN dotaz, dve obrazovky.
//
// Vytiahnuté z `pages/PackDogs.tsx` 8. 10. 2026, keď pribudla KRONIKA
// (`pages/PackChronicle.tsx`). Pravidlo „ktorých psov vidím" (práva cez
// `my_dog_rights()`, pri zlyhaní vlastníctvo, len `paid`) sa NEOPISUJE do druhej
// obrazovky — dve kópie by sa rozišli pri prvej úprave (CLAUDE.md, identita).
// ════════════════════════════════════════════════════════════════════════════
import { shared, forgetSharedPrefix } from '@/lib/sharedFetch';
import { supabase } from '@/integrations/supabase/client';
import { DEV_NOAUTH, DEV_MOCK_DOGS } from '@/lib/devMockDogs';
import { getAccessibleDogIds } from '@/lib/dogRights';
import { readDeviceCopy, writeDeviceCopy } from '@/lib/deviceCopy';
import { applyDogOrder, readDogOrder } from '@/lib/dogOrder';

/**
 * Psy, ku ktorým má prihlásený človek prístup — v JEHO poradí (`lib/dogOrder.ts`),
 * bez nastavenia podľa psieho čísla vzostupne (do 13. 10. 2026 podľa `created_at`).
 * Bez session: v deve s `VITE_PACK_NOAUTH=1` mock svorka, inak prázdne pole.
 */
// POSLEDNÝ VÝSLEDOK podľa `select` (30. 10. 2026, Matej: „/dogs je dlho vidno len načítavam").
// Obrazovka si ho vezme ako počiatočný stav (`peekPackDogs`), takže pri návrate na /dogs
// nekreslí kostru znova — čerstvé dáta dobehnú hneď za tým tým istým `loadPackDogs`.
const last = new Map<string, unknown[]>();

/** Psy z posledného načítania (tej istej `select`), alebo `null`, kým sa ešte nenačítali. */
export function peekPackDogs<T>(select: string): T[] | null {
  return (last.get(select) as T[] | undefined) ?? null;
}

// Kolo 2 (24. 11. 2026): viac čitateľov toho istého `select` naraz (lišta, hub, detail) = jeden dotaz na `dogs`.
// Audit 9. 12. 2026: okno 2 s stačilo len na „naraz"; pri prepínaní FEED/MAP/profil išiel `dogs` 137×/deň z jedného
// zariadenia. Teraz 20 s; zápis (úprava psa, fotka, poradie, účet) ho zahodí cez `forgetPackDogs()`.
const DOGS_TTL_MS = 20_000;
export function loadPackDogs<T>(select: string): Promise<T[]> {
  return shared(`pack-dogs:${select}`, () => loadPackDogsNow<T>(select), DOGS_TTL_MS);
}

/** Po zápise do `dogs` (alebo zmene poradia) — ďalší čitateľ ide na sieť. */
export function forgetPackDogs(): void { forgetSharedPrefix('pack-dogs:'); }
let dogsAuthWatch = false;
if (!dogsAuthWatch) {
  dogsAuthWatch = true;
  // Iný účet = iní psi; obnova tokenu zoznam nemení, tú nechávame.
  supabase.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT' || ev === 'USER_UPDATED') forgetPackDogs(); });
}

async function loadPackDogsNow<T>(select: string): Promise<T[]> {
  // `getSession()`, nie `getUser()`: uid stačí z uloženej session — `getUser()` je vždy
  // jedna cesta na auth server navyše, a stála NA ZAČIATKU reťaze (uid → práva → psy).
  // Prístup aj tak stráži RLS podľa tokenu, nie toto uid.
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth?.session?.user?.id;
  if (!uid) return DEV_NOAUTH ? (DEV_MOCK_DOGS as unknown as T[]) : [];
  // B3c: zoznam ide z práv (`my_dog_rights()`), nie z vlastníctva. Majiteľovi
  // vráti tú istú množinu; pri `null` (RPC zlyhala) ostáva filter na vlastníka.
  const accessIds = await getAccessibleDogIds();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  // Nepokrstený pes v appke ešte nie je (`loadWaitingDogs` v hooks/usePackUser.ts).
  let q = (supabase as any).from('dogs').select(select).in('payment_status', ['paid', 'guest']).not('heroglyph_sealed_at', 'is', null);
  q = accessIds ? q.in('id', accessIds) : q.eq('user_id', uid);
  const [{ data }, order] = await Promise.all([
    q.order('pack_number', { ascending: true, nullsFirst: false }).order('created_at', { ascending: true }),
    readDogOrder(),
  ]);
  const rows = applyDogOrder(((data as T[]) ?? []) as (T & { id: string })[], order);
  last.set(select, rows);
  // Prázdny zoznam sa neukladá: „nemáš psa" je odpoveď servera (zmizne aj staršia kópia).
  void writeDeviceCopy(deviceKey(select), rows.length ? rows : null);
  return rows;
}

// Psy z minulého otvorenia appky: `last` žije len do zatvorenia, táto kópia v zariadení.
const deviceKey = (select: string) => `pack-dogs-v1:${select}`;
export const readStoredPackDogs = <T,>(select: string) => readDeviceCopy<T[]>(deviceKey(select));
