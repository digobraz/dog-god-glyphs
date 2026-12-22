import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import fs from "fs";
import { i18nSplit } from "./vite-plugin-i18n-split";
import { gridSnapshot } from "./vite-plugin-grid-snapshot";
import { nakresPlugin } from "./vite-plugin-nakres";
import { cssLiteralMin } from "./vite-plugin-css-literal-min";

// https://vitejs.dev/config/
// 🔴 KAŽDÝ DEV SERVER MÁ VLASTNÚ CACHE PREDBALENÝCH ZÁVISLOSTÍ (8. 10. 2026).
// Súbežné sessions púšťajú viac `vite` naraz (8080, 8093, …) nad jedným `node_modules/.vite`.
// Keď jeden pri novoobjavenej závislosti prebalí `deps/` a prepíše `react.js`, druhý (bežiaci
// od utorka) servíruje starý `?v=<hash>` — prehliadač potom načíta dve kópie Reactu a prvé
// vykreslenie po magic linku padne na „Invalid hook call … in LanguageProvider“.
// Port sa berie z `--port` (config má fixných 8080); `vite preview`/build cache nepoužívajú.
const devPort = (() => {
  const i = process.argv.indexOf("--port");
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : "8080";
})();

let stripOut = path.resolve(__dirname, "dist");
let publicSrc = "";

