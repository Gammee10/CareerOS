import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { AppShell } from '@/components/app-shell';
import { StageBadge } from '@/components/stage-badge';
import { cardStyles, secondaryButtonStyles } from '@/components/ui';
import { withOwner } from '@/lib/db';
import { optionalImapUser } from '@/lib/env';
import { getSession } from '@/lib/session';
import { list } from '@/modules/ledger';
import { parsePageParam } from '@/modules/ledger/pagination';

import { AddApplicationForm } from './add-application-form';

export const dynamic = 'force-dynamic';

function buildForwardingAddress(plusCode: string | null): string | null {
  const imapUser = optionalImapUser();
  if (!plusCode || !imapUser) return null;
  const atIndex = imapUser.indexOf('@');
  if (atIndex <= 0) return null;
  return `${imapUser.slice(0, atIndex)}+${plusCode}${imapUser.slice(atIndex)}`;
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
  const page = parsePageParam(params?.page) ?? 1;

  const [result, profile] = await Promise.all([
    list(session.userId, { page }),
    withOwner(session.userId, async (tx) => {
      const rows = await tx<{ plusCode: string }[]>`
        select plus_code as "plusCode"
        from public.profiles
        where id = ${session.userId}::uuid
        limit 1
      `;
      return rows[0] ?? null;
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(result.totalCount / result.pageSize));
  if (result.totalCount > 0 && page > totalPages) {
    redirect(`/applications?page=${totalPages}`);
  }

  const plusCode = profile?.plusCode ?? null;
  const forwardingAddress = buildForwardingAddress(plusCode);

  return (
    <AppShell
      activeTab="applications"
      title="Applications"
      description="Your job-search ledger across manual entries and forwarded emails."
    >
      <div className="grid items-start gap-8 lg:grid-cols-[22rem_1fr]">
        <div className="space-y-6 lg:sticky lg:top-20">
          <AddApplicationForm />

          {(forwardingAddress || plusCode) && (
            <section aria-labelledby="forwarding-heading" className={`${cardStyles} p-5`}>
              <h2 id="forwarding-heading" className="text-sm font-semibold text-slate-900">
                Forward application emails
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Forward ATS confirmations (Greenhouse, Lever, LinkedIn) to track them automatically.
              </p>
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs break-all text-slate-800">
                {forwardingAddress ?? `Code: ${plusCode}`}
              </div>
            </section>
          )}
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
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-600">
                      {app.source}
                    </span>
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
