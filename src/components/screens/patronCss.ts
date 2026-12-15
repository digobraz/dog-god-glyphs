// PATRON_CSS vytiahnuté z PatronScreen.tsx (15. 12. 2026): Vstup (OnboardFlow) potrebuje len tieto štýly,
// ale importom z PatronScreen si ťahal celú obrazovku patróna (písmená, zverokruh, ruky, breeds.json) — ~250 kB JS navyše
// na štarte onboardingu. Text CSS je nezmenený, PatronScreen ho re-exportuje.
import { sheet, SHEET_RANK } from '@/lib/styleOnce';
import { FLOW_PICK_ON, FLOW_TITLE } from '@/components/screens/flowPaleSkin';
import { LAPIS, pickTintCSS, PICK_INK } from '@/components/pack/navGoldSkin';
import { PACK_R, BRAND_GOLD_BTN } from '@/components/pack/packTheme';
import { LAB } from '@/lib/labTheme';

// Červená pre chýbajúci údaj, ten istý odtieň ako DOG ID pod 100 % (.dogblk-fill).
const NEED_RED = '#B25640';

export const PATRON_CSS = `
/* Bublina: stupeň písma viazaný na ŠÍRKU BUBLINY (cqw), nie na okno — inak
   nadpis pri zmene šírky ticho pretečie. Tá istá dvojica hodnôt ako PODSTATA,
   aby dva susedné kroky mali to isté písmo. */
.pt-speak { container-type: inline-size; margin-bottom: 8px; }
/* ⚠️ DOLNÁ HRANICA JE 18, NIE 16 (Matej 24. 9.: *„na mobile môžme zväčšiť prvý blok
   aj foto aj písmo"*). Na telefóne má bublina ~302 px, takže 4,6cqw dá 13,9 a clamp
   spadne na spodnú hranicu — tá je teda JEDINÉ číslo, ktoré na mobile platí.
   Na PC sa nemení nič: 4,6cqw je tam nad 20 a clamp drží strop. */
.pt-stack .hf-plate { gap: 10px; }

/* ── PLEMENO ──────────────────────────────────────────────────────────────
   Riadok sa zalamuje SÁM (\`flex-wrap\`): na doske širokej 520 px stoja dve polia
   aj pilulka v jednom rade (180 + 180 + ~112), na 302 px sa druhé pole zalomí
   pod prvé. Žiadny \`@media\` — zalomenie určuje miesto, nie šírka okna. */
.pt-breedrow { display: flex; flex-wrap: wrap; gap: 8px; width: 100%; }
/* ── POPUP S PLEMENOM (28. 9. 2026) ──────────────────────────────────────────
   V doske ostala pilulka pod rámom; ťuk otvorí popup nad oknom (FlowModal,
   ten istý ako (i) na MAJITEĽOVI a členstvo v pokladni). */
.pt-breedchip {
  align-self: center; display: inline-flex; align-items: center; gap: 8px;
  max-width: 100%; height: 32px; padding: 0 14px; cursor: pointer;
  border-radius: ${PACK_R.pill}px; border: 1.5px solid ${BRAND_GOLD_BTN.edge};
  background: #FFFDF7; color: ${LAB.ink};
  font-family: 'Space Grotesk', sans-serif; font-size: 14px;
}
.pt-need { display: block; margin: 0 auto 8px; padding: 0; border: 0; background: none; font: 600 12px 'Space Grotesk', sans-serif; color: ${NEED_RED}; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
/* Povinné pole: štítok v pilulke, pri chýbajúcom plemene (po výbere patróna) červený lem. */
.pt-breedchip .req { flex: none; font: 600 10px 'Space Grotesk', sans-serif; letter-spacing: .02em; color: ${NEED_RED}; padding: 2px 6px; border-radius: ${PACK_R.pill}px; border: 1px solid ${NEED_RED}; }
.pt-breedchip.is-need { border-color: ${NEED_RED}; box-shadow: 0 0 0 3px rgba(178, 86, 64, .18); }
.pt-breedchip.is-shake { animation: pt-shake .45s ease-in-out; }
@keyframes pt-shake { 0%, 100% { transform: translateX(0); } 20% { transform: translateX(-6px); } 40% { transform: translateX(6px); } 60% { transform: translateX(-4px); } 80% { transform: translateX(4px); } }
@media (prefers-reduced-motion: reduce) { .pt-breedchip.is-shake { animation: none; } }
.pt-breedchip .tx { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pt-breedchip .ic { flex: none; color: ${LAB.inkMuted}; }
.pt-breedchip .ok { flex: none; color: #2E5C3B; }
.pt-breedchip.is-set { border-color: ${LAPIS.edge}; background: linear-gradient(${LAPIS.fill}, ${LAPIS.fill}), #FFFDF7; }
.pt-pop-note b { font-weight: 600; }
.pt-pop-h {
  margin: 0; text-align: center; text-wrap: balance;
  font-family: 'Cinzel', serif; font-weight: 700; font-size: ${FLOW_TITLE}; line-height: 1.25;
  letter-spacing: 0.02em; color: ${LAB.goldInk};
}
.pt-pop-note {
  margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: 14px; line-height: 1.45;
  color: ${LAB.inkBody};
}
.pt-breedpanel .hf-cta { flex: 0 0 auto; }
/* PLEMENO B (14. 12. 2026): s klávesnicou panel klesne tesne nad ňu (--pt-kb meria PatronScreen), poznámka
   a Hotovo idú preč (Hotovo má klávesnica). Výsledky sa otvárajú nad poľom (BreedField). */
html.pt-kb .fm-root:has(.pt-breedpanel) { align-items: flex-end; padding-bottom: calc(var(--pt-kb, 0px) + 8px); }
html.pt-kb .pt-breedpanel :is(.pt-pop-note) { display: none; }
html.pt-kb .pt-breedpanel > .hf-cta { display: none; }
/* ⚠️ ZÁKLAD 150, NIE 180 px. Pri 180 sa na iPhone SE (375 px, doska 287) nezmestilo
   do riadka ani JEDNO pole s pilulkou (180 + 8 + 112 = 300) a riadok mal 88 px
   ešte pred zapnutím kríženca — teda obrazovka bola o 48 px vyššia zbytočne.
   Merané 24. 9. 2026: pri 150 stojí pole s pilulkou na SE v jednom rade (258 z 287)
   a na doske 520 px sa do jedného radu vojdú OBE polia aj pilulka. */
.pt-fieldwrap { flex: 1 1 150px; min-width: 0; position: relative; }
/* Pole je BIELE — jediná plocha, ktorá pýta zásah (ten istý dôvod aj recept ako
   \`.hf-field\`: papyrus na papyruse sa v doske stratí). Výška 40 = výška pilulky
   vedľa neho, aby riadok nemal dve rôzne vysoké veci. */
.pt-field {
  display: flex; align-items: center; gap: 8px; height: 40px;
  border-radius: ${PACK_R.tile}px; padding: 0 12px;
  background: #FFFDF7; border: 2px solid rgba(179, 130, 45, 0.55);
  transition: border-color .18s, box-shadow .18s, background .18s;
}
.pt-field:focus-within { border-color: ${LAPIS.edge}; box-shadow: 0 0 0 3px ${LAPIS.halo}; }
/* Potvrdené plemeno: lapisový tint NAD bielou, nie namiesto nej — samotný
   \`LAPIS.fill\` je priehľadný a zlatá doska by cez neho zošedivela. */
.pt-field.is-set {
  border-color: ${LAPIS.edge};
  background: linear-gradient(${LAPIS.fill}, ${LAPIS.fill}), #FFFDF7;
}
.pt-field input {
  flex: 1; min-width: 0; border: none; background: none; outline: none;
  font-family: 'Space Grotesk', sans-serif; font-size: 14px; color: ${LAB.ink};
}
/* 16 px na telefóne, inak si iOS pri zaostrení priblíži celú stránku a z kroku
   sa stane výrez. Je to jediné miesto, kde sa stupeň líši podľa šírky. */
@media (max-width: 559px) { .pt-field input { font-size: 16px; } }
.pt-field input::placeholder { color: ${LAB.inkMuted}; }
.pt-field .ic { flex: none; color: ${LAB.inkMuted}; }
.pt-field .ok { flex: none; color: #2E5C3B; }
.pt-hint {
  margin: 4px 2px 0; font-family: 'Space Grotesk', sans-serif; font-size: 12px;
  line-height: 1.35; color: ${LAB.inkSoft};
}

/* Kríženec = pilulka, nie dlaždica. Nevybraná je papyrus, vybraná lapisový TINT
   (lock 26. 8.: plná farebná plocha patrí jedinému CTA obrazovky). */
.pt-mix {
  flex: 0 0 auto; height: 40px; padding: 0 14px; border-radius: ${PACK_R.pill}px;
  cursor: pointer; white-space: nowrap;
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 12px;
  letter-spacing: 0.08em; text-transform: uppercase;
  color: ${LAB.inkSoft}; text-shadow: 0 1px 0 rgba(255, 252, 240, 0.70);
  background: linear-gradient(135deg, #FBF5E6 0%, #F2E2BD 100%);
  border: 1.5px solid rgba(179, 130, 45, 0.55);
  box-shadow: inset 0 1px 0 rgba(255, 252, 240, 0.85), 0 1px 2px rgba(60, 40, 10, 0.10);
  transition: border-color .16s, box-shadow .16s, background .16s, color .16s;
}
.pt-mix:hover { border-color: rgba(179, 130, 45, 0.85); }
.pt-mix.on { ${pickTintCSS(LAPIS.edge, PICK_INK.lapis)} }
/* Na najužších telefónoch ustupuje VÝPLŇ pilulky, nie stupeň písma — slovo
   KRÍŽENEC musí ostať čitateľné rovnako ako na PC. */
@media (max-width: 559px) { .pt-mix { padding: 0 11px; letter-spacing: 0.06em; } }

/* Ponuka plemien — portál do \`<body>\`, poloha z komponentu (meria
   \`visualViewport\`). Papyrusová karta so zlatým rámom, ten istý materiál ako
   ponuka krajín (\`.hf-cpick-menu\`). */
.pt-menu {
  position: fixed; z-index: 2100; overflow-y: auto; padding: 5px;
  display: flex; flex-direction: column; gap: 2px;
  background: linear-gradient(135deg, #FBF5E6 0%, #F2E2BD 100%);
  border: 1.5px solid ${LAB.goldSolid}; border-radius: ${PACK_R.tile}px;
  box-shadow: 0 12px 30px rgba(60, 40, 10, .28);
}
.pt-menu button {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  width: 100%; text-align: left; padding: 8px 9px; border: none; border-radius: 8px;
  background: none; cursor: pointer;
  font-family: 'Space Grotesk', sans-serif; font-size: 14px; color: ${LAB.ink};
}
.pt-menu button:hover { background: rgba(201, 154, 63, .16); }
.pt-menu button .nm { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pt-menu button img { flex: none; width: 24px; height: 24px; object-fit: contain; opacity: .9; }
/* „Zapísať …" — riadok v toku pod poľom, nie nad obsahom (18. 10. 2026). Materiál
   ponuky, ale bez tieňa (neleží NAD doskou) a s zalomením namiesto trojbodky. */
.pt-own {
  display: block; width: 100%; margin-top: 4px; padding: 8px 12px; text-align: left; cursor: pointer;
  background: linear-gradient(135deg, #FBF5E6 0%, #F2E2BD 100%);
  border: 1.5px solid ${LAB.goldSolid}; border-radius: ${PACK_R.tile}px;
  font-family: 'Space Grotesk', sans-serif; font-size: 14px; line-height: 1.35; color: ${LAB.ink};
  overflow-wrap: anywhere;
}
.pt-own:hover { background: rgba(201, 154, 63, .16); }

/* ── RÁM ──────────────────────────────────────────────────────────────────
   Tá istá šírka ako na PODSTATE: 78 % od 560 px, 100 % pod tým. Na telefóne je
   doska sama úzka a sťahovanie na 78 % zrazilo symboly v malých slotoch na
   nečitateľné (merané 24. 9.: 63 px výšky proti 80 px na LIVE).
   ⚠️ Číslo je premenná, lebo šírku zapisuje INLINE \`style\` na komponente. */
/* 🔒 Šírku rámu určuje LOCK \`FLOW_GLYPH_CSS\` (\`--flow-glyph-w\`), nie táto
   obrazovka — na každom kroku musí byť heroglyf rovnako veľký (Matej 25. 9.).
   Vlastné percento sa sem NEVRACIA; keď sa obsah nezmestí, ustúpi obsah. */

/* ── VODOROVNÉ RADY ───────────────────────────────────────────────────────
   🔑 PRESUNUTÉ 25. 9. 2026 DO \`flowScroller.tsx\` (\`.hf-scroll\` / \`.hf-srow\` /
      \`.hf-snav\`) — ten istý rad dostala aj POVAHA a dve kópie merania a šípok by
      sa raz rozišli. Text pravidiel je nezmenený, len sa presťahoval.
   ⚠️ Geometria dlaždíc (\`.pt-cats\`, \`.pt-sils\`) ostáva TU: to je vec obsahu
      tejto obrazovky, nie ovládača. */

/* ── KATEGÓRIA = ZLATÁ, SILUETA = LAPIS (Matej 24. 9.) ────────────────────
   *„chipy by som nedával modré, ale možno nejak odlíšil farebne od spodných
   blokov, nech to nie je jednotvárne"* — a to je presne to, čo predpisuje brand
   lock: **ZLATO = konštrukcia a poloha** („kde som", menovite *aktívna pilulka*)
   · **LAPIS = moja voľba a akcia** („čo urobím").
   🔑 Kategória hovorí, ktorú POLICU mám otvorenú — nič si ňou nevyberám, patrón
      sa ňou nemení. Silueta POD ňou je odpoveď, ktorá ide do heroglyfu. Dva rady
      nad sebou tak prestali byť dvakrát to isté modré.
   ⚠️ Pilulka KRÍŽENEC ostáva LAPISOVÁ zámerne — to je voľba, nie poloha. */
.pt-chip {
  flex: 0 0 auto; height: 28px; padding: 0 11px; border-radius: ${PACK_R.pill}px;
  cursor: pointer; white-space: nowrap;
  font-family: 'Cinzel', serif; font-weight: 700; font-size: 12px;
  letter-spacing: 0.06em;
  color: ${LAB.inkSoft}; text-shadow: 0 1px 0 rgba(255, 252, 240, 0.70);
  background: rgba(255, 253, 247, 0.55);
  border: 1.5px solid rgba(179, 130, 45, 0.55);
  transition: border-color .16s, background .16s, color .16s, box-shadow .16s;
}
.pt-chip:hover { border-color: rgba(179, 130, 45, 0.85); }
/* 26. 9. 2026: vybraná kategória = spoločné lapisové podsvietenie vstupu
   (Matej: *„výber patróna nezabudni zosúladiť to podsvietenie s celým flow,
   kľudne môžeš trochu pridať na intenzite"*). Predtým plná zlatá. */
.pt-chip.on { ${FLOW_PICK_ON} }

/* Návod k výberu — najtichší riadok obrazovky. Menší než popisky v doske a bez
   rozstrelenia: je to poznámka pod čiarou, nie druhý nadpis. */
.pt-hintline { font-size: 12px; margin-top: -2px; }

/* ── SILUETA ──────────────────────────────────────────────────────────────
   🔴 DLAŽDICA JE \`.hf-pick\` — mení sa LEN GEOMETRIA. Materiál (papyrusový
      gradient, vypuklá hrana, lapisový tint pri výbere) sa neopisuje, inak by
      voľba na tejto obrazovke vyzerala inak než voľba na PODSTATE.
   ⚠️ NEDOSTÁVA PLNÚ ZLATÚ VÝPLŇ, akú Matej 24. 9. vybral pre dlaždice PODSTATY
      (\`.es-picks .hf-pick\` = \`BRAND_GOLD_BTN\`). Tam sú dve až tri dlaždice a
      zlato ich odlíšilo od chipov nad nimi; tu ich je v rade 6–11 a plná zlatá
      by z radu urobila zlatý pás, v ktorom čierna kresba patróna prestane byť
      tým, na čo sa oko pozerá. Kresba je tu odpoveď, nie ozdoba.
      🚩 Je to jediné miesto, kde som jeho rozhodnutie z predchádzajúceho kroku
         NEPRENIESOL — čaká na jeho slovo. */
.pt-sil {
  flex: 0 0 auto; width: 68px; height: 68px; padding: 0;
  justify-content: center; border-radius: ${PACK_R.tile}px;
}
.pt-sil img { width: 48px; height: 48px; object-fit: contain; }
/* 26. 9. 2026: silueta nesie bledú polohu \`.is-pale\` a výber \`FLOW_PICK_ON\` —
   tá istá dlaždica ako na podstate (Matej: *„zosúladiť to podsvietenie s celým
   flow"*). Tým padá 🚩 vyššie: podstata už zlatá nie je. */
/* ── ZAMKNUTÉ CTA NESIE MATERIÁL, NIE PRIESVITNOSŤ ────────────────────────
   🔴 \`.hf-cta:disabled\` má \`opacity: .4\` — a 40 % lapisu je na papyruse ŠEDÁ
      PLOCHA cez celú šírku dosky. Presne to Matej zamietol 31. 8. 2026 na
      siluete (*„šedé tlačítko a tieň presvitá"*) a kvôli tomu má prezliekacia
      vrstva \`flowRedress.tsx\` vlastné pravidlo pre staré obrazovky. Nová
      obrazovka ho nededí (to pravidlo visí na \`.dark-bg\`), takže si ho berie
      sama — ten istý recept: plochý papyrus, tlmený inkoust, žiadny tieň.
      Tvar ostáva, takže je vidno, čo pribudne, keď patrón pribudne. */
/* ⚠️ 27. 9. 2026: pravidlo zaniklo — neaktívne CTA má vzhľad z E-MAILU, drží ho .hf-cta:disabled vo flowPaleSkin. */
/* ── KRÁTKE OKNO: USTUPUJE OBSAH, NIE REZERVA ─────────────────────────────
   Lock \`PAGE_AIR\`: *kto sa nezmestí, ZMENŠÍ OBSAH — nie vzduch od okraja.*
   Po zväčšení prvého bloku (24. 9.) pretekala jediná zostava: **iPhone SE
   (375×667) so zapnutým krížencom** — o 29 px. Ustupujú preto tri najmenej
   dôležité miery naraz: rozstupy v doske, dlaždica siluety a výška polí.
   ⚠️ Hektor sa NEZMENŠUJE — je to prvé, čo Matej na mobile zväčšoval.
   ⚠️ Nie je to stupňovanie „podľa výšky okna" v zmysle, aký zamietol na
      PODSTATE (tam sa obrazovka menila PRI ODPOVEDANÍ). Tu je to jedna pevná
      poloha pre nízke okná a v nej sa už nič nehýbe. */
@media (max-height: 700px) {
  .pt-stack .hf-plate { gap: 8px; }
  /* ⚠️ SILUETA TU NIE JE, hoci tu do 24. 9. večera stála (54/38). Bolo to MŔTVE
     pravidlo: mobilný blok nižšie má rovnakú špecificitu a stojí ZA týmto, takže
     na iPhone SE (375×667 — spĺňa obe podmienky) vyhrával on. Zmenšenie siluety
     na krátkom okne rieši až spoločná podmienka na konci hárku. */
  .pt-field, .pt-mix { height: 36px; }
  .pt-chip { height: 26px; }
  /* Tlačidlo ustupuje ako POSLEDNÉ a len o 4 px — musí ostať zjavne tlačidlom.
     Rám heroglyfu neustupuje vôbec: pod 78 % sa symboly v malých slotoch
     zlievajú (premerané 24. 9. na 390 px), a to je celý zmysel tejto obrazovky. */
  .pt-stack .hf-cta { height: 36px; }
  /* Posledné 4 px: medzera medzi bublinou a doskou. Nula by ich zlepila. */
  .pt-speak { margin-bottom: 4px; }
}
/* Kresby patrónov sú ČIERNE (kánon počas života psa, DOGMA 8.3) a na papyruse
   ostávajú čierne — žiadny filter. */
/* ── 📱 NA TELEFÓNE SÚ SILUETY VÄČŠIE A JE ICH V ZÁBERE MENEJ ──────────────
   Matej 24. 9. 2026: *„na mobile to má rezervy = zväčši siluety psov, kľudne
   môžu byť len 5 viditeľných, nie ako teraz 6; hore aj dolu je dostatok
   priestoru = využime ho"*.
   🔑 ČÍSLO NIE JE ODHAD. Matej pozerá rám 500 px (dielňa aj jeho okno): doska
      v ňom má 412 px, takže PÄŤ dlaždíc s rozstupom 8 vyjde na
      (412 − 4×8) / 5 = **76 px**. Pri 62 ich tam bolo presne šesť — to, čo videl.
   🔑 REZERVU MINIEME NA KRESBU, nie na vzduch: dlaždica rastie 62 → 76 a kresba
      44 → 56, takže silueta psa je o štvrtinu väčšia. Rad tým vyrastie o 14 px;
      na 390×844 ostáva vzduch okolo 110 px na každej strane.
   ⚠️ Na 390 px je v zábere ~3,5 dlaždice. Je to Matejova voľba (*„kľudne môžu
      byť len 5"*) a odrezaná dlaždica na okraji je zároveň to jediné, čo na
      dotyku hovorí „rad pokračuje" — šípky sú tam skryté. */
@media (max-width: 559px) {
  .pt-sil { width: 80px; height: 80px; }
  /* Kresba zaberá 75 % dlaždice (na PC 70 %) — Matej pýtal väčšie SILUETY, nie
     väčšie rámčeky, a osem pixelov vzduchu okolo kresby na to stačí. */
  .pt-sil img { width: 60px; height: 60px; }
}
/* 🔴 KRÁTKE OKNO + TELEFÓN NARAZ — a MUSÍ to stáť AŽ TU. Obe podmienky majú
   rovnakú špecificitu, takže rozhoduje poradie; keď to pravidlo stálo vyššie,
   iPhone SE si bral mobilnú veľkosť a zmenšenie sa ticho nedialo.
   66 px je strop, ktorý sa na SE ešte zmestí aj so zapnutým krížencom
   (premerané: vzduch ostáva nad 16 px, teda nad dnom \`PAGE_AIR\`). */
@media (max-width: 559px) and (max-height: 700px) {
  .pt-sil { width: 70px; height: 70px; }
  .pt-sil img { width: 52px; height: 52px; }
}
/* 🔴 3. 10. 2026 — VEĽMI nízke okno (< 600): iPhone SE v Safari s lištami
   = 375×553, PATRÓN pretekal o 26 px a spodná hrana dosky sedela pod okrajom.
   Hektor ustúpi sám (\`useSpeakMedal\` → 60), zvyšok berie dlaždica siluety
   a rozstupy — rám heroglyfu ostáva (pozri vyššie, prečo). */
@media (max-height: 600px) {
  .pt-stack .hf-plate { gap: 6px; }
  .pt-sil { width: 60px; height: 60px; }
  .pt-sil img { width: 44px; height: 44px; }
}

/* ── 📱 VYSOKÝ TELEFÓN — pravidlo ZANIKLO 28. 9. 2026 ─────────────────────────
   25. 9. tu rástol vzduch v blokoch od výšky 701 px (padding 32, medzery 16).
   Merané bolo len na 390×844; na 390×740 (telefón s lištou prehliadača) tým
   obrazovka pretiekla o 72 px a CTA zmizlo pod okrajom. Matej 28. 9.: *„horná
   časť 2. bloku kde je meno je tu zbytočne vysoká — premeraj výšky na každej
   obrazovke a zjednoť ich na také ako sú pri essence"*. Novší pokyn prebil
   „daj na 85 %" z 25. 9.; bloky majú odteraz rozmery PODSTATY. */
`;

// Vložený RAZ do dokumentu (`lib/styleOnce.ts`), obrazovky si ho len zapnú cez `useSheets` / `<Sheets>`.
export const SHEET_PATRON = sheet('patron', SHEET_RANK.patron, PATRON_CSS);
