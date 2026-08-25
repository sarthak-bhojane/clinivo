export interface Llm {
  answer(query: string, context: string): Promise<string>;
}

export class GeminiLlm implements Llm {
  constructor(private readonly apiKey: string, private readonly model: string, private readonly baseUrl = 'https://generativelanguage.googleapis.com/v1beta') {}

  async answer(query: string, context: string): Promise<string> {
    const response = await fetch(`${this.baseUrl}/models/${this.model}:generateContent?key=${this.apiKey}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'You are a cautious clinic support assistant. Use only the supplied context. Do not diagnose. Encourage the patient to contact a clinician for urgent concerns.' }] },
        contents: [{ parts: [{ text: `Context:\n${context || '(No matching clinic context)'}\n\nPatient query:\n${query}` }] }],
        generationConfig: { temperature: 0.1 }
      })
    });
    const body = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };
    if (!response.ok) throw Object.assign(new Error(body.error?.message ?? 'Gemini request failed'), { status: response.status });
    const answer = body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim();
    if (!answer) throw new Error('LLM returned an empty response');
    return answer;
  }
}
