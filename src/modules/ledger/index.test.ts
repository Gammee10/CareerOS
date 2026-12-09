import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/lib/errors';

const { withOwnerMock } = vi.hoisted(() => ({
  withOwnerMock: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  withOwner: withOwnerMock,
}));

import { create, createFromEmail, DEFAULT_PAGE_SIZE, list } from './index';

describe('ledger module', () => {
  const ownerId = '11111111-1111-4111-8111-111111111111';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates an application with stage applied, no date, and exactly one created event in one transaction', async () => {
    const queries: string[] = [];
    const createdRow = {
      id: '22222222-2222-4222-8222-222222222222',
      ownerId,
      company: 'Acme',
      role: 'Backend Engineer',
      stage: 'applied',
      source: 'manual',
      dedupeKey: 'acme|backend engineer',
      appliedAt: null,
      lastActivityAt: new Date('2026-12-09T10:00:00.000Z'),
      createdAt: new Date('2026-12-09T10:00:00.000Z'),
      updatedAt: new Date('2026-12-09T10:00:00.000Z'),
    };

    const txMock = vi.fn((strings: TemplateStringsArray) => {
      const sql = strings.join(' ').trim();
      queries.push(sql);
      if (sql.includes('from public.applications')) {
        return Promise.resolve([]);
      }
      if (sql.includes('insert into public.applications')) {
        return Promise.resolve([createdRow]);
      }
      if (sql.includes('insert into public.events')) {
        return Promise.resolve([{ id: '1' }]);
      }
      return Promise.resolve([]);
    });

    withOwnerMock.mockImplementation(async (_id: string, fn: (tx: unknown) => Promise<unknown>) =>
      fn(txMock),
    );

    const result = await create(ownerId, { company: 'Acme', role: 'Backend Engineer' });

    expect(withOwnerMock).toHaveBeenCalledTimes(1);
    expect(withOwnerMock).toHaveBeenCalledWith(ownerId, expect.any(Function));
    expect(result.stage).toBe('applied');
    expect(result.appliedAt).toBeNull();
    expect(queries.filter((q) => q.includes('insert into public.applications'))).toHaveLength(1);
    expect(queries.filter((q) => q.includes('insert into public.events'))).toHaveLength(1);
  });

  it('rejects empty fields without opening a transaction', async () => {
    await expect(create(ownerId, { company: '  ', role: 'SWE' })).rejects.toMatchObject({
      code: 'invalid_input',
      status: 400,
    });
    expect(withOwnerMock).not.toHaveBeenCalled();
  });

  it('throws conflict warning when matching company+role exists unless confirmDuplicate is true', async () => {
    const txMock = vi.fn((strings: TemplateStringsArray) => {
      const sql = strings.join(' ').trim();
      if (sql.includes('from public.applications')) {
        return Promise.resolve([{ id: 'existing-id' }]);
      }
      return Promise.resolve([]);
    });

    withOwnerMock.mockImplementation(async (_id: string, fn: (tx: unknown) => Promise<unknown>) =>
      fn(txMock),
    );

    await expect(create(ownerId, { company: 'Acme', role: 'SWE' })).rejects.toBeInstanceOf(
      AppError,
    );
    await expect(create(ownerId, { company: 'Acme', role: 'SWE' })).rejects.toMatchObject({
      code: 'conflict',
      status: 409,
    });
    expect(txMock).toHaveBeenCalledTimes(2);
  });

  it('allows creating a second application when confirmDuplicate is true', async () => {
    const createdRow = {
      id: '33333333-3333-4333-8333-333333333333',
      ownerId,
      company: 'Acme',
      role: 'SWE',
      stage: 'applied',
      source: 'manual',
      dedupeKey: 'acme|swe',
      appliedAt: null,
      lastActivityAt: new Date('2026-12-09T10:00:00.000Z'),
      createdAt: new Date('2026-12-09T10:00:00.000Z'),
      updatedAt: new Date('2026-12-09T10:00:00.000Z'),
    };

    const txMock = vi.fn((strings: TemplateStringsArray) => {
      const sql = strings.join(' ').trim();
      if (sql.includes('insert into public.applications')) {
        return Promise.resolve([createdRow]);
      }
      return Promise.resolve([{ id: '2' }]);
    });

    withOwnerMock.mockImplementation(async (_id: string, fn: (tx: unknown) => Promise<unknown>) =>
      fn(txMock),
    );

    const result = await create(ownerId, {
      company: 'Acme',
      role: 'SWE',
      confirmDuplicate: true,
    });

    expect(result.id).toBe('33333333-3333-4333-8333-333333333333');
  });

  it('paginates applications past page size cleanly', async () => {
    const fakeRows = Array.from({ length: DEFAULT_PAGE_SIZE + 1 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      ownerId,
      company: `Company ${i}`,
      role: 'Engineer',
      stage: 'applied',
      source: 'manual',
      dedupeKey: `company ${i}|engineer`,
      appliedAt: null,
      lastActivityAt: new Date('2026-12-09T10:00:00.000Z'),
      createdAt: new Date('2026-12-09T10:00:00.000Z'),
      updatedAt: new Date('2026-12-09T10:00:00.000Z'),
    }));

    const txMock = vi.fn((strings: TemplateStringsArray) => {
      const sql = strings.join(' ').trim();
      if (sql.includes('count(*)')) {
        return Promise.resolve([{ total: 105 }]);
      }
      return Promise.resolve(fakeRows);
    });

    withOwnerMock.mockImplementation(async (_id: string, fn: (tx: unknown) => Promise<unknown>) =>
      fn(txMock),
    );

    const page1 = await list(ownerId, { page: 1 });

    expect(page1.items).toHaveLength(DEFAULT_PAGE_SIZE);
    expect(page1.page).toBe(1);
    expect(page1.totalCount).toBe(105);
    expect(page1.hasNextPage).toBe(true);
    expect(page1.hasPreviousPage).toBe(false);
  });

  it('creates an email-sourced application and event inside caller tx, or returns duplicate on conflict', async () => {
    const queries: string[] = [];
    const createdRow = {
      id: '44444444-4444-4444-8444-444444444444',
      ownerId,
      company: 'Northbeam',
      role: 'Backend Engineer',
      stage: 'applied',
      source: 'email',
      dedupeKey: 'northbeam|backend engineer',
      appliedAt: new Date('2026-12-09T10:00:00.000Z'),
      lastActivityAt: new Date('2026-12-09T10:00:00.000Z'),
      createdAt: new Date('2026-12-09T10:00:00.000Z'),
      updatedAt: new Date('2026-12-09T10:00:00.000Z'),
    };

    const txMock = vi.fn((strings: TemplateStringsArray) => {
      const sql = strings.join(' ').trim();
      queries.push(sql);
      if (sql.includes('insert into public.applications')) {
        return Promise.resolve([createdRow]);
      }
      return Promise.resolve([{ id: '1' }]);
    });

    const created = await createFromEmail(
      ownerId,
      {
        company: 'Northbeam',
        role: 'Backend Engineer',
        stage: 'applied',
        appliedAt: new Date('2026-12-09T10:00:00.000Z'),
        inboundId: '55555555-5555-4555-8555-555555555555',
      },
      txMock as never,
    );

    expect(withOwnerMock).not.toHaveBeenCalled();
    expect(created.status).toBe('created');
    expect(queries.some((q) => q.includes('on conflict'))).toBe(true);
    expect(queries.filter((q) => q.includes('insert into public.events'))).toHaveLength(1);

    const conflictQueries: string[] = [];
    const conflictTx = vi.fn((strings: TemplateStringsArray) => {
      conflictQueries.push(strings.join(' ').trim());
      return Promise.resolve([]);
    });

    const dup = await createFromEmail(
      ownerId,
      {
        company: 'Northbeam',
        role: 'Backend Engineer',
        stage: 'applied',
        appliedAt: null,
        inboundId: '66666666-6666-4666-8666-666666666666',
      },
      conflictTx as never,
    );

    expect(dup).toEqual({ status: 'duplicate' });
    expect(conflictQueries.some((q) => q.includes('insert into public.events'))).toBe(false);
  });
});
