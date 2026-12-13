// REGISTER VYTVORITEĽNÉHO — jediný zdroj pravdy pre to, čo sa dá v `/pack` vytvoriť.
//
// Zadanie: `plany/zadanie-pack-plus-lista-DALSIA-SESSION.md` §3 KROK 1.
// Podklad:  `plany/nakres-pack-plus-kontext-2026-09-21.html` §2 (register) a §3 (test na mieste).
// Lock:     `plany/locky/architektura-pack.md` — tri vrstvy, štyri pravidlá pod lištou.
//
// PREČO EXISTUJE. Stred spodnej lišty je od 21. 9. 2026 `+` a jeho obsah je KONTEXTOVÝ
// (model B). Kým nie je zoznam na jednom mieste, `+` je rozcestník s náhodným obsahom —
// každá obrazovka by si ho napísala po svojom a o mesiac by v appke boli tri taxonómie
// toho istého. Vzor je `PAPER_ROUTES_*` v `packTheme.ts`: register + odvodenie, nie
// opísaný zoznam na každom povrchu.
//
// ⚠️ TENTO SÚBOR NIČ NEVYKRESĽUJE a nič nenaviguje. Je to dáta + pravidlá. Panel (`AddTripEntry`
//    rozšírený o `place`) a lišta (`PackLayout`) sa ho pýtajú; opačne nikdy.
//
// ⚠️ NOVÝ OBJEKT SA SEM NEPRIDÁVA TICHO. Register nesie množiny, ktorých NULOVÝ prekryv je
//    jediný dôvod, prečo `+` smie byť kontextový (§3 nákresu, „VÝSLEDOK MERANIA"). Objekt,
//    ktorý by patril dvom miestam naraz, ten dôkaz ruší — vtedy sa vracia rozhodnutie, nie
//    sa dopisuje riadok.
import { getPodcastNext } from '@/lib/ainubisBus';
import { DEVOTION_TODAY_ON } from '@/lib/devotion';
import { APP_NEW, STORIES_ON, ALBUMS_ON, BAZAAR_ON } from '@/lib/packFlags';

// ── MIESTA ──────────────────────────────────────────────────────────────────────────────────
// Štyri miesta chrbtice, ktoré majú lištu, + GLOBÁL. GLOBÁL nie je tab a nikdy ním nebude
// (lock §1.1) — je tu preto, že tie dva objekty VZNIKAJÚ a register by bez nich klamal
// o tom, čo sa v appke dá vytvoriť. Do panela `+` sa nedostanú (`panel: false`).
export type CreatePlace = 'DOMOV' | 'VON' | 'AINUBIS' | 'JA' | 'GLOBAL';

/** Poradie skupín v paneli na DOMOVE. DOMOV je prvý, lebo jeho vlastný objekt nemá hlavičku. */
export const PLACE_ORDER: readonly CreatePlace[] = ['DOMOV', 'VON', 'JA', 'AINUBIS', 'GLOBAL'];

// ── ČO OBJEKT POTREBUJE ─────────────────────────────────────────────────────────────────────
// Stĺpec, ktorý rozhoduje o všetkom: objekt, čo potrebuje bod na mape, sa inde dokončiť nedá.
//
// ⚠️ DÁTUM TU NIE JE a je to zámer. `plán vs. zápis` nie sú dve položky panela — rozhoduje
//    dátum VNÚTRI toku (minulý = zápis, budúci = plán). Platí to pre výlet aj pre denník;
//    rovnaké pravidlo dvakrát je zámer, nie duplicita. Keby bol dátum „potrebou", panel by
//    sa musel pýtať na dátum pred otvorením formulára — teda presne ten krok navyše, ktorý
//    „najprv čo, potom kde" (AddTripEntry.tsx:34) zámerne nerobí.
export type CreateNeed =
  | 'nic'      // otvorí sa odkiaľkoľvek
  | 'bod'      // ukázať miesto na mape
  | 'trasa'    // nakreslená alebo vybraná trasa
  | 'pes'      // aspoň jeden pes v účte
  | 'clovek'   // konkrétny človek
  | 'ludia';   // viac ľudí + dôvod

// ── STAV ────────────────────────────────────────────────────────────────────────────────────
// `live`       — dá sa to dnes vytvoriť na LIVE.
// `pripravene` — úložisko/pisateľ/typ existuje, chýba obrazovka. Toto je práca, nie nápad.
// `zamknute`   — čaká na inú vrstvu (feed, mozog), obrazovka sa nezačína.
export type CreateState = 'live' | 'pripravene' | 'zamknute';

// ── KAM VEDIE ───────────────────────────────────────────────────────────────────────────────
// Buď routa, alebo pomenovaný handler. Handler je tam, kde tok NEMENÍ adresu (panel, overlay) —
// register nesmie tvrdiť, že `/pack/x` existuje, keď je to overlay cez bus.
export type CreateTarget =
  | { kind: 'route'; path: string }
  | { kind: 'handler'; id: CreateHandler };

export type CreateHandler =
  | 'addEntry.trip'     // AddTripEntry → AddChoice { kind: 'trip' }
  | 'addEntry.wish'     // AddTripEntry → AddChoice { kind: 'wish' }
  | 'addEntry.note'     // AddTripEntry → AddChoice { kind: 'note' }
  | 'addEntry.event'    // AddTripEntry → AddChoice { kind: 'event' }
  | 'addEntry.service'  // AddChoice tvar ešte NEEXISTUJE — viď `service` nižšie (#63)
  | 'diary.write'       // pisateľ `lib/dogEvents.ts` → appendDogEvents()
  | 'diary.photo'       // ten istý pisateľ, zápis s prílohou fotky
  | 'devotion.today'    // DevotionToday ako okno NAD miestom (PackLayout) — Zapíš dnešok neodnáša na profil
  | 'feed.post'
  | 'feed.story'        // MeCompose mode 'moment' (profil JA, 23. 10. 2026)
  | 'feed.album'        // MeCompose mode 'album'
  | 'ainubis.chat'      // openAinubis() z `lib/ainubisBus.ts`
  | 'ainubis.brain'
  | 'ainubis.board'
  | 'messaging.dm'      // emitOpenThread / emitOpenInbox z `messaging/openBridge.ts`
  | 'messaging.group'
  | 'trip.article';

