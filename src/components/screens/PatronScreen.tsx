import { useEffect, useMemo, useRef, useState } from 'react';
import { keyboardInset } from '@/lib/keyboardInset';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useDogyptStore, MAIN_DOG_ID } from '@/store/dogyptStore';
import { useFlowDogs, FlowDogHeader, FLOW_DOG_CSS } from '@/components/screens/flowDogPicker';
import { useT, useLang } from '@/i18n/LanguageContext';
import { useFlowGuard } from '@/hooks/useFlowGuard';
import { NEW_HEROFLOW } from '@/lib/flowMode';
import { PageTopBar } from '@/components/PageTopBar';
import { HeroglyphFrame } from '@/components/HeroglyphFrame';
import { FLOW_PALE_CSS, FLOW_CARVE_CSS, FLOW_GLYPH_CSS, FLOW_PICK_ON, FLOW_TITLE } from '@/components/screens/flowPaleSkin';
import { FlowMedallion, FLOW_MEDAL_CSS, useSpeakMedal } from '@/components/screens/flowMedallion';
import { Scroller, FLOW_SCROLL_CSS } from '@/components/screens/flowScroller';
import { FlowModal, FLOW_PANEL_CSS } from '@/components/screens/flowPanel';
import { LAPIS, pickTintCSS, PICK_INK } from '@/components/pack/navGoldSkin';
import { PACK_R, PACK_THEME as T, BRAND_GOLD_BTN } from '@/components/pack/packTheme';
import { LAB } from '@/lib/labTheme';
import { hekthorFace } from '@/lib/hekthorFaces';
import { HEKTHOR_GLYPH } from '@/lib/hektor';
import { localizeBreed } from '@/lib/breedDisplay';
import { HandSearch, HandCheck } from '@/components/pack/HandIcons';
import breedsData from '@/data/breeds.json';

// ════════════════════════════════════════════════════════════════════════════
// PATRÓN — plemeno, kríženec a výber patróna na JEDNEJ obrazovke (24. 9. 2026)
// ────────────────────────────────────────────────────────────────────────────
// Matej 24. 9. 2026: *„skúsme to dať do jednej obrazovky výber plemena/kríženec
// + patroni aj zápis do heroglyfu — treba dodržať mantinely obsah aj veľkosť
// heroglyfu"* + *„ikonku psa = hektor, opäť menší blok ako predchádzajúci blok"*
// + nadpis *„… potrebuje patróna"* a podtext *„vyhľadávanie podľa plemena ti vie
// pomôcť, no výber je na tebe"*.
//
// 🔑 ČO SA TÝMTO RUŠÍ: dva PODKROKY starej obrazovky `BreedPatronScreen`
//    (plemeno → NEXT → patrón). Boli to dva posuvy v jednej routе, teda dve
//    čakania na to isté rozhodnutie — a pruh postupu sa medzi nimi nehýbal,
//    takže človek nevedel, či ide dopredu. Obe polovice sa zmestia pod seba.
//    ⚠️ `BreedPatronScreen.tsx` sa NEMAŽE — LIVE vstup ide ďalej cez ňu (lock
//       „do FLIPu sa LIVE nedotýkame"). Túto routu dostane len DEV.
//
// 🔑 PLEMENO JE POMOCNÍK, NIE ZÁMOK. Odomkýna CTA výhradne patrón: vybrané
//    plemeno len predvyplní kanonickú siluetu (`breeds.json`) a prepne
//    kategóriu. Vyplýva to z Matejovej vety — *„výber je na tebe"* — a ruší to
//    starý zámok `canNext` (plemeno bolo povinné) aj políčko „nie som si istý":
//    kto plemeno nevie, nechá pole prázdne a ide na patróna. Jedno pravidlo
//    namiesto troch stavov.
//
// 🔑 ZÁPIS DO HEROGLYFU JE OKAMŽITÝ. Patrón ide do store v momente ťuknutia
//    (`setPatronSvg`), nie na CTA — `HeroglyphFrame` číta veľký stredný slot
//    práve zo store, takže silueta sa v ráme nad výberom zjaví hneď. To je celý
//    zmysel zliatia dvoch krokov do jedného: voľba a jej následok sú na jednej
//    obrazovke.
//
// ⚠️ MANTINELY (lock `PAGE_AIR` + *„nič sa tu nemení veľkosťou"*): obrazovka
//    nemá stupňovanie podľa výšky okna a rám drží tú istú šírku ako na PODSTATE
//    (78 % od 560 px, 100 % pod tým). Premerané čísla sú pri `PATRON_CSS`.
// ════════════════════════════════════════════════════════════════════════════

type Breed = { id: number; en: string; sk: string; patron: string; group: string };
type BreedsFile = { version: string; breeds: Breed[] };
const BREEDS = (breedsData as BreedsFile).breeds;

/** Desať kategórií patrónov. Názvy hovorí i18n (`heroglyph.flow.breed.cat.NN`),
 *  tu je len poradie — je to poradie súborov v `public/patrons/`. */
export const CAT_IDS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'] as const;

/**
 * Koľko siluet má ktorá kategória.
 *
 * 🔴 ČÍSLO JE MERANÉ, NIE OPÍSANÉ. Stará obrazovka mala `'08': 6` — a v
 *    `public/patrons/` leží `08-07.svg` od **27. 4. 2026** (commit `d6ccf47`
 *    „Add 08-07.svg — Splashers 7th patron icon"). Sedem siluet, šesť
 *    zobrazených: patrón bol päť mesiacov neviditeľný, hoci NA NEHO UKAZUJE
 *    kanonická silueta niektorého plemena z `breeds.json` — kto to plemeno
 *    zadal, dostal predvyplnenú siluetu, ktorá v rade nebola.
 *    Premerané 24. 9. 2026: `ls public/patrons | wc -l` = **82** kusov
 *    (9 · 11 · 7 · 8 · 7 · 8 · 10 · 7 · 6 · 9).
 * ⚠️ Ručný zoznam o obsahu priečinka zostarne ticho, preto je pod ním poistka
 *    `maxUsedIndex`: keď niekto pridá siluetu a napíše na ňu plemeno, rad ju
 *    ukáže aj bez zásahu tu. Nová silueta, na ktorú neukazuje žiadne plemeno,
 *    sa musí dopísať sem — to je jediné, čo z priečinka nevyčítame.
 */
const SVG_COUNTS: Record<string, number> = {
  '01': 9, '02': 11, '03': 7, '04': 8, '05': 7,
  '06': 8, '07': 10, '08': 7, '09': 6, '10': 9,
};

/** Najvyššie poradové číslo siluety, na ktoré v danej kategórii ukazuje plemeno. */
const maxUsedIndex: Record<string, number> = {};
for (const b of BREEDS) {
  const [cat, idx] = b.patron.split('-');
  const n = parseInt(idx, 10);
  if (cat && Number.isFinite(n)) maxUsedIndex[cat] = Math.max(maxUsedIndex[cat] ?? 0, n);
}

export const svgsFor = (cat: string): string[] => {
  const n = Math.max(SVG_COUNTS[cat] ?? 0, maxUsedIndex[cat] ?? 0);
  return Array.from({ length: n }, (_, i) => `${cat}-${String(i + 1).padStart(2, '0')}.svg`);
};

export const patronUrl = (svg: string) => `/patrons/${svg}`;

