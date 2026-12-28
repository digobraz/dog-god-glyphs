import { sheet, SHEET_RANK } from '@/lib/styleOnce';
import { LAB } from '@/lib/labTheme';
import { goldFrameCSS, LAPIS, LAPIS_BTN_SHADOW, pickTintCSS, PICK_INK } from '@/components/pack/navGoldSkin';
import { PAGE_AIR, BRAND_GOLD_BTN, PACK_R } from '@/components/pack/packTheme';

// ════════════════════════════════════════════════════════════════════════════
// BLEDÝ ŠAT VSTUPNÉHO FLOW — jediný zdroj (28. 8. 2026)
// ────────────────────────────────────────────────────────────────────────────
// Matej 28. 8.: *„nový šat = pozadie nebude čierne ale béžové ako je aj na
// /onepage"* + *„ved na to sme robili LAB… takto nejak"* (snímok LABu
// s vypísaným objektom `HF`).
//
// Hodnoty NIE SÚ vymyslené — sú to kľúče objektu `HF` z
// `plany/lab-heroflow-2026-08-28.html`, ktorý Matej doladil a odklepol:
//
//   skin:'new' · page:'pale'
//   bubble:{ mode:'dark', hek:144, radius:16, pad:20, title:17 }
//   card:{ fill:'gold', pad:14, gap:10 }        ← `radius`/`edge` sú tu MŔTVE kľúče
//                                                 (pad/gap prevzdušnené 31. 8., viď `HF`)
//   cta:{ tone:'lapis', h:40, radius:12, size:14 }
//   pick:{ style:'tint' } · field:{ h:48, radius:12 }
//
// ⚠️ **Tmavá bublina je Matejova RUČNÁ zmena oproti presetu.** Prepínač „NOVÝ šat"
//    v LABe nastavuje `bubble.mode:'pale'`; on ho vrátil na `dark`. Na bledej
//    stránke je bublina JEDINÝ tmavý prvok — buď to nesie, alebo trhá, a on
//    sa rozhodol, že to nesie. Preset teda nie je zdroj pravdy, objekt `HF` áno.
//
// ⚠️ **Zlatý blok sa z LABu NEOPISUJE.** LAB má vlastné `--nav-frame`/`--nav-plate`
//    kópie (odliatok spodného navu `/map`); appka volá `goldFrameCSS()` BEZ
//    parametrov — lock v `CLAUDE.md`, tvar drží `BLOCK` (radius 14, rám 6 px).
//    Labový `border-radius:14px` + `padding:6px` na to sedí presne.
//    ⚠️ V appke je to JEDEN element (rám aj doska sú vrstvy pozadia); LAB ich má
//    dva, lebo cez holé CSS premenné sa to jedným nakresliť nedá.
//
// ⚠️ Prečo modul a nie CSS v obrazovke: bledý šat dostane postupne celý vstup
//    (mail je prvý). Tri obrazovky s tromi kópiami tých istých čísel = ten istý
//    rozchod, ktorý si vyžiadal `PACK_BOX` aj `goldFrameCSS`.
// ════════════════════════════════════════════════════════════════════════════

/** Rozmery z objektu `HF`. Ladí sa TU, nie v obrazovkách. */
export const HF = {
  // ⚠️ `hek`/`hekMd` (96/112, potom 200/240) tu 24. 9. 2026 ZANIKLI aj s pravidlom
  //    `.hf-hek`. Ksicht v bubline už nie je holý `<img>`, ale `FlowMedallion`
  //    s obručou (Matej: *„prečo nemá okolo fotky obruč ako na prvých dvoch?"*)
  //    a priemer si počíta `EmailScreen` z okna — obruč je súčasť čísla, takže
  //    spoločný token by klamal o veľkosti samotnej fotky.
  bubble: { radius: 16, pad: 20 },
  // ⚠️ Matej 31. 8.: *„pri /name sú horizontálne veľké CTA a text area = malý priestor
  //    medzi okrajom bloku a obsahom, trošku to prevzdušnime"*. Doska mala 14 px na
  //    všetky strany a 10 px medzi prvkami — pole aj tlačidlo sa lepili na zlatý rám.
  //    Po stranách je vzduchu viac než hore a dole zámerne: rám je hrubý 6 px a
  //    vodorovne stojí tesne pri hrane okna, takže sa oko oprie práve tam.
  card: { pad: 18, padX: 22, gap: 14 },
  gapBlocks: 12,
  // Rohy = LOCK CTA 8 px (Matej 27. 9. 2026 nad hárkom 12 vs 8: *„tlačítko rohy dajme lock"*).
  cta: { h: 40, radius: 8, size: 14 },
  field: { h: 48, radius: 12 },
} as const;

/** Zvýraznené slovo v bubline Hektora — tá istá žltá ako „HEKTHOR" na kroku 2
 *  (`LetterReveal bold` = Tailwind amber-300). Jeden zdroj pre všetky bubliny. */
export const HF_HIGHLIGHT = '#FCD34D';

/** Podnadpis bubliny — LAB ho počíta z nadpisu, nie je to voľné číslo. */
const BUBBLE_SUB = 16;

// ── NADPIS OTÁZKY: JEDEN TVAR PRE CELÝ VSTUP (27. 9. 2026) ───────────────────
// Audit 26. 9. našiel 7 veľkostí na 11 obrazovkách (16 · 18 · 20 · 21 · 24…);
// Matej 27. 9.: *„pokúsime sa o 1. možnosť… premerať aj v iných jazykoch"*.
// Premerané SK/EN/CS na 375×667, 390×844 a 1477×724: nič nepreteká; jediný
// štvorriadok (EN POVAHA) vyriešil kratší text, nie menšie písmo.
// 🔴 Obrazovky si nadpis bubliny NEPREPISUJÚ — veľkosť je len tu.
export const FLOW_TITLE = 'clamp(20px, 4.6cqw, 24px)';

// ── BUBLINA NA ŠÍRKU MÁ VLASTNÉ PÍSMO (24. 9. 2026) ─────────────────────────
// Matej nad štyrmi veľkosťami vedľa seba: *„ok daj C"* — nadpis 24, podnadpis 14,
// medailón 104 (veľkosť medailónu si berie `DogsScreen`).
//
// 🔴 PREČO VLASTNÉ ČÍSLA A NIE `HF.bubble.title`. To je JEDNA hodnota pre celý
//    vstup a nesie ju aj ZVISLÁ bublina kroku 2 (`.hf-bubble h2`). Tam je nadpis
//    vo veľkej ploche pod veľkou tvárou a 17 px sedí; tu stojí vedľa medailónu
//    v nízkom páse a zaniká. Zdvihnutie spoločnej hodnoty by nepozorovane zväčšilo
//    pozdrav na predchádzajúcej obrazovke.
const SPEAK = { sub: 14 } as const;

// ═══════════════════════════════════════════════════════════════════════
// PAPYRUSOVÁ STENA — JEDEN ZDROJ PRE CELÝ VSTUP (23. 9. 2026)
//
// Matej: *„pozadie ake je tu daj na celý flow"*.
//
// 🔴 VSTUP MÁ DVA ŠATY A STENA SA MEDZI NIMI ROZIŠLA. Staré obrazovky nosia
//    `.dark-bg` prezlečený `flowRedress.tsx`, tri nové (`dogs`, `email`, `why`)
//    majú vlastný `.hf-pale` — a ten mal len `LAB.pageBackdrop`, teda gradient
//    BEZ kresby. Premerané 23. 9.: z 16 krokov flow boli presne tieto tri bez
//    tapety. Preto je odteraz stena vymenovaná RAZ a oba šaty si ju berú.
// ⚠️ Dve vrstvy ako v `.pk-paper`: obrázok nesie glyfy, závoj nad ním ich
//    zjednotí do teplej plochy — bez neho kresba prekrikuje obsah.
// ═══════════════════════════════════════════════════════════════════════

/** Spodná vrstva steny — kresba glyfov. */
export const FLOW_WALL_IMAGE = `
  background-image: var(--bg-light);
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  filter: blur(4px);
  opacity: 1;
`;

/** Vrchná vrstva — teplý závoj, ktorý kresbu stlmí pod obsah. */
export const FLOW_WALL_VEIL = `
  background:
    radial-gradient(ellipse at 52% 46%, rgba(243,228,196,0.72) 0%, rgba(243,228,196,0.52) 48%, rgba(252,247,236,0.30) 100%),
    ${LAB.pageVeil};
`;

// ════════════════════════════════════════════════════════════════════════════
// VZDUCH NAD A POD OBSAHOM — LOCK (24. 9. 2026)
// ────────────────────────────────────────────────────────────────────────────
// Matej: *„teraz celý obsah klesol až pod úroveň okraja! stanov a lockni
// minimálny priestor nad a pod obsahom na všetkých zariadeniach!"*
//
// 🔴 `justify-center` + `overflow-y-auto` JE PASCA, nie štýl. Kým sa obsah
//    zmestí, centrovanie funguje; keď prerastie, prehliadač ROZDELÍ pretečenie
//    na obe strany — a časť NAD hornou hranou sa **nedá odrolovať** (scroll
//    nevie ísť do záporu). Vyzerá to, že obsah „klesol pod okraj".
//    Riešenie je `margin: auto` na dieťati: centruje rovnako, ale pri
//    nedostatku miesta sa zmenší na nulu a odsadenie obalu ostane celé.
//
// 🔒 JEDNO ČÍSLO PRE CELÝ VSTUP. `FLOW_AIR` nie je „padding tejto obrazovky" —
//    je to minimálna rezerva, pod ktorú nesmie klesnúť ŽIADNY krok na žiadnej
//    šírke. Kto potrebuje viac vzduchu, pridáva si ho DNU, nie znížením tohto.
//
// 🔴 OD 24. 9. 2026 UŽ NIE JE ČÍSLO TU — je v `PAGE_AIR` (`packTheme.ts`).
//    Matej: *„lockni a nastav to konečne pre KAŽDÚ stránku"* ⇒ vstup nesmie mať
//    vlastnú rezervu, inak sa pri prvej zmene rozíde so zvyškom appky. Tu ostáva
//    len meno, pod ktorým ju vstup pozná.
const FLOW_AIR = PAGE_AIR;

/** Javisko kroku: roluje, centruje bez odrezania, drží `FLOW_AIR`.
 *  Vkladá ho každá obrazovka vstupu — aj tá v tmavom šate (`NameScreen`),
 *  ktorá `FLOW_PALE_CSS` nemá. */
