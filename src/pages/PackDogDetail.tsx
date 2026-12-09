import { useEffect, useMemo, useRef, useState } from 'react';
import { canStepBack } from '@/lib/stepBack';
import { useT, useLang } from '@/i18n/LanguageContext';
import { fmtNum, intlLocale } from '@/i18n/bcp47';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Download, Loader2, Save, Sparkles, ChevronDown } from 'lucide-react';
import { BrandIcon } from '@/components/pack/BrandIcon';
import { SysIcon } from '@/components/pack/SysIcon';
import { RightGate } from '@/components/pack/RightGate';
import { DEV_NOAUTH, DEV_MOCK_DOG_ROW } from '@/lib/devMockDogs';
import { getAccessibleDogIds } from '@/lib/dogRights';
import { supabase } from '@/integrations/supabase/client';
import { PackLayout } from '@/components/pack/PackLayout';
import { PackLoader } from '@/components/pack/PackLoader';
import { PALE, LAPIS, LAPIS_BTN_SHADOW } from '@/components/pack/navGoldSkin';
import { DogPassport, type FixedRow } from '@/components/pack/DogPassport';
import { WillPanel } from '@/components/pack/WillPanel';
import { PACK_THEME, PILL_CSS, VEIL_CSS, PACK_BOX, PACK_HEAD, PACK_TEXT, PACK_SPACE, PACK_SHADOW, PACK_R, FONT_UI } from '@/components/pack/packTheme';
import { dogTripStats } from '@/lib/dogTripStats';
import { readEvents, readLatest, onDogEventsChange } from '@/lib/dogEvents';
import { TILT_CSS, TILT_PROPS } from '@/components/pack/packTilt';
import { usePackStoreEpoch } from '@/hooks/usePackStoreEpoch';
import { CertificateCard } from '@/components/CertificateCard';
import { HeroglyphFrame } from '@/components/HeroglyphFrame';
import { MemorialControl, memorialT } from '@/components/pack/MemorialControl';
import { useToast } from '@/hooks/use-toast';
import { uploadExtraPhoto, sizedUrl } from '@/services/cloudinaryService';
import { compressFile } from '@/lib/photoIntake';
import { IS_APP } from '@/lib/isApp';
import { openExternal } from '@/lib/appLinks';

// PDF v appke (WebView `download` nestiahne): systémový prehliadač (audit 30. 10. 2026). Na webe nič nemení.
const openPdf = (href: string) => IS_APP ? (e: React.MouseEvent) => { e.preventDefault(); openExternal(href); } : undefined;
import { useDogyptStore } from '@/store/dogyptStore';
import { flagUrl, countryISO2, flagEmojiFromISO2 } from '@/lib/countryGeo';
import { EDGE_BASE } from '@/lib/env';
import { DEV_FULL, APP_NEW } from '@/lib/packFlags';
import { DogSeal, sealOf, sealLabel } from '@/components/pack/profile/dogSeal';
import { useDogSeal } from '@/components/pack/profile/sealStore';
import NavMedallion, { NAV_MEDALLION_CSS } from '@/components/lab/NavMedallion';
import angelIconUrl from '@/assets/angel-icon.svg';
import { exportDogIdPdf } from '@/components/pack/dogIdPdf';
// Vek psa žije v lib/dogAge.ts — tú istú matematiku potrebuje aj svorka na `/pack`.
import { computeAge, type DogAge } from '@/lib/dogAge';
import { HEALTH_KEYS, HEALTH_COLORS, healthLabelKey, type HealthKey } from '@/lib/dogHealth';
import { HandCamera, HandCheck, HandLock, HandCycle } from '@/components/pack/HandIcons';
import { BackButton, BackIcon, BackLinkIcon } from '@/components/pack/BackButton';
import { localizeBreed } from '@/lib/breedDisplay';
import { getSessionUser } from '@/lib/sharedFetch';
import { forgetPackDogs } from '@/lib/packDogsList';

const T = PACK_THEME;
const MESSAGE_MAX = 150;

/**
 * Zápis do `dogs` — kto smie ktorý stĺpec, rozhoduje SERVER (politika
 * `dogs_update_by_right` + trigger `dogs_pawtner_columns`, 20261011), nie filter
 * `.eq('user_id')`: ten by pawtnera s právom vylúčil a bez práva by UPDATE trafil
 * 0 riadkov BEZ CHYBY — a obrazovka by ukázala „uložené". Preto `.select('id')`
 * a prázdny výsledok = chyba.
 */
async function updateDogRow(dogId: string, vals: Record<string, unknown>): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- update s .select() typy `dogs` neprepustia
  const { data, error } = await (supabase as any).from('dogs').update(vals).eq('id', dogId).select('id');
  forgetPackDogs();
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error('No permission to change this dog.');
}

// ── DOG ID — vzhľad dokladu (2026-08-12) ────────────────────────────────────
// Ladí sa TÝMTO blokom, nie inline štýlmi v JSX: layout má dve vetvy (PC / mobil)
// a inline styly by druhú vetvu nevedeli obslúžiť.
// Rovnica namiesto merania: meno rastie cez clamp(), fotka a QR majú pevné
// rozmery, stredný stĺpec je minmax(0,1fr) — nič sa po vykreslení nedomeriava.
// ⚠️ Toto je JS template literal — spätný apostrof v komentári zhodí build.
// ⚠️ Breakpoint 720/721 px je to isté číslo ako v psom bloku na /pack/dogs.
const DOGID_CSS = `
@keyframes did-in{from{opacity:0;transform:translateY(10px);}to{opacity:1;transform:none;}}
.did-card{position:relative;animation:did-in .32s cubic-bezier(.16,1,.3,1) both;}
/* dvojitý rám — doklady majú vnútornú linku, nie jednu hranu */
.did-card::before{content:'';position:absolute;inset:7px;border:1px solid ${PACK_THEME.hairline};border-radius:12px;pointer-events:none;}
/* DOG ID BEZ VONKAJŠEJ KARTY (TEST_BUILD, Matej 25. 10. 2026 — ten istý krok ako profil): doklad stojí
   rovno na hladkom papyruse, sekcie 01–09 si nechávajú svoje karty. */
.did-card.did-flat::before{display:none;}
.did-idzone{position:relative;}

/* CENTROVANÁ OS — vzor je certifikát: všetko na jednej osi, zhora nadol. */
.did-stack{display:flex;flex-direction:column;align-items:center;text-align:center;padding-top:4px;}
/* HLAVIČKA DOKLADU (Matej 13.8.2026: „úplne hore bude v pils len DOG ID ako názov
   dokumentu. číslo psa bude v pils pred slovenskou vlajkou.") — názov dokumentu je
   PILULKA z matrice (.pk-pill v packTheme.ts), nie holý eyebrow text; poradové číslo
   sa presunulo dolu do čipového radu. Tie dve pilulky preto nesmú vyzerať inak než
   pilulky na homepage a v profile — DNA nesie .pk-pill, tu je len typografia a
   rozostupy. */
.did-head{display:flex;flex-direction:column;align-items:center;margin-bottom:16px;}
.did-idpill{font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:10px;letter-spacing:0.26em;text-transform:uppercase;padding:8px 16px;}
/* Poradové číslo = ČÍSLO ⇒ Space Grotesk 600 (strop načítanej váhy), nie Cinzel —
   pravidlo pilulky z packTheme.ts: názov Cinzel, číslo Grotesk. */
/* Výška 30px je spoločná pre všetky TRI čipy v rade (číslo · vlajka · zdravie) —
   inak je jeden o 6 px vyšší a rad vyzerá nedbalo. Preto pevná výška, nie padding. */
.did-numpill{font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:12px;letter-spacing:.02em;height:30px;padding:0 12px;}

/* fotka = KRUH so zlatým prsteňom (ako na certifikáte a na GRIDE) */
.did-photoframe{position:relative;display:block;width:136px;height:136px;border-radius:50%;overflow:hidden;padding:0;background:${T.bg};border:2px solid ${T.accentGold};box-shadow:0 0 0 1px rgba(201,154,63,.45),0 10px 26px rgba(201,154,63,.24);}

.did-main{margin-top:14px;width:100%;}
.did-name{font-family:'Cinzel Decorative','Cinzel',serif;font-weight:600;font-size:clamp(24px,4.4vw,34px);line-height:1.05;letter-spacing:0.02em;text-transform:uppercase;color:${T.ink};overflow-wrap:anywhere;}
.did-chips{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:9px;margin-top:12px;}
.did-health{width:150px;flex:0 0 auto;}

.did-glyph{width:100%;max-width:360px;margin-top:16px;}
.did-meta{margin-top:14px;width:100%;}

/* zlatá vyblednutá čiara medzi identitou a údajmi */
.did-rule{height:2px;margin:20px 0 4px;background:${T.rule};opacity:.9;}

/* späť = holá šípka v STREDE nad blokom (rovnaký tvar ako .tl-back v TRIPSTATS) */
.did-backrow{display:flex;justify-content:center;margin-bottom:16px;}
/* ZÁKLAD je TMAVÝ — to je východiskový šat (prepínač v nastaveniach, packSkin.ts).
   Bledú verziu nesie rodič .pk-paper, ktorý na koreň stránky dáva PackLayout,
   keď je zapnutý papyrus. Prop by sem musel pretiecť cez celý súbor a CSS blok
   sa renderuje raz, takže rodičovský selektor je tu jediná lacná cesta.
   Bledé farby sú tie isté ako v .tl-back (PackTriplist) — komentár vyššie sľubuje
   "rovnaký tvar ako .tl-back v TRIPSTATS", takže to platí aj pre výplň. */
.did-back{display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:50%;background:rgba(0,0,0,0.42);border:1px solid ${T.onDarkBorder};color:${T.onDark};cursor:pointer;transition:border-color .15s,color .15s,background .15s;}
.did-back:hover{border-color:${T.accentGold};color:${T.accentGold};}
.pk-paper .did-back{background:${PALE.soft};border-color:${PALE.border};color:${PALE.ink};}
.pk-paper .did-back:hover{border-color:${T.cardEdge};color:${PALE.deep};background:${T.card};}

@media (max-width:720px){
  .did-photoframe{width:112px;height:112px;}
}

/* HLAVIČKA V APPKE (Matej 4. 11. 2026, nákres plany/nakresy/dogid-2026-11-04): fotka v obruči ako logo na webe,
   číslo = pečať na obruči. Obruč je kresba NavMedallion, tu sa len škáluje; jej vzhľad sa ladí v jeho nákrese.
   Lúče strihá ich vlastná vrstva, nie did-idzone (ten by odrezal rozbaľovač zdravia), hore ich stlmí maska, aby na hornej lište nevznikla hrana. */
.did-idzone.did-hero{margin:0 -16px;padding:0 16px 16px;}
.did-rays{position:absolute;inset:0;overflow:clip;pointer-events:none;-webkit-mask:linear-gradient(180deg,transparent 0,#000 48px);mask:linear-gradient(180deg,transparent 0,#000 48px);}
.did-rays::before{content:'';position:absolute;left:50%;top:96px;width:760px;height:760px;transform:translate(-50%,-50%);background:repeating-conic-gradient(from 0deg,rgba(201,154,63,.15) 0 5deg,transparent 5deg 15deg);-webkit-mask:radial-gradient(circle,#000 22%,transparent 62%);mask:radial-gradient(circle,#000 22%,transparent 62%);}
.did-slot{position:relative;width:176px;height:176px;margin:8px auto 0;--medal-k:1.76;}
.did-medalbtn{position:absolute;inset:0;display:block;padding:0;border:0;background:none;border-radius:50%;cursor:pointer;}
.did-medalbtn .nav-medal-face{font-size:10px;}
.did-medalcam{position:absolute;inset:24px;z-index:10;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(10,10,10,.55);color:${T.card};opacity:0;transition:opacity .15s;}
.did-medalbtn:hover .did-medalcam,.did-medalcam.on{opacity:1;}
.did-seal{position:absolute;left:50%;bottom:-16px;transform:translateX(-50%);z-index:12;display:flex;align-items:center;justify-content:center;min-width:48px;height:48px;padding:0 4px;border:0;border-radius:999px;cursor:pointer;background:conic-gradient(from 59deg,#FCF0C2,#EDCE7C 8%,#D8B052 22%,#AA8129 34%,#C09636 46%,#F7E4A8 58%,#D8B052 72%,#A97F27 86%,#FCF0C2 100%);box-shadow:${PACK_SHADOW.panel};}
.did-seal span{display:flex;align-items:center;justify-content:center;min-width:40px;height:40px;padding:0 8px;border-radius:999px;background:${LAPIS.grad};color:${LAPIS.ink};font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:16px;white-space:nowrap;}
.did-sealtip{position:absolute;left:50%;bottom:-48px;transform:translateX(-50%);z-index:13;white-space:nowrap;padding:4px 12px;border-radius:8px;background:${T.ink};color:${T.card};font-family:'Space Grotesk',sans-serif;font-size:12px;}
.did-name.did-name--app{position:relative;margin:32px 0 0;font-weight:700;}
.did-namelast{white-space:nowrap;}
.did-flagin{display:inline-block;vertical-align:middle;margin-left:12px;line-height:0;}
.did-status{position:relative;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;margin-top:12px;}
.did-status .did-health{width:auto;min-width:112px;}
.did-status .did-healthmenu{position:static;}
.did-lifelbl{font-family:'Space Grotesk',sans-serif;font-weight:500;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:${T.inkWarm};white-space:nowrap;}
.did-hero .did-glyph{position:relative;}
/* PÁS ČÍSEL a kapitoly dokumentov */
.did-strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding:12px 0;margin-bottom:16px;background:${T.cardGrad};border:1px solid ${T.cardEdge};border-radius:16px;box-shadow:${T.cardShadow};text-align:center;}
.did-strip div+div{border-left:1px solid ${T.hairline};}
.did-strip b{display:block;font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:16px;color:${T.ink};}
.did-strip span{font-family:'Space Grotesk',sans-serif;font-size:10px;color:${T.inkWarm};}
.did-docs{display:flex;gap:12px;align-items:center;}
.did-docthumb{position:relative;flex:none;width:112px;aspect-ratio:1080/1527;overflow:hidden;border-radius:8px;box-shadow:${PACK_SHADOW.card};}
.did-docbtns{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px;}
.did-dl{display:flex;align-items:center;justify-content:center;width:100%;min-height:40px;padding:4px 8px;border-radius:8px;border:1px solid ${LAPIS.edge};background:none;color:${LAPIS.edge};font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:10px;letter-spacing:.14em;text-transform:uppercase;text-align:center;text-decoration:none;cursor:pointer;}
.did-dl--on{background:${LAPIS.grad};color:${LAPIS.ink};}
.did-dl[aria-disabled='true']{opacity:.5;cursor:default;}
.did-regen{display:flex;align-items:center;justify-content:center;gap:4px;margin:12px auto 0;background:none;border:0;font-family:'Space Grotesk',sans-serif;font-size:12px;color:${T.inkWarm};text-decoration:underline;cursor:pointer;}
.did-wall{margin:0;font-family:'Space Grotesk',sans-serif;font-style:italic;font-size:14px;color:${T.inkWarm};overflow-wrap:anywhere;}
.did-wallfoot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:12px;font-family:'Space Grotesk',sans-serif;font-size:10px;color:${T.inkWarm};}
.did-angel{display:flex;align-items:center;justify-content:center;gap:8px;margin:24px auto 8px;padding:8px;background:none;border:0;font-family:'Space Grotesk',sans-serif;font-weight:500;font-size:14px;color:${T.alertRed};cursor:pointer;}
.did-angel u{text-underline-offset:4px;}
.did-angel img{width:28px;height:28px;object-fit:contain;filter:brightness(0) saturate(100%) invert(38%) sepia(27%) saturate(1070%) hue-rotate(327deg) brightness(93%) contrast(85%);}
/* ── ŠAT PAPYRUS 3D (hárok map-herne-2026-11-09, O2 až O6) — len pod html.papyrus3d ── */
html.papyrus3d .did-strip{gap:${PACK_SPACE.sm}px;padding:0;margin-bottom:${PACK_SPACE.xl}px;background:none;border:0;box-shadow:none;}
html.papyrus3d .did-strip div{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:${PACK_SPACE.xs}px;padding:${PACK_SPACE.md}px ${PACK_SPACE.xs}px;border:2.5px solid var(--p3d-ink);border-radius:${PACK_R.card}px;background:var(--p3d-card);box-shadow:var(--p3d-lift);}
html.papyrus3d .did-strip div+div{border-left:2.5px solid var(--p3d-ink);}
html.papyrus3d .did-strip b{font-size:${PACK_TEXT.lead}px;line-height:1;}
html.papyrus3d .did-strip span{font-size:${PACK_TEXT.micro}px;line-height:1.2;max-width:100%;overflow-wrap:anywhere;hyphens:auto;}
html.papyrus3d .did-name--app{font-family:'LT Museum',serif;font-weight:400;letter-spacing:0;text-transform:none;} /* písmo: meno */
html.papyrus3d .dic-card{border:2.5px solid var(--p3d-ink);border-radius:${PACK_R.card}px;background:var(--p3d-card);box-shadow:var(--p3d-b3);margin:0 0 ${PACK_SPACE.xl}px;}
html.papyrus3d .dic-card.dic-dark{background:linear-gradient(180deg,color-mix(in srgb,${LAPIS.edge} 72%,white),${LAPIS.deep});border:2.5px solid var(--p3d-ink);margin:0 0 ${PACK_SPACE.xl}px;}
html.papyrus3d .dic-card.dic-trio{margin:0 0 ${PACK_SPACE.xl}px;}
html.papyrus3d .dic-ttl h3{font-family:'LT Museum',serif;font-weight:400;font-size:${PACK_TEXT.lead}px;letter-spacing:0;text-transform:none;} /* písmo: nadpis */
html.papyrus3d .dic-coin{border:2.5px solid var(--p3d-ink);box-shadow:var(--p3d-lift);}
html.papyrus3d .dic-cta.pass-cta{--b3-a:color-mix(in srgb,${LAPIS.edge} 72%,white);--b3-b:${LAPIS.deep};--b3-p:color-mix(in srgb,${LAPIS.deep} 60%,black);--b3-l:${LAPIS.ink};--b3-i:${LAPIS.ink};--b3-r:${PACK_R.card}px;border:2.5px solid var(--b3-l);border-radius:var(--b3-r);background:linear-gradient(180deg,var(--b3-a),var(--b3-b));color:var(--b3-i);box-shadow:var(--p3d-b3);font-family:'LT Museum',serif;font-weight:400;font-size:${PACK_TEXT.h2}px;letter-spacing:0;text-transform:none;margin-bottom:${PACK_SPACE.xl}px;} /* písmo: cta */
html.papyrus3d .did-dl{min-height:48px;border:2.5px solid var(--p3d-ink);border-radius:${PACK_R.card}px;background:linear-gradient(180deg,#fff,var(--p3d-paper));color:var(--p3d-ink);box-shadow:var(--p3d-lift);font-family:'LT Museum',serif;font-weight:400;font-size:${PACK_TEXT.lead}px;letter-spacing:0;text-transform:none;} /* písmo: cta */
html.papyrus3d .did-dl--on{border-color:#EFD79A;background:linear-gradient(180deg,color-mix(in srgb,#16307A 72%,white),#0A1A4A);color:#EFD79A;}
html.papyrus3d .did-angel{min-height:56px;padding:0 ${PACK_SPACE.lg}px;border:2.5px solid var(--p3d-ink);border-radius:${PACK_R.card}px;background:linear-gradient(180deg,color-mix(in srgb,#C8202F 62%,white),#C8202F);color:#fff;--angel-p:#9E1522;box-shadow:inset 0 2px 0 color-mix(in srgb,white 40%,transparent),0 5px 0 var(--angel-p);font-family:'LT Museum',serif;font-weight:400;font-size:${PACK_TEXT.h2}px;} /* písmo: cta */
html.papyrus3d .did-angel u{text-decoration:none;}
/* Psí anjel je farebná kresba z továrne (15. 11. 2026) — nepreferbovať. */
html.papyrus3d .did-angel img{filter:none;width:32px;height:32px;}
`;

