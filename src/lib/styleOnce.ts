import { useLayoutEffect } from 'react';

// ═══════════════════════════════════════════════════════════════════════════
// ŠTÝLY ZDIEĽANÉ OBRAZOVKAMI VSTUPU A KRSTU — VLOŽIŤ RAZ (15. 12. 2026)
// ────────────────────────────────────────────────────────────────────────────
// Matej 15. 12.: *„extrémne to seká“*. Každá obrazovka si pri vykreslení vkladala cez `<style>{…}</style>` stovky kB
// CSS (flowPaleSkin, patronCss, flowFullSkin, flowP3dSkin…); prechod medzi obrazovkami ich vždy zahodil a prehltol
// nanovo (parse + rebuild pravidiel + recalc). Teraz sa každý veľký literál vloží do dokumentu JEDEN RAZ ako
// `<style data-once="id">` a už sa neodstraňuje — obrazovka ho len zapne (`media` prázdne) / vypne (`media="not all"`).
//
// 🔴 KASKÁDA. Neskorší `<style>` vyhráva pri rovnakej špecificite. Dnes platí: skin (`FlowRedress`) → zdieľané
//    obrazovky → vlastné CSS obrazovky. Preto majú zdieľané štýly pevné poradie (`SHEET_RANK`) a vkladajú sa
//    ZORADENÉ pred `#root` (teda za všetky štýly v `<head>`, pred všetky `<style>` vykreslené Reactom). Vlastné CSS
//    obrazovky ostáva inline `<style>` v strome — je teda vždy až za nimi, ako doteraz.
// 🔴 NEZAPNUTÉ = VYPNUTÉ. Obrazovka dostane len tie štýly, ktoré si vypýtala (rovnako ako predtým) — nepoužité sa
//    vypínajú po commite, takže jedna obrazovka nikdy nevidí cudzie pravidlá.
// ═══════════════════════════════════════════════════════════════════════════

/** Poradie zdieľaných štýlov (menšie = skôr = slabšie). Zdroj: poradie, v akom ich obrazovky skladali do jedného `<style>`. */
export const SHEET_RANK = { redress: 0, stage: 10, pale: 10, medal: 20, intro: 25, carve: 30, glyph: 40, scroll: 50, dog: 60, topic: 70, panel: 80, patron: 90 } as const;

export type SheetDef = { readonly id: string; readonly rank: number; readonly css: string };

/** Popis zdieľaného štýlu. `id` je jedinečné; `rank` z `SHEET_RANK`. */
export const sheet = (id: string, rank: number, css: string): SheetDef => ({ id, rank, css });

type Entry = { def: SheetDef; el: HTMLStyleElement; on: boolean; users: number };
const entries = new Map<string, Entry>();
let sweepQueued = false;

function mount(def: SheetDef): Entry {
  const hit = entries.get(def.id);
  if (hit) return hit;
  const el = document.createElement('style');
  el.setAttribute('data-once', def.id);
  el.setAttribute('data-rank', String(def.rank));
  el.textContent = def.css;
  // Zoradene podľa ranku: pred prvý už vložený štýl s vyšším rankom, inak tesne pred `#root`.
  let before: Node | null = null;
  for (const o of Array.from(document.body.querySelectorAll(':scope > style[data-once]'))) {
    if (Number(o.getAttribute('data-rank')) > def.rank) { before = o; break; }
  }
  if (!before) before = document.getElementById('root') || document.body.firstChild;
  document.body.insertBefore(el, before);
  const e: Entry = { def, el, on: true, users: 0 };
  entries.set(def.id, e);
  return e;
}

function turnOn(def: SheetDef) {
  if (typeof document === 'undefined') return;
  const e = mount(def);
  if (!e.on) { e.el.removeAttribute('media'); e.on = true; }
}

/** Po commite vypne štýly, ktoré nepoužíva žiadna namontovaná obrazovka (mikroúloha = po všetkých layout efektoch). */
function sweepSoon() {
  if (sweepQueued) return;
  sweepQueued = true;
  queueMicrotask(() => {
    sweepQueued = false;
    for (const e of entries.values()) if (e.users <= 0 && e.on) { e.el.setAttribute('media', 'not all'); e.on = false; }
  });
}

/**
 * Zapne zdieľané štýly pre obrazovku. Zapnutie beží už pri renderi (štýl musí platiť pred prvým vykreslením aj pred
 * meraním v layout efektoch detí), vypnutie až po odchode obrazovky.
 */
export function useSheets(list: readonly SheetDef[]) {
  list.forEach(turnOn);
  const key = list.map((d) => d.id).join('|');
  useLayoutEffect(() => {
    list.forEach((d) => { const e = mount(d); e.users++; });
    return () => { list.forEach((d) => { const e = entries.get(d.id); if (e) e.users--; }); sweepSoon(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** `<Sheets list={[…]} />` — to isté pre komponenty, ktoré majú hook až pod podmienkou. */
export function Sheets({ list }: { list: readonly SheetDef[] }): null {
  useSheets(list);
  return null;
}
