// Tenká event vrstva pre otváranie messaging overlayu (Inbox/Thread) odkiaľkoľvek v appke
// (PackNotifications dropdown, trip detail panel v PackMap.tsx, …) bez prop-drillingu cez
// PackMap (1900+ riadkov) alebo PackLayout. Design: plany/zadanie-profil-messaging-2026-07-23.md
// §10 Fable amendment — "openThread(convId) sa volá cez TEN ISTÝ event emitter z packMessaging.ts".
//
// packMessaging.ts.subscribe() je ale "dátový" emitter — no-arg callback pre zmenu dát (nová
// správa, unread count). Otvorenie overlayu potrebuje NIESŤ payload (ktoré vlákno / inbox), takže
// je to samostatný UI-intent kanál, POSTAVENÝ na rovnakom pub/sub vzore (Set<Listener>, žiadny
// globálny store) — nie duplikát, len druhý kanál pre iný typ udalosti.
export type MessagingOpenEvent =
  | { mode: 'inbox' }
  | { mode: 'thread'; convId: string; backCloses?: boolean; draft?: string };

type Listener = (ev: MessagingOpenEvent) => void;
const listeners = new Set<Listener>();

/** `backCloses` — šípka späť vo vlákne zavrie celý overlay namiesto prechodu do SPRÁV.
 *  SNIFFER (Matej 26. 9.: „bod 2 sa vráti do snifferu nie do správ").
 *  `draft` — začiatok správy v písacom poli (Market: o ktorú ponuku ide). Neodošle sa, človek ho dopíše alebo zmaže. */
export function emitOpenThread(convId: string, opts?: { backCloses?: boolean; draft?: string }): void {
  listeners.forEach((l) => l({ mode: 'thread', convId, backCloses: opts?.backCloses, draft: opts?.draft }));
}

export function emitOpenInbox(): void {
  listeners.forEach((l) => l({ mode: 'inbox' }));
}

export function onOpenMessaging(cb: Listener): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}
