// MARKET — MAPOVÁ VRSTVA (12. 12. 2026, kresby a rozostup 23. 12.). Kreslí presne tie ponuky, ktoré vidno v zozname roviny
// (zdieľaný stav `useBrowseResults`), takže filter typu, kategórie a okruhu platí aj na mape. Len kým je aktívna rovina Market.
// Poloha je zaokrúhlená na ~1 km, preto ponuky z jedného mesta stoja na TOM ISTOM bode: rozložia sa do špirály okolo neho,
// inak by šla ťuknúť len tá navrchu.
import L from 'leaflet';
import { Marker } from 'react-leaflet';
import { useNavigate } from 'react-router-dom';
import { CIRCLE_MARK_CSS, circleMarkHtml } from '@/components/pack/mapnotes/circleMark';
import { MARKET_RIM } from '@/components/pack/mapnotes/markEmoji';
import { sysSrc } from '@/components/pack/SysIcon';
import { useBazaarCatalog, useBrowseResults } from '@/lib/bazaar/bazaarData';

const STEP_PX = 19;            // polomer špirály rastie s odmocninou poradia ⇒ značky (30 px) sa ani v dvadsiatke neprekryjú
const ANGLE = 2.399963;        // zlatý uhol
const spot = (i: number): [number, number] => {
  const r = STEP_PX * Math.sqrt(i) * 1.6;
  return [Math.round(r * Math.cos(i * ANGLE)), Math.round(r * Math.sin(i * ANGLE))];
};
const icons = new Map<string, L.DivIcon>();
function iconFor(file: string, i: number): L.DivIcon {
  const key = `${file}:${i}`;
  let ic = icons.get(key);
  if (!ic) {
    const [dx, dy] = spot(i);
    ic = L.divIcon({ className: 'mk-wrap', iconSize: [0, 0], iconAnchor: [-dx, -dy], html: circleMarkHtml(`<img src="${sysSrc(file)}" alt="">`, MARKET_RIM, ' mk-circle--svc') });
    icons.set(key, ic);
  }
  return ic;
}

export function BazaarMarkers() {
  const { items } = useBrowseResults();
  const { types, categories } = useBazaarCatalog();
  const navigate = useNavigate();
  const seen = new Map<string, number>();
  return (
    <>
      <style>{CIRCLE_MARK_CSS}</style>
      {items.map((l) => {
        const at = `${l.lat},${l.lng}`;
        const i = seen.get(at) ?? 0;
        seen.set(at, i + 1);
        // Dar a Hľadám nesú kresbu typu (na mape je dôležitejšie, že je to zadarmo), ostatné kresbu kategórie.
        const byType = l.offer_type === 'gift' || l.offer_type === 'wanted';
        const file = (byType ? types.find((x) => x.id === l.offer_type)?.icon : categories.find((x) => x.id === l.category_id)?.icon) ?? 'market';
        return (
          <Marker key={l.id} position={[l.lat, l.lng]} icon={iconFor(file, i)} title={l.title}
            eventHandlers={{ click: () => navigate(`/pack/bazaar/${l.id}`) }} />
        );
      })}
    </>
  );
}
