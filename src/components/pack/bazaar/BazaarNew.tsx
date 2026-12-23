// MARKET — SPRIEVODCA „PRIDAŤ PONUKU" `/pack/bazaar/new` (+ `?edit=<id>`), KÔŠ 3 ROBÍM ÚLOHU (12. 12. 2026): bez lišty, hore AINUBIS +
// šípka, vpravo nič (lock architektura-pack §3).
// 13. 12. 2026 (Matej): TRI kroky — 1 typ (+ kto ponúka) → 2 kategória → 3 fotky, názov, popis, cena, stav a poloha NA JEDNEJ obrazovke
// so scrollom a Zverejniť. Krok „ukázať vo FEEDe“ aj odkaz na web zanikli: ponuka ide do FEEDu automaticky.
// Progres = `FlowBar` z krstu (*„zosúladme prvky a nemajme furt nové“*), nie vlastný pruh.
// Bez hotového DOG ID namiesto sprievodcu pozvánka dokončiť ho (`useGate`; server to vynúti aj tak, `bazaar_gate()`).
// 23. 12. 2026 (pred ostrou): „Predávaš ako“ súkromná osoba / podnikateľ (povinné zo zákona, bez predvoľby) · po zverejnení ponuku
// prečíta AINUBIS a obrazovka ukáže, ako dopadla · fotky sa pri úprave a v koncepte nestrácajú · mesto bez ulice.
// 🔴 Rozrobený text sa drží v IndexedDB (`bigStore`), nikdy v localStorage; fotky sa nahrávajú hneď a v koncepte je len ich adresa.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PackTopRow } from '@/components/pack/PackTopRow';
import { MessagingOverlayHost } from '@/components/pack/PackLayout';
import { SosStyles } from '@/components/pack/sos/sosShared';
import { SysIcon } from '@/components/pack/SysIcon';
import { PLACE_FORM_CSS } from '@/components/pack/mapnotes/PlacePhotoSlots';
import { DEV_NOAUTH } from '@/components/pack/mapnotes/devMockNotes';
import { compressFile } from '@/lib/photoIntake';
import { uploadMarketPhoto } from '@/services/cloudinaryService';
import { useFeedPos } from '@/components/pack/feed/feedData';
import { FONT_TITLE, FONT_UI, PACK_BOX, PACK_R, PACK_SPACE as S, PACK_TEXT, PACK_THEME as T, PF_FIELD_CSS, PROGRESS_CSS } from '@/components/pack/packTheme';
import { LAPIS, PICK_INK } from '@/components/pack/navGoldSkin';
import { B3_CSS } from '@/lib/papyrus3d';
import { FlowBar } from '@/components/screens/flowRedress';
import { fpBarCss } from '@/components/screens/flowP3dSkin';
import { bigDel, bigGet, bigSet } from '@/lib/bigStore';
import { getSessionUser } from '@/lib/sharedFetch';
import { MAPY_API_KEY, MAPY_BASE } from '@/lib/env';
import {
  MAX_PHOTOS, bazaarApi, categoriesFor, defaultPriceMode, nameOf, needsPhoto, useBazaarCatalog, useGate, useListing, useReviewWatch,
  type BazaarListing, type BazaarListingInput, type PriceMode,
} from '@/lib/bazaar/bazaarData';
import { marketUrl } from '@/lib/bazaar/marketUrl';
import { BAZAAR_CSS, Chip, MarketGlyph, reviewNote, saveError, useBazaarTx, useListingPrice } from './bazaarUi';
import { shareOut } from '@/components/pack/feed/feedShare';

const DRAFT_KEY = 'bazaar-draft-v1';
/** Ako človek predával naposledy ('0' súkromne, '1' podnik) + názov podniku: druhá ponuka sa na to isté nepýta znova. */
const TRADER_KEY = 'bazaar-trader-v1';
const STEPS = ['type', 'category', 'details'] as const;
type Step = (typeof STEPS)[number];
const CONDITIONS = ['like_new', 'good', 'worn'] as const;

interface Place { label: string; lat: number; lng: number; country: string | null; region: string | null }
interface Draft {
  typeId: string | null; categoryId: string | null; title: string; description: string; photos: string[];
  priceText: string; priceMode: PriceMode | null; condition: string | null; place: Place | null;
  /** `null` = ešte nevybral; bez výberu sa nezverejní. */
  trader: boolean | null; traderName: string;
}
const EMPTY: Draft = { typeId: null, categoryId: null, title: '', description: '', photos: [], priceText: '', priceMode: null, condition: null, place: null, trader: null, traderName: '' };
const lastTrader = (): Pick<Draft, 'trader' | 'traderName'> => {
  try {
    const v = localStorage.getItem(TRADER_KEY);
    return v ? { trader: v[0] === '1', traderName: v.slice(1) } : { trader: null, traderName: '' };
  } catch { return { trader: null, traderName: '' }; }
};

