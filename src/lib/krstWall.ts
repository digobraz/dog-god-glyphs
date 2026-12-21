// STENA PSOV PRE KOTÚČ KRSTU — jedno stiahnutie, jedna kópia (15. 12. 2026).
// Matej testoval krst v iPhone: *„extrémne to seká a je pomalé… na pozadí sa riešili veci tak aby to zákazník nespozoroval“*.
// Kotúč (`KrstReel`) ťahal `get-grid-dogs?tiers=all` (celá stena ~156 psov) až PO odkaze, a to TROJ­NÁSOBNE
// (`FlowWelcomeScreen` dvakrát + kotúč) a potom čakal na fotky. Teraz sa stena stiahne RAZ, na pozadí, hneď keď
// krst začne (úvod / odhalenie), z nej sa nechá len chvost, ktorý kotúč ukáže, a jeho fotky a heroglyfy sa
// predhrejú do cache prehliadača — kotúč sa potom otvorí bez čakania.
// Server sa nemení (`get-grid-dogs` nemá `limit`): orezanie robí klient. Nápad na server: `?last=10`.
import { getWallFeedDirect } from '@/lib/sharedFetch';
import { fillUrl } from '@/services/cloudinaryService';

export type WallRow = {
  pack_number: number | null; dog_name: string | null; cloudinary_main_url: string | null;
  heroglyph_png_url: string | null; country: string | null; owner_message: string | null; wall_id?: string;
};
export type KrstWall = {
  /** Posledných `TAIL` psov s číslom a fotkou, od najnižšieho čísla. */
  tail: WallRow[];
  /** `wall_id` (id psa) → číslo; poistka, keď store číslo nepozná (nové načítanie okna). */
  byId: Record<string, number>;
};

const TAIL = 10;
const TTL = 3 * 60_000;
/** Fotka karty v kotúči (štvorec ~232–256 px). Jedno miesto pre kotúč aj predhriatie, aby sa trafili do tej istej cache. */
export const reelPic = (u: string) => (u ? fillUrl(u, 480, 480) || u : '');

let cache: Promise<KrstWall> | null = null;
let at = 0;

function slim(rows: WallRow[]): KrstWall {
  const byId: Record<string, number> = {};
  for (const r of rows) if (r.wall_id && r.pack_number != null) byId[r.wall_id] = r.pack_number;
  const tail = rows
    .filter((r) => r.pack_number != null && r.cloudinary_main_url)
    .sort((a, b) => (a.pack_number as number) - (b.pack_number as number))
    .slice(-TAIL);
  return { tail, byId };
}

/** Stiahne fotky a heroglyfy posledných psov do cache prehliadača (bez vloženia do DOM). */
function warm(w: KrstWall) {
  for (const r of w.tail.slice(-6)) {
    for (const src of [reelPic(r.cloudinary_main_url || ''), r.heroglyph_png_url || '']) {
      if (!src) continue;
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
    }
  }
}

/** Stena na pozadí. Volá sa opakovane bez škody (kópia platí 3 min); zlyhanie sa nekešuje. */
export function loadKrstWall(): Promise<KrstWall> {
  if (cache && Date.now() - at < TTL) return cache;
  at = Date.now();
  // Ten istý sľub ako ďakovačka (`FlowWelcomeFull`) — stena sa za krst a ďakovačku stiahne raz.
  const p: Promise<KrstWall> = getWallFeedDirect<WallRow>(TTL)
    .then((rows: unknown) => {
      const w = slim(Array.isArray(rows) ? (rows as WallRow[]) : []);
      warm(w);
      return w;
    })
    .catch((): KrstWall => { if (cache === p) cache = null; return { tail: [], byId: {} }; });
  cache = p;
  return p;
}

/** Predhriatie, keď je prehliadač nečinný — nezdržuje vykreslenie kroku, na ktorom človek práve je. */
export function prefetchKrstWall(): void {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  const run = () => { void loadKrstWall(); };
  if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 1500 });
  else window.setTimeout(run, 400);
}
