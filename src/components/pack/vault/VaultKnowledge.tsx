// ════════════════════════════════════════════════════════════════════════════
// MOJE ZNALOSTI — štatistiky VAULTU po kliku na fotku v hlavičke AINUBISA (4. 10. 2026)
// ────────────────────────────────────────────────────────────────────────────
// Matej 4. 10.: *„ainubis stats po kliknutí na fotku — proste logika ako pri tripoch,
// kde budú štatistiky, obľúbené zvitky, prečítané, vypočuté, % atď. a vymyslíme aj odznaky"*.
// Meno: *„stats ok, alebo by sme to dali inak? knowledge? neviem"* ⇒ MOJE ZNALOSTI — to isté
// meno už nesie nákres zvitku v2 §3 (3. 10.), ktorý Matej odklepol, a polica „Uložené" doň patrí.
//
// Vzor = TRIPSTATS (`/pack/map/triplist?tab=stats`): hlavička identity → veľké čísla →
// postup po svetoch → odznaky → zoznamy. Šat AINUBISA (AI-PALUBA), vrstva ako článok
// zvitku (kôš 2, vlastná adresa `/pack/ainubis/knowledge`, lišta ostáva).
//
// Všetko sa RÁTA z `vault_reads` + `vault_requests` — žiadne číslo sa tu nepíše rukou.
// Menovatele (zvitky sveta) sú z registra rozpadu (`VAULT_WORLDS`), rovnako ako v hlavičke.
// ════════════════════════════════════════════════════════════════════════════
import { useEffect, useMemo, useRef, useState } from 'react';
import { PACK_R, PACK_SPACE, PACK_TEXT, PACK_HEAD, FONT_TITLE, FONT_UI, PROGRESS_CSS, MEDALLION_CSS, PACK_AVATAR } from '@/components/pack/packTheme';
import { AINUBIS, AI_GLASS, BRAIN_STATE, WORLD_TINT } from '@/components/pack/ainubisSkin';
import { BackButton } from '@/components/pack/BackButton';
import { PackTopRight } from '@/components/pack/PackLayout';
import { PackTopRow } from '@/components/pack/PackTopRow';
import { useIsMobile } from '@/hooks/use-mobile';
import { useT } from '@/i18n/LanguageContext';
import { CheckIc, LikeHeartIc, SaveIc } from '@/components/app/sysSwap';
import { APP_NEW } from '@/lib/packFlags';
import { PackPopup } from '@/components/pack/PackPopup';
import { SysIcon } from '@/components/pack/SysIcon';
import { svetImg } from '@/components/pack/ainubis/3d/zaklad';
import { kniznicaSvg } from '@/components/pack/ainubis/3d/kniznica';
import { VAULT_WORLDS } from './worlds';
import { VAULT_CIRCLES } from './circles';
import { VAULT_BADGES, VAULT_FAMILIES, VAULT_SEALS, WORLD_KEYS, WORLD_STEPS, familyImg, worldImg, sealDone, worldPct } from './vaultBadges';
import { useLearner } from './useLearner';
import { LearnerPanel, RANK_PANEL_CSS, RANK_BADGE_ON, L_MAX, learnerImg, learnerLvName, learnerNeed } from '@/components/pack/profile/rankBadge';
import { scrollThumb, type DemoScroll, type ReadRow, pickText, scrollLang, fmtSec, useReads, useMyRequests, useEventSums, useEarnedBadges } from './vaultScrolls';
import { sizedUrl } from '@/services/cloudinaryService';

