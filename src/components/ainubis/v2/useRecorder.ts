// Diktafón chatu v2: MediaRecorder (webm/opus tam, kde ho prehliadač vie, inak mp4 — iPhone Safari = mp4).
// Hook len nahráva; prepis robí server (`ainubis-hlas` stt, ElevenLabs Scribe), vlákno sa o neho stará v AinubisChatV2.
import { useCallback, useEffect, useRef, useState } from 'react';
import { IS_APP, APP_PLATFORM } from '@/lib/isApp';

/** Strop jednej nahrávky (s). Server má vlastný limit na bajty, tento drží nahrávku rozumne krátku. */
const MAX_SEC = 180;
const MIMES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg;codecs=opus'];

export const recorderSupported = () =>
  typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

/** PÁD APPKY (3. 12. 2026): iPhone bez `NSMicrophoneUsageDescription` v Info.plist appku pri žiadosti
 *  o mikrofón natívne ZABIJE (iOS TCC), Android bez `RECORD_AUDIO` ticho odmietne. Povolenie má až binárka
 *  iOS 1.2 / Android 1.3 — web sa do starších dostane aktualizáciou, preto rozhoduje natívna verzia
 *  (vzor `appPush.ts`), nie príznak v kóde. Staršia appka mikrofón neukáže vôbec. */
const MIC_NATIVE_FROM: Record<string, string> = { ios: '1.2', android: '1.3' };
let micNativeOk: Promise<boolean> | null = null;
function nativeMicOk(): Promise<boolean> {
  if (!IS_APP) return Promise.resolve(true);
  micNativeOk ??= (async () => {
    try {
      const need = (MIC_NATIVE_FROM[APP_PLATFORM] ?? '999').split('.').map(Number);
      const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
      const have = (await CapacitorUpdater.current()).native.split('.').map(Number);
      for (let i = 0; i < Math.max(have.length, need.length); i++) {
        const x = have[i] || 0, y = need[i] || 0;
        if (x !== y) return x > y;
      }
      return true;
    } catch { return false; }
  })();
  return micNativeOk;
}

/** Smie sa ukázať mikrofón? Na webe = podpora MediaRecorder, v appke navyše natívna verzia s povolením. */
export function useMicAvailable(): boolean {
  const [ok, setOk] = useState(() => recorderSupported() && !IS_APP);
  useEffect(() => {
    if (!IS_APP || !recorderSupported()) return;
    let live = true;
    void nativeMicOk().then((v) => { if (live) setOk(v); });
    return () => { live = false; };
  }, []);
  return ok;
}

function pickMime(): string {
  const ok = (m: string) => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } };
  return MIMES.find(ok) ?? '';
}

export interface Recording { blob: Blob; mime: string; sec: number; url: string }

export function useRecorder() {
  const [active, setActive] = useState(false);
  const [sec, setSec] = useState(0);
  const [denied, setDenied] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const t0Ref = useRef(0);
  const tickRef = useRef<number | undefined>(undefined);
  const resolveRef = useRef<((r: Recording | null) => void) | null>(null);
  const cancelledRef = useRef(false);

  const release = useCallback(() => {
    window.clearInterval(tickRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recRef.current = null;
    setActive(false);
  }, []);

  const start = useCallback(async (): Promise<boolean> => {
    if (recRef.current || !recorderSupported() || !(await nativeMicOk())) return false;
    setDenied(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = pickMime();
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      cancelledRef.current = false;
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        const type = rec.mimeType || mime || 'audio/mp4';
        const took = Math.max(1, Math.round((Date.now() - t0Ref.current) / 1000));
        const blob = new Blob(chunksRef.current, { type });
        const done = resolveRef.current;
        resolveRef.current = null;
        release();
        if (cancelledRef.current || !blob.size) done?.(null);
        else done?.({ blob, mime: type, sec: took, url: URL.createObjectURL(blob) });
      };
      recRef.current = rec;
      t0Ref.current = Date.now();
      rec.start();
      setSec(0);
      setActive(true);
      tickRef.current = window.setInterval(() => {
        const s = Math.round((Date.now() - t0Ref.current) / 1000);
        setSec(s);
        if (s >= MAX_SEC) { try { rec.stop(); } catch { /* už skončila */ } }
      }, 250);
      return true;
    } catch {
      setDenied(true);
      release();
      return false;
    }
  }, [release]);

  /** Zastaví a vráti nahrávku (`null` pri zrušení / prázdnej). */
  const stop = useCallback((): Promise<Recording | null> => new Promise((resolve) => {
    const rec = recRef.current;
    if (!rec || rec.state === 'inactive') { resolve(null); return; }
    resolveRef.current = resolve;
    try { rec.stop(); } catch { resolveRef.current = null; release(); resolve(null); }
  }), [release]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    const rec = recRef.current;
    if (rec && rec.state !== 'inactive') { try { rec.stop(); } catch { release(); } } else release();
  }, [release]);

  // Odchod z obrazovky nesmie nechať mikrofón bežať.
  useEffect(() => () => {
    cancelledRef.current = true;
    try { recRef.current?.stop(); } catch { /* nič nebeží */ }
    release();
  }, [release]);

  return { active, sec, denied, start, stop, cancel };
}
