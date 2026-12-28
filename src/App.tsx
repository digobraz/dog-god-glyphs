import { lazy, Suspense, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { afterLoad } from "@/lib/afterLoad";
import { PHOTO_INVITE_NEEDED } from "@/lib/photoInvite";
import { HelmetProvider } from "react-helmet-async";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { APP_NEW, DEV_FULL, BAZAAR_ON, BUDDY_LIVE, POD_PLAYER_ON, hasStoredSessionOrAuthReturn } from "@/lib/packFlags";
import { AID_ON, DANGER_ON, FOUND_ON, SOS_ON, VET_ER_ON, VIZIA_ON } from "@/lib/env";
// Papyrusový podklad + zoznam prezlečených ciest — jeden zdroj, viď RouteFallback nižšie.
import { PAPER_BG, usePaperRoute } from "@/components/pack/packPaperRoute";
import { PackLoader } from "@/components/pack/PackLoader";
import { LanguageProvider, useLang, ensurePackDict, isBootOnly } from "@/i18n/LanguageContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { QuietSuspense } from "@/components/QuietSuspense";
import { captureRefFromSearch } from "@/lib/refCapture";
import { trackPageview, setAnalyticsLang } from "@/lib/analytics";
import { maskPath, trackPackRoute } from "@/lib/packAnalytics";
import { captureAttribution } from "@/lib/attribution";
import { NEW_HEROFLOW, ONBOARD_V2 } from "@/lib/flowMode";
import { PawTrail } from "@/components/PawTrail";
import { HAS_STORE, IS_APP } from "@/lib/isApp";
import { CLENSTVO_OTVOR } from "@/lib/clenstvo";

// Route-level code-split (P0 2026-07 perf pass). NotFound je od 7. 10. 2026 tiež lazy; od FLIPu
// 17. 11. 2026 je homepage NOVÝ WEB (AppWeb), /wall = jeho sekcia join; everything else behind /heroglyph, /pack, /admin, legacy /spiral, etc.
// loads on demand. Screens under components/screens/ + SpiralLanding are named
// exports — pages/* are default exports.
// AINUBIS chat widget — lazy, aby nezaťažil homepage bundle (perf je otvorená téma).
// Widget si sám rozhoduje o skrytí na render/heroglyph routách (viď AinubisWidget.tsx).
// 🔴 MIMO HLAVNÉHO BALÍKA (perf fáza 2, 7. 10. 2026, plán s Fable 5): notifikácie (sonner +
// radix toast), cookie lišta a 404 nie sú prvý obraz žiadnej stránky. Ako samostatné kúsky sa
// stiahnu popri stránke a nebrzdia jej vykreslenie. Montujú sa hneď (nie po `load`), takže
// toast ani lišta nečakajú — len neblokujú.
const Sonner = lazy(() => import("@/components/ui/sonner").then((m) => ({ default: m.Toaster })));
const Toaster = lazy(() => import("@/components/ui/toaster").then((m) => ({ default: m.Toaster })));
import { AppRouteGuard } from "@/components/AppRouteGuard";
// Prehrávač podcastov na celú obrazovku — hostiteľ v koreni, aby sa otvoril aj tam, kde nie je spodný nav (6. 12. 2026).
const PodFullHost = lazy(() => import("@/components/pack/vault/PodPlayer").then((m) => ({ default: m.PodFullHost })));
const ConsentBanner = lazy(() => import("@/components/ConsentBanner").then((m) => ({ default: m.ConsentBanner })));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
// DevNav (celé Radix menu) sa na dogypt.com nikdy neukáže — kúsok sa stiahne len tam, kde sa
// ukázať smie (dev, localhost, *.lovable.app). Rovnaká podmienka ako vnútri DevNav.tsx.
const NOAUTH_DEV = import.meta.env.DEV && import.meta.env.VITE_PACK_NOAUTH === "1";
const DevNav = lazy(() => import("@/components/DevNav").then((m) => ({ default: m.DevNav })));
// V natívnej appke je hostiteľ `localhost` (capacitor://localhost), takže regex trafil aj ju a 69 kB DevNavu sa
// sťahovalo, hoci `DevNav` v appke vracia null (perf štart appky 15. 12. 2026).
const SHOW_DEVNAV = !IS_APP && (import.meta.env.DEV || (typeof window !== "undefined" && /(^localhost$|^127\.0\.0\.1$|lovable\.app$)/.test(window.location.hostname)));
// React Query (QueryClientProvider) a TooltipProvider (Radix + floating-ui) zanikli 7. 10. 2026 —
// v appke ich nevolal nikto (0× useQuery, Tooltip len v nepoužitom ui/sidebar.tsx).
const AinubisWidget = lazy(() =>
  import("@/components/ainubis/AinubisWidget").then((m) => ({ default: m.AinubisWidget }))
);
const IntroScreen = lazy(() =>
  import("@/components/screens/IntroScreen").then((m) => ({ default: m.IntroScreen }))
);
const NameScreen = lazy(() =>
  import("@/components/screens/NameScreen").then((m) => ({ default: m.NameScreen }))
);
const PhotoScreen = lazy(() =>
  import("@/components/screens/PhotoScreen").then((m) => ({ default: m.PhotoScreen }))
);
const BreedPatronScreen = lazy(() =>
  import("@/components/screens/BreedPatronScreen").then((m) => ({ default: m.BreedPatronScreen }))
);
const RankingScreen = lazy(() =>
  import("@/components/screens/RankingScreen").then((m) => ({ default: m.RankingScreen }))
);
const OwnerInfoScreen = lazy(() =>
  import("@/components/screens/OwnerInfoScreen").then((m) => ({ default: m.OwnerInfoScreen }))
);
const OwnerZodiacScreen = lazy(() =>
  import("@/components/screens/OwnerZodiacScreen").then((m) => ({ default: m.OwnerZodiacScreen }))
);
const OwnerFinalScreen = lazy(() =>
  import("@/components/screens/OwnerFinalScreen").then((m) => ({ default: m.OwnerFinalScreen }))
);
const DogGenderScreen = lazy(() =>
  import("@/components/screens/DogGenderScreen").then((m) => ({ default: m.DogGenderScreen }))
);
const DogFateScreen = lazy(() =>
  import("@/components/screens/DogFateScreen").then((m) => ({ default: m.DogFateScreen }))
);
const DogColourScreen = lazy(() =>
  import("@/components/screens/DogColourScreen").then((m) => ({ default: m.DogColourScreen }))
);
const DogBloodlineScreen = lazy(() =>
  import("@/components/screens/DogBloodlineScreen").then((m) => ({ default: m.DogBloodlineScreen }))
);
const DogCharacterScreen = lazy(() =>
  import("@/components/screens/DogCharacterScreen").then((m) => ({ default: m.DogCharacterScreen }))
);
const HeroglyphRevealScreen = lazy(() =>
  import("@/components/screens/HeroglyphRevealScreen").then((m) => ({ default: m.HeroglyphRevealScreen }))
);
const MessageScreen = lazy(() =>
  import("@/components/screens/MessageScreen").then((m) => ({ default: m.MessageScreen }))
);
const FlowWelcomeScreen = lazy(() =>
  import("@/components/screens/FlowWelcomeScreen").then((m) => ({ default: m.FlowWelcomeScreen }))
);
const FlowRevealScreen = lazy(() =>
  import("@/components/screens/FlowRevealScreen").then((m) => ({ default: m.FlowRevealScreen }))
);
// KONIEC FLOWU NA WEBE (11. 11. 2026): Dobrovoľné vstupné namiesto pokladne €11 — hosť + kód + hodnosť cez Stripe.
const FlowVstupneScreen = lazy(() =>
  import("@/components/screens/FlowVstupneScreen").then((m) => ({ default: m.FlowVstupneScreen }))
);
const FlowStayScreen = lazy(() =>
  import("@/components/screens/FlowStayScreen").then((m) => ({ default: m.FlowStayScreen }))
);
// ── NOVÝ VSTUP (28.–31. 8. 2026) — zavesený LEN v DEV, viď `NEW_HEROFLOW` nižšie ──
const DogsScreen = lazy(() =>
  import("@/components/screens/DogsScreen").then((m) => ({ default: m.DogsScreen }))
);
const OnboardFlow = lazy(() =>
  import("@/components/onboard/OnboardFlow").then((m) => ({ default: m.OnboardFlow }))
);
const EmailScreen = lazy(() =>
  import("@/components/screens/EmailScreen").then((m) => ({ default: m.EmailScreen }))
);
// KRST (12. 12. 2026) — úvod a „Čo si získal“; zvyšok krstu sú kroky heroflowu (`lib/krst.ts`).
const KrstIntroScreen = lazy(() =>
  import("@/components/screens/KrstScreens").then((m) => ({ default: m.KrstIntroScreen }))
);
const KrstGainScreen = lazy(() =>
  import("@/components/screens/KrstScreens").then((m) => ({ default: m.KrstGainScreen }))
);
const EssenceScreen = lazy(() =>
  import("@/components/screens/EssenceScreen").then((m) => ({ default: m.EssenceScreen }))
);
// PATRÓN (24. 9. 2026) — plemeno + kríženec + patrón na jednej obrazovke.
// Nahrádza dva PODKROKY `BreedPatronScreen` a beží len v DEV (viď routu nižšie).
const PatronScreen = lazy(() =>
  import("@/components/screens/PatronScreen").then((m) => ({ default: m.PatronScreen }))
);
// POVAHA (25. 9. 2026) — Hektorova otázka hore, výber dvoch vlastností v doske.
// Prezlečená `DogCharacterScreen` (tá beží ďalej na LIVE), len v DEV — viď routu nižšie.
const CharacterScreen = lazy(() =>
  import("@/components/screens/CharacterScreen").then((m) => ({ default: m.CharacterScreen }))
);
// MAJITEĽ (25. 9. 2026) — poradie, meno, pohlavie a obidva horoskopy na jednej
// obrazovke. Zliala `OwnerInfoScreen` + `OwnerZodiacScreen` + `OwnerFinalScreen`
// (tie bežia ďalej na LIVE), len v DEV — viď routu nižšie.
const OwnerScreen = lazy(() =>
  import("@/components/screens/OwnerScreen").then((m) => ({ default: m.OwnerScreen }))
);
const CropScreen = lazy(() =>
  import("@/components/screens/CropScreen").then((m) => ({ default: m.CropScreen }))
);
const FlowRedress = lazy(() =>
  import("@/components/screens/flowRedress").then((m) => ({ default: m.FlowRedress }))
);
// HRANICA (25. 9. 2026) — merač výplne obrazovky. Hlási dielni, koľko z miesta
// medzi hranicami obsah zaberá, a na požiadanie tú hranicu aj nakreslí.
const FlowFillProbe = lazy(() =>
  import("@/components/screens/flowFill").then((m) => ({ default: m.FlowFillProbe }))
);
// ── DIELŇA VSTUPU (23. 9. 2026) — `/lab/heroflow`. Zoznam povrchov, testovacie
//    dáta a rám s obrazovkou na jednej obrazovke. DEV-only, ako celý nový vstup.
//    ⚠️ Nie je to `/pack` ani jeho chrbtica — lock architektúry sa jej netýka.
const HeroflowLab = lazy(() => import("@/pages/HeroflowLab"));
const LabScene = lazy(() =>
  import("@/pages/HeroflowLab").then((m) => ({ default: m.LabScene }))
);
// Vloží testovacie dáta do store v KAŽDOM dokumente appky — teda aj v ráme,
// ktorý dielňa otvorí. Bez neho by guard rám odhodil na prvý krok.
const DevSeedBoot = lazy(() =>
  import("@/components/lab/DevSeedBoot").then((m) => ({ default: m.DevSeedBoot }))
);
const CheckoutScreen = lazy(() =>
  import("@/components/screens/CheckoutScreen").then((m) => ({ default: m.CheckoutScreen }))
);
const PaymentScreen = lazy(() =>
  import("@/components/screens/PaymentScreen").then((m) => ({ default: m.PaymentScreen }))
);
const WelcomeScreen = lazy(() =>
  import("@/components/screens/WelcomeScreen").then((m) => ({ default: m.WelcomeScreen }))
);
/** Obrazovka appky čaká aj na TEXTY appky (preklady `pack.*` sú vlastný kus, perf 7. 10. 2026 —
 *  bez toho by na prvý snímok prebleskli holé kľúče). Sťahujú sa súbežne s kódom obrazovky. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const lazyPack = <T extends ComponentType<any>>(f: () => Promise<{ default: T }>) =>
  lazy<T>(() => Promise.all([f(), ensurePackDict()]).then(([m]) => m));
// Brána mapy číta session zo Supabase — lazy, aby klient nesedel v hlavnom balíku (perf 7. 10. 2026).
// Brána zmazania účtu (13. 10. 2026): kto sa vráti počas 30-dňovej lehoty, môže zmazanie zrušiť.
const AccountDeletionGate = lazy(() => import("@/components/pack/AccountDeletion").then((m) => ({ default: m.AccountDeletionGate })));
const ClenstvoVrstva = lazy(() => import("@/components/pack/clenstvo/ClenstvoVrstva"));
// K4c: vyradený pawmate — 3 dni na označenie fotiek, potom účet zanikne.
const PawmateDepartureGate = lazy(() => import("@/components/pack/PawmateDepartureGate").then((m) => ({ default: m.PawmateDepartureGate })));
const MapGate = lazyPack(() => import("@/components/pack/MapGate").then((m) => ({ default: m.MapGate })));
const Terms = lazy(() => import("./pages/Terms.tsx"));
const Privacy = lazy(() => import("./pages/Privacy.tsx"));
// /app — nový web = výkladná skriňa FREE appky (6. 11. 2026, nákres v2): noindex, kým `/` ostáva film.
const AppWeb = lazy(() => import("./pages/AppWeb.tsx"));
const StoryWeb = lazy(() => import("./pages/StoryWeb.tsx"));
const Thanks = lazyPack(() => import("./pages/Thanks.tsx")); // /thanks/gift · /thanks/membership — návrat zo Stripe, noindex (28. 12. 2026)
// MagnetPreview — obal /pack obrazoviek v režime náhľadu; dnes ho nesie verejná /map.
const MagnetPreview = lazyPack(() => import("@/components/pack/magnetPreview").then((m) => ({ default: m.MagnetPreview })));
const Pack = lazyPack(() => import("./pages/Pack.tsx"));
const PackDogDetail = lazyPack(() => import("./pages/PackDogDetail.tsx"));
const PackProfile = lazyPack(() => import("./pages/PackProfile.tsx"));
const PackMe = lazyPack(() => import("./pages/PackMe.tsx")); // profil JA v6 (21. 10. 2026) — editor odišiel na /pack/profile/edit
const PublicProfile = lazyPack(() => import("./pages/PublicProfile.tsx")); // read-profil /pack/u/:id (zadanie-profil-read-dog-2026-07-25)
const PackJoin = lazyPack(() => import("./pages/PackJoin.tsx")); // /pack/join/:token — prijatie pozvánky pawmata
const PackWill = lazyPack(() => import("./pages/PackWill.tsx")); // /will/:token — záveť pre dediča bez konta (23. 10. 2026)
const PackMap = lazyPack(() => import("./pages/PackMap.tsx"));
const PackTripArticle = lazyPack(() => import("./pages/PackTripArticle.tsx")); // iterácia 12 bod 5 — ⤢ expand full-page article
const PackTriplist = lazyPack(() => import("./pages/PackTriplist.tsx")); // TRIPLIST hub — Slice A (plany/zadanie-triplist-sliceA-2026-07-23.md)
const PackDogs = lazyPack(() => import("./pages/PackDogs.tsx"));
const PackBuddy = lazyPack(() => import("./pages/PackBuddy.tsx")); // SNIFFER (interne BUDDY) — `/pack/sniffer`, krok 3 (zadanie-assnif §10)
// SOS — STRATENÝ PES (4. 11. 2026, len TEST_BUILD): vyhlásenie · stránka psa · leták · plán · verejná `/lost/:slug`.
const PackSosNew = lazyPack(() => import("@/components/pack/sos/PackSosNew")); // kôš 3
const PackSosDetail = lazyPack(() => import("@/components/pack/sos/PackSosDetail")); // kôš 2
const PackSosFlyer = lazyPack(() => import("@/components/pack/sos/PackSosFlyer")); // kôš 3
const PackSosPlan = lazyPack(() => import("@/components/pack/sos/PackSosPlan")); // kôš 2
const PackSosVet = lazyPack(() => import("@/components/pack/sos/PackSosVet")); // kôš 3
const PackSosAid = lazyPack(() => import("@/components/pack/sos/PackSosAid")); // kôš 3 — prvá pomoc (17. 11. 2026)
const PackSosAbuse = lazyPack(() => import("@/components/pack/sos/PackSosAbuse")); // kôš 3 — nahlásiť týranie (20. 11. 2026)
const PackSosHub = lazyPack(() => import("@/components/pack/sos/PackSosHub")); // kôš 3 — SOS rozcestník pre odhláseného (21. 11. 2026)
const PackSosFound = lazyPack(() => import("@/components/pack/sos/found/PackSosFound")); // kôš 3 — Našiel som psa (14. 12. 2026, FOUND_ON)
// NAHLÁSIŤ NEBEZPEČENSTVO (20. 11. 2026, DANGER_ON = TEST_BUILD): rozcestie · nahlásenie · príroda · podnet · krajina · detail · plagát.
const PackDangerHub = lazyPack(() => import("@/components/pack/sos/danger/PackDangerHub")); // kôš 3
const PackDangerReport = lazyPack(() => import("@/components/pack/sos/danger/PackDangerReport")); // kôš 3
const PackDangerNature = lazyPack(() => import("@/components/pack/sos/danger/PackDangerNature")); // kôš 3
const PackDangerComplaint = lazyPack(() => import("@/components/pack/sos/danger/PackDangerComplaint")); // kôš 3
const PackDangerCountry = lazyPack(() => import("@/components/pack/sos/danger/PackDangerCountry")); // kôš 3
const PackDangerCase = lazyPack(() => import("@/components/pack/sos/danger/PackDangerCase")); // kôš 2
const PackDangerPoster = lazyPack(() => import("@/components/pack/sos/danger/PackDangerPoster")); // kôš 3
const BazaarListingPage = lazyPack(() => import("@/components/pack/bazaar/BazaarListing")); // kôš 2 — detail inzerátu BAZAAR (12. 12. 2026, len DEV)
const BazaarNew = lazyPack(() => import("@/components/pack/bazaar/BazaarNew")); // kôš 3 — sprievodca „Pridať ponuku“
const PackKlinika = lazyPack(() => import("@/components/pack/klinika/PackKlinika")); // kôš 2 — profil kliniky
const PackPlace = lazyPack(() => import("@/components/pack/miesto/PackPlace")); // kôš 2 — profil miesta (parkovisko, unikát), 23. 11. 2026
const PackVizia = lazyPack(() => import("@/components/pack/vizia/PackVizia")); // kôš 2 — Čo staviame (plány ako príspevky AINUBISA), 23. 11. 2026
const PackSosCard = lazyPack(() => import("@/components/pack/dogCard/PackSosCard")); // kôš 3
const PackDogCard = lazyPack(() => import("@/components/pack/dogCard/PackDogCard")); // kôš 3
const LostPublic = lazy(() => import("./pages/LostPublic.tsx")); // verejná, bez prihlásenia, noindex
const MarketPublic = lazy(() => import("./pages/MarketPublic.tsx")); // MARKET — verejný inzerát bez prihlásenia, noindex (13. 12. 2026)
const FoundPublic = lazy(() => import("./pages/FoundPublic.tsx")); // verejná „Našiel som psa“ bez prihlásenia, má sa nájsť cez Google (FOUND_ON, LIVE 22. 12. 2026)
const DangerPublic = lazy(() => import("./pages/DangerPublic.tsx")); // verejná, bez prihlásenia, noindex (DANGER_ON)
const PackAinubis = lazyPack(() => import("./pages/PackAinubis.tsx")); // kostra AINUBISA — `/pack/ainubis` (rozhodnutia 4A+5A, 21. 9. 2026)
const PackDogQuiz = lazyPack(() => import("./pages/PackDogQuiz.tsx")); // fullscreen kvíz (zadanie-mypack-petpas-2026-08-06 §6)
const PackChronicle = lazyPack(() => import("./pages/PackChronicle.tsx")); // KRONIKA = denník + galéria (8. 10. 2026)
const PackDogIdModules = lazyPack(() => import("./pages/PackDogIdModules.tsx")); // DOG ID = moduly (8. 10. 2026)
const PackDogIdFlow = lazyPack(() => import("./pages/PackDogIdFlow.tsx")); // kvízy DOG ID v appke (nákres 1. 11., Matejove úpravy 2. 11.)
const DogIdQuizRoute = lazyPack(() => import("./pages/PackDogIdFlow.tsx").then((m) => ({ default: m.DogIdQuizRoute })));
// /magnet ZANIKOL (Matej 15. 11. 2026: „/magnet zaniká nebudeme ho potrebovať keďže sme free“).
// Staré odkazy: výlety → verejná /map (tá istá obrazovka), všetko ostatné → /app.
const MagnetZanikol = () => { const { pathname, search } = useLocation(); const v = pathname.match(/^\/magnet\/vylety(\/.*)?$/); return <Navigate to={v ? `/map${v[1] || ''}${search}` : '/'} replace />; };
// /app → / (FLIP 17. 11. 2026): nový web je hlavná stránka. Dotaz a kotva idú ďalej —
// návrat zo Stripe (`?vstupne=cs_…`), portál a odkazy `/app#badges` z mailov a zo /story.
/* Sieň psov (Matej 21. 11. 2026: „nie /wall ale hall mi príde lepšie — presmeruj to“): staré adresy steny
   (/wall, /grid, odkazy v rozoslaných mailoch) idú na /hall aj s `?dog=` / `?focus=` / `?reveal=`. */
const NaHall = () => { const { search, hash } = useLocation(); return <Navigate to={`/hall${search}${hash}`} replace />; };
const AppNaKoren = () => { const { search, hash } = useLocation(); return <Navigate to={`/${search}${hash}`} replace />; };
const NatureRoute = () => { const [q] = useSearchParams(); return q.get('view') === 'result' ? <PackNatureQuiz /> : <PackDogIdFlow mode="nature" />; };
const PackNatureQuiz = lazyPack(() => import("./pages/PackNatureQuiz.tsx")); // osobnostný kvíz element+úloha (zadanie-osobnostny-kviz-2026-08-06)
// Brána appky (/login) texty appky nepotrebuje (kľúče `login.*`, `appEntry.*` sú v kuse `boot`) — v boot-only režime ich nečaká,
// prídu v idle po vykreslení brány (LanguageContext). Inde (web, appka po štarte inde) ako každá obrazovka s `pack.*` textami.
const Login = lazy(() => Promise.all([import("./pages/Login.tsx"), isBootOnly() ? null : ensurePackDict()]).then(([m]) => m));
const Admin = lazyPack(() => import("./pages/Admin.tsx"));
// DEV-only dielňa hero radu — pyramída svorky pri 1–20 psoch (route nižšie za import.meta.env.DEV)
const HeroLab = lazy(() => import("./pages/HeroLab.tsx"));
// DEV-only pieskovisko homepage — WALL/GLOBE. `/` sa NEMENÍ (CLAUDE.md lock).
// Namontuje ho `LabShell` ako panel homepage, priamu routu už nemá.

// LAB stránky svetlého režimu (DEV ONLY) — pozri src/lib/labTheme.ts
// LAB SHELL — jeden rám pre celý svetlý web: horný nav sa montuje RAZ, obsah sa
// pod ním posúva vodorovne. Všetky štyri *-lab cesty mieria na TEN ISTÝ element,
// takže React rám nechá stáť a prepne sa len panel (žiadne načítanie stránky).
const LabShell = lazy(() => import("./components/lab/LabShell"));
// ONEPAGE (film) zanikol s FLIPom 17. 11. 2026 — konzerva je vetva `version1` vo vystupy/web.
const Entry = lazy(() => import("./pages/Entry.tsx"));
// Výzva „TVÁR TVOJHO PSA" — jeden vstup do nového heroflowu (WE NEED YOU, zrušený výber fotky na portáli).
const PhotoInvite = lazy(() => import("./components/gods/PhotoInvite.tsx"));
// Heroglyph sales page — REVÍZIA 2026-07-13: vraciame do flow /entry → /heroglyph → /heroglyph/intro (redizajn).
// (stará sales stránka pages/Heroglyph.tsx sa od 7. 10. 2026 nenačítava — /heroglyph → /#heroglyph)
const CertRender = lazy(() => import("./pages/CertRender.tsx"));
const InvoiceRender = lazy(() => import("./pages/InvoiceRender.tsx"));
const ShareRender = lazy(() => import("./pages/ShareRender.tsx"));
const DogShare = lazy(() => import("./pages/DogShare.tsx"));

// Fullscreen div — no spinner/text, so nothing brand-foreign flashes while a route
// chunk loads.
//
// ⚠️ FARBU URČUJE CESTA (2026-09-01). Do 1. 9. tu stála natvrdo čierna a platilo to,
// kým bol každý povrch tmavý. Odkedy sa `/pack` prezlieka do papyrusu, znamenala tá
// čierna bliknutie tmy pred každým vstupom do prezlečenej stránky — Matej: „sekunda
// pred načítaním sa stále zobrazuje tmavé pozadie". Naplocho ju prefarbiť nemožno:
// slúži aj WALL, heroglyph flow a /spiral, kde by z nej bolo biele bliknutie.
// Zoznam prezlečených ciest drží `isPaperRoute` v packTheme.ts — pri prezliekaní
// ďalšieho povrchu sa dopĺňa TAM, nie tu.
const RouteFallback = () => {
  const { pathname } = useLocation();
  const paper = usePaperRoute(pathname);
  // Appka medzi stránkami (10. 11. 2026). Homepage nie: po nej ide papyrusová kostra FEEDu, modrá by blikla navyše.
  if (APP_NEW && pathname.startsWith("/pack/")) return <PackLoader />;
  return <div style={{ position: "fixed", inset: 0, background: paper ? PAPER_BG : "#000" }} />;
};


// ═══════════════════════════════════════════════════════════════════════════
// NOVÝ HEROFLOW — PREPÍNAČ (23. 9. 2026)
//
// Matej 23. 9.: „nerobíme to na live! robíme to na dev, každý deň urobíme
// 1-2 obrazovky nech to odsýpa."
//
// 🔴 PRETO `import.meta.env.DEV`, A NIE OBYČAJNÉ ZAVESENIE. `npm run go-live`
//    vyváža CELÝ `main`, nie vybraný commit. Presne tak sa 1. 9. 2026 nový
//    vstup neplánovane odviezol na ostrý web v cudzom deploy commite
//    `24382ba` „Nasadenie /pack" a 15 dní tam stál nepreverený. Za touto
//    bránou sa do produkčného buildu nedostane ani vtedy, keď niekto
//    medzitým deployuje z inej session.
//
// 🔴 DO PRODUKCIE SA TO SMIE PUSTIŤ AŽ S MULTI-MÓDOM. `dogyptStore.ts` pri
//    `extraDogs`: „krok 3 NESMIE ísť na produkciu bez [multi-módu] — inak si
//    niekto naklikal troch psov, zaplatil raz a dostal jeden heroglyf."
//    Dnes je cena natvrdo €11 na troch miestach (`dogyptStore.ts:88`,
//    `CheckoutScreen.tsx:169`, `create-checkout/index.ts:122`) a Stripe
//    dostáva `quantity: 1`.
//
// Prepínač má JEDEN zdroj — `src/lib/flowMode.ts`. Pýtajú sa ho aj obrazovky
// (PhotoScreen kvôli guardu), takže tu sa iba importuje.
// ═══════════════════════════════════════════════════════════════════════════

// Capture ?ref=<code> on every navigation (first-touch wins). Must live inside
// BrowserRouter to read the live location.
/** AINUBIS (a s ním Supabase klient) až po načítaní stránky — prvý obraz ho nepotrebuje
 *  a na pomalom mobile mu bral linku (perf 7. 10. 2026). */
function LateAinubis() {
  const [on, setOn] = useState(false);
  const { pathname } = useLocation();
  // Vstup, krst a prihlásenie widget aj tak skrývajú (`isAinubisHidden`: mimo /pack a verejných ciest) — chunk (48 kB + Supabase)
  // sa tam netiahne, kým sa človek nedostane na cestu, kde bublina môže byť (perf štart appky 15. 12. 2026).
  const skryty = /^\/(join|heroglyph|login|welcome|checkout|payment)(\/|$)/.test(pathname);
  useEffect(() => { if (skryty) return; void afterLoad().then(() => setOn(true)); }, [skryty]);
  return on ? <AinubisWidget /> : null;
}

/** Hostiteľ prehrávača podcastov (PodPlayer + zvitky ≈ 60 kB) až keď človek vstúpi do /pack — na Vstupe a pri krste
 *  nemá čo hrať. Raz zapnutý ostáva (hrá aj po odchode z /pack). */
function PodFullHostLate() {
  const { pathname } = useLocation();
  const [on, setOn] = useState(false);
  // Bez session /pack hneď presmeruje na prihlásenie (PackGate) — vtedy prehrávač nenačítaj.
  useEffect(() => { if (/^\/pack(\/|$)/.test(pathname) && (NOAUTH_DEV || hasStoredSessionOrAuthReturn())) setOn(true); }, [pathname]);
  return on ? <Suspense fallback={null}><PodFullHost /></Suspense> : null;
}

/** NA POZADÍ SI PREDČÍTA ĎALŠÍ KROK CESTY NOVÉHO ČLOVEKA (appka, perf 15. 12. 2026): Vstup → krst → prihlásenie → FEED.
 *  Prechod potom nečaká na načítanie a parsovanie JS (z disku telefónu je prekážka CPU, nie sieť). Beží až v idle okne,
 *  po jednom balíku, aby nič nepadlo na ťuk. Len appka — na webe by to zbytočne ťahalo dáta. Moduly sa len načítajú, nič
 *  sa nevykresľuje ani nepresmerúva. */
// Kľúč pravidla sa testuje proti `pathname + search` (brána `/login` vs. `/login?app=1&joined=1` po vstupe).
const PREDCITAJ: [RegExp, (() => Promise<unknown>)[]][] = [
  // Po vstupe (pravidlá → povolenia → FEED): FEED a texty appky.
  [/^\/login\?.*joined=1/, [
    () => ensurePackDict(),
    () => import("./pages/Pack.tsx"),
  ]],
  // Brána appky („Vytvoriť / Mám účet“): Vstup sa načíta, kým človek číta bránu.
  [/^\/login(\/|\?|$)/, [
    () => import("@/components/onboard/OnboardFlow"),
    () => import("@/components/screens/KrstScreens"),
  ]],
  [/^\/join(\/|$)/, [
    () => import("@/components/screens/KrstScreens"),
    () => import("@/pages/Login.tsx"),
    () => import("@/components/app/AppEntry"),
  ]],
  // Texty appky (≈ 400 kB) až od krstu — na Vstupe by ich parse padol do ťukania.
  [/^\/heroglyph\/(krst|ziskal)(\/|$)/, [
    () => ensurePackDict(),
    () => import("@/pages/Login.tsx"),
    () => import("@/components/app/AppEntry"),
    () => import("./pages/Pack.tsx"),
  ]],
];
function PredcitajDalsiKrok() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (!IS_APP) return;
    const rule = PREDCITAJ.find(([rx]) => rx.test(pathname + search));
    if (!rule) return;
    let off = false;
    const w = window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (n: number) => void };
    let h = 0;
    const schedule = (f: () => void) => { h = w.requestIdleCallback ? w.requestIdleCallback(f, { timeout: 4000 }) : window.setTimeout(f, 800); };
    const run = (i: number) => {
      if (off || i >= rule[1].length) return;
      schedule(() => { if (off) return; void Promise.resolve().then(rule[1][i]).catch(() => null).then(() => run(i + 1)); });
    };
    // Prvý obraz kroku dostane pokoj: predčítanie začne až po afterLoad (LCP + ticho), nie hneď po prechode.
    void afterLoad().then(() => run(0));
    return () => { off = true; if (h) { if (w.cancelIdleCallback) w.cancelIdleCallback(h); else window.clearTimeout(h); } };
  }, [pathname, search]);
  return null;
}