// "labrador retriever" → "Labrador Retriever"
function capWords(s: string): string {
  return s
    .replace(/[_-]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

// Zdravotné štíty (parazity/očkovanie/imunita/kĺby) ZANIKLI 13.8.2026. Mali stavy
// `active/due/off` natvrdo — teda vymyslený údaj na dokumente, ktorý má byť
// vysvedčením. Navyše sa `HEALTH_SHIELDS` vyrobili a NIKDE nevykreslili, takže to bol
// mŕtvy kód. Skutočné dátumy sú v `dog_events` (`health.vaxRabies` a spol.) a doklad
// ich už ukazuje v bloku OČKOVANIA — vrátane pečiatky, kedy boli naposledy zapísané.
interface DogRow {
  id: string;
  user_id: string | null;
  dog_name: string | null;
  /** Pečať psa (`sealOf`) — ZAKLADATEĽ len zaplatený; táto stránka ako jediná platbu nefiltruje. */
  payment_status?: string | null;
  cloudinary_main_url: string | null;
  pdf_cert_url: string | null;
  pdf_vertical_url: string | null;
  pdf_horizontal_url: string | null;
  heroglyph_code: string | null;
  breed: string | null;
  country: string | null;
  birth_year: number | null;
  life_status?: string | null;   // FIX9: 'alive' | 'deceased'
  death_date?: string | null;    // FIX9: yyyy-mm-dd, keď deceased
  patron_svg: string | null;
  patron_svg2: string | null;
  selections: Record<string, string> | null;
  grid_message: string | null;
  created_at: string;
  stripe_session_id?: string | null;
  pack_number?: number | null;
  owner_name?: string | null;
  weight_kg?: number | null;
  health_status?: string | null;
  allergies?: string | null;
  conditions?: string | null;
  medication?: string | null;
  diet?: string | null;
}

type Status = 'loading' | 'ready' | 'not-found' | 'error';

// Country flag circle with an offline fallback. The flagcdn image is preferred
// (crisp, matches the GRID), but if it fails to load — third-party host, in-app
// browser, blocked CDN — we draw the flag emoji in the same circle instead of
// leaving the browser's broken-image glyph behind.
function FlagCircle({ src, iso2, label }: { src: string; iso2: string; label: string }) {
  const [failed, setFailed] = useState(false);
  const base: React.CSSProperties = {
    // 30px = spoločná výška čipového radu (číslo · vlajka · zdravie).
    width: 30,
    height: 30,
    borderRadius: '50%',
    justifySelf: 'center',
    border: `1.5px solid ${PACK_THEME.border}`,
    boxShadow: PACK_SHADOW.lift,
    background: '#1a1a1a',
  };

  if (failed) {
    const emoji = flagEmojiFromISO2(iso2);
    return (
      <span
        title={label}
        aria-label={label}
        role="img"
        style={{
          ...base,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 16,
          lineHeight: 1,
          overflow: 'hidden',
        }}
      >
        {emoji}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={label}
      title={label}
      loading="lazy"
      onError={() => setFailed(true)}
      style={{ ...base, objectFit: 'cover' }}
    />
  );
}

export default function PackDogDetail() {
  const t = useT();
  // Dátumy na DOG ID v jazyku APPKY (28. 9. 2026: slovenský doklad písal „May 20, 2016").
  const { lang: appLang } = useLang();
  const appLoc = intlLocale(appLang);
  const navigate = useNavigate();
  // Fallback pre kľúče, ktoré ešte nie sú v i18n — inak by na karte svietil holý kľúč.
  const tx = (k: string, f: string) => { const v = t(k); return v === k ? f : v; };
  const { id } = useParams<{ id: string }>();
  const [dog, setDog] = useState<DogRow | null>(null);
  const dogSeal = useDogSeal(dog?.id, sealOf(dog));
  const [status, setStatus] = useState<Status>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [regenerating, setRegenerating] = useState(false);
  const [packNumber, setPackNumber] = useState<number | null>(null);
  const { toast } = useToast();

  const [messageDraft, setMessageDraft] = useState('');
  const [messageSaving, setMessageSaving] = useState(false);
  const [messageDirty, setMessageDirty] = useState(false);

  const [showCert, setShowCert] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [wallOpen, setWallOpen] = useState(false);
  const [idPdfBusy, setIdPdfBusy] = useState(false);
  // Závet — panel nad dokladom. Otvára ho ✎ pri bloku ZÁVET, jeho červené pomlčky
  // aj tlačidlo v zdieľacom rade; všetky tri vedú na to isté miesto.
  // Štvrtý vchod (8. 10. 2026): modul ZÁVET na obrazovke DOG ID · MODULY → `?panel=will`.
  const [searchParams] = useSearchParams();
  const [willOpen, setWillOpen] = useState(searchParams.get('panel') === 'will');
  const [memorialOpen, setMemorialOpen] = useState(false);
  const [memorialStep, setMemorialStep] = useState<'confirm' | 'date'>('confirm');
  // SECTIONS NAV — jedna otvorená dlaždica naraz (Health/Training/Journal). accordion.
  const [openTile, setOpenTile] = useState<null | 'health' | 'training' | 'journal'>(null);
  const toggleTile = (t: 'health' | 'training' | 'journal') =>
    setOpenTile((cur) => (cur === t ? null : t));

  // Profile panel ref — po otvorení smooth-scroll naň (najmä mobile, kde je pod Prayers).

  // Hlavné foto (avatar) — zmena updatuje cloudinary_main_url a hneď volá handleRegenerate(),
  // takže sa prepečie aj certifikát a share karta (viď onMainPhotoPicked nižšie).
  const mainPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingMain, setUploadingMain] = useState(false);

  // HEALTH STATUS — meniteľný badge; persists to DB via healthStatus field.
  const [healthStatus, setHealthStatus] = useState<HealthKey>('healthy');
  const [healthOpen, setHealthOpen] = useState(false);
  // Weight — editable inline, saves to DB via weightKgDb.
  const [weightEditing, setWeightEditing] = useState(false);
  const [weightDraft, setWeightDraft] = useState('');
  // HEALTH — editable fields from DB
  const [weightKgDb, setWeightKgDb] = useState<string>('');
  const [allergiesDb, setAllergiesDb] = useState<string>('');
  const [conditionsDb, setConditionsDb] = useState<string>('');
  const [medicationDb, setMedicationDb] = useState<string>('');
  const [dietDb, setDietDb] = useState<string>('');
  const [healthSaving, setHealthSaving] = useState(false);

  // Save one or more health fields to DB.
  const saveHealthFields = async (fields: Partial<Record<'weight_kg' | 'allergies' | 'conditions' | 'medication' | 'diet' | 'health_status', string | number | null>>) => {
    if (!dog?.id) return;
    setHealthSaving(true);
    try {
      const { data: { user } } = await getSessionUser();
      if (!user) throw new Error('Not authenticated');
      await updateDogRow(dog.id, fields);
      toast({ title: t('pack.dog.toastSaved') });
    } catch (err) {
      toast({
        title: t('pack.dog.toastCouldNotSave'),
        description: err instanceof Error ? err.message : t('pack.dog.toastUnknownError'),
        variant: 'destructive',
      });
    } finally {
      setHealthSaving(false);
    }
  };

  useEffect(() => {
    let mounted = true;

    async function load() {
      if (!id) {
        setStatus('not-found');
        return;
      }
      // 🔴 POD `DEV_NOAUTH` SA SUPABASE NEVOLÁ (lock v CLAUDE.md) — a `if (!user) return`
      // nižšie by stránku nechalo na „NAČÍTAVAM" navždy. Atrapa je v `lib/devMockDogs.ts`,
      // spoločná s hubom a homepage; nekopíruj ju, zapoj ju.
      if (DEV_NOAUTH) {
        if (!mounted) return;
        const row = DEV_MOCK_DOG_ROW as unknown as DogRow;
        setDog(row);
        setMessageDraft(row.grid_message ?? '');
        setWeightKgDb(row.weight_kg != null ? String(row.weight_kg) : '');
        setStatus('ready');
        return;
      }
      // Kolo 2 (24. 11. 2026): `getSession()` (uložená session) namiesto `getUser()` — ten čaká na zámok tokenu
      // a sieť; pri súbežnom obnovení tokenu viselo „RECALCULATING" ~4,5 s bez jediného volania.
      // `if (!user) return` navyše nechalo loader navždy, keď session chýbala → teraz chyba, nie večné načítavanie.
      const { data: { session: authSession } } = await supabase.auth.getSession();
      const user = authSession?.user;
      if (!user) {
        if (mounted) { setErrorMsg('Not authenticated'); setStatus('error'); }
        return;
      }

      // ── B3c: ČÍTANIE detailu sa pýta PRÁV, zápisy nižšie NIE ──────────────
      // ⚠️ Tento súbor má `.eq('user_id', …)` ŠTYRIKRÁT, ale len TOTO je čítanie.
      // Zvyšné tri sú `update()` — stráže zápisu, a tie sú dnes JEDINÁ ochrana
      // psa na serveri (serverové vynútenie práv patrí k B3b a zatiaľ nie je).
      // Preto sa nedotýkajú: pawmate má vidieť, nie zapisovať.
      //
      // ⚠️ A prečo sa tu NEPOUŽIJE `.in('id', accessIds)` ako inde: tento dotaz
      // ako JEDINÝ z ôsmich nefiltruje `payment_status`, takže dnes ukáže aj
      // NEZAPLATENÉHO psa (na LIVE ich je 6). `my_dog_rights()` vracia len
      // zaplatených ⇒ výmena „jedna za druhú" by tých šesť ľudí pripravila
      // o detail vlastného psa. Právo teda vlastnícku podmienku iba ODOBERIE,
      // keď k psovi prístup mám — nikdy ju nenahrádza.
      const accessIds = await getAccessibleDogIds();
      const viaRights = !!id && !!accessIds && accessIds.includes(id);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let dogQuery = (supabase as any)
        .from('dogs')
        .select(
          'id, user_id, dog_name, payment_status, cloudinary_main_url, pdf_cert_url, pdf_vertical_url, pdf_horizontal_url, heroglyph_code, breed, country, birth_year, life_status, death_date, patron_svg, patron_svg2, selections, grid_message, created_at, pack_number, owner_name, weight_kg, health_status, allergies, conditions, medication, diet',
        )
        .eq('id', id);
      if (!viaRights) dogQuery = dogQuery.eq('user_id', user.id);
      const { data, error } = await dogQuery
        .maybeSingle() as { data: DogRow | null; error: { message: string } | null };

      if (!mounted) return;
      if (error) {
        setErrorMsg(error.message);
        setStatus('error');
        return;
      }
      if (!data) {
        setStatus('not-found');
        return;
      }
      setDog(data);
      // Fallback for dogs bought before grid_message column was populated (message lived in selections.dogMessage).
      setMessageDraft(data.grid_message ?? data.selections?.dogMessage ?? '');
      // Populate health fields from DB
      if (mounted) {
        setWeightKgDb(data.weight_kg != null ? String(data.weight_kg) : '');
        setAllergiesDb(data.allergies ?? '');
        setConditionsDb(data.conditions ?? '');
        setMedicationDb(data.medication ?? '');
        setDietDb(data.diet ?? '');
        // Pre-fill healthStatus from DB if set
        if (data.health_status) {
          const validKeys: HealthKey[] = HEALTH_KEYS;
          if (validKeys.includes(data.health_status as HealthKey)) {
            setHealthStatus(data.health_status as HealthKey);
          }
        }
      }
      setStatus('ready');

      // pack_number is stored directly on dogs row (set by seal_pack_number at payment).
      if (mounted && data.pack_number != null) setPackNumber(data.pack_number);
    }

    load();
    return () => {
      mounted = false;
    };
  }, [id]);

  // Rehydrate global store so CertificateCard's HeroglyphFrame (reads selections/
  // ownerName/patronSvg from the store, not props) renders THIS dog's symbol.
  // Without this, a fresh magic-link login or a 2nd dog shows an empty/wrong
  // heroglyph on the on-page certificate. Mirrors WelcomeScreen rehydration.
  useEffect(() => {
    if (!dog) return;
    const s = useDogyptStore.getState();
    if (dog.dog_name) s.setDogName(dog.dog_name);
    if (dog.owner_name) s.setOwnerName(dog.owner_name);
    if (dog.cloudinary_main_url) s.setDogPhotoUrl(dog.cloudinary_main_url);
    if (dog.patron_svg) s.setPatronSvg(dog.patron_svg);
    if (dog.patron_svg2) s.setPatronSvg2(dog.patron_svg2);
    if (dog.selections) {
      Object.entries(dog.selections).forEach(([k, v]) => {
        if (typeof v === 'string') s.setSelection(k, v);
      });
    }
  }, [dog]);

  const issuedDate = useMemo(() => {
    if (!dog?.created_at) return '';
    try {
      return new Date(dog.created_at).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return '';
    }
  }, [dog]);

  // Ten istý dátum v jazyku používateľa — pre tooltip „V Dogypte od…". `issuedDate`
  // vyššie ostáva en-GB zámerne: ide na CERTIFIKÁT, a ten je anglický dokument.
  const issuedDateLocal = useMemo(() => {
    if (!dog?.created_at) return '';
    try {
      return new Date(dog.created_at).toLocaleDateString(appLoc, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return '';
    }
  }, [dog, appLoc]);

  // Cert # = plain number, NO leading zeros (Matej lock 2026-06-07): "# 1" not "#00001".
  const certNumber = useMemo(() => {
    if (packNumber) return `#${packNumber}`;
    if (dog?.id) return `#${dog.id.slice(0, 8).toUpperCase()}`;
    return '#—';
  }, [dog, packNumber]);

  const handleSaveMessage = async () => {
    if (!dog?.id || messageSaving) return;
    setMessageSaving(true);
    try {
      const next = messageDraft.trim().slice(0, MESSAGE_MAX);
      const { data: { user } } = await getSessionUser();
      if (!user) throw new Error('Not authenticated');
      await updateDogRow(dog.id, { grid_message: next || null });
      setDog({ ...dog, grid_message: next || null });
      setMessageDirty(false);
      setWallOpen(false);
      toast({ title: t('pack.dog.toastMessageSaved'), description: t('pack.dog.toastMessageSavedDesc') });
    } catch (err) {
      toast({
        title: t('pack.dog.toastCouldNotSave'),
        description: err instanceof Error ? err.message : t('pack.dog.toastUnknownError'),
        variant: 'destructive',
      });
    } finally {
      setMessageSaving(false);
    }
  };

  const handleIdPdf = async () => {
    if (!dog?.id || idPdfBusy) return;
    setIdPdfBusy(true);
    try {
      const { handed, photoOk } = await exportDogIdPdf({
        dogId: dog.id, dogName, number: certNumber,
        photoUrl: dog.cloudinary_main_url ? sizedUrl(dog.cloudinary_main_url, 480) : null,
        glyphNode: document.querySelector('.did-glyph'),
        fixedRows: fixedIdentityRows, tx, loc: intlLocale(appLang),
      });
      if (!handed) toast({ title: t('pack.dog.docIdNoShare') });
      else if (!photoOk) toast({ title: tx('pack.sos.card.noPhotoPdf', 'The photo did not make it into the PDF. Try again.') });
    } catch (err) {
      toast({ title: t('pack.dog.docIdFailed'), description: err instanceof Error ? err.message : t('pack.dog.toastUnknownError'), variant: 'destructive' });
    } finally {
      setIdPdfBusy(false);
    }
  };

  const handleChangeMainPhoto = () => mainPhotoInputRef.current?.click();

  const handleMainPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !dog?.id) return;
    setUploadingMain(true);
    try {
      // `stripe_session_id` klient od P1 (20261011) nevidí — nové fotky idú do priečinka psa.
      const sessionFolder = dog.id;
      // Zmenšiť pred nahraním (fotka z mobilu má 10+ MB) — rovnako ako profilovka a titulka (audit 30. 10. 2026).
      const { blob } = await compressFile(file);
      const result = await uploadExtraPhoto(blob, sessionFolder, 0);
      const { data: { user } } = await getSessionUser();
      if (!user) throw new Error('Not authenticated');
      await updateDogRow(dog.id, { cloudinary_main_url: result.secureUrl });
      setDog({ ...dog, cloudinary_main_url: result.secureUrl });
      useDogyptStore.getState().setDogPhotoUrl(result.secureUrl);
      toast({ title: t('pack.dog.toastPhotoUpdated'), description: t('pack.dog.toastPhotoUpdatedDesc') });
      // The photo is baked into the certificate PDF and the share card, and /dog
      // renders the share card as its image + og:image. Without this the swap
      // would only change the avatar in /pack while the whole outside world kept
      // seeing the old dog. generate-pdfs re-bakes both, server-side.
      void handleRegenerate();
    } catch (err) {
      toast({
        title: t('pack.dog.toastUploadFailed'),
        description: err instanceof Error ? err.message : t('pack.dog.toastUnknownError'),
        variant: 'destructive',
      });
    } finally {
      setUploadingMain(false);
    }
  };

  const handleRegenerate = async () => {
    if (!dog?.id || regenerating) return;
    setRegenerating(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
      const res = await fetch(`${EDGE_BASE}/generate-pdfs`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ dogId: dog.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      const urls = json?.urls || {};
      // Functional update: a photo swap calls this straight after its own
      // setDog, so `dog` in this closure is still the pre-swap row — spreading
      // it would put the old photo back on screen.
      setDog((prev) => (prev ? {
        ...prev,
        pdf_cert_url: urls.cert ?? prev.pdf_cert_url,
        pdf_vertical_url: urls.vertical ?? prev.pdf_vertical_url,
        pdf_horizontal_url: urls.horizontal ?? prev.pdf_horizontal_url,
      } : prev));
      toast({ title: t('pack.dog.toastCertReady'), description: t('pack.dog.toastCertReadyDesc') });
    } catch (err) {
      toast({
        title: t('pack.dog.toastCouldNotGenerate'),
        description: err instanceof Error ? err.message : t('pack.dog.toastUnknownError'),
        variant: 'destructive',
      });
    } finally {
      setRegenerating(false);
    }
  };

  // Auto-generate PDFs on first view if any are missing. This is the reliable
  // server-side path: the buyer always reaches this page via the email magic
  // link, and the request is held by the browser (~30s) so there's no
  // background-task time limit. Covers the "closed the tab on /welcome" case.
  const autoGenFired = useRef(false);
  useEffect(() => {
    if (!dog || autoGenFired.current || regenerating) return;
    const missing = !dog.pdf_cert_url || !dog.pdf_vertical_url || !dog.pdf_horizontal_url;
    if (missing) {
      autoGenFired.current = true;
      void handleRegenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dog]);

  if (status === 'loading') {
    if (APP_NEW) return <PackLoader />;
    return (
      <PackLayout>
        <div className="flex items-center justify-center py-16" style={{ color: T.inkDim }}>
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          <span style={{ fontFamily: FONT_UI, letterSpacing: '0.26em', fontSize: 10 }}>
            {t('pack.dog.loading')}
          </span>
        </div>
      </PackLayout>
    );
  }

  if (status === 'not-found') {
    return (
      <PackLayout>
        <NotFoundBox />
      </PackLayout>
    );
  }

  if (status === 'error' || !dog) {
    return (
      <PackLayout>
        <ErrorBox message={errorMsg} />
      </PackLayout>
    );
  }

  const dogName = dog.dog_name || t('pack.dog.unnamed');
  // Posledné slovo mena drží vlajku pri sebe, aby pri zalomení neostala sama na riadku.
  const nameCut = dogName.trimEnd().lastIndexOf(' ') + 1;
  const nameHead = dogName.slice(0, nameCut);
  const nameLast = dogName.slice(nameCut);
  const ownerName = dog.owner_name || '';
  const heroglyphCode = dog.heroglyph_code || 'H-XX-XX-XX-XX-XX-XX-XX-XX-XX-XX-XX';
  // FIX9 Memorial: deceased pes → vek zamrzne ku dňu úmrtia (frozen "Lived his best
  // life · N days"), a druhé, živé počítadlo ráta dni v anjelskej podobe (death → dnes).
  const isDeceased = dog.life_status === 'deceased';
  const deathDate = dog.death_date ? new Date(dog.death_date) : null;
  // Deceased bez zapísaného dátumu úmrtia (majiteľ ešte nedoplnil) — asOf by bez tejto
  // poistky spadol na `undefined` = počíta sa k dnešku a "Lived his best life" počítadlo
  // by majiteľovi rástlo deň čo deň, akoby pes stále žil. Radšej vek vôbec nezobraziť.
  const awaitingDeathDate = isDeceased && !deathDate;
  const age = awaitingDeathDate
    ? null
    : computeAge(dog.selections, dog.birth_year, isDeceased && deathDate ? deathDate : undefined);
  const angelDays = deathDate
    ? Math.max(0, Math.floor((Date.now() - deathDate.getTime()) / 86_400_000))
    : null;
  const deathDateLabel = deathDate
    ? deathDate.toLocaleDateString(appLoc, { day: 'numeric', month: 'short', year: 'numeric' })
    : null;
  // Birthday for the STATS calendar markers (real birthday + 6 human-year birthdays).
  const sel = (dog.selections ?? {}) as Record<string, unknown>;
  const birthMonth = Number(sel.birthdayMonth) || null;
  const birthDay = Number(sel.birthdayDay) || null;
  const birthYear = Number(sel.birthdayYear) || dog.birth_year || null;

  // PLEMENO · NARODENIE · POHLAVIE (13.8.2026). Tieto tri sa dovtedy vypočítali a NIKDE
  // sa nevykreslili — `breed` aj `birthDateLabel` boli mŕtve premenné po zrušenom
  // zdravotnom prehľade. Doklad psa bez nich neobstojí: veterinár sa pýta práve na ne.
  // Nejdú cez kvíz, sedia v `dogs`/`selections` od kúpy heroglyfu (plemeno je zapečené
  // v samotnom glyfe) — preto sa na doklad posielajú ako read-only `FixedRow`.
  const breed = (dog.breed || (typeof sel.breed === 'string' ? sel.breed : '') || '').trim();
  const birthDateLabel =
    birthYear && birthMonth && birthDay
      ? new Date(birthYear, birthMonth - 1, birthDay).toLocaleDateString(appLoc, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : birthYear
        ? String(birthYear)
        : null;

  // Pronouns — derived from dog gender (king=he / queen=she); neutral they/their
  // when unknown. dogGender values: 'king' | 'queen' (see heroglyphSymbols).
  const dogGender = typeof sel.dogGender === 'string' ? sel.dogGender : '';
  const P =
    dogGender === 'queen'
      ? { subj: 'she', poss: 'her' }
      : dogGender === 'king'
        ? { subj: 'he', poss: 'his' }
        : { subj: 'they', poss: 'their' };
  const Poss = P.poss.charAt(0).toUpperCase() + P.poss.slice(1); // sentence-start

  // Vlajka — rovnaká ako na GRIDE (flagcdn ISO2 krúžok), default SK.
  const origin = dog.country || (typeof sel.country === 'string' ? sel.country : '');
  const flagIso = countryISO2(origin) || 'sk';
  // w160 (nie w40) — 28px krúžok na retine potrebuje 2–3× hustotu, inak rozmazané.
  const dogFlagUrl = flagUrl(flagIso, 160);

  // Read-only riadky navrch IDENTITY. `null` = údaj chýba → doklad ukáže TLMENÚ pomlčku,
  // nie červenú: červená znamená „doplň to", a tieto sa doplniť nedajú (heroglyph dáta).
  const fixedIdentityRows: Record<string, FixedRow[]> = {
    identity: [
      { i18n: 'pack.dog.rowBreed', labelEN: 'Breed', value: breed ? (appLang === 'sk' ? localizeBreed(breed, appLang) : capWords(breed)) : null },
      { i18n: 'pack.dog.rowBorn', labelEN: 'Born', value: birthDateLabel },
      {
        i18n: 'pack.dog.rowSex',
        labelEN: 'Sex',
        value: dogGender === 'queen'
          ? tx('pack.dog.sexFemale', 'Female')
          : dogGender === 'king'
            ? tx('pack.dog.sexMale', 'Male')
            : null,
      },
    ],
  };

  return (
    <PackLayout onBack={() => (canStepBack() ? navigate(-1) : navigate('/pack/dogs'))} backLabel={t('pack.tree.title')}>
      {/* `PackDogWizard` (krok „Prayer of Presence") tu bol vypnutý od 3. 8. 2026 a
          24. 8. zanikol úplne — stál na starom číslovanom stave prehliadky (`dogypt_wz==='2'`)
          a sľuboval modlitby, ktoré z appky odišli 6. 8. Nový scenár (AInubis) má krok
          psa vlastný, viď `plany/wizard-ainubis.md` (nákres 04 „Moja svorka"). */}
      {/* Späť do MY PACK — jediná vec, ktorá v tomto riadku zostala (Matej 6.8.:
          „pri kliknutí na psa by mala byť hore šípka dozadu na /dogs nie? dáva mi to
          celkom zmysel"). Mieri na `/pack/dogs`, nie na `/pack`: k psovi sa chodí z hubu.
          12.8.2026: z textového odkazu vľavo sa stala HOLÁ ŠÍPKA V STREDE NAD BLOKOM —
          rovnaký tvar ako `.tl-back` v PackTriplist (TRIPSTATS), aby mal `/pack` jeden
          spôsob návratu. Kruh má vlastné tmavé pozadie, lebo leží MIMO bledej karty.
          ZMAZANÉ 6.8.: odkaz „POZRI NA WALL #<n>" (Matej: „daj to celkom preč mne to tam
          nedáva zmysel"). */}
      {/* 27. 9. 2026: vlastný riadok so šípkou POD logom („.did-backrow“) zanikol — Matej:
          „tu je velka medzera hore“. Šípka je odteraz v spoločnom hornom rade (PackTopRow cez
          PackLayout), ako na triplist, príbehu a kvízoch; obsah začína na PACK_TOPROW.content. */}

      <div className="flex flex-col gap-5 md:gap-6">

        {/* DOG ID — JEDNA KARTA (Matej 2026-08-12: „bude to len jedna karta, 1 blok
            podobajúci sa na ID"). Predtým to boli DVA bloky pod sebou: identita
            (fotka v strede) + pas (DogPassport s vlastným rámom). Doklad má jeden
            rám, jednu hlavičku a jedno sériové číslo — preto sa zlúčili a fotka
            išla DOĽAVA, ako na občianskom. Poradie čítania: kto (foto) → meno a
            stav → heroglyf → QR → údaje. */}
        <div className="grid grid-cols-1 gap-5 md:gap-6 items-stretch">

          <section
            className={`did-card${APP_NEW ? ' did-flat' : ''}`}
            style={APP_NEW ? { padding: '0 0 24px' } : {
              background: T.cardGrad,
              border: `1.5px solid ${T.cardEdge}`,
              borderRadius: 16,
              padding: '16px 24px 24px',
              boxShadow: T.cardShadow,
            }}
          >
            {/* Pilulky doklade sú TIE ISTÉ ako na homepage/profile — DNA je v matrici,
                nie tu. PILL_CSS musí stáť PRED DOGID_CSS, aby ho typografia pilulky
                nižšie prebila (rovnaká špecificita, rozhoduje poradie). */}
            <style>{PILL_CSS}</style>
            <style>{DOGID_CSS}</style>

            {/* Identitná zóna je vlastný `relative` obal — dokumentový panel
                (profileOpen) sa prekrýva LEN cez ňu. Keby ostal na `<section>`,
                po zlúčení s pasom by prekryl celý dokument (aj 1500 px údajov). */}
            <div className={`did-idzone${APP_NEW ? ' did-hero' : ''}`}>
            {APP_NEW && <><style>{NAV_MEDALLION_CSS}</style><span className="did-rays" /></>}

            {/* FRONT — identity (always rendered; defines the block height) */}
            <div className="did-front">

            {/* — Ikona v rohu (Dokumenty). „Report lost dog" (soon) zmazaný 31. 10. 2026 — nikdy nefungoval. — */}
            {!APP_NEW && <div className="absolute flex items-center gap-2" style={{ top: 4, right: 4, zIndex: 4 }}>
              <IconBtn
                icon={<BrandIcon name="document" size={16} tint="gold" />}
                label={t('pack.dog.profileDocumentsTooltip')}
                active={profileOpen}
                onClick={() => setProfileOpen((v) => !v)}
              />
            </div>}

            {/* CENTROVANÁ OS ako na certifikáte (Matej 12.8.: „skúsme to teda predsa
                len centrovať podobne ako je to na certifikáte"). Fotka je KRUH —
                obdĺžnikový pokus bol chyba, ktorú si nikto neobjednal. */}
            <div className="did-stack">

            {/* Pilulka „DOG ID“ nad fotkou zanikla 27. 9. 2026 (Matej: „to dog id v chipe hore
                daj preč“). Kľúč pack.dog.idTitle sa nemaže. */}

            {/* Foto — kruh, zlatý prsteň; hover (PC) / tap (mobile) = zmena, ako avatar majiteľa */}
            {APP_NEW ? (
              <div className="did-slot">
                <RightGate right="dog.photo" dogId={dog.id} lock="corner">
                <button
                  type="button"
                  onClick={handleChangeMainPhoto}
                  disabled={uploadingMain}
                  aria-label={t('pack.dog.ariaChangePhoto')}
                  className="did-medalbtn"
                >
                  <NavMedallion
                    still
                    face={dog.cloudinary_main_url
                      ? <img src={sizedUrl(dog.cloudinary_main_url, 480)} alt={dogName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : (
                        <span className="flex flex-col items-center justify-center" style={{ color: T.inkStrong, fontFamily: FONT_UI, fontSize: 10, letterSpacing: '0.22em', gap: 4 }}>
                          {APP_NEW ? <SysIcon name="foto" size={20} /> : <HandCamera size={16} aria-hidden="true" />}
                          {t('pack.dog.noPhoto')}
                        </span>
                      )}
                  />
                  <span className={`did-medalcam${uploadingMain ? ' on' : ''}`}>
                    {uploadingMain ? <Loader2 className="h-5 w-5 animate-spin" /> : (APP_NEW ? <SysIcon name="foto" size={24} /> : <HandCamera size={20} />)}
                  </span>
                </button>
                </RightGate>
                <NumberSeal number={certNumber} since={issuedDateLocal} />
              </div>
            ) : (
            <RightGate right="dog.photo" dogId={dog.id} lock="corner">
            <button
              type="button"
              onClick={handleChangeMainPhoto}
              disabled={uploadingMain}
              aria-label={t('pack.dog.ariaChangePhoto')}
              className="did-photoframe group"
              style={{ cursor: uploadingMain ? 'progress' : 'pointer' }}
            >
              {dog.cloudinary_main_url ? (
                <img src={sizedUrl(dog.cloudinary_main_url, 480)} alt={dogName} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
              ) : (
                /* Prázdny kruh musí POZÝVAŤ, nie konštatovať. Od 28. 8. 2026 sa dá fotka
                   vo flow preskočiť, takže psi bez tváre vznikajú bežne — a jediné, čo
                   sem dovtedy pozývalo, bola kamera pod hoverom. Na mobile hover nie je,
                   takže 89 % ľudí nemalo z čoho vyčítať, že kruh je tlačidlo.
                   ⚠️ Text ostáva na kľúči `pack.dog.noPhoto` (preložený v 18 jazykoch) —
                   pozvanie nesie IKONKA, nie nové anglické slovo v 16 jazykoch. */
                <div
                  className="flex flex-col items-center justify-center h-full"
                  style={{ color: T.inkFaint, fontFamily: FONT_UI, fontSize: 10, letterSpacing: '0.22em', gap: 4 }}
                >
                  {APP_NEW ? <SysIcon name="foto" size={20} /> : <HandCamera size={16} aria-hidden="true" />}
                  {t('pack.dog.noPhoto')}
                </div>
              )}
              <span
                className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ background: 'rgba(10,10,10,0.55)', color: T.card, borderRadius: '50%' }}
              >
                {uploadingMain ? <Loader2 className="h-5 w-5 animate-spin" /> : (APP_NEW ? <SysIcon name="foto" size={24} /> : <HandCamera size={20} />)}
              </span>
            </button>
            </RightGate>
            )}
            <input
              ref={mainPhotoInputRef}
              type="file"
              accept="image/*"
              onChange={handleMainPhotoChange}
              style={{ display: 'none' }}
            />

            {/* Meno + pulzujúca „alive" bodka vľavo (FIX9: deceased → statický anjelský znak, žiadny pulz) */}
            {APP_NEW ? (
              <div className="did-main">
                {/* Písmo podľa NAJDLHŠIEHO slova, nie merané po vykreslení: dlhé meno sa tak zmestí aj s vlajkou. */}
                <h1 className="did-name did-name--app" style={{ fontSize: nameFontPx(dogName) }}>
                  {isDeceased && <AngelDot />}
                  {nameHead}
                  <span className="did-namelast">
                    {nameLast}
                    {/* PEČAŤ (6. 11. 2026) — DOG ID je vlastný pes, preto aj prerušovaný VERIACI. */}
                    <DogSeal tier={dogSeal} own label={sealLabel(dogSeal, (k, f) => { const v = t(k); return v === k ? f : v; })} />
                    <span className="did-flagin">
                      <FlagCircle src={dogFlagUrl} iso2={flagIso} label={origin || t('pack.dog.defaultCountry')} />
                    </span>
                  </span>
                </h1>
                <div className="did-status">
                  <div className="did-health">
                    {isDeceased ? <InLovingMemoryBadge /> : (
                      <HealthBadge
                        centered
                        status={healthStatus}
                        open={healthOpen}
                        onToggle={() => setHealthOpen((v) => !v)}
                        onSelect={(k) => {
                          setHealthStatus(k);
                          setHealthOpen(false);
                          void saveHealthFields({ health_status: k });
                        }}
                      />
                    )}
                  </div>
                  {!isDeceased && age && (
                    <>
                      <span className="did-lifelbl">{t('pack.dog.livingBestLife')}</span>
                      <BestLifeBadge age={age} />
                    </>
                  )}
                </div>
              </div>
            ) : (
            <div className="did-main">
              <div className="flex items-center justify-center" style={{ gap: 10 }}>
                {isDeceased ? <AngelDot /> : <AliveDot />}
                <h1 className="did-name">{dogName}</h1>
              </div>

              {/* Čipy: číslo · vlajka (krúžok ako na GRIDE) · Health.
                  Vlajka — bez badge rámu. Emoji fallback: flagcdn je cudzí CDN a nie
                  je dostupný všade (Gmail in-app browser, 2026-07-26 → namiesto
                  vlajky sa kreslil iOS „?"). Bez fallbacku ostane po zlyhaní tmavý
                  štvorec s otáznikom, čo vyzerá ako rozbitá stránka. */}
              <div className="did-chips">
                {/* Poradové číslo psa — pilulka PRED vlajkou (Matej 13.8.2026). Hore
                    v hlavičke ostáva len názov dokumentu. Dátum vstupu do DOGYPTU visí
                    na tejto pilulke ako tooltip: číslo aj dátum odpovedajú na to isté
                    („odkedy je pes v Dogypte"), takže patria k sebe, nie pod nadpis. */}
                <NumberPill number={certNumber} since={issuedDateLocal} />
                <FlagCircle
                  src={dogFlagUrl}
                  iso2={flagIso}
                  label={origin || t('pack.dog.defaultCountry')}
                />
                {/* Health — FIX9: deceased pes = needitovateľný memoriálny čip, žiadny dropdown.
                    Obal s pevnou šírkou je nutný: HealthBadge má vnútri `w-full` (dedičstvo po
                    starom rade, kde bol v grid stĺpci `1fr`) a bez obalu by v čipovom rade
                    roztiahol zelený pruh cez celý stredný stĺpec. */}
                <div className="did-health">
                {isDeceased ? <InLovingMemoryBadge /> : (
                  <HealthBadge
                    status={healthStatus}
                    open={healthOpen}
                    onToggle={() => setHealthOpen((v) => !v)}
                    onSelect={(k) => {
                      setHealthStatus(k);
                      setHealthOpen(false);
                      void saveHealthFields({ health_status: k });
                    }}
                  />
                )}
                </div>
              </div>
            </div>
            )}

            {/* Heroglyf — čierny, na šírku stredného stĺpca */}
            <div className="did-glyph">
              <HeroglyphFrame
                showOwner
                style={{ width: '100%', maxWidth: '100%', height: 'auto', color: T.ink } as React.CSSProperties}
              />
            </div>

            {/* QR ODLOŽENÉ 12.8.2026 (Matej: „zatial to dajme bez QR"). Zámer aj cieľová
                URL sú popísané v pamäti `project_dogypt_dogid_karta_2026-08-12` — mierilo
                to na verejnú `/dog/<slug>?ref=<pack>`, ktorá existuje a sama zbiera
                referral. Dep `qrcode.react` ostáva v package.json pre návrat. */}

            {/* "Living my best life" — hlavný údaj = dni (badge, podčiarknuté); roky+ľudské roky v tooltipe (hover PC / tap mobile).
                FIX9: deceased pes → zmrazené "Lived his best life" + živé "In angel form" počítadlo. */}
            {(!APP_NEW || isDeceased || !age) && <div className="did-meta">
            {isDeceased ? (
              <div className="flex flex-col items-center gap-2">
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
                  {age && (
                    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
                      <span
                        className="inline-flex items-center gap-1.5"
                        style={{ fontFamily: FONT_UI, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: T.inkDim }}
                      >
                        {APP_NEW ? <SysIcon name="iskra" size={18} /> : <Sparkles className="h-3 w-3" style={{ color: T.accentGold }} />}
                        {t('pack.dog.livedBestLife', { poss: P.poss })}
                      </span>
                      <BestLifeBadge age={age} />
                    </div>
                  )}
                  {angelDays !== null && (
                    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
                      <span
                        className="inline-flex items-center gap-1.5"
                        style={{ fontFamily: FONT_UI, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: T.inkDim }}
                      >
                        {APP_NEW ? <SysIcon name="psi-anjel" size={20} /> : '🕊'} {t('pack.dog.inAngelForm')}
                      </span>
                      <AngelBadge days={angelDays} sinceLabel={deathDateLabel} />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                {age ? (
                  <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
                    <span
                      className="inline-flex items-center gap-1.5"
                      style={{ fontFamily: FONT_UI, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: T.inkDim }}
                    >
                      {APP_NEW ? <SysIcon name="iskra" size={18} /> : <Sparkles className="h-3 w-3" style={{ color: LAPIS.edge }} />}
                      {t('pack.dog.livingBestLife')}
                    </span>
                    <BestLifeBadge age={age} />
                  </div>
                ) : (
                  <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 12, color: T.inkDim }}>
                    {t('pack.dog.birthdayUnknown')}
                  </div>
                )}
              </div>
            )}
            </div>}
            {/* /did-meta */}

            </div>
            {/* /did-stack */}

            </div>
            {/* /did-front */}

            {/* BACK — documents + Wall word; absolute overlay = block keeps its height */}
            {profileOpen && (
            <div
              className="flex flex-col text-left"
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 6,
                background: T.cardGrad,
                borderRadius: 16,
                padding: 16,
                overflowY: 'visible',
              }}
            >
              <div className="flex items-center" style={{ gap: 12, marginBottom: 12 }}>
                {/* × → šípka späť vľavo (Matej 27. 9. 2026: „dávajme všade len šípky, nie krížiky"). */}
                <BackButton tone="pale" onClick={() => setProfileOpen(false)} label={t('pack.dog.ariaBackToProfile')} />
                <SectionHeading icon={<BrandIcon name="document" size={12} tint="gold" />} label={t('pack.dog.profileDocuments')} inline />
              </div>

              {/* Documents — first (header above already says it) */}
              <div className="flex flex-col gap-2">
                <DownloadButton label={t('pack.dog.docCertificate')} href={dog.pdf_cert_url} filename={`${dogName}-certificate.pdf`} primary />
                <div className="grid grid-cols-2 gap-2">
                  <DownloadButton label={t('pack.dog.docVertical')} href={dog.pdf_vertical_url} filename={`${dogName}-vertical.pdf`} />
                  <DownloadButton label={t('pack.dog.docHorizontal')} href={dog.pdf_horizontal_url} filename={`${dogName}-horizontal.pdf`} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCert((v) => !v)}
                className="inline-flex items-center justify-center gap-2 w-full"
                style={{
                  marginTop: 8,
                  background: 'rgba(201, 154, 63, 0.07)',
                  border: `1px solid ${PACK_THEME.hairline}`,
                  padding: '8px 12px',
                  borderRadius: 8,
                  fontFamily: FONT_UI,
                  fontSize: 10,
                  letterSpacing: '0.22em',
                  textTransform: 'uppercase',
                  fontWeight: 600,
                  color: T.ink,
                  cursor: 'pointer',
                }}
              >
                <BrandIcon name="document" size={12} tint="gold" />
                {showCert ? t('pack.dog.hideCertificate') : t('pack.dog.viewCertificate')}
                {APP_NEW
                  ? <SysIcon name="sipka" size={18} style={{ transform: showCert ? 'rotate(-90deg)' : 'rotate(90deg)', transition: 'transform 0.2s' }} />
                  : <ChevronDown
                  className="h-3.5 w-3.5"
                  style={{ color: T.accentGold, transform: showCert ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
                />}
              </button>
              {showCert && (
                <div
                  className="relative w-full mx-auto overflow-hidden"
                  style={{ marginTop: 12, aspectRatio: '1080 / 1527', maxWidth: 230, borderRadius: 12, border: `1px solid ${T.hairline}` }}
                >
                  <div
                    style={{ position: 'absolute', inset: 0, transformOrigin: 'top left', width: 1080, height: 1527 }}
                    ref={(el) => {
                      if (!el) return;
                      const wrapper = el.parentElement;
                      if (!wrapper) return;
                      const apply = () => {
                        const w = wrapper.clientWidth;
                        el.style.transform = `scale(${w / 1080})`;
                      };
                      apply();
                      const ro = new ResizeObserver(apply);
                      ro.observe(wrapper);
                    }}
                  >
                    <CertificateCard
                      dogName={dogName}
                      ownerName={ownerName}
                      photoUrl={dog.cloudinary_main_url || undefined}
                      heroglyphCode={heroglyphCode}
                      certNumber={certNumber}
                      issuedDate={issuedDate}
                    />
                  </div>
                </div>
              )}
              {(() => {
                const hasPdfs = !!(dog.pdf_cert_url && dog.pdf_vertical_url && dog.pdf_horizontal_url);
                return (
                  <button
                    type="button"
                    onClick={handleRegenerate}
                    disabled={regenerating}
                    className="inline-flex items-center justify-center gap-2 w-full"
                    style={{
                      marginTop: 8,
                      background: 'transparent',
                      border: 'none',
                      fontFamily: FONT_UI,
                      fontSize: 10,
                      letterSpacing: '0.22em',
                      textTransform: 'uppercase',
                      fontWeight: 600,
                      color: hasPdfs ? T.inkFaint : T.accentGold,
                      cursor: regenerating ? 'progress' : 'pointer',
                      opacity: regenerating ? 0.6 : 1,
                    }}
                  >
                    {regenerating ? <Loader2 className="h-3 w-3 animate-spin" /> : (APP_NEW ? <SysIcon name="znova" size={18} /> : <HandCycle size={12} />)}
                    {regenerating ? t('pack.dog.generating') : hasPdfs ? t('pack.dog.regeneratePdfs') : t('pack.dog.generatePdfs')}
                  </button>
                );
              })()}

              {/* A word on the Wall — trigger opens a popup so the panel never scrolls */}
              <RightGate right="grid.message" dogId={dog.id}>
              <button
                type="button"
                onClick={() => setWallOpen(true)}
                className="inline-flex items-center justify-center gap-2 w-full"
                style={{
                  marginTop: 14,
                  background: 'rgba(201, 154, 63, 0.07)',
                  border: `1px solid ${PACK_THEME.hairline}`,
                  padding: '8px 12px',
                  borderRadius: 8,
                  fontFamily: FONT_UI,
                  fontSize: 10,
                  letterSpacing: '0.22em',
                  textTransform: 'uppercase',
                  fontWeight: 600,
                  color: T.ink,
                  cursor: 'pointer',
                }}
              >
                <BrandIcon name="heartpaw" size={12} tint="gold" />
                {t('pack.dog.wordOnWall')}
              </button>
              </RightGate>

              {/* Memorial — decisive, clearly actionable, last in the panel. Never on the
                  front of a living dog's card (FIX9 polish); lives here behind a hairline divider. */}
              <div style={{ marginTop: 10, paddingTop: 12, borderTop: `1px solid ${T.hairline}` }}>
                {/* 🔒 Označenie psa za mŕtveho je NEVRATNÉ ⇒ patrí výhradne majiteľovi
                    a zaškrtávatko preň neexistuje (§5). Preto `right="owner"`. */}
                <RightGate right="owner" dogId={dog.id}>
                <button
                  type="button"
                  onClick={() => {
                    setMemorialStep(isDeceased ? 'date' : 'confirm');
                    setMemorialOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 w-full"
                  style={{
                    background: T.ink,
                    color: T.card,
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: 8,
                    fontFamily: "'Cinzel', serif",
                    fontSize: 10,
                    letterSpacing: '0.22em',
                    textTransform: 'uppercase',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {APP_NEW ? <SysIcon name="psi-anjel" size={20} /> : '🕊'}{' '}
                  {isDeceased
                    ? awaitingDeathDate
                      ? t('pack.dog.memorial.addDate', { name: dogName })
                      : t('pack.dog.memorial.editDate')
                    : t('pack.dog.memorial.markLink')}
                </button>
                </RightGate>
              </div>
            </div>
            )}
            </div>
            {/* /did-idzone */}

            {/* ÚDAJE — ten istý doklad, druhá polovica. `bare` = DogPassport
                nekreslí vlastný rám; rám je jeden, tento. Zlatá vyblednutá čiara
                (T.rule) je predpísaný oddeľovač vnútri bledej karty. */}
            {DEV_FULL && (
              <>
                {!APP_NEW && <div className="did-rule" />}
                <DogPassport
                  dogId={dog.id}
                  bare
                  fixedRows={fixedIdentityRows}
                  onEditPanel={(p) => { if (p === 'will') setWillOpen(true); }}
                  memorial={isDeceased}
                  chapters={!APP_NEW ? undefined : {
                    head: <DogLifeStrip dogId={dog.id} tx={tx} deceased={isDeceased} deathDate={dog.death_date ?? null} />,
                    extra: [
                      {
                        key: 'docs', title: t('pack.dog.docsTitle'), icon: 'dogid-docs', sub: t('pack.dog.docsSub'),
                        body: (
                          <>
                            <div className="did-docs">
                              <div className="did-docthumb" ref={(el) => {
                                const inner = el?.firstElementChild as HTMLElement | null;
                                if (el && inner) inner.style.transform = `scale(${el.clientWidth / 1080})`;
                              }}>
                                <div style={{ position: 'absolute', inset: 0, transformOrigin: 'top left', width: 1080, height: 1527 }}>
                                  <CertificateCard
                                    dogName={dogName}
                                    ownerName={ownerName}
                                    photoUrl={dog.cloudinary_main_url || undefined}
                                    heroglyphCode={heroglyphCode}
                                    certNumber={certNumber}
                                    issuedDate={issuedDate}
                                  />
                                </div>
                              </div>
                              <div className="did-docbtns">
                                <DocLink label={t('pack.dog.docCertPdf')} href={dog.pdf_cert_url} filename={`${dogName}-certificate.pdf`} on />
                                <DocLink label={t('pack.dog.docGlyphV')} href={dog.pdf_vertical_url} filename={`${dogName}-vertical.pdf`} />
                                <DocLink label={t('pack.dog.docGlyphH')} href={dog.pdf_horizontal_url} filename={`${dogName}-horizontal.pdf`} />
                                <button type="button" className="did-dl" disabled={idPdfBusy} onClick={handleIdPdf}>
                                  {idPdfBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : t('pack.dog.docIdPrint')}
                                </button>
                                {!isDeceased && <button type="button" className="did-dl" onClick={() => navigate(`/pack/dogs/${dog.id}/karticka`)}>{tx('pack.sos.card.docRow', 'Emergency card')}</button>}
                              </div>
                            </div>
                            <button type="button" className="did-regen" onClick={handleRegenerate} disabled={regenerating}>
                              {regenerating ? <Loader2 className="h-3 w-3 animate-spin" /> : (APP_NEW ? <SysIcon name="znova" size={18} /> : <HandCycle size={12} />)}
                              {regenerating ? t('pack.dog.generating') : (dog.pdf_cert_url ? t('pack.dog.regeneratePdfs') : t('pack.dog.generatePdfs'))}
                            </button>
                          </>
                        ),
                      },
                      {
                        key: 'wall', title: t('pack.dog.wallTitle'), icon: 'dogid-wall',
                        sub: dog.grid_message || dog.selections?.dogMessage || t('pack.dog.wallEmpty'),
                        body: (
                          <>
                            <p className="did-wall">
                              {dog.grid_message || dog.selections?.dogMessage
                                ? `„${dog.grid_message || dog.selections?.dogMessage}“`
                                : t('pack.dog.wallEmpty')}
                            </p>
                            <div className="did-wallfoot">
                              <span>{t('pack.dog.wallHint')}</span>
                              <RightGate right="grid.message" dogId={dog.id}>
                                <button type="button" className="pk-pill pk-pill--tap pass-edit" onClick={() => setWallOpen(true)}>
                                  {APP_NEW ? <SysIcon name="ceruzka" size={18} style={{ display: 'inline-block', verticalAlign: 'middle' }} /> : '✎'} {t('pack.pass.edit')}
                                </button>
                              </RightGate>
                            </div>
                          </>
                        ),
                      },
                    ],
                    footer: (
                      /* 🔒 Nevratné ⇒ len majiteľ, potvrdenie drží MemorialControl. */
                      <RightGate right="owner" dogId={dog.id}>
                        <button
                          type="button"
                          className="did-angel"
                          onClick={() => {
                            setMemorialStep(isDeceased ? 'date' : 'confirm');
                            setMemorialOpen(true);
                          }}
                        >
                          {/* Psí anjel z továrne (Matej 15. 11. 2026: holubica + anjel = jeden symbol, voľba 1A). */}
                          <img src={APP_NEW ? '/icons/sys/psi-anjel.webp' : angelIconUrl} alt="" />
                          <u>
                            {isDeceased
                              ? awaitingDeathDate
                                ? memorialT(t, 'pack.dog.memorial.addDate', dogGender === 'queen', { name: dogName })
                                : t('pack.dog.memorial.editDate')
                              : t('pack.dog.memorial.markLink')}
                          </u>
                        </button>
                      </RightGate>
                    ),
                  }}
                />
              </>
            )}
          </section>

          {/* ZÁVET — panel nad dokladom. Otvára ho ✎ pri bloku ZÁVET, jeho červené
              pomlčky aj tlačidlo v zdieľacom rade. */}
          {willOpen && (
            <WillPanel dogId={dog.id} dogName={dogName} onClose={() => setWillOpen(false)} />
          )}

          {/* Wall word popup — writing/saving the Wall message off the card, so the
              back panel stays short and never scrolls (Matej 2026-07-07). */}
          {wallOpen && (
            <div
              className="pk-veil pk-veil--modal"
              style={{ zIndex: 50 }}
              onClick={() => setWallOpen(false)}
            >
              <style>{VEIL_CSS}</style>
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  background: T.panelGrad,
                  border: `1.5px solid ${T.cardEdge}`,
                  borderRadius: 14,
                  padding: '24px 24px',
                  maxWidth: 360,
                  width: '90vw',
                  boxShadow: T.panelShadow,
                }}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <SectionHeading icon={<BrandIcon name="heartpaw" size={12} tint="gold" />} label={APP_NEW ? t('pack.dog.wallTitle') : t('pack.dog.wordOnWall')} inline />
                  <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 10, color: T.inkDim }}>
                    {messageDraft.length}/{MESSAGE_MAX}
                  </span>
                </div>
                <textarea
                  value={messageDraft}
                  onChange={(e) => {
                    setMessageDraft(e.target.value.slice(0, MESSAGE_MAX));
                    setMessageDirty(true);
                  }}
                  placeholder={isDeceased ? t('pack.dog.wallPlaceholderMemorial', { poss: P.poss }) : t('pack.dog.wallPlaceholder')}
                  rows={5}
                  autoFocus
                  style={{
                    minHeight: 110,
                    width: '100%',
                    background: T.bg,
                    border: `1px solid ${T.hairline}`,
                    borderRadius: 8,
                    padding: 12,
                    color: T.ink,
                    fontFamily: "'Space Grotesk', sans-serif",
                    fontSize: 12,
                    lineHeight: 1.45,
                    resize: 'none',
                    outline: 'none',
                  }}
                />
                <div className="mt-3 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setWallOpen(false)}
                    disabled={messageSaving}
                    style={{
                      padding: '8px 16px',
                      borderRadius: 8,
                      background: 'transparent',
                      border: `1px solid ${T.hairline}`,
                      color: T.inkDim,
                      fontFamily: FONT_UI,
                      fontSize: 10,
                      letterSpacing: '0.22em',
                      textTransform: 'uppercase',
                      fontWeight: 600,
                      cursor: messageSaving ? 'default' : 'pointer',
                    }}
                  >
                    {t('pack.dog.memorial.cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveMessage}
                    disabled={!messageDirty || messageSaving}
                    className="inline-flex items-center gap-2"
                    style={{
                      background: messageDirty ? T.ink : 'transparent',
                      color: messageDirty ? T.card : T.inkFaint,
                      border: messageDirty ? 'none' : `1px solid ${T.hairline}`,
                      padding: '8px 16px',
                      borderRadius: 8,
                      fontFamily: "'Cinzel', serif",
                      fontSize: 10,
                      letterSpacing: '0.22em',
                      textTransform: 'uppercase',
                      fontWeight: 700,
                      cursor: messageDirty ? 'pointer' : 'default',
                      opacity: messageSaving ? 0.6 : 1,
                      transition: 'all 0.15s',
                    }}
                  >
                    {messageSaving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                    {messageSaving ? t('pack.dog.saving') : t('pack.dog.save')}
                  </button>
                </div>
              </div>
            </div>
          )}

          <MemorialControl
            dogId={dog.id}
            dogName={dogName}
            isDeceased={isDeceased}
            deathDate={dog.death_date ?? null}
            // `dog.birth_year` je null u 71 zo 72 psov — rok narodenia žije vo
            // `selections.birthdayYear`; surový stĺpec by minYear zhodil na pevné 1990.
            birthYear={birthYear}
            poss={P.poss}
            gender={dogGender}
            open={memorialOpen}
            initialStep={memorialStep}
            onClose={() => setMemorialOpen(false)}
            onSaved={(iso) => setDog((prev) => (prev ? { ...prev, life_status: 'deceased', death_date: iso } : prev))}
          />

          {/* MODLITBOVÝ PANEL ODIŠIEL 2026-08-06 (zadanie-mypack-petpas §2/12 a §7):
              denný rituál patrí na homepage `/pack`, karta psa je odteraz PET PAS = VÝSTUP.
              Kód sa NEZMAZAL — žije 1:1 v `components/pack/DailyPrayers.tsx` a mountuje sa
              v `Pack.tsx`. Sem sa má raz vrátiť len VÝSLEDOK (streak), nie ovládanie. */}

        </div>


        {/* HUB DLAŽDICE (Zdravie / Výcvik / Denník) A ICH TRI PANELY ODIŠLI 2026-08-06
            (zadanie-mypack-petpas §7). Boli to VSTUPNÉ formuláre na stránke, ktorá je výstup —
            presne tá zmes, ktorá pri viacerých psoch prestala fungovať („bohatá stránka psa…
            lebo som nemyslel na to, že pri viacerých psoch by to bola smrť", Matej 6.8.).
            Vstup je teraz v MY PACK (`/pack/dogs`) ako dlaždice kvízov; tu sa už len číta. */}

        {/* ⚠️ ZA `DEV_FULL` (2026-08-06): táto routa `/pack/dogs/:id` NIE JE gatovaná — chodí sem
            každý platiaci člen. Pas ale plnia kvízy v `/pack/dogs`, a tie za flagom SÚ. Bez tejto
            podmienky by člen dostal prázdnu kartu „Nothing filled in yet" so štyrmi vypnutými
            share tlačidlami a nemal by ako ju naplniť — horšie než keby tam nebola.
            Odstrániť SPOLU s odomknutím hubu, nie skôr.
            12.8.2026: pas sa presunul DOVNÚTRA karty vyššie (jedna karta = jedno ID),
            gate ostal na tom istom mieste v strome, len o pár riadkov vyššie. */}


        {/* ŠTATISTIKY (ročný kalendár) PRESUNUTÉ 6.8.2026 do MY PACK (`/pack/dogs`) ako
            posledný blok — Matej: „premiestni STATS do /DOGS ako posledné (coming soon)".
            Kalendár je o rytme MAJITEĽA, nie o údajoch psa; na pet pase nemal čo robiť.
            Komponent: `components/pack/DogStats.tsx`. */}

        {/* TLAČIDLO „ODOSLAŤ E-MAIL ZNOVA" ZMAZANÉ 6.8.2026 (Matej: „daj to celkom preč
            mne to tam nedáva zmysel"). Volalo `resend-magic-link` — poslalo kupujúcemu
            nový prihlasovací odkaz. Je to vec ÚČTU, nie psa: kto je prihlásený a číta
            túto stránku, prihlasovací odkaz už nepotrebuje. Ak sa raz vráti, patrí do
            `/pack/profile` k účtu. Mŕtvy handler `handleResend` zmazaný 31. 10. 2026.
            Bonus dôvod: tlačidlo malo `color: T.ink` (papyrusová čierna) na TMAVOM
            pozadí stránky, takže bolo aj tak fakticky neviditeľné. */}

        {/* ── PREJDENÉ CESTY (B20, Matej 17. 9. 2026) ────────────────────────
             „jednotlive km bude mať pes v profile ako aj prejdený vylety a km."
             Posledný blok stránky — rovnaké miesto, kam 6. 8. odišli ŠTATISTIKY.
             🔒 Toto NIE JE pútnik. Pútnik (level, prstenec, body v hlavičke `/map`)
             ostáva ČLOVEKU a ráta sa z `trip_walked`; tu je len to, čo prešiel PES.
             Preto ani žiadny level, prstenec či body — dve čísla a nič viac. */}
        {!APP_NEW && <DogTrailsBlock dogId={dog.id} tx={tx} />}

        <div style={{ height: 24 }} />
      </div>
    </PackLayout>
  );
}

/**
 * ŽIVOT V KOCKE — štyri čísla psa (27. 9. 2026). Do 27. 9. „PREJDENÉ CESTY" s dvomi
 * číslami (B20); Matej nad DOG ID: „zmeň ten nadpis na niečo v zmysle štatistiky alebo
 * život v kocke: výlety, km a dajme tam aj zápisky/príbehy, počet dní spolu" + „oživ na
 * dotyk aj bloky".
 *
 * Zdroje — žiadne nové úložisko:
 * - výlety + km = `dogTripStats` (ten istý zdroj ako TRIPSTATS a mapa),
 * - zápisky = riadky denníka v `dog_events` (`diary.note|health|milestone`). Váženie sa
 *   NERÁTA: `health.weightKg` píše aj kvíz, číslo by nieslo aj odpovede, nie zápisky,
 * - dni spolu = pole „Spolu od" (`basics.since`) z DOG ID; bez neho pomlčka, nie nula.
 *
 * ⚠️ BLOK SA PRI NULE NESKRÝVA. Pes bez zapísaného výletu nie je chyba ani prázdno —
 * je to pozvánka; skrytý blok by po prvom výlete „vyskočil" ako nová funkcia.
 */
const LIFE_NOTE_FIELDS = ['diary.note', 'diary.health', 'diary.milestone'];
const LIFE_CSS = `.did-life{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${PACK_SPACE.md}px;}
@media (max-width:720px){.did-life{grid-template-columns:repeat(2,minmax(0,1fr));}}`;
/** Tie isté čísla ako ŽIVOT V KOCKE, len ako pás hore (appka). */
function DogLifeStrip({ dogId, tx, deceased = false, deathDate = null }: { dogId: string; tx: (k: string, f: string) => string; deceased?: boolean; deathDate?: string | null }) {
  const { lang } = useLang();
  const { stats, notes, days } = useDogLife(dogId, deceased ? { deathDate } : undefined);
  // Ikonky z novej sady (bod 19, 9. 11. 2026); nákres O nemá pás číselne, preto skladané z prvkov hárka (karta s tvrdým tieňom).
  const cell = (label: string, value: string, sys: string) => <div key={label}><SysIcon name={sys} size={28} /><b>{value}</b><span>{label}</span></div>;
  return (
    <div className="did-strip">
      {cell(tx('pack.dog.trailsTrips', 'Trips'), String(stats.trips), 'den-trip')}
      {cell(tx('pack.dog.trailsKm', 'Kilometres'), fmtNum(stats.km, lang, 0), 'vzdialenost')}
      {cell(tx('pack.dog.lifeDays', 'Days together'), days === null ? '—' : fmtNum(days, lang, 0), 'kalendar')}
      {cell(tx('pack.dog.lifeNotes', 'Diary entries'), notes === null ? '—' : String(notes), 'den-kronika')}
    </div>
  );
}

/** `end` len pre zosnulého psa: dni spolu sa ráta po deň odchodu, bez dátumu je „—“ (nie dni až do dneška). */
function useDogLife(dogId: string, end?: { deathDate: string | null }) {
  const epoch = usePackStoreEpoch();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `epoch` JE tá závislosť:
  // dáta ležia v localStorage, takže sa o ich zmene inak nedozvieme.
  const stats = useMemo(() => dogTripStats(dogId), [dogId, epoch]);
  const [notes, setNotes] = useState<number | null>(null);
  const [since, setSince] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => {
      readEvents([dogId], LIFE_NOTE_FIELDS).then((rows) => { if (alive) setNotes(rows.length); });
      readLatest(dogId).then((r) => {
        const v = r['basics.since']?.value;
        if (alive) setSince(typeof v === 'string' && v ? v : null);
      });
    };
    load();
    const off = onDogEventsChange(load);
    return () => { alive = false; off(); };
  }, [dogId]);
  const sinceMs = since ? Date.parse(since) : NaN;
  const endMs = end ? (end.deathDate ? Date.parse(end.deathDate) : NaN) : Date.now();
  const days = Number.isFinite(sinceMs) && Number.isFinite(endMs) ? Math.max(0, Math.floor((endMs - sinceMs) / 86400000)) : null;
  return { stats, notes, days };
}

function DogTrailsBlock({ dogId, tx }: { dogId: string; tx: (k: string, f: string) => string }) {
  const { lang } = useLang();
  const { stats, notes, days } = useDogLife(dogId);
  const cell = (label: string, value: string) => (
    <div className="pk-tilt" {...TILT_PROPS} style={{ ...PACK_BOX.subblock, padding: PACK_SPACE.lg, textAlign: 'center' }}>
      <div style={{ ...PACK_HEAD.section, color: T.inkDim, marginBottom: PACK_SPACE.xs }}>{label}</div>
      <div style={{ fontFamily: FONT_UI, fontWeight: 600, fontSize: PACK_TEXT.h1, color: T.ink, lineHeight: 1 }}>
        {value}
      </div>
    </div>
  );
  return (
    <section style={{ ...PACK_BOX.card, marginTop: PACK_SPACE.xl, padding: PACK_SPACE.xl }}>
      <style>{TILT_CSS}</style>
      <style>{LIFE_CSS}</style>
      <div style={{ ...PACK_HEAD.card, color: PALE.deep, textAlign: 'center', marginBottom: PACK_SPACE.lg }}>
        {tx('pack.dog.lifeTitle', 'Life at a glance')}
      </div>
      <div className="did-life">
        {cell(tx('pack.dog.trailsTrips', 'Trips'), String(stats.trips))}
        {cell(tx('pack.dog.trailsKm', 'Kilometres'), fmtNum(stats.km, lang, 1))}
        {cell(tx('pack.dog.lifeNotes', 'Diary entries'), notes === null ? '—' : String(notes))}
        {cell(tx('pack.dog.lifeDays', 'Days together'), days === null ? '—' : fmtNum(days, lang, 0))}
      </div>
      <div
        style={{
          fontFamily: "'Space Grotesk', sans-serif", fontSize: PACK_TEXT.label,
          color: T.inkDim, textAlign: 'center', marginTop: PACK_SPACE.md,
        }}
      >
        {tx('pack.dog.lifeNote', 'Counted from the trips and diary entries you logged with this dog.')}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// StatsCalendar / StatsLegend — year heatmap (PLACEHOLDER, post-launch = dog_activities).
// Cells glow by activity: all-day = deep green, walk = green, short = amber,
// vet = blue, real birthday = purple, human-year "imaginary" birthday = pink;
// empty = neutral (no red "fail" — CLAUDE.md guilt ban). Year split into 7 bands
// = a dog's 7 human years (a reason for the long trips). Demo data deterministic.
// ---------------------------------------------------------------------------
// Tints black hand-drawn brand icons to brand gold-deep (per brand-icon spec).
const GOLD_FILTER =
  'brightness(0) saturate(100%) invert(58%) sepia(56%) saturate(481%) hue-rotate(2deg) brightness(91%) contrast(86%)';

function getStatLegend(t: ReturnType<typeof useT>) {
  return [
    { label: t('pack.dog.legendTrip'), desc: t('pack.dog.legendTripDesc'), color: '#2E7D4F', icon: 'forest' },
    { label: t('pack.dog.legendWalk'), desc: t('pack.dog.legendWalkDesc'), color: '#7FB04A', icon: 'paw' },
    { label: t('pack.dog.legendStroll'), desc: t('pack.dog.legendStrollDesc'), color: '#E6B23A', icon: 'walk' },
    { label: t('pack.dog.legendVet'), desc: t('pack.dog.legendVetDesc'), color: '#3B82C4', icon: 'vet' },
    { label: t('pack.dog.legendBirthday'), desc: t('pack.dog.legendBirthdayDesc'), color: '#8B5CF6', icon: 'star' },
    { label: t('pack.dog.legendHumanYear'), desc: t('pack.dog.legendHumanYearDesc'), color: '#EC6FA6', icon: 'sun' },
  ];
}

const BIRTHDAY_PURPLE = '#8B5CF6';
const HUMAN_YEAR_PINK = '#EC6FA6';

function statDemoColor(i: number): string {
  if (i === 96 || i === 286) return '#3B82C4'; // vet visits (demo until real log)
  const v = (i * 37 + 13) % 19;
  if (v < 2) return '#2E7D4F';
  if (v < 6) return '#7FB04A';
  if (v < 9) return '#E6B23A';
  return 'rgba(31, 26, 14, 0.06)'; // rest day — neutral, never red
}

function getStatMonths(t: ReturnType<typeof useT>): [string, number][] {
  return [
    [t('pack.dog.monthJan'), 31], [t('pack.dog.monthFeb'), 28], [t('pack.dog.monthMar'), 31],
    [t('pack.dog.monthApr'), 30], [t('pack.dog.monthMay'), 31], [t('pack.dog.monthJun'), 30],
    [t('pack.dog.monthJul'), 31], [t('pack.dog.monthAug'), 31], [t('pack.dog.monthSep'), 30],
    [t('pack.dog.monthOct'), 31], [t('pack.dog.monthNov'), 30], [t('pack.dog.monthDec'), 31],
  ];
}

function StatsCalendar({ birthMonth, birthDay }: { birthMonth: number | null; birthDay: number | null }) {
  const t = useT();
  const STAT_MONTHS = getStatMonths(t);
  let offset = 0;
  const rows = STAT_MONTHS.map(([name, days]) => {
    const base = offset;
    offset += days;
    return { name, days, base };
  });
  const YEAR = offset; // 365

  // Real birthday + 6 human-year birthdays (year axis split into 7).
  let birthDoy: number | null = null;
  if (birthMonth && birthDay && birthMonth >= 1 && birthMonth <= 12) {
    birthDoy = rows[birthMonth - 1].base + (birthDay - 1);
  }
  const pinkSet = new Set<number>();
  if (birthDoy !== null) {
    for (let k = 1; k < 7; k++) pinkSet.add((birthDoy + Math.round((k * YEAR) / 7)) % YEAR);
  }

  const cellColor = (i: number): string => {
    if (i === birthDoy) return BIRTHDAY_PURPLE;
    if (pinkSet.has(i)) return HUMAN_YEAR_PINK;
    return statDemoColor(i);
  };

  return (
    <div className="flex flex-col" style={{ gap: 3 }}>
      {/* day numbers 1–31 header */}
      <div className="flex items-center" style={{ gap: 7, marginBottom: 2 }}>
        <span style={{ width: 28, flexShrink: 0 }} />
        <div className="flex" style={{ gap: 3, flex: 1, minWidth: 0 }}>
          {Array.from({ length: 31 }).map((_, d) => (
            <span
              key={d}
              style={{
                flex: '1 1 0',
                minWidth: 0,
                textAlign: 'center',
                fontFamily: "'Space Grotesk', sans-serif",
                fontSize: 10,
                color: T.inkFaint,
              }}
            >
              {d + 1}
            </span>
          ))}
        </div>
      </div>

      {/* 12 month rows — flexible cells, fits without horizontal scroll */}
      {rows.map((m) => (
        <div key={m.name} className="flex items-center" style={{ gap: 7 }}>
          <span
            style={{
              width: 28,
              flexShrink: 0,
              fontFamily: FONT_UI,
              fontSize: 10,
              letterSpacing: '0.02em',
              textTransform: 'uppercase',
              color: T.inkFaint,
            }}
          >
            {m.name}
          </span>
          <div className="flex" style={{ gap: 3, flex: 1, minWidth: 0 }}>
            {Array.from({ length: 31 }).map((_, d) => (
              <span
                key={d}
                style={{
                  flex: '1 1 0',
                  minWidth: 0,
                  aspectRatio: '1 / 1',
                  borderRadius: 8,
                  background: d < m.days ? cellColor(m.base + d) : 'transparent',
                }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function StatsLegend({ onAdd }: { onAdd: () => void }) {
  const t = useT();
  const STAT_LEGEND = getStatLegend(t);
  return (
    <div className="flex flex-col gap-2">
      <div
        style={{
          fontFamily: FONT_UI,
          fontSize: 10,
          letterSpacing: '0.26em',
          textTransform: 'uppercase',
          color: T.inkDim,
          marginBottom: 2,
        }}
      >
        {t('pack.dog.legend')}
      </div>

      {STAT_LEGEND.map((l) => (
        <div key={l.label} className="flex items-center gap-2.5">
          <span style={{ width: 16, height: 16, borderRadius: 8, flexShrink: 0, background: l.color }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: FONT_UI, fontSize: 12, fontWeight: 600, color: T.ink, lineHeight: 1.1 }}>
              {l.label}
            </div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 10, color: T.inkFaint }}>{l.desc}</div>
          </div>
        </div>
      ))}

      {/* Add custom activity — coming soon */}
      <button
        type="button"
        onClick={onAdd}
        className="flex items-center gap-3"
        style={{
          marginTop: 4,
          padding: '8px 8px',
          borderRadius: 12,
          border: `1.5px dashed ${T.border}`,
          background: 'transparent',
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <span
          className="inline-flex items-center justify-center"
          style={{ width: 32, height: 32, borderRadius: 8, flexShrink: 0, border: `1px dashed ${T.border}` }}
        >
          {APP_NEW ? <SysIcon name="plus" size={20} /> : <img src="/icons/pack/plus.svg" alt="" style={{ width: 16, height: 16, filter: GOLD_FILTER }} />}
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: "'Cinzel', serif", fontSize: 12, fontWeight: 700, color: T.ink, lineHeight: 1.1 }}>
            {t('pack.dog.addActivity')}
          </div>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 10, color: T.inkFaint }}>
            {t('pack.dog.addActivityDesc')}
          </div>
        </div>
      </button>
    </div>
  );
}

// Poradové číslo + „v Dogypte od" v tooltipe (Matej 13.8.2026: „odkedy je pes v dogypte
// nebude viditeľné pod DOG ID nadpisom, ale pri prechode myšou na pils s číslom #").
// Tooltip má rovnakú mechaniku ako BestLifeBadge: hover na PC, tap na mobile — bez tapu
// by bol údaj na telefóne nedostupný.
/** Číslo psa na obruči (appka). Ťuk ukáže, odkedy je v DOGYPTE, ako pilulka vedľa neho. */
function NumberSeal({ number, since }: { number: string; since: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="did-seal" onClick={() => setOpen((v) => !v)} aria-label={since ? t('pack.dog.inDogyptSince', { date: since }) : number}>
        <span>{number}</span>
      </button>
      {open && since && <span className="did-sealtip">{t('pack.dog.inDogyptSince', { date: since })}</span>}
    </>
  );
}

/** Tlačidlo dokumentu (appka). PDF ide do systémového prehliadača cez `openPdf`, WebView by ho nestiahol. */
function DocLink({ label, href, filename, on }: { label: string; href: string | null; filename: string; on?: boolean }) {
  const cls = `did-dl${on ? ' did-dl--on' : ''}`;
  if (!href) return <span className={cls} aria-disabled="true">{label}</span>;
  return <a className={cls} href={href} download={filename} target="_blank" rel="noopener noreferrer" onClick={openPdf(href)}>{label}</a>;
}

/** Stupeň mena: 32 px, kým sa najdlhšie slovo zmestí do stĺpca aj s vlajkou. Rovnica, nie meranie. */
function nameFontPx(name: string): number {
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length), 1);
  return Math.max(16, Math.min(32, Math.floor(420 / longest)));
}

function NumberPill({ number, since }: { number: string; since: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!since) return <span className="pk-pill did-numpill">{number}</span>;
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className="pk-pill pk-pill--tap did-numpill"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('pack.dog.inDogyptSince', { date: since })}
      >
        {number}
      </button>
      {open && (
        <span
          className="absolute"
          style={{
            top: 'calc(100% + 9px)',
            left: '50%',
            transform: 'translateX(-50%)',
            whiteSpace: 'nowrap',
            padding: '8px 16px',
            borderRadius: 8,
            background: T.ink,
            color: T.card,
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 12,
            fontWeight: 500,
            boxShadow: PACK_SHADOW.panel,
            zIndex: 6,
          }}
        >
          {t('pack.dog.inDogyptSince', { date: since })}
        </span>
      )}
    </span>
  );
}

function BestLifeBadge({ age }: { age: DogAge }) {
  const t = useT();
  const { lang } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <div
      className="relative inline-flex flex-col items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('pack.dog.ariaShowAgeDetail')}
        style={{
          padding: '4px 16px',
          borderRadius: 999,
          // Pilulka dní = LAPIS (lock 12. 9., zdroj PackTree.tsx / DAYS_PILL); tu ostala
          // zlatá do 27. 9. — Matej nad hárkom DOG ID: „zmeň všetky zlaté veci na lapisové".
          background: LAPIS.grad,
          color: LAPIS.ink,
          fontFamily: FONT_UI,
          fontSize: PACK_TEXT.lead,
          fontWeight: 600,
          letterSpacing: '0.02em',
          cursor: 'pointer',
          boxShadow: LAPIS_BTN_SHADOW,
          lineHeight: 1.1,
          whiteSpace: 'nowrap',
        }}
      >
        {t('pack.tree.daysUnit', { days: fmtNum(age.totalDays, lang, 0) })}
      </button>
      {open && (
        <div
          className="absolute"
          style={{
            top: 'calc(100% + 9px)',
            left: '50%',
            transform: 'translateX(-50%)',
            whiteSpace: 'nowrap',
            padding: '8px 16px',
            borderRadius: 8,
            background: T.ink,
            color: T.card,
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 12,
            fontWeight: 500,
            boxShadow: PACK_SHADOW.panel,
            zIndex: 5,
          }}
        >
          {t('pack.dog.ageDetail', { years: String(age.years), months: String(age.months), days: String(age.days), humanYears: String(age.humanYears) })}
        </div>
      )}
    </div>
  );
}

// FIX9: živé počítadlo dní v anjelskej podobe (death → dnes). Strieborné, ráta ďalej.
function AngelBadge({ days, sinceLabel }: { days: number; sinceLabel: string | null }) {
  const t = useT();
  const { lang } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <div
      className="relative inline-flex flex-col items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('pack.dog.inAngelForm')}
        style={{
          padding: '4px 16px',
          borderRadius: 999,
          background: 'linear-gradient(180deg, #F4F6FB 0%, #D9DEE8 100%)',
          color: '#3a4256',
          fontFamily: FONT_UI,
          fontSize: 14,
          fontWeight: 600,
          letterSpacing: '0.02em',
          cursor: 'pointer',
          boxShadow: PACK_SHADOW.panel,
          border: '1px solid rgba(180,190,210,0.6)',
          lineHeight: 1.1,
          whiteSpace: 'nowrap',
        }}
      >
        {t('pack.tree.daysUnit', { days: fmtNum(days, lang, 0) })}
      </button>
      {open && sinceLabel && (
        <div
          className="absolute"
          style={{
            top: 'calc(100% + 9px)',
            left: '50%',
            transform: 'translateX(-50%)',
            whiteSpace: 'nowrap',
            padding: '8px 16px',
            borderRadius: 8,
            background: T.ink,
            color: T.card,
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 12,
            fontWeight: 500,
            boxShadow: PACK_SHADOW.panel,
            zIndex: 5,
          }}
        >
          {t('pack.dog.angelSince', { date: sinceLabel })}
        </div>
      )}
    </div>
  );
}

function SectionHeading({ icon, label, inline }: { icon: React.ReactNode; label: string; inline?: boolean }) {
  return (
    <div
      className="inline-flex items-center gap-2"
      style={{
        fontFamily: FONT_UI,
        fontSize: 10,
        letterSpacing: '0.26em',
        textTransform: 'uppercase',
        color: T.inkDim,
        marginBottom: inline ? 0 : 16,
      }}
    >
      <span style={{ color: T.accentGold, display: 'inline-flex' }}>{icon}</span>
      {label}
    </div>
  );
}

function LevelMeter({ title, pct, label }: { title: string; pct: number; label: string }) {
  const clamped = Math.min(100, Math.max(0, pct));
  return (
    <div>
      <div className="flex items-center justify-between" style={{ marginBottom: 7 }}>
        <span
          style={{
            fontFamily: FONT_UI,
            fontSize: 10,
            letterSpacing: '0.22em',
            textTransform: 'uppercase',
            color: T.ink,
          }}
        >
          {title}
        </span>
        <span
          style={{
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 12,
            fontWeight: 600,
            color: T.accentGold,
          }}
        >
          {label}
        </span>
      </div>
      <div style={{ width: '100%', height: 8, borderRadius: 999, background: T.bg, overflow: 'hidden', border: `1px solid ${T.hairline}` }}>
        <div
          style={{
            width: `${clamped}%`,
            height: '100%',
            borderRadius: 999,
            background: 'linear-gradient(90deg, #E69E1A 0%, #F5C73D 100%)',
          }}
        />
      </div>
    </div>
  );
}

// EditableHealthText — single-line text field that shows value (or placeholder) and
// enters edit mode on click; saves on blur or Enter.
function EditableHealthText({ value, placeholder, onSave }: { value: string; placeholder: string; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  // Sync when parent updates
  if (!editing && draft !== value) setDraft(value);
  return editing ? (
    <input
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => { setEditing(false); onSave(draft.trim()); }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { setEditing(false); onSave(draft.trim()); }
        if (e.key === 'Escape') { setEditing(false); setDraft(value); }
      }}
      style={{
        width: '100%',
        fontFamily: "'Space Grotesk', sans-serif",
        fontSize: 14,
        fontWeight: 600,
        color: T.ink,
        background: T.card,
        border: `1px solid ${T.border}`,
        borderRadius: 8,
        padding: '4px 8px',
      }}
    />
  ) : (
    <button
      type="button"
      onClick={() => { setDraft(value); setEditing(true); }}
      className="inline-flex items-center gap-1.5 group"
      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' }}
    >
      <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 600, color: value ? T.ink : T.inkFaint }}>
        {value || placeholder}
      </span>
      <BrandIcon name="pencil" size={12} tint="gold" className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
    </button>
  );
}

