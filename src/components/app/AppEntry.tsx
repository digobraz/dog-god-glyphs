import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useLang, useT } from '@/i18n/LanguageContext';
import LanguagePicker from '@/components/LanguagePicker';
import NavMedallion, { NAV_MEDALLION_CSS } from '@/components/lab/NavMedallion';
import dogyptHead2026 from '@/assets/dogypt-hlava-2026.webp';
import { SNIFFER_HEART } from '@/components/pack/buddy/SnifferLogo';
import { AINUBIS } from '@/components/pack/ainubisSkin';
import { LAPIS, LAPIS_BTN_SHADOW } from '@/components/pack/navGoldSkin';
import {
  FONT_TITLE, FONT_UI, PACK_BOX, PACK_HEAD, PACK_R, PACK_SHADOW, PACK_SPACE, PACK_TEXT, PACK_THEME,
  PACK_VEIL, PAGE_AIR, PF_FIELD_CSS, PILL_CSS,
} from '@/components/pack/packTheme';
import { LAB } from '@/lib/labTheme';
import { sizedUrl } from '@/services/cloudinaryService';
import ainubisHead from '@/assets/ainubis-head.webp';
import { APP_NEW, GATE_BEFORE_KRST } from '@/lib/packFlags';
import { AI_LOGO } from '@/components/pack/ainubis/3d/zaklad';
const ainubisFace = APP_NEW ? AI_LOGO : ainubisHead;
import doorImg from '@/assets/app/brana-dvere.webp';
import pawImg from '@/assets/app/dotyk-labka.webp';
import handImg from '@/assets/app/dotyk-ruka.webp';
import hlava2026 from '@/assets/app/hlava-2026.svg';
import { RulesSheet, termsOk } from '@/components/app/TermsGate';
import { AppWelcome } from '@/components/app/AppWelcome';
import { callLogin, readPending, registerFreeInApp, savePending, type PubDog, type Sent } from '@/lib/appRegister';
import { FLOW_FIRST_STEP, ONBOARD_V2 } from '@/lib/flowMode';
import { hekthorFace } from '@/lib/hekthorFaces';
import { useDogyptStore } from '@/store/dogyptStore';
import { clearFlowDraft } from '@/lib/flowDraft';
import { requestAppPush } from '@/lib/appPush';
import { IS_APP } from '@/lib/isApp';
import { needsKrst, needsKrstSummary, setKrst, KRST_START, KRST_SUMMARY } from '@/lib/krst';

// ════════════════════════════════════════════════════════════════════════════
// PRVÉ OTVORENIE APPKY (20. 10. 2026)
// ────────────────────────────────────────────────────────────────────────────
// Zdroj pravdy = hárok `plany/nakres-appka-prve-otvorenie-v2.html` (schválený),
// zadanie `plany/zadanie-appka-prve-otvorenie-2026-10-20.md`.
// Tok LOCKED 20. 10.: BRÁNA → DOTYK → ČÍSLO → KÓD → POVOLENIA → (wizard v /pack) → DOMOV.
// 🆕 7. 11. 2026 (registrácia zadarmo, nákres `plany/nakresy/registracia-appka-2026-11-07/`):
//    BRÁNA → DOTYK → ROZCESTIE → (MÁM ÚČET: ČÍSLO → KÓD) | (VYTVOR HEROGLYF: heroflow v appke →
//    odhalenie zapíše hosťa a pošle kód → KÓD v podobe „Ulož heroglyf“, `sent.save`) → … DOMOV.
//
// Kedy: appka bez session (`/pack` bez session pošle na `/login`, Login.tsx sem).
// So session sa brána nekreslí vôbec — človek ide rovno DOMOV.
// Na webe ju ukáže `/login?app=1` (náhľad); bežný web /login sa nemení.
//
// Prihlásenie = edge funkcia `app-login`: číslo psa → kód na mail majiteľa → overenie
// na serveri → session. E-mail majiteľa appka nikdy nedostane, len zamaskovaný tvar.
// Hosť dostane namiesto kódu mail s odkazom na platbu — appka to nevie a neukáže.
// ════════════════════════════════════════════════════════════════════════════

type Step = 'wait' | 'gate' | 'touch' | 'roz' | 'number' | 'code' | 'welcome' | 'rules' | 'perm';

/** Povolenia sa pýtajú raz na zariadení — potom už len DOMOV. */
/** Po koľkých ms sa „Poslať kód znova“ odomkne. */
const RESEND_COOLDOWN_MS = 30_000;
const PERM_KEY = 'dogypt_app_perm_v1';
const permAsked = () => { try { return localStorage.getItem(PERM_KEY) === '1'; } catch { return false; } };
const markPermAsked = () => { try { localStorage.setItem(PERM_KEY, '1'); } catch { /* súkromné okno */ } };

/** Dvere = obraz 9:16, prikrytý na celú obrazovku (cover). Stred a polomer medailónu sú
 *  zlomky ŠÍRKY obrazu — odmerané v hárku (variant 4 VITRÁŽ · PSY: cx .5 · cy .44 · r .29).
 *  Geometria je ROVNICA z rozmeru okna, nie meranie vykresleného obrazu. */