export default defineConfig(({ mode }) => ({
  cacheDir: path.resolve(__dirname, `node_modules/.vite-p${devPort}`),
  server: {
    host: "::",
    port: 8080,
    allowedHosts: [".trycloudflare.com", ".ngrok.io", ".loca.lt"],
    // ── DLAŽDICE A NAŠEPKÁVAČ MAPY.COM V DEVE (2026-08-22) ────────────────────────────
    // Kľúč Mapy.com je zamknutý referrerom: povolené je `dogypt.com`, `*.dogypt.com`
    // a `localhost:8080–8083`. Čokoľvek iné dostane 403 — teda AJ mobilný náhľad cez
    // cloudflared tunel (`*.trycloudflare.com`) a AJ telefón na tej istej Wi-Fi
    // (`192.168.x.x:8080`). Prejaví sa to ako prázdna mapa s „Neplatný nebo nezadaný
    // API klíč", čo vyzerá ako chyba našej vrstvy, ale je to zámka tretej strany.
    //
    // Doplniť `*.trycloudflare.com` do whitelistu NESMIEME — quick tunnel si vie
    // vyrobiť ktokoľvek, takže by sme kľúč otvorili celému internetu. Namiesto toho
    // ide dev náhľad na VLASTNÝ pôvod (`/mapyapi/...`) a referrer dosadí server.
    //
    // Platí len pre dev server. Prod build ide priamo na api.mapy.com (`env.ts`).
    proxy: {
      "/mapyapi": {
        target: "https://api.mapy.com",
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/mapyapi/, ""),
        configure: (proxy: { on: (e: string, cb: (req: { setHeader: (k: string, v: string) => void }) => void) => void }) => {
          // `headers:` v configu by prehliadačov Referer len DOPLNIL, nie prepísal —
          // preto sa nastavuje až na odchádzajúcom requeste.
          proxy.on("proxyReq", (proxyReq) => {
            proxyReq.setHeader("Referer", "https://dogypt.com/");
            proxyReq.setHeader("Origin", "https://dogypt.com");
          });
        },
      },
    },
    // Server pre nákres (`npm run nakres`, DOGYPT_NAKRES=1) beží BEZ HMR: keď iná session uloží
    // súbor, Vite by obnovil celú stránku a Matejov neuložený nákres by zmizol (23. 10. 2026).
    hmr: process.env.DOGYPT_NAKRES === "1" ? false : {
      overlay: false,
    },
  },
  // 6. 10. 2026 (perf/hygiena): `public/vault-demo` (97 MB) je len DEV ukážka VAULTU
  // (vaultScrolls.ts — v produkcii ide zvitky z DB). Do `dist` ani na Cloudflare nepatrí.
  plugins: [i18nSplit(), cssLiteralMin(), gridSnapshot(), {
    // SIMULÁTOR (26. 11. 2026): jednorazový DEV token pre src/lib/devSimLogin.ts. Súbor píše
    // `scripts/appka/simulator.sh --login`, po prvom prečítaní sa maže. Len dev server.
    name: "sim-login",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__sim-login", (_req, res) => {
        const f = "/tmp/dogypt-sim-login.json";
        let body = "{}";
        try { body = fs.readFileSync(f, "utf8"); fs.unlinkSync(f); } catch { /* nič nečaká */ }
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Cache-Control", "no-store");
        res.end(body);
      });
      // SKICÁR (26. 11. 2026): src/lib/devSkicar.ts pošle cestu + vetu, server odfotí simulátor
      // aj s kresbou do ~/AI/DOGYPT/.skice/<čas>.png + .json (gitignored).
      server.middlewares.use("/__skica", (req, res) => {
        let raw = "";
        req.on("data", (c) => (raw += c));
        req.on("end", async () => {
          try {
            const { execFile } = await import("node:child_process");
            const dir = path.resolve(__dirname, "../../.skice");
            fs.mkdirSync(dir, { recursive: true });
            const d = new Date(); const z = (n: number) => String(n).padStart(2, "0");
            const stamp = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}-${z(d.getMinutes())}-${z(d.getSeconds())}`; // náš čas, nie UTC
            const png = path.join(dir, `${stamp}.png`);
            await new Promise<void>((ok, fail) =>
              execFile("xcrun", ["simctl", "io", "booted", "screenshot", png], (e) => (e ? fail(e) : ok())));
            const meta = { ...JSON.parse(raw || "{}"), cas: d.toLocaleString("sk-SK"), png };
            fs.writeFileSync(path.join(dir, `${stamp}.json`), JSON.stringify(meta, null, 2));
            res.statusCode = 200;
            res.end(JSON.stringify({ ok: true }));
          } catch (e) {
            res.statusCode = 500;
            res.end(JSON.stringify({ ok: false, chyba: String(e) }));
          }
        });
      });
    },
  }, {
    // 🔴 APPKA SA SŤAHUJE AŽ PO LOGU OPONY (perf mobil 7. 10. 2026, Matej: „zrýchli ten mobil").
    // Vite dá `<script type="module" src=index-*.js>` do <head>, takže 900 kB JS štartovalo
    // pred oponou a PageSpeed (simulovaný 4G) ho zarátal do LCP. Tag sa nahradí funkciou
    // `window.__startApp`, ktorú zavolá opona v index.html po vykreslení loga (stránky bez
    // opony hneď) — a strop 1,2 s, keby opona zlyhala (300 ms bolo málo — logo sa občas nahlásilo až po 370 ms a JS ho predbehol). Len build; dev ide po starom.
    name: "start-app-after-curtain",
    apply: "build" as const,
    transformIndexHtml: {
      order: "post" as const,
      handler(html: string, ctx: { bundle?: Record<string, { type: string; facadeModuleId?: string | null; moduleIds?: string[]; imports?: string[]; fileName: string; isEntry?: boolean }> }) {
        const re = /<script type="module" crossorigin src="([^"]+)"><\/script>/;
        const m = html.match(re);
        if (!m) throw new Error("start-app-after-curtain: nenašiel som vstupný <script type=module>");
        // 🔴 STRÁNKA SA SŤAHUJE SÚČASNE S HLAVNÝM BALÍKOM (7. 10. 2026, plán s Fable 5). Bez toho
        // telefón stiahol index, vykonal ho, až potom zistil, ktorú stránku chce (lazy route),
        // a až po nej jej závislosti — dve-tri čakania za sebou. Tu sa podľa adresy pridajú
        // <link rel=modulepreload> pre kód stránky + závislosti + preklady jadra (a appky pre /pack).
        // ⚠️ Tabuľka ROUTES je ručná kópia ciest z App.tsx — chýbajúci modul ZHODÍ build
        //    (premenovaný súbor sa tak neprepadne ticho). Nová verejná stránka ⇒ pridaj riadok.
        const b = ctx.bundle ?? {};
        // 🔴 STABILNÝ BALÍK `vendor` (22. 12. 2026) je statická závislosť hlavného balíka. Vite preň sám vloží
        // <link rel=modulepreload> do <head> — tie by sa sťahovali PRED oponou, presne to, čomu tento plugin bráni.
        // Preto sa z HTML vyberú a pýtajú sa až v `go` spolu s hlavným balíkom (nie až po jeho stiahnutí).
        const entryDeps: string[] = [];
        const addDep = (f: string) => {
          const c = b[f];
          if (!c || c.type !== "chunk" || c.isEntry || entryDeps.includes("/" + f)) return;
          entryDeps.push("/" + f);
          (c.imports ?? []).forEach(addDep);
        };
        Object.values(b).forEach((c) => { if (c.type === "chunk" && c.isEntry) (c.imports ?? []).forEach(addDep); });
        html = html.replace(/[ \t]*<link rel="modulepreload" crossorigin href="[^"]+">\n?/g, "");
        // ⚠️ /pack* BEZ prihlásenia (žiadny `sb-*-auth-token` v localStorage) ukáže prihlásenie ⇒
        //    predsťahuje sa Login, nie 30 súborov appky (merané: /pack LCP 5,9 → 7,1 s, keď sa ťahala appka).
        const ROUTES: [string, RegExp, boolean, boolean?][] = [
          // [regex cesty (beží v prehliadači), zdrojové moduly, treba preklady appky?]
          // FLIP 17. 11. 2026: `/` = nový web (AppWeb), film OnePage zanikol.
          ["^/(app)?/?$", /\/src\/pages\/AppWeb\.tsx$/, false],
          ["^/terms/?$", /\/src\/pages\/Terms\.tsx$/, false],
          ["^/privacy/?$", /\/src\/pages\/Privacy\.tsx$/, false],
          ["^/login/?$", /\/src\/(pages\/Login|components\/app\/AppEntry)\.tsx$/, true], // Login + brána appky AppEntry (lazy v Login — bez toho by sa ťahala až po Login)
          // Vstup a krst nového človeka (appka, 15. 12. 2026): OnboardFlow + jeho statické závislosti sa sťahujú SÚČASNE s hlavným balíkom,
          // nie až po jeho vykonaní. Štvrtý prvok = voliteľné (bez VITE_ONBOARD_V2 modul nemusí v balíku byť — build nespadne).
          ["^/join(/.*)?$", /\/src\/components\/onboard\/OnboardFlow\.tsx$/, false, true],
          ["^/heroglyph/(krst|ziskal)/?$", /\/src\/components\/screens\/KrstScreens\.tsx$/, true, true],
          ["^/pack/?$", /\/src\/pages\/Pack\.tsx$/, true],
          ["^/pack/map(/triplist)?/?$", /\/src\/(pages\/PackMap|components\/pack\/MapGate)\.tsx$/, true],
          ["^/pack/dogs/?$", /\/src\/pages\/PackDogs\.tsx$/, true],
          ["^/(dog|d)/[^/]+/?$", /\/src\/pages\/DogShare\.tsx$/, false],
        ];
        const table = ROUTES.flatMap(([rx, mod, pk, optional]) => {
          const files: string[] = [];
          const add = (f: string) => {
            const c = b[f];
            if (!c || c.type !== "chunk" || c.isEntry || files.includes("/" + f)) return;
            files.push("/" + f);
            (c.imports ?? []).forEach(add);
          };
          // `moduleIds`, nie len `facadeModuleId`: keď Rollup zleje stránku do balíka s fasádou iného modulu,
          // stránka v ňom stále je a predsťahovať treba práve jeho.
          Object.values(b).forEach((c) => { if (c.type === "chunk" && ((c.facadeModuleId && mod.test(c.facadeModuleId)) || (c.moduleIds ?? []).some((id) => mod.test(id)))) add(c.fileName); });
          if (!files.length) {
            if (optional) return [];
            throw new Error(`start-app-after-curtain: pre ${rx} som nenašiel balík ${mod} — premenovaný súbor?`);
          }
          return [[rx, files, pk ? 1 : 0]];
        });
        // Preklady (`virtual:i18n/<jazyk>/core|pack`) sa tiež pýtali až po vykonaní indexu (+1 s
        // na 4G). Jazyk sa háda ako LanguageContext.tsx: `dogypt_lang`, inak prehliadač —
        // tabuľka L je kópia BROWSER_LANG_MAP (pri zmene meň obe). Zlý odhad = 40 kB navyše, nič viac.
        // `boot` (brána/Vstup/krst, pár kB) · `core` (zvyšok webu) · `pack` (texty appky); EN `boot` je v hlavnom balíku.
        const bootD: Record<string, string> = {}, core: Record<string, string> = {}, packD: Record<string, string> = {};
        Object.values(b).forEach((c) => {
          const mm = c.type === "chunk" && c.facadeModuleId?.match(/^\0virtual:i18n\/([a-z]+)\/(boot|core|pack)$/);
          if (mm) (mm[2] === "boot" ? bootD : mm[2] === "core" ? core : packD)[mm[1]] = "/" + c.fileName;
        });
        const L = { en: "en", sk: "sk", cs: "cs", pl: "pol", uk: "ukr", de: "deu", es: "esp", fr: "fra", pt: "prt", ru: "rus", it: "ita", zh: "chn", ja: "jpn", hi: "ind", ar: "ara", ko: "kor", nl: "nld", tr: "tur" };
        // Vlastné písma (/fonts/g/) sa zapnú už tu — logo opony je vtedy na obrazovke, takže mu
        // nezoberú linku. Predtým čakali na vykonanie celého JS (main.tsx) a guľa na ne ďalších
        // až 1,5 s (DogPlanetLab: fonts.ready). Google (Inter, JetBrains) ostáva na main.tsx.
        const fonts = `document.querySelectorAll('link[data-late-fonts][href^="/fonts/"]').forEach(function(l){l.media='all'});`;
        const pre = `var R=${JSON.stringify(table)},B=${JSON.stringify(bootD)},C=${JSON.stringify(core)},P=${JSON.stringify(packD)},L=${JSON.stringify(L)},E=${JSON.stringify(entryDeps)},F=[],pk=0,g=null,i;var pth=location.pathname,sess=0;try{for(i=0;i<localStorage.length;i++)if(/^sb-.*-auth-token$/.test(localStorage.key(i)))sess=1}catch(e){}if(/^\\/pack/.test(pth)&&!sess)pth='/login';for(i=0;i<R.length;i++)if(new RegExp(R[i][0]).test(pth)){F=R[i][1].slice();pk=R[i][2];break}F=E.concat(F.filter(function(h){return E.indexOf(h)<0}));try{g=localStorage.getItem('dogypt_lang')}catch(e){}if(!g){var n=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language];for(i=0;i<n.length&&!g;i++)g=n[i]&&L[n[i].toLowerCase().split('-')[0]]||null}g=g||'en';var bm=0;try{var cp=window.Capacitor;bm=!!(cp&&cp.isNativePlatform&&cp.isNativePlatform())&&(/^\\/(login|join|heroglyph\\/(krst|ziskal))(\\/|$)/.test(location.pathname)||(/^\\/pack\\/?$/.test(location.pathname)&&!sess))}catch(e){}if(g!=='en'&&B[g])F.push(B[g]);if(!bm){if(C[g])F.push(C[g]);if(g!=='en'&&C.en)F.push(C.en);if(pk&&P[g])F.push(P[g]);if(pk&&P.en&&g!=='en')F.push(P.en);}F.forEach(function(h){var l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href=h;document.head.appendChild(l);});`;
        const boot = `<script>(function(){var go=function(){if(window.__appGo)return;window.__appGo=1;var s=document.createElement('script');s.type='module';s.crossOrigin='';s.src=${JSON.stringify(m[1])};document.head.appendChild(s);${pre}${fonts}};window.__startApp=go;setTimeout(go,1200);})();</script>`;
        return html.replace(re, boot);
      },
    },
  }, {
    // 🔴 `public/` KOPÍRUJE TENTO PLUGIN, NIE VITE (`build.copyPublicDir: false`, 22. 12. 2026).
    // Vite kopíruje celý priečinok bez filtra — teda aj DEV ukážku VAULTU `public/vault-demo` (6,9 GB),
    // ktorú tento plugin dovtedy po builde zasa mazal. Každý build tak zapísal a zmazal gigabajty.
    // Poradie je ako vo Vite: najprv public, potom balík (`renderStart` beží po vyprázdnení outDir a pred zápisom).
    name: "strip-dev-only-public",
    apply: "build" as const,
    // outDir z configu — appky buildia aj do dist-appdev / dist-apptest.
    configResolved(c) { stripOut = path.resolve(c.root, c.build.outDir); publicSrc = c.publicDir; },
    renderStart() {
      if (!publicSrc || !fs.existsSync(publicSrc)) return;
      fs.cpSync(publicSrc, stripOut, {
        recursive: true,
        dereference: true,
        filter: (src) => {
          const top = path.relative(publicSrc, src).split(path.sep)[0];
          return top !== "vault-demo" && top !== ".git";
        },
      });
    },
    // Poistka: keby ukážka v outDir ostala zo staršieho buildu.
    closeBundle() { fs.rmSync(path.join(stripOut, "vault-demo"), { recursive: true, force: true }); },
  }, react(), mode === "development" && componentTagger(), mode === "development" && saveTripPlugin(), mode === "development" && gpxDownloadPlugin(), mode === "development" && nakresPlugin()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
  build: {
    // `public/` kopíruje plugin `strip-dev-only-public` vyššie (bez DEV ukážky VAULTU).
    copyPublicDir: false,
    rollupOptions: {
      output: {
        // ⚠️ `experimentalMinChunkSize` NEZAPÍNAŤ (merané 22. 12. 2026 s 8000): balíkov bolo 329 namiesto 493, ale Rollup
        // zlieva aj to, čo sa spolu NEsťahuje — `/pack` narástol z 1,43 MB na 2,17 MB a pritiahol si dáta výletov.
        // DÁTA VÝLETOV MAJÚ VLASTNÝ BALÍK (audit homepage 26. 9. 2026). Bez toho ich Rollup
        // zlepil do jedného kusu s malými zdieľanými modulmi (ainubisSkin, PackNotifications,
        // markEmoji…) — a kto chcel skin AINUBISA, stiahol aj celé `heroTrails.generated` (do 26. 9. 2026 1,8 MB, odvtedy so zriedenými čiarami 0,4 MB).
        // Tak si ich ťahala každá stránka pod `PackLayout`, hoci ten ich načítava lazy.
        manualChunks(id: string) {
          // 🔴 REACT A SMEROVAČ MAJÚ VLASTNÝ STABILNÝ BALÍK `vendor` (audit výkonu 22. 12. 2026).
          // Dovtedy žili v hlavnom balíku `index-<hash>.js`: jeho meno sa mení pri každej zmene kódu a importujú ho
          // dve tretiny všetkých balíkov (kvôli Reactu) — po každom vydaní sa tak zmenil hash takmer všetkého
          // a appka (OTA) aj prehliadač sťahovali celé znova. `vendor` sa mení len pri zmene verzie knižnice.
          // `commonjsHelpers` musí ísť s ním, inak ostane v hlavnom balíku a vznikne kruh vendor ↔ index.
          // Predsťahovanie: plugin `start-app-after-curtain` (závislosti hlavného balíka → `E`).
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run[\\/]router|react-helmet-async|invariant|shallowequal|react-fast-compare|zustand|use-sync-external-store)[\\/]/.test(id) || id.includes("commonjsHelpers")) return "vendor";
          if (id.includes("/src/data/heroTrails.generated")) return "data-trails";
          // Plná stopa trás (26. 9. 2026) — len cez import() v src/data/trailPaths.ts; vlastný
          // balík, aby sa nikdy nezlepila so zriedenými `data-trails`, ktoré idú s mapou.
          if (id.includes("/src/data/heroTrailPaths.generated")) return "data-trail-paths";
          if (id.includes("/src/data/heroJourneys")) return "data-journeys";
        },
      },
    },
  },
}));

/**
 * DEV-ONLY: VÝLET Z TELEFÓNU ROVNO NA DISK (2026-08-23).
 *
 * Matej testuje sprievodcu na telefóne a nakreslené výlety sú REÁLNE — „ulož ten výlet nech
 * je ready na launch". Lenže žijú len v `localStorage` toho telefónu: do Supabase ich fronta
 * bez prihlásenia neodošle a do datasetu (`plany/trails-nahadzovac-state.json`) sa inak
 * dostanú len tak, že ich niekto ručne prepíše z obrazovky.
 *
 * Endpoint teda prijme JSON výletu a odloží ho do `plany/prijate-vylety/`. Odtiaľ ho preberá
 * `plany/gen-hero-trails.mjs` cesta ako každý iný výlet — TENTO endpoint do datasetu NEZAPISUJE
 * zámerne: `state.json` má vlastný formát a vlastného strážcu (`pyDumps()` v trip-audit-server),
 * a slepý zápis z prehliadača by ho preformátoval celý.
 *
 * Beží LEN v dev móde (`mode === "development"`), takže v produkčnom builde neexistuje.
 */
function saveTripPlugin() {
  return {
    name: "dogypt-save-trip",
    configureServer(server: { middlewares: { use: (path: string, fn: (req: unknown, res: unknown) => void) => void } }) {
      server.middlewares.use("/__save-trip", (req, res) => {
        const request = req as { method?: string; on: (e: string, cb: (c?: unknown) => void) => void };
        const response = res as { statusCode: number; setHeader: (k: string, v: string) => void; end: (b?: string) => void };
        if (request.method !== "POST") { response.statusCode = 405; response.end("POST only"); return; }
        const chunks: Buffer[] = [];
        request.on("data", (c) => chunks.push(c as Buffer));
        request.on("end", () => {
          try {
            const raw = Buffer.concat(chunks).toString("utf8");
            const trip = JSON.parse(raw) as { id?: string; name?: string };
            const dir = path.resolve(__dirname, "../../plany/prijate-vylety");
            fs.mkdirSync(dir, { recursive: true });
            // Meno súboru z názvu výletu, aby sa dal nájsť okom. `id` je v ňom tiež — dva
            // výlety s rovnakým názvom sa inak prepíšu.
            const slug = String(trip.name ?? "vylet").toLowerCase()
              .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
              .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "vylet";
            fs.writeFileSync(path.join(dir, `${slug}--${trip.id ?? "bez-id"}.json`), raw, "utf8");
            response.setHeader("Content-Type", "application/json");
            response.end(JSON.stringify({ ok: true, file: `${slug}--${trip.id ?? "bez-id"}.json` }));
          } catch (e) {
            response.statusCode = 500;
            response.end(JSON.stringify({ ok: false, error: String(e) }));
          }
        });
      });
    },
  };
}

/**
 * DEV-ONLY: GPX SA MÁ STIAHNUŤ, NIE ZOBRAZIŤ (2026-09-15).
 *
 * Matej pri teste na telefóne: „nejde mi to otvoriť na mobile mam ciernu obrazovku a bile
 * pismenka velmi vela" — prehliadač dostal `application/gpx+xml`, uznal ho za text a vykreslil
 * XML. Appka Mapy.com sa v tej chvíli nemá čoho chytiť: „otvoriť v…" ponúka systém až nad
 * STIAHNUTÝM súborom, nie nad zobrazenou stránkou.
 *
 * Rozhoduje o tom `Content-Disposition: attachment`, a ten statický server sám od seba
 * neposiela. Preto toto middleware — a preto sa to isté musí doriešiť aj na produkcii,
 * kde hlavičky nenastavujeme (hosting Lovable). Tam je náhrada tlačidlo „Stiahnuť trasu
 * (GPX)", ktoré súbor skladá v prehliadači cez `blob:` a sťahovanie spúšťa samo
 * (`downloadGpx` v `tripNav.ts`) — verejný odkaz je navyše, nie náhrada.
 */
function gpxDownloadPlugin() {
  return {
    name: "dogypt-gpx-download",
    configureServer(server: { middlewares: { use: (fn: (req: unknown, res: unknown, next: () => void) => void) => void } }) {
      server.middlewares.use((req, res, next) => {
        const raw = (req as { url?: string }).url ?? "";
        // `/g` = skratka na PILOTNÝ výlet, aby sa adresa dala na telefóne napísať rukou.
        // Dlhý slug sa prepísať nedá (Matej 15. 9.: „nejde mi to skopirovat v celku").
        const url = raw === "/g" || raw === "/g.gpx"
          ? "/gpx/zaruby-1-kostol-certov-zlab-zaruby-male-karpaty.gpx"
          : raw;
        if (url !== raw) (req as { url?: string }).url = url;
        if (!url.startsWith("/gpx/") || !url.includes(".gpx")) return next();
        const name = decodeURIComponent(url.split("?")[0].split("/").pop() ?? "trasa.gpx");
        (res as { setHeader: (k: string, v: string) => void }).setHeader("Content-Disposition", `attachment; filename="${name}"`);
        next();
      });
    },
  };
}
