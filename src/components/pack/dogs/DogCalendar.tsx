// KALENDÁR SVORKY — záložka `/pack/dogs` + blok na DOMOVE (13. 12. 2026).
//
// Nákres `plany/nakresy/seria-zdravie-2026-12-13/build.mjs` (bloky kalTab · zdravieBlok · novy · ulozene · info · domov),
// zadanie `plany/zadanie-seria-kalendar-2026-12-13.md` §B (Matej: *„ok postav to“*). Dáta = `dogCare.ts` (tabuľka `dog_care`).
// Riadok termínu = P3D (2px atrament, `--p3d-lift`, r16), šuplík = spodný panel; ikonky len existujúce z `/icons/sys`.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { PACK_THEME, PACK_R, PACK_SPACE, PACK_TEXT, FONT_UI, PILL_CSS, PF_FIELD_CSS, PACK_VEIL } from '@/components/pack/packTheme';
import { LAPIS, PICK_INK, pickTintCSS } from '@/components/pack/navGoldSkin';
import { FEED_AI_CSS } from '@/components/pack/feed/FeedAinubis';
import { SysIcon } from '@/components/pack/SysIcon';
import { useLang } from '@/i18n/LanguageContext';
import { sizedUrl } from '@/services/cloudinaryService';
import { useDemoScrolls, pickText } from '@/components/pack/vault/vaultScrolls';
import { VAULT_CIRCLES } from '@/components/pack/vault/circles';
import {
  CARE_KINDS, CARE_REMINDS, CARE_REPEATS, CARE_SCROLLS, addCare, daysUntil, deleteCare, doneCare, downloadIcs, googleUrl, icsText,
  livingCare, parseYmd, useDogCare, ymd, type CareKind, type CareRow,
} from './dogCare';

const T = PACK_THEME;
const S = PACK_SPACE;
const TX = PACK_TEXT;
type Tx = (key: string, fallback: string) => string;
export interface CareDog { id: string; dog_name: string | null; cloudinary_main_url: string | null; life_status?: string | null }

/** Prevencia = svet VAULTu (`worlds.ts`); `dogypt_vault_world` je pamäť sveta v DOGSCROLLe (`PackAinubis`). */
const PREVENTION = 'prevention';
const WORLD_STORE = 'dogypt_vault_world';
export const CARE_TAB_URL = '/pack/dogs?tab=kalendar';