export const FLOW_STAGE_CSS = `
.hf-stage {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: ${FLOW_AIR.min}px ${FLOW_AIR.side}px;
}
@media (min-width: 768px) {
  .hf-stage { padding-top: ${FLOW_AIR.md}px; padding-bottom: ${FLOW_AIR.md}px; }
}
/* 🔴 TOTO nahrádza \`justify-content: center\` — viď pascu vyššie. */
.hf-stage > * { margin-top: auto; margin-bottom: auto; }

/* ── ŠÍPKA SPÄŤ = ĽAVÝ KRAJ STĹPCA OBSAHU, NIE OKNA (26. 9. 2026) ──────────
   Matej 26. 9.: *„daj ju na horný kraj obsahu pod ním, nie na kraj stránky,
   vyzerá to divne… obsah dávame na stred aj čo sa týka headra!"*
   Stĺpec obsahu je \`max-w-xl\` (576 px) v strede okna; šípka má \`p-2\` (8 px),
   takže kresba sedí presne na hrane stĺpca. Na mobile je hrana stĺpca odsadenie
   javiska (16 px) — tam to vychádza na \`max(8px, …)\`.
   ⚠️ Háčik je obal \`.hf-topbar\`, ktorý nesie každý krok vstupu. \`PageTopBar\`
   je LOCKED a nosí ho aj ostrý web, preto zásah zvonku, nie v komponente.
   🔴 28. 9. 2026 — Matej: *„šípka späť nie je zarovnaná s hranicou obsahu
      (blokov), ale je viac ku kraju"*. Rátalo sa s holou šípkou v \`p-2\`, lenže
      \`brandBack\` kreslí KRUH s obrysom — a jeho hrana stála na 8 px, kým bloky
      začínajú na 16. Hranu kruhu kladieme na hranu stĺpca: 16 px na mobile,
      \`50% − 288\` (polovica \`max-w-xl\`) na širokom okne. */
.hf-topbar > div > button.absolute { left: max(${FLOW_AIR.side}px, calc(50% - 288px)); }
`;