type Lang = 'sk' | 'cs' | 'en';
const UI = {
  sk: {
    title: 'Moje znalosti', back: 'Späť', eyebrow: 'AINUBIS · PSÍ ROZUM',
    read: 'prečítaných zvitkov', listened: 'vypočutých podcastov', minutes: 'min počúvania',
    vault: 'celého psieho rozumu', worldsLit: 'svetov rozsvietených',
    worlds: 'Svety', circles: 'Otvorené okruhy', badges: 'Odznaky', more: 'ešte', got: 'Získaný',
    going: 'Rozpočúvané', liked: 'Obľúbené', saved: 'Uložené', mine: 'Moje príspevky',
    noneLiked: 'Srdiečko na zvitku ho pridá sem.', noneSaved: 'Hviezdička na zvitku ho odloží sem.',
    noneMine: 'Návrh zmeny alebo žiadosť o jazyk sa zapíše sem — aj s tým, ako ho AINUBIS posúdil.',
    noneGoing: '', soon: 'otvárame postupne', seals: 'Za 100 %', worldBadges: 'Svety', top: 'najvyšší stupeň',
    kinds: { lang: 'Žiadosť o jazyk', add: 'Nová znalosť', wrong: 'Chybné tvrdenie', own: 'Vlastný text' },
    status: { new: 'čaká na AINUBISA', accepted: 'prijaté', rejected: 'zamietnuté', done: 'hotové' },
    states: ['nevidené', 'videné', 'hotové'],
    total: 'Celkovo', sRead: 'zvitkov', sHeard: 'podcastov', sLit: 'svetov', sCircles: 'okruhov', readList: 'Prečítané zvitky', noneRead: 'Prečítaný zvitok sa ukáže tu.', pods: 'Podcasty', podsSub: 'vypočutých · {m} min', toLevel: 'ešte {n} do levelu {level}',
  },
  cs: {
    title: 'Moje znalosti', back: 'Zpět', eyebrow: 'AINUBIS · PSÍ ROZUM',
    read: 'přečtených svitků', listened: 'poslechnutých podcastů', minutes: 'min poslechu',
    vault: 'celého psího rozumu', worldsLit: 'rozsvícených světů',
    worlds: 'Světy', circles: 'Otevřené okruhy', badges: 'Odznaky', more: 'ještě', got: 'Získaný',
    going: 'Rozposlouchané', liked: 'Oblíbené', saved: 'Uložené', mine: 'Moje příspěvky',
    noneLiked: 'Srdíčko na svitku ho přidá sem.', noneSaved: 'Hvězdička na svitku ho odloží sem.',
    noneMine: 'Návrh změny nebo žádost o jazyk se zapíše sem — i s tím, jak ho AINUBIS posoudil.',
    noneGoing: '', soon: 'otevíráme postupně', seals: 'Za 100 %', worldBadges: 'Světy', top: 'nejvyšší stupeň',
    kinds: { lang: 'Žádost o jazyk', add: 'Nová znalost', wrong: 'Chybné tvrzení', own: 'Vlastní text' },
    status: { new: 'čeká na AINUBISE', accepted: 'přijato', rejected: 'zamítnuto', done: 'hotovo' },
    states: ['neviděné', 'viděné', 'hotové'],
    total: 'Celkem', sRead: 'svitků', sHeard: 'podcastů', sLit: 'světů', sCircles: 'okruhů', readList: 'Přečtené svitky', noneRead: 'Přečtený svitek se ukáže tady.', pods: 'Podcasty', podsSub: 'poslechnutých · {m} min', toLevel: 'ještě {n} do levelu {level}',
  },
  en: {
    title: 'My knowledge', back: 'Back', eyebrow: 'AINUBIS · DOG SENSE',
    read: 'scrolls read', listened: 'podcasts heard', minutes: 'min listened',
    vault: 'of all of Dog Sense', worldsLit: 'worlds lit',
    worlds: 'Worlds', circles: 'Open circles', badges: 'Badges', more: 'to go', got: 'Earned',
    going: 'Still listening', liked: 'Favourites', saved: 'Saved', mine: 'My contributions',
    noneLiked: 'A heart on a scroll adds it here.', noneSaved: 'A star on a scroll keeps it here.',
    noneMine: 'A suggested change or a language request lands here — with AINUBIS’s verdict.',
    noneGoing: '', soon: 'opening step by step', seals: 'At 100 %', worldBadges: 'Worlds', top: 'top tier',
    kinds: { lang: 'Language request', add: 'New knowledge', wrong: 'Wrong claim', own: 'Own text' },
    status: { new: 'waiting for AINUBIS', accepted: 'accepted', rejected: 'declined', done: 'done' },
    states: ['unseen', 'seen', 'done'],
    total: 'Overall', sRead: 'scrolls', sHeard: 'podcasts', sLit: 'worlds', sCircles: 'circles', readList: 'Scrolls read', noneRead: 'A scroll you finish shows up here.', pods: 'Podcasts', podsSub: 'heard · {m} min', toLevel: '{n} more to level {level}',
  },
};

/** APP_NEW: odznaky idú ako samolepky z `public/icons/sys/` (hárok AINUBIS 3D). */
const isDone = (r?: ReadRow) => !!(r && (r.read_at || r.listened_at));
/** Šírka výplne PROGRESU (recept `.pk-progress`) — podiel 0…1 na percentá. */
const fill = (part: number) => {
  const w = `${Math.round(Math.min(1, Math.max(0, part)) * 100)}%`;
  return { width: w };
};

