import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { AppShell } from '@/components/app-shell';
import { StageBadge } from '@/components/stage-badge';
import { cardStyles, secondaryButtonStyles } from '@/components/ui';
import { getSession } from '@/lib/session';
import { list } from '@/modules/ledger';
import { parsePageParam } from '@/modules/ledger/pagination';

import { AddApplicationForm } from './add-application-form';

export const dynamic = 'force-dynamic';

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
  const page = parsePageParam(params?.page) ?? 1;
  const result = await list(session.userId, { page });
  const totalPages = Math.max(1, Math.ceil(result.totalCount / result.pageSize));
  if (result.totalCount > 0 && page > totalPages) {
    redirect(`/applications?page=${totalPages}`);
  }

  return (
    <AppShell
      activeTab="applications"
      title="Applications"
      description="Your job-search ledger across manual entries and forwarded emails."
    >
      <div className="grid items-start gap-8 lg:grid-cols-[22rem_1fr]">
        <div className="lg:sticky lg:top-20">
          <AddApplicationForm />
        </div>

        <section aria-labelledby="app-list-heading" className={`${cardStyles} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <h2 id="app-list-heading" className="text-base font-semibold text-slate-900">
              Recorded
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {result.totalCount}
            </span>
          </div>

          {result.items.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-900">
                {result.totalCount > 0 ? 'No applications on this page.' : 'No applications yet'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {result.totalCount > 0
                  ? 'Use the pagination links to return to an earlier page.'
                  : 'Use the form to add your first role.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {result.items.map((app) => (
                <li
                  key={app.id}
                  className="flex flex-col gap-2 px-6 py-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{app.company}</p>
                    {app.role ? (
                      <p className="truncate text-sm text-slate-600">{app.role}</p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <StageBadge stage={app.stage} />
                    <span className="text-xs text-slate-500">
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
              className="flex items-center justify-between border-t border-slate-200 bg-slate-50/60 px-6 py-3"
            >
              <div>
                {result.hasPreviousPage ? (
                  <Link
                    href={`/applications?page=${result.page - 1}`}
                    className={secondaryButtonStyles}
                  >
                    Previous
                  </Link>
                ) : (
                  <span className="text-xs text-slate-400">Start of list</span>
                )}
              </div>

              <span className="text-xs font-medium text-slate-600">
                Page {result.page} of {totalPages}
              </span>

              <div>
                {result.hasNextPage ? (
                  <Link
                    href={`/applications?page=${result.page + 1}`}
                    className={secondaryButtonStyles}
                  >
                    Next
                  </Link>
                ) : (
                  <span className="text-xs text-slate-400">End of list</span>
                )}
              </div>
            </nav>
          )}
        </section>
      </div>
    </AppShell>
  );
}
