import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDogyptStore } from '@/store/dogyptStore';
import { FLOW_FIRST_STEP } from '@/lib/flowMode';
import { isKrst, KRST_START } from '@/lib/krst';

// Route guard — chráni flow screeny pred deep-linkom / refresh uprostred flow.
// Store nepersistuje buyer dáta (partialize len selectedTier+selectedAmount),
// takže refresh uprostred flow vyprázdni store a screen by sa vykreslil rozbitý.
// Vzor pozri v PaymentScreen.tsx (~riadky 48-55).
//
// ⚠️ NEVOLAJ HO NA PRVOM KROKU FLOW. Guard stojí na `dogName`, a od 28. 8. 2026 je
// prvým krokom fotka — teda obrazovka, ktorá beží ešte PRED menom. PhotoScreen ho
// preto zámerne nemá; keby ho mal, každý príchod by skončil presmerovaním na
// /heroglyph a flow by sa nedal ani začať.
// `enabled: false` guard vypne (obrazovka je v danom režime PRVÝM krokom, takže
// meno ešte nemôže existovať). Hook sa musí volať vždy — vypína sa parametrom,
// nie podmieneným volaním.
export function useFlowGuard(enabled = true): boolean {
  const navigate = useNavigate();
  const dogName = useDogyptStore((s) => s.dogName);

  useEffect(() => {
    // DEV: `?dev=1` doplní HEKTHORA a pustí rovno na krok (náhľad pre Mateja, 27. 9. 2026).
    //      V produkčnom builde `import.meta.env.DEV` je false a vetva vypadne.
    if (import.meta.env.DEV && enabled && !dogName && new URLSearchParams(window.location.search).has('dev')) {
      useDogyptStore.getState().setDogName('HEKTHOR');
      return;
    }
    if (enabled && !dogName) {
      // KRST: stratený store (zatvorená appka) → späť na úvod krstu, ten psov zo Vstupu načíta znova.
      navigate(isKrst() ? KRST_START : FLOW_FIRST_STEP, { replace: true });
    }
  }, [enabled, dogName, navigate]);

  return enabled ? !!dogName : true;
}
