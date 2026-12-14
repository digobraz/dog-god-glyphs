import { useEffect, useRef, useState } from 'react';
import { flagUrl } from '@/lib/flagUrl';
import { createPortal } from 'react-dom';
import { useLang } from '@/i18n/LanguageContext';
import { WEB_LANGS } from '@/pages/appWeb/langs';
import { LAPIS, PICK_INK, pickTintCSS } from '@/components/pack/navGoldSkin';
import { PACK_VEIL } from '@/components/pack/packTheme';

type LangCode = 'en' | 'sk' | string;

type LangEntry = {
  code: string;        // 3-letter display code (ENG/SVK/CZE…)
  label: LangCode;     // app-level code stored in localStorage ('en'/'sk')
  countries: string[]; // ISO 3166-1 alpha-2 codes pre flagcdn; viaceré = vertical-slice composite
  enabled: boolean;
};

// 18 jazykov — poradie matchuje vizuálne 2-col layout (left=world, right=EU+neighbors).
// Data array číta column-by-column (left celý zhora-dolu, potom right) — funguje s
// `grid-auto-flow: column` + `grid-template-rows: repeat(9, auto)`.
const LANGS: LangEntry[] = [
  // ── LEFT column (world / Asian / global) ──
  { code: 'ENG', label: 'en',  countries: ['gb', 'us', 'ca'], enabled: true  },
  { code: 'ESP', label: 'esp', countries: ['es', 'mx', 'ar'], enabled: true  },
  { code: 'PRT', label: 'prt', countries: ['pt', 'br'],       enabled: true  },
  { code: 'CHN', label: 'chn', countries: ['cn'],             enabled: true  },
  { code: 'JPN', label: 'jpn', countries: ['jp'],             enabled: true  },
  { code: 'IND', label: 'ind', countries: ['in'],             enabled: true  },
  { code: 'ARA', label: 'ara', countries: ['sa', 'ae', 'eg'], enabled: true  },
  { code: 'RUS', label: 'rus', countries: ['ru'],             enabled: true  },
  { code: 'KOR', label: 'kor', countries: ['kr'],             enabled: true  },
  // ── RIGHT column (EU + neighbors) ──
  { code: 'SVK', label: 'sk',  countries: ['sk'],             enabled: true  },
  { code: 'CZE', label: 'cs',  countries: ['cz'],             enabled: true  },
  { code: 'DEU', label: 'deu', countries: ['de'],             enabled: true  },
  { code: 'NLD', label: 'nld', countries: ['nl'],             enabled: true  },
  { code: 'FRA', label: 'fra', countries: ['fr'],             enabled: true  },
  { code: 'ITA', label: 'ita', countries: ['it'],             enabled: true  },
  { code: 'POL', label: 'pol', countries: ['pl'],             enabled: true  },
  { code: 'UKR', label: 'ukr', countries: ['ua'],             enabled: true  },
  { code: 'TUR', label: 'tur', countries: ['tr'],             enabled: true  },
];

/** Meno jazyka v jazyku samom — jeden zdroj s webom (`WEB_LANGS`), aby popup hovoril tak ako hlavička webu. */
const NAME: Record<string, string> = Object.fromEntries(WEB_LANGS.map((w) => [w.code, w.name]));

/** JEDNA vlajka (14. 12. 2026, Matej: pilulka a popup *„nie sú v brande“*). Pruhy troch štátov v pilulke
 *  vyzerali ako rozmazaný šum — web (`WebTop`) nesie jednu vlajku, výber jazyka teraz tiež. */
function Flag({ countries }: { countries: string[] }) {
  return <img className="lang-flag" src={flagUrl(countries[0], 40)} alt="" aria-hidden="true" width={22} height={15} />;
}

/**
 * variant:
 *  - 'nav' (default): light pill-nav usage (GodsGrid). Black trigger, panel binds
 *    left:0/right:0 to fixed-width nav ancestor.
 *  - 'flow': dark-bg heroglyph flow (PageTopBar). Papyrus-cream trigger, panel is
 *    self-anchored to the trigger's right edge with its own width (drops down-left).
 */
