// MARKET — odkaz na zdieľanie inzerátu `/market/:id` (13. 12. 2026). Pravidlo ako `lostUrl` v `lib/sos.ts`:
// web na DEV / *.workers.dev = vlastný origin · DEV appka (capacitor://, MODE appdev) = jej web kanál (DEV záznamy na dogypt.com nie sú)
// · LIVE web aj ostrá appka = dogypt.com.
import { APP_DEV } from '@/lib/env';

export const marketUrl = (id: string): string => {
  const o = typeof window !== 'undefined' ? window.location.origin : '';
  const http = /^https?:\/\//.test(o);
  if (http && (APP_DEV || import.meta.env.DEV || /^https:\/\/[^/]+\.workers\.dev$/.test(o))) return `${o}/market/${id}`;
  const devBase = import.meta.env.MODE === 'appdev' ? (import.meta.env.VITE_APP_UPDATE_BASE as string | undefined) : undefined;
  return `${devBase || 'https://dogypt.com'}/market/${id}`;
};
