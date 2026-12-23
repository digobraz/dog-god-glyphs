// MARKET — DETAIL PONUKY `/pack/bazaar/:id` (kôš 2 POZERÁM SA, 12. 12. 2026; pre ostrú prerobené 23. 12.). Karta objektu: fotky, cena,
// popis, kto ponúka (súkromná osoba / podnik), komentáre, 👁 zobrazenia, CTA „Napísať“ (DM).
// Akcie podľa lock §4.2: srdce · komentár · ☆ · ↗. Tri bodky = `PostMenu` ako pri príspevku (nahlásiť, zablokovať, vlastné zmazať),
// nahlásenie patrí AINUBISOVI (brand lock). Vlastnú ponuku vidí autor aj počas kontroly, so stavom a dôvodom.
// Recenzie ponúk zrušil Matej 13. 12. 2026: *„inzerat/bazar nebude mat recenzie ved to je jedna kupa“*.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PackLayout } from '@/components/pack/PackLayout';
import { SysIcon, LikeMark, CommentMark, SaveMark, ShareMark } from '@/components/pack/SysIcon';
import { PostMenu } from '@/components/pack/profile/PostMenu';
import { destroyPhotos } from '@/components/pack/profile/mePosts';
import { SosStyles, useBack } from '@/components/pack/sos/sosShared';
import { agoLabel } from '@/components/pack/feed/feedData';
import { shareOut } from '@/components/pack/feed/feedShare';
import { emitOpenThread } from '@/components/pack/messaging/openBridge';
import { FONT_TITLE, FONT_UI, MEDALLION_CSS, PACK_BOX, PACK_R, PACK_SPACE as S, PACK_TEXT, PACK_THEME as T, PF_FIELD_CSS } from '@/components/pack/packTheme';
import { LAPIS } from '@/components/pack/navGoldSkin';
import { B3_CSS } from '@/lib/papyrus3d';
import { useToast } from '@/hooks/use-toast';
import { sizedUrl } from '@/services/cloudinaryService';
import {
  bazaarApi, canRenew, nameOf, useBazaarCatalog, useBazaarMarks, useListing, useReviewWatch, type BazaarComment, type BazaarListing, type Who,
} from '@/lib/bazaar/bazaarData';
import { marketUrl } from '@/lib/bazaar/marketUrl';
import { BAZAAR_CSS, MarketGlyph, kmOf, reviewNote, saveError, typeTag, useBazaarTx, useListingPrice } from './bazaarUi';

