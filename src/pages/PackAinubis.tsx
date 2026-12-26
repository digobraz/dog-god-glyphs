// ════════════════════════════════════════════════════════════════════════════
// AINUBIS — `/pack/ainubis` = VAULT podľa nákresu v5 (2026-09-21)
// ────────────────────────────────────────────────────────────────────────────
// Zadanie `plany/zadanie-ainubis-vault-pristatie-2026-09-21.md`. Nahrádza kostru
// so siedmimi dlaždicami (commity `880f04d`, `33aa5e11`), na ktorú Matej nekývol:
// *„na ničom takom sme sa nedohodli"*. Dohodnuté bolo „AINUBIS pristáva na VAULTE"
// — a VAULT je nákres `plany/nakres-vault-fasada-v5-2026-09-20.html`, nie mriežka.
// Mriežka by sa v novembri zbúrala a ľudia by sa ju medzitým naučili (lock §0).
//
// ČO TU JE — tri osi z locku `architektura-pack.md` §1.3.1:
//   · HORE ROVINA   VAULT · CHAT · (NÁSTENKA čoskoro) — iný obsah
//   · DOLE POHĽAD   MOZOG ⇄ DOGSCROLL — ten istý obsah, iný pohľad (len mobil;
//                   na PC stoja vedľa seba 40 / 60 ako v nákrese a ako mapa + zoznam)
//   · MOZOG         plátno `components/pack/vault/brainEngine.ts` (recept JADRO)
//
// ⚠️ KÔŠ 1 — „SOM DOMA" (lock §3). AINUBIS je miesto chrbtice: lišta je vidno vždy,
//    šípka späť tu NIE JE. CHAT je kôš 3 a otvára ho `ainubisBus` ako doteraz —
//    na mobile je to celoobrazovkový panel, v ktorom lišta mizne.
// ⚠️ OBRAZOVKA JE CELÁ PLOCHA, nie stĺpec. Preto nestojí na `PackLayout` (ten dáva
//    stĺpec `PACK_COL`), ale skladá si shell sama — ten istý vzor ako `PackMap`:
//    `PackBottomNav` + `MessagingOverlayHost` ako súrodenci plochy.
// ⚠️ ŠAT JE AINUBISOV, NIE PAPYRUS. Do `PAPER_ROUTES` routa NEPATRÍ; farby sa
//    NEPÍŠU ručne, berú sa z `AINUBIS.*` (AI-PALUBA v katalógu blokov).
// ⚠️ SVETY SÚ ZAMKNUTÉ V MOZGU, NIE DLAŽDICE. Obsah zatiaľ neexistuje, takže mozog
//    ukazuje tvar, klik na svet vedie na jeho upútavku v DOGSCROLLE a stred (hlava
//    AINUBISA) otvára chat — jediné, čo dnes naozaj žije.
// ✅ ROZHODNUTÉ 22. 9. 2026 (Matej nad `plany/nakres-vault-zamok-2026-09-22.html`):
//    · „dajme B svieti celý svet" — `?zamok` zanikol, mozog svieti vždy,
//    · „správy a oznam by som dal úplne hore a pod to prepínač" + „riadok s ikonkou
//      mena ako máme v /map" → prvý riadok = `PackIdentityBar` s oznamom v strede,
//      druhý = roviny,
//    · „nazvať to dogscroll namiesto vault (vault je celá sekcia)" → ráno premenované,
//      o hodinu VRÁTENÉ (Matej: „mal si pravdu … hore bude prepínač - vault a dolu
//      namiesto list bude dogscroll/brain"). HORE ROVINA = VAULT · CHAT · BOARD (iný
//      obsah), DOLE POHĽAD = DOGSCROLL ⇄ BRAIN (ten istý obsah, iný pohľad).
// 🚩 OTVORENÉ: chat ako rovina hore + stred mozgu ako vstup (postavené podľa odporúčania).
// ════════════════════════════════════════════════════════════════════════════
import { PAPER_BG } from '@/components/pack/packTheme';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { PackBottomNav, MessagingOverlayHost } from '@/components/pack/PackLayout';
import { PackKomnaty, komnataBezi } from '@/components/pack/PackKomnaty';
import { KOMNATY_ON } from '@/lib/env';
import { PackIdentityBar } from '@/components/pack/PackIdentityBar';
import { usePackIdentity, type PackIdentity } from '@/components/pack/usePackIdentity';
import { useMagnetPreview, usePackNavigate, isFreeScrollCode, MagnetAinubisBlock, type LockWhat } from '@/components/pack/magnetPreview';
import {
  PACK_R, PACK_SPACE, PACK_TEXT, PACK_HEAD, FONT_TITLE, FONT_UI, STAGE_CSS, PACK_TOPROW, PAGE_AIR,
} from '@/components/pack/packTheme';
import { GRAB_CSS, PACK_BOX } from '@/components/pack/packTheme';
import { PackPopup } from '@/components/pack/PackPopup';
import {
  AINUBIS, AI_GLASS, AI_BREATHE_CSS, AI_PANEL_SHADOW, AI_FOCUS, aiWorld, BRAIN_STATE, AI_WORLD,
} from '@/components/pack/ainubisSkin';
import { VaultWall, VAULT_WALL_CSS } from '@/components/pack/vault/VaultWall';
import { VAULT_SOURCE_TOTALS } from '@/components/pack/vault/vaultSources';
import { useLearner } from '@/components/pack/vault/useLearner';
import { RANK_BADGE_ON, learnerRingVars } from '@/components/pack/profile/rankBadge';
import { weekStreak } from '@/components/pack/vault/weekStreak';
import { SCROLL_DEMO, useDemoScrolls, usePublicScrolls, useScrollState, useReadsReady, useReads, pickText, podLang, type DemoScroll } from '@/components/pack/vault/vaultScrolls';
import { VaultKnowledge, KNOW_CSS } from '@/components/pack/vault/VaultKnowledge';
import { firstNameFrom } from '@/lib/pilgrimName';
import { ScrollCard, ScrollView, SCROLL_CSS, SCROLL_CARD_CSS, scrollUI, circleName as scrollCircle } from '@/components/pack/vault/ScrollParts';
import { openAinubis, setPodcastNext, setAinubisPlaneHost, onAinubisPlaneBack } from '@/lib/ainubisBus';
import { APP_NEW, POD_PLAYER_ON, WEEK_STREAK_ON } from '@/lib/packFlags';
import { podOpen, podOpenLast } from '@/components/pack/vault/PodPlayer';
import { useT, useLang } from '@/i18n/LanguageContext';
import { VAULT_WORLDS } from '@/components/pack/vault/worlds';
import { VAULT_CIRCLES } from '@/components/pack/vault/circles';
import { mountBrain, type BrainHandle, type BrainLayer } from '@/components/pack/vault/brainEngine';
import ainubisHead from '@/assets/ainubis-head.webp';
import { HandArrowLeft, HandLock, HandSearch, HandPaw, HandStar, HandPlus, HandForward, HandCheck } from '@/components/pack/HandIcons';
import { BackIc, LockIc, SearchIc, CheckIc } from '@/components/app/sysSwap';
import { SysIcon, SearchMark } from '@/components/pack/SysIcon';
import { useHideWhileScrolling } from '@/hooks/useHideWhileScrolling';
import { useSheetSwipe } from '@/components/pack/useSheetSwipe';
import { AI_LOGO, svetImg } from '@/components/pack/ainubis/3d/zaklad';

/* ⚠️ JEDNA HRANICA — tá istá ako na mape (`PackMap`: ≤1023 = mobilný pohľad
   s pilulkou ZOZNAM). Dve čísla by znamenali šírku, kde má mapa pilulku a VAULT nie. */
const PC_MIN = 1024;
/* Rezerva pod mozgom: lišta + pilulka na mobile, len lišta na PC. Mozog sa centruje
   do plochy nad ňou (nákres: `vol = H - 110`, tam bez lišty). */
const BOTTOM_MOBILE = 160;
const BOTTOM_PC = 112;
/* Ukážka zvitku s obrazom 3:4 na PC (3. 10. 2026) — rovnica šírky police:
   police = výška obrazu × 3/4 + stĺpec textu + okraje,
   výška obrazu = okno − ZV_CHROME (to isté, čo vnútri karty dá 100cqh − 2× md).
   ZV_CHROME = hlavička police 143 (zmerané na okne 1477×724: DOGSCROLLING + roviny;
               oznam OTVORENIE je v ukážke skrytý, s ním bolo 248) + zoznam hore lg 16 + dole BOTTOM_PC+xl 136 (rezerva na lištu,
               ktorá na PC zasahuje aj do police) + karta 2× md 24.
   ZV_SIDE   = zoznam 2× xl 48 + karta 2× md 24 + medzera obraz–text lg 16. */
const ZV_CHROME = 143 + PACK_SPACE.lg + BOTTOM_PC + PACK_SPACE.xl + 2 * PACK_SPACE.md;
const ZV_TEXT_COL = 340;
/** Trojica akcií pod obrazom: pilulka 36 + odsadenie 8. */
const ZV_ACTS = 44;
const ZV_SIDE = 2 * PACK_SPACE.xl + 2 * PACK_SPACE.md + PACK_SPACE.lg;

