// SOS → OPAČNÁ ZHODA (14. 12. 2026, nákres plany/nakresy/nasiel-som-psa-2026-12-13, obrazovka 14): majiteľ má aktívnu stratu a v okolí (≤ 15 km, 14 dní)
// je zverejnený nález psa. Ukáže sa hneď na stránke jeho pátrania (kam ho vyhlásenie straty vedie). Prázdne = nič (komponent sa neukáže).
// „To je on!“: `found_claim` zapíše, že sa majiteľ ozval, a server pošle nálezcovi správu (push alebo mail s odkazom na `/lost/<slug>`);
// ak nálezca nechal telefón, ukáže sa hneď (`found_phone` cez edge; server ho vydá len po claime, majiteľovi aktívnej straty v okolí). Bez kontaktu nález ostáva na pohľad.
// Žiadny nový vzhľad: karta `PACK_BOX.card`, riadky `sos-*`, odznak ako pri pátraniach.
import { useEffect, useRef, useState } from 'react';
import { useLang } from '@/i18n/LanguageContext';
import { intlLocale } from '@/i18n/bcp47';
import { foundClaim, foundErrorCode, foundNear, foundPhone, type FoundNearRow } from '@/lib/found';
import { sizedUrl } from '@/services/cloudinaryService';
import { sosAgo } from '@/components/pack/sosKit';
import { PACK_BOX, PACK_SPACE as S } from '@/components/pack/packTheme';
import { kmText, SosCard, useSosT } from '../sosShared';
import { SosAvatarNone } from '../sosNoPhoto';
import { SafeCard } from './FoundSafe';

type Claimed = { phone: string | null };

export default function FoundNear({ lostId, name, gender }: { lostId: string; lat?: number; lng?: number; name: string; gender?: string | null }) {
  const s = useSosT(gender);
  const { lang } = useLang();
  const [rows, setRows] = useState<FoundNearRow[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [claimed, setClaimed] = useState<Record<string, Claimed>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  // Zámok hneď pri kliknutí (dvojklik = dva claimy). 🔴 MUSÍ stáť pred skorým `return` nižšie: za ním stránka pátrania spadla, len čo nález prišiel (22. 12. 2026).
  const busyRef = useRef(false);
  useEffect(() => {
    let alive = true;
    foundNear(lostId).then((r) => { if (alive) setRows(r); }).catch(() => { /* bez zhody sa nič neukáže */ });
    return () => { alive = false; };
  }, [lostId]);
  const km = (x: number) => (x < 1 ? kmText(x, intlLocale(lang)) : String(Math.round(x)));
  const vis = rows.filter((r) => !hidden.includes(r.id));
  if (!vis.length) return null;
  const yes = async (r: FoundNearRow) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(r.id); setErr('');
    try {
      await foundClaim(r.id, lostId);
      const phone = await foundPhone(r.id, lostId).catch(() => null);
      setClaimed((c) => ({ ...c, [r.id]: { phone } }));
    } catch (e) { setErr(foundErrorCode(e) === 'rate_limited' ? s('pack.sos.err.rate_limited') : s('pack.sos.error')); }
    finally { busyRef.current = false; setBusy(null); }
  };
  return (
    <SosCard>
      <h2 className="sos-h2">{s('pack.sos.found.near.title')}</h2>
      <p className="sos-p">{s('pack.sos.found.near.sub', { name })}</p>
      {vis.map((r) => {
        const c = claimed[r.id];
        return (
          <div key={r.id} className="sos-stack" style={{ gap: S.sm }}>
            <div className="sos-row" style={{ ...PACK_BOX.row, cursor: 'default' }}>
              {r.photo_url
                ? <span className="sos-ph" style={{ backgroundImage: `url(${sizedUrl(r.photo_url, 96)})` }} />
                : <SosAvatarNone breed={null} cls="sos-ph" />}
              <span className="grow">
                <b>{s('pack.sos.found.near.label')}</b>
                <small>{[`${km(r.distance_km)} km`, sosAgo(r.created_at, lang), r.place_label].filter(Boolean).join(' · ')}</small>
              </span>
              <span className="sos-mine" style={{ color: 'inherit' }}>{s('pack.sos.found.near.badge')}</span>
            </div>
            {c ? (
              <>
                {c.phone
                  ? <a className="sos-cta sos-cta--green" href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}>{s('pack.sos.found.near.callNow', { phone: c.phone })}</a>
                  : <p className="sos-p" role="status">{s('pack.sos.found.near.called')}</p>}
                <SafeCard who="owner" />
              </>
            ) : r.has_contact ? (
              <>
                <button type="button" className="sos-cta sos-cta--green" disabled={busy === r.id} onClick={() => void yes(r)}>{s('pack.sos.found.near.yes')}</button>
                <button type="button" className="sos-cta sos-cta--ghost" onClick={() => setHidden((h) => [...h, r.id])}>{s('pack.sos.found.near.no')}</button>
                <SafeCard who="owner" />
              </>
            ) : (
              <>
                <p className="sos-small">{s('pack.sos.found.near.noContact')}</p>
                <button type="button" className="sos-cta sos-cta--ghost" onClick={() => setHidden((h) => [...h, r.id])}>{s('pack.sos.found.near.no')}</button>
              </>
            )}
          </div>
        );
      })}
      {err && <p className="sos-err">{err}</p>}
    </SosCard>
  );
}
