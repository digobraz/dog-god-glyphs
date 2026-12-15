import { sheet, SHEET_RANK } from '@/lib/styleOnce';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { LAPIS } from '@/components/pack/navGoldSkin';
import { PACK_R, PACK_SPACE } from '@/components/pack/packTheme';
import { LAB } from '@/lib/labTheme';

// ════════════════════════════════════════════════════════════════════════════
// PANEL V DOSKE — „popup" veľký presne ako blok (25. 9. 2026)
// ────────────────────────────────────────────────────────────────────────────
// Matej 25. 9. 2026 nad pokladňou: *„kam idú peniaze a čo dostaneš musíme
// urobiť pekný popup nie takýto obyčajný… popup bude v tej istej veľkosti ako
// celý blok… položky budú pekne pod sebou v klikacích blokoch, iba obrázok/logo
// a nadpis, po kliku sa zobrazí popis"* + predloha z Canvy (skupiny s nadpisom,
// pod nimi pilulky s logom).
//
// 🔑 PREČO NIE PORTÁL NAD OKNOM. Panel leží NAD obsahom dosky (`position:
//    absolute; inset: 0` v `.hf-plate`), takže má jej rozmer aj jej zlatý rám —
//    človek neodchádza z miesta, kde je, len sa mu doska „otočí".
//    ⚠️ Rodič musí mať `position: relative` (`.hf-plate` v pokladni ho má).
//
// 🔑 BLOK = `.hf-pick` z rytiny (ikonka v pečatnej jamke VEDĽA textu), nie nový
//    tvar. Otvorený blok svieti zlatým okrajom — je to „kde som", nie voľba.
// ════════════════════════════════════════════════════════════════════════════

export interface PanelItem {
  key: string;
  /** Kresba z brand kitu (cesta alebo import). */
  icon: string;
  title: string;
  desc: string;
  /** Pravý okraj bloku — napr. suma pri rozpise peňazí. */
  aside?: ReactNode;
  /** Pripravujeme — tlmené. */
  soon?: boolean;
}
export interface PanelGroup { heading?: string; items: PanelItem[] }

/**
 * Holý rám panelu v doske — to isté miesto, závoj a zatváranie ako `FlowPanel`,
 * obsah si dodá volajúci (ZADRŽANIE, Matej 26. 9. 2026: *„daj ten popup na to
 * isté miesto ako je celý blok… ako sú aj druhé popupy"*).
 */
export function FlowPanelShell({
  label, onClose, className = '', children,
}: {
  label: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  const ref = useOutsideClose(onClose);
  return (
    <motion.div
      ref={ref}
      className={`fp-panel ${className}`}
      role="dialog"
      aria-label={label}
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.2 }}
    >
      {children}
    </motion.div>
  );
}

/**
 * POPUP NAD OKNOM SO STMAVENÝM POZADÍM (28. 9. 2026).
 *
 * Matej 28. 9. z mobilu: *„klik na (i) otvorí popup, nie flip bloku, aby sa nám
 * všetko zmestilo, pozadie stmavne"* · *„po kliku na i sa otvorí popup, nevyplní
 * sa spodný blok… členstvo je tiež popup, nie na blok spodný"*.
 * 🔑 Panel v doske (FlowPanelShell) mal rozmer dosky — na nízkom telefóne
 *    teda málo miesta pre text a slajdy. Popup berie výšku OKNA a doska pod ním
 *    ostáva, akú ju človek nechal. Závoj je ten istý ako pri zadaní mena
 *    (flowTextModal): čierna .78 + rozmazanie.
 * Zatvára ho ťuk na závoj, Esc a tlačidlo v obsahu — krížik nie (28. 9.).
 */
export function FlowModal({
  open, label, onClose, className = '', children,
}: {
  open: boolean;
  label: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="fm"
          className="fm-root"
          role="dialog"
          aria-modal="true"
          aria-label={label}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
        >
          <div className="fm-backdrop" onClick={onClose} />
          <motion.div
            className={`fm-card ${className}`}
            initial={{ y: 12, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.3, 1.1] }}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Ťuk VEDĽA panela a Esc ho zavrú. `pointerdown`, nie `click`: ťuk, ktorý
 *  panel otvoril, už dobehol a nezavrie ho hneď späť. */
function useOutsideClose(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const tgt = e.target as Node;
      // Portály, ktoré k panelu patria (ponuka plemien), nesú data-panel-keep.
      if (tgt instanceof Element && tgt.closest('[data-panel-keep]')) return;
      if (ref.current && !ref.current.contains(tgt)) onClose();
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [onClose]);
  return ref;
}

