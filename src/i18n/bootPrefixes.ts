/**
 * Predpony kľúčov, ktoré potrebujú brána appky (AppEntry, Login), Vstup (`onboard.*`) a krst (`krst.*`, galéria
 * pozvánky `heroglyph.invite.*`, odznak hodnosti `pack.seal.*`). Zoznam vznikol meraním (každé `t()` na týchto
 * obrazovkách v SK aj EN, 15. 12. 2026). Používa ho vite-plugin-i18n-split (čo ide do kusu `boot`) aj
 * LanguageContext (kľúč s touto predponou, ktorý v slovníku nie je, je naozaj chýbajúci — nič sa nedoťahuje).
 * Nová obrazovka s INOU predponou nič nerozbije: LanguageContext dotiahne zvyšok pri prvom minutí kľúča.
 */
export const BOOT_PREFIXES = ['onboard.', 'krst.', 'appEntry.', 'login.', 'nav.', 'consent.', 'heroglyph.invite.', 'pack.seal.'];
export const isBootKey = (k: string) => BOOT_PREFIXES.some((p) => k.startsWith(p));