// ── KAM VEDIE SPÄŤ ──────────────────────────────────────────────────────────────────────────
// 🔴 JEDINÁ HODNOTA JE `origin` A DRUHÁ SA NEZAKLADÁ.
//
// Diera, ktorú debata 21. 9. nechala otvorenú, znie: „stojím na DOMOVE → `+` → VÝLET → appka
// ma odnesie na mapu obkresliť trasu → uložím → kde som?" Odpoveď: TAM, KDE SOM STÁL.
//
// ⚠️ Týka sa to JEDINE tokov spustených z DOMOVA a je to premerané, nie odhadnuté: vo VON,
//    v JA aj v AINUBISOVI ponúka panel len objekty TOHO miesta, takže tok skončí tam, kde
//    začal. DOMOV je jediné miesto s celým repertoárom, teda jediné, ktoré vie poslať človeka
//    inam, než kde stál.
//
// ⚠️ NAPRIEK TOMU JE PRAVIDLO JEDNOTNÉ pre všetky štyri miesta. Vetvenie „na DOMOVE sa vracaj,
//    inde nie" by bolo pravidlo, ktoré platí len na jednej obrazovke — a presne také sa pri
//    ďalšej obrazovke zabudne. Keď sa `origin` rovná cieľu, návrat je no-op a nič nestojí.
//
// Uložený objekt sa NEOTVÁRA sám. Ohlási sa prúžkom „výlet zapísaný — ZOBRAZIŤ"; ak tam chce
// človek ísť, ide vedome. Lock §4.2: akcia nikdy neodnesie človeka preč z miesta, kde je.
export type CreateBack = 'origin';

// ── IKONKA ─────────────────────────────────────────────────────────────────────────────────
// 🔴 PANEL HOVORÍ EMOJI — A JE TO MATEJOVO SLOVO, NIE ÚĽAVA (21. 9. 2026 večer:
//    *„namiesto emoji sú brand ikonky… emoji a vedľa text"*). Prebíja to môj vlastný zápis
//    z toho istého dňa, ktorý tu tvrdil opak („v registri nie sú emoji a nesmú sem pribudnúť“,
//    odôvodnené tým, že brandová výnimka platí mape). Dôvod pre zmenu je jeho starší,
//    zapísaný postoj: *„brand používame na systémové veci"* — panel `+` je ponuka obsahu,
//    nie chrome. Stráž to znesie bez zmeny základne, lebo `components/pack/addtrip/` UŽ JE
//    v schválených emoji povrchoch (`scripts/ikony-sken.mjs`, `MAPOVE`).
//
// ⚠️ EMOJI SÚ V PANELI, NIE TU. Tento súbor leží v `components/pack/`, ktorý v tom zozname
//    NIE JE — emoji literál by v ňom stráž `check:ikony` zarátala ako nový nález. Druhý
//    dôvod je vecný a starší: ikonku už kreslí panel a dve miesta na jednu ikonku sa raz
//    rozídu. Mapa `id → emoji` žije v `AddTripEntry.tsx`.
export type CreateIcon =
  // Ikonku kreslí PANEL a register ju NEOPISUJE — jediná hodnota, aká tu je.
  | { kind: 'panel' };

// ── OBJEKT ──────────────────────────────────────────────────────────────────────────────────
export type CreateId =
  | 'trip' | 'wish' | 'sniffer' | 'note' | 'event' | 'service' | 'article' | 'bazaar' | 'bazaarWanted'
  | 'diary' | 'photo'
  | 'post' | 'story' | 'album'
  | 'chat' | 'podcast' | 'brain' | 'board'
  | 'dm' | 'group'
  | 'devotion';

export type CreateObject = {
  id: CreateId;
  /** i18n kľúč názvu. Kde kľúč ešte nie je, drží text `labelFallback` — viď poznámku nižšie. */
  labelKey: string;
  /**
   * ⚠️ DOČASNÝ text, nie kánon. EN názvy položiek panela sú v zadaní §6 výslovne ponechané
   * MATEJOVI. Fallback je tu preto, aby chýbajúci preklad nevyhodil holý kľúč na obrazovku
   * (CLAUDE.md, názvoslovie: meň i18n AJ fallback v kóde) — nie preto, že je to schválené
   * znenie. Keď názvy prídu, `labelFallback` sa nemaže: ostáva ako posledná záchrana.
   */
  labelFallback: string;
  /** Podtitul dlaždice. Rovnaké pravidlo ako pri `labelKey`. */
  hintKey?: string;
  hintFallback?: string;
  icon: CreateIcon;
  place: CreatePlace;
  needs: CreateNeed;
  target: CreateTarget;
  back: CreateBack;
  /** Kam to padne — tabuľka alebo povrch. Prepísané z §2 nákresu, needituje sa od oka. */
  lands: string;
  state: CreateState;
  /**
   * Ponúka ho panel `+`? `false` neznamená „nedá sa to vytvoriť" — znamená, že sa to
   * nezačína z lišty. Dôvod je vždy v `note`.
   */
  panel: boolean;
  /**
   * Ohlásený termín vydania. Položka s termínom sa v paneli VYKRESLÍ so štítkom „čoskoro"
   * a neklikne sa na ňu; položka bez termínu sa nevykreslí vôbec. Viď `PANEL_SOON` nižšie.
   */
  soon?: string;
  /** GitHub issue v `digobraz/dog-god-glyphs`, ak na ten objekt nejaký beží. */
  gh?: number;
  note?: string;
};

