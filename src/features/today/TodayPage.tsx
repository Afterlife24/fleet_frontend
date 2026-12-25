import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, CalendarClock, ClipboardCheck, FilePlus2, FileText, Forklift, PackageCheck, Plus, QrCode,
  Receipt, ShieldAlert, Truck, Undo2, UserPlus, CheckCircle2, CalendarCheck,
} from 'lucide-react';
import { ApiSessionGate } from '@/components/common/ApiStatus';
import { useAuthStore } from '@/store/authStore';
import { useOrgStore } from '@/store/orgStore';
import { useCrmData, useFleetMachines } from '@/hooks/useApiResources';
import { useBookings, useDeliveryNotes } from '@/hooks/api/usePlannerApi';
import { useCollectionWorld } from '@/hooks/api/useCollectionApi';
import { useInvoices } from '@/hooks/api/useInvoicesApi';
import { formatCurrency } from '@/utils/format';
import { cn } from '@/lib/utils';
import { localToday, todaySummary, type UpcomingItem } from './todaySummary';
import { FleetTimeline } from './FleetTimeline';

/**
 * Home: what needs doing now, from the company's real data. Each card opens the screen where the work is done.
 * Cards and quick actions only appear for apps the company uses and the user's role may open.
 */
export function TodayPage() {
  return (
    <ApiSessionGate>
      <Today />
    </ApiSessionGate>
  );
}

