// ZÁPISY DO MAPY — dátová vrstva nad Supabase.
// Migrácia: `vystupy/supabase/migrations/20260820_map_notes.sql`
// Zadanie:  `plany/zadanie-zapisy-do-mapy-2026-08-20.md`
//
// Matej 2026-08-20: „cieľom je aby každý človek vedel písať po mape a dal tak
// vedieť ostatným." Vlna A = parkovisko; typ je stĺpec, takže ďalšie druhy
// značiek nepotrebujú ani novú tabuľku, ani nový súbor.
//
// Vzor prevzatý 1:1 z `trip/tripCommentsData.ts`: zápis NIE JE optimistický —
// insert/vote/delete čaká na odpoveď DB a až potom sa prejaví v UI. Keď RLS
// zápis odmietne (odhlásený, neplatiaci), komponent dostane throw a musí sa
// tváriť, že sa nič neodoslalo. Ticho „uložené" pri parkovisku je horšie než
// chyba — človek by sa spoľahol na informáciu, ktorá nikde nie je.
//
// ⚠️ VÝNIMKA: DEV BEZ PRIHLÁSENIA (`VITE_PACK_NOAUTH=1`) ide do `localStorage`
// (`devMockNotes.ts`), nie do DB. Nie je to zmäkčenie pravidla vyššie — RPC
// `add_map_note` má EXECUTE len pre `authenticated`, takže anon kľúč dostane
// `42501 permission denied` a v sprievodcovi výletu sa to prejaví ako
// „Neuložilo sa, skús to znova". Matej 2026-08-23 tak na telefóne nevedel
// prejsť krokom 2 a vyzeralo to ako pokazené ukladanie, hoci to bola brána.
// Do produkčného buildu sa vetva nedostane (`import.meta.env.DEV`).
//
// Typy tabuliek/RPC nie sú v generovanom `types.ts` (migrácia čaká na aplikáciu)
// — rovnaký dôvod pre `supabase as any` ako v `packMessaging.ts`.
import { trackPack } from '@/lib/packAnalytics';
import { supabase } from '@/integrations/supabase/client';
import { hasSession } from '@/lib/hasSession';
import { readDeviceCopy, writeDeviceCopy } from '@/lib/deviceCopy';
import { DEV_NOAUTH, devAddNote, devLikeNote, devListNotes, devRemoveNote, devVoteNote } from './devMockNotes';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/** Druhy zápisov — hodnoty stĺpca `kind`, teda aj CHECK v migrácii. */
export const NOTE_KINDS = ['parking', 'hazard', 'note', 'water', 'viewpoint', 'unique', 'wildlife', 'ticks', 'viper', 'bear', 'sheepdog', 'noentry', 'ladders', 'algae', 'cablecar', 'poison', 'abuse'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

// ── PALETA: TRI SKUPINY, NIE SEDEM TLAČIDIEL (Matej 2026-08-20) ─────────────
// „dajme len 3, dalšie doplníme neskor (parkovisko, upozornenie -zver, kliešte,
// ine, komentar)". Skupina NIE JE nový stĺpec — je to zoskupenie hodnôt `kind`,
// ktoré človek pri zakladaní vidí ako jednu voľbu:
//
//   PARKOVISKO   → parking
//   UPOZORNENIE  → wildlife (zver) · ticks (kliešte) · hazard (iné)
//   KOMENTÁR     → note
//
// `water` a `viewpoint` v palete NIE SÚ zámerne: pramene a výhľady už na mape
// kreslí OSM vrstva (`components/geo/PoiLayer.tsx`), takže ručné pridávanie by
// vyrábalo druhú sadu tých istých bodov. V číselníku ostávajú kvôli datasetovým
// bodom (`customPoi`) a starším zápisom.
export const NOTE_GROUPS = ['parking', 'warning', 'comment'] as const;
export type NoteGroup = (typeof NOTE_GROUPS)[number];

// ── ROZPAD UPOZORNENIA NA KONKRÉTNE HROZBY (Matej 2026-08-21) ───────────────
// „nebezpečenstvo/upozornenie = ikonka trojuholníka a následne bude rozpad na
// konkrétne hrozby — kliešte / zver / vretenica / medveď / a iné nebezpečenstvo
// bude opäť trojuholník". Poradie je jeho, prvý je predvolený.
//
// 🔴 KAŽDÝ NOVÝ PODTYP = MIGRÁCIA. `kind` je CHECK enum v Postgrese, takže
// pridanie hodnoty len sem znamená, že DB zápis odmietne a človek uvidí chybu
// až pri odosielaní. Vzor: `vystupy/supabase/migrations/20260821_map_notes_kinds.sql`.
// ── ROZŠÍRENIE 22. 8.: +4 HROZBY, ZVYŠOK OSTÁVA POD „INÉ" ───────────────────
// Matej: „pridajme tam ešte ovčiarske psy, zákaz vstupu, rebríky, sinice …
// ostatné necháme na iné a podla toho ak sa bude od ludi nieco opakovat doplníme".
//
// Toto je zámerne NEúplný zoznam. Vlk, diviak, otrávená návnada ani uzávera
// vlastný druh nedostali — kým sa nepreukáže, že ich ľudia naozaj píšu, bol by
// každý z nich len ďalšia prázdna položka vo výbere. „Iné nebezpečenstvo" je
// preto zberná nádoba S ÚČELOM: z jej textov sa číta, čo si vlastný druh zaslúži.
/** Podtypy skupiny. Prvý je predvolený. */
export const GROUP_KINDS: Record<NoteGroup, NoteKind[]> = {
  parking: ['parking'],
  // Otrava (22. 11. 2026, Matej: „chýba v ňom otrava ktorú sme pridali včera“) stojí v rade, ale
  // zápis nejde cez add_map_note — panel ju pošle do hlásenia SOS (danger_report), viď AddMapNotePanel.
  warning: ['ticks', 'wildlife', 'viper', 'bear', 'sheepdog', 'ladders', 'algae', 'noentry', 'poison', 'hazard'],
  // Lanovka je DRUHÝ podtyp TIPU, nie chip aktivity výletu (Matej 2026-10-12: „do chipu, kde
  // sú všetky veci, by bol zbytočný, netýka sa to 95 % výletov… ako je tip, tak by tam bol
  // chip lanovka"). Prvý je predvolený, takže TIP ostáva TIPom.
  // 🔴 Nový podtyp = migrácia CHECKu: `20261025_map_notes_cablecar.sql`.
  // UNIKÁT (Matej 22. 11. 2026: „tip je všeobecný výraz pre hocičo a lanovka je moc konkrétna“; 23. 11.: „diamant bude
  // vyslovene nejaký unikát, nie tip“) = vlastný druh `unique`. `viewpoint` (Pekné miestečko) ostáva pre datasetové
  // body výhľadov a staré zápisy, v ponuke tipu nie je. 🔴 Migrácia CHECKu: `20270108_map_notes_unique.sql`.
  comment: ['note', 'unique', 'cablecar'],
};

/** NAHLÁSIŤ NEBEZPEČENSTVO (20. 11. 2026): otrava a týranie sú upozornenia, ale v palete „+“ NIE SÚ.
 *  Značku zakladá len DB (`danger_report` / `danger_set_review`), `add_map_note` ich odmieta (`danger_via_report`). */
export const DANGER_KINDS = ['poison', 'abuse'] as const satisfies readonly NoteKind[];
export const isDangerKind = (k: string): k is (typeof DANGER_KINDS)[number] => (DANGER_KINDS as readonly string[]).includes(k);

const WARNING_KINDS = new Set<NoteKind>([...GROUP_KINDS.warning, ...DANGER_KINDS]);

/** Do ktorej skupiny druh patrí (aj pre staré zápisy a datasetové body). */
export function groupOf(kind: NoteKind): NoteGroup {
  if (kind === 'parking') return 'parking';
  if (WARNING_KINDS.has(kind)) return 'warning';
  return 'comment';
}

/**
 * Text je povinný len tam, kde bez neho značka nič nehovorí (Matej 2026-08-20:
 * na otázku „povinný text všade, alebo len pri komentári a upozornení?" → „ok").
 * Pri parkovisku ikonka aj tak povie všetko podstatné a povinné pole je len
 * prekážka medzi človekom a zápisom.
 */
// ⚠️ ZMENA 22. 11. 2026 (Matej: „je to mätúce, že treba aj niečo napísať a nedá sa ísť ďalej… nedal by
// som to ako povinnosť“): povinný ostáva len holý TIP, kde bez slov značka nehovorí nič. Hrozba, pekné
// miestečko aj lanovka sú zrozumiteľné z ikonky. DB pravidlo: 20261122_map_note_body_optional.sql.
export const bodyRequired = (kind: NoteKind): boolean => kind === 'note';

// ── POLOMER: PRAVIDLO JE VLASTNOSŤ SKUPINY, NIE NÁLADA FORMULÁRA ────────────
// Matej 2026-08-21: „všetky [hrozby] budú mať polomer nastaviteľný najmenej vždy
// 500 m, kruh bude červený… pridanie parkoviska je zrejmé = iba bod a správa môže
// byť bod alebo okruh." — 22. 8. zúžené na „rebríky budú body ostatné bod/oblasť".
//
// Prečo je 500 m SPODNÁ hranica a nie default: nebezpečenstvo BÝVA rozptýlené.
// Kliešte nekončia na súradnici a medveď sa medzitým pohol — keď teda človek okruh
// zapne, nesmie ho nakresliť menší, než na aký má informáciu. Či ho zapne, mu appka
// od 22. 8. nediktuje (viď `KIND_RADIUS` nižšie).
//
// Parkovisko naopak bod BYŤ MUSÍ: rampa je tam, kde je, a 500 m kruh okolo nej
// nehovorí nič. Komentár je jediný, kde to nevie rozhodnúť pravidlo — „tu je pekný
// výhľad" je bod, „celý tento úsek je rozbahnený" je okruh — preto voľba.
//
// ⚠️ Toto je len POHODLIE. Tvrdé pravidlo drží `add_map_note()` v DB (dorovná
// polomer aj keď príde iný klient) — viď migráciu.
export type RadiusMode = 'none' | 'required' | 'optional';
export interface RadiusRule {
  mode: RadiusMode;
  min: number;
  max: number;
  step: number;
  /** predvolený polomer, keď je okruh zapnutý */
  def: number;
}

// ⚠️ UPOZORNENIE JE VŽDY OKRUH (Matej 2026-08-23: „nebezpečenstvo nedávaj body ale iba okruhy
// — bod je hlúposť"). Tým sa VRACIA pravidlo z 21. 8., ktoré 22. 8. zmäklo na voliteľné.
// Dôvod je ten istý, aký stál za pôvodným znením: nebezpečenstvo je rozptýlené. Kliešte
// nekončia na súradnici, medveď sa medzitým pohol a ovčiarske psy chodia so stádom — bod
// tvrdí presnosť, ktorú o hrozbe nikto nemá.
// ⚠️ DOLNÁ HRANICA 100 m (Matej 24. 8. 2026: „tie okruhy dajme od 100m nie od 500").
// Päťsto metrov bolo najmenšie, čo sa dalo nastaviť, takže „tu pri tom moste je pes na
// vodítko" sa zapísalo ako polkilometrový kruh cez pol dediny. Predvolená hodnota ostáva
// 500 — väčšina hrozieb naozaj je rozptýlená; mení sa len to, kam sa dá posuvník stiahnuť.
// ⚠️ HORNÁ HRANICA 1 km (Matej 25. 8. 2026: „treba zmeniť logiku okruhov! od 100m do 1km").
// Päť kilometrov bol polomer, do ktorého sa zmestí celé pohorie — taký kruh už nehovorí
// „daj si tu pozor", ale „niekde v tomto kraji". Posuvník má odteraz desať zastávok po 100 m,
// takže sa dá trafiť skutočný rozsah hrozby, nie len jej rád veľkosti.
// ⚠️ Staré zápisy s väčším okruhom ostávajú, ako sú — pravidlo platí na to, čo sa dá NASTAVIŤ.
// ⚠️ STROP 500 m A PREDVOLENÝCH 150 m (Matej 28. 8. 2026: „opäť je okruh nezmenený! rozsah
// bude natívne od 100–500 a pri výbere dajme 150 v základe"). Kilometrový okruh v praxi
// prekryl celé údolie aj s trasou pod ním — kruh, ktorý zafarbí polovicu výrezu, prestane
// byť informáciou o mieste. Predvolených 500 m bolo to isté o polovicu menšie: väčšina
// zápisov ostala na ňom, lebo posuvník sa nikomu nechcelo ťahať. Krok je preto 50 m —
// pri rozpätí 400 m je desať zastávok stále dosť jemných na to, aby sa dala trafiť
// skutočná veľkosť hrozby.
export const RADIUS_RULES: Record<NoteGroup, RadiusRule> = {
  parking: { mode: 'none', min: 0, max: 0, step: 0, def: 0 },
  warning: { mode: 'required', min: 100, max: 500, step: 50, def: 150 },
  comment: { mode: 'optional', min: 100, max: 500, step: 50, def: 150 },
};

// ── VÝNIMKY SÚ VLASTNOSŤOU DRUHU, NIE SKUPINY (Matej 2026-08-22) ────────────
// „rebríky budú body ostatné bod/oblasť".
//
// Rebrík je jediná hrozba, ktorá NIE JE rozptýlená: je priskrutkovaný do skaly
// a o 50 m ďalej naozaj nie je. Okruh okolo neho by tvrdil niečo, čo nie je pravda.
//
// ⚠️ 23. 8. sa povinný polomer upozornení VRÁTIL (viď RADIUS_RULES vyššie), takže
// táto výnimka je odteraz JEDINÁ hrozba bez okruhu. Zostáva zámerne — dôvod je
// vlastnosť rebríka, nie nálada pravidla. Keby ju Matej chcel zrušiť, stačí zmazať
// tento záznam; nič iné na nej nevisí.
const KIND_RADIUS: Partial<Record<NoteKind, RadiusRule>> = {
  ladders: { mode: 'none', min: 0, max: 0, step: 0, def: 0 },
};

export const radiusRule = (kind: NoteKind): RadiusRule =>
  KIND_RADIUS[kind] ?? RADIUS_RULES[groupOf(kind)];

/** Polomer, s ktorým sa zakladá nový zápis. `null` = bod, teda predvolene BOD. */
export const defaultRadius = (kind: NoteKind): number | null => {
  const r = radiusRule(kind);
  return r.mode === 'required' ? r.def : null;
};

// ── KLIEŠŤ MÁ DVA STUPNE (Matej 2026-08-22) ────────────────────────────────
// „kliešť oranžový lem a červený pri potvrdenej chorobe = bude tam možnosť
// prepnúť že výskyt, potvrdené ochorenie z klieťa a dropdown."
//
// Toto NIE JE nový druh hrozby, ale SILA toho istého zápisu. Dva druhy kliešťa
// by na mape vyzerali ako dve rôzne zvieratá; jeden zápis s dôkazom navyše
// hovorí presne to, čo sa stalo.
//
// 🔴 Toxoplazmóza do zoznamu NEPATRÍ, hoci padla v zadaní — prenáša sa mačacím
// trusom a surovým mäsom, nie kliešťom. Tu sú len tie, ktoré pes naozaj dostane
// z kliešťa (kliešťová encefalitída je prevažne ľudská, preto tiež nie je).
export const TICK_DISEASES = ['babesiosis', 'anaplasmosis', 'borreliosis', 'ehrlichiosis'] as const;
export type TickDisease = (typeof TICK_DISEASES)[number];

export interface MapNote {
  id: string;
  kind: NoteKind;
  /** len pri `ticks`: potvrdená choroba psa. `null` = hlásený iba výskyt kliešťov. */
  disease: TickDisease | null;
  lat: number;
  lon: number;
  /** null = bod, číslo = oblasť s polomerom v metroch */
  radiusM: number | null;
  body: string;
  /** VÝNIMKA, nie väzba — „patrí sem" pri zápise z otvoreného článku výletu */
  pinnedSlug: string | null;
  /** len pri kind='parking': true = spoplatnené, false = zdarma, null = nevie sa */
  paid: boolean | null;
  /** len pri kind='parking': „vhodné na kemping" (červený karavan cez P); false = len parkovanie. Príznak ide zvlášť (`fetchPlaceFlags`). */
  overnight: boolean;
  /** parkovisko zapísané v sprievodcovi výletu bez „Stojí za zmienku?" = súčasť výletu, bez profilu */
  profileOff: boolean;
  createdAt: string;
  isMine: boolean;
  authorFirst: string | null;
  /** fotka PSA autora (`dogs.cloudinary_main_url`) — pes je tvárou člena všade v /pack */
  authorPhoto: string | null;
  packNumber: number | null;
  validVotes: number;
  staleVotes: number;
  /** môj hlas: true = PLATÍ, false = UŽ NEPLATÍ, null = nehlasoval som */
  myVote: boolean | null;
  /** ⚠️ INÁ OTÁZKA NEŽ HLAS: „pomohlo mi to", nie „ešte to platí" — na `isStale` nemá vplyv */
  likes: number;
  myLike: boolean;
  /** odvodené serverom (2× „už neplatí“ ⇒ true), alebo ručný override Mateja */
  isStale: boolean;
  /** K4: značku za pawtnera položil pawmate — meno zapísané pri čine. */
  actedName?: string | null;
}

interface NoteRow {
  id: string;
  kind: NoteKind;
  disease: TickDisease | null;
  lat: number;
  lon: number;
  radius_m: number | null;
  body: string;
  pinned_slug: string | null;
  paid: boolean | null;
  created_at: string;
  is_mine: boolean;
  author_first: string | null;
  author_photo: string | null;
  pack_number: number | null;
  valid_votes: number;
  stale_votes: number;
  my_vote: boolean | null;
  likes: number | null;
  my_like: boolean | null;
  is_stale: boolean;
  acted_name?: string | null;
}

function fromRow(r: NoteRow): MapNote {
  return {
    id: r.id,
    kind: r.kind,
    // `?? null` NIE JE ozdoba — kým migrácia nie je na LIVE, RPC ten stĺpec
    // nevráti vôbec a značka by čítala `undefined` ako „choroba je".
    disease: r.disease ?? null,
    lat: r.lat,
    lon: r.lon,
    radiusM: r.radius_m,
    body: r.body,
    pinnedSlug: r.pinned_slug,
    paid: r.paid,
    overnight: false,
    profileOff: false,
    createdAt: r.created_at,
    isMine: r.is_mine,
    authorFirst: r.author_first,
    // `?? null` NIE JE ozdoba — kým migrácia lajkov nie je na LIVE, RPC tie stĺpce
    // nevráti vôbec a bublina by čítala `undefined`.
    authorPhoto: r.author_photo ?? null,
    actedName: r.acted_name ?? null,
    packNumber: r.pack_number,
    validVotes: r.valid_votes ?? 0,
    staleVotes: r.stale_votes ?? 0,
    myVote: r.my_vote ?? null,
    likes: r.likes ?? 0,
    myLike: !!r.my_like,
    isStale: !!r.is_stale,
  };
}

/** Výrez mapy v stupňoch (rovnaký tvar ako `ViewBox` v `PackMap.tsx`). */
export interface MapBox { n: number; s: number; e: number; w: number }

/**
 * Načíta zápisy z RPC `list_map_notes`.
 *
 * Bez argumentov = VŠETKY naraz (článok výletu a zoznam výletov: väzba zápisu na výlet je
 * geometrická a počíta sa v prehliadači — `notesForTrail()` v `mapNotesGeo.ts`).
 * `box` = len zápisy vo výreze (mapa; B2, 15. 11. 2026 — migrácia 20261215_list_map_notes_bbox).
 * `onlyMine` = len moje (body za odkazy do levelu nepotrebujú cudzie značky).
 * ⚠️ Na LIVE, kým migrácia nebeží, RPC parametre ignoruje/odmietne — nasadzuj migráciu PRED klientom.
 */
export function fetchMapNotes(box?: MapBox, onlyMine = false): Promise<MapNote[]> {
  const p = fetchMapNotesRaw(box, onlyMine);
  if (!box && !onlyMine) { allRun = { at: Date.now(), p }; p.catch(() => { if (allRun?.p === p) allRun = null; }); }
  return p;
}

/** Posledné načítanie CELEJ vrstvy — `useMyNotePoints` z neho berie moje značky namiesto druhého `list_map_notes`. */
let allRun: { at: number; p: Promise<MapNote[]> } | null = null;
export const recentAllNotes = (maxAgeMs = 30_000): Promise<MapNote[]> | null =>
  allRun && Date.now() - allRun.at < maxAgeMs ? allRun.p : null;
export const forgetAllNotes = (): void => { allRun = null; };

async function fetchMapNotesRaw(box?: MapBox, onlyMine = false): Promise<MapNote[]> {
  if (DEV_NOAUTH) return devListNotes();
  if (!(await hasSession())) return []; // anonym: RPC je len pre členov (hasSession.ts)
  const args = box || onlyMine
    ? {
        ...(box ? { p_min_lat: box.s, p_max_lat: box.n, p_min_lon: box.w, p_max_lon: box.e } : {}),
        ...(onlyMine ? { p_only_mine: true } : {}),
      }
    : undefined;
  const [{ data, error }, flags] = await Promise.all([db.rpc('list_map_notes', args), fetchPlaceFlags()]);
  if (error) throw error;
  const notes = ((data ?? []) as NoteRow[]).map(fromRow).map((n) => {
    const f = flags.get(n.id);
    return f ? { ...n, overnight: f.overnight, profileOff: f.profileOff } : n;
  });
  if (!box && !onlyMine) void writeDeviceCopy(NOTES_COPY, notes);
  return notes;
}

/** Značky z posledného otvorenia: na mape sú hneď, `fetchMapNotes` ich potom obnoví. */
const NOTES_COPY = 'map-notes-v1';
export const writeStoredMapNotes = (notes: MapNote[]) => writeDeviceCopy(NOTES_COPY, notes);
export const readStoredMapNotes = () => readDeviceCopy<MapNote[]>(NOTES_COPY);

// ── PRÍZNAKY MIESTA (kemping, bez profilu) — migrácia `20270110_map_place_profil.sql` ──────────
// `list_map_notes` sa nemení (DEV a LIVE sa v jeho tele rozchádzajú), príznaky vracia malé samostatné RPC
// a pripájajú sa k značkám podľa id. Kým migrácia nie je na LIVE, RPC zlyhá ⇒ prázdna mapa príznakov (žiadny kemping).
type PlaceFlags = Map<string, { overnight: boolean; profileOff: boolean }>;
let flagsCache: { at: number; p: Promise<PlaceFlags> } | null = null;
function fetchPlaceFlags(): Promise<PlaceFlags> {
  if (flagsCache && Date.now() - flagsCache.at < 30_000) return flagsCache.p;
  const p = (async (): Promise<PlaceFlags> => {
    const out: PlaceFlags = new Map();
    try {
      const { data, error } = await db.rpc('list_map_place_flags');
      if (error) return out;
      for (const r of (data ?? []) as { note_id: string; overnight: boolean; profile_off: boolean }[]) {
        out.set(r.note_id, { overnight: !!r.overnight, profileOff: !!r.profile_off });
      }
    } catch { /* bez príznakov mapa žije */ }
    return out;
  })();
  flagsCache = { at: Date.now(), p };
  return p;
}
export const invalidatePlaceFlags = () => { flagsCache = null; };

export interface NewMapNote {
  kind: NoteKind;
  /** len pri `ticks`; `null`/vynechané = iba hlásený výskyt */
  disease?: TickDisease | null;
  lat: number;
  lon: number;
  body: string;
  radiusM?: number | null;
  paid?: boolean | null;
  /** len parkovisko: „Parkovisko vhodné na kemping" (nezaškrtnuté = len parkovanie) */
  overnight?: boolean;
  /** parkovisko zo sprievodcu výletu bez „Stojí za zmienku?" — ostáva súčasťou výletu, bez profilu */
  profileOff?: boolean;
  /** fotky miesta (max 3, Cloudinary) — idú ako postreh zakladateľa a kontroluje ich AINUBIS */
  photos?: string[];
  /** vyplní sa len pri zápise z otvoreného článku výletu */
  pinnedSlug?: string | null;
}

/** Vráti id nového zápisu. Throwne pri RLS odmietnutí aj pri dennom strope. */
export async function addMapNote(n: NewMapNote): Promise<string> {
  if (DEV_NOAUTH) return devAddNote(n);
  const { data, error } = await db.rpc('add_map_note', {
    p_kind: n.kind,
    p_disease: n.disease ?? null,
    p_lat: n.lat,
    p_lon: n.lon,
    p_body: n.body,
    p_radius_m: n.radiusM ?? null,
    p_paid: n.paid ?? null,
    p_pinned_slug: n.pinnedSlug ?? null,
  });
  if (error) throw error;
  const id = data as string;
  // Príznaky a fotka až po vzniku značky. Zlyhanie ich zápisu značku NEZRUŠÍ: bod na mape je hlavná vec.
  if (n.kind === 'parking' && (n.overnight || n.profileOff) || n.profileOff) {
    // Audit 22. 12. 2026 (2. kolo): `{ error }` sa predtým nečítal — voľba „neukazovať na profile"
    // mohla ticho prepadnúť. Jeden opakovaný pokus, potom meranie (značka ostáva).
    const setFlags = () => db.rpc('set_map_place', { p_note: id, p_overnight: !!n.overnight, p_profile_off: !!n.profileOff })
      .then((r: { error: unknown }) => !r.error, () => false);
    if (await setFlags() || await setFlags()) invalidatePlaceFlags();
    else trackPack('pack_note_flags_failed', { kind: n.kind, profileOff: !!n.profileOff });
  }
  if (n.photos?.length) {
    const { rateMapPlace } = await import('./mapPlaceData');
    await rateMapPlace({ noteId: id, paws: null, body: '', photos: n.photos })
      .catch(() => { trackPack('pack_note_photos_failed', { kind: n.kind }); });
  }
  // Meranie: druh značky je to zaujímavé číslo — po flipe povie, či svorka hlási kliešte,
  // vodu alebo voľne pustené psy. Telo zápisu do analytiky NEIDE, je to text od člena.
  trackPack('pack_note_add', { kind: n.kind });
  return id;
}

/** `valid = null` hlas stiahne. Na vlastný zápis hlasovať nejde (DB to odmietne). */
export async function voteMapNote(noteId: string, valid: boolean | null): Promise<void> {
  if (DEV_NOAUTH) { devVoteNote(noteId, valid); return; }
  const { error } = await db.rpc('vote_map_note', { p_note_id: noteId, p_valid: valid });
  if (error) throw error;
}

/**
 * Lajk = „pomohlo mi to". Vedome NIE JE to isté, čo hlas PLATÍ — nemá vplyv na
 * zošednutie zápisu (dôvod je rozpísaný v migrácii `20260821_map_notes_likes.sql`).
 * Na vlastný zápis lajk ide, na rozdiel od hlasu.
 */
export async function likeMapNote(noteId: string, on: boolean): Promise<void> {
  if (DEV_NOAUTH) { devLikeNote(noteId, on); return; }
  const { error } = await db.rpc('like_map_note', { p_note_id: noteId, p_on: on });
  if (error) throw error;
}

export async function deleteMapNote(noteId: string): Promise<void> {
  if (DEV_NOAUTH) { devRemoveNote(noteId); return; }
  const { error } = await db.rpc('delete_map_note', { p_note_id: noteId });
  if (error) throw error;
}
