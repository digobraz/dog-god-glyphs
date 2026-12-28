// Central profile — human (identity/interests) + per-dog attrs (design:
// plany/zadanie-profil-messaging-2026-07-23.md §2.1). MOCK dátová vrstva:
// localStorage kľúč 'dogypt.profile.v1', async-tvarované CRUD API kvôli
// budúcemu drop-in swapu na Supabase (žiadne priame localStorage v
// komponentoch — vždy cez toto API).
import { mirrorToDogId } from '@/lib/dogIdBridge';
import { trackPack } from '@/lib/packAnalytics';
import { useCallback, useEffect, useState } from 'react';

// ── typy (§2.1, presné znenie zo zadania) ──
export type ActivityTag =
  | 'hiking' | 'running' | 'camping' | 'swimming' | 'cycling'
  | 'city_walks' | 'mountains' | 'water' | 'training_meetups' | 'travel';

export type TripVibe = 'chill' | 'adventure' | 'social' | 'training' | 'family';

// ── full profile taxonómie (zadanie-profil-full-2026-07-24 ČASŤ A) ──
export type Gender = 'male' | 'female' | 'other' | 'undisclosed';
export type RelationshipStatus = 'single' | 'taken' | 'complicated' | 'just_dogs';
export type PersonType = 'sporty' | 'active' | 'homebody';
export type Smoking = 'non_smoker' | 'socially' | 'smoker' | 'vaper';
export type Diet = 'omnivore' | 'vegetarian' | 'vegan' | 'healthy' | 'gourmet';
export type Intent = 'trip_buddies' | 'roadtrip' | 'camping' | 'dog_playdates' | 'friendship' | 'dating' | 'community';
// `camping` pribudol 25. 9. 2026 (Matej pri kontrole SNIFFERu: „stanovanie/prespávačky").
// `roadtrip` pribudol 24. 9. 2026 s BUDDY (zadanie-assnif §3.2, nákres úrovní 5b). Zámery
// Matej ešte upraví (§9 bod 4) — BUDDY ich preto číta odtiaľto, nie natvrdo.
// ZRUŠENÉ 2026-07-26: `Alcohol` + `ALCOHOL_OPTIONS` + pole `alcohol` (Matej:
// „dropdowny alkohol nedavame") a `HobbyTag` + `HOBBY_OPTIONS` + pole `hobbies`
// (mŕtvy kód — 13 tagov sa nerenderovalo nikde, jediný výskyt bol `hobbies: []`
// v mock generátore; nahradil ich PERSONALITY_OPTIONS, s ktorým sa prekrývali
// v music/art/movies/coffee).

// ── „koncentrát osobnosti" (zadanie-profil-koncentrat-2026-07-24) — jeden
// pool, max 10 vybraných, zoskupené jemnými pod-labelmi (Vibe/Active/
// Creative/Taste/Dogs) ale zdieľajú jeden limit. Nahrádza (v renderi, nie v
// type — back-compat) staré interests/vibes/hobbies/personType. ──
export type PersonalityGroup = 'vibe' | 'active' | 'creative' | 'taste' | 'dog';
export type PersonalityTag =
  | 'chill' | 'adventurous' | 'social' | 'homebody' | 'family' | 'open_minded'
  | 'hiking' | 'camping' | 'sport' | 'travel'
  | 'art' | 'music' | 'books' | 'movies'
  | 'food' | 'coffee' | 'tea'
  | 'dog_training' | 'dog_rescue' | 'work_with_dog';

export type Smoke = 'yes' | 'no';
export type Work = 'business' | 'employee' | 'free' | 'study';
export const MAX_PERSONALITY = 10;

// Visibility model — jadro rozšíriteľnosti. trip = vidno aj na výlete (buddy-listu),
// profile = len na plnom profile, private = len ja. Override žije v human.visibility,
// default v DEFAULT_VISIBILITY (nižšie) — getTier() spája oboje.
//
// D3 (Matej 2026-07-25): trip-tier polia vidí KTORÝKOĽVEK člen packu, žiadny
// výpočet spoločného výletu sa nerobí → 'trip' a 'profile' sú prakticky to isté
// a reálne rozhodnutie je len „vidí to pack" vs. 'private'. Tiery ostávajú v type
// kvôli budúcemu sprísneniu; UI ich neponúka, prepína sa len na/z 'private'.
export type VisTier = 'trip' | 'profile' | 'private';
export type ProfileFieldKey =
  | 'gender' | 'age' | 'relationship' | 'languages'
  | 'dogVoiceBio' | 'bio'
  | 'interests' | 'vibes'
  // `smoke` (Yes/No), NIE `smoking` (4 hodnoty). Opravené 2026-07-26: UI ukladá do
  // `smoke`, ale tier 'trip' sedel na nepoužívanom `smoking` → fajčenie, ktoré je
  // LOCKED ako trip-viditeľné, fakticky žiadny tier nemalo a nedalo sa skryť.
  | 'personType' | 'smoke' | 'diet'
  | 'intents'
  | 'region';

