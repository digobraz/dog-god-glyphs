import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useDogyptStore, newExtraDog, MAIN_DOG_ID, type ExtraDog } from '@/store/dogyptStore';
import { PageTopBar } from '@/components/PageTopBar';
import { DateDropdowns } from '@/components/DateDropdowns';
import { useLang, useT } from '@/i18n/LanguageContext';
import { FLOW_PALE_CSS, FLOW_CARVE_CSS } from '@/components/screens/flowPaleSkin';
import { FlowMedallion, FLOW_MEDAL_CSS } from '@/components/screens/flowMedallion';
import { hekthorFace } from '@/lib/hekthorFaces';
import { intakePhoto, finishPhotoChoice, mainPhotoTarget, type PhotoTarget } from '@/lib/photoIntake';
import { openPhotoConfirm } from '@/components/gods/photoConfirm';
import { uploadPackDogPhoto } from '@/services/cloudinaryService';
import { localizeBreed } from '@/lib/breedDisplay';
import { callLogin, readPending, registerFreeInApp, savePending } from '@/lib/appRegister';
import { supabase } from '@/integrations/supabase/client';
import { saveHuman } from '@/components/pack/profile/packProfile';
import { EMAIL_RE } from '@/lib/checkoutDraft';
import { track } from '@/lib/analytics';
import breedsData from '@/data/breeds.json';

// ════════════════════════════════════════════════════════════════════════════
// NOVÝ ONBOARDING (10. 12. 2026) — rýchla registrácia, heroglyf až v appke
// ────────────────────────────────────────────────────────────────────────────
// Matej 10. 12.: *„urýchlime registráciu ale oddialime heroglyf"* · *„DOGYPT je
// miesto kde chceme mať každého psíka aby sa na nikoho nikdy nezabudlo"*.
// Nákres: `plany/nakres-onboarding-v2-2026-12-10.html`.
//
//   /join/count  koľko psov mám a mal som + roky so psami
//   /join/dogs   karta na psa: meno, fotka, narodeniny, plemeno/kríženec + silueta
//                (povinný je prvý pes; ostatní „neskôr v appke")
//   /join/you    meno, e-mail, čo pre mňa pes znamená
//   /join/kind   aký som psíčkar (10 typov)
//   /join/badge  štít SLUŽOBNÍK podľa rokov → zápis (hosť, NEZAPEČATENÝ) + kód
//   /join/code   kód z e-mailu → účet → odpovede do profilu JA → číslo(a) → appka
//
// 🔑 Zápis ide tou istou cestou ako appka dnes (`registerFreeInApp` →
//    `create-checkout tier:'guest'` → `app-login`). Nové je len `onboard:true`:
//    server pustí psa BEZ heroglyfu a označí ho ako nezapečateného.
// ⚠️ Starý vstup `/heroglyph/*` ostáva nedotknutý (LIVE), tento beží za `ONBOARD_V2`.
// ════════════════════════════════════════════════════════════════════════════


const STEPS = ['hello', 'count', 'dogs', 'you', 'kind', 'badge', 'code'] as const;
type Step = typeof STEPS[number];

/** Odpovede, ktoré nie sú o psovi — do profilu JA idú až po overení kódu. Malé, preto localStorage. */
type Onb = { now: number; passed: number; first: boolean; years: number; bond: string; types: string[] };
const ONB_KEY = 'dogypt_onboard_v1';
const readOnb = (): Onb => {
  try { return { now: 1, passed: 0, years: 3, bond: '', types: [], ...JSON.parse(localStorage.getItem(ONB_KEY) || '{}') }; }
  catch { return { now: 1, passed: 0, first: false, years: 3, bond: '', types: [] }; }
};
const writeOnb = (o: Onb) => { try { localStorage.setItem(ONB_KEY, JSON.stringify(o)); } catch { /* súkromné okno */ } };

export const BONDS = [
  { id: 'roommate', icon: '🏠' }, { id: 'family', icon: '👨‍👩‍👧' }, { id: 'best_friend', icon: '🤝' },
  { id: 'partner', icon: '🎒' }, { id: 'soulmate', icon: '💛' },
] as const;
export const KINDS = [
  { id: 'trips', icon: '🥾' }, { id: 'sport', icon: '🏃' }, { id: 'chill', icon: '🛋️' }, { id: 'family', icon: '👨‍👩‍👧' },
  { id: 'health', icon: '🥩' }, { id: 'learn', icon: '📚' }, { id: 'help', icon: '🤝' }, { id: 'creator', icon: '📸' },
  { id: 'craft', icon: '✂️' }, { id: 'heal', icon: '🩺' },
] as const;