export const KNOW_CSS = `
${PROGRESS_CSS}
${MEDALLION_CSS}
.vk .pk-progress{background:${AINUBIS.surface};}
.vk-head{display:flex;align-items:center;gap:${PACK_SPACE.lg}px;margin-top:${PACK_SPACE.md}px;}
.vk-head .pk-medallion{border-color:${AINUBIS.edgeStrong};background:${AINUBIS.faceBg};color:${AINUBIS.ctaA};
  font:600 ${PACK_TEXT.h2}px ${FONT_UI};}
.vk-head > div{display:flex;flex-direction:column;gap:${PACK_SPACE.xs}px;min-width:0;}
.vk-who{font-size:${PACK_TEXT.label}px;color:${AINUBIS.inkDim};}
/* VEĽKÉ ČÍSLA — ako svetové štatistiky v TRIPSTATS */
.vk-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${PACK_SPACE.sm}px;margin-top:${PACK_SPACE.xl}px;}
@media (min-width:768px){.vk-kpis{grid-template-columns:repeat(4,minmax(0,1fr));}}
.vk-kpi{padding:${PACK_SPACE.md}px;border-radius:${PACK_R.tile}px;${AI_GLASS}display:flex;flex-direction:column;gap:${PACK_SPACE.xs}px;}
.vk-kpi b{font:600 ${PACK_TEXT.h1}px/1 ${FONT_UI};color:${AINUBIS.ink};}
.vk-kpi b small{font-size:${PACK_TEXT.body}px;color:${AINUBIS.inkFaint};}
.vk-kpi span{font-size:${PACK_TEXT.label}px;line-height:1.35;color:${AINUBIS.inkDim};}
.vk-kpi i{font-style:normal;font-size:${PACK_TEXT.micro}px;color:${AINUBIS.inkFaint};}
.vk-kpi--read b{color:rgb(${BRAIN_STATE.read});}
/* SVETY */
.vk-world{display:grid;grid-template-columns:20px 1fr auto;align-items:center;gap:${PACK_SPACE.xs}px ${PACK_SPACE.md}px;padding:${PACK_SPACE.sm}px 0;}
.vk-world + .vk-world{border-top:1px solid ${AINUBIS.edge};}
.vk-world .zv-ic{width:20px;height:20px;margin:0;color:rgb(var(--vk-w));}
.vk-world em{font-style:normal;font-size:${PACK_TEXT.body}px;color:${AINUBIS.ink};}
.vk-world small{font-size:${PACK_TEXT.label}px;color:${AINUBIS.inkFaint};font-variant-numeric:tabular-nums;}
.vk-world .pk-progress{grid-column:2 / 4;}
.vk-world .pk-progress__fill{background:rgb(var(--vk-w));}
/* OKRUH — rad zŕn, jedno na zvitok (farby BRAIN_STATE ako v mozgu) */
.vk-circle{display:flex;flex-direction:column;gap:${PACK_SPACE.sm}px;padding:${PACK_SPACE.sm}px 0;}
.vk-circle header{display:flex;justify-content:space-between;gap:${PACK_SPACE.sm}px;font-size:${PACK_TEXT.body}px;color:${AINUBIS.ink};}
.vk-circle header small{font-size:${PACK_TEXT.label}px;color:${AINUBIS.inkFaint};}
.vk-dots{display:flex;flex-wrap:wrap;gap:${PACK_SPACE.sm}px;}
.vk-dot{width:28px;height:28px;border-radius:${PACK_R.pill}px;cursor:pointer;padding:0;display:inline-flex;align-items:center;justify-content:center;
  font:600 ${PACK_TEXT.micro}px ${FONT_UI};color:${AINUBIS.inkDim};background:transparent;border:1px solid ${AINUBIS.edge};}
.vk-dot[data-s="1"]{border-color:rgb(${BRAIN_STATE.seen});color:rgb(${BRAIN_STATE.seen});}
.vk-dot[data-s="2"]{background:rgb(${BRAIN_STATE.read});border-color:rgb(${BRAIN_STATE.read});color:${AINUBIS.bgDeep};}
/* ODZNAKY AINUBISA (10. 12. 2026) — radové v šesťuholníku (stupeň = zdobenie), svety na papyruse, pečate za 100 %.
   Obrázok nesie celý vzhľad; zamknutý = tlmený a sivý, nie iný tvar. */
.vk-fam{display:flex;flex-direction:column;gap:${PACK_SPACE.sm}px;}
.vk-frow{display:flex;align-items:center;gap:${PACK_SPACE.md}px;padding:${PACK_SPACE.sm}px ${PACK_SPACE.md}px;border-radius:${PACK_R.tile}px;background:${AINUBIS.surface};border:1px solid ${AINUBIS.edge};}
.vk-frow img{width:72px;height:72px;flex:none;}
.vk-frow div{flex:1;min-width:0;display:flex;flex-direction:column;gap:${PACK_SPACE.xs}px;}
.vk-frow b{font:600 ${PACK_TEXT.label}px ${FONT_UI};letter-spacing:${PACK_HEAD.card.letterSpacing};text-transform:uppercase;color:${AINUBIS.ink};}
.vk-frow small{font-size:${PACK_TEXT.micro}px;line-height:1.4;color:${AINUBIS.inkFaint};}
.vk-frow .pk-progress{height:4px;}
.vk-off{filter:grayscale(1) brightness(.7);opacity:.45;}
.vk-bsub{margin:${PACK_SPACE.md}px 0 ${PACK_SPACE.sm}px;font:500 ${PACK_TEXT.micro}px ${FONT_UI};letter-spacing:${PACK_HEAD.section.letterSpacing};text-transform:uppercase;color:${AINUBIS.inkFaint};}
.vk-wgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${PACK_SPACE.sm}px;}
@media (min-width:640px){.vk-wgrid{grid-template-columns:repeat(7,minmax(0,1fr));}}
.vk-w{display:flex;flex-direction:column;align-items:center;gap:${PACK_SPACE.xs}px;text-align:center;font-size:${PACK_TEXT.micro}px;color:${AINUBIS.inkFaint};}
.vk-w img{width:100%;max-width:80px;aspect-ratio:1;}
.vk-w.is-full img{filter:drop-shadow(0 0 8px rgba(var(--w),0.75));}
.vk-seals{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${PACK_SPACE.sm}px;}
.vk-seal{display:flex;flex-direction:column;align-items:center;gap:${PACK_SPACE.xs}px;text-align:center;}
.vk-seal img{width:100%;max-width:112px;aspect-ratio:1;}
.vk-seal b{font:600 ${PACK_TEXT.micro}px ${FONT_UI};text-transform:uppercase;letter-spacing:${PACK_HEAD.card.letterSpacing};color:${AINUBIS.inkDim};}
.vk-seal small{font-size:${PACK_TEXT.micro}px;color:${AINUBIS.inkFaint};}
/* ZOZNAM ZVITKOV — riadok s náhľadom 3:4 */
.vk-list{display:flex;flex-direction:column;}
.vk-row{display:flex;align-items:center;gap:${PACK_SPACE.md}px;padding:${PACK_SPACE.sm}px 0;cursor:pointer;background:none;border:0;
  border-bottom:1px solid ${AINUBIS.edge};text-align:left;color:${AINUBIS.ink};font-family:${FONT_UI};}
.vk-row:last-child{border-bottom:0;}
.vk-row img{flex:none;width:42px;aspect-ratio:3/4;object-fit:cover;border-radius:${PACK_R.field}px;}
.vk-row > span{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px;}
.vk-row em{font-style:normal;font-size:${PACK_TEXT.body}px;line-height:1.35;}
.vk-row small{font-size:${PACK_TEXT.label}px;color:${AINUBIS.inkFaint};}
.vk-row .vk-ok{flex:none;color:rgb(${BRAIN_STATE.read});}
.vk-row .pk-progress{height:4px;margin-top:${PACK_SPACE.xs}px;}
.vk-none{font-size:${PACK_TEXT.label}px;color:${AINUBIS.inkFaint};}
.vk-req{padding:${PACK_SPACE.sm}px 0;border-bottom:1px solid ${AINUBIS.edge};font-size:${PACK_TEXT.body}px;}
.vk-req:last-child{border-bottom:0;}
.vk-req small{display:block;font-size:${PACK_TEXT.label}px;color:${AINUBIS.inkFaint};}
.vk-req p{margin:${PACK_SPACE.xs}px 0 0;color:${AINUBIS.inkDim};}
.vk .zv-box h3{display:flex;align-items:center;gap:${PACK_SPACE.sm}px;}
.vk .zv-box h3 svg{flex:none;}
.vk-ucen{margin:0 0 ${PACK_SPACE.md}px;padding:${PACK_SPACE.md}px ${PACK_SPACE.lg}px;border-radius:${PACK_R.tile}px;
  background:radial-gradient(120% 100% at 0% 0%, #22306a 0%, #121a44 45%, #0a0d26 100%);border:1px solid ${AINUBIS.edgeStrong};}
`;

