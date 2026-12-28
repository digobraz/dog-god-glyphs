// SOS → NAŠIEL SOM PSA — tok nálezcu (14. 12. 2026, nákres plany/nakresy/nasiel-som-psa-2026-12-13, obrazovky 1 až 10 + 13).
// JEDEN tok pre dva povrchy: `/pack/sos/nasiel` (appka, kôš 3 · ROBÍM ÚLOHU, `SosTaskShell`) a verejná `/nasiel-som-psa` (web bez prihlásenia).
// Poloha → fotka (červená lišta 112 hneď) → čo vidíš → toto nerob → [zranený: 112 + najbližšia pohotovosť] → zhoda s pátraniami do 15 km
// (prázdna sa preskočí) → „To je on“ (číslo majiteľa cez `lostPhone`, videnie cez `lost-sighting`) alebo „Žiadny“ → ako ho dostať domov
// (zverejnenie nálezu = `found-dog`, čip, obec + obecný rozhlas, útulok) → podarilo sa? → ďakujeme.
// 🔴 Každý prvok má oporu v appke (Matej 13. 12.): `PickMap` z PackSosNew, `CallPopup` a `postSighting` zo sosActions, `sos-*` triedy zo sosShared,
//    pohotovosti z `lib/vetEmergency`, kontakty z `sosContactsNear`. Žiadna nová ikonka ani nový tvar bloku.
// Dlhé veci (kontakt nálezcu) sa neukladajú v prehliadači: kto obnoví stránku, začne odznova (nález je už na serveri, ak ho zverejnil).
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '@/i18n/LanguageContext';
import { intlLocale } from '@/i18n/bcp47';
import { MAPY_API_KEY, MAPY_BASE } from '@/lib/env';
import { countryCentroid, countryISO3 } from '@/lib/countryGeo';
import { distanceKm, isOpenAt, telAt, vetNavUrl, VET_EMERGENCY, type VetPlace } from '@/lib/vetEmergency';
import { sosInvalidate } from '@/components/pack/sosKit';
import { foundClose, foundDeclare, foundEmail, foundErrorCode, foundMatchLost, type FoundDeclared, type FoundMatchRow, type FoundPuppy, type FoundSeen } from '@/lib/found';
import { sosContactsNear, type SosContact } from '@/lib/sos';
import { openAinubis } from '@/lib/ainubisBus';
import { uploadFoundPhoto, sizedUrl } from '@/services/cloudinaryService';
import { PickMap } from '../PackSosNew';
import { toWebp } from '../danger/PackDangerReport';
import { MapAttribution, MAP_ATTR_CSS } from '@/components/pack/mapAttribution';
import { MyLocIcon } from '@/components/pack/MyLocIcon';
import { PACK_THEME as T, PACK_BOX, PACK_R, PACK_SPACE as S, PAGE_AIR, PACK_TEXT, BRAND_GOLD_BTN, PILL_CSS, PROGRESS_CSS, PHOTO_CSS } from '@/components/pack/packTheme';
import { SMALL_P3D_CSS, SP_PAPER, SmallTop } from '@/components/legal/smallPageKit';
import { Seo } from '@/components/Seo';
import { SosCard, SosStyles, colorWord, kmText, useBreedLabel, useSosAuth, useSosT, type SosT } from '../sosShared';
import { SosTaskShell } from '../SosTaskShell';
import { CallPopup, postSighting } from '../sosActions';
import { SosAvatarNone } from '../sosNoPhoto';
import { SafeCard } from './FoundSafe';

type Step = 'loc' | 'photo' | 'seen' | 'dont' | 'hurt' | 'match' | 'owner' | 'home' | 'ok' | 'thanks';
const PROG: Partial<Record<Step, number>> = { loc: 1, photo: 2, seen: 3, match: 4 };
const SK_CENTER: [number, number] = [48.7, 19.7];
const EUROPE = { lat: [34, 72], lng: [-25, 45] } as const;
const inEurope = (p: [number, number]) => p[0] >= EUROPE.lat[0] && p[0] <= EUROPE.lat[1] && p[1] >= EUROPE.lng[0] && p[1] <= EUROPE.lng[1];
/** Šírka výplne PROGRESU (recept `.pk-progress`) — ten istý pomocník ako v PackSosPlan. */
const fillW = (pct: number) => {
  const w = `${Math.min(100, Math.max(0, pct))}%`;
  return { display: 'block', width: w };
};
const SEEN: FoundSeen[] = ['hurt', 'road', 'tag', 'scared', 'ok'];
const PUPPY: FoundPuppy[] = ['yes', 'no', 'unknown'];