/** SLUŽOBNÍK — ten istý rebrík ako `rankBadge.tsx` (`S_FROM`). */
const S_FROM = [0, 4, 9, 14, 19, 24, 30, 40];
const servantTier = (y: number) => S_FROM.reduce((t, f, i) => (y >= f ? i : t), 0);

type Breed = { id: number; en: string; sk: string; patron: string; group: string };
const BREEDS = (breedsData as { breeds: Breed[] }).breeds;
const GROUPS = (breedsData as { groups: { id: string; name: string; patronCount: number }[] }).groups;
const patronsOf = (group: string) => {
  const g = GROUPS.find((x) => x.id === group);
  return Array.from({ length: g?.patronCount ?? 0 }, (_, i) => `${group}-${String(i + 1).padStart(2, '0')}`);
};

/** Jeden pes v onboardingu — hlavný (store polia) alebo ďalší (`extraDogs`). */
type Card = { key: string; name: string; photo: string | null; birthday: string; life: 'alive' | 'deceased'; breed: string; patron: string; mix: boolean };

function useCards(): Card[] {
  const s = useDogyptStore();
  return useMemo(() => {
    const ess = (id: string) => s.dogEssence[id] || {};
    const sel = s.selections;
    const mainBd = sel.birthdayYear ? `${sel.birthdayYear}-${sel.birthdayMonth || '01'}-${sel.birthdayDay || '01'}` : '';
    const main: Card = {
      key: MAIN_DOG_ID, name: s.dogName, photo: s.dogPhotoUrl || null, birthday: mainBd, life: s.lifeStatus,
      breed: ess(MAIN_DOG_ID).breed || '', patron: (ess(MAIN_DOG_ID).patronSvg || '').replace('.svg', ''), mix: ess(MAIN_DOG_ID).isMix === '1',
    };
    return [main, ...s.extraDogs.map((d) => ({
      key: d.id, name: d.name, photo: d.photoUrl, birthday: d.birthday, life: d.lifeStatus,
      breed: ess(d.id).breed || '', patron: (ess(d.id).patronSvg || '').replace('.svg', ''), mix: ess(d.id).isMix === '1',
    }))];
  }, [s]);
}

function patchCard(key: string, p: Partial<Card>) {
  const st = useDogyptStore.getState();
  if ('name' in p) {
    if (key === MAIN_DOG_ID) st.setDogName(p.name!);
    else st.setExtraDogs(st.extraDogs.map((d) => (d.id === key ? { ...d, name: p.name! } : d)));
  }
  if ('life' in p) {
    if (key === MAIN_DOG_ID) st.setLifeStatus(p.life!);
    else st.setExtraDogs(useDogyptStore.getState().extraDogs.map((d) => (d.id === key ? { ...d, lifeStatus: p.life! } : d)));
  }
  if ('birthday' in p) {
    const bd = p.birthday!;
    if (key === MAIN_DOG_ID) {
      const [y, m, d] = bd.split('-');
      st.setSelection('birthdayYear', y); st.setSelection('birthdayMonth', m); st.setSelection('birthdayDay', d);
    } else st.setExtraDogs(useDogyptStore.getState().extraDogs.map((d) => (d.id === key ? { ...d, birthday: bd } : d)));
  }
  // Plemeno a silueta idú do `dogEssence` každého psa — `readSvorka` ich odtiaľ berie na zápis.
  if ('breed' in p) st.setDogEssence(key, 'breed', p.breed!);
  if ('mix' in p) st.setDogEssence(key, 'isMix', p.mix ? '1' : '');
  if ('patron' in p) {
    st.setDogEssence(key, 'patronSvg', p.patron ? `${p.patron}.svg` : '');
    st.setDogEssence(key, 'patronCategory', p.patron ? p.patron.slice(0, 2) : '');
    if (key === MAIN_DOG_ID) st.setPatronSvg(p.patron ? `${p.patron}.svg` : '');
  }
}

// Fotka je povinná aj pri psovi za mostom — bez nej AINUBIS psa zamietne a číslo sa uvoľní.
const cardDone = (c: Card) => !!c.name.trim() && !!c.photo && (c.life === 'deceased' || (!!c.birthday && !!c.patron));