const DOOR = { aspectW: 9, aspectH: 16, cx: 0.5, cy: 0.44, r: 0.29 };
/** Časy z hárku: medailón sa pootočí (0,9 s) → krídla odídu (1,1 s) · dotyk 2,2 s. */
const T_MEDAL = 900;
const T_LEAVES = 1100;
const T_TOUCH = 2200;

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function useWindowSize() {
  const [s, setS] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const on = () => setS({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return s;
}

// ── 1 · BRÁNA ────────────────────────────────────────────────────────────────
function Gate({ onDone }: { onDone: () => void }) {
  const t = useT();
  const { w, h } = useWindowSize();
  const [open, setOpen] = useState(false);
  // Na výšku dvere prikryjú celú obrazovku (cover); na širokom okne (PC, tablet na šírku) by cover
  // nafúkol medailón cez celé okno — tam stoja dvere celé na výšku v strede, po bokoch papyrus.
  const s = w / h > 0.75 ? h / DOOR.aspectH : Math.max(w / DOOR.aspectW, h / DOOR.aspectH);
  const iw = DOOR.aspectW * s, ih = DOOR.aspectH * s;
  const ox = (w - iw) / 2, oy = (h - ih) / 2;
  const cx = ox + DOOR.cx * iw, cy = oy + DOOR.cy * ih, r = DOOR.r * iw;
  // Výrez v pravom krídle o 1 px menší ako medailón — inak cez vyhladený okraj presvitá podklad.
  const hole = `radial-gradient(circle ${r - 1}px at ${cx}px ${cy}px, transparent ${r - 1}px, #000 ${r - 0.5}px)`;
  const bg = { backgroundImage: `url(${doorImg})`, backgroundSize: `${iw}px ${ih}px`, backgroundPosition: `${ox}px ${oy}px` };

  const enter = () => {
    if (open) return;
    setOpen(true);
    window.setTimeout(onDone, reduced() ? 200 : T_MEDAL + T_LEAVES);
  };

  return (
    <div className={`ae-gate${open ? ' is-open' : ''}`}>
      <div className="ae-leaf ae-leaf--r" style={{ WebkitMaskImage: hole, maskImage: hole }}>
        <i style={{ ...bg, clipPath: `inset(0 0 0 ${cx}px)` }} />
      </div>
      <div className="ae-leaf ae-leaf--l">
        <i style={{ ...bg, clipPath: `inset(0 ${w - cx}px 0 0)` }} />
        <div className="ae-medal" style={{ transformOrigin: `${cx}px ${cy}px` }}>
          <div className="ae-medal-at" style={{ left: cx, top: cy, ['--medal-k' as string]: (2 * r / 100).toFixed(3) }}>
            <NavMedallion still flat face={<b className="ae-medal-logo" style={{ WebkitMaskImage: `url(\"${hlava2026}\")`, maskImage: `url(\"${hlava2026}\")` }} />} />
          </div>
        </div>
      </div>
      <button type="button" className="pk-pill pk-pill--tap ae-enter" onClick={enter}>
        {t('appEntry.enter')}
      </button>
    </div>
  );
}

// ── 2 · DOTYK ────────────────────────────────────────────────────────────────
function Touch({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const id = window.setTimeout(onDone, reduced() ? 300 : T_TOUCH + 400);
    return () => window.clearTimeout(id);
  }, [onDone]);
  return (
    <div className="ae-touch" onClick={onDone}>
      <div className="ae-touch-glow" />
      <div className="ae-touch-img ae-touch-paw" style={{ backgroundImage: `url(${pawImg})` }} />
      <div className="ae-touch-img ae-touch-hand" style={{ backgroundImage: `url(${handImg})` }} />
    </div>
  );
}

// ── 2b · ROZCESTIE ───────────────────────────────────────────────────────────
function Roz({ onHave }: { onHave: () => void }) {
  const t = useT();
  const tx = (key: string, fallback: string) => { const v = t(key); return v === key ? fallback : v; };
  const navigate = useNavigate();
  const create = () => navigate(ONBOARD_V2 ? '/join/hello' : FLOW_FIRST_STEP);
  // BRÁNA E (Matej 13. 12. 2026: „daj e a tu bodku za ainubisom daj zelenú ako keby online“) — bez karty,
  // AINUBIS · strážca brány s menovkou, reč v bubline, Vytvoriť účet / Už mám účet. Nákres
  // `plany/nakresy/seria-zdravie-2026-12-13/sb-brana.html?v=E`.
  return (
    <div className="ae-screen ae-g2">
      {/* Jazyk aj na bráne, tá istá pilulka ako v „Mám účet“ (Matej 13. 12. 2026: *„hore v strede chýba pils s výberom jazykov“*). */}
      <div className="ae-flag"><LanguagePicker variant="flow" /></div>
      <div className="ae-g2-top">
        <div className="ae-g2-idt">
          <img className="ae-g2-img" src="/icons/ainubis-pes.webp" alt="" draggable={false} />
          <div className="ae-g2-who">
            <span className="ae-g2-nm"><span>AI</span>NUBIS</span><i aria-hidden="true" />
            <span className="ae-g2-rl">{tx('appEntry.gate2.guard', 'gatekeeper')}</span>
          </div>
        </div>
        <div className="ae-g2-bub">
          <h1 className="ae-g2-h"><b>{tx('appEntry.gate2.title1', 'Stop!')}</b> {tx('appEntry.gate2.title2', 'Who are you?')}</h1>
          <p className="ae-g2-sub">{tx('appEntry.gate2.sub', 'I know dogs by their scent. People by their account.')}</p>
        </div>
      </div>
      <div className="ae-g2-btns">
        <button type="button" className="pk-b3 pk-b3--lapis ae-g2-cta" onClick={create}>{tx('appEntry.gate2.create', 'Create account')}</button>
        <button type="button" className="pk-b3 ae-g2-cta" onClick={onHave}>{tx('appEntry.gate2.have', 'I have an account')}</button>
      </div>
    </div>
  );
}

// ── 3 · ČÍSLO ────────────────────────────────────────────────────────────────
function NumberStep({ onSent, onBack }: { onSent: (s: Sent) => void; onBack: () => void }) {
  const t = useT();
  const tx = (key: string, fallback: string) => { const v = t(key); return v === key ? fallback : v; };
  const { lang } = useLang();
  const [num, setNum] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sheet, setSheet] = useState(false);
  const [mail, setMail] = useState('');

  const errOf = (status: number, e: unknown) =>
    status === 429 ? t('appEntry.err.rate') : e === 'not_found' ? t('appEntry.err.notFound') : t('appEntry.err.net');

  const sendNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = num.replace(/\D/g, '');
    if (!n || busy) return;
    setBusy(true); setErr('');
    try {
      const { status, data } = await callLogin({ action: 'send', number: Number(n), lang });
      if (data.ok) onSent({ masked: String(data.masked), codeLength: Number(data.codeLength) || 8, dogs: (data.dogs as PubDog[]) ?? [], entered: Number(n) });
      else setErr(errOf(status, data.error));
    } catch { setErr(t('appEntry.err.net')); }
    setBusy(false);
  };

  const sendMail = async (e: React.FormEvent) => {
    e.preventDefault();
    const m = mail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m) || busy) return;
    setBusy(true); setErr('');
    try {
      const { status, data } = await callLogin({ action: 'send', email: m, lang });
      if (data.ok) onSent({ masked: String(data.masked), codeLength: Number(data.codeLength) || 8, dogs: [], email: m });
      else setErr(errOf(status, data.error));
    } catch { setErr(t('appEntry.err.net')); }
    setBusy(false);
  };

  // „NEVIEM ČÍSLO PSA“ PREPNE TO ISTÉ OKNO NA MAIL (Matej 13. 12. 2026: *„po kliku je len záblesk popupu ale nedá sa tam
  // napísať mail“*). Šuplík v iPhone hneď zavrel ten istý ťuk (prešiel na závoj pod ním). Žiadny popup: nadpis, veta
  // a pole sa vymenia na mieste, Späť vráti číslo.
  const isMail = sheet;
  // „MÁM ÚČET“ V ŠATE BRÁNY (Matej 14. 12. 2026: *„tú obrazovku treba dať do brandu“*) — tie isté prvky ako Stoj!:
  // AINUBIS s menovkou, otázka v bubline, pole pod ňou, 3D lapisové CTA dole. Nový tvar nevzniká.
  return (
    <div className="ae-screen ae-g2">
      <div className="ae-flag"><LanguagePicker variant="flow" /></div>
      <form id="ae-acc" className="ae-g2-top" onSubmit={isMail ? sendMail : sendNumber}>
        <div className="ae-g2-idt">
          <img className="ae-g2-img ae-g2-img--sm" src="/icons/ainubis-pes.webp" alt="" draggable={false} />
          <div className="ae-g2-who">
            <span className="ae-g2-nm"><span>AI</span>NUBIS</span><i aria-hidden="true" />
            <span className="ae-g2-rl">{t('appEntry.gate2.guard')}</span>
          </div>
        </div>
        <div className="ae-g2-bub">
          <h1 className="ae-g2-h"><b>{t(isMail ? 'appEntry.mail.title' : 'appEntry.number.title')}</b></h1>
          <p className="ae-g2-sub">{t(isMail ? 'appEntry.mail.sub' : 'appEntry.number.sub')}</p>
        </div>
        {isMail ? (
          <input
            key="mail" className="ae-mail pf-field" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off"
            enterKeyHint="send" placeholder="meno@mail.com" value={mail} onChange={(e) => setMail(e.target.value)}
          />
        ) : (
          <label className="ae-num pf-field">
            <span aria-hidden>#</span>
            <input
              key="num" inputMode="numeric" pattern="[0-9]*" autoComplete="off" aria-label={t('appEntry.number.title')} enterKeyHint="go"
              value={num} onChange={(e) => setNum(e.target.value.replace(/\D/g, '').slice(0, 7))}
            />
          </label>
        )}
        {err && <p className="ae-err" role="alert">{err}</p>}
      </form>
      <div className="ae-g2-btns">
        <button type="submit" form="ae-acc" className="pk-b3 pk-b3--lapis ae-g2-cta" disabled={isMail ? busy || !mail.trim() : !num || busy}>
          {t(isMail ? 'appEntry.mail.send' : 'appEntry.continue')}
        </button>
        <div className="ae-g2-links">
          {!isMail && <button type="button" className="ae-link" onClick={() => { setErr(''); setSheet(true); }}>{t('appEntry.noNumber')}</button>}
          <button type="button" className="ae-link ae-link--quiet" onClick={() => { if (isMail) { setErr(''); setSheet(false); } else onBack(); }}>{t('appEntry.number.back')}</button>
        </div>
        {/* Súhlas s podmienkami = výslovné SÚHLASÍM po kóde (`TermsGate.tsx`, 31. 10.), nie pasívny riadok tu. */}
      </div>
    </div>
  );
}

