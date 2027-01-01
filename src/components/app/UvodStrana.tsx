// SPOLOČNÁ ŠABLÓNA ÚVODNÝCH OBRAZOVIEK (2. 1. 2027): Pravidlá svorky a Povolenia.
// Matej: *„pravidlá a povolenie majú iné CTA… aj farba aj veľkosť bije mi to do očí… urobme ich súrodé“*. Pravidlá boli staré okno zdola
// (31. 10.) s vlastným tlačidlom, Povolenia dostali 14. 12. šat krstu. Odteraz majú JEDEN zdroj: hlavička (logo, čiary, nadpis, veta),
// riadky s ikonkou 44 px a dole tlačidlo VŽDY na tom istom mieste (riadok pod ním ostáva voľný, aj keď v ňom odkaz nie je).
import type { ReactNode } from 'react';
import { AINUBIS } from '@/components/pack/ainubisSkin';
import { AI_LOGO } from '@/components/pack/ainubis/3d/zaklad';
import { SNIFFER_HEART } from '@/components/pack/buddy/SnifferLogo';
import { FONT_UI, PACK_HEAD, PACK_R, PACK_SHADOW, PACK_SPACE, PACK_TEXT, PACK_THEME } from '@/components/pack/packTheme';
import { LAB } from '@/lib/labTheme';
import dogyptHead2026 from '@/assets/dogypt-hlava-2026.webp';

export function UvodRiadok({ icon, title, text, ai = false, on = false, right }: { icon?: ReactNode; title?: ReactNode; text: ReactNode; ai?: boolean; on?: boolean; right?: ReactNode }) {
  return (
    <div className={`uv-pr${ai ? ' uv-pr--ai' : ''}${on ? ' is-on' : ''}`}>
      <span className={`uv-ib${ai ? ' uv-ib--ai' : ''}`}>{ai ? <img src={AI_LOGO} alt="" /> : icon}</span>
      <span className="uv-pr-tx"><b>{ai ? <span className="uv-ai-name"><span>AI</span>NUBIS</span> : title}</b><small>{text}</small></span>
      {right}
    </div>
  );
}

export function UvodStrana({ title, sub, children, note, cta, onCta, busy, link, onLink, okno = false }: {
  title: string; sub?: ReactNode; children?: ReactNode; note?: ReactNode; cta: string; onCta: () => void; busy?: boolean; link?: string; onLink?: () => void;
  /** Leží nad appkou (strážca `/pack`), nie v bráne. */ okno?: boolean;
}) {
  return (
    <div className={`uv${okno ? ' uv--okno' : ''}`} {...(okno ? { role: 'dialog', 'aria-modal': true } : {})} aria-labelledby="uv-h">
      <style>{UVOD_CSS}</style>
      <div className="uv-top">
        <div className="uv-crest" aria-hidden><i /><img src={dogyptHead2026} alt="" /><i /></div>
        <h1 id="uv-h" className="uv-h">{title}</h1>
        {sub && <p className="uv-sub">{sub}</p>}
        {children && <div className="uv-pr-list">{children}</div>}
      </div>
      <div className="uv-dole">
        {note}
        <button type="button" className="pk-b3 pk-b3--lapis uv-cta" disabled={busy} onClick={onCta}>{cta}</button>
        <div className="uv-pod">{link && <button type="button" className="uv-link" onClick={onLink}>{link}</button>}</div>
      </div>
    </div>
  );
}

