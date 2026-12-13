// Central Supabase endpoint config.
//
// PRODUCTION IS HARD-PINNED to the live DOGYPT project. Do NOT make prod read
// VITE_SUPABASE_URL — Lovable's bot (gpt-engineer-app) periodically rewrites
// .env to its own managed project (wjyrnowkjrqxvnvbzgwu). Because Vite loads
// .env in prod builds too, that silently repointed the whole live app at an
// empty project and broke everything (WALL empty, all edge fns 404) on
// 2026-06-27 (and once before). Pinning prod here means no .env rewrite can
// ever affect production again.
//
// DEV still reads the env vars, so `npm run web` against .env.development keeps
// pointing local dev at the DOGYPT DEV project. To debug against LIVE locally,
// rename .env.development (e.g. .env.development.off).
//
// NOTHING OUTSIDE THIS FILE MAY READ VITE_SUPABASE_* (rule added 2026-08-21).
// The pin only covers callers that go through SUPABASE_URL / SUPABASE_ANON_KEY.
// Three files used to read VITE_SUPABASE_PUBLISHABLE_KEY straight from the env
// (DailyPrayers, FeatureSurveyCard, PackDogDetail) and so sent Lovable's anon
// key to the pinned LIVE url -> 401 "No suitable key was found to decode the
// JWT" on those surfaces only, while the rest of the app looked healthy. That
// is worse than the 2026-06-27 outage, not better: it fails quietly. Import
// SUPABASE_ANON_KEY from here instead. `scripts/go-live.sh` fails the preflight
// if a new direct reader shows up.

import { IS_APP } from './isApp';

const LIVE_SUPABASE_URL = 'https://lnzurwmdgvzlqhsbhrvi.supabase.co';
const LIVE_SUPABASE_ANON_KEY =
  'sb_publishable_2EpGAhvdqN36MrQkXqAxEg_nXG4Rs3r';

// APPKA „DOGYPT DEV" (20. 10. 2026): `vite build --mode appdev` je produkčný build
// (minifikovaný, ako v obchode), ale namierený na DEV projekt z `.env.appdev` — aby sa
// nové veci skúšali v telefóne bez dotyku členských dát. Ide do `dist-appdev/`, nikdy
// do `dist/`, ktorý nasadzuje go-live. Dogypt.com tento režim nepozná.
export const APP_DEV = import.meta.env.MODE === 'appdev';

// TESTOVACIA APPKA (24. 10. 2026): Matej *„nič nepôjde live pre našich členov, všetko ide iba do apky,
// aby som to na telefóne vedel používať a testovať"*. `bash scripts/appka/test.sh` buildí s
// `VITE_TEST_BUILD=1` do `dist-apptest/` a nahrá ho na `appka-dogypt.dogypt.workers.dev` — odtiaľ sa
// TestFlight appka aktualizuje. Ostré dáta, ale dogypt.com tento build nikdy nevidí.
// DVE ROLE (6. 11. 2026): `APP_NEW = TEST_BUILD || IS_APP` (packFlags.ts) = nové obrazovky, idú aj do OBCHODU.
// `TEST_BUILD` = LEN testovací kanál (ladenie, skúška písma, MISIA, štítok TEST) — obchodná appka ho nemá.
// Nová obrazovka patrí pod `APP_NEW`, nie pod `TEST_BUILD` (inak ju release build neukáže); web dogypt.com nemá ani jedno.
export const TEST_BUILD = import.meta.env.DEV || import.meta.env.VITE_TEST_BUILD === '1';

