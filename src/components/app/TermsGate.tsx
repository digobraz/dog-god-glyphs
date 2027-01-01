// PRAVIDLÁ SVORKY — výslovný súhlas s podmienkami v appke (31. 10. 2026, App Store 1.2 / EULA).
//
// Matej 31. 10.: „netreba mať popup … a dať súhlasím?" — pasívny riadok „Pokračovaním súhlasíš…"
// pod číslom psa je tvrdenie, nie súhlas; pri appkách s obsahom od ľudí ho recenzia Apple vracia.
// Okno zdola, tri pravidlá, odkazy na /terms a /privacy, jedno SÚHLASÍM. Bez súhlasu sa do appky nevstúpi
// („Nesúhlasím" = odhlásenie). Ukáže sa raz — a znova len keď sa zdvihne `TERMS_V`.
//
// Súhlas žije v `user_metadata.terms_ok = { v, at }` — miesto, kam už ide `app_perm` (CLAUDE.md §Identita:
// piate miesto na údaje o človeku nepribudne).
// Dve miesta volania: `AppEntry` (krok po kóde, pred povoleniami) a `PackLayout` (kto už bol prihlásený
// pred týmto krokom alebo prišla nová verzia podmienok).
import { clearCardDrafts } from '@/components/pack/dogCard/cardDraft';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { getUserShared } from '@/lib/sharedFetch';
import { useT } from '@/i18n/LanguageContext';
import { AlertIc, CheckIc, LikeHeartIc } from '@/components/app/sysSwap';
import { UvodRiadok, UvodStrana } from '@/components/app/UvodStrana';

/** Verzia podmienok, s ktorou človek súhlasí. Zdvihni pri podstatnej zmene /terms — okno sa ukáže znova. */
export const TERMS_V = 1;

export const termsOk = (u: User | null | undefined): boolean => {
  const t = (u?.user_metadata as { terms_ok?: { v?: number } } | undefined)?.terms_ok;
  return typeof t?.v === 'number' && t.v >= TERMS_V;
};

export function RulesSheet({ onDone }: { onDone: () => void }) {
  const t = useT();
  const tx = (k: string, fb: string) => { const v = t(k); return v === k ? fb : v; };
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [leaving, setLeaving] = useState(false);   // „Nesúhlasím“ najprv vysvetlí, až potom odhlási (Matej 31. 10.)

  const agree = async () => {
    if (busy) return;
    setBusy(true); setErr('');
    const { error } = await supabase.auth.updateUser({ data: { terms_ok: { v: TERMS_V, at: new Date().toISOString() } } });
    setBusy(false);
    if (error) { setErr(tx('appEntry.rules.fail', 'Could not save. Check your connection and try again.')); return; }
    onDone();
  };
  const decline = async () => {
    try { clearCardDrafts(); await supabase.auth.signOut({ scope: 'local' }); } catch { /* aj tak späť na vstup */ }
    window.location.replace('/login');
  };

  // `**slovo**` v preklade = tučné (Matej 31. 10.: „zvýrazniť boldom tie dôležité slovíčka").
  const rich = (text: string) => text.split('**').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));
  const head = (k: string, fb: string) => tx(k, fb).replace(/[.。।]\s*$/, '');
  const ikona = (n: JSX.Element) => <span className="uv-sys">{n}</span>;

  if (leaving) return (
    <UvodStrana okno title={tx('appEntry.rules.leaveTitle', 'Without the rules')}
      sub={tx('appEntry.rules.leaveText', "Without agreeing to the rules you can't enter the pack. Your dog stays on the wall.")}
      cta={tx('appEntry.rules.back', 'Back to the rules')} onCta={() => setLeaving(false)}
      link={tx('appEntry.rules.leave', 'Leave')} onLink={() => void decline()} />
  );
  return (
    <UvodStrana okno title={tx('appEntry.rules.title', 'Pack rules')}
      sub={rich(tx('appEntry.rules.together', '**We build this together.** Everything you do here serves the whole pack.'))}
      cta={tx('appEntry.rules.agree', 'I agree')} onCta={() => void agree()} busy={busy}
      link={tx('appEntry.rules.decline', "I don't agree")} onLink={() => setLeaving(true)}
      note={<>
        <p className="uv-legal">
          {tx('appEntry.rules.pre', 'I agree to the ')}
          <a href="/terms">{tx('appEntry.legal.terms', 'Terms')}</a>
          {tx('appEntry.legal.and', ' and the ')}
          <a href="/privacy">{tx('appEntry.legal.privacy', 'Privacy Policy')}</a>.
        </p>
        {err && <p className="uv-err" role="alert">{err}</p>}
      </>}>
      <UvodRiadok icon={ikona(<CheckIc size={36} />)} title={head('appEntry.rules.h1', 'Be fair.')}
        text={rich(tx('appEntry.rules.r1', 'Collect points **honestly** and **don\'t lie**. Suspicious activity will be uncovered by AINUBIS :)'))} />
      <UvodRiadok icon={ikona(<LikeHeartIc size={36} on />)} title={head('appEntry.rules.h2', 'Respect.')}
        text={rich(tx('appEntry.rules.r2', 'We don\'t tolerate **insults, violence, stalking or spam**.'))} />
      <UvodRiadok icon={ikona(<AlertIc size={36} />)} title={head('appEntry.rules.h3', 'Report & block')}
        text={rich(tx('appEntry.rules.r3', '**anything inappropriate**. You help us spot problems sooner :)'))} />
      <UvodRiadok ai text={rich(tx('appEntry.rules.r4', 'knows your dogs, DOG ID and diary to advise you precisely. **Any problem? Write to him.**'))} />
    </UvodStrana>
  );
}

/** Strážca pre `/pack`: prihlásený člen bez súhlasu aktuálnej verzie dostane okno nad všetkým.
 *  🔴 Výnimka: na SOS obrazovkách (`/pack/sos/*`) sa okno NEUKAZUJE (21. 11. 2026). Nový člen, ktorý hneď po vstupe vyhlásil
 *  stratu psa, mal stránku straty zakrytú pravidlami. Núdza má prednosť; okno sa ukáže po odchode z SOS (`need` ostáva). */
export function TermsGuard() {
  const [need, setNeed] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => {
    let off = false;
    void getUserShared().then(({ data }) => { if (!off && data.user && !termsOk(data.user)) setNeed(true); });
    return () => { off = true; };
  }, []);
  if (/^\/pack\/sos(\/|$)/.test(pathname)) return null;
  return need ? <RulesSheet onDone={() => setNeed(false)} /> : null;
}