// ── TRINÁSŤ OBJEKTOV ────────────────────────────────────────────────────────────────────────
// Prepísané z §2 nákresu `nakres-pack-plus-kontext-2026-09-21.html`. Poradie v rámci miesta je
// poradie v paneli (§3 nákresu, nakreslené telefóny).
export const CREATE_OBJECTS: readonly CreateObject[] = [
  // ── DEVOTION — VŠADE, prvá položka panela (Matej 23. 10. 2026: *„zapíš devotion by malo byť všade
  //    na akčnom tlačidle — labka"*, voľba „Položka v paneli +"). `panelFor` ju dáva na čelo KAŽDÉHO
  //    miesta; tu je jej `place` JA len preto, že register každému objektu jedno miesto pripisuje.
  {
    id: 'devotion',
    // Názvy v appke = slovesom, Matej 1. 11. 2026: „pridať príspevok", „zapísať deň", „pridať výlet", „vysniffuj parťáka".
    labelKey: APP_NEW ? 'pack.create.devotion.titleApp' : 'pack.create.devotion.title',
    labelFallback: APP_NEW ? 'Log the day' : 'Log today',
    icon: { kind: 'panel' },
    place: 'JA',
    needs: 'pes',
    // 🆕 31. 10. 2026 (audit appky, D·4): HANDLER, nie routa. Lock §4.2 — akcia neodnesie človeka preč z miesta,
    //    kde je; „Zapíš dnešok" z /pack/dogs ho predtým prehodil na profil. Okno otvára `PackLayout`.
    //    (`/pack/profile?dnes=1` žije ďalej pre ťuk na push pripomienku — `PackMe` ho číta.)
    target: { kind: 'handler', id: 'devotion.today' },
    back: 'origin',
    lands: 'devotion_events (grant-devotion claim) + dog_events diary.note → okno nad miestom',
    state: DEVOTION_TODAY_ON ? 'live' : 'pripravene',   // 24. 10. stiahnuté do appky (lib/devotion.ts)
    panel: true,
  },
  // ── VON ───────────────────────────────────────────────────────────────────────────────────
  {
    id: 'trip',
    labelKey: APP_NEW ? 'pack.addTrip.entry.kind.trip.titleApp' : 'pack.addTrip.entry.kind.trip.title',
    labelFallback: APP_NEW ? 'Add a trip' : 'TRIP',
    hintKey: 'pack.addTrip.entry.kind.trip.text',
    hintFallback: 'Share your spot with the pack',
    icon: { kind: 'panel' },
    place: 'VON',
    needs: 'trasa',
    target: { kind: 'handler', id: 'addEntry.trip' },
    back: 'origin',
    lands: 'user_trips · mapa · km',
    state: 'live',
    panel: true,
    // 🥾 → 🐾 (matrica 24. 8. 2026): dlaždica zastrešuje aj korčule, paddleboard a hrad.
    note: 'Trasu si tok nakreslí sám (GeometryPicker) — „potrebuje trasu" neznamená, že ju človek musí mať vopred.',
  },
  {
    // MAPA PRIANÍ (Matej 24. 9. 2026): „pri + bude na mape PRIDAŤ PRIANIE (zatiaľ)".
    // Zadanie `plany/zadanie-assnif-2026-09-24.md` §2. Nahrádza plán výletu, ktorý je v sklade.
    id: 'wish',
    labelKey: 'pack.addTrip.entry.kind.wish.title',
    labelFallback: 'Add a TRIPWISH',
    hintKey: 'pack.addTrip.entry.kind.wish.text',
    hintFallback: 'A place you want to go',
    icon: { kind: 'panel' },
    place: 'VON',
    needs: 'bod',
    target: { kind: 'handler', id: 'addEntry.wish' },
    back: 'origin',
    lands: 'wish_pins · mapa',
    state: 'live',
    panel: true,
    note: 'AINUBIS vedie: miesto → druh → kedy → popis → PRIPNÚŤ. Chcem tiež = kópia, nie väzba.',
  },
  {
    // SNIFFER (Matej 25. 9. 2026: „v + môže byť ‚otvoriť sniffer' a otvorí swajp").
    // 🔴 VÝNIMKA z lock §8.1 („do registra `+` nepribúda NIČ") — Matej ju dal s tým lockom
    //    pred sebou, lock je doplnený. Nevzniká objekt, len vchod: routa, nie handler.
    id: 'sniffer',
    labelKey: APP_NEW ? 'pack.addTrip.entry.kind.sniffer.titleApp' : 'pack.addTrip.entry.kind.sniffer.title',
    labelFallback: APP_NEW ? 'Open sniffer' : 'Open SNIFFER',
    icon: { kind: 'panel' },
    place: 'VON',
    needs: 'pes',
    target: { kind: 'route', path: '/pack/sniffer' },
    back: 'origin',
    lands: '/pack/sniffer · swipe',
    state: 'live',
    panel: true,
    note: 'Vchod, nie objekt — zhoda sa nevytvára, vzniká z dvoch swipov. Za BUDDY_LIVE.',
  },
  {
    id: 'note',
    labelKey: 'pack.addTrip.entry.kind.note.title',
    labelFallback: 'Quick note',
    hintKey: 'pack.addTrip.entry.kind.note.text',
    hintFallback: 'What the pack should know here',
    icon: { kind: 'panel' },
    place: 'VON',
    needs: 'bod',
    target: { kind: 'handler', id: 'addEntry.note' },
    back: 'origin',
    lands: 'map_notes',
    state: 'live',
    panel: true,
    // ⚠️ V SK sa to volá „Rýchly odkaz", NIE „značka" (sk.ts, ten istý kľúč). V textoch
    //    používaj TO slovo — „značka" je geometria na mape, nie vec, ktorú človek pridáva.
    note: 'Poradie „najprv čo, potom kde": panel sa zavrie a človek ukáže bod na odkrytej mape.',
  },
  {
    id: 'event',
    labelKey: APP_NEW ? 'pack.addTrip.entry.kind.event.titleApp' : 'pack.addTrip.entry.kind.event.title',
    labelFallback: 'EVENT',
    hintKey: 'pack.addTrip.entry.kind.event.text',
    hintFallback: 'Something happening on a date',
    icon: { kind: 'panel' },
    place: 'VON',
    needs: 'bod',
    target: { kind: 'handler', id: 'addEntry.event' },
    back: 'origin',
    lands: 'events',
    state: 'live',
    panel: true,
  },
  {
    id: 'service',
    labelKey: 'pack.addTrip.entry.kind.service.title',
    labelFallback: 'SERVICE',
    hintKey: 'pack.addTrip.entry.kind.service.text',
    hintFallback: 'Someone who helps you and your dog',
    // ⚠️ Emoji vyberá panel. Nákres kreslil 🏠, ale to je v appke obsadené štyrikrát
    //    (kalendár „deň bez seba", mapová značka, profil) — panel preto nesie 🛎️.
    icon: { kind: 'panel' },
    place: 'VON',
    needs: 'bod',
    target: { kind: 'handler', id: 'addEntry.service' },
    back: 'origin',
    lands: 'vrstva mapy',
    state: 'pripravene',
    soon: '2026-12',
    panel: true,
    gh: 63,
    // ⚠️ `service` JE v `type Kind` (AddTripEntry.tsx:44) a MÁ i18n, ale NIE JE v `AddChoice`
    //    — panel ho teda dnes vie pomenovať a nevie vrátiť. To je celá práca issue #63.
    // ⚠️ A NEVRACAJ HO AKO `disabled` DLAŽDICU. Presne tak tu stál do 6. 8. 2026 a Matej ho
    //    dal von: pri troch dlaždiciach mu flex-wrap dal celú šírku, takže vizuálne najväčší
    //    prvok panela bol mŕtvy. Dnešný štítok „čoskoro · december 2026" NIE JE to isté —
    //    zošedené tlačidlo mlčalo, štítok povie, kedy to príde (Matej 21. 9. 2026).
    note: 'Vracia sa so štítkom termínu, nie ako nemá zošedená dlaždica.',
  },
  {
    // BAZAAR (12. 12. 2026, zadanie `plany/bazaar-2026-12-12.md`): „Pridať ponuku“ — tok má vlastnú routu (kôš 3), takže `route`, nie handler.
    // Len DEV (`BAZAAR_ON`). Bez 100 % DOG ID sprievodca ukáže pozvánku dokončiť DOG ID (DB to vynúti `bazaar_can_post()`).
    id: 'bazaar',
    labelKey: 'pack.bazaar.add',
    labelFallback: 'Add an offer',
    icon: { kind: 'panel' },
    place: 'VON',
    needs: 'nic',
    target: { kind: 'route', path: '/pack/bazaar/new' },
    back: 'origin',
    lands: 'bazaar_listings → rovina BAZAAR vo VON, mapa, FEED',
    state: 'live',
    panel: BAZAAR_ON,
    note: 'Obchod je vrstva, nie tab (lock §2.1). Do VON panela len pod `BAZAAR_ON`.',
  },
  {
    // MARKET · „Hľadám“ (13. 12. 2026): druhá položka panela v rovine Market — ten istý sprievodca s typom `wanted`.
    id: 'bazaarWanted',
    labelKey: 'pack.bazaar.addWanted',
    labelFallback: 'I am looking for…',
    icon: { kind: 'panel' },
    place: 'VON',
    needs: 'nic',
    target: { kind: 'route', path: '/pack/bazaar/new?wanted=1' },
    back: 'origin',
    lands: 'bazaar_listings (offer_type wanted)',
    state: 'live',
    panel: BAZAAR_ON,
  },
  {
    id: 'article',
    labelKey: 'pack.create.article.title',
    // 🔤 PRÍBEH, nie článok (Matej 22. 9. 2026). Meno je jeho vlastné slovo: *„ten kto ju
    //    prejde ako prvý, JEHO PRÍBEH bude zapísaný ako prvý"*. Predtým tu stálo „Trail
    //    article" / SK „Článok k výletu" — a to je redakčné slovo pre vec, ktorá je osobná
    //    kronika chodca. Matej sa naň sám spýtal: *„čo znamená článok trasy? to je hlúposť
    //    nie?"*. `id: 'article'` sa NEMENÍ — je to identifikátor, nie text.
    labelFallback: 'Trail story',
    icon: { kind: 'panel' },
    place: 'VON',
    needs: 'trasa',
    target: { kind: 'handler', id: 'trip.article' },
    back: 'origin',
    lands: 'príbeh cesty',
    state: 'pripravene',
    soon: '2026-12',
    panel: false,
    gh: 61,
    // Nezačína sa z lišty: potrebuje UŽ PREJDENÚ trasu. Vchod je moment, keď človek označí
    // „prešiel som" (`trip_walked`) — nie panel `+`. Matej 22. 9. 2026: *„nebude v + ponuke,
    // nie je to tak častá vec, človek ju môže pridať priamo po prejdení odysey"*.
    // ⚠️ POD ODYSEOU JE KRONIKA, NIE DENNÍK: po JEDNOM príbehu od každého, kto ju prešiel,
    //    zoradené podľa toho, KTO PRVÝ (`walked_at`), a prvý ostáva prvý navždy.
    //    Návrh: `plany/nakres-odysea-zapisy-2026-09-22.html`, zadanie tamže §5. Issue #61.
    note: 'Vchod je „prešiel som", nie panel `+`. Preto `panel: false`, nie „ešte nie".',
  },

  // ── JA ────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'post',
    labelKey: APP_NEW ? 'pack.create.post.titleApp' : 'pack.create.post.title',
    labelFallback: APP_NEW ? 'Add a post' : 'Post',
    hintKey: 'pack.create.post.hint',
    hintFallback: 'photo + text + tags',
    icon: { kind: 'panel' },
    place: 'JA',
    needs: 'nic',
    target: { kind: 'handler', id: 'feed.post' },
    back: 'origin',
    lands: 'posts (štítok post) → profil JA, karta VŠETKO',
    // ✅ `live` OD 23. 10. 2026 — tvorba z profilu JA (`profile/MeCompose.tsx`). Matej: *„akčné
    //    tlačítko = pridať príspevok, story, album, zápisku"*. FEED ich neskôr len prečíta.
    state: 'live',
    panel: true,
    // ⚠️ PRÍSPEVOK NEMÁ TYP, MÁ ŠTÍTKY (lock: zbierka, inzerát, rada…). Nový feed = nový
    //    štítok, nie nová tabuľka a nie nový riadok v tomto registri.
    // ⚠️ 📝 je Matejov výber z registra značiek (21. 9.) a vie o druhej zrážke — to isté
    //    emoji nesie čip „poznámka" v denníku. PRÍSPEVOK je 12/2026, takže nehorí.
    note: 'Do 23. 10. 2026 čakal na feed (DOMOV, 12/2026). Odvtedy sa tvorí z profilu JA; FEED ho len prečíta.',
  },
  {
    id: 'story',
    labelKey: 'pack.create.story.title',
    labelFallback: 'Story',
    icon: { kind: 'panel' },
    place: 'JA',
    needs: 'nic',
    target: { kind: 'handler', id: 'feed.story' },
    back: 'origin',
    lands: 'posts (štítok moment, 24 h) → prstenec na fotke v profile JA',
    state: 'live',
    panel: STORIES_ON,
    note: 'Štítok `moment`, nie `story` — `story` je príbeh z cesty s unikátnym indexom na trasu.',
  },
  {
    id: 'album',
    labelKey: 'pack.create.album.title',
    labelFallback: 'Album',
    icon: { kind: 'panel' },
    place: 'JA',
    needs: 'nic',
    target: { kind: 'handler', id: 'feed.album' },
    back: 'origin',
    lands: 'posts (štítok album) → profil JA, karta ALBUMY',
    state: 'live',
    panel: ALBUMS_ON,
  },
  {
    id: 'diary',
    labelKey: 'pack.create.diary.title',
    labelFallback: 'Diary entry',
    hintKey: 'pack.create.diary.hint',
    hintFallback: 'note · weight · health · milestone',
    icon: { kind: 'panel' },
    place: 'JA',
    needs: 'pes',
    target: { kind: 'handler', id: 'diary.write' },
    back: 'origin',
    lands: 'dog_events → kalendár',
    // ✅ `live` OD 21. 9. 2026 (KROK 5, commity `0668a53`, `c927542`). Do vtedy tu stálo
    //    `pripravene` s poznámkou „chýba jedine obrazovka, ktorá pisateľa zavolá" —
    //    tá obrazovka je `diary/DiaryEntry.tsx` a má dva vchody: dlaždica DENNÍK na
    //    `/pack/dogs` a popup dňa v kalendári. Tretí vchod je odteraz panel `+`.
    // ⚠️ TOTO JE TEN JEDEN RIADOK, o ktorom hovorí `isReady`: preklopením `state` sa
    //    položka objavila na svojom mieste (JA) aj na DOMOVE naraz, bez editácie panela.
    state: 'live',
    // 🆕 31. 10. 2026 (audit appky): z panela `+` ODIŠIEL — Matej 30. 10.: *„pri cta tlačítku zmizne
    //    'do denníka' lebo sme to vyriešili len zápisom"*. Text zo „Zapíš dnešok" padá do `dog_events`
    //    ako `diary.note`, takže denník sa píše cez zápis. Okno `DiaryEntry` ostáva (Kronika, kalendár).
    panel: false,
    // ⚠️ BEZ `soon` — termín sa MAŽE, keď obrazovka pribudne. Tu nikdy nebol (denník bol
    //    KROK 5 tohto bloku, nie ohlásená vlna), takže niet čo mazať.
    // 🔴 HISTORICKÁ POZNÁMKA K PORADIU PRÁCE: kým denník nebol hotový, mal panel na JA
    //    jedinú položku (fotka) — a jediná položka je zakázaná. Preto išiel KROK 5 PRED
    //    KROK 4. Dnes má JA dve vlastné položky a fallback na repertoár DOMOVA zhasol sám.
    note: 'Minulý dátum = zápis do denníka · budúci = plán a ukáže sa v kalendári. Rozhoduje dátum v toku, nie druhá dlaždica.',
  },
  {
    id: 'photo',
    labelKey: 'pack.create.photo.title',
    labelFallback: 'Photo',
    icon: { kind: 'panel' },
    place: 'JA',
    needs: 'pes',
    target: { kind: 'handler', id: 'diary.photo' },
    back: 'origin',
    lands: 'dog_events (príloha zápisu)',
    // ✅ `live` OD 21. 9. 2026 spolu s denníkom — je to TEN ISTÝ formulár otvorený pri
    //    fotke (`DiaryEntry` s `mode='photo'`, otvorí systémový výber hneď), nie druhá
    //    obrazovka. Adresa ide do `dog_events.value.photo` a popup dňa ju kreslí.
    state: 'live',
    // ⚠️ Z PANELA ODIŠLA 23. 10. 2026 — Matej vymenoval na JA štyri veci (príspevok, story, album,
    //    zápiska). Fotka do denníka ostáva dostupná v samotnom zápise.
    panel: false,
    // 🔴 §2 NÁKRESU JEJ DALO „✅ hotové" A TO JE CHYBA V PODKLADE (premerané 21. 9. 2026,
    //    Matej: „fotka? to nemáme vyriešené ešte"). Fotka psa NEMÁ KAM PRISTÁŤ:
    //      · tabuľka `dog_photos` ani `dog_gallery` v repe NEEXISTUJE
    //      · `profile/DogGallery.tsx` nie je galéria fotiek — je to accordion psej KARTY
    //        (BIO + tagy), meno klame
    //      · upload fotky v `/pack` žije JEDINE vo výletoch (`AddTripLog.tsx`,
    //        `TripEditPanel.tsx`), nie pri psovi
    //    Dôsledok: JA nemá ani JEDNU hotovú položku — preto fallback v `panelFor`.
    //
    // ⚠️ FOTKA NIE JE SAMOSTATNÉ ÚLOŽISKO A NEZAKLADÁ SA JEJ ŽIADNE. Je to DRUHÝ VCHOD do
    //    toho istého zápisu do denníka — človek pridáva udalosť, nie priečinok. URL ide do
    //    `dog_events.value` (je to `jsonb`), takže nepribudne piate miesto na údaje o psovi
    //    (CLAUDE.md, identita používateľa). Preto ju rieši KROK 5 spolu s denníkom a preto
    //    nemá `soon`: je to práca tohto bloku, nie ohlásená vlna.
  },

  // ── DOMOV ─────────────────────────────────────────────────────────────────────────────────

  // ── AINUBIS ───────────────────────────────────────────────────────────────────────────────
  {
    id: 'chat',
    labelKey: 'pack.create.chat.title',
    labelFallback: 'New conversation',
    icon: { kind: 'panel' },
    place: 'AINUBIS',
    needs: 'nic',
    target: { kind: 'handler', id: 'ainubis.chat' },
    back: 'origin',
    lands: 'vlákno + história',
    state: 'live',
    panel: true,
    // `openAinubis()` z `lib/ainubisBus.ts` — bus sa NERUŠÍ ani po tom, čo má AINUBIS vlastnú
    // routu `/pack/ainubis`. Volajú ho `Gateways.tsx`, `MapCoach.tsx`, `packDockMedal.tsx`
    // aj dlaždica v kostre (`PackAinubis.tsx:214`).
  },
  {
    // POKRAČUJ V PODCASTE (Matej 26. 10. 2026: „zapísať, chat a pokračuj v podcaste… 1/xy"). Číslo N/M
    // pripisuje panel z `getPodcastNext()` (lib/ainubisBus.ts); keď nie je čo počúvať, položka zmizne.
    id: 'podcast',
    labelKey: 'pack.create.podcast.title',
    labelFallback: 'Continue the podcast',
    icon: { kind: 'panel' },
    place: 'AINUBIS',
    needs: 'nic',
    target: { kind: 'route', path: '/pack/ainubis?listen=1' },
    back: 'origin',
    lands: 'prehrávač prvého nevypočutého podcastu (zvitky VAULTu)',
    state: 'live',
    panel: true,
  },
  {
    id: 'brain',
    labelKey: 'pack.create.brain.title',
    labelFallback: 'Add to the brain',
    hintKey: 'pack.create.brain.hint',
    hintFallback: 'finding · link · book · video',
    icon: { kind: 'panel' },
    place: 'AINUBIS',
    needs: 'nic',
    target: { kind: 'handler', id: 'ainubis.brain' },
    back: 'origin',
    lands: 'mozog + pečať',
    state: 'pripravene',
    soon: '2026-11',
    panel: true,
    // ⚠️ V APPKE SÚ DVE `+` A NIKDY NESMÚ VYZERAŤ ROVNAKO: kotúč v lište = „pridávam do
    //    svojho života" · `+` pri písacom poli AINUBISA = „pridávam do mozgu". Tento riadok
    //    je ten druhý — do panela chrbtice patrí len preto, že režim VAULT lištu MÁ.
  },
  {
    id: 'board',
    labelKey: 'pack.create.board.title',
    labelFallback: 'Ask the pack',
    icon: { kind: 'panel' },
    place: 'AINUBIS',
    needs: 'nic',
    target: { kind: 'handler', id: 'ainubis.board' },
    back: 'origin',
    lands: 'nástenka svorky',
    state: 'pripravene',
    soon: '2026-11',
    panel: true,
    note: 'Spýtaj sa svorky, nie AI — to je celý rozdiel voči `chat` a jediný dôvod, prečo sú to dva riadky.',
  },

  // ── GLOBÁL ────────────────────────────────────────────────────────────────────────────────
  // ⚠️ GLOBÁL NIE JE TAB A PANEL `+` HO NEPONÚKA. Správy sú v hornom páse a sú dostupné
  //    z každej obrazovky — keby viseli aj v `+`, bol by to druhý vchod do veci, ktorá
  //    žiadny druhý vchod nepotrebuje, a `+` by prestal znamenať „pridávam do svojho života".
  {
    id: 'dm',
    labelKey: 'pack.create.dm.title',
    labelFallback: 'Message',
    icon: { kind: 'panel' },
    place: 'GLOBAL',
    needs: 'clovek',
    target: { kind: 'handler', id: 'messaging.dm' },
    back: 'origin',
    lands: 'overlay schránky',
    state: 'live',
    panel: false,
    // `emitOpenThread()` / `emitOpenInbox()` z `messaging/openBridge.ts`.
  },
  {
    id: 'group',
    labelKey: 'pack.create.group.title',
    labelFallback: 'Group chat',
    icon: { kind: 'panel' },
    place: 'GLOBAL',
    needs: 'ludia',
    target: { kind: 'handler', id: 'messaging.group' },
    back: 'origin',
    lands: 'overlay schránky',
    state: 'pripravene',
    panel: false,
    gh: 62,
  },
];

