// Delivery Note content and PDF. The snapshot below is exactly what the server stores for the document version,
// so the same inputs always render the same content. Must not import services.ts, appStore.ts or any store.
import { qrDataUrl } from '@/services/collectionPdf';
import type { DeliveryNoteDto } from '@/services/api/documents';
import type { CompanyDto } from '@/types/api';

// dn-2: own layout (letterhead, Deliver to / Hire details boxes, equipment table, QR and delivery status, declaration,
// signature boxes, footer) instead of the generic section list.
export const DN_TEMPLATE_VERSION = 'dn-2';
// 2: adds the delivery QR (company, note, customer code, fleet number) and the customer code.
// 3: the QR holds the QT number, delivery date and fleet number (no customer code); adds the QT number.
// 4: the QR also holds the customer name; the caption shows customer, QT number and fleet. The scan time is recorded on scan.
// 5: adds the company (lessor), the POC, serial number, make and model, and how the delivery was confirmed.
export const DN_SNAPSHOT_SCHEMA_VERSION = '5';

export interface DeliveryNoteSnapshot extends Record<string, unknown> {
  number: string;
  noteDate: string;
  qtNumber: string;
  agreementNo: string | null;
  company: { name: string; address: string; phone: string; email: string; taxRegistrationNo: string; tradeLicense: string };
  customer: { name: string; code: string };
  poc: { name: string; phone: string; email: string };
  deliveryAddress: string;
  driverName: string | null;
  receivedByName: string | null;
  notes: string | null;
  machine: { fleetNo: string; assetNo: string; serialNo: string; make: string; model: string };
  hire: { startDate: string; endDate: string };
  /** Delivery QR text; scanned by the Site Supervisor to confirm the delivery. */
  qrPayload: string;
  delivery: { deliveredAt: string | null; byName: string | null; method: 'QR_SCAN' | 'MANUAL' | null };
}

type Company = Pick<CompanyDto, 'name' | 'address' | 'city' | 'countryCode' | 'phone' | 'email' | 'taxRegistrationNo' | 'tradeLicense'>;

/** Builds the snapshot from the delivery note and the company profile (the lessor printed in the letterhead). */
export function deliveryNoteSnapshot(dn: DeliveryNoteDto, company: Company | undefined): DeliveryNoteSnapshot {
  return {
    number: dn.number,
    noteDate: dn.noteDate,
    qtNumber: dn.qtNumber ?? dn.bookingReference,
    agreementNo: dn.agreementNo,
    company: {
      name: company?.name ?? '',
      address: [company?.address, company?.city, company?.countryCode].filter((v) => v && v.trim() !== '').join(', '),
      phone: company?.phone ?? '',
      email: company?.email ?? '',
      taxRegistrationNo: company?.taxRegistrationNo ?? '',
      tradeLicense: company?.tradeLicense ?? '',
    },
    customer: { name: dn.customerName, code: dn.customerCode },
    poc: { name: dn.pocName ?? '', phone: dn.pocPhone ?? '', email: dn.pocEmail ?? '' },
    deliveryAddress: dn.deliveryAddress,
    driverName: dn.driverName,
    receivedByName: dn.receivedByName,
    notes: dn.notes,
    machine: { fleetNo: dn.fleetNo, assetNo: dn.assetNo, serialNo: dn.serialNo, make: dn.machineMake, model: dn.machineModel },
    hire: { startDate: dn.hireStartDate, endDate: dn.hireEndDate },
    qrPayload: dn.qrPayload,
    delivery: { deliveredAt: dn.deliveredAt, byName: dn.confirmedByName, method: dn.confirmationMethod },
  };
}

const dash = (v: string | null | undefined): string => (v && v.trim() !== '' ? v : '-');
/** 2026-12-05 -> 05-12-2026 */
export const dmy = (isoDate: string | null | undefined): string =>
  isoDate && /^\d{4}-\d{2}-\d{2}/.test(isoDate) ? `${isoDate.slice(8, 10)}-${isoDate.slice(5, 7)}-${isoDate.slice(0, 4)}` : '-';
const stamp = (iso: string): string => `${dmy(iso)} ${iso.slice(11, 16)}`;

export interface DeliveryNoteLayout {
  letterhead: { name: string; lines: string[] };
  title: string;
  meta: [string, string][];
  deliverTo: [string, string][];
  hireDetails: [string, string][];
  equipment: { head: string[]; row: string[] };
  notes: string | null;
  qr: string;
  qrCaption: string;
  /** Delivered stamp, or the instruction to scan when still pending. */
  status: { delivered: boolean; text: string };
  declaration: string;
  signatures: string[];
  footer: string;
}