export default function LanguagePicker({ variant = 'nav' }: { variant?: 'nav' | 'flow' | 'settings' } = {}) {
  const [open, setOpen] = useState(false);
  const { lang, setLang } = useLang();
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    // 'flow' = modal s backdropom → zatvára sa klikom na scrim, nie outside-detekciou.
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (variant === 'flow' || variant === 'settings') return;
      const target = e.target as Node;
      if (wrapRef.current && !wrapRef.current.contains(target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('touchstart', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('touchstart', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, variant]);

  const current = LANGS.find(l => l.label === lang) ?? LANGS[0];

  const pick = (entry: LangEntry) => {
    if (!entry.enabled) return;
    setLang(entry.label); // context zapíše do localStorage + re-renderuje appku
    setOpen(false);
  };

  const grid = (
    <div className="lang-grid">
      {LANGS.map(entry => {
        const isActive = entry.label === lang;
        const cls = `lang-btn${isActive ? ' is-active' : ''}${entry.enabled ? '' : ' is-disabled'}`;
        return (
          <button
            key={entry.code}
            type="button"
            className={cls}
            role="option"
            aria-selected={isActive}
            aria-disabled={!entry.enabled}
            onClick={() => pick(entry)}
          >
            <Flag countries={entry.countries} />
            <span className="lang-btn__name">{NAME[entry.label] ?? entry.code}</span>
          </button>
        );
      })}
    </div>
  );

  const variantClass = variant === 'flow' ? ' lang-picker--flow' : variant === 'settings' ? ' lang-picker--settings' : '';

  return (
    <div className={`lang-picker${variantClass}`} ref={wrapRef}>
      <button
        type="button"
        className="lang-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Language: ${NAME[current.label] ?? current.code}`}
        onClick={() => setOpen(o => !o)}
      >
        <Flag countries={current.countries} />
        <span className="lang-trigger__code">{current.code.slice(0, 2)}</span>
        <svg className={`lang-trigger__chev${open ? ' is-open' : ''}`} width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true">
          <path d="M1 1 L5 5 L9 1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {/* nav variant = dropdown anchored to nav pill */}
      {open && variant === 'nav' && (
        <div className="lang-panel" role="listbox">{grid}</div>
      )}

      {/* flow + settings variants = centered modal popup with scrim (portaled to body
          so it escapes the local stacking context — fixes "opens under block" / clipping). */}
      {open && (variant === 'flow' || variant === 'settings') && createPortal(
        <div className="lang-modal-root">
          <div className="lang-modal-backdrop" onClick={() => setOpen(false)} />
          <div className="lang-modal" role="listbox" aria-modal="true">{grid}</div>
        </div>,
        document.body,
      )}

      {/* ŠAT PAPYRUS 3D (14. 12. 2026, Matej: *„pils s vlajkou hore ako aj popup nie je v brande… tu aj na celom webe“*).
          Pilulka = papyrusová doštička s atramentovým obrysom a zlatou perou (ako bublina AINUBISA na bráne),
          vlajka + dve písmená + šípka v atramente (predtým krémová šípka na krémovom pozadí = neviditeľná).
          Popup = karta P3D, meno jazyka v jazyku samom (ako hlavička webu), výber = lapisový TINT (`pickTintCSS`),
          nie zlatá plocha. Písmo UI (Fira cez meno Space Grotesk), Cinzel/LT Museum na voľbu jazyka nepatrí. */}
      <style>{`
        .lang-picker { display: inline-flex; align-items: center; }

        .lang-trigger {
          display: inline-flex; align-items: center; gap: 6px;
          height: 36px; padding: 0 12px; box-sizing: border-box;
          border-radius: 999px; border: 2px solid #2a1608;
          background: linear-gradient(180deg, #F9F2E3, #F3E4C4);
          box-shadow: inset 0 2px 0 rgba(255,255,255,.55), 0 3px 0 #A3782B;
          color: #2a1608; cursor: pointer;
          font: 600 14px/1 'Space Grotesk', sans-serif; letter-spacing: .08em; text-transform: uppercase;
          transition: transform .07s, box-shadow .07s;
        }
        .lang-trigger:active { transform: translateY(2px); box-shadow: inset 0 2px 0 rgba(255,255,255,.55), 0 1px 0 #A3782B; }
        .lang-trigger__chev { transition: transform 180ms ease; color: #2a1608; }
        .lang-trigger__chev.is-open { transform: rotate(180deg); }

        .lang-flag {
          display: block; flex-shrink: 0; width: 22px; height: 15px; object-fit: cover;
          border-radius: 3px; box-shadow: 0 0 0 1.5px rgba(42,22,8,.55);
        }

        .lang-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          grid-template-rows: repeat(9, auto);
          grid-auto-flow: column;
          gap: 4px 8px;
        }
        .lang-btn {
          display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 44px;
          padding: 0 12px; box-sizing: border-box; text-align: start;
          border: 2px solid transparent; border-radius: 12px; background: transparent; cursor: pointer;
          font: 500 16px/1.15 'Space Grotesk', sans-serif; color: #2a1608;
          transition: background 150ms ease, border-color 150ms ease;
        }
        .lang-btn__name { min-width: 0; overflow-wrap: anywhere; }
        .lang-btn:hover:not(.is-disabled):not(.is-active) { background: rgba(163,120,43,.12); }
        .lang-btn.is-active { ${pickTintCSS(LAPIS.edge, PICK_INK.lapis)} font-weight: 600; }
        .lang-btn.is-disabled { opacity: .38; cursor: not-allowed; }

        /* Karta P3D — spoločná pre dropdown v nave aj popup v strede. */
        .lang-panel, .lang-modal {
          background: linear-gradient(180deg, #F9F2E3, #F3E4C4);
          border: 2.5px solid #2a1608; border-radius: 16px;
          box-shadow: 0 6px 0 #A3782B, 0 14px 28px rgba(0,0,0,.34);
        }

        /* Panel: position:absolute voči pozicovanému predkovi v nave.
           🔴 ŠÍRKU DIKTUJE OBSAH, NIE RODIČ (oprava 27. 8. 2026) — na /onepage je predkom
           už len trigger (64 px) a pri left:0+right:0 sa texty orezali. Kotva je PRAVÁ hrana. */
        .lang-panel {
          position: absolute; top: calc(100% + 12px); left: auto; right: 0;
          width: max-content; min-width: 100%; z-index: 110; padding: 8px;
          animation: langPanelFade 180ms ease-out;
          max-height: calc(100dvh - 80px); overflow-y: auto;
        }
        @keyframes langPanelFade { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }

        /* NAV variant (stará stena, /onepage) — pilulku tvorí samotný nav, spúšťač ostáva holý. */
        .lang-picker:not(.lang-picker--flow):not(.lang-picker--settings) .lang-trigger {
          height: auto; padding: 0; border: 0; background: none; box-shadow: none;
        }

        /* SETTINGS variant — riadok účtu v /pack: k pilulke patrí aj kód, rám ten istý. */
        .lang-picker--settings .lang-trigger { height: 34px; }

        .lang-modal-backdrop {
          position: fixed; inset: 0; z-index: 2000;
          background: ${PACK_VEIL.modal};
          -webkit-backdrop-filter: blur(2px); backdrop-filter: blur(2px);
          animation: langModalFade 160ms ease-out;
        }
        .lang-modal {
          position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
          z-index: 2001; padding: 12px; box-sizing: border-box;
          /* left:50% dáva fixovanému prvku len POLOVICU okna — bez max-content by na 360 px
             mal modal šírku 180 a mená vyliezli zo stĺpca (stráž popupov 17. 10. 2026). */
          width: max-content; max-width: min(440px, calc(100vw - 32px));
          max-height: 84dvh; overflow-y: auto;
          animation: langModalPop 200ms cubic-bezier(0.2, 0.8, 0.3, 1.15);
        }
        @keyframes langModalFade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes langModalPop {
          from { opacity: 0; transform: translate(-50%, -46%) scale(0.96); }
          to   { opacity: 1; transform: translate(-50%, -50%) scale(1); }
        }
        @media (max-width: 359px) { .lang-btn { padding: 0 8px; font-size: 14px; } }
      `}</style>
    </div>
  );
}
