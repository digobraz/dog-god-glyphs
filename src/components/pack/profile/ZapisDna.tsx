// ZÁPIS DŇA v4 — nahrádza AINUBIS okno „Dnešok" v appke (`APP_NEW`), 31. 10. 2026.
// Zadanie `plany/zadanie-zapis-dna-v4-2026-10-31.md`, nákres `plany/nakresy/dennik-2026-10-30/tpl3.html`.
//
// Matej 31. 10. v testovacej appke: *„zapíš dnešok je tam stále ainubis a nie to čo tam má byť"*.
// Pripomienky k v3 (30. 10.): *„tých 21 dlaždíc je ok, ale musíme to nejak rozumne rozložiť, aby to nebolo cez celú
// obrazovku"* · *„zápis textový dajme ako prvý"* · *„animácia ok"*  →  POPUP (šuplík zdola), nie celá obrazovka.
//
// 🔁 v5 = NÁKRES B (Matej 31. 10. 2026 nad `plany/nakresy/zapis-dna-2026-10-31/`: „páči sa mi najviac B“ ·
//    „daj len tri vedľa seba venčenie prechádzka chvíľka a hru daj medzi pills“ · „všetky tie pills rad radom bez
//    kategórií … len s čiarami“ · krmenie z panela preč — „to sa mi zdá zbytočné“ · x/y pod dlaždicou preč, mýlilo
//    sa za „koľkokrát dnes“ · „čo si dnes zažil by malo otvoriť písací panel, kde človek vidí text“):
//   hore    kruhy psov (multidog, ťuk = s kým) + DNES + dátum v jednom riadku
//   RUTINA  3 karty v rade (venčenie s bodkami do 3, prechádzka, chvíľa spolu)
//   pilulky všetko ostatné rad radom, okruhy (deň · zdravie · ďalšie) delí len zlatá čiarka, bez nadpisov
//   veta    pole „Čo dnes zažil?“ → ťuk otvorí PÍSACÍ PANEL na celú obrazovku nad klávesnicou (text + fotka + HOTOVO)
//   dole    lapis ZAPÍSAŤ DEŇ · N → pečať s číslom dňa → pásy odznakov → šuplík zbehne, deň v kalendári dostane ✓
//
// 🔁 v6 (Matej 9. 11. 2026, hárok I6/I7, Papyrus 3D): RUTINA a pilulky nahradila jedna plná mriežka po troch (viď GRID nižšie).
// 🔁 v7 (Matej 21. 11. 2026: „tie bloky musíme zmenšiť, aby sa to celé vošlo bez scrollu na mobil“): mriežka po ŠTYROCH,
//    5 radov × 76 px namiesto 7 × 96 px (obsah 955 → ~600 px). Na nízkom okne (≤ 700 px, iPhone SE) 66 px a bez štítku nad poľom.
//
// 🔴 Každý ťuk = riadok `devotion_events` (`grant-devotion`, kind 'claim'; body 0 — ☥ body sú zrušené, level = roky).
//    Text → `dog_events` diary.note, míľnik → diary.milestone, váha → health.weightKg (existujúci zápis váhy).
//    Výlet sa NEŤUKÁ: odznak VÝLETY ide len zo zapísaného výletu (`trip_walked`), dlaždica vedie do „Zapíš výlet".
// ⚠️ `supabase.rpc` volať VIAZANE (nie `const { rpc } = supabase`) a FileList z inputu skopírovať `Array.from` PRED await.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PackPopup } from '@/components/pack/PackPopup';
import { useBackClose } from '@/components/pack/diary/useBackClose';
import { useKeyboardLift, kbLiftCSS } from '@/components/pack/diary/useKeyboardLift';
import { useFlowKeyboardFix } from '@/hooks/useFlowKeyboardFix';
import { PACK_THEME, PACK_R, PACK_SPACE, PACK_TEXT, FONT_TITLE, FONT_UI, BRAND_GOLD_BTN, PF_FIELD_CSS, PHOTO_CSS, PROGRESS_CSS } from '@/components/pack/packTheme';
import { LAPIS, LAPIS_BTN_SHADOW, PICK_INK, pickTintCSS } from '@/components/pack/navGoldSkin';
import { HandCheck } from '@/components/pack/HandIcons';
import { CameraIc, TrashIc } from '@/components/app/sysSwap';
import { ZapisGlyph } from '@/components/pack/SysIcon';
import { BackIcon, backCircleCSS } from '@/components/pack/BackButton';
import { ThinArrow } from '@/components/pack/ThinArrow';
import { supabase } from '@/integrations/supabase/client';
import { grantDevotion } from '@/lib/devotionGrant';
import { appendDogEvents } from '@/lib/dogEvents';
import { chipOf, diaryEvent, todayKey } from '@/components/pack/diary/diaryModel';
import { compressFile } from '@/lib/photoIntake';
import { sizedUrl, uploadDogDiaryPhoto } from '@/services/cloudinaryService';
import { readTriplist } from '@/components/pack/triplist/triplist';
import { toast } from '@/hooks/use-toast';
import { useT, useLang } from '@/i18n/LanguageContext';
import { intlLocale } from '@/i18n/bcp47';
import { BADGE_FAMILIES, badgeImg, badgeTier } from './badgeRegister';
import { APP_NEW, RANK_LIMITS_ON } from '@/lib/packFlags';
import { KIND_FAMILY, loadMyActivity, badgeCounts } from './badgeShelf';
import { ZTILES, loadZapisDays, type ZTile } from './zapisDnaModel';
import { moment, uder } from '@/lib/momenty';
import { useMySeal } from './sealStore';
import type { SealTier } from './dogSeal';
import type { KartaDnaAct, KartaDnaDog } from './KartaDna';

/** KARTA DŇA po zápise (Matej 25. 11. 2026: „po zápise ide obrazovka so sumárom… na zdieľanie“) — len appka; web zatvára ako doteraz. */
const KARTA_DNA_ON = APP_NEW;
const KartaDna = lazy(() => import('./KartaDna').then((m) => ({ default: m.KartaDna })));

const T = PACK_THEME;
const S = PACK_SPACE;
const TX = PACK_TEXT;
const EMOJI_FONT = "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";

interface TodayDog { id: string; name: string | null; photo: string | null; diet: 'kibble' | 'barf' | null; done: Record<string, number> }
interface Today { day: string; dogs: TodayDog[] }

/** MRIEŽKA DNA (hárok I6, I7; Matej 9. 11. 2026): krmenie zrušené (dlaždica sa neponúka, dáta a staršie zápisy ostávajú),
 *  jedna plná mriežka bez dier (v7 21. 11.: po štyroch, 20 dlaždíc = 5 radov). Poradie = skupiny: pohyb · hra · zdravie · ostatné, každá jemne zafarbená. */
const GRID: ReadonlyArray<readonly [group: string, ids: readonly string[]]> = [
  ['g1', ['walk_short', 'walk', 'trip', 'presence']],
  ['g2', ['play', 'training', 'swim', 'hare', 'sniff', 'contest']],
  ['g3', ['vet', 'tick', 'spa', 'weight']],
  ['g4', ['lazy', 'sunset', 'mischief', 'abroad', 'milestone', 'away']],
];

/** Strop šuplíka zápisu: vyšší než MODAL_MAX_H z packTheme. Šuplík stojí na spodku a spodnú safe-area si drží `.zd-foot`, takže ju netreba
 *  odpočítať druhýkrát; hore stačí 8 px pod hodinami (Matej 22. 11. 2026: na iPhone 402×874 panel o kúsok scrolloval). */
const ZD_MAX_H = 'calc(100dvh - env(safe-area-inset-top, 0px) - 8px)';

