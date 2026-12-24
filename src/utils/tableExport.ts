// List export shared by the Customers and Fleet screens: CSV (for Excel) and PDF (A4 landscape table).
// Runs in the browser on the rows the user sees.

export interface ExportColumn<T> {
  header: string;
  value: (row: T) => string;
  /** Relative width in the PDF table. */
  width: number;
}

/**
 * One CSV cell. Quotes when needed, doubles quotes, and neutralises spreadsheet formulas: a value starting with
 * = + - @ (or a tab / carriage return) is prefixed with a quote so Excel shows it as text instead of running it.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV text with a UTF-8 BOM so Excel reads Arabic and other non-ASCII text correctly. */
export function toCsv<T>(rows: readonly T[], columns: readonly ExportColumn<T>[]): string {
  const lines = [columns.map((c) => csvCell(c.header)).join(',')];
  for (const r of rows) lines.push(columns.map((c) => csvCell(c.value(r))).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/** File name with today's date, e.g. fleet-2026-12-22.csv */
export function datedFileName(prefix: string, ext: 'csv' | 'pdf', today: Date = new Date()): string {
  return `${prefix}-${today.toISOString().slice(0, 10)}.${ext}`;
}

/** A4 landscape PDF: title, company, date, row count, then a paged table with the header repeated on each page. */
export async function tablePdf<T>(
  rows: readonly T[],
  columns: readonly ExportColumn<T>[],
  meta: { title: string; companyName: string; noun: [singular: string, plural: string]; generatedAt?: Date },
): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const tableW = pageW - margin * 2;
  const totalWeight = columns.reduce((s, c) => s + c.width, 0);
  const widths = columns.map((c) => (c.width / totalWeight) * tableW);
  const lineH = 3.6;
  const generated = (meta.generatedAt ?? new Date()).toLocaleString();
  const count = `${rows.length} ${rows.length === 1 ? meta.noun[0] : meta.noun[1]}`;
  const header = (page: number) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(meta.title, margin, 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`${meta.companyName} · ${count} · ${generated}`, margin, 19);
    doc.text(`Page ${page}`, pageW - margin, 19, { align: 'right' });
    let x = margin;
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, 22, tableW, 6, 'F');
    doc.setFont('helvetica', 'bold');
    columns.forEach((c, i) => { doc.text(c.header, x + 1, 26); x += widths[i]; });
    doc.setFont('helvetica', 'normal');
    return 31;
  };
  let page = 1;
  let y = header(page);
  if (rows.length === 0) doc.text(`No ${meta.noun[1]}.`, margin, y + 2);
  for (const r of rows) {
    const cells = columns.map((c, i) => doc.splitTextToSize(c.value(r) || '-', widths[i] - 2) as string[]);
    const height = Math.max(...cells.map((l) => l.length)) * lineH + 1.5;
    if (y + height > pageH - margin) {
      doc.addPage();
      page += 1;
      y = header(page);
    }
    let x = margin;
    cells.forEach((lines, i) => { doc.text(lines, x + 1, y); x += widths[i]; });
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + height - lineH + 0.5, margin + tableW, y + height - lineH + 0.5);
    y += height;
  }
  return doc.output('blob');
}
