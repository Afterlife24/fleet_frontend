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
