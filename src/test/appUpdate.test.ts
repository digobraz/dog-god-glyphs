import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Appka v poslednom kroku: nová verzia je stiahnutá a človek odchádza do Fotiek alebo do pošty.
const up = vi.hoisted(() => ({
  notifyAppReady: vi.fn(async () => {}), current: vi.fn(async () => ({ native: '1.2', bundle: { id: 'builtin' } })), list: vi.fn(async () => ({ bundles: [] as unknown[] })),
  download: vi.fn(async () => ({ id: 'nova' })), set: vi.fn(async () => {}), next: vi.fn(async () => {}), delete: vi.fn(async () => {}),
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

  it('uprostred vstupu odchod do Fotiek ani do pošty appku neprepne, po vstupe áno', async () => {
    na('/heroglyph/name'); await spusti();
    expect(up.download).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('dogypt_app_next')).toBe('nova');   // ďalší štart ju zapne aj bez odchodu
    odid(); na('/heroglyph/email'); odid(); na('/join/code'); odid(); na('/heroglyph/dogs'); odid();
    expect(up.set).not.toHaveBeenCalled();
    na('/pack'); odid();
    expect(up.set).toHaveBeenCalledWith({ id: 'nova' });
    odid(); expect(up.set).toHaveBeenCalledTimes(1);
  });

  it('natívne next() sa nevolá: Capgo by ho zaplo pri každom odchode, na Androide aj pri výbere fotky', async () => {
    na('/pack'); await spusti();
    document.body.innerHTML = '<input type="file" style="display:none">'; document.querySelector('input')!.click(); odid();
    expect(up.set).not.toHaveBeenCalled();
    expect(up.next).not.toHaveBeenCalled();
  });

  it('čakajúca verzia sa zapne hneď pri ďalšom štarte', async () => {
    localStorage.setItem('dogypt_app_next', 'nova'); up.list.mockResolvedValueOnce({ bundles: [{ id: 'nova', status: 'success' }] });
    na('/heroglyph/name'); await spusti();
    expect(up.set).toHaveBeenCalledWith({ id: 'nova' }); expect(up.download).not.toHaveBeenCalled();
  });
});
