import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useT, ensurePackDict } from '@/i18n/LanguageContext';
import { BAZAAR_ON } from '@/lib/packFlags';
import { Seo } from '@/components/Seo';
import NotFound from '@/pages/NotFound';
import { SMALL_P3D_CSS, SP_PAPER, SmallTop } from '@/components/legal/smallPageKit';
import { SOS_CSS } from '@/components/pack/sos/sosShared';
import { SysIcon } from '@/components/pack/SysIcon';
import { FONT_UI, PACK_R, PACK_SPACE as S, PACK_TEXT, PACK_THEME as T } from '@/components/pack/packTheme';
import { LAPIS } from '@/components/pack/navGoldSkin';
import { B3_CSS } from '@/lib/papyrus3d';
import { sizedUrl } from '@/services/cloudinaryService';
import { nameOf } from '@/lib/bazaar/bazaarData';
import { BAZAAR_CSS, MarketGlyph, typeTag, useBazaarTx, useListingPrice } from '@/components/pack/bazaar/bazaarUi';
import type { PriceMode } from '@/lib/bazaar/api';

/**
 * MARKET — VEREJNÁ STRÁNKA INZERÁTU `/market/:id` (13. 12. 2026, Matej: *„ok postavme to“*). Vzor = `/lost/:slug`
 * (šat SmallTop + papyrus), obsah = detail `/pack/bazaar/:id` bez akcií člena (rovnaké triedy `bz-*`, tokeny packTheme).
 * BEZ PRIHLÁSENIA, noindex. Číta LEN anon RPC `bazaar_public` (migrácia 20270120): žiadne súradnice ani user_id, telefón v texte
 * je zakrytý. Napísať predajcovi sa dá až v appke: CTA vedie na `/pack/bazaar/:id` (brána pošle hosťa na prihlásenie).
 * Náhľad pre siete (titulok, fotka) vkladá Worker, `marketPage` v `scripts/cloudflare/worker.js`. Za `BAZAAR_ON`.
 */
export default function MarketPublic() {
  const { id } = useParams<{ id: string }>();
  if (!BAZAAR_ON) return <NotFound />;
  return <Inner id={id ?? ''} />;
}

type Glyph = { emoji: string | null; icon: string | null; name: Record<string, string> | null };
type Row = {
  id: string; title: string; description: string; photos: string[]; price_cents: number | null; currency: string;
  price_mode: PriceMode; condition: string | null; place_label: string; status: string; offer_type: string;
  type: Glyph; category: Glyph; trader: boolean; trader_name: string | null; seller_name: string; seller_n: number | null;
};

// ⚠️ JS template literal — spätný apostrof v komentári ho ukončí (`npm run check:css`).
const CSS = `
.mp-main{flex:1 1 auto;display:flex;flex-direction:column;align-items:center;padding:${S.lg}px ${S.lg}px ${S.xxxl}px;}
.mp-col{width:100%;max-width:640px;margin:0 auto;gap:${S.md}px;}
.mp-gal{display:flex;gap:${S.sm}px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:${PACK_R.card}px;}
.mp-gal::-webkit-scrollbar{display:none;}
.mp-gal > *{flex:0 0 100%;scroll-snap-align:center;aspect-ratio:4/3;border-radius:${PACK_R.card}px;background:${T.tileBg} center/cover no-repeat;display:grid;place-items:center;font-size:${PACK_TEXT.h1}px;}
.mp-tags{display:flex;flex-wrap:wrap;align-items:center;gap:${S.sm}px;}
.mp-h{margin:0;font-family:'LT Museum',serif;font-weight:400;font-size:${PACK_TEXT.h1}px;line-height:1.2;color:var(--p3d-ink);overflow-wrap:anywhere;} /* písmo: nadpis */
.mp-price{margin:0;font-size:${PACK_TEXT.h2}px;font-weight:600;color:${LAPIS.edge};}
.mp-meta{margin:0;display:flex;flex-wrap:wrap;align-items:center;gap:${S.sm}px;font-size:${PACK_TEXT.label}px;color:${T.inkWarm};}
.mp-meta span{display:inline-flex;align-items:center;gap:${S.xs}px;}
.mp-desc{margin:0;font-family:${FONT_UI};font-size:${PACK_TEXT.lead}px;line-height:1.5;white-space:pre-line;overflow-wrap:anywhere;}
.mp-who{margin:0;font-size:${PACK_TEXT.body}px;color:${T.inkStrong};}
.mp-who b{font-family:'LT Museum',serif;font-weight:400;font-size:${PACK_TEXT.lead}px;} /* písmo: meno */
.mp-num{font-weight:600;color:${LAPIS.edge};}
.mp-cta{display:flex;align-items:center;justify-content:center;text-decoration:none;}
`;