// ⚠️ OTVORENÉ — NEDOPLNENÉ ZÁMERNE. §3 nákresu kreslí v paneli miesta JA tretiu dlaždicu
// „NOVÝ PES (ďalší heroglyf)", ale v §2 registri TAKÝ OBJEKT NIE JE. Zadanie hovorí
// „prepíš trinásť objektov odtiaľ, nevymýšľaj nové", takže sa sem nedopisuje. Rozdiel je
// vecný, nie formálny: nový pes je PLATENÝ vstup (€11 heroglyf), teda tok cez Stripe —
// nie zápis do svorky. Panel JA má preto dnes dve položky, nie tri.
// → rozhodnutie pre Mateja: patrí platený vchod do `+`, alebo ostáva na `/pack/dogs`?
export const MIMO_REGISTRA = ['novy-pes'] as const;

// ── ODVODENIE: ČO PONÚKA `+` NA MIESTE ──────────────────────────────────────────────────────
// 🔴 ODVODZUJ, NEOPISUJ. Ručný zoznam „čo je na ktorom mieste" by zostarol ticho — pri
//    pridanom objekte by sa nikde nezasvietilo načerveno, len by v paneli chýbal.

/**
 * Dá sa to dnes naozaj vytvoriť?
 *
 * 🔴 PANEL UKAZUJE LEN HOTOVÉ (Matej 21. 9. 2026: „je ich tam 10, ale viacero z nich nie je
 *    ready, takže tam daj len tie, ktoré sú relevantné"). Register nesie všetkých trinásť —
 *    to je jeho úloha, lebo je to zoznam toho, čo v appke VZNIKÁ, nie zoznam dlaždíc. Panel
 *    z neho berie prienik s tým, čo má obrazovku.
 *
 * ⚠️ POLOŽKA SA DO PANELA DOSTÁVA PREKLOPENÍM `state` NA `live`, NIE EDITÁCIOU PANELA.
 *    Keď dorobíš obrazovku (denník, #61, #63, feed, mozog, nástenka), zmeníš JEDEN riadok
 *    registra a položka sa objaví všade naraz — na svojom mieste aj na DOMOVE. Keby sa
 *    zoznamy písali ručne, pribudla by na jednom mieste a na druhom by chýbala.
 *
 * ⚠️ A NEVRACAJ ROZROBENÉ AKO ZOŠEDENÚ DLAŽDICU BEZ TERMÍNU. Presne tak tu stál `service`
 *    do 6. 8. 2026 a Matej ho dal von: vizuálne najväčší prvok panela bol mŕtvy.
 *    Rozdiel oproti „čoskoro" nižšie je v tom, či dlaždica niečo POVIE — `service` bola
 *    zošedené tlačidlo bez vysvetlenia, „čoskoro NOVEMBER" je veta.
 */
