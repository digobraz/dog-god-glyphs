// ── ČLOVEK VŽDY VIDÍ, ČO PÍŠE — jeden strážca pre celú appku aj web (22. 12. 2026) ───────────────────
// Matej 22. 12.: *„keď zapisujem deň a kliknem míľnik a mám písať… nevidím čo píšem! oprav toto a aj každú takúto
// možnosť skontroluj, aby človek vždy videl čo píše“*.
//
// Klávesnica iPhonu nemení `dvh` ani okno (Capacitor `resize:'none'`), len ho prekryje. Zdvih mali štyri obrazovky,
// ostatné formuláre nič. A kto pole kontroloval, meral ho proti OKNU — pole schované za tlačidlom ZAPÍSAŤ
// (orezané telom šuplíka) vyzeralo ako viditeľné. Tu sa meria to, čo naozaj vidí oko: viditeľná časť okna
// ∩ všetci rodičia, ktorí orezávajú, ∩ nič neleží na poli.
//
// Kedy: po ťuknutí do poľa, keď klávesnica DOSADNE (nie počas jej animácie — tri ruky na jednom posune sekali,
// 19. 11. 2026) a pri písaní. Keď pole vidno, nerobí nič. Keď nie: 1. roluje najbližší rolovateľný rodič,
// potom vonkajšie · 2. keď niet kam rolovať, pridá dole dočasný priestor · 3. pevné okno bez rolovania posunie hore.
// Po zatvorení klávesnice všetko vráti. Nový formulár preto NIČ nepotrebuje.
// `--kb` na <html> = koľko px obrazovky berie klávesnica (PackPopup sa ňou skracuje sám).
// ANDROID APPKA je iná (23. 12. 2026, zmerané v emulátore so skutočnou klávesnicou): klávesnica okno ZMENŠÍ a `--kb` ostane 0.
// Okno sa skráti 0,1 až 1,5 s po ťuku, teda často až po kontrole z `focusin`, a keď človek klávesnicu zavrie a ťukne do toho
// istého poľa znova, `focusin` ani nepríde. Preto sa pole kontroluje aj pri zmene výšky okna. Kto posúva: celú stránku si Android
// doroluje sám (my počkáme, naraz s ním pole preletelo o 500 px hore a späť), pole v šuplíku s vlastným rolovaním nechá schované
// (míľnik) → tam zasiahneme hneď.
// Stráž: `npm run check:klavesnica`.
import { keyboardInset } from '@/lib/keyboardInset';

const AIR = 12;        // vzduch okolo poľa
const SETTLE_MS = 140; // ticho po poslednej zmene okna = klávesnica dosadla
const NATIVE_MS = 600; // Android appka, roluje celá stránka: pole posunie systém sám do 0,25–0,45 s po skrátení okna, my sme len poistka
const NOT_TEXT = /^(checkbox|radio|file|button|submit|reset|range|color|image|hidden|date|time|month|week|datetime-local)$/;

type Band = { top: number; bottom: number };
type Undo = () => void;

function isField(el: EventTarget | null): el is HTMLElement {
  if (!(el instanceof HTMLElement) || el.getAttribute('aria-hidden') === 'true') return false;
  if (el instanceof HTMLInputElement) return !NOT_TEXT.test(el.type) && !el.readOnly && !el.disabled;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  return el.isContentEditable;
}

const viewBand = (): Band => {
  const vv = window.visualViewport;
  const top = vv?.offsetTop ?? 0;
  return { top, bottom: Math.min(top + (vv?.height ?? window.innerHeight), window.innerHeight) };
};
const cut = (a: Band, b: Band): Band => ({ top: Math.max(a.top, b.top), bottom: Math.min(a.bottom, b.bottom) });

/** Čo musí byť vidno: celé pole, pri poli vyššom než voľné miesto riadok s kurzorom. */
function target(el: HTMLElement, free: number): Band {
  const r = el.getBoundingClientRect();
  if (r.height + 2 * AIR <= free) return { top: r.top - AIR, bottom: r.bottom + AIR };
  const line = parseFloat(getComputedStyle(el).lineHeight) || 24;
  let y = r.top;
  if (el instanceof HTMLTextAreaElement) {
    const part = el.value.length ? (el.selectionEnd ?? el.value.length) / el.value.length : 0;
    y = r.top + part * el.scrollHeight - el.scrollTop;
  }
  y = Math.max(r.top, Math.min(r.bottom - line, y - line / 2));
  return { top: y - AIR, bottom: y + line + AIR };
}

