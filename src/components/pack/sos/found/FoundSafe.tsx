// Karta „Bezpečné odovzdanie“ (14. 12. 2026): u nálezcu aj u majiteľa. Samostatný súbor, aby ju stránka pátrania nemusela ťahať celý tok nálezcu.
import { PACK_BOX, PACK_SPACE as S, PACK_TEXT, PACK_THEME as T } from '@/components/pack/packTheme';
import { useSosT } from '../sosShared';

const CSS = `
.fnd-safe{display:flex;flex-direction:column;gap:${S.xs}px;padding:${S.md}px;}
.fnd-safe b{font-weight:600;font-size:${PACK_TEXT.label}px;color:${T.inkStrong};}
.fnd-safe p{margin:0;font-size:${PACK_TEXT.label}px;line-height:1.4;color:${T.inkDim};}
`;

/** Karta „Bezpečné odovzdanie“ (Matej 13. 12.: *„v dogypte nebudú podvodníci“*): u nálezcu aj u majiteľa. */
export function SafeCard({ who }: { who: 'finder' | 'owner' }) {
  const s = useSosT();
  return (
    <div className="fnd-safe" style={{ ...PACK_BOX.subblock }}>
      <style>{CSS}</style>
      <b>{s('pack.sos.found.safe.title')}</b>
      <p>{s(who === 'finder' ? 'pack.sos.found.safe.finder' : 'pack.sos.found.safe.owner')}</p>
    </div>
  );
}

