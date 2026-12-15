import { SHEET_PALE, SHEET_CARVE } from '@/components/screens/flowPaleSkin';
import { SHEET_MEDAL } from '@/components/screens/flowMedallion';
import { Sheets } from '@/lib/styleOnce';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useDogyptStore } from '@/store/dogyptStore';
import { PageTopBar } from '@/components/PageTopBar';
import { NEW_HEROFLOW } from '@/lib/flowMode';
import { CropArea, canvasCropAndUpload, BackNextButtons } from '@/components/screens/photoCrop';
import { PH_CSS } from '@/components/screens/PhotoScreen';
import { FlowMedallion } from '@/components/screens/flowMedallion';
import { hekthorFace } from '@/lib/hekthorFaces';
import hekthorImg from '@/assets/hekthor.png';
import { useT } from '@/i18n/LanguageContext';
import { track } from '@/lib/analytics';
import { useFlowGuard } from '@/hooks/useFlowGuard';

// ── /heroglyph/crop — doladenie fotky do kruhu, až za skladaním heroglyfu.
//
// Vzniklo 28. 8. 2026. Predtým stál výrez v tom istom kroku ako nahrávanie: dva
// úkony naraz na najtvrdšej bráne flow. Nahrávanie ostalo prvým krokom, výrez
// prišiel sem — tesne pred odhalenie, kde fotku prvýkrát vidno v kartuši.
//
// Kto fotku preskočil, tento krok nedostane — preskočí sa rovno na odhalenie.
// Back: /heroglyph/dog-character  ·  Continue: /heroglyph/reveal
export function CropScreen() {
  const flowOk = useFlowGuard();
  const navigate = useNavigate();
  const t = useT();
  const sessionId = useDogyptStore((s) => s.sessionId);
  const dogPhotoUrl = useDogyptStore((s) => s.dogPhotoUrl);
  const setDogPhotoUrl = useDogyptStore((s) => s.setDogPhotoUrl);
  const setCloudinaryPublicId = useDogyptStore((s) => s.setCloudinaryPublicId);
  const setCertCropData = useDogyptStore((s) => s.setCertCropData);
  const setGridCropData = useDogyptStore((s) => s.setGridCropData);

  const [crop, setCrop] = useState({ x: 0, y: 0, zoom: 1 });
  const [saving, setSaving] = useState(false);

  const finish = async () => {
    setSaving(true);
    try {
      // Zdroj je tu už Cloudinary URL, nie blob — funkcia si sama nastaví
      // crossOrigin, inak by plátno bolo znečistené a uloženie by zlyhalo.
      const result = await canvasCropAndUpload(dogPhotoUrl, crop, sessionId);
      setCloudinaryPublicId(result.publicId);
      setDogPhotoUrl(result.secureUrl);
    } catch (err) {
      // Nepodarený výrez nesmie zastaviť flow — pôvodná fotka je použiteľná.
      console.error('[crop] výrez zlyhal, ostáva pôvodná fotka:', err);
    }
    setCertCropData(crop);
    setGridCropData(crop);
    track('photo_cropped');
    navigate('/heroglyph/reveal');
  };

  // Bez fotky nie je čo orezávať — krok sa preskočí, ako keby nebol.
  // Presmerovanie patrí do efektu: volanie navigate priamo v tele komponentu
  // mení stav routera počas vykresľovania a React na to nadáva.
  useEffect(() => {
    if (flowOk && !dogPhotoUrl) navigate('/heroglyph/reveal', { replace: true });
  }, [flowOk, dogPhotoUrl, navigate]);

  if (!flowOk || !dogPhotoUrl) return null;

  // Celá obrazovka (Matej 15. 11. 2026: heroflow nie je v blokoch) — rozloženie 1:1 s krokom fotky.
  if (NEW_HEROFLOW) {
    return (
      <div className="hf-pale flex flex-col h-[100dvh] overflow-hidden">
        <Sheets list={[SHEET_PALE, SHEET_MEDAL, SHEET_CARVE]} /><style>{PH_CSS}</style>
        <div className="hf-topbar flex-shrink-0">
          <PageTopBar brandBack onBack={() => navigate('/heroglyph/dog-character')} />
        </div>
        <div className="hf-stage">
          <div className="ph-col">
            <FlowMedallion src={hekthorFace('crop')} size={96} className="hf-medal" />
            <h2 className="ph-h">{t('heroglyph.flow.photo.adjustTitle')}</h2>
            <p className="ph-p">{t('heroglyph.flow.photo.adjustHint')}</p>
            <div className="ph-plate ph-crop">
              <CropArea src={dogPhotoUrl} shape="circle" value={crop} onChange={setCrop} />
            </div>
          </div>
        </div>
        <button type="button" className="hf-cta hf-dock" onClick={finish} disabled={saving}>
          {saving ? t('heroglyph.flow.photo.saving') : t('heroglyph.flow.photo.next')}
        </button>
      </div>
    );
  }

  return (
    <div className="dark-bg flex flex-col h-[100dvh] overflow-hidden">
      <div className="hf-topbar flex-shrink-0">
        <PageTopBar brandBack={NEW_HEROFLOW} onBack={() => navigate('/heroglyph/dog-character')} />
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-4 min-h-0 pb-3">
        <div className="w-full max-w-xl flex flex-col items-center gap-3 md:gap-4 min-h-0">

          <div
            className="w-full rounded-2xl flex-shrink overflow-hidden"
            style={{ background: 'var(--brand-gradient)' }}
          >
            <div className="px-4 py-5 md:p-6 flex flex-col items-center gap-2">
              <img src={hekthorImg} alt="HEKTHOR" className="w-20 h-20 md:w-28 md:h-28 object-contain" />
              <h2
                className="text-lg md:text-2xl font-bold uppercase tracking-wider text-center text-white drop-shadow-sm"
                style={{ fontFamily: "'Cinzel', serif" }}
              >
                {t('heroglyph.flow.photo.adjustTitle')}
              </h2>
              <p
                className="text-white/70 text-sm text-center"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {t('heroglyph.flow.photo.adjustHint')}
              </p>
            </div>
          </div>

          <motion.div
            className="w-full rounded-2xl border-2 border-border/40 papyrus-bg p-3 md:p-4 flex-shrink-0"
            style={{ position: 'relative' }}
            initial={{ opacity: 0, top: 12 }}
            animate={{ opacity: 1, top: 0 }}
            transition={{ duration: 0.35, delay: 0.1 }}
          >
            <div className="flex flex-col gap-2 md:gap-3 items-center">
              <CropArea src={dogPhotoUrl} shape="circle" value={crop} onChange={setCrop} />
              <BackNextButtons
                onBack={() => navigate('/heroglyph/dog-character')}
                onNext={finish}
                nextDisabled={saving}
                backLabel={t('heroglyph.flow.photo.back')}
                nextLabel={saving ? t('heroglyph.flow.photo.saving') : t('heroglyph.flow.photo.next')}
              />
            </div>
          </motion.div>

        </div>
      </div>
    </div>
  );
}