export interface HumanProfile {
  /** NOVÝ ONBOARDING (10. 12. 2026): čo pre mňa pes znamená — roommate|family|soulmate (11. 12.; best_friend/partner zo starších kôl len v starých záznamoch). */
  dogBond?: string;
  /** NOVÝ ONBOARDING (11. 12.): čo ma zaujíma (najviac 3) — trips|local|health|sos|nutrition|training|meet|help|manage|fun. Ladí poradie v appke a maily. */
  needs?: string[];
  /** NOVÝ ONBOARDING (10. 12.): aký som psíčkar. Od 11. 12. sa v /join nezbiera (presun do heroflowu/wizardu), ostáva pre staré záznamy. */
  dogKinds?: string[];
  /** NOVÝ ONBOARDING (11. 12.): psi z kroku „Tvoji psi", ktorých človek v /join nezapísal — appka ich pripomenie. */
  dogsPending?: { alive: number; angels: number };
  /** Karta „Ešte bez krstu“ na FEEDe schovaná krížikom (26. 12. 2026). */
  krstHidden?: boolean;
  /** NOVÝ ONBOARDING: roky so psami, ako ich človek zadal. SLUŽOBNÍK = vyššie z tohto a z „Spolu od“. */
  yearsWithDogs?: number;
  interests: ActivityTag[];
  vibes: TripVibe[];
  region?: string;          // SK kraj / mesto (voľný výber z existujúcej SK_GEO)
  /** Poloha mesta (~1 km, `lib/homeGeo.ts`) — upozornenia „v okolí“ mailom pre ľudí bez appky (13. 12. 2026). */
  home_lat?: number;
  home_lng?: number;
  languages: string[];      // ['SK','EN']
  bio?: string;             // „About me" — ≤150 slov (word-count, nie znaky)
  lookingFor?: string;      // legacy — 1 veta „s kým/čím chodím na výlety", nahradené `intents`
  gender?: Gender;
  age?: number;
  nickname?: string;        // voliteľná prezývka (zadanie-profil-blok1-rework-2026-07-24)
  /** Meno SVORKY — domácnosti, čo stojí v ráme na `/pack` (F0b, 12. 9. 2026).
   *  Prázdne = krstné meno majiteľa. Žiadna migrácia: svorka 1. typu JE ten človek,
   *  takže meno patrí k nemu a nie do vlastnej tabuľky. */
  packName?: string;
  /** Vlastné PORADIE PSOV (id psov) — domov, `/pack/dogs`, KRONIKA (13. 10. 2026, Danka #42).
   *  Prázdne = psie číslo vzostupne. Pes, ktorý v zozname nie je (nový), ide na koniec.
   *  Číta a zapisuje `lib/dogOrder.ts`, nikde inde. */
  dogOrder?: string[];
  displayAs?: 'name' | 'nickname' | 'packName'; // ktorá verzia sa ukazuje navonok, default 'name'
  nationality?: string;     // country code z NATIONALITY_OPTIONS, default 'SK' (nezapisuje sa kým user nevyberie)
  relationship?: RelationshipStatus;
  dogVoiceBio?: string;      // „What my dog says about me" — ≤150 slov, HERO (zobrazuje sa prvý)
  personType?: PersonType;
  smoking?: Smoking;         // legacy 4-hodnotové fajčenie — nerenderuje sa, drží staré dáta
  diet?: Diet;
  intents: Intent[];         // default []
  personality: PersonalityTag[]; // koncentrát osobnosti — max MAX_PERSONALITY, default []
  customPersonality?: string;    // PRVÁ vlastná pilulka (counts toward MAX_PERSONALITY) — SNIFFER číta len túto
  /** ĎALŠIE vlastné pilulky (23. 10. 2026, Matej: „daj viac možností nie len jednu pridania vlastného").
   *  Prvá ostáva v `customPersonality`, aby SNIFFER a staré profily fungovali bez zmeny. Číta `customPills()`. */
  customExtra?: string[];
  smoke?: Smoke;             // Yes/No — nahrádza `smoking` v renderi (pole ostáva pre back-compat)
  work?: Work;
  /** Fotka ČLOVEKA A PSA spolu — podmienka BUDDY (zadanie-assnif §3.1, nákres 0c).
   *  Nie avatar: avatar je len človek. Cloudinary URL. */
  buddyPhoto?: string;
  /** TITULKA profilu JA (23. 10. 2026) — nastavuje sa v UPRAVIŤ PROFIL. Prázdne = `buddyPhoto`,
   *  inak fotka prvého psa. Vlastné pole, aby zmena titulky neprepísala fotku pre SNIFFER. */
  coverPhoto?: string;
  /** Zvislá poloha titulky v % (0 = horný okraj fotky, 100 = spodný), ťahá sa prstom v UPRAVIŤ
   *  PROFIL (23. 10. 2026). Prázdne = 35 (`COVER_Y_DEFAULT` v `meHead.tsx`). */
  coverY?: number;
  /** ALBUM TITULIEK (23. 10. 2026, Matej: *„človek si tam pridá 20 fotiek a každý deň sa mu bude
   *  meniť... alebo nemusí — vyberie si"*). Poradie = poradie pridania. Čítaj cez `coverOfDay()`. */
  coverAlbum?: string[];
  /** true = titulka sa strieda po dni z `coverAlbum`; false/prázdne = stojí `coverPhoto`. */
  coverRotate?: boolean;
  /** ROLA pri fotke v svorke (23. 10. 2026) — čo v DOGYPTe robím. Prázdne = 'pawtner'. */
  role?: ProfileRole;
  /** ROLY — najviac DVE (Matej 23. 10. 2026: „druhy osôb, možnosť vybrať dve"). `role` nesie prvú
   *  kvôli starším čítačom. Prázdne = [role] alebo ['pawtner']; čítaj cez `profileRoles()`. */
  roles?: ProfileRole[];
  /** PAWMATI ukázaní na mojom profile vedľa mojej fotky (user_id). Rozhoduje majiteľ v MOJEJ SVORKE,
   *  server ich vydá len kým naozaj stoja pri mojom psovi (`get_profile_mates`, 26. 10. 2026). */
  showMates?: string[];
  /** Všetky fotky SNIFFER karty v poradí (Váš profil, 25. 9. 2026). `buddyPhoto` ostáva
   *  tá JEDNA, na ktorej ste spolu — z nich je a brána ju chce. Prázdne = len `buddyPhoto`. */
  buddyPhotos?: string[];
  /** MÔJ RAJÓN — kde chodím často: Západ / Stred / Východ podľa krajov (SNIFFER, 25. 9. 2026).
   *  Údaj o človeku, nie nastavenie zobrazenia — preto tu a nie v `assnif_settings`. */
  areas?: Array<'W' | 'C' | 'E'>;
  /** PASSPORT — kam sa chystám (SNIFFER HĽADAŤ, 25. 9. 2026). `country` = ISO2 malými. */
  heading?: { country: string; when: 'now' | 'week' | 'summer' | 'date'; date?: string; note?: string };
  /** PIN — kde bývam/chodím (SNIFFER kolo 2, 25. 9. 2026: „vybrať obrys krajiny, a umiestniť pin").
   *  Ukladá sa ZAOKRÚHLENÝ na 2 desatinné miesta (~1 km). 🔴 Von nejde nikdy — server z neho
   *  ráta len `distance_km` voči divákovi (`sniffer_km`, 20260929_sniffer_kolo2.sql). */
  pin?: { country: string; lat: number; lng: number };
  /** PÚTNIK level, ako ho vidí hlavička mapy — zapisuje `usePublishPilgrimLevel`, aby ho
   *  videli ostatní (Matej 25. 9.: „level putnika musi vidieť každý každému"). Druhá
   *  definícia levelu na serveri NEVZNIKÁ. */
  pilgrim?: { level: number; at: string };
  /** UČEŇ (6. 11. 2026) — NAJVYŠŠÍ dosiahnutý level štúdia vo VAULTe + postup k ďalšiemu (%). Zapisuje
   *  `useLearner` len NAHOR (level nikdy neklesá); číta ho môj profil ako dno a cudzí profil + SNIFFER ako odznak. */
  learner?: { level: number; pct: number; at: string };
  /** ČÍSLA PROFILU pre ostatných (25. 10. 2026, Matej: *„cudzí profil by mal mať to isté viditeľné — obidva
   *  ranky aj 5 stĺpcov … veď tak to má Instagram"*). Zapisuje ich majiteľova appka pri otvorení profilu
   *  (`usePublishProfileStats`) — tá istá cesta ako `pilgrim`, žiadna druhá definícia na serveri.
   *  ⚠️ Kým človek profil neotvorí, ostatní vidia posledné zverejnené čísla (alebo nič). */
  stats?: { km: number; pilgrimPct: number; brought: number; study: number; servantYears: number | null;
    /** PÚTNIK do panela na cudzom profile (Matej 25. 10.: *„iba pútnik — level, body, výlety, km a krajiny“*). */
    points?: number; trips?: number; countries?: number; at: string };
  /** Orientácia — osobitná kategória údajov (GDPR čl. 9). Nepovinná; von ide LEN keď
   *  `orientationPublic` je true (predvolene skrytá). */
  orientation?: Orientation;
  orientationPublic?: boolean;
  /** KOHO HĽADÁME v SNIFFERi (kolo 3, Matej 25. 9.: „parťáka / pár, svorku / skupinu").
   *  Údaj o človeku (čo hľadá), preto v `human`, nie v `assnif_settings`. */
  seekKinds?: SeekKind[];
  visibility: Partial<Record<ProfileFieldKey, VisTier>>; // override defaultov, default {}
}

export type TrainingLevel = 'puppy' | 'basics' | 'advanced' | 'off_leash_ready';
export type SocializationLevel = 'shy' | 'selective' | 'friendly' | 'social_butterfly';
export type EnergyLevel = 'calm' | 'moderate' | 'high' | 'tireless';

// Dog BIO + tags — read-profil / accordion editor (zadanie-profil-read-dog-2026-07-25 §1).
// Closed-vocab chip taxonómie, i18n label key = `pack.dogTag.<value>`.
//
// POVAHA (zadanie-psia-karta-2026-07-25) — rozšírené zo 7 na 19, orezané na 17
// 2026-07-26 (Matej: „povaha psa má zbytočne vela pils, niektoré sa opakujú").
// Zlúčené polia „povaha" + „správanie" z Matejových zápiskov: boli to dve mená
// pre to isté, druhé navyše nieslo dôsledok (dominantný → s dominantným možný
// problém), ktorý teraz žije v `card.triggers` (čo reakciu spúšťa), nie v povahe.
// Vyhodené duplicity:
//  • 'easygoing' (Nekonfliktný) — takmer synonymum 'tolerant' (Tolerantný).
//  • 'ignoring' (Iných psov nerieši) — duplikuje semafor „With other dogs"
//    (`DOG_COMPAT_ROWS`, S KÝM VYCHÁDZA), ktorý tú istú otázku už kladie ako
//    green/amber/red, nie ako voľný tag.
//  • 'social' (Spoločenský) — 2026-07-29 (Matej): rovnaký dôvod ako vyššie,
//    prekrýva sa s 'friendly' (Priateľský) a je opak 'loner' (Samotár).
//    i18n kľúč `pack.dogTag.social` ostáva (mŕtvy, rovnaký precedens ako
//    easygoing/ignoring) — nie je referencovaný odtiaľto.
export const DOG_TEMPERAMENT_TAGS = [
  'playful', 'friendly', 'calm', 'shy', 'alert', 'loner',
  'tolerant', 'dominant', 'submissive',
  'curious', 'gentle', 'goofy', 'stubborn', 'cuddly', 'vocal', 'protective',
] as const;
export type DogTemperamentTag = typeof DOG_TEMPERAMENT_TAGS[number];

// DEPRECATED v UI — obsah pohltili štruktúrované polia DogCard (range/pace/
// compat/joys). Typ + uložené dáta ostávajú kvôli back-compat starých recordov.
export const DOG_TRAIL_TAGS = [
  'dogs_ok', 'kids_ok', 'loves_water', 'long_distance', 'slow_pace', 'off_leash', 'hunts',
] as const;
export type DogTrailTag = typeof DOG_TRAIL_TAGS[number];

// ── PSIA KARTA (zadanie-psia-karta-2026-07-25) ────────────────────────────────
// Tri vrstvy: 1 ZÁKLAD (identita) · 2 AKO FUNGUJE + S KÝM (buddy matching) ·
// 3 VET (owner-only, aditívny pohľad — NIE samostatný profil; ťahá 1+2 a
// pridáva anamnézu). Semafor sa používa VÝHRADNE na kompatibilitu a riziko —
// neutrálne vlastnosti (energia, veľkosť) sú škály, nie semafor.
export type TrafficLight = 'green' | 'amber' | 'red';

export type DogFitness = 'full' | 'normal' | 'take_it_easy';
export type DogRange = 'r5' | 'r15' | 'r30' | 'all_day';
export type DogAlone = 'fine' | 'a_while' | 'cannot';
export type DogNeutered = 'yes' | 'no';
export type DogOrigin = 'breeder' | 'shelter' | 'street' | 'bad_conditions' | 'loving_family' | 'other';
export type DogFeeding = 'kibble' | 'wet' | 'barf' | 'cooked';

// Semafor — orezaný na JEDEN riadok (Matej 2026-07-25 2. kolo: „nechajme len ako
// vychádza so psami semafor a potom čo nemá rád"). Všetky ostatné cieľové skupiny
// (samci/feny/malé/veľké/šteniatka/deti/cudzí/mačky) sa presunuli do otvorenej
// otázky `dislikedTypes` ako návrhové pills — pýtať sa 11× na semafor bolo veľa,
// a v praxi človek vymenuje len to, čo pes NEZNÁŠA.
export const DOG_COMPAT_KEYS = ['dogs_overall'] as const;
export type DogCompatKey = typeof DOG_COMPAT_KEYS[number];

