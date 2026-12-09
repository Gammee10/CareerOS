import type { ApplicationStage } from '@/modules/ledger';

export const CONFIDENCE_THRESHOLD = 0.8;

export type SupportedTemplate = 'greenhouse' | 'lever' | 'linkedin' | 'unknown';

export interface ParsedApplicationResult {
  template: SupportedTemplate;
  company: string | null;
  role: string | null;
  stage: Exclude<ApplicationStage, 'withdrawn'> | null;
  confidence: number;
  reason?: string;
}

interface ParserInput {
  fromAddress: string | null;
  subject: string | null;
  text: string;
}

function detectTemplate(fromAddress: string | null): SupportedTemplate {
  const from = (fromAddress ?? '').toLowerCase();
  if (from.includes('greenhouse-mail.io') || from.endsWith('@greenhouse.io')) {
    return 'greenhouse';
  }
  if (from.includes('hire.lever.co') || from.endsWith('@lever.co')) {
    return 'lever';
  }
  if (from.includes('jobs-noreply@linkedin.com') || from.endsWith('@linkedin.com')) {
    return 'linkedin';
  }
  return 'unknown';
}

function cleanField(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/[.,!?:;\s]+$/, '')
    .slice(0, 200);
  return cleaned.length > 0 ? cleaned : null;
}

function inferStage(subject: string, text: string): Exclude<ApplicationStage, 'withdrawn'> {
  const combined = `${subject}\n${text}`.toLowerCase();
  if (
    combined.includes('unfortunately') ||
    combined.includes('not moving forward') ||
    combined.includes('decided not to move forward')
  ) {
    return 'rejected';
  }
  if (combined.includes('job offer') || combined.includes('formal offer')) {
    return 'offer';
  }
  if (
    combined.includes('schedule an interview') ||
    combined.includes('interview invitation') ||
    combined.includes('invite you to interview')
  ) {
    return 'interviewing';
  }
  return 'applied';
}

function parseGreenhouseOrLever(
  template: 'greenhouse' | 'lever',
  subject: string,
  text: string,
): ParsedApplicationResult {
  const company =
    cleanField(subject.match(/(?:applying to|application (?:at|to))\s+(.+)$/i)?.[1]) ??
    cleanField(subject.match(/\s+at\s+([^–-]+)$/i)?.[1]) ??
    cleanField(
      text.match(
        /(?:role at|position at|interest in|applying (?:to|at))\s+([A-Z0-9][^\n.,!]+)/,
      )?.[1],
    );

  const role =
    cleanField(subject.match(/for\s+(.+?)\s+at\s+/i)?.[1]) ??
    cleanField(text.match(/applying to the\s+(.+?)\s+role(?:\s+at\b|[.,!])/i)?.[1]) ??
    cleanField(
      text.match(
        /(?:application|position|applying)\s+for\s+(?:the\s+)?(.+?)(?:\s+(?:at|role|position|and|with)\b|[.,!\n])/i,
      )?.[1],
    );

  const stage = inferStage(subject, text);
  if (!company) {
    return {
      template,
      company: null,
      role,
      stage: null,
      confidence: 0.4,
      reason: 'missing_company',
    };
  }

  return {
    template,
    company,
    role,
    stage,
    confidence: role ? 0.92 : 0.82,
  };
}

function parseLinkedIn(subject: string, text: string): ParsedApplicationResult {
  const company =
    cleanField(subject.match(/application was sent to\s+(.+)$/i)?.[1]) ??
    cleanField(text.match(/application was sent to\s+([^\n]+)/i)?.[1]);

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const sentLineIndex = lines.findIndex((line) => /application was sent to/i.test(line));
  const roleFromNextLine =
    sentLineIndex >= 0 && lines[sentLineIndex + 1] ? cleanField(lines[sentLineIndex + 1]) : null;
  const role = cleanField(text.match(/(?:applied for|role:)\s+([^\n]+)/i)?.[1]) ?? roleFromNextLine;

  if (!company) {
    return {
      template: 'linkedin',
      company: null,
      role,
      stage: null,
      confidence: 0.4,
      reason: 'missing_company',
    };
  }

  return {
    template: 'linkedin',
    company,
    role,
    stage: inferStage(subject, text),
    confidence: role ? 0.9 : 0.82,
  };
}

/** Deterministic rules-only email parser for Greenhouse, Lever, and LinkedIn Jobs. */
export function parseApplicationEmail(input: ParserInput): ParsedApplicationResult {
  const text = input.text.trim();
  const subject = (input.subject ?? '').trim();

  if (text.length === 0) {
    return {
      template: detectTemplate(input.fromAddress),
      company: null,
      role: null,
      stage: null,
      confidence: 0,
      reason: 'empty_body',
    };
  }

  const template = detectTemplate(input.fromAddress);
  if (template === 'greenhouse' || template === 'lever') {
    return parseGreenhouseOrLever(template, subject, text);
  }
  if (template === 'linkedin') {
    return parseLinkedIn(subject, text);
  }

  return {
    template: 'unknown',
    company: null,
    role: null,
    stage: null,
    confidence: 0.2,
    reason: 'unrecognized_sender',
  };
}
