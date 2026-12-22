// ── NATÍVNA APPKA (Capacitor, 19. 10. 2026) ─────────────────────────────────────
// Appka = len /pack pre členov a v appke sa NEKUPUJE (Apple 3.1.1 — nákup mimo IAP),
// plány/appka-plan-krok-po-kroku-2026-10-19.md fáza 0. Všetko, čo appka nesmie ukázať
// (ceny, pokladňa, heroflow, cookie lišta), sa pýta TU — nie vlastnou kontrolou na mieste.
//
// `window.Capacitor` vloží natívna strana pred skriptmi stránky; na webe neexistuje.
// Vyhodnotí sa raz — za behu sa to nemení.

type CapWindow = Window & { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string; PluginHeaders?: { name: string }[] } };

const cap = typeof window !== 'undefined' ? (window as CapWindow).Capacitor : undefined;

/** Beží kód v natívnej appke (iOS/Android), nie v prehliadači? */
export const IS_APP: boolean = !!cap?.isNativePlatform?.();

/** 'ios' | 'android' v appke, 'web' inde. */
export const APP_PLATFORM: string = IS_APP ? (cap?.getPlatform?.() ?? 'web') : 'web';

/** 🔴 VYPÍNAČ NÁKUPU V APPKE (22. 12. 2026). `false` = ostrá appka o platbe mlčí, aj keď modul v balíku má (1.3).
 *  Na `true` až s verziou, s ktorou ide prvé predplatné na schválenie: Apple ho chce spolu s novou verziou a dovtedy
 *  obchod nevráti ceny. Postup spustenia: `plany/zadanie-platby-appka-2026-12-22.md`. DEV appka a simulátor ho majú vždy. */
const OBCHOD_ZAPNUTY: boolean = false;

/** Má tento balík appky nákupný modul (22. 12. 2026) a je nákup zapnutý? Ten istý web beží aj v starších balíkoch, ktoré ho
 *  nemajú, a tam musí appka o platbe mlčať ako doteraz (Apple 3.1.1). Preto rozhoduje natívna strana, nie verzia webu. */
export const HAS_STORE: boolean = IS_APP && (OBCHOD_ZAPNUTY || import.meta.env.DEV || import.meta.env.MODE === 'appdev')
  && !!cap?.PluginHeaders?.some((h) => h.name === 'NativePurchases');
