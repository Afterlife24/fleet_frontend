import { useEffect, useState } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { confirmBus, type ConfirmRequest } from '@/lib/confirm';

/**
 * Shows the confirmations asked with `confirmAction()` (one at a time), in the app's own dialog instead of the browser
 * pop-up. Mounted once in the app (and in the test screens). Cancel, Esc or the X answer "no".
 */
export function ConfirmHost() {
  const [req, setReq] = useState<ConfirmRequest | null>(null);
  useEffect(() => confirmBus.attach(setReq), []);
  const answer = (ok: boolean) => {
    req?.resolve(ok);
    setReq(null);
  };
  const danger = req?.tone === 'danger';
  const Icon = danger ? AlertTriangle : HelpCircle;
  return (
    <Dialog open={!!req} onOpenChange={(o) => { if (!o) answer(false); }}>
      <DialogContent className="max-w-md" data-testid="confirm-dialog">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <span className={cn('mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full', danger ? 'bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300' : 'bg-primary/10 text-primary')}>
              <Icon className="h-5 w-5" />
            </span>
            <div className="space-y-1.5 text-left">
              <DialogTitle>{req?.title}</DialogTitle>
              {req?.description && <DialogDescription className="leading-relaxed">{req.description}</DialogDescription>}
            </div>
          </div>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => answer(false)}>{req?.cancelLabel ?? 'Cancel'}</Button>
          <Button type="button" variant={danger ? 'destructive' : 'default'} onClick={() => answer(true)} autoFocus>
            {req?.confirmLabel ?? 'Confirm'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