// SOS stratený pes (4. 11. 2026): vlastný vypínač, lebo testovacia appka ide na ostré dáta a LIVE tabuľky SOS ešte nemá.
// Zapnuté len v deve a v appke DOGYPT DEV (`.env.appdev`). Pri zapnutí na LIVE → plany/sos-pred-live.md.
// 🟢 6. 11. 2026 Matej: *„do apky ide všetko z toho"* ⇒ v natívnej appke (`IS_APP`) zapnutý pre všetkých.
// ⚠️ Appka si po štarte stiahne web z dogypt.com — go-live = SOS zapnutý aj v UŽ NAINŠTALOVANÝCH appkách.
//    Pred go-live preto musia byť na LIVE edge funkcie a cron zo zoznamu plany/sos-pred-live.md.
export const SOS_ON = true; // FLIP 23. 11. 2026: aj web /pack (predtým DEV || VITE_SOS || IS_APP)
// Verejná stránka `/lost/:slug` (QR na letáku) sa otvára v PREHLIADAČI nálezcu, nie v appke — preto
// nemôže visieť na `IS_APP`. Zapnutá so SOS v appke (6. 11. 2026); na dogypt.com sa prejaví go-live.
export const SOS_PUBLIC_ON = true;
// VETERINÁRNA POHOTOVOSŤ (5. 11. 2026): statický zoznam v balíku appky, nečíta DB, preto beží aj v testovacej appke,
// kde je `SOS_ON` vypnutý. Zapína len `TEST_BUILD`; na LIVE ostáva mimo, kým Matej nepovie „ostro“.
// 🟢 6. 11. 2026 do obchodnej appky (Matej: „do apky ide všetko z toho“); web bez zmeny.
export const VET_ER_ON = true; // FLIP 23. 11. 2026: aj web /pack
// PRVÁ POMOC (17. 11. 2026): 22 kariet v balíku appky (`sos/aid/`), nečíta DB. Testovací kanál; do obchodnej
// appky (`|| IS_APP`) až po kontrole obsahu veterinárom a Matejovom „ostro“.
export const AID_ON = TEST_BUILD || IS_APP; // 24. 11. 2026 Matej: „to čo máme v test appke má byť to, čo ide na posúdenie“ ⇒ aj obchodná appka
// NAHLÁSIŤ NEBEZPEČENSTVO (20. 11. 2026): týranie · otrava · príroda · podnet úradu · plagát · verejná `/danger/:slug`.
// Len testovací kanál; ostrá appka a dogypt.com nič nevidia, kým Matej nepovie „ostro“.
export const DANGER_ON = TEST_BUILD || IS_APP; // 24. 11. 2026: obchodná appka = testovacia (web bez zmeny)
/** ČO STAVIAME (balík 4, 23. 11. 2026): plány ako príspevky AINUBISA + obrazovka `/pack/staviame`. LIVE až s FLIPom. */
export const VIZIA_ON = true; // FLIP 23. 11. 2026: migrácia + seed na LIVE (K4b)
// Podnet zatiaľ nejde skutočnému úradu (server: `DANGER_SEND_REAL`) ⇒ obrazovka podnetu to povie vetou.
// Zhasni spolu s ostrým odosielaním, nie s `DANGER_ON`.
// NÁLEZ PSA „Našiel som psa“ (14. 12. 2026): druhá strana „Stratil sa mi pes“ — tok nálezcu v `/pack/sos/nasiel`, verejná `/nasiel-som-psa`,
// karta nálezu vo FEEDe, opačná zhoda pri strate, doplnky Pohotovosti a Týrania („Dovolal si sa?“, „Deje sa to práve teraz?“).
// Len testovací kanál (DEV, testovacia appka); ostrá appka a dogypt.com nič neukážu ani nezavolajú. LIVE až s Matejovým „ostro“
// a po nasadení migrácie 20261214_found_dogs + edge `found-dog` + `notify-sos`.
export const FOUND_ON = TEST_BUILD;
export const DANGER_TEST_NOTE = TEST_BUILD || IS_APP; // text bez slova „test“ (Apple 2.2), 24. 11. 2026
// MOMENTY (15. 11. 2026, hárok Zážitok appky + prehliadka momentov): spoločný komponent odmeny `MomentHost`.
// Rozostavané ⇒ len testovací kanál. Do obchodnej appky (`|| IS_APP`) až na Matejovo „ostro“.
export const MOMENTY_ON = TEST_BUILD || IS_APP; // 24. 11. 2026: obchodná appka = testovacia
// SYSTÉM KOMNÁT (17. 11. 2026, Matej „ano“ + „skús to postaviť nech to vidím v test appke“): nová prehliadka
// appky po komnatách s odznakmi a kľúčikom pri AINUBISovi. Len testovací kanál; register `wizSteps.ts` KOMNATY.
// 17. 11. (Matej: „pripraviť na flip bez kompromisov“): beží aj v OBCHODNEJ appke (IS_APP = vždy APP_NEW),
// web dogypt.com ostáva na starej prehliadke.
export const KOMNATY_ON = true; // FLIP 23. 11. 2026: aj web /pack
const PINNED = import.meta.env.PROD && !APP_DEV;

