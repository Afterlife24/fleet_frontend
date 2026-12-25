import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { FormField, FormSection } from '@/components/common/FormLayout';
import { SELECT_CLASS, TEXTAREA_CLASS } from '@/components/common/formClasses';
import { Input } from '@/components/ui/input';
import { ApiErrorNotice, describeApiError } from '@/components/common/ApiStatus';
import {
  fetchCustomer, useApiBranches, useCreateCustomer, useSubmission, useUpdateCustomer,
} from '@/hooks/useApiResources';
import { customerStatusToApi } from '@/services/api/mappers';
import type { CustomerANI } from '@/types/customerani';
import { toastSuccess } from '@/lib/toast-helper';
import { confirmDiscard, useFormShortcuts } from '@/lib/useFormShortcuts';

interface FormValues {
  customerName: string;
  customerId: string;
  trn: string;
  attn: string;
  email: string;
  companyEmail: string;
  address: string;
  billingAddress: string;
  attl: number;
  contactNumber: string;
  branchId: string;
  status: 'Active' | 'Inactive' | 'Suspended' | 'Blacklisted';
  aniRavaliActive: boolean;
  notes: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  editRecord?: CustomerANI;
}

const EMPTY: FormValues = {
  customerName: '', customerId: '', trn: '', attn: '', email: '', companyEmail: '',
  address: '', billingAddress: '', attl: 0, contactNumber: '',
  branchId: '', status: 'Active', aniRavaliActive: false, notes: '',
};

