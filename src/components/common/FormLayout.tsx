import { useEffect, useState } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Form building blocks used by every create / edit form, so they all read the same way:
 * numbered sections (a white card with a title and one line of help), then fields with the label on top, a red * for
 * required ones, an optional hint under the field and the error in its place.
 */
export function FormSection({
  step, title, description, icon: Icon, columns = 2, children, className, aside, id,
}: {
  /** Anchor for FormSteps. */
  id?: string;
  step?: number;
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  columns?: 1 | 2 | 3;
  children: React.ReactNode;
  className?: string;
  /** Shown at the right of the heading (a badge, a link). */
  aside?: React.ReactNode;
}) {
  const cols = { 1: 'grid-cols-1', 2: 'grid-cols-1 sm:grid-cols-2', 3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' }[columns];
  return (
    <section id={id} className={cn('scroll-mt-4 rounded-xl border border-border bg-card shadow-card', className)} aria-label={title}>
      <header className="flex items-start gap-3 border-b border-border/70 px-4 py-3 sm:px-5">
        {step !== undefined ? (
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{step}</span>
        ) : Icon ? (
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><Icon className="h-3.5 w-3.5" /></span>
        ) : null}
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {description && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>}
        </div>
        {aside}
      </header>
      <div className={cn('grid gap-x-4 gap-y-4 p-4 sm:p-5', cols)}>{children}</div>
    </section>
  );
}

export function FormField({
  label, htmlFor, required, hint, error, full, children, className,
}: {
  label: React.ReactNode;
  htmlFor?: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: string | null | false;
  /** Spans the whole row of the section. */
  full?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('min-w-0 space-y-1.5', full && 'sm:col-span-full', className)}>
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-foreground/90">
        {label}{required && <span className="text-rose-500" aria-hidden> *</span>}
      </label>
      {children}
      {error ? (
        <p className="flex items-center gap-1 text-xs font-medium text-rose-600" role="alert">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}


export interface FormStep {
  /** id of the FormSection it jumps to. */
  id: string;
  title: string;
  /** All required fields of the step are filled in. */
  done?: boolean;
  /** The step has an error to fix. */
  error?: boolean;
  optional?: boolean;
}

/**
 * The step list beside a long form: where you are, what is done (tick) and what still needs fixing (red).
 * Clicking a step scrolls to its section. Hidden on small screens, where the sections simply follow each other.
 */
export function FormSteps({ steps, className }: { steps: FormStep[]; className?: string }) {
  const [active, setActive] = useState(steps[0]?.id);
  // Re-observe only when the sections change, not on every keystroke (done flags change the array each render).
  const ids = steps.map((s) => s.id).join('|');
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const els = ids.split('|').map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id);
      },
      { rootMargin: '0px 0px -60% 0px' },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [ids]);
  // Progress counts the required steps; optional ones never hold the form back.
  const required = steps.filter((s) => !s.optional);
  const doneCount = required.filter((s) => s.done).length;
  // 4. The save shortcut as it is written on this computer's keyboard.
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  return (
    <nav aria-label="Form steps" className={cn('hidden w-52 shrink-0 md:block', className)}>
      <div className="sticky top-0 space-y-3">
        <div>
          <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span>Progress</span><span className="tabular-nums">{doneCount}/{required.length}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${(doneCount / Math.max(1, required.length)) * 100}%` }} />
          </div>
        </div>
        <ol className="space-y-0.5">
          {steps.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => { document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); setActive(s.id); }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] transition-colors',
                  active === s.id ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span className={cn(
                  'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                  s.error ? 'bg-rose-500 text-white' : s.done ? 'bg-emerald-500 text-white' : active === s.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                )}>
                  {s.error ? '!' : s.done ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate">{s.title}</span>
                {s.optional && !s.done && <span className="text-[10px] text-muted-foreground/70">optional</span>}
              </button>
            </li>
          ))}
        </ol>
        <p className="px-2 text-[11px] text-muted-foreground">
          <kbd className="rounded border border-border bg-muted px-1">{mac ? '⌘' : 'Ctrl'}</kbd> + <kbd className="rounded border border-border bg-muted px-1">Enter</kbd> to save
        </p>
      </div>
    </nav>
  );
}
