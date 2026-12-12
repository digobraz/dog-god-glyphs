// KRST — dve nové obrazovky (Matej 12. 12. 2026), zvyšok krstu sú existujúce kroky heroflowu (`lib/krst.ts`).
//   · ÚVOD `/heroglyph/krst`: Hektor krstiteľ + čo sa ide diať. Otázniky otvárajú SCHVÁLENÉ popupy
//     (Matej: *„kto je hektor už máme popup… ani prečo heroglyf, to predsa už máme vytvorené a schválené“*).
//   · ČO SI ZÍSKAL `/heroglyph/ziskal`: po stene s číslom — večná stena, psie univerzum, staviame spolu + hodnosti.
//     Nahrádza Dobrovoľné vstupné. 🔴 V appke sa NEKUPUJE (Apple 3.1.1): hodnosti len ako informácia, bez výzvy.
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useT } from '@/i18n/LanguageContext';
import { useDogyptStore, MAIN_DOG_ID } from '@/store/dogyptStore';
import { FLOW_PALE_CSS } from './flowPaleSkin';
import { B3_CSS } from '@/lib/papyrus3d';
import { FlowMedallion, FLOW_MEDAL_CSS } from './flowMedallion';
import { hekthorFace } from '@/lib/hekthorFaces';
import { WhoIsHekthorModal } from './NameScreen';
import { EgyptModal } from './OwnerScreen';
import { loadKrstDogs, setKrst } from '@/lib/krst';
import { IS_APP } from '@/lib/isApp';
import { track } from '@/lib/analytics';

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
export function KrstIntroScreen() {
  const navigate = useNavigate();
  const tx = useTx();
  const [who, setWho] = useState(false);
  const [egypt, setEgypt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const first = useDogyptStore((s) => s.ownerName.trim().split(/\s+/)[0] || '');
  useEffect(() => {
    setKrst(true); track('krst_start');
    // Meno pre pozdrav: zo Vstupu je v store; po zatvorení appky ho dotiahne načítanie psov.
    if (!useDogyptStore.getState().ownerName) void loadKrstDogs().catch(() => false);
  }, []);

  const start = async () => {
    if (busy) return;
    setBusy(true); setErr('');
    const ok = await loadKrstDogs().catch(() => false);
    setBusy(false);
    // Bez psa zo Vstupu (DEV náhľad, iný účet) ostáva Tvoja svorka prázdna a pes sa pridá tam.
    if (!ok && !import.meta.env.DEV) { setErr(tx('errLoad', 'We could not load your dogs. Try again.')); return; }
    if (!ok) useDogyptStore.getState().setDogName('HEKTHOR');
    navigate('/heroglyph/dogs');
  };

  return (
    <div className="hf-pale flex flex-col h-[100dvh] overflow-hidden">
      <style>{FLOW_PALE_CSS}{FLOW_MEDAL_CSS}{KRST_CSS}</style>
      <div className="hf-stage kr-stage kr-center">
        <motion.div className="kr-col" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <FlowMedallion src={hekthorFace('name')} size={MEDAL} className="hf-medal"
            ask={{ id: 'krst-who', label: tx('whoAria', 'Who is Hekthor?'), onClick: () => setWho(true), expanded: who }} />
          <h1 className="kr-h1">{first ? tx('intro.hi', 'Welcome, {name}!', { name: first }) : tx('intro.hiNoName', 'Welcome!')}</h1>
          <p className="kr-sub" dangerouslySetInnerHTML={{ __html: tx('intro.sub', 'I am Hekthor and I will christen your dogs. In DOGYPT the dog is god, and every dog is one of a kind, so it gets its own symbol: the <b>HEROGLYPH</b>.') }} />
          <div className="kr-glyph">
            <img className="kr-g" src="/images/hekthor-heroglyph.webp" alt={tx('glyphAlt', 'Hekthor’s heroglyph')} />
            <button type="button" className="fq-mark" aria-label={tx('egyptAria', 'Inspired by ancient Egypt')} aria-expanded={egypt} onClick={() => setEgypt(true)}><img src="/icons/sys/otaznik.webp" alt="" draggable={false} /></button>
          </div>
          <p className="kr-note">{tx('intro.note', 'Each sign tells who your dog is. This one is mine.')}</p>
          {err && <p className="kr-err">{err}</p>}
        </motion.div>
      </div>
      <button type="button" className="hf-cta hf-dock" disabled={busy} onClick={start}>{tx('intro.cta', 'Start the christening')}</button>
      <WhoIsHekthorModal open={who} onClose={() => setWho(false)} />
      <EgyptModal open={egypt} onClose={() => setEgypt(false)} />
    </div>
  );
}

/** ZHRNUTIE KRSTU — po stene s číslom, pred pravidlami appky (Matej 12. 12.: nadpis ZHRNUTIE, bez Hektora,
 *  tri bloky s ikonkami, pomoc projektu sa otvorí až na „chcem pomôcť“, CTA pokračovať do appky). */
export function KrstGainScreen() {
  const tx = useTx();
  const t = useT();
  const [help, setHelp] = useState(false);
  const dogName = useDogyptStore((s) => s.dogName) || 'HEKTHOR';
  const n = useDogyptStore((s) => s.guestNumbers[s.guestIds[MAIN_DOG_ID] ?? ''] ?? Object.values(s.guestNumbers)[0]);
  const name = n ? `${dogName} #${n}` : dogName;
  const enter = (next = '/pack') => {
    setKrst(false);
    useDogyptStore.getState().reset();
    track('krst_done', { support: next !== '/pack' });
    // Pravidlá svorky → povolenia → FEED (Matej 12. 12.: pravidlá až po krste). AppEntry ich rieši pre web aj appku.
    window.location.replace(`/login?app=1&joined=1&next=${encodeURIComponent(next)}`);
  };
  const ranks = [tx('rank.1', 'Believer · free'), t('pack.seal.akolyta'), t('pack.seal.knaz'), t('pack.seal.vezir'), t('pack.seal.farao')];

  return (
    <div className="hf-pale flex flex-col h-[100dvh] overflow-hidden">
      <style>{FLOW_PALE_CSS}{FLOW_MEDAL_CSS}{B3_CSS}{KRST_CSS}</style>
      <div className="hf-stage kr-stage" style={{ overflowY: 'auto' }}>
        <motion.div className="kr-col" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <h1 className="kr-h1">{tx('gain.title', 'Summary')}</h1>
          <div className="kr-list">
            <div className="kr-li">
              <img src="/icons/sys/krst-navzdy.webp" alt="" />
              <div><h3>{tx('gain.wallT', '{name} on the wall forever.', { name })}</h3><p>{tx('gain.wall', 'Dogs from all over the world keep joining it, and the photo and message stay there for as long as the internet runs.')}</p></div>
            </div>
            <div className="kr-li">
              <img src="/icons/sys/krst-kluc.webp" alt="" />
              <div><h3>{tx('gain.uniT', 'Entry to the dog universe.')}</h3><p>{tx('gain.uni', 'Trips, health, SOS, AINUBIS and more in one place, with more coming, also from the community’s ideas.')}</p></div>
            </div>
            <div className="kr-li">
              <img src="/icons/sys/krst-spolu.webp" alt="" />
              <div><h3>{tx('gain.togetherT', 'You are a Dogyptian. We build it together.')}</h3><p>{tx('gain.together', 'DOGYPT moves forward every day. With a small voluntary membership you help build the app and help dogs in need.')}</p></div>
              <div className="kr-help">
                {/* Matej 12. 12.: *„cta chcem pomôcť projektu daj do brandu po celej šírke a bude tam svietiť aktuálna hodnosť: veriaci“*. */}
                <div className="kr-rank"><img src="/web-app/odznaky/dogyptan-0.webp" alt="" /><span><small>{tx('gain.rankNow', 'Your rank')}</small><b>{t('pack.seal.veriaci')}</b></span></div>
                {!help ? (
                  <button type="button" className="pk-b3 pk-b3--gold kr-help-cta" onClick={() => { setHelp(true); track('krst_help_open'); }}>{tx('gain.help', 'I want to help the project')}</button>
                ) : (
                  <>
                    <div className="kr-ranks">{ranks.map((r) => <span key={r}>{r}</span>)}</div>
                    {/* 🔴 Apple 3.1.1: v appke sa nekupuje ani neodkazuje na platbu — hodnosti len ako informácia. */}
                    {!IS_APP && <button type="button" className="kr-link" onClick={() => enter('/pack/profile/edit#misia')}>{tx('gain.pick', 'Choose a rank')}</button>}
                  </>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </div>
      <button type="button" className="hf-cta hf-dock" onClick={() => enter()}>{tx('gain.enter', 'Continue to the app')}</button>
    </div>
  );
}
