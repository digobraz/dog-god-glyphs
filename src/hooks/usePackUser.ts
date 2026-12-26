import { useEffect, useState } from 'react';
import { DEVOTION_START, DEVOTION_TODAY_ON } from '@/lib/devotion';
import { supabase } from '@/integrations/supabase/client';
import { getUserShared, shared } from '@/lib/sharedFetch';
import { getAccessibleDogIds } from '@/lib/dogRights';

export interface PackDogFull {
  id: string;
  /** Majiteľ psa. U PAWMATA iný než prihlásený — podľa toho sa pozná, ktorí psy sú MOJI (26. 10. 2026). */
  user_id?: string | null;
  dog_name: string | null;
  cloudinary_main_url: string | null;
  /** Meno majiteľa Z OBJEDNÁVKY. Je to VÝCHODISKO mena člena, keď si v profile
   *  nevypísal vlastné (Matej 2026-08-26) — `/pack/profile` ho ukazuje v poli MENO. */
  owner_name?: string | null;
  // ownerGender = pôvodné pole; dogGender/dogColour/dogBloodline pridané pre read-only heroglyph
  // zhrnutie v profil-accordion editore (zadanie-profil-read-dog-2026-07-25 §2). Column list v
  // .select() nižšie už 'selections' celé ťahá — toto len rozširuje typ o polia, ktoré sú v JSON.
  selections: {
    ownerGender?: string | null;
    dogGender?: string | null;
    dogColour?: string | null;
    dogBloodline?: string | null;
    /** Znamenie majiteľa z malého rámika heroglyfu (`Leo`, `Rooster`) — SNIFFER ho ukazuje v BIO. */
    ownerZodiac?: string | null;
    ownerChineseZodiac?: string | null;
  } | null;
  created_at: string;
  pack_number: number | null;
  /** Pečať krstu. `null` = pes zo Vstupu, ktorý na krst ešte čaká (26. 12. 2026) — taký v zoznamoch appky nie je. */
  heroglyph_sealed_at?: string | null;
  // Pre-rendered heroglyf (rovnaký zdroj, aký zobrazuje PackTree). Kruhová fotka
  // v OH, MY DOG! ho stavia vedľa seba (Matej 2026-07-26: „foto do kruhu +
  // heroglyph"). Fake/unicode aproximácia sa NEKRESLÍ — bez URL sa zobrazí
  // prázdny rám z `assets/heroglyph-frame.svg`.
  heroglyph_png_url?: string | null;
  /** 'deceased' = psí anjel (`MemorialControl`). SVORKA v UPRAVIŤ PROFIL ho ukáže medzi psami ako anjela. */
  life_status?: string | null;
  /** Deň odchodu psa (`MemorialControl`, yyyy-mm-dd) — končí jeho roky v SLUŽOBNÍKOVI. */
  death_date?: string | null;
  /** Krajina psa z heroflow (2. krok) — SNIFFER z nej predvolí krajinu rajónu. */
  country?: string | null;
}

export interface PackUserData {
  devotion: number;
  bones: number;
  avatarUrl: string | null;
  ownerGender: string | null;
  dogs: PackDogFull[];
  loading: boolean;
}

