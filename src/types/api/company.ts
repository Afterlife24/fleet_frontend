// Company area contracts (Requirement 9): company profile, branches, roles, users, apps, custom fields.

export const GATING_RULE_KEYS = [
  'requireQuote',
  'requireHaSent',
  'requireHaReceived',
  'requireLpo',
  'blockCreditHold',
  'requireTpcValid',
  'warnOverdueInspection',
] as const;
export type GatingRuleKey = (typeof GATING_RULE_KEYS)[number];
export type GatingRules = Record<GatingRuleKey, boolean>;

export const CUSTOM_FIELD_TYPES = ['TEXT', 'NUMBER', 'CURRENCY', 'DATE', 'SELECT', 'BOOLEAN'] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

export const USER_STATUSES = ['ACTIVE', 'INACTIVE', 'SUSPENDED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/** `GET /api/v1/company`. Send `rowVersion` back as `If-Match` on `PATCH /api/v1/company`. */
export interface CompanyDto {
  id: string;
  code: string;
  name: string;
  tradeLicense: string | null;
  taxRegistrationNo: string | null;
  address: string;
  city: string | null;
  countryCode: string | null;
  phone: string | null;
  email: string | null;
  timezone: string;
  currencyCode: string;
  vatRate: number;
  status: string;
  gatingRules: GatingRules;
  /** True when every field printed on quotations / hire agreements as the lessor is filled in. */
  profileComplete: boolean;
  missingProfileFields: CompanyProfileField[];
  updatedAt: string;
  rowVersion: number;
}

export type CompanyProfileField =
  | 'name' | 'tradeLicense' | 'taxRegistrationNo' | 'address' | 'city' | 'countryCode' | 'phone' | 'email';

export type CompanyPatch = Partial<
  Pick<CompanyDto, 'name' | 'tradeLicense' | 'taxRegistrationNo' | 'address' | 'city' | 'countryCode' | 'phone' | 'email' | 'timezone' | 'currencyCode' | 'vatRate'>
> & { gatingRules?: GatingRules };

export interface BranchDto {
  id: string;
  code: string;
  name: string;
  countryCode: string;
  city: string;
  address: string;
  phone: string | null;
  managerUserId: string | null;
  timezone: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
}

export interface RoleDto {
  id: string;
  code: string;
  name: string;
  permissions: string[];
  appCodes: string[];
  active: boolean;
  rowVersion: number;
}

export interface UserDto {
  id: string;
  email: string;
  displayName: string;
  phone: string | null;
  /** Primary department (the first of departmentIds); for the owner, the hidden owner role. */
  roleId: string;
  roleCode: string;
  /** Departments the user belongs to, primary first (never the owner's hidden role). */
  departmentIds: string[];
  departments: { id: string; name: string }[];
  branchId: string | null;
  allBranches: boolean;
  isOwner: boolean;
  /** Company code, e.g. XYZ-0002. */
  orgCode: string;
  /** True while the user still has the temporary password of the invitation (not signed in yet). */
  mustChangePassword: boolean;
  status: UserStatus;
  avatarColor: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
}

/** Result of the invitation email (POST /users, POST /users/:id/resend-invite). emailSent is null on a replay. */
export interface InviteStatusDto {
  emailSent: boolean | null;
  message: string;
}

export type InvitedUserDto = UserDto & { invite: InviteStatusDto };

/** `GET /api/v1/departments`. appCodes are catalog app ids plus 'team' (may manage departments and members). */
export interface DepartmentDto {
  id: string;
  name: string;
  appCodes: string[];
  permissions: string[];
  memberCount: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
}

export interface OrgAppDto {
  appCode: string;
  name: string;
  category: string;
  depends: string[];
  active: boolean;
  onboarded: boolean;
  rowVersion: number | null;
}

export interface CustomFieldDto {
  id: string;
  appCode: string;
  entityType: string;
  fieldKey: string;
  label: string;
  fieldType: CustomFieldType;
  required: boolean;
  options: string[];
  displayOrder: number;
  systemField: boolean;
  inTable: boolean;
  filterable: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
}

export interface PageDto<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}