export interface DogCard {
  // ── VRSTVA 1 — ZÁKLAD ──
  sizeClass?: 'S' | 'M' | 'L' | 'XL';
  neutered?: DogNeutered;
  heatLast?: string;            // ISO — len nekastrovaná fena; ruší skupinový výlet
  origin?: DogOrigin;
  originSince?: string;         // ISO — odkedy ho máš

  // ── VRSTVA 2a — AKO FUNGUJE ──
  fitness?: DogFitness;         // koľko MÔŽE (verejné — buddy inak naplánuje 25 km)
  range?: DogRange;
  obedience?: TrafficLight;     // dropdown (Matej 3. kolo: nie semafor)
  recall?: TrafficLight;        // samostatne — najdôležitejšia jedna vec pri off-leash
  alone?: DogAlone;             // sám na ubytovaní — rozhoduje o prespaní na tripe
  feeding?: DogFeeding[];       // Matej: do vrstvy 2, nie do vet

  // ── VRSTVA 2b — S KÝM (semafor, 1 riadok) ──
  compat: Partial<Record<DogCompatKey, TrafficLight>>;

  // ── VRSTVA 2c — otvorené otázky (voľný text + návrhové pills) ──
  // Hodnota je BUĎ kľúč z príslušného *_SUGGESTIONS (→ i18n label), ALEBO
  // vlastný text používateľa. Render rozlišuje členstvom v zozname návrhov.
  dislikedTypes: string[];      // „čo nemá rád" — typy psov + skupiny presunuté zo semaforu
  triggers: string[];           // nahrádza pole „agresivita" (self-report bias + stigma)
  fears: string[];
  joys: string[];
  quirks: string[];             // flavour, nefiltruje sa — bezpečnostné veci sú vyššie
}

export function emptyDogCard(): DogCard {
  return { compat: {}, dislikedTypes: [], triggers: [], fears: [], joys: [], quirks: [] };
}

export interface DogProfileAttrs {
  dogId: string;
  // LOCKED 2026-08-03 (Matej: „nesmie sa nič dogenerovať!") — polia sú VOLITEĽNÉ, lebo
  // „majiteľ zatiaľ nevyplnil" je legitímny stav a appka ho nesmie ničím zaplátať.
  // Predtým tu sedel deriveDefaultDogAttrs(): z id psa vyrobil trénovanosť/energiu/
  // temperament a vykreslil ich bez akéhokoľvek rozdielu oproti vyplneným údajom —
  // teda tvrdil o REÁLNOM psovi vymyslené veci. Nevyplnené sa teraz proste nezobrazí.
  training?: TrainingLevel;
  socialization?: SocializationLevel;
  energy?: EnergyLevel;         // koľko CHCE — párové s card.fitness (koľko môže)
  temperament: string[];        // chips: 'playful','protective','curious','gentle','independent','vocal'…
  sizeClass?: 'S' | 'M' | 'L' | 'XL'; // ak nie je v dogs row
  goodWith: Array<'dogs' | 'kids' | 'cats' | 'strangers'>;
  offLeashReliable?: boolean;
  bio: string;                  // voľný text, ≤200 znakov (trim + orez) — public (tier 'profile')
  tags: {
    temperament: DogTemperamentTag[]; // Povaha
    trail: DogTrailTag[];             // DEPRECATED v UI — viď DOG_TRAIL_TAGS
  };
  card: DogCard;
}

export interface CentralProfile {
  human: HumanProfile;
  dogs: Record<string, DogProfileAttrs>; // keyed by dog id
  updatedAt: string;
}

// ── taxonómie (EN labely — web texty = EN; icon = brand hand-drawn názov z
// public/icons/pack/, NIE lucide; ak žiadna ikonka nesedí, necháva sa bez) ──
export interface TaxonomyOption<T extends string = string> {
  value: T;
  labelEN: string;
  icon?: string;
  emoji?: string; // font-native emoji prefix (zadanie-profil-kompakt-emoji-2026-07-24) — replaces <BrandIcon> in ProfilePill
  abbr?: string; // short code (e.g. 3-letter nationality) for compact pill display (zadanie-profil-shrink-2026-07-24)
  group?: PersonalityGroup; // sub-label grouping for the personality concentrate (zadanie-profil-koncentrat-2026-07-24)
}

export const ACTIVITY_OPTIONS: TaxonomyOption<ActivityTag>[] = [
  { value: 'hiking', labelEN: 'Hiking', icon: 'walk', emoji: '🥾' },
  { value: 'running', labelEN: 'Running', emoji: '🏃' },
  { value: 'camping', labelEN: 'Camping', icon: 'forest', emoji: '🏕️' },
  { value: 'swimming', labelEN: 'Swimming', icon: 'water', emoji: '🏊' },
  { value: 'cycling', labelEN: 'Cycling', icon: 'cycle', emoji: '🚴' },
  { value: 'city_walks', labelEN: 'City walks', emoji: '🏙️' },
  { value: 'mountains', labelEN: 'Mountains', icon: 'sun', emoji: '⛰️' },
  { value: 'water', labelEN: 'Water activities', icon: 'water', emoji: '🌊' },
  { value: 'training_meetups', labelEN: 'Training meetups', icon: 'graduate', emoji: '🎓' },
  { value: 'travel', labelEN: 'Travel', icon: 'globe', emoji: '✈️' },
];

export const VIBE_OPTIONS: TaxonomyOption<TripVibe>[] = [
  { value: 'chill', labelEN: 'Chill', icon: 'yinyang', emoji: '😌' },
  { value: 'adventure', labelEN: 'Adventure', icon: 'bow', emoji: '🧭' },
  { value: 'social', labelEN: 'Social', icon: 'people', emoji: '🎉' },
  { value: 'training', labelEN: 'Training', icon: 'graduate', emoji: '🎯' },
  { value: 'family', labelEN: 'Family', icon: 'house-heart', emoji: '👨‍👩‍👧' },
];

export const TRAINING_OPTIONS: TaxonomyOption<TrainingLevel>[] = [
  { value: 'puppy', labelEN: 'Puppy', icon: 'paw' },
  { value: 'basics', labelEN: 'Basics', icon: 'clipboard' },
  { value: 'advanced', labelEN: 'Advanced', icon: 'badge' },
  { value: 'off_leash_ready', labelEN: 'Off-leash ready', icon: 'star' },
];

export const SOCIALIZATION_OPTIONS: TaxonomyOption<SocializationLevel>[] = [
  { value: 'shy', labelEN: 'Shy' },
  { value: 'selective', labelEN: 'Selective', icon: 'sliders' },
  { value: 'friendly', labelEN: 'Friendly', icon: 'heart' },
  { value: 'social_butterfly', labelEN: 'Social butterfly', icon: 'people' },
];

export const ENERGY_OPTIONS: TaxonomyOption<EnergyLevel>[] = [
  { value: 'calm', labelEN: 'Calm', icon: 'yinyang' },
  { value: 'moderate', labelEN: 'Moderate', icon: 'bars' },
  { value: 'high', labelEN: 'High', icon: 'bone' },
  { value: 'tireless', labelEN: 'Tireless', icon: 'trophy' },
];

export const TEMPERAMENT_OPTIONS: TaxonomyOption[] = [
  { value: 'playful', labelEN: 'Playful', icon: 'bone' },
  { value: 'protective', labelEN: 'Protective', icon: 'badge' },
  { value: 'curious', labelEN: 'Curious', icon: 'nose' },
  { value: 'gentle', labelEN: 'Gentle', icon: 'heart' },
  { value: 'independent', labelEN: 'Independent', icon: 'paw' },
  { value: 'vocal', labelEN: 'Vocal', icon: 'chat' },
];

export const GOOD_WITH_OPTIONS: TaxonomyOption<'dogs' | 'kids' | 'cats' | 'strangers'>[] = [
  { value: 'dogs', labelEN: 'Dogs', icon: 'paw' },
  { value: 'kids', labelEN: 'Kids', icon: 'house-heart' },
  { value: 'cats', labelEN: 'Cats' },
  { value: 'strangers', labelEN: 'Strangers', icon: 'people' },
];

// ── full profile taxonómie — icon = len keď sedí sémanticky, inak necháva sa bez ──
export const GENDER_OPTIONS: TaxonomyOption<Gender>[] = [
  { value: 'male', labelEN: 'Male' },
  { value: 'female', labelEN: 'Female' },
  { value: 'other', labelEN: 'Other' },
  { value: 'undisclosed', labelEN: 'Prefer not to say' },
];

// Trimmed to single/taken only (zadanie-profil-blok1-rework-2026-07-24 — was
// 4 options incl. 'complicated'/'just_dogs', now rendered as 2 pills in BLOK 1's
// one-row pill layout). RelationshipStatus type keeps the wider union so any
// legacy-saved value still type-checks; the UI simply no longer offers them.
export const RELATIONSHIP_OPTIONS: TaxonomyOption<RelationshipStatus>[] = [
  { value: 'single', labelEN: 'Single', emoji: '💚' },
  { value: 'taken', labelEN: 'Taken', emoji: '❤️' },
];

