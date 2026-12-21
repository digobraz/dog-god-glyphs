import { SHEET_PALE, SHEET_CARVE } from '@/components/screens/flowPaleSkin';
import { SHEET_MEDAL } from '@/components/screens/flowMedallion';
import { SHEET_INTRO } from '@/components/screens/flowIntro';
import { Sheets } from '@/lib/styleOnce';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { isKrst } from '@/lib/krst';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useT } from '@/i18n/LanguageContext';
import { useDogyptStore } from '@/store/dogyptStore';
import { clearFlowDraft } from '@/lib/flowDraft';
import { FlowMedallion } from '@/components/screens/flowMedallion';
import { LetterReveal, REVEAL_S, LETTER_S } from '@/components/screens/flowIntro';
import { PACK_R, PACK_SPACE, PAGE_AIR } from '@/components/pack/packTheme';
import { B3_CSS } from '@/lib/papyrus3d';
import { LAPIS } from '@/components/pack/navGoldSkin';
import { LAB } from '@/lib/labTheme';
import { hekthorFace } from '@/lib/hekthorFaces';
import { readSvorka } from '@/lib/flowSvorka';
import { readDevSeed } from '@/lib/devSeed';
import { EDGE_BASE } from '@/lib/env';
import { getWallFeedDirect } from '@/lib/sharedFetch';
import { track } from '@/lib/analytics';
import { fillUrl } from '@/services/cloudinaryService';
import { CertificateCard } from '@/components/CertificateCard';
import { buildHeroglyphCode } from '@/lib/heroglyphCode';
import { VerticalHeroglyphFrame } from '@/components/VerticalHeroglyphFrame';
import { HeroglyphFrame } from '@/components/HeroglyphFrame';
import { ShareCard } from '@/components/ShareCard';
import { usePostPaymentPipeline } from '@/hooks/usePostPaymentPipeline';
import { cleanText, withFallback } from '@/components/screens/welcomeText';
import { APP_IN_STORES, appTarget } from '@/lib/appStores';
import { KrstReel } from '@/components/screens/KrstReel';

// ════════════════════════════════════════════════════════════════════════════
// FINÁLE PO PLATBE nového vstupu — `/heroglyph/welcome` (26. 9. 2026)
// ────────────────────────────────────────────────────────────────────────────
// Zadanie: `plany/zadanie-heroflow-po-platbe-2026-09-26/` (Matejov text
// doslova + nákres poradia). Jedna obrazovka, dve fázy ako ODHALENIE (krok 9):
//   1) HEKTOR — veľká bublina s fotkou: „Vitajte v DOGYPTE, <majiteľ> a <psi>!"
//   2) PORADIE — riadky predošlých psov vyrolujú hore a rozmažú sa, blok
//      nového psa (psov) zažiari, zapulzuje a zaradí sa; pod ním štyri vety
//      po jednej, progres k 1M a CTA NA STENU → reveal na stene (viac psov
//      postupne, `queue` v adrese — GodsGrid).
//
// 🔑 VETY SA VIAŽU NA SKUTOČNÝ POSTUP, nie na časovač: „profil" beží, kým
//    nepríde číslo psa, „certifikát", kým pipeline nevyrobí heroglyf (strop
//    8 s ako starý /welcome), až potom HOTOVO. Minimálne tempo drží čitateľnosť.
// 🔑 Starý tok ostáva na `/welcome` nedotknutý — sem vedie len platba svorky
//    (`create-checkout`, `isSvorka`).
// 🔑 V dielni (bez `session_id`) sa psi berú zo storu a čísla z dev seedu,
//    pipeline sa nespúšťa.
// ════════════════════════════════════════════════════════════════════════════

type NewDog = { id: string; name: string; photo: string; n: number | null; glyph: string; selections?: Record<string, string>; patronSvg?: string };
type PrevDog = { n: number; name: string; photo: string };

/** Minimálny čas, kým sa ukáže ďalšia veta (ms). */
const LINE_MIN = 1400;

