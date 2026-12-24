// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';

const toasts = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock('@/lib/toast-helper', () => ({
  toastSuccess: toasts.success, toastError: toasts.error, toastInfo: vi.fn(), toastWarning: vi.fn(),
}));
const api = vi.hoisted(() => ({
  lpos: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn() },
  files: { upload: vi.fn(), get: vi.fn() },
  quotations: { list: vi.fn() },
  customers: { list: vi.fn() },
  agreements: { list: vi.fn() },
  branches: { list: vi.fn() },
  fetchBlob: vi.fn(),
  saveBlob: vi.fn(),
}));
vi.mock('@/services/api/customerLpos', () => ({ customerLposApi: api.lpos }));
// Keep the real exports (FileScanError, ...) and make the scan wait read the fake file service of this test.
vi.mock('@/services/api/files', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/api/files')>();
  return {
    ...actual,
    filesApi: api.files,
    waitUntilScanned: async (id: string) => {
      const file = await api.files.get(id);
      if (file.scanStatus !== 'Clean') throw new actual.FileScanError('rejected', `The file was ${file.scanStatus}.`);
      return file;
    },
  };
});
vi.mock('@/services/api/quotations', () => ({ quotationsApi: api.quotations }));
vi.mock('@/services/api/customers', () => ({ customersApi: api.customers }));
vi.mock('@/services/api/hireAgreements', () => ({ hireAgreementsApi: api.agreements }));
vi.mock('@/services/api/company', () => ({ branchesApi: api.branches }));
vi.mock('@/services/api/fileDownload', () => ({ fetchFileBlob: api.fetchBlob }));
vi.mock('@/services/collectionPdf', async (orig) => ({
  ...(await orig<typeof import('@/services/collectionPdf')>()), downloadBlob: api.saveBlob,
}));

import { LpoPage } from './LpoPage';
import {
  agreementDto, branchDto, customerDto, lpoDto, page, quotationDto, renderScreen, setSessionReady, staleError, unavailableError,
  validationError,
} from '@/test-support/apiScreens';

async function openNewForm() {
  fireEvent.click(await screen.findByRole('button', { name: /new lpo/i }));
  await screen.findByText('New LPO', { selector: '[role="dialog"] *' });
}

beforeEach(() => {
  vi.clearAllMocks();
  setSessionReady();
  api.lpos.list.mockResolvedValue(page([lpoDto('l1', 'q1')]));
  api.quotations.list.mockResolvedValue(page([quotationDto('q1', 'WON')]));
  api.customers.list.mockResolvedValue(page([customerDto()]));
  api.agreements.list.mockResolvedValue(page([agreementDto('ha1', 'q1')]));
  api.branches.list.mockResolvedValue(page([branchDto('b-1', 'Dubai HQ')]));
});
afterEach(cleanup);

