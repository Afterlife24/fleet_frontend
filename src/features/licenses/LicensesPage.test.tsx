// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const h = vi.hoisted(() => ({ create: vi.fn(), download: vi.fn(), saveBlob: vi.fn() }));
vi.mock('@/components/common/ApiStatus', () => ({
  ApiSessionGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  ApiErrorNotice: () => null,
  errorText: (e: unknown) => String(e),
}));
vi.mock('@/lib/toast-helper', () => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
vi.mock('@/services/collectionPdf', () => ({ downloadBlob: h.saveBlob }));
vi.mock('@/hooks/useApiResources', () => ({
  useSubmission: () => ({ id: () => 'sub-1', renew: () => undefined }),
  useFleetMachines: () => ({
    isLoading: false,
    data: [{ id: 'm-7', assetNumber: 'AST-007', fleetNo: 'XYZ-007', make: 'JLG', model: '600S' }],
  }),
}));
vi.mock('@/hooks/api/useLicensesApi', () => ({
  useLicenses: () => ({
    isLoading: false, isError: false,
    data: [{
      id: 'l-1', machineId: 'm-7', fleetNo: 'XYZ-007', tpcId: 'TPC-0042', expiresOn: '2027-06-30', fileId: 'f-1',
      fileName: 'TPC certificate.pdf', active: true, createdAt: '2026-12-01T08:00:00Z', createdByName: 'Admin', updatedAt: '', rowVersion: 1,
    }],
  }),
  useCreateLicense: () => ({ mutateAsync: h.create, isPending: false }),
  downloadLicenseFile: h.download,
}));

import { LicensesPage } from './LicensesPage';

describe('Third Party Licenses page', () => {
  beforeEach(() => { h.create.mockReset(); h.download.mockReset(); h.saveBlob.mockReset(); });
  afterEach(cleanup);

  it('lists licenses with fleet, TPC ID, expiry and file, and downloads the file', async () => {
    const blob = new Blob(['pdf']);
    h.download.mockResolvedValue(blob);
    render(<LicensesPage />);
    expect(screen.getByRole('heading', { name: 'Third Party Licenses' })).toBeTruthy();
    expect(screen.getByText('XYZ-007')).toBeTruthy();
    expect(screen.getByText('TPC-0042')).toBeTruthy();
    expect(screen.getByText('2027-06-30')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Download/ }));
    await waitFor(() => expect(h.saveBlob).toHaveBeenCalledWith(blob, 'TPC certificate.pdf'));
  });

  it('New License needs fleet, TPC ID, expiry and a PDF/PNG/JPEG file, then saves them', async () => {
    h.create.mockResolvedValue({ tpcId: 'TPC-7', fleetNo: 'XYZ-007' });
    render(<LicensesPage />);
    fireEvent.click(screen.getByRole('button', { name: /New License/ }));
    const dialog = await screen.findByRole('dialog');
    const save = within(dialog).getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    const fleetBox = within(dialog).getByLabelText(/Fleet number/);
    fireEvent.focus(fleetBox);
    fireEvent.change(fleetBox, { target: { value: 'xyz' } });
    fireEvent.mouseDown(within(dialog).getByRole('option', { name: /XYZ-007/ }));
    fireEvent.change(within(dialog).getByLabelText(/TPC ID/), { target: { value: ' TPC-7 ' } });
    fireEvent.change(within(dialog).getByLabelText(/Expiry date/), { target: { value: '2027-06-30' } });
    const input = within(dialog).getByLabelText(/License file/) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] } });
    expect(within(dialog).getByRole('alert').textContent).toMatch(/PDF, PNG or JPEG/);
    expect(save.disabled).toBe(true);
    const pdf = new File(['%PDF'], 'tpc.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [pdf] } });
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    await waitFor(() => expect(h.create).toHaveBeenCalledTimes(1));
    expect(h.create.mock.calls[0][0]).toMatchObject({ machineId: 'm-7', tpcId: 'TPC-7', expiresOn: '2027-06-30', file: pdf });
  });
});
