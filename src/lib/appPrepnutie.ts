// ── KEDY SA APPKA SMIE PREPNÚŤ NA NOVÚ VERZIU (26. 12. 2026) ────────────────────
// Prepnutie = nové načítanie appky, čiže všetko, čo je len na obrazovke, zmizne. Od 28. 10. sa zapínalo pri každom
// odchode z appky, „lebo reload vtedy nikoho neruší“. Lenže pri vstupe odchádza každý: do Fotiek po obrázok, do pošty
// po kód. Oboch ľudí, ktorí po 22. 12. prišli z App Store cez starý balík, to vrátilo na začiatok: jedného po 94 s
// uprostred dátumu, druhého po dvoch minútach s hotovou fotkou a rozpísaným e-mailom. Krst nedokončil ani jeden.
//
// Pravidlo: rozrobené = neprepínaj. Verzia počká na ďalší odchod, najneskôr na ďalší štart appky (`appUpdate.ts`).
// Bez závislostí: číta to len `appUpdate.ts` a test.

/** Vstup, krst, prihlásenie kódom a platba: rozpísané nie je na serveri celé (alebo človek čaká na kód v pošte). */
const ROZROBENE_CESTY = /^\/(join|heroglyph|login|checkout|payment|welcome)(\/|$)/;

/** Ako dlho po otvorení výberu fotky či súboru sa neprepína. Na Androide je výber iná appka, teda „odchod do pozadia“. */
const VYBER_MS = 10 * 60_000;
let vyberAt = -Infinity;

/** Každý výber súboru v appke je `<input type="file">` a jeho ťuk (aj z kódu cez `.click()`) prejde dokumentom. */
export function sledujVyberSuboru(): void {
  document.addEventListener('click', (e) => {
    if (e.target instanceof HTMLInputElement && e.target.type === 'file') vyberAt = Date.now();
  }, true);
}

/** Je na obrazovke rozpísaný text? Stačí jedno neprázdne pole; hľadanie sa neráta. */
function rozpisanyText(): boolean {
  const polia = document.querySelectorAll<HTMLElement>(
    'textarea, [contenteditable="true"], input:not([type]), input[type="text"], input[type="email"], input[type="number"], input[type="tel"], input[type="url"]',
  );
  return Array.from(polia).some((p) => ('value' in p ? String((p as HTMLInputElement).value) : p.textContent ?? '').trim() !== '');
}

/** Otvorené okno alebo panel (zápis dňa, nový príspevok, platba) = človek je uprostred niečoho, aj keď ešte nič nenapísal. */
const otvoreneOkno = () => Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]'))
  .some((o) => (typeof o.checkVisibility === 'function' ? o.checkVisibility() : true));

export function mozePrepnut(): boolean {
  return !ROZROBENE_CESTY.test(window.location.pathname) && Date.now() - vyberAt >= VYBER_MS && !otvoreneOkno() && !rozpisanyText();
}
