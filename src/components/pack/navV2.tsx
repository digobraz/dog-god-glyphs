// DOLNÁ LIŠTA v2 (1. 1. 2027) — nákres `plany/nakresy/dolny-nav-2027-01-02/`, vypínač `NAV_V2`.
// Matej: „nedať lietajúci panel, ale odspodu ikonky + popis“ · „pozadia daj lapis“ · „páči sa mi asi najviac záložka“.
//
// 📐 LIŠTA = RIADOK BUNIEK (68 px) + POZADIE, KTORÉ POKRAČUJE POD NÍM. Riadok stojí na `--pack-dock-b` (bezpečný okraj
//    telefónu) a pozadie siaha až po spodok okna. Vďaka tomu platí všetko, čo sa o lištu opiera cez
//    `--pack-dock-b` + `--pack-nav-h`, bez zmeny v jednotlivých obrazovkách.
// 📐 `--pack-nav-h` hlási o `NAV_V2_RISE` viac: záložka a oblúk trčia nad lištu a plávajúce tlačidlá (Zoznam, Mozog)
//    by inak prekryli. Panel Akcie a prehrávač sedia priamo na lište, tie berú `--nv-h`.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { FONT_UI, PACK_R, PACK_SPACE, PACK_TEXT } from './packTheme';
import { sysSrc } from './SysIcon';
import { useDockPress } from './packDockMedal';

export const NAV_V2_H = 68;
export const NAV_V2_RISE = 20;

const INK = 'var(--p3d-ink)';
const GOLD = 'var(--p3d-gold)';

