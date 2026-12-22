// ── NÁVRAT „SPÄŤ" — JEDEN TVAR PRE CELÝ /pack (LOCKED 2026-09-01) ───────────────────────
//
// Matej 1. 9. 2026: „btw tá šípka v strede (dozadu) nemáme brand? každopádne mali by sme ju
// ujednotiť aj velkostne všade kde sa nachádza (aj napr pri vybere aktivity atď".
//
// Brand ju MÁ — `HandArrowLeft` v `HandIcons.tsx` (hand-drawn set). Volali ju ale len dve
// miesta; zvyšok appky kreslil HOLÝ TEXTOVÝ ZNAK `←` a každý súbor si napísal vlastné čísla:
// kruh 38 / 38 / 34 / 32 / 30 / 30 / 30 px, písmo 19 / 17 / 17 / 14 / 15 / 15 / 15,
// plus dva textové odkazy „‹ Back". Deväť podôb jedného gesta.
//
// ⚠️ PREČO IKONKA A NIE `←`: textový znak vykreslí každý systém inou hrúbkou a inou výškou
// nad účiarou, takže v jednom kruhu sedí vycentrovaný a v druhom o pixel vyššie — presne to
// bolo vidno medzi `.tl-back` (19 px) a `.trp-panelnav-btn` (14 px). Kreslená šípka je vždy
// tá istá a cez `currentColor` dedí farbu povrchu, na ktorom stojí.
//
// ── AKO TO POUŽIŤ ──────────────────────────────────────────────────────────────────────
//   1. Nové alebo jednoduché miesto  → <BackButton tone="pale" onClick={…} label={…} />
//   2. Miesto s VLASTNOU triedou, ktorú nemôžem zrušiť (zdieľa ju iné tlačidlo, alebo na nej
//      visí viditeľnostná logika) → nechaj triedu, vlož do nej `backCircleCSS(tone)` a znak
//      `←` vymeň za <BackIcon />. Čísla tak ostanú v JEDNOM súbore.
//   3. Textový odkaz „‹ Späť na výber" → <BackLink tone …>text</BackLink>
//
// ⚠️ NEOPISUJ ČÍSLA. Kto potrebuje priemer alebo veľkosť ikonky, číta `BACK`.
import type { CSSProperties, ReactNode } from 'react';
import { HandArrowLeft, HandForward } from '@/components/pack/HandIcons';
import { PACK_THEME } from '@/components/pack/packTheme';
import { LAPIS, PALE } from '@/components/pack/navGoldSkin';
import { AINUBIS } from '@/components/pack/ainubisSkin';
import { APP_NEW } from '@/lib/packFlags';
import { ThinArrow } from '@/components/pack/ThinArrow';

const T = PACK_THEME;

/** Dotyková plocha šípky pod APP_NEW (vizuál je menší než 44, Apple HIG minimum). */
const BACK_HIT_PX = 44;

/** Jediný zdroj rozmerov návratu. Ladené v `plany/nakres-triplist-2026-09-01.html` (tab A). */
export const BACK = {
  /** priemer kruhu (px). 36 → 38 (27. 9. 2026): vzorom je triplist (`.tl-back` 38),
   *  Matej: „zjednoť na každej stránke výšku aj veľkosť podľa triplistu".
   *  Appka (9. 11. 2026): 52 → 36 = disk AINUBISA (`TOP_CIRCLE_PX`); Matej: *„zmenši horné ikonky (správy, sos..
   *  šípka vzad...) do veľkosti lupy, ainubisa“*. Dotyk 44 nesie presah `BACK_HIT_PX` v `BackButton`. */
  dia: APP_NEW ? 36 : 38,
  /** veľkosť `HandArrowLeft` v kruhu (px) */
  icon: APP_NEW ? 16 : 15,
  /** hrúbka lemu (px) */
  border: 1,
  /** veľkosť ikonky v textovom odkaze — menšia, lebo stojí vedľa písma */
  linkIcon: 13,
} as const;

/**
 * Povrch, na ktorom návrat stojí. NIE JE to vkusová voľba — určuje ho podklad:
 *  `pale`  papyrusová doska (triplist, článok, bledý panel mapy)
 *  `dark`  tmavý panel toku (správy, pridávanie, podujatie)
 *  `scrim` priamo na fotke (detail výletu) — potrebuje vlastné stmavenie, priesvitná
 *          plocha nad obrázkom je nečitateľná
 *  `ainubis` displej AINUBISA (článok zvitku, galéria) — cyan inkoust na tmavom skle, ten istý
 *          šat ako `.akw-back`/`.akc-back` VAULTU, ale rozmer z `BACK` (Matej 4. 10. 2026: „šípka
 *          dozadu by mala sedieť s brandom (ainubis…)" — bledá papyrusová na cyan doske nesedela)
 */