// ── 4 · KÓD ──────────────────────────────────────────────────────────────────
function Dogs({ dogs, me }: { dogs: PubDog[]; me?: number }) {
  if (!dogs.length) return null;
  // Veľkosti z hárku: 1 pes 72 · do 4 v rade 46 · viac v dvoch radoch 44.
  const dw = dogs.length === 1 ? 72 : dogs.length <= 4 ? 46 : 44;
  return (
    <div className="ae-dogs" style={{ ['--dw' as string]: `${dw}px` }}>
      {dogs.map((d) => (
        <div key={d.n} className="ae-dog">
          <span
            className={`ae-av${d.n === me ? ' is-me' : ''}`}
            style={d.photo ? { backgroundImage: `url(${sizedUrl(d.photo, 216)})` } : undefined}
          >
            <b>#{d.n}</b>
          </span>
          <span className="ae-dog-name">{(d.name ?? '').toUpperCase()}</span>
        </div>
      ))}
    </div>
  );
}

function CodeStep({ sent, onIn, onOther, onSent }: { sent: Sent; onIn: () => void; onOther: () => void; onSent: (s: Sent) => void }) {
  const t = useT();
  const { lang } = useLang();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [again, setAgain] = useState(false);
  // „Ulož heroglyf“: oprava preklepu v e-maile (psy sú už zapísané pod pôvodným).
  const [fix, setFix] = useState(false);
  const [fixMail, setFixMail] = useState(sent.email ?? '');
  const inputRef = useRef<HTMLInputElement>(null);
  const N = sent.codeLength;
  const who = sent.entered !== undefined ? { number: sent.entered } : { email: sent.email };

  const submit = useCallback(async (c: string) => {
    if (c.length !== N || busy) return;
    setBusy(true); setErr('');
    try {
      const { status, data } = await callLogin({ action: 'verify', code: c, ...who });
      if (data.ok && data.access_token && data.refresh_token) {
        const { error } = await supabase.auth.setSession({
          access_token: String(data.access_token), refresh_token: String(data.refresh_token),
        });
        if (error) throw error;
        onIn();
        return;
      }
      setErr(status === 429 ? t('appEntry.err.rate') : t('appEntry.err.badCode'));
      setCode('');
    } catch { setErr(t('appEntry.err.net')); }
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `who` je odvodené zo `sent`, ktoré sa na tomto kroku nemení
  }, [N, busy, onIn, t, sent]);

  // iOS nad neviditeľným poľom neponúkne „Vložiť“ — kód zo schránky preto berie tlačidlo.
  const paste = async () => {
    try {
      const c = (await navigator.clipboard.readText()).replace(/\D/g, '').slice(0, N);
      if (!c) { setErr(t('appEntry.code.pasteHint')); inputRef.current?.focus(); return; }
      setErr('');
      setCode(c);
      if (c.length === N) void submit(c);
    } catch {
      // iOS niekedy schránku nevydá (alebo človek neťukol na systémové „Vložiť“) — pole dostane fokus a povie, čo urobiť.
      setErr(t('appEntry.code.pasteHint'));
      inputRef.current?.focus();
    }
  };

  // `callLogin` pri 429/5xx NEHÁDŽE — vracia `{status,data}`. Bez kontroly sa „Poslané“ ukázalo
  // aj nad odmietnutým pokusom a tlačidlo ostalo vypnuté navždy. Teraz: chyba podľa stavu
  // a po RESEND_COOLDOWN_MS sa dá poslať znova.
  const againTimer = useRef<number | null>(null);
  useEffect(() => () => { if (againTimer.current) window.clearTimeout(againTimer.current); }, []);
  const resend = async (): Promise<boolean> => {
    if (again) return true;   // kód práve odišiel — druhý sa neposiela
    setErr('');
    setAgain(true);
    let ok = false;
    try {
      const { status, data } = await callLogin({ action: 'send', lang, ...who });
      ok = status >= 200 && status < 300 && data.ok !== false;
      if (!ok) setErr(status === 429 ? t('appEntry.err.rate') : t('appEntry.err.net'));
    } catch { setErr(t('appEntry.err.net')); }
    if (againTimer.current) window.clearTimeout(againTimer.current);
    if (ok) againTimer.current = window.setTimeout(() => setAgain(false), RESEND_COOLDOWN_MS);
    else setAgain(false);
    return ok;
  };

  // Oprava e-mailu: edge prepíše e-mail hosťovských psov, ak príde id psa + pôvodný e-mail
  // (`create-checkout`, vetva hosť). Store flowu žije, kým sa kód neoverí — po reloade už nie.
  const sendFixed = async () => {
    const m = fixMail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m) || busy) { setErr(t('appEntry.save.badMail')); return; }
    setBusy(true); setErr('');
    if (m.toLowerCase() === (sent.email ?? '').toLowerCase()) {
      // Zlyhané poslanie necháva opravu otvorenú s chybou — inak by zmizla aj s hláškou.
      try { if (await resend()) setFix(false); } finally { setBusy(false); }
      return;
    }
    useDogyptStore.getState().setEmail(m);
    let r: Awaited<ReturnType<typeof registerFreeInApp>>;
    try { r = await registerFreeInApp(lang); } catch { setErr(t('appEntry.err.net')); setBusy(false); return; }
    if (r.ok) {
      const p = readPending();
      if (p) onSent(p);
      setFix(false); setAgain(true); setCode('');
      // Audit 22. 12. 2026 (2. kolo): bez časovača ostalo „Poslať kód znova" po oprave adresy mŕtve.
      if (againTimer.current) window.clearTimeout(againTimer.current);
      againTimer.current = window.setTimeout(() => setAgain(false), RESEND_COOLDOWN_MS);
    } else {
      setErr(t(r.error === 'lost' ? 'appEntry.save.lost' : r.error === 'email' ? 'appEntry.save.badMail' : 'appEntry.err.net'));
    }
    setBusy(false);
  };

  const dogsFace = sent.save ? (
    <img className="ae-guard" src={ainubisFace} alt="AINUBIS" />
  ) : <Dogs dogs={sent.dogs} me={sent.entered} />;
  const [mailBefore, mailAfter = ''] = t('appEntry.save.sub').split('{mail}');

  return (
    <div className="ae-screen">
      <form className="ae-body" onSubmit={(e) => { e.preventDefault(); void submit(code); }}>
        {dogsFace}
        <h1 className="ae-title">{sent.save ? t('appEntry.save.title') : t('appEntry.code.title')}</h1>
        {!sent.save && <p className="ae-sub">{t('appEntry.code.sub', { mail: sent.masked })}</p>}
        {sent.save && !fix && (
          <p className="ae-sub">
            {mailBefore}<b>{sent.email}</b>{mailAfter} ·{' '}
            <button type="button" className="ae-link ae-link--inl" onClick={() => { setFixMail(sent.email ?? ''); setErr(''); setFix(true); }}>{t('appEntry.save.fix')}</button>
          </p>
        )}
        {sent.save && fix && (
          <>
            <input
              className="ae-mail pf-field" type="email" inputMode="email" autoComplete="email" autoFocus
              value={fixMail} onChange={(e) => setFixMail(e.target.value)}
            />
            {err && <p className="ae-err" role="alert">{err}</p>}
            <button type="button" className="ae-cta ae-cta--ghost" disabled={busy} onClick={() => void sendFixed()}>{t('appEntry.save.resendFixed')}</button>
          </>
        )}
        {!(sent.save && fix) && <>
        {/* KÓD = JEDNO VIDITEĽNÉ POLE (14. 12. 2026, Matej: *„po kliknutí na políčko kódu sa nezobrazí prilepiť, ani po dlhom
            stlačení… celé prihlásenie kódom je zmätočné“*). Predtým ležalo pod nakreslenými okienkami NEVIDITEĽNÉ pole
            (opacity .01) — iOS pri skrytom poli nedá ani „Vložiť“ pri podržaní, ani návrh kódu nad klávesnicou.
            Teraz je to skutočné pole ako vo Vstupe (`.ob-code`): podržanie = Vložiť, iOS ponúkne kód z Mailu sám
            (`one-time-code`), a „Vložiť kód“ stojí HNEĎ pod ním, aby ho klávesnica nezakryla. */}
        <input
          ref={inputRef} className="ae-code-field pf-field" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" autoFocus
          aria-label={t('appEntry.code.title')} value={code} maxLength={N} placeholder={'•'.repeat(N)}
          onChange={(e) => {
            const c = e.target.value.replace(/\D/g, '').slice(0, N);
            setCode(c);
            if (c.length === N) void submit(c);
          }}
        />
        {code.length === 0 && (
          <button type="button" className="pk-b3 ae-paste" onMouseDown={(e) => e.preventDefault()} onClick={() => void paste()}>{t('appEntry.code.paste')}</button>
        )}
        {err && <p className="ae-err" role="alert">{err}</p>}
        <button type="submit" className="ae-cta" disabled={code.length !== N || busy}>{sent.save ? t('appEntry.save.confirm') : t('appEntry.code.enter')}</button>
        <button type="button" className="ae-link" onClick={() => void resend()} disabled={again}>
          {again ? t('appEntry.code.sent') : t('appEntry.code.again')}
        </button>
        {/* Krok sa po návrate z mailu otvorí sám — bez tohto by preklep v čísle zamkol človeka na hodinu. */}
        {!sent.save && <button type="button" className="ae-link ae-link--quiet" onClick={onOther}>{t('appEntry.code.other')}</button>}
        {/* Záchrana neznámeho e-mailu (12. 12. 2026): kód nepríde tomu, kto ešte nie je v DOGYPTe (`app-login send` odpovedá vždy rovnako). */}
        {ONBOARD_V2 && sent.entered === undefined && !sent.save && sent.email && (
          <p className="ae-sub">{t('appEntry.code.noMail')}{' '}
            <a className="ae-link ae-link--inl" href={`/join/hello?email=${encodeURIComponent(sent.email)}`}>{t('appEntry.code.signup')}</a></p>
        )}
        </>}
      </form>
    </div>
  );
}

