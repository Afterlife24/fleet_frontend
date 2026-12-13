import { useForm, type Control, type FieldErrors, type Resolver } from 'react-hook-form';
import type { EvidenceDto } from '@/services/api/documents';
import * as z from 'zod';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ApiErrorNotice, describeApiError, errorText } from '@/components/common/ApiStatus';
import { toastError, toastSuccess } from '@/lib/toast-helper';
import { Camera, Eye } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSubmission } from '@/hooks/useApiResources';
import {
  MQD_FORM_SCHEMA_VERSION, attachMqdPhoto, fetchMqdReport, openStoredFile, useCollectionWorld, useCompleteMqdReport,
  useCreateMqdReport, useMqdEvidence, useUpdateMqdReport,
} from '@/hooks/api/useCollectionApi';
import { mqdFromDto } from '@/services/api/collectionMappers';
import { browserOrgId } from '@/services/api/readAdapters';
import type { MqdRecord } from '@/types/collection';
import { ValueSelect } from '@/components/common/ValueSelect';

// REF-15 Machine Quality Document: header, photos, notes and the damage and shortage acknowledgement.
const mqdSchema = z.object({
  // HEADER: report date, the booking it belongs to, its phase and the hirer
  date:     z.string().min(1, 'Date required'),
  bookingId: z.string().min(1, 'Booking required'),
  phase:    z.enum(['HIRE', 'COLLECTION']),
  collectionNoteId: z.string().optional(),
  hirer:    z.string().trim().min(1, 'Hirer required'),
  // PHOTO DOCUMENTATION: 10 photos (REF-15)
  photoBodyLeft:        z.instanceof(File).optional(),
  photoPlatform:        z.instanceof(File).optional(),
  photoBodyRight:       z.instanceof(File).optional(),
  photoFrontSteerLeft:  z.instanceof(File).optional(),
  photoFrontSteerRight: z.instanceof(File).optional(),
  photoRearDriveLeft:   z.instanceof(File).optional(),
  photoRearDriveRight:  z.instanceof(File).optional(),
  photoHourMeter:       z.instanceof(File).optional(),
  photoCageControls:    z.instanceof(File).optional(),
  photoFleetSerialReg:  z.instanceof(File).optional(),
  // OFF HIRE photos: the same 10 slots, stored with the role prefix `off_` (images only, no details)
  off_photoBodyLeft:        z.instanceof(File).optional(),
  off_photoPlatform:        z.instanceof(File).optional(),
  off_photoBodyRight:       z.instanceof(File).optional(),
  off_photoFrontSteerLeft:  z.instanceof(File).optional(),
  off_photoFrontSteerRight: z.instanceof(File).optional(),
  off_photoRearDriveLeft:   z.instanceof(File).optional(),
  off_photoRearDriveRight:  z.instanceof(File).optional(),
  off_photoHourMeter:       z.instanceof(File).optional(),
  off_photoCageControls:    z.instanceof(File).optional(),
  off_photoFleetSerialReg:  z.instanceof(File).optional(),
  // NOTES: 2 fields (REF-15)
  leaserNote: z.string().optional(),
  hirerNote:  z.string().optional(),
  // DAMAGE & SHORTAGE ACKNOWLEDGEMENT: 8 fields (REF-15)
  onHireJA:        z.string().min(1, 'JA representative required'),
  onHireHirer:     z.string().min(1, 'Hirer representative required'),
  onHireHirerSign: z.boolean().refine(v => v === true, 'Hirer signature required'),
  onHireDate:      z.string().min(1, 'On hire date required'),
  offHireJA:        z.string().optional(),
  offHireHirer:     z.string().optional(),
  offHireHirerSign: z.boolean().default(false),
  offHireDate:      z.string().optional(),
}).superRefine((v, ctx) => {
  if (v.phase === 'COLLECTION' && !v.collectionNoteId) {
    ctx.addIssue({ code: 'custom', path: ['collectionNoteId'], message: 'Collection note required for a collection MQD' });
  }
});

type MQDFormData = z.infer<typeof mqdSchema>;

