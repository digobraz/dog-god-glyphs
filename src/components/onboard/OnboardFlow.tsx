import { SHEET_PALE, SHEET_CARVE } from '@/components/screens/flowPaleSkin';
import { SHEET_MEDAL } from '@/components/screens/flowMedallion';
import { SHEET_PATRON } from '@/components/screens/patronCss';
import { SHEET_SCROLL } from '@/components/screens/flowScroller';
import { Sheets } from '@/lib/styleOnce';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useDogyptStore, newExtraDog, MAIN_DOG_ID } from '@/store/dogyptStore';
import { HandArrowLeftIcon as HandArrowLeft } from '@/components/pack/handArrowLeft';
import { PaleSelect } from '@/components/DateDropdowns';
import { useLang, useT } from '@/i18n/LanguageContext';
import { callLogin, readPending, registerFreeInApp, saveLead, savePending, sendLoginCode } from '@/lib/appRegister';
import { supabase } from '@/integrations/supabase/client';
import { saveHuman } from '@/components/pack/profile/packProfile';
import { IS_APP } from '@/lib/isApp';
import { MOMENT_CSS } from '@/components/pack/moment/momentCss';
import { B3_CSS } from '@/lib/papyrus3d';
import { haptika } from '@/lib/momenty';
import { EMAIL_RE } from '@/lib/checkoutDraft';
import { track } from '@/lib/analytics';
import { setKrst, KRST_START } from '@/lib/krst';
import { snapshot, applyDraft } from '@/lib/flowDraft';
import { NoDogStrip, preloadNoDogStrip } from './NoDogStrip';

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
// Poradie (Matej 12. 12. 2026): najprv vzťah a záujmy, potom počty; mená psov + človek na JEDNEJ obrazovke („Tvoja svorka");
// odznak SLUŽOBNÍK = odhalenie na konci, po overení kódu. Fotka, narodenie a číslo psa patria krstu.
// Matej 13. 12. 2026: *„uvítanie ainubis a potom hneď ja psíčkar… do 3 dali pod email tie dva bloky psy dnes a predtým?
// a do 4 roky v službe a rozpísaná svorka"* → pack = človek + počty, count = mená psov + roky. Konto (a kód) vzniká na konci
// kroku 4 — zápis potrebuje meno aspoň prvého psa; kód príde, kým človek odpovedá na vzťah a záujmy, overí sa v `code`.
// DOPLNENIE E-MAILU po „@“ (Matej 14. 12. 2026: *„po @ by malo pridať doplnenie koncoviek… tých najčastejších“*).
// Najprv svetové, potom podľa jazyka; ukáže sa max. 3 (jeden riadok), čo sedia s tým, čo už človek napísal za zavináčom.
const MAIL_COMMON = ['gmail.com', 'icloud.com', 'outlook.com', 'hotmail.com', 'yahoo.com'];
const MAIL_LOCAL: Record<string, string[]> = {
  sk: ['azet.sk', 'centrum.sk', 'zoznam.sk', 'post.sk', 'atlas.sk'],
  cs: ['seznam.cz', 'email.cz', 'centrum.cz', 'post.cz'],
  de: ['gmx.de', 'web.de', 'gmx.at', 't-online.de'], deu: ['gmx.de', 'web.de', 'gmx.at', 't-online.de'],
  pl: ['wp.pl', 'onet.pl', 'o2.pl', 'interia.pl'], pol: ['wp.pl', 'onet.pl', 'o2.pl', 'interia.pl'],
  fr: ['orange.fr', 'free.fr', 'laposte.net'], fra: ['orange.fr', 'free.fr', 'laposte.net'],
  it: ['libero.it', 'virgilio.it'], ita: ['libero.it', 'virgilio.it'],
  ru: ['mail.ru', 'yandex.ru'], rus: ['mail.ru', 'yandex.ru'], uk: ['ukr.net'], ukr: ['ukr.net'],
};
function mailSuggest(value: string, lang: string): string[] {
  const at = value.indexOf('@');
  if (at < 1) return [];
  const local = value.slice(0, at), dom = value.slice(at + 1).toLowerCase();
  const all = [...new Set([...(lang === 'sk' || lang === 'cs' ? (MAIL_LOCAL[lang] || []).slice(0, 2) : []), ...MAIL_COMMON, ...(MAIL_LOCAL[lang] || [])])];
  const hit = all.filter((d) => d.startsWith(dom) && d !== dom);
  return all.includes(dom) ? [] : hit.slice(0, 3).map((d) => `${local}@${d}`);
}

/** Ikonky krokov — preload ďalšieho kroku (`preloadStepImages`). */
const STEP_IMAGES: Record<string, string[]> = {
  pack: ['/icons/sys/zivuca-legenda.webp', '/icons/sys/psi-anjel.webp'],
  count: ['/icons/sys/zivuca-legenda.webp', '/icons/sys/psi-anjel.webp', '/icons/pack/rank/servant-0.webp'],
  bond: ['/icons/sys/onb-spolubyvajuci.webp', '/icons/sys/onb-rodina.webp', '/icons/sys/onb-dusa.webp', '/icons/sys/onb-bez-rodiny.webp'],
  needs: ['/icons/sys/pridaj-vylet.webp', '/onboard/ic/svorka.webp', '/icons/sys/den-spa.webp', '/icons/sys/zdravie.webp', '/icons/sys/sos-vet.webp',
    '/icons/sys/den-training.webp', '/icons/sys/den-contest.webp', '/icons/sys/misia-help.webp', '/icons/sys/den-play.webp', '/icons/sys/ceruzka.webp'],
  badge: [],
};
const warmed = new Set<string>();
function preloadStepImages(step: string) {
  for (const src of ['/onboard/ic/ainubis-pes.webp', ...(STEP_IMAGES[step] || [])]) {
    if (warmed.has(src)) continue;
    warmed.add(src);
    const i = new Image(); i.decoding = 'async'; i.src = src;
    i.decode?.().catch(() => null);
  }
}

const STEPS = ['hello', 'pack', 'count', 'bond', 'needs', 'code', 'badge'] as const;
/** Staré adresy krokov (záložky, rozpísaný zápis) → nová obrazovka. */
const OLD_STEPS: Record<string, string> = { dogs: 'pack', you: 'pack' };
type Step = typeof STEPS[number];
/** Stopa v histórii: `from` = krok, z ktorého sa sem prišlo · `base` = poradie (idx), na ktorom človek do Vstupu vošiel. */
type JoinState = { from?: Step; base?: number };
const histIdx = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;