/** Toastery (~35 kB: sonner, radix, toast) až po vykreslení stránky — na /dog sa ťahali pred
 *  fotkou psa (perf fáza 3, 7. 10. 2026). V appke a admine hneď: tam toast prichádza po akcii
 *  a sonner toast vyslaný pred montážou Toastera zahodí. */
function LateToasters() {
  const [on, setOn] = useState(() => /^\/(pack|admin)(\/|$)/.test(window.location.pathname));
  useEffect(() => { if (!on) void afterLoad().then(() => setOn(true)); }, [on]);
  return on ? <><Toaster /><Sonner /></> : null;
}

/** Výzva „TVÁR TVOJHO PSA" (+ HandIcons, framer-motion, flowPanel) až po vykreslení stránky —
 *  alebo hneď, keď ju niekto zavolá skôr (`PHOTO_INVITE_NEEDED`; požiadavka počká v lib/photoInvite). */
function LatePhotoInvite() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (on) return;
    const go = () => setOn(true);
    void afterLoad().then(go);
    window.addEventListener(PHOTO_INVITE_NEEDED, go);
    return () => window.removeEventListener(PHOTO_INVITE_NEEDED, go);
  }, [on]);
  return on ? <PhotoInvite /> : null;
}

/** Šat a sonda vstupu (flowRedress, flowFill) sa sťahujú LEN na cestách vstupu a v dielni —
 *  mimo nich vracajú `null`, no ich kód (+ HandIcons, flowPaleSkin…) sa ťahal na každej stránke
 *  (perf fáza 2, 7. 10. 2026). Zoznam = FLOW_PATHS v flowRedress.tsx + /lab (pri zmene meň oba). */