/** Plemená na hľadanie. Kanonické meno je EN — do store ide ono, nie preklad. */
const ALL_BREEDS: { name: string; cat: string; patron: string }[] = BREEDS
  .map((b) => ({ name: b.en, cat: b.group, patron: `${b.patron}.svg` }))
  .sort((a, b) => a.name.localeCompare(b.name));

/** Koľko návrhov ukázať. Šesť je z pôvodnej obrazovky — viac sa do ponuky na
 *  telefóne nezmestí bez rolovania a rolujúca ponuka nad klávesnicou je pasca. */
const MATCH_LIMIT = 6;

// ── POLE NA HĽADANIE PLEMENA ────────────────────────────────────────────────
/**
 * Pole + ponuka pod ním. Ponuka ide **portálom do `<body>` a je `fixed`** —
 * javisko kroku (`.hf-stage`) roluje a zlatý blok má vlastný stacking context,
 * takže ponuka v toku by sa orezala o hranu dosky.
 *
 * ⚠️ Poloha ponuky sa počíta voči `visualViewport`, nie voči oknu: na telefóne
 *    zaberá klávesnica spodnú polovicu a `window.innerHeight` o nej nevie.
 *    Keď je pod poľom menej miesta než nad ním, ponuka sa otvorí NAHOR.
 * ⚠️ Stará obrazovka na to mala celoobrazovkový modál (`BreedSearchModal`).
 *    Tu netreba: pole stojí v hornej tretine dosky (merané na 390×844: horná
 *    hrana poľa 225 px, klávesnica začína ~514 px), takže ho klávesnica
 *    neprekryje. Modál ostáva v starej obrazovke, kým beží na LIVE.
 */
