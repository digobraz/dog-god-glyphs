import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/cloudinaryService', () => ({ uploadMainPhoto: vi.fn(), uploadPackDogPhoto: vi.fn() }));
import { MAIN_DOG_ID, useDogyptStore, type ExtraDog } from '@/store/dogyptStore';
import { cielFotky, miestoVZivote, nechajNaNeskor, rozdelSvorku, spojSvorku, vratCakajucich, type KrstStav } from '@/lib/krstVyber';
import { readSvorka } from '@/lib/flowSvorka';

const pes = (id: string, p: Partial<ExtraDog> = {}): ExtraDog => ({ id, name: id.toUpperCase(), lifeStatus: 'alive', deathDate: null, birthday: '', country: null, photoUrl: null, publicId: null, ...p });
const HOTOVY = { photoUrl: 'https://res/x.webp', publicId: 'x', birthday: '2015-05-06' };
const stav = (p: Partial<KrstStav>): KrstStav => ({
  dogName: 'HLAVNY', dogPhotoUrl: '', cloudinaryPublicId: '', lifeStatus: 'alive', deathDate: null, selections: { country: 'Slovakia' },
  extraDogs: [], mainDogPos: 0, dogEssence: {}, guestIds: {}, krstLater: [], ...p,
});
const mena = () => readSvorka().map((d) => d.dogName);

