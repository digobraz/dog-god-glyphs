import { useDogyptStore } from '@/store/dogyptStore';
import { initialLetter } from '@/lib/initialLetter';

// Dog gender assets
import dogKingSvg from '@/assets/gender/GENDER-MALE.svg';
import dogQueenSvg from '@/assets/gender/GENDER-FEMALE.svg';

// Dog fate assets
import fateRaisedSvg from '@/assets/fate/FATE-RAISED.svg';
import fateRescuedSvg from '@/assets/fate/FATE-RESCUED.svg';

// Dog bloodline assets
import bloodlineAristocratImg from '@/assets/bloodline/BLOODLINE-ARISTOCRAT.svg';
import bloodlineMuttImg from '@/assets/bloodline/BLOODLINE-MUTT.svg';

// Dog colour assets
import colourBrightSvg from '@/assets/colour/COLOUR-BRIGHT.svg';
import colourDarkSvg from '@/assets/colour/COLOUR-DARK.svg';
import colourMixSvg from '@/assets/colour/COLOUR-MIX.svg';

// Owner gender assets
import manSvg from '@/assets/gender/OWNER_GENDER-MAN.svg';
import womanSvg from '@/assets/gender/OWNER_GENDER-WOMAN.svg';

// Zodiac assets
import ariesSvg from '@/assets/zodiac/ZODIAC-ARIES.svg';
import taurusSvg from '@/assets/zodiac/ZODIAC-TAURUS.svg';
import geminiSvg from '@/assets/zodiac/ZODIAC-GEMINI.svg';
import cancerSvg from '@/assets/zodiac/ZODIAC-CANCER.svg';
import leoSvg from '@/assets/zodiac/ZODIAC-LEO.svg';
import virgoSvg from '@/assets/zodiac/ZODIAC-VIRGO.svg';
import libraSvg from '@/assets/zodiac/ZODIAC-LIBRA.svg';
import scorpioSvg from '@/assets/zodiac/ZODIAC-SCORPIO.svg';
import sagittariusSvg from '@/assets/zodiac/ZODIAC-SAGITTARIUS.svg';
import capricornSvg from '@/assets/zodiac/ZODIAC-CAPRICORN.svg';
import aquariusSvg from '@/assets/zodiac/ZODIAC-AQUARIUS.svg';
import piscesSvg from '@/assets/zodiac/ZODIAC-PISCES.svg';

// Chinese zodiac assets
import chineseSnakeSvg from '@/assets/chinese/CHINESE_SIGN-SNAKE.svg';
import chineseDogSvg from '@/assets/chinese/CHINESE_SIGN-DOG.svg';
import chineseTigerSvg from '@/assets/chinese/CHINESE_SIGN-TIGER.svg';
import chineseHornSvg from '@/assets/chinese/CHINESE_SIGN-HORN.svg';
import chineseDragonSvg from '@/assets/chinese/CHINESE_SIGN-DRAGON.svg';
import chineseRoasterSvg from '@/assets/chinese/CHINESE_SIGN-ROASTER.svg';
import chinesePigSvg from '@/assets/chinese/CHINESE_SIGN-PIG.svg';
import chineseHorseSvg from '@/assets/chinese/CHINESE_SIGN-HORSE.svg';
import chineseRatSvg from '@/assets/chinese/CHINESE_SIGN-RAT.svg';
import chineseRabbitSvg from '@/assets/chinese/CHINESE_SIGN-RABBIT.svg';
import chineseApeSvg from '@/assets/chinese/CHINESE_SIGN-APE.svg';
import chineseGoatSvg from '@/assets/chinese/CHINESE_SIGN-GOAT.svg';

