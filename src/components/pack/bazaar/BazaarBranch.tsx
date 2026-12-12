// BAZAAR — POBOČKA (12. 12. 2026): verejný profil `/pack/bazaar/branch/:id` (kôš 2) a editor „moja pobočka“ (popup z JA).
// Pobočka je predajca, nie nový druh profilu: meno, logo, web, e-shop, adresa, hodiny + jej ponuka a recenzie packami.
// Overenie (`verified`) robí Matej ručne v DB, klient ho nikdy nenastavuje (zadanie: „Overenie pobočky robíš ty ručne“).
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PackLayout } from '@/components/pack/PackLayout';
import { PackPopup } from '@/components/pack/PackPopup';
import { SysIcon } from '@/components/pack/SysIcon';
import { PawRating } from '@/components/pack/addtrip/PawRating';
import { RatingPaws } from '@/components/pack/tripShared';
import { SosStyles, useBack } from '@/components/pack/sos/sosShared';
import { usePackIdentity } from '@/components/pack/usePackIdentity';
import { PlaceCheck, PLACE_FORM_CSS } from '@/components/pack/mapnotes/PlacePhotoSlots';
import { FONT_TITLE, FONT_UI, PACK_BOX, PACK_R, PACK_SPACE as S, PACK_TEXT, PACK_THEME as T, PF_FIELD_CSS } from '@/components/pack/packTheme';
import { B3_CSS } from '@/lib/papyrus3d';
import { sizedUrl } from '@/services/cloudinaryService';
import { bazaarApi, pawStats, useBazaarCatalog, useSellers, type BazaarBranch, type BazaarListingWithDistance, type BazaarReview } from '@/lib/bazaar/bazaarData';
import { BAZAAR_CSS, ListingCard, useBazaarTx } from './bazaarUi';
import { ReportButton } from './BazaarReport';

// ⚠️ JS template literal — spätný apostrof v komentári ho ukončí (`npm run check:css`).
const CSS = `
.bzb-head{display:flex;align-items:center;gap:${S.md}px;padding:${S.md}px;}
.bzb-head .pk-medallion{width:64px;height:64px;flex:none;font:600 ${PACK_TEXT.h2}px/1 ${FONT_UI};color:${T.inkWarm};}
.bzb-head h1{margin:0;font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.h2}px;line-height:1.2;letter-spacing:.02em;color:${T.inkStrong};overflow-wrap:anywhere;} /* písmo: meno */
.bzb-ok{display:inline-flex;align-items:center;gap:${S.xs}px;margin-top:${S.xs}px;padding:0 ${S.sm}px;min-height:24px;border-radius:${PACK_R.pill}px;border:1px solid ${T.growGreen};font-size:${PACK_TEXT.micro}px;font-weight:600;color:${T.growGreen};}
.bzb-info{display:flex;flex-direction:column;gap:${S.sm}px;padding:${S.md}px;font-size:${PACK_TEXT.body}px;}
.bzb-info span{display:flex;align-items:flex-start;gap:${S.sm}px;overflow-wrap:anywhere;}
.bzb-form{display:flex;flex-direction:column;gap:${S.md}px;padding-top:${S.xs}px;}
.bzb-form label{display:flex;flex-direction:column;gap:${S.xs}px;}
.bzb-form input{width:100%;padding:${S.md}px;font-family:${FONT_UI};font-size:${PACK_TEXT.lead}px;color:${T.inkStrong};}
html.papyrus3d .bzb-head h1{font-family:'LT Museum',serif;font-weight:400;font-size:${PACK_TEXT.h1}px;letter-spacing:0;color:var(--p3d-ink);} /* písmo: meno */
`;

const safeUrl = (u: string | null | undefined): string | null => {
  if (!u?.trim()) return null;
  const v = /^https?:\/\//i.test(u.trim()) ? u.trim() : `https://${u.trim()}`;
  try { return new URL(v).protocol.startsWith('http') ? v : null; } catch { return null; }
};

