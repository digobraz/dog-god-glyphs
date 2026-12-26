import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mozePrepnut, sledujVyberSuboru } from '@/lib/appPrepnutie';

// 23. a 25. 12. 2026: dvom ľuďom z App Store sa appka prepla na novú verziu uprostred vstupu a začínali odznova.
const na = (cesta: string) => window.history.replaceState(null, '', cesta);

describe('prepnutie appky na novú verziu', () => {
  beforeAll(() => sledujVyberSuboru());
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-26T12:00:00Z')); na('/pack'); document.body.innerHTML = ''; });
  afterEach(() => vi.useRealTimers());

  it('na pokojnej obrazovke sa prepne', () => {
    expect(mozePrepnut()).toBe(true);
    na('/pack/map'); expect(mozePrepnut()).toBe(true);
  });

  it('pri vstupe, krste, prihlásení a platbe nikdy', () => {
    for (const c of ['/heroglyph/name', '/heroglyph/email', '/heroglyph/dogs', '/join/pack', '/join/code', '/login', '/login?app=1&joined=1', '/payment', '/welcome']) {
      na(c); expect(mozePrepnut(), c).toBe(false);
    }
  });

  it('po výbere fotky čaká 10 minút, aj keď výber otvoril kód', () => {
    vi.setSystemTime(new Date('2026-12-26T13:00:00Z'));
    document.body.innerHTML = '<input id="f" type="file" style="display:none">';
    (document.getElementById('f') as HTMLInputElement).click();
    expect(mozePrepnut()).toBe(false);
    vi.setSystemTime(new Date('2026-12-26T13:09:59Z')); expect(mozePrepnut()).toBe(false);
    vi.setSystemTime(new Date('2026-12-26T13:10:01Z')); expect(mozePrepnut()).toBe(true);
  });

  it('rozpísaný text neprepíše, prázdne pole nevadí', () => {
    vi.setSystemTime(new Date('2026-12-26T15:00:00Z'));
    document.body.innerHTML = '<textarea></textarea><input type="email">';
    expect(mozePrepnut()).toBe(true);
    document.querySelector('textarea')!.value = 'Dnes sme boli'; expect(mozePrepnut()).toBe(false);
  });

  it('otvorené okno je rozrobená vec', () => {
    vi.setSystemTime(new Date('2026-12-26T16:00:00Z'));
    document.body.innerHTML = '<div role="dialog" aria-modal="true">Zápis dňa</div>';
    expect(mozePrepnut()).toBe(false);
  });
});
