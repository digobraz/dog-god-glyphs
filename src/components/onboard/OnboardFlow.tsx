import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useDogyptStore, newExtraDog, MAIN_DOG_ID, type ExtraDog } from '@/store/dogyptStore';
import { PageTopBar } from '@/components/PageTopBar';
import { DateDropdowns, PaleSelect } from '@/components/DateDropdowns';
import { PATRON_CSS } from '@/components/screens/PatronScreen';
import { Scroller, FLOW_SCROLL_CSS } from '@/components/screens/flowScroller';
import ainubisHead from '@/assets/ainubis-head.webp';
import { useLang, useT } from '@/i18n/LanguageContext';
import { FLOW_PALE_CSS, FLOW_CARVE_CSS } from '@/components/screens/flowPaleSkin';
import { FlowMedallion, FLOW_MEDAL_CSS } from '@/components/screens/flowMedallion';
import { intakePhoto, finishPhotoChoice, mainPhotoTarget, type PhotoTarget } from '@/lib/photoIntake';
import { openPhotoConfirm } from '@/components/gods/photoConfirm';
import { uploadPackDogPhoto } from '@/services/cloudinaryService';
import { callLogin, readPending, registerFreeInApp, savePending } from '@/lib/appRegister';
import { supabase } from '@/integrations/supabase/client';
import { saveHuman } from '@/components/pack/profile/packProfile';
import { HandTrash } from '@/components/pack/HandIcons';
import { appTarget } from '@/lib/appStores';
import type { PubDog } from '@/lib/appRegister';
import { IS_APP } from '@/lib/isApp';
import { clearFlowDraft } from '@/lib/flowDraft';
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
//   /join/needs  čo ťa zaujíma (multi, najviac 3)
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


// Krok „Aký si psíčkar" (`kind`) z /join ODIŠIEL 11. 12. 2026: onboarding je rýchly úlovok e-mailu (Matej:
// *„onboarding má byť rýchly catch človeka a jeho emailu"*), psíčkar patrí do druhého onboardingu (heroflow/wizard v appke).
const STEPS = ['hello', 'count', 'dogs', 'bond', 'needs', 'you', 'badge', 'code'] as const;
type Step = typeof STEPS[number];

/** Odpovede, ktoré nie sú o psovi — do profilu JA idú až po overení kódu. Malé, preto localStorage. */
type Onb = { now: number; passed: number; first: boolean; years: number; yearsSet?: boolean; bond: string; needs: string[]; types: string[]; rejected?: string[]; recheck?: boolean; pending?: { alive: number; angels: number } };
const ONB_KEY = 'dogypt_onboard_v1';
const readOnb = (): Onb => {
  try { return { now: 1, passed: 0, years: 3, bond: '', needs: [], types: [], ...JSON.parse(localStorage.getItem(ONB_KEY) || '{}') }; }
  catch { return { now: 1, passed: 0, first: false, years: 3, bond: '', needs: [], types: [] }; }
};
const writeOnb = (o: Onb) => { try { localStorage.setItem(ONB_KEY, JSON.stringify(o)); } catch { /* súkromné okno */ } };

/**
 * ČO PRE TEBA ZNAMENÁ PES (Matej 11. 12.): štyri vzťahy + „plot twist" psy bez rodiny. Percentá = PODIEL VŠETKÝCH
 * PSOV SVETA, spolu 100 %.
 * 🔎 Zdroje (11. 12.): psov je 700–900 mil., z toho ~75 % (75–85 %) voľne sa pohybujúcich, ~20–25 % vlastnených
 *    domácich (Wikipedia „Free-ranging dog", PMC6940938, WorldAtlas). Globálny prieskum, ktorý by delil vlastnené psy
 *    na „spolubývajúci / rodina / parťák", NEEXISTUJE (US prieskumy: 88–97 % majiteľov hovorí „člen rodiny").
 *    Delenie 25 % je preto ODHAD podľa Matejovho zadania (*„spolubývajúci musí byť viac ako člen rodiny"*) — v texte „≈".
 */
// 11. 12. (kolo 10) Matej: *„len 3, namiesto parťáka dušu… spolubývajúci 21 %, člen rodiny 14 %, duša 2 %, ostatní bez domova"*.
// 63 % bez rodiny sedí so zdrojmi: ~75 % psov žije voľne, ale časť z nich má majiteľa (dedinské a dvorové psy).
export const BONDS = [
  { id: 'roommate', icon: '/icons/sys/onb-spolubyvajuci.webp', pct: 16 },
  { id: 'family', icon: '/icons/sys/onb-rodina.webp', pct: 11 },
  { id: 'soulmate', icon: '/icons/sys/onb-dusa.webp', pct: 2 },
] as const;
/** Matej 11. 12. (kolo 11): *„dajme 71 % 16 % 11 % 2 %"*. Ikonky majú vlastné okná v továrni (`onb-*`). */
const STRAY_PCT = 71;

/** ČO ŤA ZAUJÍMA (12. 12. 2026): multi-výber, najviac 3. Ikonky = existujúce systémové nálepky (bez nových kresieb). */
export const NEEDS = [
  { id: 'trips', icon: '/icons/sys/pridaj-vylet.webp' },
  { id: 'local', icon: '/icons/sys/pridaj-podujatie.webp' },
  { id: 'health', icon: '/icons/sys/zdravie.webp' },
  { id: 'sos', icon: '/icons/sys/sos-pomoc.webp' },
  { id: 'nutrition', icon: '/icons/sys/krmenie.webp' },
  { id: 'training', icon: '/icons/sys/den-training.webp' },
  { id: 'meet', icon: '/icons/sys/svorka.webp' },
  { id: 'help', icon: '/icons/sys/misia-help.webp' },
  { id: 'manage', icon: '/icons/sys/kalendar.webp' },
  { id: 'fun', icon: '/icons/sys/den-play.webp' },
] as const;
const NEEDS_MAX = 3;

/** SLUŽOBNÍK — ten istý rebrík ako `rankBadge.tsx` (`S_FROM`). */
const S_FROM = [0, 4, 9, 14, 19, 24, 30, 40];
const servantTier = (y: number) => S_FROM.reduce((t, f, i) => (y >= f ? i : t), 0);
/** Posuvník rokov končí pri poslednom stupni SLUŽOBNÍKA (svetlo = 40 rokov). */
const YEARS_MAX = 40;
/** Roleta rokov ide ďalej než posuvník — kto má 60 rokov so psami, zadá presné číslo. */
const YEARS_SELECT = 80;
/** Najviac kariet navyše v rýchlom zápise — kto mal 20 psov, zvyšok pridá v appke. */
const MAX_EXTRA = 12;
/** Stav karty pre farbu pilulky: hotová · rozpísaná (oranžová) · prázdna (červená). */
const cardState = (c: { name: string; photo: string | null; birthday: string; life: string }) =>
  (!!c.name.trim() && !!c.photo && (c.life === 'deceased' || !!c.birthday)) ? 'done' : (c.name.trim() || c.photo || c.birthday) ? 'part' : 'empty';