// @hookform/resolvers 3.x cannot read zod 4 errors, so the schema result is mapped to field errors here.
// Saving On Hire (the first save) locks it, so it needs the full On Hire details. Later saves (Off Hire photos) only need
// the header; Complete checks everything.
const mqdDraftSchema = z.object({
  date: z.string().min(1, 'Date required'),
  bookingId: z.string().min(1, 'Booking required'),
  phase: z.enum(['HIRE', 'COLLECTION']),
  collectionNoteId: z.string().optional(),
  hirer: z.string().trim().min(1, 'Hirer required'),
}).passthrough().superRefine((v, ctx) => {
  if (v.phase === 'COLLECTION' && !v.collectionNoteId) {
    ctx.addIssue({ code: 'custom', path: ['collectionNoteId'], message: 'Collection note required for a collection MQD' });
  }
});
const resolverFor = (headerOnly: () => boolean): Resolver<MQDFormData> => async (values) => {
  if (headerOnly()) {
    const draft = mqdDraftSchema.safeParse(values);
    if (draft.success) return { values: values as MQDFormData, errors: {} };
  }
  const parsed = mqdSchema.safeParse(values);
  if (parsed.success) return { values: parsed.data, errors: {} };
  const errors: Record<string, { type: string; message: string }> = {};
  for (const issue of parsed.error.issues) {
    const name = String(issue.path[0] ?? '');
    if (name && !errors[name]) errors[name] = { type: issue.code, message: issue.message };
  }
  return { values: {}, errors: errors as FieldErrors<MQDFormData> };
};

interface MQDDialogProps {
  open: boolean;
  onClose: () => void;
  /** Edit mode: prefill from and patch this record. */
  record?: MqdRecord;
  onSaved?: (rec: MqdRecord) => void;
}

const PHOTO_KEYS = [
  'photoBodyLeft', 'photoPlatform', 'photoBodyRight', 'photoFrontSteerLeft', 'photoFrontSteerRight',
  'photoRearDriveLeft', 'photoRearDriveRight', 'photoHourMeter', 'photoCageControls', 'photoFleetSerialReg',
] as const;
/** Off Hire has photos only, so the legacy offHire* text fields are only read, never written. */
const TEXT_KEYS = [
  'leaserNote', 'hirerNote', 'onHireJA', 'onHireHirer', 'onHireDate', 'offHireJA', 'offHireHirer', 'offHireDate',
] as const;
const ON_HIRE_TEXT_KEYS = ['leaserNote', 'hirerNote', 'onHireJA', 'onHireHirer', 'onHireDate'] as const;
const OFF_PHOTO_KEYS = PHOTO_KEYS.map((k) => `off_${k}`) as unknown as readonly OffPhotoKey[];
type OffPhotoKey = `off_${(typeof PHOTO_KEYS)[number]}`;
/** The server accepts PNG and JPEG images only. */
const PHOTO_MIME = ['image/png', 'image/jpeg'];

function defaultsFor(record?: MqdRecord): Partial<MQDFormData> {
  if (!record) {
    return {
      date: new Date().toISOString().split('T')[0], phase: 'HIRE', bookingId: '', hirer: '',
      onHireHirerSign: false, offHireHirerSign: false,
    };
  }
  const f = record.fields ?? {};
  const out: Record<string, unknown> = {
    date: record.date,
    bookingId: record.bookingId,
    phase: record.phase ?? 'HIRE',
    collectionNoteId: record.cnId ?? '',
    hirer: record.hirer,
    onHireHirerSign: f.onHireHirerSign === 'true',
    offHireHirerSign: f.offHireHirerSign === 'true',
  };
  for (const k of TEXT_KEYS) out[k] = f[k] ?? '';
  return out as Partial<MQDFormData>;
}

// 7 exterior photos (REF-15)
const exteriorPhotos = [
  { key: 'photoBodyLeft',        label: 'Body Left',         desc: 'Left side of machine' },
  { key: 'photoPlatform',        label: 'Platform',          desc: 'Platform/cage condition' },
  { key: 'photoBodyRight',       label: 'Body Right',        desc: 'Right side of machine' },
  { key: 'photoFrontSteerLeft',  label: 'Front Steer Left',  desc: 'Left front tyre/wheel' },
  { key: 'photoFrontSteerRight', label: 'Front Steer Right', desc: 'Right front tyre/wheel' },
  { key: 'photoRearDriveLeft',   label: 'Rear Drive Left',   desc: 'Left rear drive wheel' },
  { key: 'photoRearDriveRight',  label: 'Rear Drive Right',  desc: 'Right rear drive wheel' },
];

