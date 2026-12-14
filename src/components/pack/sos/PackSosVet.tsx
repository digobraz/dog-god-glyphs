// SOS → VETERINÁRNA POHOTOVOSŤ `/pack/sos/pohotovost` (kôš 3). Matej 4.–5. 11. 2026.
// Zoznam je v balíku appky (`lib/vetEmergency.ts`), takže funguje aj bez signálu a nečaká na databázu.
// Poradie: kto má práve otvorené, podľa vzdialenosti. Zatvorené idú pod čiaru, nikdy nezmiznú.
import { useEffect, useMemo, useRef, useState } from 'react';
import { FONT_TITLE, PACK_BOX, PACK_R, PACK_SPACE, PACK_TEXT, PACK_THEME as T } from '@/components/pack/packTheme';
import { LAPIS } from '@/components/pack/navGoldSkin';
import { AINUBIS } from '@/components/pack/ainubisSkin';
import { driveTimes, type DriveTime } from '@/components/pack/addtrip/mapProxyClient';
import { BrandIcon } from '@/components/pack/BrandIcon';
import { MyLocIcon } from '@/components/pack/MyLocIcon';
import { SosTaskShell } from './SosTaskShell';
import { ClinicPawsLine, CLINIC_PAWS_CSS } from '@/components/geo/ClinicPawsLine';
import { useClinicStats } from '@/components/geo/clinicPosts';
import { clinicPath } from '@/lib/clinics';
import { useLang } from '@/i18n/LanguageContext';
import { intlLocale } from '@/i18n/bcp47';
import { FOUND_ON } from '@/lib/env';
import { SosCard, kmText, useBack, useSosHome, useSosT, type SosT } from './sosShared';
import { CITIES, VET_EMERGENCY, closesAt, distanceKm, isOpenAt, opensAt, telAt, vetNavUrl, type NavApp, type VetPlace } from '@/lib/vetEmergency';

// Klinika bez vlastnej fotky: zjavne vymyslená kresba (Matej 5. 11. 2026, nákres plany/nakresy/nakres-klinika-placeholder-2026-11-05).
const NO_PHOTO = '/vet/_bez-fotky.jpg';
// Výrez po klinikách: nápis na fotke nesmie vojsť pod pilulku s časom.
const PHOTO_ZOOM: Record<string, string> = { 'mypet-clinic-bratislava': 'vet-zoom' };
const FAR_KM = 40;
const OUT_KM = 150; // dál ako toto od najbližšej otvorenej (alebo mimo SK a Prahy) zoznam nemáme
const HOME_KM = 70;
const DRIVE_FIRST = 8; // koľko najbližších sa zráta hneď a zoradí podľa času; ostatné, až keď príde karta na obrazovku
// Logá v `public/nav-apps/` (ako TripGoPanel). Poradie = čo ľudia na Slovensku reálne otvárajú.
const NAV_APPS: { id: NavApp; name: string; logo: string }[] = [
  { id: 'google', name: 'Google Maps', logo: '/nav-apps/google.svg' },
  { id: 'waze', name: 'Waze', logo: '/nav-apps/waze.svg' },
  { id: 'mapy', name: 'Mapy.com', logo: '/nav-apps/mapy.svg' },
];
type Filter = 'near' | 'nonstop' | 'home';

