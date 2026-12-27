import { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/store/authStore';
import { ApiErrorNotice } from '@/components/common/ApiStatus';
import { CompanyProfileWarning } from '@/components/common/CompanyProfileWarning';
import { LoadingState } from '@/components/common/EmptyState';
import { FormField, FormSection } from '@/components/common/FormLayout';
import { SELECT_CLASS } from '@/components/common/formClasses';
import { COUNTRIES, timeZoneOptions } from '@/constants/companyProfile';
import { useCompanyProfile, useUpdateCompanyProfile } from '@/hooks/useApiResources';
import type { CompanyDto } from '@/types/api';
import { toastSuccess } from '@/lib/toast-helper';
import { cn } from '@/lib/utils';
import { Building2, Bell, Copy } from 'lucide-react';

const NOTIF_SETTINGS = [
  { label: 'Breakdown alerts', desc: 'Get notified when a machine breaks down', defaultEnabled: true, category: 'Breakdown' },
  { label: 'Inspection reminders', desc: 'Reminders for upcoming and overdue inspections', defaultEnabled: true, category: 'Inspection' },
  { label: 'Booking confirmations', desc: 'Notifications for new and approved bookings', defaultEnabled: true, category: 'Booking' },
  { label: 'Workshop updates', desc: 'Job status changes and parts delays', defaultEnabled: false, category: 'Workshop' },
  { label: 'Transport dispatch', desc: 'Driver assignments and delivery updates', defaultEnabled: true, category: 'Transport' },
  { label: 'Daily digest email', desc: 'Summary of fleet status every morning', defaultEnabled: false, category: 'System' },
  { label: 'Weekly report email', desc: 'Performance report delivered every Monday', defaultEnabled: true, category: 'System' },
];

export function SettingsPage() {
  const user = useAuthStore((s) => s.user);
  const [notifStates, setNotifStates] = useState<Record<string, boolean>>(
    Object.fromEntries(NOTIF_SETTINGS.map((s) => [s.label, s.defaultEnabled]))
  );
  return (
    <div className="space-y-5">
      <PageHeader title="Settings" description="Company profile and notification preferences" />
      <CompanyProfileCard canEdit={!!user && (user.isOwner || user.role === 'Managing Director' || user.role === 'Executive Manager')} />
      <Card className="p-0">
        <CardHeader className="pb-0 pt-5 px-5">
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="h-4 w-4 text-primary" /> Notification Preferences
          </CardTitle>
        </CardHeader>
        <div className="mt-2 divide-y divide-border">
          {NOTIF_SETTINGS.map((setting) => {
            const enabled = notifStates[setting.label] ?? setting.defaultEnabled;
            return (
              <div key={setting.label} className="flex items-center justify-between px-5 py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-foreground">{setting.label}</p>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{setting.category}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{setting.desc}</p>
                </div>
                <button
                  onClick={() => setNotifStates((prev) => ({ ...prev, [setting.label]: !enabled }))}
                  className={cn(
                    'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
                    enabled ? 'bg-primary' : 'bg-muted-foreground/30'
                  )}
                >
                  <span
                    className={cn(
                      'pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-pop ring-0 transition-transform',
                      enabled ? 'translate-x-4' : 'translate-x-0'
                    )}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

type ProfileForm = Record<'name' | 'tradeLicense' | 'taxRegistrationNo' | 'address' | 'city' | 'countryCode' | 'phone' | 'email' | 'timezone', string>;

const formOf = (c: CompanyDto): ProfileForm => ({
  name: c.name, tradeLicense: c.tradeLicense ?? '', taxRegistrationNo: c.taxRegistrationNo ?? '',
  address: c.address.trim().toLowerCase() === 'not set' ? '' : c.address, city: c.city ?? '', countryCode: c.countryCode ?? '',
  phone: c.phone ?? '', email: c.email ?? '', timezone: c.timezone,
});

/** Company profile, read from and saved to the server (`/company`). These details are printed on quotations. */
function CompanyProfileCard({ canEdit }: { canEdit: boolean }) {
  const company = useCompanyProfile();
  return (
    <div className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
          <Building2 className="h-4 w-4 text-primary" /> Company Profile
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">These details are printed on quotations, invoices and other documents.</p>
      </div>
      {company.isError && <ApiErrorNotice error={company.error} onRetry={() => void company.refetch()} />}
      {company.isLoading && <LoadingState />}
      {company.data && <ProfileEditor key={company.data.rowVersion} company={company.data} canEdit={canEdit} />}
    </div>
  );
}

function ProfileEditor({ company, canEdit }: { company: CompanyDto; canEdit: boolean }) {
  const update = useUpdateCompanyProfile();
  const [form, setForm] = useState<ProfileForm>(() => formOf(company));
  const [error, setError] = useState<unknown>(null);
  const set = (k: keyof ProfileForm, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const blank = (Object.keys(form) as (keyof ProfileForm)[]).filter((k) => form[k].trim() === '');

  const copyCode = () => {
    navigator.clipboard?.writeText(company.code);
    toastSuccess(`Company code ${company.code} copied`);
  };
  const save = async () => {
    setError(null);
    try {
      await update.mutateAsync({
        rowVersion: company.rowVersion,
        patch: {
          name: form.name.trim(), tradeLicense: form.tradeLicense.trim() || null, taxRegistrationNo: form.taxRegistrationNo.trim() || null,
          address: form.address.trim(), city: form.city.trim() || null, countryCode: form.countryCode || null,
          phone: form.phone.trim() || null, email: form.email.trim() || null, timezone: form.timezone,
        },
      });
      toastSuccess('Company profile saved');
    } catch (err) {
      setError(err);
    }
  };
  const field = (k: keyof ProfileForm, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, full = false) => (
    <FormField label={label} htmlFor={`cp-${k}`} required full={full}>
      <Input id={`cp-${k}`} value={form[k]} onChange={(e) => set(k, e.target.value)} disabled={!canEdit} {...props} />
    </FormField>
  );

  return (
    <>
      <CompanyProfileWarning />
      {error != null && <ApiErrorNotice error={error} />}
      <FormSection step={1} title="Company details" description="Your registered company name and the code your team uses to join.">
        {field('name', 'Company name', { placeholder: 'e.g. XYZ Equipment Rental LLC' })}
        <FormField label="Company code" htmlFor="cp-code" hint="Share this code with people who sign up to join your company.">
          <div className="flex items-center gap-2">
            <Input id="cp-code" value={company.code} readOnly className="font-mono" />
            <Button type="button" variant="outline" size="sm" onClick={copyCode} aria-label="Copy company code"><Copy className="h-4 w-4" /></Button>
          </div>
        </FormField>
      </FormSection>
      <FormSection step={2} title="Registration" description="The licence and tax numbers shown on quotations and invoices.">
        {field('tradeLicense', 'Trade License No.', { placeholder: 'e.g. TL-2024-001' })}
        {field('taxRegistrationNo', 'VAT Registration No. (TRN)', { placeholder: 'e.g. 100234567800003' })}
      </FormSection>
      <FormSection step={3} title="Contact and address" description="How customers reach you and where your office is.">
        {field('phone', 'Company Phone', { type: 'tel', placeholder: '+971 4 123 4567' })}
        {field('email', 'Company Email', { type: 'email', placeholder: 'info@company.com' })}
        {field('address', 'Company Address', { placeholder: 'e.g. Office 1204, Business Centre' }, true)}
        {field('city', 'City', { placeholder: 'e.g. Dubai' })}
        <FormField label="Country" htmlFor="cp-countryCode" required>
          <select id="cp-countryCode" value={form.countryCode} onChange={(e) => set('countryCode', e.target.value)} disabled={!canEdit} className={SELECT_CLASS}>
            <option value="">Select a country</option>
            {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </FormField>
        <FormField label="Time zone" htmlFor="cp-timezone" required hint="Dates on invoices, agreements and reports (such as today's date) follow this zone, whatever device is used.">
          <select id="cp-timezone" value={form.timezone} onChange={(e) => set('timezone', e.target.value)} disabled={!canEdit} className={SELECT_CLASS}>
            {timeZoneOptions(form.timezone).map((z) => <option key={z} value={z}>{z}</option>)}
          </select>
        </FormField>
      </FormSection>
      {canEdit ? (
        <div className="flex items-center justify-end gap-3">
          {blank.length > 0 && <span className="text-xs text-muted-foreground">Fill in every field marked * to complete the profile.</span>}
          <Button size="sm" disabled={update.isPending || !form.name.trim() || !form.address.trim()} onClick={() => void save()}>
            {update.isPending ? 'Saving...' : 'Save changes'}
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Only the company owner can edit the profile.</p>
      )}
    </>
  );
}
