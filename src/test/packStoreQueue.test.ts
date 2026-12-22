// Fronta zápisov /pack (audit 22. 12. 2026): postgrest-js vracia PÁD SIETE ako `{ error }` s prázdnym
// `code`. Taká operácia musí vo fronte OSTAŤ; zahodiť sa smie len to, čo DB naozaj odmietla (kód).
// A pri zmene účtu sa fronta aj stav predošlého človeka zmažú — nie pri obnove tokenu toho istého.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({
  uid: 'user-a' as string | null,
  result: { error: null } as { error: null | { message: string; code?: string } },
  calls: [] as string[],
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: h.uid ? { user: { id: h.uid, email: 'a@example.com' } } : null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    from: (tbl: string) => ({
      upsert: async () => { h.calls.push(`upsert:${tbl}`); return h.result; },
      delete: () => ({ match: async () => { h.calls.push(`delete:${tbl}`); return h.result; } }),
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
    }),
  },
}));
vi.mock('@/lib/packAnalytics', () => ({ trackPack: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/services/cloudinaryService', () => ({ uploadPackTripPhoto: vi.fn() }));
vi.mock('@/components/pack/addtrip/photoOptimize', () => ({ takeUploadBlob: vi.fn() }));
vi.mock('@/lib/bigStore', () => ({ bigGet: async () => null, bigSet: async () => true, bigDel: async () => {} }));

import { flushQueue, handleAuthChange, pendingSyncCount, PACK_KEYS } from '@/lib/packStore';
import { trackPack } from '@/lib/packAnalytics';

const QUEUE = 'trp-sync-queue-v1';
const OWNER = 'trp-owner-uid-v1';
const op = (slug: string) => ({ kind: 'upsert', tbl: 'trip_walked', row: { trip_slug: slug }, onConflict: 'user_id,trip_slug' });
const seed = (...slugs: string[]) => localStorage.setItem(QUEUE, JSON.stringify(slugs.map(op)));

describe('packStore — fronta zápisov', () => {
  beforeEach(() => {
    handleAuthChange('SIGNED_OUT', null);   // vynuluje pamäť modulu medzi testami
    localStorage.clear();
    h.uid = 'user-a'; h.result = { error: null }; h.calls = [];
    vi.mocked(trackPack).mockClear();
  });

  it('úspešný zápis z fronty odíde', async () => {
    seed('a', 'b');
    expect(await flushQueue()).toBe(2);
    expect(pendingSyncCount()).toBe(0);
  });

  it('pád siete (prázdny code) operáciu NEZAHODÍ a frontu zastaví', async () => {
    seed('a', 'b');
    h.result = { error: { message: 'TypeError: Failed to fetch', code: '' } };
    expect(await flushQueue()).toBe(0);
    expect(pendingSyncCount()).toBe(2);
    expect(h.calls).toHaveLength(1);                 // po prvom páde sa ďalej neskúša
    expect(trackPack).not.toHaveBeenCalled();         // žiadna hláška „zmena sa neuložila“
    // sieť je späť → tie isté operácie prejdú
    h.result = { error: null };
    expect(await flushQueue()).toBe(2);
    expect(pendingSyncCount()).toBe(0);
  });

  it('chyba bez poľa code sa berie ako sieť', async () => {
    seed('a');
    h.result = { error: { message: 'boom' } };
    await flushQueue();
    expect(pendingSyncCount()).toBe(1);
  });

  it('vypršaný token (PGRST301/303) operáciu drží', async () => {
    seed('a');
    for (const code of ['PGRST301', 'PGRST303']) {
      h.result = { error: { message: 'JWT expired', code } };
      await flushQueue();
      expect(pendingSyncCount()).toBe(1);
    }
  });

  it('odmietnutie DB (23505, 42501) operáciu zahodí a pokračuje ďalšou', async () => {
    for (const code of ['23505', '42501']) {
      seed('a', 'b');
      h.calls = [];
      h.result = { error: { message: 'rejected', code } };
      expect(await flushQueue()).toBe(0);
      expect(pendingSyncCount()).toBe(0);
      expect(h.calls).toHaveLength(2);
    }
    expect(trackPack).toHaveBeenCalledWith('pack_write_rejected', expect.objectContaining({ tbl: 'trip_walked' }));
  });
});

describe('packStore — zmena účtu', () => {
  beforeEach(() => {
    handleAuthChange('SIGNED_OUT', null);
    localStorage.clear();
    h.uid = 'user-a'; h.result = { error: { message: 'offline', code: '' } }; h.calls = [];
  });

  const fill = async () => {
    seed('a');
    localStorage.setItem(PACK_KEYS.walked, '["a"]');
    localStorage.setItem(PACK_KEYS.triplist, '{"a":{"tripId":"a"}}');
    localStorage.setItem(PACK_KEYS.localTrails, '[{"id":"verejny"}]');
    localStorage.setItem(PACK_KEYS.openTripsCollapsed, '1');
    await flushQueue();                               // user-a si lokálny stav privlastní
    expect(localStorage.getItem(OWNER)).toBe('user-a');
  };

  it('obnova tokenu a INITIAL_SESSION toho istého človeka nezmažú nič', async () => {
    await fill();
    handleAuthChange('TOKEN_REFRESHED', 'user-a');
    handleAuthChange('INITIAL_SESSION', 'user-a');
    handleAuthChange('SIGNED_IN', 'user-a');
    handleAuthChange('INITIAL_SESSION', null);        // štart bez relácie nie je odhlásenie
    expect(pendingSyncCount()).toBe(1);
    expect(localStorage.getItem(PACK_KEYS.walked)).toBe('["a"]');
  });

  it('SIGNED_OUT (aj vypršaný token) frontu a stav NEZMAŽE — ten istý človek ich po prihlásení odošle', async () => {
    await fill();
    handleAuthChange('SIGNED_OUT', null);
    expect(pendingSyncCount()).toBe(1);
    expect(localStorage.getItem(PACK_KEYS.walked)).toBe('["a"]');
    expect(localStorage.getItem(OWNER)).toBe('user-a');
    handleAuthChange('SIGNED_IN', 'user-a');
    expect(pendingSyncCount()).toBe(1);
  });

  it('odhlásenie A a prihlásenie B: fronta a stav A zmiznú, verejná cache a preferencie ostanú', async () => {
    await fill();
    handleAuthChange('SIGNED_OUT', null);
    handleAuthChange('SIGNED_IN', 'user-b');
    expect(pendingSyncCount()).toBe(0);
    expect(localStorage.getItem(PACK_KEYS.walked)).toBeNull();
    expect(localStorage.getItem(PACK_KEYS.triplist)).toBeNull();
    expect(localStorage.getItem(OWNER)).toBe('user-b');
    expect(localStorage.getItem(PACK_KEYS.localTrails)).toBe('[{"id":"verejny"}]');
    expect(localStorage.getItem(PACK_KEYS.openTripsCollapsed)).toBe('1');
  });

  it('iný človek na tom istom zariadení nezdedí frontu (ani po reloade, len podľa OWNER_KEY)', async () => {
    await fill();
    // reload: pamäť modulu je preč, ostal len localStorage → simulujeme prihlásenie user-b
    handleAuthChange('SIGNED_IN', 'user-b');
    expect(pendingSyncCount()).toBe(0);
    expect(localStorage.getItem(PACK_KEYS.walked)).toBeNull();
    expect(localStorage.getItem(OWNER)).toBe('user-b');
    // a zápisy user-b už idú normálne
    seed('b');
    h.uid = 'user-b'; h.result = { error: null };
    expect(await flushQueue()).toBe(1);
  });

  it('návštevník bez účtu (lokálny režim) o stav pri SIGNED_OUT nepríde', () => {
    localStorage.setItem(PACK_KEYS.walked, '["x"]');
    handleAuthChange('SIGNED_OUT', null);
    expect(localStorage.getItem(PACK_KEYS.walked)).toBe('["x"]');
  });
});

describe('packStore — koncepty pri zmene účtu (2. kolo auditu)', () => {
  beforeEach(() => {
    handleAuthChange('SIGNED_OUT', null);
    localStorage.clear();
  });

  it('odhlásenie toho istého človeka koncept NEZMAŽE, prihlásenie iného áno', () => {
    handleAuthChange('SIGNED_IN', 'user-a');
    localStorage.setItem('dogypt-diary-draft-v1', '{"text":"A píše"}');
    localStorage.setItem('ainubis.conv', 'conv-a');
    handleAuthChange('SIGNED_OUT', null);              // napr. vypršaný token
    expect(localStorage.getItem('dogypt-diary-draft-v1')).toBe('{"text":"A píše"}');
    handleAuthChange('SIGNED_IN', 'user-a');           // ten istý späť → koncept ostáva
    expect(localStorage.getItem('dogypt-diary-draft-v1')).toBe('{"text":"A píše"}');
    handleAuthChange('SIGNED_OUT', null);
    handleAuthChange('SIGNED_IN', 'user-b');           // iný človek → koncept aj vlákno A preč
    expect(localStorage.getItem('dogypt-diary-draft-v1')).toBeNull();
    expect(localStorage.getItem('ainubis.conv')).toBeNull();
  });
});
