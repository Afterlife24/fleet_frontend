// Ask the user to confirm an action: `if (!(await confirmAction({ title: 'Archive XYZ-001?' }))) return;`
// The question shows in the app's confirmation dialog (ConfirmHost). Without a mounted host (a component rendered on
// its own, e.g. in a unit test) it falls back to the browser's confirm().

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger: red confirm button and a warning icon, for archive / cancel / irreversible steps. */
  tone?: 'danger' | 'default';
}
export interface ConfirmRequest extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

type Listener = (req: ConfirmRequest | null) => void;
let listener: Listener | null = null;

export const confirmBus = {
  /** Called by ConfirmHost; returns the detach function. */
  attach(l: Listener): () => void {
    listener = l;
    return () => { if (listener === l) listener = null; };
  },
};

export function confirmAction(opts: ConfirmOptions): Promise<boolean> {
  if (!listener) {
    const text = opts.description ? `${opts.title}\n\n${opts.description}` : opts.title;
    return Promise.resolve(typeof window !== 'undefined' && typeof window.confirm === 'function' ? !!window.confirm(text) : false);
  }
  const l = listener;
  return new Promise<boolean>((resolve) => l({ ...opts, resolve }));
}