const CSS = `
.ppu-sheet.zd-pop{overflow:hidden;}
/* dve triedy = prebije .ppu-sheet z PackPopup aj .zd-pop z kbLiftCSS; klávesnicu odpočíta rovnako */
@media (max-width:767px){.ppu-sheet.zd-pop{max-height:calc(${ZD_MAX_H} - var(--dia-kb,0px));}}
/* Úchyt je celý vrch šuplíka (52 px), nie 4 px prúžok: v teste 9. 11. 2026 sa panel nedal stiahnuť, lebo prst trafil telo (bod 12). */
.zd-pop .ppu-grab{margin:${S.lg}px auto;}
.zd-pop .ppu-body{padding:0;display:flex;flex-direction:column;min-height:0;overflow:hidden;}
.zd-sheet{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;color:${T.inkStrong};font-family:${FONT_UI};}
.zd-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 ${S.lg}px ${S.md}px;}
.zd-top{display:flex;align-items:center;gap:${S.md}px;padding:0 0 ${S.sm}px;}
.zd-top .zd-dogs{margin:0;}
.zd-top .zd-dog{width:48px;height:48px;}
.zd-day{margin:0;font-family:${FONT_TITLE};font-weight:700;font-size:${TX.h1}px;letter-spacing:.14em;text-transform:uppercase;color:${T.inkStrong};} /* písmo: nadpis */
.zd-daynav{flex:1;min-width:0;display:flex;align-items:center;gap:${S.sm}px;}
.zd-daynav>div{flex:1;min-width:0;}
.zd-dnav{${backCircleCSS('pale')}flex:none;}
.zd-dnav:disabled{opacity:.3;cursor:default;}
.zd-date{margin:0;font-family:${FONT_UI};font-weight:500;font-size:${TX.label}px;color:${T.inkWarm};}
.zd-dogs{display:flex;gap:${S.sm}px;}
.zd-dog{appearance:none;display:grid;place-items:center;width:40px;height:40px;padding:0;border-radius:${PACK_R.pill}px;cursor:pointer;overflow:hidden;
  border:2px solid ${T.border};background:${T.tileBg};opacity:.5;transition:opacity .15s,border-color .15s,transform .15s;}
.zd-dog img{width:100%;height:100%;object-fit:cover;display:block;}
.zd-dog i{font-style:normal;font-family:${FONT_TITLE};font-weight:700;font-size:${TX.lead}px;color:${T.inkStrong};} /* písmo: meno */
.zd-dog.on{opacity:1;border-color:${LAPIS.edge};}
.zd-dog:active{transform:scale(.94);}
.zd-link{appearance:none;border:0;background:none;padding:0;cursor:pointer;font:inherit;font-weight:600;font-size:${TX.label}px;color:${PICK_INK.lapis};text-decoration:underline;}
.zd-sec{margin:${S.md}px 0 ${S.sm}px;font-family:${FONT_UI};font-weight:500;font-size:${TX.micro}px;letter-spacing:.26em;text-transform:uppercase;color:${T.inkWarm};}
.zd-tile{appearance:none;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${S.xs}px;min-width:0;
  height:80px;padding:${S.xs}px 2px ${S.md}px;border-radius:${PACK_R.tile}px;border:1px solid ${T.border};background:${T.tileBg};color:${T.inkStrong};
  font:inherit;font-weight:500;font-size:${TX.micro}px;line-height:1.1;text-align:center;cursor:pointer;user-select:none;
  transition:transform .15s,background .15s,border-color .15s;-webkit-tap-highlight-color:transparent;}
.zd-tile:active:not(:disabled){transform:scale(.94);}
.zd-tile em{font-style:normal;font-size:${TX.h2}px;line-height:1;font-family:${EMOJI_FONT};}
.zd-tile b{font-weight:500;max-width:100%;overflow-wrap:anywhere;}
.zd-tile.on{${pickTintCSS(LAPIS.edge, PICK_INK.lapis)}}
.zd-tile.got{opacity:.5;cursor:default;}
.zd-tile .n{position:absolute;top:${S.xs}px;right:${S.xs}px;min-width:18px;height:18px;padding:0 ${S.xs}px;border-radius:${PACK_R.pill}px;box-sizing:border-box;
  border:1px solid ${LAPIS.edge};background:${LAPIS.fill};color:${PICK_INK.lapis};font-family:${FONT_UI};font-weight:600;font-size:${TX.micro}px;line-height:16px;}
.zd-days{display:flex;gap:${S.sm}px;overflow-x:auto;margin:0 -${S.lg}px ${S.sm}px;padding:${S.xs}px ${S.lg}px;scrollbar-width:none;}
.zd-days::-webkit-scrollbar{display:none;}
.zd-dy{appearance:none;position:relative;flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:56px;height:64px;padding:0;
  border-radius:${PACK_R.tile}px;border:1px solid ${T.border};background:${T.tileBg};color:${T.inkWarm};cursor:pointer;
  font-family:${FONT_UI};font-weight:500;font-size:${TX.micro}px;letter-spacing:.14em;text-transform:uppercase;}
.zd-dy b{font-weight:600;font-size:${TX.h2}px;letter-spacing:0;color:${T.inkStrong};line-height:1;}
.zd-dy.on{${pickTintCSS(LAPIS.edge, PICK_INK.lapis)}}
html.papyrus3d .zd-dy{width:auto;min-width:56px;padding:0 ${S.xs}px;letter-spacing:0;}
.zd-dy svg{position:absolute;top:${S.xs}px;right:${S.xs}px;color:#3D7A4E;}
.zd-dy--cal input{position:absolute;inset:0;opacity:0;cursor:pointer;}
.zd-rut{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${S.sm}px;}
.zd-rut .zd-tile{height:88px;padding:${S.sm}px ${S.xs}px;}
.zd-rut .zd-tile em{font-size:${TX.h1}px;}
.zd-rut .zd-tile b{font-size:${TX.label}px;font-weight:600;}
.zd-tile .ok,.zd-pill .ok{position:absolute;top:-${S.xs}px;right:-${S.xs}px;min-width:20px;height:20px;padding:0 ${S.xs}px;box-sizing:border-box;border-radius:${PACK_R.pill}px;
  background:${LAPIS.grad};color:${LAPIS.ink};font-family:${FONT_UI};font-weight:600;font-size:${TX.micro}px;line-height:20px;text-align:center;box-shadow:0 0 0 2px ${T.card};display:inline-grid;place-items:center;}
.zd-pills{display:flex;flex-wrap:wrap;align-items:center;gap:${S.sm}px;margin-top:${S.lg}px;}
.zd-pill{appearance:none;position:relative;display:inline-flex;align-items:center;gap:${S.xs}px;height:36px;padding:0 ${S.md}px 0 ${S.sm}px;border-radius:${PACK_R.pill}px;
  border:1px solid ${T.border};background:${T.tileBg};color:${T.inkStrong};cursor:pointer;font:inherit;font-weight:500;font-size:${TX.label}px;
  -webkit-tap-highlight-color:transparent;transition:transform .15s;}
.zd-pill:active:not(:disabled){transform:scale(.94);}
.zd-pill em{font-style:normal;font-size:${TX.lead}px;line-height:1;font-family:${EMOJI_FONT};}
.zd-pill.on{${pickTintCSS(LAPIS.edge, PICK_INK.lapis)}font-weight:600;}
.zd-pill.got{opacity:.5;cursor:default;}
.zd-sep{flex:none;width:2px;height:24px;border-radius:${PACK_R.pill}px;background:${T.cardEdge};}
.zd-wfield{appearance:none;display:flex;align-items:center;gap:${S.sm}px;width:100%;min-height:48px;margin-top:${S.lg}px;padding:${S.sm}px ${S.md}px;text-align:left;cursor:text;
  border-radius:${PACK_R.field}px;border:1px solid ${T.border};background:${T.card};font:inherit;font-size:${TX.body}px;color:${T.inkStrong};}
.zd-wfield span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.zd-wfield span.ph{color:${T.inkWarm};}
.zd-wfield img{width:32px;height:32px;border-radius:${PACK_R.field}px;object-fit:cover;}
/* PÍSACÍ PANEL — v TOM ISTOM šuplíku, rovnako vysoký ako vyplnený panel (Matej 31. 10.: „to písanie daj do výšky
   toho panela ako je vyplnené, nech to má nejakú súrodosť“). Klávesnicu rieši šuplík sám (kbLiftCSS). */
.zd-wr{position:absolute;inset:0;z-index:4;display:flex;background:${T.cardGrad};padding:${S.sm}px ${S.lg}px ${S.md}px;box-sizing:border-box;}
.zd-wr-in{width:100%;display:flex;flex-direction:column;gap:${S.md}px;min-height:0;}
.zd-wr-head{display:flex;align-items:center;gap:${S.md}px;}
.zd-wr-back{${backCircleCSS('pale')}}
.zd-wr-head .zd-dog{width:44px;height:44px;opacity:1;border-color:${T.cardEdge};cursor:default;}
.zd-wr-t{margin:0;font-family:${FONT_TITLE};font-weight:700;font-size:${TX.lead}px;letter-spacing:.14em;text-transform:uppercase;color:${T.inkStrong};} /* písmo: nadpis */
.zd-wr-s{margin:0;font-size:${TX.label}px;color:${T.inkWarm};}
/* Pole má pevnú výšku (~5 riadkov), nie flex:1 — Matej 22. 11. 2026: pole na celý šuplík ťahalo iOS pri klávesnici
   nahor a hlavička aj písaný text ušli pod hodiny („nevidím ani čo píšem“). Krátke pole + Hotovo hneď pod ním sa vojdú nad klávesnicu. */
.zd-wr textarea{flex:none;height:144px;resize:none;padding:${S.md}px ${S.lg}px;font-size:${TX.lead}px;line-height:1.5;}
.zd-wr-ph{display:flex;align-items:center;gap:${S.md}px;}
.zd-wr-slot{appearance:none;flex:none;display:grid;place-items:center;width:64px;height:64px;padding:0;border-radius:${PACK_R.tile}px;cursor:pointer;
  border:1.5px dashed ${T.cardEdge};background:${T.card};overflow:hidden;}
.zd-wr-ph{flex-wrap:wrap;}
.zd-wr-pic{position:relative;flex:none;width:64px;height:64px;border-radius:${PACK_R.tile}px;overflow:hidden;border:1px solid ${T.cardEdge};}
.zd-wr-pic img{width:100%;height:100%;object-fit:cover;display:block;}
.zd-wr-pic.busy img{opacity:.45;}
.zd-wr-pic.off{border-color:#B25640;}
.zd-wr-x{appearance:none;position:absolute;top:${S.xs}px;right:${S.xs}px;width:24px;height:24px;padding:0;border-radius:${PACK_R.pill}px;border:0;cursor:pointer;
  display:grid;place-items:center;background:${T.card};color:${T.inkStrong};box-shadow:0 0 0 1px ${T.cardEdge};}
.zd-wr-n{font-size:${TX.label}px;color:${T.inkWarm};}
.zd-wfield{position:relative;}
.zd-wcount{position:absolute;top:${S.xs}px;right:${S.xs}px;min-width:18px;height:18px;padding:0 ${S.xs}px;box-sizing:border-box;border-radius:${PACK_R.pill}px;
  background:${LAPIS.grad};color:${LAPIS.ink};font:600 ${TX.micro}px/18px ${FONT_UI};text-align:center;}
.zd-wr-ph p{margin:0;font-size:${TX.label}px;color:${T.inkWarm};}
.zd-subs{display:flex;flex-wrap:wrap;align-items:center;gap:${S.sm}px;margin:${S.sm}px 0 0;}
.zd-subs > b{font-family:${FONT_UI};font-weight:600;font-size:${TX.micro}px;letter-spacing:.14em;text-transform:uppercase;color:${T.inkWarm};}
.zd-chip{appearance:none;height:32px;padding:0 ${S.md}px;border-radius:${PACK_R.pill}px;border:1px solid ${T.border};background:${T.tileBg};cursor:pointer;
  font:inherit;font-weight:500;font-size:${TX.label}px;color:${T.inkStrong};}
.zd-chip.on{${pickTintCSS(LAPIS.edge, PICK_INK.lapis)}}
.zd-ask{display:flex;align-items:center;gap:${S.sm}px;margin:${S.sm}px 0 0;}
.zd-ask input{flex:1;min-width:0;padding:${S.sm}px ${S.md}px;}
.zd-ask b{font-family:${FONT_UI};font-weight:600;font-size:${TX.micro}px;letter-spacing:.14em;text-transform:uppercase;color:${T.inkWarm};}
.zd-foot{flex:none;padding:${S.md}px ${S.lg}px calc(env(safe-area-inset-bottom,0px) + ${S.md}px);border-top:1px solid ${T.hairline};}
.zd-save{display:flex;align-items:center;justify-content:center;width:100%;height:52px;padding:0 ${S.lg}px;border-radius:${PACK_R.field}px;cursor:pointer;
  border:1px solid ${LAPIS.edge};background:${LAPIS.grad};color:${LAPIS.ink};box-shadow:${LAPIS_BTN_SHADOW};
  font-family:${FONT_TITLE};font-weight:700;font-size:${TX.lead}px;letter-spacing:.14em;text-transform:uppercase;} /* písmo: cta */
.zd-save:hover:not(:disabled){background:${LAPIS.gradHover};}
.zd-save:disabled{opacity:.4;cursor:default;}
.zd-empty{padding:${S.xl}px 0;text-align:center;font-size:${TX.label}px;color:${T.inkWarm};}

/* ŠAT PAPYRUS 3D (hárok I6, I7): dlaždica = papierové tlačidlo 3D, skupiny jemne zafarbené, vybraná dlaždica je lapis. */
html.papyrus3d .zd-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${S.md}px ${S.sm}px;margin-top:${S.sm}px;padding-bottom:${S.sm}px;}
html.papyrus3d .zd-grid .zd-tile{--zt:transparent;height:76px;padding:${S.xs}px;gap:${S.xs}px;border:2.5px solid var(--p3d-ink);border-radius:${PACK_R.card}px;
  background:linear-gradient(180deg,color-mix(in srgb,var(--zt) 12%,white),color-mix(in srgb,var(--zt) 30%,var(--p3d-paper)));color:var(--p3d-ink);
  box-shadow:inset 0 2px 0 color-mix(in srgb,white 55%,transparent),inset 0 -4px 0 color-mix(in srgb,black 15%,transparent),var(--p3d-lift);}
html.papyrus3d .zd-grid .zd-g1{--zt:var(--p3d-gold);}
html.papyrus3d .zd-grid .zd-g2{--zt:#3D7A4E;}
html.papyrus3d .zd-grid .zd-g3{--zt:#B25640;}
html.papyrus3d .zd-grid .zd-tile em{display:grid;place-items:center;}
html.papyrus3d .zd-grid .zd-tile b{font:500 ${TX.label}px/1.1 ${FONT_UI};color:inherit;}
/* Nízke okno (iPhone SE 375×667): ešte nižšie dlaždice a menšia samolepka, aby sa panel vošiel bez scrollu. */
@media (max-height:700px){
  html.papyrus3d .zd-grid{gap:${S.sm}px;}
  html.papyrus3d .zd-grid .zd-tile{height:66px;gap:2px;}
  html.papyrus3d .zd-grid .zd-tile em img{width:26px;height:26px;}
  .zd-pop .ppu-grab{margin:${S.md}px auto;}
  .zd-sec{display:none;}  /* štítok nad poľom — pole hovorí samo („Čo dnes zažil?“) */
  .zd-wfield{margin-top:${S.md}px !important;}
  html.papyrus3d .zd-save{height:52px;}
}
html.papyrus3d .zd-grid .zd-tile:active:not(:disabled){transform:translateY(3px);box-shadow:inset 0 2px 0 color-mix(in srgb,white 55%,transparent);}
html.papyrus3d .zd-grid .zd-tile.on{background:linear-gradient(180deg,color-mix(in srgb,${LAPIS.edge} 72%,white),${LAPIS.deep});border-color:${LAPIS.ink};color:${LAPIS.ink};
  box-shadow:inset 0 2px 0 color-mix(in srgb,white 55%,transparent),0 4px 0 color-mix(in srgb,${LAPIS.deep} 60%,black);}
html.papyrus3d .zd-grid .zd-tile.got{opacity:.5;}
html.papyrus3d .zd-grid .zd-tile .ok{top:-${S.sm}px;right:-${S.xs}px;}
html.papyrus3d .zd-save{height:56px;border:2.5px solid ${LAPIS.ink};border-radius:${PACK_R.card}px;font-family:'LT Museum',serif;font-weight:400;font-size:${TX.h2}px;letter-spacing:0;text-transform:none;
  background:linear-gradient(180deg,color-mix(in srgb,${LAPIS.edge} 72%,white),${LAPIS.deep});color:${LAPIS.ink};
  box-shadow:inset 0 2px 0 color-mix(in srgb,white 55%,transparent),inset 0 -4px 0 color-mix(in srgb,black 15%,transparent),0 6px 0 color-mix(in srgb,${LAPIS.deep} 60%,black),0 11px 14px var(--p3d-sh);} /* písmo: cta */
html.papyrus3d .zd-save:active:not(:disabled){transform:translateY(5px);}
html.papyrus3d .zd-foot{border-top:0;padding-bottom:calc(env(safe-area-inset-bottom,0px) + ${S.lg}px);}
html.papyrus3d .zd-day{font-family:'LT Museum',serif;font-weight:400;font-size:${TX.h1}px;letter-spacing:0;color:var(--p3d-ink);} /* písmo: nadpis */
html.papyrus3d .zd-wfield{border:2.5px solid var(--p3d-ink);border-radius:${PACK_R.card}px;background:var(--p3d-paper-hi);box-shadow:var(--p3d-inset);}
html.papyrus3d .zd-dog.on{border:3px solid var(--p3d-gold);box-shadow:0 0 0 2px var(--p3d-ink);}

/* RITUÁL — emoji vyletia z dlaždíc do stredu → pečať s dňom → pásy odznakov → šuplík zbehne */
.zd-rit{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${S.xl}px;padding:${S.lg}px;
  background:${T.cardGrad};opacity:0;pointer-events:none;transition:opacity .25s;}
.zd-rit.on{opacity:1;pointer-events:auto;}
.zd-seal{position:relative;width:132px;height:132px;border-radius:${PACK_R.pill}px;display:flex;flex-direction:column;align-items:center;justify-content:center;
  background:${BRAND_GOLD_BTN.grad};color:${BRAND_GOLD_BTN.ink};transform:scale(0);border:3px solid ${T.card};}
.zd-seal b{font-family:${FONT_TITLE};font-weight:700;font-size:${TX.h1}px;line-height:1;transform:scale(1.6);} /* písmo: nadpis */
.zd-seal small{margin-top:${S.xs}px;font-family:${FONT_TITLE};font-weight:700;font-size:${TX.micro}px;letter-spacing:.14em;} /* písmo: nadpis */
.zd-seal.in{animation:zd-seal .7s cubic-bezier(.3,1.5,.5,1) forwards;}
.zd-rays{position:absolute;inset:-34px;z-index:-1;border-radius:${PACK_R.pill}px;opacity:0;
  background:repeating-conic-gradient(rgba(201,154,63,.30) 0 6deg,transparent 6deg 18deg);animation:zd-spin 6s linear infinite;}
.zd-seal.in .zd-rays{opacity:1;transition:opacity .6s .3s;}
.zd-prog{width:min(100%,300px);display:flex;flex-direction:column;gap:${S.sm}px;min-height:${S.xl}px;}
.zd-pg{display:flex;align-items:center;gap:${S.sm}px;opacity:0;transform:translateY(8px);transition:opacity .35s,transform .35s;}
.zd-pg.in{opacity:1;transform:none;}
.zd-pg em{font-style:normal;width:${S.xl}px;text-align:center;font-size:${TX.h2}px;font-family:${EMOJI_FONT};}
.zd-pg .nm{flex:0 0 96px;font-weight:600;font-size:${TX.micro}px;letter-spacing:.14em;text-transform:uppercase;}
.zd-pg .bar{flex:1;height:8px;}
.zd-pg .bar .pk-progress__fill{display:block;transition:width .9s cubic-bezier(.3,.8,.3,1);}
.zd-pg .v{flex:0 0 52px;text-align:right;font-weight:600;font-size:${TX.label}px;}
.zd-pg.new .v{color:#3D7A4E;}
.zd-fly{position:absolute;z-index:6;pointer-events:none;font-size:${TX.h1}px;font-family:${EMOJI_FONT};}
/* ZÍSKANÁ MEDAILA (appka) — pop + lesk + stuha ~1,7 s; vyšší stupeň = preklopenie + iskry (nákres odznaky-audit 14. 11.) */
.zd-wons{display:flex;gap:${S.md}px;justify-content:center;}
.zd-won{position:relative;display:none;flex-direction:column;align-items:center;gap:${S.xs}px;width:120px;}
.zd-won-rays{position:absolute;left:50%;top:48px;width:160px;height:160px;margin:-80px 0 0 -80px;border-radius:${PACK_R.pill}px;opacity:0;
  background:repeating-conic-gradient(rgba(201,154,63,.38) 0 6deg,transparent 6deg 18deg);
  -webkit-mask:radial-gradient(circle,#000 30%,transparent 70%);mask:radial-gradient(circle,#000 30%,transparent 70%);}
.zd-won-m{position:relative;z-index:1;width:96px;height:96px;}
.zd-won-m img{width:96px;height:96px;object-fit:contain;display:block;}
.zd-won-shine{position:absolute;inset:0;border-radius:${PACK_R.pill}px;overflow:hidden;pointer-events:none;}
.zd-won-shine::after{content:"";position:absolute;top:-20%;bottom:-20%;width:40%;left:-60%;transform:skewX(-20deg);background:linear-gradient(90deg,transparent,rgba(255,250,230,.85),transparent);}
.zd-won-nm{font-family:${FONT_TITLE};font-weight:700;font-size:${TX.label}px;letter-spacing:.14em;text-transform:uppercase;text-align:center;} /* písmo: meno */
.zd-won-rb{opacity:0;padding:${S.xs}px ${S.sm}px;border-radius:${PACK_R.field}px;background:${BRAND_GOLD_BTN.grad};color:${BRAND_GOLD_BTN.ink};
  font-family:${FONT_UI};font-weight:600;font-size:${TX.micro}px;letter-spacing:.14em;}
.zd-won-rb span{display:inline-block;}
.zd-won-sp{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:${PACK_R.pill}px;background:#C99A3F;opacity:0;}
.zd-won.go{display:flex;}
.zd-won.go .zd-won-rays{animation:zd-w-rays .5s .55s ease-out forwards,zd-spin 8s .55s linear infinite;}
.zd-won.go .zd-won-m{animation:zd-w-pop .75s cubic-bezier(.3,1.6,.5,1) both;}
.zd-won.go .zd-won-m img{animation:zd-w-ink .5s .15s ease-out both;}
.zd-won.go .zd-won-shine::after{animation:zd-w-sweep .7s 1s ease-in-out both;}
.zd-won.go .zd-won-rb{animation:zd-w-drop .4s 1.25s cubic-bezier(.3,1.6,.5,1) both;}
.zd-won.up.go .zd-won-m{animation:zd-w-thump .5s ease-out both;}
.zd-won.up.go .zd-won-m img{animation:none;}
.zd-won.up.go .zd-won-rb{animation:zd-w-drop .4s .2s ease-out both;}
.zd-won.up.go .zd-won-rb span{animation:zd-w-flip .5s .45s ease-in-out both;}
.zd-won.up.go .zd-won-sp{animation:zd-w-burst .7s .25s ease-out both;}
@keyframes zd-w-pop{0%{transform:scale(.4) translateY(30px)}60%{transform:scale(1.12) translateY(-6px)}100%{transform:none}}
@keyframes zd-w-ink{from{filter:brightness(0) sepia(1) brightness(.35);opacity:.3}to{filter:none;opacity:1}}
@keyframes zd-w-rays{to{opacity:1}}
@keyframes zd-w-sweep{from{left:-60%}to{left:120%}}
@keyframes zd-w-drop{from{opacity:0;transform:translateY(-14px) scale(.6)}to{opacity:1;transform:none}}
@keyframes zd-w-thump{0%,100%{transform:none}40%{transform:scale(1.08)}}
@keyframes zd-w-flip{0%{transform:rotateX(0)}50%{transform:rotateX(90deg)}100%{transform:rotateX(0)}}
@keyframes zd-w-burst{0%{opacity:1;transform:translate(0,0) scale(1)}100%{opacity:0;transform:translate(var(--x),var(--y)) scale(.4)}}
@keyframes zd-seal{to{transform:scale(1);}}
@keyframes zd-spin{to{transform:rotate(360deg);}}
@media (min-width:768px){
  .ppu-sheet.zd-pop{width:640px;}
  .zd-pill{height:40px;}
}
@media (prefers-reduced-motion:reduce){
  .zd-seal.in,.zd-rays{animation:none;}
  .zd-seal{transform:scale(1);}
  .zd-pg,.zd-pg .bar .pk-progress__fill{display:block;transition:none;}
  .zd-won.go *,.zd-won.go{animation:none !important;}
  .zd-won-rb,.zd-won-rays{opacity:1;}
  .zd-won-sp{display:none;}
}
`;