// ── 5 · POVOLENIA ────────────────────────────────────────────────────────────
type PermKey = 'push' | 'geo' | 'ai';

function PermStep({ onDone }: { onDone: () => void }) {
  const t = useT();
  // 🔴 AINUBIS predvolene VYPNUTÝ — súhlas s prístupom k údajom nesmie byť predklikaný (GDPR).
  const [on, setOn] = useState<Record<PermKey, boolean>>({ push: true, geo: true, ai: false });

  // 🔴 APPLE 5.1.1(iv) (zamietnutie 3. 12. 2026): po vysvetlení MUSÍ prísť systémové okno — žiadne „Neskôr“
  //    a žiadny vypínač, ktorý by ho preskočil. Áno/Nie povie človek až v systémovom okne iOS/Androidu.
  //    Vypínač ostáva len AINUBISOVI — to je súhlas v appke, nie systémové povolenie.
  const finishing = useRef(false);   // dvojitý ťuk = dve systémové okná a dva zápisy
  const finish = async () => {
    if (finishing.current) return;
    finishing.current = true;
    const choice = { push: true, geo: true, ai: on.ai };
    markPermAsked();
    // Voľba ide do `user_metadata` — miesto, ktoré už existuje (CLAUDE.md §Identita), nie nové.
    try { await supabase.auth.updateUser({ data: { app_perm: { ...choice, at: new Date().toISOString() } } }); } catch { /* lokálne stačí */ }
    // Poloha: systémové okno sa pýta až teraz, po vysvetlení (plán appky: vždy PRED systémovým oknom).
    if ('geolocation' in navigator) {
      try { navigator.geolocation.getCurrentPosition(() => {}, () => {}, { timeout: 8000 }); } catch { /* */ }
    }
    void requestAppPush().catch(() => {});
    onDone();
  };

  // Texty povolení sú v slovníkoch KAPITÁLKAMI (starý šat) — v bubline a riadkoch ich píšeme vetou, slovníky ostávajú.
  const veta = (x: string) => x.charAt(0) + x.slice(1).toLocaleLowerCase();
  const row = (k: PermKey, icon: JSX.Element, title: JSX.Element | string, text: string, ai = false) => (
    <div className={`ae-pr${ai ? ' ae-pr--ai' : ''}${on[k] ? ' is-on' : ''}`}>
      {icon}
      <span className="ae-pr-tx"><b>{title}</b><small>{text}</small></span>
      {ai && (
        <button
          type="button" role="switch" aria-checked={on[k]} aria-label="AINUBIS" className="ae-sw"
          onClick={() => setOn((o) => ({ ...o, [k]: !o[k] }))}
        ><i /></button>
      )}
    </div>
  );

  // POVOLENIA V ŠATE BRÁNY (14. 12. 2026, Matej: *„po vstupe sa zobrazí zlá obrazovka s povoleniami… v starom brande“*) —
  // tie isté prvky ako „Stoj!“ a „Mám účet“: AINUBIS s menovkou, bublina, riadky v papyruse P3D, lapisové 3D CTA dole.
  // Vysvetlenie je vidno hneď (Apple 5.1.1: najprv vysvetlenie, potom systémové okno), nie až po ťuknutí.
  return (
    <div className="ae-screen ae-g2 ae-g2--perm">
      <div className="ae-g2-top">
        {/* Hlavička ako Dnešný sumár krstu (Matej 14. 12.: *„daj preč ainubisa hore a daj tam logo a čiarku a nadpis“*) —
            logo 2026 tmavým atramentom, zlaté čiary = konštrukcia (KrstScreens `.kl-crest`). */}
        <div className="ae-crest" aria-hidden><i /><img src={dogyptHead2026} alt="" /><i /></div>
        <h1 className="ae-g2-h ae-perm-h">{veta(t('appEntry.perm.title'))}</h1>
        <div className="ae-pr-list">
          {row('push',
            <span className="ae-ib"><img src="/icons/sys/vlk.webp" alt="" /><em className="ae-dot ae-dot--b">3</em><em className="ae-dot ae-dot--r">2</em></span>,
            veta(t('appEntry.perm.push')), t('appEntry.perm.pushText'))}
          {row('geo',
            <span className="ae-ib"><img src="/icons/sys/kviz-element.webp" alt="" /></span>,
            veta(t('appEntry.perm.geo')), t('appEntry.perm.geoText'))}
          {row('ai',
            <span className="ae-ib ae-ib--ai"><img src={ainubisFace} alt="" /></span>,
            <span className="ae-ai-name"><span>AI</span>NUBIS</span>, t('appEntry.perm.aiText'), true)}
        </div>
      </div>
      <div className="ae-g2-btns">
        <button type="button" className="pk-b3 pk-b3--lapis ae-g2-cta" onClick={() => void finish()}>{t('appEntry.continue')}</button>
      </div>
    </div>
  );
}

// ── RIADENIE ─────────────────────────────────────────────────────────────────
/** Dvere + dotyk ruka–labka ako samostatný úvod (GATE_BEFORE_KRST: pred krstom, nie po stiahnutí appky). */
export function KrstDoors({ onDone }: { onDone: () => void }) {
  const [st, setSt] = useState<'gate' | 'touch'>('gate');
  return (
    <div className="ae-root" style={{ position: 'fixed', inset: 0, zIndex: 60 }}>
      <style>{NAV_MEDALLION_CSS + PILL_CSS + PF_FIELD_CSS + APP_ENTRY_CSS}</style>
      {st === 'gate' && <Gate onDone={() => setSt('touch')} />}
      {st === 'touch' && <Touch onDone={onDone} />}
    </div>
  );
}

