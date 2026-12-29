// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { getStatusColor } from '@/utils/statusColors';
import { StatusBadge, statusLabel } from './StatusBadge';

afterEach(cleanup);

describe('StatusBadge', () => {
  it('shows the machine status PHI as "Inspection" with the PHI colour', () => {
    render(<StatusBadge status="PHI" />);
    const badge = screen.getByText('Inspection');
    expect(screen.queryByText('PHI')).toBeNull();
    expect(badge.className).toContain(getStatusColor('PHI').bg);
  });
  it('shows other statuses unchanged', () => {
    render(<StatusBadge status="On Hire" size="sm" />);
    expect(screen.getByText('On Hire')).toBeTruthy();
  });
  it('an explicit label wins over the display map', () => {
    render(<StatusBadge status="PHI" label="Return inspection" />);
    expect(screen.getByText('Return inspection')).toBeTruthy();
  });
  it('statusLabel maps only PHI', () => {
    expect(statusLabel('PHI')).toBe('Inspection');
    expect(statusLabel('PDI')).toBe('PDI');
    expect(statusLabel('Available')).toBe('Available');
  });
});
