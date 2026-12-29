// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { getApp } from '@/constants/apps';
import { INSPECTION_PATH, OLD_INSPECTION_PATHS } from './inspectionRoutes';

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

describe('inspection routes', () => {
  afterEach(cleanup);
  it.each(OLD_INSPECTION_PATHS)('%s redirects to /inspections', (path) => {
    // Same route shape as AppRouter.
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={INSPECTION_PATH} element={<Where />} />
          {OLD_INSPECTION_PATHS.map((p) => <Route key={p} path={p} element={<Navigate to={INSPECTION_PATH} replace />} />)}
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('where').textContent).toBe('/inspections');
  });
  it('keeps the app id phi as Inspection on /inspections and drops the PDI app', () => {
    expect(getApp('phi')).toMatchObject({ name: 'Inspection', paths: ['/inspections'], labels: ['Inspection'] });
    expect(getApp('pdi')).toBeUndefined();
  });
});