/** Rodičia poľa zdola hore: kto orezáva, kto roluje, a pevný rodič, na ktorom cesta končí. */
function chain(el: HTMLElement) {
  const clips: HTMLElement[] = [], scrolls: HTMLElement[] = [];
  let fixed: HTMLElement | null = null;
  for (let n = el.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
    const c = getComputedStyle(n);
    if (/(auto|scroll|hidden|clip)/.test(c.overflowY)) clips.push(n);
    if (/(auto|scroll)/.test(c.overflowY)) scrolls.push(n);
    if (c.position === 'fixed') { fixed = n; break; }
  }
  return { clips, scrolls, fixed };
}

/** Čo cudzie leží na poli (lepiaca hlavička, tlačidlo dole)? `null` = nič.
 *  Ikonka či počítadlo V POLI prekážka nie je. Tlačidlo v tom istom bloku áno: do 23. 12. 2026 sa rátalo medzi ikonky a pri registrácii
 *  na webe v malom telefóne (375×667) ležalo POKRAČOVAŤ na poli s e-mailom, vidno bolo 10 zo 48 px. */
function obstacle(el: HTMLElement, t: Band): DOMRect | null {
  const r = el.getBoundingClientRect();
  const x = Math.max(1, Math.min(window.innerWidth - 1, r.left + r.width / 2));
  for (const y of [t.top + AIR + 3, t.bottom - AIR - 3]) {
    const hit = document.elementFromPoint(x, y);
    if (!hit || hit === el || el.contains(hit) || hit.contains(el) || hit.closest('label')?.contains(el)) continue;
    if (el.parentElement?.contains(hit)) {
      let own: Element = hit; // celý prvok vedľa poľa, nie len slovo v tlačidle
      while (own.parentElement && !own.parentElement.contains(el)) own = own.parentElement;
      const o = own.getBoundingClientRect();
      if (o.top >= r.top - 4 && o.bottom <= r.bottom + 4) continue;
    }
    return hit.getBoundingClientRect();
  }
  return null;
}

/** Vidí človek pole, do ktorého píše? */
export function poleVidno(el: HTMLElement): boolean {
  const band = chain(el).clips.reduce<Band>((b, c) => cut(b, c.getBoundingClientRect()), viewBand());
  const t = target(el, band.bottom - band.top);
  return t.top + AIR >= band.top - 1 && t.bottom - AIR <= band.bottom + 1 && !obstacle(el, t);
}

const undo: Undo[] = [];
const padded = new Map<HTMLElement, number>();

function addRoom(box: HTMLElement, px: number) {
  const have = padded.get(box);
  if (have === undefined) { const old = box.style.paddingBottom; undo.push(() => { box.style.paddingBottom = old; }); }
  const base = have ?? (parseFloat(getComputedStyle(box).paddingBottom) || 0);
  padded.set(box, base + px);
  box.style.setProperty('padding-bottom', `${base + px}px`, 'important');
}
let lifted: { el: HTMLElement; px: number } | null = null;
function lift(box: HTMLElement, px: number) {
  if (lifted && lifted.el !== box) return;
  if (!lifted) { const old = box.style.translate; undo.push(() => { box.style.translate = old; lifted = null; }); }
  lifted = { el: box, px: (lifted?.px ?? 0) + px };
  box.style.translate = `0 ${-lifted.px}px`;
}
function restore() {
  while (undo.length) undo.pop()!();
  padded.clear();
}

function scrollMore(box: HTMLElement, delta: number, smooth: boolean): number {
  const max = box.scrollHeight - box.clientHeight;
  const to = Math.max(0, Math.min(max, box.scrollTop + delta));
  const done = to - box.scrollTop;
  if (Math.abs(done) >= 1) box.scrollTo({ top: to, behavior: smooth ? 'smooth' : 'instant' }); // `auto` by na <html> prevzalo plynulé rolovanie z index.css
  return delta - done;
}