// EditableCriticalChip — vet-critical field (allergies/conditions/medication) with inline edit.
function EditableCriticalChip({ lucide, label, value, placeholder, onSave }: { lucide: React.ReactNode; label: string; value: string; placeholder: string; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (!editing && draft !== value) setDraft(value);
  return (
    <div
      className="flex items-start gap-2.5"
      style={{ padding: '12px 12px', borderRadius: 8, background: T.tileBg, border: `1px solid ${T.border}` }}
    >
      <span style={{ color: T.accentGold, display: 'inline-flex', paddingTop: 4 }}>{lucide}</span>
      <div className="flex flex-col" style={{ gap: 1, minWidth: 0, flex: 1 }}>
        <span
          style={{
            fontFamily: FONT_UI,
            fontSize: 10,
            letterSpacing: '0.22em',
            textTransform: 'uppercase',
            color: T.inkFaint,
          }}
        >
          {label}
        </span>
        {editing ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => { setEditing(false); onSave(draft.trim()); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { setEditing(false); onSave(draft.trim()); }
              if (e.key === 'Escape') { setEditing(false); setDraft(value); }
            }}
            style={{
              width: '100%',
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 12,
              color: T.ink,
              background: T.bg,
              border: `1px solid ${T.border}`,
              borderRadius: 8,
              padding: '4px 4px',
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => { setDraft(value); setEditing(true); }}
            className="inline-flex items-center gap-1 group"
            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' }}
          >
            <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 12, color: value ? T.inkDim : T.inkFaint }}>
              {value || placeholder}
            </span>
            <BrandIcon name="pencil" size={10} tint="gold" className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// WALK points — the Prayer of the Path. Under an hour = 0.5; then 1 pt/hour,
// capped at 5 (an all-day trip). Slider steps in whole hours (0 = under 1 h).
// Provisional placeholders (roll up to stats).
// ---------------------------------------------------------------------------
function walkPointsFor(h: number): number {
  return h <= 0 ? 0.5 : Math.min(5, h);
}
// Walk picker buttons — h-value 0..5 (0 = under an hour, 5 = all-day). Same on
// every screen size, no slider.
function getWalkLevels(t: ReturnType<typeof useT>): { h: number; label: string }[] {
  return [
    { h: 0, label: t('pack.dog.walkLevelUnder1h') },
    { h: 1, label: t('pack.dog.walkLevel1h') },
    { h: 2, label: t('pack.dog.walkLevel2h') },
    { h: 3, label: t('pack.dog.walkLevel3h') },
    { h: 4, label: t('pack.dog.walkLevel4h') },
    { h: 5, label: t('pack.dog.walkLevelDay') },
  ];
}

// Purple→gold gradient — matches FounderInvite (brand milestone card).
const PRAYER_GRADIENT = 'var(--brand-gradient)';
// Points pill — light text on the gradient row.
const PTS_PILL: React.CSSProperties = {
  fontFamily: "'Space Grotesk', sans-serif",
  fontSize: 10,
  fontWeight: 600,
  color: T.card,
  background: 'rgba(0,0,0,0.22)',
  borderRadius: 999,
  padding: '4px 8px',
  whiteSpace: 'nowrap',
};

// PrayerRow — one act of devotion as a checklist row on the purple→gold card.
// Big green check on the left (tap via onToggle, or driven by `checked`);
// `locked` shows a lock instead. Hover reveals the Constitution description.
function PrayerRow({
  checked,
  onToggle,
  onRowClick,
  locked,
  disabled,
  faded,
  eyebrow,
  title,
  sub,
  hint,
  right,
}: {
  checked?: boolean;
  onToggle?: () => void;
  onRowClick?: () => void;
  locked?: boolean;
  disabled?: boolean;
  faded?: boolean;
  eyebrow?: string;
  title: string;
  sub?: string;
  hint: string;
  right?: React.ReactNode;
}) {
  const [hover, setHover] = useState(false);
  const rowClickable = !!onRowClick && !disabled;
  const checkClickable = !!onToggle && !disabled;
  return (
    <div
      className="relative"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div
        onClick={rowClickable ? onRowClick : undefined}
        className="flex items-center gap-3"
        style={{
          background: PRAYER_GRADIENT,
          borderRadius: 14,
          padding: '0 16px',
          minHeight: 58,
          boxShadow: PACK_SHADOW.panel,
          cursor: rowClickable ? 'pointer' : 'default',
          opacity: disabled ? 0.82 : faded ? 0.55 : 1,
          transition: 'opacity 0.15s',
        }}
      >
        {/* Big check — left */}
        <button
          type="button"
          onClick={
            checkClickable
              ? (e) => {
                  e.stopPropagation();
                  onToggle!();
                }
              : undefined
          }
          disabled={!checkClickable}
          className="inline-flex items-center justify-center"
          style={{
            width: 30,
            height: 30,
            borderRadius: 8,
            flexShrink: 0,
            background: checked ? '#22C55E' : 'rgba(255,255,255,0.10)',
            border: checked ? 'none' : '2px solid rgba(250,244,236,0.55)',
            color: checked ? '#fff' : 'rgba(250,244,236,0.7)',
            cursor: checkClickable ? 'pointer' : 'default',
            transition: 'all 0.15s',
          }}
        >
          {checked ? (APP_NEW ? <SysIcon name="fajka" size={20} /> : <HandCheck size={16} />) : locked ? (APP_NEW ? <SysIcon name="zamok" size={18} /> : <HandLock size={14} />) : null}
        </button>

        {/* Text — middle */}
        <div className="flex-1" style={{ minWidth: 0 }}>
          {eyebrow && (
            <div
              style={{
                fontFamily: FONT_UI,
                fontSize: 10,
                letterSpacing: '0.22em',
                textTransform: 'uppercase',
                color: 'rgba(245, 222, 170, 0.92)',
              }}
            >
              {eyebrow}
            </div>
          )}
          <div style={{ fontFamily: "'Cinzel', serif", fontSize: 14, fontWeight: 700, color: T.card, lineHeight: 1.15 }}>
            {title}
          </div>
          {sub && (
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 10, color: 'rgba(250,244,236,0.72)', marginTop: 1 }}>
              {sub}
            </div>
          )}
        </div>

        {/* Right — points / slider / dropdown */}
        {right && <div style={{ flexShrink: 0 }}>{right}</div>}
      </div>

      {/* Hover tooltip — the Constitution description */}
      {hover && (
        <span
          className="absolute"
          style={{
            left: 8,
            right: 8,
            bottom: 'calc(100% + 6px)',
            zIndex: 6,
            background: T.ink,
            color: T.card,
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 10,
            lineHeight: 1.4,
            padding: '8px 12px',
            borderRadius: 8,
            boxShadow: PACK_SHADOW.panel,
          }}
        >
          {hint}
        </span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// HEALTH STATUS — meniteľný badge (v1 placeholder, neodosiela sa). Vízia cez
// vysvetlivku: liečitelia + AI outreach = severka fáza „1M+ First Aid".
// ---------------------------------------------------------------------------
// Kľúče + farby žijú v lib/dogHealth.ts — tie isté potrebuje svorka na `/pack`.
function getHealthOptions(t: ReturnType<typeof useT>): { key: HealthKey; label: string; color: string }[] {
  return HEALTH_KEYS.map((key) => ({ key, label: t(healthLabelKey(key)), color: HEALTH_COLORS[key] }));
}

function HealthBadge({
  status,
  open,
  onToggle,
  onSelect,
  centered,
}: {
  status: HealthKey;
  open: boolean;
  onToggle: () => void;
  onSelect: (k: HealthKey) => void;
  /** Menu na stred radu (`.did-status`), nie pod pilulku: pilulka stojí vľavo a menu by vyšlo z obrazovky. */
  centered?: boolean;
}) {
  const t = useT();
  const HEALTH_OPTIONS = getHealthOptions(t);
  const current = HEALTH_OPTIONS.find((o) => o.key === status) ?? HEALTH_OPTIONS[0];
  const isHealthy = status === 'healthy';
  return (
    <div className={centered ? 'did-healthmenu w-full' : 'relative w-full'}>
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-center gap-1.5"
        style={{
          height: 30,
          padding: '0 12px',
          borderRadius: 999,
          background: `${current.color}1F`,
          // 1.5px = tá istá hrúbka ako .pk-pill vedľa (číslo, vlajka). Pilulka mení
          // len výplň a farbu, nie hrúbku okraja — inak rad vyzerá nedbalo.
          border: `1.5px solid ${current.color}`,
          fontFamily: FONT_UI,
          fontSize: 10,
          letterSpacing: '0.22em',
          textTransform: 'uppercase',
          fontWeight: 600,
          color: current.color,
          cursor: 'pointer',
          lineHeight: 1,
        }}
      >
        {isHealthy ? <BrandIcon name="heart" size={12} tint="good" /> : <BrandIcon name="alert" size={12} tint="danger" />}
        {current.label}
        {APP_NEW
          ? <SysIcon name="sipka" size={18} style={{ transform: open ? 'rotate(-90deg)' : 'rotate(90deg)', transition: 'transform 0.2s' }} />
          : <ChevronDown
          className="h-3 w-3 shrink-0"
          style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
        />}
      </button>

      {open && (
        <div
          className="absolute"
          style={{
            top: 'calc(100% + 8px)',
            ...(centered ? { left: '50%', transform: 'translateX(-50%)' } : { right: 0 }),
            width: 250,
            zIndex: 20,
            background: T.panelGrad,
            border: `1.5px solid ${T.cardEdge}`,
            borderRadius: 14,
            padding: 12,
            boxShadow: T.panelShadow,
          }}
        >
          <div className="flex flex-col gap-1.5">
            {HEALTH_OPTIONS.map((o) => (
              <button
                key={o.key}
                type="button"
                onClick={() => onSelect(o.key)}
                className="flex items-center gap-2.5 w-full"
                style={{
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: o.key === status ? `${o.color}14` : 'transparent',
                  border: o.key === status ? `1px solid ${o.color}66` : '1px solid transparent',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: o.color, flexShrink: 0 }} />
                <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 12, fontWeight: 600, color: T.ink }}>
                  {o.label}
                </span>
                {o.key === status && (APP_NEW ? <SysIcon name="fajka" size={18} style={{ marginLeft: 'auto' }} /> : <HandCheck size={14} style={{ marginLeft: 'auto', color: o.color }} />)}
              </button>
            ))}
          </div>
          {/* Vízia — vysvetlivka (pozvánka, nie funkčné) */}
          <div style={{ marginTop: 10, paddingTop: 8, borderTop: `1px solid ${T.hairline}` }}>
            <p style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 10, lineHeight: 1.5, color: T.inkDim }}>
              {t('pack.dog.healthVision')}
            </p>
            <span
              style={{
                display: 'inline-block',
                marginTop: 6,
                fontFamily: FONT_UI,
                fontSize: 10,
                letterSpacing: '0.22em',
                textTransform: 'uppercase',
                color: T.inkFaint,
              }}
            >
              {t('pack.dog.visionNotLive')}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// FIX9: static memorial chip — replaces HealthBadge (+ its dropdown) for a deceased
// dog. Same grid slot as HealthBadge, but needitovateľné; palette matches AngelBadge.
function InLovingMemoryBadge() {
  const t = useT();
  return (
    <div
      className="flex w-full items-center justify-center gap-1.5"
      style={{
        height: 30,
        padding: '0 12px',
        borderRadius: 999,
        background: 'linear-gradient(180deg, #F4F6FB 0%, #D9DEE8 100%)',
        border: '1.5px solid rgba(180,190,210,0.6)',
        fontFamily: FONT_UI,
        fontSize: 10,
        letterSpacing: '0.22em',
        textTransform: 'uppercase',
        fontWeight: 600,
        color: '#3a4256',
        lineHeight: 1,
      }}
    >
      <span aria-hidden style={{ fontSize: 10, lineHeight: 1 }}>🕊</span>
      {t('pack.dog.inLovingMemory')}
    </div>
  );
}

// Pulzujúca svietiaca zelená bodka vľavo od mena = pes žije. Hover → odkaz.
function AliveDot() {
  const t = useT();
  const [hover, setHover] = useState(false);
  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <style>{`@keyframes alive-pulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(34,197,94,0.55), 0 0 7px 2px rgba(34,197,94,0.55); }
        50% { box-shadow: 0 0 0 5px rgba(34,197,94,0), 0 0 13px 4px rgba(34,197,94,0.85); }
      }`}</style>
      <span
        aria-label={t('pack.dog.ariaStillAlive')}
        style={{
          width: 11,
          height: 11,
          borderRadius: '50%',
          flexShrink: 0,
          background: 'radial-gradient(circle at 35% 30%, #7EF0AC 0%, #22C55E 70%)',
          animation: 'alive-pulse 2.4s ease-in-out infinite',
        }}
      />
      {hover && (
        <span
          className="absolute"
          style={{
            bottom: 'calc(100% + 9px)',
            left: '50%',
            transform: 'translateX(-50%)',
            whiteSpace: 'nowrap',
            zIndex: 8,
            background: T.ink,
            color: T.card,
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 10,
            fontWeight: 500,
            padding: '8px 12px',
            borderRadius: 8,
            boxShadow: PACK_SHADOW.panel,
          }}
        >
          {t('pack.dog.stillAliveTooltip')}
        </span>
      )}
    </span>
  );
}

// FIX9: static silver dove — replaces AliveDot for a deceased dog. Same size/position,
// no pulse (pulse = "alive"); palette matches AngelBadge.
function AngelDot() {
  const t = useT();
  const [hover, setHover] = useState(false);
  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <span
        role="img"
        aria-label={t('pack.dog.ariaInAngelForm')}
        style={{
          width: 11,
          height: 11,
          borderRadius: '50%',
          flexShrink: 0,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 10,
          lineHeight: 1,
          background: 'radial-gradient(circle at 35% 30%, #F4F6FB 0%, #D9DEE8 70%)',
          boxShadow: '0 0 0 1px rgba(180,190,210,0.6)',
        }}
      >
        🕊
      </span>
      {hover && (
        <span
          className="absolute"
          style={{
            bottom: 'calc(100% + 9px)',
            left: '50%',
            transform: 'translateX(-50%)',
            whiteSpace: 'nowrap',
            zIndex: 8,
            background: T.ink,
            color: T.card,
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 10,
            fontWeight: 500,
            padding: '8px 12px',
            borderRadius: 8,
            boxShadow: PACK_SHADOW.panel,
          }}
        >
          {t('pack.dog.angelFormTooltip')}
        </span>
      )}
    </span>
  );
}

// Ikonové tlačítko v rohu bloku 1 (Document / Passport / Lost) + tooltip vľavo.
function IconBtn({
  icon,
  label,
  active,
  soon,
  danger,
  tooltipSide = 'left',
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  soon?: boolean;
  danger?: boolean;
  tooltipSide?: 'left' | 'right';
  onClick?: () => void;
}) {
  const [hover, setHover] = useState(false);
  const clickable = !soon && !!onClick;
  // Farebné rozlíšenie: klikateľné = zlaté plné · soon = vyblednuté (svetlé, nízka opacita).
  let bg: string;
  let border: string;
  let iconColor: string;
  let op = 1;
  if (soon) {
    op = 0.5;
    if (danger) {
      bg = 'rgba(192, 57, 43, 0.05)';
      border = 'rgba(192, 57, 43, 0.22)';
      iconColor = '#C0392B';
    } else {
      bg = 'rgba(201, 154, 63, 0.04)';
      border = T.hairline;
      iconColor = T.inkFaint;
    }
  } else {
    bg = active ? 'rgba(201, 154, 63, 0.22)' : 'rgba(201, 154, 63, 0.12)';
    border = active ? 'rgba(201, 154, 63, 0.65)' : 'rgba(201, 154, 63, 0.50)';
    iconColor = T.accentGold;
  }
  return (
    <div className="relative" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button
        type="button"
        onClick={() => (clickable ? onClick?.() : setHover((v) => !v))}
        aria-label={label}
        className="inline-flex items-center justify-center"
        style={{
          width: 36,
          height: 36,
          borderRadius: 12,
          background: bg,
          border: `1px solid ${border}`,
          color: iconColor,
          cursor: clickable ? 'pointer' : 'help',
          opacity: op,
          transition: 'all 0.15s',
        }}
      >
        {icon}
      </button>
      {hover && (
        <span
          className="absolute"
          style={{
            top: '50%',
            ...(tooltipSide === 'right'
              ? { left: 'calc(100% + 8px)' }
              : { right: 'calc(100% + 8px)' }),
            transform: 'translateY(-50%)',
            width: 184,
            zIndex: 20,
            background: T.ink,
            color: T.card,
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 10,
            lineHeight: 1.4,
            padding: '8px 12px',
            borderRadius: 8,
            boxShadow: PACK_SHADOW.panel,
            textAlign: 'left',
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// TilePanel — accordion panel opened from a HubTile (Health/Training).
// Papyrus card with a gold halo icon + title + tagline, then children.
// ---------------------------------------------------------------------------
function TilePanel({
  icon,
  title,
  tagline,
  children,
}: {
  icon: string;
  title: string;
  tagline: string;
  children: React.ReactNode;
}) {
  return (
    <section
      style={{
        background: T.cardGrad,
        border: `1.5px solid ${T.cardEdge}`,
        borderRadius: 16,
        padding: 24,
        boxShadow: T.cardShadow,
      }}
    >
      <div className="flex items-center gap-3" style={{ marginBottom: 18 }}>
        <span
          className="inline-flex items-center justify-center"
          style={{
            width: 44,
            height: 44,
            borderRadius: '50%',
            flexShrink: 0,
            background: 'rgba(201, 154, 63, 0.10)',
            border: `1px solid ${PACK_THEME.border}`,
          }}
        >
          <img src={`/icons/pack/${icon}.svg`} alt="" style={{ width: 24, height: 24, filter: GOLD_FILTER }} />
        </span>
        <div className="flex flex-col" style={{ gap: 3 }}>
          <h3
            style={{
              fontFamily: "'Cinzel', serif",
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: T.ink,
              lineHeight: 1,
            }}
          >
            {title}
          </h3>
          <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 12, color: T.inkDim }}>
            {tagline}
          </span>
        </div>
      </div>
      <div className="flex flex-col" style={{ gap: 14 }}>{children}</div>
    </section>
  );
}

// PreviewRow — one feature line inside a TilePanel. `live` = active green dot,
// otherwise a "soon" chip (never red — CLAUDE.md guilt ban).
function PreviewRow({
  lucide,
  label,
  desc,
  live,
}: {
  lucide: React.ReactNode;
  label: string;
  desc: string;
  live?: boolean;
}) {
  const t = useT();
  return (
    <div
      className="flex items-start gap-3"
      style={{
        padding: '12px 16px',
        borderRadius: 14,
        background: live ? 'rgba(61, 122, 78, 0.07)' : T.cardSoft,
        border: `1px solid ${live ? 'rgba(61, 122, 78, 0.28)' : T.hairline}`,
      }}
    >
      <span
        className="inline-flex items-center justify-center shrink-0"
        style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          background: 'rgba(201, 154, 63, 0.10)',
          color: T.accentGold,
        }}
      >
        {lucide}
      </span>
      <div className="flex flex-col" style={{ gap: 2, minWidth: 0 }}>
        <div className="flex items-center gap-2">
          <span
            style={{
              fontFamily: "'Cinzel', serif",
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.02em',
              textTransform: 'uppercase',
              color: T.ink,
            }}
          >
            {label}
          </span>
          {live ? (
            <span
              className="inline-flex items-center gap-1"
              style={{
                fontFamily: FONT_UI,
                fontSize: 10,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: T.growGreen,
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: T.growGreen }} />
              {t('pack.dog.statusLive')}
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1"
              style={{
                padding: '4px 8px',
                borderRadius: 999,
                background: T.tileBg,
                fontFamily: FONT_UI,
                fontSize: 10,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: T.inkFaint,
              }}
            >
              {APP_NEW ? <SysIcon name="zamok" size={18} /> : <HandLock size={10} />}
              {t('pack.dog.soon')}
            </span>
          )}
        </div>
        <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 12, color: T.inkDim, lineHeight: 1.35 }}>
          {desc}
        </span>
      </div>
    </div>
  );
}

// VisionCallout — note tying a tile to the bigger mission. tone gold (default)
// or purple (Hektor accent) so it stands out against a gold card above it.
function VisionCallout({ title, body, tone = 'gold' }: { title: string; body: string; tone?: 'gold' | 'purple' }) {
  const purple = tone === 'purple';
  const accent = purple ? T.partHek : T.accentGold;
  return (
    <div
      style={{
        marginTop: 4,
        padding: '16px 16px',
        borderRadius: 14,
        background: purple ? 'rgba(46, 95, 208, 0.10)' : 'rgba(201, 154, 63, 0.07)',
        border: `1px solid ${purple ? 'rgba(46, 95, 208, 0.34)' : 'rgba(201, 154, 63, 0.26)'}`,
      }}
    >
      <div className="flex items-center gap-2" style={{ marginBottom: 5 }}>
        {APP_NEW ? <SysIcon name="iskra" size={18} /> : <Sparkles className="h-3.5 w-3.5" style={{ color: accent }} />}
        <span
          style={{
            fontFamily: FONT_UI,
            fontSize: 10,
            fontWeight: 600,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: T.ink,
          }}
        >
          {title}
        </span>
      </div>
      <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 12, color: T.inkDim, lineHeight: 1.45 }}>
        {body}
      </span>
    </div>
  );
}

