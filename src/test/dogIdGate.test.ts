// BRÁNA MARKETU = 100 % DOG ID (Matej 12. 12. 2026). Appka ráta percento z `PROGRESS_STEPS`, server z tabuľky `bazaar_gate_fields`
// (migrácia 20270120_market_live). Do 23. 12. 2026 mal server 37 polí a appka 33: človek so 100 % by dostal odmietnutie.
//
// 🔴 PADOL TI TENTO TEST? Zmenil si, čo sa ráta do DOG ID. Oprav zoznam tu A na DEV aj LIVE:
//   insert into bazaar_gate_fields (field) values ('nové.pole');   /   delete from bazaar_gate_fields where field = 'staré.pole';
// (Keď Matej bránu medzitým zmäkčil a v tabuľke je menej polí, nové pole tam nedávaj a uprav len tento zoznam.)
import { describe, expect, it } from 'vitest';
import { PROGRESS_STEPS } from '@/components/pack/dogQuiz';

const GATE = [
  'basics.size', 'basics.neutered', 'basics.origin', 'basics.since', 'basics.chip',
  'howWorks.fitness', 'howWorks.range', 'howWorks.obedience', 'howWorks.recall', 'howWorks.alone',
  'social.dogs', 'social.kids', 'social.cats', 'social.strangers',
  'temperament.tags', 'temperament.fears', 'temperament.triggers',
  'health.weightKg', 'health.allergies', 'health.conditions', 'health.meds', 'health.ownerPhone', 'health.vetContact', 'health.backupContact',
  'food.feeding', 'food.mealsPerDay', 'food.portion', 'food.walks', 'nature.role', 'nature.element',
  'will.heirName', 'will.heirEmail', 'will.letter',
];

describe('brána Marketu', () => {
  it('server a appka rátajú to isté 100 % DOG ID', () => {
    expect(PROGRESS_STEPS.map((s) => s.field).sort()).toEqual([...GATE].sort());
  });
});
