// POI vrstva mapy (issue #40) — pramene/pitná voda, výhľady, prístrešky, lavičky.
//
// ── DVA REŽIMY, JEDNO TELO ──────────────────────────────────────────────────
// `<PoiLayer />`            — body z `TRAIL_POI` (250 m koridor okolo trás). Článok výletu.
// `<PoiLayer tiles … />`    — body z dlaždíc `public/poi/v1/` (celé SK). Hlavná mapa a
//                             kreslenie trasy. Dnes nesú spacie miesta, neskôr pramene.
//
// ⚠️ LOCK Z 21. 8. („emoji POI len v blogu") SA 27. 8. ZÚŽIL, NEZRUŠIL. Matej: „ak by som
// chcel pramene, útulne… vidieť hneď — nie viditeľne pri odzoomovaní, ale pri veľkom
// priblížení by sa zobrazili, samozrejme aj pri tvorbe." Pod prahom priblíženia ostáva mapa
// krajiny príbehom o TRASÁCH — presne tak, ako to lock chcel. Nad prahom je to odpoveď na
// otázku „čo je tu v okolí", ktorú hľadanie podľa mena zodpovedať nevie.
//
// ⚠️ PRAH NA HLAVNEJ MAPE JE VYŠŠÍ NEŽ V ČLÁNKU a je to zámer: 13 bolo kalibrované na detail
// JEDNÉHO výletu. Preto je prah PARAMETER, nie druhá konštanta vedľa prvej.
//
// ⚠️ Kdekoľvek sa táto vrstva vykreslí, musí byť aj `<PoiAttribution />` — licencia ODbL.
//
// ⚠️ ZDROJ = OPENSTREETMAP (ODbL). POI z Mapy.cz sú dáta Seznamu a kopírovať sa NESMÚ —
// Mapy.com ostáva len ako podkladová dlaždicová vrstva. Licencia OSM vyžaduje viditeľnú
// atribúciu → `<PoiAttribution />` musí byť na každej mape, kde je táto vrstva.
//
// Dáta nie sú ťahané naživo: Overpass je nespoľahlivý (zažitý celoplošný výpadok), takže sú
// predpočítané do koridoru okolo našich trás skriptom `plany/compute-trail-poi.py` a zapečené
// generátorom do `src/data/trailPoi.generated.ts`.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Marker, Popup, useMap, useMapEvent } from 'react-leaflet';

// Odsadenie autopanu ako konštanta — stabilná referencia pre react-leaflet (slučku po kliku
// na značku rieši `popupOpen` nižšie, nie toto).
const PAN_TL: [number, number] = [20, 180];
const PAN_BR: [number, number] = [20, 110];
import L from 'leaflet';
import { TRAIL_POI, POI_ATTRIBUTION, type TrailPoi } from '@/data/trailPoi.generated';
import { FONT_UI, PACK_THEME as T, PACK_R } from '@/components/pack/packTheme';
import { POI_EMOJI, SVC_EMOJI, SVC_RIM, sleepEmoji, WORLD_RIM } from '@/components/pack/mapnotes/markEmoji';
import { SLUZBY_ON } from '@/lib/packFlags';
import { sysSrc } from '@/components/pack/SysIcon';
import { MAP_STICKERS_ON, stickerSrc, stickerImg, poiStickerPx, svcIcon } from '@/components/pack/mapnotes/mapStickers';
import { circleMarkHtml, CIRCLE_MARK_CSS } from '@/components/pack/mapnotes/circleMark';
import { usePoiTiles, type PoiTilePoint } from './usePoiTiles';
import { PlaceCard, PLACE_CARD_CSS } from './PlaceCard';
import { PlaceSheet, PLACE_PIN_CSS, PLACE_DONE_CLASS, PLACE_PIN_NAME_W, placePinHtml, type PlacePoint } from './PlaceSheet';
import { placeKindOf, postsAt, usePlacePosts } from './placePosts';
import { shelterAt, useShelters } from './ShelterBlock';
import { useT } from '@/i18n/LanguageContext';

