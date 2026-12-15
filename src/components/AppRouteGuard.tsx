import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { IS_APP } from '@/lib/isApp';
import { isKrst } from '@/lib/krstFlag';

// ── STRÁŽ CIEST V APPKE (19. 10. 2026) ──────────────────────────────────────────
// Appka = len /pack (+ prihlásenie a právne texty). Čokoľvek iné je web: stena, DOGMA,
// karta psa `/dog/…` — tie sa otvoria v systémovom prehliadači a appka ostane, kde bola.
// Nákup sa v appke neotvorí VÔBEC, ani v prehliadači (Apple 3.1.1): `/checkout`, `/payment`, `/entry`,
// `/welcome`, holé `/heroglyph` a z flowu pokladničné kroky `/heroglyph/stay`, `/heroglyph/vstupne` a `/heroglyph/welcome`.
// 🆕 7. 11. 2026 (registrácia zadarmo): samotný HEROFLOW `/heroglyph/<krok>` appka PUSTÍ — vytvorenie
// heroglyfu je zadarmo a končí hosťom + kódom na e-mail (`lib/appRegister.ts`), nie pokladňou.
// Tlačidlo odhalenia v appke preto nejde na `/checkout` (viď `FlowRevealScreen`).
// Odkazy na nákup `a[href^="/heroglyph"]` skrýva CSS pravidlo v index.css (ostáva); tlačidlá flowu sú
// <button>, nie <a>, takže ich nezasiahne. Táto stráž chytá zvyšok — programové `navigate()` a priame adresy.
// Na webe sa komponent nevykreslí vôbec.

// 13. 12. 2026: + `join` = nový Vstup (ONBOARD_V2). Bez neho „Vytvoriť účet“ otvoril ostrý web → 404.
const APP_PATHS = /^\/(pack|login|privacy|terms|lost|join)(\/|$|\?)/;
const PURCHASE = /^\/(checkout|payment|entry|welcome)(\/|$)|^\/heroglyph(\/?$|\/(stay|welcome|vstupne)(\/|$))/;
const FLOW = /^\/heroglyph\/[^/]+/;
// 15. 12. 2026: KRST končí na `/heroglyph/welcome?free=1&krst=1` = kotúč Siene psov (`KrstReel`), nie pokladňa.
// Stráž ho brala ako nákup a „Pokračovať“ pri odkaze vrátila človeka späť. Pustí len krst; `stay`/`vstupne` ostávajú zavreté.
const KRST_WELCOME = /^\/heroglyph\/welcome\/?$/;

function Guard() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (APP_PATHS.test(pathname) || (FLOW.test(pathname) && !PURCHASE.test(pathname))) return;
    if (KRST_WELCOME.test(pathname) && isKrst()) return;
    if (!PURCHASE.test(pathname) && pathname !== '/') {
      const url = `https://dogypt.com${pathname}${search}`;
      void import('@capacitor/browser').then(({ Browser }) => Browser.open({ url }));
    }
    // Späť tam, odkiaľ človek prišiel; keď nie je kam (studený štart na cudzej ceste), na /pack.
    if (window.history.length > 1) navigate(-1);
    else navigate('/pack', { replace: true });
  }, [pathname, search, navigate]);

  return null;
}

export function AppRouteGuard() {
  return IS_APP ? <Guard /> : null;
}
