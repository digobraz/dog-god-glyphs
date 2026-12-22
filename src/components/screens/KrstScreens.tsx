// KRST — dve nové obrazovky (Matej 12. 12. 2026), zvyšok krstu sú existujúce kroky heroflowu (`lib/krst.ts`).
//   · ÚVOD `/heroglyph/krst`: Hektor krstiteľ + čo sa ide diať. Otázniky otvárajú SCHVÁLENÉ popupy
//     (Matej: *„kto je hektor už máme popup… ani prečo heroglyf, to predsa už máme vytvorené a schválené“*).
//   · ČO SI ZÍSKAL `/heroglyph/ziskal`: po stene s číslom — večná stena, psie univerzum, staviame spolu + hodnosti.
//     Nahrádza Dobrovoľné vstupné. 🔴 V appke sa NEKUPUJE (Apple 3.1.1): hodnosti len ako informácia, bez výzvy.
import { SHEET_PALE, SHEET_CARVE } from '@/components/screens/flowPaleSkin';
import { SHEET_MEDAL } from '@/components/screens/flowMedallion';
import { SHEET_PANEL } from '@/components/screens/flowPanel';
import { Sheets } from '@/lib/styleOnce';
import { GATE_BEFORE_KRST } from '@/lib/packFlags';
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useT } from '@/i18n/LanguageContext';
import { useDogyptStore, MAIN_DOG_ID } from '@/store/dogyptStore';
import { B3_CSS } from '@/lib/papyrus3d';
import { FlowMedallion } from './flowMedallion';
import { hekthorFace } from '@/lib/hekthorFaces';
import { WhoIsHekthorModal } from './NameScreen';
import { EgyptModal } from './OwnerScreen';
import { loadKrstDogs, setKrst, readKrstDraft, resumeKrstDraft, startKrstServerDraft, finishKrstState, ensureKrstOwner } from '@/lib/krst';
import { HAS_STORE, IS_APP } from '@/lib/isApp';
import { CLENSTVO_HOTOVO, openClenstvo } from '@/lib/clenstvo';
import { prefetchKrstWall } from '@/lib/krstWall';
import { prefetchFlowStep } from '@/lib/flowPrefetch';
import { track } from '@/lib/analytics';
import { supabase } from '@/integrations/supabase/client';
import { appTarget } from '@/lib/appStores';
import dogyptHead2026 from '@/assets/dogypt-hlava-2026.webp';
import { PageTopBar } from '@/components/PageTopBar';
import { paidRank, type Rank } from '@/pages/appWeb/vstupne';
// QR len na PC s appkou v obchodoch ⇒ lazy, nech sa knižnica neťahá pri každom kroku krstu (test 13. 12. 2026).
const QRCodeSVG = lazy(() => import('qrcode.react').then((m) => ({ default: m.QRCodeSVG })));

/** Hodnosti nad sumárom (A, Matej 13. 12. 2026: *„chcem podporiť otvára bránu“* → bez pravidiel a povolení). Ten istý
 *  výber a tá istá platba ako Dobrovoľné vstupné (`FlowVstupneScreen` · edge `vstupne`); Stripe sa vráti na sumár. */
const RanksLayer = lazy(() => import('./FlowVstupneScreen').then((m) => ({
  default: (p: { cancelled: boolean; onDone: (qs: string) => void }) => (
    <><Sheets list={[SHEET_CARVE, SHEET_PANEL]} /><style>{m.VSTUPNE_CSS}</style><m.Ranks cancelled={p.cancelled} back="/heroglyph/ziskal" onDone={p.onDone} /></>
  ),
})));

function useTx() {
  const t = useT();
  return (k: string, f: string, v?: Record<string, string>) => {
    const out = t(`krst.${k}`, v);
    return out === `krst.${k}` ? f.replace(/\{(\w+)\}/g, (_, n) => v?.[n] ?? '') : out;
  };
}

