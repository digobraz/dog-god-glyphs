// `/nasiel-som-psa` — NAŠIEL SOM PSA pre ľudí bez appky a bez účtu (14. 12. 2026, nákres obrazovka 13): QR na letáku, Google „našiel som psa“.
// Ten istý tok ako v appke (`FoundFlow`), číslo majiteľa aj tu; na konci voliteľný e-mail a pozvánka, nie brána: pomoc dostane každý.
// LIVE od 22. 12. 2026 (`FOUND_ON`). Nesmie čítať nič, čo vyžaduje session. Slovenská adresa = predvolená slovenčina (`URL_SK` v LanguageContext).
import { useEffect } from 'react';
import { FOUND_ON } from '@/lib/env';
import { ensurePackDict } from '@/i18n/LanguageContext';
import NotFound from '@/pages/NotFound';
import FoundFlow from '@/components/pack/sos/found/FoundFlow';

export default function FoundPublic() {
  useEffect(() => { void ensurePackDict(); }, []);
  if (!FOUND_ON) return <NotFound />;
  return <FoundFlow shell="web" />;
}
