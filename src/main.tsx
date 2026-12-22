// Stráž plného localStorage — PRVÝ import, nech stojí pred zápisom ktoréhokoľvek modulu (21. 11. 2026).
import './lib/storageGuardInstall';
import { recoverChunks } from "./lib/chunkRecovery";
import { zapniPapyrus3d } from './lib/papyrus3d';
import { APP_NEW } from './lib/packFlags';
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { preloadActiveLang, ensurePackDict, isBootOnly } from "./i18n/LanguageContext";
import { initAnalytics } from "./lib/analytics";
import { HAS_STORE, IS_APP } from "./lib/isApp";
import { startEarlyGridDogs } from "./lib/earlyFetch";
import { scrubSecrets } from "./lib/packAnalytics";
import { startAppUpdate } from "./lib/appUpdate";
import { startAppKeyboard } from "./lib/appKeyboard";
import { startVidnoPole } from "./lib/vidnoPole";
import { startAppLinks } from "./lib/appLinks";
import { afterLoad } from "./lib/afterLoad";
// Na LIVE idú fotky z Cloudinary cez cache Cloudflare (/cdn/*) — Free Cloudinary má 25 kreditov.
import "./lib/cdnFoto";

// ── MODULY LEN PRE DEV (audit 22. 12. 2026) ──────────────────────────────────
// Do 22. 12. boli importované STATICKY a spoliehali sa, že Vite ich telo za
// `import.meta.env.DEV` v builde vyškrtne. Teraz je za DEV už sám import, takže
// v ostrom vstupnom chunku nie sú vôbec (ani ich závislosti).
// ⚠️ Prvé dva MUSIA dobehnúť PRED prvým renderom — preto na `devReady` čaká
//    `createRoot` aj editor nákresu nižšie:
//    · devSeedApply   — testovacie dáta z dielne vstupu (`/lab/heroflow`) musia byť v store SKÔR,
//                       než sa vykreslí prvá obrazovka (obrazovky flow si store kopírujú do
//                       lokálneho stavu pri prvom renderi).
//    · devUsporneFoto — robot v DEVe (webdriver) dostane fotky z Cloudinary zmenšené.
// Zvyšné dva sú asynchrónne samy osebe (len simulátor appky):
//    · devSimLogin    — prihlásenie bez mailu (scripts/appka/simulator.sh --login).
//    · devSkicar      — skicár: Matej kreslí, čo zmeniť; dev server odfotí do ~/AI/DOGYPT/.skice/.
let devReady: Promise<unknown> = Promise.resolve();
if (import.meta.env.DEV) {
  devReady = Promise.all([import("./lib/devSeedApply"), import("./lib/devUsporneFoto")]).catch((e) => { console.warn("[dev moduly]", e); });
  void import("./lib/devSimLogin");
  void import("./lib/devSkicar");
}

// Opona v index.html sa podľa tohto času rozhoduje, či film zlyhal (poistka „film nie je 6 s po štarte“).
(window as Window & { __appBooted?: number }).__appBooted = Date.now();

// Appka si stiahne verziu, ktorá je práve na dogypt.com (lib/appUpdate.ts). Na webe nič.
startAppUpdate();
startAppKeyboard();
startVidnoPole();

// Odkazy mimo /pack (stena, DOGMA, externé URL) idú v appke do systémového prehliadača (lib/appLinks.ts). Na webe nič.
startAppLinks();

// Push: po prihlásení uloží token zariadenia (lib/appPush.ts), ak člen povolil upozornenia. Na webe nič.
// 15. 12. 2026 (štart appky): obe ťahali Supabase klienta (200 kB) hneď pri štarte, pred prvým obrazom Vstupu. Bez prihlásenia
// nemajú čo robiť, s prihlásením sa zapnú po `afterLoad` (onAuthStateChange pošle INITIAL_SESSION aj neskoršiemu odberateľovi).
if (IS_APP) void afterLoad().then(() => import("./lib/appPush")).then((m) => m.startAppPush());

// Nákup v appke (1.4+): dokončí nákupy, ktoré server minule nezapísal, a počúva obnovy (lib/obchod.ts). Web a staršia appka nič.
if (HAS_STORE) void afterLoad().then(() => import("./lib/obchod")).then((m) => m.startObchod());

// Dohľad: obrazovky a ťuky (názov tlačidla) dávkovo do app_events, každému členovi (lib/appActivity.ts). Na webe nič.
if (IS_APP) void afterLoad().then(() => import("./lib/appActivity")).then((m) => m.startAppActivity());

// ── STARÁ ZÁLOŽKA PO DEPLOYI (5. 10. 2026, test po FLIPe) ─────────────────────
// Každý deploy zmení hashe chunkov. Záložka otvorená pred deployom pri lazy navigácii
// pýta starý chunk, Cloudflare (SPA fallback) vráti index.html a import padne na
// „MIME type text/html" ⇒ „Something went wrong". Vite vtedy vyšle `vite:preloadError`:
// stránku raz obnovíme (dostane nový index aj chunky). Poistka proti slučke: ďalší
// reload najskôr o 30 s — keby chunk chýbal aj v novom builde, ukáže sa chyba ako doteraz.
window.addEventListener("vite:preloadError", (event) => {
  // Bez siete obnovenie nepomôže a ukáže chybu prehliadača (SOS bez signálu, 21. 11. 2026): chybu nechaj ErrorBoundary,
  // ktorý na `/pack/sos/*` ukáže „Si bez signálu“ s 112.
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  try {
    const last = Number(sessionStorage.getItem("dogypt_chunk_reload") || 0);
    if (Date.now() - last < 30_000) return;
    sessionStorage.setItem("dogypt_chunk_reload", String(Date.now()));
  } catch { return; /* bez sessionStorage nevieme ustrážiť slučku — ostane chyba ako doteraz */ }
  event.preventDefault();
  // Najprv prepísať pokazenú kópiu v pamäti prehliadača (`lib/chunkRecovery.ts`), až potom obnoviť. Karta
  // otvorená pred nasadením sa obnoví hneď (nový index.html ukáže na nové kúsky), inak sa čaká najviac 9 s.
  void recoverChunks(String((event as Event & { payload?: Error }).payload?.message ?? "")).finally(() => window.location.reload());
});

