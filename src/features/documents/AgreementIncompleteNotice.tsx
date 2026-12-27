import { Link, useInRouterContext } from 'react-router-dom';
import { ArrowRight, ClipboardList } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AGREEMENT_FIELD_LABELS, agreementFixLink } from './agreementGaps';

/**
 * Shown on the invoice screen instead of the raw error when the quotation's hire agreement is not filled in:
 * what is missing in plain words and one button that opens that agreement with the missing fields highlighted.
 */
export function AgreementIncompleteNotice({ quotationId, quotationNo, missing, className }: {
  quotationId: string; quotationNo?: string; missing: string[]; className?: string;
}) {
  const inRouter = useInRouterContext();
  const to = agreementFixLink(quotationId, missing);
  const cls = 'inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-amber-700';
  const label = <>Fill in the hire agreement <ArrowRight className="h-4 w-4" /></>;
  return (
    <div
      role="alert" data-testid="agreement-incomplete"
      className={cn('rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200', className)}
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
          <ClipboardList className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="font-semibold">The hire agreement{quotationNo ? ` for ${quotationNo}` : ''} is not filled in yet</p>
            <p className="text-xs opacity-90">An invoice is made from the agreement, so these fields are needed first:</p>
          </div>
          <ul className="flex flex-wrap gap-1.5">
            {missing.map((k) => (
              <li key={k} className="rounded-full border border-amber-300 bg-white/70 px-2.5 py-0.5 text-xs font-medium dark:border-amber-700 dark:bg-amber-900/40">
                {AGREEMENT_FIELD_LABELS[k] ?? k}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {inRouter ? <Link to={to} className={cls}>{label}</Link> : <a href={to} className={cls}>{label}</a>}
            <span className="text-xs opacity-80">Save the agreement, then come back and create the invoice.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
