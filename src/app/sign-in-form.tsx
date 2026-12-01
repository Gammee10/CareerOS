'use client';

import { useState, type FormEvent } from 'react';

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
    <form onSubmit={(e) => void handleSubmit(e)} style={{ maxWidth: '24rem', marginTop: '1.5rem' }}>
      <label htmlFor="email" style={{ display: 'block', marginBottom: '0.5rem' }}>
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
        style={{
          display: 'block',
          width: '100%',
          padding: '0.5rem 0.75rem',
          marginBottom: '0.75rem',
          border: '1px solid #ccc',
          borderRadius: '4px',
        }}
      />
      <button
        type="submit"
        disabled={state.status === 'submitting'}
        style={{ padding: '0.5rem 1rem', cursor: 'pointer' }}
      >
        {state.status === 'submitting' ? 'Sending…' : 'Send sign-in link'}
      </button>

      {state.status === 'sent' && (
        <p role="status" style={{ marginTop: '1rem' }}>
          Check your email for a sign-in link.
        </p>
      )}

      {state.status === 'error' && (
        <p role="alert" style={{ marginTop: '1rem', color: '#b00020' }}>
          {state.message}
        </p>
      )}
    </form>
  );
}