export const CARE_CSS = `
${PILL_CSS}
${PF_FIELD_CSS}
${FEED_AI_CSS}
.dc{display:flex;flex-direction:column;gap:${S.md}px;margin:0 0 ${S.xl}px;color:${T.inkStrong};}
.dc-head{display:flex;align-items:baseline;justify-content:space-between;}
.dc-head button{background:none;border:0;padding:${S.xs}px 0;cursor:pointer;font:500 ${TX.label}px ${FONT_UI};color:${LAPIS.edge};text-decoration:underline;text-underline-offset:3px;}
.dc-eb{display:block;font:500 ${TX.label}px ${FONT_UI};letter-spacing:.22em;text-transform:uppercase;color:${T.inkWarm};}
.dc-ai .fai-b{flex-direction:row;align-items:center;gap:${S.md}px;}
.dc-ai img{width:48px;height:48px;object-fit:contain;flex:none;}
.dc-ai{margin-bottom:${S.sm}px;}
.dc-ai .fai-who small{font-size:${TX.body}px;line-height:1.4;}
.dc-ai .fai-who b b{color:inherit;}
.dc-row{display:flex;align-items:center;gap:${S.md}px;width:100%;padding:${S.md}px;text-align:left;cursor:pointer;border-radius:${PACK_R.card}px;border:2px solid ${T.inkStrong};background:linear-gradient(#F9F2E3,#F3E4C4);box-shadow:var(--p3d-lift);color:${T.inkStrong};font-family:${FONT_UI};}
.dc-row.hot{background:linear-gradient(#FBEDE6,#F3DCCF);}
.dc-row.done{opacity:.7;}
.dc-row>img{width:32px;height:32px;object-fit:contain;flex:none;}
.dc-t{flex:1;min-width:0;font:600 ${TX.body}px/1.3 ${FONT_UI};}
.dc-t span{display:block;font:500 ${TX.label}px/1.3 ${FONT_UI};color:${T.inkWarm};}
.dc-d{font:600 ${TX.body}px ${FONT_UI};font-variant-numeric:tabular-nums;text-align:right;}
.dc-d span{display:block;font:500 ${TX.micro}px ${FONT_UI};color:${T.inkWarm};}
.dc-d .dc-pill{display:inline-block;margin-top:${S.xs}px;padding:0 ${S.sm}px;font:600 ${TX.micro}px/16px ${FONT_UI};color:#fff;border-radius:${PACK_R.pill}px;background:${T.alertRed};}
.dc-d .dc-pill.ok{background:${T.growGreen};}
.dc-dogs{display:flex;flex:none;}
.dc-av{width:24px;height:24px;border-radius:${PACK_R.pill}px;object-fit:cover;flex:none;border:2px solid ${T.inkStrong};box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;background:${T.cardEdge};color:${T.inkStrong};font:400 ${TX.label}px 'LT Museum',serif;}
.dc-av+.dc-av{margin-left:-${S.sm}px;}
.dc-info{width:32px;height:32px;flex:none;padding:0 !important;font:400 ${TX.lead}px/1 'LT Museum',serif !important;--b3-p:#8C6014;display:inline-flex !important;align-items:center;justify-content:center;} /* písmo: nadpis */
.dc-cta{display:flex !important;height:48px;width:100%;justify-content:center;align-items:center;gap:${S.sm}px;margin-top:${S.sm}px;}
.dc-miss{font:500 ${TX.micro}px ${FONT_UI};color:${T.alertRed};}
.dc-empty{margin:0;font:400 ${TX.body}px/1.45 ${FONT_UI};color:${T.inkWarm};}
/* šuplík = spodný panel; veil nad spodnou lištou */
.dc-veil{position:fixed;inset:0;z-index:210;background:${PACK_VEIL.modal};}
.dc-sheet{position:fixed;left:0;right:0;bottom:0;z-index:211;margin:0 auto;max-width:560px;max-height:92vh;overflow:auto;display:flex;flex-direction:column;gap:${S.md}px;padding:${S.md}px ${S.lg}px calc(env(safe-area-inset-bottom,0px) + ${S.xl}px);border-radius:${PACK_R.card}px ${PACK_R.card}px 0 0;background:linear-gradient(rgb(249,242,227),rgb(243,228,196));border:2px solid ${T.inkStrong};border-bottom:0;color:${T.inkStrong};}
.dc-grip{width:48px;height:4px;border-radius:${PACK_R.pill}px;background:rgba(42,22,8,.3);margin:0 auto ${S.xs}px;}
.dc-sheet h3{font:400 ${TX.h1}px 'LT Museum',serif;margin:0;} /* písmo: nadpis */
.dc-chips{display:flex;flex-wrap:wrap;gap:${S.sm}px;}
.dc-chips .pk-pill{font:500 ${TX.body}px ${FONT_UI};cursor:pointer;}
.dc-chips .pk-pill.on{${pickTintCSS(LAPIS.edge, PICK_INK.lapis)}}
.dc-chips .dc-dchip{padding:${S.xs}px ${S.md}px ${S.xs}px ${S.xs}px;}
.dc-chips .dc-dchip .dc-av{width:28px;height:28px;}
.dc-field{position:relative;width:100%;min-height:44px;padding:${S.sm}px ${S.md}px;font:500 ${TX.lead}px ${FONT_UI};color:${T.inkStrong};display:flex;align-items:center;justify-content:space-between;box-sizing:border-box;}
.dc-field input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;}
.dc-field input[type=text]{position:static;opacity:1;background:none;border:0;outline:0;font:inherit;color:inherit;padding:0;}
.dc-field span{color:${T.inkWarm};font-size:${TX.body}px;}
.dc-ok{display:flex;flex-direction:column;align-items:center;text-align:center;gap:${S.sm}px;padding:${S.sm}px 0;}
.dc-ok img{width:56px;height:56px;object-fit:contain;}
.dc-ok p,.dc-small{margin:0;font:400 ${TX.body}px/1.45 ${FONT_UI};color:#5C3F1A;}
.dc-small{font-size:${TX.label}px;line-height:1.4;color:${T.inkWarm};text-align:center;}
.dc-two{display:grid;grid-template-columns:1fr 1fr;gap:${S.sm}px;}
.dc-two .pk-b3{display:flex !important;height:48px;justify-content:center;align-items:center;gap:${S.sm}px;font-size:${TX.lead}px !important;text-decoration:none;}
.dc-err{margin:0;font:500 ${TX.label}px ${FONT_UI};color:${T.alertRed};text-align:center;}
`;

