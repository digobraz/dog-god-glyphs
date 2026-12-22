// PRVÁ POMOC — výber jazyka obsahu. Všetkých 18 jazykov appky má vlastný súbor (od 22. 12. 2026), neznámy jazyk padá na EN
// (ako `sosTexts.ts`). Obsah je v balíku appky, takže v natívnej appke funguje aj bez signálu.
import type { AidCard, AidGroup, AidLinks } from './aidTypes';
import { AID_SK, AID_LINKS_SK } from './aidSk';
import { AID_EN, AID_LINKS_EN } from './aidEn';
import { AID_CS, AID_LINKS_CS } from './aidCs';
// 22. 12. 2026 noc: preklad z EN do 15 jazykov appky, kontrola iným agentom (plany/noc-2026-12-22-prva-pomoc.md).
// Bez revízie rodeným hovoriacim ani veterinárom — LIVE len s Matejovým ok.
import { AID_DEU, AID_LINKS_DEU } from './aidDeu';
import { AID_ESP, AID_LINKS_ESP } from './aidEsp';
import { AID_FRA, AID_LINKS_FRA } from './aidFra';
import { AID_ITA, AID_LINKS_ITA } from './aidIta';
import { AID_NLD, AID_LINKS_NLD } from './aidNld';
import { AID_POL, AID_LINKS_POL } from './aidPol';
import { AID_PRT, AID_LINKS_PRT } from './aidPrt';
import { AID_RUS, AID_LINKS_RUS } from './aidRus';
import { AID_UKR, AID_LINKS_UKR } from './aidUkr';
import { AID_TUR, AID_LINKS_TUR } from './aidTur';
import { AID_ARA, AID_LINKS_ARA } from './aidAra';
import { AID_IND, AID_LINKS_IND } from './aidInd';
import { AID_JPN, AID_LINKS_JPN } from './aidJpn';
import { AID_KOR, AID_LINKS_KOR } from './aidKor';
import { AID_CHN, AID_LINKS_CHN } from './aidChn';

export type { AidCard, AidGroup, AidLinks };

const BY_LANG: Record<string, { cards: AidCard[]; links: AidLinks }> = {
  sk: { cards: AID_SK, links: AID_LINKS_SK },
  en: { cards: AID_EN, links: AID_LINKS_EN },
  cs: { cards: AID_CS, links: AID_LINKS_CS },
  deu: { cards: AID_DEU, links: AID_LINKS_DEU },
  esp: { cards: AID_ESP, links: AID_LINKS_ESP },
  fra: { cards: AID_FRA, links: AID_LINKS_FRA },
  ita: { cards: AID_ITA, links: AID_LINKS_ITA },
  nld: { cards: AID_NLD, links: AID_LINKS_NLD },
  pol: { cards: AID_POL, links: AID_LINKS_POL },
  prt: { cards: AID_PRT, links: AID_LINKS_PRT },
  rus: { cards: AID_RUS, links: AID_LINKS_RUS },
  ukr: { cards: AID_UKR, links: AID_LINKS_UKR },
  tur: { cards: AID_TUR, links: AID_LINKS_TUR },
  ara: { cards: AID_ARA, links: AID_LINKS_ARA },
  ind: { cards: AID_IND, links: AID_LINKS_IND },
  jpn: { cards: AID_JPN, links: AID_LINKS_JPN },
  kor: { cards: AID_KOR, links: AID_LINKS_KOR },
  chn: { cards: AID_CHN, links: AID_LINKS_CHN },
};

export function aidContent(lang: string): { cards: AidCard[]; links: AidLinks } {
  return BY_LANG[lang] ?? BY_LANG.en;
}

export const AID_GROUPS: AidGroup[] = ['A', 'B', 'C', 'D'];

/** Ikonka dlaždice: univerzálny obväz z továrne (Matej 17. 11. 2026: „nie všade nové, skôr univerzál“),
 *  vlastnú dostali len karty, ktorých kresba v továrni už je. */
export const AID_ICON: Record<string, string> = { had: 'had', kliest: 'den-tick', poriadok: 'zdravie' };
export const AID_ICON_DEFAULT = 'sos-pomoc';
