// Vrstva občianstva v appke sa otvára odkiaľkoľvek jedným volaním (AINUBIS, Misia, sumár krstu). Kreslí ju `ClenstvoHost` v App.tsx.
export const CLENSTVO_OTVOR = 'dogypt:clenstvo';
/** Po úspešnom nákupe alebo obnove; `detail` = hodnosť. */
export const CLENSTVO_HOTOVO = 'dogypt:clenstvo-hotovo';
export const openClenstvo = (odkial: string) => window.dispatchEvent(new CustomEvent(CLENSTVO_OTVOR, { detail: odkial }));
