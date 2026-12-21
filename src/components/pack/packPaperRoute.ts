// PAPYRUS PODĽA CESTY — vyňaté z packTheme.ts (audit výkonu 22. 12. 2026).
// App.tsx (štartovací balík) potrebuje len farbu plochy a zoznam prezlečených ciest pre RouteFallback;
// importom z packTheme.ts si ťahal celý dizajnový systém /pack (81 kB CSS v JS + navGoldSkin).
// Tento súbor preto NESMIE importovať packTheme.ts ani nič s CSS — len packSkin.ts.
// packTheme.ts všetko odtiaľto vyváža ďalej, takže ostatní importujú ako doteraz.
import { getPackSkin, usePackSkin } from './packSkin';

/** Základná farba plochy pod tapetou. Zhodné s `LAB.pageBg`. */
export const PAPER_BG = '#F3E4C4';

/**
 * ── KTORÉ POVRCHY SÚ UŽ PREZLEČENÉ DO PAPYRUSU ──────────────────────────────
 * Matej 1. 9. 2026: *„sekunda pred načítaním sa stále zobrazuje tmavé pozadie
 * a slovo načítavam... to treba fixnúť"*.
 *
 * Príčina nebola v stránke, ale v `RouteFallback` v `App.tsx` — celoobrazovkovej
 * ČIERNEJ ploche, ktorá stojí, kým sa donačíta lazy chunk routy. Prefarbiť ju
 * naplocho sa NEDÁ: slúži aj tmavým povrchom (WALL, heroglyph flow, /spiral),
 * kde by z nej bolo biele bliknutie — presne ten istý problém, len naopak.
 *
 * Fallback si preto pýta farbu podľa cesty. Zoznam je TU, vedľa `PAPER_PAGE_CSS`,
 * a nie v `App.tsx`: prezliekanie povrchu a jeho zápis do tohto zoznamu je JEDNA
 * práca a majú byť na dosah. **Kto prezlečie ďalšiu stránku, pridá sem riadok** —
 * inak mu ostane blikať čierna, hoci stránka samotná je papyrusová.
 *
 * ⚠️ `/pack` samotný sem NEPATRÍ — homepage prezlečená ešte nie je a chytila by
 *    prefixom všetko pod sebou.
 */
// ── DVE SKUPINY, LEBO PREPÍNAČ ŠATU NEPOKRÝVA VŠETKO (2026-09-11) ───────────
// `PAPER_ROUTES_LOCKED` = povrchy, ktoré tmavú verziu UŽ NEMAJÚ. Prepínač ich
// preto neovláda a ostávajú bledé v oboch polohách. Nie je to opomenutie:
// 1. 9. 2026 sa ich tmavý šat NAHRADIL, nie zdvojil — `.tl-root` (TRIPLIST) aj
// `.pta-root` (článok výletu) prišli o vlastné pozadie a `min-height` a oboje
// nesie `.pk-paper`, ktorý majú v JSX natvrdo. Vrátiť ich do tmavej znamená
// postaviť tmavú vetvu nanovo, nie prehodiť príznak.
// ✅ A nepostaví sa — Matej 11. 9. 2026: „mapy nemusíš meniť, mapy budú mať len
// bledý dizajn, nie liquid glass." Tento zoznam je teda cieľový stav, nie dočasný.
// ⚠️ Musia ostať aj tu, nielen v JSX: `RouteFallback` v `App.tsx` číta TENTO
//    zoznam, a keby v ňom neboli, bliklo by pred mapou ČIERNE.
export const PAPER_ROUTES_LOCKED: readonly RegExp[] = [
  // CELÁ vetva mapy — `/pack/map` samotná, `/pack/map/triplist` (TRIPLIST + TRIPSTATS)
  // aj článok výletu `/pack/map/<ISO3>/<slug>` a jeho starý tvar `/pack/map/<slug>`.
  //
  // ⚠️ Vzor, nie zoznam krajín: ten by sa musel dopĺňať pri každej novej krajine
  //    a chýbajúci riadok by sa prejavil len bliknutím, teda by si ho nikto nevšimol.
  //
  // ⚠️ KONIEC VZORU MUSÍ BYŤ `(\/|$)`, NIE `\/[^/]*` (opravené 2026-09-02).
  //    Do dneška tu stálo `/^\/pack\/map\/[^/]+/`, čo si pýtalo lomku A ZA ŇOU aspoň
  //    jeden znak — teda `/pack/map/triplist` prešlo, ale SAMOTNÁ MAPA `/pack/map` nie,
  //    hoci je referenciou celého bledého šatu. Pred najčastejšie otváranou stránkou
  //    appky tak blikala čierna. Ani `\/[^/]*` to nerieši: prepustí `/pack/map/`
  //    s lomkou na konci, ale React Router taký tvar nedáva. Odmerané na deviatich
  //    cestách — `(\/|$)` je jediný z troch vzorov, ktorý chytí `/pack/map`.
  /^\/pack\/map(\/|$)/,
  // Tok pridávania — `/pack/add` (redirect) aj `/pack/add/trip`. Obe routy renderujú
  // `PackMap`, teda ten istý papyrusový povrch, len s otvoreným dokom pridávania.
  /^\/pack\/add(\/|$)/,
  // SNIFFER `/pack/sniffer` (interne BUDDY, 24. 9. 2026) — rovina VON, teda šat mapy; tmavú verziu nikdy nemal.
  /^\/pack\/sniffer(\/|$)/,
  // Pozvánka do svorky `/pack/join/:token` — papyrus od 3. 10. 2026 (hárok rozhodnutí 6A), tmavú vetvu nemá.
  /^\/pack\/join(\/|$)/,
  // BAZAAR (12. 12. 2026, len DEV) — detail inzerátu a pobočky; tmavú verziu nikdy nemal.
  /^\/pack\/bazaar(\/|$)/,
];

