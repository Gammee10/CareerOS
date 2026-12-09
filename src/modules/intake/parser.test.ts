import { describe, expect, it } from 'vitest';

import { CONFIDENCE_THRESHOLD, parseApplicationEmail } from './parser';

describe('parseApplicationEmail (deterministic 3-template rules)', () => {
  it('parses a Greenhouse application confirmation email', () => {
    const result = parseApplicationEmail({
      fromAddress: 'no-reply@us.greenhouse-mail.io',
      subject: 'Thank you for applying to Northbeam',
      text: 'Hi Alex,\n\nThank you for applying to the Backend Engineer role at Northbeam. Our team will review your application.',
    });

    expect(result.template).toBe('greenhouse');
    expect(result.company).toBe('Northbeam');
    expect(result.role).toBe('Backend Engineer');
    expect(result.stage).toBe('applied');
    expect(result.confidence).toBeGreaterThanOrEqual(CONFIDENCE_THRESHOLD);
  });

  it('parses a Lever application confirmation email', () => {
    const result = parseApplicationEmail({
      fromAddress: 'no-reply@hire.lever.co',
      subject: 'Thank you for applying to Meridian Labs',
      text: 'Thanks for your interest in Meridian Labs! We have received your application for Platform Engineer and will be in touch soon.',
    });

    expect(result.template).toBe('lever');
    expect(result.company).toBe('Meridian Labs');
    expect(result.role).toBe('Platform Engineer');
    expect(result.stage).toBe('applied');
    expect(result.confidence).toBeGreaterThanOrEqual(CONFIDENCE_THRESHOLD);
  });

  it('parses a LinkedIn Jobs application confirmation email', () => {
    const result = parseApplicationEmail({
      fromAddress: 'jobs-noreply@linkedin.com',
      subject: 'Alex, your application was sent to Orbit Cloud',
      text: 'Your application was sent to Orbit Cloud\nFull Stack Engineer\nOrbit Cloud · Remote',
    });

    expect(result.template).toBe('linkedin');
    expect(result.company).toBe('Orbit Cloud');
    expect(result.role).toBe('Full Stack Engineer');
    expect(result.stage).toBe('applied');
    expect(result.confidence).toBeGreaterThanOrEqual(CONFIDENCE_THRESHOLD);
  });

  it('parses an interview or rejection update on supported templates', () => {
    const interview = parseApplicationEmail({
      fromAddress: 'no-reply@greenhouse-mail.io',
      subject: 'Interview invitation for Senior SRE at Beacon',
      text: 'We would love to schedule an interview with you for the Senior SRE position at Beacon.',
    });

    expect(interview.company).toBe('Beacon');
    expect(interview.role).toBe('Senior SRE');
    expect(interview.stage).toBe('interviewing');
    expect(interview.confidence).toBeGreaterThanOrEqual(CONFIDENCE_THRESHOLD);

    const rejection = parseApplicationEmail({
      fromAddress: 'no-reply@hire.lever.co',
      subject: 'Update on your application at Kestrel AI',
      text: 'Thank you for applying for Product Engineer at Kestrel AI. Unfortunately we will not be moving forward at this time.',
    });

    expect(rejection.company).toBe('Kestrel AI');
    expect(rejection.role).toBe('Product Engineer');
    expect(rejection.stage).toBe('rejected');
    expect(rejection.confidence).toBeGreaterThanOrEqual(CONFIDENCE_THRESHOLD);
  });

  it('returns low confidence for unrecognized senders or unreadable bodies', () => {
    const unknownSender = parseApplicationEmail({
      fromAddress: 'friend@randomdomain.org',
      subject: 'Re: Coffee next week?',
      text: 'Want to catch up about roles soon?',
    });

    expect(unknownSender.template).toBe('unknown');
    expect(unknownSender.confidence).toBeLessThan(CONFIDENCE_THRESHOLD);

    const emptyBody = parseApplicationEmail({
      fromAddress: 'no-reply@us.greenhouse-mail.io',
      subject: 'Application update',
      text: '   ',
    });

    expect(emptyBody.confidence).toBeLessThan(CONFIDENCE_THRESHOLD);
  });
});