// Letter assets
import letterA from '@/assets/letters/NAME_-A.svg';
import letterB from '@/assets/letters/NAME_-B.svg';
import letterC from '@/assets/letters/NAME_-C.svg';
import letterD from '@/assets/letters/NAME_-D.svg';
import letterE from '@/assets/letters/NAME_-E.svg';
import letterF from '@/assets/letters/NAME_-F.svg';
import letterG from '@/assets/letters/NAME_-G.svg';
import letterH from '@/assets/letters/NAME_-H.svg';
import letterI from '@/assets/letters/NAME_-I.svg';
import letterJ from '@/assets/letters/NAME_-J.svg';
import letterK from '@/assets/letters/NAME_-K.svg';
import letterL from '@/assets/letters/NAME_-L.svg';
import letterM from '@/assets/letters/NAME_-M.svg';
import letterN from '@/assets/letters/NAME_-N.svg';
import letterO from '@/assets/letters/NAME_-O.svg';
import letterP from '@/assets/letters/NAME_-P.svg';
import letterQ from '@/assets/letters/NAME-Q.svg';
import letterR from '@/assets/letters/NAME_-R.svg';
import letterS from '@/assets/letters/NAME-S.svg';
import letterT from '@/assets/letters/NAME-T.svg';
import letterU from '@/assets/letters/NAME-U.svg';
import letterV from '@/assets/letters/NAME-V.svg';
import letterW from '@/assets/letters/NAME-W.svg';
import letterX from '@/assets/letters/NAME-X.svg';
import letterY from '@/assets/letters/NAME-Y.svg';
import letterZ from '@/assets/letters/NAME-Z.svg';

// Number assets
import { RankingSlot } from '@/components/RankingSlot';

export const genderMap: Record<string, string> = { man: manSvg, woman: womanSvg };
const dogGenderMap: Record<string, string> = { king: dogKingSvg, queen: dogQueenSvg };
const dogFateMap: Record<string, string> = { raised: fateRaisedSvg, rescued: fateRescuedSvg };
const dogColourMap: Record<string, string> = { bright: colourBrightSvg, dark: colourDarkSvg, mix: colourMixSvg };
const dogBloodlineMap: Record<string, string> = { aristocrat: bloodlineAristocratImg, mutt: bloodlineMuttImg };

// Dog shape assets - explicit map matching DogShapeScreen values
import shapeChiuaua from '@/assets/shapes/SIZE-CHIUAUA_1.svg';
import shapeYork from '@/assets/shapes/SIZE-YORK_2.svg';
import shapeBichon from '@/assets/shapes/SIZE-BICHON_3.svg';
import shapeDachshund from '@/assets/shapes/SIZE-DACHSHUND_4.svg';
import shapeFrenchie from '@/assets/shapes/SIZE-FRENCHIE_5.svg';
import shapeJRusell from '@/assets/shapes/SIZE-J.RUSELL_6.svg';
import shapeBeagle from '@/assets/shapes/SIZE-BEAGLE_7.svg';
import shapeCoker from '@/assets/shapes/SIZE-COKER_8.svg';
import shapeBorder from '@/assets/shapes/SIZE-BORDER_9.svg';
import shapeStaford from '@/assets/shapes/SIZE-STAFORD_10.svg';
import shapeHound from '@/assets/shapes/SIZE-HOUND_11.svg';
import shapeOtterhound from '@/assets/shapes/SIZE-OTTERHOUND_12.svg';
import shapeSchnauzer from '@/assets/shapes/SIZE-SCHNAUZER_13.svg';
import shapeBloodhound from '@/assets/shapes/SIZE-BLOODHOUND_14.svg';
import shapeSetter from '@/assets/shapes/SIZE-SETTER_15.svg';
import shapeGreyhound from '@/assets/shapes/SIZE_16-GREYHOUND.svg';
import shapeLabrador from '@/assets/shapes/SIZE_17-LABRADOR.svg';
import shapeGerman from '@/assets/shapes/SIZE_18-GERMAN.svg';
import shapePoodle from '@/assets/shapes/SIZE_19-POODLE.svg';
import shapeBoxer from '@/assets/shapes/SIZE_20-BOXER.svg';
import shapeBarbet from '@/assets/shapes/SIZE_21-BARBET.svg';
import shapeMalamute from '@/assets/shapes/SIZE_22-MALAMUTE.svg';
import shapeGreatDane from '@/assets/shapes/SIZE_23-GREAT_DANE.svg';
import shapeChuvach from '@/assets/shapes/SIZE_24-CHUVACH.svg';
import shapeAssian from '@/assets/shapes/SIZE_25-ASSIAN.svg';
import shapeBull from '@/assets/shapes/SIZE_26-BULL_3.svg';
import shapeRottweiler from '@/assets/shapes/SIZE_-_ROTTWEILER.svg';
import shapeDobermann from '@/assets/shapes/SIZE_-_DOBERMANN.svg';
import shapeMaltese from '@/assets/shapes/SIZE_-_MALTESE.svg';
import shapeSamoyed from '@/assets/shapes/SIZE018_-_SAMOYED.svg';

