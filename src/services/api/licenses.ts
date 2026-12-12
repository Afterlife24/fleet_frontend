import { apiRequest, type ApiRequestOptions } from './http';

type Opts = Pick<ApiRequestOptions, 'signal'>;

/** A third-party license (TPC certificate) of one fleet. */
export interface LicenseDto {
  id: string;
  machineId: string;
  fleetNo: string;
  tpcId: string;
  expiresOn: string;
  fileId: string;
  fileName: string;
  active: boolean;
  createdAt: string;
  createdByName: string | null;
  updatedAt: string;
  rowVersion: number;
}

/** `POST /licenses`: the file is uploaded first (`POST /files`) and must be scanned Clean. */
export interface LicenseCreateDto {
  machineId: string;
  tpcId: string;
  expiresOn: string;
  fileId: string;
}

/** `/api/v1/licenses`: list (fleet viewers) and create (fleet managers). The file downloads through `/files/:id/content`. */
export const licensesApi = {
  list: (params: { machineId?: string } = {}, opts: Opts = {}) =>
    apiRequest<{ items: LicenseDto[]; total: number }>('/licenses', { query: params, ...opts }),
  create: (body: LicenseCreateDto, submissionId: string, opts: Opts = {}) =>
    apiRequest<LicenseDto>('/licenses', { method: 'POST', body, submissionId, ...opts }),
};
