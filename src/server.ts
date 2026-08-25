import 'dotenv/config';
import { QdrantClient } from '@qdrant/js-client-rest';
import { buildApp } from './app.js';
import { GeminiLlm } from './llm.js';
import { QdrantVectorStore } from './vector-store.js';

const qdrant = new QdrantClient({ url: process.env.QDRANT_URL ?? 'http://localhost:6333', apiKey: process.env.QDRANT_API_KEY || undefined });
const embed = async (text: string): Promise<number[]> => {
  const baseUrl = process.env.GEMINI_BASE_URL ?? 'https://generativelanguage.googleapis.com/v1beta';
  const model = process.env.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-001';
  const response = await fetch(`${baseUrl}/models/${model}:embedContent?key=${process.env.GEMINI_API_KEY}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ content: { parts: [{ text }] }, taskType: 'RETRIEVAL_QUERY' })
  });
  const body = await response.json() as { embedding?: { values?: number[] }; error?: { message?: string } };
  if (!response.ok) throw Object.assign(new Error(body.error?.message ?? 'Gemini embedding request failed'), { status: response.status });
  return body.embedding?.values ?? [];
};
const app = buildApp(
  new QdrantVectorStore(qdrant, process.env.QDRANT_COLLECTION ?? 'clinic-knowledge', embed),
  new GeminiLlm(process.env.GEMINI_API_KEY ?? '', process.env.GEMINI_MODEL ?? 'gemini-2.0-flash', process.env.GEMINI_BASE_URL)
);

async function start(): Promise<void> {
  await app.listen({ port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' });
}

start().catch((error: unknown) => {
  app.log.error(error);
  process.exit(1);
});
