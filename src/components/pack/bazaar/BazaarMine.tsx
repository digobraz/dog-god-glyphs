// MARKET — POLICA „MOJE PONUKY“ v JA (12. 12. 2026, pre ostrú 23. 12.). Stav aj s dôvodom, keď ponuka neprešla kontrolou, 👁 zobrazenia,
// ✉️ koľkí napísali, upraviť, rezervovať, hotovo (predané / darované), skryť, predĺžiť, zmazať. Polica = lock architektura-pack §2.1
// („obchod = vrstva + polica v JA“). Celé za `BAZAAR_ON`.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SysIcon } from '@/components/pack/SysIcon';
import { FONT_TITLE, PACK_BOX, PACK_R, PACK_SPACE as S, PACK_TEXT, PACK_THEME as T } from '@/components/pack/packTheme';
import { LAPIS, PICK_INK } from '@/components/pack/navGoldSkin';
import { sizedUrl } from '@/services/cloudinaryService';
import { useToast } from '@/hooks/use-toast';
import { destroyPhotos } from '@/components/pack/profile/mePosts';
import { bazaarApi, canRenew, daysLeft, useBazaarCatalog, useMyListings, type BazaarListing as Listing } from '@/lib/bazaar/bazaarData';
import { BAZAAR_CSS, MarketGlyph, reviewNote, saveError, useBazaarTx, useListingPrice } from './bazaarUi';

