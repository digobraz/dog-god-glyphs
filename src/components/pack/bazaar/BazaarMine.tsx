// BAZAAR — POLICA „MOJE PONUKY“ v JA + moja pobočka (12. 12. 2026). Stav, 👁 zobrazenia, 🔗 kliky na web, upraviť, označiť hotovo
// (predané / darované), skryť. Polica = lock architektura-pack §2.1 („obchod = vrstva + polica v JA“). Profil JA ostáva ten istý,
// pribudla len táto karta pod ním. Celé za `BAZAAR_ON`.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SysIcon } from '@/components/pack/SysIcon';
import { FONT_TITLE, PACK_BOX, PACK_R, PACK_SPACE as S, PACK_TEXT, PACK_THEME as T } from '@/components/pack/packTheme';
import { LAPIS, PICK_INK } from '@/components/pack/navGoldSkin';
import { sizedUrl } from '@/services/cloudinaryService';
import { bazaarApi, daysLeft, renewListing, useMyListings, type BazaarBranch, type BazaarListingWithDistance as Listing } from '@/lib/bazaar/bazaarData';
import { BAZAAR_CSS, useBazaarTx, useListingPrice } from './bazaarUi';
import { useLang } from '@/i18n/LanguageContext';
import { intlLocale } from '@/i18n/bcp47';
import { BranchEditor } from './BazaarBranch';

// ⚠️ JS template literal — spätný apostrof v komentári ho ukončí (`npm run check:css`).
const CSS = `
.bzm{margin:${S.lg}px 0;padding:${S.lg}px;display:flex;flex-direction:column;gap:${S.md}px;}
.bzm h2{margin:0;font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.h2}px;letter-spacing:.02em;color:${T.inkStrong};} /* písmo: nadpis */
.bzm-row{display:grid;grid-template-columns:56px minmax(0,1fr);gap:${S.md}px;padding:${S.md}px 0;border-top:1px solid ${T.hairline};}
.bzm-row:first-of-type{border-top:0;}
.bzm-th{all:unset;box-sizing:border-box;cursor:pointer;width:56px;height:56px;border-radius:${PACK_R.field}px;background:${T.tileBg} center/cover no-repeat;border:1px solid ${T.border};}
.bzm-tx{min-width:0;display:flex;flex-direction:column;gap:${S.xs}px;}
.bzm-tx b{font-size:${PACK_TEXT.body}px;overflow-wrap:anywhere;}
.bzm-st{display:flex;flex-wrap:wrap;align-items:center;gap:${S.md}px;font-size:${PACK_TEXT.label}px;color:${T.inkWarm};}
.bzm-st span{display:inline-flex;align-items:center;gap:${S.xs}px;}
.bzm-warn{color:${PICK_INK.red};font-weight:600;}
.bzm-badge{padding:0 ${S.sm}px;min-height:24px;display:inline-flex;align-items:center;border-radius:${PACK_R.pill}px;border:1px solid ${T.cardEdge};font-weight:600;color:${T.inkStrong};}
.bzm-badge--on{border-color:${LAPIS.edge};color:${LAPIS.edge};}
.bzm-acts{display:flex;flex-wrap:wrap;gap:0 ${S.md}px;}
.bzm-btns{display:grid;gap:${S.sm}px;}
html.papyrus3d .bzm h2{font-family:'LT Museum',serif;font-weight:400;letter-spacing:0;color:var(--p3d-ink);} /* písmo: nadpis */
`;

