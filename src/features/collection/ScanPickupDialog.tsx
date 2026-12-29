import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { QrScanner } from '@/features/gate/QrScanner';
import { FormField } from '@/components/common/FormLayout';
import { ApiErrorNotice } from '@/components/common/ApiStatus';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useConfirmCollectionScan } from '@/hooks/api/useCollectionApi';
import { toastSuccess } from '@/lib/toast-helper';
import type { CollectionNoteDto } from '@/services/api/collection';
import type { CollectionNote } from '@/types/collection';

interface ScanPickupDialogProps {
  open: boolean;
  onClose: () => void;
  /** Loaded collection notes, used to show the customer and fleet of the confirmed note. */
  notes?: readonly CollectionNote[];
}

const formatStamp = (iso: string): string => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Fleet number from a collection note QR (`AXLEOPS-CN:<orgId>:<noteId>:<number>:<fleetNo>`), or '' for any other text. */
export function fleetNoFromCollectionQr(payload: string): string {
  const parts = payload.trim().split(':');
  return parts[0] === 'AXLEOPS-CN' && parts.length >= 5 ? parts.slice(4).join(':') : '';
}

/**
 * Driver or Site Supervisor at the customer site: scans the QR printed on the Collection Note (or pastes its text).
 * The server checks the company and the note, then marks it Picked Up (now, by this user, QR scan) and puts the
 * machine in Transport. A machine QR or an old print is refused with a message saying what to do.
 */
export function ScanPickupDialog({ open, onClose, notes }: ScanPickupDialogProps) {
  const confirm = useConfirmCollectionScan();
  const [manual, setManual] = useState('');
  const [done, setDone] = useState<{ note: CollectionNoteDto; payload: string } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [scanKey, setScanKey] = useState(0);

  const reset = () => { setManual(''); setDone(null); setError(null); confirm.reset(); setScanKey((k) => k + 1); };
  const close = () => { reset(); onClose(); };
  const submit = async (payload: string) => {
    const text = payload.trim();
    if (!text) return;
    setError(null);
    try {
      const bundle = await confirm.mutateAsync(text);
      setDone({ note: bundle.collectionNote, payload: text });
      toastSuccess(`Collection note ${bundle.collectionNote.number} picked up: machine in transport`);
    } catch (err) {
      setError(err);
    }
  };

  const known = done ? notes?.find((n) => n.id === done.note.id) : undefined;
  const fleetNo = known?.fleetNo || (done ? fleetNoFromCollectionQr(done.payload) : '');

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Confirm pickup</DialogTitle>
          <DialogDescription>Scan the QR code on the collection note at the customer site.</DialogDescription>
        </DialogHeader>
        {done ? (
          <div
            className="space-y-2 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-sm"
            data-testid="pickup-confirmed"
          >
            <div className="flex items-center gap-2 font-medium text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> Collection note {done.note.number} picked up
            </div>
            {known?.customerName && <div>Customer: {known.customerName}</div>}
            {fleetNo && <div>Fleet: {fleetNo} (now in Transport)</div>}
            <div>
              Picked up {done.note.pickedUpAt ? formatStamp(done.note.pickedUpAt) : ''} · {done.note.pickedUpByName ?? ''}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {error != null && <ApiErrorNotice error={error} />}
            {open && !confirm.isPending && (
              <QrScanner key={scanKey} active={open && !confirm.isPending} onDecode={(text) => void submit(text)} />
            )}
            {confirm.isPending && <p className="text-sm text-muted-foreground" role="status">Checking the QR code...</p>}
            <FormField label="Or paste the QR text" htmlFor="cn-qr-manual" hint="Use this when the camera cannot read the code.">
              <div className="flex gap-2">
                <Input
                  id="cn-qr-manual" className="max-sm:h-11" value={manual} placeholder="AXLEOPS-CN:..."
                  onChange={(e) => setManual(e.target.value)}
                />
                <Button
                  type="button" className="max-sm:h-11" disabled={!manual.trim() || confirm.isPending}
                  onClick={() => void submit(manual)}
                >
                  Confirm
                </Button>
              </div>
            </FormField>
          </div>
        )}
        <DialogFooter>
          {done && <Button type="button" variant="outline" className="max-sm:h-11 max-sm:w-full" onClick={reset}>Scan another</Button>}
          <Button type="button" variant={done ? 'default' : 'outline'} className="max-sm:h-11 max-sm:w-full" onClick={close}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ScanPickupDialog;
