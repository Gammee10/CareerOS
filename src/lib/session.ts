import { getAuth } from './auth';
import { AppError } from './errors';

export interface AuthSession {
  userId: string;
  email: string;
}

/**
 * Read the current user session from request headers.
 * Returns `null` when signed out or if the session payload lacks a valid user id.
 */
export async function getSession(requestHeaders: Headers): Promise<AuthSession | null> {
  const result = await getAuth().api.getSession({ headers: requestHeaders });
  const user = result?.user;
  if (!user || typeof user.id !== 'string' || user.id.length === 0) {
    return null;
  }
  if (typeof user.email !== 'string' || user.email.length === 0) {
    return null;
  }
  return { userId: user.id, email: user.email };
}

/** Require a signed-in user or throw `AppError('unauthenticated')` (HTTP 401). */
export async function requireSession(requestHeaders: Headers): Promise<AuthSession> {
  const session = await getSession(requestHeaders);
  if (!session) {
    throw new AppError('unauthenticated', 'Sign in to continue.');
  }
  return session;
}