function OnFlowPaths({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return /^\/(heroglyph|checkout|payment|welcome|lab|join)(\/|$)/.test(pathname) ? <>{children}</> : null;
}

/** /pack bez session rovno na prihlásenie — nie cez 1,4 MB appky (perf fáza 2, 7. 10. 2026).
 *  🔴 MUSÍ to byť komponent, nie výraz v `element={…}`: `App` sa vykreslí RAZ, takže výraz
 *  zamrzol v stave pri načítaní stránky. Kto prišiel neprihlásený (zo Stripe, z /wall) a prihlásil
 *  sa až potom, toho /pack posielal na /login a /login späť — slučka ~12×/s (PostHog 12.–23. 10.,
 *  10 členov, Janka 394 kôl). Komponent sa vyhodnotí pri každom vstupe na /pack. */
function PackGate() {
  if (NOAUTH_DEV || hasStoredSessionOrAuthReturn()) return <Pack />;
  return <Navigate to={`/login?return=${encodeURIComponent("/pack" + window.location.search)}`} replace />;
}

/** Brána zmazania účtu len na /pack — inde (film, heroflow) sa Supabase klient nesťahuje. */
function OnPackDeletionGate() {
  const { pathname } = useLocation();
  // Brány nie sú na prvý obraz: spúšťajú sa v idle okne (fallback 1,5 s), správanie bran ostáva.
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (idle) return;
    const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (n: number) => void });
    if (ric.requestIdleCallback) {
      const h = ric.requestIdleCallback(() => setIdle(true), { timeout: 1500 });
      return () => ric.cancelIdleCallback?.(h);
    }
    const t = window.setTimeout(() => setIdle(true), 1500);
    return () => window.clearTimeout(t);
  }, [idle]);
  return idle && /^\/pack(\/|$)/.test(pathname) ? <QuietSuspense><AccountDeletionGate /><PawmateDepartureGate /></QuietSuspense> : null;
}

