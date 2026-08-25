import { z } from 'zod';

export const queryRequestSchema = z.object({
  clinic_id: z.string().trim().min(1).max(100),
  patient_query: z.string().trim().min(1).max(4000),
  top_k: z.number().int().min(1).max(10).default(5)
}).strict();

export const queryResponseSchema = z.object({
  clinic_id: z.string(),
  response: z.string().min(1),
  sources: z.array(z.object({
    id: z.string(),
    score: z.number(),
    text: z.string()
  })),
  latency_ms: z.number().nonnegative()
}).strict();

export type QueryRequest = z.infer<typeof queryRequestSchema>;
export type QueryResponse = z.infer<typeof queryResponseSchema>;
