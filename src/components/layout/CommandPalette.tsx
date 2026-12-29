import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, FileText, Forklift, Receipt, Search, Users } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { getFilteredNavGroups } from '@/app/navigation';
import { CREATE_ACTIONS } from '@/app/createActions';
import { useCanUseApp } from '@/app/useCanUseApp';
import { useCanManageTeam } from '@/app/useCanManageTeam';
import { useCrmData, useCustomerRecords, useFleetMachines } from '@/hooks/useApiResources';
import { useInvoices } from '@/hooks/api/useInvoicesApi';
import { useAuthStore } from '@/store/authStore';
import { useUIStore } from '@/store/uiStore';
import { cn } from '@/lib/utils';

interface PaletteItem {
  id: string;
  label: string;
  sublabel: string;
  path: string;
  group: 'Create' | 'Go to' | 'Machines' | 'Customers' | 'Quotations' | 'Invoices';
  icon?: React.ComponentType<{ className?: string }>;
  /** Extra text that matches but isn't shown. */
  keywords?: string;
}

const GROUP_ORDER: PaletteItem['group'][] = ['Create', 'Quotations', 'Machines', 'Customers', 'Invoices', 'Go to'];
const PER_GROUP = 6;

/**
 * Ctrl+K / Cmd+K from anywhere: jump to a screen, open a record (machine, customer, quotation, invoice) or start a form.
 * Arrow keys move, Enter opens. Records come from the same API data the screens use, so a company only sees its own.
 */
export function CommandPalette() {
  const open = useUIStore((s) => s.commandPaletteOpen);
  const setOpen = useUIStore((s) => s.setCommandPaletteOpen);
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const can = useCanUseApp();
  const teamManager = useCanManageTeam();
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  // Ctrl+K / Cmd+K toggles the palette anywhere in the app.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useUIStore.getState().commandPaletteOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  // Records load only once the palette has been opened.
  const machines = useFleetMachines();
  const customers = useCustomerRecords();
  const crm = useCrmData();
  const invoices = useInvoices();

  const items = useMemo<PaletteItem[]>(() => {
    const isAdmin = !!user && (user.isOwner || user.role === 'Managing Director' || user.role === 'Executive Manager');
    const create: PaletteItem[] = CREATE_ACTIONS.filter((a) => can(a.appId)).map((a) => ({
      id: `c:${a.label}`, label: a.label, sublabel: a.hint, path: a.to, group: 'Create', icon: a.icon, keywords: a.keywords,
    }));
    const nav: PaletteItem[] = getFilteredNavGroups(can, isAdmin, teamManager).flatMap((g) =>
      g.items.map((n) => ({ id: `n:${n.path}`, label: n.label, sublabel: g.step ? `${g.step} · ${g.label}` : g.label, path: n.path, group: 'Go to' as const, icon: n.icon })),
    );
    const mc: PaletteItem[] = can('fleet') ? (machines.data ?? []).map((m) => ({
      id: `m:${m.id}`, label: m.fleetNo || m.assetNumber, sublabel: `${m.make} ${m.model} · ${m.status}${m.location ? ` · ${m.location}` : ''}`,
      path: `/fleet?id=${encodeURIComponent(m.id)}`, group: 'Machines' as const, icon: Forklift, keywords: `${m.assetNumber} ${m.serialNumber ?? ''}`,
    })) : [];
    const cu: PaletteItem[] = can('customer_ani') ? (customers.data ?? []).map((c) => ({
      id: `u:${c.id}`, label: c.customerName, sublabel: [c.attn, c.companyEmail ?? c.email].filter(Boolean).join(' · ') || 'Customer',
      path: `/customer-ani?id=${encodeURIComponent(c.id)}`, group: 'Customers' as const, icon: Users, keywords: c.trn ?? '',
    })) : [];
    const qt: PaletteItem[] = can('crm') ? (crm.data?.quotations ?? []).map((q) => ({
      id: `q:${q.id}`, label: q.number, sublabel: `${q.customerName} · ${q.phase}`, path: `/crm?id=${encodeURIComponent(q.id)}`,
      group: 'Quotations' as const, icon: FileText, keywords: `${q.hireAgreementNo} ${q.contactName ?? ''}`,
    })) : [];
    const iv: PaletteItem[] = can('invoice') ? (invoices.data ?? []).map((v) => ({
      id: `i:${v.id}`, label: v.invoiceNo || 'Draft invoice', sublabel: `${v.quotationNo} · ${v.status}`, path: '/docs/invoice',
      group: 'Invoices' as const, icon: Receipt, keywords: v.agreementNo,
    })) : [];
    return [...create, ...qt, ...mc, ...cu, ...iv, ...nav];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, machines.data, customers.data, crm.data, invoices.data, can, teamManager]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (i: PaletteItem) => !q || `${i.label} ${i.sublabel} ${i.keywords ?? ''}`.toLowerCase().includes(q);
    // With no query: what to create and where to go. Typing searches the records too.
    const pool = q ? items : items.filter((i) => i.group === 'Create' || i.group === 'Go to');
    const grouped = GROUP_ORDER.map((g) => [g, pool.filter((i) => i.group === g && match(i)).slice(0, q ? PER_GROUP : 12)] as const)
      .filter(([, list]) => list.length > 0);
    return { grouped, flat: grouped.flatMap(([, list]) => list) };
  }, [items, query]);

  useEffect(() => { if (!open) setQuery(''); }, [open]);
  useEffect(() => { setCursor(0); }, [query, open]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${cursor}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  const go = (item: PaletteItem | undefined) => {
    if (!item) return;
    setOpen(false);
    navigate(item.path);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(shown.flat.length - 1, c + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(shown.flat[cursor]); }
  };

  let index = -1;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="top-[12%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0" aria-describedby={undefined}>
        <DialogTitle className="sr-only">Search and commands</DialogTitle>
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown}
            placeholder="Search machines, customers, quotations… or type a command"
            aria-label="Search and commands" role="combobox" aria-expanded aria-controls="palette-list"
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:block">Esc</kbd>
        </div>
        <div ref={listRef} id="palette-list" role="listbox" className="max-h-[420px] overflow-y-auto p-2">
          {shown.grouped.map(([group, list]) => (
            <div key={group} className="mb-1.5">
              <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{group}</p>
              {list.map((item) => {
                index += 1;
                const i = index;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id} type="button" role="option" aria-selected={cursor === i} data-index={i}
                    onMouseMove={() => setCursor(i)} onClick={() => go(item)}
                    className={cn('flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors', cursor === i ? 'bg-accent' : 'hover:bg-muted/60')}
                  >
                    {Icon && (
                      <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-md', group === 'Create' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-foreground">{item.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">{item.sublabel}</span>
                    </span>
                    {cursor === i && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                  </button>
                );
              })}
            </div>
          ))}
          {shown.flat.length === 0 && (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-foreground">No results for “{query}”</p>
              <p className="mt-1 text-xs text-muted-foreground">Try a fleet number, a customer name or a quotation number.</p>
            </div>
          )}
        </div>
        <div className="flex items-center gap-4 border-t border-border bg-muted/30 px-4 py-2 text-[11px] text-muted-foreground">
          <span><kbd className="rounded border border-border bg-card px-1">↑</kbd> <kbd className="rounded border border-border bg-card px-1">↓</kbd> move</span>
          <span><kbd className="rounded border border-border bg-card px-1">Enter</kbd> open</span>
          <span className="ml-auto"><kbd className="rounded border border-border bg-card px-1">{/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl'}</kbd> + <kbd className="rounded border border-border bg-card px-1">K</kbd> anywhere</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
