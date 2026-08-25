import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { join } from 'node:path';
import { queryRequestSchema, queryResponseSchema } from './schemas.js';
import { sanitizePatientText } from './sanitize.js';
import type { Llm } from './llm.js';
import type { VectorStore } from './vector-store.js';

export function buildApp(vectorStore: VectorStore, llm: Llm): FastifyInstance {
  const app = Fastify({ logger: true });
  app.setErrorHandler((error: FastifyError, _request, reply) => {
    const upstreamError = error as FastifyError & { status?: number; code?: string; error?: string };
    const upstreamStatus = upstreamError.status ?? error.statusCode;
    const upstreamCode = upstreamError.code ?? upstreamError.error;
    app.log.error({ status: upstreamStatus, code: upstreamCode, message: error.message }, 'request failed');
    if (upstreamStatus === 401 || upstreamCode === 'invalid_api_key') {
      return reply.code(502).send({
        error: 'upstream_authentication_failed',
        message: 'The local Ollama service rejected the request. Check that Ollama is running and its model is installed.'
      });
    }
    if (upstreamStatus === 429 || upstreamCode === 'insufficient_quota' || /quota/i.test(error.message)) {
      return reply.code(503).send({
        error: 'upstream_quota_exceeded',
        message: 'The configured OpenAI account has exceeded its quota. Add billing or use a key with available quota.'
      });
    }
    const errorCode = (error as FastifyError & { code?: string }).code;
    if (errorCode === 'ECONNREFUSED' || /fetch failed|connect/i.test(error.message)) {
      return reply.code(503).send({
        error: 'vector_store_unavailable',
        message: 'Start Qdrant on localhost:6333 or configure QDRANT_URL.'
      });
    }
    return reply.code(500).send({ error: 'internal_error', message: 'The assistant could not complete this request.' });
  });
  app.register(fastifyStatic, { root: join(process.cwd(), 'public') });
  app.get('/', async (_request, reply) => reply.sendFile('index.html'));
  app.get('/health', async () => ({ status: 'ok' }));
  app.post('/v1/answer', async (request, reply) => {
    const parsed = queryRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });

    const startedAt = performance.now();
    const { clinic_id: clinicId, patient_query: rawQuery, top_k: topK } = parsed.data;
    const sanitizedQuery = sanitizePatientText(rawQuery);
    const hits = await vectorStore.search(clinicId, sanitizedQuery, topK);
    const responseText = await llm.answer(sanitizedQuery, hits.map((hit) => hit.text).join('\n---\n'));
    const response = queryResponseSchema.parse({
      clinic_id: clinicId,
      response: responseText,
      sources: hits,
      latency_ms: Math.round(performance.now() - startedAt)
    });
    return reply.code(200).send(response);
  });
  return app;
}
