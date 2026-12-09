import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

class RedirectSignal extends Error {
  readonly location: string;
  constructor(location: string) {
    super(`NEXT_REDIRECT:${location}`);
    this.location = location;
  }
}

const { getSessionMock, listMock, withOwnerMock, optionalImapUserMock, redirectMock } = vi.hoisted(
  () => ({
    getSessionMock: vi.fn(),
    listMock: vi.fn(),
    withOwnerMock: vi.fn(),
    optionalImapUserMock: vi.fn(),
    redirectMock: vi.fn((url: string) => {
      throw new RedirectSignal(url);
    }),
  }),
);

vi.mock('next/headers', () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

vi.mock('next/navigation', () => ({
  redirect: redirectMock,
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock('@/lib/session', () => ({
  getSession: getSessionMock,
}));

vi.mock('@/lib/db', () => ({
  withOwner: withOwnerMock,
}));

vi.mock('@/lib/env', () => ({
  optionalImapUser: optionalImapUserMock,
}));

vi.mock('@/modules/ledger', () => ({
  list: listMock,
}));

import ApplicationsPage from './page';

describe('ApplicationsPage (/applications)', () => {
  const ownerId = '11111111-1111-4111-8111-111111111111';

  beforeEach(() => {
    vi.clearAllMocks();
    withOwnerMock.mockResolvedValue({ plusCode: 'code1234abcd' });
    optionalImapUserMock.mockReturnValue('careeros.inbox@gmail.com');
  });

  it('redirects to / when signed out without querying ledger', async () => {
    getSessionMock.mockResolvedValue(null);

    await expect(ApplicationsPage()).rejects.toMatchObject({ location: '/' });
    expect(redirectMock).toHaveBeenCalledWith('/');
    expect(listMock).not.toHaveBeenCalled();
  });

  it('renders the manual add form and empty state when signed in with no rows', async () => {
    getSessionMock.mockResolvedValue({ userId: ownerId, email: 'owner@example.com' });
    listMock.mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 50,
      totalCount: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    });

    const element = await ApplicationsPage();
    const html = renderToStaticMarkup(element);

    expect(html).toContain('Save application');
    expect(html).toContain('No applications yet');
    expect(html).toContain('href="/due"');
  });

  it('renders listed applications with applied stage, no date, and pagination controls', async () => {
    getSessionMock.mockResolvedValue({ userId: ownerId, email: 'owner@example.com' });
    listMock.mockResolvedValue({
      items: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          ownerId,
          company: 'Acme Corp',
          role: 'Backend Engineer',
          stage: 'applied',
          source: 'manual',
          dedupeKey: 'acme corp|backend engineer',
          appliedAt: null,
          lastActivityAt: new Date('2026-12-09T10:00:00.000Z'),
          createdAt: new Date('2026-12-09T10:00:00.000Z'),
          updatedAt: new Date('2026-12-09T10:00:00.000Z'),
        },
      ],
      page: 1,
      pageSize: 50,
      totalCount: 105,
      hasNextPage: true,
      hasPreviousPage: false,
    });

    const element = await ApplicationsPage({ searchParams: Promise.resolve({ page: '1' }) });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('Acme Corp');
    expect(html).toContain('Backend Engineer');
    expect(html).toContain('applied');
    expect(html).toContain('manual');
    expect(html).toContain('No date');
    expect(html).toContain('careeros.inbox+code1234abcd@gmail.com');
    expect(html).toContain('href="/applications?page=2"');
  });

  it('redirects to the last valid page when page exceeds totalPages', async () => {
    getSessionMock.mockResolvedValue({ userId: ownerId, email: 'owner@example.com' });
    listMock.mockResolvedValue({
      items: [],
      page: 999,
      pageSize: 50,
      totalCount: 105,
      hasNextPage: false,
      hasPreviousPage: true,
    });

    await expect(
      ApplicationsPage({ searchParams: Promise.resolve({ page: '999' }) }),
    ).rejects.toMatchObject({ location: '/applications?page=3' });
    expect(redirectMock).toHaveBeenCalledWith('/applications?page=3');
  });
});
