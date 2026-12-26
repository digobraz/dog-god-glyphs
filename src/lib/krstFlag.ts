// PRÍZNAK KRSTU — bez závislostí (14. 12. 2026). Číta ho `PageTopBar` (hlavička celého webu), preto tu nesmie byť
// store ani supabase; zvyšok krstu je v `lib/krst.ts`, ktorý odtiaľto len reexportuje.
import { ONBOARD_V2 } from '@/lib/flowMode';

const KEY = 'dogypt-krst';

/** Beží krst? Príznak je v localStorage, aby krst prežil zatvorenie appky (pokračuje sa ním). */
export function isKrst(): boolean {
  if (!ONBOARD_V2) return false;
  // `?krst=1` = náhľad kroku krstu (storyboard) bez rozbehnutého krstu.
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('krst') === '1') return true;
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}
export function setKrst(on: boolean): void {
  try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* súkromné okno */ }
}

/** Úvod krstu. Tu, nie v `krst.ts`: karta na FEEDe naň odkazuje a nesmie so sebou ťahať celý krst. */
export const KRST_START = '/heroglyph/krst';

/** Dnešný sumár po krste — hlavička tu logo NESKRÝVA (Matej 14. 12. 2026: *„logo bude len na bráne a v dnešnom sumári“*). */
export const KRST_SUMMARY = '/heroglyph/ziskal';
