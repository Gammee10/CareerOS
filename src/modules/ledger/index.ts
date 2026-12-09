import { withOwner } from '@/lib/db';
import { AppError, internalError } from '@/lib/errors';

import {
  createApplicationInputSchema,
  normalizeDedupeKey,
  type CreateApplicationInput,
} from './dedupe';

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;

export type ApplicationStage = 'applied' | 'interviewing' | 'offer' | 'rejected' | 'withdrawn';
export type ApplicationSource = 'manual' | 'email';

export interface ApplicationRecord {
  id: string;
  ownerId: string;
  company: string;
  role: string | null;
  stage: ApplicationStage;
  source: ApplicationSource;
  dedupeKey: string;
  appliedAt: Date | null;
  lastActivityAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListApplicationsResult {
  items: ApplicationRecord[];
  page: number;
  pageSize: number;
  totalCount: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

interface RawApplicationRow {
  id: string;
  ownerId: string;
  company: string;
  role: string | null;
  stage: ApplicationStage;
  source: ApplicationSource;
  dedupeKey: string;
  appliedAt: Date | string | null;
  lastActivityAt: Date | string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function mapApplicationRow(row: RawApplicationRow): ApplicationRecord {
  return {
    id: row.id,
    ownerId: row.ownerId,
    company: row.company,
    role: row.role,
    stage: row.stage,
    source: row.source,
    dedupeKey: row.dedupeKey,
    appliedAt: row.appliedAt === null ? null : toDate(row.appliedAt),
    lastActivityAt: toDate(row.lastActivityAt),
    createdAt: toDate(row.createdAt),
    updatedAt: toDate(row.updatedAt),
  };
}

/**
 * Record a manually added application (`stage = 'applied'`, `applied_at = null`)
 * alongside exactly one `'created'` event in the same RLS-scoped transaction.
 */
export async function create(
  ownerId: string,
  rawInput: CreateApplicationInput,
): Promise<ApplicationRecord> {
  const parsed = createApplicationInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const field = firstIssue?.path.join('.') || undefined;
    throw new AppError('invalid_input', firstIssue?.message ?? 'Invalid application input.', {
      ...(field ? { field } : {}),
    });
  }

  const { company, role, confirmDuplicate } = parsed.data;
  const dedupeKey = normalizeDedupeKey(company, role);

  return withOwner(ownerId, async (tx) => {
    if (!confirmDuplicate) {
      const existing = await tx<{ id: string }[]>`
        select id
        from public.applications
        where owner_id = ${ownerId}::uuid and dedupe_key = ${dedupeKey}
        limit 1
      `;
      if (existing[0]) {
        throw new AppError(
          'conflict',
          'An application for this company and role already exists. Confirm to add anyway.',
        );
      }
    }

    const inserted = await tx<RawApplicationRow[]>`
      insert into public.applications (
        owner_id,
        company,
        role,
        stage,
        source,
        dedupe_key,
        applied_at
      )
      values (
        ${ownerId}::uuid,
        ${company},
        ${role},
        'applied',
        'manual',
        ${dedupeKey},
        ${null}
      )
      returning
        id,
        owner_id as "ownerId",
        company,
        role,
        stage,
        source,
        dedupe_key as "dedupeKey",
        applied_at as "appliedAt",
        last_activity_at as "lastActivityAt",
        created_at as "createdAt",
        updated_at as "updatedAt"
    `;

    const created = inserted[0];
    if (!created) {
      throw internalError('Failed to create application.');
    }

    await tx`
      insert into public.events (owner_id, application_id, type, payload)
      values (
        ${ownerId}::uuid,
        ${created.id}::uuid,
        'created',
        ${JSON.stringify({ source: 'manual', stage: 'applied' })}::jsonb
      )
    `;

    return mapApplicationRow(created);
  });
}

/** List an owner's applications ordered by recent activity, paginated cleanly past 100 rows. */
export async function list(
  ownerId: string,
  options: { page?: number; pageSize?: number } = {},
): Promise<ListApplicationsResult> {
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Math.trunc(options.pageSize ?? DEFAULT_PAGE_SIZE)),
  );
  const page = Math.max(1, Math.trunc(options.page ?? 1));
  const offset = (page - 1) * pageSize;

  return withOwner(ownerId, async (tx) => {
    const countRows = await tx<{ total: number }[]>`
      select count(*)::int as total
      from public.applications
      where owner_id = ${ownerId}::uuid
    `;
    const totalCount = countRows[0]?.total ?? 0;

    const rows = await tx<RawApplicationRow[]>`
      select
        id,
        owner_id as "ownerId",
        company,
        role,
        stage,
        source,
        dedupe_key as "dedupeKey",
        applied_at as "appliedAt",
        last_activity_at as "lastActivityAt",
        created_at as "createdAt",
        updated_at as "updatedAt"
      from public.applications
      where owner_id = ${ownerId}::uuid
      order by last_activity_at desc, id desc
      limit ${pageSize + 1}
      offset ${offset}
    `;

    return {
      items: rows.slice(0, pageSize).map(mapApplicationRow),
      page,
      pageSize,
      totalCount,
      hasNextPage: rows.length > pageSize,
      hasPreviousPage: page > 1,
    };
  });
}
