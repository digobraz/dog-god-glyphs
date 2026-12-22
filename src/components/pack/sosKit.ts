// ── SOS — spoločné drobnosti povrchov, ktoré ukazujú aktívne pátrania (4. 11. 2026) ──────────
// Popup trojuholníka, červený blok vo FEEDe, značky na /map a riadok v chvoste čítajú TIE ISTÉ aktívne
// straty. Jedno volanie `sosActive()` (krajina člena, bez telefónu) zdieľa `shared()`; po zmene
// (NAŠIEL SA, nové vyhlásenie) volaj `sosInvalidate()`.
// 🔴 Všetko je za `SOS_ON` — v ostrom builde `useSosActive` nevolá NIČ (žiadne `sos_*` v sieti).
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { FOUND_ON, SOS_ON } from '@/lib/env';
import { foundFeed, foundMine, type FoundFeedRow, type FoundMineRow } from '@/lib/found';
import { sosActive, sosRecentFound, lostShare, lostUrl, type SosActiveRow, type SosFoundRow } from '@/lib/sos';
import { intlLocale } from '@/i18n/bcp47';
import { toast } from '@/hooks/use-toast';
import { withTransform } from '@/services/cloudinaryService';
import { IS_APP } from '@/lib/isApp';
import { shareFile } from '@/lib/shareFile';

const TTL = 60_000; // B2 (15. 11. 2026): 30 → 60 s; po zmene ide `sosInvalidate()`
const EVT = 'dogypt:sos-changed';

let cache: { at: number; p: Promise<SosActiveRow[]> } | null = null;

/** Aktívne straty v krajine člena. Odhlásený / ostrý build ⇒ prázdno bez volania. */
export function loadSosActive(): Promise<SosActiveRow[]> {
  if (!SOS_ON) return Promise.resolve([]);
  if (cache && Date.now() - cache.at < TTL) return cache.p;
  const p = (async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) { cache = null; return [] as SosActiveRow[]; } // relácia ešte nedoletela: prázdno sa NECACHUJE
    const rows = await sosActive();
    return [...rows].sort((a, b) => Number(b.is_mine) - Number(a.is_mine) || (a.created_at < b.created_at ? 1 : -1));
  })().catch(() => { cache = null; return [] as SosActiveRow[]; });
  cache = { at: Date.now(), p };
  return p;
}

let foundCache: { at: number; p: Promise<SosFoundRow[]> } | null = null;

/** Nájdené psy z posledných 72 h v krajine člena (zelená karta vo FEEDe). Bez relácie / ostrý build ⇒ prázdno. */
export function loadSosFound(): Promise<SosFoundRow[]> {
  if (!SOS_ON) return Promise.resolve([]);
  if (foundCache && Date.now() - foundCache.at < TTL) return foundCache.p;
  const p = (async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) { foundCache = null; return [] as SosFoundRow[]; }
    return sosRecentFound();
  })().catch(() => { foundCache = null; return [] as SosFoundRow[]; });
  foundCache = { at: Date.now(), p };
  return p;
}

let foundNearCache: { at: number; p: Promise<FoundFeedRow[]> } | null = null;

/** Nálezy psov v okolí člena (karta „Nájdený pes v okolí“ vo FEEDe, 14. 12. 2026). Bez relácie / ostrý build / bez polohy ⇒ prázdno. */
export function loadFoundFeed(): Promise<FoundFeedRow[]> {
  if (!FOUND_ON) return Promise.resolve([]);
  if (foundNearCache && Date.now() - foundNearCache.at < TTL) return foundNearCache.p;
  const p = (async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) { foundNearCache = null; return [] as FoundFeedRow[]; }
    return foundFeed();
  })().catch(() => { foundNearCache = null; return [] as FoundFeedRow[]; });
  foundNearCache = { at: Date.now(), p };
  return p;
}

/** Zahodí odpoveď a vyzve všetky povrchy, aby sa načítali znova (po NAŠIEL SA, po vyhlásení). */
export function sosInvalidate(): void {
  cache = null;
  foundCache = null;
  foundNearCache = null;
  try { window.dispatchEvent(new Event(EVT)); } catch { /* SSR */ }
}

