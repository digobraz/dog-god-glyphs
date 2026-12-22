// ── ČLENSKÉ KÚPENÉ V APPKE (22. 12. 2026, Matej „ok ideme na to“) ─────────────────────────────────
// App Store / Google Play cez `@capgo/native-purchases`. Nákup overí a hodnosť zapíše server (edge `vstupne-obchod`),
// telefón o hodnosti nerozhoduje. Zadanie `plany/zadanie-platby-2026-11-11.md` §4.3.
//
// 🔴 PENIAZE NESMÚ ZMIZNÚŤ: nákup sa v telefóne uzavrie až PO zápise na serveri. Keď server neodpovie, obchod ho ponúka
//    znova pri ďalšom otvorení appky (`startObchod`) a Google ho bez potvrdenia do 3 dní vráti.
// 🔴 `HAS_STORE` (nie `IS_APP`): staršie balíky appky modul nemajú a nesmú o platbe povedať nič.
import type { Transaction } from '@capgo/native-purchases';
import { supabase } from '@/integrations/supabase/client';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env';
import { APP_PLATFORM, HAS_STORE } from '@/lib/isApp';
import { resetSeals } from '@/components/pack/profile/sealStore';

export type StoreRank = 'akolyta' | 'knaz' | 'vezir';
/** Vezír od 111 € (id `farao`) sa v appke nepredáva, ostáva na webe. */
export const STORE_RANKS: StoreRank[] = ['akolyta', 'knaz', 'vezir'];
/** ID produktu v oboch obchodoch = `lookup_key` v Stripe (server z neho číta hodnosť). */
const produkt = (r: StoreRank) => `rank_${r}_month`;
/** Základný plán predplatného v Google Play. */
const PLAN = 'mesacne';
const IOS = APP_PLATFORM === 'ios';
export const OBCHOD_MENO = IOS ? 'App Store' : 'Google Play';

// Modul sa vracia len vo vnútri `m`: holý Capacitor modul vrátený z `await` by dostal volanie `.then()` a spadol.
const modul = () => import('@capgo/native-purchases');

export type Dovod = 'iny_ucet' | 'bez_uctu' | 'neplatny' | 'nezaplatene' | 'skus';
export interface StavClenstva {
  rank: string; zdroj: 'stripe' | 'apple' | 'google' | 'manual' | null; do: string | null; obnovuje: boolean | null;
  /** Čo hodnosť dáva PODĽA SERVERA (`ainubis_config`), nech appka nesľubuje, čo je vypnuté. */
  ponuka?: Partial<Record<string, { model: string | null; kredity: number | null }>>;
}
type Odpoved = StavClenstva & { vysledky: { ok: boolean; dovod?: Dovod }[] };

