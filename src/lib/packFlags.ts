// ============================================================================
// PACK feature flags — LIVE (trimmed) vs DEV (full) split.
//
// DEV_FULL=false (default, incl. Lovable production build) → trimmed LIVE pack:
//   only profile + documents + Wall message are interactive; everything else
//   ships as "coming soon". This is what goes out to customers.
//
// DEV_FULL=true → the full backoffice, frozen in its current state. The full
//   code is NEVER deleted — it stays gated behind this flag so post-launch we
//   keep building from where we left off, not from scratch.
//
// Run the full dev version locally:   VITE_PACK_FULL=true npm run web
//
// ── FOUNDER VÝNIMKA NA PRODUKCII (2026-08-05) ───────────────────────────────
// `MapGate.tsx` (4.8.) odomkol founderovi ROUTY mapy, ale nie CHROME okolo nich —
// ten visí na tomto flagu. Dôsledok, na ktorý Matej narazil pri prvom teste na
// dogypt.com: mapa sa načítala, ale správy hlásili „coming soon"
// (`PackNotifications.tsx`) a chýbal avatar (desktopová identita žije v spodnom
// nave `PackLayout`, ktorý je celý za `DEV_FULL`). Testovať flow „ako to uvidí
// reálny člen" sa tak nedalo — polovica obrazovky bola vypnutá.
//
// Preto flag dostal druhú vetvu: prihlásený účet z FULL_PACK_EMAILS vidí plný
// pack aj v produkčnom builde. MapGate tým NEZANIKÁ — pri `DEV_FULL === true`
// vracia rovno `allowed`, takže sa obe brány zhodujú a routy naďalej gatuje on.
//
// ⚠️ Je to VIDITEĽNOSŤ, nie zámok. Kód je v bundli tak či tak (flag gatuje
//    obrazovku, nie chunk) → kto vie čítať JS, odomkne si to aj bez allowlistu.
//    Skutočnú ochranu dát drží RLS v Supabase, nie tento súbor.
//
// ⚠️ Vyhodnocuje sa RAZ pri načítaní modulu, synchronne z localStorage. Async
//    `getSession()` tu nejde: `DEV_FULL` číta 8 konzumentov ako modulovú
//    konštantu (PackLayout, PackNotifications, HeroCard, Pack, PackDogDetail,
//    routy v App.tsx) a prepisovať ich na hook by bola prestavba pol packu.
//    Cena: po ČERSTVOM prihlásení treba tvrdý reload — rieši Login.tsx.
//
// Zrušenie po flipe `DEV_FULL`: zmazať FULL_PACK_EMAILS a vetvu na konci súboru.
// ============================================================================
import { SUPABASE_URL, TEST_BUILD } from '@/lib/env';
import { HAS_STORE, IS_APP } from '@/lib/isApp';
import { ONBOARD_V2 } from '@/lib/flowMode';

/** Účty, ktoré vidia plný `/pack` aj v produkčnom builde. Prázdne pole = výnimka vypnutá. */
export const FULL_PACK_EMAILS = ['hekthorsk@gmail.com'];

export function isFullPackEmail(email?: string | null): boolean {
  if (!email) return false;
  return FULL_PACK_EMAILS.includes(email.trim().toLowerCase());
}

/**
 * Prečíta e-mail z uloženej Supabase session SYNCHRONNE (localStorage), bez čakania na
 * `getSession()`. Kľúč aj tvar hodnoty určuje supabase-js: `sb-<projectRef>-auth-token`,
 * obsah je JSON session, od v2.9 môže byť zabalený ako `base64-<payload>`. Ošetrené sú
 * oba tvary a čokoľvek neočakávané padne na `null` — výnimka sa nikdy nesmie zapnúť omylom.
 */