export function BazaarMine() {
  const { tx } = useBazaarTx();
  const navigate = useNavigate();
  const price = useListingPrice();
  const { items, reload } = useMyListings();
  const { lang } = useLang();
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(intlLocale(lang), { day: 'numeric', month: 'numeric', year: 'numeric' });
  const [branch, setBranch] = useState<BazaarBranch | null | undefined>(undefined);
  const [edit, setEdit] = useState(false);
  useEffect(() => { void bazaarApi.branch().then(setBranch).catch(() => setBranch(null)); }, []);

  const setStatus = async (l: Listing, status: Listing['status']) => { try { await bazaarApi.update(l.id, { status }); await reload(); } catch { /* ostane starý stav */ } };
  const label = (s: Listing['status']) => ({ active: tx('pack.bazaar.status.active', 'Live'), reserved: tx('pack.bazaar.status.reserved', 'Reserved'), done: tx('pack.bazaar.status.done', 'Done'), hidden: tx('pack.bazaar.status.hidden', 'Hidden') }[s]);

  return (
    <section className="bzm bz" style={{ ...PACK_BOX.card }} data-bazaar-mine>
      <style>{BAZAAR_CSS}{CSS}</style>
      <h2>{tx('pack.bazaar.mine', 'My offers')}</h2>
      {items == null && <div className="pk-skel" style={{ height: 72, borderRadius: PACK_R.tile }} aria-hidden />}
      {items && items.length === 0 && <p className="bz-note">{tx('pack.bazaar.mine.empty', 'You are not offering anything yet.')}</p>}
      {items?.map((l) => { const days = daysLeft(l.expires_at); return (
        <div key={l.id} className="bzm-row">
          <button type="button" className="bzm-th" aria-label={l.title} style={l.photos[0] ? { backgroundImage: `url(${sizedUrl(l.photos[0], 160)})` } : undefined} onClick={() => navigate(`/pack/bazaar/${l.id}`)} />
          <div className="bzm-tx">
            <b>{l.title}</b>
            <div className="bzm-st">
              <span className={`bzm-badge${l.status === 'active' ? ' bzm-badge--on' : ''}`}>{label(l.status)}</span>
              <span>{price(l)}</span>
              <span title={tx('pack.bazaar.views', 'Views')}><SysIcon name="oko" size={16} />{l.views_count}</span>
              <span className={days <= 7 ? 'bzm-warn' : undefined}>{days < 0 ? tx('pack.bazaar.expired', 'Expired {d}', { d: fmt(l.expires_at) }) : tx('pack.bazaar.validTo', 'Valid until {d}', { d: fmt(l.expires_at) })}</span>
              <span title={tx('pack.bazaar.clicks', 'Clicks to the seller web')}><SysIcon name="odkaz" size={16} />{l.web_clicks_count}</span>
            </div>
            <div className="bzm-acts">
              <button type="button" className="bz-link" onClick={() => navigate(`/pack/bazaar/new?edit=${l.id}`)}>{tx('pack.bazaar.edit', 'Edit')}</button>
              {days <= 7 && l.status !== 'done' && <button type="button" className="bz-link" onClick={() => void renewListing(l.id).then(() => reload())}>{tx('pack.bazaar.renew', 'Renew for 90 days')}</button>}
              {l.status === 'active' && <button type="button" className="bz-link" onClick={() => void setStatus(l, 'reserved')}>{tx('pack.bazaar.reserve', 'Reserve')}</button>}
              {l.status === 'reserved' && <button type="button" className="bz-link" onClick={() => void setStatus(l, 'active')}>{tx('pack.bazaar.unreserve', 'Back to active')}</button>}
              {l.status !== 'done' && <button type="button" className="bz-link" onClick={() => void setStatus(l, 'done')}>{tx('pack.bazaar.markDone', 'Mark as done')}</button>}
              {l.status === 'done' && <button type="button" className="bz-link" onClick={() => void setStatus(l, 'active')}>{tx('pack.bazaar.reopen', 'Reopen')}</button>}
              {l.status === 'hidden'
                ? <button type="button" className="bz-link" onClick={() => void setStatus(l, 'active')}>{tx('pack.bazaar.show', 'Show')}</button>
                : l.status !== 'done' && <button type="button" className="bz-link" onClick={() => void setStatus(l, 'hidden')}>{tx('pack.bazaar.hide', 'Hide')}</button>}
            </div>
          </div>
        </div>
      ); })}
      <div className="bzm-btns">
        <button type="button" className="pk-b3 pk-b3--lapis" onClick={() => navigate('/pack/bazaar/new')}>{tx('pack.bazaar.add', 'Add an offer')}</button>
        <button type="button" className="pk-b3 pk-b3--paper" onClick={() => setEdit(true)} disabled={branch === undefined}>
          {branch ? tx('pack.bazaar.branch.edit', 'My branch') : tx('pack.bazaar.branch.create', 'Create a branch')}
        </button>
        {branch && <button type="button" className="bz-link" onClick={() => navigate(`/pack/bazaar/branch/${branch.id}`)}>{tx('pack.bazaar.branch.view', 'See the public profile')}</button>}
      </div>
      {edit && <BranchEditor branch={branch ?? null} onClose={() => setEdit(false)} onSaved={(b) => { setBranch(b); setEdit(false); }} />}
    </section>
  );
}
