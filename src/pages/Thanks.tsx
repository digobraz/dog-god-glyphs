/** ĎAKOVNÁ STRÁNKA `/thanks/gift` · `/thanks/membership` (28. 12. 2026).
 *  Matej: „musíme zmeniť dakovnu stránku tá by mala mať url aby sme to vedeeli merať nie? aj dar aj členstvo nie?“ → „ano urob dakovnu“.
 *  Dovtedy sa dar vracal na `/?dakujeme=cs_…` a okno adresu hneď vymazalo, takže reklama ani štatistika nemali čo počítať.
 *
 *  · Stripe sem vracia ZAPLATENÝCH (`prispevok`, `vstupne` → success_url). Zrušená platba ide ďalej tam, odkiaľ prišla.
 *  · `gift_paid` / `membership_paid` ide raz na platbu a len keď Stripe potvrdí `paid`. `session_id` sa z adresy hneď maže ⇒ obnovenie
 *    stránky ani podstrčená adresa nič nespočíta. Sumu hovorí server. Hodnosť príde aj v adrese (`rank`), aby človek nečakal na overenie
 *    (server odpovedá až 3 s); keď server platbu nepotvrdí, zmizne.
 *  · `from` = odkiaľ človek platil, a teda kam ide ďalej. Starý heroflow (`flow`) len prejde: hneď pokračuje na Vitaj
 *    (Matej 19. 11. 2026: „po platbe 5–7 s je priveľa“).
 *  Vzhľad = DOTYK (Matej 28. 12. 2026: „človek súčasťou niečoho väčšieho“, „bez horného headru“): ruka a labka z brány (`touch_cut.webp`
 *  rozdelený na dve), z dotyku sa rozletia živé fotky psov zo steny. Dar z webu → príbeh, členské z webu → rovno do DOGYPTU (Matej „ok“). */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Seo } from '@/components/Seo';
import { useLang, useT } from '@/i18n/LanguageContext';
import { intlLocale } from '@/i18n/bcp47';
import { track } from '@/lib/analytics';
import { gridFetch, GRID_URL_ALL } from '@/lib/earlyFetch';
import { giftSession } from '@/lib/prispevok';
import { CLAIM, isClaim } from './appWeb/claim';
import { CLAIM22 } from './appWeb/claim22';
import { COPY, COPY3, type Lang2 } from './appWeb/copy';
import { loadLang } from './appWeb/langs';
import { RANK_OF_CARD, paidMembership, type Rank } from './appWeb/vstupne';
import './appWeb/appWeb.css';

type From = 'web' | 'profile' | 'krst' | 'flow';
type Paid = { amount: number; interval: 'month' | 'once'; next?: string | null; manage?: string | null; rank?: Rank };

const NEXT: Record<From, string> = { web: '/story', profile: '/pack/profile/edit', krst: '/heroglyph/ziskal', flow: '/heroglyph/welcome' };
const PSOV = 160;
type Miesto = { x: number; y: number; z: number; dx: number; dy: number; del: number };

/** Miesta svorky: špirála okolo dotyku, okrem plochy textu. Na veľkom okne sa roztiahne s ním. */
function rozloz(root: HTMLElement, text: HTMLElement, n: number): Miesto[] {
  const w = root.clientWidth, h = root.clientHeight, pc = w >= 900, F = pc ? Math.max(1, w / 1440) : Math.max(0.85, w / 390);
  const ox = w / 2, oy = (h * parseFloat(getComputedStyle(root).getPropertyValue('--dy'))) / 100;
  // `offset*` nevidí rozbehnutú animáciu textu, `getBoundingClientRect` áno.
  const deti = [...text.children] as HTMLElement[], top = text.offsetTop + deti[0].offsetTop, sir = Math.max(...deti.map((e) => e.offsetWidth)) / 2 + 50;
  const out: Miesto[] = [];
  for (let i = 6; out.length < n && i < 900; i++) {
    const q = i * 2.39996, k = (pc ? 36 : 17) * F * Math.sqrt(i), x = ox + Math.cos(q) * k * (pc ? 1.5 : 1), y = oy + Math.sin(q) * k;
    const z = ((pc ? 44 : 26) + Math.min(1, k / F / (pc ? 700 : 330)) * (pc ? 20 : 12)) * F;
    if (x < -z / 3 || x > w + z / 3 || y < -z / 3 || y > h + z / 3) continue;
    if (y > top - z * 0.8 && (!pc || Math.abs(x - ox) < sir + z / 2)) continue;
    out.push({ x: x - z / 2, y: y - z / 2, z, dx: ox - x, dy: oy - y, del: 1.6 + k / 800 });
  }
  return out;
}