/** Posledný svet člena vo VAULTe: len pohodlie zariadenia, bez neho sa ukáže výber. */
const WORLD_STORE = 'dogypt_vault_world';
const CSS = `
${GRAB_CSS}
${AI_BREATHE_CSS}
/* TÉMY UZLA MOZGU — popup so zvitkami sveta alebo okruhu (mobil, 11. 11. 2026). */
.akv-syn-grp{display:flex;flex-direction:column;gap:${PACK_SPACE.sm}px;}
.akv-syn-grp + .akv-syn-grp{margin-top:${PACK_SPACE.lg}px;}
.akv-syn-h{margin:0;font:500 ${PACK_TEXT.label}px ${FONT_UI};letter-spacing:.22em;text-transform:uppercase;opacity:.7;}
.akv-syn-row{display:flex;align-items:center;justify-content:space-between;gap:${PACK_SPACE.sm}px;width:100%;min-height:48px;
  padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px;font:500 ${PACK_TEXT.body}px/1.35 ${FONT_UI};color:inherit;text-align:left;cursor:pointer;}
/* Popup tém patrí AINUBISOVI ⇒ jeho tmavý šat, nie papyrus (Matej 23. 11. 2026: „oprav to na ainubis brand“). Vzor: prehrávač podcastov. */
.ppu-root .ppu-sheet.akv-syn{background:linear-gradient(180deg,${AINUBIS.bg},${AINUBIS.bgDeep});color:${AINUBIS.ink};border-color:${AINUBIS.edgeStrong};}
.ppu-root .ppu-sheet.akv-syn .ppu-head h2{color:${AINUBIS.ink};}
.ppu-root .ppu-sheet.akv-syn .pk-grab{background:${AINUBIS.edgeStrong};}
.akv-syn .akv-syn-h{color:${AINUBIS.cyan};opacity:1;}
.akv-syn .akv-syn-row{border-radius:${PACK_R.tile}px;border:1px solid ${AINUBIS.edge};background:${AINUBIS.raised};color:${AINUBIS.ink};}
.akv-syn .akv-syn-row:hover{border-color:${AINUBIS.edgeStrong};background:rgba(${AINUBIS.cyanRGB},0.10);}
.akv-syn .akv-syn-row svg{color:${AINUBIS.cyan};}
${STAGE_CSS}
/* Som v AINUBISe ⇒ plávajúca guľa je duplikát a zavadzala filtrom (Matej 1. 11. 2026). */
body:has(.akv-root) .ainubis-launcher{display:none;}
/* Správy a upozornenia v AINUBISe BIELE, nie zlaté (Matej 1. 11. 2026: „žltá mi vadí"). Bodky
   (červená = členovia, cyan = AINUBIS) ostávajú. Prebíja inline farbu z PackNotifications. */
${APP_NEW ? '' : `.akv-top [data-mg="msgs"],.akv-top [data-mg="notif"]{color:#fff !important;}
.akv-top [data-mg="msgs"] img{filter:brightness(0) invert(1) !important;}`}
.akv-root{position:fixed;inset:0;overflow:hidden;background:${AINUBIS.surfaceBase};color:${AINUBIS.ink};
  font-family:${FONT_UI};--akv-panel:min(40vw,480px);}
/* Podsvietený displej, nie čierny obdĺžnik — dve mriežky ako v nákrese (.bg .mesh / .mesh8). */
.akv-bg{position:absolute;inset:0;pointer-events:none;
  background-image:
    linear-gradient(rgba(${AINUBIS.cyanRGB},0.06) 1px,transparent 1px),
    linear-gradient(90deg,rgba(${AINUBIS.cyanRGB},0.06) 1px,transparent 1px),
    linear-gradient(rgba(${AINUBIS.cyanRGB},0.10) 1px,transparent 1px),
    linear-gradient(90deg,rgba(${AINUBIS.cyanRGB},0.10) 1px,transparent 1px);
  background-size:24px 24px,24px 24px,192px 192px,192px 192px;}
.akv-bg::after{content:'';position:absolute;inset:0;
  background:radial-gradient(60vw 60vw at 85% 10%,rgba(${AINUBIS.cyanRGB},0.14),transparent 62%),
             radial-gradient(55vw 55vw at 70% 105%,rgba(${AINUBIS.glowRGB},0.12),transparent 62%);}

/* ── MOZOG ─────────────────────────────────────────────────────────────── */
.akv-brain{position:absolute;inset:0;}
.akv-brain canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;}
.akv-tip{position:absolute;z-index:5;pointer-events:none;opacity:0;transition:opacity 120ms ease;
  transform:translate(-50%,calc(-100% - ${PACK_SPACE.md}px));max-width:260px;
  padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px;border-radius:${PACK_R.tile}px;
  background:${AINUBIS.surface};border:1px solid ${AINUBIS.edgeStrong};box-shadow:${AINUBIS.panelShadow};
  font-size:${PACK_TEXT.label}px;line-height:1.4;color:${AINUBIS.inkDim};}
.akv-tip b{display:block;font-family:${FONT_UI};font-weight:600;font-size:${PACK_TEXT.label}px;
  letter-spacing:${PACK_HEAD.card.letterSpacing};text-transform:uppercase;color:${AINUBIS.ink};}
.akv-tip u{display:block;text-decoration:none;margin-top:${PACK_SPACE.xs}px;font-size:${PACK_TEXT.micro}px;
  letter-spacing:${PACK_HEAD.section.letterSpacing};text-transform:uppercase;color:${AINUBIS.ctaA};}

/* ── HORNÝ PÁS — ROVINY (vzor .trp-topbar: pás nad DOSTUPNOU šírkou) ────── */
/* VRCH A KRAJ = HORNÝ RAD /pack (5. 10. 2026): 20 zhora, 16 z boku — ako homepage, DOG ID
   a mobilná hlavička /map. Dovtedy 12/12 a kapsula správ zmenšená na 75×42. */
.akv-top{position:absolute;z-index:6;top:calc(env(safe-area-inset-top,0px) + ${PACK_TOPROW.top}px);
  left:${PAGE_AIR.side}px;right:${PAGE_AIR.side}px;display:flex;flex-direction:column;gap:${PACK_SPACE.sm}px;
  pointer-events:none;}
.akv-top > *{pointer-events:auto;}
.akv-toprow{display:flex;align-items:center;gap:${PACK_SPACE.sm}px;}
/* ── VÝŠKA PREPÍNAČA = VÝŠKA PREPÍNAČA NA /map (Matej 23. 9. 2026) ────────────
   Zadanie: „skúsme urobiť to aby bol header totožnej veľkosti — treba zmenšiť
   prepínače v ainubisovi". Merané na 390 px: mapa 33 px, AINUBIS mal 46.
   Dnes 35 (zvyšok je gap, ktorý mapa nemá).

   Rovnica, nie meranie po vykreslení:
     obal   4 + 4 padding + 1 + 1 border            = 10
     pilulka 4 + 4 padding + 1 + 1 border + 15 riadok = 25
                                                  spolu 35

   🔴 KĽÚČOVÉ: výšku ubralo PÍSMO, nie odsadenia. Mapa má 10 px (PACK_TEXT.micro),
   AINUBIS mal 12 — a riadok z 18 na 15 je 3 px z tých jedenástich. Preto sa zhoda
   dá dosiahnuť BEZ čísel mimo stupnice, hoci mapa sama ich používa (3 px a 5 px).
   Prvý pokus ich sem skopíroval; stráž check:pack ho zhodila a mala pravdu —
   základňa sa smie len zmenšovať. Pozor pri ďalšom ladení: ber PACK_SPACE, nie mapu. */
.akv-planes{flex:1 1 auto;min-width:0;display:flex;gap:${PACK_SPACE.xs}px;padding:${PACK_SPACE.xs}px;
  border-radius:${PACK_R.pill}px;background:${AINUBIS.surface};border:1px solid ${AINUBIS.edge};
  box-shadow:${AINUBIS.panelShadow};}
.akv-plane{flex:1 1 0;min-width:0;display:flex;align-items:center;justify-content:center;gap:${PACK_SPACE.xs}px;
  padding:${PACK_SPACE.xs}px ${PACK_SPACE.md}px;border-radius:${PACK_R.pill}px;border:1px solid transparent;
  background:transparent;color:${AINUBIS.inkDim};cursor:pointer;white-space:nowrap;
  font-family:${FONT_UI};font-weight:500;font-size:${PACK_TEXT.micro}px;line-height:15px;
  letter-spacing:0.02em;text-transform:uppercase;}
/* Písmo = čip, nie nadpis (5. 10. 2026): brand.md — chipy sú Space Grotesk, Cinzel patrí
   nadpisom a CTA. Do 5. 10. tu stál Cinzel 700/.14em a rovina sa bila s prepínačom na /map. */
/* Výber je PRIESVITNÝ TINT, nie plná plocha — AINUBIS vyberá cyanom (ainubisSkin). */
.akv-plane[aria-current="page"]{font-weight:600;color:${AINUBIS.ink};background:rgba(${AINUBIS.cyanRGB},0.16);
  border-color:${AINUBIS.edgeStrong};}
.akv-plane:disabled{cursor:default;color:${AINUBIS.inkFaint};}
.akv-plane em{font-style:normal;font-family:${FONT_UI};font-weight:500;font-size:${PACK_TEXT.micro}px;
  letter-spacing:${PACK_HEAD.section.letterSpacing};color:${AINUBIS.inkFaint};}
.akv-note{display:flex;flex-direction:column;gap:${PACK_SPACE.xs}px;padding:${PACK_SPACE.md}px ${PACK_SPACE.lg}px;
  border-radius:${PACK_R.tile}px;border:1px solid ${AINUBIS.ctaEdge};background:${AINUBIS.ctaTint};
  box-shadow:0 0 24px ${AINUBIS.glowTint};}
.akv-note b{font-family:${FONT_UI};font-weight:600;font-size:${PACK_TEXT.label}px;letter-spacing:${PACK_HEAD.card.letterSpacing};
  text-transform:uppercase;color:${AINUBIS.ctaA};}
.akv-note p{margin:0;font-family:${FONT_UI};font-size:${PACK_TEXT.body}px;line-height:1.45;color:${AINUBIS.inkDim};}
.akv-note--t{margin-top:${PACK_SPACE.sm}px;}
.akv-note--l{display:none;}
@media (max-width:${PC_MIN - 1}px){
  /* Riadok pod menom má na mobile ~150 px — okruhy a zvitky ostávajú len na PC. */
  .akv-top .akv-stat-x{display:none;}
  /* S ostrými číslami (1487 KM · 70 TRIPS) ostáva na 390 px pre oznam ~70 px — do jedného
     riadku sa nezmestí. Radšej ZÁMERNE dva riadky než orezané „OPENS NO…" (náhľad 22. 9.). */

  /* Do 5. 10. 2026 tu stál prepis správy+zvonček na 32 px s odôvodnením „ako na mape“ —
     mapa ich mala vtedy už 44 v kapsule 99×54, takže prepis robil opak. Zrušený: kapsula
     má JEDNU veľkosť na každej obrazovke /pack. */
}

/* ── DOGSCROLL — vzor zoznamu na /map: HLAVIČKA STOJÍ, scrolluje len obsah ──
   (Matej 22. 9.: „vrch zamknutý nadpis, prepínače, filtre a scrolling len obsahy"). */
/* ── POLICA JE SKLENENÝ PANEL NAD PLÁTNOM (24. 9. 2026) ────────────────────
   Do 24. 9. to bol PLOCHÝ tmavý stĺpec: mozog vedľa neho svietil, polica nie,
   a hrana medzi nimi bola obyčajný predel. Teraz panel stojí NAD plátnom —
   presvitá cezeň a nesie na svojej hrane svetlo, takže obe polovice sú z toho
   istého prístroja. To je ten „punc" — nie viac farby, ale jedna hĺbka.
   🔴 ROZMAZANIE SI POLICA NEKRESLÍ — je to SKLENENÁ DOSKA z katalógu (.pk-stage,
      "podklad OBSAHU nad tapetou: tapetu rozmaže, ale nezakryje"). Prvý pokus mal
      vlastný backdrop-filter, stráž check:pack ho zhodila a mala pravdu.
      Farbu nesie povrch cez --pk-stage / --pk-stage-edge, presne ako to recept
      predpisuje; tu je AINUBISOVA, nie papyrusová.
   ⚠️ Doska je na PANELI, nie na kartách — rozmazanie na každej karte zvlášť je
      na mobile drahé a viditeľne seká rolovanie. */
.akv-scroll{position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;overflow:hidden;
  padding-top:var(--akv-top-h,112px);border-radius:0;border-width:0 1px 0 0;
  --pk-stage:linear-gradient(180deg,rgba(7,16,25,0.92) 0%,rgba(3,7,12,0.97) 100%);
  --pk-stage-edge:rgba(${AINUBIS.cyanRGB},0.16);
  ${AI_PANEL_SHADOW}}
/* Svetelná niť na pravej hrane police — zhora jasná, dole zhasnutá. */
.akv-scroll::after{content:'';position:absolute;top:0;bottom:0;right:0;width:1px;pointer-events:none;
  background:linear-gradient(180deg,rgba(${AINUBIS.cyanRGB},0.55) 0%,rgba(${AINUBIS.cyanRGB},0.06) 55%,transparent 100%);}
.akv-lhead{flex:0 0 auto;width:100%;max-width:${520 + 2 * PACK_SPACE.lg}px;margin:0 auto;
  display:flex;flex-direction:column;gap:${PACK_SPACE.md}px;
  padding:0 ${PACK_SPACE.lg}px ${PACK_SPACE.md}px;border-bottom:1px solid ${AINUBIS.edge};}
.akv-list{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;
  padding:${PACK_SPACE.lg}px ${PACK_SPACE.lg}px ${BOTTOM_MOBILE + PACK_SPACE.xl}px;}
.akv-col{max-width:520px;margin:0 auto;display:flex;flex-direction:column;gap:${PACK_SPACE.lg}px;}
.akv-title{margin:0;font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.h1}px;line-height:1.1;
  letter-spacing:${PACK_HEAD.card.letterSpacing};text-transform:uppercase;color:${AINUBIS.ink};}
.akv-claim{margin:${PACK_SPACE.xs}px 0 0;font-size:${PACK_TEXT.body}px;color:${AINUBIS.inkDim};}
/* Riadok pod menom je flex s medzerou — obal je len skupina na skrytie, nie ďalší prvok. */
.akv-stat-x{display:contents;}

/* FILTRE — tri roletky z nákresu v5 (SVET · TYP · STAV). */
.akv-filters{display:flex;gap:${PACK_SPACE.sm}px;}
.akv-dd{position:relative;flex:1 1 0;min-width:0;}
/* SVET nesie najdlhší text („Všetky svety") — na 390 px by sa pri rovnakom podiele orezal. */
.akv-dd:first-child{flex-grow:1.4;}
.akv-ddb{width:100%;display:flex;align-items:center;justify-content:space-between;gap:${PACK_SPACE.xs}px;
  padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px;border-radius:${PACK_R.pill}px;border:1px solid ${AINUBIS.edge};
  background:transparent;color:${AINUBIS.inkDim};cursor:pointer;white-space:nowrap;
  font-family:${FONT_UI};font-weight:500;font-size:${PACK_TEXT.label}px;}
.akv-ddb > span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.akv-root{--pk-arrow:${PAPER_BG};}
/* appka: šípky v AINUBISovi sú bledé, aj tie, čo si farbu nesú z ikonky (Matej 9. 11.) */
html.papyrus3d .akv-root .wp-go svg{color:${PAPER_BG}!important;}
.akv-ddb:disabled .akv-chev{opacity:0.35;}
.akv-ddb .akv-chev{flex:0 0 auto;display:inline-flex;transform:rotate(-90deg);opacity:0.8;}
.akv-dd.is-set .akv-ddb,.akv-dd.is-open .akv-ddb{color:${AINUBIS.cyan};border-color:${AINUBIS.edgeStrong};
  background:rgba(${AINUBIS.cyanRGB},0.14);}
.akv-ddb:disabled{cursor:default;color:${AINUBIS.inkFaint};}
.akv-ddp{position:absolute;z-index:9;top:calc(100% + ${PACK_SPACE.xs}px);left:0;min-width:100%;max-height:320px;overflow-y:auto;
  padding:${PACK_SPACE.xs}px;border-radius:${PACK_R.tile}px;background:${AINUBIS.bg};
  border:1px solid ${AINUBIS.edgeStrong};box-shadow:${AINUBIS.panelShadow};}
.akv-ddp button{display:flex;width:100%;align-items:center;gap:${PACK_SPACE.sm}px;text-align:left;white-space:nowrap;
  padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px;border-radius:${PACK_R.field}px;border:1px solid transparent;
  background:transparent;color:${AINUBIS.inkDim};cursor:pointer;font-family:${FONT_UI};font-size:${PACK_TEXT.body}px;}
.akv-ddp button:hover{background:rgba(${AINUBIS.cyanRGB},0.10);color:${AINUBIS.cyan};}
.akv-ddp button[aria-selected="true"]{color:${AINUBIS.cyan};}

/* HĽADANIE — vzor .trp-mapsearch. Písmo 16 px: pod ním iOS pri ťuknutí priblíži stránku. */
.akv-search{display:flex;align-items:center;gap:${PACK_SPACE.sm}px;min-width:0;
  padding:0 ${PACK_SPACE.md}px;border-radius:${PACK_R.pill}px;color:${AINUBIS.inkFaint};
  ${AI_GLASS}}
.akv-search:focus-within{${AI_FOCUS}}
.akv-search input{flex:1 1 auto;min-width:0;background:transparent;border:0;outline:0;
  padding:${PACK_SPACE.sm}px 0;color:${AINUBIS.ink};font-family:${FONT_UI};font-size:${PACK_TEXT.lead}px;}
.akv-search input::placeholder{color:${AINUBIS.inkFaint};}
/* Natívny krížik prehliadača = holý znak mimo brandu (pole NOT IN THE BRAND). */
.akv-search input::-webkit-search-cancel-button{-webkit-appearance:none;display:none;}
.akv-empty{margin:0;text-align:center;font-size:${PACK_TEXT.body}px;color:${AINUBIS.inkFaint};}

/* VRSTVY — PRAVÝ KRAJ nad mozgom, vzor /map (.trp-ctlstack + .trp-layersdd):
   okrúhle tlačidlo, panel sa otvára DOĽAVA. Farebná bodka = farba vrstvy v mozgu. */
.akv-ctl{position:absolute;z-index:6;right:${PACK_SPACE.md}px;top:var(--akv-top-h,112px);}
.akv-ctlbtn{width:40px;height:40px;display:flex;align-items:center;justify-content:center;cursor:pointer;
  border-radius:${PACK_R.pill}px;background:${AINUBIS.surface};border:1px solid ${AINUBIS.edge};box-shadow:${AINUBIS.panelShadow};}
.akv-ctlbtn i{width:18px;height:18px;background:${AINUBIS.inkDim};
  -webkit-mask:url(/icons/pack/layers.svg) center/contain no-repeat;mask:url(/icons/pack/layers.svg) center/contain no-repeat;}
.akv-ctlbtn[aria-expanded="true"]{border-color:${AINUBIS.edgeStrong};background:rgba(${AINUBIS.cyanRGB},0.16);}
.akv-ctlbtn[aria-expanded="true"] i{background:${AINUBIS.cyan};}
.akv-lpanel{position:absolute;top:0;right:calc(100% + ${PACK_SPACE.sm}px);width:220px;display:flex;flex-direction:column;
  gap:${PACK_SPACE.xs}px;padding:${PACK_SPACE.md}px;border-radius:${PACK_R.tile}px;background:${AINUBIS.bg};
  border:1px solid ${AINUBIS.edgeStrong};box-shadow:${AINUBIS.panelShadow};}
.akv-lpanel > b{margin:0 0 ${PACK_SPACE.xs}px ${PACK_SPACE.xs}px;font-weight:500;font-size:${PACK_TEXT.micro}px;
  letter-spacing:${PACK_HEAD.label.letterSpacing};text-transform:uppercase;color:${AINUBIS.inkFaint};}
.akv-lyr{display:flex;align-items:center;gap:${PACK_SPACE.sm}px;width:100%;text-align:left;white-space:nowrap;cursor:pointer;
  padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px;border-radius:${PACK_R.field}px;border:1px solid transparent;
  background:transparent;color:${AINUBIS.inkDim};font-family:${FONT_UI};font-weight:500;font-size:${PACK_TEXT.body}px;}
.akv-lyr u{width:8px;height:8px;flex:0 0 auto;border-radius:${PACK_R.pill}px;text-decoration:none;}
.akv-lyr em{margin-left:auto;font-style:normal;font-size:${PACK_TEXT.micro}px;color:${AINUBIS.inkFaint};}
.akv-lyr[aria-pressed="true"]{color:${AINUBIS.cyan};background:rgba(${AINUBIS.cyanRGB},0.16);border-color:${AINUBIS.edgeStrong};}
.akv-lyr:disabled{cursor:default;color:${AINUBIS.inkFaint};}
.akv-lyr:disabled u{opacity:0.45;}
/* Legenda pod vrstvou. Odsadená o bodku + medzeru vyššie, aby bolo vidieť, že patrí
   POD vrstvu a nie je to piata vrstva. Text je tichší o stupeň (micro, inkFaint). */
.akv-leg{display:flex;flex-direction:column;gap:${PACK_SPACE.xs}px;
  margin:0 0 ${PACK_SPACE.xs}px calc(${PACK_SPACE.md}px + 8px + ${PACK_SPACE.sm}px);}
.akv-leg span{display:flex;align-items:center;gap:${PACK_SPACE.sm}px;white-space:nowrap;
  font-family:${FONT_UI};font-weight:500;font-size:${PACK_TEXT.micro}px;color:${AINUBIS.inkFaint};}
.akv-leg u{width:6px;height:6px;flex:0 0 auto;border-radius:${PACK_R.pill}px;text-decoration:none;}

/* PC — riadok hľadanie + roletky pod hlavičkou (vzor .trp-topsearchrow). */
.akv-ptools{display:none;}
.akv-lhead-row{display:flex;align-items:flex-start;justify-content:space-between;gap:${PACK_SPACE.md}px;}

/* MOBIL — riadok hľadanie + FILTRE (vzor .trp-mheader-row2) a šuplík filtrov (.trp-msheet). */
.akv-mtools{display:none;}
.akv-fbtn{flex:0 0 auto;display:flex;align-items:center;gap:${PACK_SPACE.xs}px;white-space:nowrap;cursor:pointer;
  padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px;border-radius:${PACK_R.pill}px;border:1px solid ${AINUBIS.edge};
  background:${AINUBIS.surface};color:${AINUBIS.inkDim};font-family:${FONT_UI};font-weight:500;font-size:${PACK_TEXT.label}px;}
.akv-fbtn i{width:14px;height:14px;background:currentColor;
  -webkit-mask:url(/icons/pack/sliders.svg) center/contain no-repeat;mask:url(/icons/pack/sliders.svg) center/contain no-repeat;}
.akv-fbtn.is-set{color:${AINUBIS.cyan};border-color:${AINUBIS.edgeStrong};background:rgba(${AINUBIS.cyanRGB},0.14);}
.akv-sback{position:fixed;inset:0;z-index:960;background:rgba(0,0,0,0.55);}
.akv-sheet{position:fixed;left:0;right:0;bottom:0;z-index:961;max-height:86vh;overflow-y:auto;
  display:flex;flex-direction:column;gap:${PACK_SPACE.lg}px;
  padding:${PACK_SPACE.sm}px ${PACK_SPACE.lg}px calc(env(safe-area-inset-bottom,0px) + ${PACK_SPACE.xl}px);
  border-radius:${PACK_R.card}px ${PACK_R.card}px 0 0;background:${AINUBIS.bg};border-top:1px solid ${AINUBIS.edgeStrong};}
.akv-stop{display:flex;flex-direction:column;gap:inherit;cursor:grab;}
.akv-grab{align-self:center;--pk-grab:${AINUBIS.edge};}
.akv-sttl{font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.label}px;letter-spacing:${PACK_HEAD.card.letterSpacing};
  text-transform:uppercase;color:${AINUBIS.ink};}
.akv-sgrp{display:flex;flex-direction:column;gap:${PACK_SPACE.sm}px;}
.akv-sgrp > b{font-weight:500;font-size:${PACK_TEXT.micro}px;letter-spacing:${PACK_HEAD.section.letterSpacing};
  text-transform:uppercase;color:${AINUBIS.inkFaint};}
.akv-sgrp > b em{font-style:normal;letter-spacing:0.02em;text-transform:none;}
.akv-chips{display:flex;flex-wrap:wrap;gap:${PACK_SPACE.sm}px;}
.akv-chip{padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px;border-radius:${PACK_R.pill}px;cursor:pointer;
  border:1px solid ${AINUBIS.edge};background:transparent;color:${AINUBIS.inkDim};font-family:${FONT_UI};font-size:${PACK_TEXT.label}px;}
.akv-chip[aria-pressed="true"]{color:${AINUBIS.cyan};border-color:${AINUBIS.edgeStrong};background:rgba(${AINUBIS.cyanRGB},0.16);}
.akv-chip:disabled{cursor:default;color:${AINUBIS.inkFaint};}
/* VCHOD DO ZDROJOV — TRETÍ Z TROCH (voľba E2, Matej 24. 9. 2026). Stojí v päte
   DOGSCROLLU zámerne: vidí ho aj ten, kto nikdy neprispeje ani sa nič nespýta,
   a to je jediné, čím sa AINUBIS líši od chatbota. Sám o sebe to NIE JE miesto
   (to je /pack/ainubis/sources), je to dvere. */
.akv-entry{display:flex;align-items:center;gap:${PACK_SPACE.md}px;width:100%;text-align:left;cursor:pointer;
  padding:${PACK_SPACE.md}px ${PACK_SPACE.lg}px;border-radius:${PACK_R.tile}px;
  border:1px dashed ${AINUBIS.edge};background:rgba(3,7,12,0.30);color:${AINUBIS.inkDim};
  font-family:${FONT_UI};font-size:${PACK_TEXT.label}px;line-height:1.4;}
.akv-entry:hover{border-color:${AINUBIS.edgeStrong};}
.akv-entry b{margin-left:auto;display:flex;align-items:center;gap:${PACK_SPACE.xs}px;
  font-weight:500;color:${AINUBIS.cyan};white-space:nowrap;}
.akv-entry b .akv-chev{display:inline-flex;transform:rotate(180deg);}

/* UPÚTAVKA SVETA — tvar budúceho úvodu sveta (.wintro v nákrese), lock §4.1: jedna karta. */
/* ── KARTA SVETA — AI-SKLO (Matej 24. 9. 2026) ─────────────────────────────
   *„postaraj sa o rebrand aj vaultu zvýrazni to urob hlbku tieň, punc
   futurickosti … je rok 2050"*. Karta mala plochý lem a jeden tieň, čo je presne
   to, čo na nástenke prestalo platiť — VAULT je predloha a nesmie byť posledný,
   kto nosí starý materiál. Ten istý odliatok, ten istý dosvit sveta.
   ⚠️ --ai-w nesie karta zo zoznamu svetov, takže polica dostane sedem odtieňov
      a dá sa čítať farbou pri rolovaní. */
.akv-pvinfo{margin-bottom:${PACK_SPACE.md}px;}
.akv-pvdock{display:none;}
@media (min-width:${PC_MIN}px){
  .akv-pvinfo{display:none;}
  .akv-pvdock{display:block;position:absolute;z-index:6;left:calc(var(--akv-panel) + ${PACK_SPACE.xl}px);right:${PACK_SPACE.xl}px;bottom:${PACK_SPACE.xl}px;}
}
.akv-world{position:relative;text-align:center;scroll-margin-top:${PACK_SPACE.lg}px;
  padding:${PACK_SPACE.xl}px ${PACK_SPACE.lg}px;border-radius:${PACK_R.card}px;
  transition:transform 200ms ease;${AI_GLASS}}
/* Vnútorný svit pod ikonkou — karta nie je doska, je to OKNO do sveta.
   Radiálu kreslí pseudoprvok, aby neprepísal vrstvy odliatku. */
.akv-world::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:radial-gradient(60% 40% at 50% 22%,rgba(var(--ai-w,${AINUBIS.cyanRGB}),0.10),transparent 70%);}
.akv-world > *{position:relative;z-index:1;}
.akv-world:hover{transform:translateY(-2px);}
/* ⚠️ Zvýraznenie po skoku z mozgu NEMÔŽE byť border-color — lem je gradient
   cez border-box a jedna farba by ho zmazala aj s dosvitom. Nesie ho prstenec. */
.akv-world.is-flash{outline:1px solid ${AINUBIS.cyan};outline-offset:-1px;}
.akv-wlbl{font-size:${PACK_TEXT.micro}px;letter-spacing:${PACK_HEAD.label.letterSpacing};text-transform:uppercase;color:${AINUBIS.cyan};}
/* IKONKA cez MASKU, nie filter — filter farbu hádá (feedback_filter_aproximuje_masku). */
/* ⚠️ Ikonka ostáva ZLATÁ. Skúšal som ju prefarbiť na farbu sveta a polica sa
   rozpadla na sedem rôznych značiek — zlatá je to, čo z nich robí JEDEN zoznam.
   Farbu sveta nesie dosvit karty, nie kresba v nej. */
.akv-wic{width:44px;height:44px;margin:${PACK_SPACE.md}px auto 0;background:${AINUBIS.ctaGrad};
  -webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-position:center;mask-position:center;
  -webkit-mask-size:contain;mask-size:contain;}
.akv-wname{margin:${PACK_SPACE.md}px 0 0;font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.h2}px;line-height:1.2;
  letter-spacing:${PACK_HEAD.card.letterSpacing};text-transform:uppercase;color:${AINUBIS.ink};overflow-wrap:anywhere;}
.akv-wtease{margin:${PACK_SPACE.sm}px auto 0;max-width:40ch;font-size:${PACK_TEXT.body}px;line-height:1.55;color:${AINUBIS.inkDim};}
.akv-wsoon{display:inline-block;margin-top:${PACK_SPACE.lg}px;padding:${PACK_SPACE.xs}px ${PACK_SPACE.md}px;
  border-radius:${PACK_R.pill}px;font-size:${PACK_TEXT.micro}px;letter-spacing:${PACK_HEAD.section.letterSpacing};
  text-transform:uppercase;color:${AINUBIS.inkDim};border:1px solid ${AINUBIS.edge};}
/* VÝBER SVETA (5. 11. 2026): tie isté okná sveta, zhustené, aby sa sedem zmestilo pod seba. */
.wp-pick{display:flex;flex-direction:column;gap:${PACK_SPACE.md}px;}
.wp-label{margin:0;font-size:${PACK_TEXT.micro}px;font-weight:500;letter-spacing:${PACK_HEAD.section.letterSpacing};text-transform:uppercase;color:${AINUBIS.inkFaint};}
.wp-grid{display:grid;gap:${PACK_SPACE.lg}px;grid-template-columns:minmax(0,1fr);}
@media (min-width:${PC_MIN}px){.wp-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}
.wp-card{display:grid;grid-template-columns:40px minmax(0,1fr);column-gap:${PACK_SPACE.md}px;row-gap:${PACK_SPACE.sm}px;align-items:center;text-align:left;
  width:100%;padding:${PACK_SPACE.lg}px ${PACK_SPACE.md}px ${PACK_SPACE.lg}px ${PACK_SPACE.lg}px;color:${AINUBIS.ink};font-family:${FONT_UI};cursor:pointer;}
.wp-card:not(.is-soon)::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  border:1px solid ${AI_WORLD.edge};box-shadow:${AI_WORLD.float};}
.wp-card.is-soon{cursor:default;}
.wp-card.is-soon:hover{transform:none;}
.wp-card:focus-visible{outline:1px solid ${AINUBIS.cyan};outline-offset:2px;}
.wp-ic{grid-row:1 / 3;width:40px;height:40px;margin:0;}
.is-soon .wp-ic{background:${AINUBIS.inkFaint};}
.wp-top{display:flex;align-items:center;gap:${PACK_SPACE.sm}px;min-width:0;}
.wp-name{flex:1 1 auto;min-width:0;font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.lead}px;line-height:1.2;letter-spacing:${PACK_HEAD.card.letterSpacing};/* písmo: nadpis */
  text-transform:uppercase;color:${AINUBIS.ink};overflow-wrap:anywhere;}
.is-soon .wp-name{color:${AINUBIS.inkDim};}
.wp-go{flex:0 0 auto;display:flex;color:${AINUBIS.cyan};transform:rotate(180deg);}
.wp-lock{flex:0 0 auto;display:flex;color:${AINUBIS.inkFaint};}
.wp-row{display:flex;align-items:center;gap:${PACK_SPACE.md}px;min-width:0;}
.wp-row .pk-progress{display:block;flex:1 1 auto;width:auto;min-width:0;height:4px;background:rgba(var(--ai-w,${AINUBIS.cyanRGB}),0.22);}
.wp-row .pk-progress__fill{display:block;height:100%;background:rgb(var(--ai-w,${AINUBIS.cyanRGB}));}
.wp-num{flex:0 0 auto;white-space:nowrap;font-size:${PACK_TEXT.label}px;}
.wp-num b{font-weight:600;color:${AINUBIS.inkDim};font-variant-numeric:tabular-nums;}
.wp-num i{font-style:normal;font-weight:500;font-size:${PACK_TEXT.micro}px;letter-spacing:${PACK_HEAD.section.letterSpacing};text-transform:uppercase;color:${AINUBIS.inkFaint};margin-left:${PACK_SPACE.xs}px;}
.wp-row .akv-wsoon{margin-top:0;white-space:nowrap;}
/* SÉRIA — TVOJ TÝŽDEŇ (13. 12. 2026, nákres plany/nakresy/seria-zdravie-2026-12-13, triedy nk-* 1:1). */
.nk-se{display:flex;flex-direction:column;gap:${PACK_SPACE.md}px;margin:0 0 ${PACK_SPACE.xl}px;}
.nk-se .wp-card{position:relative;}
.nk-week{grid-column:1 / -1;display:grid;grid-template-columns:repeat(7,1fr);gap:${PACK_SPACE.xs}px;margin-top:${PACK_SPACE.xs}px;}
.nk-day{display:flex;flex-direction:column;align-items:center;gap:${PACK_SPACE.xs}px;font-size:${PACK_TEXT.micro}px;font-weight:500;letter-spacing:${PACK_HEAD.section.letterSpacing};color:rgba(207,243,250,.55);}
.nk-day i{width:36px;height:36px;border-radius:${PACK_R.pill}px;display:flex;align-items:center;justify-content:center;background:rgba(207,243,250,.06);border:2px solid;border-color:rgba(207,243,250,.18);box-sizing:border-box;}
.nk-day i img{width:24px;height:24px;object-fit:contain;}
.nk-day.ok i{background:rgba(201,154,63,.22);border-color:#C99A3F;}
.nk-day.miss i{border-color:#B25640;background:rgba(178,86,64,.12);}
.nk-day.miss i img{opacity:.35;}
.nk-day.today{color:${AINUBIS.cyan};}
.nk-day.today i{border-color:${AINUBIS.cyan};}
.nk-day.today i img{opacity:.4;}
.nk-day.fut i img{opacity:.15;}
.nk-note{grid-column:1 / -1;font-size:${PACK_TEXT.label}px;font-weight:500;line-height:1.4;color:rgba(207,243,250,.7);}
.nk-note b{color:${AINUBIS.cyan};}
.nk-btns{grid-column:1 / -1;display:flex;gap:${PACK_SPACE.sm}px;margin-top:${PACK_SPACE.xs}px;}
.nk-btns .pk-b3{flex:1;height:48px;display:flex;align-items:center;justify-content:center;gap:${PACK_SPACE.sm}px;}
.nk-seal{grid-column:1 / -1;display:flex;align-items:center;gap:${PACK_SPACE.md}px;padding:${PACK_SPACE.md}px;border-radius:${PACK_R.card}px;background:rgba(201,154,63,.14);border:2px solid;border-color:#C99A3F;color:#F5E4AE;font-size:${PACK_TEXT.body}px;font-weight:500;line-height:1.35;}
.nk-seal img{width:48px;height:48px;object-fit:contain;flex:none;}
.nk-seal b{display:block;font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.lead}px;color:#F5E4AE;}/* písmo: nadpis */
.wp-back{flex:0 0 auto;}
.wp-back .akv-pos-ic{background:currentColor;}

/* ── ZVITOK S OBRAZOM 3:4 — UKÁŽKA (3. 10. 2026, len DEV, vaultScrollDemo.ts) ──
   Matej: na PC sa musí zmestiť CELÝ zvitok naraz — obraz, nadpis, text aj CTA.
   Pod sebou to na okne 1477×724 nejde: hlavička police berie ~248 px a obraz 3:4
   by vyšiel ~180 px široký. Preto na PC stojí obraz VĽAVO na celú výšku zoznamu
   a text VPRAVO; na mobile pod sebou.
   🔴 ROVNICA, NIE MERANIE: výšku obrazu drží 100cqh zoznamu (obsahová výška = nad
      rezervou lišty, takže CTA nikdy nepodlezie lištu), šírku police obraz + text. */
${SCROLL_CARD_CSS}
@media (min-width:${PC_MIN}px){
  .akv-root.has-zv{--akv-panel:clamp(480px,calc((100dvh - ${ZV_CHROME + ZV_ACTS}px) * 0.75 + ${ZV_TEXT_COL + ZV_SIDE}px),56vw);}
  .akv-root.has-zv .akv-list{container-type:size;}
  /* Matej 3. 10.: „skús to bez oznamu" — oznam OTVORENIE berie ~128 px, ktoré chýbali obrazu. */
  .akv-root.has-zv .akv-note--l{display:none;}
  .akv-root.has-zv .akv-col{max-width:none;}
  .akv-zv{flex-direction:row;align-items:stretch;gap:${PACK_SPACE.lg}px;}
  /* Pod obrazom stojí trojica akcií — obraz jej uvoľní ZV_ACTS. */
  .akv-zvimg img{width:auto;height:calc(100cqh - ${2 * PACK_SPACE.md + ZV_ACTS}px);}
  /* Text karty: nadpis a veta s blokom hore, CTA dole na úrovni spodku obrazu (space-between
     nechával medzi skupinami diery — Matej 3. 10.: „aj tu je to také divné“). */
  .akv-zvt{flex:1 1 ${ZV_TEXT_COL}px;}
  .akv-zvt .zv-ctas{margin-top:auto;}
  /* Známka späť do rohu KARTY — textový stĺpec je od neho o odsadenie karty. */
  .akv-zv .akv-zvt > .zv-sd--corner{top:-${PACK_SPACE.md}px;right:-${PACK_SPACE.md}px;
    border-width:0 0 1px 1px;border-radius:0 ${PACK_R.card - 1}px 0 ${PACK_R.tile}px;}
}

/* ── PRUH POLOHY POD ROVINAMI (Matej 8. 10. 2026, nákres plany/nakres-ainubis-zvitky-2026-10-08) ──
   Na akom svete a v akom okruhu človek je, kde v ňom stojí, a dvere späť k prečítaným
   a do zoznamu okruhov. Lepí sa na vrch zoznamu, karty pod ním odchádzajú — preto plný
   podklad. Farbu nesie svet (--ai-w), nie AINUBIS. */
.akv-pos{position:relative;display:flex;align-items:center;gap:${PACK_SPACE.sm}px;min-width:0;
  padding:${PACK_SPACE.xs}px ${PACK_SPACE.xs}px ${PACK_SPACE.sm}px ${PACK_SPACE.md}px;border-radius:${PACK_R.pill}px;
  background:${AINUBIS.surface};border:1px solid ${AI_WORLD.edge};box-shadow:${AI_WORLD.float};
  font-size:${PACK_TEXT.label}px;color:${AINUBIS.inkDim};}
.akv-pos-ic{width:16px;height:16px;flex:0 0 auto;background:rgb(var(--ai-w,${AINUBIS.cyanRGB}));
  -webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-position:center;mask-position:center;-webkit-mask-size:contain;mask-size:contain;}
.akv-pos-w{flex:0 0 auto;font-size:${PACK_TEXT.micro}px;font-weight:600;letter-spacing:${PACK_HEAD.section.letterSpacing};
  text-transform:uppercase;color:rgb(var(--ai-w,${AINUBIS.cyanRGB}));}
.akv-pos-c{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:${AINUBIS.ink};font-weight:500;}
.akv-pos-n{flex:0 0 auto;font-weight:600;color:${AINUBIS.ink};}
/* Progres = recept .pk-progress, jeden na okruh (šírka podľa počtu zvitkov), ležia na SPODNEJ
   HRANE riadku — všetko v jednom riadku (Matej 8. 10.: „konsolidácia čo najužšie"). */
.akv-pos-bar{position:absolute;left:${PACK_SPACE.lg}px;right:${PACK_SPACE.lg}px;bottom:${PACK_SPACE.xs}px;display:flex;gap:2px;pointer-events:none;}
.akv-pos-bar .pk-progress{height:2px;background:rgba(var(--ai-w,${AINUBIS.cyanRGB}),0.22);}
.akv-pos-bar .pk-progress.is-cur{background:rgba(var(--ai-w,${AINUBIS.cyanRGB}),0.40);}
.akv-pos-bar .pk-progress__fill{background:rgb(var(--ai-w,${AINUBIS.cyanRGB}));}
.akv-pos-acts{flex:0 0 auto;display:flex;gap:${PACK_SPACE.xs}px;}
.akv-pos-b{display:inline-flex;align-items:center;gap:${PACK_SPACE.xs}px;cursor:pointer;white-space:nowrap;
  padding:${PACK_SPACE.xs}px ${PACK_SPACE.sm}px;border-radius:${PACK_R.pill}px;border:1px solid ${AINUBIS.edge};
  background:transparent;color:${AINUBIS.inkDim};font-family:${FONT_UI};font-weight:500;font-size:${PACK_TEXT.label}px;}
.akv-pos-b:hover{border-color:${AINUBIS.edgeStrong};color:${AINUBIS.ink};}
.akv-pos-b[aria-expanded="true"],.akv-pos-b[aria-pressed="true"]{color:rgb(var(--ai-w,${AINUBIS.cyanRGB}));
  border-color:rgba(var(--ai-w,${AINUBIS.cyanRGB}),0.70);background:rgba(var(--ai-w,${AINUBIS.cyanRGB}),0.12);}
.akv-pos-b .akv-chev{display:inline-flex;transform:rotate(-90deg);}
.akv-pos-b .akv-up{display:inline-flex;transform:rotate(90deg);}
.akv-pos-b i{width:12px;height:12px;background:currentColor;-webkit-mask:url(/icons/pack/play.svg) center/contain no-repeat;mask:url(/icons/pack/play.svg) center/contain no-repeat;}
.akv-pos-dd{position:absolute;z-index:9;left:0;right:0;top:calc(100% + ${PACK_SPACE.xs}px);max-height:min(60vh,480px);overflow-y:auto;
  display:flex;flex-direction:column;padding:${PACK_SPACE.xs}px;border-radius:${PACK_R.tile}px;
  background:${AINUBIS.bg};border:1px solid ${AINUBIS.edgeStrong};box-shadow:${AINUBIS.panelShadow};}
.akv-pos-dd button{display:flex;align-items:center;gap:${PACK_SPACE.sm}px;width:100%;text-align:left;cursor:pointer;
  padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px;border-radius:${PACK_R.field}px;border:1px solid transparent;background:transparent;
  color:${AINUBIS.inkDim};font-family:${FONT_UI};font-size:${PACK_TEXT.body}px;}
.akv-pos-dd button:hover:not(:disabled){background:rgba(var(--ai-w,${AINUBIS.cyanRGB}),0.10);color:${AINUBIS.ink};}
.akv-pos-dd button.is-cur{background:rgba(var(--ai-w,${AINUBIS.cyanRGB}),0.14);color:${AINUBIS.ink};font-weight:600;}
.akv-pos-dd button:disabled{cursor:default;opacity:0.45;}
.akv-pos-dd button > span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.akv-pos-dd button > b{margin-left:auto;flex:0 0 auto;display:inline-flex;align-items:center;gap:${PACK_SPACE.xs}px;font-weight:500;font-size:${PACK_TEXT.label}px;}
.akv-pos-dd button.is-done > b{color:rgb(${BRAIN_STATE.read});}
.akv-pos-dd .akv-pos-sec{padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px ${PACK_SPACE.xs}px;font-size:${PACK_TEXT.micro}px;
  letter-spacing:${PACK_HEAD.label.letterSpacing};text-transform:uppercase;color:${AINUBIS.inkFaint};}
.akv-pos-dd em{font-style:normal;font-size:${PACK_TEXT.micro}px;color:${AINUBIS.inkFaint};}
.akv-fold{display:flex;align-items:center;justify-content:center;gap:${PACK_SPACE.xs}px;width:100%;cursor:pointer;
  padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px;border-radius:${PACK_R.tile}px;border:1px dashed ${AI_WORLD.edge};
  background:transparent;color:rgb(var(--ai-w,${AINUBIS.cyanRGB}));font-family:${FONT_UI};font-size:${PACK_TEXT.label}px;}
.akv-fold .akv-chev{display:inline-flex;transform:rotate(90deg);}
/* POČÚVAJ ZA SEBOU — na PC vpravo od nadpisu, na mobile v pruhu polohy. */
.akv-listen{flex:0 0 auto;display:inline-flex;align-items:center;gap:${PACK_SPACE.sm}px;cursor:pointer;white-space:nowrap;
  padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px;border-radius:${PACK_R.pill}px;border:1px solid ${AINUBIS.edgeStrong};
  background:rgba(${AINUBIS.cyanRGB},0.08);color:${AINUBIS.cyan};font-family:${FONT_UI};font-weight:600;font-size:${PACK_TEXT.label}px;
  letter-spacing:0.02em;text-transform:uppercase;}
.akv-listen:hover{background:rgba(${AINUBIS.cyanRGB},0.16);}
.akv-listen i{width:12px;height:12px;background:currentColor;-webkit-mask:url(/icons/pack/play.svg) center/contain no-repeat;mask:url(/icons/pack/play.svg) center/contain no-repeat;}
.akv-listen em{font-style:normal;font-weight:400;opacity:0.75;}
.akv-pos--t,.akv-listen--m{display:none;}
@media (max-width:${PC_MIN - 1}px){
  .akv-root[data-view="scroll"] .akv-pos--t{display:flex;}
  /* Na mobile nesie polohu pilulka sveta a číslo, meno okruhu je v roletke Okruhy. */
  .akv-pos--t .akv-pos-c{display:none;}
  .akv-pos--t .akv-pos-acts{margin-left:auto;}
  .akv-listen--m{display:inline-flex;align-self:center;}
}

/* ── POHĽAD DOLE — pilulka nad lištou (lock §1.3.1, geometria .trp-mactions) ──
   ⚠️ Číslo je OPÍSANÉ z PackMap.tsx, lebo register spodného pásu (nástenka r-pas)
   ešte neexistuje. Keď vznikne, táto pilulka ide doň ako prvá — nie ako ďalší
   nezávislý prilepený prvok.
   ⚠️ ŽIADNE spätné apostrofy v komentároch — sú vnútri template literálu CSS. */
.akv-mactions{position:absolute;z-index:7;left:50%;transform:translateX(-50%);
  bottom:calc(env(safe-area-inset-bottom,0px) + 87px + var(--pack-medal-rise, 0px) + 4px);}
/* Prepínač NIE JE výzva k akcii: pilulka 999 BEZ dosvitu (lock §1.3.1). */
.akv-mtoggle{display:flex;align-items:center;gap:${PACK_SPACE.sm}px;cursor:pointer;white-space:nowrap;
  padding:${PACK_SPACE.md}px ${PACK_SPACE.xl}px;border-radius:${PACK_R.pill}px;
  font-family:${FONT_UI};font-weight:600;font-size:${PACK_TEXT.label}px;letter-spacing:${PACK_HEAD.card.letterSpacing};
  text-transform:uppercase;background:${AINUBIS.ctaGrad};color:${AINUBIS.ctaInk};border:1px solid ${AINUBIS.ctaEdge};}
.akv-mtoggle i{width:16px;height:16px;flex:0 0 auto;background:${AINUBIS.ctaInk};
  -webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-position:center;mask-position:center;
  -webkit-mask-size:contain;mask-size:contain;}

/* Mobil: pohľady sa striedajú, DOGSCROLL prekrýva mozog. */
.akv-root[data-view="brain"] .akv-scroll{display:none;}
/* Nad pásom kariet dostane horný pás podklad — inak cez medzeru medzi jeho riadkami
   presvitá text karty, ktorá pod ním odchádza (snímka 21. 9., 390 px). */
/* Od 22. 9. je hlavička dvojriadková a mozog svieti celý — podklad dostáva VŽDY,
   inak cez avatar a zvonček bežia vlákna a nápisy okruhov. */
.akv-top::before{content:'';position:absolute;z-index:-1;pointer-events:none;
  left:-${PACK_SPACE.xl}px;right:-${PACK_SPACE.xl}px;bottom:-${PACK_SPACE.lg}px;
  top:calc(-1 * (env(safe-area-inset-top,0px) + ${PACK_SPACE.xl}px));
  background:linear-gradient(180deg,${AINUBIS.bg} 72%,transparent);}
@media (max-width:${PC_MIN - 1}px){
  /* Mobil ako /map: ĽAVÁ HLAVIČKA NEEXISTUJE (bez nadpisu a podnadpisu), hľadanie
     a filtre sú v hornom páse, zoznam začína hneď pod ním (Matej 22. 9.). */
  .akv-lhead{display:none;}
  .akv-mtools{display:flex;align-items:center;gap:${PACK_SPACE.sm}px;}
  .akv-mtools .akv-search{flex:1 1 auto;}
  .akv-root[data-view="scroll"] .akv-ctl{display:none;}
  .akv-root[data-view="scroll"] .akv-top::before{content:'';position:absolute;z-index:-1;pointer-events:none;
    left:-${PACK_SPACE.md}px;right:-${PACK_SPACE.md}px;bottom:-${PACK_SPACE.md}px;
    top:calc(-1 * (env(safe-area-inset-top,0px) + ${PACK_SPACE.md}px));
    background:linear-gradient(180deg,${AINUBIS.bg} 78%,transparent);}
}

/* ── PC: 40 / 60 vedľa seba, pás len nad pravou plochou (nákres, rozhodnutie 2) ── */
@media (min-width:${PC_MIN}px){
  .akv-scroll,.akv-root[data-view="brain"] .akv-scroll{display:flex;right:auto;width:var(--akv-panel);
    padding-top:calc(env(safe-area-inset-top,0px) + ${PACK_SPACE.xl}px);
    border-right:1px solid ${AINUBIS.edge};}
  .akv-lhead{max-width:none;padding:0 ${PACK_SPACE.xl}px ${PACK_SPACE.lg}px;gap:${PACK_SPACE.lg}px;}
  .akv-list{padding:${PACK_SPACE.lg}px ${PACK_SPACE.xl}px ${BOTTOM_PC + PACK_SPACE.xl}px;}
  /* Roviny sa na PC presťahovali do ľavého bloku (Matej 22. 9.).
     🔒 Matej 23. 9. 2026: OSTÁVA TAK, presun hore aj na PC zamietnutý. Rovina mení
     obsah ĽAVÉHO bloku, tak stojí pri ňom; hore je na mobile len preto, že tam ľavý
     stĺpec neexistuje. Pravidlo „hore prepínam ROVINU" (lock §1.3.1) je o mobile. */
  .akv-toprow{display:none;}
  .akv-note--t{display:none;} .akv-note--l{display:flex;}
  .akv-ctl{right:${PACK_SPACE.xl}px;}
  .akv-ptools{display:flex;align-items:center;gap:${PACK_SPACE.sm}px;}
  .akv-ptools .akv-search{flex:1 1 320px;max-width:420px;}
  .akv-ptools .akv-filters{flex:0 1 480px;}
  .akv-brain{left:var(--akv-panel);}
  /* Nav v strede plochy vpravo, pod lištou — výnimka z locku pack-blok1-nav (5. 10. 2026),
     tá istá ako na /map. */
  .akv-root .pk-dock-band{left:calc(var(--akv-panel) + ${PACK_SPACE.xl}px) !important;right:${PACK_SPACE.xl}px !important;}
  .akv-top{left:calc(var(--akv-panel) + ${PACK_SPACE.xl}px);right:${PACK_SPACE.xl}px;top:calc(env(safe-area-inset-top,0px) + ${PACK_TOPROW.top}px);}
  .akv-mactions{display:none;}
}
`;

type View = 'brain' | 'scroll';
/* Náhľad `/magnet`: postup člena sa nezobrazuje (stabilná prázdna hodnota, nie nový objekt pri každom renderi). */
const NO_STATE: ReturnType<typeof useScrollState> = {};
const NO_ROWS: ReturnType<typeof useReads> = {};
/** Šírka výplne PROGRESU (recept `.pk-progress`) — podiel 0…1, rovnako ako VaultKnowledge. */
const fillPct = (part: number) => {
  const w = `${Math.round(Math.min(1, Math.max(0, part)) * 100)}%`;
  return { width: w };
};

/* ── ČO ZNAMENAJÚ FARBY ZŔN — LEGENDA (2026-09-24) ──────────────────────────
   Matej: modrá nedotknuté · žltá videné · zelená prečítané (19. 9., potvrdené 24. 9.).
   🔴 DOVTEDY TO NEBOLO NIKDE NAPÍSANÉ. Farba, ktorú sa človek nemá kde dočítať, nie je
      legenda — je to ozdoba, a mozog vyzeral ako náhodne farebný.
   🔴 LEGENDA PATRÍ POD VRSTVU, NIE VEDĽA MOZGU. Tie tri farby kreslí vrstva POSTUP;
      keď ožije `myDog` alebo `pack`, prinesie si vlastné významy a rovnakým spôsobom
      si ich pripne pod seba. Samostatný panel „legenda" by pri druhej vrstve klamal
      a do katalógu blokov by pribudol sedemnásty tvar, ktorý netreba.
   ⚠️ Farby sa NEPÍŠU RUČNE — čítajú sa z `BRAIN_STATE`, z toho istého zdroja, z ktorého
      ich berie `brainEngine`. Napísané druhýkrát by sa pri prvej zmene odtieňa rozišli
      (presne tak, ako sa rozišla fialová výletov). */
const STATE_LEGEND = [
  { k: 'untouched', en: 'not opened', rgb: BRAIN_STATE.untouched },
  { k: 'seen', en: 'opened, unfinished', rgb: BRAIN_STATE.seen },
  { k: 'read', en: 'read', rgb: BRAIN_STATE.read },
] as const;

/* VRSTVY z nákresu v5 §11 — farba bodky = farba, ktorou vrstva kreslí mozog.
   ⚠️ Žije len POSTUP. Ostatné tri potrebujú obsah (zvitky), DOG ID pravidlo a Zem —
   kým ich nie je, sú viditeľné, ale zamknuté so „soon", nie tvária sa funkčne. */
const LAYERS = [
  { k: 'progress', en: 'Progress', rgb: '245,199,61', live: true, legend: STATE_LEGEND },
  { k: 'myDog', en: 'My dog', rgb: '178,86,64', live: false, legend: null },
  { k: 'origin', en: 'Origin', rgb: '91,224,240', live: false, legend: null },
  { k: 'pack', en: 'Pack', rgb: '59,158,255', live: false, legend: null },
] as const;
/* Súčty z rozpadu svetov — mozog z nich berie hustotu, hlavička ich ukazuje ako menovateľ. */
const TOTAL_CIRCLES = VAULT_WORLDS.reduce((s, w) => s + w.circles, 0);
const TOTAL_SCROLLS = VAULT_WORLDS.reduce((s, w) => s + w.scrolls, 0);

// ── STAV UČENIA V MOZGU JE DNES ATRAPA ───────────────────────────────────────
// Farby (modrá nedotknuté · žltá videné · zelená prečítané) sú Matejovo rozhodnutie
// z 19. 9. 2026, potvrdené 24. 9. Legenda je postavená, ÚDAJ POD ŇOU NIE JE:
// `/pack` nikde neukladá, ktorý zvitok kto prečítal, a zvitky sa ešte len píšu
// (otvorenie: november 2026).
//
// 🔴 PRETO JE ATRAPA TU, A NIE V ENGINE. V `brainEngine.ts` by sa tvárila ako
//    mechanika a ticho prežila aj deň, keď stav vznikne naozaj. Tu je vidieť, že
//    je to jedna funkcia na výmenu: keď pribudne tabuľka prečítaných, nahradí sa
//    TOTO a v engine sa nemení nič.
// ⚠️ Krok je PEVNÝ, nie náhodný. Pri `Math.random()` by mozog pri každom otvorení
//    vyzeral inak a nedalo by sa povedať, či sa zmenil stav, alebo len seed.
//    [[feedback_seed_pri_otvoreni_meni_meranu_hodnotu]]
// ⚠️ Podiel drží nákres z 20. 9.: každé 7. zrno prečítané, každé 13. videné —
//    teda ~14 % a ~8 %. Mozog má vyzerať ROZČÍTANE, nie zelene.
const demoProgress = (zi: number): 0 | 1 | 2 =>
  (zi % 7 === 0 ? 2 : zi % 13 === 5 ? 1 : 0);
void demoProgress; // 4. 10. 2026 nahradená skutočným postupom (`vault_reads`) — ostáva ako záznam, čím mozog svietil dovtedy

/* ── NÁHĽAD `/magnet` (12. 10. 2026) ─────────────────────────────────────────
   Matej: *„darčeky zdarma musia byť 1:1 s /pack (bez navu) … pri podcastoch to isté: bude
   vidno a dať sa scrolovať, ale detail uvidí len 10"*. Montuje sa TÁ ISTÁ obrazovka
   (`MagnetPreview kind="ainubis"`), len s tromi rozdielmi — nič sa nekopíruje:
   · zdroj zvitkov = `usePublicScrolls` (návštevník je anonym, `vault_scrolls` je len pre členov);
     zvitok zdarma (`isFreeScrollCode`) sa otvorí 1:1, ostatné sú viditeľné so zámkom;
   · identita sa NEČÍTA (`usePackIdentity` by anonyma presmerovalo na /login) a hlavička s ňou
     zaniká, rovnako ako postup (`vault_reads`), CHAT, NÁSTENKA, ZDROJE a spodný nav;
   · akcie (srdiečko, uložiť, komentár, zdieľať, hlava AINUBISA) nič nezapíšu, otvoria popup.
   ⚠️ Mimo náhľadu (`pv === null`) je správanie bajt po bajte to, čo bolo. */
const PV_IDENTITY: PackIdentity = {
  session: null, loading: false, sessionReady: true, dogs: [], devotion: 0, bones: 0,
  avatarUrl: null, avatarInitial: '', packTotal: null, packToday: null,
};

export default function PackAinubis() {
  const pv = useMagnetPreview();
  return pv ? <AinubisScreen id={PV_IDENTITY} pv={pv} /> : <AinubisApp />;
}

function AinubisApp() {
  const id = usePackIdentity();
  return <AinubisScreen id={id} pv={null} />;
}

/** Rovina CHAT: celá obrazovka je úloha (rovnaké pravidlá ako maketa z 23. 9., len bez nej). */
/* APPKA (APP_NEW, 9. 11. 2026): samolepky z továrne namiesto masiek (maska farebnú kresbu nevykreslí). Samolepka je o 4 px väčšia
   než maska, záporný margin drží výšku pilulky. Pod `APP_NEW` sa vkladá až za CSS, mimo appky sa nevykreslí vôbec. */
const APP_ICO_CSS = `
.akv-ctlbtn i,.akv-ctlbtn[aria-expanded="true"] i{width:30px;height:30px;background:url(/icons/sys/vrstvy.webp) center/contain no-repeat;-webkit-mask:none;mask:none;}
.akv-fbtn i{width:22px;height:22px;margin:-4px 0;background:url(/icons/sys/filter.webp) center/contain no-repeat;-webkit-mask:none;mask:none;}
.akv-lupa{flex:none;display:grid;place-items:center;width:44px;height:40px;padding:0;border:0;background:none;cursor:pointer;}
@media (min-width:${PC_MIN}px){.akv-lupa{display:none;}}
.akv-pos-b i,.akv-listen i{width:18px;height:18px;margin:-3px 0;background:url(/icons/sys/prehraj.webp) center/contain no-repeat;-webkit-mask:none;mask:none;}
`;

const CHATPLANE_CSS = `
.akv-root[data-plane="chat"] .akv-brain,
.akv-root[data-plane="chat"] .akv-top,
.akv-root[data-plane="chat"] .akv-mtools,
.akv-root[data-plane="chat"] .akv-mactions,
.akv-root[data-plane="chat"] .akv-ctl{display:none;}
.akv-chathost{position:absolute;z-index:3;inset:0;box-sizing:border-box;
  padding:calc(env(safe-area-inset-top,0px) + ${PAGE_AIR.side}px) ${PAGE_AIR.side}px calc(env(safe-area-inset-bottom,0px) + ${PAGE_AIR.side}px);
  background-color:${AINUBIS.surfaceBase};}
`;

function AinubisScreen({ id, pv }: { id: PackIdentity; pv: ReturnType<typeof useMagnetPreview> }) {
  const t = useT();
  const tx = (key: string, fallback: string) => {
    const v = t(key);
    return v === key ? fallback : v;
  };
  const { lang } = useLang();
  /* Na mobile sa vstupuje na výber sveta, mozog je pod pilulkou (nákres výberu sveta, Matej 5. 11. 2026). */
  const [view, setView] = useState<View>('scroll');
  /* ROVINA — VAULT alebo CHAT. 🔴 CHAT NAOSTRO (appka MVP, 31. 10. 2026): pod `APP_NEW` je rovina CHAT
     ŽIVÝ `AinubisWidget` (edge `ainubis-chat`) vykreslený do prvku `.akv-chathost` — ten istý panel ako
     šuplík, nie maketa. Maketa `VaultChat` (23. 9.) sa zo stránky stiahla; web na dogypt.com
     (`APP_NEW` = false) ostáva ako bol: pilulka zamknutá, CHAT otvára šuplík. */
  const CHAT_LIVE = APP_NEW;
  /* NÁSTENKA = rovina 3, maketa z 24. 9. 2026 (voľby A1 · B2 · C2 · D2 · E2 · F1).
     Naostro ostáva pilulka zamknutá so „soon" — rozostavaná vec stojí za
     zamknutými dverami, rovnako ako chat. */
  const WALL_MOCK = import.meta.env.DEV;
  /* Zoznam zdrojov (`/pack/ainubis/sources`) je súčasť tej istej makety — jeho
     tri vchody sa preto zapínajú spolu s ňou, nie zvlášť. */
  const SOURCES_MOCK = import.meta.env.DEV;
  /* 🔴 ROVINA ŽIJE V ADRESE (`?plane=wall`), nie len v stave komponentu.
     Premerané 24. 9. 2026: zo zdrojov (`/pack/ainubis/sources`) sa človek šípkou
     vracal na `/pack/ainubis` — a pristál vo VAULTE, hoci odišiel z NÁSTENKY.
     Stav komponentu prechod cez inú adresu neprežije. Query parameter ho prežije,
     a navyše sa dá rovina poslať odkazom a prežije obnovenie stránky.
     ⚠️ Parameter sa pridáva DO EXISTUJÚCICH, nie namiesto nich — `setSearchParams({…})`
        by zmazal všetko ostatné, čo na adrese je. */
  const [sp, setSp] = useSearchParams();
  const navigate = usePackNavigate();
  /* Popup pre Dogypťanov: ref, lebo plátno mozgu sa mountuje raz a uzavrelo by si prvú hodnotu. */
  const lockRef = useRef<((w?: LockWhat) => void) | null>(pv?.lock ?? null);
  lockRef.current = pv?.lock ?? null;
  const lockAction = (w: LockWhat = 'action') => lockRef.current?.(w);
  // ZVITKY (DEV ukážka, 3. 10. 2026) — článok zvitku žije na vlastnej adrese
  // `/pack/ainubis/zvitok/:id` (modal-as-route ako článok výletu, kôš 2).
  const memberScrolls = useDemoScrolls();
  // 3,3 MB (`magnet_scrolls`, plné texty): len pre náhľad /magnet. Členovi to brzdilo každý vstup do AINUBISA.
  const publicScrolls = usePublicScrolls(!!pv);
  const scrolls = pv ? publicScrolls : memberScrolls;
  const loc = useLocation();
  const sub = useParams()['*'] || '';
  const zid = sub.match(/^zvitok\/([^/]+)/)?.[1];
  /* MOJE ZNALOSTI (4. 10. 2026) — štatistiky po kliku na fotku v hlavičke, vlastná adresa ako TRIPSTATS. */
  const knowOpen = !pv && /^knowledge\/?$/.test(sub);
  const zstateRaw = useScrollState();
  const zstate = pv ? NO_STATE : zstateRaw;
  // UČEŇ — prstenec okolo fotky nesie level štúdia (6. 11. 2026), ten istý výpočet a zápis ako profil.
  const learner = useLearner(!!pv);
  /* VYPOČUTÉ ≠ PREČÍTANÉ (Matej 8. 10.: „označil som zvitok ako prečítaný, ale nevypočul
     som si podcast… a hore svieti, ako keby som ho vypočul"). Stav zvitku (2) zlučuje oboje;
     počítadlo podcastov číta LEN `listened_at`. */
  const readRowsRaw = useReads();
  const readRows = pv ? NO_ROWS : readRowsRaw;
  // Zvitok otvorený z FEEDU (DOMOV) si nesie cieľ v `state.focus` — ▶ podcast na karte má otvoriť prehrávač.
  const [scrollFocus, setScrollFocus] = useState<string | null>(() => (loc.state as { focus?: string } | null)?.focus || null);
  const [zvToast, setZvToast] = useState('');
  const openScroll = (id: string, focus?: 'pod' | 'src' | 'talk') => {
    /* Náhľad: otvorí sa len zvitok zdarma; ostatné = popup (zámok je vidno už v zozname). */
    if (pv && !isFreeScrollCode(scrolls.find((z) => z.id === id)?.code)) { pv.lock('scroll'); return; }
    /* ▶ PODCAST na karte = prehrávač na celú obrazovku, nie článok (Matej 6. 12. 2026). */
    if (focus === 'pod' && POD_PLAYER_ON && !pv) {
      const z = scrolls.find((x) => x.id === id);
      const pl = z && podLang(z, lang);
      if (z && pl) { const r = readRows[id]; podOpen(z, pl, lang, r && !r.listened_at ? r.listen_sec || 0 : 0); return; }
    }
    setScrollFocus(focus || null);
    // návrat tam, odkiaľ prišiel (zoznam alebo Moje znalosti) — nie vždy na zoznam
    navigate(`/pack/ainubis/zvitok/${id}`, { state: { back: zid ? (loc.state as { back?: string } | null)?.back : loc.pathname + loc.search } });
  };
  const closeScroll = () => { setQueue(false); navigate((loc.state as { back?: string } | null)?.back || '/pack/ainubis'); };
  /** PRISPEJ v článku zvitku → chat s AINUBISOM (➕ Použiť Matej 3. 10. vyradil). */
  const askAinubis = () => (pv ? lockAction('chat') : CHAT_LIVE ? navigate('/pack/ainubis?plane=chat') : openAinubis());
  const shareScroll = (id: string) => {
    const url = `${window.location.origin}/pack/ainubis/zvitok/${id}`;
    const done = () => { setZvToast(scrollUI(lang).copied); window.setTimeout(() => setZvToast(''), 2000); };
    if (navigator.share) navigator.share({ url }).catch(() => undefined);
    else navigator.clipboard?.writeText(url).then(done, () => undefined);
  };
  const openZ = zid ? scrolls.find(z => z.id === zid) : undefined;
  const planeParam = sp.get('plane');
  const [plane2, setPlane2] = useState<'vault' | 'chat' | 'wall'>(
    pv ? 'vault' : planeParam === 'wall' && WALL_MOCK ? 'wall'
      : planeParam === 'chat' && CHAT_LIVE ? 'chat'
        : 'vault',
  );
  /* Záložka nástenky žije v adrese z toho istého dôvodu ako rovina: riadok
     „odkiaľ to viem" pod odpoveďou a vchod z VAULTU vedú rovno do KNIŽNICE,
     a keby to bol len stav komponentu, F5 by človeka hodilo na svorku. */
  const tabParam = sp.get('tab');
  const [wallTab, setWallTab] = useState<'pack' | 'mine' | 'lib'>(
    tabParam === 'mine' || tabParam === 'lib' ? tabParam : 'pack',
  );
  const setQuery = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) { if (v === null) q.delete(k); else q.set(k, v); }
    setSp(q, { replace: true });
  };
  const goPlane = (next: 'vault' | 'chat' | 'wall') => {
    if (pv && next !== 'vault') { lockAction(next === 'chat' ? 'chat' : 'forum'); return; }
    setPlane2(next);
    /* 🐛 8. 10. 2026: po ZDROJOCH viedol čip FÓRUM znova do zdrojov — stav záložky ostal
       'lib', hoci adresa ho zmazala. Rovina sa vždy otvára na svojej prvej záložke. */
    setWallTab('pack');
    setQuery({ plane: next === 'vault' ? null : next, tab: null });
  };
  /* Šípka späť v hlavičke živého panela (rovina CHAT) → ZVITKY. Handler čerstvý cez ref —
     `goPlane` sa pri každom rendri vyrába nanovo. */
  const goPlaneRef = useRef(goPlane);
  goPlaneRef.current = goPlane;
  useEffect(() => onAinubisPlaneBack(() => goPlaneRef.current('vault')), []);
  const pushedPost = useRef(false);
  const goWallTab = (t: 'pack' | 'mine' | 'lib') => {
    setWallTab(t);
    /* ⚠️ Zmaže aj otvorenú kartu — a NEvracia sa históriou. Záznam s `?post=`
       sa tým prepíše, takže SPÄŤ vedie na nástenku pred otvorením, nie znova
       do prekryvu. Preto sa musí zabudnúť aj príznak, že sme pushli. */
    pushedPost.current = false;
    setQuery({ tab: t === 'pack' ? null : t, post: null });
  };
  /* 🔴 OTVORENÁ KARTA SA PUSHUJE, NEZAMIEŇA (voľba E1, 24. 9. 2026).
     Rovina a záložka idú cez `replace` zámerne — prepínanie pohľadu nemá
     zaplniť históriu. Otvorenie karty je OPAK: prekryv sa musí dať zavrieť
     tlačidlom SPÄŤ v prehliadači, a to vie len zápis do histórie.
     ⚠️ Pri príchode ODKAZOM (`?post=w1` ako prvá adresa) sme nič nepushli —
        `history.back()` by človeka vyhodil z appky. Preto si pamätáme, či sme
        pushli my, a inak parameter len odoberieme. */
  const postParam = sp.get('post');
  const goPost = (id: string | null) => {
    if (id) {
      const q = new URLSearchParams(sp);
      q.set('post', id);
      setSp(q);                       // push — späť prekryv zavrie
      pushedPost.current = true;
      return;
    }
    if (pushedPost.current) { pushedPost.current = false; navigate(-1); return; }
    setQuery({ post: null });
  };
  /** Vchod do KNIŽNICE z chatu aj z päty VAULTU — jedno miesto, tri dvere. */
  const openLibrary = () => {
    if (pv) { lockAction('sources'); return; }
    setPlane2('wall');
    setWallTab('lib');
    setQuery({ plane: 'wall', tab: 'lib' });
  };
  /* ── DOGSCROLL ZVITKOV (Matej 8. 10. 2026, nákres `plany/nakres-ainubis-zvitky-2026-10-08`) ──
     Poradie = poradie svetov vo `worlds.ts`, potom okruh a zvitok — DB triedi svet podľa
     abecedy, čo by pri druhom svete poprehadzovalo kánon. */
  const readsReady = useReadsReady();
  const wIdx = (key: string) => VAULT_WORLDS.findIndex((w) => w.key === key);
  const feed = useMemo(
    () => [...scrolls].sort((a, b) => wIdx(a.world) - wIdx(b.world) || a.okruh - b.okruh || a.n - b.n),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scrolls],
  );
  /* SÉRIA (Matej 13. 12. 2026): týždeň Po–Ne s labkami + dnešný zvitok (v1 = prvý neprečítaný v otvorenom svete). */
  const week = useMemo(() => weekStreak(Object.values(readRows)), [readRows]);
  // Zvitok bez textu (rozpracovaný v DB) nesmie byť „dnešný“ — karta týždňa by ponúkla ČÍTAŤ bez názvu (22. 12. 2026).
  const todayScroll = useMemo(() => feed.find((z) => (zstate[z.id] || 0) !== 2 && !!pickText(z, lang).t) ?? null, [feed, zstate, lang]);
  /* VÝBER SVETA (Matej 5. 11. 2026, nákres `plany/nakresy/vault-vyber-sveta-2026-11-05`). Jeden rad všetkých
     zvitkov členov nikdy nedoviedol za Cestu psa: 3 svety na LIVE, všetkých 124 udalostí z prvého. Člen si svet
     vyberie, zoznam ukáže len ten svet a pri ďalšom vstupe appka ide rovno doň (pamäť zariadenia). */
  const [worldKey, setWorldKey] = useState<string | null>(() => {
    if (pv) return null;
    try { return localStorage.getItem(WORLD_STORE); } catch { return null; }
  });
  const worldFeed = useMemo(() => (worldKey ? feed.filter((z) => z.world === worldKey) : []), [feed, worldKey]);
  /* ŠTART = PRVÝ NEPREČÍTANÝ, určí sa RAZ pri vstupe do sveta (po načítaní postupu). Keby sa počítal stále,
     karta by pri dočítaní zmizla spod prsta. Kto prečítal všetko, začína od prvého. */
  const [startId, setStartId] = useState<string | null>(null);
  const startFor = useRef<string | null>(null);
  useEffect(() => {
    if (!worldKey || startFor.current === worldKey || !readsReady || !worldFeed.length) return;
    startFor.current = worldKey;
    setStartId((worldFeed.find((z) => (zstate[z.id] || 0) !== 2) ?? worldFeed[0]).id);
  }, [worldKey, readsReady, worldFeed, zstate]);
  const [showRead, setShowRead] = useState(false);
  const [curId, setCurId] = useState<string | null>(null);
  const [posDd, setPosDd] = useState(false);
  /* POČÚVAJ ZA SEBOU — článok sa otvára s podcastom, ktorý hrá sám a po konci pustí ďalší. */
  const [queue, setQueue] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const mactionsRef = useRef<HTMLDivElement>(null);
  const hideToggle = useHideWhileScrolling(mactionsRef);
  const [flash, setFlash] = useState<string | null>(null);
  const pickWorld = (key: string) => {
    startFor.current = null;
    setStartId(null); setCurId(null); setShowRead(false); setPosDd(false); setQ('');
    setWorldKey(key);
    if (!pv) { try { localStorage.setItem(WORLD_STORE, key); } catch { /* len pohodlie: nabudúce výber */ } }
    requestAnimationFrame(() => listRef.current?.scrollTo(0, 0));
  };
  /* Späť na výber. Posledný svet ostáva zapamätaný, ďalší vstup ide rovno doň. */
  const closeWorld = () => { startFor.current = null; setWorldKey(null); setCurId(null); setShowRead(false); setPosDd(false); setQ(''); };
  /* Zvitok otvorený odkazom alebo z FEEDU: návrat má viesť do jeho sveta. */
  const openZWorld = openZ?.world;
  useEffect(() => {
    if (openZWorld && openZWorld !== worldKey) pickWorld(openZWorld);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openZWorld]);
  /* Zapamätaný svet, ktorý tu už nie je: späť na výber. */
  useEffect(() => {
    if (worldKey && feed.length && !feed.some((z) => z.world === worldKey)) setWorldKey(null);
  }, [worldKey, feed]);
  /* Hľadanie nad menami a upútavkami svetov; vrstvy (panel pri pravom kraji); šuplík filtrov (mobil). */
  const [q, setQ] = useState('');
  // Appka: pole hľadania otvára lupa pri fotke, ako na /map.
  const [searchOpen, setSearchOpen] = useState(false);
  const [lyrOpen, setLyrOpen] = useState(false);

  /* 🔴 KTORÝ POHĽAD MOZOG KRESLÍ (Matej 24. 9. 2026). Základ = farby svetov;
     vrstva POSTUP zhasne mozog do neutrálnej a svieti len prejdené.
     ⚠️ Drží sa v REFE aj v stave: engine si ho číta každý rámec (ref), React
        podľa neho prekresľuje panel (stav). Samotný stav by engine nevidel —
        mountBrain beží mimo Reactu a uzavrel by si prvú hodnotu navždy. */
  const [layer, setLayer] = useState<BrainLayer>('worlds');
  const layerRef = useRef<BrainLayer>('worlds');
  const [sheet, setSheet] = useState(false);
  // POPUP (26. 10. 2026): úchyt sa dal len ťuknúť, nie stiahnuť — teraz ťahá ako každý úchyt v /pack.
  const sheetSwipe = useSheetSwipe(() => setSheet(false));
  /* APPKA (šat AINUBIS 3D): Okruhy sú panel zdola s úchytom, ktorý sa dá stiahnuť (lock POPUP). */
  const posSwipe = useSheetSwipe(() => setPosDd(false));

  const rootRef = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const brain = useRef<BrainHandle | null>(null);
  const ready = !!pv || (!id.loading && !!id.session);

  const names = useMemo(
    () => VAULT_WORLDS.map((w) => tx(`pack.ainubis.world.${w.key}`, w.en)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t],
  );
  /* Plátno sa mountuje RAZ — jeho callbacky preto čítajú aktuálne mená a jazyk z refu. */
  /* Mená okruhov: SK pre slovenčinu, inak EN (návrh) — `vault/circles.ts`. */
  const circleName = (wi: number, oi: number) => {
    const c = VAULT_CIRCLES[VAULT_WORLDS[wi].key]?.[oi];
    return c ? (lang === 'sk' ? c.sk : c.en) : '';
  };
  const live = useRef({ names, tx, circleName, feed, lang, jump: (_id: string) => {}, open: (_id: string) => {} });
  live.current = { ...live.current, names, tx, circleName, feed, lang };
  /* Mozog sa postaví znova, keď prídu zvitky — skutočné počty okruhov dovtedy nepozná. */
  const sizesKey = useMemo(() => feed.map((z) => `${z.world}${z.okruh}`).join(','), [feed]);
  const findZ = (wi: number, oi: number, zo: number) =>
    live.current.feed.find((z) => z.world === VAULT_WORLDS[wi].key && z.okruh === oi + 1 && z.n === zo + 1);
  const liveState = useRef(zstate);
  liveState.current = zstate;
  /* Postup sa načíta až po postavení mozgu — pri každej zmene sa zrná prefarbia. */
  useEffect(() => { brain.current?.refresh(); }, [zstate]);

  /* TÉMY UZLA (Matej 11. 11. 2026: „kliknutím na uzol sa neotvorí daný zvitok a z tej obrazovky sa nedá nikde
     dostať… 1. kliknutie otvorí témy synapsie v zozname a druhý klik na konkrétnu tému otvorí zvitok“).
     Mobil: ťuk na svet alebo okruh = popup so zvitkami toho uzla. PC má zoznam vedľa mozgu, tam sa nič nemení. */
  const [synPick, setSynPick] = useState<{ wi: number; oi?: number } | null>(null);
  /* Otvára sa až po doznení ťuku: prst po zdvihnutí pošle ešte `click`, ktorý by padol na závoj
     práve otvoreného popupu a hneď ho zavrel. Mozog medzitým uzol priblíži. */
  const openSyn = (p: { wi: number; oi?: number }) => window.setTimeout(() => setSynPick(p), 320);
  const openWorld = (wi: number) => {
    const key = VAULT_WORLDS[wi].key;
    if (window.innerWidth < PC_MIN && feed.some((z) => z.world === key)) openSyn({ wi });
    /* Klik na svet v mozgu vyberie svet. Od 22. 9. uzol mozog PRIBLÍŽI a vycentruje (brainEngine focus):
       na PC stojí zoznam vedľa a hneď sa prepne, na mobile by prepnutie priblíženie schovalo,
       tam sa k zoznamu ide pilulkou. Svet bez zvitkov sa nevyberá, povie to bublina mozgu. */
    if (feed.some((z) => z.world === key)) pickWorld(key);
    if (window.innerWidth >= PC_MIN) setView('scroll');
    setFlash(key);
    window.setTimeout(() => setFlash((f) => (f === key ? null : f)), 1400);
  };
  const openWorldRef = useRef(openWorld);
  openWorldRef.current = openWorld;
  const openSynRef = useRef(openSyn);
  openSynRef.current = openSyn;

  // ── MOZOG — mount raz, keď je plátno v DOM ────────────────────────────────
  useEffect(() => {
    const cv = cvRef.current, tip = tipRef.current;
    if (!ready || !cv || !tip) return;
    const isPc = () => window.innerWidth >= PC_MIN;
    brain.current = mountBrain({
      layer: () => layerRef.current,
      canvas: cv,
      tip,
      worlds: VAULT_WORLDS,
      head: APP_NEW ? AI_LOGO : ainubisHead,
      bare: APP_NEW,
      worldArt: APP_NEW ? (w) => svetImg(w.key) : undefined,
      isMobile: () => !isPc(),
      worldName: (wi) => live.current.names[wi],
      circleName: (wi, oi) => live.current.circleName(wi, oi),
      insets: () => ({
        top: (topRef.current?.getBoundingClientRect().bottom ?? 0) + PACK_SPACE.sm,
        /* Cookie lišta sa NEPRIPOČÍTAVA — od 22. 9. obsah prekrýva, neposúva. */
        bottom: isPc() ? BOTTOM_PC : BOTTOM_MOBILE,
      }),
      describe: (role, wi, oi, zo) => {
        const { names: n, tx: x, circleName: cn, lang: lg } = live.current;
        if (role === 'root') return { title: 'AINUBIS', hint: x('pack.ainubis.tip.home', 'Back to the whole brain') };
        /* Svet so zvitkami už NIE JE „vo výstavbe" — zrno nesie meno zvitku a dá sa otvoriť. */
        const has = live.current.feed.some((z) => z.world === VAULT_WORLDS[wi].key);
        if (has && role === 'z') {
          const z = findZ(wi, oi, zo ?? 0);
          if (z) return { title: pickText(z, lg).t, sub: `${n[wi]} · ${cn(wi, oi)}`, hint: x('pack.ainubis.tip.open', 'Click to open') };
        }
        if (has && role === 'o') return { title: cn(wi, oi) || n[wi], sub: n[wi] };
        /* Okruh má vlastné meno; zvitok zatiaľ nie (Matej: „ďalej už nie"). */
        return {
          title: role === 'o' ? (cn(wi, oi) || n[wi]) : n[wi],
          sub: role === 'o' ? `${n[wi]} · ${x('pack.ainubis.tip.circle', 'A chapter being written')}`
            : x('pack.ainubis.tip.scroll', 'A scroll being written'),
          hint: x('pack.ainubis.preparing', 'Coming soon'),
        };
      },
      onWorld: (wi) => openWorldRef.current(wi),
      onRoot: () => (lockRef.current ? lockRef.current('action') : openAinubis()),
      circleSizes: (wi) => {
        const key = VAULT_WORLDS[wi].key, list = live.current.feed.filter((z) => z.world === key);
        if (!list.length) return null;
        const out = Array.from({ length: VAULT_WORLDS[wi].circles }, () => 0);
        list.forEach((z) => { if (z.okruh >= 1 && z.okruh <= out.length) out[z.okruh - 1] += 1; });
        return out;
      },
      onScroll: (wi, oi, zo) => { const z = findZ(wi, oi, zo); if (z) live.current.open(z.id); },
      onCircle: (wi, oi) => {
        if (window.innerWidth < PC_MIN) {
          if (live.current.feed.some((z) => z.world === VAULT_WORLDS[wi].key && z.okruh === oi + 1)) openSynRef.current({ wi, oi });
          return;
        }
        const key = VAULT_WORLDS[wi].key, list = live.current.feed.filter((z) => z.world === key && z.okruh === oi + 1);
        const z = list.find((q) => (liveState.current[q.id] || 0) !== 2) ?? list[0];
        if (z) live.current.jump(z.id);
      },
      /* SKUTOČNÝ POSTUP (4. 10. 2026): zrno `z` okruhu `oi` sveta `wi` = zvitok `<svet>-O<oi+1>-<z+1>`.
         Okruh má v mozgu toľko zŕn, koľko mu dáva rozpad; zvitky, ktoré ešte nie sú, ostávajú modré. */
      progress: (_zi, wi, oi, z) => liveState.current[`${VAULT_WORLDS[wi].key}-O${oi + 1}-${z + 1}`] || 0,
    });
    const ro = new ResizeObserver(() => brain.current?.resize());
    ro.observe(cv);
    return () => { ro.disconnect(); brain.current?.destroy(); brain.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, sizesKey]);

  /* KTORÝ ZVITOK ČLOVEK PRÁVE ČÍTA — karta, ktorá prechádza čiarou v TRETINE zoznamu.
     (Pri čiare tesne pod vrchom sa za „práve čítanú" rátala karta, z ktorej trčal len spodok.)
     Rovnica nad rozmermi, nie IntersectionObserver: ten by pri rýchlom rolovaní hlásil
     viac kariet naraz a pruh by blikal. */
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const top = el.getBoundingClientRect().top + el.clientHeight * 0.33;
      const cards = el.querySelectorAll<HTMLElement>('[data-zid]');
      for (const c of cards) {
        if (c.getBoundingClientRect().bottom > top) { setCurId(c.dataset.zid || null); return; }
      }
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(measure); };
    el.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    on();
    return () => { el.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, [plane2, view, startId, showRead, feed.length, worldKey]);
  /* Mozog ide s človekom — zrno pulzuje, kamera sa presunie pri zmene okruhu. */
  useEffect(() => {
    const z = feed.find((q) => q.id === (zid || curId));
    if (z) brain.current?.follow(wIdx(z.world), z.okruh - 1, z.n - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curId, zid, feed, sizesKey]);

  /* Výška horného pásu ide von ako premenná — DOGSCROLL na mobile začína pod ním,
     nie pod odhadnutým číslom. */
  useEffect(() => {
    const top = topRef.current, root = rootRef.current;
    if (!ready || !top || !root) return;
    const pub = () => root.style.setProperty('--akv-top-h', `${Math.round(top.getBoundingClientRect().bottom) + PACK_SPACE.md}px`);
    pub();
    const ro = new ResizeObserver(pub);
    ro.observe(top);
    return () => ro.disconnect();
  }, [ready]);

  /* „+" NA AINUBIS → POKRAČUJ V PODCASTE N/M (Matej 26. 10. 2026: „zapísať, chat a pokračuj v podcaste… 1/xy").
     Číslo = to isté ako na tlačidle Počúvaj podcast nižšie (prvý nevypočutý z podcastov v poradí); panel ho číta
     z busu. Položka vedie na `?listen=1` a tu sa z toho stane prehrávač — s `replace`, aby sa späť nevrátilo
     na adresu, ktorá by ho pustila znova. Musí to stáť PRED `if (!ready) return` (pravidlá hookov). */
  const podAll = (worldKey ? worldFeed : feed).filter((z) => Object.keys(z.pod || {}).length > 0 && (!pv || isFreeScrollCode(z.code)));
  const podNextZ = podAll.find((z) => !readRows[z.id]?.listened_at);
  const podNext = podNextZ ? `${podAll.indexOf(podNextZ) + 1}/${podAll.length}` : null;
  useEffect(() => {
    if (pv) return;
    setPodcastNext(podNext);
    return () => setPodcastNext(null);
  }, [podNext, pv]);
  const wantListen = sp.get('listen') === '1';
  useEffect(() => {
    if (!wantListen || !ready || pv) return;
    if (!podNextZ) { const n = new URLSearchParams(sp); n.delete('listen'); setSp(n, { replace: true }); return; }
    // „+“ → POKRAČUJ V PODCASTE = prehrávač na celú obrazovku na poslednom podcaste (Matej 6. 12. 2026)
    if (POD_PLAYER_ON) {
      const n = new URLSearchParams(sp); n.delete('listen'); setSp(n, { replace: true });
      podOpenLast(readRows, podAll, lang, podNextZ);
      return;
    }
    setQueue(true);
    setScrollFocus('pod');
    navigate(`/pack/ainubis/zvitok/${podNextZ.id}`, { replace: true, state: { back: '/pack/ainubis' } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantListen, ready, podNextZ?.id]);

  if (!ready) return <div className="akv-root" style={{ position: 'fixed', inset: 0, background: AINUBIS.surfaceBase }} />;

  const plane = (key: 'vault' | 'chat' | 'wall' | 'sources', en: string) => tx(`pack.ainubis.plane.${key}`, en);
  const mask = (ic: string) => ({ WebkitMaskImage: `url(/icons/pack/${ic}.svg)`, maskImage: `url(/icons/pack/${ic}.svg)` });
  const soon = tx('pack.ainubis.soon', 'soon');

  /* OZNAM „OTVORENIE: NOVEMBER 2026" ZANIKOL 8. 10. 2026 — svet 1 je otvorený (Matej: voľba 5,
     nákres `plany/nakres-ainubis-zvitky-2026-10-08`). Text ostáva v i18n pre zamknuté svety. */

  /* ROVINY — jeden render, dve miesta: mobil hore pod identitou, PC v ľavom bloku. */
  const planes = (cls: string) => (
    <nav className={`akv-planes ${cls}`} aria-label="AINUBIS">
      <button type="button" className="akv-plane" aria-current={plane2 === 'vault' ? 'page' : undefined}
        onClick={() => goPlane('vault')}>{APP_NEW && <SysIcon name="dogscroll" size={22} />}{plane('vault', 'Scrolls')}</button>
      {/* CHAT = kôš 3. V PRODUKCII sa otvára tým istým kanálom ako doteraz
          (`ainubisBus`), takže beží presne ten chat, ktorý žije naostro.
          V DEVE sa prepne na MAKETU podľa nákresu v5 (`VaultChat`). */}
      {/* 🔒 Matej 8. 10. 2026: na LIVE funguje LEN ZVITKY — chat, fórum aj zdroje sú
          vyblednuté („čoskoro"), kým ich neupraceme; naplno žijú len na DEVE. */}
      <button type="button" className="akv-plane" aria-current={plane2 === 'chat' ? 'page' : undefined}
        disabled={!CHAT_LIVE && !pv} title={CHAT_LIVE || pv ? undefined : soon}
        onClick={() => goPlane('chat')}>{APP_NEW && <SysIcon name="pridaj-chat" size={22} />}{plane('chat', 'Chat')}</button>
      {/* „čoskoro" len v tooltipe — v SK „NÁSTENKA ČOSKORO" pretiekla z pilulky (390 px aj PC 40 %). */}
      {/* Fórum v appke zatiaľ nie (Matej 9. 11. 2026: „forum daj preč zatial“). */}
      {!APP_NEW && <button type="button" className="akv-plane" aria-current={plane2 === 'wall' && wallTab !== 'lib' ? 'page' : undefined}
        disabled={!WALL_MOCK && !pv} title={WALL_MOCK || pv ? undefined : soon}
        onClick={() => goPlane('wall')}>{plane('wall', 'Forum')}</button>}
      {/* ZDROJE = štvrtá rovina (Matej 8. 10. 2026). Dovtedy záložka KNIŽNICA vnútri fóra;
          obrazovka je tá istá (`?plane=wall&tab=lib`), čip len skracuje cestu.
          Zamknutá rovnako ako fórum — zoznam je zatiaľ maketa s opísanými číslami. */}
      <button type="button" className="akv-plane" aria-current={plane2 === 'wall' && wallTab === 'lib' ? 'page' : undefined}
        disabled={!SOURCES_MOCK && !pv} title={SOURCES_MOCK || pv ? undefined : soon}
        onClick={openLibrary}>{APP_NEW && <SysIcon name="zdroje" size={22} />}{plane('sources', 'Sources')}</button>
    </nav>
  );

  /* ROLETKY — svet sa vyberá výberom alebo v mozgu, TYP a STAV čakajú na zvitky. */
  const chev = <span className="akv-chev" aria-hidden><HandArrowLeft size={12} /></span>;
  const lockedDd = (key: string, en: string) => (
    <div className="akv-dd">
      <button type="button" className="akv-ddb" disabled title={soon}>
        <span>{tx(`pack.ainubis.filter.${key}`, en)}</span>{chev}
      </button>
    </div>
  );

  /* Hľadá bez ohľadu na diakritiku a veľkosť písmen — „vyziva" nájde VÝŽIVU. */
  const norm = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const nq = norm(q.trim());
  const onSearch = (v: string) => {
    setQ(v);
    /* Výsledok hľadania je zoznam — na mobile sa naň prepne sám. */
    if (v.trim()) setView('scroll');
  };
  const search = (
    <label className="akv-search">
      <SearchIc size={14} />
      <input
        type="search"
        value={q}
        onChange={(e) => onSearch(e.target.value)}
        placeholder={tx('pack.ainubis.searchWorld', 'Search this world')}
        aria-label={tx('pack.ainubis.searchWorld', 'Search this world')}
        autoFocus={APP_NEW && searchOpen}
      />
    </label>
  );
  const filtersLabel = t('pack.map.filters');
  const filterBtn = (
    <button type="button" className="akv-fbtn" aria-label={filtersLabel} aria-expanded={sheet} onClick={() => setSheet(true)}>
      <i aria-hidden />{!APP_NEW && filtersLabel}
    </button>
  );
  /* Postup vo VAULTE — dnes nula, lebo žiadny svet ešte nie je otvorený. Keď pribudne
     čítanie, čísla prídu z neho; menovatele sú súčty z rozpadu svetov.
     🔒 Matej 23. 9. 2026: menovatele 62 okruhov / 569 zvitkov OSTÁVAJÚ viditeľné aj
     predtým, než je rozpad svetov odsúhlasený — sú to CIEĽOVÉ čísla, nie stav.
     Zamietnuté boli obe úľavy: skrytie menovateľov („0 svetov · 0 okruhov") aj
     orezanie PC na svety + %. Keď sa rozpad zmení, zmení sa číslo — to je v poriadku. */
  const doneIds = Object.keys(zstate).filter((k) => zstate[k] === 2);
  const read = {
    worlds: VAULT_WORLDS.filter((w) => doneIds.some((k) => k.startsWith(`${w.key}-`))).length,
    /* Okruh sa počíta rovnako ako svet: otvorený = aspoň jeden prečítaný zvitok v ňom. */
    circles: new Set(scrolls.filter((z) => doneIds.includes(z.id)).map((z) => `${z.world}-${z.okruh}`)).size,
    scrolls: doneIds.length,
  };
  // prvý prečítaný zvitok nesmie ukázať 0 % — zaokrúhľuje sa nahor na 1
  const pct = read.scrolls ? Math.max(1, Math.round((read.scrolls / Math.max(1, TOTAL_SCROLLS)) * 100)) : 0;
  /* 🔴 HLAVIČKA = SVETY A %, BEZ MENA (Matej 23. 9. 2026).
     Prvé zadanie: *„ainubis nebude mať pri fotka meno ale počet svetov a okruhov"*,
     spresnené o hodinu: *„ok daj len svety a %"*. Dva riadky s číslami — presne ako
     mapa (`1516,1 KM` / `73 VÝLETOV`), ktorá je podľa toho istého zadania vzorom.
     ⚠️ OKRUHY A ZVITKY TÝM NEZANIKAJÚ. Ráno 23. 9. bolo rozhodnuté, že ich
        menovatele (62 / 569) ostávajú viditeľné — to platí o ZOZNAME a rozpade
        svetov, nie o hlavičke. Hlavička je identita, nie prehľad. */
  /* 🔄 Matej 5. 10. 2026: *„daj okruhy a zvitky bez sveta a na mobile kde sa zmestia len dve
     daj zvitky a %"*. Prebíja „len svety a %" z 23. 9. — PC: OKRUHY | ZVITKY | %,
     mobil (dva riadky): ZVITKY a %. Menovatele ostávajú (lock 23. 9.). */
  /* ── DOGSCROLL: čo sa ukáže, kde človek je, kam skočí ─────────────────────── */
  const filtering = !!nq;
  const feedShown = worldFeed.filter((z) => (!nq || norm(`${pickText(z, lang).t} ${pickText(z, lang).v} ${scrollCircle(z, lang)}`).includes(nq)));
  const startIdx = Math.max(0, feedShown.findIndex((z) => z.id === startId));
  const hiddenN = filtering || showRead ? 0 : startIdx;
  const visible = feedShown.slice(hiddenN);
  const curZ = worldFeed.find((z) => z.id === curId) ?? visible[0] ?? worldFeed[0];
  const curW = curZ ? wIdx(curZ.world) : -1;
  const inWorld = worldFeed;
  const circlesOf = curZ ? Array.from({ length: VAULT_WORLDS[curW].circles }, (_, i) => inWorld.filter((z) => z.okruh === i + 1)) : [];
  const isRead = (z: DemoScroll) => (zstate[z.id] || 0) === 2;
  /* SKOK — na kartu v zozname; skrytú (prečítanú) najprv odhalí. Ráta s pruhom polohy,
     ktorý sa lepí hore — inak by karta zalezla pod neho. */
  const jumpTo = (id: string) => {
    setPosDd(false);
    if (q) setQ('');
    const target = feed.find((z) => z.id === id);
    if (target && target.world !== worldKey) { pickWorld(target.world); setShowRead(true); }
    else if (worldFeed.findIndex((z) => z.id === id) < startIdx) setShowRead(true);
    if (window.innerWidth < PC_MIN) setView('scroll');
    const go = (tries: number) => {
      const el = listRef.current, card = el?.querySelector<HTMLElement>(`[data-zid="${id}"]`);
      if (!el || !card) { if (tries > 0) window.setTimeout(() => go(tries - 1), 60); return; }
      const off = card.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - PACK_SPACE.lg;
      el.scrollTo({ top: Math.max(0, off), behavior: 'smooth' });
    };
    requestAnimationFrame(() => go(10));
  };
  const firstOpen = (list: DemoScroll[]) => list.find((z) => !isRead(z)) ?? list[0];
  live.current.jump = jumpTo;
  live.current.open = (zidOpen: string) => openScroll(zidOpen);
  /* POČÚVAJ PODCAST — vlastné počítadlo, nezávislé od čítania aj od toho, kam človek
     odrolova: vždy PRVÝ NEVYPOČUTÝ podcast v poradí. Kde v ňom skončil, drží `listen_sec`
     (prehrávač pokračuje sám). */
  const hasPod = (z: DemoScroll) => Object.keys(z.pod || {}).length > 0;
  const isHeard = (z: DemoScroll) => !!readRows[z.id]?.listened_at;
  /* V náhľade sa počúva len podcast zvitku zdarma. */
  // Text bloku AINUBISa v náhľade /magnet (13. 10. 2026) — počet zamknutých zvitkov z feedu.
  const pvH = tx('magnet.ai.vault.h', 'The first circle is all yours');
  const pvP = tx('magnet.ai.vault.p', '10 scrolls with a podcast. The other {n} are guarded by a dog.').replace('{n}', String(feed.filter((z) => !isFreeScrollCode(z.code)).length));
  const playable = (z: DemoScroll) => !pv || isFreeScrollCode(z.code);
  const listenQ = worldFeed.filter((z) => hasPod(z) && playable(z) && !isHeard(z));
  const startListen = () => {
    // POČÚVAJ = prehrávač na celú obrazovku na POSLEDNOM podcaste (Matej 6. 12. 2026), nie článok zvitku
    if (POD_PLAYER_ON && !pv && podOpenLast(readRows, worldFeed.filter((z) => hasPod(z) && playable(z)), lang, listenQ[0])) return;
    if (listenQ[0]) { setQueue(true); openScroll(listenQ[0].id, 'pod'); }
  };
  const nextListen = () => {
    const i = openZ ? worldFeed.indexOf(openZ) : -1;
    const nx = worldFeed.slice(i + 1).find((z) => hasPod(z) && playable(z) && !isHeard(z));
    if (nx) openScroll(nx.id, 'pod'); else setQueue(false);
  };
  /* Číslo = poradie podcastu, ktorý sa pustí, z celkového počtu (Matej 8. 10.: „Listen podcast XY/100"). */
  const pods = worldFeed.filter((z) => hasPod(z) && playable(z));
  const listenBtn = (cls: string) => listenQ.length > 0 && (
    <button type="button" className={cls} onClick={startListen}>
      <i aria-hidden />{tx('pack.ainubis.listen', 'Listen to podcast')} <em>{pods.indexOf(listenQ[0]) + 1}/{pods.length}</em>
    </button>
  );
  const posBar = (cls: string) => curZ && (
    <div className={`akv-pos ${cls}`} style={aiWorld(curZ.world)}>
      {APP_NEW ? (
        <>
          <button type="button" className="akv-pos-b wp-back akv-pos-back" title={tx('pack.ainubis.pos.worlds', 'Worlds')}
            aria-label={tx('pack.ainubis.pos.worlds', 'Worlds')} onClick={closeWorld}>
            <SysIcon name="spat" size={22} />
          </button>
          <img className="akv-pos-img" src={svetImg(VAULT_WORLDS[curW].key)} alt="" aria-hidden draggable={false} />
          <span className="akv-pos-w3">{names[curW]}</span>
        </>
      ) : (
        <button type="button" className="akv-pos-b wp-back" aria-pressed title={tx('pack.ainubis.pos.worlds', 'Worlds')} onClick={closeWorld}>
          <BackIc size={12} />
          <span className="akv-pos-ic" aria-hidden style={mask(VAULT_WORLDS[curW].ic)} />
          <span>{names[curW]}</span>
        </button>
      )}
      <span className="akv-pos-c" title={scrollCircle(curZ, lang)}>O{curZ.okruh} · {scrollCircle(curZ, lang)}</span>
      <span className="akv-pos-n">{inWorld.indexOf(curZ) + 1}/{inWorld.length}</span>
      <div className="akv-pos-acts">
        {!filtering && startIdx > 0 && (
          <button type="button" className="akv-pos-b" aria-pressed={showRead}
            title={showRead ? tx('pack.ainubis.pos.hideRead', 'Hide read') : tx('pack.ainubis.pos.read', 'Read')}
            onClick={() => (showRead ? setShowRead(false) : jumpTo(feedShown[0].id))}>
            <span className="akv-up" aria-hidden><HandArrowLeft size={12} /></span>{startIdx}
          </button>
        )}
        <button type="button" className="akv-pos-b" aria-haspopup="listbox" aria-expanded={posDd}
          onClick={(e) => { e.stopPropagation(); setPosDd((v) => !v); }}>
          {tx('pack.ainubis.pos.circles', 'Circles')}<span className="akv-chev" aria-hidden><HandArrowLeft size={12} /></span>
        </button>
      </div>
      <div className="akv-pos-bar" aria-hidden>
        {circlesOf.map((list, i) => (
          <div key={i} className={`pk-progress${i === curZ.okruh - 1 ? ' is-cur' : ''}`} style={{ flex: Math.max(1, list.length) }}>
            <div className="pk-progress__fill" style={fillPct(list.length ? list.filter(isRead).length / list.length : 0)} />
          </div>
        ))}
      </div>
      {posDd && (
        <>
          <span style={{ position: 'fixed', inset: 0, zIndex: -1 }} onClick={() => setPosDd(false)} aria-hidden />
          <div className="akv-pos-dd" role="listbox" style={APP_NEW ? posSwipe.sheetStyle : undefined}>
            {APP_NEW && (
              <div className="akv-stop" {...posSwipe.handle}>
                <span className="akv-grab pk-grab" aria-hidden />
                <div className="akv-sttl">{tx('pack.ainubis.pos.circles', 'Circles')}</div>
              </div>
            )}
            {circlesOf.map((list, i) => {
              const done = list.length > 0 && list.every(isRead);
              return (
                <button key={i} type="button" role="option" disabled={!list.length}
                  aria-selected={i === curZ.okruh - 1}
                  className={`${i === curZ.okruh - 1 ? 'is-cur' : ''}${done ? ' is-done' : ''}`}
                  onClick={() => list.length && jumpTo(firstOpen(list).id)}>
                  <span>O{i + 1} · {circleName(curW, i)}</span>
                  <b>{done && <CheckIc size={12} />}{list.filter(isRead).length}/{list.length}</b>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );

  const vaultPrimary = (
    <>{read.scrolls}/{TOTAL_SCROLLS} {tx('pack.ainubis.stat.scrolls', 'scrolls')}</>
  );
  const vaultStats = (<><b>{pct} %</b></>);

  return (
    <div className={`akv-root${SCROLL_DEMO ? ' has-zv' : ''}`} ref={rootRef} data-view={view} data-plane={plane2}>
      <style>{CSS}</style>
      {APP_NEW && <style>{APP_ICO_CSS}</style>}
      {SCROLL_DEMO && <style>{SCROLL_CSS}{KNOW_CSS}</style>}
      {CHAT_LIVE && <style>{CHATPLANE_CSS}</style>}
      {WALL_MOCK && <style>{VAULT_WALL_CSS}</style>}
      <div className="akv-bg" aria-hidden />

      {/* ── MOZOG ─────────────────────────────────────────────────────────── */}
      <section className="akv-brain" aria-label={tx('pack.ainubis.view.brain', 'Brain')}>
        <canvas ref={cvRef} />
        <div className="akv-tip" ref={tipRef} role="status" />
        {/* ⚠️ Tlačidlá + − ⤾ z nákresu tu NIE SÚ: kit má len plus, mínus ani „späť na
            celok" nemá, a holý znak je brandový dlh (pole NOT IN THE BRAND). Priblíženie
            ide kolieskom a dvoma prstami, oddialenie na východisko mozog samo vycentruje.
            Kresby si treba vypýtať od Mateja. */}
        <div className="akv-ctl">
          <button type="button" className="akv-ctlbtn" aria-expanded={lyrOpen} aria-haspopup="true"
            aria-label={tx('pack.ainubis.layers', 'Layers')} title={tx('pack.ainubis.layers', 'Layers')}
            onClick={(e) => { e.stopPropagation(); setLyrOpen((v) => !v); }}>
            <i aria-hidden />
          </button>
          {lyrOpen && (
            <>
              <span style={{ position: 'fixed', inset: 0, zIndex: -1 }} onClick={() => setLyrOpen(false)} aria-hidden />
              <div className="akv-lpanel" role="group" aria-label={tx('pack.ainubis.layers', 'Layers')}>
                <b>{tx('pack.ainubis.layers', 'Layers')}</b>
                {LAYERS.map((l) => (
                  <Fragment key={l.k}>
                    <button type="button" className="akv-lyr" disabled={!l.live}
                      aria-pressed={l.live && layer === 'progress'}
                      onClick={l.live ? () => {
                        const next: BrainLayer = layerRef.current === 'progress' ? 'worlds' : 'progress';
                        layerRef.current = next; setLayer(next);
                      } : undefined}>
                      <u style={{ background: `rgb(${l.rgb})` }} />
                      {tx(`pack.ainubis.layer.${l.k}`, l.en)}
                      {!l.live && <em>{soon}</em>}
                    </button>
                    {/* Legenda vrstvy. Nie je to tlačidlo — nedá sa zapnúť ani vypnúť,
                        len hovorí, čo farba zrna znamená.
                        ⚠️ Vidno ju LEN KEĎ VRSTVA SVIETI. Pri vypnutej by vysvetľovala
                           farby, ktoré na plátne nie sú — základný pohľad hovorí o svetoch. */}
                    {l.live && l.legend && layer === 'progress' && (
                      <div className="akv-leg">
                        {l.legend.map((g) => (
                          <span key={g.k}>
                            <u style={{ background: `rgb(${g.rgb})` }} />
                            {tx(`pack.ainubis.state.${g.k}`, g.en)}
                          </span>
                        ))}
                      </div>
                    )}
                  </Fragment>
                ))}
              </div>
            </>
          )}
        </div>

      </section>

      {/* ── ROVINA CHAT (naostro pod APP_NEW) ──────────────────────────────────
          Prázdny prvok, do ktorého `AinubisWidget` vykreslí svoj panel (portál) — ten istý
          panel ako šuplík. Celá obrazovka je ÚLOHA: mozog, horný pás ani lišta tu nesvietia
          (`CHATPLANE_CSS`); späť na ZVITKY vedie šípka v hlavičke panela (`onAinubisPlaneBack`). */}
      {CHAT_LIVE && plane2 === 'chat' && !pv && (
        <div className="akv-chathost" ref={setAinubisPlaneHost} />
      )}

      {/* ── ROVINA NÁSTENKA (maketa, len DEV) ────────────────────────────────
          🔴 NA ROZDIEL OD CHATU TU LIŠTA OSTÁVA (voľba A1). Nástenka je ČÍTANIE
          (kôš 2), nie úloha: pilulka „nástenka" musí ostať viditeľná, inak by
          záložka viedla tam, kde sama zmizne. */}
      {WALL_MOCK && plane2 === 'wall' && (
        <VaultWall onBack={() => goPlane('vault')} tab={wallTab} onTab={goWallTab}
          post={postParam} onPost={goPost} />
      )}

      {/* ── DOGSCROLL — dnes upútavky svetov, v novembri pás zvitkov ────────── */}
      {/* ⚠️ V chate sa NEVYKRESĽUJE VÔBEC. Atribút `hidden` nestačil — `.akv-scroll`
          má v CSS `display:flex`, ktorý ho prebije, a panel svetov presvital pod
          vláknom. Tá istá pasca čaká pri každom `hidden` nad flexom. */}
      {plane2 === 'vault' && (
      <aside className="pk-stage akv-scroll" aria-label={tx('pack.ainubis.view.dogscroll', 'Dogscroll')}>
        {/* ZAMKNUTÁ HLAVIČKA (Matej 22. 9.): nadpis · roviny · filtre · vrstvy.
            Logo, eyebrow a trojriadkový úvod zanikli — „opäť je tam veľa textu".
            „Stavba pred očami" nesie oznam hore a pilulka na každej karte. */}
        <header className="akv-lhead">
          {/* Riadok nadpisu má PRAVÚ STRANU VOĽNÚ — Matej 22. 9.: „vedľa nadpisu sa žiada
              niečo doplniť, asi časom filter, zoradenie". Pod nadpis už nič nepribúda,
              ľavý blok má čo najviac miesta na scrolling.
              🔒 Matej 23. 9. 2026: OSTÁVA PRÁZDNA. Zoradenie ani prstenec postupu tam
              nejdú — kým je v zozname 7 upútaviek svetov, ovládač je nábytok bez práce
              (a postup už nesie riadok pod menom). Vracia sa to až so zvitkami. */}
          <div className="akv-lhead-row">
            <div>
            <h1 className="akv-title">{tx('pack.ainubis.dogscroll.title', 'Dogscrolling')}</h1>
            <p className="akv-claim">{tx('pack.ainubis.dogscroll.claim', 'Your dog will thank you for this scroll.')}</p>
            </div>
            {/* 🔓 Pravá strana nadpisu (prázdna od 23. 9. „kým nie sú zvitky") — Matej 8. 10.:
                POČÚVAJ ZA SEBOU, podcasty jeden za druhým od miesta, kde člen je. */}
            {SCROLL_DEMO && listenBtn('akv-listen')}
          </div>
          {planes('akv-planes-l')}
          {SCROLL_DEMO && posBar('akv-pos--l')}
        </header>

        {/* Čiara pod hlavičkou až pri rolovaní (Matej 11. 11. 2026: „v úvode sa prekrýva s blokom“) — `data-scrolled` číta `ainubis/3d/vault.ts`. */}
        <div className="akv-list" ref={listRef} data-retap-top
          onScroll={(e) => { hideToggle(); rootRef.current?.toggleAttribute('data-scrolled', e.currentTarget.scrollTop > 4); }}>
        <div className="akv-col">
          {SCROLL_DEMO && listenBtn('akv-listen akv-listen--m')}
          {worldKey && feed.length > 0 && feedShown.length === 0 && <p className="akv-empty">{tx('pack.ainubis.noMatch', 'Nothing found.')}</p>}
          {pv && feed.length > 0 && (
            /* BLOK AINUBISA (mobil) — ten istý komponent na každej stránke náhľadu. */
            <div className="akv-pvinfo">
              <MagnetAinubisBlock where="list" h={pvH} p={pvP} />
            </div>
          )}
          {SCROLL_DEMO && visible.map((z, i) => (
            <ScrollCard key={z.id} eager={i === 0} z={z} lang={lang} worldName={names[wIdx(z.world)]} onOpen={openScroll} onShare={shareScroll}
              lock={pv ? () => lockAction() : undefined} locked={!!pv && !isFreeScrollCode(z.code)} />
          ))}
          {/* SÉRIA — TVOJ TÝŽDEŇ + DNEŠNÝ ZVITOK (nákres `plany/nakresy/seria-zdravie-2026-12-13`, bloky seriaBlok / seriaPlny). */}
          {WEEK_STREAK_ON && !worldKey && !pv && readsReady && todayScroll && (() => {
            const z = todayScroll;
            const zt = pickText(z, lang);
            const pl = podLang(z, lang);
            const pod = pl ? z.pod[pl] : null;
            const mins = pod ? Math.max(1, Math.round(pod.sec / 60)) : 0;
            const left = 7 - week.paws;
            const dn = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
            const dd = ['PO', 'UT', 'ST', 'ŠT', 'PI', 'SO', 'NE'];
            const sealLv = Math.min(8, Math.max(1, week.fullWeeks - 1));
            return (
              <section className="nk-se" aria-label={tx('pack.ainubis.week.title', 'Your week')}>
                <h2 className="wp-label">{tx('pack.ainubis.week.title', 'Your week')}</h2>
                <div className="akv-world wp-card" style={{ '--ai-w': '201,154,63' } as React.CSSProperties}>
                  <img className="wp-img" src={`/icons/pack/ainubis-odznaky/seria-${sealLv}.webp`} alt="" aria-hidden draggable={false} />
                  <span className="wp-top"><span className="wp-name">{week.paws} / 7</span></span>
                  <span className="wp-tease">{tx('pack.ainubis.week.streak', 'Full weeks in a row')}: <b style={{ color: '#F5E4AE' }}>{week.fullWeeks}</b></span>
                  <span className="nk-week">
                    {week.days.map((st, i) => (
                      <span key={dn[i]} className={`nk-day ${st}`}>
                        <i><img src="/icons/sys/hodnotenie-packa.webp" alt="" aria-hidden draggable={false} /></i>
                        {tx(`pack.ainubis.week.d.${dn[i]}`, dd[i])}
                      </span>
                    ))}
                  </span>
                  {week.full ? (
                    <span className="nk-seal">
                      <img src={`/icons/pack/ainubis-odznaky/seria-${sealLv}.webp`} alt="" aria-hidden draggable={false} />
                      <span><b>{tx('pack.ainubis.week.seal', 'Fire for education')}</b>
                        {tx('pack.ainubis.week.sealP', 'Full week number {n} in a row. Further scrolls today count towards Hours, the streak is done for this week.').replace('{n}', String(week.fullWeeks))}</span>
                    </span>
                  ) : (
                    <span className="nk-note">
                      {week.todayIdx === 6
                        ? <>{tx('pack.ainubis.week.noteSun', 'Today you catch up')} <b>{left}</b> {tx('pack.ainubis.week.noteSun2', 'to fill the week.')}</>
                        : <>{tx('pack.ainubis.week.note', 'To a full week you need')} <b>{left}</b> {tx('pack.ainubis.week.note2', 'more. One scroll a day, catching up is allowed.')}</>}
                    </span>
                  )}
                </div>
                <div className="akv-world wp-card" style={{ '--ai-w': '91,224,240' } as React.CSSProperties}>
                  <img className="wp-img" src="/icons/sys/pridaj-podcast.webp" alt="" aria-hidden draggable={false} />
                  <span className="wp-top"><span className="wp-name">{week.full ? tx('pack.ainubis.week.more', 'One more?') : tx('pack.ainubis.week.today', 'Today\'s scroll')}</span></span>
                  <span className="wp-tease">{zt.t}{mins > 0 && ` · ${tx('pack.ainubis.week.podcast', 'podcast')} ${mins} min`}</span>
                  <span className="nk-btns">
                    {pod && <button type="button" className="pk-b3 pk-b3--gold" onClick={() => openScroll(z.id, 'pod')}>{tx('pack.ainubis.week.listen', 'Listen')}</button>}
                    <button type="button" className="pk-b3 pk-b3--paper" onClick={() => openScroll(z.id)}>{tx('pack.ainubis.week.read', 'Read')}</button>
                  </span>
                </div>
              </section>
            );
          })()}
          {/* VÝBER SVETA: svet so zvitkami sa otvorí, ostatné vidno so zámkom. Kým sa zoznam načíta, karty sú neutrálne. */}
          {!worldKey && (
            <section className="wp-pick" aria-label={tx('pack.ainubis.pick.title', 'Choose a world')}>
              <h2 className="wp-label">{tx('pack.ainubis.pick.title', 'Choose a world')}</h2>
              <div className="wp-grid">
                {VAULT_WORLDS.map((w, i) => {
                  const list = feed.filter((z) => z.world === w.key);
                  const head = (
                    <>
                      {APP_NEW
                        ? <img className="wp-img" src={svetImg(w.key)} alt="" aria-hidden draggable={false} />
                        : <span className="akv-wic wp-ic" aria-hidden style={mask(w.ic)} />}
                      <span className="wp-top">
                        <span className="wp-name">{names[i]}</span>
                        {list.length > 0 && <span className="wp-go" aria-hidden><BackIc size={14} /></span>}
                        {feed.length > 0 && !list.length && <span className="wp-lock" aria-hidden><LockIc size={14} /></span>}
                      </span>
                      {APP_NEW && <span className="wp-tease">{tx(`pack.ainubis.tease.${w.key}`, w.tease)}</span>}
                    </>
                  );
                  if (!list.length) return (
                    <div key={w.key} id={`akv-w-${w.key}`} aria-disabled style={aiWorld(w.key)}
                      className={`akv-world wp-card is-soon${flash === w.key ? ' is-flash' : ''}`}>
                      {head}
                      <span className="wp-row">{feed.length > 0 && <span className="akv-wsoon">{tx('pack.ainubis.preparing', 'Coming soon')}</span>}</span>
                    </div>
                  );
                  const done = list.filter(isRead).length;
                  return (
                    <button key={w.key} type="button" id={`akv-w-${w.key}`} style={aiWorld(w.key)} onClick={() => pickWorld(w.key)}
                      className={`akv-world wp-card${flash === w.key ? ' is-flash' : ''}`}>
                      {head}
                      <span className="wp-row">
                        <span className="pk-progress"><span className="pk-progress__fill" style={fillPct(done / list.length)} /></span>
                        <span className="wp-num"><b>{done} / {list.length}</b><i>{tx('pack.ainubis.stat.scrolls', 'scrolls')}</i></span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
          {SOURCES_MOCK && !pv && (
            <button type="button" className="akv-entry" onClick={openLibrary}>
              {tx('pack.ainubis.sources.entry', 'What this brain stands on')}
              <b>{VAULT_SOURCE_TOTALS.documents} {tx('pack.ainubis.sources.entryN', 'documents')}{chev}</b>
            </button>
          )}
        </div>
        </div>
      </aside>
      )}

      {/* ── HORE: IDENTITA + OZNAM, POD TÝM ROVINA (Matej 22. 9.) ─────────────── */}
      <div className="akv-top" ref={topRef}>
        {!pv && <PackIdentityBar
          id={id}
          middle={APP_NEW && worldKey ? (
            <button type="button" className="akv-lupa" aria-label={tx('pack.ainubis.searchWorld', 'Search this world')} aria-expanded={searchOpen}
              onClick={() => { if (searchOpen) setQ(''); setSearchOpen((v) => !v); }}>
              <SearchMark size={24} />
            </button>
          ) : undefined}
          primary={vaultPrimary}
          stats={vaultStats}
          mStats={[
            { v: `${read.scrolls}/${TOTAL_SCROLLS}`, l: tx('pack.ainubis.stat.scrolls', 'scrolls') },
            { v: `${pct} %`, l: tx('pack.ainubis.stat.read', 'read') },
          ]}
          pcStats={[
            { v: `${read.circles}/${TOTAL_CIRCLES}`, l: tx('pack.ainubis.stat.circles', 'circles') },
            { v: `${read.scrolls}/${TOTAL_SCROLLS}`, l: tx('pack.ainubis.stat.scrolls', 'scrolls') },
            { v: `${pct} %`, l: tx('pack.ainubis.stat.read', 'read') },
          ]}
          onMe={() => navigate('/pack/ainubis/knowledge')}
          ring={RANK_BADGE_ON ? { level: learner.level, pct: learner.pct, vars: learnerRingVars(learner.level),
            aria: `${tx('pack.rank.learner', 'Disciple')} ${learner.level}` } : undefined}
        />}
        {/* PC: hľadanie a filtre POD hlavičkou nad mozgom, ako na /map (Matej 22. 9.). */}
        {worldKey && <div className="akv-ptools">
          {search}
          {!APP_NEW && <div className="akv-filters">
            {lockedDd('type', 'Type')}
            {lockedDd('state', 'Status')}
          </div>}
        </div>}
        {/* 🔴 PORADIE NA MOBILE = PORADIE NA `/map` (Matej 23. 9. 2026):
            *„mobil zobrazenie na /map by sa mal zhodovať a mal by si podľa neho urobiť
            aj ainubis"* — identita → HĽADANIE + FILTRE → prepínače. Do 23. 9. tu boli
            prepínače NAD hľadaním, teda presne naopak než na mape.
            ⚠️ Na PC sa tým NEMENÍ NIČ: `.akv-toprow` je tam `display:none` a roviny
               žijú v ľavom bloku — to je vlastné rozhodnutie z toho istého rána
               („OSTÁVA TAK, presun hore aj na PC zamietnutý"). Presúva sa poradie
               v DOM, nie miesto rovín. */}
        {worldKey && (!APP_NEW || searchOpen) && <div className="akv-mtools">
          {search}
          {!APP_NEW && filterBtn}
        </div>}
        {/* V appke filter zatiaľ nie je (Matej 11. 11. 2026: „pri ainubisovi v apke zatiaľ filter nemusí byť"). */}
        {!(APP_NEW && worldKey && searchOpen) && <div className="akv-toprow">{planes('akv-planes-t')}</div>}
        {SCROLL_DEMO && posBar('akv-pos--t')}
      </div>

      {/* ŠUPLÍK FILTROV (mobil) — vzor .trp-msheet: všetky filtre na jednom mieste. */}
      {sheet && (
        <>
          <div className="akv-sback" onClick={() => setSheet(false)} aria-hidden />
          <div className="akv-sheet" role="dialog" aria-label={t('pack.map.filters')} style={sheetSwipe.sheetStyle}>
            <div className="akv-stop" {...sheetSwipe.handle}>
              <span className="akv-grab pk-grab" aria-hidden />
              <div className="akv-sttl">{t('pack.map.filters')}</div>
            </div>
            {([['type', 'Type'], ['state', 'Status']] as const).map(([k, en]) => (
              <div className="akv-sgrp" key={k}>
                <b>{tx(`pack.ainubis.filter.${k}`, en)} · <em>{soon}</em></b>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ── DOLE POHĽAD (len mobil) — ikonka aj text ukazujú CIEĽ, nie stav ──── */}
      <div className="akv-mactions" ref={mactionsRef}>
        <button
          type="button"
          className="akv-mtoggle"
          onClick={() => setView((v) => (v === 'brain' ? 'scroll' : 'brain'))}
        >
          {APP_NEW
            ? <SysIcon name={view === 'brain' ? 'dogscroll' : 'mozog'} size={38} />
            : <i aria-hidden style={mask(view === 'brain' ? 'menu' : 'idea')} />}
          {view === 'brain'
            ? tx('pack.ainubis.view.dogscroll', 'Dogscroll')
            : tx('pack.ainubis.view.brain', 'Brain')}
        </button>
      </div>

      {/* 🔴 LIŠTA SA VYKRESĽUJE LEN VO VAULTE (Matej 23. a 24. 9. 2026, lock §3).
          Koreň je MIESTO, nie rovina: `/pack/ainubis` je piaty slot chrbtice, ale
          pristáva na VAULTE. CHAT aj NÁSTENKA sú o krok hlbšie, takže z oboch
          vedie JEDNO gesto von — šípka späť.
          ⚠️ 24. 9. ráno tu ešte platilo A1 („na nástenke lišta ostáva"). Matej to
             po videní vrátil: *„nástenka tiež nemusí mať spodný nav ale šípku
             spať, nie sú to koreňové obrazovky nie?"* — a mal pravdu.
          ⚠️ NEVYKRESLIŤ, NIE SKRYŤ: `navRef` v lište publikuje `--pack-nav-h`
             a skrytá lišta by appke tvrdila, že pod obsahom je 68 px, ktoré tam
             nie sú. */}
      {/* 5. 10. 2026 (test po FLIPe): MOJE ZNALOSTI sú podobrazovka so šípkou späť — lišta
          v polohe AINUBIS splitu tam na PC ležala cez zoznam svetov. To isté otvorený ZVITOK
          (2. kolo testu: lišta cez text článku) — zatvára ho šípka `.zv-back`. */}
      {plane2 === 'vault' && !pv && !knowOpen && !openZ && (
        <PackBottomNav avatarUrl={id.avatarUrl} avatarInitial={id.avatarInitial} dogs={id.dogs} />
      )}
      {/* PREHLIADKA žije v lište a chat lištu nemá: posledný krok úvodu (ukazuje na `+` v chate) si preto obrazovka nesie sama,
          tak ako SNIFFER. Len keď prehliadka už beží, rozhovor nikdy nepreruší (kôš 3). */}
      {KOMNATY_ON && plane2 === 'chat' && !pv && komnataBezi() && (
        <PackKomnaty dogs={id.dogs ?? []} avatarUrl={id.avatarUrl ?? null} />
      )}
      {synPick && (() => {
        const key = VAULT_WORLDS[synPick.wi].key;
        const list = feed.filter((z) => z.world === key && (synPick.oi === undefined || z.okruh === synPick.oi + 1));
        const groups = synPick.oi === undefined
          ? Array.from({ length: VAULT_WORLDS[synPick.wi].circles }, (_, i) => ({ oi: i, list: list.filter((z) => z.okruh === i + 1) })).filter((g) => g.list.length)
          : [{ oi: synPick.oi, list }];
        return (
          <PackPopup title={synPick.oi === undefined ? names[synPick.wi] : (circleName(synPick.wi, synPick.oi) || names[synPick.wi])}
            onClose={() => setSynPick(null)} className="akv-syn">
            {groups.map((g) => (
              <div key={g.oi} className="akv-syn-grp">
                {synPick.oi === undefined && <h3 className="akv-syn-h">{circleName(synPick.wi, g.oi)}</h3>}
                {g.list.map((z) => (
                  <button key={z.id} type="button" className="akv-syn-row"
                    onClick={() => { setSynPick(null); openScroll(z.id); }}>
                    <span>{pickText(z, lang).t}</span>
                    {isRead(z) && <CheckIc size={16} />}
                  </button>
                ))}
              </div>
            ))}
          </PackPopup>
        );
      })()}
      {SCROLL_DEMO && openZ && (
        <ScrollView z={openZ} all={scrolls} lang={lang} focus={scrollFocus}
          onClose={closeScroll} onOpen={(i) => openScroll(i)} onUse={askAinubis} onShare={shareScroll}
          queue={queue} onNext={nextListen} lock={pv ? () => lockAction() : undefined} />
      )}
      {SCROLL_DEMO && knowOpen && !openZ && (
        <VaultKnowledge scrolls={scrolls} lang={lang} avatarUrl={id.avatarUrl}
          dogUrl={(id.dogs ?? []).find((d) => d.cloudinary_main_url)?.cloudinary_main_url as string | undefined} avatarInitial={id.avatarInitial}
          ownerName={id.session?.user?.email ? firstNameFrom(id.session.user.email, (id.session.user.user_metadata?.full_name || id.session.user.user_metadata?.name) as string | undefined) : id.avatarInitial}
          who={(id.dogs ?? []).map((d) => d.dog_name).filter(Boolean).join(' · ')}
          worldName={(key) => names[VAULT_WORLDS.findIndex((w) => w.key === key)] || key}
          onClose={() => navigate('/pack/ainubis')} onOpen={(i) => openScroll(i)} />
      )}
      {/* NÁHĽAD /magnet — ten istý blok DOLE v pravej časti s CTA vo vnútri (Matej 13. 10.:
          *„tú istú logiku aplikuj na ainubisa… nedávaj profil"*). Len PC; mobil ho má v zozname. */}
      {pv && feed.length > 0 && !openZ && (
        <div className="akv-pvdock"><MagnetAinubisBlock where="dock" h={pvH} p={pvP} /></div>
      )}
      {zvToast && <div className="zv-toast" role="status">{zvToast}</div>}
      {!pv && <MessagingOverlayHost />}
    </div>
  );
}
