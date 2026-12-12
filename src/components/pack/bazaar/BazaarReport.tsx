// BAZAAR — NAHLÁSIŤ inzerát alebo pobočku (kolo 2, 12. 12. 2026). Žiadny nový mechanizmus: ide cez EXISTUJÚCE `report_content`
// (`packMessaging.reportContent`, tabuľka `pack_reports`, ping `notify-report`) s novými druhmi `bazaar_listing` / `bazaar_branch`.
// Dôvody a texty sú tie isté ako pri správach (`pack.msg.reportReason*`). Vlastný inzerát nahlásiť nemožno (DB aj UI).
import { useState } from 'react';
import { PackPopup } from '@/components/pack/PackPopup';
import { PF_FIELD_CSS, FONT_UI, PACK_SPACE as S, PACK_TEXT, PACK_THEME as T } from '@/components/pack/packTheme';
import { reportContent, type ReportReason } from '@/components/pack/messaging/packMessaging';
import { BAZAAR_CSS, Chip, useBazaarTx } from './bazaarUi';

const REASONS: Array<[ReportReason, string, string]> = [
  ['spam', 'pack.msg.reportReasonSpam', 'Spam or advertising'],
  ['unsafe', 'pack.msg.reportReasonUnsafe', 'Unsafe for people or dogs'],
  ['not_dog_related', 'pack.msg.reportReasonNotDogRelated', 'Not dog related'],
  ['harassment', 'pack.msg.reportReasonHarassment', 'Harassment or abuse'],
  ['other', 'pack.msg.reportReasonOther', 'Something else'],
];

export function ReportButton({ kind, refId, label }: { kind: 'bazaar_listing' | 'bazaar_branch'; refId: string; label?: string }) {
  const { tx } = useBazaarTx();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <>
      <style>{BAZAAR_CSS}</style>
      {done
        ? <p className="bz-note" role="status">{tx('pack.bazaar.report.done', 'Thanks. We will take a look.')}</p>
        : <button type="button" className="bz-link" onClick={() => setOpen(true)}>{label ?? tx('pack.bazaar.report', 'Report')}</button>}
      {open && <ReportSheet kind={kind} refId={refId} onClose={() => setOpen(false)} onDone={() => { setOpen(false); setDone(true); }} />}
    </>
  );
}

function ReportSheet({ kind, refId, onClose, onDone }: { kind: 'bazaar_listing' | 'bazaar_branch'; refId: string; onClose: () => void; onDone: () => void }) {
  const { tx } = useBazaarTx();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    if (!reason || busy) return;
    setBusy(true); setErr(null);
    try { await reportContent(kind, refId, reason, note.trim() || undefined); onDone(); }
    catch { setErr(tx('pack.msg.reportFailed', 'Could not send the report. Check your connection and try again.')); setBusy(false); }
  };
  return (
    <PackPopup title={tx('pack.bazaar.report', 'Report')} onClose={onClose}>
      <style>{PF_FIELD_CSS}{BAZAAR_CSS}</style>
      <div className="bz" style={{ paddingTop: S.xs }}>
        <p className="bz-note" style={{ fontFamily: FONT_UI, fontSize: PACK_TEXT.body, color: T.inkStrong }}>{tx('pack.msg.reportReasonPrompt', 'Why are you reporting this?')}</p>
        <div className="bz-wrap">{REASONS.map(([id, k, fb]) => <Chip key={id} on={reason === id} onClick={() => setReason(id)}>{tx(k, fb)}</Chip>)}</div>
        <textarea className="pf-field" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)}
          placeholder={tx('pack.msg.reportNotePlaceholder', 'Anything we should know (optional)')} style={{ width: '100%', padding: S.md, fontFamily: FONT_UI, fontSize: PACK_TEXT.body, color: T.inkStrong }} />
        {err && <p className="bz-note bz-note--bad" role="alert">{err}</p>}
        <button type="button" className="pk-b3 pk-b3--lapis" disabled={!reason || busy} onClick={() => void send()}>{tx('pack.bazaar.report.send', 'Send report')}</button>
      </div>
    </PackPopup>
  );
}
