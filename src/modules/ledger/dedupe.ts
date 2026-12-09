import { z } from 'zod';

function normalizePart(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Normalize company and role into the deterministic `company|role` dedupe key. */
export function normalizeDedupeKey(company: string, role: string | null): string {
  return `${normalizePart(company)}|${role ? normalizePart(role) : ''}`;
}

function trimmedText(label: string) {
  return z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .max(200, `${label} must be 200 characters or fewer.`);
}

export const createApplicationInputSchema = z.object({
  company: trimmedText('Company'),
  role: trimmedText('Role'),
  confirmDuplicate: z.boolean().optional().default(false),
});

export const emailStageSchema = z.enum(['applied', 'interviewing', 'offer', 'rejected']);

export const createEmailApplicationInputSchema = z.object({
  company: trimmedText('Company'),
  role: trimmedText('Role').nullable(),
  stage: emailStageSchema,
  appliedAt: z.date().nullable(),
  inboundId: z.string().uuid('Invalid inbound id.'),
});

export type CreateApplicationInput = z.input<typeof createApplicationInputSchema>;
export type ParsedCreateApplicationInput = z.output<typeof createApplicationInputSchema>;
export type CreateEmailApplicationInput = z.input<typeof createEmailApplicationInputSchema>;
