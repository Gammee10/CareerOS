import { describe, expect, it } from 'vitest';

import { createApplicationInputSchema, normalizeDedupeKey } from './dedupe';

describe('normalizeDedupeKey', () => {
  it('lowercases, trims, and collapses whitespace between company and role', () => {
    expect(normalizeDedupeKey('  Acme   Corp ', ' Backend   Engineer ')).toBe(
      'acme corp|backend engineer',
    );
  });

  it('handles a null role cleanly', () => {
    expect(normalizeDedupeKey('Stripe', null)).toBe('stripe|');
  });
});

describe('createApplicationInputSchema', () => {
  it('trims valid company and role and defaults confirmDuplicate to false', () => {
    const parsed = createApplicationInputSchema.parse({
      company: '  Linear  ',
      role: '  Product Engineer ',
    });

    expect(parsed).toEqual({
      company: 'Linear',
      role: 'Product Engineer',
      confirmDuplicate: false,
    });
  });

  it('rejects an empty or whitespace-only company or role', () => {
    expect(createApplicationInputSchema.safeParse({ company: '   ', role: 'SWE' }).success).toBe(
      false,
    );
    expect(createApplicationInputSchema.safeParse({ company: 'Linear', role: '   ' }).success).toBe(
      false,
    );
  });

  it('rejects overly long company or role strings', () => {
    expect(
      createApplicationInputSchema.safeParse({ company: 'a'.repeat(201), role: 'SWE' }).success,
    ).toBe(false);
    expect(
      createApplicationInputSchema.safeParse({ company: 'Acme', role: 'b'.repeat(201) }).success,
    ).toBe(false);
  });
});
