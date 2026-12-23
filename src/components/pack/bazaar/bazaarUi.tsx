// MARKET — spoločné kúsky (12. 12. 2026, 23. 12. prerobené pre ostrú): texty, cena, karta ponuky, chip, chyby servera, štýl `bz-*`.
// Zadanie `plany/bazaar-2026-12-12.md`. Šat = `packTheme.ts` (PACK_BOX, PACK_R, PACK_SPACE, PACK_TEXT). Celé je to za `BAZAAR_ON`.
// ⚠️ JS template literal — spätný apostrof v CSS komentári ho ukončí (`npm run check:css`).
import type { ReactNode } from 'react';
import { useLang, useT } from '@/i18n/LanguageContext';
import { intlLocale } from '@/i18n/bcp47';
import { sizedUrl } from '@/services/cloudinaryService';
import { FONT_TITLE, FONT_UI, PACK_R, PACK_SPACE as S, PACK_TEXT, PACK_THEME as T } from '@/components/pack/packTheme';
import { LAPIS, PICK_INK, pickTintCSS } from '@/components/pack/navGoldSkin';
import { FONT_EMOJI } from '@/components/pack/mapnotes/markEmoji';
import { SysIcon } from '@/components/pack/SysIcon';
import { guardMessage } from '@/components/pack/contentGuardError';
import { money, type BazaarCategory, type BazaarListing as Listing, type ReviewCode, type Who } from '@/lib/bazaar/bazaarData';

/** `tx(kľúč, fallback, vars?)` — chýbajúci preklad nikdy nevyhodí holý kľúč (CLAUDE.md, názvoslovie). */
export function useBazaarTx() {
  const t = useT();
  const { lang } = useLang();
  const tx = (key: string, fallback: string, vars?: Record<string, string | number>) => {
    const v = t(key, vars);
    return v === key ? fallback.replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k] ?? '')) : v;
  };
  return { tx, lang, loc: intlLocale(lang) };
}
export type BazaarTx = ReturnType<typeof useBazaarTx>['tx'];

export function useListingPrice() {
  const { tx, loc } = useBazaarTx();
  return (l: Pick<Listing, 'price_cents' | 'price_mode' | 'currency'>): string => {
    const m = money(l.price_cents, l.currency, loc);
    switch (l.price_mode) {
      case 'free': return tx('pack.bazaar.price.free', 'Free');
      case 'from': return m ? tx('pack.bazaar.price.from', 'from {p}', { p: m }) : tx('pack.bazaar.price.ask', 'Ask');
      case 'max': return m ? tx('pack.bazaar.price.max', 'up to {p}', { p: m }) : tx('pack.bazaar.price.ask', 'Ask');
      case 'negotiable': return m ? tx('pack.bazaar.price.negotiable', '{p} · negotiable', { p: m }) : tx('pack.bazaar.price.ask', 'Ask');
      default: return m ?? tx('pack.bazaar.price.ask', 'Ask');
    }
  };
}

