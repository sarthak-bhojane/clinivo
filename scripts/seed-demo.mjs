const qdrantUrl = process.env.QDRANT_URL ?? 'http://qdrant:6333';
const collection = process.env.QDRANT_COLLECTION ?? 'clinic-knowledge';
const geminiBaseUrl = process.env.GEMINI_BASE_URL ?? 'https://generativelanguage.googleapis.com/v1beta';
const geminiApiKey = process.env.GEMINI_API_KEY;
const embeddingModel = process.env.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-001';
const documents = [
  {
    id: 1,
    clinic_id: 'clinic-a',
    text: 'Clinic A is open Monday through Friday from 8:00 AM to 5:00 PM. Saturday appointments are available by request. The clinic is closed on Sunday.'
  },
  {
    id: 2,
    clinic_id: 'clinic-a',
    text: 'Patients can schedule, reschedule, or cancel appointments by calling the front desk during business hours. Please provide at least 24 hours notice for cancellations.'
  },
  {
    id: 3,
    clinic_id: 'clinic-a',
    text: 'For urgent or life-threatening symptoms, call emergency services or go to the nearest emergency department. The clinic does not provide emergency care.'
  },
  {
    id: 4,
    clinic_id: 'clinic-b',
    text: 'Clinic B is open Monday through Thursday from 9:00 AM to 6:00 PM and Friday from 9:00 AM to 1:00 PM.'
  }
];

async function request(path, options = {}) {
  const response = await fetch(`${qdrantUrl}${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers ?? {}) }
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Qdrant ${response.status}: ${body}`);
  return body ? JSON.parse(body) : null;
}

async function embed(texts) {
  return Promise.all(texts.map(async (text) => {
    const response = await fetch(`${geminiBaseUrl}/models/${embeddingModel}:embedContent?key=${geminiApiKey}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ content: { parts: [{ text }] }, taskType: 'RETRIEVAL_DOCUMENT' })
    });
    const body = await response.text();
    if (!response.ok) throw new Error(`Gemini ${response.status}: ${body}`);
    return JSON.parse(body).embedding.values;
  }));
}

const collections = await request('/collections');
const exists = collections.result.collections.some((item) => item.name === collection);
const embeddings = await embed(documents.map((document) => document.text));
const vectorSize = embeddings[0]?.length;
if (!vectorSize) throw new Error('Ollama returned no embeddings');
if (!exists) {
  await request(`/collections/${encodeURIComponent(collection)}`, {
    method: 'PUT',
    body: JSON.stringify({ vectors: { size: vectorSize, distance: 'Cosine' } })
  });
}

const info = await request(`/collections/${encodeURIComponent(collection)}`);
if (info.result.config.params.vectors.size !== vectorSize) {
  await request(`/collections/${encodeURIComponent(collection)}`, { method: 'DELETE' });
  await request(`/collections/${encodeURIComponent(collection)}`, {
    method: 'PUT',
    body: JSON.stringify({ vectors: { size: vectorSize, distance: 'Cosine' } })
  });
}

await request(`/collections/${encodeURIComponent(collection)}/points?wait=true`, {
  method: 'PUT',
  body: JSON.stringify({
    points: documents.map((document, index) => ({
      id: document.id,
      vector: embeddings[index],
      payload: { clinic_id: document.clinic_id, text: document.text }
    }))
  })
});

console.log(`Loaded ${documents.length} demo documents into ${collection}.`);
