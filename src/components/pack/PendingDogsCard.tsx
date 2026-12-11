// „ČAKAJÚ NA ZÁPIS" — karta na DOMOVE (11. 12. 2026). /join si pamätá psov, ktorých človek v kroku „Tvoji psi" spomenul,
// ale nezapísal (`human.dogsPending`). Karta ich pripomenie a vedie na existujúce pridanie psa (`/heroglyph/name`,
// ten istý vchod ako „+ PES" v UPRAVIŤ PROFIL). Počet klesá sám: pri prvom zobrazení sa uloží, koľko psov už človek má
// (`baseAlive`/`baseAngels`), a čo pribudlo potom, sa odpočíta. 0 = karta zmizne, × ju schová natrvalo (zápis do profilu).
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '@/i18n/LanguageContext';
import { useDogyptStore } from '@/store/dogyptStore';
import { useProfile, saveHuman, type HumanProfile } from '@/components/pack/profile/packProfile';
import { PACK_BOX, PACK_SPACE, PACK_TEXT, FONT_UI } from '@/components/pack/packTheme';
import { SysIcon } from '@/components/pack/SysIcon';
import { LAPIS } from '@/components/pack/navGoldSkin';
import { APP_NEW } from '@/lib/packFlags';

/** `dogsPending` + naše pomocné polia (typ v packProfile.ts má len alive/angels; zápis ide cez `saveHuman`, ktorý kľúče nefiltruje). */
type Pending = { alive: number; angels: number; baseAlive?: number; baseAngels?: number; hidden?: boolean };

export function PendingDogsCard({ dogs }: { dogs: Array<{ life_status?: string | null }> | null }) {
  const t = useT();
  const tx = (key: string, fallback: string) => { const v = t(key); return v === key ? fallback : v; };
  const resetFlow = useDogyptStore((st) => st.reset);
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

  if (!p || total <= 0 || p.hidden || dogs == null) return null;
  const addedAlive = Math.max(0, (aliveNow ?? 0) - (p.baseAlive ?? aliveNow ?? 0));
  const addedAngels = Math.max(0, (angelsNow ?? 0) - (p.baseAngels ?? angelsNow ?? 0));
  const left = Math.max(0, p.alive - addedAlive) + Math.max(0, p.angels - addedAngels);
  if (left <= 0) return null;

  const title = left === 1
    ? tx('pack.onb.pending.one', '1 dog is still waiting to be added')
    : tx('pack.onb.pending.many', '{n} dogs are still waiting to be added').replace('{n}', String(left));
  const close = () => { saveHuman({ dogsPending: { ...p, hidden: true } as HumanProfile['dogsPending'] }).catch(() => null); };

  return (
    <div style={{ ...PACK_BOX.subblock, padding: `${PACK_SPACE.md}px ${PACK_SPACE.lg}px`, display: 'flex', flexDirection: 'column', gap: PACK_SPACE.sm, position: 'relative' }}>
      <button type="button" onClick={close} aria-label={tx('pack.onb.pending.close', 'Close')}
        style={{ position: 'absolute', top: PACK_SPACE.xs, right: PACK_SPACE.sm, background: 'none', border: 0, cursor: 'pointer', lineHeight: 0, padding: PACK_SPACE.sm }}>
        <SysIcon name="krizik" size={16} />
      </button>
      <b style={{ fontFamily: FONT_UI, fontSize: PACK_TEXT.body, paddingRight: PACK_SPACE.xl }}>{title}</b>
      <small style={{ fontFamily: FONT_UI, fontSize: PACK_TEXT.label, opacity: 0.75 }}>
        {tx('pack.onb.pending.sub', 'Add them now and they get their heroglyph and number.')}
      </small>
      <Link to="/heroglyph/name" onClick={resetFlow}
        className={APP_NEW ? 'pk-b3 pk-b3--lapis' : undefined}
        style={APP_NEW ? { textDecoration: 'none' } : {
          alignSelf: 'flex-start', textDecoration: 'none', padding: `${PACK_SPACE.sm}px ${PACK_SPACE.lg}px`, borderRadius: 8,
          background: LAPIS.grad, color: LAPIS.ink, fontFamily: FONT_UI, fontWeight: 600, fontSize: PACK_TEXT.body,
        }}>
        {tx('pack.onb.pending.cta', 'Add a dog')}
      </Link>
    </div>
  );
}