export function isReady(o: CreateObject): boolean {
  return o.panel && o.state === 'live';
}

/**
 * Ohlásené, ešte nehotové — dlaždica so štítkom „čoskoro", bez kliku.
 *
 * 🔴 PANEL NESMIE MAŤ JEDINÚ POLOŽKU (Matej 21. 9. 2026: „nesmie byť len jedna položka,
 *    dáme tam čoskoro, lebo chat aj nástenka či znalosť príde v ďalšej aktualizácii —
 *    november"). Menu s jednou dlaždicou je krok navyše pred akciou, ktorá sa mohla stať
 *    rovno. AINUBIS mal dnes jednu (chat) a JA jednu (fotka) — obe sa dopĺňajú tým, čo je
 *    ohlásené, nie tým, čo sa vymyslí.
 *
 * ⚠️ NIE JE TO ZRUŠENIE PRAVIDLA HOTOVOSTI, JE TO JEHO DRUHÁ POLOVICA. Matej povedal oboje
 *    v ten istý deň a neodporuje si to: *„daj tam len tie, ktoré sú relevantné"* (21. 9.)
 *    vyhadzuje z panela veci BEZ TERMÍNU · *„dáme tam čoskoro"* (21. 9., neskôr) vracia tie
 *    S TERMÍNOM. Rozhoduje teda pole `soon`, nie odhad, čo je „blízko".
 *
 * ⚠️ TERMÍN SA NEVYMÝŠĽA. Keď obrazovka pribudne, prehodí sa `state` na `live` a `soon` sa
 *    ZMAŽE — inak by v appke stálo „čoskoro" nad vecou, ktorá už funguje. Keď termín
 *    padne, opraví sa tu, nie v paneli.
 */