// Shared hook: user metadata (devotion/bones/avatar) + full dog rows.
// Pass userId from PackLayout's session; returns loading=false immediately if null.
export function usePackUser(userId: string | null): PackUserData {
  const [state, setState] = useState<PackUserData>({
    devotion: 100,
    bones: 0,
    avatarUrl: null,
    ownerGender: null,
    dogs: [],
    loading: true,
  });

  useEffect(() => {
    let mounted = true;

    // DEV-ONLY seed: NOAUTH guest has no Supabase dogs, so the editor gallery
    // would be empty. Seed demo dogs so BIO/tags editing is testable locally.
    // Never ships (import.meta.env.DEV). NECOMMITOVAŤ — revert before push.
    //
    // Hekthor NESIE REÁLNU FOTKU (Matej 2026-07-26: „použi moje fotky z profilu
    // hekthor nech vidíme preview") — bez nej je celá galéria prázdne krúžky s
    // iniciálou, čo je presne to, čo na profile vyzeralo pochmúrne. Rex (mock
    // druhý pes bez fotky) ODSTRÁNENÝ 2026-07-29 (Matej: „vymaž rexa a nechaj
    // len hektora") — zostáva len jeden dev seed.
    const DEV_NOAUTH = import.meta.env.DEV && import.meta.env.VITE_PACK_NOAUTH === '1';
    if (DEV_NOAUTH) {
      setState({
        devotion: 100, bones: 0, avatarUrl: '/images/about-matej.png', ownerGender: 'male',
        dogs: [{
          id: 'dev-mock-dog-hekthor',
          dog_name: 'Hekthor',
          cloudinary_main_url: '/images/hektor-grid.webp',
          selections: { ownerGender: 'male', dogGender: 'male', dogColour: 'black', dogBloodline: 'aristocrat' },
          created_at: '2017-06-01T00:00:00.000Z',
          pack_number: 1,
          heroglyph_png_url: '/images/hekthor-heroglyph.webp',
        }],
        loading: false,
      });
      return () => { mounted = false; };
    }

    // Pozor na poradie: seed musí byť PRED touto podmienkou. Bez prihlásenia je
    // `userId` null, takže early return zhasol seed a galéria bola prázdna
    // („No god yet.") aj s VITE_PACK_NOAUTH=1.
    if (!userId) {
      setState(s => ({ ...s, loading: false }));
      return () => { mounted = false; };
    }

    // Kto tu už bol, vidí svojich psov hneď (obálka profilu čakala 3,9 s), obnova ide potichu.
    // Člen bez psa kópiu nemá: prázdny zoznam je pre povrchy odpoveď, ten počká na server.
    const stored = readStoredUser(userId);
    if (stored) setState({ ...stored, loading: false });

    (async () => {
      // `getUser()` (čerstvé user_metadata: devotion, bones, avatar) a zoznam psov idú NARAZ —
      // psy potrebujú len `userId`, ktorý už máme. Do 30. 10. 2026 čakali psy na `getUser()`.
      const dogsP = loadDogs(userId).catch(() => null);
      const { data: { user } } = await getUserShared(); // B2: okno 60 s, zahodí sa pri zmene auth stavu
      if (!mounted || !user) {
        if (mounted) setState(s => ({ ...s, loading: false }));
        return;
      }

      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      const devotion = DEVOTION_TODAY_ON ? Number(meta.devotion) || DEVOTION_START : DEVOTION_START;
      const bones = Number(meta.bones) || 0;
      const avatarUrl = (meta.avatar_url || meta.avatar || null) as string | null;

      // ⚠️ LEN ZAPLATENÍ PSI A V PORADÍ PODĽA ČÍSLA (opravené 2026-09-02).
      //
      // Dovtedy tu nebol filter na `payment_status` a radilo sa podľa `created_at`. Obe
      // veci boli zle a obe bolo VIDNO:
      //
      // · BEZ FILTRA sa do zoznamu dostal nedokončený `draft` — teda pes, za ktorého sa
      //   nezaplatilo. Odmerané na LIVE 2. 9. 2026: **6 ľudí zo 56** malo v profile presne
      //   jedného takého navyše, takže im `/pack/profile` písal „2 dogs" namiesto „1 dog"
      //   a `/pack/dogs` vykreslil kartu psa **bez heroglyfu** — a práve pes bez glyfu
      //   rozbíja rovnicu psieho bloku (meno sa nafúkne cez celý riadok). Filter teda
      //   neodstraňuje len nesprávne číslo, ale aj spúšťač toho rozbitia.
      //   Kánon: „Bez heroglyfu nie si DOGYPŤAN" — draft do svorky ešte nepatrí.
      //
      // · PODĽA `created_at` sa radilo v domnení, že je to to isté ako poradie vstupu do
      //   svorky. **Nie je.** `created_at` je okamih, keď niekto ZAČAL vypĺňať formulár,
      //   kdežto číslo prideľuje až platba (`seal_pack_number`). Kto psa vyplnil skôr, než
      //   zaplatil, sa tým rozíde — a `dogs[0]` (z ktorého sa berie `ownerGender`) mu potom
      //   ukazoval draft. Mapové značky radia podľa `pack_number` už dnes; toto je krok
      //   k tomu, aby appka odpovedala na „koľký si" všade rovnako.
      //
      // Overené na LIVE: všetkých 72 zaplatených psov MÁ číslo (1–72, bez dier) a žiadny
      // draft ani pending ho nemá — po filtri teda v radení nevzniknú NULL hodnoty.
      // ── B3c: ZDROJOM ZOZNAMU SÚ PRÁVA, NIE VLASTNÍCTVO ────────────────────
      // `getAccessibleDogIds()` vráti majiteľovi PRESNE tú istú množinu ako
      // `.eq('user_id', …)` (`my_dog_rights()` má v prvej vetve tú istú
      // podmienku vrátane `paid`), takže dnes sa nemení nič. Pawmatovi sa to
      // otvorí samo v deň, keď sa pustí B3b. Pri `null` (RPC zlyhala) sa
      // vedome vraciame k dnešnému filtru — prázdna appka je horšia než appka
      // bez pawmata.
      const dogRows = await dogsP;

      if (!mounted) return;

      if (!dogRows && stored) { setState(s => ({ ...s, loading: false })); return; }
      const dogs = dogRows ?? [];
      const ownerGender = dogs[0]?.selections?.ownerGender ?? null;
      const next = { devotion, bones, avatarUrl, ownerGender, dogs, loading: false };
      writeStoredUser(userId, next);
      setState(s => (JSON.stringify(s) === JSON.stringify(next) ? s : next));
    })();

    return () => { mounted = false; };
  }, [userId]);

  return state;
}