export const FLOW_PALE_CSS = FLOW_STAGE_CSS + `
.hf-pale {
  position: relative;
  background: ${LAB.pageBg};
}
.hf-pale::before {
  content: '';
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  ${FLOW_WALL_IMAGE}
}
.hf-pale::after {
  content: '';
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  ${FLOW_WALL_VEIL}
}
.hf-pale > * { position: relative; z-index: 1; }

/* ── HORNÁ LIŠTA ──────────────────────────────────────────────────────────
   \`PageTopBar\` je LOCKED a bledý variant nemá. Logo je zlatá kresba na
   priehľadnom pozadí — na papyruse svieti a stráca sa, preto ten istý filter,
   ktorým si ju sfarbuje LAB. Zásah je zvonku, komponent ostáva nedotknutý.
   ⚠️ Háčik je vlastný obal \`.hf-topbar\`, NIE tailwindová trieda z komponentu —
   tá sa pri prvej úprave \`PageTopBar\` zmení a šat ticho odpadne. */
.hf-topbar img[alt="DOGYPT"] {
  filter: brightness(.34) sepia(1) saturate(2.2) hue-rotate(-12deg);
}
.hf-topbar button { color: ${LAB.goldInk}; }

/* ── PÁS FÁZ (31. 8. 2026) ────────────────────────────────────────────────
   PES -> TY -> SYMBOL -> HOTOVO. Spoločný prvok CELÉHO vstupu, markup nesie
   'FlowPhases.tsx'; tu je len šat, aby si ho každá obrazovka nepísala znova.

   Prečo fázy a nie percentá ani číslo kroku (Matej 31. 8.: "ok nie percenta"):
   na tejto obrazovke by percento svietilo na 5 % — teda "nemáš za sebou nič"
   presne v momente, keď má človek povedať áno. Kroky navyše nie sú rovnako
   dlhé (výber farby 3 s, výrez fotky 30 s), takže 40 % by neznamenalo 40 %
   času. A číslo kroku sa mení pri každom reze flow, fáza nie.

   ⚠️ Pás fáz NIE JE dopĺňajúci sa heroglyf. Plátno (heroglyf, ktorý sa vypĺňa
   pred očami) príde až za checkoutom a je to dramaturgia. Bar hovorí KDE SOM,
   plátno ČO VZNIKÁ — keby bol bar tiež heroglyf, je to jedna vec dvakrát a
   plátno stratí prekvapenie.

   Aktívna fáza berie LAPIS (moja poloha v akcii), zvyšok vyblednuté zlato —
   tá istá deliaca čiara ako inde: zlato = konštrukcia, lapis = ja. */
.hf-phases { display: flex; gap: 6px; width: 100%; padding: 4px 2px 0; }
.hf-phase { flex: 1; min-width: 0; text-align: center; }
.hf-phase i {
  display: block; height: 3px; border-radius: 2px; margin-bottom: 5px;
  background: rgba(163,120,43,.28);
}
.hf-phase span {
  display: block; font-family: 'Space Grotesk', sans-serif; font-weight: 500;
  font-size: 10px; letter-spacing: .16em; text-transform: uppercase;
  color: ${LAB.inkMuted};
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.hf-phase.on i { background: ${LAPIS.edge}; }
.hf-phase.on span { color: ${LAPIS.edge}; font-weight: 600; }

/* ── BUBLINA (tmavá, jediný tmavý prvok obrazovky) ────────────────────── */
.hf-bubble {
  width: 100%;
  border-radius: ${HF.bubble.radius}px;
  background: var(--brand-gradient);
  padding: ${HF.bubble.pad}px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${Math.round(HF.bubble.pad * 0.6)}px;
  text-align: center;
}
.hf-bubble h2 {
  margin: 0;
  font-family: 'Cinzel', serif;
  font-weight: 700;
  font-size: ${FLOW_TITLE};
  line-height: 1.3;
  color: #FAF4EC;
}
.hf-bubble p {
  margin: 0;
  font-family: 'Space Grotesk', sans-serif;
  font-size: ${BUBBLE_SUB}px;
  line-height: 1.5;
  color: rgba(250, 244, 236, 0.72);
}

/* ── ZLATÝ BLOK ───────────────────────────────────────────────────────── */
.hf-block {
  width: 100%;
  margin-top: ${HF.gapBlocks}px;
  ${goldFrameCSS()}
}
.hf-plate {
  display: flex;
  flex-direction: column;
  gap: ${HF.card.gap}px;
  padding: ${HF.card.pad}px ${HF.card.padX}px;
}

/* ── NAPÄTIE A SĽUB OKOLO TLAČIDLA (krok 2) ───────────────────────────────
   Červená hovorí, čo je zlé (meno samo nestačí) — token \`alertRed\` z
   \`packTheme.ts\`, kalibrovaný na papyrus.
   🔴 **Sľub UŽ NIE JE ZELENÝ (Matej 31. 8.):** *„dajme to čiernym resp tmavým
   písmom — nie zeleným"*. Zmenil sa mu zmysel: odkedy má CTA hviezdičku, nie je
   to samostatný odkaz, ale VYSVETLIVKA k tlačidlu — a vysvetlivka je poznámka
   pod čiarou, nie druhý farebný signál. Zelená navyše stála oproti červenej
   o dva riadky vyššie a robila z dosky semafor.
   ⚠️ Farba textu je jediná zmena; lapisový kánon CTA sa ničoho z toho netýka. */
.hf-alert   { margin: 0; text-align: center; font-size: 12px; line-height: 1.4; font-weight: 500;
              font-family: 'Space Grotesk', sans-serif; color: #B25640; }
/* Matej 31. 8., druhé kolo: *„skús to dať inou farbou viac ako keby šedou, nie
   sýtou čiernou ale skôr nenápadnejšou, hnedou, tmavou"* ⇒ \`inkSoft\`
   (rgba(60,40,12,0.62)) — tá istá tlmená hneď, akou hovoria popisky na papyruse
   inde v šate. Poznámka pod čiarou sa nemá čítať skôr než tlačidlo nad ňou. */
.hf-promise { margin: 0; text-align: center; font-size: 12px; line-height: 1.4; font-weight: 500;
              font-family: 'Space Grotesk', sans-serif; color: ${LAB.inkSoft}; }
/* Hviezdička visí tesne pri texte a nesie zlatú — je to značka odkazu na CTA,
   nie prvé písmeno vety. */
.hf-promise .star { color: ${LAB.goldInk}; font-weight: 700; margin-right: 4px; }

/* ── DVOJICA, KTORÁ PATRÍ K SEBE ──────────────────────────────────────────
   Prvok + veta, ktorá o ňom hovorí. Bez toho ich doska rozostupuje rovnako ako
   všetko ostatné a štyri prvky sa čítajú ako štyri samostatné veci. */
.hf-group { display: flex; flex-direction: column; gap: 6px; width: 100%; }

.hf-qlabel {
  margin: 0; text-align: center; font-family: 'Cinzel', serif; font-weight: 700;
  text-transform: uppercase; letter-spacing: .08em; font-size: 12px; color: ${LAB.ink};
}
/* Návod k prvku (ťahaj ⋮⋮ · ťukni na číslo) je POZNÁMKA, nie druhý nadpis:
   malé bezpätkové písmo bez rozstrelenia, na vlastnom riadku. */
.hf-qlabel .hint {
  display: block; margin-top: 2px; font-family: 'Space Grotesk', sans-serif;
  font-weight: 400; font-size: 10px; letter-spacing: 0; text-transform: none;
  color: ${LAB.inkSoft};
}

/* ── ZOZNAM PSOV (krok 3) ─────────────────────────────────────────────────
   Matej 28. 8.: *„tu tie bloky takmer neviditeľné ((psy) žiadne rozlíšenie…)"* —
   riadok mal 8 % zlatý nádych a vyblednutý 1px rám, čo je na papyrusovej doske
   to isté, ako keby tam nebol.
   🔑 **Recept nie je vymyslený — je to PODBLOK z matrice** (\`PACK_BOX.subblock\`
   v \`packTheme.ts\`): papyrusový gradient + PLNÝ zlatý rám + lift a inset
   highlight. Presne ten, ktorý Matej dvakrát vypýtal namiesto plochého
   \`tileBg\` (*„je to suché bez šťavy"*, *„majú slabé okraje"*). Polomer drží
   \`PLATE_TILE_R\` (12) — dlaždica na doske, nie tretí polomer.
   ⚠️ Hodnoty sú opísané a nie importované zámerne: \`PACK_BOX\` je objekt pre
   \`style={{}}\`, toto je CSS reťazec. Keď sa matrica zmení, mení sa aj tu. */
.hf-dogrow {
  display: flex; align-items: center; gap: 12px; width: 100%; text-align: left;
  padding: 9px 11px; border-radius: 12px; cursor: pointer;
  background: linear-gradient(135deg,#FBF5E6 0%,#F2E2BD 100%);
  border: 1px solid ${LAB.goldSolid};
  box-shadow: 0 1px 3px rgba(122,90,42,0.10), inset 0 1px 0 rgba(255,255,255,0.40);
  transition: transform .15s, box-shadow .15s, border-color .15s;
}
.hf-dogrow:hover {
  transform: translateY(-1px); border-color: #C99A3F;
  box-shadow: 0 4px 10px rgba(122,90,42,0.20), inset 0 1px 0 rgba(255,255,255,0.55);
}
.hf-dogrow .pic {
  width: 42px; height: 42px; border-radius: 50%; flex: 0 0 auto; overflow: hidden;
  border: 2px solid ${LAB.goldSolid}; background: rgba(201,154,63,.14);
  display: grid; place-items: center;
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 17px; color: ${LAB.goldInk};
}
.hf-dogrow .pic img { width: 100%; height: 100%; object-fit: cover; }
/* JEDEN riadok (31. 8.): meno stojí vycentrované na fotku. Druhý riadok so stavom
   a rokom zanikol — pilulky vpravo hovoria to isté a presnejšie. */
.hf-dogrow .txt { flex: 1; min-width: 0; display: flex; align-items: center; }
.hf-dogrow .nm {
  min-width: 0; font-family: 'Cinzel', serif; font-weight: 700; font-size: 14px;
  letter-spacing: .05em; color: ${LAB.ink};
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.hf-dogrow.is-empty .nm { color: ${LAB.inkMuted}; }
/* Ikonka stavu je ZNAČKA, nie tlačidlo — klikateľný je CELÝ riadok (Matej 28. 8.:
   „pri kliknutí na MENO psa je možnosť živúca legenda / psí anjel"). Tlačidlo
   vnorené v tlačidle je navyše neplatné HTML. */
.hf-dogrow .st {
  flex: 0 0 auto; width: 32px; height: 32px; border-radius: 50%;
  display: grid; place-items: center;
  border: 1.5px solid rgba(201,154,63,.5); background: rgba(255,255,255,.55);
}
/* Ikonky sú čierne kresby na priehľadnom — na papyruse ostávajú čierne. */
.hf-dogrow .st img { width: 19px; height: 19px; object-fit: contain; filter: brightness(0); }

/* ── STAV PSA V RIADKU — PILULKY (31. 8. 2026) ────────────────────────────
   Matej 31. 8.: *„na pravej strane psieho bloku musia byť pils s požadovanými
   info ktoré budú svietiť na červeno/zeleno podľa toho či sú alebo nie sú
   vyplnené — vrátane ikonky legendy/anjela, aby človek hneď videl stav čo mu
   chýba"*. Nahradili jedinú ikonku stavu (\`.st\`), ktorá hovorila len o jednom
   z troch údajov a mlčala o tom, čo psovi chýba.
   🔑 **Rad zozelenie = pes je hotový.** Tlačidlo POKRAČOVAŤ sa odomkne presne
   vtedy, keď je zelený každý pes — pilulky sú teda vysvetlenie zámku, nie
   ozdoba. Preto zelenú nesie aj stav, hoci ten hodnotu má vždy: inak by sa
   rad nikdy nezložil do jednej odpovede.
   ⚠️ Farby sú tie isté brandové tokeny ako \`.hf-alert\` / \`.hf-promise\`
   (\`alertRed\` / \`growGreen\` z \`packTheme.ts\`), nie voľná červená a zelená.
   ⚠️ Nie je to VÝBER — pilulka je neinteraktívna menovka stavu, takže sa jej
   netýka lock „výber je priesvitný tint" (26. 8.). Čitateľnosť napriek tomu
   nesie TMAVÝ inkoust a plný farebný rám, nie krytie výplne. */
.hf-dogpills {
  /* 192 px = štyri pilulky anjela (narodenie · odchod · vlajka · stav) v JEDNOM
     riadku aj na 390 px. Pri 148 px sa štvrtá zalomila pod ne a riadok anjela bol
     o 15 px vyšší než riadok živého psa — dva rôzne riadky pre to isté.
     Zalomenie ostáva ako poistka pre dlhšie hodnoty; meno pri ňom ustúpi (má
     \`min-width: 0\` a orezanie textom). */
  flex: 0 0 auto; display: flex; flex-wrap: wrap; justify-content: flex-end;
  align-items: center; gap: 5px; max-width: 192px;
}
.hf-dpill {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  height: 26px; padding: 0 8px; border-radius: 999px; border: 1.5px solid;
  font-family: 'Space Grotesk', sans-serif; font-size: 11px; font-weight: 500;
  line-height: 1; white-space: nowrap;
}
.hf-dpill.ok   { border-color: #3D7A4E; background: rgba(61,122,78,.12);  color: #2E5C3B; }
.hf-dpill.miss { border-color: #B25640; background: rgba(178,86,64,.12);  color: #8E3F2C; }
/* Ikonka legendy/anjela je farebná kresba z továrne (17. 11. 2026). Čierny filter tu zanikol —
   začiernil aj vlajku krajiny (FlagCircle je tiež img). */
.hf-dpill img { width: 18px; height: 18px; object-fit: contain; }
/* Emoji (vlajka, torta) nesmie dediť font okolia — na Windows/Androide by sadol
   čiernobiely textový variant. Ten istý dôvod aj stack ako \`FONT_EMOJI\` na mape. */
.hf-dpill .em {
  font-size: 13px; line-height: 1;
  font-family: 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji','Twemoji Mozilla',sans-serif;
}
/* Pilulka bez textu (stav, vlajka) má byť KRUH, nie krátka kapsula. */
.hf-dpill.solo { width: 26px; padding: 0; }

/* ── BUBLINA NA ŠÍRKU — KROK 3 (23. 9. 2026) ──────────────────────────────
   Matej: *„horný blok gradient bude menší — fotka bude naľavo a napravo bude
   text"*. Zvislá bublina (.hf-bubble) je POZDRAV: veľká tvár, veta na stred.
   Od kroku 3 je Hektor sprievodca, nie hostiteľ — text nesie hlavnú váhu a
   zoznam psov pod ním musí ostať nad ohybom aj na 390 px.
   ⚠️ Tvar sa nekopíruje z .hf-bubble — spoločné je len pozadie a polomer.
      Zarovnanie je VĽAVO: na stred centrovaný text vedľa okrúhlej fotky sa
      opticky rozpadne na dve nesúvisiace veci. */
.hf-speak {
  width: 100%; display: flex; align-items: center; gap: 14px;
  padding: 12px 16px; border-radius: ${HF.bubble.radius}px;
  background: var(--brand-gradient); text-align: left;
}
/* Veľmi nízke okno: bublina ustúpi výplňou pre VŠETKY kroky naraz — je to úvod
   k doske, nie odpoveď, takže sa zmenšuje pred obsahom, do ktorého sa ťuká. */
@media (max-height: 640px) { .hf-speak { padding: 8px 12px; gap: 10px; } }
.hf-speak .say { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.hf-speak h2 {
  margin: 0; font-family: 'Cinzel', serif; font-weight: 700;
  font-size: ${FLOW_TITLE}; line-height: 1.25; color: #FAF4EC;
  /* Dva riadky = rovnomerne (Matej 26. 9.: *„ak je to na 2 riadky, nech sa to
     rozdelí rovnomerne, nie aby v hornom bolo o mnoho viac textu"*). */
  text-wrap: balance;
}
/* 🔆 ZVÝRAZNENÉ SLOVO V BUBLINE = ŽLTÁ \`HF_HIGHLIGHT\` — pravidlo pre KAŽDÚ
   bublinu vstupu (Matej 25. 9. 2026: *„je ty takmer neviditeľné… treba dať
   v každom tomto bloku pravidlo, že zvýraznený text bude žltej farby"* — vzor
   je „HEKTHOR" na kroku 2). Obrazovky si farbu slova NEPREPISUJÚ: zlatý inkoust
   papyrusu (\`LAB.goldInk\`) na lapisovo-zlatom gradiente zanikol. */
.hf-speak b, .hf-speak strong { color: ${HF_HIGHLIGHT}; font-weight: 700; }
/* ⚠️ JEDNA VETA (Matej 24. 9.: *„do podnadpisu daj len prvú vetu… nie druhú"*).
   Druhý riadok („Nezabudni na žiadneho psa…") tu ráno bol a odišiel: pri nadpise
   24 px robil z pásu štvorriadkový odsek a otázka, na ktorú sa má odpovedať,
   prestala byť prvá. Kľúč heroglyph.flow.dogs.sub ostáva nepoužitý — text má,
   ale povrch preň dnes nie je. */
.hf-speak p {
  margin: 0; font-family: 'Space Grotesk', sans-serif;
  font-size: ${SPEAK.sub}px; line-height: 1.45; color: rgba(250, 244, 236, 0.72);
  text-wrap: balance;
}

/* ── ZOZNAM SVORKY — ŤAHANIE A PORADIE (23. 9. 2026) ──────────────────────
   Matej: *„psy sa budú dať medzi sebou prehodiť ako je v nákrese podľa poradia
   (to poradie sa predvyplní už aj v heroglyfe)"*.
   🔑 Poradie je vlastnosť ZOZNAMU (ťahanie), fotka je vlastnosť RIADKA. */
.hf-doglist { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.hf-doglist li { list-style: none; }

/* ── MANTINEL PLOCHY (24. 9. 2026) ────────────────────────────────────────
   Matej: *„pri 6 psoch sa celá stránka roztiahne a je zle"* — šiesty pes
   odsunul POKRAČOVAŤ pod ohyb. Strop drží ROVNICA v \`DogsScreen.tsx\`
   (\`LIST\`), sem chodí ako inline \`max-height\`; CSS ho neprepisuje, inak by
   sa režim riadka a skutočná výška rozišli.
   🔴 25. 9. 2026 TU BOL POKUS NATIAHNUŤ PLOCHU NA ZVYŠOK DOSKY (\`flex: 1\`) —
      Matej ho nad snímkou VRÁTIL: *„tu svorku vráť ako bola, je to zle"*. Pri
      jednom psovi vznikla v ploche diera cez pol obrazovky, lebo zoznam dostal
      výšku, ktorú nemal čím naplniť. Strop z rovnice ostáva.
   ⚠️ Vodorovný scroll musí ostať viditeľný obsah — riadok pri ťahaní vystupuje
      z toku, takže \`overflow-x\` NIE JE hidden, len \`clip\` by ho orezal.
   Okraje plochy majú náznak, že text pokračuje: jemný tieň zhora aj zdola. */
.hf-dogscroll {
  width: 100%; overflow-y: auto; overflow-x: visible;
  /* Miesto pre lift riadka pri hoveri (\`translateY(-1px)\`) a pre jeho tieň. */
  padding: 2px 2px 3px;
  margin: -2px -2px -3px;
  scrollbar-width: thin;
  scrollbar-color: rgba(201,154,63,.55) transparent;
}
.hf-dogscroll::-webkit-scrollbar { width: 6px; }
.hf-dogscroll::-webkit-scrollbar-thumb { background: rgba(201,154,63,.55); border-radius: 999px; }
.hf-dogscroll::-webkit-scrollbar-track { background: transparent; }

/* ── POISTKA PROTI PRETEČENIU — \`.hf-dogfit\` (25. 9. 2026) ─────────────────
   🔴 NIE JE TO VRÁTENÝ POKUS O NATIAHNUTIE. Ten Matej zamietol nad snímkou
      (*„tu svorku vráť ako bola, je to zle"*), lebo zoznam dostal výšku, ktorú
      pri jednom psovi nemal čím naplniť — diera cez pol obrazovky.
   🔑 ROZDIEL JE V JEDNOM SLOVE: \`flex: 0 1 auto\` = smie sa len ZMENŠIŤ, nikdy
      nerastie. Pri jednom psovi je teda zoznam presne taký vysoký ako jeho
      obsah (obrazovka vyzerá ako predtým), pri piatich sa zmenší a roluje
      VNÚTRI — stránka sa nehýbe.
   ⚠️ Inline \`max-height\` z rovnice (\`LIST\`) ostáva: on rozhoduje, kedy riadok
      prejde do úzkeho režimu. Toto je len strop, cez ktorý sa už nedá pretiecť.
   ⚠️ \`min-height: 0\` musí byť na CELEJ reťazi (stĺpec → blok → doska), inak
      flexový potomok neklesne pod výšku obsahu a strop neplatí. */
.hf-stage > .hf-dogfit { max-height: 100%; min-height: 0; }
.hf-dogfit > .hf-block { min-height: 0; display: flex; }
.hf-dogfit > .hf-block > .hf-plate { min-height: 0; width: 100%; }
.hf-dogfit .hf-dogscroll { flex: 0 1 auto; min-height: 0; }

/* ── ÚZKY RIADOK — číslo · meno · značka (24. 9. 2026) ────────────────────
   Matej: *„keď ich bude 4/5, riadok by sa mohol zmenšiť len na číslo, meno
   a checkmark a plocha kde sú psy bude scrolovateľná"*.
   🔑 Nie je to iný komponent, je to TEN ISTÝ riadok bez dvoch prvkov (fotka,
      pilulky). Druhý komponent by sa pri prvej úprave rozišiel s plným.
   ⚠️ Zelená/červená ostáva na celom bloku — úzky riadok teda hovorí dvakrát
      (rám aj značka) a to je zámer: pri siedmich riadkoch sa farba číta ako
      pás, značka ako odpoveď na konkrétneho psa. */
.hf-dogrow.is-slim { padding: 6px 10px; gap: 10px; }
.hf-dogrow.is-slim .hf-dogmid { flex-direction: row; align-items: center; gap: 8px; }
.hf-dogrow.is-slim .nm { font-size: 14px; }
.hf-dogmark {
  flex: 0 0 auto; width: 22px; height: 22px; border-radius: 999px;
  display: grid; place-items: center; border: 1.5px solid;
  font-family: 'Space Grotesk', sans-serif; font-size: 13px; font-weight: 600; /* 700 = fake bold, Grotesk je načítaný len 300–600 */ line-height: 1;
}
.hf-dogmark svg { width: 13px; height: 13px; }
.hf-dogmark.ok   { border-color: #3D7A4E; background: rgba(61,122,78,.14);  color: #2E5C3B; }
.hf-dogmark.miss { border-color: #B25640; background: rgba(178,86,64,.14);  color: #8E3F2C; }
/* Úchyt je jediné miesto, kde sa ťahá — riadok samotný sa klikom OTVÁRA.
   touch-action:none je povinné: bez neho si prehliadač na dotykovom
   zariadení zoberie gesto pre scroll a riadok sa nepohne. */
.hf-grip {
  flex: 0 0 auto; width: 16px; align-self: stretch; display: grid; place-items: center;
  cursor: grab; touch-action: none; user-select: none;
  color: ${LAB.goldInk}; font-size: 13px; line-height: 1;
}
.hf-grip:active { cursor: grabbing; }
/* Číslo = poradie v ŽIVOTE. Pri PRVOM riadku je to tlačidlo (lapis = moja voľba),
   pri ostatných tichá menovka — odvodené číslo sa nemá tváriť ako ponuka.
   Lock: zlato = konštrukcia a poloha, lapis = akcia. */
.hf-ord {
  flex: 0 0 auto; width: 26px; height: 26px; border-radius: 999px;
  display: grid; place-items: center; border: 1.5px solid;
  font-family: 'Space Grotesk', sans-serif; font-size: 12px; font-weight: 600; line-height: 1;
}
.hf-ord.set {
  cursor: pointer; border-color: ${LAPIS.edge}; background: ${LAPIS.grad}; color: #F2F6FF;
}
.hf-ord.derived {
  border-color: rgba(201,154,63,.45); background: rgba(255,255,255,.5); color: ${LAB.inkSoft};
}
/* Stred riadka: meno a pod ním rad pilulek.
   ⚠️ 31. 8. stálo meno vycentrované na fotku v JEDNOM riadku — vtedy pred ním
      neboli ani úchyt, ani číslo. Tie dva prvky vzali 48 px a na 390 px ostalo
      menu 14 px. Pilulky preto idú pod meno; hovoria to isté, len v druhom rade. */
.hf-dogmid { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 6px;
             align-items: flex-start; text-align: left; background: none; border: 0; padding: 0;
             cursor: pointer; }
.hf-dogmid .hf-dogpills { justify-content: flex-start; max-width: none; }
/* Fotka chýba = prerušovaný červený kruh s plusom. Je to ZÁROVEŇ tlačidlo
   („daj mi fotku") aj chýbajúci údaj - samostatná pilulka na fotku by rad
   predĺžila na päť a na telefóne zalomila. */
.hf-pic {
  width: 42px; height: 42px; border-radius: 50%; flex: 0 0 auto; overflow: hidden;
  border: 2px solid ${LAB.goldSolid}; background: rgba(201,154,63,.14); padding: 0;
  display: grid; place-items: center; cursor: pointer;
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 17px; color: ${LAB.goldInk};
}
.hf-pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.hf-pic.add { border-style: dashed; border-color: #B25640; background: rgba(178,86,64,.10); color: #B25640; }
/* Červená šípka pod krúžkom bez fotky ukazuje, kam kliknúť (19. 11. 2026). Červená = rovnaká ako „< 100 %". */
.hf-picwrap { position: relative; display: flex; flex: 0 0 auto; }
.hf-picarrow {
  position: absolute; left: 50%; top: calc(100% + 2px); width: 24px; height: 24px; margin-left: -12px;
  color: #B25640; pointer-events: none; z-index: 2; animation: hf-arrow-bob 1.2s ease-in-out infinite;
}
@keyframes hf-arrow-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
@media (prefers-reduced-motion: reduce) { .hf-picarrow { animation: none; } }
/* Veta o doplnení hneď pod blokom psov. */
.hf-photohint { margin: 8px 0 0; width: 100%; text-align: center; font-size: 14px; font-weight: 600; color: #B25640; letter-spacing: 0; text-transform: none; }
/* KRST PO JEDNOM (26. 12. 2026): jeden pes je hotový, ostatní počkajú. Nič nechýba, preto nie červená. */
.hf-photohint.is-calm { color: rgba(35,22,8,0.75); }
/* ZELENÝ BLOK = PES JE HOTOVÝ (Matej 23. 9.: „celý blok so psom bude na zeleno
   ak bude celý vyplnený"). Doteraz to hovorili len pilulky — štyri malé značky
   namiesto jednej odpovede. Zámok tlačidla POKRAČOVAŤ je presne súčet zelených
   riadkov. Zelená je brandová #3D7A4E, kalibrovaná na papyrus. */
.hf-dogrow.is-done {
  border-color: #3D7A4E;
  background: linear-gradient(135deg, #F3F8EE 0%, #E4EFD9 100%);
  box-shadow: 0 1px 3px rgba(61,122,78,0.14), inset 0 1px 0 rgba(255,255,255,0.45);
}
.hf-dogrow.is-done:hover { border-color: #3D7A4E; box-shadow: 0 4px 10px rgba(61,122,78,0.22), inset 0 1px 0 rgba(255,255,255,0.55); }
/* Riadok je odteraz OBAL, nie tlačidlo — nesie tri samostatné ovládače
   (úchyt, číslo, fotka) a tlačidlo v tlačidle je neplatné HTML. */
.hf-dogrow.as-row { cursor: default; }

/* Ťuknutie na číslo prvého psa — jedna otázka, jedno pole.
   ⚠️ Nesmie sa pýtať pri každom psovi zvlášť: odpovede by si protirečili.
      Editovateľné je JEDNO číslo a zvyšok je odvodený. */
.hf-ordedit { display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
              padding-top: 10px; border-top: 1px dashed rgba(201,154,63,.45); }
.hf-ordedit p { margin: 0; flex: 1 1 140px; min-width: 0;
                font-family: 'Space Grotesk', sans-serif; font-size: 12px; line-height: 1.4; color: ${LAB.ink}; }
.hf-ordedit p b { font-family: 'Cinzel', serif; letter-spacing: .04em; }
.hf-ordedit input {
  width: 68px; height: 36px; border-radius: 10px; text-align: center;
  border: 2px solid ${LAPIS.edge}; background: #FFFDF7; color: ${LAB.ink};
  font-family: 'Space Grotesk', sans-serif; font-size: 16px; font-weight: 600; outline: none;
}
.hf-ordnote { margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: 11px;
              line-height: 1.4; color: ${LAB.inkSoft}; flex: 1 1 100%; }

.hf-addrow {
  display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%;
  padding: 9px; border-radius: 12px; cursor: pointer; background: none;
  border: 2px dashed rgba(201,154,63,.45);
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 12px;
  letter-spacing: .08em; text-transform: uppercase; color: ${LAB.inkSoft};
}
.hf-addrow b { font-size: 17px; line-height: 1; color: ${LAB.goldInk}; }

/* ── NÁRODNOSŤ — JEDEN RIADOK ─────────────────────────────────────────────
   Matej 28. 8.: *„národnosť v úvode zmenši a daj do jedného riadku aj výber aj
   checkmark, nerozťahujme to"*. Boli to štyri prvky pod sebou (nadpis · výber ·
   veta o IP · políčko) — štyri riadky na jednu odpoveď.
   ⚠️ Zanikla aj veta „Vyplnené podľa tvojho pripojenia": predvyplnenie podľa IP
   NIE JE zapojené (hosting krajinu v hlavičke nedáva), takže riadok tvrdil niečo,
   čo sa nedeje. Vráti sa v deň, keď predvyplnenie naozaj bude. */
.hf-natline { display: flex; align-items: center; gap: 8px; width: 100%; }
.hf-natline .hf-field, .hf-natline .hf-natrow { height: 40px; flex: 1 1 auto; min-width: 0; }
.hf-natrow { display: flex; align-items: center; gap: 8px; padding: 0 10px; }
.hf-natrow .flag { font-size: 17px; line-height: 1; flex: 0 0 auto; }
.hf-natrow .val {
  flex: 1; min-width: 0; font-family: 'Space Grotesk', sans-serif; font-size: 14px;
  color: ${LAB.ink}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}

/* ── VÝBER KRAJINY S HĽADANÍM (\`CountryPick.tsx\`) ─────────────────────────
   Pole vyzerá ako \`.hf-field\`, ale je to obal: vlajka + vstup. Ponuka visí POD
   ním v toku bloku — \`position: absolute\`, aby netlačila obsah dosky nadol.
   ⚠️ Obal má \`position: relative\` a vyššie \`z-index\`, inak ponuku prekryje CTA
   pod ňou (obe sú v tom istom stacking contexte dosky). */
.hf-cpick { position: relative; flex: 1 1 auto; min-width: 0; z-index: 3; }
.hf-cpick-field { display: flex; align-items: center; gap: 8px; padding: 0 10px; }
.hf-cpick-field .flag { font-size: 17px; line-height: 1; flex: 0 0 auto; }
.hf-cpick-field input {
  flex: 1; min-width: 0; height: 100%; border: none; background: none; outline: none;
  font-family: 'Space Grotesk', sans-serif; font-size: 14px; color: ${LAB.ink};
}
.hf-cpick-field input::placeholder { color: ${LAB.inkMuted}; }
.hf-cpick-menu {
  position: absolute; left: 0; right: 0; top: calc(100% + 5px); z-index: 5;
  overflow-y: auto; padding: 5px;
  display: flex; flex-direction: column; gap: 2px;
  background: linear-gradient(135deg,#FBF5E6 0%,#F2E2BD 100%);
  border: 1.5px solid ${LAB.goldSolid}; border-radius: 12px;
  box-shadow: 0 12px 30px rgba(60,40,10,.28);
}
/* Nahor, keď pod poľom nie je miesto — výšku doplní komponent podľa merania. */
.hf-cpick-menu.up { top: auto; bottom: calc(100% + 5px); }
.hf-cpick-item {
  display: flex; align-items: center; gap: 9px; width: 100%; text-align: left;
  padding: 8px 9px; border: none; border-radius: 8px; background: none; cursor: pointer;
  font-family: 'Space Grotesk', sans-serif; font-size: 14px; color: ${LAB.ink};
}
.hf-cpick-item:hover { background: rgba(201,154,63,.16); }
.hf-cpick-item.on { ${pickTintCSS(LAPIS.edge, PICK_INK.lapis)} }
.hf-cpick-item .flag { font-size: 17px; line-height: 1; flex: 0 0 auto; }
.hf-cpick-item .lbl { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hf-cpick-empty {
  margin: 0; padding: 10px; text-align: center;
  font-family: 'Space Grotesk', sans-serif; font-size: 12px; color: ${LAB.inkMuted};
}

/* Zaškrtnuté políčko je PRIESVITNÝ TINT + plný lapisový rám (lock 26. 8.) —
   plná farebná plocha ostáva jedinému CTA na obrazovke. */
.hf-chk {
  display: flex; align-items: center; gap: 9px; width: 100%; text-align: left;
  padding: 8px 10px; border-radius: 10px; cursor: pointer;
  border: 1px solid rgba(201,154,63,.45); background: rgba(201,154,63,.05);
}
.hf-chk .box {
  flex: 0 0 auto; width: 19px; height: 19px; border-radius: 5px;
  border: 2px solid rgba(179,130,45,.55); background: rgba(255,255,255,.5);
  display: grid; place-items: center; transition: .15s;
}
.hf-chk.on .box { border-color: ${LAPIS.edge}; background: ${LAPIS.fill}; }
.hf-chk .box svg { width: 12px; height: 12px; opacity: 0; transition: .15s; }
.hf-chk.on .box svg { opacity: 1; }
.hf-chk .lbl { flex: 1; min-width: 0; font-family: 'Space Grotesk', sans-serif;
               font-size: 12px; line-height: 1.35; color: ${LAB.ink}; }
/* Variant do riadku s výberom krajiny — nerastie, drží výšku poľa, text nezalamuje. */
.hf-chk--inline { width: auto; flex: 0 0 auto; height: 40px; padding: 0 11px; white-space: nowrap; }
.hf-chk--inline .lbl { flex: 0 0 auto; font-size: 12px; }

/* ── VÝBER ŽIVÝ / ZA MOSTOM ─────────────────────────────────────────────
   Matej 28. 8.: „zmenši a daj do jedného riadku… nerozťahujme to." Dlaždica
   preto NEJE stĺpec (ikona nad textom), ale riadok vysoký ako pole formulára —
   panel tým prestal byť dvoma plagátmi a zmestí sa doň aj národnosť. */
.hf-picks { display: flex; gap: 8px; width: 100%; }
/* 🔴 SAMOTNÁ DLAŽDICA \`.hf-pick\` JE ODTERAZ LEN V \`FLOW_CARVE_CSS\` (24. 9. 2026).
   Tu stála jej druhá definícia pod tým istým menom — dva rôzne vzhľady jednej
   veci, presne ten rozchod, pred ktorým varuje CLAUDE.md. Rušila sa novšia,
   nie staršia: rytá verzia má jamku pod ikonkou, papyrusový gradient a lift,
   a tvar RIADKA (ikonka vedľa textu) si nechala — to bola Matejova voľba z
   28. 8. (*„zmenši a daj do jedného riadku… nerozťahujme to"*) a platí ďalej.
   ⚠️ Kto sem tú definíciu vráti, musí najprv zmazať tú druhú. Markup je
      \`<span class="well"><img></span><span class="tx">…</span>\`. */

/* ── PANEL LEGENDY — bez krížika (lock 28. 8.), von klikom mimo alebo Esc ── */
/* ⚠️ ROLUJE OBAL, NIE PANEL. Ponuka krajín v paneli je absolútna (\`.hf-cpick-menu\`)
   a \`overflow-y\` na paneli by ju odrezal na jeho hrane — pritom \`place()\` v
   \`CountryPick\` meria miesto voči OKNU, nie voči panelu. Obal je cez celé okno,
   takže odrezať nemá čo; \`margin:auto\` centruje a pri vysokom obsahu (anjel + dva
   dátumy + vlastná krajina) nechá panel odrolovať, nie vypadnúť hore z okna. */
.hf-legwrap {
  position: fixed; inset: 0; z-index: 60;
  display: flex; align-items: flex-start; justify-content: center; padding: 18px;
  overflow-y: auto;
}
.hf-legveil { position: absolute; inset: 0; background: rgba(10,26,74,.55); backdrop-filter: blur(2px); }
.hf-legpanel {
  position: relative; width: 100%; max-width: 330px; padding: 16px;
  display: flex; flex-direction: column; gap: 11px;
  background: linear-gradient(135deg,#FBF5E6 0%,#F2E2BD 100%);
  border: 1.5px solid ${LAB.goldSolid}; border-radius: 14px;
  box-shadow: 0 8px 28px rgba(0,0,0,.45), 0 0 0 3px rgba(201,154,63,.15);
  margin: auto 0;
}
/* Malý telefón: panel anjela (dva dátumy + poznámka o približnom dni) sa zmestí aj s HOTOVO bez rolovania. */
@media (max-height: 640px) { .hf-legpanel { gap: 8px; } }
.hf-legpanel .who {
  margin: 0; text-align: center; font-family: 'Cinzel', serif; font-weight: 700;
  font-size: 15px; letter-spacing: .06em; color: ${LAB.ink};
}
/* Hlavička panela (24. 9.): fotka nad menom. V úzkom režime je to JEDINÉ miesto,
   kde sa fotka dá pridať — v riadku vtedy nie je. */
.hf-legtop { display: flex; flex-direction: column; align-items: center; gap: 8px; }
.hf-pic.lg { width: 72px; height: 72px; font-size: 26px; }

/* ── DÔKAZ: NADPIS, DVA PÁSY, POPISKY (31. 8. 2026) ───────────────────────
   Obrazovka netvrdí, že je pes unikát — ukazuje to. Traja SKUTOČNÍ psi menom
   ALBA z našej steny (#43, #59, #61): najprv tri psy, pod nimi ich tri znaky.
   Čítanie ide zhora ("toto sú tri Alby" -> "toto sú ich tri znaky"), takže
   rozdiel netreba hľadať očami hore-dole.

   ⚠️ Zanikla '.hf-glyphdemo' — tmavá doska pod JEDNÝM heroglyfom. Bola tam
   preto, že ZLATÁ kresba na zlatej doske zanikne. Tieto glyfy sú ČIERNE
   (kánon počas života psa, DOGMA 8.3), takže idú priamo na papyrus a tmavý
   podklad by z troch dôkazov urobil tri fotografie v ráme. Keď sa niekde vo
   flow objaví zlatý heroglyf, tmavú dosku si vypýta znova — ale nech si ju
   vypýta ten povrch, nie mŕtve pravidlo tu. */
.hf-head {
  margin: 0; text-align: center;
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 18px; line-height: 1.25;
  color: ${LAB.ink};
}
/* Druhá veta nesie zlatú — je to tá polovica, ktorú tri ALBY pod ňou dokazujú,
   takže hierarchia vedie oko rovno na dôkaz. */
.hf-head em { font-style: normal; color: ${LAB.goldInk}; }
.hf-lead {
  margin: 0; text-align: center;
  font-family: 'Space Grotesk', sans-serif; font-size: 12px; line-height: 1.5;
  color: ${LAB.inkSoft};
}
/* Matej 31. 8.: *„Toto je alba daj boldom"* — tučná je PRVÁ polovica po dvojbodku,
   teda predstavenie; druhá polovica je vysvetlenie a tučná byť nemá, inak veta
   začne konkurovať nadpisu nad sebou.
   ⚠️ 600, NIE 700: Space Grotesk je načítaný len vo váhach 300–600, sedmička by
   bola fake bold (lock v CLAUDE.md). Inkoust ide o stupeň tmavšie, lebo samotná
   váha na papyruse rozdiel neurobí. */
.hf-lead strong { font-weight: 600; color: ${LAB.ink}; }

/* ── TRI STĹPCE (Matej 31. 8., druhé kolo) ────────────────────────────────
   *„skúsme urobiť namiesto 2 blokov 3 stlpce = pod nadpisom bude veta Toto je
   alba: totožné meno celkom iné psy. 3 stlpce meno + hero a pod nimi text"*.

   Zanikli tým dva orámované pásy (tri psy zvlášť, tri znaky zvlášť). Rozdiel
   proti nim: pes a jeho znak stoja v JEDNOM stĺpci, takže dvojica sa neskladá
   očami hore-dole — a meno medzi nimi je to, čo je na všetkých troch zhodné,
   teda presne ten kontrast, o ktorom obe vety hovoria.
   Rámy odišli s pásmi: bez nich stoja tri stĺpce priamo na doske a text nad
   nimi aj pod nimi ich drží ako jednu myšlienku. */
.hf-albs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; width: 100%; }
.hf-alb { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
/* Matej 31. 8.: *„fotky by som dal o 15% menšie"*. Šírka stĺpca ostáva, ustupuje
   len fotka — inak by sa zúžil aj heroglyf, ktorý je tu dôkazom.
   ⚠️ 79 %, nie 85 %: tých 15 % je oproti tomu, čo Matej VIDEL, teda fotke v dvoch
   pásoch (87 px na 390 px okna) ⇒ cieľ 74 px. Stĺpec je tu 94 px široký, takže
   85 % by dalo 80 px a ubralo by len 8 %. Percento sa počíta z toho, čo sa mení,
   nie z nového rodiča. */
.hf-alb .pic {
  width: 100%; aspect-ratio: 1; border-radius: 50%; object-fit: cover; display: block;
  border: 2px solid ${LAB.goldSolid}; background: rgba(201,154,63,.14);
}
/* ── ČÍSLO NA FOTKE, MENO POD ŇOU ZANIKLO (Matej 31. 8.) ──────────────────
   *„pod fotkami daj preč meno alba a chipy s # daj na foto ako som ti dal
   v pôvodnom nákrese a ako je to aj v dog id alebo inde na webe"*.

   🔑 Recept NIE JE nový — je to odliatok \`.dogblk-num\` z \`pages/PackDogs.tsx\`
   (zlatá pilulka na spodnom oblúku kruhu, Cinzel 700, ink #3d1f00, papyrusový
   lem). Tá istá pilulka nesie číslo aj na DOG ID, takže človek ju pozná skôr,
   než sem príde. Zmenšené sú len rozmery: fotka je tu 66–132 px, nie 152.
   ⚠️ Číslo si pýta \`position: relative\` na OBALE fotky, nie na stĺpci — inak
   by pilulka sadla na spodok celého stĺpca, teda pod heroglyf. */
.hf-alb .pw { position: relative; width: 79%; display: block; }
.hf-alb .num {
  position: absolute; bottom: -3px; left: 50%; transform: translateX(-50%);
  display: inline-flex; align-items: center; justify-content: center;
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 10px;
  letter-spacing: .02em; line-height: 1; white-space: nowrap;
  padding: 3px 7px; border-radius: 999px;
  background: linear-gradient(180deg,#F5C73D,#E69E1A); color: #3d1f00;
  border: 1px solid rgba(250,244,236,0.55);
  box-shadow: 0 2px 6px rgba(0,0,0,0.28);
}
/* Heroglyf potrebuje pod pilulkou vzduch, inak sa mu lepí na hornú hranu. */
.hf-alb .glyf { width: 100%; display: block; margin-top: 3px; }
/* Veta pod stĺpcami — uzatvára dôkaz, preto je bližšie k nemu než k tlačidlu. */
.hf-albnote {
  margin: 0; text-align: center;
  font-family: 'Space Grotesk', sans-serif; font-size: 12px; line-height: 1.45;
  color: ${LAB.inkSoft};
}

/* ── POLE NA PÍSANIE ──────────────────────────────────────────────────────
   Zaostrené a vyplnené berie LAPIS — ale ako TINT s plným rámom, nie plnú
   výplň: tá patrí CTA.
   ⚠️ **BIELE, nie papyrusové** (Matej 28. 8.: „text area ktorá bude biela —
   výrazná"). Papyrusové pole (\`.pf-field--flat\`, #FBF5E6) je kánon vnútri
   TMAVEJ karty \`/pack\`; tu stojí na papyrusovej doske v zlatom bloku, teda
   papyrus na papyruse — na snímku sa pole strácalo v doske. Biela je jediná
   plocha obrazovky, ktorá pýta zásah, a musí to byť vidno. */
.hf-field {
  width: 100%;
  height: ${HF.field.h}px;
  border-radius: ${HF.field.radius}px;
  border: 2px solid rgba(179, 130, 45, 0.55);
  background: #FFFDF7;
  padding: 0 14px;
  text-align: center;
  font-family: 'Space Grotesk', sans-serif;
  font-size: 16px;
  color: ${LAB.ink};
  outline: none;
  transition: border-color .18s, background .18s, box-shadow .18s;
}
.hf-field::placeholder { color: ${LAB.inkMuted}; }
.hf-field:focus {
  border-color: ${LAPIS.edge};
  box-shadow: 0 0 0 3px ${LAPIS.halo};
}
/* Vyplnené pole ostáva BIELE — lapis je len tint NAD bielou, nie namiesto nej.
   Samotný \`LAPIS.fill\` je 12 % priehľadná modrá, takže cez ňu presvitala zlatá
   doska a z bieleho poľa bolo zrazu sivé. */
.hf-field.is-valid {
  border-color: ${LAPIS.edge};
  background: linear-gradient(${LAPIS.fill}, ${LAPIS.fill}), #FFFDF7;
}

/* ── OBIEHAJÚCE MODRÉ SVETLO OKOLO POĽA ───────────────────────────────────
   Matej 28. 8.: *„okolo bude prúdiť modrá čiara ako je to v pôvodnom flowe
   alebo aj pri zadávaní miesta na mape"* a po prvom kole *„tá utekajúca modrá
   žiara okolo text area vôbec nie je vidno a výrazná - nepúta pozornosť čo by
   mala!"*.
   ⚠️ **Prečo prvé kolo nebolo vidno:** hodnoty prebraté 1:1 z \`.trp-ps.is-attn\`
   (\`addtrip/PlaceSearch.tsx\`) sú kalibrované na TMAVÝ dok — 2 px stopa a 1 px
   rozostrenie. Tu to isté svetlo beží po ZLATEJ doske v bledom šate, kde má
   proti sebe svetlý podklad, takže sa stratilo. Zosilnené je preto trojako:
   hrubšia stopa (3 px), jasnejší vrchol oblúka (takmer biela) a **modrý rám
   a halo na samotnom prázdnom poli**, ktoré pulzuje — pohyb tak nesie celé
   pole, nie len vlas okolo neho.
   → [[feedback_svetlo_na_svetlom_zosilnis_farbou_nie_polomerom]]
   ⚠️ Svetlo beží, KÝM je pole prázdne. Po vyplnení zhasne a rám drží statické
   lapisové zvýraznenie (\`.hf-field.is-valid\`) — pole už nič nepýta. */
@property --hf-ring-ang { syntax: '<angle>'; initial-value: 0deg; inherits: false; }
.hf-ring { position: relative; border-radius: ${HF.field.radius}px;
           animation: hfRingPulse 2.6s ease-in-out infinite; }
.hf-ring > * { position: relative; z-index: 1; }
/* Prázdne pole samo drží modrý rám — bez neho by svetlo obiehalo okolo zlatého
   poľa a bolo by to svetlo „na ničom". */
.hf-ring .hf-field { border-color: rgba(47, 107, 255, 0.55); }
.hf-ring::before {
  content: ''; position: absolute; inset: -3px; z-index: 0;
  border-radius: ${HF.field.radius + 3}px; pointer-events: none; padding: 3px;
  background: conic-gradient(from var(--hf-ring-ang),
    rgba(47,107,255,0.10) 0deg, rgba(47,107,255,0.10) 200deg,
    rgba(47,107,255,0.75) 280deg, rgba(214,232,255,1) 330deg,
    rgba(47,107,255,0.75) 350deg, rgba(47,107,255,0.10) 360deg);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
          mask-composite: exclude;
  filter: blur(1.5px);
  animation: hfRingSpin 2.6s linear infinite;
}
@keyframes hfRingSpin { to { --hf-ring-ang: 360deg; } }
@keyframes hfRingPulse {
  0%, 100% { box-shadow: 0 0 10px 1px rgba(47, 107, 255, 0.28); }
  50%      { box-shadow: 0 0 22px 5px rgba(47, 107, 255, 0.50); }
}
@media (prefers-reduced-motion: reduce) {
  .hf-ring::before { animation: none; }
  .hf-ring { animation: none; box-shadow: 0 0 14px 2px rgba(47, 107, 255, 0.35); }
}
.hf-ring.is-filled { animation: none; box-shadow: none; }
.hf-ring.is-filled::before { animation: none; opacity: 0; }

/* ── ČERVENÁ A ZELENÁ SA OBJAVIA AŽ PO DOPÍSANÍ ───────────────────────────
   Matej 28. 8.: *„až po dopísaní mena sa zjaví červený text nie pri začiatku
   písania…ak človek dopíše!"* — preto \`hfPop\`, aby to naozaj VYBEHLO a nebolo
   to len ticho pribudnutý riadok. Kedy je meno „dopísané", rieši obrazovka
   (\`settled\` v \`NameScreen.tsx\`), nie CSS. */
@keyframes hfPop {
  from { opacity: 0; transform: translateY(-4px); }
  to   { opacity: 1; transform: none; }
}
.hf-alert, .hf-promise { animation: hfPop .26s ease-out both; }
@media (prefers-reduced-motion: reduce) { .hf-alert, .hf-promise { animation: none; } }

/* ── HLAVNÉ CTA ───────────────────────────────────────────────────────── */
.hf-cta {
  width: 100%;
  height: ${HF.cta.h}px;
  border-radius: ${HF.cta.radius}px;
  border: none;
  background: ${LAPIS.grad};
  color: ${LAPIS.ink};
  box-shadow: ${LAPIS_BTN_SHADOW};
  font-family: 'Cinzel', serif;
  font-weight: 700;
  font-size: ${HF.cta.size}px;
  letter-spacing: .08em;
  text-transform: uppercase;
  cursor: pointer;
  transition: background .18s, transform .18s, opacity .18s;
}
.hf-cta:hover:not(:disabled) { background: ${LAPIS.gradHover}; transform: scale(1.02); }
/* NEAKTÍVNE = vzhľad z E-MAILU na KAŽDOM kroku (Matej 27. 9. 2026: *„ujasni vzhľad
   neaktívneho tlačidla tak ako je na emaile"*). Nahrádza bledý papyrus, ktorý mali
   PATRÓN/POVAHA/MAJITEĽ po 31. 8. 2026 (*„šedé tlačítko a tieň presvitá"*) — novší
   pokyn prebíja; tieň sa pri neaktívnom preto vypína, aby nepresvital. */
.hf-cta:disabled, .hf-cta.is-off { opacity: .4; cursor: default; box-shadow: none; }

/* ── PRESKOČENIE — dostupné, nie ponúkané ─────────────────────────────── */
.hf-skip {
  align-self: center;
  background: none;
  border: none;
  font-family: 'Space Grotesk', sans-serif;
  font-size: 11px;
  letter-spacing: .04em;
  color: ${LAB.goldInk};
  text-decoration: underline;
  text-decoration-style: dotted;
  cursor: pointer;
}
.hf-note {
  margin: 0;
  font-family: 'Space Grotesk', sans-serif;
  font-size: 12px;
  line-height: 1.5;
  text-align: center;
  color: ${LAB.inkSoft};
}
.hf-hint {
  background: none;
  border: none;
  font-family: 'Space Grotesk', sans-serif;
  font-size: 12px;
  color: ${LAB.goldInk};
  text-decoration: underline;
  text-decoration-style: dotted;
  cursor: pointer;
}
`;

