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
 *  Vzhľad = karta daru z webu (`.aw .gift`) a hlavička webu, žiadny nový tvar. */
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Seo } from '@/components/Seo';
import { useLang, useT } from '@/i18n/LanguageContext';
import { intlLocale } from '@/i18n/bcp47';
import { track } from '@/lib/analytics';
import { giftSession } from '@/lib/prispevok';
import { CLAIM, isClaim } from './appWeb/claim';
import { CLAIM22 } from './appWeb/claim22';
import { COPY, COPY3, type Lang2 } from './appWeb/copy';
import { loadLang } from './appWeb/langs';
import { WebTop } from './appWeb/WebTop';
import { RANK_OF_CARD, paidMembership, type Rank } from './appWeb/vstupne';
import './appWeb/appWeb.css';

type From = 'web' | 'profile' | 'krst' | 'flow';
type Paid = { amount: number; interval: 'month' | 'once'; next?: string | null; manage?: string | null; rank?: Rank };

const NEXT: Record<From, string> = { web: '/', profile: '/pack/profile/edit', krst: '/heroglyph/ziskal', flow: '/heroglyph/welcome' };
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

  if (kind !== 'gift' && kind !== 'membership') return <Navigate to="/" replace />;

  const eur = (n: number) => `${n.toLocaleString(loc, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
  const next = paid?.next ? new Date(paid.next).toLocaleDateString(loc, { day: 'numeric', month: 'numeric', year: 'numeric' }) : '';
  const rank = paid?.rank ?? (caka ? hned : null), karta = rank ? RANK_OF_CARD.indexOf(rank) : -1;
  const dalej = from === 'krst' && sid ? `${NEXT.krst}?vstupne=${sid}` : from === 'web' && !gift ? '/#badges' : NEXT[from];

  return (
    <div className="aw aw-thx" data-bg="1" data-pz="0">
      <Seo path={`/thanks/${kind}`} title={`DOGYPT · ${t('carry.thanks.h')}`} description={t('carry.thanks.h')} noindex />
      <div className="aw-bg" aria-hidden><i className="glyphs" /><i className="pearl" /><i className="pearl p1" /><i className="pearl p2" /></div>
      <WebTop c={c} v2={V2} base="/" />
      <main className="thx">
        {from !== 'flow' && (
          <section className="gift pk-stage" aria-live="polite" aria-busy={caka}>
            <img className={`gift-ic${karta > 0 ? ' is-rank' : ''}`} src={karta > 0 ? `/web-app/odznaky/dogyptan-${karta}.webp` : '/web-app/ikony/centra.webp'} alt="" />
            {karta > 0
              ? <h1>{c('pay_thanks')} <span className="deco">{c(`t${karta}`)}</span></h1>
              : <h1>{t('carry.thanks.h')}</h1>}
            {gift && <p className="gift-p">{t('carry.thanks.p')}</p>}
            {(caka || paid) && (
              <div className="gift-kv">
                <span>{paid ? t(paid.interval === 'month' ? 'carry.monthly' : 'carry.once') : '…'}</span><b>{paid ? eur(paid.amount) : '…'}</b>
                {next && <><span>{t('carry.thanks.next')}</span><b>{next}</b></>}
                <span>{t('carry.thanks.receipt')}</span><b>{t('carry.thanks.inMail')}</b>
              </div>
            )}
            {paid?.manage && <a className="gift-link" href={paid.manage}>{t('carry.thanks.manage')}</a>}
            <Link className="pk-cta" to={dalej}>{from === 'web' ? c('gift_back') : t('heroglyph.flow.name.continue')}</Link>
          </section>
        )}
      </main>
    </div>
  );
}