// ── nationality (zadanie-profil-blok1-rework-2026-07-24) — ~20 najčastejších
// + 'other' catch-all, flag emoji per option, default 'SK' handled at the call
// site (select shows SK until the user actually picks something). ──
export const NATIONALITY_OPTIONS: TaxonomyOption<string>[] = [
  { value: 'SK', labelEN: 'Slovakia', emoji: '🇸🇰', abbr: 'SVK' },
  { value: 'CZ', labelEN: 'Czechia', emoji: '🇨🇿', abbr: 'CZE' },
  { value: 'PL', labelEN: 'Poland', emoji: '🇵🇱', abbr: 'POL' },
  { value: 'HU', labelEN: 'Hungary', emoji: '🇭🇺', abbr: 'HUN' },
  { value: 'AT', labelEN: 'Austria', emoji: '🇦🇹', abbr: 'AUT' },
  { value: 'DE', labelEN: 'Germany', emoji: '🇩🇪', abbr: 'DEU' },
  { value: 'UK', labelEN: 'United Kingdom', emoji: '🇬🇧', abbr: 'GBR' },
  { value: 'IE', labelEN: 'Ireland', emoji: '🇮🇪', abbr: 'IRL' },
  { value: 'US', labelEN: 'United States', emoji: '🇺🇸', abbr: 'USA' },
  { value: 'FR', labelEN: 'France', emoji: '🇫🇷', abbr: 'FRA' },
  { value: 'IT', labelEN: 'Italy', emoji: '🇮🇹', abbr: 'ITA' },
  { value: 'ES', labelEN: 'Spain', emoji: '🇪🇸', abbr: 'ESP' },
  { value: 'NL', labelEN: 'Netherlands', emoji: '🇳🇱', abbr: 'NLD' },
  { value: 'CH', labelEN: 'Switzerland', emoji: '🇨🇭', abbr: 'CHE' },
  { value: 'UA', labelEN: 'Ukraine', emoji: '🇺🇦', abbr: 'UKR' },
  { value: 'RO', labelEN: 'Romania', emoji: '🇷🇴', abbr: 'ROU' },
  { value: 'HR', labelEN: 'Croatia', emoji: '🇭🇷', abbr: 'HRV' },
  { value: 'SI', labelEN: 'Slovenia', emoji: '🇸🇮', abbr: 'SVN' },
  { value: 'PT', labelEN: 'Portugal', emoji: '🇵🇹', abbr: 'PRT' },
  { value: 'OTHER', labelEN: 'Other', emoji: '🏳️', abbr: 'OTH' },
];

export const PERSON_TYPE_OPTIONS: TaxonomyOption<PersonType>[] = [
  { value: 'sporty', labelEN: 'Sporty', icon: 'trophy', emoji: '🏅' },
  { value: 'active', labelEN: 'Active', icon: 'walk', emoji: '🚶' },
  { value: 'homebody', labelEN: 'Homebody', icon: 'house-heart', emoji: '🛋️' },
];

export const SMOKING_OPTIONS: TaxonomyOption<Smoking>[] = [
  { value: 'non_smoker', labelEN: 'Non-smoker', emoji: '🚭' },
  { value: 'socially', labelEN: 'Socially', emoji: '🚬' },
  { value: 'smoker', labelEN: 'Smoker', emoji: '🚬' },
  { value: 'vaper', labelEN: 'Vaper', emoji: '💨' },
];

export const DIET_OPTIONS: TaxonomyOption<Diet>[] = [
  { value: 'omnivore', labelEN: 'All eater', emoji: '🍖' },
  { value: 'vegetarian', labelEN: 'Vegetarian', emoji: '🥗' },
  { value: 'vegan', labelEN: 'Vegan', emoji: '🌱' },
  { value: 'healthy', labelEN: 'Healthy', emoji: '🍳' },
  { value: 'gourmet', labelEN: 'Gourmet', emoji: '🍽️' },
];

// Personality concentrate — 20 tags, 5 groups (zadanie-profil-koncentrat-2026-07-24
// ČASŤ A). Emoji exact per spec. `group` drives the pod-label rendering in
// PackProfile.tsx; all 20 share ONE max-10 selection limit.
export const PERSONALITY_OPTIONS: TaxonomyOption<PersonalityTag>[] = [
  { value: 'chill', labelEN: 'Chill', emoji: '😌', group: 'vibe' },
  { value: 'adventurous', labelEN: 'Adventurous', emoji: '🧭', group: 'vibe' },
  { value: 'social', labelEN: 'Social', emoji: '🎉', group: 'vibe' },
  { value: 'homebody', labelEN: 'Homebody', emoji: '🛋️', group: 'vibe' },
  { value: 'family', labelEN: 'Family', emoji: '👨‍👩‍👧', group: 'vibe' },
  { value: 'open_minded', labelEN: 'Open-minded', emoji: '🕊️', group: 'vibe' },
  { value: 'hiking', labelEN: 'Hiking', emoji: '🥾', group: 'active' },
  { value: 'camping', labelEN: 'Camping', emoji: '🏕️', group: 'active' },
  { value: 'sport', labelEN: 'Sport', emoji: '🏅', group: 'active' },
  { value: 'travel', labelEN: 'Travel', emoji: '✈️', group: 'active' },
  { value: 'art', labelEN: 'Art', emoji: '🎨', group: 'creative' },
  { value: 'music', labelEN: 'Music', emoji: '🎵', group: 'creative' },
  { value: 'books', labelEN: 'Books', emoji: '📚', group: 'creative' },
  { value: 'movies', labelEN: 'Movies', emoji: '🎬', group: 'creative' },
  { value: 'food', labelEN: 'Food', emoji: '🍽️', group: 'taste' },
  { value: 'coffee', labelEN: 'Coffee', emoji: '☕', group: 'taste' },
  { value: 'tea', labelEN: 'Tea', emoji: '🍵', group: 'taste' },
  { value: 'dog_training', labelEN: 'Dog training', emoji: '🐾', group: 'dog' },
  { value: 'dog_rescue', labelEN: 'Dog rescue', emoji: '🐕', group: 'dog' },
  { value: 'work_with_dog', labelEN: 'Work with dog', emoji: '🐕‍🦺', group: 'dog' },
];

export const PERSONALITY_GROUPS: { group: PersonalityGroup; label: string }[] = [
  { group: 'vibe', label: 'Vibe' },
  { group: 'active', label: 'Active' },
  { group: 'creative', label: 'Creative' },
  { group: 'taste', label: 'Taste' },
  { group: 'dog', label: 'Dogs' },
];

export type SeekKind = 'buddy' | 'pair' | 'pack' | 'group';
export const SEEK_KIND_OPTIONS: TaxonomyOption<SeekKind>[] = [
  { value: 'buddy', labelEN: 'A buddy', emoji: '🧑' },
  { value: 'pair', labelEN: 'A couple', emoji: '👫' },
  { value: 'pack', labelEN: 'A pack', emoji: '🐾' },
  { value: 'group', labelEN: 'A group', emoji: '👥' },
];

export type Orientation = 'straight' | 'gay' | 'bi' | 'other' | 'undisclosed';
export const ORIENTATION_OPTIONS: TaxonomyOption<Orientation>[] = [
  { value: 'straight', labelEN: 'Straight' },
  { value: 'gay', labelEN: 'Gay / lesbian' },
  { value: 'bi', labelEN: 'Bisexual' },
  { value: 'other', labelEN: 'Other' },
  { value: 'undisclosed', labelEN: 'Prefer not to say' },
];

export const SMOKE_OPTIONS: TaxonomyOption<Smoke>[] = [
  { value: 'yes', labelEN: 'Yes', emoji: '🚬' },
  { value: 'no', labelEN: 'No', emoji: '🚭' },
];

export const WORK_OPTIONS: TaxonomyOption<Work>[] = [
  { value: 'business', labelEN: 'Business', emoji: '📈' },
  { value: 'employee', labelEN: 'Employee', emoji: '💼' },
  { value: 'free', labelEN: 'Free', emoji: '🕊️' },
  { value: 'study', labelEN: 'Study', emoji: '🎓' },
];

// ── PSIA KARTA — taxonómie (zadanie-psia-karta-2026-07-25) ───────────────────
export const DOG_FITNESS_OPTIONS: TaxonomyOption<DogFitness>[] = [
  { value: 'full', labelEN: 'Full strength', emoji: '💪' },
  { value: 'normal', labelEN: 'Normal', emoji: '🐾' },
  { value: 'take_it_easy', labelEN: 'Needs to take it easy', emoji: '🌿' },
];

export const DOG_RANGE_OPTIONS: TaxonomyOption<DogRange>[] = [
  { value: 'r5', labelEN: 'Up to 5 km' },
  { value: 'r15', labelEN: 'Up to 15 km' },
  { value: 'r30', labelEN: 'Up to 30 km' },
  { value: 'all_day', labelEN: 'All day' },
];

export const DOG_ALONE_OPTIONS: TaxonomyOption<DogAlone>[] = [
  { value: 'fine', labelEN: 'Totally fine' },
  { value: 'a_while', labelEN: 'A while, then not' },
  { value: 'cannot', labelEN: "Can't be alone" },
];

export const DOG_NEUTERED_OPTIONS: TaxonomyOption<DogNeutered>[] = [
  { value: 'yes', labelEN: 'Neutered' },
  { value: 'no', labelEN: 'Intact' },
];

export const DOG_ORIGIN_OPTIONS: TaxonomyOption<DogOrigin>[] = [
  { value: 'breeder', labelEN: 'Breeder', emoji: '📜' },
  { value: 'shelter', labelEN: 'Shelter', emoji: '🏠' },
  { value: 'street', labelEN: 'Street', emoji: '🌍' },
  { value: 'bad_conditions', labelEN: 'Bad conditions', emoji: '⛓️' },
  { value: 'loving_family', labelEN: 'Loving family', emoji: '💛' },
  { value: 'other', labelEN: 'Other' },
];