type Sheet = null | { k: 'new' } | { k: 'saved' | 'detail'; r: CareRow } | { k: 'info'; kind: CareKind };

function Avatars({ ids, dogs }: { ids: string[]; dogs: CareDog[] }) {
  const list = ids.map((id) => dogs.find((d) => d.id === id)).filter(Boolean) as CareDog[];
  return (
    <span className="dc-dogs">
      {list.map((d) => (d.cloudinary_main_url
        ? <img key={d.id} className="dc-av" src={sizedUrl(d.cloudinary_main_url, 96)} alt="" />
        : <span key={d.id} className="dc-av">{(d.dog_name || '?').slice(0, 1).toUpperCase()}</span>))}
    </span>
  );
}

const fmtDay = (s: string) => { const d = parseYmd(s); return `${d.getDate()}. ${d.getMonth() + 1}.`; };

function useCareText(tx: Tx, dogs: CareDog[]) {
  const kindName = (k: CareKind) => tx(`pack.care.kind.${k}`, CARE_KINDS.find((x) => x.key === k)!.en);
  const title = (r: CareRow) => (r.kind === 'other' && r.label ? r.label : kindName(r.kind));
  const repeatSub = (m: number | null) => (m == null ? '' : tx(`pack.care.repSub.${m}`, m === 1 ? 'every month' : m === 12 ? 'every year' : `every ${m} months`));
  const sub = (r: CareRow) => [r.kind !== 'other' ? r.label : null, repeatSub(r.repeat_months)].filter(Boolean).join(' · ');
  const names = (ids: string[]) => {
    const n = ids.map((id) => dogs.find((d) => d.id === id)?.dog_name).filter(Boolean) as string[];
    return n.length > 1 ? `${n.slice(0, -1).join(', ')} ${tx('pack.care.and', 'and')} ${n[n.length - 1]}` : n[0] || '';
  };
  const when = (n: number) => (n < 0 ? tx('pack.care.overdue', 'overdue') : n === 0 ? tx('pack.care.today', 'today') : n === 1 ? tx('pack.care.tomorrow', 'tomorrow') : tx('pack.care.inDays', 'in {n} days').replace('{n}', String(n)));
  /** Kedy AINUBIS pripomenie: v deň termínu celou vetou, vopred podľa voľby; po termíne už nič nesľubuje. */
  const reminder = (r: CareRow, onDay: string) => {
    if (daysUntil(r.due_date) < r.remind_days) return '';
    const o = CARE_REMINDS.find((x) => x.d === r.remind_days);
    return !r.remind_days || !o ? onDay : `${tx('pack.care.remind', 'Remind me')}: ${tx(`pack.care.rem.${o.key}`, o.en)}.`;
  };
  return { kindName, title, sub, names, when, reminder };
}