// `PAPER_ROUTES_PAGES` = povrchy prezlečené 8. 9. 2026, ktoré tmavú vetvu MAJÚ
// (ich karty boli papyrusové už predtým, bledý šat je len prepnutie shellu).
// TIETO prepínač ovláda — pri `dark` sa vrátia do stavu spred 8. 9.
//
// ⚠️ Vzory sú PRESNÉ, nie prefixové. `/^\/pack/` by chytilo aj podstránky, ktoré
//    bledú verziu nemajú, a pred nimi by bliklo BIELE — ten istý problém, naopak.
export const PAPER_ROUTES_PAGES: readonly RegExp[] = [
  // Homepage `/pack`.
  /^\/pack$/,
  // Zoznam psov `/pack/dogs` — `/pack/dogs/:id` je DOG ID, samostatný povrch nižšie.
  /^\/pack\/dogs$/,
  // DOG ID `/pack/dogs/<uuid>`.
  // ⚠️ Lookahead na `quiz` OSTÁVA, ale už len preto, aby holé `/pack/dogs/quiz`
  //    (bez kľúča) nespadlo do vzoru pre DOG ID — kvíz má vlastný riadok nižšie.
  /^\/pack\/dogs\/(?!quiz(?:\/|$))[^/]+$/,
  // Kvízy — `/pack/dogs/quiz/<key>` a osobnostný `/pack/nature` (16. 9. 2026).
  //
  // ⚠️ Pôvodná výnimka tvrdila, že kvíz „bledú verziu nemá". To PRESTALO PLATIŤ:
  //    panel kvízu je papyrusový v oboch šatoch (odfotené 16. 9.) — tmavý ostal len
  //    SHELL za ním. Pri zapnutom bledom šate si tak z papyrusového `/pack/dogs`
  //    preklikol do čiernej tapety a späť. Papyrusová karta na čiernej tapete NIE JE
  //    „tmavá vetva", je to nedorobený prevod.
  // ⚠️ `PAPER_ROUTES_PAGES` sa číta LEN pri `skin === 'paper'`, takže tmavý šat
  //    tieto dva riadky nevidí a vyzerá presne ako doteraz.
  /^\/pack\/dogs\/quiz\/[^/]+$/,
  /^\/pack\/nature$/,
  // Profil POUŽÍVATEĽA (s DOG ID nesúvisí) a cudzí profil.
  /^\/pack\/profile(\/|$)/,
  /^\/pack\/u(\/|$)/,
];

// `PAPER_ROUTES_EXTRA` = povrchy, ktoré papyrus dostávajú ZA PRÍZNAKOM a zapisuje ich ten, kto príznak pozná
// (`pages/Pack.tsx` pri TEST_BUILD: DOMOV je feed na papyruse bez ohľadu na prepínač šatu).
// ⚠️ Prečo nie `import { TEST_BUILD } from '@/lib/env'` priamo sem: tento súbor bundlujú aj node skripty
//    (`gen-nakres-brand.mjs`), kde `import.meta.env` neexistuje a `env.ts` by tam spadol.
export const PAPER_ROUTES_EXTRA: RegExp[] = [];

/** Spolu — na výpis/diagnostiku. Rozhoduje `isPaperRoute`, nie tento zoznam. */
export const PAPER_ROUTES: readonly RegExp[] = [...PAPER_ROUTES_LOCKED, ...PAPER_ROUTES_PAGES];

/**
 * Má daná cesta stáť na papyruse PRÁVE TERAZ?
 *
 * Vrstvy sú dve: `PAPER_ROUTES_LOCKED` platí vždy, `PAPER_ROUTES_PAGES` len keď je
 * v nastaveniach zapnutý bledý šat (`packSkin.ts`, východisko `dark`).
 *
 * ⚠️ Táto funkcia NIE JE reaktívna — číta šat v okamihu volania. Komponent, ktorý sa
 *    má prekresliť pri prepnutí prepínača, volá `usePaperRoute()` nižšie. Priame
 *    volanie `isPaperRoute` v rendere by po prepnutí nechalo starý šat až do ďalšej
 *    navigácie, a vyzeralo by to, že prepínač nefunguje.
 */
export const isPaperRoute = (pathname: string): boolean =>
  PAPER_ROUTES_LOCKED.some((r) => r.test(pathname)) ||
  PAPER_ROUTES_EXTRA.some((r) => r.test(pathname)) ||
  (getPackSkin() === 'paper' && PAPER_ROUTES_PAGES.some((r) => r.test(pathname)));

/** To isté, ale prihlásené na prepnutie šatu — pre komponenty. */
export function usePaperRoute(pathname: string): boolean {
  const skin = usePackSkin();
  return (
    PAPER_ROUTES_LOCKED.some((r) => r.test(pathname)) ||
    PAPER_ROUTES_EXTRA.some((r) => r.test(pathname)) ||
    (skin === 'paper' && PAPER_ROUTES_PAGES.some((r) => r.test(pathname)))
  );
}
