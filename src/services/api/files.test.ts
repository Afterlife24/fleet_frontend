import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('./http', () => ({ API_BASE: '/api/v1', apiRequest: h.request }));

import { FileScanError, SCAN_WAIT_TIMEOUT_MS, filesApi, waitUntilScanned } from './files';

describe('filesApi.upload', () => {
  beforeEach(() => h.request.mockReset().mockResolvedValue({ id: 'f-1' }));

  it('sends only the filename for a file the user chose, so it goes through the scanner', async () => {
    await filesApi.upload(new Blob(['x']), 'signed.pdf', 'application/pdf');
    expect(h.request.mock.calls[0][1].query).toEqual({ filename: 'signed.pdf' });
  });

  it('marks a PDF built by the app with source=app-generated', async () => {
    await filesApi.upload(new Blob(['x']), 'DN-1.pdf', 'application/pdf', { source: 'app-generated' });
    expect(h.request.mock.calls[0][1].query).toEqual({ filename: 'DN-1.pdf', source: 'app-generated' });
    expect(h.request.mock.calls[0][1]).not.toHaveProperty('source');
  });
});

describe('waitUntilScanned', () => {
  const file = (over: Record<string, unknown>) => ({ id: 'f-1', storageState: 'Verified', scanStatus: 'Pending', ...over });
  /** Runs without real waiting and records the waits it was asked for. */
  const fastClock = () => {
    const waits: number[] = [];
    let now = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    return { waits, sleep: async (ms: number) => { waits.push(ms); now += ms; } };
  };

  beforeEach(() => { vi.restoreAllMocks(); h.request.mockReset(); });

  it('returns at once when the file is already Clean', async () => {
    h.request.mockResolvedValue(file({ scanStatus: 'Clean' }));
    const { sleep, waits } = fastClock();
    await expect(waitUntilScanned('f-1', { sleep })).resolves.toMatchObject({ scanStatus: 'Clean' });
    expect(waits).toEqual([]);
  });

  it('keeps checking while the scan is pending, then returns when Clean (backing off up to 5 s)', async () => {
    const pending = file({});
    h.request.mockResolvedValueOnce(pending).mockResolvedValueOnce(pending).mockResolvedValueOnce(pending)
      .mockResolvedValueOnce(pending).mockResolvedValueOnce(pending).mockResolvedValueOnce(pending)
      .mockResolvedValueOnce(pending).mockResolvedValueOnce(file({ scanStatus: 'Clean' }));
    const { sleep, waits } = fastClock();
    await waitUntilScanned('f-1', { sleep });
    expect(waits).toEqual([1000, 1000, 2000, 2000, 3000, 3000, 5000]);
  });

  it('waits longer than the old 8 seconds before giving up, and stops at the timeout', async () => {
    h.request.mockResolvedValue(file({}));
    const { sleep, waits } = fastClock();
    const err = await waitUntilScanned('f-1', { sleep }).catch((e) => e);
    expect(err).toBeInstanceOf(FileScanError);
    expect(err.reason).toBe('timeout');
    expect(err.message).toMatch(/your file is kept/);
    const waited = waits.reduce((a, b) => a + b, 0);
    expect(waited).toBeGreaterThan(120_000);
    expect(waited).toBeLessThanOrEqual(SCAN_WAIT_TIMEOUT_MS);
  });

  it('stops at once when malware was found', async () => {
    h.request.mockResolvedValue(file({ scanStatus: 'Rejected' }));
    const { sleep, waits } = fastClock();
    const err = await waitUntilScanned('f-1', { sleep }).catch((e) => e);
    expect(err).toMatchObject({ name: 'FileScanError', reason: 'rejected' });
    expect(err.message).toMatch(/threat/);
    expect(waits).toEqual([]);
  });

  it('stops at once when the file could not be checked', async () => {
    h.request.mockResolvedValue(file({ scanStatus: 'Failed' }));
    const { sleep } = fastClock();
    await expect(waitUntilScanned('f-1', { sleep })).rejects.toMatchObject({ reason: 'failed' });
  });

  it('stops at once when the file could not be stored', async () => {
    h.request.mockResolvedValue(file({ storageState: 'Failed' }));
    const { sleep } = fastClock();
    await expect(waitUntilScanned('f-1', { sleep })).rejects.toMatchObject({ reason: 'failed' });
  });
});
