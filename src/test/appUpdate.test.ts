import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Appka v poslednom kroku: nová verzia je stiahnutá a človek odchádza do Fotiek alebo do pošty.
const up = vi.hoisted(() => ({
  notifyAppReady: vi.fn(async () => {}), current: vi.fn(async () => ({ native: '1.2', bundle: { id: 'builtin' } })), list: vi.fn(async () => ({ bundles: [] as unknown[] })),
  download: vi.fn(async () => ({ id: 'nova' })), set: vi.fn(async () => {}), next: vi.fn(async () => {}), delete: vi.fn(async () => {}),
  setMultiDelay: vi.fn(async () => {}), cancelDelay: vi.fn(async () => {}),
}));
vi.mock('@/lib/isApp', () => ({ IS_APP: true, APP_PLATFORM: 'ios' }));
vi.mock('@/lib/env', () => ({ APP_DEV: false }));
vi.mock('@capgo/capacitor-updater', () => ({ CapacitorUpdater: up }));
vi.mock('@capacitor/core', () => ({ CapacitorHttp: { get: vi.fn(async () => ({ status: 200, data: { version: 'nova-verzia', minNative: '1.0', files: [] } })) } }));

const odid = () => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); };
const na = (c: string) => window.history.replaceState(null, '', c);

describe('aktualizácia appky', () => {
  beforeEach(() => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-26T12:00:00Z')); vi.resetModules(); localStorage.clear(); document.body.innerHTML = '';
    Object.values(up).forEach((f) => f.mockClear());
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ version: 'stara' }))));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const spusti = async () => { const m = await import('@/lib/appUpdate'); m.startAppUpdate(); await vi.advanceTimersByTimeAsync(20_000); };

  /** Je teraz závora? Rozhoduje posledné volanie — tak to vidí aj natívna časť, keď appka ide do pozadia. */
  const zavora = () => (up.setMultiDelay.mock.invocationCallOrder.at(-1) ?? 0) > (up.cancelDelay.mock.invocationCallOrder.at(-1) ?? 0);

  it('uprostred vstupu drží závora, na FEEDe sa zdvihne a pri ďalšom vstupe spadne znova', async () => {
    na('/heroglyph/name'); await spusti();
    expect(up.setMultiDelay).toHaveBeenCalledWith({ delayConditions: [{ kind: 'kill' }] });
    expect(up.setMultiDelay.mock.invocationCallOrder[0]).toBeLessThan(up.next.mock.invocationCallOrder[0]);   // závora pred next()
    expect(localStorage.getItem('dogypt_app_next')).toBe('nova');   // ďalší štart ju zapne aj bez odchodu
    for (const c of ['/heroglyph/email', '/join/code', '/heroglyph/dogs', '/login']) { na(c); await vi.advanceTimersByTimeAsync(1100); expect(zavora(), c).toBe(true); }
    na('/pack'); await vi.advanceTimersByTimeAsync(1100); expect(zavora()).toBe(false);
    na('/heroglyph/krst'); await vi.advanceTimersByTimeAsync(1100); expect(zavora()).toBe(true);
  });

  it('výber fotky zavrie závoru hneď v tom ťuku, na Androide je to už odchod do pozadia', async () => {
    na('/pack'); await spusti(); expect(zavora()).toBe(false);
    document.body.innerHTML = '<input type="file" style="display:none">'; document.querySelector('input')!.click();
    expect(zavora()).toBe(true);
  });

  it('z kódu sa verzia pri odchode nikdy nezapína: v pozadí sa neohlási a Capgo ju zahodí', async () => {
    na('/pack'); await spusti(); odid(); await vi.advanceTimersByTimeAsync(5000);
    expect(up.next).toHaveBeenCalledTimes(1); expect(up.set).not.toHaveBeenCalled();
  });

  it('čakajúca verzia sa zapne hneď pri ďalšom štarte', async () => {
    localStorage.setItem('dogypt_app_next', 'nova'); up.list.mockResolvedValueOnce({ bundles: [{ id: 'nova', status: 'success' }] });
    na('/heroglyph/name'); await spusti();
    expect(up.set).toHaveBeenCalledWith({ id: 'nova' }); expect(up.download).not.toHaveBeenCalled();
  });
});