/** Fajka zaškrtávacieho poľa `.hf-chk` — tá istá kresba ako vo FlowStayScreen. */
const CHECK = (
  <span className="box"><svg viewBox="0 0 24 24" fill="none" stroke="#16307A" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12.5 L9.5 18 L20 6" /></svg></span>
);

type Breed = { id: number; en: string; sk: string; patron: string; group: string };
const BREEDS = (breedsData as { breeds: Breed[] }).breeds;

/** Jeden pes v onboardingu — hlavný (store polia) alebo ďalší (`extraDogs`). */
type Card = { key: string; name: string; photo: string | null; birthday: string; death: string; life: 'alive' | 'deceased'; breed: string; patron: string; cat: string; mix: boolean };

/** Plemeno a silueta v TÝCH ISTÝCH kľúčoch ako heroflow (`PatronScreen`): `breedType` · `breed` (`Mixed` pri krížencovi) · `mixBreed1` · `patronSvg` · `patronCategory`. */
const breedOf = (e: Record<string, string>) => {
  const mix = e.breedType === 'mix';
  return { mix, breed: mix ? (e.mixBreed1 || '') : (e.breed || ''), patron: e.patronSvg || '', cat: e.patronCategory || '' };
};

function useCards(): Card[] {
  const s = useDogyptStore();
  return useMemo(() => {
    const ess = (id: string) => s.dogEssence[id] || {};
    const sel = s.selections;
    const mainBd = sel.birthdayYear ? `${sel.birthdayYear}-${sel.birthdayMonth || '01'}-${sel.birthdayDay || '01'}` : '';
    const main: Card = {
      key: MAIN_DOG_ID, name: s.dogName, photo: s.dogPhotoUrl || null, birthday: mainBd, death: s.deathDate || '', life: s.lifeStatus,
      ...breedOf(ess(MAIN_DOG_ID)),
    };
    return [main, ...s.extraDogs.map((d) => ({
      key: d.id, name: d.name, photo: d.photoUrl, birthday: d.birthday, death: d.deathDate || '', life: d.lifeStatus,
      ...breedOf(ess(d.id)),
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
  if ('death' in p) {
    if (key === MAIN_DOG_ID) st.setDeathDate(p.death || null);
    else st.setExtraDogs(useDogyptStore.getState().extraDogs.map((d) => (d.id === key ? { ...d, deathDate: p.death || null } : d)));
  }
  if ('birthday' in p) {
    const bd = p.birthday!;
    if (key === MAIN_DOG_ID) {
      const [y, m, d] = bd.split('-');
      st.setSelection('birthdayYear', y); st.setSelection('birthdayMonth', m); st.setSelection('birthdayDay', d);
    } else st.setExtraDogs(useDogyptStore.getState().extraDogs.map((d) => (d.id === key ? { ...d, birthday: bd } : d)));
  }
}

/** Zápis o plemene/silute — kópia `put` z `PatronScreen`: pes do `dogEssence`, prvý pes navyše do globálneho store. */
function putEss(key: string, k: string, v: string) {
  const st = useDogyptStore.getState();
  st.setDogEssence(key, k, v);
  if (key !== MAIN_DOG_ID) return;
  if (k === 'patronSvg') st.setPatronSvg(v);
  if (k === 'patronCategory') st.setPatronCategory(v);
  if (k === 'breed') { st.setBreed(v); st.setIsMix(v === 'Mixed'); }
  st.setSelection(k, v);
}

// Fotka je povinná aj pri psovi za mostom — bez nej AINUBIS psa zamietne a číslo sa uvoľní.
/** Rýchly zápis (11. 12.): živý pes = fotka + meno + narodenie; pes za mostom = fotka + meno. */
const cardDone = (c: Card) => !!c.name.trim() && !!c.photo && (c.life === 'deceased' || !!c.birthday);

/** Jedna veľkosť AINUBISA na všetkých krokoch; nízke okno (iPhone SE, PC 724 px) dostane menší, ale zase všade rovnaký. */
const MEDAL = typeof window !== 'undefined' && window.innerHeight < 760 ? 56 : 72;

const CSS = `
/* ── 11. 12. 2026: brána AINUBIS + počty + rýchly zápis — materiál z heroflowu, nové sú len rozloženia ── */
.ob-sign2 { width:min(32vw,130px); height:auto; justify-self:center; filter:drop-shadow(0 6px 10px rgba(60,40,10,.22)); }
.ob-choice, .ob-nodog { display:flex; flex-direction:column; gap:14px; width:100%; max-width:520px; margin-top:8px; align-items:stretch; }
.ob-nodog { align-items:center; }
/* Krajný odznak posuvníka: miesto ostáva (koľaj sa nehýbe), obrázok len zmizne. */
.ob-slide .end.is-gone { visibility:hidden; }
/* ── kolo 9 (11. 12.): krok 2 vzdušne — tri dlaždice s číslom + doska SLUŽOBNÍKA ── */
.ob-qs { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; width:100%; max-width:560px; }
.ob-q { display:flex; flex-direction:column; align-items:center; gap:6px; padding:10px 6px 14px; border-radius:16px;
  background:linear-gradient(180deg,#FFFDF7,#F6EAD0); border:2px solid rgba(179,130,45,.45); transition:opacity .2s; }
.ob-q > img { width:52px; height:52px; object-fit:contain; }
.ob-q > img[src*='/rank/'] { scale:1.35; }
.ob-q .q { font-family:'Space Grotesk',sans-serif; font-size:14px; font-weight:600; line-height:1.2; text-align:center; color:#2B2013; }
.ob-q.is-off { opacity:.4; pointer-events:none; }
html .hf-pale .ob-q select { height:46px !important; border:2.5px solid #2B2116 !important; border-radius:12px !important; background:linear-gradient(180deg,#fff,#F7EBCF) !important;
  box-shadow:inset 0 2px 0 rgba(255,255,255,.55), 0 4px 0 #B3822D !important; font-size:18px !important; }
.ob-hello > .ob-tick { margin:2px 0 0; }
@media (max-height:760px) { .ob-q { padding:8px 6px 12px; } .ob-q > img { width:44px; height:44px; } .ob-gap { height:12px; } .ob-servant { padding:8px 14px !important; } }
.ob-servant .top { display:flex; align-items:center; gap:14px; }
.ob-servant { flex-direction:column; align-items:stretch !important; max-width:560px; }
.ob-servant .ob-slide { margin-top:2px; }
.ob-servant.is-wait .top { opacity:.55; }
/* ── krok „Čo ťa zaujíma" (12. 12.): 2 stĺpce, PC 5 — dlaždica .hf-pick, ikonka + názov ── */
.ob-needs { display:grid; grid-template-columns:repeat(2,1fr); gap:8px; width:100%; max-width:560px; }
@media (min-width:768px) { .ob-needs { grid-template-columns:repeat(5,1fr); gap:10px; } html .hf-pale .ob-need { flex-direction:column; text-align:center; min-height:112px; } .ob-need img { width:44px !important; height:44px !important; } }
html .hf-pale .ob-need { padding:6px 10px; gap:8px; min-height:54px; justify-content:flex-start; }
.ob-need img { flex:none; width:34px; height:34px; object-fit:contain; }
.ob-need .tx { text-transform:none !important; letter-spacing:0 !important; font-size:13px; line-height:1.15; color:#2B2013; font-weight:600; }
.ob-need.is-off { opacity:.4; }
/* ── kolo 8 (11. 12.): čo pre teba znamená pes ── */
.ob-rowic { flex:none; width:30px; height:30px; object-fit:contain; margin-right:-2px; }
.ob-bonds { display:flex; flex-direction:column; gap:8px; width:100%; max-width:560px; }
.ob-bondgrid { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; width:100%; }
html .hf-pale .ob-bond { flex-direction:column; justify-content:center; gap:2px; padding:8px 6px; text-align:center; min-height:96px; }
.ob-bond .tx { display:flex; flex-direction:column; align-items:center; gap:1px; text-transform:none !important; letter-spacing:0 !important; }
.ob-bond img { flex:none; width:44px; height:44px; object-fit:contain; }
html .hf-pale .ob-bond .tx b { font-family:'LT Museum','Cinzel',serif !important; font-weight:700; font-size:clamp(14px,4vw,18px); line-height:1.1; color:#2B2013; text-transform:none; letter-spacing:0; }
.ob-bondwhy { margin:0; min-height:38px; text-align:center; font-family:'Space Grotesk',sans-serif; font-size:14px; line-height:1.4; color:#2B2013; }
.ob-bondwhy.is-hint { color:rgba(43,32,19,.55); }
.ob-stray { width:100%; display:flex; align-items:center; gap:12px; padding:8px 12px; text-align:left; }
.ob-stray img { flex:none; width:48px; height:48px; object-fit:contain; }
.ob-stray .tx { display:flex; flex-direction:column; gap:3px; min-width:0; text-transform:none !important; letter-spacing:0 !important; }
.ob-stray .hd { display:flex; align-items:baseline; gap:8px; justify-content:space-between; }
html .hf-pale .ob-stray .hd b { font-family:'LT Museum','Cinzel',serif !important; font-weight:700; font-size:18px; line-height:1.1; color:#2B2013; }
.ob-bond .pct, .ob-stray .pct { flex:none; font-family:'Space Grotesk',sans-serif; font-weight:700; font-size:15px; color:#1D4F8A; }
html .hf-pale .ob-stray small { font-size:12.5px !important; line-height:1.3; color:rgba(43,32,19,.8); font-weight:400; }
/* Plot twist: nevoliteľná doska — červený tón ako zákaz na bráne, tá istá geometria ako voľba. */
.ob-stray { border-radius:12px; border:2.5px dashed #B25640; background:rgba(178,86,64,.08); }
.ob-stray .pct { color:#B23A2E; font-size:18px; }
/* ── kolo 7 (11. 12.) ── */
.ob-tick { display:inline-flex; align-items:center; gap:8px; margin-left:6px; padding:0; border:0; background:none; cursor:pointer; min-width:0; }
.ob-tick .box { flex:none; width:28px; height:28px; border-radius:8px; border:2.5px solid #2B2116; background:#FFFDF7; display:grid; place-items:center; box-shadow:0 3px 0 #B3822D; transition:background .15s; }
.ob-tick .box svg { width:18px; height:18px; opacity:0; transition:opacity .15s; }
.ob-tick.on .box { background:linear-gradient(180deg,#26619C,#0A1A4A); }
.ob-tick.on .box svg { opacity:1; }
html .hf-pale .ob-tick .lbl { font-size:15px !important; white-space:nowrap; color:#2B2013; }
.ob-head { margin-bottom:4px; }
html .hf-pale .ob-name { text-transform:uppercase; letter-spacing:.06em; }
html .hf-pale .ob-dogchip, html .hf-pale .ob-dogchip button { text-transform:uppercase !important; letter-spacing:.04em; }
.ob-dogchip .nm { display:inline-flex !important; align-items:center; gap:6px; white-space:nowrap; }
.ob-dogchip img { flex:none; width:22px; height:22px; object-fit:contain; }
.ob-dogchip.is-empty { border-color:#B25640 !important; color:#8E2E1E !important; background:rgba(178,86,64,.10) !important; }
.ob-dogchip.is-part { border-color:#D98A1F !important; color:#8A5208 !important; background:rgba(217,138,31,.12) !important; }
.ob-dogchip.on { box-shadow:0 0 0 3px rgba(38,97,156,.35) !important; }
.ob-later { margin:0; text-align:center; font-family:'Space Grotesk',sans-serif; font-size:13px; color:rgba(43,32,19,.7); }
/* Druhá voľba = appkové tlačidlo .pk-b3--paper (papyrus3d.ts), len šírka a výška CTA. */
.ob-ghost { width:100%; height:40px; font-size:18px; letter-spacing:.04em; text-transform:uppercase; }
html .hf-pale .ob-sub b { font-weight:800 !important; color:#1E150B; }
.ob-plate { gap:8px; text-align:left; }
.ob-line { display:flex; align-items:center; gap:10px; width:100%; font-family:'Space Grotesk',sans-serif; font-size:16px; color:rgba(43,32,19,.9); flex-wrap:wrap; }
.ob-yv { margin-left:auto; color:#1D4F8A; font-size:20px; }
.ob-slide { display:flex; align-items:center; gap:10px; width:100%; }
.ob-slide .end { flex:none; width:44px; height:44px; object-fit:contain; }
.ob-slide .trk { position:relative; flex:1; height:44px; }
.ob-slide .trk::before { content:''; position:absolute; left:0; right:0; top:50%; height:10px; transform:translateY(-50%); border-radius:999px;
  background:#FFFDF7; border:2px solid rgba(179,130,45,.55); }
.ob-slide .fill { position:absolute; left:0; top:50%; height:10px; width:var(--p); transform:translateY(-50%); border-radius:999px; background:linear-gradient(90deg,#26619C,#1D4F8A); }
.ob-slide .thumb, .ob-slide .knob { position:absolute; top:50%; left:var(--p); transform:translate(-50%,-50%); pointer-events:none; }
.ob-slide .thumb { width:56px; height:56px; object-fit:contain; filter:drop-shadow(0 3px 5px rgba(60,40,10,.3)); }
.ob-slide .knob { width:26px; height:26px; border-radius:999px; background:linear-gradient(180deg,#26619C,#16307A); border:3px solid #FFFDF7; box-shadow:0 0 0 2px rgba(179,130,45,.6); }
.ob-slide input { position:absolute; inset:0; width:100%; height:100%; margin:0; opacity:0; cursor:pointer; }
/* Vysvetlivka SLUŽOBNÍKA — papyrusová doska so zlatým rámom, veľký odznak (Matej 11. 12.: *„krajšie, viac v brande, výraznejšia, aj ikonka veľká"*). */
.ob-servant { display:flex; align-items:center; gap:14px; width:100%; padding:12px 14px; border-radius:14px; text-align:left;
  background:linear-gradient(135deg,#FBF5E6 0%,#F2E2BD 100%); border:2px solid #C99A3F;
  box-shadow:inset 0 0 0 3px rgba(255,252,240,.7), 0 4px 0 rgba(150,108,40,.35); }
.ob-servant .top > img { flex:none; width:68px; height:68px; object-fit:contain; scale:1.3; filter:drop-shadow(0 0 14px rgba(201,154,63,.55)); }
.ob-servant .lbl { margin:0; font-family:'Space Grotesk',sans-serif; font-weight:600; font-size:10px; letter-spacing:.26em; text-transform:uppercase; color:#8A6420; }
html .hf-pale .ob-servant .nm { margin:2px 0 4px; font-family:'LT Museum','Cinzel',serif !important; font-weight:700; font-size:22px; line-height:1.1; color:#2B2013; }
.ob-servant .tx { margin:0; font-family:'Space Grotesk',sans-serif; font-size:14px; line-height:1.4; color:rgba(43,32,19,.88); }
/* Brána: dve klikateľné dlaždice pod sebou — značka + popis. */
.ob-door { width:100%; min-height:132px; gap:18px; padding:10px 18px; }
.ob-door img { flex:none; width:116px; height:116px; object-fit:contain; }
html .hf-pale .ob-door .tx b { font-size:26px !important; }
@media (max-height:720px) and (max-width:767px) { .ob-door { min-height:108px; } .ob-door img { width:92px; height:92px; } }
@media (min-width:768px) { .ob-door { min-height:156px; } .ob-door img { width:140px; height:140px; } html .hf-pale .hf-pale .ob-door .tx b, html body .hf-pale .ob-door .tx b { font-size:30px !important; } }
.ob-door .tx { display:flex; flex-direction:column; gap:2px; text-transform:none !important; letter-spacing:0 !important; }
html .hf-pale .ob-door .tx b { font-family:'LT Museum','Cinzel',serif !important; font-weight:700; white-space:nowrap; line-height:1.1; color:#2B2013; }
.ob-door .tx small { font-family:'Space Grotesk',sans-serif; font-size:14px; font-weight:600; white-space:nowrap; }
.ob-door.ok .tx small { color:#2E7D3F; }
.ob-door.no .tx small { color:#B23A2E; }
/* Medzera medzi textom AINUBISA a klikacím obsahom (Matej 11. 12.). */
.ob-gap { display:block; flex:none; height:20px; }
.ob-line { flex-wrap:nowrap; }
.ob-line > span { white-space:nowrap; }
/* Prvý pes: holé zaškrtnutie v riadku, BEZ bloku (Matej 11. 12.) — blok patrí roletám s číslom. */
html .hf-pale .ob-first { width:auto; flex:1 1 auto; min-width:0; margin-left:4px; padding:0; border:0 !important; background:none !important; box-shadow:none !important; }
html .hf-pale .ob-first .lbl { font-size:14px !important; line-height:1.2; white-space:normal; }
/* Roleta s číslom = blok ako pole formulára v šate P3D (tmavý lem + zlatý spodok). */
html .hf-pale .ob-line select { height:46px !important; border:2.5px solid #2B2116 !important; border-radius:12px !important; background:linear-gradient(180deg,#fff,#F7EBCF) !important;
  box-shadow:inset 0 2px 0 rgba(255,255,255,.55), 0 4px 0 #B3822D !important; font-size:17px !important; }
.ob-servant .lvl { display:inline-block; vertical-align:middle; margin-left:6px; padding:3px 9px; border-radius:999px; font-family:'Space Grotesk',sans-serif; font-size:12px; font-weight:700; letter-spacing:.08em; color:#EFD79A; background:linear-gradient(180deg,#26619C,#0A1A4A); }
.ob-dogchip { display:inline-flex !important; align-items:center; gap:4px; padding-right:4px; }
.ob-dogchip button { background:none; border:0; padding:0; font:inherit; color:inherit; cursor:pointer; }
.ob-dogchip .x { width:22px; height:22px; border-radius:999px; font-size:16px; line-height:1; opacity:.6; }
.ob-dogchip .x:hover { opacity:1; background:rgba(178,86,64,.15); }
.ob-who { display:flex; gap:12px; width:100%; align-items:center; }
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
.ob-photo { flex:none; width:80px; height:80px; border-radius:999px; border:2.5px dashed #1D4F8A; background:#FFFDF7 center/cover no-repeat; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; font-size:11px; line-height:1.1; padding:4px; font-weight:600; color:#1D4F8A; text-align:center; cursor:pointer; }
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
/* ── JEDNA HLAVIČKA (12. 12.): tá istá veľkosť AINUBISA, tá istá výška nadpisu, podnadpis drží dva riadky ── */
/* Šat P3D centruje prvé dieťa (.hf-stage:not(.wl-page) > :first-child) — vstup drží hlavičku HORE. */
html body .hf-stage.ob-top-stage > * { margin-top:0 !important; }
.ob-top { display:flex; flex-direction:column; align-items:center; gap:8px; width:100%; text-align:center; flex:none; }
.ob-top .ob-sub { min-height:calc(2 * 1.45em); line-height:1.45; }
.ob-hello { gap:12px !important; }
/* Nízke okno (iPhone SE, PC 724 px): hlavička sa stiahne, ale ZASE ROVNAKO na všetkých krokoch. */
@media (max-height:760px) { .ob-top { gap:4px; } .ob-top .ob-h1 { font-size:24px; } .ob-top .ob-sub { font-size:15px; } .ob-top .ob-gap { height:4px; }
  .ob-servant .tx { display:none; } }
@media (max-height:760px) and (min-width:768px) { .ob-door { min-height:128px; } .ob-door img { width:112px; height:112px; } }
/* Uvítanie na celú obrazovku (šat heroflowu) — bez bloku, tlačidlo v doku. */
.ob-hello { display:flex; flex-direction:column; align-items:center; gap:8px; width:100%; text-align:center; }
/* stage má vlastný spodný vzduch pre dok (104 px) */
.ob-h1 { font-family:'LT Museum','Cinzel',serif; font-weight:700; font-size:28px; line-height:1.1; color:#2B2013; margin:4px 0 0; }
.ob-sub { font-size:16px; color:rgba(43,32,19,.8); margin:0; max-width:440px; }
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
  const [noDog, setNoDog] = useState(false);
  /** Psi z odpovede `app-login verify` — čísla sa prideľujú až po overení kódu (12. 12. 2026). */
  const [numbered, setNumbered] = useState<PubDog[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const tx = (k: string, f: string, v?: Record<string, string>) => {
    const out = t(`onboard.${k}`, v);
    return out === `onboard.${k}` ? f.replace(/\{(\w+)\}/g, (_, n) => v?.[n] ?? '') : out;
  };

  useEffect(() => { setErr(null); window.scrollTo(0, 0); }, [step]);
  // Záchrana neznámeho e-mailu z appky (`/join/hello?email=…`): predvyplní krok „you“.
  useEffect(() => {
    const m = (new URLSearchParams(window.location.search).get('email') || '').trim();
    if (m && EMAIL_RE.test(m.toLowerCase()) && !useDogyptStore.getState().email) useDogyptStore.getState().setEmail(m);
  }, []);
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
    // Matej 11. 12.: *„pri rýchlom zápise sa ukážu presne políčka, ktoré vyberie v Tvoji psi"* — karty = počty.
    // Vyplnení ďalší psi ostávajú, prázdni sa dorovnajú na počet (živí → živá legenda, zosnulí → psí anjel).
    const want = { alive: Math.max(0, onb.now - (onb.now > 0 ? 1 : 0)), deceased: Math.max(0, onb.passed - (onb.now > 0 ? 0 : 1)) };
    const extras = [...st.extraDogs];
    for (const life of ['alive', 'deceased'] as const) {
      const mine = extras.filter((d) => d.lifeStatus === life);
      const cap = Math.min(want[life], MAX_EXTRA);
      for (let i = mine.length; i < cap; i++) extras.push({ ...newExtraDog(), lifeStatus: life });
      const empty = mine.filter((d) => !d.name && !d.photoUrl).reverse();
      for (let i = 0; i < mine.length - cap && i < empty.length; i++) extras.splice(extras.indexOf(empty[i]), 1);
    }
    st.setExtraDogs(extras);
    setActive(MAIN_DOG_ID);
    track('onboard_count', { now: onb.now, passed: onb.passed, first: onb.first, years: onb.years });
    go('dogs');
  };
  const removeDog = (key: string) => {
    const st = useDogyptStore.getState();
    st.setExtraDogs(st.extraDogs.filter((d) => d.id !== key));
    if (active === key) setActive(MAIN_DOG_ID);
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
    if (onb.rejected?.includes(active)) setOnb({ rejected: onb.rejected.filter((k) => k !== active) });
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
    // Po overení kódu ide do profilu (`human.dogsPending`) — appka podľa neho pripomenie psov, ktorí čakajú na zápis.
    const kept = cards.filter((c) => c.key === MAIN_DOG_ID || done.includes(c.key));
    const angels = kept.filter((c) => c.life === 'deceased').length;
    setOnb({ pending: { alive: Math.max(0, onb.now - (kept.length - angels)), angels: Math.max(0, onb.passed - angels) } } as Partial<Onb>);
    if (onb.recheck) { void register(); return; }
    go('bond');
  };

  // ── ŠTÍT → zápis + kód ──
  const register = async () => {
    if (busy) return;
    setBusy(true); setErr(null);
    const r = await registerFreeInApp(lang, { onboard: true });
    setBusy(false);
    // AINUBIS fotku zamietol ⇒ späť na fotku toho psa, ďalej to nepustí (Matej 11. 12. 2026).
    if (!r.ok && r.error === 'rejected' && r.rejected?.length) {
      setOnb({ rejected: r.rejected, recheck: true });
      setActive(r.rejected[0]);
      track('onboard_photo_rejected', { dogs: r.rejected.length });
      go('dogs');
      return;
    }
    if (!r.ok) {
      setErr(r.error === 'email' ? tx('errEmail', 'Check your e-mail address.') : r.error === 'photo' ? tx('errPhoto', 'The photo is still uploading. Try again in a moment.') : tx('errSave', 'Something went wrong. Try again.'));
      return;
    }
    setOnb({ rejected: [], recheck: false });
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
      await saveHuman({ dogBond: onb.bond || undefined, needs: onb.needs.length ? onb.needs : undefined, yearsWithDogs: onb.years, ...(onb.pending ? { dogsPending: onb.pending } : {}) }).catch(() => null);
      track('onboard_verified');
      // Čísla pridelil server až teraz (verify → `dogs`). Chýba/prázdne = fotka ešte čaká, ukážeme text bez čísla.
      const got = (Array.isArray(data.dogs) ? (data.dogs as PubDog[]) : []).filter((d) => d && d.n != null).sort((a, b) => a.n - b.n);
      setNumbered(got);
      // V appke sa nekončí na webe: relácia je uložená, ďalej rovnako ako po prihlásení (pravidlá → povolenia → DOMOV) — to vie `AppEntry`.
      if (IS_APP) {
        try { localStorage.removeItem(ONB_KEY); } catch { /* */ }
        useDogyptStore.getState().reset(); clearFlowDraft();
        window.location.replace('/login?app=1&joined=1');
        return;
      }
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
  /** Psi, ktorých fotku AINUBIS zamietol a človek ju ešte nevymenil (zmazaný pes sa nepočíta). */
  const rejectedNow = (onb.rejected || []).filter((k) => cards.some((c) => c.key === k));

  /** JEDNA HLAVIČKA pre každý krok (Matej 12. 12.: *„ikonky budú tých istých rozmerov a obsahy budú v tých istých
   *  výškach a pozíciách… aby človek mal pocit, že je to jeden koncept"*). AINUBIS má všade tú istú veľkosť,
   *  podnadpis drží miesto na dva riadky, obsah začína v tej istej výške (stage je zarovnaný hore, `.ob-top-stage`). */
  const head = (key: string, title: string, sub: string, vars: Record<string, string> = {}) => (
    <div className="ob-top">
      <FlowMedallion src={ainubisHead} size={MEDAL} className="hf-medal" />
      <h1 className="ob-h1">{tx(`${key}.title`, title, { dog: dogName, ...vars })}</h1>
      <p className="ob-sub" dangerouslySetInnerHTML={{ __html: tx(`${key}.sub`, sub, { dog: dogName, ...vars }) }} />
      {/* Medzera medzi textom AINUBISA a klikacím obsahom (Matej 11. 12.) — prvok, lebo šat P3D nuluje okraje. */}
      <span className="ob-gap" aria-hidden />
    </div>
  );
  const num = (max: number) => Array.from({ length: max + 1 }, (_, i) => ({ value: i, label: i === max ? `${i}+` : String(i) }));

  let body: JSX.Element;
  if (step === 'hello') {
    // UVÍTANIE v3 (Matej 11. 12.): AINUBIS strážca, dve nálepky (pár s psom na vodítku v zelenom kruhu /
    // pár s prázdnym vodítkom v zákaze), dve voľby pod sebou namiesto tlačidla v doku.
    body = (
      <div className="ob-hello">
        {head('hello', 'Hello, human.', 'I am <b>AINUBIS</b>, the digital guide and guardian of DOGYPT. The first rule of entry: <b>no entry without a dog.</b>')}
        {noDog ? (
          <div className="ob-nodog">
            <p className="ob-sub">{tx('hello.noDog', 'A rule is a rule. The day a dog comes into your life, the gate opens. Until then you can look at the wall of dogs.')}</p>
            <button type="button" className="hf-cta" onClick={() => navigate('/')}>{tx('hello.wall', 'See the wall')}</button>
            <button type="button" className="hf-skip" onClick={() => setNoDog(false)}>{tx('hello.back', 'Wait, I do have a dog')}</button>
          </div>
        ) : (
          // Matej 11. 12.: *„obrázky by mali byť v jednotlivých CTA = klikateľné bloky obrázok + popis"* —
          // dlaždica `.hf-pick` (materiál voľby z heroflowu), značka = dopravná (biely kruh, zelený/červený lem).
          <div className="ob-choice">
            <button type="button" className="hf-pick is-pale ob-door ok" onClick={() => { track('onboard_hello', { dog: true }); go('count'); }}>
              <img src="/icons/sys/brana-so-psom.webp" alt="" />
              <span className="tx"><b>{tx('hello.yes', 'I have a dog')}</b><small>{tx('hello.ok', 'Entry allowed')}</small></span>
            </button>
            <button type="button" className="hf-pick is-pale ob-door no" onClick={() => { track('onboard_hello', { dog: false }); setNoDog(true); }}>
              <img src="/icons/sys/brana-bez-psa.webp" alt="" />
              <span className="tx"><b>{tx('hello.nope', 'I have no dog')}</b><small>{tx('hello.no', 'No entry')}</small></span>
            </button>
          </div>
        )}
      </div>
    );
  } else if (step === 'count') {
    // Matej 11. 12.: *„budú len 3 riadky… doplň číslo (dopísať alebo drop), nie posuvník… ak dá 1 psa, vyjde
    // checkmark prvý pes… posledný môže byť slajder krajší v brande, na začiatku a konci ikonka hovienka (služobník)"*.
    const y = onb.years;
    const tier = servantTier(y);
    const pct = (Math.min(y, YEARS_MAX) / YEARS_MAX) * 100;
    // Kolo 9 (Matej 11. 12.: *„všetko na sebe natlačené a malinké… aby to vyzeralo ľahko a jednoducho"*): DVE skupiny —
    // tri rovnaké dlaždice s číslom (ikonka · otázka · roleta) a pod nimi doska SLUŽOBNÍKA s posuvníkom.
    const yearOpts = [...(onb.yearsSet ? [] : [{ value: '', label: '—' }]), ...Array.from({ length: YEARS_SELECT + 1 }, (_, i) => ({ value: i, label: String(i) }))];
    body = (
      <div className="ob-hello has-dock">
        {head('count', 'Your dogs', 'How many dogs do you have today, and how many were there in your life?')}
        <div className="ob-qs">
          <div className="ob-q">
            <img src="/icons/sys/zivuca-legenda.webp" alt="" />
            <span className="q">{tx('count.qNow', 'Dogs today')}</span>
            <PaleSelect width={92} value={onb.now} ariaLabel={tx('count.qNow', 'Dogs today')} options={num(10)}
              onChange={(v) => setOnb({ now: +v, ...(+v !== 1 ? { first: false } : {}) })} />
          </div>
          <div className={`ob-q${onb.first ? ' is-off' : ''}`}>
            <img src="/icons/sys/psi-anjel.webp" alt="" />
            <span className="q">{tx('count.qPassed', 'Dogs before')}</span>
            <PaleSelect width={92} value={onb.first ? 0 : onb.passed} ariaLabel={tx('count.qPassed', 'Dogs before')} options={num(20)}
              onChange={(v) => setOnb({ passed: +v, ...(+v > 0 ? { first: false } : {}) })} />
          </div>
          <div className="ob-q">
            <img src={`/icons/pack/rank/servant-${onb.yearsSet ? tier : 0}.webp`} alt="" />
            <span className="q">{tx('count.qYears', 'Years with dogs')}</span>
            <PaleSelect width={92} value={onb.yearsSet ? y : ''} ariaLabel={tx('count.qYears', 'Years with dogs')} options={yearOpts}
              onChange={(v) => v !== '' && setOnb({ years: +v, yearsSet: true })} />
          </div>
        </div>
        {/* Prvý pes v živote dáva zmysel LEN pri jedinom psovi a nule psov predtým (Matej: *„ako môže byť prvý, keď predtým už mal?"*). */}
        {onb.now === 1 && onb.passed === 0 && (
          <button type="button" className={`ob-tick${onb.first ? ' on' : ''}`} aria-pressed={onb.first} onClick={() => setOnb({ first: !onb.first, passed: 0 })}>
            <span className="box"><svg viewBox="0 0 24 24" fill="none" stroke="#F4ECD6" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12.5 L9.5 18 L20 6" /></svg></span>
            <span className="lbl">{tx('count.firstShort', 'My first dog')}</span>
          </button>
        )}
        {/* Roleta rokov ide do 80, posuvník končí pri svetle (40) — to isté číslo. */}
        <div className={`ob-servant${onb.yearsSet ? '' : ' is-wait'}`}>
          <div className="top">
            <img src={`/icons/pack/rank/servant-${onb.yearsSet ? tier : 0}.webp`} alt="" />
            <div>
              <p className="lbl">{tx('count.servantLabel', 'Servant badge')}</p>
              <h3 className="nm">{tx('count.servantTitle', 'SERVANT')} <span className="lvl">LVL {onb.yearsSet ? y : '?'}</span></h3>
              <p className="tx">{tx('count.servantWhy', 'This badge cannot be won, you have to earn it. It grows with every year you have lived with a dog. Every poop COUNTS!')}</p>
            </div>
          </div>
          <div className="ob-slide">
            {/* Krajný odznak zmizne, keď na ňom stojí jazdec (Matej 11. 12.: *„aby neboli dva vedľa seba"*). */}
            <img className={`end${onb.yearsSet && tier === 0 ? ' is-gone' : ''}`} src="/icons/pack/rank/servant-0.webp" alt="" />
            <div className="trk" style={{ ['--p' as string]: `${pct}%` }}>
              <span className="fill" />
              {onb.yearsSet ? <img className="thumb" src={`/icons/pack/rank/servant-${tier}.webp`} alt="" /> : <span className="knob" />}
              <input type="range" min={0} max={YEARS_MAX} value={Math.min(y, YEARS_MAX)} aria-label={tx('count.qYears', 'Years with dogs')}
                onChange={(e) => setOnb({ years: +e.target.value, yearsSet: true })} />
            </div>
            <img className={`end${onb.yearsSet && tier === S_FROM.length - 1 ? ' is-gone' : ''}`} src="/icons/pack/rank/servant-7.webp" alt="" />
          </div>
        </div>
        <button type="button" className="hf-cta hf-dock" disabled={onb.now + onb.passed < 1 || !onb.yearsSet} onClick={toDogs}>{tx('continue', 'Continue')}</button>
      </div>
    );
  } else if (step === 'dogs') {
    // Matej 11. 12. (kolo 8): *„možnosť pridať psa daj preč… pilsy podľa počtu hneď"* — karty určuje krok 2, „+" nie je.
    // Matej 11. 12. (kolo 6): *„rýchly zápis skonsolidovať a uzavrieť… bez plemena a siluety, iba foto, meno a
    // narodenie… pri zomrelých len meno a foto… snažíme sa, aby bol onboarding rýchly"*. Plemeno a siluetu
    // doplní heroflow/krst (pes ostáva NEZAPEČATENÝ, server to pustí — povinná je len fotka).
    body = (<>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      {/* AINUBIS v strede ako na predchádzajúcich obrazovkách (Matej 11. 12.: *„bublinku daj preč, nech je to konzistentné"*). */}
      {head('dogs', 'Quick entry', 'Your dogs are ready below. One is enough, the rest can wait for the app.')}
      <div className="hf-block hf-carved pt-stack ob-dogs"><span className="hf-carved-rim" aria-hidden /><div className="hf-plate">
        {cards.length > 1 && <Scroller rowClass="pt-cats" measureKey={`${active}|${cards.length}`} centerSel=".pt-chip.on">
          {cards.map((c, i) => (
            <span key={c.key} className={`pt-chip ob-dogchip is-${rejectedNow.includes(c.key) ? 'empty' : cardState(c)}${c.key === active ? ' on' : ''}`}>
              <button type="button" className="nm" onClick={() => setActive(c.key)}>
                <img src={c.life === 'deceased' ? '/icons/sys/psi-anjel.webp' : '/icons/sys/zivuca-legenda.webp'} alt="" />
                {c.name || tx('dogN', 'Dog {n}', { n: String(i + 1) })}
              </button>
              {/* Ďalšieho psa sa dá zmazať (Matej: *„pri + psoch sa nedajú zmazať, ak by niekto omylom klikol"*). Prvý pes nie. */}
              {c.key !== MAIN_DOG_ID && <button type="button" className="x" aria-label={tx('removeDog', 'Remove')} onClick={() => removeDog(c.key)}><HandTrash size={12} /></button>}
            </span>
          ))}
        </Scroller>}
        <div className="ob-who">
          <button type="button" className={`ob-photo${cur.photo ? ' has' : ''}`} style={cur.photo ? { backgroundImage: `url(${cur.photo})` } : undefined}
            onClick={() => { if (fileRef.current) { fileRef.current.value = ''; fileRef.current.click(); } }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) takeFile(f); }}>
            {!cur.photo && <><img src="/icons/sys/foto.webp" alt="" /><span>{tx('photo', 'Add a photo')}</span></>}
          </button>
          <input className="hf-field ob-name" style={{ flex: 1 }} placeholder={tx('name', 'Name')} value={cur.name} maxLength={60}
            onChange={(e) => patchCard(cur.key, { name: e.target.value })} />
        </div>
        {/* Psí anjel má narodenie AJ úmrtie (Matej 11. 12.), obe nepovinné; živý pes narodenie povinne. */}
        {(() => {
          const dd = (v: string, key: string, onPick: (iso: string) => void) => {
            const [yy, m, d] = (v || '').split('-').map(Number);
            return <DateDropdowns key={key} day={d || 1} month={m || 1} year={yy || new Date().getFullYear()} empty={!v}
              emptyLabels={{ day: t('heroglyph.flow.dogs.phDay'), month: t('heroglyph.flow.dogs.phMonth'), year: t('heroglyph.flow.dogs.phYear') }}
              minYear={new Date().getFullYear() - 40} maxYear={new Date().getFullYear()} maxDate={new Date()} skin="pale"
              onChange={(d2, m2, y2) => onPick(`${y2}-${String(m2).padStart(2, '0')}-${String(d2).padStart(2, '0')}`)} />;
          };
          return (<>
            <p className="hf-legend">{tx('born', 'Born')}</p>
            {dd(cur.birthday, `b-${cur.key}`, (iso) => patchCard(cur.key, { birthday: iso }))}
            {cur.life === 'deceased' && (<>
              <p className="hf-legend">{tx('died', 'Crossed the rainbow bridge')}</p>
              {dd(cur.death, `d-${cur.key}`, (iso) => patchCard(cur.key, { death: iso }))}
            </>)}
          </>);
        })()}
        {cardDone(main) && cards.some((c) => !cardDone(c)) && <p className="ob-later">{tx('laterNote', 'The others you can fill in later in the app.')}</p>}
        {rejectedNow.includes(cur.key) && <p className="ob-err">{tx('rejected', 'AINUBIS did not accept this photo. Upload one where {dog} is clearly visible.', { dog: cur.name || tx('yourDog', 'your dog') })}</p>}
        {err && <p className="ob-err">{err}</p>}
        <button type="button" className="hf-cta hf-dock" disabled={!cardDone(main) || busy || rejectedNow.length > 0} onClick={toYou}>
          {busy ? tx('checking', 'AINUBIS is checking the photos…') : onb.recheck ? tx('recheck', 'Check again') : tx('continue', 'Continue')}
        </button>
      </div></div>
    </>);
  } else if (step === 'bond') {
    // Matej 11. 12.: *„čo pre teba znamená pes… zaujímavejšie, vysvetľovacia veta… % populácie… plot twist psy bez
    // rodiny… a až po tomto dáme meno a email"*. Tri voľby + nevoliteľná doska 70 % (misia DOGYPTU).
    body = (
      <div className="ob-hello has-dock">
        {head('bond', 'What does a dog mean to you?', 'Pick the one closest to you. The numbers show how dogs live around the world.')}
        <div className="ob-bonds">
          {/* 2×2 mriežka: ikonka · názov · % — vysvetlenie len pri VYBRANEJ voľbe (päť kariet s textom sa do mobilu nezmestí). */}
          <div className="ob-bondgrid">{BONDS.map((b) => (
            <button key={b.id} type="button" className={`hf-pick is-pale ob-bond${onb.bond === b.id ? ' on' : ''}`} aria-pressed={onb.bond === b.id} onClick={() => setOnb({ bond: b.id })}>
              <img src={b.icon} alt="" />
              <span className="tx"><b>{tx(`bond.${b.id}`, b.id)}</b><span className="pct">≈ {b.pct} %</span></span>
            </button>
          ))}</div>
          <p className={`ob-bondwhy${onb.bond ? '' : ' is-hint'}`}>{onb.bond ? tx(`bond.${onb.bond}Why`, '') : tx('bond.pick', 'Tap the one that fits you.')}</p>
          <div className="ob-stray" role="note">
            <img src="/icons/sys/onb-bez-rodiny.webp" alt="" />
            <span className="tx">
              <span className="hd"><b>{tx('bond.stray', 'Dogs without a family')}</b><span className="pct">≈ {STRAY_PCT} %</span></span>
              <small>{tx('bond.strayWhy', 'There are about a billion dogs in the world. Roughly 700 million of them have no family and no care, and many suffer. The task of DOGYPT is to bring this number down: to make life with a dog a trend everyone wants to join.')}</small>
            </span>
          </div>
        </div>
        <button type="button" className="hf-cta hf-dock" disabled={!onb.bond} onClick={() => { track('onboard_bond', { bond: onb.bond }); go('needs'); }}>{tx('continue', 'Continue')}</button>
      </div>
    );
  } else if (step === 'needs') {
    // Čo ťa zaujíma (12. 12. 2026): multi-výber, najviac 3; pokračovať sa dá s aspoň jednou voľbou.
    const picked = onb.needs;
    const toggle = (id: string) => setOnb({ needs: picked.includes(id) ? picked.filter((x) => x !== id) : picked.length < NEEDS_MAX ? [...picked, id] : picked });
    body = (
      <div className="ob-hello has-dock">
        {head('needs', 'What are you into?', 'Pick up to three. AINUBIS will guide you and write to you based on them.')}
        <div className="ob-needs">{NEEDS.map((n) => {
          const on = picked.includes(n.id);
          return (
            <button key={n.id} type="button" className={`hf-pick is-pale ob-need${on ? ' on' : ''}${!on && picked.length >= NEEDS_MAX ? ' is-off' : ''}`} aria-pressed={on} onClick={() => toggle(n.id)}>
              <img src={n.icon} alt="" />
              <span className="tx">{tx(`needs.${n.id}`, n.id)}</span>
            </button>
          );
        })}</div>
        <p className="ob-later">{picked.length}/{NEEDS_MAX}</p>
        <button type="button" className="hf-cta hf-dock" disabled={picked.length < 1} onClick={() => { track('onboard_needs', { needs: picked }); go('you'); }}>{tx('continue', 'Continue')}</button>
      </div>
    );
  } else if (step === 'you') {
    const ok = !!s.ownerName.trim() && EMAIL_RE.test(s.email.trim().toLowerCase());
    body = (
      <div className="ob-hello has-dock">
        {head('you', 'And who are you?', 'Your name and e-mail. We send the code for the app there.')}
        <div className="hf-block hf-carved"><span className="hf-carved-rim" aria-hidden /><div className="hf-plate">
          <input className="hf-field" placeholder={tx('yourName', 'Your name')} value={s.ownerName} maxLength={60} onChange={(e) => s.setOwnerName(e.target.value)} />
          <input className="hf-field" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" placeholder={tx('email', 'E-mail')} value={s.email} onChange={(e) => s.setEmail(e.target.value.trim())} />
        </div></div>
        <button type="button" className="hf-cta hf-dock" disabled={!ok} onClick={() => go('badge')}>{tx('continue', 'Continue')}</button>
      </div>
    );
  } else if (step === 'badge') {
    const y = onb.years;
    body = (
      <div className="ob-hello has-dock">
        {head('badge', 'Your first badge', 'You earned it with the years you have lived with dogs.')}
        <img className="ob-shield" src={`/icons/pack/rank/servant-${servantTier(y)}.webp`} alt="" />
        <p className="ob-big">{y < 1 ? tx('badge.apprentice', 'Apprentice') : tx('badge.servant', 'Servant · {n}', { n: String(y) })}</p>
        <p className="ob-sub">
          {tx(`badge.bond.${onb.bond || 'family'}`, '')} {tx('badge.poop', 'Every poop COUNTS.')}
        </p>
        {err && <p className="ob-err">{err}</p>}
        <button type="button" className="hf-cta hf-dock" disabled={busy} onClick={register}>{busy ? tx('checking', 'AINUBIS is checking the photos…') : tx('badge.cta', 'Get {dog}’s number', { dog: dogName })}</button>
      </div>
    );
  } else {
    const pend = readPending();
    const nums = numbered.map((d) => d.n);
    body = verified ? (<>
      {head('done', 'Welcome to DOGYPT', 'Your dogs are in. Here are their numbers.')}
      <div className="hf-block hf-carved"><span className="hf-carved-rim" aria-hidden /><div className="hf-plate" style={{ alignItems: 'center' }}>
        {nums.length ? (<>
          <p className="hf-lead" style={{ textAlign: 'center' }}>{tx('code.is', '{dog} is', { dog: numbered[0].name || dogName })}</p>
          <p className="ob-num">#{nums[0]}</p>
        </>) : <p className="hf-lead" style={{ textAlign: 'center' }}>{tx('code.noNumber', 'We give you the number as soon as AINUBIS checks the photo. You will find it in the app.')}</p>}
        <p className="ob-big">{tx('code.welcome', 'Welcome to the universe')}</p>
        {nums.length > 1 && <p className="hf-lead" style={{ textAlign: 'center' }}>{tx('code.more', 'And the rest of your pack: {list}', { list: nums.slice(1).map((n) => `#${n}`).join(', ') })}</p>}
        {/* Koniec onboardingu = čísla + stiahnutie appky (Matej 11. 12. 2026). Kým appka nie je v obchodoch
            (`APP_IN_STORES`), vedie do webovej appky `/pack`; v natívnej appke vždy rovno dnu. */}
        {(() => {
          const tgt = IS_APP ? { href: '/pack', store: false } : appTarget();
          const leave = () => { try { localStorage.removeItem(ONB_KEY); } catch { /* */ } track('onboard_done', { store: tgt.store });
            if (tgt.store) window.location.href = tgt.href; else navigate(tgt.href, { replace: true }); };
          return (<>
            <p className="hf-lead" style={{ textAlign: 'center' }}>{tx('code.next', 'Next step is in the app: there {dog} gets the heroglyph and a place on the wall.', { dog: dogName })}</p>
            <button type="button" className="hf-cta hf-dock" onClick={leave}>{tgt.store ? tx('code.download', 'Download the app') : tx('code.enter', 'Enter DOGYPT')}</button>
          </>);
        })()}
      </div></div>
    </>) : (<>
      {head('code', 'One last thing', 'We sent a code to {mail}.', { mail: pend?.masked || '' })}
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
      <style>{FLOW_PALE_CSS}{FLOW_MEDAL_CSS}{FLOW_CARVE_CSS}{FLOW_SCROLL_CSS}{PATRON_CSS}{CSS}</style>
      <div className="hf-topbar flex-shrink-0"><PageTopBar brandBack onBack={back} /></div>
      <div className="hf-stage ob-top-stage"><div className="w-full max-w-xl flex flex-col items-center" style={{ gap: 12 }}>{body}</div></div>
    </div>
  );
}