// Pod týmto priblížením je mapa príbeh o TRASÁCH — lavičky a pramene by z nej urobili šum.
// 13 = štartovací zoom mapy v detaile výletu, kde je vrstva najužitočnejšia („kde je prameň
// na TEJTO trase") → prah je nižšie zámerne, aby si to tam človek nemusel doklikať.
export const POI_MIN_ZOOM = 13;
const POI_BENCH_MIN_ZOOM = 15;   // lavičiek je najviac a nesú najmenej informácie
const POI_MAX_RENDER = 200;      // strop na výrez — nad ním sa mapa mení na emoji tapetu
// Kto pri kolízii vyhráva. VODA je pre psa najdôležitejšia informácia na trase, lavička najmenej.
// Rozšírené 21. 8. o šesť nových typov: orientačné body (sedlo, rozhľadňa) a ciele
// (vodopád, jaskyňa) idú pred vybavenosťou (ohnisko), skalný bod je zaujímavosť
// a lavička ostáva posledná — je jej najviac a nesie najmenej.
// SPACIE MIESTA IDÚ PRED VŠETKÝM. Sú to položky nášho zoznamu, nie OSM tapeta — a útulňa,
// ktorá pri kolízii ustúpi lavičke, je presne to, kvôli čomu vrstva vzniká. Pramene hneď
// za nimi: voda je pre psa na trase najdôležitejšia informácia, lavička najmenej.
//
// ⚠️ MEDZI SPACÍMI MIESTAMI VYHRÁVA STRECHA NAD LÚKOU, a nie je to vkus — je to zistené.
// Pri Ďurkovej stojí útulňa a hneď vedľa nej (4 m!) táborisko „v prípade naplnenia kapacity
// útulne". S kempom pred chatou mapa v tom mieste ukázala DVA STANY a útulňu vôbec, hoci
// práve ona je to, čo tam človek hľadá. Táborisko pri chate je jej príveskom, nie súperom.
const POI_PRIORITY: Record<string, number> = {
  sleep_hut: -5, sleep_bivak: -3, sleep_camp: -2,
  // 👁️ VÝHĽAD HNEĎ ZA VODOU A STRECHOU (Matej 21. 11. 2026): „pre nás sú podstatné výhľady, pramene, útulne
  // a prístrešky". Do 21. 11. bol výhľad na 6 a ustupoval hradu aj vodopádu; jazerá a hrady idú za nimi.
  spring: 0, shelter: 1, viewpoint: 1.2, saddle: 2, castle: 2.5, water_jazero: 2.6, water_priehrada: 2.6, water_rybnik: 2.7, waterfall: 3, tower: 4,
  cave: 5, firepit: 7, cliff: 8, bench: 9,
};
// ⚠️ PRÍSTREŠOK BEZ SPANIA USTÚPI PRAMEŇU (31. 10. 2026). So zlúčením bivaku a prístreška je
// `sleep_bivak` 3 823 bodov, z toho len 149 sa dá prespať — zvyšok sú altánky na dážď. S prioritou
// spacieho miesta by zatienili vodu, ktorá je pre psa na trase najdôležitejšia.
// 🌊 VEĽKÉ VYHRÁ, MALÉ VYJDÚ PRI PRIBLÍŽENÍ (Matej 21. 11. 2026): *„keď bude mapa obsahovať veľa bodov,
// ukážu sa len tie najväčšie a pri zoomovaní budú vychádzať ostatné body"*. Rozostup nižšie je greedy —
// kto je v poradí skôr, ten miesto dostane. Jazero od 100 ha (Lipno, Mara, Orava) preto ide pred
// ostatnými vodami a hradmi (nie pred útulňou, prameňom, prístreškom a výhľadom), menšie podľa plochy; rybník pri dedine ustúpi a ukáže sa, keď sa značky roztiahnu.
// Postupne sa takto zoradia aj ostatné druhy — pravidlo je v `plany/zadanie-osm-susedia-2026-11-21.md` §7.
const LAKE_BIG_HA = 100;
const prio = (t: string, sleep?: boolean, ha?: number) =>
  // veľké jazero pred malými vodami a hradom, ale ZA útulňou, prameňom, prístreškom a výhľadom (21. 11. večer)
  t.startsWith('water_') && (ha ?? 0) >= LAKE_BIG_HA ? 1.5
    // 🐾 služby (13. 12.) stoja v obciach, kde prírodné body takmer nie sú — za výhľadom, pred sedlom
    : t.startsWith('svc_') ? 1.3
    : t === 'sleep_bivak' && !sleep ? 0.5 : POI_PRIORITY[t] ?? 99;

