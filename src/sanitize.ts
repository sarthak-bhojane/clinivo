const piiPatterns: Array<[RegExp, string]> = [
  [/\b[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]'],
  [/(?<!\d)(?:\+?91[ -]?)?[6-9]\d{9}(?!\d)/g, '[REDACTED_PHONE]'],
  [/\b(?:patient|mr|mrs|ms|dr)\s*[:#-]?\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/gi, '[REDACTED_NAME]'],
  [/\b(?:aadhaar|aadhar|pan|uhid|medical record|mrn)\s*(?:number|no|id)?\s*[:#-]?\s*[A-Z0-9-]{4,}\b/gi, '[REDACTED_HEALTH_ID]'],
  [/\b(?:diagnosed with|suffering from|medication|prescription|blood pressure|blood sugar)\b[^.!?]{0,120}/gi, '[REDACTED_HEALTH_DETAIL]']
];

export function sanitizePatientText(input: string): string {
  return piiPatterns.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), input).trim();
}