// ⚠️ JS template literal — spätný apostrof v komentári ho ukončí (`npm run check:css`).
const CSS = `
.bzm{margin:${S.lg}px 0;padding:${S.lg}px;display:flex;flex-direction:column;gap:${S.md}px;}
.bzm h2{margin:0;font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.h2}px;letter-spacing:.02em;color:${T.inkStrong};} /* písmo: nadpis */
.bzm-row{display:grid;grid-template-columns:56px minmax(0,1fr);gap:${S.md}px;padding:${S.md}px 0;border-top:1px solid ${T.hairline};}
.bzm-row:first-of-type{border-top:0;}
.bzm-th{all:unset;box-sizing:border-box;cursor:pointer;width:56px;height:56px;display:grid;place-items:center;border-radius:${PACK_R.field}px;background:${T.tileBg} center/cover no-repeat;border:1px solid ${T.border};}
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
  const { tx, loc } = useBazaarTx();
  const navigate = useNavigate();
  const { toast } = useToast();
  const price = useListingPrice();
  const { categories } = useBazaarCatalog();
  const { items, failed, reload } = useMyListings();
  const [busy, setBusy] = useState<string | null>(null);
  const [sure, setSure] = useState<string | null>(null);
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(loc, { day: 'numeric', month: 'numeric', year: 'numeric' });

  const run = async (l: Listing, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(l.id); setSure(null);
    try { await fn(); await reload(); } catch (e) { toast({ description: saveError(e, tx) }); } finally { setBusy(null); }
  };
  const status = (l: Listing, s: Listing['status']) => void run(l, () => bazaarApi.setListingStatus(l.id, s));
  const remove = (l: Listing) => {
    if (sure !== l.id) { setSure(l.id); return; }
    void run(l, async () => { await bazaarApi.deleteListing(l.id); void destroyPhotos(l.photos); });
  };
  const label = (s: Listing['status']) => ({ active: tx('pack.bazaar.status.active', 'Live'), reserved: tx('pack.bazaar.status.reserved', 'Reserved'), done: tx('pack.bazaar.status.done', 'Done'), hidden: tx('pack.bazaar.status.hidden', 'Hidden') }[s]);

  return (
    <section className="bzm bz" style={{ ...PACK_BOX.card }} data-bazaar-mine>
      <style>{BAZAAR_CSS}{CSS}</style>
      <h2>{tx('pack.bazaar.mine', 'My offers')}</h2>
      {items == null && !failed && <div className="pk-skel" style={{ height: 72, borderRadius: PACK_R.tile }} aria-hidden />}
      {items == null && failed && <p className="bz-note bz-note--bad" role="alert">{tx('pack.bazaar.error', 'This did not load. Try again in a moment.')} <button type="button" className="bz-link" onClick={() => void reload()}>{tx('pack.sos.retry', 'Try again')}</button></p>}
      {items && items.length === 0 && <p className="bz-note">{tx('pack.bazaar.mine.empty', 'You are not offering anything yet.')}</p>}
      {items?.map((l) => {
        const days = daysLeft(l.expires_at);
        const note = reviewNote(l, tx);
        const ended = days != null && days <= 0;
        const live = l.status === 'active' && !note && !ended;
        const link = (text: string, on: () => void, bad = false) => <button type="button" className="bz-link" style={bad ? { color: PICK_INK.red } : undefined} disabled={busy === l.id} onClick={on}>{text}</button>;
        return (
          <div key={l.id} className="bzm-row">
            <button type="button" className="bzm-th" aria-label={l.title} style={l.photos[0] ? { backgroundImage: `url(${sizedUrl(l.photos[0], 160)})` } : undefined} onClick={() => navigate(`/pack/bazaar/${l.id}`)}>
              {!l.photos[0] && <MarketGlyph it={categories.find((c) => c.id === l.category_id)} size={32} />}
            </button>
            <div className="bzm-tx">
              <b>{l.title}</b>
              {note && <p className={`bz-note${note.bad ? ' bz-note--bad' : ''}`}>{note.text}{note.why && ` ${note.why}`}</p>}
              <div className="bzm-st">
                {!note && <span className={`bzm-badge${live ? ' bzm-badge--on' : ''}`}>{label(l.status)}</span>}
                <span>{price(l)}</span>
                <span title={tx('pack.bazaar.views', 'Views')}><SysIcon name="oko" size={16} />{l.views ?? 0}</span>
                {!!l.contacts && <span title={tx('pack.bazaar.write', 'Message')}><SysIcon name="obalka" size={16} />{l.contacts}</span>}
                {l.status !== 'done' && <span className={days != null && days <= 7 ? 'bzm-warn' : undefined}>
                  {l.expires_at == null ? tx('pack.bazaar.noEnd', 'No end date') : ended ? tx('pack.bazaar.expired', 'Expired {d}', { d: fmt(l.expires_at) }) : tx('pack.bazaar.validTo', 'Valid until {d}', { d: fmt(l.expires_at) })}</span>}
              </div>
              <div className="bzm-acts">
                {link(tx('pack.bazaar.edit', 'Edit'), () => navigate(`/pack/bazaar/new?edit=${l.id}`))}
                {/* Čo nie je vonku, sa nedá rezervovať ani skryť: ostáva upraviť a zmazať. */}
                {!note && (<>
                  {canRenew(l) && link(tx('pack.bazaar.renew', 'Renew for 30 days'), () => status(l, 'active'))}
                  {l.status === 'active' && !ended && link(tx('pack.bazaar.reserve', 'Reserve'), () => status(l, 'reserved'))}
                  {l.status === 'reserved' && link(tx('pack.bazaar.unreserve', 'Back to active'), () => status(l, 'active'))}
                  {l.status === 'done' ? link(tx('pack.bazaar.reopen', 'Reopen'), () => status(l, 'active')) : link(tx('pack.bazaar.markDone', 'Mark as done'), () => status(l, 'done'))}
                  {l.status === 'hidden' && link(tx('pack.bazaar.show', 'Show'), () => status(l, 'active'))}
                  {(l.status === 'active' || l.status === 'reserved') && !ended && link(tx('pack.bazaar.hide', 'Hide'), () => status(l, 'hidden'))}
                </>)}
                {link(sure === l.id ? tx('pack.story.deleteSure', 'Tap again to delete') : tx('pack.story.delete', 'Delete'), () => remove(l), true)}
              </div>
            </div>
          </div>
        );
      })}
      <div className="bzm-btns">
        <button type="button" className="pk-b3 pk-b3--lapis" onClick={() => navigate('/pack/bazaar/new')}>{tx('pack.bazaar.add', 'Add an offer')}</button>
      </div>
    </section>
  );
}