/** Občianstvo v appke (nákup cez App Store / Google Play): jedna vrstva nad celou appkou, otvára ju `openClenstvo()`. */
function ClenstvoHost() {
  const [odkial, setOdkial] = useState<string | null>(import.meta.env.DEV && new URLSearchParams(window.location.search).has('clenstvo') ? 'nahlad' : null);
  useEffect(() => {
    const f = (e: Event) => setOdkial(String((e as CustomEvent).detail ?? ''));
    window.addEventListener(CLENSTVO_OTVOR, f);
    return () => window.removeEventListener(CLENSTVO_OTVOR, f);
  }, []);
  return odkial === null ? null : <QuietSuspense><ClenstvoVrstva odkial={odkial} onClose={() => setOdkial(null)} /></QuietSuspense>;
}

/** KRST JE POVINNÝ (Matej 12. 12. 2026, varianta A): kto má účet, ale ani jedného pokrsteného psa, do /pack
 *  nevojde — ide na krst. Kontrola raz za načítanie; `lib/krst` (a s ním Supabase) sa ťahá len na /pack. */
let krstChecked = false;
// 🔴 OPRAVA 13. 12. 2026 (E2E): brána sa pýtala HNEĎ pri prvom /pack — po čerstvom prihlásení (kód na webe, odkaz z mailu)
// ešte session nebola, `needsKrst` vrátil false, príznak sa zapísal a druhýkrát sa už nespýtala ⇒ človek s nedokončeným
// krstom skončil vo FEEDe. Teraz: kontrola LEN so session a znova pri každom prihlásení (onAuthStateChange).
// Popri krste pošle aj na Dnešný sumár, ak ho po zapečatení ešte nevidel.
function OnPackKrstGate() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!ONBOARD_V2 || NOAUTH_DEV || !/^\/pack(\/|$)/.test(pathname)) return;
    let off = false;
    let unsub: (() => void) | undefined;
    void Promise.all([import('@/lib/krst'), import('@/integrations/supabase/client')]).then(([m, { supabase }]) => {
      const check = async () => {
        if (off || krstChecked) return;
        const { data: { session } } = await supabase.auth.getSession();
        if (!session || off || krstChecked) return;
        krstChecked = true;
        try {
          if (await m.needsKrst()) { m.setKrst(true); navigate(m.KRST_START, { replace: true }); return; }
          if (await m.needsKrstSummary()) navigate(m.KRST_SUMMARY, { replace: true });
        } catch { krstChecked = false; }
      };
      void check();
      const { data } = supabase.auth.onAuthStateChange((ev, s) => {
        if (ev === 'SIGNED_OUT') krstChecked = false;
        // ⚠️ Mimo callbacku (setTimeout): volanie supabase vnútri onAuthStateChange zamkne klienta (supabase-js v2).
        else if (s) window.setTimeout(() => void check(), 0);
      });
      unsub = () => data.subscription.unsubscribe();
    }).catch(() => null);
    return () => { off = true; unsub?.(); };
  }, [pathname, navigate]);
  return null;
}