const KRST_CSS = `
/* Úvod a Zhrnutie = rozloženie Vstupu (OnboardFlow .ob-top): hlavička v strede, čierny text bez bubliny. */
.kr-stage { justify-content: flex-start !important; }
html body .hf-stage.kr-stage:not(.kr-center) > * { margin-top: clamp(0px, (100dvh - 680px) * .25, 48px) !important; margin-bottom: auto !important; }
html body .hf-stage.kr-stage.kr-center > .kr-col { margin: auto !important; padding-bottom: 72px; }
.kr-col { width: 100%; max-width: 560px; display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; padding-bottom: 96px; }
html .hf-pale .kr-h1 { font-family: 'LT Museum', 'Cinzel', serif !important; font-weight: 700; font-size: 28px; line-height: 1.1; color: #2B2013; margin: 10px 0 0; }
.kr-sub { margin: 0; max-width: 440px; font-size: 16px; line-height: 1.45; color: rgba(43,32,19,.85); }
html .hf-pale .kr-sub b { font-weight: 800 !important; color: #1E150B; }
.kr-glyph { position: relative; align-self: center; margin: 16px auto 0; }
.kr-glyph img.kr-g { display: block; width: min(80vw, 380px); height: auto; filter: brightness(0); } /* čierny heroglyf (Matej 12. 12.) */
.kr-glyph .fq-mark { position: absolute; top: -14px; right: -14px; }
.kr-note { margin: 8px 0 0; font-size: 14px; line-height: 1.4; color: rgba(43,32,19,.75); }
.kr-list { display: flex; flex-direction: column; gap: 12px; width: 100%; margin-top: 8px; }
.kr-li { display: grid; grid-template-columns: 72px 1fr; gap: 12px; align-items: center; padding: 12px; border-radius: 12px; background: rgba(255,250,236,.75); border: 1px solid rgba(201,154,63,.5); text-align: left; }
.kr-li > img { width: 72px; height: 72px; object-fit: contain; }
html .hf-pale .kr-li h3 { margin: 0 0 4px; font-family: 'LT Museum', 'Cinzel', serif !important; font-weight: 700; font-size: 18px; line-height: 1.15; color: #2B2013; }
.kr-li p { margin: 0; font-size: 14px; line-height: 1.45; color: #2B2013; }
.kr-help { grid-column: 1 / -1; display: flex; flex-direction: column; align-items: center; gap: 8px; }
html .hf-pale .kr-help-cta { width: 100%; min-height: 48px; font-size: 15px !important; letter-spacing: .1em !important; }
.kr-rank { display: flex; align-items: center; gap: 8px; }
.kr-rank img { width: 64px; height: 64px; object-fit: contain; filter: drop-shadow(0 0 8px rgba(255,200,90,.95)); animation: krGlow 2.4s ease-in-out infinite; }
.kr-rank span { display: flex; flex-direction: column; text-align: left; line-height: 1.15; }
.kr-rank small { font-size: 10px; font-weight: 500; letter-spacing: .26em; text-transform: uppercase; color: #A07423; }
html .hf-pale .kr-rank b { font-family: 'LT Museum', 'Cinzel', serif !important; font-weight: 700 !important; font-size: 22px; color: #2B2013; }
@keyframes krGlow { 0%, 100% { filter: drop-shadow(0 0 4px rgba(255,200,90,.6)); } 50% { filter: drop-shadow(0 0 12px rgba(255,200,90,1)); } }
@media (prefers-reduced-motion: reduce) { .kr-rank img { animation: none; } }
.kr-ranks { display: flex; flex-wrap: wrap; gap: 4px; justify-content: center; }
.kr-ranks span { padding: 4px 8px; border-radius: 999px; border: 1px solid rgba(201,154,63,.7); font-size: 12px; color: #2B2013; background: rgba(255,250,236,.6); }
.kr-link { font-size: 14px; font-weight: 700; color: #16307A; text-decoration: underline; background: none; border: 0; cursor: pointer; }
.kr-err { margin: 8px 0 0; color: #B23A2E; font-size: 14px; }
@media (max-height: 760px) { html .hf-pale .kr-h1 { font-size: 24px; } .kr-sub { font-size: 15px; } .kr-li { grid-template-columns: 56px 1fr; } .kr-li > img { width: 56px; height: 56px; } }
`;

const MEDAL = typeof window !== 'undefined' && window.innerHeight < 760 ? 104 : 136;

/** ÚVOD KRSTU — Hektor krstiteľ (Matej 12. 12.: *„Vitaj meno, ja som Hektor a vykonám krst tvojich psov… text pod fotkou,
 *  v strede heroglyf, čierny bez bublinky, tak ako bol AINUBIS v onboardingu“*). */
// Dvere pred krstom (GATE_BEFORE_KRST) — lenivo, aby AppEntry neťahal do balíka krstu (delenie balíkov, viď Pack.tsx 13. 12.).
const KrstDoors = lazy(() => import('@/components/app/AppEntry').then((m) => ({ default: m.KrstDoors })));
const DOORS_SEEN = 'dogypt_krst_doors';
const doorsSeen = () => { try { return sessionStorage.getItem(DOORS_SEEN) === '1'; } catch { return true; } };

