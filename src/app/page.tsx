import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { cardStyles } from '@/components/ui';
import { getSession } from '@/lib/session';

import { SignInForm } from './sign-in-form';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string }>;
} = {}) {
  const session = await getSession(await headers());
  if (session) {
    redirect('/due');
  }

  const params = searchParams ? await searchParams : undefined;
  const hasAuthError = typeof params?.error === 'string' && params.error.length > 0;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className={`${cardStyles} w-full max-w-md p-8`}>
        <div className="mb-6 flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white">
            C
          </span>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">CareerOS</h1>
        </div>

        <p className="text-sm leading-relaxed text-slate-600">
          Sign in with a magic link to view your due list and track your applications.
        </p>

        {hasAuthError && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
          >
            That sign-in link is invalid or has expired. Request a new one below.
          </p>
        )}

        <SignInForm />
      </div>
    </main>
  );
}