export const BAZAAR_CSS = `
.bz{display:flex;flex-direction:column;gap:${S.md}px;font-family:${FONT_UI};color:${T.inkStrong};min-width:0;}
.bz *{box-sizing:border-box;}
.bz-search{display:flex;align-items:center;gap:${S.sm}px;min-height:44px;padding:0 ${S.md}px;border-radius:${PACK_R.pill}px;}
.bz-search input{all:unset;flex:1;min-width:0;font-family:${FONT_UI};font-size:${PACK_TEXT.lead}px;color:${T.inkStrong};}
.bz-search input::placeholder{color:rgba(122,90,42,0.55);}
.bz-row{display:flex;gap:${S.sm}px;overflow-x:auto;scrollbar-width:none;padding:${S.xs}px 0;}
.bz-row::-webkit-scrollbar{display:none;}
.bz-wrap{display:flex;flex-wrap:wrap;gap:${S.sm}px;}
.bz-chip{all:unset;box-sizing:border-box;flex:none;cursor:pointer;display:inline-flex;align-items:center;gap:${S.xs}px;min-height:36px;padding:${S.xs}px ${S.md}px;border-radius:${PACK_R.pill}px;border:1px solid ${T.hairline};background:${T.tileBg};
  font-family:${FONT_UI};font-size:${PACK_TEXT.label}px;font-weight:600;color:${T.inkStrong};white-space:nowrap;}
.bz-chip.on{${pickTintCSS(LAPIS.edge, PICK_INK.lapis)}}
.bz-chip:disabled{opacity:.5;cursor:default;}
.bz-em{font-family:${FONT_EMOJI};font-size:${PACK_TEXT.lead}px;line-height:1;}
.bz-lbl{margin:0;font-size:${PACK_TEXT.micro}px;font-weight:500;letter-spacing:.22em;text-transform:uppercase;color:${T.inkWarm};}
.bz-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${S.md}px;}
.bz-card{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;min-width:0;overflow:hidden;border-radius:${PACK_R.tile}px;border:1px solid ${T.cardEdge};background:${T.cardGrad};}
.bz-card:focus-visible{outline:2px solid ${LAPIS.edge};outline-offset:2px;}
.bz-ph{position:relative;width:100%;aspect-ratio:4/3;background:${T.tileBg} center/cover no-repeat;display:grid;place-items:center;}
.bz-ph--want{display:flex;align-items:center;justify-content:center;}
.bz-ph .bz-em{font-size:${PACK_TEXT.h1}px;}
.bz-tag{position:absolute;left:${S.sm}px;top:${S.sm}px;padding:${S.xs}px ${S.sm}px;border-radius:${PACK_R.pill}px;background:${T.card};border:1px solid ${T.cardEdge};font-size:${PACK_TEXT.micro}px;font-weight:600;color:${T.inkStrong};}
.bz-tag--res{top:auto;bottom:${S.sm}px;text-transform:uppercase;letter-spacing:.02em;border-color:${PICK_INK.red};color:${PICK_INK.red};}
.bz-ph--want{flex-direction:column;gap:${S.sm}px;align-content:center;background:${LAPIS.fill};}
.bz-ph--want .bz-em{font-size:${PACK_TEXT.h1}px;}
.bz-wprice{font-size:${PACK_TEXT.h2}px;font-weight:600;color:${LAPIS.edge};}
.bz-tag--green{border-color:${T.growGreen};color:${PICK_INK.green};}
.bz-body{display:flex;flex-direction:column;gap:${S.xs}px;padding:${S.sm}px ${S.md}px ${S.md}px;min-width:0;}
.bz-t{font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.body}px;line-height:1.25;letter-spacing:.02em;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;} /* písmo: nadpis */
.bz-price{font-size:${PACK_TEXT.lead}px;font-weight:600;color:${LAPIS.edge};}
.bz-m{font-size:${PACK_TEXT.label}px;color:${T.inkWarm};overflow-wrap:anywhere;}
.bz-empty{display:flex;flex-direction:column;align-items:center;gap:${S.sm}px;padding:${S.xl}px ${S.md}px;text-align:center;border-radius:${PACK_R.tile}px;border:1.5px dashed ${T.cardEdge};}
.bz-empty p{margin:0;font-size:${PACK_TEXT.body}px;line-height:1.5;color:${T.inkWarm};}
.bz-empty b{font-family:${FONT_TITLE};font-size:${PACK_TEXT.lead}px;letter-spacing:.02em;color:${T.inkStrong};} /* písmo: nadpis */
.bz-note{margin:0;font-size:${PACK_TEXT.label}px;color:${T.inkWarm};}
.bz-note--bad{color:${PICK_INK.red};}
.bz-link{all:unset;box-sizing:border-box;cursor:pointer;min-height:36px;display:inline-flex;align-items:center;font-size:${PACK_TEXT.label}px;font-weight:600;color:${LAPIS.edge};}
.bz-link:hover{text-decoration:underline;}
.bz-skel{border-radius:${PACK_R.tile}px;min-height:176px;}
.bz .pk-b3{width:100%;min-height:52px;padding:0 ${S.md}px;font-size:${PACK_TEXT.lead}px;text-align:center;}
html.papyrus3d .bz-card{border:2.5px solid var(--p3d-ink);background:var(--p3d-card);box-shadow:var(--p3d-lift);}
html.papyrus3d .bz-t{font-family:'LT Museum',serif;font-weight:400;font-size:${PACK_TEXT.lead}px;letter-spacing:0;color:var(--p3d-ink);} /* písmo: nadpis */
html.papyrus3d .bz-empty b{font-family:'LT Museum',serif;font-weight:400;font-size:${PACK_TEXT.h2}px;letter-spacing:0;} /* písmo: nadpis */
html.papyrus3d .bz-chip{border:2px solid var(--p3d-ink);background:var(--p3d-paper-hi);}
html.papyrus3d .bz-chip.on{background:color-mix(in srgb,var(--p3d-gold) 34%,var(--p3d-paper));}
[data-bazaar-browse]{padding-bottom:calc(var(--pack-nav-half,101px) * 2 + ${S.xxxl}px);}
@media (min-width:1024px){[data-bazaar-browse]{padding-bottom:${S.xl}px;}}
@media (min-width:1024px){.bz-grid--wide{grid-template-columns:repeat(3,minmax(0,1fr));}}
`;

