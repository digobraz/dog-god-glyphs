// BAZAAR — DETAIL INZERÁTU `/pack/bazaar/:id` (kôš 2 POZERÁM SA, 12. 12. 2026). Karta objektu: fotky, cena podľa režimu,
// popis, predajca (meno + #číslo psa), packy, komentáre, recenzie, 👁 zobrazenia · 🔗 kliky, CTA „Napísať“ (DM) a „Web predajcu“.
// Akcie podľa lock §4.2 (revízia 26. 10.): labka · komentár · ☆ · ↗. ➕ „použiť“ tu nemá čo použiť (nie je to plán ani výlet).
// Zadanie `plany/bazaar-2026-12-12.md`. Pri otvorení sa zapíše `view` (dedupe 1× za deň a diváka robí DB, vlastník sa nepočíta).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PackLayout } from '@/components/pack/PackLayout';
import { PackPopup } from '@/components/pack/PackPopup';
import { SysIcon, LikeMark, CommentMark, SaveMark, ShareMark } from '@/components/pack/SysIcon';
import { PawRating } from '@/components/pack/addtrip/PawRating';
import { RatingPaws } from '@/components/pack/tripShared';
import { SosStyles, useBack } from '@/components/pack/sos/sosShared';
import { usePackIdentity } from '@/components/pack/usePackIdentity';
import { agoLabel } from '@/components/pack/feed/feedData';
import { shareOut } from '@/components/pack/feed/feedShare';
import { emitOpenThread } from '@/components/pack/messaging/openBridge';
import { FONT_TITLE, FONT_UI, PACK_BOX, PACK_R, PACK_SPACE as S, PACK_TEXT, PACK_THEME as T, PF_FIELD_CSS } from '@/components/pack/packTheme';
import { LAPIS, PICK_INK } from '@/components/pack/navGoldSkin';
import { B3_CSS } from '@/lib/papyrus3d';
import { useToast } from '@/hooks/use-toast';
import { sizedUrl } from '@/services/cloudinaryService';
import {
  bazaarApi, nameOf, pawStats, useBazaarCatalog, useBazaarMarks, useListing, useSellers,
  type BazaarBranch, type BazaarComment, type BazaarReview,
} from '@/lib/bazaar/bazaarData';
import { ReportButton } from './BazaarReport';
import { BAZAAR_CSS, typeTag, useBazaarTx, useListingPrice } from './bazaarUi';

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
.bzd-eb{display:flex;flex-wrap:wrap;align-items:center;gap:${S.sm}px;}
.bzd-h{margin:0;font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.h1}px;line-height:1.15;letter-spacing:.02em;color:${T.inkStrong};overflow-wrap:anywhere;} /* písmo: nadpis */
.bzd-price{margin:0;font-size:${PACK_TEXT.h2}px;font-weight:600;color:${LAPIS.edge};}
.bzd-meta{margin:0;display:flex;flex-wrap:wrap;align-items:center;gap:${S.sm}px;font-size:${PACK_TEXT.label}px;color:${T.inkWarm};}
.bzd-meta span{display:inline-flex;align-items:center;gap:${S.xs}px;}
.bzd-st{display:inline-flex;align-items:center;min-height:24px;padding:0 ${S.sm}px;border-radius:${PACK_R.pill}px;border:1px solid ${T.cardEdge};font-size:${PACK_TEXT.micro}px;font-weight:600;letter-spacing:.02em;color:${T.inkStrong};}
.bzd-desc{margin:0;font-size:${PACK_TEXT.lead}px;line-height:1.5;white-space:pre-line;overflow-wrap:anywhere;}
.bzd-box{padding:${S.md}px;display:flex;flex-direction:column;gap:${S.sm}px;}
.bzd-who{display:flex;align-items:center;gap:${S.md}px;}
.bzd-who .pk-medallion{width:48px;height:48px;flex:none;font:600 ${PACK_TEXT.lead}px/1 ${FONT_UI};color:${T.inkWarm};}
.bzd-who b{display:block;font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.lead}px;letter-spacing:.02em;color:${T.inkStrong};} /* písmo: meno */
.bzd-who small{font-size:${PACK_TEXT.label}px;color:${T.inkWarm};}
.bzd-num{font-weight:600;color:${LAPIS.edge};}
.bzd-acts{display:flex;align-items:center;gap:${S.sm}px;}
.bzd-acts button{all:unset;box-sizing:border-box;cursor:pointer;min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:${S.xs}px;border-radius:${PACK_R.tile}px;font-size:${PACK_TEXT.label}px;font-weight:600;}
.bzd-acts button:active{transform:scale(.92);}
.bzd-cta{display:grid;grid-template-columns:1fr;gap:${S.sm}px;}
@media (min-width:480px){.bzd-cta{grid-template-columns:1fr 1fr;}}
.bzd-cm{display:flex;flex-direction:column;gap:${S.sm}px;padding:${S.sm}px 0;border-top:1px solid ${T.hairline};}
.bzd-cm:first-of-type{border-top:0;}
.bzd-cm--re{margin-left:${S.lg}px;}
.bzd-cm b{font-size:${PACK_TEXT.label}px;color:${T.inkStrong};}
.bzd-cm p{margin:0;font-size:${PACK_TEXT.body}px;line-height:1.45;overflow-wrap:anywhere;white-space:pre-line;}
.bzd-in{display:flex;gap:${S.sm}px;align-items:flex-end;}
.bzd-in textarea{flex:1;min-width:0;min-height:44px;padding:${S.sm}px ${S.md}px;font-family:${FONT_UI};font-size:${PACK_TEXT.body}px;color:${T.inkStrong};resize:none;}
.bzd-in .pk-b3{width:auto;min-height:44px;padding:0 ${S.lg}px;font-size:${PACK_TEXT.body}px;}
.bzd-paws{display:flex;justify-content:center;padding:${S.sm}px 0;}
.bzd-rv{display:flex;flex-direction:column;gap:${S.xs}px;padding:${S.sm}px 0;border-top:1px solid ${T.hairline};}
.bzd-rv:first-of-type{border-top:0;}
.bzd-sheet{display:flex;flex-direction:column;gap:${S.lg}px;padding-top:${S.xs}px;}
.bzd-sheet textarea{width:100%;min-height:88px;padding:${S.md}px;font-family:${FONT_UI};font-size:${PACK_TEXT.lead}px;color:${T.inkStrong};resize:vertical;}
html.papyrus3d .bzd-h{font-family:'LT Museum',serif;font-weight:400;letter-spacing:0;color:var(--p3d-ink);} /* písmo: nadpis */
html.papyrus3d .bzd-who b{font-family:'LT Museum',serif;font-weight:400;font-size:${PACK_TEXT.h2}px;letter-spacing:0;color:var(--p3d-ink);} /* písmo: meno */
`;

const safeUrl = (u: string | null | undefined): string | null => {
  if (!u) return null;
  const v = /^https?:\/\//i.test(u.trim()) ? u.trim() : `https://${u.trim()}`;
  try { return new URL(v).protocol.startsWith('http') ? v : null; } catch { return null; }
};

