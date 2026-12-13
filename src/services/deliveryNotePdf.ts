// Delivery Note content and PDF. The snapshot below is exactly what the server stores for the document version,
// so the same inputs always render the same content. Must not import services.ts, appStore.ts or any store.
import { renderPdf, type PdfContent } from '@/services/collectionPdf';
import type { DeliveryNoteDto } from '@/services/api/documents';
import type { Booking } from '@/types/booking';

export const DN_TEMPLATE_VERSION = 'dn-1';
// 2: adds the delivery QR (company, note, customer code, fleet number) and the customer code.
// 3: the QR holds the QT number, delivery date and fleet number (no customer code); adds the QT number.
// 4: the QR also holds the customer name; the caption shows customer, QT number and fleet. The scan time is recorded on scan.
export const DN_SNAPSHOT_SCHEMA_VERSION = '4';

export interface DeliveryNoteSnapshot extends Record<string, unknown> {
  number: string;
  noteDate: string;
  deliveryAddress: string;
  deliveredAt: string | null;
  receivedByName: string | null;
  driverName: string | null;
  notes: string | null;
  /** Delivery QR text; scanned by the Site Supervisor to confirm the delivery. */
  qrPayload: string;
  customerCode: string;
  /** Quotation number printed under the QR (the booking reference for a booking without a quotation). */
  qtNumber: string;
  booking: {
    reference: string;
    customerName: string;
    assetNo: string;
    fleetNo: string;
    machineModel: string;
    agreementNo: string | null;
    startDate: string;
    endDate: string;
    contactPhone: string;
  };
}

/** Builds the snapshot from the delivery note and its booking (`undefined` booking leaves the booking fields blank). */
export function deliveryNoteSnapshot(dn: DeliveryNoteDto, booking: Booking | undefined): DeliveryNoteSnapshot {
  return {
    number: dn.number,
    noteDate: dn.noteDate,
    deliveryAddress: dn.deliveryAddress,
    deliveredAt: dn.deliveredAt,
    receivedByName: dn.receivedByName,
    driverName: dn.driverName,
    notes: dn.notes,
    qrPayload: dn.qrPayload,
    customerCode: dn.customerCode,
    qtNumber: dn.qtNumber ?? dn.bookingReference,
    booking: {
      reference: dn.bookingReference,
      customerName: booking?.customerName || dn.customerName || '',
      assetNo: booking?.assetNumber ?? '',
      fleetNo: booking?.fleetNo || dn.fleetNo,
      machineModel: booking?.machineModel ?? '',
      agreementNo: booking?.agreementNo ?? null,
      startDate: booking?.startDate ?? '',
      endDate: booking?.endDate ?? '',
      contactPhone: booking?.contactPhone ?? '',
    },
  };
}

const dash = (v: string | null | undefined): string => (v && v.trim() !== '' ? v : '-');

export function deliveryNoteContent(s: DeliveryNoteSnapshot): PdfContent {
  return {
    title: 'Delivery Note',
    number: s.number,
    sections: [
      {
        heading: 'Delivery',
        rows: [
          ['Date', dash(s.noteDate)],
          ['Delivery Address', dash(s.deliveryAddress)],
          ['Delivered At', dash(s.deliveredAt ? s.deliveredAt.replace('T', ' ').slice(0, 16) : null)],
          ['Driver', dash(s.driverName)],
          ['Received By', dash(s.receivedByName)],
          ['Notes', dash(s.notes)],
        ],
      },
      {
        heading: 'Booking',
        rows: [
          ['Booking', dash(s.booking.reference)],
          ['Customer', dash(s.booking.customerName)],
          ['Customer ID', dash(s.customerCode)],
          ['Site Contact', dash(s.booking.contactPhone)],
          ['Hire Agreement', dash(s.booking.agreementNo)],
          ['Hire Period', `${dash(s.booking.startDate)} to ${dash(s.booking.endDate)}`],
        ],
      },
      {
        heading: 'Machine',
        rows: [
          ['Asset No', dash(s.booking.assetNo)],
          ['Fleet No', dash(s.booking.fleetNo)],
          ['Machine', dash(s.booking.machineModel)],
        ],
      },
    ],
    qr: s.qrPayload,
    qrCaption: `${s.booking.customerName} \u00B7 ${s.qtNumber} \u00B7 ${s.booking.fleetNo}`,
    signatures: ['Driver Signature', 'Received By (Customer)', 'Authorised Signatory'],
  };
}

export function deliveryNotePdf(s: DeliveryNoteSnapshot): Promise<Blob> {
  return renderPdf(deliveryNoteContent(s));
}
