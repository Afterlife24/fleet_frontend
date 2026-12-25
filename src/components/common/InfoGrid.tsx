import { cn } from '@/lib/utils';

interface InfoRowProps {
  label: string;
  value: React.ReactNode;
  className?: string;
}

export function InfoRow({ label, value, className }: InfoRowProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1 border-b border-dashed border-border/70 py-2.5', className)}>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm font-medium text-foreground">{value ?? '—'}</dd>
    </div>
  );
}

interface InfoGridProps {
  children: React.ReactNode;
  columns?: 2 | 3 | 4;
  className?: string;
}

export function InfoGrid({ children, columns = 3, className }: InfoGridProps) {
  const cols = {
    2: 'sm:grid-cols-2',
    3: 'sm:grid-cols-2 lg:grid-cols-3',
    4: 'sm:grid-cols-2 lg:grid-cols-4',
  };
  return <dl className={cn('grid grid-cols-1 gap-x-6', cols[columns], className)}>{children}</dl>;
}

export function SectionTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <h3 className={cn('mb-2 mt-7 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground first:mt-0', className)}>
      <span className="shrink-0">{children}</span>
      <span aria-hidden className="h-px flex-1 bg-border" />
    </h3>
  );
}
