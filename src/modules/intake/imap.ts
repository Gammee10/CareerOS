import { ImapFlow } from 'imapflow';

import { dependencyUnavailable } from '@/lib/errors';

import type { FetchedMailboxMessage, MailboxAdapter, MailboxBatchResult } from './types';

export interface ImapConnectionConfig {
  host: string;
  port: number;
  user: string;
  password: string;
}

/** Production IMAP adapter backed by `ImapFlow` over TLS. */
export class ImapFlowMailboxAdapter implements MailboxAdapter {
  private readonly config: ImapConnectionConfig;

  constructor(config: ImapConnectionConfig) {
    this.config = config;
  }

  async fetchBatch(
    cursor: { uidValidity: number | null; lastUid: number },
    limit: number,
  ): Promise<MailboxBatchResult> {
    const client = new ImapFlow({
      host: this.config.host,
      port: this.config.port,
      secure: true,
      auth: {
        user: this.config.user,
        pass: this.config.password,
      },
      logger: false,
      connectionTimeout: 20_000,
      greetingTimeout: 20_000,
      socketTimeout: 20_000,
    });

    try {
      await client.connect();
      const lock = await client.getMailboxLock('INBOX');
      try {
        const mailboxInfo = client.mailbox;
        if (!mailboxInfo || typeof mailboxInfo === 'boolean') {
          throw dependencyUnavailable('imap');
        }

        const uidValidity = Number(mailboxInfo.uidValidity);
        const effectiveLastUid =
          cursor.uidValidity !== null && cursor.uidValidity === uidValidity ? cursor.lastUid : 0;

        const matchingUids = await client.search(
          { uid: `${effectiveLastUid + 1}:*` },
          { uid: true },
        );
        const sortedUids = (Array.isArray(matchingUids) ? matchingUids : [])
          .filter((uid) => uid > effectiveLastUid)
          .sort((a, b) => a - b);

        const targetUids = sortedUids.slice(0, limit);
        const hasMore = sortedUids.length > limit;
        const messages: FetchedMailboxMessage[] = [];

        if (targetUids.length > 0) {
          for await (const fetched of client.fetch(
            targetUids,
            { uid: true, source: true, internalDate: true },
            { uid: true },
          )) {
            if (!fetched.source) continue;
            messages.push({
              uid: fetched.uid,
              raw: fetched.source,
              internalDate:
                fetched.internalDate instanceof Date ? fetched.internalDate : new Date(),
            });
          }
          messages.sort((a, b) => a.uid - b.uid);
        }

        return { uidValidity, messages, hasMore };
      } finally {
        lock.release();
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AppError') {
        throw error;
      }
      throw dependencyUnavailable('imap');
    } finally {
      await client.logout().catch(() => {});
    }
  }
}
