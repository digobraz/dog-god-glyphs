import "@testing-library/jest-dom";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// Node 25+ má vlastný experimentálny globál `localStorage` (bez --localstorage-file je undefined)
// a ten prekryje jsdom-ový — testy stráže úložiska potom padajú na `localStorage.clear`.
// Vrátime skutočný jsdom Storage (stráž patchuje Storage.prototype, preto nie vlastný objekt).
{
  const dom = (globalThis as any).jsdom;
  for (const name of ["localStorage", "sessionStorage"] as const) {
    if (!(globalThis as any)[name] && dom?.window?.[name]) {
      Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: dom.window[name] });
    }
  }
  if (!(globalThis as any).Storage && dom?.window?.Storage) (globalThis as any).Storage = dom.window.Storage;
}