function Inner({ id }: { id: string }) {
  const t = useT();
  const nav = useNavigate();
  const { tx, lang } = useBazaarTx();
  const price = useListingPrice();
  const [row, setRow] = useState<Row | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const back = () => (window.history.length > 1 ? nav(-1) : nav('/'));

  useEffect(() => { void ensurePackDict(); }, []);
  useEffect(() => {
    let alive = true;
    setRow(undefined); setFailed(false);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    void (supabase as any).rpc('bazaar_public', { p_id: id }).then(({ data, error }: { data: Row | null; error: { code?: string } | null }) => {
      if (!alive) return;
      // Zle opísaný odkaz (nie je to uuid) = ponuka nie je, nie výpadok.
      if (error && error.code !== '22P02') { setRow(null); setFailed(true); return; }
      setRow(data ?? null);
    });
    return () => { alive = false; };
  }, [id, tick]);

  // Zlý / ukončený odkaz (nie chyba siete): 404 so zajacom a vetou Marketu.
  if (row === null && !failed) return <NotFound lead={tx('pack.bazaar.gone.text', 'It was removed, or it is no longer active.')} />;

  const photos = row?.photos ?? [];
  const tag = row ? typeTag(row.offer_type, tx) : null;

  return (
    <div className={`${SP_PAPER} min-h-screen flex flex-col`}>
      <Seo title={row ? `${row.title} · Market` : 'DOGYPT Market'} description={row?.place_label ?? ''} path={`/market/${id}`} noindex
        ogImage={photos[0] ? sizedUrl(photos[0], 1200) : undefined} />
      <style>{SMALL_P3D_CSS + SOS_CSS + B3_CSS + BAZAAR_CSS + CSS}</style>
      <SmallTop onBack={back} backLabel={t('nav.aria.back')} />
      <main className="mp-main">
        <div className="mp-col sos-stack">
          {row === undefined && <div className="pk-skel" style={{ height: 320, borderRadius: PACK_R.card }} aria-hidden />}
          {row === null && failed && (
            <div className="sos-card">
              <h1 className="sos-h2" style={{ textAlign: 'center' }}>{tx('pack.bazaar.error', 'This did not load. Try again in a moment.')}</h1>
              <button type="button" className="pk-b3 pk-b3--lapis" onClick={() => setTick((n) => n + 1)}>{tx('pack.sos.retry', 'Try again')}</button>
            </div>
          )}
          {row && (
            <>
              <div className="mp-gal" aria-label={tx('pack.bazaar.photos', 'Photos')}>
                {photos.length === 0 && <span aria-hidden><MarketGlyph it={row.category} size={88} /></span>}
                {photos.map((p, i) => <span key={p} role="img" aria-label={`${row.title} ${i + 1}`} style={{ backgroundImage: `url(${sizedUrl(p, 900)})` }} />)}
              </div>
              <div className="mp-tags">
                <span className="bz-lbl"><MarketGlyph it={row.type} size={16} /> {nameOf(row.type.name, lang)}</span>
                <span className="bz-lbl">· {nameOf(row.category.name, lang)}</span>
                {tag && <span className="bz-lbl">· {tag.text}</span>}
                {row.status === 'reserved' && <span className="bz-lbl">· {tx('pack.bazaar.status.reserved', 'Reserved')}</span>}
              </div>
              <h1 className="mp-h">{row.title}</h1>
              <p className="mp-price">{price(row)}</p>
              {row.place_label && <p className="mp-meta"><span><SysIcon name="poloha" size={16} />{row.place_label}</span></p>}
              {row.description && <p className="mp-desc">{row.description}</p>}
              {row.condition && <p className="mp-meta">{tx('pack.bazaar.condition', 'Condition')}: {tx(`pack.bazaar.cond.${row.condition}`, row.condition)}</p>}
              <p className="mp-who"><b>{row.trader && row.trader_name ? row.trader_name : row.seller_name}</b>{!row.trader && row.seller_n != null && <> <span className="mp-num">#{row.seller_n}</span></>} · {row.trader ? tx('pack.bazaar.trader.tag', 'Business') : tx('pack.bazaar.trader.tagPrivate', 'Private person')}</p>
              <p className="sos-p" style={{ textAlign: 'center' }}>{tx('pack.bazaar.pub.lead', 'Message the seller in the DOGYPT app. Joining is free.')}</p>
              <a className="pk-b3 pk-b3--lapis mp-cta" href={`/pack/bazaar/${row.id}`}>{tx('pack.bazaar.pub.open', 'Open in DOGYPT')}</a>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

