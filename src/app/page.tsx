import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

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
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '3rem', lineHeight: 1.6 }}>
      <h1>CareerOS</h1>
      <p>Sign in with a magic link to view your due list.</p>
      {hasAuthError && (
        <p role="alert" style={{ color: '#b00020', marginTop: '1rem' }}>
          That sign-in link is invalid or has expired. Request a new one below.
        </p>
      )}
      <SignInForm />
    </main>
  );
}