export function KrstIntroScreen() {
  const [doors, setDoors] = useState(() => GATE_BEFORE_KRST && !doorsSeen());
  const navigate = useNavigate();
  const tx = useTx();
  const [who, setWho] = useState(false);
  const [egypt, setEgypt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const first = useDogyptStore((s) => s.ownerName.trim().split(/\s+/)[0] || '');
  const [draft, setDraft] = useState<Awaited<ReturnType<typeof readKrstDraft>>>(null);
  // Dotaz na psov zo Vstupu beží už pri otvorení úvodu — „Začať krst“ naň nečaká sieť (15. 12. 2026).
  const dogsLoad = useRef<Promise<boolean> | null>(null);
  useEffect(() => {
    setKrst(true); track('krst_start');
    // Na pozadí: kód a ksicht prvého kroku + stena psov s fotkami pre záverečný kotúč.
    prefetchFlowStep('/heroglyph/dogs');
    prefetchKrstWall();
    void ensureKrstOwner().then(() => {
      dogsLoad.current = loadKrstDogs().catch(() => false);   // POISTKA: cudzí stav z tej istej karty (iný účet) sa zahodí PRED čímkoľvek ďalším
      startKrstServerDraft();
      // Rozpísaný krst z iného okna/zariadenia (Matej 13. 12.) — CTA potom pokračuje, nezačína od svorky.
      // Číta sa VŽDY: po reloade má store meno psa zo sessionStorage a „Pokračovať“ inak zmizlo (test 13. 12.).
      void readKrstDraft().then(setDraft);
      // Meno pre pozdrav: zo Vstupu je v store; po zatvorení appky ho dotiahne načítanie psov.
    });
  }, []);

  const start = async () => {
    if (busy) return;
    setBusy(true); setErr('');
    const at = draft ? resumeKrstDraft(draft) : null;
    if (at) { track('krst_resume', { path: at }); navigate(at); return; }
    let ok = await (dogsLoad.current ?? loadKrstDogs().catch(() => false));
    if (!ok) ok = await loadKrstDogs().catch(() => false);   // opakovanie po chybe sa pýta znova
    setBusy(false);
    // Bez psa zo Vstupu (DEV náhľad, iný účet) ostáva Tvoja svorka prázdna a pes sa pridá tam.
    if (!ok && !import.meta.env.DEV) { setErr(tx('errLoad', 'We could not load your dogs. Try again.')); return; }
    if (!ok) useDogyptStore.getState().setDogName('HEKTHOR');
    navigate('/heroglyph/dogs');
  };

  if (doors) return (
    <Suspense fallback={null}>
      <KrstDoors onDone={() => { try { sessionStorage.setItem(DOORS_SEEN, '1'); } catch { /* súkromný režim */ } setDoors(false); }} />
    </Suspense>
  );

  return (
    <div className="hf-pale flex flex-col h-[100dvh] overflow-hidden">
      <Sheets list={[SHEET_PALE, SHEET_MEDAL]} /><style>{KRST_CSS}</style>
      <div className="hf-stage kr-stage kr-center">
        <motion.div className="kr-col" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <FlowMedallion src={hekthorFace('name')} size={MEDAL} className="hf-medal"
            ask={{ id: 'krst-who', label: tx('whoAria', 'Who is Hekthor?'), onClick: () => setWho(true), expanded: who }} />
          <h1 className="kr-h1">{first ? tx('intro.hi', 'Welcome, {name}!', { name: first }) : tx('intro.hiNoName', 'Welcome!')}</h1>
          <p className="kr-sub" dangerouslySetInnerHTML={{ __html: tx('intro.sub', 'I am Hekthor and I will baptize your dogs. In DOGYPT the dog is god, and every dog is one of a kind, so it gets its own symbol: the <b>HEROGLYPH</b>.') }} />
          <div className="kr-glyph">
            <img className="kr-g" src="/images/hekthor-heroglyph.webp" alt={tx('glyphAlt', 'Hekthor’s heroglyph')} />
            <button type="button" className="fq-mark" aria-label={tx('egyptAria', 'Inspired by ancient Egypt')} aria-expanded={egypt} onClick={() => setEgypt(true)}><img src="/icons/sys/otaznik.webp" alt="" draggable={false} /></button>
          </div>
          <p className="kr-note">{tx('intro.note', 'Each sign tells who your dog is. This one is mine.')}</p>
          {err && <p className="kr-err">{err}</p>}
        </motion.div>
      </div>
      <button type="button" className="hf-cta hf-dock" disabled={busy} onClick={start}>{draft ? tx('intro.ctaResume', 'Continue the baptism') : tx('intro.cta', 'Start the baptism')}</button>
      <WhoIsHekthorModal open={who} onClose={() => setWho(false)} />
      <EgyptModal open={egypt} onClose={() => setEgypt(false)} />
    </div>
  );
}

/** KRSTNÝ LIST — po stene s číslom, pred pravidlami appky. Matej 12. 12. večer: *„návrh krstný list je ok aj položky“* —
 *  checklist s rozbaľovaním (zatvorený riadok = fajka + jedna veta), členské zaznie ticho ako ZAŠKRTNUTÁ hodnosť Veriaci
 *  (nie prázdne políčko = tlak), jediný nezaškrtnutý riadok = posledný krok: appka. 🔴 Apple 3.1.1: v appke bez odkazu na platbu. */
/** Telefón (aj iPad, ktorý sa hlási ako Mac) — rovnaké pravidlo ako `/get` vo workeri. PC dostane QR namiesto obchodu. */
const DEV_Q = import.meta.env.DEV && typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
// DEV náhľad (storyboard): `?phone=1|0` = telefón/PC, `?store=1` = appka už v obchodoch. Produkčný build ich ignoruje.
const PHONE = DEV_Q?.get('phone') ? DEV_Q.get('phone') === '1'
  : typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
const S_FROM = [0, 4, 9, 14, 19, 24, 30, 40]; // ten istý rebrík ako rankBadge.tsx / OnboardFlow
const servantTier = (y: number) => S_FROM.reduce((t, f, i) => (y >= f ? i : t), 0);

/** Riadok sumára: ikonka vľavo, veta, rozbalenie; hotové nesie zelenú pilulku HOTOVO cez horný pravý roh
 *  (Matej 12. 12.: *„namiesto checklistu dajme ikonky na ľavo a cez horný pravý bok dajme pils HOTOVO zeleným“*). */
function ListRow({ id, i, open, onToggle, done, icon, title, doneLabel, children }: { id: string; i: number; open: boolean; onToggle: (id: string) => void; done: boolean; icon: ReactNode; title: ReactNode; doneLabel: string; children: ReactNode }) {
  // Otvorený riadok sa vysunie nad dok CTA (Matej 13. 12.: *„teraz sa otvorí dolu pod cta a človek musí scrolovať“*).
  // Okraje drží `scroll-margin` v CSS; vysoký riadok sa zarovná hore, nízky len do viditeľnej časti.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }));
  }, [open]);
  return (
    <div ref={ref} className={`kl-row${open ? ' is-open' : ''}${done ? '' : ' is-todo'}`}>
      <button type="button" className="kl-head" aria-expanded={open} onClick={() => onToggle(id)}>
        <span className="kl-ico">{icon}</span>
        <span className="kl-t">{title}</span>
        {/* Namiesto pilulky HOTOVO a šípky: deliaca čiara + fajka (Matej 13. 12., nákres). Fajka naskakuje postupne
            zhora; nedokončený krok má tú istú fajku vyblednutú (vzor P3D „nevyplnená téma“). */}
        <span className="kl-done" {...(done ? { role: 'img', 'aria-label': doneLabel } : { 'aria-hidden': true })}>
          <img className={done ? 'is-on' : 'is-off'} src="/icons/sys/fajka.webp" alt="" style={{ ['--i' as string]: i } as CSSProperties} />
        </span>
      </button>
      {open && <div className="kl-body">{children}</div>}
    </div>
  );
}

