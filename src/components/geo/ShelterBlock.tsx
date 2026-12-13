// ============================================================================
// PROFIL ÚTULKU V KARTE MIESTA + NÁVRH OPRAVY (13. 12. 2026, `20261213b_utulky.sql`)
// Matej: „aplikujme to všetko aj my… aby sme mali to isté a lepšie" (vzor labkanato.org).
//
// Bod `svc_utulok` z dlaždíc sa k riadku `shelters` páruje GEOMETRICKY (do 300 m) — dlaždice id nenesú.
// Útulkov je ~100, preto sa načítajú RAZ za život stránky celé (jeden select, žiadny dopyt na ťuk).
// 💶 Peniaze cez DOGYPT nejdú: účet sa ukáže LEN so zdrojom, kde ho útulok sám zverejnil.
// ============================================================================
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { PACK_BOX } from '@/components/pack/packTheme';
import { useToast } from '@/hooks/use-toast';

const sb = supabase as any; // tabuľka `shelters` ešte nie je v generovaných typoch

type Tx = (key: string, vars?: Record<string, string | number>) => string;

export interface Shelter {
  sid: string; name: string; kind: 'utulok' | 'karantena' | 'oz' | 'zachrana';
  lat: number; lon: number; town: string | null;
  svps: string | null; ico: string | null; iban: string | null; iban_source: string | null;
  needs: { t: string; u?: boolean }[]; needs_at: string | null;
  volunteers: boolean; volunteer_hours: string | null; volunteer_note: string | null;
  verified_at: string | null; email: string | null;
}

let all: Promise<Shelter[]> | null = null;
export function loadShelters(): Promise<Shelter[]> {
  all ||= sb.from('shelters').select('sid,name,kind,lat,lon,town,svps,ico,iban,iban_source,needs,needs_at,volunteers,volunteer_hours,volunteer_note,verified_at,email')
    .then(({ data, error }: { data: Shelter[] | null; error: unknown }) => {
      if (error) { all = null; return []; }
      return data ?? [];
    });
  return all!;
}

const dist = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180));
export const shelterAt = (list: Shelter[], p: { lat: number; lon: number }) => {
  let best: Shelter | null = null;
  for (const s of list) if (dist(s, p) < 300 && (!best || dist(s, p) < dist(best, p))) best = s;
  return best;
};

/** Útulky, ktoré práve hľadajú dobrovoľníkov — pre značku na mape. */
export function useShelters(enabled = true): Shelter[] {
  const [list, setList] = useState<Shelter[]>([]);
  useEffect(() => { if (!enabled) return; let on = true; loadShelters().then((l) => on && setList(l)); return () => { on = false; }; }, [enabled]);
  return list;
}

export function ShelterBlock({ point, tx, lang }: { point: { lat: number; lon: number }; tx: Tx; lang: string }) {
  const list = useShelters();
  const { toast } = useToast();
  const s = shelterAt(list, point);
  if (!s) return null;
  const copy = (v: string) => { void navigator.clipboard?.writeText(v); toast({ description: tx('pack.shelter.copied') }); };
  const date = (d: string) => new Date(d).toLocaleDateString(lang, { day: 'numeric', month: 'numeric', year: 'numeric' });

  return (
    <>
      <div className="plc-chips">
        <span className="plc-chip">{tx(`pack.shelter.kind.${s.kind}`)}</span>
        {s.svps && <span className="plc-chip"><i>✔</i>{tx('pack.shelter.svps')} · {s.svps}</span>}
        {s.volunteers && <span className="plc-chip"><i>🙋</i>{tx('pack.shelter.wantsVolunteers')}</span>}
      </div>

      <section>
        <div className="plc-eb">{tx('pack.shelter.needsTitle')}</div>
        {s.needs.length > 0 ? (
          <div className="plc-chips">
            {s.needs.map((n, i) => <span key={i} className="plc-chip">{n.u && <i>❗</i>}{n.t}</span>)}
          </div>
        ) : <p className="plc-empty">{tx('pack.shelter.needsEmpty')}</p>}
        <p className="plc-about">🤝 {tx('pack.shelter.askFirst')}</p>
      </section>

      {s.volunteers && (
        <section>
          <div className="plc-eb">{tx('pack.shelter.volunteerTitle')}</div>
          {s.volunteer_hours && <p className="plc-about" style={{ whiteSpace: 'pre-line' }}>🕒 {s.volunteer_hours}</p>}
          {s.volunteer_note && <p className="plc-about">{s.volunteer_note}</p>}
          <p className="plc-about">{tx('pack.shelter.volunteerCall')}</p>
        </section>
      )}

      {(s.ico || (s.iban && s.iban_source)) && (
        <section>
          <div className="plc-eb">{tx('pack.shelter.moneyTitle')}</div>
          <div className="plc-info" style={{ ...PACK_BOX.subblock }}>
            {s.iban && s.iban_source && (
              <div>
                <span>💶 {s.iban}</span>
                <button type="button" className="plc-link" onClick={() => copy(s.iban!)}>{tx('pack.place.copy')}</button>
              </div>
            )}
            {s.ico && (
              <div>
                <span>{tx('pack.shelter.tax')} · {s.ico}</span>
                <button type="button" className="plc-link" onClick={() => copy(s.ico!)}>{tx('pack.place.copy')}</button>
              </div>
            )}
            {s.iban && s.iban_source && (
              <div><a className="plc-link plc-link--l" href={s.iban_source} target="_blank" rel="noopener noreferrer">{tx('pack.shelter.ibanSource')}</a></div>
            )}
          </div>
          <p className="plc-empty">{tx('pack.shelter.moneyDirect')}</p>
        </section>
      )}

      {s.verified_at && <p className="plc-empty">{tx('pack.shelter.verified', { d: date(s.verified_at) })}</p>}
    </>
  );
}

/** „Navrhni úpravu" — pod každou službou. Pôjde DOGYPTu na kontrolu, mapa sa nemení hneď. */
export function SuggestFix({ point, tx }: { point: { t: string; lat: number; lon: number; name?: string }; tx: Tx }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'fix' | 'closed'>('fix');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  if (!open) return <button type="button" className="plc-link" onClick={() => setOpen(true)}>✏️ {tx('pack.suggest.open')}</button>;
  const send = async () => {
    setBusy(true);
    const { error } = await sb.rpc('suggest_place', { p_mode: mode, p_type: point.t, p_lat: point.lat, p_lon: point.lon, p_name: point.name ?? '', p_note: note });
    setBusy(false);
    toast({ description: tx(error ? 'pack.suggest.fail' : 'pack.suggest.done') });
    if (!error) { setOpen(false); setNote(''); }
  };
  return (
    <section style={{ ...PACK_BOX.subblock }}>
      <div className="plc-eb">{tx('pack.suggest.open')}</div>
      <div className="plc-chips">
        {(['fix', 'closed'] as const).map((m) => (
          <button key={m} type="button" className="plc-chip" aria-pressed={mode === m} onClick={() => setMode(m)}
            style={mode === m ? { outline: '2px solid currentColor' } : undefined}>{tx(`pack.suggest.${m}`)}</button>
        ))}
      </div>
      <textarea className="pf-field" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)}
        placeholder={tx('pack.suggest.placeholder')} style={{ width: '100%' }} />
      <div className="plc-btns plc-btns--row">
        <button type="button" className="plc-link" onClick={() => setOpen(false)}>{tx('pack.suggest.cancel')}</button>
        <button type="button" className="plc-link" disabled={busy || (mode === 'fix' && !note.trim())} onClick={send}>{tx('pack.suggest.send')}</button>
      </div>
    </section>
  );
}
