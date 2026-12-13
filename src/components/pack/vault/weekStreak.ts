/**
 * SÉRIA = TÝŽDEŇ S LABKAMI (Matej 13. 12. 2026, zadanie `plany/zadanie-seria-kalendar-2026-12-13.md`).
 * Týždeň Po–Ne má 7 labiek. Labka = dokončený zvitok alebo dopočúvaný podcast
 * (`vault_reads.read_at` / `listened_at`). Čistá funkcia, miestny dátum, bez DB a bez Reactu.
 *
 *   labky týždňa = min(7, počet dokončení v týždni, počet dní týždňa, ktoré už nastali vrátane dneška)
 *   → vynechaný deň sa dá dobehnúť, dopredu sa naťahať nedá, viac ako 7 nie je.
 */
import type { ReadRow } from './vaultScrolls';

export type DayState = 'ok' | 'miss' | 'today' | 'fut';
export type WeekStreak = {
  /** Labky tohto týždňa 0–7. */
  paws: number;
  /** Stav dní Po–Ne. */
  days: DayState[];
  /** Plné týždne v rade: súvislý rad 7/7 končiaci minulým týždňom (+ aktuálny, ak je už 7/7). */
  fullWeeks: number;
  /** Aktuálny týždeň je 7/7. */
  full: boolean;
  /** Index dneška, 0 = pondelok. */
  todayIdx: number;
};

const DAY = 86400000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** Pondelok miestneho týždňa (ako čas v ms); dni sa rátajú cez kalendár, nie cez 24 h (letný čas). */
const mondayOf = (d: Date) => {
  const s = startOfDay(d);
  return new Date(s.getFullYear(), s.getMonth(), s.getDate() - ((s.getDay() + 6) % 7)).getTime();
};
const dayIdx = (d: Date, monday: number) => Math.round((startOfDay(d).getTime() - monday) / DAY);

export function weekStreak(reads: ReadRow[], now: Date = new Date()): WeekStreak {
  const thisMon = mondayOf(now);
  const todayIdx = dayIdx(now, thisMon);
  // dokončenia po týždňoch: pondelok → počet; aktuálny týždeň navyše po dňoch
  const perWeek = new Map<number, number>();
  const perDay = new Array<number>(7).fill(0);
  const add = (iso: string | null) => {
    if (!iso) return;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return;
    const mon = mondayOf(d);
    perWeek.set(mon, (perWeek.get(mon) || 0) + 1);
    if (mon === thisMon) { const i = dayIdx(d, thisMon); if (i >= 0 && i < 7) perDay[i] += 1; }
  };
  for (const r of reads) { add(r.read_at); add(r.listened_at); }

  const total = perWeek.get(thisMon) || 0;
  const elapsed = todayIdx + 1;
  const paws = Math.min(7, total, elapsed);

  // dni: ok = deň s dokončením; labky navyše (dobiehanie) vyplnia najstaršie vynechané dni
  const okDays = perDay.map((n, i) => i <= todayIdx && n > 0);
  let surplus = paws - okDays.filter(Boolean).length;
  const days: DayState[] = perDay.map((_, i) => {
    if (i > todayIdx) return 'fut';
    if (okDays[i]) return 'ok';
    if (i < todayIdx && surplus > 0) { surplus -= 1; return 'ok'; }
    return i === todayIdx ? 'today' : 'miss';
  });

  // plné týždne: dozadu od minulého týždňa, kým má týždeň aspoň 7 dokončení
  let fullWeeks = 0;
  const full = paws === 7;
  for (let k = 1; ; k++) {
    const mon = new Date(new Date(thisMon).getFullYear(), new Date(thisMon).getMonth(), new Date(thisMon).getDate() - 7 * k).getTime();
    if ((perWeek.get(mon) || 0) >= 7) fullWeeks += 1; else break;
  }
  if (full) fullWeeks += 1;
  return { paws, days, fullWeeks, full, todayIdx };
}