function useWelcomeData(sessionId: string | null, free = false) {
  const store = useDogyptStore();
  const fallback = useMemo(() => {
    // DEV náhľad (`?dev=1`, storyboard, 1:1 náhľad kotúča 14. 12. 2026): prázdny store = vzorový Hektor s fotkou a odkazom.
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('dev') === '1' && !useDogyptStore.getState().dogName) {
      const st = useDogyptStore.getState();
      st.setDogName('HEKTHOR'); st.setDogPhotoUrl('/images/hektor-grid.webp'); st.setSelection('dogMessage', 'Ty si dôvod, prečo každé ráno vstávam s úsmevom.');
    }
    const seed = import.meta.env.DEV ? readDevSeed() : null;
    const base = seed?.packNumber ?? 73;
    // Dielňa vie 1–6 psov; psi navyše z dev seedu nemajú meno ani fotku.
    const DEV_NAMES = ['ALBA', 'BENO', 'CIRA', 'DUNO', 'EMA', 'FLÓRA'];
    return readSvorka().map((d, i): NewDog => ({
      id: d.flowId,
      name: d.dogName || (seed ? DEV_NAMES[(i - 1 + DEV_NAMES.length) % DEV_NAMES.length] : ''),
      photo: d.photo || '',
      // Hosť / hodnosť (`free`): číslo pridelil už zápis (`create-checkout`, 17. 11. 2026), nie dev seed.
      n: sessionId ? null : free ? (store.guestNumbers[store.guestIds[d.flowId]] ?? null) : base + i,
      glyph: '',
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [dogs, setDogs] = useState<NewDog[]>(fallback);
  const [owner, setOwner] = useState(store.ownerName || '');
  const [email, setEmail] = useState(store.email || '');
  const [session, setSession] = useState<Record<string, unknown> | null>(null);
  /** Pokusy o čísla sa minuli — obrazovka ide ďalej s tým, čo má (nezasekne sa). */
  const [settled, setSettled] = useState(false);

  // Hosť / hodnosť: číslo pridelil zápis, ale návrat zo Stripe je nové načítanie a store `guestNumbers` stratil
  // (koncept ho nenesie) ⇒ dočítaj z verejnej steny podľa `wall_id` (id psa). Slúži len ako poistka; číslo nikdy nevymýšľa.
  useEffect(() => {
    if (sessionId || !free) return;
    const ids = Object.values(useDogyptStore.getState().guestIds);
    if (!ids.length || !fallback.some((d) => d.n == null)) return;
    let alive = true;
    // Jeden zdieľaný sľub s `usePrevDogs` (a kotúčom krstu); číslo čerstvo zapísaného psa znesie len krátke okno.
    getWallFeedDirect<{ wall_id?: string; pack_number: number | null }>(10_000)
      .then((rows) => {
        if (!alive || !Array.isArray(rows)) return;
        const byId = new Map(rows.filter((r) => r.wall_id && r.pack_number != null).map((r) => [r.wall_id as string, r.pack_number as number]));
        const gi = useDogyptStore.getState().guestIds;
        setDogs((cur) => cur.map((d) => (d.n == null && byId.has(gi[d.id]) ? { ...d, n: byId.get(gi[d.id]) as number } : d)));
      })
      .catch(() => null);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    const delays = [1000, 2000, 4000, 8000, 15000];
    const attempt = async (k: number): Promise<void> => {
      try {
        const r = await fetch(`${EDGE_BASE}/get-session-data?session_id=${sessionId}`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();
        if (!d.dogName) throw new Error('empty session data');
        if (!alive) return;
        setSession(d);
        setOwner(d.ownerName || '');
        setEmail(store.email || d.email || '');   // server vracia e-mail maskovaný (bezpečnosť kolo 4) — vlastný z obchodu je celý
        const list: NewDog[] = Array.isArray(d.dogs) && d.dogs.length
          ? d.dogs.map((x: Record<string, unknown>) => ({
            id: String(x.id), name: String(x.dogName || ''), photo: String(x.dogPhotoUrl || ''),
            n: typeof x.packNumber === 'number' ? x.packNumber : null, glyph: String(x.heroglyphPngUrl || ''),
            selections: (x.selections as Record<string, string>) || undefined, patronSvg: String(x.patronSvg || ''),
          }))
          : [{ id: 'main', name: d.dogName, photo: d.dogPhotoUrl || '', n: typeof d.packNumber === 'number' ? d.packNumber : null, glyph: '' }];
        setDogs(list);
        // Číslo ešte nie je (webhook aj seal zaostali) ⇒ skús znova.
        if (list.some((x) => x.n == null) && k < delays.length) {
          setTimeout(() => { if (alive) void attempt(k + 1); }, delays[k]);
        } else {
          setSettled(true);
        }
      } catch (e) {
        if (!alive) return;
        if (k < delays.length) setTimeout(() => { if (alive) void attempt(k + 1); }, delays[k]);
        else { console.error('[flow-welcome] get-session-data failed:', e); setSettled(true); }
      }
    };
    void attempt(0);
    return () => { alive = false; };
  }, [sessionId]);

  return { dogs, owner, email, session, settled };
}

/** Predošlí psi v poradí (verejná stena). Koľko: aby nový pes stál v strede. */
function usePrevDogs(firstN: number | null, count: number, demoFill = false, free = false) {
  const [prev, setPrev] = useState<PrevDog[] | null>(null);
  // Hosť bez čísla (`free`) sa zaradí ZA všetkých, čo číslo majú.
  const anchor = firstN ?? (free ? Number.MAX_SAFE_INTEGER : null);
  useEffect(() => {
    if (anchor == null) return;
    let alive = true;
    // `?tiers=all` — číslo má od 17. 10. 2026 aj schválený hosť; bez neho by v rade boli diery.
    getWallFeedDirect<{ pack_number: number | null; dog_name: string | null; cloudinary_main_url: string | null }>()
      .catch(() => [])
      .then((rows) => {
        if (!alive) return;
        const list = rows
          .filter((r) => r.pack_number != null && r.pack_number < anchor)
          .sort((a, b) => (a.pack_number as number) - (b.pack_number as number))
          .slice(-count)
          .map((r) => ({ n: r.pack_number as number, name: r.dog_name || '', photo: r.cloudinary_main_url || '' }));
        // #1 = Hektor, zakladateľ — stena ho má natvrdo, z DB nepríde.
        if (list.length < count && !list.some((d) => d.n === 1)) list.unshift({ n: 1, name: 'HEKTHOR', photo: '/images/hektor-grid.webp' });
        // DIELŇA: DEV databáza má troch psov, LIVE ~70. Bez platby (lab) sa
        // poradie doplní ukážkovými riadkami s číslami tesne pod novým psom,
        // aby sa obrazovka ladila na tom, čo uvidí skutočný kupec.
        if (demoFill && list.length < count) {
          const DEMO = ['BRUNO', 'LUNA', 'MAX', 'BELLA', 'ROCKY', 'NELA', 'ARGO', 'KIRA', 'BOBO', 'DAISY', 'RÉX', 'MIA'];
          const have = new Set(list.map((d) => d.n));
          const fill: PrevDog[] = [];
          for (let n = anchor - 1; n > 1 && fill.length + list.length < count; n--) {
            if (!have.has(n)) fill.unshift({ n, name: DEMO[n % DEMO.length], photo: '' });
          }
          const merged = [...list, ...fill].sort((a, b) => a.n - b.n).slice(-count);
          setPrev(merged);
          return;
        }
        setPrev(list);
      })
      .catch(() => { if (alive) setPrev([]); });
    return () => { alive = false; };
  }, [anchor, count, demoFill]);
  return prev;
}

const pic = (u: string) => (u ? fillUrl(u, 96, 96) || u : '');
/** Fotka v riadku; keď sa nenačíta, ostane prázdna jamka (nie ikonka rozbitého obrázka). */
const Ph = ({ src }: { src: string }) => (
  <span className="wl-ph">
    {src && <img src={pic(src)} alt="" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />}
  </span>
);

const clean = cleanText;

export function FlowWelcomeFull() {
  const t = useT();
  const tx = withFallback(t);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const sessionId = params.get('session_id');
  // KONIEC BEZ PLATBY ZA PSA (11. 11. 2026): `?free=1` = hosť (Veriaci €0), `?rank=<hodnosť>` = po Vstupnom cez Stripe.
  // Pes nemá `session_id`; číslo mu pridelí schválenie fotky, nie táto obrazovka.
  const rankParam = params.get('rank');
  const rankPaid = rankParam && ['akolyta', 'knaz', 'vezir', 'farao'].includes(rankParam) ? rankParam : null;
  const free = !sessionId && (params.has('free') || !!rankPaid);
  const krst = isKrst();
  // Návrat zo Stripe ide od 19. 11. 2026 rovno sem (`?rank=…&vstupne=cs_…`), meranie ostáva to isté.
  const paidRet = params.get('vstupne');
  useEffect(() => { if (paidRet && /^cs_(test|live)_/.test(paidRet)) track('vstupne_paid_return'); }, [paidRet]);
  const guestIds = useDogyptStore((s) => s.guestIds);
  const { dogs, owner, email, session, settled } = useWelcomeData(sessionId, free);

  // ── FÁZA 1: HEKTOR ─────────────────────────────────────────────────────
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [phase, setPhase] = useState<'hero' | 'rank'>(reduced ? 'rank' : 'hero');
  const ownerFirst = (owner || '').trim().split(/\s+/)[0] || '';
  // Majiteľ a psi jedným zoznamom: „Matej, HEKTHOR a BELLA!" (nie „Matej a HEKTHOR a BELLA").
  const names = [ownerFirst, ...dogs.map((d) => d.name)].filter(Boolean);
  const and = t('heroglyph.flow.welcomeNew.and');
  const titleA = t('heroglyph.flow.welcomeNew.hi');
  const titleB = (names.length > 1 ? `${names.slice(0, -1).join(t('heroglyph.flow.listSep'))}${and}${names[names.length - 1]}` : (names[0] || '')) + '!';
  const introMs = Math.min(4200, Math.round((REVEAL_S + (titleA + titleB).length * LETTER_S + 1.6) * 1000));
  useEffect(() => {
    if (phase !== 'hero') return;
    const id = window.setTimeout(() => setPhase('rank'), introMs);
    return () => window.clearTimeout(id);
  }, [phase, introMs]);
  const heroMedallion = useMemo(() => {
    if (typeof window === 'undefined') return 240;
    const byWidth = Math.min(window.innerWidth, 640) * 0.72;
    const byHeight = window.innerHeight * 0.4;
    return Math.round(Math.max(148, Math.min(320, Math.min(byWidth, byHeight))));
  }, []);

  // ── FÁZA 2: PORADIE ─────────────────────────────────────────────────────
  const firstN = dogs[0]?.n ?? null;
  // Matej 26. 9.: *„obsah je malý = musíme to roztiahnuť… ak je sám pes a jeden
  // riadok, logicky musíme pridať viac psov"*. Poradie berie VŠETKU voľnú výšku
  // dosky a stojí pri spodku (nový pes ≈ stred obrazovky); predošlých sa načíta
  // 12 a čo sa nezmestí, odreže horný okraj pod zošednutím.
  const prev = usePrevDogs(firstN, 12, import.meta.env.DEV && !sessionId && !free, free);
  // Koľko predošlých ukázať: poradie zaberie ~50 % výšky okna (pri pretečení ho ústup nižšie stiahne), nový pes (psi)
  // v ňom stojí dole ⇒ ≈ stred obrazovky. Zvyšok výšky dostane spodok, nie
  // prázdne miesto nad riadkami (Matej 26. 9.: *„hore je veľa miesta… nájdi v tom logiku"*).
  const prevVisible = useMemo(() => {
    if (typeof window === 'undefined') return 4;
    const mobile = window.innerWidth <= 600;
    const step = mobile ? 56 : 64;
    const fresh = (dogs.length >= 4 ? (mobile ? 56 : 60) : (mobile ? 64 : 72)) * dogs.length;
    return Math.max(1, Math.min(10, Math.floor((window.innerHeight * 0.5 - fresh) / step)));
  }, [dogs.length]);
  // ── ZMESTIŤ SA BEZ SCROLLU (Matej 26. 9.: *„nasimulovať 2-3-4-5-6 psov"*) ──
  // Merané: pri 4–6 psoch na nízkom okne (1477×724, 375×667) doska pretiekla
  // o 38–166 px. Obrazovka preto po každom vykreslení zmeria pretečenie javiska
  // a ustúpi v poradí: predošlí psi (až po jedného) → menšia pečať → nižšie
  // riadky → posledný predošlý → pečať bez obrázka (motto ostane). Vzduch od
  // okraja (PAGE_AIR) sa nezmenšuje nikdy — ustupuje obsah.
  const stageRef = useRef<HTMLDivElement>(null);
  const [drop, setDrop] = useState(0);
  const [tight, setTight] = useState(0);
  const shownPrev = Math.max(0, Math.min(prev?.length ?? 0, prevVisible) - drop);
  useLayoutEffect(() => {
    if (phase !== 'rank' || prev == null) return;
    const st = stageRef.current;
    if (!st || st.scrollHeight - st.clientHeight <= 1) return;
    if (shownPrev > 1) setDrop((d) => d + 1);
    else if (tight < 2) setTight((x) => x + 1);
    else if (shownPrev > 0) setDrop((d) => d + 1);
    else if (tight < 3) setTight(3);
  });
  useEffect(() => {
    const reset = () => { setDrop(0); setTight(0); };
    window.addEventListener('resize', reset);
    return () => window.removeEventListener('resize', reset);
  }, []);
  const [rolled, setRolled] = useState(false); // predošlí vyrolovali a rozmazali sa
  const [joined, setJoined] = useState(false); // nový pes sa zaradil
  useEffect(() => {
    if (phase !== 'rank' || prev == null) return;
    const a = window.setTimeout(() => setRolled(true), 400 + prev.length * 180);
    const b = window.setTimeout(() => setJoined(true), 400 + prev.length * 180 + 1500);
    return () => { window.clearTimeout(a); window.clearTimeout(b); };
  }, [phase, prev]);

  // ── CERTIFIKÁT PRE KAŽDÉHO PSA (Matej 26. 9.: *„certifikát musí mať každý pes!"*) ──
  // Pipeline (PDF + heroglyf + share karta) beží pre psov PO SEBE — každý má
  // vlastný skrytý rám (`DogCertJob`, kľúč = pes), aby sa kresby nemiešali.
  // Na ďalšieho psa sa ide, keď sú PDF uložené, alebo po 25 s (zvyšok dorobí
  // DOG ID v /pack na požiadanie, ako doteraz).
  const [glyphs, setGlyphs] = useState<Record<string, string>>({});
  // Zvislé heroglyfy pre odhalenie na stene (16. 10. 2026) — len v pamäti, do DB nejdú.
  const [glyphsV, setGlyphsV] = useState<Record<string, string>>({});
  const [job, setJob] = useState(0);
  const sel = (session?.selections as Record<string, string>) || {};
  // Skryté rámy majiteľa čítajú store — po platbe na inom zariadení by bol prázdny.
  useEffect(() => {
    if (free) clearFlowDraft();   // hosť je zapísaný, účet vznikol — koncept vstupu už netreba
  }, [free]);
  useEffect(() => {
    if (!session) return;
    clearFlowDraft();   // platba prešla — koncept vstupu už netreba (lib/flowDraft.ts)
    const s = useDogyptStore.getState();
    const d = session as Record<string, string>;
    if (d.dogName && s.dogName !== d.dogName) s.setDogName(d.dogName);
    if (d.ownerName && s.ownerName !== d.ownerName) s.setOwnerName(d.ownerName);
    if (d.dogPhotoUrl && s.dogPhotoUrl !== d.dogPhotoUrl) s.setDogPhotoUrl(d.dogPhotoUrl);
    if (d.patronSvg && s.patronSvg !== d.patronSvg) s.setPatronSvg(d.patronSvg);
    Object.entries(sel).forEach(([k, v]) => { if (typeof v === 'string') s.setSelection(k, v); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);
  // 🔴 Test platbou na DEV 26. 9.: pes bez čísla (rozbité počítadlo) zasekol
  //    obrazovku navždy na „generuje sa certifikát". Po vyčerpaní pokusov
  //    (`settled`) sa ide ďalej a pes bez čísla sa preskočí — certifikát mu
  //    dorobí DOG ID v /pack, keď číslo dostane.
  const runJobs = !!sessionId && ((!!session && dogs.every((d) => d.n != null)) || settled);
  const jobDog = runJobs ? dogs[job] : undefined;
  useEffect(() => {
    if (jobDog && jobDog.n == null) setJob((j) => j + 1);
  }, [jobDog]);
  useEffect(() => {
    if (!jobDog) return;
    const dogId = jobDog.id;
    const id = window.setTimeout(() => setJob((j) => (dogs[j]?.id === dogId ? j + 1 : j)), 25000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobDog]);
  const glyphUrl = dogs[0] ? glyphs[dogs[0].id] || '' : '';

  // ── VETY PO JEDNEJ ────────────────────────────────────────────────────
  // 1 profil (kým nepríde číslo) · 2 certifikát (kým nie je heroglyf) · 3 HOTOVO · 4 1M + progres + CTA.
  const profileDone = firstN != null || settled || free;
  const certDone = !sessionId || (runJobs && job >= dogs.length);
  const [line, setLine] = useState(0);
  useEffect(() => {
    if (!joined) return;
    const ready = [true, profileDone, certDone, true][line] ?? true;
    if (line >= 4 || !ready) return;
    // Po certifikáte rovno na poďakovanie — „Hotovo! Všetko máš v maile!" (riadok 3)
    // nahradil trvalý riadok o vstupnom odkaze (Matej 16. 10. 2026: *„urobiť poriadok"*).
    const id = window.setTimeout(() => setLine((l) => (l === 2 || (free && l === 1) ? 4 : l + 1)), line === 0 ? 200 : LINE_MIN);
    return () => window.clearTimeout(id);
  }, [joined, line, profileDone, certDone, free]);

  const purchaseTracked = useRef(false);
  useEffect(() => {
    if (purchaseTracked.current || !sessionId || firstN == null) return;
    purchaseTracked.current = true;
    track('purchase_completed', { pack_number: firstN, dogs: dogs.length });
  }, [sessionId, firstN, dogs.length]);

  const toWall = () => {
    const [first, ...rest] = dogs;
    if (!first) return navigate('/');
    // Hosť bez čísla: stena nemá čo zapečatiť, ukáže jeho kartu podľa id (ako ďakovačka hosťa, `/?dog=`).
    if (free && first.n == null) return navigate(guestIds[first.id] ? `/hall?dog=${guestIds[first.id]}` : '/hall');
    const q = new URLSearchParams({ reveal: 'true', dogName: first.name, packNumber: String(first.n ?? 0) });
    if (first.photo) q.set('photoUrl', first.photo);
    // V dielni (bez platby) heroglyf nevznikne a stena by spálila len logo —
    // na test poslúži Hektorov (Matej 26. 9.: *„nevidím zápis animáciu na wall"*).
    const g = glyphs[first.id] || first.glyph || (import.meta.env.DEV && !sessionId ? '/images/hekthor-heroglyph.webp' : '');
    if (g) q.set('heroglyphUrl', g);
    const gv = glyphsV[first.id] || (import.meta.env.DEV && !sessionId ? '/heroglyph/dogtrix/glyphs/01.png' : '');
    if (gv) q.set('heroglyphVUrl', gv);
    // Viac psov: stena ich zapečatí postupne (GodsGrid číta `queue`).
    if (rest.length) q.set('queue', JSON.stringify(rest.map((d) => ({ n: d.n ?? 0, name: d.name, photo: d.photo, glyph: glyphs[d.id] || d.glyph }))));
    // Na STENU (`/wall`), nie na `/` — od FLIPu 7. 10. je `/` film otvorený guľou
    // a zápis psa bežal pod ňou (DEV nákup 15. 10.: kupec videl návštevnícky pútač).
    navigate(`/hall?${q.toString()}`);
  };

  // CTA HNEĎ PO ZARADENÍ (Matej 27. 9., audit 26. 9.: finále trvalo 12–14 s do
  // klikateľného CTA). Certifikát sa ale vyrába NA TEJTO obrazovke (`DogCertJob`),
  // takže skorý odchod by ho prerušil — ťuk pred dokončením sa zapamätá a na
  // stenu sa ide, až keď je hotový (strop drží 25 s na psa vyššie).
  const [wantWall, setWantWall] = useState(false);
  const ctaReady = certDone;
  useEffect(() => {
    if (wantWall && ctaReady) toWall();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantWall, ctaReady]);

  const totalN = Math.max(dogs.reduce((m, d) => Math.max(m, d.n ?? 0), 0), free ? (prev ?? []).reduce((m, d) => Math.max(m, d.n), 0) : 0);
  const pct = Math.max(2, Math.min(100, (totalN / 1_000_000) * 100));

  // ── STAVY BEZ PSA (Matej 15. 11. 2026: „oprav to všetko“) ──────────────────
  // Bez mena psa nemá obrazovka čo ukázať. Dovtedy z toho zostala holá pilulka „#73“
  // na prázdnej stránke (číslo z dielne, nie od kupca). Tri stavy, každý karta + cesta ďalej:
  //   loading = ide `get-session-data` · failed = vyčerpané pokusy · empty = adresa bez `session_id`.
  const view: 'loading' | 'failed' | 'empty' | null = dogs.some((d) => d.name) ? null
    : sessionId ? (settled ? 'failed' : 'loading') : 'empty';
  if (view) {
    return (
      <div className="hf-pale flex flex-col h-[100dvh] overflow-hidden">
        <Sheets list={[SHEET_PALE, SHEET_CARVE, SHEET_MEDAL]} /><style>{B3_CSS}{WELCOME_CSS}</style>
        <div className="hf-stage wl-page">
          <div className="w-full max-w-xl flex flex-col items-center wl-state-wrap">
            <motion.div className="wl-state" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} aria-busy={view === 'loading'}>
              <span className="hf-medin"><FlowMedallion src={hekthorFace('welcome')} size={heroMedallion} className="hf-medal" /></span>
              <h2 className="wl-state-h">
                {view === 'loading' ? clean(t('welcome.cta.preparing')).toLowerCase().replace(/^./, (c) => c.toUpperCase())
                  : view === 'failed' ? tx('heroglyph.flow.welcomeState.failedTitle', 'We could not load your entry')
                  : tx('heroglyph.flow.welcomeState.emptyTitle', 'There is nothing to show here yet')}
              </h2>
              {view !== 'loading' && (
                <p className="wl-state-p">
                  {view === 'failed'
                    ? tx('heroglyph.flow.welcomeState.failedSub', 'Reload the page in a moment. The link to your profile is also in your e-mail.')
                    : tx('heroglyph.flow.welcomeState.emptySub', 'This page opens after you join. Start with your dog and your heroglyph.')}
                </p>
              )}
              {view === 'loading' && <span className="wl-state-dots" aria-hidden><i /><i /><i /></span>}
              {view !== 'loading' && (
                <button type="button" className="pk-b3 pk-b3--lapis wl-cta" onClick={() => (view === 'failed' ? window.location.reload() : navigate('/heroglyph'))}>
                  {view === 'failed' ? tx('heroglyph.flow.welcomeState.retry', 'Try again') : t('wall.hero.cta')}
                </button>
              )}
            </motion.div>
          </div>
        </div>
      </div>
    );
  }  // KRST (14. 12. 2026, Matej: *„A, postav“*): po odkaze ide KOTÚČ Siene psov namiesto zoznamu pod sebou.
  if (krst) return <KrstReel dogs={dogs} onNext={() => navigate('/heroglyph/ziskal')} onFail={() => navigate('/heroglyph/reveal', { replace: true })} />;


  return (
    <div className="hf-pale flex flex-col h-[100dvh] overflow-hidden">
      <Sheets list={[SHEET_PALE, SHEET_CARVE, SHEET_MEDAL, SHEET_INTRO]} /><style>{B3_CSS}{WELCOME_CSS}</style>
      {/* BEZ LOGA HORE (Matej 26. 9.: *„posledná stránka nebude mať horné logo…
          tým je väčšia na obsah práve kvôli pečati"*). Punc nesie pečať nad mottom. */}
      <div className={`hf-stage wl-page wl-tight-${tight}`} ref={stageRef}>
        <div className="w-full max-w-xl flex flex-col items-center">
          <AnimatePresence mode="wait">
            {phase === 'hero' ? (
              <motion.button
                key="hero"
                type="button"
                className="wl-hero"
                onClick={() => setPhase('rank')}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: -16 }}
                transition={{ duration: 0.4 }}
              >
                <span className="hf-medin">
                  <FlowMedallion src={hekthorFace('welcome')} size={heroMedallion} className="hf-medal" />
                </span>
                <span className="wl-hero-h">
                  <LetterReveal text={titleA} from={REVEAL_S} />
                  <span className="wl-br" aria-hidden />
                  <LetterReveal text={titleB} from={REVEAL_S + titleA.length * LETTER_S} bold />
                </span>
              </motion.button>
            ) : (
              <motion.div
                key="rank"
                className="wl-stack"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
              >
                <div className="hf-plate">
                  {/* PORADIE — predošlí hore rozmazaní, nový pes (psi) pod nimi. */}
                  <div className="wl-rank">
                    {/* Predošlí majú VLASTNÝ orezový obal so zošednutím zhora; nový pes
                        stojí mimo neho, inak mu orez odstrihol zväčšenie aj žiaru
                        (Matej 26. 9.: *„blok so zaplateným psom je orezaný"*). */}
                    <div className="wl-prev">
                    {(prev ?? []).slice(prev && shownPrev ? -shownPrev : (prev?.length ?? 0)).map((d, i) => (
                      <motion.div
                        key={`p${d.n}`}
                        className={`wl-row is-prev${rolled ? ' is-blur' : ''}`}
                        initial={{ opacity: 0, y: 64 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.15 + i * 0.18, duration: 0.45, ease: 'easeOut' }}
                      >
                        <Ph src={d.photo} />
                        <span className="wl-name">{d.name}</span>
                        <span className="wl-num">#{d.n}</span>
                      </motion.div>
                    ))}
                    </div>
                    {rolled && dogs.map((d, i) => (
                      <motion.div
                        key={`n${d.id}`}
                        className={`wl-row is-new${joined ? ' is-joined' : ''}${dogs.length >= 4 ? ' is-many' : ''}`}
                        initial={{ opacity: 0, scale: 1.18, y: 24 }}
                        animate={joined ? { opacity: 1, scale: 1, y: 0 } : { opacity: 1, scale: 1.12, y: 0 }}
                        transition={{ delay: joined ? 0 : i * 0.35, duration: 0.6, ease: [0.2, 0.8, 0.3, 1] }}
                      >
                        <Ph src={d.photo} />
                        <span className="wl-name">{d.name}</span>
                        <span className="wl-num">{d.n != null ? `#${d.n}` : ''}</span>
                      </motion.div>
                    ))}
                  </div>

                  {/* SPODOK MÁ MIESTO VYHRADENÉ OD ZAČIATKU — vety, progres, pečať aj CTA
                      sú v toku stále a len sa zjavia, takže poradie nad nimi neposkočí. */}
                  <div className="wl-foot">
                    {/* VETY PO JEDNEJ, groteskom (Matej 26. 9.: *„tie oznamy dajme groteskom"*).
                        Na konci ostane len poďakovanie — *„hláška HOTOVO tam byť nemusí"*. */}
                    <div className="wl-foot-top">
                    <div className="wl-lines" aria-live="polite">
                      {line >= 1 && line < 3 && (
                        <motion.p className="wl-line" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                          {clean(t('heroglyph.flow.welcomeNew.l1'))}
                        </motion.p>
                      )}
                      {line === 2 && (
                        <motion.p className="wl-line" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                          {clean(t('heroglyph.flow.welcomeNew.l2'))}{dogs.length > 1 && runJobs ? ` ${Math.min(job + 1, dogs.length)}/${dogs.length}` : ''}
                        </motion.p>
                      )}
                      {line >= 4 && (
                        <motion.p className="wl-thanks" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                          {t('heroglyph.flow.welcomeNew.l4')}
                        </motion.p>
                      )}
                    </div>

                    <motion.div className="wl-goal" initial={false} animate={{ opacity: line >= 4 ? 1 : 0 }} transition={{ delay: 0.4 }}>
                      <div className="wl-bar" role="progressbar" aria-valuemin={0} aria-valuemax={1000000} aria-valuenow={totalN}>
                        <motion.span initial={{ width: 0 }} animate={{ width: line >= 4 ? `${pct}%` : 0 }} transition={{ delay: 0.6, duration: 1.2, ease: 'easeOut' }} />
                      </div>
                      <span className="wl-goal-t">{t('heroglyph.flow.welcomeNew.goal', { n: totalN.toLocaleString('sk-SK') })}</span>
                    </motion.div>

                    </div>

                    {/* RYTINA oddelí poďakovanie a progres od motta (Matej 26. 9.). */}
                    <motion.p className="hf-legend wl-rule" aria-hidden initial={false} animate={{ opacity: line >= 4 ? 1 : 0 }} transition={{ delay: 0.9, duration: 0.5 }} />

                    {/* PEČAŤ NAD MOTTOM — vrátila sa, keď stránka stratila logo (Matej 26. 9.:
                        *„na mobile je dostatok miesta na pečať nad motto aj na PC"*).
                        Veľkosť ide z výšky okna, pri tesnom okne ustúpi prvá. */}
                    <motion.div className="wl-seal" initial={false} animate={{ opacity: line >= 4 ? 1 : 0, scale: line >= 4 ? 1 : 0.9 }} transition={{ delay: 1.1, duration: 0.5 }}>
                      <img src="/images/peciat-dogypt-360.webp" alt="" aria-hidden />
                      <span className="wl-motto">{t('religion.book.trust')}</span>
                    </motion.div>

                    {/* JEDINÁ ÚLOHA PO PLATBE (Matej 16. 10. 2026, podnet Lucia 14. 10.):
                        dvere do appky sú LEN v maile (magic link) — povedať to tu, s adresou,
                        na ktorú šiel, a s menom tlačidla presne ako v maile (`send-certificate`
                        `openMyProfile`). Slajdy „Čo ďalej? 1/5" na stene sú preto vypnuté. */}
                    {/* KONIEC HOSŤA = DVERE DO APPKY (Matej 17. 11. 2026: „vyhodilo ma na FAQ… navrhujem, že tam bude
                        tlačítko stiahnuť appku"). „Zapísať na stenu" viedlo na /wall, ktoré nový web presmeroval na
                        sekciu join. Prihlásenie = ten istý e-mail a kód, nie číslo psa (to príde mailom po schválení fotky). */}
                    {joined && free && !krst && (
                      <motion.p className="wl-mail" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.4 }}>
                        {/* Nákres 19. 11. 2026 (Matej: „stačí, že tam bude, čo sa bude diať“): poďakovanie za hodnosť
                            a veta o kontrole fotky preč, ostáva len ako sa dostať do appky — s adresou v tej istej vete. */}
                        <span>{t('heroglyph.flow.welcomeFree.howIn')}{email && <> <span className="wl-mail-addr">{email}</span></>}</span>
                      </motion.p>
                    )}
                    {joined && !free && !krst && (
                      <motion.p className="wl-mail" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.4 }}>
                        <b>{t('heroglyph.flow.welcomeNew.mail')}</b>
                        {email && <span className="wl-mail-addr">{email}</span>}
                        <span>{clean(t('heroglyph.flow.welcomeNew.mailBtn'))}</span>
                      </motion.p>
                    )}
                    {krst ? (
                      // KRST (12. 12. 2026): po stene s číslom ide „Čo si získal“, nie odkaz do appky.
                      <motion.button
                        type="button"
                        className="pk-b3 pk-b3--lapis wl-cta"
                        onClick={() => navigate('/heroglyph/ziskal')}
                        initial={false}
                        animate={{ opacity: joined ? 1 : 0, y: joined ? 0 : 8 }}
                        transition={{ delay: joined ? 0.3 : 0, duration: 0.4 }}
                        style={{ visibility: joined ? 'visible' : 'hidden' }}
                      >
                        {t('krst.next')}
                      </motion.button>
                    ) : free ? (
                      <motion.a
                        className="pk-b3 pk-b3--lapis wl-cta"
                        href={appTarget().href}
                        onClick={(e) => {
                          track('flow_end_app', { store: appTarget().store });
                          if (!appTarget().store) { e.preventDefault(); navigate(appTarget().href); }
                        }}
                        initial={false}
                        animate={{ opacity: joined ? 1 : 0, y: joined ? 0 : 8 }}
                        transition={{ delay: joined ? 0.3 : 0, duration: 0.4 }}
                        style={{ visibility: joined ? 'visible' : 'hidden' }}
                      >
                        {t(APP_IN_STORES ? 'heroglyph.flow.welcomeFree.ctaStore' : 'heroglyph.flow.welcomeFree.ctaApp')}
                      </motion.a>
                    ) : (
                    <motion.button
                      type="button"
                      className="pk-b3 pk-b3--lapis wl-cta"
                      onClick={() => (ctaReady ? toWall() : setWantWall(true))}
                      disabled={!joined || wantWall}
                      aria-busy={wantWall}
                      initial={false}
                      animate={{ opacity: joined ? 1 : 0, y: joined ? 0 : 8 }}
                      transition={{ delay: joined ? 0.3 : 0, duration: 0.4 }}
                      style={{ visibility: joined ? 'visible' : 'hidden' }}
                    >
                      {wantWall ? clean(t('heroglyph.flow.welcomeNew.ctaWait')) : t('heroglyph.flow.welcomeNew.cta')}
                    </motion.button>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {jobDog && jobDog.n != null && (
        <DogCertJob
          key={jobDog.id}
          dog={jobDog}
          sessionId={sessionId as string}
          email={email}
          owner={owner}
          fallbackSelections={sel}
          fallbackPatron={String(session?.patronSvg || '')}
          onGlyph={(url) => setGlyphs((g) => ({ ...g, [jobDog.id]: url }))}
          onGlyphV={(url) => setGlyphsV((g) => ({ ...g, [jobDog.id]: url }))}
          // Posun len vtedy, ak je tento pes ešte na rade — pipeline, ktorá dobehne
          // po 25 s limite, nesmie preskočiť ďalšieho psa.
          onDone={() => { const id = jobDog.id; setJob((j) => (dogs[j]?.id === id ? j + 1 : j)); }}
        />
      )}
    </div>
  );
}

/**
 * Skrytý rám a pipeline JEDNÉHO psa. Rámy dostanú údaje psa priamo (`data`,
 * `dogValues`), nie zo storu — store drží len prvého psa. `dogId` zúži zápis
 * v `send-certificate` na tohto psa (svorka má spoločné `stripe_session_id`).
 * translate="no" je NOSNÉ (auto-preklad by prepísal meno psa pred snímkou, #42 16. 7.).
 */
function DogCertJob({ dog, sessionId, email, owner, fallbackSelections, fallbackPatron, onGlyph, onGlyphV, onDone }: {
  dog: NewDog;
  sessionId: string;
  email: string;
  owner: string;
  fallbackSelections: Record<string, string>;
  fallbackPatron: string;
  onGlyph: (url: string) => void;
  onGlyphV: (url: string) => void;
  onDone: () => void;
}) {
  const certRef = useRef<HTMLDivElement>(null);
  const verticalRef = useRef<HTMLDivElement>(null);
  const horizontalRef = useRef<HTMLDivElement>(null);
  const shareRef = useRef<HTMLDivElement>(null);
  const [glyph, setGlyph] = useState('');
  const sel = dog.selections && Object.keys(dog.selections).length ? dog.selections : fallbackSelections;
  const patron = dog.patronSvg || fallbackPatron;
  const realId = /^[0-9a-f-]{36}$/i.test(dog.id) ? dog.id : undefined;
  usePostPaymentPipeline({
    email,
    dogName: dog.name,
    ownerName: owner,
    dogPhotoUrl: dog.photo,
    sessionId,
    packNumber: dog.n,
    certRef, verticalRef, horizontalRef, shareRef,
    dogId: realId,
    onHeroglyphReady: (url) => { setGlyph(url); onGlyph(url); },
    onHeroglyphVReady: onGlyphV,
    onDone: () => onDone(),
  });
  return (
    <div aria-hidden="true" translate="no" className="notranslate" style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none', opacity: 1 }}>
      <div ref={certRef}>
        <CertificateCard
          dogName={dog.name}
          ownerName={owner}
          photoUrl={dog.photo}
          heroglyphCode={buildHeroglyphCode({
            dogName: dog.name,
            ownerName: owner,
            patronSvg: patron,
            breed: sel.breed,
            patronCategory: sel.patronCategory,
            country: sel.country || sel.ownerCountry,
            selections: sel,
          })}
          certNumber={dog.n != null ? `#${dog.n}` : ''}
          issuedDate={new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
        />
      </div>
      <div ref={verticalRef} style={{ width: 800, height: 1131, background: 'transparent', color: '#000' }}>
        <VerticalHeroglyphFrame data={{ selections: sel, ownerName: owner, patronSvg: patron }} />
      </div>
      <div ref={horizontalRef} style={{ width: 1200, height: 321, background: 'transparent', color: '#000' }}>
        <HeroglyphFrame showOwner dogValues={{ ...sel, patronSvg: patron }} />
      </div>
      <div ref={shareRef}>
        {glyph && dog.n != null && (
          <ShareCard packNumber={dog.n} dogName={dog.name} photoUrl={dog.photo} heroglyphUrl={glyph} />
        )}
      </div>
    </div>
  );
}

/** ŠAT PAPYRUS 3D (15. 11. 2026). Visí na `html[data-flow-p3d]` — ten FlowRedress zapína len na obrazovkách vstupu,
 *  takže pravidlá nemajú ako zasiahnuť nič mimo neho. Premenné `--p3d-*` dodáva flowP3dSkin (web) alebo `html.papyrus3d` (appka).
 *  Telo vrstvy flowP3dSkin vynucuje písmo UI na každý span cez `!important`, preto menné a nadpisové prvky ho tu berú späť. */
const W = 'html[data-flow-p3d] .hf-pale .wl-page';
const MUSEUM = "'LT Museum', 'Cinzel', serif"; /* písmo: nadpis */
const DOG_NAME = "'Cinzel Decorative', 'Cinzel', serif"; /* písmo: meno */
const WELCOME_P3D_CSS = `
/* Poradie leží na celej obrazovke (15. 11. 2026: heroflow nie je v blokoch) — bez karty, výška počíta aj horný vzduch javiska (40 px). */
${W} .wl-stack.hf-block, ${W} .wl-stack { background: none !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; padding: 0 !important; min-height: min(calc(100dvh - 72px), 900px); }
@media (min-width: 768px) { ${W} .wl-stack { min-height: min(calc(100dvh - 64px), 900px); } }
${W} .wl-stack .hf-plate { padding: 0 !important; }

/* Riadky psov: obrys, papyrus, fotka v jamke. Meno psa je identita (Decorative), číslo UI. */
${W} .wl-row { border: 2.5px solid var(--p3d-ink); border-radius: ${PACK_R.card}px; background: var(--p3d-paper-hi); box-shadow: none; }
${W} .wl-row.is-new { border-color: var(--p3d-gold); background: #FFFBF1; }
${W} .wl-ph { border: 2px solid var(--p3d-ink); background: color-mix(in srgb, var(--p3d-gold) 26%, var(--p3d-paper)); box-shadow: none; }
${W} .wl-row.is-new .wl-ph { box-shadow: none; }
${W} .wl-name { font-family: ${DOG_NAME} !important; font-weight: 700; color: var(--p3d-ink); }
${W} .wl-num { font-family: 'Space Grotesk', sans-serif !important; font-weight: 700; color: var(--p3d-ink); }
${W} .wl-row.is-new .wl-num { color: var(--p3d-gold-ink); }

/* Vety, poďakovanie, motto */
${W} .wl-line { font-weight: 500; color: var(--p3d-ink); }
${W} .wl-thanks, ${W} .wl-motto { font-family: ${MUSEUM} !important; font-weight: 900; text-transform: none; }
${W} .wl-thanks { color: var(--p3d-ink); }
${W} .wl-motto { color: var(--p3d-gold-ink); letter-spacing: .06em; text-transform: uppercase; }
${W} .wl-mail, ${W} .wl-mail span { color: var(--p3d-ink); }
${W} .wl-goal-t { font-weight: 600; color: var(--p3d-ink); }
${W} .wl-rule { opacity: 1; }

/* Progres k 1M: hrubá pilulka s obrysom, zlatá výplň (ako .fp-track) */
${W} .wl-bar { box-sizing: border-box; height: 16px; border: 2.5px solid var(--p3d-ink); background: var(--p3d-paper-hi); box-shadow: var(--p3d-inset), 0 3px 0 var(--p3d-gold-solid); }
${W} .wl-bar > span { background: linear-gradient(180deg, #FFE27A 0%, #F5C73D 50%, #E69E1A 100%); border-right: 2.5px solid var(--p3d-ink); box-sizing: border-box; }

/* Hektorov príchod = celá obrazovka, bez karty */
${W} .wl-hero { background: none; color: var(--p3d-ink); border: 0; border-radius: 0; box-shadow: none; }
${W} .wl-hero-h { font-family: ${MUSEUM} !important; font-weight: 900; color: var(--p3d-ink); text-transform: none; letter-spacing: .01em; }
${W} .wl-hero-h .hf-letter { font-family: ${MUSEUM} !important; font-weight: 900; color: var(--p3d-ink) !important; }
${W} .wl-hero-h .hf-letter.text-amber-300 { color: var(--p3d-gold-ink) !important; }

/* STAVY BEZ PSA: načítavanie, chyba, prázdna adresa */
${W} .wl-state-wrap { margin: auto 0; }
.wl-state {
  width: 100%; display: flex; flex-direction: column; align-items: center; gap: ${PACK_SPACE.lg}px; text-align: center;
  padding: ${PACK_SPACE.xl}px ${PACK_SPACE.lg}px;
}
${W} .wl-state-h { margin: 0; font-family: ${MUSEUM} !important; font-weight: 900; font-size: 24px; line-height: 1.2; color: var(--p3d-ink); text-transform: none; letter-spacing: .01em; text-wrap: balance; }
${W} .wl-state-p { margin: 0; max-width: 360px; font-size: 16px; line-height: 1.4; font-weight: 500; color: var(--p3d-ink); }
.wl-state .wl-cta { max-width: 360px; }
.wl-state-dots { display: flex; gap: ${PACK_SPACE.sm}px; }
.wl-state-dots i { width: 10px; height: 10px; border-radius: 50%; background: var(--p3d-gold); border: 2px solid var(--p3d-ink); animation: wl-dot 1s ease-in-out infinite; }
.wl-state-dots i:nth-child(2) { animation-delay: .15s; } .wl-state-dots i:nth-child(3) { animation-delay: .3s; }
@keyframes wl-dot { 0%, 100% { transform: translateY(0); opacity: .5; } 50% { transform: translateY(-6px); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .wl-state-dots i { animation: none; } }
@media (max-height: 700px) { ${W} .wl-state .hf-medin .fm { width: 96px !important; height: 96px !important; } }
`;

/** ⚠️ Bez spätných apostrofov: CSS je v template literáli. */
const WELCOME_CSS = `
/* ── HEKTOR — veľká bublina ako príchod ODHALENIA ── */
.wl-hero {
  width: 100%; container-type: inline-size; cursor: pointer; border: none;
  display: flex; flex-direction: column; align-items: center; gap: 16px;
  padding: 32px 16px; border-radius: 16px; text-align: center;
  background: var(--brand-gradient); color: #FAF4EC;
}
.wl-hero-h { font-family: 'Cinzel', serif; font-weight: 700; line-height: 1.25; font-size: clamp(20px, min(7cqw, 4.4dvh), 32px); }
.wl-br { display: block; height: 0; }

/* ── PORADIE — doska na celú výšku, poradie berie zvyšok ── */
.wl-stack { width: 100%; margin-top: 0; display: flex; flex-direction: column; min-height: min(calc(100dvh - 32px), 900px); }
@media (min-width: 768px) { .wl-stack { min-height: min(calc(100dvh - 48px), 900px); } }
.wl-stack .hf-plate { gap: 16px; flex: 1; min-height: 0; }
.wl-rank {
  flex: none;
  display: flex; flex-direction: column; justify-content: flex-end; gap: 8px; padding: 0 4px 12px;
}
.wl-prev {
  overflow: hidden;
  display: flex; flex-direction: column; justify-content: flex-end; gap: 8px; padding-top: 8px;
  -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 56px);
          mask-image: linear-gradient(to bottom, transparent 0, #000 56px);
}
.wl-row { flex: none; }
.wl-foot { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: space-between; gap: 16px; }
.wl-foot-top { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 16px; }
.wl-rule { gap: 0; }
.wl-seal { display: flex; flex-direction: column; align-items: center; gap: 8px; }
.wl-seal img { width: clamp(72px, 18dvh, 160px); height: auto; aspect-ratio: 1; object-fit: contain; transform: rotate(-5deg); filter: drop-shadow(0 6px 12px rgba(60, 40, 10, 0.35)); }
.wl-motto { margin: 0; font-family: 'Cinzel', serif; font-weight: 700; font-size: 16px; letter-spacing: .14em; text-transform: uppercase; color: ${LAB.goldInk}; }
.wl-row {
  display: grid; grid-template-columns: 40px 1fr auto; align-items: center; gap: 12px;
  height: 56px; padding: 0 16px 0 8px; border-radius: ${PACK_R.pill}px;
  border: 1.5px solid rgba(120, 86, 26, 0.45); background: rgba(255, 250, 238, 0.55);
  font-family: 'Space Grotesk', sans-serif; color: ${LAB.ink};
  transition: filter .6s ease, opacity .6s ease;
}
.wl-row.is-prev.is-blur { filter: blur(1.6px); opacity: .5; }
.wl-ph { width: 40px; height: 40px; border-radius: 50%; overflow: hidden; background: rgba(120, 86, 26, 0.18); }
.wl-ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
.wl-name { font-size: 16px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wl-num { font-family: 'Cinzel', serif; font-weight: 700; font-size: 16px; letter-spacing: .04em; }
/* NOVÝ PES: zažiari, zapulzuje, zaradí sa — a ŽIARI ĎALEJ, kým sa neťukne na CTA
   (Matej 26. 9.: *„musí mať krajšiu a výraznejšiu animáciu… aj v kľudnom stave"*).
   Tri vrstvy: pulzujúca zlatá žiara (box-shadow) · lesk, ktorý prebehne blokom ·
   rám, ktorý dýcha medzi brandovou zlatou a svetlou. */
.wl-row.is-new {
  position: relative; overflow: hidden;
  height: 64px; grid-template-columns: 48px 1fr auto;
  background: #FFFBF1; border: 2px solid #C99A3F;
  animation: wl-pulse 1s ease-in-out infinite;
}
.wl-row.is-new::after {
  content: ''; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(105deg, transparent 38%, rgba(255, 244, 205, 0.95) 50%, transparent 62%);
  background-size: 260% 100%; background-position: 130% 0;
  animation: wl-sheen 2.6s ease-in-out infinite;
}
.wl-row.is-new > * { position: relative; z-index: 1; }
.wl-row.is-new .wl-ph { width: 48px; height: 48px; box-shadow: 0 0 0 2px #C99A3F; }
.wl-row.is-new .wl-name { font-family: 'Cinzel Decorative', 'Cinzel', serif; font-weight: 700; font-size: 20px; }
.wl-row.is-new .wl-num { font-size: 20px; color: ${LAB.goldInk}; }
.wl-row.is-new.is-joined { animation: wl-glow 2.2s ease-in-out infinite; }
/* Ústup pri pretečení (wl-tight-N na javisku, N rastie). */
.wl-tight-1 .wl-seal img, .wl-tight-2 .wl-seal img { width: clamp(48px, 8dvh, 72px); }
.wl-tight-2 .wl-row, .wl-tight-3 .wl-row { height: 44px; }
.wl-tight-2 .wl-row.is-new, .wl-tight-3 .wl-row.is-new { height: 48px; }
.wl-tight-2 .hf-plate, .wl-tight-3 .hf-plate { gap: 12px; }
.wl-tight-2 .wl-foot, .wl-tight-3 .wl-foot { gap: 8px; }
.wl-tight-3 .wl-seal img { display: none; }
/* 4+ psov: riadky ustúpia, aby sa svorka zmestila bez scrollu. */
.wl-row.is-new.is-many { height: 56px; grid-template-columns: 40px 1fr auto; }
.wl-row.is-new.is-many .wl-ph { width: 40px; height: 40px; }
.wl-row.is-new.is-many .wl-name, .wl-row.is-new.is-many .wl-num { font-size: 16px; }
@keyframes wl-pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(201, 154, 63, 0.35), 0 0 24px 6px rgba(255, 206, 100, 0.6); }
  50% { box-shadow: 0 0 0 10px rgba(201, 154, 63, 0), 0 0 56px 18px rgba(255, 206, 100, 0.95); }
}
@keyframes wl-glow {
  0%, 100% { border-color: #C99A3F; box-shadow: 0 0 0 0 rgba(201, 154, 63, 0.45), 0 0 20px 4px rgba(255, 206, 100, 0.55); }
  50% { border-color: #F2CF7A; box-shadow: 0 0 0 6px rgba(201, 154, 63, 0), 0 0 44px 14px rgba(255, 206, 100, 0.9); }
}
@keyframes wl-sheen { 0% { background-position: 130% 0; } 55%, 100% { background-position: -30% 0; } }
@media (prefers-reduced-motion: reduce) {
  .wl-row.is-new, .wl-row.is-new.is-joined { animation: none; box-shadow: 0 0 28px 6px rgba(255, 206, 100, 0.7); }
  .wl-row.is-new::after { animation: none; opacity: 0; }
}

/* ── VETY — groteskom (Matej 26. 9.) ── */
.wl-lines { width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 60px; }
.wl-line { margin: 0; font-family: 'Space Grotesk', sans-serif; font-weight: 500; font-size: 16px; line-height: 1.35; color: ${LAB.inkBody}; text-align: center; }
.wl-line.is-done { color: #3D7A4E; font-weight: 600; font-size: 20px; }
.wl-thanks { margin: 0; font-family: 'Cinzel', serif; font-weight: 700; font-size: 20px; line-height: 1.3; letter-spacing: .04em; color: ${LAB.ink}; text-align: center; text-wrap: balance; }
.wl-mail { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 4px; font-family: 'Space Grotesk', sans-serif; font-size: 14px; line-height: 1.4; color: ${LAB.inkBody}; text-align: center; }
.wl-mail b { font-weight: 600; font-size: 16px; color: ${LAB.ink}; }
.wl-mail-addr { font-weight: 600; overflow-wrap: anywhere; }
.wl-goal { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 8px; }
.wl-bar { width: 100%; height: 12px; border-radius: ${PACK_R.pill}px; background: rgba(22, 48, 122, 0.16); overflow: hidden; }
.wl-bar > span { display: block; height: 100%; border-radius: inherit; background: ${LAPIS.grad}; }
.wl-goal-t { font-family: 'Space Grotesk', sans-serif; font-size: 12px; letter-spacing: .08em; color: ${LAB.inkBody}; }
.wl-cta { width: 100%; height: 52px; font-weight: 900; }
/* Na celú obrazovku (\`FLOW_FULL\`) stráži javisko miesto pre pripnuté CTA (104 px) — Vitaj ho nepripína, CTA je v toku,
   a \`.wl-stack\` si výšku počíta sám. Bez tohto pretiekol o presne tých 104 px a ústup zhodil celé poradie. */
html[data-flow-full] .hf-pale .hf-stage.wl-page { padding-bottom: ${PAGE_AIR.min}px; }
@media (min-width: 768px) { html[data-flow-full] .hf-pale .hf-stage.wl-page { padding-bottom: ${PAGE_AIR.md}px; } }
@media (max-width: 600px) {
  .wl-row { height: 48px; } .wl-row.is-new { height: 56px; } .wl-row.is-new.is-many { height: 48px; }
  .wl-name { font-size: 14px; } .wl-row.is-new .wl-name, .wl-row.is-new .wl-num { font-size: 16px; }
  .wl-line { font-size: 14px; } .wl-line.is-done, .wl-thanks { font-size: 16px; }
}
@media (max-height: 700px) {
  .wl-rank { gap: 6px; } .wl-row { height: 44px; } .wl-row.is-new { height: 52px; }
  .wl-stack .hf-plate { gap: 12px; }
  .wl-foot { gap: 8px; } .wl-lines { min-height: 48px; }
}
${WELCOME_P3D_CSS}
`;