/** Everything printed on the note, in reading order. Pure, so tests can check the content without a PDF. */
export function deliveryNoteLayout(s: DeliveryNoteSnapshot): DeliveryNoteLayout {
  const c = s.company;
  const lines = [
    c.address,
    [c.phone && `Tel: ${c.phone}`, c.email && `Email: ${c.email}`].filter(Boolean).join('  |  '),
    [c.taxRegistrationNo && `TRN: ${c.taxRegistrationNo}`, c.tradeLicense && `Trade Licence: ${c.tradeLicense}`].filter(Boolean).join('  |  '),
  ].filter((l) => l && l.trim() !== '');
  const how = s.delivery.method === 'MANUAL' ? 'marked as delivered' : 'confirmed by QR scan';
  return {
    letterhead: { name: dash(c.name), lines },
    title: 'DELIVERY NOTE',
    meta: [['DN No.', s.number], ['Date', dmy(s.noteDate)], ['Quotation No.', dash(s.qtNumber)]],
    deliverTo: [
      ['Customer', dash(s.customer.name)],
      ['Customer ID', dash(s.customer.code)],
      ['POC contact name', dash(s.poc.name)],
      ['POC contact phone', dash(s.poc.phone)],
      ['POC email', dash(s.poc.email)],
      ['Delivery address', dash(s.deliveryAddress)],
    ],
    hireDetails: [
      ['Quotation No.', dash(s.qtNumber)],
      ['Hire agreement', dash(s.agreementNo)],
      ['Delivery date', dmy(s.noteDate)],
      ['Hire period', `${dmy(s.hire.startDate)} to ${dmy(s.hire.endDate)}`],
      ['Driver', dash(s.driverName)],
      ['Received by', dash(s.receivedByName)],
    ],
    equipment: {
      head: ['#', 'Fleet No.', 'Asset No.', 'Make / Model', 'Serial No.', 'Qty'],
      row: ['1', dash(s.machine.fleetNo), dash(s.machine.assetNo), dash(`${s.machine.make} ${s.machine.model}`.trim()), dash(s.machine.serialNo), '1'],
    },
    notes: s.notes && s.notes.trim() !== '' ? s.notes : null,
    qr: s.qrPayload,
    qrCaption: `${s.customer.name} \u00B7 ${s.qtNumber} \u00B7 ${s.machine.fleetNo}`,
    status: s.delivery.deliveredAt
      ? { delivered: true, text: `DELIVERED ${stamp(s.delivery.deliveredAt)}${s.delivery.byName ? ` by ${s.delivery.byName}` : ''} (${how})` }
      : { delivered: false, text: 'Site Supervisor: scan this code at the site to confirm the delivery and start the hire.' },
    declaration: `We, ${dash(s.customer.name)}, confirm receipt of the equipment listed above in good working condition, `
      + 'together with its operating manual and keys, at the delivery address on the date stated.',
    signatures: ['Delivered by (Driver)', 'Received by (Customer)', `For ${dash(c.name)}`],
    footer: `${dash(c.name)}  \u00B7  Delivery Note ${s.number}  \u00B7  ${dash(s.qtNumber)}`,
  };
}

const BLUE: [number, number, number] = [30, 64, 175];
const INK: [number, number, number] = [31, 41, 55];
const MUTED: [number, number, number] = [107, 114, 128];
const LINE: [number, number, number] = [209, 213, 219];
const GREEN: [number, number, number] = [4, 120, 87];

