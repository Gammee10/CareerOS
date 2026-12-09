import Link from 'next/link';
import type { ReactNode } from 'react';

import { SignOutButton } from '@/app/due/sign-out-button';

interface AppShellProps {
  activeTab: 'due' | 'applications';
  title: string;
  description?: string;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: AppShellProps['activeTab']; href: string; label: string }> = [
  { id: 'due', href: '/due', label: 'Due' },
  { id: 'applications', href: '/applications', label: 'Applications' },
];

/** Shared authenticated application chrome with navigation, page heading, and sign-out control. */
export function AppShell({ activeTab, title, description, children }: AppShellProps) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/due"
              className="flex items-center gap-2 text-sm font-semibold tracking-tight text-slate-900"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
                C
              </span>
              <span>CareerOS</span>
            </Link>

            <nav aria-label="Primary" className="flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = item.id === activeTab;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={
                      isActive
                        ? 'rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-900'
                        : 'rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100/70 hover:text-slate-900'
                    }
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <SignOutButton />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
        </div>
        {children}
      </main>
    </div>
  );
}