// ════════════════════════════════════════════════════════════════════════════
// RYTINA — ako sa papyrusová doska prestane čítať ako plochý obdĺžnik
// (24. 9. 2026)
// ────────────────────────────────────────────────────────────────────────────
// Matej: *„skús v blokoch urobiť rytiny, zvýraznenia, obrysy, ktoré vymodelujú
// a oživia obrazovku — chceme krásny zážitok z vyplnenia"* + *„vieš dať aj
// vedľa seba ikonku a text a nie nad seba"*.
//
// 🔑 RYTINA JE DVOJICA ČIAR, NIE JEDNA. Vyryté do kameňa vidíme tak, že horná
//    hrana drážky je v tieni a dolná odráža svetlo. Preto má každý vlys tmavý
//    1 px a pod ním svetlý 1 px — jedna šedá linka vyzerá ako čiara v tabulke,
//    nie ako zásah do plochy. To isté robí text: tmavý inkoust + svetlý spodný
//    okraj (text-shadow) = písmo vysekané DO papyrusu, nie položené NA ňom.
//
// 🔑 SVETLO IDE ZHORA. Všetky vrstvy nižšie ho držia: svetlý highlight na
//    hornej hrane, tieň na spodnej. Kto to obráti, dostane vypuklinu namiesto
//    priehlbiny — a plocha sa rozpadne na dva nezlučiteľné reliéfy.
//
// 🔒 TRI PRVKY, NIE TRIDSAŤ. `hf-carved` (doska), `hf-legend` (nadpis s vlysmi),
//    `hf-pick` (voľba: ikonka VEDĽA textu, vsadená do pečatnej jamky). Nový
//    tvar si vypýtaj — inak vznikne tretí spôsob, ako vyzerá to isté.
// ⚠️ Vkladá sa SAMOSTATNE (`FLOW_CARVE_CSS`), aby si ho mohla vziať aj
//    obrazovka v tmavom šate — krok 2 bledý šat nemá.
// ════════════════════════════════════════════════════════════════════════════
/**
 * 🔒 RÁM HEROGLYFU MÁ JEDNU VEĽKOSŤ PRE CELÝ VSTUP — LOCK 25. 9. 2026
 * ────────────────────────────────────────────────────────────────────────────
 * Matej: *„pozor na každej obrazovke kde je heroglyf ktorý tvoríme musí byť
 * totožný, nesmie sa meniť velkost je locknuta a uvedie sa tak aby to sedelo
 * všade"*.
 *
 * 🔴 ČO BOLO ZLE. Každá obrazovka si šírku rámu určovala sama a všetky štyri sa
 *    rozišli — merané 25. 9. na 1477×724: PODSTATA 406 px · PATRÓN 406 ·
 *    POVAHA 437 · MAJITEĽ 374, a na iPhone SE dokonca 253 / 287 / 287 / 189.
 *    Rám pritom nesie tú istú vec: heroglyf, ktorý sa práve tvorí. Pri prechode
 *    krokmi teda rástol a zmenšoval sa pod rukami.
 *
 * 🔑 AKO SA TO ČÍSLO URČILO. Dosky sú na všetkých krokoch rovnako široké
 *    (564 / 346 / 331 px), takže stačí JEDNA hodnota — a musí sa zmestiť na
 *    NAJPLNŠIU obrazovku, nie na najprázdnejšiu. Kto sa po jej zavedení
 *    nezmestí, zmenšuje OSTATNÝ obsah, nie rám (lock `PAGE_AIR`).
 *
 * ⚠️ Šírka sa vešia INLINE (\`style={{ width: 'var(--flow-glyph-w)' }}\`), lebo
 *    \`HeroglyphFrame\` si píše \`width: 100%\` inline a pravidlo z hárku by
 *    prehralo. Preto je to CSS premenná, nie trieda so šírkou.
 * ⚠️ Nová obrazovka s rámom berie \`.hf-glyph\` a TÚTO premennú. Vlastné percento
 *    sa nezakladá — presne tým vznikli štyri rôzne veľkosti.
 */
