import { afterEach, describe, expect, it } from 'vitest';

import { authEnv, ConfigError, ingestEnv, parseConfig } from './env';

const valid = {
  DATABASE_URL:
    'postgresql://user:pw@ep-example-pooler.eu-west-1.aws.neon.tech/neondb?sslmode=require',
  BETTER_AUTH_SECRET: 'b'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3000',
  MAIL_IMAP_USER: 'careeros@example.com',
  MAIL_IMAP_PASSWORD: 'imap-app-password',
  MAIL_SMTP_USER: 'careeros@example.com',
  MAIL_SMTP_PASSWORD: 'smtp-app-password',
  CRON_SECRET: 'a'.repeat(32),
};

describe('parseConfig', () => {
  it('accepts a complete, valid environment', () => {
    const { public: pub, server } = parseConfig(valid);
    expect(pub).toEqual({});
    expect(server.DATABASE_URL).toBe(valid.DATABASE_URL);
    expect(server.MAIL_IMAP_USER).toBe('careeros@example.com');
  });

  it('reports every missing variable at once, not one per restart', () => {
    const { CRON_SECRET: _cron, ...withoutCron } = valid;
    const { DATABASE_URL: _db, ...withoutBoth } = withoutCron;

    try {
      parseConfig({ ...withoutBoth, MAIL_IMAP_USER: 'not-an-email' });
      throw new Error('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      const problems = (error as ConfigError).problems.join('\n');
      expect(problems).toContain('CRON_SECRET');
      expect(problems).toContain('DATABASE_URL');
      expect(problems).toContain('MAIL_IMAP_USER');
    }
  });

  it('refuses a CRON_SECRET that is too short to guard a mailbox', () => {
    expect(() => parseConfig({ ...valid, CRON_SECRET: 'short' })).toThrow(/at least 32/);
  });

  it('refuses a database URL that is not Postgres', () => {
    expect(() => parseConfig({ ...valid, DATABASE_URL: 'mysql://nope' })).toThrow(/postgres:\/\//);
  });

  it('refuses a mail user that is not an email address', () => {
    expect(() => parseConfig({ ...valid, MAIL_SMTP_USER: 'not-an-email' })).toThrow(
      /email address/,
    );
  });

  it('treats the kill switches as optional and strictly boolean', () => {
    const withoutFlags = parseConfig(valid);
    expect(withoutFlags.server.INGEST_PAUSED).toBeUndefined();

    const paused = parseConfig({ ...valid, INGEST_PAUSED: 'true' });
    expect(paused.server.INGEST_PAUSED).toBe('true');

    expect(() => parseConfig({ ...valid, INGEST_PAUSED: 'yes' })).toThrow(/INGEST_PAUSED/);
  });

  it('refuses a BETTER_AUTH_SECRET shorter than 32 characters', () => {
    expect(() => parseConfig({ ...valid, BETTER_AUTH_SECRET: 'too-short' })).toThrow(/32/);
  });

  it('refuses a BETTER_AUTH_URL that is not a valid URL', () => {
    expect(() => parseConfig({ ...valid, BETTER_AUTH_URL: 'not-a-url' })).toThrow(/URL/i);
  });
});

describe('authEnv', () => {
  const originalSecret = process.env.BETTER_AUTH_SECRET;
  const originalUrl = process.env.BETTER_AUTH_URL;

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
    else process.env.BETTER_AUTH_SECRET = originalSecret;

    if (originalUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = originalUrl;
  });

  it('reads BETTER_AUTH_SECRET and BETTER_AUTH_URL without requiring mail or cron env vars', () => {
    process.env.BETTER_AUTH_SECRET = 'c'.repeat(32);
    process.env.BETTER_AUTH_URL = 'http://localhost:3000';

    expect(authEnv()).toEqual({
      secret: 'c'.repeat(32),
      url: 'http://localhost:3000',
    });
  });

  it('throws ConfigError when auth env vars are missing', () => {
    delete process.env.BETTER_AUTH_SECRET;
    delete process.env.BETTER_AUTH_URL;

    expect(() => authEnv()).toThrow(ConfigError);
  });
});

describe('ingestEnv', () => {
  const originalImapUser = process.env.MAIL_IMAP_USER;
  const originalImapPass = process.env.MAIL_IMAP_PASSWORD;
  const originalCronSecret = process.env.CRON_SECRET;
  const originalPaused = process.env.INGEST_PAUSED;

  afterEach(() => {
    if (originalImapUser === undefined) delete process.env.MAIL_IMAP_USER;
    else process.env.MAIL_IMAP_USER = originalImapUser;

    if (originalImapPass === undefined) delete process.env.MAIL_IMAP_PASSWORD;
    else process.env.MAIL_IMAP_PASSWORD = originalImapPass;

    if (originalCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalCronSecret;

    if (originalPaused === undefined) delete process.env.INGEST_PAUSED;
    else process.env.INGEST_PAUSED = originalPaused;
  });

  it('reads IMAP and cron settings without requiring auth secrets', () => {
    process.env.MAIL_IMAP_USER = 'careeros.inbox@gmail.com';
    process.env.MAIL_IMAP_PASSWORD = 'app-password';
    process.env.CRON_SECRET = 'c'.repeat(32);
    process.env.INGEST_PAUSED = 'true';

    expect(ingestEnv()).toEqual({
      imapUser: 'careeros.inbox@gmail.com',
      imapPassword: 'app-password',
      imapHost: 'imap.gmail.com',
      imapPort: 993,
      cronSecret: 'c'.repeat(32),
      ingestPaused: true,
    });
  });
});