export default function BazaarBranchPage() {
  const { id } = useParams<{ id: string }>();
  const { tx, loc } = useBazaarTx();
  const navigate = useNavigate();
  const onBack = useBack('/pack/map?rovina=bazaar');
  const { session } = usePackIdentity();
  const uid = session?.user?.id ?? null;
  const { categories } = useBazaarCatalog();
  const [b, setB] = useState<BazaarBranch | null | undefined>(undefined);
  const [items, setItems] = useState<BazaarListingWithDistance[]>([]);
  const [reviews, setReviews] = useState<BazaarReview[]>([]);
  const [rate, setRate] = useState(false);
  const sellers = useSellers(reviews.map((r) => r.author_id));
  const stats = useMemo(() => pawStats(reviews), [reviews]);

  useEffect(() => {
    if (!id) return;
    let on = true;
    void bazaarApi.branch(id).then((x) => { if (on) setB(x); }).catch(() => { if (on) setB(null); });
    void bazaarApi.listings({ sellerKind: 'branch', limit: 100 }).then((r) => { if (on) setItems(r.filter((x) => x.branch_id === id)); }).catch(() => {});
    void bazaarApi.reviews({ branchId: id }).then((r) => { if (on) setReviews(r); }).catch(() => {});
    return () => { on = false; };
  }, [id]);

  const web = safeUrl(b?.web_url);
  return (
    <PackLayout onBack={onBack} backLabel={tx('pack.bazaar.back', 'BAZAAR')}>
      <SosStyles />
      <style>{B3_CSS + PF_FIELD_CSS + BAZAAR_CSS + CSS}</style>
      <div className="bz">
        {b === undefined && <div className="pk-skel" style={{ height: 160, borderRadius: PACK_R.card }} aria-hidden />}
        {b === null && <div className="bz-empty"><b>{tx('pack.bazaar.gone.title', 'This offer is gone')}</b></div>}
        {b && (<>
          <div className="bzb-head" style={{ ...PACK_BOX.card }}>
            <span className="pk-medallion">{b.logo_url ? <img src={sizedUrl(b.logo_url, 128)} alt="" /> : b.name.charAt(0).toUpperCase()}</span>
            <div style={{ minWidth: 0 }}>
              <h1>{b.name}</h1>
              {stats && <div className="bz-note" style={{ display: 'flex', alignItems: 'center', gap: S.sm }}><RatingPaws stars={stats.avg} size={16} gap={3} />{stats.avg.toLocaleString(loc, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} · {tx('pack.bazaar.reviews.count', '{n} reviews', { n: stats.n })}</div>}
              {b.verified && <span className="bzb-ok"><SysIcon name="fajka-zelena" size={12} />{tx('pack.bazaar.verified', 'Verified branch')}</span>}
            </div>
          </div>
          <div className="bzb-info" style={{ ...PACK_BOX.subblock }}>
            {b.address && <span><SysIcon name="poloha" size={18} />{b.address}</span>}
            {b.hours && <span><SysIcon name="kalendar" size={18} />{b.hours}</span>}
            {b.has_eshop && <span><SysIcon name="odkaz" size={18} />{tx('pack.bazaar.branch.eshop', 'E-shop with delivery')}</span>}
            {!b.address && !b.hours && !b.has_eshop && <span className="bz-note">{tx('pack.bazaar.branch.noInfo', 'No details yet.')}</span>}
          </div>
          {(web || (b.lat != null && b.lng != null)) && (
            <div className="bzd-cta" style={{ display: 'grid', gap: S.sm }}>
              {web && <button type="button" className="pk-b3 pk-b3--lapis" onClick={() => window.open(web, '_blank', 'noopener,noreferrer')}>{tx('pack.bazaar.web', 'Seller web')}</button>}
              {b.lat != null && b.lng != null && <button type="button" className="pk-b3 pk-b3--paper" onClick={() => navigate('/pack/map?rovina=bazaar')}>{tx('pack.bazaar.branch.map', 'Show on the map')}</button>}
            </div>
          )}
          <h2 className="bz-lbl">{tx('pack.bazaar.branch.offers', 'Offers')} · {items.length}</h2>
          {items.length === 0 ? <p className="bz-note">{tx('pack.bazaar.branch.noOffers', 'No offers right now.')}</p> : (
            <div className="bz-grid">{items.map((l) => <ListingCard key={l.id} l={l} cat={categories.find((c) => c.id === l.category_id)} onOpen={() => navigate(`/pack/bazaar/${l.id}`)} />)}</div>
          )}
          <h2 className="bz-lbl">{tx('pack.bazaar.reviews', 'Reviews')} · {reviews.length}</h2>
          <div className="bzb-info" style={{ ...PACK_BOX.subblock }}>
            {reviews.length === 0 && <p className="bz-note">{tx('pack.bazaar.reviews.empty', 'No reviews yet.')}</p>}
            {reviews.map((r) => { const a = sellers.get(r.author_id); return (
              <div key={r.id} style={{ display: 'flex', flexDirection: 'column', gap: S.xs }}>
                <span style={{ alignItems: 'center' }}><RatingPaws stars={r.paws} size={14} gap={2} /><b>{a?.name || tx('pack.feed.member', 'Member')}{a?.number != null && ` #${a.number}`}</b></span>
                {r.body && <span className="bz-note" style={{ color: T.inkStrong }}>{r.body}</span>}
              </div>
            ); })}
            {uid && uid !== b.owner_id && <button type="button" className="bz-link" onClick={() => setRate(true)}>{tx('pack.bazaar.reviews.add', 'Rate this seller')}</button>}
          </div>
          {uid && uid !== b.owner_id && <div style={{ display: 'flex', justifyContent: 'center' }}><ReportButton kind="bazaar_branch" refId={b.id} /></div>}
          {rate && <BranchRate onClose={() => setRate(false)} onSave={async (paws, body) => {
            const r = await bazaarApi.addReview({ branchId: b.id }, paws, body);
            setReviews((x) => [r, ...x.filter((y) => y.author_id !== r.author_id)]); setRate(false);
          }} />}
        </>)}
      </div>
    </PackLayout>
  );
}

function BranchRate({ onClose, onSave }: { onClose: () => void; onSave: (paws: number, body: string) => Promise<void> }) {
  const { tx } = useBazaarTx();
  const [paws, setPaws] = useState(0);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <PackPopup title={tx('pack.bazaar.reviews.add', 'Rate this seller')} onClose={onClose}>
      <style>{PF_FIELD_CSS + BAZAAR_CSS + CSS}</style>
      <div className="bzb-form bz">
        <div style={{ display: 'flex', justifyContent: 'center' }}><PawRating value={paws} onChange={(n) => { setPaws(n); setErr(null); }} size={36} /></div>
        <textarea className="pf-field" rows={3} maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} placeholder={tx('pack.bazaar.reviews.note', 'A word about the deal (optional)')}
          style={{ width: '100%', padding: S.md, fontFamily: FONT_UI, fontSize: PACK_TEXT.lead, color: T.inkStrong }} />
        {err && <p className="bz-note bz-note--bad" role="alert">{err}</p>}
        <button type="button" className="pk-b3 pk-b3--lapis" disabled={busy} onClick={async () => {
          if (paws < 1) { setErr(tx('pack.bazaar.reviews.needPaws', 'Pick how many paws first.')); return; }
          setBusy(true);
          try { await onSave(paws, body.trim()); } catch { setErr(tx('pack.bazaar.error', 'This did not load. Try again in a moment.')); setBusy(false); }
        }}>{tx('pack.bazaar.save.review', 'Save review')}</button>
      </div>
    </PackPopup>
  );
}

