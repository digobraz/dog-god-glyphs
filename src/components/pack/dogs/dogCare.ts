// KALENDÁR SVORKY — dáta (13. 12. 2026, zadanie `plany/zadanie-seria-kalendar-2026-12-13.md` §B).
//
// Tabuľka `dog_care` (migrácia 20261213): jeden riadok = jeden termín pre VIAC psov naraz. Je o PSOCH, nie o človeku
// (lock identita-cislo.md). NIE `dog_events` — ten je append-only, termín sa musí dať odškrtnúť a zmazať.
// Pripomienku posiela `notify-push` (druh `care_due`, výber v DB `care_due_events()`, migrácia 20270116).
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getSessionUser } from '@/lib/sharedFetch';
import { shareFile } from '@/lib/shareFile';

// `dog_care` nie je v generovanom `types.ts` (zosnímaný z LIVE, kde tabuľka ešte nie je) — rovnaké riešenie ako `dogEvents.ts`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;

export type CareKind = 'ticks' | 'deworm' | 'vaccine' | 'meds' | 'checkup' | 'other';
export const CARE_KINDS: { key: CareKind; en: string }[] = [
  { key: 'ticks', en: 'Ticks' },
  { key: 'deworm', en: 'Deworming' },
  { key: 'vaccine', en: 'Vaccination' },
  { key: 'meds', en: 'Medication' },
  { key: 'checkup', en: 'Check-up' },
  { key: 'other', en: 'Other' },
];
/** Kde „!“ vedie na rady a zvitky Prevencie (svet `prevention`; id zvitku = `prevention-O<okruh>-<n>`). */
export const CARE_SCROLLS: Partial<Record<CareKind, { okruh: number; n: number; circle: string }[]>> = {
  ticks: [
    { okruh: 1, n: 1, circle: 'Parasites' }, { okruh: 1, n: 2, circle: 'Parasites' }, { okruh: 1, n: 9, circle: 'Parasites' },
    { okruh: 6, n: 1, circle: 'Blood parasites' },
  ],
  deworm: [{ okruh: 1, n: 5, circle: 'Parasites' }, { okruh: 1, n: 6, circle: 'Parasites' }],
  vaccine: [
    { okruh: 2, n: 1, circle: 'Vaccination and titres' }, { okruh: 2, n: 4, circle: 'Vaccination and titres' },
    { okruh: 2, n: 7, circle: 'Vaccination and titres' },
  ],
};
/** Opakovanie v mesiacoch; `null` = nie. */
export const CARE_REPEATS: { m: number | null; key: string; en: string }[] = [
  { m: null, key: 'none', en: 'No' },
  { m: 1, key: 'month', en: 'Monthly' },
  { m: 3, key: 'q', en: 'Every 3 months' },
  { m: 12, key: 'year', en: 'Yearly' },
];
export const CARE_REMINDS: { d: number; key: string; en: string }[] = [
  { d: 0, key: 'day', en: 'On the day' },
  { d: 1, key: 'day1', en: 'A day before' },
  { d: 7, key: 'week', en: 'A week before' },
];

export interface CareRow {
  id: string;
  dog_ids: string[];
  kind: CareKind;
  label: string | null;
  due_date: string; // YYYY-MM-DD
  repeat_months: number | null;
  remind_days: number;
  done_at: string | null;
  created_at: string;
}

const COLS = 'id,dog_ids,kind,label,due_date,repeat_months,remind_days,done_at,created_at';
const CHANGED = 'dogypt:care-changed';

/** YYYY-MM-DD z miestneho dátumu (nie UTC — „16:53 UTC“ je u nás 18:53). */
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseYmd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addMonths = (s: string, n: number) => {
  const d = parseYmd(s); const day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return ymd(d);
};
/** Dní do termínu (záporné = po termíne). */
export const daysUntil = (s: string) => Math.round((parseYmd(s).getTime() - parseYmd(ymd(new Date())).getTime()) / 86400000);

export function useDogCare() {
  const [rows, setRows] = useState<CareRow[] | null>(null);
  const load = useCallback(async () => {
    const { data: { user } } = await getSessionUser();
    if (!user) { setRows([]); return; }
    const { data, error } = await sb.from('dog_care').select(COLS).eq('user_id', user.id).order('due_date', { ascending: true });
    if (!error) setRows((data || []) as CareRow[]);
    else setRows((r) => r ?? []);
  }, []);
  useEffect(() => {
    void load();
    const on = () => { void load(); };
    window.addEventListener(CHANGED, on);
    return () => window.removeEventListener(CHANGED, on);
  }, [load]);
  return { rows, reload: load };
}

