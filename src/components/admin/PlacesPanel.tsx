// /admin → „Útulky & miesta“ (13. 12. 2026): žiadosti „Som zástupca útulku“, účty na dary a návrhy úprav miest.
// Schválenie žiadosti = edge `shelter-approve`. 🔴 Prístup dostane LEN schránka zo žiadosti (22. 12. 2026), nie ten, kto ju poslal —
// otázka pre Mateja je teda jediná: „patrí tento e-mail útulku?“. Účet na dary potvrdzuje zvlášť (`shelter_money_decide`).
import { SysIcon } from '@/components/pack/SysIcon';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

const sb = supabase as any;
const GOLD = '#C99A3F';
const card = { border: '1px solid rgba(201,154,63,0.25)', borderRadius: 12, padding: 12, marginBottom: 8, color: 'rgba(250,244,236,0.85)', fontSize: 14 } as const;
const btn = (bg: string) => ({ background: bg, color: '#fff', border: 'none', borderRadius: 8, padding: '6px 12px', marginRight: 8, cursor: 'pointer' }) as const;

type Claim = { id: string; shelter_id: string; person: string; role: string; email: string; phone: string; note: string; created_at: string };
type Sug = { id: string; mode: string; place_type: string; lat: number; lon: number; name: string; note: string; created_at: string };
type Money = { shelter_id: string; iban: string | null; iban_source: string | null; ico: string | null; created_at: string };
type Sh = { sid: string; name: string; phone: string | null; web: string | null; email: string | null; iban: string | null; ico: string | null; claimed_at: string | null };