export const SUPABASE_URL = PINNED
  ? LIVE_SUPABASE_URL
  : ((import.meta.env.VITE_SUPABASE_URL as string) || LIVE_SUPABASE_URL);

export const SUPABASE_ANON_KEY = PINNED
  ? LIVE_SUPABASE_ANON_KEY
  : ((import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string) || LIVE_SUPABASE_ANON_KEY);

export const EDGE_BASE = `${SUPABASE_URL}/functions/v1`;

// LIVE edge base — natvrdo na produkčný projekt, NEZÁVISLE od módu buildu.
// Jediný povolený konzument: dev-only pieskovisko homepage (`GodsGridLab`), ktoré
// potrebuje SKUTOČNÝCH členov steny (DEV projekt má len testovacích psov, takže
// papyrusový vzhľad sa na ňom nedá posúdiť). `get-grid-dogs` je verejný, read-only
// a bez hlavičiek — to isté, čo vidí každý návštevník `/`.
// ⚠️ NEPOUŽÍVAJ na nič, čo ZAPISUJE alebo číta cez `supabase` klienta — lokálny
// vývoj musí ďalej písať do DEV projektu.
export const LIVE_EDGE_BASE = `${LIVE_SUPABASE_URL}/functions/v1`;

// PostHog (EU cloud). Project API key je VEREJNÝ write-only (phc_...), rovnako ako
// Supabase anon key — bezpečný vo verejnom bundli. Projekt 218037. Keychain: dogypt-posthog-key.
const LIVE_POSTHOG_KEY = 'phc_uz2yLbgP6oxs5CapQsj4jyLwDegrbjB5ueAcTvLc4coM';
// DEV ZÁMERNE BEZ FALLBACKU NA LIVE KĽÚČ (2026-08-06). Predtým tu bolo
// `|| LIVE_POSTHOG_KEY`, takže `npm run web` posielal eventy z localhostu do
// produkčného projektu 218037 — návštevnosť sa musela pri každej otázke ručne
// filtrovať cez `$host`, a keď sa na to zabudlo, čísla boli nafúknuté a trend
// obrátený (30.7.: dashboard hlásil −30 %, realita +46 %). Prázdny kľúč =
// `main.tsx` nezavolá posthog.init() = `enabled()` je false = všetky track()
// volania sú bezpečný no-op. dataLayer beží ďalej, takže GTM sa v deve ladiť dá.
// Debug proti LIVE projektu: dopíš VITE_POSTHOG_KEY do .env.development.
// ⚠️ PROD build nie je vždy dogypt.com (12. 10. 2026): náhľad na ostrej DB (:8081,
// `vite preview`), roboty check:live/live-oko a náhľad na workers.dev bežia ako PROD —
// analytics-watchdog ich chytil 381 udalostí za 24 h v produkčnom projekte. Preto
// rozhoduje aj ADRESA: mimo verejnej domény sa nemeria.
// 🔴 24. 11. 2026: natívna appka beží na `capacitor://localhost` / `https://localhost`, takže ju
// tento test vypínal celú — /pack od presunu členov do appky nemeral nič, hoci obchody majú
// v štítkoch súkromia PostHog deklarovaný. Appka je výnimka (udalosti nesú `app: true`, analytics.ts).
const NEMERANY_HOST =
  typeof window !== 'undefined' && !IS_APP &&
  /^(localhost|127\.0\.0\.1|\[::1\]|.*\.workers\.dev|.*\.local)$/.test(window.location.hostname);