async function volaj<T>(body: Record<string, unknown>): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const tok = data.session?.access_token;
  if (!tok) throw new Error('login');
  const r = await fetch(`${SUPABASE_URL}/functions/v1/vstupne-obchod`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${tok}` }, body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`vstupne-obchod ${r.status}`);
  return await r.json() as T;
}

/** Odkiaľ mám občianstvo a dokedy. `null` = server neodpovedal. */
export const mojeClenstvo = () => volaj<StavClenstva>({ action: 'stav' }).catch(() => null);

const naServer = (t: Transaction) => (IOS
  ? (t.jwsRepresentation ? { p: 'apple', jws: t.jwsRepresentation } : null)
  : (t.purchaseToken ? { p: 'google', token: t.purchaseToken } : null));

/** Pošle nákupy na server a uzavrie tie, o ktorých server rozhodol. `skus` ostáva otvorený a príde znova. */
async function over(ts: Transaction[]): Promise<Odpoved | null> {
  const platne = ts.filter((t) => naServer(t));
  if (!platne.length) return null;
  const o = await volaj<Odpoved>({ action: 'over', nakupy: platne.slice(0, 10).map(naServer) });
  if (IOS) {
    const m = await modul();
    for (const [i, t] of platne.slice(0, 10).entries()) {
      if (o.vysledky[i] && o.vysledky[i].dovod !== 'skus') await m.NativePurchases.finishTransaction({ transactionId: t.transactionId }).catch(() => {});
    }
  }
  if (o.vysledky.some((v) => v.ok)) resetSeals();
  return o;
}

/** Ceny z obchodu (mena a tvar podľa krajiny účtu). Prázdne = obchod neodpovedá alebo produkty ešte neschválil. */
export async function ponuka(): Promise<Partial<Record<StoreRank, string>>> {
  const m = await modul();
  const { products } = await m.NativePurchases.getProducts({ productIdentifiers: STORE_RANKS.map(produkt), productType: m.PURCHASE_TYPE.SUBS });
  const out: Partial<Record<StoreRank, string>> = {};
  for (const p of products) {
    // Android vracia v `identifier` ID plánu a produkt v `planIdentifier`; iPhone produkt v `identifier`.
    const r = STORE_RANKS.find((x) => produkt(x) === p.identifier || produkt(x) === p.planIdentifier);
    if (r && p.priceString) out[r] = p.priceString;
  }
  return out;
}

/** Aktívne predplatné v Google Play: zmena hodnosti ho musí NAHRADIŤ, inak by človek platil dve. Apple to rieši sám (jedna skupina). */
async function nahradit(rank: StoreRank) {
  if (IOS) return {};
  const m = await modul();
  const { purchases } = await m.NativePurchases.getPurchases({ productType: m.PURCHASE_TYPE.SUBS, onlyCurrentEntitlements: true });
  const stary = purchases.find((p) => /^rank_/.test(p.productIdentifier) && p.productIdentifier !== produkt(rank) && p.purchaseToken);
  return stary ? { oldPurchaseToken: stary.purchaseToken, oldProductIdentifier: stary.productIdentifier, replacementMode: 'WITH_TIME_PRORATION' as const } : {};
}

/** `overuje` = peniaze odišli, server ešte nepotvrdil (zapíše sa pri ďalšom otvorení). */
export type Nakup = 'ok' | 'zrusene' | 'caka' | 'iny_ucet' | 'overuje' | 'chyba';

export async function kup(rank: StoreRank): Promise<Nakup> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) return 'chyba';
  let t: Transaction;
  try {
    const m = await modul();
    t = await m.NativePurchases.purchaseProduct({
      productIdentifier: produkt(rank), planIdentifier: PLAN, productType: m.PURCHASE_TYPE.SUBS,
      appAccountToken: uid, autoAcknowledgePurchases: false, ...(await nahradit(rank)),
    });
  } catch (e) {
    const s = `${(e as { code?: string }).code ?? ''} ${(e as Error).message ?? ''}`;
    return /cancel/i.test(s) ? 'zrusene' : /pending/i.test(s) ? 'caka' : 'chyba';
  }
  if (!IOS && t.purchaseState !== '1') return 'caka'; // Google: 1 zaplatené, 2 čaká (hotovosť, súhlas rodiča)
  const v = (await over([t]).catch(() => null))?.vysledky[0];
  return v?.ok ? 'ok' : v?.dovod === 'iny_ucet' ? 'iny_ucet' : v?.dovod === 'nezaplatene' ? 'caka' : 'overuje';
}

/** „Obnoviť nákup“ (Apple ho vyžaduje): nový telefón, preinštalovaná appka. */
export async function obnov(): Promise<'ok' | 'nic' | 'iny_ucet' | 'chyba'> {
  try {
    const m = await modul();
    await m.NativePurchases.restorePurchases();
    const { purchases } = await m.NativePurchases.getPurchases({ productType: m.PURCHASE_TYPE.SUBS, onlyCurrentEntitlements: true });
    const o = await over(purchases.filter((p) => /^rank_/.test(p.productIdentifier)));
    if (!o) return 'nic';
    if (o.vysledky.some((v) => v.ok)) return 'ok';
    return o.vysledky.some((v) => v.dovod === 'iny_ucet') ? 'iny_ucet' : o.vysledky.some((v) => v.dovod === 'skus') ? 'chyba' : 'nic';
  } catch { return 'chyba'; }
}

/** Nastavenia predplatného v telefóne. Zrušiť ho vie len človek tam, my nie. */
export const spravuj = () => modul().then((m) => m.NativePurchases.manageSubscriptions()).catch(() => {});

// ── PO ŠTARTE ────────────────────────────────────────────────────────────────
const SYNC = 'dogypt_obchod_sync';
/** Raz za 20 hodín pošle platné nákupy na server: poistka, keby správa od obchodu nedošla. */
async function zosulad(uid: string) {
  try {
    const [kto, kedy] = (localStorage.getItem(SYNC) ?? '').split('|');
    if (kto === uid && Date.now() - Number(kedy) < 20 * 3600_000) return;
    const m = await modul();
    const { purchases } = await m.NativePurchases.getPurchases({ productType: m.PURCHASE_TYPE.SUBS, onlyCurrentEntitlements: true });
    await over(purchases.filter((p) => /^rank_/.test(p.productIdentifier)));
    localStorage.setItem(SYNC, `${uid}|${Date.now()}`);
  } catch { /* skúsi sa pri ďalšom otvorení */ }
}

let started = false;
/** Na štarte appky: počúva obnovy a dokončí nákupy, ktoré server minule nezapísal. */
export function startObchod() {
  if (!HAS_STORE || started) return;
  started = true;
  void modul().then(async (m) => {
    await m.NativePurchases.configure({ autoFinishTransactions: false });
    await m.NativePurchases.addListener('transactionUpdated', (t) => { void over([t]).catch(() => {}); });
  }).catch(() => {});
  supabase.auth.onAuthStateChange((ev, s) => {
    if (s && (ev === 'INITIAL_SESSION' || ev === 'SIGNED_IN')) window.setTimeout(() => void zosulad(s.user.id), 3000);
  });
}