const CSS = `
.ob-row { display:flex; gap:8px; width:100%; flex-wrap:wrap; }
.ob-row .hf-pick { width:auto; flex:1 1 0; justify-content:center; padding:10px 8px; }
.ob-col { display:flex; flex-direction:column; gap:8px; width:100%; }
.ob-grid { display:grid; grid-template-columns:1fr 1fr; gap:8px; width:100%; }
.ob-grid .hf-pick { padding:8px 10px; }
.ob-grid .hf-pick .tx, .ob-col .hf-pick .tx { text-transform:none; letter-spacing:.01em; font-size:13px; }
.ob-emo { font-size:20px; line-height:1; }
.ob-range { width:100%; accent-color:#1D4F8A; }
.ob-label { width:100%; font-size:11px; letter-spacing:.22em; text-transform:uppercase; color:rgba(60,40,10,.7); margin:4px 0 -2px; }
.ob-label b { color:#1D4F8A; letter-spacing:0; font-size:14px; }
.ob-tabs { display:flex; gap:6px; width:100%; overflow-x:auto; padding-bottom:2px; }
.ob-tab { flex:none; padding:6px 12px; border-radius:999px; border:1.5px solid rgba(179,130,45,.55); background:#FBF5E6; font-size:13px; color:rgba(35,22,8,.85); }
.ob-tab.on { border-color:#1D4F8A; background:rgba(38,97,156,.12); font-weight:600; }
.ob-tab.ok::after { content:' ✓'; color:#3D7A4E; }
.ob-photo { flex:none; width:96px; height:96px; border-radius:999px; border:2.5px dashed #1D4F8A; background:#FFFDF7 center/cover no-repeat; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; font-size:12px; font-weight:600; color:#1D4F8A; text-align:center; cursor:pointer; }
.ob-photo img { width:40px; height:40px; object-fit:contain; }
.ob-photo.has { border:3px solid #C99A3F; }
.ob-sils { display:flex; gap:6px; width:100%; overflow-x:auto; padding-bottom:2px; }
.ob-sil { flex:none; width:58px; height:48px; border-radius:12px; border:1.5px solid rgba(179,130,45,.55); background:#FFFDF7; display:grid; place-items:center; }
.ob-sil img { width:50px; height:38px; object-fit:contain; filter:brightness(0) opacity(.75); }
.ob-sil.on { border-color:#1D4F8A; box-shadow:0 0 0 3px rgba(38,97,156,.2); }
.ob-select { width:100%; height:48px; border-radius:12px; border:2px solid rgba(179,130,45,.55); background:#FFFDF7; padding:0 12px; font-size:16px; color:rgba(35,22,8,.9); }
.ob-shield { width:180px; height:180px; object-fit:contain; filter:drop-shadow(0 0 24px rgba(201,154,63,.55)); }
.ob-big { font-family:'LT Museum','Cinzel',serif; font-weight:700; font-size:24px; letter-spacing:.06em; color:rgba(35,22,8,.92); text-align:center; }
.ob-num { font-family:'LT Museum','Cinzel',serif; font-weight:700; font-size:56px; color:#16307A; text-align:center; line-height:1; }
.ob-code { width:100%; height:56px; text-align:center; font-size:26px; letter-spacing:.4em; border-radius:12px; border:2px solid rgba(179,130,45,.55); background:#FFFDF7; }
/* Uvítanie na celú obrazovku (šat heroflowu) — bez bloku, tlačidlo v doku. */
.ob-hello { display:flex; flex-direction:column; align-items:center; gap:10px; width:100%; padding-bottom:72px; text-align:center; }
.ob-h1 { font-family:'LT Museum','Cinzel',serif; font-weight:700; font-size:28px; line-height:1.1; color:#2B2013; margin:4px 0 0; }
.ob-sub { font-size:16px; color:rgba(43,32,19,.8); margin:0; max-width:320px; }
.ob-signs { display:grid; grid-template-columns:1fr 1fr; gap:16px; width:100%; max-width:400px; margin-top:8px; }
.ob-signfig { margin:0; display:flex; flex-direction:column; align-items:center; gap:8px; }
.ob-gate { width:100%; max-width:170px; height:auto; filter:drop-shadow(0 6px 10px rgba(60,40,10,.25)); }
.ob-signfig figcaption { font-family:'LT Museum','Cinzel',serif; font-weight:700; font-size:16px; letter-spacing:.04em; line-height:1.2; }
.ob-signfig figcaption.ok { color:#3D7A4E; }
.ob-signfig figcaption.no { color:#B25640; }
.ob-small { font-size:14px; color:rgba(43,32,19,.7); margin:4px 0 0; max-width:340px; }
.ob-stk { position:relative; width:min(34vw,150px); aspect-ratio:1; display:block; }
.ob-stk .big { position:absolute; inset:0; width:100%; height:100%; object-fit:contain; }
.ob-stk .who { position:absolute; left:-6%; bottom:-4%; width:46%; object-fit:contain; filter:drop-shadow(0 2px 4px rgba(60,40,10,.3)); }
.ob-stk .mark { position:absolute; right:-6%; top:-4%; width:36%; object-fit:contain; filter:drop-shadow(0 2px 4px rgba(60,40,10,.3)); }
.ob-add { border-style:dashed; color:#1D4F8A; font-weight:600; }
.ob-sign { font-family:'LT Museum','Cinzel',serif; font-weight:700; font-size:20px; letter-spacing:.08em; text-transform:uppercase; text-align:center; color:#8E1B12; margin:4px 0 0; line-height:1.15; }
.ob-nosign { width:min(56vw,200px); height:auto; filter:drop-shadow(0 6px 10px rgba(60,20,0,.28)); }
.ob-err { color:#B25640; font-size:14px; text-align:center; width:100%; }
`;