// OverviewFact — one labelled fact in the Health overview. `live` = green value,
// `soon` = muted value + tiny lock; `hint` = small secondary value.
function OverviewFact({
  label,
  value,
  hint,
  live,
  soon,
}: {
  label: string;
  value: string;
  hint?: string;
  live?: boolean;
  soon?: boolean;
}) {
  return (
    <div className="flex flex-col" style={{ gap: 2, minWidth: 0 }}>
      <span
        style={{
          fontFamily: FONT_UI,
          fontSize: 10,
          letterSpacing: '0.22em',
          textTransform: 'uppercase',
          color: T.inkFaint,
        }}
      >
        {label}
      </span>
      <span className="inline-flex items-center gap-1.5" style={{ minWidth: 0 }}>
        <span
          style={{
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 14,
            fontWeight: 600,
            color: live ? T.growGreen : soon ? T.inkFaint : T.ink,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {value}
        </span>
        {live && <span style={{ width: 7, height: 7, borderRadius: '50%', background: T.growGreen, flexShrink: 0 }} />}
        {soon && (APP_NEW ? <SysIcon name="zamok" size={18} /> : <HandLock size={10} className="shrink-0" style={{ color: T.inkFaint }} />)}
        {hint && (
          <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 10, color: T.inkDim }}>· {hint}</span>
        )}
      </span>
    </div>
  );
}

