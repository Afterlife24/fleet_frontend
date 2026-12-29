// PDF content builders and rendering for collection documents.
// Must not import services.ts, appStore.ts or any store.
import { buildQrPayload, lineAmount, tpsTotal } from '@/services/collectionCore';
import type { MachineLite } from '@/services/collectionCore';
import type {
  CollectionNote,
  MqdRecord,
  ReferenceFields,
  TpsDocument,
} from '@/types/collection';
import type { CompanyDto } from '@/types/api';

export interface PdfContent {
  title: string;
  number: string;
  sections: { heading: string; rows: [string, string][] }[];
  table?: { head: string[]; rows: string[][]; footer?: string[] };
  qr?: string;
  /** Printed under the QR code (fleet number). */
  qrCaption?: string;
  signatures: string[];
}

const dash = (v: string | undefined | null): string => (v && v.trim() !== '' ? v : '-');
const money = (n: number): string => n.toFixed(2);

function referenceRows(r: ReferenceFields): { heading: string; rows: [string, string][] }[] {
  const refRows: [string, string][] = [
    ['Quotation', dash(r.quotationNo)],
    ['Invoice', dash(r.invoiceNo)],
    ['Hire Agreement', dash(r.hireAgreementNo)],
    ['Booking', dash(r.bookingRef)],
  ];
  const notes = (r.refNotes ?? []).filter((n) => n && n.trim() !== '');
  if (notes.length > 0) refRows.push(['Notes', notes.join('; ')]);
  return [
    { heading: 'References', rows: refRows },
    {
      heading: 'Customer',
      rows: [
        ['Customer', dash(r.customerName)],
        ['Site', dash(r.site)],
      ],
    },
    {
      heading: 'Fleet',
      rows: [
        ['Fleet No', dash(r.fleetNo)],
        ['Machine', dash(r.machineDescription)],
        ['Serial No', dash(r.serialNumber)],
      ],
    },
  ];
}

/** Printed under the collection note QR: the same code is scanned at the customer site and at the gate. */
export const COLLECTION_QR_CAPTION = 'Scan at pickup and at Gate IN';

/** The lessor printed in the letterhead (the same company profile the delivery note uses). */
export type CollectionNoteCompany = Pick<
  CompanyDto, 'name' | 'address' | 'city' | 'countryCode' | 'phone' | 'email' | 'taxRegistrationNo' | 'tradeLicense'
> & { timezone?: string | null };

export interface CollectionNoteLayout {
  letterhead: { name: string; lines: string[] };
  title: string;
  number: string;
  meta: [string, string][];
  collectFrom: [string, string][];
  collectionDetails: [string, string][];
  equipment: { head: string[]; row: string[] };
  status: { tone: 'pending' | 'done' | 'cancelled'; heading: string; lines: string[] };
  remarks: string;
  qr: string;
  qrCaption: string;
  /** Printed under the QR caption. */
  qrNumber: string;
  signatures: string[];
  footer: { left: string; generated: string };
}

/** 2026-12-05 -> 05-12-2026 */
const dmy = (isoDate: string | null | undefined): string =>
  isoDate && /^\d{4}-\d{2}-\d{2}/.test(isoDate) ? `${isoDate.slice(8, 10)}-${isoDate.slice(5, 7)}-${isoDate.slice(0, 4)}` : '-';

