'use client';

import { useState } from 'react';

import { secondaryButtonStyles } from '@/components/ui';

export function SignOutButton() {
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch('/api/auth/sign-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
    } finally {
      window.location.assign('/');
    }
  }

  return (
    <button
      type="button"
      disabled={signingOut}
      onClick={() => void handleSignOut()}
      className={secondaryButtonStyles}
    >
      {signingOut ? 'Signing out…' : 'Sign out'}
    </button>
  );
}