function CareItem({ r, dogs, tx, onOpen, onInfo, done }: { r: CareRow; dogs: CareDog[]; tx: Tx; onOpen: () => void; onInfo?: () => void; done?: boolean }) {
  const { title, sub, when } = useCareText(tx, dogs);
  const n = daysUntil(r.due_date);
  const hot = !done && n <= 7;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: S.sm }}>
      <button type="button" className={`dc-row${hot ? ' hot' : ''}${done ? ' done' : ''}`} onClick={onOpen}>
        <img src="/icons/sys/zdravie.webp" alt="" draggable={false} />
        <span className="dc-t">{title(r)}<span>{done && r.done_at ? tx('pack.care.givenOn', 'given {d}').replace('{d}', fmtDay(ymd(new Date(r.done_at)))) : sub(r)}</span></span>
        <Avatars ids={r.dog_ids} dogs={dogs} />
        <span className="dc-d">
          {done
            ? <span className="dc-pill ok">{tx('pack.care.given', 'given')}</span>
            : <>{fmtDay(r.due_date)}{hot ? <><br /><span className="dc-pill">{when(n)}</span></> : <span>{n > 60 ? String(parseYmd(r.due_date).getFullYear()) : when(n)}</span>}</>}
        </span>
      </button>
      {onInfo && <button type="button" className="pk-b3 pk-b3--round pk-b3--gold dc-info" aria-label={tx('pack.care.info', 'Read more in the scrolls')} onClick={onInfo}>!</button>}
    </div>
  );
}

/** Pre koho + export: Google odkaz a .ics (jedna udalosť pre všetkých psov termínu). */
function ExportButtons({ r, dogs, tx }: { r: CareRow; dogs: CareDog[]; tx: Tx }) {
  const { title, names } = useCareText(tx, dogs);
  const ttl = `${title(r)}: ${names(r.dog_ids)}`;
  const det = tx('pack.care.exportNote', 'DOGYPT · dog care calendar');
  return (
    <>
      <div className="dc-two">
        <a className="pk-b3 pk-b3--paper" href={googleUrl(ttl, det, r)} target="_blank" rel="noopener noreferrer">Google</a>
        <button type="button" className="pk-b3 pk-b3--paper" onClick={() => { void downloadIcs(ttl, icsText(ttl, det, r)); }}>{tx('pack.care.iphone', 'iPhone and others')}</button>
      </div>
      <p className="dc-small">{tx('pack.care.exportSub', 'One event with repeats for all the dogs. Google opens a ready event, iPhone and others get an .ics file.')}</p>
    </>
  );
}