export function isSoon(o: CreateObject): boolean {
  return o.panel && o.state !== 'live' && !!o.soon;
}

/**
 * Objekty jedného miesta, ktoré panel vykresľuje: hotové + ohlásené („čoskoro").
 * V poradí registra — hotové a ohlásené sa NEPREHADZUJÚ do dvoch skupín, lebo poradie
 * nesie význam miesta, nie stav práce. Štítok odlíši stav, poradie nie.
 */
export function createFor(place: CreatePlace): CreateObject[] {
  // ⛔ „ČOSKORO" V PANELI ZRUŠENÉ 3. 10. 2026. Matej nad štítkom 12/2026 pri SLUŽBE: *„daj to
  //    celkom preč — ak to pridáme, bude to tam"*. Prebíja jeho vetu z 21. 9. *„dáme tam
  //    čoskoro"* (lock architektúra-pack §1.1.1). Panel ukazuje LEN to, čo funguje; pole
  //    `soon` v registri ostáva ako údaj o termíne (nástenka, diagnostika), panel ho nečíta.
  return CREATE_OBJECTS.filter((o) => o.place === place && isReady(o));
}

/**
 * Všetko, čo tomu miestu PATRÍ — aj nehotové. Na diagnostiku, nástenku behu a na otázku
 * „čo tu raz pribudne". Panel sa pýta `createFor`, nie tohto.
 */
export function createAll(place: CreatePlace): CreateObject[] {
  return CREATE_OBJECTS.filter((o) => o.place === place);
}

/**
 * Obsah panela na danom mieste, zoskupený.
 *
 * DOMOV nemá kontext, tak dostáva CELÝ repertoár zoskupený podľa miesta (§1.3 rozhodnutia:
 * „DOMOV má celý repertoár, ostatné miesta svoj výrez"). Vlastný objekt DOMOVA ide prvý
 * a bez hlavičky — hlavička nad jedinou skupinou, v ktorej človek práve stojí, nehovorí nič.
 *
 * ⚠️ „Celý repertoár" znamená VŠETKO HOTOVÉ, nie všetkých trinásť. §3 nákresu kreslí na
 *    DOMOVE päť dlaždíc a vyšlo to nachystane: presne toľko ich dnes má obrazovku. Keď
 *    pribudne denník a feed, panel narastie sám — bez zásahu sem.
 */