export default function BazaarListingPage() {
  const { id } = useParams<{ id: string }>();
  const onBack = useBack('/pack/map?rovina=bazaar');
  const { tx } = useBazaarTx();
  const { l, loading, reload } = useListing(id);
  return (
    <PackLayout onBack={onBack} backLabel={tx('pack.bazaar.back', 'BAZAAR')}>
      <SosStyles />
      <style>{B3_CSS + PF_FIELD_CSS + BAZAAR_CSS + CSS}</style>
      <div className="bz bzd">
        {loading && <div className="pk-skel" style={{ height: 320, borderRadius: PACK_R.card }} aria-hidden />}
        {!loading && !l && <div className="bz-empty"><b>{tx('pack.bazaar.gone.title', 'This offer is gone')}</b><p>{tx('pack.bazaar.gone.text', 'It was removed, or it is no longer active.')}</p></div>}
        {l && <Body key={l.id} l={l} reload={reload} />}
      </div>
    </PackLayout>
  );
}

function Body({ l, reload }: { l: NonNullable<ReturnType<typeof useListing>['l']>; reload: () => void }) {
  const { tx, lang, loc } = useBazaarTx();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { session } = usePackIdentity();
  const uid = session?.user?.id ?? null;
  const mine = !!uid && l.owner_id === uid;
  const { types, categories } = useBazaarCatalog();
  const price = useListingPrice();
  const marks = useBazaarMarks([l.id]);
  const [photoI, setPhotoI] = useState(0);
  const galRef = useRef<HTMLDivElement>(null);
  const [branch, setBranch] = useState<BazaarBranch | null>(null);
  const [comments, setComments] = useState<BazaarComment[]>([]);
  const [reviews, setReviews] = useState<BazaarReview[]>([]);
  const [cmText, setCmText] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const [counts, setCounts] = useState({ views: l.views_count, web: l.web_clicks_count });
  const cmRef = useRef<HTMLDivElement>(null);

  const type = types.find((x) => x.id === l.offer_type);
  const cat = categories.find((x) => x.id === l.category_id);
  const tag = typeTag(l.offer_type, tx);
  const sellers = useSellers([l.owner_id, ...comments.map((c) => c.author_id), ...reviews.map((r) => r.author_id)]);
  const seller = sellers.get(l.owner_id) ?? null;
  const stats = useMemo(() => pawStats(reviews), [reviews]);
  const webUrl = safeUrl(l.web_url ?? branch?.web_url);

  // `view` sa zapíše raz pri otvorení; DB deduplikuje 1× za deň a diváka a vlastníka nepočíta.
  useEffect(() => {
    if (mine) return;
    void bazaarApi.track(l.id, 'view').then((counted) => { if (counted) setCounts((c) => ({ ...c, views: c.views + 1 })); });
  }, [l.id, mine]);
  useEffect(() => {
    let on = true;
    void bazaarApi.comments(l.id).then((r) => { if (on) setComments(r); }).catch(() => {});
    void bazaarApi.reviews({ listingId: l.id }).then((r) => { if (on) setReviews(r); }).catch(() => {});
    if (l.branch_id) void bazaarApi.branch(l.branch_id).then((b) => { if (on) setBranch(b); }).catch(() => {});
    return () => { on = false; };
  }, [l.id, l.branch_id]);

  const write = async () => {
    // Vlákno vznikne cez existujúce správy (DM): adresa je poradové číslo psa predajcu (`start_member_dm`).
    void bazaarApi.track(l.id, 'contact');
    const n = seller?.number ?? null;
    if (n == null) { toast({ description: tx('pack.bazaar.dmFail', 'Messaging this seller is not possible right now.') }); return; }
    try {
      const m = await import('@/components/pack/messaging/packMessaging');
      const conv = await m.startMemberDM(n);
      if (conv) emitOpenThread(conv); else toast({ description: tx('pack.bazaar.dmFail', 'Messaging this seller is not possible right now.') });
    } catch { toast({ description: tx('pack.bazaar.dmFail', 'Messaging this seller is not possible right now.') }); }
  };
  const openWeb = () => {
    if (!webUrl) return;
    void bazaarApi.track(l.id, 'web').then((counted) => { if (counted) setCounts((c) => ({ ...c, web: c.web + 1 })); });
    window.open(webUrl, '_blank', 'noopener,noreferrer');
  };
  const sendComment = async () => {
    const body = cmText.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const c = await bazaarApi.addComment(l.id, body, replyTo);
      setComments((x) => [...x, c]); setCmText(''); setReplyTo(null);
    } catch { toast({ description: tx('pack.bazaar.error', 'This did not load. Try again in a moment.') }); }
    finally { setSending(false); }
  };

  const onGalScroll = () => {
    const el = galRef.current;
    if (el) setPhotoI(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };
  const status = l.status === 'reserved' ? tx('pack.bazaar.status.reserved', 'Reserved') : l.status === 'done' ? tx('pack.bazaar.status.done', 'Done') : l.status === 'hidden' ? tx('pack.bazaar.status.hidden', 'Hidden') : null;
  const when = agoLabel(Date.parse(l.created_at), lang);
  const topComments = comments.filter((c) => !c.parent_id);
  const myReview = reviews.find((r) => r.author_id === uid);

  return (
    <>
      <div ref={galRef} className="bzd-gal" onScroll={onGalScroll} aria-label={tx('pack.bazaar.photos', 'Photos')}>
        {l.photos.length === 0 && <span><span className="bz-em" aria-hidden>{cat?.emoji ?? ''}</span></span>}
        {l.photos.map((p, i) => <span key={p} role="img" aria-label={`${l.title} ${i + 1}`} style={{ backgroundImage: `url(${sizedUrl(p, 900)})` }} />)}
      </div>
      {l.photos.length > 1 && <div className="bzd-dots" aria-hidden>{l.photos.map((p, i) => <i key={p} className={i === photoI ? 'on' : ''} />)}</div>}

      <div className="bz" style={{ gap: S.sm }}>
        <div className="bzd-eb">
          {type && <span className="bz-lbl">{type.emoji} {nameOf(type.name, lang)}</span>}
          {cat && <span className="bz-lbl">· {nameOf(cat.name, lang)}</span>}
          {tag && <span className="bzd-st">{tag.text}</span>}
          {status && <span className="bzd-st">{status}</span>}
        </div>
        <h1 className="bzd-h">{l.title}</h1>
        <p className="bzd-price">{price(l)}</p>
        <p className="bzd-meta">
          {l.place_label && <span><SysIcon name="poloha" size={16} />{l.place_label}</span>}
          {when && <span>{when}</span>}
          <span title={tx('pack.bazaar.views', 'Views')}><SysIcon name="oko" size={16} />{counts.views}</span>
          <span title={tx('pack.bazaar.clicks', 'Clicks to the seller web')}><SysIcon name="odkaz" size={16} />{counts.web}</span>
        </p>
      </div>

      {l.description && <p className="bzd-desc">{l.description}</p>}
      {l.condition && <p className="bz-note">{tx('pack.bazaar.condition', 'Condition')}: {l.condition}</p>}

      <div className="bzd-acts" role="group">
        <button type="button" aria-pressed={marks.liked(l.id)} aria-label={tx('pack.feed.act.like', 'Like')} onClick={() => marks.toggle(l.id, 'like')}><LikeMark on={marks.liked(l.id)} /></button>
        <button type="button" aria-label={tx('pack.feed.act.comment', 'Comments')} onClick={() => cmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><CommentMark n={comments.length} />{comments.length > 0 && comments.length}</button>
        <button type="button" aria-pressed={marks.saved(l.id)} aria-label={tx('pack.bazaar.save', 'Save')} onClick={() => { marks.toggle(l.id, 'save'); }}><SaveMark on={marks.saved(l.id)} /></button>
        <button type="button" aria-label={tx('pack.feed.act.share', 'Share')} onClick={() => void shareOut({ text: `${l.title} · ${price(l)}`, url: `${window.location.origin}/pack/bazaar/${l.id}`, photo: l.photos[0] }, tx)}><ShareMark /></button>
      </div>

      {/* PREDAJCA — meno + #číslo psa; pobočka vedie na svoj profil. */}
      <div className="bzd-box" style={{ ...PACK_BOX.subblock }}>
        {l.seller_kind === 'branch' && branch ? (
          <button type="button" className="bzd-who" style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: S.md }} onClick={() => navigate(`/pack/bazaar/branch/${branch.id}`)}>
            <span className="pk-medallion">{branch.logo_url ? <img src={sizedUrl(branch.logo_url, 96)} alt="" /> : branch.name.charAt(0).toUpperCase()}</span>
            <span><b>{branch.name}</b><small>{branch.verified ? tx('pack.bazaar.verified', 'Verified branch') : tx('pack.bazaar.branch', 'Branch')}</small></span>
          </button>
        ) : (
          <div className="bzd-who">
            <span className="pk-medallion">{seller?.photo ? <img src={sizedUrl(seller.photo, 96)} alt="" /> : (seller?.name || '?').charAt(0).toUpperCase()}</span>
            <span>
              <b>{seller?.name || tx('pack.feed.member', 'Member')}{seller?.number != null && <> <span className="bzd-num">#{seller.number}</span></>}</b>
              {seller?.dog && <small>{seller.dog}</small>}
            </span>
          </div>
        )}
        {stats && (
          <div className="bzd-meta"><RatingPaws stars={stats.avg} size={16} gap={3} /><span>{stats.avg.toLocaleString(loc, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} · {tx('pack.bazaar.reviews.count', '{n} reviews', { n: stats.n })}</span></div>
        )}
      </div>

      {mine ? (
        <div className="bzd-cta">
          <button type="button" className="pk-b3 pk-b3--lapis" onClick={() => navigate(`/pack/bazaar/new?edit=${l.id}`)}>{tx('pack.bazaar.edit', 'Edit')}</button>
          <button type="button" className="pk-b3 pk-b3--paper" onClick={async () => {
            try { await bazaarApi.update(l.id, { status: l.status === 'done' ? 'active' : 'done' }); reload(); } catch { toast({ description: tx('pack.bazaar.error', 'This did not load. Try again in a moment.') }); }
          }}>{l.status === 'done' ? tx('pack.bazaar.reopen', 'Reopen') : tx('pack.bazaar.markDone', 'Mark as done')}</button>
        </div>
      ) : (
        <div className="bzd-cta">
          <button type="button" className="pk-b3 pk-b3--lapis" onClick={() => void write()}>{tx('pack.bazaar.write', 'Message')}</button>
          {webUrl && <button type="button" className="pk-b3 pk-b3--paper" onClick={openWeb}>{tx('pack.bazaar.web', 'Seller web')}</button>}
        </div>
      )}

      {/* RECENZIE — packy (nie hviezdičky). Vlastný inzerát nehodnotím. */}
      <section className="bz" style={{ gap: S.sm }}>
        <h2 className="bz-lbl">{tx('pack.bazaar.reviews', 'Reviews')} · {reviews.length}</h2>
        <div className="bzd-box" style={{ ...PACK_BOX.subblock }}>
          {reviews.length === 0 && <p className="bz-note">{tx('pack.bazaar.reviews.empty', 'No reviews yet.')}</p>}
          {reviews.map((r) => {
            const a = sellers.get(r.author_id);
            return (
              <div key={r.id} className="bzd-rv">
                <div className="bzd-meta"><RatingPaws stars={r.paws} size={14} gap={2} /><b>{a?.name || tx('pack.feed.member', 'Member')}{a?.number != null && <span className="bzd-num"> #{a.number}</span>}</b></div>
                {r.body && <p className="bzd-desc" style={{ fontSize: PACK_TEXT.body }}>{r.body}</p>}
              </div>
            );
          })}
          {!mine && <button type="button" className="bz-link" onClick={() => setRateOpen(true)}>{myReview ? tx('pack.bazaar.reviews.edit', 'Change my review') : tx('pack.bazaar.reviews.add', 'Rate this seller')}</button>}
        </div>
      </section>

      {/* KOMENTÁRE */}
      <section className="bz" style={{ gap: S.sm }} ref={cmRef}>
        <h2 className="bz-lbl">{tx('pack.bazaar.comments', 'Comments')} · {comments.length}</h2>
        <div className="bzd-box" style={{ ...PACK_BOX.subblock }}>
          {topComments.length === 0 && <p className="bz-note">{tx('pack.bazaar.comments.empty', 'Ask something. The seller and the pack will see it.')}</p>}
          {topComments.map((c) => (
            <div key={c.id}>
              <CommentRow c={c} sellers={sellers} onReply={() => { setReplyTo(c.id); }} replyLabel={tx('pack.bazaar.reply', 'Reply')} />
              {comments.filter((r) => r.parent_id === c.id).map((r) => <CommentRow key={r.id} c={r} sellers={sellers} re />)}
            </div>
          ))}
          {replyTo && <p className="bz-note">{tx('pack.bazaar.replying', 'Replying')} · <button type="button" className="bz-link" style={{ minHeight: 24 }} onClick={() => setReplyTo(null)}>{tx('pack.bazaar.cancel', 'Cancel')}</button></p>}
          <div className="bzd-in">
            <textarea className="pf-field" rows={1} maxLength={500} value={cmText} onChange={(e) => setCmText(e.target.value)}
              placeholder={tx('pack.bazaar.comments.placeholder', 'Write a comment')} aria-label={tx('pack.bazaar.comments.placeholder', 'Write a comment')} />
            <button type="button" className="pk-b3 pk-b3--lapis" disabled={!cmText.trim() || sending} onClick={() => void sendComment()}>{tx('pack.bazaar.send', 'Send')}</button>
          </div>
        </div>
      </section>

      {!mine && <div style={{ display: 'flex', justifyContent: 'center' }}><ReportButton kind="bazaar_listing" refId={l.id} /></div>}

      {rateOpen && (
        <RateSheet initial={myReview} onClose={() => setRateOpen(false)} onSave={async (paws, body) => {
          const r = await bazaarApi.addReview({ listingId: l.id }, paws, body);
          setReviews((x) => [r, ...x.filter((y) => y.author_id !== r.author_id)]);
          setRateOpen(false);
        }} />
      )}
    </>
  );
}

function CommentRow({ c, sellers, onReply, replyLabel, re }: { c: BazaarComment; sellers: ReturnType<typeof useSellers>; onReply?: () => void; replyLabel?: string; re?: boolean }) {
  const { tx, lang } = useBazaarTx();
  const a = sellers.get(c.author_id);
  return (
    <div className={`bzd-cm${re ? ' bzd-cm--re' : ''}`}>
      <b>{a?.name || tx('pack.feed.member', 'Member')}{a?.number != null && <span className="bzd-num"> #{a.number}</span>} <span className="bz-note" style={{ display: 'inline' }}>{agoLabel(Date.parse(c.created_at), lang)}</span></b>
      <p>{c.body}</p>
      {onReply && <button type="button" className="bz-link" onClick={onReply}>{replyLabel}</button>}
    </div>
  );
}

function RateSheet({ initial, onClose, onSave }: { initial?: BazaarReview; onClose: () => void; onSave: (paws: number, body: string) => Promise<void> }) {
  const { tx } = useBazaarTx();
  const [paws, setPaws] = useState(initial?.paws ?? 0);
  const [body, setBody] = useState(initial?.body ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async () => {
    if (paws < 1) { setErr(tx('pack.bazaar.reviews.needPaws', 'Pick how many paws first.')); return; }
    setBusy(true); setErr(null);
    try { await onSave(paws, body.trim().slice(0, 500)); } catch { setErr(tx('pack.bazaar.error', 'This did not load. Try again in a moment.')); setBusy(false); }
  };
  return (
    <PackPopup title={tx('pack.bazaar.reviews.add', 'Rate this seller')} onClose={onClose}>
      <style>{PF_FIELD_CSS}{BAZAAR_CSS}{CSS}</style>
      <div className="bzd-sheet bz">
        <div className="bzd-paws"><PawRating value={paws} onChange={(n) => { setPaws(n); setErr(null); }} size={36} /></div>
        <textarea className="pf-field" rows={3} maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} placeholder={tx('pack.bazaar.reviews.note', 'A word about the deal (optional)')} />
        {err && <p className="bz-note bz-note--bad" role="alert" style={{ color: PICK_INK.red }}>{err}</p>}
        <button type="button" className="pk-b3 pk-b3--lapis" disabled={busy} onClick={() => void submit()}>{tx('pack.bazaar.save.review', 'Save review')}</button>
      </div>
    </PackPopup>
  );
}
