import { EDGE_BASE, SUPABASE_ANON_KEY } from '@/lib/env';
import { supabase } from '@/integrations/supabase/client';
import { useDogyptStore } from '@/store/dogyptStore';
import { readSvorka, svorkaDogPayload, waitForStablePhotos } from '@/lib/flowSvorka';
import { getStoredRef } from '@/lib/refCapture';
import { getAttribution } from '@/lib/attribution';
import { track } from '@/lib/analytics';
import { turnstileToken } from '@/lib/turnstile';

// ════════════════════════════════════════════════════════════════════════════
// APPKA: REGISTRÁCIA ZADARMO (7. 11. 2026)
// ────────────────────────────────────────────────────────────────────────────
// Zadanie `plany/zadanie-appka-free-registracia-iap-2026-11-07.md`, nákres
// `plany/nakresy/registracia-appka-2026-11-07/index.html` (obrazovky roz, kod).
// V appke sa heroflow NEKONČÍ pokladňou: odhalenie zapíše psov ako hosťa
// (`create-checkout tier:'guest'`, rovnaké telo ako `FlowStayScreen`), pošle kód
// na e-mail (`app-login send`) a krok KÓD v `AppEntry` založí účet.
// Spoločné veci prvého otvorenia (volanie `app-login`, rozpracovaný kód) žijú
// tu, aby ich flow nemusel ťahať celý `AppEntry`.
// ════════════════════════════════════════════════════════════════════════════

export type PubDog = { n: number; name: string | null; photo: string | null };
export type Sent = {
  masked: string; codeLength: number; dogs: PubDog[]; entered?: number; email?: string;
  /** Kód potvrdzuje uloženie heroglyfu z flowu (krok „Ulož heroglyf“), nie obyčajný vstup. */
  save?: boolean;
};

export async function callLogin(body: Record<string, unknown>): Promise<{ status: number; data: Record<string, unknown> }> {
  // Posielanie kódu = mail z nášho Resendu → Turnstile token (bez kľúča null, server vtedy nekontroluje).
  if (body.action === 'send' && body.cfToken === undefined) {
    const cfToken = await turnstileToken('applogin_send');
    if (cfToken) body = { ...body, cfToken };
  }
  const res = await fetch(`${EDGE_BASE}/app-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify(body),
  });
  let data: Record<string, unknown> = {};
  try { data = await res.json(); } catch { /* prázdne telo */ }
  return { status: res.status, data };
}

/** ROZPRACOVANÝ KÓD PREŽIJE ODCHOD DO MAILU (Matej 20. 10. 2026: „vždy keď odídem zo safari a prídem,
 *  tak stratím postup a kód tam nedokážem dať"). Človek MUSÍ odísť do schránky — a keď sa medzitým
 *  stránka či WebView načíta znova, krok KÓD sa vráti sám. Platí hodinu (dlhšie kód aj tak neplatí).
 *  Ukladá sa len zamaskovaný mail a verejné psy; pri ceste mailom aj zadaný mail — ten je človekov. */
const PENDING_KEY = 'dogypt_app_pending_v1';
const PENDING_MS = 60 * 60_000;
export const savePending = (s: Sent | null) => {
  try {
    if (s) localStorage.setItem(PENDING_KEY, JSON.stringify({ s, at: Date.now() }));
    else localStorage.removeItem(PENDING_KEY);
  } catch { /* súkromné okno */ }
};
export const readPending = (): Sent | null => {
  try {
    const j = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null') as { s: Sent; at: number } | null;
    return j && Date.now() - j.at < PENDING_MS ? j.s : null;
  } catch { return null; }
};

export type RegisterError = 'photo' | 'email' | 'save' | 'send' | 'lost' | 'rejected';

/** Zapíše psov z flowu ako hostí a pošle kód na e-mail z flowu. Store NEČISTÍ — to až po overení kódu
 *  (kým človek nezadá kód, môže sa vrátiť opraviť e-mail a flow má ešte dáta). */
/** `opts.onboard` = nový onboarding (10. 12. 2026): psi idú BEZ heroglyfu, server ich označí ako nezapečatených. */
export async function registerFreeInApp(lang: string, opts: { onboard?: boolean; krst?: boolean; sendCode?: boolean; human?: Record<string, unknown> } = {}): Promise<{ ok: boolean; error?: RegisterError; rejected?: string[] }> {
  const s = useDogyptStore.getState();
  const email = s.email.trim();
  if (!s.dogName) return { ok: false, error: 'lost' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'email' };
  try {
    const dogs = readSvorka();
    track('app_register_guest', { dogs: dogs.length });
    const stable = await waitForStablePhotos();
    if (stable.some((d) => d.photo?.startsWith('blob:'))) return { ok: false, error: 'photo' };
    // 🔒 Prihlásený (krst v appke) posiela JWT — `create-checkout` zapečatí nezapečateného psa zo Vstupu len
    //    s dôkazom vlastníctva (prihlásenie e-mailom zápisu alebo id riadku z tohto prehliadača). Test 13. 12. 2026.
    const token = await supabase.auth.getSession().then((r) => r.data.session?.access_token ?? null, () => null);
    const res = await fetch(`${EDGE_BASE}/create-checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({
        tier: 'guest',
        ...(opts.onboard ? { onboard: true } : {}),
        newsConsent: false,
        email,
        // Pôvodný e-mail zápisu: pri OPRAVE preklepu ním edge preukáže, že riadok psa je náš (viď create-checkout).
        guestEmail: s.guestEmail || undefined,
        ownerName: s.ownerName,
        dogs: stable.map((d) => svorkaDogPayload(d, s.ownerName, 0)),
        cloudinaryExtras: s.extraPhotos.filter((u) => u && !u.startsWith('blob:')),
        refCode: getStoredRef(),
        language: lang,
        cfToken: (await turnstileToken('guest_register')) ?? undefined,
        ...getAttribution(),
      }),
    });
    const data = res.ok ? await res.json() : null;
    if (data?.tier !== 'guest') {
      const err = res.ok ? null : await res.json().catch(() => null);
      console.error('create-checkout (app guest) failed:', res.status, err?.error);
      return { ok: false, error: err?.error === 'invalid_input' ? 'email' : 'save' };
    }
    const ids: string[] = Array.isArray(data.dogIds) ? data.dogIds : [];
    useDogyptStore.getState().setGuest(
      Object.fromEntries(stable.map((d, i) => [d.flowId, ids[i]]).filter(([, id]) => !!id)),
      email,
    );
    if (data.numbers && typeof data.numbers === 'object') useDogyptStore.getState().setGuestNumbers(data.numbers);
    // Onboarding: AINUBIS fotku zamietol ⇒ kód sa NEPOSIELA, človek sa vráti na fotku (Matej 11. 12. 2026).
    const rej: string[] = Array.isArray(data.rejected) ? data.rejected : [];
    if (rej.length) {
      const flowOf = new Map(stable.map((d, i) => [ids[i], d.flowId]));
      return { ok: false, error: 'rejected', rejected: rej.map((id) => flowOf.get(id)).filter((x): x is string => !!x) };
    }
    // KRST (12. 12. 2026): človek je už prihlásený — kód sa neposiela, čísla sú v `guestNumbers`.
    if (opts.krst) return { ok: true };
  } catch (e) {
    console.error('app register (guest) error:', e);
    return { ok: false, error: 'save' };
  }
  // Vstup (13. 12. 2026): zápis (e-mail + psi na serveri) je na konci kroku Tvoji psi, KÓD až po otázkach —
  // príde, keď ho človek naozaj potrebuje, a nesie aj odpovede na vzťah a záujmy (`sendLoginCode`).
  if (opts.sendCode === false) return { ok: true };
  return sendLoginCode(lang, email, opts.human);
}