function NewSheet({ dogs, tx, onClose, onSaved }: { dogs: CareDog[]; tx: Tx; onClose: () => void; onSaved: (r: CareRow) => void }) {
  const { lang } = useLang();
  const [who, setWho] = useState<string[]>(() => dogs.map((d) => d.id));
  const [kind, setKind] = useState<CareKind>('ticks');
  const [label, setLabel] = useState('');
  const [date, setDate] = useState(ymd(new Date()));
  const [rep, setRep] = useState<number | null>(null);
  const [rem, setRem] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const needLabel = kind === 'other';
  const ok = who.length > 0 && !!date && (!needLabel || label.trim().length > 0);
  const weekday = useMemo(() => { try { return new Intl.DateTimeFormat(lang, { weekday: 'long' }).format(parseYmd(date)); } catch { return ''; } }, [date, lang]);
  const dateLabel = useMemo(() => { const d = parseYmd(date); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`; }, [date]);
  const save = async () => {
    if (!ok || busy) return;
    setBusy(true); setErr(false);
    const r = await addCare({ dog_ids: who, kind, label: label.trim() || null, due_date: date, repeat_months: rep, remind_days: rem });
    setBusy(false);
    if (r) onSaved(r); else setErr(true);
  };
  const toggle = (id: string) => setWho((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]));
  return (
    <>
      <div className="dc-veil" onClick={onClose} />
      <div className="dc-sheet" role="dialog" aria-label={tx('pack.care.new', 'New date')}>
        <div className="dc-grip" />
        <h3>{tx('pack.care.new', 'New date')}</h3>
        <div><span className="dc-eb">{tx('pack.care.who', 'For whom')}</span><div className="dc-chips">
          {dogs.map((d) => (
            <button key={d.id} type="button" className={`pk-pill pk-pill--tap dc-dchip${who.includes(d.id) ? ' on' : ''}`} onClick={() => toggle(d.id)}>
              <Avatars ids={[d.id]} dogs={dogs} />{d.dog_name}
            </button>
          ))}
        </div></div>
        <div><span className="dc-eb">{tx('pack.care.what', 'What')}</span><div className="dc-chips">
          {CARE_KINDS.map((k) => (
            <button key={k.key} type="button" className={`pk-pill pk-pill--tap${kind === k.key ? ' on' : ''}`} onClick={() => setKind(k.key)}>{tx(`pack.care.kind.${k.key}`, k.en)}</button>
          ))}
        </div>
        {kind !== 'ticks' && kind !== 'deworm' && kind !== 'vaccine' && (
          <div className="pf-field dc-field" style={{ marginTop: S.sm }}>
            <input type="text" value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} placeholder={tx(needLabel ? 'pack.care.labelReq' : 'pack.care.labelOpt', needLabel ? 'Name' : 'Name (optional)')} aria-label={tx('pack.care.label', 'Name')} />
          </div>
        )}</div>
        <div><span className="dc-eb">{tx('pack.care.when', 'When')}</span>
          <div className="pf-field dc-field">{dateLabel}<span>{weekday}</span>
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label={tx('pack.care.when', 'When')} />
          </div></div>
        <div><span className="dc-eb">{tx('pack.care.repeat', 'Repeat')}</span><div className="dc-chips">
          {CARE_REPEATS.map((o) => (
            <button key={o.key} type="button" className={`pk-pill pk-pill--tap${rep === o.m ? ' on' : ''}`} onClick={() => setRep(o.m)}>{tx(`pack.care.rep.${o.key}`, o.en)}</button>
          ))}
        </div></div>
        <div><span className="dc-eb">{tx('pack.care.remind', 'Remind me')}</span><div className="dc-chips">
          {CARE_REMINDS.map((o) => (
            <button key={o.key} type="button" className={`pk-pill pk-pill--tap${rem === o.d ? ' on' : ''}`} onClick={() => setRem(o.d)}>{tx(`pack.care.rem.${o.key}`, o.en)}</button>
          ))}
        </div></div>
        {err && <p className="dc-err">{tx('pack.care.err', 'Could not save. Try again.')}</p>}
        <button type="button" className="pk-b3 pk-b3--lapis dc-cta" disabled={!ok || busy} style={!ok ? { opacity: 0.5 } : undefined} onClick={() => { void save(); }}>{tx('pack.care.save', 'Save')}</button>
      </div>
    </>
  );
}

function ViewSheet({ r, dogs, tx, saved, onClose, onChanged }: { r: CareRow; dogs: CareDog[]; tx: Tx; saved: boolean; onClose: () => void; onChanged: () => void }) {
  const { title, names, sub, reminder } = useCareText(tx, dogs);
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<boolean>) => { setBusy(true); const ok = await f(); setBusy(false); if (ok) onChanged(); };
  const line = [title(r), names(r.dog_ids), fmtDay(r.due_date), sub(r)].filter(Boolean).join(' · ');
  return (
    <>
      <div className="dc-veil" onClick={onClose} />
      <div className="dc-sheet" role="dialog" aria-label={title(r)}>
        <div className="dc-grip" />
        <div className="dc-ok">
          <img src="/icons/sys/zvoncek.webp" alt="" draggable={false} />
          <h3>{saved ? tx('pack.care.saved', 'Saved') : title(r)}</h3>
          <p>{saved ? <>{line}.<br />{reminder(r, tx('pack.care.savedSub', 'AINUBIS will remind you on the morning of the due date, for all of them at once.'))}</> : line}</p>
        </div>
        <span className="dc-eb" style={{ textAlign: 'center' }}>{tx('pack.care.toPhone', 'Want it in your phone calendar too?')}</span>
        <ExportButtons r={r} dogs={dogs} tx={tx} />
        {saved
          ? <button type="button" className="pk-b3 pk-b3--lapis dc-cta" onClick={onClose}>{tx('pack.care.finish', 'Done')}</button>
          : <>
            {!r.done_at && <button type="button" className="pk-b3 pk-b3--lapis dc-cta" disabled={busy} onClick={() => { void run(() => doneCare(r)); }}>{tx('pack.care.markDone', 'Mark as given')}</button>}
            <button type="button" className="pk-b3 pk-b3--paper dc-cta" style={{ marginTop: 0 }} disabled={busy} onClick={() => { void run(() => deleteCare(r.id)); }}>{tx('pack.care.delete', 'Delete')}</button>
          </>}
      </div>
    </>
  );
}

/** „!“ pri termíne → rada AINUBISA + zvitky Prevencie (otvorenie zvitku = existujúca cesta VAULTu `/pack/ainubis/zvitok/:id`). */
function InfoSheet({ kind, tx, onClose }: { kind: CareKind; tx: Tx; onClose: () => void }) {
  const { lang } = useLang();
  const navigate = useNavigate();
  const scrolls = useDemoScrolls();
  const items = (CARE_SCROLLS[kind] || []).map((s) => ({ s, z: scrolls.find((x) => x.id === `${PREVENTION}-O${s.okruh}-${s.n}`) })).filter((x) => x.z);
  const circleName = (okruh: number) => { const c = VAULT_CIRCLES[PREVENTION]?.[okruh - 1]; return c ? (lang === 'sk' ? c.sk : c.en) : ''; };
  const open = (id: string) => { onClose(); navigate(`/pack/ainubis/zvitok/${id}`, { state: { back: CARE_TAB_URL } }); };
  const openWorld = () => { try { localStorage.setItem(WORLD_STORE, PREVENTION); } catch { /* len pohodlie */ } onClose(); navigate('/pack/ainubis'); };
  return (
    <>
      <div className="dc-veil" onClick={onClose} />
      <div className="dc-sheet" role="dialog" aria-label={tx(`pack.care.kind.${kind}`, kind)}>
        <div className="dc-grip" />
        <h3>{tx(`pack.care.kind.${kind}`, CARE_KINDS.find((x) => x.key === kind)!.en)}</h3>
        <div className="fai dc-ai"><div className="fai-b">
          <img src="/icons/ainubis-pes.webp" alt="" draggable={false} />
          <div className="fai-who"><b><span className="ai">AI</span>NUBIS</b><small>{tx(`pack.care.infoAi.${kind}`, 'Protection only lasts until the date on the package. Prevention has more on this; here are the scrolls for this date.')}</small></div>
        </div></div>
        {items.length > 0 && <span className="dc-eb">{tx('pack.care.infoScrolls', 'Scrolls · Prevention')}</span>}
        {items.map(({ s, z }) => (
          <button key={z!.id} type="button" className="dc-row" onClick={() => open(z!.id)}>
            <img src="/icons/sys/dogscroll.webp" alt="" draggable={false} />
            <span className="dc-t">{pickText(z!, lang).t}<span>{tx('pack.care.circle', 'circle {c} · scroll {n}').replace('{c}', circleName(s.okruh)).replace('{n}', String(s.n))}</span></span>
          </button>
        ))}
        <button type="button" className="pk-b3 pk-b3--gold dc-cta" onClick={openWorld}>{tx('pack.care.openPrev', 'Open Prevention')}</button>
      </div>
    </>
  );
}

/** Záložka KALENDÁR na `/pack/dogs`. */
export function DogCalendar({ dogs, tx }: { dogs: CareDog[]; tx: Tx }) {
  const alive = useMemo(() => dogs.filter((d) => d.life_status !== 'deceased'), [dogs]);
  const { rows, reload } = useDogCare();
  const [sheet, setSheet] = useState<Sheet>(null);
  const { title, names, when, reminder } = useCareText(tx, dogs);
  useEffect(() => { void reload(); }, [reload]);

  const open = livingCare((rows ?? []).filter((r) => !r.done_at), dogs);
  const done = (rows ?? []).filter((r) => r.done_at).sort((a, b) => (b.done_at || '').localeCompare(a.done_at || '')).slice(0, 5);
  const first = open[0];
  const solo = alive.length === 1;
  const aiText = first
    ? `${names(first.dog_ids)}: ${title(first)} ${when(daysUntil(first.due_date))}. ${reminder(first, tx('pack.care.aiRemind', 'I will remind you on the morning of the due date.'))}`.trim()
    : tx('pack.care.aiEmpty', 'No date yet. Add ticks, deworming or vaccination and I will remind you on the morning of the due date.');
  const infoKinds: CareKind[] = ['ticks', 'deworm', 'vaccine'];

  return (
    <section className="dc" aria-label={tx('pack.care.tab', 'Calendar')}>
      <style>{CARE_CSS}</style>
      <div className="fai dc-ai"><div className="fai-b">
        <img src="/icons/ainubis-pes.webp" alt="" draggable={false} />
        <div className="fai-who"><b><span className="ai">AI</span>NUBIS</b><small>{aiText}</small></div>
      </div></div>
      {open.length > 0 && <span className="dc-eb">{solo ? tx('pack.care.nextDog', '{dog} · next').replace('{dog}', alive[0].dog_name || '') : tx('pack.care.next', 'Next')}</span>}
      {open.map((r) => (
        <CareItem key={r.id} r={r} dogs={dogs} tx={tx} onOpen={() => setSheet({ k: 'detail', r })}
          onInfo={infoKinds.includes(r.kind) ? () => setSheet({ k: 'info', kind: r.kind }) : undefined} />
      ))}
      {rows && open.length === 0 && <p className="dc-empty">{tx('pack.care.empty', 'Nothing planned. Add the first date.')}</p>}
      {done.length > 0 && <span className="dc-eb" style={{ marginTop: S.sm }}>{tx('pack.care.doneH', 'Done')}</span>}
      {done.map((r) => <CareItem key={r.id} r={r} dogs={dogs} tx={tx} done onOpen={() => setSheet({ k: 'detail', r })} />)}
      <button type="button" className="pk-b3 pk-b3--lapis dc-cta" onClick={() => setSheet({ k: 'new' })} disabled={alive.length === 0}>
        <SysIcon name="kalendar" size={24} />{tx('pack.care.add', 'Add a date')}
      </button>

      {sheet && createPortal(<>
      <style>{CARE_CSS}</style>
      {sheet.k === 'new' && <NewSheet dogs={alive} tx={tx} onClose={() => setSheet(null)} onSaved={(r) => setSheet({ k: 'saved', r })} />}
      {(sheet.k === 'saved' || sheet.k === 'detail') && <ViewSheet r={sheet.r} dogs={dogs} tx={tx} saved={sheet.k === 'saved'} onClose={() => setSheet(null)} onChanged={() => setSheet(null)} />}
      {sheet.k === 'info' && <InfoSheet kind={sheet.kind} tx={tx} onClose={() => setSheet(null)} />}
      </>, document.body)}
    </section>
  );
}

/** DOMOV: Kalendár svorky — len keď je termín do 30 dní (alebo už po ňom); ťuk = záložka Kalendár. */
export function CareHome({ dogs, tx }: { dogs: CareDog[]; tx: Tx }) {
  const navigate = useNavigate();
  const { rows } = useDogCare();
  const soon = livingCare((rows ?? []).filter((r) => !r.done_at && daysUntil(r.due_date) <= 30), dogs).slice(0, 3);
  if (!soon.length) return null;
  const go = () => navigate(CARE_TAB_URL);
  return (
    <section className="dc" aria-label={tx('pack.care.homeTitle', 'Pack calendar')} >
      <style>{CARE_CSS}</style>
      <div className="dc-head"><span className="dc-eb">{tx('pack.care.homeTitle', 'Pack calendar')}</span><button type="button" onClick={go}>{tx('pack.care.homeOpen', 'Open')}</button></div>
      {soon.map((r) => <CareItem key={r.id} r={r} dogs={dogs} tx={tx} onOpen={go} />)}
    </section>
  );
}