// 🔴 DOMOV UKAZUJE LEN ŠTYRI VECI (Matej 26. 9. 2026, audit pred launchom): *„z ponuky,
//    ktorá tam je teraz, daj všetko čo nie je aktuálne preč — nechaj na homepage len: Zapíš
//    výlet, Pridaj tripwish, Sniffuj, Do denníka (nič viac)"*. Prebíja to „DOMOV má celý
//    repertoár" z 21. 9. — celý repertoár mal 12 riadkov a štyri z nich „čoskoro".
// ⚠️ Je to VÝBER, nie druhý register: stav, text aj cieľ ostávajú v `CREATE_OBJECTS`.
//    Položka, ktorá prestane byť hotová (`isReady`), z panela zmizne aj odtiaľto.
// ⚠️ Poradie je Matejovo, nie poradie registra. Hlavičky skupín tu nie sú — štyri riadky
//    ich nepotrebujú. Ostatné miesta (VON, JA, AINUBIS) svoj výrez nezmenili.
// 🆕 23. 10. 2026: na čelo pribudla piata — „Zapíš dnešok" (DEVOTION), Matej: *„zapíš devotion by malo
//    byť všade"*. Novší pokyn rozširuje „len štyri" z 26. 9.; ostatné štyri ostávajú v jeho poradí.
// 🆕 24. 10. 2026 (TEST_BUILD, FEED 1.0): Matej OK → DOMOV = Príspevok · Story · Zapíš výlet · Do denníka.
//    TRIPWISH a Sniffuj z DOMOVA odišli — žijú v paneli VON (`place: 'VON'`), kam patria odjakživa.
//    „Zapíš dnešok" ostáva na čele (23. 10. „zapíš devotion by malo byť všade") — Matej ho v zozname z 24. 10.
//    nespomenul, takže ho NEZRUŠUJEM potichu; ak ho tam nechce, stačí vyhodiť 'devotion' z poľa nižšie.
//    Mimo TEST_BUILD (členovia, dogypt.com) ostáva zoznam z 23. 10. bajt po bajte.
// 🆕 31. 10. 2026 (audit appky): appka (`APP_NEW`) dostáva nový zoznam bez „Do denníka" (viď objekt `diary`).
//    Web dogypt.com mimo TEST_BUILD ostáva bajt po bajte.
// 🆕 1. 11. 2026 Matej: DOMOV = zapísať deň · príspevok · výlet · „vysniffuj parťáka"; Story je zrušený (`STORIES_ON`).
export const DOMOV_PANEL: readonly CreateId[] = APP_NEW
  ? ['devotion', 'post', 'trip', 'sniffer']
  : ['devotion', 'trip', 'wish', 'sniffer', 'diary'];

// 🪪 JA MÁ VLASTNÝ VÝREZ (31. 10. 2026). Po odchode denníka z panela mal JA len devotion + príspevok,
//    teda < 3, a fallback by mu ticho ukázal repertoár DOMOVA. Zápis a príspevok sú presne to,
//    čo človek robí „u seba" — výlet patrí VON.
export const JA_PANEL: readonly CreateId[] = ['devotion', 'post', 'story'];

// 🤖 AINUBIS MÁ VLASTNÝ VÝREZ. Dovtedy mal z hotových položiek len rozhovor + devotion, teda < 3,
//    a fallback nižšie mu ukázal repertoár DOMOVA — rozhovor v ňom chýbal úplne.
//    26. 10. ráno (nakres-cta 2A): Nový rozhovor · Zapíš dnešok · Do denníka.
//    26. 10. večer Matej: *„dal by som zapísať, chat a pokračuj v podcaste… 1/xy"* — denník z AINUBISa odišiel.
//    Podcast sa ukáže len keď je čo počúvať (`getPodcastNext`).
export const AINUBIS_PANEL: readonly CreateId[] = ['devotion', 'chat', 'podcast'];

// 🌍 VON V APPKE (Matej 1. 11. 2026: *„pri VON by som dal preč zapísať dnešok aj sniffer"*). Prebíja „devotion všade" z 23. 10.
//    len na tomto mieste; sniffer sa dostane cez DOMOV. Web ostáva na fallbacku nižšie.
export const VON_PANEL: readonly CreateId[] = BAZAAR_ON ? ['trip', 'wish', 'note', 'event', 'bazaar'] : ['trip', 'wish', 'note', 'event'];

export function panelFor(place: CreatePlace): Array<{ group: CreatePlace | null; items: CreateObject[] }> {
  if (place === 'VON' && APP_NEW) {
    // Prvá položka podľa ROVINY (Matej 13. 12. 2026: *„ak som na markete, prvá položka v akčnom tlačidle by mala byť pridať ponuku“*).
    // Rovinu nesie adresa `?plane=` (do 13. 12. `?rovina=`) — PackMap ju tam zapisuje pri prepnutí.
    const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const plane = q?.get('plane') ?? (q?.get('rovina') === 'bazaar' ? 'market' : q?.get('rovina') ?? null);
    // 13. 12. večer (Matej: *„ak je človek na markete, budú tam len možnosti týkajúce sa marketu… pridať výlet sa bude dať len na výlete… uprac to“*):
    // každá rovina má VLASTNÝ panel, nie spoločný zoznam s inou prvou položkou.
    const order: readonly CreateId[] = !BAZAAR_ON ? VON_PANEL
      : plane === 'market' ? ['bazaar', 'bazaarWanted']
      : plane === 'events' ? ['event', 'note']
      : ['trip', 'wish', 'note'];
    const items = order
      .map((id) => CREATE_OBJECTS.find((o) => o.id === id))
      .filter((o): o is CreateObject => !!o && isReady(o));
    if (items.length >= 2) return [{ group: null, items }];
  }
  if (place === 'AINUBIS') {
    const items = AINUBIS_PANEL
      .map((id) => CREATE_OBJECTS.find((o) => o.id === id))
      .filter((o): o is CreateObject => !!o && isReady(o) && (o.id !== 'podcast' || getPodcastNext() != null));
    if (items.length >= 2) return [{ group: null, items }];
  }
  if (place === 'JA' && APP_NEW) {
    const items = JA_PANEL
      .map((id) => CREATE_OBJECTS.find((o) => o.id === id))
      .filter((o): o is CreateObject => !!o && isReady(o));
    if (items.length >= 2) return [{ group: null, items }];
  }
  if (place === 'DOMOV') {
    const items = DOMOV_PANEL
      .map((id) => CREATE_OBJECTS.find((o) => o.id === id))
      .filter((o): o is CreateObject => !!o && isReady(o));
    return [{ group: null, items }];
  }
  {
    // DEVOTION je na čele panela KAŽDÉHO miesta (viď objekt `devotion` hore).
    const dv = CREATE_OBJECTS.find((o) => o.id === 'devotion');
    const items = [...(dv && isReady(dv) ? [dv] : []), ...createFor(place).filter((o) => o.id !== 'devotion')];
    // 🔴 MIESTO BEZ DVOCH VLASTNÝCH POLOŽIEK UKÁŽE REPERTOÁR DOMOVA (Matej 21. 9. 2026:
    //    „alebo tam dať to, čo je na homepage (zatiaľ)"). Panel tak nikdy nie je prázdny
    //    ani jednopoložkový a NIČ SA NEVYMÝŠĽA — človek dostane zoznam, ktorý v appke už
    //    je. Keď miesto svoje dve položky dostane, fallback zhasne sám, bez zásahu sem.
    // ⚠️ Prah je DVA, nie jeden: menu s jedinou dlaždicou je krok navyše pred akciou,
    //    ktorá sa mohla stať rovno.
    if (items.length >= 3) return [{ group: null, items }];   // 3 = devotion + dve vlastné
    return panelFor('DOMOV');
  }
}