export const FLOW_GLYPH_CSS = `
.hf-glyph {
  /* 🔴 \`min()\`, NIE holé číslo. Pri 500 px okne (Matejova šírka) je doska
     širšia než rám na PC, takže samotné \`100%\` v mobilnom pravidle dalo rám
     412 px — teda VÄČŠÍ než na počítači. Lock hovorí „nesmie sa meniť", nie
     „nesmie byť menší": 356 je strop a pod ním sa rám zmestí do dosky.
   🔑 PREČO PRÁVE 356. Je to najväčšie číslo, pri ktorom má na Matejovom okne
      (1477×724) rezervu aj NAJPLNŠIA obrazovka — MAJITEĽ so štyrmi odpoveďami.
      Pri 380 mu ostávali 2 px, teda hodnota, ktorú zhodí jeden dlhší preklad. */
  --flow-glyph-w: min(356px, 100%);
  max-width: 100%; margin-inline: auto; display: block;
  /* Inkoust papyrusu, nie \`--foreground\` z tmavého šatu: rám kreslí
     \`currentColor\` a čierna by na bledej doske pôsobila ako tlač, nie rytina. */
  color: rgba(35, 22, 8, 0.88);
}
/* Na telefóne je doska užšia než strop, takže rám berie celú jej šírku —
   sťahovanie na percento by zrazilo symboly v malých slotoch na nečitateľné. */
/* Krátke okno (iPhone SE aj nízke PC): rám ustupuje ako JEDINÝ prvok, ktorý sa
   dá zmenšiť bez straty funkcie — ostatné sú polia a tlačidlá, do ktorých sa
   ťuká. Pod ~190 px prestanú byť symboly v malých slotoch čitateľné, takže toto
   je dno; keby sa obsah ešte nafúkol, ustúpi on. */
/* 🔴 TRI STUPNE PODĽA VÝŠKY OKNA, nie dva. Merané 25. 9.: pri 356 px mala
   obrazovka na okne vysokom 724 px pod doskou len 13 px — teda MENEJ než
   PAGE_AIR (24), takže si obsah bral rezervu od okraja. Matej to videl ako
   rozdiel oproti dielni, ktorá rámu dáva 1280×860 a tam sa to nestane.
   ⚠️ Je to stupnica podľa OKNA, nie podľa obrazovky — lock hovorí, že rám je
      na všetkých krokoch TOTOŽNÝ, nie že je všade rovnako veľký ako na 4K. */
@media (max-height: 820px) { .hf-glyph { --flow-glyph-w: min(300px, 100%); } }
@media (max-height: 700px) { .hf-glyph { --flow-glyph-w: min(260px, 100%); } }
@media (max-width: 559px) and (max-height: 700px) { .hf-glyph { --flow-glyph-w: min(230px, 100%); } }
/* Posledný stupeň — veľmi nízke okno (malý notebook s viacerými lištami).
   Pod ním sa už rám nezmenšuje: 200 px je hranica čitateľnosti malých slotov
   a obsah pod ňou radšej roluje, než by sa heroglyf stal škvrnou. */
@media (max-height: 640px) { .hf-glyph { --flow-glyph-w: min(200px, 100%); } }
`;

