import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { withOwner } from '@/lib/db';
import { getSession } from '@/lib/session';

import { SignOutButton } from './sign-out-button';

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
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '3rem', lineHeight: 1.6 }}>
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          maxWidth: '40rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '1.25rem' }}>
          <h1>Due</h1>
          <nav aria-label="Primary" style={{ display: 'flex', gap: '1rem' }}>
            <Link href="/applications">Applications</Link>
          </nav>
        </div>
        <SignOutButton />
      </header>
      <p style={{ marginTop: '1.5rem' }}>Nothing due yet</p>
    </main>
  );
}