/** Bod ktoréhokoľvek z oboch zdrojov. `TrailPoi` má zúžený `t`, dlaždice nesú aj `sleep_*`. */
type AnyPoi = { t: string; lat: number; lon: number; name?: string; elev?: number; sleep?: boolean; ha?: number };

/** Emoji podľa zdroja typu. Sady sú DVE (`POI_EMOJI` pre OSM body, `SLEEP_EMOJI` pre spacie
 *  miesta) zámerne — spacie miesta si Matej vyberá zvlášť a majú na mape iné postavenie. */
const markEmojiFor = (t: string): string =>
  t.startsWith('sleep_') ? sleepEmoji(t)
    : t.startsWith('svc_') ? SVC_EMOJI[t.slice(4)] ?? '🐾'
    : (POI_EMOJI as Record<string, string>)[t] ?? '📍';
// Rozostup v px ~ veľkosť značky, nech sa dve nikdy neprekryjú. Značka je od 27. 8. kruh
// `WORLD_CIRCLE_PX` (24 px) — teda stále tretina pôvodnej pilulky (78 px), takže sa na tú
// istú mapu zmestí podstatne viac bodov. 26 nechávam zámerne o 2 px väčšie než kruh:
// biele kruhy, ktoré sa dotýkajú, splynú do jednej škvrny skôr než dve holé emoji.
const MARK_W = MAP_STICKERS_ON ? 32 : 26;
const MARK_H = MAP_STICKERS_ON ? 32 : 26;

// ── EMOJI BEZ NÁZVU (Matej 2026-08-21) ──────────────────────────────────────
// „POI z OMS by som celkom zmenil — nahradil tiež za emoji bez názvu — názov sa
// ukáže po prejdení myšou alebo kliku."
//
// Čo tým padlo: papyrusová pilulka s popiskom typu, farebný krúžok s hand-drawn
// glyfom a `POI_ICON_SRC`. Popisok na mape bol odpoveď na Matejovo „človek nevie
// čo to je" (30. 7.) — tá otázka nezmizla, len sa presunula z mapy na hover a klik.
// Emoji nesie význam samo a nezaberá 78 px šírky.
//
// Sada emoji je v `markEmoji.ts` (spoločná s mapovými značkami), nie tu — jeden
// zdroj, jedna zmena.
//
// ── BIELY KRUH S HNEDÝM LEMOM (Matej 2026-08-27) ────────────────────────────
// „všimol som si že útulňa jozefa maka je na mape čo je super ale dajme ich to bielych
// kružkov nech sú lepšie vidno... s tmavozeleným okrajom (to by sme mohli aplikovať na
// všetky emoji na mape týkajúce sa prírody -pramene lavičky skaly)."
//
// Čím to nahradilo TIEŇ BEZ PODLOŽKY: `drop-shadow` obkresľoval tvar emoji a na lese aj
// na snehu sa čítal — ale útulňa medzi trasami a značkami svorky ostávala najslabším
// prvkom mapy práve v okamihu, keď ju človek hľadá. Kruh jej dá rovnakú váhu ako majú
// hrozby a tipy, len o kúsok menšiu (`--world`, 24 px oproti 28).
//
// 🔴 ZELENÁ NEPREŠLA a je to zapísané v `markEmoji.ts` pri `WORLD_RIM`: `#3D7A4E` už na
// mape znamená TIP OD SVORKY a prírodných bodov budú desaťtisíce, takže by tú farbu
// prevahou počtu prepísali. Hnedá teda nie je vkus, je to hranica medzi SVETOM a SVORKOU.
//
// ⚠️ Kruh sa NESTAVIA tu — `circleMarkHtml()` je jediný staviteľ pre všetky kruhové
// značky mapy. Vlastný `<div>` s tými istými rozmermi by bol štvrtá kópia geometrie.
const svcHtml = (t: string, name = svcIcon(t)) => (name ? `<img src="${sysSrc(name)}" alt="" draggable="false">` : markEmojiFor(t));
const poiIcon = (t: string, zoom: number, done = false, icon?: string) => {
  const src = stickerSrc(t), svc = t.startsWith('svc_');
  return L.divIcon({
    className: 'mk-wrap',
    html: src
      ? stickerImg(src, done ? PLACE_DONE_CLASS : '', poiStickerPx(zoom))
      : circleMarkHtml(svc ? svcHtml(t, icon ?? svcIcon(t)) : markEmojiFor(t), svc ? SVC_RIM : WORLD_RIM, ` ${svc ? 'mk-circle--svc' : 'mk-circle--world'}${done ? PLACE_DONE_CLASS : ''}`),
  });
};

