import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/LanguageContext';
import { useDogyptStore, MAIN_DOG_ID } from '@/store/dogyptStore';
import { useFlowDogs } from '@/components/screens/flowDogPicker';
import { HeroglyphFrame } from '@/components/HeroglyphFrame';
import { FlagCircle } from '@/components/pack/FlagCircle';
import { HandShare, HandPencil, HandCheck } from '@/components/pack/HandIcons';
import { countryISO2 } from '@/lib/countryGeo';
import { dogShareLink } from '@/lib/useShareCard';
import { fillUrl } from '@/services/cloudinaryService';
import { supabase } from '@/integrations/supabase/client';
import { EDGE_BASE } from '@/lib/env';
import { track } from '@/lib/analytics';
import { haptika } from '@/lib/momenty';

// ════════════════════════════════════════════════════════════════════════════
// KROK PO ODKAZE V KRSTE = KOTÚČ SIENE PSOV (14. 12. 2026)
// ────────────────────────────────────────────────────────────────────────────
// Matej: *„točiaci sa obrázkový kotúč, štvorcové fotky psov, posledné 3-4 sa natočia a po poslednom sa vyjaví
// a rozžiari nová foto aktuálnych psov aj s heroglyfmi… obsah nikdy nepretečie, lebo sa odohráva horizontálne“* ·
// *„sekundu trvá zapečatenie, potom sa vytvorí a posunie ďalší“* · *„karta ako na webe: fotka, číslo, meno, hero
// a odkaz… svoj môže prepísať a môže sa posunúť aj dozadu“* · variant **A = tehla steny** · *„nadpis je moc hore,
// nechaj priestor hore… progres XYZ / 1 000 000… tlačidlo zdieľaj… máš psieho kamoša? pošli mu pozvánku“*.
// Nákres: plany/nakresy/onboarding-storyboard-2026-12-12/krst-reveal.html
//
// Zapečatenie už prebehlo na serveri (FlowRevealScreen → create-checkout); „PEČATÍM“ je obrad, nie čakanie na sieť.
// Celé sa to deje vo VODOROVNOM páse s pevnou výškou karty — na žiadnej výške telefónu nič nepretečie.
// ════════════════════════════════════════════════════════════════════════════

export type ReelOwnDog = { id: string; name: string; photo: string; n: number | null };
type WallRow = { pack_number: number | null; dog_name: string | null; cloudinary_main_url: string | null; heroglyph_png_url: string | null; country: string | null; owner_message: string | null; wall_id?: string };
type Card = { key: string; n: number | null; name: string; photo: string; country: string; msg: string; glyph?: string; mine?: { flowId: string; dbId?: string } };

const PREV = 6;
const MSG_MAX = 150;
const pic = (u: string) => (u ? fillUrl(u, 480, 480) || u : '');
const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

