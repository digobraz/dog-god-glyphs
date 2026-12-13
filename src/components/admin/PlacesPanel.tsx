// /admin → „Útulky & miesta“ (13. 12. 2026): žiadosti „Som zástupca útulku“ a návrhy úprav miest.
// Overenie žiadosti robí Matej MIMO appky: e-mail na doméne útulku alebo telefonát na zverejnené číslo.
// Schválenie = `shelter_claim_decide` (správca + odznak „Overený útulkom“). Oznam o novej žiadosti ide do Telegramu.
import { SysIcon } from '@/components/pack/SysIcon';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

const sb = supabase as any;
const GOLD = '#C99A3F';
const card = { border: '1px solid rgba(201,154,63,0.25)', borderRadius: 12, padding: 12, marginBottom: 8, color: 'rgba(250,244,236,0.85)', fontSize: 14 } as const;
const btn = (bg: string) => ({ background: bg, color: '#fff', border: 'none', borderRadius: 8, padding: '6px 12px', marginRight: 8, cursor: 'pointer' }) as const;

type Claim = { id: string; shelter_id: string; person: string; role: string; email: string; phone: string; note: string; created_at: string };
type Sug = { id: string; mode: string; place_type: string; lat: number; lon: number; name: string; note: string; created_at: string };

export default function PlacesPanel() {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [sugs, setSugs] = useState<Sug[]>([]);
  const [names, setNames] = useState<Record<string, { name: string; phone: string | null; web: string | null }>>({});
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const [c, s, sh] = await Promise.all([
      sb.from('shelter_claims').select('id,shelter_id,person,role,email,phone,note,created_at').eq('status', 'new').order('created_at'),
      sb.from('place_suggestions').select('id,mode,place_type,lat,lon,name,note,created_at').eq('status', 'new').order('created_at'),
      sb.from('shelters').select('sid,name,phone,web'),
    ]);
    if (c.error || s.error) setErr(c.error?.message || s.error?.message || '');
    setClaims(c.data ?? []); setSugs(s.data ?? []);
    setNames(Object.fromEntries((sh.data ?? []).map((x: any) => [x.sid, x])));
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

  return (
    <div>
      {info && <p style={{ color: '#3D7A4E' }}>{info}</p>}
      {err && <p style={{ color: '#B25640' }}>{err}</p>}
      <h3 style={{ color: GOLD }}>Žiadosti útulkov ({claims.length})</h3>
      {claims.length === 0 && <p style={{ opacity: 0.6 }}>Nič nečaká.</p>}
      {claims.map((c) => {
        const s = names[c.shelter_id];
        const dom = c.email.split('@')[1] ?? '';
        const domOk = !!s?.web && s.web.includes(dom);
        return (
          <div key={c.id} style={card}>
            <b>{s?.name ?? c.shelter_id}</b> · {new Date(c.created_at).toLocaleString('sk-SK')}<br />
            {c.person}{c.role ? ` (${c.role})` : ''} · {c.email} {domOk ? <><SysIcon name="fajka-zelena" size={16} /> doména sedí s webom</> : <><SysIcon name="pozor" size={16} /> doména nesedí s webom — zavolaj</>} · {c.phone}<br />
            Zverejnené: {s?.phone ?? 'bez telefónu'} · {s?.web ?? 'bez webu'}
            {c.note && <><br />„{c.note}“</>}
            <div style={{ marginTop: 8 }}>
              <button style={btn('#3D7A4E')} onClick={() => approve(c.id, true)}>Overené, schváliť</button>
              <button style={btn('#B25640')} onClick={() => approve(c.id, false)}>Zamietnuť</button>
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
    </div>
  );
}