/* `lapis` = panel upozornení: lapisové tlačidlo so zlatým lemom a zlatou šípkou. */
export type BackTone = 'pale' | 'dark' | 'scrim' | 'ainubis' | 'lapis';

const TONE: Record<BackTone, { bg: string; border: string; ink: string; hoverBg: string; hoverBorder: string; hoverInk: string }> = {
  pale: {
    bg: PALE.soft, border: PALE.border, ink: PALE.ink,
    hoverBg: T.card, hoverBorder: T.cardEdge, hoverInk: PALE.deep,
  },
  dark: {
    bg: 'rgba(245,240,228,0.07)', border: T.onDarkBorder, ink: T.onDark,
    hoverBg: 'rgba(245,240,228,0.12)', hoverBorder: T.cardEdge, hoverInk: T.cardEdge,
  },
  scrim: {
    bg: 'rgba(0,0,0,0.55)', border: 'rgba(255,255,255,0.28)', ink: '#fff',
    hoverBg: 'rgba(0,0,0,0.72)', hoverBorder: 'rgba(255,255,255,0.5)', hoverInk: '#fff',
  },
  lapis: {
    bg: LAPIS.grad, border: LAPIS.ink, ink: LAPIS.ink,
    hoverBg: LAPIS.gradHover, hoverBorder: LAPIS.ink, hoverInk: LAPIS.ink,
  },
  ainubis: {
    bg: AINUBIS.raised, border: AINUBIS.edge, ink: AINUBIS.cyan,
    hoverBg: AINUBIS.raised, hoverBorder: AINUBIS.edgeStrong, hoverInk: AINUBIS.ink,
  },
};

/** Šat 3D (APP_NEW): šípka je TLAČIDLO. Na papyruse, mape a fotke papierové (tmavá šípka), na povrchu AINUBISA nočné
 *  s cyan lemom a svetlou šípkou — tie isté hodnoty ako `nt` v `ainubis/3d/zaklad.ts`. Do 22. 12. 2026 sa `tone` pod
 *  APP_NEW ignoroval a šípka bola bledá všade; Matej: *„pri ainubisovi/profile je šípka vzad bledá, nie ainubis brand“*. */
const BACK_3D = {
  paper: { bg: 'linear-gradient(180deg,#fff,var(--p3d-paper))', border: 'var(--p3d-ink)', ink: 'var(--p3d-ink, #2a1608)', shadow: 'var(--p3d-b3)' },
  ainubis: {
    bg: 'linear-gradient(180deg,#16324A,#0A1622)', border: 'var(--ai-edge)', ink: AINUBIS.ink,
    shadow: `inset 0 2px 0 rgba(${AINUBIS.cyanRGB},.32),inset 0 -3px 0 rgba(0,0,0,.18),0 4px 0 #020509,0 7px 9px var(--ai-sh)`,
  },
  // Rovnaké hodnoty ako `.pk-b3--lapis` (lib/papyrus3d.ts). Matej 22. 12. 2026: *„pri upozorneniach je šípka dozadu v zlom brande“*.
  lapis: {
    bg: `linear-gradient(180deg,color-mix(in srgb,${LAPIS.edge} 72%,white),${LAPIS.deep})`, border: LAPIS.ink, ink: LAPIS.ink,
    shadow: `inset 0 2px 0 rgba(255,255,255,.28),0 4px 0 color-mix(in srgb,${LAPIS.deep} 60%,black),0 7px 9px rgba(0,0,0,.35)`,
  },
} as const;
const back3d = (tone: BackTone) => (tone === 'ainubis' || tone === 'lapis' ? BACK_3D[tone] : BACK_3D.paper);

/**
 * CSS telo kruhu pre miesto, ktoré si svoju triedu musí nechať. Vracia deklarácie BEZ
 * selektora — vlož ich do existujúceho pravidla; hover si trieda dopíše z `backHoverCSS`.
 *
 * ⚠️ `position` sem NEPATRÍ. Časť miest je v toku, časť absolútne nad fotkou — polohu drží
 * volajúci, tvar tento súbor. (Tá istá deliaca čiara ako v `mapDockShape.ts`.)
 */