const spocitane = new Set<string>();   // jedna platba = jedna udalosť, aj keď sa stránka vykreslí dvakrát

async function overPlatbu(gift: boolean, sid: string, from: From): Promise<Paid | null> {
  const p: (Paid & { paid: boolean }) | null = gift ? await giftSession(sid) : await paidMembership(sid);
  if (!p?.paid) return null;
  if (!spocitane.has(sid)) {
    spocitane.add(sid);
    track(gift ? 'gift_paid' : 'membership_paid', { amount: p.amount, currency: 'EUR', interval: p.interval, from, ...(p.rank ? { rank: p.rank } : {}) });
  }
  return p;
}

export default function Thanks() {
  const { kind } = useParams();
  const gift = kind === 'gift';
  const navigate = useNavigate();
  const t = useT();
  const { lang } = useLang();
  const L: Lang2 = lang === 'sk' ? 'sk' : 'en';
  const loc = intlLocale(lang);
  const V2 = useState(isClaim)[0];
  const [X, setX] = useState<Record<string, string> | null>(null);
  useEffect(() => { let on = true; setX(null); void loadLang(lang).then((d) => { if (on) setX(d); }); return () => { on = false; }; }, [lang]);
  const cl = (k: string) => (V2 ? CLAIM22[k] ?? CLAIM[k] : undefined);
  const c = (k: string) => (cl(k) ? cl(k)![lang] ?? cl(k)!.en : undefined) ?? X?.[k] ?? COPY3[k]?.[L] ?? COPY[k]?.[L] ?? '';

  // Adresa sa číta RAZ, potom sa z nej `session_id` maže.
  const [{ sid, from, hned }] = useState(() => {
    const q = new URLSearchParams(window.location.search), s = q.get('session_id') ?? '', f = q.get('from') as From;
    const r = q.get('rank') as Rank;
    return { sid: /^cs_(test|live)_[A-Za-z0-9]+$/.test(s) ? s : '', from: f in NEXT ? f : ('web' as From), hned: RANK_OF_CARD.includes(r) ? r : null };
  });
  const [paid, setPaid] = useState<Paid | null>(null);
  const [caka, setCaka] = useState(!!sid);
  useEffect(() => {
    if (!sid) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    const overenie = overPlatbu(gift, sid, from).catch(() => null);
    if (from === 'flow') {
      // Bez čakania: platba sa overí a spočíta na pozadí, človek je už na Vitaj.
      navigate(`${NEXT.flow}?${hned ? `rank=${hned}` : 'free=1'}&vstupne=${sid}`, { replace: true });
      return;
    }
    void overenie.then((p) => { setPaid(p); setCaka(false); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- návrat zo Stripe sa spracuje raz, pri otvorení

  // SVORKA: živé fotky zo steny (ten istý zoznam ako planéta), pri väčšej svorke rovnomerný výber.
  const root = useRef<HTMLDivElement>(null), text = useRef<HTMLElement>(null);
  const [psy, setPsy] = useState<string[]>([]);
  const [miesta, setMiesta] = useState<Miesto[]>([]);
  useEffect(() => {
    let on = true;
    gridFetch(GRID_URL_ALL).then((d) => {
      const u = (d as { pack_number?: number | null; cloudinary_main_url?: string | null }[]).filter((r) => (r.pack_number ?? 0) > 0 && r.cloudinary_main_url).map((r) => r.cloudinary_main_url as string);
      const krok = Math.max(1, u.length / PSOV);
      if (on) setPsy(Array.from({ length: Math.min(PSOV, u.length) }, (_, i) => u[Math.floor(i * krok)].replace('/upload/', '/upload/c_fill,g_auto,w_240,h_240,q_auto,f_auto/')));
    }).catch(() => { /* svorka je ozdoba, poďakovanie stojí aj bez nej */ });
    return () => { on = false; };
  }, []);
  useLayoutEffect(() => {
    if (!psy.length || !root.current || !text.current) return;
    const kresli = () => { if (root.current && text.current) setMiesta(rozloz(root.current, text.current, psy.length)); };
    let ro: ResizeObserver | null = null, on = true;
    void document.fonts.ready.then(() => { if (!on || !root.current || !text.current) return; ro = new ResizeObserver(kresli); ro.observe(root.current); ro.observe(text.current); });
    return () => { on = false; ro?.disconnect(); };
  }, [psy.length, kind]);

  if (kind !== 'gift' && kind !== 'membership') return <Navigate to="/" replace />;

  const eur = (n: number) => `${n.toLocaleString(loc, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
  const next = paid?.next ? new Date(paid.next).toLocaleDateString(loc, { day: 'numeric', month: 'numeric', year: 'numeric' }) : '';
  const rank = paid?.rank ?? (caka ? hned : null), karta = rank ? RANK_OF_CARD.indexOf(rank) : -1;
  const dalej = from === 'krst' && sid ? `${NEXT.krst}?vstupne=${sid}` : from === 'web' ? (gift ? '/story' : '/pack') : NEXT[from];
  const [pred, slovo, za] = c('thx_h').split(/[{}]/);
  const veta = t('carry.thanks.p').split('\n')[0], bodka = /^(chn|jpn)$/.test(lang) ? '。' : lang === 'ind' ? '। ' : '. ';

  return (
    <div ref={root} className="aw aw-thx">
      <Seo path={`/thanks/${kind}`} title={`DOGYPT · ${t('carry.thanks.h')}`} description={t('carry.thanks.h')} noindex />
      {from !== 'flow' && (<>
        <div className="thx-sv" aria-hidden>
          {miesta.map((m, i) => (
            <img key={psy[i]} className="thx-dog" src={psy[i]} alt="" decoding="async" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
              style={{ left: m.x, top: m.y, width: m.z, height: m.z, animationDelay: `${m.del}s`, '--x': `${m.dx}px`, '--y': `${m.dy}px` } as CSSProperties} />
          ))}
        </div>
        <div className="thx-touch" aria-hidden><s /><img src="/web-app/dotyk/ruka.webp" alt="" /><img className="is-paw" src="/web-app/dotyk/labka.webp" alt="" /></div>
        <main ref={text} className="thx" aria-live="polite" aria-busy={caka}>
          <h1>{pred}<b>{slovo}</b>{za}</h1>
          <p>{c('thx_p')}</p>
          <p>{karta > 0 ? `${c('pay_thanks')} ${c(`t${karta}`)}${bodka}` : `${t('carry.thanks.h')}${bodka}${gift ? veta : ''}`}</p>
          <p className="thx-s">
            {paid && (<><b>{eur(paid.amount)}</b> · {t(paid.interval === 'month' ? 'carry.monthly' : 'carry.once')} · {t('carry.thanks.receipt')} {t('carry.thanks.inMail')}
              {(next || paid.manage) && <br />}{next && <>{t('carry.thanks.next')} {next}</>}{next && paid.manage && ' · '}{paid.manage && <a href={paid.manage}>{t('carry.thanks.manage')}</a>}</>)}
          </p>
          <Link className="pk-cta" to={dalej}>{gift && from === 'web' ? c('thx_story') : t('heroglyph.flow.name.continue')}</Link>
        </main>
      </>)}
    </div>
  );
}
