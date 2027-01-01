// ADD TRIP — log ("WE'VE BEEN THERE") A ZÁROVEŇ PLÁN, vlna 1,
// plany/zadanie-addtrip-flow-2026-07-27.md §4.3.
//
// 🔴 TENTO SÚBOR JE JEDINÝ FORMULÁR PRIDANIA VÝLETU (od 16. 9. 2026 doslova).
// Sesterský `AddTripPlan.tsx` bol dovtedy v repe, ale NEIMPORTOVAL HO NIKTO — jeho obsah
// sa presťahoval sem (viď `VIDITEĽNOSŤ PLÁNU` nižšie: „pole z bývalého AddTripPlan").
// Napriek tomu ho prevod /pack česal v štyroch kolách a audit ho nahlásil ako živý formulár
// bez i18n. Zmazaný; archív = git tag `archiv/addtripplan-2026-09-16`, obnova
// `git show <tag>:src/components/pack/addtrip/AddTripPlan.tsx > <cesta>`.
// Staršie komentáre v /pack, ktoré sa naň odvolávajú ako na VZOR, hovoria o tomto archíve.
//
// Renderuje sa ako panel content (kontajner + jeho pozíciu rieši volajúci). Mapa žije v Portale — `GeometryPicker` (kontrakt:
// plany/kontrakt-geometrypicker-2026-07-29.md) dostane `mapRef` a kreslí do nej, tento formulár
// len drží riadený `TripGeometry` state.
//
// KROKY SÚ RIEŠENÉ PODMIENENÝM RENDEROM, NIE early returnom — všetky hooky bežia
// nepodmienene na každom rendri (Rules of Hooks, viď zadanie „pozor" sekcia).
//
// ── NAJPRV KRESLI, POTOM VYPLŇ (Matej 2026-08-23) ────────────────────────────────────────
// Formulár bol jeden dlhý zvitok, v ktorom bolo kreslenie len jedno pole medzi ostatnými —
// takže nástroje kreslenia (km, späť, zmazať) ležali mimo obrazovky práve vtedy, keď človek
// kreslil. Matej: „rozdeľme pridávanie výletu na kroky… prekopeme to na najprv kresli,
// zaznač, až potom vyplň." Poradie krokov je jeho, doslova:
//   1 TRASA · 2 ODKAZY NA TRASU · 3 ZÁKLAD · 4 O TRASE · 5 OSTATNÉ
// Zadanie: `plany/zadanie-mapa-kroky-2026-08-23.md`
import { noteStickerSrc } from '@/components/pack/mapnotes/mapStickers';
import { AinubisBubble, AINUBIS_FACE as ainubisFace } from '@/components/pack/ainubisSheet';
import { AinubisGuide } from './AinubisGuide';
import { openAinubis } from '@/lib/ainubisBus';
import { AINUBIS } from '@/components/pack/ainubisSkin';
import { useEffect, useMemo, useRef, useState } from 'react';
import { suggestTripNames } from '@/lib/packStore';
import { createPortal } from 'react-dom';
import type { MutableRefObject } from 'react';
import L from 'leaflet';
import type { LatLngTuple, Map as LeafletMap } from 'leaflet';
import { useT, useLang } from '@/i18n/LanguageContext';
import { todayKey } from '@/components/pack/diary/diaryModel';
import { intlLocale } from '@/i18n/bcp47';
import { PACK_THEME as T, FONT_TITLE, FONT_UI, GOLD_BTN, PACK_SHADOW, PAGE_AIR, PACK_HEAD, PACK_SPACE } from '@/components/pack/packTheme';
import { useKeyboardLift } from '@/components/pack/diary/useKeyboardLift';
import { sizedUrl, heroPx } from '@/services/cloudinaryService';
import { searchTripCompanions, INVITE_KEY_PREFIX, type TripCompanionHit } from '@/lib/packHumans';
import { PhotoSortGrid } from './PhotoSortGrid';
import { HandPlus, HandTrash } from '@/components/pack/HandIcons';
import { BackIcon, BackLinkIcon, backCircleCSS, backHoverCSS } from '@/components/pack/BackButton';
import { MAP_SKIN, PALE, PALE_PC_MIN, LAPIS, LAPIS_BTN_SHADOW, PLATE_TILE_R, pickTintCSS, PICK_INK } from '@/components/pack/navGoldSkin';
import { useIsPaleChrome } from '@/components/pack/usePaleChrome';
import { CompanionPicker, PackHumansRow, type Companion } from '@/components/pack/packCommunityUI';
import { HUMAN_KEY_PREFIX } from '@/lib/packHumans';
import type { HeroTrail } from '@/data/heroTrails.generated';
import { HERO_JOURNEYS, type Journey } from '@/data/heroJourneys';
import { trailCountry, flagEmoji } from '@/lib/countryGeo';
import { countryLabel } from '@/lib/countryOptions';
import { trailWCE } from '@/components/pack/triplist/triplist';
import { pluralKey, ICON } from '@/components/pack/tripShared';
import { DiffMark, DIFF_MARK_CSS, crowdWord } from '@/components/pack/tripShared';
import { dockFitPadding, dockPadX } from '@/components/pack/mapDockShape';
import { notePanelH } from '@/components/pack/mapnotes/AddMapNote';
import { GeometryPicker, defaultKindFor, findDuplicate, TRIP_HOLD_MIN_ZOOM, AREA_DEFAULT_M } from './GeometryPicker';
import { builtUpShare, lineLengthM, HIKE_MIN_KM, BUILT_UP_MAX } from './builtUpCheck';
import { decimateAnchors } from './gpxImport';
import { MAX_PHOTOS, optimizePhoto } from './photoOptimize';
import { SPACING, interp, calibratedAscent } from './addTripGeo';
import { buildPlanDate, parsePlanDate, type PlanPrecision } from './planDate';
import { ensureElevations, elevAt, missingElevationCount } from './mapProxyClient';
import { PawRating } from './PawRating';
import { TripGradeCard } from './TripGradeCard';
import { gradeFromInputs, type GradePoint, descOk, DESC_MIN_CHARS } from '@/lib/tripGrade';
import { CROWDS, CROWD_EMOJI, type Crowd } from '@/components/pack/packCommunity';
import { MARK_EMOJI, FONT_EMOJI } from '@/components/pack/mapnotes/markEmoji';
import { NOTE_POINTS_TRIP_CAP } from '@/lib/tripPoints';
import { GROUP_KINDS, groupOf, type NoteGroup, type NoteKind } from '@/components/pack/mapnotes/mapNotesData';
import { GROUP_TINT, HAZARD_RED } from '@/components/pack/mapnotes/NotePalette';
import { KindGrid } from '@/components/pack/mapnotes/KindGrid';
import { PLANNING_LIVE } from '@/lib/packFlags';
import {
  missingFields, needsDifficulty,
  type AddTripDraft, type TripGeometry, type ApprovalStatus, type TripNoteRef, type TripState,
  type TravelMode, TRAVEL_MODES,
  readAddDraft, writeAddDraft, clearAddDraft, clearTripNotes, readDraftPhotos, writeDraftPhotos,
} from './addTripModel';
import { TRIP_CATEGORIES, OWN_CHIP, ROADTRIP_ACT, chipsForCategory, chipsOf, otherChips, geometryForCategory, type TripChip } from '@/components/pack/tripCategories';
import { APP_NEW } from '@/lib/packFlags';
import { SysIcon } from '@/components/pack/SysIcon';

const GOLD = T.cardEdge;

/**
 * ── JEDNA FARBA OZNAČENIA V CELOM TOKU (Matej 2026-08-26) ─────────────────────────────────
 *
 * „výbery možností musia byť vizuálnejšie, teraz je to fádne… treba zvoliť jednotnú farbu
 *  označenia — napr zelenú nech je to na prvý pohľad viditeľné."
 *
 * Do teraz bolo „vybraté" zlaté pri 14–22 % krytia — teda tá istá farba, akú má rám panela,
 * doska aj aktívny krok. Na papyruse sa zlatá voľba od zlatého nábytku nedala odlíšiť.
 *
 * ⚠️ JE TO TÁ ISTÁ ZELENÁ, AKÁ ZNAMENÁ „SPLNENÉ" (GROUP_TINT.comment = T.growGreen): splnená
 * možnosť v kroku 2, zelený krok v číselníku aj vybratý chip tu. Jeden význam, jedna farba —
 * dve zelené vedľa seba by boli horšie než jedna.
 *
 * 🟠 FLAG PRE MATEJA: v bežiacom redizajne `/map` nesie „moja voľba a moja akcia" LAPIS
 * (`navGoldSkin.ts`). Zelená sa tým rozširuje zo „splnené" aj na „vybraté", takže v jednom
 * paneli stoja vedľa seba lapisové CTA a zelené chipy. Postavené podľa Matejovho výslovného
 * zadania; ak sa to bude biť, mení sa TENTO token, nie pravidlá po súboroch.
 */
const PICK = T.growGreen;

// JOURNEY = VÝBER, NIE KRESLENIE (Matej 2026-07-29, plany/zadanie-journey-pick-2026-07-29.md).
// `existingTripId` je lokálne rozšírenie AddTripDraft (addTripModel.ts sa needituje) — nesie
// odkaz na magistrálu z HERO_JOURNEYS, aby konvertor v PackMap.tsx vedel, že nemá vytvárať
// nový HeroTrail (viď submitAddTripDraft tam), len označiť existujúci trip ako prejdený.
// `finishTripId` = dopĺňa sa UŽ ULOŽENÝ výlet. Volajúci podľa neho záznam PREPÍŠE namiesto
// toho, aby založil druhý — bez toho by dopísanie náročnosti vyrobilo dvojča tej istej trasy.
type LogDraft = AddTripDraft & { existingTripId?: string; finishTripId?: string; finishFromPlan?: boolean; finishReroute?: boolean };

export type AddTripLogProps = {
  /** Pre GeometryPicker — duchovia existujúcich trás + kontrola duplicity (§5.3) a submit-time
   *  poistku (findDuplicate, kontrakt §2.3). */
  allTrails: HeroTrail[];
  /** firstName z usePackIdentity — zapisuje sa do draftu (`authorName`). */
  authorName: string;
  myDogs: { id: string; name: string; photo?: string | null; deceased?: boolean }[];
  /** Účet má len ZOSNULÝCH psov (t-bezpsa) — namiesto „pridaj psa" ponuka MÁM ZÁUJEM. */
  /** false = zlyhal zápis (napr. plná kvóta) — formulár zostane otvorený, ukáže chybu. */
  onSubmit: (draft: AddTripDraft) => boolean;
  /**
   * ── PREJDENÝ PLÁN (Matej 2026-08-25) ──────────────────────────────────────────────────
   * „po prejdení tejto trasy sa tento trip musí otvoriť v tripflowe ako pre zápis, ale už
   *  bude mať predvyplnenú trasu (možnosť opraviť, ainubis sa opýta či to sedelo s plánom)."
   *
   * Ide o ten istý `finishTrail`, len s INÝMI pravidlami než dopĺňanie konceptu:
   * kroky 1–2 sa NEZAMYKAJÚ (trasa sa smie opraviť, značky sa pichajú teraz, keď tam človek
   * naozaj bol), štartuje sa na kroku 1 a dátum sa prepisuje na DNEŠOK — plán mohol byť na
   * sobotu a šlo sa v nedeľu.
   */
  fromPlan?: boolean;
  /**
   * ── ÚPRAVA TRASY / TYPU (Matej 11. 10. 2026) ──────────────────────────────────────────
   * Autor už zapísaného (aj schváleného) výletu si ho prekreslí sám — napr. návštevu na prechádzku
   * s trasou. Ide o ten istý `finishTrail`, ale: kroky 1–2 sú ODOMKNUTÉ (trasa aj typ sa smú meniť),
   * dátum ostáva pôvodný (nie dnešok), plán sa nepýta „sedelo to?" a NÁZOV je zamknutý
   * (po schválení ho mení len DOGYPT). Zápis robí PackMap vetvou `finishReroute`, slug ostáva.
   */
  reroute?: boolean;
  onClose: () => void;
  /**
   * NÁVRAT ZO ŠÍPKY NA PRVEJ OBRAZOVKE = O KROK SPÄŤ, NIE VON (Matej 2026-08-28:
   * „ked dam z aktivity šípku dozadu da ma na mapu a nie na ADD! oprav").
   *
   * Výber aktivity je DRUHÁ obrazovka toku — pred ňou stojí popup „čo pridávam" (AddTripEntry).
   * Šípka tu volala `onClose`, takže jediné, čo človek na prvej obrazovke rozhodol (VÝLET vs.
   * PODUJATIE vs. ODKAZ), sa nedalo zmeniť inak než zavretím celého pridávania a novým klikom
   * na PRIDAŤ. Odkedy je šípka na oboch obrazovkách na tom istom mieste, vyzerá to navyše ako
   * pokazený návrat, nie ako východ.
   * ⚠️ Nepovinné zámerne: keď sa sprievodca otvorí bez popupu (doplnenie konceptu, prejdený
   * plán, deep link), nie je kam sa vracať a šípka ostáva východom.
   */
  onBackToEntry?: () => void;
  /** PackMap.tsx:246 `placeholderFor()` — rovnaký prop ako AddTripPlan, len tu slúži ako
   *  fallback pokým autor nenahrá vlastnú fotku (row 10) — akonáhle je aspoň jedna, nahrádza ju. */
  placeholderFor: (actIds: string[] | undefined, seed: string) => string;
  /** Mapa žije v PackMap.tsx — GeometryPicker ju nevytvára, len dostane ref (kontrakt §2). */
  mapRef: MutableRefObject<LeafletMap | null>;
  /**
   * Panel stojí VEDĽA mapy (PC), nie cez celú obrazovku. Púšťa sa ďalej do lišty kreslenia,
   * ktorá sa podľa toho odsadí — inak by na PC ležala na tomto formulári.
   */
  /**
   * VÝCHODISKO Z PRSTA (rez C) — bod z dlhého stlačenia. Stane sa PRVOU KOTVOU trasy
   * hneď po výbere aktivity, takže krok „nájdi miesto" odpadá. Bez neho sa formulár
   * správa presne ako doteraz.
   */
  seedPoint?: { lat: number; lon: number } | null;
  /**
   * KTORÝ KROK PRÁVE VLASTNÍ MAPU.
   *
   * `draw`  — krok 1, kreslí sa trasa. Existujúce trasy sa na mape stlmia, nech je vidno tú,
   *           ktorá práve vzniká (Matej 2026-08-23: „keď kreslím, musia zmiznúť už vytvorené
   *           trasy, resp. musia ešte viac vyblednúť").
   * `notes` — krok 2, na hotovú trasu sa pichajú odkazy. Mapa ostáva obrazovkou (Matej: „ten
   *           bude opäť na mape, nie prostredie krokov"), ale okolité trasy sa vrátia — sú
   *           to orientačné body pre to, kde parkoval.
   * `off`   — formulár je obrazovkou.
   *
   * Na mobile podľa toho PackMap formulár schová; na PC panel stojí vedľa mapy a schovávať
   * netreba, stlmenie trás však platí rovnako.
   */
  onMapPhase?: (phase: 'off' | 'draw' | 'notes') => void;
  /**
   * ── NAKRESLENÁ TRASA SA HLÁSI HORE (Matej 2026-08-25) ─────────────────────────────────
   *
   * „musí tu platiť zásada: akonáhle je trasa nakreslená, celý tripflow musí byť ona
   *  stredobod a nie krajina ako na začiatku."
   *
   * Bez tohto rámovali mapu DVAJA: `FitBounds` v PackMap (hranica SR) a sprievodca (trasa).
   * Pri každom prechode na mapu sa `addMapPhase` prepol, `FitBounds` sa tým prebudil a bežal
   * PO sprievodcovi — takže krajina zakaždým prepísala trasu. Vyzeralo to ako náhodné
   * odzoomovanie; bolo to poradie efektov.
   * Riešenie nie je tretie rámovanie, ale JEDEN VLASTNÍK: kým existuje trasa, `FitBounds`
   * mlčí a výrez patrí sprievodcovi.
   */
  onHasRoute?: (has: boolean) => void;
  /**
   * KROK 2 — ODKAZY NA TRASU. Nič nové sa nevymýšľa: volá sa existujúci vstup zápisov do
   * mapy (`mapnotes/`, tabuľka `map_notes`), len ho vyvolá sprievodca namiesto dlhého
   * stlačenia. Väzba na výlet sa NEUKLADÁ — odvodzuje sa zo súradnice (mapNotesGeo.ts),
   * takže to neprežíva ani nerozbíja premenovanie slugu.
   */
  /**
   * ── DOPĹŇANIE KONCEPTU (2026-08-25) ───────────────────────────────────────────────────
   *
   * Uložený výlet, ktorému chýbajú povinné polia. Sprievodca sa otvorí rovno v kroku 3
   * s vyplneným tým, čo už vieme, a kroky 1–2 sú zamknuté.
   *
   * ⚠️ TRASA SA V TOMTO REŽIME NEUPRAVUJE ZÁMERNE. `HeroTrail.path` je ODVODENÁ stopa
   * (snapPath), nie kotvy — tie sa pri zápise nezachovávajú. Pustiť do nej editor by
   * znamenalo mazať bod po bode zo stoviek snapnutých bodov namiesto z kotiev, teda pravý
   * opak toho, čo dvojvrstvový model chráni (viď `TripGeometry` v addTripModel.ts).
   */
  finishTrail?: HeroTrail | null;
  /**
   * MAGISTRÁLA NA PREVZATIE (Matej 5. 10. 2026: „človek nemusí klikať trasu, lebo už je").
   * Sprievodca sa otvorí ako zápis viacdňovej túry s touto magistrálou už vybranou — ten istý
   * stav, aký by si človek doklikal cez „vybrať magistrálu", len bez hľadania.
   */
  presetJourneyId?: string;
  /** `kind` = druh vybraný ešte pred ťuknutím do mapy (mriežka v kroku 2); bez neho sa
   *  použije prvý druh skupiny, teda pôvodné správanie. */
  onPlaceNote?: (group: NoteGroup, kind?: NoteKind) => void;
  /**
   * Značky zapichnuté počas TOHTO pridávania. Krok 4 ich len ZHRNIE, needituje —
   * nebezpečenstvo má odteraz jediné miesto, a je ním mapa.
   */
  placedNotes?: TripNoteRef[];
  /**
   * Značky, ktoré k upravovanému výletu UŽ patria (parkovisko, upozornenia, tipy — aj od iných
   * autorov, väzba je zo súradnice, viď `mapNotesGeo.ts`). Len na čítanie: krok 2 podľa nich
   * netvrdí „nie je", ale za ne neponúka body (tie nesie `placedNotes` = čo sa označilo TERAZ).
   */
  existingNotes?: TripNoteRef[];
  /**
   * Zmazanie značky z chipu v zhrnutí kroku 2 (Matej 2026-08-24). Ide tou istou cestou ako
   * mazanie z mapy — bez toho by chip mohol zmiznúť zo zoznamu, ale značka by na mape ostala.
   */
  onRemoveNote?: (id: string) => void;
  /**
   * ČLOVEK PRÁVE UKAZUJE MIESTO ZNAČKY. Panel kroku 2 vtedy ustúpi — mapa musí byť voľná
   * a lišta „ukáž miesto" (`.mnp-bar`) stojí presne tam, kde inak sedí dolný panel.
   */
  notePlacing?: boolean;
};

// Aktivita taxonómia — lokálna kópia, rovnaká zavedená duplikačná konvencia ako AddTripPlan.tsx
// (komentár tam vysvetľuje prečo: PackMap.tsx má rovnaký zoznam, needituje sa, nič z neho nie
// je exportované).
// ⚠️ VYSVETLIVKU MÁ KAŽDÁ DLAŽDICA, NIE LEN POSLEDNÁ (Matej 2026-08-23: „k výberom aktivity
// musí byť vysvetlivka"). Nie je to ozdoba: voľba aktivity rozhoduje o tom, ČO sa bude na mape
// kresliť — trasa, jeden bod alebo vodná plocha (tabuľka ACTIVITY_GEOMETRY v GeometryPicker) —
// a to sa človek dovtedy dozvedel až v kroku 1, keď mu mapa sama ponúkla iné nástroje, než
// čakal. Kľúč je odvodený od `id`, takže nová aktivita bez vety spadne na prázdno, nie na
// cudzí text.
// ── TRI KATEGÓRIE, JEDEN ZDROJ (2026-08-31) ─────────────────────────────────────────────
// Sedem dlaždíc zaniklo — zoznam žije v `components/pack/tripCategories.ts` spolu s tým,
// ktoré staré aktivity do ktorej kategórie patria a akú má kategória geometriu. Tu ostal
// len tvar, ktorý čaká mriežka dlaždíc.
/**
 * ── KTORÉ KATEGÓRIE ZAČÍNAJÚ OTÁZKOU, NIE MAPOU (Matej 1. 9. 2026) ────────────────────────
 *
 * „ideme ladiť ACTIVITY trip flow… postup ako pri VISIT."
 *
 * Pri TURISTIKE je mapa samovysvetľujúca — turistika JE trasa. Pri návšteve aj pri aktivite
 * človek ešte netuší, čo ide zapisovať, a pokyn „klikom označ oblasť" dostane na miesto, ktoré
 * nepomenoval. Preto ide chip PRED mapu.
 *
 * 🔑 PRI AKTIVITE MÁ TEN CHIP AJ DRUHÚ ÚLOHU: určuje TVAR výletu (bicykel a beh trasa, SUP
 *    okruh), takže odpoveď z tejto obrazovky rovno nastaví, čo sa na mape kreslí. Bez nej by
 *    sa tvar prepínal ručne o obrazovku ďalej.
 *
 * ⚠️ JEDEN ZOZNAM. To isté rozhodnutie čítajú tri miesta (prvý krok, poradie krokov, dlaždica
 *    bez vidlice pri návšteve) — tri podmienky `id === '…'` by sa pri štvrtej kategórii
 *    rozišli.
 */
const CHIP_FIRST: readonly string[] = ['visit', 'activity'];

// ⚠️ Emoji ani poradie sa TU nemenia — meň ich v `tripCategories.ts`, inak sa filter,
// plán a článok znova rozídu (do 27. 8. mal plán pri nocľahu ⛺ tam, kde filter 💤).
const ACTIVITIES: Array<{ id: string; label: string; emoji: string; dataId: string }> =
  TRIP_CATEGORIES.map((c) => ({ id: c.id, label: c.label, emoji: c.emoji, dataId: c.dataId }));
const ACT_BY_ID: Record<string, (typeof ACTIVITIES)[number]> = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a]));

// Dve možnosti v rozbalenej dlaždici. `mode` je hodnota do `pickActivity`, `key` predpona
// i18n kľúčov (`mode.walked` + `mode.walkedSub`) — kľúče sa NEPREMENÚVAJÚ, tabuľka ich len
// prestáva mať opísané dvakrát v JSX.
const MODE_CHOICES: Array<{ mode: 'walked' | 'planned'; key: 'walked' | 'planned'; emoji: string }> = [
  { mode: 'walked', key: 'walked', emoji: '✅' },
  { mode: 'planned', key: 'planned', emoji: '🗓️' },
];

// §4.3 riadok 4: Náročnosť a povrch má LEN HIKE (Matej 2026-08-31; do vtedy aj SPORT). Lokálna kópia
// množiny `HIKE_LIKE` tu stála do 27. 8. 2026 — dnes to hovorí `needsDifficulty()`
// z addTripModel.ts nad príznakom pri kategórii, teda tá istá veta na jednom mieste.
const DIFF_OPTIONS = ['Easy', 'Moderate', 'Hard', 'Odyssey'] as const;
// terrain — lokálna kópia SURFACE_VOCAB (PackMap.tsx, needituje sa/needituje sa exportovať).
const TERRAIN_OPTIONS = [
  // 🌲 → 👣 (matrica 24. 8. 2026): strom nesie SCENÉRIU `Forest` o pár riadkov nižšie,
  // tu ide o povrch pod labkami. Zhoda s `TAG_EMOJI['Forest path']` je zámer.
  { id: 'forest', emoji: '👣', label: 'Forest path' },
  { id: 'asphalt', emoji: '🛣️', label: 'Asphalt' },
  { id: 'rocky', emoji: '🪨', label: 'Rocky' },
] as const;
// tags — scenéria, ODDELENÁ od terrain (surface má vlastné pole `surface`, viď addTripModel.ts
// komentár „PRAVIDLO PRE VŠETKY VRSTVY"). PackMap.tsx TAG_VOCAB miešal scenériu + surface do
// jedného radu (bolo to pre FILTER chipy, kde to malo zmysel); tu majú tags a terrain oddelené
// polia, tak dávame do tag-chipov len scenériu, nie duplicitu terrain dropdownu.
// ⚠️ `label` je HODNOTA UKLADANÁ DO DB (chip na mape sa podľa nej filtruje) — neprekladá sa.
// Zobrazený text ide cez `id` a slovník; kľúč nesmie byť odvodený z labelu, lebo „Lake/Reservoir"
// má v sebe lomku a medzery.
const TAG_OPTIONS: Array<{ id: string; label: string; emoji: string; sys?: string; fb?: string }> = [
  { id: 'mountains', label: 'Mountains', emoji: '🏔️' }, { id: 'forest', label: 'Forest', emoji: '🌲' },
  { id: 'lake', label: 'Lake/Reservoir', emoji: '🔵' }, { id: 'river', label: 'River', emoji: '🌀' },
  { id: 'view', label: 'View', emoji: '👁️' }, { id: 'meadow', label: 'Meadow', emoji: '🌼' },
  { id: 'sunset', label: 'Sunset', emoji: '🌅' },
  // TIEŇ (Matej 2026-08-24) — dve hodnoty, nie škála. Musí sedieť s `TAG_VOCAB`/`TAG_EMOJI`
  // v `PackMap.tsx`, inak sa tag zapíše a filter ho neponúkne.
  { id: 'shade', label: 'Shade', emoji: '⛱️' }, { id: 'noshade', label: 'No shade', emoji: '🌡️' },
  // UNIKÁT (Matej 2026-11-22): „tag na unikát… unikátny výhľad, socha, skala…" — miesto, kvôli
  // ktorému sa oplatí zísť z trasy. Rovnaký mechanizmus ako ostatné tagy (pole `tags`, hodnota
  // `label` ide do DB, text cez `pack.map.tagLabel.unique`, `fb` = EN pre jazyky bez kľúča).
  // `sys` = systémová samolepka v appke; zatiaľ `iskra`, vymení sa po dokreslení vlastnej.
  { id: 'unique', label: 'Unique', emoji: '✨', sys: 'unikat', fb: 'Unique spot' },
];

/**
 * ── ZNAČKY × PODMIENKY — JEDEN ZOZNAM, DVA RADY (nákres 1. 9. 2026) ─────────────────────
 * „Čo tam bolo" (les, hory, jazero…) a „ako tam bolo" (západ, tieň) sú dva druhy odpovede
 * a v jednom rade deviatich chipov splývali. Delí sa PODĽA VÝZNAMU, nie podľa poľa: obe
 * skupiny sa naďalej ukladajú do `tags`, takže filter na mape ani karta o rozdelení nevedia.
 * ⚠️ Zoznam ostáva JEDEN (`TAG_OPTIONS`) — dva ručne písané by sa rozišli pri prvom pridaní.
 */
const COND_TAG_IDS = new Set(['sunset', 'shade', 'noshade']);
const SCENE_TAGS = TAG_OPTIONS.filter((x) => !COND_TAG_IDS.has(x.id));
const COND_TAGS = TAG_OPTIONS.filter((x) => COND_TAG_IDS.has(x.id));
const TAG_IDS = new Set(TAG_OPTIONS.map((x) => x.id));

// State (krajina) — lokálna kópia ADD_COUNTRY_OPTIONS/ISO2_LABEL (PackMap.tsx:117-121),
// needituje sa a nič z neho nie je exportované, rovnaká duplikačná konvencia ako vyššie.
const COUNTRY_OPTIONS = ['sk', 'cz', 'at', 'hu', 'pl', 'de', 'ch', 'it', 'si', 'fr'] as const;
// ⚠️ NÁZVY KRAJÍN SA NEPÍŠU RUČNE. Tu stál zoznam natvrdo po anglicky, takže pod slovenským
// nadpisom KRAJINA svietilo „Slovakia" — tá istá chyba ako pri názvoch aktivít 23. 8. ráno.
// `countryLabel(iso, lang)` ide cez `Intl.DisplayNames`, teda pokrýva všetkých 18 jazykov
// bez jediného kľúča v slovníku.


// Počiatočná prázdna geometria — `defaultKindFor(activity,'log')` je vždy TABUĽKOVÝ default
// z ACTIVITY_GEOMETRY (nie najvoľnejší ako pri pláne — §5: log = „čo si skutočne prešiel").
// ⚠️ `chip` = hlavný chip kroku „Čo sme robili". Pri AKTIVITE ním určuje tvar bicykel (trasa),
// beh (trasa) a SUP (okruh) — Matej 1. 9. 2026. Bez neho platí tvar kategórie.
/**
 * ── DLAŽDICE „ČO ZAPISUJEŠ?" — ŠTÍTKY A KRESBA (Matej 11. 10. 2026) ───────────────────────
 * Nákres `plany/nakres-zapis-typ-a-ine-2026-10-11.html`. Štítok je kľúč `tileTag.*`, kresba
 * ukazuje tvar z `tripCategories.ts` (hike = trasa · activity = trasa/okruh · visit = okruh).
 */
/** APP_NEW: ikonka dlaždice výberu typu zápisu z továrne (hárok B, Čo zapisuješ). Web ostáva na emoji z `tripCategories.ts`. */
const TILE_SYS: Record<string, string> = { hike: 'typ-turistika', activity: 'typ-aktivita', visit: 'typ-navsteva' };
const TILE_TAGS: Record<string, string[]> = {
  // APP_NEW: tretí štítok „značené chodníky“ (Matej 22. 11. 2026, nákres zapis-typ-animacia-v2); web ostáva na dvoch.
  hike: APP_NEW ? ['km', 'noCity', 'marked'] : ['km', 'noCity'],
  activity: ['nature', 'city', 'anyLen'],
  visit: ['nature', 'city', 'onePlace'],
};
const SK_P = T.tripPurple;
// Jedna hrúbka čiary (2), jeden rozmer plátna (80×56) a jedna veľkosť kruhu oblasti (r 14) vo
// všetkých troch kresbách — hike = plynulá trasa so štartom a cieľom, activity = trasa ALEBO
// oblasť, visit = jeden bod s prerušovaným kruhom (Matej 10. 11. 2026: „dá sa to lepšie").
const SK_W = 2;
const SK_DOT = { fill: '#FFF', stroke: SK_P, strokeWidth: SK_W } as const;
const SK_LINE = { fill: 'none', stroke: SK_P, strokeWidth: SK_W, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const SK_AREA = { fill: `rgba(${T.tripPurpleRGB},0.12)`, stroke: SK_P, strokeWidth: SK_W, strokeDasharray: '3 3', strokeLinecap: 'round' } as const;
const SK_BOX = { width: 64, height: 45, viewBox: '0 0 80 56' } as const;
const TILE_SKETCH: Record<string, JSX.Element> = {
  hike: (
    <svg {...SK_BOX}>
      <path d="M10 46 C16 36 20 26 28 26 C38 26 38 38 48 36 C56 34 58 22 66 16" {...SK_LINE} />
      <circle cx={10} cy={46} r={4} fill={SK_P} />
      <circle cx={28} cy={26} r={3} {...SK_DOT} />
      <circle cx={48} cy={36} r={3} {...SK_DOT} />
      <path d="M66 16 V4 L76 8 L66 12" {...SK_LINE} fill={SK_P} />
    </svg>
  ),
  activity: (
    <svg {...SK_BOX}>
      <path d="M8 44 C14 34 18 30 24 32 C30 34 32 28 36 24" {...SK_LINE} />
      <circle cx={8} cy={44} r={4} fill={SK_P} />
      <circle cx={24} cy={32} r={3} {...SK_DOT} />
      <circle cx={60} cy={28} r={14} {...SK_AREA} />
      <circle cx={60} cy={28} r={3} fill={SK_P} />
    </svg>
  ),
  visit: (
    <svg {...SK_BOX}>
      <circle cx={60} cy={28} r={14} {...SK_AREA} />
      <circle cx={60} cy={28} r={4} fill={SK_P} />
    </svg>
  ),
};

/**
 * ── APP_NEW: ANIMOVANÁ KRESBA NA DLAŽDICI VÝBERU TYPU (Matej 22. 11. 2026, variant A) ─────
 * Nákres `plany/nakresy/zapis-typ-animacia-v2-2026-11-22/index.html`. Časová os je z nákresu
 * (jedna slučka 5,8 s, po 4,9 s vyblednutie), ale beží v CSS keyframes, nie v rAF: kresba má
 * pevný viewBox 120×100 a vyplní pravú voľnú plochu bloku (meet). Turistika = 7 ťukov a fajka ·
 * Aktivita = trasa a okruh naraz a fajka · Návšteva = ťuk, prerušovaný okruh, fajka.
 * Bez pohybu (`prefers-reduced-motion`) ostáva posledný snímok — základný štýl JE posledný snímok.
 */
const TA_LOOP = 5.8;
const TA_HOLD = 4.9;
const TA_FADE = 0.45;
const TA_OUT = 'cubic-bezier(.33,1,.68,1)';
const TA_BACK = 'cubic-bezier(.34,1.56,.64,1)';
const TA_W = 120;
const TA_Z = { x: 6, y: 6, w: 108, h: 88 };
type TaStop = [number, string, string?];
function buildTileAnim(): { svg: Record<string, JSX.Element>; css: string } {
  const css: string[] = [];
  const pct = (sec: number) => `${Math.min(100, (sec / TA_LOOP) * 100).toFixed(2)}%`;
  const kf = (name: string, stops: TaStop[]) => {
    const all: TaStop[] = [...stops];
    if (all[0][0] > 0) all.unshift([0, all[0][1], all[0][2]]);
    if (all[all.length - 1][0] < TA_LOOP) all.push([TA_LOOP, all[all.length - 1][1]]);
    css.push(`@keyframes ${name}{${all.map(([sec, props, ease]) => `${pct(sec)}{${props}${ease ? `animation-timing-function:${ease};` : ''}}`).join('')}}`);
  };
  const names: string[] = [];
  const mk = (kind: 'hike' | 'activity' | 'visit'): JSX.Element => {
    let n = 0;
    const cls = (stops: TaStop[]) => { const id = `ta-${kind}-${n++}`; kf(id, stops); names.push(id); return id; };
    const P = (x: number, y: number): [number, number] => [TA_Z.x + x * TA_Z.w, TA_Z.y + y * TA_Z.h];
    const segs: JSX.Element[] = [];
    const rest: JSX.Element[] = [];
    const tap = (p: [number, number], t0: number, first: boolean, key: string) => {
      const rid = cls([[t0, 'opacity:0;transform:scale(1);'], [t0 + 0.01, 'opacity:.85;transform:scale(1);', TA_OUT], [t0 + 0.6, 'opacity:0;transform:scale(5);']]);
      const did = cls([[t0 + 0.06, 'transform:scale(0);', TA_BACK], [t0 + 0.34, 'transform:scale(1);']]);
      rest.push(<circle key={`${key}r`} className={`ta ta-rip ${rid}`} cx={p[0]} cy={p[1]} r={5} />);
      rest.push(<circle key={`${key}d`} className={`ta ta-dot${first ? ' first' : ''} ${did}`} cx={p[0]} cy={p[1]} r={first ? 6 : 5} />);
    };
    const seg = (a: [number, number], b: [number, number], t0: number, k: number, key: string) => {
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1];
      const c = [mx - dy * 0.22 * k, my + dx * 0.22 * k];
      const id = cls([[t0, 'stroke-dashoffset:1;', TA_OUT], [t0 + 0.32, 'stroke-dashoffset:0;']]);
      segs.push(<path key={key} className={`ta-ln ${id}`} pathLength={1} d={`M${a[0].toFixed(1)} ${a[1].toFixed(1)} Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`} />);
    };
    const area = (c: [number, number], R: number, t0: number, d: number) => {
      const aid = cls([[t0, 'transform:scale(0);', TA_OUT], [t0 + d, 'transform:scale(1);']]);
      const hid = cls([[t0, 'opacity:0;transform:translateX(0px);'], [t0 + 0.01, 'opacity:1;transform:translateX(0px);', TA_OUT], [t0 + d, `opacity:1;transform:translateX(${R.toFixed(1)}px);`], [t0 + d + 0.34, `opacity:1;transform:translateX(${R.toFixed(1)}px);`], [t0 + d + 0.35, `opacity:0;transform:translateX(${R.toFixed(1)}px);`]]);
      rest.push(<circle key="ar" className={`ta ta-area ${aid}`} cx={c[0]} cy={c[1]} r={R} />);
      rest.push(<circle key="hn" className={`ta ta-hnd ${hid}`} cx={c[0]} cy={c[1]} r={5} />);
    };
    const check = (p: [number, number], t0: number) => {
      const id = cls([[t0, 'transform:scale(0);', TA_BACK], [t0 + 0.3, 'transform:scale(1);']]);
      rest.push(
        <g key="ck" transform={`translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})`}>
          <g className={`ta ta-chk ${id}`}><circle r={13} /><path d="M-6 0 l4.2 4.4 l7.6-8.6" /></g>
        </g>,
      );
    };
    if (kind === 'hike') {
      const pts = ([[.04, .94], [.18, .60], [.34, .80], [.50, .40], [.66, .62], [.80, .24], [.95, .06]] as const).map(([x, y]) => P(x, y));
      const T = (i: number) => 0.35 + i * 0.42;
      for (let i = 1; i < pts.length; i++) seg(pts[i - 1], pts[i], T(i) + 0.05, i % 2 ? 1 : -1, `s${i}`);
      pts.forEach((p, i) => tap(p, T(i), i === 0, `t${i}`));
      const ck = P(.94, .86);
      check([Math.min(ck[0], TA_W - 16), ck[1]], T(6) + 0.55);
    } else if (kind === 'activity') {
      const pts = ([[.04, .94], [.14, .46], [.27, .76], [.38, .22]] as const).map(([x, y]) => P(x, y));
      const T = (i: number) => 0.35 + i * 0.5;
      const c = P(.74, .52), R = Math.min(.5 * TA_Z.h, .27 * TA_Z.w);
      for (let i = 1; i < pts.length; i++) seg(pts[i - 1], pts[i], T(i) + 0.05, i % 2 ? 1 : -1, `s${i}`);
      area(c, R, T(0) + 0.3, T(3) - T(0));
      pts.forEach((p, i) => tap(p, T(i), i === 0, `t${i}`));
      tap(c, T(0), true, 'tc');
      check([Math.min(c[0] + R * 0.72, TA_W - 18), Math.max(c[1] - R * 0.72, 18)], T(3) + 0.7);
    } else {
      const c = P(.5, .52), R = Math.min(.5 * TA_Z.h, .46 * TA_Z.w);
      area(c, R, 0.65, 1.3);
      tap(c, 0.35, true, 'tc');
      check([Math.min(c[0] + R * 0.72, TA_W - 18), Math.max(c[1] - R * 0.72, 18)], 2.25);
    }
    return (
      <svg viewBox={`0 0 ${TA_W} 100`} preserveAspectRatio="xMidYMid meet" focusable="false">
        <g className="ta-root">{segs}{rest}</g>
      </svg>
    );
  };
  const svg = { hike: mk('hike'), activity: mk('activity'), visit: mk('visit') };
  kf('ta-fade', [[TA_HOLD, 'opacity:1;'], [TA_HOLD + TA_FADE, 'opacity:0;']]);
  return {
    svg,
    css: `${css.filter((x) => x.startsWith('@keyframes')).join('\n')}
@media (prefers-reduced-motion:no-preference){
.ta{animation-duration:${TA_LOOP}s;animation-iteration-count:infinite;animation-timing-function:linear;animation-fill-mode:both;}
.ta-ln{animation-duration:${TA_LOOP}s;animation-iteration-count:infinite;animation-timing-function:linear;animation-fill-mode:both;}
.ta-root{animation:ta-fade ${TA_LOOP}s linear infinite;}
${names.map((id) => `.${id}{animation-name:${id};}`).join('')}
}`,
  };
}
const TILE_ANIM = APP_NEW ? buildTileAnim() : null;

function emptyGeometryFor(activity: string, multiDay = false, chip?: string): TripGeometry {
  const kind = defaultKindFor(activity, 'log', multiDay, chip);
  if (kind === 'point') return { kind: 'point', center: undefined as unknown as LatLngTuple };
  if (kind === 'area') return { kind: 'area', center: undefined as unknown as LatLngTuple, radiusM: 0 };
  return { kind: 'route', path: [], snapped: false };
}

// Fotky — base64, lokálna kópia optimizePhoto/handleAddPhotos (PackMap.tsx ~1621-1663).
// Vlna 2 preklopí na Cloudinary upload (§9 zadania „Fotky ... ako dnes, base64").
// TRIP PACK — rovnaký lokálny wrapper ako AddTripPlan.tsx `CompanionAvatarsOnly` (§4.3 riadok 8
// „rovnaký ako v pláne"). CompanionPicker sa needituje (§4.2/§14), takže je to znova len scoped
// CSS obal nad tou istou komponentou — CompanionAvatarsOnly z AddTripPlan.tsx nie je exportovaná,
// preto lokálna kópia (`.atl-` prefix, aby sa CSS nebilo s `.att-` variantom, ak by obe niekedy
// žili v DOM naraz).
/**
 * ── JEDEN PES = ŽIADNY RAD NA VÝBER (Matej 1. 9. 2026) ──────────────────────────────────────
 * „nechápem pri edite je udaje o psovi… pri detaile tripu/edite to by som dal asi preč."
 * Z nákresu vybral variant, ktorý CELÝ blok NEZRUŠÍ — len ho stíši. `CompanionPicker` totiž
 * nie je len o psoch: vie pridať aj ĽUDÍ voľným textom, a tí sa nikam inak zapísať nedajú.
 * Pri jednom psovi appka pozná odpoveď sama (ten istý pes, zakaždým) — pýtať sa na ňu znamená
 * pýtať sa na zrejmé. Rad psích avatarov sa preto vôbec nekreslí a pes sa ticho zapíše cez
 * `crewSeededRef` efekt vyššie (ten beží nezávisle od toho, čo sa tu vykreslí — nie je
 * podmienený tým, že táto komponenta pošle prvý zápis). Ostáva len riadok na PRIDANIE
 * ĎALŠIEHO človeka — to appka odvodiť nevie.
 * Pri DVOCH a viacerých psoch výber naozaj rozhoduje (s ktorým psom si šiel) — tam ostáva
 * pôvodný `CompanionPicker` bezo zmeny.
 * ⚠️ Prázdny `myDogs` (0) NIE JE „jeden pes" — môže byť len ešte nenačítaný zoznam (§ zadania),
 * takže sa nesmie tváriť ako kompaktný variant. Podmienka je preto presne `=== 1`.
 */
function CompanionAvatarsOnly(props: {
  myDogs: { id: string; name: string; photo?: string | null; deceased?: boolean }[];
  selected: Companion[];
  onChange: (next: Companion[]) => void;
}) {
  const { myDogs, selected, onChange } = props;
  // Zosnulý pes sa tu neschováva — ako jediný vo výbere musí byť vidno a dať sa označiť.
  if (myDogs.length === 1 && !myDogs[0].deceased) {
    return (
      <div className="atl-companions">
        <style>{COMPANION_CSS}</style>
        <SoloCompanionAdd dog={myDogs[0]} selected={selected} onChange={onChange} />
      </div>
    );
  }
  return (
    <div className="atl-companions">
      <style>{COMPANION_CSS}</style>
      <CompanionPicker myDogs={myDogs} selected={selected} onChange={onChange} />
      <MemberSearchRow selected={selected} onChange={onChange} />
    </div>
  );
}

/**
 * ── UKAZOVATEĽ PRÍBEHU (Matej 15. 10. 2026) ────────────────────────────────────────────
 * „počítadlo znakov… ak napíše málo, text červený a výzva napíš viac, nech je tvoj výlet
 *  užitočnejší pre komunitu, potom oranžová pridaj ešte niečo… a potom super, máš pochvalu
 *  za snahu, komunita bude vďačná!"
 * Zelená = ten istý prah, aký dáva bod za popis v známke (`descOk`: 120 znakov alebo 2 vety) —
 * dve rôzne „dosť" by si odporovali o krok ďalej.
 */
const STORY_LOW = 60;
// Oranžová stupňa „ešte kúsok" — medzi `alertRed` a zlatou; v `PACK_THEME` oranžová nie je.
const STORY_MID_INK = '#B7701F';
function StoryMeter({ text }: { text: string }) {
  const t = useT();
  const n = text.trim().length;
  const level = descOk(text) ? 'ok' : n < STORY_LOW ? 'low' : 'mid';
  const color = level === 'ok' ? T.growGreen : level === 'low' ? T.alertRed : STORY_MID_INK;
  return (
    <p className="atl-storymeter" style={{ color }} aria-live="polite">
      <b>{level === 'ok' ? n : `${n}/${DESC_MIN_CHARS}`}</b> · {t(`pack.addTrip.step.storyMeter.${level}`)}
    </p>
  );
}

/** Editor príbehu na celú obrazovku — papyrus bez závoja a rámu, okraj PAGE_AIR, merač nad klávesnicou (`--dia-kb`). */
function StoryEditor({ title, note, onChange, onClose }: { title: string; note: string; onChange: (v: string) => void; onClose: () => void }) {
  const t = useT();
  useKeyboardLift();
  return (
    <div
      className="atl-editor-scrim"
      role="dialog"
      aria-modal="true"
      aria-label={t('pack.addTrip.log.story')}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div className="atl-editor">
        <div className="atl-editor-head">
          <button type="button" className="atl-editor-x" onClick={onClose} aria-label={t('pack.mapNotes.add.close')}><BackIcon /></button>
          <span className="atl-editor-label">{t('pack.addTrip.log.story')}</span>
          <button type="button" className="btn-gold atl-editor-done" onClick={onClose}>
            {t('pack.addTrip.step.editorDone')}
          </button>
        </div>
        {title && <h2 className="atl-editor-title">{title}</h2>}
        <textarea
          className="atl-editor-area"
          value={note}
          autoFocus
          onChange={(e) => onChange(e.target.value)}
          placeholder={t('pack.addTrip.step.storyPlaceholder')}
        />
        <StoryMeter text={note} />
      </div>
    </div>
  );
}

/** Pri viacerých psoch má `CompanionPicker` vlastné pole na meno; člen sa hľadá vo vlastnom riadku. */
function MemberSearchRow({ selected, onChange }: { selected: Companion[]; onChange: (next: Companion[]) => void }) {
  const t = useT();
  const [q, setQ] = useState('');
  const invited = selected.filter((c) => c.key.startsWith(INVITE_KEY_PREFIX));
  return (
    <div style={{ marginTop: 12 }}>
      {invited.length > 0 && (
        <div className="comm-comp-selected" style={{ marginBottom: 8 }}>
          {invited.map((c) => (
            // Ťuknutie na čip ho odoberie — bez znaku ×, ktorý v brande nie je (stráž `check:ikony`).
            <button key={c.key} type="button" className="comm-comp-chip" onClick={() => onChange(selected.filter((x) => x.key !== c.key))} aria-label={t('pack.companions.remove', { name: c.name })}>
              <span className={`comm-comp-chip-av${c.photo ? '' : ' ph'}`} style={c.photo ? { backgroundImage: `url('${sizedUrl(c.photo, 96)}')` } : undefined}>
                {c.photo ? '' : c.name.charAt(0).toUpperCase()}
              </span>
              <b>{c.name}</b>
            </button>
          ))}
        </div>
      )}
      <input className="atl-input comm-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('pack.addTrip.step.findMember')} />
      <MemberSuggest q={q} selected={selected} onPick={(c) => { onChange([...selected, c]); setQ(''); }} />
      <InviteNote selected={selected} />
    </div>
  );
}

/**
 * ── ČLEN DOGYPTU V POLI „KTO BOL S TEBOU" (Matej 15. 10. 2026) ────────────────────────────
 * „bola tu so mnou kamoška Alenka s Ellie, je jedna z prvých v DOGYPTe… dá sa tu označiť?"
 * Písanie mena (alebo mena psa) od dvoch znakov ponúkne členov. Vybraný člen je POZVÁNKA
 * (`invite-<uuid>`): výlet sa mu zapíše, až keď ho sám v NOS potvrdí. Enter bez výberu
 * ostáva ako doteraz — meno bez účtu, len text.
 */
function MemberSuggest({ q, selected, onPick }: {
  q: string;
  selected: Companion[];
  onPick: (c: Companion) => void;
}) {
  const t = useT();
  const [hits, setHits] = useState<TripCompanionHit[]>([]);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setHits([]); return; }
    let alive = true;
    const id = window.setTimeout(() => {
      void searchTripCompanions(term).then((h) => { if (alive) setHits(h); });
    }, 250);
    return () => { alive = false; window.clearTimeout(id); };
  }, [q]);
  const taken = new Set(selected.map((c) => c.key));
  const shown = hits.filter((h) => !taken.has(`${INVITE_KEY_PREFIX}${h.userId}`) && !taken.has(`${HUMAN_KEY_PREFIX}${h.userId}`));
  if (shown.length === 0) return null;
  return (
    <ul className="atl-msug" role="listbox" aria-label={t('pack.addTrip.step.memberSuggest')}>
      {shown.map((h) => {
        const name = h.name || t('pack.triplist.fallbackDogyptian');
        return (
          <li key={h.userId}>
            <button
              type="button"
              role="option"
              aria-selected={false}
              onClick={() => onPick({ key: `${INVITE_KEY_PREFIX}${h.userId}`, name, sub: h.dogNames.join(', '), photo: h.avatarUrl })}
            >
              <span className={`atl-msug-av${h.avatarUrl ? '' : ' ph'}`} style={h.avatarUrl ? { backgroundImage: `url('${sizedUrl(h.avatarUrl, 96)}')` } : undefined}>
                {h.avatarUrl ? '' : name.charAt(0).toUpperCase()}
              </span>
              <span className="atl-msug-txt"><b>{name}</b>{h.dogNames.length > 0 && <> · {h.dogNames.join(', ')}</>}</span>
              {h.packNumber != null && <span className="atl-msug-num">#{h.packNumber}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Pod výberom: pozvaný člen musí vedieť, že ešte nič nemá — a autor, že čaká na neho. */
function InviteNote({ selected }: { selected: Companion[] }) {
  const t = useT();
  const names = selected.filter((c) => c.key.startsWith(INVITE_KEY_PREFIX)).map((c) => c.name);
  if (names.length === 0) return null;
  return <p className="atl-field-hint" style={{ marginTop: 8 }}>{t('pack.addTrip.step.inviteNote', { names: names.join(', ') })}</p>;
}

// Kompaktný variant kroku 5 pre jedného psa — chipy pridaných ľudí (rovnaký vzor ako
// `CompanionPicker`, ktorý needitujeme, viď komentár vyššie) + jeden riadok na napísanie mena.
// Vlastný pes v `selected` (kľúč `dog-…`) sa tu nezobrazuje ani neponúka na odobratie — pri
// jednom psovi nie je čo prepínať.
function SoloCompanionAdd({ dog, selected, onChange }: {
  dog: { id: string; name: string; photo?: string | null };
  selected: Companion[];
  onChange: (next: Companion[]) => void;
}) {
  const t = useT();
  const [q, setQ] = useState('');
  const named = selected.filter((c) => !c.key.startsWith('dog-') && !c.key.startsWith(HUMAN_KEY_PREFIX));
  const addTyped = () => {
    const name = q.trim();
    if (!name || selected.some((c) => c.key === `member-${name}`)) return;
    onChange([...selected, { key: `member-${name}`, name }]);
    setQ('');
  };
  const remove = (key: string) => onChange(selected.filter((c) => c.key !== key));
  // ⚠️ PES JE VIDNO AJ PRI JEDNOM (Matej 24. 9. 2026: „minimálne ikonku tam chcem toho psa
  // a nech je označený… riadok nepotrebuje byť taký široký = vie tam svietiť hneď").
  // Prebíja 1. 9. („jeden pes = žiadny rad na výber"): výber sa stále nepýta — pes je
  // predvyplnený (`crewSeededRef`) a svieti OZNAČENÝ v tom istom riadku ako pole na človeka.
  // Ťuknutím sa dá odznačiť (šiel si bez neho) — tá istá pilulka ako v `CompanionPicker`.
  const dogKey = `dog-${dog.id}`;
  const dogOn = selected.some((c) => c.key === dogKey);
  const toggleDog = () => (dogOn
    ? remove(dogKey)
    : onChange([...selected, { key: dogKey, name: dog.name || 'My dog', sub: 'your pack', photo: dog.photo }]));
  return (
    <>
      {named.length > 0 && (
        <div className="comm-comp-selected">
          {named.map((c) => (
            <span key={c.key} className="comm-comp-chip">
              <span
                className={`comm-comp-chip-av${c.photo ? '' : ' ph'}`}
                style={c.photo ? { backgroundImage: `url('${sizedUrl(c.photo, 96)}')` } : undefined}
              >
                {c.photo ? '' : c.name.charAt(0).toUpperCase()}
              </span>
              <b>{c.name}</b>
              <button type="button" onClick={() => remove(c.key)} aria-label={t('pack.companions.remove', { name: c.name })}>×</button>
            </span>
          ))}
        </div>
      )}
      <div className="atl-solo-row">
        <button
          type="button"
          className={`comm-comp-dog${dogOn ? ' on' : ''}`}
          onClick={toggleDog}
          aria-pressed={dogOn}
          aria-label={dog.name || t('pack.companions.myDog')}
        >
          <span className={`comm-comp-dog-av${dog.photo ? '' : ' ph'}`} style={dog.photo ? { backgroundImage: `url('${sizedUrl(dog.photo, 96)}')` } : undefined}>
            {dog.photo ? '' : (dog.name || 'D').charAt(0).toUpperCase()}
          </span>
          <span>{dog.name || t('pack.companions.myDog')}</span>
          {!dogOn && <span className="plus">+</span>}
        </button>
      <div className="comm-comp-searchwrap">
        <div className="comm-comp-searchrow">
          <input
            className="atl-input comm-input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTyped(); } }}
            placeholder={t('pack.addTrip.step.anyoneElse')}
          />
          <button
            type="button"
            className="comm-comp-addbtn"
            onClick={addTyped}
            disabled={!q.trim()}
            aria-label={t('pack.companions.addTyped')}
            title={t('pack.companions.addTyped')}
          >
            +
          </button>
        </div>
      </div>
      </div>
      <MemberSuggest q={q} selected={selected} onPick={(c) => { onChange([...selected, c]); setQ(''); }} />
      <InviteNote selected={selected} />
      <div style={{ marginTop: 12 }}><PackHumansRow selected={selected} onChange={onChange} /></div>
    </>
  );
}

export function AddTripLog({ allTrails, authorName, myDogs, onSubmit, onClose, onBackToEntry, placeholderFor, mapRef, seedPoint, onMapPhase, onHasRoute, onPlaceNote, onRemoveNote, placedNotes, existingNotes, notePlacing, finishTrail, fromPlan, reroute, presetJourneyId }: AddTripLogProps) {
  const paleChrome = useIsPaleChrome();
  // ⚠️ Tento súbor NEBOL preložený vôbec — `t` v ňom doteraz znamenalo lokálnu premennú
  // (text hrozby, položka tagu). Obe sú premenované, inak by prekladač zmizol pod nimi
  // a `t('...')` by volalo string.
  const t = useT();
  /**
   * ⚠️ „3 BODOV" JE ZLE (Matej 2026-08-25: „získavaš 3 body nie 3 bodov! oprav!").
   * Slovenčina má tri tvary (1 bod · 2–4 body · 5+ bodov) a natvrdo napísané „bodov" bolo
   * správne len pri šestke a deviatke. Skloňovanie rieši `pluralKey()` z `tripShared` —
   * ten istý mechanizmus, aký už drží kotvy trasy (`geo.pointsSuffix`). Nezavádza sa druhý.
   */
  const ptsWord = (n: number) => t('pack.addTrip.step.pts' + pluralKey(n), { n });
  const { lang } = useLang();
  // ── krok 0: aktivita ('' = ešte nevybraná, sprievodca sa nezačal) ─────────────────────────
  const [activity, setActivity] = useState('');
  /**
   * ── KROK 0b: PLÁNUJEM / PREŠLI SME TO ───────────────────────────────────────────────────
   *
   * Matej 24. 8. 2026: „pri výbere aktivity chýba ten medzikrok — plánovanie/zapísanie…
   * po kliku na aktivitu sa vysunie dropdown s touto možnosťou a človek musí označiť jednu
   * z možností."
   *
   * ⚠️ VRACIA TO VOĽBU, KTORÁ 22. 8. ZANIKLA — ale na inom mieste a v inom tvare. Vtedy to
   * bola celá obrazovka PRED aktivitou (`TRIP_BLOCKS` v AddTripEntry.tsx) a padla preto, že
   * odpoveď už ležala v dátume o tri polia nižšie. Dátum ju nahradiť nedokázal: dátum je
   * v kroku 4, takže do tej chvíle sprievodca nevie, čo stavia, a texty (aj otázka „ako bola
   * cesta") sa musia rozhodovať naslepo. Tu je to jedno ťuknutie navyše v tom istom geste,
   * ktorým sa aktivita aj tak vyberá.
   *
   * ⚠️ ODTERAZ JE TOTO ZDROJ PRAVDY, NIE DÁTUM. `isPlan` sa počíta z `tripMode`; dátumové
   * pole len dostane `min`/`max` podľa neho, aby si obe strany neodporovali.
   */
  const [tripMode, setTripMode] = useState<TripState | null>(null);
  /**
   * ── ČÍSLA HORE MUSIA VEDIEŤ AJ SPÄŤ HORE (Matej 2026-08-25) ────────────────────────────
   *
   * „ked som bol na kroku 5 a vrátil som sa na krok jedna… nešlo mi kliknúť na číselník hore,
   *  ktorý by ma vrátil na krok 5. Ak z 3–5 kroku kliknem na 1 alebo 2, musí byť možný návrat
   *  cez horné čísla."
   *
   * Číselník bol jednosmerka: `disabled={i + 1 > step}` znamenalo, že po skoku z 5 na 1 sa
   * kroky 2–5 vypli a jediná cesta späť viedla znovu cez celý sprievodca. Pritom človek,
   * ktorý sa na krok 5 UŽ raz dostal, má všetky podmienky splnené — vypínať mu ich je trest
   * za to, že si šiel niečo opraviť.
   *
   * Preto sa pamätá NAJĎALEJ DOSIAHNUTÝ krok, nie aktuálny. Dopredu sa dá len po tento
   * strop — nová obrazovka sa ním preskočiť nedá.
   * ⚠️ Berie do úvahy aj obnovu z autosave: `readAddDraft()` vráti človeka napr. na krok 4,
   * takže strop musí ísť s ním, inak by po obnove nemohol dopredu vôbec.
   */
  /**
   * ⚠️ POKROK SA MERIA POZÍCIOU V PORADÍ, NIE ČÍSLOM KROKU (opravené 1. 9. 2026).
   * Do zavedenia NÁVŠTEVY bolo `STEP_SEQ` vždy rastúce, takže „číslo kroku" a „koľký je
   * v poradí" hovorili to isté. Návšteva začína SEDMIČKOU — s číslami by po prvom ťuknutí
   * platilo `maxStep = 7`, teda „prešiel si všetkými", a celý číselník by sa odomkol naraz.
   */
  const [maxPos, setMaxPos] = useState(0);
  /** aktivita, ktorá má práve otvorený rozbaľovač s voľbou — nie je to ešte výber */
  const [pendingActivity, setPendingActivity] = useState<string | null>(null);
  const [geometry, setGeometry] = useState<TripGeometry>({ kind: 'route', path: [], snapped: false });

  /**
   * KROK SPRIEVODCU (1–5). Ukladá sa aj do zálohy — bez toho obnovený výlet spadne späť na
   * krok 1 a človek kreslí trasu, ktorú už má.
   */
  const [step, setStep] = useState(1);

  // ── polia formulára (kroky 3–5) ───────────────────────────────────────────────────────────
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  // Odkiaľ prišla trasa, keď ju človek nahral ako GPX (27. 9. 2026) — pole `sourceGpx` v modeli
  // stálo od júla, nikto ho neplnil.
  const [sourceGpx, setSourceGpx] = useState<{ app: string; originalName: string } | undefined>(undefined);
  const [dontRemember, setDontRemember] = useState(false);
  // MULTIDAY (Matej 2026-07-29, živý test) — journey je VŽDY viacdňová (End date rovno viditeľné,
  // žiadny toggle); ostatné aktivity multi-day vôbec nemajú, len odkaz naspäť na Journey (§1 popis
  // pri `atl-row2`/hint nižšie).
  const [dateEnd, setDateEnd] = useState('');
  const [countryOverride, setCountryOverride] = useState('');
  const [regionOverride, setRegionOverride] = useState<'' | 'W' | 'C' | 'E'>('');
  const [crowd, setCrowd] = useState<'' | Crowd>('');
  const [diff, setDiff] = useState<'' | 'Easy' | 'Moderate' | 'Hard' | 'Odyssey'>('');
  /**
   * ⚠️ POVRCHOV MÔŽE BYŤ VIAC (Matej 2026-08-25: „ešte by som rád, aby povrch bol
   * multivyberateľný, lebo môže byť viacero povrchov, nie len jeden = chipy").
   * Má pravdu a dáta to čakali: `AddTripDraft.surface` je **pole** od začiatku a generovaný
   * dataset drží `surface?: string[]` — jednoprvkové pole bolo len obmedzenie ovládania,
   * nie modelu. Preto sa mení `<select>` na chipy a nič pod tým.
   */
  const [terrain, setTerrain] = useState<Set<string>>(new Set());
  const [tags, setTags] = useState<Set<string>>(new Set());
  /**
   * ── CHIPY KROKU 4 — „ČO SME TAM ROBILI" (2026-08-31) ──────────────────────────────────
   *
   * Jedna množina pre OBA rady. Rady sú dva len na obrazovke (vlastná kategória viditeľne,
   * ostatné zbalené) — v dátach je to jeden zoznam a pri ukladaní jedno pole `acts`. Dve
   * množiny by si vyžadovali pravidlo, čo sa stane pri prepnutí kategórie, a to pravidlo
   * by po prvej zmene klamalo.
   */
  const [chips, setChips] = useState<Set<string>>(new Set());
  /**
   * HLAVNÉ MIESTO — voľba z kroku „Čo" pri NÁVŠTEVE (Matej 1. 9. 2026, chip je POVINNÝ).
   * ⚠️ NEUKLADÁ SA DO KONCEPTU. Je to jeden z chipov, ktoré už v `chips` ležia — druhé pole
   *    by po prvej úprave tvrdilo niečo iné než `acts`. Po obnove konceptu sa dopočíta
   *    (`effMainChip` nižšie) z poradia vlastných chipov kategórie.
   */
  const [mainChip, setMainChip] = useState<string>('');
  /** Text k chipu „Iné" (`OWN_CHIP`, Matej 11. 10. 2026) — bez neho krok „Čo" nepustí ďalej. */
  const [ownAct, setOwnAct] = useState('');
  /**
   * Ktorý chip z DRUHÉHO radu človek práve zapol — pod ním stojí tichá ponuka „vieš, kde to
   * bolo?". Nie je to výber, je to POSLEDNÝ DOTYK: ponuka sa nesmie zjaviť pri každom
   * zapnutom chipe naraz (bol by z nej zoznam otázok), ani ostať visieť po vypnutí.
   * `null` = neponúka sa nič a nič sa tým neblokuje.
   */
  const [chipAsk, setChipAsk] = useState<string | null>(null);
  /** Druhý rad je ZBALENÝ. Preto ti na Kriváni nikto neponúka pádlovanie — musíš oň požiadať. */
  const [moreChipsOpen, setMoreChipsOpen] = useState(false);
  const [note, setNote] = useState('');
  const [crew, setCrew] = useState<Companion[]>([]);
  /**
   * NÁVRHY NÁZVU (Matej 11. 10. 2026). Pri poli „Názov" sa raz na trasu dotiahnu 3 názvy
   * s lokalitou; ťuk ich vloží do poľa. Kľúč = prvý bod + počet bodov, takže úprava trasy
   * vyrobí nové návrhy, písanie do poľa nie (to robí až „Iné návrhy").
   */
  const [nameSugs, setNameSugs] = useState<string[]>([]);
  const [nameSugsBusy, setNameSugsBusy] = useState(false);
  const nameSugKeyRef = useRef('');
  /** §4.5 — príbeh výletu na celú obrazovku. Stav je LEN o tom, kde sa text píše; hodnota
      je stále `note`, takže sa nedá rozísť s poľom v paneli. */
  const [storyFull, setStoryFull] = useState(false);
  /**
   * VIDITEĽNOSŤ PLÁNU — pole z bývalého `AddTripPlan`. Konzervatívny default: kým člen
   * výslovne nezvolí „hľadám svorku", plán je súkromný.
   */
  const [visibility, setVisibility] = useState<'private' | 'open'>('private');
  const [paws, setPaws] = useState(0);
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoNote, setPhotoNote] = useState('');
  // TITULNÁ FOTKA (Matej 2026-07-29) — index do `photos` + zvislé ťažisko výrezu (0-100%),
  // viď addTripModel.ts komentár pri `coverIndex`/`coverY`. Default = prvá fotka, stred.
  const [coverIndex, setCoverIndex] = useState(0);
  const [coverY, setCoverY] = useState(50);
  const [submitError, setSubmitError] = useState('');
  const [dupConfirmed, setDupConfirmed] = useState(false);
  const [showDupWarning, setShowDupWarning] = useState(false);
  // JOURNEY = výber z magistrál (nie kreslenie) — existingTripId nastaví pickJourney() nižšie;
  // drawManually = únik pre magistrálu, ktorá v HERO_JOURNEYS nie je evidovaná.
  const [existingTripId, setExistingTripId] = useState<string | undefined>(undefined);
  const [journeyFilter, setJourneyFilter] = useState('');
  const [drawManually, setDrawManually] = useState(false);
  /**
   * ── VIACDŇOVOSŤ SA PÝTA V 1. KROKU (Matej 2026-08-27) ──────────────────────────────────
   *
   * „nad tlačidlo HOTOVO pribudne otázka jednodňová túra / túra na viac dní."
   *
   * 🔴 TOTO JE JEDINÝ ZDROJ. Do 27. 8. sa viacdňovosť odvodzovala z `dateEnd > date`, teda
   * z poľa o dva kroky ďalej — nocľahy zapichnuté v kroku 2 tak viseli na príznaku, ktorý
   * sa v kroku 3 vedel sám vypnúť (stačil rovnaký dátum) a zmizli by bez slova. Dátum ho
   * odteraz už len PLNÍ.
   */
  const [multiDay, setMultiDay] = useState(false);
  /**
   * Výber z magistrál (`HERO_JOURNEYS`) — do 27. 8. sa zapínal sám tým, že si človek vybral
   * aktivitu „Putovanie". Tá zanikla, a viazať to na odpoveď „na viac dní" sa nedá: otázka
   * stojí v kroku 1 NAD mapou, takže by človeku pri odpovedi zmizla rozkreslená trasa pod
   * zoznamom. Preto je to vlastná, vedomá voľba — odkaz pod otázkou.
   */
  const [journeyPick, setJourneyPick] = useState(false);

  // živé km/prevýšenie zapisujeme do draftu LEN PRI SUBMITE (kontrakt §2 „nie priebežne" — inak
  // by autosave/re-render bežal na každý klik pri kreslení).
  const metricsRef = useRef<{ km: number; ascentM: number | null; minutes: number | null; points: number }>({ km: 0, ascentM: null, minutes: null, points: 0 });
  const photoInputRef = useRef<HTMLInputElement>(null);

  // NAJPRV MAPA, POTOM FORMULÁR (Matej 2026-08-22, rozvinuté 23. 8. do krokov): po výbere
  // aktivity sa ide rovno na KROK 1 = trasa. Formulár prichádza až od kroku 3.
  const pickActivity = (id: string, mode: TripState) => {
    setActivity(id);
    setTripMode(mode);
    setPendingActivity(null);
    // NÁVŠTEVA aj AKTIVITA začínajú otázkou „čo to bolo / čo sme robili", nie mapou
    // (`STEP_SEQ` má na prvom mieste sedmičku). Bez tejto vetvy by prvé ťuknutie pristálo
    // na druhej bodke.
    // ⚠️ LEN ZÁPIS. Plán aktivity sa kreslí ako doteraz — chip je spomienka na to, čo sa
    //    STALO, a na výlete o mesiac ju nikto nemá (Matej 1. 9. 2026: plán aktivite ostáva).
    setStep(CHIP_FIRST.includes(id) && mode !== 'planned' ? 7 : 1);
    setExistingTripId(undefined);
    setDrawManually(false);
    setJourneyFilter('');
    // ÚPRAVA TRASY / TYPU: ten istý typ = nakreslené miesto aj chipy ostávajú (geometriu
    // predvyplnil `finishTrail`). Iný typ = kreslí sa nanovo a chipy starého typu (jazero,
    // kemp…) by k turistike nepatrili, preto preč.
    if (reroute) {
      if (id === rerouteActRef.current) return;
      setChips(new Set());
      setOwnAct('');
    }
    // ZASIATY VÝLET (rez C): bod spod prsta je prvá kotva a ide sa rovno kresliť.
    // `emptyGeometryFor` by ho zahodilo, preto je táto vetva PRED ním, nie za.
    const empty = emptyGeometryFor(id);
    if (seedPoint) {
      const p: LatLngTuple = [seedPoint.lat, seedPoint.lon];
      setGeometry(
        empty.kind === 'route'
          ? { kind: 'route', path: [p], snapped: false }
          : empty.kind === 'point'
            ? { kind: 'point', center: p }
            // ⚠️ 1500 m BOLO TROJNÁSOBKOM STROPU (opravené 2026-08-31). Rozsah okruhu je
            //    50 m – 5 km (`AREA_MIN_M`/`AREA_MAX_M`), takže zasiaty bod z mapy zakladal
            //    kruh, ktorý sa ovládaním nedal ani zmenšiť na povolenú hodnotu — číslo tu
            //    ostalo z čias, keď mal okruh rozsah 200 m – 20 km. Strop stúpol 1. 9. 2026
            //    (priehrady), východisko `AREA_DEFAULT_M` ostáva 100 m.
            : { kind: 'area', center: p, radiusM: AREA_DEFAULT_M },
      );
      return;
    }
    setGeometry(empty);
  };

  // Výber magistrály — zdedí geometriu 1:1 (§2 zadania), km/ascent idú rovno do metricsRef
  // (GeometryPicker sa v tomto kroku nerenderuje, takže onMetrics nepribehne).
  const journeyList = useMemo(() => {
    const q = journeyFilter.trim().toLowerCase();
    if (!q) return HERO_JOURNEYS;
    return HERO_JOURNEYS.filter((j) => j.name.toLowerCase().includes(q));
  }, [journeyFilter]);
  const pickJourney = (j: Journey) => {
    setExistingTripId(j.id);
    setName(j.name);
    setGeometry({ kind: 'route', path: j.path, snapped: true });
    metricsRef.current = { km: parseFloat(j.km) || 0, ascentM: j.ascentM ?? j.journey.ascentM ?? null, minutes: null, points: j.path.length };
  };
  const presetDoneRef = useRef(false);
  useEffect(() => {
    if (!presetJourneyId || presetDoneRef.current) return;
    const j = HERO_JOURNEYS.find((x) => x.id === presetJourneyId);
    if (!j) return;
    presetDoneRef.current = true;
    refitRef.current = true;
    setTripMode('walked');
    setActivity('hike');
    setMultiDay(true);
    setJourneyPick(true);
    // Zoznam ukáže len túto jednu — celý zoznam so SNP navrchu by pôsobil, že treba vyberať.
    setJourneyFilter(j.name);
    pickJourney(j);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetJourneyId]);
  const drawInstead = () => {
    setDrawManually(true);
    setExistingTripId(undefined);
    setGeometry(emptyGeometryFor(activity, multiDay));
  };

  const isHikeLike = needsDifficulty(activity);
  /**
   * ── VÝLET BEZ TRASY SA NESMIE VOLAŤ TRASA (Matej 2026-08-31: „každý krok musí byť
   * opravený") ────────────────────────────────────────────────────────────────────────────
   * Kategória NÁVŠTEVA má jedinú povolenú geometriu `area`, ale sprievodca ju viedol
   * doslova cez „1 TRASA", „4 O TRASE", „Najprv nakresli trasu", „Chýba: trasa na mape",
   * „Späť na trasu". Dlaždica pritom sľubuje „miesto, kam sa dá zájsť bez výkonu" — a hneď
   * v ďalšom kroku sa všetko volá trasa.
   *
   * 🔑 Pýtame sa GEOMETRIE, nie kategórie: ŠPORT smie byť oboje (`route` aj `area`), takže
   * pádlovanie na priehrade dostane rovnaké slová ako návšteva hradu a beh po hrádzi
   * rovnaké ako túra. Kategória by tú istú otázku zodpovedala horšie.
   */
  const isPlaceTrip = geometry.kind !== 'route';
  /**
   * ── NÁVŠTEVA MÁ VLASTNÉ PORADIE KROKOV A NEMÁ PLÁN (Matej 1. 9. 2026) ──────────────────
   *
   * „ideme na tripflow pre visit LOG — tu by som plán nedával, je to zbytočné, IBA log 1–5
   *  krokov." Plánovať sa dá naďalej turistika aj aktivita; návšteva parku či hradu sa
   *  plánovala tromi krokmi, z ktorých dva boli o niečom inom, a stretnutie svorky na jednom
   *  mieste už nesie PODUJATIE v ADD.
   *
   * 🔑 Vedľajší zisk: pri NÁVŠTEVE odpadá vidlica „prešli sme to / ideme", takže dlaždica
   *    vedie rovno do zápisu — o jedno ťuknutie menej práve v kategórii, ktorá má krokov
   *    najviac.
   */
  const isVisit = activity === 'visit';
  const PLACE_STEP_NAME: Record<string, string> = { route: 'place', about: 'aboutPlace' };
  /** Krok 5 sa pri chip-first toku volá DOJEM, nie OSTATNÉ — pribudol doň ruch zo zaniknutej štvorky. */
  const VISIT_STEP_NAME: Record<string, string> = { rest: 'feel' };
  const stepNameKey = (k: string) =>
    (isChipFirst && VISIT_STEP_NAME[k]) || (isPlaceTrip && PLACE_STEP_NAME[k]) || k;
  /**
   * ── DVA RADY CHIPOV (§2.1 zadania, Matej 2026-08-31) ─────────────────────────────────
   *
   * `ownChips`  = chipy VLASTNEJ kategórie, viditeľné („Čo sme tam robili").
   * `moreChips` = ZJEDNOTENIE chipov OSTATNÝCH kategórií, zbalené („Dalo sa tam ešte niečo?").
   *
   * 🔑 Druhý rad NIE JE vlastný zoznam — počíta sa z `TRIP_CATEGORIES`, takže sa nemôže
   *    rozísť a nevzniknú v ňom duplicity. HIKE nemá vlastné chipy (nesie ho náročnosť
   *    a odysea), takže mu ostane len ten zbalený rad — a práve preto sa mu pádlovanie
   *    samo neponúka.
   */
  const ownChips = useMemo(() => chipsForCategory(activity), [activity]);
  const moreChips = useMemo(() => otherChips(activity), [activity]);
  /**
   * BEZ DUPLICÍT SO ŠTÍTKAMI (Matej 15. 10. 2026: „pri 4 sú duplicity… lúka a jazero… nemôžu
   * byť duplicity — oprav to"). Chipy návštevy `lake` a `meadow` majú TO ISTÉ id ako štítky
   * scenérie a v kroku 4 stoja pod nimi. Štítok vyhráva: filter mapy ho číta z `tags`.
   */
  const moreChipsNoTag = useMemo(() => moreChips.filter((ch) => !TAG_IDS.has(ch.id)), [moreChips]);
  /** Krok „Čo": vlastné chipy kategórie + „Iné" na konci. Len tu — viď `OWN_CHIP`. */
  const pickChips = useMemo(() => [...ownChips, OWN_CHIP], [ownChips]);
  /**
   * Hlavné miesto po obnove konceptu: `mainChip` v stave nie je, ale chip v `chips` áno —
   * berie sa PRVÝ vlastný chip kategórie v poradí zoznamu. Kým `mainChip` platí (je stále
   * zapnutý), prebíja odvodenie: inak by sa hlavné miesto presunulo pod človekom vždy, keď
   * v ZÁKLADE pridá ďalšie miesto stojace v zozname vyššie.
   */
  const effMainChip = (mainChip && chips.has(mainChip))
    ? mainChip
    : (pickChips.find((c) => chips.has(c.id))?.id ?? '');
  /**
   * Voľba hlavného miesta (krok „Čo"). Je to JEDEN výber: predošlé hlavné sa vypína, aby
   * v `acts` nezostal chip, ktorý človek prekliknutím opustil. Ostatné miesta si vie pridať
   * v ZÁKLADE — tam je výber viacnásobný.
   */
  const pickMainChip = (id: string) => {
    setChips((prev) => {
      const next = new Set(prev);
      if (effMainChip && effMainChip !== id) next.delete(effMainChip);
      next.add(id);
      return next;
    });
    setMainChip(id);
  };

  /**
   * ── TVAR VÝLETU SA RIADI VÝBEROM, KTORÝ ČLOVEK PRÁVE UROBIL ───────────────────────────
   *
   * Aktivita mení povolené druhy geometrie — a od 1. 9. 2026 ich mení aj HLAVNÝ CHIP: bicykel
   * a beh začínajú trasou, SUP okruhom (`CHIP_GEOMETRY` v `tripCategories.ts`).
   *
   * 🔴 SAMOTNÉ „JE TO EŠTE POVOLENÉ?" NESTAČÍ. Aktivita povoľuje trasu aj okruh, takže po
   *    výbere SUPu by stará podmienka nechala trasu stáť — bola by naďalej legálna — a človek
   *    by dostal presne ten tvar, ktorý si nevybral. Preto sa PRÁZDNA geometria prispôsobí
   *    východiskovému tvaru chipu, nielen povolenému zoznamu.
   * 🔴 ROZKRESLENÚ TRASU TO NEZAHODÍ. Kto sa vráti do kroku „Čo" a preklikne chip, príde
   *    o svoju prácu len vtedy, keď jej tvar prestal byť povolený (to isté pravidlo, aké
   *    platí pre odpoveď „na viac dní": tá zúži aktivitu na samotnú trasu).
   *
   * ⚠️ EFEKT MUSÍ STÁŤ POD `effMainChip`. Pole závislostí sa vyhodnocuje pri vykreslení, nie
   *    až v tele — nad deklaráciou by spadol na TDZ.
   */
  useEffect(() => {
    if (!activity) return;
    const cfg = geometryForCategory(activity, multiDay, effMainChip);
    setGeometry((prev) => {
      if (!cfg.allowed.includes(prev.kind)) return emptyGeometryFor(activity, multiDay, effMainChip);
      const drawn = prev.kind === 'route' ? prev.path.length > 0 : !!prev.center;
      if (!drawn && prev.kind !== cfg.default) return emptyGeometryFor(activity, multiDay, effMainChip);
      return prev;
    });
  }, [activity, multiDay, effMainChip]);

  const act = ACT_BY_ID[activity];
  // titulná fotka = vybraná (coverIndex), fallback na placeholder kým nie je nahraná žiadna.
  const effCoverIndex = photos.length > 0 ? Math.min(coverIndex, photos.length - 1) : 0;
  const heroPhoto = photos[effCoverIndex] ?? placeholderFor([act?.dataId ?? 'hike'], name.trim() || activity || 'trip');

  // MULTIDAY → journey gate (Matej 2026-07-29 živý test): journey je pri definícii vždy viacdňová
  // (End date je súčasť kroku, nie voliteľná nadstavba) — platná (submitovateľná) je, keď End date
  // je vyplnený a je neskôr než Date. Km limit padol (Matej: viacdňový výlet so psom môže mať aj
  // 30 km, km nerobí trip viacdňovým).
  /**
   * ⏳ O TYPE VÝLETU ROZHODUJE DÁTUM (Matej 22. 8., rez C).
   *
   * Voľba „prešli sme / chystáme sa" ZANIKLA — bola to otázka, na ktorú odpoveď už ležala
   * o tri polia nižšie. Minulý dátum = zápis prejdeného, budúci = plán. `dontRemember`
   * („neviem kedy") ostáva minulosťou; nepamätať si dátum výletu, ktorý sa ešte nekonal,
   * nedáva zmysel.
   *
   * Porovnáva sa DEŇ, nie okamih: výlet naplánovaný na dnes večer je ešte plán a `new Date()`
   * s časom by ho o polnoci ticho preklopil na zápis.
   */
  // MIESTNY deň (`todayKey`), nie UTC — `toISOString()` dá po polnoci v SR ešte včerajšok.
  const todayISO = todayKey();

  /**
   * ── PRESNOSŤ PLÁNU ────────────────────────────────────────────────────────────────────
   * Tri ovládače, jeden výstup: `date` ostáva JEDEN reťazec ('2026-09-15' | '2026-09-W2' |
   * '2026-09'), takže všetko za formulárom — draft, `planTrail`, `TripPlan`, kontrola
   * povinných polí — pracuje s tým, s čím pracovalo doteraz. Prepínanie presnosti si drží
   * rozpísané hodnoty (deň aj mesiac), aby klik na „len mesiac" a späť nezmazal dátum,
   * ktorý už bol vybraný.
   */
  const [planPrecision, setPlanPrecision] = useState<PlanPrecision>('exact');
  const [planDay, setPlanDay] = useState('');
  const [planMonth, setPlanMonth] = useState('');
  const [planWeek, setPlanWeek] = useState(1);
  /**
   * ── DOPRAVA NA VÝLET (Matej 2026-08-26) — TRETÍ KROK PLÁNU ───────────────────────────
   * Prázdny reťazec = nepovedané, nie „autom". Doprava je NEPOVINNÁ: plán sa dá založiť aj
   * bez nej (človek to ešte nevie) a `stepMissing[6]` si ju nepýta. Predvyplniť auto by
   * znamenalo, že tri štvrtiny plánov budú tvrdiť „idem autom" bez toho, aby to niekto
   * povedal — a práve tá informácia má svorke pomôcť rozhodnúť sa.
   */
  const [travelMode, setTravelMode] = useState<TravelMode | ''>('');
  const [travelFrom, setTravelFrom] = useState('');
  const [pickup, setPickup] = useState(false);
  const [pickupSeats, setPickupSeats] = useState(1);
  /**
   * ⚠️ ROZHODUJE VOĽBA Z KROKU 0b, NIE DÁTUM (Matej 24. 8. 2026 — viď `tripMode` hore).
   * Dátum ostáva len údajom o výlete; keby rozhodoval on, človek by si typ výletu prepol
   * omylom pri oprave preklepu v dátume a formulár pod ním by sa prestaval.
   * Fallback na dátum drží OBNOVENÉ náčrty z čias pred touto zmenou — tie mód neniesli.
   */
  const isPlan = tripMode ? tripMode === 'planned' : (!dontRemember && !!date && date > todayISO);

  /**
   * ── AKTIVITA IDE TÝM ISTÝM TOKOM AKO NÁVŠTEVA (Matej 1. 9. 2026: „postup ako pri VISIT") ─
   *
   * Chip pred mapou, chip povinný, päť krokov, zaniknutá štvorka. Rozdiel je JEDEN: aktivita
   * si plán ponechala (Matej 1. 9., potvrdené) — bicykel či camping sa so svorkou reálne
   * plánujú, návšteva hradu nie. Preto je v podmienke aj `!isPlan`: plánovaná aktivita kreslí
   * trasu ako doteraz a chip sa jej nepýta, lebo spomienku na výlet o mesiac nikto nemá.
   *
   * ⚠️ MUSÍ STÁŤ POD `isPlan`, nie hore pri `isVisit`. `const` je v dočasnej mŕtvej zóne až
   *    po svoju deklaráciu, takže odkaz naň o 130 riadkov vyššie zhodí celý panel na
   *    „Something went wrong" — a `tsc` to nechytí. Funkcie, ktoré ho čítajú (`stepNameKey`),
   *    sú uzávery volané až pri vykreslení, tie sa presunúť nemusia.
   */
  const isChipFirst = CHIP_FIRST.includes(activity) && !isPlan;

  /**
   * IDEM SÁM (Matej 2026-08-26) — odvodené z `visibility`, nie ďalší stav. Pri sólo výlete
   * sa nevypĺňajú detaily plánu ani doprava: nie je komu ich adresovať. Jedna premenná preto,
   * aby sa pri pridaní ďalšieho takého poľa neopakovala podmienka na štyroch miestach.
   * ⚠️ Platí LEN v pláne — zápis prejdeného výletu žiadnu viditeľnosť nemá a `visibility`
   * v ňom ostáva na predvolenom 'private', čo by inak zašedlo polia aj tam.
   */
  const solo = isPlan && visibility === 'private';

  /**
   * ── MESIAC SA VYBERÁ, NEPÍŠE (Matej 2026-08-26) ────────────────────────────────────────
   * „ten výber dátumu je hrozný, mesiac daj dropdown… nech človek nemusí písať."
   * Predtým tu stál `input type="month"`, ktorý na počítači ukazuje prázdne „mm.rrrr" a chce
   * ho vyklepať na klávesnici — pri pláne „niekedy v septembri" je to tri údery za jednu
   * informáciu, ktorú vie človek ukázať prstom.
   *
   * Zoznam ide OD AKTUÁLNEHO MESIACA dopredu: plán do minulosti neexistuje, takže minulé
   * mesiace by boli len položky, ktoré sa nesmú vybrať. Osemnásť dopredu pokrýva aj „na budúce
   * leto", čo je najvzdialenejšia vec, ktorú si niekto reálne plánuje so psom.
   *
   * ⚠️ NÁZVY MESIACOV BERIE `Intl`, NIE VLASTNÁ TABUĽKA. Komentár v `planDate.ts` hovorí, že
   * mesiac sa píše číslom, lebo názov „by si vypýtal vlastnú tabuľku v 18 jazykoch" — to platí
   * pre ručný zoznam. Prehliadač ich má a `intlLocale()` (jeden zdroj, `i18n/bcp47.ts`) mu
   * povie, v ktorom jazyku. Žiadna tabuľka nevzniká.
   */
  const monthOpts = useMemo(() => {
    const [y0, m0] = todayISO.split('-').map(Number);
    const fmt = new Intl.DateTimeFormat(intlLocale(lang), { month: 'long', year: 'numeric' });
    return Array.from({ length: 18 }, (_, i) => {
      const d = new Date(y0, m0 - 1 + i, 1);
      return {
        value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: fmt.format(d),
      };
    });
  }, [todayISO, lang]);

  /**
   * KLIK KAMKOĽVEK DO POĽA OTVORÍ KALENDÁR. Natívny `input type="date"` otvára kalendár len
   * z malej ikonky vpravo — klik do zvyšku poľa nerobí nič a človek začne písať bodky.
   * `showPicker()` je presne na toto; kde ho prehliadač nemá, ostáva pôvodné správanie,
   * takže sa nič nerozbije.
   */
  const openNativePicker = (el: HTMLInputElement | null) => {
    try { (el as HTMLInputElement & { showPicker?: () => void })?.showPicker?.(); } catch { /* mimo gesta / nepodporované */ }
  };

  /**
   * TVAR NAKRESLENEJ TRASY do `<polyline>` — normalizovaný do štvorca 100×100.
   *
   * Zámerne sa NEZACHOVÁVA pomer strán (`preserveAspectRatio="none"`): pás je široký
   * a nízky, takže vernou projekciou by sa zvislá trasa scvrkla na čiaru cez tri pixely.
   * Toto nie je mapa, je to podpis výletu — ide o to, že tam niečo je a rastie.
   *
   * Zvislá os sa preklápa (`maxLat` hore): v zemepisných súradniciach rastie šírka nahor,
   * v SVG rastie `y` nadol. Bez toho by bol každý výrez zrkadlovo prevrátený.
   */
  const routeShape = useMemo(() => {
    const line = geometry.kind === 'route' ? (geometry.snapPath ?? geometry.path) : [];
    if (line.length < 2) return null;
    let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
    for (const [la, lo] of line) {
      if (la < minLat) minLat = la; if (la > maxLat) maxLat = la;
      if (lo < minLon) minLon = lo; if (lo > maxLon) maxLon = lo;
    }
    // Trasa dlhá na jednu os (rovná čiara) by delila nulou — vtedy ju položíme do stredu.
    const spanLat = maxLat - minLat || 1e-9;
    const spanLon = maxLon - minLon || 1e-9;
    const pad = 8;
    const span = 100 - pad * 2;
    return line
      .map(([la, lo]) => {
        const x = maxLon === minLon ? 50 : pad + ((lo - minLon) / spanLon) * span;
        const y = maxLat === minLat ? 50 : pad + ((maxLat - la) / spanLat) * span;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [geometry]);

  // ── AUTOSAVE ROZPRACOVANÉHO VÝLETU (rez D) ──────────────────────────────────────────
  // `readAddDraft`/`writeAddDraft` boli napísané už vo vlne 1 a NIKTO ich nevolal, takže
  // zatvorenie formulára v polovici znamenalo stratu všetkého vrátane nakreslenej trasy —
  // teda toho, čo stálo najviac práce. Ukladá sa TVAR DRAFTU, nie jednotlivé polia:
  // obnova je potom jedno priradenie a nie dvadsať setterov, ktoré sa rozídu s prvým
  // pribudnutým poľom.
  //
  // ⚠️ Fotky sa do zálohy NEUKLADAJÚ. Sú to base64 dataURL a niekoľko fotiek prekročí
  // kvótu localStorage — zápis by padol a s ním by sa stratila aj trasa, teda presne to,
  // čo má autosave chrániť. Radšej vrátiť výlet bez fotiek než nevrátiť nič.

  const restoredRef = useRef(false);
  const [restored, setRestored] = useState<AddTripDraft | null>(() => {
    // Dopĺňanie konceptu je návrat k ULOŽENÉMU výletu — ponuka „pokračovať v rozrobenom"
    // by nad ním ponúkala niečo úplne iné a jedno kliknutie by prepísalo druhé.
    if (finishTrail || presetJourneyId) return null;
    const d = readAddDraft();
    // Prázdny náčrt nemá čo obnovovať — ponuka „pokračovať" by bola falošný sľub.
    return d && (d.name || (d.geometry?.kind === 'route' && d.geometry.path?.length)) ? d : null;
  });

  /**
   * ── VLASTNÝ PES JE PREDVYPLNENÝ, NIE PRÁZDNE MIESTO NA DOKLIKANIE (Matej 2026-08-26) ──
   *
   * „kto bol s tebou na výlete tam musí byť už foto psa nie to plus — pes bude automaticky
   *  pridaný."
   *
   * Väčšina výletov je „ja a môj pes"; pýtať sa naň znamená pýtať sa na zrejmé. Kto ho tam
   * nechce, odklikne ho — ale to je výnimka, a tá má stáť prácu, nie pravidlo.
   *
   * ⚠️ BEŽÍ RAZ A LEN NA PRÁZDNU SVORKU. Bez `doneRef` by sa pes vrátil aj potom, čo ho
   * človek zámerne odobral (odobratie vyrobí prázdne pole ⇒ efekt by ho hneď doplnil späť).
   * Obnovený draft (`restored.crew`) sa nedotýka z toho istého dôvodu: prázdna svorka v ňom
   * je ROZHODNUTIE, nie chýbajúci údaj.
   * ⚠️ Kľúč `dog-<id>` musí sedieť s `toggleDog` v `CompanionPicker` — inak by sa pes zobrazil
   * ako vybratý a zároveň by jeho pilulka ponúkala „+".
   */
  const crewSeededRef = useRef(false);
  useEffect(() => {
    if (crewSeededRef.current) return;
    if (restored) return;
    // Zosnulý pes sa nepredvypĺňa — označí ho človek sám (a AINUBIS sa opýta).
    const first = myDogs?.find((d) => !d.deceased);
    if (!first) return;
    crewSeededRef.current = true;
    setCrew((prev) => (prev.length ? prev : [{
      key: `dog-${first.id}`,
      name: first.name || 'My dog',
      sub: 'your pack',
      photo: first.photo ?? undefined,
    }]));
  }, [myDogs, restored]);
  /**
   * ⚠️ PO OBNOVE SA MAPA MUSÍ SAMA VRÁTIŤ NA TRASU (Matej 24. 8. 2026: „ak kliknem na
   * pokračovať vo výlete, potrebujem aby ma hneď vrátilo aj zoomom na výlet, bez potreby
   * aby som musel zoomovať a hľadať to po mape — musí to byť automatika").
   *
   * Mapa si po reloade drží svoj vlastný pohľad (naposledy prehľad krajiny), takže obnovený
   * náčrt sa vykreslil kdesi mimo obrazovky. Vyzeralo to, že sa neobnovilo nič.
   * Príznak je JEDNORAZOVÝ (`useRef` + nulovanie v efekte): keby sa mapa rovnala pri každom
   * prekreslení, odletela by človeku späť zakaždým, keď si ju sám posunie.
   */
  const refitRef = useRef(false);
  // Počet fotiek v rozrobenom výlete — ponuka ich ukáže, kým človek klikne (IndexedDB je async).
  const [restoredPhotos, setRestoredPhotos] = useState<string[]>([]);
  useEffect(() => {
    if (!restored) return;
    let alive = true;
    void readDraftPhotos().then((ph) => { if (alive) setRestoredPhotos(ph.slice(0, MAX_PHOTOS)); });
    return () => { alive = false; };
  }, [restored]);

  const restore = () => {
    if (!restored) return;
    restoredRef.current = true;
    if (restoredPhotos.length) setPhotos(restoredPhotos);
    refitRef.current = true;
    setActivity(restored.activity || '');
    // Náčrt nesie `state`, takže obnovený výlet sa nemusí pýtať na to isté druhýkrát.
    if (restored.state === 'planned' || restored.state === 'walked') setTripMode(restored.state);
    // Plán drží presnosť v samotnom reťazci — pri obnove ju treba rozobrať späť na tri
    // ovládače, inak by sa formulár otvoril na „presný dátum" s prázdnym kalendárom
    // a efekt vyššie by uložený „niekedy v septembri" prepísal na nič.
    const rp = restored.state === 'planned' ? parsePlanDate(restored.date) : null;
    if (rp) {
      setPlanPrecision(rp.precision);
      setPlanMonth(rp.month);
      if (rp.day) setPlanDay(rp.day);
      if (rp.week) setPlanWeek(rp.week);
    }
    setName(restored.name || '');
    setDate(restored.date || '');
    setDateEnd(restored.dateEnd || '');
    setMultiDay(!!restored.multiDay);
    setDontRemember(restored.dateKind === 'flexible');
    if (restored.geometry) setGeometry(restored.geometry);
    if (restored.country) setCountryOverride(restored.country);
    if (restored.region) setRegionOverride(restored.region);
    // Draft nesie `crowd`/`diff` ako voľnejší typ (ide cez JSON) — zúžime ich pri obnove,
    // inak by sa do stavu dostala hodnota, ktorú `<select>` nepozná, a pole by ostalo prázdne.
    if (restored.crowd && (CROWDS as readonly string[]).includes(restored.crowd)) setCrowd(restored.crowd as Crowd);
    if (restored.diff && (DIFF_OPTIONS as readonly string[]).includes(restored.diff)) setDiff(restored.diff as typeof diff);
    // ⚠️ CELÉ POLE, NIE PRVÝ PRVOK. Kým bol povrch jeden, obnova brala `[0]` — po prechode
    // na viacnásobný výber by rozrobený výlet s tromi povrchmi prišiel po reloade o dva.
    if (restored.surface?.length) setTerrain(new Set(restored.surface));
    if (restored.tags) setTags(new Set(restored.tags));
    // Chipy prežijú reload rovnako ako tagy. Druhý rad sa pritom NEROZBALÍ sám: obnovený
    // výlet už tú voľbu má a rozbalený zoznam by pri návrate vyzeral ako nová otázka.
    if (restored.chips?.length) setChips(new Set(restored.chips));
    if (restored.ownAct) setOwnAct(restored.ownAct);
    if (restored.crew) setCrew(restored.crew);
    if (restored.paws) setPaws(restored.paws);
    if (restored.note) setNote(restored.note);
    if (restored.visibility) setVisibility(restored.visibility);
    // Doprava — tri polia, každé zvlášť: náčrt uložený pred 26. 8. ich nemá vôbec
    // a `undefined` nesmie prepísať predvolený stav na prázdno.
    if (restored.travelMode) setTravelMode(restored.travelMode);
    if (restored.travelFrom) setTravelFrom(restored.travelFrom);
    if (restored.pickup) setPickup(true);
    if (restored.pickupSeats) setPickupSeats(restored.pickupSeats);
    // ⚠️ AJ ČÍSLO KROKU. Bez neho by sa obnovený výlet vrátil na krok 1 a človek by kreslil
    // trasu, ktorú v zálohe už má — teda presne to, čo autosave mal ušetriť.
    // ⚠️ HORNÁ MEDZA JE 6, NIE 5 (26. 8.) — plán má vlastný šiesty krok (odchod). So starou
    // päťkou by sa rozrobený plán obnovil o krok skôr, než kde človek skončil.
    if (restored.step && restored.step >= 1 && restored.step <= 6) setStep(restored.step);
    setRestored(null);
  };
  // ⚠️ AJ ZNAČKY, NIE LEN DRAFT. „Neobnovovať" znamená začínam odznova — a značky
  // zapichnuté v minulom pokuse sú súčasťou toho, čo sa zahadzuje. Bez tohto riadku
  // prežili v úložisku a nový výlet začal s cudzím parkoviskom a upozornením.
  const discardRestore = () => { clearAddDraft(); clearTripNotes(); setRestored(null); };

  // ── DOPĹŇANIE KONCEPTU ────────────────────────────────────────────────────────────────
  // Beží RAZ, pri otvorení. Napĺňa tie isté settery ako `restore()` — dva rôzne spôsoby
  // prefillu by sa rozišli pri prvom pribudnutom poli.
  //
  // `minStep` zamyká kroky 1–2: trasa je hotová a upravovať sa v tomto režime nedá
  // (viď `finishTrail` v props), odkazy sa pichajú do mapy pri zápise a ich väzba na výlet
  // sa neukladá, takže „späť na odkazy" by po čase ukazoval cudzie okolie.
  const finishing = !!finishTrail;
  /**
   * ⚠️ DVA REŽIMY NAD JEDNÝM `finishTrail`, NEZAMIEŇAŤ:
   *  · DOPĹŇANIE KONCEPTU (`finishingDraft`) — výlet je prejdený od prvého uloženia, dopisujú
   *    sa chýbajúce polia. Kroky 1–2 sú zamknuté a tlačidlo hovorí „Uložiť", nie „Zapísať".
   *  · PREJDENÝ PLÁN (`fromPlan`) — výlet sa práve odohral. Trasa sa smie opraviť, značky sa
   *    pichajú teraz, tlačidlo zapisuje. Zamknúť tu kroky 1–2 by odobralo presne to, kvôli
   *    čomu sa formulár otvára.
   */
  const finishingDraft = finishing && !fromPlan && !reroute;
  const minStep = finishingDraft ? 3 : 1;
  const filledRef = useRef(false);
  const rerouteActRef = useRef<string | null>(null);
  useEffect(() => {
    if (!finishTrail || filledRef.current) return;
    filledRef.current = true;
    // Mapa má ukázať TEN výlet, ktorý sa dopĺňa. Nakreslená trasa umlčí `FitBounds` v PackMap
    // (jeden vlastník výrezu), takže bez tohto by za formulárom ostal ležať výrez, na ktorom
    // človek práve stál — spravidla celá krajina.
    refitRef.current = true;
    setTripMode('walked');
    setName(finishTrail.name ?? '');
    // acts nesú DATA id (hike/journey/…), formulár pracuje s id aktivity (hiking/journey/…).
    const act = ACTIVITIES.find((a) => (finishTrail.acts ?? []).includes(a.dataId));
    // ÚPRAVA TRASY / TYPU (11. 10. 2026, Danka pri Melchsee: „nejde mi tam dať turistika ani
    // prechádzka… je tam len jazero, park, zoo…"). Typ sa NEpredvyplní — sprievodca sa otvorí
    // výberom typu, inak by návšteva ostala návštevou a dalo by sa len posúvať kruh.
    // Pôvodný typ si drží `rerouteActRef`: keď ho človek vyberie znova, trasa aj chipy ostanú.
    rerouteActRef.current = act?.id ?? null;
    if (act && !reroute) setActivity(act.id);
    /**
     * ── CHIPY SA MUSIA VRÁTIŤ SPOLU S KATEGÓRIOU (2026-09-02) ──────────────────────────
     * `acts` nesie kategóriu AJ chipy v jednom poli, ale sem sa dosiaľ čítala len kategória.
     * Dôsledok: krok „ČO" sa otvoril prázdny, hoci výlet chip mal — a keďže sa `acts` pri
     * ukladaní skladá z toho, čo je vo formulári, uložením by o svoj chip prišiel.
     * `chipsOf()` prepustí len skutočné chipy; staré `picnic`/`overnight` z datasetu do
     * kategórie patria, ale chipom nikdy neboli, takže sa sem nedostanú a ani nezmiznú —
     * nesie ich `legacyActs` kategórie.
     */
    const seededChips = chipsOf(finishTrail.acts ?? []).map((c) => c.id);
    if (finishTrail.acts?.includes(ROADTRIP_ACT)) seededChips.push(ROADTRIP_ACT);
    if (seededChips.length) setChips(new Set(seededChips));
    /**
     * ── TVAR SA ČÍTA ZO ZÁZNAMU, NEPREDPOKLADÁ SA TRASA (opravené 2026-09-02) ────────────
     *
     * Do dnes tu stálo `kind: 'route'` natvrdo. Pri OKRUHU to znamenalo, že sa jeho stred
     * vložil ako JEDINÁ kotva trasy — a `geoDone` chce pri trase dve. Odmerané v prehliadači:
     * naplánuješ výlet s okruhom, prejdeš ho, dáš „označiť ako prejdené" a sprievodca ťa
     * postaví na krok MIESTO s prázdnou mapou celého Slovenska, s vetou „Ešte chýba: trasa
     * na mape" a BEZ tlačidla ĎALEJ. Miesto, ktoré si pri plánovaní označil, je preč a musíš
     * ho nájsť a označiť znova — hoci appka ho celý čas má uložené.
     * (Pri kategórii s chipom je to ešte tvrdšie: chip prepne povolený tvar na `area`,
     * podsunutá trasa doň nepatrí a synchronizácia geometrie ju zahodí celú.)
     *
     * 🔑 `areaR` je príznak okruhu — zapisuje ho `savedGeometry()` a nesie ho len okruh.
     *    Bod (`kind: 'point'`) sa sem nedostane: z tripflow vypadol 31. 8. a uložené
     *    záznamy ho nemajú, takže druhá vetva je zámerne len trasa.
     */
    const savedAreaR = (finishTrail as { areaR?: number }).areaR;
    const savedCenter = finishTrail.path?.[0];
    setGeometry(
      savedAreaR && savedAreaR > 0 && savedCenter
        ? { kind: 'area', center: savedCenter, radiusM: savedAreaR }
        : {
            kind: 'route',
            // `path` v zázname je odvodená stopa. Do oboch vrstiev ide to isté, nech sa z nej
            // počíta rovnako ako predtým; editovať sa v tomto režime nedá (minStep).
            // ⚠️ PRI PLÁNE IDÚ DO `path` KOTVY, nie stopa. `finishTrail.path` je prichytená
            // čiara (stovky bodov po chodníkoch) — ako kotvy by dala stovky uzlov a trasa by
            // sa nedala rozumne opraviť. `planPath` drží kliky, ktoré ju vyrobili.
            // ⚠️ ÚPRAVA TRASY BEZ `planPath` (15. 10. 2026, Matej na Naháči + Danka „nejde to"):
            //    výlet zapísaný bez uložených klikov mal ako kotvy CELÚ stopu — 333 korálok, nedalo
            //    sa nič pridať a HOTOVO prichytávalo každý úsek zvlášť (38 dotazov, ~20 s). Kotvy
            //    sa preto zriedia tak isto ako pri GPX importe (20–40, podmnožina stopy, takže
            //    `ensureLegs` ich nájde presne a úseky ostanú prichytené).
            path: ((fromPlan || reroute) ? finishTrail.planPath : undefined)
              ?? (reroute ? decimateAnchors(finishTrail.path ?? []) : finishTrail.path)
              ?? [],
            snapPath: finishTrail.path ?? [],
            snapped: true,
          },
    );
    if (finishTrail.country) setCountryOverride(finishTrail.country);
    // ⚠️ PLÁN NESIE DÁTUM, KEDY SA MALO ÍSŤ — nie kedy sa išlo. Plánovalo sa na sobotu,
    // šlo sa v nedeľu, a zápis má hovoriť pravdu o tom, čo sa stalo. Preto DNEŠOK; človek
    // ho v kroku 3 prepíše, ak sa vracia k výletu spred pár dní.
    if (fromPlan) setDate(todayISO);
    else if (finishTrail.date) setDate(finishTrail.date);
    else setDontRemember(true);
    // ⚠️ KONIEC BEZ PRÍZNAKU VIACDŇOVOSTI SA PRI ULOŽENÍ ZAHODÍ (oprava 2026-09-02).
    // `dateEnd` v drafte visí na `isMultiDay`, a ten na stavovom `multiDay` — ktorý sa
    // odtiaľto nikdy nenastavoval. Kto naplánoval dvojdňovku a po návrate ju dokončil,
    // dostal jednodňový výlet: pole „koniec" sa ani nevykreslilo (render ho má tiež pod
    // `isMultiDay`), takže strata nebola na obrazovke vidieť. Obnova konceptu to robí
    // správne (`setMultiDay(!!restored.multiDay)`) — chýbalo to len na tejto ceste.
    if (finishTrail.dateEnd) { setDateEnd(finishTrail.dateEnd); setMultiDay(true); }
    if (finishTrail.crowd && (CROWDS as readonly string[]).includes(finishTrail.crowd)) setCrowd(finishTrail.crowd as Crowd);
    // 9. 12. 2026 (Danka #42): uložený PLÁN nesie náročnosť natvrdo 'Moderate' (PackMap, plan-*) — nie je to
    // hlas človeka, preto ju pri dokončení plánu nepredvypĺňame. Náročnosť zadá len ten, kto šiel.
    if (finishTrail.diff && !String(finishTrail.id ?? '').startsWith('plan-') && (DIFF_OPTIONS as readonly string[]).includes(finishTrail.diff)) setDiff(finishTrail.diff as typeof diff);
    if (finishTrail.surface?.length) setTerrain(new Set(finishTrail.surface));
    if (finishTrail.tags?.length) setTags(new Set(finishTrail.tags));
    if (finishTrail.stars) setPaws(finishTrail.stars);
    if (finishTrail.desc) setNote(finishTrail.desc);
    if (finishTrail.photos?.length) setPhotos(finishTrail.photos);
    if (fromPlan || reroute) {
      // Prejdený plán (a úprava trasy/typu) ide sprievodcom OD ZAČIATKU: trasu smie opraviť, značky pichá teraz.
      // Číselník sa preto NEotvára celý — človek tie kroky naozaj prechádza, nedopisuje ich.
      /**
       * ── ZAČÍNA SA PRVÝM KROKOM V PORADÍ, NIE JEDNOTKOU (Matej odklepol 2. 9. 2026) ─────
       *
       * `STEP_SEQ` je pri AKTIVITE a NÁVŠTEVE `[7,1,2,3,5]` — sedmička („ČO sme tam robili")
       * stojí PRED mapou. Natvrdo zapísaná jednotka teda povinný krok obchádzala: chip sa
       * nikdy nespýtal, a keď sa naň človek vrátil šípkou, ĎALEJ bolo vypnuté
       * (`nextBlocked = step === 7 && !effMainChip`) bez jediného slova prečo.
       * Chipy sa pritom z plánu SEEDUJÚ (`seededChips` vyššie), takže krok nie je otázka
       * navyše — je to potvrdenie toho, čo si človek vybral pri plánovaní.
       * ⚠️ `STEP_SEQ` je definovaný nižšie v tele komponentu; poradie sa preto odvodzuje
       *    z `act`, nie z neho — v tomto efekte stav `activity` ešte nesie starú hodnotu.
       */
      setStep(act && CHIP_FIRST.includes(act.id) ? 7 : 1);
      setMaxPos(0);
      /**
       * Otázka „išlo to podľa plánu?" patrí k MAPE, nie k chipom — jej scrim leží nad
       * mapou v režime kreslenia a pýta sa na trasu. Pri chip-first toku sa preto nespúšťa
       * hneď, ale až keď človek na mapu naozaj príde (efekt nižšie).
       */
      if (fromPlan) setPlanAskPending(true);
    } else {
      setStep(3);
      // Číselník sa otvára celý: kto dopĺňa, má kroky 3–5 splnené alebo rozpracované a musí
      // medzi nimi skákať bez toho, aby ich „prechádzal" znova. Zároveň tým hneď svieti
      // červená pri tom, čo chýba — v tomto režime je to celý zmysel obrazovky, nie výčitka.
      // ⚠️ POZÍCIA, NIE ČÍSLO KROKU — pri NÁVŠTEVE je posledný krok päťka, ale štvrtý
      //    v poradí. Otvára sa CELÝ číselník, nech je jeho poradie akékoľvek.
      setMaxPos(STEP_SEQ.length - 1);
    }
  }, [finishTrail, fromPlan, reroute]);

  // Trasa je hotová = dá sa z nej nakresliť čiara (2 kotvy), resp. bod/oblasť má stred.
  const geoDone = geometry.kind === 'route' ? geometry.path.length >= 2 : !!geometry.center;
  // NAJMENŠÍ ZÁPIS — náhľad musí hovoriť to isté, čo mapa. Plná čiara v rámiku by tvrdila
  // trasu, ktorú človek práve odmietol nakresliť.
  const isMinimalGeo = geometry.kind === 'route' && !!geometry.minimal;
  // ⚠️ Viacdňovosť je ODPOVEĎ z kroku 1, nie dôsledok dátumu (viď `multiDay` vyššie).
  const isMultiDay = activity === 'hike' && multiDay;
  /**
   * Viacdňový ZÁPIS bez konca nemá z čoho spočítať dni ani noci — a človek si ich už
   * v kroku 2 zapichol ako nocľahy. Do 27. 8. tá istá podmienka strážila `journey`.
   *
   * 🔴 PLÁNU SA NETÝKA (Matej 28. 8. 2026: „chce to odomňa dátum návratu — ale ja ho ešte
   * neviem, je to iba PLAN"). Bol to tvrdý blocker, nie výčitka: celý blok s dátumami
   * vrátane poľa KONIEC stojí za `!isPlan` (nižšie v tomto súbore), takže v pláne sa
   * `dateEnd` nedalo zadať NIKDE — viacdňový plán mal tlačidlo navždy sivé a pod ním
   * hlášku, ktorá pýtala údaj bez políčka.
   *
   * Nie je to len obídenie: plán sa v tom istom kroku sám pýta „presný deň / týždeň /
   * mesiac", teda vedome pripúšťa, že termín ešte nie je istý. Žiadať pri tom presný
   * dátum návratu si protirečí. Koniec sa doplní až pri zápise, keď sa plán prejde
   * (`fromPlan` vedie človeka sprievodcom od začiatku) — a tam sa naďalej vyžaduje.
   */
  const multiDayIssue = !isPlan && isMultiDay && !dontRemember && !(!!dateEnd && dateEnd > date);
  /**
   * Dĺžka výletu v dňoch — vrátane oboch krajných dní (od pondelka do stredy = 3 dni, 2 noci).
   * ⚠️ Ráta sa z reťazcov `YYYY-MM-DD` cez `Date.UTC`, nie z lokálnych dátumov: pri prechode
   * letného času má jeden z dní 23 alebo 25 hodín a delenie 86 400 000 by vrátilo 2,96 dňa.
   */
  const tripDays = (() => {
    if (!isMultiDay || !date || !dateEnd || dateEnd <= date) return 0;
    const [ay, am, ad] = date.split('-').map(Number);
    const [by, bm, bd] = dateEnd.split('-').map(Number);
    const a = Date.UTC(ay, am - 1, ad);
    const b = Date.UTC(by, bm - 1, bd);
    return Math.round((b - a) / 86400000) + 1;
  })();

  // §6: krajina/región auto z geometrie (trailCountry/trailWCE), manuálny override možný.
  const anchor: LatLngTuple[] = geometry.kind === 'route'
    ? (geometry.snapPath ?? geometry.path)
    : (geometry.center ? [geometry.center] : []);
  /**
   * ── KRAJINA A REGIÓN SA NEPÝTAJÚ, POČÍTAJÚ SA (Matej 1. 9. 2026) ──────────────────────
   *
   * „krajina a región sú tam zbytočné, keď sa riešia automaticky… kto by ich označoval?
   *  preznačoval? to by sme mohli dať preč a nechať to na nás, ako aj tu aj pri HIKE."
   *
   * Obe polia boli len PREPISOVAČE nad hodnotou, ktorú si appka aj tak odvodí z kotiev.
   * Človek do nich nič nezadával — mal len šancu pokaziť to, čo je správne.
   *
   * ⚠️ ZOSTÁVAJÚ PRE JEDINÝ PRÍPAD: keď sa krajina nedá odvodiť. Bez kotiev padá `trailCountry`
   *    napevno na `'sk'`, takže výlet v Rakúsku (import bez kotiev) by ticho dostal Slovensko.
   *    Vtedy to nie je pole na vyplnenie, ale oprava — a vynorí sa samo.
   */
  const detectedCountry = anchor.length > 0 ? trailCountry({ path: anchor }) : 'sk';
  /** krajina sa nedala odvodiť ⇒ `'sk'` nižšie je dohad, nie údaj */
  const geoUnknown = anchor.length === 0;
  const effCountry = countryOverride || detectedCountry;
  const countryOpts = (COUNTRY_OPTIONS as readonly string[]).includes(effCountry)
    ? COUNTRY_OPTIONS
    : [effCountry, ...COUNTRY_OPTIONS];
  // trailWCE() chce HeroTrail — dávame mu len `path`, rovnaký vzor ako trailCountry() vyššie
  // (loosely typed) používa AddTripPlan.tsx; trailWCE je prísnejšie typovaná, preto cast.
  const detectedRegion = anchor.length > 0 ? trailWCE({ path: anchor } as unknown as HeroTrail) : null;
  const effRegion = regionOverride || detectedRegion || '';

  const toggleSet = (set: Set<string>, setSet: (n: Set<string>) => void, v: string) => {
    const n = new Set(set);
    if (n.has(v)) n.delete(v); else n.add(v);
    setSet(n);
  };
  /**
   * Zapnutie/vypnutie chipu. `fromMore` = chip z DRUHÉHO radu — len ten vyvolá tichú ponuku
   * miesta, a len pri zapnutí. Pri vypnutí ponuka mizne s ním; keby ostala visieť, pýtala by
   * sa na výlet, ktorý sa práve odvolal.
   */
  const toggleChip = (id: string, fromMore: boolean) => {
    const on = !chips.has(id);
    toggleSet(chips, setChips, id);
    setChipAsk(fromMore && on ? id : (chipAsk === id ? null : chipAsk));
  };
  /**
   * Názov chipu — slovník, s anglickým textom z `tripCategories.ts` ako záchranou. Chip bez
   * prekladu tak ukáže „Campsite", nie holé `camp`.
   */
  const chipTx = (id: string, fallback: string) => {
    const k = `pack.map.chipLabel.${id}`;
    const v = t(k);
    return v === k ? fallback : v;
  };
  /**
   * JEDEN TVAR CHIPU pre všetky rady — vlastné, zbalené aj nové rady NÁVŠTEVY. Markup sa
   * píše raz: dve kópie tej istej značky sa v tomto súbore už raz rozišli.
   */
  const chipBtn = (ch: TripChip, fromMore: boolean) => (
    <button
      key={ch.id}
      type="button"
      aria-pressed={chips.has(ch.id)}
      className={`atl-chip${chips.has(ch.id) ? ' on' : ''}`}
      onClick={() => toggleChip(ch.id, fromMore)}
    >
      <span className="atl-chip-emoji" style={{ fontFamily: FONT_EMOJI }}>{ch.emoji}</span>
      <span className="atl-chip-label">{chipTx(ch.id, ch.label)}</span>
    </button>
  );
  /** To isté pre značky. `label` je HODNOTA v DB, `id` len kľúč prekladu — neprehodiť. */
  const tagBtn = (tag: (typeof TAG_OPTIONS)[number]) => (
    <button
      key={tag.label}
      type="button"
      className={`atl-chip${tags.has(tag.label) ? ' on' : ''}`}
      onClick={() => toggleSet(tags, setTags, tag.label)}
    >
      {APP_NEW && tag.sys
        ? <span className="atl-chip-emoji"><SysIcon name={tag.sys} size={20} /></span>
        : <span className="atl-chip-emoji">{tag.emoji}</span>}
      <span className="atl-chip-label">{(() => { const k = `pack.map.tagLabel.${tag.id}`; const v = t(k); return v === k && tag.fb ? tag.fb : v; })()}</span>
    </button>
  );
  /**
   * RUCH — jedno pole, dva domovy. Pri turistike a aktivite stojí v kroku 4 („O trase"), pri
   * NÁVŠTEVE v kroku 5 („Dojem"), lebo štvorka jej zanikla. `n` je číslo kroku, na ktorom sa
   * má hlásiť ako chýbajúce — inak by červená svietila na obrazovke, kde pole nie je.
   */
  const crowdField = (n: number) => (
                  <div className={`atl-field${missClass(n, !!crowd)}`}>
                    <label>{t('pack.addTrip.log.crowd')}</label>
                    {/* ── RUCH JE CHIP, NIE ROZBAĽOVAČ (Matej 2026-08-26) ──────────────────
                        „ruch by som dal tiež radšej na chipy lebo ako jediné to je na dropdown
                         a nevyzerá to dobre… chip sa bude dať vybrať len jeden."
                        ⚠️ VÝBER JE PRÁVE JEDEN — preto `role="radiogroup"` a nie tie isté
                        pravidlá ako pri povrchu/tagoch, kde sa dá vybrať viac. Druhý klik na
                        vybraný chip voľbu ZRUŠÍ: rozbaľovač mal prázdnu položku, chipy by inak
                        boli jediné pole kroku, ktoré sa nedá vrátiť do „nevybraté".
                        ⚠️ `CROWD_LABELS` sa tu nepoužívajú — sú to SK kľúče do datasetu, nie
                        copy; text ide cez `pack.map.crowdKind.*`. */}
                    <div className="atl-chips" role="radiogroup" aria-label={t('pack.addTrip.log.crowd')}>
                      {CROWDS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          role="radio"
                          aria-checked={crowd === c}
                          className={`atl-chip${crowd === c ? ' on' : ''}`}
                          onClick={() => setCrowd(crowd === c ? '' : c)}
                        >
                          <span className="atl-chip-emoji" style={{ fontFamily: FONT_EMOJI }}>{CROWD_EMOJI[c]}</span>
                          <span className="atl-chip-label">{crowdWord(t, c)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
  );
  /**
   * TICHÁ PONUKA MIESTA — ukáže sa po zapnutí chipu z DRUHÉHO radu (viď jeho komentár nižšie).
   * Renderuje sa pod tým radom, nech je ten kdekoľvek: pri turistike v kroku 4, pri NÁVŠTEVE
   * v kroku 3 (ZÁKLAD), kam sa rad presunul.
   */
  const chipWhereAsk = chipAsk && chips.has(chipAsk) ? (
                              <div className="atl-where">
                                <span className="atl-where-txt">
                                  <b>{t('pack.addTrip.log.whereAsk')}</b>
                                  <i>{t('pack.addTrip.log.whereSkip')}</i>
                                </span>
                                <button
                                  type="button"
                                  className="atl-where-btn"
                                  onClick={() => { setChipAsk(null); startPlacing('comment'); }}
                                >{t('pack.addTrip.log.whereBtn')}</button>
                              </div>
  ) : null;
  // Tlačidlo aj ťahanie (Matej 5. 10. 2026: „na PC sa mi nedalo pretiahnuť fotky ale iba
  // klikom cez tlačítko... to treba zmeniť") idú cez TÚ ISTÚ funkciu — limit, HEIC a poznámky
  // sa nesmú rozísť podľa toho, ktorou cestou fotka prišla.
  const handlePhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    await addPhotoFiles(picked);
  };
  const [photoDrag, setPhotoDrag] = useState(false);
  const photoDropProps = {
    onDragOver: (e: React.DragEvent) => {
      if (!Array.from(e.dataTransfer.types).includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = photos.length >= MAX_PHOTOS ? 'none' : 'copy';
      if (!photoDrag) setPhotoDrag(true);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPhotoDrag(false);
    },
    onDrop: (e: React.DragEvent) => {
      if (!Array.from(e.dataTransfer.types).includes('Files')) return;
      e.preventDefault();
      setPhotoDrag(false);
      void addPhotoFiles(Array.from(e.dataTransfer.files));
    },
  };
  const addPhotoFiles = async (picked: File[]) => {
    const imgs = picked.filter((f) => f.type.startsWith('image/'));
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) { setPhotoNote(`Max ${MAX_PHOTOS} photos reached.`); return; }
    const take = imgs.slice(0, room);
    const results = await Promise.all(take.map((f) => optimizePhoto(f)));
    const ok = results.filter(Boolean) as string[];
    if (ok.length) setPhotos((prev) => [...prev, ...ok].slice(0, MAX_PHOTOS));
    const notes: string[] = [];
    if (imgs.length > room) notes.push(`only ${room} added (max ${MAX_PHOTOS})`);
    const failed = results.length - ok.length;
    if (failed > 0) notes.push(`${failed} couldn't be read — use JPG/PNG (HEIC not supported)`);
    if (picked.length > imgs.length) notes.push(`${picked.length - imgs.length} skipped (not an image)`);
    setPhotoNote(notes.join(' · '));
  };
  // Poradie fotiek (Daniela, 14. 10. 2026): šípky ← → na fotke. Titulka sa drží fotky, nie pozície.
  // TITULNÁ = PRVÁ (15. 10. 2026). Ťuknutie na fotku ju presunie na začiatok a ťah mení
  // poradie (`PhotoSortGrid`); `coverIndex` ostáva len kvôli konceptom uloženým predtým.
  const movePhoto = (from: number, to: number) => {
    setPhotos((prev) => { const n = [...prev]; const [x] = n.splice(from, 1); n.splice(to, 0, x); return n; });
    setCoverIndex(0);
  };
  const removePhoto = (i: number) => {
    setPhotos((prev) => prev.filter((_, idx) => idx !== i));
    setCoverIndex(0);
  };
  // Koncept spred 15. 10. môže niesť titulnú inde než na prvom mieste — dorovnať raz pri obnove.
  useEffect(() => {
    if (coverIndex > 0 && coverIndex < photos.length) movePhoto(coverIndex, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coverIndex, photos.length]);
  /**
   * ── KROK 5 MÁ DVE KARTY (Matej 15. 10. 2026) ───────────────────────────────────────────
   * „Krok 5 by mohol mať dve karty, aby tie foto neboli na scroll: 1/2 bude kto a hodnotenie
   *  a 2/2 budú foto" · „na PC to chcem tiež, lebo je tam scroll na tom paneli".
   * ⚠️ Nie je to nový krok v číselníku — číslo kroku nesie koncept aj známka (`gradeGo`),
   *    a deviata bodka by posunula všetko za ňou. Karta je stav VNÚTRI kroku 5.
   */
  const [photoCard, setPhotoCard] = useState(false);

  const draft = useMemo<LogDraft>(() => {
    const now = Date.now();
    return {
      id: finishTrail ? finishTrail.id : `${isPlan ? 'plan' : 'log'}-${now}`,
      existingTripId,
      finishTripId: finishTrail?.id,
      // Rozlišuje DOPĹŇANIE (prepíš polia) od PREJDENÉHO PLÁNU (prepíš polia AJ trasu, označ
      // za prejdený, zruš plán). Volajúci sa nemá ako spýtať formulára — nesie sa to draftom,
      // rovnakou cestou ako `finishTripId`.
      finishFromPlan: fromPlan || undefined,
      finishReroute: reroute || undefined,
      state: isPlan ? 'planned' : 'walked',
      // Plán nejde cez schvaľovaciu frontu (§4.3 platí len pre walked) — objaví sa hneď.
      // Pri zápise je to placeholder, finálna hodnota sa dorátava pri submite (missingFields).
      approval: isPlan ? 'approved' : 'draft',
      visibility: isPlan ? visibility : undefined,
      // DOPRAVA — len plán a len keď je čo povedať. Prázdne pole sa neukladá ako prázdny
      // reťazec: karta výletu sa pýta `travel?`, nie `travel !== ''`.
      travelMode: isPlan && travelMode ? travelMode : undefined,
      travelFrom: isPlan && travelFrom.trim() ? travelFrom.trim() : undefined,
      // VYZDVIHNUTIE SA SKRÝVA, NEMAŽE SA (Matej 2026-09-03: „nemazať, len skryť").
      // Do 3. 9. 2026 sa pri prepnutí na súkromný z draftu vyhodilo — a keďže draft je aj
      // to, čo sa obnovuje po zavretí sprievodcu, človek, ktorý si prepol viditeľnosť tam
      // a späť, prišiel o vyplnené miesta bez slova. Sľub cudzím ľuďom to stále nie je:
      // do inzerátu (`PartnerEvent.travel`) sa `pickup` dostáva VÝHRADNE vo vetve
      // `isOpen` v PackMap.submitPlan, takže na súkromnom pláne ho nemá kto uvidieť.
      // Draft = pamäť toho, čo si napísal. Inzerát = to, čo z toho vidí svorka.
      pickup: isPlan && pickup ? true : undefined,
      pickupSeats: isPlan && pickup ? pickupSeats : undefined,
      name: name.trim(),
      activity,
      geometry,
      country: effCountry,
      region: effCountry === 'sk' && effRegion ? (effRegion as 'W' | 'C' | 'E') : undefined,
      dateKind: dontRemember ? 'flexible' : 'exact',
      date: dontRemember ? undefined : (date || undefined),
      dateEnd: !dontRemember && isMultiDay ? dateEnd : undefined,
      // Ukladá sa ODPOVEĎ, nie odvodenina: bez nej by sa obnovený koncept vrátil ako
      // jednodňový vždy, keď mu ešte chýba koniec — a s ním by zmizli aj nocľahy.
      multiDay: isMultiDay || undefined,
      crew,
      diff: !isPlan && isHikeLike && diff ? diff : undefined,
      surface: !isPlan && isHikeLike && terrain.size > 0 ? Array.from(terrain) : undefined,
      crowd: !isPlan && crowd ? crowd : undefined,
      tags: tags.size > 0 ? Array.from(tags) : undefined,
      // CHIPY — na pláne rovnako ako na zápise. „Ideme piknikovať" je legitímny plán a chip
      // je jediné miesto, kde sa to dá povedať; náročnosť a ruch sú správy Z CESTY, chip nie.
      chips: chips.size > 0 ? Array.from(chips) : undefined,
      ownAct: chips.has(OWN_CHIP.id) && ownAct.trim() ? ownAct.trim() : undefined,
      // ⚠️ `hazards` sa z formulára UŽ NEPLNÍ (Matej 23. 8.). Nebezpečenstvo sa od kroku 2
      // zapichuje na mapu — tam, kde naozaj je. Chip bez polohy je horší údaj (svorke
      // nepovie kde) a tá istá informácia na dvoch miestach sa rozíde pri prvej úprave.
      // Historické hlasy v `trip_votes.hazards` sa tým nemažú, len prestal pribúdať nový zdroj.
      paws: !isPlan && paws > 0 ? paws : undefined,
      // TITULNÁ FOTKA IDE NA PRVÉ MIESTO (5. 10. 2026). Článok, karty aj stena berú `photos[0]`
      // a `coverIndex` cestou do výletu (`PackMap.tsx`, AddTripDraft → HeroTrail) zanikal —
      // vybraná titulka sa teda ticho nahradila prvou nahranou. Poradie je jediný nosič,
      // ktorému rozumejú všetci čitatelia; úprava výletu (`TripEditPanel`) robí to isté.
      photos: !isPlan && photos.length > 0
        ? [photos[effCoverIndex], ...photos.filter((_, i) => i !== effCoverIndex)]
        : undefined,
      coverIndex: !isPlan && photos.length > 0 ? 0 : undefined,
      coverY,
      note: note.trim() || undefined,
      authorName,
      createdAt: now,
      updatedAt: now,
      step,
      sourceGpx: geometry.kind === 'route' && geometry.path.length > 0 ? sourceGpx : undefined,
    };
  }, [sourceGpx, name, activity, geometry, effCountry, effRegion, dontRemember, date, isMultiDay, dateEnd, crew, isHikeLike, diff, terrain, crowd, tags, chips, ownAct, paws, photos, effCoverIndex, coverY, note, authorName, existingTripId, isPlan, visibility, step, finishTrail, fromPlan, reroute, travelMode, travelFrom, pickup, pickupSeats]);

  // §4.3: toSubmit blokuje odoslanie úplne; toApprove (len walked) rozhoduje draft vs pending.
  const missing = missingFields(draft);
  // `missingFields` vracia i18n KĽÚČE (model nemá jazyk) — text vzniká až tu.
  const missingTx = (keys: string[]) => keys.map((k) => t(k)).join(', ');
  // ── BEZ PSA SA PREJDENÝ VÝLET NEZAPÍŠE (Matej 21. 9. 2026) ──
  // „počíta sa vždy minimálne 1 človek, a ak neoznačí psa pri prejdenom výlete, ukáže mu
  // chybu… pridaj aspoň jedného psa zo svorky." Dogypťan = človek + pes, preto výlet má
  // minimálne dvoch. Plán sa nepýta — posádka sa určuje až pri zápise po prejdení.
  // Kľúč `dog-<id>` je ten istý, aký používa `CompanionPicker` (viď `crewSeededRef`).
  const noDog = !isPlan && !crew.some((c) => c.key.startsWith('dog-'));
  // SPOMIENKOVÝ VÝLET (Matej 12. 10. 2026): zosnulý pes je vo výbere ako každý iný, bez označenia.
  // Pri jeho OZNAČENÍ sa AINUBIS opýta raz za zápis; SPÄŤ ho odznačí. Výlet nenesie nijaký štítok.
  const [memorialAsk, setMemorialAsk] = useState<{ key: string; name: string } | null>(null);
  const memorialAskedRef = useRef<Set<string>>(new Set());
  const deceasedKeys = new Map((myDogs ?? []).filter((d) => d.deceased).map((d) => [`dog-${d.id}`, d.name]));
  const changeCrew = (next: Companion[]) => {
    const had = new Set(crew.map((c) => c.key));
    const fresh = next.find((c) => !had.has(c.key) && deceasedKeys.has(c.key) && !memorialAskedRef.current.has(c.key));
    setCrew(next);
    if (fresh) {
      memorialAskedRef.current.add(fresh.key);
      setMemorialAsk({ key: fresh.key, name: deceasedKeys.get(fresh.key) || fresh.name });
    }
  };
  const canSubmit = missing.toSubmit.length === 0 && !multiDayIssue && !noDog;
  // ZNÁMKA VÝLETU — vstupy zo stavu sprievodcu; počíta ju LEN `gradeFromInputs` (lib/tripGrade.ts).
  // Parkovisko = položená značka skupiny parking, tip = warning alebo comment (krok 2).
  const gradeResult = useMemo(() => {
    const kinds = new Set([...(placedNotes ?? []), ...(existingNotes ?? [])].map((n) => groupOf(n.kind as NoteKind)));
    return gradeFromInputs({
      desc: note,
      photos: photos.length,
      route: geoDone,
      parking: kinds.has('parking'),
      tip: kinds.has('warning') || kinds.has('comment'),
    });
  }, [note, photos.length, geoDone, placedNotes, existingNotes]);
  /** „Doplniť →": popis = krok 3, fotky = krok 5 (ten istý, kde stojí karta), trasa = 1, parkovisko a tip = 2. */
  const gradeGo = (p: GradePoint) => {
    // Fotky stoja v kroku 5 a známka má od 15. 10. vlastný krok — najprv tam, potom k poľu.
    if (p === 'photos') {
      setPhotoCard(true);
      setStep(5);
      window.setTimeout(() => {
        document.querySelector('.atl-photo-drop')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 80);
      return;
    }
    if (p === 'desc') { setPhotoCard(false); setStep(5); return; }
    if (p === 'route') { setStep(1); return; }
    setStep(2);
  };
  const finalApproval: ApprovalStatus = missing.toApprove.length === 0 ? 'pending' : 'draft';

  // §5.3 poistka — pýta sa, nezablokuje. `onPickExisting` (živí duchovia počas kreslenia) tu nie
  // je zapojený (nie je v props kontrakte tohto komponentu) — len submit-time kontrola.
  // existujúca magistrála je zámerný presný repeat, nie kandidát na duplicitu — nepýtať sa.
  // ⚠️ Pri dopĺňaní sa duplicita NEHĽADÁ: dopĺňaný výlet je v `allTrails` sám, takže by
  // našiel seba a pýtal sa „naozaj chceš zapísať to isté ešte raz?" pri každom uložení.
  const dup = useMemo(() => (existingTripId || finishTrail ? null : findDuplicate(geometry, allTrails)), [existingTripId, finishTrail, geometry, allTrails]);

  // Priebežné ukladanie. `draft` je `useMemo`, takže effect beží len keď sa naozaj niečo
  // zmenilo — nie na každý render. Prázdny formulár sa neukladá, inak by otvorenie a
  // zatvorenie ADD flow bez jediného písmena prepísalo zálohu skutočnej rozrobenej práce.
  useEffect(() => {
    if (restored) return; // ponuka na obnovu je na obrazovke — nezmaž, čo ponúkame
    // Dopĺňanie existujúceho výletu NIE JE rozrobený náčrt. Bez tejto brzdy by prepísalo
    // zálohu skutočne rozrobeného výletu a ten by sa už nemal ako vrátiť.
    if (finishing) return;
    const hasSomething = !!draft.name || (draft.geometry?.kind === 'route' && draft.geometry.path.length > 0);
    if (!hasSomething) return;
    const { photos: _photos, ...withoutPhotos } = draft;
    writeAddDraft(withoutPhotos as AddTripDraft);
  }, [draft, restored]);
  // Fotky idú do IndexedDB zvlášť (addTripModel.ts → writeDraftPhotos) — len keď sa zmenia,
  // nie s každým písmenom v príbehu. Tie isté brzdy ako draft: ponuka obnovy na obrazovke
  // a dopĺňanie uloženého výletu nesmú prepísať fotky rozrobeného.
  // `draftHasBody` je v závislostiach ako PRÍZNAK (nie `name`/`geometry` samotné): fotky pridané
  // skôr než názov či trasa sa inak nezapísali nikdy, a s celým `name` by sa zapisovali s každým písmenom.
  const draftHasBody = !!name || (geometry?.kind === 'route' && geometry.path.length > 0);
  useEffect(() => {
    if (restored || finishing) return;
    if (!draftHasBody) return;
    void writeDraftPhotos(photos);
  }, [photos, restored, finishing, draftHasBody]);

  /**
   * ── PREVÝŠENIE SA DOPOČÍTA EŠTE PRED ZÁPISOM (Matej 2026-08-25, Rokoš: „prevýšenie
   *    pri rokoši chýba — skontroluj prečo sa nezapísalo") ────────────────────────────────
   *
   * Výšky ťahá `GeometryPicker` z proxy po každej kotve a kým nie sú, readout ukazuje `↑ …`.
   * HOTOVO na to ale NIKDY nečakalo: kto dokreslil trasu a hneď pokračoval — a to je normálny
   * postup, nie zhon — uložil výlet s `ascentM: null`. Číslo sa už nemalo kde dopočítať
   * (prepočet spúšťa jedine ďalší klik do mapy, a ten po dokreslení nepríde), takže výlet
   * ostal bez prevýšenia natrvalo. Navonok to nevyzerá ako chyba, len ako trasa po rovine.
   *
   * Druhá, rovnako tichá príčina: proxy odmietne (rate limit 150/h na člena) — vtedy je pole
   * prázdne tak či tak a čakať nemá zmysel.
   *
   * Preto: dopočítaj TU, ale s krátkym stropom. Zápis je jediný moment, keď človek aj tak
   * čaká, takže sekunda navyše nikoho nezdrží; a keď sieť mlčí, po `ASCENT_WAIT_MS` sa uloží
   * bez prevýšenia — presne ako doteraz. Nikdy sa neuloží NIŽŠIE číslo než sa dá získať:
   * `calibratedAscent` beží nad celou stopou odznova (§5.2a), nie po častiach.
   */
  const [saving, setSaving] = useState(false);
  const ASCENT_WAIT_MS = 4000;

  const resolveAscent = async (): Promise<number | null> => {
    if (metricsRef.current.ascentM != null) return metricsRef.current.ascentM;
    const g = draft.geometry;
    if (!g || g.kind !== 'route') return null;
    const path = g.snapPath?.length ? g.snapPath : g.path;
    if (path.length < 2) return null;
    const sampled = interp(path, SPACING);
    if (missingElevationCount(sampled) === 0) return calibratedAscent(path, elevAt);
    try {
      await Promise.race([
        ensureElevations(sampled),
        new Promise((res) => setTimeout(res, ASCENT_WAIT_MS)),
      ]);
    } catch { /* sieť mlčí — uloží sa bez prevýšenia, rovnako ako doteraz */ }
    // Aj čiastočná cache dá lepšie číslo než nič: `calibratedAscent` chýbajúce body preskočí.
    return missingElevationCount(sampled) < sampled.length ? calibratedAscent(path, elevAt) : null;
  };

  // Poistka proti dvojitému ťuknutiu: `saving` je stav (ďalší render), druhý ťuk ho ešte nevidí.
  const submittingRef = useRef(false);
  const doSubmit = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    try {
    setSubmitError('');
    setSaving(true);
    let ascentM: number | null = null;
    try { ascentM = await resolveAscent(); } finally { setSaving(false); }
    const finalDraft: AddTripDraft = {
      ...draft,
      approval: finalApproval,
      km: metricsRef.current.km > 0 ? Number(metricsRef.current.km.toFixed(1)) : undefined,
      ascentM: ascentM ?? undefined,
      minutes: metricsRef.current.minutes ?? undefined,
    };
    const ok = onSubmit(finalDraft);
    if (!ok) {
      const k = 'pack.addTrip.saveFailed';
      const v = t(k);
      setSubmitError(v === k ? "Couldn't save — storage might be full. Remove something and try again." : v);
      return;
    }
    // Odoslané = už to nie je rozpracované. Bez tohto by sa pri ďalšom otvorení ponúkalo
    // obnoviť výlet, ktorý je dávno v zozname.
    // ⚠️ Pri dopĺňaní sa záloha NEMAŽE — patrí inému, naozaj rozrobenému výletu.
    if (!finishing) clearAddDraft();
    setShowDupWarning(false);
    } finally { submittingRef.current = false; }
  };
  const handleSubmit = () => {
    if (!canSubmit || saving) return;
    if (dup && !dupConfirmed) { setShowDupWarning(true); return; }
    void doSubmit();
  };
  const confirmDuplicate = () => { setDupConfirmed(true); void doSubmit(); };

  // ── SPRIEVODCA ────────────────────────────────────────────────────────────────────────
  // Poradie krokov je Matejovo (23. 8.), doslova. Kľúč nesie nadpis aj vetu „čo tu mám robiť";
  // ⚠️ Veta „čo tu mám robiť" už NEEXISTUJE v krokoch 3–5 (Matej 2026-08-24) — kľúče
  // `pack.addTrip.step.hint.basics/about/rest` ostávajú v slovníku ako doklad, ale nikto
  // ich nečíta. `STEP_KEYS` slúži naďalej názvom krokov v bodkách 1–5.
  // ⚠️ ŠIESTY KĽÚČ PATRÍ LEN PLÁNU (26. 8.) — zápis sa na krok 6 nikdy nedostane
  // (`STEP_SEQ` ho pre `walked` nemá). Pole je indexované ČÍSLOM KROKU, nie poradím, takže
  // nová položka musí ísť na koniec; vsunúť ju medzi ostatné by prečíslovalo kroky
  // v uložených náčrtoch.
  // ⚠️ SIEDMY KĽÚČ PATRÍ LEN NÁVŠTEVE (1. 9. 2026) — „Čo to bolo za miesto". Ide na KONIEC
  // z toho istého dôvodu ako šiesty: pole je indexované ČÍSLOM kroku, nie poradím, takže
  // vsunutie medzi ostatné by prečíslovalo kroky v uložených konceptoch.
  // ⚠️ ÔSMY KĽÚČ = ZNÁMKA (Matej 15. 10. 2026: „to známkovanie by mohlo byť až úplne v závere =
  // krok číslo 6"). Na KONIEC z toho istého dôvodu ako šiesty a siedmy; na obrazovke je to
  // šiesta bodka zápisu (číslo bodky = pozícia v poradí, nie číslo kroku). Plán ho nemá.
  const STEP_KEYS = ['route', 'notes', 'basics', 'about', 'rest', 'departure', 'what', 'grade'] as const;
  const stepKey = STEP_KEYS[step - 1] ?? 'route';

  // MAGISTRÁLA sa nekreslí, VYBERÁ sa zo zoznamu (§1/§2 zadania journey-pick) — v tom prípade
  // krok 1 nie je mapa, ale výber, takže lišta kreslenia by nemala čo obsluhovať.
  const journeyPicking = journeyPick && !drawManually;
  const drawingStep = !!activity && step === 1 && !journeyPicking && !restored;

  // KROK 2 JE TIEŽ NA MAPE (Matej 2026-08-23). Formulárové prostredie sa vracia až krokom 3 —
  // odkazy sa pichajú do mapy, takže obrazovkou musí byť mapa, nie zoznam otázok o nej.
  const notesStep = !!activity && step === 2 && !restored;
  const mapPhase: 'off' | 'draw' | 'notes' = drawingStep ? 'draw' : notesStep ? 'notes' : 'off';
  useEffect(() => { onMapPhase?.(mapPhase); }, [mapPhase, onMapPhase]);
  /**
   * ⚠️ HLÁSI SA PRÍZNAK, NIE POLE SÚRADNÍC. Hore z toho treba len „existuje geometria?", a pole
   * by bola nová referencia pri každom vykreslení ⇒ `setState` v PackMap ⇒ ďalšie vykreslenie
   * ⇒ nekonečná slučka. Boolean sa mení len vtedy, keď sa naozaj zmení odpoveď.
   *
   * 🔴 PLATÍ AJ PRE OZNAČENÚ OBLASŤ (Matej 1. 9. 2026: „pri 4. kroku nastane zoom out na celé
   *    Slovensko… má to zostať zoomnuté na tom bode"). Príznak riadi `hold` v `FitBounds`
   *    (PackMap) — teda vetu „kým existuje nakreslená trasa, výrez patrí jej". Kým sa pýtal
   *    LEN na trasu, návšteva ho nikdy nezapla: pri odchode z mapových krokov sa `dock`
   *    prepol, rámovanie sa spustilo znova a odzoomovalo na celú krajinu. Zapisovateľ pritom
   *    práve označil sto metrov.
   */
  const hasDrawnGeo = geometry.kind === 'route'
    ? ((geometry.snapPath?.length ? geometry.snapPath.length : geometry.path.length) >= 2)
    : !!geometry.center;
  useEffect(() => { onHasRoute?.(hasDrawnGeo); }, [hasDrawnGeo, onHasRoute]);
  useEffect(() => () => { onHasRoute?.(false); }, [onHasRoute]);
  useEffect(() => () => { onMapPhase?.('off'); }, [onMapPhase]);


  // DOROVNANIE PO OBNOVE. Beží až keď je geometria naozaj v stave (obnova ju nastavuje
  // v tom istom kliku) a mapa existuje; padding zhora nechá miesto AInubisovi, zdola panelu.
  useEffect(() => {
    if (!refitRef.current) return;
    const map = mapRef.current;
    if (!map) return;
    const pts: LatLngTuple[] = geometry.kind === 'route'
      ? (geometry.snapPath?.length ? geometry.snapPath : geometry.path)
      : geometry.center ? [geometry.center] : [];
    if (!pts.length) return;
    refitRef.current = false;
    // ⚠️ VODOROVNÚ REZERVU DRŽÍ `dockPadX()`, NIE ČÍSLO 24 (Matej 2026-08-26: „mapu treba
    // vycentrovať… na stred medzi ľavým panelom a pravým okrajom"). S 24 px na oboch stranách
    // sa trasa vycentrovala do CELÉHO okna a jej ľavá časť skončila pod ľavým stĺpcom.
    const [padL, padR] = dockPadX();
    map.fitBounds(L.latLngBounds(pts), {
      paddingTopLeft: [padL, 110],
      paddingBottomRight: [padR, 260],
      maxZoom: 15,
      animate: true,
    });
  }, [geometry, mapRef]);

  // Krok 1 sa neopúšťa bez geometrie — aj keby to bol len najmenší zápis (štart a cieľ).
  // Inak by človek prešiel celý sprievodca a spadol až na uložení.
  // ⚠️ CHIP PRI NÁVŠTEVE JE POVINNÝ (Matej 1. 9. 2026: „povinný"). Bez neho by odmena po
  // zápise („👀 NÁVŠTEVA · 🌳 PARK · ZÁPAD") skončila polovičná — a mapa by nemala čo
  // o mieste povedať, keďže návšteva nemá ani náročnosť, ani povrch.
  const ownActMissing = effMainChip === OWN_CHIP.id && !ownAct.trim();
  const nextBlocked = (step === 1 && !geoDone) || (step === 7 && (!effMainChip || ownActMissing));

  /**
   * ── PLÁN MÁ TRI KROKY, ZÁPIS PÄŤ (Matej 2026-08-25, rozšírené 26. 8.) ─────────────────
   *
   * „pri plánovaní výletu bude kreslenie trasy a druhý krok bude názov, dátum, fotka sa
   *  priidá z našej databázy" — kroky 2 (odkazy), 4 (o trase) a 5 (hodnotenie, fotky) sú
   * o mieste, na ktorom človek ešte nebol. Do teraz nimi plán PRECHÁDZAL, len boli z väčšiny
   * prázdne, takže sa tváril ako nedokončený zápis.
   *
   * ⚠️ ČÍSLA KROKOV SA NEPREČÍSLOVALI — mení sa PORADIE, ktorým sa nimi chodí. Krok „základ"
   * ostáva trojkou v celom súbore (`step === 3`, `stepMissing[3]`, autosave `restored.step`);
   * plán ho len ukáže ako druhý v číselníku. Prečíslovanie by znamenalo, že rozrobený draft
   * uložený pred touto zmenou by sa obnovil na inom kroku, než na ktorom človek skončil.
   *
   * ── TRETÍ KROK PLÁNU = ODCHOD (Matej 2026-08-26) ──────────────────────────────────────
   * „2. krok by som dal meno, miesto a detaily a 3. krok by som pridal kedy + doprava na
   *  miesto… ako idem na výlet (autom, vlakom…) a odkiaľ idem, ľudia sa môžu vyzdvihnúť
   *  po ceste."
   * Preto DÁTUM a VIDITEĽNOSŤ odišli z trojky do šestky: trojka odpovedá „čo to je a kde",
   * šestka „kedy a ako sa tam dostaneme". Vyzdvihnutie a viditeľnosť stoja vedľa seba
   * zámerne — na súkromnom výlete nie je koho vyzdvihnúť, takže sa políčko ani neukáže.
   * Šestka je NOVÉ číslo, nie posunutá štvorka: štvorka a päťka patria zápisu a plán cez ne
   * neprechádza. Nižšie voľné číslo neexistuje.
   */
  /**
   * ── NÁVŠTEVA: PÄŤ KROKOV V INOM PORADÍ (Matej 1. 9. 2026) ────────────────────────────
   *
   * „v prípade VISIT ešte človek netuší, čo ide zapisovať… nemala by byť 1. vec kategória
   *  visit, potom oblasť atď."
   *
   * Pri HIKE je mapa samovysvetľujúca (turistika = trasa). Pri NÁVŠTEVE dostal človek pokyn
   * „klikom označ oblasť" na miesto, ktoré ešte nepomenoval — v hlave má „boli sme na hrade
   * v Devíne", nie kruh v mape. Preto ide chip PRED mapu: 7 Čo · 1 Miesto · 2 Odkazy ·
   * 3 Základ · 5 Dojem.
   *
   * ⚠️ KROKOV OSTÁVA PÄŤ. Krok 4 („O mieste") zanikol — keď hlavné miesto odišlo dopredu
   *    a značky do ZÁKLADU, ostal v ňom len ruch, a ten sadol k hodnoteniu a fotkám do DOJMU.
   * ⚠️ ČÍSLA SA NEPREČÍSLOVALI, mení sa PORADIE, ktorým sa nimi chodí — ten istý postup ako
   *    pri pláne. Prečíslovanie by znamenalo, že koncept uložený pred touto zmenou by sa
   *    obnovil na inom kroku, než na ktorom človek skončil.
   */
  const STEP_SEQ = useMemo<readonly number[]>(
    () => (isPlan ? [1, 3, 6] : isChipFirst ? [7, 1, 2, 3, 5, 8] : [1, 2, 3, 4, 5, 8]),
    [isPlan, isChipFirst],
  );
  const seqPos = Math.max(0, STEP_SEQ.indexOf(step));
  /**
   * Zámok pri dopĺňaní konceptu — v POZÍCIÁCH, z toho istého dôvodu ako `maxPos`.
   * `minStep` je číslo kroku („od ZÁKLADU vyššie"), a pri NÁVŠTEVE by `n >= minStep` pustilo
   * aj sedmičku (ČO), teda krok, ktorý stojí PRED zamknutou mapou.
   * ⚠️ Nedá sa to napísať ako `indexOf(minStep)`: bez zámku je `minStep` JEDNOTKA, ktorá pri
   *    NÁVŠTEVE stojí až na druhom mieste — a číselník by sa zamkol celý, hoci sa nič
   *    nezamyká. Nula znamená „nič nie je pod zámkom".
   */
  const minPos = finishingDraft ? Math.max(0, STEP_SEQ.indexOf(minStep)) : 0;
  const isLastStep = step === STEP_SEQ[STEP_SEQ.length - 1];
  /**
   * Nasledujúci krok V PORADÍ (nie `step + 1`) — pri pláne je za jednotkou trojka, pri
   * NÁVŠTEVE je za sedmičkou jednotka.
   * ⚠️ POSUN JE PODĽA INDEXU, NIE PODĽA VEĽKOSTI ČÍSLA. `find(v => v > n)` fungovalo, kým
   * bolo poradie rastúce; pri NÁVŠTEVE (7 · 1 · 2 · 3 · 5) nenašlo za sedmičkou nič a ĎALEJ
   * skočilo rovno na posledný krok.
   */
  const stepAfter = (n: number) => {
    const i = STEP_SEQ.indexOf(n);
    return i >= 0 && i < STEP_SEQ.length - 1 ? STEP_SEQ[i + 1] : STEP_SEQ[STEP_SEQ.length - 1];
  };

  /**
   * ⚠️ OBNOVA MÔŽE PRISTÁŤ NA KROKU, KTORÝ V PORADÍ NIE JE. Autosave (`readAddDraft`) drží
   * číslo kroku, a rozrobený zápis prepnutý na plán — alebo draft uložený pred touto zmenou —
   * tak vie skončiť na dvojke či štvorke, ktoré plán nemá. Bez tohto dorovnania by päta
   * nevykreslila ani „Ďalej", ani „Uložiť" (`isLastStep` je false a `stepAfter` by vrátil
   * najbližší vyšší krok až po kliku, ktorý sa nedá spraviť) — obrazovka bez východu.
   * Skáče sa DOZADU na najbližší platný krok, nie dopredu: dopredu by to preskočilo pole,
   * ktoré človek ešte nevyplnil.
   */
  useEffect(() => {
    if (STEP_SEQ.includes(step)) return;
    const back = [...STEP_SEQ].reverse().find((v) => v < step);
    setStep(back ?? STEP_SEQ[0]);
  }, [STEP_SEQ, step]);

  const goNext = () => {
    if (nextBlocked) return;
    if (step === 5 && !isPlan && !photoCard) { setPhotoCard(true); return; }
    const next = stepAfter(step);
    if (next === 5) setPhotoCard(false);
    setStep(next);
  };
  const goPrev = () => {
    if (step === 5 && photoCard) { setPhotoCard(false); return; }
    const prev = seqPos > 0 ? STEP_SEQ[seqPos - 1] : null;
    // Zo známky späť = na fotky (2/2), lebo z nich človek prišiel.
    if (prev === 5) setPhotoCard(true);
    if (prev != null && seqPos - 1 >= minPos) { setStep(prev); return; }
    if (finishing) { onClose(); return; }
    setActivity('');
    setTripMode(null);
    setPendingActivity(null);
  };

  // ── KROK 2: ODKAZY NA TRASU ───────────────────────────────────────────────────────────
  // Matej: „pridaj na trasu ODKAZY (pri logu): parkovisko? — na každé bude vyzvaný, kde si
  // parkoval; bolo na trase nebezpečenstvo? tajné miesto, tip?" Tri otázky, každá
  // preskočiteľná. Existujúci systém zápisov sa len VYVOLÁ — nič nové sa nestavia.
  const NOTE_EMOJI: Partial<Record<NoteGroup, string>> = { parking: '🅿️', warning: '⚠️', comment: '🐶' };
  const NOTE_GROUPS_ORDER: NoteGroup[] = ['parking', 'warning', 'comment'];
  /** Druh, ktorého samolepku nesie tlačidlo skupiny (tá istá ako na mape). */
  const NOTE_KIND: Record<string, string> = { parking: 'parking', warning: 'hazard', comment: 'note' };
  /**
   * ── VIACERO ZNAČIEK ZA SEBOU (Matej 2026-08-27) ──────────────────────────────────────────
   *
   * „po vybratí smie človek klikať viacero miest za sebou bez prepínania."
   *
   * Do 27. 8. sa otázka po KAŽDEJ položenej značke sama posunula ďalej — takže dve parkoviská
   * (a na viacdňovke aj dva nocľahy) sa nedali označiť bez toho, aby sa človek vrátil
   * o otázku späť. Zadanie to menuje pri nocľahu, ale je to tá istá chyba pri všetkých
   * skupinách, preto sa opravuje raz a pre všetky.
   *
   * ⚠️ ČO POSUN NAHRADILO: potvrdenie, že zápis prebehol, nesie zoznam položených značiek
   * (`PlacedNotes` pod otázkou) a počítadlo v pilulke skupiny. Bez jedného z nich by človek
   * naozaj nevedel, či sa značka uložila — a práve to bol pôvodný dôvod auto-posunu.
   * ⚠️ Vedľajší dôsledok, s ktorým treba rátať: krok 2 sa odteraz NEDÁ prejsť bez ťuknutia
   * na ĎALEJ. To je zámer — preskočenie má byť vedomé (rovnaký dôvod, prečo tu nie je jedno
   * tlačidlo „pokračovať" cez celý krok).
   */
  const placedCount = placedNotes?.length ?? 0;
  // UNIKÁT NA MAPE = UNIKÁT V ŠTÍTKU (Matej 22. 11. 2026: „tip má nový druh… unikát — a zobrazí sa aj
  // v tagu, chápeš?“). Značka `unique` z kroku 2 zapne štítok Unique v kroku 4 raz; človek ho smie zrušiť.
  const uniqueAutoRef = useRef(false);
  useEffect(() => {
    if (uniqueAutoRef.current || !(placedNotes ?? []).some((n) => n.kind === 'unique')) return;
    uniqueAutoRef.current = true;
    setTags((prev) => (prev.has('Unique') ? prev : new Set([...prev, 'Unique'])));
  }, [placedNotes]);

  /**
   * ── KROK SA OTVÁRAL V STAVE, KTORÝ SI SÁM ZAKAZOVAL (Matej 2026-08-27, oprava 28. 8.) ──
   *
   * Po HOTOVO sa mapa vycentruje na CELÚ trasu (`fitBounds` nižšie, strop z15). Devätnásť
   * kilometrov sa zmestí až okolo z13 — lenže zapichnutie odkazu vyžaduje
   * `TRIP_HOLD_MIN_ZOOM`. Prvé, čo appka po vstupe do kroku 2 povedala, bolo teda
   * „Parkovisko — priblíž si mapu": sama si nastavila výrez, v ktorom sa nedá nič urobiť.
   *
   * Rieši sa to priblížením, NIE znížením prahu — parkovisko sa má trafiť na meter
   * (feedback_prah_z_ineho_kontextu_zabije_vnoreny_tok).
   *
   * ⚠️ LEN KEĎ JE MAPA ĎALEJ, NEŽ TREBA. Kto si už priblížil svoje parkovisko, nesmie mu
   * výrez odskočiť pod rukou. A po zrušení označovania sa NEVRACIA nič: človek si medzitým
   * mohol mapu posunúť tam, kam naozaj chcel.
   * Stred berieme z TRASY, nie z okna: na telefóne je trasa vrámovaná nad dok (dolná tretina
   * obrazovky), takže geometrický stred mapy leží pod ňou a priblíženie doňho by trasu
   * vytlačilo z výrezu.
   */
  const zoomForPlacing = () => {
    const map = mapRef.current;
    if (!map || map.getZoom() >= TRIP_HOLD_MIN_ZOOM) return;
    const pts: LatLngTuple[] = geometry.kind === 'route'
      ? ((geometry.snapPath?.length ? geometry.snapPath : geometry.path) as LatLngTuple[])
      : geometry.center ? [geometry.center] : [];
    const center = pts.length ? L.latLngBounds(pts).getCenter() : map.getCenter();
    map.flyTo(center, TRIP_HOLD_MIN_ZOOM, { duration: 0.6 });
  };

  /**
   * ── ODKAZY SA OTVORIA NA OZNAČENEJ OBLASTI, NIE NA MAPE KRAJINY (Matej 1. 9. 2026) ─────
   *
   * „pri 3. sa obrazovka ukotví na tento polomer a na detail oblasti, nie na veľkom
   *  zoomoute… človek nemusí viac zoomovať — pridá ODKAZY."
   *
   * Do teraz sa mapa po HOTOVO nehla: kruh mal 100 m, mapa ostala tam, kde človek naposledy
   * skončil, a on musel pred prvou značkou znova približovať — teda urobiť dvakrát to isté.
   * Rámuje sa PODĽA POLOMERU (`toBounds`), nie pevným číslom priblíženia: 500 m kruh sa inak
   * do okna nezmestí a 50 m by v ňom bol bodka.
   * ⚠️ Beží LEN pri vstupe do kroku (`ref`), nie pri každej zmene geometrie — inak by mapa
   *    odskočila späť zakaždým, keď človek pri pichaní značiek posunie výrez.
   * ⚠️ Rezervu drží `dockFitPadding()`, nie čísla — dok aj bublina AInubisa stoja nad mapou.
   */
  const notesFitRef = useRef(false);
  useEffect(() => {
    if (step !== 2) { notesFitRef.current = false; return; }
    if (notesFitRef.current) return;
    const map = mapRef.current;
    if (!map || geometry.kind !== 'area' || !geometry.center) return;
    notesFitRef.current = true;
    // ⚠️ NIE `L.circle(...).getBounds()` — Leaflet ho počíta cez `this._map`, takže kruh, ktorý
    //    na mape nie je, spadne na `layerPointToLatLng` of undefined a zhodí celý sprievodca.
    //    `LatLng.toBounds(m)` je štvorec so stranou v metroch, teda priemer, nie polomer.
    const r = geometry.radiusM || AREA_DEFAULT_M;
    map.fitBounds(L.latLng(geometry.center).toBounds(r * 2), {
      ...dockFitPadding(notePanelH()), maxZoom: 17, animate: true,
    });
  }, [step, geometry, mapRef]);

  /**
   * ── CHIP ZAPÍNA OZNAČOVANIE, NIE JE TO FILTER (Matej 2026-08-27) ──────────────────────
   *
   * „chip → OZNAČ" boli dva kliky na jednu vec a chip s bodovým štítkom pri sebe vyzeral
   * ako filter, nie ako voľba. Odteraz je ťuk na chip celá akcia: skupina s jediným druhom
   * (parkovisko, tip) spustí označovanie rovno, skupina s deviatimi (upozornenie) najprv
   * vysunie rad hrozieb a označovanie spustí ťuk do neho — poradie „najprv viem ČO
   * označujem, potom ukazujem KDE" ostáva (Matej 28. 8., rozhodnutie o úlohe 5).
   * Vedľajší zisk: parkovisko prestalo byť predvybraté, lebo predvoľba už neexistuje —
   * nič sa nezapichne bez ťuku do chipu.
   */
  const startPlacing = (g: NoteGroup, k?: NoteKind) => {
    zoomForPlacing();
    onPlaceNote?.(g, k);
  };

  // ── OVLÁDANIE NA MAPE ─────────────────────────────────────────────────────────────────
  // Jedna lišta, dva kroky. V kroku 1 nesie nástroje kreslenia (kreslí si ich picker sám),
  // v kroku 2 dostane cez `panel` otázky o odkazoch — tvar ani miesto ovládania sa pod prstom
  // nemenia, mení sa len to, na čo sa pýta.
  // NA PC OSTÁVA KROK 2 V PANELI. Matejova výhrada bola mobilná („nie prostredie krokov,
  // ale dolný panel") a na PC panel STOJÍ VEDĽA mapy — mapa je tam vidno aj tak, takže
  // presúvať otázky do doku by len znamenalo, že vedľa seba svietia dve škatule a jedna
  // z nich je prázdna.
  // ⚠️ KROK 2 JE V LIŠTE VŽDY (Matej 2026-08-24). Do 24. 8. tu stálo `&& !besidePanel`, takže
  // na PC sa tie isté tri otázky kreslili do panela vedľa mapy. Bol to jediný krok s dvoma
  // podobami — a práve on hovorí „ukáž na mape, kde si parkoval".
  const notesInBar = notesStep;
  // MOŽNOSTI SÚ VIDNO HNEĎ (Matej 2026-08-23: „človek nevie čo može označiť, nevidí možnosti…
  // musia byť ihned viditelne nie schované že najprv vyber bod a potom tam daj niečo čo ani
  // nevieš čo je"). Otázka „bolo tam nebezpečenstvo?" mala jediné tlačidlo OZNAČ NA MAPE a
  // deväť druhov hrozby sa vynorilo až v paneli PO umiestnení bodu.
  // Platí len pre skupiny, kde je naozaj z čoho vyberať — parkovisko a tip majú jeden druh,
  // takže mriežka s jednou dlaždicou by bola ozdoba a nie voľba.

  /**
   * ── RÁMOVANIE OBOCH MAPOVÝCH KROKOV MÁ JEDNÉHO VLASTNÍKA ──────────────────────────────
   *
   * Stál tu druhý `fitBounds` (strážca `fittedRef`) s dvoma výrezmi: celá trasa po dokreslení
   * (Matej 23. 8.: „po dokončení trasy nech človek vidí celú trasu") a pri otázke o parkovisku
   * štvorec ~400 m okolo štartu (Matej 25. 8.: „daj zoom na štart, tam bude parkovisko").
   *
   * ⚠️ ZOOM NA ŠTART ZANIKOL 26. 8. — je to ZMENA MATEJOVHO VLASTNÉHO ZADANIA Z 25. 8., nie
   * jeho opomenutie: „v 2. kroku mi pozícia uteká ďaleko a musím vždy zoomovať — pozícia musí
   * byť celá čo najviac zoomnutá, aby sa zmestila do časti, kde je viditeľná mapa."
   * Vlani to malo logiku pri JEDNEJ z troch otázok; v praxi to znamenalo, že hneď po dokreslení
   * trasy mapa odskočila na jej začiatok a zvyšok ostal mimo okna. Kto parkoval inde než na
   * štarte, musel aj tak oddialiť — a kto chcel pichnúť tip, videl najprv cudzí výrez.
   *
   * Rámovanie robí odteraz JEDEN effect nižšie (spúšťač `mapPhase`). Dva fity na tú istú
   * obrazovku sa aj tak prebíjali: druhý prepísal prvý, len s oneskorením a animáciou —
   * a práve to vyzeralo, že mapa „ujde" sama od seba.
   */
  /**
   * ── KROK 2 = JEDEN PANEL, TRI RÔZNE TLAČIDLÁ (Matej 21. 11. 2026) ─────────────────────
   * „vadí mi to pridávanie upozornení, musíme to zjednodušiť, lebo sám neviem, čo mám robiť,
   *  a to som to postavil". Zanikli tri otázky po sebe (P → N → T), stopa pilulák modrá /
   *  červená / zelená aj body `+3` v tomto kroku — body ostávajú len v rozpise odmeny na konci.
   *
   * Otázka je jedna („Čo má vedieť ďalší?"), odpoveď sú tri rovnocenné tlačidlá. Ťuk = rovno
   * označovanie na mape (`startPlacing`). Druh nebezpečenstva sa vyberá AŽ po zapichnutí
   * (formulár značky ho ponúka a predvolené je všeobecné ⚠️ `hazard`); parkovisko a tip majú
   * jeden druh. Ľubovoľný počet značiek, žiadne poradie. ĎALEJ je vždy aktívne — bez značiek
   * znamená „nič na hlásenie".
   */
  const notesBody = (
    <>
      {/* Bez otázky nad riadkami — tú istú vec hovorí AINUBIS v bubline hore (Matej 21. 11. 2026). */}
      {/* JEDEN RIADOK NA DRUH (Matej 21. 11. 2026: „prečo sú 3 vedľa seba a potom to isté aj pod sebou?“).
          Riadok je zároveň ponuka (ťuk = zapichni na mape) aj zoznam toho, čo už je zapichnuté (× zmaže).
          Tlačidlá a pod nimi chipy hovorili dvakrát to isté. */}
      <div className="atl-nrows" role="group" aria-label={t('pack.addTrip.step.name.notes')}>
        {NOTE_GROUPS_ORDER.map((g) => {
          const mine = (placedNotes ?? []).filter((n) => groupOf(n.kind as NoteKind) === g);
          const add = () => startPlacing(g, g === 'warning' ? 'hazard' : undefined);
          return (
            <div key={g} className="atl-nrow" role="button" tabIndex={0} onClick={add}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); add(); } }}>
              {/* Samolepka z mapy (tip = tabuľka s packou); emoji len na webe bez samolepiek. */}
              <b className="atl-nrow-ic">{noteStickerSrc(NOTE_KIND[g])
                ? <img src={noteStickerSrc(NOTE_KIND[g])!} alt="" draggable={false} />
                : <span aria-hidden="true" style={{ fontFamily: FONT_EMOJI }}>{NOTE_EMOJI[g] ?? ''}</span>}</b>
              <span className="atl-nrow-txt">
                <span className="atl-nrow-name">{t(`pack.mapNotes.group.${g}`)}</span>
                {mine.length > 0 && (
                  <span className="atl-nrow-have">
                    {mine.map((n, i) => (
                      <button key={n.id || i} type="button" className="atl-nrow-x" disabled={!n.id || !onRemoveNote}
                        aria-label={`${t(`pack.mapNotes.kind.${n.kind}`)} — ${t('pack.addTrip.step.noteRemove')}`}
                        onClick={(e) => { e.stopPropagation(); if (n.id) onRemoveNote?.(n.id); }}>
                        {/* Pri upozornení nesie chip DRUH (kliešte, had…), pri parkovisku a tipe len „na mape“ — názov je už v riadku. */}
                        {g === 'warning' ? t(`pack.mapNotes.kind.${n.kind}`) : t('pack.addTrip.step.noteOnMap')}<HandTrash size={12} />
                      </button>
                    ))}
                  </span>
                )}
              </span>
              <span className="atl-nrow-add" aria-hidden="true"><HandPlus size={16} /></span>
            </div>
          );
        })}
      </div>
      {/* SPÄŤ A POKRAČOVAŤ V JEDNOM RADE (Matej 21. 11. 2026: „panel je moc veľký“) — odkaz pod panelom zanikol (`backInPanel`). */}
      <div className="atl-noteask-btns">
        <button type="button" className="trp-dback atl-noteback" onClick={() => setStep(1)}>
          <BackLinkIcon /> {t(isPlaceTrip ? 'pack.addTrip.step.backToPlace' : 'pack.addTrip.step.backToRoute')}
        </button>
        {/* JEDNO CTA = LAPIS, tá istá trieda ako HOTOVO v kroku 1 (`.trp-dbar-done`). */}
        <button
          type="button"
          className="trp-dbar-done trp-dbar-done--hero"
          onClick={() => setStep(3)}
        >
          {t('pack.addTrip.step.doneNotes')}
        </button>
      </div>
    </>
  );
  const notesPanel = (
    <div className="atl-noteask atl-noteask--bar">
      {notesBody}
    </div>
  );

  // KDE SOM — päť bodiek a názov kroku. Bez toho je krokový sprievodca len formulár, ktorý sa
  // nečakane skrátil. Späť sa dá kliknúť na už prejdený krok.
  // Renderuje sa buď v paneli (kroky 3–5), alebo v hornom páse nad mapou (kroky 1–2) — vždy
  // ten istý uzol, len na inom mieste. `--onmap` zúži popisky, aby sa päť krokov zmestilo
  // vedľa krížika aj na 360 px.
  /**
   * ── ČO KTORÉMU KROKU CHÝBA (Matej 2026-08-25) ──────────────────────────────────────────
   *
   * „kroky 1–5 sú teraz oranžové, ale v 5. kroku by mohli byť farebne odlíšené = oranžové sú
   *  len ak sú nedokončené a ak sú dokončené na 100 % sú zelené… ak sa človek vráti na
   *  nedokončené, tak ainubis na to upozorní: doplň toto, chýba toto (1–2 krok), a 3–5 bude
   *  na červeno svietiť pole neoznačené."
   *
   * ⚠️ „DOKONČENÝ" ZNAMENÁ PRE KAŽDÝ KROK NIEČO INÉ a nedá sa to zovšeobecniť:
   *  · 1 TRASA — nakreslená geometria. Tvrdá podmienka, bez nej sa ďalej nedá.
   *  · 2 ODKAZY — **zodpovedané všetky tri otázky**, NIE „zapichnuté tri značky". Vyžadovať
   *    hrozbu na trase, kde žiadna nebola, by nútilo klamať. Hotovo je, keď človek na P–N–T
   *    odpovedal, aj keď trikrát „nič".
   *  · 3 ZÁKLAD — názov a dátum (to isté, čo `SUBMIT_REQUIRED` blokuje pri odoslaní).
   *  · 4 O TRASE — `APPROVAL_REQUIRED`: náročnosť, povrch, tagy, labky, fotky. Sú to polia,
   *    ktoré rozhodujú, či výlet pôjde von alebo ostane konceptom.
   *  · 5 OSTATNÉ — nič povinné. Svorka aj príbeh sú dobrovoľné, takže krok je zelený hneď,
   *    ako naň človek príde. To nie je diera, to je pravda o tom kroku.
   */
  const stepMissing = useMemo<Record<number, string[]>>(() => ({
    1: geoDone ? [] : [isPlaceTrip ? 'pack.addTrip.field.geometryArea' : 'pack.addTrip.field.geometry'],
    // ⚠️ ZELENÁ AŽ PO PRVEJ ZNAČKE, NIE PO ZODPOVEDANÍ OTÁZOK (Matej 2026-08-25: „keď človek
    // neoznačil v 2. kroku nič, tak nemôže svietiť na zeleno 2 v krúžku, nechajme ju oranžovú
    // — nie je to povinné, ale človek na konci uvidí oranžovú 2 a keď sa vráti, niečo možno
    // doplní. Ak len jednu, tak bude zelená a pochvala.").
    // ⚠️ PREBÍJA TO MOJE PÔVODNÉ PRAVIDLO („hotovo = odpovedal na tri otázky, aj trikrát nič").
    // Matej má pravdu v tom, že oranžová dvojka je POZVÁNKA, nie výčitka: krok ostáva
    // nepovinný (dá sa ísť ďalej aj cez Preskočiť), len sa neoznačí za splnený, keď z neho
    // svorka nič nedostala. Jedna značka stačí — nevyžaduje sa komplet.
    2: placedCount > 0 || (existingNotes?.length ?? 0) > 0 ? [] : ['pack.addTrip.field.notes'],
    // ⚠️ DÁTUM SI PÝTA TROJKA LEN PRI ZÁPISE (26. 8.). V pláne sa vypĺňa až v šestke —
    // hlásiť ho tu by znamenalo oranžovú dvojku v číselníku za pole, ktoré na tej obrazovke
    // nie je (presne ten omyl, ktorý 26. 8. spravilo hodnotenie medzi krokmi 4 a 5).
    3: [
      ...(name.trim() ? [] : ['pack.addTrip.field.name']),
      ...(isPlan || dontRemember || date ? [] : ['pack.addTrip.field.date']),
      // Pri NÁVŠTEVE a AKTIVITE sem prišli ZNAČKY zo zaniknutej štvorky — hlásia sa tam, kde
      // sa aj vypĺňajú. (Tá istá lekcia ako s labkami 26. 8.: pole hlásené na susednom kroku
      // sa nedá doplniť, lebo tam nie je.)
      ...(!isChipFirst || tags.size ? [] : ['pack.addTrip.field.tags']),
      // Ruch pri NÁVŠTEVE a AKTIVITE stojí od 15. 10. 2026 v ZÁKLADE (predtým v DOJME).
      ...(isPlan || !isChipFirst || crowd ? [] : ['pack.addTrip.field.crowd']),
    ],
    4: isPlan ? [] : [
      ...(!isHikeLike || diff ? [] : ['pack.addTrip.field.diff']),
      ...(!isHikeLike || terrain.size > 0 ? [] : ['pack.addTrip.field.surface']),
      ...(crowd ? [] : ['pack.addTrip.field.crowd']),
      ...(tags.size ? [] : ['pack.addTrip.field.tags']),
      // fotka tu ZÁMERNE nie je — viď APPROVAL_REQUIRED v addTripModel.ts
    ],
    /**
     * 🔴 HODNOTENIE PATRÍ KROKU 5, LEBO SA VYPĹŇA V KROKU 5 (Matej 2026-08-26).
     *
     * „najprv som nezapísal všetko v 4 kroku, keď som sa vďaka tomu že to nesvietilo na
     *  zeleno vrátil - a opravil, 4 je stále nevýrazná = nezobralo zmenu."
     *
     * Nebola to chyba prekreslenia. `paws` sedelo v zozname chýbajúcich pre KROK 4, ale
     * ovládač (`PawRating`) stojí v KROKU 5 — takže štvorka sa nemala ako stať zelenou,
     * nech človek v nej doplní čokoľvek. Vracal sa opravovať pole, ktoré tam nie je.
     *
     * ⚠️ MENÍ TO PRAVIDLO „KROK 5 NEMÁ NIČ POVINNÉ" z 25. 8. — a je to oprava, nie odchýlka:
     * labky sú v `APPROVAL_REQUIRED` (addTripModel.ts), teda bez nich výlet neprejde
     * schválením. Krok 5 teda povinné pole MÁ, len sa o ňom hlásilo na susednom kroku.
     * Svorka a príbeh ostávajú dobrovoľné.
     */
    5: isPlan ? [] : [
      ...(paws > 0 ? [] : ['pack.addTrip.field.paws']),
    ],
    /**
     * 6 ODCHOD (len plán) — povinný je JEDINE dátum. Doprava, odkiaľ a vyzdvihnutie sú
     * ponuka pre svorku, nie podmienka: kto ešte nevie, ako sa tam dostane, musí vedieť
     * plán založiť tak či tak — inak si ho nezaloží vôbec a svorka sa nedozvie ani to,
     * že sa niekam chystá.
     */
    6: !isPlan || date ? [] : ['pack.addTrip.field.date'],
    /**
     * 7 ČO (návšteva a aktivita) — jediné povinné pole celého kroku je hlavný chip.
     * ⚠️ Názov chýbajúceho poľa sa mení podľa toho, na čo sa krok pýtal: pri návšteve je to
     *    MIESTO, pri aktivite ČINNOSŤ. Jeden spoločný text by na jednej z dvoch obrazoviek
     *    posielal človeka hľadať pole, ktoré tam pod tým menom nestojí.
     */
    7: effMainChip && !(effMainChip === OWN_CHIP.id && !ownAct.trim()) ? [] : [activity === 'activity' ? 'pack.addTrip.field.doing' : 'pack.addTrip.field.place'],
  }), [geoDone, placedCount, existingNotes, name, dontRemember, date, isPlan, isChipFirst, isHikeLike, diff, terrain, crowd, tags, paws, effMainChip, ownAct, activity]);

  /**
   * ČERVENÁ SA ZAPÍNA AŽ PO NÁVRATE, NIE PRI PRVOM PRÍCHODE.
   * Matej hovorí „ak sa človek VRÁTI na nedokončené" — svietiť na prázdny formulár skôr, než
   * doň niekto stihol napísať prvé písmeno, by bola výčitka za nič.
   */
  const revisited = (n: number) => maxPos > STEP_SEQ.indexOf(n);
  const missClass = (n: number, filled: boolean) => (!filled && revisited(n) ? ' atl-miss' : '');

  /**
   * ⚠️ Beží LEN pri pláne. V zápise vlastní `date` obyčajný kalendár a tento efekt by ho
   * prepísal prázdnym reťazcom hneď, ako by človek prepol formulár na prejdený výlet.
   */
  useEffect(() => {
    if (!isPlan) return;
    setDate(buildPlanDate(planPrecision, planMonth, planPrecision === 'week' ? planWeek : planDay));
  }, [isPlan, planPrecision, planMonth, planWeek, planDay]);

  useEffect(() => { setMaxPos((m) => Math.max(m, seqPos)); }, [seqPos]);

  const stepDots = (
    <div
      className={`atl-steps${drawingStep || notesInBar ? ' atl-steps--onmap' : ''}`}
      role="tablist"
      aria-label={t('pack.addTrip.step.progress')}
    >
      {/* ⚠️ ČÍSLO NA BODKE JE POZÍCIA V PORADÍ, NÁZOV IDE Z ČÍSLA KROKU. Pri pláne je
          poradie [1, 3] — druhá bodka nesie dvojku, ale otvára krok „základ" (3) a berie si
          jeho meno aj jeho `stepMissing`. Číslovať bodky číslom kroku by dalo „1 3". */}
      {STEP_SEQ.map((n, i) => (
        <button
          key={n}
          type="button"
          role="tab"
          aria-selected={step === n}
          className={`atl-step${step === n ? ' on' : ''}${step !== n && maxPos >= i ? ' done' : ''}${maxPos >= i && stepMissing[n]?.length === 0 ? ' ok' : ''}`}
          onClick={() => { if (n !== step && i <= maxPos && i >= minPos) { if (n === 5) setPhotoCard(false); setStep(n); } }}
          disabled={i > maxPos || i < minPos}
          /* ⚠️ ZAMKNUTÝ KROK MUSÍ POVEDAŤ PREČO (Matej 2026-08-26: „tak som sa vrátil a označil
             hodnotenie, no už som sa nevedel vrátiť na 1-2, neflagujem len sa pýtam či je to ok").
             Zámok je ZÁMER a platí LEN pri dopĺňaní konceptu (minStep, viď jeho komentár):
             trasa je vtedy uložená a väzba značiek na výlet sa neukladá. Lenže na obrazovke to
             nebolo napísané nikde — tlačidlo len nereagovalo, čo sa nedá odlíšiť od poruchy.
             V BEŽNOM ZÁPISE ZAMKNUTÉ NIE JE a nikdy nebolo (overené naživo 26. 8.: z kroku 5
             sa dá kliknúť späť na 1 aj 2). */
          title={n < minStep ? t('pack.addTrip.step.lockedInDraft') : undefined}
        >
          <b>{i + 1}</b>
          {/* Krok 1 a 4 nesú tvar výletu v názve, takže sa pri oblasti volajú inak
              („Miesto" / „O mieste"). Ostatné štyri sú neutrálne a kľúč sa im nemení. */}
          <span>
            {t(`pack.addTrip.step.name.${stepNameKey(STEP_KEYS[n - 1])}`)}
            {n === 5 && step === 5 && !isPlan && ` ${photoCard ? 2 : 1}/2`}
          </span>
        </button>
      ))}
    </div>
  );

  /**
   * ── NÁVRAT NA MAPU RÁMUJE HOTOVÚ TRASU (Matej 2026-08-25) ──────────────────────────────
   *
   * „zobrazilo sa mi to odzoomované až na celé Slovensko… musí sa zobraziť konkrétna
   *  nakreslená trasa, aby človek nemusel toľko zoomovať."
   *
   * Rámovanie celej krajiny je správne pre PRÁZDNU mapu v kroku 1 — vtedy človek ešte hľadá,
   * kde bol. Keď sa však na krok 1 alebo 2 VRACIA z kroku 3–5, trasa už existuje a ukázať mu
   * namiesto nej pohľad na štát znamená, že si ju musí znovu nájsť a priblížiť.
   *
   * ⚠️ Beží LEN pri vstupe na mapu (`mapPhase`), nie pri každej zmene trasy — inak by mapa
   * odskakovala po každej kotve, ktorú človek položí.
   * ⚠️ Rezerva je tá istá, akú drží `FitBounds` pre krajinu (`dockFitPadding`) — dole dok,
   * hore bublina. Dva rôzne obsahy, jedno okno.
   * Prednosť má prichytená stopa: kotvy sú len vrcholy, obálka po chodníkoch je širšia.
   */
  /**
   * ⚠️ SPÚŠŤAČ JE `mapPhase`, NIE `onMap` (Matej 2026-08-26: „v 2. kroku treba vylepšiť
   * pozíciu, lebo mi uteká ďaleko a musím vždy zoomovať — pozícia musí byť celá čo najviac
   * zoomnutá, aby sa zmestila do časti, kde je viditeľná mapa").
   *
   * `onMap` je boolean a v krokoch 1 aj 2 je `true`, takže prechod KRESLENIE → ZNAČKY ním
   * neprejde a mapa ostala presne tam, kde ju človek nechal pri poslednej kotve — teda
   * priblížená na koniec trasy. Do kroku 2 pritom vstupuje s hotovou trasou a jeho úloha je
   * pichať značky POZDĹŽ NEJ; musí ju vidieť celú.
   * `mapPhase` rozlišuje 'draw' a 'notes', takže sa rámuje pri každom vstupe na mapu aj pri
   * prepnutí medzi tými dvoma. Rezerva je spoločná (`dockFitPadding`) — na PC odčíta ľavý
   * stĺpec, na telefóne dok dole a bublinu hore.
   */
  useEffect(() => {
    if (mapPhase === 'off') return;
    const map = mapRef.current;
    if (!map) return;
    const pts: LatLngTuple[] = geometry.kind === 'route'
      ? ((geometry.snapPath?.length ? geometry.snapPath : geometry.path) as LatLngTuple[])
      : geometry.center ? [geometry.center] : [];
    if (!pts.length) return;
    // ⚠️ STROP PRIBLÍŽENIA: bez neho by sa krátky výlet (alebo jediný bod) priblížil na
    // maximum vrstvy a človek by videl dva domy namiesto okolia, do ktorého značku pichá.
    map.fitBounds(L.latLngBounds(pts), { ...dockFitPadding(notePanelH()), maxZoom: 15, animate: false });
    // zámerne bez `geometry` v závislostiach — viď ⚠️ vyššie
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapPhase, mapRef]);

  // ── ÚNIK Z KRESLENIA (Matej 2026-08-24) ────────────────────────────────────────────────
  // Krížik hore ZAHADZUJE výlet a odchádza na mapu; text dole vracia O KROK. Dve rôzne veci,
  // preto sú obe.
  // ⚠️ `clearAddDraft()` je tu POVINNÉ, nie upratovanie. Rozrobený výlet leží v autosave
  // (`readAddDraft`), takže bez neho by sa pri ďalšom vstupe ponúkol na obnovu — a otázka
  // „naozaj zahodiť?" by bola klamstvo.
  // ⚠️ NIE `window.confirm` — natívny dialóg zablokuje celú stránku a vyzerá ako systémová
  // chyba, nie ako súčasť appky. Ten istý dôvod je rozpísaný pri `LeaveConfirm`
  // v `PackNatureQuiz.tsx`; toto je jeho dvojička na tmavom povrchu nad mapou.
  /**
   * ── AINUBIS SA OZVE, KEĎ TRASA NEKONČÍ TAM, KDE ZAČALA (Matej 24. 8. 2026) ─────────────
   *
   * „ainubis musí zasiahnuť v prípade ak človek nakliká výlet z bodu A do bodu B a dá hotovo,
   *  tak musí ho upozorniť že nešiel si naspäť? Musí ten človek skončiť tam kde začal
   *  vo väčšine prípadov."
   *
   * ⚠️ JE TO OTÁZKA, NIE ZÁMOK. Výlet z A do B je legitímny (prejazd, vlak späť, jednosmerná
   * hrebeňovka) — appka ho nesmie odmietnuť. Len sa raz spýta, lebo oveľa častejšia príčina
   * otvorenej trasy je, že človek zabudol doklikať cestu domov, a zistil by to až na mape
   * medzi hotovými výletmi.
   *
   * Prah 300 m je ten istý, aký `DUPLICATE_RADIUS_M` používa na „to je ten istý štart" —
   * pod ním sa dva body na mape aj tak čítajú ako jedno miesto, takže by to bola otázka
   * o rozdiele, ktorý nikto nevidí.
   */
  const OPEN_ROUTE_M = 300;
  const routeIsOpen = useMemo(() => {
    if (geometry.kind !== 'route' || geometry.path.length < 2) return false;
    const a = geometry.path[0];
    const b = geometry.path[geometry.path.length - 1];
    // Rovnaká haversine ako v addTripGeo — tu stačí jediné meranie, tak sa neimportuje celý modul.
    const R = 6371000;
    const dLat = (b[0] - a[0]) * Math.PI / 180;
    const dLon = (b[1] - a[1]) * Math.PI / 180;
    const la = a[0] * Math.PI / 180;
    const lb = b[0] * Math.PI / 180;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))) > OPEN_ROUTE_M;
  }, [geometry]);
  /**
   * ── „IŠLO TO PODĽA PLÁNU?" (Matej 2026-08-25) ─────────────────────────────────────────
   * „už bude mať predvyplnenú trasu (možnosť opraviť, ainubis sa opýta či to sedelo s plánom)"
   *
   * ⚠️ Trasa sa NEODOMYKÁ SAMA. Väčšina ľudí ide tak, ako si naplánovala, a živá lišta
   * kreslenia nad hotovou čiarou zvádza k prvému kliku, ktorý do nej pridá kotvu navyše.
   * Otázka je preto vidlica: „sedí" preskočí rovno na značky, „šiel som inak" nechá človeka
   * v kroku 1 s nakreslenou trasou a odomknutými nástrojmi.
   */
  const [planAsk, setPlanAsk] = useState(false);
  /**
   * „Ešte sa treba spýtať na trasu." Pri chip-first toku (AKTIVITA, NÁVŠTEVA) stojí pred
   * mapou krok ČO, takže otázka nesmie vyskočiť hneď pri otvorení sprievodcu — čakala by
   * nad obrazovkou, ktorej sa netýka. Príznak sa spotrebuje pri prvom príchode na krok 1.
   */
  const [planAskPending, setPlanAskPending] = useState(false);

  /** Veta o čase → dvojička `.plan` pri pláne. Neutrálne vety ju nemajú (viď GeometryPicker). */
  const tq = (key: string) => t(isPlan ? `${key}.plan` : key);

  const [openRouteAsk, setOpenRouteAsk] = useState(false);
  /**
   * ── TÚRA V PRÍRODE (Matej 24. 9. 2026) ─────────────────────────────────────────────────
   * Jednodňová túra musí mať ≥ `HIKE_MIN_KM` DOKOPY a najviac `BUILT_UP_MAX` dĺžky
   * v zástavbe; inak sa zápis ponúkne prepnúť na NÁVŠTEVU. Platí aj pre PLÁN.
   * Výnimky: viacdňové putovanie a magistrály/existujúce trasy (`existingTripId`) — SNP
   * vedie cez mestá. Meranie a jeho zdroj → `builtUpCheck.ts`.
   */
  const [natureAsk, setNatureAsk] = useState<null | { km: number; share: number | null; line: LatLngTuple[] }>(null);
  const [natureChecking, setNatureChecking] = useState(false);
  // Zrkadlenie vie spraviť len picker (legs + snapPath + prevýšenie sú jeho vnútro),
  // tak si sem podá spúšťač. Viď `mirrorRef` v GeometryPicker.
  const mirrorRef = useRef<(() => void) | null>(null);
  // Prichytenie rovných úsekov v dávke pri HOTOVO (prepínač „Prilepiť až na konci", strop volaní).
  const snapAllRef = useRef<(() => Promise<LatLngTuple[] | null>) | null>(null);
  // „Je to v prírode" — AINUBIS sa na túto trasu pri tomto drafte už nepýta znova.
  const natureOkRef = useRef(false);
  // Spýta sa RAZ za výlet. Kto povie „áno, končím tu", nemá počuť to isté pri každom HOTOVO.
  const openRouteAskedRef = useRef(false);

  const [abortAsk, setAbortAsk] = useState(false);
  const abortDraw = () => {
    clearAddDraft();
    setAbortAsk(false);
    onClose();
  };

  /**
   * ── OTÁZKA NAD HOTOVOM: JEDEN DEŇ, ALEBO VIAC? (Matej 2026-08-27) ────────────────────────
   *
   * „Krok 1 ostáva, nad tlačidlo HOTOVO pribudne otázka jednodňová túra / túra na viac dní."
   *
   * ⚠️ LEN PRI HIKE. Pri CHILL, SPORT a EXPLORE by to bola otázka bez následku — nocľah,
   * dátum od–do ani odysea sa na nich neponúkajú.
   * ⚠️ PREPNUTIE SPÄŤ ZAHADZUJE, ČO Z VIACDŇOVOSTI VZNIKLO. Dátum DO a nocľahy sú JEJ deti;
   * nechať ich visieť na výlete, ktorý už viacdňový nie je, znamená uložiť výlet s koncom
   * skôr, než sa človek dozvie, že tam ešte je. Preto to nie je holé `setMultiDay`.
   */
  /**
   * Otázka o trase sa spustí až NA MAPE. Pri hike toku je krok 1 hneď prvý, takže sa
   * správanie nemení; pri chip-first toku otázka počká, kým človek prejde krokom ČO.
   */
  useEffect(() => {
    if (!planAskPending || step !== 1) return;
    setPlanAskPending(false);
    setPlanAsk(true);
  }, [planAskPending, step]);

  const setDayMode = (next: boolean) => {
    setMultiDay(next);
    if (!next) {
      setDateEnd('');
      setJourneyPick(false);
      setDrawManually(false);
      setChips((prev) => {
        const rest = new Set(prev);
        rest.delete(ROADTRIP_ACT);
        return rest;
      });
    }
  };
  const dayAskKey = isPlan ? 'pack.addTrip.step.dayModeAsk.plan' : 'pack.addTrip.step.dayModeAsk';
  const multiDayAsk = activity === 'hike' && drawingStep ? (
    <div className="atl-daymode">
      {/* ⚠️ ČAS PODĽA TOHO, ČI SA ZAPISUJE ALEBO PLÁNUJE (Matej 2026-08-28: „ako dlho ste boli
          na ceste, nie ste — minulý čas, log"). Otázka bola písaná pre plán a zápis ju zdedil,
          takže sa človeka, ktorý práve prišiel z výletu, pýtala v prítomnom čase. Tá istá
          dvojica kľúčov, akú používa sprievodca (`tp()` v GeometryPicker.tsx). */}
      <span className="atl-daymode-ask">{t(dayAskKey)}</span>
      <div className="atl-toggle-row" role="tablist" aria-label={t(dayAskKey)}>
        <button
          type="button"
          role="tab"
          aria-selected={!multiDay}
          className={`atl-toggle-btn${!multiDay ? ' on' : ''}`}
          onClick={() => setDayMode(false)}
        >{t('pack.addTrip.step.oneDay')}</button>
        <button
          type="button"
          role="tab"
          aria-selected={multiDay}
          className={`atl-toggle-btn${multiDay ? ' on' : ''}`}
          onClick={() => setDayMode(true)}
        >{t('pack.addTrip.step.moreDays')}</button>
      </div>
      {/* ROADTRIP (Matej 8. 11. 2026, hárok `plany/nakresy/roadtrip-zapis-2026-11-08/`): riadok len
          pri zápise viacdňového výletu. Ide do `acts` ako chip; stena ho ráta do Roadtripov, nie do Stanovačiek. */}
      {APP_NEW && !isPlan && multiDay && !journeyPick && (
        <div className="atl-toggle-row">
          <button
            type="button"
            aria-pressed={!chips.has(ROADTRIP_ACT)}
            className={`atl-toggle-btn atl-daymode-rt${chips.has(ROADTRIP_ACT) ? '' : ' on'}`}
            onClick={() => setChips((prev) => { const rest = new Set(prev); rest.delete(ROADTRIP_ACT); return rest; })}
          ><img src="/icons/tripstats/stanovacky.webp" alt="" />{t('pack.addTrip.step.camping')}</button>
          <button
            type="button"
            aria-pressed={chips.has(ROADTRIP_ACT)}
            className={`atl-toggle-btn atl-daymode-rt${chips.has(ROADTRIP_ACT) ? ' on' : ''}`}
            onClick={() => setChips((prev) => new Set(prev).add(ROADTRIP_ACT))}
          ><img src="/icons/tripstats/roadtrip.webp" alt="" />{t('pack.addTrip.step.roadtrip')}</button>
        </div>
      )}
      {/* Magistrálu si nikto nekreslí po bodoch — 750 km Cesty hrdinov SNP leží hotových
          v `HERO_JOURNEYS`. Do 27. 8. sa zoznam otváral SÁM (aktivita „Putovanie"); dnes je
          to odkaz, aby človeku, ktorý má trasu rozkreslenú, nezmizla pod zoznamom. */}
      {multiDay && !journeyPick && (
        <button type="button" className="atl-daymode-link" onClick={() => setJourneyPick(true)}>
          {t('pack.addTrip.step.pickJourney')}
        </button>
      )}
    </div>
  ) : null;

  const namePts: LatLngTuple[] = geometry.kind === 'route'
    ? (geometry.snapPath?.length ? geometry.snapPath : geometry.path)
    : (geometry.center ? [geometry.center] : []);
  const loadNameSugs = async () => {
    if (!namePts.length) return;
    setNameSugsBusy(true);
    const dogs = crew.filter((c) => !c.key.startsWith(HUMAN_KEY_PREFIX)).map((c) => c.name);
    const r = await suggestTripNames(namePts, name, dogs, lang);
    setNameSugsBusy(false);
    if (r) setNameSugs(r);
  };
  useEffect(() => {
    if (step !== 3 || !namePts.length) return;
    const k = `${namePts[0].join(',')}|${namePts.length}`;
    if (nameSugKeyRef.current === k) return;
    nameSugKeyRef.current = k;
    void loadNameSugs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, namePts]);

  const routeLine = (): LatLngTuple[] =>
    geometry.kind === 'route' ? (geometry.snapPath?.length ? geometry.snapPath : geometry.path) : [];
  /** Odchod z kroku 1 cez stráž „túra v prírode" — viď `natureAsk`. */
  const leaveRouteStep = async (line: LatLngTuple[]) => {
    const guarded = activity === 'hike' && !multiDay && !existingTripId && geometry.kind === 'route' && line.length >= 2;
    if (!guarded) { setStep(stepAfter(1)); return; }
    const km = lineLengthM(line) / 1000;
    if (km < HIKE_MIN_KM) { setNatureAsk({ km, share: null, line }); return; }
    if (natureOkRef.current) { setStep(stepAfter(1)); return; }
    setNatureChecking(true);
    const share = await builtUpShare(line);
    setNatureChecking(false);
    // `null` = nezmerané (výpadok dlaždíc) ⇒ pustiť ďalej, nie zaseknúť človeka na mape.
    if (share != null && share > BUILT_UP_MAX) { setNatureAsk({ km, share, line }); return; }
    setStep(stepAfter(1));
  };
  /**
   * Prepnutie na PRECHÁDZKU (Matej 11. 10. 2026: „oprav to okno pri krátkej trase do prechádzky,
   * nie návšteva"). Krátka alebo mestská trasa ostáva TRASOU — mení sa len kategória na AKTIVITU
   * s chipom `walk`, ktorý trasu povoľuje (`CHIP_GEOMETRY`), takže efekt tvaru čiaru nezahodí.
   * Krok „Čo" sa preskakuje — odpoveď je tá prechádzka. `stepAfter(1)` je v oboch poradiach
   * ten istý krok (2 pri zápise, 3 pri pláne), preto smie bežať ešte nad starým poradím.
   */
  const switchToWalk = () => {
    setNatureAsk(null);
    setMultiDay(false);
    setDiff('');
    setActivity('activity');
    setChips((prev) => new Set([...prev, 'walk']));
    setMainChip('walk');
    natureOkRef.current = true;
    openRouteAskedRef.current = false;
    setStep(stepAfter(1));
  };

  const drawBar = {
    active: drawingStep || (notesInBar && !notePlacing),
    /**
     * NÁVŠTEVA NESIE VOĽBU Z PRVÉHO KROKU NAD HĽADANIE. Mapa tak vie, čo človek hľadá, a on
     * vidí, že jeho odpoveď niekam šla. Do vety pokynu sa vsadiť nedá — menovka je
     * v nominatíve a slovenčina ju v „Kde bola …?" skloňuje.
     */
    contextPill: isChipFirst && effMainChip ? (
      <span className="atl-ctxpill">
        <span style={{ fontFamily: FONT_EMOJI }}>{pickChips.find((c) => c.id === effMainChip)?.emoji}</span>
        <span>{effMainChip === OWN_CHIP.id && ownAct.trim() ? ownAct.trim() : chipTx(effMainChip, pickChips.find((c) => c.id === effMainChip)?.label ?? '')}</span>
      </span>
    ) : undefined,
    onDone: () => {
      // Najprv prichytenie rovných úsekov (ak nejaké ostali), až potom otvorená trasa, stráž
      // prírody a uloženie — tie musia vidieť konečnú stopu.
      void (async () => {
        const snapped = await snapAllRef.current?.();
        if (routeIsOpen && !openRouteAskedRef.current) { setOpenRouteAsk(true); return; }
        void leaveRouteStep(snapped ?? routeLine());
      })();
    },
    // ⚠️ V KROKU 1 JE TO ODCHOD, NIE NÁVRAT O KROK (Matej 24. 8. 2026: „dole späť na aktivitu
    // môžme dať skôr späť na mapy - odísť"). Pod bublinou AInubisa je len × na zahodenie;
    // človek, ktorý si to rozmyslel, hľadá cestu VON, nie späť do výberu aktivity — ten sa
    // dá zopakovať tlačidlom Pridať. V kroku 2 (značky) odkaz naďalej vracia O KROK na trasu.
    onBack: () => {
      if (notesInBar) { setStep(1); return; }
      // Rozkreslenú trasu nezahodíme bez otázky — tá istá brzda, akú má ×.
      if (geoDone) { setAbortAsk(true); return; }
      clearAddDraft();
      onClose();
    },
    backLabel: notesInBar ? (isPlaceTrip ? 'pack.addTrip.step.backToPlace' : 'pack.addTrip.step.backToRoute') : 'pack.addTrip.geo.leaveToMap',
    doneLabel: t('pack.addTrip.step.doneRoute'),
    doneDisabled: nextBlocked || natureChecking,
    // Mimo kroku 1 picker ostáva MOUNTNUTÝ (aby trasa na mape nezmizla, veď sa na ňu
    // v kroku 2 pichajú značky), ale nesmie brať kliky — inak by pri zapichovaní
    // parkoviska pribudla kotva trasy.
    paused: !drawingStep,
    panel: notesInBar ? notesPanel : undefined,
    backInPanel: notesInBar,
    above: multiDayAsk,
    // V kroku 2 pokyn hovorí o značkách, nie o kreslení — inak by fialová pilulka radila
    // dlho podržať prst práve vtedy, keď to nič nespraví.
    // ⚠️ OTÁZKA KROKU 2 ŽIJE V BUBLINE AINUBISA (Matej 24. 8. 2026). Úvod hovorí, PREČO sa
    // pýtame, a za pomlčkou stojí otázka, na ktorej je človek práve teraz — takže sprievodca
    // sa mení s postupom a panel dole ostáva len na odpoveď.
    // ⚠️ ÚVOD ZAZNIE RAZ, POTOM UŽ LEN OTÁZKA (Matej 24. 8. 2026: „druhý krok — už sa
    // neopakuje ainubis, ale ide otázka: Bolo na trase niečo nebezpečné?"). Veta „Poskytni
    // cenné rady komunite…" vysvetľuje, PREČO sa pýtame — to sa vysvetľuje raz. Pri druhej
    // a tretej otázke by to bola tá istá dlhá predohra pred krátkou otázkou a bublina by
    // zbytočne narástla o dva riadky nad mapu.
    // ⚠️ UPOZORNENIE NA CHÝBAJÚCE PREBÍJA BEŽNÝ POKYN (Matej 2026-08-25: „ak sa človek vráti
    // na nedokončené, tak ainubis na to upozorní — doplň toto, chýba toto"). Platí len po
    // NÁVRATE (revisited): pri prvom príchode ešte nie je čo vyčítať, tam má znieť pokyn.
    hint: (revisited(step) && stepMissing[step]?.length)
      ? `${t('pack.addTrip.step.stillMissing')} ${missingTx(stepMissing[step])}`
      : notesInBar
      /**
       * ⚠️ VETVA „PO TROCH OTÁZKACH" TU BOLA DO 28. 8. — AInubisova reakcia na výsledok
       * z 25. 8. („škoda, že si nič neoznačil" / pochvala). Zanikla spolu s obrazovkou,
       * ktorá ju držala (dôvod pri `notesBody`); kľúče `step.notesNone` a `step.notesPraise`
       * ostávajú v slovníku pre prípad, že reakcia dostane nový nosič.
       */
      /**
       * ── PO ZAPÍSANEJ ZNAČKE SA SPRIEVODCA SPÝTA, ČI POKRAČOVAŤ (Matej 2026-08-28) ────────
       * „V momente, keď som dal tip (ako posledný a označil som ho na mape), tak by mal
       *  AInubis napísať — chceš pridať ešte niečo, alebo ideme ďalej?"
       * Otázka skupiny („bolo tam nebezpečenstvo?") je v tej chvíli zodpovedaná — opakovať ju
       * znamená pýtať sa na to, čo človek práve urobil. Vetva stojí PRED ňou zámerne a platí
       * pre KAŽDÚ z troch otázok: je to ten istý okamih, len s iným obsahom.
       * ⚠️ Toto je zároveň náhradný nosič za reakciu na výsledok, ktorá zanikla s medzi-
       * obrazovkou (`step.notesNone` / `notesPraise`) — hovorí sa v paneli, kde človek stojí.
       */
      ? (placedCount > 0 || (existingNotes?.length ?? 0) > 0
          ? t('pack.addTrip.step.askMoreOrNext')
          : `${t('pack.addTrip.step.notesLead')} ${t('pack.addTrip.step.askHowTo')}`)
      : undefined,
    onAbort: () => setAbortAsk(true),
    steps: stepDots,
  };

  return (
    <>
    {/* ── AINUBIS NAD ZLATÝM RÁMOM, NIE V ŇOM (Matej 15. 10. 2026) ──────────────────────────
        „ainubis pri tripflow má svoje miesto nad dblokom ako je to napr pri kroku 1… pri kroku
         5 je vnútri dbloku… a to je chyba… vždy má byť hore". Je to TEN ISTÝ `AinubisGuide`,
        aký hovorí v krokoch 1–2 (veľká tvár, rovnaké písmo) — nie druhá bublina. Stojí ako
        súrodenec `.atl-log` v hostiteľovi; na PC si rám preberie `.atl-log` a hostiteľ ostane
        len stĺpcom (PALE_ADD_CSS v PackMap.tsx, `:has(> .atl-guide)`). Na telefóne je
        hostiteľ celá obrazovka bez rámu, takže stojí jednoducho navrchu.
        Tvár = vstup do chatu, pulzuje, kým známka nie je A. */}
    {step === 8 && !isPlan && activity && (
      <div className="atl-guide">
        <AinubisGuide
          text={gradeResult.grade === 'A'
            ? t('pack.addTrip.grade.leadA')
            : t('pack.addTrip.grade.lead', { grade: gradeResult.grade, hint: t(`pack.addTrip.grade.hint.${gradeResult.missing[0]}`) })}
          onFace={() => openAinubis()}
          faceLabel={t('pack.addTrip.grade.askAinubis')}
          pulse={gradeResult.grade !== 'A'}
        />
      </div>
    )}
    {/* `--intro` = obrazovka výberu aktivity. Bez príznaku by mobilné pravidlá (šípka mimo toku,
       centrovaná dvojica nadpis + zoznam) platili aj na kroky formulára, kde je hlavička úzka
       a miesto patrí poliam. */}
    <div className={`atl-log${!activity ? ' atl-log--intro' : ''}`}>
      <style>{LOG_CSS}</style>
      {/* PORTÁL NA <body> — panel, v ktorom sprievodca žije, je počas kreslenia skrytý
          (mapa je celá obrazovka), takže dialóg vnútri neho by sa nikdy neukázal. */}
      {abortAsk && createPortal(
        <div className="atl-abort-scrim" role="dialog" aria-modal="true" onClick={() => setAbortAsk(false)}>
          <div className="atl-abort" onClick={(e) => e.stopPropagation()}>
            <h2>{t('pack.addTrip.geo.abortTitle')}</h2>
            <p>{t('pack.addTrip.geo.abortBody')}</p>
            <div className="atl-abort-btns">
              <button type="button" className="atl-toggle-btn on" onClick={() => setAbortAsk(false)}>
                {t('pack.addTrip.geo.abortStay')}
              </button>
              <button type="button" className="atl-abort-quit" onClick={abortDraw}>
                {t('pack.addTrip.geo.abortQuit')}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
      {planAsk && createPortal(
        <div className="atl-abort-scrim" role="dialog" aria-modal="true">
          {/* Hovorí to AInubis (tmavomodrý variant), rovnako ako otázka o otvorenej trase.
              ⚠️ Scrim tu ZÁMERNE nezatvára klikom vedľa: pod ním leží mapa v režime kreslenia,
              takže „kliknem vedľa" by na nej rovno pridalo kotvu — teda presne tú zmenu trasy,
              na ktorú sa otázka pýta. Odpovede sú dve a obe sú tlačidlo. */}
          <div className="atl-abort atl-abort--ainubis" onClick={(e) => e.stopPropagation()}>
            <img className="atl-abort-face" src={ainubisFace} alt="" aria-hidden="true" />
            <h2>{t('pack.addTrip.plan.walkedAskTitle')}</h2>
            <p>{t('pack.addTrip.plan.walkedAskBody')}</p>
            <div className="atl-abort-btns">
              <button
                type="button"
                className="atl-abort-cta"
                onClick={() => { setPlanAsk(false); setStep(stepAfter(1)); }}
              >
                {t('pack.addTrip.plan.walkedAskYes')}
              </button>
              <button type="button" className="atl-abort-ghost" onClick={() => setPlanAsk(false)}>
                {t('pack.addTrip.plan.walkedAskEdit')}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
      {natureAsk && createPortal(
        <div className="atl-abort-scrim" role="dialog" aria-modal="true" onClick={() => setNatureAsk(null)}>
          {/* Hovorí AINUBIS — ten istý šat ako „Nešiel si naspäť?" o pár riadkov nižšie. */}
          <div className="atl-abort atl-abort--ainubis" onClick={(e) => e.stopPropagation()}>
            <img className="atl-abort-face" src={ainubisFace} alt="" aria-hidden="true" />
            {natureAsk.share == null ? (
              <>
                {/* 🔴 ČIARA OSTÁVA (Matej 11. 10. 2026: „ak vyberie hike a nakliká trasu, musí
                    zobraziť trasu, nie body!"). Renata zapísala 2 krátke túry pre starých psov,
                    hlavné tlačidlo bolo „Zapísať ako návštevu" a `switchToVisit` jej trasu
                    nahradil kruhom. Krátka trasa je legitímna (senior, šteňa) — hlavná voľba
                    ju preto zapíše TAK, AKO JE; návšteva je až vedľajšia, vedomá voľba.
                    ⚠️ PREKONANÉ 11. 10. popoludní: hlavná voľba = PRECHÁDZKA (čiara ostáva), viď nižšie. */}
                <h2>{t('pack.addTrip.nature.title')}</h2>
                <p>{t('pack.addTrip.nature.short', { km: natureAsk.km.toFixed(1), min: HIKE_MIN_KM })}</p>
                <div className="atl-abort-btns">
                  {/* 🔴 LEN DVE VOĽBY (Matej 11. 10. 2026 popoludní: „ak nakreslí hike menej ako 5 km
                      je 1. možnosť aj tak zapísať? ved to je hlúposť, má byť len prepíš na
                      prechádzku alebo uprav"). „Zapísať trasu" (ponechať turistikou) zaniklo — jeho
                      dôvod bol, že jediná alternatíva (návšteva) čiaru zahodila. Prechádzka ju drží. */}
                  <button type="button" className="atl-abort-cta" onClick={switchToWalk}>
                    {t('pack.addTrip.nature.toWalk')}
                  </button>
                </div>
                <button type="button" className="atl-daymode-link" onClick={() => setNatureAsk(null)}>
                  {t('pack.addTrip.nature.editRoute')}
                </button>
              </>
            ) : (
              <>
                {/* ⚠️ OTÁZKA, NIE ZAMIETNUTIE (Matej 11. 10. 2026): „ainubis by tam nedal zamietavé
                    stanovisko, skôr otázku — ňuchám, že tento výlet nejde cez prírodu, ale cez
                    zastavanú časť, ale môžem sa mýliť… sám si odpovie človek". Percento sa do
                    textu nedáva; meranie je len podozrenie, rozhoduje človek. */}
                <h2>{t('pack.addTrip.nature.askTitle')}</h2>
                <p>{t('pack.addTrip.nature.askUrban')}</p>
                <div className="atl-abort-btns">
                  <button
                    type="button"
                    className="atl-abort-cta"
                    onClick={() => { natureOkRef.current = true; setNatureAsk(null); setStep(stepAfter(1)); }}
                  >
                    {t('pack.addTrip.nature.isNature')}
                  </button>
                  <button type="button" className="atl-abort-ghost" onClick={switchToWalk}>
                    {t('pack.addTrip.nature.notNatureWalk')}
                  </button>
                </div>
                <button type="button" className="atl-daymode-link" onClick={() => setNatureAsk(null)}>
                  {t('pack.addTrip.nature.editRoute')}
                </button>
              </>
            )}
          </div>
        </div>,
        document.body,
      )}
      {openRouteAsk && createPortal(
        <div className="atl-abort-scrim" role="dialog" aria-modal="true" onClick={() => setOpenRouteAsk(false)}>
          {/* ⚠️ AINUBISOV VARIANT, NIE OBYČAJNÝ DIALÓG (Matej 25. 8. 2026: „daj všetky
              interakcie v jeho dizajne (tmavomodrá)"). Modifikátor je tu zámerne miesto
              prepísania `.atl-abort` — tú istú škatuľu nesie aj otázka „Zahodiť výlet?",
              a tá NIE JE AInubis (nemá tvár, je to výstraha systému s červeným Zahodiť).
              Zmodrieť ju plošne by znamenalo, že sprievodca hovorí aj to, čo nehovorí. */}
          <div className="atl-abort atl-abort--ainubis" onClick={(e) => e.stopPropagation()}>
            {/* Hovorí to AInubis, tak tu stojí aj jeho tvár — inak je to bezmenná výstraha
                systému a tá na tejto obrazovke už nežije. */}
            <img className="atl-abort-face" src={ainubisFace} alt="" aria-hidden="true" />
            {/* ⚠️ TÁ ISTÁ OTÁZKA, INÝ ČAS (Matej 25. 8. 2026). „Nešiel si naspäť?" je na
                pláne nezmysel — človek sa nikam nevybral. `tq()` prepína na dvojičku `.plan`
                tam, kde veta hovorí o čase; tlačidlo „Doplniť tú istú cestu späť" ju nemá,
                lebo znie rovnako v oboch smeroch. */}
            <h2>{tq('pack.addTrip.geo.openRouteTitle')}</h2>
            <p>{tq('pack.addTrip.geo.openRouteBody')}</p>
            <div className="atl-abort-btns">
              {/* ⚠️ ZLATÉ JE LEN JEDNO (CTA lock). Zrkadlenie je jediná vec, ktorú vie appka
                  doplniť POCTIVO sama, takže nesie brandový gradient; zvyšné dve sú
                  rovnocenné odpovede, nie ďalšie CTA — dve zlaté vedľa seba nemajú prvé. */}
              <button
                type="button"
                className="atl-abort-cta"
                // ⚠️ PO ODPOVEDI IDE ROVNO ĎALEJ (Matej 24. 9. 2026: „po odpovedi išli sme
                // tou istou naspäť by malo automaticky posunúť na ďalší krok — teraz vracia
                // ako keby na dokreslenie a človek musí opäť stlačiť hotovo"). Novší pokyn
                // prebíja 25. 8. („musí ju vidieť skôr, než potvrdí") — trasu vidí aj tak:
                // picker ostáva v kroku 2 mountnutý a `mirrorBack` na ňu zarámuje mapu.
                onClick={() => {
                  const line = routeLine();
                  mirrorRef.current?.();
                  openRouteAskedRef.current = true;
                  setOpenRouteAsk(false);
                  // Zdvojená trasa sa v `geometry` objaví až po vykreslení — meria sa preto
                  // z tej istej čiary tam aj späť (5 km sa ráta DOKOPY, Matej 24. 9.).
                  void leaveRouteStep([...line, ...line.slice(0, -1).reverse()]);
                }}
              >
                {t('pack.addTrip.geo.openRouteMirror')}
              </button>
              {/* ⚠️ „Vrátil som sa inak" LEN ZAVRIE OTÁZKU a nechá človeka kresliť ďalej.
                  Automatické uzavretie okruhu tu zámerne NIE JE: router by cestu domov našiel
                  najkratšiu, teda skoro vždy tú istú — a appka by tvrdila, že to bola iná.
                  Kadiaľ sa vracal, vie len on. (Matej 25. 8. 2026 si vybral túto vetvu.) */}
              <button type="button" className="atl-abort-ghost" onClick={() => setOpenRouteAsk(false)}>
                {tq('pack.addTrip.geo.openRouteFinish')}
              </button>
              <button
                type="button"
                className="atl-abort-ghost"
                onClick={() => { openRouteAskedRef.current = true; setOpenRouteAsk(false); void leaveRouteStep(routeLine()); }}
              >
                {tq('pack.addTrip.geo.openRouteKeep')}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
      {/* ── EDITOR PRÍBEHU NA CELÚ OBRAZOVKU ─────────────────────────────────────────────
          Portál na <body> z toho istého dôvodu ako pri dialógoch vyššie: panel, v ktorom
          formulár žije, je na PC 440 px široký stĺpec a v krokoch 1–2 dokonca skrytý.
          Escape zatvára — je to plocha na písanie, nie rozhodnutie, takže z nej musí viesť
          von aj klávesnica. */}
      {storyFull && createPortal(
        <StoryEditor
          title={name.trim()}
          note={note}
          onChange={setNote}
          onClose={() => setStoryFull(false)}
        />,
        document.body,
      )}
      <style>{ROUTE_HERO_CSS}</style>
      <style>{RESTORE_CSS}</style>
      <style>{STEP_CSS}</style>
      {/* MUSÍ BYŤ POSLEDNÝ — prebíja všetky bloky vyššie pri rovnakej špecificite. */}
      <style>{PALE_LOG_CSS}</style>
      {/* Šat Papyrus 3D (APP_NEW): posledný, prebíja PALE. */}
      {APP_NEW && <style>{P3D_LOG_CSS}</style>}
      {/* VÝBER AKTIVITY MÁ VLASTNÚ HLAVIČKU (Matej 2026-08-23: „šípku dozadu do stredu hore
          a pod to väčší nápis — nie čo ste robili, ale vyber aktivitu"). Je to prvá obrazovka
          celého pridávania, takže sa správa ako titulná strana: návrat v strede, veľký nadpis
          a JEDNA veta o tom, čo bude nasledovať. Ďalšie kroky ostávajú na úzkej hlavičke
          s návratom vľavo — tam už človek vie, kde je, a miesto patrí formuláru. */}
      {!activity ? (
        <div className="atl-log-head atl-log-head--intro">
          <button
            type="button"
            className="atl-log-back"
            onClick={onBackToEntry ?? onClose}
            aria-label={t('pack.addTrip.geo.stepBack')}
          >
            <BackIcon />
          </button>
          {/* APP_NEW: bez nadpisu „Čo zapisuješ?“ (Matej 22. 11. 2026) — tri bloky nesú samy seba, ostáva len späť. */}
          {!APP_NEW && <div className="atl-log-title atl-log-title--big">{t('pack.addTrip.log.titleActivity')}</div>}
          {/* ⚠️ VETA POD NADPISOM ZANIKLA (Matej 2026-08-28: „odstráň text pod (tie tri
              riadky) a posuň nadpis dolu"). Na telefóne to boli tri riadky, ktoré hovorili,
              čo sa dá zapísať — lenže presne to hovorí aj zoznam pod nimi, len konkrétnejšie.
              Kľúč `pack.addTrip.log.titleActivitySub` ostáva v slovníkoch: nerenderuje sa,
              ale je preložený do všetkých jazykov a vrátiť ho je jeden riadok. */}
        </div>
      ) : (
        /* ŠÍPKA V STREDE, BEZ NADPISU (Matej 2026-08-23: „šípka dozadu bude v strede hore…
           bez toho «zapíš výlet»"). Kroky 1 a 2 sú na mape a návrat nesie lišta; sem sa
           človek dostane až s vyplneným formulárom, kde mu nadpis „Zapíš výlet" hovorí
           niečo, čo o sebe vie už tri obrazovky. Riadok tak ostáva pre jedinú vec, ktorú
           tam naozaj hľadá. */
        <div className="atl-log-head atl-log-head--plain">
          <button
            type="button"
            className="atl-log-back"
            onClick={goPrev}
            aria-label={t('pack.addTrip.geo.stepBack')}
          >
            <BackIcon />
          </button>
        </div>
      )}

      {/* PONUKA NA OBNOVU — záloha, o ktorej sa človek nedozvie, je len zabraté miesto.
          Stojí PRED výberom aktivity, lebo obnova ju nastaví sama. Zahodenie je vedomé:
          automaticky sa nemaže nič, čo človek nakreslil. */}
      {restored && (
        <div className="atl-restore">
          {/* KARTA ROZROBENÉHO VÝLETU (Matej 31. 10. 2026: „daj tam ikonku map paper nech je to
              trošku krajšie nie také fádne, oživ to"). Papierová mapa z kitu + meno výletu +
              čo sa vráti (body trasy, krok, fotky) — človek vidí, o čo by „Začať odznova" prišiel. */}
          <div className="atl-restore-head">
            <span className="atl-restore-ico" aria-hidden="true" />
            <div className="atl-restore-body">
              <span className="atl-restore-eyebrow">{t('pack.addTrip.log.restoreEyebrow')}</span>
              <b className="atl-restore-name">{restored.name || t('pack.addTrip.log.restoreUnnamed')}</b>
              <span className="atl-restore-meta">
                {restored.geometry?.kind === 'route' && restored.geometry.path?.length > 0 && (
                  <i>{ptsWord(restored.geometry.path.length)}</i>
                )}
                {!!restored.step && <i>{t('pack.addTrip.log.restoreStep', { n: restored.step })}</i>}
                {restoredPhotos.length > 0 && <i>{t('pack.addTrip.log.restorePhotos', { n: restoredPhotos.length })}</i>}
              </span>
            </div>
          </div>
          <p className="atl-restore-txt">{t('pack.addTrip.log.restoreAsk')}</p>
          <div className="atl-restore-btns">
            <button type="button" className="atl-toggle-btn" onClick={discardRestore}>{t('pack.addTrip.log.restoreDiscard')}</button>
            <button type="button" className="atl-toggle-btn on" onClick={restore}>{t('pack.addTrip.log.restoreResume')}</button>
          </div>
        </div>
      )}

      {!activity && !restored && (
        /* ⚠️ `has-open` VYPÍNA ROZŤAHOVANIE. Zatvorené dlaždice si delia výšku rovným dielom
           (Matej 2026-08-27: „treba vyplniť cely priestor opticky musí byť ten blok plný"),
           ale rozbalená dlaždica nesie o dve tlačidlá viac — pri rovnakých riadkoch by na jej
           výšku narástli aj tri susedné a zoznam by pretiekol. */
        <div className={`atl-tiles${pendingActivity ? ' has-open' : ''}`}>
          {ACTIVITIES.map((a) => {
            const open = pendingActivity === a.id;
            /**
             * ── NÁVŠTEVA NEMÁ PLÁN (Matej 1. 9. 2026: „tu by som plán nedával, je to
             *    zbytočné — IBA log") ────────────────────────────────────────────────────
             * Dlaždica sa preto nerozbaľuje a vedie rovno do zápisu. Vidlica „prešli sme to /
             * ideme" ostáva turistike a aktivite; stretnutie svorky na jednom mieste už nesie
             * PODUJATIE v ADD, takže plánovaná návšteva bola tretia cesta k tomu istému.
             */
            // PLÁNOVANIE V SKLADE (24. 9. 2026, `PLANNING_LIVE`) — bez neho vidlica nemá
            // druhú vetvu, takže každá dlaždica vedie rovno do zápisu ako návšteva.
            // Úprava trasy/typu je vždy zápis toho, čo sa STALO — plán tu nemá zmysel.
            const noFork = a.id === 'visit' || !PLANNING_LIVE || !!reroute;
            return (
              /* ⚠️ OBAL, NIE HOLÉ TLAČIDLO. Rozbaľovač nesie dve ďalšie tlačidlá a tlačidlo
                 vnorené v tlačidle je neplatné HTML — prehliadač ho vytrhne von z rodiča a
                 dlaždica sa rozpadne. */
              <div key={a.id} className={`atl-tile-wrap${open ? ' is-open' : ''}`}>
                <button
                  type="button"
                  className={`atl-tile${open ? ' is-open' : ''}`}
                  aria-expanded={noFork ? undefined : open}
                  onClick={() => (noFork ? pickActivity(a.id, 'walked') : setPendingActivity(open ? null : a.id))}
                >
                  <span className="atl-tile-emoji">{APP_NEW && TILE_SYS[a.id] ? <SysIcon name={TILE_SYS[a.id]} size={72} /> : a.emoji}</span>
                  {/* ⚠️ NÁZOV CEZ SLOVNÍK, NIE `a.label` — dataset nesie anglický názov ako kľúč a na
                      slovenskej obrazovke potom stálo „Hiking" pod nadpisom „Vyber aktivitu".
                      `pack.map.activityLabel.*` už existuje (používa ho filter na mape). */}
                  {/* ⚠️ VETA JE SPÄŤ NA DLAŽDICI (Matej 2026-08-27: „stále je tam veľa priestoru
                      nevyzerá to dobre… opticky musí byť ten blok plný"). RUŠÍ TO ROZHODNUTIE
                      z 26. 8. („bude to len jednoslovné TURISTIKA — až v dropdowne bude text"),
                      a to vedome: dôvod, prečo veta vtedy odišla, bolo SEDEM aktivít v jednom
                      stĺpci bez skrolovania. Kategórie sú štyri, takže ten dôvod zanikol a ostal
                      opačný problém — štyri jednoriadkové dlaždice v 700 px stĺpci.
                      Z rozbaľovača veta ZMIZLA, inak by tá istá stála 8 px pod sebou dvakrát. */}
                  <span className="atl-tile-txt">
                    <span className="atl-tile-label">{t(`pack.map.activityLabel.${a.id}`)}</span>
                    <span className="atl-tile-note">{t(`pack.addTrip.log.activityNote.${a.id}`)}</span>
                    {/* ŠTÍTKY = POPIS, NIE OVLÁDAČ (Matej 11. 10. 2026: „do hike by som pridal chipy
                        +5 km a žiadne mesto"). Podmienku stráže turistiky človek dovtedy zistil až
                        po nakreslení. Tiché zlaté pilulky bez tlačidlového rámu, aby na ne neťukal. */}
                    {TILE_TAGS[a.id] && (
                      <span className="atl-tile-tags">
                        {TILE_TAGS[a.id].map((k) => <span key={k} className="atl-tile-tag">{t(`pack.addTrip.log.tileTag.${k}`, { min: HIKE_MIN_KM })}</span>)}
                      </span>
                    )}
                  </span>
                  {/* Kresba tvaru, ktorý človek potom kreslí na mape — body s prerušovanou čiarou
                      (trasa) alebo okruh. Fialová = výlety (jediný odtieň, `tripPurple`). */}
                  {(TILE_ANIM?.svg[a.id] ?? TILE_SKETCH[a.id]) && <span className="atl-tile-sketch" aria-hidden="true">{TILE_ANIM?.svg[a.id] ?? TILE_SKETCH[a.id]}</span>}
                  {/* Šípka sľubuje rozbalenie — pri NÁVŠTEVE sa nič nerozbalí, tak tam nie je. */}
                  {!noFork && <span className="atl-tile-caret" aria-hidden="true">{open ? '⌃' : '⌄'}</span>}
                </button>
                {open && (
                  /* ⚠️ VYSVETLIVKA JE POD TLAČIDLOM, NIE V ŇOM (Matej 2026-08-27: „v tlačítku
                     bude emoji a nadpis a pod tlačítkom na jeho šírku bude malinkým
                     vysvetlenie"). Dovtedy v ňom stáli nadpis aj veta v zátvorkách vedľa
                     emoji — tri prvky rôznej váhy v jednom riadku, ktoré sa lámali každý inde
                     („vyzerajú rozbito"). Klikacia plocha sa tým zmenšila zámerne: klikáš na
                     ROZHODNUTIE, popis k nemu je len text. */
                  <div className="atl-mode">
                    <div className="atl-mode-btns">
                      {/* Poradie je zámerné: PREŠLI SME TO je častejší prípad (mapa žije zo
                          zapísaných výletov), tak stojí prvé. */}
                      {MODE_CHOICES.map((m) => (
                        <div key={m.mode} className="atl-mode-col">
                          <button type="button" className="atl-mode-btn" onClick={() => pickActivity(a.id, m.mode)}>
                            <span className="atl-mode-emoji" aria-hidden="true">{m.emoji}</span>
                            <b>{t(`pack.addTrip.log.mode.${m.key}`)}</b>
                          </button>
                          <span className="atl-mode-cap">{t(`pack.addTrip.log.mode.${m.key}Sub`)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!!activity && !restored && (
        <>
          {/* ⚠️ V KROKOCH 1–2 STOJA BODKY V DOKU, NIE TU (Matej 2026-08-24: „pri 1 a 2 kroku
              dajme predsa len vedľa seba 1-5, aby sme sa mohli vracať a pohybovať po celom
              flow pri zmenách"). Panel je vtedy skrytý — mapa je celá obrazovka — takže tá
              istá značka sa posiela do `drawBar.steps` a vykreslí sa v hornom páse nad mapou.
              Je to JEDEN uzol (`stepDots`), nie dve kópie: dve by sa rozišli pri prvej zmene. */}
          {!drawingStep && !notesInBar && stepDots}
          {/* Veta stojí LEN pri dopĺňaní konceptu — tam sú kroky 1–2 naozaj mŕtve. V bežnom
              zápise by vysvetľovala zámok, ktorý neexistuje. */}
          {minStep > 1 && !drawingStep && !notesInBar && (
            <p className="atl-steps-lock">{t('pack.addTrip.step.lockedInDraft')}</p>
          )}

          <div className="atl-log-body">
            {/* ── VETA ŽIJE UŽ LEN TAM, KDE JE MAPA (Matej 2026-08-24) ────────────────────
                „inak tie fialové vysvetlivky (aká bola cesta…) vymažme to z 3-4-5 kroku."

                ⚠️ MENÍ TO LOCK Z 23. 8. („veta stojí v KAŽDOM kroku a vždy na tom istom
                mieste… jeden systém pokynov, nie dva"). Je to zmena locku, nie oprava:
                kroky 1–2 sú mapa, kde človek potrebuje počuť, aké GESTO má spraviť; kroky
                3–5 sú formulár, kde má každé pole vlastný popis. Veta tam hovorila to isté
                druhýkrát a brala práve to miesto, kvôli ktorému sa muselo skrolovať.
                Pilulku v krokoch 1–2 kreslí GeometryPicker (`drawBar.hint`), nie tento blok —
                preto tu neostáva nič, len sa prestala renderovať. */}

            {/* ══ KROK 1 — TRASA ══════════════════════════════════════════════════════
                ⚠️ V ďalších krokoch sa tento blok SCHOVÁ, NEODMOUNTUJE. GeometryPicker kreslí
                vrstvy do mapy imperatívne a pri odmountovaní ich po sebe upratuje — trasa by
                teda z mapy zmizla presne vtedy, keď sa na ňu v kroku 2 pichajú značky. */}
            <div style={step === 1 ? undefined : { display: 'none' }}>
              {/* NÁHĽAD TRASY OSTÁVA V PANELI. Matej 23. 8.: „Na ľavom boku je rámik kde sa
                  zobrazuje route — náhľad, čo je fajn ALE! pod tým je kopa ďalších informácií
                  a nie je vôbec vidno UNDO, DELETE." Nástroje sa presťahovali do lišty nad
                  mapu; náhľad, ktorý pochválil, ostáva presne tam, kde bol. */}
              {routeShape && (
                <div className={`atl-photo atl-photo--route${isMinimalGeo ? ' is-minimal' : ''}`} style={{ marginBottom: 12 }}>
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    <polyline points={routeShape} />
                  </svg>
                  <span className="atl-photo-badge">{t('pack.addTrip.log.routeSoFar')}</span>
                </div>
              )}
              <div className="atl-field">
                <label>
                  {t('pack.addTrip.log.where')}
                  {geoDone && (
                    <span className="atl-donepill">✓ {t(isPlaceTrip ? 'pack.addTrip.geo.placeDone' : 'pack.addTrip.geo.routeDone')}</span>
                  )}
                </label>
                {journeyPicking ? (
                  <div className="atl-journeys">
                    <input
                      className="atl-input"
                      value={journeyFilter}
                      onChange={(e) => setJourneyFilter(e.target.value)}
                      placeholder={t('pack.addTrip.step.searchTrails')}
                    />
                    <div className="atl-journey-list">
                      {journeyList.map((j) => (
                        <button
                          key={j.id}
                          type="button"
                          className={`atl-journey-item${existingTripId === j.id ? ' on' : ''}`}
                          onClick={() => pickJourney(j)}
                        >
                          <span className="atl-journey-name">{j.name}</span>
                          <span className="atl-journey-meta">{j.km} km · {j.journey.days}d · {j.journey.start} → {j.journey.end}</span>
                        </button>
                      ))}
                      {journeyList.length === 0 && <p className="atl-field-hint" style={{ padding: '8px 4px' }}>{t('pack.addTrip.step.noTrails')}</p>}
                    </div>
                    <button type="button" className="atl-journey-link" onClick={drawInstead}>
                      {t('pack.addTrip.step.drawInstead')}
                    </button>
                  </div>
                ) : (
                  <GeometryPicker
                    value={geometry}
                    onChange={setGeometry}
                    activity={activity}
                    multiDay={isMultiDay}
                    /* ⚠️ TVAR URČUJE HLAVNÝ CHIP (Matej 1. 9. 2026): bicykel a beh začínajú
                       trasou a okruh majú ako alternatívu, SUP naopak. Picker z neho berie
                       aj PORADIE tlačidiel prepínača — prvá položka je hlavná možnosť. */
                    chip={effMainChip}
                    // ⚠️ `mode` NIE JE natvrdo 'log'. Vnútri pickera ho číta JEDINÉ miesto —
                    // výber času sprievodcových viet (`planning`) — takže sa tým nemení nič
                    // v geometrii; `defaultKindFor(activity, 'plan')` je samostatná funkcia
                    // volaná mimo. Bez tohto by AInubis pri pláne hovoril o výlete v minulom
                    // čase (Matej 25. 8. 2026).
                    mode={isPlan ? 'plan' : 'log'}
                    allTrails={allTrails}
                    onMetrics={(m) => { metricsRef.current = m; }}
                    mapRef={mapRef}
                    mirrorRef={mirrorRef}
                    snapAllRef={snapAllRef}
                    /* GPX: dátum zo stopy vyplní pole dátumu, len keď je prázdne a ide o zápis —
                       plán má dátum v budúcnosti a vyplnené pole je človekova voľba. */
                    onGpx={(m) => {
                      setSourceGpx({ app: m.app, originalName: m.originalName });
                      if (!isPlan && m.date) setDate((d) => d || m.date!);
                    }}
                    drawBar={drawBar}
                  />
                )}
              </div>
            </div>

            {/* ══ KROK 2 — ODKAZY NA TRASU ════════════════════════════════════════════
                TU NIE JE NIČ, A TO NA ŽIADNEJ ŠÍRKE (Matej 2026-08-23: „ten bude opäť na mape,
                nie prostredie krokov — v dolnom paneli sa zobrazia možnosti pridania odkazov").
                Ovládanie nesie `notesPanel` v lište nad mapou. Do 24. 8. tu stála PC vetva
                s tými istými otázkami v paneli; zanikla spolu s panelom, ktorý v krokoch 1–2
                už nestojí nikde. */}

            {/* ══ KROK 7 — ČO (LEN NÁVŠTEVA) ═══════════════════════════════════════════
                Prvá obrazovka NÁVŠTEVY a jediná, ktorá stojí PRED mapou. Odpovedá na to, čo
                má človek v hlave („boli sme na hrade v Devíne"), skôr než ho appka požiada
                označiť kruh v mape.
                ⚠️ VÝBER JE PRÁVE JEDEN a je POVINNÝ (`nextBlocked`). Ostatné miesta sa dajú
                doplniť v ZÁKLADE — tam je výber viacnásobný. Zoznam je `ownChips`, teda
                `chipsForCategory()` z `tripCategories.ts`; druhá kópia by sa rozišla.
                ⚠️ Nadpis je otázka v NOMINATÍVE mimo vety — menovka chipu („Pamiatka") sa
                do slovenskej vety vsadiť nedá bez skloňovania, preto sa výber nesie ďalej
                ako pilulka nad mapou, nie ako slovo v pokyne. */}
            {step === 7 && (
              <div className="atl-field">
                {/* ⚠️ NIE `<label>` (Matej 1. 9. 2026: „nadpis by som zväčšil a trochu posunul
                    od vrchnej čiary, je to moc nalepené a pritom je veľa priestoru na karte").
                    Štítok poľa je 9,5 px eyebrow — na obrazovke, kde je JEDINÝ obsah otázka
                    a šesť dlaždíc, to nie je nadpis, je to popisok. `.atl-ask` je Cinzel, teda
                    to isté písmo, akým sa v celom brande pýtame. */}
                {/* ⚠️ TÁ ISTÁ OBRAZOVKA, DVE OTÁZKY (Matej 1. 9. 2026). Návšteva sa pýta na
                    MIESTO („čo to bolo za miesto"), aktivita na ČINNOSŤ („čo ste robili") —
                    je to os celej taxonómie (VISIT = kam sme šli · ACTIVITY = čo sme robili)
                    a spoločné znenie by ju hneď na prvej obrazovke zotrelo. */}
                <h2 className="atl-ask">{t(isVisit ? 'pack.addTrip.log.whatPlace' : 'pack.addTrip.log.whatDid')}</h2>
                <p className="atl-ask-sub">{t(isVisit ? 'pack.addTrip.log.whatPlaceSub' : 'pack.addTrip.log.whatDidSub')}</p>
                <div
                  className="atl-chips atl-chips--picks"
                  role="radiogroup"
                  aria-label={t(isVisit ? 'pack.addTrip.log.whatPlace' : 'pack.addTrip.log.whatDid')}
                >
                  {pickChips.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      role="radio"
                      aria-checked={effMainChip === ch.id}
                      className={`atl-chip${ch.id === OWN_CHIP.id ? ' atl-chip--own' : ''}${effMainChip === ch.id ? ' on' : ''}`}
                      onClick={() => pickMainChip(ch.id)}
                    >
                      <span className="atl-chip-emoji" style={{ fontFamily: FONT_EMOJI }}>{ch.emoji}</span>
                      <span className="atl-chip-label">{chipTx(ch.id, ch.label)}</span>
                    </button>
                  ))}
                  {/* „INÉ" (Matej 11. 10. 2026): vlastné slovo, ktoré posúdi schvaľovanie výletu —
                      nový chip, alebo presun pod existujúci. Pole stojí cez obe kolóny mriežky. */}
                  {effMainChip === OWN_CHIP.id && (
                    <div className="atl-own">
                      <input
                        className="atl-input"
                        value={ownAct}
                        maxLength={40}
                        autoFocus
                        onChange={(e) => setOwnAct(e.target.value)}
                        placeholder={t(isVisit ? 'pack.addTrip.log.ownPlacePh' : 'pack.addTrip.log.ownActPh')}
                        aria-label={t('pack.map.chipLabel.other')}
                      />
                      <p className="atl-field-hint">{t('pack.addTrip.log.ownHint')}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ══ KROK 3 — ZÁKLAD ═════════════════════════════════════════════════════ */}
            {step === 3 && (
              <>
                {/* ⚠️ NÁKRES TRASY TU UŽ NIE JE (Matej 2026-08-23: „v 3. kroku nemusí byť nákres
                    trasy"). Trasu človek pred chvíľou nakreslil a v kroku 2 ju videl celú na
                    mape — tretíkrát ju ukázať znamená len to, že sa krok nezmestí na obrazovku
                    a formulár začne skrolovať. Fotka ostáva: tá o výlete hovorí niečo nové. */}
                {photos.length > 0 && (
                  <div
                    className="atl-photo"
                    style={{
                      backgroundImage: `linear-gradient(180deg,rgba(0,0,0,0.15),rgba(0,0,0,0.45)), url('${sizedUrl(heroPhoto, heroPx())}')`,
                      backgroundPosition: `center ${coverY}%`,
                    }}
                  />
                )}

                {/* ⚠️ LEN PLÁN. Pri ZÁPISE prejdeného výletu otázka „ideš sám / hľadáš
                    niekoho" nedáva zmysel — výlet už bol (Matej 2026-08-27: „pri LOGU to
                    nemá zmysel!"). Dáta boli v poriadku (`visibility` sa pri zápise
                    neukladá), chýbala len vetvová brána, preto to `tsc` nechytilo.
                    → pamäť `feedback_presunute_pole_strati_vetvovu_branu` */}
                {/* ── PRVÁ OTÁZKA PLÁNU: SÁM, ALEBO S NIEKÝM? (Matej 2026-08-26) ────────
                    „podľa mňa by malo byť v 2. kroku ako prvá otázka, či sám alebo hľadá
                     niekoho… ak sám — nemusel by vypisovať plán, resp. by bol zašednutý."
                    ⚠️ JE TO TÁ ISTÁ VOĽBA AKO DOTERAJŠIA VIDITEĽNOSŤ (`visibility`), len
                    položená na začiatku a inými slovami. Nie je to nové pole: „idem sám"
                    je súkromný výlet, „hľadám niekoho" je inzerát pre svorku. Preto ostáva
                    stav aj kľúče — mení sa poradie a text, nie dáta.
                    ⚠️ PREČO PRVÁ: odpoveď rozhoduje o polovici zvyšku sprievodcu (detaily
                    plánu, celá doprava). Položená na konci by človek vyplnil polia, ktoré
                    mu o obrazovku ďalej stmavnú. */}
                {isPlan && (
                  <div className="atl-field">
                    <label>{t('pack.addTrip.plan.who')}</label>
                    <div className="atl-toggle-row" role="tablist" aria-label={t('pack.addTrip.plan.who')}>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={visibility === 'private'}
                        className={`atl-toggle-btn${visibility === 'private' ? ' on' : ''}`}
                        onClick={() => setVisibility('private')}
                      >{t('pack.addTrip.plan.whoSolo')}</button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={visibility === 'open'}
                        className={`atl-toggle-btn${visibility === 'open' ? ' on' : ''}`}
                        onClick={() => setVisibility('open')}
                      >{t('pack.addTrip.plan.whoOpen')}</button>
                    </div>
                    <p className="atl-field-hint" style={{ marginTop: 6 }}>
                      {t(visibility === 'private' ? 'pack.addTrip.plan.visibilityPrivateNote' : 'pack.addTrip.plan.visibilityOpenNote')}
                    </p>
                  </div>
                )}

                <div className={`atl-field${missClass(3, !!name.trim())}`}>
                  {/* PRÍKLAD PRI NADPISE (Matej 15. 10. 2026: „dal by som k nadpisu aj príklad
                      boldom: Rysy – náročný výstup… nech to človek vidí, ako to myslíme"). */}
                  <label>
                    {t('pack.addTrip.log.name')}
                    {!reroute && <span className="atl-label-ex">{t('pack.addTrip.log.nameExPre')} <b>{t('pack.addTrip.log.nameEx')}</b></span>}
                  </label>
                  <input className="atl-input" value={name} readOnly={reroute} onChange={(e) => setName(e.target.value)} placeholder={t('pack.addTrip.step.namePlaceholder')} />
                  {/* RADA + NÁVRH (Matej 11. 10. 2026): názov bez miesta člen v zozname
                      nenájde. Najprv lokalita, potom pohľad autora.
                      15. 10. 2026: *„daj len jeden nie 3 … ako text za tým mini textom …
                      len to bude bold a podčiarknuté"* — návrh je pokračovanie rady,
                      ťuk ho vloží do poľa. */}
                  {!reroute && (
                    <p className="atl-field-hint atl-name-tip">
                      {t('pack.addTrip.name.tip')}
                      {nameSugsBusy && !nameSugs.length && <> {t('pack.addTrip.name.sugsLoading')}</>}
                      {nameSugs[0] && (
                        <> {t('pack.addTrip.name.sugPre')}{' '}
                          <button type="button" className="atl-name-sug" onClick={() => setName(nameSugs[0])}>{nameSugs[0]}</button>
                        </>
                      )}
                    </p>
                  )}
                </div>

                {!isPlan && (
                  <>
                <div className={isMultiDay && !dontRemember ? 'atl-row3' : 'atl-row2 atl-row2--date'}>
                  <div className="atl-field">
                    <label>{t('pack.addTrip.log.date')}</label>
                    {/* ⚠️ MEDZE PODĽA VOĽBY Z KROKU 0b. Typ výletu rozhoduje `tripMode`, takže
                        dátum mu nesmie protirečiť — plán vo včerajšku a zápis o výlete, ktorý
                        sa ešte nekonal, sú obe nezmysly, ktoré by prešli až do datasetu.
                        Prehliadač ich zablokuje v samotnom kalendári, teda skôr, než vzniknú. */}
                    <input
                      type="date"
                      className="atl-input"
                      value={date}
                      disabled={dontRemember}
                      min={isPlan ? todayISO : undefined}
                      max={isPlan ? undefined : todayISO}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </div>
                  {/* KONIEC SA PÝTA PODĽA ODPOVEDE Z 1. KROKU, nie podľa aktivity (2026-08-27).
                      Do 27. 8. tu stálo `activity === 'journey'` — teda pole sa ukázalo len
                      tomu, kto si vybral „Putovanie". Dnes ho vidí každý, kto povedal, že ide
                      na viac dní, a je to jediné miesto, kde sa koniec zadáva. */}
                  {isMultiDay && !dontRemember && (
                    <div className="atl-field">
                      <label>{t('pack.addTrip.step.dateEnd')}</label>
                      <input
                        type="date"
                        className="atl-input"
                        value={dateEnd}
                        min={date || undefined}
                        onChange={(e) => setDateEnd(e.target.value)}
                      />
                    </div>
                  )}
                  {/* Prázdny label je DISTANČNÍK, ktorý zarovná tlačidlo s poľom vedľa —
                      v jednom stĺpci (mobil) z neho ostane len diera, tak sa tam schová. */}
                  <div className="atl-field">
                    <label className="atl-label-spacer">&nbsp;</label>
                    <button
                      type="button"
                      className={`atl-toggle-btn${dontRemember ? ' on' : ''}`}
                      onClick={() => {
                        setDontRemember((v) => {
                          const next = !v;
                          if (next) setDateEnd('');
                          return next;
                        });
                        setDate('');
                      }}
                    >
                      {t('pack.addTrip.step.dontRemember')}
                    </button>
                  </div>
                </div>
                {/* ── DNI A NOCI SA POČÍTAJÚ, NEVYPISUJÚ (Matej 2026-08-27, krok 3) ────────
                    „dátum od–do + automatický výpočet dní a nocí."
                    ⚠️ Je to ODVODENÝ údaj a preto sa NEUKLADÁ — dva dátumy ho nesú celý.
                    Uložené číslo by po prvej oprave dátumu ticho klamalo.
                    ⚠️ Noci = dni − 1 a je to zároveň počet nocľahov, ktorý má výlet mať;
                    kontrolu proti zapichnutým nocľahom robí zhrnutie v 4. kroku. */}
                {isMultiDay && !dontRemember && tripDays > 0 && (
                  <p className="atl-daycount">
                    {t('pack.addTrip.step.days' + pluralKey(tripDays), { n: tripDays })}
                    {' · '}
                    {t('pack.addTrip.step.nights' + pluralKey(tripDays - 1), { n: tripDays - 1 })}
                  </p>
                )}
                {/* ⚠️ VETA „Bol si vonku viac dní? Vráť sa a vyber Putovanie" ZANIKLA
                    (Matej 2026-08-26: „tam daj preč vetu: bol si vonku viac dní…").
                    Kľúč `pack.addTrip.step.multiDayHint` OSTÁVA v slovníku — nerenderované
                    kľúče sa v tomto repe nemažú, aby sa dali vrátiť jedným riadkom. */}

                  </>
                )}                {/* ── KRAJINA + REGIÓN NA CELÚ ŠÍRKU, JEDEN RIADOK (Matej 2026-08-26) ────
                    „dolu je krajina a región roztiahni ich na celú šírku do jedného riadku,
                     teraz sú zbytočne na jednej strane, môžeš ich roztiahnuť."
                    ⚠️ PRÍČINA: mriežka mala TRI stĺpce (`atl-row3`), ale polia sú dve — tretí
                    diel ostával prázdny vpravo, takže dvojica sedela na ľavej polovici a
                    vyzeralo to ako nedokončený riadok. Rad prvkov = celá šírka kontajnera,
                    rovnaké diely; keď je pole jediné (zahraničie nemá región), zaberie
                    celý riadok samo — a to je to isté pravidlo, nie výnimka z neho. */}
                {/* 🔴 VIDITEĽNÉ LEN PRI NEZNÁMEJ KRAJINE (Matej 1. 9. 2026) — dôvod pri
                    `geoUnknown` hore. Blok sa NEMAŽE: je to jediná cesta, ako opraviť dohad,
                    keď sa krajina nedá odvodiť z kotiev. */}
                {geoUnknown && (
                <div className="atl-rowfull">
                  <div className="atl-field">
                    <label>{t('pack.addTrip.step.state')}</label>
                    <select className="atl-input" value={effCountry} onChange={(e) => setCountryOverride(e.target.value)}>
                      {countryOpts.map((c) => <option key={c} value={c}>{flagEmoji(c)} {countryLabel(c, lang) || c.toUpperCase()}</option>)}
                    </select>
                  </div>
                  {effCountry === 'sk' && (
                    <div className="atl-field">
                      <label>{t('pack.addTrip.step.region')}</label>
                      <select className="atl-input" value={effRegion} onChange={(e) => setRegionOverride(e.target.value as '' | 'W' | 'C' | 'E')}>
                        <option value="">{t('pack.addTrip.log.selectPlaceholder')}</option>
                        <option value="W">{t('pack.addTrip.step.regionW')}</option>
                        <option value="C">{t('pack.addTrip.step.regionC')}</option>
                        <option value="E">{t('pack.addTrip.step.regionE')}</option>
                      </select>
                    </div>
                  )}
                </div>
                )}

                {/* ── PRÍBEH VÝLETU STOJÍ TU, NIE V KROKU 4 (Matej 2026-08-26) ──────────
                    „4 je preplnená, textové pole je moc malé… toto musíme lepšie vymyslieť —
                     prehodiť text area do 3 je hlúposť?" Nie je: v kroku 4 sa pole prekrývalo
                    s popiskom OZNAČENÉ NA TRASE (nie tesné — rozbité) a malo dva riadky, kým
                    tu ostávalo ~300 px prázdna plochy pod krajinou.
                    ⚠️ Tri dôvody, prečo práve sem, nie inam:
                    1. PRI PLÁNE TU UŽ JE — vetva `isPlan` o kus nižšie kreslí ten istý `note`
                       ako `plan.details`. Takto má jedno pole jedno miesto pre obe vetvy.
                    2. Krok 3 = píšeš (meno, dátum, príbeh), krok 4 = klikáš (chipy). Do teraz
                       bol krok 4 jediný, kde sa medzi chipmi zjavila klávesnica.
                    3. Miesto je tu, tam nie.
                    ⚠️ `atl-field--grow` znamená, že pole zaberie zvyšok stĺpca — preto stojí
                    ako POSLEDNÉ v kroku; nad ním by tlačilo polia pod sebou.
                    Editor na celú obrazovku (Matej 26. 8.: „aby sa človek netlačil v malom
                    poli") ide s ním — je to ten istý `note`, len väčšia plocha. */}
                {/* ── ZNAČKY NÁVŠTEVY PRIŠLI DO ZÁKLADU (Matej 1. 9. 2026) ──────────────
                    „v základe by mohli byť chipy všeobecné + alternatívne možnosti, čo sa tam
                     dá robiť."
                    Krok „O mieste" tým zanikol: hlavné miesto odišlo dopredu, značky sem,
                    a ruch sám o sebe obrazovku neuživí (sadol si k hodnoteniu do DOJMU).
                    ⚠️ Hlavné miesto sa z prvého radu VYPÚŠŤA — človek ho práve vybral
                    a ponúkať mu ho znova by bola tá istá otázka druhýkrát. */}
                {/* ⚠️ Príbeh odtiaľto 15. 10. 2026 odišiel do DOJMU 1/2 (viď krok 5) — `--grow`
                    v ZÁKLADE už nie je, poradie polí tu nič nekryje. */}
                {isChipFirst && (
                  <>
                    {/* 🔴 „ČO TAM EŠTE BOLO" ZANIKLO (Matej 1. 9. 2026: „daj celkom preč").
                        Miesto je JEDNO — vybralo sa v kroku ČO a je povinné. Druhý rad tých
                        istých šiestich dlaždíc hovoril, že výber z jednotky bol len začiatok,
                        a pýtal sa na to isté druhýkrát. S ním odišiel aj `restOwnChips` —
                        pilulka nad mapou si hlavné miesto berie z `effMainChip`. */}
                    {/* 🔴 „KDE TO BOLO" PRI AKTIVITE ZANIKLO (Matej 1. 9. 2026: „pri aktivite
                        (piknik), ale myslím že pri každej, netreba v 4. kroku kde to bolo —
                        tú sekciu daj preč").
                        Aktivita hovorí, ČO ste robili; miesto pod ňou je len kulisa a človek
                        ho už raz označil kruhom na mape v kroku 2. Zoznam šiestich miest sa
                        teda pýtal na to, čo appka o výlete vie z geometrie.
                        ⚠️ NÁVŠTEVE DRUHÝ RAD OSTÁVA a je to zámer, nie prehliadnutie: nesie
                        OPAČNÚ polovicu osi — „čo sa tam dá robiť" (činnosti), teda údaj, ktorý
                        z ničoho iného neplynie. Preto `isVisit`, nie zmazanie bloku.
                        Kľúč `pack.addTrip.log.whereWasIt` ostáva v slovníkoch (nerenderované
                        kľúče sa v tomto repe nemažú), rovnako `otherChips()` — druhý rad ho
                        používa aj vo vetve turistiky nižšie. */}
                    {isVisit && moreChips.length > 0 && (
                      <div className="atl-field">
                        <label>{t('pack.addTrip.log.placeDoable')}</label>
                        {/* ⚠️ BEZ TICHEJ PONUKY MIESTA (Matej 1. 9.: „daj preč tú funkciu, že sa
                            dá označiť na mape"). Pri NÁVŠTEVE je oblasť sama miestom — ponuka
                            zapichnúť ešte jeden bod sa pýtala, KDE v stometrovom kruhu bol
                            piknik. Pri turistike ostáva: tam má trasa kilometre a bod niečo
                            povie. Ten istý uzol (`chipWhereAsk`) sa v kroku 4 kreslí ďalej. */}
                        <div className="atl-chips">{moreChips.map((ch) => chipBtn(ch, false))}</div>
                      </div>
                    )}
                    <div className={`atl-field${missClass(3, tags.size > 0)}`}>
                      <label>{t('pack.addTrip.log.tags')}</label>
                      <div className="atl-chips">{SCENE_TAGS.map(tagBtn)}</div>
                    </div>
                    <div className="atl-field">
                      <label>{t('pack.addTrip.log.conditions')}</label>
                      <div className="atl-chips">{COND_TAGS.map(tagBtn)}</div>
                    </div>
                  </>
                )}
                {/* RUCH sem prišiel z DOJMU (Matej 15. 10. 2026: „text dáme do 5. (1/2) ako prvý
                    a ruch dáme do 4"). Je to vlastnosť MIESTA — sedí k podmienkam, nie k dojmu.
                    Turistika má ruch vo vlastnom kroku O TRASE, preto len NÁVŠTEVA a AKTIVITA. */}
                {isChipFirst && !isPlan && crowdField(3)}

                {/* ── ČO JE V PLÁNE (Matej 2026-08-25, presunuté 26. 8.) ────────────────
                    Detaily plánu sú DRUHÝ krok („meno, miesto a detaily"), preto ostali tu.
                    ⚠️ DÁTUM A VIDITEĽNOSŤ ODIŠLI DO KROKU 3 (odchod) — stáli tu od 25. 8.,
                    keď mal plán kroky dva. Sú to tie isté stavy (`date`, `visibility`), len
                    o obrazovku ďalej, vedľa dopravy, ku ktorej patria významom.
                    ⚠️ VÝBER PSA TU NIE JE (Matej 2026-08-26, na priamu otázku: „vyhodiť").
                    Bol tu jeden deň a bola to moja iniciatíva nad rámec zadania. Dôvod, prečo
                    odišiel: pri jednom psovi je to pole, ktoré sa pýta na zrejmé. Psa vyberá
                    až zápis po prejdení (krok 5, `crew`) — tam sa naň pýtame tak či tak.
                    Dôsledok: plán nemá `dogs`, takže karta plánu neukazuje počet psov;
                    naplní sa pri zápise.
                    ⚠️ Fotka tu ZÁMERNE nie je — plán dostane obrázok z našej databázy podľa
                    aktivity (`placeholderFor` u volajúceho) a vlastná fotka pribudne až po
                    prejdení, keď sa ten istý záznam otvorí ako zápis. */}
                {isPlan && (
                  <div className={`atl-field atl-field--grow${solo ? ' atl-field--off' : ''}`}>
                    <label>{t('pack.addTrip.plan.details')}</label>
                    <textarea
                      className="atl-input atl-textarea"
                      rows={3}
                      value={note}
                      disabled={solo}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={t('pack.addTrip.step.storyPlaceholder')}
                    />
                    {/* Zašednuté pole musí povedať PREČO — inak sa nedá odlíšiť od poruchy
                        (tá istá lekcia ako pri zamknutých krokoch v číselníku 26. 8.). */}
                    {solo && <p className="atl-field-hint" style={{ marginTop: 6 }}>{t('pack.addTrip.plan.soloNoNeed')}</p>}
                  </div>
                )}

              </>
            )}

            {/* ══ KROK 4 — O TRASE ════════════════════════════════════════════════════ */}
            {step === 4 && (
              <div className="atl-s4">
                {/* Ruch, náročnosť, povrch, hodnotenie a fotky sú SPRÁVY Z CESTY — na výlete,
                    ktorý sa ešte nekonal, sa nedajú vyplniť pravdivo. Preto sa na pláne
                    nezobrazujú (a do draftu sa nedostanú, viď `isPlan` pri jeho stavbe). */}
                {/* ── TRI POLIA V JEDNOM RADE (Matej 2026-08-24) ──────────────────────
                    „skúsme dať do jedného riadku, aby sme ušetrili miesto, lebo je potrebný
                     scroll." Náročnosť · Povrch · Ruch patria k sebe aj významom — všetky tri
                    hovoria, AKÁ tá cesta bola, na rozdiel od dátumu a mena.
                    ⚠️ Ruch stál doteraz vo VLASTNOM riadku pod nimi, a to aj vtedy, keď výlet
                    nebol turistický (`isHikeLike`) — preto ho tu nesie ten istý blok, ale
                    dvojica nad ním sa naďalej vie nezobraziť. Rad má potom dva diely namiesto
                    troch a nezostane po nich diera vpravo. */}
                {/* ── NÁROČNOSŤ NESIE NAŠE ZNAČKY, NIE TEXT (Matej 2026-08-25) ─────────────
                    „pri náročnosti daj naše značky — zelený kruh easy, žltý štvorec, červený
                     trojuholník… chýba tam ikonka."
                    ⚠️ PRETO PRESTALA BYŤ `<select>`om a vystúpila z trojice do vlastného radu.
                    Natívny rozbaľovač tvar neunesie — `<option>` smie niesť len text, čo je
                    presne dôvod, prečo susedné polia (povrch, ruch) hovoria EMOJI. Tu emoji
                    nestačí: Odyssey je BIELY trojuholník a taký emoji neexistuje, takže by sa
                    štvrtý stupeň nedal odlíšiť od Hard.
                    ⚠️ TVAR ANI FARBU TU NEOPISUJEM — `DiffMark` + `DIFF_MARK_CSS` z
                    `tripShared.tsx` sú JEDINÝ zdroj (tie isté značky nesú pilulky na mape).
                    Vedľajší zisk: výber je jedno ťuknutie, nie otvorenie systémového valca.
                    Cena: trojica z 24. 8. je odteraz dvojica (povrch · ruch) a pribudol jeden
                    rad — ale ušetril sa jeden krok interakcie. */}
                {/* ── ODYSEA: APPKA JU OZNAMUJE, ČLOVEK JU NEVYBERÁ (Matej 2026-08-27) ─────
                    „tam pribudne zaškrtnutá odysea, ale nie ako výber na zeleno — skôr inou
                     farbou, modrou?"
                    ⚠️ MODRÁ MÁ VÝZNAM, NIE JE TO DRUHÁ ZELENÁ. Zelená v celom toku znamená
                    „vybral som si", modrá (`PICK_INK.lapis`) „appka to o tebe vie" — a človek
                    tu naozaj nemá čo vyberať: odysea vyplýva z odpovede v 1. kroku.
                    ⚠️ PRETO TO NIE JE TLAČIDLO. `<div>` bez `onClick` a bez `role` — chip,
                    ktorý vyzerá klikateľne a nič nerobí, je pokazená appka. Kto ju chce
                    zrušiť, vráti sa do 1. kroku a povie, že ide na jeden deň. */}
                {!isPlan && isMultiDay && (
                  <div className="atl-field">
                    <div className="atl-odyssey">
                      <span className="atl-odyssey-mark" aria-hidden="true">✓</span>
                      <span className="atl-odyssey-txt">
                        <b>{t('pack.map.diff.Odyssey')}</b>
                        <i>{t('pack.addTrip.step.odysseyNote')}</i>
                      </span>
                    </div>
                  </div>
                )}

                {!isPlan && isHikeLike && (
                  <div className={`atl-field${missClass(4, !!diff)}`}>
                    <label>{t('pack.addTrip.step.difficulty')}</label>
                    <div className="atl-diffrow">
                      <style>{DIFF_MARK_CSS}</style>
                      {/* ⚠️ ODYSEA UŽ NIE JE STUPEŇ NÁROČNOSTI (Matej 2026-08-27) ────────────
                          „tam pribudne zaškrtnutá odysea, ale nie ako výber… človek ešte
                           vyberie náročnosť." Odysea je odteraz PRÍZNAK viacdňovosti a stojí
                          vedľa náročnosti, nie namiesto nej — dvojdňová túra teda môže byť
                          stredne ťažká a zároveň odysea. Zo zoznamu stupňov preto vypadla
                          úplne, na každej aktivite.
                          ⚠️ `'Odyssey'` v `DIFF_OPTIONS` OSTÁVA: 11 magistrál ho má v datasete
                          zapísané ako náročnosť a obnova konceptu (`restored.diff`) aj
                          dopĺňanie (`finishTrail.diff`) cezeň prechádzajú. Zanikla len
                          možnosť ho VYBRAŤ. */}
                      {DIFF_OPTIONS.filter((d) => d !== 'Odyssey').map((d) => (
                        <button
                          key={d}
                          type="button"
                          className={`atl-diffbtn${diff === d ? ' on' : ''}`}
                          aria-pressed={diff === d}
                          onClick={() => setDiff(diff === d ? '' : d)}
                        >
                          <DiffMark diff={d} />
                          <span>{t(`pack.map.diff.${d}`)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {/* ── PORADIE RIADKOV: NÁROČNOSŤ → RUCH → POVRCH → TAGY (Matej 2026-08-26) ──
                    „= náročnosť ďalší riadok RUCH a ďalší povrch - potom tagy."
                    Ruch stál do teraz VEDĽA povrchu v dvojici (`atl-row2--tight`), a to ho
                    ako jediné pole kroku držalo v rozbaľovači — dvojica sa musela zmestiť
                    na polovicu šírky. Vo vlastnom riadku ho unesú chipy. */}
                {!isPlan && crowdField(4)}

                {!isPlan && isHikeLike && (
                  <div className={`atl-field atl-field--terrain${missClass(4, terrain.size > 0)}`}>
                    <label>{t('pack.addTrip.step.terrain')}</label>
                    {/* Chipy, nie rozbaľovač — viacnásobný výber sa natívnym `<select multiple>`
                        na telefóne ovláda mizerne. Vzor je zhodný s tagmi o kus nižšie, aby
                        sa dve susedné viacnásobné voľby neovládali dvoma rôznymi spôsobmi. */}
                    <div className="atl-chips">
                      {TERRAIN_OPTIONS.map((sf) => (
                        <button
                          key={sf.id}
                          type="button"
                          className={`atl-chip${terrain.has(sf.id) ? ' on' : ''}`}
                          onClick={() => toggleSet(terrain, setTerrain, sf.id)}
                        >
                          <span className="atl-chip-emoji" style={{ fontFamily: FONT_EMOJI }}>{sf.emoji}</span>
                          <span className="atl-chip-label">{t(`pack.map.surfaceLabel.${sf.id}`)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className={`atl-field${missClass(4, tags.size > 0)}`}>
                  <label>{t('pack.addTrip.log.tags')}</label>
                  <div className="atl-chips atl-chips--tags">{TAG_OPTIONS.map(tagBtn)}</div>
                </div>

                {/* ══ DVA RADY CHIPOV — „ČO SME TAM ROBILI" (Matej 2026-08-31) ═══════════
                    Chip hovorí, ČO SME ROBILI (moja spomienka). Značka na mape hovorí, ČO TAM
                    JE (tip pre ostatných, presný bod, krok 2) — iná vrstva, nemieša sa.

                    ⚠️ DRUHÝ RAD JE ZBALENÝ ZÁMERNE. „Idem na Kriváň a v chipe bude pádlovanie?"
                    bola Matejova výhrada proti jednému spoločnému radu; zbalený rad sa sám
                    neponúka, ale „hike nemá ako mať piknik či?" ostáva vyriešené — je na jeden
                    ťuk. Zoznam sa počíta z `TRIP_CATEGORIES`, nepíše sa tu druhýkrát.

                    ⚠️ CHIPY IDÚ DO `acts`, SPOLU S KATEGÓRIOU (§2.3). Jedno pole, jeden
                    mechanizmus — filter aj karta ich čítajú tou istou cestou ako kategóriu. */}
                {(ownChips.length > 0 || moreChipsNoTag.length > 0) && (
                  <div className="atl-field">
                    {ownChips.length > 0 && (
                      <>
                        <label>{t('pack.addTrip.log.chipsOwn')}</label>
                        <div className="atl-chips">{ownChips.map((ch) => chipBtn(ch, false))}</div>
                      </>
                    )}

                    {moreChipsNoTag.length > 0 && (
                      <div className={ownChips.length > 0 ? 'atl-more' : undefined}>
                        <button
                          type="button"
                          className="atl-morebtn"
                          aria-expanded={moreChipsOpen}
                          onClick={() => setMoreChipsOpen((o) => !o)}
                        >
                          <span>{t('pack.addTrip.log.chipsMore')}</span>
                          <span className="atl-morebtn-arw" aria-hidden="true">{moreChipsOpen ? '⌃' : '⌄'}</span>
                        </button>
                        {moreChipsOpen && (
                          <div className="atl-more-body">
                            <div className="atl-chips">{moreChipsNoTag.map((ch) => chipBtn(ch, true))}</div>
                            {/* ── TICHÁ PONUKA MIESTA (§3 zadania, Matej 2026-08-31) ──────────
                                „lenže človek to nie vždy chce a vie priznať, nevie kde na mape
                                 to bolo… keby to mal klikať, neurobí to lebo je náročné nájsť"

                                🔴 APPKA SA NIKDY NEPÝTA „KDE", ABY DOSTALA „ČO". Chip je už
                                zapísaný — táto ponuka nič neblokuje, nemá potvrdenie a slovo
                                „nemusíš" je vidieť bez rozklikávania. Kto ju ignoruje, ide
                                ďalej a nič nestratí.
                                ⚠️ Ukazuje sa LEN pri chipe z DRUHÉHO radu a len pri poslednom
                                zapnutom — pri každom naraz by z tichej ponuky bol zoznam otázok.
                                ⚠️ Tlačidlo vedie do EXISTUJÚCEHO označovania na mape (skupina
                                „tip"), nezakladá druhý spôsob zápisu bodu. Krok 2 sa nemení. */}
                            {chipWhereAsk}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* ⚠️ PRÍBEH SA PÍŠE V KROKU 3, NIE TU (Matej 2026-08-26) — viď jeho blok tam.
                    Krok 4 je odteraz len klikanie: náročnosť · ruch · povrch · značky. */}

                {/* NEBEZPEČENSTVO SA TU UŽ NEVYPĹŇA, LEN ZHŔŇA (Matej 23. 8.).
                    Chipy hazardov zanikli: tá istá informácia žila na dvoch miestach
                    (`trip_votes.hazards` + značky v mape) a prvá úprava jedného ich rozišla.
                    Chip bez polohy je navyše horší údaj — svorke nepovie kde. */}
                <div className="atl-field atl-field--marked">
                  <label>{t('pack.addTrip.step.markedOnRoute')}</label>
                  <PlacedNotes notes={placedNotes} t={t} emptyKey="pack.addTrip.step.noNotesSummary" />
                  {/* Pri dopĺňaní konceptu odkaz nesvieti: krok 2 je zamknutý, lebo väzba
                      značky na výlet sa neukladá (odvodzuje sa zo súradnice) — po čase by
                      zhrnutie ukazovalo cudzie okolie namiesto toho, čo si vtedy zapichol. */}
                  {!finishingDraft && (
                    <button type="button" className="atl-journey-link" onClick={() => setStep(2)}>
                      {t('pack.addTrip.step.backToNotes')}
                    </button>
                  )}
                </div>

              </div>
            )}

            {/* ══ KROK 5 — OSTATNÉ ════════════════════════════════════════════════════ */}
            {step === 5 && !photoCard && (
              <>
                {/* PRÍBEH JE PRVÝ V DOJME (Matej 15. 10. 2026, nad snímkami LIVE: „na 4. je veľa
                    obsahu, na 5. 1/2 menej a na 5. 2/2 najmenej… text dáme do 5. (1/2) ako prvý").
                    Platí pre všetky druhy výletu; ZÁKLAD tým odľahol. Nadpis má celý riadok,
                    „na celú obrazovku" je POD poľom. Bez `--grow`: ten natiahne pole na zvyšok
                    výšky, čo platilo, kým stálo POSLEDNÉ — tu by päta príbehu vliezla do ďalšieho poľa. */}
                <div className="atl-field">
                  <label>{t('pack.addTrip.log.story')}</label>
                  <textarea className="atl-input atl-textarea" rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('pack.addTrip.step.storyPlaceholder')} />
                  <div className="atl-storyfoot">
                    <StoryMeter text={note} />
                    <button type="button" className="atl-expand" onClick={() => setStoryFull(true)}>
                      {t('pack.addTrip.step.expandEditor')}
                    </button>
                  </div>
                </div>
                <div className="atl-field">
                  {/* Nadpis sa pýta, nepomenúva (Matej 2026-08-25: „namiesto svorka na
                      výlete tam musí byť Kto bol s tebou na výlete?"). „Svorka na výlete" je
                      názov údaja; človek v tej chvíli potrebuje otázku, na ktorú odpovie. */}
                  <label>{t('pack.addTrip.step.whoWasWithYou')}</label>
                  <CompanionAvatarsOnly myDogs={myDogs} selected={crew} onChange={changeCrew} />
                  {memorialAsk && crew.some((c) => c.key === memorialAsk.key) && (
                    // Oznam appky = hlas AINUBISA. Meno psa sa neskloňuje — stojí ako podmet.
                    <div style={{ marginTop: 8 }}>
                      <AinubisBubble role="alert">
                        <div>{t('pack.trip.memorial.ask', { name: memorialAsk.name })}</div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button type="button" className="ain-cta" onClick={() => setMemorialAsk(null)}>{t('pack.trip.memorial.yes')}</button>
                          <button
                            type="button"
                            className="ain-cta"
                            style={{ background: 'none', color: AINUBIS.inkDim, border: `1px solid ${AINUBIS.edgeStrong}`, boxShadow: 'none' }}
                            onClick={() => {
                              memorialAskedRef.current.delete(memorialAsk.key);
                              setCrew((prev) => prev.filter((c) => c.key !== memorialAsk.key));
                              setMemorialAsk(null);
                            }}
                          >{t('pack.trip.memorial.back')}</button>
                        </div>
                      </AinubisBubble>
                    </div>
                  )}
                  {noDog && !memorialAsk && (
                    <div className="atl-draftwarn" role="alert" style={{ marginTop: 8 }}>
                      <b>{t('pack.addTrip.step.needDogTitle')}</b>
                      <p>{t('pack.addTrip.step.needDog')}</p>
                    </div>
                  )}
                </div>

                {!isPlan && (
                  <div className="atl-field">
                    <label>{t('pack.addTrip.step.rate')}</label>
                    {/* `onDark` NIE JE natvrdo (2026-08-26): packy si farbu aj priehľadnosť
                        nesú v INLINE štýle, takže bledý skin PC ich z CSS prebiť nevie —
                        prepínač komponentu je jediná cesta. Na tmavom mobile ostáva pôvodný
                        stav. Hranicu drží `useIsPaleChrome()`, ten istý `PALE_PC_MIN`, akým
                        sa riadia všetky CSS bloky skinu. */}
                    <div className="atl-rate">
                      <PawRating value={paws} onChange={setPaws} onDark={!paleChrome} size={paleChrome ? 34 : 30} />
                      <span className={`atl-rate-val${paws > 0 ? ' on' : ''}`}>{paws > 0 ? `${paws}/5` : '—'}</span>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ══ KROK 5 · KARTA 2/2 — FOTKY (15. 10. 2026) ══ */}
            {step === 5 && photoCard && (
              <>
                {!isPlan && (
                  <div className={`atl-field atl-photo-drop${photoDrag ? ' drag' : ''}`} {...photoDropProps}>
                    <label>{t('pack.addTrip.step.photos')} <span className="atl-field-hint">· {photos.length}/{MAX_PHOTOS}</span></label>
                    <button
                      type="button"
                      className="atl-file-btn"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={photos.length >= MAX_PHOTOS}
                    >
                      {APP_NEW ? <SysIcon name="foto" size={22} style={{ display: 'inline-block', verticalAlign: 'middle' }} /> : '📷'} {t('pack.addTrip.step.choosePhotos')}
                    </button>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handlePhotos}
                      disabled={photos.length >= MAX_PHOTOS}
                      className="atl-file-input-hidden"
                    />
                    <p className="atl-field-hint" style={{ marginTop: 4 }}>{t('pack.addTrip.step.photoHint', { n: MAX_PHOTOS })}</p>
                    {photoNote && <p className="atl-field-hint" style={{ marginTop: 4 }}>{photoNote}</p>}
                    {photos.length > 0 && (
                      <>
                        <PhotoSortGrid
                          photos={photos}
                          onMove={movePhoto}
                          onCover={(i) => movePhoto(i, 0)}
                          onRemove={removePhoto}
                          t={t}
                        />
                        {/* ⚠️ POSUVNÍK MUSÍ MAŤ ČO POSÚVAŤ (Matej 2026-08-25, po reálnom zápise:
                            „v závere je úprava zvislej foto posuvník, ale neviem či to fungovalo,
                            zmiatlo ma to — tam by to chcelo viac vysvetliť, otvoriť náhľad").
                            Náhľad s `coverY` DOTERAZ EXISTOVAL, ale stál v KROKU 3 — teda na inej
                            obrazovke než posuvník. Človek ťahal a nič sa pred ním nehýbalo, takže
                            ovládač vyzeral pokazený. Je to ten istý výrez a tie isté hodnoty ako
                            hore, len konečne vedľa ruky, ktorá ho ovláda. */}
                        {/* Výber titulnej nebol NIKDE napísaný — badge „TITULNÁ" ukazuje VÝSLEDOK,
                            nie to, že sa dá zmeniť (Matej: „fotku titulnú som chcel inú"). */}
                        {photos.length > 1 && (
                          <p className="atl-field-hint" style={{ marginTop: 6 }}>{t('pack.addTrip.step.coverPick')}</p>
                        )}
                        <div className="atl-cover-crop">
                          <label>{t('pack.addTrip.step.coverCrop')}</label>
                          <div
                            className="atl-cover-preview"
                            style={{
                              backgroundImage: `linear-gradient(180deg,rgba(0,0,0,0.15),rgba(0,0,0,0.45)), url('${sizedUrl(heroPhoto, 800)}')`,
                              backgroundPosition: `center ${coverY}%`,
                            }}
                          />
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={coverY}
                            onChange={(e) => setCoverY(Number(e.target.value))}
                            className="atl-cover-slider"
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}
              </>
            )}

            {/* ══ KROK 6 — ODCHOD (LEN PLÁN) ═══════════════════════════════════════════
                Matej 2026-08-26: „3. krok by som pridal kedy + doprava na miesto."
                Krok 3 hovorí ČO a KDE, tento KEDY a AKO SA TAM DOSTANEME. Číslo 6 nie je
                preklep — kroky 4 a 5 patria zápisu a plán cez ne neprechádza (STEP_SEQ). */}
            {step === 6 && (
              <>
                {/* ── KEDY: PLÁN MÁ VLASTNÉ POLE (Matej 2026-08-25) ────────────────────
                    „dátum nepamatam si a bol som vonku viac dní... to je hluposť - absurdné
                     skor tam by mala byť možnosť bud pevný dátum alebo len okruhly mesiac
                     a týždeň v ňom alebo len mesiac"
                    Obe pôvodné voľby hovorili o minulosti: deň, na ktorý sa človek CHYSTÁ, nikto
                    nezabudol, a nikde ešte nebol. Neurčitosť plánu je iná — nie „neviem, kedy to
                    bolo", ale „viem to zatiaľ len zhruba". Tri presnosti, jedno pole.
                    ⚠️ Koniec viacdňového putovania sa tu NEPÝTA. Pri „niekedy v septembri" nemá
                    čo znamenať, a pri magistrále to hovorí už sama aktivita (trek cez viac dní);
                    presný koniec sa dopĺňa po prejdení, keď je známy. */}
                <div className={`atl-field${missClass(6, !!date)}`}>
                  <label>{t('pack.addTrip.plan.when')}</label>
                  <div className="atl-toggle-row" role="tablist" aria-label={t('pack.addTrip.plan.when')}>
                    {(['exact', 'week', 'month'] as const).map((pr) => (
                      <button
                        key={pr}
                        type="button"
                        role="tab"
                        aria-selected={planPrecision === pr}
                        className={`atl-toggle-btn${planPrecision === pr ? ' on' : ''}`}
                        onClick={() => setPlanPrecision(pr)}
                      >{t(`pack.addTrip.plan.when.${pr}`)}</button>
                    ))}
                  </div>
                  {planPrecision === 'exact' ? (
                    <input
                      type="date"
                      className="atl-input atl-input--pick"
                      style={{ marginTop: 8 }}
                      value={planDay}
                      min={todayISO}
                      onClick={(e) => openNativePicker(e.currentTarget)}
                      onChange={(e) => setPlanDay(e.target.value)}
                    />
                  ) : (
                    <>
                      <select
                        className="atl-input"
                        style={{ marginTop: 8 }}
                        value={planMonth}
                        onChange={(e) => setPlanMonth(e.target.value)}
                      >
                        <option value="">{t('pack.addTrip.log.selectPlaceholder')}</option>
                        {monthOpts.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                      </select>
                      {planPrecision === 'week' && (
                        <div className="atl-toggle-row" style={{ marginTop: 8 }} role="tablist" aria-label={t('pack.addTrip.plan.whenWeek')}>
                          {[1, 2, 3, 4].map((w) => (
                            <button
                              key={w}
                              type="button"
                              role="tab"
                              aria-selected={planWeek === w}
                              className={`atl-toggle-btn${planWeek === w ? ' on' : ''}`}
                              onClick={() => setPlanWeek(w)}
                            >{t('pack.addTrip.plan.whenWeekN', { n: String(w) })}</button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                  <p className="atl-field-hint" style={{ marginTop: 6 }}>{t('pack.addTrip.plan.whenHint')}</p>
                </div>

                {/* ── DOPRAVA NA MIESTO (Matej 2026-08-26) ──────────────────────────────
                    „ako idem na výlet (autom, vlakom…) a odkiaľ idem, ľudia sa možu
                     vyzdvihnúť po ceste."
                    JEDNA voľba, nie množina (Matejovo rozhodnutie z dvoch ponúknutých
                    tvarov) — kombinácia „vlakom a odtiaľ pešo" patrí do detailov plánu.
                    ⚠️ Druhý klik na tú istú dlaždicu ju ODZNAČÍ. Pole je nepovinné, takže
                    bez toho by sa raz zvolená doprava nedala vziať späť — človek, ktorý si
                    to rozmyslel, by musel plán zahodiť a založiť odznova.
                    ⚠️ Emoji, nie hand-drawn ikonka: je to tá istá výnimka ako pri chipoch
                    aktivít (CLAUDE.md) — kit nemá vlak, autobus ani dodávku, a pol radu
                    v jednom jazyku a pol v druhom je horšie než celý rad v emoji.
                    FONT_EMOJI je povinný, inak Windows vykreslí čiernobiely textový tvar. */}
                <div className={`atl-field${solo ? ' atl-field--off' : ''}`}>
                  <label>{t('pack.addTrip.plan.travel')}</label>
                  <div className="atl-travel">
                    {TRAVEL_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={travelMode === m.id}
                        disabled={solo}
                        className={`atl-travel-btn${travelMode === m.id ? ' on' : ''}`}
                        onClick={() => setTravelMode((v) => (v === m.id ? '' : m.id))}
                      >
                        <b style={{ fontFamily: FONT_EMOJI }}>{m.emoji}</b>
                        <span>{t(`pack.addTrip.plan.travel.${m.id}`)}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* ODKIAĽ = VOĽNÝ TEXT (Matejova voľba 26. 8.). Vedomý dôsledok: appka z toho
                    nikdy nespočíta, komu kto leží po ceste — je to veta pre človeka, ktorý sa
                    rozhoduje, či sa pridá, nie údaj na výpočet. */}
                <div className={`atl-field${solo ? ' atl-field--off' : ''}`}>
                  <label>{t('pack.addTrip.plan.travelFrom')}</label>
                  <input
                    className="atl-input"
                    value={travelFrom}
                    disabled={solo}
                    onChange={(e) => setTravelFrom(e.target.value)}
                    placeholder={t('pack.addTrip.plan.travelFromPlaceholder')}
                  />
                  {/* Jediná veta o tom, prečo je celý krok stmavnutý — stojí pod POSLEDNÝM
                      zašednutým poľom pred vyzdvihnutím, nie pri každom z nich. */}
                  {solo && <p className="atl-field-hint" style={{ marginTop: 6 }}>{t('pack.addTrip.plan.soloNoNeed')}</p>}
                </div>

                {/* ── VYZDVIHNUTIE PO CESTE ────────────────────────────────────────────
                    ⚠️ LEN PRI „HĽADÁM SVORKU". Na súkromnom výlete niet koho vyzdvihnúť —
                    inzerát nikto nevidí a nikto nemôže požiadať o pridanie. Ponúknuť tam
                    miesta v aute znamená vypýtať si sľub, ktorý sa nemá ako naplniť.
                    Preto sa pole neukáže a do draftu nejde (viď jeho stavbu vyššie). */}
                {visibility === 'open' && (
                  <div className="atl-field">
                    <button
                      type="button"
                      className={`atl-check${pickup ? ' on' : ''}`}
                      aria-pressed={pickup}
                      onClick={() => setPickup((v) => !v)}
                    >
                      <b>{pickup ? '✓' : ''}</b>
                      <span>{t('pack.addTrip.plan.pickup')}</span>
                    </button>
                    {pickup && (
                      <div className="atl-seats">
                        <span>{t('pack.addTrip.plan.pickupSeats')}</span>
                        {/* Krokovadlo, nie číselník: na mobile otvára `type="number"` inú
                            klávesnicu a kvôli jednej číslici od 1 do 4 to nestojí za to. */}
                        <button type="button" onClick={() => setPickupSeats((n) => Math.max(1, n - 1))} aria-label="−">−</button>
                        <b>{pickupSeats}</b>
                        <button type="button" onClick={() => setPickupSeats((n) => Math.min(8, n + 1))} aria-label="+">+</button>
                      </div>
                    )}
                    <p className="atl-field-hint" style={{ marginTop: 6 }}>{t('pack.addTrip.plan.pickupHint')}</p>
                  </div>
                )}
              </>
            )}
            {isLastStep && (
              <>
                {showDupWarning && dup && (
                  <div className="atl-dupwarn">
                    <p>{t('pack.addTrip.step.dupWarn', { name: dup.name })}</p>
                    <div className="atl-dupwarn-btns">
                      <button type="button" className="atl-toggle-btn" onClick={() => setShowDupWarning(false)}>{t('pack.addTrip.step.cancel')}</button>
                      <button type="button" className="atl-toggle-btn on" onClick={confirmDuplicate}>{t('pack.addTrip.step.logAnyway')}</button>
                    </div>
                  </div>
                )}
                {/* ── VAROVANIE O KONCEPTE STOJÍ PRED TLAČIDLOM, NIE PO ŇOM (Matej 2026-08-26) ──
                    „tá informácia o koncepte NEMOŽE byť v reveale… ale v 5 kroku nad CTA
                     uložiť výlet tam musí byť červená bublinka."

                    ⚠️ JE TO PRESUN, NIE PRIDANIE. Do teraz to hlásil až REVEAL — teda PO
                    odoslaní, keď s tým už človek nič nespraví. Zmizlo aj z reveale
                    (`level/TripReveal.tsx`), inak by tá istá veta zaznela dvakrát a druhý raz
                    zbytočne.
                    ⚠️ ČERVENÁ JE TU VÝNIMKA. V tomto toku je červená vyhradená nevratným
                    akciám (zahodiť výlet, zmazať značku) — tu ju Matej vypýtal výslovne a
                    dôvod sedí: je to jediné miesto, kde sa dá ešte niečo zachrániť.
                    Vypisuje sa aj vtedy, keď sa `canSubmit` ešte nedosiahlo — chýbajúce polia
                    na SCHVÁLENIE sú iná množina než chýbajúce na ODOSLANIE a človek má vidieť
                    obe naraz, nie postupne. */}
                {!isPlan && missing.toApprove.length > 0 && (
                  <div className="atl-draftwarn" role="status">
                    <b>{t('pack.reveal.draftTitle')}</b>
                    <p>{t('pack.addTrip.step.willBeDraft', { fields: missingTx(missing.toApprove) })}</p>
                  </div>
                )}
                {!isPlan && <TripGradeCard result={gradeResult} photoCount={photos.length} onGo={gradeGo} t={t} />}
              </>
            )}
          </div>

          <div className="atl-log-foot">
            {/* POSLEDNÝ KROK: tlačidlá stoja v PÄTE ako NEXT v ostatných krokoch — obsah
                (upozornenia, známka) roluje v tele nad nimi (15. 10. 2026). */}
            {isLastStep && (
              <>
                <div className="atl-nav">
                  <button type="button" className="atl-toggle-btn" onClick={goPrev}>{t('pack.addTrip.step.back')}</button>
                  <button type="button" className="btn-gold" disabled={!canSubmit || saving} onClick={handleSubmit}>
                    {/* „Zapísať výlet" na výlete, ktorý je zapísaný od minulého týždňa, znie
                        ako založenie druhého — pri dopĺňaní sa preto ukladá, nezapisuje.
                        ⚠️ Počas dopočtu prevýšenia (`resolveAscent`) tlačidlo POVIE, že pracuje,
                        a je vypnuté: bez toho vyzerá tá sekunda ako nefunkčný klik a človek
                        stlačí druhýkrát. */}
                    {saving
                      ? t('pack.mapNotes.add.saving')
                      : t(reroute ? 'pack.trip.edit.save' : finishingDraft ? 'pack.addTrip.log.submitFinish' : isPlan ? 'pack.addTrip.log.submitPlan' : 'pack.addTrip.log.submit')}
                  </button>
                </div>
                {!canSubmit && missing.toSubmit.length > 0 && <p className="atl-log-hint">{t('pack.addTrip.log.missing', { fields: missingTx(missing.toSubmit) })}</p>}
                {!canSubmit && multiDayIssue && (
                  <p className="atl-log-hint">{t('pack.addTrip.step.journeyNeedsEnd')}</p>
                )}
                {/* ⚠️ Ten istý text POD tlačidlom zanikol — hovorí ho červená bublinka NAD ním
                    (Matej 2026-08-26). Dvakrát na jednej obrazovke by druhý raz nikto nečítal. */}
                {submitError && <p className="atl-log-error">{submitError}</p>}
              </>
            )}
            {/* V KROKU 1 NAVIGÁCIU VLASTNÍ LIŠTA (HOTOVO nad mapou) — dve tlačidlá s tým istým
                účinkom na jednej obrazovke je presne ten zmätok, kvôli ktorému kroky vznikli. */}
            {/* KROK 2 MÁ SVOJE POKRAČOVANIE V LIŠTE NAD MAPOU — dva „ďalej" na jednej
                obrazovke (jeden v päte panela, druhý v doku) je otázka, ktorý z nich platí. */}
            {!isLastStep && !drawingStep && !notesInBar && (
              <div className="atl-nav">
                {/* Krok „Čo" má späť šípkou hore — druhé Späť dole bolo navyše (Matej 11. 10. 2026). */}
                {step !== 7 && <button type="button" className="atl-toggle-btn" onClick={goPrev}>{t('pack.addTrip.step.back')}</button>}
                <button type="button" className="btn-gold" onClick={goNext} disabled={nextBlocked}>
                  {t('pack.addTrip.step.next')}
                </button>
              </div>
            )}
            {step === 1 && !drawingStep && nextBlocked && (
              <p className="atl-log-hint">{t(isPlaceTrip ? 'pack.addTrip.step.needPlace' : 'pack.addTrip.step.needRoute')}</p>
            )}
            {/* ⚠️ VYPNUTÉ ĎALEJ MUSÍ POVEDAŤ PREČO (2026-09-02). Krok 1 to hovoril od začiatku,
                sedmička nie — a keďže chip je povinný (`nextBlocked`), človek stál pred sivým
                tlačidlom bez jediného vodidla. Tá istá trieda aj miesto ako pri mape. */}
            {step === 7 && nextBlocked && (
              <p className="atl-log-hint">{t(ownActMissing ? 'pack.addTrip.step.needOwn' : 'pack.addTrip.step.needChip')}</p>
            )}

          </div>
        </>
      )}
    </div>
    </>
  );
}

/**
 * ZHRNUTIE ZNAČIEK ZAPICHNUTÝCH NA TRASU — čítanie, nie editovanie.
 * Emoji aj názov si berie z tých istých zdrojov ako mapa (`MARK_EMOJI`, `pack.mapNotes.kind.*`),
 * takže sa značka v zozname a značka na mape nikdy nerozídu.
 */
function PlacedNotes({ notes, t, emptyKey, onRemove }: {
  notes?: TripNoteRef[];
  t: (k: string, v?: Record<string, string | number>) => string;
  emptyKey: string;
  /**
   * DVA ŤUKY, NIE JEDEN (Matej 2026-08-24: „po kliknutí by sa mal zobraziť krížik
   * a opätovným by sa mali dať vymazať").
   *
   * Chipy stoja tesne nad zlatým CTA, takže jednoťukové mazanie by pri palci na úzkom
   * telefóne zmazalo značku, ktorú človek chcel len prečítať — a zmazanie ide rovno do DB,
   * teda sa nedá vrátiť. Prvý ťuk značku „odistí" (zjaví sa ×), druhý ju zmaže.
   *
   * Bez `onRemove` je zoznam len čítanie — presne tak stojí v zhrnutí kroku 4, kde sa
   * značky nemenia.
   */
  onRemove?: (id: string) => void;
}) {
  const [armed, setArmed] = useState<string | null>(null);
  // Odistenie sa nesmie prežiť zmenu zoznamu: po zmazaní by ostalo viset na indexe,
  // ktorý medzitým patrí inej značke.
  useEffect(() => { setArmed(null); }, [notes]);

  if (!notes || notes.length === 0) {
    return <p className="atl-field-hint">{t(emptyKey)}</p>;
  }
  return (
    <div className="atl-chips">
      {notes.map((n, i) => {
        // Staré rozrobené pridávanie nemá `id` (viď `readTripNotes`) — taký chip sa nedá
        // adresovať, takže ostáva čítaním. Radšej chýbajúce tlačidlo než zmazanie naslepo.
        const can = !!onRemove && !!n.id;
        const key = n.id || `${n.kind}-${i}`;
        const on = armed === key;
        return (
          <span
            key={key}
            className={`atl-chip on${can ? ' atl-chip--del' : ''}${on ? ' armed' : ''}`}
            role={can ? 'button' : undefined}
            tabIndex={can ? 0 : undefined}
            onClick={can ? () => { if (on) onRemove?.(n.id); else setArmed(key); } : undefined}
            onKeyDown={can ? (e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              if (on) onRemove?.(n.id); else setArmed(key);
            } : undefined}
            aria-label={can
              ? `${t(`pack.mapNotes.kind.${n.kind}`)} — ${t(on ? 'pack.addTrip.step.noteRemove' : 'pack.addTrip.step.noteArm')}`
              : undefined}
          >
            {noteStickerSrc(n.kind, (n as { disease?: unknown }).disease)
              ? <img className="atl-chip-sticker" src={noteStickerSrc(n.kind, (n as { disease?: unknown }).disease)!} alt="" draggable={false} />
              : <span className="atl-chip-emoji" style={{ fontFamily: FONT_EMOJI }}>{MARK_EMOJI[n.kind as NoteKind]}</span>}
            <span className="atl-chip-label">{t(`pack.mapNotes.kind.${n.kind}`)}</span>
            {on && <i className="atl-chip-x" aria-hidden="true">×</i>}
          </span>
        );
      })}
    </div>
  );
}

/** CSS krokového sprievodcu. ⚠️ JS template literal — spätný apostrof v komentári zhodí build. */
const STEP_CSS = `
/* ── HORNÝ PANEL S KROKMI JE ODDELENÝ ČIAROU (Matej 2026-08-26) ────────────────────────
   „celkovo treba zvizuálniť ten vrchný panel s krokmi, oddeliť čiarou alebo nejak inak."
   V krokoch 3–5 stál krokovník bez akéhokoľvek predelu tesne nad prvým poľom formulára,
   takže „kde som" a „čo vypĺňam" splývali do jedného zoznamu.
   ⚠️ ČIARA JE T.rule — zlatá, vyblednutá do strán, 2 px (CLAUDE.md). NIE šedý 1px
   hairline a NIE T.hairline ako rám: ten je iba na deliace čiary vnútri karty a ako
   predel medzi dvoma vrstvami obrazovky pôsobí ako nedokončený návrh. */
.atl-steps{display:flex;gap:6px;padding:4px 24px 12px;flex-shrink:0;position:relative;}
/* ⚠️ PODKLAD KROKOVNÍKA ZANIKOL (Matej 2026-08-26, druhé kolo): „nepáči sa mi ani okolie,
   kde je 5 krokov — hore a dole taký divný pás. Daj len dole takú čiaru do stratena."
   Ráno tu pribudlo jemné stmavnutie dosky s odôvodnením „Matej pýtal zvizuálniť, nie
   nakresliť linku". Bola to nadpráca: pás cez celú šírku sa na pieskovci prečítal ako
   PRÚŽOK INÉHO MATERIÁLU nalepený na doske, nie ako predel — a keďže hore aj dole končil
   rovnou hranou, mal dva okraje namiesto jedného.
   Ostáva jediný predel: T.rule — zlatá linka vyblednutá do strán (presne „do stratena"),
   teda bez hrán, o ktoré by sa dalo zakopnúť. */
.atl-steps:not(.atl-steps--onmap){padding:8px 24px 12px;}
.atl-steps:not(.atl-steps--onmap)::after{content:'';position:absolute;left:0;right:0;bottom:0;height:2px;background:${T.rule};}
/* ŠESŤ KROKOV NA ÚZKOM TELEFÓNE (15. 10. 2026, krok ZNÁMKA). SK názvy pri 360 px pretiekli
   o 24 px a pri 390 px sa „O TRASE" zalomilo na dva riadky. Okraj ide na PAGE_AIR mobilu (16)
   a medzera na 4 — názov sa nezalamuje, takže výška krokovníka ostáva na každom kroku rovnaká. */
@media (max-width:479px){
  .atl-steps:not(.atl-steps--onmap){padding-left:16px;padding-right:16px;gap:4px;}
  .atl-steps:not(.atl-steps--onmap) .atl-step span{white-space:nowrap;}
  /* Bočný vzduch si nechá len AKTÍVNY krok — ten jediný má okolo seba rámik. */
  .atl-steps:not(.atl-steps--onmap) .atl-step:not(.on){padding-left:0;padding-right:0;}
}
/* Veta o zámku stojí POD krokovníkom, teda mimo neho — v ňom by si delila riadok
   s piatimi bodkami a rozhodila by ich rovnaké diely. */
.atl-steps-lock{margin:-2px 20px 8px;font-family:${FONT_UI};font-size:10px;line-height:1.45;color:${T.onDarkDim};}
/* BODKY NAD MAPOU (kroky 1–2). Musia zniesť pestrý podklad, tak dostanú vlastný tmavý
   podklad a rám — nad turistickou mapou by holé číslice zanikli rovnako ako kedysi
   fialová pilulka. Popisky sa skryjú: päť názvov krokov sa vedľa krížika na 360 px
   nezmestí a číslo v krúžku aj tak nesie celú informáciu. */
.atl-steps--onmap{width:max-content;gap:5px;border-radius:999px;background:rgba(18,13,7,0.94);backdrop-filter:blur(10px);border:1px solid ${T.onDarkBorder};box-shadow:0 6px 20px rgba(0,0,0,0.55);padding:4px 8px;}
/* ⚠️ flex:0 0 auto, NIE zdedené 1 1 0. V paneli sa päť krokov delí o celú šírku, tu by
   sa tým rozťahovali cez pol obrazovky a medzi číslami by ostali prázdne polia — pilulka
   má obopnúť bodky, nie mapu pod nimi. */
.atl-steps--onmap .atl-step{flex:0 0 auto;padding:0;gap:0;border:0;background:none;}
.atl-steps--onmap .atl-step span{display:none;}
/* Prstenec ide s výplňou čísla — zlatý dosvit okolo lapisového kruhu je druhá farba na
   tom istom prvku. */
.atl-steps--onmap .atl-step.on b{box-shadow:0 0 0 3px ${LAPIS.halo};}
/* ÚNIK — otázka pred zahodením rozrobeného výletu. Tmavý povrch, lebo stojí nad mapou. */
.atl-abort-scrim{position:fixed;inset:0;z-index:1400;background:rgba(0,0,0,0.72);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:24px;}
.atl-abort{width:100%;max-width:380px;padding:24px;border-radius:14px;background:rgba(18,13,7,0.97);border:1px solid ${T.onDarkBorder};box-shadow:0 18px 50px rgba(0,0,0,0.6);}
.atl-abort-face{display:block;width:46px;height:46px;object-fit:contain;margin:0 auto 10px;border-radius:12px;background:rgba(201,154,63,0.14);box-shadow:0 0 0 1.5px rgba(201,154,63,0.55);}
.atl-abort h2{margin:0;font-family:${FONT_TITLE};font-weight:700;text-transform:uppercase;font-size:16px;letter-spacing:0.02em;color:${T.onDark};}
.atl-abort p{margin:10px 0 0;font-family:${FONT_UI};font-size:12px;line-height:1.55;color:${T.onDarkDim};}
.atl-abort-btns{display:flex;gap:8px;margin-top:16px;}
.atl-abort-btns > *{flex:1 1 0;}
/* Zahodenie je červené a je to jediná červená v celom toku — je to jediná nevratná akcia. */
.atl-abort-quit{padding:12px 12px;border-radius:8px;background:rgba(160,42,42,0.18);border:1px solid rgba(214,77,77,0.65);color:#F0A0A0;font-family:${FONT_UI};font-size:12px;font-weight:600;letter-spacing:0.02em;text-transform:uppercase;cursor:pointer;}
.atl-abort-quit:hover{background:rgba(160,42,42,0.34);color:#fff;}
/* ── AINUBISOV DIALÓG (Matej 25. 8. 2026) ──────────────────────────────────────────────
   „daj všetky interakcie v jeho dizajne (tmavomodrá) tento nadpis centruj, CTA tlačítka
    daj tiež v brande a ikonka ainubisa musí byť v krúžku nie štvorci!"
   Farby sú tie isté, aké nesie bublina nad mapou ('AINUBIS_GUIDE_CSS') a tie sú zdvihnuté
   z jeho živého widgetu — jeden hlas má mať jeden povrch, nech sa objaví kdekoľvek.
   Centrovanie je celé, nie len nadpis: tvár už stojí v strede, takže nadpis vľavo pod ňou
   vyzeral ako odlomený. */
.atl-abort--ainubis{background:radial-gradient(120% 90% at 50% -20%,rgba(59,158,255,0.18) 0%,rgba(59,158,255,0) 62%),linear-gradient(180deg,#071019 0%,#03070C 100%);border:1px solid rgba(91,224,240,0.35);box-shadow:0 20px 60px rgba(0,0,0,0.7),0 0 40px rgba(59,158,255,0.16);text-align:center;}
.atl-abort--ainubis h2{color:#E6FAFF;text-shadow:0 0 18px rgba(91,224,240,0.35);}
.atl-abort--ainubis p{color:rgba(207,243,250,0.78);}
/* Kruh, nie štvorec — tá istá silueta, akú má vo widgete aj v bubline nad mapou. */
.atl-abort--ainubis .atl-abort-face{width:64px;height:64px;border-radius:50%;background:radial-gradient(circle at 35% 28%,#12233a 0%,#01050A 74%);box-shadow:0 0 0 1.5px rgba(91,224,240,0.40),0 0 26px rgba(59,158,255,0.34);margin-bottom:12px;}
/* CTA = brandový zlatý gradient ('.btn-gold' lock: #F5C73D→#E69E1A, papyrusový rám, r8).
   NIE pilulka a NIE vlastný gradient. */
.atl-abort-cta{width:100%;padding:12px 12px;border-radius:8px;background:${GOLD_BTN.grad};border:1px solid ${GOLD_BTN.edge};color:#1c160c;font-family:${FONT_TITLE};font-weight:700;font-size:12px;letter-spacing:0.02em;text-transform:uppercase;cursor:pointer;box-shadow:0 6px 18px rgba(230,158,26,0.28);}
.atl-abort-cta:hover{filter:brightness(1.06);}
/* Druhá voľba hovorí AInubisovým hlasom (cyan obrys), aby bolo vidieť, že ju ponúka ON —
   nie je to odmietnutie dialógu, je to rovnocenná odpoveď. */
.atl-abort-ghost{width:100%;padding:12px 12px;border-radius:8px;background:rgba(59,158,255,0.08);border:1px solid rgba(91,224,240,0.35);color:rgba(207,243,250,0.88);font-family:${FONT_UI};font-weight:600;font-size:12px;letter-spacing:0.02em;cursor:pointer;}
.atl-abort-ghost:hover{background:rgba(59,158,255,0.16);color:#E6FAFF;}
/* ── JEDNO TLAČIDLO = JEDEN RIADOK (Matej 2026-08-26) ─────────────────────────────────
   „tento popup zväčši a možnosti daj pod seba nie vedľa (sú dlhé textovo a lámu sa —
    jedno tlačítko jeden riadok!)"

   ⚠️ PLATÍ NA KAŽDEJ ŠÍRKE, nie len pod 420 px. Pôvodné pravidlo vychádzalo z toho, že sa
   dve tlačidlá vedľa seba zmestia, kým je okno široké — lenže odpovede AInubisa sú VETY
   („Doplniť tú istú cestu späť", „Vrátil som sa inak"), takže sa lámali aj na PC, každá
   na iný počet riadkov, a rad z toho vyzeral ako rozbitý.
   Škatuľa je zároveň širšia: v 380 px sa tri vety lámali aj pod sebou. */
.atl-abort--ainubis{max-width:520px;padding:24px 24px;}
.atl-abort--ainubis .atl-abort-btns{flex-direction:column;gap:9px;}
.atl-step{flex:1 1 0;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;border-radius:8px;background:transparent;border:1px solid transparent;color:${T.onDarkDim};cursor:default;}
/* ── ČÍSLA KROKOV: VÄČŠIE, PLNOU FARBOU, BIELE (Matej 2026-08-26) ──────────────────────
   „tieto chipy s číslami si predstavujem o čosi väčšie a skôr plnou farbou a čísla bielou."
   Do teraz mali 20 px a priesvitnú výplň pri 6 % — na papyruse PC z toho ostal svetlý
   krúžok bez obsahu, teda presne to, čo sa má na prvý pohľad prečítať, sa prečítať nedalo.
   Biely inkoust drží vo VŠETKÝCH stavoch (aktívny, hotový, splnený), aby číslo nemenilo
   čitateľnosť podľa toho, kde človek stojí. */
.atl-step b{display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;background:rgba(122,90,42,0.55);border:1px solid ${T.onDarkBorder};color:#FFF;font-family:${FONT_UI};font-weight:600;font-size:12px;line-height:1;}
.atl-step span{font-family:${FONT_UI};font-weight:500;font-size:10px;letter-spacing:0.14em;text-transform:uppercase;text-align:center;line-height:1.2;}
.atl-step.done{cursor:pointer;color:${T.onDark};}
.atl-step.done b{background:#8A5F1E;border-color:#8A5F1E;color:#FFF;}
/* ── AKTÍVNY KROK JE LAPIS, NIE ZLATÝ (Matej 2026-08-28) ───────────────────────────────
   „hore kde sú kroky 1-5 svieti krok na oranžovo - zmen na brand - lapis"
   🚩 MENÍ TO PRAVIDLO Z navGoldSkin.ts, kde je „aktívny krok" vymenovaný pod ZLATOM
   („kde som"). Dôvod, prečo padlo: zlatý gradient #D2A02A→#A96F17 je na papyrusovej doske
   jediná sýta teplá plocha na obrazovke a číta sa ako ORANŽOVÁ výstraha, nie ako poloha —
   a od 28. 8. je celý tok papyrusový, takže zlato na zlate polohu aj tak nepovie.
   Rám pilulky ostáva zlatý: konštrukciu (kde stojí prvok) drží ďalej zlato, mení sa výplň
   toho, čo je práve aktívne.
   ⚠️ Biely inkoust drží vo VŠETKÝCH stavoch — to sa nemení, lapis ho nesie rovnako. */
.atl-step.on{${pickTintCSS(LAPIS.edge, PICK_INK.lapis, 0.14)}}
.atl-step.on b{background:${LAPIS.grad};border-color:${LAPIS.deep};color:#FFF;}
/* ⚠️ ZELENÁ PREBÍJA ZLATÚ, ALE NIE NA AKTUÁLNOM KROKU. Zlatá hovorí „tu si", zelená „toto je
   hotové" — a keď platí oboje, dôležitejšie je, kde človek stojí. Preto '.ok' nie '.on'.
   Je to tá istá zelená, akou svieti splnená značka na trase (GROUP_TINT.comment) a vybratý
   pes v kroku 5 — jeden význam, jedna farba. */
/* ⚠️ ZELENÁ PLATÍ AJ NA KROK, NA KTOROM PRÁVE STOJÍŠ (Matej 25. 8. 2026: „ak v 4 neoznačím
   všetko a potom sa vrátim a označím, bod 4 zostane oranžový a nie zelený"). Pôvodné
   :not(.on) vychádzalo z predpokladu, že sa krok dokončí až tým, že z neho odídeš — lenže
   človek ho dopĺňa a pozerá sa, či to zabralo. Odpoveď „splnené" nesmie čakať na odchod.
   „Tu si" prežije: v paneli to hovorí zlatý rám dlaždice, na mape zlatý prstenec okolo
   čísla (.atl-steps--onmap .atl-step.on b) — obe iné vlastnosti než výplň, takže sa nebijú. */
.atl-step.ok b{background:${PICK};border-color:#1F5C33;color:#FFF;}
/* Nevyplnené pole po NÁVRATE do kroku. Rám aj popisok, nie len rám — samotný červený obrys
   sa na tmavom povrchu prehliadne. */
.atl-miss > label{color:#E08A7A;}
.atl-miss .atl-input,.atl-miss .atl-diffrow,.atl-miss .atl-chips,.atl-miss .atl-photos{border-radius:8px;box-shadow:0 0 0 1px ${T.alertRed};}
.atl-donepill{margin-left:8px;padding:4px 8px;border-radius:999px;background:rgba(${T.tripPurpleRGB},0.22);border:1px solid rgba(179,107,255,0.55);color:#E9D8FF;font-size:10px;font-weight:600;letter-spacing:0.02em;text-transform:uppercase;white-space:nowrap;}
/* ── KROK 2: TRI ROVNOCENNÉ TLAČIDLÁ (Matej 21. 11. 2026) ───────────────────────────────
   Parkovisko · Upozornenie · Tip vedľa seba, každé je akcia (ťuk = označovanie na mape).
   Žiadny stav, farba ani body — tlačidlá sú všetky rovnaké. Výplň a rám sú ako pri ostatných
   voľbách (chip, náročnosť); papyrus a 3D šat dopĺňajú bloky nižšie. */
.atl-nrows{display:flex;flex-direction:column;gap:8px;}
.atl-nrow{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 12px;border-radius:12px;background:rgba(245,240,228,0.04);border:1px solid ${T.onDarkBorder};color:${T.onDark};font-family:${FONT_UI};cursor:pointer;}
.atl-nrow-ic{flex:none;display:flex;align-items:center;justify-content:center;width:32px;height:32px;font-size:24px;font-weight:400;line-height:1;}
.atl-nrow-ic img{display:block;width:32px;height:32px;}
.atl-nrow-txt{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:4px;}
.atl-nrow-name{font-size:14px;font-weight:600;line-height:1.2;}
.atl-nrow-have{display:flex;flex-wrap:wrap;gap:4px;}
.atl-nrow-x{display:inline-flex;align-items:center;gap:4px;min-height:24px;padding:0 8px;border-radius:999px;border:1px solid currentColor;background:none;color:inherit;font:inherit;font-size:12px;font-weight:500;line-height:1;cursor:pointer;}
.atl-nrow-add{flex:none;display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:999px;border:1px solid currentColor;font-size:20px;line-height:1;}
/* ⚠️ FOCUS RING IDE DOVNÚTRA (Matej 2026-08-28) — lišta s overflow ho zvonka orezáva. */
.atl-nrow:focus-visible{outline:2px solid ${LAPIS.edge};outline-offset:-2px;}
.atl-noteask{padding:12px 16px;border-radius:12px;background:rgba(245,240,228,0.04);border:1px solid ${T.onDarkBorder};}
.atl-noteask p{margin:0 0 10px;font-family:${FONT_UI};font-size:14px;line-height:1.45;color:${T.onDark};}
.atl-noteask-btns{display:flex;align-items:center;gap:8px;}
.atl-noteask-btns .atl-noteback{flex:none;padding:4px 0;}
.atl-noteask-btns .trp-dbar-done{flex:1 1 auto;min-width:0;}
.atl-noteask-btns .atl-toggle-btn{flex:1 1 0;}
/* KROK 2 V LIŠTE NAD MAPOU — lišta už rám aj podklad má, druhý dovnútra by vyrobil
   škatuľu v škatuli. Ostáva len rozostup medzi otázkou, zoznamom značiek a pokračovaním. */
.atl-noteask--bar{padding:0;border:0;background:none;display:flex;flex-direction:column;gap:10px;}
.atl-noteask--bar p{margin:0;}
/* ── HLAVIČKA POĽA: POPISOK VĽAVO, ODKAZ VPRAVO ────────────────────────────────────────
   Odkaz „otvoriť na celú obrazovku" patrí k poľu, nie nad formulár — preto stojí v jeho
   riadku a nie vo vlastnom, ktorý by krok natiahol. */
.atl-fieldhead{display:flex;align-items:baseline;justify-content:space-between;gap:10px;}
.atl-label-ex{margin-left:8px;text-transform:none;letter-spacing:0;font-size:12px;font-weight:400;}
.atl-label-ex b{font-weight:600;}
.atl-storyfoot{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-top:8px;}
.atl-storymeter{margin:0;flex:1;min-width:0;font-family:${FONT_UI};font-size:12px;line-height:1.35;}
.atl-storymeter b{font-weight:600;font-variant-numeric:tabular-nums;}
.atl-editor .atl-storymeter{margin-top:8px;flex:none;}
.atl-fieldhead > label{margin:0;}
.atl-expand{flex:0 0 auto;background:none;border:0;padding:0;color:${GOLD};font-family:${FONT_UI};font-size:12px;font-weight:500;text-decoration:underline;text-underline-offset:3px;cursor:pointer;}
.atl-expand:hover{color:#F5C73D;}
/* ── EDITOR PRÍBEHU NA CELÚ OBRAZOVKU (§4.5) ───────────────────────────────────────────
   Papyrusová plocha, do ktorej sa píše — teda úroveň 5 matrice (plochý papyrus), nie
   sklenený panel. Výška je daná oknom, nie obsahom: text má rásť do plochy, ktorá už stojí,
   inak by sa pri písaní hýbalo tlačidlo pod ním. */
/* Celá obrazovka (Matej 31. 10. 2026: „je fajn"): papier cez celé okno, bez závoja a rámu. Okraj = PAGE_AIR
   (dno, nie padding). Spodok zdvíha --dia-kb z useKeyboardLift, takže merač stojí nad klávesnicou.
   Hore + safe-area-inset-top (Matej 31. 10.: v appke hlavička ležala pod hodinami a batériou). */
.atl-editor-scrim{position:fixed;left:0;right:0;top:0;bottom:var(--dia-kb,0px);z-index:1500;background:${T.card};display:flex;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + ${PAGE_AIR.min}px) ${PAGE_AIR.side}px ${PAGE_AIR.min}px;box-sizing:border-box;}
@media (min-width:768px){.atl-editor-scrim{padding-top:calc(env(safe-area-inset-top,0px) + ${PAGE_AIR.md}px);padding-bottom:${PAGE_AIR.md}px;}}
.atl-editor{display:flex;flex-direction:column;gap:12px;width:min(640px,100%);height:100%;min-height:0;}
.atl-editor-head{display:flex;align-items:center;justify-content:flex-start;gap:12px;flex:none;}
.atl-editor-label{flex:1;min-width:0;font-family:${PACK_HEAD.label.fontFamily};font-weight:${PACK_HEAD.label.fontWeight};font-size:${PACK_HEAD.label.fontSize}px;letter-spacing:${PACK_HEAD.label.letterSpacing};text-transform:uppercase;color:${T.cardEdge};}
.atl-editor-title{flex:none;margin:0;font-family:${FONT_TITLE};font-weight:700;font-size:20px;line-height:1.25;letter-spacing:0.02em;color:${T.inkStrong};overflow-wrap:anywhere;}
/* Zavrieť = šípka späť vľavo v bledom kruhu (Matej 27. 9. 2026: „dávajme všade len šípky, nie krížiky"). */
.atl-editor-x{${backCircleCSS('pale')}}
.atl-editor-x:hover{${backHoverCSS('pale')}}
/* 16 px ostáva — iOS pod 16 pri zameraní zoomuje stránku. */
.atl-editor-area{flex:1 1 auto;min-height:0;resize:none;width:100%;box-sizing:border-box;padding:16px 0;border:0;background:transparent;color:${T.inkStrong};font-family:${FONT_UI};font-size:16px;line-height:1.6;}
.atl-editor-area:focus{outline:none;}
.atl-editor-area::placeholder{color:${T.inkWarm};opacity:.7;}
/* HOTOVO = lapis na papieri vždy (editor je bledý na mobile aj PC), tvar CTA r8 z .btn-gold. */
.atl-editor .atl-editor-done.btn-gold{flex:0 0 auto;width:auto;min-width:112px;padding:8px 16px;background:${LAPIS.grad};border-color:${LAPIS.deep};color:${LAPIS.ink};box-shadow:${LAPIS_BTN_SHADOW};}
.atl-editor .atl-editor-done.btn-gold:hover:not(:disabled){background:${LAPIS.gradHover};box-shadow:${LAPIS_BTN_SHADOW};}
/* ── HODNOTENIE JE VÝRAZNEJŠIE (§5.3) ──────────────────────────────────────────────────
   Matej 2026-08-26: „hodnotenie musí byť tiež výraznejšie."
   Päť malých obrysových labiek v rade bez akéhokoľvek rámu vyzeralo ako popisok, nie ako
   pole, ktoré sa vypĺňa. Dostáva vlastnú plochu (úroveň 2 matrice), väčšie labky a číslo
   vedľa — číslo je jediné, čo z hodnotenia človek prečíta na diaľku. */
.atl-rate{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-radius:12px;background:rgba(245,240,228,0.05);border:1px solid ${T.onDarkBorder};}
.atl-rate-val{flex:0 0 auto;font-family:${FONT_UI};font-weight:600;font-size:20px;line-height:1;color:${T.onDarkDim};font-variant-numeric:tabular-nums;}
.atl-rate-val.on{color:#F5C73D;}
/* ── ČERVENÁ BUBLINKA NAD CTA (§5.4) ───────────────────────────────────────────────────
   Plná výplň a plný rám, nie priesvitný tint: stojí nad zlatým tlačidlom a musí sa dať
   prečítať skôr, než sa naň klikne. Inkoust je tmavočervený na svetlom, aby fungovala aj
   na papyruse PC — druhá verzia pre bledý skin tým odpadá. */
.atl-draftwarn{margin-bottom:10px;padding:12px 12px;border-radius:8px;background:rgba(206,75,60,0.14);border:1.5px solid rgba(206,75,60,0.75);}
.atl-draftwarn b{display:block;font-family:${FONT_UI};font-weight:600;font-size:12px;letter-spacing:0.02em;text-transform:uppercase;color:#E9A093;}
.atl-draftwarn p{margin:5px 0 0;font-family:${FONT_UI};font-size:12px;line-height:1.5;color:${T.onDarkDim};}
.atl-nav{display:flex;gap:8px;align-items:stretch;}
.atl-nav .atl-toggle-btn{flex:0 0 34%;}
.atl-nav .btn-gold{flex:1 1 0;}
`;

const RESTORE_CSS = `
.atl-restore{margin:16px 20px;padding:16px 16px;border:1px solid ${T.onDarkBorder};border-radius:12px;background:rgba(245,240,228,0.04);}
.atl-restore-txt{margin:0 0 12px;font-family:${FONT_UI};font-size:14px;line-height:1.5;color:${T.onDark};}
.atl-restore-btns{display:flex;gap:8px;}
.atl-restore-btns .atl-toggle-btn{flex:1 1 0;}
.atl-restore-head{display:flex;align-items:center;gap:16px;margin:0 0 12px;}
.atl-restore-ico{flex:none;width:56px;height:56px;background:${T.cardEdge};-webkit-mask:url(${ICON('map-paper')}) center/contain no-repeat;mask:url(${ICON('map-paper')}) center/contain no-repeat;transform:rotate(-8deg);}
.atl-restore-body{min-width:0;display:flex;flex-direction:column;gap:4px;}
.atl-restore-eyebrow{font-family:${PACK_HEAD.section.fontFamily};font-weight:${PACK_HEAD.section.fontWeight};font-size:${PACK_HEAD.section.fontSize}px;letter-spacing:${PACK_HEAD.section.letterSpacing};text-transform:uppercase;color:${T.cardEdge};}
.atl-restore-name{font-family:${FONT_TITLE};font-weight:700;font-size:20px;line-height:1.25;letter-spacing:0.02em;color:${T.onDark};overflow-wrap:anywhere;} /* písmo: meno */
.atl-restore-meta{display:flex;flex-wrap:wrap;gap:4px 12px;font-family:${FONT_UI};font-size:12px;color:${T.onDarkDim};}
.atl-restore-meta i{font-style:normal;}
.atl-restore-meta i+i::before{content:'·';margin-right:12px;opacity:.6;}
.atl-restore-btns .atl-toggle-btn.on{background:${LAPIS.grad};border-color:${LAPIS.deep};color:${LAPIS.ink};box-shadow:${LAPIS_BTN_SHADOW};}
`;

const ROUTE_HERO_CSS = `
/* Výrez trasy namiesto zástupnej fotky. Papyrus sem NEPATRÍ — formulár je tmavý povrch
   Portalu, takže podklad je ten istý sklenený tón ako zvyšok panela. */
.atl-photo--route{position:relative;display:block;background:linear-gradient(160deg,#1b1409,#0d0a06);border:1px solid ${T.onDarkBorder};}
.atl-photo--route svg{position:absolute;inset:0;width:100%;height:100%;}
/* Popisok dole, nie hore: trasa začína v ľavom hornom rohu výrezu, takže tam,
   kde badge sedí pri fotke, prekrýva prvý bod. */
.atl-photo--route .atl-photo-badge{top:auto;bottom:10px;}
.atl-photo--route polyline{fill:none;stroke:#F5C73D;stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke;filter:drop-shadow(0 0 6px rgba(245,199,61,0.45));}
/* Najmenší zápis: čiarkovane aj tu — rámik nesmie tvrdiť trasu, ktorú appka nepozná. */
.atl-photo--route.is-minimal polyline{stroke-dasharray:2 9;}
`;

const COMPANION_CSS = `
.atl-companions .comm-comp-selected{gap:8px;}
/* Jeden pes: avatar a pole na človeka v JEDNOM riadku (24. 9. 2026). */
.atl-companions .atl-solo-row{display:flex;align-items:center;gap:8px;}
/* Návrhy členov pod poľom (15. 10. 2026) — RIADOK v zozname, voľba je akcia ⇒ lapisový tint pri hoveri. */
.atl-msug{list-style:none;margin:8px 0 0;padding:4px;display:flex;flex-direction:column;gap:4px;border:1px solid ${T.onDarkBorder};border-radius:12px;background:rgba(6,5,3,0.6);}
.atl-msug button{display:flex;align-items:center;gap:8px;width:100%;padding:4px 8px;border:0;border-radius:8px;background:none;color:${T.onDark};font-family:${FONT_UI};font-size:14px;text-align:left;cursor:pointer;}
.atl-msug button:hover,.atl-msug button:focus-visible{background:rgba(22,48,122,0.16);outline:0;}
.atl-msug-av{width:28px;height:28px;border-radius:50%;flex-shrink:0;background-size:cover;background-position:center;background-color:rgba(245,240,228,0.1);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;}
.atl-msug-txt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.atl-msug-txt b{font-weight:600;}
.atl-msug-num{font-size:12px;opacity:.7;}
.atl-companions .atl-solo-row .comm-comp-searchwrap{flex:1;min-width:0;}
.atl-companions .comm-comp-chip{padding:4px;gap:4px;position:relative;}
.atl-companions .comm-comp-chip b{
  position:absolute;left:50%;bottom:calc(100% + 8px);transform:translateX(-50%);
  white-space:nowrap;background:rgba(6,5,3,0.95);border:1px solid ${T.onDarkBorder};
  padding:4px 8px;border-radius:8px;font-family:${FONT_UI};font-size:12px;font-weight:500;
  color:${T.onDark};opacity:0;pointer-events:none;transition:opacity .15s ease;z-index:6;
}
.atl-companions .comm-comp-chip:hover b{opacity:1;}
.atl-companions .comm-comp-pack{gap:8px;}
.atl-companions .comm-comp-dog{padding:4px;gap:0;position:relative;}
/* ⚠️ TOOLTIP JE MENO, NIE AVATAR (opravené 2026-08-26). Selektor span:not(.plus) bral
   z toku AJ .comm-comp-dog-av, lebo aj ten je <span>. Kým bola pilulka nevybraná, držal
   jej šírku aspoň plusko; odkedy je vlastný pes predvyplnený (§5.1 zadania), plusko tam nie je
   a celá pilulka spadla na 8×8 px — teda na bod, v ktorom sa fotka psa vôbec nezobrazí.
   Vyzeralo to ako chyba dát („pes bez fotky"), pritom fotka bola načítaná a mala 28 px. */
.atl-companions .comm-comp-dog span:not(.plus):not(.comm-comp-dog-av){
  position:absolute;left:50%;bottom:calc(100% + 8px);transform:translateX(-50%);
  white-space:nowrap;background:rgba(6,5,3,0.95);border:1px solid ${T.onDarkBorder};
  padding:4px 8px;border-radius:8px;font-family:${FONT_UI};font-size:12px;font-weight:500;
  color:${T.onDark};opacity:0;pointer-events:none;transition:opacity .15s ease;z-index:6;
}
.atl-companions .comm-comp-dog:hover span:not(.plus):not(.comm-comp-dog-av),
.atl-companions .comm-comp-dog:focus span:not(.plus):not(.comm-comp-dog-av){opacity:1;}
.atl-companions .comm-comp-dog .plus{
  position:absolute;right:-3px;bottom:-3px;margin:0;background:${GOLD};color:${T.ink};
  width:14px;height:14px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  font-size:12px;line-height:1;
}
/* ČLOVEK Z TVOJHO PSA (P2, 5. 10. 2026) nesie MENO v pilulke, nie v tooltipe. Psa poznáš
   po fotke; človeka bez fotky by tu zastupovalo len písmeno a na telefóne hover nie je. */
.atl-companions .comm-comp-dog.comm-comp-human{padding:4px 12px 4px 4px;gap:8px;}
.atl-companions .comm-comp-dog.comm-comp-human span:not(.plus):not(.comm-comp-dog-av){
  position:static;transform:none;background:none;border:0;padding:0;opacity:1;pointer-events:auto;
}
.atl-companions .comm-comp-dog.comm-comp-human .plus{position:static;width:auto;height:auto;background:none;color:${GOLD};font-size:14px;}
`;

// CTA (§14 LOCKED): .btn-gold — lokálna kópia (rovnaký vzor ako AddTripPlan.tsx, NotFound.tsx,
// DogShare.tsx, About.tsx — „canonical, scoped locally"). Gradient/border/shadow 1:1 zo
// SpiralLanding.css, tmavý povrch varianta.
const LOG_CSS = `
.atl-log{display:flex;flex-direction:column;height:100%;min-height:0;flex:1 1 auto;}
/* AINUBIS NAD RÁMOM (krok ZNÁMKA, 15. 10. 2026). Sprievodca je inde pripnutý k oknu
   (.ang-wrap fixed) — tu stojí v toku hostiteľa, tak ako v ľavom stĺpci krokov 1–2
   (.trp-dock--pc .ang-wrap). Šírku drží stĺpec, nie bublina. */
.atl-guide{flex:0 0 auto;}
.atl-guide .ang-wrap{position:static;left:auto;right:auto;top:auto;padding:0;background:none;z-index:auto;pointer-events:auto;}
.atl-guide .ang-bar{max-width:none;}
@media (max-width:${PALE_PC_MIN - 1}px){
  .atl-guide{padding:12px 16px 0;}
}
.atl-log-head{display:flex;align-items:center;gap:10px;padding:12px 24px 8px;flex-shrink:0;}
.atl-log-back{display:inline-flex;align-items:center;justify-content:center;background:rgba(245,240,228,0.06);border:1px solid ${T.onDarkBorder};color:${T.onDark};width:30px;height:30px;border-radius:50%;cursor:pointer;font-size:16px;line-height:1;}
.atl-log-back:hover{border-color:${GOLD};color:${GOLD};}
.atl-log-title{font-family:${FONT_TITLE};font-weight:700;font-size:14px;letter-spacing:0.02em;text-transform:uppercase;color:${T.onDark};}
/* Titulná obrazovka pridávania — návrat v strede, pod ním nadpis a jedna veta. */
.atl-log-head--plain{justify-content:center;padding:16px 24px 8px;}
/* ⚠️ SEDEM DLAŽDÍC SA MUSÍ ZMESTIŤ NA TELEFÓN (Matej 2026-08-23: „výber aktivity sa nezmestí
   na viewport mobilu"). Je to prvá obrazovka pridávania a zoznam, z ktorého sa vyberá — keď
   spodné dve položky ležia pod hranou, vyzerá to, že aktivít je päť. Preto je tu rytmus
   utiahnutý (výplne, medzery, nadpis) a veta pod nadpisom je DVOJRIADKOVÁ; keď ju budeš
   predlžovať, premeraj to znova pri innerHeight ~700. */
.atl-log-head--intro{flex-direction:column;align-items:center;gap:18px;padding:32px 24px 16px;text-align:center;}
/* Matej 2026-08-27: „vyzerá to prázdne… centruj nadpis, zväčši nadpis Pick an activity."
   Je to titulná strana celého pridávania a od zúženia sedmičky aktivít na ŠTYRI kategórie
   je pod ňou o tri dlaždice menej — nadpis teda nekonkuruje zoznamu, ale drží prázdnu
   plochu. Centrovanie nesie .atl-log-head--intro vyššie (flex column + text-align). */
/* ── ZLATÁ ČIARKA POD NADPISOM (Matej 2026-08-28: „pri vyber aktivitu pridaj pod nadpis
      tú čiarku čo si teraz pridal v ADD") ───────────────────────────────────────────────
   Ten istý prvok, aký nesú dlaždice vstupného popupu — deliaca linka T.rule z locku bledého
   bloku. Drží dve obrazovky za sebou v jednom jazyku: názov je hlavička, nie prvý riadok
   odseku. Odkedy pod ňou nestojí veta, je to jediné, čo nadpis oddeľuje od zoznamu.
   ⚠️ Kreslí sa na ::after, teda nezaberá vlastný riadok — výškový rozpočet obrazovky
   (dlaždice sa musia zmestiť bez skrolu) sa nemení. */
.atl-log-title--big{font-size:24px;letter-spacing:0.02em;line-height:1.2;position:relative;padding-bottom:12px;}
.atl-log-title--big::after{content:'';position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:52px;height:2px;border-radius:2px;background:${T.rule};}
/* JEDEN STĹPEC NA MOBILE (Matej 2026-08-23: „políčka na mobile zväčši tak aby boli cez celý
   displej"). Dlaždica sa tým narovná do riadku — emoji vľavo, názov vedľa — takže výška
   obrazovky vystačí aj na sedem položiek. Nad 560 px ostávajú dva stĺpce. */
/* Zoznam je JEDINÉ, čo sa smie posúvať — nadpis a návrat ostávajú na mieste aj na
   najnižších displejoch, kde sa sedem položiek naozaj nezmestí. */
/* Centrovanie namiesto zarovnania na vrch (Matej 2026-08-24: „obsah centrovať — dnes sedí pri vrchnom
   okraji a pod ním ostáva prázdno").
   ⚠️ MUSÍ TO BYŤ "safe center", NIE holé "center". Holé center v skrolovacom kontajneri
   pretlačí prvú dlaždicu NAD začiatok skrolu, keď sa obsah nezmestí — a tam sa už nedá
   doskrolovať. Na nízkom telefóne na šírku by tak zmizla turistika, teda prvá voľba.
   Slovo safe prepne späť na start presne v tej chvíli, keď by k tomu došlo. */
/* ROZŤAHOVANIE, NIE CENTROVANIE (Matej 2026-08-27). Štyri jednoriadkové dlaždice nechávali
   v 700 px stĺpci ~120 px hore aj dole; 1fr riadky si voľnú výšku rozdelia rovným dielom,
   takže blok je plný bez toho, aby sa čokoľvek dopĺňalo len na výplň. min-content v spodnej
   hranici drží mobil — tam voľná výška nie je a riadok nesmie klesnúť pod obsah. */
.atl-tiles{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:grid;grid-template-columns:1fr;grid-auto-rows:minmax(min-content,1fr);align-content:stretch;gap:12px;padding:2px 20px calc(14px + env(safe-area-inset-bottom,0px));}
.atl-tiles.has-open{grid-auto-rows:min-content;align-content:safe center;}
/* Emoji vľavo cez oba riadky, vpravo názov NAD vetou. Bol to flex rad, v ktorom sa veta
   zalamovala pod emoji (flex:1 1 100%) — s vetou na KAŽDEJ dlaždici by tak sedem položiek
   začínalo siedmimi rôznymi odsadeniami. */
/* JEDEN RIADOK, JEDNO SLOVO (Matej 2026-08-26). Mriežka dvoch riadkov tu stála kvôli vete
   pod názvom; tá je odteraz v rozbaľovači, takže z dlaždice ostal rad: emoji · názov · šípka.
   Flex namiesto grid-u zámerne — pri jednom riadku je grid-row:1/3 na emoji aj šípke len
   opis toho, čo align-items:center spraví samo. */
/* ⚠️ VÄČŠIE OD 27. 8. (Matej: „urob tie tlačítka väčšie"). Vojde sa to preto, že tu už
   nestojí sedem aktivít, ale ŠTYRI kategórie — pri sedmičke bol jednoriadkový tvar jediný
   spôsob, ako sa zmestiť bez skrolovania, a to bol celý dôvod, prečo veta z dlaždice
   odišla do rozbaľovača. Zoznam ostáva skrolovateľný, takže pribudnutie piatej to nezhodí. */
.atl-tile{display:flex;align-items:center;gap:16px;padding:16px 24px;border-radius:${PLATE_TILE_R}px;background:rgba(245,240,228,0.04);border:1px solid ${T.onDarkBorder};cursor:pointer;text-align:left;transition:border-color .15s ease,background .15s ease;}
.atl-tile:hover{border-color:${GOLD};background:rgba(201,154,63,0.10);}
.atl-tile-emoji{flex:0 0 auto;font-size:24px;line-height:1;}
/* Názov je JEDNO SLOVO a nesie identitu voľby ⇒ Cinzel, nie Space Grotesk (brand: nadpisy
   a názvy sú Cinzel). Ako veta pod ním by to bolo zlé, ako štítok je to správne. */
.atl-tile-label{min-width:0;font-family:${FONT_TITLE};font-weight:700;font-size:16px;letter-spacing:0.02em;text-transform:uppercase;color:${T.onDark};}
/* ── KROK 0b: PLÁNUJEM / PREŠLI SME TO ────────────────────────────────────────────────────
   Rozbaľovač je SÚČASŤ dlaždice, nie samostatný blok pod zoznamom: keby stál mimo, pri
   siedmich položkách by človek nevidel, ku ktorej sa voľba vzťahuje. Otvorená dlaždica preto
   stráca spodný rádius a rozbaľovač ho preberá — spolu tvoria jeden predmet. */
.atl-tile-wrap{display:flex;flex-direction:column;min-width:0;min-height:0;}
.atl-tiles:not(.has-open) .atl-tile{flex:1 1 auto;}
/* Dvojriadkový text vedľa emoji — názov nesie Cinzel, veta ide bežným písmom a nededí
   uppercase ani letter-spacing z nadpisu. */
.atl-tile-txt{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:5px;}
.atl-tile-note{font-family:${FONT_UI};font-weight:400;font-size:12px;line-height:1.4;letter-spacing:0;text-transform:none;color:${T.onDarkDim};}
.atl-tile-caret{flex:0 0 auto;font-family:${FONT_UI};font-size:16px;line-height:1;color:${T.onDarkDim};}
.atl-tile-tags{display:flex;flex-wrap:nowrap;gap:4px;margin-top:4px;min-width:0;}
.atl-tile-tag{font-family:${FONT_UI};font-weight:500;font-size:10px;line-height:1;letter-spacing:0.02em;text-transform:none;padding:4px 8px;border-radius:999px;border:1px solid ${T.border};background:rgba(201,154,63,0.10);color:${GOLD};white-space:nowrap;}
.atl-tile-sketch{flex:0 0 auto;display:flex;}
.atl-own{grid-column:1/-1;display:flex;flex-direction:column;gap:4px;}
.atl-chip--own{border-style:dashed;}
/* ── OTVORENÁ DLAŽDICA = JEDEN TMAVÝ BLOK (Matej 2026-08-27) ─────────────────────────────
   „treba skúsiť iné otváranie — blok stmavne a priamo v tom istom bloku budú 2 možnosti."
   Predtým to boli DVA prvky pod sebou (svetlá dlaždica + prilepený pásik s vlastným rámom),
   spojené len tým, že sa medzi nimi zrušil okraj — a práve ten šev bolo vidno.
   ⚠️ POVRCH JE LAPIS, NIE ČIERNA (Matej 2026-08-27: „tmavú zmeň na lapis nech držíme brand").
   Sadá to presne do pravidla lapisu z navGoldSkin.ts — ZLATO = konštrukcia a poloha,
   LAPIS = moja voľba a moja akcia, menovite „vybraná dlaždica". Neutrálna čierna hovorila
   len „toto je iné"; lapis povie „toto som vybral ja", a so zlatým písmom drží pôvodnú
   egyptskú dvojicu. NIE je to T.brandBlue — tou appka značí body NA MAPE.
   ⚠️ Rám a polomer ostávajú zhodné so zatvorenými — musia vyzerať ako súrodenci, inak sa
   pri otvorení „prepne" celý zoznam. Mení sa výplň a inkoust, nič iné.
   ⚠️ Predpona .atl-tile-wrap.is-open nie je ozdoba: bledý PC prepis (PALE_LOG_CSS) stojí
   v DOM POSLEDNÝ, takže pri rovnakej špecificite vyhrá on a dlaždica by ostala papyrusová. */
.atl-tile-wrap.is-open{background:${LAPIS.grad};border:1px solid ${LAPIS.edge};border-radius:${PLATE_TILE_R}px;overflow:hidden;box-shadow:${LAPIS_BTN_SHADOW};}
.atl-tile-wrap.is-open .atl-tile{background:transparent;border-color:transparent;border-radius:0;box-shadow:none;}
.atl-tile-wrap.is-open .atl-tile-label{color:${LAPIS.ink};}
.atl-tile-wrap.is-open .atl-tile-note,.atl-tile-wrap.is-open .atl-tile-caret{color:rgba(239,215,154,0.72);}
.atl-mode{border:0;background:transparent;padding:0 16px 16px;}
/* VETA, NIE EYEBROW. Kým tu stálo „Zapisuješ, alebo plánuješ?", bol to štítok — rozhádzané
   veľké písmená s veľkým prestrkom sa čítajú po slovách. Teraz nesie riadok skutočnú vetu
   o aktivite, tak je sadzaná ako veta. */
.atl-mode-btns{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start;}
/* Stĺpec = tlačidlo + vysvetlivka POD ním, obe na tú istú šírku. */
.atl-mode-col{display:flex;flex-direction:column;gap:7px;min-width:0;}
/* Rad tlačidiel berie celú šírku rovnakými dielmi (feedback_rad_prvkov_plna_sirka_kontajnera). */
/* Tlačidlá stoja NA lapise, tak nesú zlatý inkoust — plná svetlá výplň by z nich urobila
   dve hlavné CTA vnútri prvku, ktorý sám je len vybraná dlaždica. */
.atl-mode-btn{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;min-height:46px;padding:12px 12px;border-radius:8px;background:rgba(239,215,154,0.10);border:1.5px solid rgba(239,215,154,0.32);color:${LAPIS.ink};cursor:pointer;transition:border-color .15s ease,background .15s ease;}
.atl-mode-btn b{font-family:${FONT_TITLE};font-weight:700;font-size:14px;letter-spacing:0.02em;text-transform:uppercase;line-height:1.15;}
/* Vysvetlivka nie je tlačidlo — nemá rám ani plochu, len tichý text na šírku stĺpca. */
.atl-mode-cap{font-family:${FONT_UI};font-weight:400;font-size:10px;line-height:1.35;text-align:center;color:rgba(239,215,154,0.68);}
/* Popisok v zátvorke na druhom riadku — je to spresnenie, nie druhá voľba, tak nesmie mať
   rovnakú váhu ako label. Strop 600 platí aj tu: Space Grotesk nad 600 je fake bold. */
.atl-mode-btn:hover,.atl-mode-btn:focus-visible{border-color:${LAPIS.ink};background:rgba(239,215,154,0.20);outline:none;}
.atl-mode-emoji{font-family:${FONT_EMOJI};font-size:16px;line-height:1;}
@media (max-width:359px){
  .atl-mode-btns{grid-template-columns:1fr;}
}
/* ══ VÝBER AKTIVITY NA TELEFÓNE = TLAČIDLÁ, NIE PÁSY (Matej 2026-08-28) ══════════════════
   „výber aktivity je moc ťažkopádny a roztiahnutý veľký, skonsoliduj to nech to vyzerá ako
    tlačidlá — viac vzduchu po bokoch aj celkovo po krajoch… väčšie rozostupy"

   ⚠️ RUŠÍ TO ROZŤAHOVANIE Z 27. 8. („opticky musí byť ten blok plný" — riadky 1fr si delili
   voľnú výšku). Ten lock riešil PC panel vysoký ~700 px so štyrmi nízkymi dlaždicami; odkedy
   je formulár na telefóne CELÁ OBRAZOVKA, tá istá deklarácia nafúkne každú dlaždicu na ~150 px
   a zo zoznamu je stĺpec plôch bez tvaru. Prázdno sa preto rieši VZDUCHOM MEDZI tlačidlami
   a okolo nich, nie ich naťahovaním — dlaždica ostáva veľká akurát na to, čo v nej je.
   PC vetva sa NEMENÍ, tam lock platí ďalej.
   ⚠️ Hranica je PALE_PC_MIN — to isté číslo, na ktorom .trp-addhost prechádza z plávajúceho
   panela na celú obrazovku. Vlastné číslo by vyrobilo pásmo šírok, kde je formulár už
   celoobrazovkový, ale zoznam sa ešte správa ako v paneli. */
@media (max-width:${PALE_PC_MIN - 1}px){
  /* ⚠️ ROVNAKO VYSOKÉ, ALE NIE ROZŤAHOVANÉ. Holé min-content dá každej dlaždici inú výšku
     (CHILL má popis na dva riadky) a štyri rôzne vysoké obdĺžniky sa nečítajú ako rad
     tlačidiel. Strop 96 px ich zrovná; keby v niektorom jazyku popis narástol, minmax()
     strop IGNORUJE (max menší než min sa zahadzuje), takže sa nikdy nič neoreže — a
     rozdiel oproti 1fr je práve to, že rásť do prázdna už nemôžu.
     Voľná výška teda ide do ROZOSTUPOV a okrajov, presne ako si Matej vypýtal. */
  .atl-tiles{grid-auto-rows:minmax(min-content,96px);align-content:safe center;gap:18px;padding:2px 22px calc(18px + env(safe-area-inset-bottom,0px));}
  .atl-tile{gap:14px;padding:16px 16px;}
  .atl-tile-emoji{font-size:24px;}
  .atl-tile-label{font-size:16px;}
  .atl-tile-note{font-size:12px;}
  .atl-log-head--intro{padding-left:24px;padding-right:24px;}

  /* ── NADPIS PATRÍ K DLAŽDICIAM, NIE K HORNEJ HRANE (Matej 2026-08-28) ──────────────────
     „ten nadpis posuň nižšie — patrí to k tým 4 blokom"
     Nadpis stál hore a zoznam sa centroval vo zvyšku obrazovky, takže medzi nimi zívalo
     ~85 px a nadpis pôsobil ako hlavička stránky, nie ako uvedenie zoznamu. Posunúť ho
     samotný nižšie by nepomohlo: každý pixel, o ktorý klesne, uberie zoznamu polovicu
     jeho hornej medzery, takže diera sa zmenšuje o polovicu toho, čo sa nadpis vzdiali
     od šípky. Preto sa nadpis a zoznam centrujú AKO JEDEN CELOK a medzi nimi ostáva len
     výplň hlavičky.
     ⚠️ Šípka ide MIMO TOKU (a hore ostáva rezerva jej výšky), inak by ju centrovanie
     stiahlo dole s celou dvojicou — a návrat by medzi ADD a výberom aktivity poskočil
     o 70 px, teda presne to, čomu sa presunom šípky do stredu predchádzalo.
     ⚠️ flex:0 1 auto na zozname (namiesto 1 1 auto): zoznam sa smie ZMRAŠTIŤ a rolovať
     na nízkom displeji, ale nesmie sa naťahovať — inak vyplní zvyšok a centrovať nie je čo.
     Slovo safe drží vrch dosiahnuteľný, keď sa dvojica nezmestí.
     ⛔ CENTROVANIE ZRUŠENÉ 3. 10. 2026 (hárok rozhodnutí, bod 4A — Matej „ok"): nad nadpisom
     ostávalo ~240 px prázdna. Nadpis a zoznam stoja HORE pod šípkou (48 + 32 px), voľno je
     dole pod palcom. Šípka ostáva mimo toku v strede hore (zadanie 23. 8.). */
  .atl-log--intro{position:relative;justify-content:flex-start;padding-top:48px;}
  .atl-log--intro .atl-log-head--intro{padding-top:32px;gap:0;}
  .atl-log--intro .atl-log-back{position:absolute;top:14px;left:50%;transform:translateX(-50%);}
  .atl-log--intro .atl-tiles{flex:0 1 auto;}
}
/* ⚠️ DVOJSTĹPCOVÁ MRIEŽKA ZANIKLA (Matej 2026-08-26: „musíme aktivity dať do jedného riadku,
   pretože v dropdowne je výber a ten je stlačený ak je blok s aktivitou na polovičnej
   veľkosti"). Rozbaľovač je súčasťou dlaždice, takže v dvoch stĺpcoch dostal polovičnú šírku
   a dve tlačidlá v ňom sa lámali. Jeden stĺpec je preto podmienka toho, aby rozbaľovač vôbec
   mohol niesť vetu a dve tlačidlá vedľa seba — nie estetická voľba.
   Miesto, ktoré tým dlaždice stratili na šírku, získali späť na výšku: bez vety je riadok
   nízky, takže sedem aktivít sa aj tak zmestí bez skrolovania. */
/* PEVNÝ VIEWPORT (Matej 23. 8.: „na mobile musí byť pevný viewport, nie pohyblivý mimo").
   Vodorovne sa neskroluje nikdy — čo pretečie, je chyba prvku, nie dôvod na posúvanie
   stránky. Vlastnosť overscroll-behavior drží ťah prsta vnútri formulára, aby sa pod ním nehýbala
   mapa ani celý dokument. */
.atl-log-body{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:4px 24px 16px;display:flex;flex-direction:column;gap:11px;}
/* ── KROK SA MÁ ZMESTIŤ, NIE SKROLOVAŤ (Matej 2026-08-26) ──────────────────────────────
   „niektoré kroky vo flow sa musia scrolovať… skúsme to spraviť tak, aby sa nemuselo."
   Krok 4 potreboval 544 px do 450 px vysokého tela. Šesť polí nad sebou, z toho päť má
   pevnú výšku danú obsahom (tri voľby, chipy) — pružné je jediné: pole na príbeh.
   Dostáva preto zvyšok miesta namiesto pevných troch riadkov: na vysokom okne je z neho
   veľká písacia plocha, na nízkom sa stiahne na dva riadky a krok sa zmestí celý.
   ⚠️ Zvyšné úspory sú v geometrii (rozostup 14→11, popisky, hlavička, krokovník) — samotné
   pružné pole by pri veľmi nízkom okne kleslo pod čitateľnú výšku a min-height by potom
   skrol vrátil. overflow-y:auto vyššie ostáva ako poistka, nie ako spôsob použitia.
   ⚠️ resize sa vypína ZÁMERNE: ručne nastavená výška je inline štýl, ktorý pružnosť
   prebije, a pole by sa po prvom potiahnutí prestalo prispôsobovať. Kto chce veľkú plochu,
   má nad poľom „otvoriť na celú obrazovku" — to je tá istá hodnota, len bez okienka. */
.atl-field--grow{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;}
/* ⚠️ DNO 120 px, nie 58 (2026-08-26): rastúce pole je v celom súbore JEDINÉ — príbeh
   výletu v kroku 3 — a 58 px je výška, pri ktorej vidno riadok a pol. Rastie do zvyšku
   stĺpca; toto číslo platí len vtedy, keď stĺpec žiadny zvyšok nemá (nízke okno). */
.atl-field--grow .atl-textarea{flex:1 1 auto;min-height:120px;resize:none;}
.atl-photo{flex:0 0 auto;position:relative;width:100%;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:linear-gradient(135deg,#1c2b1a,#0e1a0d);background-size:cover;background-position:center;display:flex;align-items:center;justify-content:center;border:1px solid ${T.onDarkBorder};}
.atl-photo-badge{font-family:${FONT_UI};font-weight:600;font-size:12px;letter-spacing:0.22em;text-transform:uppercase;color:#F5C73D;background:rgba(0,0,0,0.45);padding:8px 16px;border-radius:8px;border:1px solid rgba(201,154,63,0.5);}
.atl-field label{display:block;font-family:${FONT_UI};font-weight:500;font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:${T.onDarkDim};margin-bottom:4px;}
.atl-field-hint{font-weight:400;text-transform:none;letter-spacing:0;opacity:.72;font-size:10px;font-family:${FONT_UI};color:${T.onDarkDim};}
/* ⚠️ 16 px JE MINIMUM, NIE VKUS (feedback_dogypt_form_input_recurring_bugs, tretí výskyt
   23. 8.). Pod ním iOS Safari pri kliknutí do poľa priblíži CELÝ dokument a ovládanie
   ukotvené k okrajom vypadne mimo obrazovky — vyzerá to, že sa appka rozbila, nie že je
   priblížená. Platí to na KAŽDÉ pole, aj na dátum a rozbaľovačky.
   min-width:0 + max-width:100%: pole s type=date má na iOS vlastnú vnútornú šírku
   a v grid bunke (min-width:auto) ju presadí — riadok tak pretiekol cez okraj stránky
   a dal sa vodorovne posúvať (Matej 23. 8.: „dátum preteká cez okraj"). */
.atl-input{width:100%;min-width:0;max-width:100%;box-sizing:border-box;background:rgba(245,240,228,0.05);border:1px solid ${T.onDarkBorder};border-radius:8px;padding:8px 12px;color:${T.onDark};font-family:${FONT_UI};font-size:16px;outline:0;}
.atl-input:focus{border-color:${GOLD};}
.atl-input::placeholder{color:${T.onDarkDim};}
.atl-input:disabled{opacity:.45;}
/* ── DÁTUM NA iOS (Matej 2026-08-23: „veľké políčko preteká cez okraj, centrovaný na stred") ──
   input[type=date] si na WebKite/iOS drží VLASTNÚ vnútornú šírku podľa formátu dátumu a
   width:100% ju neprebije — pole vyrastie nad svoj stĺpec a pretečie cez okraj panela.
   K tomu má vnútorná hodnota (::-webkit-date-and-time-value) na iOS default text-align:center,
   takže dátum stojí v strede, kým všetky ostatné polia píšu zľava.
   ⚠️ Bez spätných apostrofov zámerne — toto je JS template literal a ukončili by ho.
   Tri pravidlá, tri príčiny — vypnúť natívny vzhľad NESTAČÍ, šírku aj zarovnanie treba povedať
   zvlášť. Platí na oba dátumy (od/do) aj na akýkoľvek ďalší type=date v sprievodcovi. */
/* ⚠️ PRÁZDNY DÁTUM NA iOS SKOLABUJE NA POLOVIČNÚ VÝŠKU (Matej 2026-08-25, opakovane:
   „už po niekoľký krát sa sťažujem na zlý text area pri dátume — aký je úzky… po pridaní
   už je to ok"). Nie je to dizajn, je to WebKit: '::-webkit-date-and-time-value' je bez
   hodnoty prázdny inline box s výškou 0, takže pole vysoké ~39 px (16 px písmo + 2×9 px
   výplň + rám) spadne na ~20 px. Po vypísaní dátumu box dostane obsah a výška sa vráti —
   preto to vyzeralo náhodne.
   Riešenie je z DVOCH strán, samotné 'min-height' na poli nestačí: bez druhého riadku
   ostane text prilepený hore, lebo prázdny vnútorný box sa nemá o čo oprieť.
   Počíta sa z 'em', nie z pevných pixelov — pole vedľa má 'font-size:16px', a keby sa
   niekedy zmenilo, dvojica sa nesmie rozísť. */
.atl-input[type="date"]{-webkit-appearance:none;appearance:none;position:relative;display:block;width:100%;min-width:0;max-width:100%;padding-right:48px;text-align:left;min-height:calc(1.2em + 20px);}
.atl-input[type="date"]::-webkit-date-and-time-value{text-align:left;margin:0;min-height:1.2em;line-height:1.2;}
/* ── IKONKA KALENDÁRA NA PLNÚ VÝŠKU POĽA (Matej 2026-08-24) ──────────────────────────
   „dátum na mobile má úzky text area — dajme tam ikonku kalendára v normálnej výške
    textarey."
   Pole bolo rovnako vysoké ako ostatné; úzko pôsobila IKONKA — Chrome ju kreslí ~14 px
   a nalepenú hneď za dátum, takže vyzerala ako drobný odznak uprostred poľa a nie ako
   niečo, čoho sa dá dotknúť. Teraz je to pás pri pravom okraji cez CELÚ výšku poľa,
   teda cieľ pre palec.
   ⚠️ POZICOVANÉ ABSOLÚTNE, NIE FLEXOM. Flex na hostiteľovi ani na webkit-datetime-edit
   Chrome pri appearance:none NEPOUŽIJE — obe cesty boli vyskúšané a ikonka ostala visieť
   za textom (pravidlá boli v dokumente, len bez účinku). Absolútne pozicovanie na vnútorný
   layout dátumového vstupu nespolieha vôbec.
   ⚠️ NATÍVNY GLYF JE SKRYTÝ, NEPREFARBENÝ. Chrome ho kreslí tmavý a prilepený k HORNEJ
   hrane, keď sa element roztiahne na plnú výšku; filter:invert ani background-position naň
   spoľahlivo neplatia (obe vyskúšané naživo — ikonka ostala tmavá a hore). Element preto
   ostáva ako priehľadná KLIKACIA PLOCHA cez celú výšku a kalendár kreslí sám vstup ako
   pozadie — tam sa dá vycentrovať aj zafarbiť na zlatú.
   ⏳ Kresba je geometrická, nie z hand-drawn setu: kit kalendár NEMÁ. Je to ovládanie
   vstupu (rovnaká trieda vecí ako šípka rozbaľovacieho zoznamu), nie ikonka obsahu, takže
   lucide sem neťaháme — ak má byť kreslená, treba si ju vypýtať od Mateja. */
.atl-input[type="date"]{background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23C99A3F' stroke-width='1.8' stroke-linecap='round'%3E%3Crect x='3' y='5' width='18' height='16' rx='2.5'/%3E%3Cpath d='M3 10h18M8 3v4M16 3v4'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 13px center;background-size:20px 20px;}
.atl-input[type="date"]:disabled{background-image:none;}
.atl-input[type="date"]::-webkit-calendar-picker-indicator{position:absolute;right:0;top:0;width:46px;height:100%;margin:0;padding:0;opacity:0;cursor:pointer;}
.atl-textarea{resize:vertical;font-family:${FONT_UI};}
.atl-row2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;}
/* Rad na CELÚ šírku, rovnaké diely — počet dielov sa riadi počtom polí, nie mriežkou.
   Preto flex a nie grid: pri jedinom poli (krajina bez regiónu) sa diel roztiahne sám. */
.atl-rowfull{display:flex;gap:10px;}
.atl-rowfull > *{flex:1 1 0;min-width:0;}
.atl-row3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}
/* ── RAD, KTORÝ SA NA MOBILE NEROZPADNE (Matej 2026-08-24) ─────────────────────────
   „skúsme dať do jedného riadku, aby sme ušetrili miesto, lebo je potrebný scroll."
   ⚠️ Je to VÝNIMKA z pravidla z 23. 8. („políčka na mobile zväčši tak aby boli cez celý
   displej"), nie jeho zrušenie — preto vlastná trieda a nie zásah do .atl-row3. Obe
   požiadavky sú platné a protirečia si len pri týchto troch poliach: sú to rozbaľovacie
   zoznamy s krátkou hodnotou, kde plná šírka nič nepridá, ale tri riadky navyše stoja
   presne ten skrol, ktorý Matej reklamuje. Meno, dátum ani popis sa nedotkli.
   Popisky sa na úzkom displeji skracujú ORezaním s tromi bodkami, nie zmenšením písma —
   pod 9,5 px by prestali byť čitateľné. */
.atl-row3--tight{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;}
.atl-row3--tight .atl-field label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.atl-row3--tight .atl-input{padding-left:8px;padding-right:8px;}
/* ⚠️ DVOJICA, KTORÁ SA NA TELEFÓNE NEROZPADNE (Matej 2026-08-25: „povrch a ruch daj do
   jedného riadku vedla saba nie pod seba"). '.atl-row2' sa pod 640 px zlomí do stĺpca —
   správne pre dlhé polia (názov, dátum), ale toto sú dva krátke rozbaľovače a pod sebou
   zbytočne naťahujú krok o celý riadok. Rovnaký dôvod, pre aký '.atl-row3--tight' v tej
   media query zámerne nie je. */
.atl-row2--tight{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
.atl-row2--tight .atl-field label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.atl-row2--tight .atl-input{padding-left:8px;padding-right:8px;}
/* Rad náročností: celá šírka, rovnaké diely (rad prvkov = celý kontajner). Štyri stupne sa
   na najužší telefón zmestia len s malým písmom a bez uppercase — značka nesie význam,
   text ju už len pomenúva. */
.atl-diffrow{display:flex;gap:6px;}
/* ⚠️ BODKA VEDĽA SLOVA, NIE NAD NÍM. Náročnosť robí presne to isté, čo ruch a povrch pod
   ňou — vyberá sa jedna z troch — ale ako jediná stála na dvoch riadkoch, takže vyzerala
   ako iný druh ovládania a stála o 20 px viac. Rad emoji + slovo je vzor, ktorý už drží
   zvyšok kroku. */
.atl-diffbtn{flex:1 1 0;min-width:0;display:flex;flex-direction:row;align-items:center;justify-content:center;gap:6px;padding:8px 4px;border-radius:8px;background:rgba(245,240,228,0.04);border:1px solid ${T.onDarkBorder};color:${T.onDarkDim};font-family:${FONT_UI};font-size:10px;font-weight:500;line-height:1.1;cursor:pointer;}
.atl-diffbtn span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%;}
.atl-diffbtn.on{background:rgba(61,122,78,0.26);border-color:${PICK};color:${T.onDark};box-shadow:inset 0 0 0 1px ${PICK};}
.atl-toggle-row{display:flex;gap:8px;}
.atl-toggle-btn.atl-daymode-rt{display:flex;align-items:center;gap:8px;padding:4px 12px 4px 4px;text-align:left;}
.atl-daymode-rt img{width:32px;height:32px;flex:none;object-fit:contain;}
/* ── OTÁZKA V DOKU NAD HOTOVOM (2026-08-27) ────────────────────────────────────────────
   Stojí NAD MAPOU, takže platí pravidlo doku: plná tmavá výplň nesie panel, tu ostáva len
   rozostup a popiska. Žiadny vlastný podklad — druhá plocha vnútri panela by z jedného
   ovládania spravila dve. */
.atl-daymode{display:flex;flex-direction:column;gap:7px;}
.atl-daymode-ask{font-family:${FONT_UI};font-size:12px;font-weight:500;letter-spacing:.14em;text-transform:uppercase;color:${T.onDarkDim};}
/* Odkaz, nie tretie tlačidlo: výber z magistrál je vedľajšia cesta k tej istej trase a
   v rade s dvoma prepínačmi by vyzeral ako tretia odpoveď na otázku o dĺžke výletu. */
/* ── ODYSEA (2026-08-27) — OZNÁMENIE, NIE VOĽBA ────────────────────────────────────────
   Priesvitný modrý tint podľa locku z 26. 8. (recept pickTintCSS), nie plná farba: plná modrá je
   rezervovaná pre hlavné CTA a dva rovnako sýte modré prvky na jednej obrazovke si
   konkurujú. cursor:default je zámerný — nič sa tu neklikne. */
/* ⚠️ border MUSÍ BYŤ DEKLAROVANÝ — pickTintCSS dáva len border-COLOR — bez šírky a štýlu
   sa rám nevykreslí a z modrého tintu ostane na piesku šedá plocha. Práve plný farebný
   rám (nie krytie výplne) nesie podľa locku z 26. 8. čitateľnosť. */
.atl-odyssey{display:flex;align-items:center;gap:10px;padding:12px 12px;border:1px solid transparent;border-radius:8px;cursor:default;${pickTintCSS(LAPIS.edge, LAPIS.ink, 0.26)}}
.atl-odyssey-mark{font-size:14px;line-height:1;opacity:.9;}
.atl-odyssey-txt{display:flex;flex-direction:column;gap:2px;min-width:0;}
.atl-odyssey-txt b{font-family:${FONT_TITLE};font-size:14px;font-weight:700;letter-spacing:0.02em;text-transform:uppercase;}
.atl-odyssey-txt i{font-family:${FONT_UI};font-style:normal;font-size:12px;font-weight:400;opacity:.85;}
.atl-daycount{margin:2px 0 0;font-family:${FONT_UI};font-size:12px;font-weight:500;letter-spacing:0.02em;color:${T.onDarkDim};}
.atl-daymode-link{align-self:flex-start;background:none;border:none;padding:4px 0;color:${T.onDarkDim};font-family:${FONT_UI};font-size:12px;text-decoration:underline;text-underline-offset:3px;cursor:pointer;}
/* ⚠️ RAD PREPÍNAČOV = CELÁ ŠÍRKA, ROVNAKÉ DIELY. Trieda atl-toggle-row doteraz nemala ŽIADNE
   pravidlo — bol to holý div, takže tlačidlá so šírkou 100% sa poukladali POD SEBA a jedno
   pole („kedy idete" má tri presnosti a štyri týždne) zabralo sedem riadkov. Rovnako stála
   aj viditeľnosť plánu. Deľba flex 1 1 0 je tá istá, akú drží atl-restore-btns. */
.atl-toggle-row > .atl-toggle-btn{flex:1 1 0;min-width:0;}
/* ⚠️ ZELENÁ LEN V RADE VOLIEB. Samostatný .atl-toggle-btn.on je AKCIA (Zostať,
   Pokračovať, Zapísať aj tak), nie označená možnosť — tam zlatá ostáva. */
.atl-toggle-row > .atl-toggle-btn.on{background:rgba(61,122,78,0.26);border-color:${PICK};color:${T.onDark};box-shadow:inset 0 0 0 1px ${PICK};}
.atl-toggle-btn{width:100%;font-family:${FONT_UI};font-weight:500;font-size:12px;letter-spacing:0.02em;padding:8px 12px;border-radius:8px;background:rgba(245,240,228,0.04);border:1px solid ${T.onDarkBorder};color:${T.onDarkDim};cursor:pointer;white-space:nowrap;}
.atl-toggle-btn.on{background:rgba(201,154,63,0.14);border-color:${GOLD};color:${T.onDark};}
.atl-daterange-hint{margin:-4px 0 0;font-family:${FONT_UI};font-weight:400;font-size:12px;line-height:1.4;color:${T.onDarkDim};}
.atl-journey-link{background:none;border:0;padding:0;margin:0;color:${GOLD};font-family:${FONT_UI};font-size:12px;font-weight:600;cursor:pointer;align-self:flex-start;}
.atl-journey-link:hover{text-decoration:underline;}
.atl-journeys{display:flex;flex-direction:column;gap:8px;}
.atl-journey-list{max-height:230px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;border:1px solid ${T.onDarkBorder};border-radius:8px;padding:8px;}
.atl-journey-item{display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;text-align:left;padding:8px 12px;border-radius:8px;background:rgba(245,240,228,0.04);border:1px solid ${T.onDarkBorder};cursor:pointer;}
.atl-journey-item:hover{border-color:${GOLD};}
.atl-journey-item.on{background:rgba(201,154,63,0.14);border-color:${GOLD};}
.atl-journey-name{font-family:${FONT_TITLE};font-weight:700;font-size:12px;letter-spacing:.02em;color:${T.onDark};}
.atl-journey-meta{font-family:${FONT_UI};font-weight:500;font-size:10px;letter-spacing:.02em;color:${T.onDarkDim};}
.atl-chips{display:flex;flex-wrap:wrap;gap:6px;}
.atl-name-tip{display:block;margin-top:4px;}
.atl-name-sug{all:unset;cursor:pointer;font-weight:600;text-decoration:underline;text-underline-offset:2px;color:inherit;}
.atl-name-sug:focus-visible{outline:2px solid currentColor;outline-offset:2px;border-radius:8px;}
/* ── MRIEŽKA VÝBERU HLAVNÉHO MIESTA (krok „Čo", 1. 9. 2026) ───────────────────────────
   Je to TEN ISTÝ chip, len v dvoch stĺpcoch a vyšší — nie nová značka. Vlastná trieda
   tlačidla by obišla prezliekanie na papyrus (PALE_LOG_CSS mieri na .atl-chip) a na
   svetlom podklade by z výberu ostal nečitateľný obdĺžnik. */
/* OTÁZKA KROKU „ČO" — jediný nadpis vnútri panela krokov. Odsadenie zhora je zámerné:
   nad ním je zlatá deliaca čiara číselníka a bez neho sa naň nadpis lepí. */
.atl-ask{font-family:${FONT_TITLE};font-weight:700;font-size:20px;line-height:1.18;letter-spacing:0.02em;
  text-transform:uppercase;color:${T.onDark};margin:14px 0 0;}
.atl-ask-sub{font-family:${FONT_UI};font-weight:500;font-size:12px;line-height:1.4;color:${T.onDarkDim};margin:7px 0 14px;}
.atl-chips--picks{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
/* Pilulka s voľbou z kroku ČO — stojí v doku nad hľadaním miesta (drawBar.contextPill).
   Rám je ten istý, aký nesú polia a pilulky matrice: rgba(179,130,45,0.55) — jeden, nie dva. */
.atl-ctxpill{align-self:center;display:inline-flex;align-items:center;gap:7px;height:26px;padding:0 12px;border-radius:999px;
  background:rgba(255,250,240,0.72);border:1px solid ${PALE.border};color:${T.inkStrong};
  font-family:${FONT_UI};font-weight:500;font-size:12px;letter-spacing:0.02em;text-transform:uppercase;white-space:nowrap;}
.atl-chips--picks .atl-chip{height:46px;justify-content:flex-start;font-size:12px;padding:0 12px;}
.atl-chips--picks .atl-chip-emoji{width:20px;flex:0 0 20px;font-size:16px;margin-right:9px;}
/* ── DOPRAVA (2026-08-26) ───────────────────────────────────────────────────────────────
   Mriežka, nie zalamovaný rad: šesť dlaždíc s emoji a slovom sa pri wrape láme na 4+2
   a posledný riadok potom visí. Tri stĺpce dajú vždy 3+3.
   Výber je PRIESVITNÝ TINT (lock 26. 8.) — plná farba je vyhradená hlavnému CTA. */
/* ZAŠEDNUTÉ POLE (2026-08-26) — pole, ktoré pri sólo výlete nemá koho zaujímať. Ostáva
   VIDITEĽNÉ zámerne: keby zmizlo, krok 3 by sa pri prepnutí voľby scvrkol na dátum a človek
   by netušil, že o niečo prišiel. Tlmí sa celý blok naraz, nie každý ovládač zvlášť. */
/* Pole s natívnym kalendárom sa OTVÁRA KLIKOM (viď openNativePicker) — musí to teda aj
   vyzerať klikateľne. S textovým kurzorom to vyzerá ako políčko na písanie a človek začne
   ťukať bodky, čo bola presne tá výhrada („nech človek nemusí písať"). */
.atl-input--pick{cursor:pointer;}
.atl-field--off{opacity:.42;}
.atl-field--off .atl-input,.atl-field--off .atl-travel-btn{cursor:not-allowed;}
.atl-travel{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}
.atl-travel-btn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:8px 4px;border-radius:8px;background:rgba(245,240,228,0.04);border:1px solid ${T.onDarkBorder};color:${T.onDarkDim};cursor:pointer;min-width:0;}
.atl-travel-btn b{font-size:16px;line-height:1;font-weight:400;}
.atl-travel-btn span{font-family:${FONT_UI};font-weight:500;font-size:10px;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;}
.atl-travel-btn:hover{border-color:${GOLD};}
.atl-travel-btn.on{background:rgba(61,122,78,0.26);border-color:${PICK};color:${T.onDark};box-shadow:inset 0 0 0 1px ${PICK};}
/* ZAŠKRTNUTIE — vlastný prvok, nie natívny checkbox: ten sa nedá zladiť s tmavým povrchom
   bez appearance hackov a na mobile má cudziu veľkosť. Je to <button aria-pressed>. */
.atl-check{display:flex;align-items:center;gap:9px;width:100%;text-align:left;padding:8px 12px;border-radius:8px;background:rgba(245,240,228,0.04);border:1px solid ${T.onDarkBorder};color:${T.onDarkDim};cursor:pointer;}
.atl-check b{flex:0 0 auto;width:16px;height:16px;border-radius:0px;border:1px solid ${T.onDarkBorder};display:flex;align-items:center;justify-content:center;font-size:12px;line-height:1;}
.atl-check span{font-family:${FONT_UI};font-weight:500;font-size:12px;letter-spacing:.02em;}
.atl-check.on{background:rgba(61,122,78,0.26);border-color:${PICK};color:${T.onDark};box-shadow:inset 0 0 0 1px ${PICK};}
.atl-check.on b{border-color:${PICK};color:${T.onDark};}
.atl-seats{display:flex;align-items:center;gap:8px;margin-top:8px;}
.atl-seats span{font-family:${FONT_UI};font-weight:500;font-size:12px;letter-spacing:.02em;color:${T.onDarkDim};}
.atl-seats b{font-family:${FONT_UI};font-weight:600;font-size:14px;color:${T.onDark};min-width:16px;text-align:center;}
.atl-seats button{width:26px;height:26px;border-radius:8px;background:rgba(245,240,228,0.04);border:1px solid ${T.onDarkBorder};color:${T.onDark};font-size:14px;line-height:1;cursor:pointer;}
.atl-seats button:hover{border-color:${GOLD};}
.atl-chip{display:inline-flex;align-items:center;height:28px;font-family:${FONT_UI};font-weight:500;font-size:12px;letter-spacing:.02em;padding:0 12px;border-radius:8px;background:rgba(245,240,228,0.04);border:1px solid ${T.onDarkBorder};color:${T.onDarkDim};cursor:pointer;}
.atl-chip.on{background:rgba(61,122,78,0.28);border-color:${PICK};color:${T.onDark};box-shadow:inset 0 0 0 1px ${PICK};}
.atl-chip-emoji{display:inline-flex;align-items:center;justify-content:center;width:15px;flex:0 0 15px;line-height:1;font-size:14px;margin-right:5px;}
.atl-chip-sticker{display:block;width:24px;height:24px;flex:0 0 24px;margin-right:4px;}
.atl-chip-label{line-height:1;}
.atl-chip-add{border-style:dashed;}
/* ── DRUHÝ, ZBALENÝ RAD CHIPOV (2026-08-31) ────────────────────────────────────────────
   Prerušovaný rám je zámer: hovorí „toto je ponuka, nie pole na vyplnenie". Plný rám by
   z rozbaľovača spravil rovnocenný ovládač s chipmi nad ním, a práve to sa nemá stať —
   druhý rad si musí človek vypýtať. */
.atl-more{margin-top:9px;}
.atl-morebtn{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;text-align:left;font-family:${FONT_UI};font-weight:500;font-size:12px;letter-spacing:.02em;padding:8px 12px;border-radius:8px;background:transparent;border:1px dashed ${T.onDarkBorder};color:${T.onDarkDim};cursor:pointer;}
.atl-morebtn:hover{border-color:${GOLD};color:${T.onDark};}
.atl-morebtn-arw{flex:0 0 auto;font-size:12px;line-height:1;opacity:.7;}
.atl-more-body{margin-top:9px;padding-top:12px;border-top:1px solid ${T.onDarkBorder};display:flex;flex-direction:column;gap:9px;}
/* ── TICHÁ PONUKA MIESTA ───────────────────────────────────────────────────────────────
   LAPIS, nie zelená: zelená v tomto toku znamená „vybral som si", lapis „appka niečo
   ponúka / vie". Rovnaká dvojica ako pri odysei o kus vyššie. */
.atl-where{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;border:1px solid transparent;border-radius:8px;${pickTintCSS(LAPIS.edge, LAPIS.ink, 0.20)}}
.atl-where-txt{display:flex;flex-direction:column;gap:2px;min-width:0;}
.atl-where-txt b{font-family:${FONT_UI};font-weight:500;font-size:12px;letter-spacing:.02em;}
/* „nemusíš" musí byť vidno bez rozklikávania — je to celý zmysel tejto ponuky. */
.atl-where-txt i{font-style:normal;font-family:${FONT_UI};font-weight:500;font-size:10px;letter-spacing:.14em;text-transform:uppercase;opacity:.72;}
.atl-where-btn{flex:0 0 auto;font-family:${FONT_UI};font-weight:600;font-size:12px;letter-spacing:0.02em;white-space:nowrap;padding:8px 12px;border-radius:8px;background:${LAPIS.grad};border:1px solid ${LAPIS.deep};color:${LAPIS.ink};cursor:pointer;box-shadow:${LAPIS_BTN_SHADOW};}
/* ── ODISTENÝ CHIP ZNAČKY (mazanie dvoma ťukmi) ───────────────────────────────────────
   Odistený chip zčervenie a pribudne mu × — druhý ťuk už značku zmaže, a to nevratne,
   takže to musí vyzerať inak než „vybraté". Červená je tá istá, akú nesie upozornenie
   na mape aj zahodenie výletu: v tomto toku je farbou nevratnej akcie. */
.atl-chip--del{cursor:pointer;}
.atl-chip--del.armed{background:rgba(206,75,60,0.18);border-color:rgba(206,75,60,0.65);color:#F0A0A0;}
.atl-chip-x{font-style:normal;margin-left:6px;font-size:14px;line-height:1;opacity:.9;}
.atl-custom-hazard{display:flex;gap:6px;margin-top:8px;}
.atl-custom-hazard .atl-toggle-btn{flex:0 0 auto;padding:8px 16px;}
.atl-file-btn{display:flex;align-items:center;justify-content:center;gap:7px;width:100%;font-family:${FONT_UI};font-weight:600;font-size:12px;letter-spacing:0.02em;padding:12px 12px;border-radius:12px;background:rgba(245,240,228,0.05);border:1px solid ${T.onDarkBorder};color:${T.onDark};cursor:pointer;}
.atl-file-btn:hover:not(:disabled){border-color:${GOLD};color:${GOLD};}
.atl-file-btn:disabled{opacity:.45;cursor:default;}
.atl-photo-drop.drag .atl-file-btn{${pickTintCSS(LAPIS.edge, PICK_INK.lapis, 0.14)}border-style:dashed;}
.atl-file-input-hidden{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}
.atl-photo-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;margin-top:8px;}
.atl-photo-thumb{position:relative;aspect-ratio:1;border-radius:8px;background-size:cover;background-position:center;border:1px solid ${T.onDarkBorder};cursor:pointer;}
.atl-photo-thumb.cover{border:2px solid ${GOLD};box-shadow:0 0 0 1px ${T.border};}
.atl-photo-thumb button{position:absolute;top:4px;right:4px;width:22px;height:22px;display:flex;align-items:center;justify-content:center;padding:0;border-radius:50%;background:rgba(0,0,0,0.7);border:0;color:${T.onDark};cursor:pointer;font-size:12px;line-height:1;}
.atl-photo-thumb{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;transition:transform .15s ease;}
.atl-photo-grid.sorting .atl-photo-thumb{cursor:grabbing;}
.atl-photo-thumb.dragging{opacity:.35;outline:2px dashed ${LAPIS.edge};outline-offset:-2px;}
.atl-photo-ghost{position:fixed;z-index:9999;width:72px;height:72px;transform:translate(-50%,-50%) scale(1.06);border-radius:8px;background-size:cover;background-position:center;border:2px solid ${LAPIS.edge};box-shadow:${PACK_SHADOW.lift};pointer-events:none;}
.atl-photo-cover-badge{position:absolute;left:0;right:0;bottom:0;text-align:center;font-family:${FONT_UI};font-weight:600;font-size:10px;letter-spacing:0.14em;color:#000;background:${GOLD};padding:4px 0;border-radius:0 0 8px 8px;}
.atl-cover-crop{margin-top:10px;display:flex;flex-direction:column;gap:5px;}
/* Náhľad titulnej fotky priamo nad posuvníkom. Pomer 16:9 = ten istý tvar, v akom fotka
   nakoniec sedí na karte výletu, takže sa neposúva výrez, ktorý človek nikdy neuvidí. */
.atl-cover-preview{width:100%;aspect-ratio:16/9;border-radius:8px;background-size:cover;
  background-repeat:no-repeat;border:1px solid ${PALE.border};}
.atl-cover-crop label{font-family:${FONT_UI};font-weight:500;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:${T.onDarkDim};}
.atl-cover-slider{width:100%;accent-color:${GOLD};}
/* ⚠️ ODSTUP OD OBSAHU JE NA PÄTE, NIE NA POSLEDNOM POLI (Matej 1. 9. 2026: „text area je
   v dotyku s CTA, čo je zle — musí tam byť väčší priestor"). Príbeh je atl-field--grow,
   teda rastie do zvyšku stĺpca, takže sa jeho spodná hrana VŽDY zastaví presne na hranici
   panela; spodný padding scrollovaného tela sa pod ním nezobrazí (odmerané: spodná hrana
   textového poľa sedí PRESNE na spodnej hrane tela). Rezerva preto patrí päte — 20 px, teda
   viac než 11 px rytmus medzi poľami, aby sa čítala ako predel, nie ako ďalšia medzera. */
.atl-log-foot{flex-shrink:0;margin:20px 20px 20px;display:flex;flex-direction:column;gap:8px;}
/* ⚠️ CTA EDITORA JE V PORTÁLI NA <body>, teda MIMO .atl-log-foot — bez druhého selektora
   by z neho ostalo holé systémové tlačidlo (odskúšané). Pravidlo je jedno, nie kópia:
   .btn-gold lock (CLAUDE.md) hovorí, že gradient existuje na jednom mieste na súbor. */
.atl-log-foot .btn-gold,
.atl-editor .btn-gold{
  width:100%;padding:12px;background:${GOLD_BTN.grad};
  border:1px solid ${GOLD_BTN.edge};border-radius:8px;color:#000;font-family:${FONT_TITLE};
  font-size:12px;font-weight:700;letter-spacing:0.02em;text-transform:uppercase;cursor:pointer;
  box-shadow:${GOLD_BTN.glow};
  transition:transform .2s,box-shadow .22s,opacity .22s;
}
.atl-log-foot .btn-gold:hover:not(:disabled),
.atl-editor .btn-gold:hover:not(:disabled){transform:scale(1.02);box-shadow:${GOLD_BTN.glowHover};}
.atl-log-foot .btn-gold:disabled,
.atl-editor .btn-gold:disabled{opacity:.45;cursor:default;box-shadow:none;}
.atl-log-hint{margin:0;font-family:${FONT_UI};font-size:12px;color:${T.onDarkDim};text-align:center;}
.atl-log-error{margin:0;font-family:${FONT_UI};font-size:12px;color:#E08A6E;text-align:center;}
.atl-dupwarn{padding:12px 12px;border-radius:8px;background:rgba(201,154,63,0.10);border:1px solid ${GOLD};}
.atl-dupwarn p{margin:0 0 8px;font-family:${FONT_UI};font-size:12px;color:${T.onDark};line-height:1.4;}
.atl-dupwarn-btns{display:flex;gap:8px;}
.atl-dupwarn-btns .atl-toggle-btn{padding:8px 12px;font-size:10px;}
@media (max-width:640px){
  .atl-row2,.atl-row3{grid-template-columns:minmax(0,1fr);}
  /* .atl-row3--tight sem ZÁMERNE nepatrí — viď jeho komentár vyššie. */
  /* ── DÁTUM A „NEPAMÄTÁM SI" OSTÁVAJÚ VEDĽA SEBA (Matej 1. 9. 2026: „datum a nepamatam si
     na mobile daj do jedneho riadku nie do dvoch") ────────────────────────────────────────
     Ten istý dôvod ako pri .atl-row2--tight: kalendár si plnú šírku nepýta a tlačidlo je
     jednoslovné (white-space:nowrap už má), takže pod sebou stoja len riadok skrolu navyše.
     Stojí ZA pravidlom vyššie — obe sú 0-1-0, rozhoduje poradie.
     ⚠️ align-items:end je nutné: distančník .atl-label-spacer je o riadok nižšie na mobile
     skrytý, takže tlačidlo nemá popisok a bez tohto by viselo pri hornej hrane radu. */
  .atl-row2--date{grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end;}
  /* Dvojtriedne zámerne: .atl-field label je 0-1-1 a jednotriedny prepis by prehral,
     media query špecificitu nepridáva (to je presne to, na čo upozorňuje check:css). */
  .atl-field .atl-label-spacer{display:none;}
}
`;

export default AddTripLog;

// ══ BLEDÝ SKIN FORMULÁRA PRIDÁVANIA (2026-08-26, mobil doplnený 2026-08-28) ══════════════
// Redizajn chrome mapy do bledého štýlu (Matej: „ideme robiť redizajn do bledého štýlu…
// teraz ideme riešiť PC /map - add trip a flow"). Formulár žije v .trp-addhost, ktorý je
// odteraz papyrusový panel so zlatým rámom — obsah v onDark tokenoch by v ňom bol biely
// text na piesku.
//
// PREČO PRÍDAVOK A NIE PREPIS PRAVIDIEL VYŠŠIE: zamietnutie sa musí dať vrátiť jedným
// slovom — "MAP_SKIN = glass" v navGoldSkin.ts a je späť tmavé sklo, bez hľadania pôvodných
// hodnôt v gite. To je jediný dôvod, prečo je to prídavok.
//
// ⚠️ MEDIA QUERY ZANIKLA 28. 8. 2026 (Matej: „po kliknutí na pridať sa teraz zobrazí tmavá
// verzia — potrebujeme to prerobiť na novú verziu = natiahni dizajn aký je na PC iba ho
// prispôsob viewportu"). Do vtedy bol blok zamknutý na min-width PALE_PC_MIN a mobil ostával
// tmavý. Farby sú na oboch šírkach TIE ISTÉ, takže druhá kópia pre mobil by sa rozišla pri
// prvej úprave; rozmery a tvar rieši .trp-addhost v PALE_ADD_CSS (PackMap.tsx), nie tento blok.
//
// PREČO POSLEDNÝ <style>: STEP_CSS sa vkladá ZA LOG_CSS, takže pravidlá o krokoch by pri
// rovnakej špecificite prehrali. Tento blok musí ísť do DOM ako posledný — viď poradie
// <style> značiek v renderi.
//
// Plochy podľa matrice PACK_BOX (packTheme.ts): panel = úroveň 4, sekcia = úroveň 2,
// pole = úroveň 5 (plochý papyrus, do svetla sa píše). Vlastné odtiene sa tu nevymýšľajú.
const { ink: P_INK, dim: P_DIM, edge: P_EDGE, deep: P_DEEP, border: P_BORDER, field: P_FIELD, soft: P_SOFT } = PALE;

// ══ ŠAT PAPYRUS 3D (Matej 9. 11. 2026, hárok plany/nakresy/map-herne-2026-11-09, skupina B) ══
// Vrstva POD `APP_NEW`: každé pravidlo má predponu `html.papyrus3d` (triedu pridáva `zapniPapyrus3d`),
// takže web ostáva nedotknutý. Tlačidlá a chipy sú TLAČIDLO 3D (`pk-b3`) cez premenné `--b3-*`, nie nový
// vzhľad: farby a tiene idú z `--p3d-*` (lib/papyrus3d.ts). Vlastný blok je v DOM POSLEDNÝ, aby prebil PALE.
const P3D_V = {
  paper: '--b3-a:#fff;--b3-b:var(--p3d-paper);--b3-p:var(--p3d-gold-solid);--b3-l:var(--p3d-ink);--b3-i:var(--p3d-ink);',
  lapis: `--b3-a:color-mix(in srgb,${LAPIS.edge} 72%,white);--b3-b:${LAPIS.deep};--b3-p:color-mix(in srgb,${LAPIS.deep} 60%,black);--b3-l:${LAPIS.ink};--b3-i:${LAPIS.ink};`,
  /* VÝBER = PRIESVITNÝ LAPIS TINT na 3D tlačidle (Matej 23. 11. 2026: „opäť dva lapisy“) — plný lapis ostáva jedinému CTA. */
  tint: `--b3-a:color-mix(in srgb,${LAPIS.edge} 22%,#fff);--b3-b:color-mix(in srgb,${LAPIS.edge} 30%,var(--p3d-paper));--b3-p:var(--p3d-gold-solid);--b3-l:${LAPIS.edge};--b3-i:${PICK_INK.lapis};`,
  green: '--b3-a:color-mix(in srgb,#3D7A4E 66%,white);--b3-b:#3D7A4E;--b3-p:color-mix(in srgb,#3D7A4E 62%,black);--b3-l:var(--p3d-ink);--b3-i:#fff;',
};
/** Tvar tlačidla 3D bez triedy: výška, polomer, tieň a písmo z premenných. `fs` = veľkosť písma zo stupnice. */
const P3D_B3 = (h: number, fs: number) => `box-sizing:border-box;min-height:${h}px;border:2.5px solid var(--b3-l);border-radius:16px;background:linear-gradient(180deg,var(--b3-a),var(--b3-b));color:var(--b3-i);
  --b3-sh:inset 0 2px 0 rgba(255,255,255,.55),inset 0 -4px 0 rgba(0,0,0,.15),0 4px 0 var(--b3-p),0 8px 10px rgba(0,0,0,.28);--b3-dn:inset 0 2px 0 rgba(255,255,255,.55),0 1px 0 var(--b3-p);box-shadow:var(--b3-sh);
  font-family:'LT Museum',serif;font-weight:400;font-size:${fs}px;line-height:1.1;letter-spacing:0;text-transform:none;transition:transform .07s,box-shadow .07s;`;
const P3D_DOWN = 'transform:translateY(3px);box-shadow:var(--b3-dn);';

const P3D_LOG_CSS = !APP_NEW ? '' : `
html.papyrus3d .atl-log{${P3D_V.paper}}
@media (max-width:${PALE_PC_MIN - 1}px){
  /* Papyrus drží CELÝ hostiteľ aj s okrajmi iPhonu; kým ho mal len formulár, hore a dole svietili pieskové pruhy (1. 1. 2027). */
  html.papyrus3d .trp-addhost:has(> .atl-log){background:radial-gradient(120% 80% at 50% 0%,var(--p3d-paper-hi),var(--p3d-paper));}
  html.papyrus3d .trp-addhost > .atl-log{background:none;}
}
/* hlavička a nadpisy: Museum, veta, nie VERZÁLKY */
html.papyrus3d .atl-log-title,html.papyrus3d .atl-ask,html.papyrus3d .atl-tile-label,html.papyrus3d .atl-odyssey-txt b,html.papyrus3d .atl-journey-name{font-family:'LT Museum',serif;font-weight:400;text-transform:none;letter-spacing:0;color:var(--p3d-ink);}
html.papyrus3d .atl-log-title--big{font-size:24px;}
html.papyrus3d .atl-log-title--big::after{display:none;}
html.papyrus3d .atl-log--intro .atl-log-head--intro{padding:0;min-height:0;}
html.papyrus3d .atl-ask{font-size:24px;line-height:1.15;}
html.papyrus3d .atl-ask-sub{font-size:14px;color:color-mix(in srgb,var(--p3d-ink) 58%,var(--p3d-paper));}
html.papyrus3d .atl-log-back{${P3D_B3(0, 16)}--b3-r:50%;width:36px;height:36px;min-height:0;padding:0;border-radius:50%;box-shadow:var(--p3d-lift);}
html.papyrus3d .atl-log-back:hover{background:linear-gradient(180deg,var(--b3-a),var(--b3-b));color:var(--b3-i);border-color:var(--b3-l);}
html.papyrus3d .atl-log-back:active{transform:translateY(3px);box-shadow:none;}
/* KROKY: len kruhy (popisok sa nezobrazuje, ostáva pre čítačku), hotové zlaté, aktívny lapis */
html.papyrus3d .atl-steps:not(.atl-steps--onmap){justify-content:flex-start;gap:8px;padding:8px 16px;}
html.papyrus3d .atl-steps:not(.atl-steps--onmap)::after{display:none;}
html.papyrus3d .atl-step,html.papyrus3d .atl-steps:not(.atl-steps--onmap) .atl-step:not(.on){flex:0 0 auto;padding:0;border:0;border-radius:50%;background:none;box-shadow:none;}
html.papyrus3d .atl-step.on{background:none;border:0;box-shadow:none;}
html.papyrus3d .atl-step span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;}
html.papyrus3d .atl-step b{box-sizing:border-box;width:32px;height:32px;border:2.5px solid var(--p3d-ink);background:var(--p3d-paper-hi);color:var(--p3d-ink);font-family:${FONT_UI};font-weight:600;font-size:14px;}
html.papyrus3d .atl-step.done b,html.papyrus3d .atl-step.ok b{background:var(--p3d-gold);border-color:var(--p3d-ink);color:var(--p3d-ink);}
html.papyrus3d .atl-step.on b{${P3D_V.lapis}background:linear-gradient(180deg,var(--b3-a),var(--b3-b));border-color:var(--b3-l);color:var(--b3-i);box-shadow:0 3px 0 var(--b3-p);}
/* DLAŽDICE VÝBERU (krok 0): karta s hrubým obrysom a spodnou perou */
html.papyrus3d .atl-tile{border:2.5px solid var(--p3d-ink);border-radius:16px;background:var(--p3d-card);box-shadow:var(--p3d-pera);}
html.papyrus3d .atl-tile:hover{border-color:var(--p3d-ink);box-shadow:var(--p3d-pera);background:var(--p3d-card);}
html.papyrus3d .atl-tile-label{font-size:20px;}
html.papyrus3d .atl-tile-note{font-size:12px;line-height:1.3;color:color-mix(in srgb,var(--p3d-ink) 72%,var(--p3d-paper));}
html.papyrus3d .atl-tile-tag{font-size:10px;padding:4px 8px;color:var(--p3d-ink);border:1.5px solid var(--p3d-gold);background:none;}
/* Dlaždica výberu typu zápisu (Matej 22. 11. 2026, variant A): tri totožné bloky cez celú výšku bez scrollu,
   ikonka 72 px vedľa názvu, veta vľavo (58 %), animovaná kresba vpravo priamo na papyruse, tri pilulky
   na spodnom okraji cez celú šírku. Na nízkom okne (375x667) zhustenie, nie scroll.
   1. 1. 2027 (Matej: „dolný okraj je prilepený na pilsy“): spodný okraj iPhonu drží už .trp-addhost, tu sa rátal druhýkrát a zobral
   kartám 34 px; riadok navyše nikdy nie je nižší než jeho obsah, dlhší jazyk sa radšej posunie, než odreže. */
html.papyrus3d .atl-tiles{flex:1 1 0;grid-auto-rows:minmax(min-content,1fr);align-content:stretch;gap:${PACK_SPACE.lg}px;padding:${PAGE_AIR.min}px ${PAGE_AIR.side}px;}
html.papyrus3d .atl-tiles.has-open{grid-auto-rows:min-content;align-content:safe center;}
html.papyrus3d .atl-tiles.has-open .atl-tile{min-height:176px;}
html.papyrus3d .atl-tile{position:relative;overflow:hidden;min-height:0;display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto 1fr auto;align-items:center;column-gap:${PACK_SPACE.md}px;row-gap:${PACK_SPACE.sm}px;padding:${PACK_SPACE.md}px ${PACK_SPACE.lg}px;}
html.papyrus3d .atl-tile-txt{display:contents;}
html.papyrus3d .atl-tile-emoji{position:static;grid-column:1;grid-row:1;opacity:1;transform:none;pointer-events:none;z-index:1;line-height:0;}
html.papyrus3d .atl-tile-label{grid-column:2;grid-row:1;position:relative;z-index:1;font-size:24px;line-height:1;}
html.papyrus3d .atl-tile-note{grid-column:1/-1;grid-row:2;align-self:start;max-width:58%;position:relative;z-index:1;font-size:16px;line-height:1.3;}
html.papyrus3d .atl-tile-tags{grid-column:1/-1;grid-row:3;align-self:end;margin-top:0;gap:${PACK_SPACE.sm}px;position:relative;z-index:1;}
html.papyrus3d .atl-tile-tag{flex:1 1 auto;text-align:center;font-size:12px;font-weight:600;padding:4px 8px;background:var(--p3d-paper-hi);}
html.papyrus3d .atl-tile-caret{grid-column:2;grid-row:1;justify-self:end;}
html.papyrus3d .atl-tile-sketch{position:absolute;grid-column:1/3;grid-row:2/3;top:0;right:0;bottom:0;left:auto;width:calc(42% - ${PACK_SPACE.md}px);display:block;pointer-events:none;}
html.papyrus3d .atl-tile-sketch svg{width:100%;height:100%;display:block;overflow:visible;}
${TILE_ANIM ? `html.papyrus3d .atl-tile-sketch .ta{transform-box:fill-box;transform-origin:center;}
html.papyrus3d .ta-rip{fill:none;stroke:${SK_P};stroke-width:2.5;opacity:0;}
html.papyrus3d .ta-dot{fill:#fff;stroke:${SK_P};stroke-width:2.5;}
html.papyrus3d .ta-dot.first{fill:${SK_P};}
html.papyrus3d .ta-ln{fill:none;stroke:${SK_P};stroke-width:3.5;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:0;}
html.papyrus3d .ta-area{fill:rgba(${T.tripPurpleRGB},.12);stroke:${SK_P};stroke-width:2.5;stroke-dasharray:6 5;}
html.papyrus3d .ta-hnd{fill:#fff;stroke:${SK_P};stroke-width:2.5;opacity:0;}
html.papyrus3d .ta-chk circle{fill:#3D7A4E;}
html.papyrus3d .ta-chk path{fill:none;stroke:#fff;stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round;}
${TILE_ANIM.css}` : ''}
@media (max-height:800px){
  html.papyrus3d .atl-tiles{gap:${PACK_SPACE.md}px;padding:${PACK_SPACE.md}px ${PAGE_AIR.side}px ${PAGE_AIR.min}px;}
  html.papyrus3d .atl-tile{padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px;column-gap:${PACK_SPACE.sm}px;row-gap:${PACK_SPACE.xs}px;}
  html.papyrus3d .atl-tile-emoji img{width:56px !important;height:56px !important;}
  html.papyrus3d .atl-tile-note{max-width:60%;font-size:14px;}
  html.papyrus3d .atl-tile-sketch{width:calc(40% - ${PACK_SPACE.sm}px);}
}
html.papyrus3d .atl-tile-wrap.is-open{--p3d-open:0 6px 0 ${LAPIS.deep},0 11px 14px var(--p3d-sh);border:2.5px solid ${LAPIS.ink};border-radius:16px;box-shadow:var(--p3d-open);}
/* VOĽBY (chip, náročnosť, doprava, prepínače): TLAČIDLO 3D, vybraná je lapis */
html.papyrus3d .atl-chip,html.papyrus3d .atl-diffbtn,html.papyrus3d .atl-travel-btn,html.papyrus3d .atl-check,html.papyrus3d .atl-toggle-btn,html.papyrus3d .atl-journey-item{${P3D_V.paper}${P3D_B3(44, 16)}padding:0 16px;cursor:pointer;}
/* Vedľajšie tlačidlo „Označ“ pri vybranom chipe je papier, nie druhý plný lapis. */
html.papyrus3d .atl-where-btn{${P3D_V.paper}${P3D_B3(44, 14)}padding:0 12px;box-shadow:var(--b3-sh);}
html.papyrus3d .atl-chip:hover,html.papyrus3d .atl-travel-btn:hover,html.papyrus3d .atl-seats button:hover,html.papyrus3d .atl-toggle-btn:hover{border-color:var(--b3-l);}
html.papyrus3d .atl-chip:active,html.papyrus3d .atl-diffbtn:active,html.papyrus3d .atl-travel-btn:active,html.papyrus3d .atl-check:active,html.papyrus3d .atl-toggle-btn:active{${P3D_DOWN}}
html.papyrus3d .atl-chip.on,html.papyrus3d .atl-diffbtn.on,html.papyrus3d .atl-travel-btn.on,html.papyrus3d .atl-check.on,html.papyrus3d .atl-toggle-btn.on,html.papyrus3d .atl-toggle-row > .atl-toggle-btn.on,html.papyrus3d .atl-journey-item.on{${P3D_V.tint}background:linear-gradient(180deg,var(--b3-a),var(--b3-b));border-color:var(--b3-l);color:var(--b3-i);box-shadow:var(--b3-sh);}
/* Riadky kroku 2: papier 3D, žiadny lapis — lapis na obrazovke je len Pokračovať (Matej 21. 11. 2026). */
html.papyrus3d .atl-nrow{${P3D_V.paper}${P3D_B3(56, 14)}padding:8px 12px;justify-content:flex-start;text-align:left;}
html.papyrus3d .atl-nrow:active{${P3D_DOWN}}
html.papyrus3d .atl-nrow-name{font-family:${FONT_UI};font-weight:600;font-size:16px;letter-spacing:0;text-transform:none;}
html.papyrus3d .atl-nrow-x{border:2px solid var(--p3d-ink);background:var(--p3d-paper-hi);color:var(--p3d-ink);}
html.papyrus3d .atl-nrow-add{border:2.5px solid var(--p3d-ink);background:var(--p3d-paper-hi);color:var(--p3d-ink);font-weight:600;}
html.papyrus3d .atl-chip.atl-chip--own{border-style:solid;}
html.papyrus3d .atl-chip-label,html.papyrus3d .atl-diffbtn span,html.papyrus3d .atl-travel-btn span,html.papyrus3d .atl-check span{font-family:'LT Museum',serif;font-weight:400;font-size:16px;letter-spacing:0;line-height:1.1;text-transform:none;}
html.papyrus3d .atl-chips{gap:8px;}
html.papyrus3d .atl-diffbtn{padding:0 8px;gap:4px;}
html.papyrus3d .atl-diffbtn span{font-size:14px;}
html.papyrus3d .atl-chips--picks{display:flex;flex-wrap:wrap;}
html.papyrus3d .atl-chips--picks .atl-chip{height:auto;min-height:48px;}
html.papyrus3d .atl-chip-emoji{font-size:20px;width:24px;flex:0 0 24px;}
html.papyrus3d .atl-toggle-row,html.papyrus3d .atl-diffrow{gap:12px;}
html.papyrus3d .atl-travel{gap:12px;}
html.papyrus3d .atl-travel-btn{min-height:56px;}
html.papyrus3d .atl-seats button{box-sizing:border-box;width:36px;height:36px;border:2.5px solid var(--p3d-ink);border-radius:12px;background:var(--p3d-paper-hi);color:var(--p3d-ink);}
/* POLIA: recept pk-p3d-input (výška 54, r16, vtlačený tieň) */
html.papyrus3d .atl-input,html.papyrus3d .atl-textarea,html.papyrus3d .atl-input:focus{box-sizing:border-box;min-height:54px;padding:12px 16px;border:2.5px solid var(--p3d-ink);border-radius:16px;background-color:var(--p3d-paper-hi);box-shadow:var(--p3d-inset);font-family:${FONT_UI};font-weight:500;font-size:16px;color:var(--p3d-ink);}
html.papyrus3d .atl-input[type="date"]{padding-right:48px;}
/* pripomienka 20: dlhý placeholder („napr. Tatranská Lomnica – jednoduchý výlet") sa na 360 odrezal bez náznaku; dátum + „Nepamätám si" sa delia o jeden riadok */
html.papyrus3d .atl-input{text-overflow:ellipsis;}
@media (max-width:640px){
  html.papyrus3d .atl-row2--date .atl-toggle-btn{padding:0 12px;font-size:14px;}
  html.papyrus3d .atl-input[type="date"]{padding-left:12px;}
}
html.papyrus3d .atl-textarea{padding:12px 16px;}
html.papyrus3d .atl-input::placeholder{color:color-mix(in srgb,var(--p3d-ink) 50%,var(--p3d-paper));opacity:1;}
html.papyrus3d .atl-field label,html.papyrus3d .atl-daymode-ask{font-weight:600;font-size:12px;letter-spacing:.22em;color:var(--p3d-gold-ink);margin-bottom:8px;}
html.papyrus3d .atl-field-hint,html.papyrus3d .atl-log-hint,html.papyrus3d .atl-daterange-hint,html.papyrus3d .atl-daycount,html.papyrus3d .atl-daymode-link,html.papyrus3d .atl-steps-lock{font-size:14px;color:color-mix(in srgb,var(--p3d-ink) 58%,var(--p3d-paper));opacity:1;}
html.papyrus3d .atl-name-tip{font-size:14px;}
html.papyrus3d .atl-name-sug,html.papyrus3d .atl-expand,html.papyrus3d .atl-journey-link,html.papyrus3d .atl-daymode-link{color:${LAPIS.edge};}
html.papyrus3d .atl-field label .atl-field-hint{letter-spacing:0;font-weight:400;}
html.papyrus3d .atl-log-body{gap:16px;}
/* KROK 4 v appke = 100vh BEZ SCROLLU (Matej 22. 11. 2026: „pilsy zmenšil aby sa vošli do riadku aj ruch aj povrch,
   značky skonsolidoval, označené na mape jeden riadok"). Zmenšujú sa PILULKY a medzery, nie vzduch od okraja
   (PAGE_AIR). Náročnosť, ruch, povrch a označené = jeden riadok (nowrap); označené pri dlhšom zozname
   presahuje vodorovne, padding-bottom nesie 3D tieň pilulky, ktorý by overflow inak odrezal. */
html.papyrus3d .atl-s4{display:flex;flex-direction:column;gap:8px;}
html.papyrus3d .atl-s4 .atl-field label{font-size:12px;margin-bottom:4px;}
html.papyrus3d .atl-s4 .atl-chip,html.papyrus3d .atl-s4 .atl-diffbtn{min-height:28px;padding:0 8px;border-radius:8px;font-size:12px;}
html.papyrus3d .atl-s4 .atl-chip-label,html.papyrus3d .atl-s4 .atl-diffbtn span{font-size:12px;white-space:nowrap;}
html.papyrus3d .atl-s4 .atl-chip-emoji{font-size:14px;width:16px;flex:0 0 16px;margin-right:4px;}
html.papyrus3d .atl-s4 .atl-chip-emoji img{width:16px;height:16px;display:block;}
html.papyrus3d .atl-s4 .atl-chip-sticker{width:20px;height:20px;flex:0 0 20px;margin-right:4px;}
html.papyrus3d .atl-s4 .atl-chips{gap:8px;}
html.papyrus3d .atl-s4 .atl-diffrow{gap:8px;}
html.papyrus3d .atl-s4 .atl-diffbtn{flex:1 1 auto;}
html.papyrus3d .atl-s4 .atl-field--terrain .atl-chips,html.papyrus3d .atl-s4 .atl-chips[role="radiogroup"]{flex-wrap:nowrap;}
html.papyrus3d .atl-s4 .atl-field--terrain .atl-chip,html.papyrus3d .atl-s4 .atl-chips[role="radiogroup"] .atl-chip{flex:0 1 auto;min-width:0;}
html.papyrus3d .atl-s4 .atl-field--marked{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:8px;align-items:baseline;}
html.papyrus3d .atl-s4 .atl-field--marked label{grid-column:1;grid-row:1;}
html.papyrus3d .atl-s4 .atl-field--marked .atl-journey-link{grid-column:2;grid-row:1;font-size:12px;margin:0 0 4px;}
html.papyrus3d .atl-s4 .atl-field--marked .atl-chips,html.papyrus3d .atl-s4 .atl-field--marked .atl-field-hint{grid-column:1/-1;grid-row:2;}
html.papyrus3d .atl-s4 .atl-field--marked .atl-chips{flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;padding-bottom:24px;margin-bottom:-24px;scrollbar-width:none;}
html.papyrus3d .atl-s4 .atl-field--marked .atl-chip{flex:0 0 auto;}
html.papyrus3d .atl-s4 .atl-morebtn{padding:4px 12px;font-size:12px;}
html.papyrus3d .atl-s4 .atl-more{margin-top:0;}
html.papyrus3d .atl-s4 .atl-field-hint{font-size:12px;margin:0;}
/* HODNOTENIE: nezvolené vyblednuté, farba až po ťuku (PawRating); riadok bez škatule, číslo vedľa */
html.papyrus3d .atl-rate{border:0;background:none;padding:0;}
html.papyrus3d .atl-rate-val{font-family:${FONT_UI};font-size:20px;color:color-mix(in srgb,var(--p3d-ink) 40%,var(--p3d-paper));}
html.papyrus3d .atl-rate-val.on{color:var(--p3d-gold-ink);}
/* FOTKY */
html.papyrus3d .atl-file-btn{${P3D_V.paper}${P3D_B3(56, 20)}padding:0 16px;gap:12px;}
html.papyrus3d .atl-file-btn:hover:not(:disabled){border-color:var(--b3-l);color:var(--b3-i);}
html.papyrus3d .atl-photo-thumb{border:2.5px solid var(--p3d-ink);border-radius:16px;box-shadow:var(--p3d-lift);}
html.papyrus3d .atl-photo-thumb.cover{border:2.5px solid var(--p3d-ink);box-shadow:var(--p3d-lift);}
/* PÄTA: Späť = papier, hlavné CTA = lapis, výška 56 */
html.papyrus3d .atl-log-foot{margin:16px;gap:12px;}
html.papyrus3d .atl-nav{gap:12px;}
html.papyrus3d .atl-nav .atl-toggle-btn{${P3D_V.paper}${P3D_B3(56, 20)}flex:0 0 32%;}
html.papyrus3d .atl-log-foot .btn-gold,html.papyrus3d .atl-editor .btn-gold{${P3D_V.lapis}${P3D_B3(56, 20)}width:100%;padding:0 16px;}
html.papyrus3d .atl-log-foot .btn-gold:hover:not(:disabled),html.papyrus3d .atl-editor .btn-gold:hover:not(:disabled){transform:none;background:linear-gradient(180deg,var(--b3-a),var(--b3-b));box-shadow:var(--b3-sh);}
html.papyrus3d .atl-log-foot .btn-gold:active:not(:disabled){${P3D_DOWN}}
html.papyrus3d .atl-log-foot .btn-gold:disabled{opacity:.55;box-shadow:var(--b3-sh);}
/* ZAHODENIE ROZROBENÉHO VÝLETU je červené celé (nevratná akcia) */
html.papyrus3d .atl-abort:not(.atl-abort--ainubis) .atl-abort-quit{--b3-a:color-mix(in srgb,#C8202F 62%,white);--b3-b:#C8202F;--b3-p:#9E1522;--b3-l:var(--p3d-ink);${P3D_B3(48, 16)}color:#fff;padding:0 16px;}
html.papyrus3d .atl-abort:not(.atl-abort--ainubis){border:2.5px solid var(--p3d-ink);border-radius:16px;background:var(--p3d-card);box-shadow:var(--p3d-pera);}
`;

const PALE_LOG_CSS = MAP_SKIN !== 'pale' ? '' : `
  /* ── hlavička kroku ─────────────────────────────────────────────────────────────────── */
  .atl-log-back{background:${P_SOFT};border-color:${P_BORDER};color:${P_INK};}
  .atl-log-back:hover{border-color:${P_EDGE};color:${P_DEEP};background:${T.card};}
  .atl-log-title{color:${P_INK};}

  /* ── krokovník ──────────────────────────────────────────────────────────────────────── */
  .atl-step{color:${P_DIM};}
  .atl-step b{background:rgba(122,90,42,0.45);border-color:${P_BORDER};color:#FFF;}
  .atl-step.done{color:${P_INK};}
  .atl-step.done b{background:#8A5F1E;border-color:#6E4E18;color:#FFF;}
  /* ⚠️ Zlatý tint aktívneho kroku zanikol 28. 8. spolu so zlatým číslom — tento blok je
     v DOM POSLEDNÝ, takže by lapisový tint zo STEP_CSS ticho prebil a krok by ostal
     oranžový presne tam, kde ho Matej videl. Inkoust nesie lapis, nie papyrus. */
  .atl-step.on{${pickTintCSS(LAPIS.edge, PICK_INK.lapis, 0.14)}}
  .atl-step.ok b{background:${PICK};border-color:#1F5C33;color:#FFF;}
  /* Krokovník NAD MAPOU: plná papyrusová výplň, nie priesvitná — nad mapou sa priesvitnosť
     nepoužíva nikdy, čo pod ňou prebliká, robí z lišty neprečítateľný prvok. */
  .atl-steps--onmap{background:linear-gradient(180deg,#F6EAD0,#E9D9AE);border:1.5px solid ${P_EDGE};box-shadow:0 8px 24px rgba(70,45,10,0.35);backdrop-filter:none;-webkit-backdrop-filter:none;}

  /* ── dlaždice výberu aktivity (krok 1) ──────────────────────────────────────────────── */
  .atl-tile{background:linear-gradient(160deg,${T.card} 0%,#F3E4C4 55%,#EAD6A6 100%);border:1px solid ${P_EDGE};box-shadow:${PACK_SHADOW.lift};}
  .atl-tile:hover{background:linear-gradient(160deg,#FFFBF0 0%,#F6E9CF 55%,#EEDCB0 100%);border-color:${P_DEEP};box-shadow:0 0 0 3px rgba(201,154,63,0.26);}
  .atl-tile-label{color:${P_INK};}
  .atl-tile-note{color:${P_DIM};}
  .atl-tile-caret{color:${P_DIM};}
  .atl-tile-tag{color:${P_DEEP};border-color:${P_BORDER};background:rgba(201,154,63,0.12);}
  /* ⚠️ OTVORENÁ DLAŽDICA SA V BLEDOM SKINE NEPREFARBUJE — je LAPISOVÁ zámerne (viď STEP_CSS).
     Do 27. 8. tu stáli tri svetlé prepisy (dlaždica, pásik, tlačidlá); po zmene by z lapisového
     bloku spravili papyrusový a stav by prestal byť vidieť. */
  /* Veta o aktivite je odteraz VETA, nie eyebrow — na papyruse ju číta človek, tak dostane
     plný inkoust. Stlmená (P_DIM) bola správna, kým to bol štítok „Zapisuješ, alebo plánuješ?". */
  /* ⚠️ Popisok v zátvorke si nesie vlastnú farbu (onDarkDim), takže sa NEDEDÍ z tlačidla —
     bez tohto riadku je na papyruse biely na svetlom, teda neviditeľný. Presne tá diera,
     kvôli ktorej sa každý nový prvok s vlastnou farbou musí doplniť aj sem. */

  /* ── polia a ovládanie formulára ────────────────────────────────────────────────────── */
  .atl-field label{color:${P_DIM};}
  .atl-ask{color:${P_INK};}
  .atl-ask-sub{color:${P_DIM};}
  .atl-field-hint{color:${P_DIM};}
  /* Predpona .atl-companions: COMPANION_CSS sa vkladá NESKÔR v DOM, rovnaká váha by prehrala. */
  .atl-companions .atl-msug{background:${P_FIELD};border-color:${P_BORDER};}
  .atl-companions .atl-msug button{color:${P_INK};}
  .atl-companions .atl-msug-av{background-color:${P_SOFT};color:${P_INK};}
  .atl-input,.atl-textarea{background:${P_FIELD};border-color:${P_BORDER};color:${P_INK};}
  .atl-input:focus{border-color:${P_EDGE};}
  .atl-input::placeholder{color:${P_DIM};opacity:.7;}
  .atl-diffbtn{background:${P_SOFT};border-color:${P_BORDER};color:${P_DIM};}
  /* ── VÝBER JE TINT, INKOUST TMAVÝ (Matej 2026-08-26, tretie kolo) ────────────────────
     „výbery chipov budú priesvitné, nie plné farby, aj ďalej pri označovaní náročnosti,
      tagov a podobne."
     Plná zelená sa sem dostala 26. 8. ráno preto, že tint mal SVETLÝ inkoust a na piesku
     zanikol. Chyba nebola v krytí, ale vo farbe písma — pickTintCSS dáva tmavý inkoust
     tej istej farby a plný farebný rám, takže chip drží váhu aj bez plnej výplne. */
  .atl-diffbtn.on{${pickTintCSS(PICK, PICK_INK.green, 0.20)}}
  .atl-toggle-btn{background:${P_SOFT};border-color:${P_BORDER};color:${P_DIM};}
  .atl-toggle-btn.on{background:rgba(201,154,63,0.20);border-color:${P_DEEP};color:${P_INK};}
  .atl-toggle-row > .atl-toggle-btn.on{${pickTintCSS(PICK, PICK_INK.green, 0.20)}}
  .atl-daymode-ask{color:${T.inkWarm};}
  .atl-daymode-link{color:${T.inkWarm};}
  .atl-daycount{color:${T.inkWarm};}
  /* Na papyruse nesie čitateľnosť TMAVÝ inkoust, nie vyššie krytie výplne — to je celý
     dôvod, prečo sa 26. 8. ráno siahlo po plnej farbe a večer sa to vrátilo späť. */
  /* ⚠️ MODRÁ TU DRŽÍ RÁM A INKOUST, NIE VÝPLŇ — a je to zámer locku, nie nedoladenosť.
     Nad piesok (#E8DCBB) sa akákoľvek TMAVÁ farba pri 20 % krytia zmieša na teplú šedú:
     lapis #16307A dá (188,185,178), mapová modrá #2E5FD0 dá (191,193,192) — obe šedé.
     Vyskúšané 27. 8., preto to netreba skúšať znova: hue sa nedá zachrániť odtieňom,
     len vysokým krytím, a plná farba je vyhradená hlavnému CTA (lock 26. 8.). */
  .atl-odyssey{${pickTintCSS(LAPIS.edge, PICK_INK.lapis, 0.20)}}
  .atl-daterange-hint{color:${P_DIM};}
  .atl-journey-link{color:${P_DEEP};}
  .atl-journey-list{border-color:${P_BORDER};}
  .atl-journey-item{background:${P_SOFT};border-color:${P_BORDER};}
  .atl-journey-item:hover{border-color:${P_DEEP};}
  .atl-journey-item.on{background:rgba(201,154,63,0.20);border-color:${P_DEEP};}
  .atl-journey-name{color:${P_INK};}
  .atl-journey-meta{color:${P_DIM};}
  .atl-chip{background:${P_SOFT};border-color:${P_BORDER};color:${P_DIM};}
  .atl-chip.on{${pickTintCSS(PICK, PICK_INK.green, 0.20)}}
  .atl-travel-btn{background:${P_SOFT};border-color:${P_BORDER};color:${P_DIM};}
  .atl-travel-btn:hover{border-color:${P_DEEP};}
  .atl-travel-btn.on{${pickTintCSS(PICK, PICK_INK.green, 0.20)}}
  .atl-check{background:${P_SOFT};border-color:${P_BORDER};color:${P_DIM};}
  .atl-check b{border-color:${P_BORDER};}
  .atl-check.on{${pickTintCSS(PICK, PICK_INK.green, 0.20)}}
  .atl-seats span{color:${P_DIM};}
  .atl-seats b{color:${P_INK};}
  .atl-seats button{background:${P_FIELD};border-color:${P_BORDER};color:${P_INK};}
  .atl-seats button:hover{border-color:${P_DEEP};}
  /* Odistený chip mazania ostáva ČERVENÝ — je to jediná nevratná akcia v toku a farba
     nesie význam, nie štýl. Mení sa len inkoust, aby bol na svetlom čitateľný. */
  .atl-chip--del.armed{background:rgba(206,75,60,0.16);border-color:rgba(176,52,40,0.7);color:#8E2A20;}
  /* Dva rady chipov na papyruse — inkoust musí stmavnúť, inak zbalený rad na piesku zanikne
     (tá istá chyba, ktorá 26. 8. dotlačila výbery k plnej farbe). */
  .atl-morebtn{border-color:${P_BORDER};color:${P_DIM};}
  .atl-morebtn:hover{border-color:${P_EDGE};color:${P_DEEP};}
  .atl-more-body{border-top-color:${P_BORDER};}
  .atl-where{${pickTintCSS(LAPIS.edge, PICK_INK.lapis, 0.14)}}
  .atl-where-btn{color:${LAPIS.ink};}
  .atl-file-btn{background:${P_FIELD};border-color:${P_BORDER};color:${P_INK};}
  .atl-file-btn:hover:not(:disabled){border-color:${P_DEEP};color:${P_DEEP};}
  .atl-photo-thumb{border-color:${P_BORDER};}
  .atl-cover-crop label{color:${P_DIM};}
  .atl-log-hint{color:${P_DIM};}
  .atl-log-error{color:#9E3A22;}
  .atl-dupwarn{background:rgba(201,154,63,0.14);border-color:${P_DEEP};}
  .atl-dupwarn p{color:${P_INK};}
  /* ── V DOKU ŽIADNA DRUHÁ VRSTVA (Matej 2026-08-26) ─────────────────────────────────
     „na prvý pohľad vidno že je to otvorené, aktuálne je pod chipmi a tlačítkami akási
      spodná vrstva čo má inú farbu ako blok…. zmaž to nech má blok jedno pozadie."
     .atl-noteask--bar si podklad ruší už v STEP_CSS (v lište nad mapou by bola škatuľa
     v škatuli), lenže TENTO blok sa vkladá do DOM ako POSLEDNÝ a plošným selektorom
     mu ho vracal (plošný selektor). Preto výnimka — nie nový odtieň, ale žiadny. */
  .atl-noteask:not(.atl-noteask--bar){background:rgba(255,251,240,0.6);border-color:${P_BORDER};}
  .atl-noteask p{color:${P_INK};}
  .atl-restore{background:rgba(255,251,240,0.6);border-color:${P_BORDER};}
  .atl-restore-txt,.atl-restore-name{color:${P_INK};}
  .atl-restore-eyebrow{color:${P_DEEP};}
  .atl-restore-ico{background:${P_DEEP};}
  .atl-restore-meta{color:${P_DIM};}
  .atl-miss > label{color:#9E3A22;}
  .atl-draftwarn{background:rgba(206,75,60,0.12);border-color:rgba(176,52,40,0.8);}
  .atl-draftwarn b{color:#8E2A20;}
  .atl-draftwarn p{color:#6E2419;}
  .atl-rate{background:${P_FIELD};border-color:${P_BORDER};}
  .atl-rate-val{color:${P_DIM};}
  .atl-rate-val.on{color:#8A5F1E;}
  .atl-steps-lock{color:${P_DIM};}
  .atl-expand{color:#8A5F1E;}
  .atl-expand:hover{color:${P_INK};}

  /* ── tlačidlá značiek (krok 2): na papyruse tmavý inkoust, výplň a rám ako pri ostatných voľbách ── */
  .atl-nrow{background:${P_SOFT};border-color:${P_BORDER};color:${P_INK};}

  /* ── potvrdenie odchodu z toku ──────────────────────────────────────────────────────── */
  /* Rozlúčka s AINUBISOM (.atl-abort--ainubis) sa ZÁMERNE nemení: je to jeho vlastný modrý
     povrch, rovnaký ako v konzole, a pale skin mapy naň nesiaha. */
  .atl-abort-scrim{background:rgba(24,14,4,0.55);}
  .atl-abort:not(.atl-abort--ainubis){background:linear-gradient(135deg,${T.card} 0%,#F2E2BD 100%);border:1.5px solid ${P_EDGE};box-shadow:${PACK_SHADOW.panel};}
  .atl-abort:not(.atl-abort--ainubis) h2{color:${P_INK};}
  .atl-abort:not(.atl-abort--ainubis) p{color:${P_DIM};}
  .atl-abort:not(.atl-abort--ainubis) .atl-abort-quit{background:rgba(176,52,40,0.14);border-color:rgba(176,52,40,0.65);color:#8E2A20;}
  .atl-abort:not(.atl-abort--ainubis) .atl-abort-quit:hover{background:rgba(176,52,40,0.26);color:#5E170F;}

  /* ── HLAVNÉ CTA JE LAPIS, NIE ZLATÉ (Matej 2026-08-26: „CTA oprav máme predsa modrú") ───
     ZAPÍSAŤ VÝLET, POKRAČOVAŤ aj HOTOVO v editore príbehu — všetky tri nesú .btn-gold.
     Na papyruse bola zlatá naraz rámom, doskou aj tlačidlom, takže hlavná akcia bola
     najsvetlejší prvok panela a splývala s tým, čo ju drží; to je dôvod, prečo LAPIS
     v redizajne /map vznikol (navGoldSkin.ts: „hlavné CTA"). Zlato ostáva na písme.
     ⚠️ NIE JE TO PORUŠENIE .btn-gold LOCKU — tvar (radius 8, šírka, Cinzel, papyrusový
     rám) sa nemení, mení sa výplň, a to len na bledom PC chrome mapy. Tmavý mobil aj zvyšok
     appky ostávajú zlaté; MAP_SKIN = 'glass' vráti zlatú aj sem. */
  .atl-log-foot .btn-gold,
  .atl-editor .btn-gold{background:${LAPIS.grad};border-color:${LAPIS.deep};color:${LAPIS.ink};box-shadow:${LAPIS_BTN_SHADOW};}
  .atl-log-foot .btn-gold:hover:not(:disabled),
  .atl-editor .btn-gold:hover:not(:disabled){background:${LAPIS.gradHover};box-shadow:${LAPIS_BTN_SHADOW};}

  /* ── lišta posúvania ────────────────────────────────────────────────────────────────── */
  .atl-log-body::-webkit-scrollbar,.atl-tiles::-webkit-scrollbar{width:8px;}
  .atl-log-body::-webkit-scrollbar-thumb,.atl-tiles::-webkit-scrollbar-thumb{background:rgba(179,130,45,0.42);border-radius:999px;}
  .atl-log-body::-webkit-scrollbar-track,.atl-tiles::-webkit-scrollbar-track{background:transparent;}
`;