// ── REGISTER `ROUTA → MIESTO` ───────────────────────────────────────────────────────────────
// 🔴 PANEL SA NESMIE PÝTAŤ STRÁNKY, NA KTOROM MIESTE STOJÍ. Lišta je jedna a mountujú si ju
//    ŠTYRI povrchy (`PackLayout`, `PackMap`, `PackTriplist`, `PackTripArticle`) — keby si
//    každý posielal vlastné `place`, piaty povrch by ho raz zabudol poslať a `+` by na ňom
//    ticho ukázal repertoár DOMOVA. Rozhoduje preto CESTA, na jednom mieste.
//
// Je to ten istý vzor, akým už funguje šat stránky (`usePaperRoute` v `packTheme.ts`)
// a zaradenie obrazovky do koša (lock §3): register, nie otázka na stránku.
//
// ⚠️ PORADIE ROZHODUJE — prvá zhoda vyhráva. `/pack/dogs` musí stáť PRED holým `/pack`,
//    inak by ho prefix `/pack` zhltol a celá appka by bola DOMOV.
// ⚠️ CUDZÍ PROFIL (`/pack/u/:id`) NIE JE JA. JA znamená „môj pes a moje veci"; na cudzom
//    profile by `+` ponúkal zápis do denníka NIE TOMU psovi, na ktorého sa človek díva.
//    Padá preto na DOMOV, kde je celý repertoár a človek si miesto vyberie sám.
const PLACE_ROUTES: ReadonlyArray<[prefix: string, place: CreatePlace]> = [
  // VON — mapa a všetko, čo z nej rastie. `/pack/add/trip` je TÁ ISTÁ stránka ako `/pack/map`
  // (issue #35), takže by bolo zvláštne, keby na nej `+` ponúkal niečo iné.
  ['/pack/map', 'VON'],
  ['/pack/add', 'VON'],
  ['/pack/sniffer', 'VON'],   // SNIFFER (interne BUDDY) — rovina vo VON (lock §8.1; verejné meno v adrese, Matej 24. 9.)
  // AINUBIS — jedna adresa, ktorá rastie (kostra → VAULT → nástenka → zdroje).
  // V rovine CHAT lišta MIZNE (kôš 3), takže sa tam `+` nikoho nespýta.
  // 🚩 V ROVINE NÁSTENKA LIŠTA OSTÁVA (Matej 24. 9. 2026, voľba A1) a `+` sa teda
  //    spýta — dnes ponukou miesta AINUBIS („nový rozhovor"). Nástenka má vlastné
  //    zlaté CTA „napíš skúsenosť alebo problém", takže sú na obrazovke DVA plusy
  //    s rôznym významom. Čaká na Mateja: má `+` na nástenke ponúkať príspevok?
  ['/pack/ainubis', 'AINUBIS'],
  // JA — môj pes a moje veci.
  ['/pack/dogs', 'JA'],
  ['/pack/profile', 'JA'],
  ['/pack/nature', 'JA'],
  // DOMOV — hub a čokoľvek pod `/pack`, čo nemá vlastné miesto.
  ['/pack', 'DOMOV'],
];

/** Na ktorom mieste chrbtice stojí táto cesta. Volá to lišta, nie stránka. */
export function placeForRoute(pathname: string): CreatePlace {
  for (const [prefix, place] of PLACE_ROUTES) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) return place;
  }
  return 'DOMOV';
}

/**
 * Potrebuje tento objekt mapu?
 *
 * Nie je to zoznam id — odvodzuje sa z `place`, lebo mapa JE miesto VON. Ručný zoznam by
 * pri štvrtom mapovom objekte zostarol ticho.
 */
export function needsMap(o: CreateObject): boolean {
  return o.place === 'VON';
}

// ── PRAVIDLO NÁVRATU ────────────────────────────────────────────────────────────────────────
// `origin` cestuje v query parametri, nie v pamäti komponentu ani v `history.state`: tok
// výletu ide cez celú mapu a človek ho vie prerušiť obnovením stránky. Parameter prežije
// F5, zdieľaný odkaz aj návrat z platby; pamäť komponentu nie.
export const ORIGIN_PARAM = 'from';

/** Kam sa vraciame, keď `origin` chýba alebo je nedôveryhodný. */
export const ORIGIN_FALLBACK = '/pack';

/**
 * Je to adresa, na ktorú sa smieme vrátiť?
 *
 * ⚠️ Parameter z URL je CUDZÍ VSTUP. Bez tejto kontroly by `?from=https://…` spravil
 *    z návratu otvorené presmerovanie — a to na povrchu, kde je človek prihlásený.
 *    Pustíme výhradne vlastné `/pack…` cesty: jedna lomka na začiatku, nie dve
 *    (`//zle.tld` je pre prehliadač absolútna adresa), a žiadna schéma.
 */
export function isSafeOrigin(origin: string | null | undefined): boolean {
  if (!origin) return false;
  if (!origin.startsWith('/pack')) return false;
  if (origin.startsWith('//')) return false;
  if (origin.includes('\\')) return false;
  return true;
}

/** Pripne `origin` k ceste toku. Volá sa pri OTVORENÍ toku, nie pri uložení. */
export function withOrigin(path: string, origin: string): string {
  const safe = isSafeOrigin(origin) ? origin : ORIGIN_FALLBACK;
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}${ORIGIN_PARAM}=${encodeURIComponent(safe)}`;
}

/** Prečíta `origin` z `location.search`. */
export function readOrigin(search: string): string {
  const raw = new URLSearchParams(search).get(ORIGIN_PARAM);
  return isSafeOrigin(raw) ? (raw as string) : ORIGIN_FALLBACK;
}

/**
 * Kam ide človek po uložení. Jediná odpoveď je `origin` — viď `CreateBack`.
 *
 * ⚠️ NEOTVÁRAJ ULOŽENÝ OBJEKT. Prúžok „zapísané — ZOBRAZIŤ" je jediná cesta k nemu a klikne
 *    naň ten, kto tam ísť chce. Otvorenie objektu by bolo presne to, čo lock §4.2 zakazuje:
 *    akcia, ktorá odnesie človeka preč z miesta, kde je.
 */
export function returnTo(origin: string | null | undefined): string {
  return isSafeOrigin(origin) ? (origin as string) : ORIGIN_FALLBACK;
}

/** Objekt podľa id — na diagnostiku a na prúžok po uložení. */
export function createObject(id: CreateId): CreateObject | undefined {
  return CREATE_OBJECTS.find((o) => o.id === id);
}