// CriticalChip — the vital lines a vet reads first (allergies / conditions / meds).
function CriticalChip({ lucide, label, value }: { lucide: React.ReactNode; label: string; value: string }) {
  return (
    <div
      className="flex items-center gap-2.5"
      style={{ padding: '12px 12px', borderRadius: 8, background: T.tileBg, border: `1px solid ${T.border}` }}
    >
      <span style={{ color: T.accentGold, display: 'inline-flex' }}>{lucide}</span>
      <div className="flex flex-col" style={{ gap: 1, minWidth: 0 }}>
        <span
          style={{
            fontFamily: FONT_UI,
            fontSize: 10,
            letterSpacing: '0.22em',
            textTransform: 'uppercase',
            color: T.inkFaint,
          }}
        >
          {label}
        </span>
        <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 12, color: T.inkDim }}>{value}</span>
      </div>
    </div>
  );
}

// TestChip — a test entry with a "Make test" CTA pill (coming soon).
function TestChip({
  lucide,
  label,
  sub,
  cta = 'Make test',
  onClick,
}: {
  lucide: React.ReactNode;
  label: string;
  sub: string;
  cta?: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 text-left"
      style={{
        padding: '12px 16px',
        borderRadius: 14,
        background: 'rgba(46, 95, 208, 0.09)',
        border: '1px solid rgba(46, 95, 208, 0.30)',
        cursor: 'pointer',
      }}
    >
      <span
        className="inline-flex items-center justify-center shrink-0"
        style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(46, 95, 208, 0.14)', color: T.partHek }}
      >
        {lucide}
      </span>
      <div className="flex flex-col" style={{ gap: 2, minWidth: 0, flex: 1 }}>
        <span
          style={{
            fontFamily: "'Cinzel', serif",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.02em',
            textTransform: 'uppercase',
            color: T.ink,
          }}
        >
          {label}
        </span>
        <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 10, color: T.inkDim, lineHeight: 1.3 }}>
          {sub}
        </span>
      </div>
      <span
        className="inline-flex items-center gap-1.5 shrink-0"
        style={{
          padding: '8px 12px',
          borderRadius: 999,
          background: 'rgba(46, 95, 208, 0.16)',
          border: '1px solid rgba(46, 95, 208, 0.42)',
          fontFamily: FONT_UI,
          fontSize: 10,
          fontWeight: 600,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: T.partHek,
        }}
      >
        {APP_NEW ? <SysIcon name="zamok" size={18} /> : <HandLock size={10} />}
        {cta}
      </span>
    </button>
  );
}