/** API field name -> form field name, so server field errors land on the right input. */
const FIELD_MAP: Record<string, keyof FormValues> = {
  name: 'customerName', customerCode: 'customerId', taxRegistrationNo: 'trn', attn: 'attn', email: 'email', companyEmail: 'companyEmail',
  address: 'address', billingAddress: 'billingAddress', creditLimit: 'attl', phone: 'contactNumber',
  branchId: 'branchId', status: 'status', notes: 'notes',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const orNull = (v: string) => (v.trim() === '' ? null : v.trim());

export function CustomerANIFormDialog({ open, onClose, editRecord }: Props) {
  const isEdit = !!editRecord;
  const createMutation = useCreateCustomer();
  const updateMutation = useUpdateCustomer();
  const branches = useApiBranches();
  const submission = useSubmission();
  const [apiError, setApiError] = useState<unknown>(null);
  const [rowVersion, setRowVersion] = useState<number>(editRecord?.rowVersion ?? 0);
  const [reloading, setReloading] = useState(false);

  const {
    register, handleSubmit, reset, setError, formState: { errors, isDirty },
  } = useForm<FormValues>({ defaultValues: EMPTY });

  useEffect(() => {
    if (!open) return;
    setApiError(null);
    if (editRecord) {
      setRowVersion(editRecord.rowVersion ?? 0);
      reset({
        customerName: editRecord.customerName,
        customerId: editRecord.customerId,
        trn: editRecord.trn,
        attn: editRecord.attn ?? '',
        email: editRecord.email ?? '',
        companyEmail: editRecord.companyEmail ?? '',
        address: editRecord.address,
        billingAddress: editRecord.billingAddress ?? '',
        attl: editRecord.attl,
        contactNumber: editRecord.contactNumber,
        branchId: editRecord.branchId ?? '',
        status: editRecord.status,
        aniRavaliActive: editRecord.aniRavaliActive,
        notes: editRecord.notes ?? '',
      });
    } else {
      reset(EMPTY);
    }
  }, [open, editRecord, reset]);

  const pending = createMutation.isPending || updateMutation.isPending;

  const onSubmit = async (values: FormValues) => {
    setApiError(null);
    const body = {
      name: values.customerName.trim(),
      taxRegistrationNo: orNull(values.trn),
      attn: values.attn.trim(),
      email: values.email.trim(),
      companyEmail: values.companyEmail.trim(),
      phone: values.contactNumber.trim(),
      address: values.address.trim(),
      billingAddress: orNull(values.billingAddress),
      creditLimit: Number.isFinite(values.attl) ? values.attl : 0,
      status: customerStatusToApi(values.status),
      branchId: values.branchId || null,
      aniRavaliActive: values.aniRavaliActive,
      notes: orNull(values.notes),
    };
    try {
      if (isEdit && editRecord) {
        await updateMutation.mutateAsync({ id: editRecord.id, rowVersion, patch: body });
        toastSuccess('Customer updated');
      } else {
        // The customer ID is allocated by the server.
        await createMutation.mutateAsync({ body, submissionId: submission.id() });
        submission.renew();
        toastSuccess('Customer created');
      }
      onClose();
    } catch (err) {
      // The dialog stays open and the entered values stay in the form.
      setApiError(err);
      for (const [apiField, message] of Object.entries(describeApiError(err).fieldErrors)) {
        const field = FIELD_MAP[apiField];
        if (field) setError(field, { type: 'server', message });
      }
    }
  };

  // Ctrl/Cmd+Enter saves; closing with unsaved changes asks first.
  useFormShortcuts({ open, dirty: isDirty, onSubmit: () => { if (!pending) void handleSubmit(onSubmit)(); } });
  const requestClose = () => { void confirmDiscard(isDirty).then((ok) => { if (ok) onClose(); }); };

  const reload = async () => {
    if (!editRecord) return;
    setReloading(true);
    try {
      const latest = await fetchCustomer(editRecord.id);
      setRowVersion(latest.rowVersion); // the entries in the form are not touched
      setApiError(null);
    } catch (err) {
      setApiError(err);
    } finally {
      setReloading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && requestClose()}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit customer' : 'New customer'}</DialogTitle>
          <DialogDescription>
            {isEdit ? `${editRecord?.customerName ?? ''}. ` : ''}Fields marked * are required.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {apiError != null && <ApiErrorNotice error={apiError} onReload={() => void reload()} reloading={reloading} />}
          <FormSection step={1} title="Company" description="The customer's legal name, tax number and company email (printed on agreements and invoices).">
            <FormField label="Company Name" htmlFor="customerName" required error={errors.customerName?.message}>
              <Input
                id="customerName" autoFocus
                {...register('customerName', { validate: (v) => v.trim() !== '' || 'Company name is required' })}
                placeholder="e.g. ABC Company LLC" aria-invalid={!!errors.customerName}
              />
            </FormField>
            <FormField label="TRN (Tax Reg. No.)" htmlFor="trn" required error={errors.trn?.message}>
              <Input id="trn" {...register('trn', { required: 'TRN is required' })} placeholder="e.g. 100412345600003" aria-invalid={!!errors.trn} />
            </FormField>
            <FormField label="Company Email" htmlFor="companyEmail" required full error={errors.companyEmail?.message}>
              <Input
                id="companyEmail" type="email" autoComplete="email"
                {...register('companyEmail', {
                  validate: (v) => (v.trim() === '' ? 'Company email is required' : EMAIL_RE.test(v.trim()) || 'Enter a valid email'),
                })}
                placeholder="info@company.com" aria-invalid={!!errors.companyEmail}
              />
            </FormField>
          </FormSection>
          <FormSection step={2} title="Point of contact" description="The person you deal with. New quotations use these as the POC details.">
            <FormField label="Contact Person" htmlFor="attn" required error={errors.attn?.message}>
              <Input
                id="attn"
                {...register('attn', { validate: (v) => v.trim() !== '' || 'Contact person is required' })}
                placeholder="e.g. Mr KLM" aria-invalid={!!errors.attn}
              />
            </FormField>
            <FormField label="Contact Phone" htmlFor="contactNumber" required error={errors.contactNumber?.message}>
              <Input
                id="contactNumber" type="tel" autoComplete="tel"
                {...register('contactNumber', { validate: (v) => v.trim() !== '' || 'Contact phone is required' })}
                placeholder="+971 50 1234567" aria-invalid={!!errors.contactNumber}
              />
            </FormField>
            <FormField label="Contact Email" htmlFor="email" required full error={errors.email?.message}>
              <Input
                id="email" type="email"
                {...register('email', {
                  validate: (v) => (v.trim() === '' ? 'Contact email is required' : EMAIL_RE.test(v.trim()) || 'Enter a valid email'),
                })}
                placeholder="accounts@company.com" aria-invalid={!!errors.email}
              />
            </FormField>
          </FormSection>
          <FormSection step={3} title="Account and address" description="Credit limit, branch, status and where to deliver and send invoices.">
            <FormField label="ATTL (Credit Limit AED)" htmlFor="attl" hint="0 means no limit set." error={errors.attl?.message}>
              <Input id="attl" type="number" min={0} step={1000} inputMode="numeric" {...register('attl', { valueAsNumber: true })} placeholder="500000" />
            </FormField>
            <FormField label="Branch" htmlFor="branchId" hint="Only active branches are listed.">
              <select id="branchId" {...register('branchId')} className={SELECT_CLASS}>
                <option value="">No branch</option>
                {/* The company's branches (Branches plugin); archived branches are not offered. */}
                {(branches.data ?? [])
                  .filter((b) => b.active || b.id === editRecord?.branchId)
                  .map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </FormField>
            <FormField label="Status" htmlFor="status">
              <select id="status" {...register('status')} className={SELECT_CLASS}>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Suspended">Suspended</option>
                <option value="Blacklisted">Blacklisted</option>
              </select>
            </FormField>
            <FormField label="ANI Ravali" htmlFor="aniRavaliActive">
              <select id="aniRavaliActive" {...register('aniRavaliActive', { setValueAs: (v) => v === 'true' || v === true })} className={SELECT_CLASS}>
                <option value="false">Inactive</option>
                <option value="true">Active</option>
              </select>
            </FormField>
            <FormField label="Address" htmlFor="address" required full error={errors.address?.message}>
              <Input id="address" autoComplete="street-address" {...register('address', { required: 'Address is required' })} placeholder="e.g. 42 Sheikh Zayed Rd, Dubai, UAE" aria-invalid={!!errors.address} />
            </FormField>
            <FormField label="Billing Address" htmlFor="billingAddress" full hint="Leave empty when it is the same as the address.">
              <Input id="billingAddress" {...register('billingAddress')} placeholder="Same as address if not different" />
            </FormField>
            <FormField label="Notes" htmlFor="notes" full>
              <textarea id="notes" {...register('notes')} rows={2} placeholder="Optional notes…" className={TEXTAREA_CLASS} />
            </FormField>
          </FormSection>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={requestClose}>Cancel</Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Customer'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
