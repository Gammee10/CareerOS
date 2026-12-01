import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { getSession } from '@/lib/session';

import { SignInForm } from './sign-in-form';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getSession(await headers());
  if (session) {
    redirect('/due');
  }

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '3rem', lineHeight: 1.6 }}>
      <h1>CareerOS</h1>
      <p>Sign in with a magic link to view your due list.</p>
      <SignInForm />
    </main>
  );
}
