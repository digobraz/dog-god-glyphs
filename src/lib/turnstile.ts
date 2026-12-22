// TURNSTILE — neviditeľná kontrola „nie si bot" pred registráciou a posielaním kódu (10. 12. 2026).
//
// Server: `vystupy/supabase/functions/_shared/turnstile.ts` (režim off/soft/hard). Tu len získame token.
// Token je JEDNORAZOVÝ: každé volanie edge funkcie si pýta nový (`create-checkout` aj `app-login` zvlášť).
// Nikdy neblokuje človeka: keď Cloudflare neodpovie do 8 s, vráti null a o zvyšku rozhodne server.
//
// Appka (Capacitor) beží na hostname `localhost` — ten musí byť vo widgete povolený. Kým to nie je
// overené na zariadení, server ostáva v režime soft (appka 1.2 token neposiela vôbec).

import { SUPABASE_URL, LIVE_EDGE_BASE } from '@/lib/env';

// Widget `dogypt-registracia` (Cloudflare účet dogypt@, hostnames dogypt.com + localhost, založený 10. 12. 2026).
// Site key je verejný. Secret: Keychain `dogypt-turnstile-secret` (acct dogypt) + LIVE Supabase `TURNSTILE_SECRET`.
// Proti DEV Supabase ide testovací kľúč Cloudflare (vždy prejde; DEV server má testovací secret).
// Prázdny `VITE_TURNSTILE_SITEKEY=` = vypnúť úplne.
const LIVE_SITEKEY = '0x4AAAAAAGpP7y4d32U9XFty';
const TEST_SITEKEY = '1x00000000000000000000AA';
const ENV_KEY = import.meta.env.VITE_TURNSTILE_SITEKEY as string | undefined;
const SITEKEY = ENV_KEY !== undefined ? ENV_KEY
  // ostrý projekt poznáme podľa konštanty z env.ts — id projektu smie byť v balíku len raz (stráž test-dev.sh)
  : LIVE_EDGE_BASE.startsWith(SUPABASE_URL) ? LIVE_SITEKEY : TEST_SITEKEY;
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TIMEOUT_MS = 8000;

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global { interface Window { turnstile?: TurnstileApi } }

let loading: Promise<TurnstileApi | null> | null = null;

function loadApi(): Promise<TurnstileApi | null> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loading) return loading;
  loading = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve(window.turnstile ?? null);
    s.onerror = () => { loading = null; resolve(null); };
    document.head.appendChild(s);
  });
  return loading;
}

export const turnstileOn = (): boolean => !!SITEKEY && typeof window !== 'undefined';

/** Načíta skript vopred (napr. pri vstupe na krok s e-mailom), aby token neskôr prišiel rýchlo. */
export function turnstileWarmup(): void {
  if (turnstileOn()) void loadApi();
}

/** Nový jednorazový token alebo null (vypnuté / Cloudflare neodpovedal). */
export async function turnstileToken(action: string): Promise<string | null> {
  if (!turnstileOn()) return null;
  const api = await loadApi();
  if (!api) return null;
  return new Promise((resolve) => {
    // Widget s `appearance: interaction-only` je neviditeľný; výzvu ukáže len pri podozrení.
    // Kontajner preto nie je display:none (výzva by sa nemala kde ukázať) — sedí dole v strede nad obsahom.
    const box = document.createElement('div');
    // 22. 12. 2026: 16 px od spodku sedelo políčko „Overte, že ste človek“ priamo na tlačidle POKRAČOVAŤ — teraz nad dokom.
    box.style.cssText = 'position:fixed;left:50%;bottom:calc(max(24px, env(safe-area-inset-bottom)) + 72px);transform:translateX(-50%);z-index:2147483647';
    document.body.appendChild(box);
    let id = '';
    let done = false;
    const finish = (tok: string | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { if (id) api.remove(id); } catch { /* už preč */ }
      box.remove();
      resolve(tok);
    };
    let timer = setTimeout(() => finish(null), TIMEOUT_MS);
    try {
      id = api.render(box, {
        sitekey: SITEKEY,
        action: action.replace(/[^a-z0-9_-]/gi, '_').slice(0, 32),
        appearance: 'interaction-only',
        callback: (tok: string) => finish(tok),
        'error-callback': () => finish(null),
        'expired-callback': () => finish(null),
        // Výzva na klik: človek potrebuje čas, 8 s by ho odstrihlo.
        'before-interactive-callback': () => { clearTimeout(timer); timer = setTimeout(() => finish(null), 120_000); },
      });
    } catch { finish(null); }
  });
}
