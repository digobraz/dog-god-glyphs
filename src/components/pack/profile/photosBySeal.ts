import type { SealTier } from './dogSeal';

/** FOTKY V ZÁPISE DŇA PODĽA HODNOSTI (Matej 22. 11. 2026: „pôjde len veriacim, poslom 3, staviteľom 5, vezírom 10“ → „ok“).
 *  Zapína `RANK_LIMITS_ON` (packFlags). Vezír (id farao) je len Matej — 20 = prakticky bez stropu.
 *  Číta to zápis dňa aj ponuka občianstva v appke, nech cena a výhoda nehovoria každá svoje. */
export const PHOTOS_BY_SEAL: Record<SealTier, number> = { veriaci: 1, akolyta: 3, knaz: 5, vezir: 10, zakladatel: 10, farao: 20 };