// SubCard — a bigger coming-soon block (Vet centre / Food protocol).
function SubCard({ lucide, title, desc }: { lucide: React.ReactNode; title: string; desc: string }) {
  const t = useT();
  const [hover, setHover] = useState(false);
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        position: 'relative',
        padding: '16px 16px',
        borderRadius: 16,
        background: T.cardGrad,
        // Papyrus lock: okraj je konštantný 1.5px cardEdge, hover teraz nesie tieň
        // (predtým rozdiel v alfa okraja, ktorý lock zjednotil).
        border: `1.5px solid ${T.cardEdge}`,
        boxShadow: hover ? T.cardShadow : T.panelShadow,
        transition: 'box-shadow 0.2s',
      }}
    >
      <span
        className="absolute inline-flex items-center gap-1"
        style={{
          top: 12,
          right: 12,
          padding: '4px 8px',
          borderRadius: 999,
          background: T.tileBg,
          fontFamily: FONT_UI,
          fontSize: 10,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: T.inkFaint,
        }}
      >
        {APP_NEW ? <SysIcon name="zamok" size={18} /> : <HandLock size={10} />}
        {t('pack.dog.soon')}
      </span>
      <span
        className="inline-flex items-center justify-center"
        style={{
          width: 40,
          height: 40,
          borderRadius: '50%',
          background: 'rgba(201, 154, 63, 0.10)',
          border: `1px solid ${PACK_THEME.hairline}`,
          color: T.accentGold,
          marginBottom: 10,
        }}
      >
        {lucide}
      </span>
      <h4
        style={{
          fontFamily: "'Cinzel', serif",
          fontSize: 14,
          fontWeight: 700,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: T.ink,
          marginBottom: 5,
        }}
      >
        {title}
      </h4>
      <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 12, color: T.inkDim, lineHeight: 1.4 }}>
        {desc}
      </span>
    </div>
  );
}

