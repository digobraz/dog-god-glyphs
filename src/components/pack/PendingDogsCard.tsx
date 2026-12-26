// „ČAKAJÚ NA ZÁPIS" — karta na DOMOVE (11. 12. 2026). /join si pamätá psov, ktorých človek v kroku „Tvoji psi" spomenul,
// ale nezapísal (`human.dogsPending`). Karta ich pripomenie a vedie na existujúce pridanie psa (`/heroglyph/name`,
// ten istý vchod ako „+ PES" v UPRAVIŤ PROFIL). Počet klesá sám: pri prvom zobrazení sa uloží, koľko psov už človek má
// (`baseAlive`/`baseAngels`), a čo pribudlo potom, sa odpočíta. 0 = karta zmizne, × ju schová natrvalo (zápis do profilu).
//
// EŠTE BEZ KRSTU (26. 12. 2026): na krst stačí jeden hotový pes (`lib/krstVyber.ts`), ostatní menovaní čakajú v databáze bez
// pečate. Majú prednosť pred nezapísanými a tlačidlo ich vedie na ten istý krst.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '@/i18n/LanguageContext';
import { useDogyptStore } from '@/store/dogyptStore';
import { useProfile, saveHuman, type HumanProfile } from '@/components/pack/profile/packProfile';
import { PACK_BOX, PACK_SPACE, PACK_TEXT, FONT_UI } from '@/components/pack/packTheme';
import { SysIcon } from '@/components/pack/SysIcon';
import { LAPIS } from '@/components/pack/navGoldSkin';
import { APP_NEW } from '@/lib/packFlags';
import { KRST_START } from '@/lib/krstFlag';
import { loadWaitingDogs, type PackDogFull } from '@/hooks/usePackUser';

/** `dogsPending` + naše pomocné polia (typ v packProfile.ts má len alive/angels; zápis ide cez `saveHuman`, ktorý kľúče nefiltruje). */
type Pending = { alive: number; angels: number; baseAlive?: number; baseAngels?: number; hidden?: boolean };

/** `dogs` = psi v appke (pokrstení), `uid` = prihlásený človek. */
export function PendingDogsCard({ dogs: baptized, uid }: { dogs: Array<{ life_status?: string | null }> | null; uid: string | null }) {
  const t = useT();
  const tx = (key: string, fallback: string, v?: Record<string, string>) => {
    const out = t(key, v);
    return out === key ? fallback.replace(/\{(\w+)\}/g, (_, k) => v?.[k] ?? '') : out;
  };
  const [waiting, setWaiting] = useState<PackDogFull[] | null>(null);
  useEffect(() => {
    let alive = true;
    if (uid) loadWaitingDogs(uid).then((w) => { if (alive) setWaiting(w); }, () => null);
    return () => { alive = false; };
  }, [uid]);
  // Počet na odpočítanie nezapísaných ráta aj čakajúcich: menovaní už zapísaní sú, krst im počet nemení.
  const dogs = baptized && waiting && [...baptized, ...waiting];
  const { profile } = useProfile();
  const p = profile?.human?.dogsPending as Pending | undefined;
  const total = (p?.alive ?? 0) + (p?.angels ?? 0);

  const aliveNow = dogs ? dogs.filter((d) => d.life_status !== 'deceased').length : null;
  const angelsNow = dogs ? dogs.length - (aliveNow ?? 0) : null;

  // Východisko = koľko psov človek mal, keď sa karta prvý raz ukázala. Zapíše sa raz, až keď sú psy načítané.
  useEffect(() => {
    if (!p || total <= 0 || p.hidden || aliveNow == null || angelsNow == null) return;
    if (p.baseAlive != null && p.baseAngels != null) return;
    saveHuman({ dogsPending: { ...p, baseAlive: aliveNow, baseAngels: angelsNow } as HumanProfile['dogsPending'] }).catch(() => null);
  }, [p, total, aliveNow, angelsNow]);

  // Kým sa profil nenačíta, nevieme, či kartu človek neschoval.
  if (waiting?.length && profile && !profile.human?.krstHidden) {
    return (
      <Card tx={tx} title={tx('pack.onb.krst.title', 'Still waiting for the baptism: {names}', { names: waiting.map((d) => d.dog_name).filter(Boolean).join(', ') })}
        sub={tx('pack.onb.krst.sub', 'A photo and a birth date are enough. The baptism gives every dog a heroglyph and a number.')}
        cta={tx('krst.intro.cta', 'Start the baptism')} to={KRST_START} onClose={() => { saveHuman({ krstHidden: true }).catch(() => null); }} />
    );
  }

  if (!p || total <= 0 || p.hidden || dogs == null) return null;
  const addedAlive = Math.max(0, (aliveNow ?? 0) - (p.baseAlive ?? aliveNow ?? 0));
  const addedAngels = Math.max(0, (angelsNow ?? 0) - (p.baseAngels ?? angelsNow ?? 0));
  const left = Math.max(0, p.alive - addedAlive) + Math.max(0, p.angels - addedAngels);
  if (left <= 0) return null;

  return (
    <Card tx={tx} title={left === 1
      ? tx('pack.onb.pending.one', '1 dog is still waiting to be added')
      : tx('pack.onb.pending.many', '{n} dogs are still waiting to be added', { n: String(left) })}
      sub={tx('pack.onb.pending.sub', 'Add them now and they get their heroglyph and number.')} cta={tx('pack.onb.pending.cta', 'Add a dog')} to="/heroglyph/name"
      onClose={() => { saveHuman({ dogsPending: { ...p, hidden: true } as HumanProfile['dogsPending'] }).catch(() => null); }} />
  );
}

function Card({ title, sub, cta, to, onClose, tx }: { title: string; sub: string; cta: string; to: string; onClose: () => void; tx: (key: string, fallback: string) => string }) {
  // Vstup aj krst si psov načítajú sami — zvyšok predošlého by ich zmiešal.
  const resetFlow = useDogyptStore((st) => st.reset);
  return (
    <div style={{ ...PACK_BOX.subblock, padding: `${PACK_SPACE.md}px ${PACK_SPACE.lg}px`, display: 'flex', flexDirection: 'column', gap: PACK_SPACE.sm, position: 'relative' }}>
      <button type="button" onClick={onClose} aria-label={tx('pack.onb.pending.close', 'Close')}
        style={{ position: 'absolute', top: PACK_SPACE.xs, right: PACK_SPACE.sm, background: 'none', border: 0, cursor: 'pointer', lineHeight: 0, padding: PACK_SPACE.sm }}>
        <SysIcon name="krizik" size={16} />
      </button>
      <b style={{ fontFamily: FONT_UI, fontSize: PACK_TEXT.body, paddingRight: PACK_SPACE.xl }}>{title}</b>
      <small style={{ fontFamily: FONT_UI, fontSize: PACK_TEXT.label, opacity: 0.75 }}>{sub}</small>
      <Link to={to} onClick={resetFlow}
        className={APP_NEW ? 'pk-b3 pk-b3--lapis' : undefined}
        style={APP_NEW ? { textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 48, flex: 'none' } : {
          alignSelf: 'flex-start', textDecoration: 'none', padding: `${PACK_SPACE.sm}px ${PACK_SPACE.lg}px`, borderRadius: 8,
          background: LAPIS.grad, color: LAPIS.ink, fontFamily: FONT_UI, fontWeight: 600, fontSize: PACK_TEXT.body,
        }}>
        {cta}
      </Link>
    </div>
  );
}
