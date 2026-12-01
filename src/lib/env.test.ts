import { describe, expect, it } from 'vitest';

import { ConfigError, parseConfig } from './env';

const valid = {
  DATABASE_URL:
    'postgresql://user:pw@ep-example-pooler.eu-west-1.aws.neon.tech/neondb?sslmode=require',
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
});