function DownloadButton({
  label,
  href,
  filename,
  primary,
}: {
  label: string;
  href: string | null;
  filename: string;
  primary?: boolean;
}) {
  const t = useT();
  const enabled = !!href;

  // PRIMARY — zlatý card: ikona v kruhu + eyebrow/„Certificate" + PDF ↓
  if (primary) {
    const style: React.CSSProperties = {
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      width: '100%',
      padding: '12px 16px',
      borderRadius: 14,
      textDecoration: 'none',
      background: enabled ? 'linear-gradient(180deg, #F5C73D 0%, #E69E1A 100%)' : 'rgba(201,154,63,0.12)',
      color: enabled ? '#3d1f00' : T.inkFaint,
      boxShadow: enabled ? '0 10px 24px -12px rgba(201,154,63,0.75)' : 'none',
      cursor: enabled ? 'pointer' : 'not-allowed',
    };
    const inner = (
      <>
        {enabled
          ? <BrandIcon name="dogposter" size={30} tint="dark" style={{ flexShrink: 0 }} />
          : <Loader2 className="h-5 w-5 animate-spin" style={{ flexShrink: 0, color: '#3d1f00' }} />
        }
        <span className="flex flex-col" style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
          <span style={{ fontFamily: FONT_UI, fontSize: 10, letterSpacing: '0.22em', textTransform: 'uppercase', opacity: 0.7, lineHeight: 1 }}>
            {t('pack.dog.certOfficialRecord')}
          </span>
          <span style={{ fontFamily: "'Cinzel', serif", fontSize: 14, fontWeight: 700, letterSpacing: '0.02em', lineHeight: 1.25 }}>
            {t('pack.dog.docCertificate')}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5" style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 10, fontWeight: 600, flexShrink: 0 }}>
          {enabled ? 'PDF' : '…'}
          {APP_NEW ? <SysIcon name="stiahnut" size={20} /> : <Download className="h-4 w-4" />}
        </span>
      </>
    );
    return enabled ? (
      <a href={href!} download={filename} target="_blank" rel="noopener noreferrer" style={style} onClick={openPdf(href!)}>{inner}</a>
    ) : (
      <div style={style} title={t('pack.dog.generating')}>{inner}</div>
    );
  }

  // SECONDARY — zlato-tónovaný mini card (Vertical / Horizontal)
  const style: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    width: '100%',
    padding: '12px 12px',
    borderRadius: 8,
    textDecoration: 'none',
    background: T.tileBg,
    border: `1px solid ${enabled ? 'rgba(201,154,63,0.32)' : T.hairline}`,
    color: enabled ? T.ink : T.inkFaint,
    fontFamily: FONT_UI,
    fontSize: 10,
    letterSpacing: '0.22em',
    textTransform: 'uppercase',
    fontWeight: 600,
    cursor: enabled ? 'pointer' : 'not-allowed',
  };
  const inner = (
    <>
      {enabled ? (APP_NEW ? <SysIcon name="stiahnut" size={18} /> : <Download className="h-3.5 w-3.5" style={{ color: T.accentGold }} />) : <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {label}
    </>
  );
  return enabled ? (
    <a href={href!} download={filename} target="_blank" rel="noopener noreferrer" style={style} onClick={openPdf(href!)}>{inner}</a>
  ) : (
    <div style={style} title="Generating…">{inner}</div>
  );
}

