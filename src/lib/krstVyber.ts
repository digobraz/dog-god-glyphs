// ── KRST PO JEDNOM (26. 12. 2026) ───────────────────────────────────────────────
// Vstup sa pýta na každého psa v živote a krst ich potom dostal všetkých naraz: POKRAČOVAŤ pustilo, až keď mal KAŽDÝ
// fotku, narodenie a zosnulý aj dátum smrti. Od 22. 12. sem došli štyria noví ľudia a neprešiel ani jeden; jeden mal
// šesť psov, z toho päť zosnulých. Predtým, keď sem človek prichádzal s jedným psom, prešlo na webe 17 z 18 (SK a CZ).
//
// Rozhodnutie z 10. 12. 2026: ďalší psi sú voliteľní, teraz alebo neskôr v appke. Krst ostáva povinný, stačí naň JEDEN hotový pes.
// Ostatní počkajú: v úložisku v `krstLater` (ďalšie kroky, zápis ani pečať ich nevidia), na serveri ako zo Vstupu
// (hosť bez pečate). Pripomenie ich karta na FEEDe (`PendingDogsCard`), pokrstia sa tým istým krstom.
import { MAIN_DOG_ID, useDogyptStore, type DogyptState, type ExtraDog } from '@/store/dogyptStore';
import { uploadMainPhoto, uploadPackDogPhoto } from '@/services/cloudinaryService';
import type { PhotoTarget } from '@/lib/photoIntake';

export type KrstStav = Pick<DogyptState, 'dogName' | 'dogPhotoUrl' | 'cloudinaryPublicId' | 'lifeStatus' | 'deathDate'
  | 'selections' | 'extraDogs' | 'mainDogPos' | 'dogEssence' | 'guestIds' | 'krstLater'>;

/** Kľúče psov v poradí života. Hlavný pes nie je v `extraDogs`, stojí na `mainDogPos`. */
const kluce = (s: Pick<KrstStav, 'extraDogs' | 'mainDogPos'>): string[] => {
  const ids = s.extraDogs.map((d) => d.id);
  const at = Math.max(0, Math.min(s.mainDogPos, ids.length));
  return [...ids.slice(0, at), MAIN_DOG_ID, ...ids.slice(at)];
};

/**
 * Hlavným psom sa stane `id`, doterajší hlavný dostane jeho miesto medzi ďalšími (pod `staryId`). Poradie v živote sa nemení.
 * Hlavný pes má údaje v iných poliach než ostatní, a odpovede navyše v `selections` (heroglyf ich číta odtiaľ).
 */
function vymenHlavneho(s: KrstStav, id: string, staryId: string): KrstStav {
  const novy = s.extraDogs.find((d) => d.id === id);
  if (!novy) return s;
  const { birthdayYear: r, birthdayMonth: m, birthdayDay: d } = s.selections;
  const stary: ExtraDog = {
    id: staryId, name: s.dogName, lifeStatus: s.lifeStatus, deathDate: s.deathDate, country: null,
    birthday: r ? `${r}-${m || '01'}-${d || '01'}` : '', photoUrl: s.dogPhotoUrl || null, publicId: s.cloudinaryPublicId || null,
  };

  const selections = { ...s.selections };
  for (const k of ['birthdayYear', 'birthdayMonth', 'birthdayDay', ...Object.keys(s.dogEssence[MAIN_DOG_ID] || {})]) delete selections[k];
  const [nr, nm, nd] = (novy.birthday || '').split('-');
  if (nr) Object.assign(selections, { birthdayYear: nr, birthdayMonth: nm || '01', birthdayDay: nd || '01' });
  Object.assign(selections, s.dogEssence[id] || {});

  // Krajina hlavného psa je SPOLOČNÁ pre všetkých s `country: null`. Má nový hlavný vlastnú? Ostatným sa zapíše tá doterajšia.
  const spolocna = s.selections.country || '';
  const ina = !!novy.country && novy.country !== spolocna;
  if (ina) selections.country = novy.country!;
  const sKrajinou = (x: ExtraDog): ExtraDog => (ina && x.country === null && spolocna ? { ...x, country: spolocna } : x);

  const poradie = kluce(s).map((k) => (k === MAIN_DOG_ID ? staryId : k === id ? MAIN_DOG_ID : k));
  const podla = new Map([...s.extraDogs, stary].map((x) => [x.id, sKrajinou(x)]));
  const { [id]: odpNovy, [MAIN_DOG_ID]: odpStary, ...odpOstatni } = s.dogEssence;
  const { [id]: dbNovy, [MAIN_DOG_ID]: dbStary, ...dbOstatni } = s.guestIds;
  return {
    ...s,
    dogName: novy.name, lifeStatus: novy.lifeStatus, deathDate: novy.lifeStatus === 'deceased' ? novy.deathDate : null,
    dogPhotoUrl: novy.photoUrl || '', cloudinaryPublicId: novy.publicId || '', selections,
    extraDogs: poradie.filter((k) => k !== MAIN_DOG_ID).map((k) => podla.get(k)!),
    mainDogPos: poradie.indexOf(MAIN_DOG_ID),
    dogEssence: { ...odpOstatni, ...(odpNovy ? { [MAIN_DOG_ID]: odpNovy } : {}), ...(odpStary ? { [staryId]: odpStary } : {}) },
    guestIds: { ...dbOstatni, ...(dbNovy ? { [MAIN_DOG_ID]: dbNovy } : {}), ...(dbStary ? { [staryId]: dbStary } : {}) },
  };
}

