import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

class RedirectSignal extends Error {
  readonly location: string;
  constructor(location: string) {
    super(`NEXT_REDIRECT:${location}`);
    this.location = location;
  }
}

const { getSessionMock, withOwnerMock, redirectMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  withOwnerMock: vi.fn(),
  redirectMock: vi.fn((url: string) => {
    throw new RedirectSignal(url);
  }),
}));

vi.mock('next/headers', () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

vi.mock('next/navigation', () => ({
  redirect: redirectMock,
}));

vi.mock('@/lib/session', () => ({
  getSession: getSessionMock,
}));

vi.mock('@/lib/db', () => ({
  withOwner: withOwnerMock,
}));

import DuePage from './page';

describe('DuePage (/due)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects to / when signed out and never queries the database', async () => {
    getSessionMock.mockResolvedValue(null);

    await expect(DuePage()).rejects.toMatchObject({ location: '/' });
    expect(redirectMock).toHaveBeenCalledWith('/');
    expect(withOwnerMock).not.toHaveBeenCalled();
  });

  it('scopes the query to the signed-in owner and renders "Nothing due yet"', async () => {
    const ownerId = '11111111-1111-4111-8111-111111111111';
    getSessionMock.mockResolvedValue({ userId: ownerId, email: 'owner@example.com' });
    withOwnerMock.mockResolvedValue({ timezone: 'Africa/Nairobi' });

    const element = await DuePage();
    const html = renderToStaticMarkup(element);

    expect(withOwnerMock).toHaveBeenCalledWith(ownerId, expect.any(Function));
    expect(html).toContain('Nothing due yet');
    expect(html).toContain('Sign out');
  });
});
