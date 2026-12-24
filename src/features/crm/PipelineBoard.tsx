import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Quotation, QuotationPhase } from '@/types/quotation';
import { cardModel, columnSummary } from './statusPanelCore';
import { PhaseBadge } from './CrmShared';

export interface PipelineBoardProps {
  quotations: Quotation[];
  selectedId: string | null;
  onSelect: (q: Quotation) => void;
  onDropPhase: (q: Quotation, to: QuotationPhase) => void;
}

/** Board order: the open phases first, then Won, with Lost last. */
const BOARD_ORDER: readonly QuotationPhase[] = ['Awaiting', 'Tender', 'Won', 'Lost'];

/**
 * Four columns: Awaiting, Tender, Won, Lost. Lost starts collapsed to a small "Lost <count>" tile; clicking it opens
 * the column and the arrow in its header closes it again. Cards open the Status panel; drops (also onto the
 * collapsed Lost tile) use the same phase path.
 */
export function PipelineBoard({ quotations, selectedId, onSelect, onDropPhase }: PipelineBoardProps) {
  const [overCol, setOverCol] = useState<QuotationPhase | null>(null);
  const [lostOpen, setLostOpen] = useState(false);

  const drop = (e: React.DragEvent, col: QuotationPhase) => {
    e.preventDefault();
    setOverCol(null);
    const q = quotations.find((x) => x.id === e.dataTransfer.getData('text/plain'));
    if (!q || q.phase === col) return;
    onDropPhase(q, col);
  };
  const dropTarget = (col: QuotationPhase) => ({
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOverCol(col); },
    onDragLeave: () => setOverCol(null),
    onDrop: (e: React.DragEvent) => drop(e, col),
  });

  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-start">
      {BOARD_ORDER.map((col) => {
        const items = quotations.filter((q) => q.phase === col);
        const sum = columnSummary(quotations, col);

        if (col === 'Lost' && !lostOpen) {
          return (
            <button
              key={col}
              type="button"
              data-testid="column-Lost"
              aria-expanded={false}
              aria-label={`Lost ${sum.count}: show lost quotations`}
              title="Show lost quotations"
              onClick={() => setLostOpen(true)}
              {...dropTarget(col)}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 hover:bg-muted/60',
                overCol === col && 'ring-2 ring-primary',
              )}
            >
              <PhaseBadge phase={col} />
              <span className="text-sm text-muted-foreground" data-testid="count-Lost">{sum.count}</span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
          );
        }

        return (
          <div
            key={col}
            data-testid={`column-${col}`}
            {...dropTarget(col)}
            className={cn('min-w-0 flex-1 rounded-lg border border-border bg-muted/30 p-3', overCol === col && 'ring-2 ring-primary')}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PhaseBadge phase={col} />
                <span className="text-sm text-muted-foreground" data-testid={`count-${col}`}>{sum.count}</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-sm font-medium tabular-nums" data-testid={`amount-${col}`}>{sum.label}</span>
                {col === 'Lost' && (
                  <button
                    type="button"
                    aria-expanded
                    aria-label="Hide lost quotations"
                    title="Hide lost quotations"
                    onClick={() => setLostOpen(false)}
                    className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-2">
              {items.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No quotations</p>}
              {items.map((q) => {
                const m = cardModel(q);
                return (
                  <div
                    key={q.id} draggable data-testid={`card-${q.id}`}
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', q.id)}
                    className={cn(
                      'cursor-grab rounded-md border border-border bg-background shadow-sm',
                      selectedId === q.id && 'ring-2 ring-primary',
                    )}
                  >
                    <button className="w-full p-3 text-left" onClick={() => onSelect(q)}>
                      <div className="font-mono text-xs font-semibold">{m.number}</div>
                      <div className="mt-0.5 text-sm font-medium">{m.customerName}</div>
                      {m.contactName && <div className="text-xs text-muted-foreground">POC: {m.contactName}</div>}
                      <div className="font-mono text-xs text-muted-foreground">{m.hireAgreementNo}</div>
                      <div className="mt-1 text-sm tabular-nums text-muted-foreground">{m.amountLabel}</div>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
