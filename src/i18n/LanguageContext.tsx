import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
/** Supabase klient sa ťahá až po prvom vykreslení — jazyk v účte je pohodlie, nie podmienka,
 *  a celý klient (~55 kB gzip) by inak sedel v hlavnom balíku každej stránky (perf 7. 10. 2026). */
const getSupabase = () => afterLoad().then(() => import('@/integrations/supabase/client')).then((m) => m.supabase);
import enBoot from 'virtual:i18n/en/boot';
import { IS_APP } from '@/lib/isApp';
import { isBootKey } from './bootPrefixes';
import { afterLoad } from '@/lib/afterLoad';
import { intlLocale } from './bcp47';
import { CHATA_NAHLAD } from '@/lib/chataNahlad';
import type { en } from './locales/en';

/**
 * DOGYPT i18n — ľahká vlastná vrstva (bez react-i18next, Lovable-friendly).
 *
 * - Locale slovníky = FLAT dotted kľúče (`vision.hero.headline`), aby bol lookup
 *   triviálny a fallback na EN deterministický.
 * - `en` je MASTER / zdroj pravdy typu. Ostatné locale = Partial<Dict> → chýbajúci
 *   kľúč ticho padne na EN (nikdy prázdny string).
 * - Číta `dogypt_lang` z localStorage — ten istý kľúč, ktorý LanguagePicker UŽ zapisuje.
 *   Provider reaguje na zmenu (vrátane `storage` eventu z iného tabu).
 * - Prvá návšteva (bez uloženej voľby) = autodetekcia z `navigator.languages`;
 *   do localStorage zapisuje AŽ explicitný výber v pickeri — detekcia ostáva živá
 *   (zmena jazyka prehliadača sa prejaví, kým si user sám nevyberie).
 *
 * Perf (6. 10. 2026): `sk` (316 kB) už NIE JE v hlavnom balíku — EN návštevník ho nikdy nestiahne.
 * SK návštevník ho dostane PRED prvým renderom (`preloadActiveLang` v main.tsx), takže
 * nikdy nevidí blik anglických textov.
 * Perf (P0 2026-07, staršie): `en` + `sk` boli statické importy (fallback + najčastejší jazyk),
 * zvyšných 16 locale súborov (100-150 kB každý) sa dotiahne dynamickým `import()` až
 * pri reálnom prepnutí/inicializácii jazyka — main chunk nemá ťahať všetkých 18 naraz.
 */

export type Dict = typeof en;
export type LangCode = string;

const STORAGE_KEY = 'dogypt_lang';

/* 🔴 PREKLADY SÚ V TROCH KUSOCH (perf 7. 10. 2026; `boot` pribudol 15. 12. 2026, štart appky).
   `boot` = brána appky, Vstup a krst (pár kB) · `core` = zvyšok verejného webu · `pack` = texty appky (2/3 objemu).
   Delí ich vite-plugin-i18n-split.ts, súbory locales/*.ts sa NEMENIA. `pack` sa ťahá pred obrazovkou appky
   (`ensurePackDict`, App.tsx `lazyPack`); keby ho niekto chcel skôr, `t()` ho dotiahne sám a po príchode prekreslí.
   🔴 BOOT-ONLY REŽIM (len appka): na bráne (/login, aj /pack bez session, ktorý ide na /login), /join/* a krste
   (/heroglyph/krst|ziskal) sa načíta LEN `boot` — `core` + `pack` až po prvom vykreslení v idle, pri odchode z týchto
   obrazoviek (history) alebo pri prvom kľúči, ktorý v `boot` nie je (`t()`). Web a ostatné cesty appky načítajú všetko
   ako doteraz (aj EN `core` — ten už nesedí v hlavnom balíku, ale ide súbežne s aktívnym jazykom). */
const BOOT_PATH = /^\/(login|join|heroglyph\/(krst|ziskal))(\/|$)/;
function hasSession(): boolean {
  try {
    for (let i = 0; i < window.localStorage.length; i++) if (/^sb-.*-auth-token$/.test(window.localStorage.key(i) || '')) return true;
  } catch { /* bez úložiska = bez session */ }
  return false;
}
/** Appka otvorená na bráne/Vstupe/krste (nie na /pack so session). Rozhodne sa raz pri štarte. */
const BOOT_ONLY: boolean = typeof window !== 'undefined' && IS_APP
  && (BOOT_PATH.test(window.location.pathname) || (/^\/pack\/?$/.test(window.location.pathname) && !hasSession()));