/** Štítok na fotke: gift / wanted majú vlastný, ostatné typy nie (nebol by to nič nové). */
export function typeTag(offerType: string, tx: BazaarTx): { text: string; green: boolean } | null {
  if (offerType === 'gift') return { text: tx('pack.bazaar.tag.gift', 'Gift'), green: true };
  if (offerType === 'wanted') return { text: tx('pack.bazaar.tag.wanted', 'Wanted'), green: false };
  return null;
}

export function Chip({ on, onClick, children, disabled }: { on?: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return <button type="button" className={`bz-chip${on ? ' on' : ''}`} aria-pressed={!!on} disabled={disabled} onClick={onClick}>{children}</button>;
}

/** Ikonka typu ponuky / kategórie (13. 12. 2026): brandová kresba z `public/icons/sys/` podľa stĺpca `icon`;
 *  kým ju katalóg nemá, emoji ako záloha. Bez fotky nesie kartu, detail aj verejnú stránku (placeholder). */
export function MarketGlyph({ it, size }: { it?: { icon?: string | null; emoji?: string | null } | null; size: number }) {
  if (it?.icon) return <SysIcon name={it.icon} size={size} style={{ display: 'inline-block', verticalAlign: 'middle' }} />;
  return <span className="bz-em" aria-hidden>{it?.emoji ?? ''}</span>;
}

/** Kto ponúka, jedným riadkom: podnik menom, človek svojím psom a číslom. */
export function whoLine(l: Pick<Listing, 'trader' | 'trader_name' | 'seller'>, fallback: string): string {
  if (l.trader && l.trader_name) return l.trader_name;
  const w: Who = l.seller;
  return `${w.dog || w.name || fallback}${w.n != null ? ` #${w.n}` : ''}`;
}

/** Vzdialenosť po celých km: poloha predajcu je zaokrúhlená, desatina by predstierala presnosť, ktorú nemáme. */
export const kmOf = (l: Pick<Listing, 'distance_km'>): number | null => (l.distance_km == null ? null : Math.max(1, Math.round(l.distance_km)));

/** Karta ponuky, rovnaká v zozname, na polici JA aj v Uložených (lock §4.1: objekt má jednu kartu).
 *  „Hľadám“ bez fotky má vlastný vzhľad (kresba kategórie + max. cena), aby bolo jasné, že ide o dopyt. */
export function ListingCard({ l, cat, onOpen }: { l: Listing; cat?: BazaarCategory; onOpen: () => void }) {
  const { tx } = useBazaarTx();
  const price = useListingPrice();
  const tag = typeTag(l.offer_type, tx);
  const who = [l.place_label, whoLine(l, tx('pack.feed.member', 'Member'))].filter(Boolean).join(' · ');
  const ph = l.photos[0];
  const want = l.offer_type === 'wanted' && !ph;
  const km = kmOf(l);
  return (
    <button type="button" className="bz-card" onClick={onOpen}>
      <span className={`bz-ph${want ? ' bz-ph--want' : ''}`} style={ph ? { backgroundImage: `url(${sizedUrl(ph, 480)})` } : undefined}>
        {!ph && <MarketGlyph it={cat} size={56} />}
        {want && <span className="bz-wprice">{price(l)}</span>}
        {tag && <span className={`bz-tag${tag.green ? ' bz-tag--green' : ''}`}>{tag.text}</span>}
        {l.status === 'reserved' && <span className="bz-tag bz-tag--res">{tx('pack.bazaar.status.reserved', 'Reserved')}</span>}
      </span>
      <span className="bz-body">
        <span className="bz-t">{l.title}</span>
        {!want && <span className="bz-price">{price(l)}</span>}
        <span className="bz-m">{[who, km != null ? tx('pack.bazaar.km', '{n} km away', { n: km }) : null].filter(Boolean).join(' · ')}</span>
      </span>
    </button>
  );
}

/** Prečo ponuka neprešla kontrolou (kód dáva AINUBIS alebo admin). */
export function whyText(code: ReviewCode | null | undefined, tx: BazaarTx): string {
  switch (code) {
    case 'animal': return tx('pack.bazaar.why.animal', 'Animals are not sold or given away in Market.');
    case 'medicine': return tx('pack.bazaar.why.medicine', 'Medicines do not belong in Market, nor do flea and tick products.');
    case 'offensive': return tx('pack.bazaar.why.offensive', 'This content does not belong in the pack.');
    case 'scam': return tx('pack.bazaar.why.scam', 'It looks like a scam.');
    case 'unrelated': return tx('pack.bazaar.why.unrelated', 'It has nothing to do with dogs or life with them.');
    case 'spam': return tx('pack.bazaar.why.spam', 'We did not find a real offer in it.');
    default: return tx('pack.bazaar.why.other', 'It does not follow the rules of Market.');
  }
}

/** Stav, ktorý vidí len autor: číta ju AINUBIS · pozrie sa človek · neprešla (s dôvodom) · skrytá. `null` = je vonku. */
export function reviewNote(l: Pick<Listing, 'review' | 'review_code' | 'needs_human' | 'hidden'>, tx: BazaarTx): { text: string; bad: boolean; why?: string } | null {
  if (l.hidden) return { text: tx('pack.bazaar.review.hidden', 'The offer is hidden for now. Someone at DOGYPT will look at it.'), bad: true };
  if (l.review === 'rejected') return { text: tx('pack.bazaar.review.rejected', 'The offer did not pass the check.'), bad: true, why: whyText(l.review_code, tx) };
  if (l.review === 'pending') return l.needs_human
    ? { text: tx('pack.bazaar.review.human', 'Someone at DOGYPT will look at this offer first. We will let you know.'), bad: false }
    : { text: tx('pack.bazaar.review.pending', 'AINUBIS is reading your offer. The pack will see it in a moment.'), bad: false };
  return null;
}

/** Chyba servera pri zápise ponuky → veta, ktorá hovorí, čo s tým. */
export function saveError(e: unknown, tx: BazaarTx): string {
  const m = String((e as { message?: string } | null)?.message ?? '');
  if (/^gate$/.test(m)) return tx('pack.bazaar.gate.denied', 'Finish your DOG ID first, then you can offer something.');
  if (/bad_text/.test(m)) return tx('pack.bazaar.err.text', 'A link, an e-mail or a bank account does not belong in an offer. Agree on the rest in messages.');
  if (/duplicate/.test(m)) return tx('pack.bazaar.err.duplicate', 'You already have this offer in Market.');
  if (/rate_limited/.test(m)) return tx('pack.bazaar.err.limit', 'That is enough for today. Try again tomorrow.');
  if (/too_many/.test(m)) return tx('pack.bazaar.err.tooMany', 'You have 30 live offers. Close one of them first.');
  if (/photo_required/.test(m)) return tx('pack.bazaar.new.photoNeed', 'Add at least one photo. People want to see the thing.');
  if (/bad_photo/.test(m)) return tx('pack.bazaar.new.photoErr', 'A photo did not upload. Try again.');
  if (/bad_price/.test(m)) return tx('pack.bazaar.new.priceBad', 'Enter a valid amount.');
  if (/bad_place/.test(m)) return tx('pack.bazaar.err.place', 'Pick the town once more.');
  return guardMessage(e, tx) ?? tx('pack.bazaar.error', 'This did not load. Try again in a moment.');
}