const hostOf = (w?: string | null) => { try { return new URL(/^https?:\/\//i.test(w ?? '') ? w! : `https://${w}`).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
/** Spoločné služby: rovnaká doména tam o vlastníkovi nehovorí nič. */
const SHARED = /(^|\.)(facebook|instagram|google|gmail|webnode|wordpress|blogspot|weebly|wix|wixsite|zoznam|azet|centrum|post|pobox|outlook|hotmail|yahoo|seznam|email|icloud)\.[a-z.]+$/;
/** Doména e-mailu = doména webu útulku (presne alebo poddoména). Do 22. 12. stačil kúsok textu: `ok.com` sedelo na `facebook.com`. */
function mailCheck(email: string, s?: Sh): { ok: boolean; text: string } {
  if (s?.email && s.email.toLowerCase() === email.toLowerCase()) return { ok: true, text: 'presne tento e-mail má útulok zverejnený' };
  const dom = (email.split('@')[1] ?? '').toLowerCase(), host = hostOf(s?.web);
  if (dom && host && !SHARED.test(dom) && !SHARED.test(host) && (dom === host || dom.endsWith(`.${host}`) || host.endsWith(`.${dom}`))) return { ok: true, text: 'doména sedí s webom útulku' };
  return { ok: false, text: 'z e-mailu sa to nedá overiť, zavolaj na zverejnené číslo' };
}
const link = (u?: string | null) => (u && /^https?:\/\//i.test(u) ? <a style={{ color: GOLD }} href={u} target="_blank" rel="noreferrer">{u}</a> : <>{u || '—'}</>);

export default function PlacesPanel() {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [sugs, setSugs] = useState<Sug[]>([]);
  const [money, setMoney] = useState<Money[]>([]);
  const [names, setNames] = useState<Record<string, Sh>>({});
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const [c, s, m, sh] = await Promise.all([
      sb.from('shelter_claims').select('id,shelter_id,person,role,email,phone,note,created_at').eq('status', 'new').order('created_at'),
      sb.from('place_suggestions').select('id,mode,place_type,lat,lon,name,note,created_at').eq('status', 'new').order('created_at'),
      sb.from('shelter_money').select('shelter_id,iban,iban_source,ico,created_at').order('created_at'),
      sb.from('shelters').select('sid,name,phone,web,email,iban,ico,claimed_at'),
    ]);
    setErr(c.error?.message || s.error?.message || m.error?.message || '');
    setClaims(c.data ?? []); setSugs(s.data ?? []); setMoney(m.data ?? []);
    setNames(Object.fromEntries((sh.data ?? []).map((x: Sh) => [x.sid, x])));
  }, []);
  useEffect(() => { void load(); }, [load]);

  const decide = async (fn: string, args: Record<string, unknown>) => {
    const { error } = await sb.rpc(fn, args);
    if (error) setErr(error.message); else void load();
  };

  // Schválenie ide cez edge `shelter-approve`: žiadateľ bez účtu ho dostane (login appky účty nezakladá).
  const [info, setInfo] = useState('');
  const approve = async (id: string, ok: boolean) => {
    const { data, error } = await sb.functions.invoke('shelter-approve', { body: { claim_id: id, ok } });
    if (error || !data?.ok) { setErr(data?.error || error?.message || 'chyba'); return; }
    setInfo(ok ? `Schválené. ${data.created_account ? 'Účet založený' : 'Účet už existoval'} — prihlásenie: dogypt.com/login, e-mail ${data.email}, kód príde na e-mail.` : 'Zamietnuté.');
    void load();
  };
  const managed = Object.values(names).filter((s) => s.claimed_at);

  return (
    <div>
      {info && <p style={{ color: '#3D7A4E' }}>{info}</p>}
      {err && <p style={{ color: '#B25640' }}>{err}</p>}
      <h3 style={{ color: GOLD }}>Žiadosti útulkov ({claims.length})</h3>
      {claims.length === 0 && <p style={{ opacity: 0.6 }}>Nič nečaká.</p>}
      {claims.map((c) => {
        const s = names[c.shelter_id], chk = mailCheck(c.email, s);
        return (
          <div key={c.id} style={card}>
            <b>{s?.name ?? c.shelter_id}</b> · {new Date(c.created_at).toLocaleString('sk-SK')}<br />
            {c.person}{c.role ? ` (${c.role})` : ''} · {c.phone || 'bez telefónu'}<br />
            Prístup dostane schránka <b>{c.email}</b> · <SysIcon name={chk.ok ? 'fajka-zelena' : 'pozor'} size={16} style={{ display: 'inline-block', verticalAlign: '-3px' }} /> {chk.text}<br />
            Zverejnené: {s?.phone ?? 'bez telefónu'} · {s?.email ?? 'bez e-mailu'} · {link(s?.web)}
            {c.note && <><br />„{c.note}“</>}
            <div style={{ marginTop: 8 }}>
              <button style={btn('#3D7A4E')} onClick={() => approve(c.id, true)}>E-mail patrí útulku, schváliť</button>
              <button style={btn('#B25640')} onClick={() => approve(c.id, false)}>Zamietnuť</button>
            </div>
          </div>
        );
      })}

      <h3 style={{ color: GOLD, marginTop: 24 }}>Účty na dary ({money.length})</h3>
      {money.length === 0 && <p style={{ opacity: 0.6 }}>Nič nečaká.</p>}
      {money.map((m) => {
        const s = names[m.shelter_id];
        return (
          <div key={m.shelter_id} style={card}>
            <b>{s?.name ?? m.shelter_id}</b> · {new Date(m.created_at).toLocaleString('sk-SK')}<br />
            Nový účet: <b>{m.iban ?? 'žiadny'}</b> · dnes na profile: {s?.iban ?? 'žiadny'}<br />
            Kde ho útulok zverejnil: {link(m.iban_source)}<br />
            IČO: {m.ico ?? 'žiadne'} · dnes: {s?.ico ?? 'žiadne'}
            <div style={{ marginTop: 8 }}>
              <button style={btn('#3D7A4E')} onClick={() => decide('shelter_money_decide', { p_sid: m.shelter_id, p_ok: true })}>Účet je na tej stránke, zverejniť</button>
              <button style={btn('#B25640')} onClick={() => decide('shelter_money_decide', { p_sid: m.shelter_id, p_ok: false })}>Zamietnuť</button>
            </div>
          </div>
        );
      })}

      <h3 style={{ color: GOLD, marginTop: 24 }}>Návrhy úprav miest ({sugs.length})</h3>
      {sugs.length === 0 && <p style={{ opacity: 0.6 }}>Nič nečaká.</p>}
      {sugs.map((x) => (
        <div key={x.id} style={card}>
          <b>{x.name || x.place_type}</b> · {x.mode === 'closed' ? <><SysIcon name="krizik" size={16} /> už neexistuje</> : <><SysIcon name="ceruzka" size={16} /> údaje nesedia</>} · {x.place_type}<br />
          {x.note || '—'}<br />
          <a style={{ color: GOLD }} href={`/pack/map?place=${x.place_type},${x.lat},${x.lon}`} target="_blank" rel="noreferrer">otvoriť na mape</a>
          <div style={{ marginTop: 8 }}>
            <button style={btn('#3D7A4E')} onClick={() => decide('place_suggestion_decide', { p_id: x.id, p_done: true })}>Vybavené</button>
            <button style={btn('#B25640')} onClick={() => decide('place_suggestion_decide', { p_id: x.id, p_done: false })}>Zamietnuť</button>
          </div>
        </div>
      ))}

      {managed.length > 0 && <h3 style={{ color: GOLD, marginTop: 24 }}>Útulky so správcom ({managed.length})</h3>}
      {managed.map((s) => (
        <div key={s.sid} style={card}>
          <b>{s.name}</b> · od {new Date(s.claimed_at!).toLocaleDateString('sk-SK')}
          <button style={{ ...btn('#B25640'), marginLeft: 12 }} onClick={() => { if (window.confirm(`Odobrať všetkých správcov: ${s.name}?`)) void decide('shelter_admins_reset', { p_sid: s.sid }); }}>Odobrať správcov</button>
        </div>
      ))}
    </div>
  );
}