export const DOG_FEEDING_OPTIONS: TaxonomyOption<DogFeeding>[] = [
  { value: 'kibble', labelEN: 'Kibble', emoji: '🥣' },
  { value: 'wet', labelEN: 'Wet food', emoji: '🥫' },
  { value: 'barf', labelEN: 'BARF / raw', emoji: '🥩' },
  { value: 'cooked', labelEN: 'Home cooked', emoji: '🍲' },
];

// Skratky, nie slová (Matej 3. kolo) — ZÁKLAD má tri polia v jednom riadku,
// „Small/Medium/Large/Giant" by ho pretiekli.
export const DOG_SIZE_OPTIONS: TaxonomyOption<'S' | 'M' | 'L' | 'XL'>[] = [
  { value: 'S', labelEN: 'S' },
  { value: 'M', labelEN: 'M' },
  { value: 'L', labelEN: 'L' },
  { value: 'XL', labelEN: 'XL' },
];

// Dropdown varianty semaforu (Matej 3. kolo: „nedat na semafor ale na dropdown").
// Hodnoty ostávajú TrafficLight — mení sa len ovládací prvok a labely. Emoji bodka
// nesie farbu aj v natívnom <select> popupe, kde CSS nedosiahne.
// 2026-07-29 (Matej, o Poslušnosti): „nepáči sa mi odpoveď nie... skor sa
// zamerať na to že zvádnuté, závisí/učíme sa... nie moc vyčítavé". Tento set
// je zdieľaný (DOG_COMPAT_OPTIONS alias nižšie) medzi Poslušnosťou, Privolaním
// aj „S kým vychádza" — Matej odsúhlasil zjednotiť všade rovnako.
export const DOG_SKILL_OPTIONS: TaxonomyOption<TrafficLight>[] = [
  { value: 'green', labelEN: 'Mastered', emoji: '🟢' },
  { value: 'amber', labelEN: 'Depends', emoji: '🟡' },
  { value: 'red', labelEN: 'Still learning', emoji: '🔴' },
];
/** Alias — rovnaké hodnoty aj labely, len iné volacie miesto (čitateľnosť). */
export const DOG_COMPAT_OPTIONS = DOG_SKILL_OPTIONS;

/** Farby semaforu — zdieľané medzi `SelectRow toneOf` a legendou. */
export const TRAFFIC_COLORS: Record<TrafficLight, string> = {
  green: '#3D7A4E',  // PACK_THEME.growGreen
  amber: '#C99A3F',  // brand gold
  red: '#B25640',    // PACK_THEME.alertRed
};

// Semafor legenda — MUSÍ sa renderovať v UI, inak si každý vyloží farby inak.
export const TRAFFIC_OPTIONS: TaxonomyOption<TrafficLight>[] = [
  { value: 'green', labelEN: 'Mastered' },
  { value: 'amber', labelEN: 'Depends' },
  { value: 'red', labelEN: 'Still learning' },
];

// Semafor riadky — jediný zostávajúci: ako vychádza so psami.
export const DOG_COMPAT_ROWS: { key: DogCompatKey; labelEN: string; indent?: boolean }[] = [
  { key: 'dogs_overall', labelEN: 'With other dogs' },
];

// ── otvorené otázky: návrhové pills ──
// „Čo nemá rád" — dva pôvody návrhov:
//  1) TYP psa (nie plemeno). Psy nereagujú na plemeno, reagujú na typ; krátkonosé
//     majú stlačenú mimiku a nevedia signalizovať, preto ich veľa psov neznáša.
//  2) skupiny presunuté zo zrušených semafor riadkov (2. kolo škrtania) — človek
//     ich vymenuje rýchlejšie ako výpočet, než keby na každú klikal semafor.
export const DOG_DISLIKED_TYPE_SUGGESTIONS = [
  'big_dark', 'fluffy', 'curly', 'flat_faced', 'no_tail',
  'small_dogs', 'big_dogs', 'puppies', 'intact_males', 'intact_females',
  'kids', 'strangers', 'cats',
  'snow', 'rain', 'wet', 'water',
] as const;

export const DOG_TRIGGER_SUGGESTIONS = [
  'jump_on_back', 'at_food', 'at_toy', 'near_owner', 'on_leash', 'tight_space', 'cornered',
] as const;

export const DOG_FEAR_SUGGESTIONS = [
  'storm', 'fireworks', 'water', 'cars', 'strange_men', 'vacuum', 'stairs', 'vet',
  'big_animals',
] as const;

export const DOG_JOY_SUGGESTIONS = [
  'water', 'snow', 'mud', 'stick', 'ball', 'kids', 'food', 'car_rides', 'couch',
] as const;

export const DOG_QUIRK_SUGGESTIONS = [
  'eats_poop', 'rolls_in_poop', 'hunts', 'digs', 'barks_at_postman', 'steals_food', 'sleeps_in_bed',
  'pesters_dogs', 'marks_everything', 'buries_prey', 'chases_birds',
] as const;

export const INTENT_OPTIONS: TaxonomyOption<Intent>[] = [
  { value: 'trip_buddies', labelEN: 'Trip buddies', icon: 'walk', emoji: '🥾' },
  { value: 'roadtrip', labelEN: 'Roadtrip / abroad', icon: 'globe', emoji: '🚐' },
  { value: 'camping', labelEN: 'Camping / sleepovers', icon: 'hut', emoji: '⛺' },
  { value: 'dog_playdates', labelEN: 'Dog playdates', icon: 'paw', emoji: '🐕' },
  { value: 'friendship', labelEN: 'Friendship', icon: 'people', emoji: '🤝' },
  { value: 'dating', labelEN: 'Dating', icon: 'heart', emoji: '💘' },
  { value: 'community', labelEN: 'Just the community', icon: 'heartpaw', emoji: '🏛️' },
];

// Default viditeľnosť — override žije v human.visibility (getTier nižšie).
// trip: fajčenie je LOCKED (Matej) — dealbreaker pri turistike so psom, viditeľné aj na výlete.
export const DEFAULT_VISIBILITY: Record<ProfileFieldKey, VisTier> = {
  languages: 'trip',
  interests: 'trip',
  vibes: 'trip',
  personType: 'trip',
  smoke: 'trip',
  gender: 'profile',
  age: 'profile',
  relationship: 'profile',
  dogVoiceBio: 'profile',
  bio: 'profile',
  diet: 'profile',
  intents: 'profile',
  region: 'profile',
};

export function getTier(profile: CentralProfile, key: ProfileFieldKey): VisTier {
  return profile.human.visibility[key] ?? DEFAULT_VISIBILITY[key];
}

// Skryté = user si to sám vypol cez oko pri identity riadku. Jediná otázka, ktorú
// UI dnes kladie (viď komentár pri VisTier) — všetko ostatné vidí celý pack.
export function isHidden(profile: CentralProfile | null, key: ProfileFieldKey): boolean {
  return !!profile && getTier(profile, key) === 'private';
}

// Polia identity riadku, ktoré sa dajú skryť. Počet psov zámerne NIE — pes je
// dôvod, prečo tu človek je. Národnosť tiež NIE — „nechaj viditeľné furt"
// (Matej 2026-07-25). Druhý riadok (status/fajčenie/strava/práca) oko nemá:
// je dobrovoľný, kto ho nechce ukázať, nevyplní ho.
export const HIDEABLE_IDENTITY_FIELDS: { key: ProfileFieldKey; emoji: string; labelEN: string }[] = [
  { key: 'age', emoji: '🎂', labelEN: 'Age' },
  { key: 'region', emoji: '📍', labelEN: 'City' },
];

// Prázdny profil psa — jediný povolený „default" (Matej 2026-08-03: nič sa nedogeneruje).
// Nahradil `deriveDefaultDogAttrs()`, ktorý z id psa deterministicky vymýšľal trénovanosť,
// socializáciu, energiu, temperament, veľkosť aj `goodWith` a servíroval ich ako fakt.
export function emptyDogAttrs(dogId: string): DogProfileAttrs {
  return {
    dogId, temperament: [], goodWith: [],
    bio: '', tags: { temperament: [], trail: [] }, card: emptyDogCard(),
  };
}

// Migrácia starých localStorage recordov (uložených pred zadanie-profil-read-dog-2026-07-25 /
// zadanie-psia-karta-2026-07-25) — chýbajúce bio/tags/card → default prázdne, žiadny crash.
function normalizeDogAttrs(d: Partial<DogProfileAttrs>): DogProfileAttrs {
  // Anotácia typu je potrebná: bez nej sa `{}` odvodí ako typ `{}` a všetkých 7 prístupov
  // nižšie (c.compat, c.triggers…) hodí TS2339 „Property does not exist on type '{}'".
  const c: Partial<DogCard> = d.card ?? {};
  return {
    ...(d as DogProfileAttrs),
    bio: d.bio ?? '',
    tags: { temperament: d.tags?.temperament ?? [], trail: d.tags?.trail ?? [] },
    card: {
      ...c,
      compat: c.compat ?? {},
      dislikedTypes: c.dislikedTypes ?? [],
      triggers: c.triggers ?? [],
      fears: c.fears ?? [],
      joys: c.joys ?? [],
      quirks: c.quirks ?? [],
      // sizeClass žil na attrs, karta ho preberá — nech sa staré dáta neztratia
      sizeClass: c.sizeClass ?? d.sizeClass,
    },
  };
}

