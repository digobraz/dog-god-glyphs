// FEED — KARTA PONUKY zo ŠTÍTKOM MARKET (12. 12. 2026). Ponuka je bežná karta feedu so štítkom, nie nová
// paralelná logika: rovnaká hlavička (autor + čas), fotka, názov + cena, štvorica akcií a vstup do detailu. Strop (max 1 z 5
// položiek, aby sa feed nezmenil na katalóg) drží `PackFeed.withBazaar()`. Zadanie `plany/bazaar-2026-12-12.md`.
// ⚠️ JS template literal — spätný apostrof v komentári ho ukončí (`npm run check:css`).
import { useNavigate } from 'react-router-dom';
import { LikeMark, SaveMark, ShareMark } from '@/components/pack/SysIcon';
import { useBazaarCatalog, useBazaarMarks, type BazaarListing as Listing } from '@/lib/bazaar/bazaarData';
import { marketUrl } from '@/lib/bazaar/marketUrl';
import { MarketGlyph, useBazaarTx, useListingPrice, typeTag, whoLine } from '@/components/pack/bazaar/bazaarUi';
import { PACK_THEME, PACK_R, PACK_SPACE, PACK_TEXT, FONT_TITLE, FONT_UI, PACK_AVATAR } from '@/components/pack/packTheme';
import { LAPIS, LAPIS_BTN_SHADOW } from '@/components/pack/navGoldSkin';
import { sizedUrl } from '@/services/cloudinaryService';
import { agoLabel } from './feedData';
import { shareOut } from './feedShare';
import { APP_NEW } from '@/lib/packFlags';

const T = PACK_THEME;
const S = PACK_SPACE;
const TX = PACK_TEXT;

export const FEED_BAZAAR_CSS = `
.pfb{overflow:hidden;}
.pfb-head{display:flex;align-items:center;gap:${S.sm}px;padding:${S.md}px;}
.pfb-head .pk-medallion{width:${PACK_AVATAR.head}px;height:${PACK_AVATAR.head}px;font:600 ${TX.body}px/1 ${FONT_UI};color:${T.inkWarm};}
.pfb-who{min-width:0;flex:1;}
.pfb-who b{display:block;font-family:${FONT_TITLE};font-weight:700;font-size:${TX.body}px;letter-spacing:.02em;color:${T.inkStrong};} /* písmo: meno */
.pfb-who small{font-size:${TX.label}px;color:${T.inkWarm};}
.pfb-tag{display:inline-flex;align-items:center;min-height:24px;padding:0 ${S.sm}px;border-radius:${PACK_R.pill}px;border:1px solid ${T.cardEdge};font:600 ${TX.micro}px/1 ${FONT_UI};letter-spacing:.14em;text-transform:uppercase;color:${T.inkStrong};}
.pfb-ph{display:block;width:100%;aspect-ratio:4/3;background:${T.tileBg} center/cover no-repeat;cursor:pointer;border:0;padding:0;}
.pfb-ph--none{display:grid;place-items:center;aspect-ratio:2/1;}
.pfb-tx{padding:${S.md}px ${S.md}px 0;display:flex;flex-direction:column;gap:${S.xs}px;}
.pfb-tx h3{margin:0;font-family:${FONT_TITLE};font-weight:700;font-size:${TX.lead}px;line-height:1.3;color:${T.inkStrong};overflow-wrap:anywhere;} /* písmo: nadpis */
.pfb-tx span{font:600 ${TX.lead}px/1.3 ${FONT_UI};color:${LAPIS.edge};}
.pfb-foot{display:flex;align-items:center;gap:${S.lg}px;padding:${S.md}px;}
.pfb-foot .lk{background:none;border:0;padding:0;cursor:pointer;color:${T.inkStrong};display:inline-flex;align-items:center;gap:${S.xs}px;font:600 ${TX.label}px/1 ${FONT_UI};transition:transform .12s ease;}
.pfb-foot .lk:active{transform:scale(.85);}
.pfb-foot .sp{flex:1;}
.pfb-go{border:1px solid ${LAPIS.deep};background:${LAPIS.grad};color:${LAPIS.ink};box-shadow:${LAPIS_BTN_SHADOW};border-radius:${PACK_R.field}px;cursor:pointer;
  padding:${S.sm}px ${S.md}px;font-family:${FONT_TITLE};font-weight:700;font-size:${TX.micro}px;letter-spacing:.14em;text-transform:uppercase;white-space:nowrap;} /* písmo: cta */
html.papyrus3d .pfb-head .pk-medallion{border:3px solid var(--p3d-gold);box-shadow:0 0 0 2px var(--p3d-ink);}
html.papyrus3d .pfb-who b{font-family:'LT Museum',serif;font-weight:400;font-size:${TX.h2}px;line-height:1.1;letter-spacing:0;color:var(--p3d-ink);} /* písmo: meno */
html.papyrus3d .pfb-tx h3{font-family:'LT Museum',serif;font-weight:400;font-size:${TX.h2}px;letter-spacing:0;color:var(--p3d-ink);} /* písmo: nadpis */
html.papyrus3d .pfb-go.pk-b3{min-height:56px;padding:0 ${S.lg}px;border:2.5px solid var(--b3-l);border-radius:var(--b3-r);
  background:linear-gradient(180deg,var(--b3-a),var(--b3-b));color:var(--b3-i);font:400 ${TX.lead}px/1 'LT Museum',serif;letter-spacing:0;text-transform:none;} /* písmo: cta */
`;

