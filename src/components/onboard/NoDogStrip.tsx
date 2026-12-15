import { useEffect, useState } from 'react';
import { fillUrl } from '@/services/cloudinaryService';
import { EDGE_BASE } from '@/lib/env';

// ════════════════════════════════════════════════════════════════════════════
// PÁS PSOV NA 3B „NEMÁM PSA“ (15. 12. 2026)
// Matej: *„medzi text a CTA… točiaca sa planétka so psami (bez interaktivity a nadpisov)“* → *„dajme ten pás psov,
// niečo ľahšie“*. Planétka (DogPlanetLab) je 3D guľa s ~1000 dlaždicami, sem by bola ťažká.
// Materiál karty = karta kotúča krstu (KrstReel `.kr2-card`): papyrus, lapisový lem, odliatok, pilulka čísla.
// Bez klikania (pointer-events: none), plynie sám; pri „obmedziť pohyb“ stojí. Bez psov sa nevykreslí nič.
// ════════════════════════════════════════════════════════════════════════════

type WallRow = { pack_number: number | null; dog_name: string | null; cloudinary_main_url: string | null };
type Tile = { n: number; name: string; photo: string };

const MAX = 16;
const SEC_PER_DOG = 3;

export function NoDogStrip() {
  const [dogs, setDogs] = useState<Tile[] | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`${EDGE_BASE}/get-grid-dogs?tiers=all`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: WallRow[]) => {
        if (!alive || !Array.isArray(rows)) return;
        // Najnovší psi steny — človek bez psa vidí, že sieň žije.
        const list = rows
          .filter((r) => r.pack_number != null && r.cloudinary_main_url)
          .sort((a, b) => (b.pack_number as number) - (a.pack_number as number))
          .slice(0, MAX)
          .map((r) => ({ n: r.pack_number as number, name: (r.dog_name || "").toUpperCase(), photo: fillUrl(r.cloudinary_main_url as string, 280, 280) || (r.cloudinary_main_url as string) }));
        setDogs(list);
      })
      .catch(() => { if (alive) setDogs([]); });
    return () => { alive = false; };
  }, []);

  if (dogs && dogs.length === 0) return null;
  const row = dogs ?? [];

  return (
    <div className="nd-strip" aria-hidden>
      <style>{STRIP_CSS}</style>
      {/* Zoznam dvakrát za sebou: posun o polovicu = bezšvová slučka. */}
      <div className="nd-row" style={{ animationDuration: `${Math.max(row.length, 6) * SEC_PER_DOG}s` }}>
        {[...row, ...row].map((d, i) => (
          <div key={`${d.n}-${i}`} className="nd-card">
            <img src={d.photo} alt="" loading="lazy" draggable={false} />
            <span className="nd-n">#{d.n}</span>
            {d.name && <span className="nd-nm">{d.name}</span>}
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
.nd-row { display: flex; gap: 12px; width: max-content; padding: 4px 0 8px; animation: nd-run linear infinite; }
.nd-card { position: relative; flex: none; width: 136px; height: 136px; border-radius: 12px; overflow: hidden;
  background: #FBF5E6; border: 2px solid #14325A; box-shadow: 0 4px 0 #0b1d36; }
.nd-card img { width: 100%; height: 100%; object-fit: cover; display: block; }
.nd-n { position: absolute; left: 4px; top: 4px; background: rgba(0,0,0,.55); color: #fff; border-radius: 999px; padding: 2px 8px;
  font: 600 12px/1.3 'Fira Sans', 'Space Grotesk', sans-serif; font-variant-numeric: tabular-nums; }
@keyframes nd-run { from { transform: translateX(0); } to { transform: translateX(calc(-50% - 6px)); } }
@media (prefers-reduced-motion: reduce) { .nd-row { animation: none; } }
.nd-nm { position: absolute; left: 50%; bottom: 6px; transform: translateX(-50%); max-width: calc(100% - 12px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  background: rgba(0,0,0,.55); color: #fff; border-radius: 999px; padding: 4px 8px; font-family: 'LT Museum', 'Cinzel', serif; font-weight: 700; font-size: 12px; line-height: 1; letter-spacing: .08em; }
@media (max-height: 760px) { .nd-strip { height: 124px; } .nd-card { width: 112px; height: 112px; } }
`;
