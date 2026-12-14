import { Link, useLocation } from 'react-router-dom';
import { HandArrowLeftIcon as HandArrowLeft } from '@/components/pack/handArrowLeft';
import dogyptHead2026 from '@/assets/dogypt-hlava-2026.webp';
import { useT } from '@/i18n/LanguageContext';
import { PageNav } from './PageNav';
import LanguagePicker from './LanguagePicker';
import { NEW_HEROFLOW } from '@/lib/flowMode';
import { isKrst, KRST_SUMMARY } from '@/lib/krstFlag';

/**
 * JAZYK LEN NA ZAČIATKU NOVÉHO FLOWU (Matej 25. 9. 2026: *„jazyk by som dal preč
 * po 2. kroku"* → *„jazyk ok"*). Jazyk sa vyberá na fotke a mene; ďalej ho človek
 * mení len omylom a hlavička bez vlajky je pokojnejšia. Starý (LIVE) flow nemení.
 */
const LANG_STEPS = ['/heroglyph/photo', '/heroglyph/name'];
// Vstup (/join): jazyk len na prvom kroku `hello` — na webe je to prvá obrazovka, v appke ho vybral na bráne
// (Matej 14. 12. 2026: kroky bez jazyka, šípka späť ostáva).
function langHiddenAt(path: string): boolean {
  if (path.startsWith('/join/')) return path !== '/join/hello';
  if (!NEW_HEROFLOW) return false;
  const inFlow = path.startsWith('/heroglyph/') || path === '/checkout';
  return inFlow && !LANG_STEPS.includes(path);
}

interface PageTopBarProps {
  /**
   * Vision / About / Codex layout: logo + PageNav.
   * Row on mobile (logo + hamburger), column on desktop (logo above nav).
   * When false (default): plain centered logo, used by heroglyph flow screens.
   */
  withNav?: boolean;
  /** Show back-arrow on left. Heroglyph flow screens pass step-specific handler. */
  onBack?: () => void;
  /** Aria label for back button. */
  backAriaLabel?: string;
  /**
   * Šípka späť z hand-drawn setu namiesto lucide (Matej 23. 9. 2026:
   * „šípku treba dať brandovú").
   *
   * ⚠️ PREČO PRÍZNAK A NIE VÝMENA VŠADE. `PageTopBar` je LOCKED komponent,
   * ktorý nosí aj ostrý web — výmena ikonky by šla von pri najbližšom deployi
   * a do FLIPu sa LIVE nedotýkame. Nový vstup si ju preto pýta, zvyšok ostáva.
   * Po FLIPe sa príznak zruší a brandová šípka bude jediná.
   */
  brandBack?: boolean;
}

/**
 * DOGYPT canonical top-bar.
 * Mobile pt = 15px (LOCKED 2026-05-26). Logo 2026 = hlava (dogypt-hlava-2026.webp): mobile h-10, desktop h-11.
 * Every new page that needs a top logo MUST use this component.
 */
export function PageTopBar({
  withNav = false,
  onBack,
  backAriaLabel,
  brandBack = false,
}: PageTopBarProps) {
  const t = useT();
  const path = useLocation().pathname;
  const hideLang = langHiddenAt(path);
  // KRST = HLAVIČKA AKO VSTUP (14. 12. 2026, Matej: *„tú istú úpravu urobme aj na krste — preč logo a šípka do stredu,
  // logo bude len na bráne a v dnešnom sumári“*). Len šípka v strede, bez loga a vlajky; `data-flow-topbar` = podľa
  // nej sa kladie progresbar (flowRedress). Sumár (KRST_SUMMARY) ostáva s logom.
  const krstBar = !withNav && path.startsWith('/heroglyph/') && path !== KRST_SUMMARY && isKrst();
  const backLabel = backAriaLabel ?? t('nav.aria.back');
  const logo = (
    <>
      {/* logo 2026 = len HLAVA, bez nápisu a bez bloku appky — Matej 24. 11. 2026 (staré zlaté logo a silueta odstránené 25. 11.) */}
      <img src={dogyptHead2026} alt="DOGYPT" width={202} height={192} className="h-10 w-auto object-contain md:hidden" />
      <img src={dogyptHead2026} alt="DOGYPT" width={202} height={192} className="hidden md:block md:h-11 w-auto object-contain" />
    </>
  );

  if (withNav) {
    return (
      <div
        className="flex-shrink-0 relative flex flex-col items-center justify-center gap-1 md:gap-0 px-5 md:px-0 pb-1 md:pb-2 pt-[15px] md:pt-[25px]"
        style={{ zIndex: 2, marginTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <Link to="/" aria-label="WALL" className="flex-shrink-0 md:mb-1">
          {logo}
        </Link>
        <PageNav />
      </div>
    );
  }

  if (krstBar) {
    return (
      <div data-flow-topbar className="flex-shrink-0 flex justify-center" style={{ marginTop: 'env(safe-area-inset-top, 0px)', padding: '12px 16px 8px', minHeight: 64 }}>
        {onBack && (
          <button
            type="button" onClick={onBack} aria-label={backLabel}
            className="flex items-center justify-center rounded-full active:translate-y-[2px]"
            style={{ width: 44, height: 44, border: '2.5px solid #2a1608', background: 'linear-gradient(180deg,#fff,#F3E4C4)', color: '#2a1608',
              boxShadow: 'inset 0 2px 0 rgba(255,255,255,.55), 0 3px 0 #A3782B', transition: 'transform .07s' }}
          >
            <HandArrowLeft size={20} />
          </button>
        )}
      </div>
    );
  }

  return (
    // Výrez telefónu (appka, PWA na ploche): MARGIN, nie padding — šípka a jazyk sú `absolute`
    // od hornej hrany paddingu, padding by ich nechal pod hodinami. V prehliadači je inset 0.
    <div className="flex-shrink-0 flex items-center justify-center relative pt-[15px] pb-2 px-4 md:pt-[25px]" style={{ marginTop: 'env(safe-area-inset-top, 0px)' }}>
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          className={brandBack
            ? 'absolute left-4 top-[12px] md:top-[20px] flex items-center justify-center w-10 h-10 rounded-full transition-colors hover:bg-[rgba(201,154,63,0.14)]'
            : 'absolute left-4 top-[15px] p-2 text-foreground/60 hover:text-foreground transition-colors'}
          // Brandová šípka má OBRYS V KRÚŽKU (Matej 26. 9.: *„šípka dozadu nemá
          // lemovanie — dorob obrys v krúžku a tieto isté šípky daj aj do
          // obrazoviek pred touto"*). Ten istý krúžok nosí pokladňa (`.co-back`).
          style={brandBack ? { border: '1.5px solid rgba(120, 86, 26, 0.55)', color: '#3C2A0E' } : undefined}
        >
          <HandArrowLeft size={20} />
        </button>
      )}
      {logo}

      {/* Language picker — top-right (mirrors the back-arrow), off the edge. Whole flow
          inherits it (every flow screen uses this plain PageTopBar). */}
      {!hideLang && (
        <div className="absolute right-5 top-[12px] md:top-[20px]">
          <LanguagePicker variant="flow" />
        </div>
      )}
    </div>
  );
}