const dogShapeMap: Record<string, string> = {
  chiuaua: shapeChiuaua, york: shapeYork, bichon: shapeBichon, dachshund: shapeDachshund,
  frenchie: shapeFrenchie, j_rusell: shapeJRusell, beagle: shapeBeagle, coker: shapeCoker,
  border: shapeBorder, staford: shapeStaford, hound: shapeHound, otterhound: shapeOtterhound,
  schnauzer: shapeSchnauzer, bloodhound: shapeBloodhound, setter: shapeSetter,
  greyhound: shapeGreyhound, labrador: shapeLabrador, german: shapeGerman, poodle: shapePoodle,
  boxer: shapeBoxer, barbet: shapeBarbet, malamute: shapeMalamute, great_dane: shapeGreatDane,
  chuvach: shapeChuvach, assian: shapeAssian, bull: shapeBull, rottweiler: shapeRottweiler,
  dobermann: shapeDobermann, maltese: shapeMaltese, samoyed: shapeSamoyed,
};

// Character assets - dynamic import map
const characterModules = import.meta.glob('@/assets/character/*.svg', { eager: true, import: 'default' }) as Record<string, string>;
const dogCharacterMap: Record<string, string> = {};
for (const [path, src] of Object.entries(characterModules)) {
  const filename = path.split('/').pop()?.replace('.svg', '') || '';
  const key = filename.toLowerCase().replace('character-', '');
  dogCharacterMap[key] = src as string;
}

// ── SADY SYMBOLOV SÚ ODTERAZ VEREJNÉ (25. 9. 2026) ──────────────────────────
// Obrazovka MAJITEĽ ukazuje vedľa poľa ten istý symbol, ktorý práve pristál do
// slotu rámu (písmeno mena, znamenie, zviera, pohlavie). Keby si ich vymenovala
// sama, boli by to DVE sady toho istého: doplnené písmeno by sa objavilo v ráme
// a v náhľade nie. Zdroj pravdy je rám, preto sa berú odtiaľto.
export const zodiacMap: Record<string, string> = {
  Aries: ariesSvg, Taurus: taurusSvg, Gemini: geminiSvg, Cancer: cancerSvg,
  Leo: leoSvg, Virgo: virgoSvg, Libra: libraSvg, Scorpio: scorpioSvg,
  Sagittarius: sagittariusSvg, Capricorn: capricornSvg, Aquarius: aquariusSvg, Pisces: piscesSvg,
};

export const chineseMap: Record<string, string> = {
  Monkey: chineseApeSvg, Rooster: chineseRoasterSvg, Dog: chineseDogSvg,
  Pig: chinesePigSvg, Rat: chineseRatSvg, Ox: chineseHornSvg,
  Tiger: chineseTigerSvg, Rabbit: chineseRabbitSvg, Dragon: chineseDragonSvg,
  Snake: chineseSnakeSvg, Horse: chineseHorseSvg, Goat: chineseGoatSvg,
};

export const letterMap: Record<string, string> = {
  A: letterA, B: letterB, C: letterC, D: letterD, E: letterE,
  F: letterF, G: letterG, H: letterH, I: letterI, J: letterJ,
  K: letterK, L: letterL, M: letterM, N: letterN, O: letterO,
  P: letterP, Q: letterQ, R: letterR, S: letterS, T: letterT,
  U: letterU, V: letterV, W: letterW, X: letterX, Y: letterY,
  Z: letterZ,
};

