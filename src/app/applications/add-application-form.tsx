'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import {
  cardStyles,
  inputStyles,
  labelStyles,
  primaryButtonStyles,
  secondaryButtonStyles,
} from '@/components/ui';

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
    <section aria-labelledby="add-app-heading" className={`${cardStyles} p-6`}>
      <h2 id="add-app-heading" className="text-base font-semibold text-slate-900">
        Add application
      </h2>
      <p className="mt-1 text-xs text-slate-500">
        Record an application that didn&apos;t arrive via email. Saved as applied with no date.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="company" className={labelStyles}>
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
            className={inputStyles}
          />
        </div>

        <div>
          <label htmlFor="role" className={labelStyles}>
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
            className={inputStyles}
          />
        </div>

        <button
          type="submit"
          disabled={hasEmptyField || state.status === 'submitting'}
          className={`${primaryButtonStyles} w-full`}
        >
          {state.status === 'submitting' ? 'Saving…' : 'Save application'}
        </button>

        {state.status === 'duplicate_warning' && (
          <div
            role="status"
            className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900"
          >
            <p className="leading-snug">{state.message}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void submitApplication(true)}
                className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-amber-700"
              >
                Save anyway
              </button>
              <button
                type="button"
                onClick={() => setState({ status: 'idle' })}
                className={`${secondaryButtonStyles} px-3 py-1.5 text-xs`}
              >
                Cancel
              </button>
            </div>
          </div>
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
    </section>
  );
}
