// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';

const toasts = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock('@/lib/toast-helper', () => ({
  toastSuccess: toasts.success, toastError: toasts.error, toastInfo: vi.fn(), toastWarning: vi.fn(),
}));
const api = vi.hoisted(() => ({
  machines: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), archive: vi.fn(), setOperationalStatus: vi.fn() },
  models: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn() },
  docs: { list: vi.fn(), create: vi.fn(), deactivate: vi.fn() },
  files: { upload: vi.fn(), get: vi.fn() },
  branches: { list: vi.fn() },
  licenses: { list: vi.fn(), create: vi.fn() },
  scan: vi.fn(),
  fetchBlob: vi.fn(),
  saveBlob: vi.fn(),
}));
vi.mock('@/services/api/machines', () => ({ machinesApi: api.machines }));
vi.mock('@/services/api/machineModels', () => ({ machineModelsApi: api.models }));
vi.mock('@/services/api/machineDocuments', () => ({ machineDocumentsApi: api.docs }));
vi.mock('@/services/api/files', () => ({ filesApi: api.files }));
vi.mock('@/services/api/company', () => ({ branchesApi: api.branches }));
vi.mock('@/services/api/licenses', () => ({ licensesApi: api.licenses }));
vi.mock('@/services/api/fileDownload', () => ({ fetchFileBlob: api.fetchBlob }));
vi.mock('@/hooks/api/usePlannerApi', async (orig) => ({
  ...(await orig<typeof import('@/hooks/api/usePlannerApi')>()), waitForCleanFile: api.scan,
}));
vi.mock('@/services/collectionPdf', async (orig) => ({
  ...(await orig<typeof import('@/services/collectionPdf')>()), downloadBlob: api.saveBlob,
}));

import { useAuthStore, JA_ORG_ID, type AuthUser } from '@/store/authStore';
import { useSessionStore } from '@/services/api/session';
import type { LicenseDto } from '@/services/api/licenses';
import { ApiClientError } from '@/services/api/http';
import {
  branchDto, machineDocDto, machineDto, modelDto, page, renderScreen, setSessionReady, staleError, unavailableError,
} from '@/test-support/apiScreens';
import { FleetPage } from './FleetPage';

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    user: { orgId: JA_ORG_ID, name: 'Tester', email: 't@example.com', role: 'Managing Director', isOwner: true } as unknown as AuthUser,
    isAuthenticated: true,
  });
  setSessionReady();
  api.machines.list.mockResolvedValue(page([machineDto('1'), machineDto('2', { operationalStatus: 'Under Repair' })]));
  api.models.list.mockResolvedValue(page([modelDto('m-1', 'JLG', '660SJ')]));
  api.branches.list.mockResolvedValue(page([branchDto('b-1', 'Dubai HQ')]));
  api.docs.list.mockResolvedValue({ items: [machineDocDto('d1', '1')], documentTypes: ['Certificate'] });
  api.licenses.list.mockResolvedValue({ items: [], total: 0 });
  api.scan.mockResolvedValue(undefined);
  useSessionStore.setState((s) => ({ session: s.session && { ...s.session, permissions: ['machines.read', 'machines.write'] } }));
});
const license = (id: string, machineId: string, over: Partial<LicenseDto> = {}): LicenseDto => ({
  id, machineId, fleetNo: `F-${machineId}`, tpcId: `TPC-${id}`, expiresOn: '2027-06-30', fileId: `file-${id}`, fileName: `${id}.pdf`,
  active: true, createdAt: '2026-12-01T08:00:00.000Z', createdByName: 'GHI', updatedAt: '2026-12-01T08:00:00.000Z', rowVersion: 1, ...over,
});
const pdfFile = (name = 'tpc.pdf', type = 'application/pdf') => new File(['%PDF-1.4'], name, { type });
afterEach(cleanup);

async function fillRequired() {
  fireEvent.change(await screen.findByLabelText(/Fleet No/), { target: { value: 'J900' } });
  fireEvent.change(screen.getByLabelText(/Asset No/), { target: { value: 'A900' } });
  fireEvent.change(screen.getByLabelText(/Serial No/), { target: { value: 'SN900' } });
  await waitFor(() => expect(screen.getByRole('option', { name: /JLG 660SJ/ })).toBeTruthy());
  fireEvent.change(screen.getByLabelText(/^Model/), { target: { value: 'm-1' } });
  await waitFor(() => expect(screen.getByRole('option', { name: 'Dubai HQ' })).toBeTruthy());
  fireEvent.change(screen.getByLabelText(/^Branch/), { target: { value: 'b-1' } });
  fireEvent.change(screen.getByLabelText(/Current location/), { target: { value: 'Yard 3' } });
}