export const NAV_V2_CSS = `
/* Zdvojený :root prebije html.is-app v index.css. Platí len kým je lišta na obrazovke. */
:root:root{--nv-h:${NAV_V2_H}px;--pack-medal-rise:0px;--pack-dock-b:max(12px, calc(env(safe-area-inset-bottom, 0px) - 6px));
  --nv-paper-a:#F9F2E3;--nv-paper-b:#F3E4C4;--nv-tab-ink:${INK};}
.nv-nav{position:relative;width:100%;height:var(--nv-h);pointer-events:auto;font-family:${FONT_UI};}
.nv-bg{position:absolute;inset:-2.5px 0 calc(-1 * var(--pack-dock-b));background:linear-gradient(180deg,#22408F,#0A1A4A);border-top:2.5px solid ${INK};
  box-shadow:inset 0 3px 0 ${GOLD};}
.nv-row{position:relative;height:100%;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));padding:0 4px;}
.nv-slot{display:block;min-width:0;}
.nv-cell{position:relative;isolation:isolate;box-sizing:border-box;width:100%;height:var(--nv-h);border:0;background:none;margin:0;padding:0;cursor:pointer;text-decoration:none;
  display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;color:#F3E4C4;
  font:500 ${PACK_TEXT.label}px/16px ${FONT_UI};-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none;}
.nv-cell:focus-visible{outline:2px solid #EFD79A;outline-offset:-4px;border-radius:${PACK_R.tile}px;}
.nv-ic{width:40px;height:40px;display:grid;place-items:center;flex:none;}
.nv-ic img{width:36px;height:36px;object-fit:contain;display:block;transition:transform .12s;-webkit-user-drag:none;}
.nv-cell:active .nv-ic img{transform:scale(.92);}
.nv-lb{max-width:100%;white-space:nowrap;}
/* ZÁLOŽKA = tu stojím. Celá zaoblená, aby ju nerezal okraj telefónu (Matej: „také odseknuté mi to príde“). */
.nv-cell.is-on{font-weight:700;color:${INK};z-index:2;}
.nv-cell.is-on::before{content:"";position:absolute;z-index:-1;inset:-16px 3px -8px;border-radius:${PACK_R.card}px;
  background:linear-gradient(180deg,#F9F2E3,#F3E4C4);border:2.5px solid ${INK};box-shadow:0 0 0 3px ${GOLD};}
.nv-cell.is-on .nv-ic{width:50px;height:50px;margin-top:-12px;}
.nv-cell.is-on .nv-ic img{width:48px;height:48px;}
.nv-ic .nv-av,.nv-cell.is-on .nv-ic .nv-av{width:34px;height:34px;border-radius:50%;object-fit:cover;border:2px solid var(--p3d-paper-hi);box-sizing:border-box;}
.nv-cell.is-on .nv-ic .nv-av{width:46px;height:46px;border-color:${GOLD};}
span.nv-av{display:grid;place-items:center;background:#0A1A4A;color:#EFD79A;font-weight:700;}
/* AKCIA = oblúk so šípkou, nenápadne iná než miesta. */
.nv-act{color:#EFD79A;z-index:1;}
.nv-act .nv-ic{position:relative;z-index:1;}
.nv-act .nv-ic img{width:40px;height:40px;}
.nv-hill{position:absolute;left:50%;top:-18px;width:92px;height:30px;transform:translateX(-50%);pointer-events:none;}
.nv-chev{position:absolute;left:50%;top:-4px;width:14px;height:8px;transform:translateX(-50%);pointer-events:none;}
.nv-act.is-open{color:var(--nv-tab-ink);font-weight:700;z-index:3;}
.nv-act.is-open .nv-ic{height:46px;margin-top:-8px;}
.nv-act.is-open .nv-ic img{width:44px;height:44px;}
.nv-tongue{position:absolute;left:50%;top:-10px;z-index:-1;transform:translateX(-50%);transform-origin:top;pointer-events:none;overflow:visible;}
@keyframes nv-hop{from{transform:translateY(12px) scale(.85);}}
@keyframes nv-tongue{from{transform:translateX(-50%) scaleY(.2);}}
@media (prefers-reduced-motion:no-preference){
  .nv-cell.is-on .nv-ic{animation:nv-hop .22s cubic-bezier(.3,1.5,.6,1);}
  .nv-tongue{animation:nv-tongue .28s cubic-bezier(.2,.9,.3,1);}
}
/* Mini panel JA visí nad záložkou, nie v nej. */
.nv-nav .pack-avatar-mini{bottom:calc(100% + ${PACK_SPACE.xl}px) !important;}
/* Široké okno: lišta je kratší pás pri spodku, nie cez celý monitor. */
@media (min-width:768px){
  .nv-nav{width:min(100%,560px);}
  .nv-bg{border:2.5px solid ${INK};border-bottom:0;border-radius:${PACK_R.card}px ${PACK_R.card}px 0 0;}
}
/* PANEL AKCIE vyrastá z lišty: sedí na jej hornej hrane a spodok má farbu záložky, do ktorej stečie. */
html.papyrus3d body .att-entry-panel{bottom:calc(var(--pack-nav-bottom, 12px) + var(--nv-h));max-height:calc(100dvh - var(--pack-nav-bottom, 12px) - var(--nv-h) - 24px);
  background:var(--nv-paper-a);border-bottom:0;border-radius:${PACK_R.card}px ${PACK_R.card}px 0 0;padding-bottom:${PACK_SPACE.xxl}px;}
@media (min-width:768px){html.papyrus3d body .att-entry-panel{box-shadow:0 -3px 0 ${INK},0 -12px 20px var(--p3d-sh);}}
/* V AINUBISOVI je panel tmavý, záložka preto tiež. */
html.papyrus3d body .akv-root .att-entry-panel{background:var(--nv-paper-a);}
body:has(.akv-root){--nv-paper-a:#0A1724;--nv-paper-b:#071019;--nv-tab-ink:#EFD79A;}
/* Prehrávač podcastu: jazýček vychádza spod hornej hrany lišty. */
body .pp-tab{bottom:calc(var(--pack-nav-bottom, 12px) + var(--nv-h) - ${PACK_SPACE.xs}px);}
body .pp-cap--tuck{bottom:calc(var(--pack-nav-bottom, 12px) + var(--nv-h) + 2px);}
`;

const HILL = 'M-4,17 C22,17 24,3 46,3 C68,3 70,17 96,17';