export default function AppEntry() {
  const [params] = useSearchParams();
  const [sent, setSent] = useState<Sent | null>(readPending);
  // DEV náhľad Vitaj (`/login?app=1&vitaj=1`) — produkčný build tento kľúč ignoruje.
  const devVitaj = import.meta.env.DEV && params.get('vitaj') === '1';
  // DEV náhľad jedného kroku pre storyboard (`?nahlad=gate|rules|perm`) — produkčný build ho ignoruje.
  const devKrok = import.meta.env.DEV ? (params.get('nahlad') as Step | null) : null;
  const [step, setStep] = useState<Step>(() => (devKrok ? devKrok : devVitaj ? 'welcome' : params.get('joined') === '1' ? 'wait' : readPending() ? 'code' : GATE_BEFORE_KRST || params.get('brana') === '1' ? 'roz' : 'gate'));
  // `brana=1` = návrat šípkou z uvítania Vstupu (14. 12. 2026): rovno „Stoj!“, dvere a dotyk sa neprehrávajú znova.

  const nextParam = params.get('next') ?? params.get('return');
  const target = nextParam && nextParam.startsWith('/pack') ? nextParam : '/pack';


  // Po prihlásení TVRDÝ presun (ako Login.tsx pri zakladateľovi): prechod vnútri SPA hneď po
  // `setSession` sa s `/pack` hádal — `/pack` ↔ `/login` dookola (zmerané 20. 10. na DEV),
  // čerstvé načítanie s uloženou session prejde čisto. V appke je balík lokálny, reload je okamžitý.
  const goHome = useCallback(() => window.location.replace(target), [target]);

  // So session sa brána nekreslí — rovno DOMOV (alebo povolenia, ak sa ešte nepýtali).
  useEffect(() => {
    let off = false;
    if (devKrok) return;
    void supabase.auth.getSession().then(({ data }) => {
      if (off) return;
      // Po /join (`joined=1`) čakáme na session; keď chýba, ide sa na rázcestie. Dvere patria LEN pred krst (Matej 2. 1. 2027: „prečo máme 2x bránu“).
      if (!data.session) { setStep((st) => (st === 'wait' ? (GATE_BEFORE_KRST ? 'roz' : 'gate') : st)); return; }
      // KRST (Matej 12. 12. 2026): brána → krst → až potom pravidlá a FEED. Bez krstu sa appka neotvorí.
      void needsKrst().then((need) => {
        if (off) return;
        if (need) { setKrst(true); window.location.replace(KRST_START); return; }
        // Zapečatený, ale Dnešný sumár ešte nevidel (odišiel pri čísle psa) → najprv sumár (Matej 13. 12.).
        void needsKrstSummary().then((sum) => {
          if (off) return;
          if (sum) { window.location.replace(KRST_SUMMARY); return; }
          if (!termsOk(data.session!.user)) setStep('rules');
          else if (permAsked() || !IS_APP) goHome();
          else setStep('perm');
        });
      });
    });
    return () => { off = true; };
  }, [goHome, devKrok]);
  const goTouch = useCallback(() => setStep('touch'), []);
  const goRoz = useCallback(() => setStep('roz'), []);
  const goNumber = useCallback(() => setStep('number'), []);
  // Na WEBE krok povolení NIE JE (Matej 13. 12.: áno) — prehliadač sa na notifikácie a polohu spýta sám, až keď ich
  // funkcia potrebuje; okno hneď na štarte ľudia odklikajú „Blokovať“. Appka ho má (Apple 5.1.1: vysvetlenie pred systémovým oknom).
  const afterRules = useCallback(() => { if (permAsked() || !IS_APP) goHome(); else setStep('perm'); }, [goHome]);
  // Po kóde: PRAVIDLÁ SVORKY (výslovné SÚHLASÍM, App Store 1.2) → povolenia → DOMOV. Kto už súhlasil, ide ďalej.
  const toRules = useCallback(() => {
    void supabase.auth.getUser().then(({ data }) => { if (termsOk(data.user)) afterRules(); else setStep('rules'); });
  }, [afterRules]);
  const signedIn = useCallback(() => {
    // Heroglyf z flowu je uložený (hosť + účet) — rozpracovaný flow už netreba (ako web po zaplatení).
    if (sent?.save) { useDogyptStore.getState().reset(); clearFlowDraft(); }
    savePending(null);
    // 7. 11. 2026: heroglyf z flowu končí VITAJ (nákres heroflow na celú obrazovku) → pravidlá → povolenia → DOMOV.
    if (sent?.save) { setStep('welcome'); return; }
    toRules();
  }, [toRules, sent]);

  return (
    <div className="ae-root">
      <style>{NAV_MEDALLION_CSS + PILL_CSS + PF_FIELD_CSS + APP_ENTRY_CSS}</style>
      {/* Pod bránou už čaká papyrus — krídla odchádzajú do neho, nie do čierna. */}
      {step === 'gate' && <Gate onDone={goTouch} />}
      {step === 'touch' && <Touch onDone={goRoz} />}
      {step === 'roz' && <Roz onHave={goNumber} />}
      {step === 'number' && <NumberStep onBack={goRoz} onSent={(s) => { savePending(s); setSent(s); setStep('code'); }} />}
      {step === 'code' && sent && <CodeStep sent={sent} onIn={signedIn} onSent={setSent} onOther={() => { savePending(null); setSent(null); setStep('roz'); }} />}
      {step === 'welcome' && <AppWelcome dog={sent?.dogs?.[0] ?? (devVitaj ? { n: 73, name: 'HEKTHOR', photo: null } : undefined)} onEnter={toRules} />}
      {step === 'rules' && <><div className="ae-screen" /><RulesSheet onDone={afterRules} /></>}
      {step === 'perm' && <PermStep onDone={goHome} />}
    </div>
  );
}

