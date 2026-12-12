// BAZAAR — MAPOVÁ VRSTVA (12. 12. 2026): 🎁 gift · 🏷️ ostatné · 🏪 pobočka. Kreslí presne tie inzeráty, ktoré vidno v zozname roviny
// (zdieľaný stav `useBrowseResults`), takže filter typu, kategórie a okruhu platí aj na mape. Len kým je aktívna rovina BAZAAR.
import L from 'leaflet';
import { Marker } from 'react-leaflet';
import { useNavigate } from 'react-router-dom';
import { circleMarkHtml } from '@/components/pack/mapnotes/circleMark';
import { EVENT_RIM, bazaarEmoji } from '@/components/pack/mapnotes/markEmoji';
import { useBrowseResults } from '@/lib/bazaar/bazaarData';

const icons = new Map<string, L.DivIcon>();
const iconFor = (emoji: string) => {
  let i = icons.get(emoji);
  if (!i) { i = L.divIcon({ className: 'mk-wrap', html: circleMarkHtml(emoji, EVENT_RIM) }); icons.set(emoji, i); }
  return i;
};

export function BazaarMarkers() {
  const { items } = useBrowseResults();
  const navigate = useNavigate();
  return (
    <>
      {items.filter((l) => l.lat != null && l.lng != null).map((l) => (
        <Marker key={l.id} position={[l.lat as number, l.lng as number]} icon={iconFor(bazaarEmoji(l.offer_type, l.seller_kind))}
          eventHandlers={{ click: () => navigate(`/pack/bazaar/${l.id}`) }} />
      ))}
    </>
  );
}
