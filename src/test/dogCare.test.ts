import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { icsText } from '../../../../scripts/cloudflare/ics.js';
import { icsUrl, livingCare, nextDue } from '@/components/pack/dogs/dogCare';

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
  const row = { id: '4476aa08-d6d0-43e8-96dc-f75381aed72c', due_date: '2026-12-31', repeat_months: 3, remind_days: 1 };
  const text = (r = row, t = 'Kliešte: Hektor, Luna') => icsText(new URL(icsUrl(t, 'x', r)).searchParams);
  it('udalosť pre telefón: celý deň, opakovanie, upozornenie o 9:00', () => {
    const t = text()!;
    for (const x of ['DTSTART;VALUE=DATE:20261231', 'DTEND;VALUE=DATE:20270101', 'RRULE:FREQ=MONTHLY;INTERVAL=3', 'Hektor\\, Luna', 'TRIGGER:-PT15H']) expect(t).toContain(x);
    expect(text({ ...row, remind_days: 0 })).toContain('TRIGGER:PT9H');
    expect(text({ ...row, remind_days: 7, repeat_months: 12 })).toMatch(/FREQ=YEARLY;INTERVAL=1[\s\S]*TRIGGER:-P6DT15H/);
  });
  it('adresa sa nedá zneužiť na podstrčenie riadkov ani nezmyselný dátum', () => {
    expect(text(row, 'a\r\nATTENDEE:zly')).not.toMatch(/^ATTENDEE/m);
    expect(text({ ...row, due_date: '2026-02-31' })).toBeNull();
    expect(text({ ...row, id: 'x' })).toBeNull();
    for (const l of text(row, 'Ž'.repeat(150))!.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});
