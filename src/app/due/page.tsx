import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { AppShell } from '@/components/app-shell';
import { primaryButtonStyles } from '@/components/ui';
import { withOwner } from '@/lib/db';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function DuePage() {
  const session = await getSession(await headers());
  if (!session) {
    redirect('/');
  }

  await withOwner(session.userId, async (tx) => {
    const rows = await tx<{ timezone: string }[]>`
      select timezone from public.profiles where id = ${session.userId}::uuid limit 1
    `;
    return rows[0] ?? null;
  });

  return (
    <AppShell
      activeTab="due"
      title="Due"
      description="Follow-ups and deadlines coming up in the next 7 days."
    >
      <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-xs">
        <div
          aria-hidden="true"
          className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            className="h-5 w-5"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
            />
          </svg>
        </div>
        <h2 className="text-base font-medium text-slate-900">Nothing due yet</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
          Add an application manually now, or check your tracked roles while automatic reminders and
          forwarded emails arrive in upcoming slices.
        </p>
        <div className="mt-6">
          <Link href="/applications" className={primaryButtonStyles}>
            View applications
          </Link>
        </div>
      </section>
    </AppShell>
  );
}
