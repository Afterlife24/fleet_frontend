// Third Party Licenses: list, create (upload the file, wait for the scan, then save) and download.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { FileMimeType } from '@/types/api';
import { useApiReady } from '@/hooks/useApiResources';
import { waitForCleanFile } from '@/hooks/api/usePlannerApi';
import { fetchFileBlob } from '@/services/api/fileDownload';
import { filesApi } from '@/services/api/files';
import { licensesApi, type LicenseDto } from '@/services/api/licenses';
import { queryKeys as apiKeys, useQueryScope } from '@/services/api/queryKeys';

const licenseKeys = {
  all: (scope: ReturnType<typeof useQueryScope>) => ['licenses', scope.orgId, scope.branch] as const,
  list: (scope: ReturnType<typeof useQueryScope>) => ['licenses', scope.orgId, scope.branch, 'list'] as const,
};

export function useLicenses() {
  const scope = useQueryScope();
  const ready = useApiReady();
  return useQuery<LicenseDto[]>({
    queryKey: licenseKeys.list(scope),
    queryFn: async () => (await licensesApi.list()).items,
    enabled: ready,
  });
}

export function useCreateLicense() {
  const qc = useQueryClient();
  const scope = useQueryScope();
  return useMutation({
    mutationFn: async ({ machineId, tpcId, expiresOn, file, submissionId }: {
      machineId: string; tpcId: string; expiresOn: string; file: File; submissionId: string;
    }): Promise<LicenseDto> => {
      // A file the user chose always goes through the malware scan.
      const uploaded = await filesApi.upload(file, file.name, file.type as FileMimeType);
      await waitForCleanFile(uploaded.id);
      return licensesApi.create({ machineId, tpcId, expiresOn, fileId: uploaded.id }, submissionId);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: licenseKeys.all(scope) });
      void qc.invalidateQueries({ queryKey: apiKeys.machines.all(scope) });
    },
  });
}

/** The stored license file. */
export function downloadLicenseFile(license: Pick<LicenseDto, 'fileId'>): Promise<Blob> {
  return fetchFileBlob(license.fileId);
}