const KL_CSS = `
/* 13. 12. 2026 (Matej: *„bloky výraznejšie… v našom brande novom toto sa nepodobá… aby to sedelo s ostatnými obrazovkami"*):
   riadok = doska Vstupu v šate P3D (tmavý lem 2.5 px, papyrus, zlatý spodok — ako .hf-pick / roleta v OnboardFlow). */
.kl-list { display: flex; flex-direction: column; gap: 16px; width: 100%; margin-top: 16px; text-align: left; }
.kl-row { position: relative; border-radius: 16px; background: linear-gradient(180deg, #FFFDF7, #F6EAD0); border: 2.5px solid #2B2116;
  box-shadow: inset 0 2px 0 rgba(255,255,255,.55), 0 4px 0 #B3822D; }
.kl-row.is-todo { border-color: #16307A; box-shadow: inset 0 0 0 1px rgba(22,48,122,.35), 0 4px 0 #0A1A4A; }
@keyframes klPop { from { opacity: 0; transform: scale(.3); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .kl-done img.is-on { animation: none; } }
.kl-qr { display: flex; align-items: center; gap: 12px; }
.kl-qr p { margin: 0; font-weight: 600; }
.hf-dock.kl-dock-up { --dock-up: 32px; } /* P3D dok pozná premennú --dock-up (vzor .vs-dock.has-later) */
.kl-webcta { position: fixed; z-index: 40; left: 0; right: 0; bottom: max(8px, env(safe-area-inset-bottom)); margin: 0 auto; width: max-content; padding: 4px 8px; background: none; border: 0; cursor: pointer;
  font: 600 14px 'Fira Sans', sans-serif; color: #16307A; text-decoration: underline; }
.kl-ranks { position: fixed; inset: 0; z-index: 60; display: flex; flex-direction: column; overflow-y: auto; }
.kl-done { width: 48px; flex: none; align-self: stretch; display: flex; align-items: center; justify-content: flex-end; border-left: 2px solid #2B2116; }
.kl-done img { flex: none; width: 34px; height: 34px; object-fit: contain; }
.kl-done img.is-on { animation: klPop .45s cubic-bezier(.3,1.6,.5,1) both; animation-delay: calc(.35s + var(--i, 0) * .22s); }
.kl-done img.is-off { opacity: .3; filter: grayscale(1); }
/* Ikonky +15 % (56 → 64) a vyrovnané na Sieň psov, ktorá kresbou vypĺňa celý štvorec (Matej 13. 12.). */
.kl-head { display: grid; grid-template-columns: 64px minmax(0, 1fr) 48px; gap: 14px; align-items: center; width: 100%; padding: 8px 14px; background: none; border: 0; cursor: pointer; text-align: left; color: #2B2013; }
.kl-ico { width: 64px; height: 64px; display: grid; place-items: center; }
.kl-ico img { width: 64px; height: 64px; object-fit: contain; }
.kl-ico img.is-servant { scale: 1.45; }
.kl-ico img.is-rank { scale: 1.3; }
.kl-ico img.is-glyph { scale: 1.1; }
html .hf-pale .kl-row .kl-t, html[data-flow-p3d] .hf-pale .kl-row .kl-t { display: flex; align-items: center; gap: 8px; font-family: 'LT Museum', 'Cinzel', serif !important; font-weight: 700; font-size: 22px; line-height: 1.1; color: #2B2013; }
.kl-tag { flex: 0 1 auto; min-width: 0; max-width: 9em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 3px 9px; border-radius: 999px; font-family: 'Space Grotesk', sans-serif; font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #2B2013; background: #FFFDF7; border: 1.5px solid #B3822D; }
.kl-tag { display: inline-flex; gap: 4px; }
/* Úzky telefón (320–390 px, dlhšie EN/CS/DE): štítok sa nescvrkne na „LV“/„Z“ — ide celý na druhý riadok (test 13. 12. 2026). */
html .hf-pale .kl-row .kl-t, html[data-flow-p3d] .hf-pale .kl-row .kl-t { flex-wrap: wrap; row-gap: 4px; }
.kl-t .kl-tag { flex: none; max-width: 100%; }
.kl-tag .nm { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.kl-tag .more { flex: none; }
/* Dlhé meno alebo „+N“: menšie písmo a užšie rozostupy, „+N“ sa nikdy neoreže (Matej 13. 12.). */
.kl-tag.is-sm { font-size: 10px; letter-spacing: .03em; padding: 3px 7px; max-width: 11em; }
.kl-tag--lapis { color: #EFD79A; border-color: #0A1A4A; background: linear-gradient(180deg, #26619C, #0A1A4A); }
.kl-tag--green { color: #2E6B3F; border-color: #3D7A4E; background: transparent; } /* ZDARMA = zelený obrys, nie plná (Matej 13. 12.) */
/* Nadpis: logo medzi dvoma zlatými čiarami, ktoré do strán blednú. */
.kl-crest { display: flex; align-items: center; gap: 12px; width: 100%; max-width: 360px; margin: 0 auto; }
.kl-crest i { flex: 1; height: 2px; border-radius: 999px; background: linear-gradient(90deg, rgba(201,154,63,0), #C99A3F); }
.kl-crest i:last-child { background: linear-gradient(90deg, #C99A3F, rgba(201,154,63,0)); }
.kl-crest img { flex: none; width: 48px; height: auto; filter: brightness(0) sepia(1) saturate(3) hue-rotate(-15deg) brightness(.35); }
html .hf-pale .kr-h1.kl-h1 { margin-top: 4px; }
/* Logo nad nadpisom zaberá miesto, ktoré predtým dával horný vzduch — sumár ostáva bez scrollu. */
html body .hf-stage.kr-stage.kl-stage > * { margin-top: 0 !important; }
/* Sumár nemá hornú lištu → logo pod výrez fotoaparátu (Matej 14. 12. 2026: *„logo je moc hore a zasahuje cez foťák na iPhone“*). */
html body .hf-stage.kr-stage.kl-stage { padding-top: max(24px, calc(env(safe-area-inset-top, 0px) + 16px)) !important; }
.kl-acts { display: flex; flex-direction: column; gap: 8px; width: 100%; margin-top: 4px; }
.kl-acts2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
html .hf-pale .kl-act { width: 100%; min-height: 44px; padding: 8px 6px; font-size: 14px !important; letter-spacing: .02em !important; white-space: nowrap; }
html .hf-pale .kl-acts2 .kl-act { font-size: 13px !important; }
.kl-acts2 { width: 100%; margin-top: 4px; }
.kl-row { scroll-margin: 16px 0 112px; } /* 112 = dok CTA + vzduch */
.kl-body { padding: 0 16px 16px; display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.kl-body p { margin: 0; font-size: 14px; line-height: 1.45; color: rgba(43,32,19,.85); }
.kl-body p.kl-lead { font-size: 15px; font-weight: 700; color: #2B2013; }
.kl-dogs { display: flex; flex-wrap: wrap; gap: 4px; }
.kl-dogs span { padding: 4px 8px; border-radius: 999px; border: 1px solid rgba(201,154,63,.7); font-size: 12px; color: #2B2013; background: rgba(255,250,236,.6); }
.kl-ico .is-rank { filter: drop-shadow(0 0 6px rgba(255,200,90,.9)); }
@media (max-height: 700px) { .kl-list { gap: 14px; } .kl-head { padding: 2px 12px; } .kl-ico, .kl-ico img { width: 56px; height: 56px; } .kl-head { grid-template-columns: 56px minmax(0, 1fr) 48px; } }
`;

