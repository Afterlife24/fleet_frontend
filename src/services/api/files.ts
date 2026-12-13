import type { FileDto, FileMimeType } from '@/types/api';
import { API_BASE, apiRequest, type ApiRequestOptions } from './http';

type Opts = Pick<ApiRequestOptions, 'signal'>;

/** `/api/v1/files`. Upload sends the raw bytes with the declared type and `?filename=`. */
export const filesApi = {
  /**
   * `source: 'app-generated'` is only for a PDF this app builds itself (the Delivery Note PDF). The server stores it without
   * a malware scan and accepts it only as the generated PDF of a document. Never use it for a file the user chose.
   */
  upload: (file: Blob, filename: string, mime: FileMimeType, opts: Opts & { source?: 'app-generated' } = {}) => {
    const { source, ...rest } = opts;
    return apiRequest<FileDto>('/files', {
      method: 'POST', query: { filename, ...(source ? { source } : {}) }, rawBody: file, headers: { 'Content-Type': mime }, ...rest,
    });
  },
  get: (id: string, opts: Opts = {}) => apiRequest<FileDto>(`/files/${encodeURIComponent(id)}`, opts),
  /** Relative URL of the content endpoint. It needs the bearer credential, so fetch it through `apiRequest`, not an `<a href>`. */
  contentPath: (id: string) => `${API_BASE}/files/${encodeURIComponent(id)}/content`,
};

/** Why waiting for a file's virus check ended without a Clean file. */
export type FileScanFailure = 'rejected' | 'failed' | 'timeout';

export class FileScanError extends Error {
  readonly reason: FileScanFailure;
  constructor(reason: FileScanFailure, message: string) {
    super(message);
    this.name = 'FileScanError';
    this.reason = reason;
  }
}

/** The scanner answers a short time after the upload. Check often at first, then every few seconds. */
const SCAN_POLL_DELAYS_MS = [1000, 1000, 2000, 2000, 3000, 3000];
const SCAN_POLL_MAX_DELAY_MS = 5000;
/** Longest wait for one file before the user is asked to try again (the uploaded file is kept). */
export const SCAN_WAIT_TIMEOUT_MS = 180_000;

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface WaitForScanOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Test hook. */
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Waits until an uploaded file has passed the virus check. Resolves with the file when it is Clean. Throws a
 * FileScanError when the file is rejected (malware found), could not be checked, or the check takes longer than the timeout.
 */
export async function waitUntilScanned(fileId: string, options: WaitForScanOptions = {}): Promise<FileDto> {
  const timeoutMs = options.timeoutMs ?? SCAN_WAIT_TIMEOUT_MS;
  const sleep = options.sleep ?? defaultSleep;
  const started = Date.now();
  for (let attempt = 0; ; attempt++) {
    const file = await filesApi.get(fileId, { signal: options.signal });
    if (file.storageState === 'Failed') {
      throw new FileScanError('failed', 'The file could not be stored. Please upload it again.');
    }
    if (file.scanStatus === 'Clean' && file.storageState === 'Verified') return file;
    if (file.scanStatus === 'Rejected') {
      throw new FileScanError('rejected', 'The file was rejected because the virus check found a threat. Choose a different file.');
    }
    if (file.scanStatus === 'Failed') {
      throw new FileScanError('failed', 'The file could not be virus-checked and was refused. Please upload it again.');
    }
    const delay = SCAN_POLL_DELAYS_MS[attempt] ?? SCAN_POLL_MAX_DELAY_MS;
    if (Date.now() - started + delay > timeoutMs) {
      throw new FileScanError('timeout', 'The virus check is taking longer than usual. Wait a minute and try again; your file is kept.');
    }
    await sleep(delay);
  }
}