// V boot-only režime `core`/`pack` zatiaľ nechceme; `ensureRest()` to prepne.
let restWanted = !BOOT_ONLY;
const enBoot0 = enBoot as Record<string, string>;
const DICTS: Record<string, Record<string, string>> = { en: { ...enBoot0 } };

type Part = () => Promise<{ default: Record<string, string> }>;
type PartName = 'boot' | 'core' | 'pack';
// Kľúče musia matchovať LanguagePicker `label` kódy. Virtuálne moduly = literály (Vite ich musí vidieť).
const loaders: Record<string, Record<PartName, Part>> = {
  en: { boot: () => Promise.resolve({ default: enBoot0 }), core: () => import('virtual:i18n/en/core'), pack: () => import('virtual:i18n/en/pack') },
  sk: { boot: () => import('virtual:i18n/sk/boot'), core: () => import('virtual:i18n/sk/core'), pack: () => import('virtual:i18n/sk/pack') },
  cs: { boot: () => import('virtual:i18n/cs/boot'), core: () => import('virtual:i18n/cs/core'), pack: () => import('virtual:i18n/cs/pack') },
  pol: { boot: () => import('virtual:i18n/pol/boot'), core: () => import('virtual:i18n/pol/core'), pack: () => import('virtual:i18n/pol/pack') },
  ukr: { boot: () => import('virtual:i18n/ukr/boot'), core: () => import('virtual:i18n/ukr/core'), pack: () => import('virtual:i18n/ukr/pack') },
  deu: { boot: () => import('virtual:i18n/deu/boot'), core: () => import('virtual:i18n/deu/core'), pack: () => import('virtual:i18n/deu/pack') },
  esp: { boot: () => import('virtual:i18n/esp/boot'), core: () => import('virtual:i18n/esp/core'), pack: () => import('virtual:i18n/esp/pack') },
  fra: { boot: () => import('virtual:i18n/fra/boot'), core: () => import('virtual:i18n/fra/core'), pack: () => import('virtual:i18n/fra/pack') },
  prt: { boot: () => import('virtual:i18n/prt/boot'), core: () => import('virtual:i18n/prt/core'), pack: () => import('virtual:i18n/prt/pack') },
  rus: { boot: () => import('virtual:i18n/rus/boot'), core: () => import('virtual:i18n/rus/core'), pack: () => import('virtual:i18n/rus/pack') },
  ita: { boot: () => import('virtual:i18n/ita/boot'), core: () => import('virtual:i18n/ita/core'), pack: () => import('virtual:i18n/ita/pack') },
  chn: { boot: () => import('virtual:i18n/chn/boot'), core: () => import('virtual:i18n/chn/core'), pack: () => import('virtual:i18n/chn/pack') },
  jpn: { boot: () => import('virtual:i18n/jpn/boot'), core: () => import('virtual:i18n/jpn/core'), pack: () => import('virtual:i18n/jpn/pack') },
  ind: { boot: () => import('virtual:i18n/ind/boot'), core: () => import('virtual:i18n/ind/core'), pack: () => import('virtual:i18n/ind/pack') },
  ara: { boot: () => import('virtual:i18n/ara/boot'), core: () => import('virtual:i18n/ara/core'), pack: () => import('virtual:i18n/ara/pack') },
  kor: { boot: () => import('virtual:i18n/kor/boot'), core: () => import('virtual:i18n/kor/core'), pack: () => import('virtual:i18n/kor/pack') },
  nld: { boot: () => import('virtual:i18n/nld/boot'), core: () => import('virtual:i18n/nld/core'), pack: () => import('virtual:i18n/nld/pack') },
  tur: { boot: () => import('virtual:i18n/tur/boot'), core: () => import('virtual:i18n/tur/core'), pack: () => import('virtual:i18n/tur/pack') },
};

/** Ktoré kusy (`<jazyk>:boot|core|pack`) sú už v DICTS. EN `boot` je statický. */
const loaded = new Set<string>(['en:boot']);
// In-flight promises, aby sa ten istý kus nesťahoval viackrát paralelne.
const pendingParts: Record<string, Promise<void> | undefined> = {};
const dictListeners = new Set<() => void>();

