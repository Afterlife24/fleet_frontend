import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useUIStore } from '@/store/uiStore';
import { ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight, Search, Inbox, X } from 'lucide-react';

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  sortable?: boolean;
  sortAccessor?: (row: T) => string | number;
  className?: string;
  width?: string;
}

/** A one-click filter shown as a chip above the table, with the number of rows it matches. */
export interface QuickFilter<T> {
  label: string;
  test: (row: T) => boolean;
}
interface DataTableProps<T> {
  /** Chips above the table ("All" is added first). */
  quickFilters?: QuickFilter<T>[];
  /** Tick boxes on each row; `bulkActions` renders the buttons shown while rows are ticked. Needs `rowKey`. */
  selectable?: boolean;
  bulkActions?: (rows: T[], clear: () => void) => ReactNode;
  /** Key of the row whose details are open; it stays highlighted. */
  activeRowKey?: string | null;
  /** Extra controls at the right of the toolbar (export, view switch). */
  toolbar?: ReactNode;
  columns: Column<T>[];
  data: T[];
  searchable?: boolean;
  searchPlaceholder?: string;
  searchKeys?: (keyof T)[];
  initialSort?: { key: string; direction: 'asc' | 'desc' };
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  pageSize?: number;
  rowKey?: (row: T) => string;
  className?: string;
}

