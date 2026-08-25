import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import type { Llm } from '../src/llm.js';
import type { VectorStore } from '../src/vector-store.js';

describe('POST /v1/answer', () => {
  it('redacts PII, scopes retrieval by clinic, and returns latency', async () => {
    const search = vi.fn<VectorStore['search']>().mockResolvedValue([{ id: 'doc-1', score: 0.9, text: 'Clinic hours are 9am to 5pm.' }]);
    const answer = vi.fn<Llm['answer']>().mockResolvedValue('The clinic is open from 9am to 5pm.');
    const app = buildApp({ search }, { answer });
    try {
      const response = await app.inject({ method: 'POST', url: '/v1/answer', payload: { clinic_id: 'clinic-a', patient_query: 'Email me at patient@example.com about the clinic hours.' } });
      expect(response.statusCode).toBe(200);
      expect(search).toHaveBeenCalledWith('clinic-a', expect.any(String), 5);
      expect(search.mock.calls[0]?.[1]).not.toContain('patient@example.com');
      expect(answer.mock.calls[0]?.[0]).not.toContain('patient@example.com');
      expect(response.json()).toMatchObject({ clinic_id: 'clinic-a', latency_ms: expect.any(Number) });
    } finally {
      await app.close();
    }
  });

  it('rejects missing tenant and unknown fields', async () => {
    const app = buildApp({ search: vi.fn() }, { answer: vi.fn() });
    const response = await app.inject({ method: 'POST', url: '/v1/answer', payload: { patient_query: 'hello', rogue: true } });
    expect(response.statusCode).toBe(400);
    await app.close();
  });
});
