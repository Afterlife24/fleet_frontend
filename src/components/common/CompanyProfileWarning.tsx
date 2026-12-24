import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { useCompanyProfile } from '@/hooks/useApiResources';
import { COMPANY_PROFILE_FIELD_LABELS } from '@/constants/companyProfile';

/**
 * Warns that the company profile (the lessor details printed on quotations and hire agreements) is incomplete,
 * with a link to Settings. Renders nothing while loading, on a read error, or when the profile is complete.
 */
export function CompanyProfileWarning({ className }: { className?: string }) {
  const company = useCompanyProfile();
  if (!company.data || company.data.profileComplete) return null;
  const missing = company.data.missingProfileFields.map((f) => COMPANY_PROFILE_FIELD_LABELS[f]).join(', ');
  return (
    <div
      role="alert"
      data-testid="company-profile-warning"
      className={`flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300 ${className ?? ''}`}
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-medium">Set up your company profile first</p>
        <p className="mt-0.5 text-xs">
          Your company details are printed on every quotation and hire agreement. Missing: {missing}.{' '}
          <Link to="/settings" className="font-semibold underline">Open Settings</Link>
        </p>
      </div>
    </div>
  );
}
