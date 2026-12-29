import { cn } from '@/lib/utils';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface SlideOverProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: 'md' | 'lg' | 'xl';
}

const WIDTHS = {
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
};

export function SlideOver({ open, onClose, title, description, children, footer, width = 'lg' }: SlideOverProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  // Rendered at the end of <body>, like dialogs, so the panel always covers the whole screen (top bar and sidebar
  // included) whatever screen it is opened from.
  return createPortal(
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0 bg-slate-950/35 backdrop-blur-[2px] animate-in fade-in-0 duration-200"
        onClick={onClose}
      />
      <div
        role="dialog" aria-modal="true" aria-label={title}
        className={cn(
          'absolute right-0 top-0 flex h-full w-full flex-col border-l border-border/70 bg-card shadow-pop animate-in slide-in-from-right duration-300',
          WIDTHS[width]
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border bg-card px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold tracking-tight text-foreground">{title}</h2>
            {description && <p className="mt-0.5 truncate text-sm text-muted-foreground">{description}</p>}
          </div>
          <button
            onClick={onClose} aria-label="Close panel"
            className="shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto bg-background/40 px-6 py-5">{children}</div>
        {footer && <div className="border-t border-border bg-card px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
