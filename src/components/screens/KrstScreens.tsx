// KRST — dve nové obrazovky (Matej 12. 12. 2026), zvyšok krstu sú existujúce kroky heroflowu (`lib/krst.ts`).
//   · ÚVOD `/heroglyph/krst`: Hektor krstiteľ + čo sa ide diať. Otázniky otvárajú SCHVÁLENÉ popupy
//     (Matej: *„kto je hektor už máme popup… ani prečo heroglyf, to predsa už máme vytvorené a schválené“*).
//   · ČO SI ZÍSKAL `/heroglyph/ziskal`: po stene s číslom — večná stena, psie univerzum, staviame spolu + hodnosti.
//     Nahrádza Dobrovoľné vstupné. 🔴 V appke sa NEKUPUJE (Apple 3.1.1): hodnosti len ako informácia, bez výzvy.
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { PageTopBar } from '@/components/PageTopBar';
import { useT } from '@/i18n/LanguageContext';
import { useDogyptStore, MAIN_DOG_ID } from '@/store/dogyptStore';
import { FLOW_PALE_CSS, FLOW_CARVE_CSS } from './flowPaleSkin';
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
.kr-glyph { position: relative; align-self: center; margin: 8px auto 0; }
.kr-glyph img { display: block; width: min(78vw, 360px); height: auto; }
.kr-glyph .fq-mark { position: absolute; top: -6px; right: -10px; }
.kr-note { margin: 8px 0 0; text-align: center; font-family: 'Space Grotesk', sans-serif; font-size: 12px; line-height: 1.4; color: rgba(43,32,19,.7); }
.kr-list { display: flex; flex-direction: column; gap: 8px; width: 100%; }
.kr-li { display: grid; grid-template-columns: 28px 1fr; gap: 8px; align-items: start; padding: 12px; border-radius: 12px; background: rgba(255,250,236,.7); border: 1px solid rgba(201,154,63,.45); }
.kr-li i { font-style: normal; font-size: 20px; line-height: 1.2; }
.kr-li p { margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: 14px; line-height: 1.45; color: #2B2013; }
html .hf-pale .kr-li p b { font-family: 'LT Museum', 'Cinzel', serif !important; font-weight: 700 !important; }
.kr-ranks { display: flex; flex-wrap: wrap; gap: 4px; justify-content: center; margin: 8px 0 0; }
.kr-ranks span { padding: 4px 8px; border-radius: 999px; border: 1px solid rgba(201,154,63,.7); font-family: 'Space Grotesk', sans-serif; font-size: 12px; color: #2B2013; background: rgba(255,250,236,.6); }
.kr-skip { position: fixed; z-index: 40; left: 0; right: 0; bottom: calc(max(24px, env(safe-area-inset-bottom)) + 52px); display: block; margin: 0 auto; background: none; border: 0; padding: 8px; font-family: 'Space Grotesk', sans-serif; font-size: 14px; font-weight: 600; color: #16307A; cursor: pointer; }
.kr-err { margin: 8px 0 0; text-align: center; color: #B23A2E; font-size: 14px; }
`;

/** ÚVOD KRSTU — Hektor krstiteľ. */
export function KrstIntroScreen() {
  const navigate = useNavigate();
  const tx = useTx();
  const [who, setWho] = useState(false);
  const [egypt, setEgypt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { setKrst(true); track('krst_start'); }, []);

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
      <style>{FLOW_PALE_CSS}{FLOW_MEDAL_CSS}{FLOW_CARVE_CSS}{KRST_CSS}</style>
      <div className="hf-topbar flex-shrink-0"><PageTopBar /></div>
      <div className="hf-stage">
        <div className="w-full max-w-xl flex flex-col items-center">
          <motion.div className="hf-speak" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
            <FlowMedallion src={hekthorFace('name')} size={96} className="hf-medal"
              ask={{ id: 'krst-who', label: tx('whoAria', 'Who is Hekthor?'), onClick: () => setWho(true), expanded: who }} />
            <span className="say">
              <h2>{tx('intro.title', 'Welcome to DOGYPT, where the dog is god.')}</h2>
              <p>{tx('intro.body', 'Every dog is one of a kind, so every dog gets its own symbol: the HEROGLYPH. Each of its signs tells who your dog is.')}</p>
            </span>
          </motion.div>
          <motion.div className="hf-block hf-carved" initial={{ opacity: 0, top: 12 }} animate={{ opacity: 1, top: 0 }} transition={{ duration: 0.35, delay: 0.1 }}>
            <span className="hf-carved-rim" aria-hidden />
            <div className="hf-plate">
              <div className="kr-glyph">
                <img src="/images/hekthor-heroglyph.webp" alt={tx('glyphAlt', 'Hekthor’s heroglyph')} />
                <button type="button" className="fq-mark" aria-label={tx('egyptAria', 'Inspired by ancient Egypt')} aria-expanded={egypt} onClick={() => setEgypt(true)}><img src="/icons/sys/otaznik.webp" alt="" draggable={false} /></button>
              </div>
              <p className="kr-note">{tx('intro.note', 'This one is Hekthor’s. A few steps and your dog will have its own.')}</p>
              {err && <p className="kr-err">{err}</p>}
              <button type="button" className="hf-cta hf-dock" disabled={busy} onClick={start}>{tx('intro.cta', 'Start the christening')}</button>
            </div>
          </motion.div>
        </div>
      </div>
      <WhoIsHekthorModal open={who} onClose={() => setWho(false)} />
      <EgyptModal open={egypt} onClose={() => setEgypt(false)} />
    </div>
  );
}

/** ČO SI ZÍSKAL — po stene s číslom, pred pravidlami appky. */
export function KrstGainScreen() {
  const navigate = useNavigate();
  const tx = useTx();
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
  const ranks = [tx('rank.1', 'Believer · free'), 'pack.seal.akolyta', 'pack.seal.knaz', 'pack.seal.vezir', 'pack.seal.farao'];
  const t = useT();

  return (
    <div className="hf-pale flex flex-col h-[100dvh] overflow-hidden">
      <style>{FLOW_PALE_CSS}{FLOW_MEDAL_CSS}{FLOW_CARVE_CSS}{KRST_CSS}</style>
      <div className="hf-topbar flex-shrink-0"><PageTopBar /></div>
      <div className="hf-stage">
        <div className="w-full max-w-xl flex flex-col items-center">
          <motion.div className="hf-speak" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
            <FlowMedallion src={hekthorFace('stay-done')} size={96} className="hf-medal" />
            <span className="say">
              <h2>{tx('gain.title', 'What you have just gained')}</h2>
            </span>
          </motion.div>
          <motion.div className="hf-block hf-carved" initial={{ opacity: 0, top: 12 }} animate={{ opacity: 1, top: 0 }} transition={{ duration: 0.35, delay: 0.1 }}>
            <span className="hf-carved-rim" aria-hidden />
            <div className="hf-plate">
              <div className="kr-list">
                <div className="kr-li"><i aria-hidden>♾️</i><p><b>{tx('gain.wallT', '{name} on the wall forever.', { name })}</b> {tx('gain.wall', 'Dogs from all over the world keep joining it, and the photo and message stay there for as long as the internet runs.')}</p></div>
                <div className="kr-li"><i aria-hidden>🗝️</i><p><b>{tx('gain.uniT', 'Entry to the dog universe.')}</b> {tx('gain.uni', 'Trips, health, SOS, AINUBIS and more in one place, with more coming, also from the community’s ideas.')}</p></div>
                <div className="kr-li"><i aria-hidden>🤝</i><p><b>{tx('gain.togetherT', 'We build it together.')}</b> {tx('gain.together', 'A voluntary membership helps us build the app and help dogs in need.')}</p></div>
              </div>
              <div className="kr-ranks">{ranks.map((r) => <span key={r}>{r.startsWith('pack.') ? t(r) : r}</span>)}</div>
              {/* 🔴 Apple 3.1.1: v appke sa nekupuje ani neodkazuje na platbu — appka ide len ďalej. */}
              {IS_APP ? (
                <button type="button" className="hf-cta hf-dock" onClick={() => enter()}>{tx('gain.enter', 'Enter DOGYPT')}</button>
              ) : (
                <>
                  <button type="button" className="hf-cta hf-dock" onClick={() => enter('/pack/profile/edit#misia')}>{tx('gain.join', 'Join the building')}</button>
                  <button type="button" className="kr-skip" onClick={() => enter()}>{tx('gain.later', 'Not now, enter DOGYPT')}</button>
                </>
              )}
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

