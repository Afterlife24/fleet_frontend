// React Query hooks for Departments and Members (users.manage) on `/api/v1/departments` and `/api/v1/users`.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DepartmentDto, UserDto, UserStatus } from '@/types/api';
import { usersApi, type UserCreate, type UserUpdate } from '@/services/api/company';
import { departmentsApi, type DepartmentInput, type DepartmentsResponse } from '@/services/api/departments';
import { queryKeys, useQueryScope } from '@/services/api/queryKeys';
import { listAll } from '@/services/api/readAdapters';
import { useApiReady } from '@/hooks/useApiResources';

const DEPARTMENTS = 'departments';

function useInvalidateTeam() {
  const qc = useQueryClient();
  const scope = useQueryScope();
  return () => {
    void qc.invalidateQueries({ queryKey: [DEPARTMENTS, scope.orgId] });
    void qc.invalidateQueries({ queryKey: queryKeys.users.all(scope) });
  };
}

/** Active departments and the app codes a department may hold. */
export function useDepartments() {
  const scope = useQueryScope();
  const ready = useApiReady();
  return useQuery<DepartmentsResponse>({
    queryKey: [DEPARTMENTS, scope.orgId, 'list'],
    queryFn: ({ signal }) => departmentsApi.list({}, { signal }),
    enabled: ready,
  });
}

export function useCreateDepartment() {
  const invalidate = useInvalidateTeam();
  return useMutation({
    mutationFn: ({ body, submissionId }: { body: DepartmentInput; submissionId: string }) => departmentsApi.create(body, submissionId),
    onSuccess: invalidate,
  });
}

export function useUpdateDepartment() {
  const invalidate = useInvalidateTeam();
  return useMutation({
    mutationFn: ({ id, rowVersion, patch }: { id: string; rowVersion: number; patch: Partial<DepartmentInput> }) =>
      departmentsApi.update(id, rowVersion, patch),
    onSuccess: invalidate,
  });
}

export function useArchiveDepartment() {
  const invalidate = useInvalidateTeam();
  return useMutation({
    mutationFn: (d: Pick<DepartmentDto, 'id' | 'rowVersion'>) => departmentsApi.archive(d.id, d.rowVersion),
    onSuccess: invalidate,
  });
}

/** Every user of the company (the owner included). */
export function useMembers() {
  const scope = useQueryScope();
  const ready = useApiReady();
  return useQuery<UserDto[]>({
    queryKey: queryKeys.users.list(scope, { all: true }),
    queryFn: () => listAll((page, pageSize) => usersApi.list({ page, pageSize, sort: 'name' })),
    enabled: ready,
  });
}

export function useCreateMember() {
  const invalidate = useInvalidateTeam();
  return useMutation({
    mutationFn: ({ body, submissionId }: { body: UserCreate; submissionId: string }) => usersApi.create(body, submissionId),
    onSuccess: invalidate,
  });
}

export function useUpdateMember() {
  const invalidate = useInvalidateTeam();
  return useMutation({
    mutationFn: ({ id, rowVersion, patch }: { id: string; rowVersion: number; patch: UserUpdate }) => usersApi.update(id, rowVersion, patch),
    onSuccess: invalidate,
  });
}

export function useResendInvite() {
  const invalidate = useInvalidateTeam();
  return useMutation({
    mutationFn: (id: string) => usersApi.resendInvite(id),
    onSuccess: invalidate,
  });
}

export function useDeleteMember() {
  const invalidate = useInvalidateTeam();
  return useMutation({
    mutationFn: ({ id, rowVersion }: Pick<UserDto, 'id' | 'rowVersion'>) => usersApi.remove(id, rowVersion),
    onSuccess: invalidate,
  });
}
export function useSetMemberStatus() {
  const invalidate = useInvalidateTeam();
  return useMutation({
    mutationFn: ({ id, rowVersion, status }: { id: string; rowVersion: number; status: UserStatus }) => usersApi.setStatus(id, rowVersion, status),
    onSuccess: invalidate,
  });
}