const APP_ENTRY_CSS = `
.ae-root {
  position: fixed; inset: 0; overflow: hidden;
  background: ${LAB.pageBackdrop}; background-color: ${LAB.pageBg};
  color: ${LAB.ink}; font-family: ${FONT_UI};
}

/* ── 1 · BRÁNA ─────────────────────────────────────────────────────────── */
.ae-gate { position: absolute; inset: 0; cursor: pointer; }
.ae-leaf { position: absolute; inset: 0; transition: transform ${T_LEAVES / 1000}s cubic-bezier(.7,0,.2,1) ${T_MEDAL / 1000}s; }
.ae-leaf > i { position: absolute; inset: 0; background-repeat: no-repeat; }
.ae-medal { position: absolute; inset: 0; transition: transform ${T_MEDAL / 1000}s cubic-bezier(.5,0,.3,1); }
.ae-medal-at { position: absolute; width: 0; height: 0; }
.ae-gate.is-open .ae-medal { transform: rotate(-90deg); }
.ae-gate.is-open .ae-leaf--l { transform: translateX(-102%); }
.ae-gate.is-open .ae-leaf--r { transform: translateX(102%); }
/* Hlava psa 2026 v LAPISE (Matej 20. 10.: „asi by som ho dal v lapise"), maska SVG = kresba 1:1 z kitu.
   Len hlava bez nápisu (Matej 24. 11.: „môže byť väčšia ako navrhuješ“ — 66 % navrhnuté, 72 % zvolené). */
.ae-medal-logo {
  display: block; width: 72%; aspect-ratio: 1; transform: translate(2%, -2px);
  background: ${LAPIS.deep};
  -webkit-mask-position: center; mask-position: center;
  -webkit-mask-size: contain; mask-size: contain;
  -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
}
.ae-enter {
  position: absolute; left: 50%; transform: translateX(-50%); z-index: 5;
  bottom: calc(env(safe-area-inset-bottom, 0px) + ${PACK_SPACE.xxxl}px);
  padding: ${PACK_SPACE.sm}px ${PACK_SPACE.xl}px;
  font-family: ${FONT_TITLE}; font-weight: 700; font-size: ${PACK_TEXT.body}px; letter-spacing: ${PACK_HEAD.card.letterSpacing};
  transition: opacity .3s;
}
.ae-gate.is-open .ae-enter { opacity: 0; pointer-events: none; }

/* ── 2 · DOTYK ─────────────────────────────────────────────────────────── */
.ae-touch { position: absolute; inset: 0; cursor: pointer; }
.ae-touch-img { position: absolute; inset: 0; background-size: cover; background-position: center; background-repeat: no-repeat;
  animation: aeMeet ${T_TOUCH / 1000}s cubic-bezier(.4,0,.2,1) forwards; }
.ae-touch-paw { transform: translate(18%, -22%); }
.ae-touch-hand { transform: translate(-14%, 22%); }
.ae-touch-glow {
  position: absolute; left: 54%; top: 45.6%; width: ${PACK_SPACE.xl}px; height: ${PACK_SPACE.xl}px;
  margin: -${PACK_SPACE.md}px; border-radius: ${PACK_R.pill}px; background: ${PACK_THEME.card};
  box-shadow: 0 0 40px 20px rgba(201,154,63,.7); opacity: 0; transform: scale(.2);
  animation: aeSpark ${T_TOUCH / 1000}s forwards;
}
@keyframes aeMeet { to { transform: none; } }
@keyframes aeSpark { 0%,70% { opacity: 0; transform: scale(.2); } 85% { opacity: 1; transform: scale(1); } 100% { opacity: .85; transform: scale(1.6); } }

/* ── OBRAZOVKY (ČÍSLO · KÓD · POVOLENIA) — papyrus, bez D-BLOKU, loga a šípky späť ── */
.ae-screen { position: absolute; inset: 0; overflow-y: auto; display: flex; flex-direction: column;
  padding: calc(env(safe-area-inset-top, 0px) + ${PAGE_AIR.min}px) ${PAGE_AIR.side}px calc(env(safe-area-inset-bottom, 0px) + ${PAGE_AIR.min}px); }
/* Centrovanie margin:auto na dieťati, nie justify-center (pasca PAGE_AIR: horná časť by sa nedala odrolovať). */
.ae-body { margin: auto; width: 100%; max-width: 400px; display: flex; flex-direction: column; align-items: center; text-align: center; }
.ae-flag { display: flex; justify-content: center; padding-top: ${PACK_SPACE.xxl}px; }
/* Pilulka jazyka má šat P3D sama (LanguagePicker, 14. 12. 2026) — tu sa už neprekresľuje. */
.ae-eyebrow { margin: 0 0 ${PACK_SPACE.sm}px; font-family: ${PACK_HEAD.label.fontFamily}; font-weight: ${PACK_HEAD.label.fontWeight};
  font-size: ${PACK_HEAD.label.fontSize}px; letter-spacing: ${PACK_HEAD.label.letterSpacing}; text-transform: uppercase; color: ${LAB.goldInk}; }
.ae-title { margin: 0 0 ${PACK_SPACE.sm}px; font-family: ${PACK_HEAD.card.fontFamily}; font-weight: 700; font-size: ${PACK_TEXT.h1}px;
  letter-spacing: ${PACK_HEAD.card.letterSpacing}; line-height: 1.2; text-transform: uppercase; color: ${LAB.ink}; }
.ae-title--sheet { font-size: ${PACK_TEXT.h2}px; }
.ae-title--perm { margin-bottom: ${PACK_SPACE.xl}px; }
.ae-sub { margin: 0 0 ${PACK_SPACE.xl}px; font-size: ${PACK_TEXT.body}px; line-height: 1.5; color: ${LAB.inkSoft}; text-wrap: pretty; }
.ae-err { margin: -${PACK_SPACE.sm}px 0 ${PACK_SPACE.md}px; font-size: ${PACK_TEXT.label}px; line-height: 1.4; color: ${PACK_THEME.ink}; }

.ae-num { width: 100%; height: 56px; border-radius: ${PACK_R.tile}px; margin-bottom: ${PACK_SPACE.lg}px;
  display: flex; align-items: center; justify-content: center; gap: ${PACK_SPACE.sm}px;
  font-size: ${PACK_TEXT.h1}px; letter-spacing: ${PACK_HEAD.card.letterSpacing}; color: ${LAB.ink}; }
.ae-num:focus-within { border-color: ${LAPIS.edge}; box-shadow: inset 0 1px 2px rgba(122,90,42,0.16), 0 0 0 3px ${LAPIS.halo}; }
.ae-num input { width: 6ch; border: 0; background: none; outline: none; font: inherit; letter-spacing: inherit; color: inherit; padding: 0; }
.ae-mail { width: 100%; height: 56px; border-radius: ${PACK_R.tile}px; margin-bottom: ${PACK_SPACE.lg}px; padding: 0 ${PACK_SPACE.lg}px;
  text-align: center; font-family: ${FONT_UI}; font-size: ${PACK_TEXT.lead}px; color: ${LAB.ink}; }

.ae-cta { width: 100%; height: 48px; border: 0; border-radius: ${PACK_R.field}px; cursor: pointer;
  background: ${LAPIS.grad}; color: ${LAPIS.ink}; box-shadow: ${LAPIS_BTN_SHADOW};
  font-family: ${FONT_TITLE}; font-weight: 700; font-size: ${PACK_TEXT.body}px; letter-spacing: ${PACK_HEAD.card.letterSpacing}; text-transform: uppercase; }
.ae-cta:hover:not(:disabled) { background: ${LAPIS.gradHover}; }
.ae-cta:disabled { opacity: .4; cursor: default; box-shadow: none; }
.ae-cta--perm { margin-top: ${PACK_SPACE.lg}px; }
.ae-link { margin-top: ${PACK_SPACE.lg}px; border: 0; background: none; padding: ${PACK_SPACE.xs}px; cursor: pointer;
  font-family: ${FONT_UI}; font-size: ${PACK_TEXT.label}px; color: ${LAB.inkSoft}; }
.ae-link:disabled { cursor: default; }
.ae-legal { margin: ${PACK_SPACE.md}px 0 0; font-size: ${PACK_TEXT.label}px; line-height: 1.5; color: ${LAB.inkMuted}; text-align: center; text-wrap: balance; }
.ae-legal a { color: ${LAB.inkSoft}; text-decoration: underline; text-underline-offset: 3px; }
.ae-link--quiet { margin-top: ${PACK_SPACE.xs}px; color: ${LAB.inkMuted}; }

/* ROZCESTIE: karta (PACK_BOX.card) s medailónom Hektora; druhé tlačidlo = ghost v lapise */
.ae-roz { width: 100%; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; padding: ${PACK_SPACE.xl}px ${PACK_SPACE.lg}px ${PACK_SPACE.lg}px; }
.ae-roz-medal { width: 120px; height: 120px; border-radius: ${PACK_R.pill}px; object-fit: cover; margin-bottom: ${PACK_SPACE.lg}px;
  border: 3px solid ${PACK_THEME.cardEdge}; box-shadow: ${PACK_SHADOW.card}; }
.ae-roz .ae-sub { margin-bottom: ${PACK_SPACE.lg}px; }
/* BRÁNA E — bez karty: identita (AINUBIS + menovka) · reč v bubline · dve 3D CTA dole */
.ae-g2 { align-items: center; justify-content: space-between; padding: calc(env(safe-area-inset-top, 0px) + ${PACK_SPACE.xxl}px) ${PACK_SPACE.lg}px calc(env(safe-area-inset-bottom, 0px) + ${PACK_SPACE.xl}px); }
.ae-g2-top { flex: 1; width: 100%; max-width: 400px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: ${PACK_SPACE.xl}px; text-align: center; }
.ae-g2-idt { display: flex; flex-direction: column; align-items: center; }
.ae-g2-img { width: 200px; height: 200px; object-fit: contain; filter: drop-shadow(0 10px 14px rgba(42,22,8,.28)); }
.ae-g2-who { position: relative; z-index: 1; margin-top: -28px; display: inline-flex; align-items: center; gap: ${PACK_SPACE.sm}px;
  padding: ${PACK_SPACE.sm}px ${PACK_SPACE.lg}px; border-radius: ${PACK_R.pill}px; background: linear-gradient(#0E1E2D,#050A11); border: 2px solid ${AINUBIS.cyan};
  box-shadow: 0 0 0 2px var(--p3d-ink), 0 4px 0 2px #1f4c52; }
.ae-g2-nm { font-family: ${PACK_HEAD.card.fontFamily}; font-weight: 700; font-size: ${PACK_TEXT.lead}px; line-height: 1; letter-spacing: .02em; color: #E6FAFF; } /* písmo: meno */
.ae-g2-nm span { color: ${AINUBIS.cyan}; }
.ae-g2-who i { width: 8px; height: 8px; border-radius: ${PACK_R.pill}px; background: #2fbf5a; box-shadow: 0 0 0 2px #050A11, 0 0 8px #2fbf5a; }
.ae-g2-rl { font-size: ${PACK_TEXT.micro}px; font-weight: 500; line-height: 1; letter-spacing: .22em; text-transform: uppercase; color: rgba(207,243,250,.7); }
.ae-g2-bub { position: relative; width: 100%; max-width: 320px; box-sizing: border-box; padding: ${PACK_SPACE.lg}px ${PACK_SPACE.xl}px; border-radius: ${PACK_R.card}px;
  background: var(--p3d-card); border: 2px solid var(--p3d-ink); box-shadow: 0 3px 0 var(--p3d-gold-solid); }
.ae-g2-bub::before { content: ''; position: absolute; left: 50%; top: -11px; width: 18px; height: 18px; margin-left: -9px; background: #F9F2E3;
  border-left: 2px solid var(--p3d-ink); border-top: 2px solid var(--p3d-ink); transform: rotate(45deg); }
.ae-g2-h { margin: 0 0 ${PACK_SPACE.xs}px; font-family: ${PACK_HEAD.card.fontFamily}; font-weight: 700; font-size: ${PACK_TEXT.h1}px; line-height: 1.1; color: var(--p3d-ink); } /* písmo: nadpis */
.ae-g2-h b { font-weight: inherit; color: var(--p3d-gold-solid); }
.ae-g2-sub { margin: 0; font-size: ${PACK_TEXT.body}px; font-weight: 500; line-height: 1.45; color: #5C3F1A; }
.ae-g2-btns { width: 100%; max-width: 400px; display: flex; flex-direction: column; gap: ${PACK_SPACE.lg}px; }
.ae-g2-cta { width: 100%; height: 56px; }
.ae-g2-img--sm { width: 132px; height: 132px; }
.ae-g2-top .ae-num, .ae-g2-top .ae-mail { max-width: 320px; margin-bottom: 0; }
.ae-g2-links { display: flex; flex-direction: column; align-items: center; }
.ae-g2-links .ae-link { margin-top: 0; }
.ae-cta--ghost { margin-top: ${PACK_SPACE.sm}px; background: transparent; box-shadow: none; color: ${LAPIS.deep}; border: 1.5px solid ${LAPIS.edge}; }
.ae-cta--ghost:hover:not(:disabled) { background: ${LAPIS.halo}; }
/* ULOŽ HEROGLYF: hlava AINUBISa ako strážca brány, bez karty */
.ae-guard { width: 136px; height: 136px; object-fit: contain; margin-bottom: ${PACK_SPACE.md}px; }
.ae-link--inl { margin: 0; padding: 0; text-decoration: underline; font-size: inherit; color: inherit; }

/* šuplík zdola */
.ae-veil { position: absolute; inset: 0; z-index: 10; background: ${PACK_VEIL.modal}; display: flex; align-items: flex-end; }
.ae-sheet {
  width: 100%; display: flex; flex-direction: column; align-items: center; text-align: center;
  background: ${PACK_BOX.panel.background}; border-top: ${PACK_BOX.panel.border}; box-shadow: ${PACK_SHADOW.panel};
  border-radius: ${PACK_R.card}px ${PACK_R.card}px 0 0;
  padding: ${PACK_SPACE.md}px ${PACK_SPACE.xl}px calc(env(safe-area-inset-bottom, 0px) + ${PACK_SPACE.xxl}px);
  animation: aeUp .28s cubic-bezier(.2,.8,.2,1);
}
.ae-sheet > * { max-width: 400px; }
.ae-grip { width: 40px; height: 4px; border-radius: ${PACK_R.pill}px; background: ${PACK_THEME.border}; margin-bottom: ${PACK_SPACE.lg}px; }
@keyframes aeUp { from { transform: translateY(100%); } to { transform: none; } }

/* ── avatary psov — KRÚŽOK patrí fotke psa ─────────────────────────────── */
.ae-dogs { display: flex; flex-wrap: wrap; justify-content: center; gap: ${PACK_SPACE.md}px ${PACK_SPACE.sm}px;
  margin: 0 auto ${PACK_SPACE.xl}px; max-width: calc(4 * var(--dw) + 3 * ${PACK_SPACE.sm}px + 1px); }
.ae-dog { display: flex; flex-direction: column; align-items: center; gap: ${PACK_SPACE.sm}px; width: var(--dw); }
.ae-av { position: relative; display: block; width: var(--dw); height: var(--dw); border-radius: ${PACK_R.pill}px;
  background: ${PACK_THEME.cardGrad} center / cover; border: 2px solid ${PACK_THEME.cardEdge}; box-shadow: ${PACK_SHADOW.card}; }
.ae-av.is-me { border-color: ${LAPIS.edge}; box-shadow: 0 0 0 3px ${LAPIS.halo}; }
.ae-av b { position: absolute; left: 50%; bottom: -${PACK_SPACE.sm}px; transform: translateX(-50%);
  background: ${LAPIS.grad}; color: ${LAPIS.ink}; border-radius: ${PACK_R.pill}px; padding: 1px ${PACK_SPACE.sm}px;
  font: 600 ${PACK_TEXT.micro}px/1.4 ${FONT_UI}; white-space: nowrap; }
.ae-dog-name { margin-top: ${PACK_SPACE.xs}px; max-width: calc(var(--dw) + ${PACK_SPACE.lg}px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font: 700 ${PACK_TEXT.micro}px/1.2 'Cinzel Decorative', ${FONT_TITLE}; letter-spacing: .1em; color: ${LAB.ink}; }

/* ── kód: jedno viditeľné pole (14. 12. 2026) + „Vložiť kód“ hneď pod ním ── */
.ae-code-field { width: 100%; height: 56px; box-sizing: border-box; margin-bottom: ${PACK_SPACE.md}px; padding: 0 ${PACK_SPACE.md}px;
  border-radius: ${PACK_R.tile}px; text-align: center; font-family: ${FONT_UI}; font-weight: 600; font-size: ${PACK_TEXT.h1}px;
  letter-spacing: .4em; text-indent: .4em; color: ${LAB.ink}; caret-color: ${LAPIS.edge}; }
.ae-code-field::placeholder { color: ${LAB.inkMuted}; letter-spacing: .4em; }
.ae-code-field:focus { outline: none; border-color: ${LAPIS.edge}; box-shadow: inset 0 1px 2px rgba(122,90,42,0.16), 0 0 0 3px ${LAPIS.halo}; }
.ae-paste { width: 100%; height: 48px; margin-bottom: ${PACK_SPACE.lg}px; font-size: ${PACK_TEXT.lead}px; }

/* ── povolenia v šate brány (14. 12. 2026): riadok = papyrus P3D, AINUBIS = jeho tmavý šat s cyan lemom ── */
.ae-pr-list { width: 100%; display: flex; flex-direction: column; gap: ${PACK_SPACE.md}px; }
.ae-pr { display: flex; align-items: center; gap: ${PACK_SPACE.md}px; padding: ${PACK_SPACE.md}px; text-align: left; box-sizing: border-box;
  border-radius: ${PACK_R.card}px; background: var(--p3d-card); border: 2px solid var(--p3d-ink); box-shadow: 0 3px 0 var(--p3d-gold-solid); color: var(--p3d-ink); }
.ae-pr .ae-ib { flex: none; }
/* Ikonky povolení VEĽKÉ a BEZ KRÚŽKU, veľké ako AINUBIS (Matej 14. 12.: *„tie ikonky su moc malé… bez toho aby boli v kružku… velke ako ikonka ainubisa“*). */
.ae-pr .ae-ib { width: 44px; height: 44px; }
.ae-pr .ae-ib:not(.ae-ib--ai) { background: none; border: 0; box-shadow: none; }
.ae-pr .ae-ib:not(.ae-ib--ai) img { width: 44px; height: 44px; object-fit: contain; }
/* Nízky telefón (SE 667): zhustí sa obsah, nie scroll — CTA nesmie doliehať na riadok AINUBISA. */
@media (max-height: 740px) {
  .ae-g2--perm .ae-g2-top { gap: ${PACK_SPACE.md}px; }
  .ae-g2--perm .ae-g2-img--sm { width: 88px; height: 88px; }
  .ae-g2--perm .ae-g2-bub { padding: ${PACK_SPACE.sm}px ${PACK_SPACE.lg}px; }
  .ae-g2--perm .ae-pr-list { gap: ${PACK_SPACE.sm}px; }
  .ae-g2--perm .ae-pr { padding: ${PACK_SPACE.sm}px ${PACK_SPACE.md}px; }
  .ae-g2--perm .ae-g2-btns { margin-top: ${PACK_SPACE.lg}px; }
}
.ae-pr-tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: ${PACK_SPACE.xs}px; }
.ae-pr-tx b { font-family: ${FONT_UI}; font-weight: 700; font-size: ${PACK_TEXT.lead}px; line-height: 1.15; }
.ae-pr-tx small { font: 400 ${PACK_TEXT.label}px/1.4 ${FONT_UI}; color: #5C3F1A; }
.ae-pr--ai { background: linear-gradient(#0E1E2D,#050A11); border-color: ${AINUBIS.cyan}; box-shadow: 0 0 0 2px var(--p3d-ink), 0 4px 0 2px #1f4c52; color: #E6FAFF; }
.ae-pr--ai .ae-pr-tx b { font-family: ${PACK_HEAD.card.fontFamily}; font-weight: 700; letter-spacing: .02em; } /* písmo: meno */
.ae-pr--ai .ae-pr-tx small { color: rgba(207,243,250,.75); }
.ae-pr--ai .ae-sw { background: rgba(${AINUBIS.cyanRGB},.12); border-color: ${AINUBIS.edge}; }
.ae-pr--ai .ae-sw i { background: ${AINUBIS.ctaGrad}; box-shadow: 0 0 8px rgba(${AINUBIS.cyanRGB},.45); }
.ae-pr--ai.is-on .ae-sw { background: rgba(${AINUBIS.cyanRGB},.35); border-color: ${AINUBIS.cyan}; box-shadow: 0 0 12px rgba(${AINUBIS.cyanRGB},.45); }
.ae-pr--ai.is-on .ae-sw i { left: calc(100% - ${PACK_SPACE.xl + PACK_SPACE.xs}px); }

/* ── povolenia: ikonka · nadpis · prepínač (recept .bd-sw zo SNIFFERa) ─── */
.ae-perm { width: 100%; display: grid; grid-template-columns: 36px minmax(0,1fr) auto; align-items: center; column-gap: ${PACK_SPACE.sm}px;
  text-align: left; margin-bottom: ${PACK_SPACE.sm}px; padding: ${PACK_SPACE.md}px ${PACK_SPACE.sm}px; cursor: pointer;
  background: ${PACK_BOX.subblock.background}; border: ${PACK_BOX.subblock.border}; border-radius: ${PACK_BOX.subblock.borderRadius}px;
  box-shadow: ${PACK_BOX.subblock.boxShadow}; }
.ae-perm small { grid-column: 1 / -1; display: none; margin-top: ${PACK_SPACE.sm}px; font: 400 ${PACK_TEXT.label}px/1.45 ${FONT_UI}; color: ${LAB.inkSoft}; }
.ae-perm.is-open small { display: block; }
.ae-perm-title { min-width: 0; font: 700 ${PACK_TEXT.label}px/1.2 ${FONT_TITLE}; letter-spacing: .1em; text-transform: uppercase; }
/* Hlavička povolení = .kl-crest z Dnešného sumára (14. 12. 2026). */
.ae-crest { display: flex; align-items: center; gap: ${PACK_SPACE.md}px; width: 100%; max-width: 360px; margin: 0 auto; }
.ae-crest i { flex: 1; height: 2px; border-radius: ${PACK_R.pill}px; background: linear-gradient(90deg, rgba(201,154,63,0), #C99A3F); }
.ae-crest i:last-child { background: linear-gradient(90deg, #C99A3F, rgba(201,154,63,0)); }
.ae-crest img { flex: none; width: 48px; height: auto; filter: brightness(0) sepia(1) saturate(3) hue-rotate(-15deg) brightness(.35); }
.ae-g2-top .ae-perm-h { margin: -${PACK_SPACE.sm}px 0 0; color: var(--p3d-ink); }
.ae-ib { position: relative; width: 36px; height: 36px; border-radius: ${PACK_R.pill}px; display: grid; place-items: center;
  background: ${PACK_THEME.card}; border: 1px solid ${PACK_THEME.hairline}; color: ${LAB.ink}; }
.ae-ib img { width: 22px; height: 22px; display: block; }
.ae-dot { position: absolute; right: -${PACK_SPACE.xs}px; min-width: 16px; height: 16px; padding: 0 ${PACK_SPACE.xs}px; border-radius: ${PACK_R.pill}px;
  font: 600 ${PACK_TEXT.micro}px/13px ${FONT_UI}; font-style: normal; text-align: center; color: ${PACK_THEME.card}; border: 1.5px solid ${PACK_THEME.card}; }
/* Hore CYAN (systémové oznámenia = AINUBIS, Matej 20. 10.: „modra bublinka cyan“), dole sociálna červená. */
.ae-dot--b { top: -${PACK_SPACE.xs}px; background: ${AINUBIS.cyan}; color: ${AINUBIS.bgDeep}; }
.ae-dot--r { bottom: -${PACK_SPACE.xs}px; background: ${SNIFFER_HEART}; }
.ae-sw { position: relative; flex: 0 0 auto; width: ${PACK_SPACE.xxxl + PACK_SPACE.xs}px; height: ${PACK_SPACE.xl + PACK_SPACE.sm}px; border-radius: ${PACK_R.pill}px;
  border: 1px solid ${PACK_THEME.border}; background: ${PACK_THEME.hairline}; cursor: pointer; padding: 0; transition: background .2s ease; }
.ae-sw i { position: absolute; top: ${PACK_SPACE.xs}px; left: ${PACK_SPACE.xs}px; width: ${PACK_SPACE.xl}px; height: ${PACK_SPACE.xl}px; border-radius: ${PACK_R.pill}px;
  background: ${PACK_THEME.card}; box-shadow: ${PACK_SHADOW.card}; transition: left .2s ease; }
.ae-perm.is-on .ae-sw { background: ${LAPIS.grad}; border-color: ${LAPIS.deep}; }
.ae-perm.is-on .ae-sw i { left: calc(100% - ${PACK_SPACE.xl + PACK_SPACE.xs}px); }

/* AINUBIS v jeho šate — gulička oranžovo-zlatá, zapnutý svieti cyan */
.ae-perm--ai { background: ${AINUBIS.surface}; border: 1px solid ${AINUBIS.edgeStrong}; box-shadow: ${AINUBIS.panelShadow}; color: ${AINUBIS.ink}; }
.ae-perm--ai small { color: ${AINUBIS.inkDim}; }
.ae-ib--ai { background: ${AINUBIS.faceBg}; border-color: ${AINUBIS.edgeStrong}; overflow: hidden; }
.ae-ib--ai img { width: 92%; height: 92%; object-fit: contain; }
.ae-ai-name > span { color: ${AINUBIS.aiInk}; text-shadow: ${AINUBIS.aiShadow}; }
.ae-perm--ai .ae-sw { background: rgba(${AINUBIS.cyanRGB},.12); border-color: ${AINUBIS.edge}; }
.ae-perm--ai .ae-sw i { background: ${AINUBIS.ctaGrad}; box-shadow: 0 0 8px rgba(${AINUBIS.cyanRGB},.45); }
.ae-perm--ai.is-on .ae-sw { background: rgba(${AINUBIS.cyanRGB},.35); border-color: ${AINUBIS.cyan}; box-shadow: 0 0 12px rgba(${AINUBIS.cyanRGB},.45); }

@media (prefers-reduced-motion: reduce) {
  .ae-leaf, .ae-medal { transition-duration: .01s; transition-delay: 0s; }
  .ae-touch-img, .ae-touch-glow, .ae-sheet { animation-duration: .01s; }
}
`;
