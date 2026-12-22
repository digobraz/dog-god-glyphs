// ── OBČIANSTVO V APPKE (22. 12. 2026, Matej „ok ideme na to“) ─────────────────────────────────────
// Ten istý výber hodností ako na webe (`FlowVstupneScreen` · `Ranks`: nadpis, úvod, riadky, šuplík, lapisové CTA),
// len platí App Store alebo Google Play a cenu píše obchod. Vezír od 111 € tu nie je, ostáva na webe.
// Kôš 3 (robím úlohu): žiadna lišta, jedno gesto = šípka späť. Otvára `openClenstvo()`, kreslí `ClenstvoHost` v App.tsx.
//
// 🔴 Apple 3.1.2: pri cene musí stáť, čo človek dostane, že sa platba opakuje a ako sa ruší, plus Podmienky, Súkromie a Obnoviť nákup.
//    Výhody idú zo SERVERA (`stav.ponuka`): čo je vypnuté, sa pri cene nesľubuje.
// 🔴 Kto platí na webe, má tu len „je aktívne“, bez zmienky o webe (Apple 3.1.1) a bez druhého nákupu.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sheets } from '@/lib/styleOnce';
import { SHEET_CARVE, SHEET_PALE } from '@/components/screens/flowPaleSkin';
import { SHEET_PANEL } from '@/components/screens/flowPanel';
import { VSTUPNE_CSS } from '@/components/screens/FlowVstupneScreen';
import { PageTopBar } from '@/components/PageTopBar';
import { useBackClose } from '@/components/pack/diary/useBackClose';
import { PHOTOS_BY_SEAL } from '@/components/pack/profile/photosBySeal';
import { PACK_SPACE } from '@/components/pack/packTheme';
import { useLang, useT } from '@/i18n/LanguageContext';
import { track } from '@/lib/analytics';
import { B3_CSS } from '@/lib/papyrus3d';
import { CLENSTVO_HOTOVO } from '@/lib/clenstvo';
import { APP_PLATFORM } from '@/lib/isApp';
import { kup, mojeClenstvo, obnov, OBCHOD_MENO, ponuka, spravuj, STORE_RANKS, type StavClenstva, type StoreRank } from '@/lib/obchod';

const V = 'heroglyph.flow.vstupne.'; // schválené texty výberu z webu
const HODNOSTI = ['veriaci', ...STORE_RANKS] as const;
type Hodnost = (typeof HODNOSTI)[number];

/** Náhľad na DEV v prehliadači (`?clenstvo=1`), kde obchod nie je. V ostrom balíku vetva vypadne. */
const NAHLAD: { ceny: Partial<Record<StoreRank, string>>; stav: StavClenstva } | null = import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('clenstvo')
  ? { ceny: { akolyta: '3,99 EUR', knaz: '7,99 EUR', vezir: '11,99 EUR' },
      stav: { rank: 'veriaci', zdroj: null, do: null, obnovuje: null, ponuka: { veriaci: { model: 'rychly', kredity: 20 }, akolyta: { model: 'bystry', kredity: 360 }, knaz: { model: 'hlboky', kredity: 720 }, vezir: { model: 'hlboky', kredity: 1080 } } } }
  : null;

