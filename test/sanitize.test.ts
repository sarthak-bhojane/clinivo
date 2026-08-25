import { describe, expect, it } from 'vitest';
import { sanitizePatientText } from '../src/sanitize.js';

describe('sanitizePatientText', () => {
  it('redacts contact and health identifiers before downstream use', () => {
    const sanitized = sanitizePatientText('Call +91 9876543210 or email jane@example.com. My Aadhaar: 1234-5678-9012.');
    expect(sanitized).not.toContain('9876543210');
    expect(sanitized).not.toContain('jane@example.com');
    expect(sanitized).not.toContain('1234-5678-9012');
  });

  it('redacts explicit health details', () => {
    expect(sanitizePatientText('I was diagnosed with diabetes last week.')).toContain('[REDACTED_HEALTH_DETAIL]');
  });
});
