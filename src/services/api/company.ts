import type {
  BranchDto, CompanyDto, CompanyPatch, CustomFieldDto, CustomFieldType, InvitedUserDto, OrgAppDto, RoleDto, UserDto, UserStatus,
} from '@/types/api';
import { apiRequest, type ApiRequestOptions } from './http';
import { archiveCall, collectionApi } from './resource';

type Opts = Pick<ApiRequestOptions, 'signal'>;

/** `GET/PATCH /api/v1/company`. */
export const companyApi = {
  get: (opts: Opts = {}) => apiRequest<CompanyDto>('/company', opts),
  update: (rowVersion: number, patch: CompanyPatch, opts: Opts = {}) =>
    apiRequest<CompanyDto>('/company', { method: 'PATCH', body: patch, rowVersion, ...opts }),
};

export interface BranchCreate {
  code: string; name: string; countryCode: string; city: string; address: string;
  phone?: string | null; managerUserId?: string | null; timezone: string;
}
export type BranchUpdate = Partial<BranchCreate> & { active?: boolean };
/** `/api/v1/branches`. `archive` deactivates the branch. */
export const branchesApi = {
  ...collectionApi<BranchDto, BranchCreate, BranchUpdate, { active?: boolean; q?: string }>('/branches'),
  archive: archiveCall<BranchDto>('/branches'),
};

export interface RolesResponse { items: RoleDto[]; permissionCodes: string[]; appCodes: string[] }
/** `GET /api/v1/roles` (read only). */
export const rolesApi = {
  list: (opts: Opts = {}) => apiRequest<RolesResponse>('/roles', opts),
};

/** `POST /users`: one to twenty departments (the first is the primary one). The server emails a temporary password. */
export interface UserCreate {
  email: string; displayName: string; phone?: string | null; departmentIds: string[];
  branchId?: string | null; allBranches?: boolean;
}
/** `PATCH /users/:id`. The email cannot change. */
export type UserUpdate = Partial<Pick<UserCreate, 'displayName' | 'phone' | 'departmentIds' | 'allBranches'>> & { branchId?: string | null };
export interface UserFilters { status?: UserStatus; branchId?: string; departmentId?: string; q?: string }
const usersBase = collectionApi<UserDto, UserCreate, UserUpdate, UserFilters>('/users');
/** `/api/v1/users` (users.manage). create and resendInvite return the user with the invitation result. */
export const usersApi = {
  ...usersBase,
  create: (body: UserCreate, submissionId: string, opts: Opts = {}) =>
    apiRequest<InvitedUserDto>('/users', { method: 'POST', body, submissionId, ...opts }),
  /** New temporary password, emailed again; the user must set their own at the next sign-in. */
  resendInvite: (id: string, opts: Opts = {}) =>
    apiRequest<InvitedUserDto>(`/users/${encodeURIComponent(id)}/resend-invite`, { method: 'POST', ...opts }),
  setStatus: (id: string, rowVersion: number, status: UserStatus, reason?: string, opts: Opts = {}) =>
    apiRequest<UserDto>(`/users/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status, reason }, rowVersion, ...opts }),
  /**
   * Deletes a member (204): removed from the company and their login, email freed for a new invite. Records they
   * created keep their name. 422 for the owner or yourself, 409 when `rowVersion` is stale.
   */
  remove: (id: string, rowVersion: number, opts: Opts = {}) =>
    apiRequest<void>(`/users/${encodeURIComponent(id)}`, { method: 'DELETE', rowVersion, ...opts }),
};

export type OrgAppPatch = { active?: boolean; onboarded?: boolean };
/** `/api/v1/apps`. `rowVersion` is null until the app is first changed; the first PATCH then sends no `If-Match`. */
export const appsApi = {
  list: (opts: Opts = {}) => apiRequest<{ items: OrgAppDto[] }>('/apps', opts),
  update: (appCode: string, rowVersion: number | null, patch: OrgAppPatch, opts: Opts = {}) =>
    apiRequest<OrgAppDto & { alsoActivated: string[] }>(`/apps/${encodeURIComponent(appCode)}`, {
      method: 'PATCH', body: patch, ...(rowVersion === null ? {} : { rowVersion }), ...opts,
    }),
};

export interface CustomFieldCreate {
  appCode: string; entityType: string; fieldKey: string; label: string; fieldType: CustomFieldType;
  required?: boolean; options?: string[]; displayOrder?: number; inTable?: boolean; filterable?: boolean;
}
export type CustomFieldUpdate = Partial<Omit<CustomFieldCreate, 'appCode' | 'entityType' | 'fieldKey'>> & { active?: boolean };
export interface CustomFieldFilters { appCode?: string; entityType?: string; active?: boolean }
const customFieldsBase = collectionApi<CustomFieldDto, CustomFieldCreate, CustomFieldUpdate>('/custom-fields');
/** `/api/v1/custom-fields`. The list is not paged: it returns `{ items, fieldTypes }`. */
export const customFieldsApi = {
  list: (filters: CustomFieldFilters = {}, opts: Opts = {}) =>
    apiRequest<{ items: CustomFieldDto[]; fieldTypes: CustomFieldType[] }>('/custom-fields', { query: filters, ...opts }),
  get: customFieldsBase.get,
  create: customFieldsBase.create,
  update: customFieldsBase.update,
  archive: archiveCall<CustomFieldDto>('/custom-fields'),
};