export default function ClenstvoVrstva({ odkial, onClose }: { odkial: string; onClose: () => void }) {
  const t = useT();
  const tx = (k: string, v: Record<string, string | number> = {}) => t(`pack.clen.${k}`, { store: OBCHOD_MENO, ...v });
  const { lang } = useLang();
  const navigate = useNavigate();
  const [ceny, setCeny] = useState<Partial<Record<StoreRank, string>> | null>(null);
  const [stav, setStav] = useState<StavClenstva | null>(null);
  const [nacita, setNacita] = useState(true);
  const [pick, setPick] = useState<Hodnost>('akolyta');
  const [busy, setBusy] = useState(false);
  const [sprava, setSprava] = useState('');
  const [hotovo, setHotovo] = useState<string | null>(null);
  useBackClose(onClose);

  const nacitaj = useCallback(async () => {
    setNacita(true); setSprava('');
    const [c, s] = NAHLAD ? [NAHLAD.ceny, NAHLAD.stav] : await Promise.all([ponuka().catch(() => ({})), mojeClenstvo()]);
    setCeny(c); setStav(s); setNacita(false);
    if (s && (STORE_RANKS as string[]).includes(s.rank)) setPick(s.rank as Hodnost);
  }, []);
  useEffect(() => { track('clenstvo_viewed', { odkial }); void nacitaj(); }, [nacitaj, odkial]);

  const mam = stav && stav.rank !== 'veriaci' ? stav : null;
  /** Kúpené v TOMTO obchode = dá sa tu meniť a spravovať. Inak len poďakovanie. */
  const tu = mam?.zdroj === (APP_PLATFORM === 'ios' ? 'apple' : 'google');
  const maCeny = !!ceny && Object.keys(ceny).length > 0;
  const riadky = HODNOSTI.filter((h) => h === 'veriaci' || ceny?.[h]);

  const hotova = (rank: string) => { setHotovo(rank); window.dispatchEvent(new CustomEvent(CLENSTVO_HOTOVO, { detail: rank })); };
  const plat = async () => {
    if (busy) return;
    if (tu && (pick === mam!.rank || pick === 'veriaci')) { void spravuj(); return; }
    if (pick === 'veriaci') { onClose(); return; }
    setBusy(true); setSprava('');
    track('clenstvo_buy', { rank: pick });
    const v = await kup(pick);
    track('clenstvo_result', { rank: pick, v });
    setBusy(false);
    if (v === 'ok') hotova(pick);
    else if (v !== 'zrusene') setSprava(v === 'chyba' ? t(`${V}err`) : tx({ caka: 'pending', iny_ucet: 'other', overuje: 'checking' }[v]));
  };
  const vrat = async () => {
    if (busy) return;
    setBusy(true); setSprava('');
    const v = await obnov();
    setBusy(false);
    if (v !== 'ok') { setSprava(v === 'chyba' ? tx('offline') : tx(v === 'iny_ucet' ? 'other' : 'none')); return; }
    const s = await mojeClenstvo();
    if (s && s.rank !== 'veriaci') hotova(s.rank); else void nacitaj();
  };
  const otvor = (cesta: string) => { onClose(); navigate(cesta); };

  const vyhody = (h: Hodnost) => {
    const p = stav?.ponuka?.[h];
    const n = p?.kredity?.toLocaleString(lang);
    return [
      n && (p?.model ? tx('perkAi', { model: t(`ainubis.chat.v2.${p.model}`), n }) : tx('perkAi0', { n })),
      tx('perkFoto', { f: PHOTOS_BY_SEAL[h] }),
    ].filter(Boolean) as string[];
  };
  const odznak = (h: string, px: number) => <img src={`/web-app/odznaky/dogyptan-${{ veriaci: 0, akolyta: 1, knaz: 2, vezir: 3, farao: 4 }[h] ?? 0}.webp`} width={px} height={px} alt="" />;
  const datum = mam?.do ? new Date(mam.do).toLocaleDateString(lang === 'cs' ? 'cs-CZ' : lang === 'sk' ? 'sk-SK' : lang, { day: 'numeric', month: 'long', year: 'numeric' }) : '';

  return (
    <div className="cl-vrstva hf-pale" role="dialog" aria-modal="true" aria-label={t(`${V}title`)}>
      <Sheets list={[SHEET_PALE, SHEET_CARVE, SHEET_PANEL]} /><style>{B3_CSS}{VSTUPNE_CSS}{CSS}</style>
      <div className="hf-topbar flex-shrink-0"><PageTopBar brandBack onBack={onClose} /></div>
      <div className="hf-stage">
        <div className="vs-col">
          {hotovo || (mam && !tu) ? (
            <div className="cl-hotovo">
              {odznak(hotovo ?? mam!.rank, 128)}
              <h1 className="vs-h1">{t(`pack.seal.${hotovo ?? mam!.rank}`)}</h1>
              <p className="vs-sub">{hotovo ? `${t(`${V}thanks`)} ${t(`pack.seal.${hotovo}`)}.` : tx('active')}</p>
              <button type="button" className="pk-b3 pk-b3--lapis vs-dock" onClick={onClose}>{t(`${V}close`)}</button>
            </div>
          ) : (
            <>
              <h1 className="vs-h1">{t(`${V}title`)}</h1>
              <p className="vs-sub">{t(`${V}intro`)}</p>
              {nacita ? <div className="vs-tiers" aria-busy>{HODNOSTI.map((h) => <div key={h} className="vs-tier pk-skel cl-skel" />)}</div>
                : !maCeny || !stav ? <p role="alert" className="vs-err">{tx('offline')}</p>
                  : (
                    <div className="vs-tiers">
                      {riadky.map((h) => {
                        const on = pick === h;
                        return (
                          <div key={h} className={`vs-tier${on ? ' is-on' : ''}`}>
                            <button type="button" className="vs-row" aria-pressed={on} onClick={() => { setPick(h); setSprava(''); }}>
                              {odznak(h, 44)}
                              <b>{t(`pack.seal.${h}`)}</b>
                              <span className="vs-price">{h === 'veriaci' ? tx('free') : ceny![h]}</span>
                            </button>
                            {on && (
                              <div className="vs-drawer">
                                {mam?.rank === h && <b className="cl-moja">{tx('mine')}{datum && ` ${tx(mam.obnovuje === false ? 'until' : 'renews', { d: datum })}`}</b>}
                                <span>{t(h === 'veriaci' ? `${V}d0` : `${V}tw${HODNOSTI.indexOf(h)}`)}</span>
                                <ul className="cl-vyhody">{vyhody(h).map((x) => <li key={x}>{x}</li>)}</ul>
                                {h !== 'veriaci' && <span className="vs-tiny">{tx('auto')}</span>}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
              {sprava && <p role="alert" className="vs-err">{sprava}</p>}
              <p className="vs-fine cl-pata">
                <button type="button" className="vs-link vs-link--inl" disabled={busy} onClick={() => void vrat()}>{tx('restore')}</button>
                <button type="button" className="vs-link vs-link--inl" onClick={() => otvor('/terms')}>{t('about.footer.terms')}</button>
                <button type="button" className="vs-link vs-link--inl" onClick={() => otvor('/privacy')}>{t('about.footer.privacy')}</button>
              </p>
              {!nacita && (maCeny && stav
                ? <button type="button" className="pk-b3 pk-b3--lapis vs-dock" disabled={busy} aria-busy={busy} onClick={() => void plat()}>
                    {tu && (pick === mam!.rank || pick === 'veriaci') ? tx('manage') : pick === 'veriaci' ? t(`${V}ctaFree`) : t(`${V}ctaPay`, { suma: `${ceny![pick]} ${t(`${V}perMonth`)}` })}
                  </button>
                : <button type="button" className="pk-b3 pk-b3--lapis vs-dock" onClick={() => void nacitaj()}>{t(`${V}retry`)}</button>)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const CSS = `
.cl-vrstva { position: fixed; inset: 0; z-index: 210; display: flex; flex-direction: column; overflow-y: auto; }
/* CTA je pripnuté dole (.vs-dock, 52 px): stĺpec mu nechá miesto, nech na malom telefóne neprekryje „Obnoviť nákup“. */
.cl-vrstva .vs-col { padding-bottom: calc(52px + max(${PACK_SPACE.xl}px, env(safe-area-inset-bottom))); }
.cl-skel { height: 56px; }
.cl-vyhody { margin: 0; padding: 0; padding-inline-start: ${PACK_SPACE.lg}px; list-style: disc; color: #000; }
.cl-moja { color: #000; }
.cl-pata { display: flex; flex-wrap: wrap; justify-content: center; gap: ${PACK_SPACE.xs}px ${PACK_SPACE.lg}px; }
.cl-hotovo { display: flex; flex-direction: column; align-items: center; gap: ${PACK_SPACE.md}px; margin: auto 0; text-align: center; }
.cl-hotovo img { width: 128px; height: 128px; object-fit: contain; }
`;