/** dd-mm-yyyy hh:mm in the company time zone when known, else the browser's. */
function stamp(value: string | Date, timeZone?: string | null): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return typeof value === 'string' ? value : '-';
  const fmt = (tz: string | undefined) => new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d);
  let parts: Intl.DateTimeFormatPart[];
  try { parts = fmt(timeZone || undefined); } catch { parts = fmt(undefined); }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('day')}-${get('month')}-${get('year')} ${get('hour')}:${get('minute')}`;
}

function statusOf(cn: CollectionNote, tz: string | null | undefined): CollectionNoteLayout['status'] {
  const by = cn.pickedUpByName ? ` by ${cn.pickedUpByName}` : '';
  const how = cn.pickupMethod === 'QR_SCAN' ? ' (QR scan)' : cn.pickupMethod === 'MANUAL' ? ' (marked as picked up)' : '';
  const picked = cn.pickedUpAt ? `PICKED UP ${stamp(cn.pickedUpAt, tz)}${by}${how}` : null;
  switch (cn.status) {
    case 'Collected':
    case 'Closed': {
      const when = cn.collectedAt ? ` ${stamp(cn.collectedAt, tz)}` : '';
      const ref = cn.collectedByGateRef ? `, gate pass ${cn.collectedByGateRef}` : '';
      return {
        tone: 'done',
        heading: cn.status === 'Closed' ? 'Collection closed' : 'Collection completed',
        lines: [`COLLECTED${when} at Gate IN${ref}`, ...(picked ? [picked] : [])],
      };
    }
    case 'Picked Up':
      return {
        tone: 'done',
        heading: 'Picked up from site',
        lines: [picked ?? 'PICKED UP', 'Yard: scan this code at Gate IN to record the return of the equipment.'],
      };
    case 'Cancelled':
      return { tone: 'cancelled', heading: 'Collection cancelled', lines: ['CANCELLED: this note is no longer valid for pickup or Gate IN.'] };
    case 'Scheduled':
      return {
        tone: 'pending',
        heading: 'Collection scheduled',
        lines: ['Driver: scan this code at the customer site at pickup. The yard scans the same code at Gate IN.'],
      };
    default:
      return {
        tone: 'pending',
        heading: 'Draft',
        lines: ['DRAFT: the collection is not scheduled yet.'],
      };
  }
}

/** Everything printed on the collection note, in reading order. Pure, so tests can check the content without a PDF. */
export function collectionNoteContent(
  cn: CollectionNote,
  company?: CollectionNoteCompany,
  generatedAt: Date = new Date(),
): CollectionNoteLayout {
  // The note's own QR (from the server) when known; older notes without one fall back to the machine QR.
  const noteQr = cn.qrPayload?.trim();
  const qr = noteQr || buildQrPayload({
    id: cn.machineId,
    orgId: cn.orgId,
    fleetNo: cn.fleetNo,
    assetNumber: cn.fleetNo,
  });
  const tz = company?.timezone;
  const name = dash(company?.name);
  const address = [company?.address, company?.city, company?.countryCode].filter((v) => v && v.trim() !== '').join(', ');
  const lines = [
    address,
    [company?.phone && `Tel: ${company.phone}`, company?.email && `Email: ${company.email}`].filter(Boolean).join('  |  '),
    [company?.taxRegistrationNo && `TRN: ${company.taxRegistrationNo}`, company?.tradeLicense && `Trade Licence: ${company.tradeLicense}`]
      .filter(Boolean).join('  |  '),
  ].filter((l) => l && l.trim() !== '');
  const site = cn.site?.trim() ?? '';
  const address2 = cn.collectionAddress?.trim() ?? '';
  const collectFrom: [string, string][] = [['Customer', dash(cn.customerName)]];
  if (site && address2 && site !== address2) {
    collectFrom.push(['Site', site], ['Collection address', address2]);
  } else {
    collectFrom.push(['Site / address', dash(address2 || site)]);
  }
  const scheduled = cn.scheduledCollectionAt ? stamp(cn.scheduledCollectionAt, tz) : dmy(cn.date);
  const remarks = cn.remarks?.trim() ?? '';
  return {
    letterhead: { name, lines },
    title: 'COLLECTION NOTE',
    number: cn.number,
    meta: [['CN No.', cn.number], ['Date', dmy(cn.date)], ['Status', dash(cn.status)]],
    collectFrom,
    collectionDetails: [
      ['Quotation No.', dash(cn.quotationNo)],
      ['Hire agreement No.', dash(cn.hireAgreementNo)],
      ['Booking ref', dash(cn.bookingRef)],
      ['Collection date', scheduled],
      ['Driver', dash(cn.driver)],
      ['Vehicle', dash(cn.vehicle)],
    ],
    equipment: {
      head: ['#', 'Fleet No.', 'Description (make / model)', 'Serial No.', 'Qty'],
      row: ['1', dash(cn.fleetNo), dash(cn.machineDescription), dash(cn.serialNumber), '1'],
    },
    status: statusOf(cn, tz),
    remarks: remarks === '' ? '-' : remarks,
    qr,
    qrCaption: noteQr ? COLLECTION_QR_CAPTION : dash(cn.fleetNo),
    qrNumber: cn.number,
    signatures: ['Collected by (driver)', 'Released by (customer)', 'Received at yard'],
    footer: {
      left: `${name}  \u00B7  Collection Note ${cn.number}${cn.quotationNo?.trim() ? `  \u00B7  ${cn.quotationNo}` : ''}`,
      generated: `Generated ${stamp(generatedAt, tz)}`,
    },
  };
}

export function mqdContent(mqd: MqdRecord): PdfContent {
  const fieldRows: [string, string][] = Object.entries(mqd.fields ?? {}).map(
    ([k, v]) => [k, dash(v)] as [string, string],
  );
  return {
    title: 'Machine Quality Document',
    number: mqd.number,
    sections: [
      {
        heading: 'Document',
        rows: [
          ['Date', dash(mqd.date)],
          ['Hirer', dash(mqd.hirer)],
        ],
      },
      ...referenceRows(mqd),
      { heading: 'Inspection', rows: fieldRows },
      {
        heading: 'Off-Hire Sign-off',
        rows: [
          ['Hirer', dash(mqd.hirer)],
          ['Date', dash(mqd.date)],
        ],
      },
    ],
    signatures: ['Inspector Signature', 'Hirer Off-Hire Sign-off'],
  };
}

export function tpsContent(tps: TpsDocument): PdfContent {
  const total = tpsTotal(tps.lines);
  return {
    title: 'Third-Party Services',
    number: tps.number,
    sections: [
      ...referenceRows(tps),
      {
        heading: 'Approval',
        rows: [
          ['Approved By', dash(tps.approvedBy)],
          ['Signature', dash(tps.signature)],
          ['Notes', dash(tps.notes)],
        ],
      },
    ],
    table: {
      head: ['Provider', 'Type', 'Description', 'Date', 'Ref/PO', 'Qty', 'Rate', 'Amount'],
      rows: tps.lines.map((l) => [
        l.provider,
        l.serviceType,
        l.description,
        l.date,
        l.reference,
        String(l.quantity),
        money(l.rate),
        money(lineAmount(l)),
      ]),
      footer: ['Total', '', '', '', '', '', '', money(total)],
    },
    signatures: ['Approved By', 'Provider Signature'],
  };
}

// ---------------------------------------------------------------- rendering

const BLUE: [number, number, number] = [30, 64, 175];
const QR_SIZE_MM = 38; // >= 35mm

export async function qrDataUrl(payload: string): Promise<string> {
  const mod = await import('qrcode');
  const toDataURL = mod.toDataURL ?? (mod as unknown as { default: typeof mod }).default.toDataURL;
  return toDataURL(payload, { errorCorrectionLevel: 'M', margin: 1, width: 400 });
}

export async function renderPdf(content: PdfContent): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const bottom = pageH - 16;
  let y = 0;

  const header = () => {
    doc.setFillColor(...BLUE);
    doc.rect(0, 0, pageW, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(content.title, margin, 15);
    doc.setFontSize(11);
    doc.text(content.number, pageW - margin, 15, { align: 'right' });
    doc.setTextColor(30, 30, 30);
    y = 34;
  };
  const ensure = (h: number) => {
    if (y + h > bottom) {
      doc.addPage();
      header();
    }
  };

  header();

  for (const s of content.sections) {
    ensure(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...BLUE);
    doc.text(s.heading, margin, y);
    doc.setDrawColor(...BLUE);
    doc.line(margin, y + 1.5, pageW - margin, y + 1.5);
    y += 7;
    doc.setTextColor(30, 30, 30);
    doc.setFontSize(10);
    for (const [label, value] of s.rows) {
      const lines: string[] = doc.splitTextToSize(value, pageW - margin * 2 - 52);
      ensure(lines.length * 5 + 2);
      doc.setFont('helvetica', 'bold');
      doc.text(label, margin, y);
      doc.setFont('helvetica', 'normal');
      doc.text(lines, margin + 52, y);
      y += lines.length * 5 + 1;
    }
    y += 4;
  }

  if (content.table) {
    const t = content.table;
    const usable = pageW - margin * 2;
    const widths = t.head.map((_, i) => (i === 2 ? usable * 0.22 : usable * (0.78 / (t.head.length - 1))));
    const drawRow = (cells: string[], bold: boolean, fill: boolean) => {
      doc.setFontSize(8);
      const wrapped = cells.map((c, i) => doc.splitTextToSize(c ?? '', widths[i] - 2) as string[]);
      const h = Math.max(...wrapped.map((w) => w.length)) * 4 + 3;
      ensure(h);
      if (fill) {
        doc.setFillColor(...BLUE);
        doc.rect(margin, y - 4, usable, h, 'F');
        doc.setTextColor(255, 255, 255);
      } else {
        doc.setTextColor(30, 30, 30);
      }
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      let x = margin;
      wrapped.forEach((w, i) => {
        doc.text(w, x + 1, y);
        x += widths[i];
      });
      doc.setTextColor(30, 30, 30);
      y += h;
    };
    drawRow(t.head, true, true);
    for (const r of t.rows) drawRow(r, false, false);
    if (t.footer) drawRow(t.footer, true, false);
    y += 6;
  }

  if (content.qr) {
    // The caption never leaves the page: centred under the QR when it fits, otherwise left-aligned at the margin and wrapped.
    let captionLines: string[] = [];
    if (content.qrCaption) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      captionLines = doc.splitTextToSize(content.qrCaption, pageW - margin * 2) as string[];
    }
    const captionH = captionLines.length * 5;
    ensure(QR_SIZE_MM + 7 + captionH);
    const qrImg = content.qr.startsWith('data:image/') ? content.qr : await qrDataUrl(content.qr);
    doc.addImage(qrImg, 'PNG', margin, y, QR_SIZE_MM, QR_SIZE_MM);
    if (captionLines.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      const fits = captionLines.length === 1 && doc.getTextWidth(captionLines[0]) <= QR_SIZE_MM;
      if (fits) doc.text(captionLines[0], margin + QR_SIZE_MM / 2, y + QR_SIZE_MM + 5, { align: 'center' });
      else doc.text(captionLines, margin, y + QR_SIZE_MM + 5);
    }
    y += QR_SIZE_MM + 7 + Math.max(captionH, 5);
  }

  if (content.signatures.length > 0) {
    ensure(28);
    y += 10;
    const n = content.signatures.length;
    const gap = 8;
    const w = (pageW - margin * 2 - gap * (n - 1)) / n;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setDrawColor(80, 80, 80);
    content.signatures.forEach((label, i) => {
      const x = margin + i * (w + gap);
      doc.line(x, y, x + w, y);
      doc.text(label, x, y + 5);
      doc.text('Date:', x, y + 10);
    });
  }

  return doc.output('blob');
}

const INK: [number, number, number] = [31, 41, 55];
const MUTED: [number, number, number] = [107, 114, 128];
const LINE: [number, number, number] = [209, 213, 219];
const GREEN: [number, number, number] = [4, 120, 87];
const RED: [number, number, number] = [185, 28, 28];

/**
 * A4 portrait, same look as the delivery note: letterhead, two info boxes, equipment table, status, remarks,
 * QR block, three signature boxes and footer. Usually one page; long remarks continue on a new page.
 */
export async function collectionNotePdf(
  cn: CollectionNote,
  machine?: MachineLite,
  company?: CollectionNoteCompany,
): Promise<Blob> {
  const L = collectionNoteContent(cn, company);
  // The machine QR is only the fallback for notes that have no QR of their own.
  if (machine && !cn.qrPayload?.trim()) L.qr = buildQrPayload(machine);
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const m = 14;
  const inner = W - m * 2;
  const bottom = H - 18; // above the footer rule
  const color = (c: [number, number, number]) => doc.setTextColor(c[0], c[1], c[2]);
  const font = (style: 'normal' | 'bold', size: number) => { doc.setFont('helvetica', style); doc.setFontSize(size); };
  const topBar = () => { doc.setFillColor(...BLUE); doc.rect(0, 0, W, 4, 'F'); };

  // Letterhead: company on the left, title and numbers on the right, blue rule under both.
  topBar();
  font('bold', 15); color(INK);
  const nameLines = doc.splitTextToSize(L.letterhead.name, inner * 0.55) as string[];
  doc.text(nameLines, m, 16);
  font('normal', 8.5); color(MUTED);
  let ly = 16 + nameLines.length * 6;
  for (const line of L.letterhead.lines) {
    const wrapped = doc.splitTextToSize(line, inner * 0.55) as string[];
    doc.text(wrapped, m, ly);
    ly += wrapped.length * 4;
  }
  font('bold', 20); color(BLUE);
  doc.text(L.title, W - m, 17, { align: 'right' });
  font('normal', 9);
  let my = 24;
  for (const [k, v] of L.meta) {
    color(MUTED); doc.text(k, W - m - 48, my);
    color(INK); font('bold', 9); doc.text(v, W - m, my, { align: 'right' }); font('normal', 9);
    my += 5;
  }
  let y = Math.max(ly, my) + 3;
  doc.setDrawColor(...BLUE); doc.setLineWidth(0.6);
  doc.line(m, y, W - m, y);
  doc.setLineWidth(0.2);
  y += 6;

  const ensure = (h: number) => {
    if (y + h > bottom) { doc.addPage(); topBar(); y = 14; }
  };

  // Two boxes: Collect from | Collection details.
  const gap = 6;
  const boxW = (inner - gap) / 2;
  const labelW = 32;
  const wrap = (rows: [string, string][]) => {
    font('normal', 8.5);
    return rows.map(([k, v]) => [k, doc.splitTextToSize(v, boxW - labelW - 6) as string[]] as const);
  };
  const heightOf = (wrapped: ReturnType<typeof wrap>) => 9 + wrapped.reduce((n, [, v]) => n + v.length * 4.3 + 1.2, 0) + 2;
  const left = wrap(L.collectFrom);
  const right = wrap(L.collectionDetails);
  const boxH = Math.max(heightOf(left), heightOf(right));
  const box = (x: number, title: string, wrapped: ReturnType<typeof wrap>): void => {
    doc.setDrawColor(...LINE); doc.roundedRect(x, y, boxW, boxH, 1.5, 1.5);
    doc.setFillColor(239, 246, 255); doc.roundedRect(x, y, boxW, 7, 1.5, 1.5, 'F');
    font('bold', 9); color(BLUE); doc.text(title.toUpperCase(), x + 3, y + 4.8);
    let ry = y + 12;
    for (const [k, v] of wrapped) {
      font('normal', 8.5); color(MUTED); doc.text(k, x + 3, ry);
      font(k === 'Customer' ? 'bold' : 'normal', 8.5); color(INK); doc.text(v, x + 3 + labelW, ry);
      ry += v.length * 4.3 + 1.2;
    }
  };
  box(m, 'Collect from', left);
  box(m + boxW + gap, 'Collection details', right);
  y += boxH + 7;

  // Equipment table.
  font('bold', 10); color(INK); doc.text('Equipment', m, y); y += 3;
  const colW = [8, 32, 78, 46, 18].map((w) => (w / 182) * inner);
  const drawRow = (cells: string[], head: boolean) => {
    font(head ? 'bold' : 'normal', 8.5);
    const wrapped = cells.map((c, i) => doc.splitTextToSize(c, colW[i] - 3) as string[]);
    const h = Math.max(...wrapped.map((w) => w.length)) * 4.3 + 4;
    if (head) { doc.setFillColor(...BLUE); doc.rect(m, y, inner, h, 'F'); } else { doc.setDrawColor(...LINE); doc.rect(m, y, inner, h); }
    color(head ? [255, 255, 255] : INK);
    let x = m;
    wrapped.forEach((w, i) => { doc.text(w, x + 1.5, y + 5); x += colW[i]; });
    y += h;
  };
  drawRow(L.equipment.head, true);
  drawRow(L.equipment.row, false);
  y += 7;

  // Remarks box.
  font('normal', 8.5);
  const remarkLines = doc.splitTextToSize(L.remarks, inner - 6) as string[];
  const lineH = 4.3;
  let rem = remarkLines;
  let first = true;
  while (first || rem.length > 0) {
    ensure(9 + lineH + 4);
    const fit = Math.max(1, Math.floor((bottom - y - 13) / lineH));
    const chunk = rem.slice(0, fit);
    rem = rem.slice(fit);
    const h = 9 + chunk.length * lineH + 2;
    doc.setDrawColor(...LINE); doc.roundedRect(m, y, inner, h, 1.5, 1.5);
    doc.setFillColor(239, 246, 255); doc.roundedRect(m, y, inner, 7, 1.5, 1.5, 'F');
    font('bold', 9); color(BLUE); doc.text(first ? 'REMARKS' : 'REMARKS (CONTINUED)', m + 3, y + 4.8);
    font('normal', 8.5); color(INK); doc.text(chunk, m + 3, y + 12);
    y += h + 6;
    first = false;
  }

  // QR with its caption and the note number, next to the collection status.
  const qrSize = 38;
  font('bold', 7.5);
  const captionLines = doc.splitTextToSize(L.qrCaption, qrSize + 4) as string[];
  const tx = m + qrSize + 10;
  const tw = inner - qrSize - 13;
  font('bold', 8.5);
  const statusLines = L.status.lines.map((l) => doc.splitTextToSize(l, tw) as string[]);
  const statusH = 14 + statusLines.reduce((n, l) => n + l.length * lineH + 1.5, 0);
  const qrBlockH = Math.max(qrSize + 6 + captionLines.length * 3.6 + 6, statusH + 4);
  ensure(qrBlockH);
  doc.setDrawColor(...LINE); doc.roundedRect(m, y, inner, qrBlockH, 1.5, 1.5);
  const qrImg = L.qr.startsWith('data:image/') ? L.qr : await qrDataUrl(L.qr);
  doc.addImage(qrImg, 'PNG', m + 3, y + 3, qrSize, qrSize);
  const cx = m + 3 + qrSize / 2;
  font('bold', 7.5); color(INK);
  doc.text(captionLines, cx, y + qrSize + 6, { align: 'center' });
  font('normal', 7.5); color(MUTED);
  doc.text(L.qrNumber, cx, y + qrSize + 6 + captionLines.length * 3.6, { align: 'center' });
  const tone = L.status.tone === 'done' ? GREEN : L.status.tone === 'cancelled' ? RED : BLUE;
  font('bold', 10); color(tone);
  doc.text(L.status.heading, tx, y + 8);
  let sy = y + 14;
  statusLines.forEach((lines, i) => {
    // The stamp line (first) is bold in the status colour; the instructions under it are plain.
    const stampLine = i === 0 && L.status.tone !== 'pending';
    font(stampLine || (i === 0 && L.status.heading === 'Draft') ? 'bold' : 'normal', 8.5);
    color(stampLine ? tone : INK);
    doc.text(lines, tx, sy);
    sy += lines.length * lineH + 1.5;
  });
  y += qrBlockH + 8;

  // Signature boxes: name, signature, date.
  const sigGap = 6;
  const sigW = (inner - sigGap * 2) / 3;
  const sigH = 34;
  ensure(sigH);
  L.signatures.forEach((label, i) => {
    const x = m + i * (sigW + sigGap);
    doc.setDrawColor(...LINE); doc.roundedRect(x, y, sigW, sigH, 1.5, 1.5);
    font('bold', 8.5); color(BLUE); doc.text(doc.splitTextToSize(label, sigW - 6) as string[], x + 3, y + 5.5);
    font('normal', 8); color(MUTED);
    for (const [j, field] of ['Name', 'Signature', 'Date'].entries()) {
      const fy = y + 14 + j * 7.5;
      doc.text(field, x + 3, fy);
      doc.setDrawColor(...LINE); doc.line(x + 20, fy + 0.8, x + sigW - 3, fy + 0.8);
    }
  });

  // Footer on every page.
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...LINE); doc.line(m, H - 14, W - m, H - 14);
    font('normal', 7.5); color(MUTED);
    doc.text(doc.splitTextToSize(L.footer.left, inner * 0.56) as string[], m, H - 9);
    doc.text(L.footer.generated, W - m - 48, H - 9, { align: 'center' });
    doc.text(`Page ${p} of ${pages}`, W - m, H - 9, { align: 'right' });
  }
  return doc.output('blob');
}

export async function mqdPdf(mqd: MqdRecord): Promise<Blob> {
  return renderPdf(mqdContent(mqd));
}

export async function tpsPdf(tps: TpsDocument): Promise<Blob> {
  return renderPdf(tpsContent(tps));
}

export function downloadBlob(blob: Blob, fileName: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