function show(el: HTMLElement, smooth: boolean) {
  const { clips, scrolls, fixed } = chain(el);
  const view = viewBand();
  const page = document.scrollingElement as HTMLElement;
  const boxes = fixed ? scrolls : [...scrolls, page];
  // Pás, do ktorého pole smeruje: viditeľné okno bez orezu; keď z orezu nič neostalo, aspoň viditeľné okno.
  let band = clips.reduce<Band>((b, c) => cut(b, c.getBoundingClientRect()), view);
  const fieldH = Math.min(el.getBoundingClientRect().height + 2 * AIR, 72);
  if (band.bottom - band.top < fieldH) band = view;
  const okno = band; // bez prekážok — pevné okno sa dvíha aj s nimi
  const cover = obstacle(el, target(el, band.bottom - band.top));
  if (cover) { // voľné miesto končí pri prekážke: pole patrí medzi hlavičku a tlačidlo, nie do stredu okna
    const b = cover.top + cover.bottom > band.top + band.bottom ? { top: band.top, bottom: Math.min(band.bottom, cover.top) } : { top: Math.max(band.top, cover.bottom), bottom: band.bottom };
    if (b.bottom - b.top >= fieldH) band = b;
  }
  const t = target(el, band.bottom - band.top);
  let rest = (t.top + t.bottom) / 2 - (band.top + band.bottom) / 2; // do stredu pása: okolo ostane otázka aj tlačidlo
  boxes.forEach((box, i) => {
    if (Math.abs(rest) < 1) return;
    // Posledný rodič nemá kam rolovať a pole by ostalo pod klávesnicou → priestor dole vopred, nech je to jeden plynulý posun.
    const free = box.scrollHeight - box.clientHeight - box.scrollTop;
    if (i === boxes.length - 1 && keyboardInset() > 0 && rest > free && t.bottom - free > band.bottom) {
      addRoom(box === page ? document.body : box, rest - Math.max(0, free));
    }
    rest = scrollMore(box, rest, smooth);
  });
  if (!boxes.length && fixed && keyboardInset() > 0 && t.bottom > okno.bottom) lift(fixed, t.bottom - okno.bottom);
}

/** Zavolaj raz pri štarte (main.tsx). */
export function startVidnoPole() {
  const vv = window.visualViewport;
  if (!vv || !window.matchMedia?.('(pointer: coarse)').matches) return; // počítač s myšou nemá klávesnicu na obraze
  let field: HTMLElement | null = null;
  let timer = 0, tries = 0, kb = 0, frame = 0, win = window.innerHeight, lastTop = NaN;
  let system = false; // Android appka a roluje celá stránka: pole posúva systém

  const check = () => {
    if (!field?.isConnected || document.activeElement !== field) return;
    if (poleVidno(field) || tries >= 3) return;
    if (system) { // hýbe sa ešte? Nechaj ho dokončiť.
      const top = Math.round(field.getBoundingClientRect().top);
      if (top !== lastTop) { lastTop = top; timer = window.setTimeout(check, 100); return; }
    }
    show(field, tries === 0 && kb > 0); // Android naraz, nie plynule: plynulý posun sa v prekresľovaní okna stratil a pole bolo 0,8 s schované
    tries += 1;
    timer = window.setTimeout(check, 420); // plynulý posun dobehol — over výsledok, prípadne dorovnaj naraz
  };
  const plan = (ms: number) => { window.clearTimeout(timer); lastTop = NaN; timer = window.setTimeout(check, ms); };

  const onView = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const now = keyboardInset(), h = window.innerHeight, resized = h !== win;
      win = h;
      if (now === kb) { // Android appka: zmenilo sa len okno
        if (!resized || !field) return;
        const c = chain(field);
        system = !c.fixed && !c.scrolls.length;
        tries = 0;
        plan(system ? NATIVE_MS : SETTLE_MS);
        return;
      }
      kb = now;
      system = false;
      document.documentElement.style.setProperty('--kb', `${kb}px`);
      tries = 0;
      if (kb === 0) restore();
      plan(SETTLE_MS);
    });
  };
  vv.addEventListener('resize', onView);
  vv.addEventListener('scroll', onView);
  document.addEventListener('focusin', (e) => {
    field = isField(e.target) ? e.target : null;
    if (!field) return;
    tries = 0;
    plan(kb ? SETTLE_MS : 450); // klávesnica už stojí (ďalšie pole) alebo ešte len vybieha
  });
  document.addEventListener('focusout', () => {
    window.setTimeout(() => { if (!isField(document.activeElement)) { field = null; if (keyboardInset() === 0) restore(); } }, 60);
  });
  // Pole rastie s textom alebo sa pod ním objaví ponuka — kurzor nesmie zájsť pod klávesnicu.
  document.addEventListener('input', (e) => { if (e.target === field) { tries = 0; plan(80); } });
}