const CSS = `
.vet-chips{display:flex;gap:${PACK_SPACE.sm}px;}
.vet-chip{all:unset;box-sizing:border-box;cursor:pointer;flex:1;min-height:44px;display:flex;align-items:center;justify-content:center;text-align:center;border-radius:${PACK_R.pill}px;border:1px solid ${T.cardEdge};font-size:${PACK_TEXT.label}px;font-weight:600;color:${T.inkWarm};}
.vet-chip.on{background:${LAPIS.grad};border-color:${LAPIS.edge};color:${LAPIS.ink};}
.vet-where{display:flex;align-items:center;gap:${PACK_SPACE.sm}px;}
.vet-where select{flex:1;min-height:44px;padding:0 ${PACK_SPACE.md}px;}
.vet-warn{margin:0;padding:${PACK_SPACE.md}px;border-radius:${PACK_R.tile}px;background:${T.sosRedSoft};border:1px solid ${T.sosRed};font-size:${PACK_TEXT.body}px;font-weight:500;color:${T.sosRedDark};}
.vet-sec{margin:${PACK_SPACE.sm}px 0 0;font-size:${PACK_TEXT.micro}px;font-weight:500;letter-spacing:.22em;text-transform:uppercase;color:${T.inkWarm};}
/* Karta (Matej 5. 11. 2026, nákres plany/nakresy/klinika-karta-2026-11-05, variant B): fotka vľavo sa rozplynie skôr, než začne text. */
.vet-list{display:grid;grid-template-columns:minmax(0,1fr);gap:${PACK_SPACE.md}px;}
.vet-row{overflow:hidden;display:flex;flex-direction:column;gap:${PACK_SPACE.md}px;padding:0 0 ${PACK_SPACE.md}px;}
.vet-band{position:relative;flex:1;min-height:172px;display:flex;}
.vet-row.off{opacity:.6;}
.vet-pic{all:unset;position:absolute;left:0;top:0;bottom:0;width:52%;overflow:hidden;cursor:pointer;
  -webkit-mask-image:linear-gradient(to right,black 40%,transparent 100%),linear-gradient(to bottom,black 78%,transparent 100%);mask-image:linear-gradient(to right,black 40%,transparent 100%),linear-gradient(to bottom,black 78%,transparent 100%);-webkit-mask-composite:source-in;mask-composite:intersect;}
.vet-pic img{display:block;width:100%;height:100%;object-fit:cover;}
.vet-pic .vet-zoom{transform:scale(1.35);transform-origin:center bottom;}
.vet-eta{position:absolute;left:${PACK_SPACE.sm}px;top:${PACK_SPACE.sm}px;display:inline-flex;align-items:center;min-height:24px;padding:${PACK_SPACE.xs}px ${PACK_SPACE.sm}px;border-radius:${PACK_R.pill}px;background:${AINUBIS.ctaGrad};color:${T.inkStrong};font-size:${PACK_TEXT.label}px;line-height:1.2;font-weight:600;white-space:nowrap;}
.vet-top{position:relative;flex:1;margin-left:48%;padding:${PACK_SPACE.md}px ${PACK_SPACE.md}px ${PACK_SPACE.md}px 0;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:${PACK_SPACE.xs}px;min-width:0;}
.vet-tap{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;gap:${PACK_SPACE.xs}px;}
.vet-tap b{font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.lead}px;line-height:1.25;letter-spacing:.02em;color:${T.inkStrong};} /* písmo: nadpis */
.vet-tap small{font-size:${PACK_TEXT.label}px;color:${T.inkWarm};}
.vet-pill{margin-top:${PACK_SPACE.xs}px;align-self:flex-start;display:inline-flex;align-items:center;min-height:24px;padding:${PACK_SPACE.xs}px ${PACK_SPACE.sm}px;line-height:1.2;border-radius:${PACK_R.pill}px;font-size:${PACK_TEXT.micro}px;font-weight:600;letter-spacing:.02em;background:${T.growGreen};color:#fff;}
.vet-pill--soft{background:${T.tileBg};border:1px solid ${T.cardEdge};color:${T.inkWarm};}
.vet-more a{color:inherit;text-decoration:underline;}
.vet-more{position:relative;margin:${PACK_SPACE.xs}px 0 0;font-size:${PACK_TEXT.label}px;line-height:1.5;color:${T.inkWarm};}
.vet-acts{position:relative;margin:0 ${PACK_SPACE.md}px;display:grid;grid-template-columns:1fr 1fr;gap:${PACK_SPACE.sm}px;}
.vet-acts a,.vet-nav a{text-decoration:none;}
.vet-acts.one{grid-template-columns:1fr;}
.vet-acts .sos-cta{font-size:${PACK_TEXT.body}px;}
.vet-nav{position:relative;margin:0 ${PACK_SPACE.md}px;display:grid;grid-template-columns:repeat(3,1fr);gap:${PACK_SPACE.sm}px;}
.vet-nav a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${PACK_SPACE.xs}px;min-height:56px;padding:${PACK_SPACE.sm}px;border-radius:${PACK_R.field}px;border:1.5px solid ${T.cardEdge};background:${T.tileBg};font-size:${PACK_TEXT.micro}px;font-weight:600;color:${T.inkStrong};text-align:center;}
.vet-nav img{width:24px;height:24px;display:block;}
.vet-g,.vet-web{align-self:flex-start;cursor:pointer;font-size:${PACK_TEXT.label}px;line-height:1.35;color:${T.inkWarm};text-decoration:underline;white-space:nowrap;}
.vet-g{display:inline-flex;align-items:center;gap:${PACK_SPACE.xs}px;font-weight:600;color:${T.inkStrong};}
.vet-g img{display:block;width:14px;height:14px;}
.vet-src{margin:0;text-align:center;font-size:${PACK_TEXT.micro}px;line-height:1.5;color:${T.inkWarm};}
/* PC: dve karty vedľa seba, väčšie písmo (Matej 5. 11. 2026). */
@media (min-width:768px){
  .vet-list{grid-template-columns:repeat(2,minmax(0,1fr));gap:${PACK_SPACE.lg}px;}
  .vet-band{min-height:216px;}
  .vet-top{gap:${PACK_SPACE.sm}px;}
  .vet-tap b{font-size:${PACK_TEXT.h2}px;}
  .vet-tap small,.vet-g,.vet-web,.vet-more{font-size:${PACK_TEXT.body}px;}
  .vet-g img{width:16px;height:16px;}
  .vet-pill{font-size:${PACK_TEXT.label}px;min-height:32px;padding:${PACK_SPACE.xs}px ${PACK_SPACE.md}px;}
  .vet-eta{font-size:${PACK_TEXT.body}px;min-height:32px;padding:${PACK_SPACE.xs}px ${PACK_SPACE.md}px;}
  .vet-acts .sos-cta{min-height:56px;}
}
`;