export function BreedField({
  value, onPick, onClear, placeholder,
}: {
  value: string;
  onPick: (name: string, cat: string) => void;
  onClear: () => void;
  placeholder: string;
}) {
  const t = useT();
  const { lang } = useLang();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const matches = useMemo(() => {
    if (value || q.trim().length < 2) return [];
    const needle = q.trim().toLowerCase();
    // Hľadá sa v EN kánone AJ v preklade — kto po slovensky napíše „pudel",
    // musí nájsť „Toy Poodle". Do store ide vždy EN meno.
    return ALL_BREEDS
      .filter((b) => b.name.toLowerCase().includes(needle)
        || localizeBreed(b.name, lang).toLowerCase().includes(needle))
      .slice(0, MATCH_LIMIT);
  }, [q, value, lang]);

  // 18. 10. 2026: plemeno je pri čistokrvnom povinné — kto ho v 380 plemenách nenájde,
  // musí ho vedieť zapísať sám, inak by sa vo flowe zasekol.
  // Ponuka „Zapísať …" NIE JE v plávajúcej ponuke, ale riadok pod poľom v toku dosky
  // (Matej 18. 10.: *„ten blok zapísať zakrýva niečo, čo je pod tým"*) — text pod ním
  // ustúpi nadol a dlhý názov sa zalomí, neoreže.
  const vlastne = !value && q.trim().length >= 2 && matches.length === 0 ? q.trim() : '';
  const riadkov = matches.length;
  const [box, setBox] = useState<{ up: boolean; left: number; top: number; width: number; maxHeight: number } | null>(null);
  useEffect(() => {
    if (!open || riadkov === 0) { setBox(null); return; }
    const place = () => {
      const el = wrapRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vv = window.visualViewport;
      const vTop = vv ? vv.offsetTop : 0;
      const vBottom = vTop + (vv ? vv.height : window.innerHeight);
      const gap = 5;
      const margin = 10;
      const wanted = riadkov * 42 + 10;
      const below = vBottom - r.bottom - gap - margin;
      const above = r.top - vTop - gap - margin;
      // VARIANT B (Matej 14. 12. 2026: *„plemeno b“*): kým je klávesnica hore, panel sedí tesne nad ňou
      // a výsledky rastú NAHOR — najlepšia zhoda je pri poli, pri prste (nákres nakres-plemeno-a-odkazy.html).
      const up = keyboardInset() > 0 || (below < wanted && above > below);
      const maxHeight = Math.max(84, Math.min(wanted, up ? above : below));
      setBox({
        up,
        left: r.left,
        width: r.width,
        maxHeight,
        top: up ? r.top - gap - maxHeight : r.bottom + gap,
      });
    };
    place();
    const vv = window.visualViewport;
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    vv?.addEventListener('resize', place);
    vv?.addEventListener('scroll', place);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      vv?.removeEventListener('resize', place);
      vv?.removeEventListener('scroll', place);
    };
  }, [open, riadkov]);

  // Klik mimo zavrie ponuku. `mousedown` a nie `click`: voľba v ponuke beží na
  // `mousedown`, aby ju nepredbehol blur poľa.
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      const tgt = e.target as Node;
      if (!wrapRef.current?.contains(tgt) && !menuRef.current?.contains(tgt)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  const pick = (name: string, cat: string) => {
    onPick(name, cat);
    setQ(localizeBreed(name, lang));
    setOpen(false);
    inputRef.current?.blur();
  };

  return (
    <div className="pt-fieldwrap" ref={wrapRef}>
      <div className={`pt-field${value ? ' is-set' : ''}`}>
        <HandSearch size={15} className="ic" />
        <input
          ref={inputRef}
          value={value ? localizeBreed(value, lang) : q}
          onChange={(e) => {
            // Písanie ruší potvrdené plemeno — ale NIE vybraného patróna.
            // Patrón je od prvého ťuknutia človekova voľba (*„výber je na
            // tebe"*), takže sa mu nesmie prepísať zmenou textu v hľadaní.
            if (value) onClear();
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          data-1p-ignore
          data-lpignore="true"
          aria-label={placeholder}
        />
        {value
          // Fajka je KRESBA z brandového setu, nie znak `✓` ani lucide `Check`
          // (lock: „tu zjednoťme, nech nie sú zbytočne aj znak aj kresba").
          ? <HandCheck size={15} className="ok" />
          : null}
      </div>

      {open && riadkov > 0 && box && createPortal(
        <div
          ref={menuRef}
          className="pt-menu"
          // Ponuka je portál do <body>, teda MIMO panelu s plemenom — bez tejto
          // značky by ťuk na plemeno panel zavrel skôr, než sa plemeno zapíše.
          data-panel-keep=""
          style={{ left: box.left, top: box.top, width: box.width, maxHeight: box.maxHeight, ...(box.up ? { display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' } : {}) }}
        >
          {(box.up ? [...matches].reverse() : matches).map((m) => (
            <button
              key={`${m.cat}-${m.name}`}
              type="button"
              onMouseDown={(e) => { e.preventDefault(); pick(m.name, m.cat); }}
              onTouchStart={() => pick(m.name, m.cat)}
            >
              <span className="nm">{localizeBreed(m.name, lang)}</span>
              <img src={patronUrl(m.patron)} alt="" />
            </button>
          ))}
        </div>,
        document.body,
      )}
      {vlastne && (
        <button
          type="button"
          className="pt-own"
          onMouseDown={(e) => { e.preventDefault(); pick(vlastne, ''); }}
          onTouchStart={() => pick(vlastne, '')}
        >
          {t('heroglyph.flow.breed.own', { name: vlastne })}
        </button>
      )}
      {/* Nápoveda pre jazyky, kde zoznam plemien preložený nie je (`enHint` je
          v EN prázdny, takže riadok tam ani nevznikne). */}
      {!value && q.trim().length >= 2 && matches.length === 0 && t('heroglyph.flow.breed.enHint')
        ? <p className="pt-hint">{t('heroglyph.flow.breed.enHint')}</p>
        : null}
    </div>
  );
}

// ── OBRAZOVKA ───────────────────────────────────────────────────────────────

export function PatronScreen() {
  const navigate = useNavigate();
  const t = useT();
  const flowOk = useFlowGuard();

  const dogName = useDogyptStore((s) => s.dogName);
  const setPatronSvg = useDogyptStore((s) => s.setPatronSvg);
  const setPatronCategory = useDogyptStore((s) => s.setPatronCategory);
  const setPatronSvg2 = useDogyptStore((s) => s.setPatronSvg2);
  const setPatronCategory2 = useDogyptStore((s) => s.setPatronCategory2);
  const setBreed = useDogyptStore((s) => s.setBreed);
  const setIsMix = useDogyptStore((s) => s.setIsMix);
  const setSelection = useDogyptStore((s) => s.setSelection);
  const dogEssence = useDogyptStore((s) => s.dogEssence);
  const setDogEssence = useDogyptStore((s) => s.setDogEssence);

  // ── KTORÉMU PSOVI VYBERÁM (25. 9. 2026) ───────────────────────────────────
  // Matej: *„v hero labe od kroku 6 neriešime multipsov! musíme to opraviť!"*.
  // Dovtedy sa patrón zapisoval do globálneho `patronSvg`, teda VŽDY prvému
  // psovi — kto mal troch, vybral podstatu trikrát a patróna raz.
  // 🔴 Pravda o psovi žije v `dogEssence[idPsa]`, rovnako ako podstata. Prvý pes
  //    ide NAVYŠE do globálneho store, lebo heroglyf, certifikát a platba čítajú
  //    ďalej odtiaľ (ten istý kompromis, aký má PODSTATA).
  const dogs = useFlowDogs();
  const [cur, setCur] = useState(0);
  const dog = dogs[Math.min(cur, Math.max(0, dogs.length - 1))];
  const dogId = dog?.id ?? MAIN_DOG_ID;
  const ess = dogEssence[dogId] || {};

  const patronSvg = ess.patronSvg || '';
  const mix = ess.breedType === 'mix';
  const breed1 = ess.breed === 'Mixed' ? (ess.mixBreed1 || '') : (ess.breed || '');
  const breed2 = ess.mixBreed2 || '';

  /** Zápis o psovi na rade. Prvému psovi sa to isté píše aj do globálneho store. */
  const put = (key: string, value: string) => {
    setDogEssence(dogId, key, value);
    if (dogId !== MAIN_DOG_ID) return;
    if (key === 'patronSvg') setPatronSvg(value);
    if (key === 'patronCategory') setPatronCategory(value);
    if (key === 'breed') { setBreed(value); setIsMix(value === 'Mixed'); }
    setSelection(key, value);
  };

  const heroName = dogName?.trim() || t('heroglyph.flow.breed.fallbackHero');
  /** Hektor je na telefóne väčší (104), na PC 80 — Matej 24. 9. Jedno miesto
   *  pre obe obrazovky s týmto pásom, aby sa podstata a patrón nerozišli. */
  const medal = useSpeakMedal();

  /** Otvorená kategória. Po návrate do kroku sa otvorí tá, z ktorej je vybraný
   *  patrón — nie prvá. Kto sa vráti, musí vidieť, čo si vybral. */
  // ⚠️ Otvorená kategória je jediný čisto ZOBRAZOVACÍ stav — drží sa PER PSA,
  //    inak by prepnutie psa nechalo otvorený rad, z ktorého jeho patrón nie je.
  const [catOpen, setCatOpen] = useState<Record<string, string>>({});
  const cat = catOpen[dogId] || ess.patronCategory || CAT_IDS[0];
  const setCat = (c: string) => setCatOpen((m) => ({ ...m, [dogId]: c }));

  /** Ťuknutie na siluetu = zápis do heroglyfu. Store, nie lokálny stav — rám
   *  číta veľký stredný slot z `patronSvg`. */
  const choose = (svg: string, inCat: string) => {
    put('patronCategory', inCat);
    put('patronSvg', svg);
  };

  /** Plemeno predvyplní kanonickú siluetu a prepne kategóriu. Je to NÁVRH:
   *  človek ho môže hneď preklikať, a keď už siluetu vybral sám, návrh ju
   *  neprepíše — inak by hľadanie prebilo jeho rozhodnutie. */
  const pickBreed = (name: string, group: string) => {
    put(mix ? 'mixBreed1' : 'breed', name);
    if (mix) put('breed', 'Mixed');
    const found = ALL_BREEDS.find((b) => b.name === name && b.cat === group);
    if (group) setCat(group);   // vlastné plemeno (mimo zoznamu) kategóriu nemá
    if (found && !patronSvg) choose(found.patron, group);
  };

  /** Popup s plemenom (28. 9. 2026) — viď pilulku pt-breedchip pod rámom. */
  const [breedOpen, setBreedOpen] = useState(false);
  // Klávesnica pri otvorenom paneli plemena → `--pt-kb` + trieda `pt-kb` na <html> (variant B, 14. 12. 2026).
  useEffect(() => {
    if (!breedOpen) return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    const sync = () => {
      const kb = keyboardInset();
      root.style.setProperty('--pt-kb', `${kb}px`);
      root.classList.toggle('pt-kb', kb > 0);
    };
    sync();
    const late = [150, 400].map((ms) => window.setTimeout(sync, ms));
    vv?.addEventListener('resize', sync);
    window.addEventListener('focusin', sync);
    const out = () => window.setTimeout(sync, 120);
    window.addEventListener('focusout', out);
    return () => {
      late.forEach(clearTimeout);
      vv?.removeEventListener('resize', sync);
      window.removeEventListener('focusin', sync);
      window.removeEventListener('focusout', out);
      root.classList.remove('pt-kb'); root.style.removeProperty('--pt-kb');
    };
  }, [breedOpen]);
  const { lang } = useLang();
  const breedShown = [breed1, mix ? breed2 : ''].filter(Boolean).map((b) => localizeBreed(b, lang)).join(' × ');

  /** 🔴 18. 10. 2026 — Matej: *„ak dá človek čistokrvný = povinne, ak dá kríženec nepovinne"*.
   *  Dovtedy stačila silueta a pes bez plemena sa zapísal ako „purebred" s prázdnym
   *  menom (19 psov, z toho 17 hostí). Kríženec plemená vypĺňať nemusí. */
  const hotovy = (e: Record<string, string>) => !!e.patronSvg && (e.breedType === 'mix' || !!e.breed);
  const chybaPlemeno = !!patronSvg && !mix && !breed1;
  const canGo = hotovy(ess);
  /** Prvý pes, ktorému chýba patrón alebo (pri čistokrvnom) plemeno. -1 = hotoví sú všetci. */
  const missing = dogs.findIndex((d) => !hotovy(dogEssence[d.id] || {}));
  /**
   * 🔴 CTA MÁ DVE POLOHY, NIE AUTOMATICKÝ SKOK. Kým nemá patróna každý pes,
   * tlačidlo znie ĎALŠÍ PES a prepne na prvého nehotového; keď majú všetci,
   * je to POKRAČOVAŤ.
   * ⚠️ Zámerne sa NEPREPÍNA samo po ťuknutí na siluetu (to robí PODSTATA, kde
   *    je pes hotový až po ŠTYROCH odpovediach). Tu je voľba jediné ťuknutie a
   *    človek si ju často hneď preklikne — samopohyb by mu ju vzal spod ruky.
   */
  const handover = canGo && missing >= 0;

  /** 🔴 19. 11. 2026 — Matej: *„ak som klikol na ikonku tak nejde ďalej, lebo výber plemena je
   *  povinný = treba to nejak označiť"*. Patrón je vybraný, plemeno chýba → CTA zostáva klikateľné
   *  (vyzerá vypnuté) a ťuk človeka zavedie k poľu: zroluje, zafokusuje a pole zatrasie. */
  const chipRef = useRef<HTMLButtonElement>(null);
  const [shake, setShake] = useState(false);
  const nudgeBreed = () => {
    const el = chipRef.current;
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el?.focus({ preventScroll: true });
    setShake(false);
    requestAnimationFrame(() => setShake(true));
  };

  const go = () => {
    if (chybaPlemeno) { nudgeBreed(); return; }
    if (!canGo) return;
    if (handover) { setCur(missing); return; }
    // Do globálneho store ide PRVÝ pes — ostatní žijú v `dogEssence`, kým
    // nebude platba za N psov (bez nej sa aj tak vystaví jeden heroglyf).
    const mainEss = dogEssence[MAIN_DOG_ID] || {};
    const mainMix = mainEss.breedType === 'mix';
    setIsMix(mainMix);
    setBreed(mainMix ? 'Mixed' : (mainEss.breed || ''));
    setSelection('breed', mainMix ? 'Mixed' : (mainEss.breed || ''));
    setSelection('breedType', mainMix ? 'mix' : 'purebred');
    if (mainMix) {
      setSelection('mixBreed1', mainEss.mixBreed1 || '');
      setSelection('mixBreed2', mainEss.mixBreed2 || '');
    }
    // Druhý patrón je spiaci (heroglyf preň nemá slot) — drží sa prázdny, aby
    // sa cez store nevliekla hodnota, ktorú nikto nekreslí.
    setPatronCategory2('');
    setPatronSvg2('');
    navigate(NEW_HEROFLOW ? '/heroglyph/dog-character' : '/heroglyph/ranking');
  };

  if (!flowOk) return null;

  const svgs = svgsFor(cat);

  return (
    <div className="hf-pale flex flex-col h-[100dvh] overflow-hidden">
      <style>{FLOW_PALE_CSS}{FLOW_MEDAL_CSS}{FLOW_CARVE_CSS}{FLOW_GLYPH_CSS}{FLOW_SCROLL_CSS}{FLOW_DOG_CSS}{FLOW_PANEL_CSS}{PATRON_CSS}</style>

      <div className="hf-topbar flex-shrink-0">
        <PageTopBar brandBack onBack={() => navigate('/heroglyph/essence')} />
      </div>

      <div className="hf-stage">
        <div className="w-full max-w-xl flex flex-col items-center pt-col">

          {/* ── 1. BLOK: HEKTHOR SA PÝTA ────────────────────────────────────
              Ten istý pás ako na PODSTATE — medailón 80 px a veta vedľa neho.
              Matej: *„ikonku psa = hektor, opäť menší blok ako predchádzajúci
              blok"*: hlavou obrazovky je doska s výberom, bublina je jej úvod,
              takže nesmie byť väčšia než ona. Veľkosť sa NEMENÍ oproti
              predchádzajúcemu kroku — dva susedné kroky majú vyzerať ako
              súrodenci, nie ako dva návrhy. */}
          <motion.div
            className="hf-speak pt-speak"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28 }}
          >
            <FlowMedallion src={hekthorFace('breed')} size={medal} />
            <span className="say">
              <h2>{t('heroglyph.flow.breed.needs', { name: heroName })}</h2>
              <p>{t('heroglyph.flow.breed.subtitle')}</p>
            </span>
          </motion.div>

          {/* ── 2. BLOK: PLEMENO → RÁM → PATRÓN ────────────────────────────*/}
          <motion.div
            className="hf-block hf-carved pt-stack"
            initial={{ opacity: 0, top: 12 }}
            animate={{ opacity: 1, top: 0 }}
            transition={{ duration: 0.35 }}
          >
            <span className="hf-carved-rim" aria-hidden />
            <div className="hf-plate">

              {/* KOMU VYBERÁM — fotka a meno stoja VŽDY, aj pri jedinom psovi
                  (Matej 25. 9.: *„patron povaha a podstata všetky dajme že
                  v základe budu mať foto psa aj keby bol len jeden (priprava na
                  multipsa)"*). Šípky pribudnú až pri druhom psovi — ovládač,
                  ktorý nemá čo prepínať, vyzerá pokazene.
                  🔑 Riadok tak nie je prekvapenie, ktoré sa objaví až s druhým
                     psom a posunie celú dosku; obrazovka má JEDNU stavbu. */}
              <FlowDogHeader
                className="pt-who"
                dogs={dogs}
                cur={cur}
                onGo={setCur}
                done={!!(dogEssence[dogId] || {}).patronSvg}
              />
              <span className="fdh-rule" aria-hidden />

              {/* RÁM NAD VÝBEROM: odpoveď má pristáť tam, kam sa človek práve
                  pozerá. Kým patrón nie je, veľký stredný slot pulzuje a nesie
                  Hektorovu podmalbu — rám teda nikdy nevyzerá prázdny. */}
              <HeroglyphFrame
                showOwner
                // Rám ukazuje psa NA RADE (podstata + patrón z `dogEssence`),
                // nie vždy prvého.
                dogValues={ess}
                ghostValues={HEKTHOR_GLYPH}
                pulseSlot={patronSvg ? undefined : 'dogShape'}
                className="hf-glyph pt-glyph"
                // 🔴 Šírka ide cez `style`, nie cez triedu — `HeroglyphFrame` si
                // píše `width: '100%'` INLINE a pravidlo z hárku by prehralo
                // (tá istá pasca stála 24. 9. celý deň na PODSTATE).
                style={{ width: 'var(--flow-glyph-w)' }}
              />

              {/* 🔴 HĽADANIE JE POD HEROGLYFOM (Matej 26. 9. 2026: *„vyhľadávanie
                  plemena daj pod heroglyf (lebo všetky obrazovky s plniacim sa
                  heroglyfom začínajú hneď pod menom)"*). Rám stojí na každom
                  kroku na tom istom mieste pod riadkom psa. */}
              {/* 🔴 PLEMENO JE POPUP, NIE RIADOK V DOSKE (Matej 28. 9. 2026: *„pri
                  patrónovi by sme mohli dať popup, kde by sa dalo vybrať plemeno,
                  prípadne dve ako kríženca — mohla by tam byť aj info o tom, že
                  údaj bude slúžiť na celosvetovú štatistiku psov"*).
                  Dôvod nie je len miesto: so zapnutým krížencom pribudol v doske
                  druhý riadok polí a obrazovka pretiekla (390×740 o 32 px, CTA pod
                  okrajom). V doske ostáva JEDEN riadok rovnakej výšky v každom
                  stave — hľadanie, kríženec a vysvetlenie sú v paneli nad doskou,
                  rovnako ako (i) na MAJITEĽOVI. */}
              {/* 28. 9. 2026 (druhé kolo) — Matej: *„daj to tlačidlo do chipu do stredu
                  pod heroglyf"*. Pilulka, nie pole na celú šírku: je to vstup do
                  popupu, nie formulár v doske. */}
              <button
                type="button"
                ref={chipRef}
                className={`pt-breedchip${breedShown ? ' is-set' : ''}${chybaPlemeno ? ' is-need' : ''}${shake ? ' is-shake' : ''}`}
                onClick={() => setBreedOpen(true)}
                onAnimationEnd={() => setShake(false)}
                aria-haspopup="dialog"
                aria-required={!mix}
              >
                <HandSearch size={14} className="ic" />
                <span className="tx">{breedShown || t('heroglyph.flow.breed.pick')}</span>
                {breedShown ? <HandCheck size={14} className="ok" /> : (!mix && <span className="req">{t('heroglyph.flow.breed.mandatory')}</span>)}
              </button>

              <FlowModal open={breedOpen} className="pt-breedpanel" label={t('heroglyph.flow.breed.popTitle', { name: dog?.name || heroName })} onClose={() => setBreedOpen(false)}>
                    <h2 className="pt-pop-h">{t('heroglyph.flow.breed.popTitle', { name: dog?.name || heroName })}</h2>
                    <div className="fp-scroll">
                    <div className="pt-breedrow">
                      <BreedField
                        value={breed1}
                        onPick={pickBreed}
                        onClear={() => put(mix ? 'mixBreed1' : 'breed', '')}
                        placeholder={mix
                          ? t('heroglyph.flow.breed.mix.placeholder1')
                          : t('heroglyph.flow.breed.one.placeholder')}
                      />
                      {/* Pilulka, nie dvojica dlaždíc „jedno plemeno / kríženec".
                          Východiskový stav je jedno plemeno, takže druhá dlaždica
                          nepýtala rozhodnutie — len zaberala riadok.
                          ⚠️ STOJÍ MEDZI POĽAMI, nie za nimi. Na 390 px má doska 302 px,
                             takže dve polia po 150 sa do riadka nezmestia (308) —
                             v pôvodnom poradí sa zalomilo DRUHÉ pole k pilulke a
                             zostalo mu 154 px, teda „Second breed (opt…". Takto ide
                             do druhého radu celé a placeholder sa doň vojde. Na doske
                             520 px stoja všetky tri prvky v jednom rade tak či tak. */}
                      <button
                        type="button"
                        className={`pt-mix${mix ? ' on' : ''}`}
                        aria-pressed={mix}
                        onClick={() => {
                          const next = !mix;
                          put('breedType', next ? 'mix' : 'purebred');
                          // Pri prepnutí na kríženca sa doterajšie plemeno stáva prvou
                          // polovicou; pri návrate späť sa vracia ako jediné plemeno.
                          if (next) { put('mixBreed1', breed1); put('breed', 'Mixed'); }
                          else { put('breed', breed1); put('mixBreed2', ''); }
                        }}
                      >
                        {t('heroglyph.flow.breed.type.mix')}
                      </button>
                      {mix && (
                        <BreedField
                          value={breed2}
                          onPick={(name) => put('mixBreed2', name)}
                          onClear={() => put('mixBreed2', '')}
                          placeholder={t('heroglyph.flow.breed.mix.second')}
                        />
                      )}
                    </div>
                      {/* 3. 10. 2026 — veta „výber tvaru je na tebe“ (`breed.popNote`) zmazaná:
                          opakovala podnadpis obrazovky. Matej: „áno súhlasím“. Kľúč v i18n ostáva. */}
                      <p className="pt-pop-note"><b>{t('heroglyph.flow.breed.statsNote')}</b></p>
                    </div>
                    <button type="button" className="hf-cta" onClick={() => setBreedOpen(false)}>{t('heroglyph.flow.message.done')}</button>
              </FlowModal>

              <p className="hf-legend">{t('heroglyph.flow.breed.legend')}</p>

              {/* Kategórie. Bez poradového čísla — „01 Furballs" je náš
                  identifikátor súborov, nie informácia pre človeka. */}
              <Scroller rowClass="pt-cats" measureKey={cat} centerSel=".pt-chip.on">
                {CAT_IDS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    data-cat={c}
                    className={`pt-chip${c === cat ? ' on' : ''}`}
                    onClick={() => setCat(c)}
                  >
                    {t(`heroglyph.flow.breed.cat.${c}`)}
                  </button>
                ))}
              </Scroller>

              {/* Siluety. Dlaždica je TEN ISTÝ materiál ako voľba inde vo vstupe
                  (`.hf-pick` z `FLOW_CARVE_CSS`) — mení sa len geometria na
                  štvorec. Vybraná preto svieti lapisom bez jediného nového
                  pravidla o farbe. */}
              <Scroller rowClass="pt-sils" measureKey={`${cat}|${patronSvg}`} centerSel=".pt-sil.on">
                {svgs.map((svg) => (
                  <button
                    key={svg}
                    type="button"
                    className={`hf-pick is-pale pt-sil${svg === patronSvg ? ' on' : ''}`}
                    aria-pressed={svg === patronSvg}
                    onClick={() => choose(svg, cat)}
                  >
                    <img src={patronUrl(svg)} alt="" />
                  </button>
                ))}
              </Scroller>

              {/* Veta „Patróna vyber podľa siluety…" pod výberom ZANIKLA 28. 9. 2026 —
                  jej obsah nesie popup plemena (Matej: *„Výber plemena ti ukáže
                  odporúčanú siluetu, ale výber tvaru je na tebe"*) a doska bola
                  takmer v dotyku so spodným okrajom. Kľúč pickHint ostáva v i18n. */}

              {chybaPlemeno && (
                <button type="button" className="pt-need" onClick={() => setBreedOpen(true)}>
                  {t('heroglyph.flow.breed.required')}
                </button>
              )}
              <button type="button" className={`hf-cta hf-dock${canGo ? '' : ' is-off'}`} disabled={!canGo && !chybaPlemeno} aria-disabled={!canGo} onClick={go}>
                {handover ? t('heroglyph.flow.multi.nextDog') : t('heroglyph.flow.breed.continue')}
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

/**
 * Šat obrazovky. Materiál (rytina, jamka, voľba, doska) si berie z
 * `FLOW_CARVE_CSS` a `FLOW_PALE_CSS` — tu je len to, čo má iba táto obrazovka.
 *
 * 📏 ROZPOČET VÝŠKY (mantinel `PAGE_AIR`, Matejovo okno 1477×724):
 *    javisko 724 − lišta 81 − vzduch 2×24 = **595 px**.
 *    bublina 104 + medzera 12 + doska (pole 40 · rám 108 · vlys 16 · kategórie
 *    32 · siluety 76 · CTA 40 + 5 medzier po 10 + 2×18 výplň) = **512 px**,
 *    teda rezerva 83 px. Kto pridá ďalší prvok, ju vyčerpá — a vtedy sa
 *    ZMENŠUJE OBSAH, nie rezerva od okraja (lock 24. 9.).
 */
// Červená pre chýbajúci údaj, ten istý odtieň ako DOG ID pod 100 % (.dogblk-fill).
const NEED_RED = '#B25640';

export const PATRON_CSS = `
/* Bublina: stupeň písma viazaný na ŠÍRKU BUBLINY (cqw), nie na okno — inak
   nadpis pri zmene šírky ticho pretečie. Tá istá dvojica hodnôt ako PODSTATA,
   aby dva susedné kroky mali to isté písmo. */
.pt-speak { container-type: inline-size; margin-bottom: 8px; }
/* ⚠️ DOLNÁ HRANICA JE 18, NIE 16 (Matej 24. 9.: *„na mobile môžme zväčšiť prvý blok
   aj foto aj písmo"*). Na telefóne má bublina ~302 px, takže 4,6cqw dá 13,9 a clamp
   spadne na spodnú hranicu — tá je teda JEDINÉ číslo, ktoré na mobile platí.
   Na PC sa nemení nič: 4,6cqw je tam nad 20 a clamp drží strop. */
.pt-stack .hf-plate { gap: 10px; }

/* ── PLEMENO ──────────────────────────────────────────────────────────────
   Riadok sa zalamuje SÁM (\`flex-wrap\`): na doske širokej 520 px stoja dve polia
   aj pilulka v jednom rade (180 + 180 + ~112), na 302 px sa druhé pole zalomí
   pod prvé. Žiadny \`@media\` — zalomenie určuje miesto, nie šírka okna. */
.pt-breedrow { display: flex; flex-wrap: wrap; gap: 8px; width: 100%; }
/* ── POPUP S PLEMENOM (28. 9. 2026) ──────────────────────────────────────────
   V doske ostala pilulka pod rámom; ťuk otvorí popup nad oknom (FlowModal,
   ten istý ako (i) na MAJITEĽOVI a členstvo v pokladni). */
.pt-breedchip {
  align-self: center; display: inline-flex; align-items: center; gap: 8px;
  max-width: 100%; height: 32px; padding: 0 14px; cursor: pointer;
  border-radius: ${PACK_R.pill}px; border: 1.5px solid ${BRAND_GOLD_BTN.edge};
  background: #FFFDF7; color: ${LAB.ink};
  font-family: 'Space Grotesk', sans-serif; font-size: 14px;
}
.pt-need { display: block; margin: 0 auto 8px; padding: 0; border: 0; background: none; font: 600 12px 'Space Grotesk', sans-serif; color: ${NEED_RED}; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
/* Povinné pole: štítok v pilulke, pri chýbajúcom plemene (po výbere patróna) červený lem. */
.pt-breedchip .req { flex: none; font: 600 10px 'Space Grotesk', sans-serif; letter-spacing: .02em; color: ${NEED_RED}; padding: 2px 6px; border-radius: ${PACK_R.pill}px; border: 1px solid ${NEED_RED}; }
.pt-breedchip.is-need { border-color: ${NEED_RED}; box-shadow: 0 0 0 3px rgba(178, 86, 64, .18); }
.pt-breedchip.is-shake { animation: pt-shake .45s ease-in-out; }
@keyframes pt-shake { 0%, 100% { transform: translateX(0); } 20% { transform: translateX(-6px); } 40% { transform: translateX(6px); } 60% { transform: translateX(-4px); } 80% { transform: translateX(4px); } }
@media (prefers-reduced-motion: reduce) { .pt-breedchip.is-shake { animation: none; } }
.pt-breedchip .tx { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pt-breedchip .ic { flex: none; color: ${LAB.inkMuted}; }
.pt-breedchip .ok { flex: none; color: #2E5C3B; }
.pt-breedchip.is-set { border-color: ${LAPIS.edge}; background: linear-gradient(${LAPIS.fill}, ${LAPIS.fill}), #FFFDF7; }
.pt-pop-note b { font-weight: 600; }
.pt-pop-h {
  margin: 0; text-align: center; text-wrap: balance;
  font-family: 'Cinzel', serif; font-weight: 700; font-size: ${FLOW_TITLE}; line-height: 1.25;
  letter-spacing: 0.02em; color: ${LAB.goldInk};
}
.pt-pop-note {
  margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: 14px; line-height: 1.45;
  color: ${LAB.inkBody};
}
.pt-breedpanel .hf-cta { flex: 0 0 auto; }
/* PLEMENO B (14. 12. 2026): s klávesnicou panel klesne tesne nad ňu (--pt-kb meria PatronScreen), poznámka
   a Hotovo idú preč (Hotovo má klávesnica). Výsledky sa otvárajú nad poľom (BreedField). */
html.pt-kb .fm-root:has(.pt-breedpanel) { align-items: flex-end; padding-bottom: calc(var(--pt-kb, 0px) + 8px); }
html.pt-kb .pt-breedpanel :is(.pt-pop-note) { display: none; }
html.pt-kb .pt-breedpanel > .hf-cta { display: none; }
/* ⚠️ ZÁKLAD 150, NIE 180 px. Pri 180 sa na iPhone SE (375 px, doska 287) nezmestilo
   do riadka ani JEDNO pole s pilulkou (180 + 8 + 112 = 300) a riadok mal 88 px
   ešte pred zapnutím kríženca — teda obrazovka bola o 48 px vyššia zbytočne.
   Merané 24. 9. 2026: pri 150 stojí pole s pilulkou na SE v jednom rade (258 z 287)
   a na doske 520 px sa do jedného radu vojdú OBE polia aj pilulka. */
.pt-fieldwrap { flex: 1 1 150px; min-width: 0; position: relative; }
/* Pole je BIELE — jediná plocha, ktorá pýta zásah (ten istý dôvod aj recept ako
   \`.hf-field\`: papyrus na papyruse sa v doske stratí). Výška 40 = výška pilulky
   vedľa neho, aby riadok nemal dve rôzne vysoké veci. */
.pt-field {
  display: flex; align-items: center; gap: 8px; height: 40px;
  border-radius: ${PACK_R.tile}px; padding: 0 12px;
  background: #FFFDF7; border: 2px solid rgba(179, 130, 45, 0.55);
  transition: border-color .18s, box-shadow .18s, background .18s;
}
.pt-field:focus-within { border-color: ${LAPIS.edge}; box-shadow: 0 0 0 3px ${LAPIS.halo}; }
/* Potvrdené plemeno: lapisový tint NAD bielou, nie namiesto nej — samotný
   \`LAPIS.fill\` je priehľadný a zlatá doska by cez neho zošedivela. */
.pt-field.is-set {
  border-color: ${LAPIS.edge};
  background: linear-gradient(${LAPIS.fill}, ${LAPIS.fill}), #FFFDF7;
}
.pt-field input {
  flex: 1; min-width: 0; border: none; background: none; outline: none;
  font-family: 'Space Grotesk', sans-serif; font-size: 14px; color: ${LAB.ink};
}
/* 16 px na telefóne, inak si iOS pri zaostrení priblíži celú stránku a z kroku
   sa stane výrez. Je to jediné miesto, kde sa stupeň líši podľa šírky. */
@media (max-width: 559px) { .pt-field input { font-size: 16px; } }
.pt-field input::placeholder { color: ${LAB.inkMuted}; }
.pt-field .ic { flex: none; color: ${LAB.inkMuted}; }
.pt-field .ok { flex: none; color: #2E5C3B; }
.pt-hint {
  margin: 4px 2px 0; font-family: 'Space Grotesk', sans-serif; font-size: 12px;
  line-height: 1.35; color: ${LAB.inkSoft};
}

/* Kríženec = pilulka, nie dlaždica. Nevybraná je papyrus, vybraná lapisový TINT
   (lock 26. 8.: plná farebná plocha patrí jedinému CTA obrazovky). */
.pt-mix {
  flex: 0 0 auto; height: 40px; padding: 0 14px; border-radius: ${PACK_R.pill}px;
  cursor: pointer; white-space: nowrap;
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 12px;
  letter-spacing: 0.08em; text-transform: uppercase;
  color: ${LAB.inkSoft}; text-shadow: 0 1px 0 rgba(255, 252, 240, 0.70);
  background: linear-gradient(135deg, #FBF5E6 0%, #F2E2BD 100%);
  border: 1.5px solid rgba(179, 130, 45, 0.55);
  box-shadow: inset 0 1px 0 rgba(255, 252, 240, 0.85), 0 1px 2px rgba(60, 40, 10, 0.10);
  transition: border-color .16s, box-shadow .16s, background .16s, color .16s;
}
.pt-mix:hover { border-color: rgba(179, 130, 45, 0.85); }
.pt-mix.on { ${pickTintCSS(LAPIS.edge, PICK_INK.lapis)} }
/* Na najužších telefónoch ustupuje VÝPLŇ pilulky, nie stupeň písma — slovo
   KRÍŽENEC musí ostať čitateľné rovnako ako na PC. */
@media (max-width: 559px) { .pt-mix { padding: 0 11px; letter-spacing: 0.06em; } }

/* Ponuka plemien — portál do \`<body>\`, poloha z komponentu (meria
   \`visualViewport\`). Papyrusová karta so zlatým rámom, ten istý materiál ako
   ponuka krajín (\`.hf-cpick-menu\`). */
.pt-menu {
  position: fixed; z-index: 2100; overflow-y: auto; padding: 5px;
  display: flex; flex-direction: column; gap: 2px;
  background: linear-gradient(135deg, #FBF5E6 0%, #F2E2BD 100%);
  border: 1.5px solid ${LAB.goldSolid}; border-radius: ${PACK_R.tile}px;
  box-shadow: 0 12px 30px rgba(60, 40, 10, .28);
}
.pt-menu button {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  width: 100%; text-align: left; padding: 8px 9px; border: none; border-radius: 8px;
  background: none; cursor: pointer;
  font-family: 'Space Grotesk', sans-serif; font-size: 14px; color: ${LAB.ink};
}
.pt-menu button:hover { background: rgba(201, 154, 63, .16); }
.pt-menu button .nm { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pt-menu button img { flex: none; width: 24px; height: 24px; object-fit: contain; opacity: .9; }
/* „Zapísať …" — riadok v toku pod poľom, nie nad obsahom (18. 10. 2026). Materiál
   ponuky, ale bez tieňa (neleží NAD doskou) a s zalomením namiesto trojbodky. */
.pt-own {
  display: block; width: 100%; margin-top: 4px; padding: 8px 12px; text-align: left; cursor: pointer;
  background: linear-gradient(135deg, #FBF5E6 0%, #F2E2BD 100%);
  border: 1.5px solid ${LAB.goldSolid}; border-radius: ${PACK_R.tile}px;
  font-family: 'Space Grotesk', sans-serif; font-size: 14px; line-height: 1.35; color: ${LAB.ink};
  overflow-wrap: anywhere;
}
.pt-own:hover { background: rgba(201, 154, 63, .16); }

/* ── RÁM ──────────────────────────────────────────────────────────────────
   Tá istá šírka ako na PODSTATE: 78 % od 560 px, 100 % pod tým. Na telefóne je
   doska sama úzka a sťahovanie na 78 % zrazilo symboly v malých slotoch na
   nečitateľné (merané 24. 9.: 63 px výšky proti 80 px na LIVE).
   ⚠️ Číslo je premenná, lebo šírku zapisuje INLINE \`style\` na komponente. */
/* 🔒 Šírku rámu určuje LOCK \`FLOW_GLYPH_CSS\` (\`--flow-glyph-w\`), nie táto
   obrazovka — na každom kroku musí byť heroglyf rovnako veľký (Matej 25. 9.).
   Vlastné percento sa sem NEVRACIA; keď sa obsah nezmestí, ustúpi obsah. */

/* ── VODOROVNÉ RADY ───────────────────────────────────────────────────────
   🔑 PRESUNUTÉ 25. 9. 2026 DO \`flowScroller.tsx\` (\`.hf-scroll\` / \`.hf-srow\` /
      \`.hf-snav\`) — ten istý rad dostala aj POVAHA a dve kópie merania a šípok by
      sa raz rozišli. Text pravidiel je nezmenený, len sa presťahoval.
   ⚠️ Geometria dlaždíc (\`.pt-cats\`, \`.pt-sils\`) ostáva TU: to je vec obsahu
      tejto obrazovky, nie ovládača. */

/* ── KATEGÓRIA = ZLATÁ, SILUETA = LAPIS (Matej 24. 9.) ────────────────────
   *„chipy by som nedával modré, ale možno nejak odlíšil farebne od spodných
   blokov, nech to nie je jednotvárne"* — a to je presne to, čo predpisuje brand
   lock: **ZLATO = konštrukcia a poloha** („kde som", menovite *aktívna pilulka*)
   · **LAPIS = moja voľba a akcia** („čo urobím").
   🔑 Kategória hovorí, ktorú POLICU mám otvorenú — nič si ňou nevyberám, patrón
      sa ňou nemení. Silueta POD ňou je odpoveď, ktorá ide do heroglyfu. Dva rady
      nad sebou tak prestali byť dvakrát to isté modré.
   ⚠️ Pilulka KRÍŽENEC ostáva LAPISOVÁ zámerne — to je voľba, nie poloha. */
.pt-chip {
  flex: 0 0 auto; height: 28px; padding: 0 11px; border-radius: ${PACK_R.pill}px;
  cursor: pointer; white-space: nowrap;
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 12px;
  letter-spacing: 0.06em;
  color: ${LAB.inkSoft}; text-shadow: 0 1px 0 rgba(255, 252, 240, 0.70);
  background: rgba(255, 253, 247, 0.55);
  border: 1.5px solid rgba(179, 130, 45, 0.55);
  transition: border-color .16s, background .16s, color .16s, box-shadow .16s;
}
.pt-chip:hover { border-color: rgba(179, 130, 45, 0.85); }
/* 26. 9. 2026: vybraná kategória = spoločné lapisové podsvietenie vstupu
   (Matej: *„výber patróna nezabudni zosúladiť to podsvietenie s celým flow,
   kľudne môžeš trochu pridať na intenzite"*). Predtým plná zlatá. */
.pt-chip.on { ${FLOW_PICK_ON} }

/* Návod k výberu — najtichší riadok obrazovky. Menší než popisky v doske a bez
   rozstrelenia: je to poznámka pod čiarou, nie druhý nadpis. */
.pt-hintline { font-size: 12px; margin-top: -2px; }

/* ── SILUETA ──────────────────────────────────────────────────────────────
   🔴 DLAŽDICA JE \`.hf-pick\` — mení sa LEN GEOMETRIA. Materiál (papyrusový
      gradient, vypuklá hrana, lapisový tint pri výbere) sa neopisuje, inak by
      voľba na tejto obrazovke vyzerala inak než voľba na PODSTATE.
   ⚠️ NEDOSTÁVA PLNÚ ZLATÚ VÝPLŇ, akú Matej 24. 9. vybral pre dlaždice PODSTATY
      (\`.es-picks .hf-pick\` = \`BRAND_GOLD_BTN\`). Tam sú dve až tri dlaždice a
      zlato ich odlíšilo od chipov nad nimi; tu ich je v rade 6–11 a plná zlatá
      by z radu urobila zlatý pás, v ktorom čierna kresba patróna prestane byť
      tým, na čo sa oko pozerá. Kresba je tu odpoveď, nie ozdoba.
      🚩 Je to jediné miesto, kde som jeho rozhodnutie z predchádzajúceho kroku
         NEPRENIESOL — čaká na jeho slovo. */
.pt-sil {
  flex: 0 0 auto; width: 68px; height: 68px; padding: 0;
  justify-content: center; border-radius: ${PACK_R.tile}px;
}
.pt-sil img { width: 48px; height: 48px; object-fit: contain; }
/* 26. 9. 2026: silueta nesie bledú polohu \`.is-pale\` a výber \`FLOW_PICK_ON\` —
   tá istá dlaždica ako na podstate (Matej: *„zosúladiť to podsvietenie s celým
   flow"*). Tým padá 🚩 vyššie: podstata už zlatá nie je. */
/* ── ZAMKNUTÉ CTA NESIE MATERIÁL, NIE PRIESVITNOSŤ ────────────────────────
   🔴 \`.hf-cta:disabled\` má \`opacity: .4\` — a 40 % lapisu je na papyruse ŠEDÁ
      PLOCHA cez celú šírku dosky. Presne to Matej zamietol 31. 8. 2026 na
      siluete (*„šedé tlačítko a tieň presvitá"*) a kvôli tomu má prezliekacia
      vrstva \`flowRedress.tsx\` vlastné pravidlo pre staré obrazovky. Nová
      obrazovka ho nededí (to pravidlo visí na \`.dark-bg\`), takže si ho berie
      sama — ten istý recept: plochý papyrus, tlmený inkoust, žiadny tieň.
      Tvar ostáva, takže je vidno, čo pribudne, keď patrón pribudne. */
/* ⚠️ 27. 9. 2026: pravidlo zaniklo — neaktívne CTA má vzhľad z E-MAILU, drží ho .hf-cta:disabled vo flowPaleSkin. */
/* ── KRÁTKE OKNO: USTUPUJE OBSAH, NIE REZERVA ─────────────────────────────
   Lock \`PAGE_AIR\`: *kto sa nezmestí, ZMENŠÍ OBSAH — nie vzduch od okraja.*
   Po zväčšení prvého bloku (24. 9.) pretekala jediná zostava: **iPhone SE
   (375×667) so zapnutým krížencom** — o 29 px. Ustupujú preto tri najmenej
   dôležité miery naraz: rozstupy v doske, dlaždica siluety a výška polí.
   ⚠️ Hektor sa NEZMENŠUJE — je to prvé, čo Matej na mobile zväčšoval.
   ⚠️ Nie je to stupňovanie „podľa výšky okna" v zmysle, aký zamietol na
      PODSTATE (tam sa obrazovka menila PRI ODPOVEDANÍ). Tu je to jedna pevná
      poloha pre nízke okná a v nej sa už nič nehýbe. */
@media (max-height: 700px) {
  .pt-stack .hf-plate { gap: 8px; }
  /* ⚠️ SILUETA TU NIE JE, hoci tu do 24. 9. večera stála (54/38). Bolo to MŔTVE
     pravidlo: mobilný blok nižšie má rovnakú špecificitu a stojí ZA týmto, takže
     na iPhone SE (375×667 — spĺňa obe podmienky) vyhrával on. Zmenšenie siluety
     na krátkom okne rieši až spoločná podmienka na konci hárku. */
  .pt-field, .pt-mix { height: 36px; }
  .pt-chip { height: 26px; }
  /* Tlačidlo ustupuje ako POSLEDNÉ a len o 4 px — musí ostať zjavne tlačidlom.
     Rám heroglyfu neustupuje vôbec: pod 78 % sa symboly v malých slotoch
     zlievajú (premerané 24. 9. na 390 px), a to je celý zmysel tejto obrazovky. */
  .pt-stack .hf-cta { height: 36px; }
  /* Posledné 4 px: medzera medzi bublinou a doskou. Nula by ich zlepila. */
  .pt-speak { margin-bottom: 4px; }
}
/* Kresby patrónov sú ČIERNE (kánon počas života psa, DOGMA 8.3) a na papyruse
   ostávajú čierne — žiadny filter. */
/* ── 📱 NA TELEFÓNE SÚ SILUETY VÄČŠIE A JE ICH V ZÁBERE MENEJ ──────────────
   Matej 24. 9. 2026: *„na mobile to má rezervy = zväčši siluety psov, kľudne
   môžu byť len 5 viditeľných, nie ako teraz 6; hore aj dolu je dostatok
   priestoru = využime ho"*.
   🔑 ČÍSLO NIE JE ODHAD. Matej pozerá rám 500 px (dielňa aj jeho okno): doska
      v ňom má 412 px, takže PÄŤ dlaždíc s rozstupom 8 vyjde na
      (412 − 4×8) / 5 = **76 px**. Pri 62 ich tam bolo presne šesť — to, čo videl.
   🔑 REZERVU MINIEME NA KRESBU, nie na vzduch: dlaždica rastie 62 → 76 a kresba
      44 → 56, takže silueta psa je o štvrtinu väčšia. Rad tým vyrastie o 14 px;
      na 390×844 ostáva vzduch okolo 110 px na každej strane.
   ⚠️ Na 390 px je v zábere ~3,5 dlaždice. Je to Matejova voľba (*„kľudne môžu
      byť len 5"*) a odrezaná dlaždica na okraji je zároveň to jediné, čo na
      dotyku hovorí „rad pokračuje" — šípky sú tam skryté. */
@media (max-width: 559px) {
  .pt-sil { width: 80px; height: 80px; }
  /* Kresba zaberá 75 % dlaždice (na PC 70 %) — Matej pýtal väčšie SILUETY, nie
     väčšie rámčeky, a osem pixelov vzduchu okolo kresby na to stačí. */
  .pt-sil img { width: 60px; height: 60px; }
}
/* 🔴 KRÁTKE OKNO + TELEFÓN NARAZ — a MUSÍ to stáť AŽ TU. Obe podmienky majú
   rovnakú špecificitu, takže rozhoduje poradie; keď to pravidlo stálo vyššie,
   iPhone SE si bral mobilnú veľkosť a zmenšenie sa ticho nedialo.
   66 px je strop, ktorý sa na SE ešte zmestí aj so zapnutým krížencom
   (premerané: vzduch ostáva nad 16 px, teda nad dnom \`PAGE_AIR\`). */
@media (max-width: 559px) and (max-height: 700px) {
  .pt-sil { width: 70px; height: 70px; }
  .pt-sil img { width: 52px; height: 52px; }
}
/* 🔴 3. 10. 2026 — VEĽMI nízke okno (< 600): iPhone SE v Safari s lištami
   = 375×553, PATRÓN pretekal o 26 px a spodná hrana dosky sedela pod okrajom.
   Hektor ustúpi sám (\`useSpeakMedal\` → 60), zvyšok berie dlaždica siluety
   a rozstupy — rám heroglyfu ostáva (pozri vyššie, prečo). */
@media (max-height: 600px) {
  .pt-stack .hf-plate { gap: 6px; }
  .pt-sil { width: 60px; height: 60px; }
  .pt-sil img { width: 44px; height: 44px; }
}

/* ── 📱 VYSOKÝ TELEFÓN — pravidlo ZANIKLO 28. 9. 2026 ─────────────────────────
   25. 9. tu rástol vzduch v blokoch od výšky 701 px (padding 32, medzery 16).
   Merané bolo len na 390×844; na 390×740 (telefón s lištou prehliadača) tým
   obrazovka pretiekla o 72 px a CTA zmizlo pod okrajom. Matej 28. 9.: *„horná
   časť 2. bloku kde je meno je tu zbytočne vysoká — premeraj výšky na každej
   obrazovke a zjednoť ich na také ako sú pri essence"*. Novší pokyn prebil
   „daj na 85 %" z 25. 9.; bloky majú odteraz rozmery PODSTATY. */
`;