// ⚠️ JS template literal — spätný apostrof v komentári ho ukončí (`npm run check:css`).
const CSS = `
.bzn-wrap{min-height:100dvh;}
.bzn-col{flex:1 1 auto;width:100%;max-width:640px;min-height:100dvh;margin:0 auto;padding:calc(env(safe-area-inset-top,0px) + ${S.md}px) ${S.lg}px ${S.xl}px;display:flex;flex-direction:column;gap:${S.lg}px;font-family:${FONT_UI};color:${T.inkStrong};}
.bzn-q{margin:0;font-family:${FONT_TITLE};font-weight:700;font-size:${PACK_TEXT.h2}px;line-height:1.2;letter-spacing:.02em;color:${T.inkStrong};} /* písmo: nadpis */
.bzn-sub{margin:0;font-size:${PACK_TEXT.body}px;line-height:1.45;color:${T.inkWarm};}
.bzn-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${S.md}px;}
.bzn-tile{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${S.sm}px;min-height:96px;padding:${S.md}px;text-align:center;border-radius:${PACK_R.tile}px;border:1.5px solid ${T.cardEdge};background:${T.cardGrad};font-size:${PACK_TEXT.body}px;font-weight:600;}
.bzn-tile.on{border-color:${LAPIS.edge};box-shadow:inset 0 0 0 1px ${LAPIS.edge};background:${LAPIS.fill};color:${PICK_INK.lapis};}
.bzn-tile .bz-em{font-size:${PACK_TEXT.h1}px;}
.bzn-list{display:flex;flex-direction:column;gap:${S.sm}px;}
.bzn-row{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:${S.md}px;min-height:48px;padding:${S.sm}px ${S.md}px;border-radius:${PACK_R.tile}px;border:1px solid ${T.border};background:${T.tileBg};font-size:${PACK_TEXT.lead}px;font-weight:600;}
.bzn-row.on{border-color:${LAPIS.edge};box-shadow:inset 0 0 0 1px ${LAPIS.edge};background:${LAPIS.fill};color:${PICK_INK.lapis};}
.bzn-field{display:flex;flex-direction:column;gap:${S.xs}px;}
.bzn-field input,.bzn-field textarea{width:100%;padding:${S.md}px;font-family:${FONT_UI};font-size:${PACK_TEXT.lead}px;color:${T.inkStrong};}
.bzn-field textarea{min-height:104px;resize:vertical;}
.bzn-slots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${S.sm}px;}
.bzn-slot{position:relative;aspect-ratio:1/1;border-radius:${PACK_R.tile}px;border:1px solid ${T.border};background:${T.tileBg} center/cover no-repeat;display:grid;place-items:center;}
.bzn-slot--add{all:unset;box-sizing:border-box;cursor:pointer;aspect-ratio:1/1;border-radius:${PACK_R.tile}px;border:1.5px dashed ${T.cardEdge};background:${T.tileBg};display:grid;place-items:center;}
.bzn-x{all:unset;position:absolute;right:${S.xs}px;top:${S.xs}px;width:24px;height:24px;border-radius:${PACK_R.pill}px;background:rgba(10,8,4,0.6);display:grid;place-items:center;cursor:pointer;}
.bzn-busy{position:absolute;inset:0;border-radius:inherit;background:rgba(255,253,247,0.55);}
.bzn-sug{display:flex;flex-direction:column;border-radius:${PACK_R.tile}px;overflow:hidden;border:1px solid ${T.border};}
.bzn-sug button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;padding:${S.sm}px ${S.md}px;min-height:44px;border-top:1px solid ${T.hairline};font-size:${PACK_TEXT.body}px;font-weight:600;}
.bzn-sug button:first-child{border-top:0;}
.bzn-sug small{font-weight:400;color:${T.inkWarm};font-size:${PACK_TEXT.label}px;}
.bzn-box{padding:${S.md}px;display:flex;flex-direction:column;gap:${S.sm}px;}
.bzn-nav{display:grid;gap:${S.sm}px;margin-top:auto;padding-top:${S.md}px;}
.bzn-nav .pk-b3{width:100%;min-height:52px;font-size:${PACK_TEXT.lead}px;}
html.papyrus3d .bzn-q{font-family:'LT Museum',serif;font-weight:400;font-size:${PACK_TEXT.h1}px;letter-spacing:0;color:var(--p3d-ink);} /* písmo: nadpis */
html.papyrus3d .bzn-tile,html.papyrus3d .bzn-row{border:2.5px solid var(--p3d-ink);background:var(--p3d-paper-hi);}
html.papyrus3d .bzn-tile.on,html.papyrus3d .bzn-row.on{background:color-mix(in srgb,var(--p3d-gold) 34%,var(--p3d-paper));color:var(--p3d-ink);}
${fpBarCss('html.papyrus3d .bzn-col')}
`;