export function KrstReel({ dogs, onNext }: { dogs: ReelOwnDog[]; onNext: () => void }) {
  const t = useT();
  const tx = (k: string, fb: string, v?: Record<string, string>) => {
    const out = t(k, v);
    return out === k ? fb.replace(/\{(\w+)\}/g, (_, x) => v?.[x] ?? '') : out;
  };
  const flowDogs = useFlowDogs();
  const selections = useDogyptStore((s) => s.selections);
  const dogEssence = useDogyptStore((s) => s.dogEssence);
  const guestIds = useDogyptStore((s) => s.guestIds);
  const setDogEssence = useDogyptStore((s) => s.setDogEssence);
  const setSelection = useDogyptStore((s) => s.setSelection);

  const msgOf = (id: string) => ((id === MAIN_DOG_ID ? (dogEssence[id]?.dogMessage ?? selections.dogMessage) : dogEssence[id]?.dogMessage) || '').trim();
  const valuesOf = (id: string) => (id === MAIN_DOG_ID ? { ...selections, ...(dogEssence[id] || {}) } : (dogEssence[id] || {}));

  // Vlastní psi v poradí z krstu (useFlowDogs), číslo zo zápisu (dogs od FlowWelcomeScreen).
  const mine: Card[] = useMemo(() => flowDogs.map((d) => {
    const w = dogs.find((x) => x.id === d.id);
    const v = valuesOf(d.id) as Record<string, string>;
    return {
      key: `m-${d.id}`, n: w?.n ?? null, name: d.name || w?.name || '', photo: d.photo || w?.photo || '',
      country: v.country || '', msg: msgOf(d.id), mine: { flowId: d.id, dbId: guestIds[d.id] },
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [flowDogs, dogs, guestIds]);

  // Posledné psy na stene (verejná stena) — pred prvým vlastným číslom.
  const [prev, setPrev] = useState<Card[] | null>(null);
  useEffect(() => {
    let alive = true;
    const own = new Set(Object.values(guestIds));
    const firstN = Math.min(...mine.map((m) => m.n ?? Number.MAX_SAFE_INTEGER));
    fetch(`${EDGE_BASE}/get-grid-dogs?tiers=all`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: WallRow[]) => {
        if (!alive || !Array.isArray(rows)) return;
        const list = rows
          .filter((r) => r.pack_number != null && r.pack_number < firstN && !(r.wall_id && own.has(r.wall_id)) && r.cloudinary_main_url)
          .sort((a, b) => (a.pack_number as number) - (b.pack_number as number))
          .slice(-PREV)
          .map((r): Card => ({
            key: `w-${r.pack_number}`, n: r.pack_number, name: (r.dog_name || '').toUpperCase(), photo: r.cloudinary_main_url || '',
            country: r.country || '', msg: (r.owner_message || '').trim(), glyph: r.heroglyph_png_url || undefined,
          }));
        setPrev(list);
      })
      .catch(() => { if (alive) setPrev([]); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cards = useMemo(() => [...(prev ?? []), ...mine], [prev, mine]);
  const firstMine = prev?.length ?? 0;

  // ── OBRAD: pretočenie steny → pečatenie psov po jednom → voľné posúvanie ──
  const stripRef = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(0);
  const [sealed, setSealed] = useState(0);         // koľko vlastných psov je už odhalených
  const [lit, setLit] = useState(-1);
  const [done, setDone] = useState(false);
  const centerOf = (i: number) => {
    const st = stripRef.current; const el = st?.querySelectorAll<HTMLElement>('.kr2-card')[i];
    return st && el ? el.offsetLeft + el.offsetWidth / 2 - st.clientWidth / 2 : 0;
  };
  const glide = (i: number, ms: number) => new Promise<void>((res) => {
    const st = stripRef.current; if (!st) return res();
    const from = st.scrollLeft, to = centerOf(i), t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      st.scrollLeft = from + (to - from) * e;
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
  const ran = useRef(false);
  useEffect(() => {
    if (prev == null || ran.current) return;
    ran.current = true;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    (async () => {
      await wait(60);
      if (reduced) { setSealed(mine.length); setLit(cards.length - 1); setCur(cards.length - 1); stripRef.current && (stripRef.current.scrollLeft = centerOf(cards.length - 1)); setDone(true); return; }
      if (firstMine > 0) await glide(Math.max(0, firstMine - 1), 2000);
      for (let k = 0; k < mine.length; k++) {
        const i = firstMine + k;
        setLit(-1);
        await glide(i, 600);
        setCur(i);
        await wait(1000);                         // pečatenie ~1 s
        setSealed(k + 1); setLit(i);
        haptika('tuk');
        await wait(k < mine.length - 1 ? 900 : 200);
      }
      setDone(true);
      track('krst_reel_done', { dogs: mine.length });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prev]);
  // Po obrade sa kotúč posúva prstom (aj dozadu na stenu) — stredná karta je „na rade“.
  const onScroll = () => {
    if (!done) return;
    const st = stripRef.current; if (!st) return;
    const mid = st.scrollLeft + st.clientWidth / 2;
    let best = 0, bd = Infinity;
    st.querySelectorAll<HTMLElement>('.kr2-card').forEach((el, i) => { const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
    setCur(best);
  };

  // ── PREPÍSANIE VLASTNÉHO ODKAZU priamo v karte (zápis = ten istý stĺpec ako DOG ID: dogs.grid_message) ──
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [saveErr, setSaveErr] = useState('');
  const saveMsg = async (c: Card) => {
    const v = draft.trim().slice(0, MSG_MAX);
    const id = c.mine!.flowId;
    setDogEssence(id, 'dogMessage', v);
    if (id === MAIN_DOG_ID) setSelection('dogMessage', v);
    setEditing(null); setSaveErr('');
    if (!c.mine?.dbId) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- update s .select() typy `dogs` neprepustia
    const { data, error } = await (supabase as any).from('dogs').update({ grid_message: v || null }).eq('id', c.mine.dbId).select('id');
    if (error || !data?.length) setSaveErr(tx('krst.reel.saveErr', 'The message did not save. Try again.'));
    else track('krst_reel_msg_edit');
  };

  // ── POZVÁNKA (Matej: *„máš psieho kamoša? prosím pošli mu pozvánku, je to iba jeden klik“*) ──
  const me = mine[0];
  const invite = async () => {
    const name = me?.name || '';
    const url = me?.n != null ? dogShareLink(me.n, 'krst-invite', name) : 'https://dogypt.com';
    const text = tx('wall.inviteText', '{name} is on the DOGYPT wall. Your dog is still missing.', { name });
    let how: 'share' | 'copy' | 'cancel' = 'copy';
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: `${name} · DOGYPT`, text, url }); how = 'share'; } catch { how = 'cancel'; }
    } else {
      try { await navigator.clipboard.writeText(`${text} ${url}`); } catch { how = 'cancel'; }
    }
    track('dog_invite', { where: 'krst', how, ...(me?.n != null ? { pack_number: me.n } : {}) });
  };

  const total = Math.max(0, ...cards.map((c) => c.n ?? 0));
  const pct = Math.max(1, Math.min(100, (total / 1_000_000) * 100));
  const shown = mine[Math.max(0, Math.min(sealed, mine.length) - 1)];
  const title = !sealed
    ? tx('krst.reel.entering', 'Your dogs are entering the Hall.')
    : done && mine.length > 1
      ? tx('krst.reel.titleN', 'Your dogs are on the wall.')
      : tx('krst.reel.title1', '{name} is on the wall.', { name: shown?.name || '' });

  return (
    <div className="hf-pale kr2-root">
      <style>{REEL_CSS}</style>
      <div className="kr2-head">
        <div className="kr2-crest" aria-hidden><i /><b>{tx('krst.reel.eyebrow', 'HALL OF DOGS')}</b><i /></div>
        <h1 className="kr2-h1">{title}</h1>
        <div className={`kr2-goal${sealed ? ' on' : ''}`}>
          <div className="kr2-bar" role="progressbar" aria-valuemin={0} aria-valuemax={1000000} aria-valuenow={total}><span style={{ width: sealed ? `${pct}%` : 0 }} /></div>
          <span className="kr2-goal-t">{total.toLocaleString('sk-SK')} / 1 000 000</span>
        </div>
      </div>

      <div className={`kr2-reel${lit >= 0 ? ' glow' : ''}`}>
        <span className="kr2-rays" aria-hidden />
        <div className={`kr2-strip${done ? ' free' : ''}`} ref={stripRef} onScroll={onScroll}>
          <div className="kr2-row">
            {cards.map((c, i) => {
              const isMine = !!c.mine;
              const sealing = isMine && i - firstMine >= sealed;
              const iso = countryISO2(c.country);
              const msg = isMine ? msgOf(c.mine!.flowId) : c.msg;
              return (
                <div key={c.key} className={`kr2-card${i === cur ? ' cur' : ''}${i === lit ? ' lit' : ''}${sealing ? ' sealing' : ''}`}>
                  <div className="kr2-ph">
                    {c.photo && <img src={pic(c.photo)} alt="" draggable={false} />}
                    {c.n != null && <span className="kr2-n">#{c.n}</span>}
                    {iso && <span className="kr2-fl"><FlagCircle iso2={iso} label={c.country} size={24} /></span>}
                    <span className="kr2-nm">{c.name}</span>
                    {sealing && <span className="kr2-seal"><i />{tx('krst.reel.sealing', 'SEALING')}</span>}
                  </div>
                  <div className="kr2-body">
                    {isMine
                      ? <HeroglyphFrame showOwner dogValues={valuesOf(c.mine!.flowId)} className="kr2-glyph" style={{ width: '100%' }} />
                      : c.glyph ? <img className="kr2-glyph-img" src={c.glyph} alt="" loading="lazy" /> : <span className="kr2-glyph-none" />}
                    {isMine && editing === c.key ? (
                      <>
                        <textarea className="kr2-ta" value={draft} maxLength={MSG_MAX} autoFocus onChange={(e) => setDraft(e.target.value)} />
                        <button type="button" className="kr2-edit" onClick={() => void saveMsg(c)}><HandCheck size={14} />{tx('krst.reel.save', 'Save')}</button>
                      </>
                    ) : (
                      <>
                        {msg && <p className="kr2-msg">„{msg}“</p>}
                        {isMine && done && <button type="button" className="kr2-edit" onClick={() => { setDraft(msg); setEditing(c.key); }}><HandPencil size={14} />{tx('krst.reel.edit', 'Rewrite message')}</button>}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="kr2-foot">
        {saveErr && <p role="alert" className="hf-alert">{saveErr}</p>}
        <p className="kr2-hint">{done ? tx('krst.reel.hint', 'Swipe to see the dogs who came before you.') : ' '}</p>
        <div className={`kr2-ask${done ? ' on' : ''}`}>
          <p>{tx('krst.reel.ask', 'Do you have a dog-loving friend? Please send them an invitation. It is just one tap!')}</p>
          <div className="kr2-btns">
            <button type="button" className="pk-b3 pk-b3--paper kr2-btn" disabled={!done} onClick={() => void invite()}><HandShare size={16} />{tx('wall.invite', 'Invite')}</button>
            <button type="button" className="pk-b3 pk-b3--lapis kr2-btn" disabled={!done} onClick={onNext}>{tx('krst.next', 'Continue')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

const REEL_CSS = `
.kr2-root { height: 100dvh; display: flex; flex-direction: column; align-items: center; overflow: hidden;
  padding: max(40px, calc(env(safe-area-inset-top, 0px) + 28px)) 0 max(20px, calc(env(safe-area-inset-bottom, 0px) + 12px)); --kr2-c: 232px; }
@media (min-height: 800px) { .kr2-root { --kr2-c: 256px; } }
@media (max-height: 700px) { .kr2-root { --kr2-c: 184px; padding-top: max(24px, calc(env(safe-area-inset-top, 0px) + 16px)); } }
.kr2-head { width: 100%; max-width: 420px; padding: 0 16px; display: flex; flex-direction: column; align-items: center; gap: 8px; flex: none; }
.kr2-crest { display: flex; align-items: center; gap: 12px; width: 100%; }
.kr2-crest i { flex: 1; height: 2px; border-radius: 999px; background: linear-gradient(90deg, rgba(201,154,63,0), #C99A3F); }
.kr2-crest i:last-child { background: linear-gradient(90deg, #C99A3F, rgba(201,154,63,0)); }
.kr2-crest b { font: 600 10px/1 'Fira Sans', 'Space Grotesk', sans-serif; letter-spacing: .26em; color: #8A6A2B; text-transform: uppercase; }
.kr2-h1 { margin: 0; text-align: center; font-family: 'LT Museum', 'Cinzel', serif; font-weight: 700; font-size: 24px; line-height: 1.15; color: #2B2013; min-height: 28px; }
.kr2-goal { width: 100%; display: flex; align-items: center; gap: 12px; opacity: 0; transition: opacity .5s; }
.kr2-goal.on { opacity: 1; }
.kr2-bar { flex: 1; height: 16px; box-sizing: border-box; border: 2.5px solid var(--p3d-ink, #2B2013); border-radius: 999px; background: var(--p3d-paper-hi, #FBF5E6); box-shadow: 0 3px 0 var(--p3d-gold-solid, #C99A3F); overflow: hidden; }
.kr2-bar > span { display: block; height: 100%; min-width: 10px; background: linear-gradient(180deg, #FFE27A 0%, #F5C73D 50%, #E69E1A 100%); transition: width 1.2s ease-out; }
.kr2-goal-t { flex: none; font: 600 14px/1 'Fira Sans', 'Space Grotesk', sans-serif; font-variant-numeric: tabular-nums; color: #2B2013; }

.kr2-reel { position: relative; width: 100%; flex: 1 1 auto; min-height: 0; display: flex; align-items: center; }
.kr2-rays { position: absolute; left: 50%; top: 50%; width: 560px; height: 560px; margin: -280px 0 0 -280px; border-radius: 50%; pointer-events: none; opacity: 0; transition: opacity .6s;
  background: repeating-conic-gradient(from 0deg, rgba(242,201,92,.30) 0 8deg, rgba(242,201,92,0) 8deg 20deg);
  -webkit-mask-image: radial-gradient(circle, #000 16%, transparent 66%); mask-image: radial-gradient(circle, #000 16%, transparent 66%); animation: kr2-rot 18s linear infinite; }
.kr2-reel.glow .kr2-rays { opacity: 1; }
@keyframes kr2-rot { to { transform: rotate(360deg); } }
.kr2-strip { position: relative; width: 100%; overflow-x: hidden; overflow-y: visible; padding: 22px 0 26px; scrollbar-width: none; }
.kr2-strip::-webkit-scrollbar { display: none; }
.kr2-strip.free { overflow-x: auto; scroll-snap-type: x mandatory; -webkit-overflow-scrolling: touch; }
.kr2-row { display: flex; gap: 14px; padding: 0 calc(50vw - var(--kr2-c) / 2); width: max-content; }
.kr2-card { scroll-snap-align: center; flex: none; width: var(--kr2-c); border-radius: 16px; background: #FBF5E6; border: 2px solid #14325A; overflow: hidden; box-shadow: 0 6px 0 #0b1d36;
  opacity: .55; transform: scale(.92); transition: transform .45s cubic-bezier(.2,.8,.3,1.2), box-shadow .5s, opacity .4s; }
.kr2-card.cur { opacity: 1; transform: scale(1); }
.kr2-card.lit { box-shadow: 0 6px 0 #0b1d36, 0 0 0 3px rgba(242,201,92,.6), 0 0 44px 8px rgba(242,201,92,.7); }
.kr2-ph { position: relative; height: var(--kr2-c); background: #000; }
.kr2-ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
.kr2-n { position: absolute; left: 10px; top: 10px; background: rgba(0,0,0,.55); color: #fff; border-radius: 999px; padding: 3px 10px; font: 600 13px/1.3 'Fira Sans', 'Space Grotesk', sans-serif; font-variant-numeric: tabular-nums; }
.kr2-card.cur .kr2-n { animation: kr2-pop .45s cubic-bezier(.3,1.6,.5,1); }
@keyframes kr2-pop { from { transform: scale(0); } }
.kr2-fl { position: absolute; right: 10px; top: 10px; display: flex; }
.kr2-nm { position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); max-width: calc(100% - 20px); overflow: hidden; text-overflow: ellipsis; background: rgba(0,0,0,.55); color: #fff; border-radius: 999px; padding: 4px 14px;
  font-family: 'LT Museum', 'Cinzel', serif; font-weight: 700; font-size: 14px; line-height: 1; letter-spacing: .08em; white-space: nowrap; }
.kr2-card.sealing .kr2-ph::after { content: ''; position: absolute; inset: 0; background: rgba(242,226,189,.94); }
.kr2-card.sealing :is(.kr2-n, .kr2-nm, .kr2-fl, .kr2-body > *) { visibility: hidden; }
.kr2-seal { position: absolute; inset: 0; z-index: 2; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; font: 600 10px/1 'Fira Sans', sans-serif; letter-spacing: .22em; color: #8A6A2B; }
.kr2-seal i { width: 44px; height: 44px; border-radius: 999px; border: 3px solid rgba(201,154,63,.3); border-top-color: #C99A3F; animation: kr2-spin .8s linear infinite; }
@keyframes kr2-spin { to { transform: rotate(360deg); } }
.kr2-body { height: 146px; padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 8px; align-items: center; text-align: center; overflow: hidden; }
.kr2-glyph-img { width: 100%; height: auto; display: block; background: #fff; border-radius: 5px; }
.kr2-glyph-none { display: block; width: 100%; aspect-ratio: 3.75; }
.kr2-msg { margin: 0; font-style: italic; font-size: 14px; line-height: 1.35; color: #4a3a22; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.kr2-edit { flex: none; display: inline-flex; align-items: center; gap: 4px; border: 1.5px solid #26619C; background: rgba(38,97,156,.10); color: #1E4E7E; border-radius: 999px; padding: 4px 12px; font: 600 12px 'Fira Sans', 'Space Grotesk', sans-serif; cursor: pointer; }
.kr2-ta { width: 100%; height: 64px; border: 2px solid #26619C; border-radius: 12px; padding: 6px 8px; font: 14px/1.35 'Fira Sans', 'Space Grotesk', sans-serif; resize: none; background: #FFFDF7; color: #2B2013; }

.kr2-foot { width: 100%; max-width: 420px; padding: 0 16px; display: flex; flex-direction: column; align-items: center; gap: 8px; flex: none; }
.kr2-hint { margin: 0; font-size: 12px; color: #7a6440; text-align: center; }
.kr2-ask { width: 100%; display: flex; flex-direction: column; gap: 12px; opacity: .4; transition: opacity .4s; }
.kr2-ask.on { opacity: 1; }
.kr2-ask p { margin: 0; text-align: center; font: 500 14px/1.4 'Fira Sans', 'Space Grotesk', sans-serif; color: #2B2013; }
.kr2-btns { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.kr2-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 0; }
/* Dve tlačidlá vedľa seba: menšie písmo, inak „POKRAČOVAŤ“ pretečie (meranie 14. 12. na 390 aj 320 px). */
html body .kr2-btns .pk-b3 { min-height: 56px; padding: 12px 8px !important; font-size: 17px !important; white-space: nowrap; }
@media (max-height: 700px) { html body .kr2-btns .pk-b3 { min-height: 48px; font-size: 16px !important; } }
html.kb-open .kr2-head, html.kb-open .kr2-foot { display: none; }
`;