// No padding - symbols fill exact slot boundaries
const PAD = 0;

function SlotImage({ x, y, w, h, src, rotate }: { x: number; y: number; w: number; h: number; src?: string; rotate?: boolean }) {
  if (!src) return null;
  const px = w * PAD;
  const py = h * PAD;
  
  if (rotate) {
    // Rotate 90° around slot center
    const cx = x + w / 2;
    const cy = y + h / 2;
    return (
      <image
        href={src}
        x={x + px}
        y={y + py}
        width={w - px * 2}
        height={h - py * 2}
        preserveAspectRatio="xMidYMid meet"
        transform={`rotate(90 ${cx} ${cy})`}
      />
    );
  }
  
  return (
    <image
      href={src}
      x={x + px}
      y={y + py}
      width={w - px * 2}
      height={h - py * 2}
      preserveAspectRatio="xMidYMid meet"
    />
  );
}

interface HeroglyphFrameProps {
  showOwner?: boolean;
  className?: string;
  pulseSlot?: string;
  pulseAllEmpty?: boolean;
  style?: React.CSSProperties;
  /**
   * Odkiaľ brať PSIE sloty. Bez neho zo store (`selections`) — teda prvý pes.
   *
   * 🔴 Pribudlo 24. 9. 2026 s obrazovkou PODSTATY. `selections` je jeden plochý
   *    záznam pre JEDNÉHO psa, takže pri druhom psovi by rám ukazoval odpovede
   *    prvého. Sloty MAJITEĽA sa neprepisujú — majiteľ je jeden pre celý vstup.
   */
  dogValues?: Record<string, string>;
  /**
   * PODMALBA — symboly, ktoré sa slabo prekreslia do PRÁZDNYCH slotov, aby rám
   * nepôsobil prázdno (Matej 24. 9. 2026). Dnes to je Hektorov glyf
   * (`HEKTHOR_GLYPH` v `lib/hektor.ts`).
   *
   * ⚠️ Kreslí sa LEN tam, kde človek ešte nič nevybral — inak by v ráme stáli
   *    dve odpovede na tú istú otázku. Slot, ktorý podmalbu nemá, si ďalej
   *    drží prerušovanú čiaru.
   */
  ghostValues?: Record<string, string>;
}