function sessionEmailFromStorage(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const ref = new URL(SUPABASE_URL).hostname.split('.')[0];
    const raw = localStorage.getItem(`sb-${ref}-auth-token`);
    if (!raw) return null;
    const json = raw.startsWith('base64-') ? atob(raw.slice('base64-'.length)) : raw;
    const parsed = JSON.parse(json) as { user?: { email?: string } } | null;
    return parsed?.user?.email ?? null;
  } catch {
    return null; // poškodený/nečitateľný záznam — správame sa ako neprihlásený
  }
}

/**
 * Je v prehliadači uložená Supabase session? SYNCHRONNE, bez supabase-js (perf fáza 2, 7. 10. 2026).
 * `/pack` bez nej presmeruje na prihlásenie SKÔR, než sa stiahne celá appka (1,4 MB) — tá by
 * to zistila až po stiahnutí (`usePackIdentity`) a presmerovala tam istá. Návrat z magic linku
 * (token/kód v adrese) sa počíta ako session — supabase-js ju z adresy ešte len vyrobí.
 */
export function hasStoredSessionOrAuthReturn(): boolean {
  if (typeof window === 'undefined') return true;
  if (/access_token|refresh_token|token_hash|[?&#]code=|error_description/.test(window.location.hash + window.location.search)) return true;
  try {
    const ref = new URL(SUPABASE_URL).hostname.split('.')[0];
    return !!localStorage.getItem(`sb-${ref}-auth-token`);
  } catch {
    return true; // bez localStorage nevieme — nech rozhodne appka ako doteraz
  }
}

// 🟢 FLIP 5. 10. 2026 (Matej: „iba /pack … potichu dať LIVE") — plný /pack pre všetkých členov.
export const DEV_FULL = true;

// ── PAWMATE — DVERE, KTORÉ ODOMKNE AŽ B8 ────────────────────────────────────
// Zadanie `plany/zadanie-clenovia-svorky-2026-09-12.md` §12.1: každá časť sa
// stavia ZA zamknuté dvere, takže sa dá nasadzovať na produkciu postupne
// a neviditeľne — člen vidí presne to, čo dnes: dvere s pilulkou ČOSKORO.
//
// 🔒 ODOMKNÚŤ SMIE LEN BEH B8, a len keď prejde test na dvoch telefónoch (F7).
// Poloodomknuté dvere sú horšie než zamknuté: člen pošle pozvánku, ktorá nedôjde.
// Odomknutie = prepnúť tu `false` na trvalo zapnuté, nie zásah v HeroCard.
//
// Lokálne zapnutie:  VITE_PAWMATE=true VITE_PACK_FULL=true npm run dev
//
// ⚠️ Ako `DEV_FULL` je to VIDITEĽNOSŤ, nie zámok — kód je v bundli tak či tak.
//    Skutočnú ochranu drží DB: `invite-pawmate` overuje, že volá MAJITEĽ
//    zaplateného psa, a všetky štyri RPC panela stoja na `is_dog_owner()`.
//
// ── DRUHÁ VETVA PRIBUDLA 15. 9. 2026 ────────────────────────────────────────
// Matej: *„publishni to do live ale neviditelne pre klientov a až pri launchi to
// pojde von aj pre klientov — pojdem si preklikať pawmate."*
//
// Samotný `VITE_PAWMATE` to neumožní: v produkčnom builde `.env.development`
// neplatí, takže dvere by boli zamknuté VŠETKÝM — aj Matejovi, ktorý si ich chce
// prejsť. Preto tá istá výnimka, akú má `DEV_FULL` o pár riadkov vyššie:
// prihlásený účet z `FULL_PACK_EMAILS` vidí pawmate aj na ostrej doméne.
//
// 🔴 NIE JE TO ODOMKNUTIE PODĽA B8 a lock tým neplatí za splnený — pre KLIENTA
// sa nemení nič, dvere mu ostávajú zamknuté s pilulkou ČOSKORO. B8 je stále to,
// čo `isFullPackEmail(...)` odtiaľto ODSTRÁNI a nechá zapnuté pre všetkých.
// 🟢 31. 10. 2026 — B8 PRE APPKU. Matej: *„pawmate je vlastne duplicita pawtnera … ked má právo bude vidno"* →
// *„ak to je ok funkčné a otestované tak pre všetkých v apke"*. V natívnej appke (`IS_APP`) ho má KAŽDÝ člen
// (K4 autor/dielo/odchod na LIVE 31. 10., `scripts/live/pawmate-k4-2026-10-31.sh`); web dogypt.com ostáva
// len zakladateľom. (Ráno 31. 10. tu stálo opačné rozhodnutie auditu „v appke skryť" — zrušené.)
// 🟢 27. 11. 2026 — B8 aj pre WEB: od FLIPu je web tá istá appka (APP_NEW) a karta Kazateľa PAWMATE sľubuje
// (Matej 27. 11.: *„všetko oprav … nech všetko funguje“*). Výnimka pre zakladateľov tým zaniká.
export const PAWMATE_LIVE: boolean = true;

// ── PODUJATIA — DVERE ZAMKNUTÉ, KÝM NA LIVE NIE JE SCHÉMA (2026-09-15) ──────
// 🟢 STAV K 5. 10. 2026: FRONTEND JE HOTOVÝ A ČÍTA AJ PÍŠE DB (vlna 2, 24.–25. 9., commit
//    58f2b136, `events/eventStore.ts` → 12 RPC z `20260925_events_v2.sql`). Text nižšie
//    o localStorage a „0 requestoch" je meranie z 15. 9. a UŽ NEPLATÍ — ostáva ako história.
//    Chýba už LEN schéma na LIVE: `flip.sh` krok 2b (schéma + cron `notify-events` +
//    allowlist *), krok 2 (funkcie) a krok 4 (`EVENTS_LIVE = true` až po 2b).
// Audit funkčnosti pred launchom (plany/audit-launch-2026-09-15/2-podujatia.md)
// našiel toto: formulár aj zoznam podujatí existujú a fungujú bezchybne, backend
// (event_series, event_editions, event_rsvps, event_comments + RLS + 2 RPC) je
// nasadený — ale LEN NA DEV. Frontend ho navyše nikdy nevolá: podujatie sa uloží
// do localStorage jedného prehliadača a tam skončí.
//
// Zmerané naživo, nie odhadnuté: pri odoslaní formulára odišlo 0 requestov na
// Supabase, event_series aj event_editions mali 0 riadkov pred aj po, a druhý účet
// v samostatnom prehliadači videl prázdny stav. Nefunguje teda ani zápis, ani
// nájdenie druhou stranou, ani RSVP, ani odhlásenie, ani zrušenie, ani notifikácia.
//
// 🔴 PREČO SA TO NEDÁ „RÝCHLO DOPOJIŤ": na produkcii pre podujatia NEEXISTUJE ANI
//    SCHÉMA — information_schema.tables vráti na lnzurwmdgvzlqhsbhrvi prázdno, kým
//    na DEV sú všetky štyri tabuľky. Migrácia 20260806_events.sql teda na LIVE nikdy
//    nebežala. Dopojenie frontendu bez nej by písalo do tabuliek, ktoré tam nie sú.
//
// ⚠️ Doteraz to nevadilo, lebo podujatia žijú vnútri /pack/map, a mapa je na LIVE
//    schovaná za DEV_FULL. Lenže LAUNCH = flip DEV_FULL na true, takže by sa odomkli
//    naraz s mapou — a člen by zakladal podujatia, ktoré nikto nikdy neuvidí. Presne
//    to sú tie „poloodomknuté dvere", pred ktorými varuje blok PAWMATE vyššie.
//
// Lokálne zapnutie:  VITE_EVENTS=true VITE_PACK_FULL=true npm run dev
// Odomknutie natrvalo = až keď (1) migrácia beží na LIVE a (2) frontend naozaj
// zapisuje do DB a druhá strana to vidí. Dovtedy false.
export const EVENTS_LIVE = true; // FLIP 5. 10. 2026 — schéma na LIVE (krok 2b)

// ── PLÁNOVANIE VÝLETOV — V SKLADE (Matej 24. 9. 2026) ───────────────────────
// „funkcia plánovania aktivít aj tripov je fajn ALE je to pre začínajúcu apku až moc
//  konkrétne — odložme to ako hotové riešenie do budúcna, teraz by som nechal iba LOG"
//
// Zadanie: `plany/zadanie-assnif-2026-09-24.md` §1. Namiesto plánu prídu PRIANIA na mape
// a BUDDY (interne ASSNIF). Podujatia sa NETÝKA — tie žijú ďalej.
//
// Čo tento prepínač skrýva: vidlicu „prešli sme to / ideme" pri pridaní výletu, výzvu
// k plánu a kartu plánovaného výletu na DOMOVE, pilulku „plánované" a partiu na mape,
// panel „idem" a partiu v článku výletu, žiadosti a OPEN TRIPS v tripliste.
//
// ⚠️ SKLAD, NIE ZMAZANIE. Kód, typy, i18n kľúče aj tabuľky (`user_trips`, `trip_requests`)
//    ostávajú — rovnaký precedens ako SERVICE dlaždica v `AddTripEntry.tsx`. Návrat = true.
// ⚠️ Už zapísané plány sa NEMAŽÚ ani neprepisujú; len sa prestanú ukazovať.
export const PLANNING_LIVE = false;

// PRIANIA 🎯 (BUDDY krok 2, 24.–26. 9. 2026). Migrácie `20260925_wish_pins.sql` +
// `20260926_wish_life.sql` bežia len na DEV — bez prepínača by `go-live` vyviezol dlaždicu,
// vrstvu aj upozornenia na LIVE, kde RPC neexistujú (404 na každej stránke /packu).
// Dev server ich má vždy (`.env.development` je mimo gitu — druhý PC by ich inak nevidel);
// produkčný build len s `VITE_WISHES=true`. Odomknutie = až s FLIPom.
export const WISHES_LIVE = true; // FLIP 5. 10. 2026

// SNIFFER (interne BUDDY, krok 3, 24. 9. 2026) — `/pack/sniffer`, brána do 100 % a nastavenia.
// Migrácia `20260927_buddy_settings.sql` beží len na DEV; ten istý dôvod ako pri prianiach.
// Produkčný build len s `VITE_BUDDY=true`. Odomknutie = až s FLIPom.
// ZÁMOK (Matej 26. 9.: „ide to von ale iba pre jeden účet — môj"): migrácie 0925–1003 sú
// od 26. 9. aj na LIVE a účet z FULL_PACK_EMAILS vidí SNIFFER aj v produkčnom builde.
// Toto je len VIDITEĽNOSŤ — ozajstný zámok je na serveri (`sniffer_gate`,
// `20261003_sniffer_zamok.sql`): kto nie je na zozname, SNIFFER nezapne.
// FLIP = `bash scripts/flip.sh --krok 2c` (server) + krok 4: `BUDDY_LIVE = true`.
export const BUDDY_LIVE = true; // FLIP 5. 10. 2026 — sniffer_gate.open_all (krok 2c)

// PRÍBEHY (stories, štítok `moment`) — VYPNUTÉ 25. 10. 2026. Matej: *„vieš čo príbehy zatiaľ vypnime…
// keď tak neskôr spustíme = fotka sa bude dať len vymeniť / bez + pridať príbeh"*. Kód ostáva; vypínač
// skryje každý vstup: ťuk na fotku a „+" na profile, obruč story, kartu PRÍBEHY, položku v paneli „+“
// a bublinu „Ty" v rade FEEDu. Zapnutie = `true` tu, nič iné.
export const STORIES_ON = false;

// ALBUMY (štítok `album`) — VYPNUTÉ 25. 10. 2026. Matej: *„zatiaľ nedáme ani albumy (až na požiadanie,
// nech netvoríme to, o čo nie je záujem)"*. Vypínač skryje položku v paneli „+“ a kartu ALBUMY na profile;
// staré albumy sa ukážu ako bežný príspevok v karte VŠETKO. Zapnutie = `true` tu.
export const ALBUMS_ON = false;

// ── NOVÁ APPKA DO OBCHODU (30. 10. 2026) ────────────────────────────────────────
// Audit `plany/audit-appka-2026-10-30/`: FEED, profil FLAT, odznaky, /dogs v2 a „Zapíš
// dnešok" svietili LEN za `TEST_BUILD` → build pre App Store by ukázal staré obrazovky.
// `APP_NEW` = test kanál (TEST_BUILD) ALEBO natívna appka. Web na dogypt.com ostáva,
// kým Matej neschváli prepnutie aj tam (LIVE web len so súhlasom). MISIA ostáva na
// TEST_BUILD — nemá ošetrené sumy v appke.
// 🗺️ VEREJNÁ MAPA `/map` (otvára ju planétka z webu /app v novej karte) nesie nový šat aj na webe — Matej 11. 11. 2026:
// „treba to upraviť do dnešnej podoby nového dizajnu apky“. Rozhoduje adresa pri NAČÍTANÍ karty, nie routa po nej.
const PUBLIC_MAP_TAB = typeof window !== 'undefined' && /^\/map(\/|$)/.test(window.location.pathname);
// FLIP 23. 11. 2026 — Matej: „daj von aj /pack nový tak ako máme v testovacej apke“ ⇒ nové obrazovky aj na webe dogypt.com.
// Návrat na starý web jedným riadkom: `TEST_BUILD || IS_APP || PUBLIC_MAP_TAB`.
export const APP_NEW: boolean = true;

// ── AINUBIS CHAT v2 (23. 11. 2026, nákres plany/nakresy/ainubis-chat-2026-11-23, Matej „ok urob") ──────────────
// `AINUBIS_V2` = nový chat člena v `/pack` (veľký riadok, Pre koho, Kto odpovie, AI kredity, streaming, hodnotenie)
//   namiesto starého `AinubisWidget` panela. Web a hosť ostávajú na starom. VRÁTENIE: jeden riadok → `false`.
// `AINUBIS_FULL` = plávajúca ikona AINUBISA (guľa na obrazovkách) otvorí CELÝ chat (`/pack/ainubis?plane=chat`) namiesto
//   šuplíka. Matej: „jedným prepínačom vrátiteľné". VRÁTENIE: jeden riadok → `false` (guľa zasa otvára šuplík).
//   ⚠️ Slot AINUBIS v LIŠTE ostáva na VAULTE (lock architektura-pack §6, 21. 9.) — zmena čaká na Matejovo slovo.
// 🔴 Server v2 (migrácia 20270109 + ainubis-chat v:2 + ainubis-hlas) je zatiaľ LEN na DEV Supabase. Testovacia appka
//   aj web idú proti LIVE DB, kde by v2 nefungoval ⇒ dovtedy len lokálny dev (`npm run dev` = DEV DB).
//   Po nasadení backendu na LIVE (Matejovo „ok“): `= APP_NEW`.
export const AINUBIS_V2: boolean = APP_NEW; // FLIP 23. 11. 2026: server v2 na LIVE (K5b)
export const AINUBIS_FULL: boolean = true;

// ── LIMITY PODĽA HODNOSTI (22. 11. 2026) ─────────────────────────────────────────
// Matej: *„poslom 3, staviteľom 5, vezírom 10“* (fotky v zápise dňa). Hodnosti platia až s FLIPom — dovtedy limity
// beží len testovacia appka a všetci inde majú to, čo doteraz (1 fotka). FLIP: prepni na `true`.
// 22. 12. 2026: appka s nákupom (1.4+) rozdiel podľa hodnosti mať smie, lebo sa v nej hodnosť dá kúpiť (Apple 3.1.3b).
export const RANK_LIMITS_ON: boolean = !IS_APP || HAS_STORE; // 27. 11. 2026: FLIP prebehol 23. 11., na webe zapnuté (Matej „všetko oprav“); predtým TEST_BUILD && !IS_APP · natívna appka 1.0 = bez rozdielu podľa hodnosti (Apple 3.1.3b), aj testovací kanál, 24. 11. 2026

// ── PREHRÁVAČ PODCASTOV (22. 11. 2026) ───────────────────────────────────────────────────────────
// Jeden prehrávač pre celú appku (mini nad navom, celá obrazovka, zamknutá obrazovka) — `vault/PodPlayer.tsx`.
// Dovtedy len testovacia appka; ostatní majú prehrávač v zvitku ako doteraz. Ostro: prepni na `true`.
export const POD_PLAYER_ON: boolean = TEST_BUILD || IS_APP; // 24. 11. 2026: obchodná appka = testovacia

// ── BAZAAR — marketplace svorky (12. 12. 2026) ───────────────────────────────────────────────────────────────
// Zadanie `plany/bazaar-2026-12-12.md`, nákres `plany/nakresy/marketplace-2026-12-12/`. Rovina BAZAAR vo VON, detail
// inzerátu, sprievodca „Pridať ponuku", FEED karta, mapová vrstva a polica v JA. 🔴 LEN DEV: schéma beží výhradne na DEV
// Supabase, na LIVE tabuľky `bazaar_*` neexistujú — `import.meta.env.DEV` je vo `vite build` false, takže sa celé vypne.
// Zapnutie na LIVE = až po migrácii na LIVE a Matejovom „ok" (jeden riadok).
export const BAZAAR_ON: boolean = import.meta.env.DEV || import.meta.env.MODE === 'appdev'; // + DEV appka v telefóne (Matej 13. 12.: „prepni to nech to viem testovať“)

// ── DOLNÁ LIŠTA v2 (1. 1. 2027) — prilepená zdola, lapis, ikonky s názvami, záložka ───────────────────────────
// Nákres `plany/nakresy/dolny-nav-2027-01-02/` (Matej: „ok postav do testovacej“). Len dev a DEV appka.
// Na ostrú až po jeho „ok“ z telefónu: `= APP_NEW`.
export const NAV_V2: boolean = import.meta.env.DEV || import.meta.env.MODE === 'appdev';

/** 🐾 SLUŽBY NA MAPE (13. 12. 2026, Matej: „v tejto session budeme pridávať miesta na mapu“) — salóny,
 *  psie hotely, útulky, pet shopy, výcvik, kaviarne/reštaurácie/ubytovanie, kam smie pes. Body sú
 *  v dlaždiciach POI ako typ `svc_*` (zdroj `plany/sluzby-zber/na-mapu.mjs`). 
 *  ✅ LIVE 28. 12. 2026 (Matej: „ostatne urob čo treba“): migrácie `20270119_sluzby_live` + `20270119b_utulky_data`, edge `shelter-approve`, `notify-shelter`. */
export const SLUZBY_ON: boolean = true;

/** 📅 KALENDÁR PSA + 🔥 SÉRIA TÝŽDŇA (13. 12. 2026, zadanie `plany/zadanie-seria-kalendar-2026-12-13.md`).
 *  ✅ LIVE 22. 12. 2026 (Matej: „nasad to“): migrácie `20261213_dog_care` + `20270116_kalendar_psa_live`. */
export const CARE_ON: boolean = true;
export const WEEK_STREAK_ON: boolean = true;
/** 🚪 PORADIE APPKY (13. 12. 2026, Matej: „dohodnime sa že toto bude 1. a nie brána… brána je až pred krstom“ +
 *  „ano ale iba na deve“): prvá obrazovka = Stoj! Kto ide?, dvere a dotyk ruka–labka až pred úvodom krstu. LIVE = staré poradie. */
export const GATE_BEFORE_KRST: boolean = ONBOARD_V2; // 22. 12. 2026: ide na LIVE spolu s novým onboardingom, jeden vypínač (Matej: „nový onboarding a všetko ako na dev“)