function NotFoundBox() {
  const t = useT();
  return (
    <div
      style={{
        background: T.cardGrad,
        borderRadius: 16,
        padding: 24,
        maxWidth: 480,
        margin: '0 auto',
        border: `1.5px solid ${T.cardEdge}`,
        boxShadow: T.cardShadow,
      }}
    >
      <h2
        style={{
          fontFamily: "'Cinzel', serif",
          fontSize: 20,
          letterSpacing: '0.02em',
          textTransform: 'uppercase',
          fontWeight: 700,
          color: T.ink,
          marginBottom: 10,
        }}
      >
        {t('pack.dog.notFound')}
      </h2>
      <p style={{ fontFamily: "'Space Grotesk', sans-serif", color: T.inkDim, fontSize: 14, marginBottom: 20 }}>
        {t('pack.dog.notFoundDesc')}
      </p>
      <Link
        to="/pack"
        className="inline-flex items-center justify-center gap-2 w-full"
        style={{
          background: T.ink,
          color: T.card,
          padding: '12px 16px',
          borderRadius: 12,
          fontFamily: FONT_UI,
          letterSpacing: '0.22em',
          fontSize: 10,
          textTransform: 'uppercase',
          fontWeight: 600,
          textDecoration: 'none',
        }}
      >
        <BackLinkIcon />
        {t('pack.dog.backToPack')}
      </Link>
    </div>
  );
}

function ErrorBox({ message }: { message: string }) {
  const t = useT();
  return (
    <div style={{ background: T.cardGrad, border: `1.5px solid ${T.cardEdge}`, boxShadow: T.cardShadow, borderRadius: 16, padding: 16, maxWidth: 480, margin: '0 auto' }}>
      <p style={{ fontFamily: "'Space Grotesk', sans-serif", color: T.ink }}>
        {t('pack.dog.errorLoading')}
      </p>
      <p style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 10, color: T.inkDim, marginTop: 6 }}>
        {message}
      </p>
    </div>
  );
}