export function DataTable<T extends Record<string, any>>({
  columns, data, searchable, searchPlaceholder = 'Search...', searchKeys,
  initialSort, onRowClick, emptyMessage = 'No records found.', pageSize,
  rowKey, className, quickFilters, selectable, bulkActions, activeRowKey, toolbar,
}: DataTableProps<T>) {
  const density = useUIStore((s) => s.density);
  const [chip, setChip] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const canSelect = !!selectable && !!rowKey;
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(initialSort ?? null);
  const [page, setPage] = useState(0);
  // Rows per page: the screen's default, changeable by the user (10 / 25 / 50 / 100).
  const [perPage, setPerPage] = useState<number | undefined>(pageSize);
  const searchRef = useRef<HTMLInputElement>(null);

  // "/" jumps to the search box of the first table on the screen (unless the user is typing somewhere).
  useEffect(() => {
    if (!searchable) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (document.querySelector('[data-table-search]') !== searchRef.current) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchable]);

  const chipFilter = quickFilters?.find((f) => f.label === chip);
  const base = useMemo(() => (chipFilter ? data.filter(chipFilter.test) : data), [data, chipFilter]);
  const filtered = useMemo(() => {
    if (!search) return base;
    const q = search.toLowerCase();
    return base.filter((row) => {
      const keys = (searchKeys ?? (columns.map((c) => c.key) as (keyof T)[])) as string[];
      return keys.some((k) => String(row[k] ?? '').toLowerCase().includes(q));
    });
  }, [base, search, searchKeys, columns]);

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return filtered;
    const accessor = col.sortAccessor ?? ((row: T) => row[sort.key]);
    return [...filtered].sort((a, b) => {
      const av = accessor(a);
      const bv = accessor(b);
      if (av < bv) return sort.direction === 'asc' ? -1 : 1;
      if (av > bv) return sort.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filtered, sort, columns]);

  const paged = useMemo(() => {
    if (!perPage) return sorted;
    const start = page * perPage;
    return sorted.slice(start, start + perPage);
  }, [sorted, page, perPage]);
  const totalPages = perPage ? Math.max(1, Math.ceil(sorted.length / perPage)) : 1;
  // A shorter list (search, filter, fewer rows) never leaves the user on an empty page.
  useEffect(() => { if (page > totalPages - 1) setPage(totalPages - 1); }, [page, totalPages]);

  const toggleSort = (key: string) => {
    setSort((prev) => {
      if (prev?.key === key) {
        return prev.direction === 'asc' ? { key, direction: 'desc' } : null;
      }
      return { key, direction: 'asc' };
    });
  };

  const first = sorted.length === 0 ? 0 : (perPage ? page * perPage : 0) + 1;
  const last = perPage ? Math.min(sorted.length, (page + 1) * perPage) : sorted.length;
  const searching = search.trim() !== '' || !!chipFilter;
  const clearAll = () => { setSearch(''); setChip(null); setPage(0); };
  // Ticks only count rows that still exist (a row can disappear after a bulk action).
  const pickedRows = canSelect ? data.filter((r) => picked.has(rowKey!(r))) : [];
  const pageKeys = canSelect ? paged.map((r) => rowKey!(r)) : [];
  const allOnPage = pageKeys.length > 0 && pageKeys.every((k) => picked.has(k));
  const togglePick = (k: string) => setPicked((p) => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const togglePage = () => setPicked((p) => {
    const n = new Set(p);
    if (allOnPage) pageKeys.forEach((k) => n.delete(k)); else pageKeys.forEach((k) => n.add(k));
    return n;
  });
  const clearPicked = () => setPicked(new Set());
  const cellPad = density === 'compact' ? 'px-3 py-1.5' : 'px-4 py-3';
  const colCount = columns.length + (canSelect ? 1 : 0);
  const showToolbar = searchable || !!quickFilters?.length || !!toolbar;

  return (
    <div className={cn('flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card', className)}>
      {showToolbar && (
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-3 py-2.5 sm:px-4">
          {searchable && (
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              ref={searchRef}
              data-table-search
              type="search"
              aria-label={searchPlaceholder}
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0); }}
              placeholder={searchPlaceholder}
              className="h-9 w-full rounded-lg border border-input bg-background/60 pl-9 pr-8 text-sm shadow-sm transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 hover:border-muted-foreground/40 focus-visible:border-primary focus-visible:bg-card focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/15"
            />
            {!searching && (
              <kbd aria-hidden className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-border bg-muted px-1.5 text-[10px] font-medium text-muted-foreground sm:block">/</kbd>
            )}
            {search.trim() !== '' && (
              <button
                type="button" aria-label="Clear search"
                onClick={() => { setSearch(''); setPage(0); }}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          )}
          {quickFilters && quickFilters.length > 0 && (
            <div role="group" aria-label="Quick filters" className="flex flex-wrap items-center gap-1.5">
              {[{ label: 'All', test: () => true } as QuickFilter<T>, ...quickFilters].map((f) => {
                const on = f.label === 'All' ? !chip : chip === f.label;
                const count = f.label === 'All' ? data.length : data.filter(f.test).length;
                return (
                  <button
                    key={f.label} type="button" aria-pressed={on}
                    onClick={() => { setChip(f.label === 'All' ? null : f.label); setPage(0); }}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors',
                      on ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    {f.label}
                    <span className={cn('rounded-full px-1.5 text-[10px] tabular-nums', on ? 'bg-primary/15' : 'bg-muted')}>{count}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="ml-auto flex items-center gap-2">
            {searchable && (
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                {searching ? `${sorted.length} of ${data.length}` : sorted.length} records
              </span>
            )}
            {toolbar}
          </div>
        </div>
      )}
      {canSelect && pickedRows.length > 0 && (
        <div role="region" aria-label="Selected rows" className="flex flex-wrap items-center gap-2 border-b border-primary/20 bg-primary/[0.06] px-3 py-2 text-sm sm:px-4">
          <span className="font-medium text-foreground">{pickedRows.length} selected</span>
          <button type="button" onClick={clearPicked} className="text-xs font-medium text-primary hover:underline">Clear</button>
          <div className="ml-auto flex flex-wrap items-center gap-2">{bulkActions?.(pickedRows, clearPicked)}</div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full caption-bottom text-sm">
          <thead className="sticky top-0 z-[1] bg-muted/60 backdrop-blur supports-[backdrop-filter]:bg-muted/50">
            <tr className="border-b border-border">
              {canSelect && (
                <th scope="col" className="h-10 w-10 px-3">
                  <input type="checkbox" aria-label="Select all rows on this page" checked={allOnPage} onChange={togglePage}
                    className="h-4 w-4 cursor-pointer rounded border-input accent-[hsl(var(--primary))]" />
                </th>
              )}
              {columns.map((col) => {
                const active = sort?.key === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn(
                      'h-10 whitespace-nowrap px-4 text-left align-middle text-xs font-semibold uppercase tracking-wide text-muted-foreground',
                      col.sortable && 'cursor-pointer select-none transition-colors hover:text-foreground',
                      active && 'text-foreground',
                      col.className
                    )}
                    style={col.width ? { width: col.width } : undefined}
                    onClick={col.sortable ? () => toggleSort(col.key) : undefined}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {col.header}
                      {col.sortable && (
                        <span className={active ? 'text-primary' : 'text-muted-foreground/50'}>
                          {active ? (
                            sort.direction === 'asc' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                          )}
                        </span>
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {paged.length === 0 ? (
              <tr>
                <td colSpan={colCount} className="px-4 py-14">
                  <div className="flex flex-col items-center gap-3 text-center text-muted-foreground">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted">
                      <Inbox className="h-6 w-6" />
                    </span>
                    <span className="text-sm font-medium text-foreground">{searching ? 'Nothing matches your search' : emptyMessage}</span>
                    {searching && (
                      <button type="button" onClick={clearAll} className="text-xs font-medium text-primary hover:underline">
                        {chipFilter && !search.trim() ? 'Show all' : 'Clear search'}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              paged.map((row) => {
                const k = rowKey ? rowKey(row) : undefined;
                const active = !!k && activeRowKey === k;
                const isPicked = !!k && picked.has(k);
                return (
                <tr
                  key={k}
                  aria-selected={active || isPicked || undefined}
                  className={cn(
                    'border-b border-border/70 transition-colors last:border-0',
                    onRowClick ? 'cursor-pointer hover:bg-primary/[0.035]' : 'hover:bg-muted/30',
                    isPicked && 'bg-primary/[0.04]',
                    active && 'bg-accent/70 shadow-[inset_3px_0_0_hsl(var(--primary))] hover:bg-accent/70',
                  )}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {canSelect && (
                    <td className="w-10 px-3 align-middle" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={`Select row ${k}`} checked={isPicked} onChange={() => togglePick(k!)}
                        className="h-4 w-4 cursor-pointer rounded border-input accent-[hsl(var(--primary))]" />
                    </td>
                  )}
                  {columns.map((col) => (
                    <td key={col.key} className={cn(cellPad, 'align-middle', col.className)}>
                      {col.render ? col.render(row) : String(row[col.key] ?? '')}
                    </td>
                  ))}
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {pageSize && sorted.length > Math.min(pageSize, 10) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-4 py-2.5 text-sm">
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span>
              Showing <span className="font-medium text-foreground">{first}–{last}</span> of <span className="font-medium text-foreground">{sorted.length}</span>
            </span>
            <label className="hidden items-center gap-1.5 sm:flex">
              Rows
              <select
                aria-label="Rows per page" value={perPage}
                onChange={(e) => { setPerPage(Number(e.target.value)); setPage(0); }}
                className="h-7 rounded-md border border-input bg-card px-1.5 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
              >
                {[...new Set([pageSize, 10, 25, 50, 100])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>
          <div className={totalPages > 1 ? 'flex items-center gap-1' : 'hidden'}>
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              aria-label="Previous page"
              className="inline-flex h-8 items-center gap-1 rounded-md border border-input bg-card px-2.5 text-xs font-medium shadow-sm transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Previous
            </button>
            <span className="px-2 text-xs text-muted-foreground">Page {page + 1} of {totalPages}</span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1}
              aria-label="Next page"
              className="inline-flex h-8 items-center gap-1 rounded-md border border-input bg-card px-2.5 text-xs font-medium shadow-sm transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
