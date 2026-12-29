// Departments (users.manage): a department is a group of members with the plugins (apps) they may use.
// The 'team' app code lets its members manage departments and members.
import type { DepartmentDto } from '@/types/api';
import { apiRequest, type ApiRequestOptions } from './http';

type Opts = Pick<ApiRequestOptions, 'signal'>;

/** Not a catalog app: members of a department with it may create departments and add members (users.manage). */
export const TEAM_APP_CODE = 'team';

export interface DepartmentsResponse {
  items: DepartmentDto[];
  /** Every app code a department may hold: catalog app ids plus 'team'. */
  appCodes: string[];
}

export interface DepartmentInput { name: string; appCodes: string[] }

/** `/api/v1/departments`. Create answers 409 fieldErrors.name='duplicate'; archive 422 fieldErrors.members='in_use'. */
export const departmentsApi = {
  list: (query: { includeArchived?: boolean } = {}, opts: Opts = {}) =>
    apiRequest<DepartmentsResponse>('/departments', { query: query.includeArchived ? { includeArchived: 'true' } : {}, ...opts }),
  get: (id: string, opts: Opts = {}) => apiRequest<DepartmentDto>(`/departments/${encodeURIComponent(id)}`, opts),
  create: (body: DepartmentInput, submissionId: string, opts: Opts = {}) =>
    apiRequest<DepartmentDto>('/departments', { method: 'POST', body, submissionId, ...opts }),
  update: (id: string, rowVersion: number, patch: Partial<DepartmentInput>, opts: Opts = {}) =>
    apiRequest<DepartmentDto>(`/departments/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch, rowVersion, ...opts }),
  archive: (id: string, rowVersion: number, opts: Opts = {}) =>
    apiRequest<DepartmentDto>(`/departments/${encodeURIComponent(id)}`, { method: 'DELETE', rowVersion, ...opts }),
};