/** „729 recenzií“ a dátum opisu podľa jazyka rozhrania; číslo stojí pri logu Google. */
function reviewsLabel(g: NonNullable<VetPlace['google']>, s: SosT, loc: string): string {
  const cat = new Intl.PluralRules(loc).select(g.count);
  const key = cat === 'one' ? 'pack.sos.er.gRevOne' : cat === 'few' ? 'pack.sos.er.gRevFew' : 'pack.sos.er.gRevMany';
  return s(key, { count: g.count.toLocaleString(loc) });
}
function googleDate(g: NonNullable<VetPlace['google']>, loc: string): string {
  const [y, m, d] = g.at.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(loc, { day: 'numeric', month: /^(sk|cs)/.test(loc) ? 'numeric' : 'short', timeZone: 'UTC' });
}
/** „8 km · 12 min“, s ≈ ak nemáme presný bod kliniky, len adresu alebo mesto. */
function etaLabel(d: DriveTime, exact: boolean | undefined, loc: string): string {
  const dist = kmText(d.lengthM / 1000, loc);
  const min = Math.max(1, Math.round(d.durationS / 60));
  const time = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
  return `${exact ? '' : '≈ '}${dist} km · ${time}`;
}
/** Bez siete sa fotka kliniky nestiahne: rozbitý obrázok sa schová, karta ostane čitateľná. */
const hideBroken = (e: { currentTarget: HTMLImageElement }) => { e.currentTarget.style.visibility = 'hidden'; };
const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, '');

function hoursLabel(p: VetPlace, s: SosT, now: Date): string {
  if (p.clientsOnly) return s('pack.sos.er.clientsOnly');
  if (p.home) return s(p.hours === 'nonstop' ? 'pack.sos.er.homeNonstop' : 'pack.sos.er.home');
  if (p.hours === 'onsite') return s('pack.sos.er.onsite');
  if (p.hours === 'call') return s('pack.sos.er.call');
  if (p.hours === 'nonstop') return s('pack.sos.er.nonstop');
  if (p.hours === 'ask') return s('pack.sos.er.ask');
  const [from, to] = p.hours;
  // Cez polnoc ukáž celý rozsah: cez deň by „Do 7:00" pri zatvorenej pohotovosti mýlilo.
  if (to > 24) return `${from}:00–${to - 24}:00`;
  // Zatvorená: človek potrebuje vedieť, kedy otvoria, nie kedy dnes zavreli.
  return isOpenAt(p, now)
    ? s('pack.sos.er.until', { time: `${closesAt(p, now)}:00` })
    : s('pack.sos.er.from', { time: `${opensAt(p, now)}:00` });
}