const UVOD_CSS = `
.uv { position: absolute; inset: 0; overflow-y: auto; display: flex; flex-direction: column; align-items: center; box-sizing: border-box;
  padding: calc(env(safe-area-inset-top, 0px) + ${PACK_SPACE.xxl}px) ${PACK_SPACE.lg}px calc(env(safe-area-inset-bottom, 0px) + ${PACK_SPACE.sm}px);
  background: ${LAB.pageBackdrop}; background-color: ${LAB.pageBg}; color: var(--p3d-ink); font-family: ${FONT_UI}; }
.uv--okno { position: fixed; z-index: 1000; }
.uv-top { flex: 1 0 auto; width: 100%; max-width: 400px; display: flex; flex-direction: column; align-items: center; text-align: center; }
.uv-h { margin: ${PACK_SPACE.lg}px 0 0; font-family: ${PACK_HEAD.card.fontFamily}; font-weight: 700; font-size: ${PACK_TEXT.h1}px; line-height: 1.1; } /* písmo: nadpis */
.uv-sub { margin: ${PACK_SPACE.sm}px 0 0; max-width: 320px; font-size: ${PACK_TEXT.body}px; line-height: 1.45; color: #5C3F1A; text-wrap: balance; }
.uv-sub b { font-weight: 600; }
.uv-pr-list { margin-top: ${PACK_SPACE.xl}px; }
.uv-dole { flex: none; width: 100%; max-width: 400px; padding-top: ${PACK_SPACE.lg}px; }
.uv-cta { width: 100%; height: 56px; text-transform: uppercase; }
.uv-cta:disabled { opacity: .5; cursor: default; }
.uv-pod { height: 48px; display: grid; place-items: center; }
.uv-link { min-height: 44px; padding: 0 ${PACK_SPACE.lg}px; border: 0; background: none; cursor: pointer; font: 400 ${PACK_TEXT.body}px/1 ${FONT_UI}; color: #5C3F1A; }
.uv-legal { margin: 0 0 ${PACK_SPACE.md}px; text-align: center; font-size: ${PACK_TEXT.label}px; line-height: 1.5; color: #5C3F1A; text-wrap: balance; }
.uv-legal a { color: inherit; text-decoration: underline; text-underline-offset: 3px; }
.uv-err { margin: 0 0 ${PACK_SPACE.md}px; text-align: center; font-size: ${PACK_TEXT.body}px; color: #B25640; }
.uv .uv-pr-tx small b { font: inherit; font-weight: 600; letter-spacing: 0; }
.uv-pr-tx small::first-letter { text-transform: uppercase; }
/* Nízky telefón (SE 667): zhustí sa obsah, nie scroll. */
@media (max-height: 740px) {
  .uv { padding-top: calc(env(safe-area-inset-top, 0px) + ${PACK_SPACE.lg}px); }
  .uv .uv-h { margin-top: ${PACK_SPACE.sm}px; }
  .uv .uv-pr-list { margin-top: ${PACK_SPACE.md}px; gap: ${PACK_SPACE.sm}px; }
  .uv .uv-pr { padding: ${PACK_SPACE.sm}px ${PACK_SPACE.md}px; }
  .uv .uv-h + .uv-sub { margin-top: ${PACK_SPACE.xs}px; }
  .uv .uv-legal { margin-bottom: ${PACK_SPACE.sm}px; }
  .uv .uv-pod { height: 44px; }
  .uv { padding-bottom: env(safe-area-inset-bottom, 0px); }
}
@media (max-height: 740px) and (max-width: 500px) {
  .uv .uv-dole { padding-top: ${PACK_SPACE.sm}px; }
  /* Dlhý jazyk na malom telefóne: text sa posúva, tlačidlo ostáva vždy na očiach. */
  .uv .uv-dole { position: sticky; bottom: 0; background: linear-gradient(180deg, transparent 0, ${LAB.pageBg} ${PACK_SPACE.md}px); }
}
/* ── povolenia v šate brány (14. 12. 2026): riadok = papyrus P3D, AINUBIS = jeho tmavý šat s cyan lemom ── */
.uv-pr-list { width: 100%; display: flex; flex-direction: column; gap: ${PACK_SPACE.md}px; }
.uv-pr { display: flex; align-items: center; gap: ${PACK_SPACE.md}px; padding: ${PACK_SPACE.md}px; text-align: left; box-sizing: border-box;
  border-radius: ${PACK_R.card}px; background: var(--p3d-card); border: 2px solid var(--p3d-ink); box-shadow: 0 3px 0 var(--p3d-gold-solid); color: var(--p3d-ink); }
.uv-pr .uv-ib { flex: none; }
/* Ikonky povolení VEĽKÉ a BEZ KRÚŽKU, veľké ako AINUBIS (Matej 14. 12.: *„tie ikonky su moc malé… bez toho aby boli v kružku… velke ako ikonka ainubisa“*). */
.uv-pr .uv-ib { width: 44px; height: 44px; }
.uv-pr .uv-ib:not(.uv-ib--ai) { background: none; border: 0; box-shadow: none; }
.uv-pr .uv-ib:not(.uv-ib--ai) img { width: 44px; height: 44px; object-fit: contain; }
.uv-pr-tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: ${PACK_SPACE.xs}px; }
.uv-pr-tx b { font-family: ${FONT_UI}; font-weight: 700; font-size: ${PACK_TEXT.lead}px; line-height: 1.15; }
.uv-pr-tx small { font: 400 ${PACK_TEXT.label}px/1.4 ${FONT_UI}; color: #5C3F1A; }
.uv-pr--ai { background: linear-gradient(#0E1E2D,#050A11); border-color: ${AINUBIS.cyan}; box-shadow: 0 0 0 2px var(--p3d-ink), 0 4px 0 2px #1f4c52; color: #E6FAFF; }
.uv-pr--ai .uv-pr-tx b { font-family: ${PACK_HEAD.card.fontFamily}; font-weight: 700; letter-spacing: .02em; } /* písmo: meno */
.uv-pr--ai .uv-pr-tx small { color: rgba(207,243,250,.75); }
.uv-pr--ai .uv-sw { background: rgba(${AINUBIS.cyanRGB},.12); border-color: ${AINUBIS.edge}; }
.uv-pr--ai .uv-sw i { background: ${AINUBIS.ctaGrad}; box-shadow: 0 0 8px rgba(${AINUBIS.cyanRGB},.45); }
.uv-pr--ai.is-on .uv-sw { background: rgba(${AINUBIS.cyanRGB},.35); border-color: ${AINUBIS.cyan}; box-shadow: 0 0 12px rgba(${AINUBIS.cyanRGB},.45); }
.uv-pr--ai.is-on .uv-sw i { left: calc(100% - ${PACK_SPACE.xl + PACK_SPACE.xs}px); }

/* Hlavička povolení = .kl-crest z Dnešného sumára (14. 12. 2026). */
.uv-crest { display: flex; align-items: center; gap: ${PACK_SPACE.md}px; width: 100%; max-width: 360px; margin: 0 auto; }
.uv-crest i { flex: 1; height: 2px; border-radius: ${PACK_R.pill}px; background: linear-gradient(90deg, rgba(201,154,63,0), #C99A3F); }
.uv-crest i:last-child { background: linear-gradient(90deg, #C99A3F, rgba(201,154,63,0)); }
.uv-crest img { flex: none; width: 48px; height: auto; filter: brightness(0) sepia(1) saturate(3) hue-rotate(-15deg) brightness(.35); }
.uv-ib { position: relative; width: 36px; height: 36px; border-radius: ${PACK_R.pill}px; display: grid; place-items: center;
  background: ${PACK_THEME.card}; border: 1px solid ${PACK_THEME.hairline}; color: ${LAB.ink}; }
.uv-ib img { width: 22px; height: 22px; display: block; }
.uv-dot { position: absolute; right: -${PACK_SPACE.xs}px; min-width: 16px; height: 16px; padding: 0 ${PACK_SPACE.xs}px; border-radius: ${PACK_R.pill}px;
  font: 600 ${PACK_TEXT.micro}px/13px ${FONT_UI}; font-style: normal; text-align: center; color: ${PACK_THEME.card}; border: 1.5px solid ${PACK_THEME.card}; }
/* Hore CYAN (systémové oznámenia = AINUBIS, Matej 20. 10.: „modra bublinka cyan“), dole sociálna červená. */
.uv-dot--b { top: -${PACK_SPACE.xs}px; background: ${AINUBIS.cyan}; color: ${AINUBIS.bgDeep}; }
.uv-dot--r { bottom: -${PACK_SPACE.xs}px; background: ${SNIFFER_HEART}; }
.uv-sw { position: relative; flex: 0 0 auto; width: ${PACK_SPACE.xxxl + PACK_SPACE.xs}px; height: ${PACK_SPACE.xl + PACK_SPACE.sm}px; border-radius: ${PACK_R.pill}px;
  border: 1px solid ${PACK_THEME.border}; background: ${PACK_THEME.hairline}; cursor: pointer; padding: 0; transition: background .2s ease; }
.uv-sw i { position: absolute; top: ${PACK_SPACE.xs}px; left: ${PACK_SPACE.xs}px; width: ${PACK_SPACE.xl}px; height: ${PACK_SPACE.xl}px; border-radius: ${PACK_R.pill}px;
  background: ${PACK_THEME.card}; box-shadow: ${PACK_SHADOW.card}; transition: left .2s ease; }
.uv-ib--ai { background: ${AINUBIS.faceBg}; border-color: ${AINUBIS.edgeStrong}; overflow: hidden; }
.uv-ib--ai img { width: 92%; height: 92%; object-fit: contain; }
.uv-ai-name > span { color: ${AINUBIS.aiInk}; text-shadow: ${AINUBIS.aiShadow}; }
`;
