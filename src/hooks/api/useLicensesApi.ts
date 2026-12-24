// Third Party Licenses (TPC certificates of the fleet): list, create (upload the file, wait for the scan, then save)
// and download. Shown on the Fleet screen: a download column, the machine panel, and the Add Machine form.
import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { FileMimeType } from '@/types/api';
import { useApiReady } from '@/hooks/useApiResources';
import { waitForCleanFile } from '@/hooks/api/usePlannerApi';
import { fetchFileBlob } from '@/services/api/fileDownload';
import { filesApi } from '@/services/api/files';
import { licensesApi, type LicenseDto } from '@/services/api/licenses';
import { useSessionStore } from '@/services/api/session';
import { downloadBlob } from '@/services/collectionPdf';
import { errorText } from '@/components/common/ApiStatus';
import { toastError } from '@/lib/toast-helper';
import { queryKeys as apiKeys, useQueryScope } from '@/services/api/queryKeys';

export const LICENSE_MIME = ['application/pdf', 'image/png', 'image/jpeg'] as const;
export const isLicenseMime = (type: string): boolean => (LICENSE_MIME as readonly string[]).includes(type);
export const licenseKeys = {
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

/**
 * The certificate each fleet shows: its most recently uploaded active license. This is the license whose expiry the
 * server copied to the fleet's TPC expiry.
 */
export function useLatestLicenseByMachine(): { byMachine: Map<string, LicenseDto>; all: LicenseDto[]; isLoading: boolean } {
  const licenses = useLicenses();
  const byMachine = useMemo(() => {
    const out = new Map<string, LicenseDto>();
    for (const l of licenses.data ?? []) {
      const cur = out.get(l.machineId);
      if (!cur || l.createdAt > cur.createdAt || (l.createdAt === cur.createdAt && l.id > cur.id)) out.set(l.machineId, l);
    }
    return out;
  }, [licenses.data]);
  return { byMachine, all: licenses.data ?? [], isLoading: licenses.isLoading };
}

/** Uploads a chosen file and waits until the malware scan marks it Clean. Returns the file id. */
export async function uploadCleanFile(file: File): Promise<string> {
  const uploaded = await filesApi.upload(file, file.name, file.type as FileMimeType);
  await waitForCleanFile(uploaded.id);
  return uploaded.id;
}

export function useCreateLicense() {
  const qc = useQueryClient();
  const scope = useQueryScope();
  return useMutation({
    mutationFn: async ({ machineId, tpcId, expiresOn, file, submissionId }: {
      machineId: string; tpcId: string; expiresOn: string; file: File; submissionId: string;
    }): Promise<LicenseDto> => {
      // A file the user chose always goes through the malware scan.
      const fileId = await uploadCleanFile(file);
      return licensesApi.create({ machineId, tpcId, expiresOn, fileId }, submissionId);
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

/** Only fleet managers (machines.write) add certificates; the server enforces the same rule. */
export function useCanManageFleet(): boolean {
  return useSessionStore((s) => s.session?.permissions.includes('machines.write') ?? false);
}

/** Downloads a stored certificate file under its original name; a failure is shown as a toast. */
export async function downloadCertificate(l: Pick<LicenseDto, 'fileId' | 'fileName'>): Promise<void> {
  try {
    downloadBlob(await downloadLicenseFile(l), l.fileName);
  } catch (err) {
    toastError(errorText(err));
  }
}
