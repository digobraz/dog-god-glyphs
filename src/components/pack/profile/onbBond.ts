// Vzťah k psovi + záujmy z nového onboardingu (/join, 11. 12. 2026) — jeden zdroj pre JA, UPRAVIŤ PROFIL a kartu na DOMOVE.
// Ukladá sa do `human.dogBond` / `human.needs` (packProfile.ts); vidí ich len majiteľ.
export const BOND_OPTIONS = [
  { value: 'roommate', icon: 'onb-spolubyvajuci', fallback: 'Roommate' },
  { value: 'family', icon: 'onb-rodina', fallback: 'Family' },
  { value: 'soulmate', icon: 'onb-dusa', fallback: 'Soulmate' },
] as const;

export const NEED_OPTIONS = [
  { value: 'trips', fallback: 'Travel' },
  { value: 'social', fallback: 'Socializing' },
  { value: 'care', fallback: 'Care' },
  { value: 'health', fallback: 'Health' },
  { value: 'market', fallback: 'Market' }, // 15. 12.: Liečba (sos) → Market, ako vo Vstupe
  { value: 'training', fallback: 'Behaviour' },
  { value: 'compete', fallback: 'Competitions' },
  { value: 'help', fallback: 'Helping' },
  { value: 'sport', fallback: 'Sport' },
  { value: 'other', fallback: 'Other' },
] as const;

export const bondOf = (v?: string) => BOND_OPTIONS.find((o) => o.value === v);
/** `needs` pridáva súbežne iný agent do HumanProfile; do tej doby ho čítame bez závislosti na type. */
export const needsOf = (human: unknown): string[] => {
  const n = (human as { needs?: unknown } | undefined)?.needs;
  return Array.isArray(n) ? n.filter((x): x is string => typeof x === 'string') : [];
};