/** Vybraný bod = KVAPKA s menom (`PlaceSheet.tsx`, nákres v3). Kotva na špičke kvapky. */
const pinIcon = (t: string, name?: string, flip = false) => L.divIcon({
  className: 'mk-wrap',
  html: placePinHtml(stickerSrc(t) ? stickerImg(stickerSrc(t)!) : svcHtml(t), name, flip),
  iconSize: [0, 0],
});

const sameP = (a: { t: string; lat: number; lon: number } | null, b: { t: string; lat: number; lon: number }) =>
  !!a && a.t === b.t && a.lat === b.lat && a.lon === b.lon;

/** `?place=<typ>,<lat>,<lon>` — odkaz z „Poslať" (`PlaceSheet.tsx`). */
function placeFromUrl(): PlacePoint | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('place');
  const m = raw?.match(/^([a-z_]+),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
  if (!m || !placeKindOf(m[1])) return null;
  return { t: m[1], lat: Number(m[2]), lon: Number(m[3]) };
}

/** i18n kľúč popisku typu. Do 21. 8. tu bola natvrdo anglická mapa — v slovenskej
 *  appke teda svietilo „Viewpoint". Kľúče žijú v `sk.ts` aj `en.ts`. */
const poiLabelKey = (t: string): string =>
  t.startsWith('sleep_') ? `pack.sleep.${t.slice(6)}` : `pack.poi.${t}`;

/**
 * @param minZoom  prah priblíženia. Článok výletu berie `POI_MIN_ZOOM` (13), hlavná mapa
 *                 a kreslenie trasy 15 — inde by z mapy krajiny bola emoji tapeta.
 * @param tiles    body sa berú z dlaždíc `public/poi/v1/` (celé SK) namiesto `TRAIL_POI`
 *                 (250 m koridor okolo našich trás).
 */