export function backCircleCSS(tone: BackTone): string {
  const c = TONE[tone];
  const n = back3d(tone);
  if (APP_NEW) return [
    `--pk-arrow:${n.ink}`, 'display:inline-flex', 'align-items:center', 'justify-content:center',
    `width:${BACK.dia}px`, `height:${BACK.dia}px`, 'border-radius:50%', 'flex-shrink:0', 'padding:0', 'cursor:pointer',
    `border:2.5px solid ${n.border}`, `background:${n.bg}`, `color:${n.ink}`, `box-shadow:${n.shadow}`,
  ].join(';') + ';';
  return [
    'display:inline-flex', 'align-items:center', 'justify-content:center',
    `width:${BACK.dia}px`, `height:${BACK.dia}px`, 'border-radius:50%',
    `background:${c.bg}`, `border:${BACK.border}px solid ${c.border}`, `color:${c.ink}`,
    'line-height:1', 'cursor:pointer', 'flex-shrink:0', 'padding:0',
    'transition:border-color .15s,color .15s,background .15s',
  ].join(';') + ';';
}

/** Hover k `backCircleCSS` — samostatne, lebo ide do vlastného `:hover` pravidla. */
export function backHoverCSS(tone: BackTone): string {
  const c = TONE[tone];
  return `background:${c.hoverBg};border-color:${c.hoverBorder};color:${c.hoverInk};`;
}

/** Šípka v kruhu. Veľkosť sa NEPREDÁVA parametrom — je to lock, nie voľba. */
export function BackIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  // Appka (APP_NEW): tenká SVG šípka (`ThinArrow`, jedna pre celú appku), nie samolepka `spat`.
  if (APP_NEW) return <ThinArrow dir="left" size={BACK.icon + 4} style={style} />;
  return <HandArrowLeft size={BACK.icon} className={className} style={style} />;
}

/** Šípka v textovom odkaze — o dva pixely menšia, aby nepresahovala výšku písma. */
/** Zahnutá šípka vpred — dvojička `BackIcon` pre tlačidlo „otvor na celej stránke".
 *  ⚠️ Berie `BACK.icon`, tú istú veľkosť ako šípka späť. Sedia v tom istom kruhu
 *  (`.trp-panelnav-btn`) vedľa seba — dve rôzne veľkosti by tam bolo vidno hneď.
 *  Nahradila textový znak `⤢` (Matej 16. 9. 2026). */
export function ExpandIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  // Appka: tenká SVG „väčší detail" (`ThinArrow dir=expand`).
  if (APP_NEW) return <ThinArrow dir="expand" size={BACK.icon + 4} style={style} />;
  return <HandForward size={BACK.icon} className={className} style={style} />;
}

export function BackLinkIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  if (APP_NEW) return <ThinArrow dir="left" size={BACK.linkIcon + 5} style={style} />;
  return <HandArrowLeft size={BACK.linkIcon} className={className} style={style} />;
}

/**
 * Hotové kruhové tlačidlo pre miesta bez zvláštností. `label` ide do `aria-label` —
 * ikonka sama je `aria-hidden`, takže bez neho je tlačidlo pre čítačku nemé.
 */
export function BackButton({ tone, onClick, label, className, style }: {
  tone: BackTone;
  onClick: () => void;
  label: string;
  className?: string;
  style?: CSSProperties;
}) {
  const c = TONE[tone];
  const n = back3d(tone);
  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      aria-label={label}
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: BACK.dia, height: BACK.dia, borderRadius: '50%',
        ...(APP_NEW
          ? { background: n.bg, border: `2.5px solid ${n.border}`, color: n.ink, boxShadow: n.shadow }
          : { background: c.bg, border: `${BACK.border}px solid ${c.border}`, color: c.ink }),
        lineHeight: 1, cursor: 'pointer', flexShrink: 0, padding: 0,
        transition: 'border-color .15s,color .15s,background .15s',
        ...(APP_NEW ? { position: 'relative' as const, '--pk-arrow': n.ink } as CSSProperties : null), // kotva presahu dotyku; volajúci `position` prepíše
        ...style,
      }}
    >
      <BackIcon />
      {APP_NEW && BACK.dia < BACK_HIT_PX && (
        <span aria-hidden style={{ position: 'absolute', left: '50%', top: '50%', width: BACK_HIT_PX, height: BACK_HIT_PX, transform: 'translate(-50%,-50%)' }} />
      )}
    </button>
  );
}

/**
 * Textový návrat „‹ Späť na výber". Ostáva textom zámerne: na týchto miestach nesie slovo
 * informáciu KAM sa človek vracia, a tú kruh nepovie. Mení sa len znak `‹` / `←` za kresbu.
 */
export function BackLink({ tone, onClick, className, style, children }: {
  tone: BackTone;
  onClick: () => void;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 6,
        border: 0, background: 'transparent', color: TONE[tone].ink,
        cursor: 'pointer', ...style,
      }}
    >
      <BackLinkIcon />
      <span>{children}</span>
    </button>
  );
}