export function KrstGainScreen() {
  const tx = useTx();
  const t = useT();
  const [open, setOpen] = useState<string>(''); // všetko zatvorené = sumár bez scrollu (Matejovo okno)
  const [years, setYears] = useState<number | null>(null);
  // Podpora (A): vrstva hodností + návrat zo Stripe (`?vstupne=cs_…` zaplatené · `zrusene` zrušené).
  const [ranksOpen, setRanksOpen] = useState(false);
  const [paid, setPaid] = useState<Rank | null>(null);
  const [cancelled, setCancelled] = useState(false);
  useEffect(() => {
    const ret = new URLSearchParams(window.location.search).get('vstupne');
    if (!ret) return;
    window.history.replaceState(null, '', window.location.pathname); // reload nesmie znova spracovať návrat
    if (ret === 'zrusene') { setCancelled(true); setOpen('rank'); track('krst_support_cancel'); return; }
    if (/^cs_(test|live)_/.test(ret)) void paidRank(ret).catch(() => null).then((r) => { if (r) { setPaid(r); setOpen('rank'); track('krst_support_paid', { rank: r }); } });
  }, []);
  useEffect(() => {
    const f = (e: Event) => { setPaid((e as CustomEvent).detail as Rank); setOpen('rank'); };
    window.addEventListener(CLENSTVO_HOTOVO, f);
    return () => window.removeEventListener(CLENSTVO_HOTOVO, f);
  }, []);
  type DbDog = { id: string; dog_name: string; pack_number: number | null; photo_review?: string | null; selections: Record<string, string> | null; owner_name: string | null; patron_svg: string | null; created_at: string };
  const [dbDogs, setDbDogs] = useState<DbDog[]>([]);
  const st = useDogyptStore();
  const email = st.guestEmail || st.email;
  // E2E 13. 12. 2026: store je po uvítaní už prázdny (meno „HEKTHOR“, LVL 0) ⇒ psy aj roky sa čítajú z DB.
  const storeDogs = [{ id: MAIN_DOG_ID, name: st.dogName || 'HEKTHOR' }, ...st.extraDogs.map((d) => ({ id: d.id, name: d.name }))]
    .map((d) => ({ ...d, n: st.guestNumbers[st.guestIds[d.id] ?? ''] as number | undefined }));
  const dogs = dbDogs.length ? dbDogs.map((d) => ({ id: d.id, name: d.dog_name, n: d.pack_number ?? undefined })) : storeDogs;
  if (!dbDogs.length && dogs.length === 1 && !dogs[0].n) dogs[0].n = Object.values(st.guestNumbers)[0];
  useEffect(() => {
    void (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session?.user?.id;
      if (!uid) return;
      const [{ data: prof }, { data: rows }] = await Promise.all([
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- pack_profiles nie je v types.ts (ako packProfile.ts `db`)
        (supabase as any).from('pack_profiles').select('human').eq('user_id', uid).maybeSingle(),
        supabase.from('dogs').select('id, dog_name, pack_number, photo_review, selections, owner_name, patron_svg, created_at')
          .eq('user_id', uid).not('heroglyph_sealed_at', 'is', null).order('pack_number', { ascending: true }),
      ]);
      const yRaw = Number((prof as { human?: { yearsWithDogs?: number } } | null)?.human?.yearsWithDogs);
      if (Number.isFinite(yRaw)) setYears(yRaw);
      if (Array.isArray(rows) && rows.length) setDbDogs(rows as unknown as DbDog[]);
    })().catch(() => null);
    track('krst_list_view');
    finishKrstState(); // krst je hotový a sumár videl — koncept aj značka preč JEDNÝM zápisom (E2E 13. 12.)
  }, []);
  const toggle = (id: string) => { setOpen((o) => (o === id ? '' : id)); track('krst_list_open', { id }); };
  const store = appTarget().store || DEV_Q?.get('store') === '1';
  const enter = (next = '/pack') => {
    setKrst(false);
    useDogyptStore.getState().reset();
    track('krst_done', { support: next !== '/pack' });
    // Pravidlá svorky → povolenia → FEED (Matej 12. 12.: pravidlá až po krste). AppEntry ich rieši pre web aj appku.
    window.location.replace(`/login?app=1&joined=1&next=${encodeURIComponent(next)}`);
  };
  const names = dogs.map((d) => d.name).join(tx('list.and', ' and '));
  const nums = dogs.map((d) => d.n).filter((n): n is number => typeof n === 'number').sort((a, b) => a - b);
  // Náhľad na DEV (`?dev=1`, storyboard) nemá zapísaného psa, a teda ani číslo — ukáž vzorové, nech je pilulka vidno.
  // Len v náhľade: pri skutočnom krste na DEV by vymyslené #11 zakrylo psa bez čísla (test 13. 12. 2026).
  if (!nums.length && DEV_Q?.get('dev') === '1') nums.push(11);
  // Zamietnutá fotka uvoľní číslo ⇒ Sieň psov NIE JE hotová a človek musí vedieť, čo urobiť (test 13. 12. 2026).
  const photoRejected = dbDogs.some((d) => d.photo_review === 'rejected' && d.pack_number == null);
  const y = years ?? 0;
  const doneL = tx('list.done', 'Done');

  return (
    <div className="hf-pale flex flex-col h-[100dvh] overflow-hidden">
      <Sheets list={[SHEET_PALE, SHEET_MEDAL]} /><style>{B3_CSS}{KRST_CSS}{KL_CSS}</style>
      <div className="hf-stage kr-stage kl-stage" style={{ overflowY: 'auto' }}>
        <motion.div className="kr-col" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          {/* Nadpis s logom a zlatou čiarou (Matej 13. 12.: *„nejak lepšie urobiť ten nadpis… čiara… skúsme tam dať to logo“*).
              Logo 2026 tmavým atramentom na papyruse (brand §LOGO 2026), čiary = zlato = konštrukcia. */}
          <div className="kl-crest" aria-hidden><i /><img src={dogyptHead2026} alt="" /><i /></div>
          <h1 className="kr-h1 kl-h1">{tx('gain.title', 'Today’s summary')}</h1>
          <div className="kl-list">
            {/* Texty riadkov Matejovými slovami, skrátené (13. 12. 2026). */}
            <ListRow id="servant" i={0} open={open === 'servant'} onToggle={toggle} done doneLabel={doneL} icon={<img className="is-servant" src={`/icons/pack/rank/servant-${servantTier(y)}.webp`} alt="" />} title={<>{tx('list.servantH', 'Servant')}<span className="kl-tag kl-tag--lapis">LVL {y}</span></>}>
              <p>{tx('list.servantTxt', 'Caring for dogs earned you the Servant badge. You are a professional dog person, and the badge grows with every year!')}</p>
            </ListRow>
            <ListRow id="dogs" i={1} open={open === 'dogs'} onToggle={toggle} done doneLabel={doneL} icon={<img className="is-glyph" src="/icons/sys/krst-heroglyf.webp" alt="" />} title={<>{tx('list.dogsH', 'Heroglyph')}{dogs[0] && <span className={`kl-tag${dogs[0].name.length + (dogs.length > 1 ? 3 : 0) > 8 ? ' is-sm' : ''}`}><span className="nm">{dogs[0].name}</span>{dogs.length > 1 && <span className="more">+{dogs.length - 1}</span>}</span>}</>}>
              <p className="kl-lead">{dogs.length > 1 ? tx('list.dogsHasN', '{names} have heroglyphs!', { names }) : tx('list.dogsHas', '{names} has a heroglyph!', { names })}</p>
              <p>{tx('list.dogsTxt', 'It is a one-of-a-kind symbol, a bit like a QR code and a fingerprint at once. And a beautiful design you will soon be able to buy, for example as personalised merch.')}</p>
            </ListRow>
            <ListRow id="hall" i={2} open={open === 'hall'} onToggle={toggle} done={nums.length > 0 && !photoRejected} doneLabel={doneL} icon={<img src="/icons/sys/krst-navzdy.webp" alt="" />} title={<>{tx('list.hallH', 'Hall of Dogs')}{nums.length > 0 && <span className="kl-tag kl-tag--lapis">#{nums[0]}{nums.length > 1 ? ` +${nums.length - 1}` : ''}</span>}</>}>
              <p>{tx('list.hallTxt', 'Every dog in DOGYPT has an eternal place in the Hall of Dogs on our website, with your message too.')}</p>
              {photoRejected
                ? <p className="kl-lead">{tx('list.hallPhoto', 'The photo did not pass the check, so the number is waiting. Upload another photo in the app and your dog gets its number.')}</p>
                : <p>{tx('list.hallFind', 'You will find yours there by its number.')}</p>}
              <a className="kr-link" href="https://dogypt.com/hall" target="_blank" rel="noopener">www.dogypt.com/hall</a>
            </ListRow>
            <ListRow id="rank" i={3} open={open === 'rank'} onToggle={toggle} done doneLabel={doneL} icon={<img src="/icons/sys/krst-dogyptan.webp" alt="" />} title={<>{tx('list.rankH', 'Dogyptian')}{paid ? <span className="kl-tag kl-tag--lapis">{t(`pack.seal.${paid}`)}</span> : <span className="kl-tag kl-tag--green">{tx('list.free', 'Free')}</span>}</>}>
              <p>{tx('list.rankTxt', 'Every member can contribute voluntarily. The money goes to growing and running the project and to helping dogs in need. 100% transparent: members see all the accounts.')}</p>
              {/* 🔴 Apple 3.1.1: v appke sa neodkazuje na webovú platbu. Balík s nákupom (`HAS_STORE`) otvorí občianstvo z obchodu, starší nič. */}
              {paid && <p className="kl-lead">{tx('list.thanks', 'Thank you! You are now {rank}. Your support goes to growing DOGYPT and to dogs in need.', { rank: t(`pack.seal.${paid}`) })}</p>}
              {cancelled && !paid && <p>{tx('list.cancelled', 'The payment did not go through. You can try again or continue for free.')}</p>}
              {(!IS_APP || HAS_STORE) && !paid && <div className="kl-acts2">
                <button type="button" className="pk-b3 pk-b3--green kl-act" onClick={() => { track('krst_support', { pick: 'yes' }); setCancelled(false); if (HAS_STORE) openClenstvo('krst'); else setRanksOpen(true); }}>{tx('list.support', 'I want to support')}</button>
                <button type="button" className="pk-b3 pk-b3--paper kl-act" onClick={() => { track('krst_support', { pick: 'later' }); setOpen(''); }}>{tx('list.later', 'Maybe later')}</button>
              </div>}
            </ListRow>
            <ListRow id="app" i={4} open={open === 'app'} onToggle={toggle} done={IS_APP} doneLabel={doneL} icon={<img src="/icons/sys/krst-kluc.webp" alt="" />} title={tx('list.appH', 'App access')}>
              <p className="kl-lead">{IS_APP ? tx('list.appInT', 'You are in the app.') : tx('list.appT', 'Last step: get the app.')}</p>
              <p>{tx('list.appTxt', 'Log your offline adventures there and collect online points. You will find plenty of useful features, and more keep coming from the community’s ideas.')}</p>
              {!IS_APP && <p>{email
                ? tx('list.app', 'You sign in with {email}, we send you a code.', { email })
                : tx('list.appNo', 'You sign in with your e-mail, we send you a code.')}</p>}
              {/* PC (C, Matej 13. 12.): obchod by poslal PC na úvodnú stránku — QR kód na `/get` sa naskenuje telefónom. */}
              {!IS_APP && store && !PHONE && <div className="kl-qr"><Suspense fallback={<span style={{ display: 'block', width: 128, height: 128 }} />}><QRCodeSVG value="https://dogypt.com/get" size={128} bgColor="transparent" fgColor="#1E150B" level="M" /></Suspense><p>{tx('list.qr', 'Scan it with your phone and get the app.')}</p></div>}
            </ListRow>
          </div>
        </motion.div>
      </div>
      {/* KONIEC (B + C, Matej 13. 12.): appka → do appky · web v telefóne, appka v obchodoch → Stiahnuť appku + malé
          „Pokračovať na webe“ · PC → Pokračovať na webe (QR je v riadku Prístup do appky) · kým appka nie je v obchodoch → webová appka. */}
      {IS_APP || !store
        ? <button type="button" className="hf-cta hf-dock" onClick={() => enter()}>{tx('gain.enter', 'Continue to the app')}</button>
        : PHONE
          ? <>
              <button type="button" className="hf-cta hf-dock kl-dock-up" onClick={() => { track('krst_get_app'); setKrst(false); window.location.href = '/get'; }}>{tx('list.get', 'Get the app')}</button>
              <button type="button" className="kl-webcta" onClick={() => { track('krst_web_instead'); enter(); }}>{tx('list.web', 'Continue on the web')}</button>
            </>
          : <button type="button" className="hf-cta hf-dock" onClick={() => { track('krst_web_pc'); enter(); }}>{tx('list.web', 'Continue on the web')}</button>}
      {ranksOpen && !IS_APP && (
        <div className="kl-ranks hf-pale" role="dialog" aria-modal="true">
          <div className="hf-topbar flex-shrink-0"><PageTopBar brandBack onBack={() => setRanksOpen(false)} /></div>
          <div className="hf-stage"><div className="vs-col">
            <Suspense fallback={null}>
              <RanksLayer cancelled={cancelled} onDone={(qs) => {
                setRanksOpen(false);
                const r = new URLSearchParams(qs).get('rank') as Rank | null;
                if (r) setPaid(r); // hodnosť už platí (mesačne) — `vstupne` vráti 409 → „owned“
                track('krst_support_done', { qs });
              }} />
            </Suspense>
          </div></div>
        </div>
      )}
    </div>
  );
}
