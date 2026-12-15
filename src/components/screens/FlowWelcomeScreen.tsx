import { lazy, Suspense, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useDogyptStore } from '@/store/dogyptStore';
import { isKrst } from '@/lib/krst';
import { readSvorka } from '@/lib/flowSvorka';
import { readDevSeed } from '@/lib/devSeed';
import { KrstReel, type ReelOwnDog } from '@/components/screens/KrstReel';

// ════════════════════════════════════════════════════════════════════════════
// /heroglyph/welcome — rozdelené 15. 12. 2026 (krst test v iPhone: „extrémne to seká a je pomalé“)
// ────────────────────────────────────────────────────────────────────────────
// Celá obrazovka (`FlowWelcomeFull.tsx`, pôvodný obsah tohto súboru) ťahá certifikát, share kartu, pipeline po platbe a
// trikrát sťahovala celú stenu psov — a v KRSTE z nej bolo použité len `KrstReel`. Krst teraz ide cez malú vetvu:
// len kotúč, žiadne vedľajšie dotazy, žiadne prekresľovanie od časovačov starej obrazovky. Zvyšok (platba, `?session_id`,
// náhľad bez psa) beží ďalej cez `FlowWelcomeFull`, načítanú lenivo.
// ════════════════════════════════════════════════════════════════════════════
const Full = lazy(() => import('@/components/screens/FlowWelcomeFull').then((m) => ({ default: m.FlowWelcomeFull })));

/** Psi krstu: číslo zo zápisu (`guestNumbers`) sa dopĺňa reaktívne, keď server odpovie. */
function KrstWelcome() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const free = params.has('free');
  const guestIds = useDogyptStore((s) => s.guestIds);
  const guestNumbers = useDogyptStore((s) => s.guestNumbers);
  const dogs = useMemo(() => {
    // DEV náhľad (`?dev=1`, storyboard): prázdny store = vzorový Hektor s fotkou a odkazom.
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('dev') === '1' && !useDogyptStore.getState().dogName) {
      const st = useDogyptStore.getState();
      st.setDogName('HEKTHOR'); st.setDogPhotoUrl('/images/hektor-grid.webp'); st.setSelection('dogMessage', 'Ty si dôvod, prečo každé ráno vstávam s úsmevom.');
    }
    const seed = import.meta.env.DEV ? readDevSeed() : null;
    const base = seed?.packNumber ?? 73;
    const DEV_NAMES = ['ALBA', 'BENO', 'CIRA', 'DUNO', 'EMA', 'FLÓRA'];
    return readSvorka().map((d, i): ReelOwnDog => ({
      id: d.flowId,
      name: d.dogName || (seed ? DEV_NAMES[(i - 1 + DEV_NAMES.length) % DEV_NAMES.length] : ''),
      photo: d.photo || '',
      n: free ? (guestNumbers[guestIds[d.flowId]] ?? null) : base + i,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [free, guestIds, guestNumbers]);

  // Bez psa nie je čo ukázať — stavy „prázdne“ rieši pôvodná obrazovka.
  if (!dogs.some((d) => d.name)) return <Suspense fallback={null}><Full /></Suspense>;
  return <KrstReel dogs={dogs} onNext={() => navigate('/heroglyph/ziskal')} onFail={() => navigate('/heroglyph/reveal', { replace: true })} />;
}

export function FlowWelcomeScreen() {
  const [params] = useSearchParams();
  if (isKrst() && !params.get('session_id')) return <KrstWelcome />;
  return <Suspense fallback={null}><Full /></Suspense>;
}