const USER_STORE = 'pack-user-v1';
function readStoredUser(uid: string): Omit<PackUserData, 'loading'> | null {
  try {
    const st = JSON.parse(localStorage.getItem(USER_STORE) || 'null') as { uid: string; data: Omit<PackUserData, 'loading'> } | null;
    return st?.uid === uid && st.data.dogs?.length ? st.data : null;
  } catch { return null; }
}
function writeStoredUser(uid: string, { loading: _l, ...data }: PackUserData) {
  try {
    if (data.dogs.length) localStorage.setItem(USER_STORE, JSON.stringify({ uid, data }));
    else localStorage.removeItem(USER_STORE);
  } catch { /* plné úložisko: nabudúce zo siete */ }
}

/** Zaplatení psi, ku ktorým má človek prístup (B3c — práva, pri zlyhaní RPC vlastníctvo). */
async function loadDogs(uid: string): Promise<PackDogFull[] | null> {
  return (await loadAll(uid))?.filter((d) => d.heroglyph_sealed_at !== null) ?? null;
}
export const loadUserDogsShared = loadDogs;

// NEPOKRSTENÝ PES V APPKE EŠTE NIE JE (26. 12. 2026). Krstu stačí jeden hotový pes (`lib/krstVyber.ts`), ostatní zo Vstupu
// čakajú bez fotky, narodenia, čísla aj heroglyfu a v zoznamoch by boli prázdny kruh s rozbitým obrázkom. Pripomína ich karta
// na FEEDe. Ten istý dotaz ako zoznam psov, žiadny ďalší. Len vlastní: pawmate cudzích nekrstí.
export async function loadWaitingDogs(uid: string): Promise<PackDogFull[]> {
  return (await loadAll(uid))?.filter((d) => d.heroglyph_sealed_at === null && d.user_id === uid) ?? [];
}

function loadAll(uid: string): Promise<PackDogFull[] | null> {
  // Audit LIVE 23. 11. 2026: domov robil dotaz na `dogs` 2× (tu a v usePackIdentity). Zdieľaný sľub 30 s;
  // usePackIdentity berie ten istý cez `loadUserDogsShared` (iné stĺpce = podmnožina tohto zoznamu).
  return shared(`user-dogs:${uid}`, () => loadDogsRaw(uid), 30_000);
}
async function loadDogsRaw(uid: string): Promise<PackDogFull[] | null> {
  const ids = await getAccessibleDogIds();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let dogsQuery = (supabase as any)
    .from('dogs')
    .select('id, user_id, dog_name, cloudinary_main_url, selections, created_at, pack_number, heroglyph_sealed_at, heroglyph_png_url, owner_name, country, life_status, death_date')
    .in('payment_status', ['paid', 'guest']);
  dogsQuery = ids ? dogsQuery.in('id', ids) : dogsQuery.eq('user_id', uid);
  const { data: dogRows } = await dogsQuery
    .order('pack_number', { ascending: true }) as { data: PackDogFull[] | null };
  return dogRows;
}
