import { useEffect } from 'react';
import { acquireScrollLock } from './useBodyScrollLock';
import { keyboardInset, keyboardOpen, markKeyboard } from '@/lib/keyboardInset';

/**
 * iOS Safari leaves a 100dvh overflow-hidden flow screen scrolled ("stuck in
 * the middle, must refresh") after the soft keyboard opens: it scrolls the
 * layout viewport to reveal the focused input and never restores it.
 *
 * This hook locks body/html scroll while a flow screen is mounted and resets
 * any residual window scroll when an input blurs or the keyboard closes.
 * Flow screens are designed not to scroll, so forcing scrollTo(0,0) is safe.
 *
 * Use on every flow screen that contains a text input / textarea.
 */
export function useFlowKeyboardFix() {
  useEffect(() => {
    // Shared refcount lock (body + html). Previously this saved/restored the
    // overflow itself, which clobbered — and got clobbered by — PageNav's two
    // locks whenever a flow screen and the nav/language overlay were mounted at
    // the same time, leaving the page permanently frozen. See useBodyScrollLock.
    const releaseLock = acquireScrollLock(true);

    // ⚠️ Návrat hore LEN keď klávesnica zmizne. Dovtedy sa volal pri KAŽDEJ zmene viewportu — aj počas písania,
    //    keď iOS sám posúva ku kurzoru — a obrazovka poskočila hore a späť (Matej 19. 11. 2026: „seká to… na
    //    mikrosekundu to vyzerá ako pokazené“). Tri ruky na jednom posune: iOS, toto a posun poľa.
    const kbOpen = () => keyboardInset() > 0;
    const resetScroll = () => { if (!kbOpen() && window.scrollY !== 0) window.scrollTo(0, 0); };
    const onFocusOut = () => window.setTimeout(resetScroll, 50);
    window.addEventListener('focusout', onFocusOut);
    window.visualViewport?.addEventListener('resize', resetScroll);

    // ── POLE SA PÍŠE PRIAMO NA OBRAZOVKE (17. 11. 2026) ─────────────────────────
    // Matej: *„po kliknutí na meno — zrušme ten popup a nechajme to klasicky, ako to býva v appkách"*.
    // iOS klávesnica nemení `dvh` ani layout viewport (viď `useKeyboardLift`), takže by pole aj dolné CTA
    // ostali POD ňou. Koľko okna klávesnica zobrala, ide do `--flow-kb`; šat vstupu (`flowP3dSkin`) o to
    // skráti obrazovku a zdvihne CTA. Kde sa okno zmenší samo (Android appka), vyjde 0 a skracovať netreba,
    // ale `kb-open` sa zapne aj tam (`keyboardOpen`), nech medailón a vedľajšie vety uvoľnia miesto otázke a poľu.
    const vv = window.visualViewport;
    const root = document.documentElement;
    // Raz za snímku a len pri skutočnej zmene: iOS hlási `resize` počas celej animácie klávesnice
    // a každý zápis premennej preskladá celú obrazovku.
    let lastKb = '';
    let kbFrame = 0;
    const syncKb = () => {
      if (!vv || kbFrame) return;
      kbFrame = window.requestAnimationFrame(() => {
        kbFrame = 0;
        // meranie proti 100dvh, nie proti innerHeight — novší iOS mení oba (lib/keyboardInset.ts)
        const v = `${keyboardInset()}px`, open = keyboardOpen();
        if (`${v}${open}` === lastKb) return;
        lastKb = `${v}${open}`;
        root.style.setProperty('--flow-kb', v);
        markKeyboard(open);
      });
    };
    // Pole do obrazu dostane `lib/vidnoPole.ts` (jeden strážca pre celú appku) — do 22. 12. 2026 to robil aj tento hook.
    syncKb();
    vv?.addEventListener('resize', syncKb);
    vv?.addEventListener('scroll', syncKb);

    return () => {
      releaseLock();
      window.removeEventListener('focusout', onFocusOut);
      window.cancelAnimationFrame(kbFrame);
      window.visualViewport?.removeEventListener('resize', resetScroll);
      vv?.removeEventListener('resize', syncKb);
      vv?.removeEventListener('scroll', syncKb);
      root.style.removeProperty('--flow-kb');
      markKeyboard(false);
    };
  }, []);
}
