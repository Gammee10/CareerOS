import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { AppShell } from './app-shell';
import { StageBadge } from './stage-badge';

describe('shared UI components', () => {
  it('renders AppShell navigation with active tab marked current and sign-out control', () => {
    const html = renderToStaticMarkup(
      createElement(AppShell, {
        activeTab: 'applications',
        title: 'Applications',
        description: 'All tracked roles',
        children: createElement('p', null, 'Body'),
      }),
    );

    expect(html).toContain('CareerOS');
    expect(html).toContain('href="/due"');
    expect(html).toContain('href="/applications"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('Sign out');
  });

  it('renders StageBadge with lowercase stage label', () => {
    const html = renderToStaticMarkup(createElement(StageBadge, { stage: 'interviewing' }));
    expect(html).toContain('interviewing');
  });
});