export default function PackSosVet() {
  const s = useSosT();
  const { lang } = useLang();
  const loc = intlLocale(lang);
  const onBack = useBack(useSosHome());   // odhlásený sa nevracia na prihlásenie, ale do SOS rozcestníka
  const stats = useClinicStats(); // packy Dogypťanov: jedno volanie pre všetky karty
  const [gps, setGps] = useState<[number, number] | null>(null);
  // wait = čakáme na GPS · denied = zamietnuté (nepýtame sa znova) · fail = timeout / bez signálu (tlačidlo ostáva)
  const [gpsState, setGpsState] = useState<'wait' | 'ok' | 'denied' | 'fail'>('wait');
  const [city, setCity] = useState<string>(''); // '' = GPS, ak ju máme; inak nič (poloha neznáma)
  const [filter, setFilter] = useState<Filter>('near');
  const [open, setOpen] = useState<string | null>(null);
  const [navOpen, setNavOpen] = useState<string | null>(null); // riadok, ktorému je rozbalený výber navigácie

  const locate = () => {
    if (!navigator.geolocation) { setGpsState('fail'); return; }
    setGpsState('wait');
    navigator.geolocation.getCurrentPosition(
      (p) => { setGps([p.coords.latitude, p.coords.longitude]); setGpsState('ok'); setCity(''); },
      (e) => setGpsState(e.code === 1 ? 'denied' : 'fail'),
      { timeout: 10000, maximumAge: 300000 },
    );
  };
  // Núdza: pýtame sa rovno, bez medzikroku. Odmietnutie nič neblokuje, nastúpi výber mesta.
  useEffect(() => { if (navigator.geolocation) locate(); else setGpsState('fail'); }, []);

  // Bez GPS a bez mesta polohu NEMÁME: nerátame od Bratislavy.
  const me = useMemo<[number, number] | null>(
    () => (city ? CITIES.find((c) => c.name === city)?.at ?? null : gps),
    [gps, city],
  );
  // Žiadna klinika zo zoznamu do 150 km (New York, Londýn, 6 572 km od pražskej mobilnej služby): nie „najbližšia“, ale veta a rada.
  // Zoznam SK kliník ostáva pod tým zbalený. Nezávisí od otvorenia, meria sa najbližšia ktorákoľvek.
  const noCover = useMemo(() => !!me && !VET_EMERGENCY.some((p) => distanceKm(me, p.at) <= OUT_KM), [me]);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => { setShowAll(false); }, [me]);
  // Obrazovka môže ležať otvorená celú noc: hodiny sa prepočítajú aj bez ťuku.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(tick);
  }, []);

  // DOVOLAL SI SA? (14. 12. 2026, FOUND_ON, nákres obrazovka 11): po ťuku na ZAVOLAŤ sa pri návrate do appky spýtame; pri NIE ide ďalšia otvorená klinika.
  // Návrat = stránka sa vrátila z pozadia (volanie otvorí telefón); na počítači, kde sa stránka neskryje, otázka príde po 4 s.
  const [called, setCalled] = useState<string | null>(null);
  const [callAsk, setCallAsk] = useState(false);
  const [noAnswer, setNoAnswer] = useState(false);
  useEffect(() => {
    if (!FOUND_ON || !called) return;
    let hid = document.visibilityState === 'hidden';
    const onVis = () => { if (document.visibilityState === 'hidden') hid = true; else if (hid) setCallAsk(true); };
    document.addEventListener('visibilitychange', onVis);
    const tm = window.setTimeout(() => setCallAsk(true), 4000);
    return () => { document.removeEventListener('visibilitychange', onVis); window.clearTimeout(tm); };
  }, [called]);
  const startCall = (id: string) => { if (!FOUND_ON) return; setCalled(id); setCallAsk(false); setNoAnswer(false); };

  // Km a čas autom. `drive` sa dopĺňa, poradie určí len prvá dávka (`rank`), aby karty neskákali pri rolovaní.
  const [drive, setDrive] = useState<Record<string, DriveTime>>({});
  const [rank, setRank] = useState<Record<string, number>>({});
  const asked = useRef(new Set<string>());
  const fetchDrive = async (from: [number, number], places: VetPlace[], ranked: boolean) => {
    const res = await driveTimes(from, places.map((p) => p.at));
    if (meRef.current !== from) return;
    const got = Object.fromEntries(places.flatMap((p, i) => (res[i] ? [[p.id, res[i]!]] : [])));
    setDrive((d) => ({ ...d, ...got }));
    if (ranked) setRank(Object.fromEntries(Object.entries(got).map(([id, v]) => [id, v.durationS])));
  };
  const meRef = useRef(me);
  meRef.current = me;
  useEffect(() => {
    setDrive({}); setRank({}); asked.current = new Set();
    if (!me || noCover) return;   // 6 000 km trasu nepýtame
    const near = VET_EMERGENCY
      .filter((p) => vetNavUrl('google', p) !== null && !p.home && distanceKm(me, p.at) <= OUT_KM)
      .sort((a, b) => Number(isOpenAt(b, new Date())) - Number(isOpenAt(a, new Date())) || distanceKm(me, a.at) - distanceKm(me, b.at))
      .slice(0, DRIVE_FIRST);
    near.forEach((p) => asked.current.add(p.id));
    void fetchDrive(me, near, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, noCover]);

  const rows = useMemo(() => {
    const all = VET_EMERGENCY.map((p) => {
      const air = me ? distanceKm(me, p.at) : null;
      return { p, km: air === null ? null : Math.round(air), air, on: isOpenAt(p, now) };
    });
    const picked = filter === 'home' ? all.filter((r) => r.p.home && (r.km === null || r.km <= HOME_KM))
      : filter === 'nonstop' ? all.filter((r) => typeof r.p.hours === 'string' && r.p.hours !== 'ask')
        : all;
    return picked.sort((a, b) => Number(!!a.p.clientsOnly) - Number(!!b.p.clientsOnly) || (rank[a.p.id] ?? Infinity) - (rank[b.p.id] ?? Infinity) || (a.km ?? 0) - (b.km ?? 0));
  }, [me, filter, now, rank]);
  // Kliniky ďalej než 150 km sa nikdy neukazujú ako „najbližšie“: ostávajú pod zbaleným prepínačom (bez polohy sa ukazuje všetko ako doteraz).
  const near = rows.filter((r) => r.km === null || r.km <= OUT_KM);
  const far = me ? rows.filter((r) => r.km !== null && r.km > OUT_KM) : [];
  const on = near.filter((r) => r.on);
  const off = near.filter((r) => !r.on);

  // Ostatné kliniky: čas sa zráta, až keď karta príde na obrazovku.
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!me || !listRef.current || typeof IntersectionObserver === 'undefined') return;
    let wait: number | undefined;
    const queue: VetPlace[] = [];
    const io = new IntersectionObserver((seen) => {
      for (const e of seen) {
        const id = (e.target as HTMLElement).dataset.vet;
        const p = VET_EMERGENCY.find((x) => x.id === id);
        if (!e.isIntersecting || !p || asked.current.has(p.id) || p.home || vetNavUrl('google', p) === null) continue;
        asked.current.add(p.id);
        queue.push(p);
      }
      window.clearTimeout(wait);
      wait = window.setTimeout(() => { if (queue.length) void fetchDrive(me, queue.splice(0), false); }, 300);
    }, { rootMargin: '200px' });
    listRef.current.querySelectorAll('[data-vet]').forEach((el) => io.observe(el));
    return () => { io.disconnect(); window.clearTimeout(wait); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, rows]);

  const row = ({ p, km, air, on: isOn }: (typeof rows)[number]) => {
    const canNav = vetNavUrl('google', p) !== null;
    return (
    <div key={p.id} data-vet={p.id} className={`vet-row${isOn ? '' : ' off'}`} style={{ ...PACK_BOX.subblock }}>
      <div className="vet-band">
        <button type="button" className="vet-pic" tabIndex={-1} aria-hidden="true" onClick={() => setOpen(open === p.id ? null : p.id)}>
          <img className={PHOTO_ZOOM[p.id]} src={p.photo?.src ?? NO_PHOTO} alt="" loading="lazy" decoding="async" onError={hideBroken} />
        </button>
        {!p.home && canNav && (drive[p.id] || km !== null) && (
          <span className="vet-eta">{drive[p.id] ? etaLabel(drive[p.id], p.exact, loc) : s('pack.sos.er.airKm', { km: kmText(air as number, loc) })}</span>
        )}
        <div className="vet-top">
          <button type="button" className="vet-tap" onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>
            <b>{p.name}</b>
            <small>{p.home && km !== null ? `${p.place} · ${km} km` : p.place}</small>
          </button>
          {p.google && (
            <a className="vet-g" href={p.google.url} target="_blank" rel="noopener noreferrer">
              {p.google.rating.toLocaleString(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              <img src="/nav-apps/google-g.svg" alt="Google" onError={hideBroken} />
              · {reviewsLabel(p.google, s, loc)}
            </a>
          )}
          <ClinicPawsLine cid={p.id} stat={stats[p.id]} s={s} loc={loc} />
          <a className="vet-web" href={p.web} target="_blank" rel="noopener noreferrer">{hostOf(p.web)}</a>
          <span className={`vet-pill${p.clientsOnly || typeof p.hours !== 'string' || p.hours === 'ask' ? ' vet-pill--soft' : ''}`}>{hoursLabel(p, s, now)}</span>
          {open === p.id && (
            <p className="vet-more">
              {p.address}
              {p.fee && <><br />{s('pack.sos.er.fee', { fee: p.fee })}</>}
              {p.note && <><br />{s(p.note)}</>}
              {p.google && <><br />{s('pack.sos.er.gAt', { date: googleDate(p.google, loc) })}</>}
              {p.photo && <><br /><a href={p.photo.source} target="_blank" rel="noopener noreferrer">{s('pack.sos.er.photoFrom', { site: hostOf(p.photo.source) })}</a></>}
            </p>
          )}
        </div>
      </div>
      {/* Volanie = hlavná akcia, plný lapis na každej karte (Matej 5. 11. 2026), navigácia druhá (ghost). Bez použiteľnej polohy ani adresy (výjazdy) zostáva samo volanie. */}
      <div className={`vet-acts${canNav ? '' : ' one'}`}>
        <a className="sos-cta sos-cta--sm" href={`tel:${telAt(p, now).replace(/\s/g, '')}`} onClick={() => startCall(p.id)}>{s('pack.sos.er.callBtn')}</a>
        {canNav && (
          <button type="button" className="sos-cta sos-cta--sm sos-cta--ghost" aria-expanded={navOpen === p.id} onClick={() => setNavOpen(navOpen === p.id ? null : p.id)}>{s('pack.sos.er.navBtn')}</button>
        )}
      </div>
      {canNav && navOpen === p.id && (
        <div className="vet-nav" role="group" aria-label={s('pack.sos.er.navOpen')}>
          {NAV_APPS.map((a) => (
            <a key={a.id} href={vetNavUrl(a.id, p)!} target="_blank" rel="noopener noreferrer" onClick={() => setNavOpen(null)}>
              <img src={a.logo} alt="" aria-hidden="true" />{a.name}
            </a>
          ))}
        </div>
      )}
    </div>
    );
  };

  return (
    <SosTaskShell onBack={onBack} backLabel={s('pack.sos.back')} wide>
      <style>{CSS}</style>
      <style>{CLINIC_PAWS_CSS}</style>
      <h1 className="sos-h2">{s('pack.sos.er.title')}</h1>
      {FOUND_ON && called && callAsk && (
        <SosCard>
          {!noAnswer && <h2 className="sos-eyebrow">{s('pack.sos.found.vet.ask')}</h2>}
          {!noAnswer ? (
            <div className="sos-two">
              <button type="button" className="sos-cta sos-cta--green" onClick={() => { setCalled(null); setCallAsk(false); }}>{s('pack.sos.found.vet.yes')}</button>
              <button type="button" className="sos-cta sos-cta--tint" onClick={() => setNoAnswer(true)}>{s('pack.sos.found.vet.no')}</button>
            </div>
          ) : (() => {
            const next = on.find((r) => r.p.id !== called && !r.p.clientsOnly && !r.p.home);
            // ten istý zdroj vzdialenosti ako zoznam pod tým: cesta autom, ak ju máme, inak vzdušnou čiarou
            const nextKm = (r: NonNullable<typeof next>) => (drive[r.p.id] ? kmText(drive[r.p.id].lengthM / 1000, loc) : r.air !== null ? kmText(r.air, loc) : '');
            return next ? (
              <>
                <h2 className="sos-eyebrow">{s('pack.sos.found.vet.tryNext')}</h2>
                <p className="sos-p"><b>{s('pack.sos.found.vet.next', { name: next.p.name, km: nextKm(next) })}</b></p>
                <a className="sos-cta" href={`tel:${telAt(next.p, now).replace(/\s/g, '')}`} onClick={() => { setCalled(next.p.id); setCallAsk(false); setNoAnswer(false); }}>{s('pack.sos.er.callBtn')}</a>
              </>
            ) : (
              <>
                <h2 className="sos-eyebrow">{s('pack.sos.found.vet.ask')}</h2>
                <p className="sos-p">{s('pack.sos.found.vet.none')}</p>
                <a className="sos-cta sos-cta--red" href="tel:112">112</a>
              </>
            );
          })()}
        </SosCard>
      )}
      <div className="vet-chips">
        {([['near', 'pack.sos.er.near'], ['nonstop', 'pack.sos.er.nonstopChip'], ['home', 'pack.sos.er.homeChip']] as const).map(([k, l]) => (
          <button key={k} type="button" className={`vet-chip${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{s(l)}</button>
        ))}
      </div>
      <div className="vet-where">
        <BrandIcon name="locate" size={24} tint="gold" />
        <select className="pf-field" value={city} onChange={(e) => setCity(e.target.value)} aria-label={s('pack.sos.er.where')}>
          {gps ? <option value="">{s('pack.sos.er.myLoc')}</option> : <option value="" disabled>{s('pack.sos.er.where')}</option>}
          {CITIES.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
        </select>
        {!gps && gpsState !== 'denied' && <button type="button" className="sos-cta sos-cta--sm sos-cta--ghost" style={{ width: 'auto' }} onClick={locate} disabled={gpsState === 'wait'}><MyLocIcon size={24} />{s('pack.sos.er.gps')}</button>}
      </div>
      {!me && gpsState === 'wait' && <p className="vet-more">{s('pack.sos.er.locating')}</p>}
      {!me && gpsState === 'fail' && <p className="vet-more">{s('pack.sos.er.gpsFail')}</p>}
      {!me && gpsState !== 'wait' && <p className="vet-more">{s('pack.sos.er.pick')}</p>}
      {noCover && me && (
        <>
          <p className="vet-warn">{s('pack.sos.er.noCover')}</p>
          <p className="vet-more">{s('pack.sos.er.noCoverAdvice')}</p>
          <a className="sos-cta" href={`https://mapy.com/en/zakladni?q=${encodeURIComponent(s('pack.sos.er.mapQuery'))}&x=${me[1]}&y=${me[0]}&z=13`} target="_blank" rel="noopener noreferrer">{s('pack.sos.er.mapSearch')}</a>
          <a className="sos-cta sos-cta--red" href="tel:112">{s('pack.sos.hub.call112')}</a>
        </>
      )}
      {!noCover && filter !== 'home' && on[0] && on[0].km !== null && on[0].km > FAR_KM && <p className="vet-warn">{drive[on[0].p.id] ? s('pack.sos.er.far', { km: Math.round(drive[on[0].p.id].lengthM / 1000) }) : s('pack.sos.er.farAir', { km: on[0].km })}</p>}
      {filter === 'home' && me && rows.length === 0 && <p className="vet-warn">{s('pack.sos.er.noHome')}</p>}
      <div ref={listRef} style={{ display: 'contents' }}>
        {on.length > 0 && <div className="vet-list">{on.map((r) => row(r))}</div>}
        {off.length > 0 && <h2 className="vet-sec">{s('pack.sos.er.closed')}</h2>}
        {off.length > 0 && <div className="vet-list">{off.map((r) => row(r))}</div>}
        {far.length > 0 && (
          <button type="button" className="sos-cta sos-cta--ghost sos-cta--sm" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>{s(showAll ? 'pack.sos.er.hideSk' : noCover ? 'pack.sos.er.showSk' : 'pack.sos.er.showFar')}</button>
        )}
        {showAll && far.length > 0 && <div className="vet-list">{far.map((r) => row(r))}</div>}
      </div>
      <p className="vet-src">{s('pack.sos.er.source')}</p>
    </SosTaskShell>
  );
}
