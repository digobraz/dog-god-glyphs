// /pack/map — TRIPS surface (Portal). Full-bleed Mapy.cz map + výlety z nahadzovača
// (HERO_TRAILS, generované) a diaľkové cesty (HERO_JOURNEYS, ručné) — pôvodne 28 výletov,
// počet dnes nesú dáta, nie tento komentár. Detail = inline panel
// state (bod 5, iterácia 12); the full-page article lives at the SAME URL
// (/pack/map/:slug) but is now a SEPARATE route component
// (PackTripArticle.tsx, see App.tsx) — this file only ever mounts at the
// slug-less route from iterácia 12 onward.
//
// Ported from the DEV prototype `__TrailsPreview.tsx` — REAL core only (map,
// trip list, filters, detail modal). MOCK launcher/finder, Rebríčky/Eventy,
// Add-trip draw flow and the OSM/Overpass POI layer were left behind (see
// plany/zadanie-pack-portal-trips.md §Čo je REÁLNE vs MOCK).
//
// Iterácia 5 (2026-07-22): top header ZRUŠENÝ. Ľavý blok = FLOATING dark
// panel (margined off top/left/bottom, rounded, gold-pale border) nad
// full-bleed mapou — status riadok (avatar + km/trips/wishlist staty z
// lokálneho walked/fav stavu, BEZ loga) → greeting "Hi X, what are you
// exploring?" → category pills (Trips active, rest dashed/muted, hover
// tooltip) → country select (SVK default) → inline 2-row filters (dropdowny,
// FILTERS popover ZRUŠENÝ) → trip cards (peek scroll). Place-search sa
// presunul z headera na mapu (kompaktný floating box). Bottom nav späť do
// stredu, jeho spodná hrana zarovnaná s panelom (obe bottom:20px). Mobile:
// bottom sheet nezmenené (peek/expand cez handle).
//
// Iterácia 11 (2026-07-22, AllTrails ladenie) — 6 zmien: (1) karty 4:3 foto +
// autor; (2) kruhový ✓ walked-map-filter toggle + ADD TRIP CTA v status
// riadku; (3) top filter riadok zjednotený na borderless, totožné políčka
// (.trp-topfilters wrapper zrušený); (4) klik na kartu/pin → .trp-sidebar má
// teraz 3 mutually-exclusive stavy (LIST/DETAIL/ADD) namiesto priamej
// navigácie — inline DETAIL centrovaný s offsetom (FitBounds paddingTopLeft);
// (5) mobile prerobené na map-first + LIST/MAP toggle + full-width
// liquid-glass header; (6) ADD TRIP flow recyklovaný z AddTrailFlow.tsx
// (haversine, click-to-draw, undo/clear) — pridáva do LOKÁLNEHO session
// state (useState), NIE do Supabase (DB zápis mimo rozsahu, flag nižšie).
// ⚠️ PREKONANÉ: ADD flow žije od kroku 9 v `components/pack/addtrip/` a výlet sa ukladá
// do DB (`pack_trips` cez packStore.ts) — viď `submitAddTripDraft` a `deletePackTrip`.
//
// Iterácia 12 (2026-07-22, AllTrails ladenie #2) — 7 zmien: (1) FitBounds
// offset padding na VŠETKY strany + maxZoom, nech trasa nelezie za
// header/nav; (2) mapový štýl stack → JEDNO kruhové terrain↔satellite
// tlačidlo, Winter preč; (3) trasy/markery ČIERNE bez čísel (marker = pill s
// DiffMark + km), hover/selected gold; (4) inline detail prestavaný — foto
// galéria, ♡ na titulke, rating packy (paw.svg×5), tagy vpravo, Comments +
// „Walked by N" placeholder sekcie; (5) ⤢ expand teraz navigate na SAMOSTATNÚ
// route/stránku (PackTripArticle.tsx), starý `.trp-detoverlay` modal aj
// slug-deep-link kód v TOMTO súbore ZRUŠENÉ (App.tsx routuje `:slug` inam);
// (6) `<DiffMark>` (CSS tvar namiesto emoji) zdieľaný cez
// components/pack/tripShared.tsx; (7) mobile header kompaktnejší, filter
// ikonka = sliders (nie graph).
import { ThinArrow } from '@/components/pack/ThinArrow';
import { reviewFromWalk } from '@/components/pack/trip/tripCommentsData';
import { sizedUrl } from '@/services/cloudinaryService';
import { useTripAuthors } from '@/components/pack/feed/feedData';
import { MyLocIcon } from '@/components/pack/MyLocIcon';
import { usePublishPilgrimLevel } from '@/components/pack/usePilgrimStats';
import { trackPack } from '@/lib/packAnalytics';
import { Fragment, lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { BazaarBrowse, BazaarFilterSheet } from '@/components/pack/bazaar/BazaarBrowse';
import { BazaarMarkers } from '@/components/pack/bazaar/BazaarMarkers';
import { TripCardSlot } from '@/components/pack/TripCardSlot';
import { MapContainer, TileLayer, Polyline, Polygon, Circle, Marker, ScaleControl, useMap, useMapEvent } from 'react-leaflet';
import L from 'leaflet';
import type { LatLngTuple } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { mapyTiles, MAPY_API_KEY, MAPY_BASE, SOS_ON, VET_ER_ON } from '@/lib/env';
import { SosMapLayer } from '@/components/pack/SosMapLayer';
import { track } from '@/lib/analytics';
import { HERO_TRAILS, type HeroTrail } from '@/data/heroTrails.generated';
import { useTrailPaths, fullPathOf } from '@/data/trailPaths';
import { TripGoPanel, TripGoButtons } from '@/components/pack/trip/TripGoPanel';
import { metersPerPixel } from '@/components/geo/geoMath';
import { FogLayer } from '@/components/geo/FogLayer';
import { useFogSource } from '@/components/geo/useFogSource';
import { HERO_JOURNEYS } from '@/data/heroJourneys';
import { GhostJourneyNote } from '@/components/pack/trip/GhostJourneyNote';
import { SVK_BORDER } from '@/data/svkBorder';
import { COUNTRY_BORDERS } from '@/data/countryBorders';
import { trailCountry, flagUrl, flagEmoji } from '@/lib/countryGeo';
import { PackBottomNav, HieroglyphBg, MessagingOverlayHost } from '@/components/pack/PackLayout';
import { PackLoader } from '@/components/pack/PackLoader';
import { SwipePhotos } from '@/components/pack/SwipePhotos';
import { createPortal } from 'react-dom';
import { TopActions } from '@/components/pack/TopActions';
import { PackNotifications } from '@/components/pack/PackNotifications';
import { SosButton } from '@/components/pack/SosButton';
import { TripCreatorPopup } from '@/components/pack/trip/TripCreatorPopup';
import { UnwalkConfirm } from '@/components/pack/trip/UnwalkConfirm';
import { usePackIdentity, type PackIdentity } from '@/components/pack/usePackIdentity';
import { onPublicMap, useMagnetPreview, usePackNavigate, isFreeTrip, useMagnetMemberTrails, MAGNET_FOUNDER, MAGNET_IDENTITY, MagnetAinubisBlock } from '@/components/pack/magnetPreview';
import { HandLock } from '@/components/pack/HandIcons';
import { CHATA_NAHLAD } from '@/lib/chataNahlad';
import { useToast } from '@/hooks/use-toast';
import { useMyDogRights } from '@/lib/dogRights';
import { ToastAction } from '@/components/ui/toast';
import { usePackStoreEpoch } from '@/hooks/usePackStoreEpoch';
import { levelProgress, calculateTripPoints, levelThreshold } from '@/lib/tripPoints';
import type { LevelProgress, TripPointsResult } from '@/lib/tripPoints';
import { tierVars } from '@/lib/packTiers';
import type { TripStat } from '@/components/pack/level/TripReveal';
import { MapCoach, coachMuted } from '@/components/pack/MapCoach';
import { useT, useLang } from '@/i18n/LanguageContext';
import { intlLocale, fmtNum } from '@/i18n/bcp47';
import { ViperAreasLayer } from '@/components/geo/ViperAreasLayer';
import { PoiLayer } from '@/components/geo/PoiLayer';
import { VetLayer } from '@/components/geo/VetLayer';
import { WISH_PLACE_EVENT } from '@/components/geo/PlaceSheet';
import { PACK_THEME, PACK_BOX, FONT_TITLE, FONT_UI, GOLD_BTN, PACK_TOPROW, PAGE_AIR, PACK_R, PACK_SHADOW, PACK_SPACE, PACK_TEXT, GRAB_CSS } from '@/components/pack/packTheme';
import { BackIcon, ExpandIcon, backCircleCSS, backHoverCSS } from '@/components/pack/BackButton';
import { useSheetSwipe } from '@/components/pack/useSheetSwipe';
import { goldFrameCSS, goldPlateCSS, pickTintCSS, PICK_INK, SLAB, LAPIS, LAPIS_BTN_SHADOW, MAP_SKIN, NAV_GOLD, NAV_PILL_SHADOW, NAV_R, PALE_PC_MIN } from '@/components/pack/navGoldSkin';
import { estimateTripMinutes, formatTripTime } from '@/lib/tripTime';
import ainubisFace from '@/assets/ainubis-head.webp';
import { useMyNotePoints } from '@/components/pack/mapnotes/useMyNotePoints';
import { useMyEventCount } from '@/components/pack/events/eventStore';
import {
  ICON, authorOf, AUTHOR_FALLBACK, REGION_OF, regionLabel, diffMarkShape, DiffMark, CrowdMark, RouteMark, TypeMark, DIFF_MARK_CSS, WATER_COLOR, ElevationProfile,
  DIFF_COLOR, TRAIL_LINE, TRAIL_LINE_CSS, TRAIL_SABER_LAYERS, SABER_REST_OPACITY, trailSaberScale, isWaterTrail, coverPos, hasRouteMetrics, tripShareText, pluralKey,
  readLocalTrails, writeLocalTrails, updateLocalTrail, translateLocalTrailDesc, translateLocalTrailName, backfillLocalTrailTranslations, makeTripUrlSlug, tripName, readFavIds, writeFavIds, readWalkedIds, writeWalkedIds,
  ensureWalkedSeeded, FOUNDER_WALKED_JOURNEY_IDS,
  tripPath, tripPathById, tripText, visibleLocalTrails, tripDraftMissing, memberTrailIds, isOdyssey, isGhostJourney, usePackWalked, GHOST_SABER_LAYERS, CLAIMABLE_JOURNEY_IDS } from '@/components/pack/tripShared';
import {
  crowdAggregate, founderDogyptians, seedCrowd, CROWD_EMOJI, CROWD_KEY_TO_CROWD,
  readVotes, writeVotes, readPlans, writePlans, readEvents, writeEvents,
  profileLevelFor, computeCompletion, walkedCountries,
  walkPointsFor, walkRewardBase,
  RATE_PROMPT_POINTS, discoveryBonusFor,
  type TripVote, type TripPlan, type PartnerEvent, type Hazard,
} from '@/components/pack/packCommunity';
import { useCrowdOthers, refreshCrowdOthers } from '@/components/pack/crowdOthers';
import { packStorage, readLocalTrailMeta } from '@/lib/packStore';
import { AinubisBubble } from '@/components/pack/ainubisSheet';
import {
  COMMUNITY_CSS, BigRating, PhotoMetaPills, photoMeta3dCSS, HazardTags, WalkedPopup,
  EventsView,
  type WalkedInput, type WalkReward, type Companion,
} from '@/components/pack/packCommunityUI';
import { PointsPill, POINTS_PILL_CSS } from '@/components/pack/PointsPill';
import { deletePackTrip, attributeDogTrips, setDogTripCrew, clearDogTrip, claimJourney, readMyClaims, translateTripDesc, readTrailOverrides, saveTrailOverride, stashTripPhotos } from '@/lib/packStore';
import { tagWalked, crewHumanIds, inviteWalked, crewInviteIds } from '@/lib/packHumans';
import { placeholderFor } from '@/lib/tripPlaceholder';
import { upsertMyTrip, removeMyTrip, ensureMyTrip } from '@/components/pack/triplist/triplist';
import { SysIcon, SearchMark, sysSrc } from '@/components/pack/SysIcon';
import { WalkedCheck } from '@/components/pack/WalkedCheck';
import { useHideWhileScrolling } from '@/hooks/useHideWhileScrolling';
import { walkRevealPoints } from '@/components/pack/level/walkReveal';
import { supabase } from '@/integrations/supabase/client';
import { planDateLabel, parsePlanDate, planStart } from '@/components/pack/addtrip/planDate'; // TRIPLIST (Slice A) — star popup upserts alongside the existing wishlist plan
// #41 — kto tento výlet vypísal. `useOpenTrips` dá cudzie inzeráty (user_trips),
// `useTripParties` k nim mená (get_trip_party), karta ich vykreslí.
import { useOpenTrips } from '@/components/pack/triplist/useOpenTrips';
import { useTripParties, partyKey, type PartyMember } from '@/components/pack/triplist/useTripParty';
import { PartyMemberCard, PARTY_CARD_CSS } from '@/components/pack/triplist/PartyMemberCard';
// #41 — klik na ikonku tvorcu/účastníka výletu otvorí TÚTO kartu (nestavia sa druhá).
import { TripProfileCard, partyMemberToProfileCardProps } from '@/components/pack/profile/TripProfileCard';
// ADD TRIP flow (krok 9, plany/zadanie-addtrip-flow-2026-07-27.md §15 bod 8) — vytiahnuté z
// tohto súboru do vlastného adresára (§2 zadania). Portal len zapája vstupný popup + oba
// formuláre a konvertuje AddTripDraft → HeroTrail zápis (§3 tam), formuláre samotné sa needitujú.
import type { AddChoice } from '@/components/pack/addtrip/AddTripEntry';
import { onCreate } from '@/lib/createBus';
import { ORIGIN_PARAM, returnTo } from '@/components/pack/createRegistry';
// ZÁPISY DO MAPY (2026-08-20) — parkovisko/výstraha/poznámka od členov + datasetové
// body (`customPoi`), ktoré appka doteraz nikde nekreslila.
// Zadanie: plany/zadanie-zapisy-do-mapy-2026-08-20.md
import { MapNotesLayer, MAP_NOTES_CSS } from '@/components/pack/mapnotes/MapNotesLayer';
import { WishLayer } from '@/components/pack/mapnotes/WishLayer';
import type { WishDraftPoint } from '@/components/pack/mapnotes/AddWish';
import { fetchMyWishes, fetchWishPins, readStoredWishPins, useMyWishCount, wishMatchForTrail, type WishPin } from '@/components/pack/mapnotes/wishData';
import { useMyPlacePostCount } from '@/components/geo/placePosts';
import type { WishAskKind, WishAskReq } from '@/components/pack/mapnotes/WishAsk';
import { WISH_EMOJI, WISH_RIM } from '@/components/pack/mapnotes/markEmoji';
import { dockFitPadding, DOCK_COL_W } from '@/components/pack/mapDockShape';
import { MapAttribution, MAP_ATTR_CSS, mapAttrLiftCSS } from '@/components/pack/mapAttribution';
import { AddMapNotePin, AddMapNotePanel, MapNotePlacing, MapNoteTooFar, ADD_NOTE_CSS, notePanelH } from '@/components/pack/mapnotes/AddMapNote';
import { NOTE_PALETTE_CSS } from '@/components/pack/mapnotes/NotePalette';
import { DeleteButton, DELETE_BUTTON_CSS } from '@/components/pack/DeleteButton';
// Kruhová značka — TÁ ISTÁ geometria ako hrozba/tip vo vrstve zápisov (hlavička circleMark.ts).
import { circleMarkHtml, CIRCLE_MARK_CSS } from '@/components/pack/mapnotes/circleMark';
import { stickerSrc, stickerImg, MAP_STICKERS_ON } from '@/components/pack/mapnotes/mapStickers';
import { waterPlaceOf, shortName, type WaterPlace } from '@/components/pack/mapnotes/waterPlaces';
import { EVENT_RIM, TRIP_TARGET_EMOJI, eventEmoji, FONT_EMOJI } from '@/components/pack/mapnotes/markEmoji';
import { useMapNotes } from '@/components/pack/mapnotes/useMapNotes';
import { gradeTrail, gradeRank } from '@/lib/tripGrade';
import { useMapClickPoint, MIN_ZOOM_FOR_NOTE, LONG_PRESS_CSS } from '@/components/pack/mapnotes/useLongPressPoint';
import { MapPlaceCursor, MAP_NOTE_CURSOR_CSS } from '@/components/pack/mapnotes/MapNoteCursor';
import { nearestTrailId, canAddParkingAt, noteBelongsToTrail, parkingForTrail } from '@/components/pack/mapnotes/mapNotesGeo';
import { GROUP_KINDS, defaultRadius, type NoteGroup, type NoteKind, type TickDisease } from '@/components/pack/mapnotes/mapNotesData';
import { TRAVEL_EMOJI } from '@/components/pack/addtrip/addTripModel';
import { TRIP_HOLD_MIN_ZOOM } from '@/components/pack/addtrip/addTripModel';
import type { AddTripDraft, TripState } from '@/components/pack/addtrip/addTripModel';
import { clearTripNotes, readTripNotesForSession, writeTripNotes, missingOnTrail, type TripNoteRef } from '@/components/pack/addtrip/addTripModel';
import { savedGeometry } from '@/components/pack/addtrip/addTripModel';
import { devSyncLocalTrips } from '@/lib/devTripSync';
// EVENT formulár (krok 3, plany/zadanie-eventy-2026-08-06.md §4) — vedľa ADD TRIP, vlastný
// adresár. Od 25. 9. 2026 (vlna 2) číta aj píše DB cez `eventStore.ts` — dovtedy localStorage,
// takže podujatie videl len autor.
import type { AddEventOutcome } from '@/components/pack/events/AddEvent';
import type { AddEventDraft, EventKind } from '@/components/pack/events/eventModel';
import { useEvents, saveEvent, type EventItem } from '@/components/pack/events/eventStore';
// zoznam eventov v ľavom paneli + piny na mape (krok 5, plany/zadanie-eventy-2026-08-06.md §9
// krok 5) — dovtedy sa event po uložení nikde nezobrazoval (formulár aj store boli hotové,
// panel ostal viazaný len na TRIP vetvu).
import { EVENTS_LIVE, PLANNING_LIVE, WISHES_LIVE, APP_NEW, BAZAAR_ON } from '@/lib/packFlags';
import { TRIP_CATEGORIES, ACT_TAG_EMOJI, ACT_TO_CATEGORY, CHIP_BY_ID, DATA_TAG_TO_UI, TAG_EMOJI, TAG_I18N, categoriesOf, chipsOf, isInCategory, primaryCategoryOf, type TripCategoryId } from '@/components/pack/tripCategories';
import { AvatarRing, AV_D, AV_D_HEAD, photoAt } from '@/components/pack/AvatarRing';
import { PilgrimBadge, RANK_BADGE_CSS } from '@/components/pack/profile/rankBadge';
import { firstNameFrom } from '@/lib/pilgrimName';
import { IS_APP } from '@/lib/isApp';

/* ── SŤAHUJE SA AŽ PO KLIKNUTÍ (audit /pack/map B7, 26. 9. 2026) ─────────────────────────
   Sprievodca výletu (AddTripLog + GeometryPicker ≈ 470 KB zdroja), podujatia, reveal po zápise,
   komentáre a panely prianí sa na otvorenie mapy nepotrebujú, a kým boli statické, niesol ich
   chunk PackMap celé. Vstupný panel `AddTripEntry` sa predhrieva v PackLayout.tsx
   (`loadAddTripEntry`), takže PRIDAŤ nečaká. Hranica <Suspense> stojí pri každom mieste
   zvlášť s `fallback={null}` — jedna spoločná by pri sťahovaní skryla celú mapu. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- ten istý tvar ako `lazy<T extends ComponentType<any>>` v typoch Reactu; `never` by zahodil typy props
const lazyNamed = <K extends string, M extends Record<K, React.ComponentType<any>>>(load: () => Promise<M>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const loadAddTripLog = () => import('@/components/pack/addtrip/AddTripLog');
const AddTripLog = lazyNamed(loadAddTripLog, 'AddTripLog');
const AddTripEntry = lazyNamed(() => import('@/components/pack/addtrip/AddTripEntry'), 'AddTripEntry');
const AddEvent = lazyNamed(() => import('@/components/pack/events/AddEvent'), 'AddEvent');
const EventsPanel = lazyNamed(() => import('@/components/pack/events/EventsPanel'), 'EventsPanel');
const TripReveal = lazyNamed(() => import('@/components/pack/level/TripReveal'), 'TripReveal');
const LevelPanel = lazyNamed(() => import('@/components/pack/level/LevelPanel'), 'LevelPanel');
const TripComments = lazyNamed(() => import('@/components/pack/trip/TripComments'), 'TripComments');
const AddWish = lazyNamed(() => import('@/components/pack/mapnotes/AddWish'), 'AddWish');
const WishAsk = lazyNamed(() => import('@/components/pack/mapnotes/WishAsk'), 'WishAsk');

const GOLD = '#C99A3F';
const INK = '#1F1A0E';

// ── PRSTENEC POSTUPU OKOLO AVATARA (Matej 2026-08-28, výber z nákresu ────────
// `plany/nakres-map-putnik-2026-08-28.html`, variant `frame:'prog'` + `lvl:'notch'`)
//
// Geometria (AV_D/priemer, prstenec, fotka 34px) sa od 22. 9. 2026 počíta na JEDNOM
// mieste — `@/components/pack/AvatarRing` (dovtedy tu bola druhá kópia rovnakých čísel
// popri `PackIdentityBar.tsx`; presne tak sa raz rozišla 5. 8. 2026). `AV_D` sa tu dováža
// len na CSS šírku obalu (`.trp-avwrap`); samotný kruh+fotku+odznak kreslí `<AvatarRing>`
// v `renderIdentity()` nižšie. Skin (farby, lem, klik na PÚTNIK/level panel) ostáva TU —
// to je vlastnosť POVRCHU `/map`, nie geometrie.
const T = PACK_THEME;

// Typografický poriadok (FONT_TITLE = identita, FONT_UI = dáta/eyebrow/chipy) žije
// v packTheme.ts vedľa farebných tokenov — pravidlá a dôvody sú tam.
const PANEL_W = DOCK_COL_W; // .trp-sidebar width — used to offset the inline-detail fitBounds
// ROZLOŽENIE PC AKO AINUBIS (Matej 5. 10. 2026: „rozšíril lavý panel tak aby horný nav bol na
// pravej strane celkom pri kraji… vrstvy mapy atď posunieme dolu pod crowd"). Panel 440 → 480
// (= AINUBIS `--akv-panel`), lišta ide k pravému okraju a ovládanie mapy stojí POD ňou.
// Výška lišty sa RÁTA, nemeria: pás identity 96 + medzera 10 + rad hľadania 42.
// ── VRSTVENIE PONÚK NAD MAPOU (9. 11. 2026) ──────────────────────────────────────────────────────────
// Okno Vrstvy sa schovávalo za tlačidlo Zoznam a štítok Mapy.com: ovládače mapy (`.trp-ctlstack`) majú z 800 a ich okno
// je dieťa v TOM istom kontexte, takže ho prebil každý súrodenec nad ním (Zoznam 900, atribúcia 800 neskôr v DOM).
// PRAVIDLO: ponuka nad mapou sa NEKRESLÍ vnútri vrstvy mapy (stacking kontext z 0) — okno ide cez portál do `.trp-root`
// a z-index berie z `MAP_Z.popup`; ponuka v hlavičke zdvihne nositeľa na `MAP_Z.host` cez `:has()` (APP_NEW_CSS).
// Číslo mimo tejto stupnice do z-indexu prvkov mapy nepíš.
const MAP_Z = { controls: 800, bar: 900, host: 920, popup: 1300 } as const;
const MAP_EDGE = 20;
const TOPBAR_BOTTOM = MAP_EDGE + 96 + 10 + 42;
// Fotka karty v zozname drží výšku, akú mala pri paneli 480 (karta 422 × 4:3 = 316). Širší panel
// (552) ide do ŠÍRKY fotky, nie do výšky — inak by na okne 724 px bolo vidno len jednu kartu.
const CARD_PHOTO_H = 316;
// Matej 2026-07-27 („pozri ako sa pri zúžení obrazovky správa mapa"): desktop layout
// (floating panel 440px + topbar NA mape) potrebuje reálne ~1024px+. Pod tým ostával
// topbaru pás cca 100–340px, takže sa status riadok aj filtre lámali do stĺpca a liezli
// na mapu. Mobilný map-first layout preto beží až po 1023px (tablet naportrét ho dostane
// tiež) a medzi 1024–1400px je kompaktný desktop (užší panel, skrátené labely).
// MUSÍ sedieť s `@media (max-width:1023px)` v CSS nižšie.
const MOBILE_BP = 1023;
// 🗺️ VEREJNÁ MAPA `/map` NA PC = ROZLOŽENIE APPKY (Matej 11. 11. 2026, variant A). Verejná mapa sa otvára vo VLASTNEJ
// karte (planétka na webe /app), preto stačí rozhodnúť pri načítaní modulu: mobilné pravidlá sa vtedy vložia bez media
// query a desktopové vypadnú. Pre každého iného je výsledné CSS doslova to isté ako pred zmenou (žiadna kópia pravidiel).
const FORCE_M = onPublicMap();
const mobCSS = (mq: string, css: string) => (FORCE_M ? css : `@media ${mq}{${css}}`);
const pcCSS = (mq: string, css: string) => (FORCE_M ? '' : `@media ${mq}{${css}}`);
// Zoznam na verejnej mape: od 1024 px PEVNÝ panel vľavo (šírka PANEL_W, s ňou ráta aj rámovanie mapy), prepínač zmizne;
// 768–1023 px sa otvára prepínačom ako panel nad mapou.
const FORCE_M_PC_CSS = `@media (min-width:768px){
  .trp-root.mlist-active .trp-mapregion{display:block;}
  .trp-root .trp-mlist{inset:auto;left:16px;top:calc(var(--trp-mheader-h,159px) + 8px);bottom:16px;width:440px;padding:12px 12px 32px;border-radius:16px;overflow-x:hidden;}
  html.papyrus3d .trp-root .trp-mlist{padding-top:12px;}
}
@media (min-width:1024px){
  /* Matej 11. 11.: panel cez celú výšku, zapustený k ľavému okraju, plný (mapa nesmie presvitať zboku ani zospodu),
     s poriadnym okrajom; hlavička len nad mapou vpravo od neho. */
  .trp-root .trp-mlist{display:block;inset:0 auto 0 0;width:${PANEL_W}px;padding:16px 16px 32px;border-radius:0;z-index:950;box-sizing:border-box;}
  html.papyrus3d .trp-root .trp-mlist{padding-top:16px;background:var(--p3d-paper);background-image:var(--p3d-card);border-right:3px solid var(--p3d-gold);box-shadow:2px 0 0 var(--p3d-ink),8px 0 18px var(--p3d-sh);}
  .trp-root .trp-mtoggle{display:none;}
  /* VARIANT A (Matej 11. 11., nákres plany/nakresy/web-map-pc-2026-11-11): hlavička = levitujúci panel vpravo hore.
     Bez prepínača Výlety/Podujatia a bez SOS/správ/zvončeka; fotky 2×, planétka väčšia, pes menší; km · výlety · krajiny;
     Štatistiky · lupa · filter. Tlačidlá mapy (vrstvy, zoom, poloha) idú POD panel. */
  html.papyrus3d .trp-root .trp-mheader{left:auto;right:16px;top:16px;width:auto;max-width:calc(100% - ${PANEL_W + 32}px);flex-direction:row;flex-wrap:nowrap;align-items:center;gap:16px;padding:12px 16px 12px 24px;border:3px solid var(--p3d-gold);border-radius:16px;box-shadow:0 0 0 2px var(--p3d-ink),0 7px 0 2px var(--p3d-gold-solid),0 13px 18px var(--p3d-sh);-webkit-mask-image:none;mask-image:none;}
  html.papyrus3d .trp-root .trp-mheader-cats,html.papyrus3d .trp-root .trp-mheader .trp-headright{display:none!important;}
  html.papyrus3d .trp-root .trp-mheader-status{flex:none;height:auto;top:0;display:flex;align-items:center;gap:16px;}
  html.papyrus3d .trp-root .trp-mheader-status .trp-midentity{flex:none;width:auto;height:84px;display:flex;align-items:center;gap:24px;}
  html.papyrus3d .trp-root .trp-mheader-status .trp-avs{position:relative;inset:auto;flex:none;width:104px;height:84px;display:block;}
  html.papyrus3d .trp-root .trp-mheader-status .trp-av{top:4px;width:80px;height:80px;border-width:3px;box-shadow:0 0 0 2px var(--p3d-ink),0 3px 0 2px var(--p3d-ink);}
  html.papyrus3d .trp-root .trp-mheader-status .trp-avs .trp-avd{left:62px;top:50px;width:36px;height:36px;border-width:2px;}
  html.papyrus3d .trp-root .trp-mheader-status .trp-midentity--app .rk{--s:64px;left:48px;top:-18px;width:80px;height:68px;}
  html.papyrus3d .trp-root .trp-mheader-status .rk .nb{font-size:24px;}
  html.papyrus3d .trp-root .trp-mheader-status .trp-midentity-txt{display:flex;align-items:center;}
  html.papyrus3d .trp-root .trp-mheader .trp-mstats2{display:none;}
  html.papyrus3d .trp-root .trp-mheader .trp-pcstats{display:flex;align-items:center;gap:16px;white-space:nowrap;}
  html.papyrus3d .trp-root .trp-mheader .trp-pcstats>span:not(.trp-pcsep){display:flex;flex-direction:column;align-items:center;line-height:1.05;}
  html.papyrus3d .trp-root .trp-mheader .trp-pcstats b{font:400 24px 'LT Museum',serif;color:var(--p3d-ink);}
  html.papyrus3d .trp-root .trp-mheader .trp-pcstats i{font:600 12px 'Space Grotesk',sans-serif;font-style:normal;letter-spacing:.14em;text-transform:uppercase;color:var(--p3d-gold-ink);}
  html.papyrus3d .trp-root .trp-mheader .trp-pcsep{display:block;width:2px;height:40px;background:var(--p3d-gold);}
  html.papyrus3d .trp-root .trp-mheader .trp-mstatsbtn,html.papyrus3d .trp-root .trp-mheader .trp-mlupa.pk-b3{width:48px;height:48px;padding:0;display:grid;place-items:center;}
  html.papyrus3d .trp-root .trp-mheader .trp-mstatsbtn img{width:28px;height:28px;}
  html.papyrus3d .trp-root .trp-mheader-row2{display:flex;align-items:center;gap:8px;flex:none;}
  html.papyrus3d .trp-root .trp-ctlstack{top:156px;}
  /* Filter sa vysunie POD panel v jeho šírke, nie cez celé okno (Matej 11. 11.). Šírku a spodok panela meria efekt pcPanel. */
  html.papyrus3d .trp-msheet{left:auto;right:16px;bottom:auto;top:calc(var(--trp-hd-b,140px) + 16px);width:var(--trp-hd-w,640px);max-height:calc(100vh - var(--trp-hd-b,140px) - 32px);border:3px solid var(--p3d-gold);border-radius:16px;box-shadow:0 0 0 2px var(--p3d-ink),0 7px 0 2px var(--p3d-gold-solid),0 13px 18px var(--p3d-sh);}
  html.papyrus3d .trp-msheet .trp-msheet-top .pk-grab,html.papyrus3d .trp-msheet .pk-grab{display:none;}
}`;


// (bod 4) so the selected trail centers in the map area actually visible next to the panel.

// journeys (multi-day) + hikes zdieľajú ten istý zoznam/mapu — journey je len HeroTrail
// s navyše `journey` blokom, takže sa spracúva rovnako (path, region, acts, filter).
const ALL_TRIPS_STATIC: HeroTrail[] = [...HERO_JOURNEYS, ...HERO_TRAILS];
// Founder walked default (Matej 2026-07-24): všetky nahodené (čierne, non-journey) trasy sú prejdené
// + z červených journeys len SNP a Poloniny. Zoznam sa raz seedne do walked setu (ensureWalkedSeeded).
const DEFAULT_WALKED_IDS: string[] = [
  ...HERO_TRAILS.map((t) => t.id),
  ...FOUNDER_WALKED_JOURNEY_IDS.filter((id) => ALL_TRIPS_STATIC.some((t) => t.id === id)),
];
// Stred Slovenska — štart mapy pred prvým rámovaním (FitBounds ho hneď prepíše) a zemepisná
// šírka pre hrúbku pásu územia. Do 26. 9. 2026 sa počítal ako prostredný bod ZO VŠETKÝCH trás
// (~40 000 bodov sploštených pri každom načítaní) a vychádzal náhodne na Malé Karpaty.
const CENTER: LatLngTuple = [48.7, 19.5];
// TRIPSTATS Slice A (bod 3, Matej 2026-07-23) — add-trip z pohoria: stred pohoria = stred path
// prvého tripu v ňom čo má nakreslenú trasu (guard proti path=[] tripom, viď bod 6 vyššie).
// Fallback = stred SR, keď región nemá žiadny trip s trasou (nemalo by nastať, ale ?add= je
// URL vstup — nedôverovať mu naslepo).
function regionCenter(region: string): LatLngTuple {
  const trail = ALL_TRIPS_STATIC.find((tr) => tr.region === region && tr.path.length > 0);
  if (trail) return trail.path[Math.floor(trail.path.length / 2)];
  return [48.7, 19.5];
}

// ── Jednorazová migrácia: zmaže 3 fiktívne seed eventy (Matej 2026-08-03: „začíname so
// všetkým do nuly"). `mockEventsSeed()` (packCommunity.ts, commit 45dc14b) generovala presne
// tri eventy s pevným id `seed-event-0`/`seed-event-1`/`seed-event-2` a vymyslenými hostmi
// („Zuzka & Bady" / „Martin & Cézar" / „Lucia & Lola") — tie sa pri prvom otvorení appky
// natrvalo zapísali do localStorage `trp-events-v2` (writeEvents efekt nižšie v komponente).
// Odstránenie seedu z packCommunity.ts uložený stav samo nevyčistí.
// Rozlíšenie od reálnych eventov je spoľahlivé: partner-ad aj plan-open flow (nižšie v tomto
// súbore) generujú id `ad-${nowMs}-${tripId}` resp. `plan-event-${now}` — nikdy `seed-event-N`.
// Filter teda maže PRESNE tie tri id, nič iné sa nezmestí do zoznamu → žiadny reálny event sa
// nezmaže. Guard flag (rovnaký vzor ako `migrateRenamedTripIds` v tripShared.tsx) zaisťuje, že
// beží raz — ak by si niekto v budúcnosti eventy s takým id vytvoril ručne (nemal by), migrácia
// ich už znova nespustí.
const SEED_EVENT_IDS = new Set(['seed-event-0', 'seed-event-1', 'seed-event-2']);
const EVENTS_SEED_MIGRATED_KEY = 'trp-events-seed-migrated-v1';
function migrateSeedEvents(): void {
  try {
    if (packStorage.getItem(EVENTS_SEED_MIGRATED_KEY)) return;
    const stored = readEvents();
    const cleaned = stored.filter((ev) => !SEED_EVENT_IDS.has(ev.id));
    if (cleaned.length !== stored.length) writeEvents(cleaned);
    packStorage.setItem(EVENTS_SEED_MIGRATED_KEY, '1');
  } catch { /* private mode / quota — non-fatal, appka beží aj bez migrácie */ }
}
// Beží pri načítaní modulu, teda PRED prvým `readEvents()` v useState inicializátore nižšie —
// inak by prvý render ešte videl staré fiktívne eventy.
migrateSeedEvents();

/**
 * Podpis pod názvom výletu.
 *
 * ⚠️ BEZ PSA (Matej 2026-08-26: „nahodený výlet bude menším a len meno majiteľa, ako aj
 * fotka… bez psa"). Do teraz tu stáli DVA prekryté kruhy — zástupná silueta psa a iniciála
 * majiteľa. Silueta bola pri každom výlete tá istá kresba, teda nehovorila, ktorý pes tam bol;
 * niesla len to, že pes existuje, čo v appke o psoch nie je informácia. Zostáva jeden kruh:
 * ten, ktorý naozaj identifikuje konkrétneho človeka.
 * 🔁 23. 11. 2026 FOTKA AUTORA (Matej: „tam musí byť ikonka … fotka autora", nie oranžový krúžok s písmenom):
 * členský výlet berie fotku z `feed_trip_authors` (ten istý zdroj ako karta výletu vo FEEDe), katalógový
 * výlet („Hekthor & Matej") nesie fotku zakladateľa. Iniciála ostáva len ako záloha, keď autor fotku nemá.
 */
function AuthorAvatars({ author, size, photo }: { author: string; size: number; photo?: string | null }) {
  const t = useT();
  const pairStyle = { '--trp-av-size': `${size}px` } as React.CSSProperties;
  const img = photo ? sizedUrl(photo, 80) || photo : author === AUTHOR_FALLBACK ? FOUNDER_AUTHOR_PHOTO : null;
  return (
    <span className="trp-avatarpair" style={pairStyle}>
      {img
        ? <span className="trp-avatarcircle" title={author} style={{ backgroundImage: `url('${img}')` }} />
        : <span className="trp-avatarcircle trp-avatarcircle--placeholder" title={t('pack.map.authorOwnerPlaceholder')}>
            {author.charAt(0).toUpperCase()}
          </span>}
    </span>
  );
}
/** Fotka zakladateľa pre katalógové výlety (orez z `about-matej.webp`, 96 px). */
const FOUNDER_AUTHOR_PHOTO = '/images/autor-matej.webp';

// bez náročnosti (vodná plocha, viď isWaterTrail) → radí sa na koniec bez ohľadu na smer
// (Easiest aj Hardest), nie na 'Hard' pozíciu ako predtým fabrikovaný fallback 'Moderate' robil.
const diffRank = (d?: string) => (d === 'Easy' ? 0 : d === 'Moderate' ? 1 : d === 'Hard' ? 2 : d === 'Odyssey' ? 3 : 4);
// Ruch (crowd) → poradie pre zoradenie „od najkľudnejšieho" (Matej 2026-08-22). Hodnota bez
// ruchu ide NASPODOK (4), nie na začiatok — neznáme nie je to isté ako ľudoprázdne.
const crowdRank = (c?: string | null) => (c === 'Empty' ? 0 : c === 'Calm' ? 1 : c === 'Busy' ? 2 : 4);

// Haversine — rovnaký algoritmus ako AddTrailFlow.tsx (recyklované, nie importované:
// Portal ADD flow stavia lokálny-session HeroTrail, nie `trails` DB riadok, tak si
// nesie vlastnú kópiu namiesto zdieľania so submit-to-Supabase komponentom).
function haversineM(a: LatLngTuple, b: LatLngTuple): number {
  const R = 6371000;
  const [lat1, lng1] = a;
  const [lat2, lng2] = b;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}
function totalDistanceM(points: LatLngTuple[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += haversineM(points[i - 1], points[i]);
  return Math.round(sum);
}

// geo kaskáda (Matejov feedback bod 4, iterácia 7): Country(SVK) → Región(West/Center/East) →
// Pohorie (tr.region, napr. "Malé Karpaty"). REGION_OF (import z tripShared, iterácia 12 bod 6 —
// zdieľané s PackTripArticle) mapuje pohorie na macro-región — zatiaľ len Malé/Biele Karpaty =
// West (jediné pohoria v dátach), Center/East čakajú na budúce tripy.
const MACRO_REGIONS: Array<'West' | 'Center' | 'East'> = ['West', 'Center', 'East'];

// crowd (navštevovanosť) je reálne pole z nahadzovača — SK hodnoty na disku, EN label na UI.
// Iterácia 6: "na prvý pohľad" labely (Matej) — Ľudoprázdne=Remote (najmenej preplnené) →
// Pokojné=Calm → Rušné=Popular (najviac preplnené).
// D2 (LOCKED 2026-07-24): Vibe → Crowd/Ruch, hodnoty Empty · Calm · Busy. Kľúč = SK dáta
// z nahadzovača (`trail.crowd`), takže žiadna migrácia; poradie = od najkľudnejšieho.
// ⚠️ 24. 8. 2026 z toho vypadli EMOJI a stal sa z toho holý zoznam. Bola to DRUHÁ kópia
// `CROWD_EMOJI` (`packCommunity.ts`) — a mŕtva: obe miesta, ktoré ju čítajú, berú len KĽÚČ
// (`([sk]) =>`) a text si ťahajú z `pack.map.crowdLabel.*`. Kým tu tie emoji ležali, matrica
// značiek ich nevidela (číta `packCommunity.ts`) a po prvej zmene by filter ukazoval iné
// emoji než tá istá hodnota vo formulári.
const CROWD_DATA_KEYS = ['Ľudoprázdne', 'Pokojné', 'Rušné'] as const;

// Stupne náročnosti v poradí. Doteraz boli rozpísané ako štyri <option> v JSX; filtru stačí
// zoznam, značku ku každému dokreslí DiffMark.
const DIFF_KEYS = ['Easy', 'Moderate', 'Hard', 'Odyssey'] as const;

// Aktivita taxonómia — lokálna kópia z __TrailsPreview.tsx (id/label/emoji), Portal je
// izolovaný od toho dev-only prototypu. Iterácia 7 (Matejov feedback bod 2): tag vocabulary
// je teraz JEDEN univerzálny rad, nezávislý od vybranej aktivity — TRIP_ACTIVITIES preto už
// nenesie vlastné tagy (predtým per-activity scoping, zrušené).
const TRIP_ACTIVITIES: { id: string; label: string }[] =
  TRIP_CATEGORIES.map((c) => ({ id: c.id, label: c.label }));
// ── TRI KATEGÓRIE, JEDEN ZDROJ (2026-08-31) ─────────────────────────────────────────────
// Sedem aktivít sa zlúčilo do troch kategórií (HIKE · VISIT · SPORT — CHILL a EXPLORE
// splynuli do VISIT) a zoznam sa presťahoval do `components/pack/tripCategories.ts` — spolu
// s tým, ktoré staré hodnoty `acts` do ktorej kategórie patria a ktoré chipy k nej patria.
// Tu už nesmie stáť druhá kópia: do 27. 8. boli štyri a stihli sa rozísť v emoji.
//
// 🔴 FILTER ČÍTA VŠETKY KATEGÓRIE VÝLETU, NIE LEN JEHO IDENTITU (Matej 2026-08-27).
//    „ak dá človek vo filtri nocľah, vyhľadá mu aj HIKE, kde je tag aj CHILL aktivity."
//    Preto sa nižšie porovnáva cez `isInCategory(tr.acts, …)` a NIE cez jednu hodnotu:
//    túra s piknikom je na karte HIKE, ale pod filtrom VISIT sa MUSÍ nájsť. Bez toho by
//    na 81 seed výletoch ostal VISIT chudobný — 19 piknikov a 7 z 8 nocľahov leží na výlete,
//    ktorý je zároveň túra. Prečo tam tá karta je, povie dvojica odznakov v `renderTripCard`.
// ⚠️ ALIAS, NIE DRUHÁ TABUĽKA (2026-09-02). `ACT_TAG_EMOJI` kategórie už spreaduje samo,
// takže tunajší rozšírený zápis dával presne tú istú mapu — len budil dojem, že sa niekde
// dopĺňa. Meno ostáva kvôli volajúcim nižšie.
const ACT_EMOJI: Record<string, string> = ACT_TAG_EMOJI;
// Čo sa zapíše novému výletu do `tr.acts` — staré hodnoty ('picnic', 'skating'…) v datasete
// ostávajú a kategórie ich čítajú ďalej (`TripCategory.acts`), nemigruje sa nič.
const ACT_DATA_ID: Record<string, string> = Object.fromEntries(TRIP_CATEGORIES.map((c) => [c.id, c.dataId]));

// Tag vocabulary UPRATANÝ na presne 8 univerzálnych tagov (Matejov feedback bod 2, iterácia 7).
// TAG_VOCAB = poradie zobrazenia v UI. DATA_TAG_TO_UI mapuje reálne tr.tags[] hodnoty na tento
// vocabulary (stream/river → River, lake/reservoir → Lake/Reservoir, ostatné 1:1); hodnoty bez
// mapovania (napr. "Embankment", "In the middle of nature") sa nezobrazujú ako chip a nefiltrujú
// — nefabrikuje sa nový dátový tag, len sa neponúka chip preň.
// F1 (Matej 2026-07-24): „Doplniť povrchy (surfaces) do tagov — chýbajú." Doteraz bol z troch
// povrchov v chipoch len Asphalt, takže trip označený v nahadzovači ako Forest path / Rocky sa
// podľa povrchu nedal vyfiltrovať. Poradie: najprv scenéria, potom POVRCH (posledné tri).
// Pozn.: `Forest` (scenéria z tr.tags) ≠ `Forest path` (povrch z tr.surface) — sú to dve polia.
// PROSTREDIE (Matej 2026-07-25): „je to pre paddleboard aby ľudia vedeli že budú na vode
// v prírode alebo niekde na priehrade bez lesov okolo… ak človek filtruje sup/swim a potom sa
// zobrazí že či je to lesná voda alebo nejaké vodné dielo na rovine". S Crowd to nesúvisí —
// Crowd = koľko ľudí, prostredie = v čom to je. Tieto tri hodnoty v dátach nesie presne 9
// tripov a všetky sú paddleboard; boli to ich JEDINÉ tagy, takže bez chipu boli neviditeľné
// aj nefiltrovateľné (a vodné plochy kvôli prázdnemu tagSetu obchádzali tag filter).
// 🔴 Labely = doslova hodnoty z dát, nič som nepremenoval — kratšie názvy sú na Matejovi.
// Matej 2026-07-26: „In the middle of nature" AJ „In the middle of nowhere" preč — obe boli
// PROSTREDIE catch-all chipy (2026-07-25), zbytočné vedľa Forest/Lake/River scenérie.
// Matej 2026-07-27: 'Embankment' preč.
// TIEŇ (Matej 2026-08-24): „do TAGOV pridajme Tieň… je to pre psíčkara podstatné." Dve hodnoty,
// nie škála — pes buď má kam uhnúť pred slnkom, alebo nemá.
// ⚠️ 78 existujúcich výletov tento tag NEMÁ a nedostane ho. Prázdno tu znamená „nikto to
// nezapísal", nie „bez tieňa" — dopísať ho odhadom by z datasetu spravilo klamára.
const TAG_VOCAB = [
  'Mountains', 'Forest', 'Lake/Reservoir', 'River', 'View', 'Meadow', 'Sunset', 'Shade', 'No shade', 'Unique',
  'Forest path', 'Asphalt', 'Rocky',
] as const;
// POVRCH je podmnožina TAG_VOCAB, nie samostatné pole hodnôt (Matej 2026-08-28: „tagy povrchu
// dať do riadku vedla aktivity na dropdown = skonsolidujeme o jeden riadok"). Filtruje sa
// ďalej cez `heroTags`, takže sa nemení ani logika filtra, ani dáta — mení sa len OVLÁDAČ:
// tri chipy zo spodnej mriežky sa presťahovali do rozbaľovačky vedľa aktivity.
// ⚠️ Zdroj je `SURFACE_TAG_MAP` (dátové kľúče → UI názvy), nie druhý ručný zoznam; keby pribudol
// štvrtý povrch, objaví sa v rozbaľovačke sám. (Do 26. 9. 2026 to tvrdil komentár, no stál tu
// ručný zoznam — odteraz sa naozaj odvodzuje.)
// tr.surface[] → chip. Všetky tri hodnoty z SURFACE_VOCAB (nahadzovač) majú teraz svoj chip,
// aby sa dalo filtrovať podľa toho, čo sa dá zadať (F1 2026-07-24). `forest` už NEsplýva so
// scenérickým tagom `Forest` — sú to dve rôzne veci (les okolo vs. lesná cesta pod nohami).
const SURFACE_TAG_MAP: Record<string, string> = { forest: 'Forest path', asphalt: 'Asphalt', rocky: 'Rocky' };
const SURFACE_TAGS: string[] = Object.values(SURFACE_TAG_MAP);
const IS_SURFACE = new Set<string>(SURFACE_TAGS);
// ⚠️ `TAG_EMOJI` a `TAG_I18N` sa presťahovali do `tripCategories.ts` (2026-09-02). Stáli tu
// aj v `PackTripArticle.tsx` a rozišli sa: tunajšia kópia nepoznala dátový tag `Lake`, takže
// 13 z 81 výletov malo na karte chip bez emoji a s nepreloženým anglickým slovom.

// Per-aktivita placeholder fotky (Cloudinary pack/placeholders, webp). Kľúč = ACT_DATA_ID
// (hike/journey/picnic/overnight/skating/paddleboard). Použité pre tripy bez vlastnej fotky

// ── DVE KVAPKY ZANIKLI, OSTAL JEDEN KRUH (Matej 2026-08-22) ────────────────────────────────
// Do 22. 8. tu stáli vedľa seba RUŽOVÁ kvapka (cieľ plánovaného výletu, 24. 7.) a ZLATÁ kvapka
// (podujatie, 6. 8.) — dva tvary pre to isté „tu sa niekto s niekým stretne", a od zrušenia
// legendy (3. 8.) bez čohokoľvek, z čoho by sa dal rozdiel odvodiť.
//
// Teraz obe hovoria rečou zvyšku mapy: biely kruh + MODRÝ lem = skupina „stretnutie",
// emoji vnútri = podtyp. Presne to isté delenie ako pri hrozbách (červený lem) a tipoch
// (zelený). Geometria kruhu má JEDEN zdroj — `circleMark.ts`, nie kópiu v tomto súbore.
//
// ⚠️ `iconSize`/`iconAnchor` sa zámerne NEUVÁDZAJÚ: kruh je súmerný a centruje sa CSS
// transformom, takže jeho stred sedí na súradnici bez dopočtu posunu. Kvapka to potrebovala
// (hrot je dole), kruh nie — a pridaný anchor by značku posunul o polovicu jej výšky.

/** Cieľ PLÁNOVANÉHO výletu — 📍 od 24. 8. (pôvodne terč; 🎯 nesie od 26. 9. PRIANIE). */
const TARGET_PIN = L.divIcon({
  className: 'mk-wrap',
  html: stickerSrc('trip_target') ? stickerImg(stickerSrc('trip_target')!) : circleMarkHtml(TRIP_TARGET_EMOJI, EVENT_RIM),
});
/** PODUJATIE — emoji podľa typu (`EVENT_EMOJI` v markEmoji.ts).
 *  `hot` = zodpovedajúca karta v paneli je vybraná (pin ↔ karta sync). */
const EVENT_PIN = (kind: EventKind, hot: boolean) => L.divIcon({
  className: 'mk-wrap',
  html: circleMarkHtml(eventEmoji(kind), EVENT_RIM, hot ? ' mk-circle--hot' : ''),
});
/** Rozpracované PRIANIE — ten istý kruh ako hotový pin, vybraný (`--hot`), kým ho človek
 *  nepripne. Hotové priania kreslí `WishLayer`. */
// Bod POLOHY používateľa po zameraní (terč). Mapový jazyk = kruhová značka s obrysom: lapisová výplň, papyrusový lem, zlatý
// obrys a pulzujúca žiara (`.trp-me` v APP_NEW_CSS). Menšia než značky výletov a bez emoji, aby ju nebolo možné zameniť.
const USER_POS_ICON = L.divIcon({
  className: 'trp-me-wrap',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
  html: '<span class="trp-me"><i></i><b></b></span>',
});
// Tá istá značka s FOTKOU PROFILU (Matej 2026-11-19: „na mape bude vidno avatar“) — kruh so zlatým obrysom
// a pulzom; bez fotky ostáva bodka `USER_POS_ICON`. Veľkosť rastie s priblížením (21. 11.: „čim vačší zoom
// tým vačšia foto“): 36 px pri zoome ≤ 10, 68 px od zoomu 17.
const userPosSize = (zoom: number) => Math.round(Math.min(68, Math.max(36, 36 + (zoom - 10) * 4.6)) / 2) * 2;
// Rám = ZLATÝ ODLIATOK + PES (Matej 21. 11.: „odliatok a pes dajme“, nákres plany/nakresy/mapa-moja-poloha-2026-11-21/ B):
// zlatý 3D rám ako tlačidlá Papyrus 3D a prvý žijúci pes vpravo dole, ako v hlavičke VON.
const userPosAvatarIcon = (url: string, s: number, dogUrl: string | null) => L.divIcon({
  className: 'trp-me-wrap',
  iconSize: [s, s],
  iconAnchor: [s / 2, s / 2],
  html: `<span class="trp-me trp-me--av" style="--me:${s}px"><i></i><span class="trp-me-ring"><img src="${url.replace(/"/g, '%22')}" alt="" /></span>${
    dogUrl ? `<img class="trp-me-dog" src="${dogUrl.replace(/"/g, '%22')}" alt="" />` : ''}</span>`,
});
// Moja poloha ide NAD všetko na mape (21. 11.: „avatar musí byť nad tým všetkým“) — vlastná vrstva nad
// značkami (600) aj popiskami (650), pod bublinami (700). zIndexOffset nestačil: pilulky výletov majú 1000+.
function UserPosMarker({ pos, avatarUrl, dogUrl }: { pos: [number, number]; avatarUrl: string | null; dogUrl: string | null }) {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useMapEvent('zoomend', () => setZoom(map.getZoom()));
  if (!map.getPane('trp-me')) {
    const p = map.createPane('trp-me');
    p.style.zIndex = '690';
    p.style.pointerEvents = 'none';
  }
  const icon = useMemo(
    () => (avatarUrl ? userPosAvatarIcon(avatarUrl, userPosSize(zoom), dogUrl) : USER_POS_ICON),
    [avatarUrl, dogUrl, zoom],
  );
  return <Marker position={pos} icon={icon} pane="trp-me" interactive={false} keyboard={false} />;
}
const WISH_DRAFT_ICON = L.divIcon({
  className: 'mk-wrap',
  html: stickerSrc('wish_target') ? stickerImg(stickerSrc('wish_target')!) : circleMarkHtml(WISH_EMOJI, WISH_RIM, ' mk-circle--hot'),
});
// `DATA_TAG_TO_UI` sa presťahovalo do `tripCategories.ts` — odvodzujú sa z neho aliasy
// `TAG_EMOJI`/`TAG_I18N` pre surové dátové kľúče, takže musí stáť pri nich.
// (`SURFACE_TAG_MAP` stojí vyššie pri `SURFACE_TAGS`, ktoré sa z neho odvodzujú.)

/** `type` = druh miesta z Mapy.com suggest (`poi` · `regional.address` · `regional.municipality`
 *  · `regional.region` · `regional.country`). Nesie sa až k príletu, lebo podľa neho sa určuje
 *  priblíženie — viď `placeZoom()`. */
type PlaceSug = { name: string; sub: string; lat: number; lon: number; type?: string };
/** Kam mapa letí po výbere z hľadania: bod + priblíženie odvodené z druhu miesta. */
type FlyTarget = { ll: LatLngTuple; zoom: number };

// prvé meno z user_metadata (full_name/name), fallback e-mail local-part — rovnaký
// vzor ako firstNameFrom() v Pack.tsx, len lokálna kópia (usePackIdentity meno neexponuje).

// ── zoomovo-vrstvené markery + pixelové zhlukovanie (2026-07-27, port z odladeného prototypu
// scratchpad/pins-proto.html — Matej: "z diaľky len piktogramy, postupne pilulky s km, zapratané
// rieš zhlukmi"). Nahrádza pôvodné oddelené pillIcon/waterIcon + dva samostatné <Marker> loopy
// jedným systémom (viď <TripMarkers> nižšie pri mape), lebo zhlukovanie musí vidieť VŠETKY typy
// bodov naraz (trip aj vodná plocha môžu spadnúť do tej istej pixelovej bunky). ──
type MapPoint = { id: string; tr: HeroTrail; lat: number; lon: number; water: boolean; journey: boolean; ghost?: boolean; lake?: WaterPlace | null; walked?: boolean };

// tri vrstvy podľa zoomu (zadanie 2.3): z<=9 len bodka · z10–11 bodka (diaľkové už pilulka) ·
// z>=12 všetko pilulka.
const mapTier = (z: number): 0 | 1 | 2 => (z <= 9 ? 0 : z <= 11 ? 1 : 2);
// Matej 2026-07-27: diaľkové (journey) nesú km len v STREDNOM pásme priblíženia —
// „ako jediné z diaľky aj kilometre, nech človek vie že je to dlhé". Na oboch koncoch sa sťahujú
// na holý piktogram (kruh s bielym trojuholníkom, `.trp-dot--journey`):
//   · zďaleka — na Slovensko pripadá pár cm a 11 pilulek sa nakopilo na seba
//   · z ≥ 12 (zblízka) — trasa je aj tak nakreslená, „770 km" by len zavadzalo
// Bežné body a voda idú opačne: pilulka až pri najväčšom priblížení.
// ⚠️ 2026-08-26: spodná hranica 8 → 9 (Matej, pri pohľade na CELÉ Slovensko v úzkom okne:
// „označ magistrály bez km stačí kruh s bielym trojuholníkom... aby toho nebolo tak vela a
// preplnené"). Prečo práve 9 a nie iné číslo: pri z9 je SK široké ~2130 px, takže celá krajina
// sa do okna zmestí LEN pod z9 ⇒ „vidím celú krajinu" a „magistrály bez km" odteraz splývajú
// na každej šírke okna. Pri z8 ich bolo v zábere jedenásť a prekrývali sa navzájom.
const JOURNEY_KM_ZOOM = { min: 9, max: 11 };
const pointIsPill = (p: MapPoint, zoom: number) =>
  !p.lake && (p.journey ? zoom >= JOURNEY_KM_ZOOM.min && zoom <= JOURNEY_KM_ZOOM.max : mapTier(zoom) === 2);

// Jazerá nesú názov už z diaľky, kým je na mape málo miest, a výlety sú väčšie vlajky (Matej 10. 11. 2026:
// „musíme mapu oživiť"). Názov aj ikonka sa počítajú rovnicou z absolútnych pixelov, posun mapy rozhodnutie nezmení.
const BIG_MARK_PX = 36;
// VEĽKOSŤ PODĽA ZOOMU (Matej 10. 11. 2026 nad nákresom `plany/nakresy/mapa-zoom-2026-11-10`: „vyzerá to lepšie,
// keď tak v appke doladíme"). Jedna krivka pre vlajku z7 → z14, ostatné sú jej násobky: zhluk +6, magistrála +8,
// voda podľa troch stupňov z továrne. Web bez samolepiek ostáva na BIG_MARK_PX.
const FLAG_PX = [28, 32, 36, 40, 44, 48, 52, 56];
const flagPx = (z: number) => (!MAP_STICKERS_ON ? BIG_MARK_PX : z < MAP_NEAR_ZOOM ? farFlagPx(z) : FLAG_PX[Math.min(7, Math.max(0, Math.round(z) - 7))]);
const WATER_K: Record<WaterPlace['kind'], number> = { rybnik: 0.85, jazero: 1, priehrada: 1.25 };
const lakePx = (p: MapPoint, z: number) => Math.round(flagPx(z) * (p.lake ? WATER_K[p.lake.kind] : 1));
const JOURNEY_PLUS = 8;
const GHOST_MIN_ZOOM = 10;
const CLUSTER_PLUS = 6;
// DIAĽKA → KRAJ → VŠETKO (Matej 21. 11. 2026 nad snímkami z mobilu: „1 zväčši tie vlajky, 2 pridaj aspoň 2 vlajky,
// 3 ukáž všetky vlajky aj zhluky vreteníc, 4 už je vidno takmer všetko"). Štyri stupne:
//   < 7   pár OBROVSKÝCH vlajok, zhluk 110 km (≈ 3 na SK)
//   7–8   veľké vlajky, zhluk 30 km (výlety sú v 4 oblastiach — viac vlajok len za cenu menších)
//   8–10  všetky vlajky výletov (bežné zhlukovanie) + zhluky vretenice
//   ≥ 10  jazerá, veterinári, upozornenia, priania · od 13 ikonky upozornení · od 15 body z OSM
// Pod `MAP_NEAR_ZOOM` sa zhluk ráta v KILOMETROCH, nie v pixeloch — počet vlajok tak nezávisí od šírky okna.
const MAP_NEAR_ZOOM = 8;
const MAP_LAYERS_ZOOM = 10;
const FAR_STEP_ZOOM = 7;
const farFlagPx = (z: number) => (z < FAR_STEP_ZOOM ? 88 : 56);
const farClusterM = (z: number) => (z < FAR_STEP_ZOOM ? 110_000 : 30_000);
const LAKE_NAME_MIN_ZOOM = MAP_LAYERS_ZOOM;
/** Zelená fajka na vlajke prejdeného výletu — vidno vždy, nie len pri vrstve Moje výlety (Matej 21. 11. 2026: „ok"). */
const WALKED_MARK = '/icons/sys/fajka-zelena.webp';
const LAKE_CHAR_PX = 8.2;
const LAKE_NAME_H = 16;
const LAKE_NAME_GAP = 2;
const lakeNameBox = (x: number, y: number, name: string, px = BIG_MARK_PX) => ({
  cx: x, cy: y + px / 2 + LAKE_NAME_GAP + LAKE_NAME_H / 2, hw: (name.length * LAKE_CHAR_PX) / 2, hh: LAKE_NAME_H / 2,
});
type Box = { cx: number; cy: number; hw: number; hh: number };
const boxesHit = (a: Box, b: Box) => Math.abs(a.cx - b.cx) < a.hw + b.hw && Math.abs(a.cy - b.cy) < a.hh + b.hh;

/** Jazerá, ktoré stoja samostatne: id → či sa zmestí aj názov. Čo sa nezmestí ani ikonkou, ide do zhluku. */
const lakeSpots = (points: MapPoint[], zoom: number, map: L.Map): Map<string, boolean> => {
  const spots = new Map<string, boolean>();
  if (zoom < LAKE_NAME_MIN_ZOOM) return spots;
  const icons: Array<{ p: MapPoint; x: number; y: number; box: Box }> = [];
  points.filter((p) => p.lake && !p.ghost).sort((a, b) => a.id.localeCompare(b.id)).forEach((p) => {
    const { x, y } = map.project([p.lat, p.lon], zoom);
    const px = lakePx(p, zoom);
    const box = { cx: x, cy: y, hw: px / 2, hh: px / 2 };
    if (!icons.some((o) => boxesHit(o.box, box))) icons.push({ p, x, y, box });
  });
  const names: Box[] = [];
  icons.forEach(({ p, x, y, box }) => {
    const name = lakeNameBox(x, y, p.lake!.name, box.hw * 2);
    const free = !names.some((n) => boxesHit(n, name)) && !icons.some((o) => o.box !== box && boxesHit(o.box, name));
    if (free) names.push(name);
    spots.set(p.id, free);
  });
  return spots;
};

/**
 * ── ČO STOJÍ V PILULKE — ŠTVRTÝ POVRCH TEJ ISTEJ LŽI (2026-09-02) ─────────────────────────
 * Okruh nemá kilometre (`hasRouteMetrics`), a predsa tu stálo `${p.tr.km} km` pre všetko,
 * čo nie je voda ⇒ návšteva nakreslená klikom do mapy hlásila **„0.0 km" priamo na mape**.
 * Zadanie z 31. 8. inventarizovalo kartu, článok a reveal; toto miesto v ňom nebolo, hoci je
 * z nich najviditeľnejšie — mapa je hlavná obrazovka. Odkedy je okruh povinný tvar kategórie
 * VISIT, týka sa to tretiny nových výletov.
 *
 * Náhrada nie je nový nápad: vodná plocha tu ukazuje NÁZOV už dávno a z toho istého dôvodu
 * (miesto sa nemeria, miesto sa volá). Okruh je tiež miesto, tak dostáva to isté.
 *
 * ⚠️ ŠÍRKA SA MUSÍ MERAŤ NA TOM ISTOM TEXTE. Výpočet prekážok nižšie meral `${km} km` aj
 *    tam, kde sa kreslil názov — pri vodných plochách teda počítal s cudzou šírkou (napr.
 *    „Liptovská Mara" 14 znakov proti „0.0 km" 6) a zhluky ustupovali nesprávnemu obdĺžniku.
 *    Preto to má jeden zdroj, nie dva zápisy toho istého.
 */
const pillLabel = (p: MapPoint, lang: string): string =>
  p.water || !hasRouteMetrics(p.tr) ? p.tr.name : `${fmtNum(p.tr.km, lang)} km`;

// vlnky vodnej plochy — rovnaká krivka ako pôvodný waterIcon() (Matej 2026-07-24: počet = veľkosť
// plochy z OSM), teraz zdieľaná bodkou aj pilulkou namiesto vlastnej .trp-waterdot veľkosti.
const waterWaves = (waves?: number): string => {
  const n = Math.min(3, Math.max(1, waves || 1));
  const wave = (y: number) => `<path d="M1 ${y} Q3.25 ${y - 2} 5.5 ${y} T10 ${y} T14.5 ${y}" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>`;
  const ys = n === 1 ? [7.5] : n === 2 ? [5, 10] : [3.5, 7.5, 11.5];
  return `<svg viewBox="0 0 15.5 15" width="11" height="11" aria-hidden="true">${ys.map(wave).join('')}</svg>`;
};
// p.tr.diff chýba len pri vode (isWaterTrail vylúčené vyššie v points.push), ale typ je voliteľný
// aj tu — bez diff sa piktogram jednoducho nevykreslí, žiadny fabrikovaný tvar.
const pointPicto = (p: MapPoint): string =>
  p.water ? waterWaves((p.tr as { waves?: number }).waves)
    : p.tr.diff ? `<span class="trp-diffmark trp-diffmark--${diffMarkShape(p.tr.diff)}"></span>` : '';
const pointTypeClass = (p: MapPoint): string => (p.journey ? '--journey' : p.water ? '--water' : '');

// bod = pilulka (km, vodná plocha bez km nesie NÁZOV — zadanie 2.3) alebo bodka (17px, len
// piktogram) podľa vrstvy. iconSize/iconAnchor zámerne neuvedené — centrovanie robí CSS
// `transform: translate(...)`.
// ⚠️ 2026-08-14: predtým tu bolo `left:-50%; top:-100%|-50%` a ZVISLÁ zložka NIKDY NEFUNGOVALA.
// Percentuálny `top` sa počíta z výšky rodiča, ale `.trp-pinwrap` má `height:auto!important`
// → hodnota je neurčitá a ticho padne na 0. Vodorovný `left:-50%` fungoval (šírka je
// shrink-to-fit), takže to vyzeralo zapojené. Dôsledok: každá značka sedela o polovicu svojej
// výšky NIŽŠIE, než kam patrí (bodka ~8 px, bublina až 21 px ≈ 2 km pri z9), a pilulka visela
// pod bodom namiesto nad ním. Odhalilo sa to až pri zhlukovaní, keď kolízna matematika
// počítala s vycentrovaním, ktoré sa nedialo. `transform` percentá berie z VLASTNEJ veľkosti
// prvku, takže na rodičovi nezávisí. Pri pridávaní :hover so `scale` nezabudni translate
// zopakovať — `transform` sa neskladá, prepisuje sa.
// Zámok na značke výletu, ktorý v náhľade /magnet nie je zdarma (hand-drawn `lock.svg`, bielený CSS-kou).
const LOCK_MARK = `<span class="trp-lockmark"><img src="${ICON('lock')}" alt="" draggable="false"/></span>`;
const pointIcon = (p: MapPoint, hot: boolean, zoom: number, lang: string, locked = false, lakeNamed = false) => {
  const lakeSrc = p.lake && !p.ghost && !locked && zoom >= LAKE_NAME_MIN_ZOOM ? stickerSrc(`water_${p.lake.kind}`) : null;
  if (p.lake && lakeSrc) {
    const px = lakePx(p, zoom);
    return L.divIcon({
      className: 'mk-wrap',
      html: stickerImg(lakeSrc, ` mk-sticker--big${hot ? ' trp-lake-hot' : ''}`, px) + (lakeNamed ? `<div class="trp-lake-name" style="top:${px / 2 + LAKE_NAME_GAP}px">${escapeHtml(p.lake.name)}</div>` : ''),
    });
  }
  // Výlet = vlajka, náročnosť v rohu; z blízka pod ňou kilometre alebo meno miesta. Magistrála je o kus väčšia
  // vlajka a km nesie od z8 (pilulka a bodka zanikli 10. 11.), magistrála na prevzatie ostáva čiernobiela.
  const flagSrc = (!p.water || zoom < LAKE_NAME_MIN_ZOOM) && !locked && (p.journey || !p.ghost) ? stickerSrc('trip_flag') : null;
  if (flagSrc) {
    const px = flagPx(zoom) + (p.journey ? JOURNEY_PLUS : 0);
    const top = `style="top:${px / 2 + LAKE_NAME_GAP}px"`;
    const showKm = p.journey ? zoom >= 8 : pointIsPill(p, zoom);
    const label = !showKm ? ''
      : hasRouteMetrics(p.tr) ? `<div class="trp-lake-name trp-lake-name--num" ${top}>${fmtNum(p.tr.km, lang)} km</div>`
        : `<div class="trp-lake-name" ${top}>${escapeHtml(shortName(p.tr.name))}</div>`;
    const diff = p.tr.diff ? `<i class="trp-flag-diff" style="left:${Math.round(px * 0.17)}px;top:${Math.round(px * 0.11)}px"><span class="trp-diffmark trp-diffmark--${diffMarkShape(p.tr.diff)}"></span></i>` : '';
    const cls = ` mk-sticker--big${hot ? ' trp-lake-hot' : ''}${p.ghost ? ' trp-ghost' : ''}`;
    // Fajka až od `MAP_NEAR_ZOOM`: v diaľke vlajka nesie kraj, nie výlet — samostatne stojaca (Poloniny) by ju mala
    // ako jediná a vyzeralo to ako chyba (Matej 21. 11. 2026: „prečo je pri poloninách vidno aj zelený checkmark… daj ho preč").
    const done = p.walked && zoom >= MAP_NEAR_ZOOM ? `<img class="trp-flag-done" src="${WALKED_MARK}" alt="" style="left:${Math.round(px * 0.36)}px;top:${-Math.round(px * 0.3)}px;width:${Math.round(px * 0.42)}px;height:${Math.round(px * 0.42)}px">` : '';
    return L.divIcon({ className: 'mk-wrap', html: stickerImg(flagSrc, cls, px) + diff + done + label });
  }
  const type = pointTypeClass(p);
  if (pointIsPill(p, zoom)) {
    const label = pillLabel(p, lang);
    return L.divIcon({
      className: 'trp-pinwrap',
      html: `<div class="trp-pill${type ? ` trp-pill${type}` : ''}${p.ghost ? ' trp-ghost' : ''}${hot ? ' hot' : ''}">${pointPicto(p)}<span>${label}</span>${locked ? LOCK_MARK : ''}</div>`,
    });
  }
  return L.divIcon({
    className: 'trp-pinwrap',
    html: `<div class="trp-dot${type ? ` trp-dot${type}` : ''}${p.ghost ? ' trp-ghost' : ''}${hot ? ' hot' : ''}">${pointPicto(p)}${locked ? LOCK_MARK : ''}</div>`,
  });
};
// zhluk (zadanie 2.4) — veľkosť bubliny rastie s počtom bodov v nej.
const clusterSize = (n: number) => (n < 5 ? 30 : n < 12 ? 36 : 42);
const clusterIcon = (n: number, zoom: number) => {
  // Zhluk výletov = vlajka s lapisovým počtom (Matej 10. 11. 2026: „výlety sú od teraz už vlajky").
  const flag = stickerSrc('trip_flag');
  if (flag) {
    const px = flagPx(zoom) + CLUSTER_PLUS;
    return L.divIcon({ className: 'mk-wrap', html: `<div class="trp-flagcl">${stickerImg(flag, ' mk-sticker--big', px)}<span class="trp-flagcl-n" style="left:${Math.round(px * 0.36)}px;top:${-Math.round(px * 0.3)}px">${n}</span></div>` });
  }
  const s = clusterSize(n);
  return L.divIcon({ className: 'trp-pinwrap', html: `<div class="trp-cluster" style="width:${s}px;height:${s}px;font-size:${n < 12 ? 12 : 13}px">${n}</div>` });
};

// ── geometria značiek v PIXELOCH (2026-08-14) ────────────────────────────────
// Prečo to tu vôbec je: zhlukovanie pôvodne sypalo body do mriežky s pevnou bunkou
// (48/58 px) a bublinu kládlo do ŤAŽISKA bunky. Ťažisko ale nie je stred bunky —
// dve susedné bunky vedia mať ťažiská pár pixelov od seba, takže „3 / 8 / 6 / 6"
// okolo Bratislavy ležali na sebe. Bunka navyše o priemere bubliny (30–42 px)
// nevedela nič, takže veľkosť sa do rozostupu nikdy nepremietla.
// Riešenie: zhlukuj podľa VZDIALENOSTI a rozostup odvoď z veľkosti oboch bublín.
//
// ⚠️ Rozmery sa počítajú ROVNICOU z fontu a paddingu, nemerajú sa po vykreslení —
// meranie po nastavení je kruh (poloha → veľkosť → poloha), tá istá pasca ako
// pri psom bloku na /pack/dogs.
// ── EXISTUJÚCE TRASY POČAS KRESLENIA (2026-08-25) ────────────────────────────
// Matej pri teste: „viac zvýrazni prejdené výlety v prvom kroku, lebo sú viditeľné len
// veľmi slabo a musí tam byť pilulka s názvom tej trasy."
//
// Prečo boli takmer neviditeľné: stlmenie sa NÁSOBÍ s pokojnou priehľadnosťou meča
// (`SABER_REST_OPACITY` 0,42), takže 0,16 dalo výslednú viditeľnosť ~7 % — na papierovej
// turistickej mape prakticky nič. 0,8 dá ~34 %, teda o čosi menej než pokojná trasa mimo
// kreslenia (42 %): jasne vidno, kadiaľ sa už chodilo, a zároveň to neprekričí čerstvo
// kreslenú trasu, ktorá ide v plnej sýtosti.
//
// ⚠️ Stlmenie sa NERUŠÍ. Dôvod z 23. 8. platí ďalej — cudzia trasa sa počas kreslenia nesmie
// rozsvietiť pod myšou ani sa dať kliknúť (`handlers = undefined`). Mení sa len to, ako je
// vidno, nie to, čo robí.
const DRAW_TRAIL_DIM = 0.8;
/** Koľko názvov naraz. Kresliť sa smie až od z15, takže v zábere býva pár trás — strop je poistka. */
const DRAW_NAME_MAX = 24;
/** Bodiek sa zmestí viac než názvov — sú 9 px a neprekrývajú sa textom. */
const DRAW_PIN_MAX = 90;

const MARK_GAP = 6;        // vzduch medzi dvoma bublinami
const PILL_GAP = 5;        // vzduch medzi bublinou a km pilulkou
const NUDGE_MAX = 30;      // koľko px smie bublina ustúpiť pilulke (viac = už klame o polohe)
// .trp-pill--journey: Space Grotesk 600 @11.5px ≈ 6.6 px/znak + piktogram 11 + gap 6
// + padding 18 + rám 3. Výška: riadok ~14 + padding 10 + rám 3.
// (overené na 9 pilulkách v deve: rovnica dá 71,0–77,6 px, realita 70,4–77,9 px)
const PILL_CHAR_PX = 6.6;
const PILL_PAD_PX = 38;
const PILL_H = 30;
// bodka (.trp-dot) je 17 px + rám; bublina rastie s počtom
const markSize = (n: number, z: number) => (MAP_STICKERS_ON ? flagPx(z) + (n === 1 ? 0 : CLUSTER_PLUS) : n === 1 ? 19 : clusterSize(n));

// reprezentatívny bod vodnej plochy = ťažisko nakreslených bodov (pri 1 bode = ten bod).
const waterPoint = (path: LatLngTuple[]): LatLngTuple => {
  const lat = path.reduce((s, p) => s + p[0], 0) / path.length;
  const lng = path.reduce((s, p) => s + p[1], 0) / path.length;
  return [lat, lng];
};

/**
 * ── REZERVA NA CHROME HLAVNEJ MAPY — JEDNY ČÍSLA PRE RÁMOVANIE AJ PRÍLET ─────────────────
 *
 * Vľavo stojí panel (`.trp-sidebar`, `PANEL_W`), vpravo ovládanie mapy (zoom, poloha,
 * vrstvy). `FitBounds` (rámovanie trasy) a `FlyTo` (prílet na nájdené miesto) MUSIA počítať
 * s tou istou rezervou — inak hľadanie posadí miesto do stredu okna, teda jeho ľavé
 * okolie pod panel, kým rámovanie trasy mieri inam. Rovnaký dôvod, pre aký `dockPadX()` existuje pri
 * kreslení trasy; toto je jeho dvojička pre bežnú mapu (iná hranica aj iná šírka panela).
 */
const mapPadX = (): [number, number] =>
  (typeof window !== 'undefined' && window.innerWidth <= MOBILE_BP) ? [24, 24] : [PANEL_W + 60, 90];

/**
 * Prílet na miesto vybraté v hľadaní.
 *
 * ⚠️ STRED JE MEDZI PANELOM A PRAVÝM OKRAJOM, NIE V STREDE OKNA (Matej 2026-08-28, tá istá
 * vec ako 26. 8. pri kreslení trasy): `flyTo` posadí bod do stredu KONTAJNERA, lenže ľavých
 * ~500 px prekrýva panel. Posun stredu = polovica rozdielu rezerv, prepočítaná
 * `project/unproject` v CIEĽOVOM priblížení — cez aktuálne by po prílete minula, lebo
 * pixel v inej mierke znamená inú vzdialenosť.
 *
 * ⚠️ PRIBLÍŽENIE SA NEBERIE NATVRDO (bolo 13). Nájdená útulňa je bod zo SVETA a tie sa
 * kreslia až od `SLEEP_MIN_ZOOM` — po prílete na 13 teda mapa miesto zamerala, ale značku
 * neukázala a človek si ju musel doklikať dvoma zoomami. Odvodzuje ho `placeZoom()`.
 */
function FlyTo({ target }: { target: FlyTarget | null }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    const { ll, zoom } = target;
    const [padL, padR] = mapPadX();
    const shift = (padL - padR) / 2;
    const to = shift
      ? map.unproject(map.project(ll, zoom).subtract([shift, 0]), zoom)
      : L.latLng(ll[0], ll[1]);
    map.flyTo(to, zoom, { duration: 1.2 });
  }, [target, map]);
  return null;
}

type MapView = { c: LatLngTuple; z: number };
/* Mobil otvára výlet ako samostatný článok, takže mapa sa pri návrate mountuje nanovo a stav
   v pamäti komponentu neprežije. Výrez preto čaká v sessionStorage — prečíta sa RAZ a zmaže,
   aby obyčajné otvorenie mapy začínalo na celom Slovensku ako doteraz. */
const RETURN_VIEW_KEY = 'trp-map-return-view';
const saveReturnView = (map: L.Map | null) => {
  if (!map) return;
  const c = map.getCenter();
  try { sessionStorage.setItem(RETURN_VIEW_KEY, JSON.stringify({ c: [c.lat, c.lng], z: map.getZoom() })); } catch { /* bez úložiska sa mapa vráti na celé SR */ }
};
const takeReturnView = (): MapView | null => {
  try {
    const raw = sessionStorage.getItem(RETURN_VIEW_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(RETURN_VIEW_KEY);
    const v = JSON.parse(raw) as MapView;
    return Array.isArray(v?.c) && Number.isFinite(v.z) ? v : null;
  } catch { return null; }
};

function FitBounds({ path, offset, dock, hold, view }: { path: LatLngTuple[] | null; offset?: boolean; dock?: boolean; hold?: boolean; view?: MapView | null }) {
  const map = useMap();
  useEffect(() => {
    // NÁVRAT Z DETAILU (audit /pack/map, 26. 9. 2026). Kto si priblížil Tatry, otvoril výlet
    // a dal späť, skončil na celom Slovensku a Tatry hľadal znova. Uložený výrez má prednosť
    // pred rámovaním — ale nie počas pridávania výletu (dok), tam výrez patrí sprievodcovi.
    if (view && !offset && !dock) { map.setView(view.c, view.z, { animate: false }); return; }
    // ⚠️ KÝM EXISTUJE NAKRESLENÁ TRASA, VÝREZ PATRÍ JEJ (Matej 2026-08-25). Rámovanie krajiny
    // je správne len na PRÁZDNEJ mape; kto už trasu nakreslil, ju pri každom prechode medzi
    // krokmi znovu hľadal. Nie je to vypnutie funkcie — je to určenie vlastníka.
    if (hold) return;
    if (!path || !path.length) return;
    const bounds = L.latLngBounds(path);
    // Matej 2026-07-22 (bod 1): každé zameranie — úvodné „celé Slovensko" (offset=false) aj
    // výber tripu (offset=true) — sa rámuje s REZERVOU v priestore, ktorý NIE JE prekrytý
    // panelom (ľavý blok), horným barom ani dolnou navigáciou. Padding je responzívny: desktop
    // necháva miesto na ~440px panel vľavo + topbar hore + nav dole; mobile (panel skrytý)
    // len na header hore + nav/toggle dole. maxZoom len pri výbere jedného tripu (offset),
    // nech sa krátka trasa neodzoomuje zbytočne blízko; celé Slovensko sa zmestí bez capu.
    const mobile = typeof window !== 'undefined' && window.innerWidth <= MOBILE_BP;
    // Mobilný padding drží HORNÝ blok (avatar+search+pilulky ≈ 180px) a dolnú navigáciu (≈ 96px)
    // — nie symetrických 150/150. Symetria brala 300px z 844px výšky a zároveň hore nezakryla
    // dosť, takže SR skončilo pod panelom a nad ním svietilo Poľsko.
    /**
     * ⚠️ V KROKOCH 1–2 JE DOLE INÝ CHROME (Matej 2026-08-25: „pri slovensku je polovica
     * skryta za dolnym panelom — vycentruj to aby bolo vidno cele, je tam na to dostatok
     * miesta"). Mobilná rezerva 96 px platí pre BEŽNÚ mapu, kde dole stojí len navigácia.
     * Počas pridávania výletu tam stojí dok — `DOCK_VH` z výšky okna, teda na bežnom
     * telefóne ~290 px, trikrát viac. Rámovanie o ňom nevedelo, takže krajinu vpasovalo do
     * celého okna a spodná tretina skončila pod panelom.
     * Hore je v tom kroku bublina AInubisa s bodkami 1–5 namiesto hľadania a pilulek — je
     * nižšia než bežný horný blok, preto sa rezerva zmenšuje, nie zväčšuje.
     * ⚠️ Číslo sa NEOPISUJE — berie sa z `notePanelH()`, ktorý ho počíta z toho istého
     * `DOCK_VH` ako CSS. Dve nezávislé čísla by sa rozišli pri prvej zmene výšky panela.
     * PC sa nemení: dok je tam ľavý stĺpec širokým `DOCK_COL_W` = to isté ako `PANEL_W`,
     * takže existujúca rezerva sedí.
     */
    // Vodorovná rezerva ide z `mapPadX()` — to isté číslo, s akým letí hľadanie (viď FlyTo).
    const [padL, padR] = mapPadX();
    const pad = dock
      ? dockFitPadding(notePanelH())
      : (mobile
          ? { paddingTopLeft: [padL, 186] as [number, number], paddingBottomRight: [padR, 96] as [number, number] }
          : { paddingTopLeft: [padL, 130] as [number, number], paddingBottomRight: [padR, 140] as [number, number] });
    // Na portréte fitBounds bez desatinného zoomu nestačí: Leaflet snapuje na celé stupne, takže
    // buď je SR vpol obrazovky (stupeň nadol), alebo orezané zboku (stupeň nahor) — medzi tým nie
    // je nič. `zoomSnap = 0` dovolí presnú medzihodnotu, ktorá dostupnú plochu vyplní.
    //
    // ⚠️ NASTAVUJE SA LEN NA ČAS RÁMOVANIA A HNEĎ SA VRACIA SPÄŤ (Matej 2026-08-21:
    // „ked približujem prstami od seba ide to veľmi pomaly po milimetri… extrémne dlho
    // trvá zoom"). `zoomSnap` nie je nastavenie rámovania, je to nastavenie CELEJ mapy:
    // Leaflet ním v `ScrollWheelZoom._performZoom` zaokrúhľuje krok kolieska
    // (`Math.ceil(d2 / snap) * snap`). Pri `snap = 0` zaokrúhlenie vypadne a jedno
    // šuchnutie po trackpade posunie priblíženie o zlomok stupňa — presne to „po milimetri".
    // Rámovanie ho potrebuje na jednu synchrónnu snímku (`animate: false`), interakcia nikdy.
    const snapBefore = map.options.zoomSnap;
    map.options.zoomSnap = mobile ? 0 : 1;
    map.fitBounds(bounds, { ...pad, animate: false, ...(offset ? { maxZoom: 14 } : {}) });
    // Matej 2026-07-23: celokrajinný pohľad bol „moc malý" → o JEDEN stupeň bližšie. DÔLEŽITÉ:
    // zoomovať okolo stredu VIDITEĽNEJ plochy (vpravo od panela, medzi topbarom a navom), nie
    // okolo stredu celého kontajnera — inak sa krajina posunie doľava ZA panel. setZoomAround
    // drží ten pixel fixný, takže po priblížení ostane centrovaná v okne. Len „celé SR".
    // ⚠️ LEN DESKTOP (2026-08-14): oboje doladenie vzniklo nad širokým oknom s panelom vľavo.
    // Na portréte je limitujúci rozmer ŠÍRKA — `+1` stupeň tam SR oreže zľava aj sprava a `panBy`
    // ho ešte stlačí pod dolnú hranu, takže vrchné dve tretiny obrazovky vyplní Poľsko.
    // Mobilu stačí čistý fitBounds; rezervu na chrome už drží padding vyššie.
    if (!offset && !mobile) {
      const size = map.getSize();
      const [pl, pt] = pad.paddingTopLeft;
      const [pr, pb] = pad.paddingBottomRight;
      const vcx = (pl + (size.x - pr)) / 2;
      const vcy = (pt + (size.y - pb)) / 2;
      map.setZoomAround(L.point(vcx, vcy), map.getZoom() + 1, { animate: false });
      // Matej 2026-07-23: „ešte o kúsoček doprava a dolu" — obsah posunúť vpravo+dole = pan mapy
      // vľavo+hore (negatívne). panBy raz po fit (nekumuluje sa, fit beží nanovo pri každej zmene).
      map.panBy([-70, -55], { animate: false });
    }
    // Rámovanie skončilo — mapa sa vracia k celým stupňom, aby koliesko aj štipnutie
    // posúvali priblíženie po CELOM kroku, nie po zlomkoch. Obnovuje sa až tu, za
    // `setZoomAround`/`panBy`, ktoré ešte s medzihodnotou pracujú.
    map.options.zoomSnap = snapBefore ?? 1;
  }, [path, offset, dock, hold, view, map]);
  return null;
}

// zachytí Leaflet map inštanciu pre pravý ovládací stack (zoom +/−, moja poloha) —
// tie tlačidlá žijú mimo <MapContainer>, tak istý vzor ako FlyTo/FitBounds vyššie.
function MapRefBridge({ onReady }: { onReady: (map: L.Map) => void }) {
  const map = useMap();
  useEffect(() => { onReady(map); }, [map, onReady]);
  return null;
}

// ── ľavý zoznam sa riadi VÝREZOM mapy (Matej 2026-07-27: „potrebujem aby sa trasy zobrazovali
// na základe viewportu a nastavaní filtra") ─────────────────────────────────────────────────
// Mostík hlási aktuálny výrez hore do PackMap (useMap* smie žiť len vnútri <MapContainer>,
// rovnaký vzor ako MapRefBridge/FitBounds). Hlási sa LEN na moveend/zoomend (nie počas ťahania)
// + raz po mounte; handler musí mať stabilnú referenciu (useCallback), inak sa listener pri
// každom renderi odhlasuje/prihlasuje a vie prepásť udalosť z FitBounds — presne tá pasca, čo
// je popísaná pri TripMarkers nižšie.
type ViewBox = { n: number; s: number; e: number; w: number };
function ViewportWatcher({ onChange }: { onChange: (b: ViewBox) => void }) {
  const map = useMap();
  const emit = useCallback(() => {
    const b = map.getBounds();
    onChange({ n: b.getNorth(), s: b.getSouth(), e: b.getEast(), w: b.getWest() });
  }, [map, onChange]);
  useEffect(() => { emit(); }, [emit]);
  useMapEvent('moveend', emit);
  useMapEvent('zoomend', emit);
  return null;
}

// TRASY NA MAPE = VLASTNÁ `memo` VRSTVA (optimalizácia appky, 24. 11. 2026). Predtým boli 77 trás × 4 vrstvy
// (+ kruhy plôch) priamo v JSX tohto veľkého komponentu, takže KAŽDÝ hover a každé písmeno vo filtri prekreslilo
// 700+ Polyline/Circle. Teraz je každá trasa vlastný `memo` riadok a pri hoveri sa prekreslia len dve (stará a nová).
// Vlastnosti, ktoré drží pokope: handlery sú stabilné (settery + ref na `selectTrail`), cesta ide cez `fullPathOf`.
type TrailLineProps = {
  tr: HeroTrail;
  hot: boolean;
  lineHover: boolean;
  ghost: boolean;
  mapDrawing: boolean;
  isCleanMode: boolean;
  saberScale: number;
  path: LatLngTuple[];
  setHoverId: (id: string | null) => void;
  setLineHoverId: (id: string | null) => void;
  selectRef: { current: (tr: HeroTrail) => void };
};
const TrailLine = memo(function TrailLine({ tr, hot, lineHover, ghost, mapDrawing, isCleanMode, saberScale, path, setHoverId, setLineHoverId, selectRef }: TrailLineProps) {
  // Pri kreslení ustúpia VŠETKY hotové trasy — aj tá pod myšou (rozsvietiť cudziu trasu pri kreslení vlastnej je zmätok).
  const dim = mapDrawing ? DRAW_TRAIL_DIM : 1;
  /** KRESLENIE JE IZOLOVANÉ (Matej 2026-08-23): `undefined` = react-leaflet nezaregistruje NIČ, klik prejde na mapu
   *  a kotva pribudne tam, kam si klikol, nie cudzí výlet. */
  const handlers = useMemo(() => mapDrawing ? undefined : {
    mouseover: () => { setHoverId(tr.id); setLineHoverId(tr.id); },
    mouseout: () => { setHoverId(null); setLineHoverId(null); },
    click: () => selectRef.current(tr),
  }, [mapDrawing, tr, setHoverId, setLineHoverId, selectRef]);
  // Diaľková cesta (journey) = plná červená čiara v bielom ráme, v pokoji sa NEKRESLÍ (drží ju piktogram);
  // `hot` je pri hoveri NA ČIARE zámerne false, preto sa kreslí aj pri `lineHover`. V čistom DOGYPT vizuáli
  // padá journey do rovnakej vetvy ako ostatné trasy (svetelný meč).
  if (!isCleanMode && tr.acts?.includes('journey')) {
    if (!hot && !lineHover) return null;
    const w = 5;
    return (
      <>
        <Polyline
          positions={path}
          pathOptions={{ color: '#FFFFFF', weight: w + 4, opacity: dim, lineCap: 'round', lineJoin: 'round' }}
          eventHandlers={handlers}
        />
        <Polyline
          positions={path}
          pathOptions={{ color: ghost ? '#6E6E6E' : '#E01B22', weight: w, opacity: dim, lineCap: 'round', lineJoin: 'round' }}
          eventHandlers={handlers}
        />
      </>
    );
  }
  // Trasa = fialový „svetelný meč" (issue #49): štyri vrstvy na tých istých bodoch. V POKOJI priehľadnejšie a bez
  // dosvitu (`SABER_REST_OPACITY`), POD MYŠOU / VYBRANÁ plná sýtosť + dosvit. Magistrála na prevzatie sa v pokoji nekreslí.
  const alpha = hot ? 1 : SABER_REST_OPACITY;
  if (ghost && !hot) return null;
  return (
    <>
      {(ghost ? GHOST_SABER_LAYERS : TRAIL_SABER_LAYERS).map((ly) => (
        <Polyline
          key={ly.key}
          positions={path}
          // POZOR (overené v prehliadači): react-leaflet vlieva `pathOptions` cez `setStyle`, ktorý `className`
          // IGNORUJE — dosvit preto nasadzujeme priamo na SVG element. `bringToFront` pri rozsvietení: SVG nepozná
          // z-index a kreslí v poradí datasetu (Záruby 1/2/3 zdieľajú záverečný úsek).
          ref={(layer) => {
            const el = (layer as unknown as { _path?: SVGElement } | null)?._path;
            if (el) el.classList.toggle('trp-saber-glow', ('glow' in ly && ly.glow) && hot && !mapDrawing && saberScale >= 0.7);
            if (hot) (layer as unknown as { bringToFront?: () => void } | null)?.bringToFront?.();
          }}
          pathOptions={{
            color: ly.color,
            weight: Math.max(0.8, ly.weight * saberScale),
            opacity: ly.opacity * alpha * dim,
            lineCap: 'round',
            lineJoin: 'round',
          }}
          eventHandlers={handlers}
        />
      ))}
    </>
  );
});

const AreaCircle = memo(function AreaCircle({ tr, mapDrawing, selectRef }: { tr: HeroTrail; mapDrawing: boolean; selectRef: { current: (tr: HeroTrail) => void } }) {
  const handlers = useMemo(() => mapDrawing ? undefined : { click: () => selectRef.current(tr) }, [mapDrawing, tr, selectRef]);
  return (
    <Circle
      center={tr.path[0]}
      radius={tr.areaR as number}
      pathOptions={{
        color: TRAIL_LINE.mid,
        weight: 2,
        opacity: mapDrawing ? DRAW_TRAIL_DIM : 1,
        fillColor: TRAIL_LINE.mid,
        fillOpacity: (mapDrawing ? DRAW_TRAIL_DIM : 1) * 0.12,
      }}
      eventHandlers={handlers}
    />
  );
});

/** Čiary trás + okruhy zapísaných miest. `onlyIdsKey` (id oddelené `\n`) zúži kreslenie pri malom zoome na výlety, ktoré
 *  prešli filtrom; vybraná a rozsvietená trasa sa kreslí vždy. Pri kreslení trasy (`mapDrawing`) filter neplatí. */
const TrailsLayer = memo(function TrailsLayer({ trails, isCleanMode, walkedTrailIds, onlyIdsKey, hoverId, lineHoverId, inlineDetailId, mapDrawing, saberScale, packWalked, trailPaths, setHoverId, setLineHoverId, selectRef }: {
  trails: HeroTrail[];
  isCleanMode: boolean;
  walkedTrailIds: Set<string>;
  onlyIdsKey: string | null;
  hoverId: string | null;
  lineHoverId: string | null;
  inlineDetailId: string | null;
  mapDrawing: boolean;
  saberScale: number;
  packWalked: Set<string>;
  trailPaths: ReturnType<typeof useTrailPaths>;
  setHoverId: (id: string | null) => void;
  setLineHoverId: (id: string | null) => void;
  selectRef: { current: (tr: HeroTrail) => void };
}) {
  const only = useMemo(() => (onlyIdsKey === null ? null : new Set(onlyIdsKey.split('\n'))), [onlyIdsKey]);
  const lines = useMemo(
    () => trails.filter((tr) => tr.path.length > 1 && !isWaterTrail(tr) && (!isCleanMode || walkedTrailIds.has(tr.id))),
    [trails, isCleanMode, walkedTrailIds],
  );
  const areas = useMemo(
    () => trails.filter((tr) => tr.areaR && tr.path.length === 1 && (!isCleanMode || walkedTrailIds.has(tr.id))),
    [trails, isCleanMode, walkedTrailIds],
  );
  return (
    <>
      {lines.map((tr) => {
        const selected = inlineDetailId === tr.id;
        const lineHover = lineHoverId === tr.id;
        // Hover na čiare, zo zoznamu aj výber ju ROZSVIETIA (2026-08-20); pri hoveri na čiare `hot` ostáva false len pre journey.
        const hot = selected || hoverId === tr.id || lineHover;
        if (only && !mapDrawing && !hot && !only.has(tr.id)) return null;
        return (
          <TrailLine
            key={tr.id}
            tr={tr}
            hot={hot}
            lineHover={lineHover}
            ghost={isGhostJourney(tr, packWalked)}
            mapDrawing={mapDrawing}
            isCleanMode={isCleanMode}
            saberScale={saberScale}
            path={fullPathOf(tr, trailPaths)}
            setHoverId={setHoverId}
            setLineHoverId={setLineHoverId}
            selectRef={selectRef}
          />
        );
      })}
      {areas.map((tr) => (only && !mapDrawing && inlineDetailId !== tr.id && !only.has(tr.id)) ? null : (
        <AreaCircle key={`area-${tr.id}`} tr={tr} mapDrawing={mapDrawing} selectRef={selectRef} />
      ))}
    </>
  );
});

// Hlási hore ŠKÁLU hrúbky trasy (issue #49) — nie surový zoom. Bucket z trailSaberScale sa mení
// len na pár stupňoch, takže sa 77 polyline neprekresľuje pri každom kroku zoomu. Rovnaký vzor
// (stabilný useCallback) ako ViewportWatcher vyššie — inak sa listener pri každom renderi
// odhlasuje/prihlasuje a vie prepásť udalosť z FitBounds.
function SaberScaleWatcher({ onChange }: { onChange: (k: number) => void }) {
  const map = useMap();
  const emit = useCallback(() => { onChange(trailSaberScale(map.getZoom())); }, [map, onChange]);
  useEffect(() => { emit(); }, [emit]);
  useMapEvent('zoomend', emit);
  return null;
}

// bbox trasy × výrez mapy. Stačí PRIENIK obálok — dlhá journey, ktorá cez výrez len prechádza,
// tak ostane v zozname (bod na trase vnútri výrezu by ju pri hrubom samplovaní vedel stratiť).
const boxIntersects = (a: ViewBox, b: ViewBox) => a.s <= b.n && a.n >= b.s && a.w <= b.e && a.e >= b.w;

// Matej 2026-07-27 (druhé kolo): dashArray pattern nesadol ("nemáči sa mi to"). Náhrada — pod
// pevnou čierno-zlatou čiarou (nedotknutá, LOCKED "rastúce územie" vzhľad) pridaná JEDNA extra
// vrstva so šírkou v REÁLNYCH METROCH (Matejov rozsah 200-500m, stred 350m) pri 50% opacity.
// Real-world šírka prirodzene škáluje s metersPerPixel(zoom): pri bežnom prezeraní (z9-11) je
// sub-pixel tenká → neviditeľná, súčasný bold vzhľad nezmenený. Pri priblížení na hraničný
// úsek narastie na desiatky px → mäkký priehľadný pás, cez ktorý presvitá trasa. Vlastný
// zoom-state žije TU (rovnaký vzor ako TripMarkers vyššie), nie zdvíhaný do PackMap.
const TERRITORY_ZONE_WIDTH_M = 350;
const TERRITORY_ZONE_MIN_PX = 3;
const TERRITORY_ZONE_MAX_PX = 160;
// Matej 2026-07-27 (tretie kolo, na živom priblížení ~z15): "pri takomto zoome už vylúč tú
// zlatú s čiernym lemom a nechaj len tú širokú priesvitnú" — pevná čiara pri hraničnom
// priblížení prekáža rovnako ako predtým dashArray. Fade namiesto tvrdého cutoffu (žiadny
// skok pri prekročení hranice zoomu): plná od z<=CASING_FADE_START, preč od z>=CASING_FADE_END.
const CASING_FADE_START = 12;
const CASING_FADE_END = 14;
// metersPerPixel žije teraz v `src/components/geo/geoMath.ts` — zdieľané s <FogLayer/>
// (predtým dve kópie, viď spec-hmla.md bod 6 zadania).
// Hranice kreslí KAŽDÁ krajina, ktorú riešime (výlety, body z OSM, veterinári), nie len tá s výletom
// (Matej 21. 11. 2026: „všade, kde budeme riešiť rôzne značky na mape, potrebujeme vykresliť aj hranice").
// Do 21. 11. ich mali len SK, CH a SI; CZ, AT, HU a PL polygón mali, ale nekreslil sa.
const BORDER_COUNTRIES = Object.keys(COUNTRY_BORDERS);
function TerritoryBorders({ countries }: { countries: string[] }) {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  const onZoomEnd = useCallback(() => setZoom(map.getZoom()), [map]);
  useMapEvent('zoomend', onZoomEnd);
  const zoneWeight = Math.min(TERRITORY_ZONE_MAX_PX, Math.max(TERRITORY_ZONE_MIN_PX, TERRITORY_ZONE_WIDTH_M / metersPerPixel(CENTER[0], zoom)));
  const casingFade = 1 - Math.min(1, Math.max(0, (zoom - CASING_FADE_START) / (CASING_FADE_END - CASING_FADE_START)));

  return (
    <>
      {countries.flatMap((iso) => {
        const rings = COUNTRY_BORDERS[iso];
        if (!rings) {
          if (import.meta.env.DEV) console.warn(`[territory] chýba hraničný polygón pre '${iso}' — dogeneruj cez scripts/gen_borders.py a doplň do countryBorders.ts`);
          return [];
        }
        return rings.flatMap((ring, i) => [
          <Polygon key={`border-${iso}-${i}-zone`} positions={ring} pathOptions={{ color: T.cardEdge, weight: zoneWeight, opacity: 0.5, fill: false, interactive: false, lineJoin: 'round' }} />,
          <Polygon key={`border-${iso}-${i}-casing`} positions={ring} pathOptions={{ color: '#0A0A0A', weight: 11, opacity: 0.9 * casingFade, fill: false, interactive: false, lineJoin: 'round' }} />,
          <Polygon key={`border-${iso}-${i}-gold`} positions={ring} pathOptions={{ color: T.cardEdge, weight: 2.5, opacity: 0.9 * casingFade, fillColor: T.cardEdge, fillOpacity: 0.03 * casingFade, interactive: false, lineJoin: 'round' }} />,
        ]);
      })}
    </>
  );
}

type MapMarkerItem =
  | { kind: 'single'; p: MapPoint }
  | { kind: 'cluster'; lat: number; lon: number; count: number };

// vykresľuje VŠETKY body (trip pily + vodné plochy) v jednej vrstve podľa aktuálneho zoomu
// (zadanie 2.3) a pri z<12 ich pixelovo zhlukuje (zadanie 2.4, port z pins-proto.html render()).
// Vlastný stav zoomu/prepočtu žije TU (nie v PackMap), rovnaký vzor ako FitBounds/MapRefBridge
// vyššie — mapa naň reaguje cez zoomend/moveend, prepočet len pre body vo viditeľných bounds.
/** Názov výletu ide do `divIcon` ako HTML reťazec — apostrof v „Havrania skala" je neškodný,
 *  ale meno z členského výletu píše človek, takže sa nesmie vlievať surové. */
function escapeHtml(v: string): string {
  return v.replace(/[&<>"']/g, (c) => (
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'
  ));
}

/**
 * NÁZVY EXISTUJÚCICH TRÁS POČAS KRESLENIA (2026-08-25, Matej: „musí tam byť pilulka
 * s názvom tej trasy").
 *
 * Prečo vlastná vrstva a nie <TripMarkers>: tá nesie kilometre, piktogramy náročnosti
 * a zhlukové bubliny s počtom — počas kreslenia je to hluk, ktorý prekričí kreslenú
 * trasu. Tu ide o jedinú otázku: „ako sa volá to, čo tu už je". Preto holý názov.
 *
 * ⚠️ KLIKÁ SA PILULKA, NIE ČIARA. Lock z 23. 8. („pri kreslení sa nemôže stať, aby sa
 * otvorilo niečo iné") vznikol preto, že klik na stlmenú čiaru otváral cudzí výlet
 * namiesto položenia kotvy — trafiť čiaru pri kreslení je totiž ľahké a nechcené.
 * Pilulka je malý zámerný terč nad trasou, takže tá zámena nehrozí: čiara ostáva hluchá
 * (`handlers = undefined` nižšie) a kotva sa naďalej položí, kamkoľvek klikneš do mapy.
 */
function DrawTrailNames({ points, onPick }: { points: MapPoint[]; onPick: (tr: HeroTrail) => void }) {
  const map = useMap();
  const [tick, setTick] = useState(0);
  // stabilná referencia — inak sa listener pri každom renderi odhlasuje a prihlasuje
  // (tá istá pasca, ktorá je popísaná v TripMarkers nižšie).
  const bump = useCallback(() => setTick((n) => n + 1), []);
  useMapEvent('moveend', bump);
  useMapEvent('zoomend', bump);

  /**
   * ⚠️ NÁZOV AŽ VTEDY, KEĎ SA DÁ KRESLIŤ (Matej 2026-08-25, na telefóne: „v prvom kroku aj
   * v náhľade kde je mapka vidno pilulky s názvami tripov, vyzerá to hrozne — tu treba dať len
   * malinké piny a zobraziť názov až pri úplnom zoome, kedy sa dá kresliť").
   *
   * Pri pohľade na celé Slovensko sa desať názvov preloží cez seba do jednej kaše (screenshot
   * 25. 8.) — meno je dlhé a mapa je vtedy malá. Prah je preto `TRIP_HOLD_MIN_ZOOM`, teda
   * TO ISTÉ číslo, od ktorého sa smie položiť prvá kotva: kým sa kresliť nedá, otázka „ako sa
   * to volá" ešte nie je na rade, stačí vedieť ŽE tam niečo je. Zámerne sa neladí vlastným
   * číslom — dva prahy o jednej veci sa rozídu.
   */
  const named = map.getZoom() >= TRIP_HOLD_MIN_ZOOM;

  const visible = useMemo(() => {
    const bounds = map.getBounds();
    return points
      .filter((p) => bounds.contains([p.lat, p.lon]))
      .slice(0, named ? DRAW_NAME_MAX : DRAW_PIN_MAX);
    // `tick` je zámerná závislosť: prekreslenie po posune mapy, nie po zmene dát.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, map, tick, named]);

  return (
    <>
      {visible.map((p) => {
        // NÁROČNOSŤ NESIE FARBA (Matej 2026-08-25: „treba ukázať aj náročnosť"). Je to tá istá
        // os aj tie isté tokeny ako na markeroch mapy (`DIFF_COLOR`) — nie nová farebná reč.
        // Vodné plochy a výlety bez zapísanej náročnosti dostanú neutrálnu, nie náhodnú:
        // vymyslieť im stupeň by bolo tvrdenie, ktoré v dátach nie je.
        const color = (p.tr.diff && DIFF_COLOR[p.tr.diff]) || 'rgba(243,233,255,0.55)';
        const html = named
          ? `<span class="trp-dname"><i class="trp-dname-d" style="background:${color}"></i>${escapeHtml(p.tr.name)}</span>`
          : `<span class="trp-dpin" style="background:${color}"></span>`;
        return (
          <Marker
            key={`dn-${p.id}`}
            position={[p.lat, p.lon]}
            icon={L.divIcon({ className: '', html, iconSize: [0, 0] })}
            eventHandlers={{ click: (e) => { L.DomEvent.stopPropagation(e as unknown as Event); onPick(p.tr); } }}
          />
        );
      })}
    </>
  );
}

function TripMarkers({ points, hoverId, inlineDetailId, onHover, onSelect }: {
  points: MapPoint[]; hoverId: string | null; inlineDetailId: string | null;
  onHover: (id: string | null) => void; onSelect: (tr: HeroTrail) => void;
}) {
  const map = useMap();
  const { lang } = useLang();
  const mg = useMagnetPreview();
  const [zoom, setZoom] = useState(() => map.getZoom());
  const [moveTick, setMoveTick] = useState(0);
  // 2026-07-27: handler MUSÍ mať stabilnú referenciu (useCallback), inak useMapEvent pri KAŽDOM
  // renderi odhlási starý a prihlási nový listener — a keď FitBounds (sused v <MapContainer>,
  // skôr v strome) vo SVOJOM effecte v tom istom commite synchrónne zavolá map.fitBounds(...),
  // vie sa trafiť presne do okna medzi odhlásením a prihlásením → zoomend/moveend sa stratí
  // a mapa ostane trvalo v starej vrstve (zistené na výbere vodného tripu: fitBounds({maxZoom:14,
  // animate:false}) skočí na z14, ale markery ostali bodky zo z9).
  const onZoomEnd = useCallback(() => setZoom(map.getZoom()), [map]);
  const onMoveEnd = useCallback(() => setMoveTick((n) => n + 1), []);
  useMapEvent('zoomend', onZoomEnd);
  useMapEvent('moveend', onMoveEnd);
  // ⚠️ 2026-08-26: počiatočný `useState(() => map.getZoom())` zachytí zoom PRED tým, než mapu
  // dorámuje `FitBounds` (sused v strome, beží vo svojom effecte s `animate:false`). Jeho
  // `zoomend` sa trafí do okna, kým tento listener ešte nie je pripojený, takže sa stratí a stav
  // ostane natrvalo na `zoom={9}` z `<MapContainer>` — hoci mapa reálne stojí na z8 (celé
  // Slovensko). Markery potom kreslia vrstvu pre CUDZÍ zoom a nie je to na nich vidieť: pri
  // starom pásme km (z8–z11) padli obe čísla do toho istého pásma, takže sa chyba prejavila až
  // keď sa spodná hranica zdvihla na 9 a diaľkové mali stratiť km — po tvrdom načítaní stránky
  // ich ďalej ukazovali. Sync na macrotask beží AŽ po effectoch súrodencov, teda po dorámovaní.
  useEffect(() => {
    const sync = () => setZoom(map.getZoom());
    const id = window.setTimeout(sync, 0);
    map.whenReady(sync);
    return () => window.clearTimeout(id);
  }, [map]);
  const tier = mapTier(zoom);
  const lakes = useMemo(() => lakeSpots(points, zoom, map), [points, zoom, map]);

  const items = useMemo<MapMarkerItem[]>(() => {
    // bounds filter platí pre VŠETKY vrstvy (zadanie 2.4: "len pre markery vo getBounds().pad(.35)"),
    // nielen pre zhlukované — port z prototypu, kde `vis` počíta raz na vrchu render() a používa sa
    // aj vo vetve T===2 (viď pins-proto.html).
    const bounds = map.getBounds().pad(0.35);
    // Magistrála na prevzatie (čiernobiela vlajka) až zblízka — zďaleka len zahusťovala mapu
    // (Matej 10. 11. 2026: „tie priesvitné vlajky zobrazuj až neskôr pri bližšom zoome").
    const vis = points.filter((p) => bounds.contains([p.lat, p.lon]) && !(MAP_STICKERS_ON && p.ghost && zoom < GHOST_MIN_ZOOM));
    if (tier === 2) return vis.map((p) => ({ kind: 'single', p }));

    // Diaľkové sa NEZHLUKUJÚ, kým nesú km (Matej 2026-07-27) — majú vyzerať dôležito a vzácne,
    // a pohltenie do bubliny s počtom by ich z mapy zmazalo. Mimo toho pásma (celá Európa) sú to
    // už len bodky a zhlukujú sa ako všetko ostatné — inak sa na seba nakopia.
    // V appke stojí magistrála ako vlajka samostatne na každom zoome (10. 11. 2026), bodka zanikla.
    const far = MAP_STICKERS_ON && zoom < MAP_NEAR_ZOOM;
    const standsAlone = (p: MapPoint) => !far && (pointIsPill(p, zoom) || (MAP_STICKERS_ON && p.journey));
    const pillPts = vis.filter(standsAlone);
    const lakePts = vis.filter((p) => lakes.has(p.id));
    const rest = vis.filter((p) => !standsAlone(p) && !lakes.has(p.id));

    // 1) hrubé zhluky — greedy podľa vzdialenosti v pixeloch (stabilné poradie zľava dole,
    //    nech ten istý výrez dá vždy ten istý výsledok a bubliny pri pane neposkakujú).
    type Cl = { x: number; y: number; pts: MapPoint[] };
    const seedR = far ? farClusterM(zoom) / metersPerPixel(map.getCenter().lat, zoom) : MAP_STICKERS_ON ? flagPx(zoom) * 0.9 : tier === 0 ? 34 : 28;
    const proj = rest
      .map((p) => { const pt = map.latLngToContainerPoint([p.lat, p.lon]); return { p, x: pt.x, y: pt.y }; })
      .sort((a, b) => a.x - b.x || a.y - b.y);
    const taken = new Array<boolean>(proj.length).fill(false);
    const cls: Cl[] = [];
    for (let i = 0; i < proj.length; i++) {
      if (taken[i]) continue;
      taken[i] = true;
      const group = [proj[i]];
      for (let j = i + 1; j < proj.length; j++) {
        if (taken[j]) continue;
        if (Math.hypot(proj[j].x - proj[i].x, proj[j].y - proj[i].y) <= seedR) { taken[j] = true; group.push(proj[j]); }
      }
      cls.push({
        x: group.reduce((s, g) => s + g.x, 0) / group.length,
        y: group.reduce((s, g) => s + g.y, 0) / group.length,
        pts: group.map((g) => g.p),
      });
    }

    // pilulky sú prekážky so známym obdĺžnikom — ustúpenie sa počíta voči nim
    // (.trp-pill má top:-100% → sedí NAD bodom, preto je stred obdĺžnika o PILL_H/2 vyššie)
    const pillBoxes = pillPts.map((p) => {
      const pt = map.latLngToContainerPoint([p.lat, p.lon]);
      if (MAP_STICKERS_ON) {
        // vlajka + km pod ňou: jeden obdĺžnik od vrchu vlajky po spodok popisu
        const px = flagPx(zoom) + (p.journey ? JOURNEY_PLUS : 0);
        const hh = (px + LAKE_NAME_GAP + LAKE_NAME_H) / 2;
        return { cx: pt.x, cy: pt.y - px / 2 + hh, hw: Math.max(px, pillLabel(p, lang).length * LAKE_CHAR_PX) / 2 + PILL_GAP, hh: hh + PILL_GAP };
      }
      const w = pillLabel(p, lang).length * PILL_CHAR_PX + PILL_PAD_PX;
      return { cx: pt.x, cy: pt.y - PILL_H / 2, hw: w / 2 + PILL_GAP, hh: PILL_H / 2 + PILL_GAP };
    }).concat(lakePts.flatMap((p) => {
      const pt = map.latLngToContainerPoint([p.lat, p.lon]);
      const px = lakePx(p, zoom);
      const icon = { cx: pt.x, cy: pt.y, hw: px / 2 + PILL_GAP, hh: px / 2 + PILL_GAP };
      return lakes.get(p.id) ? [icon, lakeNameBox(pt.x, pt.y, p.lake!.name, px)] : [icon];
    }));
    // Bublina je súhrn, nie konkrétna trasa — posunúť ju o pár pixelov je prijateľné.
    // Pilulka je konkrétny výlet a NEHÝBE SA. Bodka (zhluk s 1 bodom) tiež nie — je to reálna
    // poloha jedného výletu, radšej prekryv než lož o tom, kde ten výlet je.
    const dodgeOne = (c: { x: number; y: number; pts: MapPoint[] }) => {
      if (c.pts.length === 1) return;
      const r = markSize(c.pts.length, zoom) / 2;
      pillBoxes.forEach((b) => {
        const dx = c.x - b.cx, dy = c.y - b.cy;
        const ox = b.hw + r - Math.abs(dx), oy = b.hh + r - Math.abs(dy);
        if (ox <= 0 || oy <= 0) return;
        // ustúp po kratšej osi — najmenší pohyb, ktorý prekryv rozviaže
        if (oy <= ox) c.y += (dy >= 0 ? 1 : -1) * Math.min(oy, NUDGE_MAX);
        else c.x += (dx >= 0 ? 1 : -1) * Math.min(ox, NUDGE_MAX);
      });
    };

    // 2) usadenie — kým sa dve bubliny dotýkajú, zlúč ich. Rozostup vychádza z PRIEMEROV
    //    oboch, takže veľká bublina si urobí viac miesta než malá. Guard je poistka proti
    //    cyklu, nie očakávaný stav (n je rádovo desiatky).
    //    ⚠️ Zlúčená bublina hneď ustúpi pilulkám — inak posledné zlúčenie posunie ťažisko
    //    späť pod pilulku a už to nikto neprepočíta (merané: takto prežil jeden prekryv
    //    `pill"113 km" × cluster"3" = 10px` aj po troch kolách ustupovania).
    //    Cyklus nehrozí: každé zlúčenie zmenší počet bublín o jednu.
    const settle = () => {
      for (let guard = 0; guard < 40; guard++) {
        let hit = false;
        for (let i = 0; i < cls.length && !hit; i++) {
          for (let j = i + 1; j < cls.length; j++) {
            const need = markSize(cls[i].pts.length, zoom) / 2 + markSize(cls[j].pts.length, zoom) / 2 + MARK_GAP;
            if (Math.hypot(cls[i].x - cls[j].x, cls[i].y - cls[j].y) < need) {
              const ni = cls[i].pts.length, nj = cls[j].pts.length;
              cls[i] = {
                x: (cls[i].x * ni + cls[j].x * nj) / (ni + nj),
                y: (cls[i].y * ni + cls[j].y * nj) / (ni + nj),
                pts: cls[i].pts.concat(cls[j].pts),
              };
              cls.splice(j, 1);
              dodgeOne(cls[i]);
              hit = true;
              break;
            }
          }
        }
        if (!hit) return;
      }
    };
    settle();

    // 3) ustúpiť km pilulkám aj bublinám, ktoré zlučovanie nespojilo (ležia ďalej než MARK_GAP,
    //    ale pilulka medzi nimi zavadzia). Ustúpenie vie dve bubliny priblížiť → settle() to
    //    dorieši zlúčením a to si samo znova ustúpi (viď dodgeOne v settle vyššie).
    cls.forEach(dodgeOne);
    settle();

    // 4) bublinu, ktorej stred je na obrazovke, vtiahni celú dovnútra — inak ju okraj preseká
    //    a z „13" ostane „3" (na mobile najviditeľnejšie). Bublinu so stredom MIMO obrazovky
    //    neťaháme: bola by to lož o polohe a na okraji by vznikla kopa.
    const size = map.getSize();
    cls.forEach((c) => {
      if (c.pts.length === 1) return;
      if (c.x < 0 || c.x > size.x || c.y < 0 || c.y > size.y) return;
      const r = markSize(c.pts.length, zoom) / 2 + 3;
      c.x = Math.min(Math.max(c.x, r), size.x - r);
      c.y = Math.min(Math.max(c.y, r), size.y - r);
    });
    cls.forEach(dodgeOne);
    settle();

    const solo: MapMarkerItem[] = pillPts.concat(lakePts).map((p) => ({ kind: 'single', p }));
    return solo.concat(cls.map((c): MapMarkerItem => {
      if (c.pts.length === 1) return { kind: 'single', p: c.pts[0] };
      const ll = map.containerPointToLatLng([c.x, c.y]);
      return { kind: 'cluster', lat: ll.lat, lon: ll.lng, count: c.pts.length };
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- moveTick je zámerný trigger prepočtu (pan), nie dáta sama
  }, [points, lakes, tier, zoom, map, moveTick, lang]);

  return (
    <>
      {items.map((it, i) => it.kind === 'cluster' ? (
        <Marker
          key={`cluster:${i}:${it.lat.toFixed(4)}:${it.lon.toFixed(4)}`}
          position={[it.lat, it.lon]}
          icon={clusterIcon(it.count, zoom)}
          eventHandlers={{ click: () => map.flyTo([it.lat, it.lon], Math.min(zoom + 2, 14), { duration: 0.6 }) }}
        />
      ) : (
        <Marker
          key={it.p.id}
          position={[it.p.lat, it.p.lon]}
          icon={pointIcon(it.p, hoverId === it.p.id || inlineDetailId === it.p.id, zoom, lang, !!mg && !isFreeTrip(it.p.id), !!lakes.get(it.p.id))}
          // pilulka nesie konkrétny údaj (km / názov plochy) a nehýbe sa, tak nech je aspoň
          // navrchu — prekryv s bublinou sa síce rieši ustúpením v bode 3, ale keď sa ustúpiť
          // nedá (NUDGE_MAX), nesmie skončiť tak, že číslo prekrojí polovica pilulky.
          // ⚠️ 2026-08-20 — VYBRANÁ/PODMYŠOU IDE NAD VŠETKO OSTATNÉ (Matej: „vždy musí byť
          // navrchu číslo s pils trasy ktorú označím"). Bez toho ju prekryl ktorýkoľvek sused,
          // ktorý má väčšiu zemepisnú šírku — Leaflet radí markery podľa Y súradnice, takže
          // poradie určuje NÁHODA polohy, nie dôležitosť. Zhoda s čiarou: tá ide dopredu cez
          // `bringToFront()` v tej istej situácii.
          zIndexOffset={
            (hoverId === it.p.id || inlineDetailId === it.p.id) ? 100000
              : pointIsPill(it.p, zoom) || lakes.has(it.p.id) ? 1000 : 0
          }
          eventHandlers={{
            mouseover: () => onHover(it.p.id),
            mouseout: () => onHover(null),
            click: () => onSelect(it.p.tr),
          }}
        />
      ))}
    </>
  );
}

const CSS = `
/* Základný font: bolo 'DM Sans', ktorý sa NIKDE nenačítava (index.html ťahá Cinzel, Inter,
   Space Grotesk, JetBrains Mono) → celý neCinzelový text padal na system-ui. Teraz Space
   Grotesk, presne ako pravidlo pre body v index.css. */
.trp-root{position:fixed;inset:0;overflow:hidden;background:#000;color:rgba(245,240,228,0.9);font-family:${FONT_UI};display:flex;flex-direction:column;}

/* ── top bar — lives ON the map, AllTrails "Search map" vzor. Sits between
   the floating panel's right edge and the right-side map control stack.
   Iterácia 10 (Matejov feedback — i9 full-width edge-to-edge header
   ODMIETNUTÝ): status riadok je späť FLOATING nad mapou, ako prvý riadok
   priamo v tomto topbare (nie samostatný full-width sibling nad celou
   stránkou) — rovnaká pozícia ako v iterácii 8. Jediná zmena oproti i8 je
   šírka .trp-status-row (viď nižšie) — teraz 100% tohto topbaru, nech
   zodpovedá search-a-place/top-filter riadku pod ňou. ── */
.trp-topbar{position:absolute;top:20px;left:${MAP_EDGE + DOCK_COL_W + MAP_EDGE}px;right:${MAP_EDGE}px;z-index:700;display:flex;flex-direction:column;gap:10px;}
.trp-topsearchrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.trp-floatsearch{position:relative;flex:1 1 260px;min-width:220px;}
.trp-floatsearch .trp-mapsug{position:absolute;top:calc(100% + 8px);left:0;right:0;margin-top:0;}
/* bod 3 (iterácia 11): Activity/Difficulty/Popularity už NIE SÚ zabalené v samostatnom
   glass boxe (.trp-topfilters zrušený) — sú to teraz totožné, borderless polia priamo
   v .trp-topsearchrow, rovnaká výška/radius/glass ako search-a-place vedľa nich. */
.trp-tagdd-btn{flex:1 1 140px;min-width:120px;background:${T.glass};backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid ${T.onDarkBorder};border-radius:12px;padding:12px 16px;box-shadow:0 6px 22px rgba(0,0,0,0.4);color:${T.onDark};font-family:inherit;font-size:16px;cursor:pointer;outline:0;}
/* ⚠️ .trp-toprow-select ZANIKOL 2026-08-26. Náročnosť aj Návštevnosť sú vlastné rozbaľovačky
   (TripPickDropdown) — natívny select nevie vykresliť značku náročnosti a jeho zoznam kreslí
   prehliadač, takže sa otváral čierny. Trieda tu nesmie ostať ako sirota: prvý, kto by ju
   niekde uvidel, by predpokladal, že filtre hlavičky sú stále systémové polia. */
/* Tags multi-select trigger (Matej 2026-07-27) — presne rovnaký look ako susedné
   .trp-toprow-select, len navyše button-špecifiká (text-align, chevron, aktívny stav). */
.trp-tagdd-btn{position:relative;display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;box-sizing:border-box;text-align:left;}
.trp-tagdd-btn.on{border-color:${GOLD};color:${GOLD};}
.trp-tagdd-chevron{flex-shrink:0;opacity:.7;font-size:10px;}
.trp-tagdd-panel{position:absolute;top:calc(100% + 8px);right:0;z-index:41;min-width:210px;max-height:420px;overflow-y:auto;background:rgba(6,5,3,0.94);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid ${T.onDarkBorder};border-radius:12px;box-shadow:0 12px 34px rgba(0,0,0,0.55);padding:12px;}
.trp-tagdd-eyebrow{display:block;font-family:${FONT_UI};font-weight:500;font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:${T.onDarkDim};margin-bottom:8px;}
.trp-tagdd-row{display:flex;align-items:center;gap:8px;width:100%;padding:8px 4px;background:none;border:0;cursor:pointer;font-family:${FONT_UI};font-size:12px;color:${T.onDark};opacity:.75;text-align:left;}
.trp-tagdd-row.on{color:${GOLD};font-weight:600;opacity:1;}
.trp-tagdd-row:hover{background:rgba(201,154,63,0.14);border-radius:8px;}
/* ⚠️ PRIAMY POTOMOK (znak >), nie ktorýkoľvek span. Bez neho pravidlo trafí AJ značku vnútri
   položky (tá je prvým dieťaťom svojho obalu), dá jej flex:1 a z 9px kruhu sa stane pruh cez
   pol panela — presne to sa stalo pri prvom nasadení TripPickDropdown. */
.trp-tagdd-row > span:first-child{flex:1;}
.trp-tagdd-clear{display:block;width:100%;text-align:center;margin-top:6px;padding-top:8px;border-top:1px solid ${T.onDarkHair};background:none;border-left:0;border-right:0;border-bottom:0;font-family:${FONT_UI};font-weight:600;font-size:12px;letter-spacing:0.02em;color:${T.onDarkDim};cursor:pointer;}
.trp-tagdd-clear:hover{color:${GOLD};}

/* ── Jednovoľbová rozbaľovačka (TripPickDropdown) — Náročnosť, Návštevnosť, Región, Aktivity.
   Nesie tie isté .trp-tagdd-* triedy ako filter tagov; tu sú len tri veci navyše, ktoré
   viacvoľbový filter nepotrebuje: obal (podiel šírky), zvolená hodnota v tlačidle a značka
   pred položkou. */
.trp-pickdd-wrap{flex:1 1 140px;min-width:120px;}
/* Zvolená hodnota sa REŽE, nezalamuje: tlačidlo stojí v rade s ďalšími dvomi a musí držať
   jednu výšku. Šípka vpravo si drží miesto (flex-shrink:0 na .trp-tagdd-chevron). */
.trp-pickdd-cur{display:inline-flex;align-items:center;gap:7px;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;}
.trp-pickdd-item{display:inline-flex;align-items:center;gap:8px;flex:1;min-width:0;}
/* Emoji vždy s FONT_EMOJI — bez neho sadne na Windows čiernobiely textový variant
   (to isté pravidlo ako značky na mape, markEmoji.ts). */
.trp-pickdd-emoji{font-family:${FONT_EMOJI};font-size:14px;line-height:1;flex-shrink:0;}

/* place-search box — iterácia 9 (Matejov feedback bod 2): tmavá/glass karta
   (bola svetlý papyrus), ladí s ostatnými tmavými prvkami nad mapou. */
/* Zvisly padding nesie INPUT, nie obal (2026-09-19). Namerane na 390 px: pilulka
   285x40, input v nej 238x24 - klik na jej okraj nezafokusoval NIC, cize clovek tukol
   na pole a appka mlcala. Padding sa len prestahoval dovnutra, takze vyska pilulky
   ani vzhlad sa nemenia; menia sa hranice, ktore reaguju na prst. */
.trp-mapsearch{display:flex;align-items:center;gap:9px;width:100%;background:${T.glass};backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid ${T.onDarkBorder};border-radius:12px;padding:0 16px;box-shadow:0 6px 22px rgba(0,0,0,0.4);}
.trp-mapsearch img{width:15px;height:15px;filter:brightness(0) invert(1);opacity:0.6;flex-shrink:0;}
/* ⚠️ 16 px — iOS Safari inak pri kliknutí do poľa priblíži celý dokument a ovládanie
   ukotvené k okrajom mapy vypadne mimo obrazovky (feedback_dogypt_form_input_recurring_bugs;
   presne toto zhodilo hľadanie miesta v kreslení 23. 8.). Platí na každý input nad mapou. */
.trp-mapsearch input{background:transparent;border:0;outline:0;color:${T.onDark};font-size:16px;width:100%;font-family:inherit;padding:12px 0;align-self:stretch;box-sizing:border-box;}
.trp-mapsearch input::placeholder{color:${T.onDarkDim};}
.trp-mapsug{background:rgba(6,5,3,0.94);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid ${T.onDarkBorder};border-radius:12px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,0.5);max-height:260px;overflow-y:auto;}
.trp-mapsug-item{padding:12px 16px;cursor:pointer;border-bottom:1px solid ${T.onDarkHair};transition:background .12s;}
.trp-mapsug-item:last-child{border-bottom:0;}
.trp-mapsug-none{cursor:default;font-family:${FONT_UI};font-size:12px;letter-spacing:.02em;color:${T.onDarkDim};}
.trp-mapsug-none:hover{background:transparent;}
.trp-mapsug-item:hover{background:rgba(201,154,63,0.18);}
.trp-mapsug-name{font-size:14px;color:${T.onDark};font-weight:600;}
.trp-mapsug-sub{font-size:12px;color:${T.onDarkDim};margin-top:1px;}

/* ── floating dark "Explore" panel — margined off top/left/bottom, rounded,
   gold-pale border + shadow. Map is full-bleed behind it (position:relative). ── */
.trp-sidebar{position:absolute;top:20px;left:20px;bottom:20px;width:${DOCK_COL_W}px;max-width:calc(100vw - 40px);background:${T.glass};backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid ${T.onDarkBorder};border-radius:16px;box-shadow:0 24px 64px rgba(0,0,0,0.55),inset 0 1px 0 rgba(245,240,228,0.06);display:flex;flex-direction:column;min-height:0;overflow:hidden;z-index:20;}

/* top block (status/greeting/search/pills/country/filters) — fixed, does NOT
   scroll; only .trp-cards-scroll below it does (= "sticky" behavior via layout). */
.trp-sidebar-top{flex:0 0 auto;display:flex;flex-direction:column;gap:13px;padding:16px 16px 12px;}

/* status riadok — floating (iterácia 8), nad search-a-place;
   km/trips/wishlist staty z lokálneho stavu. Vlastná glass karta, lebo stojí
   priamo nad mapou (nie v už-glass paneli). Iterácia 10: width fit-content →
   100% (rozšírené na celú šírku topbaru, zarovnané so search-a-place/
   top-filter riadkom pod ňou; pozícia/floating charakter nezmenené).
   D4 nav rework (2026-07-24): avatar (.trp-status-avatar, i15 bod 1) ODSTRÁNENÝ —
   žije v zdieľanom bottom nave (PackBottomNav), duplicita zrušená.
   Matej 2026-07-26: obsah rozdelený na tri bloky (.trp-status-left / -center / .trp-headright). */
.trp-status-row{display:flex;align-items:center;gap:16px;flex-wrap:wrap;width:100%;background:${T.glass};backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid ${T.onDarkBorder};border-radius:14px;padding:12px 16px;box-shadow:0 10px 30px rgba(0,0,0,0.35);}

/* TROJDIELNY header (Matej 2026-07-26): [LEVEL] — [TRIPSTATS/TRIPLIST/ADD TRIP] — [messages+bell].
   Krajné bloky nesú flex:1 1 0 (rovnaký podiel voľného miesta), stredný len svoj obsah → stredný
   klaster sedí v skutočnej osi riadku, nezávisle od toho aká dlhá je ľavá/pravá strana. */
.trp-status-left{flex:1 1 0;min-width:0;display:flex;align-items:center;}
/* Obal dosky vo výreze hlavičky. Mimo bledého PC skinu NEEXISTUJE (display:contents) — jeho
   deti sa správajú, akoby stáli priamo v .trp-status-row. Tvar dostane až v PALE_CSS. */
.trp-status-plate{display:contents;}
.trp-status-center{flex:0 1 auto;display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;}
.trp-stat-pill{display:flex;align-items:center;gap:6px;background:rgba(245,240,228,0.07);border:1px solid ${T.onDarkBorder};border-radius:999px;padding:8px 16px;}
.trp-stat-pill img{width:14px;height:14px;filter:brightness(0) invert(1);opacity:.75;flex-shrink:0;}
/* Obsah pilulky = dáta (počet výletov, km, názov zoznamu) → FONT_UI. Číslice v Space Grotesku
   sú tabular-ish a pri 13px čitateľnejšie než Cinzel serifka. */
.trp-stat-pill span{font-family:${FONT_UI};font-weight:600;font-size:12px;color:${GOLD};line-height:1;}
.trp-stat-pill b{font-family:${FONT_UI};font-weight:600;font-size:12px;letter-spacing:0.02em;color:rgba(245,240,228,0.92);white-space:nowrap;}
button.trp-stat-pill{cursor:pointer;transition:all .15s;}
button.trp-stat-pill:hover{border-color:${GOLD};}
button.trp-stat-pill.on{background:${GOLD};border-color:${GOLD};}
button.trp-stat-pill.on span,button.trp-stat-pill.on b{color:${INK};}
/* FARBA PÁSMA (2026-08-24): pilulka už nie je vždy zlatá — gradient aj inkoust berie
   z premenných --tier-a / --tier-b / --tier-ink, ktoré na element vešia tierVars(level)
   z @/lib/packTiers. Fallback v každom var() drží pôvodnú zlatú, takže povrch bez
   premenných vyzerá presne ako predtým.
   Pásmo = tri levely; deväť pásiem za celú cestu, sadu vybral Matej 23. 8.
   LEVEL — rang + číslo. Dve role, dve roly písma (Matej 2026-07-26 „ten level si odflákol" —
   pôvodne bolo všetko Cinzel, takže tam nebol žiadny kontrast, len rozdiel veľkostí):
     PÚTNIK = rang  → FONT_TITLE (identita)
     1      = číslo → FONT_UI 600, veľké
   Základ tu je gradientový TEXT (background-clip:text, glyf priehľadný → glow musí byť
   filter:drop-shadow, nie text-shadow). V hlavičke mapy ho .trp-midentity .trp-level-num
   nižšie prebíja na PLNÚ zlatú pilulku — na oboch šírkach (Matej 2026-08-05). Popisok „Lvl"
   sa už nerenderuje nikde (Matej 2026-08-03: „to LVL ma ruší"). */
.trp-level{display:inline-flex;align-items:baseline;gap:9px;flex-shrink:0;padding-right:4px;white-space:nowrap;}
/* ── IDENTITA V HLAVIČKE MAPY — JEDEN BLOK PRE OBE ŠÍRKY (2026-08-05) ──────────
   Matej: „pri PILGRIM nie je profilová foto ako sme si povedali je to len na mobile… aj ten
   level (urob to tak aj na PC)". Desktop mal do 5. 8. vlastný kus kódu (rang + „Lvl N" ako
   holý gradientový text, bez avatara, bez podriadku, neklikateľný) a rozišiel sa s mobilom.
   Teraz je to jeden renderIdentity() a JEDNA sada tried — preto tieto pravidlá žijú TU,
   v globálnom CSS, a nie v @media (max-width:760px).
   Klik vedie na /pack/map/triplist?tab=stats (tam žije ⓘ s legendou bodov) — z PC sa tam
   predtým nedalo dostať vôbec. Blok je klikací, ale nevyzerá ako tlačidlo: je to identita,
   nie akcia. */
.trp-midentity{display:flex;align-items:center;gap:9px;min-width:0;background:none;border:none;padding:0;cursor:pointer;text-align:left;}
/* ── AVATAR NESIE RANG (Matej 2026-08-28) ───────────────────────────────────────
   Prstenec = POSTUP V LEVELI (levelInfo.pct z levelProgress, ten istý údaj ako
   progressbar vo vysvedčení), číslo levelu sedí NA JEHO OKRAJI. Je to jediný variant
   z nákresu, ktorý pridáva informáciu, čo na obrazovke nebola vôbec — koľko chýba do
   ďalšieho levelu. Tým sa rang presťahoval k avatarovi a slovo PÚTNIK prestalo byť
   jediným nositeľom „kde som", čo je dôvod, prečo ho mobil nižšie môže vypustiť.
   ⚠️ Fotka je naďalej 34 px — obal je väčší o lem a medzeru, nie fotka menšia. */
.trp-avwrap{position:relative;flex:0 0 auto;width:${AV_D}px;height:${AV_D}px;display:grid;place-items:center;}
.trp-avwrap svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;}
.trp-mavatar{width:34px;height:34px;border-radius:50%;flex:0 0 auto;object-fit:cover;border:1.5px solid ${GOLD};box-shadow:0 0 0 1px rgba(0,0,0,0.5);}
.trp-avwrap .trp-mavatar{border:none;position:relative;z-index:1;}
.trp-mavatar--initial{display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#2a2317,#14110b);color:${GOLD};font-family:${FONT_UI};font-weight:600;font-size:14px;line-height:1;}
.trp-midentity-txt{display:flex;flex-direction:column;gap:2px;min-width:0;}
.trp-midentity .trp-level{gap:7px;}
.trp-midentity .trp-level-name{font-size:12px;letter-spacing:.14em;}
/* Matej 2026-08-03: „LVL daj do oranžovej pill alebo inak vizuálne zvýrazni" — level je PLNÁ
   zlatá pilulka (nie gradientový text), a od 5. 8. aj na PC („daj tiež lvl do pils ako na
   mobile"). Preto sa musí zhasnúť aj background-clip aj -webkit-text-fill-color — samotné
   color: by pri background-clip:text neprebilo priehľadnú výplň písma.
   Popisok „Lvl" je preč na OBOCH šírkach (Matej 3. 8.: „to LVL ma ruší") — v pilulke je holé
   číslo a rang vedľa (PILGRIM) povie, čo to je. */
.trp-midentity .trp-level-num{align-items:center;padding:4px 12px 4px;border-radius:999px;background:linear-gradient(135deg,var(--tier-a,#F5C73D),var(--tier-b,#E69E1A));-webkit-background-clip:border-box;background-clip:border-box;color:var(--tier-ink,${INK});-webkit-text-fill-color:var(--tier-ink,${INK});filter:none;box-shadow:0 2px 8px var(--tier-glow,rgba(245,199,61,0.28));transition:background .5s,color .5s,box-shadow .5s;}
.trp-midentity .trp-level-num em{font-size:14px;}
/* Číslo NA OKRAJI avatara. Lem --notch-rim je farba podkladu POD ním — na tmavej mobilnej
   hlavičke sklo, na papyrusovom PC doska; bez neho číslo splýva s prstencom. Trieda ostáva
   .trp-level-num, takže klik naň naďalej otvára panel pásiem (closest v renderIdentity). */
.trp-avwrap .trp-level-num--notch{position:absolute;z-index:3;right:-2px;bottom:-2px;width:20px;height:20px;padding:0;border-radius:50%;justify-content:center;align-items:center;box-shadow:0 2px 7px var(--tier-glow,rgba(245,199,61,0.28)),0 0 0 2px var(--notch-rim,#171009);}
.trp-avwrap .trp-level-num--notch em{font-size:12px;}
/* ⚠️ KLIK NA ČÍSLO OTVÁRA PANEL PÁSIEM, a 20 px bublina je pod dotykovým prahom — predtým to
   bola pilulka v riadku (~34×22). Kresba ostáva malá, klikacia plocha sa zväčšuje neviditeľným
   štvorcom: bez neho sa na telefóne trafíš do identity a odletíš na triplist. */
.trp-avwrap .trp-level-num--notch::after{content:'';position:absolute;left:50%;top:50%;width:34px;height:34px;transform:translate(-50%,-50%);border-radius:50%;}
/* ── MOBIL: DVA RIADKY S ČÍSLAMI NAMIESTO SLOVA PÚTNIK (Matej 2026-08-28) ──────
   „na mobile to nebude vychádzať a preto tam nebude slovo putnik ale namiesto neho tam bude
   v dvoch riadkoch - km a počet tripov."
   Nahradilo jednoriadkový .trp-mstats („12 výletov · 148 km"), ktorý zanikol — ten istý
   údaj, len rozložený tak, aby bol čitateľný bez slova, ktoré sa na 390 px nezmestí.
   Zapnuté LEN v mobilnej vetve; na PC ostáva rang, lebo tam je naň miesto. */
.trp-mstats2{display:none;flex-direction:column;gap:1px;min-width:0;}
/* PC rad štatistík — na mobile skrytý, zapína ho PC skin (.trp-topbar). */
.trp-pcstats{display:none;align-items:center;gap:16px;min-width:0;}
.trp-pcstats > span:not(.trp-pcsep){display:flex;align-items:baseline;gap:4px;white-space:nowrap;}
.trp-pcstats b{font-family:${FONT_UI};font-weight:600;font-size:20px;letter-spacing:0;line-height:1;font-variant-numeric:tabular-nums;}
.trp-pcstats i{font-family:${FONT_UI};font-style:normal;font-weight:500;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;}
.trp-pcsep{width:1px;height:24px;flex:0 0 1px;}
.trp-mstats2 span{display:flex;align-items:baseline;gap:5px;white-space:nowrap;line-height:1.05;}
.trp-mstats2 b{font-family:${FONT_UI};font-weight:600;font-size:16px;letter-spacing:0;color:rgba(245,240,228,0.94);font-variant-numeric:tabular-nums;}
/* 9px -> 10px (2026-09-19): deviatka je MIMO brandovej stupnice, najmensia povolena
   hodnota je PACK_TEXT.micro = 10. Zdvih je jeden pixel a riadok sa nerozbil
   (overene fotkou na 390 aj 500 px), takze to nie je zmena dizajnu, ale navrat
   k systemu. Struktura z locku - dva riadky km + vylety - ostava nedotknuta. */
.trp-mstats2 i{font-family:${FONT_UI};font-style:normal;font-weight:500;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:${T.onDarkDim};}
.trp-midentity:hover .trp-level-name{color:#fff;}
.trp-level-name{font-family:${FONT_TITLE};font-weight:700;font-size:14px;letter-spacing:0.22em;text-transform:uppercase;color:rgba(245,240,228,0.92);}
.trp-level-num{display:inline-flex;align-items:baseline;gap:5px;font-family:${FONT_UI};line-height:1;background:linear-gradient(135deg,var(--tier-a,#F5C73D),var(--tier-b,#E69E1A));-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 7px var(--tier-glow,rgba(245,199,61,0.35)));}
.trp-level-num em{font-style:normal;font-weight:600;font-size:20px;letter-spacing:0;}
/* CTA tlačidlo → Cinzel ostáva: .btn-gold (SpiralLanding.css) je LOCKED brand CTA a ten je
   Cinzel 700 uppercase. Grotesk sem nepatrí. */
/* DOSVIT Z LOCKU (2026-08-22) — .btn-gold (SpiralLanding.css:241) má
   box-shadow: 0 0 40px rgba(230,158,26,.4) + inset 0 1px 0 rgba(255,255,255,.3). Tunajšie CTA
   ho nemalo, takže na tmavej mape splývalo s pozadím a s ostatnými zlatými prvkami. Gradient,
   radius 8 aj papyrusový rám sedeli, chýbal len halo — dopĺňa sa, nevymýšľa sa vlastný. */
.trp-addtrip-btn{flex-shrink:0;display:inline-flex;align-items:center;gap:5px;font-family:${FONT_TITLE};font-weight:700;font-size:12px;letter-spacing:0.02em;text-transform:uppercase;padding:8px 16px;border-radius:8px;background:${GOLD_BTN.grad};color:${INK};border:1px solid ${GOLD_BTN.edge};box-shadow:${GOLD_BTN.glow};transition:transform .2s, box-shadow .22s, filter .22s;cursor:pointer;white-space:nowrap;}
.trp-addtrip-btn:hover{filter:brightness(1.05);box-shadow:0 0 56px rgba(230,158,26,0.55), inset 0 1px 0 rgba(255,255,255,0.3);}
.trp-addtrip-btn:active{transform:scale(0.98);}
/* Dva labely CTA (Matej 2026-07-27): plný „Add trip" na širokom desktope, skrátený „Add"
   v kompaktnom desktope a na mobile — tam sa musí celý status riadok zmestiť do JEDNÉHO
   riadku. Prepínajú sa v media queries nižšie; default = plný. */
.trp-addtrip-short{display:none;}
/* Modálny filter sheet skrýva plávajúci AINUBIS launcher — viď komentár pri useEffect vyššie. */
body.trp-sheet-open .ainubis-launcher{display:none;}

/* ══ ZÁMOK OBRAZOVKY POČAS PRIDÁVANIA (Matej 2026-08-22, LOCK §2.2b) ══════════════════════
   „ihneď po prvom dlhom stlačení sa musí obrazovka locknúť do stavu vpisovania výletov = bez
   ruchu navigácie menu či hlavičky = bude vidno len panel nástrojov na pridanie konkretnej veci"

   JEDNA TRIEDA, JEDNO MIESTO. Vešia ju effect pri premennej drawLock (hľadaj trp-draw-lock v tomto
   súbore), tu je celý jej účinok — nie osem podmienok rozsypaných po komponentoch. Vzor je
   ten istý, akým už filter sheet skrýva AINUBIS (riadok vyššie).

   Zmizne CHROME (prehliadanie): spodná navigácia /pack, mobilná hlavička s hľadaním a filtrami,
   dvojica ZOZNAM+PRIDAŤ, zoznam kariet, desktopový panel v stave prehliadania (vrátane
   prepínača kategórií Trips/Events) a plávajúci AINUBIS.
   Ostane NÁSTROJ: mapa, panel práve pridávanej veci a jeho vlastný únik (× / Zrušiť).

   ⚠️ NÁSTROJOM JE .trp-addhost, NIE PANEL. Do 23. 8. mal panel v stave ADD triedu is-tool a
   zámok ho preto obchádzal; odkedy formulár pridávania býva vo vlastnom hostiteľovi (jedna
   kópia namiesto dvoch), je .trp-sidebar vždy len prehliadanie a zámok ho schová celý.
   .trp-addhost žiadne pravidlo zámku netrafí — a to je zámer, je to ten chránený nástroj.

   ⚠️ Mapa sa v zámku vracia aj z LIST pohľadu (posledné dva riadky). Bez toho platí
   .trp-root.mlist-active .trp-mapregion{display:none} a človek, ktorý dal PRIDAŤ zo zoznamu,
   po ťuku na „ukáž mapu" pozerá na nepriehľadný zoznam (z-index 60) namiesto mapy — kresliť
   sa nedá. ⚠️ Selektor musí niesť aj .trp-root.mlist-active — pôvodné pravidlo má špecificitu
   0-3-0 (dve triedy na jednom prvku) a kratší zápis "body.trp-draw-lock .trp-mapregion" (0-2-1)
   ho NEPREBIJE. Overené v prehliadači: mapa ostávala display:none. */
body.trp-draw-lock .ainubis-launcher{display:none;}
body.trp-draw-lock .trp-root > nav.fixed{display:none;}
/* Nová lišta (21. 9. 2026) žije v PackLayout mimo .trp-root — Matej 24. 9.: pri zápise „zmizne aj horný nav aj bočný okraj“. */
/* !important: pás má display:flex INLINE (PackLayout) a inline štýl triedu prebije. */
body.trp-draw-lock .pk-dock-band{display:none !important;}
body.trp-draw-lock .trp-mheader{display:none;}
/* Desktopová dvojička .trp-mheader — tá istá hlavička s hľadaním, filtrami a druhým CTA
   PRIDAŤ. Bez tohto riadku zámok na PC ničí len navigáciu a hlavičku nechá stáť. */
body.trp-draw-lock .trp-topbar{display:none;}
body.trp-draw-lock .trp-mactions{display:none;}
body.trp-draw-lock .trp-sidebar{display:none;}
body.trp-draw-lock .trp-root .trp-mlist{display:none;}
body.trp-draw-lock .trp-root.mlist-active .trp-mapregion{display:block;}
/* Matej 2026-07-24: "+" brand ikonka pred textom — plus.svg je natívne čierne (fill hardcoded,
   nie currentColor), čo na zlatom gradiente číta ako tmavá/INK farba presne ako treba — žiadny
   invert filter (to by ju zmenilo na bielu). */
.trp-addtrip-icon{width:13px;height:13px;flex-shrink:0;display:block;}

/* „Hi Guest," = sub riadok nad otázkou → FONT_UI; samotná otázka = nadpis → FONT_TITLE. */
.trp-greet-hi{font-family:${FONT_UI};font-weight:500;font-size:12px;color:rgba(245,240,228,0.65);}
.trp-greet-sub{font-family:${FONT_TITLE};font-weight:700;font-size:20px;color:${GOLD};letter-spacing:0;margin-top:2px;line-height:1.25;}

/* bod 2 (Matej 2026-07-22): pozdrav vľavo + filter (sliders) ikonka vpravo hore, medzi nimi space. */
.trp-greet-row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}
/* Dva prvky v rohu: vlajka (krajina) a posuvníky (zoradenie). Rovnaká veľkosť aj tvar —
   sú to dve rovnocenné ovládania toho istého zoznamu, nie hlavné a vedľajšie. */
.trp-greet-tools{display:flex;align-items:center;gap:7px;flex-shrink:0;}
.trp-greet-filterwrap{position:relative;flex-shrink:0;}
.trp-flagdd{position:relative;display:inline-flex;flex-shrink:0;}
/* Vlajka je emoji ⇒ vlastný font, inak na Windows sadne čiernobiely textový variant. */
.trp-flagdd-face{font-family:${FONT_EMOJI};font-size:20px;line-height:1;}
/* Panel sa otvára pod vlajkou, ale zarovnaný VPRAVO — vľavo je pozdrav a zoznam by z panela
   vytiekol. Rovnaké pravidlo ako pri zoraďovaní vedľa neho. */
.trp-flagdd-panel{right:0;min-width:150px;}
.trp-greet-filter{width:38px;height:38px;border-radius:12px;background:rgba(245,240,228,0.07);border:1px solid ${T.onDarkBorder};display:flex;align-items:center;justify-content:center;cursor:pointer;transition:all .15s;}
.trp-greet-filter:hover{border-color:${GOLD};}
.trp-greet-filter.on{background:${GOLD};border-color:${GOLD};}
.trp-greet-filter img{width:17px;height:17px;filter:brightness(0) invert(1);opacity:.85;}
.trp-greet-filter.on img{filter:brightness(0);opacity:.85;}
.trp-sortpop--desk{position:absolute;top:calc(100% + 8px);right:0;background:rgba(6,5,3,0.96);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid ${T.onDarkBorder};border-radius:12px;overflow:hidden;box-shadow:0 12px 34px rgba(0,0,0,0.55);z-index:40;min-width:150px;}
.trp-sortpop--desk button{display:block;width:100%;text-align:left;padding:12px 16px;font-family:inherit;font-size:12px;color:${T.onDark};background:none;border:0;border-bottom:1px solid ${T.onDarkHair};cursor:pointer;}
.trp-sortpop--desk button:last-child{border-bottom:0;}
.trp-sortpop--desk button.on{color:${GOLD};font-weight:600;}
.trp-sortpop--desk button:hover{background:rgba(201,154,63,0.14);}

/* category pills — Trips active (solid gold), rest dashed + muted, CSS
   tooltip on hover ("Coming soon"), no inline "Soon" label anymore. Iterácia 7
   (Matejov feedback bod 1): FULL-WIDTH grid, 4 rovnaké stĺpce, edge-to-edge —
   rovnako široké ako dropdowny pod nimi. */
/* flex + flex:1 1 0 na pilloch (NIE grid s pevným počtom stĺpcov) — rad sa sám rozdelí
   rovnakým dielom na celú šírku pri ľubovoľnom počte. Pôvodné repeat(4,1fr) tu nechalo
   po odobraní MIESTA prázdny štvrtý stĺpec (Matej 2026-08-06: „daj tak aby boli na celu
   šírku nech to je pekne zrovnané"). Platí ako pravidlo pre každý rad rovnocenných prvkov. */
.trp-cat-pills{display:flex;gap:9px;position:relative;}
/* Veta pod zamknutou pilulkou PODUJATIA (Matej 21. 9.: „popup by som dal pod to, nie na
   vrch obrazovky, ale pod tie podujatia na vrch mapy"). Hovorí AINUBIS — oznamy appky majú
   jeho hlas a šat (ainubisSheet.tsx); tu je len poloha. */
.trp-eventshint{position:absolute;top:calc(100% + 8px);right:0;z-index:30;max-width:300px;}
/* Kategórie (Trips/Events/Places/Services) sú nadpisy sekcií, nie dáta → FONT_TITLE. */
.trp-catpill{flex:1 1 0;min-width:0;padding:12px 8px;border-radius:8px;border:1px solid rgba(245,240,228,0.22);background:rgba(245,240,228,0.07);font-family:${FONT_UI};font-weight:600;font-size:12px;letter-spacing:0.02em;text-transform:uppercase;color:rgba(245,240,228,0.78);cursor:pointer;white-space:nowrap;transition:all .15s;text-align:center;}
.trp-catpill.on{background:${GOLD_BTN.grad};border-color:rgba(250,244,236,0.3);color:#1c160c;box-shadow:0 4px 14px rgba(201,154,63,0.3);}
.trp-catpill.soon{border-style:dashed;opacity:.5;cursor:default;position:relative;}
.trp-catpill.soon:hover{opacity:.8;}
.trp-catpill.soon::after{content:attr(data-tip);position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);background:${T.panelGrad};border:1.5px solid ${T.cardEdge};color:${INK};font-family:${FONT_UI};font-size:10px;font-weight:600;padding:4px 12px;border-radius:8px;white-space:nowrap;opacity:0;pointer-events:none;transition:opacity .15s;box-shadow:${T.panelShadow};z-index:5;}
.trp-catpill.soon:hover::after{opacity:1;}
/* PODUJATIA nemá data-tip — svoju vetu ukazuje pod pilulkami (.trp-eventshint); bez tohto
   by hover vykreslil prázdnu bublinu nad pilulkou. */
.trp-catpill.soon:not([data-tip])::after{display:none;}

/* country select — flag + 3-letter code; native <select> so the dropdown escapes
   the panel's overflow:hidden cleanly (no popover-clip risk). Only SK enabled. */
/* ⚠️ .trp-country-select a .trp-filter-select ZANIKLI 2026-08-26 spolu s .trp-toprow-select —
   Región aj Aktivity sú odteraz TripPickDropdown. Dôvod je ten istý (systémový zoznam sa
   otváral čierny) a rovnako platí, že sirota po nich by klamala o tom, ako filtre fungujú. */
/* geo kaskáda (Matejov feedback bod 4, iterácia 7; Pohorie vrátené iterácia 9; Activity
   presunutá sem 2026-07-27): country (malinký, flag+kód) → región (West/Center/East) →
   activity. Flexbox namiesto grid-u 3 pevných stĺpcov, lebo activity musí ostať v riadku
   aj keď je región skrytý (mimo SK) — grid s 3 stĺpcami by vtedy nechal prázdnu medzeru. */
.trp-georow{display:flex;gap:7px;}
/* Matej 2026-08-06: „pri prvom dropdowne kde je všetko = je krátky a šípka splýva s písmom".
   72px nestačilo na vlajku + text + natívnu šípku selectu, takže sa prekrývali. Širší základ
   + pravý padding, ktorý drží text mimo šípky (tú kreslí OS, posunúť sa nedá — dá sa len
   uvoľniť miesto). Ostatné dva selecty sú flex 1 1 0, takže sa o zvyšok podelia samy. */
/* Rad filtrov delí šírku rovnakým dielom. Rozbaľovačky sú <span> obal + <button>, takže
   podiel drží OBAL (.trp-pickdd-wrap / .trp-tagdd-wrap), nie samotné tlačidlo. */
.trp-georow .trp-pickdd-wrap{flex:1 1 0;min-width:0;}
/* Tagy sú tretí diel toho istého radu (2026-08-26) — rovnaký diel ako región a aktivita.
   Šírku preto berie kontajner, nie inline štýl komponentu: ten istý komponent stál do teraz
   v hornom paneli, kde bol rad iný, a pevné 1 1 140px by tu prebilo rovnaké diely. */
.trp-tagdd-wrap{flex:1 1 0;min-width:0;}
.trp-georow .trp-tagdd-btn{padding:8px 8px;border-radius:8px;font-size:14px;}

/* tag chips — iterácia 8: Activity/Difficulty/Popularity presunuté hore do top filter
   baru (viď komentár pri .trp-topfilters), panel teraz nesie len 8 univerzálnych tagov. */
.trp-filters-row2{display:flex;flex-wrap:wrap;gap:5px;}
.trp-chip-sm{padding:4px 12px;border-radius:999px;border:1px solid ${T.onDarkBorder};background:transparent;color:rgba(245,240,228,0.55);font-family:inherit;font-size:10px;font-weight:600;cursor:pointer;white-space:nowrap;transition:all .15s;}
.trp-chip-sm:hover{border-color:${GOLD};}
.trp-chip-sm.on{background:${GOLD};border-color:${GOLD};color:${INK};}
.trp-chip-sm.locked{opacity:.38;cursor:not-allowed;}

/* trips list — scrolls independently below the fixed top block; card height
   doesn't divide the panel evenly on purpose (peek = scroll affordance). */
.trp-cards-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;padding:0 16px 16px;}
.trp-cards{display:flex;flex-direction:column;gap:14px;}
/* oddeľovač „Elsewhere on the map · N" (Matej 2026-07-27) — zoznam je delený výrezom mapy:
   nad čiarou to, čo je práve vidno, pod ňou zvyšok. Typografia = dark-panel UI (Space Grotesk,
   nie Cinzel — nie je to nadpis ani identita), vlasová linka rovnaká ako .trp-tagdd-clear. */
.trp-cards-sep{display:flex;align-items:center;gap:9px;margin:8px 0 0;font-family:${FONT_UI};font-size:10px;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:rgba(245,240,228,0.40);}
/* Prázdny zoznam po filtroch — jedna veta a cesta von.
   ⚠️ FARBA SA NEDEDÍ. Prvý pokus stavil na color:inherit a veta na papyruse vyšla takmer
   biela: v bledom šate sa prefarbujú JEDNOTLIVÉ triedy (.trp-cards-sep a spol.), nie
   spoločný predok — zdedená farba je teda ďalej tá tmavá. Preto dve pravidlá, presne
   ako pri oddeľovači o kus vyššie. */
.trp-listempty{padding:24px 16px;text-align:center;}
.trp-listempty p{margin:0;font-family:${FONT_UI};font-size:14px;line-height:1.5;color:${T.onDarkDim};}
.trp-listempty button{margin-top:12px;font-family:${FONT_UI};font-weight:600;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:${T.accentGold};background:none;border:none;cursor:pointer;text-decoration:underline;}
.trp-cards-sep::before,.trp-cards-sep::after{content:'';flex:1;height:1px;background:rgba(245,240,228,0.12);}
.trp-cards-sep b{font-weight:600;color:rgba(245,240,228,0.28);letter-spacing:0.02em;}
.trp-bigcard{border-radius:14px;overflow:hidden;background:rgba(245,240,228,0.03);border:1px solid ${T.onDarkHair};cursor:pointer;transition:all .15s;flex-shrink:0;}
/* ⚠️ ŽIADNY FAREBNÝ ĽAVÝ PRUH (Matej 2026-08-28: „tripy majú na ľavom boku farebný rámik
   zelený… prečo? daj to preč“). Bol to 3px lem vo farbe stavu (zelená = prejdený, zlatá =
   v triplistoch, červená = ani jedno) — posledný zvyšok legendy, ktorá zanikla 3. 8., takže
   farbu už nemal z čoho odvodiť nikto okrem kódu. Stav už nesie čip WALKED aj hviezda
   TRIPLIST priamo na fotke — to je to isté dvakrát, raz pomenované a raz nie. */
.trp-bigcard:hover,.trp-bigcard.hot{border-color:${GOLD};background:rgba(201,154,63,0.07);}
.trp-bigcard-photo{position:relative;width:100%;aspect-ratio:4/3;height:auto;background-size:cover;background-position:center;background-color:#111;flex-shrink:0;}
/* fotka ako <img loading=lazy> — background-image sa sťahoval pre všetkých ~70 kariet hneď (audit 27. 9.) */
.trp-bigcard-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;}
.trp-cardflag{position:absolute;top:8px;left:8px;width:24px;height:24px;border-radius:50%;object-fit:cover;border:1.5px solid rgba(255,255,255,0.85);box-shadow:0 2px 6px rgba(0,0,0,0.4);z-index:2;pointer-events:none;}
/* bod 3 (Matej 2026-07-22): šípky VŽDY viditeľné (opacity .9, nie hover-only) — člen musí
   vidieť, že fotky sa dajú prepínať. Plnšie na hover. */
.trp-bigcard-photonav{position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;padding:0 8px;opacity:.9;transition:opacity .15s;}
/* Vrstva so šípkami leží cez celú fotku — bez pointer-events:none by zachytila švih trackpadu aj prsta a fotky pod ňou
   by sa nedali posúvať (Matej 7. 11. 2026: „nejde horizontálny slajd fotiek na detaile výletu na ľavom paneli“). */
.trp-bigcard-photonav{pointer-events:none;}
.trp-bigcard-photonav > *{pointer-events:auto;}
.trp-bigcard-photo:hover .trp-bigcard-photonav{opacity:1;}
.trp-bigcard-photobtn{width:26px;height:26px;border-radius:50%;background:rgba(0,0,0,0.6);border:1px solid rgba(255,255,255,0.28);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:16px;line-height:1;box-shadow:0 2px 8px rgba(0,0,0,0.5);}
.trp-bigcard-photobtn:hover{background:rgba(0,0,0,0.85);border-color:${GOLD};}
/* dots → dolný ĽAVÝ roh (dolný pravý zabrali náročnosť/popularita pilulky, Matej 2026-07-22) */
.trp-bigcard-dots{position:absolute;bottom:9px;left:10px;display:flex;justify-content:flex-start;gap:4px;z-index:2;}
.trp-bigcard-dot{width:5px;height:5px;border-radius:50%;background:rgba(255,255,255,0.5);box-shadow:0 1px 3px rgba(0,0,0,0.6);}
.trp-bigcard-dot.on{background:#fff;}
/* bod 3 (Matej 2026-07-22): ✓/★ v HORNOM pravom rohu fotky. */
.trp-bigcard-photoacts{position:absolute;right:9px;top:9px;z-index:3;display:flex;flex-direction:column;align-items:flex-end;gap:6px;}
/* Trasa · náročnosť · popularita — DOLNÝ PRUH fotky po celej šírke (Matej 2026-07-27; predtým
   dve stacknuté pilulky v pravom rohu). left+right, nie len right — pilulky idú vedľa seba. */
.trp-bigcard-photometa{position:absolute;left:9px;right:9px;bottom:9px;z-index:2;}
/* Chipy na fotke (Walked / Triplist) = drobné ovládanie, nie CTA → FONT_UI. */
.trp-bigcard-photoactbtn{display:flex;align-items:center;gap:5px;background:rgba(0,0,0,0.6);backdrop-filter:blur(4px);border:1px solid rgba(255,255,255,0.22);color:#fff;font-family:${FONT_UI};font-weight:600;font-size:10px;letter-spacing:0.02em;padding:8px 12px;border-radius:999px;cursor:pointer;white-space:nowrap;}
.trp-bigcard-photoactbtn:hover{border-color:${GOLD};}
.trp-bigcard-photoactbtn.on{background:${GOLD};border-color:${GOLD};color:${INK};}
/* Walked chip je ZELENÝ, nie zlatý (Matej 2026-07-27) — rovnaká farba ako WALKED ✓ v detaile
   výletu, kotvená na T.growGreen #3D7A4E. Zlatá ostáva Triplistu = dve akcie, dve farby. */
.trp-bigcard-photoactbtn--walked.on{background:linear-gradient(135deg,#4A8F5D,#2F6440);border-color:rgba(255,255,255,0.28);color:#fff;}
.trp-bigcard-photoactbtn--walked.on:hover{border-color:rgba(255,255,255,0.5);}
/* Body za prejdenie na chipe = <PointsPill> (components/pack/PointsPill.tsx). Zlatý <span>
   .trp-photoact-pts ZMAZANÝ 2026-08-05 — Matej: „je to nevýrazné… tie body musia byť výrazné".
   Zlaté číslo na tmavom chipe splývalo s okolím; béžová pilulka je najsvetlejšia plocha na fotke.
   Chip má white-space:nowrap, takže pilulka musí ostať flex-shrink:0 (rieši .pts-pill). */
/* TELO KARTY = DVA RIADKY (Matej 2026-08-26). Prvý nesie názov (a nad ním eyebrow s pohorím),
   druhý podpis: avatary + autor vľavo, hodnotenie vpravo.
   ⚠️ ZANIKLI TU DVA STĹPCE (loc/názov/autor vľavo, rating vpravo). Kým bol rating stĺpcom,
   ukrajoval názvu ~90 px šírky, takže sa dlhé mená lámali do dvoch riadkov pri 13,5 px písme —
   presne to, kvôli čomu názov nevedel vážiť viac. */
.trp-bigcard-body{padding:12px 12px 12px;display:flex;flex-direction:column;}
.trp-bigcard-info{min-width:0;}
/* justify-content:space-between — hodnotenie drží PRAVÝ okraj karty, nie koniec mena autora:
   inak by pri každom výlete stálo inde a riadok by pri skrolovaní poskakoval. */
.trp-bigcard-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:6px;}
/* pohorie · región label, pod fotkou (Matejov feedback bod 3, iterácia 7) */
/* Región nad názvom = eyebrow (Entry.tsx .religion-eyebrow vzor) → FONT_UI 500 + .22em. */
.trp-bigcard-loc{font-family:${FONT_UI};font-weight:500;font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:rgba(245,240,228,0.45);margin-bottom:3px;}
/* ── PREČO JE KARTA V TOMTO FILTRI (2026-08-31) ────────────────────────────────────────
   Dvojica pilulek: identita výletu + hodnota, cez ktorú sa do filtra dostal. Zelená je tá
   istá, akou celý tok značí „vybral som si" — tu hovorí „toto si hľadal". Zobrazuje sa len
   počas filtrovania, takže bežná karta ostáva bez nich. */
.trp-bigcard-why{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:5px;}
.trp-cbadge{display:inline-flex;align-items:center;gap:4px;font-family:${FONT_UI};font-weight:500;font-size:10px;letter-spacing:0.02em;text-transform:uppercase;padding:4px 8px;border-radius:999px;border:1px solid rgba(245,240,228,0.22);color:rgba(245,240,228,0.62);}
.trp-cbadge-e{font-size:10px;line-height:1;}
.trp-cbadge--via{border-color:${T.growGreen};color:#9FD3AC;background:rgba(61,122,78,0.16);}
/* bod 4 (iterácia 16): line-clamp 2 riadky, nech dlhé názvy nerozbíjajú layout */
.trp-bigcard-name{font-family:${FONT_TITLE};font-weight:700;font-size:16px;line-height:1.2;color:rgba(245,240,228,0.92);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
/* AKO SA TAM IDE — riadok pod názvom plánu vo VNORENOM DETAILE (.trp-inldet), nie na karte
   v ľavom zozname: neprejdený plán do toho zoznamu zámerne nepatrí. Meno triedy drží predponu
   bigcard, lebo detail si požičiava aj .trp-bigcard-photonav — zavedená konvencia tohto súboru.
   Bodkový oddeľovač je PSEUDOPRVOK medzi súrodencami, nie znak v texte: ktorékoľvek z políčok
   môže chýbať a bodka by ostala visieť na kraji. Emoji sedí v jednom span so svojím slovom,
   inak by ich oddeľovač rozrazil na „🚆 · Vlakom". */
.trp-bigcard-travel{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:5px;font-family:${FONT_UI};font-weight:500;font-size:12px;letter-spacing:.02em;color:rgba(245,240,228,0.62);}
.trp-bigcard-travel > span + span::before{content:'·';margin-right:6px;opacity:.5;}
.trp-bigcard-travel .trp-bigcard-seats{color:${GOLD};}
/* bod 6: "by {author}" riadok + avatarpair (majiteľ+pes) — .trp-bigcard-author je teraz
   inline text vedľa avatarov, nie vlastný blok (margin presunutý na wrapper riadok). */
/* Podpis je najmenší text karty (Matej 2026-08-26: „nahodený výlet bude menším"). Nesie, KTO
   výlet nahodil — to je poznámka pod čiarou, nie tretí názov. Nad ním je meno výletu, ktoré
   má viesť. */
.trp-bigcard-authorrow{display:flex;align-items:center;gap:5px;min-width:0;}
/* Matej 2026-08-26: „to by matej je stále veľmi veľké — zmenši to na veľkosť ako je to
   hodnotenie vedľa." Podpis a hodnotenie majú byť jeden pár, nie dva rôzne hlasy. */
.trp-bigcard-author{font-size:12px;color:rgba(245,240,228,0.45);}
/* #41 / A4 — autor je odteraz tlačidlo (otvára popup tvorcu). Reset UA štýlov, nech
   riadok vyzerá presne ako predtým; zlatý podčiarkovník napovie, že sa dá kliknúť. */
/* ⚠️ SKRATKA font:inherit TU BOLA A ZHADZOVALA VEĽKOSŤ PODPISU (opravené 2026-08-26). Nastavuje
   aj font-size, a keďže button.trp-authorbtn (0,1,1) prebíja .trp-bigcard-author (0,1,0) NA TOM
   ISTOM elemente, podpis mal 16 px zdedených z body — nie 9 px, ktoré predpisuje jeho vlastné
   pravidlo. To isté ticho platilo pre .trp-inldet-author v detaile. Preto sa rozpisuje po
   vlastnostiach: veľkosť si drží povrch, na ktorom tlačidlo stojí. */
button.trp-authorbtn{background:none;border:none;padding:0;margin:0;text-align:left;cursor:pointer;font-family:inherit;font-weight:inherit;font-style:inherit;line-height:inherit;color:inherit;letter-spacing:inherit;text-decoration:underline;text-decoration-color:rgba(201,154,63,0.45);text-underline-offset:3px;}
button.trp-authorbtn:hover{text-decoration-color:#C99A3F;}
.trp-bigcard-meta2{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0;}
.trp-bigcard-meta2 span{display:inline-flex;align-items:center;gap:5px;font-size:10px;white-space:nowrap;}
.trp-bigcard-meta2-row{color:rgba(245,240,228,0.55);}
.trp-bigcard-star{color:${GOLD};font-weight:600;}

/* bod 6 (iterácia 16): dva prekrývajúce sa kruhové avatary (majiteľ + pes) pri "by {author}"
   riadku — zdieľané medzi kartou a inline detailom (AuthorAvatars komponent), veľkosť cez
   --trp-av-size CSS var (size prop, rôzna pre kompaktnú kartu vs. priestrannejší detail). */
.trp-avatarpair{display:inline-flex;align-items:center;flex-shrink:0;}
.trp-avatarcircle{width:var(--trp-av-size,16px);height:var(--trp-av-size,16px);border-radius:50%;border:1.5px solid ${T.pageBg};background-size:cover;background-position:center;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;font-family:${FONT_UI};font-weight:600;font-size:calc(var(--trp-av-size,16px) * 0.44);color:#1c160c;}
.trp-avatarcircle+.trp-avatarcircle{margin-left:calc(var(--trp-av-size,16px) * -0.3);}
.trp-avatarcircle--placeholder{background:radial-gradient(circle at 35% 30%,#F5C73D,#E69E1A);}

/* ── bod 4 (iterácia 11): .trp-sidebar má teraz 3 mutually-exclusive JS-swapped
   stavy — LIST (default, vyššie), inline DETAIL, ADD setup. Mobile skrýva celý
   .trp-sidebar (viď mobile media query) — DETAIL/ADD sú desktop-only, mobile
   detail ide cez existujúci .trp-detoverlay full-page modal. ── */
/* Zdieľa ju aj tlačidlo „rozbaliť" ⤢ vedľa — tvar (BackButton.tsx) sa aplikuje na oboje,
   znak ⤢ zámerne ostáva textom a len zdedí nový rozmer kruhu.
   Bledá v OBOCH šatoch (Matej 27. 9. 2026: „šípka vzad … je čierna — daj ju tiež bledú"). */
.trp-panelnav-btn{${backCircleCSS('pale')}}
.trp-panelnav-btn:hover{${backHoverCSS('pale')}}

.trp-inldet{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;overflow:hidden;}
.trp-inldet-head{display:flex;align-items:center;justify-content:space-between;padding:16px 16px 12px;flex-shrink:0;}
.trp-inldet-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:0 16px 16px;}
/* bod 4 (iterácia 15): fotka nesie 3 overlaye — avatar autora (roh, initial fallback ako
   .trp-status-avatar), bočné šípky (reused .trp-bigcard-photonav — position:absolute inset:0
   = presne bočné, vertikálne centrované) a ★ "Add to wishlist" textové tlačidlo (dolný pravý
   roh, nahrádza starý ♡ kruhový). */
.trp-inldet-photowrap{position:relative;}
.trp-inldet-photo{width:100%;aspect-ratio:4/3;border-radius:12px;background-size:cover;background-position:center;background-color:#111;}
.trp-inldet-authoravatar{position:absolute;top:10px;left:10px;z-index:3;width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#F5C73D,#E69E1A);border:2px solid rgba(255,255,255,0.5);display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.4);}
.trp-inldet-authoravatar span{font-family:${FONT_UI};font-weight:600;font-size:12px;color:#1c160c;}
.trp-inldet-savebtn{position:absolute;bottom:10px;right:10px;z-index:3;display:flex;align-items:center;gap:5px;background:rgba(0,0,0,0.6);backdrop-filter:blur(4px);border:1.5px solid rgba(255,255,255,0.28);color:#fff;font-family:${FONT_UI};font-weight:600;font-size:10px;padding:8px 12px;border-radius:999px;cursor:pointer;white-space:nowrap;}
.trp-inldet-savebtn.on{background:${GOLD};border-color:${GOLD};color:${INK};}
/* bod 4 (i15) + bod 1/2/6 (i16): 2 stĺpce (ako karta) — vľavo 3 riadky (loc/název/autor+
   avatarpair), vpravo rating(packy+číslo)+difficulty+km+Crowd. Tagy a text idú POD tento blok
   (mimo gridu, vlastný riadok). */
.trp-inldet-main{display:grid;grid-template-columns:1fr auto;gap:14px;margin-top:12px;align-items:center;}
.trp-inldet-loc{font-family:${FONT_UI};font-weight:500;font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:${T.onDarkDim};}
/* bod 4 (iterácia 16): line-clamp 2 riadky */
.trp-inldet-name{font-family:${FONT_TITLE};font-weight:700;font-size:16px;color:${T.onDark};margin-top:3px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
/* bod 6: "by {author}" riadok + avatarpair (majiteľ+pes), rovnaký vzor ako karta */
.trp-inldet-authorrow{display:flex;align-items:center;gap:7px;margin-top:5px;}
.trp-inldet-author{font-size:10px;color:${T.onDarkDim};}
.trp-inldet-meta2{display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex-shrink:0;}
.trp-inldet-meta2-row{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:${T.onDarkDim};white-space:nowrap;}
/* bod 2 (iterácia 16): rating = 5-pack (RatingPaws, tripShared) + stars.toFixed(1) */
.trp-inldet-rating{display:inline-flex;align-items:center;gap:6px;}
.trp-inldet-rating b{font-family:${FONT_UI};font-weight:600;font-size:12px;color:${GOLD};}
/* bod 4: tagy JEDEN riadok vedľa seba (nie stĺpec/pravá strana ako v i12) */
.trp-inldet-tagrow{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px;}
/* ZLATÉ CHIPY — ZHODNÉ S ČLÁNKOM (Matej 1. 9. 2026: „ked si dal do blogu zlaté chipy
   daj ich aj na detail tripu nech to ladí"). Dvojička je ".pta-tag" v PackTripArticle.tsx;
   je to tá istá vec na dvoch povrchoch, takže hodnoty musia sedieť do písmena.
   Gradient je brandová rampa okolo tokenu "#C99A3F", NIE locknutý gradient tlačidla
   "#F5C73D→#E69E1A" — ten je zlatooranžový, patrí tlačidlu a Matej si tú zmes spája
   s AINUBISOM. Chip nie je tlačidlo: nedá sa naň kliknúť a nemá stav, je to menovka.
   Menšie písmo a padding než v článku sú zámerné — panel mapy je užší než stránka. */
.trp-inldet-tag{background:linear-gradient(140deg,#D9AE55,#B98F33);border:1px solid #8C6014;color:#3d2405;font-size:10px;font-weight:600;padding:4px 12px;border-radius:999px;white-space:nowrap;
  box-shadow:0 2px 5px -1px rgba(110,71,16,0.35), inset 0 1px 0 rgba(255,255,255,0.38);}
.trp-inldet-desc{font-size:12px;line-height:1.6;color:${T.onDarkDim};margin-top:10px;}
/* bod 4: Comments + "Walked by N Dogyptians" — placeholder empty-state sekcie */
.trp-inldet-section{margin-top:16px;}
/* Sekčné popisky v detaile ("Elevation profile", "Walked by N Dogyptians") sú pri 10.5px
   uppercase eyebrow, nie nadpis → FONT_UI 500. Titulnú rolu v detaile nesie .trp-inldet-name. */
.trp-inldet-section h4{font-family:${FONT_UI};font-weight:500;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:${T.onDark};margin-bottom:6px;}
.trp-inldet-empty{font-size:12px;color:${T.onDarkDim};font-style:italic;}
/* #41 — blok jednej partie (organizátor + kto s ním ide) v inline detaile */
.trp-inldet-host + .trp-inldet-host{margin-top:10px;}
.trp-inldet-actions{display:flex;gap:9px;padding:16px 16px 16px;border-top:1px solid ${T.onDarkHair};flex-shrink:0;}
.trp-inldet-btn{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;font-family:${FONT_UI};font-weight:600;font-size:10px;letter-spacing:0.02em;text-transform:uppercase;padding:12px 8px;border-radius:8px;cursor:pointer;border:1px solid transparent;transition:all .15s;}
.trp-inldet-btn--ghost{background:rgba(245,240,228,0.06);color:${T.onDark};border-color:${T.onDarkBorder};}
.trp-inldet-btn--ghost.on{background:rgba(201,154,63,0.16);color:${GOLD};border-color:${GOLD};}

/* ── bod 6 (iterácia 11): ADD TRIP setup — draw-on-map recyklovaný z
   AddTrailFlow.tsx (handleMapClick/undo/clear/haversine), preštýlovaný do
   tmavého portal panela. Submit ide len do lokálneho session state (viď
   submitAdd) — DB zápis je mimo rozsahu tejto iterácie. ── */
.trp-addsetup{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;overflow:hidden;}
.trp-addsetup-head{display:flex;align-items:center;gap:10px;padding:16px 16px 12px;flex-shrink:0;}
.trp-addsetup-title{font-family:${FONT_TITLE};font-weight:700;font-size:14px;color:${T.onDark};}
.trp-addsetup-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:4px 16px 16px;display:flex;flex-direction:column;gap:13px;}
.trp-addsetup-field label{display:block;font-family:${FONT_UI};font-weight:500;font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:${T.onDarkDim};margin-bottom:6px;}
.trp-addsetup-input{width:100%;background:rgba(245,240,228,0.05);border:1px solid ${T.onDarkBorder};border-radius:8px;padding:8px 12px;color:${T.onDark};font-family:inherit;font-size:12px;outline:0;}
.trp-addsetup-input:focus{border-color:${GOLD};}
.trp-addsetup-row2{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
.trp-multitoggle{margin-top:6px;background:none;border:0;padding:4px 0;color:${GOLD};font-family:inherit;font-size:12px;font-weight:600;cursor:pointer;opacity:.85;}
.trp-multitoggle:hover{opacity:1;text-decoration:underline;}
.trp-plannedpill{display:inline-block;font-family:${FONT_UI};font-weight:600;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:#F5C73D;background:rgba(0,0,0,0.5);padding:4px 8px;border-radius:8px;border:1px solid rgba(201,154,63,0.5);}
/* KONCEPT — nedokončený výlet. Pilulka zámerne NIE JE zlatá: zlatá na mape znamená STAV
   „hotové/tvoje", a koncept je opak. Papierová šeď hovorí „ešte to nie je vonku". */
.trp-draftpill{display:inline-block;font-family:${FONT_UI};font-weight:600;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:#E8DCC3;background:rgba(0,0,0,0.55);padding:4px 8px;border-radius:8px;border:1px dashed rgba(232,220,195,0.55);}
.trp-draftrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 12px 0;}
.trp-draftmiss{font-family:${FONT_UI};font-size:12px;line-height:1.35;color:rgba(232,220,195,0.72);flex:1 1 120px;min-width:0;}
.trp-draftbtn{flex-shrink:0;font-family:${FONT_TITLE};font-weight:700;font-size:10px;letter-spacing:0.02em;text-transform:uppercase;padding:8px 12px;border-radius:8px;background:${GOLD_BTN.grad};color:#3d1f00;border:1px solid ${GOLD_BTN.edge};cursor:pointer;}
.trp-draftbtn:active{transform:scale(0.98);}
.trp-norating{font-size:24px;font-weight:600;color:rgba(245,240,228,0.35);letter-spacing:0.02em;}
/* Ružová kvapka planu (.trp-planmarker-dot) aj zlatá kvapka podujatia
   (.trp-eventmarker-dot) tu stáli do 22. 8. 2026. Obe nahradil biely kruh s modrým
   lemom — dôvod je hore pri TARGET_PIN. Triedy sú zmazané, nie zakomentované: mŕtve
   CSS by pri najbližšom hľadaní vyzeralo ako živý štýl.
   ⚠️ NIKDY sem nepíš spätný apostrof — sme VNÚTRI template literalu const CSS
   a ten znak v komentári ho predčasne ukončí. Zvyšok CSS sa potom vyhodnotí ako JS
   a stránka spadne na "... is not a function". TypeScript ani build to nechytia. */
/* plánovanie (Matej 2026-07-23): 3 date dropdowny (deň/mesiac/rok) + profil note. */
.trp-addsetup-daterow{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;}
.trp-addsetup-profilenote{font-size:12px;line-height:1.5;color:${GOLD};background:rgba(201,154,63,0.1);border:1px solid ${T.hairline};border-radius:8px;padding:12px 12px;}
/* TODO: forest placeholder foto (Cloudinary) doplniť keď Matej vyberie z 10 návrhov → background-image na .trp-planph */
.trp-planph{position:relative;width:100%;aspect-ratio:16/9;border-radius:12px;margin-bottom:12px;overflow:hidden;background:linear-gradient(135deg,#1c2b1a,#0e1a0d);display:flex;align-items:center;justify-content:center;border:1px solid rgba(245,240,228,0.12);}
.trp-planph-badge{font-family:${FONT_UI};font-weight:600;font-size:12px;letter-spacing:0.22em;text-transform:uppercase;color:#F5C73D;background:rgba(0,0,0,0.45);padding:8px 16px;border-radius:8px;border:1px solid rgba(201,154,63,0.5);}
.trp-planpin{padding:8px 12px;border-radius:8px;border:1px dashed rgba(201,154,63,0.5);background:rgba(201,154,63,0.06);color:rgba(245,240,228,0.75);font-size:12px;}
.trp-planpin.set{border-style:solid;color:${GOLD};}
.trp-addsetup-file{font-size:12px;color:${T.onDarkDim};}
.trp-addsetup-photos{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px;}
.trp-addsetup-photo{position:relative;width:64px;height:64px;border-radius:8px;background-size:cover;background-position:center;}
.trp-addsetup-photo button{position:absolute;top:-6px;right:-6px;width:18px;height:18px;border-radius:50%;background:rgba(0,0,0,0.75);color:#fff;border:none;font-size:12px;line-height:1;cursor:pointer;}
.trp-addsetup-stars{display:flex;gap:4px;}
.trp-addsetup-stars button{background:none;border:none;font-size:20px;color:rgba(245,240,228,0.22);cursor:pointer;line-height:1;}
.trp-addsetup-stars button.on{color:${GOLD};}
.trp-addsetup-livekm{font-family:${FONT_UI};font-weight:600;font-size:12px;color:${GOLD};background:rgba(201,154,63,0.1);border:1px solid ${T.hairline};border-radius:8px;padding:8px 12px;}
.trp-addsetup-submit{flex-shrink:0;margin:0 20px 20px;font-family:${FONT_TITLE};font-weight:700;font-size:12px;letter-spacing:0.02em;text-transform:uppercase;padding:12px;border-radius:8px;background:${GOLD_BTN.grad};color:${INK};border:1px solid ${GOLD_BTN.edge};cursor:pointer;}
.trp-addsetup-submit:disabled{opacity:.45;cursor:default;}

/* draw hint bubble — shown on the map while ADD TRIP is open (bod 6) */
/* Matej 2026-07-23: hint bol hore v headri (zle) → POD search-a-place riadkom (top:120px),
   ČERVENÝ a väčší, nech je jasne vidno. Mobile override nižšie ho drží pod mobilným headerom. */
/* Lišta kreslenia (rez B) hovorí to isté čo táto bublina, a navyše nesie km, prevýšenie
   a Späť o bod. Kým je na obrazovke, bublina je zbytočná druhá hláska o tom istom.
   Triedu vešia GeometryPicker — len ON vie, či je lišta reálne mountnutá. */
/* ── HOSTITEĽ FORMULÁRA PRIDÁVANIA ─────────────────────────────────────────────────
   Jedna kópia formulára, dva tvary. Na PC je to ten istý plávajúci panel ako .trp-sidebar
   (rovnaké okraje, šírka aj sklo — keby sa rozišli, človek by videl, že sa mu panel pri
   prechode do pridávania „preskočil"); na mobile celá obrazovka (media query nižšie).
   ⚠️ Šírka MUSÍ sedieť s .trp-sidebar aj s odsadením lišty kreslenia (DRAW_BAR_CSS
   v GeometryPicker.tsx) — tri miesta, jedno číslo. */
.trp-addhost{position:absolute;top:20px;left:20px;bottom:20px;width:${DOCK_COL_W}px;max-width:calc(100vw - 40px);background:${T.glass};backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid ${T.onDarkBorder};border-radius:16px;box-shadow:0 24px 64px rgba(0,0,0,0.55),inset 0 1px 0 rgba(245,240,228,0.06);display:flex;flex-direction:column;min-height:0;overflow:hidden;z-index:30;}
.trp-addhost.is-hidden{display:none;}

/* ── mobile-only surfaces (header/list/toggle/ADD overlay), hidden on desktop — see the
   ≤760px media query below for their real layout (bod 5 i11, bod 4 i14). ── */
.trp-mheader,.trp-mtoggle,.trp-mactions,.trp-mlist{display:none;}

/* ── map region — full-bleed, the floating panel sits on top of it ── */
.trp-mapregion{position:absolute;inset:0;z-index:0;}
.trp-mapfull{position:absolute;inset:0;z-index:0;}
.trp-mapfull .leaflet-container{width:100%;height:100%;background:#0a0a0a;}
/* Atribúcia Mapy.com má JEDEN zdroj — components/pack/mapAttribution.tsx (licenčná
   podmienka, beží aj v článku výletu). Tu sa len vkladá jej povrch a zdvih nad nav. */
${MAP_ATTR_CSS}${mapAttrLiftCSS(MOBILE_BP)}
/* D4 nav rework (2026-07-24, Matej): notif+messages žijú VNÚTRI status headra, odtlačené do
   jeho pravého rohu. width:auto zruší inline-layout w-full, nech je to kompaktný klaster.
   Matej 2026-07-26: margin-left:auto ZRUŠENÉ — pravý blok je teraz tretina trojdielneho headra
   (flex:1 + justify-content:flex-end), obsah = messages + bell. Auto-margin by rozbil centrovanie
   stredného klastra (zožral by celý voľný priestor a stred by ušiel doľava). */
.trp-header-notif{width:auto!important;}
.trp-headright{flex:1 1 0;min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:10px;}
/* pravý vertikálny ovládací stack (AllTrails vzor): štýl / zoom / poloha —
   z-index 800 musí prebiť Leaflet vlastné panes (idú až po 700). */
.trp-ctlstack{position:absolute;top:${TOPBAR_BOTTOM + 12}px;right:${MAP_EDGE}px;z-index:800;display:flex;flex-direction:column;align-items:flex-end;gap:10px;}
/* bod 2 (iterácia 12): Terrain/Satellite/Winter stack → JEDNO kruhové tlačidlo. Integračná vlna
   (spec-hmla.md) ho prerobila na rozbaľovací panel vrstiev (.trp-layersdd nižšie) — trigger
   ostáva vizuálne .trp-stylebtn, len teraz otvára panel namiesto priameho cyklovania. */
/* Matej 2026-08-03: „bočné tlačítka na mape +- center a vrstvy... chcelo by to dať asi tmavé
   ako aj všetko ostatné" — papyrusový stack bol na tmavej appke JEDINÝ svetlý prvok a preto
   optický ťažisko obrazovky, hoci je najmenej dôležitý. Teraz rovnaké tmavé sklo ako
   .trp-mheader a PackBottomNav (T.glass + T.onDarkBorder), ikony biele cez invert filter. */
.trp-stylebtn{width:38px;height:38px;border-radius:50%;background:${T.glass};backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid ${T.onDarkBorder};box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;cursor:pointer;}
.trp-stylebtn:hover,.trp-stylebtn.on{border-color:${GOLD};}
.trp-stylebtn img{width:18px;height:18px;filter:brightness(0) invert(1);opacity:.82;}
/* Rozbaľovací panel vrstiev (spec-hmla.md, zdroj vzhľadu = plany/prototyp-hmla/index.html
   #layers) — nahrádza staré jedno kruhové tlačidlo Outdoor↔Satelit. Trigger si necháva vzhľad
   .trp-stylebtn, panel je tmavé sklo v rovnakom odtieni ako jediný established „dark dropdown"
   v tomto súbore (.trp-tagdd-panel) — konzistencia namiesto nového hex kódu. */
.trp-layersdd{position:relative;}
.trp-layersdd-panel{position:absolute;top:0;right:calc(100% + 10px);z-index:41;width:238px;background:rgba(6,5,3,0.94);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid ${T.onDarkBorder};border-radius:14px;box-shadow:0 16px 40px rgba(0,0,0,0.55);padding:12px;}
.trp-layersdd-group + .trp-layersdd-group{margin-top:12px;padding-top:12px;border-top:1px solid ${T.onDarkHair};}
.trp-layersdd-row{display:flex;align-items:center;gap:9px;width:100%;padding:8px 4px;font-family:${FONT_UI};font-size:12px;color:${T.onDark};cursor:pointer;}
.trp-layersdd-row input{accent-color:${GOLD};width:14px;height:14px;flex-shrink:0;}
.trp-layersdd-row span{flex:1;}
.trp-layersdd-row.disabled{opacity:.4;cursor:default;}
.trp-layersdd-hint{margin:0 0 6px 23px;font-family:${FONT_UI};font-size:10px;line-height:1.4;color:${T.onDarkDim};}
.trp-zoomgroup{display:flex;flex-direction:column;background:${T.glass};backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid ${T.onDarkBorder};border-radius:8px;overflow:hidden;box-shadow:0 3px 10px rgba(0,0,0,0.45);}
.trp-zoomgroup button{background:none;border:none;cursor:pointer;width:38px;height:36px;font-size:16px;font-weight:600;line-height:1;color:${T.onDark};display:flex;align-items:center;justify-content:center;}
.trp-zoomgroup button:first-child{border-bottom:1px solid ${T.onDarkHair};}
.trp-zoomgroup button:hover{background:rgba(201,154,63,0.18);}
.trp-locatebtn{width:38px;height:38px;border-radius:8px;background:${T.glass};backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid ${T.onDarkBorder};box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;cursor:pointer;}
.trp-locatebtn:hover{border-color:${GOLD};}
.trp-locatebtn img{width:18px;height:18px;filter:brightness(0) invert(1);opacity:.78;}
.trp-locatebtn.loading img{opacity:.35;}
.trp-mapfull .leaflet-control-scale{margin-left:12px;margin-bottom:12px;}
.trp-mapfull .leaflet-control-scale-line{background:rgba(255,255,255,0.8);border-color:rgba(31,26,14,0.55);color:#2a2a2a;font-size:10px;}

/* bod 3 (iterácia 12): marker = pill (diffmark + km) alebo bodka (piktogram), ŽIADNE poradové
   číslo. Pozícia centrovaná cez left:-50%/top:-100%|-50% (dynamická šírka podľa km textu — viď
   pointIcon komentár). 2026-07-27 BUG FIX: Leaflet bez explicitného iconSize dáva divIcon-u
   default [12,12] a nastaví to ako INLINE style width/height priamo na .trp-pinwrap — preto sa
   "8.9 km" lámalo na dva riadky (pilulka mala vnútri len 12px na text). width/height auto
   !important je jediný spôsob, ako CSS trieda prebije inline style; wrapper sa tak zmrští na
   skutočný obsah, presne na čo left:-50%/top:-100% centrovanie dole spolieha. */
.trp-pinwrap{background:none;border:0;width:auto!important;height:auto!important;}
/* 2026-07-27 BUG FIX pokračovanie: aj po (1) sa "8.9 km" stále lámalo, lebo
   p,li,label,span{text-wrap:pretty} v index.css (globálny "pekné zalamovanie" reset pre bežný
   text) sedí aj na holé <span> vnútri divIcon HTML stringu a PREBÍJA zdedené white-space:nowrap
   z .trp-pill (priama deklarácia na elemente vždy vyhráva nad zdedenou, bez ohľadu na
   špecifickosť/@layer). Fix = vyššia špecifickosť ".trp-pill span" nižšie. */
.trp-pill span,.trp-dot span{white-space:nowrap;}
/* Markery na mape nesú ČÍSLA (km) v 10.5px — Cinzel serifka sa tu zlievala, Grotesk 600 má
   pri tejto veľkosti výrazne lepšiu čitateľnosť. 2026-07-27: štýl A z prototypu (tmavá glass +
   zlatý lem) — plná zlatá sa šetrí len na hot/vybraté (a len pre bežný, nie journey/water typ). */
.trp-pill{position:relative;transform:translate(-50%,-100%);display:inline-flex;align-items:center;gap:5px;background:linear-gradient(180deg,rgba(23,20,14,.94),rgba(11,9,6,.94));color:#F6F1E4;font-family:${FONT_UI};font-weight:600;font-size:10px;padding:4px 8px 4px 8px;border-radius:999px;border:1px solid rgba(201,154,63,0.55);box-shadow:0 2px 7px rgba(0,0,0,0.34);white-space:nowrap;transition:all .15s;}
/* ⚠️ 2026-08-20 — POD MYŠOU JE PILULKA BIELA, nie zlatá (Matej: „pri prejdení myšou na
   náročnosť/alebo trasu sa pill s km zmení na bielu nie žltú"). Zlatá na mape ostáva
   len tam, kde nesie brand (lem), nie ako signál stavu — ten dnes nesie rozsvietený meč.
   Prsteň je fialový, nech je pilulka viditeľne spojená s trasou, ktorá sa zároveň rozsvieti. */
.trp-pill.hot{background:linear-gradient(180deg,#FFFFFF,#F2ECE0);color:#1c160c;border-color:rgba(${PACK_THEME.tripPurpleRGB},0.55);box-shadow:0 0 0 3px rgba(179,107,255,0.35),0 4px 12px rgba(0,0,0,0.5);}
/* ── NÁZOV EXISTUJÚCEJ TRASY POČAS KRESLENIA (2026-08-25) ─────────────────────
   Rovnaký recept, aký si vyžiadal Matej 23. 8. na fialovú pilulku nad mapou („takmer
   neviditeľná — treba ju zvýrazniť"): PLNÝ tmavý podklad, nie priesvitný tint. Na papierovej
   turistickej mape priesvitná pilulka zmizne. Rám je fialový zo svetelného meča, aby bolo
   na prvý pohľad jasné, že pilulka patrí TRASE, nie značke svorky (tá má vlastné tvary a farby).
   Meno výletu = Cinzel (identita), nie Space Grotesk — rovnaké pravidlo ako názvy výletov inde. */
.trp-dname{position:absolute;left:0;top:0;transform:translate(-50%,-50%);white-space:nowrap;
  padding:4px 12px;border-radius:999px;cursor:pointer;
  background:linear-gradient(180deg,rgba(23,20,14,.96),rgba(11,9,6,.96));
  border:1px solid ${TRAIL_LINE.light};color:#F3E9FF;
  font-family:${FONT_TITLE};font-weight:700;font-size:12px;letter-spacing:0.02em;
  box-shadow:0 2px 10px rgba(0,0,0,.5);transition:transform .12s,box-shadow .12s;}
.trp-dname:hover{transform:translate(-50%,-50%) scale(1.06);box-shadow:0 0 0 3px rgba(179,107,255,.3),0 3px 12px rgba(0,0,0,.6);}
/* Bodka náročnosti vnútri názvu — malá, aby meno ostalo hlavné. */
.trp-dname-d{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;vertical-align:middle;}
/* PRI ODDIALENÍ LEN BOD (Matej 2026-08-25). Farba = náročnosť, biely lem drží bod čitateľný
   nad zeleným aj nad šedým podkladom mapy. Terč je zámerne väčší než kresba: 9 px sa palcom
   netrafí, preto je okolo neho priehľadný rám cez box-shadow namiesto väčšieho kruhu. */
.trp-dpin{position:absolute;left:0;top:0;transform:translate(-50%,-50%);display:block;
  width:9px;height:9px;border-radius:50%;cursor:pointer;border:1.5px solid rgba(255,255,255,.92);
  box-shadow:0 0 0 7px rgba(0,0,0,0),0 1px 4px rgba(0,0,0,.55);}
.trp-dpin:hover{box-shadow:0 0 0 4px rgba(179,107,255,.35),0 1px 5px rgba(0,0,0,.6);}

/* ── NÁHĽAD TRASY NAD DOKOM ───────────────────────────────────────────────────
   Sedí NAD dokom (33 vh), nie v ňom: dok patrí kresleniu a jeho tvar má jeden zdroj
   (mapDockShape.ts) — vlievať doň cudzí obsah by ten tvar rozbilo. Karta je preto
   samostatná, nízka a dá sa zavrieť, takže kreslenie pod ňou nezastane. */
.trp-peek{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(33vh + 14px);z-index:1200;
  width:min(360px,calc(100vw - 28px));padding:12px 16px 12px;border-radius:14px;
  background:linear-gradient(180deg,rgba(23,20,14,.97),rgba(11,9,6,.97));
  border:1.5px solid ${TRAIL_LINE.light};box-shadow:0 12px 34px rgba(0,0,0,.6);color:#F3E9FF;}
/* Zavrieť = šípka späť vľavo v bledom kruhu (Matej 27. 9. 2026: „dávajme všade len šípky, nie krížiky"). */
.trp-peek-x{position:absolute;top:8px;left:8px;${backCircleCSS('pale')}}
.trp-peek-x:hover{${backHoverCSS('pale')}}
.trp-peek-name{font-family:${FONT_TITLE};font-weight:700;font-size:14px;letter-spacing:.02em;
  padding-left:48px;min-height:30px;margin-bottom:3px;}
.trp-peek-row{font-family:${FONT_UI};font-weight:500;font-size:12px;color:rgba(243,233,255,.82);
  display:flex;align-items:center;gap:5px;flex-wrap:wrap;}
.trp-peek-sep{color:rgba(243,233,255,.35);}
.trp-peek-elev{margin-top:8px;}
/* Bodka náročnosti — tá istá os a tie isté tokeny ako markery mapy (DIFF_COLOR). */
.trp-peek-diff{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:1px;}
/* AInubisov hlas. Tvár v kruhu ako v jeho bubline nad mapou; text menší než názov trasy —
   je to rada, nie nadpis. */
.trp-peek-ainubis{display:flex;align-items:flex-start;gap:9px;margin:0 0 9px;padding-right:16px;}
.trp-peek-ainubis img{flex:0 0 auto;border-radius:50%;}
.trp-peek-ainubis span{font-family:${FONT_UI};font-weight:500;font-size:12px;line-height:1.35;color:rgba(243,233,255,.9);}
.trp-peek-acts{display:flex;align-items:center;gap:10px;margin-top:10px;}
/* Zlaté CTA = .btn-gold lock (gradient, radius 8, papyrusový rám) — nie pilulka. */
.trp-peek-go{flex:1 1 auto;padding:12px 16px;border-radius:8px;cursor:pointer;
  background:${GOLD_BTN.grad};color:#1c160c;
  border:1px solid ${GOLD_BTN.edge};box-shadow:inset 0 1px 0 rgba(255,255,255,0.3);
  font-family:${FONT_TITLE};font-weight:700;font-size:12px;letter-spacing:0.02em;text-transform:uppercase;}
.trp-peek-mine{flex:0 0 auto;background:none;border:0;cursor:pointer;padding:8px 4px;
  font-family:${FONT_UI};font-weight:500;font-size:12px;color:rgba(243,233,255,.62);text-decoration:underline;}
/* Nízke okno (mobil na šírku): dok aj karta by si sadli na seba — profil ustúpi ako prvý,
   lebo názov a čas sú odpoveď na otázku, profil je bonus. */
@media (max-height:560px){.trp-peek-elev{display:none;}}
/* diaľkové (journey) — 2026-07-27: #E01B22 → stlmená bordová (Matej "stlmiť odtiene"); voda
   ostáva jasne modrá (.trp-pill--water nižšie), lebo stlmenie by oslabilo novú asociáciu. */
/* Matej 2026-07-27: „ten piktogram by sme mohli zväčšiť — nech vyzerá dôležito, vzácne, teraz je
   nenápadný". Diaľkové sú na mape rarita (10 z 67) a jediné nesú km aj z diaľky → väčšie písmo,
   viac priestoru, plný zlatý prsteň (bežné pilulky majú lem na 55 % — zlatý RING je vyhradený
   práve im) a väčší trojuholník náročnosti. */
.trp-pill--journey{background:linear-gradient(135deg,#8C1C22,#4a0f13);color:#fff;font-size:12px;padding:4px 12px 4px 8px;gap:6px;border-width:1.5px;border-color:${GOLD};box-shadow:0 0 0 2px rgba(201,154,63,0.20),0 3px 10px rgba(0,0,0,0.42);}
/* ⚠️ FARBU PÍSMA MUSIA OBE VÝNIMKY VRÁTIŤ SPÄŤ NA BIELU. Trieda .trp-pill.hot nastavuje tmavý
   inkoust (patrí k bielej výplni), ale magistrála a vodná plocha si pod myšou necháva
   SVOJU tmavú výplň — a keďže color v ich .hot vetve nebol, zdedil sa tmavý a text
   na bordovej/modrej zmizol (Matej 2026-08-20: „pri prejdení myšou na magistrálu sa text
   začierni a nie je dobre vidno"). Rovnaká pasca čaká každú ďalšiu farebnú výnimku:
   keď preberáš background, prevezmi aj color. */
.trp-pill--journey.hot{background:linear-gradient(135deg,#8C1C22,#4a0f13);color:#fff;border-color:#fff;box-shadow:0 0 0 4px rgba(179,107,255,0.45),0 4px 14px rgba(0,0,0,0.6);}
.trp-pill--journey .trp-diffmark--triangle{border-bottom-color:#fff;border-left-width:5.5px;border-right-width:5.5px;border-bottom-width:10px;}
.trp-pill--journey .trp-diffmark--circle,.trp-pill--journey .trp-diffmark--square{background:#fff;}
/* vodná plocha — bez stlmenia (zadanie 2.5). Väčšina plôch nemá km → pilulka nesie NÁZOV
   (viď pointIcon), vlnky vo vnútri = rovnaká krivka ako pôvodný .trp-waterdot. */
.trp-pill--water{background:${WATER_COLOR};color:#fff;border-color:rgba(255,255,255,0.55);}
.trp-pill--water.hot{background:${WATER_COLOR};color:#fff;border-color:#fff;box-shadow:0 0 0 3px rgba(46,111,214,0.35),0 4px 12px rgba(0,0,0,0.6);}
/* bodka (z<=9, zadanie 2.3) — 17px kruh, rovnaký glass+zlatý lem ako pilulka, len piktogram. */
.trp-lockmark{position:absolute;right:-6px;top:-7px;box-sizing:border-box;width:16px;height:16px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(11,9,6,.94);border:1px solid ${T.cardEdge};pointer-events:none;}
.trp-lockmark img{display:block;width:9px;height:9px;filter:brightness(0) invert(1);}
.trp-root--mg .trp-cards-scroll{padding-bottom:calc(88px + env(safe-area-inset-bottom,0px));}
/* NÁHĽAD /magnet — obal BLOKU AINUBISA (MagnetAinubisBlock), tvar a farby nesie on sám. */
.trp-mginfo{margin:0 0 8px;}
.trp-mginfo--dock{display:none;}
${pcCSS('(min-width:1024px)', `
  .trp-mginfo--list{display:none;}
  .trp-mginfo--dock{display:block;position:absolute;z-index:700;margin:0;
    left:${MAP_EDGE + DOCK_COL_W + MAP_EDGE}px;right:${MAP_EDGE}px;bottom:${MAP_EDGE}px;}
  .trp-root--mg .leaflet-bottom{bottom:calc(var(--mg-dock-h, 0px) + ${MAP_EDGE + 8}px);}
`)}
${pcCSS('(min-width:1024px) and (max-width:1400px)', `
  .trp-mginfo--dock{left:400px;}
`)}
.trp-lockbadge{position:absolute;top:8px;left:40px;z-index:2;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(11,9,6,.88);border:1.5px solid ${T.cardEdge};color:#F6F1E4;pointer-events:none;}
.trp-dot{position:relative;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:50%;background:linear-gradient(180deg,rgba(23,20,14,.94),rgba(11,9,6,.94));border:1px solid rgba(201,154,63,0.55);box-shadow:0 2px 6px rgba(0,0,0,0.32);transition:transform .12s;}
.trp-dot.hot{background:linear-gradient(180deg,#FFFFFF,#F2ECE0);border-color:rgba(${PACK_THEME.tripPurpleRGB},0.6);box-shadow:0 0 0 2px rgba(179,107,255,0.3),0 2px 6px rgba(0,0,0,0.4);}
.trp-dot--journey{background:linear-gradient(135deg,#8C1C22,#4a0f13);border-color:rgba(201,154,63,0.5);}
.trp-dot--journey.hot{background:linear-gradient(135deg,#8C1C22,#4a0f13);border-color:#fff;}
.trp-dot--journey .trp-diffmark--triangle{border-bottom-color:#fff;}
.trp-dot--journey .trp-diffmark--circle,.trp-dot--journey .trp-diffmark--square{background:#fff;}
/* MAGISTRÁLA NA PREVZATIE (5. 10. 2026) — ten istý tvar, čiernobiely; pod myšou ožije, aby
   bolo jasné, že sa na ňu dá kliknúť. */
.trp-ghost{filter:grayscale(1);opacity:.7;}
.trp-bigcard--ghost .trp-bigcard-photo,.trp-ghostphoto .trp-inldet-photo{filter:grayscale(1);}
.trp-ghost.hot{opacity:1;}
/* vodná bodka — zachováva pôvodný .trp-waterdot hover-pop (jediný CSS :hover efekt v pôvodnom
   kóde), teraz na zdieľanej .trp-dot základni. */
.trp-lake-name{position:absolute;left:0;top:${BIG_MARK_PX / 2 + LAKE_NAME_GAP}px;transform:translateX(-50%);white-space:nowrap;font-family:${FONT_TITLE};font-weight:700;font-size:14px;line-height:${LAKE_NAME_H}px;color:${LAPIS.edge};cursor:pointer;text-shadow:0 0 3px #fff,0 0 3px #fff,0 0 3px #fff,0 0 4px #fff;} /* písmo: meno */
.trp-lake-name--num{font-family:${FONT_UI};font-weight:600;}
.mk-wrap .mk-sticker--big{width:${BIG_MARK_PX}px;height:${BIG_MARK_PX}px;}
.trp-flag-diff{position:absolute;left:6px;top:4px;width:16px;height:16px;border-radius:999px;background:#fff;display:flex;align-items:center;justify-content:center;pointer-events:none;}
.mk-sticker.trp-lake-hot{filter:drop-shadow(0 0 2px ${T.tripPurple}) drop-shadow(0 0 2px ${T.tripPurple});}
.trp-dot--water{background:${WATER_COLOR};border-color:rgba(255,255,255,0.55);}
.trp-dot--water:hover{transform:translate(-50%,-50%) scale(1.12);}
.trp-dot--water.hot{background:${WATER_COLOR};border-color:#fff;}
/* zhluk (zadanie 2.4) — zlatý lem, veľkosť rastie s počtom bodov (clusterIcon). Výplň LAPIS
   (Matej 7. 10. 2026: „tie krúžky dajme lapisové a nie čierne") — ťuk na zhluk je akcia (priblíž). */
.trp-cluster{position:relative;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;border-radius:999px;font-family:${FONT_UI};font-weight:600;color:${LAPIS.ink};background:${LAPIS.grad};border:1px solid rgba(201,154,63,0.6);box-shadow:0 3px 12px rgba(0,0,0,0.45);cursor:pointer;transition:transform .12s;}
.trp-cluster:hover{transform:translate(-50%,-50%) scale(1.09);}
.trp-flagcl{position:relative;cursor:pointer;}
.trp-flag-done{position:absolute;transform:translate(-50%,-50%);pointer-events:none;}
.trp-flagcl-n{position:absolute;transform:translate(-50%,-50%);min-width:22px;height:22px;padding:0 ${PACK_SPACE.sm}px;border-radius:999px;background:${LAPIS.grad};color:${LAPIS.ink};font-family:${FONT_UI};font-weight:600;font-size:12px;display:flex;align-items:center;justify-content:center;box-shadow:${PACK_SHADOW.card};pointer-events:none;}
/* Farebná legenda mapy (.trp-legend / .trp-legrow / .trp-legdot) ZRUŠENÁ 2026-08-03 —
   Matej: „a folný blok s legendami daj preč celkom". Zaberala 126×93 px vpravo dole a na
   mobile kolidovala s atribúciou aj spodnou navigáciou. Ak by farby niekedy bolo treba
   vysvetliť, patrí to do Filters sheetu (.trp-msheet), nie ako trvalý blok na mapu. */
/* bod 2 (iterácia 17): live "{km} km" label pri konci kreslenej trasy (ADD flow draw) —
   rovnaká centrovacia technika ako .trp-pill (left:-50%/top:-100%), o kúsok vyššie (-10px
   extra gap), nech nesedí priamo na poslednom bode trasy. */
.trp-drawlabel{position:relative;transform:translate(-50%,calc(-100% - 10px));background:rgba(6,5,3,0.92);color:${GOLD};font-family:${FONT_UI};font-weight:600;font-size:10px;padding:4px 12px;border-radius:999px;border:1.5px solid ${GOLD};box-shadow:0 3px 10px rgba(0,0,0,0.5);white-space:nowrap;}
${DIFF_MARK_CSS}
${TRAIL_LINE_CSS}

/* ── desktop: floating bottom nav stays CENTERED (PackBottomNav default —
   left:50%/translateX untouched); only its bottom offset is pinned so it
   lines up with the floating panel's bottom edge (both 20px). Scoped under
   .trp-root so it never touches other /pack pages. ── */
${pcCSS('(min-width:1024px)', `
  .trp-root .fixed.z-40{ bottom:20px !important; }
  /* NAV V STREDE MAPY, NIE OKNA (výnimka z locku pack-blok1-nav, Matej 5. 10. 2026: „nebolo
     by lepšie ak by spodný nav nebol v strede obrazovky ale v strede priestoru mapy" → „ano
     vynimka by bola na pc pri map a ainubisovi"). Pás ostáva pás, len začína tam, kde
     horná lišta — kotúč tak stojí pod jej stredom. */
  .trp-root .pk-dock-band{ left:${MAP_EDGE + DOCK_COL_W + MAP_EDGE}px !important; right:${MAP_EDGE}px !important; }
`)}
@media (min-width:1401px){
  .trp-bigcard-photo{aspect-ratio:auto;height:${CARD_PHOTO_H}px;}
}

/* ── KOMPAKTNÝ DESKTOP 1024–1400px (Matej 2026-07-27) ───────────────────────
   Príčina pôvodného rozbitia: .trp-topbar mal natvrdo left:480px (= 440px panel
   + marginy) a right:180px. Pri okne 1000px ostalo topbaru 340px, pri 800px len
   140px → status riadok (LEVEL + pilulky + ADD TRIP + ikonky) sa zalomil do
   stĺpca a natiekol na mapu. Tu sa panel zúži na 360px, topbar sa odvodí od
   NEHO (žiadne pevné 480), a labely, ktoré nesú info aj bez textu (Triplist =
   clipboard ikonka, „Add trip" → „Add"), sa skrátia. Nad 1400px = plný layout. */
${pcCSS('(min-width:1024px) and (max-width:1400px)', `
  .trp-sidebar{width:360px;}
  .trp-addhost{width:360px;}
  .trp-topbar{left:400px;right:${MAP_EDGE}px;}
  .trp-root .pk-dock-band{ left:400px !important; }
  .trp-status-row{gap:10px;padding:12px 16px;}
  .trp-status-center{gap:7px;flex-wrap:nowrap;}
  .trp-status-row .trp-stat-pill{padding:8px 12px;}
  .trp-status-row .trp-stat-pill span,.trp-status-row .trp-stat-pill b{font-size:12px;}
  /* Triplist = len clipboard ikonka (route je rovnaká, title/aria label ostáva). */
  .trp-status-row .trp-triplist-label{display:none;}
  .trp-status-row .trp-stat-pill--icon{padding:8px 12px;}
  .trp-status-row .trp-addtrip-btn{padding:8px 12px;font-size:10px;}
  .trp-status-row .trp-addtrip-full{display:none;}
  .trp-status-row .trp-addtrip-short{display:inline;}
  .trp-headright{gap:6px;}
  .trp-topsearchrow{gap:8px;}
  .trp-floatsearch{flex:1 1 160px;min-width:140px;}
  .trp-tagdd-btn{flex:1 1 100px;min-width:92px;padding:8px 12px;font-size:12px;}
`)}

/* ── mobile (≤760px) — bod 5, iterácia 11: map-first + LIST/MAP toggle +
   full-width liquid-glass header. Nahradzuje starý floating .trp-topbar
   (skrytý) a starý bottom-sheet .trp-sidebar (skrytý — inline DETAIL/ADD sú
   desktop-only, mobile detail ide priamo na full-page článok — PackTripArticle,
   iterácia 12 bod 5). Nav stays centered + fixed, untouched (PackBottomNav
   default). ── */
${mobCSS('(max-width:1023px)', `
  .trp-topbar{display:none;}
  .trp-sidebar{display:none;}

  /* bod 1 (iterácia 13): 78px → 122px — header je 2-riadkový (status + search row), ctlstack/
     drawhint musia začínať POD ním. Matej 2026-07-27: header sa zúžením statusu na jeden riadok
     a náhradou 3 selectov jednou „Filters" pilulkou zmenšil na ~95px → 122 → 106 (95 + medzera). */
  /* 106 → 118 px spolu s padding-bottom hlavičky (10 → 22). Tieto dve čísla idú vždy
     spolu: ovládanie mapy visí PRÁVE POD hlavičkou a keby ostalo na 106, vliezlo by do
     hľadacieho riadku, ktorý sme práve odlepili od hrany. */
  .trp-ctlstack{top:calc(env(safe-area-inset-top,0px) + 118px);right:12px;gap:12px;}

  .trp-stylebtn{width:34px;height:34px;}
  .trp-stylebtn img{width:16px;height:16px;}
  .trp-layersdd-panel{width:206px;padding:12px;}
  .trp-zoomgroup button{width:34px;height:32px;font-size:16px;}
  .trp-locatebtn{width:34px;height:34px;}
  .trp-locatebtn img{width:16px;height:16px;}

  /* 🖐️ DOTYKOVÉ CIELE OVLÁDAČOV MAPY (2026-09-19). Namerané sondou scripts/map-sonda.mjs
     na 390 aj 500 px: vrstvy 34×34, poloha 34×34, zoom 34×32 — všetky POD 44 px, teda pod
     hranicou, ktorú palec trafí spoľahlivo. Mobilná vetva ich zámerne zmenšuje z 38 px,
     aby sa zmestili pod dvojriadkovú hlavičku — preto sa VZHĽAD NEMENÍ a rozširuje sa iba
     klikateľná plocha neviditeľným ::after.
     ⚠️ gap musel ísť 7 → 12 px: pri siedmich by sa rozšírené plochy dvoch susedov
     prekryli o 3 px a spodný by hornému ukradol klik (prvý nájdený v hit-teste vyhráva) —
     tá istá pasca ako pri spodnom páse. 12 je hodnota z PACK_SPACE, 7 ani 10 v nej nie sú.
     ⚠️ Zoom sa rozširuje LEN DO STRÁN: jeho dve tlačidlá sú nad sebou bez medzery, takže
     zvislý presah by kradol klik susedovi vnútri toho istého bloku. Ostáva 44×32.
     ⚠️ Panel vrstiev musí byť NAD plochou, inak mu tlačidlo ukradne horný okraj. */
  .trp-stylebtn, .trp-locatebtn, .trp-zoomgroup button{position:relative;}
  .trp-stylebtn::after, .trp-locatebtn::after{content:'';position:absolute;inset:-5px;border-radius:inherit;z-index:0;}
  /* Zoom potreboval navyše overflow: jeho rodic ma overflow:hidden kvoli zaobleniu rohov
     a ten presah ::after ticho orezal - oprava merala 34x32 aj po nasadeni. Pozadie aj
     blur nesie RODIC a tlacidla maju background:none, takze uvolnenim presahu sa vizual
     nemeni; preteci len neviditelna plocha. */
  .trp-zoomgroup{overflow:visible;}
  .trp-zoomgroup button::after{content:'';position:absolute;top:0;bottom:0;left:-5px;right:-5px;z-index:0;}
  /* Panel ostáva nad závojom (40). Stupeň 2 ho na mobile schoval pod závoj a každý ťuk ho len zavrel (Matej 2. 11.: „kliknutie nič nerobí“). */

  /* 2026-08-22: text mal white-space:nowrap a kontajner sa nezalamoval, takže na 430 px
     vytlačil tlačidlo HOTOVO za pravý okraj bubliny AJ za okraj obrazovky (merané: bublina
     končila na 410 px, tlačidlo bežalo 391→436). Do zámku obrazovky je táto bublina jediný
     viditeľný únik z režimu kreslenia — únik za okrajom je pasca. Zalomenie namiesto nowrap.
     (Bublina ako celok zaniká v reze B, kde ju nahradí spodná lišta s HOTOVO.) */

  /* bod 1 (iterácia 13, prestavané i15): mobilný header = 2 riadky — (1) status (avatar +
     renderStatusRight() pilulky, ako desktop .trp-status-row) + (2) search+dropdowny+filter
     (i12 bod 7). .trp-mheader je teraz column namiesto jedného riadku. */
  /* issue #51 (Matej: efekt z Instagramu) — mapa/obsah pod headrom sa má strácať plynulo,
     bez ostrej hrany. border-bottom (1px hard line presne na okraji blur vrstvy) nahradený
     mask-image na TOMTO ISTOM existujúcom blur elemente: posledných ~12% výšky plynulo stmavne
     do priehľadna. Žiadny nový blur layer navyše (drahé na starších telefónoch).

     ⚠️ OPRAVENÉ 2026-08-22 (Matej: „hlavička je divná, pod textovým poľom nie je takmer vôbec
     okraj, je na hrane hlavičky"). Komentár tu tvrdil, že v blednúcej zóne „žiadny reálny UI
     prvok nesedí" — bola to nemeraná domnienka. Odmerané na 430 px: hlavička 99,3 px, spodok
     hľadacieho riadku 89,3 px, maska začína blednúť na **87,3 px** ⇒ posledné 2 px poľa boli
     priehľadné a pole vyzeralo prilepené na hranu.
     padding-bottom 10 → 22 px: hlavička 111 px, maska začína na ~98 px, teda 9 px POD poľom
     a v zóne naozaj nič nie je. Keď do hlavičky pribudne riadok, ČÍSLA PREMERAJ ZNOVA —
     percento masky sa počíta z výšky, takže sa posunie samo. */
  /* VRCH A KRAJ = HORNÝ RAD /pack (5. 10. 2026, Matej: ikonky správ a notifikácií sa menia
     veľkosťou aj umiestnením, zjednotiť). Dovtedy 10/10 px, homepage a DOG ID 20/16 —
     kapsula pri prechode skákala o 10 px hore a 6 px doprava. Čísla z PACK_TOPROW a PAGE_AIR. */
  .trp-mheader{display:flex;flex-direction:column;gap:8px;position:absolute;top:0;left:0;right:0;z-index:900;background:${T.glass};backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);padding:calc(env(safe-area-inset-top,0px) + ${PACK_TOPROW.top}px) ${PAGE_AIR.side}px 22px;mask-image:linear-gradient(to bottom, black 0%, black 88%, transparent 100%);-webkit-mask-image:linear-gradient(to bottom, black 0%, black 88%, transparent 100%);}
  /* Matej 2026-08-03 („na mobil je toho veľa"): riadok 1 UŽ NIE JE rad piatich pilulek
     v horizontálnom scrolli, ale IDENTITA vľavo ↔ notifikácie vpravo. Preto space-between
     a žiadny overflow-x — už niet čo scrollovať, obsah sa vždy zmestí. */
  /* top:-2px = ikonky (44) na OSI spoločnej hlavičky: stred riadku = PACK_TOPROW.axis (28. 10. 2026, Matej: ikonky v jednej úrovni aj na mape). Ostatné obrazovky majú rad 40, tu je riadok 44. */
  .trp-mheader-status{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:nowrap;position:relative;top:-${(44 - PACK_TOPROW.h) / 2}px;}
  .trp-mheader-status .trp-headright{gap:5px;flex:0 0 auto;justify-content:flex-end;}
  /* Identita samotná je v GLOBÁLNOM CSS vyššie (.trp-midentity a spol.) — jeden blok na oboch
     šírkach. Tu ostáva len to, čo je naozaj mobilné: na mobile ide identita cez celú voľnú šírku. */
  .trp-mheader-status .trp-midentity{flex:1 1 auto;}
  /* ── MOBIL NIE JE ZMENŠENÉ PC (Matej 2026-08-28) ────────────────────────────────────
     Slovo PÚTNIK odchádza a jeho miesto berú dva riadky s číslami; rang nesie prstenec
     a číslo pri avatarovi. Tým sa v lište uvoľní priestor pre triplist, ktorý sa sem
     3. 8. 2026 VRACIA zo zoznamu (vtedy odišiel s odôvodnením „na mobil je toho veľa" —
     to už neplatí, lebo ubudlo slovo aj celý riadok pod ním). */
  .trp-mheader-status .trp-level{display:none;}
  .trp-mheader-status .trp-mstats2{display:flex;}
  /* Riadok 2 (Matej 2026-07-27, prestavané): predtým tu boli 3 natívne selecty
     (Activities/Difficulty/Crowd) v horizontálnom scrolli — a country, región a Tagy sa na
     mobile NEZOBRAZOVALI VÔBEC (žijú v .trp-sidebar / .trp-topbar, oboje display:none).
     Teraz: search + jedna „Filters · N" pilulka, ktorá otvára .trp-msheet so VŠETKÝMI
     filtrami (country, región, activity, difficulty, crowd, tagy, sort). */
  .trp-mheader-row2{display:flex;align-items:center;gap:8px;position:relative;}
  /* Ponuka miest na mobile: pod celým riadkom (pole + Filtre). mask-image hlavičky orezáva
     všetko, čo z nej vytŕča — kým je ponuka otvorená, rozplynutie sa vypína (.has-sug). */
  .trp-mheader-row2 .trp-mapsug{position:absolute;top:calc(100% + 8px);left:0;right:0;z-index:5;}
  .trp-mheader.has-sug{mask-image:none;-webkit-mask-image:none;}
  /* Riadok hľadanie + Filtre = .akv-mtools v AINUBISE na pixel (5. 10. 2026): medzera v poli 8,
     v tlačidle 4 — dovtedy 9 a 7, mimo stupnice, a tlačidlo bolo o 3 px širšie. */
  .trp-mheader .trp-mapsearch{flex:1 1 auto;min-width:0;gap:8px;padding:0 12px;border-radius:999px;}
  .trp-mheader .trp-mapsearch input{padding:8px 0;}
  .trp-mheader .trp-mapsearch img{width:12px;height:12px;}
  /* NEZNIŽOVAŤ POD 16 px — viď pravidlo pri .trp-mapsearch input vyššie. */
  .trp-mfilterwrap{position:relative;flex:0 0 auto;}
  .trp-mfilterbtn{display:flex;align-items:center;gap:4px;padding:8px 12px;border-radius:999px;background:${T.glassSoft};border:1px solid ${T.onDarkBorder};color:${T.onDark};font-family:${FONT_UI};font-weight:500;font-size:12px;white-space:nowrap;cursor:pointer;}
  .trp-mfilterbtn img{width:14px;height:14px;filter:brightness(0) invert(1);opacity:.8;}
  .trp-mfilterbtn.on{border-color:${GOLD};color:${GOLD};}
  .trp-mfilterbtn.on img{filter:none;opacity:1;}

  /* ── FILTER SHEET (bottom sheet) — AllTrails vzor. Tmavý glass povrch, lebo stojí nad
     mapou (rovnaká vrstva ako .trp-mheader), nie papyrus. z-index nad .trp-mheader (900). */
  .trp-msheet-back{position:fixed;inset:0;z-index:960;background:rgba(0,0,0,0.55);backdrop-filter:blur(2px);}
  .trp-msheet{position:fixed;left:0;right:0;bottom:0;z-index:961;display:flex;flex-direction:column;max-height:86vh;background:rgba(10,9,6,0.97);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border-top:1px solid ${T.onDarkBorder};border-radius:16px 16px 0 0;box-shadow:0 -18px 50px rgba(0,0,0,0.6);padding-bottom:env(safe-area-inset-bottom,0px);}
  ${GRAB_CSS}
  .trp-msheet-grab{margin:9px auto 2px;}
  .trp-msheet-head{display:flex;align-items:center;justify-content:center;gap:12px;padding:8px 16px 12px;flex:0 0 auto;}
  .trp-msheet-title{font-family:${FONT_TITLE};font-weight:700;font-size:14px;letter-spacing:0.22em;text-transform:uppercase;color:${GOLD};}
  /* Zavrieť = šípka späť vľavo v bledom kruhu (Matej 27. 9. 2026: „dávajme všade len šípky, nie krížiky"). */
  .trp-msheet-top{flex:0 0 auto;cursor:grab;}
  .trp-msheet-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:0 16px 16px;display:flex;flex-direction:column;gap:15px;}
  .trp-msheet-field{display:flex;flex-direction:column;gap:6px;}
  .trp-msheet-pair{display:flex;gap:10px;}
  .trp-msheet-pair .trp-msheet-field{flex:1 1 0;min-width:0;}
  .trp-msheet-label{font-family:${FONT_UI};font-weight:500;font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:${T.onDarkDim};}
  .trp-msheet-chips{display:flex;flex-wrap:wrap;gap:7px;}
  .trp-msheet-chip{display:inline-flex;align-items:center;gap:5px;padding:8px 12px;border-radius:999px;background:rgba(245,240,228,0.06);border:1px solid ${T.onDarkBorder};color:${T.onDark};font-family:${FONT_UI};font-size:12px;cursor:pointer;}
  .trp-msheet-chip.on{border-color:${GOLD};color:${GOLD};background:rgba(201,154,63,0.16);font-weight:600;}
  /* Sticky pätka — Clear (ghost) + SHOW N (brand gold CTA, radius 8, .btn-gold lock). */
  .trp-msheet-foot{flex:0 0 auto;display:flex;align-items:center;gap:10px;padding:12px 16px 16px;border-top:1px solid ${T.onDarkHair};background:rgba(10,9,6,0.97);}
  .trp-msheet-clear{flex:0 0 auto;padding:12px 16px;border-radius:8px;background:none;border:1px solid ${T.onDarkBorder};color:${T.onDarkDim};font-family:${FONT_UI};font-weight:600;font-size:12px;letter-spacing:0.02em;text-transform:uppercase;cursor:pointer;}
  .trp-msheet-clear:disabled{opacity:.4;cursor:default;}
  .trp-msheet-show{flex:1 1 auto;padding:12px 16px;border-radius:8px;background:${GOLD_BTN.grad};border:1px solid ${GOLD_BTN.edge};color:${INK};font-family:${FONT_TITLE};font-weight:700;font-size:12px;letter-spacing:0.02em;text-transform:uppercase;cursor:pointer;}

  /* LIST/MAP toggle pill, bottom-center — default view = map (žiadny
     bottom-sheet defaultne), klik prepína celú stránku na zoznam.
     2026-08-03: (1) posunuté vyššie — 78px nechávalo nad spodnou navigáciou 8 px, čo čítalo
     ako preklep, nie ako medzera (Matej: „Posuň vyššie"); (2) pribudla ikonka pred text
     (Matej: „pri tlačítkach LIST a MAP dolu treba pridať ikonky MAP = map location interface
     a LIST: menu lines (z brand manuálu)") — obe SVG sú z vstupy/vizualna-identita/
     "Icons hand drawn", skopírované do public/icons/pack/ ako map.svg + menu.svg.
     Ikonka je ČIERNA na zlatom (nie invert) — pilulka je .btn-gold vzor, tmavý ink na zlate. */
  /* Matej 2026-08-03 (druhé kolo): „LIST/MAP posuň dolu o polovicu a urob to tak že hned vedla
     pridaj tlačítko ADD aby boli vedľa seba a obidve centruj aby boli nad NAV panelom".
     ADD teda UŽ NIE JE roh-FAB — obe tlačidlá sedia v jednom centrovanom páre. Posun dole
     o polovicu = 96 → 87px (predtým 78, čo nechávalo nad navom 8px). */
  /* ⚠️ Rezerva navyše na KOTÚČ AINUBISA, ktorý zo spodného navu vystupuje nahor.
     Číslo sa nepíše natvrdo — --pack-medal-rise publikuje packDockMedal.tsx, takže
     zmena priemeru či zdvihu medailóna posunie tlačidlá sama. Bez tejto rezervy ostal
     medzi kotúčom a dvojicou 1 px (odmerané 4. 9. 2026) a vyzerali ako zlepené. */
  /* ⛔ Druhá rezerva --consent-h (17. 9. 2026) ZRUŠENÁ 22. 9. — cookie lišta obsah
     PREKRÝVA, neposúva (Matej: radšej zakryť než vytlačiť). Má 112 px a zmizne na ťuk.
     ⚠️ ŽIADNE spätné apostrofy v tomto komentári — je vnútri template literálu CSS. */
  .trp-mactions{display:flex;align-items:center;justify-content:center;gap:10px;position:absolute;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 87px + var(--pack-medal-rise, 0px) + 4px);z-index:900;}
  /* 2026-08-22: dve tlačidlá vedľa seba robili DVE RÔZNE veci a vyzerali IDENTICKY — obe zlatá
     pilulka 999px, rovnaká výplň, rovnaká veľkosť. Rozdelené podľa toho, čo sú zač:
       · .trp-mfab = CTA „pridaj výlet" → vzor .btn-gold (LOCK): radius 8 + zlatý dosvit.
       · .trp-mtoggle = prepínač pohľadu (LIST/MAP) → ostáva pilulka BEZ dosvitu; nie je to
         výzva k akcii, je to prepínač, a tvar aj halo ho teraz odlišujú na prvý pohľad.
     Farbu prepínača zámerne NEMENÍM — to by bolo ďalšie rozhodnutie nad rámec zadania.
     🔴 21. 9. 2026: .trp-mfab ZANIKLO (vchod sa presťahoval do kotúča + v lište), takže
     spor o dve identické tlačidlá zanikol s ním. Pravidlo ostáva zapísané — je to jediné
     miesto, kde sa dá prečítať, PREČO je prepínač pilulka a CTA nie. */
  .trp-mtoggle{display:flex;align-items:center;justify-content:center;gap:8px;font-family:${FONT_TITLE};font-weight:700;font-size:12px;letter-spacing:0.02em;text-transform:uppercase;padding:12px 24px;background:${GOLD_BTN.grad};color:${INK};border:1px solid ${GOLD_BTN.edge};cursor:pointer;white-space:nowrap;}
  .trp-mtoggle{border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,0.4);}
  /* 🔴 ZÁZNAM ZRUŠENÉHO PRVKU (.trp-mfab, 23. 8. – 21. 9. 2026). Kresba zanikla, dôvod nie:
     je to jediné miesto, kde stojí, prečo sa PRIDAŤ a ZOZNAM museli odlíšiť. Kto by na mapu
     vrátil druhé tlačidlo „pridať", nech si najprv prečíta lock §1.1.1 — jeden panel, viac
     vchodov. Pôvodný text:
     PRIDAŤ JE FIALOVÉ (Matej 2026-08-23: „tlačítko pridať by sme mohli dať fialovým výrazným").
     Fialová je v mape farba TRASY (svetelný meč) — tlačidlo, ktorým sa do mapy zapisuje, tak
     hovorí tým istým jazykom ako to, čo z neho vznikne. Zároveň to rozviazalo starý spor
     „ZOZNAM aj PRIDAŤ sú obe zlaté": prepínač pohľadu ostáva zlatá pilulka, akcia je fialová,
     a rozdiel je vidno na prvý pohľad bez toho, aby sa musel meniť aj prepínač. */
  /* ⚠️ TMAVÁ, NIE SVIETIVÁ (Matej 2026-08-23: „tú fialovú treba zmeniť za viac tmavé, lebo
     to vyzerá hrozne"). Svetlá fialová #B36BFF je farba ČIARY na mape — na ploche tlačidla
     z nej bola neónová škvrna vedľa zlatého prepínača. Tmavý koniec tej istej rodiny
     drží príbuznosť s trasou, ale správa sa ako povrch. */
  .trp-mtoggle img{width:15px;height:15px;flex:0 0 auto;filter:brightness(0);opacity:.82;}

  /* hlavička LIST pohľadu — sem sa presťahoval TRIPLIST z mapového headera. V zozname dáva
     zmysel (je to zoznamový povrch), v headeri mapy bol len ďalšia ikonka v rade. */

  /* full-page card list — replaces the map (not an overlay) when mobileView==='list'.
     ⚠️ HORNÝ PADDING JE PREMENNÁ, NIE ČÍSLO (oprava 2026-09-01) — presne ako .trp-ctlstack.
     Komentár tu roky tvrdil „top padding sedí s výškou .trp-mheader", ale sedel len náhodou:
     bolo to natvrdo napísaných 118 px, čo je výška hlavičky pri DVOCH riadkoch. Keď hlavičke
     pribudol tretí riadok (prepínač kategórií), narástla na 159 px a prvých 41 px zoznamu —
     vrátane prepínača NADCHÁDZAJÚCE/ARCHÍV — zmizlo POD hlavičkou. Odmerané, nie odhadnuté.
     --trp-mheader-h publikuje ResizeObserver v PackMap (~4180) a SKUTOČNÁ výška už v sebe
     má env(safe-area-inset-top) z paddingu hlavičky ⇒ pripočítať ho ešte raz by ho zdvojil.
     Fallback 159px = stav pri troch riadkoch (kým observer prvýkrát nezmeria). */
  .trp-mlist{position:absolute;inset:0;z-index:60;overflow-y:auto;background:#050505;padding:var(--trp-mheader-h,159px) 14px 150px;}
  .trp-root.mlist-active .trp-mapregion{display:none;}
  .trp-root.mlist-active .trp-mlist{display:block;}
  /* BUG FIX 2026-08-03 (Matej: „pri otvorenom liste zmizne spodný NAV! skontroluj to"):
     PackBottomNav je fixed z-40 a je SÚRODENEC .trp-mlist vnútri .trp-root — čiže v tom istom
     stacking kontexte. .trp-mlist má z-index:60 a NEPRIEHĽADNÉ pozadie (#050505) cez celý inset:0,
     takže navigáciu jednoducho prekryl. position:fixed proti tomu nechráni, o poradí rozhoduje
     len z-index v spoločnom kontexte. Dvíham nav na 100: nad zoznam (60), ale pod pár tlačidiel
     (.trp-mactions 900) aj pod modaly (.trp-addhost 950, .trp-msheet), nech sa poradie inde nemení.
     Padding-bottom zoznamu zároveň 100 → 150px, aby posledná karta neskončila pod navom. */
  /* ⚠️ REGRESIA 26. 9. 2026 (audit /pack/map A2): lišta prestala byť element nav — dnes je to
     div.pk-dock-band (PackLayout), takže selektor nižšie ticho prestal niečo chytať a zoznam
     ju znova prekryl (výlety aj podujatia). Háčik pk-dock-band je v PackLayout výslovne
     menovaný pre PackMap, preto sa pravidlo viaže naň; starý tvar ostáva pre istotu. */
  .trp-root > nav.fixed,.trp-root > .pk-dock-band{z-index:100;}

  /* PRIDÁVANIE NA MOBILE = CELÁ OBRAZOVKA. Ten istý prvok ako na PC, len iný tvar —
     dve kópie formulára tu stáli do 23. 8. a rozišli sa hneď, ako pribudol autosave. */
  .trp-addhost{position:fixed;inset:0;top:0;left:0;width:auto;max-width:none;border:0;border-radius:0;box-shadow:none;background:#0a0a0a;backdrop-filter:none;-webkit-backdrop-filter:none;z-index:950;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);}
  .trp-addhost .trp-addsetup{background:transparent;}
`)}

`;

// ══ BLEDÝ SKIN PC CHROME MAPY (2026-08-26) ═══════════════════════════════════════════════
// Matej: „ideme robiť redizajn do bledého štýlu = ľavý panel bude bledý s okrajom ako má aj
// spodný nav a to isté platí aj o vrchnom headri… teraz ideme riešiť PC /map - add trip a flow."
//
// PREČO SAMOSTATNÝ BLOK A NIE PREPIS `CSS` VYŠŠIE — tri dôvody, každý zaplatený inde:
//  1. `.trp-sidebar` aj `.trp-topbar` sú POD 1024 px `display:none` a ich potomkovia
//     (`.trp-mapsearch`, `.trp-stat-pill`, `.trp-midentity`, `.trp-headright`…) sú ZDIEĽANÍ
//     s mobilnou hlavičkou `.trp-mheader`. Prepis v hlavnom bloku by prefarbil mobil, ktorý
//     ostáva tmavý až do vlastného kola. Celý blok preto stojí v `@media (min-width:${PALE_PC_MIN}px)`
//     a každý selektor je zakotvený v `.trp-sidebar` / `.trp-topbar` / `.trp-addhost`.
//  2. Zamietnutie sa musí dať vrátiť JEDNÝM slovom — `MAP_SKIN = 'glass'` a je späť tmavé
//     sklo, presne ako `NAV_SKIN` v `PackLayout.tsx`. Prepísané pôvodné hodnoty by sa
//     vracali ručne z gitu.
//  3. Ladenie je celé na jednom mieste, nie rozsypané po 800 riadkoch pôvodného CSS.
//
// RÁM = `goldFrameCSS()` z `navGoldSkin.ts` — TEN ISTÝ zdroj, z ktorého žije spodný nav.
// Druhá kópia gradientov by sa rozišla pri prvej úprave a panel by prestal byť z toho istého
// materiálu ako bar, čo je celé zadanie.
//
// PLOCHY VNÚTRI = matrica `PACK_BOX` z `packTheme.ts` (karta / podblok / riadok / pole).
// Nevymýšľame tu vlastné papyrusové odtiene — to je presne to „vyzerá to neprofesionálne",
// kvôli ktorému matrica vznikla.
// ⚠️ `MAP_SKIN` sa importuje z `navGoldSkin.ts` — potrebujú ho aj listové moduly toku
// pridávania, ktoré tento súbor importuje, takže tu stáť nemôže (bol by to kruh).

// Inkoust na papyruse — jedna sada, nech sa neopakujú rgba čísla v päťdesiatich pravidlách.
const P_INK = T.inkStrong;                      // ${T.inkStrong} — nadpisy, mená, hodnoty
const P_DIM = T.inkWarm;                        // ${T.inkWarm} — podriadky, eyebrow, meta
const P_FAINT = 'rgba(42,22,8,0.42)';           // tretia úroveň (oddeľovače, „N ďalších")
const P_BORDER = 'rgba(179,130,45,0.55)';       // rám poľa/pilulky (zhoda s `.pf-field`)
const P_HAIR = 'rgba(179,130,45,0.26)';         // vlasová linka MEDZI prvkami (nie rám!)
const P_FIELD = '#FBF5E6';                      // plochá výplň písacieho poľa (`.pf-field--flat`)
const P_SOFT = 'rgba(255,251,240,0.55)';        // nečinná pilulka — svetlejšia než doska
const P_HOT = 'rgba(201,154,63,0.20)';          // hover/označené

const PALE_CSS = MAP_SKIN !== 'pale' ? '' : `
${pcCSS(`(min-width:${PALE_PC_MIN}px)`, `

  /* ── 1. RÁMY ──────────────────────────────────────────────────────────────────────────
     Tri plochy, jeden materiál: ľavý panel, hostiteľ formulára pridávania a stavový riadok
     hlavičky. Tvar NEPÍŠU — berú BLOCK z navGoldSkin.ts (Matej 2026-08-26, 2. kolo:
     „toto musíme ujasniť a aplikovať všade, locknúť dizajn").
     ⚠️ Do teraz tu boli TRI rôzne dvojice (18/6 panely, 14/5 hlavička, 20/7 popup) a každá
     mala vlastné odôvodnenie — spolu s navom (14/6) to boli štyri varianty toho istého bloku
     na jednej obrazovke. Argument „na vysokom paneli by 14 vyzeralo ostro" padol na tom, že
     predlohou je BAR: keď sa má blok naň podobať, kopíruje sa, neladí. */
  /* ⚠️ ĽAVÝ STĹPEC MÁ MASÍVNY RÁM S RELIÉFOM (Matej 2026-08-26, 2. kolo: „ľavý blok by si
     zaslúžil masívnejšie okraje, možno aj jemne zdobené — nejaký jednoduchý anticko-egyptský
     dizajn, reliéf… nie ornamenty!"). Vedomá výnimka z locku jedného tvaru, pomenovaná v
     navGoldSkin.ts ako SLAB (20/12). Platí LEN pre stĺpec cez celú výšku obrazovky — hlavička
     aj popup ostávajú na BLOCK (14/6). Vnútorný polomer je v oboch prípadoch 8, takže sa
     mení výhradne hrúbka lemu, nie doska.
     ⚠️ ŽIADNA RYHA A ŽIADNY BEVEL. Ryhu Matej zamietol po jednom kole („tá ryha mi tam vadí,
     daj ju preč"), bevel po troch — vždy sa prejavil v ROHU, kde sa horná a bočná linka spoja
     a lem tam opticky zdvojnásobí hrúbku („vnútorné rohy v ľavom bloku nekolidujú").
     Masívnosť nesie hrúbka lemu a gradient v ňom, nie kresba na ňom. Odôvodnenie a všetky
     tri pokusy sú v navGoldSkin.ts nad definíciou SLAB. */
  .trp-sidebar{${goldFrameCSS({ radius: SLAB.radius, rim: SLAB.rim })}backdrop-filter:none;-webkit-backdrop-filter:none;}

  /* ── HLAVIČKA MÁ VÝREZ (Matej 2026-08-26, náčrt) ──────────────────────────────────────
     „urobme taký výrez kedy ľavá časť horného navu bude mať ako keby plný okraj" —
     identita (fotka + rang + level) nestojí na doske, ale priamo na zlate, a doska začína
     až za ňou. Riadok preto nesie ZLATO BEZ DOSKY a doska je samostatný prvok.
     ⚠️ Tvar oboch dielov je z navGoldSkin.ts (goldFrameCSS s plate:false + goldPlateCSS),
     nie vlastné čísla — inak by výrez bol piata varianta toho istého bloku, presne to, čo
     lock z 26. 8. zakazuje.
     ⚠️ VÝREZ JE LEN VĽAVO — ZDVOJENÝ OKRAJ BOL CHYBA (Matej 2026-08-26, 2. kolo: „vytvoril si
     dvojitý okraj na bokoch, chcel som všetko zachovať — hrúbku okraja okolo — a len urobiť
     výrez; teraz sú kraje moc široké a je vidno zdvojenie, aj napríklad na pravej strane").
     Príčina: riadok si nechal svoje pôvodné padding 13px/20px, takže doska stála 20 px od
     pravého lemu a 13 px od horného. Vedľa 6 px lemu to čítalo ako druhý, širší rám.
     Odteraz riadok NEMÁ výplň — doska vypĺňa celý padding-box od lemu k lemu (presne ako
     v bare) a jediné, čo ju odsúva, je identita vľavo. Výplň nesú deti. */
  /* ── VÝREZ ZRUŠENÝ — SÚMERNÝ D-BLOK (Matej 5. 10. 2026) ───────────────────────────────
     „skôr by som dal klasický dblok bez tej ľavej časti vyplnenej = klasicky súmerný dblok
     po celom obvode". Text o výreze vyššie ostáva ako história; platí toto: rám aj doska
     sú JEDEN goldFrameCSS() bez parametrov a .trp-status-plate je len obal (contents). */
  .trp-status-row{${goldFrameCSS()}backdrop-filter:none;-webkit-backdrop-filter:none;padding:12px 16px;gap:16px;}
  /* align-self:stretch — riadok centruje deti, ale doska musí siahať na plnú výšku lemu.
     Radius je vnútorný (NAV_R.plate = rám 14 mínus lem 6), takže rohy sú koncentrické s rámom. */
  .trp-status-plate{display:contents;}
  .trp-status-left{padding:0;}
  /* Stredný klaster sa centruje NAD DOSKOU, nie nad celým riadkom: doska je odteraz plocha,
     ktorú človek číta ako „lištu", a chipy patria do jej osi. Auto-margin (nie flex:1) —
     pravý blok si berie len svoju šírku a stred sa vycentruje do zvyšku. */
  .trp-status-plate .trp-status-center{flex:0 1 auto;margin:0 auto;}
  .trp-status-plate .trp-headright{flex:0 0 auto;margin-left:auto;}
  /* ⚠️ IDENTITA SA UŽ NESMIE ZMRŠTIŤ. V trojdielnom riadku mala flex:1 1 0 (rovnaký podiel
     voľného miesta ako pravý blok) — s výrezom je ale ĽAVÁ ČASŤ tá, ktorá určuje, kde doska
     začína, a doska si ako flex:1 1 auto zobrala priestor pilulke s levelom: číslo zmizlo
     POD dosku. Odteraz drží svoju šírku a voľné miesto berie doska. */
  .trp-status-left{flex:0 0 auto;}

  /* ── 2. HLAVIČKA — stavový riadok ─────────────────────────────────────────────────────
     Identita (rang + level), pilulky s km/výletmi, Triplist, PRIDAŤ a zvonček. */
  .trp-topbar .trp-level-name{color:${P_INK};}
  /* ⚠️ ŠTATISTIKA POD RANGOM SA NEZOBRAZUJE (Matej 2026-08-26: „zároveň je tam info o
     výletoch v chipe aj pod pútnikom… pod pútnikom to vymaž a zväčši slovo pútnik").
     To isté číslo stálo na obrazovke dvakrát vedľa seba. Skrýva sa CSS-om a nie vyhodením
     z renderu zámerne: renderIdentity() obsluhuje aj TMAVÚ MOBILNÚ hlavičku, kde chip
     s výletmi nie je a riadok je jediným miestom, kde tú informáciu človek uvidí. */
  .trp-topbar .trp-mstats2{display:none;}
  /* PC IDENTITA (Matej 5. 10. 2026): väčšia fotka a vedľa nej km | výlety | krajiny.
     Slovo PÚTNIK zaniká — rang nesie prstenec a číslo na ňom (lock 28. 8.). */
  .trp-topbar .trp-level{display:none;}
  .trp-topbar .trp-avwrap{width:${AV_D_HEAD}px;height:${AV_D_HEAD}px;}
  .trp-topbar .trp-mavatar{width:${photoAt(AV_D_HEAD)}px;height:${photoAt(AV_D_HEAD)}px;}
  .trp-topbar .trp-midentity{gap:16px;}
  .trp-topbar .trp-pcstats{display:flex;}
  .trp-topbar .trp-pcstats b{color:${P_INK};}
  .trp-topbar .trp-pcstats i{color:${P_DIM};}
  .trp-topbar .trp-pcsep{background:${P_BORDER};}
  /* Lem čísla na okraji avatara = farba dosky pod ním. Na tmavej mobilnej hlavičke drží
     východzia hodnota (#171009), tu ho prepisuje pieskovec, inak by číslo malo okolo seba
     čierny krúžok na svetlom. */
  .trp-topbar .trp-avwrap{--notch-rim:#D8B052;}
  /* Rang ostal v riadku sám, tak môže vážiť viac. */
  .trp-topbar .trp-level-name{font-size:16px;letter-spacing:0.14em;}
  .trp-topbar .trp-midentity:hover .trp-level-name{color:#000;}
  /* Avatar: zlatý krúžok na tmavom pozadí mal čierny halo ring, ktorý na papyruse vyzerá
     ako špina. Ostáva rám, halo sa mení na svetlý. */
  .trp-topbar .trp-mavatar{box-shadow:0 0 0 1px rgba(255,252,240,0.9);}
  /* Iniciála je LAPIS so zlatým písmom (5. 11. 2026, hárok oranzova-2026-11-05): oranžový kruh
     patrí tmavému podkladu; na pieskovej doske je krém na kréme, takže nie papyrusová. */
  .trp-topbar .trp-mavatar--initial{background:${LAPIS.grad};color:${LAPIS.ink};}
  /* Pilulka = úroveň 5 matrice (pilulkový variant poľa): plochá svetlá výplň, jeden rám. */
  /* ── LAPIS — HLAVNÁ AKCIA A OZNAČENÁ VOĽBA (pracovný návrh, 2026-08-26) ───────────────
     Pravidlo: ZLATO drží konštrukciu a polohu (rám, doska, nav, aktívny krok), LAPIS nesie
     to, čo urobí človek (hlavné CTA, označená voľba). Na papyruse bola zlatá naraz rámom,
     doskou aj tlačidlom — PRIDAŤ tak bolo najsvetlejším prvkom lišty a splývalo s ňou.
     ⚠️ NIE JE TO modrá z mapy (T.brandBlue). Značky na mape sú svetlý lem na bielom kruhu,
     lapis je vždy tmavá výplň v chrome — to je jediné, čo tie dve modré drží oddelene.
     ⚠️ Do brand manuálu sa to NEZAPISUJE, kým Matej redizajn neodklepne (jeho slová:
     „zatiaľ to nezapisuj ale používajme to pri redizajne"). Zdroj hodnôt: LAPIS v navGoldSkin.ts. */

  .trp-topbar .trp-addtrip-btn{background:${LAPIS.grad};color:${LAPIS.ink};border-color:${LAPIS.deep};box-shadow:${LAPIS_BTN_SHADOW};}
  .trp-topbar .trp-addtrip-btn:hover{background:${LAPIS.gradHover};filter:none;box-shadow:${LAPIS_BTN_SHADOW};}
  /* Ikonka plus je čierna kresba — na lapise ju treba prefarbiť na zlatú, inak z tlačidla
     zmizne. Hodnoty filtra mieria na LAPIS.ink (#EFD79A). */
  .trp-topbar .trp-addtrip-icon{filter:brightness(0) saturate(100%) invert(89%) sepia(23%) saturate(720%) hue-rotate(348deg) brightness(101%) contrast(92%);}

  /* ── CHIPY = POLOŽKA SPODNÉHO NAVU (Matej 2026-08-26) ─────────────────────────────────
     „mali vyzerať ako chipy v dolnom nave aj farbou aj tvarom a dizajnom" — teda presne to,
     čo v PackLayout.tsx dostáva AKTÍVNA položka: plná zlatá výplň, tmavý obrys, okrúhly tvar
     a vystúpený tieň. Nie hover-efekt, ale východiskový stav: tieto dva chipy nie sú
     prepínač, sú to trvalé odkazy, takže „vypnutý" stav nemajú.
     ⚠️ Hodnoty sa NEOPISUJÚ — berú sa z NAV_GOLD / NAV_PILL_SHADOW, aby sa lišta hore a lišta
     dole nerozišli pri prvej úprave predlohy. */
  .trp-topbar .trp-stat-pill{background:${NAV_GOLD.activeFill};border:1px solid ${NAV_GOLD.edge};border-radius:999px;box-shadow:${NAV_PILL_SHADOW};}
  .trp-topbar .trp-stat-pill img{filter:none;opacity:.8;}
  .trp-topbar .trp-stat-pill b{color:${NAV_GOLD.ink};}
  .trp-topbar .trp-stat-pill span{color:${NAV_GOLD.ink};}
  .trp-topbar button.trp-stat-pill:hover{filter:brightness(1.06);}
  .trp-topbar button.trp-stat-pill.on{background:${LAPIS.grad};border-color:${LAPIS.deep};}
  .trp-topbar button.trp-stat-pill.on b,.trp-topbar button.trp-stat-pill.on span{color:${LAPIS.ink};}
  .trp-topbar button.trp-stat-pill.on img{opacity:.9;filter:brightness(0) invert(1);}

  /* ── 3. HLAVIČKA — riadok hľadania a filtrov ──────────────────────────────────────────
     Tu ZÁMERNE nie je zlatý rám okolo každého poľa: päť rámovaných doštičiek vedľa seba by
     z hlavičky urobilo výkladnú skriňu. Polia sú úroveň 5 matrice (".pf-field--flat") —
     plochý papyrus, jeden rám, radius 8 — len s tieňom navyše, lebo stoja priamo nad mapou
     a bez neho by na svetlej mape splynuli. */
  .trp-topbar .trp-mapsearch,
  .trp-topbar .trp-tagdd-btn{background:${P_FIELD};border:1.5px solid ${P_BORDER};color:${P_INK};box-shadow:0 6px 18px rgba(70,45,10,0.22);backdrop-filter:none;-webkit-backdrop-filter:none;}
  .trp-topbar .trp-mapsearch img{filter:none;opacity:.55;}
  .trp-topbar .trp-mapsearch input{color:${P_INK};}
  .trp-topbar .trp-mapsearch input::placeholder{color:${P_DIM};opacity:.75;}
  .trp-topbar .trp-mapsearch:focus-within{border-color:${T.cardEdge};}
  .trp-topbar .trp-tagdd-btn.on{border-color:${T.cardEdge};color:#8A5F1E;background:#FFF6E2;}
  .trp-topbar .trp-tagdd-chevron{opacity:.55;}

  /* ── TAGY V ĽAVOM PANELI ─────────────────────────────────────────────────────────────
     Od 2026-08-26 stojí ten istý komponent v .trp-georow. Tlačidlo tam nie je doštička nad
     mapou, ale tretia rozbaľovačka v rade — preberá teda vzhľad svojich dvoch susedov
     (.trp-filter-select), nie hlavičky. */
  .trp-sidebar .trp-tagdd-btn{background:${P_FIELD};border:1px solid ${P_BORDER};color:${P_INK};backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:none;}
  .trp-sidebar .trp-tagdd-btn.on{border-color:${T.cardEdge};color:#8A5F1E;background:#FFF6E2;}
  .trp-sidebar .trp-tagdd-chevron{opacity:.55;}

  /* Nevyplnená časť labiek v hodnotení — na papyruse tmavá, nie biela (viď RatingPaws). */
  /* Packy na papyruse: presná brandová zlatá maskou (15. 9. 2026) — staré
     --rp-empty-filter/-opacity zanikli spolu s filtrom vo RatingPaws. */
  .trp-sidebar{--rp-fill:#A3782B;--rp-empty:#A3782B;--rp-empty-op:0.28;}

  /* Rozbaľovacie panely hlavičky (návrhy miest, výber tagov) — úroveň 4 matrice (PANEL). */
  .trp-topbar .trp-mapsug,
  .trp-topbar .trp-tagdd-panel{background:${T.panelGrad};border:1.5px solid ${T.cardEdge};box-shadow:${T.panelShadow};backdrop-filter:none;-webkit-backdrop-filter:none;}
  .trp-topbar .trp-mapsug-item{border-bottom:1px solid ${P_HAIR};}
  .trp-topbar .trp-mapsug-item:hover{background:${P_HOT};}
  .trp-topbar .trp-mapsug-none{color:${T.inkDim};}
  .trp-topbar .trp-mapsug-none:hover{background:transparent;}
  .trp-topbar .trp-mapsug-name{color:${P_INK};}
  .trp-topbar .trp-mapsug-sub{color:${P_DIM};}
  .trp-topbar .trp-tagdd-eyebrow{color:${T.cardEdge};}
  .trp-topbar .trp-tagdd-row{color:${P_INK};opacity:.8;}
  .trp-topbar .trp-tagdd-row.on{color:#8A5F1E;opacity:1;}
  .trp-topbar .trp-tagdd-row:hover{background:${P_HOT};}
  .trp-topbar .trp-tagdd-clear{border-top:1px solid ${P_HAIR};color:${P_DIM};}
  .trp-topbar .trp-tagdd-clear:hover{color:#8A5F1E;}

  /* ── VŠETKY ROZBAĽOVACIE PANELY SÚ BLEDÉ (Matej 2026-08-26) ──────────────────────────
     „dropdowny treba ustáliť — niektoré sú tmavé, niektoré bledé; všade musia byť bledé."
     Do teraz mal bledú verziu len ten, čo stál v .trp-topbar. Panel vrstiev mapy visí na
     .trp-ctlstack a panel tagov sa presťahoval do .trp-sidebar, takže ani jeden z nich
     zakotvený selektor netrafil a ostali tmavé vedľa bledých.
     ⚠️ SELEKTOR JE BEZ KOTVY NA RODIČA — zámerne. Kotva bola príčinou tohto rozchodu: každý
     presun prvku znamenal, že jeho vzhľad ticho vypadol. Celý blok už stojí v
     min-width:${PALE_PC_MIN}px, teda mobil sa ho netýka. */
  .trp-root .trp-tagdd-panel,
  .trp-root .trp-layersdd-panel{background:${T.panelGrad};border:1.5px solid ${T.cardEdge};box-shadow:${T.panelShadow};backdrop-filter:none;-webkit-backdrop-filter:none;}
  .trp-root .trp-tagdd-eyebrow{color:${T.cardEdge};}
  .trp-root .trp-tagdd-row{color:${P_INK};opacity:.8;}
  .trp-root .trp-tagdd-row.on{color:#8A5F1E;opacity:1;}
  .trp-root .trp-tagdd-row:hover{background:${P_HOT};}
  .trp-root .trp-tagdd-clear{border-top:1px solid ${P_HAIR};color:${P_DIM};}
  /* ⚠️ ODYSEA MÁ BIELY TROJUHOLNÍK (DIFF_MARK_CSS) — postavený pre TMAVÚ mapu, kde je biela
     najvyšší stupeň škály. Na papyruse z neho nezostane nič, takže by štvrtá položka filtra
     vyzerala ako jediná bez značky. Tmavý inkoust drží tú istú eskaláciu (zelená → žltá →
     červená → najtmavšia) a je to farba, ktorou na tejto ploche píše všetko ostatné. */
  .trp-root .trp-tagdd-panel .trp-diffmark--triangle.trp-diffmark--odyssey{border-bottom-color:${P_INK};}
  .trp-root .trp-layersdd-group + .trp-layersdd-group{border-top:1px solid ${P_HAIR};}
  .trp-root .trp-layersdd-row{color:${P_INK};}
  .trp-root .trp-layersdd-hint{color:${P_DIM};}

  /* ── 4. PANEL — pozdrav a prepínač kategórií ──────────────────────────────────────────
     Nadpis podľa locku bledých blokov: Cinzel 700 na "inkStrong". Zlatý nadpis na papyruse
     má kontrast ~1.9:1 — na tmavom paneli fungoval, tu je nečitateľný. */
  .trp-sidebar .trp-greet-hi{color:${P_DIM};}
  .trp-sidebar .trp-greet-sub{color:${P_INK};}
  .trp-sidebar .trp-greet-filter{background:${P_SOFT};border-color:${P_BORDER};}
  .trp-sidebar .trp-greet-filter img{filter:none;opacity:.7;}
  .trp-sidebar .trp-greet-filter:hover{border-color:${T.cardEdge};background:#FFFDF6;}
  .trp-sidebar .trp-greet-filter.on{background:${LAPIS.grad};border-color:${LAPIS.deep};box-shadow:${LAPIS_BTN_SHADOW};}
  .trp-sidebar .trp-greet-filter.on img{filter:brightness(0) invert(1);opacity:.9;}

  .trp-sidebar .trp-sortpop--desk{background:${T.panelGrad};border:1.5px solid ${T.cardEdge};box-shadow:${T.panelShadow};backdrop-filter:none;-webkit-backdrop-filter:none;}
  .trp-sidebar .trp-sortpop--desk button{color:${P_INK};border-bottom:1px solid ${P_HAIR};}
  .trp-sidebar .trp-sortpop--desk button.on{color:#8A5F1E;}
  .trp-sidebar .trp-sortpop--desk button:hover{background:${P_HOT};}

  .trp-sidebar .trp-catpill{background:${P_SOFT};border-color:${P_BORDER};color:${P_DIM};}
  /* ⚠️ HOVER NIE JE BIELY (Matej 2026-08-26: „pri prejdení myšou na CTA výlety sa mi nepáči
     biely hover"). Biela na papyruse pôsobí ako výpadok farby, nie ako reakcia — pilulka
     vyzerala vypnutá, nie zvýraznená. Teplý zlatý nádych ide tým istým smerom ako zvolený
     stav, len slabšie: hover naznačuje, kliknutie potvrdí. */
  .trp-sidebar .trp-catpill:not(.soon):hover{border-color:${T.cardEdge};color:${P_INK};background:${P_HOT};}
  /* Zvolená kategória = MOJA VOĽBA ⇒ lapis (pravidlo pri PRIDAŤ vyššie). Zlatá dlaždica na
     zlatej doske v zlatom ráme bola tretia zlatá vrstva na sebe — z troch pilulek sa nedalo
     na prvý pohľad povedať, ktorá je zapnutá. */
  .trp-sidebar .trp-catpill.on{background:${LAPIS.grad};border-color:${LAPIS.deep};color:${LAPIS.ink};box-shadow:${LAPIS_BTN_SHADOW};}
  .trp-sidebar .trp-catpill.soon{border-color:${P_HAIR};color:${P_FAINT};opacity:1;}

  /* ⚠️ MENŠIE PÍSMO (Matej 2026-08-26: „tie 3 dropdowny… moc veľké písmo ktoré sa nevojde").
     16 px bola na natívnom selecte zámerná hodnota PRE MOBIL — pod ňou iOS pri ťuknutí
     stránku priblíži. Bledý blok začína na 1024 px, teda tu žiadny takýto telefón nie je.
     (Rozbaľovačky sú od 26. 8. tlačidlá, kde to riziko nehrozí ani na mobile — hodnota tu
     ostáva preto, že rad má byť drobnejší než hlavička, nie kvôli priblíženiu.) */
  .trp-sidebar .trp-pickdd-wrap .trp-tagdd-btn{font-size:14px;}
  /* ⚠️ PANEL SA V ĽAVOM PANELI OTVÁRA DOPRAVA (Matej 2026-08-26: „dropdown región je zle mimo
     výrezu"). Základné pravidlo má right:0, čo je správne pre filtre v pravej časti hlavičky,
     ale prvá rozbaľovačka v rade rastie od svojho pravého okraja doľava — a keďže je panel
     širší než tretina stĺpca, vytiekol von z panela na mapu. */
  .trp-sidebar .trp-georow .trp-pickdd-wrap .trp-tagdd-panel{left:0;right:auto;}

  /* ── PC RIADKY POD HLAVIČKOU = MOBILNÝ RECEPT (Matej 5. 10. 2026, hárok DNES vs NÁVRH: „ok") ──
     Prepínač TRIPS · EVENTS · sniffer je ten istý prvok ako .trp-mheader-cats a .akv-planes:
     obal 35 (4+4 + 1+1 + pilulka 25), Space Grotesk 10 (brand.md: čipy), výber = tint, nie
     plná lapisová plocha (tú má len jediné CTA). Hľadanie 42 a rozbaľovače 36 ako pole
     a Filtre na mobile. Dovtedy Cinzel 122×44 r8, hľadanie a rozbaľovače 50 r12, región 39 r8.
     Výšky sú dané rovnicou mobilu, preto height — odsadenia ostávajú zo stupnice. */
  .trp-sidebar .trp-cat-pills{gap:4px;padding:4px;border-radius:999px;background:${P_SOFT};border:1px solid ${P_BORDER};}
  .trp-sidebar .trp-catpill{display:inline-flex;align-items:center;justify-content:center;padding:4px 12px;border-radius:999px;border:1px solid transparent;background:transparent;box-shadow:none;
    font-family:${FONT_UI};font-weight:500;font-size:10px;line-height:15px;letter-spacing:0.02em;color:${P_DIM};}
  .trp-sidebar .trp-catpill.on{${pickTintCSS(LAPIS.edge, PICK_INK.lapis, 0.16)}font-weight:600;}
  .trp-topbar .trp-mapsearch{box-sizing:border-box;height:42px;gap:8px;padding:0 12px;border-radius:999px;border-width:1px;}
  .trp-topbar .trp-mapsearch input{padding:8px 0;}
  .trp-topbar .trp-tagdd-btn,.trp-sidebar .trp-tagdd-btn,.trp-sidebar .trp-pickdd-wrap .trp-tagdd-btn{box-sizing:border-box;height:36px;padding:8px 12px;border-radius:999px;border-width:1px;font-size:12px;font-weight:500;}
  .trp-topsearchrow{align-items:center;}

  .trp-sidebar .trp-chip-sm{border-color:${P_BORDER};color:${P_DIM};}
  .trp-sidebar .trp-chip-sm:hover{border-color:${T.cardEdge};color:${P_INK};}
  .trp-sidebar .trp-chip-sm.on{background:${T.cardEdge};border-color:${T.cardEdge};color:#FBF5E6;}

  /* ── 5. PANEL — zoznam výletov ────────────────────────────────────────────────────────
     Karta = úroveň 1 matrice ("PACK_BOX.card"). Na doske panela je karta SVETLEJŠIA než
     podklad, takže vystúpi bez toho, aby musela kričať rámom. */
  .trp-sidebar .trp-cards-sep{color:${P_DIM};}
  .trp-sidebar .trp-listempty p{color:${P_DIM};}
  .trp-sidebar .trp-cards-sep::before,
  .trp-sidebar .trp-cards-sep::after{background:${P_HAIR};}
  .trp-sidebar .trp-cards-sep b{color:${P_FAINT};}
  /* ⚠️ TIEŇ NIE JE T.cardShadow (Matej 2026-08-26: „pri zozname výletov je okolo tmavý tieň
     po stranách… vidno hranice a rezy overlayu"). Matricový tieň karty je 0 14px 44px
     rgba(0,0,0,0.55) PLUS 0 0 0 4px zlatý halo ring — postavený pre kartu na ČIERNEJ
     stránke. Na papyruse je z neho čierny mrak a ring sa navyše reže o okraj skrolovacieho
     stĺpca, takže vzniká presne tá viditeľná hrana. Karta v zozname je úroveň 3 matrice
     (RIADOK), nie samostatná karta — dostáva teplý tieň bez ringu. */
  .trp-sidebar .trp-bigcard{background:${T.cardGrad};border:1.5px solid ${T.cardEdge};border-radius:16px;box-shadow:0 2px 8px rgba(122,90,42,0.16),inset 0 1px 0 rgba(255,255,255,0.45);}
  /* Označená/hovorená karta: rám sa nemení (už je zlatý) — pridáva sa halo a nadvihnutie,
     inak by hover na papyruse nebolo vidno vôbec. */
  .trp-sidebar .trp-bigcard:hover,
  .trp-sidebar .trp-bigcard.hot{background:${T.cardGrad};border-color:#8A5F1E;box-shadow:0 0 0 3px rgba(201,154,63,0.28),${T.cardShadow};transform:translateY(-1px);}
  .trp-sidebar .trp-bigcard-loc{color:${P_DIM};}
  .trp-sidebar .trp-cbadge{border-color:${P_BORDER};color:${P_DIM};}
  .trp-sidebar .trp-cbadge--via{border-color:#2F6A40;color:#245633;background:rgba(61,122,78,0.14);}
  .trp-sidebar .trp-bigcard-name{color:${P_INK};}
  .trp-sidebar .trp-bigcard-author{color:${P_DIM};}
  /* Počet hlasov v zátvorke — na tmavom je to onDarkDim, teda svetlý inkoust, a na papyruse
     by z neho ostal takmer neviditeľný škvrn. Zlatá by zas z poznámky spravila druhé číslo. */
  .trp-sidebar .comm-bigrating i{color:${P_DIM};}
  /* Zlaté číslo (#C99A3F) uniesol 20 px rating v pravom stĺpci; podpisový riadok ho má 12 px
     a na piesku z neho ostane svetlý fliačik. Tmavšia zlatá je tá istá farba, len čitateľná —
     nie nový inkoust (rovnaká hodnota nesie zvýraznený stav v celom bledom skine). */
  .trp-sidebar .comm-bigrating.mini b{color:#8A5F1E;}
  .trp-sidebar .trp-bigcard-meta2-row{color:${P_DIM};}
  .trp-sidebar .trp-bigcard-star{color:#8A5F1E;}
  .trp-sidebar button.trp-authorbtn{text-decoration-color:rgba(179,130,45,0.6);}
  /* Krúžky avatarov mali rám vo farbe tmavej stránky — na papyruse musí byť svetlý, inak
     okolo malej fotky vznikne čierny prstenec. */
  .trp-sidebar .trp-avatarcircle,
  .trp-topbar .trp-avatarcircle{border-color:#FBF5E6;}

  /* ── 6. PANEL — vnorený detail výletu ─────────────────────────────────────────────────*/
  .trp-sidebar .trp-panelnav-btn{${backCircleCSS('pale')}}
  .trp-sidebar .trp-panelnav-btn:hover{${backHoverCSS('pale')}}
  .trp-sidebar .trp-inldet-loc{color:${P_DIM};}
  .trp-sidebar .trp-inldet-name{color:${P_INK};}
  .trp-sidebar .trp-inldet-author{color:${P_DIM};}
  .trp-sidebar .trp-inldet-meta2-row{color:${P_DIM};}
  .trp-sidebar .trp-inldet-rating b{color:#8A5F1E;}
  /* ⚠️ CHIPY ZOSTÁVAJÚ ZLATÉ AJ V PAPYRUSOVOM PANELI (Matej 1. 9. 2026: „ked si dal do
     blogu zlaté chipy daj ich aj na detail tripu nech to ladí"). Toto pravidlo má dve
     triedy, teda VYŠŠIU špecificitu než základné ".trp-inldet-tag" o 780 riadkov vyššie —
     prepísanie chipu tam sa sem nikdy nedostalo a panel ostal bledý, hoci článok už bol
     zlatý. Kto mení vzhľad chipu, mení ho TU aj tam; hodnoty musia sedieť s ".pta-tag"
     v PackTripArticle.tsx do písmena, je to tá istá vec na dvoch povrchoch. */
  .trp-sidebar .trp-inldet-tag{background:linear-gradient(140deg,#D9AE55,#B98F33);border-color:#8C6014;color:#3d2405;
    box-shadow:0 2px 5px -1px rgba(110,71,16,0.35), inset 0 1px 0 rgba(255,255,255,0.38);}
  .trp-sidebar .trp-inldet-desc{color:${P_DIM};}
  .trp-sidebar .trp-inldet-section h4{color:${P_INK};}
  .trp-sidebar .trp-inldet-empty{color:${P_FAINT};}
  .trp-sidebar .trp-inldet-actions{border-top:1px solid ${P_HAIR};}
  .trp-sidebar .trp-inldet-btn--ghost{background:${P_SOFT};color:${P_INK};border-color:${P_BORDER};}
  .trp-sidebar .trp-inldet-btn--ghost.on{background:${P_HOT};color:#8A5F1E;border-color:${T.cardEdge};}

  /* Výškový profil je zdieľaný komponent (ElevationProfile v tripShared.tsx) a kreslí sa
     aj na TMAVEJ stránke článku, takže sa nedá prefarbiť pri zdroji. Popisky aj základňa
     tam ale sedia ako atribúty (fill/stroke), a tie CSS prebije bez !important — stačí
     zakotviť do panela. Bez toho visí nad grafom svetlé „759 m" na piesku. */
  .trp-sidebar .trp-inldet svg text{fill:${P_DIM};}
  .trp-sidebar .trp-inldet svg line{stroke:${P_HAIR};}


  /* ── 8b. PRAVÝ OVLÁDACÍ STĹPEC — VRSTVY / ZOOM / POLOHA ──────────────────────────────
     Matej 2026-08-26: „zmeň aj chipy na pravej strane sú stále čierne."
     ⚠️ RUŠÍ TO JEHO VLASTNÉ ZADANIE Z 3. 8. („bočné tlačítka na mape +- center a vrstvy…
     chcelo by to dať asi tmavé ako aj všetko ostatné"). Vtedy bol dôvod platný: papyrusový
     stack bol na TMAVEJ appke jediný svetlý prvok, teda optické ťažisko obrazovky. Dnes je
     chrome bledý, takže tmavé tlačidlá sú tá istá chyba naopak. Mobil ostáva tmavý — a preto
     ostáva tmavý aj tento stack tam. Rozbaľovací panel vrstiev sa NEMENÍ: je to plávajúci
     panel nad mapou, ktorý si tmavé sklo drží spolu s ostatnými panelmi mapy. */
  .trp-stylebtn,.trp-locatebtn,.trp-zoomgroup{background:${T.panelGrad};border:1.5px solid ${P_BORDER};box-shadow:0 4px 12px rgba(70,45,10,0.28);backdrop-filter:none;-webkit-backdrop-filter:none;}
  .trp-stylebtn:hover,.trp-stylebtn.on,.trp-locatebtn:hover{border-color:${T.cardEdge};}
  /* Ikony sú čierne kresby prevrátené na biele — v bledom stacku sa invert ruší a nahrádza
     tmavým tintom (rovnaká hodnota ako BrandIcon tint dark). */
  .trp-stylebtn img,.trp-locatebtn img{filter:brightness(0) saturate(100%) invert(20%) sepia(30%) saturate(800%) hue-rotate(2deg) brightness(75%) contrast(90%);opacity:.9;}
  .trp-zoomgroup button{color:${P_INK};}
  .trp-zoomgroup button:first-child{border-bottom:1px solid ${P_HAIR};}
  .trp-zoomgroup button:hover{background:${P_HOT};}


  /* ── 8. LIŠTA POSÚVANIA ───────────────────────────────────────────────────────────────
     Bez tohto ostane WebKit šedý pruh na papyruse — jediné miesto, kde by bola vidno
     prehliadačová sivá.
     ⚠️ Dvojička pre .trp-addhost stojí v PALE_ADD_CSS — tok pridávania je bledý na KAŽDEJ
     šírke, ľavý panel len na PC, takže to nesmú byť dva selektory v jednom pravidle. */
  .trp-sidebar .trp-cards-scroll::-webkit-scrollbar{width:8px;}
  .trp-sidebar .trp-cards-scroll::-webkit-scrollbar-thumb{background:rgba(179,130,45,0.42);border-radius:999px;}
  .trp-sidebar .trp-cards-scroll::-webkit-scrollbar-track{background:transparent;}
`)}
`;

/* ═══════════════════════════════════════════════════════════════════════════════════════
   BLEDÝ SKIN — MOBILNÁ VETVA (Matej 2026-08-28)

   „my to potrebujeme zmeniť na bledé nie dark tému čiže ideme vyladiť dizajn ktorý už PC má…
    na mobile nemusíme dávať ten rámikový nav ako má PC lebo by zaberal priestor namiesto toho
    to dajme bez rámika resp dajme ibe spodný okraj nie krajné"

   ⚠️ HLAVIČKA JE DOSKA BEZ RÁMU, NIE ZMENŠENÝ BLOK. Na PC je nav plávajúci blok so zlatým
   lemom dokola (goldFrameCSS); tu by ten lem zjedol šírku aj výšku na obrazovke, kde je
   oboje vzácne. Preto sa berie SAMOTNÁ DOSKA (goldPlateCSS) cez celú šírku, bez zaoblenia,
   a z rámu ostáva len SPODNÁ hrana — pás v hrúbke lemu (NAV_R.rim) s tou istou spodnou
   časťou gradientu, akú by mal rám na svojom dolnom okraji. Materiál je zhodný s PC, mizne
   len tvar.
   ⚠️ mask-image (rozplynutie do mapy) sa RUŠÍ — malo zmysel nad tmavým sklom, ale pod
   pevnou hranou by z nej spravilo vyblednutý pruh.
   ═══════════════════════════════════════════════════════════════════════════════════════ */
/* ── APP_NEW (9. 11. 2026): vibe stats — papyrus bez prechodov, koľajnica, karty, okná z továrne ──────────
   Pridané ZA PALE_* a len pod APP_NEW (blok sa nevykreslí, keď je flag vypnutý). Stupnice z packTheme. */
const APP_NEW_CSS = `
.trp-root img.trp-sysico{width:22px!important;height:22px!important;object-fit:contain;filter:none!important;opacity:1!important;}
/* Moja poloha = avatar (MyLocIcon, 21. 11. 2026): fotka sa nefarbí na bielo ako kresby v tlačidlách */
.trp-root .trp-locatebtn .pk-medallion img{width:100%!important;height:100%!important;filter:none!important;opacity:1!important;}
.trp-root .trp-locatebtn.loading .pk-medallion{opacity:.5;}
.trp-root .trp-mfilterbtn img.trp-sysico{width:20px!important;height:20px!important;}
.trp-root .trp-zoomgroup button img.trp-sysico{width:22px!important;height:22px!important;}
.trp-avs{display:flex;align-items:flex-end;flex:none;}
.trp-av{width:48px;height:48px;flex:none;border-radius:${PACK_R.pill}px;object-fit:cover;border:2px solid ${T.cardEdge};box-shadow:0 0 0 2px ${T.card},0 0 0 3px ${T.inkStrong};}
.trp-avs .trp-avd{width:36px;height:36px;margin-left:-${PACK_SPACE.md}px;}
/* ponuka v hlavičke (návrhy hľadania, vysvetlivka) = nositeľ ide na MAP_Z.host, nad Zoznam, ktorý má z 900 */
.trp-mheader:has(.trp-mapsug),.trp-mheader:has(.trp-eventshint){z-index:${MAP_Z.host};}
.trp-me-wrap{background:none;border:0;pointer-events:none;}
.trp-me{position:relative;display:block;width:32px;height:32px;}
.trp-me--av{width:var(--me,36px);height:var(--me,36px);}
.trp-me--av i{inset:-25%;}
.trp-me-ring{position:absolute;inset:0;box-sizing:border-box;border-radius:${PACK_R.pill}px;padding:calc(var(--me,36px) * .09);background:linear-gradient(180deg,color-mix(in srgb,#EFD79A 72%,white),var(--p3d-gold));border:2.5px solid var(--p3d-ink);box-shadow:var(--p3d-lift),${PACK_SHADOW.panel};}
.trp-me-ring img{display:block;width:100%;height:100%;box-sizing:border-box;border-radius:${PACK_R.pill}px;object-fit:cover;border:2px solid var(--p3d-ink);}
.trp-me-dog{position:absolute;right:-10%;bottom:-8%;width:42%;height:42%;box-sizing:border-box;border-radius:${PACK_R.pill}px;object-fit:cover;border:2px solid var(--p3d-ink);outline:2px solid var(--p3d-gold);box-shadow:${PACK_SHADOW.card};}
.trp-me i{position:absolute;inset:0;border-radius:50%;background:rgba(10,26,74,.28);animation:trp-me-pulse 2.2s ease-out infinite;}
.trp-me b{position:absolute;left:8px;top:8px;width:16px;height:16px;box-sizing:border-box;border-radius:50%;background:${LAPIS.grad};border:3px solid ${T.card};outline:2px solid ${T.cardEdge};filter:drop-shadow(0 2px 3px rgba(0,0,0,.45));}
@keyframes trp-me-pulse{0%{transform:scale(.5);opacity:.9;}100%{transform:scale(1.25);opacity:0;}}
@media (prefers-reduced-motion:reduce){.trp-me i{animation:none;}}
.trp-av--initial{display:grid;place-items:center;background:${LAPIS.grad};color:${LAPIS.ink};font-family:${FONT_UI};font-weight:600;font-size:${PACK_TEXT.lead}px;}
.trp-midentity--app{gap:${PACK_SPACE.sm}px;cursor:pointer;}
.trp-midentity--app .rk{--s:22px;margin-right:-${PACK_SPACE.xs}px;}
.trp-midentity--app .trp-mstats2 i{letter-spacing:.02em;}
.trp-midentity--app .trp-mstats2 span{gap:${PACK_SPACE.xs}px;}
.trp-midentity--app .trp-mstats2 b{font-size:${PACK_TEXT.body}px;}
.trp-midentity--app .trp-av{width:40px;height:40px;}
.trp-midentity--app .trp-avs .trp-avd{width:28px;height:28px;}
@media (max-width:400px){.trp-midentity--app{gap:${PACK_SPACE.xs}px;}.trp-mheader-status .trp-headright{gap:0;}}
.trp-topbar .trp-midentity--app .trp-level{display:none;}
.trp-mheader{background:${T.card};}
.trp-mheader::after{background:${T.cardEdge};box-shadow:none;}
.trp-mheader-cats{background:rgba(255,255,255,.58);border:1.5px solid ${T.cardEdge};}
.trp-mheader-cats button{font-family:${FONT_UI};font-weight:500;font-size:${PACK_TEXT.micro}px;letter-spacing:.22em;}
.trp-mheader-cats button.on{background:${LAPIS.grad};border-color:${LAPIS.deep};color:${LAPIS.ink};box-shadow:${LAPIS_BTN_SHADOW};}
`;

const APP_P3D_CSS = `
/* ── PAPYRUS 3D (9. 11. 2026, hárok plany/nakresy/map-herne-2026-11-09, skupina A) ──────────────────
   Šat je vrstva html.papyrus3d, štruktúra ostáva. Farby a tiene idú cez --p3d-* z lib/papyrus3d.ts;
   --m-* sú len pomocné miešania (priesvitná biela a čierna do hrán tlačidla). */
.trp-root{--m-edge:#EFD79A;--m-lapis-p:color-mix(in srgb,#0A1A4A 60%,black);--m-green-p:color-mix(in srgb,#3D7A4E 62%,black);--m-hi:color-mix(in srgb,white 55%,transparent);--m-lo:color-mix(in srgb,black 15%,transparent);--m-soft:color-mix(in srgb,var(--p3d-ink) 55%,transparent);
  --m-pera:inset 0 2px 0 var(--m-hi),inset 0 -4px 0 var(--m-lo),0 6px 0 var(--b3-p,var(--p3d-gold-solid)),0 11px 14px var(--p3d-sh);}
/* ovládače mapy: vrstvy, plus a mínus, poloha = 3D paper */
/* ⚠️ 9. 11. 2026, Matej (pripomienka 20): ovládače mapy sú o 20 % menšie VŠADE (bolo 56, teraz 45 = 44,8). Škálujú sa rozmer, rám,
   polomer, pera aj kresba (32 → 26), medzera 16 → 12. Zvislé tlačidlo zoomu má vizuál 41 px, preto mu priehľadný presah ::after
   doplní dotykovú plochu na 44: horné rastie nahor, dolné nadol (v strede by si kradli klik). */
html.papyrus3d .trp-ctlstack{right:12px;gap:12px;--m-pera-s:inset 0 2px 0 var(--m-hi),inset 0 -3px 0 var(--m-lo),0 5px 0 var(--b3-p,var(--p3d-gold-solid)),0 9px 11px var(--p3d-sh);}
html.papyrus3d .trp-root .trp-stylebtn.pk-b3,html.papyrus3d .trp-root .trp-locatebtn.pk-b3{width:45px;height:45px;padding:0;border:2px solid var(--b3-l);border-radius:12px;background:linear-gradient(180deg,var(--b3-a),var(--b3-b));box-shadow:var(--m-pera-s);}
html.papyrus3d .trp-root .trp-stylebtn::after,html.papyrus3d .trp-root .trp-locatebtn::after{inset:0;}
html.papyrus3d .trp-root .trp-zoomgroup{width:45px;display:flex;flex-direction:column;padding:0;overflow:visible;border:2px solid var(--p3d-ink);border-radius:12px;background:linear-gradient(180deg,#fff,var(--p3d-paper));box-shadow:var(--m-pera-s);}
html.papyrus3d .trp-root .trp-zoomgroup button{position:relative;width:100%;height:41px;display:grid;place-items:center;padding:0;background:none;border:0;}
html.papyrus3d .trp-root .trp-zoomgroup button::after{content:'';position:absolute;left:0;right:0;top:0;bottom:0;}
html.papyrus3d .trp-root .trp-zoomgroup button:first-child::after{top:-3px;}
html.papyrus3d .trp-root .trp-zoomgroup button:last-child::after{bottom:-3px;}
html.papyrus3d .trp-root .trp-zoomgroup button+button,html.papyrus3d .trp-root .trp-zoomgroup button:first-child{border-bottom:0;}
html.papyrus3d .trp-root .trp-zoomgroup button+button{border-top:2px solid var(--m-soft);}
html.papyrus3d .trp-root .trp-ctlstack img.trp-sysico,html.papyrus3d .trp-root .trp-zoomgroup button img.trp-sysico{width:26px!important;height:26px!important;}
/* ikonka fajky v tlačidle „Prešli sme" mala veľkosť len v mobilnom zozname — na PC sa v kartách bočného panela vykreslila v plnej veľkosti obrázka */
html.papyrus3d .trp-bigcard-photobtn,html.papyrus3d .trp-bigcard-photobtn:hover{${backCircleCSS('pale')}width:26px;height:26px;}
html.papyrus3d .trp-walkico{width:26px;height:26px;flex:none;margin-right:4px;}
html.papyrus3d .trp-bigcard-photoactbtn--walked.on.trp-walkbadge,html.papyrus3d .trp-mlist .trp-bigcard-photoactbtn--walked.on.trp-walkbadge{height:auto;padding:0;border:0;border-radius:999px;background:none;box-shadow:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.45));} /* L1: prejdené = medailón v rohu fotky, nie 3D tlačidlo (Matej 11. 11.); ťuk stále ponúkne zrušiť */
html.papyrus3d .trp-bigcard-photoactbtn.pk-b3{height:44px;padding:0 16px;border:2.5px solid var(--b3-l);border-radius:12px;background:linear-gradient(180deg,var(--b3-a),var(--b3-b));color:var(--b3-i);font:400 16px/1 'LT Museum',serif;letter-spacing:0;gap:8px;} /* písmo: cta */
html.papyrus3d .trp-tlbtn{--b3-r:12px;position:absolute;right:10px;bottom:10px;z-index:3;width:44px;height:44px;padding:0;}
html.papyrus3d .trp-bigcard-photo:has(> .trp-tlbtn) .trp-bigcard-photometa{right:64px;}
/* tripflow, kroky 1–2: hlavička mapy je skrytá (výška 0), hore stojí AINUBIS (fixný, z 1202) — ovládače začnú POD ním */
${mobCSS(`(max-width:${PALE_PC_MIN - 1}px)`, `
  html.papyrus3d body:has(.ang-wrap) .trp-ctlstack{top:var(--ang-wrap-b,159px);}
`)}
html.papyrus3d .trp-root .trp-layersdd-panel{width:236px;padding:12px 16px;border:2.5px solid var(--p3d-ink);border-radius:16px;background:var(--p3d-card);box-shadow:0 6px 0 var(--p3d-gold-solid),0 12px 16px var(--p3d-sh);}
html.papyrus3d .trp-root .trp-layersdd-panel .trp-tagdd-eyebrow{font:500 12px 'Space Grotesk',sans-serif;letter-spacing:.22em;color:var(--p3d-gold-ink);}
html.papyrus3d .trp-root .trp-layersdd-row{gap:12px;padding:4px 0;font:500 16px 'Space Grotesk',sans-serif;color:var(--p3d-ink);}
html.papyrus3d .trp-root .trp-layersdd-hint{font-size:12px;color:var(--m-soft);}
html.papyrus3d .trp-root .trp-layersdd-row input{appearance:none;-webkit-appearance:none;width:24px;height:24px;flex:none;margin:0;border:2.5px solid var(--p3d-ink);border-radius:8px;background:var(--p3d-paper-hi);box-shadow:var(--p3d-inset);}
html.papyrus3d .trp-root .trp-layersdd-row input[type=radio]{border-radius:50%;}
html.papyrus3d .trp-root .trp-layersdd-row input:checked{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M5 12.5l4.5 4.5L19 7.5' fill='none' stroke='%23fff' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/16px no-repeat,linear-gradient(180deg,#16307A,#0A1A4A);}
html.papyrus3d .trp-root .trp-layersdd-row input[type=radio]:checked{background:radial-gradient(circle,#0A1A4A 0 4px,var(--p3d-paper-hi) 5px);}
html.papyrus3d .trp-root .trp-layersdd-group+.trp-layersdd-group{border-top:0;}
${mobCSS(`(max-width:${PALE_PC_MIN - 1}px)`, `
  /* hlavička VON (A1): papyrus, zlatá lišta pod ňou, tmavá línia a tieň */
  html.papyrus3d .trp-mheader{background:var(--p3d-card);border:0;border-bottom:6px solid var(--p3d-gold);border-radius:0;box-shadow:0 3px 0 var(--p3d-ink),0 8px 12px var(--p3d-sh);padding:calc(env(safe-area-inset-top,0px) + 8px) 16px 10px;gap:8px;flex-direction:row;flex-wrap:wrap;align-items:stretch;mask-image:none;-webkit-mask-image:none;}
  html.papyrus3d .trp-mheader::after{display:none;}
  /* veľký kruh človeka, vpravo dole pes, vpravo hore planéta levelu s číslom (bez riadkov km a výletov) */
  /* 9. 11. 2026 (Matej): riadok má výšku radu feedu (PACK_TOPROW: vrch 8, výška 40), aby kapsula SOS + správy + upozornenia stála 1:1 ako na feede */
  html.papyrus3d .trp-mheader-status{top:0;height:40px;margin-bottom:0;flex:0 0 100%;}
  html.papyrus3d .trp-mheader-status .trp-midentity{position:relative;flex:0 0 72px;width:72px;height:40px;display:block;padding:0;}
  html.papyrus3d .trp-mheader-status .trp-midentity-txt{display:none;}
  html.papyrus3d .trp-mheader-status .trp-avs{position:absolute;inset:0;display:block;}
  html.papyrus3d .trp-mheader-status .trp-av{position:absolute;left:0;top:0;width:40px;height:40px;margin:0;border:2px solid var(--p3d-gold);box-shadow:0 0 0 1px var(--p3d-ink),0 2px 0 1px var(--p3d-ink);font-size:16px;}
  html.papyrus3d .trp-catpill{overflow-wrap:anywhere;hyphens:auto;line-height:1.15;}
  /* pes: spodok takmer v rovine so spodkom fotky človeka (40). Planétka levelu je NAVRCHU (z 6 nad psom z 5) — Matej 3. 12. 2026: „ikonka levelu je vzadu a nie je vidno, daj ju dopredu“ */
  html.papyrus3d .trp-mheader-status .trp-avs .trp-avd{left:32px;top:15px;width:26px;height:26px;border-width:1.5px;z-index:5;}
  html.papyrus3d .trp-mheader-status .trp-avs .trp-avd~.trp-avd{display:none;}
  html.papyrus3d .trp-mheader-status .trp-midentity--app .rk{--s:28px;position:absolute;left:26px;top:-8px;z-index:6;margin:0;display:block;width:40px;height:32px;}
  html.papyrus3d .trp-mheader-status .rk .ic{position:absolute;inset:0;width:auto;height:auto;}
  html.papyrus3d .trp-mheader-status .rk .cp{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);margin:0;width:auto;height:auto;min-width:0;padding:0;border:0;border-radius:0;background:none;box-shadow:none;overflow:visible;z-index:3;}
  html.papyrus3d .trp-mheader-status .rk .fl{display:none;}
  html.papyrus3d .trp-mheader-status .rk .nb{position:static;font:600 12px/1 'Space Grotesk',sans-serif;color:#fff;text-shadow:0 1px 2px var(--p3d-ink),0 2px 5px var(--p3d-ink);}
  html.papyrus3d .trp-mheader-status .trp-headright{gap:0;}
  /* hľadanie a Filtre */
  html.papyrus3d .trp-mheader-row2{gap:8px;order:3;flex:0 0 auto;}
  html.papyrus3d .trp-mheader .trp-mapsearch input{text-overflow:ellipsis;}
  html.papyrus3d .trp-mheader .trp-mapsearch{flex:1 1 auto;height:48px;padding:0 16px;gap:8px;border:2.5px solid var(--p3d-ink);border-radius:16px;background:var(--p3d-paper-hi);box-shadow:var(--p3d-inset);}
  html.papyrus3d .trp-mheader .trp-mapsearch input{padding:0;font:500 16px 'Space Grotesk',sans-serif;color:var(--p3d-ink);}
  html.papyrus3d .trp-mheader .trp-mapsearch input::placeholder{color:var(--m-soft);}
  html.papyrus3d .trp-mheader .trp-mapsearch img.trp-sysico{width:24px!important;height:24px!important;opacity:1;}
  html.papyrus3d .trp-mheader .trp-mfilterbtn.pk-b3{position:relative;width:48px;height:48px;padding:0;gap:0;justify-content:center;border:2.5px solid var(--b3-l);border-radius:16px;background:linear-gradient(180deg,var(--b3-a),var(--b3-b));color:var(--b3-i);box-shadow:var(--m-pera);font:400 20px/1 'LT Museum',serif;text-transform:none;letter-spacing:0;}
  html.papyrus3d .trp-mheader .trp-mfilterbtn img.trp-sysico{width:24px!important;height:24px!important;}
  /* prepínač Výlety / Podujatia: vybraná voľba je lapis 3D s ikonkou */
  html.papyrus3d .trp-mheader-cats.pk-p3d-sw{order:2;flex:1 1 0;min-width:0;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;padding:4px;border:2.5px solid var(--p3d-ink);border-radius:16px;background:color-mix(in srgb,var(--p3d-gold) 34%,var(--p3d-paper));box-shadow:inset 0 4px 5px color-mix(in srgb,var(--p3d-ink) 30%,transparent);}
  html.papyrus3d .trp-mheader-cats.pk-p3d-sw>button{height:36px;min-width:0;padding:0;gap:4px;border:2.5px solid transparent;border-radius:12px;background:none;box-shadow:none;font:400 16px/1 'LT Museum',serif;font-size:16px!important;letter-spacing:0;text-transform:none;color:var(--p3d-ink);}
  html.papyrus3d .trp-mheader-cats.pk-p3d-sw>button.on{border-color:var(--b3-l);background:linear-gradient(180deg,var(--b3-a),var(--b3-b));color:var(--b3-i);box-shadow:inset 0 2px 0 var(--m-hi),0 4px 0 var(--b3-p),0 7px 9px var(--p3d-sh);}
  html.papyrus3d .trp-mheader-cats.pk-p3d-sw>button img.trp-sysico{width:24px!important;height:24px!important;}
  /* Matej 10. 11. 2026: nižšia hlavička. Filter bez názvu stojí vedľa prepínača, počet nesie odznak, lupa otvorí pole namiesto prepínača. */
  html.papyrus3d .trp-mheader.is-search .trp-mheader-cats{display:none;}
  html.papyrus3d .trp-mlist{padding-top:calc(var(--trp-mheader-h,159px) + 12px);}
  html.papyrus3d .trp-mheader.is-search .trp-mheader-row2{order:2;flex:1 1 100%;min-width:0;}
  /* HLAVIČKA A (Matej 13. 12. 2026: *„dajme A… po kliku na výber sa ten drop dá nad všetko a nebude vidno tie 4 možnosti“*), len DEV:
     rovina = lapisová pilulka ▾ vedľa avatara; prepínač 2×2 je ZÁVOJ pod hlavičkou, kým je otvorený, lišty na mape zmiznú.
     Lupa a filter sú na mape v ľavej lište, v zozname prvý riadok (pole + filter). Zoom zmizol (prsty). */
  html.papyrus3d .trp-root.von-a .trp-planepill{height:44px;margin:0 auto 0 8px;padding:0 12px;gap:6px;border-radius:16px;font:400 18px/1 'LT Museum',serif;letter-spacing:0;text-transform:none;white-space:nowrap;}
  html.papyrus3d .trp-root.von-a .trp-planepill img.trp-sysico{width:24px!important;height:24px!important;}
  html.papyrus3d .trp-root.von-a .trp-mheader-cats.pk-p3d-sw{display:none;}
  /* Výber roviny = ŠUPLÍK pod hlavičkou cez celú šírku, bez okrajov, hore rovný (Matej 13. 12. 2026). */
  html.papyrus3d .trp-root.von-a.plane-open .trp-mheader-cats.pk-p3d-sw{display:grid;position:absolute;left:0;right:0;top:100%;margin-top:6px;z-index:950;grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-columns:auto;gap:8px;padding:16px;border:0;border-bottom:6px solid var(--p3d-gold);border-radius:0 0 16px 16px;background:var(--p3d-card);box-shadow:0 3px 0 var(--p3d-ink),0 12px 24px var(--p3d-sh);animation:trpPlaneDrop .2s ease-out both;transform-origin:top;}
  @keyframes trpPlaneDrop{from{transform:translateY(-12px);opacity:0}to{transform:none;opacity:1}}
  html.papyrus3d .trp-root.von-a.plane-open .trp-mheader-cats.pk-p3d-sw>button{height:72px;flex-direction:column;gap:6px;font-size:16px!important;}
  html.papyrus3d .trp-root.von-a.plane-open .trp-mheader-cats.pk-p3d-sw>button img.trp-sysico{width:32px!important;height:32px!important;}
  html.papyrus3d .trp-root.von-a.plane-open .trp-ctlstack{display:none!important;}
  html.papyrus3d .trp-root.von-a .trp-zoomgroup{display:none!important;}
  html.papyrus3d .trp-root.von-a .trp-ctlstack{top:calc(var(--trp-mheader-h,80px) + 12px)!important;}
  html.papyrus3d .trp-root.von-a .trp-ctlstack{margin-top:36px;} /* obe lišty na rovnakej výške, pod popisom mapy (POI © OSM) */
  html.papyrus3d .trp-root.von-a .trp-ctlstack--left{right:auto!important;left:16px;align-items:flex-start;}
  html.papyrus3d .trp-root.von-a .trp-lupawrap{position:relative;display:flex;}
  html.papyrus3d .trp-root.von-a .trp-lupawrap.open .trp-stylebtn{position:relative;z-index:2;}
  html.papyrus3d .trp-root.von-a .trp-lupafield{position:absolute;left:0;top:0;z-index:1;width:calc(100vw - 32px);max-width:560px;height:48px;padding:0 16px 0 48px;display:flex;align-items:center;border:2.5px solid var(--p3d-ink);border-radius:16px;background:var(--p3d-paper-hi);box-shadow:var(--p3d-inset),0 4px 0 var(--p3d-gold-solid);animation:trpLupaOut .22s ease-out both;}
  html.papyrus3d .trp-root.von-a .trp-lupafield input{flex:1;min-width:0;padding:0 0 0 12px;border:0;background:none;outline:none;font:500 16px 'Space Grotesk',sans-serif;color:var(--p3d-ink);}
  html.papyrus3d .trp-root.von-a .trp-lupafield .trp-mapsug{position:absolute;top:calc(100% + 8px);left:0;right:0;z-index:5;}
  @keyframes trpLupaOut{from{width:48px;opacity:.6}to{width:calc(100vw - 32px);opacity:1}}
  html.papyrus3d .trp-root.von-a.lupa-open .trp-ctlstack:not(.trp-ctlstack--left){display:none!important;}
  html.papyrus3d .trp-root.von-a .trp-ctlstack--left .trp-stylebtn{position:relative;}
  html.papyrus3d .trp-root.von-a:not(.mlist-active) .trp-mfilterwrap{display:none;}
  html.papyrus3d .trp-root.von-a.is-bazaar.mlist-active .trp-mheader-row2{display:none;}
  html.papyrus3d .trp-root.von-a .trp-mheader-row2{flex:1 1 100%;order:3;}
  html.papyrus3d .trp-mlupa{flex:none;display:grid;place-items:center;width:44px;height:40px;margin:0 auto 0 8px;padding:0;border:0;background:none;cursor:pointer;}
  html.papyrus3d .trp-mfcount{position:absolute;top:-6px;right:-6px;min-width:20px;height:20px;padding:0 4px;border-radius:999px;display:grid;place-items:center;background:${LAPIS.grad};color:${LAPIS.ink};font:600 12px/1 'Space Grotesk',sans-serif;}
  /* Zoznam a Mapa: stoja NAD dokom, plus vytŕča 20 px nad lištu (84 + 20) a tlačidlo ho nesmie prekryť */
  html.papyrus3d .trp-mactions{left:auto;right:16px;transform:none;bottom:calc(var(--pack-nav-bottom,16px) + var(--pack-nav-h,84px) + var(--pod-dock, 0px) + 8px);transition:opacity .15s ease;}
  html.papyrus3d .trp-mactions.is-scrolling{opacity:0;pointer-events:none;}
  html.papyrus3d .trp-mtoggle.pk-b3{height:44px;padding:0 12px;gap:4px;border:2.5px solid var(--b3-l);border-radius:16px;background:linear-gradient(180deg,var(--b3-a),var(--b3-b));color:var(--b3-i);box-shadow:var(--m-pera);font:400 16px/1 'LT Museum',serif;text-transform:none;letter-spacing:0;}
  html.papyrus3d .trp-mtoggle img.trp-sysico{width:24px!important;height:24px!important;}

  /* miesto na mape (A6): spodný list s papyrus doskou, názov Museum, akcie 3D */
  html.papyrus3d .plc-peek{border:0;border-top:6px solid var(--p3d-gold);border-radius:16px 16px 0 0;background:var(--p3d-card);box-shadow:0 -3px 0 var(--p3d-ink),0 -12px 16px var(--p3d-sh);padding:0 16px calc(env(safe-area-inset-bottom,0px) + 24px);}
  html.papyrus3d .plc-kind{font:600 12px 'Space Grotesk',sans-serif;letter-spacing:.22em;color:var(--p3d-gold-ink);}
  html.papyrus3d .plc-name{font:400 24px/1.1 'LT Museum',serif;font-size:24px!important;letter-spacing:0;color:var(--p3d-ink);}
  html.papyrus3d .plc-meta{font-size:14px;color:var(--m-soft);}
  html.papyrus3d .plc-btns{gap:16px;}
  html.papyrus3d .plc-cta{height:56px;padding:0 12px;border:2.5px solid var(--m-edge);border-radius:16px;background:linear-gradient(180deg,color-mix(in srgb,#16307A 72%,white),#0A1A4A);color:#EFD79A;box-shadow:inset 0 2px 0 var(--m-hi),inset 0 -4px 0 var(--m-lo),0 6px 0 var(--m-lapis-p),0 11px 14px var(--p3d-sh);font:400 20px/1 'LT Museum',serif;font-size:20px!important;letter-spacing:0;text-transform:none;}
  html.papyrus3d .plc-btn2{height:56px;padding:0 12px;border:2.5px solid var(--p3d-ink);border-radius:16px;background:linear-gradient(180deg,#fff,var(--p3d-paper));color:var(--p3d-ink);box-shadow:inset 0 2px 0 var(--m-hi),inset 0 -4px 0 var(--m-lo),0 6px 0 var(--p3d-gold-solid),0 11px 14px var(--p3d-sh);font:400 20px/1 'LT Museum',serif;font-size:20px!important;}
  html.papyrus3d .plc-eb{font-size:12px;letter-spacing:.22em;color:var(--p3d-gold-ink);}

  /* zoznam výletov (A2): karta v zlatom ráme, názov Museum, Prejdené ako zelené 3D */
  html.papyrus3d .trp-mlist .trp-cards{gap:24px;}
  html.papyrus3d .trp-mlist .trp-bigcard{border:3px solid var(--p3d-gold);border-radius:16px;background:var(--p3d-card);box-shadow:0 0 0 2px var(--p3d-ink),0 7px 0 2px var(--p3d-gold-solid),0 13px 16px var(--p3d-sh);}
  html.papyrus3d .trp-mlist .trp-bigcard-body{padding:16px;}
  html.papyrus3d .trp-mlist .trp-bigcard-loc{font:600 12px 'Space Grotesk',sans-serif;letter-spacing:.14em;color:var(--p3d-gold-ink);}
  html.papyrus3d .trp-mlist .trp-bigcard-name{font:400 24px/1.1 'LT Museum',serif;font-size:24px!important;color:var(--p3d-ink);}
  html.papyrus3d .trp-mlist .trp-bigcard-author{font-size:14px!important;color:var(--m-soft);}
  html.papyrus3d .trp-mlist .trp-bigcard-photoactbtn--walked.on{height:44px;padding:0 16px;border:2.5px solid var(--p3d-ink);border-radius:12px;background:linear-gradient(180deg,color-mix(in srgb,#3D7A4E 66%,white),#3D7A4E);color:#fff;box-shadow:inset 0 2px 0 var(--m-hi),0 4px 0 var(--m-green-p);font:400 16px/1 'LT Museum',serif;font-size:16px;letter-spacing:0;}
  html.papyrus3d .trp-mlist .trp-walkico{width:26px;height:26px;flex:none;margin-right:4px;}
  html.papyrus3d .trp-mlist .trp-bigcard-photoacts{right:10px;top:10px;}
  html.papyrus3d .trp-mlist .trp-cardflag{left:10px;top:10px;width:38px;height:38px;border:2.5px solid var(--p3d-paper-hi);box-shadow:0 0 0 1.5px var(--p3d-ink);}
  /* dolné pilulky na fotke (hárok A2): km a stúpanie v jednej, náročnosť a ruch samé okno */
  html.papyrus3d .trp-mlist .trp-bigcard-photometa{left:10px;right:10px;bottom:10px;}
  ${photoMeta3dCSS('.trp-mlist')}
`)}
/* okno Filtre (A4): papyrus doska so zlatým pásom hore, polia a tlačidlá 3D */
html.papyrus3d .trp-msheet{background:var(--p3d-card);border:0;border-top:6px solid var(--p3d-gold);border-radius:16px 16px 0 0;box-shadow:0 -3px 0 var(--p3d-ink),0 -12px 16px var(--p3d-sh);}
html.papyrus3d .trp-msheet::before{display:none;}
html.papyrus3d .trp-msheet-title{font:400 24px/1 'LT Museum',serif;font-size:24px!important;letter-spacing:0;text-transform:none;color:var(--p3d-ink);}
html.papyrus3d .trp-msheet-body{gap:16px;padding:0 16px 24px;}
html.papyrus3d .trp-msheet-label{font:500 12px 'Space Grotesk',sans-serif;letter-spacing:.22em;color:var(--p3d-gold-ink);}
html.papyrus3d .trp-msheet .trp-tagdd-btn{min-height:54px;padding:0 16px;border:2.5px solid var(--p3d-ink);border-radius:16px;background:var(--p3d-paper-hi);box-shadow:var(--p3d-inset);font:500 16px 'Space Grotesk',sans-serif;color:var(--p3d-ink);}
html.papyrus3d .trp-msheet .trp-tagdd-panel{border:2.5px solid var(--p3d-ink);border-radius:16px;background:var(--p3d-paper-hi);box-shadow:0 6px 0 var(--p3d-gold-solid),0 12px 16px var(--p3d-sh);}
html.papyrus3d .trp-msheet .trp-tagdd-row{font:500 16px 'Space Grotesk',sans-serif;}
html.papyrus3d .trp-msheet-chips{gap:12px;}
html.papyrus3d .trp-msheet-chip.pk-b3{height:38px;padding:0 12px;gap:4px;border:2.5px solid var(--b3-l);border-radius:12px;background:linear-gradient(180deg,var(--b3-a),var(--b3-b));color:var(--b3-i);box-shadow:var(--m-pera);font:400 16px/1 'LT Museum',serif;font-size:16px!important;letter-spacing:0;text-transform:none;}
html.papyrus3d .trp-msheet-chip.pk-b3.on{font-weight:400;}
html.papyrus3d .trp-msheet-foot{gap:16px;padding:16px;border-top:0;background:none;}
html.papyrus3d .trp-msheet-clear.pk-b3,html.papyrus3d .trp-msheet-show.pk-b3{height:56px;padding:0 24px;border:2.5px solid var(--b3-l);border-radius:16px;background:linear-gradient(180deg,var(--b3-a),var(--b3-b));color:var(--b3-i);box-shadow:var(--m-pera);font:400 20px/1 'LT Museum',serif;font-size:20px!important;letter-spacing:0;text-transform:none;}
html.papyrus3d .trp-msheet-clear.pk-b3:disabled{opacity:.55;}
`;

const PALE_MOBILE_CSS = MAP_SKIN !== 'pale' ? '' : `
${mobCSS(`(max-width:${PALE_PC_MIN - 1}px)`, `
  .trp-mheader .trp-mapsug,.trp-lupafield .trp-mapsug{background:${T.panelGrad};border:1.5px solid ${T.cardEdge};box-shadow:${T.panelShadow};}
  .trp-mheader .trp-mapsug-item,.trp-lupafield .trp-mapsug-item{border-bottom:1px solid ${P_HAIR};}
  .trp-mheader .trp-mapsug-item:hover,.trp-lupafield .trp-mapsug-item:hover{background:${P_HOT};}
  .trp-mheader .trp-mapsug-none,.trp-lupafield .trp-mapsug-none{color:${T.inkDim};}
  .trp-mheader .trp-mapsug-name,.trp-lupafield .trp-mapsug-name{color:${P_INK};}
  .trp-mheader .trp-mapsug-sub,.trp-lupafield .trp-mapsug-sub{color:${P_DIM};}
  .trp-mheader{${goldPlateCSS({ radius: 0 })}box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;mask-image:none;-webkit-mask-image:none;padding-bottom:16px;}
  .trp-mheader::after{content:'';position:absolute;left:0;right:0;bottom:0;height:${NAV_R.rim}px;background:linear-gradient(180deg,#BC9231,${'#AA8129'});box-shadow:0 1px 0 ${NAV_GOLD.edge},inset 0 1px 0 rgba(255,248,214,0.35);}

  /* ── IDENTITA ─────────────────────────────────────────────────────────────────────── */
  .trp-mheader .trp-mstats2 b{color:${P_INK};}
  .trp-mheader .trp-mstats2 i{color:${P_DIM};}
  .trp-mheader .trp-mavatar{box-shadow:0 0 0 1px rgba(255,252,240,0.9);}
  .trp-mheader .trp-mavatar--initial{background:${LAPIS.grad};color:${LAPIS.ink};}
  /* Lem čísla levelu = farba dosky POD ním; na doske je to horný odtieň PANEL_SURFACE. */
  .trp-mheader .trp-avwrap{--notch-rim:#F4E7C6;}

  /* ── CHIPY: zlatá výplň, tmavá kresba — presne ako na PC doske ─────────────────────── */
  .trp-mheader .trp-stat-pill,.trp-mheader .trp-mfilterbtn{background:${NAV_GOLD.activeFill};border:1px solid ${P_BORDER};color:${P_INK};box-shadow:${NAV_PILL_SHADOW};}
  .trp-mheader .trp-stat-pill img,.trp-mheader .trp-mfilterbtn img{filter:none;opacity:1;}
  .trp-mheader .trp-stat-pill b,.trp-mheader .trp-stat-pill span{color:${P_INK};}
  .trp-mheader .trp-mfilterbtn.on{border-color:${LAPIS.edge};color:${LAPIS.deep};}


  /* ── HĽADANIE — ploché papyrusové pole (úroveň 5 matrice, pilulkový variant) ────────── */
  .trp-mheader .trp-mapsearch{background:${P_FIELD};border:1px solid ${P_BORDER};box-shadow:inset 0 1px 2px rgba(96,64,16,0.14);}
  .trp-mheader .trp-mapsearch input{color:${P_INK};}
  .trp-mheader .trp-mapsearch input::placeholder{color:${P_FAINT};}
  .trp-mheader .trp-mapsearch img{filter:none;opacity:.75;}
  .trp-mheader .trp-mapsearch-x{color:${P_DIM};}

  /* ── KATEGÓRIA: VÝLETY / PODUJATIA — TRETÍ RIADOK HLAVIČKY (2026-09-01) ────────────
     Jediné dvere k podujatiam na telefóne — dôvod aj rozhodnutie sú pri JSX nižšie.
     Tvar = MALÝ SEGMENT, predloha .pev-toggle v components/pack/events/EventsPanel.tsx
     (ten istý recept: pilulkový obal, dve tlačidlá vnútri, aktívne cez pickTintCSS).
     ⚠️ NIE plný lapis. Plnú farebnú plochu drží na tejto obrazovke DISPLEJ KOTÚČA + v lište
     (do 21. 9. 2026 to bolo PRIDAŤ, .trp-mfab) — dve plné plochy a ani jedna nevedie
     (lock 26. 8.: výber je priesvitný tint, plná výplň je rezervovaná pre JEDINÉ hlavné
     CTA na obrazovke).
     ⚠️ Riadok NEMÁ vlastné pozadie — dosku pod ním nesie hlavička (goldPlateCSS).
     ⚠️ Žiadne nové natvrdo písané číslo výšky: hlavička publikuje svoju SKUTOČNÚ výšku
     ako --trp-mheader-h (ResizeObserver, PackMap ~4180), takže ovládače mapy aj zoznam
     pod ňou sa posunú samy. */
  /* PREPÍNAČ = PREPÍNAČ ROVÍN v AINUBISE (5. 10. 2026, Matej: „ainubis je cez celú šírku
     a tripy nie"). Cez celú šírku, tri rovnaké pilulky, rovnica výšky ako .akv-planes:
     obal 4+4 padding + 1+1 rám + pilulka (4+4 padding + 1+1 rám + 15 riadok) = 35. */
  .trp-mheader-cats{position:relative;display:flex;align-self:stretch;gap:4px;padding:4px;border-radius:999px;background:${P_SOFT};border:1px solid ${P_BORDER};}
  .trp-mheader-cats .trp-eventshint{left:0;right:auto;width:max-content;max-width:min(280px,calc(100vw - 32px));}
  .trp-mheader-cats button{flex:1 1 0;min-width:0;display:inline-flex;align-items:center;justify-content:center;font-family:${FONT_UI};font-weight:500;font-size:10px;line-height:15px;letter-spacing:0.02em;text-transform:uppercase;padding:4px 12px;border-radius:999px;border:1px solid transparent;background:transparent;color:${P_DIM};cursor:pointer;transition:all .15s;}
  .trp-mheader-cats button.is-locked{opacity:.6;}
  .trp-mheader-cats button.on{${pickTintCSS(LAPIS.edge, PICK_INK.lapis, 0.16)}font-weight:600;}

  /* ── DVE TLAČIDLÁ NAD SPODNÝM NAVOM ────────────────────────────────────────────────
     Matej: „zmeň farbu aj dolným tlačítkam - pridať lapis zoznam bude gold a oprav šírky
     tie dve tlačítka musia byť na šírku ako spodnýnav blok."
     ⚠️ Šírka sa NEPÍŠE NATVRDO. Spodný nav už publikuje svoju polovicu ako
     --pack-nav-half (ResizeObserver v PackBottomNav, pôvodne pre AinubisWidget) — dvojica
     si ju berie odtiaľ, takže sa nerozíde, keď v nave pribudne alebo ubudne ikonka.
     Fallback 101px = stav pri troch položkách, aby dvojica nezmizla, keď nav nie je. */
  /* 🔴 ŠÍRKA RADU PADLA S PRIDAŤ (21. 9. 2026). Dovtedy tu stálo
     width:calc(var(--pack-nav-half,101px) * 2 * 1.1) — dve tlačidlá si mali medzi sebou
     rozdeliť šírku spodného navu (Matej 28. 8.: „tie dve tlačítka musia byť na šírku ako
     spodnýnav blok"). Sama pilulka ZOZNAM tú šírku dostať nesmie: roztiahla by sa cez celú
     lištu a prepínač pohľadu by vyzeral ako hlavné CTA — presne to, čo lock §1.3.1 zakazuje.
     Rad sa teraz šíri podľa obsahu a centruje ho translateX(-50%) vyššie. */
  /* ── DVOJICA NAD SPODNÝM NAVOM — BRANDOVÉ PROPORCIE (Matej 2026-08-28, tretie kolo) ──
     „tlačítko zoznam je viditelne malé - ved ikonka sa takmer dotýka okraju… dbaj na brand
      aby to vyzeralo profi nie školácky tlačítka majú svoje pravidlá"
     Pravidlo je .btn-gold (SpiralLanding.css, LOCK): padding 14px/32px, radius 8, Cinzel 700
     uppercase, letter-spacing .12em. Vodorovná výplň je tam VIAC NEŽ DVOJNÁSOBOK zvislej —
     presne to chýbalo: pri 12px/11px sa obsah tlačil k okrajom a tlačidlo pôsobilo stiesnene.
     Šírku drží nav, takže dýchanie sa nedá kúpiť výplňou; kupuje sa ZMENŠENÍM OBSAHU —
     ikonka 14 px a písmo 11.5 px nechajú po stranách ~18 px, teda brandový pomer.
     ⚠️ OBE TLAČIDLÁ MAJÚ RADIUS 8, nie jedno pilulku. .btn-gold je hranaté a dve tlačidlá
     rovnakej šírky vedľa seba s rôznym polomerom čítajú ako dva nesúvisiace prvky. */
  /* ⚠️ BEZ flex:1 1 0 — to číslo delilo šírku medzi DVE tlačidlá a pri jednom by ho
     roztiahlo na celý rad. Polomer sa vracia na 999: dôvod pre osmičku bol „dve tlačidlá
     rovnakej šírky vedľa seba s rôznym polomerom čítajú ako dva nesúvisiace prvky",
     a ten druhý prvok už neexistuje. Pilulka BEZ dosvitu je tvar predpísaný lockom §1.3.1. */
  .trp-mtoggle{min-width:0;padding:16px 24px;gap:7px;font-size:12px;letter-spacing:0.14em;border-radius:999px;}
  .trp-mtoggle img{width:14px;height:14px;}

  /* 🔴 ZÁZNAM: PRIDAŤ bolo od 28. 8. 2026 PLNÝ LAPIS s bledým obsahom (Matej: „má byť plný
     lapis a + a text bledý"). Prvok 21. 9. zanikol — plná lapisová plocha sa presťahovala
     do displeja kotúča + v lište, teda tá istá farba na tom istom význame („akcia"), len
     na mieste, ktoré je rovnaké na každej obrazovke. */
  .trp-mtoggle{background:${NAV_GOLD.activeFill};color:${P_INK};border:1px solid ${P_BORDER};box-shadow:${NAV_PILL_SHADOW};}
  .trp-mtoggle img{filter:none;opacity:.85;}

  /* ── OVLÁDAČE MAPY VPRAVO (vrstvy · zoom · poloha) ─────────────────────────────────────
     Matej: „treba prerobiť aj panely na pravej strane (vrstvy +- …) a posunúť nižšie lebo su
     v dotyku s hornym headrom."
     ⚠️ Odsadenie je odvodené od SKUTOČNEJ výšky hlavičky (--trp-mheader-h, ResizeObserver
     v PackMap), nie z čísla. Natvrdo zapísaných 118 px bolo presne to, čo sa o hlavičku oprelo,
     keď jej pribudol riadok. Fallback 159px = stav pri TROCH riadkoch (2026-09-01, prepínač
     kategórií); do vtedy tu stálo 124px = stav pri dvoch. Fallback zostarne pri každom
     ďalšom riadku — meraná hodnota z premennej nie.
     ⚠️ Plná výplň, nie priesvitná — ovládače stoja nad mapou. */
  .trp-ctlstack{top:calc(var(--trp-mheader-h,159px) + 14px);}
  .trp-zoomgroup,.trp-locatebtn,.trp-layersdd-panel{background:${NAV_GOLD.surface};backdrop-filter:none;-webkit-backdrop-filter:none;border:1px solid ${P_BORDER};box-shadow:0 4px 12px -3px rgba(20,14,4,0.5);}
  .trp-zoomgroup button{color:${P_INK};}
  .trp-zoomgroup button:first-child{border-bottom:1px solid ${P_HAIR};}
  .trp-zoomgroup button:hover{background:rgba(201,154,63,0.22);}
  .trp-locatebtn img{filter:none;opacity:.85;}
  .trp-locatebtn:hover{border-color:${NAV_GOLD.edge};}
  .trp-layersdd-row{color:${P_INK};}
  .trp-layersdd-hint{color:${P_DIM};}
  .trp-layersdd-group + .trp-layersdd-group{border-top:1px solid ${P_HAIR};}
  /* Eyebrow skupín (BASE MAP / OVERLAYS) je v tmavej vetve svetlý — na papyruse zanikal.
     Farba je tá istá, akú mu dáva PC vetva (T.cardEdge), nie nový odtieň. */
  .trp-layersdd-panel .trp-tagdd-eyebrow{color:${T.cardEdge};}
  /* Trigger vrstiev (.trp-stylebtn) ide s nimi — stĺpec musí byť jeden materiál.
     ⚠️ Matej 2026-08-03 si tieto tlačidlá vypýtal TMAVÉ: „bočné tlačítka na mape +- center
     a vrstvy… chcelo by to dať asi tmavé ako aj všetko ostatné" — s odôvodnením, že
     papyrusový stack bol na tmavej appke JEDINÝ svetlý prvok, teda optické ťažisko obrazovky.
     Ten dôvod dnes zaniká spolu s tmavou mobilnou vetvou: na bledej hlavičke a bledom nave je
     ťažiskom naopak tmavý krúžok. Lock nepadol svojvoľne, padol s podmienkou, na ktorej stál. */
  .trp-stylebtn{background:${NAV_GOLD.surface};backdrop-filter:none;-webkit-backdrop-filter:none;border:1px solid ${P_BORDER};box-shadow:0 4px 12px -3px rgba(20,14,4,0.5);}
  .trp-stylebtn:hover,.trp-stylebtn.on{border-color:${NAV_GOLD.edge};}
  .trp-stylebtn img{filter:none;opacity:.85;}

  /* ── FILTER SHEET — bledý (Matej 2026-08-28: „po kliknutí sa zobrazí panel ale je Dark") ──
     Doska je tá istá ako hlavička; mení sa len tvar (zaoblený vrch) a smer hrany — tu je
     zlatý pás HORE, lebo panel prichádza zdola. */
  .trp-msheet{${goldPlateCSS({ radius: 0 })}border-radius:16px 16px 0 0;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 -18px 50px rgba(0,0,0,0.5);border-top:${NAV_R.rim}px solid transparent;background-clip:padding-box;}
  .trp-msheet::before{content:'';position:absolute;left:0;right:0;top:0;height:${NAV_R.rim}px;border-radius:16px 16px 0 0;background:linear-gradient(180deg,#FCF0C2,#D8B052);box-shadow:0 1px 0 ${NAV_GOLD.edge};}
  .trp-msheet-title{color:${P_INK};}
  .trp-msheet-label{color:${P_DIM};}
  .trp-msheet-chip{background:${P_SOFT};border:1px solid ${P_BORDER};color:${P_INK};}

  /* ── VLASTNÁ ROZBAĽOVAČKA NÁROČNOSTI V SHEETE ────────────────────────────────────────
     Náročnosť nie je natívny <select>, lebo musí niesť CSS značku (DiffMark). Trigger preto
     dostáva vzhľad susedných polí, nie tmavého skla z globálneho .trp-tagdd-btn — inak by
     jedno pole v riadku vyzeralo ako z inej stránky. */
  /* ⚠️ flex:0 0 auto NIE JE KOZMETIKA. Globálne má obal flex:1 1 140px — postavené pre
     VODOROVNÝ riadok filtrov na PC, kde je 140px flex-basis ŠÍRKA. Tu je rodič
     (.trp-msheet-field) stĺpcový, takže tá istá deklarácia znamená 140px VÝŠKY: pole
     náročnosti narástlo na 160 px a text v ňom plával v strede prázdnej plochy.
     Rovnaká pasca ako s kotvením panela nižšie — prenesený komponent si nesie geometriu
     z pôvodného miesta a v inom smere osi znamená to isté číslo niečo iné. */
  .trp-msheet-field--pick .trp-pickdd-wrap{display:flex;width:100%;flex:0 0 auto;min-width:0;}
  .trp-msheet .trp-tagdd-btn{flex:1 1 auto;min-width:0;background:${P_FIELD};backdrop-filter:none;-webkit-backdrop-filter:none;border:1px solid ${P_BORDER};border-radius:8px;padding:12px 12px;color:${P_INK};font-size:14px;box-shadow:none;}
  .trp-msheet .trp-tagdd-btn.on{border-color:${LAPIS.edge};color:${P_INK};}
  /* Šípka: susedné polia sú natívne selecty so systémovou (tmavou, výraznou) šípkou.
     Textové ▾ v pôvodnej svetlej dim farbe pri nich vyzeralo ako neaktívne pole —
     rozdiel spôsobila výmena ovládača, nie zadanie, tak sa dorovnáva tu. */
  .trp-msheet .trp-tagdd-chevron{color:${P_INK};font-size:14px;opacity:.75;}
  .trp-msheet .trp-pickdd-cur{display:inline-flex;align-items:center;gap:8px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  /* ⚠️ PANEL SA KOTVÍ VĽAVO, NIE VPRAVO. Globálne pravidlo má right:0 + min-width:210px,
     čo je postavené pre riadok filtrov na PC. V sheete stojí trigger v ĽAVOM stĺpci páru
     (šírka ~166 px), takže panel širší než trigger vytiekol o 20 px MIMO obrazovky.
     Precedens je .trp-sidebar .trp-georow vyššie — tá istá oprava, iný povrch. */
  /* PANEL JE BLEDSI NEZ DOSKA, NIE Z NEJ (Matej 2026-08-28: urob ich este bledsie,
     systemove blede nie tmave). Berie P_FIELD - tu istu plochu papyrusovu vypln, aku ma
     pole pod nim (uroven 5 matrice). Je to zamerne najsvetlejsi povrch v paneli: zoznam
     lezi NAD doskou a musi sa od nej odlepit, inak posobi ako jej pokracovanie. */
  .trp-msheet .trp-tagdd-panel{left:0;right:auto;min-width:100%;max-width:calc(100vw - 36px);background:${P_FIELD};backdrop-filter:none;-webkit-backdrop-filter:none;border:1px solid ${P_BORDER};box-shadow:0 14px 34px rgba(20,14,4,0.42);}
  /* Eyebrow v paneli je na PC jediné, co povie, coho sa zoznam tyka. V sheete stoji ten
     isty text uz nad polom (.trp-msheet-label), takze by sa cital dvakrat pod sebou. */
  .trp-msheet .trp-tagdd-eyebrow{display:none;}
  .trp-msheet .trp-tagdd-row{color:${P_INK};}
  .trp-msheet .trp-tagdd-row.on{color:#8A5F1E;}
  .trp-msheet .trp-tagdd-row:hover{background:${P_HOT};}
  /* ⚠️ ODYSEA MÁ PLNÝ BIELY TROJUHOLNÍK (Matej 2026-08-28: „biely trojuholnik je plný nie
     prazdny"). Biela je postavená pre TMAVÚ mapu — na papyruse z nej nezostane nič a štvrtá
     položka by vyzerala ako jediná bez značky. Prefarbuje sa na tmavý inkoust, ktorý drží tú
     istú eskaláciu (zelená → žltá → červená → najtmavšia); tvar ostáva PLNÝ, nemení sa na obrys.
     To isté robí PC vetva o pár stoviek riadkov vyššie — tá istá oprava, dva povrchy. */
  .trp-msheet .trp-diffmark--triangle.trp-diffmark--odyssey{border-bottom-color:${P_INK};}
  /* Označený chip = priesvitný lapisový tint. TU tint PATRÍ — pod ním je doska panela,
     nie mapa (lock 2026-08-26: „výbery chipov budú priesvitné, nie plné farby"). */
  .trp-msheet-chip.on{${pickTintCSS(LAPIS.edge, PICK_INK.lapis, 0.16)}font-weight:600;}
  .trp-msheet-foot{background:${NAV_GOLD.surface};border-top:1px solid ${P_HAIR};}
  .trp-msheet-clear{border:1px solid ${P_BORDER};color:${P_DIM};}
  /* SHOW N je JEDINÉ hlavné CTA panela — jediná plná farebná plocha na doske (lock 26. 8.). */
  .trp-msheet-show{background:${LAPIS.grad};border:1px solid ${LAPIS.edge};color:${LAPIS.ink};box-shadow:${LAPIS_BTN_SHADOW};}

  /* ── ZOZNAM VÝLETOV — BLEDÝ (Matej 2026-08-28) ────────────────────────────────────────
     „na mobil lebo mobil je ešte čierny — ZOZNAM TRIPOV… kopíruj PC."
     Pravidlá sú prepis PC vetvy (.trp-sidebar .trp-bigcard a spol.) s jediným rozdielom:
     kotva je .trp-mlist namiesto .trp-sidebar. Hodnoty sa NEODVODZUJÚ nanovo — karta na
     papyruse má svoju podobu vyladenú v PC vetve a druhá sada tých istých čísel by sa rozišla
     pri prvej úprave.

     PODKLAD = TÁ ISTÁ DOSKA AKO HLAVIČKA. Zoznam je celoobrazovkový povrch priamo pod ňou,
     takže iný materiál by z jednej obrazovky spravil dva zlepené kusy. Rám nedostáva (Matejov
     lock z dneška: na mobile bez rámika, ten len ukrajuje šírku), preto box-shadow:none —
     goldPlateCSS inak kreslí zapustenú dosku so zlatým prstencom po obvode, čo by na celej
     obrazovke bola linka okolo výrezu.
     ⚠️ Pozadie sa skrolovaním NEHÝBE (background-attachment:scroll na skrolovacom boxe
     maľuje na jeho border-box), takže zrno ani mramorovanie nepocestuje s kartami. */
  .trp-mlist{${goldPlateCSS({ radius: 0 })}box-shadow:none;}

  .trp-mlist .trp-cards-sep{color:${P_DIM};}
  .trp-mlist .trp-cards-sep::before,
  .trp-mlist .trp-cards-sep::after{background:${P_HAIR};}
  .trp-mlist .trp-cards-sep b{color:${P_FAINT};}

  /* Karta = úroveň 1 matrice, teplý tieň BEZ zlatého halo ringu — ring sa reže o okraj
     skrolovacieho stĺpca a vyrába viditeľnú hranu (zistené na PC 26. 8., platí aj tu). */
  .trp-mlist .trp-bigcard{background:${T.cardGrad};border:1.5px solid ${T.cardEdge};border-radius:16px;box-shadow:0 2px 8px rgba(122,90,42,0.16),inset 0 1px 0 rgba(255,255,255,0.45);}
  /* ⚠️ BEZ transform:translateY(-1px), ktoré má PC. Na dotyku :hover po ťuknutí ZOSTANE
     visieť, takže by karta ostala nadvihnutá aj po odchode prsta — nadvihnutie je odpoveď na
     myš, nie na dotyk. Halo ostáva: nesie aj stav .hot. */
  .trp-mlist .trp-bigcard:hover,
  .trp-mlist .trp-bigcard.hot{background:${T.cardGrad};border-color:#8A5F1E;box-shadow:0 0 0 3px rgba(201,154,63,0.28),${T.cardShadow};}

  .trp-mlist .trp-bigcard-loc{color:${P_DIM};}
  .trp-mlist .trp-cbadge{border-color:${P_BORDER};color:${P_DIM};}
  .trp-mlist .trp-cbadge--via{border-color:#2F6A40;color:#245633;background:rgba(61,122,78,0.14);}
  .trp-mlist .trp-bigcard-name{color:${P_INK};}
  .trp-mlist .trp-bigcard-author{color:${P_DIM};}
  .trp-mlist .comm-bigrating i{color:${P_DIM};}
  .trp-mlist .comm-bigrating.mini b{color:#8A5F1E;}
  /* LABKY NA PAPYRUSE AJ NA MOBILE (Matej 26. 10. 2026: „na mobile nie su vidno tie labky ako
     hodnotenie, splývajú s bledým pozadím"). Premenné RatingPaws mala len PC vetva (.trp-sidebar
     v bloku PALE_PC_MIN), mobil kreslil predvolenú svetlú žltú + biely obrys pre TMAVÝ povrch. */
  .trp-mlist{--rp-fill:#A3782B;--rp-empty:#A3782B;--rp-empty-op:0.28;}
  .trp-mlist .trp-bigcard-meta2-row{color:${P_DIM};}
  .trp-mlist .trp-bigcard-star{color:#8A5F1E;}
  .trp-mlist button.trp-authorbtn{text-decoration-color:rgba(179,130,45,0.6);}
  .trp-mlist .trp-avatarcircle{border-color:#FBF5E6;}
  /* Riadok konceptu („chýba: …") je JEDINÝ text karty POD fotkou, ktorý PC vetva neprefarbila —
     tam ho nikto nevidel, lebo koncept vzniká na mobile. Svetlý inkoust na papyruse je
     neviditeľný, tak dostáva ten istý dim ako podpis. ⚠️ PC má tú istú dieru. */
  .trp-mlist .trp-draftmiss{color:${P_DIM};}
`)}
`;


/* ═══════════════════════════════════════════════════════════════════════════════════════
   BLEDÝ SKIN — TOK PRIDÁVANIA, BEZ OHĽADU NA ŠÍRKU (Matej 2026-08-28)

   „po kliknutí na pridať sa teraz zobrazí tmavá verzia — potrebujeme to prerobiť na novú
    verziu = natiahni dizajn aký je na PC iba ho prispôsob viewportu"

   ⚠️ PREČO SAMOSTATNÝ BLOK A NIE ĎALŠIA KÓPIA V PALE_MOBILE_CSS: farby toku pridávania sú
   na PC aj na mobile TIE ISTÉ — líši sa iba tvar a rozmery. Druhá sada tých istých rgba
   čísel by sa rozišla pri prvej úprave a mobil by ostal o kolo pozadu, presne ako bol do
   dnes. Preto sú tu pravidlá bez media query a PC-only ostáva len to, čo je naozaj o
   VEĽKOSTI (rám plávajúceho panela, šírka popupu, výplne).

   ⚠️ Selektory sú zakotvené v .trp-addhost / .trp-root .att-entry-*, teda v prvkoch,
   ktoré existujú výhradne v toku pridávania — nemajú ako presiaknuť do mobilnej hlavičky
   ani do zoznamu, čo je jediný dôvod, prečo PALE_CSS vyššie zostáva zamknuté na PC.
   ═══════════════════════════════════════════════════════════════════════════════════════ */
const PALE_ADD_CSS = MAP_SKIN !== 'pale' ? '' : `
/* ── HOSTITEĽ FORMULÁRA ────────────────────────────────────────────────────────────────
   PC = plávajúci stĺpec so zlatým lemom dokola (SLAB, ako .trp-sidebar).
   MOBIL = CELÁ OBRAZOVKA, teda len SAMOTNÁ DOSKA bez lemu a bez zaoblenia — to isté
   rozhodnutie, aké 28. 8. dostala mobilná hlavička („na mobile nemusíme dávať ten rámikový
   nav ako má PC lebo by zaberal priestor"). Lem okolo celej obrazovky nie je rám bloku,
   je to len zjedený riadok na oboch stranách. */
/* 🎨 ČLENSKÁ MAPA NA PC = ŠAT PAPYRUS 3D (Matej 13. 12. 2026: *„chcem aby sme mali dobrý dizajn a nie starý - všade aj v apke aj na pc!“*).
   Rozloženie členov ostáva (pozdrav, roviny, filtre, horný pás) — mení sa LEN materiál: zlatý odliatok s pieskovcom
   (goldFrameCSS) → papyrus s 3 px zlatou linkou, čiernym obrysom a zlatou spodnou hranou, ten istý recept ako hlavička appky.
   ⚠️ Verejné rozloženie (FORCE_M_PC_CSS) sa členom NEDÁVA — „toto je obrazovka mapy pre verejnosť nie pre členov". */
${pcCSS(`(min-width:${PALE_PC_MIN}px)`, `
  html.papyrus3d .trp-sidebar .trp-cat-pills.pk-p3d-sw{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;padding:4px;border:2.5px solid var(--p3d-ink);border-radius:16px;background:color-mix(in srgb,var(--p3d-gold) 34%,var(--p3d-paper));box-shadow:var(--p3d-inset);}
  html.papyrus3d .trp-sidebar .trp-cat-pills.pk-p3d-sw>.trp-catpill{height:40px;min-width:0;padding:0 8px;border-radius:12px;font:400 16px/1 'LT Museum',serif;letter-spacing:0;text-transform:none;}
  html.papyrus3d .trp-sidebar .trp-cat-pills.pk-p3d-sw>.trp-catpill.pk-b3{border:2.5px solid var(--b3-l);background:linear-gradient(180deg,var(--b3-a),var(--b3-b));color:var(--b3-i);}
  html.papyrus3d .trp-sidebar .trp-cat-pills.pk-p3d-sw>.trp-catpill:not(.pk-b3){border:2.5px solid transparent;background:none;box-shadow:none;color:var(--p3d-ink);}
  html.papyrus3d .trp-topbar .trp-mapsearch,html.papyrus3d .trp-topbar .trp-tagdd-btn,html.papyrus3d .trp-sidebar .trp-tagdd-btn{height:48px;padding:0 16px;border:2.5px solid var(--p3d-ink);border-radius:16px;background:var(--p3d-paper-hi);box-shadow:var(--p3d-inset);color:var(--p3d-ink);font:500 16px 'Space Grotesk',sans-serif;}
  html.papyrus3d .trp-topbar .trp-mapsearch input{padding:0;font:500 16px 'Space Grotesk',sans-serif;color:var(--p3d-ink);}
  html.papyrus3d .trp-sidebar .trp-tagdd-btn{padding:0 12px;font-size:14px;}
  html.papyrus3d .trp-topbar .trp-tagdd-btn.on,html.papyrus3d .trp-sidebar .trp-tagdd-btn.on{border-color:var(--p3d-gold-ink);background:color-mix(in srgb,var(--p3d-gold) 22%,var(--p3d-paper-hi));}
  html.papyrus3d .trp-sidebar,html.papyrus3d .trp-status-row,html.papyrus3d .trp-addhost,html.papyrus3d .trp-addhost:has(> .atl-guide) > .atl-log{background:var(--p3d-paper);background-image:var(--p3d-card);background-blend-mode:normal;border:3px solid var(--p3d-gold);border-radius:16px;box-shadow:var(--p3d-frame-sh);}
`)}
${pcCSS(`(min-width:${PALE_PC_MIN}px)`, `
  .trp-addhost{${goldFrameCSS({ radius: SLAB.radius, rim: SLAB.rim })}backdrop-filter:none;-webkit-backdrop-filter:none;}
  /* ── AINUBIS NAD RÁMOM (Matej 15. 10. 2026: „ainubis pri tripflow má svoje miesto nad
     dblokom ako je to napr pri kroku 1") ─────────────────────────────────────────────────
     Keď formulár postaví sprievodcu (.atl-guide, krok ZNÁMKA), hostiteľ prestane byť blokom
     a ostane STĹPCOM — presne ako .trp-dock--pc v krokoch 1–2: AINUBIS hore, pod ním blok.
     Rám sa NEOPISUJE: je to to isté volanie goldFrameCSS s tými istými parametrami, len
     o úroveň nižšie. overflow:visible, aby sa dosvit bubliny neodrezal o hranu stĺpca. */
  .trp-addhost:has(> .atl-guide){border:0;border-radius:0;background:none;box-shadow:none;overflow:visible;gap:12px;}
  .trp-addhost:has(> .atl-guide) > .atl-log{${goldFrameCSS({ radius: SLAB.radius, rim: SLAB.rim })}overflow:hidden;}
`)}
${mobCSS(`(max-width:${PALE_PC_MIN - 1}px)`, `
  .trp-addhost{${goldPlateCSS({ radius: 0 })}box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;}
`)}

  /* ── 7. FORMULÁR PRIDÁVANIA (add trip) ────────────────────────────────────────────────
     Písacie povrchy ostávajú PLOCHÝ papyrus (".pf-field--flat"), nie gradient — lock hovorí,
     že čierna aj gradient sú na čítanie, vypĺňa sa do plochého poľa. */
  .trp-addhost .trp-addsetup-title{color:${P_INK};}
  .trp-addhost .trp-addsetup-field label{color:${P_DIM};}
  .trp-addhost .trp-addsetup-input{background:${P_FIELD};border:1px solid ${P_BORDER};color:${P_INK};}
  .trp-addhost .trp-addsetup-input::placeholder{color:${P_DIM};opacity:.7;}
  .trp-addhost .trp-addsetup-input:focus{border-color:${T.cardEdge};}
  .trp-addhost .trp-multitoggle{color:#8A5F1E;}
  .trp-addhost .trp-addsetup-file{color:${P_DIM};}
  .trp-addhost .trp-addsetup-stars button{color:rgba(42,22,8,0.22);}
  .trp-addhost .trp-addsetup-stars button.on{color:#8A5F1E;}
  .trp-addhost .trp-norating{color:${P_FAINT};}
  .trp-addhost .trp-addsetup-livekm,
  .trp-addhost .trp-addsetup-profilenote{background:rgba(201,154,63,0.14);border-color:${P_BORDER};color:#7A4E12;}
  .trp-addhost .trp-planpin{border-color:${P_BORDER};background:rgba(201,154,63,0.10);color:${P_DIM};}
  .trp-addhost .trp-planpin.set{color:#8A5F1E;}
  .trp-addhost .trp-plannedpill{background:rgba(255,251,240,0.75);border-color:${P_BORDER};color:#7A4E12;}
  .trp-addhost .trp-draftpill{background:rgba(255,251,240,0.6);border-color:${P_HAIR};color:${P_DIM};}
  .trp-addhost .trp-draftmiss{color:${P_DIM};}

  /* ── 9. VSTUPNÝ POPUP PRIDÁVANIA — ŠAT ODIŠIEL DO KOMPONENTU (22. 9. 2026) ────────────
     Matej: „popup pri + na každej obrazovke musí byť bledý a musí sa vysunúť zo spodného
     navu v jeho šírke". Bledý bol dovtedy LEN na mape (prebitím s predponou .trp-root),
     inde svietil tmavý. Papyrus aj poloha sú odteraz v ENTRY_CSS (AddTripEntry.tsx) —
     jeden zdroj pre všetky povrchy, žiadne prebíjanie tu. */

  /* ── 7b. VÝBER SPOLOČNÍKOV V TOKU PRIDÁVANIA ──────────────────────────────────────────
     Pilulky psov a „Pridaj ďalších" prichádzajú z COMMUNITY_CSS (packCommunityUI.tsx), ktoré
     obsluhuje aj tmavé komunitné povrchy mimo mapy — prepis pri zdroji by ich zhasol. Preto
     sa prebíja LEN v hostiteľovi formulára a len na PC.
     Bez tohto bloku je krok 5 poloprázdny: popisok „TVOJA SVORKA" aj celý rámček „Pridaj
     ďalších" boli svetlý inkoust na piesku, teda neviditeľné — nie zle čitateľné, ale
     neviditeľné. */
  .trp-addhost .comm-comp-grouplabel{color:${P_DIM};}
  .trp-addhost .comm-comp-dog{background:${P_FIELD};border-color:${P_BORDER};}
  .trp-addhost .comm-comp-dog:hover{border-color:${T.cardEdge};}
  .trp-addhost .comm-comp-dog span{color:${P_INK};}
  /* človek z tvojho psa nesie meno v pilulke (P2) — kompaktný tooltip by mu dal tmavý inkoust */
  .trp-addhost .atl-companions .comm-comp-dog.comm-comp-human span:not(.plus):not(.comm-comp-dog-av){color:${P_INK};}
  .trp-addhost .comm-comp-dog .plus{color:#8A5F1E;}
  .trp-addhost .comm-comp-chip{background:rgba(201,154,63,0.18);border-color:${P_BORDER};}
  .trp-addhost .comm-comp-chip b{color:${P_INK};}
  .trp-addhost .comm-comp-chip button{color:${P_DIM};}
  .trp-addhost .comm-comp-chip button:hover{color:#8A5F1E;}
  /* ── „PRIDAJ ĎALŠÍCH" MUSÍ BYŤ VIDNO (Matej 2026-08-26) ──────────────────────────────
     „pri pridaj ďalší musí byť krajší text area lebo je nevýrazný, priesvitný — musí byť
      viditeľný bledý."
     Bola to čiarkovaná polopriehľadná plocha (0.5 alfa) na papyruse, teda skoro nič. Odteraz
     je to plochý papyrusový povrch matrice (úroveň 5, pf-field--flat: #FBF5E6, r8, rám
     rgba(179,130,45,0.55)) — to isté, čo nesie každé iné pole formulára. Rám je plný, nie
     čiarkovaný: čiara „sem sa dá dopísať" bola ďalší spôsob, ako povedať to isté, čo hovorí
     plusko, a pritom robila prvok bledším než jeho okolie.
     To isté pole dostane aj samotné písanie mien (comm-input) — po otvorení je to ten
     istý povrch, len s kurzorom. */
  .trp-addhost .comm-comp-openothers{background:#FBF5E6;border:1px solid ${P_BORDER};border-radius:8px;color:${P_INK};}
  .trp-addhost .comm-comp-openothers:hover{border-color:${T.cardEdge};color:${P_INK};background:#FFFBF0;}
  .trp-addhost .comm-comp-searchrow .comm-input{background:#FBF5E6;border:1px solid ${P_BORDER};border-radius:8px;color:${P_INK};}
  .trp-addhost .comm-comp-searchrow .comm-input::placeholder{color:${P_DIM};opacity:.75;}
  .trp-addhost .comm-comp-searchrow .comm-input:focus{outline:none;border-color:${T.cardEdge};}
  .trp-addhost .comm-comp-openplus{background:rgba(201,154,63,0.22);color:#8A5F1E;}
  .trp-addhost .comm-comp-addbtn{background:rgba(201,154,63,0.18);border-color:${P_BORDER};color:${P_INK};}
  .trp-addhost .comm-comp-addbtn:not(:disabled):hover{border-color:${T.cardEdge};}
  .trp-addhost .comm-comp-sug{background:${T.panelGrad};border:1.5px solid ${T.cardEdge};box-shadow:${T.panelShadow};backdrop-filter:none;-webkit-backdrop-filter:none;}
  .trp-addhost .comm-comp-sugitem{border-bottom:1px solid ${P_HAIR};color:${P_INK};}

  /* ── LIŠTA POSÚVANIA ────────────────────────────────────────────────────────────────
     Dvojička pravidla zo sekcie 8 v PALE_CSS; tam ostal ľavý panel, sem patrí formulár. */
  .trp-addhost .trp-addsetup-body::-webkit-scrollbar{width:8px;}
  .trp-addhost .trp-addsetup-body::-webkit-scrollbar-thumb{background:rgba(179,130,45,0.42);border-radius:999px;}
  .trp-addhost .trp-addsetup-body::-webkit-scrollbar-track{background:transparent;}

/* Mobilná podoba vstupného popupu žije v ENTRY_CSS (AddTripEntry.tsx), viď sekcia 9. */
`;


// ── VRSTVY MAPY (spec-hmla.md §1/§9) — deklaratívne pole, NIE natvrdo naklikané JSX ──────────
// Panel sa vygeneruje z MAP_LAYERS (filter podľa `type`), takže pridanie ďalšej vrstvy (veteriny,
// fotky komunity — spomenuté v zadaní ako budúci prípad) je jeden nový objekt v poli, nie prepis
// JSX. PODKLAD (base) je vždy PRÁVE JEDEN aktívny (radio); OVERLAY (overlay) sa dá zapnúť viac
// naraz (checkbox).
type MapBaseId = 'outdoor' | 'aerial' | 'dogypt';
type MapOverlayId = 'mine' | 'names' | 'vipers' | 'threats' | 'sleep' | 'wish' | 'vets';

/** Kontext, ktorý layer potrebuje na vyhodnotenie `disabledReason` — fog stav (prázdny/loading,
 *  spec §4 bod 4) + `isCleanMode` (Matej 2026-08-04: „pri DOGYPT zobrazení bude vidno iba hmla
 *  a svetelné meče... žiadne písmo ani vysvetlivky" — v DOGYPT podklade sa overlaye NEDAJÚ
 *  zapnúť, sú to práve tie „legendy a ikonky"). Pri ďalšej vrstve sa pole rozšíri, nie prepíše. */
interface MapLayerCtx {
  fogTrailsCount: number;
  fogLoading: boolean;
  isCleanMode: boolean;
}
interface MapLayerDef {
  id: MapBaseId | MapOverlayId;
  type: 'base' | 'overlay';
  /** i18n kľúč labelu — žiadny natvrdo napísaný SK/EN reťazec v JSX. */
  labelKey: string;
  /** i18n kľúč dôvodu nedostupnosti (runtime vyhodnotené), vráti null keď je layer dostupný.
   *  Nie je to statická vlastnosť poľa — hmla je prázdna/plná podľa DB stavu, nie podľa configu. */
  disabledReason?: (ctx: MapLayerCtx) => string | null;
}
const MAP_LAYERS: MapLayerDef[] = [
  { id: 'outdoor', type: 'base', labelKey: 'pack.map.layerOutdoor' },
  { id: 'aerial', type: 'base', labelKey: 'pack.map.layerAerial' },
  {
    id: 'dogypt',
    type: 'base',
    labelKey: 'pack.map.layerDogypt',
    // 🔴 spec-hmla.md bod 4 zadania: na produkcii je `trip_walked` dnes 0 riadkov — bez tohto
    // guardu by DOGYPT vrstva bola čierna plachta cez celú SR hneď pri prvom kliku. Loading aj
    // prázdny stav sa NESMÚ dať zapnúť (žiadny blikajúci prechod do čiernej).
    disabledReason: (ctx) => {
      if (ctx.fogLoading) return 'pack.map.layerDogyptLoading';
      if (ctx.fogTrailsCount === 0) return 'pack.map.layerDogyptEmpty';
      return null;
    },
  },
  // MOJE VÝLETY (Matej 21. 11. 2026: „vrstvu moje výlety, aby človek videl tie, čo prešiel") — filter, nie nová
  // vrstva značiek: zapnutá nechá na mape aj v zozname len prejdené výlety (`visibleHeroTrails`).
  { id: 'mine', type: 'overlay', labelKey: 'pack.map.layer.mine' },
  {
    id: 'names',
    type: 'overlay',
    labelKey: 'pack.map.layerNames',
    // DOGYPT čistý vizuál (zadanie vyššie) — overlay ostáva VIDITEĽNÝ v paneli, len nedostupný,
    // nech si užívateľ nemyslí, že mu zmizol. Skutočný stav (zapnuté/vypnuté) sa NEMENÍ, len sa
    // ignoruje pri kreslení (viď `isCleanMode` pri <TileLayer names-overlay>) —
    // po návrate na Outdoor/Satelit je teda presne taký, aký bol pred vstupom do DOGYPT.
    disabledReason: (ctx) => (ctx.isCleanMode ? 'pack.map.overlayDogyptDisabled' : null),
  },
  {
    // HROZBY OD SVORKY — upozornenia, ktoré napísali členovia.
    // Matej 2026-08-22: „ano vrstva mapy - hrozby clekovo neskôr môžme dať
    // dropdown na jednotlivé hrozby."
    //
    // JEDEN vypínač na všetkých deväť druhov, nie deväť zaškrtávadiel. Deväť
    // položiek na telefóne je vlastná zapratná plocha a pri dnešnom objeme dát
    // by sa nepoužili; rozpad na druhy má zmysel až keď niektorý (typicky
    // kliešte) narastie natoľko, že ho treba izolovať. Dovtedy by to bol výber
    // bez obsahu.
    //
    // Vretenice majú vlastný vypínač zámerne — je to CUDZÍ dataset a človek,
    // ktorý si vypína výstrahy svorky, nemusí chcieť prísť aj o ne (a naopak).
    id: 'threats',
    type: 'overlay',
    labelKey: 'pack.map.layerThreats',
    disabledReason: (ctx) => (ctx.isCleanMode ? 'pack.map.overlayDogyptDisabled' : null),
  },
  {
    // VÝSKYT VRETENICE — cudzí dataset, hrubé oblasti (viď `data/viperAreas.ts`).
    // Je to overlay, nie natvrdo kreslená vrstva: červená plocha cez pol krajiny
    // je silné tvrdenie a človek ju musí vedieť vypnúť. V DOGYPT čistom vizuáli
    // sa nekreslí z toho istého dôvodu ako názvy — tam nesmie byť nič okrem hmly
    // a svetelných mečov.
    id: 'vipers',
    type: 'overlay',
    labelKey: 'pack.map.layerVipers',
    disabledReason: (ctx) => (ctx.isCleanMode ? 'pack.map.overlayDogyptDisabled' : null),
  },
  {
    // SPACIE MIESTA — útulne, kempy, bivaky, chaty (738 bodov z OSM, celé SK).
    // Matej 2026-08-27: „ak by som chcel pramene, útulne… vidieť hneď — nie viditeľne pri
    // odzoomovaní, ale pri veľkom priblížení by sa zobrazili."
    //
    // ⚠️ VIDNO ICH AŽ OD PRIBLÍŽENIA 15 (`SLEEP_MIN_ZOOM`), takže vypínač je väčšinu času
    // bez viditeľného účinku — a to je zámer, nie chyba. Prah drží lock z 21. 8. („mapa
    // krajiny je o trasách"); vypínač je tu preto, že vrstva je CUDZÍ dataset a človek ju
    // musí vedieť vypnúť aj v priblížení, presne z toho istého dôvodu ako vretenice.
    id: 'sleep',
    type: 'overlay',
    labelKey: 'pack.map.layer.sleep',
    disabledReason: (ctx) => (ctx.isCleanMode ? 'pack.map.overlayDogyptDisabled' : null),
  },
  // VETERINÁRI (Matej 17. 11. 2026: „možno by to stálo aj za filter vo vrstvách?" → „ano … aj filter").
  // Zapnutí od začiatku; vrstva sa kreslí len v appke (`MAP_STICKERS_ON`), preto aj vypínač len tam.
  ...(MAP_STICKERS_ON ? [{
    id: 'vets' as const,
    type: 'overlay' as const,
    labelKey: 'pack.sos.er.mapLayer',
    disabledReason: (ctx: MapLayerCtx) => (ctx.isCleanMode ? 'pack.map.overlayDogyptDisabled' : null),
  }] : []),
  // PRIANIA (BUDDY krok 2, 24. 9. 2026) — 🎯 kam chcú ľudia ísť. Zapnuté od začiatku:
  // je to vrstva, kvôli ktorej sa plánovanie presunulo sem (zadanie-assnif §2).
  // Za `WISHES_LIVE` (26. 9.): na LIVE do FLIPu by prepínač zapínal prázdnu vrstvu.
  ...(WISHES_LIVE ? [{
    id: 'wish' as const,
    type: 'overlay' as const,
    labelKey: 'pack.map.layer.wish',
    disabledReason: (ctx: MapLayerCtx) => (ctx.isCleanMode ? 'pack.map.overlayDogyptDisabled' : null),
  }] : []),
];

/** Prah priblíženia pre spacie miesta na CELKOVEJ mape. Vyššie než `POI_MIN_ZOOM` (13)
 *  zámerne: 13 je kalibrované na detail jedného výletu, kde je otázka „čo je na TEJTO trase".
 *  Na mape krajiny je tá istá hodnota emoji tapeta. */
const SLEEP_MIN_ZOOM = 15;

/**
 * ── PRIBLÍŽENIE PO VÝBERE Z HĽADANIA SA ODVODZUJE OD DRUHU MIESTA ────────────────────────
 *
 * Matej 2026-08-28: „skúšal som nájsť útulňu, mapa ju našla a zamerala, ale nebolo ju vidno
 * až po niekoľkých zoomoch — pri vyhľadávaní musí byť vidno hneď."
 *
 * Predtým tu bola jedna hodnota (13) pre všetko. Lenže útulňa je BOD ZO SVETA a tie sa na
 * mape krajiny kreslia až od `SLEEP_MIN_ZOOM` — prílet na 13 teda skončil presne dva zoomy
 * pod prahom, na ktorom sa hľadaná vec zobrazí. Prah sa NEZNIŽUJE (lock z 21. 8.: pod ním je
 * mapa krajiny príbeh o trasách); posúva sa PRÍLET, aby hľadanie skončilo nad ním.
 *
 * ⚠️ Číslo pre bod je `SLEEP_MIN_ZOOM`, nie vlastná pätnástka — keby sa prah niekedy hol,
 * hľadanie by ostalo pod ním a chyba by sa vrátila v tichosti.
 *
 * `type` vracia Mapy.com suggest (overené naživo 28. 8. na dotazoch „utulna", „Bratislava",
 * „Slovensko", „Hlavna 5 Kosice"): `poi` · `regional.address` · `regional.street` ·
 * `regional.municipality(_part)` · `regional.region` · `regional.country`. Mesto ostáva na 13
 * ako doteraz — kto hľadá Bratislavu, nechce ulicu; kraj a krajina idú ešte ďalej.
 */
const placeZoom = (type?: string): number => {
  if (!type) return 13;
  if (type === 'poi' || type.startsWith('regional.address') || type.startsWith('regional.street')) return SLEEP_MIN_ZOOM;
  if (type.startsWith('regional.municipality')) return 13;
  if (type.startsWith('regional.region')) return 9;
  if (type.startsWith('regional.country')) return 7;
  return 13;
};
// Overlaye majú default stav mimo poľa (pole je o TOM ČO existuje, nie o tom čo je dnes zapnuté).
// ⚠️ `poi` odtiaľto zmizol 21. 8. spolu s celou OSM vrstvou. 27. 8. sa vrátila jej ČASŤ ako
// `sleep` (spacie miesta) — pramene a lavičky tu naďalej nie sú, takže prepínač na ne by bol
// mŕtve tlačidlo. Pribudnú do dlaždíc ⇒ pribudne im vypínač, nie skôr.
// `vipers: true` — Matej si vrstvu vypýtal NA mapu, nie do ponuky. Zapnutá je
// bezpečná preto, že sa kreslí len pri oddialení (VIPER_MAX_ZOOM); pri práci
// s konkrétnou trasou zmizne sama.
// `threats: true` — upozornenia svorky sú dôvod, prečo vrstva zápisov existuje;
// vypínač je tu na to, aby si ich človek vedel odpratať, nie aby si ich musel
// hľadať.
const OVERLAY_DEFAULTS: Record<MapOverlayId, boolean> = { mine: false, names: false, vipers: true, threats: true, sleep: true, wish: true, vets: true };

// Satelit (aerial) má dlaždice len do z19 na SK / z13 vo svete (overené v Mapy.com API
// dokumentácii, spec-hmla.md bod 5 zadania) — nad tým dlaždica NEEXISTUJE a mapa sa vysype na
// prázdno. `maxNativeZoom` je štandardný Leaflet fix: nad hranicou sa nežiadajú nové dlaždice,
// posledná dostupná sa len roztiahne — vybrané NAMIESTO tvrdého zoom-clampu, lebo by inak
// používateľovi zamrzlo tlačidlo +/gesto priblíženia presne na hranici. Mapa dnes efektívne
// necháva max zoom na Leaflet defaulte z <TileLayer> (18), takže ide o poistku do budúcna
// (keby sa raz zvýšil), nie o opravu okamžite viditeľnej chyby.
const AERIAL_MAX_NATIVE_ZOOM = 19;

// Telemetria výpadku dlaždíc. Leaflet strieľa `tileerror` PER DLAŽDICU, takže pri vyčerpanej
// kvóte Mapy.com alebo referrer-locku by jedno otvorenie mapy poslalo desiatky až stovky
// eventov — z merania by sa stal spam a z PostHogu účet navyše. Zaujíma nás, ŽE vrstva padá,
// nie koľko štvorčekov: prvý pád danej vrstvy sa hlási hneď, ďalšie sa tichnú na minútu.
// ⚠️ `style` je NÁZOV štýlu (`outdoor`), NIE URL dlaždice — `mapyTiles()` má v query
// `apikey=`, takže poslať sem URL by vynieslo kľúč Mapy.com do PostHogu a cez
// `window.dataLayer` aj do GTM/GA4/Pixelu. Kľúč je síce v bundli tak či tak, ale
// rozposielať ho tretím stranám nemá dôvod.
const TILE_ERR_MUTE_MS = 60_000;
const tileErrLast = new Map<string, number>();
function trackTileError(style: string, layer: string) {
  const key = `${layer}:${style}`;
  const now = Date.now();
  const last = tileErrLast.get(key) ?? 0;
  if (now - last < TILE_ERR_MUTE_MS) return;
  tileErrLast.set(key, now);
  track('map_tile_error', { style, layer });
}

// Fade prahy zdieľané s <FogLayer/> DEFAULTS (fadeStart/fadeEnd) — spec §1 bod 4: podklad AJ
// hmla sa majú rozplývať SPOLU. FogLayer.tsx je mimo rozsahu tejto úlohy (viď zadanie, dotýkať sa
// smie len bod so zdieľaným metersPerPixel), takže hodnoty tu NIE sú importované, len ručne
// zosynchronizované — ak sa raz zmenia default v FogLayer.tsx, treba zmeniť aj tieto dve čísla.
const DOGYPT_FADE_START = 13;
const DOGYPT_FADE_END = 15;

// DOGYPT podklad = invert (spec-hmla.md §5) — DRUHÁ kópia tých istých dlaždíc vo vlastnom pane
// `fx` (zIndex 250: nad tilePane 200, pod overlayPane 400, teda pod markermi/trasami aj pod
// hmlou samotnou). CSS filter je NA PLNO stále, prelína sa VÝHRADNE opacitou vrstvy — priamo
// interpolovať invert() sa nedá (invert(0.5) je šedá kaša, overené v prototype). Rovnaké URL ako
// spodná (neupravená) vrstva — POZOR, toto NIE JE zadarmo cez browser cache (overené 22.8.2026:
// api.mapy.com neposiela Cache-Control/ETag/Expires na tile endpointe), takže bez `sw-maptiles.js`
// (viď public/, registrovaný v main.tsx) by táto vrstva sťahovala každú dlaždicu ešte raz z platenej
// API kvóty. Cache-vrstva je service-worker, nie tu — nemeň URL schému bez overenia dopadu na ňu.
function DogyptBaseLayer({ url, style }: { url: string; style: string }) {
  const map = useMap();

  useEffect(() => {
    if (!map.getPane('fx')) map.createPane('fx');
    const pane = map.getPane('fx')!;
    pane.style.zIndex = '250';
    pane.style.pointerEvents = 'none';
    pane.style.filter = 'invert(1) hue-rotate(180deg) saturate(0.15) brightness(0.69) contrast(.95)';

    // Dlaždica fx sa stiahne AŽ po načítaní tej istej dlaždice základnej vrstvy — súbežné
    // požiadavky na rovnakú URL cache mine (v appke nebeží sw-maptiles.js), takže inak ide
    // každá dlaždica po sieti 2×. Po načítaní base ju fx berie z cache prehliadača.
    const findBase = (): any => {
      let base: any = null;
      map.eachLayer((l: any) => { if (!base && l instanceof L.TileLayer && l.options.pane !== 'fx' && (l as any)._url === url) base = l; });
      return base;
    };
    const FxLayer = L.TileLayer.extend({
      createTile(this: any, coords: L.Coords, done: L.DoneCallback) {
        const img = document.createElement('img');
        img.alt = '';
        img.setAttribute('role', 'presentation');
        const finish = (err?: Error) => done(err, img);
        img.onload = () => finish();
        img.onerror = () => finish(new Error('tile'));
        const real = this.getTileUrl(coords);
        const base = findBase();
        const bt: HTMLImageElement | undefined = base?._tiles?.[base._tileCoordsToKey(coords)]?.el;
        if (bt && !bt.complete) {
          const go = () => { img.src = real; };
          bt.addEventListener('load', go, { once: true });
          bt.addEventListener('error', go, { once: true });
        } else {
          img.src = real;
        }
        return img;
      },
    });
    const layer = new (FxLayer as any)(url, { pane: 'fx', opacity: 0 }).addTo(map) as L.TileLayer;
    layer.on('tileerror', () => trackTileError(style, 'fx'));
    const applyFade = () => {
      const z = map.getZoom();
      const fade = DOGYPT_FADE_END <= DOGYPT_FADE_START
        ? (z >= DOGYPT_FADE_END ? 0 : 1)
        : 1 - Math.min(1, Math.max(0, (z - DOGYPT_FADE_START) / (DOGYPT_FADE_END - DOGYPT_FADE_START)));
      layer.setOpacity(fade);
    };
    applyFade();
    map.on('zoomend', applyFade);

    return () => {
      map.off('zoomend', applyFade);
      map.removeLayer(layer);
      // akceptačné kritérium (spec §10): prepnutie preč nesmie nechať zvyšok na mape. Leaflet
      // nemá verejné removePane, tak pane ostáva v DOM, ale prázdny a bez filtra — vizuálne aj
      // funkčne nulový, presne ako v prototype (`applyTreatment()`: `pane.style.filter = ''`).
      pane.style.filter = '';
    };
  }, [map, url]);

  return null;
}

// Rozbaľovací panel vrstiev — vygenerovaný z MAP_LAYERS (žiadne natvrdo napísané riadky).
// Vzor (trigger → backdrop → absolútny panel) je rovnaký ako TripTagsDropdown nižšie a
// IdentityVisibilityEye (PackProfile.tsx). Escape handler navyše — rovnaký vzor ako placeSug
// efekt v PackMap() (klik-mimo tam backdrop nemá, lebo prekrýva mapu; tu backdrop MÔŽE byť,
// panel je mimo mapy v ctlstacku).
function LayersPanel({
  mapBase,
  onBaseChange,
  overlayOn,
  onOverlayToggle,
  fogCtx,
}: {
  mapBase: MapBaseId;
  onBaseChange: (id: MapBaseId) => void;
  overlayOn: Record<MapOverlayId, boolean>;
  onOverlayToggle: (id: MapOverlayId) => void;
  fogCtx: MapLayerCtx;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  // Appka (9. 11. 2026): okno sa kreslí do `.trp-root` mimo vrstvy mapy (`.trp-mapfull` je stacking kontext z 0, takže z-index
  // okna vnútri neprebije Zoznam ani atribúciu) a polohu si berie z tlačidla. Web ostáva pri starom vykreslení.
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  useEffect(() => {
    if (!open || !APP_NEW) return;
    const place = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (r) setPos({ top: r.top, right: window.innerWidth - r.left + 10 });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const baseLayers = MAP_LAYERS.filter((l) => l.type === 'base');
  const overlayLayers = MAP_LAYERS.filter((l) => l.type === 'overlay');

  return (
    <div className="trp-layersdd">
      <button
        ref={btnRef}
        type="button"
        className={`trp-stylebtn${open ? ' on' : ''}${APP_NEW ? ' pk-b3 pk-b3--paper' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={t('pack.map.layersAriaLabel')}
        title={t('pack.map.layersAriaLabel')}
      >
        <img src={APP_NEW ? '/icons/sys/vrstvy.webp' : ICON('layers')} alt="" className={APP_NEW ? 'trp-sysico' : undefined} />
      </button>
      {open && (() => {
        const host = APP_NEW ? btnRef.current?.closest('.trp-root') : null;
        const content = (
        <>
          <span className="fixed inset-0" style={{ zIndex: host ? MAP_Z.popup - 1 : 40 }} onClick={() => setOpen(false)} aria-hidden />
          <div className="trp-layersdd-panel" style={APP_NEW ? !pos ? { visibility: 'hidden' } : { position: 'fixed', top: pos.top, right: pos.right, zIndex: MAP_Z.popup, maxHeight: `calc(100dvh - ${pos.top + 12}px)`, overflowY: 'auto' } : undefined}>
            <div className="trp-layersdd-group">
              <span className="trp-tagdd-eyebrow">{t('pack.map.layersBaseGroup')}</span>
              {baseLayers.map((layer) => {
                const reasonKey = layer.disabledReason?.(fogCtx) ?? null;
                const disabled = !!reasonKey;
                return (
                  <div key={layer.id}>
                    <label className={`trp-layersdd-row${disabled ? ' disabled' : ''}`}>
                      <input
                        type="radio"
                        name="trp-mapbase"
                        checked={mapBase === layer.id}
                        disabled={disabled}
                        onChange={() => onBaseChange(layer.id as MapBaseId)}
                      />
                      <span>{t(layer.labelKey)}</span>
                    </label>
                    {reasonKey && <p className="trp-layersdd-hint">{t(reasonKey)}</p>}
                  </div>
                );
              })}
            </div>
            <div className="trp-layersdd-group">
              <span className="trp-tagdd-eyebrow">{t('pack.map.layersOverlayGroup')}</span>
              {overlayLayers.map((layer) => {
                const reasonKey = layer.disabledReason?.(fogCtx) ?? null;
                const disabled = !!reasonKey;
                return (
                  <div key={layer.id}>
                    <label className={`trp-layersdd-row${disabled ? ' disabled' : ''}`}>
                      <input
                        type="checkbox"
                        checked={overlayOn[layer.id as MapOverlayId]}
                        disabled={disabled}
                        onChange={() => onOverlayToggle(layer.id as MapOverlayId)}
                      />
                      <span>{t(layer.labelKey)}</span>
                    </label>
                    {reasonKey && <p className="trp-layersdd-hint">{t(reasonKey)}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </>
        );
        return host ? createPortal(content, host) : content;
      })()}
    </div>
  );
}

// VÝBER KRAJINY — vlajka v rohu panela (Matej 2026-08-26: „vedľa filtru hore dajme ešte
// druhý filter, resp. vlajku").
//
// Prečo nie natívny <select> zmenšený na ikonku: natívny výber ukazuje presne ten text, ktorý
// nesie zvolená položka, takže buď je v tlačidle „🇸🇰 SK" (a nie je to ikonka), alebo je
// v zozname len holá vlajka (a nie je to zoznam). Panel je ten istý vzor ako pri tagoch —
// jedna trieda, jeden vzhľad, jedno správanie pri kliku vedľa.
function CountryFlagDropdown({
  countries,
  value,
  onPick,
}: {
  countries: string[];
  value: string;
  onPick: (c: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useExclusiveDropdown();
  // Jedna krajina = nie je z čoho vyberať. Tlačidlo, ktoré nič nemení, je horšie než žiadne.
  if (countries.length < 2) return null;
  return (
    <span className="trp-flagdd">
      <button
        type="button"
        className={`trp-greet-filter${value ? ' on' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={t('pack.map.country')}
        title={t('pack.map.country')}
      >
        <span className="trp-flagdd-face" aria-hidden>{value ? flagEmoji(value) : '🌍'}</span>
      </button>
      {open && (
        <>
          <span className="fixed inset-0" style={{ zIndex: 40 }} onClick={() => setOpen(false)} aria-hidden />
          <div className="trp-tagdd-panel trp-flagdd-panel">
            <span className="trp-tagdd-eyebrow">{t('pack.map.country')}</span>
            <button
              type="button"
              className={`trp-tagdd-row${value === '' ? ' on' : ''}`}
              onClick={() => { onPick(''); setOpen(false); }}
            >
              <span>🌍 {t('pack.map.all')}</span>
              {value === '' && <span aria-hidden>✓</span>}
            </button>
            {countries.map((c) => (
              <button
                key={c}
                type="button"
                className={`trp-tagdd-row${value === c ? ' on' : ''}`}
                onClick={() => { onPick(c); setOpen(false); }}
              >
                <span>{flagEmoji(c)} {c.toUpperCase()}</span>
                {value === c && <span aria-hidden>✓</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </span>
  );
}

// Tags multi-select dropdown pre top filter bar — presunuté z chip-riadku v ľavom paneli
// (Matej 2026-07-27). Vzor = IdentityVisibilityEye (PackProfile.tsx): trigger → backdrop →
// absolútne pozicovaný panel, klik na položku IBA toggle-ne (multi-select, panel sa
// nezatvára). Stav (heroTags/toggleTag) ostáva v PackMap, komponent je bezstavový wrapper.
function TripTagsDropdown({
  tags,
  onToggle,
  onClear,
}: {
  tags: Set<string>;
  onToggle: (tag: string) => void;
  onClear: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useExclusiveDropdown();
  const count = tags.size;

  return (
    <span className="relative inline-flex trp-tagdd-wrap">
      <button
        type="button"
        className={`trp-tagdd-btn${count > 0 ? ' on' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={t('pack.map.tagsAriaLabel')}
      >
        <span>{count > 0 ? t('pack.map.tagsCount', { n: count }) : t('pack.map.tags')}</span>
        <span className="trp-tagdd-chevron" aria-hidden>▾</span>
      </button>

      {open && (
        <>
          {/* Backdrop — klik mimo zatvára, aj natívne <select>-y pod panelom ostanú nedostupné. */}
          <span className="fixed inset-0" style={{ zIndex: 40 }} onClick={() => setOpen(false)} aria-hidden />
          <div className="trp-tagdd-panel">
            <span className="trp-tagdd-eyebrow">{t('pack.map.filterByTag')}</span>
            {TAG_VOCAB.map((tag) => {
              const on = tags.has(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  className={`trp-tagdd-row${on ? ' on' : ''}`}
                  onClick={() => onToggle(tag)}
                >
                  <span>{TAG_EMOJI[tag] ? `${TAG_EMOJI[tag]} ` : ''}{TAG_I18N[tag] ? t(TAG_I18N[tag]) : tag}</span>
                  {on && <span aria-hidden>✓</span>}
                </button>
              );
            })}
            {count > 0 && (
              <button type="button" className="trp-tagdd-clear" onClick={onClear}>{t('pack.map.clear')}</button>
            )}
          </div>
        </>
      )}
    </span>
  );
}

// ── NARAZ SMIE BYŤ OTVORENÁ JEDNA ROZBAĽOVAČKA (2026-08-26) ─────────────────────────────────
// Backdrop panelu leží na z-index 40, ale samotné tlačidlá stoja v .trp-topbar (700) a
// .trp-sidebar (20), teda NAD ním — klik na susednú rozbaľovačku ju preto otvoril bez toho, aby
// predošlú zatvoril, a v rade piatich filtrov viseli dva panely vedľa seba. Zdvihnúť backdrop
// nad chrome sa nedá: prekryl by aj vlastný panel. Rozbaľovačky si preto povedia, že sa otvára
// iná — jedna udalosť na dokumente, žiadny zdieľaný stav v PackMap (komponenty sú samostatné a
// stoja v dvoch rôznych vetvách stromu).
const DD_OPEN_EVENT = 'trp-dd-open';
let ddSeq = 0;
function useExclusiveDropdown(): [boolean, React.Dispatch<React.SetStateAction<boolean>>] {
  const idRef = useRef(0);
  if (!idRef.current) idRef.current = ++ddSeq;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onOther = (e: Event) => {
      if ((e as CustomEvent<number>).detail !== idRef.current) setOpen(false);
    };
    document.addEventListener(DD_OPEN_EVENT, onOther);
    return () => document.removeEventListener(DD_OPEN_EVENT, onOther);
  }, []);
  // Ohlasuje sa AŽ V EFEKTE, nie v handleri: dispatch vnútri setState updatera by v
  // StrictMode odišiel dvakrát a v budúcom React režime by to bol vedľajší účinok v renderi.
  useEffect(() => {
    if (open) document.dispatchEvent(new CustomEvent(DD_OPEN_EVENT, { detail: idRef.current }));
  }, [open]);
  return [open, setOpen];
}

// ── Jednovoľbová rozbaľovačka hlavičky — NÁROČNOSŤ a NÁVŠTEVNOSŤ (2026-08-26) ───────────────
// Nahrádza natívny <select>. Dva Matejove dôvody naraz, oba sa dali vyriešiť len takto:
//
//  1. „náročnosť nemá emoji… resp ikonky." Náročnosť ZNAČKU má — zelený kruh / žltý štvorec /
//     červený trojuholník (`DiffMark`), ten istý znak, aký nesie bod na mape aj pilulka na
//     fotke. `<option>` unesie výhradne text, takže natívny select ju vykresliť NEVIE; jediná
//     alternatíva by bola vymyslieť pre náročnosť tretiu reč (emoji) vedľa farby a tvaru.
//  2. „dropdowny treba zosúladiť — niektoré sú tmavé." Rozbaľovací zoznam natívneho selectu
//     kreslí PREHLIADAČ podľa `color-scheme`, nie stránka (index.html má natvrdo `dark`).
//     Vlastný panel tento spor nemá vôbec.
//
// ⚠️ TRIEDY SÚ `trp-tagdd-*`, teda tie isté, aké nesie filter tagov — zámerne. Bledá vetva pre
// ne už existuje (a od 26. 8. je BEZ kotvy na rodiča, práve preto, že presuny prvkov ju ticho
// zhadzovali). Vlastná sada tried by bola štvrtý vzhľad rozbaľovačky na jednej obrazovke.
function TripPickDropdown({ label, value, options, onPick, anyLabel, anyIcon, placeholder }: {
  label: string;
  value: string;
  options: { value: string; label: string; icon?: React.ReactNode }[];
  onPick: (v: string) => void;
  anyLabel: string;
  /** Značka pri „zrušiť filter" — krajina má pri „Všetko" glóbus a bez toho by sa pri
   *  výmene natívneho selectu za túto rozbaľovačku ticho stratil. */
  anyIcon?: React.ReactNode;
  /**
   * Čo stojí v tlačidle, kým nie je nič vybrané.
   * Na PC je to NÁZOV FILTRA (label) — rozbaľovačka stojí v rade sama a musí povedať, čoho sa
   * týka. V mobilnom paneli je nad ňou popisok, takže by sa ten istý text čítal dvakrát pod
   * sebou („KRAJINA / Krajina"); tam sa posiela anyLabel („Všetko"), presne ako to ukazoval
   * natívny select pred výmenou.
   */
  placeholder?: string;
}) {
  const [open, setOpen] = useExclusiveDropdown();
  const current = options.find((o) => o.value === value);
  return (
    <span className="relative inline-flex trp-pickdd-wrap">
      <button
        type="button"
        className={`trp-tagdd-btn${value ? ' on' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={label}
      >
        <span className="trp-pickdd-cur">{current ? current.icon : anyIcon}{current ? current.label : (placeholder ?? label)}</span>
        <span className="trp-tagdd-chevron" aria-hidden>▾</span>
      </button>
      {open && (
        <>
          {/* Backdrop — klik mimo zatvára. Rovnaký vzor ako TripTagsDropdown vyššie. */}
          <span className="fixed inset-0" style={{ zIndex: 40 }} onClick={() => setOpen(false)} aria-hidden />
          <div className="trp-tagdd-panel">
            <span className="trp-tagdd-eyebrow">{label}</span>
            {/* „Akákoľvek" = zrušenie filtra. V natívnom selecte to bola prvá <option> s
                prázdnou hodnotou; tu je to riadok, inak by sa filter nedal vypnúť. */}
            <button
              type="button"
              className={`trp-tagdd-row${value ? '' : ' on'}`}
              onClick={() => { onPick(''); setOpen(false); }}
            >
              <span className="trp-pickdd-item">{anyIcon}{anyLabel}</span>
              {!value && <span aria-hidden>✓</span>}
            </button>
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                className={`trp-tagdd-row${value === o.value ? ' on' : ''}`}
                onClick={() => { onPick(o.value); setOpen(false); }}
              >
                <span className="trp-pickdd-item">{o.icon}{o.label}</span>
                {value === o.value && <span aria-hidden>✓</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </span>
  );
}

/**
 * INFO BLOK NÁHĽADU /magnet — povie, čo je otvorené, čo nie a čo dá členstvo.
 * Matej 13. 10. 2026: *„info o 10 výletoch by som premiestnil dolu na pravú časť do červenejšieho
 * bloku… na šírku horných blokov a navu = celá šírka pravej časti a kľudne tam daj ikonku"*.
 * PC = `--dock` (dole nad lištou s CTA, šírka hornej lišty) · mobil = `--list` (vrch zoznamu,
 * na mobile pravá časť neexistuje). Jeden komponent, rozhoduje CSS.
 * Navyše „Skús pridať výlet" — sprievodca sa prejde celý, uloženie zastaví popup.
 */
function MagnetTripsInfo({ locked, onTryAdd, where }: {
  locked: number; onTryAdd: () => void; where: 'dock' | 'list';
}) {
  const t = useT();
  const tx = (k: string, fb: string, p?: Record<string, string | number>) => {
    const v = t(k, p); return v === k ? fb.replace(/\{(\w+)\}/g, (_, n) => String(p?.[n] ?? '')) : v;
  };
  // Výška bloku na PC → `--mg-dock-h`: o toľko sa zdvihnú ovládacie prvky a podpis mapy
  // (Mapy.com logo musí ostať vidno — licencia), inak by ich blok prekryl.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el || where !== 'dock' || typeof ResizeObserver === 'undefined') return;
    const root = el.closest('.trp-root') as HTMLElement | null; if (!root) return;
    const ro = new ResizeObserver(() => root.style.setProperty('--mg-dock-h', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty('--mg-dock-h'); };
  }, [where]);
  return (
    <div ref={ref} className={`trp-mginfo trp-mginfo--${where}`}>
      <MagnetAinubisBlock
        where={where}
        h={tx('magnet.ai.trips.h', '10 trips to taste')}
        p={tx('magnet.ai.trips.p', 'You can see the other {n}, but you can’t go in.', { n: locked })}
        extra={<>
          <button type="button" className="mgp-ai-chip" onClick={onTryAdd}>
            <img className="mgp-ink" src={ICON('plus')} alt="" />
            <span>{tx('magnet.pv.tryAdd', 'Try adding a trip')}</span>
          </button>
        </>}
      />
    </div>
  );
}


// Prežijú odmount PackMap (návrat z karty výletu), ale nie nové načítanie stránky. Na tom stojí poistka proti slučke nižšie.
let mapMountedInDocument = false;
let mlistScrollTop = 0;

export default function PackMap() {
  const t = useT();
  // Práva pawmata (B6/F4) — mapa má dva zápisy bez prvku: dlhé podržanie (značka)
  // a kreslenie trasy. Obidva sa pýtajú tu, `<RightGate>` obaľuje len tlačidlá.
  const dogRights = useMyDogRights();
  const { lang } = useLang();   // popisy výletov nesú DÁTA, nie i18n kľúče (viď tripText)
  const navigate = usePackNavigate();
  // NÁHĽAD PRE /magnet (12. 10. 2026) — `null` = bežná appka, nič z toho dole sa nespustí.
  const mg = useMagnetPreview();
  const [searchParams, setSearchParams] = useSearchParams();
  // issue #35: `/pack/add/trip` mountuje TÚ ISTÚ stránku ako `/pack/map` — ADD flow je overlay nad
  // živou mapou, nie samostatná obrazovka. Pathname rozhoduje, či sa formulár otvorí pri mounte.
  const onAddRoute = useLocation().pathname.startsWith('/pack/add');
  // V náhľade je návštevník ANONYM: `usePackIdentity` by ho poslal na /login, preto sa nevolá.
  // `mg` je za celý život komponentu konštantné (daje ho obal routy), takže poradie hookov sa nemení.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const id: PackIdentity = mg ? MAGNET_IDENTITY : usePackIdentity();
  const [levelPanelOpen, setLevelPanelOpen] = useState(false);

  /**
   * REVEAL PO ZAPÍSANÍ VÝLETU — dáta sa zachytávajú v momente odoslania, lebo `levelInfo`
   * sa v tej chvíli ešte neprepočítal (setState je asynchrónny a `profile` visí na
   * `walkedIds`/`localTrails`). Preto sa tu drží LEN stav PRED zápisom a rozpad za ten jeden
   * výlet; level PO zápise si reveal berie z aktuálneho `levelInfo` pri renderi, teda z tej
   * istej funkcie, ktorá kŕmi hlavičku mapy. Dva rôzne výpočty by dali dve rôzne čísla.
   */
  const [reveal, setReveal] = useState<{
    tripName: string; tripMeta: string; tripStats?: TripStat[]; tripPhoto?: string | null;
    points: TripPointsResult; levelBefore: LevelProgress;
    /** len DEV náhľad — v reálnom zápise je level PO vždy aktuálny `levelInfo` */
    levelAfter?: LevelProgress;
    /** id výletu — reveal z neho vie ponúknuť dopísanie konceptu (a nič iné) */
    tripId?: string;
    /** i18n kľúče polí, ktoré výletu chýbajú do zverejnenia; prázdne = ide von hneď */
    draftMissing?: string[];
    /** neprázdne = reveal PLÁNU (body sú odhad, level sa nehýbe) — viď `openPlanRevealFor` */
    plan?: { whenLine: string };
    /** ✓ z karty: po zavretí ostáva človek na mieste, sprievodca sa neotvára */
    fromCard?: boolean;
  } | null>(null);

  /**
   * DEV NÁHĽAD REVEALU — tri režimy, aby sa dali porovnať vedľa seba:
   *   `?reveal=plain` — bežný zisk bez levelu (to, čo človek uvidí zakaždým)
   *   `?reveal=demo`  — level up VNÚTRI pásma (9 → … nie, 7 → 8: farba sa nemení)
   *   `?reveal=tier`  — level up so ZMENOU PÁSMA (9 → 10, Zlato → Karneol)
   *
   * Bez neho sa reveal dá vidieť len prejdením celého päťkrokového sprievodcu vrátane
   * kreslenia trasy, takže každé ladenie animácie stálo dve minúty klikania. Scéna trvá
   * 5,6 s a ladí sa po desatinách — to sa inak overiť nedá.
   *
   * ⚠️ Do produkčného buildu sa to nedostane: `import.meta.env.DEV` je vo `vite build`
   *    `false`, takže vetva je mŕtva a tree-shaking ju odstráni (rovnaká stráž ako
   *    `devMockDogs.ts`).
   */
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const want = new URLSearchParams(location.search).get('reveal');
    if (!want) return;
    // Level up sa nedá nasimulovať posunom PRED, keď je účet na leveli 1 (nižšie sa nedá).
    // Preto sa v náhľade podstrkuje aj level PO — v reálnom zápise sa berie z `levelInfo`.
    openDemoReveal(want);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Spúšťač DEV náhľadu. Vystavuje sa aj na `window.__revealDemo('tier')`, aby sa scéna dala
   * pustiť BEZ reloadu — inak sa nedá odfotiť konkrétny okamih: čas medzi navigáciou a prvým
   * príkazom nie je merateľný a 5,6-sekundová scéna medzitým dobehne.
   */
  const openDemoReveal = (want: string) => {
    const at = (lv: number) => levelProgress(levelThreshold(lv) + 12);
    const before = want === 'tier' ? at(9) : at(7);
    const after = want === 'plain' || want === 'plan' ? before : (want === 'tier' ? at(10) : at(8));
    setReveal({
      tripName: 'Kopaničky okruh',
      tripMeta: '4,5 km · 180 m ↑ · Strážovské vrchy',
      tripPhoto: null,
      points: calculateTripPoints({
        kind: 'trail', km: 5, ascentM: 180, added: true, walked: true,
        newRange: true, rated: true,
      }),
      levelBefore: before,
      levelAfter: after,
      // `?reveal=draft` — náhľad správy o koncepte. Bez neho sa dá uvidieť jedine zapísaním
      // neúplného výletu, teda prejdením celého sprievodcu vrátane kreslenia trasy.
      draftMissing: want === 'draft' ? ['pack.addTrip.field.diff', 'pack.addTrip.field.crowd'] : [],
      tripId: want === 'draft' ? 'demo-draft' : undefined,
      // `?reveal=plan` — odozva po NAPLÁNOVANÍ. Inak sa dá uvidieť jedine prejdením celého
      // sprievodcu vrátane kreslenia trasy, a to je pri ladení textu dve minúty klikania.
      ...(want === 'plan' ? { plan: { whenLine: t('pack.reveal.plan.inDaysFew', { n: 3 }) } } : {}),
    });
  };

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __revealDemo?: (m: string) => void }).__revealDemo = (m: string) => {
      setReveal(null);
      window.setTimeout(() => openDemoReveal(m), 50);
    };
    // DEV náhľad panela značky bez klikania do mapy: `__noteDemo('warning', 'wildlife')`.
    (window as unknown as { __noteDemo?: (g: NoteGroup, k?: NoteKind) => void }).__noteDemo = (g, k) => {
      setNoteDraft({ lat: 48.6, lon: 17.9, group: g, kind: k ?? GROUP_KINDS[g][0], disease: null, radiusM: defaultRadius(k ?? GROUP_KINDS[g][0]), pinnedSlug: null });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { toast } = useToast();

  const [hoverId, setHoverId] = useState<string | null>(null);
  // Matej 2026-07-31: „pri dotyku myšou trasa vybledne aby bolo vidno turistické značenie farby".
  // Vlastný stav vedľa hoverId zámerne — hoverId plní aj ĽAVÝ ZOZNAM a markery, kde je hover
  // pomôcka na NÁJDENIE trasy (tam musí ostať zlatá). Vybledne len to, na čom reálne stojí myš.
  const [lineHoverId, setLineHoverId] = useState<string | null>(null);
  const [heroDiff, setHeroDiff] = useState<'' | 'Easy' | 'Moderate' | 'Hard' | 'Odyssey'>('');
  const [heroCrowd, setHeroCrowd] = useState<'' | 'Pokojné' | 'Rušné' | 'Ľudoprázdne'>('');
  // ⚠️ HODNOTY = ID KATEGÓRIÍ (2026-08-27), nie staré aktivity. Zoznam bol do 27. 8. napísaný
  // ručne a chýbali v ňom `journey` aj `explore` — dve zo siedmich aktivít sa teda cez typ
  // nedali ani vybrať. Dnes ho drží `TripCategoryId`, takže pribudnutá kategória tu nemá kde
  // vypadnúť.
  const [heroAct, setHeroAct] = useState<'' | TripCategoryId>('');
  const [heroMacroRegion, setHeroMacroRegion] = useState<'' | 'West' | 'Center' | 'East'>('');
  const [selectedCountry, setSelectedCountry] = useState<string>('');  // '' = všetky krajiny
  const [heroTags, setHeroTags] = useState<Set<string>>(new Set());
  // Matej 2026-07-23: mapa sa má pri načítaní ukázať tak, aby bolo vidno CELÉ Slovensko (nie len
  // nahustené výlety na západe) → východiskový fit = SVK_BORDER. Výber tripu prepne na jeho trasu.
  const [heroBounds, setHeroBounds] = useState<LatLngTuple[]>(SVK_BORDER);
  // Výrez, na ktorý sa mapa vracia zo zatvoreného detailu (FitBounds `view`). Na PC ho drží ref
  // pri otvorení detailu, na mobile príde zo sessionStorage po návrate z článku.
  const [restoreView, setRestoreView] = useState<MapView | null>(takeReturnView);
  const viewBeforeDetailRef = useRef<MapView | null>(null);
  const [photoIdx, setPhotoIdx] = useState<Record<string, number>>({});
  const heroCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  // `selectTrail` je definovaný až za skorým returnom a mení identitu — vrstva trás (`TrailsLayer`, memo) ho berie cez ref.
  const selectTrailRef = useRef<(tr: HeroTrail) => void>(() => {});

  // bod 5 side-effect: sessionStorage mirror (tripShared) — expand teraz unmountne tento
  // komponent (navigate na PackTripArticle), tak fav/walked musí prežiť mount/unmount v
  // rámci tej istej browser session (žiadna Supabase perzistencia, viď tripShared komentár).
  const [favIds, setFavIds] = useState<Set<string>>(() => readFavIds());
  // V náhľade /magnet = Matejove skutočné výlety (snímka), nie úložisko návštevníka.
  const [walkedIds, setWalkedIds] = useState<Set<string>>(() => {
    if (mg) return new Set(MAGNET_FOUNDER.walked);
    ensureWalkedSeeded(DEFAULT_WALKED_IDS); return readWalkedIds();
  });
  // Prejdený výlet sa ruší až po otázke (UnwalkConfirm, Matej 5. 10. 2026) — pilulka na karte
  // aj v detaile ho predtým zhodila jedným klikom aj s bodmi a km.
  const [unwalk, setUnwalk] = useState<HeroTrail | null>(null);
  useEffect(() => { writeFavIds(favIds); }, [favIds]);
  // V náhľade sa výklad do úložiska návštevníka NEZAPISUJE (inak by si odniesol Matejove výlety).
  useEffect(() => { if (!mg) writeWalkedIds(walkedIds); }, [walkedIds]); // eslint-disable-line react-hooks/exhaustive-deps

  // ✓ NA TRASE ZALOŽÍ AJ RIADOK V MY TRIPS (2026-09-16). Zápis prejdenej trasy prešiel
  // (`trip_walked` → 201), hlavička PÚTNIK aj ŠTATISTIKY reagovali — ale zoznam MY TRIPS
  // číta `triplist`, a do toho ✓ nezapisovalo nič. Vlastný zápis výletu si ho zakladá sám
  // od 26. 8. 2026; toto je tá druhá cesta, ktorá sa vtedy neurobila.
  //
  // ⚠️ Beží ako ROZDIEL voči predošlej množine, nie nad celou. Nad celou by prvý priebeh po
  // mounte vzkriesil aj to, čo `deletePlannedTrip` práve zmazalo — a vyzeralo by to ako
  // „zmazanie sa neuložilo". `null` = ešte sme nemerali, teda mount: vtedy sa nezakladá nič,
  // históriu doliečuje `seedTriplistFromWalked` v tripliste.
  // ⚠️ `ensureMyTrip`, nie `upsertMyTrip` — otvorený výlet s dátumom a partiou sa ✓ nesmie
  // prepísať na solo/closed.
  const prevWalkedRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const prev = prevWalkedRef.current;
    prevWalkedRef.current = new Set(walkedIds);
    if (!prev || mg) return;
    for (const tid of walkedIds) if (!prev.has(tid)) ensureMyTrip(tid);
  }, [walkedIds]);

  const [placeQuery, setPlaceQuery] = useState('');
  // ZOZNAM VÝLETOV hľadá VÝLET, nie miesto (Matej 13. 12. 2026: *„ano“* k „pole v zozname Výletov hľadá miesto — prerobiť?“).
  // Platí len pod Marketovou hlavičkou (`BAZAAR_ON`) v pohľade zoznam a rovine Výlety; mapa a ostatné roviny hľadajú miesto ďalej.
  const [tripQuery, setTripQuery] = useState('');
  // Appka: pole hľadania sa otvára lupou vedľa fotky a na ten čas nahradí prepínač Výlety / Podujatia.
  const [mSearchOpen, setMSearchOpen] = useState(false);
  // HLAVIČKA A (Matej 13. 12. 2026: *„dajme A“*): rovina je pilulka ▾, výber 2×2 sa rozbalí ako závoj nad všetkým. Len DEV.
  const [planeOpen, setPlaneOpen] = useState(false);
  const [placeSug, setPlaceSug] = useState<PlaceSug[]>([]);
  /**
   * 🔴 HĽADANIE MLČALO PRI NULE (audit `/map`, opravené 17. 9. 2026). Ponuka sa
   * kreslila len pri `placeSug.length > 0`, takže dotaz bez výsledku vyzeral presne
   * ako dotaz, ktorý sa ešte nenačítal — človek nevedel, či má čakať, alebo písať inak.
   * ⚠️ `false` pri SIEŤOVEJ chybe: „nič sa nenašlo" by o nenájdenom mieste klamalo.
   * Mlčanie pri výpadku je menšie zlo než nepravda.
   */
  const [placeEmpty, setPlaceEmpty] = useState(false);
  // naposledy vybraný návrh (viď guard v suggest efekte) + wrapper na klik-mimo
  const pickedPlaceRef = useRef('');
  const placeBoxRef = useRef<HTMLDivElement | null>(null);
  /** Box hľadania v MOBILNEJ hlavičke — klik doň nesmie ponuku zavrieť ako „klik mimo". */
  const mPlaceBoxRef = useRef<HTMLDivElement | null>(null);
  const [mapTarget, setMapTarget] = useState<FlyTarget | null>(null);
  // Vrstvy mapy (integračná vlna, spec-hmla.md) — PODKLAD je vždy práve jeden (`mapBase`),
  // OVERLAYE sa dajú kombinovať (`overlayOn`). Panel, ktorý toto ovláda, sa generuje z
  // MAP_LAYERS (viď definícia vyššie), nie z tohto stavu.
  const [mapBase, setMapBase] = useState<MapBaseId>('outdoor');
  // Matej 2026-08-04 (doslova): „pri DOGYPT zobrazení bude vidno iba hmla a svetelné meče bez
  // legiend, ikoniek, čísel... iba vizuál, žiadne písmo ani vysvetlivky". JEDNA odvodená
  // podmienka namiesto desiatich roztrúsených ternárnych operátorov — všetko, čo v DOGYPT
  // podklade skrýva text/číslo/piktogram (trip markery, POI, popisky, mierka), sa gatuje TOUTO
  // premennou, nie porovnaním `mapBase === 'dogypt'` na každom mieste zvlášť.
  const isCleanMode = mapBase === 'dogypt';
  const [overlayOn, setOverlayOn] = useState<Record<MapOverlayId, boolean>>(OVERLAY_DEFAULTS);
  const toggleOverlay = useCallback((id: MapOverlayId) => {
    setOverlayOn((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);
  // Hmla (spec-hmla.md) — geometria je VÝHRADNE z potvrdeného prejdenia (viď useFogSource
  // komentár), nikdy z allTrails. `source` sa tu nepoužíva (dev-fallback beží ticho na pozadí),
  // je v hooku hlavne na debug/console warny.
  const fog = useFogSource();
  // Matej 2026-08-04 (spresnenie): „nie všetky magistrály v svetelnom meči, iba SNP a poloniny —
  // ostatné až keď prejdú Dogypťania!" — DOGYPT čistý vizuál kreslí VÝHRADNE trasy s potvrdeným
  // prejdením, presne tú istú množinu, z ktorej sa skladá hmla (fog.trails). Platí to pre
  // magistrály AJ bežné trasy rovnako — jedna množina pre hmlu aj pre čiary, žiadne dve pravidlá.
  const walkedTrailIds = useMemo(() => new Set(fog.trails.map((t) => t.id)), [fog.trails]);
  const [locating, setLocating] = useState(false);
  // Poloha z posledného zamerania (terč) — bod ostáva na mape, kým človek nezamerá znova alebo neodíde.
  const [userPos, setUserPos] = useState<[number, number] | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  // TRIPSTATS Slice A (bod 3) — fallback flyTo target keď ?add= príde skôr, než leafletMapRef
  // stihne mount (MapRefBridge onReady ho skonzumuje pri domountovaní mapy).
  const pendingFlyRef = useRef<LatLngTuple | null>(null);

  // bod 4 — .trp-sidebar má teraz 3 stavy: LIST (default) / inline DETAIL (inlineDetailId) /
  // ADD setup (addOpen). Desktop-only — mobile skrýva .trp-sidebar celý (bod 5).
  const [inlineDetailId, setInlineDetailId] = useState<string | null>(null);

  // ADD TRIP flow (krok 9, plany/zadanie-addtrip-flow-2026-07-27.md §15 bod 8) — vstupný popup
  // (AddTripEntry) → AddTripLog. Ten formulár si drží vlastný interný state
  // (name/geometry/photos/…), Portal drží len KTORÝ je otvorený + chybu zápisu + mobile
  // map-reveal toggle.
  // ⚠️ Vetvy boli pôvodne DVE (`AddTripPlan` + `AddTripLog`). Plánovanie sa presťahovalo
  // do `AddTripLog` (má `mode` aj pole viditeľnosti), `AddTripPlan.tsx` bol 16. 9. 2026
  // zmazaný ako mŕtvy — archív: tag `archiv/addtripplan-2026-09-16`.
  // Rozcestník `+` sa otvára buď celý ('kind'), alebo rovno na druhej úrovni ('event') —
  // vchod „pridať" v podujatiach už vie, že ide o podujatie (Matej 5. 10. 2026: „má otvoriť
  // to, čo otvorí to tlačidlo = rovno na vec").
  const [addEntryOpen, setAddEntryOpen] = useState<false | 'kind' | 'event'>(false);
  const [addFlow, setAddFlow] = useState<TripState | null>(null);
  // Sprievodcu (najťažší kus mapy) dotiahni potichu, až keď je mapa vykreslená a prehliadač
  // nemá čo robiť — prvé ťuknutie na VÝLET potom nečaká na sieť. Panel „+" žije v lište
  // (PackLayout), takže jeho otvorenie sa tu nedá zachytiť; rovnaký vzor ako `loadAddTripEntry`.
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const id = w.requestIdleCallback ? w.requestIdleCallback(() => { void loadAddTripLog(); }, { timeout: 6000 }) : window.setTimeout(() => { void loadAddTripLog(); }, 3000);
    return () => { if (w.cancelIdleCallback) w.cancelIdleCallback(id); else window.clearTimeout(id); };
  }, []);
  // EVENT flow (krok 3 zadania-eventy) — rovnaký vzor ako addFlow, drží len origin ('own'/'tip');
  // formulár samotný (AddEvent) si drží vlastný interný state.
  const [addEventFlow, setAddEventFlow] = useState<'own' | 'tip' | null>(null);
  // CHYBA PRI UKLADANÍ (plné úložisko zariadenia pri fotkách). Do 26. 9. 2026 tu bol stav,
  // ktorý sa nastavoval, ale NIKDE sa nevykreslil — výlet bez fotiek alebo neuložený výlet
  // prešiel ticho. Hláška ide odteraz rovno do toastu, ten je vidno nad sprievodcom aj po
  // jeho zatvorení.
  const reportAddError = (msg: string) => { if (msg) toast({ description: msg }); };

  // ── ZÁPISY DO MAPY (2026-08-20) ────────────────────────────────────────────
  // `mapInstance` je STATE, nie ref: `useLongPressPoint` musí prihlásiť listenery
  // až keď mapa reálne existuje, a ref zmenu nevyrenderuje. `leafletMapRef` ostáva
  // nedotknutý — používajú ho GeometryPicker/AddEvent imperatívne.
  const dateLocale = intlLocale(lang);
  const [mapInstance, setMapInstance] = useState<L.Map | null>(null);
  const mapNotesLive = useMapNotes(true, { bounded: true }); // B2: len výrez mapy + rezerva (setView)
  // NÁHĽAD /magnet = MAKETA: značky sa len čítajú. Pridanie dostane lokálne id (zhrnutie v skúšobnom
  // zápise), mazanie a hlasovanie sú naprázdno — do DB z náhľadu nejde nič (Matej 13. 10. 2026:
  // *„uisti sa, že je to len maketa a prototyp — nie naše živé dáta"*).
  const mapNotes = useMemo(() => (mg ? {
    ...mapNotesLive,
    add: async () => `mg-${Date.now()}`,
    remove: async () => {},
    vote: async () => {},
  } as unknown as typeof mapNotesLive : mapNotesLive), [mapNotesLive, mg]);
  // PRIANIA (BUDDY krok 2) — načítané raz, po každom zápise znova (vzor useMapNotes).
  const [wishes, setWishes] = useState<WishPin[]>([]);
  const reloadWishes = useCallback(() => {
    // Na LIVE do FLIPu tabuľky nie sú — bez prepínača 404 pri každom otvorení mapy.
    if (!WISHES_LIVE) return;
    // Priania z posledného otvorenia sú na mape hneď; rovnaká odpoveď servera nekreslí znova.
    void readStoredWishPins().then((stored) => { if (stored?.length) setWishes((prev) => (prev.length ? prev : stored)); });
    fetchWishPins()
      .then((next) => setWishes((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next)))
      .catch(() => { /* bez prianí mapa žije ďalej */ });
  }, []);
  useEffect(() => { reloadWishes(); }, [reloadWishes]);
  const [wishFlow, setWishFlow] = useState(false);
  // „Uložiť" na mieste mapy (útulňa, prameň… — `geo/PlaceSheet.tsx`, 31. 10. 2026) = TRIPWISH
  // s vopred vyplneným miestom (lock architektura-pack §4.2 🔖: miesto bez výletu → TRIPWISH).
  // Udalosťou, nie propom: miesto otvára `PoiLayer` vnútri mapy, tok prania žije tu.
  const [wishPlace, setWishPlace] = useState<{ name: string; lat: number; lon: number } | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ name: string; lat: number; lon: number }>).detail;
      if (!d) return;
      setWishPlace(d);
      setWishFlow(true);
    };
    window.addEventListener(WISH_PLACE_EVENT, on);
    return () => window.removeEventListener(WISH_PLACE_EVENT, on);
  }, []);
  // ŽIVOT PRIANIA (26. 9. 2026) — otázka AINUBISA nad mapou (`WishAsk.tsx`). Dva zdroje:
  // upozornenie z NOS (`?wish=&ask=`) a zapísaný výlet blízko môjho prania (D1). D1 čaká,
  // kým sa zavrie odmena výletu — dve oslavy naraz by sa prekrikovali.
  const [wishAsk, setWishAsk] = useState<WishAskReq | null>(null);
  const [wishMatch, setWishMatch] = useState<WishAskReq | null>(null);
  const [wishDraft, setWishDraft] = useState<WishDraftPoint>(null);
  // `kind` aj `radiusM` sú v drafte (nie vnútri panela) zámerne: obe sa kreslia
  // na MAPE — emoji v trojuholníku a kruh polomeru — a mapa žije v inom strome
  // než formulár. Kým bola skupina upozornení jednou kresbou bez kruhu, stačilo
  // to držať v paneli.
  const [noteDraft, setNoteDraft] = useState<{ lat: number; lon: number; group: NoteGroup; kind: NoteKind; disease: TickDisease | null; radiusM: number | null; pinnedSlug: string | null } | null>(null);
  // Výzva „priblíž si mapu" nesie POLOHU KLIKU, nie len príznak — kreslí sa na
  // tom pixeli, kam človek klikol (Matej 2026-08-21). `null` = nekreslí sa.
  const [noteTooFar, setNoteTooFar] = useState<{ x: number; y: number } | null>(null);
  const tooFarTimer = useRef<number | null>(null);
  /** Jedno miesto na zobrazenie výzvy — volajú ho všetky tri vstupy (klik, podržanie, pravý klik). */
  const showTooFar = useCallback((x: number, y: number) => {
    setNoteTooFar({ x, y });
    if (tooFarTimer.current !== null) window.clearTimeout(tooFarTimer.current);
    tooFarTimer.current = window.setTimeout(() => { setNoteTooFar(null); tooFarTimer.current = null; }, 2600);
  }, []);
  // Bez tohto by po odchode zo stránky bežal `setState` nad odmountovaným stromom.
  useEffect(() => () => { if (tooFarTimer.current !== null) window.clearTimeout(tooFarTimer.current); }, []);
  // POMALÁ CESTA: typ je vybraný z palety a čaká sa, kde človek klikne na mape.
  const [notePlacing, setNotePlacing] = useState<NoteGroup | null>(null);
  /**
   * DRUH VYBRANÝ EŠTE PRED ŤUKNUTÍM DO MAPY (Matej 2026-08-23: „človek nevie čo môže označiť,
   * nevidí možnosti… musia byť ihneď viditeľné nie schované že najprv vyber bod a potom tam
   * daj niečo čo ani nevieš čo je").
   *
   * Krok 2 sprievodcu sa pýtal „bolo tam nebezpečenstvo?" a ponúkal jediné tlačidlo OZNAČ NA
   * MAPE. Deväť druhov hrozby sa ukázalo až v paneli PO umiestnení bodu, takže človek
   * potvrdzoval miesto pre niečo, čo ešte nevidel. Odteraz si vyberie druh a až potom ťuká.
   *
   * ⚠️ Samostatný stav, nie rozšírenie `notePlacing` na objekt: `notePlacing` sa číta na
   * šiestich miestach ako „prebieha umiestňovanie" (zámok obrazovky, kurzor, lišta) a tie
   * o druh nestoja. `null` = ber prvý druh skupiny, teda pôvodné správanie.
   */
  const [placingKind, setPlacingKind] = useState<NoteKind | null>(null);
  const [noteZoom, setNoteZoom] = useState(0);
  /** Diaľka (celé krajiny): len hranice, vlajky, SOS a poloha — viď `MAP_NEAR_ZOOM`. 0 = mapa ešte nehlásila zoom. */
  const mapFar = noteZoom > 0 && noteZoom < MAP_NEAR_ZOOM;
  /** Pod `MAP_LAYERS_ZOOM` ešte len vlajky a vretenice — veterinári, upozornenia a priania prídu až potom. */
  const mapNoLayers = noteZoom > 0 && noteZoom < MAP_LAYERS_ZOOM;

  // Priblíženie ako STATE, nech lišta „ukáž miesto" vie prepnúť text na „priblíž
  // si mapu" v tej chvíli, keď človek odzoomuje — nie až po kliknutí naprázdno.
  useEffect(() => {
    if (!mapInstance) return;
    const sync = () => setNoteZoom(mapInstance.getZoom());
    sync();
    mapInstance.on('zoomend', sync);
    return () => { mapInstance.off('zoomend', sync); };
  }, [mapInstance]);
  // PRESNÁ STOPA (26. 9. 2026) — mapa sa otvára so zriedenou čiarou (10 m); od priblíženia 13,
  // kde je 10 m už ~1 px, a pri vybranom výlete sa dotiahne plná. Viď src/data/trailPaths.ts.
  const trailPaths = useTrailPaths(noteZoom >= 13 || !!inlineDetailId);
  // NÁHĽAD /magnet: otvorený panel „Vyraziť na miesto" z detailu výletu zdarma.
  const [mgGoId, setMgGoId] = useState<string | null>(null);

  /**
   * Položí značku a odpanuje mapu tak, aby ostala NAD panelom.
   *
   * Toto je jadro opravy zamietnutého UX: bez posunu by značka pri kliknutí do
   * dolnej tretiny obrazovky skončila pod formulárom a človek by potvrdzoval
   * miesto, ktoré nevidí.
   */
  const placeNote = (group: NoteGroup, lat: number, lon: number, kindOverride?: NoteKind | null) => {
    if (mg && !addFlow) { mg.lock('action'); return; } // značka mimo skúšobného zápisu = len pre členov
    const kind = kindOverride ?? GROUP_KINDS[group][0];
    setNoteTooFar(null);
    setNotePlacing(null);
    setPlacingKind(null);
    // Pripnutie je VÝNIMKA, nie väzba (viď mapNotesGeo.ts): väčšinu práce spraví
    // geometria pri čítaní, toto len podchytí prípad, keď zápis vznikol
    // s konkrétnym výletom na mysli.
    setNoteDraft({ lat, lon, group, kind, disease: null, radiusM: defaultRadius(kind), pinnedSlug: nearestTrailId(lat, lon, kind, allTrails) });
    const map = mapInstance;
    if (!map) return;
    const pt = map.latLngToContainerPoint([lat, lon]);
    const safeY = map.getSize().y - notePanelH() - 40;
    /* ── V SPRIEVODCOVI VÝLETU SA ZNAČKA CENTRUJE DO VÝSEKU MAPY (Matej 22. 11. 2026: „po kliku by sa
       mal okruh nebezpečenstva centrovať v hornej časti obrazovky vo výseku pri mape, aktuálne ho
       zakryje spodný panel… musíme robiť pohyby po mape, aby sme to vôbec videli“). Výsek = medzi
       spodkom AINUBISovej bubliny a hornou hranou panela; keď sa okruh nezmestí, mapa oddiali. */
    if (addFlow) {
      const box = map.getContainer().getBoundingClientRect();
      const guide = document.querySelector('.ang-wrap .ang-bar')?.getBoundingClientRect();
      const top = Math.max(0, (guide ? guide.bottom - box.top : 0) + 8);
      const bottom = Math.max(top + 80, map.getSize().y - notePanelH() - 8);
      const r = defaultRadius(kind);
      if (r) {
        const fitPx = (bottom - top) / 2 - 16;
        const edge = map.latLngToContainerPoint(L.latLng(lat, lon).toBounds(r * 2).getNorthEast());
        const rPx = Math.abs(edge.y - pt.y);
        if (rPx > fitPx && fitPx > 0) {
          const z = map.getZoom() - Math.ceil(Math.log2(rPx / fitPx));
          map.setZoom(Math.max(z, TRIP_HOLD_MIN_ZOOM), { animate: false });
        }
      }
      const p2 = map.latLngToContainerPoint([lat, lon]);
      map.panBy([p2.x - map.getSize().x / 2, p2.y - (top + bottom) / 2], { animate: true, duration: 0.35 });
      return;
    }
    if (pt.y > safeY) map.panBy([0, pt.y - safeY], { animate: true, duration: 0.35 });
  };

  const addBusy = addEntryOpen || addFlow !== null || addEventFlow !== null;
  const noteBusy = !!noteDraft || addBusy;

  // ── ZÁMOK OBRAZOVKY (Matej 2026-08-22, LOCK §2.2b zadania-mapa-composer) ──
  // „ihneď po PRVOM dlhom stlačení sa musí obrazovka locknúť do stavu vpisovania výletov."
  // Preto tu nie je len addBusy: zámok zapína už `notePlacing` (typ vybraný, čaká sa na klik do mapy) — teda naozaj prvý krok
  // pridávania čohokoľvek, nie až otvorený formulár.
  // Celý účinok je v CSS pri `body.trp-draw-lock` (jedna trieda, jedno miesto). Únik nesie
  // každý panel sám (× / Zrušiť) — režim bez východu je pasca, nie sústredenie.
  // PRIANIE (Matej 24. 9. 2026 večer: „možno pri tom zmizne z obrazovky všetko ako pri
  // klasickom písaní tripu? zmizne aj horný nav aj bočný okraj") — ten istý zámok, nie závoj.
  // Otázky AINUBISA o prianí (WishAsk) rovnako; D1 až po zavretí odmeny.
  const wishLock = wishFlow || !!wishAsk || (!!wishMatch && !reveal);
  // 🔴 PANEL `+` (addEntryOpen) ZÁMOK NEZAPÍNA (27. 9. 2026). Panel sa vysúva zo spodnej lišty
  //    a šírku aj polohu berie z nej (`--pack-nav-half`/`--pack-nav-bottom`, AddTripEntry).
  //    Zámok lištu skryje → ResizeObserver nahlási 0 px → panel mal 36 px a stál NAD oknom.
  //    Matej: „pri kliknutí na pridať podujatie sa nič nedeje, obraz stmavne". Zamyká až tok.
  const drawLock = !!noteDraft || addFlow !== null || addEventFlow !== null
    || notePlacing !== null || wishLock;
  useEffect(() => {
    if (!drawLock) return;
    document.body.classList.add('trp-draw-lock');
    // Upratané aj pri odchode zo stránky uprostred pridávania — trieda žije na <body>, teda
    // mimo tohto stromu, a bez cleanupu by ostala visieť na celom /packu.
    return () => document.body.classList.remove('trp-draw-lock');
  }, [drawLock]);

  // ⛔ RÝCHLA CESTA (dlhé podržanie → paleta pri prste) ZRUŠENÁ 3. 10. 2026. Matej: *„tento
  // panel by som úplne zrušil spolu s dlhým podržaním a ikonkou + pri šípke… a nechal to len
  // konkrétnym klikom cez akčné stredové tlačítko = žiadny panel netreba"*. Zápis odkazu,
  // výletu aj podujatia ide výhradne cez `+` v lište (createRegistry) → typ → klik do mapy.
  // Nevracaj gesto ani plusko pri kurzore bez jeho slova — súperili o tú istú úlohu s `+`.

  // POMALÁ CESTA — typ už je vybraný, stačí jeden klik do mapy.
  // ⚠️ ZÁMERNE NIE `!noteBusy`: `noteBusy` obsahuje aj `addBusy`, a krok 2 sprievodcu výletu
  // („bolo na trase parkovisko / nebezpečenstvo / tip?") zapichuje značky práve POČAS
  // pridávania výletu. S pôvodnou podmienkou by tam klik do mapy nikdy nezabral a tlačidlo
  // OZNAČ NA MAPE by bolo mŕtve.
  const notePlaceReady = !!notePlacing && !noteDraft && !addEntryOpen;
  /**
   * PRAH PRIBLÍŽENIA JE INÝ VNÚTRI SPRIEVODCU VÝLETU.
   *
   * Samostatný odkaz (pavúk, prameň) je bod, ktorý má sedieť na meter — preto z16. V kroku 2
   * pridávania výletu sa však mapa práve VYCENTROVALA NA CELÚ TRASU (viď fitBounds
   * v AddTripLog), teda na z13–15, a odkaz sa vzťahuje na trasu, ktorú človek pred chvíľou
   * nakreslil. So z16 tam ťuk do mapy ticho nezabral a pridanie parkoviska vyzeralo ako
   * pokazené (Matej 2026-08-23). Berieme prah kreslenia trasy — čo stačí na kotvu, stačí
   * aj na jej parkovisko.
   */
  const noteMinZoom = addFlow ? TRIP_HOLD_MIN_ZOOM : MIN_ZOOM_FOR_NOTE;
  useMapClickPoint(mapInstance, notePlaceReady, {
    onPoint: (lat, lng) => { if (notePlacing) placeNote(notePlacing, lat, lng, placingKind); },
    onTooFar: showTooFar,
  }, noteMinZoom);

  /**
   * SPRIEVODCA STOJÍ NA KROKU, KDE JE OBRAZOVKOU MAPA (krok 1 = kreslenie trasy).
   *
   * Na mobile sa vtedy formulár SCHOVÁ (CSS display, NIE unmount — inak by stratil interný
   * state pri každom prechode na mapu). GeometryPicker počúva `map.on('click')` priamo cez
   * mapRef, nezávisle od viditeľnosti panela, takže zápis geometrie beží ďalej.
   * Platí na PC aj na mobile — v krokoch 1–2 je obrazovkou mapa a formulár ustúpi celý.
   */
  const [addMapPhase, setAddMapPhase] = useState<'off' | 'draw' | 'notes'>('off');
  /**
   * Trasa rozkreslená v sprievodcovi. Slúži JEDINE na to, aby `FitBounds` prestal prepisovať
   * výrez hranicou SR — samotné rámovanie robí sprievodca (viď `onHasRoute` v AddTripLog).
   */
  const [addHasRoute, setAddHasRoute] = useState(false);
  /**
   * Sprievodca „kde nájdeš svoje výlety" — zjaví sa PO NÁVRATE Z REVEALU na mapu, nie v ňom
   * (Matej 2026-08-25). V reveali by súperil so scénou levelu; tu je mapa už pod ním a šípka
   * môže ukázať na skutočnú hlavičku.
   */
  const [coachOpen, setCoachOpen] = useState(false);
  /**
   * PRI KRESLENÍ SA MAPA UPRACE (Matej 2026-08-23: „keď kreslím, musia zmiznúť už vytvorené
   * trasy, resp. musia ešte viac vyblednúť"). Sedemdesiat fialových mečov cez seba a čerstvo
   * kliknutá kotva vyzerali rovnako dôležito. Trasy sa nemažú — GeometryPicker ich v tej
   * chvíli kreslí ako tenkých DUCHOV (§5.3), na ktorých sa dá kliknúť a zapísať si ich —
   * takže toto je výmena plnej vrstvy za stlmenú, nie strata. V kroku 2 sa vracajú: vtedy
   * človek hľadá, kde parkoval, a okolie je orientačný bod.
   */
  const mapDrawing = addMapPhase === 'draw';
  /**
   * NÁHĽAD EXISTUJÚCEHO VÝLETU POČAS KRESLENIA (2026-08-25).
   * Matej pri teste: „nevidím po kliku na pilulku ten profil ani info o čase."
   * ⚠️ Nie je to inline detail výletu — ten by porušil „pri kreslení sa nemôže otvoriť
   * niečo iné". Je to plochá karta nad dokom, ktorá len ODPOVEDÁ na otázku „čo je to
   * za trasu": názov, dĺžka, prevýšenie, odhad času a výškový profil. Kreslenie beží ďalej.
   */
  const [drawPeek, setDrawPeek] = useState<HeroTrail | null>(null);
  // Koniec kreslenia kartu zavrie — inak by ostala visieť nad krokom 2 a nikto by nevedel,
  // čoho sa týka.
  useEffect(() => { if (!mapDrawing) setDrawPeek(null); }, [mapDrawing]);
  /**
   * KURZOR HOVORÍ, ŽE KLIK DO MAPY NIEČO SPRAVÍ (Matej 2026-08-24: „nevidím pri kurzore +").
   * Na telefóne to povie prst a pilulka s pokynom; na PC nebolo z ničoho vidieť, že mapa je
   * práve kresliaca plocha a nie prehliadanie — kurzor ostával Leafletovská ruka.
   * Trieda, nie inline štýl: Leaflet si `cursor` prepisuje na vlastných vrstvách, takže sa to
   * musí povedať aj im (viď selektor v DRAW_BAR_CSS). Platí pre kreslenie trasy AJ pre
   * zapichovanie značky v kroku 2 — v oboch prípadoch je ďalším úkonom klik do mapy.
   */
  const mapCursorCross = addMapPhase === 'draw' || notePlaceReady;
  useEffect(() => {
    if (!mapCursorCross) return;
    document.body.classList.add('trp-drawing');
    return () => document.body.classList.remove('trp-drawing');
  }, [mapCursorCross]);
  /**
   * ZNAČKY ZAPICHNUTÉ POČAS TOHTO PRIDÁVANIA (krok 2 sprievodcu). Slúžia len na zobrazenie —
   * krok 4 ich ZHRNIE, needituje. Väzba značky na výlet sa NEUKLADÁ (odvodzuje sa zo
   * súradnice, viď mapNotesGeo.ts), takže toto je naozaj len pamäť jednej obrazovky.
   */
  // ⚠️ `readTripNotesForSession`, NIE `readTripNotes` — bez rozrobeného výletu je zoznam
  // v úložisku zvyšok po minulom pokuse a nový výlet by začínal s cudzími značkami
  // (a s bodmi za ne). Dôvod je rozpísaný pri tej funkcii.
  const [tripNotes, setTripNotesState] = useState<TripNoteRef[]>(() => readTripNotesForSession());
  /**
   * ⚠️ PREŽÍVA RELOAD. Zoznam sa musí obnoviť spolu s formulárom (`readAddDraft` vracia aj
   * číslo kroku), inak človek pokračuje v kroku 4 a zhrnutie tvrdí, že neoznačil nič —
   * hoci značky sú uložené. Na telefóne stačí, že iOS zahodí stránku na pozadí.
   * Zápis ide cez túto obálku, nie cez `setTripNotesState` priamo, nech sa nedá pridať
   * značka, ktorá sa neuloží.
   */
  const setTripNotes = useCallback((up: (prev: TripNoteRef[]) => TripNoteRef[]) => {
    setTripNotesState((prev) => {
      const next = up(prev);
      writeTripNotes(next);
      return next;
    });
  }, []);
  /**
   * VÝCHODISKO Z PRSTA (rez C) — bod, na ktorom človek podržal prst a z palety zvolil
   * VÝLET alebo UDALOSŤ. Formulár ho dostane ako prvú kotvu trasy (resp. miesto udalosti),
   * takže krok „nájdi miesto" úplne odpadá.
   *
   * ⚠️ NIE JE to koniec trasy. Dlhý stlač kladie ZAČIATOK; keby zároveň trasu uzavieral,
   * pri chvíli váhania by sa výlet „sám" odoslal ako jednobodový.
   */
  const [seedPoint, setSeedPoint] = useState<{ lat: number; lon: number } | null>(null);

  /**
   * ⚠️ HISTÓRIA, KTORÁ SA NESMIE VRÁTIŤ: do 23. 8. mountovali `AddTripLog` DVE miesta naraz
   * (`.trp-sidebar` + `.trp-madd`) a skrývalo ich CSS, nie podmienka. Obe kópie písali do
   * jedného kľúča zálohy, takže tá neviditeľná — prázdna — prepísala prácu tej viditeľnej.
   * S krokovým sprievodcom by z toho boli dvaja sprievodcovia s vlastným číslom kroku, preto
   * kópia zanikla: formulár žije v JEDNOM hostiteľovi (`.trp-addhost`), ktorému len CSS mení
   * tvar z plávajúceho panela na celú obrazovku.
   *
   * ⚠️ MERANIE ŠÍRKY V JS TU UŽ NIE JE (24. 8.). Stav `isNarrow` rozhodoval, či sa formulár
   * v kroku 1 schová a či lišta stojí vedľa panela — teda o TOKU podľa šírky okna. Odkedy je
   * tok na oboch platformách rovnaký (kroky 1–2 = mapa, 3–5 = panel), rozhoduje o tvare už
   * len CSS pri `MOBILE_BP`. Jedna hranica, jedno miesto; dve by vyrobili pásmo šírok
   * bez pravidiel.
   */
  // tripy pridané v tejto session (ADD flow submit) — lokálny state, NIE Supabase (mimo
  // rozsahu tejto iterácie); zobrazujú sa hneď na mape + v zozname pred statickými HERO_TRAILS.
  // sessionStorage mirror (viď vyššie) nech expand na čerstvo pridaný trip nájde aj po navigate.
  const [localTrails, setLocalTrails] = useState<HeroTrail[]>(() => readLocalTrails());
  /**
   * ── KONCEPT, KTORÝ SA PRÁVE DOPĹŇA (2026-08-25) ────────────────────────────────────────
   * Id, nie objekt: záznam sa počas dopĺňania prepisuje, a odložená kópia by po uložení
   * ukazovala stav spred neho.
   */
  const [finishTrailId, setFinishTrailId] = useState<string | null>(null);
  /** true = `finishTrailId` je PREJDENÝ PLÁN, nie dopĺňaný koncept (viď `openWalkPlan`). */
  const [finishFromPlan, setFinishFromPlan] = useState(false);
  /** true = `finishTrailId` je ÚPRAVA TRASY/TYPU už zapísaného (aj schváleného) výletu — slug ostáva,
   *  názov sa nemení, nič sa neodmeňuje (viď `reroute` v AddTripLog a vetvu `finishReroute` v submitAddTripDraft). */
  const [finishReroute, setFinishReroute] = useState(false);
  /** Magistrála na PREVZATIE otvorená v sprievodcovi (trasa hotová, človek len vypĺňa). */
  const [claimJourneyId, setClaimJourneyId] = useState<string | null>(null);
  /**
   * ZNAČKY, KTORÉ UPRAVOVANÝ VÝLET UŽ MÁ (21. 11. 2026: Matej opravoval trasu Naháč - Prekážka a krok 2
   * sa pýtal „Kde si parkoval?", hoci parkovisko k výletu už patrilo). Väzba = tá istá ako v článku
   * (`noteBelongsToTrail`, `parkingForTrail`); parkovisko najviac jedno. Len čítanie.
   */
  const existingTripNotes = useMemo(() => {
    const tr = finishTrailId ? localTrails.find((x) => x.id === finishTrailId) : null;
    if (!tr) return [];
    const park = parkingForTrail(mapNotes.notes, tr);
    return mapNotes.notes
      .filter((n) => (n.kind === 'parking' ? n.id === park?.id : noteBelongsToTrail(n, tr)))
      .map((n) => ({ id: n.id, kind: n.kind as string }));
  }, [finishTrailId, localTrails, mapNotes.notes]);
  useEffect(() => { writeLocalTrails(localTrails); }, [localTrails]);
  // DEV: výlety nakreslené na telefóne odošli na disk vývojára (`plany/prijate-vylety/`),
  // inak ostanú uväznené v localStorage toho zariadenia. V prod builde neexistuje.
  useEffect(() => { devSyncLocalTrips(localTrails); }, [localTrails]);

  // PODUJATIA z DB (vlna 2, 25. 9. 2026). Nadchádzajúce aj archív naraz; `reload` po každom
  // zápise na karte. Za príznakom `EVENTS_LIVE` — na LIVE do FLIPu tabuľky neexistujú.
  const evStore = useEvents(EVENTS_LIVE);
  /** podujatie otvorené vo formulári na úpravu (null = zakladá sa nové) */
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);

  // TRIPSTATS Slice A (bod 3, Matej 2026-07-23) — add-trip z pohoria: TripStatsPanel „+ Add a
  // trip here" navigate-uje sem s ?add=<region>. Raz na mount: otvor ADD flow (log formulár —
  // krok 9: región už nie je samostatné pole, AddTripLog si ho odvodí z nakreslenej geometrie)
  // + odleť mapou na jeho stred. leafletMapRef môže byť ešte null (id.loading gate odloží mount
  // <MapContainer>) — pendingFlyRef drží cieľ, MapRefBridge onReady ho skonzumuje keď mapa domountuje.
  // issue #35: kanonický vstup je routa `/pack/add/trip?region=<region>`; `?add=<region>` na
  // `/pack/map` je STARÝ odkaz a musí ostať funkčný (žije v uložených linkoch a v starých
  // TripStats tlačidlách). Oba tvary robia to isté — otvor log formulár + odleť na región.
  useEffect(() => {
    /**
     * `?walk=<tripId>` — „ÁNO, ZAPÍŠEM" z karty v deň výletu (`PlanAskCard` na `/pack`).
     * Robí presne to, čo `openWalkPlan()` nižšie; nevolá sa ono, lebo tá funkcia žije ZA
     * early returnmi (`id.loading` / `!id.session`) a hook sem musí prísť pred ne.
     * ⚠️ Neexistujúce id sa ticho ignoruje — inak by sprievodca spadol do režimu zápisu
     * NOVÉHO výletu a ponúkol kreslenie človeku, ktorý klikol „áno, bol som".
     */
    // `?claim=<id>` — „ZAPÍŠ JU AKO PRVÝ" z článku magistrály na mobile (PackTripArticle).
    const claim = searchParams.get('claim');
    if (claim && CLAIMABLE_JOURNEY_IDS.has(claim)) {
      setSearchParams({}, { replace: true });
      setClaimJourneyId(claim);
      setAddFlow('walked');
      return;
    }
    // `?reroute=<tripId>` — „Upraviť trasu / typ" z panela úpravy výletu (TripEditPanel). Neexistujúce id
    // (cudzí výlet, dataset) sa ticho ignoruje, rovnako ako pri `?walk`.
    const reroute = searchParams.get('reroute');
    if (reroute) {
      setSearchParams({}, { replace: true });
      if (localTrails.some((tr) => tr.id === reroute)) {
        setFinishReroute(true);
        setFinishFromPlan(false);
        setFinishTrailId(reroute);
        setAddFlow('walked');
        return;
      }
    }
    const walk = searchParams.get('walk');
    if (walk) {
      setSearchParams({}, { replace: true });
      if (localTrails.some((tr) => tr.id === walk)) {
        setFinishFromPlan(true);
        setFinishTrailId(walk);
        setAddFlow('walked');
        return;
      }
    }
    const region = searchParams.get('region') ?? searchParams.get('add');
    if (!onAddRoute && !region) return;
    // s regiónom prichádza konkrétny pokyn („pridaj výlet TU", z TripStats) → rovno log formulár.
    // bez regiónu je to len „chcem pridať výlet" → vstupný picker walked/planned, ako klik na
    // tlačidlo + Add trip. Inak by routa ticho zjedla voľbu „planujem" z AddTripEntry.
    if (region) setAddFlow('walked');
    else setAddEntryOpen('kind');
    if (region) {
      const target = regionCenter(region);
      if (leafletMapRef.current) leafletMapRef.current.flyTo(target, 11, { duration: 1.2 });
      else pendingFlyRef.current = target;
    }
    // query sa odstráni (bol to len jednorazový pokyn), pathname `/pack/add/trip` ostáva —
    // nesie informáciu „som v ADD flow" a je to URL, ktorú má užívateľ vidieť.
    if (region) setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // bod 5 — mobile map-first + LIST/MAP toggle + FILTER (sort) popover.
  // ⚠️ POHĽAD SA PAMÄTÁ V ZÁZNAME HISTÓRIE (Matej 1. 11. 2026, testovacia appka: „po kliknutí na
  // map-zoznam sa obnoví obrazovka a prepne späť na mapu"). Ťuk na kartu otvorí článok na vlastnej
  // route a PackMap sa odmountuje; po „späť" sa mountol nanovo s lokálnym stavom 'map', takže zoznam
  // zmizol a človek skončil na mape. Pohľad sa preto zapíše do `history.state.usr` TOHO záznamu
  // (react-router ho vracia ako `location.state`) a po návrate sa z neho obnoví. Nový vstup cez
  // ikonku v lište záznam nemá → začína mapou ako doteraz.
  const entryState = useLocation().state as { mview?: string } | null;
  // 🔴 ZOZNAM SA OBNOVUJE LEN PRI NÁVRATE V TEJ ISTEJ STRÁNKE, NIE PO JEJ NAČÍTANÍ (Matej 1. 11. 2026: „zasekne sa to
  // v loope otvárania"). Keď webview padne, appka ho načíta nanovo a záznam histórie prežije: s pamätaným 'list' by sa
  // zoznam otvoril sám a padol znova. Prvý mount v novom dokumente preto začína vždy mapou.
  const [mobileView, setMobileView] = useState<'map' | 'list'>(() => (mapMountedInDocument && entryState?.mview === 'list' ? 'list' : 'map'));
  useEffect(() => { mapMountedInDocument = true; }, []);
  // Rozloženie: pod 1024 px je sidebar skrytý, nad ním zoznam. Kreslí sa len ten, ktorý človek vidí (dovtedy všetky karty dvakrát).
  const [narrow, setNarrow] = useState(() => FORCE_M || window.matchMedia('(max-width: 1023px)').matches);
  // Verejná mapa na PC: zoznam je PEVNÝ panel vľavo, prepínač Zoznam/Mapa tam nie je (Matej 11. 11.: „na PC bude len verzia ZOZNAM“).
  const [pcPanel, setPcPanel] = useState(() => FORCE_M && !window.matchMedia('(max-width: 1023px)').matches);
  // Šírka a spodok plávajúceho panela pre filter, ktorý sa vysúva pod ním (len verejná mapa na PC).
  useEffect(() => {
    if (!pcPanel) return;
    const el = document.querySelector<HTMLElement>('.trp-root .trp-mheader');
    if (!el) return;
    const put = () => { const r = el.getBoundingClientRect(); document.documentElement.style.setProperty('--trp-hd-w', `${Math.round(r.width)}px`); document.documentElement.style.setProperty('--trp-hd-b', `${Math.round(r.bottom)}px`); };
    put();
    const ro = new ResizeObserver(put); ro.observe(el);
    return () => ro.disconnect();
  }, [pcPanel]);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const on = () => { setNarrow(FORCE_M || mq.matches); setPcPanel(FORCE_M && !mq.matches); };
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  // Zoznam sa pri odchode odmountuje, poloha sa preto drží tu: po „späť" z karty výletu človek stojí tam, kde bol.
  // ⚠️ Pri návrate prvok ešte neexistuje (skorý return kým beží prihlásenie), preto obnovu robí aj callback ref, nie len efekt.
  const mlistEl = useRef<HTMLDivElement | null>(null);
  const startsInList = useRef(mobileView === 'list');
  const mlistRef = useCallback((el: HTMLDivElement | null) => {
    mlistEl.current = el;
    if (el && startsInList.current) el.scrollTop = mlistScrollTop;
  }, []);
  useEffect(() => {
    if (mobileView === 'list' && mlistEl.current) mlistEl.current.scrollTop = mlistScrollTop;
  }, [mobileView]);
  useEffect(() => {
    try {
      const h = window.history.state;
      if (!h || (h.usr?.mview ?? 'map') === mobileView) return;
      window.history.replaceState({ ...h, usr: { ...(h.usr ?? {}), mview: mobileView } }, '');
    } catch { /* bez histórie len začne mapou */ }
  }, [mobileView]);
  const [sortOpen, setSortOpen] = useState(false);
  // Matej 2026-07-27: default poradie = „klasicky na najlepšie hodnotené" → 'top' je VÝCHODZÍ
  // stav, nie voliteľný filter (preto sa ani neráta do activeFilterCount a prázdna hodnota ''
  // z únie zmizla — vypnúť sort sa nedá, len prepnúť). Platí pre desktop popover aj mobile sheet.
  const [mobileSort, setMobileSort] = useState<'top' | 'easiest' | 'hardest' | 'calmest'>('top');
  // aktuálny výrez mapy (hlási <ViewportWatcher>) — riadi rozdelenie ľavého zoznamu na
  // „v tomto výreze" / „inde na mape". null = mapa ešte nedomountovala → zoznam bez delenia.
  const [viewBox, setViewBox] = useState<ViewBox | null>(null);
  // značky ZÁPISOV sa pýtajú len pre výrez + rezervu; pri posune sa dotiahne len nový výrez (B2, 15. 11. 2026)
  const setNotesView = mapNotesLive.setView;
  useEffect(() => { if (viewBox) setNotesView(viewBox); }, [viewBox, setNotesView]);
  // hrúbka „svetelného meča" podľa zoomu (issue #49) — plní SaberScaleWatcher vnútri mapy
  const [saberScale, setSaberScale] = useState(1);
  const handleViewport = useCallback((b: ViewBox) => {
    // ignoruj sub-pixelové drobčenie (fitBounds vie doraziť o zlomok stupňa) — inak by každý
    // dotyk mapy re-renderoval celú stránku vrátane všetkých polyline.
    setViewBox((cur) => (cur && Math.abs(cur.n - b.n) < 1e-5 && Math.abs(cur.s - b.s) < 1e-5
      && Math.abs(cur.e - b.e) < 1e-5 && Math.abs(cur.w - b.w) < 1e-5) ? cur : b);
  }, []);
  // Mobilný filter sheet (Matej 2026-07-27) — nesie country/region/activity/difficulty/crowd/
  // tagy/sort. Vlastný stav (NIE zdieľaný sortOpen), aby sa desktopový sort popover a mobilný
  // sheet nikdy neotvorili naraz pri zmene šírky okna.
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  // POPUP (Matej 26. 10. 2026): úchyt filtrov bol len kresba — „čiarka hore znamená, že sa to dá
  // stiahnuť dolu, ale nefunguje to". Ťahá hlavička + úchyt, telo roluje (useSheetSwipe).
  const filterSwipe = useSheetSwipe(() => setFilterSheetOpen(false));
  // AINUBIS launcher (.ainubis-launcher, z-index 60) žije MIMO tejto stránky a PackLayout mu
  // dáva vlastný stacking context (`<div className="relative" style={{zIndex:1}}>`), takže ho
  // žiadny z-index vnútri .trp-root neprebije — sadal si na "SHOW N" v pätke sheetu. Sheet je
  // modál, tak ho na jeho čas skryjeme (body class, upratané pri zatvorení aj unmounte).
  useEffect(() => {
    if (!filterSheetOpen) return;
    document.body.classList.add('trp-sheet-open');
    return () => document.body.classList.remove('trp-sheet-open');
  }, [filterSheetOpen]);

  // ── KOMUNITNÁ vrstva (design: plany/pack-community-features-design.md) — hodnotenia/plány/
  // inzeráty idú cez packStore (localStorage + Supabase, issue #32); MOCK ostávajú len cudzí
  // ľudia. `now` fixné pri mounte kvôli deterministickým mock dátumom (planners/events). ──
  const nowMs = useMemo(() => Date.now(), []);
  const [votes, setVotes] = useState<Record<string, TripVote>>(() => readVotes());
  // Hlasy a prejdenia OSTATNÝCH členov (3A, 21. 9.) — `crowdAggregate()` ich číta z modulu,
  // tento hook len prekreslí stránku, keď dorazia z RPC `trip_crowd()`.
  useCrowdOthers();
  // Môj hlas/✓ sa zapisuje frontou do DB — súhrn sa obnoví až keď zápis dobehne, inak by
  // RPC vrátilo počet ešte bezo mňa. Zámerný debounce: rýchle klikanie = jedno volanie.
  // ⚠️ LEN PO MOJOM HLASE (audit /pack/map B6, 26. 9. 2026): efekt bežal aj pri mounte
  //    a po hydratácii zo store (`setVotes(readVotes())`), takže `trip_crowd` išlo pri
  //    otvorení mapy 2–3× — prvé volanie robí už `useCrowdOthers` samo. Zmena, ktorá prišla
  //    zo store, nastaví príznak a efekt ju preskočí.
  const votesFromStoreRef = useRef(true);
  useEffect(() => {
    if (votesFromStoreRef.current) { votesFromStoreRef.current = false; return; }
    const h = setTimeout(() => { void refreshCrowdOthers(); }, 1500);
    return () => clearTimeout(h);
  }, [votes]);
  const [plans, setPlans] = useState<TripPlan[]>(() => readPlans());
  const [events, setEvents] = useState<PartnerEvent[]>(() => readEvents());
  useEffect(() => { writeVotes(votes); }, [votes]);
  useEffect(() => { writePlans(plans); }, [plans]);
  useEffect(() => { writeEvents(events); }, [events]);
  /**
   * ZÁPIS HNEĎ, NIE AŽ PO PREKRESLENÍ (11. 10. 2026, Danka: „keď ho pridám, dá mi to do
   * ‚chcem ísť'"). Efekty vyššie zapisujú stav do úložiska až po renderi. Sprievodca otvorený
   * zo zoznamu výletov (`?from=triplist`) sa však po uložení vráti späť (`backToOrigin`) a mapa
   * sa ODMOUNTUJE v tom istom kroku — efekt už nikdy nebeží. Výlet aj riadok v zozname sa
   * zapísali (tie idú priamo), ale „prejdené" a hodnotenie labkami prepadli: výlet skončil
   * v „Chcem ísť" bez labiek (Dreilindenpark, Zugersee, oba Renatine).
   * Preto zápis zo sprievodcu ide cez tieto pomocníky: úložisko hneď, stav pre obrazovku tiež.
   * Efekt potom zapíše tú istú hodnotu ešte raz — diff je prázdny, nič sa nezdvojí.
   */
  const setWalkedNow = (fn: (prev: Set<string>) => Set<string>) => { const n = fn(readWalkedIds()); writeWalkedIds(n); setWalkedIds(n); };
  const setVotesNow = (fn: (prev: Record<string, TripVote>) => Record<string, TripVote>) => { const n = fn(readVotes()); writeVotes(n); setVotes(n); };
  const setPlansNow = (fn: (prev: TripPlan[]) => TripPlan[]) => { const n = fn(readPlans()); writePlans(n); setPlans(n); };
  const setEventsNow = (fn: (prev: PartnerEvent[]) => PartnerEvent[]) => { const n = fn(readEvents()); writeEvents(n); setEvents(n); };
  // Po dobehnutí hydratácie z DB (issue #32) prečítať znova — inicializátory vyššie bežali
  // pred ňou. `epoch` 0 = ešte nebola, preto guard (bez neho by sa pri mounte prepísal
  // rozrobený stav tým istým obsahom a zbytočne to preblikne).
  const storeEpoch = usePackStoreEpoch();
  useEffect(() => {
    if (!storeEpoch) return;
    setFavIds(readFavIds());
    if (!mg) setWalkedIds(readWalkedIds());
    votesFromStoreRef.current = true;
    setVotes(readVotes());
    setPlans(readPlans());
    setEvents((prev) => { const stored = readEvents(); return stored.length ? stored : prev; });
    /**
     * 🔴 ČLENSKÉ VÝLETY TU CHÝBALI (UX audit 14. 9. 2026) — jediná množina, ktorú
     * post-hydratačný refresh nebral, hoci `packStore` prepisuje `PACK_KEYS.localTrails`
     * celým obsahom `pack_trips` (`writeJson(PACK_KEYS.localTrails, fromDb)`).
     *
     * Prejavilo sa to ako „zapísaný výlet je preč": inicializátor `useState` prečítal
     * úložisko PRED hydratáciou, takže v prehliadači, kde výlet nevznikol (druhé zariadenie,
     * vyčistená cache, nový Playwright kontext) ostal state prázdny navždy — dáta v
     * `localStorage` boli, render ich nemal odkiaľ vziať. Navyše efekt o pár riadkov vyššie
     * (`writeLocalTrails(localTrails)`) ten zastaraný state pri najbližšej zmene zapísal
     * SPÄŤ do úložiska, takže sa stiahnutý výlet ešte aj stratil.
     *
     * ⚠️ Rozrobený zápis to neprebije: `packStore` pull nad `pack_trips` preskočí, kým je
     * čo odoslať (`tripsBlocked` = fronta SyncOp alebo nedokončený upload fotiek).
     */
    setLocalTrails(readLocalTrails());
    backfillLocalTrailTranslations(() => setLocalTrails(readLocalTrails()));
  }, [storeEpoch]);

  // flow modal (design §A): ponuka hodnotenia po ✓. Zámer wishlistu a inzerát na parťáka
  // sú preč (2026-08-05, viď chooseSolo nižšie) — ★ ukladá jedným klikom.
  const [walkedPopupId, setWalkedPopupId] = useState<string | null>(null);
  // Odmena za PRÁVE zapísané prejdenie (§3b) — nie je odvoditeľná spätne (bonus závisí od
  // toho, čo bolo prejdené PRED klikom), takže sa musí zapamätať v momente kliku.
  const [walkedReward, setWalkedReward] = useState<WalkReward | null>(null);
  // #41 — klik na ikonku tvorcu/účastníka v „Open trip from the pack" rozbalí TripProfileCard
  // pod jeho riadkom. Kľúč = `${h.key}:org` alebo `${h.key}:joiner:${i}`, nie len id člena —
  // tá istá trasa môže byť naraz otvorená viacerými organizátormi.
  const [expandedPartyKey, setExpandedPartyKey] = useState<string | null>(null);
  // #41 / A4 — klik na „by <autor>" otvorí popup tvorcu (Message + reálni účastníci).
  const [creatorTrail, setCreatorTrail] = useState<HeroTrail | null>(null);
  // Portal kategória (design §D): Trips ↔ Events (Events pill sa aktivoval).
  // `EVENTS_LIVE` vypnuté ⇒ kategória `events` je nedosiahnuteľná (pilulka sa nerenderuje),
  // ale uložený/zdedený stav by ju udržal a obrazovka by ostala prázdna BEZ CESTY SPÄŤ —
  // pilulka, ktorou by sa človek prepol naspäť na výlety, tam totiž tiež nie je. Preto sa
  // počiatočná hodnota vyhodnocuje cez flag, nie napevno.
  // BAZAAR (12. 12. 2026, len DEV): tretia rovina vedľa VÝLETOV a PODUJATÍ; `?rovina=bazaar` otvorí rovno ju (návrat z detailu inzerátu).
  // Adresa je EN (Matej 13. 12.: *„rovina ved to je slovenske… pišeme len po anglicky“*): `?plane=market|events`; staré `?rovina=bazaar` ešte prečíta.
  const [activeCat, setActiveCat] = useState<'trips' | 'events' | 'bazaar'>(() => { const q = new URLSearchParams(window.location.search); return BAZAAR_ON && (q.get('plane') === 'market' || q.get('rovina') === 'bazaar') ? 'bazaar' : 'trips'; });
  // Rovina do adresy (`?rovina=`), aby panel `+` vedel, čo dať na prvé miesto (13. 12. 2026, len DEV pod BAZAAR_ON).
  useEffect(() => {
    if (!BAZAAR_ON) return;
    const u = new URL(window.location.href);
    setPlaneOpen(false);
    if (activeCat === 'bazaar') setMSearchOpen(false);
    u.searchParams.delete('rovina');
    if (activeCat === 'trips') u.searchParams.delete('plane'); else u.searchParams.set('plane', activeCat === 'bazaar' ? 'market' : activeCat);
    if (u.href !== window.location.href) window.history.replaceState(window.history.state, '', u.href);
  }, [activeCat]);
  useEffect(() => { if (!EVENTS_LIVE && activeCat === 'events') setActiveCat('trips'); }, [activeCat]);
  // PILULKA PODUJATIA = ZÁMOK S VETOU (rozhodnutie 1A, 21. 9. 2026). Do 21. 9. sa na mobile
  // dala stlačiť a efekt vyššie ju ticho vrátil — človek nevedel, či je chyba v ňom, alebo
  // v appke; na PC chýbala úplne. Teraz je viditeľná na oboch šírkach, vyzerá zamknuto
  // a klik povie prečo. Kategória sa neprepne, formulár ani zoznam sa v 1. vlne neukážu.
  const [eventsHint, setEventsHint] = useState(false);
  const eventsHintTimer = useRef<number | null>(null);
  useEffect(() => () => { if (eventsHintTimer.current) window.clearTimeout(eventsHintTimer.current); }, []);
  const pickEvents = () => {
    if (mg) { mg.lock('events'); return; }
    if (EVENTS_LIVE) { setActiveCat('events'); return; }
    // Veta visí POD pilulkami (nie toast hore na obrazovke) — Matej 21. 9. 2026.
    setEventsHint(true);
    if (eventsHintTimer.current) window.clearTimeout(eventsHintTimer.current);
    eventsHintTimer.current = window.setTimeout(() => setEventsHint(false), 4500);
  };
  // EVENT zoznam v paneli (krok 5, zadanie-eventy §9 krok 5) — rovnaký trojicový vzor ako trip
  // hoverId/inlineDetailId + heroCardRefs nižšie, len na vlastnom lokálnom localEvents stave.
  // `eventsView`: default = nadchádzajúce, 'archive' = filter na ends_at < now (§4.5, NIKDY delete).
  const [eventsView, setEventsView] = useState<'upcoming' | 'archive'>('upcoming');
  // pin na mape kliknutý → zodpovedajúca karta v paneli sa zvýrazní + scrollne (rovnaký vzor ako
  // hoverId/heroCardRefs pri trip pinoch, viď efekt nižšie pri handleLocate).
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  // origin:'own' karta rozbalená (ukazuje popis) — origin:'tip' klik namiesto toho otvára sourceUrl.
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const eventCardRefs = useRef<Record<string, HTMLElement | null>>({});
  // Delenie na nadchádzajúce/archív robí DB (`ends_at` proti `now()`), klient len vyberá.
  const visibleEvents = eventsView === 'upcoming' ? evStore.upcoming : evStore.archive;
  // Klik na hlavičku karty ju rozbalí/zbalí — vlastné aj tipy (tip už nie je odkaz von).
  const handleEventCardClick = (item: EventItem) => {
    setSelectedEventId(item.id);
    setExpandedEventId((cur) => (cur === item.id ? null : item.id));
  };
  /** Otvor kartu podujatia — z pinu, z upozornenia (`?event=`) aj z „už ho máme". */
  const openEventCard = (eid: string) => {
    setActiveCat('events');
    setEventsView(evStore.archive.some((e) => e.id === eid) ? 'archive' : 'upcoming');
    setSelectedEventId(eid);
    setExpandedEventId(eid);
    // Na mobile je zoznam samostatný pohľad — karta by bola pod mapou neviditeľná.
    if (typeof window !== 'undefined' && (FORCE_M || window.matchMedia('(max-width: 760px)').matches)) setMobileView('list');
  };
  // `?event=<id>` — odkaz z NOS a z mailu. Čaká na prvé načítanie zoznamu, aby vedel, či je
  // podujatie v nadchádzajúcich alebo v archíve.
  useEffect(() => {
    const eid = searchParams.get('event');
    if (!eid || !evStore.loaded) return;
    setSearchParams({}, { replace: true });
    openEventCard(eid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evStore.loaded, searchParams]);
  // `?wish=<id>&ask=<druh>` — odkaz z NOS (B3, C1, C4, C5). Otázku kladie AINUBIS nad mapou.
  useEffect(() => {
    const wid = searchParams.get('wish');
    if (!wid || !WISHES_LIVE) return;
    const ask = (searchParams.get('ask') ?? 'wish_ask') as WishAskKind;
    setSearchParams({}, { replace: true });
    setMobileView('map');
    setWishAsk({ id: wid, kind: ask });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);
  const pubTrails = useMagnetMemberTrails(!!mg);
  const allTrails = useMemo(() => [...(mg ? pubTrails : []), ...visibleLocalTrails(localTrails), ...HERO_JOURNEYS, ...HERO_TRAILS], [localTrails, mg, pubTrails]);
  // Fotky autorov členských výletov (podpis „by …" v karte a v detaile) — katalóg ich nemá, ten nesie zakladateľa
  const authorSlugs = useMemo(() => allTrails.filter((tr) => tr.author && tr.author !== AUTHOR_FALLBACK).map((tr) => tr.id), [allTrails]);
  const tripAuthors = useTripAuthors(mg ? [] : authorSlugs);
  // Magistrály na prevzatie sú čiernobiele, kým ich niekto zo svorky neprejde (`isGhostJourney`).
  const packWalked = usePackWalked(walkedIds);
  // Množina členských id — raz za zmenu zoznamu, nie pri každej karte (inak by sa
  // `trp-local-trails` parsovalo z úložiska raz na výlet).
  const memberIds = useMemo(() => memberTrailIds(), [localTrails]);
  // Stav MÔJHO výletu v moderácii (`pack_trips.status`), v1-moderacia 21. 9. 2026. Koncept
  // mal pilulku odjakživa; hotový výlet, ktorý čaká na schválenie, vyzeral ako zverejnený,
  // hoci ho svorka nevidí. ⚠️ Prázdna mapa = ešte sa nehydratovalo, nie „nič nečaká" —
  // pilulka sa kreslí LEN pri explicitnom `pending` (tá istá úvaha ako PackTriplist).
  const trailMeta = useMemo(() => readLocalTrailMeta(), [localTrails, storeEpoch]);
  // vstup pre <TripMarkers> (zoomové vrstvy + zhlukovanie, zadanie 2.3/2.4) — jeden bod na trip:
  // hike = štart trasy, journey = stred (rovnaká logika ako pôvodný pillIcon Marker), vodná
  // plocha = ťažisko (waterPoint). Plánované tripy ('plan-') majú vlastný ružový pin, sem nepatria.
  const mapPoints = useMemo<MapPoint[]>(() => {
    const pts: MapPoint[] = [];
    allTrails.forEach((tr) => {
      if (tr.id.startsWith('plan-') || tr.path.length === 0) return;
      if (isWaterTrail(tr)) {
        const [lat, lon] = waterPoint(tr.path);
        pts.push({ id: tr.id, tr, lat, lon, water: true, journey: false, lake: waterPlaceOf(tr, true), walked: walkedIds.has(tr.id) });
      } else {
        const journey = !!tr.acts?.includes('journey');
        const lake = waterPlaceOf(tr, false);
        const [lat, lon] = lake?.at ?? (journey ? tr.path[Math.floor(tr.path.length / 2)] : tr.path[0]);
        pts.push({ id: tr.id, tr, lat, lon, water: false, journey, ghost: isGhostJourney(tr, packWalked), lake, walked: walkedIds.has(tr.id) });
      }
    });
    return pts;
  }, [allTrails, packWalked, walkedIds]);
  // bbox každej trasy — predpočítané raz, porovnáva sa s výrezom mapy pri každom paneli (r. nižšie,
  // inViewTrails/elsewhereTrails). Trasa bez bodov (napr. plán bez pinu) sem nepatrí a berie sa
  // ako „nedá sa umiestniť" → ostáva v hornej skupine, nech ju viewport nikdy nezhodí dolu.
  const trailBox = useMemo(() => {
    const m = new Map<string, ViewBox>();
    allTrails.forEach((tr) => {
      if (!tr.path.length) return;
      let n = -90, s = 90, e = -180, w = 180;
      tr.path.forEach(([la, lo]) => {
        if (la > n) n = la; if (la < s) s = la;
        if (lo > e) e = lo; if (lo < w) w = lo;
      });
      m.set(tr.id, { n, s, e, w });
    });
    return m;
  }, [allTrails]);
  const availableCountries = useMemo(() => {
    const seen = new Set<string>();
    for (const tr of allTrails) seen.add(trailCountry(tr));
    return [...seen].sort((a, b) => (a === 'sk' ? -1 : b === 'sk' ? 1 : a.localeCompare(b)));
  }, [allTrails]);
  // DOGYPT podklad používa outdoor dlaždice (viď DogyptBaseLayer komentár) — spodná vrstva teda
  // pozná len dva reálne mapsety, tretí (dogypt) je vizuálna nadstavba nad "outdoor".
  const tileStyle: 'outdoor' | 'aerial' = mapBase === 'aerial' ? 'aerial' : 'outdoor';
  const fogCtx: MapLayerCtx = { fogTrailsCount: fog.trails.length, fogLoading: fog.loading, isCleanMode };
  const trailsById = useMemo(() => {
    const m = new Map<string, HeroTrail>();
    allTrails.forEach((t) => m.set(t.id, t));
    return (id: string) => m.get(id);
  }, [allTrails]);

  // #41 — CUDZIE OTVORENÉ VÝLETY na tejto trase. Kľúčované slugom do zoznamu, nie na
  // jednu položku: tú istú trasu môže mať vypísanú viac ľudí a každý je iná partia.
  // Bez organizátora z RPC (zavretý medzičasom, nezaplatený) sa karta nekreslí — nie je koho.
  // Plánovanie je v sklade (PLANNING_LIVE) ⇒ bez dopytu; prázdny zoznam = ani RPC za výlet.
  const { trips: openTrips } = useOpenTrips(0, PLANNING_LIVE);
  const openTripParties = useTripParties(openTrips.map((o) => ({ slug: o.slug, organizerId: o.organizerId })));
  const openHostsBySlug = useMemo(() => {
    // `organizerId` sa nesie ďalej zámerne: bez neho sa členovi partie nedá napísať
    // (`startTripDM` adresuje `trip_requests.organizer_id`) a karty by tu ostali bez
    // tlačidla Message — na článku výletu (PackTripArticle.tsx) pritom funguje.
    const m = new Map<string, { key: string; organizerId: string; date: string | null; organizer: PartyMember; joiners: PartyMember[] }[]>();
    // PLÁNOVANIE V SKLADE (24. 9. 2026, `PLANNING_LIVE`) — cudzie otvorené výlety sa
    // neukazujú, partiu nahradí BUDDY (`plany/zadanie-assnif-2026-09-24.md`).
    if (!PLANNING_LIVE) return m;
    for (const o of openTrips) {
      const party = openTripParties[partyKey(o.slug, o.organizerId)];
      if (!party?.organizer) continue;
      const arr = m.get(o.slug) ?? [];
      arr.push({ key: partyKey(o.slug, o.organizerId), organizerId: o.organizerId, date: o.date, organizer: party.organizer, joiners: party.joiners });
      m.set(o.slug, arr);
    }
    return m;
  }, [openTrips, openTripParties]);


  const handleLocate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        leafletMapRef.current?.flyTo([pos.coords.latitude, pos.coords.longitude], 14, { duration: 1.2 });
        if (APP_NEW) setUserPos([pos.coords.latitude, pos.coords.longitude]);
        setLocating(false);
      },
      // Zakázaná poloha (Matej 21. 11. 2026: „klikol na terč … nič sa nedeje, apka je hluchá“) — povedz, kde ju zapnúť.
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) toast({ description: t('pack.map.locDenied') });
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  // hover na pin/kartu → doscrolluje zodpovedajúcu kartu do viewportu
  useEffect(() => {
    if (!hoverId) return;
    const el = heroCardRefs.current[hoverId]
      ?? document.querySelector<HTMLElement>(`.trp-cards-scroll [data-trip-id="${window.CSS.escape(hoverId)}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [hoverId]);

  // EVENT pin kliknutý (nie hover — eventy nemajú km-pilulku ani hover-scroll trip vzor, len
  // klik) → zvýrazní a doscrolluje zodpovedajúcu kartu (krok 5, § „Piny na mape").
  useEffect(() => {
    if (selectedEventId) eventCardRefs.current[selectedEventId]?.scrollIntoView({ block: 'nearest' });
  }, [selectedEventId]);

  // vyhľadávanie miesta na mape (Mapy.com Suggest) — real API, no mock
  useEffect(() => {
    const q = placeQuery.trim();
    if (q.length < 2) { setPlaceSug([]); setPlaceEmpty(false); return; }
    // BUG FIX (Matej 2026-07-27: „mapka ho pekne nacentruje ale dropdown zostáva a nejde
    // zavrieť"): klik na návrh zapisuje jeho meno do placeQuery → tento efekt sa spustil
    // znova, dofetchol tie isté návrhy a 250 ms po zatvorení ich vrátil späť. Donekonečna,
    // lebo každé ďalšie zatvorenie query nemení. Guard = pamätáme si naposledy VYBRANÝ
    // reťazec; kým sa nezmení (= kým používateľ nezačne písať niečo iné), neponúkame nič.
    if (pickedPlaceRef.current === q) { setPlaceSug([]); setPlaceEmpty(false); return; }
    const timer = setTimeout(async () => {
      try {
        // ⚠️ JAZYK PODĽA APPKY, nie natvrdo `en` (opravené 27. 8. 2026). Mapy.com vracia
        // v `label` TYP miesta a s `lang=en` z toho slovenský člen dostal „Shelter" namiesto
        // „Útulňa, bivak" — teda presne to slovo, podľa ktorého miesto hľadá. Overené naživo
        // na dotaze „Kolibka".
        // 🇸🇰 PREDNOSŤ MÁ SLOVENSKO (26. 9. 2026): bez `preferNear` bola pri „Košice" prvá
        // česká dedina (okres Tábor) a mesto až druhé. `preferNear` zahraničie NEVYLUČUJE
        // (člen ide aj do Tatier na poľskú stranu) — len zoradí bližšie vyššie. Stred SR,
        // presnosť 200 km. `locality=sk` by zahraničie zahodil úplne, preto nie.
        const url = `${MAPY_BASE}/v1/suggest?query=${encodeURIComponent(q)}&lang=${encodeURIComponent(lang)}&limit=6&preferNear=19.5,48.7&preferNearPrecision=200000&apikey=${MAPY_API_KEY}`;
        const res = await fetch(url);
        const data = await res.json();
        const items: PlaceSug[] = (data.items || [])
          .map((it: { name?: string; label?: string; location?: string; type?: string; position?: { lat?: number; lon?: number } }) => ({
            name: it.name || '',
            sub: [it.label, it.location].filter(Boolean).join(' · '),
            lat: it.position?.lat as number,
            lon: it.position?.lon as number,
            // druh miesta → priblíženie po prílete (`placeZoom`), inak by bod zo sveta
            // skončil pod prahom, na ktorom sa vôbec kreslí
            type: it.type,
          }))
          .filter((x: PlaceSug) => Number.isFinite(x.lat) && Number.isFinite(x.lon));
        setPlaceSug(items);
        setPlaceEmpty(items.length === 0);
      } catch { setPlaceSug([]); setPlaceEmpty(false); }
    }, 250);
    return () => clearTimeout(timer);
  }, [placeQuery, lang]);

  // Zatvorenie ponuky miest bez výberu (Matej 2026-07-27) — klik kamkoľvek mimo search boxu
  // alebo Escape. Backdrop element sa tu použiť NEDÁ (na rozdiel od Tags dropdownu): prekryl
  // by mapu, takže by sa nedalo pretiahnuť/zoomnúť, kým je ponuka otvorená.
  useEffect(() => {
    if (placeSug.length === 0 && !placeEmpty) return;
    const close = () => { setPlaceSug([]); setPlaceEmpty(false); };
    const onDown = (e: MouseEvent | TouchEvent) => {
      const node = e.target as Node;
      if (!placeBoxRef.current?.contains(node) && !mPlaceBoxRef.current?.contains(node)) close();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [placeSug.length, placeEmpty]);

  // BODY + LEVEL (issue #33) — z prejdených trás, ich km/stúpania, pevných cien magistrál,
  // odškrtnutých geo jednotiek a daných hodnotení. Z `localTrails` sa +20 pripíše len za MOJE
  // a SCHVÁLENÉ výlety (`approvedAddedIds`, 2026-08-05) — predtým tu stálo slepé
  // `localTrails.forEach(addedIds.add)`, ktoré platilo aj za cudzie výlety a za vlastné návrhy,
  // ktoré Matej v /admin ešte len uvidí (alebo zamietol).
  // ⚠️ MUSÍ ostať NAD `if (!id.session) return null` — useMemo je hook a beží počas renderu:
  // pod podmieneným returnom by menil počet hookov medzi rendermi (Rules of Hooks) a zároveň
  // by siahal na `firstName` v TDZ. Meno člena si preto skladá sám z session (bezpečné cez ?.).
  // 2026-08-09: samotný výpočet sa presťahoval do `profileLevelFor` (packCommunity), lebo to
  // isté číslo ukazuje aj `TripSpotlight` na homepage. Druhá kópia týchto riadkov = dva rôzne
  // levely na dvoch povrchoch, presne ten rozchod, ktorý tu už raz bol.
  // Body za odkazy — hotové číslo z jedného zdroja (`useMyNotePoints`), aby level v hlavičke
  // mapy sedel s TRIPSTATS, homepage aj profilom.
  const myNotePoints = useMyNotePoints();
  const myEventCount = useMyEventCount();
  const myWishCount = useMyWishCount();
  const myPlacePosts = useMyPlacePostCount();
  const profile = useMemo(() => {
    const email = id.session?.user?.email ?? '';
    const meta = (id.session?.user?.user_metadata ?? {}) as Record<string, unknown>;
    return profileLevelFor({
      walkedTrails: allTrails.filter((tr) => walkedIds.has(tr.id)),
      localTrailIds: localTrails.map((tr) => tr.id),
      votes,
      email,
      ownerName: firstNameFrom(email, (meta.full_name || meta.name) as string | undefined),
      notePoints: myNotePoints,
      eventsHeld: myEventCount,
      wishesDone: myWishCount,
      placePosts: myPlacePosts,
    });
    // `storeEpoch` je v deps zámerne: `approvedAddedIds` číta statusy priamo z úložiska, takže
    // sa musí prepočítať v momente, keď hydratácia z DB dobehne.
  }, [allTrails, walkedIds, localTrails, votes, storeEpoch, id.session, myNotePoints, myEventCount, myWishCount, myPlacePosts]);
  const profilePoints = profile.points;
  const levelInfo = profile.level;
  // Zverejní level ostatným (SNIFFER kolo 2) — to isté číslo, aké ukazuje táto hlavička.
  usePublishPilgrimLevel(levelInfo.level);

  // ── VÝŠKA MOBILNEJ HLAVIČKY IDE VON AKO --trp-mheader-h (2026-08-28) ──────────────────
  // Matej: „panely na pravej strane (vrstvy +- …) … posunúť nižšie lebo su v dotyku s hornym
  // headrom." Odsadenie ovládačov sa preto NEPÍŠE ČÍSLOM: hlavička je dvojriadková a jej výška
  // sa hýbe s veľkosťou písma, safe-area aj s tým, čo v nej práve stojí — natvrdo zapísaných
  // 118 px bolo presne to, prečo sa ovládače o ňu opreli. Vzor je --pack-nav-half
  // v PackBottomNav: kto potrebuje mieru cudzieho prvku, dostane ju od toho prvku.
  // ── VOĽBA Z PANELA `+` V LIŠTE (21. 9. 2026) ──────────────────────────────────────────
  // Panel `+` žije v SHELLI (spodná lišta), ale mapové objekty vykonáva táto stránka. Keď
  // človek klikne VÝLET na DOMOVE, lišta najprv naviguje sem a voľbu podrží `createBus`,
  // kým sa tento odberateľ neprihlási. Na mape sa voľba doručí rovno.
  //
  // ⚠️ Je to ZÁMERNE tá istá trojica stavov, akú nastavuje `pickAddFlow` nižšie — nie druhá
  //    cesta k tomu istému. `pickAddFlow` beží ZA early returnom (`if (!id.session)`), takže
  //    sa z hooku volať nedá; keby sa telo rozišlo, rozišli by sa dva vchody do jedného toku.
  // ⚠️ STOJÍ TU, NAD podmieneným `if (id.loading) return` — hook za ním zhodí render.
  useEffect(() => onCreate((intent) => {
    setAddEntryOpen(false);
    setInlineDetailId(null);
    setAddMapPhase('off');
    if (intent.id === 'event') { setAddEventFlow(intent.origin); return; }
    if (intent.id === 'note') { setMobileView('map'); setNotePlacing(intent.group as NoteGroup); return; }
    if (intent.id === 'wish') { setMobileView('map'); setWishFlow(true); return; }
    setAddFlow('walked');
  }), []);

  // ⚠️ STOJÍ TU, NAD podmieneným if (id.loading) return — hook za ním zhodí render
  //    („Rendered more hooks than during the previous render") a stránka ostane prázdna.
  const mheaderRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = mheaderRef.current;
    if (!el) return;
    const root = document.documentElement;
    const apply = () => root.style.setProperty('--trp-mheader-h', `${el.getBoundingClientRect().height}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty('--trp-mheader-h'); };
    // ⚠️ ZÁVISLOSŤ NA id.loading NIE JE NAVYŠE. Pri prvom renderi vracia komponent načítavaciu
    // obrazovku, takže hlavička v DOM ešte NIE JE — efekt s prázdnym poľom by našiel null,
    // vrátil sa a observer by sa nikdy nezaložil. Ovládače by potom navždy stáli na fallbacku.
    // `sessionReady` od 26. 9.: hlavička sa mountne už pri ňom, nie až pri `loading`.
  }, [id.loading, id.sessionReady]);

  // ── POLOHA RADU ZOZNAM/PRIDAŤ IDE VON AKO --trp-mactions-h (2026-09-17) ───────────────
  // Atribúcia máp (licenčná podmienka) sedela na telefóne POD spodným navom. Keď sa zdvihla
  // nad nav, sadla si presne na tento rad — premerané na 360/390/430 px: rad stojí y 702–749,
  // nav y 760–828, spodok mapy je teda obsadený celý a jediné voľné miesto je NAD radom.
  // Publikuje sa vzdialenosť od spodnej hrany okna po VRCH radu, teda celá jeho rovnica
  // (`87px + --pack-medal-rise` + výška) jedným číslom — kto ju potrebuje, nemusí ju opisovať.
  // ⚠️ `resize` je v tom zámerne: ResizeObserver sleduje veľkosť PRVKU, a tá sa pri zmene
  //    výšky okna nemení — zmení sa len jeho odstup od spodku, teda presne to, čo meriame.
  // ⚠️ Keď rad nie je vidno (`body.trp-draw-lock` ho skrýva pri kreslení), rect je nulový
  //    a premenná sa ODOBERÁ, nie zapisuje — `innerHeight - 0` by atribúciu vystrelilo na vrch.
  const mactionsRef = useRef<HTMLDivElement>(null);
  const hideToggle = useHideWhileScrolling(mactionsRef);
  useEffect(() => {
    const el = mactionsRef.current;
    if (!el) return;
    const root = document.documentElement;
    const apply = () => {
      const r = el.getBoundingClientRect();
      if (r.height <= 0) { root.style.removeProperty('--trp-mactions-h'); document.body.classList.remove('has-map-actions'); return; }
      root.style.setProperty('--trp-mactions-h', `${Math.round(window.innerHeight - r.top)}px`);
      document.body.classList.add('has-map-actions');
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    window.addEventListener('resize', apply);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', apply);
      root.style.removeProperty('--trp-mactions-h');
      document.body.classList.remove('has-map-actions');
    };
  }, [id.loading, id.sessionReady, mobileView]);


  // Mapa sa kreslí hneď, keď je známe prihlásenie — psy dobehnú (audit B4, `sessionReady`).
  if (id.loading && !id.sessionReady) {
    if (APP_NEW) return <PackLoader />;
    return (
      <div className="min-h-[100dvh] flex items-center justify-center relative" style={{ backgroundColor: T.pageBg }}>
        <HieroglyphBg />
        <div className="relative" style={{ zIndex: 1 }}>
          <div style={{ fontFamily: FONT_UI, letterSpacing: '0.26em', fontSize: 12, color: T.onDarkDim }}>
            {t('pack.layout.loading')}
          </div>
        </div>
      </div>
    );
  }
  // Náhľad Horskej chaty (lokálny build `--mode livedb`, `?nahlad=1`) ukáže mapu bez prihlásenia — lib/chataNahlad.ts.
  if (!id.session && !CHATA_NAHLAD && !mg) return null;

  // greeting meno — z Supabase user_metadata (full_name/name), fallback e-mail local-part,
  // rovnaký vzor ako firstNameFrom() v Pack.tsx (header greeting). Presunuté sem (pred
  // ostatné handlery) — submitAdd (bod 6) potrebuje firstName ako author novej ADD-flow karty.
  const authMeta = (id.session?.user?.user_metadata ?? {}) as Record<string, unknown>;
  const authFullName = (authMeta.full_name || authMeta.name) as string | undefined;
  const firstName = mg ? MAGNET_FOUNDER.name : firstNameFrom(id.session?.user?.email ?? '', authFullName);


  // bod 4: klik na kartu/pin → inline DETAIL v paneli (desktop) namiesto priamej navigácie;
  // ⤢ expand (expandDetail nižšie) navigates to the SEPARATE full-page article route
  // (PackTripArticle.tsx, bod 5 iterácia 12) — this component itself never mounts with a
  // slug anymore. Mobile nemá inline-detail panel (bod 5 i11 ho skrýva celý), tak tam ostáva
  // priama navigácia rovno na článok (jediné miesto, kde sa klik na kartu líši podľa šírky).
  const selectTrail = (tr: HeroTrail) => {
    // NÁHĽAD /magnet: detail otvorí len výlet zdarma, ostatné sú vidno, ale zamknuté.
    if (mg && !isFreeTrip(tr.id)) { mg.lock('trip'); return; }
    // ⚠️ POČAS ZÁPISU VÝLETU ALEBO KLADENIA ZNAČKY SA VÝLET NEOTVÁRA (15. 10. 2026). Matej v kroku 2
    //    úpravy Naháča klikol na parkovisko pri štarte — trafil pilulku „7,9 km" vlastného výletu,
    //    `setAddFlow(null)` zahodil sprievodcu a ostala visieť len bublina „Parkovisko — klikni…",
    //    na ktorú už nič nereagovalo. Parkovisko sa kladie práve pri štarte, teda na tie pilulky.
    if (addFlow || notePlacing) return;
    if (typeof window !== 'undefined' && (FORCE_M || window.innerWidth <= MOBILE_BP)) {
      saveReturnView(leafletMapRef.current);
      // V náhľade bez segmentu krajiny — `usePackNavigate` pozná len dvojpísmenový (`/pack/map/sk/…`), nie ISO3.
      navigate(mg ? `/pack/map/${tr.id}` : tripPath(tr));
      return;
    }
    // Výrez sa pamätá len pri PRVOM otvorení — preklik z výletu na výlet by si inak zapamätal
    // rámovanie predošlého výletu, nie mapu, z ktorej človek prišiel.
    const m = leafletMapRef.current;
    if (!inlineDetailId && m) { const c = m.getCenter(); viewBeforeDetailRef.current = { c: [c.lat, c.lng], z: m.getZoom() }; }
    setRestoreView(null);
    setAddFlow(null);
    setInlineDetailId(tr.id);
    setHeroBounds(tr.path);
  };
  const expandDetail = (tid: string) => {
    // Článok sa otvára z detailu — návrat má skončiť na mape spred detailu, nie na výlete.
    const v = viewBeforeDetailRef.current;
    if (v) { try { sessionStorage.setItem(RETURN_VIEW_KEY, JSON.stringify(v)); } catch { /* nič */ } }
    else saveReturnView(leafletMapRef.current);
    navigate(mg ? `/pack/map/${tid}` : tripPathById(tid, allTrails));
  };
  // #55 — prázdna partia pod vlastným inzerátom potrebuje akciu. Odkaz na výlet je jediná vec,
  // ktorú s tým člen môže spraviť sám (rovnaký postup ako zdieľanie v článku výletu).
  const shareTripLink = async (tid: string) => {
    const tr = trailsById(tid);
    if (!tr) return;
    const url = `${window.location.origin}${tripPath(tr)}`;
    const shareData = { title: tripName(tr, lang), text: tripShareText(tr, lang), url };
    if (typeof navigator.share === 'function') {
      try { await navigator.share(shareData); return; } catch { /* cancelled */ }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast({ description: t('pack.map.toastLinkCopied') });
    } catch {
      toast({ description: url });
    }
  };
  // ── ★ = JEDEN KLIK (2026-08-05). Predtým otvorila „zámer" popup Solo/Buddy — lenže uloženie
  // a rozhodnutie „hľadám partiu" sú dve rôzne veci a popup ich zlepil do jednej otázky, ktorú
  // musíš zodpovedať skôr, než si výlet vôbec odložíš. Hviezdička teraz len uloží (solo/closed);
  // zverejnenie a dátum rieši Triplist, kde na to modal „Kto vidí tento výlet" už existuje
  // (`PackTriplist.setVisibility`). Toast na to miesto rovno ukáže cestu, ale nevynucuje ju. ──
  const toggleFav = (tid: string) => {
    if (mg) { mg.lock('want'); return; }
    if (favIds.has(tid)) {
      setFavIds((prev) => { const n = new Set(prev); n.delete(tid); return n; });
      setPlans((prev) => prev.filter((p) => p.tripId !== tid));
      return;
    }
    chooseSolo(tid);
    toast({
      description: t('pack.map.toastSavedToTriplist'),
      action: (
        <ToastAction altText={t('pack.map.toastOpenTriplist')} onClick={() => navigate('/pack/map/triplist')}>
          {t('pack.map.toastOpenTriplist')}
        </ToastAction>
      ),
    });
  };
  // ── ✓ = JEDEN KLIK (2026-08-05, Matej: „jedným klikom by sa mal dať označiť ako prejdený").
  // Popup bol doteraz POVINNÝ — kto len chcel odškrtnúť prejdenú trasu, musel najprv vyplniť
  // hodnotenie, náročnosť a ruch. Prejdenie sa teraz zapíše HNEĎ a hodnotenie sa PONÚKNE
  // (Matej: „nebolo by povinné ale vyskočilo by povinne") — popup vyskočí sám, zavretie
  // nezruší nič, prejdenie je už zapísané. Od 2026-08-06 sa ponúka pri KAŽDOM prejdení, bez
  // tichého obdobia — dôvod a čo robiť namiesto neho pri dávke: packCommunity.ts. ──
  const toggleWalked = (tid: string) => {
    if (mg) { mg.lock('action'); return; }
    // 🔒 Zápis prejdenej trasy = `trips.log` (§5). Kontrola je TU, nie v `<RightGate>`:
    // tú istú funkciu volajú štyri rôzne prvky (karta, menu, popup, sprievodca)
    // a štyri obaly by sa pri prvej zmene rozišli.
    if (!dogRights.canAny('trips.log')) {
      const line = t('pack.gate.owner');
      toast({ title: line === 'pack.gate.owner' ? 'Only the owner can change this.' : line });
      return;
    }
    // 🐕 BEZ ŽIVÉHO PSA SA VÝLET NEZAPÍŠE (t-bezpsa, 21. 9. 2026) — to isté pravidlo ako
    // sprievodca zápisu, rovnaká bublina. DB to stráži aj sama (`trip_walked_need_dog`,
    // chyba NEED_DOG), ale fronta zápisov odmietnutý riadok TICHO ZAHODÍ: bez tejto
    // kontroly by ✓ zasvietilo a pri ďalšej hydratácii zhaslo bez slova.
    // Počas načítania (`loading`) sa nepýta — prázdny zoznam vtedy neznamená „nemá psa".
    // Spomienkový výlet (12. 10. 2026): zosnulý pes stačí aj DB (`trip_walked_need_dog`), takže
    // gate padá len pri účte bez akéhokoľvek psa. Holé ✓ zosnulému nič nepripíše (atribúcia
    // ide živým); kto chce psa pri výlete, zapíše ho sprievodcom.
    if (!walkedIds.has(tid) && !id.loading && id.session && id.dogs.length === 0) {
      toast({ title: t('pack.addTrip.step.needDogTitle'), description: t('pack.addTrip.step.needDog') });
      return;
    }
    // MAGISTRÁLA NA PREVZATIE sa neodškrtáva holým ✓ — kto ju prešiel, vyplní ju a stane sa
    // jej autorom (Matej 5. 10. 2026). Holý ✓ by ju zafarbil bez autora aj bez príbehu.
    if (!walkedIds.has(tid)) {
      const g = trailsById(tid);
      if (g && isGhostJourney(g, packWalked)) { openClaimJourney(tid); return; }
    }
    if (walkedIds.has(tid)) {
      setWalkedIds((prev) => { const n = new Set(prev); n.delete(tid); return n; });
      setVotes((prev) => { const n = { ...prev }; delete n[tid]; return n; });
      // PSIE KM (B20): zásluha zaniká aj psovi. To isté robí trigger nad `trip_walked`
      // v DB — tu sa to píše preto, aby psí profil nečakal na ďalšiu hydratáciu.
      clearDogTrip(tid);
      setWalkedReward(null);
      return;
    }
    // ODMENA (2026-08-05, zadanie §3b): základ = to isté číslo, aké sľubovalo tlačidlo (padne
    // vždy) · bonus = objavenia, ktoré sa dopočítajú TERAZ, voči tomu, čo bolo prejdené PREDTÝM.
    // `walkedIds` je v tomto momente ešte stará množina — presne to potrebujeme.
    const tr = trailsById(tid);
    const reward: WalkReward | null = tr
      ? { tid, ...walkRewardBase(tr), bonuses: discoveryBonusFor(tr, allTrails.filter((x) => walkedIds.has(x.id))) }
      : null;
    setWalkedReward(reward);
    // Zápis, psie km aj prianie až po uložení hodnotenia v `submitWalked` (Matej 10. 11. 2026: krok späť výlet nepripisuje).
    /**
     * PSIE KM (B20, Matej 17. 9. 2026) — ✓ na karte nehovorí, KTORÝ pes išiel, takže
     * sa výlet pripíše všetkým ŽIVÝM psom účtu. Je to ODHAD, nie tvrdenie: kto to chce
     * povedať presne, zapíše výlet sprievodcom a vyberie posádku (`setDogTripCrew`).
     * ⚠️ Pútnik sa tým NEDELÍ — `walkedIds` vyššie ostáva človeku a body sa rátajú z neho.
     */
    // Ponuka hodnotenia ide VŽDY (tiché obdobie zrušené 2026-08-06, viď packCommunity.ts) —
    // hodnotenie je platené bodmi, takže je to príležitosť, nie otrava. Toast s odmenou tu
    // preto už netreba: to isté číslo aj prípadné objavenie ukáže popup, ktorý sa práve otvára.
    setWalkedPopupId(tid);
  };
  // Zavretie ponuky bez vyplnenia. Od 2026-08-06 sa NIČ neutišuje — ponuka príde pri každom
  // ďalšom prejdení znova (Matej: „pri každom prejdenom daj popup s hodnotením nie random").
  const closeWalkedPopup = () => {
    setWalkedPopupId(null);
    setWalkedReward(null);
  };
  // additive-only walked setter (never toggles off) — used by TripComments (§15 zadania
  // 2026-07-23): posting a review implies the trip is walked, so submit calls this instead of
  // toggleWalked (which would UN-mark an already-walked trip on a second call).
  const markWalked = (tid: string) => {
    if (mg) { mg.lock('action'); return; } // náhľad /magnet = maketa, nič sa nezapisuje
    setWalkedIds((prev) => (prev.has(tid) ? prev : new Set(prev).add(tid)));
  };
  // ── komunitné submit handlery ──
  const submitWalked = (v: WalkedInput) => {
    if (mg) { mg.lock('action'); return; } // náhľad /magnet = maketa, nič sa nezapisuje
    if (!walkedPopupId) return;
    const tid = walkedPopupId;
    if (!walkedIds.has(tid)) {
      attributeDogTrips(tid, id.dogs.filter((d) => (d.life_status ?? 'alive') !== 'deceased').map((d) => d.id));
      const tr = trailsById(tid);
      if (tr) {
        queueWishMatch(tr);
        const stats = revealStats(tr, [
          tr.km && Number(tr.km) > 0 ? { value: fmtNum(tr.km, lang), unit: 'km' } : null,
          (tr as { ascentM?: number }).ascentM ? { value: String((tr as { ascentM?: number }).ascentM), unit: 'm ↑' } : null,
        ]);
        setReveal({
          tripName: tr.name,
          tripMeta: stats.map((x) => [x.value, x.unit].filter(Boolean).join(' ')).join(' · '),
          tripStats: stats,
          tripPhoto: tr.photos?.[0] ?? null,
          points: walkRevealPoints(tr, allTrails.filter((x) => walkedIds.has(x.id)), true),
          levelBefore: levelInfo,
          fromCard: true,
        });
      }
    }
    setVotes((prev) => ({ ...prev, [tid]: { tripId: tid, ...v, at: nowMs } }));
    void reviewFromWalk(tid, v.rating, v.comment); // komentár = verejná recenzia (Matej 6. 10.)
    setWalkedIds((prev) => { const n = new Set(prev); n.add(tid); return n; });
    setWalkedPopupId(null);
    setWalkedReward(null);
  };
  const addPlan = (tid: string, intent: 'solo' | 'partner', date = '') => {
    if (mg) { mg.lock('action'); return; } // náhľad /magnet = maketa, nič sa nezapisuje
    setPlansNow((prev) => [{ tripId: tid, intent, date, at: nowMs }, ...prev.filter((p) => p.tripId !== tid)]);
  };
  // ★ ukladá VŽDY solo/closed. `choosePartner` + `submitPartnerAd` (druhá cesta k inzerátu:
  // 2–3 návrhy termínov + socializácia) sú ZMAZANÉ 2026-08-05 — po zlúčení vstupov ich nemal
  // kto zavolať (jediným volajúcim bol WishlistIntentPopup, ktorý ★ už neotvára). Verejný
  // inzerát dnes vzniká v AddTripLog („Looking for pack" → user_trips + trip_events) a
  // zverejniť uložený výlet sa dá v Triplistе („Who can see this trip").
  const chooseSolo = (tid: string) => {
    if (mg) { mg.lock('action'); return; } // náhľad /magnet = maketa, nič sa nezapisuje
    setFavIds((prev) => { const n = new Set(prev); n.add(tid); return n; });
    addPlan(tid, 'solo');
    // TRIPLIST (Slice A): rename wishlist → triplist, star popup navyše upsertne triplist entry.
    upsertMyTrip(tid, { status: 'solo', openness: 'closed', date: '' });
  };
  const joinEvent = (eid: string) => {
    if (mg) { mg.lock('events'); return; } // náhľad /magnet = maketa, nič sa nezapisuje
    setEvents((prev) => prev.map((e) => (e.id === eid ? { ...e, joinedByMe: !e.joinedByMe } : e)));
  };
  // Zavrieť/otvoriť skupinu — inzerát ostáva pre pack viditeľný, len sa nedá pridať
  // (Matej 2026-07-25). Prepína ho ktokoľvek zo skupiny, gating je v EventsView.
  const toggleEventClosed = (eid: string) => {
    if (mg) { mg.lock('events'); return; } // náhľad /magnet = maketa, nič sa nezapisuje
    setEvents((prev) => prev.map((e) => (e.id === eid ? { ...e, closed: !e.closed } : e)));
  };
  // ── MAZANIE (2026-08-22) ────────────────────────────────────────────────────────────────
  // Do tejto chvíle sa v celom /pack nedala zmazať ANI JEDNA z troch vecí, ktoré človek na
  // mape vytvorí. `removePlan()` tu síce od 24. 7. stálo, ale NIKTO ho nevolal (mŕtvy kód)
  // a aj keby, plán by z mapy nezmizol — pin nekreslí `TripPlan`, ale `plan-` záznam
  // v `localTrails`, o ktorom tá funkcia nevedela. Matej to našiel ako podujatie na
  // Oravskej priehrade, ktoré sa nedalo odstrániť.

  // PODUJATIE sa od 25. 9. 2026 maže, ruší aj upravuje na samotnej karte (`EventCard`) — cez
  // DB, lebo sa naň už dá prihlásiť a zmazať ho smie autor len kým sa nikto nepridal.

  /** INZERÁT „hľadám partiu" (PartnerEvent). Výlet v triplistе OSTÁVA — ruší sa pozvánka,
   *  nie plán. Riadok v `trip_events` zmaže sám sync: `packStore.ts` porovnáva predošlý
   *  a nový zoznam a na chýbajúce id vyrobí delete op. */
  const deleteListing = (eid: string) => {
    if (mg) { mg.lock('events'); return; } // náhľad /magnet = maketa, nič sa nezapisuje
    setEvents((prev) => prev.filter((e) => e.id !== eid));
  };

  /** PLÁNOVANÝ VÝLET — to, čo na mape kreslí 🎯. Zaniká celý, so všetkým, čo na ňom visí.
   *
   *  Poradie nie je náhodné a ŽIADNY krok sa nesmie vynechať — každý z nich drží plán
   *  nažive na inom povrchu, a keby ostal jediný, vyzeralo by to ako „zmazalo sa to len
   *  na oko":
   *    1. `localTrails`  → pin na mape + `allTrails` (bez toho 🎯 ostane visieť)
   *    2. `plans`/`favIds` → hviezdička a zoznam plánov
   *    3. `triplist`     → MY TRIPS ... a `user_trips` v DB cez sync
   *    4. `events`       → inzerát na tento výlet by inak osirel: karta v paneli by
   *                        odkazovala na výlet, ktorý už neexistuje (`trailsById` → undefined
   *                        ⇒ „Planned walk" bez miesta a bez fotky)
   *  ⚠️ `removeMyTrip` MUSÍ ísť spolu s krokom 2, inak `seedTriplistFromPlans()` položku
   *  pri ďalšom mounte z prežívajúceho plánu založí naspäť. */
  /**
   * ZRUŠENIE OTVORENÉHO PLÁNU POŠLE ODKAZ PRIJATÝM (Matej 2026-08-25, variant A).
   *
   * „zrušiť + poslať odkaz prijatým… ak nikto prijatý nie je, plán mizne ticho — nie je komu
   *  písať." Odovzdanie výletu inému organizátorovi (variant C) sa NEROBÍ.
   *
   * ⚠️ POSIELA SA PRED MAZANÍM a čaká sa na to. `start_dm()` vpustí dvojicu len vtedy, keď
   * majú spoločný riadok v `trip_requests` — keby sa najprv mazalo a až potom písalo, správa
   * by ticho zapadla presne tým ľuďom, ktorým je určená. (Dnes `deletePlannedTrip` riadky
   * `trip_requests` nemaže, takže by to ešte prešlo; to je zhoda okolností, nie záruka.)
   *
   * ⚠️ Správa ide v MOJOM jazyku, nie v jazyku adresáta — appka cudziu jazykovú voľbu nemá
   * odkiaľ prečítať. Pri 18 jazykoch to raz bude chcieť preklad na strane príjemcu.
   *
   * Zlyhanie odosielania NESMIE zastaviť zrušenie: človek klikol „zruš to" a plán musí
   * zmiznúť aj bez siete. Preto `catch` a ideme ďalej.
   */
  const notifyPlanCancelled = async (tid: string) => {
    if (mg) { mg.lock('action'); return; } // náhľad /magnet = maketa, nič sa nezapisuje
    const organizerId = id.session?.user?.id ?? null;
    if (!organizerId) return;
    const trail = localTrails.find((tr) => tr.id === tid);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase as any).rpc('get_trip_party', {
        p_trip_slug: tid, p_organizer: organizerId,
      }) as { data: { role: string; pack_number: number | null }[] | null };
      // LEN PRIJATÍ. Kto len požiadal a ešte nedostal odpoveď, nič neplánoval — správa
      // „zrušil som výlet" by mu oznamovala zrušenie niečoho, čo preňho nikdy nezačalo.
      const joiners = (data ?? []).filter((r) => r.role === 'joiner' && r.pack_number != null);
      if (!joiners.length) return;   // nikto prijatý → mizne ticho
      const text = t('pack.map.planCancelledDM', {
        name: trail?.name ?? '',
        date: planDateLabel(trail?.date, (n) => t('pack.addTrip.plan.whenWeekN', { n: String(n) })),
      });
      const m = await import('@/components/pack/messaging/packMessaging');
      for (const j of joiners) {
        const convId = await m.startTripDM({ tripSlug: tid, organizerId, packNumber: j.pack_number });
        if (convId) await m.sendMessage(convId, text);
      }
    } catch { /* bez siete sa plán zruší aj tak — správa je oznámenie, nie podmienka */ }
  };

  const deletePlannedTrip = async (tid: string) => {
    if (mg) { mg.lock('action'); return; } // náhľad /magnet = maketa, nič sa nezapisuje
    await notifyPlanCancelled(tid);
    setLocalTrails((prev) => prev.filter((tr) => tr.id !== tid));
    // ⚠️ 5. krok, bez ktorého sú ostatné štyri zbytočné: hydratácia PREPISUJE `trp-local-trails`
    // celým obsahom `pack_trips` (packStore.ts, `writeJson(PACK_KEYS.localTrails, fromDb)`).
    // Bez zmazania riadku na serveri by sa výlet aj s pinom vrátil pri najbližšom prihlásení.
    deletePackTrip(tid);
    setPlans((prev) => prev.filter((p) => p.tripId !== tid));
    setFavIds((prev) => { const n = new Set(prev); n.delete(tid); return n; });
    removeMyTrip(tid);
    setEvents((prev) => prev.filter((e) => e.tripId !== tid));
    setInlineDetailId((cur) => (cur === tid ? null : cur));
  };
  // Späť z detailu = mapa, z ktorej človek prišiel. Bez uloženého výrezu (napr. detail otvorený
  // z adresy) ostáva pôvodné správanie — celé Slovensko.
  const closeInlineDetail = () => {
    setInlineDetailId(null);
    const v = viewBeforeDetailRef.current;
    viewBeforeDetailRef.current = null;
    if (v) setRestoreView(v); else setHeroBounds(SVK_BORDER);
  };
  const toggleTag = (tag: string) => setHeroTags((prev) => {
    const n = new Set(prev); if (n.has(tag)) n.delete(tag); else n.add(tag); return n;
  });

  // ── mobilný filter sheet (Matej 2026-07-27) ────────────────────────────
  // Zmena krajiny nesie aj prefokus mapy — vytiahnuté z inline onChange ľavého panelu, aby
  // sheet a panel používali TÚ ISTÚ logiku (inak by sa časom rozišli).
  const applyCountry = (c: string) => {
    setSelectedCountry(c);
    // SK-špecifický región filter (West/Center/East) platí len pre SK
    if (c !== '' && c !== 'sk') setHeroMacroRegion('');
    // prefokus mapy na trasy vybranej krajiny (union ich path bodov); '' → celé SR
    setRestoreView(null);
    if (c === '') { setHeroBounds(SVK_BORDER); }
    else {
      const pts = allTrails.filter((t) => trailCountry(t) === c).flatMap((t) => t.path);
      if (pts.length) setHeroBounds(pts as typeof heroBounds);
    }
  };
  // Počet aktívnych filtrov na pilulke „Filters · N" — sort sa počíta tiež, lebo v sheete je.
  // 'top' je VÝCHODZÍ sort (Matej 2026-07-27), takže sa neráta — inak by badge svietil stále.
  const activeFilterCount =
    (selectedCountry ? 1 : 0) + (heroMacroRegion ? 1 : 0) + (heroAct ? 1 : 0) +
    (heroDiff ? 1 : 0) + (heroCrowd ? 1 : 0) + heroTags.size + (mobileSort !== 'top' ? 1 : 0);
  const clearAllFilters = () => {
    applyCountry('');
    setHeroMacroRegion(''); setHeroAct(''); setHeroDiff(''); setHeroCrowd('');
    setHeroTags(new Set()); setMobileSort('top'); setTripQuery('');
  };
  // carousel na veľkej foto-karte — cyklí photoIdx pre daný trip, dir = -1/+1
  const cyclePhoto = (tid: string, dir: -1 | 1, total: number) => setPhotoIdx((prev) => {
    const cur = prev[tid] ?? 0;
    return { ...prev, [tid]: (cur + dir + total) % total };
  });

  // ── ADD TRIP flow (krok 9, zadanie §3 + kontrakt §0) ────────────────────
  // myDogs pre CompanionPicker vnútri AddTripPlan/AddTripLog — rovnaký tvar/mapping ako pôvodné
  // CompanionPicker volanie v starom renderAddSetup. Plain expression, NIE useMemo — tento riadok
  // je ZA `if (id.loading)` / `if (!id.session) return null` vyššie (early return), takže hook by
  // tu porušil Rules of Hooks (biela stránka, tsc to nechytí — viď CLAUDE.md).
  // Posádka = aj zosnulí psi (spomienkový výlet, 12. 10. 2026): vo výbere vyzerajú ako ostatní,
  // pri označení sa AINUBIS opýta (AddTripLog `memorialAsk`). `deceased` je len interný príznak.
  const myDogsForAdd = id.dogs.map((d) => ({ id: d.id, name: d.dog_name ?? t('pack.map.myDogFallback'), photo: d.cloudinary_main_url, deceased: d.life_status === 'deceased' }));
  // Tlačidlo „+ Add trip" na mape NEnaviguje na `/pack/add/trip` zámerne — obe adresy sú iné
  // <Route>, takže navigácia by PackMap odmountovala a zhodila zoom/filtre/výrez mapy. Routa je
  // vstupný bod (deep link z Triplistu, TripStats, uložený odkaz), nie interný toggle.
  // ── VCHOD S JASNÝM CIEĽOM IDE ROVNO NA VEC (Matej 5. 10. 2026) ──────────────────────
  // „ak kliknem hore na pridať, otvorí mi dolný panel… je to o krok dlhšie bez logiky."
  // Tlačidlo PRIDAŤ VÝLET a „pridať ďalší" po zápise už vedia, že ide o VÝLET; „pridať"
  // v podujatiach vie, že ide o PODUJATIE. Celý rozcestník `+` patrí spodnej lište, kde
  // človek ešte nepovedal, čo chce. Výlet = ten istý krok, aký robí dlaždica VÝLET
  // v `AddTripEntry` (vrátane merania štartu), nie druhá cesta k nemu.
  const startTripAdd = () => { trackPack('pack_trip_add_start'); pickAddFlow({ kind: 'trip', state: 'walked' }); };
  const openEventEntry = () => setAddEntryOpen('event');
  /**
   * PRAVIDLO NÁVRATU — tok sa vracia tam, odkiaľ ho človek spustil (lock §1.1.1).
   *
   * `origin` cestuje v query parametri `?from=`, nie v pamäti komponentu: tok výletu ide cez
   * celú mapu a človek ho vie prerušiť obnovením stránky. Overenie hodnoty robí register
   * (`isSafeOrigin`) — parameter z URL je cudzí vstup a bez kontroly by `?from=https://…`
   * spravil z návratu otvorené presmerovanie na prihlásenom povrchu.
   *
   * Vracia `true`, keď návrat naozaj odišiel inam — volajúci vtedy už nemá čo robiť.
   * ⚠️ Keď sa `origin` rovná miestu, kde človek stojí, je návrat no-op: parameter sa len
   *    zmaže, aby po F5 formulár nevyskočil znova.
   */
  const backToOrigin = (): boolean => {
    const raw = searchParams.get(ORIGIN_PARAM);
    if (!raw) return false;
    const target = returnTo(raw);
    if (target === '/pack/map' && !onAddRoute) { setSearchParams({}, { replace: true }); return false; }
    navigate(target, { replace: true });
    return true;
  };
  const closeAddEntry = () => {
    setAddEntryOpen(false);
    if (backToOrigin()) return;
    if (onAddRoute) navigate('/pack/map', { replace: true });
  };
  // §2/§9 zadania-eventy-2026-08-06: AddTripEntry teraz vracia AddChoice (kind: 'trip' | 'event').
  // `kind: 'event'` otvára AddEvent formulár (krok 3) namiesto TRIP flow.
  const pickAddFlow = (choice: AddChoice) => {
    setAddEntryOpen(false);
    setInlineDetailId(null);
    setAddMapPhase('off');
    if (choice.kind === 'event') {
      setAddEventFlow(choice.origin);
      return;
    }
    // ODKAZ: popup sa zavrie a mapa ostane CELÁ VIDITEĽNÁ — typ je vybraný,
    // teraz človek ukazuje miesto. Na mobile sa navyše prepne z listu na mapu,
    // inak by po výbere typu čakal klik do zoznamu výletov.
    if (choice.kind === 'note') {
      setMobileView('map');
      setNotePlacing(choice.group);
      return;
    }
    // PRIANIE: panel sa zavrie, mapa ostane celá a hovorí AINUBIS (AddWish.tsx).
    if (choice.kind === 'wish') {
      setMobileView('map');
      setWishFlow(true);
      return;
    }
    setAddFlow(choice.state);
  };
  /**
   * VÝLET / UDALOSŤ Z DLHÉHO STLAČENIA (rez C).
   *
   * Miesto je známe skôr než formulár — presne opačne než doteraz, keď sa najprv vypĺňali
   * textové polia a mapa sa hľadala až potom. Bod si odloží `seedPoint` a formulár ho
   * prevezme ako prvú kotvu; kreslenie sa otvorí samo, len čo si človek vyberie aktivitu
   * (krok 1 sprievodcu si o mapu povie sám cez `onMapPhase`).
   */
  const startFromPoint = (what: 'trip' | 'event', lat: number, lon: number) => {
    setInlineDetailId(null);
    setMobileView('map');
    setSeedPoint({ lat, lon });
    setAddMapPhase('off');
    if (what === 'event') { setAddEventFlow('own'); return; }
    setAddFlow('walked');
  };

  /**
   * Otvorí sprievodcu nad uloženým konceptom (krok 3, kroky 1–2 zamknuté).
   *
   * ⚠️ Neexistujúce id sa ticho ignoruje. Bez toho by sprievodca spadol do NORMÁLNEHO režimu
   * zápisu — teda by ponúkol kreslenie nového výletu človeku, ktorý klikol „doplniť". Stane
   * sa to pri medzičasom zmazanom výlete aj v DEV náhľade revealu.
   */
  const openFinishTrip = (tripId: string) => {
    if (mg) { mg.lock('action'); return; }
    if (!localTrails.some((tr) => tr.id === tripId)) return;
    setInlineDetailId(null);
    setAddEntryOpen(false);
    setAddMapPhase('off');
    setFinishFromPlan(false);
    setFinishReroute(false);
    setFinishTrailId(tripId);
    setAddFlow('walked');
  };

  /**
   * PREJDENÝ PLÁN → ZÁPIS (Matej 2026-08-25).
   *
   * „po prejdení tejto trasy sa tento trip musí otvoriť v tripflowe ako pre zápis, ale už bude
   *  mať predvyplnenú trasu (možnosť opraviť, ainubis sa opýta či to sedelo s plánom),
   *  2. krok pridať odkazy - 3 krok-4-5"
   *
   * Ten istý vstup ako dopĺňanie konceptu, len bez zámku na krokoch 1–2 (viď `fromPlan`
   * v AddTripLog). NAHRÁDZA `toggleWalked()` pre vlastný neprejdený plán: to otváralo malý
   * popup na náročnosť a ruch, teda tretiu cestu k tomu istému zápisu, ktorá o značkách,
   * fotkách ani príbehu nevie.
   */
  const openWalkPlan = (tripId: string) => {
    if (mg) { mg.lock('action'); return; }
    if (!localTrails.some((tr) => tr.id === tripId)) return;
    setInlineDetailId(null);
    setAddEntryOpen(false);
    setAddMapPhase('off');
    setFinishFromPlan(true);
    setFinishReroute(false);
    setFinishTrailId(tripId);
    setAddFlow('walked');
  };

  /** Sivá magistrála: „prešiel som" = zápis s hotovou trasou, ktorý ju zároveň prevezme. */
  const openClaimJourney = (tripId: string) => {
    if (mg) { mg.lock('action'); return; }
    setInlineDetailId(null);
    setAddEntryOpen(false);
    setAddMapPhase('off');
    setFinishTrailId(null);
    setFinishFromPlan(false);
    setFinishReroute(false);
    setClaimJourneyId(tripId);
    setAddFlow('walked');
  };

  const closeAdd = () => {
    setAddFlow(null);
    setClaimJourneyId(null);
    setFinishTrailId(null);
    setFinishFromPlan(false);
    setFinishReroute(false);
    setAddMapPhase('off');
    setNotePlacing(null);
    setTripNotesState([]);
    clearTripNotes();
    setSeedPoint(null);
    // issue #35: keď sme prišli na `/pack/add/trip`, zatvorenie formulára musí vrátiť aj URL —
    // inak by na mape visela adresa ADD flow a reload/back by formulár otvoril znova.
    if (backToOrigin()) return;
    if (onAddRoute) navigate('/pack/map', { replace: true });
  };
  const closeAddEvent = () => {
    setAddEventFlow(null);
    setEditingEvent(null);
    setAddMapPhase('off');
    setSeedPoint(null);
    if (backToOrigin()) return;
    if (onAddRoute) navigate('/pack/map', { replace: true });
  };
  // AddEventDraft → DB (`save_event`). Formulár zostane otvorený pri chybe a povie prečo;
  // pri úspechu sa zoznam načíta znova a nové podujatie sa rovno otvorí v paneli.
  const submitAddEventDraft = async (draft: AddEventDraft, existingId?: string): Promise<AddEventOutcome> => {
    if (mg) { mg.lock('action'); return { ok: false, errorKey: 'magnet.lock.h' }; }
    const r = await saveEvent(draft, existingId);
    if (!r.ok) {
      // bez strictNullChecks sa únia cez `ok` nezúži — pretypovanie
      const fail = r as { ok: false; error: string; id?: string };
      if (fail.error === 'duplicate') return { ok: false, errorKey: 'pack.event.errorDuplicate', duplicateId: fail.id };
      if (fail.error === 'event_started') return { ok: false, errorKey: 'pack.event.errorStarted' };
      if (fail.error === 'past') return { ok: false, errorKey: 'pack.event.errorPast' };
      if (fail.error === 'bad_url') return { ok: false, errorKey: 'pack.event.errorBadUrl' };
      return { ok: false, errorKey: 'pack.addEvent.submitError' };
    }
    closeAddEvent();
    await evStore.reload();
    openEventCard((r as { id: string }).id);
    return { ok: true };
  };

  // AddTripDraft → zápis. `walked` drží PRESNE to isté poradie ako pôvodný submitAdd (#1: over
  // zápis PRED pridaním do state, inak sa trip zobrazí a po reloade zmizne). `planned` nejde
  // cez schvaľovaciu frontu (AddTripPlan draft.approval je vždy 'approved'), rovno do My trips
  // + Events.
  /**
   * Body za PRÁVE zapísaný výlet + otvorenie revealu.
   *
   * Geo novinky (nové pohorie / NP / CHKO / vodná plocha / krajina) sa NEHÁDAJÚ z draftu —
   * porovnáva sa `computeCompletion` PRED a PO pridaní trasy. Odškrtnutie sa totiž počíta raz
   * a z celej histórie: kto v Strážovských vrchoch už bol, desiatku znova nedostane, aj keď
   * práve zapisuje výlet v Strážovských vrchoch.
   *
   * ⚠️ `calculateTripPoints` tu dáva rozpad ZA TENTO VÝLET (to, čo ukazuje ⓘ). Celkový počet
   *    bodov a level si reveal berie z `levelInfo`, teda z `profileLevelFor`. Sú to dve
   *    rôzne funkcie nad tými istými cenami a takto to má byť — jedna hovorí „za toto", druhá
   *    „spolu"; keby rozpad počítal aj celok, po prvej zmene cien by sa rozišli.
   */
  /**
   * D1 — splnil práve zapísaný výlet niektoré moje prianie? (≤ 5 km, ten istý výlet, alebo
   * štát). Dve cesty zápisu, jedna otázka: sprievodca (`openRevealFor`) aj ✓ na karte
   * katalógu (`toggleWalked`). AINUBIS sa pýta až po zavretí odmeny či hodnotenia
   * (render čaká na `!reveal && !walkedPopupId`) — dve oslavy naraz by sa prekrikovali.
   */
  const queueWishMatch = (trail: Pick<HeroTrail, 'id' | 'path' | 'country'>) => {
    if (!WISHES_LIVE) return;
    void fetchMyWishes()
      .then((mine) => {
        const w = wishMatchForTrail(mine, trail);
        if (w) setWishMatch({ id: w.id, kind: 'match', tripId: trail.id });
      })
      .catch(() => { /* bez prianí sa výlet zapíše rovnako */ });
  };
  const openRevealFor = (trail: HeroTrail, draft: AddTripDraft) => {
    const walkedBefore = allTrails.filter((tr) => walkedIds.has(tr.id));
    const before = computeCompletion(walkedBefore);
    const after = computeCompletion([trail, ...walkedBefore]);
    const gained = (key: 'ranges' | 'parks' | 'chko' | 'waters') => {
      const n = (c: typeof before) => c.categories.find((x) => x.key === key)?.done.length ?? 0;
      return n(after) > n(before);
    };
    const countriesBefore = new Set(walkedBefore.map((tr) => tr.country).filter(Boolean));

    const points = calculateTripPoints({
      kind: draft.geometry.kind === 'route' ? 'trail' : 'place',
      km: Number(trail.km) || 0,
      ascentM: draft.ascentM ?? 0,
      journeyId: (draft as AddTripDraft & { existingTripId?: string }).existingTripId,
      added: true,
      walked: true,
      newRange: gained('ranges'),
      newNp: gained('parks'),
      newChko: gained('chko'),
      newWater: gained('waters'),
      newCountry: !!trail.country && !countriesBefore.has(trail.country),
      rated: (draft.paws ?? 0) > 0,
      // ⚠️ BEZ TOHTO RIADKU ROZPAD O ZNAČKÁCH MLČÍ (Matej 25. 8. 2026, Rokoš: „nepripísalo
      // mi body za odkazy"). Sprievodca ich sľubuje pri každej z troch otázok („+3 body"),
      // level ich od dnešnej opravy `useMyNotePoints` aj započíta — ale obrazovka hneď po
      // HOTOVO je to jediné miesto, kde človek vidí, ZA ČO dostal. Chýbajúci riadok sa tam
      // číta ako nezaplatené.
      // Číta sa stav sprievodcu, nie draft: väzba značky na výlet sa zámerne neukladá
      // (`addTripModel.ts`, `TripNoteRef`). `openRevealFor` beží PRED `closeAdd()`, ktorý
      // zoznam maže — poradie tých dvoch volaní preto nie je kozmetika.
      notes: tripNotes.length,
    });

    // ⚠️ ÚDAJE IDÚ PO KUSOCH, nie ako veta (Matej 28. 8. 2026 — reveal ich kreslí do chipov).
    // Veta sa skladá naďalej: nesie ju scéna level-upu, kde chipy nie sú.
    const stats = revealStats(trail, [
      trail.km && Number(trail.km) > 0 ? { value: fmtNum(trail.km, lang), unit: 'km' } : null,
      draft.ascentM ? { value: String(draft.ascentM), unit: 'm ↑' } : null,
    ], draft.crew);
    const meta = stats.map((x) => [x.value, x.unit].filter(Boolean).join(' ')).join(' · ');

    setReveal({
      tripName: trail.name,
      tripMeta: meta,
      tripStats: stats,
      tripPhoto: trail.photos?.[0] ?? draft.photos?.[0] ?? null,
      points,
      levelBefore: levelInfo,
      tripId: trail.id,
      // Počíta sa z PRÁVE zapísaného záznamu, nie z draftu — reveal má hovoriť o tom, čo
      // v úložisku naozaj leží. Keby čítal formulár, tvrdil by „hotovo" aj o poli, ktoré
      // sa do zápisu nedostalo.
      draftMissing: missingOnTrail(trail),
    });

    queueWishMatch(trail);
  };

  /**
   * ── CHIP S MIESTOM: `region` NESIE DVE RÔZNE VECI (2026-08-31) ────────────────────────
   * V katalógu je to NÁZOV pohoria („Malé Karpaty"), vo výlete zapísanom cez sprievodcu je
   * to KÓD polovice Slovenska (`AddTripDraft.region`: 'W' | 'C' | 'E'). Reveal chip kreslil
   * surovú hodnotu, takže na vlastnom výlete stálo v pilulke holé „W" — vyzerá to ako
   * preklep, nie ako miesto.
   *
   * Pohorie sa lokálnemu výletu doplní až po schválení (`mountains`), takže kým ho nemá,
   * niesol chip prázdno. Rozlišuje sa dĺžkou — kód má jeden znak, názov pohoria vždy viac.
   *
   * ✅ KÓD SA UŽ NEZAHADZUJE, VYPÍŠE SA SLOVOM (Matej 31. 8. 2026). Čerstvo zapísaný okruh
   * tak nemá v odmene o mieste ani slovo, hoci polovicu Slovenska vieme. Slová sa NEVYMÝŠĽAJÚ
   * — berú sa z `pack.map.macroRegion.*`, teda z toho istého slovníka, akým hovorí druhý
   * riadok karty („Malé Karpaty · Západ"). Dva rôzne názvy pre tú istú polovicu krajiny by
   * sa rozišli pri prvej úprave prekladu.
   */
  const MACRO_BY_CODE: Record<string, 'West' | 'Center' | 'East'> = { W: 'West', C: 'Center', E: 'East' };
  const revealPlaceStat = (trail: HeroTrail): TripStat | null => {
    const mountains = (trail as HeroTrail & { mountains?: string }).mountains;
    if (mountains) return { value: mountains };
    const region = trail.region ?? '';
    if (region.length > 2) return { value: region };
    const macro = MACRO_BY_CODE[region];
    return macro ? { value: t(`pack.map.macroRegion.${macro}`) } : null;
  };

  /**
   * ── ČO UKÁŽE REVEAL PRI OKRUHU (Matej 31. 8. 2026: „reveal podla teba je ok") ──────────
   * Okruh nemá km ani prevýšenie (`hasRouteMetrics`), takže reveal ostával s jedinou
   * pilulkou — často aj bez nej, teda prázdny moment tam, kde má byť odmena. Dvojicu
   * „km · prevýšenie" nahrádza REGIÓN · CHIPY · S KÝM; pilulka miesta ostáva, aká bola.
   *
   * ⚠️ TRASA SI SVOJE PILULKY DRŽÍ. Toto je vetva pre okruh, nie prepis revealu.
   */
  const revealStats = (trail: HeroTrail, route: Array<TripStat | null>, crew?: Companion[]): TripStat[] => {
    const list: Array<TripStat | null> = hasRouteMetrics(trail)
      ? [...route, revealPlaceStat(trail)]
      : [revealCategoryStat(trail), revealChipStat(trail), revealPlaceStat(trail), revealCrewStat(crew)];
    return list.filter(Boolean) as TripStat[];
  };

  /**
   * -- S KYM (Matej odklepol 2. 9. 2026) -------------------------------------------------
   * Schvalena trojica okruhu bola *region - chipy - s kym*; postavene boli len prve dve --
   * pilulka o posadke chybala aj s prekladmi. Matejova volba: doplnit, ale LEN KED tam
   * s tebou naozaj niekto bol -- pri solo vylete riadok nie je vobec, nie prazdne miesto.
   *
   * WARN: CITA SA POSADKA Z FORMULARA, NIE `trail.dogs`. Do trasy sa uklada len POCET psov,
   *   takze mena by sa z nej ziskat nedali -- a pocet sam o sebe na otazku "s kym" neodpoveda.
   * WARN: VLASTNY PES SA NERATA. Sprievodca ho do posadky nasadi sam (`crewSeededRef`
   *   v AddTripLog), takze by "s kym" svietilo uplne kazdemu, aj tomu, kto siel sam.
   *   Rozlisuje ho `sub === 'your pack'` -- tu istu menovku mu dava seed.
   */
  const revealCrewStat = (crew?: Companion[]): TripStat | null => {
    const others = (crew ?? []).filter((c) => c.sub !== 'your pack');
    if (others.length === 0) return null;
    const names = others.slice(0, 2).map((c) => c.name).join(', ');
    const rest = others.length - Math.min(2, others.length);
    return { value: rest > 0 ? `${names} +${rest}` : names };
  };

  /**
   * ČO TO BOL ZA VÝLET — tá istá dvojica ako odznaky na karte: kategória (čo výlet JE) plus
   * jeden chip (čo je to za miesto). Kategória je vždy, chip len keď ho človek vybral.
   */
  const revealCategoryStat = (trail: HeroTrail): TripStat => {
    const c = primaryCategoryOf(trail.acts);
    return { value: `${ACT_EMOJI[c] ?? ''} ${t(`pack.map.activityLabel.${c}`)}`.trim() };
  };

  /**
   * ⚠️ JEDEN CHIP, NIE VŠETKY (Matej 31. 8. 2026: „ten zápis bude tam len pils ktorý sa vyberie
   * nie všetky"). Reveal vysypával celý štvrtý krok — pri štyroch chipoch z toho bol zoznam
   * toho, čo človek práve naklikal, nie odmena. Berie sa PRVÝ vybraný, teda ten, ktorý stojí
   * najbližšie ku kategórii v `acts`.
   * `chipsOf()` prepustí len skutočné chipy — staré `picnic`/`overnight` do kategórie patria,
   * ale vlastný preklad nikdy nemali.
   */
  const revealChipStat = (trail: HeroTrail): TripStat | null => {
    const ch = chipsOf(trail.acts)[0];
    if (!ch) return null;
    const k = `pack.map.chipLabel.${ch.id}`;
    const lbl = t(k);
    return { value: `${ch.emoji} ${lbl === k ? ch.label : lbl}` };
  };

  /**
   * ── KEDY SA VYRÁŽA — JEDEN RIADOK PRE TRI PRESNOSTI (2026-08-31) ───────────────────────
   * Plán nesie termín v troch tvaroch (`addtrip/planDate.ts`): presný deň · týždeň · mesiac.
   * Odpočet dní má zmysel LEN pri presnom dni — „vyrážaš o 12 dní" pri pláne na september
   * je číslo, ktoré nikto nepovedal, a plán môže rovnako dobre padnúť na 30. deň mesiaca.
   * Pri zvyšných dvoch sa preto vypíše samotný termín cez `planDateLabel()`, teda ten istý
   * tvar, aký ukazuje karta plánu a TripSpotlight — jeden termín sa nesmie na dvoch
   * obrazovkách písať dvakrát inak.
   *
   * ⚠️ Dátum v minulosti (plán založený spätne) tiež padá na termín — záporný odpočet by
   *    znel ako chyba appky.
   */
  const planWhenLine = (dateStr: string): string => {
    const weekLbl = (n: number) => t('pack.addTrip.plan.whenWeekN', { n: String(n) });
    const p = parsePlanDate(dateStr);
    if (!p) return t('pack.reveal.plan.noDate');
    if (p.precision === 'exact') {
      const start = planStart(dateStr);
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const day = new Date(`${start}T00:00:00`);
      const n = Math.round((day.getTime() - today.getTime()) / 86400000);
      if (n === 0) return t('pack.reveal.plan.today');
      if (n === 1) return t('pack.reveal.plan.tomorrow');
      if (n > 1) return t('pack.reveal.plan.inDays' + pluralKey(n), { n });
    }
    return t('pack.reveal.plan.term', { term: planDateLabel(dateStr, weekLbl) });
  };

  /**
   * ── REVEAL PO NAPLÁNOVANÍ (Matej 2026-08-31) ──────────────────────────────────────────
   * „musíme doplniť REVEAL pri PLANE lebo žiadny nie je" (28. 8.) — človek prešiel celým
   * sprievodcom a vrátil sa na mapu bez jediného slova.
   *
   * Je to TÁ ISTÁ obrazovka ako po zápise, s dvoma rozdielmi:
   *  · body sú PREDPOVEĎ (`~`), lebo za plán sa nedáva nič (Matej 25. 8.: „body za plán = 0"),
   *  · level sa nehýbe ⇒ `levelBefore === levelAfter` ⇒ scéna s konfetami sa nespustí
   *    (Matej 31. 8.: „ano rovnaký ale bez konfiet"). Vypínač navyše by bol druhé pravidlo
   *    o tej istej veci.
   *
   * ⚠️ ODHAD JE ZÁMERNE SPODNÁ HRANICA. Ráta sa len to, čo z nakreslenej trasy vieme isto:
   *    pridanie + prejdenie + km + prevýšenie + prvé pohorie/NP/CHKO/voda/krajina. Hodnotenie
   *    labkami (3) a odkazy na mape (až 9) sa dejú AŽ pri zápise, takže sa nesľubujú — číslo
   *    smie po prejdení vyskočiť vyššie, ale nikdy nesmie klesnúť pod to, čo appka povedala.
   *
   * ⚠️ `km` sa NEBERIE z `planTrail.km` — ten je pri pláne natvrdo '0' (viď zápis plánu nižšie).
   *    Berie sa z geometrie, teda z toho istého čísla, aké človek videl v sprievodcovi.
   */
  const openPlanRevealFor = (planTrail: HeroTrail, draft: AddTripDraft, km: number) => {
    const walkedBefore = allTrails.filter((tr) => walkedIds.has(tr.id));
    const before = computeCompletion(walkedBefore);
    const after = computeCompletion([planTrail, ...walkedBefore]);
    const gained = (key: 'ranges' | 'parks' | 'chko' | 'waters') => {
      const n = (c: typeof before) => c.categories.find((x) => x.key === key)?.done.length ?? 0;
      return n(after) > n(before);
    };
    const countriesBefore = new Set(walkedBefore.map((tr) => tr.country).filter(Boolean));

    const points = calculateTripPoints({
      kind: draft.geometry.kind === 'route' ? 'trail' : 'place',
      km,
      ascentM: draft.ascentM ?? 0,
      added: true,
      walked: true,
      newRange: gained('ranges'),
      newNp: gained('parks'),
      newChko: gained('chko'),
      newWater: gained('waters'),
      newCountry: !!planTrail.country && !countriesBefore.has(planTrail.country),
    });

    // ⚠️ TÁ ISTÁ VETVA AKO PRI ZÁPISE. Okruhový plán nesie ako `path` jedinú kotvu (stred),
    //    takže `hasRouteMetrics` je `false` a km sú aj tu číslo bez zmyslu.
    const stats = revealStats(planTrail, [
      km > 0 ? { value: fmtNum(km, lang), unit: 'km' } : null,
      draft.ascentM ? { value: String(draft.ascentM), unit: 'm ↑' } : null,
    ], draft.crew);

    setReveal({
      tripName: planTrail.name,
      tripMeta: stats.map((x) => [x.value, x.unit].filter(Boolean).join(' ')).join(' · '),
      tripStats: stats,
      tripPhoto: planTrail.photos?.[0] ?? draft.photos?.[0] ?? null,
      points,
      levelBefore: levelInfo,
      // ⚠️ TEN ISTÝ LEVEL DVAKRÁT — to je celý „bez konfiet". Bez toho by sa `levelAfter`
      //    pri renderi dolial z aktuálneho `levelInfo`; dnes je zhodný, ale prvá zmena,
      //    ktorá by plánu pripísala čokoľvek, by spustila päťsekundovú scénu s odmenou.
      levelAfter: levelInfo,
      plan: { whenLine: planWhenLine(draft.dateKind === 'flexible' ? '' : (draft.date ?? '')) },
    });
  };

  /**
   * PSIE KM (B20) — z posádky vyberie MOJE psy. `CompanionPicker` kľúčuje vlastného psa
   * ako `dog-<id>` a pozvaného človeka ako `member-<meno>`; do `dog_trips` patria len tie prvé.
   * (Kľúč sa zakladá v `crewSeededRef` v AddTripLog.tsx a v `toggleDog` pickera — ak sa zmení
   * tam, musí sa zmeniť aj tu.)
   */
  const crewDogIds = (crew?: Companion[]): string[] =>
    (crew ?? []).filter((c) => c.key.startsWith('dog-')).map((c) => c.key.slice(4));

  const submitAddTripDraft = (draft: AddTripDraft): boolean => {
    // NÁHĽAD /magnet: sprievodca sa dá prejsť celý, ale na konci sa NIČ neuloží — popup
    // povie prečo (Matej 13. 10.: *„človek by pridal, ale na záver by to chcelo prihlásenie"*).
    if (mg) { mg.lock('save'); return false; }
    // ── DOPĹŇANIE KONCEPTU ──────────────────────────────────────────────────────────────
    // Existujúci záznam sa PREPÍŠE. Nový `HeroTrail` tu nevzniká, `walkedIds` sa nedotýkame
    // (výlet je prejdený od prvého uloženia) a reveal sa NEOTVÁRA: body boli pripísané vtedy,
    // druhý reveal by za tú istú prácu sľuboval druhú odmenu.
    const finishId = (draft as AddTripDraft & { finishTripId?: string }).finishTripId;
    if (finishId) {
      const isReroute = !!(draft as AddTripDraft & { finishReroute?: boolean }).finishReroute;
      const patch: Partial<HeroTrail> = {
        // ÚPRAVA TRASY/TYPU (11. 10. 2026): názov po schválení autor nemení — ostáva ten, čo schválil DOGYPT.
        ...(isReroute ? {} : { name: draft.name.trim() }),
        stars: draft.paws ?? 0,
        surface: draft.surface ?? [],
        crowd: draft.crowd ?? '',
        tags: draft.tags ?? [],
        desc: draft.note ?? '',
        ...(draft.diff ? { diff: draft.diff } : {}),
        ...(draft.photos?.length ? { photos: draft.photos } : {}),
        // výrez titulky (AddTripLog posuvník) — do 5. 10. 2026 sa sem nedostal
        ...(draft.photos?.length && typeof draft.coverY === 'number' ? { coverY: draft.coverY } : {}),
        // POSÁDKA (2026-08-25). Ukladá sa POČET, nie zoznam psov: karta výletu sa pýta
        // „koľko Dogypťanov tadiaľ prešlo", nie „ktorí". Mená psov patria autorovi, nie trase.
        // Platí pre nový výlet aj pre dopĺňanie konceptu — inak by dopísaný výlet psa stratil.
        ...(draft.crew?.length ? { dogs: draft.crew.length } : {}),
        ...(draft.dateKind !== 'flexible' && draft.date ? { date: draft.date } : {}),
        /**
         * ── CHIPY SA ZAPISUJÚ AJ TU (2026-09-02) ───────────────────────────────────────
         * Patch ich nemal vôbec, takže odpoveď na krok „ČO" sa pri dokončovaní zahodila —
         * a pri prejdenom pláne kategórie AKTIVITA je ten krok POVINNÝ (bez chipu nepustí
         * ďalej). Odmerané: naplánuj, prejdi, vyber „Camping", ulož ⇒ v zázname ostalo
         * `acts: ['activity']`. Skladá sa to rovnako ako pri novom výlete nižšie — jedno
         * pole, jeden mechanizmus, filter aj karta ich čítajú rovnako.
         * ⚠️ Píše sa len keď chip naozaj je. Prázdny zoznam by `acts` PREPÍSAL na samotnú
         * kategóriu a zmazal staré hodnoty datasetu (`picnic`, `overnight`), ktoré formulár
         * nepozná — tie nesie `legacyActs`, nie chipy.
         */
        ...(draft.chips?.length
          ? { acts: [ACT_DATA_ID[draft.activity] ?? draft.activity, ...draft.chips] }
          : {}),
        ...(draft.ownAct ? { ownAct: draft.ownAct } : {}),
      };
      // Zmenený popis = starý EN preklad je lož; zahodí sa a dorobí v pozadí. Nezmenený sa
      // neprekladá znova (zbytočné volanie a chvíľa na SK fallbacku).
      const descChanged = (readLocalTrails().find((tr) => tr.id === finishId)?.desc ?? '') !== patch.desc;
      if (descChanged) patch.descEN = undefined;
      // Ten istý princíp pre názov (8. 10. 2026). Adresa (`urlSlug`) sa pri premenovaní NEMENÍ —
      // zdieľaný odkaz by inak prestal fungovať.
      const prevTrail = readLocalTrails().find((tr) => tr.id === finishId);
      const nameChanged = !isReroute && (prevTrail?.name ?? '') !== patch.name;
      if (nameChanged) patch.nameEN = undefined;
      if (!isReroute && !prevTrail?.urlSlug && patch.name) {
        const slug = makeTripUrlSlug(patch.name, [...readLocalTrails(), ...HERO_JOURNEYS, ...HERO_TRAILS]);
        if (slug) patch.urlSlug = slug;
      }
      // ── ÚPRAVA TRASY / TYPU (reroute) ───────────────────────────────────────────────
      // Autor smie prekresliť trasu a zmeniť, čo na výlete robil, sám (nám príde žlté „zmena").
      // Ide TÝM ISTÝM ZÁPISOM ako nový výlet (`savedGeometry` → path/areaR/km, `resolveAscent` → ascentM,
      // `acts` = kategória + chipy), slug a názov ostávajú. `areaR`/`ascentM`/`ownAct` sa posielajú VŽDY,
      // aj ako `undefined` — kto prekreslil návštevu na trasu, musí o starý okruh prísť.
      if (isReroute) {
        const geo = savedGeometry(draft.geometry);
        const drawn = draft.geometry.kind === 'route' ? geo.path.length >= 2 : geo.path.length === 1;
        if (!drawn) { reportAddError(t('pack.map.errorPhotosStorage')); return false; }
        Object.assign(patch, {
          path: geo.path,
          areaR: geo.areaR,
          km: (totalDistanceM(geo.path) / 1000).toFixed(1),
          ascentM: typeof draft.ascentM === 'number' && draft.ascentM > 0 ? Math.round(draft.ascentM) : undefined,
          acts: [ACT_DATA_ID[draft.activity] ?? draft.activity, ...(draft.chips ?? [])],
          ownAct: draft.ownAct || undefined,
          ...(draft.region ? { region: draft.region } : {}),
          ...(draft.country ? { country: draft.country } : {}),
          planPath: draft.geometry.kind === 'route' && draft.geometry.path.length ? draft.geometry.path : undefined,
        });
      }
      if (!updateLocalTrail(finishId, patch)) {
        reportAddError(t('pack.map.errorPhotosStorage'));
        return false;
      }
      if (descChanged) translateLocalTrailDesc(finishId, () => setLocalTrails(readLocalTrails()));
      if (nameChanged) translateLocalTrailName(finishId, () => setLocalTrails(readLocalTrails()));
        // POSÁDKA JE ROZHODNUTIE, NIE ODHAD (B20): dopísaný koncept smie psa aj ODOBRAŤ,
      // preto `setDogTripCrew` (prepisuje), nie `attributeDogTrips` (dopĺňa).
      setDogTripCrew(finishId, crewDogIds(draft.crew));
      // P2 (F3b): ľudia tvojho psa dostanú ten istý výlet a km (`tag_walked`).
      void tagWalked(finishId, crewHumanIds(draft.crew));
      // Člen mimo svorky dostane POZVÁNKU, výlet sa mu zapíše až po jeho súhlase (15. 10. 2026).
      void inviteWalked(finishId, crewInviteIds(draft.crew));
      setLocalTrails(readLocalTrails());
      // Hlas nesie náročnosť a ruch pre celý pack — dopísané hodnoty musia dôjsť aj sem,
      // inak by karta výletu tvrdila niečo iné než filtre nad tými istými dátami.
      if ((draft.paws ?? 0) > 0) {
        setVotesNow((prev) => ({ ...prev, [finishId]: {
          ...(prev[finishId] ?? { tripId: finishId, comment: '', hazards: [] as Hazard[] }),
          tripId: finishId, rating: draft.paws ?? 0,
          // Bez 'Moderate' fallbacku: aktivita/návšteva sa náročnosti nepýta a vymyslená „Stredná"
          // sa potom ukazovala v článku ako hlas autora (Daniela, Caumasee 7. 12. 2026).
          difficulty: (draft.diff ?? prev[finishId]?.difficulty) as TripVote['difficulty'],
          crowd: seedCrowd({ crowd: draft.crowd } as HeroTrail) ?? prev[finishId]?.crowd ?? 'Calm',
          when: draft.date?.slice(0, 7) ?? prev[finishId]?.when ?? '',
          at: Date.now(),
        } }));
      }
      // ── PREJDENÝ PLÁN ────────────────────────────────────────────────────────────────
      // Dopĺňanie konceptu tu končí. Plán, ktorý sa práve odohral, musí navyše PRESTAŤ BYŤ
      // PLÁNOM — a to na každom povrchu, kde ako plán žije. Zrkadlo `deletePlannedTrip()`:
      // ak sa niektorý krok vynechá, výlet vyzerá zapísaný a zároveň stále naplánovaný.
      if ((draft as AddTripDraft & { finishFromPlan?: boolean }).finishFromPlan) {
        // 1. TRASA. Dopĺňanie ju nemení (je zamknutá), tu sa opraviť smie — takže ide von
        //    aj stopa, aj kotvy, aj prepočítané kilometre. `planPath` sa NEMAŽE: keby sa
        //    človek k výletu vrátil, sú to jediné kotvy, ktoré k čiare existujú.
        // ⚠️ MIESTO A OKRUH MAJÚ V `path` JEDEN BOD (2026-09-01). Podmienka znela `>= 2`,
        //    teda „aspoň úsečka", a plán návštevy tak prešiel bez zápisu: zmena stredu ani
        //    polomeru pri zapisovaní prejdeného plánu sa neuložila. `savedGeometry` vracia
        //    stred ako jediný bod, takže sa mení aj prah.
        const geo = savedGeometry(draft.geometry);
        const drawn = draft.geometry.kind === 'route' ? geo.path.length >= 2 : geo.path.length === 1;
        if (drawn) {
          updateLocalTrail(finishId, {
            path: geo.path,
            // `areaR` sa posiela VŽDY, aj ako `undefined` — kto plán prekreslil z okruhu na
            // trasu, musí o starý polomer prísť; `...geo` by ho pri chýbajúcom kľúči nechal.
            areaR: geo.areaR,
            km: (totalDistanceM(geo.path) / 1000).toFixed(1),
            ...(draft.geometry.kind === 'route' && draft.geometry.path.length ? { planPath: draft.geometry.path } : {}),
          });
          setLocalTrails(readLocalTrails());
        }
        // 2. PREJDENÝ. Bez toho ostane na mape 🎯 (`isUnwalkedPlan` sa pýta presne na toto).
        setWalkedNow((prev) => { const n = new Set(prev); n.add(finishId); return n; });
        // 3. UŽ NIE JE V PLÁNE.
        setPlansNow((prev) => prev.filter((pl) => pl.tripId !== finishId));
        /**
         * ⚠️ UŽ SA NEODSTRAŇUJE Z TRIPLISTU, LEN PRESTÁVA BYŤ PLÁNOM (2026-08-26).
         * `removeMyTrip` tu stálo preto, aby ho `seedTriplistFromPlans()` pri ďalšom mounte
         * nezaložil naspäť ako nadchádzajúci. Lenže odkedy v tripliste stojí aj ZAPÍSANÝ
         * výlet (viď upsert nižšie v tejto funkcii), znamenalo to, že prejdený plán z neho
         * ako jediný zmizne — presne ten stav, na ktorý Matej ukázal vetou „po zápise výlet
         * nevidím v tripliste".
         * Prepis na solo/closed rieši oboje: seed pridáva len `if (all[p.tripId]) continue`,
         * teda existujúci záznam nechá na pokoji.
         */
        upsertMyTrip(finishId, {
          status: 'solo',
          openness: 'closed',
          date: draft.dateKind !== 'flexible' && draft.date ? draft.date : '',
        });
        // 4. POZVÁNKA SKONČILA. Inzerát „hľadám svorku" na výlet, ktorý sa už odohral, by
        //    volal ľudí na termín v minulosti.
        setEventsNow((prev) => prev.filter((e) => e.tripId !== finishId));
        // 5. ODMENA. Plán bol za nula bodov (Matejovo rozhodnutie 25. 8.) — zapísanie je prvá
        //    chvíľa, kedy si za tento výlet niečo zaslúži, takže reveal sa TU otvára.
        const walkedTrail = readLocalTrails().find((tr) => tr.id === finishId);
        if (walkedTrail) openRevealFor(walkedTrail, draft);
        setFinishTrailId(null);
        setFinishFromPlan(false);
        closeAdd();
        return true;
      }
      setFinishTrailId(null);
      setFinishReroute(false);
      closeAdd();
      return true;
    }
    if (draft.state === 'walked') {
      // JOURNEY = výber existujúcej magistrály (AddTripLog.tsx `existingTripId`, lokálne
      // rozšírenie AddTripDraft — addTripModel.ts sa needituje). Keď je nastavené, NEVZNIKÁ
      // nový HeroTrail/localTrails záznam (inak by 20 prechodov SNP dalo 20× 770 km čiaru) —
      // len sa označí ako prejdený a zapíše hlas na existujúce id.
      const existingTripId = (draft as AddTripDraft & { existingTripId?: string }).existingTripId;
      if (existingTripId) {
        const tid = existingTripId;
        setWalkedNow((prev) => { const n = new Set(prev); n.add(tid); return n; });
        if ((draft.paws ?? 0) > 0) {
          setVotesNow((prev) => ({ ...prev, [tid]: {
            tripId: tid, rating: draft.paws ?? 0,
            difficulty: draft.diff as TripVote['difficulty'],
            crowd: seedCrowd({ crowd: draft.crowd } as HeroTrail) ?? 'Calm',
            comment: '', when: draft.date?.slice(0, 7) ?? '',
            hazards: (draft.hazards ?? []) as Hazard[], at: Date.now(),
          } }));
        }
        // PREVZATIE MAGISTRÁLY (Matej 5. 10. 2026: „vyplň ju ako prvý (privlastni si ju)").
        // Prvý, kto ju zapíše, sa stáva jej autorom — server (`claim_journey`) rozhodne, kto bol
        // prvý. Posielajú sa len polia, ktoré človek naozaj vyplnil: prázdny popis by zmazal
        // oficiálny opis trasy. Trasa, názov ani km sa nemenia (filtruje ich aj server).
        const claimTarget = allTrails.find((tr) => tr.id === tid) as (HeroTrail & { claimed?: boolean }) | undefined;
        if (claimTarget && CLAIMABLE_JOURNEY_IDS.has(tid) && (!claimTarget.claimed || readMyClaims().includes(tid))) {
          const note = (draft.note ?? '').trim();
          const claimPatch: Partial<HeroTrail> = {
            author: firstName,
            ...(note ? { desc: note, descEN: '' } : {}),
            ...(draft.photos?.length ? { photos: draft.photos } : {}),
            ...(draft.photos?.length && typeof draft.coverY === 'number' ? { coverY: draft.coverY } : {}),
            ...((draft.paws ?? 0) > 0 ? { stars: draft.paws } : {}),
            ...(draft.dateKind !== 'flexible' && draft.date ? { date: draft.date } : {}),
            ...(draft.dateEnd ? { dateEnd: draft.dateEnd } : {}),
            ...(draft.crew?.length ? { dogs: draft.crew.length } : {}),
          };
          if (claimJourney(tid, claimPatch) && note) {
            void translateTripDesc(note).then((en) => {
              if (en && readTrailOverrides()[tid]?.desc === note) saveTrailOverride(tid, { descEN: en });
            });
          }
        }
        // reveal si berie trasu zo zoznamu — pri existujúcom výlete žiadny nový záznam nevzniká
        const existing = allTrails.find((tr) => tr.id === tid);
        if (existing) openRevealFor(existing, draft);
        closeAdd();
        return true;
      }
      // ⚠️ MIESTO A OKRUH SA SEM DOTERAZ NEDOSTALI (2026-09-01). Stálo tu prázdne pole pre
      //    všetko, čo nie je trasa, takže zapísaná návšteva mala `path: []` — `mapPoints` ju
      //    preskočil a na mape nebola vôbec. `savedGeometry` nesie stred ako jediný bod
      //    a polomer okruhu zvlášť (viď addTripModel.ts).
      const geo = savedGeometry(draft.geometry);
      const line = geo.path;
      const km = (totalDistanceM(line) / 1000).toFixed(1);
      const tid = `local-${Date.now()}-${Math.round(totalDistanceM(line))}`;
      const urlSlug = makeTripUrlSlug(draft.name.trim(), [...localTrails, ...HERO_JOURNEYS, ...HERO_TRAILS]);
      const newTrail: HeroTrail = {
        id: tid,
        ...(urlSlug ? { urlSlug } : {}),
        name: draft.name.trim(),
        region: draft.region ?? '',
        country: draft.country,
        // paddleboard/water tripy nemajú diff selector vôbec (HIKE_LIKE guard v addTripModel.ts) →
        // draft.diff je undefined, nefabrikuje sa 'Moderate' (rovnaký bug ako v generátore).
        ...(draft.diff ? { diff: draft.diff } : {}),
        km,
        // PREVÝŠENIE (11. 10. 2026): draft ho nesie (`resolveAscent`), ale do výletu sa nikdy neprepísalo
        // → `pack_trips.payload.ascentM` a `ascent` ostávali prázdne aj pri trase s ↑839 m.
        ...(typeof draft.ascentM === 'number' && draft.ascentM > 0 ? { ascentM: Math.round(draft.ascentM) } : {}),
        stars: draft.paws ?? 0,
        path: line,
        ...(geo.areaR ? { areaR: geo.areaR } : {}),
        photos: draft.photos ?? [],
        ...(draft.photos?.length && typeof draft.coverY === 'number' ? { coverY: draft.coverY } : {}),
        seasons: [],
        desc: draft.note ?? '',
        // KATEGÓRIA + CHIPY V JEDNOM POLI (§2.3 zadania, 2026-08-31). Chip z kroku 4 je
        // rovnocenná hodnota `acts` — filter, karta aj článok ho čítajú tou istou cestou
        // ako kategóriu, takže túra s táboriskom sa nájde pod VISIT bez druhého poľa.
        acts: [ACT_DATA_ID[draft.activity] ?? draft.activity, ...(draft.chips ?? [])],
        ...(draft.ownAct ? { ownAct: draft.ownAct } : {}),
        surface: draft.surface ?? [],
        crowd: draft.crowd ?? '',
        tags: draft.tags ?? [],
        author: firstName,
        // KEDY (2026-08-25). Dovtedy sa dátum zo sprievodcu zapisoval iba do hlasu
        // (`votes[tid].when`, teda mesiac) a bez labiek nikam — hoci je povinný na odoslanie.
        // Bez neho sa výlet nedal ani dopísať: dopĺňanie by si ho vypýtalo druhýkrát.
        // POSÁDKA (2026-08-25). Ukladá sa POČET, nie zoznam psov: karta výletu sa pýta
        // „koľko Dogypťanov tadiaľ prešlo", nie „ktorí". Mená psov patria autorovi, nie trase.
        // Platí pre nový výlet aj pre dopĺňanie konceptu — inak by dopísaný výlet psa stratil.
        ...(draft.crew?.length ? { dogs: draft.crew.length } : {}),
        ...(draft.dateKind !== 'flexible' && draft.date ? { date: draft.date } : {}),
        ...(draft.dateEnd ? { dateEnd: draft.dateEnd } : {}),
      };
      /**
       * VÝLET SA NESMIE STRATIŤ KVÔLI FOTKÁM (Matej 2026-08-23: „ono to musi niečo zvladnuť").
       *
       * Doteraz sa pri plnej kvóte vrátilo `false` a človek prišiel o CELÚ prácu — nakreslenú
       * trasu, značky, popis — pretože sa nezmestili obrázky. Fotky sú doplnok, trasa je práca.
       * Preto druhý pokus bez nich: keď prejde, výlet je uložený a človek sa dozvie, čo presne
       * odpadlo. Až keď zlyhá aj to, je úložisko naozaj plné a hlásime pôvodnú chybu.
       *
       * (Prvá obrana je pri VÝBERE fotky — `optimizePhoto` v AddTripLog kóduje do WebP pod
       * rozpočet ~73 kB, takže sem by sa to nemalo dostať. Toto je poistka, nie plán A.)
       */
      let next = [newTrail, ...localTrails];
      let saved = writeLocalTrails(next);
      let photosDropped = false;
      if (!saved && newTrail.photos.length > 0) {
        // Fotky sa odložia v pamäti SKÔR, než zápis spustí nahrávanie (writeLocalTrails →
        // queueLocalTripUpload) — inak by výlet odišiel na server s `photos: []` (21. 11. 2026).
        stashTripPhotos(tid, newTrail.photos);
        next = [{ ...newTrail, photos: [] }, ...localTrails];
        saved = writeLocalTrails(next);
        photosDropped = saved;
      }
      if (!saved) {
        reportAddError(t('pack.map.errorPhotosStorage'));
        return false;
      }
      // Fotky sa nahrajú z pamäte (stashTripPhotos) — výlet ich na serveri mať bude, hláška by klamala.
      void photosDropped;
      reportAddError('');
      setLocalTrails(next);
      translateLocalTrailDesc(tid, () => setLocalTrails(readLocalTrails()));
      translateLocalTrailName(tid, () => setLocalTrails(readLocalTrails()));
      setWalkedNow((prev) => { const n = new Set(prev); n.add(tid); return n; });
      // PSIE KM (B20): sprievodca ako jediný vie, KTORÝ pes išiel — jeho slovo prebíja
      // odhad triggeru nad `trip_walked`.
      setDogTripCrew(tid, crewDogIds(draft.crew));
      // P2 (F3b): ľudia tvojho psa dostanú ten istý výlet a km (`tag_walked`).
      void tagWalked(tid, crewHumanIds(draft.crew));
      // Člen mimo svorky dostane POZVÁNKU, výlet sa mu zapíše až po jeho súhlase (15. 10. 2026).
      void inviteWalked(tid, crewInviteIds(draft.crew));
      /**
       * 🔴 ZAPÍSANÝ VÝLET MUSÍ BYŤ V TRIPLISTE (Matej 2026-08-26: „po zápise výlet nevidím
       * v tripliste").
       *
       * MY TRIPS číta VÝHRADNE `dogypt.triplist.v1` (`readTriplist()` v PackTriplist.tsx),
       * kým zápis končil len v `trp-local-trails` + `walkedIds`. Výlet teda vznikol, bol na
       * mape aj v štatistikách, ale v zozname „moje výlety" nebol — a nevyzeralo to ako
       * chyba, len ako prázdny zoznam.
       * Plán sa tam dostával (`addPlan` → `seedTriplistFromPlans`), zápis ako jediný nie.
       *
       * ⚠️ `openness: 'closed'` — zapísaný výlet sa už odohral, takže na ňom nemá čo visieť
       * pozvánka „hľadám partiu". Dátum ide z draftu; pri „nepamätám si" ostáva prázdny,
       * čo je pre triplist platný stav (radí sa medzi výlety bez dátumu).
       */
      upsertMyTrip(tid, {
        status: 'solo',
        openness: 'closed',
        date: draft.dateKind !== 'flexible' && draft.date ? draft.date : '',
      });
      if ((draft.paws ?? 0) > 0) {
        // seedCrowd() prekladá SK hodnotu z nahadzovača (newTrail.crowd) na EN Crowd.
        setVotesNow((prev) => ({ ...prev, [tid]: {
          tripId: tid, rating: draft.paws ?? 0,
          // Bez 'Moderate' fallbacku (ten istý dôvod ako pri `newTrail.diff` vyššie).
          difficulty: draft.diff as TripVote['difficulty'],
          crowd: seedCrowd(newTrail) ?? 'Calm',
          comment: '', when: draft.date?.slice(0, 7) ?? '',
          // vlastná hrozba (§7 zadania) je voľný text kým ju Matej neschváli — cast, nie nový typ.
          hazards: (draft.hazards ?? []) as Hazard[], at: Date.now(),
        } }));
      }
      openRevealFor(newTrail, draft);
      closeAdd();
      return true;
    }

    // ── PLÁNOVANIE ──
    const now = Date.now();
    // Stred aj polomer nesie jeden zdroj (`savedGeometry`) — plán ho čítal po svojom
    // a polomer okruhu si nebral vôbec, takže naplánovaná návšteva prišla o svoju plochu.
    const planGeo = savedGeometry(draft.geometry);
    const anchor: LatLngTuple[] = planGeo.path;
    const tid = `plan-${now}`;
    const planTrail: HeroTrail = {
      id: tid, name: draft.name.trim(), region: draft.region ?? '', country: draft.country,
      diff: 'Moderate', km: '0', stars: 0, path: anchor,
      ...(planGeo.areaR ? { areaR: planGeo.areaR } : {}),
      // ⚠️ `desc` BOLO NATVRDO PRÁZDNE (opravené 2026-08-25). Krok 2 plánu sa pýta „čo je
      // v pláne" a odpoveď sa doteraz zahodila pri ukladaní — pole, ktoré nikam nevedie.
      // Po prejdení sa ten istý text stáva základom príbehu výletu, takže sa musí dochovať.
      photos: [], seasons: [], desc: draft.note ?? '',
      acts: [ACT_DATA_ID[draft.activity] ?? draft.activity, ...(draft.chips ?? [])], surface: [], crowd: '', tags: [],
      author: firstName,
      // POSÁDKA a DÁTUM na zázname plánu — nie ozdoba, ale podklad pre zápis po prejdení:
      // formulár sa nimi predvyplní, aby človek nevypisoval druhýkrát to, čo už povedal.
      // Dátum leží aj v `addPlan()` (triplist), ale ten pozná len plán, nie trasu.
      ...(draft.crew?.length ? { dogs: draft.crew.length } : {}),
      ...(draft.dateKind !== 'flexible' && draft.date ? { date: draft.date } : {}),
      ...(draft.dateEnd ? { dateEnd: draft.dateEnd } : {}),
      // KOTVY, NIE LEN STOPA. `path` vyššie je PRICHYTENÁ čiara (stovky bodov po chodníkoch),
      // z ktorej sa kliky spätne nedajú získať. Po prejdení sa ten istý plán otvára ako zápis
      // a človek smie trasu opraviť — bez kotiev by ju musel nakresliť odznova.
      ...(draft.geometry.kind === 'route' && draft.geometry.path.length ? { planPath: draft.geometry.path } : {}),
    };
    // Hneď do úložiska (viď `setWalkedNow`): plán spustený zo zoznamu výletov by inak zmizol celý.
    { const nextTrails = [planTrail, ...readLocalTrails()]; writeLocalTrails(nextTrails); setLocalTrails(nextTrails); }
    translateLocalTrailDesc(tid, () => setLocalTrails(readLocalTrails()), planTrail.desc);
    const dateStr = draft.dateKind === 'flexible' ? '' : (draft.date ?? '');
    // #42 — konzervatívny default: draft.visibility chýba len na starých draftoch (autosave
    // z čias pred týmto poľom), fallback je preto 'private', NIE 'open'. Len výslovné 'open'
    // zakladá "partner" plán + verejný inzerát (trip_events) — predtým sa toto vôbec nepýtalo.
    const isOpen = draft.visibility === 'open';
    addPlan(tid, isOpen ? 'partner' : 'solo', dateStr);
    if (isOpen) {
      const ev: PartnerEvent = {
        id: `plan-event-${now}`, tripId: tid,
        dates: dateStr.length >= 7 ? [dateStr] : [],
        month: dateStr.length >= 7 ? dateStr.slice(0, 7) : dateStr,
        socialization: '', host: t('pack.map.hostAndYourDog', { name: firstName }), hostIsMe: true,
        at: now, joinedByMe: true,
        // AKO SA TAM IDE — organizačná pomôcka inzerátu (Matej 2026-08-26). Na `HeroTrail`
        // to zámerne NIE JE: výlet definuje trasa, nie jeden spoločný odchod.
        // Vzniká, len keď je čo povedať; pri „idem sám" sa sem nedostane už z formulára
        // (celý blok je tam zašednutý) ani odtiaľto — táto vetva beží iba pri `isOpen`.
        ...(draft.travelMode || draft.travelFrom || draft.pickup
          ? { travel: {
              ...(draft.travelMode ? { mode: draft.travelMode } : {}),
              ...(draft.travelFrom ? { from: draft.travelFrom } : {}),
              ...(draft.pickup ? { pickup: true, seats: draft.pickupSeats ?? 1 } : {}),
            } }
          : {}),
      };
      setEventsNow((prev) => [ev, ...prev]);
    }
    // ODOZVA. Naplánovanie do 31. 8. 2026 nemalo žiadnu — sprievodca sa len zavrel.
    // ⚠️ PRED `closeAdd()`, rovnako ako pri zápise: zatvorenie sprievodcu zhasína jeho stav
    //    a reveal si z neho ešte berie podklad.
    openPlanRevealFor(planTrail, draft, totalDistanceM(anchor) / 1000);
    closeAdd();
    return true;
  };

  // bod 1 (iterácia 15): ľavá skupina status riadku — zdieľaná medzi desktop .trp-status-row
  // (v .trp-topbar) a mobile .trp-mheader-status (i13 bod 1), presne tá istá "ako desktop"
  // logika ako predtým, len teraz pilulky namiesto holých ikoniek.
  // Matej 2026-07-22: km + ✓ SPOJENÉ do jednej pilulky (✓ N · Y km) → Walked tab; ★ → Wishlist tab.
  // Matej 2026-07-23: header konsolidovaný 4→2 pilulky. TRIPSTATS (✓ N · km) a TRIPLIST (🐾) sú dva
  // povrchy tej istej route /pack/map/triplist (?tab=stats vs list). ✓/★ dashboard modal ZRUŠENÝ,
  // wishlist splynul do triplistu.
  // Matej 2026-07-26 (tretie kolo): header rozdelený na TRI časti — ĽAVÁ = LEVEL, STRED =
  // TRIPSTATS + TRIPLIST + ADD TRIP (centrované v riadku), PRAVÁ = messages + zvonček.
  // Krajné bloky majú flex:1, stredný len svoju šírku → stred je naozaj v osi riadku, nie
  // „niekde medzi". ĽAVÁ časť = identita (avatar + PILGRIM + level v pilulke + N trips · X km),
  // klikacia na /pack/map/triplist?tab=stats — od 2026-08-05 rovnaká ako na mobile.
  // 2026-07-30 (issue #33): rang + level UŽ NIE JE hardcoded „Pútnik Lvl 1" — počíta sa z bodov
  // (`profilePointsFor` → `@/lib/tripPoints`, ceny a krivka = dashboard tab Mapa). Rovnaké číslo
  // ako vo vysvedčení, jedna funkcia pre oba povrchy. Tooltip nesie rozpad „za čo".
  //
  // 2026-08-05: IDENTITA JE JEDEN BLOK PRE PC AJ MOBIL. Matej: „pri PILGRIM nie je profilová foto
  // ako sme si povedali je to len na mobile… aj ten level (urob to tak aj na PC)" + „zosúlaď to
  // aby bolo aj na PC a daj tiež lvl do pills ako na mobile".
  // Predtým to boli DVA kusy kódu (desktop `renderStatusLeft` bez avatara, bez podriadku,
  // neklikateľný, s popiskom „Lvl"; mobil `.trp-midentity` s avatarom a pilulkou) — a presne
  // preto sa rozišli. Teraz jedna funkcia, jedna sada tried; nedá sa to rozísť po treťom redizajne.
  //
  // 2026-08-24 — KLIK NA PILULKU LEVELU OTVORÍ PANEL PÁSIEM, klik inde vedie ako doteraz na
  // triplist. Rozlišuje sa cieľom kliku, NIE vnoreným tlačidlom: `.trp-midentity` je `<button>`
  // a button vnútri buttonu je neplatné HTML (React to prepustí, prehliadač nie).
  // Bublina `title=` s rozpisom bodov zanikla — na dotykovom telefóne sa nedala vyvolať vôbec
  // a rozpad v nej bol zlepený do jedného riadku (Matej: „zvačši popup tak aby sa nemuselo
  // scrolovať a info boli vidno").
  // V náhľade /magnet = VÝKLAD Matejovej identity (13. 10. 2026: *„ponechal to 1:1 ako to máme
  // vo vnútri… moje meno/iniciály aj údaje s výletov"*). Klik vedie do ŠTATISTÍK náhľadu.
  /* APP_NEW (Matej 9. 11. 2026: *„fotka na /map by mala byť ako na stats"*): dvojica fotiek človek + pes
     (`.tw-avs` zo `TripStatsWall`) a level planétkou s číslom (`PilgrimBadge`). Dva riadky km a výlety ostávajú. */
  const renderIdentityApp = () => (
    <div
      role="button"
      tabIndex={0}
      className="trp-midentity trp-midentity--app"
      // 9. 11. 2026 (Matej): fotka človeka, fotka psa aj planétka otvoria ŠTATISTIKY — jeden cieľ pre celý blok.
      // Stará obrazovka levelu (`LevelPanel`) sa odtiaľto neotvára; level je odkaz v ploche štatistík (`TripStatsWall`).
      onClick={() => navigate('/pack/map/triplist?tab=stats')}
      onKeyDown={(e) => { if (e.key === 'Enter') navigate('/pack/map/triplist?tab=stats'); }}
    >
      <span className="trp-avs">
        {id.avatarUrl ? <img className="trp-av" src={sizedUrl(id.avatarUrl, 160)} alt="" /> : <span className="trp-av trp-av--initial">{id.avatarInitial}</span>}
        {id.dogs.filter((d) => d.cloudinary_main_url).slice(0, 3).map((d) => <img key={d.id} className="trp-av trp-avd" src={sizedUrl(d.cloudinary_main_url as string, 120)} alt="" />)}
      </span>
      <PilgrimBadge level={levelInfo.level} pct={levelInfo.pct} label={t('pack.map.levelAriaLabel', { level: levelInfo.level })} />
      <span className="trp-midentity-txt">
        <span className="trp-mstats2">
          <span><b>{fmtKm(walkedKm)}</b><i>{t('pack.map.statKm')}</i></span>
          <span><b>{walkedCount}</b><i>{t('pack.map.statTrips' + pluralKey(walkedCount))}</i></span>
        </span>
        <span className="trp-pcstats">
          <span><b>{fmtKm(walkedKm)}</b><i>{t('pack.map.statKm')}</i></span>
          <span className="trp-pcsep" aria-hidden />
          <span><b>{walkedCount}</b><i>{t('pack.spotlight.pillTrips' + pluralKey(walkedCount))}</i></span>
          <span className="trp-pcsep" aria-hidden />
          <span><b>{walkedCountryCount}</b><i>{t('pack.spotlight.pillCountries' + pluralKey(walkedCountryCount))}</i></span>
        </span>
      </span>
    </div>
  );

  const renderIdentity = () => APP_NEW ? renderIdentityApp() : (
    <button
      type="button"
      className="trp-midentity"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('.trp-level-num')) { setLevelPanelOpen(true); return; }
        navigate('/pack/map/triplist?tab=stats');
      }}
    >
      {/* Avatar + prstenec postupu + číslo levelu na jeho okraji (Matej 2026-08-28).
          `tierVars` visí na obale, aby farbu pásma zdedil prstenec AJ číslo — dva prvky,
          jedna farba, jeden zdroj (`@/lib/packTiers`). Geometria = `AvatarRing`
          (jeden zdroj s `PackIdentityBar.tsx`, 22. 9. 2026); trieda `trp-level-num`
          na odznaku ostáva — `onClick` vyššie ju hľadá cez `closest()`. */}
      <AvatarRing
        pct={levelInfo.pct}
        avatarUrl={id.avatarUrl}
        avatarInitial={id.avatarInitial}
        wrapClassName="trp-avwrap"
        wrapStyle={tierVars(levelInfo.level)}
        photoClassName={id.avatarUrl ? 'trp-mavatar' : 'trp-mavatar trp-mavatar--initial'}
        badgeClassName="trp-level-num trp-level-num--notch"
        badgeStyle={tierVars(levelInfo.level)}
        badgeAriaLabel={t('pack.map.levelAriaLabel', { level: levelInfo.level })}
        badgeContent={<em>{levelInfo.level}</em>}
      />
      <span className="trp-midentity-txt">
        <span className="trp-level">
          {/* 2026-08-09: rang ide cez i18n (`pack.map.rankPilgrim`), nie cez natvrdo anglické
              `levelInfo.rank` — to isté slovo ukazuje aj karta na `/pack` a v SK to má byť
              „Pútnik", nie „Pilgrim". */}
          <span className="trp-level-name">{t('pack.map.rankPilgrim')}</span>
          {/* Matej 2026-08-03: „to LVL ma ruší" → popisok preč, ostáva holé číslo.
              2026-08-28: pilulka z riadku ZMIZLA — číslo sedí na okraji avatara vyššie,
              takže rangu ostal celý riadok („zväčši slovo pútnik", 26. 8.). */}
        </span>
        {/* Mobil má na tomto mieste dva riadky s číslami — na 390 px sa slovo PÚTNIK
            aj s číslami do jedného bloku nezmestí (Matej 2026-08-28). CSS rozhoduje,
            ktoré z dvojice je vidieť; render je jeden pre obe šírky. */}
        <span className="trp-mstats2">
          <span><b>{fmtKm(walkedKm)}</b><i>{t('pack.map.statKm')}</i></span>
          <span><b>{walkedCount}</b><i>{t('pack.map.statTrips' + pluralKey(walkedCount))}</i></span>
        </span>
        {/* PC: km | výlety | krajiny v JEDNOM rade, oddelené zvislou čiarou (Matej 5. 10. 2026).
            Nahradilo slovo PÚTNIK aj tri pilulky (🏆 · Triplist · PRIDAŤ) — viď `.trp-status-row`
            v PC skine. Zobrazuje ho len PC hlavička; mobil ostáva pri dvoch riadkoch vyššie. */}
        <span className="trp-pcstats">
          <span><b>{fmtKm(walkedKm)}</b><i>{t('pack.map.statKm')}</i></span>
          <span className="trp-pcsep" aria-hidden />
          <span><b>{walkedCount}</b><i>{t('pack.spotlight.pillTrips' + pluralKey(walkedCount))}</i></span>
          <span className="trp-pcsep" aria-hidden />
          <span><b>{walkedCountryCount}</b><i>{t('pack.spotlight.pillCountries' + pluralKey(walkedCountryCount))}</i></span>
        </span>
      </span>
    </button>
  );

  const renderStatusLeft = () => (
    <div className="trp-status-left">{renderIdentity()}</div>
  );

  // ── TRI PILULKY V HLAVIČKE ZANIKLI (Matej 5. 10. 2026) ───────────────────────────────
  // 🏆 km · Triplist · PRIDAŤ. Prvé dve viedli do TOHO ISTÉHO hubu (`/pack/map/triplist`,
  // karty TRIPLIST/ŠTATISTIKY) ako klik na identitu; PRIDAŤ robil to isté čo `+` v lište.
  // Matej: „zúžil by som horný nav… konsolidácia". Štatistiky nesie identita (`.trp-pcstats`).

  // D4 nav rework (2026-07-24, Matej: "nechaj to vnútri headru a len to posun na pravý roh
  // toho vnútorného bloku") — messages sú PRIDANÉ ako sibling tohto klastra v .trp-status-row /
  // .trp-mheader-status. Matej 2026-07-26 (druhé kolo): tu ostávajú LEN dve ikonky — správy a
  // napravo od nich zvonček upozornení. NEXT TRIP (chodec + počet dní) zrušený úplne (Matej,
  // tretie kolo: „to vymaz nie je to aktualna polozka v menu na ziadnej stranke na webe" —
  // D5 badge z PackNotifications.tsx odstránený, `hideNextTrip` prop už neexistuje).
  // ADD TRIP je späť v pilulkovom rade vľavo.
  // `dark` je PARAMETER, nie konštanta (2026-08-26): tú istú funkciu volá tmavá mobilná
  // hlavička aj bledá PC hlavička. Zvonček má farby v INLINE štýloch, takže CSS skinu ich
  // neprebije bez `!important` na piatich miestach — lacnejšie je povedať komponentu pravdu.
  // PONUKA MIEST — JEDNA pre obe hlavičky (26. 9. 2026). Do dnes žila len v PC hlavičke
  // (`.trp-topbar`), ktorá je pod 1024 px skrytá: na mobile Mapy.com návrhy vrátilo, ale
  // nebolo ich kam nakresliť — pole hľadania vyzeralo mŕtve (audit /pack/map, bod A1).
  const renderPlaceSug = () => (
    <>
      {placeSug.length === 0 && placeEmpty && (
        <div className="trp-mapsug">
          <div className="trp-mapsug-item trp-mapsug-none">
            {t('pack.map.searchNoPlace')}
          </div>
        </div>
      )}
      {placeSug.length > 0 && (
        <div className="trp-mapsug">
          {placeSug.map((s, i) => (
            <div
              key={i}
              className="trp-mapsug-item"
              onClick={() => {
                pickedPlaceRef.current = s.name.trim();
                setMapTarget({ ll: [s.lat, s.lon], zoom: placeZoom(s.type) });
                // 🐾 stojí tam naše miesto (útulok, služba, útulňa)? → PoiLayer otvorí jeho kartu (13. 12. 2026)
                if (s.type === 'poi') window.dispatchEvent(new CustomEvent('dogypt:poi-focus', { detail: { lat: s.lat, lon: s.lon, name: s.name } }));
                setPlaceQuery(s.name);
                setPlaceSug([]);
                setMSearchOpen(false);
              }}
            >
              <div className="trp-mapsug-name">{s.name}</div>
              {s.sub && <div className="trp-mapsug-sub">{s.sub}</div>}
            </div>
          ))}
        </div>
      )}
    </>
  );

  // V náhľade 1:1, ale bez funkcie — ťuk na správy či upozornenia otvorí popup Dogypťanov.
  const renderHeaderRight = (dark = true) => (
    <div
      className="trp-headright"
      onClickCapture={mg ? (e) => {
        e.preventDefault(); e.stopPropagation();
        // Vysvetlivka podľa tlačidla v kapsule (`data-mg` v PackNotifications), nie stráž.
        const k = (e.target as Element).closest('[data-mg]')?.getAttribute('data-mg');
        mg.lock(k === 'msgs' || k === 'notif' ? k : 'action');
      } : undefined}
    >
      {/* KAPSULA ako na každej inej stránke /pack (Matej 3. 10. 2026: *„správy a upozornenia sú
          na mobile klasicky v spoločnom chipe… nech je to všade také isté"*). Do vtedy tu boli
          dve samostatné tmavé kolieska („obrátená pilulka" z 26. 8.) a na papyruse zanikali. */}
      {/* SOS LEN TU, v hlavičke /map (Matej 30. 10. 2026: *„sos by som dal len na /map zatiaľ nikam inam,
          len tam do hlavičky“*). Zatiaľ len testovacia appka; LIVE až po jeho „ok“. */}
      {/* 4. 11. 2026: SOS je späť (obsah postavený) — len TEST_BUILD, vedľa kapsuly správ a upozornení. */}
      {/* Šat Papyrus 3D: SOS, správy a upozornenia v jednej kapsule (ako PackTopRow). */}
      {/* Kapsulu kreslí `TopActions` (jeden zdroj geometrie pre feed, mapu aj AINUBIS; 9. 11. 2026). */}
      {APP_NEW
        ? <TopActions dark={dark} className="trp-header-notif" last24h={id.packToday} total={id.packTotal} />
        : (<>
          {(VET_ER_ON || SOS_ON) && <SosButton />}
          <PackNotifications dark={dark} layout="inline" className="trp-header-notif" last24h={id.packToday} total={id.packTotal} capsule />
        </>)}
    </div>
  );

  // Hľadanie výletu v zozname: bez diakritiky a veľkých písmen, v názve, pohorí a kraji. Na mape sa nepoužije.
  const foldTxt = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const tripSearchOn = APP_NEW && BAZAAR_ON && mobileView === 'list' && activeCat === 'trips';
  const tripQ = tripSearchOn ? foldTxt(tripQuery) : '';
  const tripHay = (tr: (typeof allTrails)[number]) => foldTxt([tr.name, tr.region, REGION_OF[tr.region] ?? ''].join(' '));
  const visibleHeroTrails = allTrails
    .map((tr, i) => ({ tr, num: i + 1 }))
    .filter(({ tr }) => {
      // tag chip filter beží na reálnych tr.tags + tr.surface, mapované cez DATA_TAG_TO_UI/
      // SURFACE_TAG_MAP na 8-položkový vocabulary — nefabrikuje dáta, len zjednocuje polia.
      const tripTagSet = new Set([
        ...(tr.tags ?? []).map((tg) => DATA_TAG_TO_UI[tg]).filter(Boolean),
        ...(tr.surface ?? []).map((s) => SURFACE_TAG_MAP[s]).filter(Boolean),
      ]);
      return (
        // plánované výlety (neprešli sa) NEpatria do ľavého bloku „všetky výlety" — len na mapu (pin),
        // do Events a Triplistu. Po označení walked (autor) sa z plánu stane bežný trip a objaví sa tu.
        !(tr.id.startsWith('plan-') && !walkedIds.has(tr.id)) &&
        (!overlayOn.mine || walkedIds.has(tr.id)) &&
        // 🔴 ODYSEA JE VLASTNÁ PRIEHRADKA, NIE STUPEŇ (Matej 2026-08-27, §12.4 kánonu).
        //    ODYSEA vracia VŠETKY viacdňové bez ohľadu na náročnosť; ostatné stupne naopak
        //    viacdňové NEVRACAJÚ.
        //    ⚠️ PRIJATÝ DÔSLEDOK, ktorý Matej odklepol: dvojdňová ŤAŽKÁ túra sa pod HARD
        //    nenájde — je len pod ODYSEA. Bez toho by stála v oboch a filter by na jednu
        //    otázku odpovedal dvakrát.
        (heroDiff === ''
          || (heroDiff === 'Odyssey' ? isOdyssey(tr) : tr.diff === heroDiff && !isOdyssey(tr))) &&
        (heroCrowd === '' || tr.crowd === heroCrowd) &&
        (selectedCountry === '' || trailCountry(tr) === selectedCountry) &&
        // macro región (West/Center/East) filtruje cez REGION_OF[pohorie]; pohorie filtruje
        // priamo tr.region — kaskáda, oba nezávisle aplikovateľné.
        (heroMacroRegion === '' || REGION_OF[tr.region] === heroMacroRegion) &&
        // acts/tagy vedia na budúcich tripoch chýbať (typ acts?/tags? je optional) — bez poľa
        // filter NEvylučuje agresívne, radšej ukáže trip ako by ho stratil.
        // 🔴 VŠETKY kategórie výletu, nie len jeho identita (Matej 2026-08-27) — túra
        // s piknikom sa MUSÍ nájsť aj pod CHILL, inak by kategória ostala prázdna.
        (heroAct === '' || !tr.acts || tr.acts.length === 0 || isInCategory(tr.acts, heroAct)) &&
        (heroTags.size === 0 || tripTagSet.size === 0 || Array.from(heroTags).some((tg) => tripTagSet.has(tg))) &&
        (!tripQ || tripHay(tr).includes(tripQ))
      );
    });

  /* 🔴 FILTRE PLATIA AJ NA MAPU (2026-09-17). Do opravy sa `<TripMarkers>` kŕmili surovým
     `mapPoints` (z `allTrails`), zatiaľ čo filtre žili len tu, vo `visibleHeroTrails` —
     takže človek zapol filter, bočný zoznam sa prefiltroval a **mapa ostala do jedného
     bodu rovnaká**. Odmerané 17. 9. na tagu 🏔️ HORY: 21 značiek / súčet 181 pred aj po.
     A filter je pritom nakreslený NAD mapou, takže vyzerá ako filter celej obrazovky —
     appka teda odpovedala, že sa nič nestalo.
     ⚠️ Množina, nie hľadanie v poli: zhlukovanie beží pri každom posune mapy, takže
     `.some()` by bolo O(n·m) na každý pan.
     🔴 **ŽIADNY `useMemo`** — tieto riadky sú ZA skorým returnom komponentu, rovnako ako
     `visibleHeroTrails` nad nimi. Prvý pokus ich zabalil do `useMemo` a appka spadla na
     „Rendered more hooks than during the previous render" (celá `/map` = ErrorBoundary).
     Kto to bude „optimalizovať", musí hook vyniesť NAD ten return, nie ho pridať sem.
     ⚠️ Plánov (`plan-`) sa to NETÝKA — tie do `visibleHeroTrails` zámerne nepatria, ale
     `mapPoints` ich vylučuje sám pri vzniku, takže cez tento filter ani neprejdú. */
  const visibleTrailIds = new Set(visibleHeroTrails.map(({ tr }) => tr.id));
  const visibleMapPoints = mapPoints.filter((pt) => visibleTrailIds.has(pt.id));
  // vrstva trás (memo) dostane reťazec, nie nový `Set` na každý render — inak by `memo` nikdy nezabralo
  const visibleTrailIdsKey = visibleHeroTrails.map(({ tr }) => tr.id).join('\n');
  selectTrailRef.current = selectTrail;

  // status riadok staty — reálne z lokálneho walked/fav stavu (žiadny mock); allTrails, nech
  // aj prípadný walked toggle na ADD-flow tripe počíta do celkového km (bod 2 + bod 6).
  // 🔴 POČET AJ KM IDÚ Z JEDNEJ MNOŽINY (UX audit 14. 9. 2026). Do opravy brala hlavička
  // počet zo surového `walkedIds.size` (131) a km hneď vedľa z `allTrails.filter` (69) —
  // dve čísla vedľa seba z dvoch rôznych množín. Surová množina obsahuje aj ID trás, ktoré
  // v katalógu už nie sú (premenované/zrušené slugy, starý seed), takže sa počítali do
  // výletov, ale nie do km. Zvyšok appky (`/pack`, ŠTATISTIKY `PackTriplist.tsx:432`,
  // `PublicProfile.tsx:93`) počíta cez `allTrails.filter` — hlavička bola jediná výnimka.
  const walkedTrails = allTrails.filter((tr) => walkedIds.has(tr.id));
  const walkedCount = walkedTrails.length;
  const walkedKm = walkedTrails
    .reduce((sum, tr) => sum + (parseFloat(tr.km) || 0), 0);
  const fmtKm = (n: number) => fmtNum(n, lang);
  // Krajiny = TÁ ISTÁ funkcia ako vysvedčenie a SNIFFER (`walkedCountries`), nie vlastný počet.
  const walkedCountryCount = walkedCountries(walkedTrails);

  // FILTER (sort) — Top rated (default) / Easiest / Hardest, ovládané z desktop popoveru aj
  // mobilného sheetu; zdieľané pole nech sa karta nerenderuje dvakrát rôzne (desktop vs mobile).
  // Matej 2026-07-27: „journey posledné nie prve" → viacdňové cesty (Cesta hrdinov SNP a spol.)
  // idú VŽDY naspodok svojej skupiny, bez ohľadu na hodnotenie. Predtým boli prvé len preto, že
  // HERO_JOURNEYS stoja na začiatku allTrails — statické poradie dát, nie rozhodnutie.
  // Ruch berieme z AGREGÁTU (seed z nahadzovača + hlasy chodcov), nie z holého `tr.crowd` —
  // to je hodnota, ktorú karta reálne ukazuje. Počíta sa RAZ do mapy, nie v komparátore:
  // sortTrips beží 2–3× za render a komparátor by crowdAggregate() volal ~n·log n krát.
  // ⚠️ ŽIADNY useMemo — sme POD early returnom `if (!id.session) return null` (hľadaj `if (!id.session) return null`),
  // takže hook by sa pri neprihlásenom nezavolal a React by spadol na zmene počtu hookov.
  // Mapa sa preto stavia len keď je zoradenie reálne podľa ruchu.
  const crowdRankById = new Map<string, number>();
  if (mobileSort === 'calmest') {
    for (const { tr } of visibleHeroTrails) crowdRankById.set(tr.id, crowdRank(crowdAggregate(tr, votes[tr.id]).crowd));
  }

  // Známka výletu A/B/C (11. 10. 2026, `lib/tripGrade.ts`) — písmeno sa verejne nezobrazuje,
  // prejaví sa LEN poradím. Rátané RAZ za render (gradeTrail volá geometriu značiek), nie v komparátore.
  const gradeRankById = new Map<string, number>();
  for (const { tr } of visibleHeroTrails) gradeRankById.set(tr.id, gradeRank(gradeTrail(tr, mapNotes.notes).grade));
  const gradeDiff = (a: { tr: { id: string } }, b: { tr: { id: string } }) =>
    (gradeRankById.get(a.tr.id) ?? 2) - (gradeRankById.get(b.tr.id) ?? 2);

  const sortTrips = (arr: typeof visibleHeroTrails) => [...arr].sort((a, b) => {
    // ⚠️ V PRIEHRADKE ODYSEA ROZHODUJE NÁROČNOSŤ (Matej 2026-08-27, §12.4: „ODYSEA ukáže
    // všetky viacdňové zoradené podľa náročnosti"). Je to jediná priehradka, kde sú všetky
    // výlety viacdňové, takže „putovanie naspodok" by tu zoradilo zoznam podľa ničoho.
    if (heroDiff === 'Odyssey') {
      const d = diffRank(a.tr.diff) - diffRank(b.tr.diff);
      if (d !== 0) return d;
      const g = gradeDiff(a, b);
      if (g !== 0) return g;
      return b.tr.stars - a.tr.stars;
    }
    const ja = a.tr.acts?.includes('journey') ? 1 : 0;
    const jb = b.tr.acts?.includes('journey') ? 1 : 0;
    if (ja !== jb) return ja - jb;
    if (mobileSort === 'easiest' || mobileSort === 'hardest') {
      const d = mobileSort === 'easiest' ? diffRank(a.tr.diff) - diffRank(b.tr.diff) : diffRank(b.tr.diff) - diffRank(a.tr.diff);
      if (d !== 0) return d;
      const g = gradeDiff(a, b);
      return g !== 0 ? g : b.tr.stars - a.tr.stars;
    }
    // „Od najkľudnejšieho" (Matej 2026-08-22) — filter ruchu tu bol od 24. 7., zoradenie nie.
    // Pri rovnakom ruchu rozhoduje hodnotenie, nech poradie v skupine nie je náhodné.
    if (mobileSort === 'calmest') {
      const ca = crowdRankById.get(a.tr.id) ?? 4;
      const cb = crowdRankById.get(b.tr.id) ?? 4;
      if (ca !== cb) return ca - cb;
      const g = gradeDiff(a, b);
      return g !== 0 ? g : b.tr.stars - a.tr.stars;
    }
    const g = gradeDiff(a, b); // 'top' — najprv známka, potom hviezdy
    return g !== 0 ? g : b.tr.stars - a.tr.stars;
  });

  // Viewport-driven zoznam (Matej 2026-07-27) — MÄKKO, nie orezanie ako Google Maps: čo je vo
  // výreze ide hore, zvyšok ostáva pod oddeľovačom. Zoznam tak nikdy nezostane prázdny (výber
  // trasy priblíži mapu na ňu → tvrdý filter by panel takmer vyprázdnil), ale poradie sa reálne
  // premiešava podľa toho, kam sa člen na mape pozerá. Dropdown filtre (krajina/región/aktivita/
  // tagy) bežia PRED tým, vo visibleHeroTrails — viewport ich nenahrádza, len dopĺňa.
  // NÁHĽAD /magnet: 10 výletov zdarma NA ZAČIATOK zoznamu, hneď za sebou, potom ostatné
  // (Matej 13. 10. 2026). Bez delenia „v tomto výreze / inde" — inak by sa desiatka roztrhla.
  const mgFreeFirst = (arr: typeof visibleHeroTrails) => [
    ...arr.filter(({ tr }) => isFreeTrip(tr.id)), ...arr.filter(({ tr }) => !isFreeTrip(tr.id)),
  ];
  const inViewTrails = mg ? mgFreeFirst(sortTrips(visibleHeroTrails)) : viewBox
    ? sortTrips(visibleHeroTrails.filter(({ tr }) => {
        const box = trailBox.get(tr.id);
        return !box || boxIntersects(box, viewBox);
      }))
    : sortTrips(visibleHeroTrails);
  const elsewhereTrails = mg ? [] : viewBox
    ? sortTrips(visibleHeroTrails.filter(({ tr }) => {
        const box = trailBox.get(tr.id);
        return !!box && !boxIntersects(box, viewBox);
      }))
    : [];
  // spoločné pole pre počty (mobilný sheet „Show N", prázdny stav) — poradie = ako sa renderuje.
  const sortedVisibleHeroTrails = [...inViewTrails, ...elsewhereTrails];

  // zoznam kariet vrátane oddeľovača — zdieľaný desktopom (.trp-cards-scroll, withRef kvôli
  // hover→scrollIntoView) a mobilom (.trp-mlist, bez ref).
  /**
   * 🔴 NULA VÝSLEDKOV PO FILTROCH MLČALA (audit `/map`, opravené 17. 9. 2026).
   * Od 17. 9. platia filtre aj na mapu, takže prísna kombinácia vyprázdni NARAZ zoznam
   * aj mapu — a človek dostal prázdnu obrazovku bez jediného slova, na nerozoznanie od
   * appky, ktorá sa nenačítala. Veta MUSÍ povedať aj cestu von: filtre sú v paneli nad
   * zoznamom, ale keď je panel prázdny, nie je čoho sa chytiť.
   */
  // ⚠️ Vlastný súčet, nie `activeFilterCount` — ten ráta aj ZORADENIE, a to zoznam
  // nikdy nevyprázdni. Ponúkať „zrušiť filtre" kvôli inému poradiu je falošná cesta von.
  // Nulovanie robí existujúca `clearAllFilters()` (jedno miesto, jeden zoznam filtrov).
  const emptyByFilters = heroDiff !== '' || heroCrowd !== '' || selectedCountry !== ''
    || heroMacroRegion !== '' || heroAct !== '' || heroTags.size > 0 || tripQ !== '';

  // NÁHĽAD /magnet — počet zamknutých výletov a „Skús pridať výlet" (sprievodca bez uloženia).
  const mgLockedCount = allTrails.filter((tr) => !tr.id.startsWith('plan-') && !isFreeTrip(tr.id)).length;
  const mgTryAdd = () => {
    setInlineDetailId(null);
    setMobileView('map');
    setAddEntryOpen(false);
    setAddMapPhase('off');
    setFinishTrailId(null);
    setAddFlow('walked');
  };

  const renderTripList = (withRef: boolean) => (
    <>
      {/* na verejnej /map blok AINUBISa nie je (Matej 7. 11.: „kazia dojem z appky“) */}
      {mg && mg.kind !== 'map' && (
        <MagnetTripsInfo
          where="list"
          locked={mgLockedCount}
          onTryAdd={mgTryAdd}
        />
      )}
      {sortedVisibleHeroTrails.length === 0 && (
        <div className="trp-listempty">
          <p>{emptyByFilters ? t('pack.map.noneMatchFilters') : t('pack.map.noneHere')}</p>
          {emptyByFilters && (
            <button type="button" onClick={clearAllFilters}>{t('pack.map.clearFilters')}</button>
          )}
        </div>
      )}
      {inViewTrails.map(({ tr }) => renderListCard(tr, withRef))}
      {elsewhereTrails.length > 0 && (
        <div className="trp-cards-sep">
          <span>{inViewTrails.length === 0 ? t('pack.map.nothingInThisView') : t('pack.map.elsewhereOnMap')}</span>
          <b>{elsewhereTrails.length}</b>
        </div>
      )}
      {elsewhereTrails.map(({ tr }) => renderListCard(tr, withRef))}
    </>
  );
  // Od 24. 11. 2026 aj PC: 881 ikoniek hodnotenia a 1785 img naraz držalo 8,4k DOM uzlov. Hover z mapy scrolluje na
  // slot cez `data-trip-id` (placeholder má nameranú výšku), IntersectionObserver kartu dokreslí.
  const renderListCard = (tr: HeroTrail, withRef: boolean) => (
    <TripCardSlot key={tr.id} tripId={tr.id}>{() => renderTripCard(tr, withRef)}</TripCardSlot>);

  // karta zdieľaná medzi desktop .trp-cards-scroll a mobile .trp-mlist (bod 5) — withRef len
  // pre desktop (hover→scrollIntoView), mobile ju nepotrebuje (touch, žiadny hover-scroll).
  const renderTripCard = (tr: HeroTrail, withRef: boolean) => {
    const idx = photoIdx[tr.id] ?? 0;
    // trip bez vlastnej fotky → per-aktivita placeholder (paddleboard nedostane les), stabilný podľa id
    // 📉 ZMENŠENÁ (audit /pack/map B3, 26. 9. 2026): všetkých 544 fotiek výletov má v dátach
    // holú Cloudinary adresu bez transformácie — karta ťahala ORIGINÁL (aj 4000 px .jpg).
    // Karta je najviac ~360 px široká ⇒ strop 1080 px na dlhšej strane = ostrá na retine.
    // Karta v zozname má najviac ~400 px (panel 440) × DPR 2 ⇒ 800; 1080 ťahal 13 MB pri otvorení (audit 27. 9.).
    const photo = sizedUrl(tr.photos[idx] ?? tr.photos[0], 800) || placeholderFor(tr.acts, tr.id);
    const agg = crowdAggregate(tr, votes[tr.id]);
    const others = Math.max(0, agg.dogyptianCount - founderDogyptians(tr)); // Dogypťania nad zakladateľa (človek + psy)
    // ⚠️ `walkerCount` = koľkí PREŠLI. `walkedCount` je od 17. 9. počet HODNOTENÍ a dal by tu nulu vždy.
    // PLÁN (nepрešiel sa) = ponuka: žiadna náročnosť/popularita/hazard/rating (výlet sa neodohral).
    // Walked vie dať LEN autor → tým sa prepne na odohraný trip (walked-popup vyžiada náročnosť+popularitu).
    const isUnwalkedPlan = tr.id.startsWith('plan-') && !walkedIds.has(tr.id);
    const isMine = authorOf(tr) === firstName;
    // KONCEPT — chýbajú povinné polia, takže výlet nejde von. Odvodzuje sa zo záznamu
    // (tripShared.tsx), neukladá sa; dopísanie ho zhasne samo.
    const draftMissing = tripDraftMissing(tr, memberIds);
    const awaitingApproval = draftMissing.length === 0
      && trailMeta[tr.id]?.mine === true && trailMeta[tr.id]?.status === 'pending';
    /**
     * ── PREČO JE TENTO VÝLET V TOMTO FILTRI (Matej 2026-08-31) ────────────────────────
     *
     * „človek klikne vo filtri chill a vyskočia mu kategórie vyklikané ako chill ale aj hike
     *  s chipom (označením-chill)"
     *
     * Filter číta VŠETKY kategórie výletu (`isInCategory`), odznak nesie JEDNU
     * (`primaryCategoryOf`) — takže pod VISIT sa objaví aj túra, ktorá nesie táborisko.
     * Bez tejto dvojice odznakov to vyzerá ako chyba filtra: „prečo mi pod VISIT svieti HIKE".
     * ⚠️ Ukazuje sa LEN počas filtrovania a LEN keď sa identita s filtrom rozchádza — inak
     * by každá karta niesla pilulku, ktorá nič nevysvetľuje.
     * ⚠️ Hodnota môže byť aj STARÁ aktivita ('picnic', 'overnight'), nielen nový chip: tie
     * v datasete ležia ďalej a do kategórie patria rovnako. Preto sa najprv skúsi chip
     * a až potom slovník aktivít.
     */
    const identity = primaryCategoryOf(tr.acts);
    const viaAct = heroAct !== '' && identity !== heroAct
      ? (tr.acts ?? []).find((a) => ACT_TO_CATEGORY[a] === heroAct)
      : undefined;
    const viaChip = viaAct ? CHIP_BY_ID[viaAct] : undefined;
    const viaLabel = viaAct
      ? (viaChip ? (t(`pack.map.chipLabel.${viaAct}`) === `pack.map.chipLabel.${viaAct}` ? viaChip.label : t(`pack.map.chipLabel.${viaAct}`)) : t(`pack.map.activityLabel.${viaAct}`))
      : '';
    return (
      <div
        key={tr.id}
        ref={withRef ? (el: HTMLDivElement | null) => { heroCardRefs.current[tr.id] = el; } : undefined}
        className={`trp-bigcard${hoverId === tr.id || inlineDetailId === tr.id ? ' hot' : ''}${isGhostJourney(tr, packWalked) ? ' trp-bigcard--ghost' : ''}`}
        onMouseEnter={() => setHoverId(tr.id)}
        onMouseLeave={() => setHoverId(null)}
        onClick={() => selectTrail(tr)}
      >
        <div className="trp-bigcard-photo">
          {tr.photos.length > 1
            ? <SwipePhotos photos={tr.photos.map((u) => sizedUrl(u, 800) || u)} idx={idx} onIdx={(i) => setPhotoIdx((p) => ({ ...p, [tr.id]: i }))} position={(i) => coverPos(tr, i)} />
            : photo && <img className="trp-bigcard-img" src={photo} alt="" loading="lazy" decoding="async" draggable={false} style={{ objectPosition: coverPos(tr, idx) }} />}
          <img className="trp-cardflag" src={flagUrl(trailCountry(tr))} alt="" loading="lazy" decoding="async" draggable={false} />
          {mg && !isFreeTrip(tr.id) && <span className="trp-lockbadge"><HandLock size={12} /></span>}
          {tr.photos.length > 1 && (
            <div className="trp-bigcard-photonav">
              <button
                type="button"
                className="trp-bigcard-photobtn"
                onClick={(e) => { e.stopPropagation(); cyclePhoto(tr.id, -1, tr.photos.length); }}
                aria-label={t('pack.map.previousPhoto')}
              >{APP_NEW ? <ThinArrow dir="left" size={20} /> : '‹'}</button>
              <button
                type="button"
                className="trp-bigcard-photobtn"
                onClick={(e) => { e.stopPropagation(); cyclePhoto(tr.id, 1, tr.photos.length); }}
                aria-label={t('pack.map.nextPhoto')}
              >{APP_NEW ? <ThinArrow dir="right" size={20} /> : '›'}</button>
            </div>
          )}
          {tr.photos.length > 1 && (
            <div className="trp-bigcard-dots">
              {tr.photos.map((_, i) => (
                <span key={i} className={`trp-bigcard-dot${idx === i ? ' on' : ''}`} />
              ))}
            </div>
          )}
          {/* ✓/★ v HORNOM pravom rohu fotky (bod 3, Matej 2026-07-22).
              Matej 2026-07-27: keď je trip PREJDENÝ, ostáva len zelený ✓ Walked — Triplist
              zmizne (načo plánovať, čo už máš za sebou). Rovnaká logika ako detail výletu,
              tam je navyše dropdown „Add to triplist" pre opakovanie. */}
          <div className="trp-bigcard-photoacts">
            {/* Walked: pri pláne LEN pre autora (ostatní ho nemôžu označiť ako prejdený — nebol) */}
            {(!isUnwalkedPlan || isMine) && (
              <button
                type="button"
                className={`trp-bigcard-photoactbtn trp-bigcard-photoactbtn--walked${walkedIds.has(tr.id) ? ' on' : ''}${APP_NEW && walkedIds.has(tr.id) ? ' trp-walkbadge' : ''}${APP_NEW && !walkedIds.has(tr.id) ? ' pk-b3 pk-b3--lapis' : ''}`}
                aria-label={walkedIds.has(tr.id) ? t('pack.trip.walkedAriaLabel') : undefined}
                onClick={(e) => {
                  e.stopPropagation();
                  /* ⚠️ VLASTNÝ NEPREJDENÝ PLÁN IDE TRIPFLOWOM, NIE POPUPOM (Matej 2026-08-25).
                        `toggleWalked` otvorí malý popup na náročnosť a ruch — to je tretia cesta
                        k tomu istému zápisu a nevie o značkách, fotkách ani príbehu. Prejdený
                        plán sa má otvoriť ako zápis s predvyplnenou trasou. Odznačiť (`on`)
                        ostáva na `toggleWalked` — to je návrat, nie zápis. */
                        if (isUnwalkedPlan && isMine) { openWalkPlan(tr.id); return; }
                  if (mg) { mg.lock('action'); return; } // „Prejdené" v náhľade nič neruší
                  if (walkedIds.has(tr.id)) { setUnwalk(tr); return; }
                  toggleWalked(tr.id);
                }}
              >
                {APP_NEW && !walkedIds.has(tr.id) ? t('pack.trip.markWalked') : APP_NEW ? <WalkedCheck size={40} /> : <>{'✓ '}{t('pack.map.walked')}</>}
                {/* Koľko bodov ten klik naozaj dá — SKUTOČNÉ číslo tejto trasy (5 + km +
                    stúpanie / pevná cena magistrály), nie paušál. Po odškrtnutí zmizne: body
                    už padli. */}
                {!walkedIds.has(tr.id) && <PointsPill value={walkPointsFor(tr)} />}
              </button>
            )}
            {!APP_NEW && !walkedIds.has(tr.id) && (
              <button
                type="button"
                className={`trp-bigcard-photoactbtn${favIds.has(tr.id) ? ' on' : ''}`}
                onClick={(e) => { e.stopPropagation(); toggleFav(tr.id); }}
              >★ {t('pack.map.triplist')}</button>
            )}
          </div>
          {APP_NEW && !walkedIds.has(tr.id) && (
            <button type="button" className={`trp-tlbtn pk-b3 ${favIds.has(tr.id) ? 'pk-b3--gold' : 'pk-b3--paper'}`} aria-label={t(favIds.has(tr.id) ? 'pack.map.inTriplist' : 'pack.map.triplist')} aria-pressed={favIds.has(tr.id)} onClick={(e) => { e.stopPropagation(); toggleFav(tr.id); }}><SysIcon name="triplist" size={32} /></button>
          )}
          {/* bod 3: náročnosť · km + popularita + hazard(červený) — dolný ľavý roh fotky.
              Plán = žiadne meta (výlet sa neodohral), len „Planned" pilulka. */}
          <div className="trp-bigcard-photometa">
            {/* vodná plocha (isWaterTrail) nikdy nemá náročnosť/km — PhotoMetaPills (packCommunityUI)
                by ich vykreslilo naostro („↔  km", fake difficulty), preto sa tu pre vodu vôbec
                nevolá namiesto snahy dotlačiť do neho prázdne hodnoty. */}
            {/* OKRUH (bez nakreslenej čiary) nemá km ani náročnosť rovnako — ale MÁ ruch, takže
                sa PhotoMetaPills volá a mlčia v ňom len tie dve pilulky (`hasRouteMetrics`). */}
            {isUnwalkedPlan
              ? <span className="trp-plannedpill">🗓️ {t('pack.map.planned')}</span>
              : draftMissing.length > 0
              ? <span className="trp-draftpill">📝 {t('pack.map.draftPill')}</span>
              : awaitingApproval
              ? <span className="trp-draftpill">⏳ {t('pack.trip.pending')}</span>
              : isWaterTrail(tr) ? null
              : <PhotoMetaPills agg={agg} km={tr.km} ascentM={(tr as { ascentM?: number }).ascentM} hasRoute={hasRouteMetrics(tr)} iconOnly={APP_NEW && narrow} />}
          </div>
        </div>
        {/* MIESTO, KDE SA KONCEPT DOPÍŠE. Bez neho je „doplň neskôr" sľub bez adresy —
            človek by výlet našiel, ale nemal by kde pokračovať. Vypisuje sa AJ ČO CHÝBA:
            samotné „nedokončené" núti otvárať formulár, aby sa to zistilo.
            ⚠️ HNEĎ POD FOTKOU, nie na spodku karty: na mobile spodnú hranu karty prekrýva
            plávajúca lišta MAPA/PRIDAŤ, takže tam by veta aj tlačidlo ležali pod ňou. */}
        {draftMissing.length > 0 && (
          <div className="trp-draftrow" onClick={(e) => e.stopPropagation()}>
            <span className="trp-draftmiss">{t('pack.map.draftMissing', { fields: draftMissing.map((k) => t(k)).join(', ') })}</span>
            <button type="button" className="trp-draftbtn" onClick={(e) => { e.stopPropagation(); openFinishTrip(tr.id); }}>
              {t('pack.map.draftFinish')}
            </button>
          </div>
        )}
        {/* bod 3: telo karty = 2 stĺpce — vľavo 3 riadky (loc/název/autor), vpravo
            rating(packy)·difficulty·Crowd. */}
        <div className="trp-bigcard-body">
          <div className="trp-bigcard-info">
            {/* pohorie · región label pod fotkou (Matejov feedback bod 3) — región
                len keď je pohorie namapované cez REGION_OF (guard, nič sa nefabrikuje) */}
            {/* Pohorie je vlastné meno (neprekladá sa), macro región áno — inak stálo pod
                slovenským zoznamom „MALÉ KARPATY · WEST". Kľúče `pack.map.macroRegion.*`. */}
            <div className="trp-bigcard-loc">{regionLabel(tr.region, t)}</div>
            {viaAct && (
              <div className="trp-bigcard-why">
                <span className="trp-cbadge">
                  <span className="trp-cbadge-e" style={{ fontFamily: FONT_EMOJI }}><TypeMark cat={identity} fallback={ACT_EMOJI[identity] ?? ''} /></span>
                  {t(`pack.map.activityLabel.${identity}`)}
                </span>
                <span className="trp-cbadge trp-cbadge--via">
                  <span className="trp-cbadge-e" style={{ fontFamily: FONT_EMOJI }}>{ACT_EMOJI[viaAct] ?? ''}</span>
                  {viaLabel}
                </span>
              </div>
            )}
            <div className="trp-bigcard-name">{tripName(tr, lang)}</div>
          </div>
          {/* PODPISOVÝ RIADOK (Matej 2026-08-26): „rozdelíme to na 2 riadky — prvý riadok názov,
              treba zväčšiť text, druhý riadok fotka a meno autora a vedľa hodnotenie, malým
              písmom." Hodnotenie prestalo byť pravým STĹPCOM karty a stalo sa poznámkou vedľa
              autora, takže názov dostal celú šírku a smie vážiť.
              autor = svorka čo prešla trip; „+N Dogyptians" = walkeri nad zakladateľov
              (Matej 2026-07-22 — walked count sa presunul sem z crowd stĺpca). */}
          <div className="trp-bigcard-foot">
            <div className="trp-bigcard-authorrow">
              <AuthorAvatars author={authorOf(tr)} size={16} photo={tripAuthors.get(tr.id)?.photo} />
              <button
                type="button"
                className="trp-bigcard-author trp-authorbtn"
                onClick={(e) => { e.stopPropagation(); if (mg) { mg.lock('action'); return; } setCreatorTrail(tr); }}
              >{t('pack.map.byAuthor', { author: authorOf(tr) })}{others > 0 ? ` · ${t('pack.map.plusDogyptians' + pluralKey(others), { n: others })}` : ''}</button>
            </div>
            {/* Plán = žiadne hodnotenie (výlet sa neodohral).
                rating = 0 znamená ŽIADNY hlas (Matej 2026-08-03: „neprešli = žiadny rating"). */}
            {!isUnwalkedPlan && agg.rating > 0 && <BigRating rating={agg.rating} count={agg.walkedCount} mini />}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={`trp-root${mobileView === 'list' ? ' mlist-active' : ''}${mg ? ' trp-root--mg' : ''}${APP_NEW && BAZAAR_ON ? ' von-a' : ''}${planeOpen ? ' plane-open' : ''}${mSearchOpen && mobileView === 'map' ? ' lupa-open' : ''}${activeCat === 'bazaar' ? ' is-bazaar' : ''}`}>
      <style>{FORCE_M ? CSS + FORCE_M_PC_CSS : CSS}</style>
      {unwalk && (
        <UnwalkConfirm
          name={unwalk.name}
          points={walkPointsFor(unwalk)}
          km={unwalk.km}
          onConfirm={() => { if (walkedIds.has(unwalk.id)) toggleWalked(unwalk.id); }}
          onClose={() => setUnwalk(null)}
        />
      )}
      <style>{PALE_CSS}{PALE_MOBILE_CSS}{PALE_ADD_CSS}</style>
      {APP_NEW && <style>{RANK_BADGE_CSS + APP_NEW_CSS + APP_P3D_CSS}</style>}
      <style>{MAP_NOTES_CSS}</style>
      {/* Vlastný <style>, hoci ten istý blok nesie aj MAP_NOTES_CSS vyššie: značka udalosti
          nesmie visieť na tom, že je práve pripojená vrstva zápisov. Dvakrát vložené
          zhodné CSS je bez následku. */}
      <style>{CIRCLE_MARK_CSS}</style>
      <style>{DELETE_BUTTON_CSS}</style>
      <style>{LONG_PRESS_CSS}</style>
      <style>{ADD_NOTE_CSS}</style>
      <style>{MAP_NOTE_CURSOR_CSS}</style>
      <style>{NOTE_PALETTE_CSS}</style>
      <style>{COMMUNITY_CSS}</style>
      <style>{POINTS_PILL_CSS}</style>
      <style>{PARTY_CARD_CSS}</style>

      {/* floating dark "Explore" panel — no header, margined off top/left/bottom. Bod 4/6:
          3 mutually-exclusive stavy (LIST default / inline DETAIL / ADD setup), desktop-only
          (mobile ho celý skrýva — bod 5, viď .trp-sidebar{display:none} v mobile media query). */}
      {/* `is-tool` = panel je práve v stave ADD, teda JE tým „panelom nástrojov" zo zámku §2.2b
          a ako jediný kus chrome pod `trp-draw-lock` ostáva. V stave LIST/DETAIL je to
          prehliadanie a zámok ho schová (viď body.trp-draw-lock v CSS vyššie). */}
      <aside className="trp-sidebar">
        {inlineDetailId ? (() => {
          const dt = allTrails.find((x) => x.id === inlineDetailId);
          if (!dt) return null;
          const idx = photoIdx[dt.id] ?? 0;
          // Detail je širší než karta (na PC až ~800 px) ⇒ vyšší strop, stále nie originál.
          const photo = sizedUrl(dt.photos[idx] ?? dt.photos[0], 1600) || placeholderFor(dt.acts, dt.id);
          // bod 4 (i12): tagy/aktivity s emoji (rovnaký vocabulary ako filter chipy nižšie).
          // ⚠️ KATEGÓRIE, NIE SUROVÉ `acts` (2026-08-27) — piknik aj nocľah sú CHILL a chip
          // by inak stál dvakrát. Zároveň je to ten istý zoznam, podľa ktorého výlet nachádza
          // filter: karta tak povie, prečo sa pod CHILL našla túra.
          const dtChips = [
            ...categoriesOf(dt.acts).map((c) => ({ key: `a:${c}`, label: t(`pack.map.activityLabel.${c}`), emoji: ACT_EMOJI[c] ?? '' })),
            // Chipy kroku 4 vedľa kategórií — kategória hovorí ČO VÝLET JE, chip ČO SME TAM
            // ROBILI. `chipsOf()` prepustí len skutočné chipy, staré 'picnic'/'overnight'
            // ostávajú iba v kategórii (nemajú vlastný preklad).
            ...chipsOf(dt.acts).map((ch) => ({
              key: `c:${ch.id}`,
              label: t(`pack.map.chipLabel.${ch.id}`) === `pack.map.chipLabel.${ch.id}` ? ch.label : t(`pack.map.chipLabel.${ch.id}`),
              emoji: ch.emoji,
            })),
            // 'In the middle of nature'/'nowhere' zrušené (Matej 2026-07-26) — filter aj tu, nielen
            // v TAG_VOCAB, lebo dtChips číta dt.tags priamo (surová dátová hodnota, nie cez TAG_VOCAB).
            // ⚠️ CHIP SA PREKLADÁ, HODNOTA NIE (2026-09-02). Do dnes tu stálo `label: tg`, takže
            // karta na mape ukazovala slovenskému členovi „Forest / Lake", kým ten istý výlet mal
            // v článku „Les / Jazero". Slovník je ten istý, aký používa panel FILTRE — chýbajúci
            // kľúč padá na pôvodnú dátovú hodnotu.
            ...(dt.tags ?? []).filter((tg) => tg !== 'In the middle of nature' && tg !== 'In the middle of nowhere').map((tg) => ({ key: `t:${tg}`, label: TAG_I18N[tg] ? t(TAG_I18N[tg]) : tg, emoji: TAG_EMOJI[tg] ?? '' })),
          ];
          const dtAgg = crowdAggregate(dt, votes[dt.id]);
          const isUnwalkedPlan = dt.id.startsWith('plan-') && !walkedIds.has(dt.id);
          const isMine = authorOf(dt) === firstName;
          // AKO SA TAM IDE — z môjho ŽIVÉHO inzerátu na tento výlet. Zavretý (`closed`)
          // sa nepočíta: kto sa už nemôže pridať, nepotrebuje vedieť, odkiaľ sa vyráža.
          // Po prejdení plánu inzerát zaniká (submitAddTripDraft), takže riadok zhasne sám.
          const dtTravel = isUnwalkedPlan
            ? events.find((e) => e.tripId === dt.id && e.hostIsMe && !e.closed)?.travel
            : undefined;
          return (
            <div className="trp-inldet">
              <div className="trp-inldet-head">
                <button type="button" className="trp-panelnav-btn" onClick={closeInlineDetail} aria-label={t('pack.map.backToList')}><BackIcon /></button>
                <button type="button" className="trp-panelnav-btn" onClick={() => expandDetail(dt.id)} aria-label={t('pack.map.expandToFullPage')}><ExpandIcon /></button>
              </div>
              <div className="trp-inldet-body">
                {/* bod 4 (iterácia 15): fotka — avatar autora (initial, ľavý horný roh) + bočné
                    šípky (reused .trp-bigcard-photonav) + ♡ zmenené na ★ "Add to wishlist"
                    textové tlačidlo (dolný pravý roh, ako karta bod 3). */}
                <div className={`trp-inldet-photowrap${isGhostJourney(dt, packWalked) ? ' trp-ghostphoto' : ''}`}>
                  {dt.photos.length > 1
                    ? <div className="trp-inldet-photo" style={{ position: 'relative', overflow: 'hidden' }}>
                        <SwipePhotos photos={dt.photos.map((u) => sizedUrl(u, 1600) || u)} idx={idx} onIdx={(i) => setPhotoIdx((p) => ({ ...p, [dt.id]: i }))} position={(i) => coverPos(dt, i)} />
                      </div>
                    : photo && <div className="trp-inldet-photo" style={{ backgroundImage: `url('${photo}')`, backgroundPosition: coverPos(dt, idx) }} />}
                  {/* Magistrála na prevzatie autora NEMÁ — „by Hekthor & Matej" by klamalo. */}
                  {!isGhostJourney(dt, packWalked) && (
                  <div className="trp-inldet-authoravatar" title={t('pack.map.byAuthor', { author: authorOf(dt) })}>
                    <span>{authorOf(dt).charAt(0).toUpperCase()}</span>
                  </div>
                  )}
                  {/* Matej 2026-07-22: ✓ walked + ★ wishlist v hornom pravom rohu fotky (rovnaký
                      princíp ako karta; „mark as walked" zmizlo zo spodu detailu → je tu). */}
                  <div className="trp-bigcard-photoacts">
                    {/* Walked: pri pláne LEN autor (ostatní nemôžu — výlet sa neodohral).
                        Prejdený → Triplist zmizne (Matej 2026-07-27, ako karta aj detail). */}
                    {(!isUnwalkedPlan || isMine) && (
                      <button
                        type="button"
                        className={`trp-bigcard-photoactbtn trp-bigcard-photoactbtn--walked${walkedIds.has(dt.id) ? ' on' : ''}${APP_NEW && walkedIds.has(dt.id) ? ' trp-walkbadge' : ''}${APP_NEW && !walkedIds.has(dt.id) ? ' pk-b3 pk-b3--lapis' : ''}`}
                aria-label={walkedIds.has(dt.id) ? t('pack.trip.walkedAriaLabel') : undefined}
                        onClick={() => {
                          // Rovnaká vidlica ako na karte — viď komentár tam.
                          if (isUnwalkedPlan && isMine) { openWalkPlan(dt.id); return; }
                          if (mg) { mg.lock('action'); return; } // „Prejdené" v náhľade nič neruší
                          if (walkedIds.has(dt.id)) { setUnwalk(dt); return; }
                          toggleWalked(dt.id);
                        }}
                      >
                        {APP_NEW && !walkedIds.has(dt.id) ? t('pack.trip.markWalked') : APP_NEW ? <WalkedCheck size={40} /> : <>✓ {walkedIds.has(dt.id) ? t('pack.map.walked') : t('pack.map.markWalked')}</>}
                        {!walkedIds.has(dt.id) && <PointsPill value={walkPointsFor(dt)} />}
                      </button>
                    )}
                    {!APP_NEW && !walkedIds.has(dt.id) && (
                      <button
                        type="button"
                        className={`trp-bigcard-photoactbtn${favIds.has(dt.id) ? ' on' : ''}`}
                        onClick={() => toggleFav(dt.id)}
                      >★ {favIds.has(dt.id) ? t('pack.map.inTriplist') : t('pack.map.triplist')}</button>
                    )}
                  </div>
                  {APP_NEW && !walkedIds.has(dt.id) && (
                    <button type="button" className={`trp-tlbtn pk-b3 ${favIds.has(dt.id) ? 'pk-b3--gold' : 'pk-b3--paper'}`} aria-label={t(favIds.has(dt.id) ? 'pack.map.inTriplist' : 'pack.map.triplist')} aria-pressed={favIds.has(dt.id)} onClick={() => toggleFav(dt.id)}><SysIcon name="triplist" size={32} /></button>
                  )}
                  {/* náročnosť · km + popularita + hazard(červený) — dolný ľavý roh fotky.
                      Plán = žiadne meta, len „Planned" pilulka. */}
                  <div className="trp-bigcard-photometa">
                    {/* vodná plocha nikdy nemá náročnosť/km, viď komentár pri karte vyššie. */}
                    {isUnwalkedPlan
                      ? <span className="trp-plannedpill">🗓️ {t('pack.map.planned')}</span>
                      : isWaterTrail(dt) ? null
                      : <PhotoMetaPills agg={dtAgg} km={dt.km} ascentM={(dt as { ascentM?: number }).ascentM} hasRoute={hasRouteMetrics(dt)} />}
                  </div>
                  {dt.photos.length > 1 && (
                    <div className="trp-bigcard-photonav">
                      <button type="button" className="trp-bigcard-photobtn" onClick={() => cyclePhoto(dt.id, -1, dt.photos.length)} aria-label={t('pack.map.previousPhoto')}>{APP_NEW ? <ThinArrow dir="left" size={20} /> : '‹'}</button>
                      <button type="button" className="trp-bigcard-photobtn" onClick={() => cyclePhoto(dt.id, 1, dt.photos.length)} aria-label={t('pack.map.nextPhoto')}>{APP_NEW ? <ThinArrow dir="right" size={20} /> : '›'}</button>
                    </div>
                  )}
                  {dt.photos.length > 1 && (
                    <div className="trp-bigcard-dots">
                      {dt.photos.map((_, i) => <span key={i} className={`trp-bigcard-dot${idx === i ? ' on' : ''}`} />)}
                    </div>
                  )}
                </div>

                {isGhostJourney(dt, packWalked) && <GhostJourneyNote onClaim={() => openClaimJourney(dt.id)} />}

                {/* bod 4 (i15) + bod 1/2/6 (i16): 2 stĺpce ako karta — vľavo 3 riadky (loc/
                    název/autor+avatarpair), vpravo rating(packy+číslo)+difficulty+km+Crowd */}
                <div className="trp-inldet-main">
                  <div className="trp-inldet-info">
                    <div className="trp-inldet-loc">{regionLabel(dt.region, t)}</div>
                    <div className="trp-inldet-name">{tripName(dt, lang)}</div>
                    {/* ── AKO SA TAM IDE (2026-08-26) ──────────────────────────────
                        Doprava · odkiaľ · voľné miesta. Zdroj je INZERÁT (`events`), nie
                        výlet: Matej 26. 8. — „doprava sa nikde inde nezapisuje, je to len
                        organizačná pomôcka eventripu… ukladá sa len to, čo definuje samotný
                        trip". Preto sa aj zobrazuje len dovtedy, kým inzerát žije.
                        ⚠️ STOJÍ TU, NIE NA KARTE V ĽAVOM ZOZNAME. Neprejdený plán do toho
                        zoznamu zámerne nepatrí (filter vyššie: „len na mapu, do Events
                        a Triplistu"), takže riadok by tam bol mŕtvy. */}
                    {dtTravel && (
                      <div className="trp-bigcard-travel">
                        {dtTravel.mode && (
                          <span>
                            <b style={{ fontFamily: FONT_EMOJI, fontWeight: 400 }}>{TRAVEL_EMOJI[dtTravel.mode] ?? ''}</b>
                            {' '}{t(`pack.addTrip.plan.travel.${dtTravel.mode}`)}
                          </span>
                        )}
                        {dtTravel.from && <span>{dtTravel.from}</span>}
                        {dtTravel.pickup && (
                          <span className="trp-bigcard-seats">
                            {t('pack.map.planSeats' + pluralKey(dtTravel.seats ?? 1), { n: dtTravel.seats ?? 1 })}
                          </span>
                        )}
                      </div>
                    )}
                    {/* bod 6 (iterácia 16): dva avatary (majiteľ+pes) vedľa "by {author}" */}
                    {!isGhostJourney(dt, packWalked) && <div className="trp-inldet-authorrow">
                      <AuthorAvatars author={authorOf(dt)} size={22} photo={tripAuthors.get(dt.id)?.photo} />
                      <button
                        type="button"
                        className="trp-inldet-author trp-authorbtn"
                        onClick={(e) => { e.stopPropagation(); if (mg) { mg.lock('action'); return; } setCreatorTrail(dt); }}
                      >{t('pack.map.byAuthor', { author: authorOf(dt) })}{dtAgg.dogyptianCount - founderDogyptians(dt) > 0 ? ` · ${t('pack.map.plusDogyptians' + pluralKey(dtAgg.dogyptianCount - founderDogyptians(dt)), { n: dtAgg.dogyptianCount - founderDogyptians(dt) })}` : ''}</button>
                    </div>}
                  </div>
                  {/* Matej 2026-07-22: pravý stĺpec = LEN veľký rating (1 packa + X.Y). Náročnosť/
                      popularita/hazard sú na fotke (PhotoMetaPills). */}
                  {/* rating = 0 znamená ŽIADNY hlas (Matej 2026-08-03: „neprešli = žiadny rating")
                      — rovnaká pomlčka ako pri nekonanom pláne, nie „0.0". */}
                  {isUnwalkedPlan || dtAgg.rating <= 0
                    ? <span className="trp-norating" title={isUnwalkedPlan ? t('pack.map.notRatedPlanned') : t('pack.map.notRatedUnwalked')}>— —</span>
                    : <BigRating rating={dtAgg.rating} count={dtAgg.walkedCount} />}
                </div>

                {/* bod 4: tagy JEDEN riadok vedľa seba + hazard chipy (Matej 2026-07-22: hazard je
                    LEN tu, vedľa tagov — nie na fotke), POTOM text popisu pod nimi. */}
                {(dtChips.length > 0 || (!isUnwalkedPlan && dtAgg.hazardBreakdown.length > 0)) && (
                  <div className="trp-inldet-tagrow">
                    {dtChips.map((c) => <span key={c.key} className="trp-inldet-tag">{c.emoji ? `${c.emoji} ` : ''}{c.label}</span>)}
                    {!isUnwalkedPlan && <HazardTags agg={dtAgg} />}
                  </div>
                )}

                {/* #41 — KTO TENTO VÝLET VYPÍSAL. Nie autor trasy (`authorOf` je textové pole
                    datasetu), ale reálny člen, ktorý má trasu ako otvorený výlet v DB.
                    Karta je zámerne chudobná — o cudzom človeku appka vie len meno, psa,
                    fotku a poradové číslo (viď PartyMemberCard.tsx). Klik na ikonku rozbalí
                    TripProfileCard toho istého člena (majiteľ + pes, žiadna druhá karta). */}
                {!mg && (openHostsBySlug.get(dt.id) ?? []).length > 0 && (
                  <div className="trp-inldet-section">
                    <h4>{t('pack.map.openTripFromPack')}</h4>
                    {(openHostsBySlug.get(dt.id) ?? []).map((h) => {
                      const orgKey = `${h.key}:org`;
                      return (
                        <div key={h.key} className="trp-inldet-host">
                          <PartyMemberCard
                            member={h.organizer}
                            roleLabel={h.date ? t('pack.map.tripHostDate', { date: h.date }) : t('pack.map.tripHost')}
                            dm={{ tripSlug: dt.id, organizerId: h.organizerId, isMe: h.organizerId === id.session?.user?.id }}
                            onOpenProfile={() => setExpandedPartyKey((cur) => (cur === orgKey ? null : orgKey))}
                          />
                          {expandedPartyKey === orgKey && (
                            <div style={{ marginTop: 8 }}>
                              <TripProfileCard {...partyMemberToProfileCardProps(h.organizer)} />
                            </div>
                          )}
                          {h.joiners.map((j, i) => {
                            const jKey = `${h.key}:joiner:${i}`;
                            return (
                              <Fragment key={jKey}>
                                <PartyMemberCard
                                  member={j}
                                  dm={{ tripSlug: dt.id, organizerId: h.organizerId }}
                                  onOpenProfile={() => setExpandedPartyKey((cur) => (cur === jKey ? null : jKey))}
                                />
                                {expandedPartyKey === jKey && (
                                  <div style={{ marginTop: 8 }}>
                                    <TripProfileCard {...partyMemberToProfileCardProps(j)} />
                                  </div>
                                )}
                              </Fragment>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}

                {tripText(dt, 'desc', lang) && <p className="trp-inldet-desc">{tripText(dt, 'desc', lang)}</p>}

                {/* NÁHĽAD /magnet — pri 10 výletoch zdarma aj VYRAZIŤ NA MIESTO + TRASA V MAPY.COM
                    (Matej 13. 10. 2026: *„pri tripoch nevidím cta ísť na miesto a mapy cz… doplň pre
                    tých 10"*). Ten istý prvok ako v článku; ponuka až s plnou stopou (`trailPaths`). */}
                {mg && isFreeTrip(dt.id) && dt.path.length > 0 && trailPaths && (
                  <TripGoButtons trail={{ ...dt, path: fullPathOf(dt, trailPaths) }} onDrive={() => setMgGoId(dt.id)} />
                )}

                {(dt as { elev?: number[] }).elev && (
                  <div className="trp-inldet-section">
                    <h4>{t('pack.map.elevationProfile')}</h4>
                    <ElevationProfile elev={(dt as { elev?: number[] }).elev} km={parseFloat(dt.km) || 0} />
                  </div>
                )}

                <div className="trp-inldet-section">
                  {/* Matej 2026-08-03: pri nule chodcov JEDEN riadok a nech je to výzva, nie
                      konštatovanie — drží sa v zhode s PackTripArticle.tsx. */}
                  {/* 🔴 `walkerCount`/`dogyptianCount`, nie `walkedCount` (17. 9. 2026): ten je
                      odteraz počet HODNOTENÍ. Otázka „bol tu niekto" je o ľuďoch, a veta hovorí
                      o DOGYPŤANOCH (človek + pes) — presne ako článok, s ktorým má byť v zhode.
                      Dovtedy tu inline detail hlásil iné číslo než článok toho istého výletu. */}
                  {dtAgg.walkerCount === 0
                    ? <h4>{t('pack.map.beFirstToWalk')}</h4>
                    : <h4>{t('pack.map.walkedBy' + pluralKey(dtAgg.dogyptianCount), { n: dtAgg.dogyptianCount })}</h4>}
                </div>
                {/* §14 zadania (2026-07-23): komentová sekcia nahrádza staré "Message owner" /
                    "Open trip group" placeholdery — reviews (paw rating + voliteľný text) + advice.
                    §15 (2026-07-23): walked/onMarkWalked napojené na existujúci walkedIds stav —
                    "Add review" je gated na walked, submit markuje walked (markWalked, additive). */}
                {/* `authorRating`/`authorName` = to isté, čo v článku (`PackTripArticle.tsx`):
                    hodnotenie autora je `trail.stars` a počíta sa ako JEDNO hodnotenie.
                    Bez toho by tá istá sekcia hlásila na dvoch povrchoch dve rôzne čísla.
                    Magistrála je výnimka — `stars` je tam redakčná hodnota, nie hlas chodca. */}
                <Suspense fallback={null}>
                  <TripComments
                    tripId={dt.id}
                    tripName={dt.name}
                    walked={walkedIds.has(dt.id)}
                    onMarkWalked={() => markWalked(dt.id)}
                    onRequestWalk={() => { if (mg) { mg.lock('action'); return; } setWalkedPopupId(dt.id); }}
                    authorRating={dt.diff === 'Odyssey' ? 0 : (dt.stars ?? 0)}
                    authorName={authorOf(dt)}
                  />
                </Suspense>
                {/* ZMAZAŤ PLÁNOVANÝ VÝLET (2026-08-22) — jediné miesto v appke, odkiaľ 🎯 z mapy
                    zmizne. A je to zároveň jediné miesto, KDE SA TAKÝ VÝLET DÁ NÁJSŤ: neprejdený
                    plán je zo zoznamu „všetky výlety" zámerne vylúčený (viď filter vyššie), takže
                    človek sa sem dostane len klikom na jeho pin. Preto tlačidlo nesmie žiť
                    v zozname — muselo by čakať na výlet, ktorý sa v ňom nikdy neukáže.
                    ⚠️ Vlastníctvo sa NETESTUJE cez `isMine` (autor === moje krstné meno), hoci
                    to robí zvyšok tejto karty. Na plánoch to nefunguje: Matejova Oravská priehrada
                    má v `author` uložené „Guest" (plán vznikol, kým sa profil ešte nedotiahol),
                    takže by si vlastný výlet zmazať NEMOHOL. Meno je aj inak zlý kľúč — zmení sa
                    v profile a stratíš prístup ku všetkému staršiemu, a dvaja Mateji v svorke by
                    si videli do plánov navzájom.
                    Správny test: plán žije v MOJOM `localTrails` (prehliadač) a nikde inde — kto
                    ho tam má, ten ho vytvoril. Keď plány dostanú DB, nahradí to `user_id`. */}
                {isUnwalkedPlan && localTrails.some((lt) => lt.id === dt.id) && (
                  <div className="trp-inldet-section">
                    <DeleteButton
                      variant="ghost"
                      label={t('pack.map.deletePlan')}
                      hint={t('pack.map.deletePlanAsk')}
                      onConfirm={() => { void deletePlannedTrip(dt.id); }}
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })() : (
        <>
        <div className="trp-sidebar-top">
          {/* bod 2 (Matej 2026-07-22): pozdrav + filter ikonka (sliders) v pravom rohu — otvára
              sort popover (Top rated/Easiest/Hardest/Calmest), rovnaká ikonka ako mobilný filter. */}
          <div className="trp-greet-row">
            <div>
              <div className="trp-greet-hi">{t('pack.map.greetHi', { name: firstName })}</div>
              <div className="trp-greet-sub">{t('pack.map.greetSub')}</div>
            </div>
            {/* DVA OVLÁDACIE PRVKY V ROHU (Matej 2026-08-26: „vedľa filtru hore dajme ešte
                druhý filter, resp. vlajku"). Krajina bola do teraz prvým z troch rozbaľovačiek
                v rade pod kategóriami, kde si brala tretinu šírky na dva znaky — a rad tým
                ostal len na dve skutočné voľby. V rohu je z nej ikonka a v rade sa uvoľnilo
                miesto pre TAGY, ktoré prišli z horného panela. */}
            <div className="trp-greet-tools">
            <CountryFlagDropdown
              countries={availableCountries}
              value={selectedCountry}
              onPick={applyCountry}
            />
            <div className="trp-greet-filterwrap">
              <button type="button" className={`trp-greet-filter${mobileSort !== 'top' ? ' on' : ''}`} onClick={() => setSortOpen((v) => !v)} aria-label={t('pack.map.sortAndFilter')}>
                <img src={APP_NEW ? '/icons/sys/filter.webp' : ICON('sliders')} alt="" className={APP_NEW ? 'trp-sysico' : undefined} />
              </button>
              {sortOpen && (
                <div className="trp-sortpop trp-sortpop--desk">
                  {([['top', t('pack.map.sortTopRated')], ['easiest', t('pack.map.sortEasiest')], ['hardest', t('pack.map.sortHardest')], ['calmest', t('pack.map.sortCalmest')]] as const).map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      className={mobileSort === v ? 'on' : ''}
                      onClick={() => { setMobileSort((cur) => (cur === v ? 'top' : v)); setSortOpen(false); }}
                    >{l}</button>
                  ))}
                </div>
              )}
            </div>
            </div>
          </div>

          <div className={`trp-cat-pills${APP_NEW ? ' pk-p3d-sw' : ''}`}>
            <button type="button" className={`trp-catpill${activeCat === 'trips' ? ' on' : ''}${APP_NEW && activeCat === 'trips' ? ' pk-b3 pk-b3--lapis' : ''}`} onClick={() => setActiveCat('trips')}>{t('pack.map.catTrips')}</button>
            {/* design §D: Events sa aktivoval — zoznam plánovaných spoločných výletov + join.
                Matej 2026-07-26: presunuté hneď vedľa Trips (pred Places/Services placeholdery).
                🔒 ZAMKNUTÉ ZA `EVENTS_LIVE` 15. 9. 2026 — na LIVE neexistuje ani schéma podujatí
                (migrácia 20260806_events.sql tam nikdy nebežala) a frontend backend ani nevolá,
                takže založené podujatie žije len v localStorage jedného prehliadača. Doteraz to
                nevadilo, lebo mapa je na LIVE za DEV_FULL — ale launch = flip DEV_FULL, a vtedy
                by sa podujatia odomkli naraz s ňou. Odôvodnenie celé v `lib/packFlags.ts`. */}
            <button type="button" className={`trp-catpill${activeCat === 'events' ? ' on' : ''}${EVENTS_LIVE ? '' : ' soon'}${APP_NEW && activeCat === 'events' ? ' pk-b3 pk-b3--lapis' : ''}`} aria-disabled={!EVENTS_LIVE} onClick={pickEvents}>{EVENTS_LIVE ? '' : '🔒 '}{t('pack.map.catEvents')}</button>
            {eventsHint && <AinubisBubble className="trp-eventshint" role="status">{t('pack.map.eventsSoon')}</AinubisBubble>}
            {BAZAAR_ON && <button type="button" className={`trp-catpill${activeCat === 'bazaar' ? ' on' : ''}${APP_NEW && activeCat === 'bazaar' ? ' pk-b3 pk-b3--lapis' : ''}`} onClick={() => setActiveCat('bazaar')}>{t('pack.bazaar.title') === 'pack.bazaar.title' ? 'Market' : t('pack.bazaar.title')}</button>}
            {/* Sniffer = štvrtá rovina aj na PC, tá istá ako v hlavičke appky (Matej 13. 12.: *„kde je sniffer?“*). */}
            {APP_NEW && BAZAAR_ON && <button type="button" className="trp-catpill" onClick={() => navigate('/pack/sniffer')}>{t('pack.feed.sniffer.topic')}</button>}
            {/* PARŤÁCI (BUDDY krok 3, 24. 9. 2026) — vstup do roviny `/pack/sniffer` (verejné meno SNIFFER od 24. 9. večer) (lock §8.1:
                iný obsah sa prepína HORE). Dočasne v rade kategórií, kým VON nedostane horný
                pás MAPA · PARŤÁCI — tvar toho pásu čaká na Mateja nad nákresom. */}
            {/* SNIFFER odtiaľto ODIŠIEL 26. 10. 2026 (Matej: „sniffer od tialto dajme preč... už je vo feede"). */}
            {/* Matej 2026-08-06: MIESTA (Places) pill preč — PLACE ako filter kategória bola
                zrušená (pláže/lúky/parky sú TRIP cez aktivitu `explore`, viď zadanie-eventy §A).
                i18n kľúč `pack.map.catPlaces` ostáva v locale súboroch pre prípadné budúce použitie. */}
            {/* ⚠️ SLUŽBY ZANIKLI (Matej 2026-09-13: „zmazať z PC"). Bola to vypnutá pilulka
                `soon`, ktorá nerobila nič — a mobilná vetva ju zámerne nemá už od 1. 9.
                („na 390 px by zabrala tretinu šírky a nerobí nič"), takže PC bol jediné
                miesto, kde sľub visel. Ide to v jednej línii s rozhodnutím z 11. 9. o
                pilulke rangu: *„komunikovať to budeme až keď otvoríme apku, aby ľudia
                nemali pocit, že je to nedokončené."*
                Kľúč `pack.map.catServices` v locale súboroch OSTÁVA — rovnako ako
                `pack.map.catPlaces` po zrušení MIEST 6. 8. Keď služby prídu, pilulka sa
                vráti sem a mobilná dvojička do `.trp-mheader-cats`. */}
          </div>

          {/* geo/tag filtre sú trip-specifické — pri Events kategórii sa skryjú. */}
          {activeCat === 'trips' && (<>
          {/* geo kaskáda (Matejov feedback bod 4; Tagy presunuté do top baru a Activity sem
              2026-07-27, viď zadanie „kozmetická úprava filtrov"): country (malinký, flag+kód)
              → región (West/Center/East) → activity. Activity je MIMO SK-podmienky nižšie —
              musí byť v riadku vždy, aj keď je krajina iná ako SK a Region sa skryje. */}
          <div className="trp-georow">
            {/* KRAJINA TU UŽ NIE JE — vlajka sa presťahovala do rohu k filtru (2026-08-26).
                Rad drží tri VOĽBY OBSAHU: kde · čo sa tam dá robiť · aké to je. */}
            {/* F1 (Matej 2026-07-24): „Preč »all ranges« — zbytočne komplikované." → druhostupňový
                dropdown POHORÍ zrušený, filtruje sa len makro-regiónom West/Center/East. Pohorie
                ostáva viditeľné na karte tripu (trp-bigcard-loc), len sa podľa neho nefiltruje. */}
            {/* ⚠️ RAD JE PÄŤ ROZBAĽOVAČIEK NA JEDNEJ OBRAZOVKE A VŠETKY MAJÚ TEN ISTÝ PANEL
                (Matej 2026-08-26: „dropdowny treba zosúladiť — niektoré sú tmavé").
                Región a Aktivity boli do teraz natívne <select>-y: pole papyrusové, ale zoznam
                po rozkliknutí čierny, lebo ho kreslí prehliadač podľa color-scheme z index.html.
                Prepnúť ich na light by síce zoznam zosvetlilo, ale vedľa vlastných panelov
                Náročnosti a Návštevnosti by to boli aj tak dva rôzne vzhľady. */}
            {(selectedCountry === '' || selectedCountry === 'sk') && (
            <TripPickDropdown
              label={t('pack.map.region')}
              anyLabel={t('pack.map.anyRegion')}
              value={heroMacroRegion}
              onPick={(v) => setHeroMacroRegion(v as typeof heroMacroRegion)}
              options={MACRO_REGIONS.map((r) => ({ value: r, label: t(`pack.map.macroRegion.${r}`) }))}
            />
            )}
            {/* Aktivity ostávajú EMOJI (lock 2026-08-14 — „nie emoji nechaj tak!"). Mení sa
                len povrch, na ktorom stoja: vlastný panel namiesto systémového zoznamu. */}
            <TripPickDropdown
              label={t('pack.map.activities')}
              anyLabel={t('pack.map.anyActivity')}
              value={heroAct}
              onPick={(v) => setHeroAct(v as typeof heroAct)}
              options={TRIP_ACTIVITIES.map((a) => ({
                value: a.id,
                label: t(`pack.map.activityLabel.${a.id}`),
                icon: <span className="trp-pickdd-emoji" style={{ fontFamily: FONT_EMOJI }}>{ACT_EMOJI[a.id]}</span>,
              }))}
            />
            {/* TAGY PRIŠLI Z HORNÉHO PANELA (Matej 2026-08-26). Patria k tomu, čo VÝLET JE —
                teda k regiónu a aktivite — nie k tomu, ako sa mapa prehliada. Hore ostalo
                hľadanie miesta, náročnosť a návštevnosť. */}
            <TripTagsDropdown tags={heroTags} onToggle={toggleTag} onClear={() => setHeroTags(new Set())} />
          </div>
          </>)}
        </div>

        <div className="trp-cards-scroll" data-retap-top>
          <div className="trp-cards">
            {activeCat === 'trips'
              ? (narrow ? null : renderTripList(true))
              : activeCat === 'bazaar'
              ? (narrow ? null : <BazaarBrowse active={!narrow} />)
              : (<>
                  {/* EVENT zoznam (krok 5, zadanie-eventy §9 krok 5) — pridané NAD existujúci
                      „looking for pack" EventsView nižšie (iná entita, § zadania §1: EVENT nemá
                      väzbu na trip). withRef=true = registruje card-refy pre pin→scroll (desktop). */}
                  <Suspense fallback={null}>
                    <EventsPanel
                      events={visibleEvents}
                      view={eventsView}
                      onViewChange={setEventsView}
                      selectedId={selectedEventId}
                      expandedId={expandedEventId}
                      onCardClick={handleEventCardClick}
                      onAddEvent={openEventEntry}
                      withRef
                      cardRefs={eventCardRefs}
                      onChanged={() => void evStore.reload()}
                      onEdit={(it) => { setEditingEvent(it); setAddEventFlow(it.origin); }}
                      error={evStore.error}
                    />
                  </Suspense>
                  {/* 🔴 5. 10. 2026 (test po FLIPe): EVENTRIPY sú naplánované výlety = PLÁNOVANIE V SKLADE
                      (`PLANNING_LIVE`). Bez zámku sa pod EVENTS ukázal starý naplánovaný výlet hneď
                      pod hláškou „No events yet" — dva protirečivé stavy. */}
                  {/* 🔴 EVENTRIPY (looking-for-pack) LEN v „upcoming" (Matej 2026-08-06:
                      „v archive nebudu predsa tripy tie sa loguju len do tripov"). Naplánovaný
                      výlet po termíne NEIDE do archívu podujatí — vsiakne sa do tripu ako log
                      v jeho histórii. Archív patrí VÝHRADNE podujatiam. */}
                  {/* ⚠️ `events.length > 0` PRIBUDLO 13. 9. 2026 — JEDEN PRÁZDNY STAV, NIE DVA.
                      Keď boli oba zoznamy prázdne, záložka vypísala dve hlásenia nad sebou
                      s dvoma rôznymi CTA („PRIDAŤ PODUJATIE“ a „Prejdi si výlety“) — a to
                      druhé bolo navyše po anglicky, lebo kľúče `pack.community.*` ležali
                      len v `en.ts`. Odfotené.
                      Prázdny stav podujatí drží `EventsPanel` a hovorí o TEJTO záložke;
                      `EventsView` hovorí o mojich otvorených výletoch, čo je iná entita
                      (viď komentár vyššie) — keď žiadne nemám, nemá čo povedať.
                      ⚠️ Prázdna vetva v `EventsView` sa NEMAŽE ani sa nemažú jej kľúče:
                      komponent je napísaný, aby vedel stáť sám, a tu ho len nevoláme
                      nazmar. SK preklad kľúčov doplnený v tom istom behu. */}
                  {PLANNING_LIVE && eventsView === 'upcoming' && events.length > 0 && (
                    <EventsView events={events} trailsById={trailsById} onJoin={joinEvent} onToggleClosed={toggleEventClosed} onOpenProfile={(mid) => navigate('/pack/u/' + mid)} photoFor={(tr) => sizedUrl(tr.photos[0], 1080) || placeholderFor(tr.acts, tr.id)} onOpenTrip={(tid) => { setActiveCat('trips'); selectTrail(trailsById(tid) ?? HERO_TRAILS[0]); }} onBrowseTrips={() => setActiveCat('trips')} myId={id.session?.user?.id ?? null} onShareTrip={shareTripLink} onDelete={deleteListing} />
                  )}
                </>)}
          </div>
        </div>
        </>
        )}
      </aside>

      {mg && mgGoId && (() => {
        const tr = allTrails.find((x) => x.id === mgGoId);
        return tr ? <TripGoPanel trail={{ ...tr, path: fullPathOf(tr, trailPaths) }} onClose={() => setMgGoId(null)} /> : null;
      })()}

      {/* NÁHĽAD /magnet — červený blok dole v pravej časti (len PC, mobil ho má vo vrchu zoznamu). */}
      {mg && mg.kind !== 'map' && !addFlow && (
        <MagnetTripsInfo where="dock" locked={mgLockedCount} onTryAdd={mgTryAdd} />
      )}

      {/* mobile-only liquid-glass header (bod 5 i11, bod 7 i12, bod 1 i13/i15) — 2 riadky:
          (1) status = avatar + renderStatusRight() pilulky (rovnaká "ako desktop
          .trp-status-row" logika, i15 bod 1 — km/✓/★/ADD TRIP), (2) search +
          Activity/Difficulty/Crowd + FILTER (sort) icon. Replaces the floating .trp-topbar on
          ≤760px. Visible in BOTH mobile map/list views. */}
      <div className={`trp-mheader${placeSug.length > 0 || placeEmpty ? ' has-sug' : ''}${APP_NEW && mSearchOpen ? ' is-search' : ''}`} ref={mheaderRef}>
        {/* 2026-08-03 (Matej: „na mobil je toho veľa... potrebujem to vylepšiť tak aby to viac
            dýchalo"): mobilný status riadok UŽ NIE JE zdieľaný trojdielny split z desktopu.
            Desktop (.trp-topbar) ostáva 1:1 ako bol („na PC je to v skutku fajn"), mobil dostal
            vlastnú štruktúru — riadok 1 = ČISTÁ IDENTITA, nič iné:
              [avatar] PILGRIM Lvl 15            [✉ 🔔]
                       64 trips · 1550 km
            Trophy pilulka (TRIPSTATS) zanikla — číslo žije ako podriadok pod menom, takže
            ubudol celý prvok a údaj ostal viditeľný bez ťuknutia. Klik na celý blok vedie tam,
            kam viedla pilulka (/pack/map/triplist?tab=stats).
            ADD TRIP bol do 21. 9. 2026 na plávajúcom FAB nad mapou (.trp-mfab) — v hornom
            rohu bol horšie dosiahnuteľný palcom. Dnes je to kotúč + v strede lišty, teda
            ešte nižšie a na každej obrazovke rovnako. TRIPLIST bol vtedy odsunutý do LIST pohľadu, ale 28. 8. 2026
            sa VRÁTIL sem: uvoľnilo sa miesto po slove PÚTNIK a po podriadku pod ním.
            Avatar sa sem VRACIA (Matej: „Hor pri PILGRIM z lavej strane musí byť FOTO/avatar
            užívateľa") — v D4 nav reworku 2026-07-24 bol odsťahovaný do PackBottomNav; tam
            zostáva ako navigácia, tu je identita, nie duplicita ovládania. */}
        <div className="trp-mheader-status">
          {/* tá istá identita ako na PC — `renderIdentity()` vyššie */}
          {renderIdentity()}
          {/* Matej 10. 11. 2026: hlavička sa nezmestila nad zoznam, lupa ide hore k fotke ako na feede. */}
          {/* verejná mapa na PC: Štatistiky ako samostatné tlačidlo pred lupou (variant A, Matej 11. 11.) */}
          {pcPanel && (
            <button type="button" className="trp-mstatsbtn pk-b3 pk-b3--gold" aria-label={t('pack.triplist.tabTripstats')} onClick={() => navigate('/pack/map/triplist?tab=stats')}>
              <img src={sysSrc('tripstats')} alt="" />
            </button>
          )}
          {APP_NEW && BAZAAR_ON && (
            <button type="button" className="trp-planepill pk-b3 pk-b3--lapis" aria-haspopup="true" aria-expanded={planeOpen} onClick={() => setPlaneOpen((v) => !v)}>
              <img src={activeCat === 'bazaar' ? '/icons/sys/market.webp' : activeCat === 'events' ? '/icons/sys/pridaj-podujatie.webp' : '/icons/kruhy/trip.webp'} alt="" className="trp-sysico" />
              <span>{activeCat === 'bazaar' ? (t('pack.bazaar.title') === 'pack.bazaar.title' ? 'Market' : t('pack.bazaar.title')) : activeCat === 'events' ? t('pack.map.catEvents') : t('pack.map.catTrips')}</span>
              <ThinArrow dir={planeOpen ? 'up' : 'down'} size={14} />
            </button>
          )}
          {/* V Markete lupa v hlavičke NIE JE — hľadá pole „Čo zháňaš?“ hneď pod hlavičkou (Matej 13. 12. 2026 večer, len pri Markete). */}
          {APP_NEW && !BAZAAR_ON && (
            <button type="button" className={`trp-mlupa${pcPanel ? ' pk-b3 pk-b3--gold' : ''}`} aria-label={t('pack.map.searchPlace')} aria-expanded={mSearchOpen}
              onClick={() => { if (mSearchOpen) setPlaceQuery(''); setMSearchOpen((v) => !v); }}>
              <SearchMark size={24} />
            </button>
          )}

          {/* ⛔ TRIPLIST Z MOBILNEJ HLAVIČKY ODIŠIEL 3. 10. 2026 (Matej: *„tlačidlo triplist zrušme
              s hlavičky"*; 28. 8. ho tu chcel). Ťuk na fotku vľavo otvorí ŠTATISTIKY a TRIPLIST
              je vedľa ako záložka — jeden ťuk navyše, hlavička voľnejšia. PC pilulka ostáva. */}
          {/* ⚠️ Mobilná hlavička si musí pýtať šat ROVNAKO ako PC (opravené 2026-09-02).
              Do dneška tu stálo holé `renderHeaderRight()`, teda východisková hodnota
              `dark = true` — lenže tá pochádza z čias, keď bol mobilný chrome mapy tmavý.
              Odkedy je bledý aj on (28. 8.), sedel na papyrusovej hlavičke tmavý zvonček
              so sklenným rozostrením a tieňom. Vidno to na KAŽDOM otvorení mapy na telefóne.
              Farby má komponent v inline štýloch, takže CSS skinu ich neprebije — musí sa
              mu povedať pravda, presne ako na PC vetve nižšie. */}
          {renderHeaderRight(MAP_SKIN !== 'pale')}
        </div>
        <div className="trp-mheader-row2" ref={mPlaceBoxRef}>
          {(!APP_NEW || (!BAZAAR_ON && mSearchOpen) || (BAZAAR_ON && mobileView === 'list')) && <div className={`trp-mapsearch${APP_NEW ? ' pk-p3d-input' : ''}`}>
            <img src={APP_NEW ? '/icons/sys/lupa.webp' : ICON('globe')} alt="" className={APP_NEW ? 'trp-sysico' : undefined} />
            {/* Pole hladania bolo UPLNE NEME: bez placeholdera aj bez aria-label, takze
                v hlavicke stala prazdna pilulka s ikonkou zemegule a clovek nemal ako
                vediet, ze sa v nej hlada miesto. CSS pre ::placeholder pritom existuje
                na troch miestach - text jediny chybal. */}
            {tripSearchOn ? (
              <input
                value={tripQuery}
                onChange={(e) => setTripQuery(e.target.value)}
                placeholder={t('pack.map.searchTrip') === 'pack.map.searchTrip' ? 'Search trips' : t('pack.map.searchTrip')}
                aria-label={t('pack.map.searchTrip') === 'pack.map.searchTrip' ? 'Search trips' : t('pack.map.searchTrip')}
              />
            ) : (
              <input
                value={placeQuery}
                onChange={(e) => setPlaceQuery(e.target.value)}
                placeholder={t('pack.map.searchPlace')}
                aria-label={t('pack.map.searchPlace')}
                autoFocus={APP_NEW}
              />
            )}
          </div>}
          {!(APP_NEW && BAZAAR_ON && mobileView === 'map') && !tripSearchOn && renderPlaceSug()}
          {/* Matej 2026-07-27: jedna „Filters · N" pilulka namiesto troch selectov — všetky
              filtre (včetane country/region/tagov, ktoré na mobile chýbali ÚPLNE) žijú v sheete. */}
          <div className="trp-mfilterwrap">
            <button
              type="button"
              className={`trp-mfilterbtn${activeFilterCount > 0 ? ' on' : ''}${APP_NEW ? ' pk-b3 pk-b3--gold' : ''}`}
              onClick={() => setFilterSheetOpen(true)}
              aria-label={t('pack.map.filters')}
              aria-expanded={filterSheetOpen}
            >
              <img src={APP_NEW ? '/icons/sys/filter.webp' : ICON('sliders')} alt="" className={APP_NEW ? 'trp-sysico' : undefined} />
              {APP_NEW
                ? activeFilterCount > 0 && <b className="trp-mfcount">{activeFilterCount}</b>
                : <span>{activeFilterCount > 0 ? t('pack.map.filtersCount', { n: activeFilterCount }) : t('pack.map.filters')}</span>}
            </button>
          </div>
        </div>
        {/* ── KATEGÓRIA: VÝLETY / PODUJATIA (2026-09-01) ──────────────────────────────
            `setActiveCat('events')` malo do dnes JEDINÉ volanie — pilulku `.trp-catpill`
            v `.trp-sidebar`, a ten je pod PALE_PC_MIN `display:none`. Na telefóne sa teda
            ku kategórii PODUJATIA nedalo dostať vôbec: ani k zoznamu (EventsPanel
            + EventsView v `.trp-mlist`), ani k PINOM NA MAPE (kreslia sa len pri
            `activeCat === 'events'`). Nebola to regresia — bolo to tak, odkedy mobilná
            vetva vznikla; bledý šat to len zviditeľnil.
            PREČO POD HLAVIČKOU a nie v zozname: kategória neprepína len zoznam, prepína aj
            MAPU, takže v MAPOVOM pohľade by sa k podujatiam nedalo dostať nikdy — tá istá
            diera, len menšia. Hlavička je jediné miesto viditeľné v OBOCH pohľadoch a je to
            tá istá poloha ako na PC, kde pilulky stoja hore v paneli. Jeden model, dva tvary.
            PREČO NIE vedľa LIST/MAP: tá dvojica hovorí *ako sa pozerám*, nie *na čo sa
            pozerám*, a je centrovaná ako celok — tretí prvok jej rozbije os.
            SERVICES tu zámerne NIE JE: na PC je to vypnutá pilulka `soon`, na 390 px by
            zabrala tretinu šírky a nerobí nič. */}
        <div className={`trp-mheader-cats${APP_NEW ? ' pk-p3d-sw' : ''}`} role="tablist">
          <button type="button" role="tab" aria-selected={activeCat === 'trips'} className={(activeCat === 'trips' ? 'on' : '') + (APP_NEW && activeCat === 'trips' ? ' pk-b3 pk-b3--lapis' : '')} onClick={() => setActiveCat('trips')}>{APP_NEW && <img src="/icons/kruhy/trip.webp" alt="" className="trp-sysico" />}{t('pack.map.catTrips')}</button>
          {eventsHint && <AinubisBubble className="trp-eventshint" role="status">{t('pack.map.eventsSoon')}</AinubisBubble>}
          <button type="button" role="tab" aria-selected={activeCat === 'events'} aria-disabled={!EVENTS_LIVE} className={(activeCat === 'events' ? 'on' : EVENTS_LIVE ? '' : 'is-locked') + (APP_NEW && activeCat === 'events' ? ' pk-b3 pk-b3--lapis' : '')} onClick={pickEvents}>{APP_NEW && <img src="/icons/sys/pridaj-podujatie.webp" alt="" className="trp-sysico" />}{EVENTS_LIVE ? '' : '🔒 '}{t('pack.map.catEvents')}</button>
          {BAZAAR_ON && <button type="button" role="tab" aria-selected={activeCat === 'bazaar'} className={(activeCat === 'bazaar' ? 'on' : '') + (APP_NEW && activeCat === 'bazaar' ? ' pk-b3 pk-b3--lapis' : '')} onClick={() => setActiveCat('bazaar')}>{APP_NEW && <img src="/icons/sys/market.webp" alt="" className="trp-sysico" />}{t('pack.bazaar.title') === 'pack.bazaar.title' ? 'Market' : t('pack.bazaar.title')}</button>}
          {/* Sniffer = štvrtá rovina (Matej 13. 12.). Rajón na mape ešte nie je postavený, preto zatiaľ otvorí /pack/sniffer (lock §8.1). */}
          {APP_NEW && BAZAAR_ON && <button type="button" role="tab" aria-selected={false} onClick={() => navigate('/pack/sniffer')}><img src="/icons/sys/pridaj-sniffer.webp" alt="" className="trp-sysico" />{t('pack.feed.sniffer.topic')}</button>}
        </div>
      </div>

      {/* ── MOBILNÝ FILTER SHEET (Matej 2026-07-27: „na mobile nevidím country, tagy, ani
          region... kde to je?") — country/region/Activity žili len v .trp-sidebar a Tags len
          v .trp-topbar, oboje display:none pod 1024px, takže na mobile neexistovali. Tu sú
          všetky filtre pohromade + sort. Stav je zdieľaný s desktopom (rovnaké setre), takže
          filter nastavený na mobile platí aj po rozšírení okna. ── */}
      {filterSheetOpen && (
        <>
          <div className="trp-msheet-back" onClick={() => setFilterSheetOpen(false)} aria-hidden />
          <div className="trp-msheet" role="dialog" aria-label={t('pack.map.filters')} style={filterSwipe.sheetStyle}>
            {/* POPUP bez šípky späť (26. 10. 2026) — von stiahnutím, ťukom vedľa (.trp-msheet-back). */}
            <div className="trp-msheet-top" {...filterSwipe.handle}>
              <div className="trp-msheet-grab pk-grab" aria-hidden />
              <div className="trp-msheet-head">
                <span className="trp-msheet-title">{t('pack.map.filters')}</span>
              </div>
            </div>

            {BAZAAR_ON && activeCat === 'bazaar' ? <BazaarFilterSheet onDone={() => setFilterSheetOpen(false)} /> : (<>
            <div className="trp-msheet-body">
              {/* 🔴 ŽIADNE NATÍVNE <select> V TOMTO PANELI (Matej 2026-08-28: „zmeň všetky dropdowny
                  aby boli také isté bledé… systémové bledé nie tmavé ako je teraz").
                  Natívny select otvára SYSTÉMOVÝ zoznam — na telefóne v tmavom režime čierny —
                  a CSS ho neovplyvní ani o pixel. Bledý sa dá dostať jedine tak, že zoznam
                  kreslíme my; preto všetkých päť filtrov prešlo na TripPickDropdown, ten istý
                  komponent, aký nesie náročnosť. */}
              <div className="trp-msheet-pair">
                <div className="trp-msheet-field trp-msheet-field--pick">
                  <span className="trp-msheet-label">{t('pack.map.country')}</span>
                  <TripPickDropdown
                    label={t('pack.map.country')}
                    anyLabel={t('pack.map.all')}
                    placeholder={t('pack.map.all')}
                    anyIcon={<span aria-hidden>🌍</span>}
                    value={selectedCountry}
                    onPick={applyCountry}
                    options={availableCountries.map((c) => ({
                      value: c,
                      label: c.toUpperCase(),
                      icon: <span aria-hidden>{flagEmoji(c)}</span>,
                    }))}
                  />
                </div>
                {/* Región (West/Center/East) je SK-špecifický — rovnaká podmienka ako v paneli. */}
                {(selectedCountry === '' || selectedCountry === 'sk') && (
                  <div className="trp-msheet-field trp-msheet-field--pick">
                    <span className="trp-msheet-label">{t('pack.map.region')}</span>
                    <TripPickDropdown
                      label={t('pack.map.region')}
                      anyLabel={t('pack.map.allRegions')}
                      placeholder={t('pack.map.allRegions')}
                      value={heroMacroRegion}
                      onPick={(v) => setHeroMacroRegion(v as typeof heroMacroRegion)}
                      options={MACRO_REGIONS.map((r) => ({ value: r, label: t(`pack.map.macroRegion.${r}`) }))}
                    />
                  </div>
                )}
              </div>

              {/* AKTIVITA + POVRCH v jednom riadku (Matej 2026-08-28) — povrch bol dovtedy tri
                  chipy dole v mriežke značiek. Filtruje sa naďalej cez heroTags, mení sa len
                  ovládač; preto rozbaľovačka nepíše do nového stavu, ale prepína tie isté tagy. */}
              <div className="trp-msheet-pair">
                <div className="trp-msheet-field trp-msheet-field--pick">
                  <span className="trp-msheet-label">{t('pack.map.activity')}</span>
                  <TripPickDropdown
                    label={t('pack.map.activity')}
                    anyLabel={t('pack.map.activities')}
                    placeholder={t('pack.map.activities')}
                    value={heroAct}
                    onPick={(v) => setHeroAct(v as typeof heroAct)}
                    options={TRIP_ACTIVITIES.map((a) => ({
                      value: a.id,
                      label: t(`pack.map.activityLabel.${a.id}`),
                      icon: <span aria-hidden>{ACT_EMOJI[a.id]}</span>,
                    }))}
                  />
                </div>
                <div className="trp-msheet-field trp-msheet-field--pick">
                  <span className="trp-msheet-label">{t('pack.map.surface')}</span>
                  <TripPickDropdown
                    label={t('pack.map.surface')}
                    anyLabel={t('pack.map.anySurface')}
                    placeholder={t('pack.map.anySurface')}
                    value={SURFACE_TAGS.find((tg) => heroTags.has(tg)) ?? ''}
                    onPick={(v) => setHeroTags((prev) => {
                      // Rozbaľovačka je JEDNOVÝBEROVÁ, chipy boli viacvýberové — pri prepnutí
                      // preto najprv odídu všetky povrchy a až potom pribudne zvolený. Bez toho
                      // by v heroTags po pár prepnutiach ležali dva povrchy naraz a filter by
                      // nevrátil nič.
                      const next = new Set([...prev].filter((tg) => !IS_SURFACE.has(tg)));
                      if (v) next.add(v);
                      return next;
                    })}
                    options={SURFACE_TAGS.map((tg) => ({
                      value: tg,
                      label: t(TAG_I18N[tg]),
                      icon: TAG_EMOJI[tg] ? <span aria-hidden>{TAG_EMOJI[tg]}</span> : undefined,
                    }))}
                  />
                </div>
              </div>

              <div className="trp-msheet-pair">
                <div className="trp-msheet-field trp-msheet-field--pick">
                  <span className="trp-msheet-label">{t('pack.map.difficulty')}</span>
                  {/* 🔴 NÁROČNOSŤ NESIE NAŠU ZNAČKU, NIE EMOJI (Matej 2026-08-28: „máme svoje
                      vlastné ikonky nie emoji"). Kruh · štvorec · trojuholník = DiffMark
                      z tripShared.tsx, tá istá značka ako na karte, na mape aj v článku.
                      ⚠️ Natívny <select> ju uniesť NEVIE (<option> smie niesť len text) — preto
                      tu stojí TripPickDropdown, tá istá vlastná rozbaľovačka, akú z toho istého
                      dôvodu dostala náročnosť na PC 26. 8. Dva pokusy o emoji náhradu (🟡🔴🏕️,
                      potom 🟨🔺△) boli obchádzka toho istého obmedzenia a obe Matej zamietol. */}
                  <TripPickDropdown
                    label={t('pack.map.difficulty')}
                    anyLabel={t('pack.map.any')}
                    placeholder={t('pack.map.any')}
                    value={heroDiff}
                    onPick={(v) => setHeroDiff(v as typeof heroDiff)}
                    options={DIFF_KEYS.map((d) => ({
                      value: d,
                      label: t(`pack.map.diff.${d}`),
                      icon: <DiffMark diff={d} />,
                    }))}
                  />
                </div>
                <div className="trp-msheet-field trp-msheet-field--pick">
                  {/* D2 (LOCKED 2026-07-24): Crowd = Empty · Calm · Busy */}
                  {/* Emoji z CROWD_EMOJI (packCommunity.ts) — ten istý zdroj, aký kŕmi pilulku
                      na fotke aj formulár zápisu. */}
                  <span className="trp-msheet-label">{t('pack.map.crowd')}</span>
                  <TripPickDropdown
                    label={t('pack.map.crowd')}
                    anyLabel={t('pack.map.any')}
                    placeholder={t('pack.map.any')}
                    value={heroCrowd}
                    onPick={(v) => setHeroCrowd(v as typeof heroCrowd)}
                    options={CROWD_DATA_KEYS.map((sk) => ({
                      value: sk,
                      label: t(`pack.map.crowdLabel.${sk}`),
                      icon: <span aria-hidden><CrowdMark crowd={CROWD_KEY_TO_CROWD[sk]} fallback={CROWD_EMOJI[CROWD_KEY_TO_CROWD[sk]]} /></span>,
                    }))}
                  />
                </div>
              </div>

              <div className="trp-msheet-field">
                <span className="trp-msheet-label">{t('pack.map.tags')}</span>
                <div className="trp-msheet-chips">
                  {/* Povrch tu už nie je — presťahoval sa do rozbaľovačky vedľa aktivity. */}
                  {TAG_VOCAB.filter((tag) => !IS_SURFACE.has(tag)).map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className={`trp-msheet-chip${heroTags.has(tag) ? ' on' : ''}${APP_NEW ? (heroTags.has(tag) ? ' pk-b3 pk-b3--lapis' : ' pk-b3 pk-b3--paper') : ''}`}
                      aria-pressed={heroTags.has(tag)}
                      onClick={() => toggleTag(tag)}
                    >{TAG_EMOJI[tag] ? `${TAG_EMOJI[tag]} ` : ''}{TAG_I18N[tag] ? t(TAG_I18N[tag]) : tag}</button>
                  ))}
                </div>
              </div>

              <div className="trp-msheet-field">
                <span className="trp-msheet-label">{t('pack.map.sort')}</span>
                <div className="trp-msheet-chips">
                  {([['top', t('pack.map.sortTopRated')], ['easiest', t('pack.map.sortEasiest')], ['hardest', t('pack.map.sortHardest')], ['calmest', t('pack.map.sortCalmest')]] as const).map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      className={`trp-msheet-chip${mobileSort === v ? ' on' : ''}${APP_NEW ? (mobileSort === v ? ' pk-b3 pk-b3--lapis' : ' pk-b3 pk-b3--paper') : ''}`}
                      aria-pressed={mobileSort === v}
                      onClick={() => setMobileSort((cur) => (cur === v ? 'top' : v))}
                    >{l}</button>
                  ))}
                </div>
              </div>
            </div>

            <div className="trp-msheet-foot">
              <button type="button" className={`trp-msheet-clear${APP_NEW ? ' pk-b3 pk-b3--paper' : ''}`} disabled={activeFilterCount === 0} onClick={clearAllFilters}>{t('pack.map.clear')}</button>
              <button type="button" className={`trp-msheet-show${APP_NEW ? ' pk-b3 pk-b3--lapis' : ''}`} onClick={() => setFilterSheetOpen(false)}>
                {t('pack.map.show', { n: sortedVisibleHeroTrails.length })}
              </button>
            </div>
            </>)}
          </div>
        </>
      )}

      {/* ── NAD SPODNÝM NAVOM STOJÍ JEDNA PILULKA: PREPÍNAČ POHĽADU (21. 9. 2026) ──────
          Ikonka ukazuje CIEĽ prepnutia, rovnako ako text (v mape ponúka „Zoznam", v zozname
          „Mapa") — nie aktuálny stav.

          🔴 FIALOVÉ PRIDAŤ (.trp-mfab) TU ZANIKLO. Otváralo TEN ISTÝ panel ako kotúč `+`
             v lište a stálo od neho o centimeter vedľa — lock `architektura-pack.md` §1.1.1:
             „jeden pridávací panel, viac vchodov, nikdy druhý panel". Vchod sa nestratil,
             presťahoval sa do stredu lišty, kde je rovnaký na každej obrazovke.
          ⚠️ ZOZNAM TÝM VYPADOL Z OSI, keby sa nič neprerátalo: dvojica bola centrovaná
             ako CELOK a jej šírku držal nav (--pack-nav-half × 2 × 1,1). Sama pilulka si
             tú šírku vziať nesmie — roztiahla by sa na celú lištu a čítala by sa ako CTA.
             Preto v CSS padla šírka radu aj `flex:1 1 0` a vrátil sa polomer 999
             (lock §1.3.1: prepínač pohľadu je pilulka BEZ dosvitu, nie tvar .btn-gold).
          ⚠️ Rad ostáva aj v LIST pohľade — nesie `--trp-mactions-h`, z ktorej si atribúcia
             OSM počíta, kam sa nesmie postaviť. */}
      <div className="trp-mactions" ref={mactionsRef}>
        <button
          type="button"
          className={`trp-mtoggle${APP_NEW ? ' pk-b3 pk-b3--lapis' : ''}`}
          onClick={() => setMobileView((v) => (v === 'map' ? 'list' : 'map'))}
        >
          <img src={APP_NEW ? (mobileView === 'map' ? '/icons/sys/zoznam.webp' : '/icons/sys/mapa.webp') : ICON(mobileView === 'map' ? 'menu' : 'map')} alt="" className={APP_NEW ? 'trp-sysico' : undefined} />
          {mobileView === 'map' ? t('pack.map.list') : t('pack.map.mapLabel')}
        </button>
      </div>

      {/* full-page card list (mobile 'list' view — replaces the map, not an overlay) */}
      <div className="trp-mlist" data-retap-top ref={mlistRef} onScroll={(e) => { if (mobileView === 'list') { mlistScrollTop = e.currentTarget.scrollTop; hideToggle(); } }}>
        <div className="trp-cards">
          {activeCat === 'trips'
            ? (narrow && (mobileView === 'list' || pcPanel) ? renderTripList(false) : null)
            : activeCat === 'bazaar'
            ? (narrow ? <BazaarBrowse active={narrow} /> : null)
            : (<>
                {/* mobile — rovnaký zoznam, bez card-refov (withRef=false, žiadny hover-scroll na touch). */}
                <Suspense fallback={null}>
                  <EventsPanel
                    events={visibleEvents}
                    view={eventsView}
                    onViewChange={setEventsView}
                    selectedId={selectedEventId}
                    expandedId={expandedEventId}
                    onCardClick={handleEventCardClick}
                    onAddEvent={openEventEntry}
                    onChanged={() => void evStore.reload()}
                    onEdit={(it) => { setEditingEvent(it); setAddEventFlow(it.origin); }}
                    error={evStore.error}
                  />
                </Suspense>
                {/* 🔴 to isté gatovanie ako na desktope (~2882): eventripy do archívu NEPATRIA. */}
                {/* to isté ako na desktope: jeden prázdny stav, nie dva (13. 9. 2026) */}
                {PLANNING_LIVE && eventsView === 'upcoming' && events.length > 0 && (
                  <EventsView events={events} trailsById={trailsById} onJoin={joinEvent} onToggleClosed={toggleEventClosed} onOpenProfile={(mid) => navigate('/pack/u/' + mid)} photoFor={(tr) => sizedUrl(tr.photos[0], 1080) || placeholderFor(tr.acts, tr.id)} onOpenTrip={(tid) => navigate(tripPathById(tid, allTrails))} onBrowseTrips={() => setActiveCat('trips')} myId={id.session?.user?.id ?? null} onShareTrip={shareTripLink} onDelete={deleteListing} />
                )}
              </>)}
        </div>
      </div>

      {/* ── FORMULÁR PRIDÁVANIA — JEDEN HOSTITEĽ, JEDNA KÓPIA ───────────────────────────
          Do 23. 8. tu stála DRUHÁ kópia toho istého formulára a prvá bola v `.trp-sidebar`;
          o tom, ktorá je vidno, rozhodovalo CSS. S krokovým sprievodcom by z toho boli dvaja
          sprievodcovia s vlastným číslom kroku, preto kópia zanikla. Tvar mení CSS:
          na PC plávajúci panel vedľa mapy, na mobile celá obrazovka.

          `is-hidden` = kroky 1–2 (obrazovkou je MAPA) alebo práve prebiehajúce zapichovanie
          značky. Je to `display:none`, NIE unmount — formulár by inak stratil celý svoj
          interný stav vrátane nakreslenej trasy.

          ⚠️ ROVNAKO NA VŠETKÝCH ŠÍRKACH (Matej 2026-08-24: „prvé dva kroky by mali byť takisto
          na strede, dolný panel a až od 3. kroku ten ľavý panel… logika = kreslenie, všetko
          ostatné zmizne"). Do 24. 8. tu stálo `isNarrow &&`, takže PC kreslil do mapy s
          formulárom po boku a mobil bez neho — dva rôzne toky pre tú istú úlohu. O tvare
          rozhoduje odteraz KROK, nie šírka okna. */}
      {(!!addFlow || !!addEventFlow) && (
        <div className={`trp-addhost${addMapPhase !== 'off' || notePlaceReady ? ' is-hidden' : ''}`}>
          {addFlow ? (
            <Suspense fallback={null}>
              <AddTripLog
                finishTrail={finishTrailId ? (localTrails.find((tr) => tr.id === finishTrailId) ?? null) : null}
                fromPlan={finishFromPlan}
                reroute={finishReroute}
                presetJourneyId={claimJourneyId ?? undefined}
                allTrails={allTrails}
                authorName={firstName}
                myDogs={myDogsForAdd}
                onHasRoute={setAddHasRoute}
                /* Meranie (v1-posthog): `pack_trip_add_done` sa vystrelí len keď zápis naozaj
                   prešiel. `submitAddTripDraft` má šesť návratových bodov a dva z nich sú
                   odmietnutie — merať vnútri by znamenalo rátať aj neúspechy ako zapísané
                   výlety. `finish` odlíši dopísaný koncept od úplne nového výletu. */
                onSubmit={(d) => {
                  const ok = submitAddTripDraft(d);
                  if (ok) trackPack('pack_trip_add_done', { finish: Boolean((d as AddTripDraft & { finishTripId?: string }).finishTripId) });
                  return ok;
                }}
                onClose={closeAdd}
                /* Šípka na výbere aktivity vracia do popupu „čo pridávam" — je to krok späť,
                   nie východ (viď `onBackToEntry` v AddTripLog). Pri dopĺňaní konceptu a pri
                   prejdenom pláne sa sprievodca otvára BEZ popupu, takže tam sa vracať nemá
                   kam a šípka ostáva východom. */
                onBackToEntry={finishTrailId ? undefined : () => { closeAdd(); setAddEntryOpen('kind'); }}
                placeholderFor={placeholderFor}
                mapRef={leafletMapRef}
                seedPoint={seedPoint}
                onMapPhase={setAddMapPhase}
                onPlaceNote={(g, k) => { setNotePlacing(g); setPlacingKind(k ?? null); }}
                // MAZANIE Z CHIPU V ZHRNUTÍ KROKU 2 (Matej 2026-08-24). Ide to cez tú istú
                // cestu ako mazanie z mapy — jedna značka, jeden spôsob, ako zmizne.
                onRemoveNote={(id) => {
                  void mapNotes.remove(id);
                  setTripNotes((prev) => prev.filter((n) => n.id !== id));
                }}
                placedNotes={tripNotes}
                existingNotes={existingTripNotes}
                /* Kým človek ukazuje miesto ALEBO vypĺňa kartičku značky, panel kroku 2 ustúpi —
                   inak stoja dva panely na sebe a spodný hovorí o niečom inom než vrchný. */
                notePlacing={notePlaceReady || !!noteDraft}
              />
            </Suspense>
          ) : addEventFlow ? (
            <Suspense fallback={null}>
              <AddEvent
                key={editingEvent?.id ?? addEventFlow}
                origin={addEventFlow}
                authorName={firstName}
                initial={editingEvent ?? undefined}
                onSubmit={submitAddEventDraft}
                onClose={closeAddEvent}
                onShowExisting={(eid) => { closeAddEvent(); openEventCard(eid); }}
                mapRef={leafletMapRef}
              />
            </Suspense>
          ) : null}
        </div>
      )}

      {/* mapa — full-bleed, panel je nad ňou (position:absolute) */}
      <div className="trp-mapregion">
          <div className="trp-mapfull">
            <MapContainer center={CENTER} zoom={9} zoomControl={false} attributionControl={false} wheelPxPerZoomLevel={IS_APP ? 60 : 120} style={{ width: '100%', height: '100%' }}>
              {/* PODKLAD — DOGYPT vrstva používa TIE ISTÉ outdoor dlaždice ako spodnú (neupravenú)
                  vrstvu, presne ako v prototype (`setLayer`: „aerial"→aerial, inak vždy outdoor).
                  Invert sa nesie na DRUHEJ kópii (<DogyptBaseLayer/> nižšie), táto zostáva čistá. */}
              <TileLayer
                key={tileStyle}
                url={mapyTiles(tileStyle)}
                {...(tileStyle === 'aerial' ? { maxNativeZoom: AERIAL_MAX_NATIVE_ZOOM } : {})}
                eventHandlers={{ tileerror: () => trackTileError(tileStyle, 'base') }}
              />
              {/* Overlay „Popisky a hranice" — Mapy.com mapset names-overlay, transparentná
                  vrstva NAD podkladom (default vypnutý — bod 1 zadania, viď MAP_LAYERS).
                  `!isCleanMode` (2026-08-04): v DOGYPT podklade je to presne to písmo/legenda,
                  ktoré tam nemá byť — zapnutý stav sa NEMAŽE (overlayOn sa nemení), len sa
                  ignoruje pri kreslení, nech sa po návrate na Outdoor/Satelit vráti sám. */}
              {!isCleanMode && overlayOn.names && (
                <TileLayer
                  url={mapyTiles('names-overlay')}
                  eventHandlers={{ tileerror: () => trackTileError('names-overlay', 'overlay') }}
                />
              )}
              {!isCleanMode && !mapFar && overlayOn.vipers && <ViperAreasLayer lang={lang} />}
              {isCleanMode && <DogyptBaseLayer url={mapyTiles(tileStyle)} style={tileStyle} />}
              {/* Hmla — vnútri <MapContainer> (potrebuje useMap()), pod trasami/markermi (viď
                  poradie nižšie), nechytá klik (viď FogLayer.tsx). Panel dovolí prepnúť na DOGYPT
                  len keď fog.trails.length>0 (viď MAP_LAYERS `disabledReason`), takže tu netreba
                  duplicitne kontrolovať prázdny stav — keď je vrstva aktívna, dáta už sú. */}
              {isCleanMode && <FogLayer trails={fog.trails} />}
              {/* bod 1 (Matej 2026-07-22): SK je vybraná krajina → zvýraznená čierno-zlatým
                  obrysom. Dvojvrstvový casing (čierny podklad + zlatá čiara) + whisper zlatého
                  fillu. interactive=false — nesmie chytať klik (trip pod ním musí ísť vybrať). */}
              {/* ÚZEMIE DOGYPTU (Matej 2026-07-24): každá krajina čo má aspoň 1 trasu dostane
                  rovnaký čierno-zlatý obrys ako SK — všetky naraz, mapa ukazuje rastúce územie.
                  Kreslí sa PRED trasami, takže červené journey línie po hranici ležia NAD ňou.
                  Dvojvrstvový casing (hrubý čierny podklad + tenká zlatá brand stopa) per prstenec
                  (kvôli enklávam/ostrovom). interactive=false — klik musí prejsť na trip pod ňou.
                  Krajina s trasou ale bez polygónu tu → dogeneruj cez scripts/gen_borders.py.
                  Cross-border legibility (Matej 2026-07-27, druhé kolo) → viď TerritoryBorders
                  vyššie (real-metrová priehľadná zóna namiesto dashArray, ktorý „nesadol"). */}
              <TerritoryBorders countries={BORDER_COUNTRIES} />
              {/* mierka nesie čísla ("5 km") — v DOGYPT čistom vizuáli patrí medzi vysvetlivky. */}
              {!isCleanMode && <ScaleControl position="bottomleft" imperial={false} />}
              <FlyTo target={mapTarget} />
              <FitBounds path={heroBounds} offset={!!inlineDetailId} dock={addMapPhase !== 'off'} hold={addHasRoute} view={restoreView} />
              {/* ľavý zoznam podľa výrezu mapy (Matej 2026-07-27) — hlási bounds na moveend/zoomend */}
              <ViewportWatcher onChange={handleViewport} />
              <SaberScaleWatcher onChange={setSaberScale} />
              <MapRefBridge onReady={(map) => {
                leafletMapRef.current = map;
                setMapInstance(map);
                if (pendingFlyRef.current) { map.flyTo(pendingFlyRef.current, 11, { duration: 1.2 }); pendingFlyRef.current = null; }
              }} />
              {/* krok 9 (zadanie §2 kontraktu GeometryPicker): ADD flow nemá vlastný lapač klikov —
                  GeometryPicker si berie map.on('click') sám cez mapRef a kreslí si vlastné vrstvy
                  imperatívne (kotvy, snapnutá stopa, duchovia), nezávisle od tejto <MapContainer>
                  React stromu. (Nepoužívaný `DrawClickCatcher` zmazaný 26. 9. 2026.) */}
              {/* guard: pár done tripov v nahadzovači ešte nemá nakreslenú trasu (path=[]) —
                  bez guardu Leaflet spadne na undefined position (Marker/Polyline). Bod 3 (iterácia
                  12): default trasa ČIERNA, weight 3. Bod 1 (iterácia 17): hover/inline-selected
                  = AllTrails-style dvojvrstvový casing (čierny okraj + zlaté jadro), nie len
                  hrubšia zlatá čiara — dve <Polyline> na tých istých pozíciách (casing prvá =
                  pod, jadro druhá = nad). Nevybrané trasy ostávajú tenké čierne, bez casingu. */}
              {/* DOGYPT čistý vizuál (2026-08-04, Matej: „nie všetky magistrály v svetelnom meči,
                  iba SNP a poloniny — ostatné až keď prejdú Dogypťania") — v `isCleanMode` sa
                  kreslí LEN to, čo je aj v hmle (`walkedTrailIds`), platí pre magistrály aj bežné
                  trasy rovnako. Mimo DOGYPT (Outdoor/Satelit) je to nedotknuté — vidno všetko. */}
              <TrailsLayer
                trails={allTrails}
                isCleanMode={isCleanMode}
                walkedTrailIds={walkedTrailIds}
                onlyIdsKey={noteZoom > 0 && noteZoom < MAP_LAYERS_ZOOM ? visibleTrailIdsKey : null}
                hoverId={hoverId}
                lineHoverId={lineHoverId}
                inlineDetailId={inlineDetailId}
                mapDrawing={mapDrawing}
                saberScale={saberScale}
                packWalked={packWalked}
                trailPaths={trailPaths}
                setHoverId={setHoverId}
                setLineHoverId={setLineHoverId}
                selectRef={selectTrailRef}
              />
              {/* trip pily (start/stred trasy) + vodné plochy (ťažisko) — jedna vrstva, zoomovo
                  vrstvená + pixelovo zhlukovaná (zadanie 2.3/2.4, <TripMarkers> vyššie pri mape).
                  Bez súradnice (0 bodov, napr. Buková priehrada) sa vodná plocha nezobrazí — čaká
                  na nahadzovač 📍 bod-miesto (mapPoints guard, viď komentár pri jeho definícii). */}
              {/* SPACIE MIESTA (Matej 2026-08-27) — útulne, kempy, bivaky, chaty z OSM.
                  Lock z 21. 8. („emoji POI len v blogu") sa tým ZÚŽIL, nezrušil: pod
                  priblížením 15 tu naďalej nie je ani jeden OSM bod a mapa krajiny ostáva
                  príbehom o trasách. Nad ním odpovedá na otázku „čo je tu v okolí", ktorú
                  hľadanie podľa mena zodpovedať nevie — a kvôli ktorej Matej dosiaľ kopíroval
                  súradnice z mapy.cz.
                  Pramene a lavičky tu ZATIAĽ NIE SÚ — je ich 12 000 a 35 000, čo je iná liga
                  než 738 spacích miest; idú do tých istých dlaždíc, keď na ne príde rad.
                  Atribúcia (`<MapAttribution poi />` nižšie) je podmienka licencie ODbL. */}
              {!isCleanMode && overlayOn.sleep && <PoiLayer tiles minZoom={SLEEP_MIN_ZOOM} drawing={mapDrawing} />}
              {/* VETERINÁRI (17. 11. 2026) — vlastný súbor a pohotovosti zo SOS, nie dlaždice OSM; počas
                  kreslenia trasy mlčia, aby ťuk na ambulanciu nezobral kotvu trasy. Len appka (samolepky). */}
              {!isCleanMode && !mapDrawing && !mapNoLayers && overlayOn.vets && <VetLayer />}
              {/* trip markery (pilulky s km, bodky-piktogramy, zhlukové bubliny s počtom) —
                  DOGYPT čistý vizuál (2026-08-04, Matej: „iba hmla a svetelné meče... žiadne
                  písmo ani vysvetlivky") ich celé skrýva, nesú číslo/piktogram na každom bode. */}
              {/* NÁZVY EXISTUJÚCICH TRÁS — len počas kreslenia, a v DOGYPT vrstve tiež
                  (Matej 2026-08-25: „DOGYPT vrstvu neriešme v súvislosti s tvorbou, je to len
                  funny pohľad kde bol pes"). Čistý vizuál skrýva písmo na PREZERANIE mapy;
                  pri kreslení je otázka „čo tu už je" dôležitejšia než jeho čistota. */}
              {/* ⚠️ Tu ZÁMERNE surové `mapPoints`, nie filtrované: počas kreslenia je otázka
                  „čo tu už JE" dôležitejšia než filter — kto má zapnuté HORY, nesmie
                  nakresliť duplikát trasy, ktorú mu filter práve skryl. */}
              {mapDrawing && <DrawTrailNames points={mapPoints} onPick={setDrawPeek} />}
              {/* PODUJATIA PREPÍNAJÚ AJ MAPU (26. 9. 2026, audit /pack/map A2): značky výletov
                  sa pri kategórii PODUJATIA nekreslia — inak ostala mapa na chlp rovnaká ako pod
                  VÝLETMI a záložka pôsobila mŕtvo. Čiary trás ostávajú ako podklad. */}
              {!isCleanMode && !mapDrawing && activeCat === 'trips' && (
                <TripMarkers
                  /* filtrované — inak mapa odpovie, že sa filtrom nič nestalo (viď
                     `visibleMapPoints` pri definícii) */
                  points={visibleMapPoints}
                  hoverId={hoverId}
                  inlineDetailId={inlineDetailId}
                  onHover={setHoverId}
                  onSelect={selectTrail}
                />
              )}
              {/* krok 9: draft polyline/km-label/pin, ktoré tu predtým kreslil starý drawPoints
                  ADD flow, sú preč — GeometryPicker (vnútri AddTripPlan/AddTripLog) kreslí kotvy,
                  snapnutú stopu aj bod/územie imperatívne priamo na túto mapu cez mapRef, takže
                  duplicitné React vrstvy tu už nie sú potrebné (viď kontrakt §2.1 „vrstvy na mape"). */}
              {/* OKRUH ZAPÍSANÉHO MIESTA (2026-09-01) — návšteva a časť aktivít nemajú trasu, ale
                  plochu: stred je `path[0]`, polomer `areaR`. Kreslí sa TÝM ISTÝM receptom ako
                  v sprievodcovi (`GeometryPicker`, fialová `TRAIL_LINE.mid`, výplň 0.12), aby
                  okruh po uložení vyzeral rovnako ako v chvíli, keď ho človek nastavoval.
                  ⚠️ Trasy vyššie filtruje `path.length > 1`, takže do tej vetvy okruh nespadne —
                  bez tejto vrstvy by bol na mape len holý bod v klastri.
                  `eventHandlers` sa pri kreslení vypína z rovnakého dôvodu ako pri trasách:
                  stlmená plocha je stále plocha a klik do nej by namiesto kotvy otvoril cudzí
                  výlet. */}
              {/* uložené PLÁNY (nie vodné plochy!) = jeden RUŽOVÝ bod na mape → Marker, klik vyberie
                  trip. Gate na id 'plan-' — vodné plochy s 1 bodom nesmú dostať pin. Skryté v
                  DOGYPT rovnako ako ostatné trip markery — je to pin, ktorý potrebuje legendu. */}
              {!isCleanMode && !mapDrawing && allTrails.filter((tr) => tr.id.startsWith('plan-') && tr.path.length === 1).map((tr) => (
                <Marker key={tr.id} position={tr.path[0]} icon={TARGET_PIN} eventHandlers={{ click: () => selectTrail(tr) }} />
              ))}
              {/* EVENT piny (krok 5, zadanie-eventy §9 krok 5) — LEN kým je aktívna kategória
                  Events (§ „Piny na mape... pri prepnutí na trips sa musia odstrániť"); podmienené
                  renderovanie stačí, react-leaflet <Marker> odstráni sa z mapy sám pri unmounte
                  (rovnaký vzor ako ostatné podmienené vrstvy vyššie, žiadny manuálny cleanup).
                  Zdieľa presne ten istý filtrovaný/zoradený zoznam ako panel (visibleEvents) —
                  pin existuje len pre event, ktorý je práve vidieť v zozname (nadchádzajúce/archív). */}
              {/* `!mapDrawing` z rovnakého dôvodu ako pri trip markeroch vyššie: kým sa kreslí
                  trasa, žiadny pin nesmie zjesť ťuknutie a otvoriť namiesto kotvy udalosť. */}
              {/* Vlna 2: piny len NADCHÁDZAJÚCICH a nezrušených podujatí (archív žije v zozname,
                  §5.3 zadania). Ťuk otvorí TÚ ISTÚ kartu v paneli, nie novú obrazovku. */}
              {BAZAAR_ON && !isCleanMode && !mapDrawing && activeCat === 'bazaar' && <BazaarMarkers />}
              {!isCleanMode && !mapDrawing && activeCat === 'events' && evStore.upcoming.filter((ev) => ev.center && ev.status === 'published').map((ev) => (
                <Marker
                  key={ev.id}
                  position={ev.center as LatLngTuple}
                  icon={EVENT_PIN(ev.kind, selectedEventId === ev.id)}
                  eventHandlers={{ click: () => openEventCard(ev.id) }}
                />
              ))}
              {/* ZÁPISY DO MAPY — nad trip markermi (sú to konkrétne miesta, nie súhrn).
                  DOGYPT čistý vizuál ich skrýva rovnako ako ostatné značky s textom. */}
              {!isCleanMode && (!mapNoLayers || !!addFlow) && (
                <MapNotesLayer
                  notes={mapNotes.notes}
                  onVote={(id, v) => { if (mg) { mg.lock('action'); return; } void mapNotes.vote(id, v); }}
                  onDelete={(id) => {
                    // ⚠️ ZMAZANÁ ZNAČKA MUSÍ ZMIZNÚŤ AJ ZO ZOZNAMU V SPRIEVODCOVI (Matej
                    // 24. 8. 2026: „dal som parkovisko a potom som ho zmazal a v dolnom paneli
                    // je v pils pod preskočiť — nevymazalo sa"). `tripNotes` sa doteraz len
                    // dopĺňal pri vzniku značky; mazanie o ňom nevedelo, takže krok 2 aj
                    // zhrnutie v kroku 4 tvrdili, že tam parkovisko je.
                    // Kind sa musí prečítať PRED zmazaním — potom už riadok neexistuje.
                    const gone = mapNotes.notes.find((n) => n.id === id)?.kind;
                    void mapNotes.remove(id);
                    // Zmaže sa PRESNE TÁ značka, nie prvá s rovnakým druhom — od 24. 8. nesie
                    // zoznam aj `id`. Staršie rozrobené pridávanie ho nemá (`id: ''`), tam sa
                    // ako predtým zahodí prvý výskyt druhu.
                    if (addFlow && gone) {
                      setTripNotes((prev) => {
                        const byId = prev.findIndex((n) => n.id === id);
                        const i = byId >= 0 ? byId : prev.findIndex((n) => n.id === '' && n.kind === gone);
                        return i < 0 ? prev : [...prev.slice(0, i), ...prev.slice(i + 1)];
                      });
                    }
                  }}
                  locale={dateLocale}
                  /* V DOGYPT čistom vizuáli sa overlaye ignorujú (nie mažú) —
                     rovnaké pravidlo ako pri názvoch a vreteniciach, nech je
                     stav po návrate na Outdoor presne taký, aký bol. */
                  showThreats={!isCleanMode && overlayOn.threats}
                  /* Značky svorky ostávajú VIDNO aj počas kreslenia (kreslíš okolo nich —
                     pavúk pri ceste je dôvod, prečo trasu vedieš inak), ale prestanú brať
                     kliky: bublina zápisu je „niečo iné, čo sa otvorilo" rovnako ako cudzí
                     výlet. V kroku 2 (`addMapPhase === 'notes'`) sa klikateľnosť vracia. */
                  interactive={!mapDrawing}
                />
              )}
              {/* PRIANIA 🎯 — nad odkazmi, vidno na každom priblížení (WishLayer.tsx). */}
              {!isCleanMode && !mapNoLayers && overlayOn.wish && (
                <WishLayer wishes={wishes} onChanged={reloadWishes} interactive={!mg && !mapDrawing && !wishFlow} />
              )}
              {/* SOS pátrania — fotka psa v červenom obruči + kruhy 500 m / 10 km (SosMapLayer.tsx). Len TEST_BUILD. */}
              {SOS_ON && !isCleanMode && <SosMapLayer interactive={!mg && !mapDrawing && !wishFlow} />}
              {wishDraft && <Marker position={[wishDraft.lat, wishDraft.lon]} icon={WISH_DRAFT_ICON} interactive={false} />}
              {APP_NEW && userPos && <UserPosMarker
                pos={userPos}
                avatarUrl={id.avatarUrl ? sizedUrl(id.avatarUrl, 160) : null}
                dogUrl={(() => { const d = id.dogs.find((x) => (x.life_status ?? 'alive') !== 'deceased' && x.cloudinary_main_url); return d ? sizedUrl(d.cloudinary_main_url as string, 80) : null; })()}
              />}
              {noteDraft && (
                <AddMapNotePin
                  lat={noteDraft.lat}
                  lon={noteDraft.lon}
                  kind={noteDraft.kind}
                  disease={noteDraft.disease}
                  radiusM={noteDraft.radiusM}
                  onMove={(lat, lon) => setNoteDraft((d) => (d ? { ...d, lat, lon } : d))}
                />
              )}
            </MapContainer>

            {/* ATRIBÚCIA OSM — PODMIENKA LICENCIE ODbL, nie dekorácia. Patrí ku každej mape,
                ktorá kreslí `<PoiLayer />`, a NESMIE sa dať vypnúť spolu s vrstvou: vypínač
                je o tom, čo chce človek vidieť, licencia o tom, čo smieme použiť.
                Stojí VŽDY, aj pod prahom priblíženia — dáta sú v appke tak či tak.

                ⚠️ Obe atribúcie (Mapy.com + OSM) kreslí JEDEN stĺpec `<MapAttribution poi />`
                vyššie. Ručné `bottom: 34`, ktoré ich dovtedy držalo od seba, zaniklo 17. 9. 2026
                — bolo to číslo, ktoré tichó rozbila každá zmena výšky ktorejkoľvek z nich.
                Dve rôzne licencie, dva zdroje, dva riadky nad sebou. */}


            {/* Kým je typ vybraný a čaká sa na klik, kurzor NESIE ZNAČKU, ktorá dopadne
                (Matej 2026-08-27). Plusko sa v tej chvíli skrýva — pozývalo by do druhého
                zápisu uprostred prvého. */}
            {!isCleanMode && notePlaceReady && (
              <MapPlaceCursor map={mapInstance} group={notePlacing!} kind={placingKind} ready={noteZoom >= noteMinZoom} />
            )}

            {/* ── NÁHĽAD EXISTUJÚCEJ TRASY POČAS KRESLENIA (2026-08-25) ──────────────────
                Odpoveď na „čo je to za trasu", nie otvorenie výletu. Stojí NAD dokom
                (`DOCK_VH`), takže neprekrýva ovládanie kreslenia ani AInubisa hore.
                Zavrieť sa dá krížikom aj ťuknutím na inú pilulku — a kreslenie medzitým beží. */}
            {drawPeek && (
              <div className="trp-peek" role="dialog" aria-label={drawPeek.name}>
                <button type="button" className="trp-peek-x" onClick={() => setDrawPeek(null)} aria-label={t('pack.map.closePeek')}><BackIcon /></button>
                {/* ⚠️ AINUBIS SA MUSÍ OZVAŤ (Matej 2026-08-25: „ainubis by sa mal ozvať a pri kliku
                    na inú trasu napísať — prešiel si túto istú trasu? nekresli ju znova iba ju
                    zapíš"). Karta bez tejto vety len POPISUJE cudziu trasu; s ňou POVIE, čo s tým
                    človek má spraviť — a to je celý dôvod, prečo počas kreslenia vôbec je. */}
                <div className="trp-peek-ainubis">
                  <img src={ainubisFace} alt="" width={30} height={30} />
                  <span>{t('pack.map.peekAinubis')}</span>
                </div>
                <div className="trp-peek-name">{drawPeek.name}</div>
                <div className="trp-peek-row">
                  {drawPeek.diff && (
                    <><span className="trp-peek-diff" style={{ background: DIFF_COLOR[drawPeek.diff] }} />{t(`pack.map.diff.${drawPeek.diff}`)}<span className="trp-peek-sep">·</span></>
                  )}
                  {fmtNum(drawPeek.km, lang)} km
                  {typeof drawPeek.ascentM === 'number' && drawPeek.ascentM > 0 && (
                    <><span className="trp-peek-sep">·</span>{APP_NEW ? <RouteMark kind="stupanie" fallback="" /> : '\u2191'} {drawPeek.ascentM} m</>
                  )}
                  {/* Čas je ODHAD tou istou normou ako pri kreslení (`lib/tripTime.ts`) — inak by
                      tá istá trasa mala dve rôzne čísla podľa toho, kde sa na ňu človek pozrie.
                      Klesanie sa berie ako rovné stúpaniu: drvivá väčšina výletov končí tam,
                      kde začala (okruh alebo tam-a-späť), a hádať to presnejšie by bolo klamstvo
                      o presnosti. */}
                  {formatTripTime(estimateTripMinutes(parseFloat(drawPeek.km) || 0, drawPeek.ascentM ?? null, drawPeek.ascentM ?? null)) && (
                    <>
                      <span className="trp-peek-sep">·</span>
                      {formatTripTime(estimateTripMinutes(parseFloat(drawPeek.km) || 0, drawPeek.ascentM ?? null, drawPeek.ascentM ?? null))}
                    </>
                  )}
                </div>
                {drawPeek.elev && drawPeek.elev.length > 1 && (
                  <div className="trp-peek-elev">
                    <ElevationProfile elev={drawPeek.elev} km={parseFloat(drawPeek.km) || 0} />
                  </div>
                )}
                {/* DVE VOĽBY, OBE ROVNAKO DOSTUPNÉ. Zapísanie je zlaté, lebo je to odporúčaná
                    cesta — ale „kreslím vlastnú" nie je schované v krížiku: dve trasy z toho
                    istého parkoviska sú bežná vec a človek, ktorý naozaj išiel inam, nesmie mať
                    pocit, že ho appka presviedča o opaku. */}
                <div className="trp-peek-acts">
                  <button
                    type="button"
                    className="trp-peek-go"
                    onClick={() => {
                      const tid = drawPeek.id;
                      // Poradie je dôležité: najprv sa ukončí kreslenie, až potom sa zapíše
                      // prejdenie. `toggleWalked` otvára ponuku hodnotenia a tá by inak vyskočila
                      // nad rozkreslenou mapou — teda presne to „otvorí sa niečo iné", proti
                      // ktorému stojí lock z 23. 8.
                      setDrawPeek(null);
                      closeAdd();
                      if (!walkedIds.has(tid)) toggleWalked(tid);
                      else navigate(tripPath(drawPeek));
                    }}
                  >
                    {t(walkedIds.has(drawPeek.id) ? 'pack.map.peekOpen' : 'pack.map.peekWalked')}
                  </button>
                  <button type="button" className="trp-peek-mine" onClick={() => setDrawPeek(null)}>
                    {t('pack.map.peekMine')}
                  </button>
                </div>
              </div>
            )}

            {/* Výzva „priblíž si mapu" — v mieste kliku, preto je TU (vnútri
                pozicovaného obalu mapy), nie dole medzi panelmi. */}
            {noteTooFar && mapInstance && (
              <MapNoteTooFar
                x={noteTooFar.x}
                y={noteTooFar.y}
                width={mapInstance.getSize().x}
                height={mapInstance.getSize().y}
              />
            )}

            {/* Legenda (hike/long-distance/water/planned) ZRUŠENÁ 2026-08-03 na Matejov pokyn —
                viď komentár pri .trp-legend v CSS. */}

            {/* top bar — floating status riadok + search-a-place + Activity/Difficulty/Crowd
                filter, žije NA mape (AllTrails "Search map" vzor). Iterácia 10: status riadok
                späť sem (i9 full-width edge-to-edge header ODMIETNUTÝ), rovnaká floating
                pozícia ako v iterácii 8, len teraz na 100% šírky topbaru. Iterácia 15 bod 1:
                trojdielny (Matej 2026-07-26): ĽAVÁ = LEVEL, STRED = tripstats/triplist/add trip,
                PRAVÁ = messages + zvonček. */}
            <div className="trp-topbar">
              {/* Avatar REMOVED from this status pill (D4 nav rework 2026-07-24) — it now lives
                  in the shared bottom nav (PackBottomNav), so having it here too was a duplicate.
                  See PackLayout.tsx AvatarNavButton. */}
              <div className="trp-status-row">
                {renderStatusLeft()}
                {/* VÝREZ (Matej 2026-08-26): doska hlavičky nezačína pri leme — ľavá časť
                    ostáva holé zlato a identita stojí priamo na ňom. Preto je zvyšok riadku
                    zabalený: doska je REÁLNY prvok, nie vrstva pozadia, lebo má zaoblený
                    ľavý okraj a gradient roh nezaoblí.
                    ⚠️ Mimo bledého PC skinu je wrapper `display:contents`, teda z layoutu
                    zmizne úplne — tmavá vetva (aj mobilná hlavička, ktorá volá tie isté
                    render funkcie) sa nemení ani o pixel. */}
                <div className="trp-status-plate">
                  {/* messages + zvonček → pravý roh TOHTO bloku (Matej 2026-07-24/26).
                      Inline layout = v toku, nie fixed. */}
                  {renderHeaderRight(MAP_SKIN !== 'pale')}
                </div>
              </div>
              <div className="trp-topsearchrow">
                <div className="trp-floatsearch" ref={placeBoxRef}>
                  <div className="trp-mapsearch">
                    <img src={ICON('globe')} alt="" />
                    <input
                      value={placeQuery}
                      onChange={(e) => setPlaceQuery(e.target.value)}
                      placeholder={t('pack.map.searchPlace')}
                      aria-label={t('pack.map.searchPlace')}
                    />
                  </div>
                  {/* NIČ SA NENAŠLO — tá istá doska ako ponuka, aby odpoveď prišla tam,
                      kam sa človek pozerá. Nie je to chyba, preto tichý inkoust, žiadna
                      červená a žiadna ikonka. */}
                  {renderPlaceSug()}
                </div>

                {/* bod 3 (iterácia 11): Difficulty/Popularity — samostatné, totožné borderless
                    polia priamo v riadku (.trp-topfilters wrapper box zrušený). Activity
                    presunutá 2026-07-27 do .trp-georow (ľavý panel, vedľa "All regions"). */}
                {/* Náročnosť nesie ZNAČKU, nie emoji (Matej 2026-08-26) — tú istú, akú má bod
                    na mape aj pilulka na fotke. Preto vlastná rozbaľovačka, viď
                    TripPickDropdown. */}
                <TripPickDropdown
                  label={t('pack.map.difficulty')}
                  anyLabel={t('pack.map.any')}
                  value={heroDiff}
                  onPick={(v) => setHeroDiff(v as typeof heroDiff)}
                  options={DIFF_KEYS.map((d) => ({
                    value: d,
                    label: t(`pack.map.diff.${d}`),
                    icon: <DiffMark diff={d} />,
                  }))}
                />
                {/* bod 2 (iterácia 15) → D2 2026-07-24: "Popularity" → "Vibe" → "Crowd" (Empty/Calm/Busy) */}
                {/* Emoji sa berie z CROWD_EMOJI (packCommunity.ts) — ten istý zdroj, aký kŕmi
                    pilulku na fotke aj formulár zápisu. Do 26. 8. si ho preklad niesol vlastný
                    a rady sa rozišli (👣 tu znamenalo „rušné", v tagoch „lesný chodník"). */}
                <TripPickDropdown
                  label={t('pack.map.crowd')}
                  anyLabel={t('pack.map.any')}
                  value={heroCrowd}
                  onPick={(v) => setHeroCrowd(v as typeof heroCrowd)}
                  options={CROWD_DATA_KEYS.map((sk) => ({
                    value: sk,
                    label: t(`pack.map.crowdLabel.${sk}`),
                    icon: <span className="trp-pickdd-emoji" style={{ fontFamily: FONT_EMOJI }}><CrowdMark crowd={CROWD_KEY_TO_CROWD[sk]} fallback={CROWD_EMOJI[CROWD_KEY_TO_CROWD[sk]]} /></span>,
                  }))}
                />
                {/* Tagy sa 2026-08-26 vrátili do ľavého panela (.trp-georow) — sem prišli
                    2026-07-27 z chip-riadku, ale hore stoja filtre PREHLIADANIA (kde som,
                    ako ťažké, koľko ľudí), kým tag hovorí, ČO ten výlet je. */}
              </div>
            </div>

            {/* HLAVIČKA A: ľavá lišta = lupa + filter (zrkadlo pravej s vrstvami a polohou). Len DEV. */}
            {APP_NEW && BAZAAR_ON && (
              <div className="trp-ctlstack trp-ctlstack--left">
                {/* Lupa sa rozbalí PRIAMO Z TLAČIDLA do riadku na písanie (Matej 13. 12. 2026: *„po kliknutí sa z tlačidla vysunie riadok na písanie“*). */}
                <div className={`trp-lupawrap${mSearchOpen ? ' open' : ''}`}>
                  <button type="button" className={`trp-stylebtn pk-b3 pk-b3--paper${mSearchOpen ? ' on' : ''}`} aria-label={t('pack.map.searchPlace')} aria-expanded={mSearchOpen}
                    onClick={() => { if (mSearchOpen) setPlaceQuery(''); setMSearchOpen((v) => !v); }}>
                    <img src="/icons/sys/lupa.webp" alt="" className="trp-sysico" />
                  </button>
                  {mSearchOpen && (
                    <div className="trp-lupafield">
                      <input value={placeQuery} onChange={(e) => setPlaceQuery(e.target.value)} placeholder={t('pack.map.searchPlace')} aria-label={t('pack.map.searchPlace')} autoFocus />
                      {mobileView === 'map' && renderPlaceSug()}
                    </div>
                  )}
                </div>
                {/* Filter má položky podľa ROVINY: výlety = filtre výletov, Market = filtre Marketu, podujatia filter nemajú. */}
                {activeCat !== 'events' && (
                  <button type="button" className="trp-stylebtn pk-b3 pk-b3--paper" aria-label={t('pack.map.filters')} aria-expanded={filterSheetOpen} onClick={() => setFilterSheetOpen(true)}>
                    <img src="/icons/sys/filter.webp" alt="" className="trp-sysico" />
                    {activeFilterCount > 0 && activeCat === 'trips' && <b className="trp-mfcount">{activeFilterCount}</b>}
                  </button>
                )}
              </div>
            )}
            {/* pravý vertikálny ovládací stack — vrstvy mapy, zoom, moja poloha (AllTrails vzor) */}
            <div className="trp-ctlstack">
              {/* Rozbaľovací panel vrstiev (integračná vlna, spec-hmla.md) — nahrádza staré jedno
                  kruhové tlačidlo Outdoor↔Satelit. Tretia položka DOGYPT (hmla) + dva overlaye,
                  vygenerované z deklaratívneho MAP_LAYERS poľa (viď definícia vyššie). */}
              <LayersPanel
                mapBase={mapBase}
                onBaseChange={setMapBase}
                overlayOn={overlayOn}
                onOverlayToggle={toggleOverlay}
                fogCtx={fogCtx}
              />
              <div className="trp-zoomgroup">
                <button type="button" onClick={() => leafletMapRef.current?.zoomIn()} aria-label={t('pack.map.zoomIn')}>{APP_NEW ? <img src="/icons/sys/plus.webp" alt="" className="trp-sysico" /> : '+'}</button>
                <button type="button" onClick={() => leafletMapRef.current?.zoomOut()} aria-label={t('pack.map.zoomOut')}>{APP_NEW ? <img src="/icons/sys/minus.webp" alt="" className="trp-sysico" /> : '−'}</button>
              </div>
              <button
                type="button"
                className={`trp-locatebtn${locating ? ' loading' : ''}${APP_NEW ? ' pk-b3 pk-b3--paper' : ''}`}
                onClick={handleLocate}
                aria-label={t('pack.map.myLocation')}
                title={t('pack.map.myLocation')}
              >
                {APP_NEW ? <MyLocIcon size={30} url={id.avatarUrl} /> : <img src={ICON('locate')} alt="" />}
              </button>
            </div>

            <MapAttribution poi />

            {/* Červená bublina „ťukni do mapy" tu stála do 23. 8. Zanikla spolu s prepínaním
                „choď na mapu / hotovo": v krokovom sprievodcovi je krok 1 SÁM tou mapou a
                návrat aj pokyn nesie lišta kreslenia (GeometryPicker) — dve hlásenia o tom
                istom na jednej obrazovke boli presne to, čo Matej hlásil ako neprehľadné. */}
          </div>
      </div>

      {/* bod 5 (iterácia 12): starý full-page modal (.trp-detoverlay) tu žil predtým —
          ⤢ expand teraz navigate('/pack/map/:slug') na SAMOSTATNÚ route
          (PackTripArticle.tsx cez App.tsx), tak tento súbor už nikdy nemountuje so slugom. */}

      {/* ── KOMUNITNÉ modaly / dashboard (design plany/pack-community-features-design.md) ── */}
      {/* ⚠️ `place="VON"` NIE JE natvrdo písaný kontext — mapa JE miesto VON a všetky štyri
          objekty toho miesta vykonáva táto stránka, takže `onCreate` sem nepatrí (v registri
          nemá VON ani jeden nemapový objekt). Vchodov do panela je viac (bočný panel na PC,
          prázdny stav podujatí, „pridať ďalší" po zápise) a všetky otvárajú TEN ISTÝ panel —
          lock §1.1.1: jeden pridávací panel, viac vchodov. */}
      {addEntryOpen && (
        <Suspense fallback={null}>
          <AddTripEntry place="VON" startAt={addEntryOpen === 'event' ? 'event' : undefined} onPick={pickAddFlow} onClose={closeAddEntry} />
        </Suspense>
      )}

      {/* ZÁPISY DO MAPY — panel žije MIMO <MapContainer> (formulár nie je vrstva mapy),
          ťahateľná značka je vnútri. Viď hlavičku AddMapNote.tsx. */}
      {noteDraft && (
        <AddMapNotePanel
          group={noteDraft.group}
          lat={noteDraft.lat}
          lon={noteDraft.lon}
          kind={noteDraft.kind}
          disease={noteDraft.disease}
          onDisease={(d) => setNoteDraft((x) => (x ? { ...x, disease: d } : x))}
          onKind={(k) => setNoteDraft((d) => (d ? { ...d, kind: k } : d))}
          radiusM={noteDraft.radiusM}
          onRadius={(m) => setNoteDraft((d) => (d ? { ...d, radiusM: m } : d))}
          pinnedSlug={noteDraft.pinnedSlug}
          pinnedName={allTrails.find((tr) => tr.id === noteDraft.pinnedSlug)?.name ?? null}
          dock={!!addFlow}
          onSubmit={async (n) => {
            // V náhľade /magnet sa značka do DB nezapíše — dostane len lokálne id pre zhrnutie kroku 2.
            const id = await mapNotes.add(n);
            // Krok 2 sprievodcu: druh si odloží formulár, aby ho krok 4 vedel ZHRNÚŤ.
            // Väzba na výlet sa neukladá — odvodzuje sa zo súradnice (mapNotesGeo.ts).
            // `n.kind` (čo sa naozaj uložilo), nie `noteDraft.kind` z uzáveru — panel vie druh
            // zmeniť vlastným výberom a zhrnutie musí hovoriť o zapísanej značke.
            if (addFlow) setTripNotes((prev) => [...prev, { id, kind: n.kind }]);
            setNoteDraft(null);
            /* ── PO ZÁPISE SA VRACIA PANEL (Matej 2026-08-28) ──────────────────────────
               „Po poslednom kliku, ako som dal tip a dal Pridať, sa to pridalo a myš
                zostala pripravená na ďalší tip… a nie je žiadna možnosť ísť ďalej = BUG.
                Ak človek označí tip, tak sa mu otvorí ľavý panel, aby vedel pokračovať."

               ⚠️ RUŠÍ TO „PO ZÁPISE OSTÁVAM V OZNAČOVANÍ" z 27. 8. Vtedajší zámer bol
               správny („kto značí parkoviská, značí ich viac"), ale nosič zlý: označovanie
               drží trp-draw-lock, teda stav, v ktorom panel — a s ním chipy, zoznam
               položených značiek aj cesta ĎALEJ — nestojí nikde. Zo zápisu sa tak stala
               slučka bez východu; jediným únikom bolo × v bubline, čo vyzerá ako zrušenie.
               Druhá značka toho istého druhu stojí odteraz JEDEN ťuk do chipu skupiny
               (od 27. 8. je chip celá akcia, nie prepínač), nie „celý výber odznova" —
               dôvod, pre ktorý auto-pokračovanie vzniklo, tým zaniká.
               placeNote označovanie vypína samo, takže tu nezostáva nič. */
          }}
          onCancel={() => setNoteDraft(null)}
        />
      )}
      {/* + PRIDAŤ PRIANIE — AINUBIS vedie nad voľnou mapou (BUDDY krok 2). */}
      {wishFlow && (
        <Suspense fallback={null}>
          <AddWish
            map={mapInstance}
            onDraft={setWishDraft}
            initialPlace={wishPlace}
            onSaved={() => { reloadWishes(); setOverlayOn((prev) => ({ ...prev, wish: true })); }}
            onCancel={() => { setWishFlow(false); setWishDraft(null); setWishPlace(null); }}
          />
        </Suspense>
      )}
      {/* Medzikrok pomalej cesty: typ vybraný, mapa voľná, čaká sa na klik. */}
      {notePlacing && !noteDraft && (
        <MapNotePlacing
          group={notePlacing}
          kind={placingKind}
          ready={noteZoom >= noteMinZoom}
          onCancel={() => { setNotePlacing(null); setPlacingKind(null); }}
          edgeLeft={!!addFlow}
          /* Prepínanie typu bez návratu do panela — len v sprievodcovi výletu (dôvod
             pri `onPickType` v AddMapNote.tsx). */
          onPickType={addFlow ? ((g, k) => { setNotePlacing(g); setPlacingKind(k); }) : undefined}
        />
      )}
      {/* `reward` sa pustí dnu len keď patrí PRÁVE otvorenému výletu (WalkReward.tid) — inak by
          odmena za trasu A vyskočila v popupe trasy B. */}
      {walkedPopupId && (
        <WalkedPopup
          trailName={trailsById(walkedPopupId)?.name ?? t('pack.map.thisTrip')}
          initial={votes[walkedPopupId] ? { rating: votes[walkedPopupId].rating, difficulty: votes[walkedPopupId].difficulty, crowd: votes[walkedPopupId].crowd, comment: votes[walkedPopupId].comment, when: votes[walkedPopupId].when, hazards: votes[walkedPopupId].hazards } : null}
          onSubmit={submitWalked}
          onClose={closeWalkedPopup}
          rewardPoints={votes[walkedPopupId] ? undefined : RATE_PROMPT_POINTS}
          reward={walkedReward?.tid === walkedPopupId ? walkedReward : null}
          routeTrip={(() => { const tr = trailsById(walkedPopupId); return !tr || (!isWaterTrail(tr) && hasRouteMetrics(tr)); })()}
        />
      )}
      {creatorTrail && (
        <TripCreatorPopup
          tripSlug={creatorTrail.id}
          authorName={authorOf(creatorTrail)}
          organizerId={(openHostsBySlug.get(creatorTrail.id) ?? [])[0]?.organizerId ?? null}
          joiners={(openHostsBySlug.get(creatorTrail.id) ?? [])[0]?.joiners ?? []}
          onClose={() => setCreatorTrail(null)}
        />
      )}

      <PackBottomNav avatarUrl={id.avatarUrl} avatarInitial={id.avatarInitial} dogs={id.dogs} />

      {/* PANEL PÁSIEM — otvára ho klik na pilulku levelu v hlavičke (viď renderIdentity). */}
      {levelPanelOpen && (
        <Suspense fallback={null}>
          <LevelPanel level={levelInfo} rows={profilePoints.rows} onClose={() => setLevelPanelOpen(false)} />
        </Suspense>
      )}

      {/* ⚠️ AŽ KEĎ SA NEKRESLÍ. Sprievodca zatemní obrazovku, takže počas pridávania ďalšieho
          výletu by zhasol mapu presne vtedy, keď sa do nej klikne. */}
      {/* ⚠️ UKAZUJE NA TRIPLIST, NIE NA IDENTITU (Matej 2026-08-28: „tá bublinka musí ukazovať
          na triplist hore v nave"). Otázka po zápise znie „kde nájdem svoj výlet", a odpoveďou
          je zoznam výletov — nie profil s bodmi. Body a level sú druhá vec a majú vlastnú
          cestu (pilulka levelu). */}
      {coachOpen && addMapPhase === 'off' && !addFlow && (
        <MapCoach targetSel=".trp-triplist-btn" onDone={() => setCoachOpen(false)} />
      )}

      {/* ŽIVOT PRIANIA — AINUBIS sa pýta (B3 · C1–C5 · D1–D3). Nikdy nie cez iný tok:
          sprievodca výletu aj prania má vlastnú bublinu na tom istom mieste. */}
      {WISHES_LIVE && !reveal && !walkedPopupId && !wishFlow && !addFlow && !addEventFlow && (wishAsk ?? wishMatch) && (
        <Suspense fallback={null}>
          <WishAsk
            key={`${(wishAsk ?? wishMatch)!.kind}:${(wishAsk ?? wishMatch)!.id}`}
            req={(wishAsk ?? wishMatch)!}
            wishes={wishes}
            map={mapInstance}
            dogName={id.dogs.find((d) => (d.life_status ?? 'alive') !== 'deceased' && d.dog_name)?.dog_name ?? null}
            onClose={() => { if (wishAsk) setWishAsk(null); else setWishMatch(null); }}
            onChanged={reloadWishes}
            onLogTrip={(lat, lon) => startFromPoint('trip', lat, lon)}
          />
        </Suspense>
      )}

      {/* REVEAL — `levelAfter` je AKTUÁLNY levelInfo, teda už prepočítaný po zápise.
          Preto sa nikdy nerozíde s číslom v hlavičke: je to tá istá hodnota. */}
      {reveal && (
        <Suspense fallback={null}>
          <TripReveal
            tripName={reveal.tripName}
            tripMeta={reveal.tripMeta}
            tripStats={reveal.tripStats}
            tripPhoto={reveal.tripPhoto}
            points={reveal.points}
            levelBefore={reveal.levelBefore}
            levelAfter={reveal.levelAfter ?? levelInfo}
            ownerAvatarUrl={id.avatarUrl}
            ownerInitial={id.avatarInitial}
            dogs={id.dogs.map((d) => ({
              id: d.id,
              name: d.dog_name ?? t('pack.map.myDogFallback'),
              photo: d.cloudinary_main_url,
            }))}
            draftMissing={(reveal.draftMissing ?? []).map((k) => t(k))}
            plan={reveal.plan}
            onFinishNow={reveal.tripId ? () => { const tid = reveal.tripId!; setReveal(null); openFinishTrip(tid); } : undefined}
            onAddAnother={() => { setReveal(null); startTripAdd(); }}
            // Sprievodca po zápise sa neotvorí tomu, kto si ho vypol (coachMuted) — inak by
            // „nabudúce nezobrazovať" nič neznamenalo. Kontrola je TU, nie v komponente: ten sa
            // má starať o to, ako vyzerá, nie o to, či má právo existovať.
            // Zatvorenie prúžku je POSLEDNÝ krok toku, takže práve tu platí pravidlo návratu:
            // kto začal na DOMOVE, skončí na DOMOVE (lock §1.1.1). Uložený objekt sa NEOTVÁRA
            // sám — prúžok ponúka ZOBRAZIŤ a klikne naň ten, kto tam ísť chce (§4.2).
            onClose={() => { const card = reveal.fromCard; setReveal(null); if (card || backToOrigin()) return; setCoachOpen(!coachMuted()); }}
          />
        </Suspense>
      )}
      {/* PackMap je full-bleed a nemountuje <PackLayout> (vlastný header/nav vyššie), takže
          overlay host (Inbox/Thread) sa mountuje aj tu priamo — inak by „Message owner"/„Open
          trip group" vyššie a Messages v zdieľanom PackBottomNav nemali kam otvoriť (viď
          komentár pri MessagingOverlayHost v PackLayout.tsx). */}
      <MessagingOverlayHost />
    </div>
  );
}
