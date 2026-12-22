// „Dnes“ je MIESTNY deň, nie UTC (audit 22. 12. 2026): `toISOString().slice(0,10)` dá v SR medzi
// polnocou a 1:00/2:00 ešte včerajšok — plán na dnes sa tváril ako minulosť a naopak.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { todayKey, isPlanDay } from '@/components/pack/diary/diaryModel';

describe('todayKey', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('skladá deň z miestnych zložiek dátumu', () => {
    vi.useFakeTimers();
    // Miestna polnoc + 30 min: v každom pásme východne od UTC je to v UTC ešte včera.
    vi.setSystemTime(new Date(2026, 11, 22, 0, 30, 0));
    expect(todayKey()).toBe('2026-12-22');
    // Miestnych 23:30: v každom pásme západne od UTC je to v UTC už zajtra.
    vi.setSystemTime(new Date(2026, 11, 22, 23, 30, 0));
    expect(todayKey()).toBe('2026-12-22');
    expect(isPlanDay('2026-12-22')).toBe(false);
    expect(isPlanDay('2026-12-23')).toBe(true);
  });

  it('dopĺňa nuly', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 5, 12, 0, 0));
    expect(todayKey()).toBe('2027-01-05');
  });
});