// ⚠️ JS template literal — spätný apostrof v komentári ho ukončí (`npm run check:css`).
const CSS = `
.bzd{gap:${S.lg}px;}
.bzd-gal{display:flex;gap:${S.sm}px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:${PACK_R.card}px;}
.bzd-gal::-webkit-scrollbar{display:none;}
.bzd-gal > *{flex:0 0 100%;scroll-snap-align:center;aspect-ratio:4/3;border-radius:${PACK_R.card}px;background:${T.tileBg} center/cover no-repeat;display:grid;place-items:center;}
.bzd-gal .bz-em{font-size:${PACK_TEXT.h1}px;}
.bzd-dots{display:flex;justify-content:center;gap:${S.xs}px;}
.bzd-dots i{width:8px;height:8px;border-radius:${PACK_R.pill}px;background:${T.border};}
.bzd-dots i.on{background:${LAPIS.edge};}
.bzd-top{display:flex;align-items:flex-start;gap:${S.sm}px;}
.bzd-eb{flex:1;min-width:0;min-height:40px;display:flex;flex-wrap:wrap;align-items:center;gap:${S.sm}px;}
.bzd-h{margin:0;font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.h1}px;line-height:1.15;letter-spacing:.02em;color:${T.inkStrong};overflow-wrap:anywhere;} /* písmo: nadpis */
.bzd-price{margin:0;font-size:${PACK_TEXT.h2}px;font-weight:600;color:${LAPIS.edge};}
.bzd-meta{margin:0;display:flex;flex-wrap:wrap;align-items:center;gap:${S.sm}px;font-size:${PACK_TEXT.label}px;color:${T.inkWarm};}
.bzd-meta span{display:inline-flex;align-items:center;gap:${S.xs}px;}
.bzd-st{display:inline-flex;align-items:center;min-height:24px;padding:0 ${S.sm}px;border-radius:${PACK_R.pill}px;border:1px solid ${T.cardEdge};font-size:${PACK_TEXT.micro}px;font-weight:600;letter-spacing:.02em;color:${T.inkStrong};}
.bzd-desc{margin:0;font-size:${PACK_TEXT.lead}px;line-height:1.5;white-space:pre-line;overflow-wrap:anywhere;}
.bzd-box{padding:${S.md}px;display:flex;flex-direction:column;gap:${S.sm}px;}
.bzd-who{all:unset;box-sizing:border-box;width:100%;display:flex;align-items:center;gap:${S.md}px;}
button.bzd-who{cursor:pointer;}
button.bzd-who:focus-visible{outline:2px solid ${LAPIS.edge};outline-offset:2px;border-radius:${PACK_R.tile}px;}
.bzd-who .pk-medallion{width:48px;height:48px;flex:none;font:600 ${PACK_TEXT.lead}px/1 ${FONT_UI};color:${T.inkWarm};}
.bzd-who b{display:block;font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.lead}px;letter-spacing:.02em;color:${T.inkStrong};overflow-wrap:anywhere;} /* písmo: meno */
.bzd-who small{display:block;font-size:${PACK_TEXT.label}px;color:${T.inkWarm};}
.bzd-num{font-weight:600;color:${LAPIS.edge};}
.bzd-acts{display:flex;align-items:center;gap:${S.sm}px;}
.bzd-acts button{all:unset;box-sizing:border-box;cursor:pointer;min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:${S.xs}px;border-radius:${PACK_R.tile}px;font-size:${PACK_TEXT.label}px;font-weight:600;}
.bzd-acts button:active{transform:scale(.92);}
.bzd-cta{display:grid;grid-template-columns:1fr;gap:${S.sm}px;}
@media (min-width:480px){.bzd-cta--two{grid-template-columns:1fr 1fr;}}
.bzd-cm{display:flex;flex-direction:column;gap:${S.xs}px;padding:${S.sm}px 0;border-top:1px solid ${T.hairline};}
.bzd-cml > div:first-child > .bzd-cm:first-child{border-top:0;}
.bzd-cm--re{margin-left:${S.lg}px;}
.bzd-cmh{display:flex;align-items:center;gap:${S.sm}px;}
.bzd-cmh b{flex:1;min-width:0;font-size:${PACK_TEXT.label}px;color:${T.inkStrong};overflow-wrap:anywhere;}
.bzd-cm p{margin:0;font-size:${PACK_TEXT.body}px;line-height:1.45;overflow-wrap:anywhere;white-space:pre-line;}
.bzd-in{display:flex;gap:${S.sm}px;align-items:flex-end;}
.bzd-in textarea{flex:1;min-width:0;min-height:44px;padding:${S.sm}px ${S.md}px;font-family:${FONT_UI};font-size:${PACK_TEXT.lead}px;color:${T.inkStrong};resize:none;}
.bzd-in .pk-b3{width:auto;min-height:44px;padding:0 ${S.lg}px;font-size:${PACK_TEXT.body}px;}
html.papyrus3d .bzd-h{font-family:'LT Museum',serif;font-weight:400;letter-spacing:0;color:var(--p3d-ink);} /* písmo: nadpis */
html.papyrus3d .bzd-who b{font-family:'LT Museum',serif;font-weight:400;font-size:${PACK_TEXT.h2}px;letter-spacing:0;color:var(--p3d-ink);} /* písmo: meno */
`;

export default function BazaarListingPage() {
  const { id } = useParams<{ id: string }>();
  const onBack = useBack('/pack/map?plane=market');
  const { tx } = useBazaarTx();
  const { l, loading, failed, reload } = useListing(id);
  return (
    <PackLayout onBack={onBack} backLabel={tx('pack.bazaar.back', 'Market')}>
      <SosStyles />
      <style>{B3_CSS + PF_FIELD_CSS + MEDALLION_CSS + BAZAAR_CSS + CSS}</style>
      <div className="bz bzd">
        {loading && <div className="pk-skel" style={{ height: 320, borderRadius: PACK_R.card }} aria-hidden />}
        {!loading && !l && failed && (
          <div className="bz-empty">
            <b>{tx('pack.bazaar.error', 'This did not load. Try again in a moment.')}</b>
            <button type="button" className="pk-b3 pk-b3--lapis" style={{ maxWidth: 280 }} onClick={() => void reload()}>{tx('pack.sos.retry', 'Try again')}</button>
          </div>
        )}
        {!loading && !l && !failed && <div className="bz-empty"><b>{tx('pack.bazaar.gone.title', 'This offer is gone')}</b><p>{tx('pack.bazaar.gone.text', 'It was removed, or it is no longer active.')}</p></div>}
        {l && <Body key={l.id} l={l} reload={reload} />}
      </div>
    </PackLayout>
  );
}

