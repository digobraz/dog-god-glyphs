// KRST — dve nové obrazovky (Matej 12. 12. 2026), zvyšok krstu sú existujúce kroky heroflowu (`lib/krst.ts`).
//   · ÚVOD `/heroglyph/krst`: Hektor krstiteľ + čo sa ide diať. Otázniky otvárajú SCHVÁLENÉ popupy
//     (Matej: *„kto je hektor už máme popup… ani prečo heroglyf, to predsa už máme vytvorené a schválené“*).
//   · ČO SI ZÍSKAL `/heroglyph/ziskal`: po stene s číslom — večná stena, psie univerzum, staviame spolu + hodnosti.
//     Nahrádza Dobrovoľné vstupné. 🔴 V appke sa NEKUPUJE (Apple 3.1.1): hodnosti len ako informácia, bez výzvy.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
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
import { loadKrstDogs, setKrst, readKrstDraft, resumeKrstDraft, clearKrstDraft, startKrstServerDraft } from '@/lib/krst';
import { IS_APP } from '@/lib/isApp';
import { track } from '@/lib/analytics';
import { supabase } from '@/integrations/supabase/client';
import { appTarget } from '@/lib/appStores';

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
  const [draft, setDraft] = useState<Awaited<ReturnType<typeof readKrstDraft>>>(null);
  useEffect(() => {
    setKrst(true); track('krst_start'); startKrstServerDraft();
    // Rozpísaný krst z iného okna/zariadenia (Matej 13. 12.) — CTA potom pokračuje, nezačína od svorky.
    if (!useDogyptStore.getState().dogName) void readKrstDraft().then(setDraft);
    // Meno pre pozdrav: zo Vstupu je v store; po zatvorení appky ho dotiahne načítanie psov.
    if (!useDogyptStore.getState().ownerName) void loadKrstDogs().catch(() => false);
  }, []);

  const start = async () => {
    if (busy) return;
    setBusy(true); setErr('');
    const at = draft ? resumeKrstDraft(draft) : null;
    if (at) { track('krst_resume', { path: at }); navigate(at); return; }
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
      <button type="button" className="hf-cta hf-dock" disabled={busy} onClick={start}>{draft ? tx('intro.ctaResume', 'Continue the christening') : tx('intro.cta', 'Start the christening')}</button>
      <WhoIsHekthorModal open={who} onClose={() => setWho(false)} />
      <EgyptModal open={egypt} onClose={() => setEgypt(false)} />
    </div>
  );
}

/** KRSTNÝ LIST — po stene s číslom, pred pravidlami appky. Matej 12. 12. večer: *„návrh krstný list je ok aj položky“* —
 *  checklist s rozbaľovaním (zatvorený riadok = fajka + jedna veta), členské zaznie ticho ako ZAŠKRTNUTÁ hodnosť Veriaci
 *  (nie prázdne políčko = tlak), jediný nezaškrtnutý riadok = posledný krok: appka. 🔴 Apple 3.1.1: v appke bez odkazu na platbu. */
const S_FROM = [0, 4, 9, 14, 19, 24, 30, 40]; // ten istý rebrík ako rankBadge.tsx / OnboardFlow
const servantTier = (y: number) => S_FROM.reduce((t, f, i) => (y >= f ? i : t), 0);

/** Riadok sumára: ikonka vľavo, veta, rozbalenie; hotové nesie zelenú pilulku HOTOVO cez horný pravý roh
 *  (Matej 12. 12.: *„namiesto checklistu dajme ikonky na ľavo a cez horný pravý bok dajme pils HOTOVO zeleným“*). */
