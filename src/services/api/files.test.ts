import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('./http', () => ({ API_BASE: '/api/v1', apiRequest: h.request }));

import { filesApi } from './files';

describe('filesApi.upload', () => {
  beforeEach(() => h.request.mockReset().mockResolvedValue({ id: 'f-1' }));

  it('sends only the filename for a file the user chose, so it goes through the scanner', async () => {
    await filesApi.upload(new Blob(['x']), 'signed.pdf', 'application/pdf');
    expect(h.request.mock.calls[0][1].query).toEqual({ filename: 'signed.pdf' });
  });

  it('marks a PDF built by the app with source=app-generated', async () => {
    await filesApi.upload(new Blob(['x']), 'DN-1.pdf', 'application/pdf', { source: 'app-generated' });
    expect(h.request.mock.calls[0][1].query).toEqual({ filename: 'DN-1.pdf', source: 'app-generated' });
    expect(h.request.mock.calls[0][1]).not.toHaveProperty('source');
  });
});
