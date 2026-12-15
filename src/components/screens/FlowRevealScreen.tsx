import { SHEET_PALE, SHEET_GLYPH, SHEET_CARVE } from '@/components/screens/flowPaleSkin';
import { SHEET_MEDAL } from '@/components/screens/flowMedallion';
import { SHEET_INTRO } from '@/components/screens/flowIntro';
import { SHEET_DOG } from '@/components/screens/flowDogPicker';
import { Sheets } from '@/lib/styleOnce';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useDogyptStore, MAIN_DOG_ID } from '@/store/dogyptStore';
import { useT, useLang } from '@/i18n/LanguageContext';
import { IS_APP } from '@/lib/isApp';
import { registerFreeInApp } from '@/lib/appRegister';
import { isKrst } from '@/lib/krst';
import { startKrstSeal, takeKrstSealError } from '@/lib/krstSeal';
import { prefetchKrstWall } from '@/lib/krstWall';
import { useFlowGuard } from '@/hooks/useFlowGuard';
import { useFlowKeyboardFix } from '@/hooks/useFlowKeyboardFix';
import { PageTopBar } from '@/components/PageTopBar';
import { HeroglyphFrame } from '@/components/HeroglyphFrame';
import { VerticalHeroglyphFrame } from '@/components/VerticalHeroglyphFrame';
import { FLOW_PALE_CSS, FLOW_CARVE_CSS } from '@/components/screens/flowPaleSkin';
import { FlowMedallion } from '@/components/screens/flowMedallion';
import { LetterReveal, REVEAL_S, LETTER_S } from '@/components/screens/flowIntro';
import { useFlowDogs, FlowDogHeader } from '@/components/screens/flowDogPicker';
import { MessageModal, MESSAGE_MAX_CHARS } from '@/components/screens/MessageScreen';
import { LAPIS } from '@/components/pack/navGoldSkin';
import { PACK_R } from '@/components/pack/packTheme';
import { LAB } from '@/lib/labTheme';
import { hekthorFace } from '@/lib/hekthorFaces';
import { FLOW_FULL } from '@/components/screens/flowFullSkin';

// ════════════════════════════════════════════════════════════════════════════
// ODHALENIE + ODKAZ — jedna obrazovka namiesto dvoch (25. 9. 2026)
// ────────────────────────────────────────────────────────────────────────────
// Matej 25. 9. 2026: *„malo by ísť odhalenie heroglyfov... hektor by povedal
// s fotkou: tvoj kľúč do dogyptu je hotový. prezri si unikátne dizajny.
// (pozrieť vertikál a horizontál) + tu by sme vsunuli aj pridať odkaz ktorý
// bude vidno verejne na stene do popupu?"* → *„súhlasím s návrhom"*.
// Nákres: `plany/nakres-chvost-flowu-2026-09-25.html` (obrazovka A).
//
// 🔑 ČO TÝMTO ZANIKÁ Z REŤAZE NOVÉHO VSTUPU: samostatná obrazovka `message`.
//    Odkaz je nepovinný, takže nepatrí na vlastný krok — ale nesmie byť ani
//    holý odkaz, lebo schovaný nepovinný krok ľudia preskočia a stena osirie.
//    Preto RIADOK s fotkou psa a ukážkou „takto ťa uvidia na stene".
//    ⚠️ `HeroglyphRevealScreen` a `MessageScreen` sa NEMAŽÚ — LIVE vstup po
//       nich chodí (lock „do FLIPu sa LIVE nedotýkame"). Router vymieňa len
//       komponent na `/heroglyph/reveal` podľa `NEW_HEROFLOW`.
//
// 🐕 MULTIPSI. Každý pes má na stene VLASTNÚ kartu, takže aj vlastný odkaz:
//    píše sa do `dogEssence[idPsa].dogMessage`, prvý pes ho má navyše
//    v `selections.dogMessage` (odtiaľ ho dnes číta platba a `/welcome`).
//    🚩 Či odkaz ostane na psa, alebo jeden na svorku, je OTVORENÁ Matejova
//       otázka (pamäť `project_dogypt_chvost_flowu_planb_2026-09-25`). Na psa
//       je to preto, že sa to dá zlúčiť bez straty; opačne nie.
//
// 🎬 PRÍCHOD (Matej 25. 9. 2026, druhá podoba v ten istý deň): *„dal by som
//    animáciu ako v úvode — veľký blok a hektor s nadpisom a animáciou, blok
//    zmizne a zostane tam len nadpis bez hektora, malým písmom nad blokom —
//    bude tu len jeden blok na celú stranu"*. Dve fázy ako krok 2 (`NameScreen`)
//    a ten istý kód (`flowIntro.tsx`): `hero` = veľká bublina, medailón sa
//    dotočí a veta sa vypíše po písmenách · `plate` = bublina odíde, ostane
//    malý nadpis a doska. Ťuk na bublinu príchod preskočí.
//    ⚠️ Kto má vypnutý pohyb, ide rovno na dosku.
//
// ↕ DVA DIZAJNY. Vodorovný má šírku z locku rámu (`--flow-glyph-w`). Zvislý
//    je vysoký (2480×3504), takže sa neviaže na šírku, ale na VÝŠKU — inak by
//    na PC zabral dvojnásobok dosky a obrazovka by sa rolovala.
// ════════════════════════════════════════════════════════════════════════════

type Design = 'h' | 'v';