// ── FOTKY: nahrávajú sa hneď do vlastného priečinka `market/<uid>/` (server inú adresu neprijme), max 6 ──────────
async function uploadMarketFile(file: File, uid: string): Promise<string> {
  const { blob } = await compressFile(file);
  return (await uploadMarketPhoto(blob, uid, `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`)).secureUrl;
}
type Slot = { preview: string; url: string | null; busy: boolean };
function usePhotos() {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [error, setError] = useState(false);
  const ref = useRef(slots); ref.current = slots;
  useEffect(() => () => ref.current.forEach((p) => { if (p.preview.startsWith('blob:')) URL.revokeObjectURL(p.preview); }), []);
  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    const files = Array.from(list); // FileList je živý a `value = ''` ho vyprázdni počas await
    setError(false);
    let uid: string | undefined;
    if (!DEV_NOAUTH) {
      const { data } = await getSessionUser();
      uid = data.user?.id;
      if (!uid) { setError(true); return; }
    }
    for (const f of files.slice(0, MAX_PHOTOS - ref.current.length)) {
      const preview = URL.createObjectURL(f);
      if (!uid) { setSlots((p) => [...p, { preview, url: preview, busy: false }]); continue; }
      setSlots((p) => [...p, { preview, url: null, busy: true }]);
      uploadMarketFile(f, uid)
        .then((url) => setSlots((p) => p.map((x) => (x.preview === preview ? { ...x, url, busy: false } : x))))
        .catch(() => { setSlots((p) => p.filter((x) => x.preview !== preview)); setError(true); });
    }
  };
  const remove = (preview: string) => setSlots((p) => p.filter((x) => x.preview !== preview));
  // Upravovaná ponuka aj koncept prídu až po prvom vykreslení: fotky sa vkladajú sem, inak by ich uloženie zmazalo.
  const load = useCallback((urls: string[]) => setSlots(urls.map((u) => ({ preview: u, url: u, busy: false }))), []);
  return { slots, add, remove, load, error, busy: slots.some((x) => x.busy), urls: slots.filter((x) => x.url && !x.url.startsWith('blob:')).map((x) => x.url as string) };
}

// ── POLOHA: hľadanie miesta (Mapy.com suggest — 4. kópia toho istého volania, viď PlaceSearch.tsx) ────────────
type Sug = { name: string; sub: string; lat: number; lng: number; country: string | null; region: string | null };
type MapyItem = { name?: string; label?: string; location?: string; position?: { lat?: number; lon?: number }; regionalStructure?: { type?: string; name?: string; isoCode?: string }[] };
const toSug = (it: MapyItem): Sug => ({
  name: it.name || '', sub: [it.label, it.location].filter(Boolean).join(' · '),
  lat: it.position?.lat as number, lng: it.position?.lon as number,
  country: it.regionalStructure?.find((r) => r.type === 'regional.country')?.isoCode?.toUpperCase() ?? null,
  region: it.regionalStructure?.find((r) => r.type === 'regional.region')?.name ?? null,
});
function useSuggest(q: string, lang: string, skip: string) {
  const [items, setItems] = useState<Sug[]>([]);
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2 || query === skip) { setItems([]); return; }
    const h = window.setTimeout(async () => {
      try {
        const res = await fetch(`${MAPY_BASE}/v1/suggest?query=${encodeURIComponent(query)}&lang=${encodeURIComponent(lang)}&limit=5&type=regional.municipality&type=regional.municipality_part&apikey=${MAPY_API_KEY}`);
        const data = await res.json() as { items?: MapyItem[] };
        setItems((data.items || []).map(toSug).filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lng)));
      } catch { setItems([]); }
    }, 250);
    return () => window.clearTimeout(h);
  }, [q, lang, skip]);
  return items;
}
async function reverse(lat: number, lng: number, lang: string): Promise<Place> {
  try {
    const res = await fetch(`${MAPY_BASE}/v1/rgeocode?lon=${lng}&lat=${lat}&lang=${encodeURIComponent(lang)}&apikey=${MAPY_API_KEY}`);
    const data = await res.json() as { items?: MapyItem[] };
    const it = data.items?.[0];
    const s = it ? toSug(it) : null;
    // Len obec a jej časť, nikdy ulica (veta pri poli to sľubuje).
    const part = (type: string) => it?.regionalStructure?.find((r) => r.type === type)?.name;
    const town = part('regional.municipality'), quarter = part('regional.municipality_part');
    return { label: [quarter !== town ? quarter : null, town].filter(Boolean).join(', '), lat, lng, country: s?.country ?? null, region: s?.region ?? null };
  } catch { return { label: '', lat, lng, country: null, region: null }; }
}

