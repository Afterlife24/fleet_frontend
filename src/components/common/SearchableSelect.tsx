import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';

export interface SearchableOption {
  value: string;
  /** What is shown and searched. */
  label: string;
}

const inputClass = 'h-9 w-full rounded-lg border border-input bg-card hover:border-muted-foreground/40 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15 px-3 text-sm shadow-sm disabled:cursor-not-allowed disabled:opacity-50';

/** Matches first by where the typed text sits in the label (start, then start of a word, then anywhere), then alphabetically. */
export function filterOptions(options: readonly SearchableOption[], query: string): SearchableOption[] {
  const q = query.trim().toLowerCase();
  const byLabel = (a: SearchableOption, b: SearchableOption) => a.label.localeCompare(b.label, undefined, { numeric: true });
  if (!q) return options.slice().sort(byLabel);
  const rank = (label: string): number => {
    const l = label.toLowerCase();
    if (l.startsWith(q)) return 0;
    if (l.split(/[\s·\-_/]+/).some((w) => w.startsWith(q))) return 1;
    return l.includes(q) ? 2 : -1;
  };
  return options
    .map((o) => ({ o, r: rank(o.label) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || byLabel(a.o, b.o))
    .map((x) => x.o);
}

/**
 * A dropdown you can type in: the list scrolls, and as you type it keeps only the matching options, best match first.
 * Pick with the mouse, or with the arrow keys and Enter. Typing over a chosen option clears the choice until a new one is picked.
 */
export function SearchableSelect({
  id, value, onChange, options, placeholder = 'Select...', loading = false, disabled = false, className, ariaLabel,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly SearchableOption[];
  placeholder?: string;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const selected = options.find((o) => o.value === value);
  /** The text being typed; null while the box just shows the chosen option. */
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const matches = useMemo(() => filterOptions(options, query ?? ''), [options, query]);
  const listId = id ? `${id}-list` : undefined;

  const pick = (o: SearchableOption) => {
    onChange(o.value);
    setQuery(null);
    setOpen(false);
  };

  return (
    <div className={cn('relative', className)}>
      <input
        id={id}
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        className={inputClass}
        disabled={disabled}
        placeholder={loading ? 'Loading...' : placeholder}
        value={query ?? selected?.label ?? ''}
        onFocus={(e) => { setOpen(true); setActive(0); e.currentTarget.select(); }}
        onBlur={() => { setOpen(false); setQuery(null); }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
          if (value !== '') onChange('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, matches.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
          else if (e.key === 'Enter' && open && matches[active]) { e.preventDefault(); pick(matches[active]); }
          else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); setQuery(null); }
        }}
      />
      {open && !disabled && (
        <ul
          id={listId}
          role="listbox"
          className="mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-input bg-popover text-sm shadow-md"
        >
          {matches.length === 0 && <li className="px-3 py-2 text-muted-foreground">{loading ? 'Loading...' : 'No match'}</li>}
          {matches.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              ref={(el) => { if (el && i === active) el.scrollIntoView?.({ block: 'nearest' }); }}
              className={cn('cursor-pointer px-3 py-1.5', i === active && 'bg-accent text-accent-foreground', o.value === value && 'font-medium')}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => { e.preventDefault(); pick(o); }}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
