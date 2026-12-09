import { z } from 'zod';

function normalizePart(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Normalize company and role into the deterministic `company|role` dedupe key. */
export function normalizeDedupeKey(company: string, role: string | null): string {
  return `${normalizePart(company)}|${role ? normalizePart(role) : ''}`;
}

export const createApplicationInputSchema = z.object({
  company: z
    .string()
    .trim()
    .min(1, 'Company is required.')
    .max(200, 'Company must be 200 characters or fewer.'),
  role: z
    .string()
    .trim()
    .min(1, 'Role is required.')
    .max(200, 'Role must be 200 characters or fewer.'),
  confirmDuplicate: z.boolean().optional().default(false),
});

export type CreateApplicationInput = z.input<typeof createApplicationInputSchema>;
export type ParsedCreateApplicationInput = z.output<typeof createApplicationInputSchema>;