export function FeedBazaarCard({ l }: { l: Listing }) {
  const { tx, lang } = useBazaarTx();
  const navigate = useNavigate();
  const price = useListingPrice();
  const marks = useBazaarMarks([l.id]);
  const { categories } = useBazaarCatalog();
  const name = whoLine(l, tx('pack.feed.member', 'Member'));
  const market = tx('pack.bazaar.title', 'Market');
  const tag = typeTag(l.offer_type, tx);
  const open = () => navigate(`/pack/bazaar/${l.id}`);
  return (
    <article className="pfb">
      <div className="pfb-head">
        <span className="pk-medallion">{l.seller.photo ? <img src={sizedUrl(l.seller.photo, 80)} alt="" /> : name.charAt(0).toUpperCase()}</span>
        <div className="pfb-who"><b>{name}</b><small>{[l.place_label, agoLabel(Date.parse(l.published_at), lang)].filter(Boolean).join(' · ')}</small></div>
        <span className="pfb-tag">{tag ? `${market} · ${tag.text}` : market}</span>
      </div>
      <button type="button" className={`pfb-ph${l.photos[0] ? '' : ' pfb-ph--none'}`} aria-label={l.title} style={l.photos[0] ? { backgroundImage: `url(${sizedUrl(l.photos[0], 1080)})` } : undefined} onClick={open}>
        {!l.photos[0] && <MarketGlyph it={categories.find((c) => c.id === l.category_id)} size={88} />}
      </button>
      <div className="pfb-tx"><h3>{l.title}</h3><span>{price(l)}</span></div>
      <div className="pfb-foot">
        <button type="button" className="lk" aria-pressed={marks.liked(l.id)} aria-label={tx('pack.feed.act.like', 'Like')} onClick={() => marks.toggle(l.id, 'like')}><LikeMark on={marks.liked(l.id)} />{marks.likes(l.id) > 0 && marks.likes(l.id)}</button>
        <button type="button" className="lk" aria-pressed={marks.saved(l.id)} aria-label={tx('pack.feed.act.save', 'Save')} onClick={() => marks.toggle(l.id, 'save')}><SaveMark on={marks.saved(l.id)} /></button>
        <button type="button" className="lk" aria-label={tx('pack.feed.act.share', 'Share')} onClick={() => void shareOut({ text: `${l.title} · ${price(l)}`, url: marketUrl(l.id), photo: l.photos[0] }, tx)}><ShareMark /></button>
        <span className="sp" />
        <button type="button" className={`pfb-go${APP_NEW ? ' pk-b3 pk-b3--paper' : ''}`} onClick={open}>{tx('pack.bazaar.view', 'View')}</button>
      </div>
    </article>
  );
}