function RefCapture() {
  const location = useLocation();
  const { lang } = useLang();
  useEffect(() => {
    captureRefFromSearch(location.search);
  }, [location.search]);
  useEffect(() => {
    captureAttribution();
  }, []);
  useEffect(() => {
    setAnalyticsLang(lang);
  }, [lang]);
  useEffect(() => {
    // Cesty pod /pack idú do PostHogu maskované (`/pack/map/:country/:slug`) — inak sa
    // heatmapa rozdrobí na stovky jednorazových URL. Viď `lib/packAnalytics.ts`.
    trackPageview(maskPath(location.pathname));
    trackPackRoute(location.pathname);
  }, [location.pathname]);
  return null;
}

const App = () => (
  <HelmetProvider>
    <LanguageProvider>
      <QuietSuspense>
        <LateToasters />
      </QuietSuspense>
      <BrowserRouter>
        <RefCapture />
        <AppRouteGuard />
        <OnPackDeletionGate />
        <OnPackKrstGate />
        {(HAS_STORE || import.meta.env.DEV) && <ClenstvoHost />}
        {/* Psia packa + stopy na pozadí verejného webu (len myš; /pack, /admin a appka nie) */}
        <PawTrail />
        <QuietSuspense>
          <ConsentBanner />
        </QuietSuspense>
        <QuietSuspense>
          <LateAinubis />
        </QuietSuspense>
        {SHOW_DEVNAV && <Suspense fallback={null}><DevNav /></Suspense>}
        <QuietSuspense>
          <LatePhotoInvite />
        </QuietSuspense>
        {/* Bledý šat + progresbar pre STARÉ obrazovky flow. Bez neho by nové
            obrazovky (dogs, email, why) boli papyrusové a zvyšok čierny.
            Vrstva je zapuzdrená v `[data-flow-skin="pale"]`, takže netečie
            na Terms/Vision/Login. Prepnúť späť na tmavý: dev menu. */}
        {NEW_HEROFLOW && (
          <OnFlowPaths>
            <Suspense fallback={null}>
              <FlowRedress />
            </Suspense>
            <Suspense fallback={null}>
              <FlowFillProbe />
            </Suspense>
          </OnFlowPaths>
        )}
        {/* Testovacie dáta z dielne. Visí NAD routami, aby bežal aj v ráme,
            ktorý dielňa otvorí — rám je vlastný dokument s prázdnym store. */}
        {NEW_HEROFLOW && import.meta.env.DEV && (
          <Suspense fallback={null}>
            <DevSeedBoot />
          </Suspense>
        )}
        {POD_PLAYER_ON && <PodFullHostLate />}
        <PredcitajDalsiKrok />
        <ErrorBoundary>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* FLIP 7. 10. 2026 (Matej): hlavný web = scrollovací FILM (začína planétkou),
                  nie grid. „/wall je grid, na ktorý sa človek dostane zo spodného navu."
                  Staré verejné stránky (/vision, /religion, /about, /spiral) sú dnes
                  súčasťou filmu — presmerované, aby žil každý odkaz v rozoslaných mailoch. */}
              {/* FLIP 17. 11. 2026 (Matej): hlavná stránka = NOVÝ WEB (predtým `/app`), film zanikol. */}
              <Route path="/" element={<AppWeb />} />
              <Route path="/onepage" element={<Navigate to="/" replace />} />
              {/* /wall = ten istý film, otvorený rovno na BLEDEJ stene (Matej 7. 10.:
                  „tmavá aktuálna stena zaniká… pracujeme len s tým novým bledým dizajnom"). */}
              {/* Od FLIPu 17. 11. je stena sekcia `#join` nového webu (Matej: „wall zostáva, je to databáza fotiek psov“). */}
              {/* 21. 11. 2026: stena = Sieň psov na /hall (tá istá stránka, otvorená na stene); /wall a /grid presmerované. */}
              <Route path="/hall" element={<AppWeb />} />
              <Route path="/wall" element={<NaHall />} />
              <Route path="/grid" element={<NaHall />} />
              <Route path="/spiral" element={<Navigate to="/" replace />} />
              <Route path="/vision" element={<Navigate to="/" replace />} />
              <Route path="/religion" element={<Navigate to="/" replace />} />
              <Route path="/about" element={<Navigate to="/" replace />} />
              <Route path="/betavision" element={<Navigate to="/" replace />} />
              {/* LAB — svetlý (papyrusový) web, dev-only pieskovisko.
                  `/wall-lab` = homepage (GLOBE + spodná lišta), ostatné cesty sú
                  sekcie toho istého rámu. Ostré `/`, `/religion`, `/vision`,
                  `/about` ostávajú nedotknuté. */}
              {import.meta.env.DEV && (
                <>
                  <Route path="/wall-lab" element={<LabShell />} />
                  <Route path="/vision-lab" element={<LabShell />} />
                  <Route path="/religion-lab" element={<LabShell />} />
                  <Route path="/about-lab" element={<LabShell />} />
                </>
              )}


              {/* /entry — verejná conviction gate PRED flow (2026-07-12). CTA → /heroglyph/intro. */}
              {/* Nový vstup nemá `/entry` ani predajnú `/heroglyph` (Matej 6. 10. 2026) —
                  všetky staré odkazy idú na meno. Starý flow (LIVE) ostáva nezmenený. */}
              <Route path="/entry" element={NEW_HEROFLOW ? <Navigate to="/heroglyph/name" replace /> : <Entry />} />

              {/* Heroglyph flow — prefix /heroglyph/<step> (14 krokov + nepočítaný intro predkrok).
                  /heroglyph sales page retirovaná → redirect na /entry (pokryje všetky staré CTA/inbound linky).

                  🔴 VRÁTENÉ 15. 9. 2026 DO STAVU Z 24. 8. (Matej: „ja chcem IBA HEROFLOW do
                  pôvodnej podoby pred tým ako sme ho zmenili … IBA HEROFLOW od /entry - po welcome").
                  Prepísaný vstup z 28.–31. 8. (fotka prvá, krok MULTI PES, e-mail, „prečo heroglyf",
                  zrušené papierovačky, bledý šat) sa 1. 9. NEPLÁNOVANE odviezol na ostrý web
                  v deploy commite `24382ba` „Nasadenie /pack" a 15 dní tam stál nepreverený.
                  Kód si to pýtal sám — `dogyptStore.ts` pri `extraDogs` hovorí:
                  „krok 3 NESMIE ísť na produkciu bez [multi-módu] — inak si niekto naklikal
                  troch psov, zaplatil raz a dostal jeden heroglyf."

                  Obrazovky nového vstupu sa NEMAZALI, len sa sem nevešajú: `DogsScreen`,
                  `EmailScreen`, `WhyScreen`, `CropScreen`, `CountryPick`, `AboutScreen`,
                  `FlowPhases`, `flowPaleSkin.ts`, `flowRedress.tsx` ležia ďalej v `screens/`.
                  Pri veľkom launchi sa vráti späť tento blok + `<FlowRedress />` v strome vyššie. */}
              {/* Stránka /heroglyph NEEXISTUJE (Matej 7. 10. 2026: „Heroglyph stránka nemá existovať … presmeruj ju na heroglyph sekciu“).
                Vstup do flow = FLOW_FIRST_STEP (/heroglyph/name), nie /heroglyph. */}
              {/* NOVÝ ONBOARDING (10. 12. 2026) — za `ONBOARD_V2`, starý vstup ostáva. */}
              {ONBOARD_V2 && <Route path="/join" element={<Navigate to="/join/hello" replace />} />}
              {ONBOARD_V2 && <Route path="/join/:step" element={<OnboardFlow />} />}
              {ONBOARD_V2 && <Route path="/heroglyph/krst" element={<KrstIntroScreen />} />}
              {ONBOARD_V2 && <Route path="/heroglyph/ziskal" element={<KrstGainScreen />} />}
              <Route path="/heroglyph" element={<Navigate to="/#heroglyph" replace />} />
              {/* ── NOVÝ VSTUP (DEV) — poradie z `cdb9df2` (31. 8. 2026) ──
                  fotka → meno → ĎALŠÍ PSI → e-mail → prečo heroglyf → plemeno → …
                  → povaha → VÝREZ → odhalenie → odkaz.
                  `intro` a `about` sú redirecty, nie mŕtve routy: staré odkazy
                  a záložky musia niekam dôjsť. */}
              {NEW_HEROFLOW ? (
                <>
                  <Route path="/heroglyph/intro" element={<Navigate to="/heroglyph/name" replace />} />
                  <Route path="/heroglyph/photo" element={<PhotoScreen />} />
                  <Route path="/heroglyph/name" element={<NameScreen />} />
                  <Route path="/heroglyph/dogs" element={<DogsScreen />} />
                  <Route path="/heroglyph/email" element={<EmailScreen />} />
                  {/* 🔴 PREČO HEROGLYF JE ODVESENÉ (Matej 24. 9. 2026: *„zmaž to,
                      to je neaktuálna obrazovka"*). Nie je to mŕtva routa, ale
                      REDIRECT — rovnako ako `intro` a `about`: staré odkazy,
                      záložky a šípka späť musia niekam dôjsť, a to niekam je
                      krok, ktorý ho v reťazi nahradil.
                      ⚠️ Komponent `WhyScreen.tsx` sa NEMAŽE, len ho nikto nevolá;
                         vrátiť ho je jeden riadok. */}
                  <Route path="/heroglyph/why" element={<Navigate to="/heroglyph/essence" replace />} />
                  {/* PODSTATA (24. 9. 2026) — pohltila štyri routy `dog-gender`,
                      `dog-fate`, `dog-colour`, `dog-bloodline`. Tie sa NEMAŽÚ:
                      starý (LIVE) vstup ide ďalej cez ne, tento rez je zatiaľ
                      len v DEV. */}
                  <Route path="/heroglyph/essence" element={<EssenceScreen />} />
                  <Route path="/heroglyph/about" element={<Navigate to="/heroglyph/breed" replace />} />
                  <Route path="/heroglyph/crop" element={<CropScreen />} />
                  {/* Dielňa vstupu — zoznam povrchov + rám. `/lab/scena` je
                      ľahká tapeta pre popupy (stena ťahá psov z produkcie). */}
                  <Route path="/lab/heroflow" element={<HeroflowLab />} />
                  <Route path="/lab/scena" element={<LabScene />} />
                </>
              ) : (
                <>
                  <Route path="/heroglyph/intro" element={<IntroScreen />} />
                  <Route path="/heroglyph/name" element={<NameScreen />} />
                  <Route path="/heroglyph/photo" element={<PhotoScreen />} />
                </>
              )}
              {/* 🔴 JEDNA ROUTA, DVE OBRAZOVKY podľa režimu vstupu (24. 9. 2026).
                  Nový vstup dostáva zliatu obrazovku PATRÓN (plemeno + kríženec +
                  patrón + zápis do heroglyfu naraz), LIVE ide ďalej cez pôvodnú
                  `BreedPatronScreen` s dvoma podkrokmi.
                  ⚠️ Cesta sa NEMENÍ zámerne: `EssenceScreen`, pruh postupu
                     (`flowRedress.tsx`), ksichty (`hekthorFaces.ts`) aj dielňa na
                     ňu už ukazujú, a druhá routa pre to isté miesto v reťazi by
                     znamenala dve poradia vstupu.
                  ⚠️ Vetvenie je TU, nie v komponente: obrazovka, ktorá si sama
                     rozhoduje, či je stará alebo nová, sa nikdy nedá zmazať. */}
              <Route
                path="/heroglyph/breed"
                element={NEW_HEROFLOW ? <PatronScreen /> : <BreedPatronScreen />}
              />
              <Route path="/heroglyph/ranking" element={<RankingScreen />} />
              {/* 🔴 JEDNA ROUTA, DVE OBRAZOVKY podľa režimu vstupu (25. 9. 2026) —
                  ten istý recept ako `/heroglyph/breed` a `/heroglyph/dog-character`.
                  Nový vstup dostáva MAJITEĽA (poradie z kroku 2 + meno + pohlavie +
                  jeden dátum, z ktorého sa dopočítajú obidva horoskopy), LIVE ide
                  ďalej cez pôvodnú trojicu `owner-info` → `owner-zodiac` →
                  `owner-final`.
                  ⚠️ Tie tri routy sa NEMAŽÚ a ostávajú zavesené — LIVE vstup po nich
                     chodí. Z reťaze NOVÉHO vstupu sú odvesené (`flowRedress.tsx`),
                     takže sa do nich ťuknutím nedá dostať; priamy odkaz áno. */}
              <Route
                path="/heroglyph/owner-info"
                element={NEW_HEROFLOW ? <OwnerScreen /> : <OwnerInfoScreen />}
              />
              <Route path="/heroglyph/owner-zodiac" element={<OwnerZodiacScreen />} />
              <Route path="/heroglyph/owner-final" element={<OwnerFinalScreen />} />
              <Route path="/heroglyph/dog-gender" element={<DogGenderScreen />} />
              <Route path="/heroglyph/dog-fate" element={<DogFateScreen />} />
              <Route path="/heroglyph/dog-colour" element={<DogColourScreen />} />
              <Route path="/heroglyph/dog-bloodline" element={<DogBloodlineScreen />} />
              {/* 🔴 JEDNA ROUTA, DVE OBRAZOVKY podľa režimu vstupu (25. 9. 2026) —
                  ten istý recept ako `/heroglyph/breed`. Nový vstup dostáva POVAHU
                  (Hektor hore, rám a výber v jednej doske), LIVE ide ďalej cez
                  pôvodnú `DogCharacterScreen`.
                  ⚠️ Cesta sa NEMENÍ zámerne: pruh postupu (`flowRedress.tsx`),
                     ksichty (`hekthorFaces.ts`), `CropScreen` aj dielňa na ňu už
                     ukazujú. */}
              <Route
                path="/heroglyph/dog-character"
                element={NEW_HEROFLOW ? <CharacterScreen /> : <DogCharacterScreen />}
              />
              {/* Nový vstup: ODHALENIE + ODKAZ na jednej obrazovke (25. 9. 2026,
                  nákres `plany/nakres-chvost-flowu-2026-09-25.html`). LIVE ide
                  ďalej cez `HeroglyphRevealScreen` → `/heroglyph/message`. */}
              <Route
                path="/heroglyph/reveal"
                element={NEW_HEROFLOW ? <FlowRevealScreen /> : <HeroglyphRevealScreen />}
              />
              <Route path="/heroglyph/message" element={<MessageScreen />} />
              {/* Finále po platbe nového vstupu (svorka): Hektor → poradie → NA STENU
                  (26. 9. 2026). Starý tok ostáva na /welcome. */}
              <Route path="/heroglyph/welcome" element={<FlowWelcomeScreen />} />

              {/* Checkout — Stripe (flat, success_url je /welcome) */}
              {/* Nový vstup: POKLADŇA = checkout + platba na jednej obrazovke,
                  platí celú svorku (25. 9. 2026). LIVE ide ďalej dvojicou
                  `CheckoutScreen` → `PaymentScreen`. */}
              {/* POKLADŇA €11 VYPNUTÁ (Matej 15. 11. 2026: *„treba opraviť aj tú pokladňu predsa“*): heroglyf je zadarmo,
                  starý odkaz aj návrat zo Stripe (`create-checkout` cancel_url) idú na dobrovoľné vstupné.
                  Bez psa v koncepte pošle vstupné človeka na začiatok heroflowu (useFlowGuard). */}
              <Route path="/checkout" element={NEW_HEROFLOW ? <Navigate to="/heroglyph/vstupne" replace /> : <CheckoutScreen />} />
              {/* KONIEC FLOWU (11. 11. 2026): odhalenie vedie sem, nie na `/checkout`. Pokladňa €11 je od
                  15. 11. 2026 vypnutá (presmerovanie vyššie, `plany/zadanie-platby-2026-11-11.md` §2). */}
              {NEW_HEROFLOW && <Route path="/heroglyph/vstupne" element={<FlowVstupneScreen />} />}
              {/* C · ZADRŽANIE — „Nechcem platiť" z pokladne (len nový vstup). */}
              {NEW_HEROFLOW && <Route path="/heroglyph/stay" element={<FlowStayScreen />} />}
              <Route path="/payment" element={<PaymentScreen />} />
              <Route path="/welcome" element={<WelcomeScreen />} />
              {import.meta.env.DEV && (
                <Route path="/pack/_herolab" element={<HeroLab />} />
              )}
              <Route path="/terms" element={<Terms />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/app" element={<AppNaKoren />} />
              {/* /story — príbeh Hekthora, podstránka nového webu (nákres kolo 4, 11. 11. 2026) */}
              <Route path="/story" element={<StoryWeb />} />
              {/* ĎAKOVNÁ STRÁNKA po dare a po členskom — vlastná adresa kvôli meraniu (Matej 28. 12. 2026) */}
              <Route path="/thanks/:kind" element={<Thanks />} />
              {/* /map — verejná mapa výletov 1:1 s appkou (nákres 7. 11. 2026): všetky výlety na čítanie, zápis = popup appky */}
              <Route path="/map" element={<MagnetPreview kind="map"><PackMap /></MagnetPreview>} />
              <Route path="/map/triplist" element={<MagnetPreview kind="map"><PackTriplist /></MagnetPreview>} />
              <Route path="/map/:country/:slug" element={<MagnetPreview kind="map"><PackTripArticle /></MagnetPreview>} />
              <Route path="/map/:slug" element={<MagnetPreview kind="map"><PackTripArticle /></MagnetPreview>} />
              <Route path="/magnet/*" element={<MagnetZanikol />} />
              <Route path="/magnet" element={<MagnetZanikol />} />

              {/* Pack backoffice auth — magic link callback */}
              <Route path="/login" element={<Login />} />

              {/* Pozvánka pawmata — /pack/join/:token. ⚠️ ZÁMERNE BEZ `DEV_FULL` A BEZ
                  ČLENSTVA: prichádza sem človek, ktorý ešte nemá účet ani psa, takže
                  brána `/pack` by ho odmietla z definície. Statický segment `join`
                  vyhráva nad `/pack/dogs/:id` aj ostatnými, lebo je celý doslovný.
                  (plany/zadanie-clenovia-svorky-2026-09-12.md §5b) */}
              <Route path="/pack/join/:token" element={<PackJoin />} />
              <Route path="/will/:token" element={<PackWill />} />
              <Route path="/zavet/:token" element={<PackWill />} />

              {/* /pack — buyer backoffice (auth-gated) */}
              <Route path="/pack" element={<PackGate />} />
              <Route path="/pack/dogs/:id" element={<PackDogDetail />} />
              <Route path="/pack/dogs/:id/karticka" element={APP_NEW ? <PackDogCard /> : <Navigate to="/pack" replace />} />
              {/* Profil je na LIVE od 2026-08-06 (Matej: „profil sa bude upravovať v /profile").
                  Podmienka pre ceruzku v HeroCard — homepage je odteraz read-only a JEDINÉ miesto,
                  kde sa mení fotka a meno, je tu. Gate sa vrátiť nesmie bez vrátenia editácie
                  do HeroCard, inak si člen fotku nezmení vôbec. */}
              {/* Profil JA v6 (21. 10. 2026): `/pack/profile` = MÔJ PROFIL (kliky a čísla),
                  editor = UPRAVIŤ na `/pack/profile/edit`. Staré kotvy `#network`/`#pawmates`
                  a `?welcome`/`?edit` PackMe sám presmeruje do editora. */}
              <Route path="/pack/profile" element={<PackMe />} />
              <Route path="/pack/profile/edit" element={<PackProfile />} />
              {/* Read-profil majiteľa — /pack/u/:id (zadanie-profil-read-dog-2026-07-25 §3). Funguje
                  self; cudzí člen = graceful fallback („profile isn't public yet"), žiaden crash.
                  Fabrikovaní členovia zmazaní 2026-08-03. */}
              <Route path="/pack/u/:id" element={DEV_FULL ? <PublicProfile /> : <Navigate to="/pack" replace />} />
              {/* `/pack/u/:id/mate/:mateId` ZRUŠENÁ 26. 10. 2026 — PAWMATE nemá samostatný profil (model A, Matej: „ano"). */}
              {/* Map = povrch výletov (mapa + reálne tripy), LIVE schovaný (Matej 2026-07-08). V DEV_FULL ostáva.
                  Statické segmenty (triplist) vyhrávajú nad :slug. */}
              <Route path="/pack/map" element={<MapGate><PackMap /></MapGate>} />
              {/* TRIPLIST hub — Slice A (plany/zadanie-triplist-sliceA-2026-07-23.md) */}
              <Route path="/pack/map/triplist" element={<MapGate><PackTriplist /></MapGate>} />
              {/* iterácia 12 bod 5: ⤢ expand → SAMOSTATNÁ full-page article route (nie modal
                  v PackMap) — PackMap už nikdy nemountuje so slugom.
                  Krajina je vlastný segment (Matej 2026-08-03): `/pack/map/svk/:slug`. ISO3, lebo
                  ISO2 `sk` by sa v ceste čítalo ako jazyková mutácia. Stavať výhradne cez
                  tripPath() / tripPathById() z tripShared. */}
              <Route path="/pack/map/:country/:slug" element={<MapGate><PackTripArticle /></MapGate>} />
              {/* PRIBEH Z CESTY = `modal-as-route` (architektura v0, 22. 9. 2026): vrstva nad
                  clankom, ale s VLASTNOU adresou — da sa zdielat aj indexovat a prezije
                  obnovenie stranky. NIE `#hash`. Mountuje sa TA ISTA stranka, ktora si
                  z `:n` vyberie pribeh a vykresli ho ako vrstvu; keby to bola samostatna
                  stranka, navrat spat by pristal na vrchu clanku a stratil by kontext. */}
              <Route path="/pack/map/:country/:slug/pribeh/:n" element={<MapGate><PackTripArticle /></MapGate>} />
              {/* Starý tvar bez krajiny — drží staré odkazy nažive, PackTripArticle si sám
                  doplní krajinu a prepíše URL (replace). Statické segmenty vyššie vyhrávajú. */}
              <Route path="/pack/map/:slug" element={<MapGate><PackTripArticle /></MapGate>} />
              {/* ADD flow má vlastnú URL od začiatku (issue #35): `/pack/add/trip`, NIE `/pack/add`.
                  Medzikrok ADD → (trip · event · place · service) sa teraz nestavia, ale keď pribudne,
                  zasunie sa na `/pack/add` bez lámania uložených odkazov. Render = PackMap (ADD je
                  overlay nad živou leaflet mapou — GeometryPicker kreslí priamo do nej), stránka si
                  z pathname otvorí log formulár. */}
              <Route path="/pack/add/trip" element={<MapGate><PackMap /></MapGate>} />
              <Route path="/pack/add" element={<Navigate to="/pack/add/trip" replace />} />
              <Route path="/pack/dogs" element={DEV_FULL ? <PackDogs /> : <Navigate to="/pack" replace />} />
              {/* Kvíz = fullscreen route, nie modal (zadanie-mypack-petpas-2026-08-06 §6). `?dog=<id>`
                  predfiltruje na jedného psa (deep-link „✎" z karty psa), `?field=` skočí na krok.
                  Štyri segmenty → nekoliduje s `/pack/dogs/:id` vyššie. */}
              {/* KRONIKA — kôš 2 (čítanie, lišta ostáva). Statický segment vyhráva nad `/pack/dogs/:id`. */}
              <Route path="/pack/dogs/chronicle" element={DEV_FULL ? <PackChronicle /> : <Navigate to="/pack" replace />} />
              {/* DOG ID · MODULY — kôš 2, rozcestník ZÁKLAD · OSOBNOSŤ · ZÁVET (lock dogs-dogid §REVÍZIA 8. 10.).
                  `dogid`, nie `id`: segment `id` by sa čítal ako identifikátor psa. */}
              <Route path="/pack/dogs/dogid" element={!DEV_FULL ? <Navigate to="/pack" replace /> : APP_NEW ? <PackDogIdFlow mode="modules" /> : <PackDogIdModules />} />
              <Route path="/pack/dogs/quiz/:key" element={!DEV_FULL ? <Navigate to="/pack" replace /> : APP_NEW ? <DogIdQuizRoute /> : <PackDogQuiz />} />
              {/* Osobnostný kvíz (element + úloha v svorke). Cesta je `/pack/nature` zámerne:
                  `/pack/dogs/quiz/nature` by zachytil `:key` vyššie a `/pack/dogs/nature` zjedol `:id`. */}
              <Route path="/pack/nature" element={!DEV_FULL ? <Navigate to="/pack" replace /> : APP_NEW ? <NatureRoute /> : <PackNatureQuiz />} />
              {/* KOSTRA AINUBISA — miesto chrbtice, kôš 1 „SOM DOMA" (lock architektura-pack §3).
                  Za `DEV_FULL` z toho istého dôvodu ako `/pack/dogs`: obrazovka ide von
                  s 1. vlnou, nie skôr. Chat sa z nej otvára cez `ainubisBus`, takže widget
                  ostáva tam, kde je — root-level singleton mimo `/pack` stromu. */}
              {/* `/*` — aj článok zvitku `/pack/ainubis/zvitok/:id` (modal-as-route, kôš 2, 3. 10. 2026)
                  beží v TEJ ISTEJ inštancii: dve routy by VAULT pri otvorení zvitku postavili
                  nanovo a návrat by stratil zoznam, pohľad aj mozog. */}
              <Route path="/pack/ainubis/*" element={DEV_FULL ? <PackAinubis /> : <Navigate to="/pack" replace />} />
              {/* SNIFFER (interne BUDDY; Matej 24. 9.: „premenujem to na SNIFFER") = kôš 3 (bez spodnej lišty), rovina vo VON — lock architektura-pack §8/§8.1. */}
              <Route path="/pack/sniffer" element={DEV_FULL && BUDDY_LIVE ? <PackBuddy /> : <Navigate to="/pack/map" replace />} />
              {/* SOS — stratený pes (TEST_BUILD). Statické `new` vyhráva nad `:slug`. */}
              {VET_ER_ON && <Route path="/pack/sos/pohotovost" element={<PackSosVet />} />}
              {/* NAŠIEL SOM PSA (14. 12. 2026, FOUND_ON) — kôš 3, aj bez prihlásenia. Statický segment vyhráva nad `/pack/sos/:slug`. */}
              {FOUND_ON && <Route path="/pack/sos/nasiel" element={<PackSosFound />} />}
              {/* SOS rozcestník: kam sa vráti ODHLÁSENÝ z prvej pomoci / pohotovosti (nie na prihlásenie). Bez `:slug`, preto nekoliduje. */}
              {(AID_ON || VET_ER_ON) && <Route path="/pack/sos" element={<PackSosHub />} />}
              {/* PRVÁ POMOC — rozcestník + karta, obsah v balíku (funguje bez signálu). */}
              {AID_ON && <Route path="/pack/sos/prva-pomoc" element={<PackSosAid />} />}
              {AID_ON && <Route path="/pack/sos/prva-pomoc/:id" element={<PackSosAid />} />}
              {/* PROFIL KLINIKY — kôš 2 POZERÁM SA (lišta ustúpi), hodnotenie Dogypťanov + správca kliniky. */}
              {VET_ER_ON && <Route path="/pack/klinika/:cid" element={<PackKlinika />} />}
              {/* PROFIL MIESTA — parkovisko a unikát z mapy; kôš 2 POZERÁM SA, rovnaká kostra ako profil kliniky. */}
              {APP_NEW && <Route path="/pack/miesto/:id" element={<PackPlace />} />}
              {/* MARKET (12. 12. 2026) — za `BAZAAR_ON`. Statický segment `new` vyhráva nad `:id`. */}
              {BAZAAR_ON && <Route path="/pack/bazaar/new" element={<BazaarNew />} />}
              {BAZAAR_ON && <Route path="/pack/bazaar/:id" element={<BazaarListingPage />} />}
              {VIZIA_ON && <Route path="/pack/staviame" element={<PackVizia />} />}
              {APP_NEW && <Route path="/pack/sos/karticka" element={<PackSosCard />} />}
              {DANGER_ON ? (
                <>
                  {/* NAHLÁSIŤ NEBEZPEČENSTVO — statické segmenty vyhrávajú nad `/pack/sos/:slug`. */}
                  <Route path="/pack/sos/tyranie" element={<Navigate to="/pack/sos/nebezpecenstvo/tyranie" replace />} />
                  <Route path="/pack/sos/nebezpecenstvo" element={<PackDangerHub />} />
                  <Route path="/pack/sos/nebezpecenstvo/tyranie" element={<PackSosAbuse />} />
                  <Route path="/pack/sos/nebezpecenstvo/tyranie/miesto" element={<PackDangerReport mode="abuse" />} />
                  <Route path="/pack/sos/nebezpecenstvo/otrava" element={<PackDangerReport mode="poison" />} />
                  <Route path="/pack/sos/nebezpecenstvo/priroda" element={<PackDangerNature />} />
                  <Route path="/pack/sos/nebezpecenstvo/podnet" element={<PackDangerComplaint />} />
                  <Route path="/pack/sos/nebezpecenstvo/krajina" element={<PackDangerCountry />} />
                  <Route path="/pack/sos/nebezpecenstvo/p/:id" element={<PackDangerCase />} />
                  <Route path="/pack/sos/nebezpecenstvo/p/:id/plagat" element={<PackDangerPoster />} />
                </>
              ) : (
                <Route path="/pack/sos/tyranie" element={<PackSosAbuse />} />
              )}
              {/* VYHRADENÉ SLOVÁ pri vypnutom príznaku (audit 22. 12. 2026): bez týchto riadkov padli do
                  `/pack/sos/:slug` a detail hľadal strateného psa menom „nasiel“. Cieľ = rozcestník, ak je. */}
              {!FOUND_ON && <Route path="/pack/sos/nasiel" element={<Navigate to={(AID_ON || VET_ER_ON) ? "/pack/sos" : "/pack"} replace />} />}
              {!DANGER_ON && <Route path="/pack/sos/nebezpecenstvo" element={<Navigate to={(AID_ON || VET_ER_ON) ? "/pack/sos" : "/pack"} replace />} />}
              {!AID_ON && <Route path="/pack/sos/prva-pomoc" element={<Navigate to={(AID_ON || VET_ER_ON) ? "/pack/sos" : "/pack"} replace />} />}
              {SOS_ON && (
                <>
                  <Route path="/pack/sos/new" element={<PackSosNew />} />
                  <Route path="/pack/sos/:slug" element={<PackSosDetail />} />
                  <Route path="/pack/sos/:slug/letak" element={<PackSosFlyer />} />
                  <Route path="/pack/sos/:slug/plan" element={<PackSosPlan />} />
                </>
              )}
              {/* ODKIAĽ TO VIEM — od 24. 9. 2026 (Matej, voľba E1) to NIE JE vlastná
                  stránka, ale TRETIA ZÁLOŽKA NÁSTENKY (`?plane=wall&tab=lib`).
                  Ranná verzia mala vlastnú adresu (E2) a stránka `PackAinubisSources.tsx`
                  je preto zmazaná. Adresa ostáva ako presmerovanie — odkaz na ňu mohol
                  medzitým niekam odísť a tichý 404 je horší než skok na to isté miesto. */}
              <Route path="/pack/ainubis/sources"
                element={<Navigate to="/pack/ainubis?plane=wall&tab=lib" replace />} />

              <Route path="/cert-render/:id" element={<CertRender />} />
              <Route path="/invoice-render/:id" element={<InvoiceRender />} />
              <Route path="/share-render/:id" element={<ShareRender />} />

              {/* Public per-dog share landing — the OG image target for shared links (/d/<pack_number>) */}
              <Route path="/d/:pack" element={<DogShare />} />
              {/* Canonical public dog page — /dog/<name>-<pack_number> (falls back to /dog/<pack_number>) */}
              <Route path="/dog/:slug" element={<DogShare />} />
              {/* SOS — verejná stránka straty, bez prihlásenia (TEST_BUILD; na LIVE ju `LostPublic` sám vráti ako 404) */}
              <Route path="/lost/:slug" element={<LostPublic />} />
              {/* NAŠIEL SOM PSA — verejný tok bez prihlásenia (14. 12. 2026); na ostrom webe route nie je */}
              {FOUND_ON && <Route path="/nasiel-som-psa" element={<FoundPublic />} />}
              {/* MARKET — verejný odkaz na inzerát (13. 12. 2026); mimo `BAZAAR_ON` stránka sama vráti 404 */}
              <Route path="/market/:id" element={<MarketPublic />} />
              {DANGER_ON && <Route path="/danger/:slug" element={<DangerPublic />} />}

              {/* /admin — read-only backoffice (admin-email gated) */}
              <Route path="/admin" element={<Admin />} />
              {/* Neznáma cesta v /pack NEVYPADNE z appky (test po FLIPe 5. 10. 2026: verejná 404
                  bez spodnej lišty s návratom na stenu `/`). `buddy` je staré meno SNIFFERu. */}
              <Route path="/pack/buddy" element={<Navigate to="/pack/sniffer" replace />} />
              <Route path="/pack/*" element={<Navigate to="/pack" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </BrowserRouter>
    </LanguageProvider>
  </HelmetProvider>
);

export default App;
