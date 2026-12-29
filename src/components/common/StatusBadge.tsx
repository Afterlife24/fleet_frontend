import { cn } from '@/lib/utils';
import { getStatusColor } from '@/utils/statusColors';

/**
 * Display text for status values whose stored value is not what users should read.
 * 'PHI' is the machine status after Gate IN until its return inspection is done.
 */
export const STATUS_DISPLAY_LABELS: Readonly<Record<string, string>> = {
  PHI: 'Inspection',
};

/** The text shown for a status value (the value itself unless it has a display label). */
export function statusLabel(status: string): string {
  return STATUS_DISPLAY_LABELS[status] ?? status;
}

interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md';
  dot?: boolean;
  className?: string;
  /** Overrides the shown text; the colour always follows `status`. */
  label?: string;
}

export function StatusBadge({ status, size = 'md', dot = true, className, label }: StatusBadgeProps) {
  const c = getStatusColor(status);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap',
        c.bg,
        c.text,
        c.border,
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
        className
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', c.dot)} />}
      {label ?? statusLabel(status)}
    </span>
  );
}