export function FlowRevealScreen() {
  useFlowKeyboardFix();
  const navigate = useNavigate();
  const t = useT();
  const { lang } = useLang();
  const flowOk = useFlowGuard();

  const selections = useDogyptStore((s) => s.selections);
  const setSelection = useDogyptStore((s) => s.setSelection);
  const ownerName = useDogyptStore((s) => s.ownerName);
  const patronSvg = useDogyptStore((s) => s.patronSvg);
  const dogEssence = useDogyptStore((s) => s.dogEssence);
  const setDogEssence = useDogyptStore((s) => s.setDogEssence);

  const dogs = useFlowDogs();
  const [cur, setCur] = useState(0);
  const idx = Math.min(cur, Math.max(0, dogs.length - 1));
  const dog = dogs[idx];
  const dogId = dog?.id ?? MAIN_DOG_ID;
  const isMain = dogId === MAIN_DOG_ID;
  // ANJEL (Matej 13. 12. 2026: *„pre anjela iný“*): pes za dúhovým mostom dostane pri odkaze vlastnú vetu.
  const mainLife = useDogyptStore((s) => s.lifeStatus);
  const extraDogsAll = useDogyptStore((s) => s.extraDogs);
  const isAngel = (isMain ? mainLife : extraDogsAll.find((d) => d.id === dogId)?.lifeStatus) === 'deceased';

  // ZVISLÝ sa otvára v POPUPE v plnej veľkosti (Matej 26. 9.: *„pri kliknutí na
  // zvislý otvor popup, nech je vidno normálne veľký, nie v tom istom bloku —
  // nech nás to nelimituje"*). Na doske stojí vždy vodorovný.
  const design: Design = 'h';
  const [vOpen, setVOpen] = useState(false);
  useEffect(() => {
    if (!vOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setVOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [vOpen]);

  // ── PRÍCHOD ───────────────────────────────────────────────────────────────
  const [phase, setPhase] = useState<'hero' | 'plate'>(() =>
    // Celá obrazovka (7. 11. 2026): nákres začína rovno odhalením, bez tmavého príchodu.
    FLOW_FULL || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      ? 'plate'
      : 'hero',
  );
  const krst = isKrst();
  const titleA = krst ? t('krst.reveal.a') : t('heroglyph.flow.revealNew.titlePrefix');
  const titleB = krst ? t('krst.reveal.w') : t('heroglyph.flow.revealNew.titleWord');
  const titleC = krst ? t('krst.reveal.b') : t('heroglyph.flow.revealNew.titleSuffix');
  /** Koniec vety ide VŽDY na nový riadok (Matej 26. 9. 2026: *„je hotový pôjde
   *  dolu do riadku"*) — inak sa veta lámala podľa šírky okna a „hotový"
   *  zostalo samo. Samostatný kľúč, lebo miesto zlomu je v každom jazyku inde. */
  const titleD = krst ? '' : t('heroglyph.flow.revealNew.titleEnd');
  /** Čas príchodu sa RÁTA z dĺžky vety (18 jazykov) + chvíľa na prečítanie
   *  podnadpisu — ten istý princíp ako krok 2, strop 4 s. */
  const introMs = useMemo(() => {
    const letters = (titleA + titleB + titleC + titleD).length;
    return Math.min(4000, Math.round((REVEAL_S + letters * LETTER_S + 1.4) * 1000));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (phase !== 'hero') return;
    const id = window.setTimeout(() => setPhase('plate'), introMs);
    return () => window.clearTimeout(id);
  }, [phase, introMs]);
  /** Medailón v príchode — z okna, ten istý výpočet ako krok 2. */
  const heroMedallion = useMemo(() => {
    if (typeof window === 'undefined') return 240;
    const byWidth = Math.min(window.innerWidth, 640) * 0.72;
    const byHeight = window.innerHeight * 0.38;
    return Math.round(Math.max(148, Math.min(310, Math.min(byWidth, byHeight))));
  }, []);

  // ── ÚDAJE PSA NA RADE ─────────────────────────────────────────────────────
  // Prvý pes má svoje odpovede v `selections`, ostatní v `dogEssence`. Zvislý
  // rám berie jeden objekt, takže sa zlejú: psia časť psa na rade prepíše psiu
  // časť prvého, majiteľ ostáva (je jeden pre celú svorku).
  const essence = dogEssence[dogId] || {};
  const dogValues = isMain ? { ...selections, ...essence } : essence;
  const verticalData = {
    selections: { ...selections, ...essence },
    ownerName,
    patronSvg: isMain ? (essence.patronSvg || patronSvg) : (essence.patronSvg || ''),
  };

  // ── ODKAZ ─────────────────────────────────────────────────────────────────
  const storedMsg = (isMain ? (essence.dogMessage ?? selections.dogMessage) : essence.dogMessage) || '';
  const [draft, setDraft] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const hiddenInputRef = useRef<HTMLInputElement>(null);
  const isOverLimit = draft.length > MESSAGE_MAX_CHARS;

  const openModal = () => {
    // iOS otvorí klávesnicu len pri focus() SYNCHRÓNNE v ťuknutí — skrytý input
    // ju chytí a textarea v popupe si ju prevezme. Ten istý trik ako MessageScreen.
    hiddenInputRef.current?.focus();
    setDraft(storedMsg);
    setModalOpen(true);
  };
  const saveMsg = () => {
    const v = draft.trim();
    if (v.length > MESSAGE_MAX_CHARS) return;
    setDogEssence(dogId, 'dogMessage', v);
    if (isMain) setSelection('dogMessage', v);
    if (v) setMissing(false);
    setModalOpen(false);
  };

  const dogName = dog?.name || t('heroglyph.flow.yourDogFallback');

  // ── ODKAZ JE POVINNÝ (Matej 25. 9. 2026: *„odkaz na stenu by som dal
  //    povinný"*) — pre KAŽDÉHO psa, lebo každý má na stene vlastnú kartu.
  //    Tlačidlo ostáva aktívne (vzor z pokladne 11. 7.: sivé tlačidlo vyzerá
  //    rozbito); klik bez odkazu prepne na prvého psa, ktorému chýba, a
  //    rozsvieti jeho riadok.
  const msgOf = (id: string) =>
    ((id === MAIN_DOG_ID ? (dogEssence[id]?.dogMessage ?? selections.dogMessage) : dogEssence[id]?.dogMessage) || '').trim();
  const [missing, setMissing] = useState(false);
  const [appBusy, setAppBusy] = useState(false);
  const [appErr, setAppErr] = useState('');
  const saveInApp = async () => {
    if (appBusy) return;
    if (!useDogyptStore.getState().email.trim()) { navigate('/heroglyph/email'); return; }
    setAppBusy(true); setAppErr('');
    const r = await registerFreeInApp(lang);
    setAppBusy(false);
    if (r.ok) { navigate('/login'); return; }
    setAppErr(t(r.error === 'photo' ? 'appEntry.save.errPhoto' : r.error === 'email' ? 'appEntry.save.badMail' : r.error === 'send' ? 'appEntry.save.errSend' : 'appEntry.save.errSave'));
  };
  const sealErrText = (e?: string) => t(e === 'photo' ? 'appEntry.save.errPhoto' : e === 'email' ? 'appEntry.save.badMail' : 'appEntry.save.errSave');
  // KRST: zápis beží NA POZADÍ (`lib/krstSeal.ts`), kotúč sa pustí hneď; chyba ťa vráti sem a ukáže sa správa (15. 12. 2026).
  const saveKrst = () => {
    setAppErr('');
    void startKrstSeal(lang);
    navigate('/heroglyph/welcome?free=1&krst=1');
  };
  // Návrat z kotúča po zlyhanom zápise + predhriatie kotúča (kód obrazovky aj stena psov s fotkami), kým človek číta odkaz.
  useEffect(() => {
    if (!krst) return;
    const e = takeKrstSealError();
    if (e) setAppErr(sealErrText(e));
    prefetchKrstWall();
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const load = () => { void import('@/components/screens/FlowWelcomeScreen'); };
    if (w.requestIdleCallback) w.requestIdleCallback(load, { timeout: 2000 }); else window.setTimeout(load, 600);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const goOn = () => {
    const i = dogs.findIndex((d) => !msgOf(d.id));
    if (i < 0) {
      // KRST: človek je prihlásený — psy sa zapíšu (preklopia sa riadky zo Vstupu), dostanú číslo a ide sa na stenu.
      if (krst) { saveKrst(); return; }
      // V appke sa nekupuje: hosť zadarmo + kód na e-mail → krok „Ulož heroglyf“ v `AppEntry` (7. 11. 2026).
      if (IS_APP) { void saveInApp(); return; }
      // Web (11. 11. 2026): Dobrovoľné vstupné namiesto pokladne €11 — `FlowVstupneScreen`.
      navigate('/heroglyph/vstupne');
      return;
    }
    setCur(i);
    setMissing(true);
  };

  if (!flowOk) return null;

  return (
    <div className="hf-pale flex flex-col h-[100dvh] overflow-hidden">
      <Sheets list={[SHEET_PALE, SHEET_MEDAL, SHEET_INTRO, SHEET_CARVE, SHEET_GLYPH, SHEET_DOG]} /><style>{REVEAL_CSS}{REVEAL_P3D_CSS}{REVEAL_KB_CSS}</style>
      <input
        ref={hiddenInputRef}
        type="text"
        aria-hidden="true"
        readOnly
        tabIndex={-1}
        style={{ position: 'fixed', top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
      />

      <div className="hf-topbar flex-shrink-0">
        <PageTopBar brandBack onBack={() => navigate('/heroglyph/owner-info')} />
      </div>

      <div className="hf-stage">
        <div className="w-full max-w-xl flex flex-col items-center rv-col">

          <AnimatePresence mode="wait">
          {phase === 'hero' ? (
            /* ── PRÍCHOD: HEKTHOR ODOVZDÁVA KĽÚČ ─────────────────────────── */
            <motion.button
              key="hero"
              type="button"
              className="rv-hero"
              onClick={() => setPhase('plate')}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -16 }}
              transition={{ duration: 0.4 }}
            >
              <span className="hf-medin">
                <FlowMedallion src={hekthorFace('reveal')} size={heroMedallion} className="hf-medal" />
              </span>
              <span className="rv-hero-h">
                <LetterReveal text={titleA} from={REVEAL_S} />
                <LetterReveal text={titleB} from={REVEAL_S + titleA.length * LETTER_S} bold />
                <LetterReveal text={titleC} from={REVEAL_S + (titleA.length + titleB.length) * LETTER_S} />
                <span className="rv-br" aria-hidden />
                <LetterReveal text={titleD} from={REVEAL_S + (titleA.length + titleB.length + titleC.length) * LETTER_S} />
              </span>
              <span
                className="rv-hero-sub"
                style={{ animationDelay: `${(REVEAL_S + (titleA + titleB + titleC + titleD).length * LETTER_S).toFixed(2)}s` }}
              >
                {t('heroglyph.flow.revealNew.sub')}
              </span>
            </motion.button>
          ) : (
          <motion.div
            key="plate"
            className="w-full flex flex-col items-center"
            style={{ position: 'relative' }}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
          {/* Nadpis ostáva MALÝM písmom nad doskou, bez Hektora. */}
          {!FLOW_FULL && <p className="rv-kicker">{titleA}<b>{titleB}</b>{titleC} {titleD}</p>}

          {/* ── 2. BLOK: PES → DIZAJN → ODKAZ → ĎALEJ ─────────────────────── */}
          <motion.div
            className="hf-block hf-carved rv-stack"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <span className="hf-carved-rim" aria-hidden />
            <div className="hf-plate">
              <FlowDogHeader dogs={dogs} cur={idx} onGo={setCur} done={!!storedMsg} />
              <span className="fdh-rule" aria-hidden />

              {/* OZDOBNÝ RYTÝ RÁM okolo heroglyfu (Matej 26. 9.: *„heroglyf tu môže
                  byť väčší, okolo môžu byť ozdobné rytiny"*). Dve ryté linky +
                  štyri rohové ornamenty + kosoštvorce na osi — kreslené, nie znaky. */}
              <div className="rv-orn">
                <span className="rv-orn-line" aria-hidden />
                {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
                  <svg key={c} className={`rv-corner ${c}`} viewBox="0 0 40 40" aria-hidden>
                    <path d="M2 38 V14 Q2 2 14 2 H38" fill="none" stroke="currentColor" strokeWidth="1.6" />
                    <path d="M8 38 V17 Q8 8 17 8 H38" fill="none" stroke="currentColor" strokeWidth="0.9" opacity=".7" />
                    <circle cx="14" cy="14" r="2.6" fill="currentColor" />
                    <path d="M20 14 h6 M14 20 v6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                  </svg>
                ))}
                <svg className="rv-diamond t" viewBox="0 0 24 12" aria-hidden><path d="M12 1 L22 6 L12 11 L2 6 Z" fill="currentColor" /></svg>
                <svg className="rv-diamond b" viewBox="0 0 24 12" aria-hidden><path d="M12 1 L22 6 L12 11 L2 6 Z" fill="currentColor" /></svg>
              <div className="rv-glyph">
                <AnimatePresence mode="wait" initial={false}>
                  {design === 'h' ? (
                    <motion.div
                      key={`h-${dogId}`}
                      className="rv-glyph-h"
                      initial={{ opacity: 0, scale: 0.97 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: 0.22 }}
                    >
                      <HeroglyphFrame
                        showOwner
                        dogValues={dogValues}
                        className="hf-glyph"
                        // 🔴 Šírka cez `style` — rám si píše `width:100%` inline.
                        // Na ODHALENÍ VÄČŠÍ než jednotný rám kroku (356) — je to
                        // chvíľa odovzdania, nie pracovná doska (Matej 26. 9.).
                        style={{ width: 'var(--rv-glyph-w)' }}
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`v-${dogId}`}
                      className="rv-glyph-v"
                      initial={{ opacity: 0, scale: 0.97 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: 0.22 }}
                    >
                      <VerticalHeroglyphFrame data={verticalData} className="rv-vsvg" />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              </div>

              {FLOW_FULL ? (
                <>
                  {/* ODHALENIE (nákres 7. 11. 2026): nadpis so zlatým slovom, veta, pole odkazu
                      priamo na podklade. Odkaz sa píše do toho istého poľa správy
                      (`dogEssence[id].dogMessage` + `selections.dogMessage` pre prvého psa)
                      a limit ostáva 150 znakov (`MESSAGE_MAX_CHARS`). 🚩 300 slov = zmena DB, príde neskôr. */}
                  <h1 className="rv-h1">
                    {/* KRST (Matej 12. 12. 2026): *„pri 8 nedáme kľúč, ale Krst je hotový“*. */}
                    {krst
                      ? <>{t('krst.reveal.a')}<b>{t('krst.reveal.w')}</b>{t('krst.reveal.b')}</>
                      : <>{t('heroglyph.flow.revealNew.title2a')}<b>{t('heroglyph.flow.revealNew.title2w')}</b>{t('heroglyph.flow.revealNew.title2b')}</>}
                  </h1>
                  <p className="rv-sub">{isAngel ? t('krst.reveal.angelSub', { dogName }) : t('heroglyph.flow.revealNew.sub2')}</p>
                  <textarea
                    className={`rv-ta${missing && !storedMsg ? ' need' : ''}`}
                    rows={3}
                    maxLength={MESSAGE_MAX_CHARS}
                    value={storedMsg}
                    placeholder={t('heroglyph.flow.revealNew.msgPlaceholder')}
                    onChange={(e) => {
                      const v = e.target.value.slice(0, MESSAGE_MAX_CHARS);
                      setDogEssence(dogId, 'dogMessage', v);
                      if (isMain) setSelection('dogMessage', v);
                      if (v.trim()) setMissing(false);
                    }}
                  />
                  <p className="rv-count">{t('heroglyph.flow.revealNew.chars', { n: String(storedMsg.length), max: String(MESSAGE_MAX_CHARS) })}</p>
                  <p className="rv-where">{t('heroglyph.flow.revealNew.where')}</p>
                </>
              ) : (<>
              {/* Prepínač DIZAJNU — voľba, teda lapisový tint (lock: ZLATO =
                  poloha, LAPIS = moja voľba). */}
              <div className="rv-seg" role="tablist">
                {(['h', 'v'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="tab"
                    aria-selected={d === 'h'}
                    className={`rv-seg-b${d === 'h' ? ' on' : ''}`}
                    onClick={() => { if (d === 'v') setVOpen(true); }}
                  >
                    {t(d === 'h' ? 'heroglyph.flow.revealNew.horizontal' : 'heroglyph.flow.revealNew.vertical')}
                  </button>
                ))}
              </div>

              <p className="hf-legend">{t('heroglyph.flow.revealNew.msgLegend')}</p>

              {/* ODKAZ NA STENU — riadok, ktorý vyzerá ako kúsok karty na stene:
                  fotka psa + odkaz (alebo výzva). Ťuk = popup. */}
              <button type="button" className={`rv-msg${storedMsg ? ' has' : ''}${missing && !storedMsg ? ' need' : ''}`} onClick={openModal}>
                {dog?.photo
                  ? <img className="rv-msg-photo" src={dog.photo} alt="" />
                  : <span className="rv-msg-photo rv-msg-photo--empty">{dogName.slice(0, 1)}</span>}
                <span className="rv-msg-tx">
                  {storedMsg
                    ? <i>„{storedMsg}“</i>
                    : t('heroglyph.flow.revealNew.msgEmpty', { dogName })}
                </span>
                <span className="rv-msg-act">
                  {storedMsg ? t('heroglyph.flow.owner.orderChange') : t('heroglyph.flow.revealNew.msgAdd')}
                </span>
              </button>

              </>)}

              {missing && !storedMsg && (
                <p role="alert" className="hf-alert">{t('heroglyph.flow.revealNew.msgRequired', { dogName })}</p>
              )}
              {appErr && <p role="alert" className="hf-alert">{appErr}</p>}
              <button type="button" className="hf-cta hf-dock" onClick={goOn} disabled={appBusy} aria-busy={appBusy}>
                {/* Zápis krstu trvá pár sekúnd — bez zmeny textu to vyzeralo pokazené (Matej 14. 12.: *„len čakanie… a nič“*). */}
                {appBusy ? ((v) => (v === 'pack.diary.saving' ? '…' : v))(t('pack.diary.saving')) : t('heroglyph.flow.breed.continue')}
              </button>
            </div>
          </motion.div>
          </motion.div>
          )}
          </AnimatePresence>
        </div>
      </div>

      {vOpen && createPortal(
        <div className="rv-vmodal" role="dialog" aria-modal="true" onClick={() => setVOpen(false)}>
          <div className="rv-vcard" onClick={(e) => e.stopPropagation()}>
            {/* Rám si píše INLINE width:100% — šírku preto nesie obal, výšku z nej SVG. */}
            <div className="rv-vwrap"><VerticalHeroglyphFrame data={verticalData} className="rv-vsvg" /></div>
            <button type="button" className="rv-vclose" onClick={() => setVOpen(false)}>
              {t('heroglyph.flow.revealNew.horizontal')}
            </button>
          </div>
        </div>,
        document.body,
      )}

      {modalOpen && (
        <MessageModal
          value={draft}
          placeholder={t('heroglyph.flow.message.placeholder', { dogName })}
          doneLabel={t('heroglyph.flow.message.done')}
          isOverLimit={isOverLimit}
          charCount={draft.length}
          maxChars={MESSAGE_MAX_CHARS}
          onChange={setDraft}
          onDone={saveMsg}
          onClose={saveMsg}
          doneTone="lapis"
          preview={<WallPreview label={t('heroglyph.flow.revealNew.previewTag')} />}
        />
      )}
    </div>
  );
}

/**
 * NÁHĽAD V POPUPE ODKAZU — kde odkaz uvidia (Matej 25. 9. 2026: *„pri popupe
 * by sme mohli dať screenshot alebo video: klik na web, otvorenie steny, klik
 * na psa a zobrazenie textu… loopa, pod tým to, čo už máme, tam človek píše"*
 * + *„text nemusí byť vidno, len sa tam ukáže so šípkou, že to je ono"*).
 *
 * Video je BLEDÁ stena z \`/onepage\` s ostrými psami, nahraté 25. 9.:
 * guľa → ťuk na STENA → výrez sa presunie na HEKTHOROVU kartu v strede → ťuk →
 * okolie prekryje bledý závoj a karta sa otočí na odkaz (~2,2 s), koniec stojí.
 * Matej: *„zrýchli to a centruj pohľad na to okno a stmav okolie alebo daj ho
 * do bledej, nech je to jasné… nie je vidno tú šípku"*.
 * Šípka je preto SAMOSTATNÁ a veľká, mieri zdola na stred priezoru, kde karta
 * vždy stojí (priezor má pomer strán videa, takže sa karta nikdy neoreže).
 */
const WALL_FLIP_S = 2.3;
function WallPreview({ label }: { label: string }) {
  const [on, setOn] = useState(false);
  return (
    <div className="rv-prev">
      <video
        poster="/images/wall-odkaz-poster.jpg"
        autoPlay
        muted
        loop
        playsInline
        aria-hidden="true"
        onTimeUpdate={(e) => setOn(e.currentTarget.currentTime >= WALL_FLIP_S)}
      >
        {/* WebM pre Chrome/Android, MP4 (H.264) pre Safari/iOS. */}
        <source src="/videos/wall-odkaz.webm" type="video/webm" />
        <source src="/videos/wall-odkaz.mp4" type="video/mp4" />
      </video>
      {/* Šípka je kresba (SVG ťah), nie znak z písma — brand stráž ikoniek. */}
      <svg className={`rv-prev-arrow${on ? ' on' : ''}`} viewBox="0 0 24 34" aria-hidden="true">
        <path d="M12 32 C 10 22, 14 14, 12 4" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M4 12 L 12 3 L 20 12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className={`rv-prev-tag${on ? ' on' : ''}`}>{label}</span>
    </div>
  );
}

/**
 * Šat obrazovky. Materiál (doska, vlys, CTA) je z `FLOW_CARVE_CSS` a
 * `FLOW_PALE_CSS` — tu je len to, čo má iba odhalenie.
 *
 * 📏 ROZPOČET VÝŠKY (Matejovo okno 1477×724, mantinel `PAGE_AIR`): 595 px.
 *    nadpis 20 + 12 + doska (pes 40 · jamka rámu 200 · prepínač 30 · vlys 16 ·
 *    odkaz 56 · CTA 40 + 6 medzier po 8 + 2×18) = ~526. (Bublina s Hektorom je od 25. 9. len v príchode, takže rám dostal jej miesto.)
 *    ⚠️ Jamka je viazaná na VÝŠKU okna (`min(200px, 28dvh)`), nie na šírku —
 *       zvislý dizajn je vysoký a na šírke by na PC zabral dvojnásobok dosky.
 */
const REVEAL_CSS = `
/* ── PRÍCHOD — veľká bublina (ten istý gradient ako \`.hf-speak\`) ─────────── */
.rv-hero {
  width: 100%; container-type: inline-size; cursor: pointer; border: none;
  display: flex; flex-direction: column; align-items: center; gap: 16px;
  padding: 32px 16px; border-radius: 16px; text-align: center;
  background: var(--brand-gradient); color: #FAF4EC;
}
.rv-hero-h {
  font-family: 'Cinzel', serif; font-weight: 700; line-height: 1.25;
  font-size: clamp(20px, min(7cqw, 4.4dvh), 32px);
}
.rv-br { display: block; height: 0; }
.rv-hero-sub {
  font-family: 'Space Grotesk', sans-serif; font-size: 16px; line-height: 1.4;
  color: rgba(250, 244, 236, 0.78);
  animation: hf-letter .5s ease-out both;
}
@media (prefers-reduced-motion: reduce) { .rv-hero-sub { animation: none; } }

/* ── NADPIS NAD DOSKOU — po príchode ostane len veta, malým písmom ────────── */
.rv-kicker {
  margin: 0 0 12px; text-align: center;
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 14px;
  letter-spacing: 0.14em; text-transform: uppercase; color: ${LAB.inkSoft};
}
.rv-kicker b { color: ${LAB.goldInk}; }
.rv-stack .hf-plate { gap: 8px; }
/* ── ODHALENIE NA CELÚ OBRAZOVKU (7. 11. 2026): čierny heroglyf, tenké zlaté rohy ── */
html[data-flow-full] .rv-glyph-h { filter: brightness(0); }
html[data-flow-full] .rv-seg { display: none; }
html[data-flow-full] .rv-orn { padding: 36px 32px; color: #C99A3F; }
html[data-flow-full] :is(.rv-orn-line, .rv-diamond) { display: none; }
html[data-flow-full] .rv-corner { width: 44px; height: 44px; }
.rv-h1 { margin: 0; text-align: center; font-size: 24px; line-height: 1.2; letter-spacing: .04em; text-transform: uppercase; color: #000; }
.rv-h1 b { font-weight: 900; background: linear-gradient(100deg, #6E4A12 0%, #A3782B 30%, #D8A93F 50%, #A3782B 70%, #6E4A12 100%); -webkit-background-clip: text; background-clip: text; color: transparent; }
.rv-sub { margin: 0; text-align: center; font-size: 14px; line-height: 1.4; color: #1a1208; }
.rv-ta {
  width: 100%; height: 96px; padding: 12px; resize: none; display: block;
  border-radius: 12px; border: 1px solid #C99A3F; font-size: 16px; line-height: 1.35; color: #000;
  background: linear-gradient(180deg, #FFFDF7 0%, #F2E2BD 100%);
}
.rv-ta:focus { outline: none; border-color: ${LAPIS.edge}; box-shadow: 0 0 0 2px rgba(22, 48, 122, 0.25); }
.rv-ta.need { border-color: #B25640; }
.rv-ta::placeholder { color: rgba(0, 0, 0, 0.45); }
.rv-count { margin: -4px 0 0; text-align: right; font-size: 10px; color: #1a1208; }
.rv-where { margin: 0; text-align: center; font-size: 10px; color: #1a1208; }

/* 🔴 JAMKA RÁMU MÁ PEVNÚ VÝŠKU PRE OBA DIZAJNY. Doska je centrovaná, takže
   keď sa pri prepnutí zmenila výška rámu (104 → 217), poskočila CELÁ obrazovka
   (merané 25. 9. na 1477×724: aj bublina hore o 73 px) a doska pretiekla o 5.
   Výšku určuje zvislý dizajn; vodorovný stojí v jej strede. */
.rv-glyph { width: 100%; display: grid; place-items: center; }
/* Väčší rám len na ODHALENÍ; na nízkom okne ustúpi, rezerva od okraja nie. */
.rv-orn { --rv-glyph-w: min(460px, 100%); position: relative; width: 100%; padding: 24px 28px; color: #9A7430; }
@media (max-height: 820px) { .rv-orn { --rv-glyph-w: min(400px, 100%); padding: 20px 24px; } }
@media (max-height: 700px) { .rv-orn { --rv-glyph-w: min(330px, 100%); padding: 16px 20px; } }
@media (max-width: 559px) { .rv-orn { padding: 18px 14px; } }
.rv-orn-line { position: absolute; inset: 6px; border: 1px solid rgba(120, 86, 26, 0.38); border-radius: ${PACK_R.tile}px;
  box-shadow: inset 0 0 0 3px rgba(255, 252, 240, 0.35), inset 0 0 0 4px rgba(120, 86, 26, 0.22); pointer-events: none; }
.rv-corner { position: absolute; width: 28px; height: 28px; }
.rv-corner.tl { top: 0; left: 0; }
.rv-corner.tr { top: 0; right: 0; transform: scaleX(-1); }
.rv-corner.bl { bottom: 0; left: 0; transform: scaleY(-1); }
.rv-corner.br { bottom: 0; right: 0; transform: scale(-1, -1); }
.rv-diamond { position: absolute; left: 50%; width: 20px; height: 10px; translate: -50% 0; }
.rv-diamond.t { top: 1px; } .rv-diamond.b { bottom: 1px; }
/* ZVISLÝ v popupe — veľký, cez celé okno (portál do body, nad všetkým). */
.rv-vmodal { position: fixed; inset: 0; z-index: 80; background: rgba(8, 6, 4, 0.66); display: grid; place-items: center; padding: 16px; }
.rv-vcard { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 16px;
  border-radius: 16px; background: linear-gradient(180deg, #FBF3DF, #EEDDB4); border: 2px solid #C99A3F;
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.45); }
.rv-vwrap { width: min(calc(min(76dvh, 720px) * 2480 / 3504), calc(100vw - 64px)); }
.rv-vcard .rv-vsvg { width: 100%; height: auto; color: ${LAB.inkSoft}; }
.rv-vclose { height: 32px; padding: 0 16px; border-radius: ${PACK_R.pill}px; cursor: pointer;
  border: 1.5px solid ${LAPIS.edge}; background: transparent; color: ${LAPIS.edge};
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; }
.rv-glyph-h { width: 100%; display: grid; place-items: center; }
/* ⚠️ ŠÍRKA SA POČÍTA Z VÝŠKY, nie cez \`aspect-ratio\`: \`VerticalHeroglyphFrame\`
   si píše INLINE \`width:100%; height:auto\`, takže výšku SVG určuje šírka
   obalu. S \`aspect-ratio\` obal dostal šírku celej dosky a rám pretiekol cez
   prepínač aj CTA (merané 25. 9.). */
.rv-glyph-v { height: var(--rv-h); width: calc(var(--rv-h) * 2480 / 3504); }
.rv-vsvg { width: 100%; height: 100%; color: ${LAB.inkSoft}; }

.rv-seg { display: flex; justify-content: center; gap: 8px; }
.rv-seg-b {
  height: 30px; padding: 0 16px; cursor: pointer;
  border-radius: ${PACK_R.pill}px; border: 1.5px solid ${LAB.hairline};
  background: transparent; color: ${LAB.inkSoft};
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 10px;
  letter-spacing: 0.14em; text-transform: uppercase;
  transition: background 150ms ease, border-color 150ms ease, color 150ms ease;
}
.rv-seg-b:hover { border-color: ${LAPIS.edge}; }
.rv-seg-b.on { border-color: ${LAPIS.edge}; background: ${LAPIS.fill}; color: ${LAPIS.edge}; }

/* ── ODKAZ NA STENU ─────────────────────────────────────────────────────────
   Jamka ako riadok poradia na MAJITEĽOVI: je to STAV s tlačidlom, nie voľba.
   Prázdny má čiarkovaný lem — miesto, ktoré čaká na vyplnenie. */
.rv-msg {
  width: 100%; min-height: 56px; display: flex; align-items: center; gap: 12px;
  padding: 8px 8px 8px 8px; cursor: pointer; text-align: left;
  border-radius: ${PACK_R.tile}px; border: 1.5px dashed ${LAB.hairline};
  background: linear-gradient(135deg, rgba(255, 253, 247, 0.55), rgba(242, 226, 189, 0.45));
}
.rv-msg.has { border-style: solid; }
/* Povinný odkaz chýba — ten istý červený tón ako \`.hf-alert\`. */
.rv-msg.need { border-color: #B25640; border-style: solid; }
.rv-msg-photo {
  flex: 0 0 auto; width: 40px; height: 40px; border-radius: ${PACK_R.tile}px;
  object-fit: cover; border: 1.5px solid ${LAB.hairline};
}
.rv-msg-photo--empty {
  display: grid; place-items: center; font-family: 'Cinzel', serif; font-weight: 700;
  font-size: 16px; color: ${LAB.inkMuted};
}
.rv-msg-tx {
  flex: 1 1 auto; min-width: 0; font-family: 'Space Grotesk', sans-serif;
  font-size: 14px; line-height: 1.3; color: ${LAB.inkSoft};
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.rv-msg-tx i { font-style: italic; color: ${LAB.ink}; }
.rv-msg-act {
  flex: 0 0 auto; height: 26px; padding: 0 10px; display: inline-flex; align-items: center;
  border-radius: ${PACK_R.pill}px; border: 1.5px solid ${LAPIS.edge}; color: ${LAPIS.edge};
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 10px;
  letter-spacing: 0.14em; text-transform: uppercase;
  transition: background 150ms ease, color 150ms ease;
}
.rv-msg:hover .rv-msg-act { background: ${LAPIS.edge}; color: #FDF7E7; }

/* ── NÁHĽAD STENY V POPUPE ──────────────────────────────────────────────────
   Pomer strán = video (480×336), takže karta v strede sa nikdy neoreže — na
   telefóne 343×240, na PC ~490×340 (Matej chcel priezor väčší). */
.rv-prev {
  position: relative; width: 100%; aspect-ratio: 480 / 336; overflow: hidden;
  border-radius: ${PACK_R.tile}px; border: 1.5px solid ${LAB.hairline}; background: #F3E4C4;
}
.rv-prev video { width: 100%; height: 100%; object-fit: cover; display: block; }
/* Šípka stojí nad nápisom a mieri hore na spodnú hranu karty. Pod kartou je
   27,8 % výšky priezoru (karta 174 z 392 px výrezu) — na telefóne 67 px,
   z toho 34 berie nápis. Preto 24 px a kmitanie len o 3. */
.rv-prev-arrow {
  position: absolute; left: 50%; bottom: 38px; width: 18px; height: 24px; margin-left: -9px;
  color: ${LAPIS.edge}; filter: drop-shadow(0 0 2px #FFFDF7) drop-shadow(0 0 4px #FFFDF7);
  opacity: 0; transform: translateY(8px); transition: opacity 250ms ease, transform 250ms ease;
}
.rv-prev-tag {
  position: absolute; left: 50%; bottom: 8px; translate: -50% 0; white-space: nowrap;
  padding: 6px 12px; border-radius: ${PACK_R.pill}px;
  background: ${LAPIS.grad}; color: ${LAPIS.ink};
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 10px;
  letter-spacing: 0.14em; text-transform: uppercase;
  opacity: 0; transform: translateY(6px); transition: opacity 250ms ease, transform 250ms ease;
}
.rv-prev-arrow.on, .rv-prev-tag.on { opacity: 1; transform: none; }
.rv-prev-arrow.on { animation: rv-bob 1.1s ease-in-out infinite; }
@keyframes rv-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
@media (prefers-reduced-motion: reduce) { .rv-prev-arrow.on { animation: none; } }

@media (max-height: 700px) {
  .rv-stack .hf-plate { padding: 14px 16px; gap: 5px; }
  .rv-stack .hf-cta { height: 36px; }
  .rv-kicker { margin-bottom: 8px; font-size: 12px; }
  .rv-msg { min-height: 48px; }
  .rv-msg-photo { width: 32px; height: 32px; }
}
@media (max-width: 559px) and (min-height: 701px) {
  .rv-stack .hf-plate { padding: 26px 22px; gap: 12px; }
}
`;

/**
 * ODHALENIE v šate Papyrus 3D (11. 11. 2026). Zdroj: `flowP3dSkin.ts` nesmieme meniť, preto
 * reveal-špecifické pravidlá žijú tu a majú o triedu vyššiu špecificitu (`.rv-stack`).
 * Matej 11. 11.: *„ten heroglyph nechaj tak ako bol pôvodne, na mobile sú teraz moc malinké
 * tie symboly"* + *„na PC je to divne malý heroglyf a všetko na sebe divne prilepené"*.
 *  - Rám heroglyfu berie CELÚ šírku stĺpca (PC stĺpec 640 = šírka progresu a CTA) — ryté rohy
 *    sedia v odsadení okolo rámu, nie nad ním; odsadenie rámu je ako pred vrstvou (24/28, mobil 18/14).
 *  - Medzery medzi psom, rámom, nadpisom, vetou, poľom a CTA sú 12 → 16 (PACK_SPACE), na nízkom okne
 *    ustúpi OBSAH (pole, medzery), nie rezerva od okraja (PAGE_AIR).
 *  - Pole odkazu bez žiary a tieňa (ani pri focuse), CTA veľkými.
 */
const REVEAL_P3D_CSS = `
html[data-flow-full] .hf-pale .rv-col { max-width: 640px; }
html[data-flow-full] .hf-pale .rv-stack .hf-plate { gap: 16px; }
html[data-flow-full] .hf-pale .rv-stack .rv-orn { --rv-glyph-w: 100%; padding: 24px 28px; }
html[data-flow-full] .hf-pale .rv-stack .rv-corner { width: 28px; height: 28px; }
html[data-flow-full] .hf-pale .rv-stack .rv-count { margin: -12px 0 0; }
html[data-flow-full] .hf-pale .rv-stack .rv-ta,
html[data-flow-full] .hf-pale .rv-stack .rv-ta:focus { box-shadow: none; outline: none; }
html[data-flow-full] .hf-pale .rv-stack .hf-cta { text-transform: uppercase; letter-spacing: .04em; }
@media (max-width: 559px) {
  html[data-flow-full] .hf-pale .rv-stack .rv-orn { padding: 18px 14px; }
}
@media (max-height: 800px) and (min-width: 560px) {
  html[data-flow-full] .hf-pale .rv-stack .rv-ta { height: 80px; }
  html[data-flow-full] .hf-pale .rv-stack .rv-orn { padding: 20px 28px; }
}
`;

/* ── KLÁVESNICA PRI ODKAZE (14. 12. 2026, Matej: *„klávesnica aj pri odkaze je zlá… nie je pod ňou vidno, čo píšeme;
   logika by mala byť, že vytlačí obsah hore“*). Obrazovka sa pri klávesnici už skracuje (--flow-kb, flowP3dSkin),
   ale heroglyf s rámom zaberal celú zvyšnú výšku a pole ostalo pod klávesnicou. Kým je klávesnica hore (html.kb-open),
   rám heroglyfu, Hektor a vedľajšie vety idú preč — nad klávesnicou ostane nadpis, pole, počítadlo a Pokračovať. */
const REVEAL_KB_CSS = `
html.kb-open .rv-col :is(.rv-hero, .rv-orn, .rv-glyph, .rv-sub, .rv-where, .rv-hall) { display: none !important; }
html.kb-open .rv-col .rv-h1 { margin-top: 8px; }
`;

/* ── ODKAZY OSTATNÝCH (14. 12. 2026, Matej: *„pri krst je hotový dolu daj www…/hall a 5 rotujúcich odkazov aj s fotkou…
   ako keby recenzie… 1–2 vety“* · *„bez 43, Zoey je po anglicky… dajme len slovenské“* · *„a číslo psa dolu do krúžku“*).
   Skutočné odkazy majiteľov zo Siene psov (LIVE), skrátené na 1–2 celé vety. Nákres nakres-plemeno-a-odkazy.html. */
const HALL_QUOTES = [
  { n: 22, name: 'SIMBA', img: 'v1783513050/tmp/9eae7402-be66-4c6a-bec0-0046767476ba/main_crop.png', t: 'Simba, ďakujem, že si mi urobila ten najkrajší život a ukázala mi to najsilnejšie puto lásky.' },
  { n: 42, name: 'BELGA', img: 'v1792255158/tmp/4cfac351-e150-498b-841a-cca56e2fc6d9/extras/00.jpg', t: 'Belga, ďakujem, že si mi pripomenula, že aj v tých najťažších chvíľach sa oplatí veriť v krajšie dni.' },
  { n: 5, name: 'KYLIE', img: 'v1782485677/tmp/a0ad1f66-5170-49d0-995a-178e4d9779d9/main_crop.png', t: 'Každý deň sa najviac teším domov z práce, lebo ma tam privítaš TY!' },
  { n: 41, name: 'PEPI', img: 'v1784026818/tmp/ba2912b1-9fb0-4f13-8427-8ddebdd51da7/main_crop.png', t: 'Vždy hovorím, že si môj strážny anjel. Ty si dôvod, prečo každý deň vstávam z postele.' },
  { n: 34, name: 'BRUTUS', img: 'v1783705951/tmp/300f0fc2-16f9-4662-b279-da834c668b03/main_crop.png', t: 'Brutus, som šťastná, že som tvoja psia mama. Nevzdal si sa, znovu si sa postavil na nohy.' },
];
const hallImg = (p: string) => `https://res.cloudinary.com/dz8lolmod/image/upload/c_fill,w_120,h_120,f_auto,q_auto/${p}`;

/** Čaká na nový REVEAL (zoznam psov s novým psom) — na obrazovku odkazu sa nezmestí (SE: +200 px pod CTA). */
export function HallQuotes() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setI((x) => (x + 1) % HALL_QUOTES.length), 4500);
    return () => window.clearInterval(id);
  }, []);
  const q = HALL_QUOTES[i];
  return (
    <div className="rv-hall">
      <style>{HALL_CSS}</style>
      <AnimatePresence mode="wait">
        <motion.div key={q.n} className="rv-hall-card" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
          <span className="rv-hall-ph">
            <img src={hallImg(q.img)} alt="" loading="lazy" />
            <span className="rv-hall-n">#{q.n}</span>
          </span>
          <span className="rv-hall-tx"><b>{q.name}</b><q>{q.t}</q></span>
        </motion.div>
      </AnimatePresence>
      <a className="rv-hall-url" href="https://www.dogypt.com/hall" target="_blank" rel="noreferrer">www.dogypt.com/hall</a>
    </div>
  );
}