// Koľko z ĽUDSKÉHO profilu je vyplnené — poháňa progress v hlavičke sekcie
// „WHO YOU ARE" (Matej 2026-07-26: „ukázať stav vyplnenia profilu").
//
// Zámerne sa počítajú len polia, ktoré user reálne vyplňuje na /pack/profile,
// a každé váži rovnako — je to motivačný ukazovateľ, nie skóre. `avatar` a
// `name` žijú v Supabase user_metadata (nie v HumanProfile), preto ich stránka
// dopĺňa cez `extra` — inak by profil nikdy nemohol byť na 100 %.
export interface CompletionStep { key: string; labelEN: string; done: boolean }

export function humanProfileCompletion(
  human: HumanProfile | undefined,
  extra: CompletionStep[] = [],
): { filled: number; total: number; pct: number; steps: CompletionStep[]; missing: CompletionStep[] } {
  const has = (v: unknown) => v !== undefined && v !== null && v !== '';
  const steps: CompletionStep[] = [
    ...extra,
    { key: 'gender', labelEN: 'Gender', done: has(human?.gender) },
    { key: 'age', labelEN: 'Age', done: has(human?.age) },
    { key: 'nationality', labelEN: 'Nationality', done: has(human?.nationality) },
    { key: 'region', labelEN: 'City', done: has(human?.region) },
    { key: 'relationship', labelEN: 'Status', done: has(human?.relationship) },
    { key: 'smoke', labelEN: 'Smoke', done: has(human?.smoke) },
    { key: 'diet', labelEN: 'Diet', done: has(human?.diet) },
    { key: 'work', labelEN: 'Work', done: has(human?.work) },
    { key: 'dogVoiceBio', labelEN: 'Bio', done: has(human?.dogVoiceBio) },
    { key: 'personality', labelEN: 'Personality', done: (human?.personality?.length ?? 0) > 0 },
  ];
  const filled = steps.filter((s) => s.done).length;
  const total = steps.length;
  return {
    filled,
    total,
    pct: total === 0 ? 0 : Math.round((filled / total) * 100),
    steps,
    missing: steps.filter((s) => !s.done),
  };
}

// Koľko z karty je vyplnené — poháňa „Hekthor je na 40 % spoznaný" progress.
export function dogCardCompletion(card: DogCard): { filled: number; total: number; pct: number } {
  const scalars: Array<unknown> = [
    card.sizeClass, card.neutered, card.origin,
    card.fitness, card.range, card.obedience, card.recall, card.alone,
  ];
  const lists: Array<unknown[]> = [
    card.feeding ?? [], card.dislikedTypes, card.triggers, card.fears, card.joys, card.quirks,
  ];
  const compatFilled = DOG_COMPAT_ROWS.some((r) => card.compat[r.key]) ? 1 : 0;
  const filled =
    scalars.filter((v) => v !== undefined && v !== null && v !== '').length +
    lists.filter((l) => l.length > 0).length +
    compatFilled;
  const total = scalars.length + lists.length + 1;
  return { filled, total, pct: Math.round((filled / total) * 100) };
}

// ── DÁTOVÁ VRSTVA — Supabase, s localStorage ako vyrovnávacou pamäťou ─────────
//
// Do 26. 8. 2026 tu bol IBA localStorage (`dogypt.profile.v1`). Fungovalo to,
// kým bol profil vec jedného človeka; v okamihu, keď `/pack` dostal partiu
// výletu a správy, sa to prejavilo ako diera: o CUDZOM členovi appka nemala čo
// ukázať, lebo jeho profil ležal v jeho prehliadači. Migrácia
// `20260826_pack_profiles.sql` presunula dáta do `pack_profiles` + `dog_profiles`.
//
// ČO SA NEZMENILO: verejné API (`getProfile` / `saveHuman` / `saveDogAttrs` /
// `useProfile`). Komponenty sa nedotýkajú ani localStorage, ani Supabase.
//
// PREČO LOCALSTORAGE OSTÁVA: je to vyrovnávacia pamäť, nie druhý zdroj pravdy.
//   • prvé vykreslenie nečaká na sieť (profil sa číta na `/pack/profile`,
//     `/pack/u/:číslo` aj na každej karte partie výletu),
//   • bez session (odhlásený, `DEV_NOAUTH`) appka ďalej funguje ako predtým,
//   • je to zdroj JEDNORAZOVÉHO PRESYPANIA — 165 reálnych ľudí otvorilo
//     `/pack/profile` za 90 dní (PostHog, 26. 8.), takže vyplnené profily reálne
//     ležia v ich prehliadačoch a bez presypania by sa prepnutím stratili.
// Autorita je server: čo príde z DB, prepíše vyrovnávaciu pamäť.
import { supabase } from '@/integrations/supabase/client';
import { forgetShared } from '@/lib/sharedFetch';

// `pack_profiles` / `dog_profiles` nie sú v generovanom `types.ts` (generuje ho
// Lovable a prepisuje si ho sám — CLAUDE.md). Rovnaký únik ako v `mapNotesData.ts`
// a `packMessaging.ts`; tvary riadkov drží `HumanRow` / `DogRow` nižšie.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

const STORAGE_KEY = 'dogypt.profile.v1';
/** Aby sa localStorage profil nevysypal do DB druhýkrát a neprepísal novšie zmeny z iného zariadenia. */
const MIGRATED_KEY = 'dogypt.profile.migrated.v1';

function emptyProfile(): CentralProfile {
  return {
    human: { interests: [], vibes: [], languages: [], intents: [], personality: [], visibility: {} },
    dogs: {},
    updatedAt: new Date(0).toISOString(),
  };
}

function readRaw(): CentralProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyProfile();
    const parsed = JSON.parse(raw) as Partial<CentralProfile>;
    const rawDogs = parsed.dogs ?? {};
    return {
      human: {
        interests: [], vibes: [], languages: [], intents: [], personality: [], visibility: {},
        ...parsed.human,
      },
      dogs: Object.fromEntries(Object.entries(rawDogs).map(([id, d]) => [id, normalizeDogAttrs(d)])),
      updatedAt: parsed.updatedAt ?? new Date(0).toISOString(),
    };
  } catch {
    return emptyProfile(); // corrupt / private-mode — non-fatal, fall back to empty
  }
}

function writeRaw(profile: CentralProfile): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(profile)); } catch { /* quota / private mode — non-fatal */ }
}

// in-tab listeners — reload() / useProfile() reagujú na zmenu bez pageload
type Listener = () => void;
const listeners = new Set<Listener>();
function emitChange(): void { listeners.forEach((l) => l()); }

// ── stav modulu ──────────────────────────────────────────────────────────────
// `hydrating` je JEDEN spoločný sľub zámerne: `useProfile()` visí na piatich
// povrchoch naraz (editor, read-profil, karty partie, psia galéria, kvíz) a bez
// neho by každý z nich vypálil vlastný dotaz do DB pri tom istom načítaní.
let hydrating: Promise<CentralProfile> | null = null;
let hydrated = false;

/** Prihlásený používateľ, alebo `null` (odhlásený / `DEV_NOAUTH`). */
async function currentUserId(): Promise<string | null> {
  try {
    // `getSession()` (uložená session), nie `getUser()` — ten je cesta na auth server navyše
    // pri každom načítaní profilu a na /dogs stál v reťazi pred zoznamom psov (30. 10. 2026).
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id ?? null;
  } catch {
    return null; // sieť / neplatná session — správame sa ako odhlásený, appka beží ďalej z pamäte
  }
}

type HumanRow = { user_id: string; human: unknown; avatar_url: string | null; updated_at: string };
type DogRow = { dog_id: string; attrs: unknown };

/** Poskladá `CentralProfile` z riadkov DB. Tvar polí drží ten istý normalizátor ako localStorage. */
function fromRows(human: HumanRow | null, dogRows: DogRow[]): CentralProfile {
  const h = (human?.human ?? {}) as Partial<HumanProfile>;
  return {
    human: {
      interests: [], vibes: [], languages: [], intents: [], personality: [], visibility: {},
      ...h,
    },
    dogs: Object.fromEntries(
      dogRows.map((r) => [r.dog_id, normalizeDogAttrs({ ...(r.attrs as Partial<DogProfileAttrs>), dogId: r.dog_id })]),
    ),
    updatedAt: human?.updated_at ?? new Date(0).toISOString(),
  };
}

/** Vyplnil používateľ vôbec niečo? Prázdny profil sa do DB nevysypáva — vyrobil by prázdny riadok. */
function hasContent(p: CentralProfile): boolean {
  const h = p.human as unknown as Record<string, unknown>;
  const filled = Object.entries(h).some(([k, v]) => {
    if (k === 'visibility') return false; // samotné nastavenie viditeľnosti nie je obsah
    if (Array.isArray(v)) return v.length > 0;
    return v !== undefined && v !== null && v !== '';
  });
  return filled || Object.keys(p.dogs).length > 0;
}

/**
 * JEDNORAZOVÉ PRESYPANIE localStorage → DB.
 *
 * Beží len keď na serveri ešte nič nie je — nikdy neprepíše novší profil z iného
 * zariadenia. Psy, ktoré v `dogs` neexistujú, sa preskakujú: v reálnej zálohe
 * (`plany/profil-localstorage-backup-2026-08-06.json`) sedia dve vývojové mock id
 * a cudzí kľúč by celý zápis odmietol — teda by sa nepresypalo ani to, čo platné je.
 */