const changed = () => window.dispatchEvent(new Event(CHANGED));

export async function addCare(input: Omit<CareRow, 'id' | 'done_at' | 'created_at'>): Promise<CareRow | null> {
  const { data: { user } } = await getSessionUser();
  if (!user) return null;
  const { data, error } = await sb.from('dog_care').insert({ ...input, user_id: user.id }).select(COLS).single();
  if (error) { console.warn('dog_care insert', error.message); return null; }
  changed();
  return data as CareRow;
}

/** Ďalší termín opakovania: rytmus pôvodného dátumu, ale vždy až PO dnešku — odškrtnutie po pol roku nesmie
 *  založiť termín, ktorý je hneď zase po termíne. Ráta sa z pôvodného dátumu (31. 1. → 28. 2. → 31. 3.). */
export const nextDue = (r: Pick<CareRow, 'due_date' | 'repeat_months'>, today = ymd(new Date())): string | null => {
  if (!r.repeat_months) return null;
  for (let k = 1; ; k++) { const d = addMonths(r.due_date, r.repeat_months * k); if (d > today) return d; }
};

/** Termíny bez psov za dúhovým mostom: zo spoločného zmizne, termín len pre neho sa neukáže vôbec. */
export function livingCare<T extends Pick<CareRow, 'dog_ids'>>(rows: T[], dogs: { id: string; life_status?: string | null }[]): T[] {
  const gone = new Set(dogs.filter((d) => d.life_status === 'deceased').map((d) => d.id));
  if (!gone.size) return rows;
  return rows.map((r) => ({ ...r, dog_ids: r.dog_ids.filter((id) => !gone.has(id)) })).filter((r) => r.dog_ids.length > 0);
}

/** Hotové: termín dostane `done_at`; opakovaný termín rovno založí ďalší (`nextDue`). */
export async function doneCare(r: CareRow): Promise<boolean> {
  const { error } = await sb.from('dog_care').update({ done_at: new Date().toISOString() }).eq('id', r.id);
  if (error) return false;
  const next = nextDue(r);
  if (next) {
    await addCare({ dog_ids: r.dog_ids, kind: r.kind, label: r.label, due_date: next, repeat_months: r.repeat_months, remind_days: r.remind_days });
  }
  changed();
  return true;
}

export async function deleteCare(id: string): Promise<boolean> {
  const { error } = await sb.from('dog_care').delete().eq('id', id);
  if (error) return false;
  changed();
  return true;
}

// ── EXPORT DO KALENDÁRA (jedna udalosť pre všetkých vybraných psov) ──────────────────────────────────────────
const compact = (s: string) => s.replace(/-/g, '');
const rrule = (m: number | null) => (m == null ? null : m % 12 === 0 ? `FREQ=YEARLY;INTERVAL=${m / 12}` : `FREQ=MONTHLY;INTERVAL=${m}`);
const nextDay = (s: string) => { const d = parseYmd(s); d.setDate(d.getDate() + 1); return compact(ymd(d)); };

export function googleUrl(title: string, details: string, r: Pick<CareRow, 'due_date' | 'repeat_months'>): string {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, details, dates: `${compact(r.due_date)}/${nextDay(r.due_date)}` });
  const rule = rrule(r.repeat_months);
  if (rule) q.set('recur', `RRULE:${rule}`);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
export function icsText(title: string, details: string, r: Pick<CareRow, 'id' | 'due_date' | 'repeat_months' | 'remind_days'>): string {
  const rule = rrule(r.repeat_months);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DOGYPT//Kalendar svorky//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${r.id}@dogypt.com`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compact(r.due_date)}`, `DTEND;VALUE=DATE:${nextDay(r.due_date)}`,
    `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(details)}`,
    ...(rule ? [`RRULE:${rule}`] : []),
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, `TRIGGER:${r.remind_days ? `-P${r.remind_days}D` : 'PT0S'}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

/** Odovzdá .ics — iPhone a iné kalendáre. V appke systémový hárok, na webe stiahnutie (`<a download>` v appke neurobí nič). */
export const downloadIcs = (name: string, text: string): Promise<boolean> =>
  shareFile(new Blob([text], { type: 'text/calendar;charset=utf-8' }), `${name.replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 40) || 'termin'}.ics`).catch(() => false);
