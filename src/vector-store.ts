import { QdrantClient } from '@qdrant/js-client-rest';

export type SearchHit = { id: string; score: number; text: string };

export interface VectorStore {
  search(clinicId: string, query: string, limit: number): Promise<SearchHit[]>;
}

export type Embedder = (text: string) => Promise<number[]>;

export class QdrantVectorStore implements VectorStore {
  constructor(
    private readonly client: QdrantClient,
    private readonly collection: string,
    private readonly embed: Embedder
  ) {}

  async search(clinicId: string, query: string, limit: number): Promise<SearchHit[]> {
    if (!clinicId.trim()) throw new Error('clinic_id is required for vector search');
    const vector = await this.embed(query);
    const result = await this.client.search(this.collection, {
      vector,
      limit,
      with_payload: true,
      filter: { must: [{ key: 'clinic_id', match: { value: clinicId } }] }
    });
    return result.map((hit) => ({
      id: String(hit.id),
      score: hit.score,
      text: typeof hit.payload?.text === 'string' ? hit.payload.text : ''
    }));
  }
}