function Body({ l, reload }: { l: BazaarListing; reload: () => Promise<void> }) {
  const { tx, lang } = useBazaarTx();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { types, categories } = useBazaarCatalog();
  const price = useListingPrice();
  const marks = useBazaarMarks([l.id]);
  const [photoI, setPhotoI] = useState(0);
  const galRef = useRef<HTMLDivElement>(null);
  const [comments, setComments] = useState<BazaarComment[]>([]);
  const [cmText, setCmText] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [views, setViews] = useState(l.views ?? 0);
  const cmRef = useRef<HTMLElement>(null);

  const type = types.find((x) => x.id === l.offer_type);
  const cat = categories.find((x) => x.id === l.category_id);
  const tag = typeTag(l.offer_type, tx);
  const note = l.mine ? reviewNote(l, tx) : null;
  const goods = l.offer_type === 'product' || l.offer_type === 'used';
  const km = l.mine ? null : kmOf(l);
  const errToast = (e?: unknown) => toast({ description: saveError(e, tx) });

  // `view` raz pri otvorení; server počíta raz za deň a človeka, predajcu nikdy.
  useEffect(() => {
    if (l.mine) return;
    void bazaarApi.trackListing(l.id, 'view').then((counted) => { if (counted) setViews((n) => n + 1); });
  }, [l.id, l.mine]);
  const loadComments = useCallback(() => bazaarApi.listComments(l.id).then(setComments).catch(() => {}), [l.id]);
  useEffect(() => { void loadComments(); }, [loadComments]);
  useReviewWatch(l.id, l.mine && l.review === 'pending' && !l.needs_human && !l.hidden, () => void reload());

  const write = async () => {
    // Vlákno vznikne cez existujúce správy; adresa je číslo psa predajcu. Predvyplní sa, o ktorú ponuku ide.
    const fail = () => toast({ description: tx('pack.bazaar.dmFail', 'Messaging this seller is not possible right now.') });
    if (l.seller.n == null) { fail(); return; }
    if (busy) return;
    setBusy(true);
    try {
      const m = await import('@/components/pack/messaging/packMessaging');
      const conv = await m.startMemberDM(l.seller.n);
      if (!conv) { fail(); return; }
      void bazaarApi.trackListing(l.id, 'contact');
      emitOpenThread(conv, { backCloses: true, draft: tx('pack.bazaar.msgDraft', 'About your offer “{t}”: ', { t: l.title }) });
    } catch { fail(); } finally { setBusy(false); }
  };
  const act = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); await reload(); } catch (e) { errToast(e); } finally { setBusy(false); }
  };
  const sendComment = async () => {
    const body = cmText.trim();
    if (!body || busy) return;
    setBusy(true);
    try { await bazaarApi.addComment(l.id, body, replyTo); await loadComments(); setCmText(''); setReplyTo(null); }
    catch (e) { errToast(e); } finally { setBusy(false); }
  };
  const removeOffer = async () => {
    await bazaarApi.deleteListing(l.id);
    void destroyPhotos(l.photos);
    navigate('/pack/profile', { replace: true });
  };

  const onGalScroll = () => {
    const el = galRef.current;
    if (el) setPhotoI(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };
  const status = l.status === 'reserved' ? tx('pack.bazaar.status.reserved', 'Reserved') : l.status === 'done' ? tx('pack.bazaar.status.done', 'Done') : l.status === 'hidden' ? tx('pack.bazaar.status.hidden', 'Hidden') : null;
  const when = agoLabel(Date.parse(l.published_at), lang);
  const top = comments.filter((c) => !c.parent_id);
  const row = (c: BazaarComment, re = false) => (
    <CommentRow key={c.id} c={c} re={re} onReply={re ? undefined : () => setReplyTo(c.id)}
      onDelete={async () => { await bazaarApi.deleteComment(c.id); await loadComments(); }} />
  );

  return (
    <>
      <div ref={galRef} className="bzd-gal" onScroll={onGalScroll} aria-label={tx('pack.bazaar.photos', 'Photos')}>
        {l.photos.length === 0 && <span><MarketGlyph it={cat} size={88} /></span>}
        {l.photos.map((p, i) => <span key={p} role="img" aria-label={`${l.title} ${i + 1}`} style={{ backgroundImage: `url(${sizedUrl(p, 1080)})` }} />)}
      </div>
      {l.photos.length > 1 && <div className="bzd-dots" aria-hidden>{l.photos.map((p, i) => <i key={p} className={i === photoI ? 'on' : ''} />)}</div>}

      {note && (
        <div className="bzd-box" role="status" style={{ ...PACK_BOX.subblock }}>
          <p className={`bz-note${note.bad ? ' bz-note--bad' : ''}`} style={{ fontSize: PACK_TEXT.body }}><b>{note.text}</b>{note.why && <> {note.why}</>}</p>
        </div>
      )}

      <div className="bz" style={{ gap: S.sm }}>
        <div className="bzd-top">
          <div className="bzd-eb">
            {type && <span className="bz-lbl"><MarketGlyph it={type} size={16} /> {nameOf(type.name, lang)}</span>}
            {cat && <span className="bz-lbl">· {nameOf(cat.name, lang)}</span>}
            {tag && <span className="bzd-st">{tag.text}</span>}
            {status && <span className="bzd-st">{status}</span>}
          </div>
          <PostMenu authorN={l.seller.n} authorName={l.seller.name} mine={l.mine} title={l.title} onDelete={l.mine ? removeOffer : undefined}
            report={{ label: tx('pack.bazaar.reportOffer', 'Report offer'), send: (reason, n) => bazaarApi.reportMarket('listing', l.id, reason, n) }} />
        </div>
        <h1 className="bzd-h">{l.title}</h1>
        <p className="bzd-price">{price(l)}</p>
        <p className="bzd-meta">
          <span><SysIcon name="poloha" size={16} />{l.place_label}{km != null && ` · ${tx('pack.bazaar.km', '{n} km away', { n: km })}`}</span>
          {when && <span>{when}</span>}
          <span title={tx('pack.bazaar.views', 'Views')}><SysIcon name="oko" size={16} />{views}</span>
        </p>
      </div>

      {l.description && <p className="bzd-desc">{l.description}</p>}
      {l.condition && <p className="bz-note">{tx('pack.bazaar.condition', 'Condition')}: {tx(`pack.bazaar.cond.${l.condition}`, l.condition)}</p>}

      <div className="bzd-acts" role="group">
        <button type="button" aria-pressed={marks.liked(l.id)} aria-label={tx('pack.feed.act.like', 'Like')} onClick={() => marks.toggle(l.id, 'like')}><LikeMark on={marks.liked(l.id)} />{marks.likes(l.id) > 0 && marks.likes(l.id)}</button>
        <button type="button" aria-label={tx('pack.bazaar.comments', 'Comments')} onClick={() => cmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><CommentMark n={comments.length} />{comments.length > 0 && comments.length}</button>
        <button type="button" aria-pressed={marks.saved(l.id)} aria-label={tx('pack.feed.act.save', 'Save')} onClick={() => marks.toggle(l.id, 'save')}><SaveMark on={marks.saved(l.id)} />{marks.saves(l.id) > 0 && marks.saves(l.id)}</button>
        {!note && <button type="button" aria-label={tx('pack.feed.act.share', 'Share')} onClick={() => void shareOut({ text: `${l.title} · ${price(l)}`, url: marketUrl(l.id), photo: l.photos[0] }, tx)}><ShareMark /></button>}
      </div>

      {/* KTO PONÚKA — človek vedie na svoj profil. Súkromná osoba / podnik musí byť vidno (zákon o ochrane spotrebiteľa). */}
      <div className="bzd-box" style={{ ...PACK_BOX.subblock }}>
        <Seller l={l} onOpen={l.mine ? () => navigate('/pack/profile') : l.seller.n != null ? () => navigate(`/pack/u/${l.seller.n}`) : undefined} />
        {goods && !l.mine && <p className="bz-note">{l.trader
          ? tx('pack.bazaar.trader.noteBusiness', 'The seller is a business, so your consumer rights apply.')
          : tx('pack.bazaar.trader.notePrivate', 'You are buying from a private person: no 14-day return and no shop warranty.')}</p>}
      </div>

      {l.mine ? (
        <div className="bzd-cta bzd-cta--two">
          <button type="button" className="pk-b3 pk-b3--lapis" onClick={() => navigate(`/pack/bazaar/new?edit=${l.id}`)}>{tx('pack.bazaar.edit', 'Edit')}</button>
          {canRenew(l)
            ? <button type="button" className="pk-b3 pk-b3--paper" disabled={busy} onClick={() => void act(() => bazaarApi.setListingStatus(l.id, 'active'))}>{tx('pack.bazaar.renew', 'Renew for 30 days')}</button>
            : <button type="button" className="pk-b3 pk-b3--paper" disabled={busy} onClick={() => void act(() => bazaarApi.setListingStatus(l.id, l.status === 'done' ? 'active' : 'done'))}>
              {l.status === 'done' ? tx('pack.bazaar.reopen', 'Reopen') : tx('pack.bazaar.markDone', 'Mark as done')}</button>}
        </div>
      ) : (
        <div className="bzd-cta">
          <button type="button" className="pk-b3 pk-b3--lapis" disabled={busy} onClick={() => void write()}>{tx('pack.bazaar.write', 'Message')}</button>
        </div>
      )}

      {/* KOMENTÁRE — predajca smie zmazať cudzí pod svojou ponukou. */}
      <section className="bz" style={{ gap: S.sm }} ref={cmRef}>
        <h2 className="bz-lbl">{tx('pack.bazaar.comments', 'Comments')} · {comments.length}</h2>
        <div className="bzd-box" style={{ ...PACK_BOX.subblock }}>
          {top.length === 0 && <p className="bz-note">{tx('pack.bazaar.comments.empty', 'Ask something. The seller and the pack will see it.')}</p>}
          {top.length > 0 && (
            <div className="bzd-cml">
              {top.map((c) => <div key={c.id}>{row(c)}{comments.filter((r) => r.parent_id === c.id).map((r) => row(r, true))}</div>)}
            </div>
          )}
          {replyTo && <p className="bz-note">{tx('pack.bazaar.replying', 'Replying')} · <button type="button" className="bz-link" style={{ minHeight: 24 }} onClick={() => setReplyTo(null)}>{tx('pack.bazaar.cancel', 'Cancel')}</button></p>}
          <div className="bzd-in">
            <textarea className="pf-field" rows={1} maxLength={500} value={cmText} onChange={(e) => setCmText(e.target.value)}
              placeholder={tx('pack.bazaar.comments.placeholder', 'Write a comment')} aria-label={tx('pack.bazaar.comments.placeholder', 'Write a comment')} />
            <button type="button" className="pk-b3 pk-b3--lapis" disabled={!cmText.trim() || busy} onClick={() => void sendComment()}>{tx('pack.bazaar.send', 'Send')}</button>
          </div>
        </div>
      </section>
      <p className="bz-note" style={{ textAlign: 'center' }}>{tx('pack.bazaar.noPay', 'Payments happen between you and the seller. DOGYPT only connects the pack.')}</p>
    </>
  );
}

function Seller({ l, onOpen }: { l: BazaarListing; onOpen?: () => void }) {
  const { tx } = useBazaarTx();
  const w: Who = l.seller;
  const num = w.n != null ? ` #${w.n}` : '';
  const inside = (
    <>
      <span className="pk-medallion">{w.photo ? <img src={sizedUrl(w.photo, 96)} alt="" /> : (w.name || '?').charAt(0).toUpperCase()}</span>
      <span style={{ minWidth: 0 }}>
        <b>{l.trader && l.trader_name ? l.trader_name : <>{w.name}{num && <span className="bzd-num">{num}</span>}</>}</b>
        <small>{l.trader
          ? `${tx('pack.bazaar.trader.tag', 'Business')} · ${w.name}${num}`
          : [tx('pack.bazaar.trader.tagPrivate', 'Private person'), w.dog].filter(Boolean).join(' · ')}</small>
      </span>
    </>
  );
  return onOpen ? <button type="button" className="bzd-who" onClick={onOpen}>{inside}</button> : <div className="bzd-who">{inside}</div>;
}

function CommentRow({ c, onReply, onDelete, re }: { c: BazaarComment; onReply?: () => void; onDelete: () => Promise<void>; re?: boolean }) {
  const { tx, lang } = useBazaarTx();
  return (
    <div className={`bzd-cm${re ? ' bzd-cm--re' : ''}`}>
      <div className="bzd-cmh">
        <b>{c.who.name}{c.who.n != null && <span className="bzd-num"> #{c.who.n}</span>}{c.seller && <span className="bz-note"> · {tx('pack.bazaar.seller', 'Seller')}</span>} <span className="bz-note">{agoLabel(Date.parse(c.created_at), lang)}</span></b>
        <PostMenu authorN={c.who.n} authorName={c.who.name} mine={c.mine} canDelete={c.can_delete} onDelete={c.can_delete ? onDelete : undefined} title={tx('pack.bazaar.comment', 'Comment')}
          report={{ label: tx('pack.bazaar.reportComment', 'Report comment'), send: (reason, n) => bazaarApi.reportMarket('comment', c.id, reason, n) }} />
      </div>
      <p>{c.body}</p>
      {onReply && <button type="button" className="bz-link" onClick={onReply}>{tx('pack.bazaar.reply', 'Reply')}</button>}
    </div>
  );
}