/** VSTUP krok 3 (13. 12. 2026): e-mail na server hneď po „Ja, psíčkar" — neoverený účet bez psa (`app-login` lead).
 *  Vráti id účtu, len keď ho server práve založil (pri preklepe ho ďalšie volanie s `prevId` zmaže). Zlyhanie
 *  človeka nezdrží — zápis v kroku 4 a kód po otázkach fungujú aj bez leadu. */
export async function saveLead(lang: string, d: { email: string; name: string; now: number; passed: number; prevId?: string }): Promise<string | null> {
  try {
    const { data } = await callLogin({ action: 'lead', email: d.email.trim().toLowerCase(), name: d.name, now: d.now, passed: d.passed, lang,
      ...(d.prevId ? { prevId: d.prevId } : {}), cfToken: (await turnstileToken('applogin_lead')) ?? undefined });
    return typeof data.id === 'string' ? data.id : null;
  } catch { return null; }
}

/** Pošle prihlasovací kód a zapamätá si čakajúce overenie. `human` = odpovede o človeku zo Vstupu:
 *  server ich zapíše len tam, kde ešte nič nie je; po overení ich prepíše `saveHuman` z tohto zariadenia
 *  (kto kód overí na inom zariadení, nepríde o ne — inak Služobník LVL 0). */
export async function sendLoginCode(lang: string, email: string, human?: Record<string, unknown>): Promise<{ ok: boolean; error?: RegisterError }> {
  try {
    const { data } = await callLogin({ action: 'send', email: email.trim().toLowerCase(), lang, ...(human ? { human } : {}) });
    if (!data.ok) return { ok: false, error: 'send' };
    savePending({
      masked: String(data.masked), codeLength: Number(data.codeLength) || 6, dogs: [], email: email.trim().toLowerCase(), save: true,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: 'send' };
  }
}
