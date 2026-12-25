import { useEffect, useRef } from 'react';
import { confirmAction } from '@/lib/confirm';

/**
 * Keyboard and safety for a form that is open:
 * - Ctrl+Enter (Cmd+Enter on a Mac) saves.
 * - With unsaved changes, closing or reloading the tab asks first.
 */
export function useFormShortcuts({ open, dirty, onSubmit }: { open: boolean; dirty?: boolean; onSubmit?: () => void }): void {
  const submit = useRef(onSubmit);
  submit.current = onSubmit;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && submit.current) {
        e.preventDefault();
        submit.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  useEffect(() => {
    if (!open || !dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [open, dirty]);
}

/** Asks before throwing away unsaved changes. Resolves true when it is fine to close. */
export async function confirmDiscard(dirty: boolean): Promise<boolean> {
  if (!dirty) return true;
  return confirmAction({
    title: 'Discard your changes?',
    description: 'What you entered in this form will be lost.',
    confirmLabel: 'Discard',
    cancelLabel: 'Keep editing',
    tone: 'danger',
  });
}
