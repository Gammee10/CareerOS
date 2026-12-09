import { createHash, timingSafeEqual } from 'node:crypto';

import { AppError, internalError } from '@/lib/errors';
import { ingestEnv } from '@/lib/env';
import { logError } from '@/lib/log';
import { ingest } from '@/modules/intake';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function hasValidBearerSecret(authorization: string | null, expectedSecret: string): boolean {
  if (!authorization) return false;
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  const supplied = match?.[1]?.trim();
  if (!supplied) return false;

  const suppliedDigest = createHash('sha256').update(supplied).digest();
  const expectedDigest = createHash('sha256').update(expectedSecret).digest();
  return timingSafeEqual(suppliedDigest, expectedDigest);
}

/**
 * Scheduled ingestion trigger guarded by `CRON_SECRET` bearer authentication.
 * Returns only PII-free aggregate counts (D7 B2).
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const { cronSecret } = ingestEnv();
    if (!hasValidBearerSecret(request.headers.get('authorization'), cronSecret)) {
      const err = new AppError('unauthenticated', 'Valid bearer token required.');
      return Response.json(err.toPayload(), { status: err.status });
    }

    const summary = await ingest();
    return Response.json(summary, { status: 200 });
  } catch (cause) {
    if (cause instanceof AppError) {
      return Response.json(cause.toPayload(), { status: cause.status });
    }
    const err = internalError();
    logError('ingest_route_failed', cause, { code: err.code });
    return Response.json(err.toPayload(), { status: err.status });
  }
}
