import { describe, expect, it, vi } from 'vitest';

import { AppError } from './errors';

const { getSessionMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
}));

vi.mock('./auth', () => ({
  getAuth: () => ({
    api: {
      getSession: getSessionMock,
    },
  }),
}));

import { getSession, requireSession } from './session';

describe('session helper', () => {
  it('returns userId and email when a valid session exists', async () => {
    getSessionMock.mockResolvedValue({
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'owner@example.com',
      },
      session: { id: '22222222-2222-4222-8222-222222222222' },
    });

    const session = await getSession(new Headers());
    expect(session).toEqual({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'owner@example.com',
    });
  });

  it('returns null when no session exists', async () => {
    getSessionMock.mockResolvedValue(null);

    const session = await getSession(new Headers());
    expect(session).toBeNull();
  });

  it('returns null when session user id is missing or blank', async () => {
    getSessionMock.mockResolvedValue({
      user: { id: '', email: 'owner@example.com' },
      session: { id: '22222222-2222-4222-8222-222222222222' },
    });

    const session = await getSession(new Headers());
    expect(session).toBeNull();
  });

  it('requireSession returns the session when signed in', async () => {
    getSessionMock.mockResolvedValue({
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'owner@example.com',
      },
      session: { id: '22222222-2222-4222-8222-222222222222' },
    });

    await expect(requireSession(new Headers())).resolves.toEqual({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'owner@example.com',
    });
  });

  it('requireSession throws AppError(unauthenticated) when signed out', async () => {
    getSessionMock.mockResolvedValue(null);

    await expect(requireSession(new Headers())).rejects.toMatchObject({
      code: 'unauthenticated',
      status: 401,
    });
    await expect(requireSession(new Headers())).rejects.toBeInstanceOf(AppError);
  });
});