async function migrateLocalToServer(uid: string, local: CentralProfile): Promise<void> {
  if (!hasContent(local)) return;

  const { error: hErr } = await db.from('pack_profiles').upsert({ user_id: uid, human: local.human }, { onConflict: 'user_id' });
  if (hErr) return; // MIGRATED_KEY sa nezapíše — skúsi sa pri ďalšom načítaní

  const dogIds = Object.keys(local.dogs);
  if (dogIds.length) {
    const { data: mine } = await supabase
      .from('dogs').select('id').eq('user_id', uid).in('payment_status', ['paid', 'guest']);
    const ownIds = new Set((mine ?? []).map((d: { id: string }) => d.id));
    const rows = dogIds
      .filter((id) => ownIds.has(id))
      .map((id) => ({ dog_id: id, user_id: uid, attrs: local.dogs[id] as unknown as Record<string, unknown> }));
    if (rows.length) {
      const { error: dErr } = await db.from('dog_profiles').upsert(rows, { onConflict: 'dog_id' });
      if (dErr) return;
    }
  }

  try { localStorage.setItem(MIGRATED_KEY, '1'); } catch { /* non-fatal */ }
}

async function hydrate(): Promise<CentralProfile> {
  const local = readRaw();
  const uid = await currentUserId();
  if (!uid) { hydrated = true; return local; } // odhlásený / DEV_NOAUTH — beží sa z pamäte, ako predtým

  const [{ data: humanRow, error: humanErr }, { data: dogRows, error: dogErr }] = await Promise.all([
    db.from('pack_profiles').select('user_id,human,avatar_url,updated_at').eq('user_id', uid).maybeSingle(),
    // Podľa PRÁVA čítať (RLS: majiteľ psa + pawtner s `dogid.edit`), nie podľa `user_id` riadku — pawtnerov zápis
    // by sa pod jeho vlastným `user_id` nenašiel a karta psa, ktorú upravil, by mu po obnovení zmizla.
    db.from('dog_profiles').select('dog_id,attrs'),
  ]);

  // Audit 22. 12. 2026 (2. kolo): chyba čítania NIE JE „server je prázdny" — inak by sa spustila
  // migrácia a stará lokálna kópia by prepísala novší server. Beží sa z lokálu, `hydrated` ostáva
  // false, takže ďalšie otvorenie skúsi čítať znova.
  if (humanErr || dogErr) return local;

  const alreadyMigrated = (() => { try { return localStorage.getItem(MIGRATED_KEY) === '1'; } catch { return false; } })();
  if (!humanRow && !alreadyMigrated) {
    await migrateLocalToServer(uid, local);
    if (hasContent(local)) { hydrated = true; writeRaw(local); return local; }
  }

  const server = fromRows((humanRow as HumanRow | null) ?? null, (dogRows ?? []) as DogRow[]);
  hydrated = true;
  writeRaw(server);
  return server;
}

/** Vynúti nové načítanie z DB (po prihlásení/odhlásení sa mení, čí profil to je). */
export function resetProfileCache(): void {
  hydrated = false;
  hydrating = null;
}

// Zmena prihlásenia MUSÍ zahodiť vyrovnávaciu pamäť aj localStorage kópiu: bez toho
// by druhý účet na tom istom zariadení uvidel profil prvého a — horšie — jeho zápis
// by sa uložil pod svoje `user_id`, teda by si cudzí profil skopíroval k sebe.
supabase.auth.onAuthStateChange((event) => {
  if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT' && event !== 'USER_UPDATED') return;
  resetProfileCache();
  if (event === 'SIGNED_OUT') {
    try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(MIGRATED_KEY); } catch { /* non-fatal */ }
  }
  emitChange();
});

export async function getProfile(): Promise<CentralProfile> {
  if (hydrated) return readRaw();
  if (!hydrating) hydrating = hydrate().finally(() => { hydrating = null; });
  return hydrating;
}

// Zápis je OPTIMISTICKÝ: vyrovnávacia pamäť aj obrazovka sa menia hneď, sieť
// dobehne potom. Editor profilu je jedno pole za druhým a čakanie na odpoveď
// servera pri každom chipe by sa prejavilo ako sekanie.
// Keď zápis do DB zlyhá, zmena ostane lokálne a `MIGRATED_KEY` sa NEnastaví,
// takže ju najbližšie načítanie s prázdnym serverom presype.
//
// 🔴 `throwOnError` je OPT-IN (audit-sniffer-2026-09-26, B4): pôvodné správanie (chyba upsertu
//    sa prehltne, funkcia „uspeje" aj keď server nič neuložil) OSTÁVA pre volajúcich mimo
//    SNIFFERu (HeroCard, SnifferPin, SnifferSearch, usePilgrimStats, PackProfile) — zmena by im
//    pridala nezachytenú výnimku, ktorú dnes nečakajú. SNIFFER (`PackBuddy.tsx`) si chybu
//    vypýta explicitne a ukáže ju človeku.
// 🔴 FRONTA (audit 30. 10. 2026): dva `saveHuman` naraz (ťuk na chip + ďalší chip) robili čítanie → zlúčenie → zápis
//    súbežne a druhý zápis ticho prepísal prvý. Serverová časť beží po jednom — každý ďalší zápis dostane už ten
//    stav, ktorý predošlý zapísal. (Medzi zariadeniami to nerieši; tam by trebalo RPC `jsonb ||`.)
let humanQueue: Promise<unknown> = Promise.resolve();

/** Rovnosť hodnôt bez časovej pečiatky `at` (JSON porovnanie; kľúče z jedného zdroja majú rovnaké poradie). */
function sameIgnoringAt(a: unknown, b: unknown): boolean {
  const strip = (_k: string, v: unknown) => (_k === 'at' ? undefined : v);
  return JSON.stringify(a, strip) === JSON.stringify(b, strip);
}

export async function saveHuman(patch: Partial<HumanProfile>, opts?: { throwOnError?: boolean }): Promise<CentralProfile> {
  const cur = readRaw();
  const next: CentralProfile = { ...cur, human: { ...cur.human, ...patch }, updatedAt: new Date().toISOString() };
  writeRaw(next);
  emitChange();

  const run = async (): Promise<CentralProfile> => {
    const uid = await currentUserId();
    if (uid) {
      // 🔴 Na server ide LEN ZMENA, zlúčená s ČERSTVÝM `human` zo servera — nie celá lokálna
      //    kópia (audit FEED+profil 26. 10. 2026, R1). Kópia sa načíta raz za návštevu, kým
      //    PackSettings / humanPrefs píšu `notifications_enabled`, `notif_off` a `devotion_times`
      //    priamo do DB. Celý objekt z kópie ich ticho vracal späť: človek si vypol maily
      //    a ďalšia úprava profilu mu ich zapla. To isté robili dve zariadenia naraz.
      const { data: row, error: readErr } = await db.from('pack_profiles')
        .select('human').eq('user_id', uid).maybeSingle();
      if (readErr) {
        // Bez čerstvého stavu nezapisuj — stará kópia by prepísala novší server. Chyba sa NEPREHLTNE (30. 10. 2026):
        // volajúci s `throwOnError` ju ukáže človeku, ostatní ju aspoň zalogujú (predtým „uspeli" aj bez zápisu).
        if (opts?.throwOnError) throw readErr;
        console.warn('[saveHuman] čítanie profilu zlyhalo, zmena ostala len lokálne', readErr.message);
        return next;
      }
      const serverHuman = (row as { human?: Record<string, unknown> } | null)?.human;
      const merged = serverHuman ? { ...serverHuman, ...patch } : (next.human as unknown as Record<string, unknown>);
      // Kolo 2 (24. 11. 2026): zverejňovače (pilgrim/stats/learner) píšu pri načítaní profilu; keď server už
      // má tie isté hodnoty (okrem časovej pečiatky `at`), zápis je zbytočný — preskoč upsert.
      if (serverHuman && Object.keys(patch).every((k) => sameIgnoringAt((serverHuman as Record<string, unknown>)[k], (patch as Record<string, unknown>)[k]))) {
        const synced: CentralProfile = { ...next, human: { ...next.human, ...(serverHuman as Partial<HumanProfile>) } };
        writeRaw(synced);
        emitChange();
        return synced;
      }
      const { error } = await db.from('pack_profiles')
        .upsert({ user_id: uid, human: merged }, { onConflict: 'user_id' });
      forgetShared('human-read');
      if (error && opts?.throwOnError) throw error;
      if (!error && serverHuman) {
        const synced: CentralProfile = { ...next, human: { ...next.human, ...(merged as Partial<HumanProfile>) } };
        writeRaw(synced);
        emitChange();
        return synced;
      }
    }
    return next;
  };
  const job = humanQueue.then(run, run);
  humanQueue = job.catch(() => undefined); // padnutý zápis nesmie zastaviť frontu
  return job;
}