/** Jedna súvislá línia: spodok panela sa oblúkom zlomí do záložky a dole sa zaoblí. `w` = šírka bunky. */
function Tongue({ w }: { w: number }) {
  const W = w + 40, l = 22, r = W - 22;
  const d = `M0,9 H${l - 16} Q${l},9 ${l},25 V66 Q${l},84 ${l + 18},84 H${r - 18} Q${r},84 ${r},66 V25 Q${r},9 ${r + 16},9 H${W}`;
  return (
    <svg className="nv-tongue" aria-hidden width={W} height={92} viewBox={`0 0 ${W} 92`}>
      <defs>
        <linearGradient id="nv-tg" x1="0" y1="0" x2="0" y2="1">
          <stop offset=".1" style={{ stopColor: 'var(--nv-paper-a)' }} />
          <stop offset="1" style={{ stopColor: 'var(--nv-paper-b)' }} />
        </linearGradient>
      </defs>
      <path d={d} fill="none" style={{ stroke: GOLD }} strokeWidth={8} />
      <path d={`${d} V3 H0 Z`} fill="url(#nv-tg)" />
      <path d={d} fill="none" style={{ stroke: INK }} strokeWidth={2.4} />
    </svg>
  );
}

/** Miesto v lište. Ťuk na miesto, kde už stojím, vráti obraz hore (`retap`), ako v starej lište. */
export function NavV2Link({ to, end, icon, label, aria, quiet, retap }: {
  to: string; end?: boolean; icon: string; label: string; aria?: string; quiet: boolean; retap: () => void;
}) {
  const { pathname, search } = useLocation();
  return (
    <NavLink
      to={to}
      end={end}
      draggable={false}
      aria-label={aria ?? label}
      onClick={(e) => {
        if (pathname.replace(/\/$/, '') !== to) return;
        if (!search) e.preventDefault();
        retap();
      }}
      className={({ isActive }) => `nv-cell${isActive && !quiet ? ' is-on' : ''}`}
    >
      <span className="nv-ic"><img src={sysSrc(icon)} alt="" draggable={false} /></span>
      <span className="nv-lb">{label}</span>
    </NavLink>
  );
}

/** AKCIA: ťuk otvorí a zavrie panel, dlhý stisk ide rovno na Zapísať deň (Matej 4. 11. 2026). */
export function NavV2Action({ id, open, label, closeLabel, onToggle, onLongPress }: {
  id?: string; open: boolean; label: string; closeLabel: string; onToggle: () => void; onLongPress: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [w, setW] = useState(78);
  useLayoutEffect(() => { if (open && ref.current) setW(ref.current.offsetWidth); }, [open]);
  const press = useDockPress(onToggle, onLongPress);
  return (
    <button ref={ref} type="button" id={id} className={`nv-cell nv-act${open ? ' is-open' : ''}`} aria-expanded={open} {...press}>
      {open ? <Tongue w={w} /> : (
        <>
          <svg className="nv-hill" aria-hidden viewBox="0 0 92 30">
            <path d={`${HILL} L96,23 L-4,23 Z`} fill="#22408F" />
            <path d={HILL} fill="none" style={{ stroke: GOLD }} strokeWidth={3} transform="translate(0,2.5)" />
            <path d={HILL} fill="none" style={{ stroke: INK }} strokeWidth={2.5} />
          </svg>
          <svg className="nv-chev" aria-hidden viewBox="0 0 14 8">
            <path d="M1.5,6.5 L7,1.5 L12.5,6.5" fill="none" stroke="#EFD79A" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </>
      )}
      <span className="nv-ic"><img src={sysSrc('hodnotenie-packa')} alt="" draggable={false} /></span>
      <span className="nv-lb">{open ? closeLabel : label}</span>
    </button>
  );
}

export function NavV2Shell({ navRef, children }: { navRef: React.RefObject<HTMLElement>; children: ReactNode }) {
  return (
    <nav ref={navRef} className="nv-nav">
      <style>{NAV_V2_CSS}</style>
      <div aria-hidden className="nv-bg" />
      <div className="nv-row">{children}</div>
    </nav>
  );
}
