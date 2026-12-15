// ZÁPIS KRSTU NA POZADÍ (15. 12. 2026).
// Matej: *„po Pokračovať sa nečaká, chyba vráti späť“*. Odhalenie dovtedy `await`ovalo `registerFreeInApp` (čakanie na
// fotky, JWT, Turnstile, `create-checkout` s kontrolou fotky) a človek pozeral na zamrznuté tlačidlo. Teraz zápis štartuje
// a odhalenie IHNEĎ pustí kotúč; „PEČATÍM“ v kotúči je obrad, ktorý počká na výsledok. Chyba vráti človeka na odhalenie
// so správou. Logika zápisu (`registerFreeInApp`, `create-checkout`, `seal_pack_number`) sa NEMENÍ.
import { registerFreeInApp, type RegisterError } from '@/lib/appRegister';
import { markKrstSummaryPending } from '@/lib/krst';

export type SealResult = { ok: true } | { ok: false; error: RegisterError };

let inflight: Promise<SealResult> | null = null;
let last: SealResult | null = null;
let failedWith: RegisterError | null = null;

/** Spustí zápis (ak už nebeží) a vráti ho bez čakania. */
export function startKrstSeal(lang: string): Promise<SealResult> {
  if (inflight) return inflight;
  last = null; failedWith = null;
  const p: Promise<SealResult> = registerFreeInApp(lang, { krst: true })
    .then((r): SealResult => {
      if (r.ok) {
        // Kto po zapečatení odíde pred Dnešným sumárom, uvidí ho pri prvom návrate (Matej 13. 12.).
        markKrstSummaryPending();
        return { ok: true };
      }
      return { ok: false, error: r.error ?? 'save' };
    })
    .catch((): SealResult => ({ ok: false, error: 'save' }))
    .then((res) => {
      last = res; inflight = null;
      if (res.ok === false) failedWith = res.error;
      return res;
    });
  inflight = p;
  return p;
}

/** Výsledok zápisu pre kotúč: beží → jeho promise, hotový → výsledok, nikdy nespustený → null. */
export function krstSealResult(): Promise<SealResult> | null {
  return inflight ?? (last ? Promise.resolve(last) : null);
}

/** Chyba posledného zápisu — prečíta ju odhalenie po návrate z kotúča (a zmaže ju). */
export function takeKrstSealError(): RegisterError | null {
  const e = failedWith; failedWith = null;
  return e;
}
