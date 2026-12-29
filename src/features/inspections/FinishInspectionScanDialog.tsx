import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { QrScanner } from '@/features/gate/QrScanner';
import { FormField } from '@/components/common/FormLayout';
import { ApiErrorNotice } from '@/components/common/ApiStatus';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useCompleteInspectionScan } from '@/hooks/api/useGateApi';
import type { CompleteInspectionScanDto } from '@/services/api/gate';
import { CAMERA_MESSAGES, type CameraErrorCode } from '@/services/gateCore';
import { toastSuccess } from '@/lib/toast-helper';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Notes typed in the inspection detail, sent with the scan. Undefined when opened from the page header. */
  notes?: string;
  /** Fleet number of the inspection the dialog was opened from (shown as a reminder). */
  fleetNo?: string;
}

/**
 * The inspection team scans the fleet QR sticker on the machine when it is cleaned and repaired.
 * The server finds the machine's waiting inspection, checks the hire's MQD is complete, marks the inspection done
 * and the machine Available. Any refusal (MQD not complete, no inspection waiting, wrong QR) is shown as sent.
 */
export function FinishInspectionScanDialog({ open, onClose, notes, fleetNo }: Props) {
  const complete = useCompleteInspectionScan();
  const [manual, setManual] = useState('');
  const [done, setDone] = useState<CompleteInspectionScanDto | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [camera, setCamera] = useState<CameraErrorCode | null>(null);
  const [scanKey, setScanKey] = useState(0);
  // The detail's notes belong to its machine: "Scan another" finishes the next machine without them.
  const [withNotes, setWithNotes] = useState(true);
  const reset = () => {
    setManual(''); setDone(null); setError(null); setCamera(null); complete.reset(); setScanKey((k) => k + 1);
  };
  const close = () => { reset(); setWithNotes(true); onClose(); };
  const scanAnother = () => { reset(); setWithNotes(false); };
  const submit = async (payload: string) => {
    const text = payload.trim();
    if (!text) return;
    setError(null);
    try {
      const trimmed = withNotes ? notes?.trim() : undefined;
      const result = await complete.mutateAsync(trimmed ? { payload: text, notes: trimmed } : { payload: text });
      setDone(result);
      toastSuccess(`${result.machine.fleetNo} is Available`);
    } catch (err) {
      setError(err);
      // Let the camera read again after a refusal.
      setScanKey((k) => k + 1);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !complete.isPending) close(); }}>
      <DialogContent className="max-w-md max-sm:max-h-[100dvh] max-sm:overflow-y-auto" data-testid="finish-inspection-dialog">
        <DialogHeader>
          <DialogTitle>Finish inspection</DialogTitle>
          <DialogDescription>
            Scan the QR sticker on the machine.{fleetNo && withNotes ? ` Machine ${fleetNo}.` : ''}
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <div
            className="space-y-1 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm dark:border-emerald-800 dark:bg-emerald-950/40"
            data-testid="inspection-done"
          >
            <div className="flex items-center gap-2 font-medium text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> {done.machine.fleetNo} is Available
            </div>
            <div>Inspection {done.inspection.reference} done</div>
          </div>
        ) : (
          <div className="space-y-3">
            {error != null && <ApiErrorNotice error={error} />}
            {camera && <p className="text-xs text-amber-700 dark:text-amber-300">{CAMERA_MESSAGES[camera]}</p>}
            {open && !complete.isPending && (
              <QrScanner key={scanKey} active={open && !complete.isPending} onDecode={(t) => void submit(t)} onError={setCamera} />
            )}
            <FormField label="Or paste the QR text" htmlFor="insp-qr-manual" hint="Use this when the camera cannot read the sticker.">
              <div className="flex gap-2">
                <Input
                  id="insp-qr-manual" className="max-sm:h-11" value={manual} placeholder="AXLEOPS-FLEET:..."
                  onChange={(e) => setManual(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void submit(manual); }}
                />
                <Button type="button" className="max-sm:h-11" disabled={!manual.trim() || complete.isPending} onClick={() => void submit(manual)}>
                  {complete.isPending ? 'Finishing...' : 'Finish'}
                </Button>
              </div>
            </FormField>
          </div>
        )}
        <DialogFooter className="gap-2">
          {done && <Button type="button" variant="outline" className="max-sm:h-11 max-sm:w-full" onClick={scanAnother}>Scan another</Button>}
          <Button type="button" variant={done ? 'default' : 'outline'} className="max-sm:h-11 max-sm:w-full" disabled={complete.isPending} onClick={close}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
