// NAČÍTAVAČ DLAŽDÍC OSM BODOV — `public/poi/v2/`
//
// Zadanie: `plany/zadanie-vrstva-osm-body-2026-08-27.md` §6.3
// Dáta:    `node plany/gen-poi-tiles.mjs`
//
// ── PREČO NIE ŽIVÝ OVERPASS ────────────────────────────────────────────────
// Pri meraní 27. 8. `overpass-api.de` DVAKRÁT vrátil „The server is probably too busy",
// a to ako HTML stránku, nie JSON; mirror `overpass.kumi.systems` vrátil Internal Server
// Error. Vrstva, ktorá takto zhasne, vyzerá pre člena ako POKAZENÁ MAPA. Overpass sa preto
// používa len pri generovaní (`plany/compute-sleep-spots.py`), nikdy za behu appky.
//
// ── PREČO CACHE MIMO KOMPONENTU ────────────────────────────────────────────
// `Map` je na úrovni modulu zámerne. Človek prejde z mapy do článku výletu a späť, čím sa
// `PoiLayer` odmountuje — s cache v `useState` by sa tie isté dlaždice ťahali znova pri
// každom takom kroku. Takto sa každá stiahne raz na životnosť stránky.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Map as LeafletMap } from 'leaflet';
import { IS_APP } from '@/lib/isApp';
import { SLUZBY_ON } from '@/lib/packFlags';

/** Musí sedieť s `TILE_DEG` v `plany/gen-poi-tiles.mjs` — je to jediné číslo, ktoré si
 *  generátor a načítavač veria naslepo. Kontrola je nižšie: index nesie `tileDeg` a pri
 *  nezhode sa vrstva radšej vypne, než by kreslila body z posunutej mriežky. */
const TILE_DEG = 0.25;

/** Koľko dlaždíc naraz. Prehliadač zvládne viac, ale vrstva OSM bodov nesmie brať linku
 *  dlaždiciam podkladovej mapy — tie sú to, na čo človek čaká. */
const MAX_PARALLEL = 6;

/** Poistka proti nezmyselne veľkému výrezu (odzoomovanie na celý svet skôr, než sa stihne
 *  uplatniť prah priblíženia). Nad týmto počtom sa nenačíta nič — pri odzoomovaní sa aj tak
 *  nič nekreslí. */
const MAX_TILES_PER_VIEW = 24;

/** `t`: sleep_hut · sleep_camp · sleep_bivak · spring · viewpoint · castle · water_jazero|water_priehrada|water_rybnik.
 *  `sleep` = dá sa tu prespať (len `sleep_bivak`: basic_hut áno, ostatné prístrešky nie).
 *  `range` = pohorie, `district` = okres (bez „okres "), pečené z polygónov OSM pri generovaní.
 *  `desc` = popis z OSM (`description:sk` › `description`), `descEn` = `description:en` — ~400 bodov. */
export type PoiTilePoint = {
  t: string; lat: number; lon: number; name?: string; elev?: number;
  sleep?: boolean; phone?: string; web?: string; range?: string; district?: string;
  desc?: string; descEn?: string; ha?: number;
};

/** Piaty prvok záznamu v dlaždici (v2) — je tam LEN keď niečo nesie. */
type PoiTileExtra = { s?: 1; p?: string; w?: string; r?: string; o?: string; d?: string; de?: string; lt?: 'j' | 'p' | 'r'; ha?: number };

/** Jazero (21. 11. 2026, `plany/zadanie-osm-susedia-2026-11-21.md`): dlaždica nesie `lake` + druh vody `lt`,
 *  appka z neho robí typ samolepky, ktorý už pozná z výletov (`water_*` v `mapStickers.ts`). */
const LAKE_T = { j: 'water_jazero', p: 'water_priehrada', r: 'water_rybnik' } as const;

type TileIndex = { v: number; tileDeg: number; types: string[]; attribution: string; tiles: string[] };

// 📱 Appka dlaždice NEMÁ v balíku (`scripts/app-bez-poi.mjs`, R3 21. 11. 2026) — ťahá ich z webu.
// `VITE_POI_BASE` = test appky proti náhľadu (`go-live --preview`) skôr, než dáta pôjdu na dogypt.com.
const BASE = IS_APP ? ((import.meta.env.VITE_POI_BASE as string) || 'https://dogypt.com/poi/v2') : '/poi/v2';

// 🐾 SLUŽBY (13. 12. 2026) sú v SAMOSTATNEJ sade dlaždíc `/poi/sluzby-v1/` — staré verzie appky v obchodoch
// čítajú `/poi/v2` z dogypt.com a neznámy typ `svc_*` by nakreslili ako 📍. Tá istá mriežka, ten istý tvar.
const SVC_BASE = BASE.replace(/\/poi\/v2$/, '/poi/sluzby-v1');
let svcIndexPromise: Promise<Set<string> | null> | null = null;
let svcSet: Set<string> | null = null;
function loadSvcIndex(): Promise<Set<string> | null> {
  svcIndexPromise ||= fetch(`${SVC_BASE}/index.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j: TileIndex | null) => (svcSet = j && j.tileDeg === TILE_DEG ? new Set(j.tiles) : null))
    .catch(() => null);
  return svcIndexPromise;
}

const tileCache = new Map<string, PoiTilePoint[]>();
const inFlight = new Set<string>();
let indexPromise: Promise<TileIndex | null> | null = null;
let tileSet: Set<string> | null = null;

function loadIndex(): Promise<TileIndex | null> {
  indexPromise ||= fetch(`${BASE}/index.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j: TileIndex | null) => {
      if (!j) return null;
      // Posunutá mriežka by kreslila body na správnych súradniciach, ale ťahala by nesprávne
      // dlaždice — teda diery, ktoré vyzerajú ako „tu nič nie je". Radšej vypnutá vrstva.
      if (j.tileDeg !== TILE_DEG) {
        console.warn(`[poi] index má tileDeg=${j.tileDeg}, kód počíta s ${TILE_DEG} — vrstva sa vypína`);
        return null;
      }
      tileSet = new Set(j.tiles);
      return j;
    })
    .catch(() => null);
  return indexPromise;
}

