import { StatusBadge } from '@/components/common/StatusBadge';
import { cn } from '@/lib/utils';

/**
 * Top of every detail view: what the record is, its status, the facts people look for first, and the one action
 * that moves it on. Secondary actions sit next to it.
 */
export function RecordHeader({
  icon: Icon, title, subtitle, status, facts, primary, actions, className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  status?: string;
  /** Short label/value pairs shown in a row under the title. */
  facts?: { label: string; value: React.ReactNode }[];
  /** The main next action (a Button). */
  primary?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('rounded-xl border border-border bg-gradient-to-b from-accent/40 to-card p-4 shadow-card', className)}>
      <div className="flex items-start gap-3">
        {Icon && (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Icon className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-semibold tracking-tight text-foreground">{title}</h3>
            {status && <StatusBadge status={status} size="sm" />}
          </div>
          {subtitle && <p className="mt-0.5 truncate text-sm text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      {facts && facts.length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          {facts.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{f.label}</dt>
              <dd className="truncate text-sm font-medium text-foreground">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {(primary || actions) && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
          {primary}
          {actions}
        </div>
      )}
    </div>
  );
}