/** Zoznam aktívnych pátraní; obnoví sa pri návrate na kartu a po `sosInvalidate()`. */
export function useSosActive(): SosActiveRow[] {
  const [rows, setRows] = useState<SosActiveRow[]>([]);
  useEffect(() => {
    if (!SOS_ON) return;
    let alive = true;
    const load = () => { void loadSosActive().then((r) => { if (alive) setRows(r); }); };
    load();
    const onVis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener(EVT, load);
    // prvé načítanie môže predbehnúť obnovu relácie po otvorení stránky — keď príde, načítaj znova (TTL chráni pred zbytočným volaním)
    const { data: sub } = supabase.auth.onAuthStateChange((ev) => { if (ev === 'INITIAL_SESSION' || ev === 'SIGNED_IN') load(); });
    return () => { alive = false; sub.subscription.unsubscribe(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener(EVT, load); };
  }, []);
  return rows;
}

/** Zelené karty (nájdený pes, 72 h); obnovujú sa tými istými udalosťami ako červené. */
export function useSosFound(): SosFoundRow[] {
  const [rows, setRows] = useState<SosFoundRow[]>([]);
  useEffect(() => {
    if (!SOS_ON) return;
    let alive = true;
    const load = () => { void loadSosFound().then((r) => { if (alive) setRows(r); }); };
    load();
    const onVis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener(EVT, load);
    const { data: sub } = supabase.auth.onAuthStateChange((ev) => { if (ev === 'INITIAL_SESSION' || ev === 'SIGNED_IN') load(); });
    return () => { alive = false; sub.subscription.unsubscribe(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener(EVT, load); };
  }, []);
  return rows;
}

/** Nálezy v okolí (FEED); obnovujú sa tými istými udalosťami ako červené karty. */
export function useFoundFeed(): FoundFeedRow[] {
  const [rows, setRows] = useState<FoundFeedRow[]>([]);
  useEffect(() => {
    if (!FOUND_ON) return;
    let alive = true;
    const load = () => { void loadFoundFeed().then((r) => { if (alive) setRows(r); }); };
    load();
    const onVis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener(EVT, load);
    const { data: sub } = supabase.auth.onAuthStateChange((ev) => { if (ev === 'INITIAL_SESSION' || ev === 'SIGNED_IN') load(); });
    return () => { alive = false; sub.subscription.unsubscribe(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener(EVT, load); };
  }, []);
  return rows;
}

/** Moje aktívne nálezy (22. 12. 2026): karta „Podarilo sa?“ vo FEEDe, kým ju nálezca nezatvorí. */
export function useFoundMine(): FoundMineRow[] {
  const [rows, setRows] = useState<FoundMineRow[]>([]);
  useEffect(() => {
    if (!FOUND_ON) return;
    let alive = true;
    const load = () => { void supabase.auth.getSession()
      .then(({ data }) => (data.session ? foundMine() : []))
      .then((r) => { if (alive) setRows(r ?? []); }).catch(() => {}); };
    load();
    window.addEventListener(EVT, load);
    return () => { alive = false; window.removeEventListener(EVT, load); };
  }, []);
  return rows;
}

/** „pred 3 h" / „3 hours ago" — krátky relatívny čas posledného videnia. */
export function sosAgo(iso: string, lang: string): string {
  const mins = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  const rtf = new Intl.RelativeTimeFormat(intlLocale(lang), { numeric: 'auto' });
  const abs = Math.abs(mins);
  if (abs < 60) return rtf.format(mins, 'minute');
  if (abs < 60 * 24) return rtf.format(Math.round(mins / 60), 'hour');
  return rtf.format(Math.round(mins / 1440), 'day');
}

/** Obrázok letáku ako súbor pre natívne zdieľanie (CORS-otvorený Cloudinary). */
async function flyerFile(url: string, name: string): Promise<File | null> {
  try {
    const r = await fetch(url, { mode: 'cors' });
    if (!r.ok) return null;
    const b = await r.blob();
    return new File([b], `dogypt-sos-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'pes'}.${b.type === 'image/jpeg' ? 'jpg' : 'png'}`, { type: b.type || 'image/png' });
  } catch { return null; }
}

/**
 * JEDINÉ zdieľanie pátrania (FEED aj stránka psa aj verejná `/lost`): leták ako obrázok + odkaz, ak je
 * (`flyerUrl`) a prehliadač vie súbory; inak systémové zdieľanie odkazu; inak schránka (+ toast `copiedText`).
 * Počíta sa len skutočné zdieľanie (`lost_share`); zrušenie dialógu nie.
 */
export async function shareLostDog(a: {
  slug: string; name: string; text: string; copiedText: string; flyerUrl?: string | null;
}): Promise<'shared' | 'copied' | 'failed' | 'cancel'> {
  const url = lostUrl(a.slug);
  const nav = navigator as Navigator & { canShare?: (d?: ShareData) => boolean };
  const counted = () => { void lostShare(a.slug).catch(() => {}); };
  try {
    // V appke ide leták ako súbor cez natívny hárok (`shareFile`; nezávisí od `navigator.share` vo WebView).
    // `false` = zariadenie to nevie ⇒ nižšie spadne na odkaz / schránku.
    if (IS_APP && a.flyerUrl) {
      const file = await flyerFile(withTransform(a.flyerUrl, 'c_limit,w_1600,f_jpg,q_auto'), a.name);
      if (file && await shareFile(file, file.name)) { counted(); return 'shared'; }
    }
    if (a.flyerUrl && typeof nav.canShare === 'function' && typeof navigator.share === 'function') {
      const file = await flyerFile(withTransform(a.flyerUrl, 'c_limit,w_1600,f_jpg,q_auto'), a.name);
      if (file && nav.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: `${a.text} ${url}`, url });
        counted();
        return 'shared';
      }
    }
    if (typeof navigator.share === 'function') {
      await navigator.share({ title: a.text, text: a.text, url });
      counted();
      return 'shared';
    }
  } catch (e) { if (e instanceof DOMException && e.name === 'AbortError') return 'cancel'; /* iná chyba: schránka */ }
  try {
    await navigator.clipboard.writeText(url);
    toast({ title: a.copiedText });
    counted();
    return 'copied';
  } catch { toast({ title: url }); return 'failed'; }
}
