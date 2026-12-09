'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

type FormState =
  | { status: 'idle' }
  | { status: 'submitting' }
  | { status: 'duplicate_warning'; message: string }
  | { status: 'error'; message: string };

interface ErrorBody {
  error?: { code?: string; message?: string };
}

export function AddApplicationForm() {
  const router = useRouter();
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [state, setState] = useState<FormState>({ status: 'idle' });

  const hasEmptyField = company.trim().length === 0 || role.trim().length === 0;

  async function submitApplication(confirmDuplicate: boolean) {
    if (hasEmptyField) return;
    setState({ status: 'submitting' });

    try {
      const response = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company: company.trim(),
          role: role.trim(),
          confirmDuplicate,
        }),
      });

      if (response.status === 409) {
        const body = (await response.json()) as ErrorBody;
        setState({
          status: 'duplicate_warning',
          message:
            body.error?.message ??
            'An application for this company and role already exists. Confirm to add anyway.',
        });
        return;
      }

      if (!response.ok) {
        const body = (await response.json()) as ErrorBody;
        setState({
          status: 'error',
          message: body.error?.message ?? 'Could not save application.',
        });
        return;
      }

      setCompany('');
      setRole('');
      setState({ status: 'idle' });
      router.refresh();
    } catch {
      setState({ status: 'error', message: 'Could not reach the server. Please try again.' });
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitApplication(false);
  }

  return (
    <section aria-labelledby="add-app-heading" style={{ marginTop: '1.5rem', maxWidth: '28rem' }}>
      <h2 id="add-app-heading" style={{ fontSize: '1.1rem', marginBottom: '0.75rem' }}>
        Add application
      </h2>
      <form onSubmit={handleSubmit}>
        <label htmlFor="company" style={{ display: 'block', marginBottom: '0.25rem' }}>
          Company
        </label>
        <input
          id="company"
          name="company"
          type="text"
          required
          maxLength={200}
          value={company}
          onChange={(e) => {
            setCompany(e.target.value);
            if (state.status !== 'idle') setState({ status: 'idle' });
          }}
          placeholder="Acme Corp"
          style={{
            display: 'block',
            width: '100%',
            padding: '0.5rem 0.75rem',
            marginBottom: '0.75rem',
            border: '1px solid #ccc',
            borderRadius: '4px',
          }}
        />

        <label htmlFor="role" style={{ display: 'block', marginBottom: '0.25rem' }}>
          Role
        </label>
        <input
          id="role"
          name="role"
          type="text"
          required
          maxLength={200}
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            if (state.status !== 'idle') setState({ status: 'idle' });
          }}
          placeholder="Backend Engineer"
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
          disabled={hasEmptyField || state.status === 'submitting'}
          style={{ padding: '0.5rem 1rem', cursor: 'pointer' }}
        >
          {state.status === 'submitting' ? 'Saving…' : 'Save application'}
        </button>

        {state.status === 'duplicate_warning' && (
          <div
            role="status"
            style={{
              marginTop: '1rem',
              padding: '0.75rem',
              border: '1px solid #d97706',
              borderRadius: '4px',
            }}
          >
            <p style={{ margin: '0 0 0.5rem' }}>{state.message}</p>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => void submitApplication(true)}
                style={{ padding: '0.4rem 0.85rem', cursor: 'pointer' }}
              >
                Save anyway
              </button>
              <button
                type="button"
                onClick={() => setState({ status: 'idle' })}
                style={{ padding: '0.4rem 0.85rem', cursor: 'pointer' }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {state.status === 'error' && (
          <p role="alert" style={{ marginTop: '1rem', color: '#b00020' }}>
            {state.message}
          </p>
        )}
      </form>
    </section>
  );
}