describe('LPO page (API)', () => {
  it('shows a loading state, then lists the LPOs with their quotation and customer', async () => {
    api.lpos.list.mockReturnValue(new Promise(() => {}));
    const { container } = renderScreen(<LpoPage />);
    expect(container.querySelector('.animate-spin')).toBeTruthy();
    cleanup();
    api.lpos.list.mockResolvedValue(page([lpoDto('l1', 'q1')]));
    renderScreen(<LpoPage />);
    expect(await screen.findByText('LPO-l1')).toBeTruthy();
    expect(await screen.findByText('QT-2026-q1')).toBeTruthy();
  });

  it('creates an LPO for the selected quotation with an idempotency submission id', async () => {
    api.lpos.create.mockResolvedValue(lpoDto('l2', 'q1', { lpoNo: 'PO-77' }));
    renderScreen(<LpoPage />);
    await openNewForm();
    await waitFor(() => expect(screen.getByRole('option', { name: /QT-2026-q1/ })).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/Quotation/), { target: { value: 'q1' } });
    fireEvent.change(screen.getByLabelText(/LPO number/), { target: { value: 'PO-77' } });
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '450' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create LPO' }));

    await waitFor(() => expect(api.lpos.create).toHaveBeenCalledTimes(1));
    const [body, submissionId] = api.lpos.create.mock.calls[0];
    expect(body).toMatchObject({ quotationId: 'q1', customerId: 'c-1', lpoNo: 'PO-77', amount: '450' });
    expect(body).not.toHaveProperty('fileId');
    expect(typeof submissionId).toBe('string');
    await waitFor(() => expect(toasts.success).toHaveBeenCalledWith('LPO created'));
  });

  it('uploads the optional file and attaches it once the scan reports Clean', async () => {
    api.files.upload.mockResolvedValue({ id: 'f-9', scanStatus: 'Pending' });
    api.files.get.mockResolvedValue({ id: 'f-9', scanStatus: 'Clean' });
    api.lpos.create.mockResolvedValue(lpoDto('l3', 'q1', { fileId: 'f-9' }));
    renderScreen(<LpoPage />);
    await openNewForm();
    await waitFor(() => expect(screen.getByRole('option', { name: /QT-2026-q1/ })).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/Quotation/), { target: { value: 'q1' } });
    fireEvent.change(screen.getByLabelText(/LPO number/), { target: { value: 'PO-1' } });
    const file = new File(['%PDF-1.4'], 'lpo.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText(/LPO file/), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Create LPO' }));

    await waitFor(() => expect(api.lpos.create).toHaveBeenCalledTimes(1));
    expect(api.files.upload).toHaveBeenCalledTimes(1);
    expect(api.lpos.create.mock.calls[0][0]).toMatchObject({ fileId: 'f-9' });
  });

  it('keeps the form values and shows the field error and correlation id when the API rejects the create', async () => {
    api.lpos.create.mockRejectedValue(validationError());
    renderScreen(<LpoPage />);
    await openNewForm();
    await waitFor(() => expect(screen.getByRole('option', { name: /QT-2026-q1/ })).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/Quotation/), { target: { value: 'q1' } });
    fireEvent.change(screen.getByLabelText(/LPO number/), { target: { value: 'PO-keep' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create LPO' }));

    const err = await screen.findByTestId('api-error');
    expect(err.textContent).toContain('Check the entered values');
    expect(err.textContent).toContain('corr-422');
    expect((screen.getByLabelText(/LPO number/) as HTMLInputElement).value).toBe('PO-keep');
    expect(toasts.success).not.toHaveBeenCalled();
  });

  it('edits an LPO with the row version as the precondition and offers a reload on 409', async () => {
    api.lpos.update.mockRejectedValueOnce(staleError());
    api.lpos.get.mockResolvedValue(lpoDto('l1', 'q1', { rowVersion: 6 }));
    renderScreen(<LpoPage />);
    fireEvent.click(await screen.findByText('LPO-l1'));
    await screen.findByText('Edit LPO LPO-l1');
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '1000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await screen.findByText(/changed by someone else/i);
    expect(api.lpos.update.mock.calls[0].slice(0, 2)).toEqual(['l1', 1]);
    fireEvent.click(screen.getByRole('button', { name: /reload latest/i }));
    await waitFor(() => expect(screen.queryByTestId('api-error')).toBeNull());
    expect((screen.getByLabelText(/Amount/) as HTMLInputElement).value).toBe('1000');

    api.lpos.update.mockResolvedValue(lpoDto('l1', 'q1', { rowVersion: 7 }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(api.lpos.update).toHaveBeenCalledTimes(2));
    expect(api.lpos.update.mock.calls[1].slice(0, 2)).toEqual(['l1', 6]);
  });

  it('shows the service-unavailable message naming /api/v1 and no LPOs on 503', async () => {
    api.lpos.list.mockRejectedValue(unavailableError());
    renderScreen(<LpoPage />);
    const err = await screen.findByTestId('api-error');
    expect(err.textContent).toContain('/api/v1');
    expect(screen.queryByText('LPO-l1')).toBeNull();
  });
});

describe('LPO attachment column', () => {
  it('has an Attachment column: a download button with the file name, or a dash when nothing is attached', async () => {
    api.lpos.list.mockResolvedValue(page([
      lpoDto('l1', 'q1', { lpoNo: 'LPO-ABC-1', fileId: 'f-1', fileName: 'ABC LPO signed.pdf', fileContentType: 'application/pdf' }),
      lpoDto('l2', 'q1', { lpoNo: 'LPO-ABC-2' }),
    ]));
    renderScreen(<LpoPage />);
    await screen.findByText('LPO-ABC-1');
    expect(screen.getAllByRole('columnheader').map((c) => c.textContent?.trim())).toContain('Attachment');
    expect(screen.getByRole('button', { name: 'Download attachment ABC LPO signed.pdf of LPO LPO-ABC-1' })).toBeTruthy();
    const row2 = screen.getByText('LPO-ABC-2').closest('tr') as HTMLElement;
    expect(row2.querySelector('button[aria-label^="Download attachment"]')).toBeNull();
    expect(row2.textContent).toContain('—');
  });
  it('downloads the stored file under its name without opening the edit form', async () => {
    api.lpos.list.mockResolvedValue(page([lpoDto('l1', 'q1', { lpoNo: 'LPO-ABC-1', fileId: 'f-1', fileName: 'ABC LPO signed.pdf' })]));
    const blob = new Blob(['%PDF']);
    api.fetchBlob.mockResolvedValue(blob);
    renderScreen(<LpoPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Download attachment ABC LPO signed.pdf/ }));
    await waitFor(() => expect(api.saveBlob).toHaveBeenCalledWith(blob, 'ABC LPO signed.pdf'));
    expect(api.fetchBlob).toHaveBeenCalledWith('f-1');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('names a file without a stored name after the LPO number, and shows a failed download as an error', async () => {
    api.lpos.list.mockResolvedValue(page([lpoDto('l1', 'q1', { lpoNo: 'LPO / 7', fileId: 'f-7', fileName: null, fileContentType: 'image/png' })]));
    api.fetchBlob.mockRejectedValueOnce(new Error('File not found')).mockResolvedValueOnce(new Blob(['png']));
    renderScreen(<LpoPage />);
    const btn = await screen.findByRole('button', { name: /Download attachment LPO-7.png/ });
    fireEvent.click(btn);
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith(expect.stringContaining('File not found')));
    fireEvent.click(btn);
    await waitFor(() => expect(api.saveBlob).toHaveBeenCalledWith(expect.any(Blob), 'LPO-7.png'));
  });
  it('shows the attached file name in the edit form', async () => {
    api.lpos.list.mockResolvedValue(page([lpoDto('l1', 'q1', { lpoNo: 'LPO-ABC-1', fileId: 'f-1', fileName: 'ABC LPO signed.pdf' })]));
    renderScreen(<LpoPage />);
    fireEvent.click(await screen.findByText('LPO-ABC-1'));
    expect(await screen.findByText('ABC LPO signed.pdf', { selector: '[role="dialog"] span' })).toBeTruthy();
  });
});