// 3 identification/controls photos (REF-15)
const identificationPhotos = [
  { key: 'photoHourMeter',      label: 'Hour Meter',                    desc: 'Operating hours on machine' },
  { key: 'photoCageControls',   label: 'Cage Controls',                 desc: 'Platform control panel' },
  { key: 'photoFleetSerialReg', label: 'Fleet No. / Serial No. / Reg.', desc: 'Identification labels' },
];

/** One photo slot: a picker until the photo is stored, then view-only (a stored photo is never replaced). */
function PhotoSlot({ control, name, label, desc, stored, disabled }: {
  control: Control<MQDFormData>; name: string; label: string; desc: string; stored?: EvidenceDto; disabled: boolean;
}) {
  return (
    <FormField
      control={control}
      name={name as any}
      render={({ field }) => (
        <FormItem className="border rounded-lg p-2 bg-white dark:bg-background">
          <FormLabel className="text-xs font-medium">{label}</FormLabel>
          <p className="text-xs text-muted-foreground mb-1">{desc}</p>
          {stored ? (
            <Button
              type="button" variant="outline" size="sm" className="h-8 w-full text-xs"
              onClick={() => { openStoredFile(stored.fileId).catch((err) => toastError(errorText(err))); }}
            >
              <Eye className="mr-1 h-3 w-3" /> View photo
            </Button>
          ) : disabled ? (
            <p className="flex h-8 items-center text-xs text-muted-foreground">No photo</p>
          ) : (
            <FormControl>
              <Input
                type="file"
                accept="image/png,image/jpeg"
                capture="environment"
                onChange={(e) => field.onChange(e.target.files?.[0])}
                className="text-xs h-8"
              />
            </FormControl>
          )}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function MQDDialog({ open, onClose, record, onSaved }: MQDDialogProps) {
  const world = useCollectionWorld();
  const bookings = useMemo(() => world.data?.bookings ?? [], [world.data]);
  const notes = useMemo(() => world.data?.notes ?? [], [world.data]);
  const createMqd = useCreateMqdReport();
  const updateMqd = useUpdateMqdReport();
  const completeMqd = useCompleteMqdReport();
  const submission = useSubmission();
  /** Which footer button submitted the form: Save keeps the MQD editable, Complete locks it. */
  const intent = useRef<'save' | 'complete'>('save');
  const locked = !!record?.completed;
  /** On Hire has been saved: its header, photos, notes and sign-off are view-only and the Off Hire photos open. */
  const onHireSaved = record?.fields?.onHireSaved === 'true';
  const onHireSavedRef = useRef(onHireSaved);
  onHireSavedRef.current = onHireSaved;
  const evidence = useMqdEvidence(record?.id);
  const storedByRole = useMemo(
    () => new Map((evidence.data?.items ?? []).map((e) => [e.photoRole, e] as const)),
    [evidence.data],
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [reloading, setReloading] = useState(false);
  const [latestRowVersion, setLatestRowVersion] = useState<number | null>(null);

  const form = useForm<MQDFormData>({
    resolver: resolverFor(() => intent.current === 'save' && onHireSavedRef.current),
    defaultValues: defaultsFor(record),
  });

  useEffect(() => {
    if (open) {
      form.reset(defaultsFor(record));
      setError(null);
      setLatestRowVersion(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record?.id]);

  const phase = form.watch('phase');
  const bookingId = form.watch('bookingId');
  // Hirer: the customers of the bookings the user can see; the selected booking's customer is filled in by default.
  const hirerOptions = useMemo(
    () => [...new Set(bookings.map((b) => b.customerName).filter((n): n is string => !!n))].sort().map((n) => ({ value: n })),
    [bookings],
  );
  const noteOptions = notes.filter((n) => n.bookingId === bookingId && n.status !== 'Cancelled');

  const reload = async () => {
    if (!record) return;
    setReloading(true);
    try {
      setLatestRowVersion((await fetchMqdReport(record.id)).rowVersion); // entered values are not touched
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setReloading(false);
    }
  };

  const onSubmit = async (data: MQDFormData) => {
    if (locked) return;
    const completing = intent.current === 'complete';
    if (completing && !onHireSaved) return; // Complete only exists after On Hire is saved
    // Photos are checked first so nothing is saved when one cannot be stored. A stored photo is never replaced.
    const stageKeys: readonly string[] = onHireSaved ? OFF_PHOTO_KEYS : PHOTO_KEYS;
    const photos = stageKeys.flatMap((k) => {
      const file = (data as Record<string, unknown>)[k];
      return file instanceof File && !storedByRole.has(k) ? [{ key: k, file }] : [];
    });
    if (completing && photos.length + OFF_PHOTO_KEYS.filter((k) => storedByRole.has(k)).length === 0) {
      toastError('Upload at least one Off Hire image before completing the MQD');
      return;
    }
    if (completing && !window.confirm('After completing, this MQD cannot be edited. Complete now?')) return;
    if (!completing && !onHireSaved && !window.confirm(
      'After saving, the On Hire details and images are locked: images can only be viewed, not changed. Save now?',
    )) return;
    const badPhoto = photos.find((p) => !PHOTO_MIME.includes(p.file.type));
    if (badPhoto) {
      form.setError(badPhoto.key as keyof MQDFormData, { message: 'Photos must be PNG or JPEG images' });
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const fields: Record<string, unknown> = { ...(record?.fields ?? {}) };
      // Once On Hire is saved its fields are never rewritten (the server refuses it); Off Hire has photos only.
      if (!onHireSaved) {
        for (const k of ON_HIRE_TEXT_KEYS) fields[k] = (data[k] as string | undefined) ?? '';
        fields.onHireHirerSign = String(data.onHireHirerSign);
      }
      let saved: MqdRecord;
      let reportId: string;
      let savedVersion: number;
      if (record) {
        const dto = await updateMqd.mutateAsync({
          id: record.id,
          rowVersion: Math.max(latestRowVersion ?? 0, record.rowVersion ?? 0),
          patch: { reportDate: data.date, hirerName: data.hirer.trim(), fields },
        });
        reportId = dto.id;
        savedVersion = dto.rowVersion;
        saved = mqdFromDto(dto, { orgId: browserOrgId(), bookings: new Map(bookings.map((b) => [b.id, b])) });
      } else {
        const dto = await createMqd.mutateAsync({
          body: {
            bookingId: data.bookingId,
            phase: data.phase,
            ...(data.phase === 'COLLECTION' ? { collectionNoteId: data.collectionNoteId } : {}),
            reportDate: data.date,
            hirerName: data.hirer.trim(),
            formSchemaVersion: MQD_FORM_SCHEMA_VERSION,
            fields,
          },
          submissionId: submission.id(),
        });
        submission.renew();
        reportId = dto.id;
        savedVersion = dto.rowVersion;
        saved = mqdFromDto(dto, { orgId: browserOrgId(), bookings: new Map(bookings.map((b) => [b.id, b])) });
      }
      // The report is saved; photo failures are reported without discarding it.
      const failed: string[] = [];
      for (const [i, p] of photos.entries()) {
        try {
          await attachMqdPhoto({
            mqdReportId: reportId, file: p.file, photoRole: p.key, displayOrder: i, submissionId: `${submission.id()}:${p.key}`,
          });
        } catch (err) {
          failed.push(`${p.key}: ${errorText(err)}`);
        }
      }
      if (failed.length > 0) {
        // Not completed: the MQD stays editable so the missing photos can be added.
        toastError(`MQD saved${completing ? ' but not completed' : ''}: ${failed.length} photo(s) were not stored. ${failed[0]}`);
      } else if (!completing && !onHireSaved) {
        // Every On Hire photo is stored: now lock On Hire and open the Off Hire photos.
        try {
          const lockedDto = await updateMqd.mutateAsync({
            id: reportId, rowVersion: savedVersion, patch: { fields: { ...fields, onHireSaved: 'true' } },
          });
          saved = mqdFromDto(lockedDto, { orgId: browserOrgId(), bookings: new Map(bookings.map((b) => [b.id, b])) });
          toastSuccess('On Hire saved and locked: upload the Off Hire images when the machine returns');
        } catch (err) {
          toastError(`MQD saved but On Hire was not locked: ${errorText(err)}`);
        }
      } else if (completing) {
        try {
          const done = await completeMqd.mutateAsync({ id: reportId, rowVersion: savedVersion });
          saved = mqdFromDto(done, { orgId: browserOrgId(), bookings: new Map(bookings.map((b) => [b.id, b])) });
          toastSuccess('MQD completed: it can no longer be edited');
        } catch (err) {
          // The values are saved; only the lock failed. Open the MQD again to complete it.
          toastError(`MQD saved but not completed: ${errorText(err)}`);
        }
      } else {
        toastSuccess('MQD saved: you can come back and add the remaining Off Hire images');
      }
      if (photos.length > 0) void evidence.refetch();
      onSaved?.(saved);
      form.reset();
      onClose();
    } catch (err) {
      // Values stay in the form so they can be corrected and the same submission retried.
      setError(err);
      const names: Record<string, keyof MQDFormData> = {
        bookingId: 'bookingId', phase: 'phase', collectionNoteId: 'collectionNoteId', hirerName: 'hirer', reportDate: 'date',
      };
      for (const [name, message] of Object.entries(describeApiError(err).fieldErrors)) {
        const target = names[name];
        if (target) form.setError(target, { message });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>MQD: Machine Quality Document (REF-15)</DialogTitle>
          <DialogDescription>
            Step 1, On Hire: add the images and details, then Save (this locks On Hire; images stay viewable).
            Step 2, Off Hire: upload the return images, Save, then Complete MQD (locks everything).
          </DialogDescription>
        </DialogHeader>
        {locked && (
          <div role="status" data-testid="mqd-completed" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            Completed{record?.completedAt ? ` · ${new Date(record.completedAt).toLocaleString()}` : ''}
            {record?.completedByName ? ` · ${record.completedByName}` : ''}. This MQD is locked and cannot be edited.
          </div>
        )}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* A completed MQD is read-only: the fieldset disables every input, select, checkbox and photo picker. */}
            <fieldset disabled={locked || onHireSaved} className="space-y-6">
            {/* HEADER */}
            <Card className="p-4 bg-muted/30">
              <h3 className="text-sm font-semibold mb-3">Header Information</h3>
              <div className="grid grid-cols-3 gap-4">
                <FormField control={form.control} name="date" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date*</FormLabel>
                    <FormControl><Input type="date" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="phase" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Phase*</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value} disabled={!!record}>
                      <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="HIRE">Hire (delivery) - HMQD</SelectItem>
                        <SelectItem value="COLLECTION">Collection (return) - MQD</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="bookingId" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Booking*</FormLabel>
                    <Select
                      onValueChange={(v) => {
                        field.onChange(v);
                        form.setValue('collectionNoteId', '');
                        const b = bookings.find((x) => x.id === v);
                        if (b && !form.getValues('hirer')) form.setValue('hirer', b.customerName);
                      }}
                      value={field.value ?? ''}
                      disabled={!!record}
                    >
                      <FormControl>
                        <SelectTrigger><SelectValue placeholder="Select booking" /></SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {bookings.map(b => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.reference} · {b.fleetNo || b.assetNo} · {b.customerName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                {phase === 'COLLECTION' && (
                  <FormField control={form.control} name="collectionNoteId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Collection Note*</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value ?? ''} disabled={!!record}>
                        <FormControl>
                          <SelectTrigger><SelectValue placeholder="Select collection note" /></SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {noteOptions.map(n => (
                            <SelectItem key={n.id} value={n.id}>{n.number}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                )}
                <FormField control={form.control} name="hirer" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Hirer*</FormLabel>
                    <FormControl>
                      <ValueSelect
                        ariaLabel="Hirer" value={field.value ?? ''} onChange={field.onChange} placeholder="Select the hirer"
                        options={hirerOptions}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
            </Card>
            {/* PHOTO DOCUMENTATION: On Hire images. Stored images are view-only; pickers are off once On Hire is saved. */}
            </fieldset>
            <Card className="p-4 bg-amber-50 dark:bg-amber-950/20 border-amber-200">
              <div className="flex items-center gap-2 mb-3">
                <Camera className="h-5 w-5 text-amber-700" />
                <div>
                  <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                    On Hire Photos (delivery), 10 Photos (REF-15)
                  </h3>
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    PNG or JPEG. After saving On Hire, photos can only be viewed (tap View photo), not changed.
                  </p>
                </div>
              </div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Exterior: 7 Photos</p>
              <div className="grid grid-cols-4 gap-3 mb-4">
                {exteriorPhotos.map((photo) => (
                  <PhotoSlot
                    key={photo.key} control={form.control} name={photo.key} label={photo.label} desc={photo.desc}
                    stored={storedByRole.get(photo.key)} disabled={locked || onHireSaved}
                  />
                ))}
              </div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                Identification &amp; Controls: 3 Photos
              </p>
              <div className="grid grid-cols-3 gap-3">
                {identificationPhotos.map((photo) => (
                  <PhotoSlot
                    key={photo.key} control={form.control} name={photo.key} label={photo.label} desc={photo.desc}
                    stored={storedByRole.get(photo.key)} disabled={locked || onHireSaved}
                  />
                ))}
              </div>
            </Card>
            <fieldset disabled={locked || onHireSaved} className="space-y-6">
            {/* NOTES — 2 fields (REF-15) */}
            <div className="grid grid-cols-2 gap-4">
              <FormField control={form.control} name="leaserNote" render={({ field }) => (
                <FormItem>
                  <FormLabel>Leaser Note (Johnson Arabia)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="JA representative comments on machine condition..."
                      rows={3}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="hirerNote" render={({ field }) => (
                <FormItem>
                  <FormLabel>Hirer Note (Customer)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Customer observations or comments..."
                      rows={3}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            {/* DAMAGE & SHORTAGE ACKNOWLEDGEMENT — 8 fields (REF-15) */}
            <Card className="p-4 bg-sky-50 dark:bg-sky-950/20 border-sky-200">
              <h3 className="text-sm font-semibold text-sky-900 dark:text-sky-100 mb-4">
                Damage &amp; Shortage Acknowledgement
              </h3>
              <p className="text-xs text-sky-700 dark:text-sky-300 mb-4">
                Both parties confirm the machine condition at delivery and collection.
              </p>

              <div className="grid grid-cols-2 gap-6">
                {/* ON HIRE — 4 fields */}
                <div className="space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                    On Hire (Delivery)
                  </p>
                  <FormField control={form.control} name="onHireJA" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">JA Representative*</FormLabel>
                      <FormControl><Input placeholder="JA rep name" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="onHireHirer" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">Hirer Representative*</FormLabel>
                      <FormControl><Input placeholder="Customer rep name" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="onHireDate" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">Date*</FormLabel>
                      <FormControl><Input type="date" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="onHireHirerSign" render={({ field }) => (
                    <FormItem className="border rounded-lg p-3 bg-white dark:bg-background">
                      <FormLabel className="text-xs font-medium text-muted-foreground uppercase">
                        Hirer Signature (On Hire)*
                      </FormLabel>
                      <div className="flex items-center gap-2 mt-2">
                        <input
                          type="checkbox"
                          id="on-hire-sign"
                          checked={field.value}
                          onChange={(e) => field.onChange(e.target.checked)}
                          className="h-4 w-4"
                        />
                        <label htmlFor="on-hire-sign" className="text-xs cursor-pointer">
                          I confirm machine condition at delivery
                        </label>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                </div>
            </Card>
            </fieldset>
            {/* OFF HIRE: images only. Opens once On Hire is saved; Complete locks everything. */}
            {onHireSaved && (
              <Card className="p-4 bg-rose-50 dark:bg-rose-950/20 border-rose-200" data-testid="mqd-offhire">
                <div className="flex items-center gap-2 mb-3">
                  <Camera className="h-5 w-5 text-rose-700" />
                  <div>
                    <h3 className="text-sm font-semibold text-rose-900 dark:text-rose-100">Off Hire Photos (return), 10 Photos</h3>
                    <p className="text-xs text-rose-700 dark:text-rose-300">
                      Upload the return images, Save, then Complete MQD. Stored images are view-only.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-3">
                  {[...exteriorPhotos, ...identificationPhotos].map((photo) => (
                    <PhotoSlot
                      key={photo.key} control={form.control} name={`off_${photo.key}`} label={photo.label} desc={photo.desc}
                      stored={storedByRole.get(`off_${photo.key}`)} disabled={locked}
                    />
                  ))}
                </div>
              </Card>
            )}

            {error != null && (
              <ApiErrorNotice error={error} onReload={record ? () => void reload() : undefined} reloading={reloading} />
            )}
            <DialogFooter>
              {locked ? (
                <Button type="button" onClick={onClose}>Close</Button>
              ) : (
                <>
                  <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                  <Button type="submit" variant="outline" disabled={submitting} onClick={() => { intent.current = 'save'; }}>
                    {submitting && intent.current === 'save' ? 'Saving...' : 'Save'}
                  </Button>
                  {onHireSaved && (
                    <Button type="submit" disabled={submitting} onClick={() => { intent.current = 'complete'; }}>
                      {submitting && intent.current === 'complete' ? 'Completing...' : 'Complete MQD'}
                    </Button>
                  )}
                </>
              )}
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
