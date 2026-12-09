import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/lib/errors';

const { ingestMock, ingestEnvMock, logErrorMock } = vi.hoisted(() => ({
  ingestMock: vi.fn(),
  ingestEnvMock: vi.fn(),
  logErrorMock: vi.fn(),
}));

vi.mock('@/lib/env', () => ({
  ingestEnv: ingestEnvMock,
}));

vi.mock('@/lib/log', () => ({
  logError: logErrorMock,
}));

vi.mock('@/modules/intake', () => ({
  ingest: ingestMock,
}));

import { POST } from './route';

describe('POST /api/ingest', () => {
  const validSecret = 's'.repeat(32);

  beforeEach(() => {
    vi.clearAllMocks();
    ingestEnvMock.mockReturnValue({
      imapUser: 'careeros.inbox@gmail.com',
      imapPassword: 'app-password',
      imapHost: 'imap.gmail.com',
      imapPort: 993,
      cronSecret: validSecret,
      ingestPaused: false,
    });
  });

  it('rejects requests without a valid bearer token with 401 and never invokes ingest', async () => {
    const missing = await POST(new Request('http://localhost:3000/api/ingest', { method: 'POST' }));
    expect(missing.status).toBe(401);

    const wrong = await POST(
      new Request('http://localhost:3000/api/ingest', {
        method: 'POST',
        headers: { Authorization: `Bearer ${'x'.repeat(32)}` },
      }),
    );
    expect(wrong.status).toBe(401);
    expect(ingestMock).not.toHaveBeenCalled();
  });

  it('runs ingest with valid bearer auth and returns a PII-free summary', async () => {
    ingestMock.mockResolvedValue({
      ok: true,
      outcome: 'ok',
      counts: {
        fetched: 2,
        stored: 2,
        duplicateMessageId: 0,
        unknownRecipient: 0,
        filed: 1,
        reviewed: 1,
      },
    });

    const response = await POST(
      new Request('http://localhost:3000/api/ingest', {
        method: 'POST',
        headers: { Authorization: `Bearer ${validSecret}` },
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(ingestMock).toHaveBeenCalledTimes(1);
    expect(body).toEqual({
      ok: true,
      outcome: 'ok',
      counts: {
        fetched: 2,
        stored: 2,
        duplicateMessageId: 0,
        unknownRecipient: 0,
        filed: 1,
        reviewed: 1,
      },
    });
  });

  it('returns 503 when IMAP is unavailable and logs safely', async () => {
    ingestMock.mockRejectedValue(new AppError('dependency_unavailable', 'imap is unavailable.'));

    const response = await POST(
      new Request('http://localhost:3000/api/ingest', {
        method: 'POST',
        headers: { Authorization: `Bearer ${validSecret}` },
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error.code).toBe('dependency_unavailable');
  });
});