/** Šírka v percentách — ten istý pomocník ako `pctW` v `DevotionToday` (recept `.pk-progress`). */
const pctW = (pct: number) => {
  const w = `${Math.min(100, Math.max(0, pct))}%`;
  return { width: w };
};
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
// Haptika ide cez spoločné jadro momentov — na iPhone cez @capacitor/haptics, inde navigator.vibrate.
const buzz = () => uder('tuk');
const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

interface PhotoState { key: number; preview: string; url: string | null; busy: boolean; blob: Blob; forDog: string }
/** FOTKY V ZÁPISE PODĽA HODNOSTI (Matej 22. 11. 2026: „pôjde len veriacim, poslom 3, staviteľom 5, vezírom 10“ → „ok“).
 *  Vypínač RANK_LIMITS_ON (packFlags): do FLIPu len testovacia appka, inde 1 fotka ako doteraz. Vezír (id farao) je len Matej — 20 = prakticky bez stropu. */
const PHOTOS_BY_SEAL: Record<SealTier, number> = { veriaci: 1, akolyta: 3, knaz: 5, vezir: 10, zakladatel: 10, farao: 20 };
interface Row { fam: string; emoji: string; before: number; after: number; lo: number; nx: number; hit: boolean;
  /** Získaný odznak: obrázok medaily, nový stupeň a či ide o vyšší stupeň (už mal nižší). */
  img: string; up: boolean }

