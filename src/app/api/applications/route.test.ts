import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/lib/errors';

const { requireSessionMock, createMock, listMock } = vi.hoisted(() => ({
  requireSessionMock: vi.fn(),
  createMock: vi.fn(),
  listMock: vi.fn(),
}));

vi.mock('@/lib/session', () => ({
  requireSession: requireSessionMock,
}));

vi.mock('@/modules/ledger', () => ({
  create: createMock,
  list: listMock,
}));

import { GET, POST } from './route';

describe('/api/applications', () => {
  const ownerId = '11111111-1111-4111-8111-111111111111';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET', () => {
    it('returns 401 when unauthenticated', async () => {
      requireSessionMock.mockRejectedValue(new AppError('unauthenticated', 'Sign in to continue.'));

      const response = await GET(new Request('http://localhost:3000/api/applications'));
      expect(response.status).toBe(401);
      expect(listMock).not.toHaveBeenCalled();
    });

    it('returns paginated applications for the signed-in owner', async () => {
      requireSessionMock.mockResolvedValue({ userId: ownerId, email: 'owner@example.com' });
      listMock.mockResolvedValue({
        items: [],
        page: 2,
        pageSize: 50,
        totalCount: 60,
        hasNextPage: false,
        hasPreviousPage: true,
      });

      const response = await GET(new Request('http://localhost:3000/api/applications?page=2'));
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(listMock).toHaveBeenCalledWith(ownerId, { page: 2 });
      expect(body.page).toBe(2);
    });

    it('falls back to default pagination when ?page is non-numeric or overflows safe bounds', async () => {
      requireSessionMock.mockResolvedValue({ userId: ownerId, email: 'owner@example.com' });
      listMock.mockResolvedValue({
        items: [],
        page: 1,
        pageSize: 50,
        totalCount: 0,
        hasNextPage: false,
        hasPreviousPage: false,
      });

      const response = await GET(new Request('http://localhost:3000/api/applications?page=1e25'));

      expect(response.status).toBe(200);
      expect(listMock).toHaveBeenCalledWith(ownerId, {});
    });
  });

  describe('POST', () => {
    it('returns 401 when unauthenticated', async () => {
      requireSessionMock.mockRejectedValue(new AppError('unauthenticated', 'Sign in to continue.'));

      const response = await POST(
        new Request('http://localhost:3000/api/applications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ company: 'Acme', role: 'SWE' }),
        }),
      );

      expect(response.status).toBe(401);
      expect(createMock).not.toHaveBeenCalled();
    });

    it('returns 400 on malformed JSON', async () => {
      requireSessionMock.mockResolvedValue({ userId: ownerId, email: 'owner@example.com' });

      const response = await POST(
        new Request('http://localhost:3000/api/applications', {
          method: 'POST',
          body: 'not-json',
        }),
      );
      const body = await response.json();

      expect(response.status).toBe(400);
      expect(body.error.code).toBe('invalid_input');
    });

    it('returns 409 when ledger reports a duplicate without confirmation', async () => {
      requireSessionMock.mockResolvedValue({ userId: ownerId, email: 'owner@example.com' });
      createMock.mockRejectedValue(
        new AppError('conflict', 'An application for this company and role already exists.'),
      );

      const response = await POST(
        new Request('http://localhost:3000/api/applications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ company: 'Acme', role: 'SWE' }),
        }),
      );
      const body = await response.json();

      expect(response.status).toBe(409);
      expect(body.error.code).toBe('conflict');
    });

    it('returns 201 with the created application', async () => {
      requireSessionMock.mockResolvedValue({ userId: ownerId, email: 'owner@example.com' });
      const created = {
        id: '22222222-2222-4222-8222-222222222222',
        company: 'Acme',
        role: 'SWE',
        stage: 'applied',
        source: 'manual',
        appliedAt: null,
      };
      createMock.mockResolvedValue(created);

      const response = await POST(
        new Request('http://localhost:3000/api/applications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ company: 'Acme', role: 'SWE', confirmDuplicate: true }),
        }),
      );
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(createMock).toHaveBeenCalledWith(ownerId, {
        company: 'Acme',
        role: 'SWE',
        confirmDuplicate: true,
      });
      expect(body.application).toEqual(created);
    });

    it('returns 500 and logs safely on unexpected failure', async () => {
      requireSessionMock.mockResolvedValue({ userId: ownerId, email: 'owner@example.com' });
      createMock.mockRejectedValue(new Error('db write crashed'));
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const response = await POST(
        new Request('http://localhost:3000/api/applications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ company: 'Acme', role: 'SWE' }),
        }),
      );
      const body = await response.json();

      expect(response.status).toBe(500);
      expect(body.error.code).toBe('internal');
      expect(errorSpy).toHaveBeenCalledTimes(1);
      errorSpy.mockRestore();
    });
  });
});
