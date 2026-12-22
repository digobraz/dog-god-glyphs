import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { MIN_DOG_YEAR, computeAge } from '@/lib/dogAge';

describe('pes z detstva', () => {
  it('vek psa pred rokom 1990 sa ráta', () => {
    expect(computeAge({ birthdayYear: '1974', birthdayMonth: '05', birthdayDay: '02' }, null, new Date(1988, 4, 2))?.years).toBe(14);
    expect(computeAge({ birthdayYear: String(MIN_DOG_YEAR - 1) }, null)).toBeNull();
  });
  it('server má rovnaký spodný rok ako appka', () => {
    for (const f of ['create-checkout', 'save-checkout-draft', 'get-grid-dogs']) {
      const src = readFileSync(`../supabase/functions/${f}/index.ts`, 'utf8');
      expect(src, f).toMatch(new RegExp(`(yearNum >= |y < )${MIN_DOG_YEAR}\\b`));
    }
  });
});
