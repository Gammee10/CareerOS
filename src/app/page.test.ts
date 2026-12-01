import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

class RedirectSignal extends Error {
  readonly location: string;
  constructor(location: string) {
    super(`NEXT_REDIRECT:${location}`);
    this.location = location;
  }
}

const { getSessionMock, redirectMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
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

import HomePage from './page';

describe('HomePage (/)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the sign-in form and no application data when signed out', async () => {
    getSessionMock.mockResolvedValue(null);

    const element = await HomePage();
    const html = renderToStaticMarkup(element);

    expect(html).toContain('type="email"');
    expect(html).toContain('Send sign-in link');
    expect(html).not.toContain('Nothing due yet');
  });

  it('redirects to /due when already signed in', async () => {
    getSessionMock.mockResolvedValue({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'owner@example.com',
    });

    await expect(HomePage()).rejects.toMatchObject({ location: '/due' });
    expect(redirectMock).toHaveBeenCalledWith('/due');
  });

  it('shows a generic error message when redirected with an invalid or expired link error', async () => {
    getSessionMock.mockResolvedValue(null);

    const element = await HomePage({ searchParams: Promise.resolve({ error: 'INVALID_TOKEN' }) });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('invalid or has expired');
    expect(html).not.toContain('new_user_signup_disabled');
  });
});