export async function saveDogAttrs(
  dogId: string, patch: Partial<DogProfileAttrs>, opts?: { throwOnError?: boolean; noMirror?: boolean },
): Promise<CentralProfile> {
  const cur = readRaw();
  const existing = cur.dogs[dogId] ?? emptyDogAttrs(dogId);
  const merged: DogProfileAttrs = { ...existing, ...patch, dogId };
  // Meranie (v1-posthog): `pack_dogid_field` povie, KTORÉ polia DOG ID ľudia vypĺňajú a ktoré
  // preskočia — percento vyplnenia je na karte psa vidieť, ale dôvod nie.
  // ⚠️ Do analytiky ide LEN MENO POĽA. Hodnota je údaj o psovi konkrétneho človeka a v PostHogu
  // nemá čo robiť. `dogId` tiež nie — je to cudzí kľúč na živého psa.
  for (const [field, val] of Object.entries(patch)) {
    if (field === 'dogId') continue;
    if (JSON.stringify((existing as unknown as Record<string, unknown>)[field]) === JSON.stringify(val)) continue;
    trackPack('pack_dogid_field', { field });
  }
  const next: CentralProfile = {
    ...cur,
    dogs: { ...cur.dogs, [dogId]: merged },
    updatedAt: new Date().toISOString(),
  };
  writeRaw(next);
  emitChange();

  const uid = await currentUserId();
  if (uid) {
    // 🔴 Merge so SERVEROM (audit 30. 10. 2026, E5): lokálna kópia je zo štartu návštevy, pawtner s `dogid.edit`
    //    mohol medzitým zapísať iné polia — upsert celej kópie by ich vrátil späť. Čítame čerstvé `attrs`,
    //    prekryjeme LEN zmenené polia (`patch`). `user_id` sa pri existujúcom riadku NEMENÍ (UPDATE bez neho):
    //    upsert pawtnera ho prepisoval na pawtnerovo uid. Nový riadok dostane uid zapisujúceho.
    const { data: row, error: readErr } = await db.from('dog_profiles')
      .select('attrs').eq('dog_id', dogId).maybeSingle();
    if (readErr) {
      if (opts?.throwOnError) throw readErr;
      console.warn('[saveDogAttrs] čítanie karty psa zlyhalo, zmena ostala len lokálne', readErr.message);
    } else {
      const serverAttrs = (row as { attrs?: Record<string, unknown> } | null)?.attrs;
      const toSave = serverAttrs ? { ...serverAttrs, ...(patch as Record<string, unknown>), dogId } : (merged as unknown as Record<string, unknown>);
      const { error } = row
        ? await db.from('dog_profiles').update({ attrs: toSave }).eq('dog_id', dogId)
        : await db.from('dog_profiles').insert({ dog_id: dogId, user_id: uid, attrs: toSave });
      if (error && opts?.throwOnError) throw error;
    }
  }
  // Most do DOG ID (SNIFFER ↔ DOG ID, Matej 5. 10. 2026) — povaha, kondícia, so psami, radosti.
  // `noMirror` = zápis, ktorý z DOG ID práve prišiel (predvyplnenie), späť ho neposielaj.
  if (!opts?.noMirror) void mirrorToDogId(dogId, existing, merged);
  return next;
}

/**
 * MENO ČLOVEKA do `pack_profiles` — rovnaký dôvod ako pri fotke: `user_metadata`
 * cudzieho účtu je neviditeľné, takže bez kópie by sa meno nastavené v profile
 * navonok nikdy neprejavilo a všade by svietilo meno z objednávky.
 * Prázdne = „nič som nevypísal", vtedy platí meno z objednávky (`memberDisplayName`).
 */
export async function saveDisplayName(name: string | null): Promise<void> {
  const uid = await currentUserId();
  if (!uid) return;
  const { error } = await db.from('pack_profiles')
    .upsert({ user_id: uid, display_name: name?.trim() || null }, { onConflict: 'user_id' });
  if (error) throw new Error(error.message); // volajúci to ukáže človeku (audit 30. 10. 2026)
}

/**
 * Fotka ČLOVEKA do `pack_profiles`.
 *
 * Žije aj v `auth.users.user_metadata` (tam ju píše `PackProfile.tsx` a odtiaľ ju
 * číta hlavička), lenže do metadát CUDZIEHO účtu sa iný člen nedostane vôbec —
 * bez tejto kópie by na cudzom profile nebola fotka človeka nikdy. Preto sa píše
 * na obe miesta; metadáta ostávajú, aby sa nerozbila hlavička ani starý kód.
 */
export async function saveAvatarUrl(url: string | null): Promise<void> {
  const uid = await currentUserId();
  if (!uid) return;
  const { error } = await db.from('pack_profiles').upsert({ user_id: uid, avatar_url: url }, { onConflict: 'user_id' });
  if (error) throw new Error(error.message); // volajúci to ukáže človeku (audit 30. 10. 2026)
}

// ── hook ──
export function useProfile(): { profile: CentralProfile | null; reload: () => void } {
  const [profile, setProfile] = useState<CentralProfile | null>(null);

  const reload = useCallback(() => {
    getProfile().then(setProfile);
  }, []);

  useEffect(() => {
    reload();
    listeners.add(reload);
    return () => { listeners.delete(reload); };
  }, [reload]);

  return { profile, reload };
}

/** Všetky vlastné pilulky človeka v poradí (prvá = `customPersonality`, potom `customExtra`). */
export function customPills(h: Pick<HumanProfile, 'customPersonality' | 'customExtra'> | null | undefined): string[] {
  return [h?.customPersonality, ...(h?.customExtra ?? [])].map((v) => v?.trim() ?? '').filter(Boolean);
}

/** ROLY človeka (Matej 23. 10. 2026: *„pills pawtner ale s možnosťou výberu … tvorca, liečiteľ,
 *  tréner, športovec, pútnik"*). PAWTNER je východisko — status každého, kto má psa s heroglyfom. */
// ROLY v TROCH SKUPINÁCH (Matej 26. 10. 2026: *„aká je tvoja rola v DOGYPTe, aký je tvoj prínos"*).
// PAWTNER/PAWMATE už NIE JE rola — je to POSTAVENIE v svorke a určuje ho DB (kto vytvoril heroglyf), nie výber.
// Skupina SRDCE (nie „PAWTNER") práve preto, aby si pawmate nevybral rolu „Pawtner". Chovateľská stanica = BIZNIS.
// Nákres plany/nakresy/pawmate-rola-2026-10-26/.
export const ROLE_GROUPS = [
  { id: 'heart', emoji: '❤️', roles: ['volunteer', 'pilgrim', 'foster', 'fundraiser', 'shelter'] },
  { id: 'creator', emoji: '✨', roles: ['healer', 'trainer', 'vet', 'physio', 'nutrition', 'events', 'educator', 'artist'] },
  { id: 'business', emoji: '🏛️', roles: ['hotel', 'camp', 'cafe', 'daycare', 'handmade', 'shop', 'breeder', 'groomer'] },
] as const;
export type ProfileRole = typeof ROLE_GROUPS[number]['roles'][number];
export const PROFILE_ROLES = ROLE_GROUPS.flatMap((g) => g.roles) as readonly ProfileRole[];
export const ROLE_EMOJI: Record<ProfileRole, string> = {
  volunteer: '🤝', pilgrim: '🥾', foster: '🏡', fundraiser: '🎁', shelter: '🐾',
  healer: '🌿', trainer: '🎯', vet: '🩺', physio: '💆', nutrition: '🍖', events: '📅', educator: '🎓', artist: '🎨',
  hotel: '🏨', camp: '⛺', cafe: '☕', daycare: '🎒', handmade: '🧶', shop: '🥩', breeder: '🏠', groomer: '🚿',
};
/** Staré hodnoty z editora pred 26. 10. — `pawtner` bolo postavenie, nie rola, a vypadne. */
const LEGACY_ROLE: Record<string, ProfileRole | null> = { pawtner: null, creator: 'artist', athlete: 'pilgrim' };
export const MAX_ROLES = 2;
/** Roly človeka v poradí výberu. Môže byť PRÁZDNE — postavenie (Pawtner/Pawmate) ukazuje volajúci zvlášť. */
export function profileRoles(h: Pick<HumanProfile, 'role' | 'roles'> | null | undefined): ProfileRole[] {
  const raw: string[] = h?.roles?.length ? [...h.roles] : h?.role ? [h.role] : [];
  const out: ProfileRole[] = [];
  for (const r of raw) {
    const v = (r in LEGACY_ROLE ? LEGACY_ROLE[r] : (PROFILE_ROLES as readonly string[]).includes(r) ? r : null) as ProfileRole | null;
    if (v && !out.includes(v)) out.push(v);
  }
  return out.slice(0, MAX_ROLES);
}

/** Riadok pod menom: POSTAVENIE (Pawtner/Pawmate) + roly s emoji. Jeden zdroj pre editor, môj aj cudzí profil. */
export function roleLabels(isMate: boolean, h: Pick<HumanProfile, 'role' | 'roles'> | null | undefined, tx: (k: string, f: string) => string): string[] {
  const pos = isMate ? tx('pack.add.pawmate', 'Pawmate') : tx('pack.role.pawtner', 'Pawtner');
  return [pos, ...profileRoles(h).map((r) => `${ROLE_EMOJI[r]} ${tx(`pack.role.${r}`, r)}`)];
}

/** Pilulky človeka = jeho POVAHA z editora (emoji + meno) + vlastné. Spoločné pre môj aj cudzí profil (25. 10. 2026). */
export function humanPills(personality: string[] | undefined, custom: string[], t: (k: string) => string) {
  const out = (personality ?? []).flatMap((v) => {
    const o = PERSONALITY_OPTIONS.find((x) => x.value === v);
    if (!o) return [];
    const key = `pack.profile.personality.${v}`;
    const label = t(key) === key ? o.labelEN : t(key);
    return [{ k: v, emoji: o.emoji ?? '', label }];
  });
  custom.forEach((c, i) => out.push({ k: `custom${i}`, emoji: '', label: c }));
  return out;
}
