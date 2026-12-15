
// ════════════════════════════════════════════════════════════════════════════
// PÁS PSOV NA 3B „NEMÁM PSA“ (15. 12. 2026)
// Matej: *„medzi text a CTA… točiaca sa planétka so psami (bez interaktivity a nadpisov)“* → *„dajme ten pás psov,
// niečo ľahšie“*. Planétka (DogPlanetLab) je 3D guľa s ~1000 dlaždicami, sem by bola ťažká.
// Materiál karty = karta kotúča krstu (KrstReel `.kr2-card`): papyrus, lapisový lem, odliatok, pilulka čísla.
// Bez klikania (pointer-events: none), plynie sám; pri „obmedziť pohyb“ stojí.
// ════════════════════════════════════════════════════════════════════════════

// 15. 12. v2 — Matej: *„ten pás nefunguje dlho sa načíta dal by som tam konkrétne foto psov možno 10… aj s hektorom,
// daisy, simba, belga, taiko kylie, nerko… nech to neseká a nemusí načítavať“* → PEVNÝCH 10 psov zo steny, fotky
// 240 px webp v balíku appky (public/onboard/nodog/, spolu ~88 kB). Žiadna sieť, žiadny Cloudinary, žiadny edge.
const DOGS: { n: number; name: string }[] = [
  { n: 1, name: 'HEKTHOR' }, { n: 4, name: 'TAIKO' }, { n: 6, name: 'DAISY' }, { n: 22, name: 'SIMBA' }, { n: 5, name: 'KYLIE' },
  { n: 24, name: 'NERKO' }, { n: 42, name: 'BELGA' }, { n: 2, name: 'THOR' }, { n: 3, name: 'HARRY' }, { n: 7, name: 'MIA' },
];
const SEC_PER_DOG = 3;

/** Uvítanie si fotky stiahne a dekóduje vopred, kým človek číta — po „Nemám psa“ je pás hneď hotový. */
let preloaded = false;
export function preloadNoDogStrip() {
  if (preloaded) return; preloaded = true;
  for (const d of DOGS) { const i = new Image(); i.decoding = "async"; i.src = `/onboard/nodog/${d.n}.webp`; }
}

export function NoDogStrip() {
  return (
    <div className="nd-strip" aria-hidden>
      <style>{STRIP_CSS}</style>
      {/* Zoznam dvakrát za sebou: posun o polovicu = bezšvová slučka. */}
      <div className="nd-row" style={{ animationDuration: `${DOGS.length * SEC_PER_DOG}s` }}>
        {[...DOGS, ...DOGS].map((d, i) => (
          <div key={`${d.n}-${i}`} className="nd-card">
            <img src={`/onboard/nodog/${d.n}.webp`} alt="" width={136} height={136} decoding="async" draggable={false} />
            <span className="nd-n">#{d.n}</span>
            <span className="nd-nm">{d.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const STRIP_CSS = `
.nd-strip { width: 100%; height: 148px; overflow: hidden; pointer-events: none; flex: none;
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent);
          mask-image: linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent); }
.nd-row { display: flex; gap: 12px; width: max-content; padding: 4px 0 8px; animation: nd-run linear infinite; will-change: transform; transform: translate3d(0,0,0); }
.nd-card { position: relative; flex: none; width: 136px; height: 136px; border-radius: 12px; overflow: hidden;
  background: #FBF5E6; border: 2px solid #14325A; box-shadow: 0 4px 0 #0b1d36; }
.nd-card img { width: 100%; height: 100%; object-fit: cover; display: block; }
.nd-n { position: absolute; left: 4px; top: 4px; background: rgba(0,0,0,.55); color: #fff; border-radius: 999px; padding: 2px 8px;
  font: 600 12px/1.3 'Fira Sans', 'Space Grotesk', sans-serif; font-variant-numeric: tabular-nums; }
@keyframes nd-run { from { transform: translate3d(0,0,0); } to { transform: translate3d(calc(-50% - 6px),0,0); } }
@media (prefers-reduced-motion: reduce) { .nd-row { animation: none; } }
.nd-nm { position: absolute; left: 50%; bottom: 6px; transform: translateX(-50%); max-width: calc(100% - 12px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  background: rgba(0,0,0,.55); color: #fff; border-radius: 999px; padding: 4px 8px; font-family: 'LT Museum', 'Cinzel', serif; font-weight: 700; font-size: 12px; line-height: 1; letter-spacing: .08em; }
@media (max-height: 760px) { .nd-strip { height: 124px; } .nd-card { width: 112px; height: 112px; } }
`;
