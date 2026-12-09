export interface FetchedMailboxMessage {
  uid: number;
  raw: Buffer;
  internalDate: Date;
}

export interface MailboxBatchResult {
  uidValidity: number;
  messages: FetchedMailboxMessage[];
  hasMore: boolean;
}

export interface MailboxAdapter {
  fetchBatch(
    cursor: { uidValidity: number | null; lastUid: number },
    limit: number,
  ): Promise<MailboxBatchResult>;
}

export interface IngestCounts {
  fetched: number;
  stored: number;
  duplicateMessageId: number;
  unknownRecipient: number;
  filed: number;
  reviewed: number;
}

export interface IngestSummary {
  ok: true;
  paused?: boolean;
  outcome: 'ok' | 'partial' | 'failed';
  counts: IngestCounts;
}
