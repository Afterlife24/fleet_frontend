import { Link } from 'react-router-dom';
import { ArrowRight, Check, X } from 'lucide-react';
import { useCrmData, useLpos } from '@/hooks/useApiResources';
import { useBookings, useDeliveryNotes } from '@/hooks/api/usePlannerApi';
import { useCollectionWorld } from '@/hooks/api/useCollectionApi';
import { useInvoices } from '@/hooks/api/useInvoicesApi';
import type { Quotation } from '@/types/quotation';
import { cn } from '@/lib/utils';
import { hireJourney, nextStep, type JourneyStep } from './journeySteps';

/** Loads what the journey needs; each list may still be loading, which shows as "not yet". */
export function useHireJourney(q: Quotation | null): JourneyStep[] {
  const crm = useCrmData();
  const lpos = useLpos();
  const dns = useDeliveryNotes();
  const bookings = useBookings();
  const world = useCollectionWorld();
  const invoices = useInvoices();
  if (!q) return [];
  return hireJourney({
    quotation: q,
    agreements: crm.data?.agreements,
    lpos: lpos.data,
    deliveryNotes: dns.data,
    bookings: bookings.data,
    collections: world.data?.notes,
    mqds: world.data?.mqds,
    invoices: invoices.data,
  });
}

/**
 * One hire from quotation to invoice: each step shows done (tick), current (highlighted, with a link to do it) or to come.
 * Every step links to the screen where its document lives, so the user never has to hunt for the next screen.
 */
export function HireJourney({ quotation, compact }: { quotation: Quotation; compact?: boolean }) {
  const steps = useHireJourney(quotation);
  const next = nextStep(steps);
  return (
    <section aria-label="Hire progress" data-testid="hire-journey" className="rounded-xl border border-border bg-card shadow-card">
      <header className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Hire progress</h3>
          <p className="text-xs text-muted-foreground">
            {quotation.phase === 'Lost' ? 'This quotation was lost; the hire stopped here.'
              : next ? `Next: ${next.label.toLowerCase()}` : 'Every step is done.'}
          </p>
        </div>
        {next && (
          <Link to={next.to} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90">
            Go to {next.label.toLowerCase()} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </header>
      <ol className={cn('relative px-4 py-3', compact ? 'space-y-1' : 'space-y-0.5')}>
        {steps.map((s, i) => (
          <li key={s.key} className="relative flex gap-3">
            {i < steps.length - 1 && (
              <span aria-hidden className={cn('absolute left-[11px] top-7 h-[calc(100%-16px)] w-0.5 rounded-full', s.state === 'done' ? 'bg-emerald-400' : 'bg-border')} />
            )}
            <span className={cn(
              'relative z-[1] mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-4 ring-card',
              s.state === 'done' && 'bg-emerald-500 text-white',
              s.state === 'current' && 'bg-primary text-primary-foreground',
              s.state === 'todo' && 'border border-border bg-muted text-muted-foreground',
              s.state === 'stopped' && 'bg-rose-500 text-white',
            )}>
              {s.state === 'done' ? <Check className="h-3.5 w-3.5" /> : s.state === 'stopped' ? <X className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <Link
              to={s.to}
              className={cn('-mx-1 min-w-0 flex-1 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/60', s.state === 'current' && 'bg-accent/60')}
            >
              <span className={cn('block text-sm', s.state === 'todo' ? 'text-muted-foreground' : 'font-medium text-foreground')}>{s.label}</span>
              <span className="block truncate text-xs text-muted-foreground">{s.detail}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
