// ÚZKY INDEX VÝLETOV MUSÍ SEDIEŤ S PLNÝMI DÁTAMI (audit výkonu 22. 12. 2026).
// `trailIndex.generated.ts` píše `plany/gen-hero-trails.mjs` z `heroJourneys.ts` (RUČNÝ súbor) a `heroTrails.generated.ts`.
// Kto upraví cestu v heroJourneys.ts a generátor nespustí, nechal by profilu, DOG ID a SNIFFERu staré km a názvy —
// tento test to zastaví. Oprava: `node plany/gen-hero-trails.mjs` z koreňa repa.
import { describe, expect, it } from 'vitest';
import { HERO_TRAILS } from '@/data/heroTrails.generated';
import { HERO_JOURNEYS } from '@/data/heroJourneys';
import { TRAIL_INDEX } from '@/data/trailIndex.generated';
import { trailCountry } from '@/lib/countryGeo';

describe('trailIndex.generated', () => {
  const full = [...HERO_JOURNEYS, ...HERO_TRAILS];

  it('nesie tie isté výlety v tom istom poradí', () => {
    expect(TRAIL_INDEX.map((t) => t.id)).toEqual(full.map((t) => t.id));
  });

  it('polia, z ktorých sa ráta PÚTNIK a psie km, sú zhodné s plnými dátami', () => {
    const pick = (t: (typeof full)[number]) => ({
      id: t.id, name: t.name, region: t.region, km: t.km, stars: t.stars,
      ascentM: t.ascentM, acts: t.acts, author: t.author, country: trailCountry(t),
    });
    expect(TRAIL_INDEX.map(pick)).toEqual(full.map(pick));
  });
});