function loadPart(lang: LangCode, part: PartName): Promise<void> {
  const id = `${lang}:${part}`;
  if (loaded.has(id) || !loaders[lang]) return Promise.resolve();
  if (pendingParts[id]) return pendingParts[id]!;
  const p = loaders[lang][part]()
    .then((m) => {
      DICTS[lang] = { ...(DICTS[lang] ?? {}), ...m.default };
      loaded.add(id);
      dictListeners.forEach((f) => f());
    })
    // Sieť/chunk zlyhal — fallback na EN, skúsi sa znova pri ďalšom volaní.
    .catch(() => {})
    .finally(() => { delete pendingParts[id]; });
  pendingParts[id] = p;
  return p;
}

/** Jadro (`core`) aktívneho jazyka + EN ako fallback — všetko okrem textov appky. */
function loadCore(lang: LangCode): Promise<void> {
  const mine = loadPart(lang, 'core');
  return lang === 'en' ? mine : Promise.all([mine, loadPart('en', 'core')]).then(() => {});
}

/** Appka otvorená na bráne/Vstupe/krste — main.tsx vtedy NEŤAHÁ texty appky vopred (prídu v idle). */
export const isBootOnly = (): boolean => BOOT_ONLY && !restWanted;

/** Zvyšok slovníka po boot-only štarte (brána/Vstup/krst). Idempotentné; po príchode prekreslí listener. */
export function ensureRest(): Promise<void> {
  restWanted = true;
  return Promise.all([loadPart(readStoredLang(), 'boot'), loadCore(readStoredLang())]).then(() => {});
}

/** Texty appky /pack pre aktívny jazyk (+ EN ako fallback). App.tsx s nimi čaká pred obrazovkou appky. */
let packWanted = false;
let enPackScheduled = false;
export function ensurePackDict(): Promise<void> {
  packWanted = true;
  restWanted = true;
  const lang = readStoredLang();
  // Aktívny jazyk hneď; EN fallback až po prvom vykreslení (jeden slovník menej pred obrazovkou).
  // Kým EN nepríde, chýbajúci kľúč padne na `tx(kľúč, fallback)`; po príchode listener prekreslí.
  if (lang !== 'en' && !enPackScheduled && !loaded.has('en:pack')) {
    enPackScheduled = true;
    const go = () => { void loadPart('en', 'pack'); };
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) (window as any).requestIdleCallback(go, { timeout: 3000 });
    else setTimeout(go, 1500);
  }
  return Promise.all([loadPart(lang, 'pack'), loadCore(lang)]).then(() => {});
}

/** Dotiahne jazyk, ktorý sa vykreslí ako prvý — main.tsx s ním počká na prvý render (len pre ne-EN). */
export function preloadActiveLang(): Promise<void> {
  return loadLang(readStoredLang());
}

/** `boot` vždy; `core` (+ EN `core`) len keď sa smie; texty appky len vtedy, keď už sú pre EN (človek je v appke). */
function loadLang(lang: LangCode): Promise<void> {
  const parts: Promise<void>[] = [loadPart(lang, 'boot')];
  if (restWanted) parts.push(loadCore(lang));
  if (packWanted) parts.push(loadPart(lang, 'pack'));
  return Promise.all(parts).then(() => {});
}

// Boot-only režim: zvyšok slovníka v idle po vykreslení brány, a hneď keď sa človek presunie mimo bránu/Vstup/krst
// (pushState/replaceState/popstate). Dovtedy sa o ne nikto nestará — brána ide na pár kB namiesto 560 kB.
if (BOOT_ONLY && typeof window !== 'undefined') {
  const leave = () => { void ensureRest(); };
  for (const m of ['pushState', 'replaceState'] as const) {
    const orig = window.history[m];
    window.history[m] = function (this: History, ...a: Parameters<History['pushState']>) {
      const r = orig.apply(this, a);
      // Presun v rámci boot-only obrazoviek (login → join → krst) slovník nepotrebuje; ostatné áno.
      if (!BOOT_PATH.test(window.location.pathname)) leave();
      return r;
    } as typeof orig;
  }
  window.addEventListener('popstate', () => { if (!BOOT_PATH.test(window.location.pathname)) leave(); });
  // Po vykreslení brány + 1,2 s pokoja (`afterLoad`), potom ešte idle okno — nie hneď, nech sa ukáže brána a jej obrázky.
  void afterLoad().then(() => {
    const go = () => { void ensureRest().then(() => ensurePackDictLater()); };
    if ('requestIdleCallback' in window) (window as any).requestIdleCallback(go, { timeout: 4000 });
    else setTimeout(go, 2000);
  });
}
/** Texty appky na pozadí (po prihlásení bránou sa otvára /pack — bude už pripravené). */
function ensurePackDictLater(): Promise<void> { return ensurePackDict(); }

