// homeGeo — poloha MESTA z profilu pre upozornenia „v okolí“ (13. 12. 2026, `plany/komunikacia-kroky-2026-12-13.md` krok 1).
// Matej: *„myslím že to v profile máme už ale môžme tam pridať (i) že dostane správu ak by sa v jeho okolí stratil pes“*.
// Pole 📍 Mesto je voľný text; pri uložení ho Mapy.com prevedie na obec a súradnice sa zaokrúhlia na 2 desatinné
// miesta (~1 km) — presná adresa sa nikam neukladá. Server (`sos_push_targets`, `danger_push_targets`) z nich
// vyberie ľudí bez appky do okolia straty a pošle im mail. Nové miesto na údaje nevzniká: `pack_profiles.human`.
import { MAPY_API_KEY, MAPY_BASE } from '@/lib/env';

export type HomeGeo = { home_lat?: number; home_lng?: number };

// Rovnaké meno obce je vo viacerých krajinách (Trnava = SK mesto aj CZ obec pri Třebíči, zachytené 13. 12.):
// berie sa prvá obec v krajine človeka (`human.nationality`, predvolene SK), až potom hocijaká.
export async function homeGeoOf(city: string, lang: string, country = 'SK'): Promise<HomeGeo> {
  const q = city.trim();
  if (q.length < 2) return { home_lat: undefined, home_lng: undefined };
  try {
    const res = await fetch(`${MAPY_BASE}/v1/geocode?query=${encodeURIComponent(q)}&lang=${encodeURIComponent(lang)}&limit=10&type=regional.municipality&type=regional.municipality_part&apikey=${MAPY_API_KEY}`);
    type It = { position?: { lat?: number; lon?: number }; regionalStructure?: { type?: string; isoCode?: string }[] };
    const items = (await res.json() as { items?: It[] }).items ?? [];
    const cc = country.toUpperCase();
    const inCountry = (it: It) => it.regionalStructure?.some((r) => r.type === 'regional.country' && r.isoCode?.toUpperCase() === cc);
    const p = (items.find(inCountry) ?? items[0])?.position;
    if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return { home_lat: undefined, home_lng: undefined };
    return { home_lat: Math.round((p.lat as number) * 100) / 100, home_lng: Math.round((p.lon as number) * 100) / 100 };
  } catch { return { home_lat: undefined, home_lng: undefined }; }
}