const CSS = `${PILL_CSS}${PROGRESS_CSS}${PHOTO_CSS}
.fnd-map{position:relative;width:100%;height:320px;border-radius:${PACK_R.tile}px;overflow:hidden;border:1px solid ${T.border};}
.fnd-map .sosn-canvas{position:absolute;inset:0;cursor:crosshair;}
.fnd-photo{display:flex;align-items:center;justify-content:center;min-height:220px;}
.fnd-photo img{max-height:320px;}
.fnd-ol{display:flex;flex-direction:column;gap:${S.md}px;margin:0;padding:0;list-style:none;counter-reset:fnd;}
.fnd-ol li{display:grid;grid-template-columns:${S.xl + S.xs}px minmax(0,1fr);gap:${S.md}px;font-size:${PACK_TEXT.body}px;line-height:1.45;color:${T.inkStrong};counter-increment:fnd;overflow-wrap:anywhere;}
/* Číslo v krúžku: biela na červenej (rovnako ako .aid-step v PackSosAid), zlato s tmavým atramentom pri „Toto urob“ / krokoch domov. */
.fnd-ol li::before{content:counter(fnd);width:${S.xl + S.xs}px;height:${S.xl + S.xs}px;border-radius:${PACK_R.pill}px;background:${T.sosRed};color:#fff;font-weight:600;display:flex;align-items:center;justify-content:center;}
.fnd-ol.ok li::before{background:${BRAND_GOLD_BTN.grad};color:${BRAND_GOLD_BTN.ink};}
.fnd-ol b{display:block;font-weight:600;}
.fnd-ol small{display:block;margin-top:${S.xs}px;font-size:${PACK_TEXT.label}px;color:${T.inkWarm};}
/* Kruh psa v riadku: ten istý recept ako v SosButton (trieda sos-ph), ktorý na webe bez SosButtonu nie je načítaný. */
.sos-ph{flex:none;width:${S.xxl + S.md}px;height:${S.xxl + S.md}px;border-radius:${PACK_R.pill}px;border:2px solid ${T.sosRed};background:${T.tileBg} center/cover no-repeat;}
.sos-ph--none{display:flex;align-items:center;justify-content:center;overflow:hidden;}
.sos-ph--none img{width:68%;height:68%;object-fit:contain;display:block;opacity:.85;}
.fnd-fields{display:grid;gap:${S.sm}px;}
.fnd-vet{display:flex;flex-direction:column;gap:${S.xs}px;}
${MAP_ATTR_CSS}
`;

/** Najbližšia klinika zo zoznamu pohotovostí (bez výjazdov na dom); `open` = len práve otvorené. */
function nearestVet(pt: [number, number] | null, open: boolean, now: Date): { p: VetPlace; km: number } | null {
  if (!pt) return null;
  let best: { p: VetPlace; km: number } | null = null;
  for (const p of VET_EMERGENCY) {
    if (p.home || vetNavUrl('google', p) === null) continue;
    if (open && !isOpenAt(p, now)) continue;
    const km = distanceKm(pt, p.at);
    if (km <= 150 && (!best || km < best.km)) best = { p, km };
  }
  return best;
}

type Shell = 'app' | 'web';