export default function BazaarNew() {
  const { tx, lang } = useBazaarTx();
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const editId = sp.get('edit');
  const { gate, failed: gateFailed, retry: gateRetry } = useGate(!editId);
  const { types, categories, ready } = useBazaarCatalog();
  const { l: editing, loading: editLoading } = useListing(editId ?? undefined);
  const { pos, canAsk, ask } = useFeedPos();

  const [d, setD] = useState<Draft>(EMPTY);
  const [step, setStep] = useState<Step>('type');
  const [hydrated, setHydrated] = useState(false);
  const [placeQ, setPlaceQ] = useState('');
  const [pickOpen, setPickOpen] = useState<null | 'type' | 'category'>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<BazaarListing | null>(null);
  const price = useListingPrice();
  const wantedParam = sp.get('wanted') === '1';
  const qParam = sp.get('q') ?? '';
  const wantedApplied = useRef(false);
  const [err, setErr] = useState<string | null>(null);
  const photos = usePhotos();
  const loadPhotos = photos.load;
  const fileRef = useRef<HTMLInputElement>(null);
  const hydratedFor = useRef<string | null>(null);

  // Koncept z IndexedDB (nový inzerát) alebo hodnoty upravovaného inzerátu.
  useEffect(() => {
    if (editId) {
      if (!editing || hydratedFor.current === editing.id) return;
      hydratedFor.current = editing.id;
      setD({
        typeId: editing.offer_type, categoryId: editing.category_id, title: editing.title, description: editing.description ?? '', photos: editing.photos,
        priceText: editing.price_cents != null ? String(editing.price_cents / 100) : '', priceMode: editing.price_mode, condition: editing.condition,
        place: editing.lat != null && editing.lng != null ? { label: editing.place_label ?? '', lat: editing.lat, lng: editing.lng, country: editing.country, region: editing.region } : null,
        trader: editing.trader, traderName: editing.trader_name ?? '',
      });
      loadPhotos(editing.photos); setPlaceQ([editing.place_label, editing.country].filter(Boolean).join(', '));
      setStep('details'); setHydrated(true);
      return;
    }
    if (hydratedFor.current) return;
    hydratedFor.current = 'draft';
    void bigGet<Draft>(DRAFT_KEY).then((v) => {
      const last = lastTrader();
      setD({ ...EMPTY, ...v, photos: [], trader: v?.trader ?? last.trader, traderName: v?.traderName || last.traderName });
      if (v?.photos?.length) loadPhotos(v.photos.filter((u) => u.includes('/market/')));   // koncept spred 23. 12. mal iný priečinok
      if (v?.place) setPlaceQ([v.place.label, v.place.country].filter(Boolean).join(', '));
      setHydrated(true);
    }).catch(() => setHydrated(true));
  }, [editId, editing, loadPhotos]);
  // Ukladá sa len text a voľby; adresy fotiek ide z `photos.urls` (už nahraté), blob náhľady nikdy.
  useEffect(() => {
    if (!hydrated || editId) return;
    const h = window.setTimeout(() => { void bigSet(DRAFT_KEY, { ...d, photos: photos.urls }); }, 400);
    return () => window.clearTimeout(h);
  }, [d, hydrated, editId, photos.urls]);

  // „Pridaj, čo zháňaš“ z prázdneho zoznamu: typ `wanted` a hľadaný text rovno v názve.
  useEffect(() => {
    if (!wantedParam || editId || !ready || !hydrated || wantedApplied.current) return;
    wantedApplied.current = true;
    const ty = types.find((x) => x.id === 'wanted');
    setD((x) => ({ ...x, typeId: 'wanted', categoryId: null, title: qParam ? qParam.slice(0, 80) : x.title, priceMode: defaultPriceMode(ty), priceText: '' }));
    setStep('category');
  }, [wantedParam, editId, ready, hydrated, types, qParam]);
  const set = useCallback((p: Partial<Draft>) => setD((x) => ({ ...x, ...p })), []);
  const type = types.find((x) => x.id === d.typeId);
  // Strom: kategória, ktorá má podkategórie, je len skupina — ponúkajú sa listy (a samostatné korene ako „Iné“).
  const cats = useMemo(() => { const all = categoriesFor(categories, d.typeId); return all.filter((c) => !all.some((k) => k.parent_id === c.id)); }, [categories, d.typeId]);
  const suggest = useSuggest(placeQ, lang, d.place?.label ?? '');
  const idx = STEPS.indexOf(step);
  const first = editId ? 'details' : 'type';

  const back = () => {
    if (step === first) { navigate(editId ? `/pack/bazaar/${editId}` : '/pack/map?plane=market', { replace: true }); return; }
    setStep(STEPS[idx - 1]);
  };
  const priceCents = d.priceText.trim() ? Math.round(Number(d.priceText.replace(',', '.')) * 100) : null;
  const priceBad = priceCents != null && (!Number.isFinite(priceCents) || priceCents < 1 || priceCents > 100_000_000);
  const priceOk = !priceBad && (!type?.has_price || priceCents != null || d.priceMode === 'negotiable' || d.priceMode === 'max');
  const needPhoto = needsPhoto(d.typeId);
  // „Predávaš ako“ sa pýta len tam, kde sa predáva: dar a Hľadám podnikateľa neriešia.
  const askTrader = !!type && type.id !== 'gift' && type.id !== 'wanted';
  const traderOk = !askTrader || d.trader === false || (d.trader === true && d.traderName.trim().length >= 2);
  // Čo ešte chýba, povie veta pri tlačidle: vypnuté tlačidlo bez dôvodu je slepá ulička.
  const missing = [
    !d.categoryId && tx('pack.bazaar.categories', 'Category'),
    needPhoto && photos.urls.length === 0 && tx('pack.bazaar.new.photos', 'Photos'),
    d.title.trim().length < 3 && tx('pack.bazaar.new.title', 'Title'),
    !priceOk && tx('pack.bazaar.new.priceShort', 'Price'),
    !traderOk && (d.trader ? tx('pack.bazaar.trader.name', 'Business name') : tx('pack.bazaar.trader.who', 'You are selling as')),
    !d.place && tx('pack.bazaar.new.town', 'Town or area'),
  ].filter((x): x is string => !!x);

  const pickType = (id: string) => {
    const ty = types.find((x) => x.id === id);
    set({ typeId: id, categoryId: d.typeId === id ? d.categoryId : null, priceMode: defaultPriceMode(ty), priceText: ty?.has_price ? d.priceText : '' });
    setStep('category');
  };
  const pickPlace = (p: Place) => { set({ place: p }); setPlaceQ([p.label, p.country].filter(Boolean).join(', ')); };
  const useMyPos = async () => {
    if (!pos) { ask(); return; }
    const p = await reverse(pos.lat, pos.lon, lang);
    pickPlace(p);
  };

  const publish = async () => {
    if (saving || photos.busy || missing.length || !d.typeId || !d.categoryId || !d.place) return;
    setSaving(true); setErr(null);
    const trader = askTrader && d.trader === true;
    const body: BazaarListingInput = {
      offer_type: d.typeId, category_id: d.categoryId, title: d.title.trim(), description: d.description.trim(), photos: photos.urls.slice(0, MAX_PHOTOS),
      price_cents: type?.has_price ? priceCents : null, price_mode: type?.has_price ? (d.priceMode ?? 'fixed') : 'free', condition: d.typeId === 'used' ? d.condition : null,
      lat: d.place.lat, lng: d.place.lng, place_label: d.place.label, country: d.place.country, region: d.place.region,
      trader, trader_name: trader ? d.traderName.trim() : null,
    };
    try {
      const id = await bazaarApi.saveListing(editId, body);
      if (!editId) await bigDel(DRAFT_KEY);
      if (askTrader) { try { localStorage.setItem(TRADER_KEY, `${trader ? 1 : 0}${trader ? d.traderName.trim() : ''}`); } catch { /* plné úložisko: opýta sa znova */ } }
      const saved = await bazaarApi.getListing(id).catch(() => null);
      if (saved) setDone(saved); else navigate(`/pack/bazaar/${id}`, { replace: true });
    } catch (e) {
      setErr(saveError(e, tx));
      setSaving(false);
    }
  };
  // AINUBIS ponuku číta 1 až 4 sekundy; obrazovka po odoslaní počká na verdikt a povie ho.
  useReviewWatch(done?.id ?? null, done?.review === 'pending' && !done.needs_human && !done.hidden, setDone);

  const shell = (children: ReactNode) => (
    <div className="pk-paper pk-plain bzn-wrap">
      <SosStyles />
      <style>{B3_CSS + PF_FIELD_CSS + PROGRESS_CSS + PLACE_FORM_CSS + BAZAAR_CSS + CSS}</style>
      <main className="bzn-col">
        <PackTopRow onBack={back} backLabel={tx('pack.bazaar.back', 'Market')} task />
        {children}
      </main>
      <MessagingOverlayHost />
    </div>
  );

  // ── BRÁNA: bez 100 % DOG ID pozvánka namiesto sprievodcu ──
  if (!editId && gateFailed) {
    return shell(
      <div className="bz-empty">
        <b>{tx('pack.bazaar.error', 'This did not load. Try again in a moment.')}</b>
        <button type="button" className="pk-b3 pk-b3--lapis" style={{ maxWidth: 280, minHeight: 52, padding: '0 24px' }} onClick={gateRetry}>{tx('pack.sos.retry', 'Try again')}</button>
      </div>,
    );
  }
  if (!editId && gate === null) return shell(<div className="pk-skel" style={{ height: 240, borderRadius: PACK_R.card }} aria-hidden />);
  if (!editId && gate === 'no_dog') {
    return shell(<div className="bz-empty" style={{ ...PACK_BOX.subblock }}><b>{tx('pack.bazaar.gate.noDog', 'Only the owner of a dog can offer things in Market.')}</b></div>);
  }
  if (!editId && gate === 'dogid') {
    return shell(
      <div className="bz">
        <div className="bz-empty" style={{ ...PACK_BOX.subblock }}>
          <SysIcon name="dog-id" size={48} />
          <b>{tx('pack.bazaar.gate.title', 'Finish your DOG ID first')}</b>
          <p>{tx('pack.bazaar.gate.text', 'Only members whose DOG ID is complete can offer things in Market. It keeps the pack honest, and it takes a few minutes.')}</p>
          <button type="button" className="pk-b3 pk-b3--lapis" style={{ maxWidth: 320 }} onClick={() => navigate('/pack/dogs/dogid')}>{tx('pack.bazaar.gate.cta', 'Finish DOG ID')}</button>
        </div>
      </div>,
    );
  }
  if ((editId && editLoading) || !ready || !hydrated) return shell(<div className="pk-skel" style={{ height: 240, borderRadius: PACK_R.card }} aria-hidden />);

  if (editId && !editing) return shell(<div className="bz-empty"><b>{tx('pack.bazaar.gone.title', 'This offer is gone')}</b></div>);

  if (done) {
    const note = reviewNote(done, tx);
    const live = !note && done.status !== 'hidden' && done.status !== 'done';
    return shell(
      <div className="bz" style={{ alignItems: 'center', textAlign: 'center', gap: S.lg }}>
        <SysIcon name={note ? 'ainubis' : 'fajka-zelena'} size={48} />
        <h1 className="bzn-q" role="status">{note ? note.text : editId ? tx('pack.bazaar.done.saved', 'Saved') : tx('pack.bazaar.done.title', 'Done. It is live.')}</h1>
        {note?.why && <p className="bzn-sub">{note.why}</p>}
        <p className="bzn-sub">{done.title} · {price(done)}</p>
        <div className="bzn-nav" style={{ width: '100%', marginTop: 0 }}>
          {note?.why
            ? <button type="button" className="pk-b3 pk-b3--lapis" onClick={() => { if (editId) { setDone(null); setSaving(false); } else navigate(`/pack/bazaar/new?edit=${done.id}`, { replace: true }); }}>{tx('pack.bazaar.edit', 'Edit')}</button>
            : <button type="button" className="pk-b3 pk-b3--lapis" onClick={() => navigate(`/pack/bazaar/${done.id}`, { replace: true })}>{tx('pack.bazaar.done.open', 'Open the offer')}</button>}
          {live && <button type="button" className="pk-b3 pk-b3--paper" onClick={() => void shareOut({ text: `${done.title} · ${price(done)}`, url: marketUrl(done.id), photo: done.photos[0] }, tx)}>{tx('pack.feed.act.share', 'Share')}</button>}
          <button type="button" className="bz-link" style={{ justifySelf: 'center' }} onClick={() => navigate('/pack/map?plane=market', { replace: true })}>{tx('pack.bazaar.done.list', 'Back to Market')}</button>
        </div>
      </div>,
    );
  }
  const pct = Math.round(((idx + 1) / STEPS.length) * 100);
  const lastStep = step === 'details';
  return shell(
    <>
      <FlowBar pct={pct} />

      {step === 'type' && (<>
        <h1 className="bzn-q">{tx('pack.bazaar.new.type', 'What are you offering?')}</h1>
        <div className="bzn-tiles">
          {types.map((ty) => (
            <button key={ty.id} type="button" className={`bzn-tile${d.typeId === ty.id ? ' on' : ''}`} onClick={() => pickType(ty.id)}>
              <MarketGlyph it={ty} size={40} />{nameOf(ty.name, lang)}
            </button>
          ))}
        </div>
      </>)}

      {step === 'category' && (<>
        <h1 className="bzn-q">{tx('pack.bazaar.new.category', 'What kind of thing is it?')}</h1>
        <div className="bzn-list">
          {cats.map((c) => (
            <button key={c.id} type="button" className={`bzn-row${d.categoryId === c.id ? ' on' : ''}`} onClick={() => { set({ categoryId: c.id }); setStep('details'); }}>
              <MarketGlyph it={c} size={22} />{nameOf(c.name, lang)}
            </button>
          ))}
        </div>
      </>)}

      {step === 'details' && (<>
        <h1 className="bzn-q">{tx('pack.bazaar.new.content', 'Show it and name it')}</h1>
        {/* Typ a kategória ostávajú na očiach a dajú sa zmeniť (Matej 13. 12. 2026: *„klik na pills a dropdown“*).
            Rozbalí sa ten istý zoznam riadkov ako v kroku 1 a 2 — žiadny nový prvok. */}
        <div className="bz-wrap" role="group">
          {type && <Chip on={pickOpen === 'type'} onClick={() => setPickOpen(pickOpen === 'type' ? null : 'type')}><MarketGlyph it={type} size={22} />{nameOf(type.name, lang)}</Chip>}
          {(() => { const c = categories.find((x) => x.id === d.categoryId); return c ? <Chip on={pickOpen === 'category'} onClick={() => setPickOpen(pickOpen === 'category' ? null : 'category')}><MarketGlyph it={c} size={22} />{nameOf(c.name, lang)}</Chip> : null; })()}
        </div>
        {pickOpen === 'type' && (
          <div className="bzn-list">
            {types.map((ty) => (
              <button key={ty.id} type="button" className={`bzn-row${d.typeId === ty.id ? ' on' : ''}`} onClick={() => {
                const keep = categoriesFor(categories, ty.id).some((c) => c.id === d.categoryId);
                set({ typeId: ty.id, categoryId: keep ? d.categoryId : null, priceMode: defaultPriceMode(ty), priceText: ty.has_price ? d.priceText : '' });
                setPickOpen(keep ? null : 'category');
              }}>
                <MarketGlyph it={ty} size={22} />{nameOf(ty.name, lang)}
              </button>
            ))}
          </div>
        )}
        {pickOpen === 'category' && (
          <div className="bzn-list">
            {cats.map((c) => (
              <button key={c.id} type="button" className={`bzn-row${d.categoryId === c.id ? ' on' : ''}`} onClick={() => { set({ categoryId: c.id }); setPickOpen(null); }}>
                <MarketGlyph it={c} size={22} />{nameOf(c.name, lang)}
              </button>
            ))}
          </div>
        )}
        <div className="bzn-field">
          <span className="bz-lbl">{tx('pack.bazaar.new.photos', 'Photos')} · {photos.slots.length}/{MAX_PHOTOS}</span>
          <div className="bzn-slots">
            {photos.slots.map((p) => (
              <div key={p.preview} className="bzn-slot" style={{ backgroundImage: `url(${p.preview})` }}>
                {p.busy && <span className="bzn-busy" />}
                <button type="button" className="bzn-x" aria-label={tx('pack.bazaar.new.photoRemove', 'Remove photo')} onClick={() => photos.remove(p.preview)}><SysIcon name="krizik" size={12} /></button>
              </div>
            ))}
            {photos.slots.length < MAX_PHOTOS && (
              <button type="button" className="bzn-slot--add" aria-label={tx('pack.bazaar.new.photoAdd', 'Add photos')} onClick={() => fileRef.current?.click()}><SysIcon name="foto" size={32} /></button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { void photos.add(e.target.files); e.target.value = ''; }} />
          {needPhoto && photos.urls.length === 0 && !photos.busy && <p className="bz-note">{tx('pack.bazaar.new.photoNeed', 'Add at least one photo. People want to see the thing.')}</p>}
          {photos.error && <p className="bz-note bz-note--bad" role="alert">{tx('pack.bazaar.new.photoErr', 'A photo did not upload. Try again.')}</p>}
        </div>
        <label className="bzn-field"><span className="bz-lbl">{tx('pack.bazaar.new.title', 'Title')}</span>
          <input className="pf-field" value={d.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} placeholder={tx('pack.bazaar.new.titlePh', 'e.g. Harness M, barely used')} />
        </label>
        <label className="bzn-field"><span className="bz-lbl">{tx('pack.bazaar.new.desc', 'Description')} · {tx('pack.bazaar.optional', 'optional')}</span>
          <textarea className="pf-field" value={d.description} maxLength={1000} onChange={(e) => set({ description: e.target.value })} />
        </label>
        <span className="bz-lbl">{type?.has_price ? tx('pack.bazaar.new.price', 'What is the price?') : tx('pack.bazaar.new.free', 'It is a gift')}</span>
        {!type?.has_price && <p className="bzn-sub">{tx('pack.bazaar.new.freeText', 'No price, no money. Someone from the pack gets it for free.')}</p>}
        {type?.has_price && (<>
          <div className="bz-wrap" role="group" aria-label={tx('pack.bazaar.new.mode', 'Price type')}>
            {type.price_modes.map((m) => (
              <Chip key={m} on={d.priceMode === m} onClick={() => set({ priceMode: m, priceText: m === 'free' ? '' : d.priceText })}>{tx(`pack.bazaar.mode.${m}`, ({ fixed: 'Fixed price', negotiable: 'Negotiable', from: 'From', max: 'Up to', free: 'Free' } as Record<string, string>)[m] ?? m)}</Chip>
            ))}
          </div>
          {d.priceMode !== 'free' && (
            <label className="bzn-field"><span className="bz-lbl">{d.priceMode === 'max' ? tx('pack.bazaar.new.priceMax', 'Maximum price (EUR)') : d.priceMode === 'from' ? tx('pack.bazaar.new.priceFrom', 'Price from (EUR)') : tx('pack.bazaar.new.priceEur', 'Price (EUR)')}</span>
              <input className="pf-field" inputMode="decimal" value={d.priceText} onChange={(e) => set({ priceText: e.target.value.replace(/[^\d.,]/g, '').slice(0, 9) })} placeholder="0" />
            </label>
          )}
          {priceBad && <p className="bz-note bz-note--bad" role="alert">{tx('pack.bazaar.new.priceBad', 'Enter a valid amount.')}</p>}
        </>)}
        {d.typeId === 'used' && (
          <div className="bzn-field"><span className="bz-lbl">{tx('pack.bazaar.new.condition', 'Condition')}</span>
            <div className="bz-wrap">{CONDITIONS.map((c) => <Chip key={c} on={d.condition === c} onClick={() => set({ condition: d.condition === c ? null : c })}>{tx(`pack.bazaar.cond.${c}`, ({ like_new: 'Like new', good: 'Good', worn: 'Worn' } as Record<string, string>)[c])}</Chip>)}</div>
          </div>
        )}
        {askTrader && (
          <div className="bzn-field"><span className="bz-lbl">{tx('pack.bazaar.trader.who', 'You are selling as')}</span>
            <div className="bz-wrap" role="group">
              <Chip on={d.trader === false} onClick={() => set({ trader: false })}>{tx('pack.bazaar.trader.private', 'A private person')}</Chip>
              <Chip on={d.trader === true} onClick={() => set({ trader: true })}>{tx('pack.bazaar.trader.business', 'A business')}</Chip>
            </div>
            {d.trader === true && <input className="pf-field" value={d.traderName} maxLength={80} onChange={(e) => set({ traderName: e.target.value })}
              placeholder={tx('pack.bazaar.trader.name', 'Business name')} aria-label={tx('pack.bazaar.trader.name', 'Business name')} />}
          </div>
        )}
        <span className="bz-lbl">{tx('pack.bazaar.new.place', 'Where is it?')}</span>
        <p className="bzn-sub">{tx('pack.bazaar.new.placeText', 'Only the town or area is shown, never your street.')}</p>
        <div className="bz-wrap">
          {(pos || canAsk) && <Chip onClick={() => void useMyPos()}><SysIcon name="poloha" size={16} />{tx('pack.bazaar.useLocation', 'Use my location')}</Chip>}
        </div>
        <label className="bzn-field"><span className="bz-lbl">{tx('pack.bazaar.new.town', 'Town or area')}</span>
          <input className="pf-field" value={placeQ} onChange={(e) => { setPlaceQ(e.target.value); if (d.place) set({ place: null }); }} placeholder={tx('pack.bazaar.new.townPh', 'e.g. Petržalka')} />
        </label>
        {suggest.length > 0 && !d.place && (
          <div className="bzn-sug">
            {suggest.map((s) => <button key={`${s.lat}${s.lng}${s.name}`} type="button" onClick={() => pickPlace({ label: s.name, lat: s.lat, lng: s.lng, country: s.country, region: s.region })}>{s.name}<small>{s.sub}</small></button>)}
          </div>
        )}
      </>)}

      <div className="bzn-nav">
        {lastStep && (<>
          <p className="bz-note">{tx('pack.bazaar.rules', 'Animals are not sold or given away here, and neither are medicines. Dogs find homes through shelters.')}</p>
          {missing.length > 0 && <p className="bz-note">{tx('pack.bazaar.new.missing', 'Still missing: {x}', { x: missing.join(', ') })}</p>}
          {err && <p className="bz-note bz-note--bad" role="alert">{err}</p>}
          <button type="button" className="pk-b3 pk-b3--lapis" disabled={saving || photos.busy || missing.length > 0} onClick={() => void publish()}>
            {editId ? tx('pack.bazaar.save', 'Save') : tx('pack.bazaar.publish', 'Publish')}
          </button>
        </>)}
      </div>
    </>,
  );
}