// PostHog (218 KB) a GTM sa pustia až PO štarte: po `load` + 2,5 s, alebo hneď pri prvom dotyku
// či scrolle (čo príde skôr). Na mobile s 4× pomalším CPU bol parse posthogu súčasťou
// dlhých úloh práve pri rozbehu filmu. Eventy čakajú vo fronte (analytics.ts) a idú s pôvodnou
// časovou pečiatkou; GTM má `dataLayer` plný od začiatku, takže nič neutečie.
{
  let done = false;
  const start = () => {
    if (done) return; done = true;
    initAnalytics(scrubSecrets);
    // Appka: GTM sa nenačíta nikdy (banner súhlasu je v appke skrytý, App Store privacy). IS_APP sa berie z window.Capacitor, ktorý vloží natívna strana pred skriptmi.
    if (!IS_APP) (window as any).__loadGtm?.();
  };
  const arm = () => {
    const idle = () => ('requestIdleCallback' in window ? (window as any).requestIdleCallback(start, { timeout: 2000 }) : start());
    const t = window.setTimeout(idle, 2500);
    const first = () => { window.clearTimeout(t); start(); };
    // Appka (15. 12. 2026): prvý ťuk NESPÚŠŤA 211 kB PostHogu — parse by padol presne na prvé ťuknutie Vstupu a bolo by ho cítiť.
    // Eventy čakajú vo fronte, takže stačí idle okno po 2,5 s od `load`.
    if (!IS_APP) for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(ev, first, { once: true, passive: true });
  };
  if (document.readyState === 'complete') arm();
  else window.addEventListener('load', arm, { once: true });
}

// Rýchlosť u reálnych návštevníkov (lib/rum.ts) — po `load`, nič nebrzdí. `__preUsed` = stránka
// prišla s hotovým HTML (scripts/prerender.mjs), aby sa dalo porovnať s a bez neho.
{
  const rum = () => import('./lib/rum').then((m) => m.startRum(!!(window as Window & { __preUsed?: number }).__preUsed));
  if (document.readyState === 'complete') rum();
  else window.addEventListener('load', () => { void rum(); }, { once: true });
}

// Cache pre Mapy.com dlaždice (viď public/sw-maptiles.js) — bez nej sa DOGYPT
// clean-mode invert vrstva sťahuje z platenej API dvakrát a žiadna dlaždica sa
// nezopakuje ani medzi session (Mapy.com neposiela Cache-Control/ETag).
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw-maptiles.js').catch(() => {});
}

// Adresy, na ktorých sa (aj po presmerovaní) vykreslí film.
const FILM_PATHS = ["/", "/wall", "/hall", "/onepage", "/vision", "/religion", "/about", "/spiral", "/grid", "/betavision"];
if (FILM_PATHS.includes(location.pathname)) startEarlyGridDogs(); // film = homepage (FLIP 7. 10. 2026)

// Zvyšok `link[data-late-fonts]` len pre prerenderované stránky (scripts/prerender.mjs); index.html už žiadne nemá.
document.querySelectorAll<HTMLLinkElement>('link[data-late-fonts]').forEach((l) => { l.media = 'all'; });

// Šat Papyrus 3D (`lib/papyrus3d.ts`): od FLIPu 23. 11. 2026 je APP_NEW zapnuté, takže beží aj na webe dogypt.com (LT Museum + Fira na každej stránke).
if (APP_NEW) zapniPapyrus3d();

// Aktívny jazyk (SK/CS/…) sa dotiahne pred prvým renderom, aby neblikla angličtina.
// Pád chunku nesmie zhodiť appku — vtedy ide render hneď a `t()` padne na EN.
// Texty appky (pack.*) sú vlastný kus — v appke ich treba hneď, nech sa ťahajú súbežne s kódom.
// Výnimka (15. 12. 2026): brána/Vstup/krst v appke (boot-only) dostanú len `boot` — texty appky prídu v idle (LanguageContext).
if (!isBootOnly() && /^\/(pack|login|admin)(\/|$)/.test(location.pathname)) void ensurePackDict();
// V appke sa session z natívneho úložiska vráti do localStorage PRED renderom (lib/appSession.ts); na webe hneď.
// NÁKRES (23. 10. 2026): `?nakres=1` na dev serveri otvorí editor nákresu (src/lib/nakres/) —
// appka v ňom beží v iframe a Matej v nej ťahá a prepisuje prvky; zapíše sa len záznam, nie kód.
// Iframe dostane `__nakresSnap`, aby si editor vypýtal snímku obrazovky z jej vlastného okna.
if (import.meta.env.DEV && window.top !== window) {
  (window as Window & { __nakresSnap?: (pr: number) => Promise<string> }).__nakresSnap = (pr) => import("./lib/nakres/nakresSnimka").then((m) => m.snimka(pr));
}
if (import.meta.env.DEV && window.top === window && new URLSearchParams(location.search).has("nakres")) {
  void devReady.then(() => import("./lib/nakres/NakresShell")).then((m) => m.mountNakres());
} else {
  Promise.all([devReady, preloadActiveLang().catch(() => {}), IS_APP ? import("./lib/appSession").then((m) => m.restoreAppSession()) : Promise.resolve()]).finally(() => {
    createRoot(document.getElementById("root")!).render(<App />);
  });
}