export function PoiLayer({ minZoom = POI_MIN_ZOOM, tiles = false, drawing = false }: {
  minZoom?: number; tiles?: boolean;
  /** práve sa kreslí trasa — ťuk na miesto otvorí rovno postreh („Uložiť a kresliť ďalej") */
  drawing?: boolean;
} = {}) {
  const tx = useT();
  const map = useMap();
  // Postrehy členov — načítajú sa raz za život stránky, k bodu sa párujú vzdialenosťou.
  // Bez session (alebo bez platby) je zoznam prázdny a miesto ukáže „zatiaľ nikto nič".
  const posts = usePlacePosts();
  // Útulok, ktorý hľadá dobrovoľníkov, nesie inú značku (13. 12. 2026, `shelters.volunteers`)
  const shelters = useShelters(SLUZBY_ON && tiles);
  const [sel, setSel] = useState<PlacePoint | null>(null);
  const closeSel = useCallback(() => setSel(null), []);
  // DEV: rukoväť na mapu pre vizuálnu kontrolu z konzoly (`__MAP.setView([lat,lon], z)`).
  // react-leaflet inštanciu nikam nevystavuje a cez React fiber sa k nej dostať nedá, takže
  // bez tohto sa vrstva nedá odskúšať inak než ručným ťahaním mapy k správnemu kopcu.
  // `import.meta.env.DEV` je vo `vite build` false ⇒ do produkčného bundlu to nejde.
  if (import.meta.env.DEV) (window as unknown as { __MAP?: unknown }).__MAP = map;
  const [zoom, setZoom] = useState(() => map.getZoom());
  const [moveTick, setMoveTick] = useState(0);
  // handlery MUSIA mať stabilnú referenciu (useCallback) — inak useMapEvent pri každom renderi
  // odhlási starý a prihlási nový listener a udalosť sa vie stratiť v okne medzi tým
  // (rovnaký dôvod je rozpísaný pri TripMarkers v PackMap.tsx).
  const onZoomEnd = useCallback(() => setZoom(map.getZoom()), [map]);
  // 🔴 KÝM JE POPUP OTVORENÝ, POSUN MAPY VRSTVU NEPREKRESLÍ (audit 27. 9. 2026). react-leaflet
  //    volá `popup.update()` pri každej zmene detí popupu → autopan posunie mapu → `moveend`
  //    → render → nové deti → `update()` … = „Maximum update depth exceeded" po kliku na 💧/🅿️.
  //    Výrez sa dožene pri zatvorení popupu.
  const popupOpen = useRef(false);
  const onMoveEnd = useCallback(() => { if (!popupOpen.current) setMoveTick((n) => n + 1); }, []);
  const onPopupOpen = useCallback(() => { popupOpen.current = true; }, []);
  const onPopupClose = useCallback(() => { popupOpen.current = false; setMoveTick((n) => n + 1); }, []);
  useMapEvent('zoomend', onZoomEnd);
  useMapEvent('moveend', onMoveEnd);
  useMapEvent('popupopen', onPopupOpen);
  useMapEvent('popupclose', onPopupClose);
  // Odkaz „Poslať" otvorí miesto rovno (len hlavná mapa — článok má vlastný výrez).
  // ⚠️ Až PO `useMapEvent`: `setView` pred ich prihlásením odpáli `zoomend` naprázdno, vrstva
  // ostane na starom zoome pod prahom a dlaždice sa nenačítajú (zmerané 31. 10.).
  useEffect(() => {
    if (!tiles) return;
    const p = placeFromUrl();
    if (!p) return;
    map.setView([p.lat, p.lon], Math.max(16, minZoom));
    setZoom(map.getZoom());
    setMoveTick((n) => n + 1);
    setSel(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 🔎 Výber návrhu v hľadaní mapy (PackMap → `dogypt:poi-focus`): keď do 250 m stojí náš bod, otvorí sa jeho karta.
  // Matej 13. 12. 2026: „dám lupu, napíšem útulok a kliknem — nič sa nedeje" (mapa sa posunula, ale nič sa neotvorilo).
  const focusRef = useRef<{ lat: number; lon: number; name: string; at: number } | null>(null);
  useEffect(() => {
    if (!tiles) return;
    const on = (e: Event) => { focusRef.current = { ...(e as CustomEvent).detail, at: Date.now() }; setMoveTick((n) => n + 1); };
    window.addEventListener('dogypt:poi-focus', on);
    return () => window.removeEventListener('dogypt:poi-focus', on);
  }, [tiles]);

  // Hook sa volá VŽDY, aj keď `tiles` nie je zapnuté — podmienené volanie hooku React
  // nedovolí. Vypnutý vráti prázdno a nesiahne na sieť.
  const tilePoints: PoiTilePoint[] = usePoiTiles(map, tiles && zoom >= minZoom, zoom, moveTick);

  useEffect(() => {
    const f = focusRef.current;
    if (!f || !tilePoints.length) return;
    if (Date.now() - f.at > 15000) { focusRef.current = null; return; }
    const d = (p: { lat: number; lon: number }) => Math.hypot((p.lat - f.lat) * 111320, (p.lon - f.lon) * 75000);
    const near = tilePoints.filter((p) => placeKindOf(p.t) && d(p) < 250 && (SLUZBY_ON || !p.t.startsWith('svc_')));
    if (!near.length) return; // dlaždica ešte nemusí byť načítaná — skúsi sa pri ďalšom dotiahnutí
    const low = (x?: string) => (x ?? '').toLowerCase();
    near.sort((a, b) => Number(low(b.name).includes(low(f.name)) || low(f.name).includes(low(b.name))) - Number(low(a.name).includes(low(f.name)) || low(f.name).includes(low(a.name))) || d(a) - d(b));
    focusRef.current = null;
    setSel({ ...near[0] });
  }, [tilePoints]);

  // Miesto z odkazu (`?place=`, upozornenie, „Poslať“) nesie len druh a polohu. Keď sa mapa načíta, doplní sa z nej meno, telefón aj web —
  // dovtedy by karta písala len „Útulok“ (22. 12. 2026).
  useEffect(() => {
    if (!sel || sel.name) return;
    const hit = tilePoints.filter((p) => p.t === sel.t && p.name && Math.hypot((p.lat - sel.lat) * 111320, (p.lon - sel.lon) * 75000) < 30);
    if (hit.length === 1) setSel({ ...hit[0] });
  }, [tilePoints, sel]);

  const items = useMemo(() => {
    if (zoom < minZoom) return [];
    const bounds = map.getBounds().pad(0.2);
    const src: AnyPoi[] = tiles ? tilePoints : (TRAIL_POI as AnyPoi[]);
    // Hrad a jazero majú len samolepku, emoji sada ich nepozná: na webe pre členov sa zatiaľ nekreslia.
    const vis = src.filter((p) => (p.t !== 'bench' || zoom >= POI_BENCH_MIN_ZOOM) && ((p.t !== 'castle' && !p.t.startsWith('water_')) || MAP_STICKERS_ON) && (SLUZBY_ON || !p.t.startsWith('svc_')) && bounds.contains([p.lat, p.lon]));
    // ROZOSTUP (Matej 2026-07-30, prvé kolo naživo): značky sa na seba kopili — päť výhľadov
    // v jednom chumáči sa nedalo prečítať. Greedy filter v PIXELOCH: bod sa vykreslí len ak sa
    // jeho značka netrafí do už umiestnenej. Pri priblížení sa rozostup roztiahne a vynechané
    // body sa objavia samy — takže sa nič nestráca, len sa to nekopí.
    const placed: { x: number; y: number }[] = [];
    const out: AnyPoi[] = [];
    for (const p of [...vis].sort((a, b) => prio(a.t, a.sleep, a.ha) - prio(b.t, b.sleep, b.ha) || (b.ha ?? 0) - (a.ha ?? 0) || (b.name ? 1 : 0) - (a.name ? 1 : 0))) {
      const pt = map.latLngToContainerPoint([p.lat, p.lon]);
      if (placed.some((q) => Math.abs(q.x - pt.x) < MARK_W && Math.abs(q.y - pt.y) < MARK_H)) continue;
      placed.push({ x: pt.x, y: pt.y });
      out.push(p);
      if (out.length >= POI_MAX_RENDER) break;
    }
    return out;
    // moveTick je zámerná závislosť: posun mapy nemení `map`, ale mení viditeľný výrez
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, zoom, moveTick, minZoom, tiles, tilePoints]);

  // Bod z odkazu nemusí byť vo výreze ešte načítaný — doplní sa o meno a výšku, keď dlaždica príde.
  const selFull: PlacePoint | null = useMemo(() => {
    if (!sel) return null;
    const hit = (tiles ? tilePoints : (TRAIL_POI as AnyPoi[])).find((p) => sameP(sel, p));
    return hit ? { ...sel, ...hit } : sel;
  }, [sel, tiles, tilePoints]);
  const selKind = selFull ? placeKindOf(selFull.t) : null;
  // Meno pri pine ide naľavo, keď by vpravo vyšlo z okna (48 px kvapka + strop mena + okraj).
  // `moveTick`/`zoom` v závislostiach: posun mapy mení polohu pinu vo výreze.
  const selFlip = useMemo(() => {
    if (!selFull?.name) return false;
    const x = map.latLngToContainerPoint([selFull.lat, selFull.lon]).x;
    return x + 48 + PLACE_PIN_NAME_W + 8 > map.getSize().x;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, selFull, zoom, moveTick]);

  return (
    <>
      <style>{CIRCLE_MARK_CSS}</style>
      <style>{PLACE_CARD_CSS}</style>
      <style>{PLACE_PIN_CSS}</style>
      <style>{POI_CSS}</style>
      {items.map((p) => {
        const kind = placeKindOf(p.t);
        const label = p.name ? `${tx(poiLabelKey(p.t))} · ${p.name}` : tx(poiLabelKey(p.t));
        // MIESTO (5 druhov, Matej 31. 10.) → pin + šuplík `PlaceSheet`. Ostatné body (lavička,
        // sedlo, vodopád… — „mimo") si nechávajú pôvodnú bublinu `PlaceCard`, len na čítanie.
        if (kind) {
          if (sameP(sel, p)) return null;   // vybraný kreslí pin nižšie
          const done = posts.some((q) => q.isMine) && postsAt(posts, kind, p.lat, p.lon).some((q) => q.isMine);
          return (
            <Marker
              key={`poi-${p.t}-${p.lat}-${p.lon}`}
              position={[p.lat, p.lon]}
              icon={poiIcon(p.t, zoom, done, p.t === 'svc_utulok' && shelterAt(shelters, p)?.volunteers ? 'pridaj-cloveka' : undefined)}
              zIndexOffset={-600}   // POI nesmie prebiť trip pin ani vizuálne, ani klikom
              title={label}
              // ⚠️ Klik na značku do mapy NEPREPADNE (Leaflet `bubblingMouseEvents:false`
              //    pri značkách) — preto ťuk počas kreslenia trasy nepridá kotvu (zadanie bod 8).
              eventHandlers={{ click: () => setSel({ ...p }) }}
            />
          );
        }
        return (
          <Marker
            key={`poi-${p.t}-${p.lat}-${p.lon}`}
            position={[p.lat, p.lon]}
            icon={poiIcon(p.t, zoom)}
            zIndexOffset={-600}
            title={label}
          >
            {/* ⚠️ AUTOPAN MUSÍ POČÍTAŤ S CHROMOM NAD MAPOU, nie s hranou okna — karta sa otvára
                NAD značkou a s rovnomerným odsadením 20 px skončila za horným barom. */}
            <Popup
              className="poi-popup"
              closeButton={false}
              autoPanPaddingTopLeft={PAN_TL}
              autoPanPaddingBottomRight={PAN_BR}
            >
              <PlaceCard poiType={p.t} kindLabel={tx(poiLabelKey(p.t))} name={p.name} elevM={p.elev} tx={tx} />
            </Popup>
          </Marker>
        );
      })}
      {selFull && selKind && (
        <>
          <Marker
            key={`pin-${selFull.t}-${selFull.lat}-${selFull.lon}`}
            position={[selFull.lat, selFull.lon]}
            icon={pinIcon(selFull.t, selFull.name, selFlip)}
            zIndexOffset={900}
            interactive={false}
          />
          <PlaceSheet
            point={selFull}
            kind={selKind}
            posts={postsAt(posts, selKind, selFull.lat, selFull.lon)}
            drawing={drawing}
            onClose={closeSel}
            tx={tx}
          />
        </>
      )}
    </>
  );
}

/** Bublina s názvom — BLEDÁ od 31. 10. 2026 (ako šuplík miesta). Leaflet si nesie vlastný biely chrome (`-content-wrapper`, `-tip`) —
 *  bez prebitia by nad mapou svietil biely obdĺžnik. Rovnaký recept ako `.mn-popup`. */
const POI_CSS = `
.poi-popup .leaflet-popup-content-wrapper{background:${T.cardGrad};border:1.5px solid ${T.cardEdge};border-radius:${PACK_R.tile}px;box-shadow:${T.panelShadow};padding:0;overflow:hidden;}
/* ⚠️ ŽIADNE "width:auto" + "min-width:0". Práve tá dvojica (spolu s "word-break" v texte)
   zmrštila bublinu na šírku JEDNÉHO PÍSMENA a meno útulne sa vysypalo pod seba — Matej
   2026-08-27: „aha ako to hádže". Šírku nesie karta (".pcard", 260 px), bublina je len rám. */
.poi-popup .leaflet-popup-content{margin:0;padding:0;width:auto!important;min-width:260px;}
.poi-popup .leaflet-popup-tip{background:#F3E4C4;border:1.5px solid ${T.cardEdge};}
.poi-popup a.leaflet-popup-close-button{display:none;}
`;

// Atribúcia je PODMIENKA licencie ODbL, nie dekorácia — preto je v DOM natvrdo a nedá sa
// vypnúť spolu s vrstvou. Patrí na každú mapu, ktorá vykresľuje <PoiLayer />.
export function PoiAttribution({ style }: { style?: CSSProperties }) {
  return (
    <div
      style={{
        position: 'absolute', right: 12, bottom: 12, zIndex: 600,
        fontFamily: FONT_UI, fontWeight: 400, fontSize: 9.5, letterSpacing: '.04em',
        color: 'rgba(255,255,255,0.72)', background: 'rgba(20,20,20,0.72)',
        backdropFilter: 'blur(6px)', padding: '3px 8px', borderRadius: 8, pointerEvents: 'none',
        ...style,
      }}
    >
      POI {POI_ATTRIBUTION}
    </div>
  );
}
