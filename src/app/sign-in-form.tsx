'use client';

import { useState, type FormEvent } from 'react';

import { inputStyles, labelStyles, primaryButtonStyles } from '@/components/ui';

type FormState =
  | { status: 'idle' }
  | { status: 'submitting' }
  | { status: 'sent' }
  | { status: 'error'; message: string };

export function SignInForm() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<FormState>({ status: 'idle' });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setState({ status: 'error', message: 'Enter your email address.' });
      return;
    }

    setState({ status: 'submitting' });
    try {
      const response = await fetch('/api/auth/sign-in/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmed,
          callbackURL: '/due',
          errorCallbackURL: '/',
        }),
      });

      if (response.status >= 500) {
        setState({
          status: 'error',
          message: 'Could not send sign-in link right now. Please try again.',
        });
        return;
      }

      if (response.status === 400) {
        setState({ status: 'error', message: 'Enter a valid email address.' });
        return;
      }

      if (response.status === 429) {
        setState({
          status: 'error',
          message: 'Too many sign-in requests. Please wait a minute and try again.',
        });
        return;
      }

      // Always show the same confirmation message so the form never leaks account existence.
      setState({ status: 'sent' });
    } catch {
      setState({
        status: 'error',
        message: 'Could not reach the server. Please try again.',
      });
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
      <div>
        <label htmlFor="email" className={labelStyles}>
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className={inputStyles}
        />
      </div>

      <button
        type="submit"
        disabled={state.status === 'submitting'}
        className={`${primaryButtonStyles} w-full`}
      >
        {state.status === 'submitting' ? 'Sending…' : 'Send sign-in link'}
      </button>

      {state.status === 'sent' && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
        >
          Check your email for a sign-in link.
        </p>
      )}

      {state.status === 'error' && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