// RTL jazyky — pre post-launch (ar). Latinkové/cyrilické launch-set langs ostávajú ltr.
const RTL_LANGS = new Set(['ara', 'ar']);

// Prehliadačový jazyk (BCP-47 primárny subtag) → interný locale kód.
// Kľúče musia pokrývať všetky jazyky v `DICTS`/`loaders` (18 launch-set).
const BROWSER_LANG_MAP: Record<string, LangCode> = {
  en: 'en', sk: 'sk', cs: 'cs', pl: 'pol', uk: 'ukr', de: 'deu',
  es: 'esp', fr: 'fra', pt: 'prt', ru: 'rus', it: 'ita', zh: 'chn',
  ja: 'jpn', hi: 'ind', ar: 'ara', ko: 'kor', nl: 'nld', tr: 'tur',
};

// Slovenská adresa = slovenská stránka (22. 12. 2026). Googlebot chodí s angličtinou, takže `/nasiel-som-psa` videl ako „Found dog“
// a na „našiel som psa“ by ju nikdy neukázal. Platí LEN namiesto angličtiny: Čech dostane češtinu, Nemec nemčinu, zvolený jazyk vždy vyhrá.
// Meria sa raz pri načítaní stránky — po odchode na inú obrazovku sa jazyk uprostred návštevy nesmie prepnúť.
const URL_SK = typeof window !== 'undefined' && /^\/nasiel-som-psa\/?$/.test(window.location.pathname);

/** Jazyk podľa prehliadača — prvý podporovaný z `navigator.languages`, inak EN (na slovenskej adrese SK). */
function detectBrowserLang(): LangCode {
  const fallback: LangCode = URL_SK ? 'sk' : 'en';
  if (typeof navigator === 'undefined') return fallback;
  const candidates = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of candidates) {
    if (!tag) continue;
    const mapped = BROWSER_LANG_MAP[tag.toLowerCase().split('-')[0]];
    if (mapped) return mapped === 'en' ? fallback : mapped;
  }
  return fallback;
}

function readStoredLang(): LangCode {
  if (typeof window === 'undefined') return 'en';
  // Mockup v DOGYPTLANDE je vždy SK (Matej 12. 10.) — uložená voľba lokálu (bola `cs`) ho nesmie prepnúť
  if (CHATA_NAHLAD) return 'sk';
  try {
    return window.localStorage.getItem(STORAGE_KEY) || detectBrowserLang();
  } catch {
    return detectBrowserLang();
  }
}

// key je `string` (nie `keyof Dict`), aby fungovali dynamické kľúče
// (napr. `vision.beat.${id}.tag`). Chýbajúci kľúč → fallback na EN, inak na samotný kľúč.
type TFunction = (key: string, vars?: Record<string, string | number>) => string;