/** A4 portrait. One page: the content is short and fixed (one machine per delivery note). */
export async function deliveryNotePdf(s: DeliveryNoteSnapshot): Promise<Blob> {
  const L = deliveryNoteLayout(s);
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const m = 14;
  const inner = W - m * 2;
  const color = (c: [number, number, number]) => doc.setTextColor(c[0], c[1], c[2]);
  const font = (style: 'normal' | 'bold', size: number) => { doc.setFont('helvetica', style); doc.setFontSize(size); };

  // Letterhead: company on the left, title and numbers on the right, blue rule under both.
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, W, 4, 'F');
  font('bold', 15); color(INK);
  doc.text(doc.splitTextToSize(L.letterhead.name, inner * 0.55) as string[], m, 16);
  font('normal', 8.5); color(MUTED);
  let ly = 22;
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
    color(MUTED); doc.text(`${k}`, W - m - 42, my);
    color(INK); font('bold', 9); doc.text(v, W - m, my, { align: 'right' }); font('normal', 9);
    my += 5;
  }
  let y = Math.max(ly, my) + 3;
  doc.setDrawColor(...BLUE); doc.setLineWidth(0.6);
  doc.line(m, y, W - m, y);
  doc.setLineWidth(0.2);
  y += 6;

  // Two boxes: Deliver to | Hire details.
  const gap = 6;
  const boxW = (inner - gap) / 2;
  const labelW = 30;
  const wrap = (rows: [string, string][]) => {
    font('normal', 8.5);
    return rows.map(([k, v]) => [k, doc.splitTextToSize(v, boxW - labelW - 6) as string[]] as const);
  };
  const heightOf = (wrapped: ReturnType<typeof wrap>) => 9 + wrapped.reduce((n, [, v]) => n + v.length * 4.3 + 1.2, 0) + 2;
  const left = wrap(L.deliverTo);
  const right = wrap(L.hireDetails);
  const boxH = Math.max(heightOf(left), heightOf(right)); // both boxes the same height
  const box = (x: number, title: string, wrapped: ReturnType<typeof wrap>): void => {
    const h = boxH;
    doc.setDrawColor(...LINE); doc.roundedRect(x, y, boxW, h, 1.5, 1.5);
    doc.setFillColor(239, 246, 255); doc.roundedRect(x, y, boxW, 7, 1.5, 1.5, 'F');
    font('bold', 9); color(BLUE); doc.text(title.toUpperCase(), x + 3, y + 4.8);
    let ry = y + 12;
    for (const [k, v] of wrapped) {
      font('normal', 8.5); color(MUTED); doc.text(k, x + 3, ry);
      font(k === 'Customer' ? 'bold' : 'normal', 8.5); color(INK); doc.text(v, x + 3 + labelW, ry);
      ry += v.length * 4.3 + 1.2;
    }
  };
  box(m, 'Deliver to', left);
  box(m + boxW + gap, 'Hire details', right);
  y += boxH + 7;

  // Equipment table.
  font('bold', 10); color(INK); doc.text('Equipment', m, y); y += 3;
  const colW = [8, 26, 26, 58, 46, 18].map((w) => (w / 182) * inner);
  const drawRow = (cells: string[], head: boolean) => {
    const wrapped = cells.map((c, i) => doc.splitTextToSize(c, colW[i] - 3) as string[]);
    const h = Math.max(...wrapped.map((w) => w.length)) * 4.3 + 4;
    if (head) { doc.setFillColor(...BLUE); doc.rect(m, y, inner, h, 'F'); } else { doc.setDrawColor(...LINE); doc.rect(m, y, inner, h); }
    font(head ? 'bold' : 'normal', 8.5); color(head ? [255, 255, 255] : INK);
    let x = m;
    wrapped.forEach((w, i) => { doc.text(w, x + 1.5, y + 5); x += colW[i]; });
    y += h;
  };
  drawRow(L.equipment.head, true);
  drawRow(L.equipment.row, false);
  y += 6;

  if (L.notes) {
    font('bold', 9); color(INK); doc.text('Notes', m, y);
    font('normal', 8.5); color(INK);
    const wrapped = doc.splitTextToSize(L.notes, inner) as string[];
    doc.text(wrapped, m, y + 5);
    y += 5 + wrapped.length * 4.3 + 4;
  }

  // QR with its caption and the delivery status, next to the declaration.
  const qrSize = 38;
  doc.setDrawColor(...LINE); doc.roundedRect(m, y, inner, qrSize + 14, 1.5, 1.5);
  doc.addImage(await qrDataUrl(L.qr), 'PNG', m + 3, y + 3, qrSize, qrSize);
  font('bold', 7.5); color(INK);
  doc.text(doc.splitTextToSize(L.qrCaption, qrSize + 4) as string[], m + 3 + qrSize / 2, y + qrSize + 6, { align: 'center' });
  const tx = m + qrSize + 10;
  const tw = inner - qrSize - 13;
  font('bold', 10); color(L.status.delivered ? GREEN : BLUE);
  doc.text(L.status.delivered ? 'Delivery confirmed' : 'Delivery confirmation', tx, y + 8);
  font(L.status.delivered ? 'bold' : 'normal', 8.5); color(L.status.delivered ? GREEN : INK);
  const statusLines = doc.splitTextToSize(L.status.text, tw) as string[];
  doc.text(statusLines, tx, y + 14);
  font('normal', 8.5); color(INK);
  doc.text(doc.splitTextToSize(L.declaration, tw) as string[], tx, y + 16 + statusLines.length * 4.3 + 3);
  y += qrSize + 14 + 10;

  // Signature boxes: name, signature, date.
  const sigGap = 6;
  const sigW = (inner - sigGap * 2) / 3;
  const sigH = 34;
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

  // Footer.
  doc.setDrawColor(...LINE); doc.line(m, H - 14, W - m, H - 14);
  font('normal', 7.5); color(MUTED);
  doc.text(L.footer, m, H - 9);
  doc.text('Page 1 of 1', W - m, H - 9, { align: 'right' });
  return doc.output('blob');
}
