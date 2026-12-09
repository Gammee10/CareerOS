import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { SignOutButton } from '@/app/due/sign-out-button';
import { getSession } from '@/lib/session';
import { list } from '@/modules/ledger';

import { AddApplicationForm } from './add-application-form';

export const dynamic = 'force-dynamic';

function parsePageParam(raw: string | undefined): number {
  if (!raw) return 1;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) return 1;
  return parsed;
}

export default async function ApplicationsPage({
  searchParams,
}: {
  searchParams?: Promise<{ page?: string }>;
} = {}) {
  const session = await getSession(await headers());
  if (!session) {
    redirect('/');
  }

  const params = searchParams ? await searchParams : undefined;
  const page = parsePageParam(params?.page);
  const result = await list(session.userId, { page });
  const totalPages = Math.max(1, Math.ceil(result.totalCount / result.pageSize));
  if (result.totalCount > 0 && page > totalPages) {
    redirect(`/applications?page=${totalPages}`);
  }

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '3rem', lineHeight: 1.6 }}>
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          maxWidth: '48rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '1.25rem' }}>
          <h1>Applications</h1>
          <nav aria-label="Primary" style={{ display: 'flex', gap: '1rem' }}>
            <Link href="/due">Due</Link>
          </nav>
        </div>
        <SignOutButton />
      </header>

      <AddApplicationForm />

      <section aria-labelledby="app-list-heading" style={{ marginTop: '2rem', maxWidth: '48rem' }}>
        <h2 id="app-list-heading" style={{ fontSize: '1.1rem', marginBottom: '0.75rem' }}>
          Recorded ({result.totalCount})
        </h2>

        {result.items.length === 0 ? (
          <p>{result.totalCount > 0 ? 'No applications on this page.' : 'No applications yet'}</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {result.items.map((app) => (
              <li
                key={app.id}
                style={{
                  padding: '0.75rem 0',
                  borderBottom: '1px solid #e5e7eb',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '1rem',
                }}
              >
                <div>
                  <strong>{app.company}</strong>
                  {app.role ? <span> — {app.role}</span> : null}
                </div>
                <div style={{ display: 'flex', gap: '1rem', color: '#4b5563' }}>
                  <span>{app.stage}</span>
                  <span>
                    {app.appliedAt ? app.appliedAt.toISOString().slice(0, 10) : 'No date'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}

        {(result.hasPreviousPage || result.hasNextPage) && (
          <nav
            aria-label="Pagination"
            style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginTop: '1rem' }}
          >
            {result.hasPreviousPage && (
              <Link href={`/applications?page=${result.page - 1}`}>Previous</Link>
            )}
            <span>
              Page {result.page} of {totalPages}
            </span>
            {result.hasNextPage && <Link href={`/applications?page=${result.page + 1}`}>Next</Link>}
          </nav>
        )}
      </section>
    </main>
  );
}
