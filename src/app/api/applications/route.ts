import { AppError, internalError } from '@/lib/errors';
import { logError } from '@/lib/log';
import { requireSession } from '@/lib/session';
import { create, list } from '@/modules/ledger';
import type { CreateApplicationInput } from '@/modules/ledger/dedupe';

export const dynamic = 'force-dynamic';

function parsePageParam(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) return undefined;
  return parsed;
}

function errorResponse(eventName: string, cause: unknown): Response {
  if (cause instanceof AppError) {
    return Response.json(cause.toPayload(), { status: cause.status });
  }
  const error = internalError();
  logError(eventName, cause, { code: error.code });
  return Response.json(error.toPayload(), { status: error.status });
}

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireSession(request.headers);
    const page = parsePageParam(new URL(request.url).searchParams.get('page'));
    const result = await list(session.userId, page !== undefined ? { page } : {});
    return Response.json(result, { status: 200 });
  } catch (cause) {
    return errorResponse('applications_list_failed', cause);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireSession(request.headers);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new AppError('invalid_input', 'Malformed JSON body.');
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new AppError('invalid_input', 'Request body must be a JSON object.');
    }

    const application = await create(session.userId, body as CreateApplicationInput);
    return Response.json({ application }, { status: 201 });
  } catch (cause) {
    return errorResponse('application_create_failed', cause);
  }
}