function ListRow({ id, i, open, onToggle, done, icon, title, doneLabel, children }: { id: string; i: number; open: boolean; onToggle: (id: string) => void; done: boolean; icon: ReactNode; title: ReactNode; doneLabel: string; children: ReactNode }) {
  return (
    <div className={`kl-row${open ? ' is-open' : ''}${done ? '' : ' is-todo'}`}>
      {/* HOTOVO naskakuje postupne zhora (Matej 13. 12.: „daj to podľa teba“) — sumár sa „odškrtáva“ pred očami. */}
      {done && <span className="kl-pill" style={{ ['--i' as string]: i } as CSSProperties}>{doneLabel}</span>}
      <button type="button" className="kl-head" aria-expanded={open} onClick={() => onToggle(id)}>
        <span className="kl-ico">{icon}</span>
        <span className="kl-t">{title}</span>
        <svg className="kl-chev" viewBox="0 0 24 24" fill="none" stroke="#A07423" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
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
.kl-pill { position: absolute; top: -12px; right: 12px; padding: 4px 10px; border-radius: 999px; background: #3D7A4E; color: #F4EBD6; font-size: 10px; font-weight: 700; letter-spacing: .26em; line-height: 1.2; text-transform: uppercase; border: 2px solid #FFFDF7; box-shadow: 0 2px 0 rgba(30,60,38,.55);
  animation: klPop .45s cubic-bezier(.3,1.6,.5,1) both; animation-delay: calc(.35s + var(--i, 0) * .22s); }
@keyframes klPop { from { opacity: 0; transform: scale(.3); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .kl-pill { animation: none; } }
/* Ikonky +15 % (56 → 64) a vyrovnané na Sieň psov, ktorá kresbou vypĺňa celý štvorec (Matej 13. 12.). */
.kl-head { display: grid; grid-template-columns: 64px 1fr 16px; gap: 14px; align-items: center; width: 100%; padding: 8px 14px; background: none; border: 0; cursor: pointer; text-align: left; color: #2B2013; }
.kl-ico { width: 64px; height: 64px; display: grid; place-items: center; }
.kl-ico img { width: 64px; height: 64px; object-fit: contain; }
.kl-ico img.is-servant { scale: 1.45; }
.kl-ico img.is-rank { scale: 1.3; }
.kl-ico img.is-glyph { scale: 1.1; }
html .hf-pale .kl-row .kl-t, html[data-flow-p3d] .hf-pale .kl-row .kl-t { display: flex; align-items: center; gap: 8px; font-family: 'LT Museum', 'Cinzel', serif !important; font-weight: 700; font-size: 22px; line-height: 1.1; color: #2B2013; }
.kl-lvl { flex: none; padding: 3px 9px; border-radius: 999px; font-family: 'Space Grotesk', sans-serif; font-size: 12px; font-weight: 700; letter-spacing: .08em; color: #EFD79A; background: linear-gradient(180deg, #26619C, #0A1A4A); }
.kl-chev { width: 16px; height: 16px; transition: transform .2s; }
.kl-row.is-open .kl-chev { transform: rotate(180deg); }
.kl-body { padding: 0 14px 14px 92px; display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.kl-body p { margin: 0; font-size: 14px; line-height: 1.45; color: rgba(43,32,19,.85); }
.kl-body p.kl-lead { font-size: 15px; font-weight: 700; color: #2B2013; }
.kl-dogs { display: flex; flex-wrap: wrap; gap: 4px; }
.kl-dogs span { padding: 4px 8px; border-radius: 999px; border: 1px solid rgba(201,154,63,.7); font-size: 12px; color: #2B2013; background: rgba(255,250,236,.6); }
.kl-ico .is-rank { filter: drop-shadow(0 0 6px rgba(255,200,90,.9)); }
@media (max-width: 380px) { .kl-body { padding-left: 14px; } }
@media (max-height: 700px) { .kl-list { gap: 14px; } .kl-head { padding: 2px 12px; } .kl-ico, .kl-ico img { width: 56px; height: 56px; } .kl-head { grid-template-columns: 56px 1fr 16px; } }
`;

export function KrstGainScreen() {
  const tx = useTx();
  const t = useT();
  const [open, setOpen] = useState<string>(''); // všetko zatvorené = sumár bez scrollu (Matejovo okno)
  const [years, setYears] = useState<number | null>(null);
  type DbDog = { id: string; dog_name: string; pack_number: number | null; selections: Record<string, string> | null; owner_name: string | null; patron_svg: string | null; created_at: string };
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
        supabase.from('dogs').select('id, dog_name, pack_number, selections, owner_name, patron_svg, created_at')
          .eq('user_id', uid).not('heroglyph_sealed_at', 'is', null).order('pack_number', { ascending: true }),
      ]);
      const yRaw = Number((prof as { human?: { yearsWithDogs?: number } } | null)?.human?.yearsWithDogs);
      if (Number.isFinite(yRaw)) setYears(yRaw);
      if (Array.isArray(rows) && rows.length) setDbDogs(rows as unknown as DbDog[]);
    })().catch(() => null);
    track('krst_list_view');
    clearKrstDraft(); // krst je hotový — rozpísaný koncept na serveri už netreba
  }, []);
  const toggle = (id: string) => { setOpen((o) => (o === id ? '' : id)); track('krst_list_open', { id }); };
  const { store } = appTarget();
  const enter = (next = '/pack') => {
    setKrst(false);
    useDogyptStore.getState().reset();
    track('krst_done', { support: next !== '/pack' });
    // Pravidlá svorky → povolenia → FEED (Matej 12. 12.: pravidlá až po krste). AppEntry ich rieši pre web aj appku.
    window.location.replace(`/login?app=1&joined=1&next=${encodeURIComponent(next)}`);
  };
  const ranks = [tx('rank.1', 'Believer · free'), t('pack.seal.akolyta'), t('pack.seal.knaz'), t('pack.seal.vezir'), t('pack.seal.farao')];
  const y = years ?? 0;
  const doneL = tx('list.done', 'Done');

  return (
    <div className="hf-pale flex flex-col h-[100dvh] overflow-hidden">
      <style>{FLOW_PALE_CSS}{FLOW_MEDAL_CSS}{B3_CSS}{KRST_CSS}{KL_CSS}</style>
      <div className="hf-stage kr-stage" style={{ overflowY: 'auto' }}>
        <motion.div className="kr-col" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <h1 className="kr-h1">{tx('gain.title', 'Today’s summary')}</h1>
          <div className="kl-list">
            <ListRow id="servant" i={0} open={open === 'servant'} onToggle={toggle} done doneLabel={doneL} icon={<img className="is-servant" src={`/icons/pack/rank/servant-${servantTier(y)}.webp`} alt="" />} title={<>{tx('list.servantH', 'Servant')}<span className="kl-lvl">LVL {y}</span></>}>
              <p className="kl-lead">{tx('list.servantT', 'You are a professional dog person.')}</p>
              <p>{tx('list.servant', 'This badge cannot be bought. It grows with every year you spend with dogs.')}</p>
            </ListRow>
            <ListRow id="dogs" i={1} open={open === 'dogs'} onToggle={toggle} done doneLabel={doneL} icon={<img className="is-glyph" src="/icons/sys/krst-heroglyf.webp" alt="" />} title={tx('list.dogsH', 'Heroglyph')}>
              <p className="kl-lead">{dogs.length > 1 ? tx('list.dogsTn', 'You christened your dogs with HEROGLYPHS.') : tx('list.dogsT', 'You christened your dog with a HEROGLYPH.')}</p>
              <div className="kl-dogs">{dogs.map((d) => <span key={d.id}>{d.name}{d.n ? ` #${d.n}` : ''}</span>)}</div>
              <p>{tx('list.dogs', 'Each has its own heroglyph and a number that stays forever.')}</p>
            </ListRow>
            <ListRow id="hall" i={2} open={open === 'hall'} onToggle={toggle} done doneLabel={doneL} icon={<img src="/icons/sys/krst-navzdy.webp" alt="" />} title={tx('list.hallH', 'Hall of Dogs')}>
              <p className="kl-lead">{tx('list.hallT', 'You got a place in the Hall of Dogs and a number.')}</p>
              <p>{tx('gain.wall', 'Dogs from all over the world keep joining it, and the photo and message stay there for as long as the internet runs.')}</p>
              {!IS_APP && <a className="kr-link" href="/hall" target="_blank" rel="noopener">{tx('list.hallLink', 'See the Hall of Dogs')}</a>}
            </ListRow>
            <ListRow id="rank" i={3} open={open === 'rank'} onToggle={toggle} done doneLabel={doneL} icon={<img className="is-rank" src="/web-app/odznaky/dogyptan-0.webp" alt="" />} title={tx('list.rankH', 'Dogyptian')}>
              <p className="kl-lead">{tx('list.rankT', 'Dogyptian rank: Believer (free entry).')}</p>
              <p>{tx('list.rank', 'You have everything that matters. Higher ranks are voluntary membership: they help build the app and help dogs in need.')}</p>
              <div className="kr-ranks">{ranks.map((r) => <span key={r}>{r}</span>)}</div>
              {/* 🔴 Apple 3.1.1: v appke sa nekupuje ani neodkazuje na platbu — hodnosti len ako informácia. */}
              {!IS_APP && <button type="button" className="kr-link" onClick={() => enter('/pack/profile/edit#misia')}>{tx('list.rankLink', 'See the ranks')}</button>}
            </ListRow>
            <ListRow id="app" i={4} open={open === 'app'} onToggle={toggle} done={IS_APP} doneLabel={doneL} icon={<img src="/icons/sys/krst-kluc.webp" alt="" />} title={tx('list.appH', 'App access')}>
              <p className="kl-lead">{IS_APP ? tx('list.appInT', 'You are in the app.') : tx('list.appT', 'Last step: get the app.')}</p>
              <p>{tx('gain.uni', 'Trips, health, SOS, AINUBIS and more in one place, with more coming, also from the community’s ideas.')}</p>
              {!IS_APP && <p>{email
                ? (store ? tx('list.app', 'You sign in with {email}, we send you a code.', { email }) : tx('list.appSoon', 'The app is coming to the stores soon. Until then we let you into the web app, you sign in with {email}.', { email }))
                : (store ? tx('list.appNo', 'You sign in with your e-mail, we send you a code.') : tx('list.appSoonNo', 'The app is coming to the stores soon. Until then we let you into the web app, you sign in with your e-mail.'))}</p>}
              {!IS_APP && store && <button type="button" className="kr-link" onClick={() => enter()}>{tx('list.web', 'Continue on the web')}</button>}
            </ListRow>
          </div>
        </motion.div>
      </div>
      {!IS_APP && store
        ? <button type="button" className="hf-cta hf-dock" onClick={() => { track('krst_get_app'); setKrst(false); window.location.href = '/get'; }}>{tx('list.get', 'Get the app')}</button>
        : <button type="button" className="hf-cta hf-dock" onClick={() => enter()}>{tx('gain.enter', 'Continue to the app')}</button>}
    </div>
  );
}
