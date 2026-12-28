// KRST (Matej 12. 12. 2026): *„krst sa nedá preskočiť… bez neho sa appka neotvorí“* (varianta A).
// Krst = heroflow v skrátenom poradí, predvyplnený zo Vstupu (`/join`):
//   úvod Hektor krstiteľ → Tvoja svorka (DogsScreen) → podstata → plemeno → povaha → majiteľ
//   → Krst je hotový (odhalenie) → číslo + stena → Čo si získal → pravidlá → povolenia → FEED.
// Meno, Psi (počty) a e-mail sa nepýtajú — vieme ich zo Vstupu. Pes, ktorého Vstup zapísal, je v `dogs`
// ako hosť bez čísla a bez pečate; zápis krstu ho cez `create-checkout` (tier guest, páruje e-mail + meno)
// PREKLOPÍ, zapečatí a pridelí mu číslo (`seal_pack_number`).
import { supabase } from '@/integrations/supabase/client';
import { useDogyptStore, MAIN_DOG_ID, type ExtraDog } from '@/store/dogyptStore';
import { ONBOARD_V2 } from '@/lib/flowMode';
import { snapshot, applyDraft } from '@/lib/flowDraft';
import { readHuman, patchHuman } from '@/lib/humanPrefs';

// Príznak krstu žije v `krstFlag.ts` (14. 12. 2026) — číta ho aj PageTopBar a nesmie ťahať store a supabase do hlavičky webu.
import { isKrst } from '@/lib/krstFlag';
export { isKrst, setKrst, KRST_START, KRST_SUMMARY } from '@/lib/krstFlag';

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

type Row = { id: string; dog_name: string; life_status: string | null; death_date: string | null; owner_name: string | null; created_at: string; cloudinary_main_url: string | null; photo_review: string | null; selections: Record<string, string> | null };

/** Psy prihláseného človeka, ktoré čakajú na krst = hosť BEZ PEČATE.
 *  26. 12. 2026: rozhoduje pečať, nie číslo. Pes, ktorý prišiel s fotkou zo starého balíka appky, dostal číslo už pri Vstupe
 *  (#160) a bránou krstu prešiel bez heroglyfu. Staré psy s číslom majú pečať od migrácie `20270113`. */
async function waitingDogs(): Promise<{ uid: string; rows: Row[]; email: string; sealed: number } | null> {
  const { data: { session } } = await supabase.auth.getSession();
  const uid = session?.user?.id;
  const email = session?.user?.email ?? '';
  if (!uid) return null;
  const { data, error } = await supabase.from('dogs')
    .select('id, dog_name, life_status, death_date, owner_name, created_at, heroglyph_sealed_at, cloudinary_main_url, photo_review, selections')
    .eq('user_id', uid).in('payment_status', ['guest', 'paid']);
  if (error) return null;
  const all = (data ?? []) as unknown as (Row & { heroglyph_sealed_at: string | null })[];
  const sealed = all.filter((d) => d.heroglyph_sealed_at).length;
  const rows = all.filter((d) => !d.heroglyph_sealed_at)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { uid, rows, email, sealed };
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
  // Fotku, ktorú už máme (prišla so starým balíkom appky), nežiadaj znova. Zamietnutú áno.
  const fotka = (r: Row) => (r.photo_review === 'rejected' ? null : r.cloudinary_main_url);
  if (fotka(first)) st.setDogPhotoUrl(fotka(first)!);
  // 28. 12. 2026: s fotkou príde aj DÁTUM NARODENIA. Dovtedy sa po návrate z iného zariadenia ukázal pes s fotkou, ale s vypnutým
  // POKRAČOVAŤ (MIREČEK #160). 🔴 Len psovi s fotkou: starý balík appky zapísal dátum prvého psa všetkým, bez fotky je teda cudzí.
  const narodenie = (r: Row): string[] | null => {
    const { birthdayYear: y, birthdayMonth: m, birthdayDay: d } = r.selections ?? {};
    return fotka(r) && y ? [y, m || '01', d || '01'] : null;
  };
  narodenie(first)?.forEach((v, i) => st.setSelection(['birthdayYear', 'birthdayMonth', 'birthdayDay'][i], v));
  const dalsi = rest.map((r): ExtraDog => ({
    id: crypto.randomUUID(), name: r.dog_name, lifeStatus: r.life_status === 'deceased' ? 'deceased' : 'alive',
    deathDate: r.death_date, birthday: narodenie(r)?.join('-') ?? '', country: null, photoUrl: fotka(r), publicId: null,
  }));
  st.setExtraDogs(dalsi);
  // DRUHÝ KRST (karta „Ešte bez krstu“): majiteľa a krajinu poznáme z prvého psa, znova sa nepýtame.
  if (w.sealed) {
    const { data } = await supabase.from('dogs').select('selections').eq('user_id', w.uid).not('heroglyph_sealed_at', 'is', null)
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    const znama = (data?.selections ?? {}) as Record<string, string>;
    for (const k of ['ownerGender', 'ownerBirthday', 'ownerZodiac', 'ownerChineseZodiac', 'country']) if (znama[k]) st.setSelection(k, znama[k]);
    // Poradie v živote pokračuje za pokrstenými, inak by „prvý pes“ boli dvaja. Ťuk na číslo ho zmení ako vždy.
    st.setDogOrderStart(w.sealed + 1);
  }
  // Riadok v databáze pozná KAŽDÝ pes, nie len prvý: dvaja s rovnakým menom (živá a zosnulá Amálka) by sa inak zapísali do jedného.
  st.setGuest({ [MAIN_DOG_ID]: first.id, ...Object.fromEntries(dalsi.map((d, i) => [d.id, rest[i].id])) }, w.email);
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

/** Koniec krstu na sumári: koncept AJ značku sumára zmaže JEDNÝM zápisom. E2E 13. 12.: dve samostatné mazania
 *  (`clearKrstDraft` + `clearKrstSummaryPending`) bežali naraz, obe čítali ten istý `human` a druhé vrátilo koncept späť
 *  ⇒ `/heroglyph/krst` by neskôr ponúkol „Pokračovať v krste“ pri hotovom krste. */
export function finishKrstState(): void {
  void readHuman().then(({ human }) => (human.krstDraft || human.krstSummaryPending ? patchHuman({ krstDraft: null, krstSummaryPending: null }) : null)).catch(() => null);
}