/**
 * VÝBER V CELOM VSTUPE = LAPISOVÉ PODSVIETENIE (26. 9. 2026).
 * Matej 26. 9.: *„výber musí byť podsvietený modrou"* (podstata) a *„výber patróna
 * nezabudni zosúladiť to podsvietenie s celým flow, kľudne môžeš trochu pridať na
 * intenzite"*. Jeden recept pre dlaždice podstaty a majiteľa, pilulky kategórií
 * a siluety patróna — tri kópie by sa rozišli pri prvej úprave.
 * Je to TINT s ožiarením, nie plná plocha: plná lapisová patrí jedinému CTA.
 */
export const FLOW_PICK_ON = `background:linear-gradient(180deg,#F4F8FE 0%,#D8E5F6 100%);border-color:${LAPIS.edge};color:${PICK_INK.lapis};`
  + `box-shadow:inset 0 0 0 1px rgba(22,48,122,0.45),0 0 0 3px rgba(38,97,156,0.22),0 0 18px rgba(38,97,156,0.40);`;

export const FLOW_CARVE_CSS = `
/* Doska: obvodová rytá linka tesne pod zlatým rámom. Je to VNÚTORNÁ obruba,
   nie druhý rám — preto leží 5 px vnútri a má polomer o ten istý kus menší. */
.hf-carved { position: relative; }
.hf-carved > .hf-carved-rim {
  content: '';
  position: absolute;
  inset: 5px;
  border-radius: 11px;
  pointer-events: none;
  border: 1px solid rgba(120, 86, 26, 0.22);
  box-shadow: inset 0 1px 0 rgba(255, 252, 240, 0.70), 0 1px 0 rgba(255, 252, 240, 0.55);
}

/* Nadpis úseku = text medzi dvoma vlysmi. Vlysy nesú oko od kraja ku kraju
   dosky, takže je vidno, že úsek má hranice — bez nich sú štyri otázky pod
   sebou jeden odstavec. */
.hf-legend {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  margin: 0;
  font-family: 'Cinzel', serif;
  font-weight: 700;
  font-size: 11px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: ${LAB.goldInk};
  text-shadow: 0 1px 0 rgba(255, 252, 240, 0.75);
  white-space: nowrap;
}
.hf-legend::before,
.hf-legend::after {
  content: '';
  flex: 1 1 auto;
  min-width: 12px;
  height: 2px;
  border-radius: 1px;
  background: linear-gradient(180deg,
    rgba(120, 86, 26, 0.34) 0 1px,
    rgba(255, 252, 240, 0.72) 1px 2px);
}

/* Voľba: ikonka VEDĽA textu (Matej 24. 9.), vsadená do pečatnej jamky.
   Nezvolená je vypuklá doska, zvolená sa prepne na lapisový tint — plná plocha
   patrí jedinému CTA obrazovky (brand lock), takže výber svieti okrajom a
   inkoustom, nie výplňou. */
.hf-pick {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  text-align: left;
  padding: 10px 12px;
  border-radius: 12px;
  cursor: pointer;
  background: linear-gradient(135deg, #FBF5E6 0%, #F2E2BD 100%);
  border: 1.5px solid rgba(179, 130, 45, 0.55);
  box-shadow: inset 0 1px 0 rgba(255, 252, 240, 0.85),
              inset 0 -2px 4px rgba(120, 86, 26, 0.12),
              0 1px 2px rgba(60, 40, 10, 0.10);
  transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.12s ease;
}
.hf-pick:hover { border-color: rgba(179, 130, 45, 0.85); }
.hf-pick:active { transform: scale(0.985); }
/* Jamka pod ikonkou — priehlbina v doske: tieň na hornej hrane, svetlo na
   spodnej. Ikonka v nej leží ako vsadená pečať. */
.hf-pick .well {
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 999px;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 50% 35%, #F7ECD2 0%, #E8D5AA 100%);
  box-shadow: inset 0 2px 3px rgba(90, 62, 14, 0.30),
              inset 0 -1px 0 rgba(255, 252, 240, 0.80),
              0 1px 0 rgba(255, 252, 240, 0.65);
}
.hf-pick .tx {
  min-width: 0;
  font-family: 'Cinzel', serif;
  font-weight: 700;
  font-size: 12px;
  letter-spacing: 0.06em;
  line-height: 1.2;
  text-transform: uppercase;
  color: ${LAB.inkSoft};
  text-shadow: 0 1px 0 rgba(255, 252, 240, 0.70);
}
.hf-pick.on {
  border-color: ${LAPIS.edge};
  background: linear-gradient(135deg, rgba(38, 97, 156, 0.17) 0%, rgba(38, 97, 156, 0.07) 100%);
  box-shadow: inset 0 0 0 1px rgba(38, 97, 156, 0.45),
              inset 0 1px 0 rgba(255, 252, 240, 0.55),
              0 2px 8px rgba(20, 50, 90, 0.18);
}
.hf-pick.on .tx { color: ${PICK_INK.lapis}; text-shadow: 0 1px 0 rgba(255, 252, 240, 0.55); }
.hf-pick.on .well {
  background: radial-gradient(circle at 50% 35%, #EAF1FA 0%, #CFDCEF 100%);
  box-shadow: inset 0 2px 3px rgba(20, 50, 90, 0.28),
              inset 0 -1px 0 rgba(255, 255, 255, 0.85),
              0 1px 0 rgba(255, 252, 240, 0.65);
}

/* ── 🟨 ZLATÁ POLOHA DLAŽDICE — \`.hf-pick.is-gold\` (25. 9. 2026) ───────────
   🔑 PRESUNUTÉ Z \`ESSENCE_CSS\`, nie napísané znovu. Recept vznikol 24. 9. na
      PODSTATE a 25. 9. si ho Matej vypýtal aj pre otázku „žije tvoj pes?"
      (*„v mene psa by som dal status či žije do zlatých tlačítok ako pri
      podstate"*). Druhá kópia tej istej dlaždice = dva vzhľady tej istej veci.

   Pôvodné odôvodnenie (Matej 24. 9., piate kolo): *„tie CTA tlačítka skúsme
   upgradovať na gold… lebo teraz sú aj chipy aj výber tlačítok rovnaké — fádne
   a ten istý štýl obrysový"*, a po ukážke odliatku (zlatý RÁM, papyrusová
   doska): *„nepáči sa mi to daj tlačítka zlaté fillom nie toto"*. Odliatok teda
   padol, platí PLNÁ výplň.

   🔴 **JE TO VEDOMÁ ODCHÝLKA OD BRAND LOCKU, nie prehliadnutie.** Lock hovorí
   dve veci, ktoré to porušuje: *„ZLATO = konštrukcia a poloha, LAPIS = moja
   voľba a akcia"* a *„hlavná akcia na bledom je stále LAPIS"*. Matej to rozhodol
   s oboma vetami pred sebou — dostal na výber štyri cesty vrátane tej, ktorá
   lock neohýba.
   ⚠️ Kým to niekto neprenesie do \`plany/locky/brand.md\`, je toto jediné miesto,
   kde je tá výnimka zapísaná — a bez nej to pri revízii vyzerá ako chyba.
   ⚠️ Recept sa NEOPISUJE: \`BRAND_GOLD_BTN\` (rampa #C99A3F→#A3782B, rám #8C6014,
   TMAVÝ inkoust). Svetlá zlato-oranžová \`GOLD_BTN\` sem NEPATRÍ — je svetlejšia
   než papyrus, svieti ako lampa a patrí AINUBISOVI.
   ⚠️ MUSÍ STÁŤ ZA pravidlami \`.hf-pick.on\` — inkoust a jamka sa inak prebijú
   poradím, nie zámerom. */
.hf-pick.is-gold {
  border-radius: ${PACK_R.tile}px;
  background: ${BRAND_GOLD_BTN.grad};
  border: 1px solid ${BRAND_GOLD_BTN.edge};
  /* Hlbší z dvoch tieňov už v POKOJI — dlaždica je plocha, nie malé tlačidlo,
     a plytký odliatok sa na nej stratil. */
  box-shadow: ${BRAND_GOLD_BTN.glowHover};
}
.hf-pick.is-gold:hover {
  background: ${BRAND_GOLD_BTN.gradHover};
  box-shadow: ${BRAND_GOLD_BTN.glowHover};
}
/* Inkoust je TMAVÝ (lock): krémové písmo má na brandovej zlatej kontrast pod 3:1. */
.hf-pick.is-gold .tx,
.hf-pick.is-gold.on .tx {
  color: ${BRAND_GOLD_BTN.ink};
  text-shadow: 0 1px 0 rgba(255, 252, 240, 0.28);
}
/* Jamka pod ikonkou ostáva PAPYRUSOVÁ — na zlate je z nej pečať, a je to jediné
   miesto, kde sa symbol číta rovnako ako v ráme heroglyfu nad ním. */
.hf-pick.is-gold .well,
.hf-pick.is-gold.on .well {
  background: radial-gradient(circle at 50% 35%, #FBF5E6 0%, #EBD9AE 100%);
  box-shadow: inset 0 2px 3px rgba(90, 62, 14, 0.30),
              inset 0 -1px 0 rgba(255, 252, 240, 0.80),
              0 1px 0 rgba(255, 252, 240, 0.65);
}
/* VYBRANÁ: zlato ostáva, voľbu nesie LAPISOVÝ LEM — plná lapisová výplň by na
   jednej obrazovke postavila dve plné plochy proti sebe a otázka by sa stratila. */
.hf-pick.is-gold.on {
  border-color: ${LAPIS.edge};
  box-shadow: inset 0 0 0 2px ${LAPIS.edge}, ${BRAND_GOLD_BTN.glowHover};
}

/* ── BLEDÁ POLOHA DLAŽDICE — \`.hf-pick.is-pale\` (26. 9. 2026) ─────────────
   Matej 26. 9. ~15:00 na podstate: *„hlavné možnosti budú bledou, ale tieňom,
   aby boli dostatočne viditeľné a pekné, ich výber musí byť podsvietený modrou"*
   — a zlatú plnú farbu dostali CHIPY tém. Novší pokyn prebíja ranné *„voľby sú
   zlaté, lebo hlavné CTA je modré"* (24.–25. 9., viď \`.is-gold\` vyššie).
   Od 26. 9. ~16:15 ju má aj krok MENO (Matej: *„tieto zlaté tlačítka majú byť
   bledé"*) — \`.is-gold\` tým nemá volajúceho, ostáva len ako záznam. */
.hf-pick.is-pale {
  border-radius: ${PACK_R.tile}px;
  background: linear-gradient(180deg, #FFFDF7 0%, #F5E9CC 100%);
  border: 1px solid rgba(179, 130, 45, 0.38);
  box-shadow: 0 6px 16px -6px rgba(90, 62, 16, 0.38),
              0 1px 2px rgba(60, 40, 10, 0.12),
              inset 0 1px 0 rgba(255, 255, 255, 0.90);
}
.hf-pick.is-pale:hover { border-color: rgba(179, 130, 45, 0.70); }
.hf-pick.is-pale.on { ${FLOW_PICK_ON} }
`;

// Vložený RAZ do dokumentu (`lib/styleOnce.ts`), obrazovky si ho len zapnú cez `useSheets` / `<Sheets>`.
export const SHEET_STAGE = sheet('stage', SHEET_RANK.stage, FLOW_STAGE_CSS);
export const SHEET_PALE = sheet('pale', SHEET_RANK.pale, FLOW_PALE_CSS);
export const SHEET_GLYPH = sheet('glyph', SHEET_RANK.glyph, FLOW_GLYPH_CSS);
export const SHEET_CARVE = sheet('carve', SHEET_RANK.carve, FLOW_CARVE_CSS);