type LanguageContextValue = {
  lang: LangCode;
  setLang: (lang: LangCode) => void;
  t: TFunction;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<LangCode>(readStoredLang);

  // Aplikuj jazyk na <html> (lang + dir) pri každej zmene.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    // ISO kód, nie náš interný (`ukr`, `chn`…): neznámy kód = Chrome na Androide
    // hádal jazyk a ponúkal/robil vlastný preklad (Alenka, Belga — 14. 10. 2026).
    document.documentElement.lang = intlLocale(lang);
    document.documentElement.dir = RTL_LANGS.has(lang) ? 'rtl' : 'ltr';
  }, [lang]);

  // ── JAZYK PATRÍ K ÚČTU, NIE LEN DO PREHLIADAČA ─────────────────────────────
  // Auth maily (reset hesla, magic link, potvrdenie adresy) posiela edge funkcia
  // `auth-send-email` a jediné, čo o adresátovi vie, je `user_metadata.lang` —
  // localStorage z prehliadača sa k nej nedostane. Bez tohto zápisu by aj Slovák,
  // ktorý má appku po slovensky, dostal reset hesla po anglicky.
  //
  // ⚠️ Zápis je POHODLIE, nie podmienka: bez session sa ticho preskočí a chyba sa
  //    nikde neprejaví. Čítame `getSession()` (lokálne), nie `getUser()` (sieť),
  //    a zapisujeme LEN pri rozdiele — inak by to bolo volanie na každé načítanie.
  const [authTik, setAuthTik] = useState(0);
  useEffect(() => {
    let off: (() => void) | null = null;
    let zrusene = false;
    getSupabase().then((supabase) => {
      if (zrusene) return;
      const { data } = supabase.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_IN' || event === 'USER_UPDATED') setAuthTik((n) => n + 1);
      });
      off = () => data.subscription.unsubscribe();
    }).catch(() => {});
    return () => { zrusene = true; off?.(); };
  }, []);

  useEffect(() => {
    let zrusene = false;
    (async () => {
      try {
        const supabase = await getSupabase();
        const { data } = await supabase.auth.getSession();
        const u = data.session?.user;
        if (!u || zrusene) return;
        if ((u.user_metadata as Record<string, unknown> | undefined)?.lang === lang) return;
        await supabase.auth.updateUser({ data: { lang } });
      } catch {
        /* jazyk v konte je pohodlie — jeho zlyhanie nesmie nič zastaviť */
      }
    })();
    return () => { zrusene = true; };
  }, [lang, authTik]);

  // Sync naprieč tabmi.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) setLangState(e.newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Dotiahni locale chunk pri každej zmene jazyka (no-op pre en/sk/už-natiahnuté).
  // `dictsTick` len vynúti re-render (a novú identitu `t`) po dorazení chunku —
  // dovtedy `t()` transparentne fallbackuje na EN vďaka lookupu nižšie.
  const [dictsTick, setDictsTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    loadLang(lang).then(() => {
      if (!cancelled) setDictsTick((n) => n + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [lang]);

  const setLang = useCallback((next: LangCode) => {
    setLangState(next);
    try { window.localStorage.setItem(STORAGE_KEY, next); } catch {}
  }, []);

  // Kus prekladov dorazil (napr. texty appky) ⇒ prekresliť.
  useEffect(() => {
    const f = () => setDictsTick((n) => n + 1);
    dictListeners.add(f);
    return () => { dictListeners.delete(f); };
  }, []);

  const t = useCallback<TFunction>((key, vars) => {
    const dict = DICTS[lang] ?? DICTS.en;
    const value = dict[key] ?? DICTS.en[key];
    // Kľúč appky bez natiahnutého kusu ⇒ dotiahni ho (po príchode prekreslí listener nižšie).
    if (value === undefined) {
      if (key.startsWith('pack.') && !isBootKey(key) && !loaded.has(`${lang}:pack`)) void ensurePackDict();
      // Boot-only režim: kľúč mimo `boot` (obrazovka, ktorú sme nečakali) ⇒ dotiahni zvyšok hneď, prekreslí sa po príchode.
      else if (!restWanted && !isBootKey(key)) void ensureRest();
    }
    // ⚥ = tvar podľa pohlavia „muž|žena|neuvedené“ (14. 10. 2026, Alenka: „Slobodný“ pre ženu).
    // Volajúci pošle `{ rod: human.gender }`; bez neho ide tvar „Slobodný/á“, nikdy surový text.
    if (value?.startsWith('⚥')) {
      const [m, f, x] = value.slice(1).split('|');
      const g = vars?.rod;
      return interpolate(g === 'male' ? m : g === 'female' ? (f ?? m) : (x ?? m), vars);
    }
    return interpolate(value ?? key, vars);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dictsTick force-refreshes `t` identity once a lazy locale chunk lands
  }, [lang, dictsTick]);

  const value = useMemo<LanguageContextValue>(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

function useLanguageContext(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage/useT must be used within <LanguageProvider>');
  return ctx;
}

/** `const t = useT();  t('vision.hero.headline')` */
export function useT(): TFunction {
  return useLanguageContext().t;
}

/** `const { lang, setLang } = useLang();` — pre LanguagePicker / PageNav menu. */
export function useLang(): { lang: LangCode; setLang: (lang: LangCode) => void } {
  const { lang, setLang } = useLanguageContext();
  return { lang, setLang };
}
