import { useApiDrivers, useApiTransportVehicles } from '@/hooks/api/useTransportApi';
import { cn } from '@/lib/utils';

export interface ValueOption {
  /** The text saved on the record (for example the driver's name or the vehicle's registration number). */
  value: string;
  /** What the dropdown shows; defaults to the value. */
  label?: string;
}

const baseClass = 'h-9 w-full rounded-lg border border-input bg-card hover:border-muted-foreground/40 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15 px-3 text-sm shadow-sm disabled:cursor-not-allowed disabled:opacity-50';

/**
 * A dropdown for a field whose value comes from a list. It stores the same text the field stored as a text box.
 * A saved value that is not in the list (typed by hand before, or a record removed since) stays as its own option,
 * so opening and saving a record never loses it.
 */
export function ValueSelect({
  id, value, onChange, options, placeholder = 'Select...', loading = false, disabled = false, className, ariaLabel,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly ValueOption[];
  placeholder?: string;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const known = options.some((o) => o.value === value);
  return (
    <select
      id={id}
      aria-label={ariaLabel}
      className={cn(baseClass, className)}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{loading ? 'Loading...' : placeholder}</option>
      {value !== '' && !known && <option value={value}>{value} (not in list)</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label ?? o.value}</option>)}
    </select>
  );
}

/** Driver dropdown: the drivers under Transport. Saves the driver's name. */
export function DriverSelect(props: Omit<Parameters<typeof ValueSelect>[0], 'options' | 'loading' | 'placeholder'>) {
  const drivers = useApiDrivers();
  const options = (drivers.data ?? [])
    .map((d) => ({ value: d.name, label: `${d.name} · ${d.phone}` }))
    .sort((a, b) => a.value.localeCompare(b.value));
  return <ValueSelect {...props} options={dedupe(options)} loading={drivers.isLoading} placeholder="Select a driver" />;
}

/** Vehicle / truck dropdown: the transport vehicles. Saves the registration (plate) number. */
export function VehicleSelect(props: Omit<Parameters<typeof ValueSelect>[0], 'options' | 'loading' | 'placeholder'>) {
  const vehicles = useApiTransportVehicles();
  const options = (vehicles.data ?? [])
    .map((v) => ({ value: v.registrationNo, label: `${v.registrationNo} · ${v.vehicleType}` }))
    .sort((a, b) => a.value.localeCompare(b.value));
  return <ValueSelect {...props} options={dedupe(options)} loading={vehicles.isLoading} placeholder="Select a vehicle" />;
}

function dedupe(options: ValueOption[]): ValueOption[] {
  const seen = new Set<string>();
  return options.filter((o) => (seen.has(o.value) ? false : (seen.add(o.value), true)));
}