export function OnboardFlow() {
  const { step = 'hello' } = useParams();
  const navigate = useNavigate();
  const t = useT();
  const { lang } = useLang();
  const [onb, setOnbState] = useState<Onb>(readOnb);
  const setOnb = (p: Partial<Onb>) => setOnbState((o) => { const n = { ...o, ...p }; writeOnb(n); return n; });
  const cards = useCards();
  const s = useDogyptStore();
  const [active, setActive] = useState(MAIN_DOG_ID);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const tx = (k: string, f: string, v?: Record<string, string>) => {
    const out = t(`onboard.${k}`, v);
    return out === `onboard.${k}` ? f.replace(/\{(\w+)\}/g, (_, n) => v?.[n] ?? '') : out;
  };

  useEffect(() => { setErr(null); window.scrollTo(0, 0); }, [step]);
  const breedsLoc = useMemo(() => BREEDS.map((b) => ({ ...b, label: lang === 'sk' ? b.sk : b.en })).sort((a, b) => a.label.localeCompare(b.label)), [lang]);
  if (!(STEPS as readonly string[]).includes(step)) return <Navigate to="/join/hello" replace />;
  const idx = STEPS.indexOf(step as Step);
  const go = (st: Step) => navigate(`/join/${st}`);
  const back = () => (idx > 0 ? go(STEPS[idx - 1]) : navigate('/'));
  const dogName = s.dogName || tx('yourDog', 'your dog');

  // ── KROK 1 → 2: podľa počtu pripraví karty (prvý pes = store, ďalší = extraDogs) ──
  const toDogs = () => {
    // Matej 10. 12.: *„detail psa aspoň jedného, môže pridať aj viac… rýchly zápis"* — počty z kroku 2
    // sú informácia (pripomienka „čakajú"), karty nevytvárajú. Začína sa jedným psom, ďalší cez „+".
    const st = useDogyptStore.getState();
    if (onb.now === 0 && st.lifeStatus !== 'deceased') st.setLifeStatus('deceased');
    if (onb.now > 0 && st.lifeStatus === 'deceased') st.setLifeStatus('alive');
    st.setMainDogPos(0);
    track('onboard_count', { now: onb.now, passed: onb.passed, first: onb.first, years: onb.years });
    go('dogs');
  };
  const addDog = (life: 'alive' | 'deceased') => {
    const st = useDogyptStore.getState();
    const d = { ...newExtraDog(), lifeStatus: life };
    st.setExtraDogs([...st.extraDogs, d]);
    setActive(d.id);
  };

  // ── Fotka: tá istá cesta ako `DogsScreen` (náhľad hneď, Cloudinary na pozadí, popup výrezu) ──
  const targetFor = (key: string): PhotoTarget => {
    if (key === MAIN_DOG_ID) return mainPhotoTarget();
    const write = (p: Partial<ExtraDog>) => {
      const st = useDogyptStore.getState();
      st.setExtraDogs(st.extraDogs.map((d) => (d.id === key ? { ...d, ...p } : d)));
    };
    return {
      read: () => useDogyptStore.getState().extraDogs.find((d) => d.id === key)?.photoUrl ?? null,
      write: (url) => write({ photoUrl: url }),
      writePublicId: (pid) => write({ publicId: pid }),
      upload: (blob, sessionId) => uploadPackDogPhoto(blob, sessionId, key),
    };
  };
  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) takeFile(file);
  };
  const takeFile = (file: File) => {
    const card = cards.find((c) => c.key === active);
    const target = targetFor(active);
    const { previewUrl, uploaded } = intakePhoto(file, target);
    openPhotoConfirm({
      photoUrl: previewUrl,
      onContinue: (crop) => { void finishPhotoChoice(crop, uploaded, target); },
      onPickAnother: () => { if (fileRef.current) { fileRef.current.value = ''; fileRef.current.click(); } },
      copy: { lead: card?.name || tx('yourDog', 'your dog'), cta: tx('photoOk', 'Done'), another: tx('photoAnother', 'Another photo'), later: tx('photoLater', 'Later') },
    });
  };

  // ── KROK 2 → 3: nedokončení ďalší psi idú preč (pridajú sa v appke) ──
  const toYou = () => {
    const st = useDogyptStore.getState();
    const done = cards.filter((c) => c.key !== MAIN_DOG_ID && cardDone(c)).map((c) => c.key);
    const waiting = st.extraDogs.length - done.length;
    st.setExtraDogs(st.extraDogs.filter((d) => done.includes(d.id)));
    track('onboard_dogs', { filled: done.length + 1, waiting });
    try { localStorage.setItem('dogypt_onboard_waiting', String(waiting)); } catch { /* */ }
    go('you');
  };

  // ── ŠTÍT → zápis + kód ──
  const register = async () => {
    if (busy) return;
    setBusy(true); setErr(null);
    const r = await registerFreeInApp(lang, { onboard: true });
    setBusy(false);
    if (!r.ok) {
      setErr(r.error === 'email' ? tx('errEmail', 'Check your e-mail address.') : r.error === 'photo' ? tx('errPhoto', 'The photo is still uploading. Try again in a moment.') : tx('errSave', 'Something went wrong. Try again.'));
      return;
    }
    track('onboard_registered', { dogs: 1 + useDogyptStore.getState().extraDogs.length });
    go('code');
  };

  const verify = async () => {
    const pend = readPending();
    if (busy || !pend?.email) return;
    setBusy(true); setErr(null);
    try {
      const { status, data } = await callLogin({ action: 'verify', code: code.replace(/\D/g, ''), email: pend.email });
      if (status !== 200 || !data.access_token) { setErr(tx('errCode', 'That code does not fit. Check the e-mail and try again.')); setBusy(false); return; }
      const { error } = await supabase.auth.setSession({ access_token: String(data.access_token), refresh_token: String(data.refresh_token) });
      if (error) throw error;
      savePending(null);
      // Odpovede o človeku do profilu JA (to isté pole `human`, žiadne nové miesto na údaje o človeku).
      await saveHuman({ dogBond: onb.bond || undefined, dogKinds: onb.types, yearsWithDogs: onb.years }).catch(() => null);
      track('onboard_verified');
      setVerified(true);
    } catch {
      setErr(tx('errSave', 'Something went wrong. Try again.'));
    }
    setBusy(false);
  };
  const resend = async () => {
    const pend = readPending();
    if (pend?.email) await callLogin({ action: 'send', email: pend.email, lang }).catch(() => null);
  };

  const main = cards[0];
  const cur = cards.find((c) => c.key === active) || main;
  const breedObj = BREEDS.find((b) => b.en === cur.breed);
  const silGroup = cur.mix ? (cur.patron.slice(0, 2) || '01') : (breedObj?.group || '');

  const say = (key: string, title: string, sub?: string, face = 'name', vars: Record<string, string> = {}) => (
    <div className="hf-speak">
      <FlowMedallion src={hekthorFace(face)} size={88} className="hf-medal" />
      <span className="say"><h2>{tx(`${key}.title`, title, { dog: dogName, ...vars })}</h2>{sub && <p>{tx(`${key}.sub`, sub, { dog: dogName, ...vars })}</p>}</span>
    </div>
  );

  let body: JSX.Element;
  if (step === 'hello') {
    // UVÍTANIE (Matej 10. 12.: *„značka musí byť v našom brande a viac vtipná… dve vedľa seba, zelená človek
    // a pes a červená len človek"*). Víta HEKTHOR — strážca brány; AINUBIS preberá až v appke.
    body = (
      <div className="ob-hello">
        <FlowMedallion src={hekthorFace('name')} size={104} className="hf-medal" />
        <h1 className="ob-h1">{tx('hello.title', 'Hello, human.')}</h1>
        <p className="ob-sub">{tx('hello.sub', 'I am HEKTHOR and I guard the gate of DOGYPT. The basic rule:')}</p>
        <div className="ob-signs">
          <figure className="ob-signfig">
            <span className="ob-stk"><img className="big" src="/icons/sys/dvere-otvorene.webp" alt="" /><img className="who" src="/icons/sys/zivuca-legenda.webp" alt="" /><img className="mark" src="/icons/sys/fajka-zelena.webp" alt="" /></span>
            <figcaption className="ok">{tx('hello.ok', 'Entry only with a dog!')}</figcaption>
          </figure>
          <figure className="ob-signfig">
            <span className="ob-stk"><img className="big" src="/icons/sys/dvere-zamknute.webp" alt="" /><img className="who" src="/icons/sys/ja-muz.webp" alt="" /><img className="mark" src="/icons/sys/krizik.webp" alt="" /></span>
            <figcaption className="no">{tx('hello.no', 'Without a dog: no entry!')}</figcaption>
          </figure>
        </div>
        <button type="button" className="hf-cta hf-dock" onClick={() => { track('onboard_hello'); go('count'); }}>{tx('hello.cta', 'I am a dog person')}</button>
      </div>
    );
  } else if (step === 'count') {
    // Matej 10. 12.: *„Koľko psov máš dnes a koľko ich bolo v tvojom živote? Mám jedného psa, prvého v živote…
    // posuvník na 10 (aktuálne) · mal som tú česť (počet) · celkové roky so psami"*.
    body = (<>
      {say('count', 'Your dogs', 'How many dogs do you have today, and how many were there in your life?')}
      <div className="ob-col" style={{ gap: 10 }}>
        <p className="ob-label">{tx('count.now', 'I have today')}: <b>{onb.now}</b></p>
        <input className="ob-range" type="range" min={0} max={10} value={onb.now} onChange={(e) => setOnb({ now: +e.target.value })} />
        <button type="button" className={`hf-pick${onb.first ? ' on' : ''}`} onClick={() => setOnb({ first: !onb.first, passed: 0 })}>
          <span className="well"><img src="/icons/sys/fajka-zelena.webp" alt="" style={{ width: 22, opacity: onb.first ? 1 : 0.35 }} /></span>
          <span className="tx">{tx('count.first', 'My first dog ever')}</span>
        </button>
        {!onb.first && (<>
          <p className="ob-label">{tx('count.passed', 'I had the honour of')}: <b>{onb.passed}</b> {tx('count.passedUnit', 'dogs before')}</p>
          <input className="ob-range" type="range" min={0} max={20} value={onb.passed} onChange={(e) => setOnb({ passed: +e.target.value })} />
        </>)}
        <p className="ob-label">{tx('count.years', 'Years with dogs in total')}: <b>{onb.years}</b></p>
        <input className="ob-range" type="range" min={0} max={60} value={onb.years} onChange={(e) => setOnb({ years: +e.target.value })} />
      </div>
      <button type="button" className="hf-cta hf-dock" disabled={onb.now + onb.passed < 1} onClick={toDogs}>{tx('continue', 'Continue')}</button>
    </>);
  } else if (step === 'dogs') {
    const idxOf = (k: string) => cards.findIndex((c) => c.key === k);
    body = (<>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      {say('dogs', 'Write down your dog', 'One is enough. Add more with + or later in the app.')}
      <div className="ob-col" style={{ gap: 10 }}>
        {(
          <div className="ob-tabs">{cards.map((c, i) => (
            <button key={c.key} type="button" className={`ob-tab${c.key === active ? ' on' : ''}${cardDone(c) ? ' ok' : ''}`} onClick={() => setActive(c.key)}>
              {c.life === 'deceased' ? '🌈 ' : ''}{c.name || tx('dogN', 'Dog {n}', { n: String(i + 1) })}
            </button>
          ))}
            <button type="button" className="ob-tab ob-add" onClick={() => addDog('alive')}>+ {tx('addDog', 'dog')}</button>
            {onb.passed > 0 && <button type="button" className="ob-tab ob-add" onClick={() => addDog('deceased')}>+ 🌈</button>}
          </div>
        )}
        <div style={{ display: 'flex', gap: 12, width: '100%', alignItems: 'center' }}>
          <button type="button" className={`ob-photo${cur.photo ? ' has' : ''}`} style={cur.photo ? { backgroundImage: `url(${cur.photo})` } : undefined}
            onClick={() => { if (fileRef.current) { fileRef.current.value = ''; fileRef.current.click(); } }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) takeFile(f); }}>
            {!cur.photo && <><img src="/icons/sys/foto.webp" alt="" /><span>{tx('photo', 'Add a photo')}</span></>}
          </button>
          <input className="hf-field" style={{ flex: 1 }} placeholder={tx('name', 'Name')} value={cur.name} maxLength={60}
            onChange={(e) => patchCard(cur.key, { name: e.target.value })} />
        </div>
        <p className="ob-label">{cur.life === 'deceased' ? tx('bornOpt', 'Born (optional)') : tx('born', 'Born')}</p>
        <DateDropdowns
          {...(() => { const [y, m, d] = (cur.birthday || '').split('-').map(Number); return { day: d || 1, month: m || 1, year: y || new Date().getFullYear() }; })()}
          empty={!cur.birthday}
          emptyLabels={{ day: t('heroglyph.flow.dogs.phDay'), month: t('heroglyph.flow.dogs.phMonth'), year: t('heroglyph.flow.dogs.phYear') }}
          minYear={new Date().getFullYear() - 30} maxYear={new Date().getFullYear()} maxDate={new Date()} skin="pale"
          onChange={(d, m, y) => patchCard(cur.key, { birthday: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` })}
        />
        <p className="ob-label">{tx('breed', 'Breed')}</p>
        <select className="ob-select" value={cur.mix ? '__mix' : cur.breed}
          onChange={(e) => {
            const v = e.target.value;
            if (v === '__mix') { patchCard(cur.key, { mix: true, breed: '', patron: '' }); return; }
            const b = BREEDS.find((x) => x.en === v);
            patchCard(cur.key, { mix: false, breed: v, patron: b?.patron || '' });
          }}>
          <option value="">{tx('breedPick', 'Choose a breed')}</option>
          <option value="__mix">{tx('mix', 'Mixed breed')}</option>
          {breedsLoc.map((b) => <option key={b.id} value={b.en}>{localizeBreed(b.label, lang)}</option>)}
        </select>
        {cur.mix && (
          <div className="ob-tabs">{GROUPS.map((g) => (
            <button key={g.id} type="button" className={`ob-tab${silGroup === g.id ? ' on' : ''}`} onClick={() => patchCard(cur.key, { patron: `${g.id}-01` })}>{g.name}</button>
          ))}</div>
        )}
        {silGroup && (
          <div className="ob-sils">{patronsOf(silGroup).map((p) => (
            <button key={p} type="button" className={`ob-sil${cur.patron === p ? ' on' : ''}`} onClick={() => patchCard(cur.key, { patron: p })}>
              <img src={`/patrons/${p}.svg`} alt="" />
            </button>
          ))}</div>
        )}
        {(() => {
          const i = idxOf(cur.key);
          const next = cards[i + 1];
          if (cardDone(cur) && next) return <button type="button" className="hf-cta hf-dock" onClick={() => setActive(next.key)}>{tx('nextDog', 'Next dog')}</button>;
          return <button type="button" className="hf-cta hf-dock" disabled={!cardDone(main)} onClick={toYou}>{tx('continue', 'Continue')}</button>;
        })()}
        {cards.length > 1 && cardDone(main) && cards.some((c) => !cardDone(c)) && (
          <button type="button" className="hf-skip" onClick={toYou}>{tx('later', 'The others later in the app')}</button>
        )}
      </div>
    </>);
  } else if (step === 'you') {
    const ok = !!s.ownerName.trim() && EMAIL_RE.test(s.email.trim().toLowerCase()) && !!onb.bond;
    body = (<>
      {say('you', 'And you?', 'What does {dog} mean to you?', 'email')}
      <div className="hf-block hf-carved"><span className="hf-carved-rim" aria-hidden /><div className="hf-plate">
        <input className="hf-field" placeholder={tx('yourName', 'Your name')} value={s.ownerName} maxLength={60} onChange={(e) => s.setOwnerName(e.target.value)} />
        <input className="hf-field" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" placeholder={tx('email', 'E-mail')} value={s.email} onChange={(e) => s.setEmail(e.target.value.trim())} />
        <p className="ob-label">{tx('bond.lead', '{dog} is my…', { dog: dogName })}</p>
        <div className="ob-col">{BONDS.map((b) => (
          <button key={b.id} type="button" className={`hf-pick${onb.bond === b.id ? ' on' : ''}`} onClick={() => setOnb({ bond: b.id })}>
            <span className="well"><span className="ob-emo">{b.icon}</span></span><span className="tx">{tx(`bond.${b.id}`, b.id)}</span>
          </button>
        ))}</div>
        <button type="button" className="hf-cta hf-dock" disabled={!ok} onClick={() => go('kind')}>{tx('continue', 'Continue')}</button>
      </div></div>
    </>);
  } else if (step === 'kind') {
    body = (<>
      {say('kind', 'What kind of dog person are you?', 'Pick any. We show you what fits first.')}
      <div className="hf-block hf-carved"><span className="hf-carved-rim" aria-hidden /><div className="hf-plate">
        <div className="ob-grid">{KINDS.map((k) => {
          const on = onb.types.includes(k.id);
          return (
            <button key={k.id} type="button" className={`hf-pick${on ? ' on' : ''}`}
              onClick={() => setOnb({ types: on ? onb.types.filter((x) => x !== k.id) : [...onb.types, k.id] })}>
              <span className="ob-emo">{k.icon}</span><span className="tx">{tx(`kind.${k.id}`, k.id)}</span>
            </button>
          );
        })}</div>
        <button type="button" className="hf-cta hf-dock" disabled={!onb.types.length} onClick={() => go('badge')}>{tx('continue', 'Continue')}</button>
      </div></div>
    </>);
  } else if (step === 'badge') {
    const y = onb.years;
    body = (
      <div className="hf-block hf-carved"><span className="hf-carved-rim" aria-hidden /><div className="hf-plate" style={{ alignItems: 'center' }}>
        <p className="ob-label" style={{ textAlign: 'center' }}>{tx('badge.first', 'Your first badge')}</p>
        <img className="ob-shield" src={`/icons/pack/rank/servant-${servantTier(y)}.webp`} alt="" />
        <p className="ob-big">{y < 1 ? tx('badge.apprentice', 'Apprentice') : tx('badge.servant', 'Servant · {n}', { n: String(y) })}</p>
        <p className="hf-lead" style={{ textAlign: 'center' }}>
          {tx(`badge.bond.${onb.bond || 'family'}`, '')} {tx('badge.poop', 'Every poop COUNTS.')}
        </p>
        {err && <p className="ob-err">{err}</p>}
        <button type="button" className="hf-cta hf-dock" disabled={busy} onClick={register}>{busy ? '…' : tx('badge.cta', 'Get {dog}’s number', { dog: dogName })}</button>
      </div></div>
    );
  } else {
    const pend = readPending();
    const nums = Object.values(s.guestNumbers || {}).filter(Boolean).sort((a, b) => a - b);
    body = verified ? (
      <div className="hf-block hf-carved"><span className="hf-carved-rim" aria-hidden /><div className="hf-plate" style={{ alignItems: 'center' }}>
        <p className="hf-lead" style={{ textAlign: 'center' }}>{tx('code.is', '{dog} is', { dog: dogName })}</p>
        <p className="ob-num">#{nums[0] ?? '—'}</p>
        <p className="ob-big">{tx('code.welcome', 'Welcome to the universe')}</p>
        {nums.length > 1 && <p className="hf-lead" style={{ textAlign: 'center' }}>{tx('code.more', 'And the rest of your pack: {list}', { list: nums.slice(1).map((n) => `#${n}`).join(', ') })}</p>}
        <button type="button" className="hf-cta hf-dock" onClick={() => { try { localStorage.removeItem(ONB_KEY); } catch { /* */ } navigate('/pack', { replace: true }); }}>{tx('code.enter', 'Enter DOGYPT')}</button>
      </div></div>
    ) : (<>
      {say('code', 'One last thing', 'We sent a code to {mail}.', 'email', { mail: pend?.masked || '' })}
      <div className="hf-block hf-carved"><span className="hf-carved-rim" aria-hidden /><div className="hf-plate">
        <input className="ob-code" inputMode="numeric" autoComplete="one-time-code" maxLength={pend?.codeLength || 6} value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder={'•'.repeat(pend?.codeLength || 6)} />
        {err && <p className="ob-err">{err}</p>}
        <button type="button" className="hf-cta hf-dock" disabled={busy || code.length < (pend?.codeLength || 6)} onClick={verify}>{tx('code.cta', 'Confirm')}</button>
        <button type="button" className="hf-skip" onClick={resend}>{tx('code.again', 'Send the code again')}</button>
      </div></div>
    </>);
  }

  return (
    <div className="hf-pale flex flex-col h-[100dvh] overflow-hidden">
      <style>{FLOW_PALE_CSS}{FLOW_MEDAL_CSS}{FLOW_CARVE_CSS}{CSS}</style>
      <div className="hf-topbar flex-shrink-0"><PageTopBar brandBack onBack={back} /></div>
      <div className="hf-stage"><div className="w-full max-w-xl flex flex-col items-center" style={{ gap: 12 }}>{body}</div></div>
    </div>
  );
}