function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function Today() {
  const user = useAuthStore((s) => s.user);
  const isAppActive = useOrgStore((s) => s.isAppActive);
  const roleCanAccessApp = useOrgStore((s) => s.roleCanAccessApp);
  useOrgStore((s) => s.installedApps);
  const can = (appId: string) =>
    !!user && isAppActive(user.orgId, appId) && roleCanAccessApp(user.orgId, user.role, appId, user.isOwner);

  const crm = useCrmData();
  const dns = useDeliveryNotes();
  const bookings = useBookings();
  const world = useCollectionWorld();
  const machines = useFleetMachines();
  const invoices = useInvoices();
  const today = localToday();
  const s = todaySummary({
    today,
    quotations: can('crm') || can('quotation') ? crm.data?.quotations : undefined,
    deliveryNotes: can('delivery_note') ? dns.data : undefined,
    bookings: can('planner') ? bookings.data : undefined,
    collections: can('collection_note') ? world.data?.notes : undefined,
    mqds: can('mqd') ? world.data?.mqds : undefined,
    machines: can('fleet') ? machines.data : undefined,
    invoices: can('invoice') ? invoices.data : undefined,
  });
  const loading = crm.isLoading || dns.isLoading || world.isLoading || machines.isLoading;

  const cards: CardProps[] = [
    can('crm') && {
      label: 'Open quotations', value: s.quotationsOpen, icon: FileText, tone: 'indigo',
      detail: s.quotationsOpen ? `${formatCurrency(s.quotationsOpenValue)} awaiting a decision` : 'Nothing waiting', to: '/crm',
    },
    can('delivery_note') && {
      label: 'Deliveries to confirm', value: s.deliveriesPending, icon: PackageCheck, tone: s.deliveriesDueNow ? 'amber' : 'emerald',
      detail: s.deliveriesDueNow ? `${s.deliveriesDueNow} due today or late` : 'None due today', to: '/docs/delivery-note',
    },
    can('fleet') && {
      label: 'Available now', value: s.machinesAvailable, icon: CheckCircle2, tone: 'emerald',
      detail: s.machinesAvailable ? 'Ready to hire out' : 'Every machine is busy', to: '/fleet',
    },
    can('planner') && { label: 'Machines on hire', value: s.onHire, icon: Forklift, tone: 'sky', detail: 'Out at customer sites', to: '/planner' },
    can('planner') && {
      label: 'Due back this week', value: s.dueBackThisWeek, icon: CalendarCheck, tone: s.dueBackThisWeek ? 'amber' : 'emerald',
      detail: s.dueBackThisWeek ? 'Plan the collections' : 'No returns this week', to: '/planner',
    },
    can('collection_note') && {
      label: 'Collections open', value: s.collectionsOpen, icon: Undo2, tone: s.collectionsDueNow ? 'amber' : 'emerald',
      detail: s.collectionsDueNow ? `${s.collectionsDueNow} due today or late` : 'None due today', to: '/docs/collection-note',
    },
    can('mqd') && {
      label: 'MQDs incomplete', value: s.mqdsIncomplete, icon: ClipboardCheck, tone: s.mqdsIncomplete ? 'amber' : 'emerald',
      detail: s.mqdsIncomplete ? 'Photos or details still to add' : 'All completed', to: '/mqd',
    },
    can('fleet') && {
      label: 'TPC certificates', value: s.tpcExpired + s.tpcExpiringSoon, icon: ShieldAlert,
      tone: s.tpcExpired ? 'rose' : s.tpcExpiringSoon ? 'amber' : 'emerald',
      detail: s.tpcExpired ? `${s.tpcExpired} expired · ${s.tpcExpiringSoon} within 30 days` : s.tpcExpiringSoon ? 'Expiring within 30 days' : 'All valid',
      to: '/fleet',
    },
    can('invoice') && {
      label: 'Unpaid invoices', value: s.invoicesUnpaid, icon: Receipt, tone: s.invoicesOverdue ? 'rose' : 'indigo',
      detail: s.invoicesUnpaid ? `${formatCurrency(s.invoicesUnpaidAmount)} due${s.invoicesOverdue ? ` · ${s.invoicesOverdue} overdue` : ''}` : 'All paid',
      to: '/docs/invoice',
    },
  ].filter(Boolean) as CardProps[];

  const actions: ActionProps[] = [
    can('crm') && { label: 'New quotation', icon: FilePlus2, to: '/crm' },
    can('customer_ani') && { label: 'New customer', icon: UserPlus, to: '/customer-ani' },
    can('delivery_note') && { label: 'Delivery note', icon: Truck, to: '/docs/delivery-note' },
    can('delivery_note') && user?.role === 'Site Supervisor' && { label: 'Scan delivery QR', icon: QrCode, to: '/docs/delivery-note', primary: true },
    can('collection_note') && { label: 'Start a collection', icon: Undo2, to: '/docs/collection-note' },
    can('fleet') && { label: 'Add machine', icon: Plus, to: '/fleet' },
    can('invoice') && { label: 'Invoices', icon: Receipt, to: '/docs/invoice' },
  ].filter(Boolean) as ActionProps[];
  // The role's main job first (e.g. the Site Supervisor's scan).
  actions.sort((a, b) => Number(!!b.primary) - Number(!!a.primary));

  const attention = s.tpcExpired + s.invoicesOverdue + s.deliveriesDueNow + s.collectionsDueNow;
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="space-y-6" data-testid="today-page">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{dateLabel}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
            {greeting()}{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {loading ? 'Loading your day…' : attention > 0
              ? `${attention} thing${attention === 1 ? '' : 's'} need${attention === 1 ? 's' : ''} attention today.`
              : 'Nothing urgent today.'}
          </p>
        </div>
        {actions.length > 0 && (
          <div className="flex flex-wrap gap-2" data-testid="today-actions">
            {actions.slice(0, 5).map((a) => <QuickAction key={a.label} {...a} />)}
          </div>
        )}
      </div>

      {cards.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/60 px-6 py-14 text-center">
          <p className="text-base font-semibold text-foreground">Nothing to show yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Your apps will show their work here once they are switched on.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((c) => <TodayCard key={c.label} {...c} loading={loading} />)}
        </div>
      )}

      {can('fleet') && can('planner') && (
        <FleetTimeline bookings={bookings.data ?? []} machines={machines.data ?? []} today={today} loading={bookings.isLoading || machines.isLoading} />
      )}

      {(can('delivery_note') || can('collection_note')) && (
        <section className="rounded-xl border border-border bg-card shadow-card" aria-labelledby="today-upcoming">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 id="today-upcoming" className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <CalendarClock className="h-4 w-4 text-primary" /> My tasks: deliveries and collections
            </h2>
            <span className="text-xs text-muted-foreground">Oldest first</span>
          </div>
          {s.upcoming.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">No deliveries or collections waiting.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {s.upcoming.map((u) => <UpcomingRow key={`${u.kind}-${u.id}`} item={u} today={today} />)}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

type Tone = 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky';
const TONES: Record<Tone, { icon: string; bar: string }> = {
  indigo: { icon: 'bg-primary/10 text-primary', bar: 'bg-primary' },
  emerald: { icon: 'bg-emerald-50 text-emerald-600 dark:text-emerald-300 dark:bg-emerald-950/40', bar: 'bg-emerald-500' },
  amber: { icon: 'bg-amber-50 text-amber-600 dark:text-amber-300 dark:bg-amber-950/40', bar: 'bg-amber-500' },
  rose: { icon: 'bg-rose-50 text-rose-600 dark:text-rose-300 dark:bg-rose-950/40', bar: 'bg-rose-500' },
  sky: { icon: 'bg-sky-50 text-sky-600 dark:text-sky-300 dark:bg-sky-950/40', bar: 'bg-sky-500' },
};

interface CardProps {
  label: string;
  value: number;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: Tone;
  to: string;
  loading?: boolean;
}
function TodayCard({ label, value, detail, icon: Icon, tone, to, loading }: CardProps) {
  const t = TONES[tone];
  return (
    <Link
      to={to} data-testid={`today-card-${label}`}
      className="group relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-card transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-md"
    >
      <span aria-hidden className={cn('absolute inset-x-0 top-0 h-0.5', t.bar)} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="mt-2 text-[28px] font-semibold leading-none tracking-tight text-foreground tabular-nums">
            {loading ? <span className="inline-block h-7 w-10 animate-pulse rounded bg-muted" /> : value}
          </p>
        </div>
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', t.icon)}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <p className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="truncate">{detail}</span>
        <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
      </p>
    </Link>
  );
}

interface ActionProps { label: string; icon: React.ComponentType<{ className?: string }>; to: string; primary?: boolean }
function QuickAction({ label, icon: Icon, to, primary }: ActionProps) {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium shadow-sm transition-colors',
        primary ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'border border-input bg-card text-foreground hover:bg-muted/60',
      )}
    >
      <Icon className="h-4 w-4" /> {label}
    </Link>
  );
}

function UpcomingRow({ item, today }: { item: UpcomingItem; today: string }) {
  const Icon = item.kind === 'delivery' ? Truck : Undo2;
  const when = item.date === today ? 'Today' : item.overdue ? 'Late' : item.date;
  return (
    <li>
      <Link to={item.to} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-primary/[0.035]">
        <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
          item.kind === 'delivery' ? 'bg-primary/10 text-primary' : 'bg-amber-50 text-amber-600 dark:text-amber-300 dark:bg-amber-950/40')}>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">{item.title}</p>
          <p className="truncate text-xs text-muted-foreground">{item.subtitle}</p>
        </div>
        <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
          item.overdue ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300' : item.date === today ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300' : 'bg-muted text-muted-foreground')}>
          {item.overdue && <AlertTriangle className="h-3 w-3" />}{when}
        </span>
      </Link>
    </li>
  );
}
