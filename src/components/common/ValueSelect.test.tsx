// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('@/hooks/api/useTransportApi', () => ({
  useApiDrivers: () => ({ isLoading: false, data: [{ id: 'd1', name: 'Omar', phone: '050' }, { id: 'd2', name: 'Ali', phone: '051' }] }),
  useApiTransportVehicles: () => ({ isLoading: false, data: [{ id: 'v1', registrationNo: 'DXB-1', vehicleType: 'Low Bed' }] }),
}));

import { DriverSelect, ValueSelect, VehicleSelect } from './ValueSelect';

afterEach(cleanup);
const options = (el: HTMLElement) => Array.from((el as HTMLSelectElement).options).map((o) => o.textContent);

describe('ValueSelect', () => {
  it('offers the list and reports the chosen value', () => {
    const onChange = vi.fn();
    render(<ValueSelect ariaLabel="Method" value="" onChange={onChange} options={[{ value: 'Cash' }, { value: 'Cheque' }]} />);
    expect(options(screen.getByLabelText('Method'))).toEqual(['Select...', 'Cash', 'Cheque']);
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'Cheque' } });
    expect(onChange).toHaveBeenCalledWith('Cheque');
  });

  it('keeps a saved value that is not in the list, so it is not lost', () => {
    render(<ValueSelect ariaLabel="Method" value="Barter" onChange={() => undefined} options={[{ value: 'Cash' }]} />);
    const select = screen.getByLabelText('Method') as HTMLSelectElement;
    expect(select.value).toBe('Barter');
    expect(options(select)).toContain('Barter (not in list)');
  });

  it('drivers are listed by name (sorted) and vehicles by registration number', () => {
    render(<><DriverSelect ariaLabel="Driver" value="" onChange={() => undefined} /><VehicleSelect ariaLabel="Truck" value="" onChange={() => undefined} /></>);
    expect(options(screen.getByLabelText('Driver'))).toEqual(['Select a driver', 'Ali · 051', 'Omar · 050']);
    expect((screen.getByLabelText('Driver') as HTMLSelectElement).options[1].value).toBe('Ali');
    expect(options(screen.getByLabelText('Truck'))).toEqual(['Select a vehicle', 'DXB-1 · Low Bed']);
  });
});
