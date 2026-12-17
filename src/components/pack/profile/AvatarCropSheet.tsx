// VÝREZ PROFILOVKY (17. 12. 2026, Daniela #42: profilovka v krúžku ukázala len stred fotky a hlava
// skončila mimo; Matej na návrh B „iba výrez profilovky": „Urob to").
//
// Po výbere fotky v UPRAVIŤ PROFIL: POPUP s kruhovým výrezom — ťahaním posunúť, posuvníkom
// (na PC aj kolieskom) priblížiť, ULOŽIŤ nahrá už orezaný štvorec. Výrez aj jeho prepočet na plátno
// sú tie isté ako pri registrácii psa (`photoCrop.tsx`), nahráva volajúci (`uploadAvatarPhoto`).
// ⚠️ Kým sa ukladá, popup sa nezavrie — inak by nahranie dobehlo do zavretého okna bez hlásenia.
import { useCallback, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { PackPopup } from '@/components/pack/PackPopup';
import { CropArea, canvasCropToBlob } from '@/components/screens/photoCrop';
import { PACK_THEME, PACK_R, PACK_SPACE, PACK_TEXT, FONT_UI } from '@/components/pack/packTheme';
import { LAPIS, LAPIS_BTN_SHADOW } from '@/components/pack/navGoldSkin';
import { useT } from '@/i18n/LanguageContext';

const T = PACK_THEME;
const S = PACK_SPACE;

const CSS = `
.ac-body{display:flex;flex-direction:column;align-items:center;gap:${S.md}px;}
.ac-note{margin:0;font-size:${PACK_TEXT.label}px;color:${T.inkWarm};text-align:center;}
.ac-btns{display:flex;gap:${S.sm}px;width:100%;max-width:320px;}
.ac-btns button{flex:1;height:44px;border-radius:${PACK_R.field}px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:${S.xs}px;
  font-family:${FONT_UI};font-weight:600;font-size:${PACK_TEXT.label}px;letter-spacing:.14em;text-transform:uppercase;}
.ac-no{background:transparent;border:1.5px solid ${LAPIS.edge};color:${LAPIS.edge};}
.ac-ok{background:${LAPIS.grad};border:1px solid ${LAPIS.deep};box-shadow:${LAPIS_BTN_SHADOW};color:${LAPIS.ink};}
.ac-btns button:disabled{opacity:.5;cursor:default;}
`;

/** `src` = object URL vybranej (už zmenšenej) fotky. `onSave` dostane orezaný štvorec a sám ho nahrá. */
export function AvatarCropSheet({ src, onSave, onClose }: {
  src: string;
  onSave: (blob: Blob) => Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const tx = (key: string, fallback: string) => { const v = t(key); return v === key ? fallback : v; };
  const [crop, setCrop] = useState({ x: 0, y: 0, zoom: 1 });
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);

  const save = async () => {
    setBusy(true);
    try { await onSave(await canvasCropToBlob(src, crop)); }
    finally { setBusy(false); }
  };

  return (
    <PackPopup title={tx('pack.avatarCrop.title', 'Your photo')} onClose={close}>
      <style>{CSS}</style>
      <div className="ac-body">
        <CropArea src={src} shape="circle" value={crop} onChange={setCrop} />
        <p className="ac-note">{tx('pack.avatarCrop.hint', 'Drag the photo to move it, use the slider to zoom in.')}</p>
        <div className="ac-btns">
          <button type="button" className="ac-no" onClick={close} disabled={busy}>{tx('pack.avatarCrop.cancel', 'Cancel')}</button>
          <button type="button" className="ac-ok" onClick={save} disabled={busy}>
            {busy && <Loader2 size={14} className="animate-spin" />}
            {tx('pack.avatarCrop.save', 'Save')}
          </button>
        </div>
      </div>
    </PackPopup>
  );
}