type KnowSheet = 'level' | 'read' | 'worlds' | 'circles' | 'going' | 'liked' | 'saved' | 'mine';

export function VaultKnowledge({ scrolls, lang, avatarUrl, dogUrl, avatarInitial, who, ownerName, worldName, onClose, onOpen }: {
  scrolls: DemoScroll[]; lang: string; avatarUrl: string | null; avatarInitial: string; who: string; ownerName: string;
  /** Fotka psa — nesie čiapku Učňa (Matej 23. 11.). Bez psa fotka človeka. */
  dogUrl?: string | null;
  /** Meno sveta z i18n (`pack.ainubis.world.<key>`) — to isté, čo píše mozog. */
  worldName: (key: string) => string;
  onClose: () => void; onOpen: (id: string) => void;
}) {
  const L = scrollLang(lang) as Lang;
  const u = UI[L];
  const isMobile = useIsMobile();
  const reads = useReads();
  const requests = useMyRequests();
  const ev = useEventSums();
  const earnedAt = useEarnedBadges();
  const veil = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const [sheet, setSheet] = useState<KnowSheet | null>(null);
  const learner = useLearner();
  const t = useT();
  const tx = (key: string, fallback: string) => { const v = t(key); return v === key ? fallback : v; };
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const s = useMemo(() => {
    const rows = Object.values(reads);
    const byId = new Map(scrolls.map((z) => [z.id, z]));
    const done = rows.filter(isDone);
    const listened = rows.filter((r) => r.listened_at);
    const sec = rows.reduce((a, r) => a + (r.listen_sec || 0), 0);
    const total = VAULT_WORLDS.reduce((a, w) => a + w.scrolls, 0);
    const doneBy = (key: string) => done.filter((r) => byId.get(r.scroll_id)?.world === key).length;
    const worlds = VAULT_WORLDS.map((w) => ({ w, n: doneBy(w.key) }));
    // otvorené okruhy = tie, ktoré už majú zvitky v DB
    const circles = new Map<string, DemoScroll[]>();
    for (const z of scrolls) circles.set(`${z.world}-${z.okruh}`, [...(circles.get(`${z.world}-${z.okruh}`) || []), z]);
    const going = rows
      .filter((r) => r.listen_sec > 0 && !r.listened_at && byId.get(r.scroll_id))
      .map((r) => {
        const z = byId.get(r.scroll_id)!;
        const pod = z.pod[r.listen_langs[r.listen_langs.length - 1]] || Object.values(z.pod)[0];
        return { z, r, pct: pod?.sec ? Math.min(100, Math.round((r.listen_sec / pod.sec) * 100)) : 0, len: pod?.sec || 0 };
      });
    const pick = (f: (r: ReadRow) => boolean) => rows.filter(f).sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
      .map((r) => byId.get(r.scroll_id)).filter(Boolean) as DemoScroll[];
    return {
      done: done.length, listened: listened.length, min: Math.round(sec / 60), total,
      pct: done.length ? Math.max(1, Math.round((done.length / total) * 100)) : 0,
      worlds, lit: worlds.filter((x) => x.n > 0).length, circles: [...circles.values()], going,
      liked: pick((r) => r.liked), saved: pick((r) => r.saved), readList: pick(isDone),
      circlesRead: [...circles.values()].filter((l) => l.some((z) => isDone(reads[z.id]))).length,
      // odznak raz získaný (earnedAt) ostáva, aj keď by ho dnešný stav už nedal
      ...(() => {
        const inp = { reads: rows, scrolls, requests, ev };
        const has = (id: string, ok: boolean) => ok || !!earnedAt[id];
        const fams = VAULT_FAMILIES.map((f) => {
          const v = f.have(inp);
          const tier = f.prahy.reduce((n, p, i) => (has(`${f.id}-${i + 1}`, v >= p) ? i + 1 : n), 0);
          return { f, v, tier, next: f.prahy[tier] as number | undefined, prev: tier ? f.prahy[tier - 1] : 0 };
        });
        const wb = WORLD_KEYS.map((k) => {
          const pct = worldPct(inp, k);
          const step = WORLD_STEPS.reduce((n, p, i) => (has(`svet-${k}-${i + 1}`, pct >= p) ? i + 1 : n), 0);
          return { k, pct, step };
        });
        const seals = VAULT_SEALS.map((d) => ({ d, got: has(d.id, sealDone(d, inp)) }));
        const got = VAULT_BADGES.filter((b) => earnedAt[b.id] || b.have(inp) >= b.goal).length;
        return { fams, wb, seals, badgesGot: got };
      })(),
    };
  }, [reads, scrolls, requests, ev, earnedAt]);

  const cName = (z: DemoScroll) => {
    const c = VAULT_CIRCLES[z.world]?.[z.okruh - 1];
    return c ? (L === 'en' ? c.en : c.sk) : z.circle;
  };
  const row = (z: DemoScroll, extra?: React.ReactNode) => {
    const r = reads[z.id];
    return (
      <button key={z.id} type="button" className="vk-row" onClick={() => onOpen(z.id)}>
        {z.img && <img {...scrollThumb(z.img)} alt="" loading="lazy" />}
        <span><em>{pickText(z, lang).t}</em><small>{cName(z)} · {z.n}/{z.total}</small>{extra}</span>
        {isDone(r) && <span className="vk-ok"><CheckIc size={16} /></span>}
      </button>
    );
  };
  const fmtDate = (d: string) => new Date(d).toLocaleDateString(L === 'cs' ? 'cs-CZ' : L === 'sk' ? 'sk-SK' : 'en-GB');

  const worldsBody = s.worlds.map(({ w, n }) => (
    <div key={w.key} className="vk-world" style={{ ['--vk-w' as string]: WORLD_TINT[w.key] || AINUBIS.cyanRGB }}>
      {APP_NEW
        ? <img src={svetImg(w.key)} alt="" />
        : <i className="zv-ic" aria-hidden style={{ WebkitMaskImage: `url(/icons/pack/${w.ic}.svg)`, maskImage: `url(/icons/pack/${w.ic}.svg)` }} />}
      <em>{worldName(w.key)}</em>
      <small>{n} / {w.scrolls}</small>
      <div className="pk-progress"><div className="pk-progress__fill" style={fill(n / Math.max(1, w.scrolls))} /></div>
    </div>
  ));
  const circlesBody = s.circles.map((list) => {
    const n = list.filter((z) => isDone(reads[z.id])).length;
    return (
      <div key={`${list[0].world}-${list[0].okruh}`} className="vk-circle">
        <header><span>{worldName(list[0].world)} · {cName(list[0])}</span><small>{n} / {list[0].total}</small></header>
        <div className="vk-dots">
          {list.map((z) => {
            const r = reads[z.id];
            const st = isDone(r) ? 2 : r?.seen_at ? 1 : 0;
            return <button key={z.id} type="button" className="vk-dot" data-s={st} title={`${pickText(z, lang).t} · ${u.states[st]}`}
              aria-label={`${pickText(z, lang).t} · ${u.states[st]}`} onClick={() => onOpen(z.id)}>{z.n}</button>;
          })}
        </div>
      </div>
    );
  });
  const badgesGot = s.badgesGot;
  const badgesAll = VAULT_BADGES.length;
  const badgesBody = (
    <>
      <div className="vk-fam">
        {s.fams.map(({ f, v, tier, next, prev }) => (
          <div key={f.id} className="vk-frow" title={f.how[L]}>
            <img src={familyImg(f.id, Math.max(1, tier))} alt="" className={tier ? undefined : 'vk-off'} loading="lazy" />
            <div>
              <b>{f.name[L]}</b>
              <small>{f.unit(v, L)}{next != null ? ` · ${u.more} ${f.unit(next - v, L)}` : ` · ${u.top}`} · {f.how[L]}</small>
              {next != null && <div className="pk-progress"><div className="pk-progress__fill" style={fill((v - prev) / (next - prev))} /></div>}
            </div>
          </div>
        ))}
      </div>
      <div className="vk-bsub">{u.worldBadges}</div>
      <div className="vk-wgrid">
        {s.wb.map(({ k, pct, step }) => (
          <div key={k} className={`vk-w${step === 4 ? ' is-full' : ''}`} style={{ ['--w' as string]: WORLD_TINT[k] }}>
            <img src={worldImg(k, Math.max(1, step))} alt="" className={step ? undefined : 'vk-off'} loading="lazy" />
            <span>{worldName(k)} · {pct} %</span>
          </div>
        ))}
      </div>
      <div className="vk-bsub">{u.seals}</div>
      <div className="vk-seals">
        {s.seals.map(({ d, got }) => (
          <div key={d.id} className="vk-seal" title={d.how[L]}>
            <img src={d.img} alt="" className={got ? undefined : 'vk-off'} loading="lazy" />
            <b>{d.name[L]}</b>
            <small>{got ? u.got : d.how[L]}</small>
          </div>
        ))}
      </div>
    </>
  );
  const goingBody = (
    <div className="vk-list">
      {s.going.map(({ z, r, pct, len }) => row(z, (
        <>
          <small>{fmtSec(Math.min(r.listen_sec, len))} / {fmtSec(len)} · {pct} %</small>
          <div className="pk-progress"><div className="pk-progress__fill" style={fill(pct / 100)} /></div>
        </>
      )))}
    </div>
  );
  const likedBody = s.liked.length ? <div className="vk-list">{s.liked.map((z) => row(z))}</div> : <p className="vk-none">{u.noneLiked}</p>;
  const savedBody = s.saved.length ? <div className="vk-list">{s.saved.map((z) => row(z))}</div> : <p className="vk-none">{u.noneSaved}</p>;
  const mineBody = requests.length ? requests.map((q) => {
    const z = scrolls.find((x) => x.id === q.scroll_id);
    return (
      <div key={q.id} className="vk-req">
        <div>
          <small>{u.kinds[q.kind]}{q.lang ? ` · ${q.lang.toUpperCase()}` : ''} · {fmtDate(q.created_at)}{APP_NEW ? '' : ` · ${u.status[q.status as keyof typeof u.status] || q.status}`}</small>
          {z && <b>{pickText(z, lang).t}</b>}
          {q.body && <p>{q.body}</p>}
        </div>
        {APP_NEW && <span className="vk-st" data-s={q.status}>{u.status[q.status as keyof typeof u.status] || q.status}</span>}
      </div>
    );
  }) : <p className="vk-none">{u.noneMine}</p>;

  /* APP_NEW: ťuk na level v AINUBISovi = stena postavená ako Tripstats (Matej 9. 11. 2026), v jeho šate. Ikonky z továrne sú zatiaľ dočasné. */
  if (APP_NEW) {
    const learnerName = tx('pack.rank.learner', 'Disciple');
    const need = learnerNeed(learner.read, learner.total, learner.level);
    const openLevel = () => setSheet('level');
    const libSvg = kniznicaSvg(s.worlds.map(({ w, n }) => n / Math.max(1, w.scrolls)));
    const sheets: Record<Exclude<KnowSheet, 'level'>, [string, React.ReactNode]> = {
      read: [u.readList, s.readList.length ? <div className="vk-list">{s.readList.map((z) => row(z))}</div> : <p className="vk-none">{u.noneRead}</p>],
      worlds: [u.worlds, worldsBody], circles: [u.circles, circlesBody],
      going: [u.pods, s.going.length ? goingBody : <p className="vk-none">{s.listened} {u.podsSub.replace('{m}', String(s.min))}</p>],
      liked: [u.liked, likedBody], saved: [u.saved, savedBody], mine: [u.mine, mineBody],
    };
    const tile = (key: Exclude<KnowSheet, 'level'>, ic: string, num: React.ReactNode, label: string, off = false) => (
      <button type="button" className="vkw-tile" disabled={off} onClick={() => setSheet(key)}>
        <SysIcon name={ic} size={56} />
        <span><b>{num}</b><small>{label}</small></span>
      </button>
    );
    return (
      <div className="zv-veil" ref={veil} role="dialog" aria-modal="true" aria-label={u.title}
        onScroll={(e) => topRef.current?.toggleAttribute('data-scrolled', e.currentTarget.scrollTop > 4)}>
        <div className="zv-bg" aria-hidden />
        {/* HORNÝ RAD = ten istý ako TRIPSTATS (Matej 11. 11. 2026): AINUBIS vľavo, šípka v strede, ikonky vpravo
            na osi ostatných obrazoviek. Lepí sa hore, čiaru dostane až pri rolovaní (`data-scrolled`, ainubis/3d/znalosti.ts). */}
        <div className="vkw-top" ref={topRef}>
          <PackTopRow backTone="ainubis" onBack={onClose} backLabel={u.back} />
        </div>
        <div className="zv-wrap pk-stage vk vkw">
          <div className="vkw-wall">
            {/* ČARODEJNÍCKA KNIŽNICA (Matej 11. 11. 2026) — sedem kníh = sedem svetov, rozčítaná svieti farbou sveta. */}
            <div className="vkw-sky vkw-lib" aria-hidden
              dangerouslySetInnerHTML={{ __html: libSvg }} />
            <div className="vkw-hud">
              <button type="button" className="vkw-hudb" onClick={openLevel} aria-label={learnerName}>
                {/* ČIAPKA UČŇA SEDÍ NA FOTKE PSA, BEZ ČÍSLA (Matej 23. 11. 2026: „čiapka pri učňovi pri mozgu zvitkoch dajme bez čísla
                    a ako keby nad fotku psa“). Číslo levelu nesie pás pod tým. */}
                <span className="vkw-avw">
                  {(dogUrl || avatarUrl) ? <img className="vkw-av" src={sizedUrl(dogUrl || avatarUrl, 160)} alt="" /> : <span className="vkw-av">{avatarInitial}</span>}
                  <img className="vkw-cap" src={learnerImg(Math.max(1, learner.level))} alt="" style={learner.level ? undefined : { opacity: 0.5 }} />
                </span>
                <span className="vkw-who"><b>{ownerName}</b><small>{learner.level ? learnerLvName(tx, learner.level) : learnerName}</small></span>
              </button>
            </div>
            <button type="button" className="vkw-xp" onClick={openLevel} aria-label={learnerName}>
              <span className="vkw-xpr">
                <span>{learner.level}</span>
                <span className="pk-progress"><span className="pk-progress__fill" style={fill(learner.pct / 100)} /></span>
                <span className="nx">{Math.min(L_MAX, learner.level + 1)}</span>
              </span>
              <span className="vkw-xpt">
                <span>{s.pct} % {u.vault}</span>
                {learner.level < L_MAX && <span>{u.toLevel.replace('{n}', String(need)).replace('{level}', String(learner.level + 1))}</span>}
              </span>
            </button>
          </div>
          {/* HORE TRI MIERY POSTUPU = ZVITKY · OKRUHY · SVETY (Matej 11. 11. 2026). Dlaždice pod nimi ich NEOPAKUJÚ —
              nesú to, čo s postupom robíš: počúvanie, srdiečka, odložené a vlastné príspevky. */}
          <div className="vkw-strip">
            <button type="button" onClick={() => setSheet('read')}><SysIcon name="zoznam" size={48} /><b>{s.done}</b><small>{u.sRead}</small></button>
            <button type="button" onClick={() => setSheet('circles')} disabled={!s.circles.length}><SysIcon name="kluc" size={48} /><b>{s.circlesRead}</b><small>{u.sCircles}</small></button>
            <button type="button" onClick={() => setSheet('worlds')}><SysIcon name="mozog" size={48} /><b>{s.lit}</b><small>{u.sLit}</small></button>
          </div>
          <div className="vkw-sec">{u.total}</div>
          <div className="vkw-grid">
            {tile('going', 'prehraj', s.listened, `${u.pods} · ${s.min} min`, !s.going.length && !s.listened)}
            {tile('liked', 'lajk', s.liked.length, u.liked)}
            {tile('saved', 'ulozit', s.saved.length, u.saved)}
            {tile('mine', 'ceruzka', requests.length, u.mine)}
          </div>
          <div className="vkw-sec">{u.badges}<em>{badgesGot} / {badgesAll}</em></div>
          {badgesBody}
        </div>
        {sheet === 'level' && (
          <PackPopup title={learner.level ? `${learnerLvName(tx, learner.level)} · ${learnerName} ${learner.level}` : learnerName} onClose={() => setSheet(null)} className="vkw-sheet vk" over>
            <style>{RANK_PANEL_CSS}</style>
            <div className="vk-ucen">
              <LearnerPanel read={learner.read} total={learner.total} floor={learner.floor} liked={s.liked.length} saved={s.saved.length} tx={tx} />
            </div>
          </PackPopup>
        )}
        {sheet && sheet !== 'level' && (
          <PackPopup title={sheets[sheet][0]} onClose={() => setSheet(null)} className="vkw-sheet vk" over>{sheets[sheet][1]}</PackPopup>
        )}
      </div>
    );
  }

  return (
    <div className="zv-veil" ref={veil} role="dialog" aria-modal="true" aria-label={u.title}>
      <div className="zv-bg" aria-hidden />
      {/* Mobil: `.zv-back` je skrytá, lepiaca hlavička je jediná cesta späť (Matej 8. 11. 2026: „nedá sa vrátiť, obsah je cez obraz"). */}
      {isMobile && (
        <div className="zv-bar">
          <BackButton tone="ainubis" onClick={onClose} label={u.back} />
          <PackTopRight last24h={null} total={null} layout="inline" />
        </div>
      )}
      <div className="zv-wrap pk-stage vk">
        <BackButton tone="ainubis" onClick={onClose} label={u.back} className="zv-back" />
        <header className="vk-head">
          <span className="pk-medallion pk-medallion--md" style={{ width: PACK_AVATAR.md, height: PACK_AVATAR.md }}>
            {avatarUrl ? <img src={sizedUrl(avatarUrl, 160)} alt="" /> : avatarInitial}
          </span>
          <div>
            <span className="zv-meta">{u.eyebrow}</span>
            <h1 className="zv-h">{u.title}</h1>
            {who && <span className="vk-who">{who}</span>}
          </div>
        </header>

        {/* UČEŇ (6. 11. 2026) — ten istý blok ako po ťuku na odznak v profile, bez odkazu „do VAULTu“ (sme v ňom). */}
        {RANK_BADGE_ON && (
          <div className="vk-ucen">
            <style>{RANK_PANEL_CSS}</style>
            <LearnerPanel read={learner.read} total={learner.total} floor={learner.floor} liked={s.liked.length} saved={s.saved.length} tx={tx} />
          </div>
        )}
        <div className="vk-kpis">
          <div className="vk-kpi vk-kpi--read"><b>{s.done}<small> / {s.total}</small></b><span>{u.read}</span></div>
          <div className="vk-kpi"><b>{s.listened}</b><span>{u.listened}</span><i>{s.min} {u.minutes}</i></div>
          <div className="vk-kpi"><b>{s.pct} %</b><span>{u.vault}</span></div>
          <div className="vk-kpi"><b>{s.lit}<small> / {VAULT_WORLDS.length}</small></b><span>{u.worldsLit}</span></div>
        </div>

        {s.circles.length > 0 && (
          <section className="zv-box">
            <h3 className="zv-sec">{u.circles}</h3>
            {circlesBody}
          </section>
        )}

        <section className="zv-box">
          <h3 className="zv-sec">{u.worlds}</h3>
          {worldsBody}
        </section>

        <section className="zv-box">
          <h3 className="zv-sec">{u.badges} · {badgesGot} / {badgesAll}</h3>
          {badgesBody}
        </section>

        {s.going.length > 0 && (
          <section className="zv-box">
            <h3 className="zv-sec">{u.going}</h3>
            {goingBody}
          </section>
        )}

        <section className="zv-box">
          <h3 className="zv-sec"><LikeHeartIc size={16} on />{u.liked} · {s.liked.length}</h3>
          {likedBody}
        </section>

        <section className="zv-box">
          <h3 className="zv-sec"><SaveIc size={16} filled />{u.saved} · {s.saved.length}</h3>
          {savedBody}
        </section>

        <section className="zv-box zv-box--you">
          <h3 className="zv-sec">{u.mine} · {requests.length}</h3>
          {mineBody}
        </section>
      </div>
    </div>
  );
}