export function FlowPanel({
  title, groups, footer, closeLabel, onClose,
}: {
  title: string;
  groups: PanelGroup[];
  footer?: string;
  closeLabel: string;
  onClose: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const ref = useOutsideClose(onClose);
  return (
    <motion.div
      ref={ref}
      className="fp-panel"
      role="dialog"
      aria-label={title}
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.2 }}
    >
      <p className="hf-legend">{title}</p>
      <div className="fp-scroll">
        {groups.map((g, gi) => (
          <div key={gi} className="fp-group">
            {g.heading && <p className="fp-head">{g.heading}</p>}
            {g.items.map((it) => {
              const on = open === it.key;
              return (
                <div key={it.key} className={`fp-item${on ? ' on' : ''}${it.soon ? ' soon' : ''}`}>
                  <button
                    type="button"
                    className="hf-pick fp-pick"
                    aria-expanded={on}
                    onClick={() => setOpen(on ? null : it.key)}
                  >
                    <span className="well"><img src={it.icon} alt="" /></span>
                    <span className="tx">{it.title}</span>
                    {it.aside && <span className="fp-aside">{it.aside}</span>}
                    <svg className="fp-chev" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M6 9 L12 15 L18 9" fill="none" stroke="currentColor" strokeWidth="2.4"
                        strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <AnimatePresence initial={false}>
                    {on && (
                      <motion.p
                        className="fp-desc"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18 }}
                      >
                        {it.desc}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        ))}
        {footer && <p className="fp-foot">{footer}</p>}
      </div>
      <button type="button" className="hf-cta" onClick={onClose}>{closeLabel}</button>
    </motion.div>
  );
}

export const FLOW_PANEL_CSS = `
.fm-root {
  position: fixed; inset: 0; z-index: 2000;
  display: flex; align-items: center; justify-content: center;
  padding: ${PACK_SPACE.lg}px;
}
.fm-backdrop {
  position: absolute; inset: 0;
  background: rgba(0, 0, 0, 0.78);
  -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px);
}
.fm-card {
  position: relative; width: 100%; max-width: 520px; max-height: 100%;
  display: flex; flex-direction: column; gap: 12px;
  padding: 18px 22px; border-radius: ${PACK_R.card}px;
  background: linear-gradient(135deg, #FBF5E6 0%, #F2E2BD 55%, #EAD7A8 100%);
  border: 1.5px solid rgba(201, 154, 63, 0.55);
  box-shadow: 0 20px 64px rgba(0, 0, 0, 0.65);
  container-type: inline-size;
}
.fm-card .hf-cta { flex: 0 0 auto; }
.fp-panel {
  position: absolute; inset: 0; z-index: 5;
  display: flex; flex-direction: column; gap: 12px;
  padding: 18px 22px;
  border-radius: 12px;
  background: linear-gradient(135deg, #FBF5E6 0%, #F2E2BD 55%, #EAD7A8 100%);
}
.fp-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
.fp-group { display: flex; flex-direction: column; gap: 8px; }
.fp-head {
  margin: 0; text-align: center;
  font-family: 'Space Grotesk', sans-serif; font-weight: 500; font-size: 10px;
  letter-spacing: 0.22em; text-transform: uppercase; color: ${LAB.inkMuted};
}
.fp-pick .well img { width: 22px; height: 22px; object-fit: contain; }
.fp-pick .tx { flex: 1 1 auto; }
.fp-aside {
  flex: 0 0 auto; font-family: 'Cinzel', serif; font-weight: 700; font-size: 14px; color: ${LAB.ink};
}
.fp-chev { flex: 0 0 auto; width: 16px; height: 16px; color: ${LAB.goldInk}; transition: transform 180ms ease; }
.fp-item.on .fp-pick { border-color: ${LAB.goldInk}; }
.fp-item.on .fp-chev { transform: rotate(180deg); }
.fp-item.soon .fp-pick { opacity: .6; }
.fp-desc {
  margin: 0; overflow: hidden; padding: 8px 12px 0 56px;
  font-family: 'Space Grotesk', sans-serif; font-size: 14px; line-height: 1.45; color: ${LAB.inkBody};
}
.fp-foot {
  margin: 4px 0 0; text-align: center;
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 12px; line-height: 1.5;
  letter-spacing: 0.02em; text-transform: uppercase; color: ${LAB.inkSoft};
}
.fp-panel .hf-cta:focus-visible { outline: 2px solid ${LAPIS.edge}; outline-offset: 2px; }
.fp-pick { border-radius: ${PACK_R.tile}px; }
`;

// Vložený RAZ do dokumentu (`lib/styleOnce.ts`), obrazovky si ho len zapnú cez `useSheets` / `<Sheets>`.
export const SHEET_PANEL = sheet('panel', SHEET_RANK.panel, FLOW_PANEL_CSS);