const HALL_CSS = `
.rv-hall { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 8px; margin-top: 8px; }
.rv-hall-card { width: 100%; display: flex; gap: 12px; align-items: center; text-align: left; padding: 12px; border-radius: 16px; background: rgba(255,253,247,.6); border: 1.5px solid rgba(201,154,63,.55); min-height: 96px; }
.rv-hall-ph { position: relative; flex: none; width: 64px; height: 64px; }
.rv-hall-ph img { width: 64px; height: 64px; border-radius: 999px; object-fit: cover; border: 2.5px solid #C99A3F; display: block; }
.rv-hall-n { position: absolute; left: 50%; bottom: -6px; transform: translateX(-50%); background: #26619C; color: #fff; border: 1.5px solid #FBF5E6; border-radius: 999px; padding: 1px 7px; font: 600 12px/1.3 'Fira Sans', 'Space Grotesk', sans-serif; font-variant-numeric: tabular-nums; white-space: nowrap; }
.rv-hall-tx { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.rv-hall-tx b { font-family: 'LT Museum', 'Cinzel', serif; font-weight: 700; font-size: 14px; letter-spacing: .06em; color: #2B2013; }
.rv-hall-tx q { font-family: 'Fira Sans', 'Space Grotesk', sans-serif; font-size: 14px; line-height: 1.4; color: #3a2c18; quotes: '\u201E' '\u201C'; }
.rv-hall-url { font-family: 'Fira Sans', 'Space Grotesk', sans-serif; font-size: 12px; color: #26619C; text-decoration: underline; }
`;