/** Deň `YYYY-MM-DD` posunutý o `n` dní (miestny čas — ten istý ako `todayKey`). */
function shiftDay(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d + n);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}
const dateOf = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
/** Spätne najviac 30 dní — ten istý strop drží server (`grant-devotion`). */
const BACK_DAYS = 30;

/** `pickDay` = otvorené z KRONIKY (NAPÍSAŤ): hore pás dní, predvybraté VČERA, zápis ide na ten deň.
 *  Z labky (panel +) je to vždy dnešok bez pásu (Matej 31. 10.: „len dnešok“). */
/** `den` = otvorené z DENNÍKA ťukom na konkrétny deň v kalendári (Matej 15. 11.: ťukol na prázdny 14. a nedalo sa
 *  ho zapísať). Deň je predvybratý a pás dní je hore, aby sa dal prepnúť. Mimo 30 dní dozadu sa neotvára. */
export function ZapisDna({ onClose, pickDay: pickDayProp = false, den }: { onClose: () => void; pickDay?: boolean; den?: string }) {
  const pickDay = pickDayProp || !!den;
  const navigate = useNavigate();
  const t = useT();
  const { lang } = useLang();
  const tx = (key: string, fallback: string) => { const v = t(key); return v === key ? fallback : v; };
  const [today, setToday] = useState<Today | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [pick, setPick] = useState<string[]>([]);
  const [sel, setSel] = useState<Record<string, number>>({});
  const [sub, setSub] = useState<Record<string, string | null>>({});
  const [text, setText] = useState('');
  const [kg, setKg] = useState('');
  const [miles, setMiles] = useState('');
  const [writing, setWriting] = useState(false);
  const todayK = useMemo(() => todayKey(), []);
  const [day, setDay] = useState(() => (den && den <= todayK && den >= shiftDay(todayK, -BACK_DAYS) ? den : pickDay ? shiftDay(todayK, -1) : todayK));
  const isToday = day === todayK;
  /** Čo je na vybraný MINULÝ deň už zapísané (`devotion_today` vie len dnešok) — z vlastných riadkov `devotion_events`. */
  const [pastDone, setPastDone] = useState<Record<string, Record<string, number>> | null>(null);
  /** Dni s nejakým zápisom (✓ v páse). */
  const [doneDays, setDoneDays] = useState<Set<string>>(new Set());
  const [photos, setPhotos] = useState<PhotoState[]>([]);
  const seal = useMySeal('veriaci');
  const maxPhotos = RANK_LIMITS_ON ? PHOTOS_BY_SEAL[seal] : 1;
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [plans, setPlans] = useState<Array<{ slug: string; name: string; href: string }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [ritual, setRitual] = useState<{ day: number } | null>(null);
  const [card, setCard] = useState<{ dogs: KartaDnaDog[]; photos: string[]; text: string; acts: KartaDnaAct[] } | null>(null);
  const [cardOn, setCardOn] = useState(false);
  const cardDone = useRef<(() => void) | null>(null);
  const cardOnRef = useRef(false);
  cardOnRef.current = cardOn;
  const rowsRef = useRef<Row[]>([]);
  const sheetRef = useRef<HTMLDivElement>(null);
  const photoSeq = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  busyRef.current = busy;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useFlowKeyboardFix();
  useKeyboardLift();
  const popClose = useCallback(() => {
    if (cardOnRef.current) { if (cardDone.current) cardDone.current(); else closeRef.current(); return; }
    if (!busyRef.current) closeRef.current();
  }, []);
  useBackClose(popClose);

  const load = useCallback(async () => {
    setLoadErr(false);
    let data: unknown = null, error: unknown = null;
    try { ({ data, error } = await supabase.rpc('devotion_today' as never)); } catch (e) { error = e; }
    // Chyba NIE JE „nemáš psov“ — dovtedy tu sieťový pád ukázal prázdnu svorku bez cesty späť.
    if (error) { setLoadErr(true); return; }
    if (!data) { setToday({ day: '', dogs: [] }); return; }
    const d = data as unknown as Today;
    setToday(d);
    setPick((p) => (p.length ? p.filter((id) => d.dogs.some((g) => g.id === id)) : d.dogs.map((g) => g.id)));
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    let alive = true;
    loadMyActivity().then((a) => { if (alive && a) setCounts(badgeCounts(a, 0, 0, 'SK')); }).catch(() => { /* bez čísiel — dlaždice ostanú bez x/y */ });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!pickDay) return;
    let alive = true;
    loadZapisDays().then((d) => { if (alive) setDoneDays(new Set(d.map((x) => x.day))); }).catch(() => {});
    return () => { alive = false; };
  }, [pickDay]);
  useEffect(() => {
    if (isToday) { setPastDone(null); return; }
    let alive = true;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const uid = s.session?.user?.id;
      if (!uid) return;
      const db = supabase as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
      const { data } = await db.from('devotion_events').select('dog_id, kind').eq('user_id', uid).eq('meta->>day', day);
      const out: Record<string, Record<string, number>> = {};
      for (const r of (data ?? []) as Array<{ dog_id: string | null; kind: string }>) {
        if (!r.dog_id) continue;
        const m = (out[r.dog_id] ??= {});
        m[r.kind] = (m[r.kind] ?? 0) + 1;
      }
      if (alive) setPastDone(out);
    })().catch(() => { if (alive) setPastDone({}); });
    return () => { alive = false; };
  }, [day, isToday]);

  const dogs = useMemo(() => (today?.dogs ?? []).map((g) => (isToday ? g : { ...g, done: pastDone?.[g.id] ?? {} })), [today, isToday, pastDone]);
  const picked = dogs.filter((g) => pick.includes(g.id));
  const primary = picked[0] ?? null;

  /** Koľko ťukov ešte smie pribudnúť = miesto u psa, ktorý ho má NAJVIAC. */
  const room = (tile: ZTile) => (picked.length ? Math.max(...picked.map((g) => (tile.multi ?? 1) - (g.done[tile.id] ?? 0))) : 0);
  /** Vybraný počet, zrezaný o miesto (pri zmene psov sa výber nezahadzuje, len skracuje). */
  const eff = (tile: ZTile) => (tile.special ? 0 : Math.min(sel[tile.id] ?? 0, Math.max(0, room(tile))));
  const kgNum = parseFloat(kg.replace(',', '.'));
  const kgOk = !Number.isNaN(kgNum) && kgNum > 0 && kgNum < 200;

  /** Dnešné plány výletov (tripliste s dnešným dátumom) — názvy z datasetu trás, ťahá sa až na ťuk. */
  const loadPlans = async () => {
    const mine = Object.entries(readTriplist()).filter(([, tr]) => tr.date === day);
    if (!mine.length) { setPlans([]); return; }
    try {
      const mod = await import('@/data/heroTrails.generated');
      const byId = new Map(mod.HERO_TRAILS.map((x) => [x.id, x]));
      setPlans(mine.map(([slug]) => {
        const tr = byId.get(slug);
        return { slug, name: tr?.name || slug, href: tr ? `/pack/map/${tr.country ? tr.country.toLowerCase() : 'svk'}/${slug}` : '/pack/add' };
      }));
    } catch { setPlans([]); }
  };

  /** Dlaždica, ktorú človek práve ťukol a pýta si text (míľnik, váha) → pole dostane kurzor hneď (Matej 22. 12. 2026: „kliknem míľnik a mám písať“).
   *  Uložený míľnik pri otvorení dňa klávesnicu nevysunie. */
  const askRef = useRef<string | null>(null);
  const hit = (tile: ZTile) => {
    askRef.current = tile.id;
    if (tile.special === 'trip') {
      setSel((p) => ({ ...p, trip: p.trip ? 0 : 1 }));
      if (!plans) void loadPlans();
      return;
    }
    if (tile.special) { setSel((p) => ({ ...p, [tile.id]: p[tile.id] ? 0 : 1 })); buzz(); return; }
    const max = room(tile);
    if (max <= 0) return;
    const n = eff(tile);
    const cap = tile.multi ? Math.min(tile.multi, max) : 1;
    setSel((p) => ({ ...p, [tile.id]: n >= cap ? 0 : n + 1 }));
    if (n >= cap) setSub((p) => ({ ...p, [tile.id]: null }));
    buzz();
  };

  // ── FOTKY — prílohy zápisu do priečinka psa (ako DiaryEntry); koľko, určuje hodnosť (PHOTOS_BY_SEAL) ──
  const patch = (key: number, o: Partial<PhotoState>) => setPhotos((ps) => ps.map((x) => (x.key === key ? { ...x, ...o } : x)));
  async function uploadFor(blob: Blob, preview: string, forDog: string): Promise<void> {
    const key = ++photoSeq.current;
    setPhotos((ps) => [...ps, { key, preview, url: null, busy: true, blob, forDog }]);
    try {
      const { secureUrl } = await uploadDogDiaryPhoto(blob, forDog, `${day}-${Date.now()}-${key}`);
      patch(key, { url: secureUrl, busy: false });
    } catch {
      patch(key, { busy: false });
      toast({ title: tx('pack.diary.photoFailed', 'The photo could not be uploaded. You can save the entry without it.'), variant: 'destructive' });
    }
  }
  async function pickPhotos(files: File[]): Promise<void> {
    if (!primary) return;
    for (const file of files.slice(0, Math.max(0, maxPhotos - photos.length))) {
      let c: { url: string; blob: Blob };
      try { c = await compressFile(file); } catch {
        toast({ title: tx('pack.diary.photoPrep', 'The photo could not be prepared. Try another one.'), variant: 'destructive' });
        continue;
      }
      void uploadFor(c.blob, c.url, primary.id);
    }
  }
  const dropPhoto = (key: number) => setPhotos((ps) => {
    const x = ps.find((q) => q.key === key);
    if (x?.preview.startsWith('blob:')) URL.revokeObjectURL(x.preview);
    return ps.filter((q) => q.key !== key);
  });
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => { for (const x of photosRef.current) if (x.preview.startsWith('blob:')) URL.revokeObjectURL(x.preview); }, []);
  const photo = photos[0] ?? null;
  const photoBusy = photos.some((x) => x.busy);

  // ── ČO SA ZAPISUJE ──────────────────────────────────────────────────────────
  const chosen = ZTILES.filter((x) => !x.special && eff(x) > 0);
  const hasMile = (sel.milestone ?? 0) > 0;
  const hasWeight = (sel.weight ?? 0) > 0 && kgOk;
  const hasText = text.trim().length > 0 || photos.length > 0;
  const any = chosen.length > 0 || hasMile || hasWeight || hasText;
  const ready = any && picked.length > 0 && !busy && !photoBusy;

  // ── ZAPÍSAŤ DEŇ ─────────────────────────────────────────────────────────────
  const save = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      const ids = picked.map((g) => g.id);
      const items = chosen.map((x) => ({ kind: x.id, n: eff(x), ...(sub[x.id] ? { sub: sub[x.id] as string } : {}) }));
      if (items.length) await grantDevotion({ kind: 'claim', dog_ids: ids, items, ...(isToday ? {} : { day }) });
      // 📖 text, míľnik a váha → `dog_events` (Kronika a kalendár). Zlyhanie nezhodí zápis dlaždíc — vlastná hláška.
      const events = [];
      const urls: string[] = [];
      let photoLost = false;
      for (const x of photos) {
        let url = x.url;
        // Pes sa medzitým zmenil → fotka do priečinka toho správneho. Nahrávanie predtým ZLYHALO
        // (`url` null) → ešte jeden pokus z odloženého blobu, nech zápis neodíde ticho bez fotky.
        const dogId = primary?.id ?? x.forDog;
        if (!url || dogId !== x.forDog) {
          try { url = (await uploadDogDiaryPhoto(x.blob, dogId, `${day}-${Date.now()}-${x.key}`)).secureUrl; } catch { url = null; }
        }
        if (url) urls.push(url); else photoLost = true;
      }
      const noteOn = !!(text.trim() || urls.length);
      if (noteOn) for (const id of ids) events.push(diaryEvent(id, chipOf('note'), day, { text: text.trim(), photos: urls }));
      if (hasMile) for (const id of ids) events.push(diaryEvent(id, chipOf('milestone'), day, { text: miles.trim() }));
      if (hasWeight && primary) events.push(diaryEvent(primary.id, chipOf('weight'), day, { text: '', number: kgNum }));
      // Jediné, čo sa malo zapísať, bola fotka a tá neprešla → žiadna pečať nad prázdnym zápisom.
      if (!items.length && !events.length) {
        toast({ title: tx('pack.zd.photoLost', 'The photo could not be uploaded, so nothing was saved. Try again.'), variant: 'destructive' });
        setBusy(false);
        return;
      }
      if (photoLost) toast({ title: tx('pack.diary.photoFailed', 'The photo could not be uploaded. You can save the entry without it.'), variant: 'destructive' });
      if (events.length) {
        try { await appendDogEvents(events); } catch {
          toast({ title: tx('pack.zd.diaryFail', 'Saved, but the note did not reach the chronicle.'), variant: 'destructive' });
        }
      }
      buzz();
      // Odznaky: čo sa pohlo (ťuky). Kronika odznak nemá — je to miesto, kam zápis odletí (Matej 15. 11.).
      const added: Record<string, number> = {};
      for (const x of chosen) { const f = KIND_FAMILY[x.id]; if (f) added[f] = (added[f] ?? 0) + eff(x); }
      rowsRef.current = Object.entries(added).flatMap(([fam, c]): Row[] => {
        const f = BADGE_FAMILIES.find((x) => x.id === fam);
        if (!f || !counts) return [];
        const before = counts[fam] ?? 0, after = before + c;
        const lo = [0, ...f.prahy].filter((p) => p <= before).pop() ?? 0;
        const nx = f.prahy.find((p) => p > before) ?? f.prahy[f.prahy.length - 1];
        const emoji = ZTILES.find((x) => KIND_FAMILY[x.id] === fam)?.emoji ?? '';
        const idx = (c: number) => f.prahy.reduce((a, p, j) => (c >= p ? j : a), -1);
        const i0 = idx(before), i1 = idx(after);
        const img = badgeImg(f.symbol, badgeTier(Math.max(0, i1), f.prahy.length));
        return [{ fam, emoji, before, after, lo, nx, hit: f.prahy.some((p) => before < p && after >= p), img, up: i0 >= 0 }];
      }).sort((a, b) => Number(b.hit) - Number(a.hit)).slice(0, 5);
      // Karta dňa sa skladá už počas pečate (načíta meno, Služobníka, čísla psov), ukáže sa po nej.
      if (KARTA_DNA_ON) setCard({
        dogs: picked.map((g) => ({ id: g.id, name: g.name, photo: g.photo })),
        photos: photos.map((x) => x.preview),
        text: text.trim(),
        acts: [
          ...chosen.map((x) => ({ id: x.id, name: tx(`pack.zd.t.${x.id}`, x.name), n: eff(x) })),
          ...(hasMile ? [{ id: 'milestone', name: tx('pack.zd.t.milestone', 'Milestone'), n: 1 }] : []),
          ...(hasWeight ? [{ id: 'weight', name: tx('pack.zd.t.weight', 'Weight'), n: 1 }] : []),
        ],
      });
      await ritualRun(rowsRef.current);
      window.dispatchEvent(new CustomEvent('dogypt:zapis', { detail: { day } }));
      if (KARTA_DNA_ON) { setCardOn(true); return; }
      closeRef.current();
    } catch {
      toast({ title: tx('pack.dog.toastCouldntLog', 'Could not save'), variant: 'destructive' });
      setBusy(false);
    }
  };

  async function ritualRun(rows: Row[]) {
    const sheet = sheetRef.current;
    setRitual({ day: dateOf(day).getDate() });
    if (!sheet) return;
    const fast = reduced();
    await wait(60);
    const sr = sheet.getBoundingClientRect();
    const cx = sr.width / 2, cy = sr.height / 2 - 40;
    // 1 · emoji vyletia z vybraných dlaždíc do stredu
    if (!fast) {
      const flies: HTMLElement[] = [];
      sheet.querySelectorAll<HTMLElement>('.zd-tile.on, .zd-pill.on').forEach((tile) => {
        const em = tile.querySelector('em');
        if (!em) return;
        const r = tile.getBoundingClientRect();
        const f = document.createElement('span');
        f.className = 'zd-fly';
        const art = em.querySelector('img');
        if (art) f.append(art.cloneNode()); else f.textContent = em.textContent;
        f.style.left = `${r.left - sr.left + r.width / 2 - 13}px`;
        f.style.top = `${r.top - sr.top + r.height / 2 - 16}px`;
        sheet.appendChild(f);
        flies.push(f);
      });
      await Promise.all(flies.map((f, i) => f.animate(
        [{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${cx - parseFloat(f.style.left) - 13}px,${cy - parseFloat(f.style.top)}px) scale(.4)`, opacity: 0.2 }],
        { duration: 650, delay: i * 60, easing: 'cubic-bezier(.5,0,.7,1)', fill: 'forwards' },
      ).finished.catch(() => undefined)));
      flies.forEach((f) => f.remove());
    }
    // 2 · pečať
    sheet.querySelector('.zd-seal')?.classList.add('in');
    moment('zapis', { odznak: rows.some((r) => r.hit) });
    await wait(fast ? 150 : 500);
    // 3 · pásy odznakov sa posunú
    const els = [...sheet.querySelectorAll<HTMLElement>('.zd-prog .zd-pg')];
    for (let i = 0; i < els.length && i < rows.length; i++) {
      const el = els[i], r = rows[i];
      el.classList.add('in');
      await wait(fast ? 0 : 140);
      const fill = el.querySelector<HTMLElement>('.bar .pk-progress__fill'), v = el.querySelector<HTMLElement>('.v');
      const span = Math.max(1, r.nx - r.lo);
      if (fill) fill.style.width = pctW(((r.after - r.lo) / span) * 100).width;
      if (v) v.textContent = r.hit ? tx('pack.zd.new', 'NEW!') : `${r.after}/${r.nx}`;
      if (r.hit) uder('uspech');
    }
    // 3b · získaná medaila (len appka): pop + lesk + stuha, pri vyššom stupni preklopenie + iskry
    const won = sheet.querySelector<HTMLElement>('.zd-won');
    if (APP_NEW && won && rows.some((r) => r.hit)) {
      won.classList.add('go');
      await wait(fast ? 900 : 2200);
    }
    await wait(fast ? 600 : 1600);
    // 4 · šuplík zbehne (zatvorí rodič); kalendár dostane signál `dogypt:zapis` → ✓ + pop
  }

  const fmt = useCallback((key: string, o: Intl.DateTimeFormatOptions) => {
    try { return new Intl.DateTimeFormat(intlLocale(lang), o).format(dateOf(key)); } catch { return key; }
  }, [lang]);
  const dateText = useMemo(() => fmt(day, { weekday: 'long', day: 'numeric', month: 'long' }), [fmt, day]);
  const dayTitle = isToday ? tx('pack.zd.today', 'Today')
    : day === shiftDay(todayK, -1) ? tx('pack.zd.yesterday', 'Yesterday')
    : fmt(day, { weekday: 'short', day: 'numeric' }).replace(/\./g, '').toUpperCase();
  /** Dlaždica mriežky. ✓ pri jednom ťuku, číslo pri väčšom počítadle. */
  const gTile = (tile: ZTile, group: string) => {
    const n = eff(tile);
    const selected = tile.special ? (sel[tile.id] ?? 0) > 0 : n > 0;
    const got = !tile.special && room(tile) <= 0;
    // Bodky pod venčením zrušené (Matej 22. 11. 2026: „pri venčení sú nejaké 3 bodky… daj to preč“) — počet nesie odznak v rohu.
    return (
      <button key={tile.id} type="button" className={`zd-tile zd-${group}${selected ? ' on' : ''}${got ? ' got' : ''}`}
        disabled={got || !picked.length} aria-pressed={selected} onClick={() => hit(tile)}>
        {selected && <span className="ok">{n > 1 ? n : <HandCheck size={12} />}</span>}
        <em><ZapisGlyph mark={tile.emoji} size={32} /></em>
        <b>{tx(`pack.zd.t.${tile.id}`, tile.name)}</b>
      </button>
    );
  };
  const subTiles = ZTILES.filter((x) => x.subs && eff(x) > 0);
  const nChosen = chosen.length + (hasMile ? 1 : 0) + (hasWeight ? 1 : 0) + (hasText ? 1 : 0);
  const dogLabel = picked.map((g) => g.name).filter(Boolean).join(' · ');

  return (
    <PackPopup label={tx('pack.zd.title', 'Log today')} onClose={popClose} className="zd-pop">
      <style>{PF_FIELD_CSS}{PHOTO_CSS}{PROGRESS_CSS}{CSS}{kbLiftCSS('zd-pop', ZD_MAX_H)}</style>
      <div className="zd-sheet" ref={sheetRef}>
        <div className="zd-body">
          <div className="zd-top">
            {dogs.length > 0 && (
              <div className="zd-dogs">
                {dogs.map((g) => (
                  <button key={g.id} type="button" className={`zd-dog${pick.includes(g.id) ? ' on' : ''}`} aria-pressed={pick.includes(g.id)} aria-label={g.name ?? ''}
                    onClick={() => setPick((p) => (p.includes(g.id) ? p.filter((x) => x !== g.id) : [...p, g.id]))}>
                    {g.photo ? <img src={sizedUrl(g.photo, 120)} alt="" /> : <i>{(g.name || '?').slice(0, 1)}</i>}
                  </button>
                ))}
              </div>
            )}
            {/* ŠÍPKY DŇA (Matej 15. 11.: „hore ako je dátum by sa dalo prepínať dozadu dopredu… bolo by to lepšie než ísť
                zdlhavo“). Ruší „len dnešok“ z labky (31. 10.): predvybraný je dnešok, šípka ide najviac 30 dní dozadu, nie do budúcnosti. */}
            <div className="zd-daynav">
              <button type="button" className="zd-dnav" aria-label={tx('pack.zd.prevDay', 'Previous day')}
                disabled={busy || day <= shiftDay(todayK, -BACK_DAYS)} onClick={() => setDay(shiftDay(day, -1))}><ThinArrow dir="left" size={20} /></button>
              <div>
                <h2 className="zd-day">{dayTitle}</h2>
                <p className="zd-date">{dateText}</p>
              </div>
              <button type="button" className="zd-dnav" aria-label={tx('pack.zd.nextDay', 'Next day')}
                disabled={busy || day >= todayK} onClick={() => setDay(shiftDay(day, 1))}><ThinArrow dir="right" size={20} /></button>
            </div>
          </div>

          {pickDay && (
            <div className="zd-days" role="radiogroup" aria-label={tx('pack.zd.pickDay', 'Which day')}>
              {Array.from({ length: 7 }, (_, i) => shiftDay(todayK, -i)).map((k, i) => (
                <button key={k} type="button" role="radio" aria-checked={k === day} className={`zd-dy${k === day ? ' on' : ''}`} onClick={() => setDay(k)}>
                  <span>{i === 0 ? tx('pack.zd.today', 'Today') : i === 1 ? tx('pack.zd.yesterday', 'Yesterday') : fmt(k, { weekday: 'short' }).replace(/\./g, '')}</span>
                  <b>{dateOf(k).getDate()}</b>
                  {doneDays.has(k) && <HandCheck size={10} />}
                </button>
              ))}
              <label className={`zd-dy zd-dy--cal${day < shiftDay(todayK, -6) ? ' on' : ''}`} aria-label={tx('pack.zd.olderDay', 'Older day')}>
                <span>{tx('pack.zd.older', 'Older')}</span>
                <b>{day < shiftDay(todayK, -6) ? dateOf(day).getDate() : '…'}</b>
                <input type="date" value={day} min={shiftDay(todayK, -BACK_DAYS)} max={todayK}
                  onChange={(e) => { const v = e.target.value; if (v && v <= todayK && v >= shiftDay(todayK, -BACK_DAYS)) setDay(v); }} />
              </label>
            </div>
          )}

          {loadErr ? (
            <div className="zd-empty">
              <div>{tx('pack.zd.loadFail', 'Could not load your pack. Check your connection.')}</div>
              <div style={{ marginTop: S.md }}>
                <button type="button" className="zd-chip on" onClick={() => void load()}>{tx('pack.zd.retry', 'Try again')}</button>
              </div>
            </div>
          ) : today === null ? <div className="zd-empty">…</div> : dogs.length === 0 ? (
            <div className="zd-empty">{tx('pack.zd.noDogs', 'The log is kept for living dogs in the pack.')}</div>
          ) : (<>
            <div className="zd-grid">
              {GRID.flatMap(([g, ids]) => ids.map((id) => ZTILES.find((x) => x.id === id)).filter((x): x is ZTile => !!x).map((x) => gTile(x, g)))}
            </div>

            {subTiles.map((x) => (
              <div className="zd-subs" key={x.id}>
                <b><ZapisGlyph mark={x.emoji} size={20} /> {tx(`pack.zd.t.${x.id}`, x.name)}</b>
                {x.subs!.map(([code, label]) => (
                  <button key={code} type="button" className={`zd-chip${sub[x.id] === code ? ' on' : ''}`}
                    onClick={() => setSub((p) => ({ ...p, [x.id]: p[x.id] === code ? null : code }))}>{tx(`pack.zd.s.${code}`, label)}</button>
                ))}
              </div>
            ))}
            {(sel.weight ?? 0) > 0 && (
              <div className="zd-ask">
                <b>{primary?.name ?? ''}</b>
                <input className="pf-field" autoFocus={askRef.current === 'weight'} inputMode="decimal" value={kg} placeholder={tx('pack.zd.kg', 'Weight in kg')} onChange={(e) => setKg(e.target.value)} />
              </div>
            )}
            {hasMile && (
              <div className="zd-ask">
                <input className="pf-field" autoFocus={askRef.current === 'milestone'} maxLength={200} value={miles} placeholder={tx('pack.zd.mile', 'What was the milestone?')} onChange={(e) => setMiles(e.target.value)} />
              </div>
            )}
            {(sel.trip ?? 0) > 0 && (
              <div className="zd-subs">
                {(plans ?? []).map((p) => (
                  <button key={p.slug} type="button" className="zd-chip" onClick={() => { onClose(); navigate(p.href); }}>{p.name}</button>
                ))}
                <button type="button" className="zd-chip on" onClick={() => { onClose(); navigate('/pack/add'); }}>{tx('pack.zd.newTrip', '+ New trip')}</button>
              </div>
            )}

            <div className="zd-sec">{tx('pack.zd.sentenceLbl', 'A sentence for the chronicle')}</div>
            <button type="button" className="zd-wfield" style={{ marginTop: 0 }} onClick={() => setWriting(true)}>
              <span className={text.trim() ? '' : 'ph'}>{text.trim() || (isToday ? tx('pack.zd.write', 'What did you live today?') : tx('pack.zd.writePast', 'What did you live that day?'))}</span>
              {photo ? <img src={photo.preview} alt="" /> : <CameraIc size={22} />}
              {photos.length > 1 && <span className="zd-wcount">{photos.length}</span>}
            </button>
          </>)}
        </div>
        <div className="zd-foot">
          <button type="button" className="zd-save" disabled={!ready} onClick={() => void save()}>
            {tx('pack.zd.save', 'Log the day')}{nChosen > 0 ? ` · ${nChosen}` : ''}
          </button>
        </div>

        <div className={`zd-rit${ritual ? ' on' : ''}`} aria-hidden={!ritual}>
          {ritual && (<>
            <div className="zd-seal"><span className="zd-rays" /><b>{ritual.day}</b><small>{isToday ? tx('pack.zd.sealToday', 'TODAY') : dayTitle} · {tx('pack.zd.sealDone', 'LOGGED')}</small></div>
            <div className="zd-prog">
              {rowsRef.current.map((r) => (
                <div key={r.fam} className={`zd-pg${r.hit ? ' new' : ''}`}>
                  <em><ZapisGlyph mark={r.emoji} size={24} /></em><span className="nm">{tx(`pack.badge.${r.fam}`, r.fam)}</span>
                  <span className="bar pk-progress"><span className="pk-progress__fill" style={pctW(Math.max(3, ((r.before - r.lo) / Math.max(1, r.nx - r.lo)) * 100))} /></span>
                  <span className="v">{r.before}/{r.nx}</span>
                </div>
              ))}
            </div>
            {APP_NEW && (
              <div className="zd-wons">
                {rowsRef.current.filter((r) => r.hit).slice(0, 2).map((r, k) => (
                  <div key={r.fam} className={`zd-won${r.up ? ' up' : ''}${k === 0 ? '' : ' d2'}`} data-testid="zd-won">
                    <span className="zd-won-rays" />
                    <span className="zd-won-m"><img src={r.img} alt="" /><span className="zd-won-shine" />
                      {Array.from({ length: 6 }, (_, q) => <i key={q} className="zd-won-sp" style={{ ['--x' as string]: `${Math.round(Math.cos(q * 1.05) * 56)}px`, ['--y' as string]: `${Math.round(Math.sin(q * 1.05) * 56)}px` }} />)}
                    </span>
                    <span className="zd-won-nm">{tx(`pack.badge.${r.fam}`, r.fam)}</span>
                    <span className="zd-won-rb"><span>{r.up ? tx('pack.zd.wonUp', 'HIGHER LEVEL!') : tx('pack.zd.won', 'BADGE EARNED!')}</span></span>
                  </div>
                ))}
              </div>
            )}
          </>)}
        </div>
        {card && (
          <Suspense fallback={null}>
            <KartaDna day={day} {...card} hidden={!cardOn} doneRef={cardDone} onDone={() => closeRef.current()} />
          </Suspense>
        )}
        {writing && (
          <div className="zd-wr" role="dialog" aria-label={tx('pack.zd.writerTitle', 'Chronicle')}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setWriting(false); } }}>
            <div className="zd-wr-in">
              <div className="zd-wr-head">
                <button type="button" className="zd-wr-back" aria-label={tx('pack.zd.done', 'Done')} onClick={() => setWriting(false)}><BackIcon /></button>
                {primary && (
                  <span className="zd-dog on">{primary.photo ? <img src={sizedUrl(primary.photo, 120)} alt="" /> : <i>{(primary.name || '?').slice(0, 1)}</i>}</span>
                )}
                <div style={{ minWidth: 0 }}>
                  <p className="zd-wr-t">{tx('pack.zd.writerTitle', 'Chronicle')}</p>
                  <p className="zd-wr-s">{dogLabel}{dogLabel ? ' · ' : ''}{dateText}</p>
                </div>
              </div>
              <textarea className="pf-field" autoFocus maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
                placeholder={(isToday ? tx('pack.zd.write', 'What did you live today?') : tx('pack.zd.writePast', 'What did you live that day?'))} />
              <div className="zd-wr-ph">
                {photos.map((x) => (
                  <span key={x.key} className={`zd-wr-pic${x.busy ? ' busy' : ''}${!x.busy && !x.url ? ' off' : ''}`}>
                    <img src={x.preview} alt="" />
                    <button type="button" className="zd-wr-x" aria-label={tx('pack.diary.photoRemove', 'Remove')} onClick={() => dropPhoto(x.key)}><TrashIc size={14} /></button>
                  </span>
                ))}
                {photos.length < maxPhotos && (
                  <button type="button" className="zd-wr-slot" disabled={!primary} aria-label={tx('pack.diary.photoAdd', 'Add a photo')} onClick={() => fileRef.current?.click()}>
                    <CameraIc size={26} />
                  </button>
                )}
                {maxPhotos > 1 && <span className="zd-wr-n">{photos.length}/{maxPhotos}</span>}
              </div>
              <button type="button" className="zd-save" onClick={() => setWriting(false)}>{tx('pack.zd.done', 'Done')}</button>
            </div>
          </div>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden multiple={maxPhotos > 1} data-testid="zd-file"
        onChange={(e) => {
          const fs = Array.from(e.target.files ?? []);   // FileList skopírovať PRED await — po vynulovaní inputu je prázdny
          e.target.value = '';
          if (fs.length) void pickPhotos(fs);
        }} />
    </PackPopup>
  );
}