/** Na krst idú len `hotovi`, zvyšok do `krstLater`. `presun` = komu sa zmenil kľúč. `null` = nie je čo deliť. */
export function rozdelSvorku(s: KrstStav, hotovi: string[], staryId: string = crypto.randomUUID()): { stav: KrstStav; presun: Record<string, string> } | null {
  const idu = kluce(s).filter((k) => hotovi.includes(k));
  if (!idu.length || idu.length === s.extraDogs.length + 1) return null;
  const vymena = !idu.includes(MAIN_DOG_ID);
  const presun: Record<string, string> = vymena ? { [idu[0]]: MAIN_DOG_ID, [MAIN_DOG_ID]: staryId } : {};
  const st = vymena ? vymenHlavneho(s, idu[0], staryId) : s;
  const ide = new Set(idu.map((k) => presun[k] ?? k));
  const poradie = kluce(st);
  return {
    presun,
    stav: {
      ...st,
      extraDogs: st.extraDogs.filter((d) => ide.has(d.id)),
      mainDogPos: poradie.filter((k) => ide.has(k)).indexOf(MAIN_DOG_ID),
      krstLater: poradie.flatMap((k, at) => (ide.has(k) ? [] : [{ dog: st.extraDogs.find((d) => d.id === k)!, at }])),
    },
  };
}

/** Späť na svorke: čakajúci sa vrátia na svoje miesta. */
export function spojSvorku(s: Pick<KrstStav, 'extraDogs' | 'mainDogPos' | 'krstLater'>): Pick<KrstStav, 'extraDogs' | 'mainDogPos' | 'krstLater'> | null {
  if (!s.krstLater.length) return null;
  const poradie = kluce(s);
  for (const { dog, at } of [...s.krstLater].sort((a, b) => a.at - b.at)) poradie.splice(Math.min(at, poradie.length), 0, dog.id);
  const podla = new Map([...s.extraDogs, ...s.krstLater.map((k) => k.dog)].map((d) => [d.id, d]));
  return { extraDogs: poradie.filter((k) => k !== MAIN_DOG_ID).map((k) => podla.get(k)!), mainDogPos: poradie.indexOf(MAIN_DOG_ID), krstLater: [] };
}

/** Koľký v živote (od 0) je `i`-ty pes krstu, keď medzi nimi stoja psi na neskôr. Bez nich je to `i`. */
export function miestoVZivote(later: { at: number }[], i: number): number {
  const caka = new Set(later.map((k) => k.at));
  let p = -1;
  for (let n = 0; n <= i; n++) do p++; while (caka.has(p));
  return p;
}

// ── FOTKA, KTORÁ SA PRI ROZDELENÍ EŠTE NAHRÁVA ──────────────────────────────────
// Nahrávanie beží na pozadí a zapíše sa o pár sekúnd. Ak sa pes medzitým presunul (stal sa hlavným, ide na neskôr),
// musí adresa prísť za ním: na starom mieste už stojí INÝ pes a dostal by cudziu fotku.
const ciele = new Set<{ key: string }>();

/** Kam patrí fotka psa pod `key` (hlavný = `MAIN_DOG_ID`). Kľúč sa číta pri každom zápise, nie pri výbere fotky. */
export function cielFotky(key: string): PhotoTarget {
  const kto = { key };
  ciele.add(kto);
  const st = useDogyptStore.getState;
  const pes = () => st().extraDogs.find((d) => d.id === kto.key) ?? st().krstLater.find((k) => k.dog.id === kto.key)?.dog;
  const zapis = (p: Partial<ExtraDog>) => useDogyptStore.setState((s) => ({
    extraDogs: s.extraDogs.map((d) => (d.id === kto.key ? { ...d, ...p } : d)),
    krstLater: s.krstLater.map((k) => (k.dog.id === kto.key ? { ...k, dog: { ...k.dog, ...p } } : k)),
  }));
  const hlavny = () => kto.key === MAIN_DOG_ID;
  return {
    read: () => (hlavny() ? st().dogPhotoUrl || null : pes()?.photoUrl ?? null),
    write: (url) => (hlavny() ? st().setDogPhotoUrl(url) : zapis({ photoUrl: url })),
    writePublicId: (pid) => (hlavny() ? st().setCloudinaryPublicId(pid) : zapis({ publicId: pid })),
    upload: (blob, sessionId) => (hlavny() ? uploadMainPhoto(blob, sessionId) : uploadPackDogPhoto(blob, sessionId, kto.key)),
  };
}

/** Odchod zo svorky v krste: nehotoví psi na neskôr. */
export function nechajNaNeskor(hotovi: string[]): void {
  const r = rozdelSvorku(useDogyptStore.getState(), hotovi);
  if (!r) return;
  useDogyptStore.setState(r.stav);
  ciele.forEach((c) => { c.key = r.presun[c.key] ?? c.key; });
}

/** Návrat na svorku. */
export function vratCakajucich(): void {
  const s = spojSvorku(useDogyptStore.getState());
  if (s) useDogyptStore.setState(s);
}