export const POSTHOG_KEY = import.meta.env.PROD
  ? (NEMERANY_HOST ? '' : LIVE_POSTHOG_KEY)
  : ((import.meta.env.VITE_POSTHOG_KEY as string) || '');
export const POSTHOG_HOST = 'https://eu.i.posthog.com';

// Mapy.com (Seznam.cz) tiles for DOGYPT Trails (/pack/trails). Key is
// referrer-protected (like the Supabase publishable key) — safe to hard-pin
// in the public bundle.
// Referrer lock is LIVE since 2026-08-14 (project `dogypt-trails`, id 17895,
// developer.mapy.com → API klíče → NASTAVENÍ KLÍČE → Omezení API klíče):
// allowed = dogypt.com · *.dogypt.com · localhost · localhost:8080–8083.
// Everything else gets 403 — including `*.lovable.app` previews and dev
// servers on other ports (5173 etc.), so run `/pack/map` on 8080–8083.
export const MAPY_API_KEY = 'GoBI7Tac9Hjr0cCbkAiUl28bZyrPYz_ZHb90sFkTCG0';

/**
 * ZÁKLAD VOLANÍ MAPY.COM — v prehliadači sa NEPÍŠE natvrdo, berie sa odtiaľto.
 *
 * Appka: `https://dogypt.com/mapyapi` (Worker dosadí Referer). Prod web: priamo `https://api.mapy.com` (referrer = dogypt.com, teda vo whiteliste).
 * Dev:  vlastný pôvod `/mapyapi`, kde Vite proxy dosadí `Referer: https://dogypt.com/`
 *       (vite.config.ts). Bez toho dostane 403 každý dev náhľad mimo localhostu —
 *       mobil cez cloudflared tunel aj telefón na LAN IP — a mapa ostane prázdna.
 *
 * ⚠️ Nové volanie na api.mapy.com píš cez `MAPY_BASE`, nie reťazcom. Natvrdo napísaná
 * adresa funguje na tvojom localhoste a padne až na Matejovom telefóne.
 */
export const MAPY_BASE = import.meta.env.DEV
  ? '/mapyapi'
  // Appka beží na capacitor://localhost, mimo referrer-locku kľúča ⇒ cez proxy Workera (scripts/cloudflare/worker.js).
  // VITE_MAPY_BASE len DOGYPT DEV (.env.appdev): platí aj v Safari, nielen v appke — appdev-*.workers.dev
  // nie je v referrer-locku kľúča, priamy api.mapy.com tam vracia 403 a mapa ostane bez podkladu.
  : import.meta.env.VITE_MAPY_BASE || (IS_APP ? 'https://dogypt.com/mapyapi' : 'https://api.mapy.com');

export const mapyTiles = (style: string = 'outdoor') =>
  `${MAPY_BASE}/v1/maptiles/${style}/256/{z}/{x}/{y}?apikey=${MAPY_API_KEY}`;

// Cloudinary (13. 10. 2026): názov účtu aj unsigned preset sú VEREJNÉ (idú v každej URL fotky
// a v každom uploade z prehliadača), preto sú tu napevno ako PostHog. Dovtedy ich niesol len
// `.env`, ktorý existoval iba na Aire — build z Pro vyrobil `res.cloudinary.com/undefined/…`
// a na dogypt.com zmizli všetky fotky psov aj nahrávanie. Premenná z `.env` má prednosť.
export const CLOUDINARY_CLOUD = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string) || 'dz8lolmod';
export const CLOUDINARY_PRESET = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string) || 'dogypt_unsigned';
