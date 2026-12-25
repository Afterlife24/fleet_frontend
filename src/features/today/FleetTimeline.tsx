import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarRange, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Booking } from '@/types/booking';
import type { Machine } from '@/types/machine';
import { cn } from '@/lib/utils';
import { addDaysIso, fleetTimeline, type TimelineBar } from './timelineRows';

const DAYS = 14;

const BAR_TONE: Record<string, string> = {
  'On Hire': 'bg-sky-500 text-white',
  Reserved: 'bg-indigo-400 text-white',
  Allocated: 'bg-indigo-500 text-white',
  Approved: 'bg-blue-400 text-white',
  'Pending Approval': 'bg-amber-300 text-amber-950',
};

/**
 * Two weeks of the fleet at a glance: one row per machine, a bar per hire. Free days are empty, hires due back
 * within a week are amber-edged. Clicking a bar or a machine opens it.
 */
export function FleetTimeline({ bookings, machines, today, loading }: {
  bookings: Booking[]; machines: Machine[]; today: string; loading?: boolean;
}) {
  const [offset, setOffset] = useState(-2);
  const start = addDaysIso(today, offset);
  const { rows, total } = useMemo(
    () => fleetTimeline({ start, days: DAYS, today, bookings, machines }),
    [start, today, bookings, machines],
  );
  const days = Array.from({ length: DAYS }, (_, i) => addDaysIso(start, i));
  const todayIdx = days.indexOf(today);
  const free = rows.filter((r) => r.bars.length === 0).length;

  return (
    <section className="rounded-xl border border-border bg-card shadow-card" aria-labelledby="fleet-timeline" data-testid="fleet-timeline">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
        <div>
          <h2 id="fleet-timeline" className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <CalendarRange className="h-4 w-4 text-primary" /> Fleet timeline
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {loading ? 'Loading…' : `${rows.length} of ${total} machines · ${free} free in these two weeks`}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Legend />
          <div className="flex items-center rounded-lg border border-input bg-card shadow-sm">
            <button type="button" aria-label="Earlier" onClick={() => setOffset((o) => o - 7)} className="rounded-l-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><ChevronLeft className="h-4 w-4" /></button>
            <button type="button" onClick={() => setOffset(-2)} className="border-x border-input px-2.5 py-1 text-xs font-medium hover:bg-muted">Today</button>
            <button type="button" aria-label="Later" onClick={() => setOffset((o) => o + 7)} className="rounded-r-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">{loading ? 'Loading the fleet…' : 'Add machines to see them here.'}</p>
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-[760px]">
            <div className="grid border-b border-border/70 bg-muted/30 text-[11px] text-muted-foreground" style={{ gridTemplateColumns: `180px repeat(${DAYS}, minmax(0,1fr))` }}>
              <div className="px-4 py-2 font-medium">Machine</div>
              {days.map((d, i) => {
                const dt = new Date(`${d}T00:00:00Z`);
                const weekend = [5, 6].includes(dt.getUTCDay()); // Fri/Sat
                return (
                  <div key={d} className={cn('py-1.5 text-center', weekend && 'bg-muted/60', i === todayIdx && 'font-semibold text-primary')}>
                    <div>{dt.toLocaleDateString(undefined, { weekday: 'narrow', timeZone: 'UTC' })}</div>
                    <div className="tabular-nums">{dt.getUTCDate()}</div>
                  </div>
                );
              })}
            </div>
            {rows.map((r) => (
              <div key={r.machineId} className="group relative grid border-b border-border/50 last:border-0" style={{ gridTemplateColumns: `180px repeat(${DAYS}, minmax(0,1fr))` }}>
                <Link to={`/fleet?id=${encodeURIComponent(r.machineId)}`} className="min-w-0 px-4 py-2 hover:bg-muted/40">
                  <span className="block truncate text-[13px] font-medium text-foreground">{r.name}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{r.sub}</span>
                </Link>
                <div className="relative grid" style={{ gridColumn: '2 / -1', gridTemplateColumns: `repeat(${DAYS}, minmax(0,1fr))` }}>
                  {days.map((d, i) => (
                    <div key={d} className={cn('border-l border-border/40', i === todayIdx && 'bg-primary/[0.05]')} />
                  ))}
                  {r.bars.map((b) => <Bar key={b.id} bar={b} />)}
                  {r.bars.length === 0 && (
                    <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-[11px] font-medium text-emerald-600 opacity-0 transition-opacity group-hover:opacity-100">
                      Free for hire
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {total > rows.length && (
        <div className="border-t border-border px-5 py-2.5 text-right">
          <Link to="/planner" className="text-xs font-medium text-primary hover:underline">Open the planner for all {total} machines →</Link>
        </div>
      )}
    </section>
  );
}

function Bar({ bar }: { bar: TimelineBar }) {
  return (
    <Link
      to="/planner"
      title={`${bar.label} · ${bar.status}${bar.dueBack ? ' · due back this week' : ''}`}
      className={cn(
        'absolute top-1/2 flex h-6 -translate-y-1/2 items-center overflow-hidden px-2 text-[11px] font-medium shadow-sm transition-[filter] hover:brightness-110',
        BAR_TONE[bar.status] ?? 'bg-slate-400 text-white',
        bar.clippedStart ? 'rounded-l-none' : 'rounded-l-md',
        bar.clippedEnd ? 'rounded-r-none' : 'rounded-r-md',
        bar.dueBack && 'ring-2 ring-amber-400 ring-offset-1 ring-offset-card',
      )}
      style={{ left: `calc(${(bar.from / DAYS) * 100}% + 2px)`, width: `calc(${((bar.to - bar.from + 1) / DAYS) * 100}% - 4px)` }}
    >
      <span className="truncate">{bar.label}</span>
    </Link>
  );
}

function Legend() {
  const item = (cls: string, label: string) => (
    <span className="inline-flex items-center gap-1.5"><span className={cn('h-2.5 w-2.5 rounded-sm', cls)} />{label}</span>
  );
  return (
    <div className="hidden items-center gap-3 text-[11px] text-muted-foreground lg:flex">
      {item('bg-sky-500', 'On hire')}
      {item('bg-indigo-400', 'Reserved')}
      {item('bg-white ring-2 ring-amber-400', 'Due back ≤ 7 days')}
    </div>
  );
}