describe('krst po jednom', () => {
  beforeEach(() => useDogyptStore.getState().reset());

  it('všetci hotoví alebo nikto: nedelí sa nič', () => {
    const s = stav({ extraDogs: [pes('a')] });
    expect(rozdelSvorku(s, [MAIN_DOG_ID, 'a'])).toBeNull();
    expect(rozdelSvorku(s, [])).toBeNull();
    expect(rozdelSvorku(stav({}), [MAIN_DOG_ID])).toBeNull();
  });

  it('hotový hlavný, ostatní čakajú a pri návrate stoja tam, kde stáli', () => {
    const s = stav({ mainDogPos: 1, extraDogs: [pes('a'), pes('b', HOTOVY), pes('c')] });   // a · HLAVNY · b · c
    const r = rozdelSvorku(s, [MAIN_DOG_ID, 'b'])!;
    expect(r.presun).toEqual({});
    expect(r.stav.extraDogs.map((d) => d.id)).toEqual(['b']);
    expect(r.stav.mainDogPos).toBe(0);
    expect(r.stav.krstLater.map((k) => [k.dog.id, k.at])).toEqual([['a', 0], ['c', 3]]);
    // poradie v živote sa nesmie posunúť: HLAVNY je druhý, b tretí
    expect(miestoVZivote(r.stav.krstLater, 0)).toBe(1);
    expect(miestoVZivote(r.stav.krstLater, 1)).toBe(2);
    expect(spojSvorku(r.stav)).toEqual({ extraDogs: s.extraDogs, mainDogPos: 1, krstLater: [] });
  });

  it('hlavný nie je hotový: prvý hotový ho vystrieda aj s odpoveďami, krajinou a riadkom v databáze', () => {
    const s = stav({
      selections: { country: 'Slovakia', birthdayYear: '2020', birthdayMonth: '02', birthdayDay: '03', gender: 'male', ownerGender: 'woman' },
      dogEssence: { [MAIN_DOG_ID]: { gender: 'male' }, b: { gender: 'female', breed: 'Boxer' } },
      guestIds: { [MAIN_DOG_ID]: 'db-hlavny', a: 'db-a', b: 'db-b' },
      extraDogs: [pes('a'), pes('b', { ...HOTOVY, country: 'Czechia', lifeStatus: 'deceased', deathDate: '2024-01-02' })],
    });
    const { stav: r, presun } = rozdelSvorku(s, ['b'], 'stary')!;
    expect(presun).toEqual({ b: MAIN_DOG_ID, [MAIN_DOG_ID]: 'stary' });
    expect(r).toMatchObject({ dogName: 'B', dogPhotoUrl: HOTOVY.photoUrl, cloudinaryPublicId: 'x', lifeStatus: 'deceased', deathDate: '2024-01-02', extraDogs: [], mainDogPos: 0 });
    // odpovede starého psa preč, majiteľove ostali, krajina nového je jeho vlastná
    expect(r.selections).toEqual({ country: 'Czechia', birthdayYear: '2015', birthdayMonth: '05', birthdayDay: '06', gender: 'female', breed: 'Boxer', ownerGender: 'woman' });
    expect(r.dogEssence).toEqual({ [MAIN_DOG_ID]: { gender: 'female', breed: 'Boxer' }, stary: { gender: 'male' } });
    expect(r.guestIds).toEqual({ [MAIN_DOG_ID]: 'db-b', stary: 'db-hlavny', a: 'db-a' });
    // starý hlavný čaká so svojím dátumom a pôvodnou krajinou, na svojom mieste
    expect(r.krstLater).toEqual([
      { at: 0, dog: { id: 'stary', name: 'HLAVNY', lifeStatus: 'alive', deathDate: null, birthday: '2020-02-03', country: 'Slovakia', photoUrl: null, publicId: null } },
      { at: 1, dog: { ...pes('a'), country: 'Slovakia' } },
    ]);
    expect(miestoVZivote(r.krstLater, 0)).toBe(2);
    expect(spojSvorku(r)!.extraDogs.map((d) => d.id)).toEqual(['stary', 'a']);
    expect(spojSvorku(r)!.mainDogPos).toBe(2);
  });

  it('zápis na server vidí len psov krstu a dvaja s rovnakým menom si držia vlastný riadok', () => {
    useDogyptStore.setState(stav({
      dogName: 'Amálka', ...{ dogPhotoUrl: 'https://res/a.webp' }, guestIds: { [MAIN_DOG_ID]: 'db-ziva', z: 'db-zosnula' },
      extraDogs: [pes('z', { name: 'Amálka', lifeStatus: 'deceased' }), pes('e', { name: 'Esi', lifeStatus: 'deceased' })],
    }));
    nechajNaNeskor([MAIN_DOG_ID]);
    expect(mena()).toEqual(['Amálka']);
    expect(useDogyptStore.getState().guestIds[MAIN_DOG_ID]).toBe('db-ziva');
    vratCakajucich();
    expect(mena()).toEqual(['Amálka', 'Amálka', 'Esi']);
    expect(useDogyptStore.getState().krstLater).toEqual([]);
  });

  it('ďalší pes bez dátumu nededí narodenie prvého, krajinu áno', () => {
    useDogyptStore.setState(stav({ selections: { country: 'Czech Republic', birthdayYear: '2026', birthdayMonth: '08', birthdayDay: '10' }, extraDogs: [pes('esi', { lifeStatus: 'deceased' }), pes('b', { birthday: '2015-05-06' })] }));
    const [prvy, esi, b] = readSvorka().map((d) => d.selections);
    expect(prvy.birthdayYear).toBe('2026');
    expect(esi).toEqual({ country: 'Czech Republic' });
    expect([b.birthdayYear, b.birthdayMonth, b.birthdayDay]).toEqual(['2015', '05', '06']);
  });

  it('fotka, ktorá sa pri rozdelení ešte nahráva, príde za svojím psom', () => {
    useDogyptStore.setState(stav({ extraDogs: [pes('b', { ...HOTOVY, photoUrl: 'blob:b' })] }));
    const hlavny = cielFotky(MAIN_DOG_ID), b = cielFotky('b');
    hlavny.write('blob:hlavny');
    nechajNaNeskor(['b']);                       // b sa stal hlavným, starý hlavný čaká
    expect(b.read()).toBe('blob:b');
    b.write('https://res/b.webp'); b.writePublicId('pid-b');
    hlavny.write('https://res/hlavny.webp'); hlavny.writePublicId('pid-hlavny');
    const s = useDogyptStore.getState();
    expect([s.dogName, s.dogPhotoUrl, s.cloudinaryPublicId]).toEqual(['B', 'https://res/b.webp', 'pid-b']);
    expect(s.krstLater.map((k) => [k.dog.name, k.dog.photoUrl, k.dog.publicId])).toEqual([['HLAVNY', 'https://res/hlavny.webp', 'pid-hlavny']]);
    vratCakajucich();
    hlavny.write('https://res/hlavny2.webp');
    expect(readSvorka().map((d) => [d.dogName, d.photo])).toEqual([['HLAVNY', 'https://res/hlavny2.webp'], ['B', 'https://res/b.webp']]);
  });

  it('náhodné svorky: rozdeliť a spojiť vráti to isté poradie a nikoho nestratí', () => {
    let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    for (let kolo = 0; kolo < 400; kolo++) {
      const n = 1 + rnd(8);
      const s = stav({ mainDogPos: rnd(n + 1), extraDogs: Array.from({ length: n }, (_, i) => pes(`p${i}`)) });
      useDogyptStore.setState(s);
      const pred = mena();
      const kluce = [MAIN_DOG_ID, ...s.extraDogs.map((d) => d.id)].filter(() => rnd(2));
      nechajNaNeskor(kluce);
      const st = useDogyptStore.getState();
      if (st.krstLater.length) {
        expect(mena()).toHaveLength(kluce.length);
        mena().forEach((m, i) => expect(pred[miestoVZivote(st.krstLater, i)]).toBe(m));
      }
      vratCakajucich();
      expect(mena()).toEqual(pred);
    }
  });
});
