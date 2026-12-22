// ============================================================================
// PROFIL ÚTULKU V KARTE MIESTA + NÁVRH OPRAVY (13. 12. 2026, `20261213b_utulky.sql`)
// Matej: „aplikujme to všetko aj my… aby sme mali to isté a lepšie" (vzor labkanato.org).
//
// Bod `svc_utulok` z dlaždíc nenesie id, k riadku `shelters` sa páruje MENOM a polohou (`shelterAt`). Len poloha nestačí:
// dva útulky vedľa seba by sa zamenili aj s číslom účtu (22. 12. 2026). Dlaždice preto kreslia útulky z tej istej tabuľky.
// Útulkov je ~100, preto sa načítajú RAZ za život stránky celé (jeden select, žiadny dopyt na ťuk).
// 💶 Peniaze cez DOGYPT nejdú: účet sa ukáže LEN so zdrojom, kde ho útulok sám zverejnil, a až keď ho DOGYPT potvrdí
//    (návrh správcu čaká v `shelter_money`, migrácia 20270119).
// ============================================================================
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '@/integrations/supabase/client';
import { PACK_BOX, PACK_SPACE as S, PACK_TEXT, PF_FIELD_CSS } from '@/components/pack/packTheme';
import { LAPIS } from '@/components/pack/navGoldSkin';
import { SysIcon } from '@/components/pack/SysIcon';
import { useToast } from '@/hooks/use-toast';

// Formuláre útulku (žiadosť, úprava, návrh): bez `PF_FIELD_CSS` boli polia tmavé s tmavým textom a bez okraja (22. 12. 2026).
const FORM_CSS = `${PF_FIELD_CSS}
.shf{display:flex;flex-direction:column;gap:${S.md}px;padding:${S.lg}px;}
.shf .pf-field{width:100%;min-height:44px;padding:${S.sm}px ${S.md}px;font-size:${PACK_TEXT.lead}px;box-sizing:border-box;}
.shf .plc-eb{margin:${S.sm}px 0 0;}
.shf-row{display:flex;align-items:center;gap:${S.sm}px;}
.shf-row .pf-field{flex:1;min-width:0;}
.shf-check{display:flex;align-items:center;gap:${S.sm}px;min-height:44px;}
.shf-check input{width:20px;height:20px;accent-color:${LAPIS.edge};color-scheme:light;flex:none;}
.shf-end{display:flex;gap:${S.sm}px;margin-top:${S.sm}px;}
.shf-end>*{flex:1;}
`;

// Ikonka v riadku textu: SysIcon má predvolene display:block (15. 12. 2026 sedela NAD textom).
const INL = { display: 'inline-block', verticalAlign: '-3px', marginRight: 4 } as const;

const sb = supabase as any; // tabuľka `shelters` ešte nie je v generovaných typoch

type Tx = (key: string, vars?: Record<string, string | number>) => string;

export interface Shelter {
  sid: string; name: string; kind: 'utulok' | 'karantena' | 'oz' | 'zachrana';
  lat: number; lon: number; town: string | null;
  svps: string | null; ico: string | null; iban: string | null; iban_source: string | null;
  needs: { t: string; u?: boolean }[]; needs_at: string | null;
  volunteers: boolean; volunteer_hours: string | null; volunteer_note: string | null;
  verified_at: string | null; email: string | null; claimed_at: string | null;
  phone: string | null; web: string | null;
  /** Presnú adresu nemáme, bod stojí v strede obce. */
  approx: boolean;
}

let all: Promise<Shelter[]> | null = null;
export function loadShelters(): Promise<Shelter[]> {
  all ||= sb.from('shelters').select('sid,name,kind,lat,lon,town,svps,ico,iban,iban_source,needs,needs_at,volunteers,volunteer_hours,volunteer_note,verified_at,email,claimed_at,phone,web,approx')
    .then(({ data, error }: { data: Shelter[] | null; error: unknown }) => {
      if (error) { all = null; return []; }
      return data ?? [];
    });
  return all!;
}