/** Editor „moja pobočka“ — vytvoriť alebo upraviť (popup z JA). */
export function BranchEditor({ branch, onClose, onSaved }: { branch: BazaarBranch | null; onClose: () => void; onSaved: (b: BazaarBranch) => void }) {
  const { tx } = useBazaarTx();
  const [f, setF] = useState({ name: branch?.name ?? '', web_url: branch?.web_url ?? '', address: branch?.address ?? '', hours: branch?.hours ?? '', has_eshop: branch?.has_eshop ?? false });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const field = (k: 'name' | 'web_url' | 'address' | 'hours', label: string, ph = '', max = 120) => (
    <label><span className="bz-lbl">{label}</span><input className="pf-field" value={f[k]} maxLength={max} placeholder={ph} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} /></label>
  );
  const save = async () => {
    if (f.name.trim().length < 2) { setErr(tx('pack.bazaar.branch.needName', 'Give the branch a name.')); return; }
    setBusy(true); setErr(null);
    try {
      const saved = await bazaarApi.upsertBranch({ name: f.name.trim(), web_url: f.web_url.trim() || null, address: f.address.trim() || null, hours: f.hours.trim() || null, has_eshop: f.has_eshop }, branch?.id);
      onSaved(saved);
    } catch { setErr(tx('pack.bazaar.error', 'This did not load. Try again in a moment.')); setBusy(false); }
  };
  return (
    <PackPopup title={branch ? tx('pack.bazaar.branch.edit', 'My branch') : tx('pack.bazaar.branch.create', 'Create a branch')} onClose={onClose}>
      <style>{PF_FIELD_CSS + PLACE_FORM_CSS + BAZAAR_CSS + CSS}</style>
      <div className="bzb-form bz">
        {field('name', tx('pack.bazaar.branch.name', 'Name'), '', 80)}
        {field('web_url', tx('pack.bazaar.branch.web', 'Web'), 'https://', 200)}
        {field('address', tx('pack.bazaar.branch.address', 'Address'), '', 160)}
        {field('hours', tx('pack.bazaar.branch.hours', 'Opening hours'), tx('pack.bazaar.branch.hoursPh', 'Mon-Fri 9-18'), 160)}
        <PlaceCheck on={f.has_eshop} onChange={(v) => setF((x) => ({ ...x, has_eshop: v }))} label={tx('pack.bazaar.branch.eshopQ', 'We have an e-shop')} />
        <p className="bz-note">{tx('pack.bazaar.branch.verifyNote', 'DOGYPT verifies branches by hand. The badge appears after the check.')}</p>
        {err && <p className="bz-note bz-note--bad" role="alert">{err}</p>}
        <button type="button" className="pk-b3 pk-b3--lapis" disabled={busy} onClick={() => void save()}>{tx('pack.bazaar.save', 'Save')}</button>
      </div>
    </PackPopup>
  );
}
