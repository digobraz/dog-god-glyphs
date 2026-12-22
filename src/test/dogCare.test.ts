import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { icsText, livingCare, nextDue } from '@/components/pack/dogs/dogCare';

describe('kalendár psa', () => {
  it('ďalší termín je vždy po dnešku a drží rytmus pôvodného dátumu', () => {
    expect(nextDue({ due_date: '2026-12-20', repeat_months: 1 }, '2026-12-22')).toBe('2027-01-20');
    expect(nextDue({ due_date: '2026-06-20', repeat_months: 1 }, '2026-12-22')).toBe('2027-01-20');
    expect(nextDue({ due_date: '2026-01-31', repeat_months: 1 }, '2026-02-01')).toBe('2026-02-28');
    expect(nextDue({ due_date: '2026-01-31', repeat_months: 1 }, '2026-03-01')).toBe('2026-03-31');
    expect(nextDue({ due_date: '2027-01-10', repeat_months: 12 }, '2026-12-22')).toBe('2028-01-10');
    expect(nextDue({ due_date: '2026-12-20', repeat_months: null }, '2026-12-22')).toBeNull();
  });
  it('pes za dúhovým mostom v termínoch nie je', () => {
    const dogs = [{ id: 'a', life_status: 'alive' }, { id: 'b', life_status: 'deceased' }];
    expect(livingCare([{ dog_ids: ['a', 'b'] }, { dog_ids: ['b'] }, { dog_ids: ['a'] }], dogs)).toEqual([{ dog_ids: ['a'] }, { dog_ids: ['a'] }]);
  });
  it('.ics má celodennú udalosť, opakovanie a escapované čiarky', () => {
    const t = icsText('Kliešte: Hektor, Luna', 'x', { id: '1', due_date: '2026-12-31', repeat_months: 3, remind_days: 1 });
    expect(t).toContain('DTSTART;VALUE=DATE:20261231'); expect(t).toContain('DTEND;VALUE=DATE:20270101');
    expect(t).toContain('RRULE:FREQ=MONTHLY;INTERVAL=3'); expect(t).toContain('Hektor\\, Luna'); expect(t).toContain('TRIGGER:-P1D');
  });
});