const dist = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180));
const plain = (v?: string | null) => (v ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Profil k bodu na mape: to isté meno do 500 m. Bod bez mena smie dostať len jediný útulok do 60 m. Radšej žiadny profil než cudzí. */
export const shelterAt = (list: Shelter[], p: { lat: number; lon: number; name?: string }): Shelter | null => {
  const name = plain(p.name);
  const near = list.filter((s) => dist(s, p) < (name ? 500 : 60) && (!name || plain(s.name) === name)).sort((a, b) => dist(a, p) - dist(b, p));
  return name || near.length === 1 ? near[0] ?? null : null;
};
/** Odkaz do `href` len http(s) — DB to stráži tiež, toto je druhá poistka proti `javascript:`. */
const safeUrl = (u?: string | null) => (u && /^https?:\/\//i.test(u) ? u : undefined);
const ibanText = (v: string) => v.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');

/** Útulky, ktoré práve hľadajú dobrovoľníkov — pre značku na mape. */
export function useShelters(enabled = true): Shelter[] {
  const [list, setList] = useState<Shelter[]>([]);
  useEffect(() => { if (!enabled) return; let on = true; loadShelters().then((l) => on && setList(l)); return () => { on = false; }; }, [enabled]);
  return list;
}

/** Útulky, ktoré smiem spravovať (správca útulku alebo DOGYPT). Raz za život stránky. */
let mine: Promise<Set<string>> | null = null;
const loadMine = () => (mine ||= sb.rpc('my_shelters').then(({ data }: { data: string[] | null }) => new Set(data ?? [])));

export function ShelterBlock({ point, tx, lang }: { point: { lat: number; lon: number; name?: string }; tx: Tx; lang: string }) {
  const list = useShelters();
  const { toast } = useToast();
  const [canEdit, setCanEdit] = useState(false);
  const [panel, setPanel] = useState<'' | 'edit' | 'claim'>('');
  const s0 = shelterAt(list, point);
  const [s, setS] = useState<Shelter | null>(null);
  useEffect(() => { setS(s0); setPanel(''); }, [s0?.sid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s0) loadMine().then((m) => setCanEdit(m.has(s0.sid))).catch(() => {}); }, [s0?.sid]); // eslint-disable-line react-hooks/exhaustive-deps
  // 🔔 sledovanie (20261213e): push pri urgentnej výzve útulku
  const [follow, setFollow] = useState<{ n: number; mine: boolean } | null>(null);
  useEffect(() => {
    if (!s0) return;
    sb.rpc('shelter_follow_state', { p_sid: s0.sid }).then(({ data }: { data: { followers: number; mine: boolean }[] | null }) => {
      const r = Array.isArray(data) ? data[0] : null;
      setFollow(r ? { n: r.followers, mine: r.mine } : null);
    });
  }, [s0?.sid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return null;
  const toggleFollow = async () => {
    const on = !follow?.mine;
    const { data, error } = await sb.rpc('shelter_follow', { p_sid: s.sid, p_on: on });
    if (error) { toast({ description: tx('pack.shelter.claimLogin') }); return; }
    setFollow({ n: Number(data) || 0, mine: on });
    toast({ description: tx(on ? 'pack.shelter.followOn' : 'pack.shelter.followOff') });
  };
  const copy = (v: string) => { void navigator.clipboard?.writeText(v); toast({ description: tx('pack.shelter.copied') }); };
  const date = (d: string) => new Date(d).toLocaleDateString(lang, { day: 'numeric', month: 'numeric', year: 'numeric' });

  return (
    <>
      <div className="plc-chips">
        <span className="plc-chip">{tx(`pack.shelter.kind.${s.kind}`)}</span>
        {s.claimed_at && <span className="plc-chip"><i><SysIcon name="fajka-zelena" size={16} /></i>{tx('pack.shelter.claimed')}</span>}
        {s.svps && <span className="plc-chip"><i><SysIcon name="certifikat" size={16} /></i>{tx('pack.shelter.svps')} · {s.svps}</span>}
        {s.volunteers && <span className="plc-chip"><i><SysIcon name="pridaj-cloveka" size={16} /></i>{tx('pack.shelter.wantsVolunteers')}</span>}
      </div>
      {s.approx && <p className="plc-about"><SysIcon name="pozor" size={16} style={INL} /> {tx('pack.shelter.approx')}</p>}

      <div className="plc-btns plc-btns--row">
        <button type="button" className="plc-link" aria-pressed={!!follow?.mine} onClick={toggleFollow}>
          {follow?.mine ? <><SysIcon name="zvoncek" size={16} style={INL} /> {tx('pack.shelter.following')}</> : <><SysIcon name="zvoncek" size={16} off style={INL} /> {tx('pack.shelter.follow')}</>}
        </button>
        {!!follow?.n && <span className="plc-empty">{tx('pack.shelter.followers', { n: follow.n })}</span>}
      </div>

      <section>
        <div className="plc-eb">{tx('pack.shelter.needsTitle')}</div>
        {s.needs.length > 0 ? (
          <div className="plc-chips">
            {s.needs.map((n, i) => <span key={i} className="plc-chip">{n.u && <i><SysIcon name="pozor" size={16} /></i>}{n.t}</span>)}
          </div>
        ) : <p className="plc-empty">{tx('pack.shelter.needsEmpty')}</p>}
        <p className="plc-about"><SysIcon name="komentar" size={16} style={INL} /> {tx('pack.shelter.askFirst')}</p>
      </section>

      {s.volunteers && (
        <section>
          <div className="plc-eb">{tx('pack.shelter.volunteerTitle')}</div>
          {s.volunteer_hours && <p className="plc-about" style={{ whiteSpace: 'pre-line' }}><SysIcon name="caka" size={16} style={INL} /> {s.volunteer_hours}</p>}
          {s.volunteer_note && <p className="plc-about">{s.volunteer_note}</p>}
          <p className="plc-about">{tx('pack.shelter.volunteerCall')}</p>
        </section>
      )}

      {(s.ico || (s.iban && safeUrl(s.iban_source))) && (
        <section>
          <div className="plc-eb">{tx('pack.shelter.moneyTitle')}</div>
          <div className="plc-info" style={{ ...PACK_BOX.subblock }}>
            {s.iban && safeUrl(s.iban_source) && (
              <div>
                <span><SysIcon name="peniaze" size={16} /> {ibanText(s.iban)}</span>
                <button type="button" className="plc-link" onClick={() => copy(s.iban!)}>{tx('pack.place.copy')}</button>
              </div>
            )}
            {s.ico && (
              <div>
                <span>{tx('pack.shelter.tax')} · {s.ico}</span>
                <button type="button" className="plc-link" onClick={() => copy(s.ico!)}>{tx('pack.place.copy')}</button>
              </div>
            )}
            {s.iban && safeUrl(s.iban_source) && <PayQr iban={s.iban} name={s.name} tx={tx} />}
            {s.iban && safeUrl(s.iban_source) && (
              <div><a className="plc-link plc-link--l" href={safeUrl(s.iban_source)} target="_blank" rel="noopener noreferrer">{tx('pack.shelter.ibanSource')}</a></div>
            )}
          </div>
          <p className="plc-empty">{tx('pack.shelter.moneyDirect')}</p>
        </section>
      )}

      {s.verified_at && <p className="plc-empty">{tx('pack.shelter.verified', { d: date(s.verified_at) })}</p>}

      {panel === '' && (
        <button type="button" className="plc-link" onClick={() => setPanel(canEdit ? 'edit' : 'claim')}>
          {canEdit ? <><SysIcon name="ceruzka" size={16} /> {tx('pack.shelter.edit')}</> : <><SysIcon name="doma" size={16} /> {tx('pack.shelter.claim')}</>}
        </button>
      )}
      {panel === 'edit' && <ShelterEditor s={s} tx={tx} onDone={(n) => { if (n) setS(n); setPanel(''); }} />}
      {panel === 'claim' && <ShelterClaim s={s} tx={tx} onDone={() => setPanel('')} />}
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
  if (!open) return <button type="button" className="plc-link" onClick={() => setOpen(true)}><SysIcon name="ceruzka" size={16} /> {tx('pack.suggest.open')}</button>;
  const send = async () => {
    setBusy(true);
    const { error } = await sb.rpc('suggest_place', { p_mode: mode, p_type: point.t, p_lat: point.lat, p_lon: point.lon, p_name: point.name ?? '', p_note: note });
    setBusy(false);
    toast({ description: tx(error ? 'pack.suggest.fail' : 'pack.suggest.done') });
    if (!error) { setOpen(false); setNote(''); }
  };
  return (
    <section className="shf" style={{ ...PACK_BOX.subblock }}>
      <style>{FORM_CSS}</style>
      <div className="plc-eb">{tx('pack.suggest.open')}</div>
      <div className="plc-chips">
        {(['fix', 'closed'] as const).map((m) => (
          <button key={m} type="button" className="plc-chip" aria-pressed={mode === m} onClick={() => setMode(m)}
            style={mode === m ? { outline: '2px solid currentColor' } : undefined}>{tx(`pack.suggest.${m}`)}</button>
        ))}
      </div>
      <textarea className="pf-field" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)}
        placeholder={tx('pack.suggest.placeholder')} />
      <div className="shf-end">
        <button type="button" className="plc-btn2" onClick={() => setOpen(false)}>{tx('pack.suggest.cancel')}</button>
        <button type="button" className="plc-cta" disabled={busy || (mode === 'fix' && !note.trim())} onClick={send}>{tx('pack.suggest.send')}</button>
      </div>
    </section>
  );
}

/** „Som zástupca útulku" — žiadosť ide DOGYPTu, overíme e-mail na doméne útulku alebo telefonátom. */
function ShelterClaim({ s, tx, onDone }: { s: Shelter; tx: Tx; onDone: () => void }) {
  const [f, setF] = useState({ person: '', role: '', email: '', phone: '', note: '' });
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const ok = f.person.trim().length >= 2 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim());
  const send = async () => {
    setBusy(true);
    const { error } = await sb.rpc('shelter_claim', { p_sid: s.sid, p_person: f.person, p_role: f.role, p_email: f.email, p_phone: f.phone, p_note: f.note });
    setBusy(false);
    const msg = !error ? 'pack.shelter.claimSent' : /already_pending/.test(error.message) ? 'pack.shelter.claimPending'
      : /daily_limit/.test(error.message) ? 'pack.shelter.claimLimit' : 'pack.suggest.fail';
    toast({ description: tx(msg) });
    if (!error) onDone();
  };
  const field = (k: keyof typeof f, ph: string, type = 'text') => (
    <input className="pf-field" type={type} value={f[k]} placeholder={tx(ph)} maxLength={k === 'note' ? 600 : 120}
      onChange={(e) => setF({ ...f, [k]: e.target.value })} />
  );
  return (
    <section className="shf" style={{ ...PACK_BOX.subblock }}>
      <style>{FORM_CSS}</style>
      <div className="plc-eb">{tx('pack.shelter.claim')}</div>
      <p className="plc-about">{tx('pack.shelter.claimHow')}</p>
      {field('person', 'pack.shelter.f.person')}
      {field('role', 'pack.shelter.f.role')}
      {field('email', 'pack.shelter.f.email', 'email')}
      {field('phone', 'pack.shelter.f.phone', 'tel')}
      {field('note', 'pack.shelter.f.note')}
      <div className="shf-end">
        <button type="button" className="plc-btn2" onClick={onDone}>{tx('pack.suggest.cancel')}</button>
        <button type="button" className="plc-cta" disabled={busy || !ok} onClick={send}>{tx('pack.suggest.send')}</button>
      </div>
    </section>
  );
}

/** Panel správcu: potreby, dobrovoľníctvo, peniaze, kontakt. Ukladá `shelter_update` (len zmenené polia). */
function ShelterEditor({ s, tx, onDone }: { s: Shelter; tx: Tx; onDone: (n: Shelter | null) => void }) {
  const [needs, setNeeds] = useState(s.needs);
  const [nw, setNw] = useState('');
  const [v, setV] = useState({
    volunteers: s.volunteers, volunteer_hours: s.volunteer_hours ?? '', volunteer_note: s.volunteer_note ?? '',
    iban: s.iban ?? '', iban_source: s.iban_source ?? '', ico: s.ico ?? '', phone: s.phone ?? '', web: s.web ?? '', email: s.email ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState('');
  const { toast } = useToast();
  // Navrhnutý účet čaká na DOGYPT: polia ukážu návrh, nie starú hodnotu, a pod nimi veta, prečo ho na profile ešte niet.
  const [wait, setWait] = useState<{ iban: string | null; iban_source: string | null; ico: string | null } | null>(null);
  useEffect(() => {
    sb.from('shelter_money').select('iban,iban_source,ico').eq('shelter_id', s.sid).maybeSingle().then(({ data }: { data: typeof wait }) => {
      if (!data) return;
      setWait(data);
      setV((o) => ({ ...o, iban: data.iban ?? '', iban_source: data.iban_source ?? '', ico: data.ico ?? '' }));
    });
  }, [s.sid]);
  const sendAlert = async () => {
    setBusy(true);
    const { error } = await sb.rpc('shelter_alert', { p_sid: s.sid, p_text: alert });
    setBusy(false);
    toast({ description: tx(!error ? 'pack.shelter.alertSent' : /daily_limit/.test(error.message) ? 'pack.shelter.alertLimit' : /bad_text/.test(error.message) ? 'pack.shelter.badText' : 'pack.suggest.fail') });
    if (!error) { setNeeds([{ t: alert.trim(), u: true }, ...needs]); setAlert(''); }
  };
  const save = async () => {
    setBusy(true);
    // Posiela sa LEN to, čo sa zmenilo — nedotknutý účet tak nezruší návrh, ktorý čaká na kontrolu.
    const was = { ...s, iban: wait ? wait.iban : s.iban, iban_source: wait ? wait.iban_source : s.iban_source, ico: wait ? wait.ico : s.ico } as Shelter;
    const patch: Record<string, unknown> = JSON.stringify(needs) === JSON.stringify(s.needs) ? {} : { needs };
    for (const k of Object.keys(v) as (keyof typeof v)[]) if (v[k] !== (was[k] ?? '')) patch[k] = v[k];
    if ('iban' in patch || 'iban_source' in patch || 'ico' in patch) Object.assign(patch, { iban: v.iban, iban_source: v.iban_source, ico: v.ico });
    const { data, error } = await sb.rpc('shelter_update', { p_sid: s.sid, p_patch: patch });
    setBusy(false);
    if (error) {
      const bad = error.message.match(/bad_(phone|email|web|ico)/)?.[1];
      toast({ description: bad ? tx('pack.shelter.badField', { f: tx(`pack.shelter.f.${bad}`) }) : tx(/bad_text/.test(error.message) ? 'pack.shelter.badText'
        : /iban_source/.test(error.message) ? 'pack.shelter.f.ibanSource' : /iban/i.test(error.message) ? 'pack.shelter.badIban' : 'pack.suggest.fail') });
      return;
    }
    toast({ description: tx(data === 'money_pending' ? 'pack.shelter.moneyPending' : 'pack.shelter.saved') });
    // Profil si vezme skutočný stav zo servera (odkazy upravuje DB, účet môže čakať).
    all = null;
    const fresh = (await loadShelters()).find((x) => x.sid === s.sid);
    onDone(fresh ?? ({ ...s, needs } as Shelter));
  };
  const inp = (k: keyof typeof v, ph: string, type = 'text') => (
    <input className="pf-field" type={type} value={String(v[k])} placeholder={tx(ph)}
      onChange={(e) => setV({ ...v, [k]: e.target.value })} />
  );
  return (
    <section className="shf" style={{ ...PACK_BOX.subblock }}>
      <style>{FORM_CSS}</style>
      <div className="plc-eb">{tx('pack.shelter.needsTitle')}</div>
      <div className="plc-chips">
        {needs.map((n, i) => (
          <span key={i} className="plc-chip">
            <button type="button" className="plc-link" title={tx('pack.shelter.urgent')}
              onClick={() => setNeeds(needs.map((x, j) => (j === i ? { ...x, u: !x.u } : x)))}>{n.u ? <SysIcon name="pozor" size={16} /> : '·'}</button>
            {n.t}
            <button type="button" className="plc-link" aria-label={tx('pack.bazaar.cancel')} onClick={() => setNeeds(needs.filter((_, j) => j !== i))}><SysIcon name="krizik" size={16} /></button>
          </span>
        ))}
      </div>
      <div className="shf-row">
        <input className="pf-field" value={nw} maxLength={80} placeholder={tx('pack.shelter.f.need')} onChange={(e) => setNw(e.target.value)} />
        <button type="button" className="plc-link" disabled={!nw.trim()} onClick={() => { setNeeds([...needs, { t: nw.trim() }]); setNw(''); }}>{tx('pack.shelter.add')}</button>
      </div>

      <div className="plc-eb"><SysIcon name="pozor" size={16} style={INL} />{tx('pack.shelter.alertTitle')}</div>
      <p className="plc-empty">{tx('pack.shelter.alertHow')}</p>
      <div className="shf-row">
        <input className="pf-field" value={alert} maxLength={200} placeholder={tx('pack.shelter.f.alert')} onChange={(e) => setAlert(e.target.value)} />
        <button type="button" className="plc-link" disabled={alert.trim().length < 3 || busy} onClick={sendAlert}>{tx('pack.shelter.alertSend')}</button>
      </div>

      <div className="plc-eb">{tx('pack.shelter.volunteerTitle')}</div>
      <label className="plc-about shf-check"><input type="checkbox" checked={v.volunteers} onChange={(e) => setV({ ...v, volunteers: e.target.checked })} /> {tx('pack.shelter.wantsVolunteers')}</label>
      {inp('volunteer_hours', 'pack.shelter.f.hours')}
      {inp('volunteer_note', 'pack.shelter.f.vnote')}

      <div className="plc-eb">{tx('pack.shelter.moneyTitle')}</div>
      {inp('iban', 'pack.shelter.f.iban')}
      {inp('iban_source', 'pack.shelter.f.ibanSource', 'url')}
      {inp('ico', 'pack.shelter.f.ico')}
      {wait && <p className="plc-empty">{tx('pack.shelter.moneyPending')}</p>}

      <div className="plc-eb">{tx('pack.shelter.contact')}</div>
      {inp('phone', 'pack.shelter.f.phone', 'tel')}
      {inp('email', 'pack.shelter.f.email', 'email')}
      {inp('web', 'pack.shelter.f.web', 'url')}

      <div className="shf-end">
        <button type="button" className="plc-btn2" onClick={() => onDone(null)}>{tx('pack.suggest.cancel')}</button>
        <button type="button" className="plc-cta" disabled={busy} onClick={save}>{tx('pack.shelter.save')}</button>
      </div>
    </section>
  );
}

/** 📱 PAY by square — QR, ktorý načíta každá slovenská banková appka (vzor Labky). Suma prázdna = darca ju zadá sám.
 *  `bysquare` (LZMA + base32) sa načíta až po ťuku, nie s mapou. */
function PayQr({ iban, name, tx }: { iban: string; name: string; tx: Tx }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  useEffect(() => {
    if (!open || code) return;
    import('bysquare/pay').then(({ encode, PaymentOptions, CurrencyCode }) => {
      setCode(encode({ payments: [{
        type: PaymentOptions.PaymentOrder, currencyCode: CurrencyCode.EUR,
        beneficiary: { name: name.slice(0, 70) }, bankAccounts: [{ iban: iban.replace(/\s+/g, '') }],
        paymentNote: 'Dar cez DOGYPT',
      }] } as never));
    }).catch(() => setCode('x'));
  }, [open, code, iban, name]);
  if (!open) return <div><button type="button" className="plc-link" onClick={() => setOpen(true)}><SysIcon name="peniaze" size={16} /> {tx('pack.shelter.payQr')}</button></div>;
  if (code === 'x') return <div><span className="plc-empty">{tx('pack.suggest.fail')}</span></div>;
  return (
    <div style={{ flexDirection: 'column', alignItems: 'center' }}>
      {code && <QRCodeSVG value={code} size={176} marginSize={2} bgColor="#FFFFFF" fgColor="#000000" />}
      <span className="plc-empty">{tx('pack.shelter.payQrHow')}</span>
    </div>
  );
}