function tileIdsFor(map: LeafletMap): string[] {
  const b = map.getBounds().pad(0.2);
  const out: string[] = [];
  const y0 = Math.floor(b.getSouth() / TILE_DEG);
  const y1 = Math.floor(b.getNorth() / TILE_DEG);
  const x0 = Math.floor(b.getWest() / TILE_DEG);
  const x1 = Math.floor(b.getEast() / TILE_DEG);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      out.push(`${y}_${x}`);
      if (out.length > MAX_TILES_PER_VIEW) return [];
    }
  }
  return out;
}

async function fetchTile(id: string): Promise<void> {
  if (tileCache.has(id) || inFlight.has(id)) return;
  inFlight.add(id);
  try {
    const urls = [...(tileSet?.has(id) ? [`${BASE}/${id}.json`] : []), ...(svcSet?.has(id) ? [`${SVC_BASE}/${id}.json`] : [])];
    const parts = await Promise.all(urls.map(async (u) => {
      const r = await fetch(u);
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as Record<string, Array<[number, number, string?, (number | null)?, PoiTileExtra?]>>;
    }));
    // Poziční n-tica z generátora: [lat, lon] · [lat, lon, meno] · [lat, lon, meno, výška] ·
    // [lat, lon, meno, výška, extra]. Prázdne meno / `null` výška pri bode s `extra` je zámer,
    // nie chyba dát — preto `name || undefined` a `elev != null`.
    const pts: PoiTilePoint[] = [];
    for (const [t, arr] of parts.flatMap((raw) => Object.entries(raw))) {
      for (const [lat, lon, name, elev, x] of arr) {
        pts.push({
          t: t === 'lake' ? LAKE_T[x?.lt ?? 'j'] : t, lat, lon,
          ...(name ? { name } : {}),
          ...(elev != null ? { elev } : {}),
          ...(x?.s ? { sleep: true } : {}),
          ...(x?.p ? { phone: x.p } : {}),
          ...(x?.w ? { web: x.w } : {}),
          ...(x?.r ? { range: x.r } : {}),
          ...(x?.o ? { district: x.o } : {}),
          ...(x?.d ? { desc: x.d } : {}),
          ...(x?.de ? { descEn: x.de } : {}),
          ...(x?.ha ? { ha: x.ha } : {}),
        });
      }
    }
    tileCache.set(id, pts);
  } catch {
    // ⚠️ ZLYHANIE JE TICHÉ ZÁMERNE. Bod navyše na mape nie je nič; hlásenie o chybe siete
    // nad mapou je horšie než chýbajúci prameň. Dlaždica sa NEUKLADÁ ako prázdna, takže sa
    // pri ďalšom posune skúsi znova.
  } finally {
    inFlight.delete(id);
  }
}

/**
 * Body z dlaždíc pre aktuálny výrez mapy.
 *
 * `zoom` a `moveTick` sú vstupy, nie odvodené hodnoty — Leaflet mení výrez bez toho, aby sa
 * menila referencia na `map`, takže bez nich by sa hook nikdy neprepočítal. Ten istý dôvod je
 * rozpísaný pri `TripMarkers` v `PackMap.tsx`.
 *
 * @param enabled  vrstva je zapnutá A zoom je nad prahom — pod prahom sa NIČ nesťahuje
 *                 (kreslenie sa filtruje inde, ale sieť má mlčať už tu)
 */
export function usePoiTiles(map: LeafletMap, enabled: boolean, zoom: number, moveTick: number): PoiTilePoint[] {
  const [ready, setReady] = useState(0);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      const [idx] = await Promise.all([loadIndex(), SLUZBY_ON ? loadSvcIndex() : null]);
      if (!idx || cancelled || !alive.current) return;
      const want = tileIdsFor(map).filter((id) => (tileSet?.has(id) || svcSet?.has(id)) && !tileCache.has(id));
      if (!want.length) return;
      // Fronta so stropom súbežnosti. `Promise.all` nad celým zoznamom by pri prvom otvorení
      // mapy vystrelil všetky dlaždice naraz a pobil sa s podkladovou mapou o linku.
      let i = 0;
      const worker = async () => {
        while (i < want.length && !cancelled) await fetchTile(want[i++]);
      };
      await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, want.length) }, worker));
      if (!cancelled && alive.current) setReady((n) => n + 1);
    })();
    return () => { cancelled = true; };
  }, [map, enabled, zoom, moveTick]);

  return useMemo(() => {
    if (!enabled) return [];
    const ids = tileIdsFor(map);
    const out: PoiTilePoint[] = [];
    for (const id of ids) {
      const pts = tileCache.get(id);
      if (pts) out.push(...pts);
    }
    return out;
    // `ready` je zámerná závislosť — dotiahnutá dlaždica nemení nič iné, na čo by sa dalo
    // reagovať. eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, enabled, zoom, moveTick, ready]);
}

// Atribúciu nesie `POI_ATTRIBUTION` v `trailPoi.generated.ts` a kreslí `<PoiAttribution />` —
// druhá kópia toho istého reťazca tu by sa raz rozišla a licenčný text sa rozísť nesmie.