export function HeroglyphFrame({ showOwner = false, className = '', pulseSlot, pulseAllEmpty = false, style, dogValues, ghostValues }: HeroglyphFrameProps) {
  // Selektory, nie celý store: rám sa inak prekresloval (30 SVG obrázkov) pri KAŽDEJ zmene čohokoľvek v store
  // (písanie mena, fotka, e-mail…) — krst test 15. 12. 2026.
  const selections = useDogyptStore((s) => s.selections);
  const ownerName = useDogyptStore((s) => s.ownerName);
  const patronSvg = useDogyptStore((s) => s.patronSvg);
  /** Psie sloty: buď podstata vybraného psa, alebo (bez nej) store. */
  const dog = dogValues ?? selections;

  const ownerGenderSrc = showOwner ? genderMap[selections.ownerGender] : undefined;
  const chineseZodiacSrc = showOwner ? chineseMap[selections.ownerChineseZodiac] : undefined;
  const westernZodiacSrc = showOwner ? zodiacMap[selections.ownerZodiac] : undefined;
  const ownerInitial = initialLetter(ownerName);
  const ownerInitialSrc = showOwner && ownerInitial ? letterMap[ownerInitial] : undefined;
  // 🔑 PORADIE JE PSIE, NIE MAJITEĽOVO (25. 9. 2026). Malý rámik je u všetkých
  //    psov ten istý človek — líši sa LEN číslom „koľký pes v živote". Preto ho
  //    nesie `dogValues` psa na rade; bez neho platí `selections` (prvý pes).
  const rankingValue = showOwner ? (dogValues?.ranking || selections.ranking) : undefined;
  const hasRanking = (() => {
    const n = parseInt(rankingValue ?? '', 10);
    return Number.isFinite(n) && n >= 1;
  })();

  const dogGenderSrc = dogGenderMap[dog.dogGender];
  const dogFateSrc = dogFateMap[dog.dogFate];
  const dogColourSrc = dogColourMap[dog.dogColour];
  const dogBloodlineSrc = dogBloodlineMap[dog.dogBloodline];
  /**
   * 🔴 PATRÓN PODĽA PSA NA RADE (25. 9. 2026). Dovtedy sa bral VÝHRADNE z
   * globálneho `patronSvg`, takže pri prepnutí na druhého psa rám ďalej kreslil
   * siluetu toho prvého. Keď volajúci pošle `dogValues` (prepínač psov), platí
   * hodnota z nich — aj keď je prázdna, lebo „tento pes ešte patróna nemá" je
   * odpoveď, nie chýbajúci údaj.
   */
  const shapeName = dogValues ? (dogValues.patronSvg || '') : patronSvg;
  const dogShapeSrc = shapeName ? `/patrons/${shapeName}` : undefined;
  const dogChar1Src = dogCharacterMap[dog.dogCharacter1];
  const dogChar2Src = dogCharacterMap[dog.dogCharacter2];

  /** Krytie podmalby. 13 % je „slabo vidno" — nad 20 % začne súperiť s voľbou. */
  const GHOST_OP = 0.13;
  /** Adresy symbolov podmalby. Prázdna, keď `ghostValues` neprišlo. */
  const gh = ghostValues ?? {};
  const ghost: Record<string, string | undefined> = {
    dogGender: dogGenderMap[gh.dogGender],
    dogColour: dogColourMap[gh.dogColour],
    dogFate: dogFateMap[gh.dogFate],
    dogBloodline: dogBloodlineMap[gh.dogBloodline],
    dogShape: gh.patronSvg ? `/patrons/${gh.patronSvg}` : undefined,
    dogCharacter1: dogCharacterMap[gh.dogCharacter1],
    dogCharacter2: dogCharacterMap[gh.dogCharacter2],
    ownerGender: showOwner ? genderMap[gh.ownerGender] : undefined,
    chinese: showOwner ? chineseMap[gh.ownerChineseZodiac] : undefined,
    western: showOwner ? zodiacMap[gh.ownerZodiac] : undefined,
    ownerInitial: showOwner && gh.ownerInitial ? letterMap[gh.ownerInitial] : undefined,
    ranking: showOwner ? gh.ranking : undefined,
  };

  return (
    <svg
      viewBox="800 1100 13100 3500"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      style={{ width: '100%', height: 'auto', ...style }}
    >
      {/* Inner frame (owner cartouche) */}
      <path
        d="M10870.8,3739.26c-0,104.218 -85.92,188.593 -192.014,188.593l-2610.03,0c-106.146,0 -192.014,-84.375 -192.014,-188.593l0,-1782.66c0,-104.027 85.868,-188.576 192.014,-188.576l2610.03,0c106.094,0 192.014,84.549 192.014,188.576l-0,1782.66Zm-63.542,-2118.37l-2866.96,-0c-116.406,-0 -210.955,95.885 -210.955,214.149l0,2025.78c0,118.264 94.549,214.184 210.955,214.184l2866.96,0c116.354,0 210.747,-95.92 210.747,-214.184l-0,-2025.78c-0,-118.264 -94.393,-214.149 -210.747,-214.149Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="4.17"
      />
      {/* Outer frame */}
      <path
        d="M13628.1,4142.36l-0,-2589.06c-0,-83.629 -67.778,-151.389 -151.424,-151.389l-12261.6,-0c-83.75,-0 -151.545,67.76 -151.545,151.389l-0,2589.06c-0,83.611 67.795,151.406 151.545,151.406l12261.6,0c83.646,0 151.424,-67.795 151.424,-151.406m209.687,-2772.55l0,2956.22c0,98.091 -79.479,177.604 -177.569,177.604l-12628.8,0c-98.125,0 -177.604,-79.513 -177.604,-177.604l-0,-2956.22c-0,-98.16 79.479,-177.604 177.604,-177.604l12628.8,-0c98.09,-0 177.569,79.444 177.569,177.604"
        fill="currentColor"
      />

      {/* Empty slot indicators (dashed borders for unfilled dog slots) */}
      {/* Top-left slot - Dog Gender */}
      <SlotImage x={1282} y={1620} w={1348} h={935} src={dogGenderSrc} />
      {!dogGenderSrc && (ghost.dogGender
        ? <g opacity={GHOST_OP}><SlotImage x={1282} y={1620} w={1348} h={935} src={ghost.dogGender} /></g>
        : <rect x="1282" y="1620" width="1348" height="935" fill="none" stroke="currentColor" strokeWidth="8" strokeDasharray="40,20" opacity="0.2" />)}
      {/* Top-middle slot - Dog Colour */}
      <SlotImage x={3034} y={1620} w={933} h={935} src={dogColourSrc} />
      {!dogColourSrc && (ghost.dogColour
        ? <g opacity={GHOST_OP}><SlotImage x={3034} y={1620} w={933} h={935} src={ghost.dogColour} /></g>
        : <rect x="3034" y="1620" width="933" height="935" fill="none" stroke="currentColor" strokeWidth="8" strokeDasharray="40,20" opacity="0.2" />)}
      {/* Big center slot (patron/dog shape) */}
      <SlotImage x={4375} y={1621} w={3134} h={2453} src={dogShapeSrc} />
      {!dogShapeSrc && (ghost.dogShape
        ? <g opacity={GHOST_OP}><SlotImage x={4375} y={1621} w={3134} h={2453} src={ghost.dogShape} /></g>
        : <rect x="4375" y="1621" width="3134" height="2453" fill="none" stroke="currentColor" strokeWidth="8" strokeDasharray="40,20" opacity="0.2" />)}
      {/* Bottom-left - Dog Fate */}
      <SlotImage x={1282} y={2764} w={1348} h={1309} src={dogFateSrc} />
      {!dogFateSrc && (ghost.dogFate
        ? <g opacity={GHOST_OP}><SlotImage x={1282} y={2764} w={1348} h={1309} src={ghost.dogFate} /></g>
        : <rect x="1282" y="2764" width="1348" height="1309" fill="none" stroke="currentColor" strokeWidth="8" strokeDasharray="40,20" opacity="0.2" />)}
      {/* Bottom-middle - Dog Bloodline */}
      <SlotImage x={2849} y={2764} w={1307} h={1309} src={dogBloodlineSrc} />
      {!dogBloodlineSrc && (ghost.dogBloodline
        ? <g opacity={GHOST_OP}><SlotImage x={2849} y={2764} w={1307} h={1309} src={ghost.dogBloodline} /></g>
        : <rect x="2849" y="2764" width="1307" height="1309" fill="none" stroke="currentColor" strokeWidth="8" strokeDasharray="40,20" opacity="0.2" />)}
      {/* Far right top - Character 1 */}
      <SlotImage x={11236} y={1620} w={2172} h={1117} src={dogChar1Src} />
      {!dogChar1Src && (ghost.dogCharacter1
        ? <g opacity={GHOST_OP}><SlotImage x={11236} y={1620} w={2172} h={1117} src={ghost.dogCharacter1} /></g>
        : <rect x="11236" y="1620" width="2172" height="1117" fill="none" stroke="currentColor" strokeWidth="8" strokeDasharray="40,20" opacity="0.2" />)}
      {/* Far right bottom - Character 2 */}
      <SlotImage x={11236} y={2957} w={2172} h={1116} src={dogChar2Src} />
      {!dogChar2Src && (ghost.dogCharacter2
        ? <g opacity={GHOST_OP}><SlotImage x={11236} y={2957} w={2172} h={1116} src={ghost.dogCharacter2} /></g>
        : <rect x="11236" y="2957" width="2172" height="1116" fill="none" stroke="currentColor" strokeWidth="8" strokeDasharray="40,20" opacity="0.2" />)}

      {/* Owner slots - filled when showOwner is true */}
      {/* Owner gender (tall left in inner frame) */}
      <SlotImage x={7974} y={1863} w={905} h={1968} src={ownerGenderSrc} />
      {!ownerGenderSrc && (ghost.ownerGender
        ? <g opacity={GHOST_OP}><SlotImage x={7974} y={1863} w={905} h={1968} src={ghost.ownerGender} /></g>
        : <rect x="7974" y="1863" width="905" height="1968" fill="none" stroke="currentColor" strokeWidth="8" strokeDasharray="40,20" opacity="0.2" />)}

      {/* Chinese zodiac (top middle in inner frame) */}
      <SlotImage x={8978} y={1866} w={971} h={931} src={chineseZodiacSrc} />
      {!chineseZodiacSrc && (ghost.chinese
        ? <g opacity={GHOST_OP}><SlotImage x={8978} y={1866} w={971} h={931} src={ghost.chinese} /></g>
        : <rect x="8978" y="1866" width="971" height="931" fill="none" stroke="currentColor" strokeWidth="8" strokeDasharray="40,20" opacity="0.2" />)}

      {/* Western zodiac (top right in inner frame) */}
      <SlotImage x={10049} y={1866} w={723} h={931} src={westernZodiacSrc} />
      {!westernZodiacSrc && (ghost.western
        ? <g opacity={GHOST_OP}><SlotImage x={10049} y={1866} w={723} h={931} src={ghost.western} /></g>
        : <rect x="10049" y="1866" width="723" height="931" fill="none" stroke="currentColor" strokeWidth="8" strokeDasharray="40,20" opacity="0.2" />)}

      {/* Owner initial (bottom middle in inner frame) - rotated 90° */}
      <SlotImage x={8977} y={2895} w={975} h={936} src={ownerInitialSrc} />
      {!ownerInitialSrc && (ghost.ownerInitial
        ? <g opacity={GHOST_OP}><SlotImage x={8977} y={2895} w={975} h={936} src={ghost.ownerInitial} rotate /></g>
        : <rect x="8977" y="2895" width="975" height="936" fill="none" stroke="currentColor" strokeWidth="8" strokeDasharray="40,20" opacity="0.2" />)}

      {/* Ranking (bottom right in inner frame) */}
      <RankingSlot x={10049} y={2898} w={723} h={933} value={rankingValue} />
      {!hasRanking && (ghost.ranking
        ? <g opacity={GHOST_OP}><RankingSlot x={10049} y={2898} w={723} h={933} value={ghost.ranking} /></g>
        : <rect x="10049" y="2898" width="723" height="933" fill="none" stroke="currentColor" strokeWidth="8" strokeDasharray="40,20" opacity="0.2" />)}

      {/* Pulsing slot indicators - only show when slot not filled */}
      {(pulseSlot === 'dogGender' || pulseAllEmpty) && !dogGenderSrc && (
        <g>
          <rect x="1282" y="1620" width="1348" height="935" fill="none" stroke="hsl(var(--primary))" strokeWidth="40" rx="30">
            <animate attributeName="opacity" values="0.4;1;0.4" dur="1.5s" repeatCount="indefinite" />
          </rect>
          <text
            x={1282 + 1348 / 2}
            y={1620 + 935 / 2 + 120}
            textAnchor="middle"
            fontSize="500"
            fontFamily="'Cinzel', serif"
            fontWeight="bold"
            fill="hsl(var(--primary))"
          >
            <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" repeatCount="indefinite" />
            ?
          </text>
        </g>
      )}
      {(pulseSlot === 'dogFate' || pulseAllEmpty) && !dogFateSrc && (
        <g>
          <rect x="1282" y="2764" width="1348" height="1309" fill="none" stroke="hsl(var(--primary))" strokeWidth="40" rx="30">
            <animate attributeName="opacity" values="0.4;1;0.4" dur="1.5s" repeatCount="indefinite" />
          </rect>
          <text
            x={1282 + 1348 / 2}
            y={2764 + 1309 / 2 + 120}
            textAnchor="middle"
            fontSize="500"
            fontFamily="'Cinzel', serif"
            fontWeight="bold"
            fill="hsl(var(--primary))"
          >
            <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" repeatCount="indefinite" />
            ?
          </text>
        </g>
      )}
      {(pulseSlot === 'dogColour' || pulseAllEmpty) && !dogColourSrc && (
        <g>
          <rect x="3034" y="1620" width="933" height="935" fill="none" stroke="hsl(var(--primary))" strokeWidth="40" rx="30">
            <animate attributeName="opacity" values="0.4;1;0.4" dur="1.5s" repeatCount="indefinite" />
          </rect>
          <text
            x={3034 + 933 / 2}
            y={1620 + 935 / 2 + 120}
            textAnchor="middle"
            fontSize="500"
            fontFamily="'Cinzel', serif"
            fontWeight="bold"
            fill="hsl(var(--primary))"
          >
            <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" repeatCount="indefinite" />
            ?
          </text>
        </g>
      )}
      {(pulseSlot === 'dogBloodline' || pulseAllEmpty) && !dogBloodlineSrc && (
        <g>
          <rect x="2849" y="2764" width="1307" height="1309" fill="none" stroke="hsl(var(--primary))" strokeWidth="40" rx="30">
            <animate attributeName="opacity" values="0.4;1;0.4" dur="1.5s" repeatCount="indefinite" />
          </rect>
          <text
            x={2849 + 1307 / 2}
            y={2764 + 1309 / 2 + 120}
            textAnchor="middle"
            fontSize="500"
            fontFamily="'Cinzel', serif"
            fontWeight="bold"
            fill="hsl(var(--primary))"
          >
            <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" repeatCount="indefinite" />
            ?
          </text>
        </g>
      )}
      {(pulseSlot === 'dogShape' || pulseAllEmpty) && !dogShapeSrc && (
        <g>
          <rect x="4375" y="1621" width="3134" height="2453" fill="none" stroke="hsl(var(--primary))" strokeWidth="40" rx="30">
            <animate attributeName="opacity" values="0.4;1;0.4" dur="1.5s" repeatCount="indefinite" />
          </rect>
          <text
            x={4375 + 3134 / 2}
            y={1621 + 2453 / 2 + 180}
            textAnchor="middle"
            fontSize="800"
            fontFamily="'Cinzel', serif"
            fontWeight="bold"
            fill="hsl(var(--primary))"
          >
            <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" repeatCount="indefinite" />
            ?
          </text>
        </g>
      )}
      {(pulseSlot === 'dogCharacter' || pulseAllEmpty) && !dogChar1Src && (
        <g>
          <rect x="11236" y="1620" width="2172" height="1117" fill="none" stroke="hsl(var(--primary))" strokeWidth="40" rx="30">
            <animate attributeName="opacity" values="0.4;1;0.4" dur="1.5s" repeatCount="indefinite" />
          </rect>
          <text x={11236 + 2172 / 2} y={1620 + 1117 / 2 + 120} textAnchor="middle" fontSize="500" fontFamily="'Cinzel', serif" fontWeight="bold" fill="hsl(var(--primary))">
            <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" repeatCount="indefinite" />
            ?
          </text>
        </g>
      )}
      {(pulseSlot === 'dogCharacter' || pulseAllEmpty) && !dogChar2Src && (
        <g>
          <rect x="11236" y="2957" width="2172" height="1116" fill="none" stroke="hsl(var(--primary))" strokeWidth="40" rx="30">
            <animate attributeName="opacity" values="0.4;1;0.4" dur="1.5s" repeatCount="indefinite" />
          </rect>
          <text x={11236 + 2172 / 2} y={2957 + 1116 / 2 + 120} textAnchor="middle" fontSize="500" fontFamily="'Cinzel', serif" fontWeight="bold" fill="hsl(var(--primary))">
            <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" repeatCount="indefinite" />
            ?
          </text>
        </g>
      )}
    </svg>
  );
}
