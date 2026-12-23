// /admin → „Market“ (23. 12. 2026): ponuky, o ktorých AINUBIS nerozhodol (doplnky, obojky, čo bolí), nahlásené a skryté; pod nimi posledné.
// „Pustiť“ ponuku zverejní a vybaví aj nahlásenia, „Nepustiť“ ju zamietne s dôvodom, ktorý vidí predajca. Zapisuje len `bazaar_admin_*`.
import { useCallback, useEffect, useState } from 'react';
import { sizedUrl } from '@/services/cloudinaryService';
import { adminDecide, adminList, type AdminListing, type ReviewCode } from '@/lib/bazaar/api';

const GOLD = '#C99A3F';
const card = { border: '1px solid rgba(201,154,63,0.25)', borderRadius: 12, padding: 12, marginBottom: 8, color: 'rgba(250,244,236,0.85)', fontSize: 14 } as const;
const btn = (bg: string) => ({ background: bg, color: '#fff', border: 'none', borderRadius: 8, padding: '6px 12px', marginRight: 8, marginTop: 8, cursor: 'pointer' }) as const;
const WHY: Array<[ReviewCode, string]> = [
  ['animal', 'zviera'], ['medicine', 'liek'], ['offensive', 'nevhodné'], ['scam', 'podvod'], ['unrelated', 'netýka sa psov'], ['spam', 'nie je to ponuka'], ['other', 'iný dôvod'],
];
const euro = (l: AdminListing) => (l.price_mode === 'free' ? 'zadarmo' : l.price_cents == null ? 'dohodou' : `${(l.price_cents / 100).toLocaleString('sk-SK')} ${l.currency}`);
const stav = (l: AdminListing) => (l.hidden_reason ? `skrytá: ${l.hidden_reason === 'reports' ? '3 nahlásenia' : 'zakázané slovo'}`
  : l.review === 'rejected' ? `zamietnutá: ${WHY.find(([c]) => c === l.review_code)?.[1] ?? l.review_code ?? ''}`
    : l.review === 'pending' ? (l.needs_human ? 'čaká na teba' : 'číta ju AINUBIS') : 'vonku');

export default function MarketPanel() {
  const [items, setItems] = useState<AdminListing[] | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => adminList().then((r) => { setItems(r); setErr(''); }).catch((e: { message?: string }) => setErr(e?.message ?? 'chyba')), []);
  useEffect(() => { void load(); }, [load]);
  const decide = async (id: string, ok: boolean, code?: ReviewCode) => {
    try { await adminDecide(id, ok, code); await load(); } catch (e) { setErr((e as { message?: string })?.message ?? 'chyba'); }
  };
  const waits = (l: AdminListing) => !!l.needs_human || l.reports > 0 || !!l.hidden_reason;
  const row = (l: AdminListing) => (
    <div key={l.id} style={card}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        {l.photos.slice(0, 3).map((p) => <a key={p} href={p} target="_blank" rel="noreferrer"><img src={sizedUrl(p, 160)} alt="" style={{ width: 80, height: 80, objectFit: 'cover', borderRadius: 8 }} /></a>)}
        <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          <b>{l.title}</b> · {euro(l)} · {l.offer_type}/{l.category_id} · {l.place_label}<br />
          {l.trader ? `podnik ${l.trader_name}, ` : ''}{l.seller.name}{l.seller.n != null ? ` #${l.seller.n}` : ''} · {new Date(l.created_at).toLocaleString('sk-SK')}<br />
          <span style={{ color: GOLD }}>{stav(l)}{l.reports > 0 ? ` · nahlásená ${l.reports}×` : ''}</span>{l.review_note && l.review_note !== 'admin' ? <span style={{ opacity: 0.6 }}> · AINUBIS: {l.review_note}</span> : null}
          {l.description && <><br />{l.description}</>}
        </div>
      </div>
      {(waits(l) || l.review !== 'approved') && <button style={btn('#3D7A4E')} onClick={() => void decide(l.id, true)}>Pustiť</button>}
      {l.review !== 'rejected' && WHY.map(([c, t]) => <button key={c} style={btn('#B25640')} onClick={() => void decide(l.id, false, c)}>Nepustiť: {t}</button>)}
    </div>
  );
  const first = items?.filter(waits) ?? [], rest = items?.filter((l) => !waits(l)) ?? [];
  return (
    <div>
      {err && <p style={{ color: '#B25640' }}>{err}</p>}
      <h3 style={{ color: GOLD }}>Čaká na teba ({first.length})</h3>
      {items && first.length === 0 && <p style={{ opacity: 0.6 }}>Nič nečaká.</p>}
      {first.map(row)}
      <h3 style={{ color: GOLD }}>Posledné ponuky ({rest.length})</h3>
      {rest.map(row)}
    </div>
  );
}
