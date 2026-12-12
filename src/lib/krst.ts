// KRST (Matej 12. 12. 2026): *„krst sa nedá preskočiť… bez neho sa appka neotvorí“* (varianta A).
// Krst = heroflow v skrátenom poradí, predvyplnený zo Vstupu (`/join`):
//   úvod Hektor krstiteľ → Tvoja svorka (DogsScreen) → podstata → plemeno → povaha → majiteľ
//   → Krst je hotový (odhalenie) → číslo + stena → Čo si získal → pravidlá → povolenia → FEED.
// Meno, Psi (počty) a e-mail sa nepýtajú — vieme ich zo Vstupu. Pes, ktorého Vstup zapísal, je v `dogs`
// ako hosť bez čísla a bez pečate; zápis krstu ho cez `create-checkout` (tier guest, páruje e-mail + meno)
// PREKLOPÍ, zapečatí a pridelí mu číslo (`seal_pack_number`).
import { supabase } from '@/integrations/supabase/client';
import { useDogyptStore, MAIN_DOG_ID } from '@/store/dogyptStore';
import { ONBOARD_V2 } from '@/lib/flowMode';

const KEY = 'dogypt-krst';

/** Beží krst? Príznak je v localStorage, aby krst prežil zatvorenie appky (pokračuje sa ním). */
export function isKrst(): boolean {
  if (!ONBOARD_V2) return false;
  // `?krst=1` = náhľad kroku krstu (storyboard) bez rozbehnutého krstu.
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('krst') === '1') return true;
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}
export function setKrst(on: boolean): void {
  try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* súkromné okno */ }
}

export const KRST_START = '/heroglyph/krst';

/** Poradie krokov krstu pre pruh postupu (`flowRedress.tsx`). */
export const KRST_ORDER = [
  // Úvod `/heroglyph/krst` v pruhu NIE JE (Matej 12. 12.: *„bez progresbaru“*) — pruh začína svorkou.
  '/heroglyph/dogs',
  '/heroglyph/essence',
  '/heroglyph/breed',
  '/heroglyph/dog-character',
  '/heroglyph/owner-info',
  '/heroglyph/reveal',
];

type Row = { id: string; dog_name: string; life_status: string | null; death_date: string | null; owner_name: string | null; created_at: string };

/** Psy prihláseného človeka, ktoré čakajú na krst (hosť, bez pečate). */
async function waitingDogs(): Promise<{ rows: Row[]; email: string; sealed: number } | null> {
  const { data: { session } } = await supabase.auth.getSession();
  const uid = session?.user?.id;
  const email = session?.user?.email ?? '';
  if (!uid) return null;
  const { data, error } = await supabase.from('dogs')
    .select('id, dog_name, life_status, death_date, owner_name, created_at, heroglyph_sealed_at, pack_number')
    .eq('user_id', uid).in('payment_status', ['guest', 'paid']);
  if (error) return null;
  const all = (data ?? []) as unknown as (Row & { heroglyph_sealed_at: string | null; pack_number: number | null })[];
  const sealed = all.filter((d) => d.heroglyph_sealed_at || d.pack_number != null).length;
  const rows = all.filter((d) => !d.heroglyph_sealed_at && d.pack_number == null)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { rows, email, sealed };
}

/** Potrebuje človek krst? = má účet, nemá ani jedného zapečateného psa a aspoň jeden čaká. */
export async function needsKrst(): Promise<boolean> {
  if (!ONBOARD_V2) return false;
  const w = await waitingDogs();
  return !!w && w.sealed === 0 && w.rows.length > 0;
}

/** Naplní heroflow psami zo Vstupu, ak ich store nemá (iné zariadenie, appka sa medzitým zavrela). */
export async function loadKrstDogs(): Promise<boolean> {
  const st = useDogyptStore.getState();
  const w = await waitingDogs();
  if (!w || !w.rows.length) return !!st.dogName;
  if (w.email) { st.setEmail(w.email); if (!st.guestEmail) st.setGuest(st.guestIds, w.email); }
  if (st.dogName) return true;
  const [first, ...rest] = w.rows;
  st.setDogName(first.dog_name);
  st.setLifeStatus(first.life_status === 'deceased' ? 'deceased' : 'alive');
  st.setDeathDate(first.death_date);
  if (first.owner_name && !st.ownerName) st.setOwnerName(first.owner_name);
  st.setExtraDogs(rest.map((r) => ({
    id: crypto.randomUUID(), name: r.dog_name, lifeStatus: r.life_status === 'deceased' ? 'deceased' : 'alive',
    deathDate: r.death_date, birthday: '', country: null, photoUrl: null, publicId: null,
  })));
  st.setGuest({ [MAIN_DOG_ID]: first.id }, w.email);
  return true;
}