describe('Fleet screen (API)', () => {
  it('shows a loading state, then the machines read from the API with their model and branch', async () => {
    api.machines.list.mockReturnValue(new Promise(() => {}));
    const { container } = renderScreen(<FleetPage />);
    expect(container.querySelector('.animate-spin')).toBeTruthy();
    cleanup();

    api.machines.list.mockResolvedValue(page([machineDto('1'), machineDto('2', { operationalStatus: 'Under Repair' })]));
    renderScreen(<FleetPage />);
    expect(await screen.findByText('A-1')).toBeTruthy();
    expect(screen.getByText('A-2')).toBeTruthy();
    expect(screen.getAllByText('JLG 660SJ').length).toBeGreaterThan(0);
  });

  it('shows a TPC expiry column with the date from the fleet license, or a dash when there is none', async () => {
    api.machines.list.mockResolvedValue(page([machineDto('1', { tpcExpiresOn: '2027-06-30' }), machineDto('2', { tpcExpiresOn: null })]));
    renderScreen(<FleetPage />);
    expect(await screen.findByText('A-1')).toBeTruthy();
    expect(screen.getAllByRole('columnheader').map((c) => c.textContent?.trim())).toContain('TPC expiry');
    const row1 = screen.getByText('A-1').closest('tr') as HTMLElement;
    const row2 = screen.getByText('A-2').closest('tr') as HTMLElement;
    expect(row1.textContent).toMatch(/2027/);
    expect(row2.textContent).toContain('—');
  });
  it('shows the service-unavailable message naming /api/v1 and no machines on 503', async () => {
    api.machines.list.mockRejectedValue(unavailableError());
    renderScreen(<FleetPage />);
    const err = await screen.findByTestId('api-error');
    expect(err.textContent).toContain('/api/v1');
    expect(screen.queryByText('A-1')).toBeNull();
  });

  it('creates a machine with the chosen model and branch and an idempotency submission id', async () => {
    api.machines.create.mockResolvedValue(machineDto('9'));
    renderScreen(<FleetPage />);
    await screen.findByText('A-1');
    fireEvent.click(screen.getByRole('button', { name: /add machine/i }));
    await fillRequired();
    fireEvent.click(screen.getByRole('button', { name: 'Create Machine' }));

    await waitFor(() => expect(api.machines.create).toHaveBeenCalledTimes(1));
    const [body, submissionId] = api.machines.create.mock.calls[0];
    expect(body).toMatchObject({ fleetNo: 'J900', assetNo: 'A900', serialNo: 'SN900', modelId: 'm-1', branchId: 'b-1', currentLocation: 'Yard 3' });
    expect(typeof submissionId).toBe('string');
    await waitFor(() => expect(toasts.success).toHaveBeenCalledWith('Machine created'));
  });

  it('keeps the entered values and shows the message and correlation id when the API rejects the create', async () => {
    api.machines.create.mockRejectedValue(new ApiClientError({
      code: 'DUPLICATE', message: 'A machine with this asset, fleet or serial number already exists', status: 409, correlationId: 'corr-m',
      fieldErrors: { fleetNo: 'duplicate' },
    }));
    renderScreen(<FleetPage />);
    await screen.findByText('A-1');
    fireEvent.click(screen.getByRole('button', { name: /add machine/i }));
    await fillRequired();
    fireEvent.click(screen.getByRole('button', { name: 'Create Machine' }));

    const err = await screen.findByTestId('api-error');
    expect(err.textContent).toContain('already exists');
    expect(err.textContent).toContain('corr-m');
    expect((screen.getByLabelText(/Fleet No/) as HTMLInputElement).value).toBe('J900');
    expect((screen.getByLabelText(/Serial No/) as HTMLInputElement).value).toBe('SN900');
  });

  it('on 409 STALE_VERSION offers a reload that refreshes the row version and keeps the entries', async () => {
    api.machines.update.mockRejectedValueOnce(staleError());
    api.machines.get.mockResolvedValue(machineDto('1', { rowVersion: 8 }));
    renderScreen(<FleetPage />);
    fireEvent.click(await screen.findByText('A-1'));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const loc = await screen.findByLabelText(/Current location/);
    fireEvent.change(loc, { target: { value: 'Moved yard' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await screen.findByText(/changed by someone else/i);
    expect(api.machines.update.mock.calls[0].slice(0, 2)).toEqual(['1', 4]);
    fireEvent.click(screen.getByRole('button', { name: /reload latest/i }));
    await waitFor(() => expect(screen.queryByTestId('api-error')).toBeNull());
    expect((screen.getByLabelText(/Current location/) as HTMLInputElement).value).toBe('Moved yard');

    api.machines.update.mockResolvedValue(machineDto('1', { rowVersion: 9 }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(api.machines.update).toHaveBeenCalledTimes(2));
    expect(api.machines.update.mock.calls[1].slice(0, 2)).toEqual(['1', 8]);
  });

  it('lists the machine documents from the API in the machine panel', async () => {
    renderScreen(<FleetPage />);
    fireEvent.click(await screen.findByText('A-1'));
    expect(await screen.findByText('Doc d1')).toBeTruthy();
    expect(api.docs.list).toHaveBeenCalledWith('1', { active: true });
  });

  it('shows a TPC certificate column that downloads the fleet\'s latest certificate without opening the panel', async () => {
    api.licenses.list.mockResolvedValue({
      items: [
        license('old', '1', { tpcId: 'TPC-OLD', createdAt: '2026-01-01T08:00:00.000Z' }),
        license('new', '1', { tpcId: 'TPC-NEW', fileName: 'renewal.pdf' }),
      ],
      total: 2,
    });
    const blob = new Blob(['pdf']);
    api.fetchBlob.mockResolvedValue(blob);
    renderScreen(<FleetPage />);
    expect(await screen.findByText('A-1')).toBeTruthy();
    expect(screen.getAllByRole('columnheader').map((c) => c.textContent?.trim())).toContain('TPC certificate');
    const btn = await screen.findByRole('button', { name: 'Download TPC certificate TPC-NEW for F-1' });
    expect(screen.queryByRole('button', { name: /TPC-OLD/ })).toBeNull();
    const row2 = screen.getByText('A-2').closest('tr') as HTMLElement;
    expect(row2.querySelector('button[aria-label^="Download TPC"]')).toBeNull();
    fireEvent.click(btn);
    await waitFor(() => expect(api.saveBlob).toHaveBeenCalledWith(blob, 'renewal.pdf'));
    expect(api.fetchBlob).toHaveBeenCalledWith('file-new');
    expect(screen.queryByTestId('machine-tpc-certificates')).toBeNull(); // the row click did not open the panel
  });

  it('creates a machine with its TPC certificate: uploads, waits for the scan, then sends it with the machine', async () => {
    api.files.upload.mockResolvedValue({ id: 'file-77' });
    api.machines.create
      .mockRejectedValueOnce(new ApiClientError({ code: 'DUPLICATE', message: 'A machine with this asset, fleet or serial number already exists', status: 409, correlationId: 'c', fieldErrors: { fleetNo: 'duplicate' } }))
      .mockResolvedValue(machineDto('9', { tpcExpiresOn: '2027-08-31' }));
    renderScreen(<FleetPage />);
    await screen.findByText('A-1');
    fireEvent.click(screen.getByRole('button', { name: /add machine/i }));
    await fillRequired();
    fireEvent.change(screen.getByLabelText(/^TPC ID/), { target: { value: ' TPC-77 ' } });
    fireEvent.change(screen.getByLabelText(/^TPC expiry/), { target: { value: '2027-08-31' } });
    fireEvent.change(screen.getByLabelText(/^TPC supplier/), { target: { value: 'ABC Inspection' } });
    fireEvent.change(screen.getByLabelText(/Certificate file/), { target: { files: [pdfFile()] } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Machine' }));
    await screen.findByTestId('api-error');
    expect(api.files.upload).toHaveBeenCalledTimes(1);
    expect(api.scan).toHaveBeenCalledWith('file-77');
    const [body] = api.machines.create.mock.calls[0];
    expect(body).toMatchObject({ tpcExpiresOn: '2027-08-31', tpcSupplier: 'ABC Inspection', tpcCertificate: { tpcId: 'TPC-77', expiresOn: '2027-08-31', fileId: 'file-77' } });
    // Retry after fixing the fleet number: the scanned file is reused, not uploaded again.
    fireEvent.change(screen.getByLabelText(/Fleet No/), { target: { value: 'J901' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Machine' }));
    await waitFor(() => expect(api.machines.create).toHaveBeenCalledTimes(2));
    expect(api.files.upload).toHaveBeenCalledTimes(1);
    expect(api.machines.create.mock.calls[1][0].tpcCertificate.fileId).toBe('file-77');
    await waitFor(() => expect(toasts.success).toHaveBeenCalledWith('Machine created with TPC certificate TPC-77'));
  });

  it('asks for TPC ID, expiry and file together, and only accepts PDF, PNG or JPEG', async () => {
    renderScreen(<FleetPage />);
    await screen.findByText('A-1');
    fireEvent.click(screen.getByRole('button', { name: /add machine/i }));
    await fillRequired();
    fireEvent.change(screen.getByLabelText(/^TPC ID/), { target: { value: 'TPC-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Machine' }));
    expect((await screen.findByText(/To save the certificate, also enter/)).textContent).toContain('TPC expiry, Certificate file');
    fireEvent.change(screen.getByLabelText(/^TPC expiry/), { target: { value: '2027-01-31' } });
    fireEvent.change(screen.getByLabelText(/Certificate file/), { target: { files: [pdfFile('tpc.docx', 'application/msword')] } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Machine' }));
    expect(await screen.findByText('The certificate must be a PDF, PNG or JPEG.')).toBeTruthy();
    expect(api.files.upload).not.toHaveBeenCalled();
    expect(api.machines.create).not.toHaveBeenCalled();
  });

  it('creates a machine without a certificate as before (no upload, no tpcCertificate)', async () => {
    api.machines.create.mockResolvedValue(machineDto('9'));
    renderScreen(<FleetPage />);
    await screen.findByText('A-1');
    fireEvent.click(screen.getByRole('button', { name: /add machine/i }));
    await fillRequired();
    fireEvent.click(screen.getByRole('button', { name: 'Create Machine' }));
    await waitFor(() => expect(api.machines.create).toHaveBeenCalledTimes(1));
    expect(api.machines.create.mock.calls[0][0].tpcCertificate).toBeUndefined();
    expect(api.files.upload).not.toHaveBeenCalled();
  });

  it('lists every certificate of the fleet in the machine panel and adds a renewal', async () => {
    api.licenses.list.mockResolvedValue({ items: [license('a', '1', { tpcId: 'TPC-A', createdAt: '2026-01-01T00:00:00.000Z' }), license('b', '1', { tpcId: 'TPC-B' })], total: 2 });
    api.files.upload.mockResolvedValue({ id: 'file-r' });
    api.licenses.create.mockResolvedValue(license('r', '1', { tpcId: 'TPC-R' }));
    renderScreen(<FleetPage />);
    fireEvent.click(await screen.findByText('A-1'));
    const section = await screen.findByTestId('machine-tpc-certificates');
    await waitFor(() => expect(section.textContent).toContain('TPC-A'));
    expect(section.textContent).toMatch(/TPC-B\s*\(current\)/);
    fireEvent.click(screen.getByRole('button', { name: /Add certificate/ }));
    fireEvent.change(await screen.findByLabelText(/^TPC ID/), { target: { value: 'TPC-R' } });
    fireEvent.change(screen.getByLabelText(/^Expiry date/), { target: { value: '2028-01-31' } });
    fireEvent.change(screen.getByLabelText(/^Certificate file/), { target: { files: [pdfFile()] } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.licenses.create).toHaveBeenCalledTimes(1));
    expect(api.licenses.create.mock.calls[0][0]).toEqual({ machineId: '1', tpcId: 'TPC-R', expiresOn: '2028-01-31', fileId: 'file-r' });
  });

  it('hides Add certificate without machines.write', async () => {
    useSessionStore.setState((s) => ({ session: s.session && { ...s.session, permissions: ['machines.read'] } }));
    renderScreen(<FleetPage />);
    fireEvent.click(await screen.findByText('A-1'));
    await screen.findByTestId('machine-tpc-certificates');
    expect(screen.queryByRole('button', { name: /Add certificate/ })).toBeNull();
  });

  it('exports the listed machines to CSV with the TPC ID of the current certificate', async () => {
    api.licenses.list.mockResolvedValue({ items: [license('x', '1', { tpcId: 'TPC-X1' })], total: 1 });
    renderScreen(<FleetPage />);
    await screen.findByText('A-1');
    await screen.findByRole('button', { name: /TPC-X1/ });
    const trigger = screen.getByRole('button', { name: /Export/ });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' });
    fireEvent.click(await screen.findByRole('menuitem', { name: /CSV/ }));
    await waitFor(() => expect(api.saveBlob).toHaveBeenCalledTimes(1));
    const [blob, name] = api.saveBlob.mock.calls[0] as [Blob, string];
    expect(name).toMatch(/^fleet-\d{4}-\d{2}-\d{2}\.csv$/);
    const lines = (await blob.text()).replace(/^\uFEFF/, '').trimEnd().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('Fleet No,Asset No');
    expect(lines[1]).toContain('TPC-X1');
    expect(toasts.success).toHaveBeenCalledWith('Exported 2 machines to CSV');
  });

  it('creates a machine model through the models dialog', async () => {
    api.models.create.mockResolvedValue(modelDto('m-2', 'Genie', 'Z-45'));
    renderScreen(<FleetPage />);
    await screen.findByText('A-1');
    fireEvent.click(screen.getByRole('button', { name: 'Models' }));
    fireEvent.change(await screen.findByLabelText(/^Make/), { target: { value: 'Genie' } });
    fireEvent.change(screen.getByLabelText(/^Model/), { target: { value: 'Z-45' } });
    fireEvent.change(screen.getByLabelText(/^Category/), { target: { value: 'Articulating Boom' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create model' }));
    await waitFor(() => expect(api.models.create).toHaveBeenCalledTimes(1));
    expect(api.models.create.mock.calls[0][0]).toMatchObject({ make: 'Genie', model: 'Z-45', category: 'Articulating Boom' });
  });
});
