// KÚSOK APPKY, KTORÝ SA NENAČÍTAL (22. 12. 2026)
//
// Cloudflare na chýbajúci `/assets/*.js` vráti index.html s 200 a hlavičkou `immutable` na rok. Stáva sa to v prvých minútach
// po nasadení (nový súbor ešte nie je všade) a v karte otvorenej pred nasadením. Prehliadač si HTML zapamätá POD ADRESOU
// kúska, takže obyčajný `reload()` vráti tú istú pokazenú kópiu — „Something went wrong“ až do ďalšieho nasadenia.
// Preto sa kúsky najprv stiahnu mimo pamäte (`cache: 'reload'` prepíše aj uloženú kópiu) a až potom sa stránka obnoví.

const isScript = (r: Response) => r.ok && /javascript|css/.test(r.headers.get('content-type') ?? '');

/** Adresy, ktoré mohli zlyhať: z hlásenia chyby (Safari ju neuvádza) + všetko, čo Vite práve predčítal. */
export function suspectUrls(message: string, doc: Document = document): string[] {
  const out = new Set<string>();
  for (const m of message.match(/https?:\/\/[^\s'"]+\/assets\/[^\s'"]+\.(?:js|css)/g) ?? []) out.add(m);
  doc.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"][href*="/assets/"],link[rel="stylesheet"][href*="/assets/"]').forEach((l) => out.add(l.href));
  return [...out].slice(-60);
}

/** Prepíše pokazené kópie v pamäti prehliadača. `true` = všetky kúsky sú už naozaj skripty. */
export async function refreshChunks(urls: string[], tries = 4, pause = 3000): Promise<boolean> {
  let rest = urls;
  for (let i = 0; i < tries && rest.length; i++) {
    if (i) await new Promise((r) => setTimeout(r, pause));
    const ok = await Promise.all(rest.map((u) => fetch(u, { cache: 'reload', credentials: 'same-origin' }).then(isScript, () => false)));
    rest = rest.filter((_, k) => !ok[k]);
  }
  return rest.length === 0;
}

/** Vonku je už iné nasadenie než to, z ktorého beží táto karta ⇒ jej kúsky sa nenájdu nikdy, treba len obnoviť. */
async function newBuildOut(): Promise<boolean> {
  const bundle = /\/assets\/index-[\w-]+\.js/;
  const mine = [...document.scripts].map((x) => bundle.exec(x.src)?.[0]).find(Boolean);
  const html = await fetch('/', { cache: 'no-store' }).then((r) => r.text());
  const theirs = bundle.exec(html)?.[0];
  return !!mine && !!theirs && mine !== theirs;
}

/** Skončí, keď má zmysel stránku obnoviť: vonku je nový build, kúsky sú opravené, alebo prešlo 9 s. */
export async function recoverChunks(message: string): Promise<void> {
  const stop = new Promise<void>((r) => { setTimeout(r, 9000); });
  await Promise.race([stop, (async () => {
    if (await newBuildOut().catch(() => false)) return;
    await refreshChunks(suspectUrls(message));
  })()]);
}