/** Odpovede, ktoré nie sú o psovi — do profilu JA idú až po overení kódu. Malé, preto localStorage. */
type Onb = { now: number; passed: number; first: boolean; years: number; yearsSet?: boolean; bond: string; needs: string[]; needsOther?: string; types: string[]; rejected?: string[]; recheck?: boolean; pending?: { alive: number; angels: number }; regSig?: string; leadEmail?: string; leadId?: string; mailFix?: boolean };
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
// Matej 12. 12. 2026: desať tém v jeho znení — názov + podtitul; „Iné" otvorí políčko na vlastné slová (`human.needsOther`).
export const NEEDS = [
  { id: 'trips', icon: '/icons/sys/pridaj-vylet.webp' },
  { id: 'social', icon: '/onboard/ic/svorka.webp' },
  { id: 'care', icon: '/icons/sys/den-spa.webp' },
  { id: 'health', icon: '/icons/sys/zdravie.webp' },
  // Matej 15. 12.: *„liečba a zdravie… nie je to to isté? nechajme len zdravie a dajme namiesto liečby… market“* — nový kľúč, nie premenovaný `sos`.
  { id: 'market', icon: '/icons/sys/market.webp' },
  { id: 'training', icon: '/icons/sys/den-training.webp' },
  { id: 'compete', icon: '/icons/sys/den-contest.webp' },
  { id: 'help', icon: '/icons/sys/misia-help.webp' },
  { id: 'sport', icon: '/icons/sys/den-play.webp' },
  { id: 'other', icon: '/icons/sys/ceruzka.webp' },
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
/** Fajka zaškrtávacieho poľa `.hf-chk` — tá istá kresba ako vo FlowStayScreen. */
const CHECK = (
  <span className="box"><svg viewBox="0 0 24 24" fill="none" stroke="#16307A" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12.5 L9.5 18 L20 6" /></svg></span>
);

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
// Vstup od 12. 12. 2026 zapisuje len MENO psa — fotku a narodenie prinesie krst.
const cardDone = (c: Card) => !!c.name.trim();

/** Odhalenie odznaku na lapise: slnko (rotujúce lúče), žiara, odznak vyrastie. Kľúčové snímky pkmRastie/pkmRise sú z MOMENT_CSS. */
const REVEAL_CSS = `
.ob-rev { overflow-y:auto; }
.ob-rev .pkm-col { max-width:420px; gap:12px; }
.ob-rev .pkm-eb { font-size:12px; letter-spacing:.3em; color:#EFD79A; animation:pkmRise .4s ease-out .2s both; }
.ob-rev-stage { position:relative; width:240px; height:240px; display:grid; place-items:center; }
.ob-rev-sun { position:absolute; inset:-60px; border-radius:999px; pointer-events:none;
  background:repeating-conic-gradient(rgba(239,215,154,.42) 0 7deg, transparent 7deg 18deg);
  -webkit-mask:radial-gradient(circle, #000 18%, transparent 68%); mask:radial-gradient(circle, #000 18%, transparent 68%);
  animation:obSunIn 1s ease-out .3s both, obSpin 40s linear 1.3s infinite; will-change:transform; }
.ob-rev-glow { position:absolute; inset:20px; border-radius:999px; background:radial-gradient(circle, rgba(255,214,120,.75), rgba(230,158,26,.25) 45%, transparent 70%);
  animation:pkmFade .8s ease-out .6s both, obPulse 3.2s ease-in-out 1.6s infinite; will-change:transform,opacity; }
.ob-rev-shield { position:relative; width:190px; height:190px; object-fit:contain; opacity:0; animation:pkmRastie .8s cubic-bezier(.3,1.5,.5,1) .5s both; }
html .ob-rev-name { margin:4px 0 0; font-family:'LT Museum','Cinzel',serif !important; font-weight:700; font-size:32px; line-height:1.1; letter-spacing:.06em; text-transform:uppercase; color:#F9F2E3; animation:pkmRise .5s ease-out 1.1s both; }
.ob-rev-name span { color:#EFD79A; }
html .ob-rev-hi { margin:4px 0 0; font-family:'LT Museum','Cinzel',serif !important; font-weight:700; font-size:20px; line-height:1.2; text-transform:uppercase; letter-spacing:.06em; color:#EFD79A; animation:pkmRise .5s ease-out 1.2s both; }
/* Prázdny riadok pred výzvou na krst = 16 px navyše (gap stĺpca 12 + 16). */
.ob-rev-next { margin-top:16px !important; font-weight:700; animation-delay:1.45s; }
.ob-rev-txt { margin:0; font-size:16px; line-height:1.5; font-weight:500; color:#F9F2E3; max-width:36ch; animation:pkmRise .5s ease-out 1.3s both; }
.ob-rev .pkm-acts { animation:pkmRise .4s ease-out 1.6s both; }
@keyframes obSunIn { from { opacity:0; transform:scale(.6) rotate(-20deg); } to { opacity:1; transform:none; } }
@keyframes obSpin { to { transform:rotate(360deg); } }
@keyframes obPulse { 0%,100% { opacity:1; transform:scale(1); } 50% { opacity:.75; transform:scale(1.06); } }
@media (max-height:700px) { .ob-rev-stage { width:180px; height:180px; } .ob-rev-shield { width:140px; height:140px; } html .ob-rev-name { font-size:26px; } .ob-rev-txt { font-size:14px; } }
@media (prefers-reduced-motion:reduce) { .ob-rev * { animation-duration:.01s !important; animation-delay:0s !important; animation-iteration-count:1 !important; } }
`;

/** Jedna veľkosť AINUBISA na všetkých krokoch; nízke okno (iPhone SE, PC 724 px) dostane menší, ale zase všade rovnaký. */
const MEDAL = typeof window !== 'undefined' && window.innerHeight < 760 ? 56 : 72;

const CSS = `
/* ── 11. 12. 2026: brána AINUBIS + počty + rýchly zápis — materiál z heroflowu, nové sú len rozloženia ── */
.ob-sign2 { width:min(32vw,130px); height:auto; justify-self:center; filter:drop-shadow(0 6px 10px rgba(60,40,10,.22)); }
.ob-choice, .ob-nodog { display:flex; flex-direction:column; gap:12px; width:100%; max-width:560px; align-items:stretch; }
.ob-nodog { align-items:center; }
/* Krajný odznak posuvníka: miesto ostáva (koľaj sa nehýbe), obrázok len zmizne. */
.ob-slide .end.is-gone { visibility:hidden; }
/* ── kolo 9 (11. 12.): krok 2 vzdušne — tri dlaždice s číslom + doska SLUŽOBNÍKA ── */
.ob-qs { display:grid; grid-template-columns:repeat(2,1fr); gap:12px; width:100%; max-width:560px; }
.ob-q { display:flex; flex-direction:column; align-items:center; gap:6px; padding:10px 6px 14px; border-radius:16px;
  background:linear-gradient(180deg,#FFFDF7,#F6EAD0); border:2px solid rgba(179,130,45,.45); transition:opacity .2s; }
.ob-q > img { width:52px; height:52px; object-fit:contain; }
.ob-q > img[src*='/rank/'] { scale:1.35; }
.ob-q .q { font-family:'Space Grotesk',sans-serif; font-size:14px; font-weight:600; line-height:1.2; text-align:center; color:#2B2013; }
.ob-q.is-off { opacity:.4; pointer-events:none; }
html .hf-pale .ob-q select { height:46px !important; border:2.5px solid #2B2116 !important; border-radius:12px !important; background:linear-gradient(180deg,#fff,#F7EBCF) !important;
  box-shadow:inset 0 2px 0 rgba(255,255,255,.55), 0 4px 0 #B3822D !important; font-size:18px !important; }
@media (max-height:760px) { .ob-q { padding:8px 6px 12px; } .ob-q > img { width:44px; height:44px; } .ob-gap { height:12px; } .ob-servant { padding:8px 14px !important; } }
.ob-servant .top { display:flex; align-items:center; gap:14px; }
.ob-servant { flex-direction:column; align-items:stretch !important; max-width:560px; }
.ob-servant .ob-slide { margin-top:2px; }
.ob-servant.is-wait .top { opacity:.55; }
/* ── krok „Čo ťa zaujíma" (12. 12.): 2 stĺpce, PC 5 — dlaždica .hf-pick, ikonka + názov ── */
.ob-needs { display:grid; grid-template-columns:repeat(2,1fr); gap:8px; width:100%; max-width:560px; }
@media (min-width:768px) { .ob-needs { grid-template-columns:repeat(5,1fr); gap:10px; } html .hf-pale .ob-need { flex-direction:column; text-align:center; min-height:112px; } .ob-need .tx { align-items:center; text-align:center; } .ob-need img { width:44px !important; height:44px !important; } }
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
/* PRAVIDLO VSTUPU v uvítaní = samostatný riadok, kapitálky, tučné, červené, s medzerou nad (Matej 14. 12. 2026:
   *„veta vstup bez psa je zakázaný daj kapitálkami bold červenými a v samostatnom riadku a medzerou nad… nie ako riadok v texte“*).
   Vo všetkých 18 jazykoch je pravidlo POSLEDNÉ <b> v onboard.hello.sub. Farba = červená „Vstup zakázaný“ na dlaždici. */
html .ob-hello.is-rule .ob-sub b:last-child { display:block !important; margin-top:12px !important; color:#B23A2E !important; font-weight:700 !important; text-transform:uppercase !important; letter-spacing:.04em !important; }
/* Návrhy koncovky e-mailu = pilulka z heroflowu (.hf-dpill) v lapisovom tinte výberu, väčšia na prst. */
.ob-mailsug { display:flex; flex-wrap:wrap; gap:8px; }
.ob-mailsug .hf-dpill { height:32px; padding:0 12px; font-size:14px; border-color:#26619C; background:rgba(38,97,156,.10); color:#1E4E7E; cursor:pointer; }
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
/* Hlavička stojí na JEDNOM mieste; na vysokom okne zíde o kúsok nižšie (Matej 12. 12.: *„ainubis je moc hore"*) —
   štvrtina voľnej výšky nad 680 px, najviac 48 px. Najvyššia obrazovka (odznak) sa stále zmestí nad dok. */
html body .hf-stage.ob-top-stage > * { margin-top:clamp(0px, (100dvh - 680px) * .25, 48px) !important; }
.ob-top { display:flex; flex-direction:column; align-items:center; gap:8px; width:100%; text-align:center; flex:none; }
.ob-ainubis { display:block; object-fit:contain; filter:drop-shadow(0 6px 10px rgba(42,22,8,.28)); }
.ob-top .ob-sub { min-height:calc(2 * 1.45em); line-height:1.45; }
/* Vzduch AINUBIS -> nadpis (Matej 12. 12.: medzi ainubisom a textom je velmi maly priestor). Padding, lebo sat P3D nuluje okraje. */
.ob-top .ob-h1 { padding-top:10px; }
.ob-hello { gap:12px !important; }
/* Nízke okno (iPhone SE, PC 724 px): hlavička sa stiahne, ale ZASE ROVNAKO na všetkých krokoch. */
@media (max-height:760px) { .ob-top { gap:4px; } .ob-top .ob-h1 { padding-top:9px; } .ob-top .ob-h1 { font-size:24px; } .ob-top .ob-sub { font-size:15px; } .ob-top .ob-gap { height:4px; }
  .ob-servant .tx { display:none; } .ob-shield { width:128px; height:128px; } }
/* ČO ŤA ZAUJÍMA bez scrollu (Matej 13. 12. 2026: *„je scroll - vypni“*). V appke je okno nižšie o bezpečné okraje
   (~780 px na iPhone 17 Pro) a krok pretiekol o 6 px, na iPhone SE o 18 px. Hlavička ostáva rovnaká na všetkých krokoch,
   zhustia sa len dlaždice (výška 44 = Apple minimum na dotyk). */
@media (max-height:820px) and (max-width:767px) { html .hf-pale .ob-need { min-height:44px; padding-top:3px; padding-bottom:3px; } .ob-needs { gap:6px; } }
@media (max-height:760px) and (min-width:768px) { .ob-door { min-height:128px; } .ob-door img { width:112px; height:112px; } }
/* Tvoja svorka (12. 12.): riadok = ikonka (živý/anjel) + meno; pod nimi človek. */
.ob-pk { display:flex; align-items:center; gap:10px; width:100%; }
.ob-pk img { flex:none; width:40px; height:40px; object-fit:contain; }
.ob-pk input { flex:1; min-width:0; }
.ob-pk-you { margin-top:6px !important; }
.ob-pack { width:100%; max-width:560px; }
.ob-pkrows { display:flex; flex-direction:column; gap:8px; width:100%; }
/* 4+ psov: karty v 2 stĺpcoch, okno na ~3 riadky s vlastným posúvaním a jemným dolným závojom. */
.ob-pkgrid { display:grid; grid-template-columns:1fr 1fr; gap:8px; width:100%; max-height:172px; overflow-y:auto; padding:2px 2px 12px;
  -webkit-mask-image:linear-gradient(180deg,#000 82%,transparent); mask-image:linear-gradient(180deg,#000 82%,transparent); }
.ob-pkgrid .ob-pk { gap:6px; }
.ob-pkgrid .ob-pk img { width:28px; height:28px; }
html .hf-pale .ob-pkgrid .ob-pk input { height:48px !important; font-size:14px !important; padding:0 8px !important; }
.ob-next { font-weight:600; color:#2B2013; }
/* Roky v službe (12. 12.): blok na celú šírku — štít · názov + vysvetlivka · roleta. Materiál ako dlaždice .ob-q. */
.ob-years { display:flex; align-items:center; gap:12px; width:100%; max-width:560px; padding:12px; border-radius:16px; text-align:left;
  background:linear-gradient(180deg,#FFFDF7,#F6EAD0); border:2px solid rgba(179,130,45,.45); }
.ob-years > img { flex:none; width:52px; height:52px; object-fit:contain; scale:1.3; }
.ob-years .tx { flex:1; min-width:0; display:flex; flex-direction:column; gap:2px; }
html .hf-pale .ob-years .tx b { font-family:'LT Museum','Cinzel',serif !important; font-weight:700; font-size:18px; line-height:1.15; color:#2B2013; white-space:nowrap; }
.ob-years .tx small { display:block; font-family:'Space Grotesk',sans-serif; font-size:13px; line-height:1.35; color:rgba(43,32,19,.8); }
html .hf-pale .ob-years select { height:46px !important; border:2.5px solid #2B2116 !important; border-radius:12px !important; background:linear-gradient(180deg,#fff,#F7EBCF) !important;
  box-shadow:inset 0 2px 0 rgba(255,255,255,.55), 0 4px 0 #B3822D !important; font-size:18px !important; }
/* Témy (12. 12.): názov + podtitul. */
.ob-need .tx { display:flex; flex-direction:column; gap:1px; align-items:flex-start; }
html .hf-pale .ob-need .tx b { font-weight:800 !important; font-size:14px; line-height:1.15; white-space:nowrap; }
.ob-need .tx small { font-weight:400; font-size:12px; line-height:1.2; color:rgba(43,32,19,.72); white-space:normal; overflow-wrap:anywhere; max-width:100%; } /* zalomí sa, nie ukrojí (320–360 px, test 13. 12. 2026) */
.ob-need .tx { min-width:0; }
.ob-need--input { cursor:default; }
.ob-bar { display:flex; justify-content:center; margin-top:env(safe-area-inset-top, 0px); padding:12px 16px 8px; }
.ob-back { width:44px; height:44px; display:flex; align-items:center; justify-content:center; border-radius:999px; cursor:pointer;
  border:2.5px solid #2a1608; background:linear-gradient(180deg,#fff,#F3E4C4); color:#2a1608;
  box-shadow:inset 0 2px 0 rgba(255,255,255,.55), 0 3px 0 #A3782B; transition:transform .07s, box-shadow .07s; }
.ob-back:active { transform:translateY(2px); box-shadow:inset 0 2px 0 rgba(255,255,255,.55), 0 1px 0 #A3782B; }
.ob-otherin { flex:1; min-width:0; width:100%; height:36px; border:2px solid rgba(43,33,22,.55); border-radius:8px; background:#FFFDF7; padding:0 8px; font-size:14px; color:#2B2013; }
@media (max-height:760px) { .ob-pkgrid { max-height:116px; } }
.ob-pk-me { display:flex; flex-direction:column; gap:8px; width:100%; }
@media (min-width:768px) { .ob-pk-me { display:grid; grid-template-columns:1fr 1fr; } }
/* JEDNA ŠÍRKA OBSAHU (12. 12.): každý blok pod hlavičkou má najviac 560 px — na PC boli 520 / 560 / 576. */
.ob-top-stage .hf-block { width:100%; max-width:560px; }
/* Dlaždica s textom na jeden riadok nesmie roztlačiť mriežku (inak pretečie okno). */
.ob-needs { grid-template-columns:repeat(2,minmax(0,1fr)); } .ob-need { min-width:0; }
@media (min-width:768px) { .ob-needs { grid-template-columns:repeat(5,minmax(0,1fr)); } }
/* Nízky telefón (iPhone SE): dlaždice tém nižšie, nech nevbehnú pod tlačidlo. */
@media (max-height:700px) { html .hf-pale .ob-bond { min-height:80px; padding:6px 4px; } .ob-bond img { width:36px; height:36px; } .ob-stray { padding:6px 10px; } .ob-stray img { width:40px; height:40px; } html .hf-pale .ob-stray small { font-size:12px !important; } .ob-bondwhy { min-height:0; }
  html .hf-pale .ob-need { min-height:48px; padding:4px 8px; } .ob-need img { width:28px; height:28px; } .ob-needs { gap:6px; } }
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

// ═══ ROZPÍSANÝ VSTUP PREŽIJE ZATVORENIE OKNA (13. 12. 2026, Matej: *„každá jedna situácia… poistená autoukladaním“*) ═══
// Pred kódom e-mailu nevieme, kto človek je ⇒ server ešte nič nemá a koncept vie držať len TOTO zariadenie.
// sessionStorage (`flowDraft.ts`) žije len v jednej karte — nové okno začínalo od psov. Preto kópia v localStorage:
// ⚠️ krátka životnosť (3 dni) a zmaže sa hneď po overení kódu aj pri odchode na krst (zdieľané zariadenie, CLAUDE.md
// §flowDraft: stale meno/foto medzi ľuďmi). Obnovuje sa pri načítaní modulu, PRED prvým vykreslením, len do prázdneho storu.
const VSTUP_KEY = 'dogypt_onboard_dogs_v1';
const VSTUP_TTL = 3 * 24 * 60 * 60 * 1000;
export const clearVstupDraft = () => { try { localStorage.removeItem(VSTUP_KEY); } catch { /* súkromné okno */ } };
(function restoreVstupDraft() {
  if (typeof window === 'undefined') return;
  try {
    const d = JSON.parse(localStorage.getItem(VSTUP_KEY) || 'null') as { ts: number; data: Record<string, unknown> } | null;
    if (!d) return;
    if (Date.now() - d.ts > VSTUP_TTL || !d.data?.dogName) { clearVstupDraft(); return; }
    const st = useDogyptStore.getState();
    if (!st.dogName) applyDraft(useDogyptStore, d.data);
  } catch { clearVstupDraft(); }
})();
let vstupSaving = false;
function startVstupDraft() {
  if (vstupSaving) return;
  vstupSaving = true;
  let t: number | undefined;
  useDogyptStore.subscribe(() => {
    window.clearTimeout(t);
    t = window.setTimeout(() => {
      // Len kým beží Vstup (pred overením kódu) — krst a appka majú vlastné poistky (server).
      if (!/^\/join(\/|$)/.test(window.location.pathname) || /\/join\/badge/.test(window.location.pathname)) return;
      const st = useDogyptStore.getState();
      if (!st.dogName) return;
      try { localStorage.setItem(VSTUP_KEY, JSON.stringify({ ts: Date.now(), data: snapshot(st) })); } catch { /* plné úložisko — bonus */ }
    }, 400);
  });
}

export function OnboardFlow() {
  useEffect(() => { startVstupDraft(); }, []);
  const { step = 'hello' } = useParams();
  const navigate = useNavigate();
  const hist = (useLocation().state ?? {}) as JoinState;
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
  // `?nahlad=nodog` (len DEV) = rámik 3B v storyboarde onboardingu (Matej 14. 12.: *„tú obrazovku nevidím v onboardingu“*).
  // Zápis psov bežiaci na pozadí (`register`) — hook MUSÍ byť hore, nad podmienenými návratmi.
  const regRef = useRef<Promise<boolean> | null>(null);
  const regSigRef = useRef<string | null>(null);
  // „Poslať kód znova“: po úspechu 30 s zamknuté (hooky musia stáť pred skorým návratom nižšie).
  const [resent, setResent] = useState(false);
  const resentTimer = useRef<number | null>(null);
  useEffect(() => () => { if (resentTimer.current) window.clearTimeout(resentTimer.current); }, []);
  const [noDog, setNoDog] = useState(() => import.meta.env.DEV && new URLSearchParams(window.location.search).get('nahlad') === 'nodog');
  // Fotky pásu 3B sa stiahnu, kým človek číta Uvítanie (Matej 15. 12.: *„nech to neseká a nemusí načítavať“*).
  useEffect(() => { if (step === 'hello') preloadNoDogStrip(); }, [step]);
  // Obrázky ĎALŠIEHO kroku sa stiahnu a dekódujú vopred, kým človek vypĺňa tento (Matej 15. 12.: *„extrémne to seká“*) —
  // po „Pokračovať“ sú ikonky hneď hotové, nie až po prechode.
  useEffect(() => {
    const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => number }).requestIdleCallback;
    const run = () => preloadStepImages(step === 'hello' ? 'pack' : (STEPS[STEPS.indexOf(step as Step) + 1] || ''));
    const h = idle ? idle(run) : window.setTimeout(run, 200);
    return () => { if (!idle) window.clearTimeout(h); };
  }, [step]);
  const tx = (k: string, f: string, v?: Record<string, string>) => {
    const out = t(`onboard.${k}`, v);
    return out === `onboard.${k}` ? f.replace(/\{(\w+)\}/g, (_, n) => v?.[n] ?? '') : out;
  };

  useEffect(() => { setErr(null); window.scrollTo(0, 0); }, [step]);
  // Odhalenie: jemný ťuk, keď odznak dosadne (nárast trvá ~1,1 s).
  useEffect(() => { if (step !== 'badge') return; const t = window.setTimeout(() => haptika('tuk'), 1150); return () => clearTimeout(t); }, [step]);
  // KLÁVESNICA (Matej 13. 12. 2026: *„zrušiť ju viem len kliknutím vedľa“*). Lišta nad klávesnicou je v appke vypnutá
  // (lib/appKeyboard.ts), preto kláves Return robí to, čo v natívnych appkách: „Ďalej“ skočí do ďalšieho poľa
  // na obrazovke, na poslednom je „Hotovo“ a klávesnicu zavrie. Platí pre každé pole kroku, aj budúce.
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fields = [...(stageRef.current?.querySelectorAll<HTMLInputElement>('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden])') || [])];
    fields.forEach((f, i) => f.setAttribute('enterkeyhint', i < fields.length - 1 ? 'next' : 'done'));
  });
  const onFieldKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const el = e.target as HTMLElement;
    if (e.key !== 'Enter' || el.tagName !== 'INPUT' || (e.nativeEvent as KeyboardEvent).isComposing) return;
    const fields = [...(stageRef.current?.querySelectorAll<HTMLInputElement>('input[enterkeyhint]') || [])];
    const i = fields.indexOf(el as HTMLInputElement);
    e.preventDefault();
    if (i >= 0 && i < fields.length - 1) fields[i + 1].focus(); else el.blur();
  };
  // Záchrana neznámeho e-mailu z appky (`/join/hello?email=…`): predvyplní krok „you“.
  useEffect(() => {
    const m = (new URLSearchParams(window.location.search).get('email') || '').trim();
    if (m && EMAIL_RE.test(m.toLowerCase()) && !useDogyptStore.getState().email) useDogyptStore.getState().setEmail(m);
  }, []);
  if (OLD_STEPS[step]) return <Navigate to={`/join/${OLD_STEPS[step]}`} replace state={hist} />;
  if (!(STEPS as readonly string[]).includes(step)) return <Navigate to="/join/hello" replace state={hist} />;
  // Odhalenie bez rozpísaného Vstupu (návrat po odchode, priamy odkaz) by ukázalo predvolené roky — späť na začiatok.
  if (step === 'badge' && !onb.yearsSet && !(import.meta.env.DEV && new URLSearchParams(window.location.search).has('nahlad'))) return <Navigate to="/join/hello" replace state={hist} />;
  const idx = STEPS.indexOf(step as Step);
  const base = hist.base ?? histIdx();
  const go = (st: Step) => navigate(`/join/${st}`, { state: { from: step as Step, base } satisfies JoinState });
  // ŠÍPKA SPÄŤ Z UVÍTANIA (14. 12. 2026, Matej: *„nefunguje, len preblikne“*). `/` je v appke výkladná skriňa,
  // ktorá appku hneď vráti do vstupu — preto to len bliklo. V appke ide šípka na bránu „Stoj!“ (rovno rozcestie,
  // nie znova dvere), na webe o krok v histórii, a keď história nie je (priamy odkaz), na úvod webu.
  // Po „Nemám psa“ šípka najprv vráti voľbu, nie celú obrazovku.
  // 🔴 ŠÍPKA NIKDY NEPRIDÁVA DO HISTÓRIE (22. 12. 2026, Matej: *„vráti ma zas na druhú obrazovku… nedá sa šípkou späť
  // dostať naspäť“*). Predtým krok späť = `go()` ⇒ história web → Uvítanie → psi → Uvítanie a z Uvítania sa točilo dokola.
  // Teraz: prišiel som z predošlého kroku → krok v histórii; inak sa adresa len vymení. Z Uvítania sa ide PRED celý Vstup.
  const back = () => {
    if (idx > 0) {
      const prev = STEPS[idx - 1];
      return hist.from === prev ? navigate(-1) : navigate(`/join/${prev}`, { replace: true, state: { base } satisfies JoinState });
    }
    if (noDog) return setNoDog(false);
    if (IS_APP) return navigate('/login?app=1&brana=1', { replace: true });
    if (base > 0) return navigate(base - 1 - histIdx());
    navigate('/');
  };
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
      // Nadbytočné karty preč — najprv prázdne, potom vyplnené od konca. Počty z kroku 3 platia PRESNE
      // (Matej 13. 12.: *„keď tam je 1 pes a dal som pokračovať, tak načítalo ich zasa 6"*).
      const surplus = [...mine.filter((d) => !d.name && !d.photoUrl).reverse(), ...mine.filter((d) => d.name || d.photoUrl).reverse()];
      for (let i = 0; i < mine.length - cap; i++) extras.splice(extras.indexOf(surplus[i]), 1);
    }
    st.setExtraDogs(extras);
    setActive(MAIN_DOG_ID);
    track('onboard_count', { now: onb.now, passed: onb.passed });
    go('count');
  };
  // ── JA, PSÍČKAR → e-mail na server (lead) → Tvoji psi. Lead nezdrží: aj bez neho ide všetko ďalej. ──
  const toCount = async () => {
    const st = useDogyptStore.getState();
    const em = st.email.trim().toLowerCase();
    // PLYNULO (Matej 14. 12. 2026: *„po kliknutí pokračovať na ja psíčkar trvá dlho… na každej obrazovke flow musí byť
    // plynulý“*): lead sa ukladá NA POZADÍ, obrazovka sa prepne hneď. Predtým sa čakalo na server až 6 s.
    if (em !== onb.leadEmail) {
      setOnb({ leadEmail: em });
      void saveLead(lang, { email: em, name: st.ownerName.trim(), now: onb.now, passed: onb.passed, prevId: onb.leadId })
        .then((id) => { if (id) setOnb({ leadId: id }); track('onboard_lead', { fresh: !!id }); })
        .catch(() => null);
    }
    // OPRAVA E-MAILU z kroku kód (Matej 14. 12. 2026: *„ak dám v poslednom kroku zmeniť mail, dá ma na začiatok…
    // malo by ma hodiť na kód“*): nový zápis s novým e-mailom + nový kód, rovno späť na kód. Psy ani otázky sa neopakujú.
    if (onb.mailFix) {
      setOnb({ mailFix: false });
      if (!(onb.regSig && onb.regSig === regSig())) register(null);
      void toCode();
      return;
    }
    toDogs();
  };
  const addDog = (life: 'alive' | 'deceased') => {
    const st = useDogyptStore.getState();
    const d = { ...newExtraDog(), lifeStatus: life };
    st.setExtraDogs([...st.extraDogs, d]);
    setActive(d.id);
  };

  // ── TVOJA SVORKA → zápis + kód: psi bez mena idú preč (dopíšu sa v appke, `human.dogsPending`) ──
  const finishPack = () => {
    const st = useDogyptStore.getState();
    const done = cards.filter((c) => c.key !== MAIN_DOG_ID && cardDone(c)).map((c) => c.key);
    const waiting = st.extraDogs.length - done.length;
    st.setExtraDogs(st.extraDogs.filter((d) => done.includes(d.id)));
    track('onboard_dogs', { filled: done.length + 1, waiting });
    const kept = cards.filter((c) => c.key === MAIN_DOG_ID || done.includes(c.key));
    const angels = kept.filter((c) => c.life === 'deceased').length;
    const pending = { alive: Math.max(0, onb.now - (kept.length - angels)), angels: Math.max(0, onb.passed - angels) };
    setOnb({ pending } as Partial<Onb>);
    // Späť z ďalších krokov a znova „Vytvoriť konto“ bez zmeny = žiadny druhý zápis (13. 12. 2026).
    if (onb.regSig && onb.regSig === regSig()) { go('bond'); return; }
    void register();
  };
  /** Podpis zápisu: e-mail, meno, počty a mená psov. Zmena čohokoľvek = nový zápis na serveri. */
  const regSig = () => {
    const st = useDogyptStore.getState();
    return JSON.stringify([st.email.trim().toLowerCase(), st.ownerName.trim(), onb.now, onb.passed, st.dogName, st.extraDogs.map((d) => d.name)]);
  };
  const humanOf = (cur: Onb) => ({ dogBond: cur.bond || undefined, needs: cur.needs.length ? cur.needs : undefined, ...(cur.needs.includes('other') && cur.needsOther?.trim() ? { needsOther: cur.needsOther.trim().slice(0, 120) } : {}), yearsWithDogs: cur.years, ...(cur.pending ? { dogsPending: cur.pending } : {}) });

  // ── TVOJI PSI → zápis na server (e-mail + psi), BEZ kódu: kód odíde až po otázkach (`toCode`) ──
  // PLYNULO (Matej 14. 12. 2026): zápis beží NA POZADÍ, kým človek odpovedá na otázky; `toCode` naň počká.
  // Zlyhanie ho vráti na krok so psami s chybou (tam sa dá opraviť e-mail či meno).
  // Späť na krok so psami (`count`) s chybou; chybu nastav až po prechode, inak ju zmaže efekt `[step]`.
  const backWithErr = (msg: string) => { regRef.current = null; regSigRef.current = null; go('count'); window.setTimeout(() => setErr(msg), 80); };
  const register = (next: Step | null = 'bond') => {
    const sig = regSig();
    // Ten istý zápis ešte beží (alebo už prešiel) → nový sa nespúšťa, `toCode` počká na ten prvý.
    if (regRef.current && regSigRef.current === sig) { if (next) go(next); return; }
    regSigRef.current = sig;
    regRef.current = registerFreeInApp(lang, { onboard: true, sendCode: false }).then((r) => {
      if (!r.ok) {
        backWithErr(r.error === 'email' ? tx('errEmail', 'Check your e-mail address.') : r.error === 'photo' ? tx('errPhoto', 'The photo is still uploading. Try again in a moment.') : tx('errSave', 'Something went wrong. Try again.'));
        return false;
      }
      setOnb({ rejected: [], recheck: false, regSig: sig });
      track('onboard_registered', { dogs: 1 + useDogyptStore.getState().extraDogs.length, first: onb.now === 1 && onb.passed === 0, years: onb.years });
      return true;
    }).catch(() => { backWithErr(tx('errSave', 'Something went wrong. Try again.')); return false; });
    if (next) go(next);
  };

  // ── ČO ŤA ZAUJÍMA → kód (aj s odpoveďami o človeku) ──
  const toCode = async () => {
    if (busy) return;
    setBusy(true); setErr(null);
    // Zápis psov ešte beží na pozadí? Počkaj naň — kód bez účtu by nemal kam ísť.
    if (regRef.current && !(await regRef.current)) { setBusy(false); return; }
    const r = await sendLoginCode(lang, useDogyptStore.getState().email, humanOf(readOnb()));
    setBusy(false);
    if (!r.ok) { setErr(tx('errSave', 'Something went wrong. Try again.')); return; }
    setCode('');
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
      clearVstupDraft(); // účet je overený — ďalej drží koncept server (krst)
      // Odpovede o človeku do profilu JA (to isté pole `human`, žiadne nové miesto na údaje o človeku).
      await saveHuman(humanOf(onb)).catch(() => null);
      track('onboard_verified');
      // Číslo psa sa pri Vstupe NEPRIDEĽUJE (Matej 12. 12.: B — až pri krste s fotkou).
      // Odhalenie odznaku SLUŽOBNÍK — na webe aj v appke; ďalej vedie jeho tlačidlo (`leave`).
      setBusy(false);
      go('badge');
      return;
    } catch {
      setErr(tx('errSave', 'Something went wrong. Try again.'));
    }
    setBusy(false);
  };
  // `callLogin` pri 429/5xx nehádže — bez kontroly ťuk nepovedal nič, ani keď kód neodišiel.
  const resend = async () => {
    const pend = readPending();
    if (!pend?.email || resent) return;
    setResent(true); setErr(null);
    let ok = false, status = 0;
    try {
      const r = await callLogin({ action: 'send', email: pend.email, lang });
      status = r.status;
      ok = r.status >= 200 && r.status < 300 && r.data.ok !== false;
    } catch { /* sieť */ }
    if (resentTimer.current) window.clearTimeout(resentTimer.current);
    if (ok) { resentTimer.current = window.setTimeout(() => setResent(false), 30_000); return; }
    setResent(false);
    setErr(status === 429 ? tx('errRate', 'Too many attempts. Wait a moment and try again.') : tx('errSave', 'Something went wrong. Try again.'));
  };

  const main = cards[0];

  /** JEDNA HLAVIČKA pre každý krok (Matej 12. 12.: *„ikonky budú tých istých rozmerov a obsahy budú v tých istých
   *  výškach a pozíciách… aby človek mal pocit, že je to jeden koncept"*). AINUBIS má všade tú istú veľkosť,
   *  podnadpis drží miesto na dva riadky, obsah začína v tej istej výške (stage je zarovnaný hore, `.ob-top-stage`). */
  const escVars = (v: Record<string, string>) => Object.fromEntries(Object.entries(v).map(([k, x]) =>
    [k, String(x ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')]));
  const head = (key: string, title: string, sub: string, vars: Record<string, string> = {}, titleKey = `${key}.title`, subKey = `${key}.sub`) => (
    <div className="ob-top">
      {/* Holá ikonka AINUBISA bez krúžku, ako na bráne E (Matej 13. 12.: „zrušil krúžok nech je holá ikonka ako v prvom kroku“). */}
      <img className="ob-ainubis" src="/onboard/ic/ainubis-pes.webp" alt="" draggable={false} style={{ width: MEDAL + 16, height: MEDAL + 16 }} />
      <h1 className="ob-h1">{tx(titleKey, title, { dog: dogName, ...vars })}</h1>
      {/* 🔒 Premenné (meno psa, e-mail) idú do HTML ESCAPOVANÉ — meno `<img onerror>` by sa inak vykonalo (test 13. 12. 2026). */}
      <p className="ob-sub" dangerouslySetInnerHTML={{ __html: tx(subKey, sub, escVars({ dog: dogName, ...vars })) }} />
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
      <div className={`ob-hello${noDog ? '' : ' is-rule'}`}>
        {/* Po „Nemám psa“ sa vymení aj nadpis, nie len tlačidlá (Matej 13. 12. 2026: *„prečo tam zostane ten text z prvej obrazovky?“*). */}
        {noDog
          ? head('hello', 'ONLY PAWS.', 'Without a dog you cannot get in. The day a dog comes into your life, I will open the gate for you! Have a look at all the dogs who are already with us.', {}, 'hello.noDogTitle', 'hello.noDogSub')
          : head('hello', 'Hello, human.', 'I am <b>AINUBIS</b>, the digital guide and guardian of DOGYPT. The first rule of entry: <b>no entry without a dog.</b>')}
        {noDog ? (<>
          {/* Pás psov steny medzi textom a CTA (Matej 15. 12.: *„dajme ten pás psov, niečo ľahšie“*). */}
          <NoDogStrip />
          <div className="ob-nodog">
            <button type="button" className="hf-cta" onClick={() => navigate('/hall')}>{tx('hello.wall', 'See the Hall of Dogs')}</button>
            <button type="button" className="hf-skip" onClick={() => setNoDog(false)}>{tx('hello.back', 'Wait, I do have a dog')}</button>
          </div>
        </>) : (
          // Matej 11. 12.: *„obrázky by mali byť v jednotlivých CTA = klikateľné bloky obrázok + popis"* —
          // dlaždica `.hf-pick` (materiál voľby z heroflowu), značka = dopravná (biely kruh, zelený/červený lem).
          <div className="ob-choice">
            <button type="button" className="hf-pick is-pale ob-door ok" onClick={() => { track('onboard_hello', { dog: true }); go('pack'); }}>
              <img src="/onboard/ic/brana-so-psom.webp" alt="" />
              <span className="tx"><b>{tx('hello.yes', 'I have a dog')}</b><small>{tx('hello.ok', 'Entry allowed')}</small></span>
            </button>
            <button type="button" className="hf-pick is-pale ob-door no" onClick={() => { track('onboard_hello', { dog: false }); setNoDog(true); }}>
              <img src="/onboard/ic/brana-bez-psa.webp" alt="" />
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
    // Kolo 9 (Matej 11. 12.: *„všetko na sebe natlačené a malinké… aby to vyzeralo ľahko a jednoducho"*): DVE skupiny —
    // 12. 12.: dve dlaždice (psy dnes · psy predtým) a pod nimi blok Počet rokov v službe na celú šírku.
    const yearOpts = [...(onb.yearsSet ? [] : [{ value: '', label: '—' }]), ...Array.from({ length: YEARS_SELECT + 1 }, (_, i) => ({ value: i, label: String(i) }))];
    // 13. 12.: KROK 4 = mená psov (počty z kroku 3) + prvý pes + roky v službe. Na konci vzniká konto a odíde kód.
    const ok4 = cardDone(main) && onb.yearsSet && onb.now + onb.passed >= 1;
    body = (
      <div className="ob-hello has-dock">
        {head('count', 'Your dogs', 'What are their names? The rest you can fill in later in the app.')}
        {/* Matej 12. 12.: do 3 psov riadky pod sebou, od 4 mriežka 2 stĺpcov v okne s vlastným posúvaním — obrazovka ostáva rovnako vysoká. */}
        <div className="hf-block hf-carved ob-pack"><span className="hf-carved-rim" aria-hidden /><div className="hf-plate">
          <p className="hf-legend ob-pk-you">{tx('pack.dogs', 'Your pack')}{cards.length > 1 ? ` · ${cards.length}` : ''}</p>
          <div className={cards.length > 3 ? 'ob-pkgrid' : 'ob-pkrows'}>
            {cards.map((c, i) => (
              <label key={c.key} className="ob-pk">
                <img src={c.life === 'deceased' ? '/icons/sys/psi-anjel.webp' : '/icons/sys/zivuca-legenda.webp'} alt="" />
                <input className="hf-field ob-name" placeholder={i === 0 ? tx('pack.dogName', 'Dog’s name') : tx('dogN', 'Dog {n}', { n: String(i + 1) })}
                  value={c.name} maxLength={60} onChange={(e) => patchCard(c.key, { name: e.target.value })}
                  enterKeyHint="done" onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
              </label>
            ))}
          </div>
        </div></div>
        {/* „Môj prvý pes“ ZRUŠENÉ (Matej 13. 12.: *„nechápem to môj prvý… asi to dajme celkom preč, bude zjavné ak dá 1 pes bez psy predtým“*). */}
        {/* Matej 12. 12.: *„pod tým bude blok na celú šírku: Počet rokov v službe"* — roky ako SLUŽOBNÍK. */}
        <div className="ob-years">
          <img src={`/icons/pack/rank/servant-${onb.yearsSet ? tier : 0}.webp`} alt="" />
          <span className="tx"><b>{tx('count.yearsTitle', 'Years of service')}</b><small>{tx('count.yearsWhy', 'Count every year you have had a dog, from childhood until today. Not just with the last one, with all of them.')}</small></span>
          <PaleSelect width={92} value={onb.yearsSet ? y : ''} ariaLabel={tx('count.yearsTitle', 'Years of service')} options={yearOpts}
            onChange={(v) => v !== '' && setOnb({ years: +v, yearsSet: true })} />
        </div>
        {err && <p className="ob-err">{err}</p>}
        <button type="button" className="hf-cta hf-dock" disabled={!ok4 || busy} onClick={finishPack}>{tx('continue', 'Continue')}</button>
      </div>
    );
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
        {head('needs', 'What are you into?', 'Every dog person deals with something different, yet deep down we all deal with the same thing…')}
        <div className="ob-needs">{NEEDS.map((n) => {
          const on = picked.includes(n.id);
          const cls = `hf-pick is-pale ob-need${on ? ' on' : ''}${!on && picked.length >= NEEDS_MAX ? ' is-off' : ''}`;
          // „Iné" vybrané = políčko na vlastné slová PRIAMO v dlaždici (pod mriežkou by obrazovka pretiekla).
          if (n.id === 'other' && on) return (
            <div key={n.id} role="button" tabIndex={0} aria-pressed className={`${cls} ob-need--input`} onClick={(e) => { if (e.target === e.currentTarget) toggle(n.id); }}>
              <img src={n.icon} alt="" onClick={() => toggle(n.id)} />
              <input className="ob-otherin" autoFocus placeholder={tx('needs.otherPh', 'Your own words')} value={onb.needsOther || ''} maxLength={120}
                onChange={(e) => setOnb({ needsOther: e.target.value })} enterKeyHint="done" onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
            </div>
          );
          return (
            <button key={n.id} type="button" className={cls} aria-pressed={on} onClick={() => toggle(n.id)}>
              <img src={n.icon} alt="" />
              <span className="tx"><b>{tx(`needs.${n.id}`, n.id)}</b><small>{tx(`needs.${n.id}Sub`, '')}</small></span>
            </button>
          );
        })}</div>
        <p className="ob-later">{picked.length}/{NEEDS_MAX}</p>
        {err && <p className="ob-err">{err}</p>}
        <button type="button" className="hf-cta hf-dock" disabled={picked.length < 1 || busy} onClick={() => { track('onboard_needs', { needs: picked }); void toCode(); }}>{busy ? tx('pack.sending', 'Sending the code…') : tx('continue', 'Continue')}</button>
      </div>
    );
  } else if (step === 'pack') {
    // TVOJA SVORKA (Matej 12. 12. 2026): *„na jednej obrazovke by boli mená psov, majiteľa a e-mail… žiadna fotka ani
    // narodeniny"*. Riadky = počty z kroku Tvoji psi (živí → živá legenda, zosnulí → psí anjel). Stačí meno prvého psa.
    // 13. 12.: KROK 3 = človek (meno, e-mail) + počty psov (dnes / predtým). Ďalej `toDogs` pripraví karty na mená.
    const ok = !!s.ownerName.trim() && EMAIL_RE.test(s.email.trim().toLowerCase()) && onb.now + onb.passed >= 1;
    body = (
      <div className="ob-hello has-dock">
        {head('pack', 'Me, the dog person', 'Remember every dog you have been a master to in your life.')}
        <div className="hf-block hf-carved ob-pack"><span className="hf-carved-rim" aria-hidden /><div className="hf-plate">
          <div className="ob-pk-me">
            <input className="hf-field" placeholder={tx('yourName', 'Your name')} value={s.ownerName} maxLength={60} onChange={(e) => s.setOwnerName(e.target.value)}
              enterKeyHint="next" onKeyDown={(e) => { if (e.key === 'Enter') ((e.currentTarget.parentElement?.querySelector('input[type=email]') as HTMLInputElement | null) ?? e.currentTarget).focus(); }} />
            <input className="hf-field" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" enterKeyHint="done" placeholder={tx('email', 'E-mail')} value={s.email} onChange={(e) => s.setEmail(e.target.value.trim())}
              onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
            {mailSuggest(s.email, lang).length > 0 && (
              <div className="ob-mailsug">
                {/* onMouseDown + preventDefault: ťuk na návrh nezoberie poli fokus, klávesnica ostane hore. */}
                {mailSuggest(s.email, lang).map((m) => (
                  <button key={m} type="button" className="hf-dpill" onMouseDown={(e) => e.preventDefault()} onClick={() => s.setEmail(m)}>{m.slice(m.indexOf('@'))}</button>
                ))}
              </div>
            )}
          </div>
        </div></div>
        <div className="ob-qs">
          <div className="ob-q">
            <img src="/icons/sys/zivuca-legenda.webp" alt="" />
            <span className="q">{tx('count.qNow', 'Dogs today')}</span>
            <PaleSelect width={92} value={onb.now} ariaLabel={tx('count.qNow', 'Dogs today')} options={num(10)}
              onChange={(v) => setOnb({ now: +v, first: false })} />
          </div>
          <div className="ob-q">
            <img src="/icons/sys/psi-anjel.webp" alt="" />
            <span className="q">{tx('count.qPassed', 'Dogs before')}</span>
            <PaleSelect width={92} value={onb.passed} ariaLabel={tx('count.qPassed', 'Dogs before')} options={num(20)}
              onChange={(v) => setOnb({ passed: +v, first: false })} />
          </div>
        </div>
        <button type="button" className="hf-cta hf-dock" disabled={!ok || busy} onClick={() => void toCount()}>{tx('continue', 'Continue')}</button>
      </div>
    );
  } else if (step === 'badge') {
    // ODHALENIE (Matej 12. 12.): *„po potvrdení nastane animácia REVEAL ako máme v appke + haptika jemná vibrácia, žiara/slnko
    // pruhy, bez ainubisovej ikonky… celá obrazovka bude lapisom bez horného progresbaru"*. Materiál = momenty appky
    // (`MOMENT_CSS`: .pkm--obrad lapis, lúče, nárast odznaku so žiarou), vlastné len rozloženie. Vracia sa nižšie mimo šatu.
    const y = onb.years;
    // KRST JE AJ NA WEBE (22. 12. 2026, appky sú v obchodoch): appku ponúkne až Dnešný sumár — telefón „Stiahnuť appku“ + web,
    // PC web + QR (Matej 13. 12., B + C). Predtým by odznak po zapnutí `APP_IN_STORES` poslal PC cez `/get` na úvod webu bez krstu.
    const tgt = { href: '/login?app=1&joined=1', store: false };
    const leave = () => {
      try { localStorage.removeItem(ONB_KEY); } catch { /* */ }
      clearVstupDraft();
      track('onboard_done', { store: tgt.store, app: IS_APP });
      // KRST hneď po odznaku (Matej 12. 12. 2026, varianta A: krst je povinný). Store sa NEMAŽE — nesie psov
      // zo Vstupu, krst ich len doplní. Kto má appku stiahnuť (web, appka v obchodoch), ten krst dostane v appke.
      if (!tgt.store) { setKrst(true); navigate(KRST_START, { replace: true }); return; }
      window.location.href = tgt.href;
    };
    return (
      <div className="pkm pkm--obrad ob-rev" role="dialog" aria-modal="true">
        <style>{B3_CSS}{MOMENT_CSS}{REVEAL_CSS}</style>
        <div className="pkm-col">
          <span className="pkm-eb">{tx('badge.first', 'Your first badge')}</span>
          <div className="ob-rev-stage" aria-hidden>
            <span className="ob-rev-sun" />
            <span className="ob-rev-glow" />
            <img className="ob-rev-shield" src={`/icons/pack/rank/servant-${servantTier(y)}.webp`} alt="" />
          </div>
          <h1 className="ob-rev-name">{tx('badge.servantTitle', 'Servant')} <span>LVL {y}</span></h1>
          {/* Matej 12. 12.: *„rozsegmentujme ten text a personalizujme — GRATULUJEME meno… teraz nasleduje… predtým prázdny riadok"*. */}
          <p className="ob-rev-hi">{(s.ownerName.trim().split(/\s+/)[0] || '') ? tx('badge.hi', 'Congratulations, {name}!', { name: s.ownerName.trim().split(/\s+/)[0] }) : tx('badge.hiNoName', 'Congratulations!')}</p>
          <p className="ob-rev-txt">{tx('badge.rev1', 'This badge cannot be bought, you have to earn it. In DOGYPT we count every year of service and every little pile picked up after our partners.')}</p>
          <p className="ob-rev-txt ob-rev-next">{tx('badge.rev2', 'Next comes the welcome ritual: the baptism of your dogs!')}</p>
          <div className="pkm-acts">
            <button type="button" className="pk-b3 pk-b3--gold" onClick={leave}>{tgt.store ? tx('code.download', 'Download the app') : tx('badge.cta2', 'To the baptism')}</button>
          </div>
        </div>
      </div>
    );
  } else {
    const pend = readPending();
    body = (<>
      {/* Celý e-mail, nie maskovaný — je to vlastné zariadenie a preklep musí byť VIDNO (13. 12. 2026). */}
      {head('code', 'One last thing', 'We sent a code to {mail}.', { mail: pend?.email || pend?.masked || '' })}
      <div className="hf-block hf-carved"><span className="hf-carved-rim" aria-hidden /><div className="hf-plate">
        <input className="ob-code" inputMode="numeric" autoComplete="one-time-code" maxLength={pend?.codeLength || 6} value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder={'•'.repeat(pend?.codeLength || 6)} />
        {/* „Vložiť kód“ hneď pod poľom, nech ho klávesnica nezakryje (14. 12. 2026, ten istý recept ako brána appky). */}
        {!code && <button type="button" className="pk-b3" style={{ width: '100%', height: 48, fontSize: 18 }} onMouseDown={(e) => e.preventDefault()} onClick={async () => {
          const n = pend?.codeLength || 6;
          try {
            const c = (await navigator.clipboard.readText()).replace(/\D/g, '').slice(0, n);
            if (c) { setErr(null); setCode(c); return; }
          } catch { /* schránku iOS nevydal */ }
          setErr(t('appEntry.code.pasteHint'));
        }}>{t('appEntry.code.paste')}</button>}
        {err && <p className="ob-err">{err}</p>}
        <button type="button" className="hf-cta hf-dock" disabled={busy || code.length < (pend?.codeLength || 6)} onClick={verify}>{tx('pack.cta3', 'Create account')}</button>
        <button type="button" className="hf-skip" onClick={() => void resend()} disabled={resent}>{resent ? tx('code.sentAgain', 'Code sent') : tx('code.again', 'Send the code again')}</button>
        {/* Preklep v e-maile: späť na Ja, psíčkar — po oprave nový zápis (iný podpis) a nový kód na správnu adresu. */}
        <button type="button" className="hf-skip" onClick={() => { savePending(null); setOnb({ mailFix: true }); go('pack'); }}>{tx('code.change', 'Change e-mail')}</button>
      </div></div>
    </>);
  }

  return (
    <div className="hf-pale flex flex-col h-[100dvh] overflow-hidden">
      <Sheets list={[SHEET_PALE, SHEET_MEDAL, SHEET_CARVE, SHEET_SCROLL, SHEET_PATRON]} /><style>{CSS}</style>
      {/* HLAVIČKA VSTUPU (14. 12. 2026, Matej: *„preč logo zo stredu — v strede bude šípka dozadu“*): len šípka
          v strede, bez loga a bez vlajky (jazyk sa vyberá na bráne). `data-flow-topbar` = podľa jej spodnej hrany
          sa kladie progresbar (flowRedress), ten je až od 3. kroku. */}
      <div className="hf-topbar ob-bar flex-shrink-0" data-flow-topbar>
        <button type="button" className="ob-back" onClick={back} aria-label={t('nav.aria.back')}><HandArrowLeft size={20} /></button>
      </div>
      <div className="hf-stage ob-top-stage" ref={stageRef} onKeyDown={onFieldKey}><div className="w-full max-w-xl flex flex-col items-center" style={{ gap: 12 }}>{body}</div></div>
    </div>
  );
}