export default function FoundFlow({ shell }: { shell: Shell }) {
  const s = useSosT();
  const { lang } = useLang();
  const navigate = useNavigate();
  const auth = useSosAuth();
  const breedLabel = useBreedLabel();
  const web = shell === 'web';
  const km = (x: number) => (x < 1 ? kmText(x, intlLocale(lang)) : String(Math.round(x)));
  const exit = useCallback(() => navigate(web ? '/' : '/pack', { replace: true }), [navigate, web]);

  const [step, setStep] = useState<Step>('loc');
  const hist = useRef<Step[]>([]);
  // Späť = krok pred (Matej): každý krok toku je záznam v histórii prehliadača (`dgFound` = hĺbka), takže hardvérové Späť / gesto vráti o krok
  // a nezahodí vyplnené (stav žije v komponente). Na prvom kroku (hĺbka 0) Späť odíde normálne. Rovnaký princíp ako `useBackClose`.
  const leaving = useRef(false);
  const go = (n: Step, replace = false) => {
    if (!replace) {
      hist.current.push(step);
      try { window.history.pushState({ ...(window.history.state ?? {}), dgFound: hist.current.length }, ''); } catch { /* iframe / súkromné okno */ }
    }
    setStep(n);
    try { window.scrollTo({ top: 0 }); } catch { /* bez okna */ }
  };
  useEffect(() => {
    const onPop = () => {
      if (leaving.current) return;
      const depth = Number((window.history.state as { dgFound?: number } | null)?.dgFound ?? 0);
      if (depth > hist.current.length) { try { window.history.go(hist.current.length - depth); } catch { /* bez histórie */ } return; }   // Vpred nevieme obnoviť
      let p: Step | undefined;
      while (hist.current.length > depth) p = hist.current.pop();
      if (p) setStep(p);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  // Odchod z toku: najprv zruš záznamy toku (inak by sa Späť po odchode vrátilo do prázdneho toku), potom sa ide preč.
  const leave = () => {
    const d = hist.current.length;
    if (!d) { exit(); return; }
    leaving.current = true; hist.current = [];
    let done = false;
    const fin = () => { if (done) return; done = true; window.removeEventListener('popstate', fin); exit(); };
    window.addEventListener('popstate', fin);
    window.setTimeout(fin, 500);
    try { window.history.go(-d); } catch { fin(); }
  };
  const back = () => { if (!hist.current.length) { exit(); return; } try { window.history.back(); } catch { setStep(hist.current.pop() as Step); } };

  // ── 1 · poloha ───────────────────────────────────────────────────────────
  const [pt, setPt] = useState<[number, number] | null>(null);
  const [gps, setGps] = useState<[number, number] | null>(null);
  const [locateTick, setLocateTick] = useState(0);
  const [place, setPlace] = useState('');
  const placeTouched = useRef(false);
  const [country, setCountry] = useState<string | null>(null);
  const [locErr, setLocErr] = useState('');
  const [mapFail, setMapFail] = useState(false);
  const pickSeq = useRef(0);
  const center = useMemo<[number, number]>(() => gps ?? (lang === 'cs' ? countryCentroid('CZE') : countryCentroid('SVK')) ?? SK_CENTER, [gps, lang]);
  const lockedRef = useRef(false);   // po zverejnení sa miesto nemení (server by zmenu ticho zahodil)
  const pick = useCallback((p: [number, number]) => {
    if (lockedRef.current) return;
    setPt(p); setLocErr('');
    const seq = ++pickSeq.current;
    fetch(`${MAPY_BASE}/v1/rgeocode?lat=${p[0]}&lon=${p[1]}&lang=${lang}&apikey=${MAPY_API_KEY}`)
      .then((r) => r.json())
      .then((d) => {
        if (seq !== pickSeq.current) return;
        const it = d?.items?.[0];
        if (it && !placeTouched.current) setPlace(String(it.name || it.location || ''));
        const iso = (it?.regionalStructure as Array<{ type?: string; isoCode?: string }> | undefined)?.find((x) => x.type === 'regional.country')?.isoCode;
        setCountry(iso ? countryISO3(iso) : null);
      }).catch(() => {});
  }, [lang]);
  // GPS len ak je povolenie už udelené; povolenie sa tu nevypytuje samo (robí to tlačidlo MOJA POLOHA).
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const st = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
        if (st?.state === 'granted') navigator.geolocation.getCurrentPosition((p) => { if (alive) { const q: [number, number] = [p.coords.latitude, p.coords.longitude]; setGps(q); setLocateTick((n) => n + 1); pick(q); } }, () => {}, { timeout: 8000 });
      } catch { /* bez Permissions API ostane stred krajiny */ }
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const locate = () => {
    if (lockedRef.current) return;
    setLocErr('');
    if (!navigator.geolocation) { setLocErr(s('pack.sos.new.locFail')); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => { const q: [number, number] = [p.coords.latitude, p.coords.longitude]; setGps(q); setLocateTick((n) => n + 1); pick(q); },
      (e) => setLocErr(e.code === 1 ? s('pack.sos.new.locDenied') : s('pack.sos.new.locFail')),
      { timeout: 10000, enableHighAccuracy: true });
  };
  // Geokódovanie môže zlyhať (bez siete, mimo mapy): prázdne miesto nezablokuje nálezcu, uloží sa „Miesto z mapy“.
  const placeOut = () => place.trim() || s('pack.sos.found.loc.placeMap');
  const confirmPlace = () => {
    if (!pt) { setLocErr(s('pack.sos.found.loc.need')); return; }
    if (!inEurope(pt)) { setLocErr(s('pack.sos.err.bad_region')); return; }
    setLocErr(''); go('photo');
  };

  // ── 2 · fotka ────────────────────────────────────────────────────────────
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoErr, setPhotoErr] = useState('');
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const onPhoto = async (ev: ChangeEvent<HTMLInputElement>) => {
    const f = ev.target.files?.[0];
    ev.target.value = '';
    if (!f || photoBusy || lockedRef.current) return;
    setPhotoBusy(true); setPhotoErr('');
    try {
      const blob = await toWebp(f);
      const r = await uploadFoundPhoto(blob, `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
      setPhotoUrl(r.secureUrl);
    } catch { setPhotoErr(s('pack.sos.found.photo.fail')); }
    finally { setPhotoBusy(false); }
  };

  // ── 3 · čo vidíš ─────────────────────────────────────────────────────────
  const [seen, setSeen] = useState<FoundSeen[]>([]);
  const [puppy, setPuppy] = useState<FoundPuppy | null>(null);
  const [tagPhone, setTagPhone] = useState('');
  const toggleSeen = (k: FoundSeen) => setSeen((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]));
  const hurt = seen.includes('hurt');

  // ── 5 · zranený: najbližšia otvorená pohotovosť ───────────────────────────
  const [now] = useState(() => new Date());
  const openVet = useMemo(() => nearestVet(pt, true, now), [pt, now]);
  const anyVet = useMemo(() => nearestVet(pt, false, now), [pt, now]);

  // ── 6 · zhoda s pátraniami ───────────────────────────────────────────────
  const [matches, setMatches] = useState<FoundMatchRow[] | null>(null);
  const [chosen, setChosen] = useState<FoundMatchRow | null>(null);
  const [sent, setSent] = useState(false);
  const [sendErr, setSendErr] = useState('');
  const [pop, setPop] = useState(false);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);   // zámok hneď pri kliknutí (stav sa prekreslí až po tiku): dvojklik nesmie poslať dve videnia
  useEffect(() => {
    if (step !== 'match' || !pt) return;
    let alive = true;
    setMatches(null);
    foundMatchLost(pt[0], pt[1]).then((r) => {
      if (!alive) return;
      setMatches(r);
      if (!r.length) go('home', true);   // prázdna zhoda sa preskočí (nákres 6); v histórii ostáva krok pred ňou
    }).catch(() => { if (alive) { setMatches([]); go('home', true); } });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, pt]);
  const sendWhere = async () => {
    if (!chosen || !pt || sendingRef.current) return;
    sendingRef.current = true; setSending(true); setSendErr('');
    try {
      const note = [s('pack.sos.found.owner.note'), placeOut(), photoUrl].filter(Boolean).join(' ').slice(0, 500);
      await postSighting(chosen.slug, { lat: pt[0], lng: pt[1], note });
      setSent(true);
    } catch (e) { setSendErr((e as Error)?.message === 'sighting_429' ? s('pack.sos.err.rate_limited') : s('pack.sos.error')); }
    finally { sendingRef.current = false; setSending(false); }
  };

  // ── 8 · ako ho dostať domov: kontakty a zverejnenie ──────────────────────
  const [contacts, setContacts] = useState<SosContact[]>([]);
  useEffect(() => {
    if (step !== 'home' || !pt || auth !== 'in') return;
    let alive = true;
    sosContactsNear(pt[0], pt[1], country ?? (lang === 'cs' ? 'CZE' : 'SVK'), 2)
      .then((r) => { if (alive) setContacts(r.filter((c) => c.typ === 'oz' || c.typ === 'shelter')); })
      .catch(() => {});
    return () => { alive = false; };
  }, [step, pt, auth, country, lang]);
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [declared, setDeclared] = useState<FoundDeclared | null>(null);
  const [mailSet, setMailSet] = useState(false);   // e-mail nálezcu je už na serveri (poslal ho pri zverejnení)
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const busyRef = useRef(false);
  const keyRef = useRef<string | undefined>(undefined);
  const publish = async () => {
    if (!pt || busyRef.current) return;
    if (declared) { go('ok'); return; }
    busyRef.current = true; setBusy(true); setErr('');
    keyRef.current ??= typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : undefined;
    try {
      const d = await foundDeclare({ key: keyRef.current, lat: pt[0], lng: pt[1], place: placeOut(), country, photo: photoUrl, seen, puppy, phone: cPhone.trim(), email: cEmail.trim() });
      lockedRef.current = true; setMailSet(!!cEmail.trim()); setDeclared(d); sosInvalidate(); go('ok');
    } catch (e) {
      const c = foundErrorCode(e);
      setErr(['bad_phone', 'bad_region', 'rate_limited', 'bad_coords'].includes(c) ? s(`pack.sos.err.${c}` as 'pack.sos.err.bad_phone') : c === 'bad_email' ? s('pack.sos.found.home.badEmail') : s('pack.sos.found.error'));
    } finally { busyRef.current = false; setBusy(false); }
  };
  // Po zverejnení sa dá doplniť len e-mail (akcia `email` na serveri); telefón, miesto a fotka sú už uložené.
  const [addedMail, setAddedMail] = useState(false);
  const [addMailBusy, setAddMailBusy] = useState(false);
  const addMailRef = useRef(false);
  const addMail = async () => {
    if (!declared || addMailRef.current) return;
    addMailRef.current = true; setAddMailBusy(true); setErr('');
    try { await foundEmail(declared, cEmail.trim()); setAddedMail(true); }
    catch (e) { setErr(foundErrorCode(e) === 'bad_email' ? s('pack.sos.found.home.badEmail') : s('pack.sos.found.error')); }
    finally { addMailRef.current = false; setAddMailBusy(false); }
  };

  // ── 9 · podarilo sa? ─────────────────────────────────────────────────────
  const [more, setMore] = useState(false);
  // „Ide domov“ sa smie povedať len pri vetve „To je on“ (owner.yes); pri útulku či pohotovosti je pes „v bezpečí“.
  const [homeEnd, setHomeEnd] = useState(false);
  const doneRef = useRef(false);
  useEffect(() => { if (step !== 'thanks') doneRef.current = false; }, [step]);
  const done = (home = false) => {
    if (doneRef.current) return;   // dvojklik: jedno zatvorenie, jeden krok do histórie
    doneRef.current = true;
    setHomeEnd(home); if (declared) void foundClose(declared).then(sosInvalidate).catch(() => {}); go('thanks');
  };

  // ── 10 · ďakujeme (web: e-mail) ──────────────────────────────────────────
  const [mail, setMail] = useState('');
  const [mailOk, setMailOk] = useState(false);
  const [mailErr, setMailErr] = useState('');
  const [mailBusy, setMailBusy] = useState(false);
  const mailRef = useRef(false);
  const sendMail = async () => {
    if (!declared || mailRef.current) return;
    mailRef.current = true; setMailBusy(true); setMailErr('');
    try { await foundEmail(declared, mail.trim()); setMailOk(true); } catch { setMailErr(s('pack.sos.found.error')); }
    finally { mailRef.current = false; setMailBusy(false); }
  };

  const phoneOf = (x: string) => x.replace(/[^\d+]/g, '');
  const callRegion = country === 'CZE' || (!country && lang === 'cs') ? 'cz' : country === 'SVK' || (!country && lang === 'sk') ? 'sk' : 'en';
  const shelter = contacts[0] ?? null;
  const shelter2 = contacts[1] ?? contacts[0] ?? null;

  const prog = PROG[step];
  const red112 = (step === 'photo' || step === 'seen' || (step === 'dont' && (hurt || seen.includes('road')))) && (
    <a className="sos-cta sos-cta--red sos-cta--sm" href="tel:112">{s('pack.sos.found.call112')}</a>
  );
  const head = (
    <>
      {prog && (
        <>
          <div className="pk-progress" aria-hidden><span className="pk-progress__fill" style={fillW((prog / 4) * 100)} /></div>
          <p className="sos-eyebrow">{s('pack.sos.found.step', { n: prog, t: 4 })}</p>
        </>
      )}
    </>
  );

  const body: ReactNode = (() => {
    switch (step) {
      case 'loc': return (
        <>
          {head}
          <h1 className="sos-h2">{s('pack.sos.found.loc.title')}</h1>
          <p className="sos-p">{s('pack.sos.found.loc.hint')}</p>
          <div className="fnd-map">
            <PickMap center={center} zoom={gps ? 14 : 7} pt={pt} onPick={declared ? () => {} : pick} locateTick={locateTick} onTiles={(ok) => setMapFail(!ok)} />
            <MapAttribution />
          </div>
          {/* Pod mapou, nie na nej: na webe prebíjalo `.sos-cta` šírku a tlačidlo zakrylo mapu aj zoom. */}
          <button type="button" className="sos-cta sos-cta--ghost sos-cta--sm" disabled={!!declared} onClick={locate}><MyLocIcon size={24} />{s('pack.sos.new.myLocation')}</button>
          {declared && <p className="sos-small" role="status">{s('pack.sos.found.home.locked')}</p>}
          {mapFail && <p className="sos-err">{s('pack.sos.new.mapFail')}</p>}
          <label className="sos-field"><span>{s('pack.sos.found.loc.place')}</span>
            <input className="pf-field" value={place} maxLength={200} readOnly={!!declared} placeholder={s('pack.sos.found.loc.placeHint')} onChange={(e) => { placeTouched.current = true; setPlace(e.target.value); }} />
          </label>
          {locErr && <p className="sos-err">{locErr}</p>}
          <button type="button" className="sos-cta" onClick={confirmPlace}>{s('pack.sos.found.loc.confirm')}</button>
        </>
      );
      case 'photo': return (
        <>
          {head}
          {red112}
          <h1 className="sos-h2">{s('pack.sos.found.photo.title')}</h1>
          <p className="sos-p">{s('pack.sos.found.photo.hint')}</p>
          <div className="pk-photo fnd-photo">
            {photoUrl ? <img src={sizedUrl(photoUrl, 800)} alt="" /> : <p className="sos-p">{photoBusy ? s('pack.sos.found.photo.busy') : ''}</p>}
          </div>
          {photoErr && <p className="sos-err">{photoErr}</p>}
          <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={onPhoto} data-testid="found-cam" />
          <input ref={galRef} type="file" accept="image/*" hidden onChange={onPhoto} data-testid="found-gal" />
          {declared && <p className="sos-small" role="status">{s('pack.sos.found.home.locked')}</p>}
          {declared ? (
            <button type="button" className="sos-cta" onClick={() => go('seen')}>{s('pack.sos.found.continue')}</button>
          ) : photoUrl ? (
            <>
              <button type="button" className="sos-cta" onClick={() => go('seen')}>{s('pack.sos.found.continue')}</button>
              <button type="button" className="sos-cta sos-cta--ghost" disabled={photoBusy} onClick={() => camRef.current?.click()}>{s('pack.sos.found.photo.change')}</button>
            </>
          ) : (
            <>
              <button type="button" className="sos-cta" disabled={photoBusy} onClick={() => camRef.current?.click()}>{s('pack.sos.found.photo.take')}</button>
              <div className="sos-two">
                <button type="button" className="sos-cta sos-cta--tint" disabled={photoBusy} onClick={() => galRef.current?.click()}>{s('pack.sos.found.photo.gallery')}</button>
                <button type="button" className="sos-cta sos-cta--ghost" disabled={photoBusy} onClick={() => go('seen')}>{s('pack.sos.found.photo.none')}</button>
              </div>
            </>
          )}
        </>
      );
      case 'seen': return (
        <>
          {head}
          {red112}
          <h1 className="sos-h2">{s('pack.sos.found.seen.title')}</h1>
          <div className="sos-chips">
            {SEEN.map((k) => (
              <button key={k} type="button" className={`sos-pill sos-pick${seen.includes(k) ? ' is-on' : ''}`} aria-pressed={seen.includes(k)} style={{ minHeight: S.xxl + S.md, cursor: 'pointer' }} onClick={() => toggleSeen(k)}>
                {s(`pack.sos.found.seen.${k}` as 'pack.sos.found.seen.hurt')}
              </button>
            ))}
          </div>
          {seen.includes('tag') && (
            <SosCard>
              <h2 className="sos-eyebrow">{s('pack.sos.found.tag.title')}</h2>
              <p className="sos-p">{s('pack.sos.found.tag.text')}</p>
              <label className="sos-field"><span>{s('pack.sos.found.tag.field')}</span>
                <input className="pf-field" type="tel" inputMode="tel" value={tagPhone} maxLength={30} placeholder="+421 900 000 000" onChange={(e) => setTagPhone(e.target.value)} />
              </label>
              <a className={`sos-cta${phoneOf(tagPhone).length < 6 ? ' sos-cta--ghost' : ''}`} aria-disabled={phoneOf(tagPhone).length < 6} href={phoneOf(tagPhone).length < 6 ? undefined : `tel:${phoneOf(tagPhone)}`}>{s('pack.sos.found.callBtn')}</a>
            </SosCard>
          )}
          <h2 className="sos-eyebrow">{s('pack.sos.found.puppy.title')}</h2>
          <div className="sos-chips">
            {PUPPY.map((k) => (
              <button key={k} type="button" className={`sos-pill sos-pick${puppy === k ? ' is-on' : ''}`} aria-pressed={puppy === k} style={{ minHeight: S.xxl + S.md, cursor: 'pointer' }} onClick={() => setPuppy(puppy === k ? null : k)}>
                {s(`pack.sos.found.puppy.${k}` as 'pack.sos.found.puppy.yes')}
              </button>
            ))}
          </div>
          <button type="button" className="sos-cta" onClick={() => go('dont')}>{s('pack.sos.found.continue')}</button>
        </>
      );
      case 'dont': return (
        <>
          {red112}
          <h1 className="sos-h2">{s('pack.sos.found.dont.title')}</h1>
          <SosCard>
            <h2 className="sos-eyebrow">{s('pack.sos.found.dont.h')}</h2>
            <ul className="fnd-ol">
              {[1, 2, 3].map((n) => <li key={n}><span><b>{s(`pack.sos.found.dont.${n}` as 'pack.sos.found.dont.1')}</b>{s(`pack.sos.found.dont.${n}t` as 'pack.sos.found.dont.1t')}</span></li>)}
            </ul>
          </SosCard>
          <SosCard>
            <h2 className="sos-eyebrow">{s('pack.sos.found.do.h')}</h2>
            <ul className="fnd-ol ok">
              {[1, 2].map((n) => <li key={n}><span><b>{s(`pack.sos.found.do.${n}` as 'pack.sos.found.do.1')}</b>{s(`pack.sos.found.do.${n}t` as 'pack.sos.found.do.1t')}</span></li>)}
            </ul>
          </SosCard>
          <button type="button" className="sos-cta" onClick={() => go(hurt ? 'hurt' : 'match')}>{s('pack.sos.found.dont.ok')}</button>
        </>
      );
      case 'hurt': return (
        <>
          <h1 className="sos-h2">{s('pack.sos.found.hurt.title')}</h1>
          <SosCard>
            <h2 className="sos-eyebrow">{s('pack.sos.found.hurt.car')}</h2>
            <p className="sos-p">{s('pack.sos.found.hurt.carText')}</p>
            <p className="sos-small">{s('pack.sos.found.hurt.say')}</p>
            <a className="sos-cta sos-cta--red" href="tel:112">112</a>
          </SosCard>
          <SosCard>
            <h2 className="sos-eyebrow">{s('pack.sos.found.hurt.vet')}</h2>
            {openVet ? (
              <>
                <p className="sos-p fnd-vet"><b>{openVet.p.name}</b><span className="sos-small">{km(openVet.km)} km · {s('pack.sos.found.hurt.open')}</span></p>
                <div className="sos-two">
                  <a className="sos-cta" href={`tel:${telAt(openVet.p, now).replace(/\s/g, '')}`}>{s('pack.sos.found.callBtn')}</a>
                  <a className="sos-cta sos-cta--tint" href={vetNavUrl('google', openVet.p) ?? undefined} target="_blank" rel="noopener noreferrer">{s('pack.sos.found.hurt.nav')}</a>
                </div>
              </>
            ) : <p className="sos-p">{s('pack.sos.found.hurt.noVet')}</p>}
          </SosCard>
          <h2 className="sos-eyebrow">{s('pack.sos.found.hurt.helped')}</h2>
          <div className="sos-two">
            <button type="button" className="sos-cta sos-cta--green" onClick={() => go('match')}>{s('pack.sos.found.hurt.yes')}</button>
            <button type="button" className="sos-cta sos-cta--tint" onClick={() => go('match')}>{s('pack.sos.found.hurt.still')}</button>
          </div>
          <p className="sos-small">{s('pack.sos.found.hurt.both')}</p>
        </>
      );
      case 'match': return (
        <>
          {head}
          <h1 className="sos-h2">{s('pack.sos.found.match.title')}</h1>
          {matches === null ? <p className="sos-p">{s('pack.sos.found.match.loading')}</p> : (
            <>
              <p className="sos-p">{s('pack.sos.found.match.sub')}</p>
              {matches.map((m) => (
                <button key={m.slug} type="button" className="sos-row" style={{ ...PACK_BOX.row }} onClick={() => { setChosen(m); setSent(false); setSendErr(''); go('owner'); }}>
                  {m.photo ? <span className="sos-ph" style={{ backgroundImage: `url(${sizedUrl(m.photo, 96)})` }} /> : <SosAvatarNone breed={m.breed} cls="sos-ph" />}
                  <span className="grow">
                    <b>{m.dog_name}</b>
                    <small>{[m.breed ? breedLabel(m.breed) : null, colorWord(m.color, s as SosT), s('pack.sos.found.match.km', { km: km(m.distance_km) })].filter(Boolean).join(' · ')}</small>
                  </span>
                  <span className="pk-pill" style={{ fontSize: PACK_TEXT.micro, fontWeight: 600 }}>{s('pack.sos.found.match.badge')}</span>
                </button>
              ))}
              <button type="button" className="sos-cta sos-cta--ghost" onClick={() => go('home')}>{s('pack.sos.found.match.none')}</button>
            </>
          )}
        </>
      );
      case 'owner': return chosen && (
        <>
          <div className="sos-row" style={{ ...PACK_BOX.row, cursor: 'default' }}>
            {chosen.photo ? <span className="sos-ph" style={{ backgroundImage: `url(${sizedUrl(chosen.photo, 96)})` }} /> : <SosAvatarNone breed={chosen.breed} cls="sos-ph" />}
            <span className="grow"><b>{chosen.dog_name}</b><small>{chosen.place_label}</small></span>
          </div>
          <h1 className="sos-h2">{s('pack.sos.found.owner.title')}</h1>
          <button type="button" className="sos-cta sos-cta--red" onClick={() => setPop(true)}>{s('pack.sos.found.owner.call')}</button>
          <button type="button" className="sos-cta sos-cta--tint" disabled={sent || sending} onClick={sendWhere}>{s(photoUrl ? 'pack.sos.found.owner.send' : 'pack.sos.found.owner.sendPlain')}</button>
          {sent && <p className="sos-p" role="status">{s('pack.sos.found.owner.sent')}</p>}
          {sendErr && <p className="sos-err">{sendErr}</p>}
          <p className="sos-p">{s('pack.sos.found.owner.stay')}</p>
          <SafeCard who="finder" />
          <h2 className="sos-eyebrow">{s('pack.sos.found.owner.worked')}</h2>
          <div className="sos-two">
            <button type="button" className="sos-cta sos-cta--green" onClick={() => done(true)}>{s('pack.sos.found.owner.yes')}</button>
            <button type="button" className="sos-cta sos-cta--tint" onClick={() => go('home')}>{s('pack.sos.found.owner.no')}</button>
          </div>
        </>
      );
      case 'home': return (
        <>
          <h1 className="sos-h2">{s('pack.sos.found.home.title')}</h1>
          <ol className="fnd-ol ok">
            <li><span><b>{s('pack.sos.found.home.1')}</b>{s('pack.sos.found.home.1t')}</span></li>
            <li><span><b>{s('pack.sos.found.home.2')}</b>{s('pack.sos.found.home.2t')}
              {anyVet && <small>{anyVet.p.name} · {km(anyVet.km)} km</small>}</span></li>
            <li><span><b>{s('pack.sos.found.home.3')}</b>{s('pack.sos.found.home.3t')}
              <small>{s(`pack.sos.found.home.3${callRegion}` as 'pack.sos.found.home.3sk')}</small></span></li>
            <li><span><b>{s('pack.sos.found.home.4')}</b>{s('pack.sos.found.home.4t')}
              {shelter && <small>{shelter.name}{shelter.distance_km != null ? ` · ${km(shelter.distance_km)} km` : ''}</small>}</span></li>
          </ol>
          <SosCard>
            <h2 className="sos-eyebrow">{s('pack.sos.found.home.contact')}</h2>
            <p className="sos-small">{s('pack.sos.found.home.contactHint')}</p>
            <div className="fnd-fields">
              <label className="sos-field"><span>{s('pack.sos.found.home.phone')}</span>
                <input className="pf-field" type="tel" inputMode="tel" autoComplete="tel" value={cPhone} maxLength={20} readOnly={!!declared} placeholder="+421 900 000 000" onChange={(e) => setCPhone(e.target.value)} />
              </label>
              <label className="sos-field"><span>{s('pack.sos.found.home.email')}</span>
                <input className="pf-field" type="email" inputMode="email" autoComplete="email" value={cEmail} maxLength={200} readOnly={!!declared && (mailSet || addedMail)} placeholder={declared && !mailSet ? 'name@example.com' : undefined} onChange={(e) => setCEmail(e.target.value)} />
              </label>
            </div>
            {declared && !mailSet && !addedMail && (
              <button type="button" className="sos-cta sos-cta--tint" disabled={!cEmail.includes('@') || addMailBusy} onClick={addMail}>{s('pack.sos.found.thanks.emailBtn')}</button>
            )}
            {addedMail && <p className="sos-p" role="status">{s('pack.sos.found.thanks.emailOk')}</p>}
          </SosCard>
          {err && <p className="sos-err">{err}</p>}
          {declared ? (
            <>
              <p className="sos-small">{s('pack.sos.found.home.locked')}{!mailSet && !addedMail ? ` ${s('pack.sos.found.home.lockedEmail')}` : ''}</p>
              <button type="button" className="sos-cta" onClick={() => go('ok')}>{s('pack.sos.found.continue')}</button>
            </>
          ) : (
            <>
              <p className="sos-small">{s('pack.sos.found.home.publishHint')}</p>
              <button type="button" className="sos-cta" disabled={busy} onClick={publish}>{busy ? s('pack.sos.found.home.publishing') : s('pack.sos.found.home.publish')}</button>
              <button type="button" className="sos-cta sos-cta--ghost" onClick={() => go('ok')}>{s('pack.sos.found.home.skip')}</button>
            </>
          )}
        </>
      );
      case 'ok': return (
        <>
          {declared && <p className="sos-p" role="status" style={{ marginBottom: S.sm }}>{s('pack.sos.found.home.sent')}</p>}
          <h1 className="sos-h2">{s('pack.sos.found.ok.title')}</h1>
          <button type="button" className="sos-cta sos-cta--green" onClick={() => done()}>{s('pack.sos.found.ok.yes')}</button>
          <button type="button" className="sos-cta sos-cta--tint" onClick={() => setMore(true)}>{s('pack.sos.found.ok.no')}</button>
          {more && (
            <SosCard>
              <h2 className="sos-eyebrow">{s('pack.sos.found.ok.next')}</h2>
              {shelter2 && (
                <>
                  <p className="sos-p"><b>{shelter2.name}</b>{shelter2.distance_km != null && <><br /><span className="sos-small">{km(shelter2.distance_km)} km</span></>}</p>
                  {shelter2.phone && <a className="sos-cta" href={`tel:${phoneOf(shelter2.phone)}`}>{s('pack.sos.found.callBtn')}</a>}
                </>
              )}
              {anyVet && (
                <>
                  <p className="sos-p"><b>{anyVet.p.name}</b><br /><span className="sos-small">{km(anyVet.km)} km</span></p>
                  <a className="sos-cta" href={`tel:${telAt(anyVet.p, now).replace(/\s/g, '')}`}>{s('pack.sos.found.callBtn')}</a>
                </>
              )}
              {!shelter2 && !anyVet && <p className="sos-p">{s('pack.sos.found.ok.generic')}</p>}
              <p className="sos-p">{s(`pack.sos.found.ok.muni${callRegion === 'sk' ? 'Sk' : callRegion === 'cz' ? 'Cz' : 'En'}` as 'pack.sos.found.ok.muniSk')}</p>
              {!web && (
                <>
                  <p className="sos-p">{s('pack.sos.found.ok.ainubis')}</p>
                  <button type="button" className="sos-cta sos-cta--tint" onClick={() => openAinubis()}>{s('pack.sos.found.ok.ainubisBtn')}</button>
                </>
              )}
            </SosCard>
          )}
        </>
      );
      case 'thanks': return (
        <>
          <h1 className="sos-h2" style={{ textAlign: 'center' }}>{s(homeEnd ? 'pack.sos.found.thanks.title' : 'pack.sos.found.thanks.titleSafe')}</h1>
          <p className="sos-p" style={{ textAlign: 'center' }}>{sent ? s('pack.sos.found.thanks.sent') : s('pack.sos.found.thanks.text')}</p>
          {web && declared && !mailSet && !addedMail && (
            <SosCard>
              <h2 className="sos-eyebrow">{s('pack.sos.found.thanks.emailTitle')}</h2>
              {mailOk ? <p className="sos-p" role="status">{s('pack.sos.found.thanks.emailOk')}</p> : (
                <>
                  <p className="sos-small">{s('pack.sos.found.thanks.emailText')}</p>
                  <label className="sos-field"><span>{s('pack.sos.found.home.email')}</span>
                    <input className="pf-field" type="email" inputMode="email" autoComplete="email" value={mail} maxLength={200} onChange={(e) => setMail(e.target.value)} />
                  </label>
                  {mailErr && <p className="sos-err">{mailErr}</p>}
                  <button type="button" className="sos-cta sos-cta--tint" disabled={!mail.includes('@') || mailBusy} onClick={sendMail}>{s('pack.sos.found.thanks.emailBtn')}</button>
                </>
              )}
            </SosCard>
          )}
          {web && (
            <SosCard>
              <h2 className="sos-eyebrow">{s('pack.sos.found.thanks.inviteTitle')}</h2>
              <p className="sos-p">{s('pack.sos.found.thanks.inviteText')}</p>
              <button type="button" className="sos-cta" onClick={() => navigate('/join')}>{s('pack.sos.found.thanks.inviteBtn')}</button>
            </SosCard>
          )}
          <button type="button" className="sos-cta sos-cta--ghost" onClick={leave}>{s('pack.sos.found.thanks.done')}</button>
        </>
      );
    }
  })();

  const popup = pop && chosen ? <CallPopup slug={chosen.slug} name={chosen.dog_name} s={s as SosT} onClose={() => setPop(false)} /> : null;

  if (!web) {
    return (
      <SosTaskShell onBack={back} backLabel={s('pack.sos.back')}>
        <style>{CSS}</style>
        {body}
        {popup}
      </SosTaskShell>
    );
  }
  return (
    <div className={`${SP_PAPER} min-h-screen flex flex-col`}>
      {/* Stránka SA MÁ nájsť vo vyhľadávaní (22. 12. 2026) ⇒ bez `noindex`. Titulok = to, čo ľudia hľadajú („našiel som psa“).
          Náhľad pre siete bez JS robí `HEADS` v scripts/prerender.mjs z tých istých dvoch textov. */}
      <Seo title={`${s('pack.sos.found.btn')} | DOGYPT`} description={s('pack.sos.found.seo')} path="/nasiel-som-psa" ogImage="https://dogypt.com/og-nasiel-som-psa.jpg" />
      <style>{SMALL_P3D_CSS + CSS + `.fnd-web{flex:1 1 auto;display:flex;flex-direction:column;align-items:center;padding:${PAGE_AIR.min}px ${PAGE_AIR.side}px ${S.xxxl}px;}.fnd-web>div{width:100%;max-width:640px;margin:0 auto;display:flex;flex-direction:column;gap:${S.lg}px;}`}</style>
      <SosStyles />
      <SmallTop onBack={back} backLabel={s('pack.sos.back')} />
      <main className="fnd-web"><div>{body}</div></main>
      {popup}
    </div>
  );
}
