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
import { snapshot, applyDraft } from '@/lib/flowDraft';
import { readHuman, patchHuman } from '@/lib/humanPrefs';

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

// ═══ ROZPÍSANÝ KRST NA SERVERI (Matej 13. 12. 2026: *„malo by sa to uložiť pod jeho emailom, preto sme urobili to overenie“*) ═══
// Krst beží už PRIHLÁSENÝ (Vstup končí kódom z e-mailu) ⇒ koncept patrí k účtu: `pack_profiles.human.krstDraft`.
// Žiadne nové miesto na údaje (CLAUDE.md §Identita) — je to ten istý riadok, kam Vstup píše roky so psami.
// sessionStorage (`flowDraft.ts`) ostáva pre obnovenie v tej istej karte; server pokrýva nové okno a iné zariadenie.
// Zapisuje sa s odstupom 2 s po poslednej zmene, len na krokoch krstu pred odhalením; maže ho Dnešný sumár.
type KrstDraft = { v: 1; ts: number; path: string; data: Record<string, unknown> };
const DRAFT_TTL = 30 * 24 * 60 * 60 * 1000;
const DRAFT_PATHS = KRST_ORDER.filter((p) => p !== '/heroglyph/reveal');
let draftOn = false;

// 🔒 CUDZÍ KONCEPT NA ZDIEĽANOM ZARIADENÍ (hlboký test 13. 12. 2026): A sa odhlásil, B sa prihlásil v tej istej karte ⇒
// sessionStorage (`flowDraft.ts`) vrátil do storu psa A a autosave ho uložil do konceptu B. Krst preto pred štartom porovná
// e-mail v store s prihláseným účtom; cudzí stav zahodí a autosave zapisuje len stav s e-mailom prihláseného.
let ownerEmail: string | null = null;
const FLOW_KEYS_LOCAL = ['dogypt_onboard_v1', 'dogypt_onboard_dogs_v1'];
export async function ensureKrstOwner(): Promise<void> {
  const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
  const me = data.session?.user?.email?.trim().toLowerCase() ?? null;
  ownerEmail = me;
  if (!me) return;
  const st = useDogyptStore.getState();
  const held = (st.email || st.guestEmail || '').trim().toLowerCase();
  if (held && held !== me) {
    st.reset();
    try { sessionStorage.removeItem('dogypt-flow-draft'); for (const k of FLOW_KEYS_LOCAL) localStorage.removeItem(k); } catch { /* súkromný režim */ }
  }
}
const draftIsMine = (st: { email: string; guestEmail?: string }) => {
  const held = (st.email || st.guestEmail || '').trim().toLowerCase();
  return !ownerEmail || !held || held === ownerEmail;
};

export function startKrstServerDraft(): void {
  if (draftOn || !ONBOARD_V2) return;
  draftOn = true;
  let timer: number | undefined;
  useDogyptStore.subscribe(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const path = window.location.pathname;
      if (!isKrst() || !DRAFT_PATHS.includes(path)) return;
      const st = useDogyptStore.getState();
      if (!st.dogName || !draftIsMine(st)) return;
      const krstDraft: KrstDraft = { v: 1, ts: Date.now(), path, data: snapshot(st) };
      void patchHuman({ krstDraft }).catch(() => null); // bonus, nie nutnosť — krst ide ďalej aj bez neho
    }, 2000);
  });
}

/** Koncept krstu zo servera (ak je čerstvý a v ňom pes). */
export async function readKrstDraft(): Promise<KrstDraft | null> {
  const { human } = await readHuman().catch(() => ({ human: {} as Record<string, unknown> }));
  const d = human.krstDraft as KrstDraft | null | undefined;
  if (!d || d.v !== 1 || Date.now() - d.ts > DRAFT_TTL || !d.data?.dogName || !DRAFT_PATHS.includes(d.path)) return null;
  return d;
}

/** Vloží koncept do storu a vráti krok, kde krst pokračuje. O tom, či ho použiť, rozhoduje úvod krstu PRI NAČÍTANÍ
 *  (store bez psa = karta nemá vlastný koncept). ⚠️ Nie tu podľa `dogName`: úvod medzitým volá `loadKrstDogs()`, ktoré
 *  store naplní holým psom z DB — kontrola by koncept vždy zahodila a autosave by ho prepísal prázdnym (E2E 13. 12.). */
export function resumeKrstDraft(d: KrstDraft): string {
  applyDraft(useDogyptStore, d.data);
  return d.path;
}

export function clearKrstDraft(): void {
  void readHuman().then(({ human }) => (human.krstDraft ? patchHuman({ krstDraft: null }) : null)).catch(() => null);
}

// ═══ DNEŠNÝ SUMÁR PRI PRVOM NÁVRATE (Matej 13. 12. 2026) ═══
// Kto po zapečatení odíde (zavrie okno pri čísle psa), už by sumár nikdy nevidel — ani podporu, ani appku.
// Značka `human.krstSummaryPending` vznikne pri zapečatení a zmaže ju až sumár ⇒ STARÝCH členov sa to netýka.
export function markKrstSummaryPending(): void {
  void patchHuman({ krstSummaryPending: true }).catch(() => null);
}
export async function needsKrstSummary(): Promise<boolean> {
  if (!ONBOARD_V2) return false;
  const { human } = await readHuman().catch(() => ({ human: {} as Record<string, unknown> }));
  return human.krstSummaryPending === true;
}
export function clearKrstSummaryPending(): void {
  void readHuman().then(({ human }) => (human.krstSummaryPending ? patchHuman({ krstSummaryPending: null }) : null)).catch(() => null);
}
export const KRST_SUMMARY = '/heroglyph/ziskal';

/** Koniec krstu na sumári: koncept AJ značku sumára zmaže JEDNÝM zápisom. E2E 13. 12.: dve samostatné mazania
 *  (`clearKrstDraft` + `clearKrstSummaryPending`) bežali naraz, obe čítali ten istý `human` a druhé vrátilo koncept späť
 *  ⇒ `/heroglyph/krst` by neskôr ponúkol „Pokračovať v krste“ pri hotovom krste. */
export function finishKrstState(): void {
  void readHuman().then(({ human }) => (human.krstDraft || human.krstSummaryPending ? patchHuman({ krstDraft: null, krstSummaryPending: null }) : null)).catch(() => null);
}
